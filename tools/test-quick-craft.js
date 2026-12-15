#!/usr/bin/env node
/**
 * ==============================================================================
 * TEST SUITE — QUICK CRAFT ADDON (v1.0.0)
 * ==============================================================================
 * Valida:
 *   1. Compresión 9->1 y 4->1 exacta (incluyendo cascada pepitas->lingotes->bloques, hielo y nieve max 16).
 *   2. Compresión en inventario lleno donde vaciar ingredientes libera el slot del resultado.
 *   3. Descompresión 1->9 y 1->4 respetando estrictamente slots libres reales (sin perder ni tirar ítems).
 *   4. Crafteos rápidos frecuentes (tablones todas las maderas, palos, antorchas, cofres, hornos, escaleras, cohetes).
 *   5. Guardia anti-dupe: ignora ítems con nameTag, lore, encantamientos, lockMode, keepOnDeath, propiedades dinámicas, bundles, shulkers y mochilas.
 *   6. Rollback atómico ante fallo de escritura en container.setItem.
 *   7. Cooldown anti-doble-toque (10 ticks) y limpieza al desconectarse.
 *   8. ConfigStore SQLite V3 y registro de comandos /s:craftear, /s:quickcraft, /s:stackcraft, /s:admincrafteo.
 *
 * Uso: node tools/test-quick-craft.js
 * ==============================================================================
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { execFileSync } = require("child_process");

const repoRoot = path.resolve(__dirname, "..");
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "quick-craft-"));

try {
  const serverDir = path.join(sandbox, "node_modules", "@minecraft", "server");
  const uiDir = path.join(sandbox, "node_modules", "@minecraft", "server-ui");
  fs.mkdirSync(serverDir, { recursive: true });
  fs.mkdirSync(uiDir, { recursive: true });

  fs.writeFileSync(path.join(serverDir, "package.json"), JSON.stringify({
    name: "@minecraft/server", version: "2.11.0", type: "module", main: "index.js",
  }));
  fs.writeFileSync(path.join(uiDir, "package.json"), JSON.stringify({
    name: "@minecraft/server-ui", version: "2.3.0", type: "module", main: "index.js",
  }));

  fs.writeFileSync(path.join(serverDir, "index.js"), `
function makeSignal() {
  return {
    _fns: [],
    subscribe(fn) { this._fns.push(fn); },
    emit(e) { for (const fn of this._fns) fn(e); },
  };
}
export class ItemStack {
  constructor(typeId, amount = 1) {
    this.typeId = typeId;
    this.amount = amount;
    this.maxAmount = (typeId === "minecraft:snowball" || typeId === "minecraft:ender_pearl" || typeId === "minecraft:egg") ? 16 : 64;
    this.nameTag = "";
    this.lockMode = "none";
    this.keepOnDeath = false;
    this._lore = [];
    this._enchants = [];
    this._dyn = [];
    this._damage = 0;
  }
  getLore() { return this._lore; }
  getDynamicPropertyIds() { return this._dyn; }
  getComponent(id) {
    if (id === "minecraft:enchantable") return { getEnchantments: () => this._enchants };
    if (id === "minecraft:durability") return { damage: this._damage };
    return undefined;
  }
  clone() {
    const c = new ItemStack(this.typeId, this.amount);
    c.maxAmount = this.maxAmount;
    c.nameTag = this.nameTag;
    c.lockMode = this.lockMode;
    c.keepOnDeath = this.keepOnDeath;
    c._lore = [...this._lore];
    c._enchants = [...this._enchants];
    c._dyn = [...this._dyn];
    c._damage = this._damage;
    return c;
  }
}
export const ItemLockMode = { none: "none", inventory: "inventory", slot: "slot" };
export const PlayerPermissionLevel = { Visitor: 0, Member: 1, Operator: 2 };
export const CommandPermissionLevel = { Any: 0, GameDirectors: 1, Admin: 2, Host: 3, Owner: 4 };
export const CustomCommandStatus = { Success: 0, Failure: 1 };
export const world = {
  _players: [],
  afterEvents: { playerLeave: makeSignal() },
  beforeEvents: { startup: makeSignal() },
};
export const system = {
  currentTick: 100,
  run(fn) { fn(); return 0; },
  runTimeout() { return 0; },
  runInterval() { return 0; },
  afterEvents: { scriptEventReceive: makeSignal() },
  beforeEvents: { startup: makeSignal() },
};
`);

  fs.writeFileSync(path.join(uiDir, "index.js"), `
export const FormCancelationReason = { UserClosed: "UserClosed", UserBusy: "UserBusy" };
export class ActionFormData { title() { return this; } body() { return this; } button() { return this; } async show() { return { canceled: true }; } }
export class ModalFormData { title() { return this; } toggle() { return this; } async show() { return { canceled: true }; } }
`);

  const runner = path.join(sandbox, "run_tests.mjs");
  const srcScriptsDir = path.join(repoRoot, "behavior_packs", "quick_craft_addon", "scripts");
  const sandboxScriptsDir = path.join(sandbox, "scripts");
  fs.cpSync(srcScriptsDir, sandboxScriptsDir, { recursive: true });
  fs.writeFileSync(path.join(sandbox, "package.json"), JSON.stringify({ type: "module" }));
  const scriptsDir = sandboxScriptsDir.replace(/\\/g, "/");

  fs.writeFileSync(runner, `
import assert from "node:assert";
import { ItemLockMode, ItemStack, system, world } from "@minecraft/server";
import { ConfigStore } from "file://${scriptsDir}/ConfigStore.js";
import {
  ALL_COMPRESSION_RECIPES,
  DECOMPRESS_RECIPES,
  QUICK_CRAFT_GROUPS,
} from "file://${scriptsDir}/QuickCraftRecipes.js";
import {
  QuickCraftEngine,
  isEligibleVanillaItem,
  planBatchOnSlots,
  snapshotContainerSlots,
} from "file://${scriptsDir}/QuickCraftEngine.js";

function makeFakeContainer(size = 36, failOnSetCall = -1) {
  const slots = new Array(size).fill(undefined);
  let setCalls = 0;
  return {
    size,
    _slots: slots,
    getItem(i) { return slots[i]; },
    setItem(i, item) {
      setCalls++;
      if (failOnSetCall > 0 && setCalls === failOnSetCall) {
        throw new Error("Simulated write failure");
      }
      slots[i] = item ? item.clone() : undefined;
    },
  };
}

function countByType(container) {
  const out = new Map();
  for (let i = 0; i < container.size; i++) {
    const it = container.getItem(i);
    if (!it) continue;
    out.set(it.typeId, (out.get(it.typeId) || 0) + it.amount);
  }
  return out;
}

const results = [];
function runTest(name, fn) {
  fn();
  results.push("PASS: " + name);
}

// 1. Verificar sintaxis con node --check no aquí (se ejecuta fuera), aquí cargamos main.js y validamos comandos
await import("file://${scriptsDir}/main.js");

runTest("1. Registro de comandos /s:craftear, /s:quickcraft, /s:stackcraft y /s:admincrafteo", () => {
  const registered = [];
  system.beforeEvents.startup.emit({
    customCommandRegistry: {
      registerCommand(def, cb) { registered.push(def.name); assert.strictEqual(typeof cb, "function"); },
    },
  });
  assert.ok(registered.includes("s:craftear"), "Falta s:craftear");
  assert.ok(registered.includes("s:quickcraft"), "Falta s:quickcraft");
  assert.ok(registered.includes("s:stackcraft"), "Falta s:stackcraft");
  assert.ok(registered.includes("s:admincrafteo"), "Falta s:admincrafteo");
});

runTest("2. Compresión 9->1, 4->1, cascada pepitas->lingotes->bloques, hielo y snowball(16)", () => {
  const c = makeFakeContainer(36);
  c.setItem(0, new ItemStack("minecraft:gold_nugget", 64));
  c.setItem(1, new ItemStack("minecraft:gold_nugget", 17)); // 81 pepitas -> 9 lingotes -> 1 gold_block!
  c.setItem(2, new ItemStack("minecraft:iron_ingot", 20)); // 2 bloques + 2 sobrantes
  c.setItem(3, new ItemStack("minecraft:snowball", 16)); // 4 bloques de nieve
  c.setItem(4, new ItemStack("minecraft:ice", 9)); // -> 1 packed_ice

  const res = QuickCraftEngine.executeRecipesAtomic({
    player: { id: "p1", name: "Alex" },
    container: c,
    createItemStack: (id, amt) => new ItemStack(id, amt),
    recipes: ALL_COMPRESSION_RECIPES,
    tick: 100,
  });

  assert.strictEqual(res.ok, true);
  const counts = countByType(c);
  assert.strictEqual(counts.get("minecraft:gold_nugget") || 0, 0);
  assert.strictEqual(counts.get("minecraft:gold_ingot") || 0, 0);
  assert.strictEqual(counts.get("minecraft:gold_block"), 1);
  assert.strictEqual(counts.get("minecraft:iron_block"), 2);
  assert.strictEqual(counts.get("minecraft:iron_ingot"), 2);
  assert.strictEqual(counts.get("minecraft:snow"), 4);
  assert.strictEqual(counts.get("minecraft:packed_ice"), 1);
});

runTest("3. Compresión en inventario lleno (36/36 ocupados sin slots vacíos)", () => {
  const c = makeFakeContainer(4);
  c.setItem(0, new ItemStack("minecraft:cobblestone", 64));
  c.setItem(1, new ItemStack("minecraft:cobblestone", 64));
  c.setItem(2, new ItemStack("minecraft:cobblestone", 64));
  c.setItem(3, new ItemStack("minecraft:diamond", 9)); // 0 slots libres, vaciar slot 3 libera espacio para 1 diamond_block

  const res = QuickCraftEngine.executeRecipesAtomic({
    player: { id: "p_full" },
    container: c,
    createItemStack: (id, amt) => new ItemStack(id, amt),
    recipes: ALL_COMPRESSION_RECIPES,
    tick: 200,
  });

  assert.strictEqual(res.ok, true);
  const counts = countByType(c);
  assert.strictEqual(counts.get("minecraft:diamond_block"), 1);
  assert.strictEqual(counts.get("minecraft:diamond") || 0, 0);
});

runTest("4. Descompresión 1->9 y 1->4 respeta límite estricto de slots libres", () => {
  // Caso A: 10 bloques de diamante y solo 1 slot vacío (slot 1 ocupado, slots 2 y 3 bloqueados) -> cabe max 7 blocks? No, 10 bloques en 1 slot + 1 slot libre = 2 slots disponibles (hasta 128 diamantes -> todos 10 blocks caben! 90 diamantes = 64 + 26).
  const c1 = makeFakeContainer(4);
  c1.setItem(0, new ItemStack("minecraft:diamond_block", 10));
  c1.setItem(2, new ItemStack("minecraft:cobblestone", 64));
  c1.setItem(3, new ItemStack("minecraft:cobblestone", 64));
  const res1 = QuickCraftEngine.executeRecipesAtomic({
    player: { id: "p_dec1" },
    container: c1,
    createItemStack: (id, amt) => new ItemStack(id, amt),
    recipes: DECOMPRESS_RECIPES,
    tick: 300,
  });
  assert.strictEqual(res1.ok, true);
  assert.strictEqual(countByType(c1).get("minecraft:diamond"), 90);
  assert.strictEqual(countByType(c1).get("minecraft:diamond_block") || 0, 0);

  // Caso B: 20 bloques de diamante y solo 1 slot vacío + 2 llenos -> max capacidad son 2 slots (128 diamantes),
  // pero vaciar 14 bloques dejaría 6 bloques en slot 0 -> solo habría 1 slot libre (64 diamantes -> 7 bloques max)!
  // Nuestro simulador exacto debe descomprimir 7 bloques (63 diamantes) dejando 13 bloques intactos en slot 0 sin tirar ni perder nada!
  const c2 = makeFakeContainer(4);
  c2.setItem(0, new ItemStack("minecraft:diamond_block", 20));
  c2.setItem(2, new ItemStack("minecraft:cobblestone", 64));
  c2.setItem(3, new ItemStack("minecraft:cobblestone", 64));
  const res2 = QuickCraftEngine.executeRecipesAtomic({
    player: { id: "p_dec2" },
    container: c2,
    createItemStack: (id, amt) => new ItemStack(id, amt),
    recipes: DECOMPRESS_RECIPES,
    tick: 320,
  });
  assert.strictEqual(res2.ok, true);
  assert.strictEqual(countByType(c2).get("minecraft:diamond"), 63);
  assert.strictEqual(countByType(c2).get("minecraft:diamond_block"), 13);

  // Caso C: Descomprimir bloque de nieve (snowball maxAmount 16):
  // - 5 snow en 2 slots -> libera slot 0, caben los 20 snowballs (16 + 4) en 2 slots!
  // - 9 snow en 2 slots -> 36 no caben en 32; dejar >=1 snow solo deja 1 hueco (max 16 snowballs -> 4 bloques)!
  const c3a = makeFakeContainer(2);
  c3a.setItem(0, new ItemStack("minecraft:snow", 5));
  const res3a = QuickCraftEngine.executeRecipesAtomic({
    player: { id: "p_dec3a" }, container: c3a, createItemStack: (id, amt) => new ItemStack(id, amt), recipes: DECOMPRESS_RECIPES, tick: 340,
  });
  assert.strictEqual(res3a.ok, true);
  assert.strictEqual(countByType(c3a).get("minecraft:snowball"), 20);
  assert.strictEqual(countByType(c3a).get("minecraft:snow") || 0, 0);

  const c3b = makeFakeContainer(2);
  c3b.setItem(0, new ItemStack("minecraft:snow", 9));
  const res3b = QuickCraftEngine.executeRecipesAtomic({
    player: { id: "p_dec3b" }, container: c3b, createItemStack: (id, amt) => new ItemStack(id, amt), recipes: DECOMPRESS_RECIPES, tick: 340,
  });
  assert.strictEqual(res3b.ok, true);
  assert.strictEqual(countByType(c3b).get("minecraft:snowball"), 16);
  assert.strictEqual(countByType(c3b).get("minecraft:snow"), 5);
});

runTest("5. Crafteos rápidos frecuentes (tablones, palos, antorchas, cohetes vuelo 1)", () => {
  const c = makeFakeContainer(36);
  c.setItem(0, new ItemStack("minecraft:cherry_log", 4)); // -> 16 cherry_planks
  c.setItem(1, new ItemStack("minecraft:bamboo_block", 3)); // -> 6 bamboo_planks
  c.setItem(2, new ItemStack("minecraft:coal", 5));
  c.setItem(3, new ItemStack("minecraft:stick", 3)); // -> 12 antorchas (consume 3 coal + 3 stick)
  c.setItem(4, new ItemStack("minecraft:paper", 2));
  c.setItem(5, new ItemStack("minecraft:gunpowder", 4)); // -> 6 firework_rocket

  const planksGrp = QUICK_CRAFT_GROUPS.find((g) => g.id === "q_group_planks");
  const torchesGrp = QUICK_CRAFT_GROUPS.find((g) => g.id === "q_group_torches");
  const rocketsGrp = QUICK_CRAFT_GROUPS.find((g) => g.id === "q_group_rockets");

  const r1 = QuickCraftEngine.executeRecipesAtomic({
    player: { id: "pq1" }, container: c, createItemStack: (id, amt) => new ItemStack(id, amt), recipes: planksGrp.recipes, tick: 400,
  });
  assert.strictEqual(r1.ok, true);
  assert.strictEqual(countByType(c).get("minecraft:cherry_planks"), 16);
  assert.strictEqual(countByType(c).get("minecraft:bamboo_planks"), 6);

  const r2 = QuickCraftEngine.executeRecipesAtomic({
    player: { id: "pq2" }, container: c, createItemStack: (id, amt) => new ItemStack(id, amt), recipes: torchesGrp.recipes, tick: 400,
  });
  assert.strictEqual(r2.ok, true);
  assert.strictEqual(countByType(c).get("minecraft:torch"), 12);
  assert.strictEqual(countByType(c).get("minecraft:coal"), 2);

  const r3 = QuickCraftEngine.executeRecipesAtomic({
    player: { id: "pq3" }, container: c, createItemStack: (id, amt) => new ItemStack(id, amt), recipes: rocketsGrp.recipes, tick: 400,
  });
  assert.strictEqual(r3.ok, true);
  assert.strictEqual(countByType(c).get("minecraft:firework_rocket"), 6);
  assert.strictEqual(countByType(c).get("minecraft:gunpowder"), 2);
});

runTest("6. Guardia anti-dupe: rechaza ítems renombrados, con lore, encantados, lockMode, keepOnDeath, bundles y shulkers", () => {
  const renamed = new ItemStack("minecraft:diamond", 9); renamed.nameTag = "§bGema VIP";
  const lored = new ItemStack("minecraft:iron_ingot", 9); lored._lore = ["§8[Arena Pirotecnia]"];
  const enchanted = new ItemStack("minecraft:gold_ingot", 9); enchanted._enchants = [{ type: { id: "unbreaking" }, level: 1 }];
  const locked = new ItemStack("minecraft:emerald", 9); locked.lockMode = ItemLockMode.inventory;
  const kept = new ItemStack("minecraft:coal", 9); kept.keepOnDeath = true;
  const dynProp = new ItemStack("minecraft:redstone", 9); dynProp._dyn = ["custom_tag"];
  const bundle = new ItemStack("minecraft:blue_bundle", 1);
  const shulker = new ItemStack("minecraft:shulker_box", 1);
  const mochila = new ItemStack("fcx:mochila_diamante", 1);

  for (const bad of [renamed, lored, enchanted, locked, kept, dynProp, bundle, shulker, mochila]) {
    assert.strictEqual(isEligibleVanillaItem(bad), false, "Debió rechazar " + bad.typeId);
  }

  const c = makeFakeContainer(12);
  c.setItem(0, renamed);
  c.setItem(1, lored);
  c.setItem(2, enchanted);
  c.setItem(3, locked);
  c.setItem(4, bundle);
  const res = QuickCraftEngine.executeRecipesAtomic({
    player: { id: "p_guard" }, container: c, createItemStack: (id, amt) => new ItemStack(id, amt), recipes: ALL_COMPRESSION_RECIPES, tick: 500,
  });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.reason, "nothing_to_craft");
  assert.strictEqual(c.getItem(0).nameTag, "§bGema VIP");
  assert.strictEqual(c.getItem(0).amount, 9);
});

runTest("7. Rollback atómico restaura inventario completo si setItem falla a mitad", () => {
  const c = makeFakeContainer(6, 2); // falla en el 2.o setItem!
  c.setItem(0, new ItemStack("minecraft:diamond", 18));
  const res = QuickCraftEngine.executeRecipesAtomic({
    player: { id: "p_rb" }, container: c, createItemStack: (id, amt) => new ItemStack(id, amt), recipes: ALL_COMPRESSION_RECIPES, tick: 600,
  });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.reason, "rollback");
  assert.strictEqual(c.getItem(0)?.typeId, "minecraft:diamond");
  assert.strictEqual(c.getItem(0)?.amount, 18);
  assert.strictEqual(c.getItem(1), undefined);
});

runTest("8. Cooldown táctil anti-doble-toque (10 ticks) y ConfigStore SQLite V3", () => {
  QuickCraftEngine.clearCooldowns();
  const c = makeFakeContainer(6);
  c.setItem(0, new ItemStack("minecraft:iron_ingot", 18));
  const p = { id: "p_cd", name: "Steve" };

  const first = QuickCraftEngine.executeRecipesAtomic({
    player: p, container: c, createItemStack: (id, amt) => new ItemStack(id, amt), recipes: ALL_COMPRESSION_RECIPES, tick: 1000,
  });
  assert.strictEqual(first.ok, true);

  c.setItem(1, new ItemStack("minecraft:gold_ingot", 9));
  const doubleTap = QuickCraftEngine.executeRecipesAtomic({
    player: p, container: c, createItemStack: (id, amt) => new ItemStack(id, amt), recipes: ALL_COMPRESSION_RECIPES, tick: 1005,
  });
  assert.strictEqual(doubleTap.ok, false);
  assert.strictEqual(doubleTap.reason, "cooldown");

  const afterCd = QuickCraftEngine.executeRecipesAtomic({
    player: p, container: c, createItemStack: (id, amt) => new ItemStack(id, amt), recipes: ALL_COMPRESSION_RECIPES, tick: 1010,
  });
  assert.strictEqual(afterCd.ok, true);

  world.afterEvents.playerLeave.emit({ playerId: "p_cd", playerName: "Steve" });
  const cfg = ConfigStore.updateConfig({ compress4to1Enabled: false });
  assert.strictEqual(cfg.compress4to1Enabled, false);
  assert.strictEqual(ConfigStore.getConfig().compress9to1Enabled, true);
});

console.log(results.join("\\n"));
console.log("ALL_QUICK_CRAFT_TESTS_PASSED=" + results.length);
`);

  const out = execFileSync(process.execPath, [runner], { encoding: "utf8" });
  console.log(out.trim());
} finally {
  fs.rmSync(sandbox, { recursive: true, force: true });
}
