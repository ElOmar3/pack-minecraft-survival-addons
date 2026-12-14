#!/usr/bin/env node
/**
 * Validador estructural + Microsoft Creator Tools (mct) para
 * resource_packs/pyro_combat_rp y behavior_packs/pyro_combat_addon.
 *
 * Uso:
 *   node tools/validate-pyro-combat-pack.mjs
 *   node tools/validate-pyro-combat-pack.mjs --mct
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const RP = path.join(ROOT, "resource_packs", "pyro_combat_rp");
const BP = path.join(ROOT, "behavior_packs", "pyro_combat_addon");
const RUN_MCT = process.argv.includes("--mct");

const ITEM_KEYS = [
  "cara_diablo", "garra_tigre", "bomba_napalm", "mina_cebollon",
  "bazuca_cohete", "trabuco_chispas", "vela_belica", "buscapies_cazador",
  "barril_polvora", "manojo_dinamita", "mortero_artilleria", "bateria_caos_50",
  "bomba_cegadora", "granada_criogenica", "bomba_impulso", "torpedo_agua",
  "carga_c4_polvora", "detonador_remoto", "taladro_tunel", "torito_infernal",
  "lluvia_cohetes", "bateria_apocalipsis_150",
];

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

// 1. JSONs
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

// 2. item_texture.json
const itemTexPath = path.join(RP, "textures", "item_texture.json");
const itemTex = readJson(itemTexPath);
if (!itemTex?.texture_data) {
  errors.push("Falta texture_data en item_texture.json");
} else {
  for (const key of ITEM_KEYS) {
    const entry = itemTex.texture_data[`fcx_${key}`];
    if (!Array.isArray(entry?.textures) || entry.textures.length === 0) {
      errors.push(`item_texture.json: falta array textures para fcx_${key}`);
    } else {
      for (const texRel of entry.textures) {
        if (!fs.existsSync(path.join(RP, `${texRel}.png`))) {
          errors.push(`item_texture.json: textura faltante -> ${texRel}.png`);
        }
      }
    }
  }
}

// 3. Modelos 3D, Render Controllers y Entity
const entityGeoIds = new Set();
for (const gf of walk(path.join(RP, "models", "entity")).filter((f) => f.endsWith(".geo.json"))) {
  const data = readJson(gf);
  for (const g of data?.["minecraft:geometry"] || []) {
    const id = g.description?.identifier;
    const tw = g.description?.texture_width ?? 128;
    const th = g.description?.texture_height ?? 128;
    if (id) entityGeoIds.add(id);
    for (const b of g.bones || []) {
      for (const c of b.cubes || []) {
        if (c.uv && typeof c.uv === "object" && !Array.isArray(c.uv)) {
          for (const [face, fv] of Object.entries(c.uv)) {
            const [u, v] = fv.uv;
            const [uw, vh] = fv.uv_size;
            if (u < 0 || v < 0 || u + uw > tw || v + vh > th) {
              errors.push(`UV fuera de rango en ${id}.${face}: [${u},${v}]+(${uw},${vh}) > ${tw}x${th}`);
            }
          }
        }
      }
    }
  }
}
if (entityGeoIds.size !== 16) errors.push(`Se esperaban 16 geometrías en RP, encontradas: ${entityGeoIds.size}`);

// 4. Partículas y sonidos
const particles = walk(path.join(RP, "particles")).filter((f) => f.endsWith(".particle.json"));
if (particles.length !== 7) errors.push(`Se esperaban 7 partículas, encontradas: ${particles.length}`);

const sndDef = readJson(path.join(RP, "sounds", "sound_definitions.json"));
const sndKeys = Object.keys(sndDef?.sound_definitions || {});
if (sndKeys.length !== 14) errors.push(`Se esperaban 14 sound_definitions, encontradas: ${sndKeys.length}`);
for (const sk of sndKeys) {
  for (const s of sndDef.sound_definitions[sk]?.sounds || []) {
    const ogg = path.join(RP, `${s.name}.ogg`);
    if (!fs.existsSync(ogg)) errors.push(`Falta archivo de sonido: ${s.name}.ogg`);
  }
}

// 5. Items, recetas y traducciones duales sin BOM
const bpItems = walk(path.join(BP, "items")).filter((f) => f.endsWith(".json"));
const bpRecipes = walk(path.join(BP, "recipes")).filter((f) => f.endsWith(".json"));
if (bpItems.length !== 22) errors.push(`Se esperaban 22 ítems BP, encontrados: ${bpItems.length}`);
if (bpRecipes.length !== 22) errors.push(`Se esperaban 22 recetas BP, encontradas: ${bpRecipes.length}`);

for (const base of [RP, BP]) {
  for (const lang of ["es_MX.lang", "es_ES.lang", "en_US.lang"]) {
    const lp = path.join(base, "texts", lang);
    if (!fs.existsSync(lp)) {
      errors.push(`Falta idioma: ${path.relative(ROOT, lp)}`);
      continue;
    }
    const buf = fs.readFileSync(lp);
    if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      errors.push(`BOM UTF-8 detectado en ${path.relative(ROOT, lp)}`);
    }
    const txt = buf.toString("utf8");
    if (!txt.includes("entity.fcx:pyro_combat_prop.name=")) {
      errors.push(`Falta entity.fcx:pyro_combat_prop.name= en ${path.relative(ROOT, lp)}`);
    }
    for (const k of ITEM_KEYS) {
      if (!txt.includes(`item.fcx:${k}=`) || !txt.includes(`item.fcx:${k}.name=`)) {
        errors.push(`Falta clave dual para fcx:${k} en ${path.relative(ROOT, lp)}`);
      }
    }
  }
}

// 6. Manifest sync + peso total RP
const rpFiles = walk(RP);
const rpBytes = rpFiles.reduce((acc, f) => acc + fs.statSync(f).size, 0);
const rpKb = rpBytes / 1024;
const rpMan = readJson(path.join(RP, "manifest.json"));
const bpMan = readJson(path.join(BP, "manifest.json"));
const wRp = readJson(path.join(ROOT, "world_config", "world_resource_packs.json")) || [];
const wBp = readJson(path.join(ROOT, "world_config", "world_behavior_packs.json")) || [];
const wRpEntry = wRp.find((e) => e.pack_id === rpMan?.header?.uuid);
const wBpEntry = wBp.find((e) => e.pack_id === bpMan?.header?.uuid);
if (!wRpEntry) errors.push("RP UUID no registrado en world_resource_packs.json");
else if (JSON.stringify(wRpEntry.version) !== JSON.stringify(rpMan?.header?.version)) errors.push("RP version desincronizada en world_resource_packs.json");
if (!wBpEntry) errors.push("BP UUID no registrado en world_behavior_packs.json");
else if (JSON.stringify(wBpEntry.version) !== JSON.stringify(bpMan?.header?.version)) errors.push("BP version desincronizada en world_behavior_packs.json");

// 7. MCT
if (RUN_MCT) {
  const tmpDir = path.join(ROOT, ".tmp", "mct_pyro_bundle");
  const tmpOut = path.join(ROOT, ".tmp", "mct_pyro_out");
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(tmpOut, { recursive: true, force: true });
    fs.mkdirSync(path.join(tmpDir, "behavior_packs"), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, "resource_packs"), { recursive: true });
    fs.cpSync(BP, path.join(tmpDir, "behavior_packs", "pyro_combat_addon"), { recursive: true });
    fs.cpSync(RP, path.join(tmpDir, "resource_packs", "pyro_combat_rp"), { recursive: true });

    const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
    const res = spawnSync(npxBin, ["-y", "@minecraft/creator-tools", "validate", "main", "-i", tmpDir, "-o", tmpOut, "--json"], {
      stdio: "pipe",
      encoding: "utf8",
      shell: process.platform === "win32",
    });
    const csvPath = path.join(tmpOut, "mct_pyro_bundle.csv");
    if (fs.existsSync(csvPath)) {
      const lines = fs.readFileSync(csvPath, "utf8").split(/\r?\n/).slice(1);
      for (const line of lines) {
        if (!line.trim()) continue;
        const cols = line.split(",");
        const sev = (cols[2] || "").replace(/"/g, "").toUpperCase();
        if (sev.includes("ERROR")) errors.push(`[mct] ${line.slice(0, 220)}`);
        else if (sev.includes("WARN")) warnings.push(`[mct] ${line.slice(0, 220)}`);
      }
    } else if (res.status !== 0) {
      errors.push(`[mct] Falló ejecución (exit=${res.status}): ${(res.stderr || "").slice(0, 220)}`);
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

console.log(`[validate-pyro-combat-pack] JSONs=${parsedCount} | RP=${rpFiles.length} archivos (${rpKb.toFixed(2)} KB) | mct=${RUN_MCT ? "ON" : "OFF"}`);
console.log(`[validate-pyro-combat-pack] Errors=${errors.length} | Warnings=${warnings.length}`);
for (const w of warnings) console.warn("  WARN:", w);
for (const e of errors) console.error("  ERR :", e);

process.exit(errors.length > 0 || warnings.length > 0 ? 1 : 0);
