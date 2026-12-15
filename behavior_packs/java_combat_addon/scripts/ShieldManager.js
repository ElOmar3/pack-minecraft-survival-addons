// ShieldManager.js — Detección de bloqueo frontal con escudo y ruptura con hacha (100 ticks / 5.0s)

import { getEquippedItem } from "./CooldownManager.js";
import { canHarmTarget } from "./ProtectionGuard.js";
import { getWeaponStats } from "./WeaponData.js";

export const SHIELD_ITEM_ID = "minecraft:shield";
export const SHIELD_COOLDOWN_CATEGORY = "shield";
export const SHIELD_DISABLE_TICKS = 100;

export const AXE_WIELDING_MOBS = new Set([
  "minecraft:vindicator",
  "minecraft:piglin_brute",
]);

/**
 * Determina si el atacante golpea con un hacha (jugador con hacha o mob con hacha).
 * @param {import("@minecraft/server").Entity} attacker
 * @param {{category?:string}|null} [weaponStats]
 */
export function isAxeAttack(attacker, weaponStats = null) {
  if (weaponStats?.category === "axe") return true;
  if (!attacker) return false;
  const mainhand = getEquippedItem(attacker, "Mainhand");
  if (mainhand && getWeaponStats(mainhand).category === "axe") return true;
  if (attacker.typeId !== "minecraft:player" && AXE_WIELDING_MOBS.has(String(attacker.typeId || ""))) {
    return true;
  }
  return false;
}

/**
 * Verifica si la víctima sostiene un escudo en mano principal u offhand.
 * @param {import("@minecraft/server").Entity} entity
 */
export function hasShieldEquipped(entity) {
  if (!entity) return false;
  const main = getEquippedItem(entity, "Mainhand");
  if (main?.typeId === SHIELD_ITEM_ID) return true;
  const off = getEquippedItem(entity, "Offhand");
  if (off?.typeId === SHIELD_ITEM_ID) return true;
  return false;
}

/**
 * Verifica si un ataque proviene del hemisferio frontal de la víctima (arco de ~180°).
 * @param {import("@minecraft/server").Entity} victim
 * @param {import("@minecraft/server").Entity} attacker
 */
export function isFrontalAttack(victim, attacker) {
  if (!victim?.location || !attacker?.location) return false;
  let view;
  try {
    view = victim.getViewDirection?.();
  } catch {}
  if (!view) return true;

  const vx = Number(view.x) || 0;
  const vz = Number(view.z) || 0;
  const vLen = Math.hypot(vx, vz);
  if (vLen < 0.001) return true;

  const dx = Number(attacker.location.x) - Number(victim.location.x);
  const dz = Number(attacker.location.z) - Number(victim.location.z);
  const dLen = Math.hypot(dx, dz);
  if (dLen < 0.05) return true;

  const dot = (vx * dx + vz * dz) / (vLen * dLen);
  return dot >= -0.05;
}

export class ShieldManager {
  static usingShield = new Set(); // entityId
  static disabledUntilTick = new Map(); // entityId -> tick

  static markStartUse(entity, itemStack) {
    if (!entity || itemStack?.typeId !== SHIELD_ITEM_ID) return;
    this.usingShield.add(String(entity.id || entity.name));
  }

  static markStopUse(entity, itemStack) {
    if (!entity) return;
    if (!itemStack || itemStack.typeId === SHIELD_ITEM_ID) {
      this.usingShield.delete(String(entity.id || entity.name));
    }
  }

  static _entityKey(entity) {
    return String(entity?.id || entity?.name || "");
  }

  static getRemainingDisableTicks(entity, currentTick) {
    if (!entity) return 0;
    const key = this._entityKey(entity);
    const logicalUntil = Number(this.disabledUntilTick.get(key) || 0);
    const logicalRem = Math.max(0, logicalUntil - currentTick);
    if (logicalRem === 0 && logicalUntil > 0) {
      this.disabledUntilTick.delete(key);
    }

    let vanillaRem = 0;
    try {
      if (typeof entity.getItemCooldown === "function") {
        vanillaRem = Math.max(0, Number(entity.getItemCooldown(SHIELD_COOLDOWN_CATEGORY)) || 0);
      }
    } catch {}

    return Math.max(logicalRem, vanillaRem);
  }

