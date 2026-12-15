// ConfigStore.js — Configuración global admin y preferencias por jugador persistidas en SQLite V3

import { SPEED_MODES, clampSpeed, clampThemeId } from "./Themes.js";

export const ADDON_ID = "rgb_xp_bar_addon";
export const CONFIG_KEY = "rgb_xp_config_v1";
export const PLAYER_PREFS_KEY = "rgb_xp_prefs_v1";

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  defaultThemeId: 1,
  defaultSpeed: SPEED_MODES.NORMAL,
  defaultTintLevel: true,
});

function hasBridge() {
  return (
    typeof globalThis.__sqlite_get_prop_v2__ === "function" &&
    typeof globalThis.__sqlite_set_prop_v2__ === "function"
  );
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

export function sanitizeConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const themeVal = src.defaultThemeId === undefined ? DEFAULT_CONFIG.defaultThemeId : src.defaultThemeId;
  const speedVal = src.defaultSpeed === undefined ? DEFAULT_CONFIG.defaultSpeed : src.defaultSpeed;
  return {
    enabled: src.enabled !== false,
    defaultThemeId: clampThemeId(themeVal),
    defaultSpeed: clampSpeed(speedVal),
    defaultTintLevel: src.defaultTintLevel !== false,
  };
}

export function sanitizePlayerPrefs(raw, cfg = DEFAULT_CONFIG) {
  const base = cfg || DEFAULT_CONFIG;
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    themeId: src.themeId === undefined ? clampThemeId(base.defaultThemeId) : clampThemeId(src.themeId),
    speed: src.speed === undefined ? clampSpeed(base.defaultSpeed) : clampSpeed(src.speed),
    tintLevel: src.tintLevel === undefined ? base.defaultTintLevel !== false : src.tintLevel !== false,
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
    const cfg = this.getConfig();
    const key = this._playerOwnerKey(player);
    if (!key) return sanitizePlayerPrefs(null, cfg);
    if (this._prefsCache.has(key)) return this._prefsCache.get(key);

    let prefs = sanitizePlayerPrefs(null, cfg);
    if (hasBridge()) {
      try {
        const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, player, PLAYER_PREFS_KEY);
        const parsed = readJson(raw, null);
        if (parsed && typeof parsed === "object") {
          prefs = sanitizePlayerPrefs(parsed, cfg);
        }
      } catch {}
    }
    this._prefsCache.set(key, prefs);
    return prefs;
  }

  static setPlayerPrefs(player, patch) {
    const cfg = this.getConfig();
    const key = this._playerOwnerKey(player);
    if (!key) return sanitizePlayerPrefs(null, cfg);
    const current = this.getPlayerPrefs(player);
    const next = sanitizePlayerPrefs({ ...current, ...(patch || {}) }, cfg);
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
