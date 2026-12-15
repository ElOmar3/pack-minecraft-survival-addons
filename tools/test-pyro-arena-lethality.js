#!/usr/bin/env node
/**
 * Suite de pruebas unitarias e integracion para pyro_combat_addon v1.5.0:
 *  - 4 Tiers de letalidad ("Modo Terror") y multiplicadores admin (1.0x / 1.5x / 2.0x)
 *  - Reduccion exacta por Blindaje Anti-Polvora (fcx_rpg_blast_resist, tope 0.45)
 *  - Desgaste de armadura respetando Unbreaking sin valores negativos
 *  - Candado estricto de Totem de Inmortalidad (nunca mata via override con Totem en mano)
 *  - Snapshot RLE sin perdida, tope de volumen (<= 64,000) y restauracion diferencial por lotes
 *  - Excepcion controlada de Arena PvP solo en ACTIVE + recorte/neutralizacion anti-sangrado en borde
 *  - Limpieza exclusiva de items §8[Arena Pirotecnia] + bloqueo en mochilas y tiendas 3D
 *  - Guardia Anti-Wipe SQLite V3 en AddonDatabase para config, snapshot, stats y lethality mode
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

import {
  DEFAULT_LETHALITY_MODE,
  EXPLOSIVE_TIER_BY_ITEM,
  LETHALITY_MODE_DB_KEY,
  clampRpgBlastResist,
  computeArmorWearPoints,
  computeLethalDamageBreakdown,
  computeNextArmorDamage,
  cycleLethalityMode,
  getLethalityModeSpec,
  getLethalityTierSpec,
  inferLethalityTier,
  normalizeLethalityMode,
  planPenetratingDamageWithTotem,
} from "../behavior_packs/pyro_combat_addon/scripts/PyroLethalityLogic.js";

import {
  ARENA_CONFIG_DB_KEY,
  ARENA_KIT_LORE,
  ARENA_KIT_SPECS,
  ARENA_KILL_REWARD,
  ARENA_MIN_FREE_SLOTS,
  ARENA_SNAPSHOT_DB_KEY,
  ARENA_STATS_DB_KEY,
  ARENA_STATUS,
  ARENA_WIN_REWARD,
  MAX_ARENA_VOLUME,
  computeNormalizedBox,
  countEmptyInventorySlots,
  createArenaRestoreCursor,
  decodeArenaSnapshot,
  encodeArenaSnapshot,
  evaluateArenaExplosionPolicy,
  getTopArenaChampions,
  hasArenaKitLore,
  indexToBoxCoords,
  isArenaKitItem,
  normalizeArenaConfig,
  parseBlockToken,
  recordArenaPlayerResult,
  serializeBlockToken,
  stepArenaRestoreBatch,
  stripArenaKitItemsFromContainer,
} from "../behavior_packs/pyro_combat_addon/scripts/PyroArenaLogic.js";

import { serializeItemStack as serializeBackpackItem } from "../behavior_packs/survival_utility_addon/scripts/SurvivalPlusLogic.js";
import { serializeShopItem } from "../behavior_packs/survival_world_addon/scripts/SurvivalWorldLogic.js";

const require = createRequire(import.meta.url);
const { AddonDatabase } = require("../bridge/database.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

// 1. 4 Tiers de letalidad y multiplicadores admin
test("4 lethality tiers, multipliers (1.0x/1.5x/2.0x) and item mapping work deterministically", () => {
  assert.equal(normalizeLethalityMode("unknown"), DEFAULT_LETHALITY_MODE);
  assert.equal(getLethalityModeSpec("classic").multiplier, 1.0);
  assert.equal(getLethalityModeSpec("lethal").multiplier, 1.5);
  assert.equal(getLethalityModeSpec("brutal").multiplier, 2.0);
  assert.equal(cycleLethalityMode("classic"), "lethal");
  assert.equal(cycleLethalityMode("lethal"), "brutal");
  assert.equal(cycleLethalityMode("brutal"), "classic");

  assert.equal(getLethalityTierSpec(1).penetrationRate, 0.30);
  assert.equal(getLethalityTierSpec(2).penetrationRate, 0.45);
  assert.equal(getLethalityTierSpec(3).penetrationRate, 0.60);
  assert.equal(getLethalityTierSpec(4).penetrationRate, 0.75);
  assert.equal(Object.keys(EXPLOSIVE_TIER_BY_ITEM).length >= 50, true);
  assert.equal(inferLethalityTier({ itemId: "fcx:cara_diablo" }), 1);
  assert.equal(inferLethalityTier({ itemId: "fcx:barril_polvora" }), 2);
  assert.equal(inferLethalityTier({ itemId: "fcx:bomba_singularidad" }), 3);
  assert.equal(inferLethalityTier({ itemId: "fcx:rayo_orbital" }), 4);

  const cHit = computeLethalDamageBreakdown({ baseDamage: 20, radius: 5.2, distance: 0, lethalityTier: 4, lethalityMode: "classic" });
  const lHit = computeLethalDamageBreakdown({ baseDamage: 20, radius: 5.2, distance: 0, lethalityTier: 4, lethalityMode: "lethal" });
  const bHit = computeLethalDamageBreakdown({ baseDamage: 20, radius: 5.2, distance: 0, lethalityTier: 4, lethalityMode: "brutal" });
  assert.equal(cHit.explosiveDamage, 20);
  assert.equal(cHit.penetratingDamage, 15); // 20 * 0.75
  assert.equal(lHit.explosiveDamage, 30); // 20 * 1.5
  assert.equal(lHit.penetratingDamage, 23); // round(30 * 0.75)
  assert.equal(bHit.explosiveDamage, 40);
  assert.equal(bHit.penetratingDamage, 30);

  const t3Direct = computeLethalDamageBreakdown({ baseDamage: 18, radius: 4.5, distance: 1.0, lethalityTier: 3, lethalityMode: "lethal" });
  assert.equal(t3Direct.statusEffect, "weakness");
  assert.equal(t3Direct.statusDurationTicks, 40);
  assert.equal(t3Direct.armorWearPoints >= 2 && t3Direct.armorWearPoints <= 8, true);
});

// 2. Reduccion exacta por Blindaje Anti-Polvora (tope 0.45)
test("fcx_rpg_blast_resist caps at 0.45 and reduces both explosive and penetrating damage", () => {
  assert.equal(clampRpgBlastResist(0.95), 0.45);
  assert.equal(clampRpgBlastResist(-0.2), 0);

  const unmitigated = computeLethalDamageBreakdown({
    baseDamage: 20,
    radius: 5.2,
    distance: 0,
    lethalityTier: 4,
    lethalityMode: "lethal",
    rpgBlastResist: 0,
  });
  const armored = computeLethalDamageBreakdown({
    baseDamage: 20,
    radius: 5.2,
    distance: 0,
    lethalityTier: 4,
    lethalityMode: "lethal",
    rpgBlastResist: 0.90, // se capea a 0.45
  });
  assert.equal(armored.resist, 0.45);
  assert.equal(armored.explosiveDamage, Math.round(30 * 0.55));
  assert.equal(armored.penetratingDamage, Math.round(22.5 * 0.55));
  assert.equal(armored.absorbedSignificant, true);
  assert.equal(armored.explosiveDamage < unmitigated.explosiveDamage, true);
  assert.equal(armored.penetratingDamage < unmitigated.penetratingDamage, true);
});

// 3. Desgaste de armadura y no-negativos
test("Armor wear respects Unbreaking and never produces negative durability", () => {
  assert.equal(computeArmorWearPoints(5, 0, () => 0.99), 5);
  // With deterministic rng returning 0.9, unbreaking 3 breakChance is 0.6 + 0.1 = 0.7 -> 0 wear
  assert.equal(computeArmorWearPoints(5, 3, () => 0.9), 0);
  // With deterministic rng returning 0.1, all points apply
  assert.equal(computeArmorWearPoints(5, 3, () => 0.1), 5);

  const okDur = computeNextArmorDamage(100, 400, 8);
  assert.deepEqual(okDur, { nextDamage: 108, broken: false });

  const brokenDur = computeNextArmorDamage(398, 400, 8);
  assert.deepEqual(brokenDur, { nextDamage: 400, broken: true });

  const negClamp = computeNextArmorDamage(-15, 400, -5);
  assert.deepEqual(negClamp, { nextDamage: 0, broken: false });
});

// 4. Candado estricto de Totem de Inmortalidad
test("Totem of Undying lock prevents override kill and schedules entityExplosion finish", () => {
  const noTotem = planPenetratingDamageWithTotem(10, 18, false);
  assert.equal(noTotem.overrideDamage, 18);
  assert.equal(noTotem.followUpExplosionDamage, 0);
  assert.equal(noTotem.totemProtected, false);

  const withTotemNonLethal = planPenetratingDamageWithTotem(20, 12, true);
  assert.equal(withTotemNonLethal.overrideDamage, 12);
  assert.equal(withTotemNonLethal.followUpExplosionDamage, 0);
  assert.equal(withTotemNonLethal.totemProtected, false);

  const withTotemLethal = planPenetratingDamageWithTotem(10, 22, true);
  assert.equal(withTotemLethal.totemProtected, true);
  assert.equal(10 - withTotemLethal.overrideDamage >= 1, true, "Override damage must never drop HP below 1 when Totem is held");
  assert.equal(withTotemLethal.followUpExplosionDamage > 0, true, "Must trigger follow-up entityExplosion for Totem pop");

  const alreadyAtOne = planPenetratingDamageWithTotem(1, 22, true);
  assert.equal(alreadyAtOne.overrideDamage, 0);
  assert.equal(alreadyAtOne.followUpExplosionDamage > 0, true);
});

// 5. Volumen Arena + Compresion RLE sin perdida + Restauracion diferencial
test("Arena volume cap (<= 64,000), RLE round-trip and differential restore work accurately", () => {
  const validMax = computeNormalizedBox({ x: 0, y: 60, z: 0 }, { x: 39, y: 84, z: 63 }, "minecraft:overworld");
  assert.equal(validMax.ok, true);
  assert.equal(validMax.box.volume, MAX_ARENA_VOLUME);

  const overMax = computeNormalizedBox({ x: 0, y: 60, z: 0 }, { x: 39, y: 84, z: 64 }, "minecraft:overworld");
  assert.equal(overMax.ok, false);

  const boxRes = computeNormalizedBox({ x: 10, y: 64, z: 10 }, { x: 15, y: 67, z: 15 }, "minecraft:overworld");
  assert.equal(boxRes.ok, true);
  const box = boxRes.box; // 6 * 4 * 6 = 144 blocks

  const stairToken = serializeBlockToken("minecraft:oak_stairs", { weirdo_direction: 2, upside_down_bit: false });
  assert.deepEqual(parseBlockToken(stairToken), {
    typeId: "minecraft:oak_stairs",
    states: { weirdo_direction: 2, upside_down_bit: false },
  });

  const tokens = new Array(box.volume).fill("minecraft:air");
  // Floor at y=64
  for (let i = 0; i < box.dx * box.dz; i++) {
    tokens[i] = i % 2 === 0 ? "minecraft:stone_bricks" : stairToken;
  }
  tokens[box.volume - 1] = "minecraft:glowstone";

  const encoded = encodeArenaSnapshot(box, tokens);
  assert.equal(encoded.ok, true);
  assert.equal(encoded.snapshot.runs.length < box.volume, true);

  const decoded = decodeArenaSnapshot(encoded.snapshot);
  assert.equal(decoded.ok, true);
  assert.deepEqual(decoded.tokens, tokens);

  // Simular mundo destruido en 5 bloques y verificar restauracion diferencial en lotes de 50
  const liveWorld = [...tokens];
  liveWorld[2] = "minecraft:air";
  liveWorld[5] = "minecraft:fire";
  liveWorld[40] = "minecraft:cobblestone";
  liveWorld[41] = "minecraft:cobblestone";
  liveWorld[box.volume - 1] = "minecraft:air";

  const cursor = createArenaRestoreCursor(encoded.snapshot);
  let batches = 0;
  while (true) {
    batches++;
    const step = stepArenaRestoreBatch(cursor, 50, (coords, targetTok, linIdx) => {
      if (liveWorld[linIdx] === targetTok) return false;
      liveWorld[linIdx] = targetTok;
      return true;
    });
    if (step.done) break;
  }
  assert.equal(batches, 3); // 144 / 50 -> 3 lotes
  assert.equal(cursor.changedCount, 5);
  assert.equal(cursor.skippedCount, box.volume - 5);
  assert.deepEqual(liveWorld, tokens);
  assert.deepEqual(indexToBoxCoords(box, 0), { x: 10, y: 64, z: 10 });
});

// 6. Excepcion controlada de Arena y recorte/neutralizacion en borde
test("Arena explosion policy enforces ACTIVE status and 1-block interior border safety margin", () => {
  const { box } = computeNormalizedBox({ x: 0, y: 60, z: 0 }, { x: 20, y: 75, z: 20 }, "minecraft:overworld");

  // Fuera de estado ACTIVE siempre neutraliza dentro de la arena
  const inactive = evaluateArenaExplosionPolicy("minecraft:overworld", { x: 10, y: 65, z: 10 }, 4.0, ARENA_STATUS.IDLE, box);
  assert.equal(inactive.allowed, false);
  assert.equal(inactive.neutralized, true);

  // Interior estricto en ACTIVE permite el radio completo
  const centerOk = evaluateArenaExplosionPolicy("minecraft:overworld", { x: 10.5, y: 67.5, z: 10.5 }, 4.0, ARENA_STATUS.ACTIVE, box);
  assert.equal(centerOk.inActiveArena, true);
  assert.equal(centerOk.allowed, true);
  assert.equal(centerOk.clippedRadius, 4.0);
  assert.equal(centerOk.wasClipped, false);

  // Cerca del borde (x=18.5 -> frontera segura max+1-1 = 20.0 -> avail = 1.5 < 4.0) recorta limpiamente
  const nearEdge = evaluateArenaExplosionPolicy("minecraft:overworld", { x: 18.5, y: 67.5, z: 10.5 }, 4.0, ARENA_STATUS.ACTIVE, box);
  assert.equal(nearEdge.inActiveArena, true);
  assert.equal(nearEdge.allowed, true);
  assert.equal(nearEdge.wasClipped, true);
  assert.equal(nearEdge.clippedRadius <= 1.5, true);

  // Tocando la pared exterior (x=0.5 < min.x+1 = 1.0) neutraliza por completo
  const onBorder = evaluateArenaExplosionPolicy("minecraft:overworld", { x: 0.5, y: 67.5, z: 10.5 }, 3.0, ARENA_STATUS.ACTIVE, box);
  assert.equal(onBorder.inActiveArena, true);
  assert.equal(onBorder.allowed, false);
  assert.equal(onBorder.neutralized, true);

  // Explosion externa intentando sangrar hacia el cubo
  const bleed = evaluateArenaExplosionPolicy("minecraft:overworld", { x: -1.5, y: 67.5, z: 10.5 }, 4.0, ARENA_STATUS.ACTIVE, box);
  assert.equal(bleed.allowed, false);
  assert.equal(bleed.neutralized, true);
  assert.equal(bleed.reason, "arena_exterior_bleed");
});

// 7. Limpieza exclusiva de items con lore §8[Arena Pirotecnia] + bloqueo en mochilas y tiendas 3D
test("Arena kit cleanup only strips tagged items and backpack/shop serializers reject Arena lore", () => {
  assert.equal(ARENA_KIT_SPECS.length, ARENA_MIN_FREE_SLOTS);
  assert.equal(hasArenaKitLore([ARENA_KIT_LORE]), true);
  assert.equal(hasArenaKitLore(["Otra cosa"]), false);

  const slots = new Array(36).fill(undefined);
  slots[0] = { typeId: "minecraft:diamond_sword", amount: 1, getLore: () => ["§7Espada personal"] };
  slots[1] = { typeId: "fcx:cara_diablo", amount: 4, getLore: () => [ARENA_KIT_LORE] };
  slots[2] = { typeId: "fcx:bazuca_cohete", amount: 1, getLore: () => [ARENA_KIT_LORE] };
  slots[3] = { typeId: "minecraft:totem_of_undying", amount: 1, getLore: () => [] };

  const mockContainer = {
    size: 36,
    getItem: (i) => slots[i],
    setItem: (i, val) => { slots[i] = val; },
  };
  assert.equal(countEmptyInventorySlots(mockContainer), 32);
  assert.equal(isArenaKitItem(slots[1]), true);
  assert.equal(isArenaKitItem(slots[0]), false);

  const removed = stripArenaKitItemsFromContainer(mockContainer);
  assert.equal(removed, 2);
  assert.equal(slots[0]?.typeId, "minecraft:diamond_sword");
  assert.equal(slots[1], undefined);
  assert.equal(slots[2], undefined);
  assert.equal(slots[3]?.typeId, "minecraft:totem_of_undying");

  const arenaItemMock = {
    typeId: "fcx:esfera_plasma",
    amount: 2,
    maxAmount: 64,
    getLore: () => [ARENA_KIT_LORE],
  };
  const bpReject = serializeBackpackItem(arenaItemMock);
  assert.equal(bpReject.ok, false);
  assert.equal(bpReject.reason, "arena_kit_item");

  const shopReject = serializeShopItem(arenaItemMock);
  assert.equal(shopReject.ok, false);
  assert.equal(shopReject.reason, "arena_kit_item");
});

// 8. Ranking Top 10 campeones y premios enteros
test("Arena stats, Top 10 ranking and integer reward constants validate properly", () => {
  assert.equal(Number.isSafeInteger(ARENA_WIN_REWARD) && ARENA_WIN_REWARD === 1500, true);
  assert.equal(Number.isSafeInteger(ARENA_KILL_REWARD) && ARENA_KILL_REWARD === 300, true);

  let stats = {};
  stats = recordArenaPlayerResult(stats, "Alice", { wins: 2, kills: 7, matches: 3, earnings: 5100 });
  stats = recordArenaPlayerResult(stats, "Bob", { wins: 3, kills: 5, matches: 4, earnings: 6000 });
  stats = recordArenaPlayerResult(stats, "alice", { wins: 1, kills: 2, matches: 1, earnings: 2100 }); // same key normalized
  stats = recordArenaPlayerResult(stats, "Charlie", { wins: 3, kills: 10, matches: 4, earnings: 7500 });

  const top = getTopArenaChampions(stats, 10);
  assert.equal(top.length, 3); // no duplicate Alice
  assert.equal(top[0].name, "Charlie"); // 3W, 10K
  assert.equal(top[1].name, "alice"); // 3W, 9K
  assert.equal(top[2].name, "Bob"); // 3W, 5K
});

// 9. SQLite V3 Anti-Wipe guard en AddonDatabase
test("SQLite AddonDatabase Anti-Wipe protects pyro arena collections and lethality mode", () => {
  const tmpDir = path.join(process.cwd(), ".tmp", `test_pyro_arena_${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  const dbPath = path.join(tmpDir, "test.db");
  const db = new AddonDatabase({ dbPath, startupWipeGraceMs: 60000 });

  try {
    const cfg = normalizeArenaConfig({
      pos1: { x: 0, y: 64, z: 0, dimension: "minecraft:overworld" },
      pos2: { x: 10, y: 74, z: 10, dimension: "minecraft:overworld" },
      lobby: { x: -5, y: 64, z: -5, dimension: "minecraft:overworld" },
      spawns: [
        { x: 2, y: 65, z: 2, dimension: "minecraft:overworld" },
        { x: 8, y: 65, z: 8, dimension: "minecraft:overworld" },
      ],
    });
    const snap = {
      version: 1,
      box: cfg.box,
      totalBlocks: 10,
      palette: ["minecraft:stone"],
      runs: [[0, 10]],
      capturedAt: Date.now(),
    };
    const stats = { alice: { name: "Alice", wins: 1, kills: 2, matches: 1, earnings: 2100, updatedAt: Date.now() } };

    assert.equal(db.queueWrite("pyro_combat_addon", "world", ARENA_CONFIG_DB_KEY, cfg, false, { immediate: true }).accepted, true);
    assert.equal(db.queueWrite("pyro_combat_addon", "world", ARENA_SNAPSHOT_DB_KEY, snap, false, { immediate: true }).accepted, true);
    assert.equal(db.queueWrite("pyro_combat_addon", "world", ARENA_STATS_DB_KEY, stats, false, { immediate: true }).accepted, true);
    assert.equal(db.queueWrite("pyro_combat_addon", "world", LETHALITY_MODE_DB_KEY, "brutal", false, { immediate: true }).accepted, true);

    // Intentar borrar sin hidratacion debe bloquearse
    assert.equal(db.queueWrite("pyro_combat_addon", "world", ARENA_CONFIG_DB_KEY, {}, false, { unhydrated: true }).accepted, false);
    assert.equal(db.queueWrite("pyro_combat_addon", "world", ARENA_SNAPSHOT_DB_KEY, {}, false, { unhydrated: true }).accepted, false);
    assert.equal(db.queueWrite("pyro_combat_addon", "world", ARENA_STATS_DB_KEY, {}, false, { unhydrated: true }).accepted, false);
    assert.equal(db.queueWrite("pyro_combat_addon", "world", LETHALITY_MODE_DB_KEY, "", false, { unhydrated: true }).accepted, false);

    // Vaciar coleccion sin intentional:true debe bloquearse
    assert.equal(db.queueWrite("pyro_combat_addon", "world", ARENA_STATS_DB_KEY, {}, false, {}).accepted, false);
    // Sobrescribir fcx_pc_lethality_mode con vacio durante startup grace sin intentional debe bloquearse
    assert.equal(db.queueWrite("pyro_combat_addon", "world", LETHALITY_MODE_DB_KEY, "", false, {}).accepted, false);

    db.flush();
    db.close();

    // Reinicio frio y re-lectura intacta
    const db2 = new AddonDatabase({ dbPath, startupWipeGraceMs: 60000 });
    const modeVal = db2.getCurrentEffectiveValue("pyro_combat_addon", "world", LETHALITY_MODE_DB_KEY).value;
    assert.equal(modeVal, "brutal");
    assert.equal(JSON.parse(db2.getCurrentEffectiveValue("pyro_combat_addon", "world", ARENA_STATS_DB_KEY).value).alice.wins, 1);
    assert.equal(JSON.parse(db2.getCurrentEffectiveValue("pyro_combat_addon", "world", ARENA_SNAPSHOT_DB_KEY).value).runs[0][1], 10);
    db2.close();
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 40 });
    } catch (e) {}
    try {
      const tmpRoot = path.join(process.cwd(), ".tmp");
      if (fs.existsSync(tmpRoot) && fs.readdirSync(tmpRoot).length === 0) {
        fs.rmSync(tmpRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 40 });
      }
    } catch (e) {}
  }
});

console.log(`\nALL PYRO ARENA & LETHALITY TESTS PASSED: ${passed} checks verified.`);
