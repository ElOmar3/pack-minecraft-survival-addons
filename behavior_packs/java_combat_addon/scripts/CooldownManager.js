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
  static states = new Map(); // playerId -> { lastAttackTick, prevAttackTick, lastResetTick, lastContactTick, lastSwingTick, swingToken, pendingSwingTimerId, pendingHurtFallbackId, lastSlotIndex, lastWeaponId, requiredTicks }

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
      const readyTick = currentTick - Math.ceil(timing.requiredTicks);
      st = {
        lastAttackTick: readyTick,
        prevAttackTick: readyTick,
        lastResetTick: -1,
        lastContactTick: -1,
        lastSwingTick: -1,
        swingToken: 0,
        pendingSwingTimerId: null,
        pendingHurtFallbackId: null,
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
      st.prevAttackTick = currentTick;
      st.lastResetTick = currentTick;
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
   * Lee el estado de carga actual sin reiniciar el temporizador (para HUD y beforeEvents).
   */
  static peekCharge(player, currentTick) {
    return this.syncSlotAndWeapon(player, currentTick);
  }

  /**
   * Alias compatible hacia atrás: ahora playerSwingStart difiere +2t, por lo que peekCharge siempre lee la carga real previa al impacto.
   */
  static peekPreAttackCharge(player, currentTick) {
    return this.peekCharge(player, currentTick);
  }

  /**
   * Registra contacto real de ataque (beforeEvents.entityHurt o afterEvents.entityHitEntity)
   * y cancela cualquier reinicio diferido de swing al aire pendiente para este golpe.
   */
  static markAttackContact(player, currentTick, systemApi = null) {
    if (!player) return;
    const synced = this.syncSlotAndWeapon(player, currentTick);
    const st = this._ensureState(player, currentTick, synced);
    st.lastContactTick = Math.max(st.lastContactTick, currentTick);
    st.swingToken = (st.swingToken || 0) + 1;
    if (st.pendingSwingTimerId !== null && st.pendingSwingTimerId !== undefined) {
      try {
        systemApi?.clearRun?.(st.pendingSwingTimerId);
      } catch {}
      st.pendingSwingTimerId = null;
    }
  }

  /**
   * Programa un reinicio diferido corto (2 ticks) tras playerSwingStart para swings al aire.
   * Si en esa ventana llega beforeEvents.entityHurt o entityHitEntity, el swing no reinicia por adelantado.
   */
  static scheduleSwingReset(player, swingTick, systemApi, delayTicks = 2) {
    if (!player || !systemApi || typeof systemApi.runTimeout !== "function") return false;
    const k = this._key(player);
    const synced = this.syncSlotAndWeapon(player, swingTick);
    const st = this._ensureState(player, swingTick, synced);

    // Si en este mismo tick ya hubo contacto real del golpe, evitar doble programación.
    if (st.lastContactTick >= swingTick) {
      return false;
    }

    if (st.pendingSwingTimerId !== null && st.pendingSwingTimerId !== undefined) {
      try {
        systemApi.clearRun?.(st.pendingSwingTimerId);
      } catch {}
      st.pendingSwingTimerId = null;
    }

    st.lastSwingTick = swingTick;
    const token = ++st.swingToken;
    st.pendingSwingTimerId = systemApi.runTimeout(() => {
      const latest = this.states.get(k);
      if (!latest || latest.swingToken !== token) return;
      latest.pendingSwingTimerId = null;
      if (latest.lastContactTick >= swingTick || latest.lastResetTick >= swingTick) return;
      const nowTick = Number.isFinite(systemApi.currentTick) ? systemApi.currentTick : swingTick + delayTicks;
      this.resetCooldown(player, nowTick, { force: true });
    }, delayTicks);
    return true;
  }

  /**
   * Respaldo de 1 tick tras beforeEvents.entityHurt por si Bedrock omite afterEvents.entityHitEntity
   * (ej. mob muere de 1 golpe en el mismo evento).
   */
  static scheduleHurtFallbackReset(player, hurtTick, systemApi) {
    if (!player || !systemApi || typeof systemApi.runTimeout !== "function") return false;
    const k = this._key(player);
    const synced = this.syncSlotAndWeapon(player, hurtTick);
    const st = this._ensureState(player, hurtTick, synced);

    if (st.pendingHurtFallbackId !== null && st.pendingHurtFallbackId !== undefined) {
      try {
        systemApi.clearRun?.(st.pendingHurtFallbackId);
      } catch {}
      st.pendingHurtFallbackId = null;
    }

    st.pendingHurtFallbackId = systemApi.runTimeout(() => {
      const latest = this.states.get(k);
      if (!latest) return;
      latest.pendingHurtFallbackId = null;
      if (latest.lastResetTick >= hurtTick) return;
      this.resetCooldown(player, hurtTick, { force: true });
    }, 1);
    return true;
  }

  /**
   * Reinicia el Attack Cooldown al ejecutar un golpe (con guarda de 1 tick contra doble reset del mismo swing).
   */
  static resetCooldown(player, currentTick, opts = {}) {
    if (!player) return false;
    this.syncSlotAndWeapon(player, currentTick);
    const mainhand = getMainhandItem(player);
    const timing = getPlayerAttackTiming(player, mainhand);
    const st = this._ensureState(player, currentTick, timing);

    if (!opts.force && st.lastResetTick >= 0 && currentTick - st.lastResetTick <= 1) {
      return false;
    }

    st.prevAttackTick = st.lastAttackTick;
    st.lastAttackTick = currentTick;
    st.lastResetTick = currentTick;
    st.lastSlotIndex = Number.isInteger(player.selectedSlotIndex) ? player.selectedSlotIndex : 0;
    st.lastWeaponId = normalizeWeaponId(timing.weapon.id);
    st.requiredTicks = timing.requiredTicks;
    return true;
  }

  static cleanupPlayer(playerOrId, systemApi = null) {
    const k = typeof playerOrId === "string" ? playerOrId : this._key(playerOrId);
    if (!k) return;
    const st = this.states.get(k);
    if (st && systemApi) {
      try {
        if (st.pendingSwingTimerId !== null && st.pendingSwingTimerId !== undefined) systemApi.clearRun?.(st.pendingSwingTimerId);
        if (st.pendingHurtFallbackId !== null && st.pendingHurtFallbackId !== undefined) systemApi.clearRun?.(st.pendingHurtFallbackId);
      } catch {}
    }
    this.states.delete(k);
  }
}
