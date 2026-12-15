// Core.js — Orquestador ligero Anticheat V2 (auto-pausa TPS, muestreo 5t, round-robin 20t y enforcement de bans)
import { ErrorReporter } from "./ErrorReporter.js";
import { world, system } from "@minecraft/server";
import { AC_ADDON_ID, Config } from "./Config.js";
import { ExemptionManager } from "./ExemptionManager.js";
import { PerformanceMonitor } from "./PerformanceMonitor.js";
import { ViolationManager } from "./ViolationManager.js";
import { MovementAnalyzer } from "./MovementAnalyzer.js";
import { CombatAnalyzer } from "./CombatAnalyzer.js";
import { BlockAnalyzer } from "./BlockAnalyzer.js";
import { InventoryAnalyzer } from "./InventoryAnalyzer.js";
import { XRayMonitor } from "./XRayMonitor.js";
import { AntiFloodGuard } from "./AntiFloodGuard.js";
import { rememberPlayer, sessionForPlayerId, keyForPlayerName, forgetPlayer } from "./Identity.js";

const COMBAT_LOG_TEMP_BAN_MS = 10 * 60 * 1000;
const BAN_SWEEP_INTERVAL_TICKS = 100;

function normalizePlayerName(name) {
  return String(name || "").trim().toLowerCase();
}

function loadBans() {
  try {
    const raw = globalThis.__sqlite_get_prop_v2__?.(AC_ADDON_ID, "world", "bans_db");
    const bans = typeof globalThis.__sqlite_read_json_v3__ === "function"
      ? globalThis.__sqlite_read_json_v3__(raw, [])
      : (typeof raw === "string" ? JSON.parse(raw) : raw);
    if (!Array.isArray(bans)) return [];
    const now = Date.now();
    return bans.filter((entry) => {
      const expiresAt = Number(entry?.expiresAt || 0);
      return expiresAt <= 0 || expiresAt > now;
    });
  } catch {
    return [];
  }
}

function saveBans(bans) {
  try {
    globalThis.__sqlite_set_prop_v2__?.(AC_ADDON_ID, "world", "bans_db", bans);
  } catch (e) {
    ErrorReporter.report(e, { addonId: AC_ADDON_ID, moduleId: "Core.js", operation: "saveBans", category: "runtime" });
  }
}

function applyCombatLogTempBan(playerName, reason, playerXuid = "") {
  const normalizedName = normalizePlayerName(playerName);
  const normalizedXuid = String(playerXuid || "").trim();
  if (!normalizedName && !normalizedXuid) return;

  const bans = loadBans();
  const expiresAt = Date.now() + COMBAT_LOG_TEMP_BAN_MS;
  const existing = bans.find((entry) => {
    const entryXuid = String(entry?.xuid || "").trim();
    if (normalizedXuid && entryXuid) return entryXuid === normalizedXuid;
    return normalizePlayerName(entry?.nameLower || entry?.name) === normalizedName;
  });

  if (existing) {
    existing.name = existing.name || playerName;
    existing.nameLower = normalizedName;
    if (normalizedXuid) existing.xuid = normalizedXuid;
    existing.reason = reason;
    existing.by = "Server Integrity";
    existing.createdAt = Date.now();
    existing.expiresAt = expiresAt;
    existing.date = new Date().toLocaleString("es-ES");
  } else {
    bans.push({
      name: playerName,
      nameLower: normalizedName,
      xuid: normalizedXuid,
      reason,
      by: "Server Integrity",
      createdAt: Date.now(),
      expiresAt,
      date: new Date().toLocaleString("es-ES"),
    });
  }

  saveBans(bans);
}

function findActiveBanForPlayer(player) {
  if (!player) return undefined;
  const xuid = String(player.xuid || "").trim();
  const nameLower = normalizePlayerName(player.name);
  return loadBans().find((entry) => {
    const entryXuid = String(entry?.xuid || "").trim();
    if (xuid && entryXuid) return entryXuid === xuid;
    return normalizePlayerName(entry?.nameLower || entry?.name) === nameLower;
  });
}

