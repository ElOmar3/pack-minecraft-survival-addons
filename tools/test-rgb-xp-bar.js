#!/usr/bin/env node
/**
 * Pruebas unitarias y de integración HUD compartida (§f§c§) para rgb_xp_bar_addon + java_combat_addon v1.0.1.
 */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const XP_SCRIPTS = path.join(ROOT, "behavior_packs", "rgb_xp_bar_addon", "scripts");
const JC_SCRIPTS = path.join(ROOT, "behavior_packs", "java_combat_addon", "scripts");

const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "fcx-rgb-xp-"));

try {
  const mockServer = `
export const CommandPermissionLevel = { Any: 0, GameDirectors: 1, Admin: 2 };
export const CustomCommandStatus = { Success: 0, Failure: 1 };
export const PlayerPermissionLevel = { Visitor: 0, Member: 1, Operator: 2 };

const makeEmitter = () => {
  const listeners = [];
  return {
    subscribe(fn) { listeners.push(fn); return fn; },
    emit(ev) { for (const fn of listeners) fn(ev); },
  };
};

export const system = {
  currentTick: 0,
  runTimeout(fn) { fn(); },
  runInterval() {},
  run(fn) { fn(); },
  sentEvents: [],
  sendScriptEvent(id, message) {
    const ev = { id, message, sourceEntity: undefined };
    this.sentEvents.push(ev);
    this.afterEvents.scriptEventReceive.emit(ev);
  },
  beforeEvents: { startup: makeEmitter() },
  afterEvents: { scriptEventReceive: makeEmitter() },
};

export const world = {
  _players: [],
  getAllPlayers() { return this._players; },
  afterEvents: { playerSpawn: makeEmitter(), playerLeave: makeEmitter() },
};
`;

  const mockUi = `
export const FormCancelationReason = { UserClosed: "UserClosed", UserBusy: "UserBusy" };
export class ActionFormData {
  title() { return this; }
  body() { return this; }
  button() { return this; }
  async show() { return { canceled: true, cancelationReason: "UserClosed" }; }
}
export class ModalFormData {
  title() { return this; }
  toggle() { return this; }
  dropdown() { return this; }
  async show() { return { canceled: true, cancelationReason: "UserClosed" }; }
}
`;

  const nodeModules = path.join(sandbox, "node_modules");
  fs.mkdirSync(path.join(nodeModules, "@minecraft", "server"), { recursive: true });
  fs.mkdirSync(path.join(nodeModules, "@minecraft", "server-ui"), { recursive: true });
  fs.writeFileSync(path.join(nodeModules, "@minecraft", "server", "package.json"), JSON.stringify({ name: "@minecraft/server", type: "module", main: "index.js" }));
  fs.writeFileSync(path.join(nodeModules, "@minecraft", "server", "index.js"), mockServer);
  fs.writeFileSync(path.join(nodeModules, "@minecraft", "server-ui", "package.json"), JSON.stringify({ name: "@minecraft/server-ui", type: "module", main: "index.js" }));
  fs.writeFileSync(path.join(nodeModules, "@minecraft", "server-ui", "index.js"), mockUi);

  const xpCopy = path.join(sandbox, "rgb_xp_bar");
  const jcCopy = path.join(sandbox, "java_combat");
  fs.mkdirSync(xpCopy, { recursive: true });
  fs.mkdirSync(jcCopy, { recursive: true });
  for (const f of fs.readdirSync(XP_SCRIPTS)) fs.copyFileSync(path.join(XP_SCRIPTS, f), path.join(xpCopy, f));
  for (const f of fs.readdirSync(JC_SCRIPTS)) fs.copyFileSync(path.join(JC_SCRIPTS, f), path.join(jcCopy, f));

  const runner = `
import assert from "node:assert/strict";
import { system, world } from "@minecraft/server";
import { XP_THEMES, SPEED_MODES, clampThemeId, clampSpeed, buildXpToken } from "./rgb_xp_bar/Themes.js";
import { ConfigStore as XpConfigStore, DEFAULT_CONFIG as XP_DEFAULT } from "./rgb_xp_bar/ConfigStore.js";
import { XpBarHud, PROP_XP_TOKEN, PROP_COMBAT_ACTIVE_UNTIL, PROP_SERVER_TITLE_UNTIL, HUD_SYNC_EVENT } from "./rgb_xp_bar/XpBarHud.js";
import { HUD_MODES } from "./java_combat/ConfigStore.js";
import { HudBridge, HUD_PREFIX_CROSSHAIR, HUD_STATES } from "./java_combat/HudBridge.js";

// Puente SQLite en memoria para probar ConfigStore real
const store = new Map();
globalThis.__sqlite_read_json_v3__ = (r, fb) => (r === undefined || r === null ? fb : typeof r === "object" ? r : JSON.parse(r));
globalThis.__sqlite_get_prop_v2__ = (addon, owner, key) => {
  const ok = typeof owner === "string" ? owner : (owner?.name || owner?.id || "world").toLowerCase();
  return store.get(addon)?.get(ok)?.[key];
};
globalThis.__sqlite_set_prop_v2__ = (addon, owner, key, value) => {
  const ok = typeof owner === "string" ? owner : (owner?.name || owner?.id || "world").toLowerCase();
  if (!store.has(addon)) store.set(addon, new Map());
  if (!store.get(addon).has(ok)) store.get(addon).set(ok, {});
  store.get(addon).get(ok)[key] = value;
};
globalThis.__sqlite_on_hydrated_v3__ = () => {};

function makePlayer(id, name, gameMode = "Survival") {
  const dyn = new Map();
  const titles = [];
  const actionBars = [];
  let currentGm = gameMode;
  return {
    id,
    name,
    typeId: "minecraft:player",
    isValid: true,
    _dyn: dyn,
    _titles: titles,
    _actionBars: actionBars,
    getGameMode() { return currentGm; },
    setGameMode(gm) { currentGm = gm; },
    getDynamicProperty(k) { return dyn.get(k); },
    setDynamicProperty(k, v) { dyn.set(k, v); },
    onScreenDisplay: {
      setTitle(text, opts) { titles.push({ text, opts }); },
      setActionBar(text) { actionBars.push(text); },
    },
  };
}

// 1. Themes & rangos
assert.strictEqual(XP_THEMES.length, 8, "8 modos exactos (0 Vanilla + 7 RGB)");
assert.strictEqual(clampThemeId(-5), 0);
assert.strictEqual(clampThemeId(99), 7);
assert.strictEqual(clampSpeed(1), 1);
assert.strictEqual(clampSpeed(2), 2);
assert.strictEqual(clampSpeed(99), 1);
assert.strictEqual(buildXpToken(0, 1, true, true), "", "Vanilla devuelve token vacío");
assert.strictEqual(buildXpToken(1, 1, true, false), "", "Global disabled devuelve token vacío");
assert.strictEqual(buildXpToken(1, 1, true, true), "§f§c§2§1§1§r");
assert.strictEqual(buildXpToken(7, 2, true, true), "§f§c§2§7§2§r");
assert.strictEqual(buildXpToken(4, 2, false, true), "§f§c§2§4§2§f§c§3§r");
console.log("OK 1: Catálogo de 8 temas, validación de rangos y tokens §f§c§2");

// 2. Persistencia ConfigStore
XpConfigStore.init();
const p1 = makePlayer("p1", "AlexRGB");
world._players.push(p1);
assert.deepStrictEqual(XpConfigStore.getPlayerPrefs(p1), { themeId: XP_DEFAULT.defaultThemeId, speed: 1, tintLevel: true });
const updatedPrefs = XpConfigStore.setPlayerPrefs(p1, { themeId: 5, speed: 2, tintLevel: false });
assert.deepStrictEqual(updatedPrefs, { themeId: 5, speed: 2, tintLevel: false });
XpConfigStore.clearPlayerCache(p1);
assert.deepStrictEqual(XpConfigStore.getPlayerPrefs(p1), { themeId: 5, speed: 2, tintLevel: false });
XpConfigStore.setPlayerPrefs(p1, { themeId: 1, speed: 1, tintLevel: true });
XpConfigStore.updateConfig({ defaultThemeId: 3, defaultSpeed: 2 });
assert.strictEqual(XpConfigStore.getConfig().defaultThemeId, 3);
console.log("OK 2: Persistencia ConfigStore en SQLite V3");

// Conectar listeners compartidos §f§c§
system.afterEvents.scriptEventReceive.subscribe((ev) => {
  HudBridge.handleHudSyncEvent(ev);
  XpBarHud.handleHudSyncEvent(ev, world, Date.now());
});

// 3. Caso A: Combate ACTIVO + RGB ACTIVO -> multiplexación limpia sin sobrescritura
const cfg = XpConfigStore.getConfig();
const prefs = XpConfigStore.getPlayerPrefs(p1); // §f§c§2§1§1§r
const now = Date.now();
XpBarHud.syncPlayerToken(p1, cfg, prefs);
assert.strictEqual(p1.getDynamicProperty(PROP_XP_TOKEN), "§f§c§2§1§1§r");

const combatEmitted = HudBridge.updatePlayerHud(
  p1,
  { mode: HUD_MODES.CROSSHAIR, charge: 0.5, cooldownEnabled: true },
  100
);
assert.strictEqual(combatEmitted, HUD_PREFIX_CROSSHAIR + "§8§b§r§f§c§2§1§1§r");
assert.ok(Number(p1.getDynamicProperty(PROP_COMBAT_ACTIVE_UNTIL)) > now);

const beforeCount = p1._titles.length;
XpBarHud.tickPlayer(p1, cfg, prefs, 102, now + 50);
assert.strictEqual(p1._titles.length, beforeCount, "XpBarHud cede canal cuando Combate Java está activo");
console.log("OK 3: Multiplexación Combate ACTIVO + RGB ACTIVO");

// 4. Caso B: Combate INACTIVO + RGB ACTIVO -> HudBridge conserva token y XpBarHud refresca cada 10t con stay 20t
for (let i = 0; i < 16; i++) {
  HudBridge.updatePlayerHud(p1, { mode: HUD_MODES.CROSSHAIR, charge: 1.0, cooldownEnabled: true }, 105 + i);
}
const lastAfterIdle = p1._titles.at(-1);
assert.strictEqual(lastAfterIdle.text, "§f§c§2§1§1§r", "Al terminar combate no limpia con '' sino conserva token XP RGB");
assert.strictEqual(p1.getDynamicProperty(PROP_COMBAT_ACTIVE_UNTIL), 0);

const idleNow = Date.now() + 1000;
const countBeforeStand = p1._titles.length;
XpBarHud.tickPlayer(p1, cfg, prefs, 200, idleNow);
assert.strictEqual(p1._titles.length, countBeforeStand + 1);
assert.strictEqual(p1._titles.at(-1).text, "§f§c§2§1§1§r");
assert.strictEqual(p1._titles.at(-1).opts.stayDuration, 20);

// No re-emite a los 5 ticks; sí re-emite a los 10 ticks
XpBarHud.tickPlayer(p1, cfg, prefs, 205, idleNow + 250);
assert.strictEqual(p1._titles.length, countBeforeStand + 1);
XpBarHud.tickPlayer(p1, cfg, prefs, 210, idleNow + 500);
assert.strictEqual(p1._titles.length, countBeforeStand + 2);
console.log("OK 4: Combate INACTIVO + RGB ACTIVO (stay 20t cada 10t)");

// 5. Caso C: RGB en Vanilla (0) + Combate ACTIVO -> solo señal de combate y limpieza ''
const vanillaPrefs = XpConfigStore.setPlayerPrefs(p1, { themeId: 0 });
XpBarHud.tickPlayer(p1, cfg, vanillaPrefs, 220, idleNow + 600);
assert.strictEqual(p1.getDynamicProperty(PROP_XP_TOKEN), "");
assert.strictEqual(p1._titles.at(-1).text, "", "Al pasar a Vanilla desde standalone limpia una vez con ''");

const countVanilla = p1._titles.length;
XpBarHud.tickPlayer(p1, cfg, vanillaPrefs, 230, idleNow + 1100);
assert.strictEqual(p1._titles.length, countVanilla, "No spamea setTitle('') en Vanilla");

const combatOnly = HudBridge.updatePlayerHud(
  p1,
  { mode: HUD_MODES.CROSSHAIR, charge: 0.5, cooldownEnabled: true },
  240
);
assert.strictEqual(combatOnly, HUD_PREFIX_CROSSHAIR + "§8§b§r");
for (let i = 0; i < 16; i++) {
  HudBridge.updatePlayerHud(p1, { mode: HUD_MODES.CROSSHAIR, charge: 1.0, cooldownEnabled: true }, 241 + i);
}
assert.strictEqual(p1._titles.at(-1).text, "", "Con RGB en Vanilla, fin de combate limpia con ''");
console.log("OK 5: RGB Vanilla + Combate ACTIVO y limpieza sin spam");

// 6. Caso D: Protección de títulos reales del servidor y anti-spoof de scriptevent
const p2 = makePlayer("p2", "RealTitleUser");
world._players.push(p2);
const p2Prefs = XpConfigStore.setPlayerPrefs(p2, { themeId: 4, speed: 2, tintLevel: true });

// Jugador intentando falsificar scriptevent debe ser rechazado
const spoofOk = XpBarHud.handleHudSyncEvent({
  id: HUD_SYNC_EVENT,
  sourceEntity: p2,
  message: JSON.stringify({ kind: "server_title", playerName: "RealTitleUser", durationMs: 5000 }),
}, world, 10000);
assert.strictEqual(spoofOk, false, "scriptevent fcx:hud_sync de jugador rechazado");

// Servidor notifica título real -> XpBarHud cede pantalla
const srvOk = XpBarHud.handleHudSyncEvent({
  id: HUD_SYNC_EVENT,
  sourceEntity: undefined,
  message: JSON.stringify({ kind: "server_title", playerName: "RealTitleUser", durationMs: 3000 }),
}, world, 10000);
assert.strictEqual(srvOk, true);
const r0 = XpBarHud.tickPlayer(p2, cfg, p2Prefs, 300, 10500);
assert.strictEqual(r0, null, "No emite token XP mientras hay título real del servidor");
assert.strictEqual(p2._titles.length, 0);

// Al expirar ventana de título real, reanuda emisión limpia
const r1 = XpBarHud.tickPlayer(p2, cfg, p2Prefs, 310, 13500);
assert.strictEqual(r1, "§f§c§2§4§2§r");
assert.strictEqual(p2._titles.length, 1);
console.log("OK 6: Protección de títulos reales y anti-spoof en fcx:hud_sync");

// 7. Caso E: Supresión en Creativo / Espectador sin spam y retorno limpio a Supervivencia
const p3 = makePlayer("p3", "CreativeUser", "Creative");
world._players.push(p3);
const p3Prefs = XpConfigStore.setPlayerPrefs(p3, { themeId: 2, speed: 1, tintLevel: true });
assert.strictEqual(XpBarHud.tickPlayer(p3, cfg, p3Prefs, 400, 20000), "");
assert.strictEqual(p3.getDynamicProperty(PROP_XP_TOKEN), "");
assert.strictEqual(p3._titles.length, 0, "En Creativo nunca dispara setTitle");

p3.setGameMode("Survival");
assert.strictEqual(XpBarHud.tickPlayer(p3, cfg, p3Prefs, 410, 20500), "§f§c§2§2§1§r");
assert.strictEqual(p3._titles.length, 1);

p3.setGameMode("Creative");
XpBarHud.tickPlayer(p3, cfg, p3Prefs, 420, 21000);
assert.strictEqual(p3.getDynamicProperty(PROP_XP_TOKEN), "");
assert.strictEqual(p3._titles.at(-1).text, "", "Transición Supervivencia->Creativo limpia una vez");
const creativeCount = p3._titles.length;
XpBarHud.tickPlayer(p3, cfg, p3Prefs, 430, 21500);
assert.strictEqual(p3._titles.length, creativeCount, "No spamea setTitle mientras sigue en Creativo");
console.log("OK 7: Supresión en Creativo sin spam y transición limpia");

console.log("\\nALL_RGB_XP_BAR_TESTS_PASSED=7");
`;

  const entry = path.join(sandbox, "run_tests.mjs");
  fs.writeFileSync(entry, runner);
  const out = execFileSync(process.execPath, [entry], { encoding: "utf8" });
  console.log(out.trim());
  assert.ok(out.includes("ALL_RGB_XP_BAR_TESTS_PASSED=7"));
} finally {
  fs.rmSync(sandbox, { recursive: true, force: true });
}
