// CombatMenus.js — Menús UI seguros (@minecraft/server-ui 2.3.0) para /s:combate y /s:admincombate

import { PlayerPermissionLevel, system } from "@minecraft/server";
import { ActionFormData, FormCancelationReason, ModalFormData } from "@minecraft/server-ui";
import { ADDON_ID, ConfigStore, HUD_MODES } from "./ConfigStore.js";
import { ErrorReporter } from "./ErrorReporter.js";
import { WEAPON_TABLE } from "./WeaponData.js";

const HUD_MODE_LABELS = Object.freeze({
  [HUD_MODES.CROSSHAIR]: "Mira Central (JSON UI RP)",
  [HUD_MODES.ACTIONBAR]: "ActionBar ASCII",
  [HUD_MODES.HOTBAR]: "Junto a la Hotbar (JSON UI RP)",
  [HUD_MODES.OFF]: "Desactivado",
});

const STAFF_TAGS = new Set(["op", "OP", "admin", "Admin", "fcx.admin", "owner", "Owner"]);

export function isPlayerCombatAdmin(player) {
  if (!player) return false;
  try {
    if (player.playerPermissionLevel === PlayerPermissionLevel.Operator) return true;
  } catch {}
  try {
    if (player.isOp === true || (typeof player.isOp === "function" && player.isOp() === true)) return true;
  } catch {}
  try {
    if (typeof player.getTags === "function") {
      for (const tag of player.getTags()) {
        if (STAFF_TAGS.has(tag) || String(tag).startsWith("fcx_admin:badge_role:")) return true;
      }
    }
  } catch {}
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ === "function") {
      const role = globalThis.__sqlite_get_prop_v2__("fcx_limited_admin", player, "fcx_admin:visual_role_v1");
      if (role && String(role).trim()) return true;
    }
  } catch {}
  return false;
}

export function safeOpenForm(player, form, onSubmit, onCancel = null, attempt = 0) {
  if (!Boolean(player?.isValid)) return;
  try {
    form.show(player).then((response) => {
      if (!Boolean(player?.isValid)) return;
      if (response?.canceled) {
        if (response.cancelationReason === FormCancelationReason.UserBusy && attempt < 5) {
          system.runTimeout(() => safeOpenForm(player, form, onSubmit, onCancel, attempt + 1), 6);
          return;
        }
        if (typeof onCancel === "function") onCancel(response);
        return;
      }
      if (typeof onSubmit === "function") onSubmit(response);
    }).catch((err) => {
      ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "CombatMenus.js", operation: "safeOpenForm", category: "ui" });
      if (typeof onCancel === "function") onCancel(null);
    });
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "CombatMenus.js", operation: "safeOpenFormSync", category: "ui" });
    if (typeof onCancel === "function") onCancel(null);
  }
}

function buildWeaponTableText() {
  const groups = [
    { title: "§b§lEspadas (1.6 APS + Barrido)", prefix: "_sword" },
    { title: "§c§lHachas (Alto daño + Rompe Escudos)", prefix: "_axe" },
    { title: "§e§lPicos (1.2 APS) & Palas (1.0 APS)", prefix: "_pickaxe|_shovel" },
    { title: "§a§lAzadas & Especiales", prefix: "_hoe|trident|mace" },
  ];

  const lines = [
    "§7Regla Java: §f0.2 + 0.8 * carga^2 §7(>84.8% habilita Crítico/Barrido/Knockback)",
    "§7Prisa: §a+10% APS/nivel §7| Fatiga: §c-10% APS/nivel",
    "",
  ];

  const entries = Object.entries(WEAPON_TABLE);
  for (const g of groups) {
    lines.push(g.title);
    const patterns = g.prefix.split("|");
    for (const [id, st] of entries) {
      if (!patterns.some((p) => id.includes(p))) continue;
      lines.push(` §f• ${st.label}: §a${st.javaDamage} Daño §7| §b${st.aps} APS §8(${(20 / st.aps).toFixed(1)}t)`);
    }
    lines.push("");
  }

  lines.push("§7• Mano vacía / otros ítems: §a1 Daño §7| §b4.0 APS §8(5.0t)");
  return lines.join("\n");
}

export function openWeaponTableMenu(player) {
  const form = new ActionFormData()
    .title("§8⚔ Tabla de Armas Java")
    .body(buildWeaponTableText())
    .button("§7Volver al Menú");

  safeOpenForm(player, form, () => openPlayerCombatMenu(player));
}

