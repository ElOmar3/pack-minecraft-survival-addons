import {
  world,
  system,
  ItemStack,
  GameMode,
  EntityDamageCause,
  PlayerPermissionLevel,
  CommandPermissionLevel,
  CustomCommandStatus,
  MolangVariableMap,
} from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { ErrorReporter } from "./ErrorReporter.js";

const ADDON_ID = "pyro_combat_addon";
const PREFIX = "§8[§cPirotecnia§8]§r";
const COMMAND_NAMESPACE = "s";
const ADMIN_PERMISSION =
  CommandPermissionLevel.GameDirectors ??
  CommandPermissionLevel.Admin ??
  CommandPermissionLevel.Host ??
  CommandPermissionLevel.Owner ??
  CommandPermissionLevel.Any;

// === LIMITES GLOBALES ANTI-LAG ===
const MAX_ACTIVE_COMBAT_PROJECTILES = 12;
const MAX_ACTIVE_MINES = 16;
const MAX_ACTIVE_BARRELS = 20;
const MAX_ACTIVE_CHAOS_CAKES = 1;
const COMBAT_PARTICLE_BUDGET = 80;
const MINE_BARREL_TTL_MS = 10 * 60 * 1000;
const SPAWN_SAFE_RADIUS = 36;

// === DYNAMIC PROPERTIES DE CONTROL ADMIN ===
const DP_BLOCK_BREAK = "fcx_pc_block_break";
const DP_PLAYER_DAMAGE = "fcx_pc_player_damage";

// === IDENTIFICADORES DE ITEMS Y ENTIDAD ===
const PROP_ENTITY_ID = "fcx:pyro_combat_prop";

const ITEM_CARA_DIABLO = "fcx:cara_diablo";
const ITEM_GARRA_TIGRE = "fcx:garra_tigre";
const ITEM_BOMBA_NAPALM = "fcx:bomba_napalm";
const ITEM_MINA_CEBOLLON = "fcx:mina_cebollon";
const ITEM_BAZUCA_COHETE = "fcx:bazuca_cohete";
const ITEM_TRABUCO_CHISPAS = "fcx:trabuco_chispas";
const ITEM_VELA_BELICA = "fcx:vela_belica";
const ITEM_BUSCAPIES_CAZADOR = "fcx:buscapies_cazador";
const ITEM_BARRIL_POLVORA = "fcx:barril_polvora";
const ITEM_MANOJO_DINAMITA = "fcx:manojo_dinamita";
const ITEM_MORTERO_ARTILLERIA = "fcx:mortero_artilleria";
const ITEM_BATERIA_CAOS = "fcx:bateria_caos_50";

const ALL_PYRO_ITEMS = [
  ITEM_CARA_DIABLO,
  ITEM_GARRA_TIGRE,
  ITEM_BOMBA_NAPALM,
  ITEM_MINA_CEBOLLON,
  ITEM_BAZUCA_COHETE,
  ITEM_TRABUCO_CHISPAS,
  ITEM_VELA_BELICA,
  ITEM_BUSCAPIES_CAZADOR,
  ITEM_BARRIL_POLVORA,
  ITEM_MANOJO_DINAMITA,
  ITEM_MORTERO_ARTILLERIA,
  ITEM_BATERIA_CAOS,
];

const ALL_PYRO_ITEM_SET = new Set(ALL_PYRO_ITEMS);

const COOLDOWNS_MS = {
  [ITEM_CARA_DIABLO]: 2500,
  [ITEM_GARRA_TIGRE]: 3000,
  [ITEM_BOMBA_NAPALM]: 3500,
  [ITEM_MINA_CEBOLLON]: 3000,
  [ITEM_BAZUCA_COHETE]: 3500,
  [ITEM_TRABUCO_CHISPAS]: 2200,
  [ITEM_VELA_BELICA]: 5000,
  [ITEM_BUSCAPIES_CAZADOR]: 3500,
  [ITEM_BARRIL_POLVORA]: 1500,
  [ITEM_MANOJO_DINAMITA]: 3000,
  [ITEM_MORTERO_ARTILLERIA]: 8000,
  [ITEM_BATERIA_CAOS]: 90000,
};

// === ESTADO EN MEMORIA ===
const activeProjectiles = new Map(); // id -> { entityId, startedAt }
const activeMines = new Map(); // entityId -> state
const activeBarrels = new Map(); // entityId -> state
const activeChaosCakes = new Map(); // entityId -> state
const playerCooldowns = new Map(); // `${playerId}:${itemId}` -> expiresAtMs
const actionBarThrottle = new Map(); // playerId -> lastTick
const useLocks = new Set();

let particleBudgetTick = -1;
let particleBudgetUsed = 0;
let nextSeqId = 1;
let suppressAllExplosionDamageTick = -1;
let controlledExplosionCtx = null; // { tick, attackerId }

// === UTILIDADES BASE ===

function isValidEntity(ent) {
  return Boolean(ent && ent.isValid);
}

function isValidPlayer(player) {
  return Boolean(player && player.typeId === "minecraft:player" && player.isValid);
}

function isPyroAdmin(player) {
  if (!isValidPlayer(player)) return false;
  try {
    if (player.playerPermissionLevel === PlayerPermissionLevel.Operator) return true;
  } catch (e) {}
  try {
    if (typeof player.hasTag === "function" && (player.hasTag("op") || player.hasTag("admin"))) {
      return true;
    }
    if (player.isOp === true) return true;
  } catch (e) {}
  return false;
}

function isBlockBreakEnabled() {
  try {
    const v = world.getDynamicProperty(DP_BLOCK_BREAK);
    return v === undefined ? true : Boolean(v);
  } catch (e) {
    return true;
  }
}

function isPlayerDamageEnabled() {
  try {
    const v = world.getDynamicProperty(DP_PLAYER_DAMAGE);
    return v === undefined ? true : Boolean(v);
  } catch (e) {
    return true;
  }
}

function setWorldToggle(key, value) {
  try {
    world.setDynamicProperty(key, Boolean(value));
    return true;
  } catch (e) {
    ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "setWorldToggle", category: "runtime" });
    return false;
  }
}

function canEmitParticle(cost = 1) {
  const tick = system.currentTick;
  if (tick !== particleBudgetTick) {
    particleBudgetTick = tick;
    particleBudgetUsed = 0;
  }
  if (particleBudgetUsed + cost > COMBAT_PARTICLE_BUDGET) return false;
  particleBudgetUsed += cost;
  return true;
}

function spawnCombatParticle(dim, particleId, pos, rgb = null) {
  if (!dim || !pos || !canEmitParticle(1)) return false;
  try {
    if (rgb && typeof MolangVariableMap === "function") {
      const m = new MolangVariableMap();
      m.setFloat("variable.r", rgb[0]);
      m.setFloat("variable.g", rgb[1]);
      m.setFloat("variable.b", rgb[2]);
      dim.spawnParticle(particleId, pos, m);
    } else {
      dim.spawnParticle(particleId, pos);
    }
    return true;
  } catch (e) {
    return false;
  }
}

function playCombatSound(dim, soundId, pos, opts = {}) {
  if (!dim || !pos || !soundId) return;
  try {
    if (typeof dim.playSound === "function") {
      dim.playSound(soundId, pos, {
        volume: opts.volume ?? 1.0,
        pitch: opts.pitch ?? 1.0,
      });
      return;
    }
    const maxDist = opts.maxDistance ?? 72;
    const players = dim.getPlayers({ location: pos, maxDistance: maxDist });
    for (const p of players) {
      if (isValidPlayer(p)) {
        p.playSound(soundId, { location: pos, volume: opts.volume ?? 1.0, pitch: opts.pitch ?? 1.0 });
      }
    }
  } catch (e) {}
}

function showBlockedActionBar(player, message = "§cZona protegida: explosión neutralizada") {
  if (!isValidPlayer(player)) return;
  const nowTick = system.currentTick;
  const last = actionBarThrottle.get(player.id) ?? -999;
  if (nowTick - last < 16) return;
  actionBarThrottle.set(player.id, nowTick);
  try {
    player.onScreenDisplay.setActionBar(message);
  } catch (e) {}
}

function safeOpenForm(player, form, onSelect, onCancel = undefined, retryCount = 0) {
  if (!isValidPlayer(player)) return;
  form.show(player).then((response) => {
    if (!isValidPlayer(player)) return;
    if (response.canceled) {
      if (response.cancelationReason === "UserBusy" && retryCount < 5) {
        system.runTimeout(() => safeOpenForm(player, form, onSelect, onCancel, retryCount + 1), 10);
        return;
      }
      if (onCancel) system.run(() => onCancel(response));
      return;
    }
    system.run(() => {
      if (isValidPlayer(player)) onSelect(response);
    });
  }).catch((err) => {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "safeOpenForm", category: "ui" });
  });
}

// === INTEGRACIÓN CON PROTECTION_ADDON, HOME_SPAWN_ADDON Y NEWBIE_ADDON ===

function matchDimensionId(dim1, dim2) {
  if (!dim1 || !dim2) return false;
  return String(dim1).replace(/^minecraft:/, "") === String(dim2).replace(/^minecraft:/, "");
}

function loadProtectionZones() {
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ !== "function") return { ready: true, zones: [] };
    if (typeof globalThis.__sqlite_is_ready_v3__ === "function" && !globalThis.__sqlite_is_ready_v3__("protection_addon")) {
      return { ready: false, zones: [] };
    }
    const raw = globalThis.__sqlite_get_prop_v2__("protection_addon", "world", "protecciones_db");
    const parsed = typeof globalThis.__sqlite_read_json_v3__ === "function"
      ? globalThis.__sqlite_read_json_v3__(raw, [])
      : (typeof raw === "string" ? JSON.parse(raw) : Array.isArray(raw) ? raw : []);
    return { ready: true, zones: Array.isArray(parsed) ? parsed : [] };
  } catch (e) {
    return { ready: false, zones: [] };
  }
}

