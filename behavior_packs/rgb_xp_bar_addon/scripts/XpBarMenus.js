// XpBarMenus.js — Menús UI seguros (@minecraft/server-ui 2.3.0) para /s:xprgb y /s:adminxprgb

import { PlayerPermissionLevel, system } from "@minecraft/server";
import { ActionFormData, FormCancelationReason, ModalFormData } from "@minecraft/server-ui";
import { ADDON_ID, ConfigStore } from "./ConfigStore.js";
import { ErrorReporter } from "./ErrorReporter.js";
import { SPEED_MODES, XP_THEMES, getThemeById } from "./Themes.js";
import { XpBarHud } from "./XpBarHud.js";

const STAFF_TAGS = new Set(["op", "OP", "admin", "Admin", "fcx.admin", "owner", "Owner"]);

export function isPlayerXpBarAdmin(player) {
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
      ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "XpBarMenus.js", operation: "safeOpenForm", category: "ui" });
      if (typeof onCancel === "function") onCancel(null);
    });
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "XpBarMenus.js", operation: "safeOpenFormSync", category: "ui" });
    if (typeof onCancel === "function") onCancel(null);
  }
}

function playFeedback(player) {
  try {
    player.playSound?.("random.orb", { volume: 0.65, pitch: 1.2 });
  } catch {}
}

export function openPlayerXpBarMenu(player) {
  if (!Boolean(player?.isValid)) return;
  const cfg = ConfigStore.getConfig();
  const prefs = ConfigStore.getPlayerPrefs(player);
  const currentTheme = getThemeById(prefs.themeId);
  const speedLabel = prefs.speed === SPEED_MODES.FAST ? "§bRápida (24 FPS / 2x)" : "§aNormal (12 FPS / 1x)";
  const tintLabel = prefs.tintLevel ? "§aTeñido por tema" : "§7Verde Vanilla";
  const statusBanner = cfg.enabled
    ? `§7Estilo actual: ${currentTheme.badge}\n§7Velocidad: ${speedLabel} §8| §7Nivel: ${tintLabel}`
    : "§cEl módulo global está desactivado por un administrador.";

  const form = new ActionFormData()
    .title("§b✦ Barra XP RGB FCX")
    .body(`${statusBanner}\n\n§7Elige un tema visual en vivo (requiere §fRGB XP Bar RP§7):`);

  const actions = [];

  for (const theme of XP_THEMES) {
    const selected = theme.id === prefs.themeId ? " §a✔" : "";
    form.button(`${theme.badge}${selected}\n${theme.palettePreview}`);
    actions.push({ type: "theme", themeId: theme.id });
  }

  form.button(
    `§e⚡ Cambiar Velocidad\n${prefs.speed === SPEED_MODES.FAST ? "§bActual: Rápida -> Cambiar a Normal" : "§aActual: Normal -> Cambiar a Rápida"}`
  );
  actions.push({ type: "toggle_speed" });

  form.button(
    `§d🔢 Número de Nivel\n${prefs.tintLevel ? "§aActual: Teñido -> Cambiar a Vanilla" : "§7Actual: Vanilla -> Teñir según tema"}`
  );
  actions.push({ type: "toggle_tint" });

  form.button("§cCerrar");
  actions.push({ type: "close" });

  safeOpenForm(player, form, (res) => {
    const pick = actions[res.selection];
    if (!pick || pick.type === "close") return;

    let updated = prefs;
    if (pick.type === "theme") {
      updated = ConfigStore.setPlayerPrefs(player, { themeId: pick.themeId });
      const chosen = getThemeById(updated.themeId);
      player.sendMessage(`§b✦ [Barra XP RGB] §7Tema seleccionado: ${chosen.badge}§7 — ${chosen.description}`);
    } else if (pick.type === "toggle_speed") {
      const nextSpeed = prefs.speed === SPEED_MODES.FAST ? SPEED_MODES.NORMAL : SPEED_MODES.FAST;
      updated = ConfigStore.setPlayerPrefs(player, { speed: nextSpeed });
      player.sendMessage(
        `§b✦ [Barra XP RGB] §7Velocidad: ${nextSpeed === SPEED_MODES.FAST ? "§bRápida (2x)" : "§aNormal (1x)"}`
      );
    } else if (pick.type === "toggle_tint") {
      updated = ConfigStore.setPlayerPrefs(player, { tintLevel: !prefs.tintLevel });
      player.sendMessage(
        `§b✦ [Barra XP RGB] §7Número de nivel: ${updated.tintLevel ? "§aTeñido por tema" : "§7Verde Vanilla"}`
      );
    }

    XpBarHud.tickPlayer(player, ConfigStore.getConfig(), updated, system.currentTick, Date.now());
    playFeedback(player);
    openPlayerXpBarMenu(player);
  });
}

export function openAdminXpBarMenu(player) {
  if (!isPlayerXpBarAdmin(player)) {
    player.sendMessage("§c[Barra XP RGB] No tienes permisos de administrador para /s:adminxprgb.");
    return;
  }
  const cfg = ConfigStore.getConfig();
  const themeNames = XP_THEMES.map((t) => `${t.id}: ${t.name}`);
  const speedNames = ["1: Normal", "2: Rápida"];

  const form = new ModalFormData()
    .title("§4⚙ Admin — Barra XP RGB")
    .toggle("Módulo Barra XP RGB Activo Globalmente", { defaultValue: cfg.enabled })
    .dropdown("Tema por defecto (nuevos jugadores)", themeNames, { defaultValueIndex: cfg.defaultThemeId })
    .dropdown("Velocidad por defecto", speedNames, { defaultValueIndex: cfg.defaultSpeed === SPEED_MODES.FAST ? 1 : 0 })
    .toggle("Teñir número de nivel por defecto", { defaultValue: cfg.defaultTintLevel });

  safeOpenForm(player, form, (res) => {
    const vals = res?.formValues;
    if (!Array.isArray(vals) || vals.length < 4) return;
    const next = ConfigStore.updateConfig({
      enabled: Boolean(vals[0]),
      defaultThemeId: Number(vals[1]),
      defaultSpeed: Number(vals[2]) === 1 ? SPEED_MODES.FAST : SPEED_MODES.NORMAL,
      defaultTintLevel: Boolean(vals[3]),
    });
    const theme = getThemeById(next.defaultThemeId);
    player.sendMessage(
      `§a✦ [Admin Barra XP RGB] §7Guardado en SQLite V3. Global: ${next.enabled ? "§aON" : "§cOFF"} ` +
      `§7| Default: §f${theme.name} §7(${next.defaultSpeed === SPEED_MODES.FAST ? "Rápida" : "Normal"})`
    );
  });
}
