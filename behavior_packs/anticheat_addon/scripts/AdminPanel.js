// AdminPanel.js — Panel visual /s:anticheat (@minecraft/server-ui 2.3.0 con safeOpenForm)
import { world, system } from "@minecraft/server";
import { ActionFormData, ModalFormData, FormCancelationReason } from "@minecraft/server-ui";
import { AC_MODES, Config, MODULE_KEYS, MODULE_LABELS } from "./Config.js";
import { ExemptionManager } from "./ExemptionManager.js";
import { PerformanceMonitor } from "./PerformanceMonitor.js";
import { ViolationManager } from "./ViolationManager.js";
import { MovementAnalyzer } from "./MovementAnalyzer.js";
import { BlockAnalyzer } from "./BlockAnalyzer.js";
import { CombatAnalyzer } from "./CombatAnalyzer.js";
import { XRayMonitor } from "./XRayMonitor.js";
import { AntiFloodGuard } from "./AntiFloodGuard.js";
import { playerKey } from "./Identity.js";

function safeOpenForm(player, form, onSelect, onCancel = undefined, retryCount = 0) {
  if (!Boolean(player?.isValid)) {
    if (onCancel) onCancel({ canceled: true, cancelationReason: "InvalidPlayer" });
    return;
  }
  form.show(player).then((response) => {
    if (!Boolean(player?.isValid)) return;
    if (response.canceled) {
      if ((response.cancelationReason === FormCancelationReason?.UserBusy || response.cancelationReason === "UserBusy") && retryCount < 5) {
        system.runTimeout(() => {
          safeOpenForm(player, form, onSelect, onCancel, retryCount + 1);
        }, 10);
        return;
      }
      if (onCancel) {
        system.run(() => { onCancel(response); });
      }
      return;
    }
    system.run(() => { onSelect(response); });
  }).catch(() => {
    if (onCancel) {
      try { onCancel({ canceled: true, cancelationReason: "Error" }); } catch {}
    }
  });
}

function getMonitoredPlayersCount() {
  let monitored = 0;
  const all = world.getAllPlayers();
  for (const p of all) {
    if (Boolean(p?.isValid) && !ExemptionManager.isPlayerExempt(p)) monitored++;
  }
  return { monitored, total: all.length };
}

export function openAnticheatAdminPanel(player) {
  if (!Boolean(player?.isValid)) return;
  if (!ExemptionManager.isPlayerStaff(player)) {
    player.sendMessage("§c[Anticheat V2] Solo administradores pueden abrir este panel.");
    return;
  }

  const tps = PerformanceMonitor.getEstimatedTps().toFixed(1);
  const paused = PerformanceMonitor.isPaused();
  const pauseStr = paused ? ` §e(Auto-pausa ${PerformanceMonitor.getPauseRemainingTicks()}t)` : " §a(Activo)";
  const { monitored, total } = getMonitoredPlayersCount();
  const activeModules = MODULE_KEYS.filter((k) => Config.isModuleEnabled(k)).length;
  const mode = Config.getMode();
  const modeColor = mode === AC_MODES.MONITOR ? "§b" : (mode === AC_MODES.ESTRICTO ? "§c" : "§a");

  const form = new ActionFormData()
    .title("§4§lAnticheat V2 §8| §fPanel Admin")
    .body(
      `§7Rendimiento en vivo (últimos 5s):\n` +
      `§f• TPS estimados: §a${tps} TPS${pauseStr}\n` +
      `§f• Pausas por lag (>90ms): §e${PerformanceMonitor.totalLagPauses}\n` +
      `§f• Jugadores monitoreados: §b${monitored}§7/${total}\n` +
      `§f• Modo activo: ${modeColor}${mode}\n` +
      `§f• Módulos activos: §a${activeModules}§7/6\n` +
      `§f• Total de alertas: §e${ViolationManager.totalAlertsCount}`
    )
    .button(`§eCambiar Modo\n§8Actual: ${mode}`)
    .button(`§bMódulos (${activeModules}/6 activos)\n§8Activar / desactivar individualmente`)
    .button("§cÚltimas 15 Alertas / Logs\n§8Historial reciente")
    .button("§3Sospechosos de X-Ray\n§8Ventana móvil 5 min")
    .button("§aLimpiar VLs de un Jugador\n§8Reiniciar infracciones")
    .button("§7Actualizar Estado");

  safeOpenForm(player, form, (res) => {
    switch (res.selection) {
      case 0:
        openModeSelector(player);
        break;
      case 1:
        openModulesForm(player);
        break;
      case 2:
        openRecentAlertsForm(player);
        break;
      case 3:
        openXRaySuspectsForm(player);
        break;
      case 4:
        openClearVlForm(player);
        break;
      case 5:
        openAnticheatAdminPanel(player);
        break;
    }
  });
}