function getServerSpawnInfo() {
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ !== "function") {
      return { x: 2.0, y: 69.0, z: 1.0, dimension: "minecraft:overworld" };
    }
    const sx = globalThis.__sqlite_get_prop_v2__("home_spawn_addon", "world", "spawn_x");
    const sy = globalThis.__sqlite_get_prop_v2__("home_spawn_addon", "world", "spawn_y");
    const sz = globalThis.__sqlite_get_prop_v2__("home_spawn_addon", "world", "spawn_z");
    const sdim = globalThis.__sqlite_get_prop_v2__("home_spawn_addon", "world", "spawn_dimension");
    if (sx === undefined || sy === undefined || sz === undefined || sdim === undefined) {
      return { x: 2.0, y: 69.0, z: 1.0, dimension: "minecraft:overworld" };
    }
    return { x: Number(sx), y: Number(sy), z: Number(sz), dimension: String(sdim) };
  } catch (e) {
    return { x: 2.0, y: 69.0, z: 1.0, dimension: "minecraft:overworld" };
  }
}

function isZoneIntersecting(pos, dimId, zone, buffer = 0) {
  if (!zone || zone.disabled === true || !zone.min || !zone.max) return false;
  if (!matchDimensionId(dimId, zone.dimension)) return false;
  const px = Math.floor(pos.x);
  const py = Math.floor(pos.y);
  const pz = Math.floor(pos.z);
  const b = Math.max(0, Math.ceil(buffer));
  const coversFullHeight = zone.zoneType !== "coliseum" && (
    zone.isAdmin === true || zone.isCommunity === true || zone.zoneType === "claim" || !zone.zoneType
  );
  const inXZ = px >= zone.min.x - b && px <= zone.max.x + b && pz >= zone.min.z - b && pz <= zone.max.z + b;
  if (!inXZ) return false;
  if (coversFullHeight) return true;
  return py >= zone.min.y - b && py <= zone.max.y + b;
}

function isAreaBlockedByZoneOrSpawn(dimId, pos, radius = 0) {
  // 1. Spawn principal
  const spawn = getServerSpawnInfo();
  if (matchDimensionId(dimId, spawn.dimension)) {
    const distXZ = Math.hypot(pos.x - spawn.x, pos.z - spawn.z);
    if (distXZ <= SPAWN_SAFE_RADIUS + Math.max(0, radius)) {
      return { blocked: true, reason: "spawn" };
    }
  }

  // 2. Zonas y claims de protection_addon (con buffer del radio de explosión)
  const { ready, zones } = loadProtectionZones();
  if (!ready) return { blocked: true, reason: "bridge_syncing" };

  for (const z of zones) {
    if (!isZoneIntersecting(pos, dimId, z, radius)) continue;
    // Safezones admin, zonas comunitarias y coliseos siempre neutralizan explosiones destructivas
    if (z.isAdmin === true || z.isCommunity === true || z.zoneType === "community" || z.zoneType === "coliseum" || z.zoneType === "safezone") {
      return { blocked: true, reason: "safezone" };
    }
    // Claims privados: bloquean si explosiones o PvP están desactivados
    if (z.flags?.explosions !== true || z.flags?.pvp === false) {
      return { blocked: true, reason: "claim" };
    }
  }

  return { blocked: false, reason: "wilderness" };
}

function hasNewbieImmunity(player) {
  if (!isValidPlayer(player)) return false;
  try {
    if (player.hasTag("newbie_pvp_immune")) return true;
    if (typeof globalThis.__sqlite_get_prop_v2__ === "function") {
      const until = Number(globalThis.__sqlite_get_prop_v2__("newbie_addon", player, "pvp_immune_until") || 0);
      if (until > Date.now()) return true;
    }
  } catch (e) {}
  return false;
}

function isPlayerProtectedFromPvp(victim, attacker) {
  if (!isValidPlayer(victim)) return true;
  try {
    const gm = victim.getGameMode();
    if (gm === GameMode.Creative || gm === GameMode.Spectator) return true;
  } catch (e) {
    return true;
  }
  if (!isPlayerDamageEnabled()) return true;
  if (hasNewbieImmunity(victim)) return true;
  if (attacker && isValidPlayer(attacker) && attacker.id !== victim.id && hasNewbieImmunity(attacker)) {
    return true;
  }
  const victimZone = isAreaBlockedByZoneOrSpawn(victim.dimension.id, victim.location, 0);
  if (victimZone.blocked) return true;
  return false;
}

function isTamedPet(entity) {
  if (!isValidEntity(entity)) return false;
  try {
    const tame = entity.getComponent("minecraft:tameable");
    return Boolean(tame?.isTamed === true);
  } catch (e) {
    return false;
  }
}

function applySafeKnockback(entity, origin, horiz, vert) {
  if (!isValidEntity(entity)) return;
  try {
    const dx = entity.location.x - origin.x;
    const dz = entity.location.z - origin.z;
    const len = Math.max(0.05, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;
    if (typeof entity.applyKnockback === "function") {
      try {
        entity.applyKnockback({ x: nx * horiz, z: nz * horiz }, vert);
      } catch (e) {
        entity.applyKnockback(nx, nz, horiz, vert);
      }
    }
  } catch (e) {}
}

// === PROTECCIÓN CONTRA DAÑO DE EXPLOSIONES COSMÉTICAS / CONTROLADAS ===
try {
  const dmgBefore = world.beforeEvents.entityDamage || world.beforeEvents.entityHurt;
  if (dmgBefore) {
    dmgBefore.subscribe((event) => {
      try {
        if (event.damageSource?.cause !== EntityDamageCause.entityExplosion) return;
        const tick = system.currentTick;
        const victim = event.hurtEntity || event.entity;
        if (!victim) return;

        if (suppressAllExplosionDamageTick === tick) {
          event.cancel = true;
          return;
        }
        if (controlledExplosionCtx && controlledExplosionCtx.tick === tick) {
          if (victim.typeId === "minecraft:player") {
            event.cancel = true; // aplicamos daño determinístico controlado
            return;
          }
          if (isTamedPet(victim)) {
            const check = isAreaBlockedByZoneOrSpawn(victim.dimension.id, victim.location, 1);
            if (check.blocked) {
              event.cancel = true;
              return;
            }
          }
        }
      } catch (e) {}
    });
  }
} catch (e) {
  ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "subscribeEntityDamage", category: "startup" });
}

// === MOTOR CENTRAL DE EXPLOSIÓN DESTRUCTIVA SEGURA ===

const SOFT_BREAK_SUFFIXES = ["_leaves", "_wool", "_planks", "_log", "_wood", "_glass", "_stained_glass", "_glass_pane"];
const SOFT_BREAK_EXACT = new Set([
  "minecraft:glass", "minecraft:tinted_glass", "minecraft:glass_pane",
  "minecraft:dirt", "minecraft:grass_block", "minecraft:coarse_dirt", "minecraft:sand",
  "minecraft:red_sand", "minecraft:gravel", "minecraft:snow", "minecraft:snow_layer",
  "minecraft:tallgrass", "minecraft:short_grass", "minecraft:fern", "minecraft:torch",
]);

function isSoftBreakableBlock(typeId) {
  const id = String(typeId || "").toLowerCase();
  if (SOFT_BREAK_EXACT.has(id)) return true;
  return SOFT_BREAK_SUFFIXES.some((s) => id.endsWith(s));
}

function igniteNapalmBlocks(dim, pos, maxFires = 8, radius = 3.5) {
  if (!dim || !pos || !isBlockBreakEnabled()) return;
  let placed = 0;
  for (let attempt = 0; attempt < 28 && placed < maxFires; attempt++) {
    const ang = Math.random() * Math.PI * 2;
    const r = Math.random() * radius;
    const bx = Math.floor(pos.x + Math.cos(ang) * r);
    const bz = Math.floor(pos.z + Math.sin(ang) * r);
    const baseY = Math.floor(pos.y);
    for (let dy = 1; dy >= -2; dy--) {
      const by = baseY + dy;
      const checkPos = { x: bx, y: by, z: bz };
      if (isAreaBlockedByZoneOrSpawn(dim.id, checkPos, 0).blocked) break;
      try {
        const blk = dim.getBlock(checkPos);
        const below = dim.getBlock({ x: bx, y: by - 1, z: bz });
        if (blk && blk.isAir && below && !below.isAir && !below.isLiquid) {
          blk.setType("minecraft:fire");
          placed++;
          break;
        }
      } catch (e) {}
    }
  }
}

