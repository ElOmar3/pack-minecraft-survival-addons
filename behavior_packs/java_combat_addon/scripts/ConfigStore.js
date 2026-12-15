// ConfigStore.js — Configuración global admin y preferencias por jugador persistidas en SQLite V3

export const ADDON_ID = "java_combat_addon";
export const CONFIG_KEY = "java_combat_config_v1";
export const PLAYER_PREFS_KEY = "java_combat_prefs_v1";

export const HUD_MODES = Object.freeze({
  CROSSHAIR: "crosshair",
  ACTIONBAR: "actionbar",
  HOTBAR: "hotbar",
  OFF: "off",
});

export const VALID_HUD_MODES = new Set(Object.values(HUD_MODES));

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  cooldownEnabled: true,
  rebalanceDamage: true,
  criticalsEnabled: true,
  sweepEnabled: true,
  shieldBreakEnabled: true,
  saturationRegenEnabled: true,
  debugMode: false,
});

export const DEFAULT_PLAYER_PREFS = Object.freeze({
  hudMode: HUD_MODES.CROSSHAIR,
  soundsEnabled: true,
});

function hasBridge() {
  return typeof globalThis.__sqlite_get_prop_v2__ === "function" &&
    typeof globalThis.__sqlite_set_prop_v2__ === "function";
}

function readJson(raw, fallback) {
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

function sanitizeConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    enabled: src.enabled !== false,
    cooldownEnabled: src.cooldownEnabled !== false,
    rebalanceDamage: src.rebalanceDamage !== false,
    criticalsEnabled: src.criticalsEnabled !== false,
    sweepEnabled: src.sweepEnabled !== false,
    shieldBreakEnabled: src.shieldBreakEnabled !== false,
    saturationRegenEnabled: src.saturationRegenEnabled !== false,
    debugMode: src.debugMode === true,
  };
}

function sanitizePlayerPrefs(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const mode = String(src.hudMode || HUD_MODES.CROSSHAIR).toLowerCase();
  return {
    hudMode: VALID_HUD_MODES.has(mode) ? mode : HUD_MODES.CROSSHAIR,
    soundsEnabled: src.soundsEnabled !== false,
  };
}

export class ConfigStore {
  static _config = { ...DEFAULT_CONFIG };
  static _prefsCache = new Map(); // playerKey -> prefs

  static init() {
    this.reload();
    if (typeof globalThis.__sqlite_on_hydrated_v3__ === "function") {
      globalThis.__sqlite_on_hydrated_v3__(ADDON_ID, () => {
        this.reload();
        this._prefsCache.clear();
      });
    }
  }

  static reload() {
    if (!hasBridge()) return this._config;
    try {
      const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, "world", CONFIG_KEY);
      const parsed = readJson(raw, null);
      if (parsed && typeof parsed === "object") {
        this._config = sanitizeConfig(parsed);
      }
    } catch {}
    return this._config;
  }

  static getConfig() {
    return this._config;
  }

  static updateConfig(patch, opts = {}) {
    this._config = sanitizeConfig({ ...this._config, ...(patch || {}) });
    if (hasBridge()) {
      try {
        globalThis.__sqlite_set_prop_v2__(ADDON_ID, "world", CONFIG_KEY, this._config, {
          immediate: opts.immediate !== false,
        });
      } catch {}
    }
    return this._config;
  }

  static _playerOwnerKey(player) {
    if (!player) return "";
    if (typeof player === "string") return player.trim().toLowerCase();
    return String(player.name || player.id || "").trim().toLowerCase();
  }

  static getPlayerPrefs(player) {
    const key = this._playerOwnerKey(player);
    if (!key) return { ...DEFAULT_PLAYER_PREFS };
    if (this._prefsCache.has(key)) return this._prefsCache.get(key);

    let prefs = { ...DEFAULT_PLAYER_PREFS };
    if (hasBridge()) {
      try {
        const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, player, PLAYER_PREFS_KEY);
        const parsed = readJson(raw, null);
        if (parsed && typeof parsed === "object") {
          prefs = sanitizePlayerPrefs(parsed);
        }
      } catch {}
    }
    this._prefsCache.set(key, prefs);
    return prefs;
  }

  static setPlayerPrefs(player, patch) {
    const key = this._playerOwnerKey(player);
    if (!key) return { ...DEFAULT_PLAYER_PREFS };
    const next = sanitizePlayerPrefs({ ...this.getPlayerPrefs(player), ...(patch || {}) });
    this._prefsCache.set(key, next);
    if (hasBridge()) {
      try {
        globalThis.__sqlite_set_prop_v2__(ADDON_ID, player, PLAYER_PREFS_KEY, next, { immediate: true });
      } catch {}
    }
    return next;
  }

  static clearPlayerCache(player) {
    const key = this._playerOwnerKey(player);
    if (key) this._prefsCache.delete(key);
  }
}
