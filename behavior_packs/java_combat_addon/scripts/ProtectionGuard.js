// ProtectionGuard.js — Integración fail-closed con protection_addon, home_spawn_addon, clans_addon, newbie_addon y entidades protegidas

export const SPAWN_SAFE_RADIUS = 36;

export const PROTECTED_ENTITY_TYPES = new Set([
  "fcx:survival_prop",
  "fcx:pyro_combat_prop",
  "fcx:santa_npc",
  "fcx:pirotecnia_stall",
  "fcx:christmas_gift",
  "fcx:firework_prop",
  "fcx:firework_cake",
  "fcx:firework_feria_prop",
  "fcx:pinata_estrella",
  "minecraft:armor_stand",
  "minecraft:item",
  "minecraft:xp_orb",
  "minecraft:arrow",
  "minecraft:spectral_arrow",
  "minecraft:thrown_trident",
  "minecraft:snowball",
  "minecraft:egg",
  "minecraft:ender_pearl",
  "minecraft:painting",
  "minecraft:item_frame",
  "minecraft:glow_item_frame",
  "minecraft:boat",
  "minecraft:chest_boat",
  "minecraft:minecart",
  "minecraft:chest_minecart",
  "minecraft:hopper_minecart",
  "minecraft:tnt_minecart",
  "minecraft:command_block_minecart",
  "minecraft:area_effect_cloud",
  "minecraft:lightning_bolt",
  "minecraft:fireworks_rocket",
]);

export const VILLAGER_ENTITY_TYPES = new Set([
  "minecraft:villager",
  "minecraft:villager_v2",
  "minecraft:wandering_trader",
]);

function readJsonSafe(raw, fallback) {
  if (raw === undefined || raw === null) return fallback;
  if (typeof globalThis.__sqlite_read_json_v3__ === "function") {
    return globalThis.__sqlite_read_json_v3__(raw, fallback);
  }
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function matchDimensionId(dim1, dim2) {
  if (!dim1 || !dim2) return false;
  return String(dim1).replace(/^minecraft:/, "") === String(dim2).replace(/^minecraft:/, "");
}

export function loadProtectionZones() {
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ !== "function") {
      return { ready: true, zones: [] };
    }
    if (typeof globalThis.__sqlite_is_hydrated_v3__ === "function") {
      if (!globalThis.__sqlite_is_hydrated_v3__("protection_addon")) {
        // Si protection_addon no está instalado en el mundo, no hay registro en __sqlite_local_addons_v3__
        const localAddons = globalThis.__sqlite_local_addons_v3__;
        if (localAddons && typeof localAddons.has === "function" && localAddons.has("protection_addon")) {
          return { ready: false, zones: [] };
        }
      }
    }
    const raw = globalThis.__sqlite_get_prop_v2__("protection_addon", "world", "protecciones_db");
    const parsed = readJsonSafe(raw, []);
    return { ready: true, zones: Array.isArray(parsed) ? parsed : [] };
  } catch {
    return { ready: false, zones: [] };
  }
}

export function getServerSpawnInfo() {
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
  } catch {
    return { x: 2.0, y: 69.0, z: 1.0, dimension: "minecraft:overworld" };
  }
}

export function isPointInZone(pos, dimId, zone) {
  if (!pos || !dimId || !zone || zone.disabled === true || !zone.min || !zone.max) return false;
  if (!matchDimensionId(dimId, zone.dimension)) return false;
  const px = Math.floor(Number(pos.x));
  const py = Math.floor(Number(pos.y));
  const pz = Math.floor(Number(pos.z));
  const coversFullHeight = zone.zoneType !== "coliseum" && (
    zone.isAdmin === true || zone.isCommunity === true || zone.zoneType === "claim" || !zone.zoneType
  );
  const inXZ = px >= Number(zone.min.x) && px <= Number(zone.max.x) &&
    pz >= Number(zone.min.z) && pz <= Number(zone.max.z);
  if (!inXZ) return false;
  if (coversFullHeight) return true;
  return py >= Number(zone.min.y) && py <= Number(zone.max.y);
}

