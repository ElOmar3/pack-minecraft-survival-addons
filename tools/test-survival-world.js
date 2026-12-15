#!/usr/bin/env node
/**
 * Suite de pruebas unitarias e integracion para survival_world_addon (Survival+ Paso 2):
 *  - Tiendas Fisicas 3D: colocacion restringida a claims propios/trusted (bloqueo Spawn, SafeZone, ajeno, mundo libre)
 *  - Serializacion fiel y bloqueo anti-dupe de items anidados (shulker, bundle, mochila, written_book)
 *  - Compra atomica: stock, firma identica, validacion previa de espacio, reembolso ante fallo
 *  - Pagos offline 24/7 (tiendas + peajes waystone) persistidos en SQLite V3 y liquidados una sola vez al reconectar
 *  - Waystones 3D: acceso Privado / Solo Clan (areSameClan) / Publico con peaje, destino seguro y gracia fcx_ac_move_grace_until
 *  - Guardia Anti-Wipe en bridge/database.js para player_shops_db, waystones_db y offline_payouts_db
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

import {
  ADDON_ID,
  DEFAULT_MOVE_GRACE_MS,
  MOVE_GRACE_PROP,
  OFFLINE_PAYOUTS_DB_KEY,
  SHOPS_DB_KEY,
  WAYSTONES_DB_KEY,
  WAYSTONE_ACCESS,
  areSameClan,
  buildItemStacksFromTemplate,
  canAccessWaystone,
  evaluateShopPlacementPermission,
  evaluateWaystonePlacementPermission,
  executeShopPurchasePure,
  findSafeTeleportPosition,
  formatShopNameTag,
  formatWaystoneNameTag,
  grantAnticheatMoveGrace,
  isForbiddenShopItemId,
  itemSignature,
  normalizeOfflinePayoutsDb,
  normalizeShopsDb,
  normalizeWaystonesDb,
  popOfflinePayoutsForPlayer,
  queueOfflinePayoutRecord,
  resolveClanKeyByNameFromDb,
  serializeShopItem,
} from "../behavior_packs/survival_world_addon/scripts/SurvivalWorldLogic.js";

const require = createRequire(import.meta.url);
const { AddonDatabase } = require("../bridge/database.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

class MockItemStack {
  constructor(typeId, amount = 1) {
    this.typeId = typeId;
    this.amount = amount;
    this.nameTag = undefined;
    this._lore = [];
    this._durability = { damage: 0, maxDurability: 1561 };
    this._enchants = [];
    this.maxAmount = typeId.includes("sword") || typeId.includes("pickaxe") || typeId.includes("mochila") ? 1 : 64;
  }
  getLore() { return [...this._lore]; }
  setLore(lines) { this._lore = [...lines]; }
  getComponent(id) {
    if (id === "minecraft:durability") return this._durability;
    if (id === "minecraft:enchantable") {
      return {
        getEnchantments: () => [...this._enchants],
        addEnchantment: ({ type, level }) => {
          this._enchants.push({ type: typeof type === "string" ? { id: type } : type, level });
        },
      };
    }
    return undefined;
  }
}
const MockEnchantmentTypes = {
  get: (id) => ({ id: String(id).replace(/^minecraft:/, "") }),
};

// 1. Permisos de colocacion de Tiendas (solo claim propio/trusted)
test("Shop placement strictly requires own/trusted claim and blocks Spawn, SafeZone, foreign claims, wilderness", () => {
  const ctx = {
    isOp: false,
    spawn: { x: 0, y: 64, z: 0, dimension: "minecraft:overworld" },
    spawnRadius: 36,
    protectionReady: true,
    zones: [
      { id: "c1", owner: "Ana", trusted: ["Luis"], dimension: "minecraft:overworld", zoneType: "claim", min: { x: 100, y: 0, z: 100 }, max: { x: 130, y: 255, z: 130 } },
      { id: "sz", owner: "Server", isAdmin: true, dimension: "minecraft:overworld", zoneType: "safezone", min: { x: 200, y: 0, z: 200 }, max: { x: 220, y: 255, z: 220 } },
    ],
  };

  assert.equal(evaluateShopPlacementPermission({ name: "Ana" }, { x: 110, y: 64, z: 110 }, "minecraft:overworld", ctx).allowed, true);
  assert.equal(evaluateShopPlacementPermission({ name: "Luis" }, { x: 115, y: 64, z: 115 }, "minecraft:overworld", ctx).allowed, true);

  const foreign = evaluateShopPlacementPermission({ name: "Carlos" }, { x: 110, y: 64, z: 110 }, "minecraft:overworld", ctx);
  assert.equal(foreign.allowed, false);
  assert.equal(foreign.reason, "foreign_claim");

  const wild = evaluateShopPlacementPermission({ name: "Ana" }, { x: 500, y: 64, z: 500 }, "minecraft:overworld", ctx);
  assert.equal(wild.allowed, false);
  assert.equal(wild.reason, "no_claim");

  const spawn = evaluateShopPlacementPermission({ name: "Ana" }, { x: 10, y: 64, z: 10 }, "minecraft:overworld", ctx);
  assert.equal(spawn.allowed, false);
  assert.equal(spawn.reason, "spawn");

  const safezone = evaluateShopPlacementPermission({ name: "Ana" }, { x: 210, y: 64, z: 210 }, "minecraft:overworld", ctx);
  assert.equal(safezone.allowed, false);
  assert.equal(safezone.reason, "safezone");
});

// 2. Serializacion fiel y bloqueo de items anidados en tiendas
test("Shop serialization preserves enchants/lore/damage and rejects nested/non-serializable items", () => {
  for (const bad of ["minecraft:shulker_box", "minecraft:cyan_shulker_box", "minecraft:bundle", "fcx:mochila_diamante", "minecraft:written_book", "minecraft:writable_book"]) {
    assert.equal(isForbiddenShopItemId(bad), true);
    assert.equal(serializeShopItem(new MockItemStack(bad, 1)).ok, false);
  }

  const pick = new MockItemStack("minecraft:diamond_pickaxe", 1);
  pick.nameTag = "§bPico Rúnico";
  pick.setLore(["§7Fortuna III"]);
  pick.getComponent("minecraft:durability").damage = 88;
  pick.getComponent("minecraft:enchantable").addEnchantment({ type: { id: "efficiency" }, level: 5 });

  const ser = serializeShopItem(pick);
  assert.equal(ser.ok, true);
  assert.equal(itemSignature(ser.template).includes("diamond_pickaxe"), true);
  const rebuilt = buildItemStacksFromTemplate(ser.template, 1, MockItemStack, MockEnchantmentTypes);
  assert.equal(rebuilt.length, 1);
  assert.equal(rebuilt[0].nameTag, "§bPico Rúnico");
  assert.equal(rebuilt[0].getComponent("minecraft:durability").damage, 88);
  assert.equal(rebuilt[0].getComponent("minecraft:enchantable").getEnchantments()[0].level, 5);
});

// 3. Compra atomica en tienda (validacion de espacio, dinero, stock, y abono offline sin doble pago)
test("Atomic shop purchase checks space before charging, updates stock, and queues offline payout", () => {
  const shopsDb = normalizeShopsDb({
    shop_1: {
      id: "shop_1",
      owner: "Ana",
      ownerDisplay: "Ana",
      variant: 0,
      price: 250,
      bundleSize: 16,
      stock: 48,
      item: { typeId: "minecraft:cooked_beef", maxAmount: 64 },
      dimension: "minecraft:overworld",
      x: 110.5, y: 65, z: 110.5, yaw: 0,
    },
  });
  let buyerMoney = 600;
  let payoutsDb = {};

  // Falla por inventario lleno sin cobrar ni descontar stock
  const fullRes = executeShopPurchasePure({
    shopsDb, payoutsDb, shopId: "shop_1", lotsCount: 2, buyerName: "Beto",
    getBuyerBalance: () => buyerMoney,
    chargeBuyer: (c) => { buyerMoney -= c; return { ok: true }; },
    refundBuyer: (c) => { buyerMoney += c; },
    canBuyerFit: () => false,
    giveItemsToBuyer: () => true,
    creditOnlineOwner: () => false,
  });
  assert.equal(fullRes.ok, false);
  assert.equal(fullRes.reason, "inventory_full");
  assert.equal(buyerMoney, 600);
  assert.equal(shopsDb.shop_1.stock, 48);

  // Compra exitosa con dueno offline -> 2 lotes = 32 filetes por $500
  let delivered = 0;
  const okRes = executeShopPurchasePure({
    shopsDb, payoutsDb, shopId: "shop_1", lotsCount: 2, buyerName: "Beto",
    getBuyerBalance: () => buyerMoney,
    chargeBuyer: (c) => { buyerMoney -= c; return { ok: true }; },
    refundBuyer: (c) => { buyerMoney += c; },
    canBuyerFit: () => true,
    giveItemsToBuyer: (_tpl, qty) => { delivered = qty; return true; },
    creditOnlineOwner: () => false,
  });
  assert.equal(okRes.ok, true);
  assert.equal(delivered, 32);
  assert.equal(buyerMoney, 100);
  assert.equal(okRes.shop.stock, 16);
  assert.equal(okRes.paidOnline, false);
  assert.equal(okRes.payoutsDb.ana.totalAmount, 500);
  assert.match(formatShopNameTag(okRes.shop), /Stock: 16/);
});

// 4. Pagos offline + peajes Waystone + liquidacion unica al conectar
test("Offline payouts accumulate shop + waystone tolls and pop once on player login", () => {
  let db = {};
  db = queueOfflinePayoutRecord(db, "Ana", { amount: 500, sourceType: "shop", label: "Carne x32", actor: "Beto" }).db;
  db = queueOfflinePayoutRecord(db, "Ana", { amount: 150, sourceType: "waystone", label: "Waystone Norte", actor: "Carlos" }).db;

  const clean = normalizeOfflinePayoutsDb(db);
  assert.equal(clean.ana.totalAmount, 650);
  assert.equal(clean.ana.opsCount, 2);

  const firstPop = popOfflinePayoutsForPlayer(clean, "Ana");
  assert.equal(firstPop.found, true);
  assert.equal(firstPop.totalAmount, 650);
  assert.equal(firstPop.opsCount, 2);
  assert.equal(firstPop.isEmpty, true);

  // Segundo pop ya no paga doble
  const secondPop = popOfflinePayoutsForPlayer(firstPop.nextDb, "Ana");
  assert.equal(secondPop.found, false);
  assert.equal(secondPop.totalAmount, 0);
});

// 5. Waystones: colocacion (claim propio o wilderness OK; Spawn/ajeno NO), acceso Privado/Clan/Publico y gracia AC V2
test("Waystones enforce placement, clan access (areSameClan), safe teleport and move grace", () => {
  const ctx = {
    isOp: false,
    spawn: { x: 0, y: 64, z: 0, dimension: "minecraft:overworld" },
    spawnRadius: 36,
    protectionReady: true,
    zones: [
      { id: "c1", owner: "Ana", dimension: "minecraft:overworld", zoneType: "claim", min: { x: 100, y: 0, z: 100 }, max: { x: 130, y: 255, z: 130 } },
    ],
  };
  assert.equal(evaluateWaystonePlacementPermission({ name: "Luis" }, { x: 400, y: 70, z: 400 }, "minecraft:overworld", ctx).allowed, true);
  assert.equal(evaluateWaystonePlacementPermission({ name: "Luis" }, { x: 110, y: 70, z: 110 }, "minecraft:overworld", ctx).allowed, false);
  assert.equal(evaluateWaystonePlacementPermission({ name: "Ana" }, { x: 5, y: 70, z: 5 }, "minecraft:overworld", ctx).allowed, false);

  const clansDb = {
    lobos: { name: "Lobos", owner: "Ana", members: ["Ana", "Beto"] },
    aguilas: { name: "Aguilas", owner: "Carlos", members: ["Carlos"] },
  };
  const resolver = (p) => resolveClanKeyByNameFromDb(p, clansDb);
  assert.equal(areSameClan("Ana", "Beto", resolver), true);
  assert.equal(areSameClan("Ana", "Carlos", resolver), false);

  const ways = normalizeWaystonesDb({
    w_priv: { id: "w_priv", name: "Base Privada", owner: "Ana", access: WAYSTONE_ACCESS.PRIVATE, toll: 0, x: 10, y: 64, z: 10 },
    w_clan: { id: "w_clan", name: "Torre Lobos", owner: "Ana", access: WAYSTONE_ACCESS.CLAN, toll: 0, x: 20, y: 64, z: 20 },
    w_pub:  { id: "w_pub", name: "Plaza Central", owner: "Ana", access: WAYSTONE_ACCESS.PUBLIC, toll: 200, x: 30, y: 64, z: 30 },
  });

  assert.equal(canAccessWaystone(ways.w_priv, "Beto", resolver, false), false);
  assert.equal(canAccessWaystone(ways.w_clan, "Beto", resolver, false), true);
  assert.equal(canAccessWaystone(ways.w_clan, "Carlos", resolver, false), false);
  assert.equal(canAccessWaystone(ways.w_pub, "Carlos", resolver, false), true);
  assert.match(formatWaystoneNameTag(ways.w_pub), /Público .*\$200/);

  // Destino seguro bloqueado si hay lava o bloques solidos, elige vecino libre
  const safe = findSafeTeleportPosition({ x: 30, y: 64, z: 30 }, (pos) => {
    if (pos.x === 30 && pos.z === 32 && pos.y === 64) return { isSolid: false, isHazardous: true }; // lava en primer candidato
    if (pos.y === 63) return { isSolid: true, isHazardous: false };
    return { isSolid: false, isHazardous: false };
  });
  assert.ok(safe && (safe.x !== 30.5 || safe.z !== 32.5));

  // Ventana de gracia fcx_ac_move_grace_until
  const dp = new Map();
  const mockPlayer = {
    isValid: true,
    getDynamicProperty: (k) => dp.get(k),
    setDynamicProperty: (k, v) => dp.set(k, v),
  };
  const until = grantAnticheatMoveGrace(mockPlayer, DEFAULT_MOVE_GRACE_MS, 50000);
  assert.equal(until, 50000 + DEFAULT_MOVE_GRACE_MS);
  assert.equal(dp.get(MOVE_GRACE_PROP), 53500);
});

// 6. SQLite V3 Anti-Wipe en bridge/database.js para player_shops_db, waystones_db y offline_payouts_db
test("SQLite AddonDatabase protects player_shops_db, waystones_db, offline_payouts_db against accidental/unhydrated wipes", () => {
  const tmpDir = path.join(process.cwd(), ".tmp");
  fs.mkdirSync(tmpDir, { recursive: true });
  const dbPath = path.join(tmpDir, "test_survival_world.sqlite");
  for (const ext of ["", "-wal", "-shm", "-journal"]) {
    if (fs.existsSync(dbPath + ext)) fs.rmSync(dbPath + ext, { force: true });
  }

  const db = new AddonDatabase({ dbPath, startupWipeGraceMs: 60000 });
  try {
    const rShop = db.queueWrite(ADDON_ID, "world", SHOPS_DB_KEY, { s1: { id: "s1", owner: "ana", stock: 12 } }, false, { immediate: true });
    const rWay = db.queueWrite(ADDON_ID, "world", WAYSTONES_DB_KEY, { w1: { id: "w1", name: "Norte", owner: "ana" } }, false, { immediate: true });
    const rPay = db.queueWrite(ADDON_ID, "world", OFFLINE_PAYOUTS_DB_KEY, { ana: { totalAmount: 500, opsCount: 1 } }, false, { immediate: true });
    assert.equal(rShop.accepted, true);
    assert.equal(rWay.accepted, true);
    assert.equal(rPay.accepted, true);

    // Wipes no intencionales o no hidratados deben ser bloqueados
    assert.equal(db.queueWrite(ADDON_ID, "world", SHOPS_DB_KEY, {}, false, { unhydrated: true }).accepted, false);
    assert.equal(db.queueWrite(ADDON_ID, "world", WAYSTONES_DB_KEY, {}, false, {}).accepted, false);
    assert.equal(db.queueWrite(ADDON_ID, "world", OFFLINE_PAYOUTS_DB_KEY, {}, false, {}).accepted, false);

    // Liquidacion / retiro intencional SI se permite con intentional: true
    assert.equal(db.queueWrite(ADDON_ID, "world", SHOPS_DB_KEY, {}, false, { immediate: true, intentional: true }).accepted, true);
    assert.equal(db.queueWrite(ADDON_ID, "world", WAYSTONES_DB_KEY, {}, false, { immediate: true, intentional: true }).accepted, true);
    assert.equal(db.queueWrite(ADDON_ID, "world", OFFLINE_PAYOUTS_DB_KEY, {}, false, { immediate: true, intentional: true }).accepted, true);
  } finally {
    db.close();
    for (const ext of ["", "-wal", "-shm", "-journal"]) {
      if (fs.existsSync(dbPath + ext)) fs.rmSync(dbPath + ext, { force: true });
    }
    if (fs.existsSync(tmpDir) && fs.readdirSync(tmpDir).length === 0) fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

console.log(`\nSUMMARY: ${passed} passed, 0 failed.`);
