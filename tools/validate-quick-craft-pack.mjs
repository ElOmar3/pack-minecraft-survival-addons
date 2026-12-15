#!/usr/bin/env node
/**
 * Validador integral de resource_packs/quick_craft_rp/ + behavior_packs/quick_craft_addon/ + world_config.
 * Uso: node tools/validate-quick-craft-pack.mjs
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const RP = path.join(ROOT, "resource_packs", "quick_craft_rp");
const BP = path.join(ROOT, "behavior_packs", "quick_craft_addon");

const errors = [];

function readJson(p) {
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch (e) {
    errors.push(`JSON inválido (${path.relative(ROOT, p)}): ${e.message}`);
    return null;
  }
}

function readPngDimensions(filePath) {
  if (!fs.existsSync(filePath)) {
    errors.push(`Falta PNG: ${path.relative(ROOT, filePath)}`);
    return null;
  }
  const buf = fs.readFileSync(filePath);
  const sig = buf.subarray(0, 8);
  const expectedSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!sig.equals(expectedSig)) {
    errors.push(`PNG inválido (${path.relative(ROOT, filePath)}): cabecera incorrecta`);
    return null;
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height, size: buf.length };
}

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

// 1. Validar todos los JSON de quick_craft_rp y quick_craft_addon/manifest.json
const rpJsonFiles = walkFiles(RP).filter((f) => f.endsWith(".json"));
for (const f of rpJsonFiles) readJson(f);

const rpManifest = readJson(path.join(RP, "manifest.json"));
const bpManifest = readJson(path.join(BP, "manifest.json"));
const worldBps = readJson(path.join(ROOT, "world_config", "world_behavior_packs.json"));
const worldRps = readJson(path.join(ROOT, "world_config", "world_resource_packs.json"));

if (rpManifest) {
  if (rpManifest.format_version !== 2) errors.push("quick_craft_rp manifest format_version !== 2");
  if (!Array.isArray(rpManifest.header?.version) || rpManifest.header.version.join(".") !== "1.0.0") {
    errors.push("quick_craft_rp version !== 1.0.0");
  }
  if (!Array.isArray(rpManifest.header?.min_engine_version) || rpManifest.header.min_engine_version.join(".") !== "1.26.0") {
    errors.push("quick_craft_rp min_engine_version !== 1.26.0");
  }
}

if (bpManifest) {
  if (bpManifest.format_version !== 2) errors.push("quick_craft_addon manifest format_version !== 2");
  if (!Array.isArray(bpManifest.header?.version) || bpManifest.header.version.join(".") !== "1.0.0") {
    errors.push("quick_craft_addon version !== 1.0.0");
  }
  const deps = bpManifest.dependencies || [];
  if (!deps.some((d) => d.module_name === "@minecraft/server" && d.version === "2.11.0")) {
    errors.push("quick_craft_addon falta dependencia @minecraft/server 2.11.0");
  }
  if (!deps.some((d) => d.module_name === "@minecraft/server-ui" && d.version === "2.3.0")) {
    errors.push("quick_craft_addon falta dependencia @minecraft/server-ui 2.3.0");
  }
}

if (Array.isArray(worldBps) && bpManifest) {
  if (!worldBps.some((p) => p.pack_id === bpManifest.header.uuid)) {
    errors.push("quick_craft_addon no registrado en world_config/world_behavior_packs.json");
  }
}
if (Array.isArray(worldRps) && rpManifest) {
  if (!worldRps.some((p) => p.pack_id === rpManifest.header.uuid)) {
    errors.push("quick_craft_rp no registrado en world_config/world_resource_packs.json");
  }
}

// 2. Validar PNGs y nineslice metadata
const expectedPngs = [
  ["pack_icon.png", 128, 128],
  ["textures/ui/fcx_quick_craft/stack_btn_default.png", 24, 24],
  ["textures/ui/fcx_quick_craft/stack_btn_hover.png", 24, 24],
  ["textures/ui/fcx_quick_craft/stack_btn_pressed.png", 24, 24],
  ["textures/ui/fcx_quick_craft/stack_badge_64.png", 16, 8],
];

const pngSummary = [];
for (const [rel, w, h] of expectedPngs) {
  const dims = readPngDimensions(path.join(RP, rel));
  if (dims) {
    if (dims.width !== w || dims.height !== h) {
      errors.push(`${rel}: dimensiones ${dims.width}x${dims.height} !== esperadas ${w}x${h}`);
    }
    pngSummary.push(`${rel} (${dims.width}x${dims.height}, ${dims.size}B)`);
  }
}

for (const base of ["stack_btn_default", "stack_btn_hover", "stack_btn_pressed"]) {
  const meta = readJson(path.join(RP, "textures", "ui", "fcx_quick_craft", `${base}.json`));
  if (!meta || meta.nineslice_size !== 3 || !Array.isArray(meta.base_size)) {
    errors.push(`Falta o inválido nineslice JSON para ${base}`);
  }
}

// 3. Validar _ui_defs.json, rutas de texturas y contrato de bindings
const uiDefs = readJson(path.join(RP, "ui", "_ui_defs.json"));
if (!uiDefs || !Array.isArray(uiDefs.ui_defs) || !uiDefs.ui_defs.includes("ui/fcx_quick_craft_common.json")) {
  errors.push("_ui_defs.json debe incluir ui/fcx_quick_craft_common.json");
}
for (const defPath of uiDefs?.ui_defs || []) {
  if (!fs.existsSync(path.join(RP, defPath))) {
    errors.push(`_ui_defs.json apunta a archivo inexistente: ${defPath}`);
  }
}

const commonUi = readJson(path.join(RP, "ui", "fcx_quick_craft_common.json"));
const commonText = JSON.stringify(commonUi || {});
for (const tex of ["stack_btn_default", "stack_btn_hover", "stack_btn_pressed", "stack_badge_64"]) {
  const ref = `textures/ui/fcx_quick_craft/${tex}`;
  if (!commonText.includes(ref)) {
    errors.push(`fcx_quick_craft_common.json no referencia ${ref}`);
  }
  if (!fs.existsSync(path.join(RP, `${ref}.png`))) {
    errors.push(`Falta textura referenciada ${ref}.png`);
  }
}

// Verificar overlays no destructivos y bindings reales de Bedrock 1.26
const invClassic = readJson(path.join(RP, "ui", "inventory_screen.json"));
if (invClassic?.namespace !== "crafting") errors.push("ui/inventory_screen.json namespace !== crafting");
if (!invClassic?.work_bench_panel_3x3?.modifications?.[0]?.value?.[0]?.["quick_craft_3x3_grid@fcx_quick_craft.stack_craft_grid_wrapper"]) {
  errors.push("ui/inventory_screen.json falta modificación no destructiva en work_bench_panel_3x3");
}
if (!invClassic?.crafting_panel_2x2?.modifications?.[0]?.value?.[0]?.["quick_craft_2x2_grid@fcx_quick_craft.stack_craft_grid_wrapper"]) {
  errors.push("ui/inventory_screen.json falta modificación no destructiva en crafting_panel_2x2");
}
if (!JSON.stringify(invClassic).includes("button.crafting_output_tertiary")) {
  errors.push("ui/inventory_screen.json debe apuntar a button.crafting_output_tertiary");
}

const invPocket = readJson(path.join(RP, "ui", "inventory_screen_pocket.json"));
if (invPocket?.namespace !== "crafting_pocket") errors.push("ui/inventory_screen_pocket.json namespace !== crafting_pocket");
if (!invPocket?.survival_panel_pocket?.modifications?.[0]?.value?.[0]?.["quick_craft_pocket_2x2_grid@fcx_quick_craft.stack_craft_grid_wrapper"]) {
  errors.push("ui/inventory_screen_pocket.json falta modificación en survival_panel_pocket");
}
if (!invPocket?.survival_panel_crafting_pocket?.modifications?.[0]?.value?.[0]?.["quick_craft_pocket_3x3_grid@fcx_quick_craft.stack_craft_grid_wrapper"]) {
  errors.push("ui/inventory_screen_pocket.json falta modificación en survival_panel_crafting_pocket");
}

const scClassic = readJson(path.join(RP, "ui", "stonecutter_screen.json"));
if (scClassic?.namespace !== "stonecutter") errors.push("ui/stonecutter_screen.json namespace !== stonecutter");
if (!JSON.stringify(scClassic).includes("button.container_auto_place")) {
  errors.push("ui/stonecutter_screen.json debe usar button.container_auto_place");
}

const scPocket = readJson(path.join(RP, "ui", "stonecutter_screen_pocket.json"));
if (scPocket?.namespace !== "stonecutter_pocket") errors.push("ui/stonecutter_screen_pocket.json namespace !== stonecutter_pocket");
if (!scPocket?.["stonecutter_content_stack_panel/panel/stack_panel/result_item_slot_holder"]?.modifications) {
  errors.push("ui/stonecutter_screen_pocket.json falta ruta exacta result_item_slot_holder");
}

// 4. Validar texts/
const langs = readJson(path.join(RP, "texts", "languages.json"));
if (!Array.isArray(langs) || !langs.includes("es_MX") || !langs.includes("en_US")) {
  errors.push("texts/languages.json debe incluir es_MX y en_US");
}
for (const lang of ["es_MX", "en_US"]) {
  const lp = path.join(RP, "texts", `${lang}.lang`);
  if (!fs.existsSync(lp) || !fs.readFileSync(lp, "utf8").includes("fcx.quick_craft.stack_btn=")) {
    errors.push(`Falta o incompleto texts/${lang}.lang`);
  }
}

if (errors.length > 0) {
  console.error("QUICK CRAFT PACK VALIDATION FAILED:");
  for (const e of errors) console.error(" -", e);
  process.exit(1);
}

console.log(`QUICK CRAFT PACK VALIDATION OK: ${rpJsonFiles.length} JSONs, ${pngSummary.length} PNGs (${pngSummary.join("; ")})`);
