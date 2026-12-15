#!/usr/bin/env node
/**
 * Validador integral de resource_packs/rgb_xp_bar_rp/, cero ciclos de layout, filtro completo en hud_title_text y puente #hud_title_text_string.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const RP = path.join(ROOT, "resource_packs", "rgb_xp_bar_rp");
const BP = path.join(ROOT, "behavior_packs", "rgb_xp_bar_addon");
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

function collectBindings(node, out = [], controlName = "<root>") {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) collectBindings(item, out, controlName);
    return out;
  }
  if (Array.isArray(node.bindings)) {
    for (const b of node.bindings) {
      if (b && typeof b === "object") out.push({ controlName, binding: b });
    }
  }
  for (const [k, v] of Object.entries(node)) {
    if (k === "bindings") continue;
    if (k === "controls" && Array.isArray(v)) {
      for (const childObj of v) {
        if (childObj && typeof childObj === "object") {
          for (const [childKey, childVal] of Object.entries(childObj)) {
            collectBindings(childVal, out, childKey);
          }
        }
      }
    } else if (v && typeof v === "object") {
      collectBindings(v, out, k);
    }
  }
  return out;
}

// 1. Validar JSONs de ambos packs HUD, _ui_defs, world_config y catálogos
const requiredJsons = [
  path.join(BP, "manifest.json"),
  path.join(RP, "manifest.json"),
  path.join(RP, "texts", "languages.json"),
  path.join(RP, "ui", "_ui_defs.json"),
  path.join(RP, "ui", "fcx_xp_hud.json"),
  path.join(RP, "ui", "hud_screen.json"),
  path.join(COMBAT_RP, "manifest.json"),
  path.join(COMBAT_RP, "ui", "_ui_defs.json"),
  path.join(COMBAT_RP, "ui", "fcx_combat_hud.json"),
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

// 2. Verificar versiones de manifests HUD y _ui_defs
const xpBpManifest = readJson(path.join(BP, "manifest.json"));
const xpManifest = readJson(path.join(RP, "manifest.json"));
const combatManifest = readJson(path.join(COMBAT_RP, "manifest.json"));
assert.deepStrictEqual(xpBpManifest.header.min_engine_version, [1, 26, 0]);
assert.deepStrictEqual(xpManifest.header.min_engine_version, [1, 26, 0]);
assert.ok(xpManifest.header.version[2] >= 1, "rgb_xp_bar_rp debe ser >= 1.0.1");
assert.ok(combatManifest.header.version[2] >= 2, "java_combat_rp debe ser >= 1.0.2");

const xpUiDefs = readJson(path.join(RP, "ui", "_ui_defs.json"));
assert.ok(xpUiDefs.ui_defs?.includes("ui/fcx_xp_hud.json"), "Falta ui/fcx_xp_hud.json en _ui_defs.json");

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

// 4. Validar filtros completos en hud_title_text (texto + title_background) en ambos RPs
const xpHudScreen = readJson(path.join(RP, "ui", "hud_screen.json"));
const combatHudScreen = readJson(path.join(COMBAT_RP, "ui", "hud_screen.json"));
const xpDefs = readJson(path.join(RP, "ui", "fcx_xp_hud.json"));

for (const [packName, screenJson] of [
  ["rgb_xp_bar_rp", xpHudScreen],
  ["java_combat_rp", combatHudScreen],
]) {
  const titleMods = screenJson["hud_title_text/title_frame/title"]?.modifications || [];
  const replaceGlobal = titleMods.find((m) => m.operation === "replace" && m.value?.binding_name === "#hud_title_text_string");
  assert.ok(replaceGlobal, `${packName}: debe actualizar #hud_title_text_string con binding_condition`);
  assert.strictEqual(replaceGlobal.value.binding_type, "global", `${packName}: binding_type global requerido en title`);
  assert.strictEqual(replaceGlobal.value.binding_condition, "always", `${packName}: binding_condition always requerido en title`);

  const insertFilter = titleMods.find((m) => m.operation === "insert_back");
  assert.strictEqual(
    insertFilter?.value?.[0]?.source_property_name,
    "((#text - '§f§c§') = #text)",
    `${packName}: filtro unificado en hud_title_text/title_frame/title requerido`
  );

  const bgBindings = screenJson["hud_title_text/title_frame/title_background"]?.bindings || [];
  const bgVis = bgBindings.find((b) => b.target_property_name === "#visible");
  assert.ok(bgVis, `${packName}: falta binding #visible en hud_title_text/title_frame/title_background`);
  assert.strictEqual(bgVis.source_control_name, "title", `${packName}: title_background debe leer source_control_name='title'`);
  assert.strictEqual(bgVis.resolve_sibling_scope, true, `${packName}: title_background debe usar resolve_sibling_scope: true`);
  assert.ok(
    String(bgVis.source_property_name || "").includes("'§f§c§'") && String(bgVis.source_property_name || "").includes("#text = ''"),
    `${packName}: title_background debe ocultar tanto §f§c§ como cadenas vacías`
  );
}

// 5. Prevención de regresiones: cero ciclos 100% / 100%c bajo resizing_xp_bar_with_hotbar Classic
for (const forbiddenCyclicTarget of [
  "exp_progress_bar_and_hotbar/resizing_xp_bar_with_hotbar/empty_progress_bar",
  "exp_progress_bar_and_hotbar_pocket/resizing_xp_bar_with_hotbar/empty_progress_bar",
  "exp_progress_bar_and_hotbar/resizing_xp_bar_with_hotbar/empty_progress_bar/full_progress_bar",
  "exp_progress_bar_and_hotbar_pocket/resizing_xp_bar_with_hotbar/empty_progress_bar/full_progress_bar",
]) {
  assert.strictEqual(
    xpHudScreen[forbiddenCyclicTarget],
    undefined,
    `No se permite modificar ${forbiddenCyclicTarget} (riesgo de ciclo 100%c vs 100%)`
  );
}

for (const reqKey of [
  "exp_progress_bar_and_hotbar/resizing_xp_bar_with_hotbar",
  "exp_progress_bar_and_hotbar_pocket/resizing_xp_bar_with_hotbar",
]) {
  assert.ok(xpHudScreen[reqKey], `Falta modificación UI para Classic/Pocket: ${reqKey}`);
}

// Verificar tamaños explícitos libres de ciclo para Classic
assert.deepStrictEqual(
  xpDefs["fcx_xp_host_classic@fcx_xp.fcx_xp_host_base"]?.$xp_host_size,
  [182, 5],
  "Classic host debe tener ancho numérico fijo [182, 5] sin ciclos 100%"
);
assert.deepStrictEqual(
  xpDefs["fcx_xp_host_pocket@fcx_xp.fcx_xp_host_base"]?.$xp_host_size,
  ["100%", "100%"],
  "Pocket host debe adaptar [100%, 100%] dentro de #exp_bar_size_x"
);
assert.deepStrictEqual(xpDefs.fcx_xp_level_text_overlay?.size, [60, 10], "Overlay de nivel debe tener tamaño explícito");

// 6. Verificar puente global #hud_title_text_string -> #text con always + source_control_name en todas las vistas
const bridge = xpDefs.fcx_xp_title_bridge_base;
assert.ok(bridge, "Falta fcx_xp_title_bridge_base en ui/fcx_xp_hud.json");
const bridgeGlobal = bridge.bindings?.find((b) => b.binding_name === "#hud_title_text_string");
assert.strictEqual(bridgeGlobal?.binding_name_override, "#text");
assert.strictEqual(bridgeGlobal?.binding_type, "global");
assert.strictEqual(bridgeGlobal?.binding_condition, "always");

const validBridgeSources = new Set(["fcx_xp_title_bridge", "fcx_xp_level_bridge"]);
for (const { controlName, binding } of collectBindings(xpDefs)) {
  if (binding.binding_type === "view" && String(binding.source_property_name || "").includes("#text")) {
    assert.ok(
      validBridgeSources.has(binding.source_control_name),
      `Control ${controlName} usa #text sin source_control_name puente válido: ${JSON.stringify(binding)}`
    );
    assert.strictEqual(binding.resolve_sibling_scope, true, `Control ${controlName} debe resolver hermano local`);
  }
  assert.ok(
    !String(binding.source_property_name || "").includes("#hud_title_text_string"),
    `Control ${controlName} evalúa #hud_title_text_string directo en vista (usar puente #text)`
  );
}

// 7. Cobertura de 14 capas (7 temas x 2 velocidades)
const hostControls = xpDefs.fcx_xp_host_base?.controls || [];
const layerControls = hostControls.filter((c) => /^t\d+_s\d+@fcx_xp\./.test(Object.keys(c)[0]));
assert.strictEqual(layerControls.length, 14, "Debe haber 14 capas (7 temas x 2 velocidades)");
for (let themeId = 1; themeId <= 7; themeId++) {
  for (let speed = 1; speed <= 2; speed++) {
    const key = `t${themeId}_s${speed}@fcx_xp.`;
    const entry = layerControls.find((c) => Object.keys(c)[0].startsWith(key));
    assert.ok(entry, `Falta control ${key}`);
    const obj = Object.values(entry)[0];
    assert.strictEqual(obj.$xp_token, `§f§c§2§${themeId.toString(16)}§${speed.toString(16)}§`);
    const texPath = path.join(RP, `${obj.$xp_texture}.png`);
    assert.ok(fs.existsSync(texPath), `Textura referenciada inexistente: ${obj.$xp_texture}.png`);
  }
}

console.log(`RGB XP BAR PACK VALIDATION OK: ${requiredJsons.length} JSONs, ${expectedPngs.length} PNGs, 14 layers + puente #text + cero ciclos + filtro §f§c§`);