function safeDestructiveExplosion(dim, pos, opts = {}) {
  if (!dim || !pos) return { protected: true, destroyed: false };

  const radius = Math.max(0.5, Number(opts.radius ?? 3.0));
  const damage = Math.max(0, Number(opts.damage ?? 12));
  const causesFire = Boolean(opts.causesFire);
  const fireDuration = Number(opts.fireDuration ?? (causesFire ? 4 : 0));
  const knockback = Number(opts.knockback ?? 1.15);
  const knockbackY = Number(opts.knockbackY ?? 0.48);
  const attacker = isValidPlayer(opts.attacker) ? opts.attacker : undefined;
  const sourceEnt = isValidEntity(opts.source) ? opts.source : attacker;
  const soundId = opts.sound || "fcx.pc.combat_nuke";
  const soundPitch = Number(opts.soundPitch ?? (0.94 + Math.random() * 0.12));

  // Partículas visuales y audio
  const flashCount = opts.flashCount ?? 1;
  for (let i = 0; i < flashCount; i++) {
    spawnCombatParticle(dim, "fcx:pc_blast_flash", {
      x: pos.x + (i === 0 ? 0 : (Math.random() - 0.5) * 0.8),
      y: pos.y + 0.35,
      z: pos.z + (i === 0 ? 0 : (Math.random() - 0.5) * 0.8),
    }, [1.0, 0.58, 0.16]);
  }
  const sparkCount = opts.sparkCount ?? 2;
  for (let i = 0; i < sparkCount; i++) {
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.35, z: pos.z }, [1.0, 0.72, 0.22]);
  }
  const smokeCount = opts.smokeCount ?? 1;
  for (let i = 0; i < smokeCount; i++) {
    spawnCombatParticle(dim, "fcx:pc_thick_smoke", { x: pos.x, y: pos.y + 0.45, z: pos.z }, [0.16, 0.16, 0.18]);
  }
  if (opts.fireRainCount) {
    for (let i = 0; i < opts.fireRainCount; i++) {
      spawnCombatParticle(dim, "fcx:pc_fire_rain", {
        x: pos.x + (Math.random() - 0.5) * 1.4,
        y: pos.y + 0.9,
        z: pos.z + (Math.random() - 0.5) * 1.4,
      }, [1.0, 0.36, 0.08]);
    }
  }
  playCombatSound(dim, soundId, pos, { volume: opts.soundVolume ?? 1.0, pitch: soundPitch, maxDistance: 90 });

  // Verificar Spawn / Claims protegidos
  const zoneCheck = isAreaBlockedByZoneOrSpawn(dim.id, pos, radius);
  if (zoneCheck.blocked) {
    // Explosión solo cosmética: breaksBlocks: false, causesFire: false, 0 daño
    suppressAllExplosionDamageTick = system.currentTick;
    try {
      dim.createExplosion(pos, Math.min(1.5, radius * 0.5), {
        breaksBlocks: false,
        causesFire: false,
        allowUnderwater: false,
      });
    } catch (e) {}
    if (attacker) showBlockedActionBar(attacker, "§cZona protegida: explosión neutralizada");
    return { protected: true, destroyed: false, reason: zoneCheck.reason };
  }

  const allowBlockBreak = isBlockBreakEnabled();
  const allowPlayerDamage = isPlayerDamageEnabled();

  if (allowBlockBreak) {
    controlledExplosionCtx = { tick: system.currentTick, attackerId: attacker?.id || null };
    try {
      dim.createExplosion(pos, radius, {
        breaksBlocks: true,
        causesFire,
        allowUnderwater: false,
        source: sourceEnt,
      });
    } catch (e) {
      ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "createExplosion", category: "runtime" });
    }
    if (opts.igniteBlocksCount > 0) {
      igniteNapalmBlocks(dim, pos, opts.igniteBlocksCount, opts.igniteRadius ?? 3.5);
    }
  } else {
    // Toggle admin Destrucción de Bloques = OFF: explosión sin romper bloques, daño controlado aparte
    suppressAllExplosionDamageTick = system.currentTick;
    try {
      dim.createExplosion(pos, Math.min(1.5, radius * 0.5), {
        breaksBlocks: false,
        causesFire: false,
        allowUnderwater: false,
      });
    } catch (e) {}
  }

  // Aplicar daño real determinístico, knockback y efectos dentro del radio
  const dmgRadius = Math.max(radius * 1.35, Number(opts.damageRadius ?? (radius + 1.2)));
  try {
    const targets = dim.getEntities({
      location: pos,
      maxDistance: dmgRadius,
      excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
    });
    for (const target of targets) {
      if (!isValidEntity(target)) continue;
      if (isTamedPet(target)) continue;
      const dist = Math.hypot(
        target.location.x - pos.x,
        target.location.y - pos.y,
        target.location.z - pos.z
      );
      if (dist > dmgRadius) continue;

      const falloff = Math.max(0.25, 1.0 - dist / (dmgRadius + 0.5));
      const finalDmg = Math.max(1, Math.round(damage * falloff));

      if (target.typeId === "minecraft:player") {
        if (!allowPlayerDamage || isPlayerProtectedFromPvp(target, attacker)) continue;
        try {
          if (finalDmg > 0) {
            target.applyDamage(finalDmg, {
              cause: EntityDamageCause.entityExplosion,
              damagingEntity: attacker,
            });
          }
          applySafeKnockback(target, pos, knockback * falloff, knockbackY * (0.65 + 0.35 * falloff));
          if (fireDuration > 0) target.setOnFire(fireDuration, true);
          if (opts.blindnessTicks > 0) {
            target.addEffect("blindness", opts.blindnessTicks, { amplifier: 0, showParticles: true });
          }
        } catch (e) {}
      } else {
        // Mobs / criaturas no domesticadas
        try {
          if ((!allowBlockBreak || opts.forceMobDamage) && finalDmg > 0) {
            target.applyDamage(finalDmg, {
              cause: EntityDamageCause.entityExplosion,
              damagingEntity: attacker,
            });
          }
          applySafeKnockback(target, pos, knockback * falloff, knockbackY * 0.8);
          if (fireDuration > 0) target.setOnFire(fireDuration, true);
          if (opts.blindnessTicks > 0) {
            target.addEffect("blindness", opts.blindnessTicks, { amplifier: 0, showParticles: true });
          }
        } catch (e) {}
      }
    }
  } catch (e) {
    ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "explosionTargets", category: "runtime" });
  }

  return { protected: false, destroyed: allowBlockBreak };
}

// === INVENTARIO ATÓMICO CON ROLLBACK Y COOLDOWN ===

function checkCooldown(player, itemId) {
  const cdMs = COOLDOWNS_MS[itemId] ?? 1500;
  const key = `${player.id}:${itemId}`;
  const now = Date.now();
  const until = playerCooldowns.get(key) || 0;
  if (now < until) {
    const rem = ((until - now) / 1000).toFixed(1);
    try {
      player.onScreenDisplay.setActionBar(`§eRecarga en §f${rem}s`);
    } catch (e) {}
    return false;
  }
  playerCooldowns.set(key, now + cdMs);
  return true;
}

function clearCooldown(player, itemId) {
  playerCooldowns.delete(`${player.id}:${itemId}`);
}

function consumeOneFromSelectedSlot(player, expectedTypeId) {
  if (!isValidPlayer(player)) return null;
  if (player.getGameMode() === GameMode.Creative) {
    return { creative: true, rollback: () => {} };
  }
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return null;
  const slot = player.selectedSlotIndex;
  const held = inv.getItem(slot);
  if (!held || held.typeId !== expectedTypeId || held.amount < 1) return null;

  const original = held.clone();
  try {
    if (held.amount > 1) {
      held.amount -= 1;
      inv.setItem(slot, held);
    } else {
      inv.setItem(slot, undefined);
    }
  } catch (e) {
    return null;
  }

  return {
    creative: false,
    rollback: () => {
      try {
        if (!isValidPlayer(player)) return;
        const curInv = player.getComponent("minecraft:inventory")?.container;
        if (!curInv) return;
        const cur = curInv.getItem(slot);
        if (!cur) {
          const restored = original.clone();
          restored.amount = 1;
          curInv.setItem(slot, restored);
        } else if (cur.typeId === expectedTypeId && cur.amount < cur.maxAmount) {
          cur.amount += 1;
          curInv.setItem(slot, cur);
        } else {
          const extra = new ItemStack(expectedTypeId, 1);
          const leftover = curInv.addItem(extra);
          if (leftover) player.dimension.spawnItem(leftover, player.location);
        }
      } catch (e) {}
    },
  };
}

function countItemInInventory(inv, typeId) {
  let total = 0;
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it && it.typeId === typeId) total += it.amount;
  }
  return total;
}

function consumeInventoryReagents(player, requirements) {
  // requirements: array of { typeId, amount }
  if (player.getGameMode() === GameMode.Creative) return { ok: true, rollback: () => {} };
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return { ok: false };
  for (const req of requirements) {
    if (countItemInInventory(inv, req.typeId) < req.amount) return { ok: false };
  }
  const taken = [];
  try {
    for (const req of requirements) {
      let rem = req.amount;
      for (let i = 0; i < inv.size && rem > 0; i++) {
        const it = inv.getItem(i);
        if (!it || it.typeId !== req.typeId) continue;
        const take = Math.min(rem, it.amount);
        taken.push({ slot: i, typeId: req.typeId, amount: take });
        if (it.amount > take) {
          it.amount -= take;
          inv.setItem(i, it);
        } else {
          inv.setItem(i, undefined);
        }
        rem -= take;
      }
    }
  } catch (e) {
    return { ok: false };
  }
  return {
    ok: true,
    rollback: () => {
      try {
        const curInv = player.getComponent("minecraft:inventory")?.container;
        if (!curInv) return;
        for (const t of taken) {
          const left = curInv.addItem(new ItemStack(t.typeId, t.amount));
          if (left) player.dimension.spawnItem(left, player.location);
        }
      } catch (e) {}
    },
  };
}

// === HELPERS DE SPAWN DE ENTIDAD 3D ===

function spawnPropEntity(dim, pos, variantIdx, modeEvent = "fcx:mode_thrown", stateEvent = "fcx:state_idle", yawDeg = null) {
  const ent = dim.spawnEntity(PROP_ENTITY_ID, pos);
  if (!isValidEntity(ent)) return null;
  try {
    ent.triggerEvent(`fcx:set_var_${variantIdx}`);
    if (modeEvent) ent.triggerEvent(modeEvent);
    if (stateEvent) ent.triggerEvent(stateEvent);
    if (yawDeg !== null && Number.isFinite(yawDeg)) {
      ent.setRotation({ x: 0, y: yawDeg });
    }
  } catch (e) {}
  return ent;
}

function getLaunchOriginAndDir(player, distAhead = 0.75) {
  const head = player.getHeadLocation();
  const dir = player.getViewDirection();
  return {
    dir,
    origin: {
      x: head.x + dir.x * distAhead,
      y: Math.max(-62, head.y - 0.12 + dir.y * distAhead),
      z: head.z + dir.z * distAhead,
    },
  };
}

