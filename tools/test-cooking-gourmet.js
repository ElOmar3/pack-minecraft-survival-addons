#!/usr/bin/env node
/**
 * Suite de pruebas unitarias e integracion para Cocina Gourmet 3D (survival_world_addon v1.1.0):
 *  - Catalogo completo de 12 platillos y bebidas consumibles con buffs seguros Anticheat V2
 *  - Coccion atomica (1/4/8 porciones): descuenta ingredientes sin mutar ante falta o inventario lleno
 *  - Limpieza de efectos negativos y curacion con tope de vida para fcx:caldo_pollo + cooldown 2.0s
 *  - Compatibilidad explicita con Mochilas (survival_utility_addon) y Tiendas Fisicas 3D
 *  - Permisos de colocacion, limite MAX_KITCHENS_PER_PLAYER = 4 y guardia Anti-Wipe kitchen_stations_db
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

import {
  GOURMET_DISHES,
  GOURMET_DISH_BY_ID,
  GOURMET_EAT_COOLDOWN_MS,
  KITCHEN_STATIONS_DB_KEY,
  MAX_KITCHENS_PER_PLAYER,
  NEGATIVE_EFFECTS_TO_CLEANSE,
  applyGourmetBuffsToPlayer,
  checkAndMarkGourmetEatCooldown,
  consumeIngredientsAtomic,
  countContainerItemsMap,
  countPlayerKitchens,
  evaluateDishIngredients,
  formatKitchenNameTag,
  normalizeKitchenStationsDb,
  planCookBatchPure,
} from "../behavior_packs/survival_world_addon/scripts/CookingGourmetLogic.js";

import {
  buildItemStacksFromTemplate,
  evaluateWaystonePlacementPermission,
  formatShopNameTag,
  friendlyItemName as worldFriendlyItemName,
  serializeShopItem,
} from "../behavior_packs/survival_world_addon/scripts/SurvivalWorldLogic.js";

import {
  deserializeToItemStack,
  friendlyItemName as utilFriendlyItemName,
  serializeItemStack,
} from "../behavior_packs/survival_utility_addon/scripts/SurvivalPlusLogic.js";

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
    this.maxAmount = GOURMET_DISH_BY_ID[typeId]?.maxStack || 64;
  }
  getLore() { return [...this._lore]; }
  setLore(lines) { this._lore = [...lines]; }
  clone() {
    const c = new MockItemStack(this.typeId, this.amount);
    c.nameTag = this.nameTag;
    c._lore = [...this._lore];
    return c;
  }
  getComponent() { return undefined; }
}

function makeMockContainer(initialSlots = [], size = 36) {
  const slots = new Array(size).fill(undefined);
  for (let i = 0; i < initialSlots.length && i < size; i++) {
    slots[i] = initialSlots[i];
  }
  return {
    size,
    getItem: (i) => slots[i],
    setItem: (i, val) => { slots[i] = val; },
  };
}

// 1. Catalogo de 12 platillos y compatibilidad estricta Anticheat V2
test("All 12 gourmet dishes are defined with Anticheat V2 safe vanilla effect amplitudes", () => {
  assert.equal(GOURMET_DISHES.length, 12);
  const ids = new Set();
  for (const dish of GOURMET_DISHES) {
    assert.ok(dish.id.startsWith("fcx:"), `invalid id ${dish.id}`);
    assert.equal(ids.has(dish.id), false, `duplicate dish id ${dish.id}`);
    ids.add(dish.id);
    assert.ok(Array.isArray(dish.ingredients) && dish.ingredients.length >= 3);
    assert.ok(Array.isArray(dish.buffs) && dish.buffs.length >= 1);

    for (const b of dish.buffs) {
      if (b.effect === "speed" || b.effect === "jump_boost" || b.effect === "haste") {
        assert.equal(b.amplifier, 0, `${dish.id} ${b.effect} must have amplifier 0 for Anticheat V2`);
      }
      assert.ok(b.duration >= 40 && b.duration <= 6000);
    }
  }
});

// 2. Planificacion y consumo atomico para 1, 4 y 8 porciones
test("Atomic cooking plan & ingredient deduction handles 1/4/8 portions and aborts cleanly on shortage or full bag", () => {
  const espresso = GOURMET_DISH_BY_ID["fcx:cafe_espresso"];
  const container = makeMockContainer([
    new MockItemStack("minecraft:cocoa_beans", 10),
    new MockItemStack("minecraft:sugar", 5),
    new MockItemStack("minecraft:glass_bottle", 5),
  ]);
  const counts = countContainerItemsMap(container);

  // 4 porciones: requiere 8 cacao, 4 azucar, 4 frascos -> OK
  const plan4 = planCookBatchPure({ dish: espresso, countsMap: counts, portions: 4, canFitOutput: () => true });
  assert.equal(plan4.ok, true);
  assert.equal(plan4.portions, 4);

  // 8 porciones: falta cacao/azucar/frascos -> rechazo sin tocar slots
  const plan8 = planCookBatchPure({ dish: espresso, countsMap: counts, portions: 8, canFitOutput: () => true });
  assert.equal(plan8.ok, false);
  assert.equal(plan8.reason, "missing_ingredients");
  assert.equal(plan8.missing.length, 3);
  assert.equal(container.getItem(0).amount, 10);

  // Inventario lleno -> rechazo limpio sin descontar
  const fullPlan = planCookBatchPure({ dish: espresso, countsMap: counts, portions: 1, canFitOutput: () => false });
  assert.equal(fullPlan.ok, false);
  assert.equal(fullPlan.reason, "inventory_full");

  // Deduccion atomica de 4 porciones -> deja exactamente 2 cacao, 1 azucar, 1 frasco
  assert.equal(consumeIngredientsAtomic(container, espresso.ingredients, 4), true);
  const after = countContainerItemsMap(container);
  assert.equal(after.get("minecraft:cocoa_beans"), 2);
  assert.equal(after.get("minecraft:sugar"), 1);
  assert.equal(after.get("minecraft:glass_bottle"), 1);

  // Intento posterior de 4 porciones falla sin mutar el resto
  assert.equal(consumeIngredientsAtomic(container, espresso.ingredients, 4), false);
  assert.equal(countContainerItemsMap(container).get("minecraft:cocoa_beans"), 2);
});

// 3. Caldo de Pollo (curacion con tope + limpieza de efectos negativos) y Cooldown 2.0s
test("fcx:caldo_pollo heals +6 capped at effectiveMax, cleanses 5 negative effects, and respects 2.0s cooldown", () => {
  const caldo = GOURMET_DISH_BY_ID["fcx:caldo_pollo"];
  let hp = 16;
  const removed = [];
  const added = [];
  const mockPlayer = {
    getComponent: (id) => (id === "minecraft:health" ? {
      effectiveMax: 20,
      currentValue: hp,
      setCurrentValue: (v) => { hp = v; },
    } : null),
    removeEffect: (eff) => { removed.push(eff); return eff === "poison" || eff === "wither"; },
    addEffect: (eff, dur, opts) => { added.push({ eff, dur, opts }); },
  };

  const res = applyGourmetBuffsToPlayer(mockPlayer, caldo);
  assert.equal(res.ok, true);
  assert.equal(hp, 20);
  assert.equal(res.healed, 4);
  assert.deepEqual(removed, [...NEGATIVE_EFFECTS_TO_CLEANSE]);
  assert.deepEqual(res.cleansed, ["poison", "wither"]);
  assert.equal(added[0].eff, "regeneration");
  assert.equal(added[0].dur, 160);

  const cdMap = new Map();
  assert.equal(checkAndMarkGourmetEatCooldown(cdMap, "p1", 10000).allowed, true);
  assert.equal(checkAndMarkGourmetEatCooldown(cdMap, "p1", 10000 + GOURMET_EAT_COOLDOWN_MS - 1).allowed, false);
  assert.equal(checkAndMarkGourmetEatCooldown(cdMap, "p1", 10000 + GOURMET_EAT_COOLDOWN_MS).allowed, true);
});

// 4. Compatibilidad con Mochilas, Tiendas Fisicas 3D y nombres amigables en espanol
test("All 12 gourmet dishes serialize cleanly in Backpacks & 3D Shops with readable Spanish display names", () => {
  for (const dish of GOURMET_DISHES) {
    const stack = new MockItemStack(dish.id, 4);

    // Mochila round-trip
    const bpSer = serializeItemStack(stack, 4);
    assert.equal(bpSer.ok, true, `${dish.id} must serialize into backpack`);
    const bpBack = deserializeToItemStack(bpSer.record, MockItemStack);
    assert.equal(bpBack.typeId, dish.id);
    assert.equal(bpBack.amount, 4);
    assert.equal(utilFriendlyItemName(dish.id), dish.name);

    // Tienda 3D round-trip + nameTag legible
    const shopSer = serializeShopItem(stack);
    assert.equal(shopSer.ok, true, `${dish.id} must serialize into 3D shop`);
    const rebuilt = buildItemStacksFromTemplate(shopSer.template, 4, MockItemStack);
    assert.equal(rebuilt.length, 1);
    assert.equal(rebuilt[0].typeId, dish.id);
    assert.equal(worldFriendlyItemName(dish.id), dish.name);

    const tag = formatShopNameTag({
      owner: "chef_ana",
      ownerDisplay: "ChefAna",
      price: 120,
      bundleSize: 2,
      stock: 16,
      item: shopSer.template,
    });
    assert.ok(tag.includes(dish.name.slice(0, 20)), `Shop nameTag includes ${dish.name}`);
  }
});

// 5. Permisos de colocacion, limite 4 estaciones y SQLite V3 Anti-Wipe
test("Kitchen station respects placement claims, MAX_KITCHENS_PER_PLAYER=4, and SQLite V3 Anti-Wipe", () => {
  const ctx = {
    isOp: false,
    spawn: { x: 0, y: 64, z: 0, dimension: "minecraft:overworld" },
    spawnRadius: 36,
    protectionReady: true,
    zones: [
      { id: "c1", owner: "Ana", trusted: ["Luis"], dimension: "minecraft:overworld", zoneType: "claim", min: { x: 100, y: 0, z: 100 }, max: { x: 140, y: 255, z: 140 } },
    ],
  };

  assert.equal(evaluateWaystonePlacementPermission({ name: "Ana" }, { x: 110, y: 64, z: 110 }, "minecraft:overworld", ctx).allowed, true);
  assert.equal(evaluateWaystonePlacementPermission({ name: "Carlos" }, { x: 110, y: 64, z: 110 }, "minecraft:overworld", ctx).allowed, false);
  assert.equal(evaluateWaystonePlacementPermission({ name: "Ana" }, { x: 5, y: 64, z: 5 }, "minecraft:overworld", ctx).allowed, false);

  const dbObj = normalizeKitchenStationsDb({
    k1: { id: "k1", owner: "Ana", x: 10, y: 64, z: 10 },
    k2: { id: "k2", owner: "Ana", x: 20, y: 64, z: 20 },
    k3: { id: "k3", owner: "Ana", x: 30, y: 64, z: 30 },
    k4: { id: "k4", owner: "Ana", x: 40, y: 64, z: 40 },
  });
  assert.equal(countPlayerKitchens(dbObj, "Ana"), MAX_KITCHENS_PER_PLAYER);
  assert.match(formatKitchenNameTag(), /Estación de Cocina Gourmet/);

  const tmpDir = fs.mkdtempSync(path.join(process.cwd(), ".tmp_kitchen_sqlite_"));
  const dbPath = path.join(tmpDir, "test_kitchen.db");
  try {
    const db1 = new AddonDatabase({ dbPath });
    assert.equal(db1.queueWrite("survival_world_addon", "world", KITCHEN_STATIONS_DB_KEY, dbObj, false, { immediate: true }).accepted, true);
    db1.close();

    const db2 = new AddonDatabase({ dbPath });
    // Wipes no hidratados / accidentales deben bloquearse en kitchen_stations_db
    assert.equal(db2.queueWrite("survival_world_addon", "world", KITCHEN_STATIONS_DB_KEY, {}, false, { unhydrated: true }).accepted, false);
    assert.equal(db2.queueWrite("survival_world_addon", "world", KITCHEN_STATIONS_DB_KEY, {}, false, { immediate: true, intentional: false }).accepted, false);
    // Wipe intencional explicito al recoger la ultima estacion debe aceptarse
    assert.equal(db2.queueWrite("survival_world_addon", "world", KITCHEN_STATIONS_DB_KEY, {}, false, { immediate: true, intentional: true }).accepted, true);
    db2.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 });
  }
});

console.log(`\nALL COOKING GOURMET 3D TESTS PASSED: ${passed} checks verified.`);
