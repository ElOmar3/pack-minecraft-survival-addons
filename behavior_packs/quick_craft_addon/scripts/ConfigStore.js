// ConfigStore.js — Configuración global admin de quick_craft_addon persistida en SQLite V3

export const ADDON_ID = "quick_craft_addon";
export const CONFIG_KEY = "quick_craft_config_v1";

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  compress9to1Enabled: true,
  compress4to1Enabled: true,
  decompressEnabled: true,
  quickCraftEnabled: true,
  strictMetadataGuard: true,
  cooldownTicks: 10,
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
  const cd = Number(src.cooldownTicks);
  return {
    enabled: src.enabled !== false,
    compress9to1Enabled: src.compress9to1Enabled !== false,
    compress4to1Enabled: src.compress4to1Enabled !== false,
    decompressEnabled: src.decompressEnabled !== false,
    quickCraftEnabled: src.quickCraftEnabled !== false,
    strictMetadataGuard: src.strictMetadataGuard !== false,
    cooldownTicks: Number.isFinite(cd) ? Math.max(0, Math.min(100, Math.floor(cd))) : DEFAULT_CONFIG.cooldownTicks,
  };
}

export class ConfigStore {
  static _config = { ...DEFAULT_CONFIG };

  static init() {
    this.reload();
    if (typeof globalThis.__sqlite_on_hydrated_v3__ === "function") {
      globalThis.__sqlite_on_hydrated_v3__(ADDON_ID, () => {
        this.reload();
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

  static resetForTests() {
    this._config = { ...DEFAULT_CONFIG };
  }
}
