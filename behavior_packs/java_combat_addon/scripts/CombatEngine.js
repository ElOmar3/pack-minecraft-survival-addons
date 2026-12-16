// CombatEngine.js — Clasificación Java, escalado de daño, Críticos, Sprint-Knockback y Barrido (Sweep)

import { EntityDamageCause, system } from "@minecraft/server";
import { computeJavaDamageMultiplier, getEquippedItem } from "./CooldownManager.js";
import { canHarmTarget, isLivingCombatTarget, isTamedPet } from "./ProtectionGuard.js";
import {
  computeEnchantDamageBonuses,
  getEffectLevel,
  getWeaponStats,
  readWeaponEnchantments,
} from "./WeaponData.js";

export const ATTACK_TYPES = Object.freeze({
  NO_DAMAGE: "nodamage",
  WEAK: "weak",
  SPRINT_KNOCKBACK: "knockback",
  CRITICAL: "crit",
  SWEEP: "sweep",
  STRONG: "strong",
});

export const COMBAT_SOUNDS = Object.freeze({
  [ATTACK_TYPES.NO_DAMAGE]: "fcx.combat.attack.nodamage",
  [ATTACK_TYPES.WEAK]: "fcx.combat.attack.weak",
  [ATTACK_TYPES.SPRINT_KNOCKBACK]: "fcx.combat.attack.knockback",
  [ATTACK_TYPES.CRITICAL]: "fcx.combat.attack.crit",
  [ATTACK_TYPES.SWEEP]: "fcx.combat.attack.sweep",
  [ATTACK_TYPES.STRONG]: "fcx.combat.attack.strong",
  SHIELD_BLOCK: "fcx.combat.shield.block",
  SHIELD_BREAK: "fcx.combat.shield.break",
});

export const FULL_CHARGE_THRESHOLD = 0.848;
export const SPAM_CANCEL_CHARGE_THRESHOLD = 0.25;
export const CROSSHAIR_TARGET_RANGE = 3.5;
export const IFRAME_TICKS = 10;
export const SWEEP_MAX_PLAYER_DISTANCE = 3.0;
export const SWEEP_TARGET_BOX_XZ = 1.25;
export const SWEEP_TARGET_BOX_Y = 1.1;
export const SWEEP_MAX_HORIZONTAL_SPEED_PT = 0.24; // ~4.8 blocks/s (caminata max ~4.317 bps)

export const SWEEP_PARTICLE_ID = "fcx:sweep_attack";
export const CRIT_PARTICLE_ID = "minecraft:critical_hit_emitter";

export const MOVE_GRACE_PROP = "fcx_ac_move_grace_until";
export const COMBAT_GRACE_PROP = "fcx_ac_combat_grace_until";

/**
 * Otorga ventana de gracia en Anticheat V2 tanto por dynamicProperty como por scriptevent.
 */
export function grantAnticheatCombatGrace(player, durationMs = 450) {
  if (!player || player.typeId !== "minecraft:player") return;
  try {
    const until = Date.now() + durationMs;
    const prev = Number(player.getDynamicProperty?.(COMBAT_GRACE_PROP) || 0);
    if (until > prev) player.setDynamicProperty?.(COMBAT_GRACE_PROP, until);
  } catch {}
  try {
    system?.sendScriptEvent?.("anticheat:combat_grace", JSON.stringify({ player: player.name, durationMs }));
  } catch {}
}

export function grantAnticheatMoveGrace(player, durationMs = 2500) {
  if (!player || player.typeId !== "minecraft:player") return;
  try {
    const until = Date.now() + durationMs;
    const prev = Number(player.getDynamicProperty?.(MOVE_GRACE_PROP) || 0);
    if (until > prev) player.setDynamicProperty?.(MOVE_GRACE_PROP, until);
  } catch {}
  try {
    system?.sendScriptEvent?.("anticheat:move_grace", JSON.stringify({ player: player.name, durationMs }));
  } catch {}
}

export function isEntityRiding(entity) {
  if (!entity || typeof entity.getComponent !== "function") return false;
  try {
    const riding = entity.getComponent("minecraft:riding") || entity.getComponent("riding");
    return Boolean(riding?.entityRidingOn);
  } catch {
    return false;
  }
}

