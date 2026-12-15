// XpBarHud.js — Emisor y multiplexor sin conflictos con java_combat_addon mediante protocolo §f§c§

import { system } from "@minecraft/server";
import { buildXpToken } from "./Themes.js";

export const HUD_SYNC_EVENT = "fcx:hud_sync";
export const PROP_XP_TOKEN = "fcx_hud_xp_token";
export const PROP_COMBAT_ACTIVE_UNTIL = "fcx_hud_combat_active_until";
export const PROP_SERVER_TITLE_UNTIL = "fcx_hud_server_title_until";

export const REFRESH_INTERVAL_TICKS = 10;
export const TITLE_STAY_TICKS = 20;

export function isPlayerInNonXpGameMode(player) {
  let gm = "";
  try {
    gm = String(player?.getGameMode?.() ?? "").toLowerCase();
  } catch {}
  return gm === "creative" || gm === "spectator";
}

export class XpBarHud {
  static states = new Map(); // key -> { lastToken, lastEmitTick, lastStandalone, localCombatUntilMs, localServerTitleUntilMs }

  static _key(player) {
    return String(player?.id || player?.name || "");
  }

  static _getState(player) {
    const key = this._key(player);
    if (!key) return null;
    let st = this.states.get(key);
    if (!st) {
      st = {
        lastToken: "",
        lastEmitTick: -100,
        lastStandalone: false,
        localCombatUntilMs: 0,
        localServerTitleUntilMs: 0,
      };
      this.states.set(key, st);
    }
    return st;
  }

  static syncPlayerToken(player, config, prefs) {
    if (!player || player.isValid === false) return "";
    const hideByMode = isPlayerInNonXpGameMode(player);
    const token = hideByMode
      ? ""
      : buildXpToken(prefs?.themeId, prefs?.speed, prefs?.tintLevel, config?.enabled !== false);
    const st = this._getState(player);
    let currentProp = null;
    try {
      currentProp = player.getDynamicProperty?.(PROP_XP_TOKEN);
    } catch {}

    if (currentProp !== token || (st && st.lastToken !== token)) {
      try {
        player.setDynamicProperty?.(PROP_XP_TOKEN, token);
      } catch {}
      try {
        system?.sendScriptEvent?.(
          HUD_SYNC_EVENT,
          JSON.stringify({
            kind: "xp_token",
            playerId: player.id || "",
            playerName: player.name || "",
            token,
          })
        );
      } catch {}
    }
    return token;
  }

  static isCombatHudActive(player, nowMs = Date.now()) {
    if (!player) return false;
    try {
      const propUntil = Number(player.getDynamicProperty?.(PROP_COMBAT_ACTIVE_UNTIL) || 0);
      if (propUntil > nowMs) return true;
    } catch {}
    const st = this.states.get(this._key(player));
    return Boolean(st && st.localCombatUntilMs > nowMs);
  }

  static isServerTitleActive(player, nowMs = Date.now()) {
    if (!player) return false;
    try {
      const propUntil = Number(player.getDynamicProperty?.(PROP_SERVER_TITLE_UNTIL) || 0);
      if (propUntil > nowMs) return true;
    } catch {}
    const st = this.states.get(this._key(player));
    return Boolean(st && st.localServerTitleUntilMs > nowMs);
  }

  static markServerTitleWindow(player, durationMs = 4000, nowMs = Date.now()) {
    if (!player) return;
    const until = nowMs + Math.max(0, Number(durationMs) || 0);
    const st = this._getState(player);
    if (st && until > st.localServerTitleUntilMs) st.localServerTitleUntilMs = until;
    try {
      const prev = Number(player.getDynamicProperty?.(PROP_SERVER_TITLE_UNTIL) || 0);
      if (until > prev) player.setDynamicProperty?.(PROP_SERVER_TITLE_UNTIL, until);
    } catch {}
  }

  static handleHudSyncEvent(event, worldRef, nowMs = Date.now()) {
    if (!event || event.id !== HUD_SYNC_EVENT) return false;
    if (event.sourceEntity?.typeId === "minecraft:player") return false;
    try {
      const msg = JSON.parse(event.message || "{}");
      if (msg.kind === "server_title") {
        const durationMs = Math.max(500, Math.min(30000, Number(msg.durationMs) || 4000));
        const targetName = String(msg.playerName || msg.player || "").toLowerCase();
        const players = worldRef?.getAllPlayers?.() || [];
        for (const p of players) {
          if (!targetName || String(p?.name || "").toLowerCase() === targetName || String(p?.id || "") === String(msg.playerId || "")) {
            this.markServerTitleWindow(p, durationMs, nowMs);
          }
        }
        return true;
      }
      if (msg.kind === "combat_state") {
        const untilMs = Number(msg.activeUntilMs) || 0;
        const players = worldRef?.getAllPlayers?.() || [];
        for (const p of players) {
          if (String(p?.id || "") === String(msg.playerId || "") || String(p?.name || "").toLowerCase() === String(msg.playerName || "").toLowerCase()) {
            const st = this._getState(p);
            if (st) st.localCombatUntilMs = untilMs;
          }
        }
        return true;
      }
    } catch {}
    return false;
  }

  static tickPlayer(player, config, prefs, currentTick, nowMs = Date.now()) {
    if (!player || player.isValid === false) return null;
    const st = this._getState(player);
    if (!st) return null;

    const token = this.syncPlayerToken(player, config, prefs);
    const combatActive = this.isCombatHudActive(player, nowMs);
    const serverTitleActive = this.isServerTitleActive(player, nowMs);

    if (!token) {
      // Modo Vanilla / Desactivado: limpiar solo en transición y solo si Combate Java no está activo
      if (st.lastStandalone && !combatActive && !serverTitleActive) {
        try {
          player.onScreenDisplay?.setTitle("", { fadeInDuration: 0, stayDuration: 1, fadeOutDuration: 0 });
        } catch {}
      }
      st.lastToken = "";
      st.lastStandalone = false;
      return "";
    }

    if (combatActive) {
      // Combate Java activo: HudBridge ya multiplexa combatPayload + token
      st.lastToken = token;
      st.lastStandalone = false;
      return token;
    }

    if (serverTitleActive) {
      // Un título real del servidor se está mostrando: ceder pantalla sin interrumpirlo
      st.lastToken = token;
      st.lastStandalone = false;
      return null;
    }

    const tokenChanged = st.lastToken !== token;
    const dueRefresh = currentTick - st.lastEmitTick >= REFRESH_INTERVAL_TICKS;
    if (tokenChanged || dueRefresh || !st.lastStandalone) {
      st.lastToken = token;
      st.lastEmitTick = currentTick;
      st.lastStandalone = true;
      try {
        player.onScreenDisplay?.setTitle(token, {
          fadeInDuration: 0,
          stayDuration: TITLE_STAY_TICKS,
          fadeOutDuration: 0,
        });
      } catch {}
    }

    return token;
  }

  static cleanupPlayer(playerOrId) {
    const k = typeof playerOrId === "string" ? playerOrId : this._key(playerOrId);
    if (k) this.states.delete(k);
  }
}
