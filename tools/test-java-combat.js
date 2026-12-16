#!/usr/bin/env node
/**
 * ==============================================================================
 * TEST SUITE — JAVA COMBAT ADDON (v1.0.0) + ANTICHEAT V2 GRACE INTEGRATION
 * ==============================================================================
 * Valida:
 *   1. Fórmula de multiplicador de daño en 0%, 50%, 85%, 100% + rebalanceo Java/Filo.
 *   2. Tabla APS de armas + modificadores Haste (+10%/nv) y Mining Fatigue (-10%/nv).
 *   3. CooldownManager: reinicio en ataque y al cambiar de slot/arma en hotbar.
 *   4. Prioridad exacta Java (NoDamage > Weak > Sprint-Knockback > Critical > Sweep > Strong).
 *   5. Exclusiones de Barrido (clan, safezone, spawn, claim no-PvP, newbie, fcx:survival_prop, mascotas, aldeanos).
 *   6. Escudo: bloqueo frontal, ruptura por hacha (100 ticks / 5.0s) y cooldown lógico + startItemCooldown.
 *   7. Regeneración por saturación (10 ticks fast / 80 ticks slow / naturalRegeneration=false).
 *   8. Integración real con anticheat_addon v1.1.1 (fcx_ac_combat_grace_until + scriptevent anti-player).
 *   9. Contrato HudBridge (crosshair, hotbar, actionbar, off).
 *
 * Uso: node tools/test-java-combat.js
 * ==============================================================================
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { execFileSync } = require("child_process");

const repoRoot = path.resolve(__dirname, "..");
const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "java-combat-"));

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
  gameRules: { naturalRegeneration: true },
  getAllPlayers() { return this._players; },
  getDimension(id = "minecraft:overworld") {
    return {
      id,
      _particles: [],
      _sounds: [],
      _entities: [],
      runCommand(cmd) { world._commands.push(cmd); return { successCount: 1 }; },
      getBlock() { return { isAir: true, typeId: "minecraft:air" }; },
      getEntities() { return this._entities; },
      spawnParticle(id, pos) { this._particles.push({ id, pos }); },
      playSound(id, pos, opts) { this._sounds.push({ id, pos, opts }); },
    };
  },
  sendMessage(msg) { this._messages.push(msg); },
  afterEvents: {
    playerLeave: makeSignal(), playerSpawn: makeSignal(), entityHurt: makeSignal(),
    entityHitEntity: makeSignal(), playerSwingStart: makeSignal(), playerBreakBlock: makeSignal(),
    playerPlaceBlock: makeSignal(), playerInteractWithBlock: makeSignal(),
    playerInteractWithEntity: makeSignal(), itemStartUse: makeSignal(), itemStopUse: makeSignal(),
    itemReleaseUse: makeSignal(), entityDie: makeSignal(),
  },
  beforeEvents: {
    entityHurt: makeSignal(), playerBreakBlock: makeSignal(), startup: makeSignal(),
  },
};
export const system = {
  currentTick: 0,
  _scriptEvents: [],
  _nextTimerId: 1,
  _timers: new Map(),
  run(fn) { fn(); return 0; },
  runTimeout(fn, delayTicks = 1) {
    const id = this._nextTimerId++;
    this._timers.set(id, { runAt: this.currentTick + Math.max(0, Number(delayTicks) || 0), fn });
    return id;
  },
  clearRun(id) { this._timers.delete(id); },
  advanceTo(targetTick) {
    while (this.currentTick < targetTick) {
      this.currentTick += 1;
      for (const [id, entry] of Array.from(this._timers.entries())) {
        if (entry.runAt <= this.currentTick) {
          this._timers.delete(id);
          entry.fn();
        }
      }
    }
  },
  runInterval() { return 0; },
  sendScriptEvent(id, message) { this._scriptEvents.push({ id, message }); },
  afterEvents: { scriptEventReceive: makeSignal() },
  beforeEvents: { startup: makeSignal() },
};
export const EntityDamageCause = { entityAttack: "entityAttack", override: "override" };
export const EntitySwingSource = {
  Attack: "Attack",
  Build: "Build",
  DropItem: "DropItem",
  Event: "Event",
  Interact: "Interact",
  Mine: "Mine",
  None: "None",
  ThrowItem: "ThrowItem",
  UseItem: "UseItem",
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

  fs.cpSync(path.join(repoRoot, "behavior_packs", "java_combat_addon", "scripts"), path.join(sandbox, "jc"), { recursive: true });
  fs.cpSync(path.join(repoRoot, "behavior_packs", "anticheat_addon", "scripts"), path.join(sandbox, "ac"), { recursive: true });

  const testScript = `
import assert from "node:assert";
import { world, system, PlayerPermissionLevel } from "@minecraft/server";
import {
  WEAPON_TABLE,
  getWeaponStats,
  getEffectiveAttackSpeed,
  getRequiredChargeTicks,
  computeEnchantDamageBonuses,
} from "./jc/WeaponData.js";
import {
  CooldownManager,
  computeJavaDamageMultiplier,
} from "./jc/CooldownManager.js";
import {
  canHarmTarget,
  inspectProtectionAt,
  areSameClan,
  hasNewbieImmunity,
} from "./jc/ProtectionGuard.js";
import { ShieldManager, SHIELD_DISABLE_TICKS } from "./jc/ShieldManager.js";
import {
  ATTACK_TYPES,
  CombatEngine,
  classifyAttack,
  computeDamageAdjustment,
  findAimedLivingTarget,
  isValidSweepCandidate,
  grantAnticheatCombatGrace,
  MIN_SCALED_DAMAGE_FLOOR,
} from "./jc/CombatEngine.js";
import { RegenEngine, evaluateRegenStep } from "./jc/RegenEngine.js";
import { HudBridge, buildHudSignalPayload, HUD_PREFIX_CROSSHAIR, HUD_PREFIX_HOTBAR, HUD_STATES } from "./jc/HudBridge.js";
import { ConfigStore, HUD_MODES } from "./jc/ConfigStore.js";

// Anticheat V2
import { Config as AcConfig } from "./ac/Config.js";
import { ExemptionManager as AcExemptionManager, COMBAT_GRACE_PROP } from "./ac/ExemptionManager.js";
import { CombatAnalyzer as AcCombatAnalyzer } from "./ac/CombatAnalyzer.js";
import { ViolationManager as AcViolationManager } from "./ac/ViolationManager.js";
import { playerKey as acPlayerKey } from "./ac/Identity.js";
import "./ac/main.js";
import "./jc/main.js";

// Mock SQLite V3 bridge en RAM
const sqliteStore = new Map();
const sk = (a, o, k) => a + "\\u0000" + o + "\\u0000" + k;
globalThis.__sqlite_get_prop_v2__ = (a, o, k) => sqliteStore.get(sk(a, typeof o === "string" ? o : (o?.name || "world").toLowerCase(), k));
globalThis.__sqlite_set_prop_v2__ = (a, o, k, v) => {
  const key = sk(a, typeof o === "string" ? o : (o?.name || "world").toLowerCase(), k);
  if (v === undefined) sqliteStore.delete(key);
  else sqliteStore.set(key, v);
};
globalThis.__sqlite_read_json_v3__ = (r, fb = null) => (r === undefined || r === null ? fb : (typeof r === "string" ? JSON.parse(r) : r));
globalThis.__sqlite_is_hydrated_v3__ = () => true;

function makeEntity(id, typeId, opts = {}) {
  const dynProps = new Map();
  const tags = new Set(opts.tags || []);
  const cooldowns = new Map();
  const effects = opts.effects || {};
  const equip = opts.equipment || {};
  const comps = opts.components || {};
  const titles = [];
  const actionBars = [];
  const messages = [];
  const knockbacks = [];
  const damages = [];
  const dim = opts.dimension || world.getDimension(opts.dimId || "minecraft:overworld");
  let loc = opts.location ? { ...opts.location } : { x: 200, y: 64, z: 200 };
  let vel = opts.velocity ? { ...opts.velocity } : { x: 0, y: 0, z: 0 };

  const ent = {
    id,
    name: opts.name || id,
    xuid: opts.xuid || ("XUID-" + id),
    typeId,
    isValid: opts.isValid ?? true,
    playerPermissionLevel: opts.op ? PlayerPermissionLevel.Operator : PlayerPermissionLevel.Member,
    selectedSlotIndex: opts.selectedSlotIndex ?? 0,
    isOnGround: opts.isOnGround ?? true,
    isSprinting: opts.isSprinting ?? false,
    isSneaking: opts.isSneaking ?? false,
    isInWater: opts.isInWater ?? false,
    isSwimming: opts.isSwimming ?? false,
    isClimbing: opts.isClimbing ?? false,
    isGliding: opts.isGliding ?? false,
    dimension: dim,
    get location() { return loc; },
    set location(v) { loc = { ...v }; },
    getVelocity() { return vel; },
    setVelocity(v) { vel = { ...v }; },
    getHeadLocation() { return { x: loc.x, y: loc.y + 1.62, z: loc.z }; },
    getViewDirection() { return opts.viewDir || { x: 0, y: 0, z: 1 }; },
    getEntitiesFromViewDirection(rcOpts) { return typeof opts.viewEntities === "function" ? opts.viewEntities(rcOpts) : (opts.viewEntities || []); },
    getGameMode() { return opts.gameMode || "Survival"; },
    getEffect(effId) { return effects[effId] || effects[effId.replace("minecraft:", "")] || null; },
    hasTag(t) { return tags.has(t); },
    getTags() { return Array.from(tags); },
    addTag(t) { tags.add(t); },
    getDynamicProperty(k) { return dynProps.get(k); },
    setDynamicProperty(k, v) { dynProps.set(k, v); },
    startItemCooldown(cat, ticks) { cooldowns.set(cat, system.currentTick + ticks); },
    getItemCooldown(cat) { return Math.max(0, (cooldowns.get(cat) || 0) - system.currentTick); },
    applyKnockback(horiz, vert) { knockbacks.push({ horiz, vert }); },
    applyDamage(amount, dOpts) { damages.push({ amount, dOpts }); return true; },
    sendMessage(m) { messages.push(m); },
    onScreenDisplay: {
      setTitle(t, o) { titles.push({ t, o }); },
      setActionBar(t) { actionBars.push(t); },
    },
    getComponent(compId) {
      if (compId === "minecraft:equippable" || compId === "equippable") {
        return {
          getEquipment(slot) { return equip[slot]; },
          setEquipment(slot, item) { equip[slot] = item; return true; },
        };
      }
      if (comps[compId]) return comps[compId];
      if (compId === "minecraft:health" || compId === "health") {
        return { currentValue: opts.health ?? 20, effectiveMax: 20 };
      }
      if (opts.tamed && (compId === "minecraft:tameable" || compId === "tameable")) {
        return { isTamed: true };
      }
      return undefined;
    },
    _titles: titles,
    _actionBars: actionBars,
    _messages: messages,
    _knockbacks: knockbacks,
    _damages: damages,
    _cooldowns: cooldowns,
    _equip: equip,
  };
  return ent;
}

function makeItem(typeId, enchants = []) {
  return {
    typeId,
    getComponent(id) {
      if (id === "minecraft:enchantable" || id === "enchantable") {
        return { getEnchantments: () => enchants };
      }
      return undefined;
    },
    getLore() { return []; },
  };
}

// =========================================================================
// 1. FÓRMULA DE MULTIPLICADOR DE DAÑO Y REBALANCEO JAVA
// =========================================================================
assert.ok(Math.abs(computeJavaDamageMultiplier(0) - 0.2) < 1e-6, "0% -> 0.2");
assert.ok(Math.abs(computeJavaDamageMultiplier(0.5) - 0.4) < 1e-6, "50% -> 0.4");
assert.ok(Math.abs(computeJavaDamageMultiplier(0.85) - 0.778) < 1e-6, "85% -> 0.778");
assert.ok(Math.abs(computeJavaDamageMultiplier(1.0) - 1.0) < 1e-6, "100% -> 1.0");

// Espada de diamante (Bedrock 8 -> Java 7) al 50% carga -> 7 * 0.4 = 2.8
const swordStats = getWeaponStats("minecraft:diamond_sword");
const weakSwordAdj = computeDamageAdjustment({
  incomingDamage: 8,
  charge: 0.5,
  attackType: ATTACK_TYPES.WEAK,
  weaponStats: swordStats,
  snapshot: { isOnGround: true },
  config: { cooldownEnabled: true, rebalanceDamage: true },
});
assert.ok(Math.abs(weakSwordAdj.adjustedDamage - 2.8) < 0.01, "Diamond sword 50% = 2.8, got " + weakSwordAdj.adjustedDamage);

// Crítico falso de Bedrock mientras cae pero spam-clickea al 50%: debe neutralizar el 1.5x vanilla
const spamFallAdj = computeDamageAdjustment({
  incomingDamage: 12, // Bedrock ya multiplicó 8 * 1.5 = 12
  charge: 0.5,
  attackType: ATTACK_TYPES.WEAK,
  weaponStats: swordStats,
  snapshot: { isOnGround: false, velocityY: -0.3 },
  config: { cooldownEnabled: true, rebalanceDamage: true },
});
assert.ok(Math.abs(spamFallAdj.adjustedDamage - 2.8) < 0.01, "Spam fall neutraliza crit Bedrock: 2.8, got " + spamFallAdj.adjustedDamage);

// Crítico Java real al 100% carga con Espada de Diamante -> 7 * 1.5 = 10.5 (sin doble 1.5x!)
const realCritAdj = computeDamageAdjustment({
  incomingDamage: 12, // Bedrock 8 * 1.5
  charge: 1.0,
  attackType: ATTACK_TYPES.CRITICAL,
  weaponStats: swordStats,
  snapshot: { isOnGround: false, velocityY: -0.3 },
  config: { cooldownEnabled: true, rebalanceDamage: true },
});
assert.ok(Math.abs(realCritAdj.adjustedDamage - 10.5) < 0.01, "Crit Java Diamond Sword = 10.5, got " + realCritAdj.adjustedDamage);

// Hacha de Netherita Java (Bedrock 8 -> Java 10) al 100%
const nethAxeAdj = computeDamageAdjustment({
  incomingDamage: 8,
  charge: 1.0,
  attackType: ATTACK_TYPES.STRONG,
  weaponStats: getWeaponStats("minecraft:netherite_axe"),
  snapshot: { isOnGround: true },
  config: { cooldownEnabled: true, rebalanceDamage: true },
});
assert.ok(Math.abs(nethAxeAdj.adjustedDamage - 10) < 0.01, "Netherite axe rebalance = 10, got " + nethAxeAdj.adjustedDamage);

// Encantamientos Java: Filo V = 0.5 * 5 + 0.5 = 3.0 (vs Bedrock 6.25), Castigo II vs zombie = 5.0
const sharpBonus = computeEnchantDamageBonuses({ sharpness: 5 }, "minecraft:player");
assert.strictEqual(sharpBonus.javaBonus, 3.0, "Java Sharpness V = 3.0");
assert.strictEqual(sharpBonus.bedrockBonus, 6.25, "Bedrock Sharpness V = 6.25");
const smiteBonus = computeEnchantDamageBonuses({ smite: 2 }, "minecraft:zombie");
assert.strictEqual(smiteBonus.javaBonus, 5.0, "Smite II vs zombie = 5.0");
console.log("OK 1: Fórmula de multiplicador (0%/50%/85%/100%), rebalanceo Java, anti-doble-crit y Filo/Castigo");

// =========================================================================
// 2. TABLA DE ARMAS APS + HASTE / FATIGUE + COOLDOWN MANAGER
// =========================================================================
assert.strictEqual(getWeaponStats("minecraft:wooden_sword").javaDamage, 4);
assert.strictEqual(getWeaponStats("minecraft:netherite_sword").aps, 1.6);
assert.strictEqual(getWeaponStats("minecraft:wooden_axe").aps, 0.8);
assert.strictEqual(getWeaponStats("minecraft:iron_axe").aps, 0.9);
assert.strictEqual(getWeaponStats("minecraft:diamond_axe").javaDamage, 9);
assert.strictEqual(getWeaponStats("minecraft:netherite_axe").javaDamage, 10);
assert.strictEqual(getWeaponStats("minecraft:diamond_pickaxe").aps, 1.2);
assert.strictEqual(getWeaponStats("minecraft:iron_shovel").aps, 1.0);
assert.strictEqual(getWeaponStats("minecraft:wooden_hoe").aps, 1.0);
assert.strictEqual(getWeaponStats("minecraft:stone_hoe").aps, 2.0);
assert.strictEqual(getWeaponStats("minecraft:iron_hoe").aps, 3.0);
assert.strictEqual(getWeaponStats("minecraft:diamond_hoe").aps, 4.0);
assert.strictEqual(getWeaponStats("minecraft:trident").javaDamage, 9);
assert.strictEqual(getWeaponStats("minecraft:trident").aps, 1.1);
assert.strictEqual(getWeaponStats("minecraft:mace").javaDamage, 6);
assert.strictEqual(getWeaponStats("minecraft:mace").aps, 0.6);
assert.strictEqual(getWeaponStats(undefined).aps, 4.0);

assert.ok(Math.abs(getEffectiveAttackSpeed(1.6, 2, 0) - 1.92) < 1e-6, "Haste II: +20% APS");
assert.ok(Math.abs(getEffectiveAttackSpeed(1.6, 0, 1) - 1.44) < 1e-6, "Mining Fatigue I: -10% APS");
assert.ok(Math.abs(getRequiredChargeTicks(1.0) - 20) < 1e-6, "1.0 APS = 20 ticks");

const cdPlayer = makeEntity("p-cd", "minecraft:player", {
  equipment: { Mainhand: makeItem("minecraft:netherite_axe") },
});
let t = CooldownManager.peekCharge(cdPlayer, 100);
assert.strictEqual(t.charge, 1, "Empieza cargado al 100%");
CooldownManager.resetCooldown(cdPlayer, 100);
t = CooldownManager.peekCharge(cdPlayer, 110);
assert.ok(Math.abs(t.charge - 0.5) < 1e-6, "10/20 ticks = 50% carga");
// Cambio de slot reinicia cooldown exactamente como Java
cdPlayer.selectedSlotIndex = 1;
cdPlayer._equip.Mainhand = makeItem("minecraft:diamond_sword");
t = CooldownManager.syncSlotAndWeapon(cdPlayer, 130);
assert.strictEqual(t.resetBySwap, true, "Cambio de slot reinicia cooldown");
assert.strictEqual(t.charge, 0, "Justo al cambiar slot, carga = 0");
t = CooldownManager.peekCharge(cdPlayer, 143);
assert.strictEqual(t.charge, 1, "Tras 13t con espada (12.5t req), carga = 1.0");
console.log("OK 2: Tabla completa de armas, Haste/Mining Fatigue y CooldownManager (golpe + hotbar swap)");

// =========================================================================
// 3. PRIORIDAD EXACTA DE CLASIFICACIÓN JAVA
// =========================================================================
assert.strictEqual(
  classifyAttack({ inIframes: true, charge: 1.0, snapshot: { isSprinting: true } }),
  ATTACK_TYPES.NO_DAMAGE,
  "i-frames gana prioridad 1"
);
assert.strictEqual(
  classifyAttack({ inIframes: false, charge: 0.848, snapshot: { isOnGround: false, velocityY: -0.4, weaponCategory: "sword" } }),
  ATTACK_TYPES.WEAK,
  "charge <= 0.848 es WEAK y anula Crítico/Barrido"
);
assert.strictEqual(
  classifyAttack({ inIframes: false, charge: 0.95, snapshot: { isSprinting: true, isOnGround: false, velocityY: -0.4, weaponCategory: "sword" } }),
  ATTACK_TYPES.SPRINT_KNOCKBACK,
  "Sprint-Knockback anula Crítico y Barrido"
);
assert.strictEqual(
  classifyAttack({ inIframes: false, charge: 0.95, snapshot: { isSprinting: false, isOnGround: false, velocityY: -0.2, weaponCategory: "sword" } }),
  ATTACK_TYPES.CRITICAL,
  "Crítico requiere >84.8%, sin sprint y cayendo"
);
assert.strictEqual(
  classifyAttack({ inIframes: false, charge: 0.95, snapshot: { isSprinting: false, isOnGround: true, horizontalSpeed: 0.15, weaponCategory: "sword" } }),
  ATTACK_TYPES.SWEEP,
  "Barrido requiere espada en suelo, sin sprint, velocidad <= caminata"
);
assert.strictEqual(
  classifyAttack({ inIframes: false, charge: 0.95, snapshot: { isSprinting: false, isOnGround: true, horizontalSpeed: 0.15, weaponCategory: "axe" } }),
  ATTACK_TYPES.STRONG,
  "Hacha en suelo sin sprint = Strong"
);
console.log("OK 3: Prioridad exacta Java (NoDamage > Weak > Sprint-Knockback > Critical > Sweep > Strong)");

// =========================================================================
// 4. EXCLUSIONES DEL BARRIDO Y PROTECCIONES DEL ECOSISTEMA
// =========================================================================
globalThis.__sqlite_set_prop_v2__("home_spawn_addon", "world", "spawn_x", 0);
globalThis.__sqlite_set_prop_v2__("home_spawn_addon", "world", "spawn_y", 64);
globalThis.__sqlite_set_prop_v2__("home_spawn_addon", "world", "spawn_z", 0);
globalThis.__sqlite_set_prop_v2__("home_spawn_addon", "world", "spawn_dimension", "minecraft:overworld");
globalThis.__sqlite_set_prop_v2__("protection_addon", "world", "protecciones_db", [
  { id: "safe1", isAdmin: true, dimension: "minecraft:overworld", min: { x: 400, y: 0, z: 400 }, max: { x: 420, y: 255, z: 420 } },
  { id: "claim1", zoneType: "claim", flags: { pvp: false }, dimension: "minecraft:overworld", min: { x: 600, y: 0, z: 600 }, max: { x: 620, y: 255, z: 620 } },
  { id: "col1", zoneType: "coliseum", isAdmin: true, dimension: "minecraft:overworld", min: { x: 800, y: 50, z: 800 }, max: { x: 820, y: 90, z: 820 } },
]);

const atkWild = makeEntity("atk", "minecraft:player", { name: "Attacker", location: { x: 200, y: 64, z: 200 } });
const primaryMob = makeEntity("mob1", "minecraft:zombie", { location: { x: 202, y: 64, z: 200 } });

const validMob = makeEntity("mob2", "minecraft:skeleton", { location: { x: 202.5, y: 64, z: 200.6 } });
assert.strictEqual(isValidSweepCandidate(atkWild, primaryMob, validMob), true, "Mob cercano válido para sweep");

const farMob = makeEntity("mob3", "minecraft:skeleton", { location: { x: 204.5, y: 64, z: 200 } });
assert.strictEqual(isValidSweepCandidate(atkWild, primaryMob, farMob), false, "Mob >3b excluido de sweep");

const propEnt = makeEntity("prop1", "fcx:survival_prop", { location: { x: 202.2, y: 64, z: 200.2 } });
assert.strictEqual(isValidSweepCandidate(atkWild, primaryMob, propEnt), false, "fcx:survival_prop excluido");

const npcEnt = makeEntity("npc1", "minecraft:villager", { tags: ["npc_interactivo"], location: { x: 202.2, y: 64, z: 200.2 } });
assert.strictEqual(isValidSweepCandidate(atkWild, primaryMob, npcEnt), false, "npc_interactivo excluido");

const petEnt = makeEntity("wolf1", "minecraft:wolf", { tamed: true, location: { x: 202.2, y: 64, z: 200.2 } });
assert.strictEqual(isValidSweepCandidate(atkWild, primaryMob, petEnt), false, "Mascota domesticada excluida");

// Clanes
globalThis.__sqlite_set_prop_v2__("clans_addon", atkWild, "clan_key", "lobos");
const clanMate = makeEntity("mate", "minecraft:player", { name: "ClanMate", location: { x: 202.2, y: 64, z: 200.2 } });
globalThis.__sqlite_set_prop_v2__("clans_addon", clanMate, "clan_key", "lobos");
assert.strictEqual(areSameClan(atkWild, clanMate), true);
assert.strictEqual(isValidSweepCandidate(atkWild, primaryMob, clanMate), false, "Compañero de clan excluido");

// Novatos
const newbiePlayer = makeEntity("newb", "minecraft:player", { name: "Newbie", tags: ["newbie_pvp_immune"], location: { x: 202.2, y: 64, z: 200.2 } });
assert.strictEqual(hasNewbieImmunity(newbiePlayer), true);
assert.strictEqual(isValidSweepCandidate(atkWild, primaryMob, newbiePlayer), false, "Novato inmune excluido");

// Safezone / Spawn / Claim no-PvP / Coliseo
const enemy = makeEntity("enemy", "minecraft:player", { name: "Enemy", location: { x: 410, y: 64, z: 410 } });
assert.strictEqual(canHarmTarget(atkWild, enemy).allowed, false, "Safezone bloquea ataque");
enemy.location = { x: 5, y: 64, z: 5 };
assert.strictEqual(canHarmTarget(atkWild, enemy).allowed, false, "Spawn bloquea ataque");
enemy.location = { x: 610, y: 64, z: 610 };
atkWild.location = { x: 608, y: 64, z: 610 };
assert.strictEqual(canHarmTarget(atkWild, enemy).allowed, false, "Claim con pvp=false bloquea ataque");
enemy.location = { x: 810, y: 64, z: 810 };
atkWild.location = { x: 808, y: 64, z: 810 };
assert.strictEqual(canHarmTarget(atkWild, enemy).allowed, true, "Coliseo permite PvP");
atkWild.location = { x: 200, y: 64, z: 200 };
console.log("OK 4: Exclusiones del barrido y protecciones (clanes, safezone, spawn, claims, coliseo, newbie, pets, props)");

// =========================================================================
// 5. ESCUDO Y RUPTURA CON HACHA (100 TICKS / 5.0s)
// =========================================================================
const blocker = makeEntity("blk", "minecraft:player", {
  name: "Blocker",
  location: { x: 203, y: 64, z: 200 },
  viewDir: { x: -1, y: 0, z: 0 }, // mirando hacia atacante en x=200
  isSneaking: true,
  equipment: { Offhand: makeItem("minecraft:shield") },
});
const swordHit = ShieldManager.evaluateHit(atkWild, blocker, getWeaponStats("minecraft:diamond_sword"), 500);
assert.strictEqual(swordHit.blocked, true, "Espada bloqueada frontalmente");
assert.strictEqual(swordHit.shieldBroken, false);

const axeHit = ShieldManager.evaluateHit(atkWild, blocker, getWeaponStats("minecraft:netherite_axe"), 500);
assert.strictEqual(axeHit.shieldBroken, true, "Hacha rompe escudo frontalmente");
system.currentTick = 500;
assert.strictEqual(ShieldManager.breakShield(blocker, atkWild, 500), true);
assert.strictEqual(blocker.getItemCooldown("shield"), SHIELD_DISABLE_TICKS, "startItemCooldown('shield', 100) aplicado");
system.currentTick = 550;
assert.strictEqual(ShieldManager.isShieldDisabled(blocker, 550), true, "Escudo deshabilitado a los 50 ticks");
system.currentTick = 600;
assert.strictEqual(ShieldManager.isShieldDisabled(blocker, 600), false, "Escudo recuperado a los 100 ticks");
console.log("OK 5: Bloqueo frontal de escudo y ruptura con hacha por 100 ticks (5.0s)");

// =========================================================================
// 6. REGENERACIÓN RÁPIDA POR SATURACIÓN
// =========================================================================
const fastStep = evaluateRegenStep({ health: 14, maxHealth: 20, hunger: 20, saturation: 5, lastFastHealTick: 90, lastSlowHealTick: 0 }, 100, true);
assert.strictEqual(fastStep.shouldHeal, true);
assert.strictEqual(fastStep.mode, "fast_saturation");
assert.strictEqual(fastStep.healAmount, 1);
assert.strictEqual(fastStep.newSaturation, 3.5);

const waitStep = evaluateRegenStep({ health: 14, maxHealth: 20, hunger: 20, saturation: 5, lastFastHealTick: 95, lastSlowHealTick: 0 }, 100, true);
assert.strictEqual(waitStep.shouldHeal, false, "Fast regen respeta intervalo de 10 ticks");

const slowStep = evaluateRegenStep({ health: 14, maxHealth: 20, hunger: 18, saturation: 0, lastFastHealTick: 0, lastSlowHealTick: 20 }, 100, true);
assert.strictEqual(slowStep.shouldHeal, true);
assert.strictEqual(slowStep.mode, "slow_hunger");

const offRule = evaluateRegenStep({ health: 14, maxHealth: 20, hunger: 20, saturation: 5, lastFastHealTick: 0, lastSlowHealTick: 0 }, 100, false);
assert.strictEqual(offRule.shouldHeal, false, "Respeta naturalRegeneration = false");
console.log("OK 6: Regeneración por saturación (10t rápido / 80t lento / gamerule)");

// =========================================================================
// 7. INTEGRACIÓN CON ANTICHEAT_ADDON v1.1.1
// =========================================================================
AcConfig.enabled = true;
AcConfig.modules.combat = true;
AcViolationManager.violations.clear();
const acAttacker = makeEntity("ac-atk", "minecraft:player", {
  name: "AcAttacker",
  location: { x: 0, y: 64, z: 0 },
  viewDir: { x: 0, y: 0, z: 1 },
});
const acVictim = makeEntity("ac-vic", "minecraft:player", {
  name: "AcVictim",
  location: { x: 0, y: 64, z: 7 }, // fuera de reach 4.8b para verificar la exención durante gracia
});
grantAnticheatCombatGrace(acAttacker, 500);
assert.ok(Number(acAttacker.getDynamicProperty(COMBAT_GRACE_PROP)) > Date.now(), "fcx_ac_combat_grace_until establecido");
assert.strictEqual(AcExemptionManager.hasCombatGrace(acAttacker), true, "Anticheat reconoce gracia de combate");
const graceRes = AcCombatAnalyzer.analyzeHit({ damagingEntity: acAttacker, hitEntity: acVictim });
assert.deepStrictEqual(graceRes.flags, [], "Durante gracia Java Sweep no dispara falsos positivos Reach/Angle/CPS");
assert.strictEqual(AcCombatAnalyzer.isInCombat(acPlayerKey(acAttacker)), true, "Combat Tag PvP sigue activo");

// Seguridad: un jugador no puede falsificar scriptevent anticheat:combat_grace
const spoofingPlayer = makeEntity("spoof", "minecraft:player", { name: "Spoofer" });
system.afterEvents.scriptEventReceive.emit({
  id: "anticheat:combat_grace",
  message: JSON.stringify({ player: "Spoofer", durationMs: 5000 }),
  sourceEntity: spoofingPlayer,
});
assert.strictEqual(AcExemptionManager.hasCombatGrace(spoofingPlayer), false, "Jugador bloqueado de falsificar combat_grace");

// Servidor sí puede otorgar gracia por scriptevent
world._players.push(spoofingPlayer);
system.afterEvents.scriptEventReceive.emit({
  id: "anticheat:combat_grace",
  message: JSON.stringify({ player: "Spoofer", durationMs: 500 }),
  sourceEntity: undefined,
});
assert.strictEqual(AcExemptionManager.hasCombatGrace(spoofingPlayer), true, "Servidor puede otorgar combat_grace por scriptevent");
console.log("OK 7: Integración Anticheat V2 v1.1.1 (gracia combate + anti-spoof scriptevent + combat tag)");

// =========================================================================
// 8. PUENTE HUD (EXCLUSIVIDAD DE MIRA + MULTIPLEXADO §f§c§)
// =========================================================================
assert.strictEqual(buildHudSignalPayload(HUD_MODES.CROSSHAIR, 0.5, HUD_STATES.CHARGING), HUD_PREFIX_CROSSHAIR + "§8§b§r");
assert.strictEqual(buildHudSignalPayload(HUD_MODES.HOTBAR, 1.0, HUD_STATES.CRIT_READY), HUD_PREFIX_HOTBAR + "§f§c§r");
const hudP = makeEntity("hud-p", "minecraft:player", { name: "HudPlayer" });
hudP.setDynamicProperty("fcx_hud_xp_token", "§f§c§2§1§1§r");
// Recargando (<100%): emite únicamente barra §b§r
const emittedCharging = HudBridge.updatePlayerHud(hudP, { mode: HUD_MODES.CROSSHAIR, charge: 0.5, hasTarget: false, cooldownEnabled: true }, 10);
assert.strictEqual(emittedCharging, HUD_PREFIX_CROSSHAIR + "§8§b§r§f§c§2§1§1§r");
// Cargado al 100% apuntando a entidad viva: emite únicamente '+' (§a§r) sin barra
const emittedAiming = HudBridge.updatePlayerHud(hudP, { mode: HUD_MODES.CROSSHAIR, charge: 1.0, hasTarget: true, isCritReady: false, cooldownEnabled: true }, 12);
assert.strictEqual(emittedAiming, HUD_PREFIX_CROSSHAIR + "§f§a§r§f§c§2§1§1§r");
// Cargado al 100% apuntando cayendo: emite únicamente crítico (§c§r)
const emittedCrit = HudBridge.updatePlayerHud(hudP, { mode: HUD_MODES.CROSSHAIR, charge: 1.0, hasTarget: true, isCritReady: true, cooldownEnabled: true }, 14);
assert.strictEqual(emittedCrit, HUD_PREFIX_CROSSHAIR + "§f§c§r§f§c§2§1§1§r");
// Cargado al 100% en reposo (sin entidad en mira): se oculta de inmediato preservando token XP RGB
const emittedIdle = HudBridge.updatePlayerHud(hudP, { mode: HUD_MODES.CROSSHAIR, charge: 1.0, hasTarget: false, cooldownEnabled: true }, 15);
assert.strictEqual(emittedIdle, null, "Al 100% sin objetivo se oculta de inmediato");
assert.strictEqual(hudP._titles[hudP._titles.length - 1].t, "§f§c§2§1§1§r", "Preserva token RGB XP al ocultar mira");
assert.strictEqual(hudP._actionBars.length, 0, "Crosshair no toca actionBar");

// Escudo roto: únicamente §d§r
const emittedShield = HudBridge.updatePlayerHud(hudP, { mode: HUD_MODES.CROSSHAIR, charge: 1.0, hasTarget: true, shieldDisableTicks: 80, cooldownEnabled: true }, 16);
assert.strictEqual(emittedShield, HUD_PREFIX_CROSSHAIR + "§d§r§f§c§2§1§1§r".replace("§d", "§f§d"));
assert.strictEqual(emittedShield, HUD_PREFIX_CROSSHAIR + "§f§d§r§f§c§2§1§1§r");

// Raycast de mira <= 3.5b filtra drops/props y acepta mobs vivos atacables
const aimZombie = makeEntity("aim-z", "minecraft:zombie", { location: { x: 200, y: 64, z: 202 } });
const aimDrop = makeEntity("aim-d", "minecraft:item", { location: { x: 200, y: 64, z: 201 } });
const aimPlayer = makeEntity("aim-p", "minecraft:player", {
  name: "AimPlayer",
  location: { x: 200, y: 64, z: 200 },
  viewEntities: (o) => {
    assert.strictEqual(o.maxDistance, 3.5);
    return [{ distance: 1.0, entity: aimDrop }, { distance: 2.0, entity: aimZombie }];
  },
});
assert.strictEqual(findAimedLivingTarget(aimPlayer, 3.5)?.id, "aim-z", "Raycast ignora items y detecta mob vivo en 3.5b");
console.log("OK 8: Puente HUD (exclusividad barra/+/crit/escudo, reposo limpio, multiplexado RGB y raycast 3.5b)");

// =========================================================================
// 9. SIN CANCELACIÓN DE GOLPES, CARRERA BDS playerSwingStart->beforeHurt Y SWING AL AIRE
// =========================================================================
ConfigStore.updateConfig({ enabled: true, cooldownEnabled: true, rebalanceDamage: true, criticalsEnabled: true, sweepEnabled: true, shieldBreakEnabled: true });
const spamAttacker = makeEntity("spam-atk", "minecraft:player", {
  name: "SpamAttacker",
  location: { x: 200, y: 64, z: 200 },
  equipment: { Mainhand: makeItem("minecraft:diamond_sword") }, // 12.5 ticks req
});
const spamTarget = makeEntity("spam-mob", "minecraft:zombie", { location: { x: 202, y: 64, z: 200 } });

// Piso mínimo seguro (>= 0.5) ante armadura pesada a carga 0%
const minFloorAdj = computeDamageAdjustment({
  incomingDamage: 1.0,
  charge: 0.0,
  attackType: ATTACK_TYPES.WEAK,
  weaponStats: getWeaponStats("minecraft:wooden_sword"),
  snapshot: { isOnGround: true },
  config: { cooldownEnabled: true, rebalanceDamage: true },
});
assert.ok(minFloorAdj.adjustedDamage >= MIN_SCALED_DAMAGE_FLOOR && minFloorAdj.adjustedDamage >= 0.5, "Piso mínimo seguro >= 0.5");

// 9a. Swing Mine NO reinicia; swing Attack al aire reinicia tras exactamente 2 ticks
system.currentTick = 1000;
assert.strictEqual(CooldownManager.peekCharge(spamAttacker, 1000).charge, 1);
world.afterEvents.playerSwingStart.emit({ player: spamAttacker, swingSource: "Mine" });
system.advanceTo(1002);
assert.strictEqual(CooldownManager.peekCharge(spamAttacker, 1002).charge, 1, "Swing Mine nunca reinicia Attack Cooldown");
world.afterEvents.playerSwingStart.emit({ player: spamAttacker, swingSource: "Attack" });
assert.strictEqual(CooldownManager.peekCharge(spamAttacker, 1002).charge, 1, "En tick T el swing diferido aún no pisa beforeHurt");
system.advanceTo(1003);
assert.strictEqual(CooldownManager.peekCharge(spamAttacker, 1003).charge, 1, "A 1 tick sin impacto aún espera ventana");
system.advanceTo(1004);
assert.strictEqual(CooldownManager.peekCharge(spamAttacker, 1004).charge, 0, "Swing Attack al aire sin impacto reinicia tras 2 ticks");

// 9b. Escenario BDS real: playerSwingStart en tick T (1020) y beforeEvents.entityHurt en tick T+1 (1021)
// Al 100% debe evaluarse con carga 1.0 (NO 0.08), NO cancelarse, y el fallback de 1t no debe hacer doble reset
system.currentTick = 1020;
assert.strictEqual(CooldownManager.peekCharge(spamAttacker, 1020).charge, 1);
world.afterEvents.playerSwingStart.emit({ player: spamAttacker, swingSource: "Attack" });
system.advanceTo(1021);
const hurtEvtBdsRace = {
  damage: 8,
  cancel: false,
  damageSource: { cause: "entityAttack", damagingEntity: spamAttacker },
  hurtEntity: spamTarget,
};
world.beforeEvents.entityHurt.emit(hurtEvtBdsRace);
assert.strictEqual(hurtEvtBdsRace.cancel, false, "Golpe BDS T->T+1 jamás se cancela");
assert.ok(Math.abs(hurtEvtBdsRace.damage - 7) < 0.05, "Golpe BDS T->T+1 lee carga 100% (daño 7, no 0.08): " + hurtEvtBdsRace.damage);
world.afterEvents.entityHitEntity.emit({ damagingEntity: spamAttacker, hitEntity: spamTarget });
assert.strictEqual(CooldownManager.peekCharge(spamAttacker, 1021).charge, 0, "Tras entityHitEntity en T+1 reinicia a 0");
system.advanceTo(1023);
assert.ok(Math.abs(CooldownManager.peekCharge(spamAttacker, 1023).charge - (2 / 12.5)) < 1e-6, "Ni swing ni fallback hacen doble reset en 1022/1023");

// 9c. Golpes rápidos con carga 0.0 y 0.15 NUNCA cancelan event.cancel; escalan con 0.2 + 0.8 * c^2
system.currentTick = 1050;
CooldownManager.resetCooldown(spamAttacker, 1050, { force: true });
const hurtZero = {
  damage: 8,
  cancel: false,
  damageSource: { cause: "entityAttack", damagingEntity: spamAttacker },
  hurtEntity: spamTarget,
};
world.beforeEvents.entityHurt.emit(hurtZero);
assert.strictEqual(hurtZero.cancel, false, "Carga 0% NO cancela beforeEvents.entityHurt");
assert.ok(Math.abs(hurtZero.damage - 1.4) < 0.01, "Carga 0% aplica 7 * 0.2 = 1.4: " + hurtZero.damage);

// Forzar carga ~15% (1.875 ticks; probamos con pico 1.2 APS -> 16.67 ticks, 2.5t = 15%, o espada 12.5t con 2 ticks = 16%)
system.currentTick = 1060;
CooldownManager.resetCooldown(spamAttacker, 1060, { force: true });
system.advanceTo(1062); // 2/12.5 = 0.16 (<= 0.25) -> 0.2 + 0.8 * 0.16^2 = 0.22048 -> 7 * 0.22048 = 1.543
const hurtLow = {
  damage: 8,
  cancel: false,
  damageSource: { cause: "entityAttack", damagingEntity: spamAttacker },
  hurtEntity: spamTarget,
};
world.beforeEvents.entityHurt.emit(hurtLow);
assert.strictEqual(hurtLow.cancel, false, "Carga 16% (<25%) NO cancela beforeEvents.entityHurt");
const expectedLow = 7 * computeJavaDamageMultiplier(2 / 12.5);
assert.ok(Math.abs(hurtLow.damage - expectedLow) < 0.02, "Carga 16% escala exacto con 0.2 + 0.8*c^2: " + hurtLow.damage);
world.afterEvents.entityHitEntity.emit({ damagingEntity: spamAttacker, hitEntity: spamTarget });
assert.strictEqual(CooldownManager.peekCharge(spamAttacker, 1062).charge, 0);

// 9d. Caso mob muere en beforeEvents.entityHurt sin emitir entityHitEntity: fallback de 1 tick reinicia sin romper carga del golpe
system.currentTick = 1080;
assert.strictEqual(CooldownManager.peekCharge(spamAttacker, 1080).charge, 1);
const hurtKill = {
  damage: 8,
  cancel: false,
  damageSource: { cause: "entityAttack", damagingEntity: spamAttacker },
  hurtEntity: spamTarget,
};
world.beforeEvents.entityHurt.emit(hurtKill);
assert.strictEqual(hurtKill.cancel, false);
assert.ok(Math.abs(hurtKill.damage - 7) < 0.05, "Golpe letal lee 100% en beforeHurt");
system.advanceTo(1081);
assert.ok(Math.abs(CooldownManager.peekCharge(spamAttacker, 1081).charge - (1 / 12.5)) < 1e-6, "Fallback de 1 tick reinicia cuando no llega entityHitEntity");
// Llamar resetCooldown 1 tick después no debe hacer doble reset por guarda de 1 tick
assert.strictEqual(CooldownManager.resetCooldown(spamAttacker, 1081), false, "Guarda de 1 tick evita doble reset");
console.log("OK 9: Sin cancelación de spam (0%/16%), carrera BDS T->T+1 al 100%, swing aire +2t y fallback 1t");

console.log("\\nALL_JAVA_COMBAT_TESTS_PASSED");
`;

  const entry = path.join(sandbox, "run_tests.mjs");
  fs.writeFileSync(entry, testScript);
  const out = execFileSync(process.execPath, [entry], { encoding: "utf8" });
  console.log(out.trim());
  assert.ok(out.includes("ALL_JAVA_COMBAT_TESTS_PASSED"));
} finally {
  fs.rmSync(sandbox, { recursive: true, force: true });
}
