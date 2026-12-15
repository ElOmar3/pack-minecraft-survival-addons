// CooldownManager.js — Rastreo por tick del Attack Cooldown Java y reinicio por golpe/cambio de slot

import {
  getEffectLevel,
  getEffectiveAttackSpeed,
  getRequiredChargeTicks,
  getWeaponStats,
  normalizeWeaponId,
} from "./WeaponData.js";

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Fórmula oficial de multiplicador de daño Java 1.9+:
 *   0.2 + 0.8 * (charge ** 2)
 * donde charge = clamp(elapsedTicks / requiredTicks, 0, 1).
 * @param {number} charge
 */
export function computeJavaDamageMultiplier(charge) {
  const c = clamp(Number(charge) || 0, 0, 1);
  return 0.2 + 0.8 * (c * c);
}

/**
 * Obtiene el ItemStack de la mano principal del jugador sin lanzar errores.
 * @param {import("@minecraft/server").Entity} entity
 */
export function getMainhandItem(entity) {
  if (!entity || typeof entity.getComponent !== "function") return undefined;
  try {
    const eq = entity.getComponent("minecraft:equippable") || entity.getComponent("equippable");
    if (eq && typeof eq.getEquipment === "function") {
      return eq.getEquipment("Mainhand");
    }
  } catch {}
  try {
    const inv = entity.getComponent("minecraft:inventory") || entity.getComponent("inventory");
    const slot = Number(entity.selectedSlotIndex);
    if (inv?.container && Number.isInteger(slot) && slot >= 0) {
      return inv.container.getItem(slot);
    }
  } catch {}
  return undefined;
}

/**
 * Obtiene un ítem equipado por slot ("Mainhand" | "Offhand").
 * @param {import("@minecraft/server").Entity} entity
 * @param {string} slot
 */
export function getEquippedItem(entity, slot) {
  if (!entity || typeof entity.getComponent !== "function") return undefined;
  try {
    const eq = entity.getComponent("minecraft:equippable") || entity.getComponent("equippable");
    if (eq && typeof eq.getEquipment === "function") {
      return eq.getEquipment(slot);
    }
  } catch {}
  if (slot === "Mainhand") return getMainhandItem(entity);
  return undefined;
}

/**
 * Calcula los ticks requeridos actuales para un jugador considerando arma + Haste/Mining Fatigue.
 * @param {import("@minecraft/server").Player} player
 * @param {import("@minecraft/server").ItemStack|undefined} mainhandItem
 */
export function getPlayerAttackTiming(player, mainhandItem = getMainhandItem(player)) {
  const weapon = getWeaponStats(mainhandItem);
  const hasteLvl = getEffectLevel(player, "haste");
  const fatigueLvl = getEffectLevel(player, "mining_fatigue");
  const effectiveAps = getEffectiveAttackSpeed(weapon.aps, hasteLvl, fatigueLvl);
  const requiredTicks = getRequiredChargeTicks(effectiveAps);
  return { weapon, hasteLvl, fatigueLvl, effectiveAps, requiredTicks };
}

export class CooldownManager {
  static states = new Map(); // playerId -> { lastAttackTick, lastSlotIndex, lastWeaponId, requiredTicks }

  static _key(player) {
    return String(player?.id || player?.name || "");
  }

  static _ensureState(player, currentTick, timing) {
    const k = this._key(player);
    let st = this.states.get(k);
    const slotIndex = Number.isInteger(player?.selectedSlotIndex) ? player.selectedSlotIndex : 0;
    const weaponId = normalizeWeaponId(timing.weapon.id);

    if (!st) {
      // Al entrar o inicializar por primera vez, el jugador empieza listo (100%).
      st = {
        lastAttackTick: currentTick - Math.ceil(timing.requiredTicks),
        lastSlotIndex: slotIndex,
        lastWeaponId: weaponId,
        requiredTicks: timing.requiredTicks,
      };
      this.states.set(k, st);
    }
    return st;
  }

  /**
   * Sincroniza slot activo e ítem; si el jugador cambió de slot o de arma, reinicia el cooldown como en Java.
   */
  static syncSlotAndWeapon(player, currentTick) {
    if (!player) return null;
    const mainhand = getMainhandItem(player);
    const timing = getPlayerAttackTiming(player, mainhand);
    const st = this._ensureState(player, currentTick, timing);
    const slotIndex = Number.isInteger(player.selectedSlotIndex) ? player.selectedSlotIndex : 0;
    const weaponId = normalizeWeaponId(timing.weapon.id);

    let resetBySwap = false;
    if (st.lastSlotIndex !== slotIndex || st.lastWeaponId !== weaponId) {
      st.lastSlotIndex = slotIndex;
      st.lastWeaponId = weaponId;
      st.lastAttackTick = currentTick;
      resetBySwap = true;
    }
    st.requiredTicks = timing.requiredTicks;

    const elapsedTicks = Math.max(0, currentTick - st.lastAttackTick);
    const charge = clamp(elapsedTicks / st.requiredTicks, 0, 1);
    return {
      ...timing,
      mainhand,
      elapsedTicks,
      charge,
      isFull: charge >= 0.999,
      resetBySwap,
    };
  }

  /**
   * Lee el estado de carga actual sin reiniciar el temporizador (para beforeEvents.entityHurt).
   */
  static peekCharge(player, currentTick) {
    return this.syncSlotAndWeapon(player, currentTick);
  }

  /**
   * Reinicia el Attack Cooldown al ejecutar un golpe/swing.
   */
  static resetCooldown(player, currentTick) {
    if (!player) return;
    const mainhand = getMainhandItem(player);
    const timing = getPlayerAttackTiming(player, mainhand);
    const st = this._ensureState(player, currentTick, timing);
    st.lastAttackTick = currentTick;
    st.lastSlotIndex = Number.isInteger(player.selectedSlotIndex) ? player.selectedSlotIndex : 0;
    st.lastWeaponId = normalizeWeaponId(timing.weapon.id);
    st.requiredTicks = timing.requiredTicks;
  }

  static cleanupPlayer(playerOrId) {
    const k = typeof playerOrId === "string" ? playerOrId : this._key(playerOrId);
    if (k) this.states.delete(k);
  }
}
