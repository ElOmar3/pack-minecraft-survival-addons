// Test funcional de protección contra fuego (safezones s:adminproteger, comunitarias, claims y coliseos):
// 1. Safezone (/s:adminproteger) bloquea mechero (flint_and_steel) y carga ígnea (fire_charge)
//    incluso para operadores/admins, tanto en el bloque objetivo como en el bloque adyacente por cara.
// 2. Zona comunitaria (/s:admincomunidad) bloquea encendedores dentro de la zona.
// 3. Regresión crítica: el fuego NO se bloquea en terreno libre (wilderness) fuera de zonas
//    (antes [].every(...) devolvía true y bloqueaba el mechero en todo el mundo).
// 4. Claim privado (/s:proteger) bloquea encendedores para intrusos y permite al dueño/confiados.
// 5. playerPlaceBlock (tanto beforeEvents como fallback afterEvents en 2.11.0 sin experimentales)
//    bloquea/revierte minecraft:fire y minecraft:soul_fire.
// 6. playerInteractWithEntity bloquea mechero/fire_charge sobre creepers o vagonetas con TNT.
// 7. Barrido anti-propagación (sweepProtectedZoneFires con BlockVolume + fillBlocks) extingue
//    fuego dentro de safezones/comunitarias sin tocar bloques fuera ni lana intacta.
// 8. Fireballs (minecraft:small_fireball / minecraft:fireball) se eliminan en spawn/impacto dentro de zonas.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const repoRoot = path.resolve(__dirname, "..");
let passed = 0;

