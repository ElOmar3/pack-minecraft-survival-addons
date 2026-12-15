#!/usr/bin/env node
/**
 * Validador de resource_packs/rgb_xp_bar_rp/ y compatibilidad HUD compartida con java_combat_rp/.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const RP = path.join(ROOT, "resource_packs", "rgb_xp_bar_rp");
const COMBAT_RP = path.join(ROOT, "resource_packs", "java_combat_rp");

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.ok(buf.length >= 24, `PNG demasiado pequeño: ${filePath}`);
  assert.ok(buf.subarray(0, 8).equals(PNG_SIG), `Cabecera PNG inválida: ${filePath}`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bytes: buf.length,
  };
}

function readJson(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw);
}

// 1. Validar JSONs de ambos packs HUD, world_config y catálogos
const requiredJsons = [
  path.join(RP, "manifest.json"),
  path.join(RP, "texts", "languages.json"),
  path.join(RP, "ui", "hud_screen.json"),
  path.join(COMBAT_RP, "manifest.json"),
  path.join(COMBAT_RP, "ui", "hud_screen.json"),
  path.join(ROOT, "world_config", "world_behavior_packs.json"),
  path.join(ROOT, "world_config", "world_resource_packs.json"),
  path.join(ROOT, "manifest_addons.json"),
  path.join(ROOT, "web-catalog", "catalog.json"),
];
for (const f of requiredJsons) {
  assert.ok(fs.existsSync(f), `Falta archivo requerido: ${f}`);
  readJson(f);
}

// 2. Verificar versiones de manifests HUD
const xpManifest = readJson(path.join(RP, "manifest.json"));
assert.deepStrictEqual(xpManifest.header.version, [1, 0, 0]);
assert.deepStrictEqual(xpManifest.header.min_engine_version, [1, 26, 0]);

const combatManifest = readJson(path.join(COMBAT_RP, "manifest.json"));
assert.deepStrictEqual(combatManifest.header.version, [1, 0, 1]);

// 3. Verificar PNGs de rgb_xp_bar_rp
const expectedPngs = [
  ["pack_icon.png", 128, 128],
  ["textures/ui/fcx_xp_rgb/xp_empty_frame.png", 182, 5],
  ["textures/ui/fcx_xp_rgb/xp_wave_rainbow.png", 2912, 5],
  ["textures/ui/fcx_xp_rgb/xp_pulse_base.png", 2912, 5],
  ["textures/ui/fcx_xp_rgb/xp_cyber_neon.png", 2912, 5],
  ["textures/ui/fcx_xp_rgb/xp_fcx_emerald.png", 2912, 5],
  ["textures/ui/fcx_xp_rgb/xp_magma_fire.png", 2912, 5],
  ["textures/ui/fcx_xp_rgb/xp_galaxy_amethyst.png", 2912, 5],
  ["textures/ui/fcx_xp_rgb/xp_ice_aurora.png", 2912, 5],
];

for (const [rel, w, h] of expectedPngs) {
  const full = path.join(RP, rel);
  assert.ok(fs.existsSync(full), `Falta textura: ${rel}`);
  const dim = readPngDimensions(full);
  assert.strictEqual(dim.width, w, `Ancho esperado ${w} en ${rel}, obtenido ${dim.width}`);
  assert.strictEqual(dim.height, h, `Alto esperado ${h} en ${rel}, obtenido ${dim.height}`);
}

// 4. Validar filtros compartidos §f§c§ en ambos RPs y cobertura de todos los tokens en hud_screen.json
const xpHud = readJson(path.join(RP, "ui", "hud_screen.json"));
const combatHud = readJson(path.join(COMBAT_RP, "ui", "hud_screen.json"));

const xpFilter = xpHud["hud_title_text/title_frame/title"]?.modifications?.[0]?.value?.[0]?.source_property_name;
const combatFilter = combatHud["hud_title_text/title_frame/title"]?.modifications?.[0]?.value?.[0]?.source_property_name;
assert.strictEqual(xpFilter, "((#text - '§f§c§') = #text)", "Filtro unificado requerido en rgb_xp_bar_rp");
assert.strictEqual(combatFilter, "((#text - '§f§c§') = #text)", "Filtro unificado requerido en java_combat_rp");

const overlayControls = xpHud.fcx_xp_full_overlay?.controls || [];
assert.strictEqual(overlayControls.length, 14, "Debe haber 14 capas (7 temas x 2 velocidades)");
for (let themeId = 1; themeId <= 7; themeId++) {
  for (let speed = 1; speed <= 2; speed++) {
    const key = `t${themeId}_s${speed}@hud.`;
    const entry = overlayControls.find((c) => Object.keys(c)[0].startsWith(key));
    assert.ok(entry, `Falta control ${key}`);
    const obj = Object.values(entry)[0];
    assert.strictEqual(obj.$xp_token, `§f§c§2§${themeId.toString(16)}§${speed.toString(16)}§`);
    const texPath = path.join(RP, `${obj.$xp_texture}.png`);
    assert.ok(fs.existsSync(texPath), `Textura referenciada inexistente: ${obj.$xp_texture}.png`);
  }
}

for (const reqKey of [
  "exp_progress_bar_and_hotbar/resizing_xp_bar_with_hotbar/empty_progress_bar",
  "exp_progress_bar_and_hotbar_pocket/resizing_xp_bar_with_hotbar/empty_progress_bar",
  "exp_progress_bar_and_hotbar/resizing_xp_bar_with_hotbar/empty_progress_bar/full_progress_bar",
  "exp_progress_bar_and_hotbar_pocket/resizing_xp_bar_with_hotbar/empty_progress_bar/full_progress_bar",
  "exp_progress_bar_and_hotbar/resizing_xp_bar_with_hotbar",
  "exp_progress_bar_and_hotbar_pocket/resizing_xp_bar_with_hotbar",
]) {
  assert.ok(xpHud[reqKey], `Falta modificación UI para Classic/Pocket: ${reqKey}`);
}

console.log(`RGB XP BAR PACK VALIDATION OK: ${requiredJsons.length} JSONs, ${expectedPngs.length} PNGs, 14 layers + filtro §f§c§`);