export function isSpawnPoint(pos, dimId) {
  if (!pos || !dimId) return false;
  const spawn = getServerSpawnInfo();
  if (!matchDimensionId(dimId, spawn.dimension)) return false;
  return Math.hypot(Number(pos.x) - spawn.x, Number(pos.z) - spawn.z) <= SPAWN_SAFE_RADIUS;
}

export function inspectProtectionAt(pos, dimId) {
  if (!pos || !dimId) return { blocked: true, reason: "invalid" };
  if (isSpawnPoint(pos, dimId)) {
    return { blocked: true, isSafezone: true, isColiseum: false, pvpAllowed: false, reason: "spawn" };
  }
  const { ready, zones } = loadProtectionZones();
  if (!ready) {
    return { blocked: true, isSafezone: true, isColiseum: false, pvpAllowed: false, reason: "bridge_syncing" };
  }

  let inColiseum = false;
  let inAdminSafezone = false;
  let inCommunity = false;
  let claimPvpDisabled = false;
  let inAnyClaim = false;

  for (const z of zones) {
    if (!isPointInZone(pos, dimId, z)) continue;
    if (z.zoneType === "coliseum") {
      inColiseum = true;
    } else if (z.isCommunity === true || z.zoneType === "community") {
      inCommunity = true;
    } else if (z.isAdmin === true || z.zoneType === "safezone") {
      inAdminSafezone = true;
    } else {
      inAnyClaim = true;
      if (z.flags?.pvp === false) claimPvpDisabled = true;
    }
  }

  // En protection_addon, los coliseos tienen prioridad sobre zonas admin circundantes
  if (inColiseum) {
    return { blocked: false, isSafezone: false, isColiseum: true, pvpAllowed: true, inAnyClaim, reason: "coliseum" };
  }
  if (inAdminSafezone || inCommunity) {
    return {
      blocked: true,
      isSafezone: true,
      isColiseum: false,
      pvpAllowed: false,
      inAnyClaim,
      reason: inCommunity ? "community" : "safezone",
    };
  }
  if (claimPvpDisabled) {
    return { blocked: false, isSafezone: false, isColiseum: false, pvpAllowed: false, inAnyClaim: true, reason: "claim_no_pvp" };
  }
  return { blocked: false, isSafezone: false, isColiseum: false, pvpAllowed: true, inAnyClaim, reason: "allowed" };
}

export function hasNewbieImmunity(player, now = Date.now()) {
  if (!player || player.typeId !== "minecraft:player") return false;
  try {
    if (typeof player.hasTag === "function" && player.hasTag("newbie_pvp_immune")) return true;
  } catch {}
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ === "function") {
      const until = Number(globalThis.__sqlite_get_prop_v2__("newbie_addon", player, "pvp_immune_until") || 0);
      if (until > now) return true;
    }
  } catch {}
  return false;
}

export function getPlayerClanKey(player) {
  if (!player || player.typeId !== "minecraft:player") return "";
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ === "function") {
      const k = globalThis.__sqlite_get_prop_v2__("clans_addon", player, "clan_key");
      if (typeof k === "string" && k.trim()) return k.trim().toLowerCase();
    }
  } catch {}
  try {
    if (typeof player.getTags === "function") {
      for (const tag of player.getTags()) {
        if (String(tag).startsWith("clan:")) {
          return String(tag).slice(5).trim().toLowerCase();
        }
      }
    }
  } catch {}
  return "";
}

export function areSameClan(playerA, playerB) {
  if (!playerA || !playerB) return false;
  if (playerA.typeId !== "minecraft:player" || playerB.typeId !== "minecraft:player") return false;
  if (playerA.id && playerB.id && playerA.id === playerB.id) return true;
  const clanA = getPlayerClanKey(playerA);
  if (!clanA) return false;
  const clanB = getPlayerClanKey(playerB);
  return Boolean(clanB && clanA === clanB);
}

export function isTamedPet(entity) {
  if (!entity) return false;
  try {
    if (typeof entity.hasTag === "function" && entity.hasTag("fcx_pet")) return true;
  } catch {}
  try {
    const tame = entity.getComponent?.("minecraft:tameable") || entity.getComponent?.("tameable");
    if (tame?.isTamed === true) return true;
  } catch {}
  return false;
}

