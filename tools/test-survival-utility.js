#!/usr/bin/env node
/**
 * Suite de pruebas unitarias e integracion para survival_utility_addon (Survival+ Paso 1):
 *  - Serializacion/deserializacion de items de mochila (enchants, lore, durabilidad)
 *  - Rechazo de items anidados no serializables (shulker_box, bundle, fcx:mochila_*, written_book)
 *  - Apilado, limite de ranuras y auto-promocion de tier sin perdida de items
 *  - Limites y normalizacion de mascotas (MAX_STORED_PETS = 5, MAX_FALLEN_PETS = 5)
 *  - Persistencia blindada en SQLite V3 (bridge/database.js: bloqueo anti-wipe de bp_inv_ y pets_db_)
 *  - Limites Tala Inteligente (MAX_TREE_LOGS = 48) y Mineria en Veta (MAX_VEIN_ORES = 28)
 *  - Respeto a claims protegidos (dueno/trusted/ajeno/safezone/Spawn)
 *  - Activacion de ventana de gracia Anticheat V2 (fcx_ac_break_grace_until)
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

import {
  ADDON_ID,
  BACKPACK_DB_KEY,
  BACKPACK_TIERS,
  BREAK_GRACE_PROP,
  MAX_FALLEN_PETS,
  MAX_STORED_PETS,
  MAX_TREE_LOGS,
  MAX_VEIN_ORES,
  ORE_DEFINITIONS,
  PETS_DB_KEY,
  addFallenPetToState,
  addRecordToBackpackState,
  addStoredPetToState,
  computeOreDropCount,
  deserializeToItemStack,
  evaluateBlockPermission,
  getPickaxeTier,
  grantAnticheatBreakGrace,
  isForbiddenBackpackItemId,
  normalizeBackpackState,
  normalizePetsState,
  planChainBlocks,
  resolveEffectiveBackpackTier,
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

// 1. Serializacion y deserializacion fiel
test("Backpack item serialization preserves nameTag, lore, damage and enchants", () => {
  const sword = new MockItemStack("minecraft:diamond_sword", 1);
  sword.nameTag = "§bFilo del Norte";
  sword.setLore(["§7Forjada en Survival+", "§eUnica"]);
  sword.getComponent("minecraft:durability").damage = 142;
  sword.getComponent("minecraft:enchantable").addEnchantment({ type: { id: "sharpness" }, level: 5 });
  sword.getComponent("minecraft:enchantable").addEnchantment({ type: { id: "unbreaking" }, level: 3 });

  const ser = serializeItemStack(sword);
  assert.equal(ser.ok, true);
  assert.equal(ser.record.typeId, "minecraft:diamond_sword");
  assert.equal(ser.record.damage, 142);
  assert.equal(ser.record.enchants.length, 2);

  const restored = deserializeToItemStack(ser.record, MockItemStack, MockEnchantmentTypes);
  assert.equal(restored.typeId, "minecraft:diamond_sword");
  assert.equal(restored.nameTag, "§bFilo del Norte");
  assert.deepEqual(restored.getLore(), ["§7Forjada en Survival+", "§eUnica"]);
  assert.equal(restored.getComponent("minecraft:durability").damage, 142);
  assert.equal(restored.getComponent("minecraft:enchantable").getEnchantments().length, 2);
});

// 2. Rechazo de items anidados no serializables
test("Backpack rejects nested/non-serializable items (shulker, bundle, backpack, written_book)", () => {
  const forbidden = [
    "minecraft:shulker_box",
    "minecraft:red_shulker_box",
    "minecraft:bundle",
    "minecraft:blue_bundle",
    "fcx:mochila_cuero",
    "fcx:mochila_netherita",
    "minecraft:written_book",
    "minecraft:writable_book",
  ];
  for (const id of forbidden) {
    assert.equal(isForbiddenBackpackItemId(id), true, `Debe prohibir ${id}`);
    const ser = serializeItemStack(new MockItemStack(id, 1));
    assert.equal(ser.ok, false);
    assert.equal(ser.reason, "forbidden_nested_item");
  }
  assert.equal(isForbiddenBackpackItemId("minecraft:diamond"), false);
  assert.equal(isForbiddenBackpackItemId("fcx:silbato_mascotas"), false);
});

// 3. Limites de ranuras, stacking y auto-promocion de tier
test("Backpack enforces slot capacities and promotes tier without losing items", () => {
  let state = normalizeBackpackState({ tier: 1, slots: [] });
  assert.equal(BACKPACK_TIERS[state.tier].slots, 9);

  for (let i = 0; i < 9; i++) {
    const res = addRecordToBackpackState(state, { typeId: `minecraft:stone_${i}`, amount: 32 }, 64);
    assert.equal(res.ok, true);
    state.slots = res.slots;
  }
  // Ranura 10 en Tier 1 debe rechazarse
  const overflow = addRecordToBackpackState(state, { typeId: "minecraft:diamond", amount: 5 }, 64);
  assert.equal(overflow.ok, false);
  assert.equal(overflow.reason, "backpack_full");

  // Auto-promocion por tener Mochila de Diamante (Tier 3 = 27 ranuras) conserva los 9 items previos
  const promoted = resolveEffectiveBackpackTier(state.tier, 0, 3);
  assert.equal(promoted, 3);
  state.tier = promoted;
  assert.equal(state.slots.length, 9);

  const afterPromo = addRecordToBackpackState(state, { typeId: "minecraft:diamond", amount: 5 }, 64);
  assert.equal(afterPromo.ok, true);
  state.slots = afterPromo.slots;
  assert.equal(state.slots.length, 10);
});

// 4. Mascotas: limites 5 vivas + 5 caidas y especies soportadas
test("Pet whistle enforces 5 stored + 5 fallen limits and valid species", () => {
  let pets = normalizePetsState(null);
  for (let i = 0; i < MAX_STORED_PETS; i++) {
    const r = addStoredPetToState(pets, { id: `p${i}`, typeId: "minecraft:wolf", nameTag: `Lobo${i}` });
    assert.equal(r.ok, true);
    pets = r.state;
  }
  const extra = addStoredPetToState(pets, { id: "p5", typeId: "minecraft:cat", nameTag: "Michi" });
  assert.equal(extra.ok, false);
  assert.equal(extra.reason, "limit_reached");

  const badSpecies = addStoredPetToState(normalizePetsState(null), { id: "bad", typeId: "minecraft:creeper" });
  assert.equal(badSpecies.ok, false);

  for (let i = 0; i < MAX_FALLEN_PETS + 2; i++) {
    const fr = addFallenPetToState(pets, { id: `f${i}`, typeId: "minecraft:horse", nameTag: `Corcel${i}` });
    assert.equal(fr.ok, true);
    pets = fr.state;
  }
  assert.equal(pets.fallen.length, MAX_FALLEN_PETS);
});

// 5. SQLite V3 anti-wipe guard para bp_inv_ y pets_db_
test("SQLite bridge protects bp_inv_ and pets_db_ from unhydrated/accidental empty wipes", () => {
  const tmpDir = path.join(process.cwd(), ".tmp", "test_sp_sqlite");
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });
  const dbPath = path.join(tmpDir, "test_sp.db");
  const db = new AddonDatabase({ dbPath, startupWipeGraceMs: 30000 });
  try {
    const bpPayload = { tier: 2, slots: [{ typeId: "minecraft:diamond", amount: 12 }], updatedAt: Date.now() };
    const petPayload = { stored: [{ id: "p1", typeId: "minecraft:wolf", nameTag: "Rex" }], fallen: [], updatedAt: Date.now() };

    assert.equal(db.queueWrite(ADDON_ID, "steve", BACKPACK_DB_KEY, bpPayload, false, { immediate: true }).accepted, true);
    assert.equal(db.queueWrite(ADDON_ID, "steve", PETS_DB_KEY, petPayload, false, { immediate: true }).accepted, true);

    // Intento no hidratado de sobreescribir con vacio -> BLOQUEADO
    const blockedUnhydrated = db.queueWrite(ADDON_ID, "steve", BACKPACK_DB_KEY, { tier: 2, slots: [] }, false, { unhydrated: true });
    assert.equal(blockedUnhydrated.accepted, false);

    // Intento de wipe de pets sin intentional dentro de ventana startup -> BLOQUEADO
    const blockedPets = db.queueWrite(ADDON_ID, "steve", PETS_DB_KEY, { stored: [], fallen: [] }, true, { immediate: true, intentional: false });
    assert.equal(blockedPets.accepted, false);

    // Borrado / vaciado explicito intentional -> ACEPTADO
    const allowedIntentional = db.queueWrite(ADDON_ID, "steve", PETS_DB_KEY, { stored: [], fallen: [] }, true, { immediate: true, intentional: true });
    assert.equal(allowedIntentional.accepted, true);

    const rows = db.getAddonData(ADDON_ID);
    const bpRow = rows.find((r) => r.key === BACKPACK_DB_KEY);
    assert.ok(bpRow);
    assert.equal(JSON.parse(bpRow.value).slots[0].amount, 12);
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    const tmpRoot = path.join(process.cwd(), ".tmp");
    if (fs.existsSync(tmpRoot) && fs.readdirSync(tmpRoot).length === 0) fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

// 6. Limites BFS de Tala Inteligente (48) y Mineria en Veta (28) + Fortuna/Pickaxe tier
test("Tree feller and vein miner BFS enforce MAX_TREE_LOGS (48) and MAX_VEIN_ORES (28)", () => {
  const bigForestMap = new Map();
  for (let y = 64; y < 140; y++) {
    bigForestMap.set(`0:${y}:0`, "minecraft:oak_log");
  }
  const treePlan = planChainBlocks({
    startPos: { x: 0, y: 64, z: 0 },
    dimId: "minecraft:overworld",
    maxBlocks: MAX_TREE_LOGS - 1,
    maxDeltaY: 80,
    getBlockType: (p) => bigForestMap.get(`${p.x}:${p.y}:${p.z}`) || "minecraft:air",
    isTargetBlock: (id) => id === "minecraft:oak_log",
  });
  assert.equal(treePlan.blocks.length, MAX_TREE_LOGS - 1);

  const bigVeinMap = new Map();
  for (let x = 0; x < 5; x++) {
    for (let y = 0; y < 5; y++) {
      for (let z = 0; z < 5; z++) {
        bigVeinMap.set(`${x}:${y}:${z}`, "minecraft:deepslate_diamond_ore");
      }
    }
  }
  const veinPlan = planChainBlocks({
    startPos: { x: 0, y: 0, z: 0 },
    dimId: "minecraft:overworld",
    maxBlocks: MAX_VEIN_ORES - 1,
    getBlockType: (p) => bigVeinMap.get(`${p.x}:${p.y}:${p.z}`) || "minecraft:stone",
    isTargetBlock: (id) => ORE_DEFINITIONS[id]?.family === "diamond",
  });
  assert.equal(veinPlan.blocks.length, MAX_VEIN_ORES - 1);

  assert.equal(getPickaxeTier("minecraft:stone_pickaxe") < ORE_DEFINITIONS["minecraft:diamond_ore"].minTier, true);
  assert.equal(getPickaxeTier("minecraft:iron_pickaxe") >= ORE_DEFINITIONS["minecraft:diamond_ore"].minTier, true);
  assert.equal(computeOreDropCount(ORE_DEFINITIONS["minecraft:ancient_debris"], 3), 1);
  assert.ok(computeOreDropCount(ORE_DEFINITIONS["minecraft:diamond_ore"], 3, () => 0.99) >= 2);
});

// 7. Respeto estricto a Claims, Safezones y Spawn
test("Chain blocks strictly respect foreign claims, safezones and Spawn while allowing owner/trusted", () => {
  const zones = [
    { id: "c_own", owner: "Alex", trusted: ["Steve"], dimension: "minecraft:overworld", min: { x: 100, y: 0, z: 100 }, max: { x: 120, y: 255, z: 120 } },
    { id: "c_other", owner: "Villano", trusted: [], dimension: "minecraft:overworld", min: { x: 121, y: 0, z: 100 }, max: { x: 140, y: 255, z: 120 } },
    { id: "safe", isAdmin: true, zoneType: "safezone", dimension: "minecraft:overworld", min: { x: 200, y: 0, z: 200 }, max: { x: 220, y: 255, z: 220 } },
  ];
  const ctxAlex = {
    isOp: false,
    spawn: { x: 2, y: 69, z: 1, dimension: "minecraft:overworld" },
    spawnRadius: 36,
    protectionReady: true,
    zones,
  };
  const ctxSteve = { ...ctxAlex };

  // Dueno y trusted permitidos en su claim
  assert.equal(evaluateBlockPermission({ name: "Alex" }, { x: 110, y: 64, z: 110 }, "minecraft:overworld", ctxAlex).allowed, true);
  assert.equal(evaluateBlockPermission({ name: "steve" }, { x: 110, y: 64, z: 110 }, "minecraft:overworld", ctxSteve).allowed, true);
  // Claim ajeno bloqueado
  assert.equal(evaluateBlockPermission({ name: "Alex" }, { x: 125, y: 64, z: 110 }, "minecraft:overworld", ctxAlex).allowed, false);
  // Safezone bloqueado
  assert.equal(evaluateBlockPermission({ name: "Alex" }, { x: 205, y: 64, z: 205 }, "minecraft:overworld", ctxAlex).allowed, false);
  // Spawn bloqueado
  assert.equal(evaluateBlockPermission({ name: "Alex" }, { x: 10, y: 69, z: 10 }, "minecraft:overworld", ctxAlex).allowed, false);
  // BFS detiene propagacion hacia claim ajeno sin cortar dentro del claim propio
  const splitVein = new Map([
    ["120:64:110", "minecraft:iron_ore"],
    ["121:64:110", "minecraft:iron_ore"], // cruzando al claim de Villano
  ]);
  const splitPlan = planChainBlocks({
    startPos: { x: 119, y: 64, z: 110 },
    dimId: "minecraft:overworld",
    maxBlocks: MAX_VEIN_ORES - 1,
    getBlockType: (p) => splitVein.get(`${p.x}:${p.y}:${p.z}`) || "minecraft:stone",
    isTargetBlock: (id) => id === "minecraft:iron_ore",
    canModifyBlock: (p, d) => evaluateBlockPermission({ name: "Alex" }, p, d, ctxAlex).allowed,
  });
  assert.equal(splitPlan.blocks.length, 1);
  assert.equal(splitPlan.blocks[0].x, 120);
  assert.equal(splitPlan.blockedCount, 1);
});

// 8. Activacion de ventana de gracia Anticheat V2 (fcx_ac_break_grace_until)
test("Anticheat V2 fcx_ac_break_grace_until is activated monotonically", () => {
  const props = {};
  const mockPlayer = {
    isValid: true,
    getDynamicProperty: (k) => props[k],
    setDynamicProperty: (k, v) => { props[k] = v; },
  };
  const t0 = 1000000;
  const until = grantAnticheatBreakGrace(mockPlayer, 3000, t0);
  assert.equal(until, t0 + 3000);
  assert.equal(props[BREAK_GRACE_PROP], t0 + 3000);
  // No reduce si ya existe una ventana mayor
  const shorter = grantAnticheatBreakGrace(mockPlayer, 1000, t0 + 500);
  assert.equal(shorter, t0 + 3000);
});

console.log(`\nALL TESTS PASSED: ${passed}/8 pruebas Survival+ en verde.`);
