#!/usr/bin/env node
/**
 * ==============================================================================
 * TEST DE REINICIO FRÍO E2E (BDS + BRIDGE SQLITE V3)
 * ==============================================================================
 * Verifica en 5 escenarios con proceso real bridge/sqlite-daemon.js y BD en
 * .tmp/test_persistence.sqlite + packs reales (protection_addon, home_spawn_addon,
 * pyro_combat_addon) en runtimes aislados:
 *   1. Escritura normal: 2 protecciones, Spawn y 2 casas de jugador.
 *   2. Reinicio frío #1 con latencia simulada y accesos tempranos pre-hidratación
 *      + ausencia de tormenta cross-addon [SQLITE_REQUEST_SYNC].
 *   3. Hidratación completa tras reinicio (igualdad byte a byte + pyro_combat_addon).
 *   4. Reinicio completo del proceso bridge/ + cliente (desde otro CWD) en el
 *      mismo archivo .sqlite.
 *   5. Borrado legítimo hidratado vs. bloqueo Anti-Wipe accidental / no hidratado.
 * ==============================================================================
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { spawn } = require("child_process");

const REPO_ROOT = path.resolve(__dirname, "..");
const TMP_DIR = path.join(REPO_ROOT, ".tmp");
const DB_PATH = path.join(TMP_DIR, "test_persistence.sqlite");
const DAEMON_PATH = path.join(REPO_ROOT, "bridge", "sqlite-daemon.js");

function cleanupDbFiles() {
  for (const suffix of ["", "-wal", "-shm", "-journal"]) {
    const p = DB_PATH + suffix;
    if (fs.existsSync(p)) fs.rmSync(p, { force: true });
  }
}

function makeSandboxMocks(sandboxDir) {
  const serverDir = path.join(sandboxDir, "node_modules", "@minecraft", "server");
  const uiDir = path.join(sandboxDir, "node_modules", "@minecraft", "server-ui");
  fs.mkdirSync(serverDir, { recursive: true });
  fs.mkdirSync(uiDir, { recursive: true });

  fs.writeFileSync(path.join(serverDir, "package.json"), JSON.stringify({
    name: "@minecraft/server", version: "2.11.0", type: "module", main: "index.js"
  }));
  fs.writeFileSync(path.join(uiDir, "package.json"), JSON.stringify({
    name: "@minecraft/server-ui", version: "2.3.0", type: "module", main: "index.js"
  }));

  fs.writeFileSync(path.join(serverDir, "index.js"), `
function makeSignal() {
  return {
    _fns: [],
    subscribe(fn) { this._fns.push(fn); return fn; },
    emit(e) { for (const fn of this._fns) fn(e); }
  };
}
const signals = () => new Proxy({}, { get: (t, p) => (p in t) ? t[p] : (t[p] = makeSignal()) });
const sharedState = globalThis.__sharedBdsState__;

function makeObjective(id) {
  const keyOf = (p) => (p && typeof p === "object" && p.name !== undefined) ? String(p.name).toLowerCase() : String(p).toLowerCase();
  if (!sharedState.objectives.has(id)) sharedState.objectives.set(id, new Map());
  const scores = sharedState.objectives.get(id);
  return {
    id,
    getScore(p) { const k = keyOf(p); return scores.has(k) ? scores.get(k) : undefined; },
    setScore(p, v) { scores.set(keyOf(p), Math.floor(v)); },
    getParticipants() { return []; },
    getScores() { return []; },
    remove() {}
  };
}

function makeDimension(id) {
  return {
    id: id || "minecraft:overworld",
    heightRange: { min: -64, max: 320 },
    runCommand(cmd) { sharedState.commands.push(cmd); return { successCount: 1 }; },
    getBlock() { return undefined; },
    getEntities() { return []; },
    spawnParticle() {},
    createExplosion() {},
  };
}

export class MolangVariableMap {
  setFloat() {}
  setColorRGB() {}
  setColorRGBA() {}
  setSpeedAndDirection() {}
  setVector3() {}
}

export class ItemStack { constructor(typeId, amount = 1) { this.typeId = typeId; this.amount = amount; } }
export const BlockPermutation = { resolve(typeId) { return { type: { id: typeId } }; } };
export const EnchantmentTypes = {};
export const EquipmentSlot = { Mainhand: "Mainhand", Offhand: "Offhand", Head: "Head", Chest: "Chest", Legs: "Legs", Feet: "Feet" };
export const GameMode = { Survival: "Survival", survival: "survival", Creative: "Creative", creative: "creative", Spectator: "Spectator", spectator: "spectator" };
export const EntityDamageCause = { entityExplosion: "entityExplosion", fire: "fire", magic: "magic" };
export const PlayerPermissionLevel = { Visitor: 0, Member: 1, Operator: 2 };
export const CommandPermissionLevel = { Any: 0, GameDirectors: 1, Admin: 2, Host: 3, Owner: 4 };
export const CustomCommandStatus = { Success: 0, Failure: 1 };
export const CustomCommandParamType = { String: 0, Integer: 1, Float: 2, Boolean: 3, Entity: 4, Player: 5, Block: 6, Item: 7, Location: 8, Enum: 9 };

export const world = {
  getAllPlayers() { return sharedState.players; },
  getDimension(id) { return makeDimension(id); },
  getDefaultSpawnLocation() { return { x: 0, y: 64, z: 0 }; },
  sendMessage(m) { sharedState.messages.push(String(m)); },
  getDynamicProperty(k) { return sharedState.worldDp.get(k); },
  setDynamicProperty(k, v) { if (v === undefined) sharedState.worldDp.delete(k); else sharedState.worldDp.set(k, v); },
  scoreboard: {
    getObjective(id) { return sharedState.objectives.has(id) ? makeObjective(id) : null; },
    addObjective(id) { return makeObjective(id); },
    getObjectives() { return Array.from(sharedState.objectives.keys()).map(makeObjective); },
    setObjectiveAtDisplaySlot() {},
    removeObjective(id) { sharedState.objectives.delete(id); }
  },
  gameRules: {},
  afterEvents: signals(),
  beforeEvents: signals()
};

const scriptEventSignal = makeSignal();
if (globalThis.__registerScriptEventTarget__) {
  globalThis.__registerScriptEventTarget__(scriptEventSignal);
}

export const system = {
  currentTick: 0,
  run(fn) { try { fn(); } catch (e) {} return 0; },
  runTimeout(fn, ticks) {
    if (globalThis.__registerTimeout__) return globalThis.__registerTimeout__(fn, ticks);
    return 0;
  },
  runInterval() { return 0; },
  clearRun() {},
  afterEvents: { scriptEventReceive: scriptEventSignal },
  beforeEvents: signals()
};
`);

  fs.writeFileSync(path.join(uiDir, "index.js"), `
function formProxy() {
  const proxy = new Proxy({}, {
    get: (_t, p) => p === "show" ? () => Promise.resolve({ canceled: true, formValues: [] }) : () => proxy
  });
  return proxy;
}
export class ActionFormData { constructor() { return formProxy(); } }
export class ModalFormData { constructor() { return formProxy(); } }
export class MessageFormData { constructor() { return formProxy(); } }
`);
}

function spawnDaemon(cwdDir = REPO_ROOT) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [DAEMON_PATH, "--pipe", "--db-path", DB_PATH],
      { cwd: cwdDir, stdio: ["pipe", "pipe", "pipe"] }
    );
    let ready = false;
    let bootLogs = "";
    const outListeners = new Set();
    const errListeners = new Set();

    let outBuf = "";
    child.stdout.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      bootLogs += text;
      outBuf += text;
      const lines = outBuf.split(/\r?\n/);
      outBuf = lines.pop() || "";
      for (const line of lines) {
        if (!ready && line.includes("Ruta SQLite fija:")) {
          ready = true;
          resolve({ child, bootLogs, outListeners, errListeners });
        }
        for (const fn of outListeners) fn(line);
      }
    });

    child.stderr.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      bootLogs += text;
      for (const fn of errListeners) fn(text);
    });

    child.on("error", reject);
    setTimeout(() => {
      if (!ready) reject(new Error("Timeout esperando arranque de bridge/sqlite-daemon.js. Logs:\n" + bootLogs));
    }, 5000);
  });
}

async function stopDaemon(daemon) {
  if (!daemon || !daemon.child || daemon.child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try { daemon.child.kill("SIGKILL"); } catch (e) {}
      resolve();
    }, 3000);
    daemon.child.once("close", () => {
      clearTimeout(timer);
      resolve();
    });
    try { daemon.child.stdin.end(); } catch (e) {}
  });
}

/**
 * Simula una instancia de BDS en frío corriendo un worker aislado Node por cada pack
 * (para replicar el aislamiento real de QuickJS / globalThis por Behavior Pack)
 * conectado al daemon real via stdin/stdout.
 */