export function openHudModeMenu(player) {
  const prefs = ConfigStore.getPlayerPrefs(player);
  const modes = [HUD_MODES.CROSSHAIR, HUD_MODES.ACTIONBAR, HUD_MODES.HOTBAR, HUD_MODES.OFF];
  const form = new ActionFormData()
    .title("§8🎯 Modo de Indicador HUD")
    .body(`§7Modo actual: §e${HUD_MODE_LABELS[prefs.hudMode] || prefs.hudMode}\n\n§7• §fMira Central / Hotbar§7: señal invisible optimizada para el Resource Pack.\n§7• §fActionBar ASCII§7: barra textual compatible sin RP.`)
    .button(`${prefs.hudMode === HUD_MODES.CROSSHAIR ? "§a✔ " : ""}Mira Central (RP)\n§8Por defecto`)
    .button(`${prefs.hudMode === HUD_MODES.ACTIONBAR ? "§a✔ " : ""}ActionBar ASCII\n§8Sin Resource Pack`)
    .button(`${prefs.hudMode === HUD_MODES.HOTBAR ? "§a✔ " : ""}Junto a Hotbar (RP)\n§8Barra compacta`)
    .button(`${prefs.hudMode === HUD_MODES.OFF ? "§a✔ " : ""}Desactivado\n§8Sin indicador`)
    .button("§7Volver");

  safeOpenForm(player, form, (res) => {
    if (res.selection === 4) {
      openPlayerCombatMenu(player);
      return;
    }
    const chosen = modes[res.selection];
    if (chosen) {
      ConfigStore.setPlayerPrefs(player, { hudMode: chosen });
      player.sendMessage(`§6⚔ [Combate Java] §7Indicador HUD cambiado a: §e${HUD_MODE_LABELS[chosen]}§7.`);
    }
    openPlayerCombatMenu(player);
  });
}

export function openPlayerCombatMenu(player) {
  const cfg = ConfigStore.getConfig();
  const prefs = ConfigStore.getPlayerPrefs(player);
  const statusStr = cfg.enabled ? "§aActivo" : "§cDesactivado por Admin";
  const soundStr = prefs.soundsEnabled ? "§aActivados" : "§cSilenciados";

  const form = new ActionFormData()
    .title("§8⚔ Combate Java Edition")
    .body(
      `§7Estado del servidor: ${statusStr}\n` +
      `§7Indicador HUD: §e${HUD_MODE_LABELS[prefs.hudMode] || prefs.hudMode}\n` +
      `§7Sonidos de combate: ${soundStr}`
    )
    .button("§e🎯 Cambiar Indicador HUD\n§8Crosshair / ActionBar / Hotbar / Off")
    .button(`§b🔊 Sonidos de Combate: ${prefs.soundsEnabled ? "§aON" : "§cOFF"}\n§8Alternar audio Java`)
    .button("§6📖 Tabla de Armas y Velocidades\n§8Daño Java, APS, Prisa y Críticos")
    .button("§cCerrar");

  safeOpenForm(player, form, (res) => {
    if (res.selection === 0) {
      openHudModeMenu(player);
    } else if (res.selection === 1) {
      const next = ConfigStore.setPlayerPrefs(player, { soundsEnabled: !prefs.soundsEnabled });
      player.sendMessage(`§6⚔ [Combate Java] §7Sonidos ${next.soundsEnabled ? "§aactivados" : "§cdesactivados"}§7.`);
      openPlayerCombatMenu(player);
    } else if (res.selection === 2) {
      openWeaponTableMenu(player);
    }
  });
}

export function openAdminCombatMenu(player) {
  if (!isPlayerCombatAdmin(player)) {
    player.sendMessage("§c[Combate Java] No tienes permisos de administrador para /s:admincombate.");
    return;
  }
  const cfg = ConfigStore.getConfig();
  const form = new ModalFormData()
    .title("§4⚙ Admin — Combate Java")
    .toggle("Motor Combate Java Global", { defaultValue: cfg.enabled })
    .toggle("Attack Cooldown (Recarga de arma)", { defaultValue: cfg.cooldownEnabled })
    .toggle("Rebalanceo Java (Daño base + Filo)", { defaultValue: cfg.rebalanceDamage })
    .toggle("Golpes Críticos Java (1.5x al caer)", { defaultValue: cfg.criticalsEnabled })
    .toggle("Ataque de Barrido (Espadas AOE)", { defaultValue: cfg.sweepEnabled })
    .toggle("Ruptura de Escudo con Hacha (5.0s)", { defaultValue: cfg.shieldBreakEnabled })
    .toggle("Regeneración Rápida por Saturación", { defaultValue: cfg.saturationRegenEnabled })
    .toggle("Modo Debug (Mensajes de diagnóstico)", { defaultValue: cfg.debugMode });

  safeOpenForm(player, form, (res) => {
    const vals = res?.formValues;
    if (!Array.isArray(vals) || vals.length < 8) return;
    const next = ConfigStore.updateConfig({
      enabled: Boolean(vals[0]),
      cooldownEnabled: Boolean(vals[1]),
      rebalanceDamage: Boolean(vals[2]),
      criticalsEnabled: Boolean(vals[3]),
      sweepEnabled: Boolean(vals[4]),
      shieldBreakEnabled: Boolean(vals[5]),
      saturationRegenEnabled: Boolean(vals[6]),
      debugMode: Boolean(vals[7]),
    });
    player.sendMessage(
      `§6⚔ [Admin Combate Java] §aConfiguración guardada en SQLite V3. ` +
      `§7Motor: ${next.enabled ? "§aON" : "§cOFF"} §7| Cooldown: ${next.cooldownEnabled ? "§aON" : "§cOFF"} ` +
      `§7| Barrido: ${next.sweepEnabled ? "§aON" : "§cOFF"}`
    );
  });
}
