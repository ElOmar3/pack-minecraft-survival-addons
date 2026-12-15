#!/usr/bin/env node
/**
 * Suite de pruebas unitarias e integracion para survival_rpg_addon (Survival+ Paso 3):
 *  - Parseo y escritura de lore para los 10 encantamientos custom
 *  - Compatibilidad por tipo de item, tope 3 encantamientos por item, upgrade I->II->III
 *  - Extraccion / desencantado atomico a pergamino y libro encantado
 *  - Blindaje Anti-Polvora + Ingenieria y Polvora acoplado a pyro_combat_addon (tope 0.45 dmg / 0.40 kb)
 *  - Curva XP y subida de niveles de las 6 ramas RPG (hasta nivel 25) + Top 10
 *  - Anillo anti-exploit de bloques colocados por jugadores (500 coords max)
 *  - Guardia Anti-Wipe SQLite V3 en AddonDatabase para rpg_skills_db y arcane_tables_db
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

import {
  ADDON_ID,
  ARCANE_TABLES_DB_KEY,
  CUSTOM_ENCHANTS,
  CUSTOM_ENCHANT_ORDER,
  MAX_BLAST_KB_REDUCTION,
  MAX_BLAST_RESIST,
  MAX_CUSTOM_ENCHANTS_PER_ITEM,
  MAX_SKILL_LEVEL,
  PLACED_BLOCK_RING_LIMIT,
  PlacedBlockRingBuffer,
  RPG_SKILLS_DB_KEY,
  RPG_SKILL_ORDER,
  applyBlastResistanceToDamage,
  applyCustomEnchantToLore,
  awardRpgSkillXp,
  buildInscribedScrollData,
  canApplyCustomEnchantToLore,
  computeBlastKnockbackScale,
  computeSkillPassiveBonuses,
  computeTotalBlastResistance,
  ensurePlayerRpgProfile,
  evaluateArcaneTablePlacementPermission,
  getCustomEnchantLevel,
  getTopRpgPlayers,
  isItemCompatibleWithEnchant,
  normalizeArcaneTablesDb,
  normalizeRpgSkillsDb,
  parseCustomEnchantsFromLore,
  parseScrollCustomEnchant,
  removeCustomEnchantFromLore,
  xpRequiredForLevel,
} from "../behavior_packs/survival_rpg_addon/scripts/SurvivalRpgLogic.js";

const require = createRequire(import.meta.url);
const { AddonDatabase } = require("../bridge/database.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

// 1. Lore parse/write de los 10 encantamientos custom + compatibilidad + tope 3 + upgrade I->II->III
test("Custom enchantments lore parse/write respects compatibility, level I->III upgrades and 3-enchant cap", () => {
  assert.equal(CUSTOM_ENCHANT_ORDER.length, 10);

  let pickLore = ["§7Pico del servidor"];
  assert.equal(isItemCompatibleWithEnchant("minecraft:netherite_pickaxe", "iman"), true);
  assert.equal(isItemCompatibleWithEnchant("minecraft:netherite_pickaxe", "auto_fundicion"), true);
  assert.equal(isItemCompatibleWithEnchant("minecraft:netherite_pickaxe", "sabiduria"), true);
  assert.equal(isItemCompatibleWithEnchant("minecraft:netherite_pickaxe", "blindaje_antipolvora"), false);
  assert.equal(isItemCompatibleWithEnchant("fcx:mochila_diamante", "reconstruccion"), false);

  // Subir Sabiduria I -> II -> III
  for (let lvl = 1; lvl <= 3; lvl++) {
    const chk = canApplyCustomEnchantToLore(pickLore, "minecraft:diamond_pickaxe", "sabiduria");
    assert.equal(chk.ok, true);
    assert.equal(chk.nextLevel, lvl);
    pickLore = applyCustomEnchantToLore(pickLore, "sabiduria", lvl);
  }
  assert.equal(canApplyCustomEnchantToLore(pickLore, "minecraft:diamond_pickaxe", "sabiduria").ok, false);

  pickLore = applyCustomEnchantToLore(pickLore, "iman", 1);
  pickLore = applyCustomEnchantToLore(pickLore, "auto_fundicion", 1);
  const parsedPick = parseCustomEnchantsFromLore(pickLore);
  assert.equal(parsedPick.length, MAX_CUSTOM_ENCHANTS_PER_ITEM);
  assert.equal(getCustomEnchantLevel(pickLore, "sabiduria"), 3);
  assert.equal(pickLore[0], "§7Pico del servidor");

  // Un 4to encantamiento distinto debe bloquearse por tope 3/3
  const fourth = canApplyCustomEnchantToLore(pickLore, "minecraft:diamond_pickaxe", "reconstruccion");
  assert.equal(fourth.ok, false);
  assert.equal(fourth.reason, "max_custom_enchants_reached");
});

// 2. Extraccion / desencantado y transferencia por pergamino arcano
test("Disenchanting extracts custom enchant cleanly to scroll and re-applies preserving existing lore", () => {
  let armorLore = applyCustomEnchantToLore([], "blindaje_antipolvora", 2);
  armorLore = applyCustomEnchantToLore(armorLore, "reconstruccion", 1);

  const rem = removeCustomEnchantFromLore(armorLore, "blindaje_antipolvora");
  assert.equal(rem.removed, true);
  assert.equal(rem.level, 2);
  assert.equal(getCustomEnchantLevel(rem.lore, "blindaje_antipolvora"), 0);
  assert.equal(getCustomEnchantLevel(rem.lore, "reconstruccion"), 1);

  const scrollData = buildInscribedScrollData("blindaje_antipolvora", rem.level);
  assert.equal(scrollData.lore[0], "§d✦ Blindaje Anti-Pólvora II");
  const parsedScroll = parseScrollCustomEnchant(scrollData.lore);
  assert.equal(parsedScroll.id, "blindaje_antipolvora");
  assert.equal(parsedScroll.level, 2);

  const bootsCheck = canApplyCustomEnchantToLore([], "minecraft:diamond_boots", parsedScroll.id, parsedScroll.level);
  assert.equal(bootsCheck.ok, true);
  const nextBootsLore = applyCustomEnchantToLore([], parsedScroll.id, parsedScroll.level);
  assert.equal(getCustomEnchantLevel(nextBootsLore, "blindaje_antipolvora"), 2);
});

// 3. Blindaje Anti-Polvora + Ingenieria y acoplamiento pyro_combat_addon
test("Blast resistance combines armor lore + engineering level with strict 0.45 damage / 0.40 knockback caps", () => {
  const fullSetTier3 = [
    ["§d✦ Blindaje Anti-Pólvora III"],
    ["§d✦ Blindaje Anti-Pólvora III"],
    ["§d✦ Blindaje Anti-Pólvora III"],
    ["§d✦ Blindaje Anti-Pólvora III"],
  ];
  // 4 piezas * 3 * 0.04 = 0.48 -> cap estricto 0.45 incluso antes de ingenieria 25
  const maxResist = computeTotalBlastResistance(fullSetTier3, 25);
  assert.equal(maxResist, MAX_BLAST_RESIST);
  assert.equal(applyBlastResistanceToDamage(100, maxResist), 55);
  assert.equal(computeBlastKnockbackScale(maxResist), Number((1 - MAX_BLAST_KB_REDUCTION).toFixed(4)));

  // Combinacion realista: 2 piezas nivel II (+0.16) + Ingenieria Lv.17 (+0.10) = 0.26
  const midResist = computeTotalBlastResistance([["§d✦ Blindaje Anti-Pólvora II"], ["§d✦ Blindaje Anti-Pólvora II"], [], []], 17);
  assert.equal(midResist, 0.26);
  assert.equal(applyBlastResistanceToDamage(20, midResist), 15);
  assert.equal(computeBlastKnockbackScale(midResist), 0.74);

  // Verificar que pyro_combat_addon lee fcx_rpg_blast_resist con topes
  const pyroSrc = fs.readFileSync(path.join(process.cwd(), "behavior_packs", "pyro_combat_addon", "scripts", "main.js"), "utf8");
  assert.equal(pyroSrc.includes("fcx_rpg_blast_resist"), true);
  assert.equal(pyroSrc.includes("applyRpgBlastResistDamage"), true);
});

// 4. Curva XP, subida de niveles de las 6 ramas RPG y Top 10
test("6 RPG branches progress monotonically up to level 25 and rank accurately in Top 10", () => {
  assert.equal(RPG_SKILL_ORDER.length, 6);
  const db = normalizeRpgSkillsDb({});
  const ana = ensurePlayerRpgProfile(db, "Ana", "Ana");
  const luis = ensurePlayerRpgProfile(db, "Luis", "Luis");

  const req1 = xpRequiredForLevel(1);
  const req2 = xpRequiredForLevel(2);
  assert.equal(req1, 120);
  assert.ok(req2 > req1);

  const lvlRes = awardRpgSkillXp(ana, "mining", req1 + req2 + 25);
  assert.equal(lvlRes.leveledUp, true);
  assert.equal(lvlRes.oldLevel, 1);
  assert.equal(lvlRes.newLevel, 3);
  assert.equal(lvlRes.currentXp, 25);

  // Subir engineering al maximo 25
  let huge = 0;
  for (let l = 1; l < MAX_SKILL_LEVEL; l++) huge += xpRequiredForLevel(l);
  const capRes = awardRpgSkillXp(ana, "engineering", huge + 99999);
  assert.equal(capRes.newLevel, MAX_SKILL_LEVEL);
  assert.equal(capRes.maxed, true);

  const bonuses = computeSkillPassiveBonuses(ana);
  assert.equal(bonuses.engineeringBlastBonus, 0.15);
  assert.equal(bonuses.engineeringPowderSaveChance, 0.25);

  awardRpgSkillXp(luis, "combat", 200);
  const top = getTopRpgPlayers(db, 10);
  assert.equal(top[0].displayName, "Ana");
  assert.equal(top[1].displayName, "Luis");
});

// 5. Anillo anti-exploit de bloques colocados por jugadores (limite 500)
test("PlacedBlockRingBuffer blocks infinite RPG XP farming and evicts strictly at limit", () => {
  const ring = new PlacedBlockRingBuffer(PLACED_BLOCK_RING_LIMIT);
  ring.markPlaced("minecraft:overworld", { x: 10, y: 64, z: -20 });
  assert.equal(ring.hasPlaced("overworld", { x: 10.7, y: 64.2, z: -19.1 }), true);
  assert.equal(ring.consumeIfPlaced("minecraft:overworld", { x: 10, y: 64, z: -20 }), true);
  assert.equal(ring.consumeIfPlaced("minecraft:overworld", { x: 10, y: 64, z: -20 }), false);

  for (let i = 0; i < PLACED_BLOCK_RING_LIMIT + 40; i++) {
    ring.markPlaced("minecraft:overworld", { x: i, y: 64, z: 0 });
  }
  assert.equal(ring.set.size, PLACED_BLOCK_RING_LIMIT);
  assert.equal(ring.hasPlaced("minecraft:overworld", { x: 0, y: 64, z: 0 }), false);
  assert.equal(ring.hasPlaced("minecraft:overworld", { x: PLACED_BLOCK_RING_LIMIT + 39, y: 64, z: 0 }), true);
});

// 6. Permisos Mesa Arcana + Guardia Anti-Wipe SQLite V3 para rpg_skills_db y arcane_tables_db
test("Arcane table permissions block Spawn/foreign claims and AddonDatabase blocks accidental empty wipes", () => {
  const ctx = {
    isOp: false,
    spawn: { x: 0, y: 64, z: 0, dimension: "minecraft:overworld" },
    spawnRadius: 36,
    protectionReady: true,
    zones: [
      { id: "c1", owner: "Ana", trusted: ["Luis"], dimension: "minecraft:overworld", zoneType: "claim", min: { x: 50, y: 0, z: 50 }, max: { x: 80, y: 255, z: 80 } },
    ],
  };
  assert.equal(evaluateArcaneTablePlacementPermission({ name: "Ana" }, { x: 60, y: 64, z: 60 }, "minecraft:overworld", ctx).allowed, true);
  assert.equal(evaluateArcaneTablePlacementPermission({ name: "Carlos" }, { x: 60, y: 64, z: 60 }, "minecraft:overworld", ctx).allowed, false);
  assert.equal(evaluateArcaneTablePlacementPermission({ name: "Ana" }, { x: 5, y: 64, z: 5 }, "minecraft:overworld", ctx).allowed, false);
  assert.equal(evaluateArcaneTablePlacementPermission({ name: "Carlos" }, { x: 300, y: 64, z: 300 }, "minecraft:overworld", ctx).allowed, true);

  const tmpDir = path.join(process.cwd(), ".tmp", "test_survival_rpg");
  const dbPath = path.join(tmpDir, "rpg.db");
  fs.rmSync(tmpDir, { recursive: true, force: true });

  try {
    const db = new AddonDatabase({ dbPath, startupWipeGraceMs: 30000 });

    const r1 = db.queueWrite(ADDON_ID, "world", RPG_SKILLS_DB_KEY, {
      ana: { displayName: "Ana", skills: { mining: { level: 5, xp: 40 } } },
    }, false, { immediate: true });
    assert.equal(r1.accepted, true);

    const r2 = db.queueWrite(ADDON_ID, "world", ARCANE_TABLES_DB_KEY, {
      arc_1: { id: "arc_1", owner: "ana", dimension: "minecraft:overworld", x: 60, y: 64, z: 60 },
    }, false, { immediate: true });
    assert.equal(r2.accepted, true);

    // Intento de wipe no intencional debe ser bloqueado
    const w1 = db.queueWrite(ADDON_ID, "world", RPG_SKILLS_DB_KEY, {}, false, { unhydrated: false });
    assert.equal(w1.accepted, false);
    assert.ok(w1.reason.startsWith("empty_collection_wipe_blocked"));

    const w2 = db.queueWrite(ADDON_ID, "world", ARCANE_TABLES_DB_KEY, {}, false, { unhydrated: true });
    assert.equal(w2.accepted, false);
    assert.ok(w2.reason.startsWith("unhydrated_wipe_blocked"));

    // Retiro intencional de la ultima mesa arcana SI debe permitirse
    const w3 = db.queueWrite(ADDON_ID, "world", ARCANE_TABLES_DB_KEY, {}, false, { immediate: true, intentional: true });
    assert.equal(w3.accepted, true);

    const tablesLoaded = normalizeArcaneTablesDb(db.selectByAddonStmt.all(ADDON_ID).find((x) => x.key === ARCANE_TABLES_DB_KEY)?.value);
    assert.equal(Object.keys(tablesLoaded).length, 0);

    db.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    const tmpRoot = path.join(process.cwd(), ".tmp");
    if (fs.existsSync(tmpRoot) && fs.readdirSync(tmpRoot).length === 0) {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  }
});

console.log(`\nResultado test-survival-rpg: ${passed} passed, 0 failed.`);