function startSimulatedBdsClient(daemon, opts = {}) {
  const latencyMs = Number(opts.hydrationLatencyMs || 0);
  let holdHydration = Boolean(opts.holdHydration);
  const heldEvents = [];

  const workerPath = path.join(TMP_DIR, `bds_worker_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mjs`);
  const sandboxDir = path.join(TMP_DIR, `sandbox_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  fs.mkdirSync(sandboxDir, { recursive: true });
  makeSandboxMocks(sandboxDir);

  for (const pack of ["protection_addon", "home_spawn_addon", "pyro_combat_addon"]) {
    fs.cpSync(path.join(REPO_ROOT, "behavior_packs", pack, "scripts"), path.join(sandboxDir, pack), { recursive: true });
  }

  // Worker único que crea 3 sandboxes VM-like usando sub-isolates vía Blob/vm?
  // En ESM estático import("./pack/main.js") comparte globalThis dentro del mismo proceso Node,
  // por eso usamos 3 subprocesos ligeros por pack conectando sus stdio al coordinador!
  fs.rmSync(workerPath, { force: true });

  const scriptRunnerPath = path.join(sandboxDir, "pack_runner.mjs");
  fs.writeFileSync(scriptRunnerPath, `
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const packName = process.argv[2];
const scriptEventTargets = [];
const timeouts = [];
const commands = {};

globalThis.__sharedBdsState__ = {
  players: [],
  commands: [],
  messages: [],
  objectives: new Map(),
  worldDp: new Map(),
};
globalThis.__registerScriptEventTarget__ = (sig) => scriptEventTargets.push(sig);
globalThis.__registerTimeout__ = (fn, ticks) => {
  timeouts.push({ fn, ticks: Number(ticks || 0) });
  return timeouts.length;
};

const originalWarn = console.warn.bind(console);
const emitToParent = (kind, data) => {
  process.stdout.write(JSON.stringify({ pack: packName, kind, data }) + "\\n");
};
console.warn = (...args) => {
  emitToParent("warn", args.map(String).join(" "));
};

await import("./" + packName + "/main.js");
const { world, system } = await import("@minecraft/server");
system.beforeEvents.startup.emit({
  customCommandRegistry: {
    registerCommand(def, cb) { commands[def.name] = cb; },
    register(def, cb) { commands[def.name] = cb; }
  }
});

function makePlayer(p) {
  return {
    isValid: true,
    typeId: "minecraft:player",
    name: p.name,
    xuid: p.xuid || ("XUID_" + p.name),
    id: p.id || ("ID_" + p.name),
    playerPermissionLevel: p.op ? 2 : 1,
    location: p.location || { x: 0, y: 64, z: 0 },
    dimension: world.getDimension(p.dimension || "minecraft:overworld"),
    _messages: [],
    sendMessage(m) { this._messages.push(String(m)); emitToParent("player_msg", { name: this.name, text: String(m) }); },
    hasTag() { return false; },
    getTags() { return []; },
    addTag() {},
    removeTag() {},
    playSound() {},
    teleport() {},
    onScreenDisplay: { setActionBar(m) { emitToParent("actionbar", { name: this.name, text: String(m) }); } },
    getComponent() { return undefined; },
    addEffect() {},
    removeEffect() {},
  };
}

const rl = readline.createInterface({ input: process.stdin });
rl.on("line", async (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch (e) { return; }

  if (msg.type === "scriptevent") {
    for (const sig of scriptEventTargets) {
      sig.emit({ id: msg.id, message: msg.message, sourceEntity: msg.sourceEntity });
    }
    return;
  }

  if (msg.type === "tick") {
    const targetTick = Number(msg.ticks || 0);
    const due = timeouts.filter((t) => t.ticks <= targetTick);
    for (const t of due) {
      const idx = timeouts.indexOf(t);
      if (idx !== -1) timeouts.splice(idx, 1);
      try { t.fn(); } catch (e) {}
    }
    return;
  }

  if (msg.type === "set_players") {
    globalThis.__sharedBdsState__.players = msg.players.map(makePlayer);
    for (const p of msg.players) {
      if (p.money !== undefined) {
        world.scoreboard.addObjective("money", "money").setScore(p.name, p.money);
      }
      if (p.extraHomes !== undefined) {
        world.scoreboard.addObjective("extra_homes_shared", "extra_homes_shared").setScore(p.name, p.extraHomes);
      }
    }
    emitToParent("ack", { id: msg.id });
    return;
  }

  if (msg.type === "cmd") {
    const p = globalThis.__sharedBdsState__.players.find((pl) => pl.name === msg.player) || makePlayer({ name: msg.player, op: msg.op, location: msg.location, dimension: msg.dimension });
    if (msg.location) p.location = msg.location;
    if (msg.dimension) p.dimension = world.getDimension(msg.dimension);
    const cb = commands[msg.name];
    let res = null;
    if (cb) {
      res = cb({ sourceEntity: p }, ...(msg.args || []));
    }
    await new Promise((r) => setTimeout(r, 15));
    emitToParent("cmd_done", { id: msg.id, res, messages: p._messages.splice(0) });
    return;
  }

  if (msg.type === "query") {
    const val = globalThis.__sqlite_get_prop_v2__
      ? globalThis.__sqlite_get_prop_v2__(msg.addon, msg.owner, msg.key)
      : undefined;
    const hydrated = globalThis.__sqlite_is_hydrated_v3__
      ? globalThis.__sqlite_is_hydrated_v3__(msg.targetAddon || packName)
      : false;
    const ready = globalThis.__sqlite_is_ready_v3__
      ? globalThis.__sqlite_is_ready_v3__(msg.targetAddon || packName)
      : false;
    emitToParent("query_res", { id: msg.id, val, hydrated, ready });
  }
});
`);

  const packs = {};
  const packLogs = { protection_addon: [], home_spawn_addon: [], pyro_combat_addon: [] };
  const requestSyncCountByOrigin = {};
  const syncCompleteHeard = new Set();
  let reqSeq = 1;
  const pendingCallbacks = new Map();

  for (const pack of ["protection_addon", "home_spawn_addon", "pyro_combat_addon"]) {
    const child = spawn(process.execPath, [scriptRunnerPath, pack], {
      cwd: sandboxDir,
      stdio: ["pipe", "pipe", "pipe"]
    });
    packs[pack] = child;
    let buf = "";
    child.stdout.on("data", (d) => {
      buf += d.toString("utf8");
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        let ev;
        try { ev = JSON.parse(line); } catch (e) { continue; }
        if (ev.kind === "warn") {
          packLogs[pack].push(ev.data);
          if (ev.data.includes("[SQLITE_REQUEST_SYNC]")) {
            const m = ev.data.match(/"addon":"([^"]+)"/);
            const target = m ? m[1] : "";
            const key = `${pack}->${target}`;
            requestSyncCountByOrigin[key] = (requestSyncCountByOrigin[key] || 0) + 1;
          }
          // Simular prefijo real de consola BDS 1.26 incluyendo [Scripting][warning]-
          const bdsPrefix = pack === "protection_addon"
            ? "[2026-12-14 18:30:00:123 WARN][Scripting][warning]-"
            : "[Scripting] ";
          if (daemon && daemon.child && daemon.child.exitCode === null) {
            daemon.child.stdin.write(bdsPrefix + ev.data + "\n");
          }
        } else if (pendingCallbacks.has(ev.data?.id)) {
          const cb = pendingCallbacks.get(ev.data.id);
          pendingCallbacks.delete(ev.data.id);
          cb(ev.data);
        }
      }
    });
    child.stderr.on("data", (d) => {
      packLogs[pack].push("[ERR] " + d.toString("utf8"));
    });
  }

  const forwardScriptEvent = (id, message) => {
    if (holdHydration) {
      heldEvents.push({ id, message });
      return;
    }
    const deliver = () => {
      if (id === "sqlite:sync_complete") {
        try {
          const parsed = JSON.parse(message);
          if (parsed.addon) syncCompleteHeard.add(parsed.addon);
        } catch (e) {}
      }
      const line = JSON.stringify({ type: "scriptevent", id, message }) + "\n";
      for (const p of Object.values(packs)) {
        if (p.exitCode === null) {
          try { p.stdin.write(line); } catch (e) {}
        }
      }
    };
    if (latencyMs > 0) setTimeout(deliver, latencyMs);
    else deliver();
  };

  const onDaemonOut = (line) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("scriptevent ")) return;
    const rest = trimmed.slice("scriptevent ".length);
    const sp = rest.indexOf(" ");
    if (sp === -1) return;
    const id = rest.slice(0, sp).trim();
    const message = rest.slice(sp + 1);
    forwardScriptEvent(id, message);
  };
  daemon.outListeners.add(onDaemonOut);

  function sendPackMsg(pack, payload) {
    return new Promise((resolve, reject) => {
      const id = reqSeq++;
      const timer = setTimeout(() => {
        pendingCallbacks.delete(id);
        reject(new Error(`Timeout esperando respuesta de ${pack} para ${payload.type}`));
      }, 4000);
      pendingCallbacks.set(id, (res) => {
        clearTimeout(timer);
        resolve(res);
      });
      packs[pack].stdin.write(JSON.stringify({ ...payload, id }) + "\n");
    });
  }

  async function waitUntilHydrated(targetPack, timeoutMs = 6000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const q = await sendPackMsg(targetPack, { type: "query", addon: targetPack, owner: "world", key: "protecciones_db", targetAddon: targetPack });
      if (q.hydrated) return true;
      await new Promise((r) => setTimeout(r, 40));
    }
    throw new Error(`Timeout esperando hidratación real de ${targetPack}. Logs:\n${packLogs[targetPack].join("\n")}`);
  }

  function releaseHeldHydration() {
    holdHydration = false;
    const copy = heldEvents.splice(0, heldEvents.length);
    for (const ev of copy) forwardScriptEvent(ev.id, ev.message);
  }

  function tickAll(ticks) {
    const line = JSON.stringify({ type: "tick", ticks }) + "\n";
    for (const p of Object.values(packs)) {
      if (p.exitCode === null) p.stdin.write(line);
    }
  }

  async function close() {
    daemon.outListeners.delete(onDaemonOut);
    await Promise.all(Object.values(packs).map((child) => new Promise((resolve) => {
      if (child.exitCode !== null) return resolve();
      const t = setTimeout(() => { try { child.kill("SIGKILL"); } catch (e) {} resolve(); }, 1500);
      child.once("close", () => { clearTimeout(t); resolve(); });
      try { child.stdin.end(); } catch (e) {}
    })));
    fs.rmSync(sandboxDir, { recursive: true, force: true });
  }

  return {
    packs,
    packLogs,
    requestSyncCountByOrigin,
    syncCompleteHeard,
    sendPackMsg,
    waitUntilHydrated,
    releaseHeldHydration,
    tickAll,
    close,
    setPlayers: (players) => Promise.all(
      Object.keys(packs).map((pk) => sendPackMsg(pk, { type: "set_players", players }))
    ),
    cmd: (pack, player, name, args = [], extra = {}) => sendPackMsg(pack, { type: "cmd", player, name, args, ...extra }),
    query: (pack, addon, owner, key, targetAddon) => sendPackMsg(pack, { type: "query", addon, owner, key, targetAddon }),
  };
}

async function run() {
  console.log("=== INICIANDO TEST DE REINICIO FRÍO BDS + BRIDGE SQLITE V3 ===");
  fs.mkdirSync(TMP_DIR, { recursive: true });
  cleanupDbFiles();

  let daemon1 = null;
  let daemon2 = null;
  let daemon3 = null;
  let bds1 = null;
  let bds2 = null;
  let bds3 = null;
  let bds4 = null;

  try {
    // =========================================================================
    // ESCENARIO 1: Escritura normal (2 protecciones, Spawn y 2 casas)
    // =========================================================================
    console.log("-> [Escenario 1] Escritura normal (2 protecciones, Spawn, 2 casas)...");
    daemon1 = await spawnDaemon(REPO_ROOT);
    bds1 = startSimulatedBdsClient(daemon1);
    await bds1.waitUntilHydrated("protection_addon");
    await bds1.waitUntilHydrated("home_spawn_addon");

    await bds1.setPlayers([
      { name: "AdminOP", op: true, money: 50000, extraHomes: 0 },
      { name: "Steve", op: false, money: 50000, extraHomes: 1 },
    ]);

    // Protección 1: Admin Safezone "ZoneAlpha"
    await bds1.cmd("protection_addon", "AdminOP", "s:pos1", [], { op: true, location: { x: 10, y: 64, z: 10 }, dimension: "minecraft:overworld" });
    await bds1.cmd("protection_addon", "AdminOP", "s:pos2", [], { op: true, location: { x: 30, y: 80, z: 30 }, dimension: "minecraft:overworld" });
    const resP1 = await bds1.cmd("protection_addon", "AdminOP", "s:adminproteger", ["ZoneAlpha"], { op: true });
    assert.ok(resP1.messages.some((m) => m.includes("ZoneAlpha")), "ZoneAlpha creada");

    // Protección 2: Claim privado "ZoneBeta"
    await bds1.cmd("protection_addon", "Steve", "s:pos1", [], { location: { x: 100, y: 64, z: 100 }, dimension: "minecraft:overworld" });
    await bds1.cmd("protection_addon", "Steve", "s:pos2", [], { location: { x: 115, y: 70, z: 115 }, dimension: "minecraft:overworld" });
    const resP2 = await bds1.cmd("protection_addon", "Steve", "s:proteger", ["ZoneBeta"]);
    assert.ok(resP2.messages.some((m) => m.includes("ZoneBeta")), "ZoneBeta creada: " + JSON.stringify(resP2));

    // Spawn principal
    const spawnLoc = { x: 120.5, y: 72, z: -45.25 };
    const resSpawn = await bds1.cmd("home_spawn_addon", "AdminOP", "s:setspawn", [], { op: true, location: spawnLoc, dimension: "minecraft:overworld" });
    assert.ok(resSpawn.messages.some((m) => m.includes("Spawn principal")), "Spawn guardado");

    // 2 Casas de Steve (Principal + Extra #2)
    const home1Loc = { x: -250.25, y: 65, z: 410.75 };
    const home2Loc = { x: 42.5, y: 70, z: -90.5 };
    const resH1 = await bds1.cmd("home_spawn_addon", "Steve", "s:sethome", [1], { location: home1Loc, dimension: "minecraft:overworld" });
    assert.ok(resH1.messages.some((m) => m.includes("Home principal")), "Casa 1 guardada");
    const resH2 = await bds1.cmd("home_spawn_addon", "Steve", "s:sethome", [2], { location: home2Loc, dimension: "minecraft:nether" });
    assert.ok(resH2.messages.some((m) => m.includes("Casa Extra #2")), "Casa 2 guardada");

    const savedZonesRaw1 = (await bds1.query("protection_addon", "protection_addon", "world", "protecciones_db")).val;
    assert.strictEqual(JSON.parse(savedZonesRaw1).length, 2, "Debe haber 2 zonas antes del reinicio");
    await bds1.close();
    bds1 = null;
    console.log("   ✅ Escenario 1 OK: 2 protecciones, Spawn y 2 casas escritas.");

    // =========================================================================
    // ESCENARIO 2: Reinicio frío #1 con latencia simulada y accesos tempranos
    // =========================================================================
    console.log("-> [Escenario 2] Reinicio frío #1 con latencia + bloqueo pre-hidratación...");
    bds2 = startSimulatedBdsClient(daemon1, { holdHydration: true, hydrationLatencyMs: 60 });
    await bds2.setPlayers([
      { name: "AdminOP", op: true, money: 50000, extraHomes: 0 },
      { name: "Steve", op: false, money: 50000, extraHomes: 1 },
    ]);

    // Intentos destructivos/tempranos ANTES de que hydrate() resuelva:
    await bds2.cmd("protection_addon", "AdminOP", "s:pos1", [], { op: true, location: { x: 500, y: 64, z: 500 } });
    await bds2.cmd("protection_addon", "AdminOP", "s:pos2", [], { op: true, location: { x: 510, y: 70, z: 510 } });
    const preProt = await bds2.cmd("protection_addon", "AdminOP", "s:adminproteger", ["PreSyncTrap"], { op: true });
    assert.ok(preProt.messages.some((m) => m.includes("no está disponible")), "Protección pre-hidratación rechazada");

    const preHome = await bds2.cmd("home_spawn_addon", "Steve", "s:delhome", [1]);
    assert.ok(preHome.messages.some((m) => m.includes("Sincronizando")), "delhome pre-hidratación bloqueado");
    const preSpawn = await bds2.cmd("home_spawn_addon", "AdminOP", "s:setspawn", [], { op: true, location: { x: 999, y: 99, z: 999 } });
    assert.ok(preSpawn.messages.some((m) => m.includes("Sincronizando")), "setspawn pre-hidratación bloqueado");

    // Simular además tick 200 (modo degradado por latencia) enviando wipe no hidratado directo al bridge
    daemon1.child.stdin.write(
      "[Scripting] [SQLITE_SAVE_V1] " +
      JSON.stringify({ addon: "protection_addon", owner: "world", key: "protecciones_db", value: "[]", deleted: false, unhydrated: true }) +
      "\n"
    );
    daemon1.child.stdin.write(
      "[Scripting] [SQLITE_SAVE_V1] " +
      JSON.stringify({ addon: "home_spawn_addon", owner: "world", key: "spawn_x", deleted: true, unhydrated: true }) +
      "\n"
    );
    await new Promise((r) => setTimeout(r, 150));

    // =========================================================================
    // ESCENARIO 3: Hidratación completa tras reinicio #1 (byte-a-byte + cross-pack)
    // =========================================================================
    console.log("-> [Escenario 3] Liberando hidratación diferida y validando igualdad byte a byte...");
    bds2.releaseHeldHydration();
    await bds2.waitUntilHydrated("protection_addon");
    await bds2.waitUntilHydrated("home_spawn_addon");
    await bds2.waitUntilHydrated("pyro_combat_addon");

    // Verificar cero tormenta cross-addon REQUEST_SYNC
    for (const [originTarget, cnt] of Object.entries(bds2.requestSyncCountByOrigin)) {
      const [origin, target] = originTarget.split("->");
      assert.strictEqual(origin, target, `Aislamiento violado: ${origin} solicitó sync de ${target} (${cnt} veces)`);
    }

    const zonesAfter1 = (await bds2.query("protection_addon", "protection_addon", "world", "protecciones_db")).val;
    const zonesAfter1Canonical = typeof zonesAfter1 === "string" ? zonesAfter1 : JSON.stringify(zonesAfter1);
    assert.strictEqual(zonesAfter1Canonical, savedZonesRaw1, "protecciones_db debe recuperarse idéntica byte a byte");

    const sx1 = (await bds2.query("home_spawn_addon", "home_spawn_addon", "world", "spawn_x")).val;
    const sy1 = (await bds2.query("home_spawn_addon", "home_spawn_addon", "world", "spawn_y")).val;
    const sz1 = (await bds2.query("home_spawn_addon", "home_spawn_addon", "world", "spawn_z")).val;
    const sd1 = (await bds2.query("home_spawn_addon", "home_spawn_addon", "world", "spawn_dimension")).val;
    assert.strictEqual(sx1, spawnLoc.x, "spawn_x recuperado");
    assert.strictEqual(sy1, spawnLoc.y, "spawn_y recuperado");
    assert.strictEqual(sz1, spawnLoc.z, "spawn_z recuperado");
    assert.strictEqual(sd1, "minecraft:overworld", "spawn_dimension recuperada");

    const h1x = (await bds2.query("home_spawn_addon", "home_spawn_addon", "steve", "home_x")).val;
    const h1z = (await bds2.query("home_spawn_addon", "home_spawn_addon", "steve", "home_z")).val;
    const h2x = (await bds2.query("home_spawn_addon", "home_spawn_addon", "steve", "home_x_1")).val;
    const h2d = (await bds2.query("home_spawn_addon", "home_spawn_addon", "steve", "home_dim_1")).val;
    assert.strictEqual(h1x, home1Loc.x, "Casa 1 X recuperada");
    assert.strictEqual(h1z, home1Loc.z, "Casa 1 Z recuperada");
    assert.strictEqual(h2x, home2Loc.x, "Casa 2 X recuperada");
    assert.strictEqual(h2d, "minecraft:nether", "Casa 2 dimension recuperada");

    // Verificar compatibilidad cross-addon en pyro_combat_addon
    const pyroZones = (await bds2.query("pyro_combat_addon", "protection_addon", "world", "protecciones_db", "protection_addon")).val;
    const pyroSpawnX = (await bds2.query("pyro_combat_addon", "home_spawn_addon", "world", "spawn_x", "home_spawn_addon")).val;
    assert.strictEqual(JSON.stringify(pyroZones), JSON.stringify(JSON.parse(savedZonesRaw1)), "pyro_combat_addon lee protecciones_db");
    assert.strictEqual(pyroSpawnX, spawnLoc.x, "pyro_combat_addon lee spawn_x");

    await bds2.close();
    bds2 = null;
    await stopDaemon(daemon1);
    daemon1 = null;
    console.log("   ✅ Escenarios 2 y 3 OK: Bloqueo pre-hidratación, cero tormenta cross-addon, igualdad exacta.");

    // =========================================================================
    // ESCENARIO 4: Reinicio completo del proceso bridge/ + cliente (desde otro CWD)
    // =========================================================================
    console.log("-> [Escenario 4] Reinicio completo de bridge/ desde distinto CWD + nuevo cliente...");
    daemon2 = await spawnDaemon(os.tmpdir()); // Verifica independencia de process.cwd()
    bds3 = startSimulatedBdsClient(daemon2);
    await bds3.waitUntilHydrated("protection_addon");
    await bds3.waitUntilHydrated("home_spawn_addon");
    await bds3.setPlayers([
      { name: "AdminOP", op: true, money: 50000, extraHomes: 0 },
      { name: "Steve", op: false, money: 50000, extraHomes: 1 },
    ]);

    const zonesAfterColdProcess = (await bds3.query("protection_addon", "protection_addon", "world", "protecciones_db")).val;
    const zonesAfterColdCanonical = typeof zonesAfterColdProcess === "string" ? zonesAfterColdProcess : JSON.stringify(zonesAfterColdProcess);
    assert.strictEqual(zonesAfterColdCanonical, savedZonesRaw1, "protecciones_db sobrevive reinicio completo de bridge/");
    assert.strictEqual((await bds3.query("home_spawn_addon", "home_spawn_addon", "world", "spawn_x")).val, spawnLoc.x, "Spawn sobrevive reinicio completo");
    assert.strictEqual((await bds3.query("home_spawn_addon", "home_spawn_addon", "steve", "home_x")).val, home1Loc.x, "Casa 1 sobrevive reinicio completo");
    assert.strictEqual((await bds3.query("home_spawn_addon", "home_spawn_addon", "steve", "home_x_1")).val, home2Loc.x, "Casa 2 sobrevive reinicio completo");
    console.log("   ✅ Escenario 4 OK: 100% persistido tras reinicio completo de proceso bridge/ + BDS.");

    // =========================================================================
    // ESCENARIO 5: Borrado legítimo hidratado vs. Wipe accidental bloqueado
    // =========================================================================
    console.log("-> [Escenario 5] Borrado legítimo vs. Anti-Wipe accidental...");
    const delProt = await bds3.cmd("protection_addon", "AdminOP", "s:admineliminar", ["ZoneAlpha"], { op: true });
    assert.ok(delProt.messages.some((m) => m.includes("eliminada administrativamente")), "Borrado legítimo de ZoneAlpha");

    const delHome = await bds3.cmd("home_spawn_addon", "Steve", "s:delhome", [2]);
    assert.ok(delHome.messages.some((m) => m.includes("Casa Extra #2 fue eliminada")), "Borrado legítimo de Casa #2");

    // Intentar wipe accidental SIN intentional:true (sobre colección no vacía)
    daemon2.child.stdin.write(
      "[Scripting] [SQLITE_SAVE_V1] " +
      JSON.stringify({ addon: "protection_addon", owner: "world", key: "protecciones_db", value: "[]", deleted: false }) +
      "\n"
    );
    await new Promise((r) => setTimeout(r, 150));

    await bds3.close();
    bds3 = null;
    await stopDaemon(daemon2);
    daemon2 = null;

    // Reinicio #3 para comprobar qué quedó en disco tras borrado legítimo + wipe bloqueado
    daemon3 = await spawnDaemon(REPO_ROOT);
    bds4 = startSimulatedBdsClient(daemon3);
    await bds4.waitUntilHydrated("protection_addon");
    await bds4.waitUntilHydrated("home_spawn_addon");

    const rawFinalZones = (await bds4.query("protection_addon", "protection_addon", "world", "protecciones_db")).val;
    const finalZones = typeof rawFinalZones === "string" ? JSON.parse(rawFinalZones) : rawFinalZones;
    assert.strictEqual(finalZones.length, 1, "Debe persistir exactamente 1 protección (ZoneBeta), wipe accidental bloqueado");
    assert.strictEqual(finalZones[0].name, "ZoneBeta", "ZoneBeta sigue intacta tras borrado de ZoneAlpha");

    assert.strictEqual((await bds4.query("home_spawn_addon", "home_spawn_addon", "steve", "home_x_1")).val, undefined, "Casa #2 borrada legítimamente sigue borrada");
    assert.strictEqual((await bds4.query("home_spawn_addon", "home_spawn_addon", "steve", "home_x")).val, home1Loc.x, "Casa #1 sigue intacta");
    assert.strictEqual((await bds4.query("home_spawn_addon", "home_spawn_addon", "world", "spawn_x")).val, spawnLoc.x, "Spawn sigue intacto");
    console.log("   ✅ Escenario 5 OK: Borrado legítimo persistido y wipe accidental bloqueado.");

    console.log("\n==============================================================");
    console.log("   ¡TODOS LOS ESCENARIOS DE REINICIO FRÍO PASARON! (5/5)     ");
    console.log("==============================================================");
  } finally {
    if (bds1) await bds1.close();
    if (bds2) await bds2.close();
    if (bds3) await bds3.close();
    if (bds4) await bds4.close();
    await stopDaemon(daemon1);
    await stopDaemon(daemon2);
    await stopDaemon(daemon3);
    cleanupDbFiles();
  }
}

run().catch((err) => {
  console.error("\n❌ FALLO EN TEST REINICIO FRÍO:", err && err.stack ? err.stack : err);
  process.exit(1);
});
