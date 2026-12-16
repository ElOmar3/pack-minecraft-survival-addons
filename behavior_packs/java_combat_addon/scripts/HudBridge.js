// HudBridge.js — Puente HUD desacoplado (Crosshair / ActionBar / Hotbar / Off) con protocolo compartido §f§c§ (java_combat_rp + rgb_xp_bar_rp)

import { HUD_MODES } from "./ConfigStore.js";

// Contrato de prefijos ocultos (códigos de formato válidos en Bedrock: 0 caracteres visibles sin RP)
export const HUD_PREFIX_CROSSHAIR = "§f§c§1§a";
export const HUD_PREFIX_HOTBAR = "§f§c§1§b";
export const HUD_XP_PREFIX = "§f§c§2";
export const HUD_SYNC_EVENT = "fcx:hud_sync";
export const PROP_XP_TOKEN = "fcx_hud_xp_token";
export const PROP_COMBAT_ACTIVE_UNTIL = "fcx_hud_combat_active_until";

export const HUD_STATES = Object.freeze({
  READY: "a",
  CHARGING: "b",
  CRIT_READY: "c",
  SHIELD_BROKEN: "d",
});

/**
 * Construye la señal estructurada invisible para JSON UI (`java_combat_rp`).
 * Formato exacto:
 *   `<prefix>§<stepHex 0..f>§<state a|b|c|d>§r`
 */
export function buildHudSignalPayload(mode, charge, stateCode) {
  const prefix = mode === HUD_MODES.HOTBAR ? HUD_PREFIX_HOTBAR : HUD_PREFIX_CROSSHAIR;
  const clamped = Math.max(0, Math.min(1, Number(charge) || 0));
  const step = Math.max(0, Math.min(15, Math.round(clamped * 15)));
  const hex = step.toString(16);
  const st = stateCode || (clamped >= 0.999 ? HUD_STATES.READY : HUD_STATES.CHARGING);
  return `${prefix}§${hex}§${st}§r`;
}

export function formatActionBarIndicator(charge, shieldDisableTicks = 0, isCritReady = false) {
  if (shieldDisableTicks > 0) {
    const secs = (shieldDisableTicks / 20).toFixed(1);
    return `§c§l✖ ESCUDO ROTO §7(${secs}s)`;
  }
  const clamped = Math.max(0, Math.min(1, Number(charge) || 0));
  const bars = 10;
  const filled = Math.round(clamped * bars);
  const pct = Math.round(clamped * 100);
  const fillColor = clamped >= 0.999 ? (isCritReady ? "§6" : "§a") : clamped > 0.848 ? "§e" : "§c";
  const barStr = `${fillColor}${"|".repeat(filled)}§8${".".repeat(bars - filled)}`;
  const badge = isCritReady && clamped >= 0.999 ? " §6✦" : clamped >= 0.999 ? " §a✔" : "";
  return `§7[${barStr}§7] §f${pct}%${badge}`;
}

export function sanitizeXpToken(raw) {
  if (typeof raw !== "string") return "";
  return raw.startsWith(HUD_XP_PREFIX) ? raw : "";
}

export class HudBridge {
  static states = new Map(); // playerKey -> { lastPayload, lastEmitTick, idleSinceFullTicks, lastMode, lastXpToken }
  static xpTokens = new Map(); // key (player.id / lower(name)) -> token

  static _key(player) {
    return String(player?.id || player?.name || "");
  }

  static setXpToken(playerOrKey, token) {
    const clean = sanitizeXpToken(token);
    if (!playerOrKey) return clean;
    if (typeof playerOrKey === "string") {
      if (clean) this.xpTokens.set(playerOrKey, clean);
      else this.xpTokens.delete(playerOrKey);
      return clean;
    }
    const keys = new Set();
    if (playerOrKey.id) keys.add(String(playerOrKey.id));
    if (playerOrKey.name) keys.add(String(playerOrKey.name).toLowerCase());
    for (const k of keys) {
      if (clean) this.xpTokens.set(k, clean);
      else this.xpTokens.delete(k);
    }
    return clean;
  }

  static handleHudSyncEvent(event) {
    if (!event || event.id !== HUD_SYNC_EVENT) return false;
    // Jamás aceptar sincronización desde jugadores
    if (event.sourceEntity?.typeId === "minecraft:player") return false;
    try {
      const msg = JSON.parse(event.message || "{}");
      if (msg.kind === "xp_token") {
        const clean = sanitizeXpToken(msg.token);
        if (msg.playerId) this.setXpToken(String(msg.playerId), clean);
        if (msg.playerName) this.setXpToken(String(msg.playerName).toLowerCase(), clean);
        return true;
      }
    } catch {}
    return false;
  }

  static getActiveXpToken(player) {
    if (!player) return "";
    // Fuente viva cross-isolate en la entidad del jugador; si existe propiedad explícita ("") se respeta
    try {
      const prop = player.getDynamicProperty?.(PROP_XP_TOKEN);
      if (typeof prop === "string") {
        return sanitizeXpToken(prop);
      }
    } catch {}
    const kId = player.id ? String(player.id) : "";
    const kName = player.name ? String(player.name).toLowerCase() : "";
    if (kId && this.xpTokens.has(kId)) return sanitizeXpToken(this.xpTokens.get(kId));
    if (kName && this.xpTokens.has(kName)) return sanitizeXpToken(this.xpTokens.get(kName));
    return "";
  }

  static _setCombatActiveUntil(player, untilMs) {
    try {
      player?.setDynamicProperty?.(PROP_COMBAT_ACTIVE_UNTIL, untilMs);
    } catch {}
  }