function escapeKickArg(value) {
  return String(value || "").replace(/["\\]/g, "").replace(/[\r\n]+/g, " ");
}

function kickBannedPlayer(player, banEntry) {
  if (!player || !banEntry) return false;
  const expiresAt = Number(banEntry.expiresAt || 0);
  const temporaryLabel = expiresAt > Date.now()
    ? `temporalmente hasta ${new Date(expiresAt).toLocaleString("es-ES")}`
    : "permanentemente";
  const escapedName = escapeKickArg(player.name);
  const escapedReason = escapeKickArg(banEntry.reason || "Baneado por Server Integrity.");
  try {
    player.dimension.runCommand(`kick "${escapedName}" §cHas sido baneado ${temporaryLabel} del servidor. §eMotivo: ${escapedReason}`);
    return true;
  } catch (e) {
    ErrorReporter.report(e, { addonId: AC_ADDON_ID, moduleId: "Core.js", operation: "kickBannedPlayer", category: "runtime" });
    return false;
  }
}

function enforceBans() {
  for (const player of world.getAllPlayers()) {
    try {
      if (!Boolean(player?.isValid)) continue;
      const banEntry = findActiveBanForPlayer(player);
      if (banEntry) kickBannedPlayer(player, banEntry);
    } catch (e) {
      ErrorReporter.report(e, { addonId: AC_ADDON_ID, moduleId: "Core.js", operation: "enforceBans", category: "runtime" });
    }
  }
}

export class Core {
  static _initialized = false;

  static init() {
    if (this._initialized) return;
    this._initialized = true;
    if (!Config.enabled) return;

    Config.initPersistence();
    ViolationManager.initPersistence();

    // 1. Sonda O(1) de TPS real entre ticks (solo Date.now(), cero bucles de jugadores)
    system.runInterval(() => {
      PerformanceMonitor.onTick();
    }, 1);

    // 2. Muestreo de movimiento suavizado cada 5 ticks (nunca cada 1 tick)
    system.runInterval(() => {
      if (!Config.isModuleEnabled("movement")) return;
      const players = world.getAllPlayers();
      if (players.length === 0) return;

      const paused = PerformanceMonitor.isPaused();
      const now = Date.now();
      for (const player of players) {
        try {
          if (!Boolean(player?.isValid)) continue;
          if (ExemptionManager.isPlayerExempt(player)) continue;
          rememberPlayer(player);
          MovementAnalyzer.analyze(player, now, paused);
        } catch (e) {
          ErrorReporter.report(e, { addonId: AC_ADDON_ID, moduleId: "Core.js", operation: "movementSample", category: "runtime" });
        }
      }
    }, Config.movement.sampleIntervalTicks);

    // 3. Escaneo round-robin de inventarios (1-2 jugadores cada 20 ticks)
    system.runInterval(() => {
      if (!Config.isModuleEnabled("inventory")) return;
      try {
        InventoryAnalyzer.tickRoundRobin(world.getAllPlayers(), Date.now());
      } catch (e) {
        ErrorReporter.report(e, { addonId: AC_ADDON_ID, moduleId: "Core.js", operation: "inventoryRoundRobin", category: "runtime" });
      }
    }, Config.inventory.roundRobinIntervalTicks);

    // 4. Enforcement de bans_db (entrada + barrido cada 100 ticks)
    try {
      world.afterEvents.playerSpawn.subscribe((event) => {
        try {
          const player = event.player;
          if (!Boolean(player?.isValid)) return;
          rememberPlayer(player);
          const banEntry = findActiveBanForPlayer(player);
          if (!banEntry) return;
          system.run(() => {
            if (Boolean(player?.isValid)) kickBannedPlayer(player, banEntry);
          });
        } catch (e) {
          ErrorReporter.report(e, { addonId: AC_ADDON_ID, moduleId: "Core.js", operation: "banSpawnEnforcement", category: "runtime" });
        }
      });
      system.runInterval(enforceBans, BAN_SWEEP_INTERVAL_TICKS);
    } catch (err) {
      ErrorReporter.report(err, { addonId: AC_ADDON_ID, moduleId: "Core.js", operation: "banEnforcementSetup", category: "runtime" });
    }

    // 5. Anti-Combat Log y limpieza completa al desconectar (2.11.0 safe)
    try {
      world.afterEvents.playerLeave.subscribe((event) => {
        const name = event.playerName;
        const session = sessionForPlayerId(event.playerId);
        const key = session?.key || keyForPlayerName(name) || ("n:" + normalizePlayerName(name));
        const xuid = session?.xuid || (key.startsWith("x:") ? key.slice(2) : "");

        if (CombatAnalyzer.isInCombat(key)) {
          applyCombatLogTempBan(name, "Combat Log detectado por Server Integrity. Ban temporal de 10 minutos.", xuid);
          world.sendMessage(`§c§l[Server Integrity]§r §e${name} §cfue baneado por 10 minutos por desconectarse en combate.`);
        }

        MovementAnalyzer.clearPlayer(key);
        BlockAnalyzer.clearPlayer(key);
        ExemptionManager.clearPlayer(key);
        ViolationManager.clearPlayer(key);
        CombatAnalyzer.clearPlayer(key);
        InventoryAnalyzer.clearPlayer(key);
        XRayMonitor.clearPlayer(key);
        AntiFloodGuard.clearPlayer(key);
        forgetPlayer(event.playerId, name);
      });
    } catch (err) {
      ErrorReporter.report(err, { addonId: AC_ADDON_ID, moduleId: "Core.js", operation: "playerLeave", category: "runtime" });
    }
  }
}
