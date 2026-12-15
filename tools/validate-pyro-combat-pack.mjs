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
  "bomba_singularidad", "cohete_tormenta", "bomba_sismica", "tornado_fuego",
  "rayo_orbital", "bomba_antigravedad", "geiser_magma", "esfera_plasma",
  "enjambre_cohetes", "bateria_supernova_300",
  "rueda_catalina", "dragon_fuego", "prisma_laser", "cohete_helice",
  "bomba_toxica", "lluvia_meteoros", "mina_catapulta", "bomba_domino",
  "bomba_crono",
  "dron_kamikaze", "bomba_portal", "torreta_pirotecnica", "pinata_explosiva",
  "cadena_tesla", "disco_sierra", "ventisca_glacial", "fiesta_confeti",
  "bateria_armagedon_500",
];

const PHASE3_MATRIX = [
  { key: "bomba_singularidad", variant: 16, particle: "fcx:pc_void_vortex", sfx: "fcx.pc.void_implode" },
  { key: "cohete_tormenta", variant: 17, particle: "fcx:pc_tesla_arc", sfx: "fcx.pc.tesla_zap" },
  { key: "bomba_sismica", variant: 18, particle: "fcx:pc_shrapnel_spark", sfx: "fcx.pc.seismic_quake" },
  { key: "tornado_fuego", variant: 19, particle: "fcx:pc_fire_rain", sfx: "fcx.pc.napalm_ignite" },
  { key: "rayo_orbital", variant: 20, particle: "fcx:pc_orbital_beam", sfx: "fcx.pc.orbital_charge" },
  { key: "bomba_antigravedad", variant: 21, particle: "fcx:pc_plasma_orb", sfx: "fcx.pc.shockwave_boom" },
  { key: "geiser_magma", variant: 22, particle: "fcx:pc_fire_rain", sfx: "fcx.pc.seismic_quake" },
  { key: "esfera_plasma", variant: 23, particle: "fcx:pc_plasma_orb", sfx: "fcx.pc.plasma_bounce" },
  { key: "enjambre_cohetes", variant: 24, particle: "fcx:pc_plasma_orb", sfx: "fcx.pc.swarm_whine" },
  { key: "bateria_supernova_300", variant: 25, particle: "fcx:pc_orbital_beam", sfx: "fcx.pc.orbital_charge" },
];
const PHASE3_NEW_PARTICLES = [
  "fcx:pc_void_vortex", "fcx:pc_tesla_arc", "fcx:pc_orbital_beam", "fcx:pc_plasma_orb",
];
const PHASE3_NEW_SFX = [
  "fcx.pc.void_implode", "fcx.pc.tesla_zap", "fcx.pc.seismic_quake",
  "fcx.pc.orbital_charge", "fcx.pc.plasma_bounce", "fcx.pc.swarm_whine",
];

const PHASE4A_MATRIX = [
  { key: "rueda_catalina", variant: 26, anim: "catalina_spin", particle: "fcx:pc_helix_spark", sfx: "fcx.pc.wheel_whirl" },
  { key: "dragon_fuego", variant: 27, anim: "dragon_undulate", particle: "fcx:pc_meteor_trail", sfx: "fcx.pc.dragon_roar" },
  { key: "prisma_laser", variant: 28, anim: "prism_rotate", particle: "fcx:pc_laser_beam", sfx: "fcx.pc.laser_hum" },
  { key: "cohete_helice", variant: 29, anim: "helix_spin", particle: "fcx:pc_helix_spark", sfx: "fcx.pc.rocket_whoosh" },
  { key: "bomba_toxica", variant: 30, anim: "fuse_pulse", particle: "fcx:pc_toxic_cloud", sfx: "fcx.pc.toxic_hiss" },
  { key: "lluvia_meteoros", variant: 31, anim: "fuse_pulse", particle: "fcx:pc_meteor_trail", sfx: "fcx.pc.airstrike_siren" },
  { key: "mina_catapulta", variant: 32, anim: "catapult_boing", particle: "fcx:pc_thick_smoke", sfx: "fcx.pc.catapult_boing" },
  { key: "bomba_domino", variant: 33, anim: "fuse_pulse", particle: "fcx:pc_helix_spark", sfx: "fcx.pc.plasma_bounce" },
  { key: "bomba_crono", variant: 34, anim: "chrono_float", particle: "fcx:pc_chrono_spark", sfx: "fcx.pc.chrono_tick" },
];
const PHASE4A_NEW_PARTICLES = [
  "fcx:pc_laser_beam", "fcx:pc_toxic_cloud", "fcx:pc_meteor_trail",
  "fcx:pc_chrono_spark", "fcx:pc_helix_spark",
];
const PHASE4A_NEW_SFX = [
  "fcx.pc.wheel_whirl", "fcx.pc.dragon_roar", "fcx.pc.laser_hum",
  "fcx.pc.toxic_hiss", "fcx.pc.catapult_boing", "fcx.pc.chrono_tick",
];

