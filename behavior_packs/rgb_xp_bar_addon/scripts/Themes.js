// Themes.js — Definición de temas RGB, velocidades y generador de token HUD compartido §f§c§2

export const HUD_XP_PREFIX = "§f§c§2";
export const HUD_XP_NO_TINT_TOKEN = "§f§c§3";
export const HUD_SHARED_ROOT = "§f§c§";

export const SPEED_MODES = Object.freeze({
  NORMAL: 1,
  FAST: 2,
});

export const XP_THEMES = Object.freeze([
  Object.freeze({
    id: 0,
    key: "vanilla",
    name: "Vanilla (Desactivado)",
    badge: "§7■ Vanilla",
    palettePreview: "§a████§2████ §7(Original)",
    description: "Conserva la barra de experiencia verde clásica de Minecraft sin cambios.",
  }),
  Object.freeze({
    id: 1,
    key: "rainbow_wave",
    name: "Arcoíris Fluido (RGB Wave)",
    badge: "§cA§6r§ec§ao§bí§9r§di§5s",
    palettePreview: "§c█§6█§e█§a█§b█§9█§d█",
    description: "Espectro cromático completo desplazándose horizontalmente en 16 cuadros.",
  }),
  Object.freeze({
    id: 2,
    key: "rainbow_pulse",
    name: "Ciclo RGB Suave",
    badge: "§dCiclo RGB 60FPS",
    palettePreview: "§c▓§e▓§a▓§b▓§9▓§d▓",
    description: "Transición continua de todo el espectro a 60 FPS sobre base brillante.",
  }),
  Object.freeze({
    id: 3,
    key: "cyber_neon",
    name: "Neón Cian–Magenta",
    badge: "§bNeón §dSynthwave",
    palettePreview: "§b██§3█§5█§d██",
    description: "Gradiente eléctrico cian, violeta y magenta de alto contraste.",
  }),
  Object.freeze({
    id: 4,
    key: "fcx_emerald",
    name: "Esmeralda OLED FCX",
    badge: "§aEsmeralda §2OLED",
    palettePreview: "§2█§a██§f█§a██§2█",
    description: "Verde técnico #22C55E con pulso luminoso sobre marco OLED oscuro.",
  }),
  Object.freeze({
    id: 5,
    key: "magma_fire",
    name: "Fuego / Magma",
    badge: "§cFuego §6Magma",
    palettePreview: "§4█§c█§6█§e█§6█§c█",
    description: "Onda ardiente rojo carmesí, naranja magma y chispas doradas.",
  }),
  Object.freeze({
    id: 6,
    key: "galaxy_amethyst",
    name: "Galaxia Amatista",
    badge: "§5Galaxia §dAmatista",
    palettePreview: "§1█§5█§d█§b✦§5█§1█",
    description: "Púrpura profundo, amatista cósmico y destellos estelares celestes.",
  }),
  Object.freeze({
    id: 7,
    key: "ice_aurora",
    name: "Aurora Boreal",
    badge: "§bAurora §aBoreal",
    palettePreview: "§3█§b█§a█§f█§b█§3█",
    description: "Onda nórdica glacial entre cian ártico, turquesa y menta boreal.",
  }),
]);

export const MIN_THEME_ID = 0;
export const MAX_THEME_ID = XP_THEMES.length - 1;

export function clampThemeId(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(MIN_THEME_ID, Math.min(MAX_THEME_ID, Math.trunc(n)));
}

export function clampSpeed(value) {
  return Number(value) === SPEED_MODES.FAST ? SPEED_MODES.FAST : SPEED_MODES.NORMAL;
}

export function getThemeById(themeId) {
  return XP_THEMES[clampThemeId(themeId)] || XP_THEMES[0];
}

/**
 * Construye el token invisible compartido §f§c§2§<temaHex>§<velocidadHex>§r.
 * Devuelve "" cuando está en Vanilla (0) o globalmente desactivado.
 * Cuando `tintLevel === false`, añade §f§c§3 para mantener vanilla el número de nivel.
 */
export function buildXpToken(themeId, speed = SPEED_MODES.NORMAL, tintLevel = true, globalEnabled = true) {
  if (!globalEnabled) return "";
  const tid = clampThemeId(themeId);
  if (tid === 0) return "";
  const spd = clampSpeed(speed);
  const tintSuffix = tintLevel === false ? HUD_XP_NO_TINT_TOKEN : "";
  return `${HUD_XP_PREFIX}§${tid.toString(16)}§${spd.toString(16)}${tintSuffix}§r`;
}