  static isShieldDisabled(entity, currentTick) {
    return this.getRemainingDisableTicks(entity, currentTick) > 0;
  }

  /**
   * Indica si la víctima está levantando el escudo activamente (itemStartUse o isSneaking en Bedrock)
   * y no tiene el escudo desactivado.
   */
  static isShieldActive(victim, currentTick) {
    if (!victim || !hasShieldEquipped(victim)) return false;
    if (this.isShieldDisabled(victim, currentTick)) return false;
    const key = this._entityKey(victim);
    if (this.usingShield.has(key)) return true;
    try {
      if (victim.isSneaking === true) return true;
    } catch {}
    return false;
  }

  /**
   * Evalúa de forma pura (sin mutar estado externo) cómo interactúa el golpe con el escudo de la víctima.
   */
  static evaluateHit(attacker, victim, weaponStats, currentTick) {
    if (!victim || victim.typeId !== "minecraft:player") {
      return { blocking: false, shieldBroken: false, blocked: false, disabledActive: false };
    }
    if (!hasShieldEquipped(victim)) {
      return { blocking: false, shieldBroken: false, blocked: false, disabledActive: false };
    }

    const disabledActive = this.isShieldDisabled(victim, currentTick);
    const frontal = isFrontalAttack(victim, attacker);
    if (!frontal) {
      return { blocking: false, shieldBroken: false, blocked: false, disabledActive };
    }

    // Si el escudo está desactivado por un hacha, no puede bloquear aunque el jugador siga agachado.
    if (disabledActive) {
      return { blocking: false, shieldBroken: false, blocked: false, disabledActive: true };
    }

    if (!this.isShieldActive(victim, currentTick)) {
      return { blocking: false, shieldBroken: false, blocked: false, disabledActive: false };
    }

    const guard = canHarmTarget(attacker, victim);
    if (!guard.allowed) {
      return { blocking: false, shieldBroken: false, blocked: false, disabledActive: false };
    }

    if (isAxeAttack(attacker, weaponStats)) {
      return { blocking: true, shieldBroken: true, blocked: false, disabledActive: false };
    }

    return { blocking: true, shieldBroken: false, blocked: true, disabledActive: false };
  }

  /**
   * Aplica la desactivación real del escudo por 100 ticks (5.0s) y cooldown vanilla.
   */
  static breakShield(victim, attacker, currentTick, opts = {}) {
    if (!victim) return false;
    const guard = attacker ? canHarmTarget(attacker, victim) : { allowed: true };
    if (!guard.allowed) return false;

    const key = this._entityKey(victim);
    this.disabledUntilTick.set(key, currentTick + SHIELD_DISABLE_TICKS);
    this.usingShield.delete(key);

    try {
      if (typeof victim.startItemCooldown === "function") {
        victim.startItemCooldown(SHIELD_COOLDOWN_CATEGORY, SHIELD_DISABLE_TICKS);
      }
    } catch {}

    if (opts.playSound !== false) {
      this.playShieldSound(victim, attacker, "fcx.combat.shield.break", opts.soundsEnabled);
    }
    return true;
  }

  static playShieldSound(victim, attacker, soundId, soundsEnabled = true) {
    if (soundsEnabled === false) return;
    const loc = victim?.location || attacker?.location;
    if (!loc) return;
    try {
      victim?.dimension?.playSound?.(soundId, loc, { volume: 1.0, pitch: 1.0 });
    } catch {
      try {
        victim?.playSound?.(soundId, { volume: 1.0, pitch: 1.0 });
      } catch {}
    }
  }

  static cleanupPlayer(playerOrId) {
    const k = typeof playerOrId === "string" ? playerOrId : this._entityKey(playerOrId);
    if (!k) return;
    this.usingShield.delete(k);
    this.disabledUntilTick.delete(k);
  }
}