  static updatePlayerHud(player, params, currentTick) {
    if (!player || player.isValid === false) return null;
    const {
      mode = HUD_MODES.CROSSHAIR,
      charge = 1,
      hasTarget = false,
      isCritReady = false,
      shieldDisableTicks = 0,
      cooldownEnabled = true,
    } = params || {};

    const key = this._key(player);
    let st = this.states.get(key);
    if (!st) {
      st = {
        lastPayload: "__HIDDEN__",
        lastEmitTick: -100,
        lastMode: mode,
        lastXpToken: "",
      };
      this.states.set(key, st);
    }

    const xpToken = this.getActiveXpToken(player);

    if (mode === HUD_MODES.OFF || (!cooldownEnabled && shieldDisableTicks <= 0)) {
      this._setCombatActiveUntil(player, 0);
      const hadTitle =
        st.lastPayload &&
        st.lastPayload !== "__HIDDEN__" &&
        (st.lastMode === HUD_MODES.CROSSHAIR || st.lastMode === HUD_MODES.HOTBAR);
      if (hadTitle) {
        try {
          if (xpToken) {
            player.onScreenDisplay?.setTitle(xpToken, { fadeInDuration: 0, stayDuration: 20, fadeOutDuration: 0 });
          } else {
            player.onScreenDisplay?.setTitle("", { fadeInDuration: 0, stayDuration: 1, fadeOutDuration: 0 });
          }
        } catch {}
      }
      st.lastPayload = "__HIDDEN__";
      st.lastMode = mode;
      st.lastXpToken = xpToken;
      return null;
    }

    const isCharging = cooldownEnabled && charge < 0.999;
    const hasShieldAlert = shieldDisableTicks > 0;
    const isTargetReady = cooldownEnabled && !isCharging && Boolean(hasTarget);
    const shouldShowIndicator = hasShieldAlert || isCharging || isTargetReady;

    // En reposo al 100% y sin apuntar a una entidad viva, ocultar indicador de mira de inmediato preservando rgb_xp_bar.
    if (!shouldShowIndicator) {
      this._setCombatActiveUntil(player, 0);
      if (st.lastPayload !== "__HIDDEN__" && (st.lastMode === HUD_MODES.CROSSHAIR || st.lastMode === HUD_MODES.HOTBAR || mode === HUD_MODES.CROSSHAIR || mode === HUD_MODES.HOTBAR)) {
        try {
          if (xpToken) {
            player.onScreenDisplay?.setTitle(xpToken, { fadeInDuration: 0, stayDuration: 20, fadeOutDuration: 0 });
          } else {
            player.onScreenDisplay?.setTitle("", { fadeInDuration: 0, stayDuration: 1, fadeOutDuration: 0 });
          }
        } catch {}
      }
      st.lastPayload = "__HIDDEN__";
      st.lastMode = mode;
      st.lastXpToken = xpToken;
      return null;
    }

    st.lastMode = mode;

    if (mode === HUD_MODES.ACTIONBAR) {
      this._setCombatActiveUntil(player, 0);
      const text = formatActionBarIndicator(charge, shieldDisableTicks, isCritReady);
      if (text !== st.lastPayload || currentTick - st.lastEmitTick >= 4) {
        st.lastPayload = text;
        st.lastEmitTick = currentTick;
        try {
          player.onScreenDisplay?.setActionBar(text);
        } catch {}
      }
      st.lastXpToken = xpToken;
      return text;
    }

    // Crosshair o Hotbar: estados mutuamente excluyentes (d=escudo roto, b=recargando, c=crit listo, a=+ listo)
    let stateCode = HUD_STATES.READY;
    if (hasShieldAlert) stateCode = HUD_STATES.SHIELD_BROKEN;
    else if (isCharging) stateCode = HUD_STATES.CHARGING;
    else if (isCritReady) stateCode = HUD_STATES.CRIT_READY;

    const combatPayload = buildHudSignalPayload(mode, charge, stateCode);
    const fullPayload = xpToken ? `${combatPayload}${xpToken}` : combatPayload;

    this._setCombatActiveUntil(player, Date.now() + 500);
    if (fullPayload !== st.lastPayload || xpToken !== st.lastXpToken || currentTick - st.lastEmitTick >= 4) {
      st.lastPayload = fullPayload;
      st.lastXpToken = xpToken;
      st.lastEmitTick = currentTick;
      try {
        player.onScreenDisplay?.setTitle(fullPayload, {
          fadeInDuration: 0,
          stayDuration: 15,
          fadeOutDuration: 0,
        });
      } catch {}
    }
    return fullPayload;
  }

  static notifyShieldBroken(victim, attacker) {
    try {
      if (victim?.typeId === "minecraft:player") {
        const key = this._key(victim);
        const st = this.states.get(key);
        if (st) {
          st.idleSinceFullTicks = 0;
          st.lastPayload = "";
        }
        const prefs = st?.lastMode;
        if (prefs === HUD_MODES.ACTIONBAR) {
          victim.onScreenDisplay?.setActionBar("§c§l✖ ¡Escudo roto por 5.0s!");
        }
      }
      if (attacker?.typeId === "minecraft:player") {
        attacker.sendMessage?.("§6⚔ §e¡Rompiste el escudo de §f" + (victim?.name || "tu objetivo") + " §epor §c5.0s§e!");
      }
    } catch {}
  }

  static cleanupPlayer(playerOrId) {
    const k = typeof playerOrId === "string" ? playerOrId : this._key(playerOrId);
    if (k) {
      this.states.delete(k);
      this.xpTokens.delete(k.toLowerCase());
      this.xpTokens.delete(k);
    }
  }
}