export function getEntityVelocitySafe(entity) {
  if (!entity) return { x: 0, y: 0, z: 0 };
  try {
    if (typeof entity.getVelocity === "function") {
      const v = entity.getVelocity();
      if (v) return { x: Number(v.x) || 0, y: Number(v.y) || 0, z: Number(v.z) || 0 };
    }
  } catch {}
  if (entity.velocity) {
    return {
      x: Number(entity.velocity.x) || 0,
      y: Number(entity.velocity.y) || 0,
      z: Number(entity.velocity.z) || 0,
    };
  }
  return { x: 0, y: 0, z: 0 };
}

/**
 * Recopila el snapshot cinemático del atacante para clasificar el golpe.
 */
export function readAttackerSnapshot(attacker, weaponStats = null) {
  const vel = getEntityVelocitySafe(attacker);
  const horizSpeed = Math.hypot(vel.x, vel.z);
  const onGround = Boolean(attacker?.isOnGround);
  const isSprinting = Boolean(attacker?.isSprinting);
  const inWater = Boolean(attacker?.isInWater || attacker?.isSwimming);
  const climbing = Boolean(attacker?.isClimbing);
  const gliding = Boolean(attacker?.isGliding);
  const riding = isEntityRiding(attacker);
  const blind = getEffectLevel(attacker, "blindness") > 0;
  const stats = weaponStats || getWeaponStats(getEquippedItem(attacker, "Mainhand"));

  return {
    velocityY: vel.y,
    horizontalSpeed: horizSpeed,
    isOnGround: onGround,
    isSprinting,
    isInWater: inWater,
    isClimbing: climbing,
    isGliding: gliding,
    isRiding: riding,
    hasBlindness: blind,
    weaponCategory: stats.category,
  };
}

/**
 * Indica si un golpe ocurre en spam puro (< 25% de carga) y debe cancelarse sin daño ni juggle.
 * @param {number} charge
 * @param {{ cooldownEnabled?: boolean }} [config]
 */
export function shouldCancelSpamAttack(charge, config = {}) {
  if (config?.cooldownEnabled === false) return false;
  return Number(charge) < SPAM_CANCEL_CHARGE_THRESHOLD;
}

/**
 * Busca la primera entidad viva y atacable en la línea de visión del jugador hasta maxDistance bloques.
 * @param {import("@minecraft/server").Player} player
 * @param {number} [maxDistance]
 */
export function findAimedLivingTarget(player, maxDistance = CROSSHAIR_TARGET_RANGE) {
  if (!player || player.isValid === false || typeof player.getEntitiesFromViewDirection !== "function") {
    return null;
  }
  let hits = [];
  try {
    hits = player.getEntitiesFromViewDirection({
      maxDistance,
      ignoreBlockCollision: false,
      includeLiquidBlocks: false,
      includePassableBlocks: false,
    });
  } catch {
    return null;
  }
  if (!Array.isArray(hits) || hits.length === 0) return null;
  const now = Date.now();
  for (const hit of hits) {
    const ent = hit?.entity;
    if (ent && isLivingCombatTarget(player, ent, { now })) {
      return ent;
    }
  }
  return null;
}

/**
 * Indica si se cumplen las condiciones de Critical Hit de Java (excluyendo carga/sprint).
 */
export function meetsCriticalConditions(snap) {
  if (!snap) return false;
  return (
    !snap.isOnGround &&
    Number(snap.velocityY) < -0.05 &&
    !snap.isInWater &&
    !snap.isClimbing &&
    !snap.isGliding &&
    !snap.isRiding &&
    !snap.hasBlindness
  );
}

/**
 * Clasifica el golpe exactamente según la prioridad oficial de Minecraft Java Edition:
 *   1. NoDamage (i-frames)
 *   2. Weak Attack (charge <= 0.848)
 *   3. Sprint-Knockback Attack (charge > 0.848 && isSprinting) -> anula Crítico y Barrido
 *   4. Critical Hit (charge > 0.848 && !isSprinting && caída válida)
 *   5. Sweep Attack (charge > 0.848 && espada && en suelo && !isSprinting && velocidad <= caminata)
 *   6. Strong Attack (resto con charge > 0.848)
 */