function getPlacementPosInFront(player, dist = 1.65) {
  const dir = player.getViewDirection();
  const horizLen = Math.max(0.01, Math.hypot(dir.x, dir.z));
  const nx = dir.x / horizLen;
  const nz = dir.z / horizLen;
  const pLoc = player.location;
  const tx = pLoc.x + nx * dist;
  const tz = pLoc.z + nz * dist;
  let py = Math.floor(pLoc.y);
  const dim = player.dimension;
  try {
    const rayHit = dim.getBlockFromRay(player.getHeadLocation(), dir, { maxDistance: 5.5, includePassableBlocks: false });
    if (rayHit?.block) {
      const b = rayHit.block;
      const fx = rayHit.face === "East" ? 1 : rayHit.face === "West" ? -1 : 0;
      const fy = rayHit.face === "Up" ? 1 : rayHit.face === "Down" ? -1 : 0;
      const fz = rayHit.face === "South" ? 1 : rayHit.face === "North" ? -1 : 0;
      return {
        x: b.x + 0.5 + fx * 0.55,
        y: b.y + (fy > 0 ? 1.0 : 0.05),
        z: b.z + 0.5 + fz * 0.55,
        yaw: player.getRotation().y,
      };
    }
    for (let dy = 1; dy >= -2; dy--) {
      const check = dim.getBlock({ x: Math.floor(tx), y: py + dy, z: Math.floor(tz) });
      const above = dim.getBlock({ x: Math.floor(tx), y: py + dy + 1, z: Math.floor(tz) });
      if (check && !check.isAir && above && above.isAir) {
        return { x: tx, y: py + dy + 1.0, z: tz, yaw: player.getRotation().y };
      }
    }
  } catch (e) {}
  return { x: tx, y: pLoc.y + 0.05, z: tz, yaw: player.getRotation().y };
}

function isSolidAt(dim, pos) {
  try {
    const blk = dim.getBlock({ x: Math.floor(pos.x), y: Math.floor(pos.y), z: Math.floor(pos.z) });
    return Boolean(blk && !blk.isAir && !blk.isLiquid);
  } catch (e) {
    return false;
  }
}

// =========================================================================
// LAS 12 MECÁNICAS DESTRUCTIVAS Y DE COMBATE
// =========================================================================

// 1. Cara de Diablo / Hulk (variant 0) — arrojadizo con rebote, mecha 2.2s, radio 3.5, daño 14, ceguera 2.5s
function launchCaraDiablo(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.75);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 0, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });

  try {
    ent.applyImpulse({ x: dir.x * 0.92, y: Math.max(-0.15, dir.y * 0.85 + 0.25), z: dir.z * 0.92 });
  } catch (e) {}
  playCombatSound(dim, "fcx.pc.barrel_fuse", origin, { volume: 0.85, pitch: 1.15 });

  let ticks = 0;
  let bounced = false;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.58, z: pos.z }, [0.35, 1.0, 0.35]);

    if (!bounced && ticks >= 6 && ent.isOnGround) {
      bounced = true;
      try {
        const vel = ent.getVelocity();
        ent.applyImpulse({ x: vel.x * 0.45, y: 0.26, z: vel.z * 0.45 });
      } catch (e) {}
    }

    if (ticks >= 44) { // 2.2s
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 3.5,
        damage: 14,
        causesFire: false,
        knockback: 1.45,
        knockbackY: 0.62,
        attacker: player,
        sound: "fcx.pc.combat_nuke",
        smokeCount: 3,
        sparkCount: 2,
        flashCount: 1,
        blindnessTicks: 50, // 2.5s
      });
    }
  }, 2);
  return true;
}

// 2. Garra de Tigre · Racimo (variant 1) — explota al impacto (r=2.0, dmg=8) + 4 sub-petardos en cruz (r=1.8, dmg=7 c/u)
function spawnClusterSubBomb(dim, origin, vx, vy, vz, attacker) {
  let subEnt = null;
  let subPid = null;
  if (activeProjectiles.size < MAX_ACTIVE_COMBAT_PROJECTILES) {
    subEnt = spawnPropEntity(dim, { x: origin.x, y: origin.y + 0.25, z: origin.z }, 1, "fcx:mode_thrown", "fcx:state_lit");
    if (subEnt) {
      subPid = `proj_${nextSeqId++}`;
      activeProjectiles.set(subPid, { entityId: subEnt.id, startedAt: Date.now() });
      try {
        subEnt.applyImpulse({ x: vx, y: vy, z: vz });
      } catch (e) {}
    }
  }

  // Fallback cinemático si el cap global de entidades proyectil se alcanzó
  let vPos = { x: origin.x, y: origin.y + 0.25, z: origin.z };
  let vVel = { x: vx * 0.85, y: vy * 0.85, z: vz * 0.85 };
  let ticks = 0;
  let bounced = false;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (subEnt && !isValidEntity(subEnt)) {
      system.clearRun(iv);
      if (subPid) activeProjectiles.delete(subPid);
      return;
    }
    let pos = vPos;
    if (subEnt) {
      pos = subEnt.location;
      if (!bounced && ticks >= 6 && subEnt.isOnGround) {
        bounced = true;
        try {
          const vel = subEnt.getVelocity();
          subEnt.applyImpulse({ x: vel.x * 0.35, y: 0.22, z: vel.z * 0.35 });
        } catch (e) {}
      }
    } else {
      vVel.y -= 0.08;
      const next = { x: vPos.x + vVel.x, y: vPos.y + vVel.y, z: vPos.z + vVel.z };
      if (isSolidAt(dim, next)) {
        vVel.y = Math.abs(vVel.y) * 0.45;
        vVel.x *= 0.55;
        vVel.z *= 0.55;
      } else {
        vPos = next;
      }
      pos = vPos;
    }

    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.25, z: pos.z }, [1.0, 0.52, 0.12]);

    if (ticks >= 22) { // 1.1s
      system.clearRun(iv);
      if (subPid) activeProjectiles.delete(subPid);
      if (subEnt) {
        try { subEnt.remove(); } catch (e) {}
      }
      safeDestructiveExplosion(dim, pos, {
        radius: 1.8,
        damage: 7,
        causesFire: false,
        knockback: 0.95,
        knockbackY: 0.42,
        attacker,
        sound: "fcx.pc.shrapnel_blast",
        soundPitch: 1.05 + Math.random() * 0.25,
        sparkCount: 2,
        flashCount: 1,
        smokeCount: 1,
      });
    }
  }, 2);
}

function launchGarraTigre(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.75);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 1, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  try {
    ent.applyImpulse({ x: dir.x * 0.96, y: Math.max(-0.15, dir.y * 0.88 + 0.24), z: dir.z * 0.96 });
  } catch (e) {}
  playCombatSound(dim, "random.bow", origin, { volume: 0.85, pitch: 1.1 });

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.45, z: pos.z }, [1.0, 0.55, 0.10]);

    let hitEntity = false;
    if (ticks >= 4) {
      try {
        const near = dim.getEntities({
          location: pos,
          maxDistance: 1.1,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        hitEntity = near.some((e) => e.id !== player.id);
      } catch (e) {}
    }

    if ((ticks >= 6 && ent.isOnGround) || hitEntity || ticks >= 60) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}

      safeDestructiveExplosion(dim, pos, {
        radius: 2.0,
        damage: 8,
        causesFire: false,
        knockback: 1.0,
        knockbackY: 0.45,
        attacker: player,
        sound: "fcx.pc.cluster_crack",
        flashCount: 1,
        sparkCount: 2,
      });

      // 4 sub-petardos en cruz diagonal
      const dirs = [[0.36, 0.34, 0.36], [0.36, 0.34, -0.36], [-0.36, 0.34, 0.36], [-0.36, 0.34, -0.36]];
      for (const [vx, vy, vz] of dirs) {
        spawnClusterSubBomb(dim, pos, vx, vy, vz, player);
      }
    }
  }, 2);
  return true;
}

// 3. Bomba Incendiaria / Napalm (variant 3) — impacto (r=2.2, causesFire=true), rain, 8 fuegos en suelo, quema 6s en r=4.0
function launchBombaNapalm(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.75);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 3, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  try {
    ent.applyImpulse({ x: dir.x * 0.90, y: Math.max(-0.15, dir.y * 0.85 + 0.26), z: dir.z * 0.90 });
  } catch (e) {}
  playCombatSound(dim, "fire.ignite", origin, { volume: 0.9, pitch: 0.95 });

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_fire_rain", { x: pos.x, y: pos.y + 0.55, z: pos.z }, [1.0, 0.42, 0.08]);

    let hitEntity = false;
    if (ticks >= 4) {
      try {
        const near = dim.getEntities({
          location: pos,
          maxDistance: 1.15,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        hitEntity = near.some((e) => e.id !== player.id);
      } catch (e) {}
    }

    if ((ticks >= 6 && ent.isOnGround) || hitEntity || ticks >= 65) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 2.2,
        damage: 8,
        damageRadius: 4.0,
        causesFire: true,
        fireDuration: 6,
        igniteBlocksCount: 8,
        igniteRadius: 3.5,
        knockback: 0.95,
        knockbackY: 0.40,
        attacker: player,
        sound: "fcx.pc.napalm_ignite",
        flashCount: 1,
        fireRainCount: 4,
        smokeCount: 2,
      });
    }
  }, 2);
  return true;
}

// 4. Cebollón Mina de Proximidad (variant 2) — se planta, arma en 3.0s, detecta < 2.3m, alarma 0.5s, r=3.2 dmg=16
function placeMinaCebollon(player) {
  if (activeMines.size >= MAX_ACTIVE_MINES) {
    player.onScreenDisplay.setActionBar(`§eLímite de minas activas alcanzado (${MAX_ACTIVE_MINES}).`);
    return false;
  }
  const place = getPlacementPosInFront(player, 1.5);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 2, "fcx:mode_static", "fcx:state_idle", place.yaw);
  if (!ent) return false;

  const now = Date.now();
  activeMines.set(ent.id, {
    entityId: ent.id,
    dimId: dim.id,
    ownerId: player.id,
    ownerName: player.name,
    plantedAt: now,
    armedAt: now + 3000,
    triggered: false,
    triggerAt: 0,
    announcedArmed: false,
  });

  playCombatSound(dim, "random.click", place, { volume: 0.9, pitch: 0.8 });
  player.onScreenDisplay.setActionBar("§eMina colocada: §7armando en §f3.0s§7...");
  return true;
}

