// ExemptionManager.js — Ventanas de gracia cross-addon y exención de Staff/Creative/Spectator
import { PlayerPermissionLevel } from "@minecraft/server";
import { playerKey } from "./Identity.js";

export const MOVE_GRACE_PROP = "fcx_ac_move_grace_until";
export const BREAK_GRACE_PROP = "fcx_ac_break_grace_until";
export const COMBAT_GRACE_PROP = "fcx_ac_combat_grace_until";

const SOFT_EXEMPT_TAGS = [
  "anticheat_bypass",
  "ac_bypass",
  "staff_mode",
];

const MOVE_EXEMPT_TAGS = [
  "event_mode",
];

const STAFF_TAGS = [
  "op",
  "OP",
  "admin",
  "Admin",
  "staff",
  "Staff",
  "owner",
  "Owner",
  "fcx.admin",
  "fcx.mod",
];

/**
 * Otorga una ventana de gracia de movimiento al jugador usando dynamicProperty.
 * @param {import("@minecraft/server").Player} player
 * @param {number} durationMs
 */
export function grantMoveGrace(player, durationMs = 3000) {
  if (!player || typeof player.setDynamicProperty !== "function") return false;
  const dur = Math.max(0, Number(durationMs) || 0);
  if (dur <= 0) return false;
  try {
    const targetUntil = Date.now() + dur;
    const currentUntil = Number(player.getDynamicProperty?.(MOVE_GRACE_PROP) || 0);
    if (targetUntil > currentUntil) {
      player.setDynamicProperty(MOVE_GRACE_PROP, targetUntil);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Otorga una ventana de gracia de ruptura de bloques (ej. Tala/Minería en cadena).
 * @param {import("@minecraft/server").Player} player
 * @param {number} durationMs
 */
export function grantBreakGrace(player, durationMs = 2000) {
  if (!player || typeof player.setDynamicProperty !== "function") return false;
  const dur = Math.max(0, Number(durationMs) || 0);
  if (dur <= 0) return false;
  try {
    const targetUntil = Date.now() + dur;
    const currentUntil = Number(player.getDynamicProperty?.(BREAK_GRACE_PROP) || 0);
    if (targetUntil > currentUntil) {
      player.setDynamicProperty(BREAK_GRACE_PROP, targetUntil);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Otorga una ventana breve de gracia de combate (ej. barrido/empuje Java Combat).
 * @param {import("@minecraft/server").Player} player
 * @param {number} durationMs
 */
export function grantCombatGrace(player, durationMs = 500) {
  if (!player || typeof player.setDynamicProperty !== "function") return false;
  const dur = Math.max(0, Math.min(5000, Number(durationMs) || 0));
  if (dur <= 0) return false;
  try {
    const targetUntil = Date.now() + dur;
    const currentUntil = Number(player.getDynamicProperty?.(COMBAT_GRACE_PROP) || 0);
    if (targetUntil > currentUntil) {
      player.setDynamicProperty(COMBAT_GRACE_PROP, targetUntil);
    }
    return true;
  } catch {
    return false;
  }
}

export class ExemptionManager {
  static exemptions = new Map();
  static EVENT_EXEMPTION_TAGS = SOFT_EXEMPT_TAGS;

  static addExemption(key, reason, durationMs) {
    if (!key) return;
    const expires = Date.now() + Math.max(0, Number(durationMs) || 0);
    const playerExemptions = this.exemptions.get(key) || {};
    playerExemptions[reason] = Math.max(Number(playerExemptions[reason] || 0), expires);
    this.exemptions.set(key, playerExemptions);
  }

  static isExempt(key, reason, now = Date.now()) {
    const playerExemptions = this.exemptions.get(key);
    if (!playerExemptions) return false;
    const expires = Number(playerExemptions[reason] || 0);
    if (!expires) return false;
    if (now > expires) {
      delete playerExemptions[reason];
      if (Object.keys(playerExemptions).length === 0) {
        this.exemptions.delete(key);
      }
      return false;
    }
    return true;
  }

  static isPlayerStaff(player) {
    if (!player) return false;
    try {
      if (player.playerPermissionLevel === PlayerPermissionLevel.Operator) return true;
    } catch {}
    try {
      if (player.isOp === true || (typeof player.isOp === "function" && player.isOp() === true)) {
        return true;
      }
    } catch {}
    try {
      if (typeof player.getTags === "function") {
        const tags = player.getTags();
        for (const tag of tags) {
          if (STAFF_TAGS.includes(tag) || String(tag).startsWith("fcx_admin:badge_role:")) {
            return true;
          }
        }
      } else if (typeof player.hasTag === "function") {
        for (const tag of STAFF_TAGS) {
          if (player.hasTag(tag)) return true;
        }
      }
    } catch {}
    try {
      if (typeof globalThis.__sqlite_get_prop_v2__ === "function") {
        const role = globalThis.__sqlite_get_prop_v2__("fcx_limited_admin", player, "fcx_admin:visual_role_v1");
        if (role && String(role).trim()) return true;
      }
    } catch {}
    return false;
  }

  static isCreativeOrSpectator(player) {
    if (!player) return false;
    try {
      const gm = String(player.getGameMode?.() ?? "").toLowerCase();
      return gm === "creative" || gm === "spectator";
    } catch {
      return false;
    }
  }

  static isPlayerSoftExempt(player) {
    if (!player) return false;
    try {
      if (typeof player.hasTag === "function") {
        for (const tag of SOFT_EXEMPT_TAGS) {
          if (player.hasTag(tag)) return true;
        }
      }
    } catch {}
    return false;
  }

  static isPlayerExempt(player) {
    if (!player || player.isValid === false) return true;
    if (this.isPlayerStaff(player)) return true;
    if (this.isCreativeOrSpectator(player)) return true;
    if (this.isPlayerSoftExempt(player)) return true;
    return false;
  }

  static hasMoveGrace(player, now = Date.now()) {
    if (!player) return false;
    try {
      const propUntil = Number(player.getDynamicProperty?.(MOVE_GRACE_PROP) || 0);
      if (propUntil > now) return true;
    } catch {}
    try {
      if (typeof player.hasTag === "function") {
        for (const tag of MOVE_EXEMPT_TAGS) {
          if (player.hasTag(tag)) return true;
        }
      }
    } catch {}
    const key = playerKey(player);
    return this.isExempt(key, "knockback", now) ||
      this.isExempt(key, "teleport", now) ||
      this.isExempt(key, "move_grace", now);
  }

  static hasBreakGrace(player, now = Date.now()) {
    if (!player) return false;
    try {
      const propUntil = Number(player.getDynamicProperty?.(BREAK_GRACE_PROP) || 0);
      if (propUntil > now) return true;
    } catch {}
    const key = playerKey(player);
    return this.isExempt(key, "break_grace", now);
  }

  static hasCombatGrace(player, now = Date.now()) {
    if (!player) return false;
    try {
      const propUntil = Number(player.getDynamicProperty?.(COMBAT_GRACE_PROP) || 0);
      if (propUntil > now) return true;
    } catch {}
    const key = playerKey(player);
    return this.isExempt(key, "combat_grace", now);
  }

  static clearPlayer(key) {
    this.exemptions.delete(key);
  }
}