export function classifyAttack(ctx) {
  const {
    inIframes = false,
    charge = 1,
    snapshot = {},
    config = {},
  } = ctx || {};

  if (inIframes) {
    return ATTACK_TYPES.NO_DAMAGE;
  }

  const cooldownEnabled = config.cooldownEnabled !== false;
  const effectiveCharge = cooldownEnabled ? Number(charge) : 1.0;

  if (cooldownEnabled && effectiveCharge <= FULL_CHARGE_THRESHOLD) {
    return ATTACK_TYPES.WEAK;
  }

  if (snapshot.isSprinting) {
    return ATTACK_TYPES.SPRINT_KNOCKBACK;
  }

  if (config.criticalsEnabled !== false && meetsCriticalConditions(snapshot)) {
    return ATTACK_TYPES.CRITICAL;
  }

  const speedOk = snapshot.horizontalSpeed === undefined ||
    Number(snapshot.horizontalSpeed) <= SWEEP_MAX_HORIZONTAL_SPEED_PT;
  if (
    config.sweepEnabled !== false &&
    snapshot.weaponCategory === "sword" &&
    snapshot.isOnGround &&
    !snapshot.isSprinting &&
    speedOk
  ) {
    return ATTACK_TYPES.SWEEP;
  }

  return ATTACK_TYPES.STRONG;
}

/**
 * Calcula el ajuste multiplicativo de daño sobre `event.damage` (post-mitigación Bedrock)
 * preservando armadura/encantamientos defensivos, evitando doble crítico vanilla de Bedrock
 * y aplicando rebalanceo Java opcional.
 */
export function computeDamageAdjustment(params) {
  const {
    incomingDamage,
    charge = 1,
    attackType = ATTACK_TYPES.STRONG,
    weaponStats,
    enchants = {},
    victimTypeId = "",
    snapshot = {},
    config = {},
  } = params;

  const rawIncoming = Math.max(0, Number(incomingDamage) || 0);
  if (rawIncoming <= 0 || attackType === ATTACK_TYPES.NO_DAMAGE) {
    return { adjustedDamage: 0, chargeMultiplier: 0, critFactor: 1, rebalanceRatio: 1 };
  }

  const cooldownEnabled = config.cooldownEnabled !== false;
  const chargeClamped = cooldownEnabled ? Math.max(0, Math.min(1, Number(charge) || 0)) : 1.0;
  const chargeMultiplier = cooldownEnabled ? computeJavaDamageMultiplier(chargeClamped) : 1.0;

  // Bedrock aplica 1.5x automáticamente al caer sin importar sprint o spam.
  const bedrockAppliedFallCrit = meetsCriticalConditions(snapshot);
  const javaIsCrit = attackType === ATTACK_TYPES.CRITICAL;
  const javaCritMultiplier = javaIsCrit ? 1.5 : 1.0;
  const bedrockCritMultiplier = bedrockAppliedFallCrit ? 1.5 : 1.0;
  const critFactor = javaCritMultiplier / bedrockCritMultiplier;

  const stats = weaponStats || { id: "default", javaDamage: 1, bedrockDamage: 1 };
  // Preservar daño de Mace Smash cuando el jugador cae con Maza y Bedrock ya sumó el bono de altura.
  const isMaceSmash = stats.id === "minecraft:mace" && !snapshot.isOnGround && rawIncoming > stats.bedrockDamage * 1.6;

  let rebalanceRatio = 1.0;
  if (config.rebalanceDamage !== false && !isMaceSmash) {
    const bonuses = computeEnchantDamageBonuses(enchants, victimTypeId);
    const bedrockBase = Math.max(1, Number(stats.bedrockDamage) || 1);
    const javaBase = Math.max(1, Number(stats.javaDamage) || 1);

    const bedrockExpected = (bedrockBase + bonuses.bedrockBonus) * bedrockCritMultiplier;
    const javaEffectiveBase = javaBase * chargeMultiplier * javaCritMultiplier;
    const javaEffectiveEnchants = bonuses.javaBonus * (cooldownEnabled ? chargeClamped : 1.0);
    const totalScale = (javaEffectiveBase + javaEffectiveEnchants) / Math.max(0.5, bedrockExpected);
    const adjustedDamage = Math.max(0.1, Number((rawIncoming * totalScale).toFixed(3)));
    return {
      adjustedDamage,
      chargeMultiplier,
      critFactor: javaCritMultiplier,
      rebalanceRatio: Number((javaBase / bedrockBase).toFixed(4)),
    };
  }

  const adjustedDamage = Math.max(0.1, Number((rawIncoming * chargeMultiplier * critFactor).toFixed(3)));
  return { adjustedDamage, chargeMultiplier, critFactor: javaCritMultiplier, rebalanceRatio };
}

/**
 * Calcula daño del Barrido (Sweep): 1 base o escalado con Filo Barrido (Sweeping Edge).
 */
