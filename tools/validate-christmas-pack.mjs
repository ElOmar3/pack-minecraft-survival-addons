#!/usr/bin/env node
/**
 * Guardrail de validación estructural y opcionalmente Microsoft Creator Tools (mct)
 * para resource_packs/christmas_event_rp y behavior_packs/christmas_event_addon.
 *
 * Uso:
 *   node tools/validate-christmas-pack.mjs          # Validación estructural rápida
 *   node tools/validate-christmas-pack.mjs --mct    # Incluye @minecraft/creator-tools validate main
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const RP = path.join(ROOT, "resource_packs", "christmas_event_rp");
const BP = path.join(ROOT, "behavior_packs", "christmas_event_addon");
const RUN_MCT = process.argv.includes("--mct");

const errors = [];
const warnings = [];

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function readJson(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  try {
    return JSON.parse(raw);
  } catch (e) {
    errors.push(`JSON inválido en ${path.relative(ROOT, filePath)}: ${e.message}`);
    return null;
  }
}

function rotatePoint(pt, rot, piv) {
  if (!rot || (rot[0] === 0 && rot[1] === 0 && rot[2] === 0)) return pt;
  const [px, py, pz] = piv || [0, 0, 0];
  let x = pt[0] - px;
  let y = pt[1] - py;
  let z = pt[2] - pz;
  const [rx, ry, rz] = rot.map((d) => (d * Math.PI) / 180);
  // X
  let c = Math.cos(rx), s = Math.sin(rx);
  [y, z] = [y * c + z * s, -y * s + z * c];
  // Y
  c = Math.cos(ry); s = Math.sin(ry);
  [x, z] = [x * c + z * s, -x * s + z * c];
  // Z
  c = Math.cos(rz); s = Math.sin(rz);
  [x, y] = [x * c - y * s, x * s + y * c];
  return [x + px, y + py, z + pz];
}

// 1. Parse all JSON files in RP, BP, world_config, manifest_addons.json
const jsonFiles = [
  ...walk(RP).filter((f) => f.endsWith(".json")),
  ...walk(BP).filter((f) => f.endsWith(".json")),
  path.join(ROOT, "manifest_addons.json"),
  path.join(ROOT, "world_config", "world_behavior_packs.json"),
  path.join(ROOT, "world_config", "world_resource_packs.json"),
];
let parsedCount = 0;
for (const jf of jsonFiles) {
  if (fs.existsSync(jf) && readJson(jf) !== null) parsedCount++;
}

// 2. Check item_texture.json & terrain_texture.json array compliance + texture existence
for (const [label, rel] of [
  ["item_texture.json", "textures/item_texture.json"],
  ["terrain_texture.json", "textures/terrain_texture.json"],
]) {
  const full = path.join(RP, rel);
  const data = readJson(full);
  if (!data?.texture_data) {
    errors.push(`Falta texture_data en ${rel}`);
    continue;
  }
  for (const [key, entry] of Object.entries(data.texture_data)) {
    if (!Array.isArray(entry?.textures)) {
      errors.push(`${label}: texture_data.${key}.textures debe ser un array (mct JSON:192/193)`);
      continue;
    }
    for (const texRel of entry.textures) {
      const pPng = path.join(RP, `${texRel}.png`);
      const pTga = path.join(RP, `${texRel}.tga`);
      if (!fs.existsSync(pPng) && !fs.existsSync(pTga)) {
        errors.push(`${label}: textura faltante para '${key}' -> ${texRel}`);
      }
    }
  }
}

// 3. Check 5 block geometries (bounds [-15..15, 0..23, -15..15], UVs, collision/selection boxes)
const blockGeoIds = new Set();
for (const gf of walk(path.join(RP, "models", "blocks")).filter((f) => f.endsWith(".geo.json"))) {
  const data = readJson(gf);
  if (!data?.["minecraft:geometry"]) continue;
  for (const g of data["minecraft:geometry"]) {
    const id = g.description?.identifier;
    const tw = g.description?.texture_width ?? 64;
    const th = g.description?.texture_height ?? 64;
    if (id) blockGeoIds.add(id);
    for (const b of g.bones || []) {
      for (const c of b.cubes || []) {
        const [ox, oy, oz] = c.origin;
        const [sx, sy, sz] = c.size;
        const corners = [
          [ox, oy, oz], [ox + sx, oy, oz], [ox, oy + sy, oz], [ox + sx, oy + sy, oz],
          [ox, oy, oz + sz], [ox + sx, oy, oz + sz], [ox, oy + sy, oz + sz], [ox + sx, oy + sy, oz + sz],
        ];
        for (const pt of corners) {
          const r = rotatePoint(pt, c.rotation, c.pivot || [ox + sx / 2, oy + sy / 2, oz + sz / 2]);
          if (r[0] < -15.01 || r[0] > 15.01 || r[2] < -15.01 || r[2] > 15.01 || r[1] < -0.01 || r[1] > 23.01) {
            errors.push(`Bloque ${id} fuera de límites Bedrock [-15..15, 0..23, -15..15]: (${r.map((n) => n.toFixed(2)).join(", ")})`);
            break;
          }
        }
        if (c.uv && typeof c.uv === "object" && !Array.isArray(c.uv)) {
          for (const [face, fv] of Object.entries(c.uv)) {
            const [u, v] = fv.uv;
            const [uw, vh] = fv.uv_size;
            if (u < 0 || v < 0 || u + uw > tw || v + vh > th) {
              errors.push(`UV fuera de rango en ${id} (${face}): [${u},${v}]+(${uw},${vh}) > ${tw}x${th}`);
            }
          }
        }
      }
    }
  }
}

for (const bf of walk(path.join(BP, "blocks")).filter((f) => f.endsWith(".json"))) {
  const data = readJson(bf);
  const comps = data?.["minecraft:block"]?.components;
  const id = data?.["minecraft:block"]?.description?.identifier || path.basename(bf);
  if (!comps) continue;
  const geoId = typeof comps["minecraft:geometry"] === "object" ? comps["minecraft:geometry"].identifier : comps["minecraft:geometry"];
  if (!blockGeoIds.has(geoId)) errors.push(`Bloque ${id} referencia geometría inexistente: ${geoId}`);
  if (typeof comps["minecraft:display_name"] !== "string" || !comps["minecraft:display_name"].trim()) {
    errors.push(`Bloque ${id}: minecraft:display_name debe ser un string directo (no objeto)`);
  }
  for (const boxKey of ["minecraft:collision_box", "minecraft:selection_box"]) {
    const box = comps[boxKey];
    if (box && typeof box === "object") {
      const [ox, oy, oz] = box.origin;
      const [sx, sy, sz] = box.size;
      if (ox < -8 || ox + sx > 8 || oy < 0 || oy + sy > 16 || oz < -8 || oz + sz > 8) {
        errors.push(`Bloque ${id} ${boxKey} fuera de [-8..8, 0..16, -8..8]`);
      }
    }
  }
}

// 4. Check entity geometries UVs and entity/*.entity.json cross-references
const entityGeoIds = new Set();
for (const gf of walk(path.join(RP, "models", "entity")).filter((f) => f.endsWith(".geo.json"))) {
  const data = readJson(gf);
  for (const g of data?.["minecraft:geometry"] || []) {
    const id = g.description?.identifier;
    const tw = g.description?.texture_width ?? 64;
    const th = g.description?.texture_height ?? 64;
    if (id) entityGeoIds.add(id);
    for (const b of g.bones || []) {
      for (const c of b.cubes || []) {
        if (c.uv && typeof c.uv === "object" && !Array.isArray(c.uv)) {
          for (const [face, fv] of Object.entries(c.uv)) {
            const [u, v] = fv.uv;
            const [uw, vh] = fv.uv_size;
            if (u < 0 || v < 0 || u + uw > tw || v + vh > th) {
              errors.push(`UV fuera de rango en ${id} (${face}): [${u},${v}]+(${uw},${vh}) > ${tw}x${th}`);
            }
          }
        }
      }
    }
  }
}

const rcIds = new Set();
for (const rcf of walk(path.join(RP, "render_controllers")).filter((f) => f.endsWith(".json"))) {
  const data = readJson(rcf);
  for (const id of Object.keys(data?.render_controllers || {})) rcIds.add(id);
}

for (const ef of walk(path.join(RP, "entity")).filter((f) => f.endsWith(".entity.json"))) {
  const data = readJson(ef);
  const fv = data?.format_version;
  const desc = data?.["minecraft:client_entity"]?.description;
  if (!desc) continue;
  const ovGeo = desc.geometry?.fcx_xmas_3d;
  if (ovGeo && !entityGeoIds.has(ovGeo)) {
    errors.push(`${path.basename(ef)} referencia geometría inexistente: ${ovGeo}`);
  }
  const ovTex = desc.textures?.fcx_xmas_3d;
  if (ovTex && !fs.existsSync(path.join(RP, `${ovTex}.png`))) {
    errors.push(`${path.basename(ef)} referencia textura inexistente: ${ovTex}`);
  }
  for (const rc of desc.render_controllers || []) {
    if (typeof rc === "string" && rc.startsWith("controller.render.fcx_") && !rcIds.has(rc)) {
      errors.push(`${path.basename(ef)} referencia render_controller inexistente: ${rc}`);
    }
    if (typeof rc === "object" && fv === "1.8.0") {
      errors.push(`${path.basename(ef)} usa condicional dict en render_controllers con format_version 1.8.0`);
    }
  }
}

// 5. Check .lang files in RP and BP (UTF-8 without BOM + dual item keys)
for (const base of [RP, BP]) {
  for (const lang of ["es_MX.lang", "es_ES.lang", "en_US.lang"]) {
    const lp = path.join(base, "texts", lang);
    if (!fs.existsSync(lp)) {
      errors.push(`Falta archivo de idioma: ${path.relative(ROOT, lp)}`);
      continue;
    }
    const buf = fs.readFileSync(lp);
    if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      errors.push(`BOM UTF-8 detectado en ${path.relative(ROOT, lp)}`);
    }
    const txt = buf.toString("utf8");
    for (const itemId of ["fcx:candy_cane", "fcx:christmas_cookie", "fcx:santa_hat", "fcx:christmas_gift_item"]) {
      if (!txt.includes(`item.${itemId}=`) || !txt.includes(`item.${itemId}.name=`)) {
        errors.push(`Falta clave dual para ${itemId} en ${path.relative(ROOT, lp)}`);
      }
    }
  }
}

// 6. Check RP total weight (< 2.0 MB) and manifest version sync
const rpFiles = walk(RP);
const rpBytes = rpFiles.reduce((acc, f) => acc + fs.statSync(f).size, 0);
const rpMb = rpBytes / (1024 * 1024);
if (rpMb > 2.0) warnings.push(`Peso del RP (${rpMb.toFixed(2)} MB) supera 2.0 MB`);

const rpMan = readJson(path.join(RP, "manifest.json"));
const bpMan = readJson(path.join(BP, "manifest.json"));
const wRp = readJson(path.join(ROOT, "world_config", "world_resource_packs.json")) || [];
const wBp = readJson(path.join(ROOT, "world_config", "world_behavior_packs.json")) || [];
const rpEntry = wRp.find((e) => e.pack_id === rpMan?.header?.uuid);
const bpEntry = wBp.find((e) => e.pack_id === bpMan?.header?.uuid);
if (JSON.stringify(rpEntry?.version) !== JSON.stringify(rpMan?.header?.version)) {
  errors.push(`Versión desincronizada entre RP manifest (${rpMan?.header?.version}) y world_resource_packs.json (${rpEntry?.version})`);
}
if (JSON.stringify(bpEntry?.version) !== JSON.stringify(bpMan?.header?.version)) {
  errors.push(`Versión desincronizada entre BP manifest (${bpMan?.header?.version}) y world_behavior_packs.json (${bpEntry?.version})`);
}

// 7. Optional Microsoft Creator Tools (mct) validation
if (RUN_MCT) {
  const tmpDir = path.join(ROOT, ".tmp", "mct_guardrail_bundle");
  const tmpOut = path.join(ROOT, ".tmp", "mct_guardrail_out");
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(tmpOut, { recursive: true, force: true });
    fs.mkdirSync(path.join(tmpDir, "behavior_packs"), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, "resource_packs"), { recursive: true });
    fs.cpSync(BP, path.join(tmpDir, "behavior_packs", "christmas_event_addon"), { recursive: true });
    fs.cpSync(RP, path.join(tmpDir, "resource_packs", "christmas_event_rp"), { recursive: true });

    const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
    const res = spawnSync(npxBin, ["-y", "@minecraft/creator-tools", "validate", "main", "-i", tmpDir, "-o", tmpOut, "--json"], {
      stdio: "pipe",
      encoding: "utf8",
      shell: process.platform === "win32",
    });
    const csvPath = path.join(tmpOut, "mct_guardrail_bundle.csv");
    if (fs.existsSync(csvPath)) {
      const lines = fs.readFileSync(csvPath, "utf8").split(/\r?\n/).slice(1);
      for (const line of lines) {
        if (!line.trim()) continue;
        const cols = line.split(",");
        const sev = (cols[2] || "").replace(/"/g, "").toUpperCase();
        if (sev.includes("ERROR")) errors.push(`[mct] ${line.slice(0, 180)}`);
        else if (sev.includes("WARN")) warnings.push(`[mct] ${line.slice(0, 180)}`);
      }
    } else if (res.status !== 0) {
      errors.push(`[mct] Falló ejecución (exit=${res.status}): ${(res.stderr || "").slice(0, 200)}`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(tmpOut, { recursive: true, force: true });
    const tmpRoot = path.join(ROOT, ".tmp");
    if (fs.existsSync(tmpRoot) && fs.readdirSync(tmpRoot).length === 0) {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  }
}

console.log(`[validate-christmas-pack] JSONs=${parsedCount} | RP=${rpFiles.length} archivos (${rpMb.toFixed(2)} MB) | mct=${RUN_MCT ? "ON" : "OFF"}`);
console.log(`[validate-christmas-pack] Errors=${errors.length} | Warnings=${warnings.length}`);
for (const w of warnings) console.warn("  WARN:", w);
for (const e of errors) console.error("  ERR :", e);

process.exit(errors.length > 0 ? 1 : 0);