// 5. Bazuca Calibre 70 (variant 4 proyectil recto) — consume munición, 34 bloques, r=3.0 dmg=14
function fireBazucaCohete(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  // Munición en survival: 2 pólvoras + 1 papel o 1 firework_rocket
  let ammoTx = { ok: true, rollback: () => {} };
  if (player.getGameMode() !== GameMode.Creative) {
    ammoTx = consumeInventoryReagents(player, [
      { typeId: "minecraft:gunpowder", amount: 2 },
      { typeId: "minecraft:paper", amount: 1 },
    ]);
    if (!ammoTx.ok) {
      ammoTx = consumeInventoryReagents(player, [{ typeId: "minecraft:firework_rocket", amount: 1 }]);
    }
    if (!ammoTx.ok) {
      player.onScreenDisplay.setActionBar("§cMunición: necesitas §e2 Pólvoras + 1 Papel §co §e1 Cohete§c.");
      return false;
    }
  }

  const { origin, dir } = getLaunchOriginAndDir(player, 1.0);
  const dim = player.dimension;
  const rot = player.getRotation();
  const ent = spawnPropEntity(dim, origin, 4, "fcx:mode_projectile", "fcx:state_fire", rot.y);
  if (!ent) {
    ammoTx.rollback();
    return false;
  }

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  playCombatSound(dim, "fcx.pc.rocket_whoosh", origin, { volume: 1.0, pitch: 1.0 });

  let pos = { ...origin };
  const speedPerTick = 1.65;
  let traveled = 0;

  const iv = system.runInterval(() => {
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const nextPos = {
      x: pos.x + dir.x * speedPerTick,
      y: pos.y + dir.y * speedPerTick,
      z: pos.z + dir.z * speedPerTick,
    };
    traveled += speedPerTick;

    let hit = isSolidAt(dim, nextPos) || traveled >= 34;
    if (!hit) {
      try {
        const near = dim.getEntities({
          location: nextPos,
          maxDistance: 1.35,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        if (near.some((e) => e.id !== player.id)) hit = true;
      } catch (e) {}
    }

    if (hit) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, nextPos, {
        radius: 3.0,
        damage: 14,
        causesFire: false,
        knockback: 1.35,
        knockbackY: 0.55,
        attacker: player,
        sound: "fcx.pc.combat_nuke",
        flashCount: 2,
        sparkCount: 2,
        smokeCount: 2,
      });
      return;
    }

    pos = nextPos;
    try {
      ent.teleport(pos, { rotation: { x: rot.x, y: rot.y } });
    } catch (e) {}
    spawnCombatParticle(dim, "fcx:pc_thick_smoke", pos, [0.35, 0.35, 0.38]);
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", pos, [1.0, 0.65, 0.15]);
  }, 1);
  return true;
}

// 6. Trabuco de Metralla — consume 1 pólvora, abanico de 5 proyectiles ardientes a 12 bloques, 4 daño + fuego 3s + rompe bloques blandos
function fireTrabucoChispas(player) {
  const ammoTx = consumeInventoryReagents(player, [{ typeId: "minecraft:gunpowder", amount: 1 }]);
  if (!ammoTx.ok) {
    player.onScreenDisplay.setActionBar("§cNecesitas §e1 Pólvora §cpara disparar el Trabuco.");
    return false;
  }

  const { origin, dir } = getLaunchOriginAndDir(player, 0.9);
  const dim = player.dimension;
  playCombatSound(dim, "fcx.pc.shrapnel_blast", origin, { volume: 1.0, pitch: 0.95 });
  spawnCombatParticle(dim, "fcx:pc_blast_flash", origin, [1.0, 0.72, 0.25]);

  const baseYaw = Math.atan2(dir.z, dir.x);
  const horizMag = Math.max(0.01, Math.hypot(dir.x, dir.z));
  const offsets = [-0.22, -0.11, 0.0, 0.11, 0.22];
  const allowBlocks = isBlockBreakEnabled();
  const allowPvp = isPlayerDamageEnabled();

  for (const off of offsets) {
    const yaw = baseYaw + off;
    const pDir = {
      x: Math.cos(yaw) * horizMag,
      y: dir.y + (Math.random() - 0.5) * 0.08,
      z: Math.sin(yaw) * horizMag,
    };
    const len = Math.max(0.01, Math.hypot(pDir.x, pDir.y, pDir.z));
    const ux = pDir.x / len;
    const uy = pDir.y / len;
    const uz = pDir.z / len;

    const hitEntities = new Set();
    for (let step = 1; step <= 12; step++) {
      const pPos = { x: origin.x + ux * step, y: origin.y + uy * step, z: origin.z + uz * step };
      if (step % 2 === 1) {
        spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", pPos, [1.0, 0.68, 0.18]);
      }

      // Entidades impactadas
      try {
        const near = dim.getEntities({
          location: pPos,
          maxDistance: 1.15,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        let stopped = false;
        for (const t of near) {
          if (!isValidEntity(t) || t.id === player.id || hitEntities.has(t.id) || isTamedPet(t)) continue;
          hitEntities.add(t.id);
          if (t.typeId === "minecraft:player") {
            if (!allowPvp || isPlayerProtectedFromPvp(t, player)) {
              showBlockedActionBar(player, "§cZona protegida: explosión neutralizada");
              stopped = true;
              break;
            }
          }
          try {
            t.applyDamage(4, { cause: EntityDamageCause.entityExplosion, damagingEntity: player });
            t.setOnFire(3, true);
            applySafeKnockback(t, origin, 0.72, 0.25);
          } catch (e) {}
          stopped = true;
          break;
        }
        if (stopped) break;
      } catch (e) {}

      // Bloque blando o sólido
      try {
        const blk = dim.getBlock({ x: Math.floor(pPos.x), y: Math.floor(pPos.y), z: Math.floor(pPos.z) });
        if (blk && !blk.isAir && !blk.isLiquid) {
          if (allowBlocks && isSoftBreakableBlock(blk.typeId)) {
            const zc = isAreaBlockedByZoneOrSpawn(dim.id, pPos, 0);
            if (!zc.blocked) {
              blk.setType("minecraft:air");
              spawnCombatParticle(dim, "fcx:pc_thick_smoke", pPos, [0.45, 0.45, 0.45]);
            } else {
              showBlockedActionBar(player, "§cZona protegida: explosión neutralizada");
              break;
            }
          } else {
            break;
          }
        }
      } catch (e) {}
    }
  }
  return true;
}

// 7. Vela Romana Bélica · 6 Tiros — 6 bolas explosivas cada 7 ticks (r=1.6, causesFire=true, dmg=6)
function launchVelaBelica(player) {
  let shotIndex = 0;
  const iv = system.runInterval(() => {
    if (!isValidPlayer(player)) {
      system.clearRun(iv);
      return;
    }
    shotIndex++;
    const { origin, dir } = getLaunchOriginAndDir(player, 0.9);
    const dim = player.dimension;
    playCombatSound(dim, "fcx.pc.shrapnel_blast", origin, { volume: 0.9, pitch: 0.92 + shotIndex * 0.08 });
    spawnCombatParticle(dim, "fcx:pc_blast_flash", origin, [1.0, 0.45, 0.12]);

    let bPos = { ...origin };
    let dist = 0;
    const speed = 1.45;
    const ballIv = system.runInterval(() => {
      dist += speed;
      const next = { x: bPos.x + dir.x * speed, y: bPos.y + dir.y * speed - 0.015 * dist, z: bPos.z + dir.z * speed };
      let hit = isSolidAt(dim, next) || dist >= 26;
      if (!hit) {
        try {
          const near = dim.getEntities({
            location: next,
            maxDistance: 1.15,
            excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
          });
          if (near.some((e) => e.id !== player.id)) hit = true;
        } catch (e) {}
      }
      if (hit) {
        system.clearRun(ballIv);
        safeDestructiveExplosion(dim, next, {
          radius: 1.6,
          damage: 6,
          causesFire: true,
          fireDuration: 3,
          knockback: 0.75,
          knockbackY: 0.32,
          attacker: player,
          sound: "fcx.pc.shrapnel_blast",
          soundPitch: 1.2 + shotIndex * 0.05,
          flashCount: 1,
          sparkCount: 1,
        });
        return;
      }
      bPos = next;
      spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", bPos, [1.0, 0.35, 0.10]);
      spawnCombatParticle(dim, "fcx:pc_fire_rain", bPos, [1.0, 0.65, 0.15]);
    }, 1);

    if (shotIndex >= 6) {
      system.clearRun(iv);
    }
  }, 7);
  return true;
}

// 8. Buscapiés Perseguidor (variant 4) — 5.5s persiguiendo en zig-zag en radio 14m, explota < 1.6m (r=2.4, dmg=12)
function launchBuscapiesCazador(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const place = getPlacementPosInFront(player, 1.3);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y + 0.15, z: place.z }, 4, "fcx:mode_thrown", "fcx:state_lit", place.yaw);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  playCombatSound(dim, "fcx.pc.homing_screech", place, { volume: 0.95, pitch: 1.05 });

  let ticks = 0;
  let lastDir = player.getViewDirection();
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.25, z: pos.z }, [1.0, 0.18, 0.14]);

    if (ticks % 18 === 0) {
      playCombatSound(dim, "fcx.pc.homing_screech", pos, { volume: 0.85, pitch: 0.95 + Math.random() * 0.25 });
    }

    // Buscar objetivo más cercano en radio 14
    let bestTarget = null;
    let bestDist = 14.5;
    try {
      const candidates = dim.getEntities({
        location: pos,
        maxDistance: 14,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
      });
      for (const c of candidates) {
        if (!isValidEntity(c) || c.id === player.id || isTamedPet(c)) continue;
        if (c.typeId === "minecraft:player") {
          try {
            const gm = c.getGameMode();
            if (gm === GameMode.Creative || gm === GameMode.Spectator) continue;
          } catch (e) { continue; }
        }
        const d = Math.hypot(c.location.x - pos.x, c.location.y - pos.y, c.location.z - pos.z);
        if (d < bestDist) {
          bestDist = d;
          bestTarget = c;
        }
      }
    } catch (e) {}

    if (bestTarget && bestDist < 1.6) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 2.4,
        damage: 12,
        causesFire: false,
        knockback: 1.15,
        knockbackY: 0.45,
        attacker: player,
        sound: "fcx.pc.cluster_crack",
        flashCount: 1,
        sparkCount: 2,
        smokeCount: 1,
      });
      return;
    }

    // Movimiento zig-zag por el suelo persiguiendo al objetivo (o avanzando zig-zag)
    let tx = lastDir.x;
    let tz = lastDir.z;
    if (bestTarget) {
      tx = bestTarget.location.x - pos.x;
      tz = bestTarget.location.z - pos.z;
    }
    const tLen = Math.max(0.05, Math.hypot(tx, tz));
    const fx = tx / tLen;
    const fz = tz / tLen;
    const zig = Math.sin(ticks * 0.65) * 0.48;
    const mx = fx - fz * zig;
    const mz = fz + fx * zig;
    const mLen = Math.max(0.05, Math.hypot(mx, mz));
    const speed = 0.42;
    const yawDeg = (-Math.atan2(mx, mz) * 180) / Math.PI;
    try {
      ent.setRotation({ x: 0, y: yawDeg });
      ent.applyImpulse({
        x: (mx / mLen) * speed,
        y: ent.isOnGround ? 0.08 : -0.05,
        z: (mz / mLen) * speed,
      });
    } catch (e) {}

    if (ticks >= 110) { // 5.5s
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 2.4,
        damage: 12,
        causesFire: false,
        knockback: 1.15,
        knockbackY: 0.45,
        attacker: player,
        sound: "fcx.pc.cluster_crack",
        flashCount: 1,
        sparkCount: 2,
        smokeCount: 1,
      });
    }
  }, 2);
  return true;
}