export function computeSweepDamage(weaponStats, sweepLevel = 0) {
  const lvl = Math.max(0, Math.floor(Number(sweepLevel) || 0));
  if (lvl <= 0) return 1;
  const base = Math.max(1, Number(weaponStats?.javaDamage) || 1);
  return Math.max(1, Math.floor(1 + base * (lvl / (lvl + 1))));
}

/**
 * Verifica geométrica y protectoramente si un candidato es válido para recibir Sweep Attack.
 */
export function isValidSweepCandidate(attacker, primaryVictim, candidate, opts = {}) {
  if (!attacker || !primaryVictim || !candidate) return false;
  if (candidate.isValid === false) return false;
  if (candidate.id === attacker.id || candidate.id === primaryVictim.id) return false;
  if (!candidate.location || !attacker.location || !primaryVictim.location) return false;
  if (candidate.dimension?.id && attacker.dimension?.id && candidate.dimension.id !== attacker.dimension.id) {
    return false;
  }

  // Distancia al atacante <= 3 bloques (en Java: 3.0b desde ojos/centro)
  const distAttacker = Math.hypot(
    candidate.location.x - attacker.location.x,
    candidate.location.y - attacker.location.y,
    candidate.location.z - attacker.location.z
  );
  if (distAttacker > SWEEP_MAX_PLAYER_DISTANCE) return false;

  // Caja ~1.2 alrededor del objetivo principal
  const dx = Math.abs(candidate.location.x - primaryVictim.location.x);
  const dz = Math.abs(candidate.location.z - primaryVictim.location.z);
  const dy = Math.abs(candidate.location.y - primaryVictim.location.y);
  if (dx > SWEEP_TARGET_BOX_XZ || dz > SWEEP_TARGET_BOX_XZ || dy > SWEEP_TARGET_BOX_Y) {
    return false;
  }

  if (isTamedPet(candidate)) return false;

  const guard = canHarmTarget(attacker, candidate, { isSweep: true, now: opts.now });
  return guard.allowed;
}

export class CombatEngine {
  static pendingHits = new Map(); // `${attackerId}:${victimId}` -> metadata
  static lastHurtTick = new Map(); // victimId -> tick
  static activeSweepGuard = new Set(); // `${tick}:${attackerId}:${victimId}`
  static activeBypassGuard = new Set(); // `${tick}:${attackerId}:${victimId}`

  static _pairKey(attackerId, victimId) {
    return `${attackerId}:${victimId}`;
  }

  static _guardKey(tick, attackerId, victimId) {
    return `${tick}:${attackerId}:${victimId}`;
  }

  static isVictimInIframes(victimId, currentTick) {
    const last = this.lastHurtTick.get(String(victimId || ""));
    if (last === undefined) return false;
    return currentTick - last < IFRAME_TICKS;
  }

  static recordVictimHurt(victimId, currentTick) {
    if (!victimId) return;
    this.lastHurtTick.set(String(victimId), currentTick);
    if (this.lastHurtTick.size > 512) {
      this.lastHurtTick.delete(this.lastHurtTick.keys().next().value);
    }
  }

  static isGuardedScriptDamage(tick, attackerId, victimId) {
    const k = this._guardKey(tick, attackerId, victimId);
    return this.activeSweepGuard.has(k) || this.activeBypassGuard.has(k);
  }

  static registerPendingHit(attackerId, victimId, data) {
    this.pendingHits.set(this._pairKey(attackerId, victimId), data);
    if (this.pendingHits.size > 256) {
      this.pendingHits.delete(this.pendingHits.keys().next().value);
    }
  }

  static consumePendingHit(attackerId, victimId, currentTick) {
    const k = this._pairKey(attackerId, victimId);
    const entry = this.pendingHits.get(k);
    if (!entry) return null;
    this.pendingHits.delete(k);
    if (Math.abs(currentTick - entry.tick) > 1) return null;
    return entry;
  }

  static playCombatSound(player, soundId, soundsEnabled = true, soundOpts = null) {
    if (!soundsEnabled || !player || !soundId) return;
    const opts = {
      volume: Number(soundOpts?.volume) > 0 ? Number(soundOpts.volume) : 1.0,
      pitch: Number(soundOpts?.pitch) > 0 ? Number(soundOpts.pitch) : 1.0,
    };
    try {
      player.dimension?.playSound?.(soundId, player.location, opts);
    } catch {
      try {
        player.playSound?.(soundId, opts);
      } catch {}
    }
  }