const PHASE4B_MATRIX = [
  { key: "dron_kamikaze", variant: 35, anim: "drone_rotors", particle: "fcx:pc_helix_spark", sfx: "fcx.pc.drone_buzz" },
  { key: "bomba_portal", variant: 36, anim: "portal_pulse", particle: "fcx:pc_portal_rift", sfx: "fcx.pc.portal_warp" },
  { key: "torreta_pirotecnica", variant: 37, anim: "turret_aim", particle: "fcx:pc_shrapnel_spark", sfx: "fcx.pc.turret_fire" },
  { key: "pinata_explosiva", variant: 38, anim: "pinata_swing", particle: "fcx:pc_confetti_burst", sfx: "fcx.pc.pinata_burst" },
  { key: "cadena_tesla", variant: 39, anim: "tesla_buzz", particle: "fcx:pc_tesla_arc", sfx: "fcx.pc.tesla_zap" },
  { key: "disco_sierra", variant: 40, anim: "sawblade_spin", particle: "fcx:pc_saw_sparks", sfx: "fcx.pc.sawblade_whir" },
  { key: "ventisca_glacial", variant: 41, anim: "blizzard_spin", particle: "fcx:pc_blizzard_gust", sfx: "fcx.pc.cryo_shatter" },
  { key: "fiesta_confeti", variant: 42, anim: "fuse_pulse", particle: "fcx:pc_confetti_burst", sfx: "fcx.pc.party_horn_boom" },
  { key: "bateria_armagedon_500", variant: 43, anim: "armageddon_charge", particle: "fcx:pc_orbital_beam", sfx: "fcx.pc.orbital_charge" },
];
const PHASE4B_NEW_PARTICLES = [
  "fcx:pc_confetti_burst", "fcx:pc_blizzard_gust", "fcx:pc_portal_rift", "fcx:pc_saw_sparks",
];
const PHASE4B_NEW_SFX = [
  "fcx.pc.drone_buzz", "fcx.pc.portal_warp", "fcx.pc.turret_fire",
  "fcx.pc.pinata_burst", "fcx.pc.sawblade_whir", "fcx.pc.party_horn_boom",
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
if (entityGeoIds.size !== 44) errors.push(`Se esperaban 44 geometrías en RP, encontradas: ${entityGeoIds.size}`);

const bpProp = readJson(path.join(BP, "entities", "fcx_pyro_combat_prop.json"));
const rpEntity = readJson(path.join(RP, "entity", "fcx_pyro_combat_prop.entity.json"));
const rpRc = readJson(path.join(RP, "render_controllers", "fcx_pyro_combat_prop.render_controllers.json"));
const rpAnims = readJson(path.join(RP, "animations", "fcx_pyro_combat.animation.json"));
const rcGeos = rpRc?.render_controllers?.["controller.render.fcx_pyro_combat_prop"]?.arrays?.geometries?.["Array.geos"] || [];
const clientGeos = Object.values(rpEntity?.["minecraft:client_entity"]?.description?.geometry || {});
if (rcGeos.length !== 44) errors.push(`Render controller Array.geos debe tener 44 entradas, tiene: ${rcGeos.length}`);
if (clientGeos.length !== 44) errors.push(`Client entity debe tener 44 geometrías, tiene: ${clientGeos.length}`);
for (let v = 0; v < 44; v++) {
  if (!bpProp?.["minecraft:entity"]?.component_groups?.[`fcx:var_${v}`]) {
    errors.push(`BP entity: falta component_group fcx:var_${v}`);
  }
  if (!bpProp?.["minecraft:entity"]?.events?.[`fcx:set_var_${v}`]) {
    errors.push(`BP entity: falta evento fcx:set_var_${v}`);
  }
}

// 4. Partículas y sonidos
const particles = walk(path.join(RP, "particles")).filter((f) => f.endsWith(".particle.json"));
if (particles.length !== 20) errors.push(`Se esperaban 20 partículas, encontradas: ${particles.length}`);

const sndDef = readJson(path.join(RP, "sounds", "sound_definitions.json"));
const sndKeys = Object.keys(sndDef?.sound_definitions || {});
if (sndKeys.length !== 32) errors.push(`Se esperaban 32 sound_definitions, encontradas: ${sndKeys.length}`);
const uniqueOggFiles = new Set();
for (const sk of sndKeys) {
  for (const s of sndDef.sound_definitions[sk]?.sounds || []) {
    const ogg = path.join(RP, `${s.name}.ogg`);
    if (!fs.existsSync(ogg)) errors.push(`Falta archivo de sonido: ${s.name}.ogg`);
    else uniqueOggFiles.add(ogg);
  }
}
const ffprobeCheck = spawnSync("ffprobe", ["-version"], { stdio: "pipe", encoding: "utf8" });
const hasFfprobe = !ffprobeCheck.error && ffprobeCheck.status === 0;
const VORBIS_SIG = Buffer.from("vorbis", "ascii");
let audioErrCount = 0;

for (const oggPath of uniqueOggFiles) {
  const fileName = path.basename(oggPath);
  const fileSize = fs.statSync(oggPath).size;
  if (fileSize <= 0) {
    errors.push(`Archivo de audio vacío (0 bytes): ${fileName}`);
    audioErrCount++;
    continue;
  }

  if (hasFfprobe) {
    const probe = spawnSync("ffprobe", [
      "-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels",
      "-of", "json", oggPath,
    ], { stdio: "pipe", encoding: "utf8" });
    if (probe.status !== 0) {
      errors.push(`ffprobe falló en ${fileName}`);
      audioErrCount++;
    } else {
      try {
        const pJson = JSON.parse(probe.stdout || "{}");
        const st = pJson.streams?.[0];
        if (!st || st.codec_name !== "vorbis" || Number(st.sample_rate) !== 22050 || Number(st.channels) !== 1) {
          errors.push(`Audio inválido en ${fileName}: ${JSON.stringify(st)}`);
          audioErrCount++;
        }
      } catch (e) {
        errors.push(`ffprobe JSON inválido en ${fileName}`);
        audioErrCount++;
      }
    }
  } else {
    const fd = fs.openSync(oggPath, "r");
    try {
      const head = Buffer.alloc(Math.min(fileSize, 64));
      fs.readSync(fd, head, 0, head.length, 0);
      if (head.length < 4 || head.subarray(0, 4).toString("ascii") !== "OggS") {
        errors.push(`Cabecera OggS inválida en ${fileName}`);
        audioErrCount++;
      } else if (!head.includes(VORBIS_SIG)) {
        errors.push(`Firma vorbis ausente en los primeros 64 bytes de ${fileName}`);
        audioErrCount++;
      }
    } finally {
      fs.closeSync(fd);
    }
  }
}

const audioStatus = hasFfprobe
  ? `ffprobe=ON (${uniqueOggFiles.size} OGG OK)`
  : `ffprobe=OFF (fallback OggS/Vorbis ${audioErrCount === 0 ? "OK" : "FAIL"})`;
if (!hasFfprobe) {
  console.log(`[validate-pyro-combat-pack] Aviso audio: ${audioStatus}`);
}

// 5. Items, recetas y traducciones duales sin BOM
const bpItems = walk(path.join(BP, "items")).filter((f) => f.endsWith(".json"));
const bpRecipes = walk(path.join(BP, "recipes")).filter((f) => f.endsWith(".json"));
if (bpItems.length !== 50) errors.push(`Se esperaban 50 ítems BP, encontrados: ${bpItems.length}`);
if (bpRecipes.length !== 50) errors.push(`Se esperaban 50 recetas BP, encontradas: ${bpRecipes.length}`);

for (const key of ITEM_KEYS) {
  const itemFile = path.join(BP, "items", `fcx_${key}.json`);
  const recFile = path.join(BP, "recipes", `fcx_${key}.json`);
  const pngFile = path.join(RP, "textures", "items", `fcx_${key}.png`);
  if (!fs.existsSync(itemFile)) errors.push(`Falta ítem BP: items/fcx_${key}.json`);
  if (!fs.existsSync(recFile)) errors.push(`Falta receta BP: recipes/fcx_${key}.json`);
  else {
    const recJson = readJson(recFile);
    const outItem = recJson?.["minecraft:recipe_shaped"]?.result?.item;
    if (outItem !== `fcx:${key}`) errors.push(`Receta ${key}: result.item inesperado (${outItem})`);
  }
  if (!fs.existsSync(pngFile)) errors.push(`Falta textura RP: textures/items/fcx_${key}.png`);
}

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

// 6. Auditoría programática Fase 3 (Matriz 10/10, guardias exóticos, tienda, lag_cleaner, rayo único)
const mainJs = fs.readFileSync(path.join(BP, "scripts", "main.js"), "utf8");
const shopJs = fs.readFileSync(path.join(ROOT, "behavior_packs", "shop_addon", "scripts", "main.js"), "utf8");
const lagJs = fs.readFileSync(path.join(ROOT, "behavior_packs", "lag_cleaner_addon", "scripts", "main.js"), "utf8");

if (!mainJs.includes("function canApplyExoticEffect(")) {
  errors.push("main.js: falta función obligatoria canApplyExoticEffect()");
}
for (const pId of PHASE3_NEW_PARTICLES) {
  if (!mainJs.includes(`"${pId}"`)) errors.push(`main.js: no referencia nueva partícula ${pId}`);
}
for (const sId of PHASE3_NEW_SFX) {
  if (!mainJs.includes(`"${sId}"`)) errors.push(`main.js: no referencia nuevo sonido ${sId}`);
  if (!sndKeys.includes(sId)) errors.push(`sound_definitions.json: falta sonido ${sId}`);
}

const lightningMatches = mainJs.match(/minecraft:lightning_bolt/g) || [];
if (lightningMatches.length !== 1) {
  errors.push(`main.js: se esperaba exactamente 1 ocurrencia de minecraft:lightning_bolt, encontradas: ${lightningMatches.length}`);
} else {
  const fnIdx = mainJs.indexOf("function spawnProtectedLightningBolt(");
  const boltIdx = mainJs.indexOf("minecraft:lightning_bolt");
  if (fnIdx === -1 || boltIdx < fnIdx || boltIdx - fnIdx > 1400) {
    errors.push("main.js: minecraft:lightning_bolt debe estar dentro de spawnProtectedLightningBolt()");
  } else {
    const fnSlice = mainJs.slice(fnIdx, boltIdx + 120);
    if (!fnSlice.includes("canApplyExoticEffect") || !fnSlice.includes("isAreaBlockedByZoneOrSpawn") || !fnSlice.includes("isBlockBreakEnabled") || !fnSlice.includes("isPlayerDamageEnabled")) {
      errors.push("main.js: spawnProtectedLightningBolt() debe verificar Spawn/claims y ambos toggles admin");
    }
  }
}

let phase3OkCount = 0;
for (const spec of PHASE3_MATRIX) {
  const fullId = `fcx:${spec.key}`;
  let itemOk = true;
  if (!mainJs.includes(`"${fullId}"`)) {
    errors.push(`main.js: falta implementación de ${fullId}`);
    itemOk = false;
  }
  if (!mainJs.includes(spec.particle)) {
    errors.push(`main.js: falta partícula ${spec.particle} para ${fullId}`);
    itemOk = false;
  }
  if (!mainJs.includes(spec.sfx)) {
    errors.push(`main.js: falta SFX ${spec.sfx} para ${fullId}`);
    itemOk = false;
  }
  if (!shopJs.includes(`"${fullId}"`)) {
    errors.push(`shop_addon/scripts/main.js: falta ${fullId}`);
    itemOk = false;
  }
  if (!lagJs.includes(`"${fullId}"`)) {
    errors.push(`lag_cleaner_addon/scripts/main.js: falta ${fullId} en VALUABLE_ITEM_IDS`);
    itemOk = false;
  }
  if (itemOk) phase3OkCount++;
}

// 6B. Auditoría programática Fase 4A (Matriz 9/9, animaciones, nuevas partículas/SFX, tienda, lag_cleaner)
for (const pId of PHASE4A_NEW_PARTICLES) {
  if (!mainJs.includes(`"${pId}"`)) errors.push(`main.js: no referencia nueva partícula Fase 4A ${pId}`);
}
for (const sId of PHASE4A_NEW_SFX) {
  if (!mainJs.includes(`"${sId}"`)) errors.push(`main.js: no referencia nuevo sonido Fase 4A ${sId}`);
  if (!sndKeys.includes(sId)) errors.push(`sound_definitions.json: falta sonido Fase 4A ${sId}`);
}

let phase4aOkCount = 0;
for (const spec of PHASE4A_MATRIX) {
  const fullId = `fcx:${spec.key}`;
  let itemOk = true;
  if (!mainJs.includes(`"${fullId}"`)) {
    errors.push(`main.js: falta implementación de ${fullId}`);
    itemOk = false;
  }
  if (!mainJs.includes(spec.particle)) {
    errors.push(`main.js: falta partícula ${spec.particle} para ${fullId}`);
    itemOk = false;
  }
  if (!mainJs.includes(spec.sfx)) {
    errors.push(`main.js: falta SFX ${spec.sfx} para ${fullId}`);
    itemOk = false;
  }
  const animDef = rpAnims?.animations?.[`animation.fcx_pyro_combat.${spec.anim}`];
  const clientAnim = rpEntity?.["minecraft:client_entity"]?.description?.animations?.[spec.anim];
  if (!animDef || !clientAnim) {
    errors.push(`Animación ${spec.anim} faltante en RP para ${fullId}`);
    itemOk = false;
  }
  if (!shopJs.includes(`"${fullId}"`)) {
    errors.push(`shop_addon/scripts/main.js: falta ${fullId}`);
    itemOk = false;
  }
  if (!lagJs.includes(`"${fullId}"`)) {
    errors.push(`lag_cleaner_addon/scripts/main.js: falta ${fullId} en VALUABLE_ITEM_IDS`);
    itemOk = false;
  }
  if (itemOk) phase4aOkCount++;
}

// 6C. Auditoría programática Fase 4B + Cobertura total 50/50
if (!mainJs.includes("function areSameClan(")) {
  errors.push("main.js: falta helper obligatorio areSameClan()");
}
for (const pId of PHASE4B_NEW_PARTICLES) {
  if (!mainJs.includes(`"${pId}"`)) errors.push(`main.js: no referencia nueva partícula Fase 4B ${pId}`);
}
for (const sId of PHASE4B_NEW_SFX) {
  if (!mainJs.includes(`"${sId}"`)) errors.push(`main.js: no referencia nuevo sonido Fase 4B ${sId}`);
  if (!sndKeys.includes(sId)) errors.push(`sound_definitions.json: falta sonido Fase 4B ${sId}`);
}

let phase4bOkCount = 0;
for (const spec of PHASE4B_MATRIX) {
  const fullId = `fcx:${spec.key}`;
  let itemOk = true;
  if (!mainJs.includes(`"${fullId}"`)) {
    errors.push(`main.js: falta implementación de ${fullId}`);
    itemOk = false;
  }
  if (!mainJs.includes(spec.particle)) {
    errors.push(`main.js: falta partícula ${spec.particle} para ${fullId}`);
    itemOk = false;
  }
  if (!mainJs.includes(spec.sfx)) {
    errors.push(`main.js: falta SFX ${spec.sfx} para ${fullId}`);
    itemOk = false;
  }
  const animDef = rpAnims?.animations?.[`animation.fcx_pyro_combat.${spec.anim}`];
  const clientAnim = rpEntity?.["minecraft:client_entity"]?.description?.animations?.[spec.anim];
  if (!animDef || !clientAnim) {
    errors.push(`Animación ${spec.anim} faltante en RP para ${fullId}`);
    itemOk = false;
  }
  if (!shopJs.includes(`"${fullId}"`)) {
    errors.push(`shop_addon/scripts/main.js: falta ${fullId}`);
    itemOk = false;
  }
  if (!lagJs.includes(`"${fullId}"`)) {
    errors.push(`lag_cleaner_addon/scripts/main.js: falta ${fullId} en VALUABLE_ITEM_IDS`);
    itemOk = false;
  }
  if (itemOk) phase4bOkCount++;
}

let totalItemsOkCount = 0;
for (const key of ITEM_KEYS) {
  const fullId = `fcx:${key}`;
  const hasItem = fs.existsSync(path.join(BP, "items", `fcx_${key}.json`));
  const hasRec = fs.existsSync(path.join(BP, "recipes", `fcx_${key}.json`));
  const hasPng = fs.existsSync(path.join(RP, "textures", "items", `fcx_${key}.png`));
  const hasTex = Boolean(itemTex?.texture_data?.[`fcx_${key}`]);
  const inMain = mainJs.includes(`"${fullId}"`);
  const inShop = shopJs.includes(`"${fullId}"`);
  const inLag = lagJs.includes(`"${fullId}"`);
  if (!inMain) errors.push(`main.js: falta referencia total para ${fullId}`);
  if (!inShop) errors.push(`shop_addon/scripts/main.js: falta referencia total para ${fullId}`);
  if (!inLag) errors.push(`lag_cleaner_addon/scripts/main.js: falta referencia total para ${fullId}`);
  if (hasItem && hasRec && hasPng && hasTex && inMain && inShop && inLag) {
    totalItemsOkCount++;
  }
}

// 7. Manifest sync + peso total RP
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

// 8. MCT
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

console.log(`[validate-pyro-combat-pack] JSONs=${parsedCount} | RP=${rpFiles.length} archivos (${rpKb.toFixed(2)} KB) | ${audioStatus} | mct=${RUN_MCT ? "ON" : "OFF"}`);
if (phase3OkCount === PHASE3_MATRIX.length && errors.length === 0) {
  console.log(`[validate-pyro-combat-pack] PHASE3_MATRIX_OK (${phase3OkCount}/${PHASE3_MATRIX.length})`);
}
if (phase4aOkCount === PHASE4A_MATRIX.length && errors.length === 0) {
  console.log(`[validate-pyro-combat-pack] PHASE4A_MATRIX_OK (${phase4aOkCount}/${PHASE4A_MATRIX.length})`);
}
if (phase4bOkCount === PHASE4B_MATRIX.length && errors.length === 0) {
  console.log(`[validate-pyro-combat-pack] PHASE4B_MATRIX_OK (${phase4bOkCount}/${PHASE4B_MATRIX.length})`);
}
if (totalItemsOkCount === 50 && errors.length === 0) {
  console.log(`[validate-pyro-combat-pack] TOTAL_ITEMS_OK (${totalItemsOkCount}/50)`);
}
console.log(`[validate-pyro-combat-pack] Errors=${errors.length} | Warnings=${warnings.length}`);
for (const w of warnings) console.warn("  WARN:", w);
for (const e of errors) console.error("  ERR :", e);

process.exit(errors.length > 0 || warnings.length > 0 ? 1 : 0);
