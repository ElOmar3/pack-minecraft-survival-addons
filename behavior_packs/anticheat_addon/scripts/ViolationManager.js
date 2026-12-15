// ViolationManager.js — Sistema VL con decaimiento (-1 cada 30s), modos y registro SQLite V3
import { world, system } from "@minecraft/server";
import { AC_ADDON_ID, AC_LOGS_KEY, AC_MODES, Config } from "./Config.js";
import { ExemptionManager } from "./ExemptionManager.js";
import { playerKey } from "./Identity.js";

const MAX_RECENT_GLOBAL_ALERTS = 50;
const MAX_PERSISTED_ALERTS = 30;
const MAX_PLAYER_DETECTIONS = 20;
const DECAY_INTERVAL_MS = 30000;

function escapeKickArg(value) {
  return String(value || "").replace(/["\\]/g, "").replace(/[\r\n]+/g, " ");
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

export class ViolationManager {
  static violations = new Map(); // key -> { score, lastUpdate, name }
  static recentDetections = new Map(); // key | xuid:X -> []
  static globalAlerts = []; // últimas 50 alertas globales
  static totalAlertsCount = 0;
  static alertCooldowns = new Map(); // `${key}:${detector}` -> timestamp
  static logsDirty = false;
  static logsFlushRunId = undefined;
  static kickCooldown = new Map(); // key -> timestamp

  static initPersistence() {
    if (typeof globalThis.__sqlite_on_hydrated_v3__ === "function") {
      globalThis.__sqlite_on_hydrated_v3__(AC_ADDON_ID, () => {
        this.loadLogsFromSqlite();
      });
    } else {
      this.loadLogsFromSqlite();
    }
  }

  static loadLogsFromSqlite() {
    if (typeof globalThis.__sqlite_get_prop_v2__ !== "function") return;
    try {
      const raw = globalThis.__sqlite_get_prop_v2__(AC_ADDON_ID, "world", AC_LOGS_KEY);
      const parsed = typeof globalThis.__sqlite_read_json_v3__ === "function"
        ? globalThis.__sqlite_read_json_v3__(raw, [])
        : (typeof raw === "string" ? JSON.parse(raw) : raw);
      if (Array.isArray(parsed)) {
        this.globalAlerts = parsed.slice(-MAX_RECENT_GLOBAL_ALERTS);
        this.totalAlertsCount = Math.max(this.totalAlertsCount, this.globalAlerts.length);
      }
    } catch {}
  }

  static scheduleLogsPersist() {
    if (typeof globalThis.__sqlite_set_prop_v2__ !== "function") return;
    this.logsDirty = true;
    if (this.logsFlushRunId !== undefined) return;
    this.logsFlushRunId = system.runTimeout(() => {
      this.logsFlushRunId = undefined;
      if (!this.logsDirty || !isBridgeReady()) return;
      this.logsDirty = false;
      try {
        globalThis.__sqlite_set_prop_v2__(
          AC_ADDON_ID,
          "world",
          AC_LOGS_KEY,
          this.globalAlerts.slice(-MAX_PERSISTED_ALERTS)
        );
      } catch {}
    }, 100);
  }

  static _computeDecayedScore(entry, now = Date.now()) {
    if (!entry) return 0;
    const elapsedMs = Math.max(0, now - Number(entry.lastUpdate || now));
    const decay = (elapsedMs / DECAY_INTERVAL_MS) * Config.violations.decayPer30s;
    return Math.max(0, Number(entry.score || 0) - decay);
  }

  static getScore(key, now = Date.now()) {
    const entry = this.violations.get(key);
    if (!entry) return 0;
    return this._computeDecayedScore(entry, now);
  }

  static addViolation(player, detector, observed, expected, vlWeight = 2, context = {}, opts = {}) {
    if (!player) return "none";
    const now = Number(opts.now ?? Date.now());
    const key = playerKey(player);
    if (!key) return "none";

    // Exención estricta: staff/creative/spectator jamás reciben VL ni sanciones
    if (!opts.bypassExemptCheck && ExemptionManager.isPlayerExempt(player)) {
      return "none";
    }

    const prevEntry = this.violations.get(key);
    const decayed = this._computeDecayedScore(prevEntry, now);
    const nextVl = Math.min(Config.violations.maxVl, decayed + Math.max(0, Number(vlWeight) || 0));

    this.violations.set(key, {
      score: nextVl,
      lastUpdate: now,
      name: player.name || prevEntry?.name || key,
    });

    const passiveOnly = Boolean(opts.passiveOnly);
    const mode = Config.getMode();
    const kickThreshold = Config.getKickThreshold();

    let action = "log";
    if (!passiveOnly && mode !== AC_MODES.MONITOR) {
      if (nextVl >= kickThreshold) {
        action = "punish";
      } else if (nextVl >= 4) {
        action = "rollback";
      } else {
        action = "warn";
      }
    }

    const entry = {
      timestamp: now,
      player: player.name || key,
      key,
      detector,
      vl: Number(nextVl.toFixed(2)),
      score: Number(nextVl.toFixed(2)),
      observed,
      expected,
      action,
      detail: opts.detail || this._formatDetail(observed, expected, context),
      context,
    };

    const recent = this.recentDetections.get(key) || [];
    recent.push(entry);
    if (recent.length > MAX_PLAYER_DETECTIONS) recent.shift();
    this.recentDetections.set(key, recent);

    const xuid = String(player.xuid || "").trim();
    if (xuid) {
      const xuidKey = `xuid:${xuid}`;
      const persisted = this.recentDetections.get(xuidKey) || [];
      persisted.push(entry);
      if (persisted.length > MAX_PLAYER_DETECTIONS) persisted.shift();
      this.recentDetections.set(xuidKey, persisted);
    }

    this.globalAlerts.push(entry);
    if (this.globalAlerts.length > MAX_RECENT_GLOBAL_ALERTS) {
      this.globalAlerts.shift();
    }
    this.totalAlertsCount++;
    this.scheduleLogsPersist();

    if (!opts.silentStaffAlert) {
      this.notifyStaff(player, entry, now);
    }

    if (action === "punish" && !opts.skipKick) {
      this.executeKick(player, detector, nextVl, now);
    }

    return action;
  }

  static _formatDetail(observed, expected, context = {}) {
    if (context && typeof context.summary === "string" && context.summary) {
      return context.summary;
    }
    const obsStr = typeof observed === "number" ? Number(observed.toFixed(2)) : String(observed);
    const expStr = typeof expected === "number" ? Number(expected.toFixed(2)) : String(expected);
    return `obs:${obsStr} esp:${expStr}`;
  }

  static notifyStaff(suspectPlayer, entry, now = Date.now()) {
    const cdKey = `${entry.key}:${entry.detector}`;
    const lastSent = this.alertCooldowns.get(cdKey);
    if (lastSent !== undefined && now - lastSent < Config.violations.alertCooldownMs) return;
    this.alertCooldowns.set(cdKey, now);

    const modeTag = Config.getMode() === AC_MODES.MONITOR ? "§7[MONITOR]" : `§c[${entry.action.toUpperCase()}]`;
    const msg = `§4§l[AC] §c${suspectPlayer.name} §7(${entry.detector}) ${modeTag} §eVL:${entry.vl} §8(${entry.detail})`;
    const actionBar = `§4§l[AC] §c${suspectPlayer.name} §e${entry.detector} §7VL:${entry.vl}`;

    try {
      for (const p of world.getAllPlayers()) {
        if (!Boolean(p?.isValid)) continue;
        if (!ExemptionManager.isPlayerStaff(p)) continue;
        try { p.sendMessage(msg); } catch {}
        try { p.onScreenDisplay?.setActionBar(actionBar); } catch {}
        if (entry.vl >= 8) {
          try { p.playSound?.("note.pling", { pitch: 1.8, volume: 0.7 }); } catch {}
        }
      }
    } catch {}
  }

  static executeKick(player, detector, vl, now = Date.now()) {
    if (!player || player.isValid === false) return false;
    if (ExemptionManager.isPlayerExempt(player)) return false;
    if (typeof player.dimension?.runCommand !== "function") return false;
    const key = playerKey(player);
    const lastKick = this.kickCooldown.get(key);
    if (lastKick !== undefined && now - lastKick < 5000) return false;
    this.kickCooldown.set(key, now);

    const escapedName = escapeKickArg(player.name);
    const escapedDetector = escapeKickArg(detector);
    try {
      player.dimension.runCommand(
        `kick "${escapedName}" §c[Server Integrity] Actividad anómala confirmada (${escapedDetector}, VL ${Math.floor(vl)}).`
      );
      return true;
    } catch {
      return false;
    }
  }

  static getRecentAlerts(limit = 15) {
    return this.globalAlerts.slice(-Math.max(1, limit)).reverse();
  }

  static getAllActiveViolations() {
    const now = Date.now();
    const list = [];
    for (const [key, entry] of this.violations.entries()) {
      const vl = this._computeDecayedScore(entry, now);
      if (vl > 0.05) {
        list.push({ key, name: entry.name || key, vl: Number(vl.toFixed(2)) });
      }
    }
    return list.sort((a, b) => b.vl - a.vl);
  }

  static getRecentDetections(key, xuid = "") {
    const live = this.recentDetections.get(key) || [];
    const persisted = xuid ? (this.recentDetections.get(`xuid:${xuid}`) || []) : [];
    return live.length >= persisted.length ? live : persisted;
  }

  static clearPlayer(key) {
    this.violations.delete(key);
    this.recentDetections.delete(key);
    this.kickCooldown.delete(key);
    const prefix = `${key}:`;
    for (const cdKey of this.alertCooldowns.keys()) {
      if (cdKey.startsWith(prefix)) this.alertCooldowns.delete(cdKey);
    }
  }
}
