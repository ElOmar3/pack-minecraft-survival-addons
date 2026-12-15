#!/usr/bin/env node
/**
 * Validador estructural + Microsoft Creator Tools (mct) para
 * resource_packs/survival_plus_rp, behavior_packs/survival_utility_addon
 * y behavior_packs/survival_world_addon.
 *
 * Uso:
 *   node tools/validate-survival-plus-pack.mjs
 *   node tools/validate-survival-plus-pack.mjs --mct
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const RP = path.join(ROOT, "resource_packs", "survival_plus_rp");
const BP_UTIL = path.join(ROOT, "behavior_packs", "survival_utility_addon");
const BP_WORLD = path.join(ROOT, "behavior_packs", "survival_world_addon");
const BP_RPG = path.join(ROOT, "behavior_packs", "survival_rpg_addon");
const RUN_MCT = process.argv.includes("--mct");

const UTIL_ITEMS = [
  "mochila_cuero",
  "mochila_hierro",
  "mochila_diamante",
  "mochila_netherita",
  "silbato_mascotas",
];

const WORLD_ITEMS = [
  "tienda_jugador",
  "obelisco_waystone",
  "estacion_cocina",
  "cafe_espresso",
  "estofado_minero",
  "ceviche_buzo",
  "tacos_pastor",
  "pozole_volcanico",
  "carne_asada",
  "elixir_demoledor",
  "caldo_pollo",
  "pan_dulce",
  "chocolate_caliente",
  "jugo_energetico",
  "banquete_real",
];

const WORLD_RECIPES = [
  "tienda_jugador",
  "obelisco_waystone",
  "estacion_cocina",
  "cafe_espresso",
  "pan_dulce",
  "jugo_energetico",
];

const RPG_ITEMS = [
  "mesa_arcana",
  "pergamino_arcano",
  "esencia_arcana",
];

const ALL_ITEMS = [...UTIL_ITEMS, ...WORLD_ITEMS, ...RPG_ITEMS];

const PARTICLE_SPECS = [
  { file: "fcx_sp_pet_sparkle.particle.json", id: "fcx:sp_pet_sparkle" },
  { file: "fcx_sp_waystone_warp.particle.json", id: "fcx:sp_waystone_warp" },
  { file: "fcx_sp_shop_coin.particle.json", id: "fcx:sp_shop_coin" },
  { file: "fcx_sp_arcane_runes.particle.json", id: "fcx:sp_arcane_runes" },
  { file: "fcx_sp_rpg_levelup.particle.json", id: "fcx:sp_rpg_levelup" },
  { file: "fcx_sp_kitchen_steam.particle.json", id: "fcx:sp_kitchen_steam" },
];

const SFX_KEYS = [
  "fcx.sp.backpack_open",
  "fcx.sp.pet_whistle",
  "fcx.sp.pet_revive",
  "fcx.sp.qol_chain",
  "fcx.sp.shop_register",
  "fcx.sp.waystone_activate",
  "fcx.sp.waystone_warp",
  "fcx.sp.arcane_enchant",
  "fcx.sp.arcane_disenchant",
  "fcx.sp.rpg_levelup",
  "fcx.sp.kitchen_cook",
  "fcx.sp.gourmet_eat",
];

const PHASE4_NEW_OGG = new Set([
  "kitchen_cook.ogg",
  "gourmet_eat.ogg",
]);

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
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch (e) {
    errors.push(`JSON invalido en ${path.relative(ROOT, filePath)}: ${e.message}`);
    return null;
  }
}

// 1. JSONs
const jsonFiles = [
  ...walk(RP).filter((f) => f.endsWith(".json")),
  ...walk(BP_UTIL).filter((f) => f.endsWith(".json")),
  ...walk(BP_WORLD).filter((f) => f.endsWith(".json")),
  ...walk(BP_RPG).filter((f) => f.endsWith(".json")),
  path.join(ROOT, "manifest_addons.json"),
  path.join(ROOT, "world_config", "world_behavior_packs.json"),
  path.join(ROOT, "world_config", "world_resource_packs.json"),
];
let parsedCount = 0;
for (const jf of jsonFiles) {
  if (fs.existsSync(jf) && readJson(jf) !== null) parsedCount++;
}

// 2. Items, recetas y texturas 16x16 (23 acumulados)
const itemTexPath = path.join(RP, "textures", "item_texture.json");
const itemTex = readJson(itemTexPath);
const utilItemsFound = walk(path.join(BP_UTIL, "items")).filter((f) => f.endsWith(".json"));
const worldItemsFound = walk(path.join(BP_WORLD, "items")).filter((f) => f.endsWith(".json"));
const rpgItemsFound = walk(path.join(BP_RPG, "items")).filter((f) => f.endsWith(".json"));
const utilRecipesFound = walk(path.join(BP_UTIL, "recipes")).filter((f) => f.endsWith(".json"));
const worldRecipesFound = walk(path.join(BP_WORLD, "recipes")).filter((f) => f.endsWith(".json"));
const rpgRecipesFound = walk(path.join(BP_RPG, "recipes")).filter((f) => f.endsWith(".json"));

if (utilItemsFound.length !== UTIL_ITEMS.length) {
  errors.push(`survival_utility_addon: se esperaban ${UTIL_ITEMS.length} items, encontrados ${utilItemsFound.length}`);
}
if (worldItemsFound.length !== WORLD_ITEMS.length) {
  errors.push(`survival_world_addon: se esperaban ${WORLD_ITEMS.length} items, encontrados ${worldItemsFound.length}`);
}
if (rpgItemsFound.length !== RPG_ITEMS.length) {
  errors.push(`survival_rpg_addon: se esperaban ${RPG_ITEMS.length} items, encontrados ${rpgItemsFound.length}`);
}
if (utilRecipesFound.length !== UTIL_ITEMS.length) {
  errors.push(`survival_utility_addon: se esperaban ${UTIL_ITEMS.length} recetas, encontradas ${utilRecipesFound.length}`);
}
if (worldRecipesFound.length !== WORLD_RECIPES.length) {
  errors.push(`survival_world_addon: se esperaban ${WORLD_RECIPES.length} recetas, encontradas ${worldRecipesFound.length}`);
}
if (rpgRecipesFound.length !== RPG_ITEMS.length) {
  errors.push(`survival_rpg_addon: se esperaban ${RPG_ITEMS.length} recetas, encontradas ${rpgRecipesFound.length}`);
}

function verifyItemGroup(bpRoot, itemKeys, recipeKeys = itemKeys) {
  const recipeSet = new Set(recipeKeys);
  for (const key of itemKeys) {
    const texKey = `fcx_${key}`;
    const fullId = `fcx:${key}`;
    const itemFile = path.join(bpRoot, "items", `${texKey}.json`);
    const recFile = path.join(bpRoot, "recipes", `${texKey}.json`);
    const pngFile = path.join(RP, "textures", "items", `${texKey}.png`);

    if (!fs.existsSync(itemFile)) errors.push(`Falta item BP: ${path.relative(ROOT, itemFile)}`);
    else {
      const itemJson = readJson(itemFile);
      if (itemJson?.["minecraft:item"]?.description?.identifier !== fullId) {
        errors.push(`Item ${texKey}.json identifier inesperado`);
      }
    }

    if (recipeSet.has(key)) {
      if (!fs.existsSync(recFile)) errors.push(`Falta receta BP: ${path.relative(ROOT, recFile)}`);
      else {
        const recJson = readJson(recFile);
        const shaped = recJson?.["minecraft:recipe_shaped"];
        if (shaped?.result?.item !== fullId) errors.push(`Receta ${key}: result.item inesperado`);
        if (!Array.isArray(shaped?.unlock) || shaped.unlock.length === 0) {
          errors.push(`Receta ${key}: falta unlock obligatorio`);
        }
      }
    }

    const entry = itemTex?.texture_data?.[texKey];
    if (!Array.isArray(entry?.textures) || entry.textures.length === 0) {
      errors.push(`item_texture.json: falta array textures para ${texKey}`);
    }
    if (!fs.existsSync(pngFile)) {
      errors.push(`Falta textura RP: textures/items/${texKey}.png`);
    } else {
      const buf = fs.readFileSync(pngFile);
      if (buf.length < 24 || buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
        errors.push(`PNG invalido en textures/items/${texKey}.png`);
      } else {
        const width = buf.readUInt32BE(16);
        const height = buf.readUInt32BE(20);
        if (width !== 16 || height !== 16) {
          errors.push(`Icono ${texKey}.png debe ser 16x16, es ${width}x${height}`);
        }
      }
    }
  }
}

verifyItemGroup(BP_UTIL, UTIL_ITEMS);
verifyItemGroup(BP_WORLD, WORLD_ITEMS, WORLD_RECIPES);
verifyItemGroup(BP_RPG, RPG_ITEMS);

// 3. Entidad 3D compartida UNICA fcx:survival_prop (6 variantes 0..5 + atlas 128x128 + animaciones + RC)
const bpEntityPath = path.join(BP_WORLD, "entities", "fcx_survival_prop.json");
const dupRpgEntity = walk(path.join(BP_RPG, "entities")).filter((f) => f.endsWith(".json"));
const dupUtilEntity = walk(path.join(BP_UTIL, "entities")).filter((f) => f.endsWith(".json"));
if (dupRpgEntity.length > 0 || dupUtilEntity.length > 0) {
  errors.push("fcx:survival_prop no debe duplicarse en survival_rpg_addon ni survival_utility_addon");
}
const rpEntityPath = path.join(RP, "entity", "fcx_survival_prop.entity.json");
const rcPath = path.join(RP, "render_controllers", "fcx_survival_prop.render_controllers.json");
const animPath = path.join(RP, "animations", "fcx_survival_prop.animation.json");
const geoPath = path.join(RP, "models", "entity", "fcx_survival_prop.geo.json");
const atlasPath = path.join(RP, "textures", "entity", "survival_plus_atlas.png");

if (!fs.existsSync(bpEntityPath)) errors.push("Falta BP entity/fcx_survival_prop.json");
else {
  const bpEnt = readJson(bpEntityPath);
  const compGroups = bpEnt?.["minecraft:entity"]?.component_groups || {};
  const events = bpEnt?.["minecraft:entity"]?.events || {};
  for (let v = 0; v < 6; v++) {
    if (compGroups[`fcx:var_${v}`]?.["minecraft:variant"]?.value !== v) {
      errors.push(`fcx_survival_prop.json: falta component_group fcx:var_${v}`);
    }
    if (!events[`fcx:set_var_${v}`]) {
      errors.push(`fcx_survival_prop.json: falta event fcx:set_var_${v}`);
    }
  }
}

if (!fs.existsSync(rpEntityPath)) errors.push("Falta RP entity/fcx_survival_prop.entity.json");
else {
  const rpEnt = readJson(rpEntityPath);
  const desc = rpEnt?.["minecraft:client_entity"]?.description;
  if (desc?.identifier !== "fcx:survival_prop") errors.push("fcx_survival_prop.entity.json identifier incorrecto");
  if (Object.keys(desc?.geometry || {}).length !== 6) errors.push("fcx_survival_prop.entity.json debe declarar 6 geometrias");
}

if (!fs.existsSync(rcPath)) errors.push("Falta render_controller fcx_survival_prop");
else {
  const rcJson = readJson(rcPath);
  const arr = rcJson?.render_controllers?.["controller.render.fcx_survival_prop"]?.arrays?.geometries?.["Array.geos"];
  if (!Array.isArray(arr) || arr.length !== 6) errors.push("Render controller fcx_survival_prop debe tener 6 geometrias en Array.geos");
}

if (!fs.existsSync(animPath)) errors.push("Falta animations/fcx_survival_prop.animation.json");
else {
  const animJson = readJson(animPath);
  if (!animJson?.animations?.["animation.fcx_survival_prop.waystone_crystal_float"] ||
      !animJson?.animations?.["animation.fcx_survival_prop.shop_awning_idle"] ||
      !animJson?.animations?.["animation.fcx_survival_prop.arcane_book_float"] ||
      !animJson?.animations?.["animation.fcx_survival_prop.kitchen_pot_simmer"]) {
    errors.push("Faltan animaciones esperadas en fcx_survival_prop.animation.json");
  }
}

if (!fs.existsSync(geoPath)) errors.push("Falta models/entity/fcx_survival_prop.geo.json");
else {
  const geoJson = readJson(geoPath);
  const geos = geoJson?.["minecraft:geometry"];
  if (!Array.isArray(geos) || geos.length !== 6) {
    errors.push(`fcx_survival_prop.geo.json debe contener 6 modelos, tiene ${Array.isArray(geos) ? geos.length : 0}`);
  }
}

if (!fs.existsSync(atlasPath)) errors.push("Falta textures/entity/survival_plus_atlas.png");
else {
  const buf = fs.readFileSync(atlasPath);
  if (buf.length < 24 || buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    errors.push("PNG invalido en survival_plus_atlas.png");
  } else if (buf.readUInt32BE(16) !== 128 || buf.readUInt32BE(20) !== 128) {
    errors.push("survival_plus_atlas.png debe ser 128x128");
  }
}

// 4. 3 Particulas 1.10.0 + textura
const particleTexPath = path.join(RP, "textures", "particle", "fcx_sp_spark.png");
if (!fs.existsSync(particleTexPath)) errors.push("Falta textura particles: textures/particle/fcx_sp_spark.png");

for (const ps of PARTICLE_SPECS) {
  const pPath = path.join(RP, "particles", ps.file);
  if (!fs.existsSync(pPath)) {
    errors.push(`Falta particula particles/${ps.file}`);
  } else {
    const pJson = readJson(pPath);
    if (pJson?.format_version !== "1.10.0") errors.push(`Particula ${ps.file} debe usar format_version 1.10.0`);
    if (pJson?.particle_effect?.description?.identifier !== ps.id) {
      errors.push(`Identifier de particula incorrecto en ${ps.file}`);
    }
    if (pJson?.particle_effect?.description?.basic_render_parameters?.material !== "particles_add") {
      errors.push(`Material de particula debe ser particles_add en ${ps.file}`);
    }
  }
}

// 5. Audio OGG Vorbis (7 SFX: 4 Paso 1 + 3 Paso 2 < 40 KB)
const sndDef = readJson(path.join(RP, "sounds", "sound_definitions.json"));
const sndKeys = Object.keys(sndDef?.sound_definitions || {});
if (sndKeys.length !== SFX_KEYS.length) {
  errors.push(`Se esperaban ${SFX_KEYS.length} sound_definitions, encontradas: ${sndKeys.length}`);
}
const uniqueOggFiles = new Set();
for (const sk of SFX_KEYS) {
  const def = sndDef?.sound_definitions?.[sk];
  if (!def || !Array.isArray(def.sounds) || def.sounds.length === 0) {
    errors.push(`sound_definitions.json: falta ${sk}`);
    continue;
  }
  for (const s of def.sounds) {
    const ogg = path.join(RP, `${s.name}.ogg`);
    if (!fs.existsSync(ogg)) errors.push(`Falta archivo de sonido: ${s.name}.ogg`);
    else uniqueOggFiles.add(ogg);
  }
}

const ffprobeCheck = spawnSync("ffprobe", ["-version"], { stdio: "pipe", encoding: "utf8" });
const hasFfprobe = !ffprobeCheck.error && ffprobeCheck.status === 0;
const VORBIS_SIG = Buffer.from("vorbis", "ascii");
let audioErrCount = 0;
let totalSfxBytes = 0;
let phase4SfxBytes = 0;

for (const oggPath of uniqueOggFiles) {
  const fileName = path.basename(oggPath);
  const fileSize = fs.statSync(oggPath).size;
  totalSfxBytes += fileSize;
  if (PHASE4_NEW_OGG.has(fileName)) phase4SfxBytes += fileSize;
  if (fileSize <= 0) {
    errors.push(`Archivo de audio vacio (0 bytes): ${fileName}`);
    audioErrCount++;
    continue;
  }
  if (hasFfprobe) {
    const probe = spawnSync("ffprobe", [
      "-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels",
      "-of", "json", oggPath,
    ], { stdio: "pipe", encoding: "utf8" });
    if (probe.status !== 0) {
      errors.push(`ffprobe fallo en ${fileName}`);
      audioErrCount++;
    } else {
      try {
        const pJson = JSON.parse(probe.stdout || "{}");
        const st = pJson.streams?.[0];
        if (!st || st.codec_name !== "vorbis" || Number(st.sample_rate) !== 22050 || Number(st.channels) !== 1) {
          errors.push(`Audio invalido en ${fileName}: ${JSON.stringify(st)}`);
          audioErrCount++;
        }
      } catch (e) {
        errors.push(`ffprobe JSON invalido en ${fileName}`);
        audioErrCount++;
      }
    }
  } else {
    const fd = fs.openSync(oggPath, "r");
    try {
      const head = Buffer.alloc(Math.min(fileSize, 64));
      fs.readSync(fd, head, 0, head.length, 0);
      if (head.length < 4 || head.subarray(0, 4).toString("ascii") !== "OggS") {
        errors.push(`Cabecera OggS invalida en ${fileName}`);
        audioErrCount++;
      } else if (!head.includes(VORBIS_SIG)) {
        errors.push(`Firma vorbis ausente en ${fileName}`);
        audioErrCount++;
      }
    } finally {
      fs.closeSync(fd);
    }
  }
}

if (phase4SfxBytes >= 30 * 1024) {
  errors.push(`Peso de los 2 nuevos SFX Cocina Gourmet ${(phase4SfxBytes / 1024).toFixed(2)} KB >= 30 KB`);
}
if (totalSfxBytes >= 170 * 1024) {
  errors.push(`Peso combinado 12 SFX ${(totalSfxBytes / 1024).toFixed(2)} KB >= 170 KB`);
}

const audioStatus = hasFfprobe
  ? `ffprobe=ON (${uniqueOggFiles.size} OGG OK, ${(totalSfxBytes / 1024).toFixed(2)} KB)`
  : `ffprobe=OFF (fallback OggS/Vorbis ${audioErrCount === 0 ? "OK" : "FAIL"}, ${(totalSfxBytes / 1024).toFixed(2)} KB)`;
if (!hasFfprobe) {
  console.log(`[validate-survival-plus-pack] Aviso audio: ${audioStatus}`);
}

// 6. Traducciones duales sin BOM en RP + 3 BPs
const langSpecs = [
  { base: RP, keys: ALL_ITEMS, needEntity: true },
  { base: BP_UTIL, keys: UTIL_ITEMS, needEntity: false },
  { base: BP_WORLD, keys: WORLD_ITEMS, needEntity: true },
  { base: BP_RPG, keys: RPG_ITEMS, needEntity: false },
];
for (const spec of langSpecs) {
  const langsFile = path.join(spec.base, "texts", "languages.json");
  if (!fs.existsSync(langsFile)) errors.push(`Falta ${path.relative(ROOT, langsFile)}`);
  for (const lang of ["es_MX.lang", "es_ES.lang", "en_US.lang"]) {
    const lp = path.join(spec.base, "texts", lang);
    if (!fs.existsSync(lp)) {
      errors.push(`Falta idioma: ${path.relative(ROOT, lp)}`);
      continue;
    }
    const buf = fs.readFileSync(lp);
    if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      errors.push(`BOM UTF-8 detectado en ${path.relative(ROOT, lp)}`);
    }
    const txt = buf.toString("utf8");
    for (const k of spec.keys) {
      if (!txt.includes(`item.fcx:${k}=`) || !txt.includes(`item.fcx:${k}.name=`)) {
        errors.push(`Falta clave dual para fcx:${k} en ${path.relative(ROOT, lp)}`);
      }
    }
    if (spec.needEntity && !txt.includes("entity.fcx:survival_prop.name=")) {
      errors.push(`Falta entity.fcx:survival_prop.name en ${path.relative(ROOT, lp)}`);
    }
  }
}

// 7. Integracion ecosistema (main.js, lag_cleaner, shop, pyro_combat, SQLite daemon, database)
const utilMainJs = fs.readFileSync(path.join(BP_UTIL, "scripts", "main.js"), "utf8");
const worldMainJs = fs.readFileSync(path.join(BP_WORLD, "scripts", "main.js"), "utf8");
const rpgMainJs = fs.readFileSync(path.join(BP_RPG, "scripts", "main.js"), "utf8");
const shopJs = fs.readFileSync(path.join(ROOT, "behavior_packs", "shop_addon", "scripts", "main.js"), "utf8");
const lagJs = fs.readFileSync(path.join(ROOT, "behavior_packs", "lag_cleaner_addon", "scripts", "main.js"), "utf8");
const pyroJs = fs.readFileSync(path.join(ROOT, "behavior_packs", "pyro_combat_addon", "scripts", "main.js"), "utf8");
const daemonJs = fs.readFileSync(path.join(ROOT, "bridge", "sqlite-daemon.js"), "utf8");
const dbJs = fs.readFileSync(path.join(ROOT, "bridge", "database.js"), "utf8");

if (!utilMainJs.includes("fcx_ac_break_grace_until")) {
  errors.push("survival_utility_addon/scripts/main.js debe registrar fcx_ac_break_grace_until");
}
if (!worldMainJs.includes("fcx_ac_move_grace_until")) {
  errors.push("survival_world_addon/scripts/main.js debe registrar fcx_ac_move_grace_until");
}
if (!worldMainJs.includes("__sqlite_is_hydrated_v3__")) {
  errors.push("survival_world_addon/scripts/main.js debe respetar __sqlite_is_hydrated_v3__");
}
if (!rpgMainJs.includes("__sqlite_is_hydrated_v3__")) {
  errors.push("survival_rpg_addon/scripts/main.js debe respetar __sqlite_is_hydrated_v3__");
}
for (const key of ALL_ITEMS) {
  if (key === "estacion_cocina" || key === "elixir_demoledor" || key === "banquete_real" ||
      !WORLD_ITEMS.includes(key) || key === "tienda_jugador" || key === "obelisco_waystone") {
    if (!lagJs.includes(`"fcx:${key}"`)) {
      errors.push(`lag_cleaner_addon: falta fcx:${key} en VALUABLE_ITEM_IDS`);
    }
  }
}
if (!lagJs.includes('"fcx:survival_prop"')) {
  errors.push("lag_cleaner_addon: falta fcx:survival_prop en isProtectedEntity");
}
if (!pyroJs.includes('"fcx:survival_prop"')) {
  errors.push("pyro_combat_addon: falta proteccion de fcx:survival_prop");
}
if (!pyroJs.includes('"fcx_rpg_blast_resist"')) {
  errors.push("pyro_combat_addon: falta hook fcx_rpg_blast_resist para Blindaje Anti-Polvora");
}
for (const shopReq of [
  "fcx:mochila_cuero", "fcx:silbato_mascotas", "fcx:tienda_jugador",
  "fcx:obelisco_waystone", "fcx:mesa_arcana", "fcx:pergamino_arcano", "fcx:esencia_arcana",
  "fcx:estacion_cocina",
]) {
  if (!shopJs.includes(`"${shopReq}"`)) errors.push(`shop_addon: falta ${shopReq}`);
}
for (const addonName of ["survival_utility_addon", "survival_world_addon", "survival_rpg_addon"]) {
  if (!daemonJs.includes(`'${addonName}'`)) {
    errors.push(`bridge/sqlite-daemon.js: falta ${addonName} en KNOWN_ADDONS`);
  }
}
for (const keyReq of [
  "bp_inv_", "pets_db_", "player_shops_db", "waystones_db",
  "offline_payouts_db", "kitchen_stations_db", "rpg_skills_db", "arcane_tables_db",
]) {
  if (!dbJs.includes(keyReq)) errors.push(`bridge/database.js: falta proteccion de clave ${keyReq}`);
}

// 8. Registro de manifests en world_config y manifest_addons.json
const rpMan = readJson(path.join(RP, "manifest.json"));
const bpUtilMan = readJson(path.join(BP_UTIL, "manifest.json"));
const bpWorldMan = readJson(path.join(BP_WORLD, "manifest.json"));
const bpRpgMan = readJson(path.join(BP_RPG, "manifest.json"));
const wRp = readJson(path.join(ROOT, "world_config", "world_resource_packs.json")) || [];
const wBp = readJson(path.join(ROOT, "world_config", "world_behavior_packs.json")) || [];
const mAddons = readJson(path.join(ROOT, "manifest_addons.json"));

const wRpEntry = wRp.find((e) => e.pack_id === rpMan?.header?.uuid);
const wUtilEntry = wBp.find((e) => e.pack_id === bpUtilMan?.header?.uuid);
const wWorldEntry = wBp.find((e) => e.pack_id === bpWorldMan?.header?.uuid);
const wRpgEntry = wBp.find((e) => e.pack_id === bpRpgMan?.header?.uuid);

if (!wRpEntry) errors.push("RP UUID no registrado en world_resource_packs.json");
else if (JSON.stringify(wRpEntry.version) !== JSON.stringify(rpMan?.header?.version)) errors.push("RP version desincronizada");
if (!wUtilEntry) errors.push("survival_utility_addon UUID no registrado en world_behavior_packs.json");
if (!wWorldEntry) errors.push("survival_world_addon UUID no registrado en world_behavior_packs.json");
else if (JSON.stringify(wWorldEntry.version) !== JSON.stringify(bpWorldMan?.header?.version)) errors.push("survival_world_addon version desincronizada");
if (!wRpgEntry) errors.push("survival_rpg_addon UUID no registrado en world_behavior_packs.json");
else if (JSON.stringify(wRpgEntry.version) !== JSON.stringify(bpRpgMan?.header?.version)) errors.push("survival_rpg_addon version desincronizada");

const actualBpCount = fs.readdirSync(path.join(ROOT, "behavior_packs")).filter((d) =>
  fs.existsSync(path.join(ROOT, "behavior_packs", d, "manifest.json"))
).length;
const actualRpCount = fs.readdirSync(path.join(ROOT, "resource_packs")).filter((d) =>
  fs.existsSync(path.join(ROOT, "resource_packs", d, "manifest.json"))
).length;

if (mAddons?.total_packs !== actualBpCount) {
  errors.push(`manifest_addons.json total_packs debe ser ${actualBpCount}, es ${mAddons?.total_packs}`);
}
if (!Array.isArray(mAddons?.packs) || mAddons.packs.length !== actualBpCount) {
  errors.push(`manifest_addons.json packs.length (${mAddons?.packs?.length}) != behavior_packs (${actualBpCount})`);
}
if (wBp.length !== actualBpCount) {
  errors.push(`world_behavior_packs.json tiene ${wBp.length} entradas, esperadas ${actualBpCount}`);
}
if (mAddons?.total_resource_packs !== actualRpCount) {
  errors.push(`manifest_addons.json total_resource_packs debe ser ${actualRpCount}, es ${mAddons?.total_resource_packs}`);
}
if (!Array.isArray(mAddons?.resource_packs) || mAddons.resource_packs.length !== actualRpCount) {
  errors.push(`manifest_addons.json resource_packs.length (${mAddons?.resource_packs?.length}) != resource_packs (${actualRpCount})`);
}
if (wRp.length !== actualRpCount) {
  errors.push(`world_resource_packs.json tiene ${wRp.length} entradas, esperadas ${actualRpCount}`);
}
if (!mAddons?.packs?.some((p) => p.folder === "survival_utility_addon" && p.uuid === bpUtilMan?.header?.uuid)) {
  errors.push("manifest_addons.json: falta survival_utility_addon");
}
if (!mAddons?.packs?.some((p) => p.folder === "survival_world_addon" && p.uuid === bpWorldMan?.header?.uuid)) {
  errors.push("manifest_addons.json: falta survival_world_addon");
}
if (!mAddons?.packs?.some((p) => p.folder === "survival_rpg_addon" && p.uuid === bpRpgMan?.header?.uuid)) {
  errors.push("manifest_addons.json: falta survival_rpg_addon");
}
const rpAddonMeta = mAddons?.resource_packs?.find((p) => p.folder === "survival_plus_rp");
if (!rpAddonMeta || JSON.stringify(rpAddonMeta.version) !== JSON.stringify(rpMan?.header?.version)) {
  errors.push("manifest_addons.json: survival_plus_rp faltante o desincronizado");
}

const rpFiles = walk(RP);
const rpKb = rpFiles.reduce((acc, f) => acc + fs.statSync(f).size, 0) / 1024;

// 9. MCT
if (RUN_MCT) {
  const tmpDir = path.join(ROOT, ".tmp", "mct_survival_plus_bundle");
  const tmpOut = path.join(ROOT, ".tmp", "mct_survival_plus_out");
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.rmSync(tmpOut, { recursive: true, force: true });
    fs.mkdirSync(path.join(tmpDir, "behavior_packs"), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, "resource_packs"), { recursive: true });
    fs.cpSync(BP_UTIL, path.join(tmpDir, "behavior_packs", "survival_utility_addon"), { recursive: true });
    fs.cpSync(BP_WORLD, path.join(tmpDir, "behavior_packs", "survival_world_addon"), { recursive: true });
    fs.cpSync(BP_RPG, path.join(tmpDir, "behavior_packs", "survival_rpg_addon"), { recursive: true });
    fs.cpSync(RP, path.join(tmpDir, "resource_packs", "survival_plus_rp"), { recursive: true });

    const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
    const res = spawnSync(npxBin, ["-y", "@minecraft/creator-tools", "validate", "main", "-i", tmpDir, "-o", tmpOut, "--json"], {
      stdio: "pipe",
      encoding: "utf8",
      shell: process.platform === "win32",
    });
    const csvPath = path.join(tmpOut, "mct_survival_plus_bundle.csv");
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
      errors.push(`[mct] Fallo ejecucion (exit=${res.status}): ${(res.stderr || "").slice(0, 220)}`);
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

console.log(`[validate-survival-plus-pack] JSONs=${parsedCount} | RP=${rpFiles.length} archivos (${rpKb.toFixed(2)} KB) | ${audioStatus} | mct=${RUN_MCT ? "ON" : "OFF"}`);
console.log(`[validate-survival-plus-pack] Errors=${errors.length} | Warnings=${warnings.length}`);
for (const w of warnings) console.warn("  WARN:", w);
for (const e of errors) console.error("  ERR :", e);

process.exit(errors.length > 0 || warnings.length > 0 ? 1 : 0);