// 9. Barril Clandestino de Pólvora 3D (variant 5) — trigger por golpe, proyectil, fuego o agachado+clic; mecha 2.5s, r=4.5, dmg=18, cadena 6.5m
function placeBarrilPolvora(player) {
  if (activeBarrels.size >= MAX_ACTIVE_BARRELS) {
    player.onScreenDisplay.setActionBar(`§eLímite de barriles activos alcanzado (${MAX_ACTIVE_BARRELS}).`);
    return false;
  }
  const place = getPlacementPosInFront(player, 1.7);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 5, "fcx:mode_static", "fcx:state_idle", place.yaw);
  if (!ent) return false;

  activeBarrels.set(ent.id, {
    entityId: ent.id,
    dimId: dim.id,
    ownerId: player.id,
    plantedAt: Date.now(),
    ignited: false,
  });
  playCombatSound(dim, "dig.wood", place, { volume: 0.9, pitch: 0.85 });
  return true;
}

function igniteBarrel(barrelId, attacker = null, delayTicks = 0) {
  const st = activeBarrels.get(barrelId);
  if (!st || st.ignited) return false;
  st.ignited = true;

  const startFuse = () => {
    let ent = null;
    try { ent = world.getEntity(barrelId); } catch (e) {}
    if (!isValidEntity(ent)) {
      activeBarrels.delete(barrelId);
      return;
    }
    const dim = ent.dimension;
    try { ent.triggerEvent("fcx:state_lit"); } catch (e) {}
    playCombatSound(dim, "fcx.pc.barrel_fuse", ent.location, { volume: 1.0, pitch: 1.0 });

    let ticks = 0;
    const iv = system.runInterval(() => {
      ticks += 2;
      if (!isValidEntity(ent)) {
        system.clearRun(iv);
        activeBarrels.delete(barrelId);
        return;
      }
      const pos = ent.location;
      spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 1.15, z: pos.z }, [1.0, 0.72, 0.18]);
      try {
        const rem = Math.max(0.1, (50 - ticks) / 20).toFixed(1);
        ent.nameTag = `§c§l💣 ${rem}s`;
      } catch (e) {}

      if (ticks >= 50) { // 2.5s
        system.clearRun(iv);
        activeBarrels.delete(barrelId);
        try { ent.remove(); } catch (e) {}

        safeDestructiveExplosion(dim, pos, {
          radius: 4.5,
          damage: 18,
          causesFire: true,
          fireDuration: 4,
          knockback: 1.65,
          knockbackY: 0.72,
          attacker: isValidPlayer(attacker) ? attacker : undefined,
          sound: "fcx.pc.combat_nuke",
          flashCount: 2,
          sparkCount: 3,
          smokeCount: 3,
        });

        // Reacción en cadena en radio 6.5m con retraso escalonado de 0.4s (8 ticks)
        const chainTargets = [];
        for (const [otherId, otherSt] of activeBarrels.entries()) {
          if (otherSt.ignited || otherSt.dimId !== dim.id) continue;
          try {
            const otherEnt = world.getEntity(otherId);
            if (!isValidEntity(otherEnt)) continue;
            const d = Math.hypot(
              otherEnt.location.x - pos.x,
              otherEnt.location.y - pos.y,
              otherEnt.location.z - pos.z
            );
            if (d <= 6.5) chainTargets.push({ id: otherId, dist: d });
          } catch (e) {}
        }
        chainTargets.sort((a, b) => a.dist - b.dist);
        chainTargets.forEach((ct, idx) => {
          igniteBarrel(ct.id, attacker, (idx + 1) * 8);
        });
      }
    }, 2);
  };

  if (delayTicks > 0) {
    system.runTimeout(startFuse, delayTicks);
  } else {
    startFuse();
  }
  return true;
}

// 10. Manojo de Dinamita Pirotécnica 3D (variant 6) — arrojadizo o plantado agachado, mecha 3.0s, r=4.2, dmg=16
function launchManojoDinamita(player) {
  const sneaking = Boolean(player.isSneaking);
  if (!sneaking && activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const dim = player.dimension;
  const startPos = sneaking ? getPlacementPosInFront(player, 1.4) : getLaunchOriginAndDir(player, 0.75).origin;
  const ent = spawnPropEntity(
    dim,
    { x: startPos.x, y: startPos.y, z: startPos.z },
    6,
    sneaking ? "fcx:mode_static" : "fcx:mode_thrown",
    "fcx:state_lit",
    player.getRotation().y
  );
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });

  if (!sneaking) {
    const dir = player.getViewDirection();
    try {
      ent.applyImpulse({ x: dir.x * 0.76, y: Math.max(-0.15, dir.y * 0.72 + 0.20), z: dir.z * 0.76 });
    } catch (e) {}
  }
  playCombatSound(dim, "fcx.pc.barrel_fuse", startPos, { volume: 0.95, pitch: 0.95 });

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.85, z: pos.z }, [1.0, 0.55, 0.15]);

    if (ticks >= 60) { // 3.0s
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 4.2,
        damage: 16,
        causesFire: false,
        knockback: 1.55,
        knockbackY: 0.66,
        attacker: player,
        sound: "fcx.pc.combat_nuke",
        flashCount: 2,
        sparkCount: 2,
        smokeCount: 3,
      });
    }
  }, 2);
  return true;
}

// 11. Mortero de Artillería 3D (variant 7) — se planta mirando hacia vista, mecha 2.0s, dispara 5 obuses parabólicos entre 10 y 18m (r=2.8, causesFire=true, dmg=12)
function spawnArtilleryShell(dim, startPos, targetPos, attacker, radius = 2.8, damage = 12, causesFire = true, fireRain = false) {
  const totalTicks = 28;
  const dx = (targetPos.x - startPos.x) / totalTicks;
  const dz = (targetPos.z - startPos.z) / totalTicks;
  const dyBase = (targetPos.y - startPos.y) / totalTicks;
  const arcPeak = 7.5;

  let step = 0;
  const iv = system.runInterval(() => {
    step++;
    const t = step / totalTicks;
    const cur = {
      x: startPos.x + dx * step,
      y: startPos.y + dyBase * step + Math.sin(t * Math.PI) * arcPeak,
      z: startPos.z + dz * step,
    };
    spawnCombatParticle(dim, fireRain ? "fcx:pc_fire_rain" : "fcx:pc_thick_smoke", cur, fireRain ? [1.0, 0.35, 0.08] : [0.25, 0.25, 0.28]);
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", cur, [1.0, 0.72, 0.20]);

    if (step >= 6 && (isSolidAt(dim, cur) || step >= totalTicks)) {
      system.clearRun(iv);
      safeDestructiveExplosion(dim, cur, {
        radius,
        damage,
        causesFire,
        fireDuration: causesFire ? 4 : 0,
        knockback: 1.15,
        knockbackY: 0.48,
        attacker,
        sound: radius >= 5 ? "fcx.pc.combat_nuke" : "fcx.pc.shrapnel_blast",
        flashCount: radius >= 5 ? 2 : 1,
        sparkCount: 2,
        smokeCount: radius >= 5 ? 3 : 1,
        fireRainCount: fireRain ? 3 : 0,
      });
    }
  }, 1);
}

function launchMorteroArtilleria(player) {
  const place = getPlacementPosInFront(player, 1.6);
  const dim = player.dimension;
  const yawDeg = player.getRotation().y;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 7, "fcx:mode_static", "fcx:state_lit", yawDeg);
  if (!ent) return false;

  const dir = player.getViewDirection();
  const baseYawRad = Math.atan2(dir.z, dir.x);
  playCombatSound(dim, "fcx.pc.barrel_fuse", place, { volume: 0.95, pitch: 0.9 });

  let ticks = 0;
  let fired = 0;
  const fanAngles = [-0.30, -0.15, 0.0, 0.15, 0.30];

  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      return;
    }
    const base = ent.location;
    if (ticks < 40) {
      spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: base.x, y: base.y + 0.95, z: base.z }, [1.0, 0.7, 0.2]);
      return;
    }
    if (ticks === 40) {
      try { ent.triggerEvent("fcx:state_fire"); } catch (e) {}
    }

    if ((ticks - 40) % 8 === 0 && fired < 5) {
      const ang = baseYawRad + fanAngles[fired];
      const dist = 10 + Math.random() * 8; // 10..18 bloques adelante
      const targetPos = {
        x: base.x + Math.cos(ang) * dist,
        y: base.y,
        z: base.z + Math.sin(ang) * dist,
      };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(targetPos.x), z: Math.floor(targetPos.z) });
        if (top) targetPos.y = top.y + 1.0;
      } catch (e) {}
      playCombatSound(dim, "fcx.pc.rocket_whoosh", base, { volume: 1.0, pitch: 0.9 + fired * 0.05 });
      spawnCombatParticle(dim, "fcx:pc_blast_flash", { x: base.x, y: base.y + 1.0, z: base.z }, [1.0, 0.65, 0.2]);
      spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.0, z: base.z }, targetPos, player, 2.8, 12, true, false);
      fired++;
    }

    if (fired >= 5 && ticks >= 84) {
      system.clearRun(iv);
      try { ent.remove(); } catch (e) {}
    }
  }, 2);
  return true;
}