  static spawnCritParticles(victim) {
    if (!victim?.dimension || !victim.location) return;
    const pos = {
      x: victim.location.x,
      y: victim.location.y + 1.0,
      z: victim.location.z,
    };
    try {
      victim.dimension.spawnParticle(CRIT_PARTICLE_ID, pos);
    } catch {}
  }

  static spawnSweepParticles(attacker) {
    if (!attacker?.dimension || !attacker.location) return;
    let dir = { x: 0, y: 0, z: 1 };
    try {
      dir = attacker.getViewDirection?.() || dir;
    } catch {}
    const hLen = Math.max(0.01, Math.hypot(dir.x, dir.z));
    const pos = {
      x: attacker.location.x + (dir.x / hLen) * 1.25,
      y: attacker.location.y + 1.15,
      z: attacker.location.z + (dir.z / hLen) * 1.25,
    };
    try {
      attacker.dimension.spawnParticle(SWEEP_PARTICLE_ID, pos);
    } catch {
      // Fallback seguro mientras el RP del Paso 2 aún no esté cargado
    }
  }

  static applySprintKnockback(attacker, victim) {
    if (!attacker?.location || !victim || victim.isValid === false) return false;
    let dx = victim.location.x - attacker.location.x;
    let dz = victim.location.z - attacker.location.z;
    let len = Math.hypot(dx, dz);
    if (len < 0.05) {
      try {
        const vd = attacker.getViewDirection?.();
        if (vd) {
          dx = vd.x;
          dz = vd.z;
          len = Math.hypot(dx, dz);
        }
      } catch {}
    }
    if (len < 0.01) return false;
    const nx = dx / len;
    const nz = dz / len;

    grantAnticheatCombatGrace(attacker, 450);
    if (victim.typeId === "minecraft:player") {
      grantAnticheatMoveGrace(victim, 2500);
    }

    try {
      if (typeof victim.applyKnockback === "function") {
        victim.applyKnockback({ x: nx * 0.58, z: nz * 0.58 }, 0.36);
        return true;
      }
    } catch {}
    return false;
  }

  static executeSweepAttack(attacker, primaryVictim, mainhandItem, weaponStats, currentTick) {
    if (!attacker?.dimension || !primaryVictim?.location) return 0;
    const enchants = readWeaponEnchantments(mainhandItem);
    const sweepDmg = computeSweepDamage(weaponStats, enchants.sweeping);

    grantAnticheatCombatGrace(attacker, 500);
    this.spawnSweepParticles(attacker);

    let candidates = [];
    try {
      candidates = attacker.dimension.getEntities({
        location: primaryVictim.location,
        maxDistance: 2.5,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", "fcx:survival_prop", "fcx:pyro_combat_prop"],
      });
    } catch {
      return 0;
    }

    let hitCount = 0;
    const now = Date.now();
    for (const candidate of candidates) {
      if (!isValidSweepCandidate(attacker, primaryVictim, candidate, { now })) continue;
      const gKey = this._guardKey(currentTick, attacker.id, candidate.id);
      this.activeSweepGuard.add(gKey);
      try {
        if (candidate.typeId === "minecraft:player") {
          grantAnticheatMoveGrace(candidate, 2500);
        }
        const applied = candidate.applyDamage(sweepDmg, {
          cause: EntityDamageCause.entityAttack,
          damagingEntity: attacker,
        });
        if (applied) {
          this.recordVictimHurt(candidate.id, currentTick);
          hitCount++;
          const dx = candidate.location.x - attacker.location.x;
          const dz = candidate.location.z - attacker.location.z;
          const len = Math.max(0.05, Math.hypot(dx, dz));
          try {
            candidate.applyKnockback?.({ x: (dx / len) * 0.4, z: (dz / len) * 0.4 }, 0.16);
          } catch {}
        }
      } catch {}
      system.runTimeout(() => {
        this.activeSweepGuard.delete(gKey);
      }, 2);
    }

    return hitCount;
  }

  static cleanupEntity(entityId) {
    const id = String(entityId || "");
    if (!id) return;
    this.lastHurtTick.delete(id);
    for (const key of Array.from(this.pendingHits.keys())) {
      if (key.startsWith(`${id}:`) || key.endsWith(`:${id}`)) {
        this.pendingHits.delete(key);
      }
    }
  }
}
