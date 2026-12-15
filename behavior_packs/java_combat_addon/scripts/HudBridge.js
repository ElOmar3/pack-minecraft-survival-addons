// HudBridge.js — Puente HUD desacoplado (Crosshair / ActionBar / Hotbar / Off) preparado para java_combat_rp

import { HUD_MODES } from "./ConfigStore.js";

// Contrato de prefijos ocultos (códigos de formato válidos en Bedrock: 0 caracteres visibles sin RP)
export const HUD_PREFIX_CROSSHAIR = "§f§c§1§a";
export const HUD_PREFIX_HOTBAR = "§f§c§1§b";

export const HUD_STATES = Object.freeze({
  READY: "a",
  CHARGING: "b",
  CRIT_READY: "c",
  SHIELD_BROKEN: "d",
});

/**
 * Construye la señal estructurada invisible para JSON UI (`java_combat_rp` Paso 2).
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

export class HudBridge {
  static states = new Map(); // playerId -> { lastPayload, lastEmitTick, idleSinceFullTicks, lastMode }

  static _key(player) {
    return String(player?.id || player?.name || "");
  }

  static updatePlayerHud(player, params, currentTick) {
    if (!player || player.isValid === false) return null;
    const {
      mode = HUD_MODES.CROSSHAIR,
      charge = 1,
      isCritReady = false,
      shieldDisableTicks = 0,
      cooldownEnabled = true,
    } = params || {};

    const key = this._key(player);
    let st = this.states.get(key);
    if (!st) {
      st = { lastPayload: "__HIDDEN__", lastEmitTick: -100, idleSinceFullTicks: 100, lastMode: mode };
      this.states.set(key, st);
    }

    if (mode === HUD_MODES.OFF || (!cooldownEnabled && shieldDisableTicks <= 0)) {
      if (st.lastPayload && (st.lastMode === HUD_MODES.CROSSHAIR || st.lastMode === HUD_MODES.HOTBAR)) {
        try {
          player.onScreenDisplay?.setTitle("", { fadeInDuration: 0, stayDuration: 1, fadeOutDuration: 0 });
        } catch {}
      }
      st.lastPayload = "";
      st.lastMode = mode;
      return null;
    }

    const isCharging = cooldownEnabled && charge < 0.999;
    const hasShieldAlert = shieldDisableTicks > 0;
    if (isCharging || hasShieldAlert) {
      st.idleSinceFullTicks = 0;
    } else {
      st.idleSinceFullTicks++;
    }

    // No pisar actionbar de otros addons ni emitir títulos innecesarios tras permanecer inactivo al 100%
    if (st.idleSinceFullTicks > 15 && st.lastMode === mode) {
      if (st.lastPayload !== "__HIDDEN__" && (mode === HUD_MODES.CROSSHAIR || mode === HUD_MODES.HOTBAR)) {
        st.lastPayload = "__HIDDEN__";
        try {
          player.onScreenDisplay?.setTitle("", { fadeInDuration: 0, stayDuration: 1, fadeOutDuration: 0 });
        } catch {}
      }
      return null;
    }

    st.lastMode = mode;

    if (mode === HUD_MODES.ACTIONBAR) {
      const text = formatActionBarIndicator(charge, shieldDisableTicks, isCritReady);
      if (text !== st.lastPayload || currentTick - st.lastEmitTick >= 4) {
        st.lastPayload = text;
        st.lastEmitTick = currentTick;
        try {
          player.onScreenDisplay?.setActionBar(text);
        } catch {}
      }
      return text;
    }

    // Crosshair o Hotbar: señal JSON UI invisible vía title (sin tocar actionBar)
    let stateCode = HUD_STATES.READY;
    if (hasShieldAlert) stateCode = HUD_STATES.SHIELD_BROKEN;
    else if (isCharging) stateCode = HUD_STATES.CHARGING;
    else if (isCritReady) stateCode = HUD_STATES.CRIT_READY;

    const payload = buildHudSignalPayload(mode, charge, stateCode);
    if (payload !== st.lastPayload || currentTick - st.lastEmitTick >= 4) {
      st.lastPayload = payload;
      st.lastEmitTick = currentTick;
      try {
        player.onScreenDisplay?.setTitle(payload, {
          fadeInDuration: 0,
          stayDuration: 10,
          fadeOutDuration: 0,
        });
      } catch {}
    }
    return payload;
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
    if (k) this.states.delete(k);
  }
}
