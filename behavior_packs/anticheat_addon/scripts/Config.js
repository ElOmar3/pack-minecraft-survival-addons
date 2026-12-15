// Config.js — Configuración dinámica y persistencia SQLite V3 para Anticheat V2

export const AC_ADDON_ID = "anticheat_addon";
export const AC_CONFIG_KEY = "ac_v2_config";
export const AC_LOGS_KEY = "ac_v2_logs";

export const AC_MODES = Object.freeze({
  MONITOR: "MONITOR",
  BALANCEADO: "BALANCEADO",
  ESTRICTO: "ESTRICTO",
});

export const MODULE_KEYS = Object.freeze([
  "combat",
  "movement",
  "blocks",
  "inventory",
  "xray",
  "chat",
]);

export const MODULE_LABELS = Object.freeze({
  combat: "Combate (Reach / KillAura / CPS)",
  movement: "Movimiento (Speed / Fly / AirJump)",
  blocks: "Bloques (Nuker / Scaffold)",
  inventory: "Inventario (Ilegales / 32k / Stacks)",
  xray: "Anti-XRay Pasivo (Alertas)",
  chat: "Anti-Spam / Anti-Flood",
});

function hasBridge() {
  return typeof globalThis.__sqlite_get_prop_v2__ === "function" &&
    typeof globalThis.__sqlite_set_prop_v2__ === "function";
}

function isBridgeReady() {
  if (typeof globalThis.__sqlite_is_hydrated_v3__ === "function") {
    if (globalThis.__sqlite_is_hydrated_v3__(AC_ADDON_ID)) return true;
  }
  if (typeof globalThis.__sqlite_is_ready_v3__ === "function") {
    return globalThis.__sqlite_is_ready_v3__(AC_ADDON_ID);
  }
  return true;
}

export const Config = {
  enabled: true,
  mode: AC_MODES.BALANCEADO,
  modules: {
    combat: true,
    movement: true,
    blocks: true,
    inventory: true,
    xray: true,
    chat: true,
  },
  // Propiedades compatibles con tests existentes
  movement: {
    enabled: true,
    sampleIntervalTicks: 5,
    baseMaxSpeedBps: 9.5,
    speedEffectBonusBps: 2.2,
    jumpEffectHorizontalBps: 0.6,
    iceSpeedMultiplier: 2.4,
    speedStreakThreshold: 3,
    baseMaxAirMs: 1600,
    jumpAirBonusMs: 450,
    flyStreakThreshold: 2,
    implicitTeleportDist: 35.0,
  },
  combat: {
    enabled: true,
    maxReachBlocks: 4.8,
    maxCps: 19,
    minAngleDot: 0.35,
    minAngleCheckDist: 1.6,
    angleStreakThreshold: 3,
  },
  blocks: {
    enabled: true,
    baseMaxBreaksPerSec: 12,
    strictMaxBreaksPerSec: 10,
    efficiencyBonusPerLevel: 2,
    hasteBonusPerLevel: 4,
    scaffoldMaxPlaceDist: 7.5,
    scaffoldUpwardViewY: 0.15,
    scaffoldFastSpeedBps: 5.8,
  },
  inventory: {
    enabled: true,
    roundRobinIntervalTicks: 20,
    playersPerBatch: 2,
    cleanForbidden: true,
    sanitizeInvalidStacks: true,
    correctEnchants: true,
  },
  xray: {
    enabled: true,
    windowMs: 5 * 60 * 1000,
    minValuableOres: 14,
    minTotalSamples: 20,
    minRatio: 0.18,
    alertCooldownMs: 120 * 1000,
  },
  chat: {
    enabled: true,
    windowMs: 3000,
    maxActionsPerWindow: 6,
    maxRepeats: 3,
    maxInteractionsPerSec: 20,
    maxScriptEventsPer2s: 8,
  },
  performance: {
    lagSpikeThresholdMs: 90,
    pauseTicksOnSpike: 20,
    tpsWindowSamples: 100,
  },
  violations: {
    decayPer30s: 1,
    maxVl: 100,
    kickThresholdBalanced: 15,
    kickThresholdStrict: 10,
    alertCooldownMs: 4000,
  },

  _hydratedApplied: false,

  syncLegacyFlags() {
    this.movement.enabled = Boolean(this.modules.movement);
    this.combat.enabled = Boolean(this.modules.combat);
    this.inventory.enabled = Boolean(this.modules.inventory);
  },

  getMode() {
    return this.mode;
  },

  setMode(nextMode, persist = true) {
    const normalized = String(nextMode || "").toUpperCase();
    if (!AC_MODES[normalized]) return false;
    this.mode = AC_MODES[normalized];
    if (persist) this.saveToSqlite();
    return true;
  },

  isModuleEnabled(moduleKey) {
    if (!this.enabled) return false;
    return Boolean(this.modules[moduleKey]);
  },

  setModuleEnabled(moduleKey, value, persist = true) {
    if (!MODULE_KEYS.includes(moduleKey)) return false;
    this.modules[moduleKey] = Boolean(value);
    this.syncLegacyFlags();
    if (persist) this.saveToSqlite();
    return true;
  },

  getKickThreshold() {
    if (this.mode === AC_MODES.MONITOR) return Infinity;
    if (this.mode === AC_MODES.ESTRICTO) return this.violations.kickThresholdStrict;
    return this.violations.kickThresholdBalanced;
  },

  isPunitiveMode() {
    return this.mode === AC_MODES.BALANCEADO || this.mode === AC_MODES.ESTRICTO;
  },

  loadFromSqlite() {
    if (!hasBridge()) return false;
    try {
      const raw = globalThis.__sqlite_get_prop_v2__(AC_ADDON_ID, "world", AC_CONFIG_KEY);
      const parsed = typeof globalThis.__sqlite_read_json_v3__ === "function"
        ? globalThis.__sqlite_read_json_v3__(raw, null)
        : (typeof raw === "string" ? JSON.parse(raw) : raw);
      if (!parsed || typeof parsed !== "object") return false;
      if (parsed.mode && AC_MODES[String(parsed.mode).toUpperCase()]) {
        this.mode = AC_MODES[String(parsed.mode).toUpperCase()];
      }
      if (parsed.modules && typeof parsed.modules === "object") {
        for (const key of MODULE_KEYS) {
          if (typeof parsed.modules[key] === "boolean") {
            this.modules[key] = parsed.modules[key];
          }
        }
      }
      this.syncLegacyFlags();
      this._hydratedApplied = true;
      return true;
    } catch {
      return false;
    }
  },

  saveToSqlite() {
    if (!hasBridge()) return false;
    if (!isBridgeReady()) return false;
    try {
      globalThis.__sqlite_set_prop_v2__(
        AC_ADDON_ID,
        "world",
        AC_CONFIG_KEY,
        {
          mode: this.mode,
          modules: { ...this.modules },
          updatedAt: Date.now(),
        },
        { immediate: true }
      );
      return true;
    } catch {
      return false;
    }
  },

  initPersistence() {
    if (typeof globalThis.__sqlite_on_hydrated_v3__ === "function") {
      globalThis.__sqlite_on_hydrated_v3__(AC_ADDON_ID, () => {
        this.loadFromSqlite();
      });
    } else {
      this.loadFromSqlite();
    }
  },
};