// 12. Batería del Caos · 50 Bombas 3D (variant 8) — MAX 1 activa, chat radio 64, mecha 3.5s con nameTag, 30s (50 bombas en anillo 6..22m, r=2.2, dmg=9) + 1 Mega-Bomba Termobárica a 10m (r=5.5, dmg=20)
function launchBateriaCaos(player) {
  if (activeChaosCakes.size >= MAX_ACTIVE_CHAOS_CAKES) {
    player.onScreenDisplay.setActionBar("§4Ya hay una Batería del Caos activa en el servidor.");
    return false;
  }
  const place = getPlacementPosInFront(player, 1.9);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 8, "fcx:mode_static", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  activeChaosCakes.set(ent.id, { entityId: ent.id, startedAt: Date.now() });

  // Anuncio en radio 64 bloques
  try {
    const nearby = dim.getPlayers({ location: place, maxDistance: 64 });
    for (const p of nearby) {
      if (isValidPlayer(p)) p.sendMessage("§4§l⚠ ¡BATERÍA DEL CAOS ENCENDIDA! §c¡A cubierto!");
    }
  } catch (e) {}

  playCombatSound(dim, "fcx.pc.barrel_fuse", place, { volume: 1.0, pitch: 0.8 });

  const forward = player.getViewDirection();
  const fLen = Math.max(0.01, Math.hypot(forward.x, forward.z));
  const fx = forward.x / fLen;
  const fz = forward.z / fLen;

  let ticks = 0;
  let bombsFired = 0;
  let megaFired = false;

  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeChaosCakes.delete(ent.id);
      return;
    }
    const base = ent.location;

    // Fase 1: Mecha 3.5s (70 ticks) con nameTag cuenta regresiva
    if (ticks < 70) {
      const rem = ((70 - ticks) / 20).toFixed(1);
      try { ent.nameTag = `§4§l☠ CAOS EN ${rem}s ☠`; } catch (e) {}
      spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: base.x, y: base.y + 1.05, z: base.z }, [1.0, 0.28, 0.12]);
      return;
    }

    if (ticks === 70) {
      try { ent.triggerEvent("fcx:state_fire"); } catch (e) {}
    }

    // Fase 2: 30s = 600 ticks -> 50 bombas (1 cada 12 ticks)
    if (bombsFired < 50 && (ticks - 70) % 12 === 0) {
      bombsFired++;
      try { ent.nameTag = `§4§l☠ CAOS [${bombsFired}/50]`; } catch (e) {}

      const ang = Math.random() * Math.PI * 2;
      const dist = 6 + Math.random() * 16; // anillo 6..22 bloques
      const targetPos = {
        x: base.x + Math.cos(ang) * dist,
        y: base.y,
        z: base.z + Math.sin(ang) * dist,
      };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(targetPos.x), z: Math.floor(targetPos.z) });
        if (top) targetPos.y = top.y + 1.0;
      } catch (e) {}

      if (bombsFired % 2 === 1) {
        playCombatSound(dim, "fcx.pc.rocket_whoosh", base, { volume: 0.9, pitch: 0.95 + Math.random() * 0.25 });
      }
      spawnCombatParticle(dim, "fcx:pc_blast_flash", { x: base.x, y: base.y + 1.0, z: base.z }, [1.0, 0.45, 0.10]);
      spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.05, z: base.z }, targetPos, player, 2.2, 9, false, true);
    }

    // Fase 3: Remate con 1 Mega-Bomba Termobárica a 10 bloques
    if (bombsFired >= 50 && !megaFired && ticks >= 674) {
      megaFired = true;
      try { ent.nameTag = "§4§l☢ MEGA-BOMBA TERMOBÁRICA ☢"; } catch (e) {}
      const megaTarget = {
        x: base.x + fx * 10,
        y: base.y,
        z: base.z + fz * 10,
      };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(megaTarget.x), z: Math.floor(megaTarget.z) });
        if (top) megaTarget.y = top.y + 1.0;
      } catch (e) {}
      playCombatSound(dim, "fcx.pc.rocket_whoosh", base, { volume: 1.0, pitch: 0.72 });
      spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.1, z: base.z }, megaTarget, player, 5.5, 20, true, true);
    }

    if (megaFired && ticks >= 690) {
      system.clearRun(iv);
      activeChaosCakes.delete(ent.id);
      try { ent.remove(); } catch (e) {}
    }
  }, 2);
  return true;
}

// === DISPATCHER DE USO DE LOS 12 ÍTEMS ===

const CONSUMABLE_THROW_ITEMS = new Set([
  ITEM_CARA_DIABLO,
  ITEM_GARRA_TIGRE,
  ITEM_BOMBA_NAPALM,
  ITEM_MINA_CEBOLLON,
  ITEM_VELA_BELICA,
  ITEM_BUSCAPIES_CAZADOR,
  ITEM_BARRIL_POLVORA,
  ITEM_MANOJO_DINAMITA,
  ITEM_MORTERO_ARTILLERIA,
  ITEM_BATERIA_CAOS,
]);

function handlePyroItemUse(player, item) {
  const id = item.typeId;
  if (!ALL_PYRO_ITEM_SET.has(id)) return;
  if (useLocks.has(player.id)) return;
  useLocks.add(player.id);

  try {
    if (!checkCooldown(player, id)) return;

    let consumeTx = null;
    if (CONSUMABLE_THROW_ITEMS.has(id)) {
      consumeTx = consumeOneFromSelectedSlot(player, id);
      if (!consumeTx) {
        clearCooldown(player, id);
        return;
      }
    }

    let ok = false;
    if (id === ITEM_CARA_DIABLO) ok = launchCaraDiablo(player);
    else if (id === ITEM_GARRA_TIGRE) ok = launchGarraTigre(player);
    else if (id === ITEM_BOMBA_NAPALM) ok = launchBombaNapalm(player);
    else if (id === ITEM_MINA_CEBOLLON) ok = placeMinaCebollon(player);
    else if (id === ITEM_BAZUCA_COHETE) ok = fireBazucaCohete(player);
    else if (id === ITEM_TRABUCO_CHISPAS) ok = fireTrabucoChispas(player);
    else if (id === ITEM_VELA_BELICA) ok = launchVelaBelica(player);
    else if (id === ITEM_BUSCAPIES_CAZADOR) ok = launchBuscapiesCazador(player);
    else if (id === ITEM_BARRIL_POLVORA) ok = placeBarrilPolvora(player);
    else if (id === ITEM_MANOJO_DINAMITA) ok = launchManojoDinamita(player);
    else if (id === ITEM_MORTERO_ARTILLERIA) ok = launchMorteroArtilleria(player);
    else if (id === ITEM_BATERIA_CAOS) ok = launchBateriaCaos(player);

    if (!ok) {
      if (consumeTx) consumeTx.rollback();
      clearCooldown(player, id);
    }
  } catch (e) {
    ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "handlePyroItemUse", category: "runtime" });
  } finally {
    system.runTimeout(() => useLocks.delete(player.id), 4);
  }
}

world.afterEvents.itemUse.subscribe((event) => {
  try {
    const player = event?.source;
    const item = event?.itemStack;
    if (!isValidPlayer(player) || !item) return;
    if (!ALL_PYRO_ITEM_SET.has(item.typeId)) return;
    handlePyroItemUse(player, item);
  } catch (e) {
    ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "itemUse", category: "runtime" });
  }
});

// === TRIGGERS DE BARRILES (GOLPE, PROYECTIL, INTERACT, FUEGO) Y MINAS ===

world.afterEvents.entityHitEntity.subscribe((event) => {
  try {
    const target = event?.hitEntity;
    if (!isValidEntity(target) || target.typeId !== PROP_ENTITY_ID) return;
    if (activeBarrels.has(target.id)) {
      igniteBarrel(target.id, event.damagingEntity);
    }
  } catch (e) {}
});

world.afterEvents.projectileHitEntity.subscribe((event) => {
  try {
    const hitInfo = event?.getEntityHit?.();
    const target = hitInfo?.entity;
    if (!isValidEntity(target) || target.typeId !== PROP_ENTITY_ID) return;
    if (activeBarrels.has(target.id)) {
      igniteBarrel(target.id, event.source);
    }
  } catch (e) {}
});

world.afterEvents.playerInteractWithEntity.subscribe((event) => {
  try {
    const player = event?.player;
    const target = event?.target;
    if (!isValidPlayer(player) || !isValidEntity(target) || target.typeId !== PROP_ENTITY_ID) return;
    if (!activeBarrels.has(target.id)) return;
    const inv = player.getComponent("minecraft:inventory")?.container;
    const held = inv?.getItem(player.selectedSlotIndex);
    const hasLighter = held && (held.typeId === "minecraft:flint_and_steel" || held.typeId === "minecraft:fire_charge");
    if (player.isSneaking || hasLighter) {
      igniteBarrel(target.id, player);
    } else {
      player.onScreenDisplay.setActionBar("§eAgáchate + clic o golpéalo para encender la mecha");
    }
  } catch (e) {}
});