export function isProtectedDecorOrNpc(entity) {
  if (!entity) return true;
  const typeId = String(entity.typeId || "");
  if (PROTECTED_ENTITY_TYPES.has(typeId)) return true;
  if (typeId.startsWith("fcx:") && !typeId.endsWith("_boss")) return true;
  try {
    if (typeof entity.hasTag === "function") {
      if (entity.hasTag("npc_interactivo") || entity.hasTag("protected_npc")) return true;
    }
  } catch {}
  return false;
}

export function isCreativeOrSpectator(player) {
  if (!player || player.typeId !== "minecraft:player") return false;
  try {
    const gm = String(player.getGameMode?.() ?? "").toLowerCase();
    return gm === "creative" || gm === "spectator";
  } catch {
    return false;
  }
}

/**
 * Valida si `attacker` puede dañar o romper escudo a `victim` en combate o barrido.
 * @param {import("@minecraft/server").Entity} attacker
 * @param {import("@minecraft/server").Entity} victim
 * @param {{ isSweep?: boolean, now?: number }} [opts]
 */
export function canHarmTarget(attacker, victim, opts = {}) {
  if (!attacker || !victim) return { allowed: false, reason: "invalid" };
  if (victim.isValid === false) return { allowed: false, reason: "invalid_victim" };
  if (attacker.id && victim.id && attacker.id === victim.id) return { allowed: false, reason: "self" };
  if (isProtectedDecorOrNpc(victim)) return { allowed: false, reason: "protected_entity" };

  const now = opts.now ?? Date.now();
  const isSweep = opts.isSweep === true;
  const victimDim = victim.dimension?.id || attacker.dimension?.id || "minecraft:overworld";
  const victimZone = inspectProtectionAt(victim.location, victimDim);
  const attackerDim = attacker.dimension?.id || victimDim;
  const attackerZone = inspectProtectionAt(attacker.location, attackerDim);

  // En Safezone admin / Spawn nadie sufre daño (salvo que un admin permita otra cosa; protection_addon cancela todo)
  if (victimZone.isSafezone || attackerZone.isSafezone) {
    return { allowed: false, reason: victimZone.reason || attackerZone.reason };
  }

  // Mascotas domesticadas y aldeanos protegidos nunca se dañan en barrido
  if (isSweep && isTamedPet(victim)) {
    return { allowed: false, reason: "tamed_pet" };
  }
  if (isSweep && VILLAGER_ENTITY_TYPES.has(String(victim.typeId || "")) && (victimZone.inAnyClaim || victimZone.isSafezone)) {
    return { allowed: false, reason: "protected_villager" };
  }

  // Reglas PvP específicas (clanes, novatos, claims no-PvP, creative/spectator)
  if (victim.typeId === "minecraft:player") {
    if (isCreativeOrSpectator(victim)) {
      return { allowed: false, reason: "gamemode" };
    }
    if (attacker.typeId === "minecraft:player") {
      if (areSameClan(attacker, victim)) {
        return { allowed: false, reason: "same_clan" };
      }
      if (hasNewbieImmunity(victim, now) || hasNewbieImmunity(attacker, now)) {
        return { allowed: false, reason: "newbie_immunity" };
      }
      if (!victimZone.pvpAllowed || !attackerZone.pvpAllowed) {
        return { allowed: false, reason: "claim_no_pvp" };
      }
    }
  }

  return { allowed: true, reason: "ok" };
}

/**
 * Determina si una entidad vista en la mira es un objetivo vivo válido para mostrar el indicador listo (`+`).
 * @param {import("@minecraft/server").Entity} attacker
 * @param {import("@minecraft/server").Entity} candidate
 * @param {{ now?: number }} [opts]
 */
export function isLivingCombatTarget(attacker, candidate, opts = {}) {
  if (!attacker || !candidate || candidate.isValid === false) return false;
  if (attacker.id && candidate.id && attacker.id === candidate.id) return false;
  if (isTamedPet(candidate)) return false;
  try {
    const hp = candidate.getComponent?.("minecraft:health") || candidate.getComponent?.("health");
    if (!hp || Number(hp.currentValue) <= 0) return false;
  } catch {
    return false;
  }
  return canHarmTarget(attacker, candidate, { ...opts, isSweep: true }).allowed;
}