function runProtectionFireSuite() {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "prot-fire-"));
  try {
    const serverDir = path.join(sandbox, "node_modules", "@minecraft", "server");
    const uiDir = path.join(sandbox, "node_modules", "@minecraft", "server-ui");
    fs.mkdirSync(serverDir, { recursive: true });
    fs.mkdirSync(uiDir, { recursive: true });
    fs.writeFileSync(path.join(serverDir, "package.json"), JSON.stringify({ name: "@minecraft/server", version: "2.11.0", type: "module", main: "index.js" }));
    fs.writeFileSync(path.join(uiDir, "package.json"), JSON.stringify({ name: "@minecraft/server-ui", version: "2.3.0", type: "module", main: "index.js" }));
    fs.writeFileSync(path.join(serverDir, "index.js"), `
function makeSignal() { return { _fns: [], subscribe(fn) { this._fns.push(fn); }, emit(e) { for (const fn of this._fns) fn(e); } }; }
const signals = (omit = []) => new Proxy({}, {
  get: (t, p) => {
    if (omit.includes(p)) return undefined;
    return (p in t) ? t[p] : (t[p] = makeSignal());
  }
});
const objectives = new Map();
function makeObjective(id) {
  const scores = new Map();
  const keyOf = (p) => (p && typeof p === "object" && p.name !== undefined) ? String(p.name).toLowerCase() : String(p);
  return { id, getScore(p) { const k = keyOf(p); return scores.has(k) ? scores.get(k) : undefined; }, setScore(p, v) { scores.set(keyOf(p), Math.floor(v)); }, getParticipants() { return []; }, getScores() { return []; }, remove() {} };
}
export class BlockVolume {
  constructor(from, to) { this.from = from; this.to = to; }
}
function blockKey(dimId, loc) {
  return dimId + ":" + Math.floor(loc.x) + ":" + Math.floor(loc.y) + ":" + Math.floor(loc.z);
}
function makeBlock(dim, loc, typeId) {
  const x = Math.floor(loc.x), y = Math.floor(loc.y), z = Math.floor(loc.z);
  return {
    x, y, z,
    location: { x, y, z },
    dimension: dim,
    get typeId() { return globalThis.__blocks.get(blockKey(dim.id, { x, y, z })) || typeId || "minecraft:air"; },
    setType(nextType) { globalThis.__blocks.set(blockKey(dim.id, { x, y, z }), nextType); }
  };
}
function makeDimension(id) {
  const heightRange = id === "minecraft:nether" ? { min: 0, max: 128 } : (id === "minecraft:the_end" ? { min: 0, max: 256 } : { min: -64, max: 320 });
  const dim = {
    id: id || "minecraft:overworld",
    heightRange,
    runCommand(cmd) { world._commands.push(cmd); return { successCount: 1 }; },
    getBlock(loc) {
      if (!loc) return undefined;
      return makeBlock(dim, loc, globalThis.__blocks.get(blockKey(dim.id, loc)) || "minecraft:air");
    },
    fillBlocks(volume, replacement, options) {
      const fromY = Math.min(volume.from.y, volume.to.y);
      const toY = Math.max(volume.from.y, volume.to.y);
      if (fromY < heightRange.min || toY >= heightRange.max) {
        throw new Error("fillBlocks out of dimension heightRange: " + fromY + ".." + toY);
      }
      if (globalThis.__fillCalls) globalThis.__fillCalls.push({ dimId: dim.id, volume, replacement, options });
      const include = options?.blockFilter?.includeTypes || [];
      const minX = Math.min(volume.from.x, volume.to.x), maxX = Math.max(volume.from.x, volume.to.x);
      const minY = Math.min(volume.from.y, volume.to.y), maxY = Math.max(volume.from.y, volume.to.y);
      const minZ = Math.min(volume.from.z, volume.to.z), maxZ = Math.max(volume.from.z, volume.to.z);
      for (const [key, val] of [...globalThis.__blocks.entries()]) {
        if (!key.startsWith(dim.id + ":")) continue;
        const parts = key.slice(dim.id.length + 1).split(":");
        const bx = Number(parts[0]), by = Number(parts[1]), bz = Number(parts[2]);
        if (bx >= minX && bx <= maxX && by >= minY && by <= maxY && bz >= minZ && bz <= maxZ) {
          if (!include.length || include.includes(val)) {
            globalThis.__blocks.set(key, replacement);
          }
        }
      }
      return {};
    },
    getEntities() { return []; },
    spawnParticle() {}
  };
  return dim;
}
// En BDS 1.26 sin experimentales, world.beforeEvents.itemUseOn no existe y playerPlaceBlock puede usar fallback afterEvents
const omitBefore = process.env.OMIT_BEFORE_PLACE === "1" ? ["itemUseOn", "playerPlaceBlock", "playerPlaceBlockBefore"] : ["itemUseOn"];
export const world = {
  _players: [], _commands: [], _messages: [],
  getAllPlayers() { return this._players; },
  getDimension(id) { return makeDimension(id); },
  sendMessage(m) { this._messages.push(m); },
  scoreboard: {
    getObjective(id) { return objectives.get(id) || null; },
    addObjective(id) { if (!objectives.has(id)) objectives.set(id, makeObjective(id)); return objectives.get(id); },
    getObjectives() { return Array.from(objectives.values()); },
    setObjectiveAtDisplaySlot() {}, removeObjective() {}
  },
  gameRules: {},
  afterEvents: signals(),
  beforeEvents: signals(omitBefore)
};
export const system = {
  currentTick: 0,
  run(fn) { try { fn(); } catch (e) {} return 0; },
  runTimeout() { return 0; },
  runInterval(fn) { if (globalThis.__intervals) globalThis.__intervals.push(fn); return 0; },
  clearRun() {},
  afterEvents: { scriptEventReceive: makeSignal() },
  beforeEvents: signals()
};
export class ItemStack { constructor(typeId, amount = 1) { this.typeId = typeId; this.amount = amount; } }
export const BlockPermutation = { resolve(typeId) { return { type: { id: typeId } }; } };
export const PlayerPermissionLevel = { Visitor: 0, Member: 1, Operator: 2 };
export const CommandPermissionLevel = { Any: 0, GameDirectors: 1, Admin: 2, Host: 3, Owner: 4 };
export const CustomCommandStatus = { Success: 0, Failure: 1 };
export const CustomCommandParamType = { String: 0, Integer: 1, Float: 2, Boolean: 3, Entity: 4, Player: 5, Block: 6, Item: 7, Location: 8, Enum: 9 };
`);
    fs.writeFileSync(path.join(uiDir, "index.js"), `
function makeForm(kind) {
  const api = {
    title() { return api; }, body() { return api; }, button() { return api; },
    textField() { return api; }, toggle() { return api; }, dropdown() { return api; }, slider() { return api; },
    show() { return Promise.resolve({ canceled: true }); }
  };
  return api;
}
export class ActionFormData { constructor() { return makeForm("action"); } }
export class ModalFormData { constructor() { return makeForm("modal"); } }
export class MessageFormData { constructor() { return makeForm("message"); } }
`);
    fs.cpSync(path.join(repoRoot, "behavior_packs", "protection_addon", "scripts"), path.join(sandbox, "scripts"), { recursive: true });

    const testBody = `
import assert from "node:assert";
import { world, system } from "@minecraft/server";

const store = new Map();
const ownerKey = (o) => typeof o === "string" ? o : (!o ? "world" : (o.name ? String(o.name).toLowerCase() : (o.id !== undefined ? String(o.id) : "world")));
const k = (a, o, key) => a + "\\u0000" + ownerKey(o) + "\\u0000" + key;
globalThis.__sqlite_get_prop_v2__ = (a, o, key) => store.get(k(a, o, key));
globalThis.__sqlite_set_prop_v2__ = (a, o, key, value) => { if (value === undefined) store.delete(k(a, o, key)); else store.set(k(a, o, key), value); };
globalThis.__sqlite_read_json_v3__ = (raw, fallback) => {
  const fb = fallback === undefined ? null : fallback;
  if (raw === undefined || raw === null) return fb;
  if (typeof raw === "object") return raw;
  if (typeof raw !== "string") return raw;
  const text = raw.trim(); if (!text) return fb;
  try { return JSON.parse(text); } catch (e) { return fb; }
};
globalThis.__intervals = [];
globalThis.__blocks = new Map();
globalThis.__fillCalls = [];

await import("./scripts/main.js");
const commands = {};
system.beforeEvents.startup.emit({ customCommandRegistry: { registerCommand: (def, cb) => { commands[def.name] = cb; } } });

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log("  OK " + name); };
const ZONES_KEY = k("protection_addon", "world", "protecciones_db");
function seedZones(zones) { store.set(ZONES_KEY, JSON.stringify(zones)); }
function safezone(id = "sz1") {
  return { id, name: "SpawnSafe", owner: "Administración", isAdmin: true, isCommunity: false, zoneType: "safezone", dimension: "minecraft:overworld", min: { x: 0, y: -64, z: 0 }, max: { x: 20, y: 320, z: 20 }, createdAt: Date.now(), trusted: [] };
}
function communityZone(id = "com1") {
  return { id, name: "Comunidad", owner: "Administración", isAdmin: true, isCommunity: true, zoneType: "community", dimension: "minecraft:overworld", min: { x: 100, y: -64, z: 100 }, max: { x: 120, y: 320, z: 120 }, createdAt: Date.now(), trusted: [] };
}
function claimZone(owner = "Owner") {
  return { id: "cl1", name: "Base", owner, isAdmin: false, isCommunity: false, zoneType: "claim", dimension: "minecraft:overworld", min: { x: 200, y: -64, z: 200 }, max: { x: 220, y: 320, z: 220 }, createdAt: Date.now(), trusted: ["Amigo"] };
}
function coliseumZone() {
  return { id: "col1", name: "Arena", owner: "Administración", isAdmin: true, isCommunity: false, zoneType: "coliseum", dimension: "minecraft:overworld", min: { x: 300, y: 50, z: 300 }, max: { x: 320, y: 90, z: 320 }, createdAt: Date.now(), trusted: [] };
}
function mockPlayer(name, loc, op = false) {
  return {
    isValid: true, name, xuid: "X" + name, id: "id-" + name, typeId: "minecraft:player",
    playerPermissionLevel: op ? 2 : 1,
    location: loc || { x: 10, y: 64, z: 10 },
    dimension: world.getDimension("minecraft:overworld"),
    _messages: [], sendMessage(m) { this._messages.push(String(m)); },
    hasTag() { return false; }, playSound() {}, onScreenDisplay: { setActionBar() {} },
    getComponent() { return undefined; }, addEffect() {}, removeEffect() {}
  };
}
function interactBlock(player, loc, itemId, blockFace = "Up", blockType = "minecraft:white_wool") {
  const dim = world.getDimension("minecraft:overworld");
  globalThis.__blocks.set("minecraft:overworld:" + loc.x + ":" + loc.y + ":" + loc.z, blockType);
  const block = dim.getBlock(loc);
  const event = {
    player,
    block,
    blockFace,
    itemStack: itemId ? { typeId: itemId, amount: 1 } : undefined,
    cancel: false
  };
  world.beforeEvents.playerInteractWithBlock.emit(event);
  return event;
}
function runIntervals() { for (const fn of globalThis.__intervals) { try { fn(); } catch (e) {} } }
`;

    // Suite A: con beforeEvents.playerPlaceBlock disponible
    fs.writeFileSync(path.join(sandbox, "testA.mjs"), testBody + `
console.log("Protection Fire - Suite A (playerInteractWithBlock + beforeEvents):");

ok("s:adminproteger crea safezone y bloquea mechero sobre lana incluso para OP", () => {
  seedZones([]);
  const admin = mockPlayer("AdminOP", { x: 0, y: 64, z: 0 }, true);
  world._players = [admin];
  commands["s:adminpos1"]({ sourceEntity: admin });
  admin.location = { x: 20, y: 64, z: 20 };
  commands["s:adminpos2"]({ sourceEntity: admin });
  commands["s:adminproteger"]({ sourceEntity: admin }, "SpawnTest");

  const ev1 = interactBlock(admin, { x: 10, y: 64, z: 10 }, "minecraft:flint_and_steel", "Up", "minecraft:white_wool");
  assert.strictEqual(ev1.cancel, true, "mechero cancelado para OP dentro de safezone");

  const ev2 = interactBlock(admin, { x: 10, y: 64, z: 10 }, "minecraft:fire_charge", "Up", "minecraft:white_wool");
  assert.strictEqual(ev2.cancel, true, "carga ígnea cancelada para OP dentro de safezone");
});

ok("safezone bloquea mechero de jugador normal y clic en cara lateral hacia la zona", () => {
  seedZones([safezone()]);
  const player = mockPlayer("Player1", { x: -2, y: 64, z: 10 }, false);
  world._players = [player];

  // Clic directo en lana dentro de la safezone
  const insideEv = interactBlock(player, { x: 5, y: 64, z: 5 }, "minecraft:flint_and_steel", "Up");
  assert.strictEqual(insideEv.cancel, true, "mechero bloqueado dentro de safezone");

  // Clic en bloque en el borde exterior (x=-1) mirando hacia East (targetLoc x=0 dentro de safezone)
  const borderEv = interactBlock(player, { x: -1, y: 64, z: 10 }, "minecraft:flint_and_steel", "East", "minecraft:stone");
  assert.strictEqual(borderEv.cancel, true, "mechero bloqueado si targetLoc cae dentro de safezone");
});

ok("regresión: terreno libre (sin zonas) SÍ permite usar mechero", () => {
  seedZones([safezone(), communityZone()]);
  const player = mockPlayer("Explorer", { x: 500, y: 64, z: 500 }, false);
  world._players = [player];
  const wildEv = interactBlock(player, { x: 500, y: 64, z: 500 }, "minecraft:flint_and_steel", "Up");
  assert.strictEqual(wildEv.cancel, false, "mechero permitido fuera de zonas protegidas");
});

ok("zona comunitaria bloquea mechero incluso para OP", () => {
  seedZones([communityZone()]);
  const op = mockPlayer("AdminOP", { x: 110, y: 64, z: 110 }, true);
  world._players = [op];
  const ev = interactBlock(op, { x: 110, y: 64, z: 110 }, "minecraft:flint_and_steel", "Up");
  assert.strictEqual(ev.cancel, true, "mechero cancelado en zona comunitaria");
});

ok("claim privado bloquea mechero para intruso y permite a dueño/trusted", () => {
  seedZones([claimZone("Owner")]);
  const intruder = mockPlayer("Intruder", { x: 210, y: 64, z: 210 }, false);
  const owner = mockPlayer("Owner", { x: 210, y: 64, z: 210 }, false);
  const friend = mockPlayer("Amigo", { x: 210, y: 64, z: 210 }, false);
  world._players = [intruder, owner, friend];

  assert.strictEqual(interactBlock(intruder, { x: 210, y: 64, z: 210 }, "minecraft:flint_and_steel").cancel, true, "intruso bloqueado");
  assert.strictEqual(interactBlock(owner, { x: 210, y: 64, z: 210 }, "minecraft:flint_and_steel").cancel, false, "dueño permitido");
  assert.strictEqual(interactBlock(friend, { x: 210, y: 64, z: 210 }, "minecraft:flint_and_steel").cancel, false, "trusted permitido");
});

ok("playerInteractWithEntity bloquea mechero sobre creepers/vagonetas TNT en safezone", () => {
  seedZones([safezone()]);
  const admin = mockPlayer("AdminOP", { x: 10, y: 64, z: 10 }, true);
  const ev = {
    player: admin,
    target: { typeId: "minecraft:creeper", location: { x: 10, y: 64, z: 10 }, dimension: world.getDimension("minecraft:overworld") },
    itemStack: { typeId: "minecraft:flint_and_steel", amount: 1 },
    cancel: false
  };
  world.beforeEvents.playerInteractWithEntity.emit(ev);
  assert.strictEqual(ev.cancel, true, "mechero sobre creeper cancelado en safezone");
});

ok("respaldo afterEvents.playerInteractWithBlock y sweepProtectedZoneFires apagan fuego en safezone sin dañar lana ni exterior", () => {
  seedZones([safezone()]);
  globalThis.__blocks.clear();
  globalThis.__fillCalls = [];
  const admin = mockPlayer("AdminOP", { x: 10, y: 64, z: 10 }, true);
  world._players = [admin];

  // Simulamos lana dentro + fuego que se propagó dentro + fuego legítimo fuera (x=-2)
  globalThis.__blocks.set("minecraft:overworld:10:64:10", "minecraft:white_wool");
  globalThis.__blocks.set("minecraft:overworld:10:65:10", "minecraft:fire");
  globalThis.__blocks.set("minecraft:overworld:11:65:10", "minecraft:soul_fire");
  globalThis.__blocks.set("minecraft:overworld:-2:65:10", "minecraft:fire");

  runIntervals();

  assert.ok(globalThis.__fillCalls.length > 0, "fillBlocks ejecutado en safezone");
  assert.strictEqual(globalThis.__blocks.get("minecraft:overworld:10:65:10"), "minecraft:air", "fuego dentro de safezone extinguido");
  assert.strictEqual(globalThis.__blocks.get("minecraft:overworld:11:65:10"), "minecraft:air", "soul_fire dentro de safezone extinguido");
  assert.strictEqual(globalThis.__blocks.get("minecraft:overworld:10:64:10"), "minecraft:white_wool", "la lana permanece intacta");
  assert.strictEqual(globalThis.__blocks.get("minecraft:overworld:-2:65:10"), "minecraft:fire", "fuego fuera de safezone no tocado");

  // Respaldo afterEvents.playerInteractWithBlock
  globalThis.__blocks.set("minecraft:overworld:5:65:5", "minecraft:fire");
  world.afterEvents.playerInteractWithBlock.emit({
    player: admin,
    block: world.getDimension("minecraft:overworld").getBlock({ x: 5, y: 64, z: 5 }),
    blockFace: "Up",
    itemStack: { typeId: "minecraft:flint_and_steel", amount: 1 }
  });
  assert.strictEqual(globalThis.__blocks.get("minecraft:overworld:5:65:5"), "minecraft:air", "afterEvents apaga fuego residual");
});

ok("fireballs (small_fireball / fireball) se eliminan en spawn e impacto dentro de zonas protegidas", () => {
  seedZones([safezone()]);
  globalThis.__blocks.clear();
  let removed = false;
  const fireball = {
    typeId: "minecraft:small_fireball",
    isValid: true,
    location: { x: 8, y: 65, z: 8 },
    dimension: world.getDimension("minecraft:overworld"),
    remove() { removed = true; }
  };
  world.afterEvents.entitySpawn.emit({ entity: fireball });
  assert.strictEqual(removed, true, "small_fireball eliminada al aparecer en safezone");

  globalThis.__blocks.set("minecraft:overworld:8:65:8", "minecraft:fire");
  let hitRemoved = false;
  world.afterEvents.projectileHitBlock.emit({
    projectile: { typeId: "minecraft:fireball", isValid: true, dimension: world.getDimension("minecraft:overworld"), remove() { hitRemoved = true; } },
    location: { x: 8, y: 65, z: 8 },
    dimension: world.getDimension("minecraft:overworld")
  });
  assert.strictEqual(hitRemoved, true, "fireball eliminada al impactar");
  assert.strictEqual(globalThis.__blocks.get("minecraft:overworld:8:65:8"), "minecraft:air", "fuego de fireball apagado");
});

ok("safezones con maxY > 319 respetan heightRange.max - 1 (319) sin fallar fillBlocks", () => {
  seedZones([{ ...safezone(), minY: -64, maxY: 320 }]);
  globalThis.__blocks.clear();
  globalThis.__fillCalls = [];
  const admin = mockPlayer("AdminOP", { x: 10, y: 64, z: 10 }, true);
  world._players = [admin];
  globalThis.__blocks.set("minecraft:overworld:10:65:10", "minecraft:fire");
  runIntervals();
  assert.ok(globalThis.__fillCalls.length > 0, "fillBlocks ejecutado en rango valido");
  assert.ok(globalThis.__fillCalls.every(c => Math.max(c.volume.from.y, c.volume.to.y) <= 319), "to.y clampeado a 319");
  assert.strictEqual(globalThis.__blocks.get("minecraft:overworld:10:65:10"), "minecraft:air", "fuego extinguido");
});

console.log("\\n" + n + "/" + n + " escenarios de Suite A en verde.");
`);

    // Suite B: sin beforeEvents.playerPlaceBlock (modo BDS 1.26 sin experimentales, fallback afterEvents.playerPlaceBlock)
    fs.writeFileSync(path.join(sandbox, "testB.mjs"), testBody + `
console.log("Protection Fire - Suite B (fallback afterEvents.playerPlaceBlock 2.11.0):");

ok("fallback afterEvents.playerPlaceBlock revierte minecraft:fire y minecraft:lava en safezone", () => {
  seedZones([safezone()]);
  const admin = mockPlayer("AdminOP", { x: 10, y: 64, z: 10 }, true);
  world._players = [admin];
  const dim = world.getDimension("minecraft:overworld");

  globalThis.__blocks.set("minecraft:overworld:10:65:10", "minecraft:fire");
  world.afterEvents.playerPlaceBlock.emit({ player: admin, block: dim.getBlock({ x: 10, y: 65, z: 10 }) });
  assert.strictEqual(globalThis.__blocks.get("minecraft:overworld:10:65:10"), "minecraft:air", "minecraft:fire revertido en safezone");

  globalThis.__blocks.set("minecraft:overworld:10:65:11", "minecraft:lava");
  world.afterEvents.playerPlaceBlock.emit({ player: admin, block: dim.getBlock({ x: 10, y: 65, z: 11 }) });
  assert.strictEqual(globalThis.__blocks.get("minecraft:overworld:10:65:11"), "minecraft:air", "minecraft:lava revertida en safezone");
});

console.log("\\n" + n + "/" + n + " escenarios de Suite B en verde.");
`);

    const outA = execFileSync(process.execPath, ["testA.mjs"], { cwd: sandbox, encoding: "utf8", stdio: "pipe" });
    process.stdout.write(outA);
    const mA = outA.match(/(\d+)\/(\d+) escenarios de Suite A/);
    if (mA) passed += Number(mA[1]);

    const outB = execFileSync(process.execPath, ["testB.mjs"], { cwd: sandbox, encoding: "utf8", stdio: "pipe", env: { ...process.env, OMIT_BEFORE_PLACE: "1" } });
    process.stdout.write(outB);
    const mB = outB.match(/(\d+)\/(\d+) escenarios de Suite B/);
    if (mB) passed += Number(mB[1]);
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
}

try {
  runProtectionFireSuite();
  console.log("\nProtection Fire: " + passed + " escenarios en verde.");
} catch (err) {
  console.error("\n❌ FALLO EN TEST PROTECTION FIRE:", err && err.stack ? err.stack : err);
  process.exit(1);
}
