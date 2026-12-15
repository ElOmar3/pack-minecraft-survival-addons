#!/usr/bin/env node
/**
 * ==============================================================================
 * TEST SUITE — ANTICHEAT V2 (Módulos, Ventanas de Gracia, Decaimiento VL y TPS)
 * ==============================================================================
 * Uso: node tools/test-anticheat-v2.js
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { execFileSync } = require("child_process");

const repoRoot = path.resolve(__dirname, "..");
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "ac-v2-"));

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
export const world = {
  _players: [],
  _commands: [],
  _messages: [],
  getAllPlayers() { return this._players; },
  getDimension(id = "minecraft:overworld") {
    return {
      id,
      runCommand(cmd) { world._commands.push(cmd); return { successCount: 1 }; },
      getBlock() { return { isAir: true, typeId: "minecraft:air" }; },
      getEntities() { return []; },
    };
  },
  sendMessage(msg) { this._messages.push(msg); },
  afterEvents: {
    playerLeave: makeSignal(), playerSpawn: makeSignal(), entityHurt: makeSignal(),
    entityHitEntity: makeSignal(), playerBreakBlock: makeSignal(), playerPlaceBlock: makeSignal(),
    playerInteractWithBlock: makeSignal(), playerInteractWithEntity: makeSignal(),
  },
  beforeEvents: {
    playerBreakBlock: makeSignal(), startup: makeSignal(),
  },
};
export const system = {
  currentTick: 0,
  run(fn) { fn(); return 0; },
  runTimeout() { return 0; },
  runInterval() { return 0; },
  clearRun() {},
  afterEvents: { scriptEventReceive: makeSignal() },
  beforeEvents: { startup: makeSignal() },
};
export const EquipmentSlot = { Head: "Head", Chest: "Chest", Legs: "Legs", Feet: "Feet", Offhand: "Offhand", Mainhand: "Mainhand" };
export const PlayerPermissionLevel = { Visitor: 0, Member: 1, Operator: 2 };
export const CommandPermissionLevel = { Any: 0, GameDirectors: 1, Admin: 2, Host: 3, Owner: 4 };
export const CustomCommandStatus = { Success: 0, Failure: 1 };
export const CustomCommandParamType = { String: 0, Integer: 1, Float: 2, Boolean: 3 };
`);

  fs.writeFileSync(path.join(uiDir, "index.js"), `
export const FormCancelationReason = { UserBusy: "UserBusy", UserClosed: "UserClosed" };
export class ActionFormData { title() { return this; } body() { return this; } button() { return this; } show() { return Promise.resolve({ canceled: true }); } }
export class ModalFormData { title() { return this; } toggle() { return this; } show() { return Promise.resolve({ canceled: true }); } }
`);

  fs.cpSync(path.join(repoRoot, "behavior_packs", "anticheat_addon", "scripts"), path.join(sandbox, "scripts"), { recursive: true });

  const testScript = `
import assert from "node:assert";
import fs from "node:fs";
import { world, system, PlayerPermissionLevel } from "@minecraft/server";
import { Config, AC_MODES } from "./scripts/Config.js";
import { ExemptionManager, grantMoveGrace, grantBreakGrace, MOVE_GRACE_PROP, BREAK_GRACE_PROP } from "./scripts/ExemptionManager.js";
import { PerformanceMonitor } from "./scripts/PerformanceMonitor.js";
import { ViolationManager } from "./scripts/ViolationManager.js";
import { CombatAnalyzer } from "./scripts/CombatAnalyzer.js";
import { MovementAnalyzer } from "./scripts/MovementAnalyzer.js";
import { BlockAnalyzer } from "./scripts/BlockAnalyzer.js";
import { InventoryAnalyzer } from "./scripts/InventoryAnalyzer.js";
import { XRayMonitor } from "./scripts/XRayMonitor.js";
import { AntiFloodGuard } from "./scripts/AntiFloodGuard.js";
import { playerKey } from "./scripts/Identity.js";

// Mock SQLite V3 bridge en RAM
const sqliteStore = new Map();
const sk = (a, o, k) => a + "\\u0000" + o + "\\u0000" + k;
globalThis.__sqlite_get_prop_v2__ = (a, o, k) => sqliteStore.get(sk(a, typeof o === "string" ? o : (o?.name || "world").toLowerCase(), k));
globalThis.__sqlite_set_prop_v2__ = (a, o, k, v) => {
  const key = sk(a, typeof o === "string" ? o : (o?.name || "world").toLowerCase(), k);
  if (v === undefined) sqliteStore.delete(key);
  else sqliteStore.set(key, v);
};
globalThis.__sqlite_read_json_v3__ = (r, fb = null) => (r === undefined || r === null ? fb : r);
globalThis.__sqlite_is_hydrated_v3__ = () => true;

function makePlayer(name, opts = {}) {
  const dynProps = new Map();
  const tags = new Set(opts.tags || []);
  const messages = [];
  const actionBars = [];
  const teleports = [];
  const effects = opts.effects || {};
  const slots = opts.slots || new Array(36).fill(undefined);
  let loc = opts.location ? { ...opts.location } : { x: 0, y: 64, z: 0 };
  const dim = {
    id: opts.dimId || "minecraft:overworld",
    runCommand(cmd) { world._commands.push(cmd); return { successCount: 1 }; },
    getBlock(pos) {
      if (opts.getBlock) return opts.getBlock(pos);
      return { isAir: true, typeId: "minecraft:air" };
    },
  };
  return {
    id: opts.id || "id-" + name,
    name,
    xuid: opts.xuid || "XUID-" + name,
    typeId: "minecraft:player",
    isValid: true,
    playerPermissionLevel: opts.op ? PlayerPermissionLevel.Operator : PlayerPermissionLevel.Member,
    get location() { return loc; },
    set location(v) { loc = { ...v }; },
    dimension: dim,
    isOnGround: opts.isOnGround ?? true,
    isGliding: opts.isGliding ?? false,
    isInWater: opts.isInWater ?? false,
    isSwimming: opts.isSwimming ?? false,
    isClimbing: opts.isClimbing ?? false,
    getGameMode() { return opts.gameMode || "Survival"; },
    getHeadLocation() { return { x: loc.x, y: loc.y + 1.62, z: loc.z }; },
    getViewDirection() { return opts.viewDir || { x: 0, y: 0, z: 1 }; },
    getEffect(id) { return effects[id] || effects[id.replace("minecraft:", "")] || null; },
    getDynamicProperty(k) { return dynProps.get(k); },
    setDynamicProperty(k, v) { dynProps.set(k, v); },
    hasTag(t) { return tags.has(t); },
    getTags() { return [...tags]; },
    sendMessage(m) { messages.push(m); },
    onScreenDisplay: { setActionBar(m) { actionBars.push(m); } },
    playSound() {},
    teleport(pos) { teleports.push({ ...pos }); loc = { ...pos }; },
    getComponent(id) {
      if (id === "minecraft:inventory") {
        return {
          container: {
            size: slots.length,
            getItem(i) { return slots[i]; },
            setItem(i, item) { slots[i] = item; },
          },
        };
      }
      if (id === "minecraft:equippable") {
        return {
          getEquipment(slot) { return opts.equipment?.[slot] || null; },
        };
      }
      if (id === "minecraft:riding") {
        return { entityRidingOn: opts.riding || null };
      }
      return null;
    },
    _messages: messages,
    _actionBars: actionBars,
    _teleports: teleports,
    _slots: slots,
  };
}

let passed = 0;
function test(name, fn) {
  PerformanceMonitor.reset();
  Config.setMode(AC_MODES.BALANCEADO, false);
  for (const k of ["combat", "movement", "blocks", "inventory", "xray", "chat"]) {
    Config.setModuleEnabled(k, true, false);
  }
  world._commands.length = 0;
  world._players.length = 0;
  fn();
  passed++;
  console.log("  OK " + name);
}

console.log("Anticheat V2:");

test("Módulo A: Reach 3D detecta > 4.8b e ignora golpes legítimos <= 3.5b", () => {
  const atk = makePlayer("AttackerReach", { location: { x: 0, y: 64, z: 0 } });
  const vicClose = makePlayer("VicClose", { location: { x: 0, y: 64, z: 3.1 } });
  const vicFar = makePlayer("VicFar", { location: { x: 0, y: 64, z: 6.2 } });
  CombatAnalyzer.clearPlayer(playerKey(atk));
  ViolationManager.clearPlayer(playerKey(atk));

  const resOk = CombatAnalyzer.analyzeHit({ damagingEntity: atk, hitEntity: vicClose }, 1000);
  assert.ok(!resOk.flags.includes("reach"), "golpe de 3.1b no debe disparar reach");
  assert.strictEqual(ViolationManager.getScore(playerKey(atk), 1000), 0);

  const resCheat = CombatAnalyzer.analyzeHit({ damagingEntity: atk, hitEntity: vicFar }, 1200);
  assert.ok(resCheat.flags.includes("reach"), "golpe de 6.2b (>4.8b) debe disparar reach");
  assert.ok(ViolationManager.getScore(playerKey(atk), 1200) >= 2);
});

test("Módulo A: KillAura ángulo exige repetición (tolera giros móviles)", () => {
  const atk = makePlayer("AngleTester", { location: { x: 0, y: 64, z: 0 }, viewDir: { x: 0, y: 0, z: 1 } });
  const vicBehind = makePlayer("VicBehind", { location: { x: 0, y: 64, z: -2.5 } });
  CombatAnalyzer.clearPlayer(playerKey(atk));
  ViolationManager.clearPlayer(playerKey(atk));

  // 1 solo golpe fuera de ángulo no debe alertar
  const r1 = CombatAnalyzer.analyzeHit({ damagingEntity: atk, hitEntity: vicBehind }, 1000);
  assert.ok(!r1.flags.includes("angle"), "1 golpe único no dispara KillAura");
  const r2 = CombatAnalyzer.analyzeHit({ damagingEntity: atk, hitEntity: vicBehind }, 1300);
  assert.ok(!r2.flags.includes("angle"), "2 golpes no disparan KillAura");
  const r3 = CombatAnalyzer.analyzeHit({ damagingEntity: atk, hitEntity: vicBehind }, 1600);
  assert.ok(r3.flags.includes("angle"), "3 golpes seguidos de espalda disparan KillAura");
});

test("Módulo A: Autoclicker (>19 CPS en 2 ventanas) y auto-pausa por TPS", () => {
  const atk = makePlayer("Clicker", { location: { x: 0, y: 64, z: 0 } });
  const vic = makePlayer("Dummy", { location: { x: 0, y: 64, z: 2.0 } });
  CombatAnalyzer.clearPlayer(playerKey(atk));
  ViolationManager.clearPlayer(playerKey(atk));

  let flagged = false;
  // Ventana 1: 21 hits en [1000..1950ms]
  for (let i = 0; i < 21; i++) {
    const res = CombatAnalyzer.analyzeHit({ damagingEntity: atk, hitEntity: vic }, 1000 + i * 40);
    if (res.flags.includes("autoclicker")) flagged = true;
  }
  assert.strictEqual(flagged, false, "1 sola ventana >19 CPS no debe alertar todavía");

  // Ventana 2: 21 hits en [2050..2950ms]
  for (let i = 0; i < 21; i++) {
    const res = CombatAnalyzer.analyzeHit({ damagingEntity: atk, hitEntity: vic }, 2050 + i * 40);
    if (res.flags.includes("autoclicker")) flagged = true;
  }
  assert.strictEqual(flagged, true, "2 ventanas consecutivas >19 CPS deben detectar autoclicker");

  // Con auto-pausa TPS (dt > 90ms), NO debe marcar CPS
  CombatAnalyzer.clearPlayer(playerKey(atk));
  ViolationManager.clearPlayer(playerKey(atk));
  system.currentTick = 100;
  PerformanceMonitor.recordTickDelta(115, 100); // pausa ticks 100..119
  assert.strictEqual(PerformanceMonitor.isPaused(105), true);
  let flaggedDuringLag = false;
  for (let i = 0; i < 45; i++) {
    const res = CombatAnalyzer.analyzeHit({ damagingEntity: atk, hitEntity: vic }, 1000 + i * 45);
    if (res.flags.includes("autoclicker")) flaggedDuringLag = true;
  }
  assert.strictEqual(flaggedDuringLag, false, "durante auto-pausa TPS no debe marcar CPS");
});

test("Módulo C: Nuker respeta instant-break, Efficiency/Haste y fcx_ac_break_grace_until", () => {
  const miner = makePlayer("MinerNuker");
  BlockAnalyzer.clearPlayer(playerKey(miner));
  ViolationManager.clearPlayer(playerKey(miner));

  // 20 bloques de hierba en 1s -> ignorados (instant break)
  for (let i = 0; i < 20; i++) {
    const ev = { player: miner, block: { typeId: "minecraft:tallgrass", location: { x: i, y: 64, z: 0 } }, cancel: false };
    BlockAnalyzer.analyzeBlockBreak(ev, 5000 + i * 20);
    assert.strictEqual(ev.cancel, false, "bloques instantáneos nunca se cancelan");
  }

  // Sin gracia ni Efficiency: 15 bloques de piedra en 1s -> detecta Nuker (>12)
  let nukerCanceled = false;
  for (let i = 0; i < 15; i++) {
    const ev = { player: miner, block: { typeId: "minecraft:stone", location: { x: i, y: 64, z: 0 } }, cancel: false };
    BlockAnalyzer.analyzeBlockBreak(ev, 7000 + i * 20);
    if (ev.cancel) nukerCanceled = true;
  }
  assert.strictEqual(nukerCanceled, true, "Nuker sin herramienta/gracia debe cancelarse");

  // Con ventana de gracia fcx_ac_break_grace_until (Tala/Minería en cadena) -> 25 piedras sin falsos positivos
  BlockAnalyzer.clearPlayer(playerKey(miner));
  ViolationManager.clearPlayer(playerKey(miner));
  grantBreakGrace(miner, 3000);
  const now = Date.now();
  assert.ok(Number(miner.getDynamicProperty(BREAK_GRACE_PROP)) > now);
  let canceledWithGrace = false;
  for (let i = 0; i < 25; i++) {
    const ev = { player: miner, block: { typeId: "minecraft:oak_log", location: { x: 0, y: 64 + i, z: 0 } }, cancel: false };
    BlockAnalyzer.analyzeBlockBreak(ev, now + i * 5);
    if (ev.cancel) canceledWithGrace = true;
  }
  assert.strictEqual(canceledWithGrace, false, "fcx_ac_break_grace_until debe exentar Tala/Minería en cadena");
});

test("Módulo B: Speed/Fly detectan hacks y fcx_ac_move_grace_until evita falsos positivos con Pyro/TP", () => {
  const mover = makePlayer("Speeder", { location: { x: 0, y: 64, z: 0 }, isOnGround: true });
  MovementAnalyzer.clearPlayer(playerKey(mover));
  ViolationManager.clearPlayer(playerKey(mover));

  // Baseline en suelo
  MovementAnalyzer.analyze(mover, 1000, false);

  // Speed hack: 18 b/s sostenido (4.5 bloques cada 250ms) por 3 muestras
  for (let i = 1; i <= 3; i++) {
    mover.location = { x: i * 4.5, y: 64, z: 0 };
    MovementAnalyzer.analyze(mover, 1000 + i * 250, false);
  }
  assert.ok(ViolationManager.getScore(playerKey(mover), 1750) >= 2, "Speed sostenido debe sumar VL");
  assert.ok(mover._teleports.length >= 1, "Speed confirmado debe hacer rubberband a posición segura");

  // Con ventana de gracia fcx_ac_move_grace_until (4500ms Pyro / 3000ms HomeSpawn) -> impulso extremo NO marca
  MovementAnalyzer.clearPlayer(playerKey(mover));
  ViolationManager.clearPlayer(playerKey(mover));
  mover._teleports.length = 0;
  const t0 = Date.now();
  mover.location = { x: 0, y: 64, z: 0 };
  mover.isOnGround = true;
  MovementAnalyzer.analyze(mover, t0, false);

  grantMoveGrace(mover, 4500);
  assert.ok(Number(mover.getDynamicProperty(MOVE_GRACE_PROP)) > t0);
  mover.isOnGround = false;
  for (let i = 1; i <= 4; i++) {
    mover.location = { x: i * 6.0, y: 64 + i * 4.0, z: 0 };
    MovementAnalyzer.analyze(mover, t0 + i * 250, false);
  }
  assert.strictEqual(ViolationManager.getScore(playerKey(mover), t0 + 1000), 0, "gracia de movimiento debe evitar falsos positivos");
  assert.strictEqual(mover._teleports.length, 0, "no debe hacer rubberband durante gracia");
});

test("Módulo D: Round-robin, ítems prohibidos, 32k, stacks imposibles y respeto a fcx:*", () => {
  const invPlayer = makePlayer("CheaterInv", {
    slots: [
      { typeId: "minecraft:bedrock", amount: 1, maxAmount: 64 },
      { typeId: "fcx:cara_diablo", amount: 16, maxAmount: 64 },
      { typeId: "minecraft:ender_pearl", amount: 99, maxAmount: 16, clone() { return { ...this }; } },
      (() => {
        const enchs = [{ type: { id: "minecraft:sharpness" }, level: 32767 }];
        return {
          typeId: "minecraft:netherite_sword",
          amount: 1,
          maxAmount: 1,
          getComponent(c) {
            if (c !== "minecraft:enchantable") return null;
            return {
              getEnchantments() { return [...enchs]; },
              removeEnchantment() { enchs.length = 0; },
              addEnchantment(e) { enchs.push(e); },
            };
          },
        };
      })(),
      { typeId: "minecraft:spawn_egg", amount: 1, maxAmount: 64 },
    ],
  });
  ViolationManager.clearPlayer(playerKey(invPlayer));

  const p2 = makePlayer("CleanP2");
  const p3 = makePlayer("CleanP3");
  InventoryAnalyzer.rrCursor = 0;
  const scanned = InventoryAnalyzer.tickRoundRobin([invPlayer, p2, p3], 5000);
  assert.strictEqual(scanned, 2, "round-robin debe escanear máximo 2 jugadores por ciclo");

  assert.strictEqual(invPlayer._slots[0], undefined, "bedrock debe eliminarse");
  assert.strictEqual(invPlayer._slots[1]?.typeId, "fcx:cara_diablo", "ítems fcx:* deben respetarse intactos");
  assert.strictEqual(invPlayer._slots[2]?.amount, 16, "stack imposible 99/16 debe sanitizarse a 16");
  const swordEnchs = invPlayer._slots[3].getComponent("minecraft:enchantable").getEnchantments();
  assert.strictEqual(swordEnchs[0].level, 5, "32k sharpness debe reducirse a nivel máximo vanilla 5");
  assert.strictEqual(invPlayer._slots[4], undefined, "spawn_egg ilegítimo debe eliminarse");
  assert.ok(ViolationManager.getScore(playerKey(invPlayer), 5000) >= 12);
});

test("Módulo E: Anti-XRay pasivo alerta con >=14 diamantes y >18% ratio, SIN kick", () => {
  const xrayer = makePlayer("XRayMiner");
  XRayMonitor.clearPlayer(playerKey(xrayer));
  ViolationManager.clearPlayer(playerKey(xrayer));

  for (let i = 0; i < 20; i++) {
    XRayMonitor.onBlockBreak({ player: xrayer, block: { typeId: "minecraft:deepslate" } }, 10000 + i * 100);
  }
  let alerted = false;
  for (let i = 0; i < 15; i++) {
    const res = XRayMonitor.onBlockBreak({ player: xrayer, block: { typeId: "minecraft:deepslate_diamond_ore" } }, 15000 + i * 100);
    if (res?.alerted) alerted = true;
  }
  assert.strictEqual(alerted, true, "debe alertar a admins al superar 14 menas y 18% ratio");
  assert.strictEqual(ViolationManager.getScore(playerKey(xrayer), 16500), 0, "XRay pasivo no suma VL de kick");
  assert.strictEqual(world._commands.length, 0, "XRay pasivo nunca ejecuta kick");
  assert.strictEqual(XRayMonitor.getSuspects(16500).length, 1);
});

test("Decaimiento VL (-1/30s), Modos (MONITOR/BALANCEADO/ESTRICTO), TPS pause y Exención Staff", () => {
  const p = makePlayer("DecayTest");
  ViolationManager.clearPlayer(playerKey(p));

  // Modo MONITOR nunca ejecuta kick aunque VL sea alto
  Config.setMode(AC_MODES.MONITOR, false);
  const actMon = ViolationManager.addViolation(p, "test.high", 1, 0, 20, {}, { now: 1000 });
  assert.strictEqual(actMon, "log");
  assert.strictEqual(world._commands.length, 0, "MONITOR no debe expulsar");

  // Decaimiento: -1 VL por cada 30s
  const vlAfter60s = ViolationManager.getScore(playerKey(p), 61000);
  assert.strictEqual(Number(vlAfter60s.toFixed(2)), 18, "20 VL debe decaer a 18 VL tras 60s");

  // Modo ESTRICTO expulsa a VL >= 10
  ViolationManager.clearPlayer(playerKey(p));
  Config.setMode(AC_MODES.ESTRICTO, false);
  const actStrict = ViolationManager.addViolation(p, "test.strict", 1, 0, 10, {}, { now: 1000 });
  assert.strictEqual(actStrict, "punish");
  assert.strictEqual(world._commands.length, 1, "ESTRICTO debe expulsar a VL >= 10");

  // Staff y Creative/Spectator jamás reciben VL ni sanciones
  world._commands.length = 0;
  const op = makePlayer("AdminOp", { op: true });
  const creative = makePlayer("Builder", { gameMode: "Creative" });
  const spectator = makePlayer("Spec", { gameMode: "Spectator" });
  assert.strictEqual(ViolationManager.addViolation(op, "test.op", 1, 0, 50), "none");
  assert.strictEqual(ViolationManager.addViolation(creative, "test.gm", 1, 0, 50), "none");
  assert.strictEqual(ViolationManager.addViolation(spectator, "test.spec", 1, 0, 50), "none");
  assert.strictEqual(world._commands.length, 0);

  // Auto-pausa TPS dura exactamente 20 ticks desde dt > 90ms
  PerformanceMonitor.reset();
  PerformanceMonitor.recordTickDelta(105, 500);
  assert.strictEqual(PerformanceMonitor.isPaused(500), true);
  assert.strictEqual(PerformanceMonitor.isPaused(519), true);
  assert.strictEqual(PerformanceMonitor.isPaused(520), false, "auto-pausa debe terminar tras 20 ticks");
});

test("Integración real en pyro_combat_addon y home_spawn_addon (fcx_ac_move_grace_until)", () => {
  const pyroSrc = fs.readFileSync(${JSON.stringify(path.join(repoRoot, "behavior_packs", "pyro_combat_addon", "scripts", "main.js"))}, "utf8");
  assert.ok(pyroSrc.includes("fcx_ac_move_grace_until"), "pyro_combat_addon debe otorgar fcx_ac_move_grace_until");
  assert.ok(pyroSrc.includes("4500"), "pyro_combat_addon debe otorgar 4500ms de gracia");

  const homeSrc = fs.readFileSync(${JSON.stringify(path.join(repoRoot, "behavior_packs", "home_spawn_addon", "scripts", "main.js"))}, "utf8");
  assert.ok(homeSrc.includes("fcx_ac_move_grace_until"), "home_spawn_addon debe otorgar fcx_ac_move_grace_until");
  assert.ok(homeSrc.includes("3000"), "home_spawn_addon debe otorgar 3000ms de gracia");
});

console.log("\\n" + passed + "/" + passed + " pruebas Anticheat V2 en verde.");
`;

  fs.writeFileSync(path.join(sandbox, "test_v2.mjs"), testScript);
  const output = execFileSync(process.execPath, ["test_v2.mjs"], { cwd: sandbox, encoding: "utf8", stdio: "pipe" });
  process.stdout.write(output);
} finally {
  fs.rmSync(sandbox, { recursive: true, force: true });
}