function openModeSelector(player) {
  const current = Config.getMode();
  const form = new ActionFormData()
    .title("§eModo de Sanción Anticheat V2")
    .body(`§7Modo actual: §f${current}\n§8• MONITOR: Solo alertas a staff + logs (sin kicks ni rubberband).\n§8• BALANCEADO: Cancela/rubberband + kick a VL >= 15.\n§8• ESTRICTO: Tolerancia menor + kick rápido a VL >= 10.`)
    .button(`${current === AC_MODES.MONITOR ? "§a✔ " : "§b"}MONITOR §8(Solo alertas)`)
    .button(`${current === AC_MODES.BALANCEADO ? "§a✔ " : "§e"}BALANCEADO §8(Recomendado, VL>=15)`)
    .button(`${current === AC_MODES.ESTRICTO ? "§a✔ " : "§c"}ESTRICTO §8(Rigor alto, VL>=10)`)
    .button("§7Volver");

  safeOpenForm(player, form, (res) => {
    const modes = [AC_MODES.MONITOR, AC_MODES.BALANCEADO, AC_MODES.ESTRICTO];
    if (res.selection >= 0 && res.selection < modes.length) {
      const next = modes[res.selection];
      Config.setMode(next, true);
      player.sendMessage(`§a[Anticheat V2] Modo cambiado a §f${next} §7y guardado en SQLite.`);
    }
    openAnticheatAdminPanel(player);
  }, () => openAnticheatAdminPanel(player));
}

function openModulesForm(player) {
  const form = new ModalFormData().title("§bMódulos Anticheat V2");
  for (const key of MODULE_KEYS) {
    form.toggle(MODULE_LABELS[key], { defaultValue: Config.isModuleEnabled(key) });
  }

  safeOpenForm(player, form, (res) => {
    const values = res.formValues || [];
    for (let i = 0; i < MODULE_KEYS.length; i++) {
      const key = MODULE_KEYS[i];
      if (typeof values[i] === "boolean") {
        Config.setModuleEnabled(key, values[i], false);
      }
    }
    Config.saveToSqlite();
    player.sendMessage("§a[Anticheat V2] Configuración de módulos guardada en SQLite.");
    openAnticheatAdminPanel(player);
  }, () => openAnticheatAdminPanel(player));
}

function openRecentAlertsForm(player) {
  const alerts = ViolationManager.getRecentAlerts(15);
  let body = "";
  if (alerts.length === 0) {
    body = "§7No hay alertas registradas aún.";
  } else {
    body = alerts.map((a, idx) => {
      const time = new Date(a.timestamp).toLocaleTimeString("es-ES");
      return `§8#${idx + 1} §7${time} §f${a.player} §e${a.detector} §cVL:${a.vl} §8(${a.detail || ""})`;
    }).join("\n");
  }

  const form = new ActionFormData()
    .title("§cÚltimas 15 Alertas / Logs")
    .body(body)
    .button("§7Volver");

  safeOpenForm(player, form, () => openAnticheatAdminPanel(player), () => openAnticheatAdminPanel(player));
}

function openXRaySuspectsForm(player) {
  const suspects = XRayMonitor.getSuspects();
  let body = "";
  if (suspects.length === 0) {
    body = "§7Sin sospechosos de X-Ray en la ventana móvil de 5 minutos.";
  } else {
    body = suspects.slice(0, 15).map((s, idx) => {
      const time = new Date(s.updatedAt).toLocaleTimeString("es-ES");
      return `§8#${idx + 1} §e${s.name} §7| §b${s.ores} menas §7/ §f${s.stones} piedra §7(§c${s.ratioPct}%§7) §8[${time}]`;
    }).join("\n");
  }

  const form = new ActionFormData()
    .title("§3Sospechosos de X-Ray (Pasivo)")
    .body(body)
    .button("§7Volver");

  safeOpenForm(player, form, () => openAnticheatAdminPanel(player), () => openAnticheatAdminPanel(player));
}

function openClearVlForm(player) {
  const active = ViolationManager.getAllActiveViolations();
  const online = world.getAllPlayers().filter((p) => Boolean(p?.isValid));
  const candidates = [];
  const seenKeys = new Set();

  for (const v of active) {
    seenKeys.add(v.key);
    candidates.push({ key: v.key, label: `§c${v.name} §7(VL: ${v.vl})`, name: v.name });
  }
  for (const p of online) {
    const k = playerKey(p);
    if (!k || seenKeys.has(k)) continue;
    seenKeys.add(k);
    candidates.push({ key: k, label: `§f${p.name} §8(VL: 0)`, name: p.name });
  }

  const form = new ActionFormData()
    .title("§aLimpiar VLs de Jugador")
    .body(candidates.length > 0 ? "§7Selecciona un jugador para reiniciar su VL y detecciones:" : "§7No hay jugadores disponibles.");

  for (const c of candidates.slice(0, 20)) {
    form.button(c.label);
  }
  form.button("§7Volver");

  const list = candidates.slice(0, 20);
  safeOpenForm(player, form, (res) => {
    if (res.selection >= 0 && res.selection < list.length) {
      const chosen = list[res.selection];
      ViolationManager.clearPlayer(chosen.key);
      MovementAnalyzer.clearPlayer(chosen.key);
      BlockAnalyzer.clearPlayer(chosen.key);
      CombatAnalyzer.clearPlayer(chosen.key);
      XRayMonitor.clearPlayer(chosen.key);
      AntiFloodGuard.clearPlayer(chosen.key);
      player.sendMessage(`§a[Anticheat V2] VLs y estado reiniciados para §f${chosen.name}§a.`);
    }
    openAnticheatAdminPanel(player);
  }, () => openAnticheatAdminPanel(player));
}
