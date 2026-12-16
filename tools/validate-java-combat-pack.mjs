#!/usr/bin/env node
/**
 * Validador integral de resource_packs/java_combat_rp + enlace BP/RP/Catálogo v1.21.0.
 * Uso: node tools/validate-java-combat-pack.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const RP = path.join(ROOT, "resource_packs", "java_combat_rp");
const BP = path.join(ROOT, "behavior_packs", "java_combat_addon");

const EXPECTED_SOUNDS = [
  ["fcx.combat.attack.strong", "sounds/fcx_combat/attack_strong"],
  ["fcx.combat.attack.weak", "sounds/fcx_combat/attack_weak"],
  ["fcx.combat.attack.crit", "sounds/fcx_combat/attack_crit"],
  ["fcx.combat.attack.sweep", "sounds/fcx_combat/attack_sweep"],
  ["fcx.combat.attack.knockback", "sounds/fcx_combat/attack_knockback"],
  ["fcx.combat.attack.nodamage", "sounds/fcx_combat/attack_nodamage"],
  ["fcx.combat.shield.block", "sounds/fcx_combat/shield_block"],
  ["fcx.combat.shield.break", "sounds/fcx_combat/shield_break"],
];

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

// 1. Validar todos los JSON del RP + world_config + manifest_addons + catalog
const rpFiles = walkFiles(RP);
const rpJsonFiles = rpFiles.filter((f) => f.endsWith(".json"));
for (const jf of rpJsonFiles) readJson(jf);

const worldBp = readJson(path.join(ROOT, "world_config", "world_behavior_packs.json"));
const worldRp = readJson(path.join(ROOT, "world_config", "world_resource_packs.json"));
const manifestAddons = readJson(path.join(ROOT, "manifest_addons.json"));
const catalog = readJson(path.join(ROOT, "web-catalog", "catalog.json"));
const rpManifest = readJson(path.join(RP, "manifest.json"));
const bpManifest = readJson(path.join(BP, "manifest.json"));

// 2. Verificar manifest RP y registro global
if (rpManifest?.header?.uuid !== "38b1f35a-9c87-4fd0-a48a-1cb49159f431") {
  errors.push("java_combat_rp/manifest.json UUID inesperado");
}
const expectedRpVer = rpManifest?.header?.version?.join(".");
const expectedBpVer = bpManifest?.header?.version?.join(".");
if (!worldRp?.some((e) => e.pack_id === rpManifest?.header?.uuid && e.version?.join(".") === expectedRpVer)) {
  errors.push(`world_resource_packs.json no registra java_combat_rp ${expectedRpVer}`);
}
if (!worldBp?.some((e) => e.pack_id === bpManifest?.header?.uuid && e.version?.join(".") === expectedBpVer)) {
  errors.push(`world_behavior_packs.json no registra java_combat_addon ${expectedBpVer}`);
}
const actualBpCount = fs.readdirSync(path.join(ROOT, "behavior_packs")).filter((d) =>
  fs.existsSync(path.join(ROOT, "behavior_packs", d, "manifest.json"))
).length;
const actualRpCount = fs.readdirSync(path.join(ROOT, "resource_packs")).filter((d) =>
  fs.existsSync(path.join(ROOT, "resource_packs", d, "manifest.json"))
).length;
if (!manifestAddons?.release_version || manifestAddons?.total_packs !== actualBpCount || manifestAddons?.total_resource_packs !== actualRpCount) {
  errors.push(`manifest_addons.json desincronizado (${manifestAddons?.total_packs} BP / ${manifestAddons?.total_resource_packs} RP vs ${actualBpCount} BP / ${actualRpCount} RP reales)`);
}
if (!manifestAddons?.packs?.some((p) => p.folder === "java_combat_addon" && p.uuid === bpManifest?.header?.uuid && p.version?.join(".") === expectedBpVer)) {
  errors.push(`manifest_addons.json no registra java_combat_addon ${expectedBpVer}`);
}
if (!manifestAddons?.resource_packs?.some((p) => p.folder === "java_combat_rp" && p.uuid === rpManifest?.header?.uuid && p.version?.join(".") === expectedRpVer)) {
  errors.push(`manifest_addons.json no registra java_combat_rp ${expectedRpVer}`);
}

// 3. Verificar pack_icon y partícula fcx_sweep.png + sweep_attack.particle.json
const iconDim = readPngDimensions(path.join(RP, "pack_icon.png"));
if (!iconDim || iconDim.width !== 128 || iconDim.height !== 128) {
  errors.push(`pack_icon.png dimensiones esperadas 128x128, obtenido: ${JSON.stringify(iconDim)}`);
}
const sweepDim = readPngDimensions(path.join(RP, "textures", "particle", "fcx_sweep.png"));
if (!sweepDim || sweepDim.width !== 256 || sweepDim.height !== 32) {
  errors.push(`fcx_sweep.png dimensiones esperadas 256x32, obtenido: ${JSON.stringify(sweepDim)}`);
}

const particle = readJson(path.join(RP, "particles", "sweep_attack.particle.json"));
if (particle?.format_version !== "1.10.0") errors.push("sweep_attack.particle.json format_version != 1.10.0");
if (particle?.particle_effect?.description?.identifier !== "fcx:sweep_attack") {
  errors.push("sweep_attack.particle.json identifier != fcx:sweep_attack");
}
const pTex = particle?.particle_effect?.description?.basic_render_parameters?.texture;
if (!fs.existsSync(path.join(RP, `${pTex}.png`))) {
  errors.push(`Textura de partícula faltante: ${pTex}.png`);
}

// 4. Verificar 8 OGG Vorbis + sound_definitions.json
const sndDefs = readJson(path.join(RP, "sounds", "sound_definitions.json"));
if (sndDefs?.format_version !== "1.14.0") errors.push("sound_definitions.json format_version != 1.14.0");
for (const [sndId, sndRel] of EXPECTED_SOUNDS) {
  const def = sndDefs?.sound_definitions?.[sndId];
  if (!def || def.sounds?.[0]?.name !== sndRel) {
    errors.push(`sound_definitions.json falta o difiere en ${sndId}`);
  }
  const oggPath = path.join(RP, `${sndRel}.ogg`);
  if (!fs.existsSync(oggPath)) {
    errors.push(`OGG faltante: ${sndRel}.ogg`);
    continue;
  }
  const hdr = fs.readFileSync(oggPath).subarray(0, 4).toString("ascii");
  if (hdr !== "OggS") errors.push(`${sndRel}.ogg no inicia con OggS`);
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels", "-of", "json", oggPath], { encoding: "utf8" });
  if (probe.status !== 0) {
    errors.push(`ffprobe falló para ${sndRel}.ogg: ${probe.stderr}`);
  } else {
    const info = JSON.parse(probe.stdout);
    const stream = info?.streams?.[0];
    if (stream?.codec_name !== "vorbis" || Number(stream?.sample_rate) !== 44100) {
      errors.push(`Audio inválido en ${sndRel}.ogg: ${JSON.stringify(stream)}`);
    }
  }
}

// 5. Verificar ui/_ui_defs.json, ui/fcx_combat_hud.json, ui/hud_screen.json, texturas UI y puente #hud_title_text_string
const uiDefs = readJson(path.join(RP, "ui", "_ui_defs.json"));
if (!uiDefs?.ui_defs?.includes("ui/fcx_combat_hud.json")) {
  errors.push("ui/_ui_defs.json no registra ui/fcx_combat_hud.json");
}

const hudScreen = readJson(path.join(RP, "ui", "hud_screen.json"));
const combatHud = readJson(path.join(RP, "ui", "fcx_combat_hud.json"));

const titleMods = hudScreen?.["hud_title_text/title_frame/title"]?.modifications || [];
const titleGlobalReplace = titleMods.find((m) => m.operation === "replace" && m.value?.binding_name === "#hud_title_text_string");
if (titleGlobalReplace?.value?.binding_type !== "global" || titleGlobalReplace?.value?.binding_condition !== "always") {
  errors.push("hud_screen.json debe actualizar #hud_title_text_string en title con binding_type='global' y binding_condition='always'");
}
const titleFilterInsert = titleMods.find((m) => m.operation === "insert_back");
if (titleFilterInsert?.value?.[0]?.source_property_name !== "((#text - '§f§c§') = #text)") {
  errors.push("hud_screen.json falta filtro ((#text - '§f§c§') = #text) en hud_title_text/title_frame/title");
}
  const bgVisBinding = hudScreen?.["hud_title_text/title_frame/title_background"]?.bindings?.find(
  (b) => b.target_property_name === "#visible"
);
if (
  !bgVisBinding ||
  bgVisBinding.source_control_name !== "title" ||
  bgVisBinding.resolve_sibling_scope !== true ||
  !String(bgVisBinding.source_property_name || "").includes("'§f§c§'") ||
  !String(bgVisBinding.source_property_name || "").includes("#text = ''")
) {
  errors.push("hud_screen.json debe ocultar hud_title_text/title_frame/title_background contra §f§c§ y cadena vacía");
}
if (!hudScreen?.root_panel?.modifications?.some((m) => JSON.stringify(m).includes("@fcx_combat.java_combat_hud_host"))) {
  errors.push("hud_screen.json debe insertar fcx_combat_hud_host@fcx_combat.java_combat_hud_host en root_panel");
}

// Exclusividad visual en crosshair: la barra solo en §b§r, nunca solapada con '+' (§a§r), crit (§c§r) ni escudo roto (§d§r)
const crosshairStepBinding = combatHud?.java_combat_crosshair_step?.bindings?.find(
  (b) => b.target_property_name === "#visible"
);
const crosshairBgBinding = combatHud?.java_combat_crosshair_root?.controls
  ?.find((c) => c && typeof c === "object" && c.bg)
  ?.bg?.bindings?.find((b) => b.target_property_name === "#visible");
if (
  !String(crosshairStepBinding?.source_property_name || "").includes("'§b§r'") ||
  !String(crosshairBgBinding?.source_property_name || "").includes("'§b§r'")
) {
  errors.push("java_combat_crosshair_root (bg y step) debe requerir §b§r para no solapar barra con '+' en reposo");
}

// 5b. Verificar entity/player.entity.json y animaciones primera persona
const allRps = fs.readdirSync(path.join(ROOT, "resource_packs")).filter((d) =>
  fs.statSync(path.join(ROOT, "resource_packs", d)).isDirectory()
);
for (const rpDir of allRps) {
  if (rpDir === "java_combat_rp") continue;
  if (fs.existsSync(path.join(ROOT, "resource_packs", rpDir, "entity", "player.entity.json"))) {
    errors.push(`Conflicto de player.entity.json detectado en otro RP: resource_packs/${rpDir}`);
  }
}

const playerEntityPath = path.join(RP, "entity", "player.entity.json");
const cooldownAnimPath = path.join(RP, "animations", "fcx_player_cooldown.animation.json");
if (!fs.existsSync(playerEntityPath)) {
  errors.push("Falta resource_packs/java_combat_rp/entity/player.entity.json");
} else {
  const pe = readJson(playerEntityPath);
  const rawPeText = fs.readFileSync(playerEntityPath, "utf8");
  if (/"animation_controllers"\s*:/.test(rawPeText)) {
    errors.push("player.entity.json contiene la clave inválida 'animation_controllers' (causa error en Content Log)");
  }
  const desc = pe?.["minecraft:client_entity"]?.description;
  if (pe?.format_version !== "1.26.0" || desc?.identifier !== "minecraft:player") {
    errors.push("player.entity.json debe usar format_version '1.26.0' e identifier 'minecraft:player'");
  }
  const animMap = desc?.animations || {};
  const animateList = desc?.scripts?.animate || [];
  for (const vanillaRequired of ["root", "first_person_base_pose", "first_person_shield_block", "first_person_melee_spear_controller", "crossbow_controller"]) {
    if (!animMap[vanillaRequired]) {
      errors.push(`player.entity.json perdió animación vanilla requerida: ${vanillaRequired}`);
    }
  }
  if (animMap.fcx_first_person_cooldown !== "animation.fcx.player.first_person.cooldown_draw") {
    errors.push("player.entity.json no declara animations.fcx_first_person_cooldown");
  }
  const animateStr = JSON.stringify(animateList);
  if (!animateStr.includes('"root"') || !animateStr.includes('"fcx_first_person_cooldown"')) {
    errors.push("player.entity.json scripts.animate debe incluir 'root' y 'fcx_first_person_cooldown'");
  }
  const initStr = JSON.stringify(desc?.scripts?.initialize || []);
  const preList = desc?.scripts?.pre_animation || [];
  const preStr = JSON.stringify(preList);
  for (const vName of ["v.fcx_prev_weapon_id", "v.fcx_draw_time", "v.fcx_cd_duration", "v.fcx_cd_progress", "v.fcx_cd_offset_y"]) {
    if (!initStr.includes(vName) || !preStr.includes(vName)) {
      errors.push(`player.entity.json falta variable Molang ${vName} en initialize/pre_animation`);
    }
  }
  if (/is_item_name_any\s*\(/i.test(rawPeText)) {
    errors.push("player.entity.json no debe usar is_item_name_any (causa error Molang en persona/paperdoll); usar q.get_equipped_item_name('main_hand')");
  }
  if (/q\.get_equipped_item_name\([^)]*\)\s*==\s*['"]minecraft:/i.test(rawPeText)) {
    errors.push("player.entity.json no debe usar prefijo minecraft: en q.get_equipped_item_name('main_hand')");
  }
  const fcxGuardStartIdx = preList.findIndex((line) =>
    typeof line === "string" &&
    line.includes("v.is_first_person") &&
    line.includes("!v.is_paperdoll") &&
    line.includes("!v.map_face_icon") &&
    line.includes("? {")
  );
  const fcxWeaponIdx = preList.findIndex((line) => typeof line === "string" && line.includes("t.fcx_weapon_id"));
  const fcxOffsetIdx = preList.findIndex((line) => typeof line === "string" && line.includes("v.fcx_cd_offset_y"));
  const fcxElseIdx = preList.findIndex((line, i) => i > fcxGuardStartIdx && typeof line === "string" && line.includes("} : {"));
  const fcxEndIdx = preList.findIndex((line, i) => i > fcxElseIdx && typeof line === "string" && line.trim() === "};");
  if (
    fcxGuardStartIdx === -1 ||
    fcxElseIdx === -1 ||
    fcxEndIdx === -1 ||
    fcxWeaponIdx <= fcxGuardStartIdx ||
    fcxOffsetIdx <= fcxGuardStartIdx ||
    fcxOffsetIdx >= fcxElseIdx
  ) {
    errors.push("player.entity.json debe envolver todo el bloque fcx_weapon_id/fcx_cd_offset_y dentro de (v.is_first_person && !v.is_paperdoll && !v.map_face_icon) ? { ... } : { v.fcx_cd_offset_y = 0.0; };");
  } else {
    const guardedBlock = preList.slice(fcxGuardStartIdx, fcxEndIdx + 1).join("\n");
    for (const requiredItem of ["wooden_sword", "iron_sword", "diamond_sword", "netherite_sword", "wooden_axe", "diamond_axe", "netherite_axe", "trident", "mace"]) {
      if (!guardedBlock.includes(`q.get_equipped_item_name('main_hand') == '${requiredItem}'`)) {
        errors.push(`player.entity.json bloque protegido falta detección q.get_equipped_item_name('main_hand') == '${requiredItem}'`);
      }
    }
  }
  // Validar que toda animación animation.fcx.* exista en RP/animations/*.json
  const definedFcxAnims = new Set();
  const animFiles = walkFiles(path.join(RP, "animations")).filter((f) => f.endsWith(".json"));
  for (const af of animFiles) {
    const aJson = readJson(af);
    for (const k of Object.keys(aJson?.animations || {})) definedFcxAnims.add(k);
  }
  const definedFcxCtrls = new Set();
  const ctrlFiles = walkFiles(path.join(RP, "animation_controllers")).filter((f) => f.endsWith(".json"));
  for (const cf of ctrlFiles) {
    const cJson = readJson(cf);
    for (const k of Object.keys(cJson?.animation_controllers || {})) definedFcxCtrls.add(k);
  }
  for (const [shortName, targetId] of Object.entries(animMap)) {
    if (String(targetId).startsWith("animation.fcx.") && !definedFcxAnims.has(targetId)) {
      errors.push(`player.entity.json referencia animación custom inexistente '${targetId}' (${shortName})`);
    }
    if (String(targetId).startsWith("controller.animation.fcx.") && !definedFcxCtrls.has(targetId)) {
      errors.push(`player.entity.json referencia controller custom inexistente '${targetId}' (${shortName})`);
    }
  }
  if (!fs.existsSync(cooldownAnimPath)) {
    errors.push("Falta animations/fcx_player_cooldown.animation.json");
  }
}

// Verificar prohibición estricta de mining_fatigue en java_combat_addon
for (const sf of walkFiles(path.join(BP, "scripts")).filter((f) => f.endsWith(".js"))) {
  const txt = fs.readFileSync(sf, "utf8");
  if (/addEffect\s*\(\s*["'](?:minecraft:)?mining_fatigue["']/i.test(txt)) {
    errors.push(`Prohibido aplicar efecto mining_fatigue en ${path.relative(ROOT, sf)}`);
  }
}

const bridgeGlobal = combatHud?.fcx_combat_title_bridge?.bindings?.find((b) => b.binding_name === "#hud_title_text_string");
if (
  bridgeGlobal?.binding_name_override !== "#text" ||
  bridgeGlobal?.binding_type !== "global" ||
  bridgeGlobal?.binding_condition !== "always"
) {
  errors.push("fcx_combat_title_bridge debe enlazar #hud_title_text_string -> #text con global + always");
}

function checkCombatBindings(node, name = "<root>") {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) checkCombatBindings(item, name);
    return;
  }
  if (Array.isArray(node.bindings)) {
    for (const b of node.bindings) {
      if (b?.binding_type === "view" && String(b?.source_property_name || "").includes("#text")) {
        if (b.source_control_name !== "fcx_crosshair_title_bridge" && b.source_control_name !== "fcx_hotbar_title_bridge") {
          errors.push(`Control ${name} lee #text sin source_control_name puente válido`);
        }
        if (b.resolve_sibling_scope !== true) {
          errors.push(`Control ${name} debe usar resolve_sibling_scope: true para su puente local`);
        }
      }
      if (String(b?.source_property_name || "").includes("#hud_title_text_string")) {
        errors.push(`Control ${name} usa #hud_title_text_string directo en vista en lugar del puente #text`);
      }
    }
  }
  for (const [k, v] of Object.entries(node)) {
    if (k !== "bindings" && v && typeof v === "object") checkCombatBindings(v, k);
  }
}
checkCombatBindings(combatHud);

const hudStr = JSON.stringify(combatHud);
for (const requiredToken of ["§f§c§1§a", "§f§c§1§b", "§a§r", "§c§r", "§d§r"]) {
  if (!hudStr.includes(requiredToken)) {
    errors.push(`ui/fcx_combat_hud.json no contiene token requerido: ${requiredToken}`);
  }
}
for (let step = 0; step < 16; step++) {
  const hex = step.toString(16);
  if (!hudStr.includes(`§f§c§1§a§${hex}§`)) errors.push(`fcx_combat_hud.json falta paso crosshair ${hex}`);
  if (!hudStr.includes(`§f§c§1§b§${hex}§`)) errors.push(`fcx_combat_hud.json falta paso hotbar ${hex}`);
}
const texRefs = [...hudStr.matchAll(/"(textures\/ui\/fcx_combat\/[a-z0-9_]+)"/g)].map((m) => m[1]);
const uniqueTexRefs = [...new Set(texRefs)];
if (uniqueTexRefs.length !== 39) {
  errors.push(`Esperadas 39 referencias únicas en ui/fcx_combat_hud.json, encontradas: ${uniqueTexRefs.length}`);
}
for (const relTex of uniqueTexRefs) {
  const pngPath = path.join(RP, `${relTex}.png`);
  if (!fs.existsSync(pngPath)) {
    errors.push(`Textura UI referenciada no existe: ${relTex}.png`);
    continue;
  }
  const dim = readPngDimensions(pngPath);
  if (!dim || dim.width <= 0 || dim.height <= 0) {
    errors.push(`PNG UI inválido: ${relTex}.png`);
  }
}

// 6. Verificar ficha web-catalog/addons/java-combat.md y resumen en catalog.json
const jcAddon = catalog?.addons?.find((a) => a.slug === "java-combat");
const jcDocPath = path.join(ROOT, "web-catalog", "addons", "java-combat.md");
if (!jcAddon) {
  errors.push("catalog.json no contiene java-combat");
} else if (!fs.existsSync(jcDocPath)) {
  errors.push("Falta web-catalog/addons/java-combat.md");
} else {
  const md = fs.readFileSync(jcDocPath, "utf8");
  if (!md.includes(`> ${jcAddon.summary}`)) {
    errors.push("java-combat.md cita inicial no coincide exactamente con catalog.json.summary");
  }
  if (/^####\s/m.test(md)) errors.push("java-combat.md contiene encabezado H4 prohibido");
  const h2s = [...md.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
  const expectedH2 = ["Qué añade", "Mecánicas clave", "Crafteos/Uso", "Comandos y permisos", "Compatibilidad/Dependencias", "Notas de versión"];
  if (JSON.stringify(h2s) !== JSON.stringify(expectedH2)) {
    errors.push(`Secciones ## inválidas en java-combat.md: ${JSON.stringify(h2s)}`);
  }
}

if (errors.length > 0) {
  console.error("[VALIDATE-JAVA-COMBAT] ERRORES:");
  for (const err of errors) console.error("  -", err);
  process.exit(1);
}

console.log(`[VALIDATE-JAVA-COMBAT] OK — ${rpJsonFiles.length} JSONs RP, ${uniqueTexRefs.length} texturas UI, fcx_sweep 256x32, pack_icon 128x128, 8 OGG Vorbis 44.1kHz y enlace BP/RP/Web validados.`);