// Monitor periódico de Minas de Proximidad (cada 4 ticks), Barriles cerca de fuego (cada 12 ticks) y limpieza por chunk/TTL
let monitorTickCount = 0;
system.runInterval(() => {
  monitorTickCount++;
  const now = Date.now();

  // 1. Minas de proximidad
  for (const [mineId, st] of activeMines.entries()) {
    let ent = null;
    try { ent = world.getEntity(mineId); } catch (e) {}
    if (!isValidEntity(ent)) {
      activeMines.delete(mineId);
      continue;
    }
    if (now - st.plantedAt >= MINE_BARREL_TTL_MS) {
      try { ent.remove(); } catch (e) {}
      activeMines.delete(mineId);
      continue;
    }
    if (now < st.armedAt) continue;

    if (!st.announcedArmed) {
      st.announcedArmed = true;
      try {
        const owner = world.getAllPlayers().find((p) => p.id === st.ownerId);
        if (isValidPlayer(owner)) owner.onScreenDisplay.setActionBar("§aCebollón Mina armada y lista.");
      } catch (e) {}
    }

    const dim = ent.dimension;
    const pos = ent.location;
    if (st.triggered) {
      if (now >= st.triggerAt) {
        activeMines.delete(mineId);
        try { ent.remove(); } catch (e) {}
        let owner = null;
        try { owner = world.getAllPlayers().find((p) => p.id === st.ownerId); } catch (e) {}
        safeDestructiveExplosion(dim, pos, {
          radius: 3.2,
          damage: 16,
          causesFire: false,
          knockback: 1.4,
          knockbackY: 0.6,
          attacker: owner,
          sound: "fcx.pc.combat_nuke",
          flashCount: 1,
          sparkCount: 2,
          smokeCount: 2,
        });
      }
      continue;
    }

    try {
      const near = dim.getEntities({
        location: pos,
        maxDistance: 2.3,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
      });
      const prey = near.find((e) => {
        if (!isValidEntity(e) || isTamedPet(e)) return false;
        if (e.typeId === "minecraft:player") {
          if (e.id === st.ownerId) return false;
          try {
            const gm = e.getGameMode();
            if (gm === GameMode.Creative || gm === GameMode.Spectator) return false;
          } catch (err) { return false; }
          return true;
        }
        return true;
      });
      if (prey) {
        st.triggered = true;
        st.triggerAt = now + 500; // 0.5s alarma
        try { ent.triggerEvent("fcx:state_alarm"); } catch (e) {}
        playCombatSound(dim, "fcx.pc.mine_beep", pos, { volume: 1.0, pitch: 1.0 });
      }
    } catch (e) {}
  }

  // 2. Barriles: TTL y detección de fuego/lava cercana (cada 3 ciclos = 12 ticks)
  if (monitorTickCount % 3 === 0) {
    for (const [barrelId, st] of activeBarrels.entries()) {
      let ent = null;
      try { ent = world.getEntity(barrelId); } catch (e) {}
      if (!isValidEntity(ent)) {
        activeBarrels.delete(barrelId);
        continue;
      }
      if (!st.ignited && now - st.plantedAt >= MINE_BARREL_TTL_MS) {
        try { ent.remove(); } catch (e) {}
        activeBarrels.delete(barrelId);
        continue;
      }
      if (st.ignited) continue;
      const dim = ent.dimension;
      const bLoc = ent.location;
      const bx = Math.floor(bLoc.x);
      const by = Math.floor(bLoc.y);
      const bz = Math.floor(bLoc.z);
      const checkOffsets = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];
      for (const [ox, oy, oz] of checkOffsets) {
        try {
          const blk = dim.getBlock({ x: bx + ox, y: by + oy, z: bz + oz });
          const tid = blk?.typeId;
          if (tid === "minecraft:fire" || tid === "minecraft:soul_fire" || tid === "minecraft:lava" || tid === "minecraft:flowing_lava") {
            igniteBarrel(barrelId, null, 0);
            break;
          }
        } catch (e) {}
      }
    }
  }

  // 3. Limpieza de proyectiles y chaos cakes expirados si el chunk se descargó
  if (monitorTickCount % 15 === 0) {
    for (const [pid, st] of activeProjectiles.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 45000) {
          if (isValidEntity(e)) e.remove();
          activeProjectiles.delete(pid);
        }
      } catch (e) {
        activeProjectiles.delete(pid);
      }
    }
    for (const [cid, st] of activeChaosCakes.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 90000) {
          if (isValidEntity(e)) e.remove();
          activeChaosCakes.delete(cid);
        }
      } catch (e) {
        activeChaosCakes.delete(cid);
      }
    }
  }
}, 4);

// Limpieza de cooldowns al salir
world.afterEvents.playerLeave.subscribe((event) => {
  const pid = event?.playerId;
  if (!pid) return;
  useLocks.delete(pid);
  actionBarThrottle.delete(pid);
  for (const key of Array.from(playerCooldowns.keys())) {
    if (key.startsWith(`${pid}:`)) playerCooldowns.delete(key);
  }
});

// === PANEL DE CONTROL ADMIN (/s:caos) ===

function giveCompleteKit(player) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  let dropped = false;
  for (const id of ALL_PYRO_ITEMS) {
    const qty = (id === ITEM_BAZUCA_COHETE || id === ITEM_TRABUCO_CHISPAS || id === ITEM_BATERIA_CAOS) ? 1 : 4;
    const leftover = inv.addItem(new ItemStack(id, qty));
    if (leftover) {
      player.dimension.spawnItem(leftover, player.location);
      dropped = true;
    }
  }
  // Munición de prueba para Bazuca y Trabuco
  const gunLeft = inv.addItem(new ItemStack("minecraft:gunpowder", 32));
  if (gunLeft) player.dimension.spawnItem(gunLeft, player.location);
  const papLeft = inv.addItem(new ItemStack("minecraft:paper", 16));
  if (papLeft) player.dimension.spawnItem(papLeft, player.location);

  player.sendMessage(`${PREFIX} §a¡Kit Completo de Pirotecnia Clandestina (12 Ítems + pólvora/papel) entregado!${dropped ? " §e(Excedente al suelo)" : ""}`);
}

function disarmNearbyMinesAndBarrels(player, radius = 32) {
  const dim = player.dimension;
  const pos = player.location;
  let removed = 0;
  try {
    const props = dim.getEntities({ type: PROP_ENTITY_ID, location: pos, maxDistance: radius });
    for (const ent of props) {
      if (!isValidEntity(ent)) continue;
      activeMines.delete(ent.id);
      activeBarrels.delete(ent.id);
      activeChaosCakes.delete(ent.id);
      try {
        ent.remove();
        removed++;
      } catch (e) {}
    }
  } catch (e) {}
  player.sendMessage(`${PREFIX} §aDesarmadas y limpiadas §f${removed} §acargas/minas/barriles en radio ${radius}m.`);
}

function openCaosAdminMenu(player) {
  if (!isPyroAdmin(player)) {
    player.sendMessage(`${PREFIX} §cSolo los administradores pueden abrir /${COMMAND_NAMESPACE}:caos.`);
    return;
  }
  const blockBreak = isBlockBreakEnabled();
  const playerDmg = isPlayerDamageEnabled();

  const form = new ActionFormData()
    .title("§4§l☠ Panel Pirotecnia Clandestina")
    .body(
      `§7Control en vivo del sistema explosivo:\n` +
      `§f• Destrucción de Bloques: ${blockBreak ? "§aON" : "§cOFF"}\n` +
      `§f• Daño a Jugadores: ${playerDmg ? "§aON" : "§cOFF"}\n` +
      `§8Minas: ${activeMines.size}/${MAX_ACTIVE_MINES} | Barriles: ${activeBarrels.size}/${MAX_ACTIVE_BARRELS} | Proyectiles: ${activeProjectiles.size}/${MAX_ACTIVE_COMBAT_PROJECTILES}`
    )
    .button(`Destrucción de Bloques: ${blockBreak ? "§aON" : "§cOFF"}`)
    .button(`Daño a Jugadores: ${playerDmg ? "§aON" : "§cOFF"}`)
    .button("§6Kit Completo Pirotecnia Clandestina (12 Ítems)")
    .button("§cDesarmar Minas y Barriles Cercanos (radio 32)");

  safeOpenForm(player, form, (res) => {
    if (res.selection === 0) {
      const next = !isBlockBreakEnabled();
      setWorldToggle(DP_BLOCK_BREAK, next);
      player.sendMessage(`${PREFIX} §fDestrucción de Bloques: ${next ? "§aACTIVADA" : "§cDESACTIVADA"}§f.`);
      openCaosAdminMenu(player);
    } else if (res.selection === 1) {
      const next = !isPlayerDamageEnabled();
      setWorldToggle(DP_PLAYER_DAMAGE, next);
      player.sendMessage(`${PREFIX} §fDaño a Jugadores: ${next ? "§aACTIVADO" : "§cDESACTIVADO"}§f.`);
      openCaosAdminMenu(player);
    } else if (res.selection === 2) {
      giveCompleteKit(player);
    } else if (res.selection === 3) {
      disarmNearbyMinesAndBarrels(player, 32);
    }
  });
}

try {
  if (system.beforeEvents?.startup) {
    system.beforeEvents.startup.subscribe((event) => {
      const registry = event?.customCommandRegistry;
      const register = typeof registry?.registerCommand === "function"
        ? registry.registerCommand.bind(registry)
        : typeof registry?.register === "function"
          ? registry.register.bind(registry)
          : undefined;
      if (!register) return;
      try {
        register(
          {
            name: `${COMMAND_NAMESPACE}:caos`,
            description: "Abre el Panel Admin de Pirotecnia Clandestina",
            permissionLevel: ADMIN_PERMISSION,
          },
          (origin) => {
            const sender = origin?.sourceEntity;
            if (!isValidPlayer(sender)) {
              return { status: CustomCommandStatus.Failure, message: "Este comando solo puede usarse por jugadores." };
            }
            if (!isPyroAdmin(sender)) {
              return { status: CustomCommandStatus.Failure, message: "No tienes permisos de administrador." };
            }
            system.run(() => openCaosAdminMenu(sender));
            return { status: CustomCommandStatus.Success, message: "Abriendo panel de Pirotecnia Clandestina." };
          }
        );
      } catch (e) {
        ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "registerCaosCommand", category: "startup" });
      }
    });
  }
} catch (e) {
  ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "startupSubscribe", category: "startup" });
}
