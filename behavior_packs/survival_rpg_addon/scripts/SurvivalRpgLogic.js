/**
 * SurvivalRpgLogic.js — Nucleo modular puro de Survival+ Paso 3 (survival_rpg_addon).
 * Encantamientos custom (lore verificable), Mesa Arcana & Desencantador 3D,
 * acoplamiento de Blindaje Anti-Polvora con pyro_combat_addon, arbol de 6 habilidades
 * pasivas RPG, top 10 y anillo anti-exploit de bloques colocados.
 */

export const ADDON_ID = "survival_rpg_addon";
export const PROP_ENTITY_ID = "fcx:survival_prop";
export const PROP_VARIANT_ARCANE_TABLE = 4;

// === CLAVES SQLITE V3 ===
export const RPG_SKILLS_DB_KEY = "rpg_skills_db";
export const ARCANE_TABLES_DB_KEY = "arcane_tables_db";

// === CONSTANTES DE BALANCE Y SEGURIDAD ===
export const MAX_CUSTOM_ENCHANTS_PER_ITEM = 3;
export const MAX_ARCANE_TABLES_PER_PLAYER = 3;
export const DISENCHANT_COST_MONEY = 350;
export const SPAWN_SAFE_RADIUS = 36;
export const MAX_SCOREBOARD_BALANCE = 2147483647;

export const BLAST_RESIST_PROP = "fcx_rpg_blast_resist";
export const GUNPOWDER_SAVE_PROP = "fcx_rpg_gunpowder_save_chance";
export const MAX_BLAST_RESIST = 0.45;
export const MAX_BLAST_KB_REDUCTION = 0.40;
export const MAX_SKILL_LEVEL = 25;
export const PLACED_BLOCK_RING_LIMIT = 500;

export const LORE_ENCHANT_PREFIX = "§d✦ ";
export const SCROLL_HINT_LINE = "§8Aplícalo en Mesa Arcana (/s:arcana)";

// === 10 ENCANTAMIENTOS CUSTOM DE SURVIVAL ===
export const CUSTOM_ENCHANTS = Object.freeze({
  iman: {
    id: "iman",
    name: "Imán",
    maxLevel: 1,
    categories: ["pickaxe", "axe", "shovel"],
    desc: "Absorbe al inventario los drops de bloques rotos (radio 3.5b).",
    costs: {
      1: { xpLevels: 4, money: 800, essence: 1 },
    },
  },
  auto_fundicion: {
    id: "auto_fundicion",
    name: "Auto-Fundición",
    maxLevel: 1,
    categories: ["pickaxe"],
    desc: "Convierte menas de hierro, oro y cobre directo a lingotes (sin Silk Touch).",
    costs: {
      1: { xpLevels: 6, money: 1400, essence: 2 },
    },
  },
  sabiduria: {
    id: "sabiduria",
    name: "Sabiduría",
    maxLevel: 3,
    categories: ["pickaxe", "sword", "axe"],
    desc: "+25% / +50% / +80% XP extra al minar o derrotar mobs.",
    costs: {
      1: { xpLevels: 3, money: 500, essence: 1 },
      2: { xpLevels: 5, money: 1100, essence: 2 },
      3: { xpLevels: 8, money: 2000, essence: 3 },
    },
  },
  blindaje_antipolvora: {
    id: "blindaje_antipolvora",
    name: "Blindaje Anti-Pólvora",
    maxLevel: 3,
    categories: ["helmet", "chestplate", "leggings", "boots"],
    desc: "+4%/nivel resistencia real contra pyro_combat_addon, TNT y Creepers.",
    costs: {
      1: { xpLevels: 4, money: 700, essence: 1 },
      2: { xpLevels: 7, money: 1500, essence: 2 },
      3: { xpLevels: 11, money: 2800, essence: 3 },
    },
  },
  vampirismo: {
    id: "vampirismo",
    name: "Vampirismo",
    maxLevel: 2,
    categories: ["sword", "axe"],
    desc: "15% / 25% prob. de curar 1–2 HP al golpear enemigos (CD 1.5s).",
    costs: {
      1: { xpLevels: 5, money: 1000, essence: 1 },
      2: { xpLevels: 9, money: 2200, essence: 2 },
    },
  },
  cazador_hordas: {
    id: "cazador_hordas",
    name: "Cazador de Hordas",
    maxLevel: 3,
    categories: ["sword", "bow"],
    desc: "+1.5 / +3.0 / +4.5 daño extra únicamente contra mobs hostiles.",
    costs: {
      1: { xpLevels: 3, money: 600, essence: 1 },
      2: { xpLevels: 6, money: 1300, essence: 2 },
      3: { xpLevels: 9, money: 2400, essence: 3 },
    },
  },
  paso_veloz: {
    id: "paso_veloz",
    name: "Paso Veloz",
    maxLevel: 1,
    categories: ["boots"],
    desc: "Otorga Speed I nativo mientras uses estas botas (100% Anticheat V2).",
    costs: {
      1: { xpLevels: 6, money: 1500, essence: 2 },
    },
  },
  pluma_real: {
    id: "pluma_real",
    name: "Pluma Real",
    maxLevel: 2,
    categories: ["boots"],
    desc: "Reduce 25% / 50% el daño real de caída.",
    costs: {
      1: { xpLevels: 4, money: 800, essence: 1 },
      2: { xpLevels: 7, money: 1700, essence: 2 },
    },
  },
  reconstruccion: {
    id: "reconstruccion",
    name: "Reconstrucción",
    maxLevel: 2,
    categories: ["pickaxe", "axe", "shovel", "hoe", "sword", "bow", "helmet", "chestplate", "leggings", "boots"],
    desc: "Repara 1 / 2 pts de durabilidad cada 10s equipado o en mano.",
    costs: {
      1: { xpLevels: 6, money: 1400, essence: 2 },
      2: { xpLevels: 10, money: 3000, essence: 3 },
    },
  },
  toque_vital: {
    id: "toque_vital",
    name: "Toque Vital",
    maxLevel: 2,
    categories: ["chestplate"],
    desc: "Absorción temporal (2 / 4 HP) al bajar de 30% vida (CD 60s).",
    costs: {
      1: { xpLevels: 5, money: 1200, essence: 1 },
      2: { xpLevels: 9, money: 2500, essence: 2 },
    },
  },
});

export const CUSTOM_ENCHANT_ORDER = Object.freeze([
  "iman",
  "auto_fundicion",
  "sabiduria",
  "blindaje_antipolvora",
  "vampirismo",
  "cazador_hordas",
  "paso_veloz",
  "pluma_real",
  "reconstruccion",
  "toque_vital",
]);

const ROMAN_BY_NUM = { 1: "I", 2: "II", 3: "III" };
const NUM_BY_ROMAN = { I: 1, II: 2, III: 3 };
const ENCHANT_BY_CLEAN_NAME = Object.freeze(
  Object.fromEntries(CUSTOM_ENCHANT_ORDER.map((id) => [CUSTOM_ENCHANTS[id].name.toLowerCase(), id]))
);

export function levelToRoman(level) {
  return ROMAN_BY_NUM[Math.max(1, Math.min(3, Math.floor(Number(level) || 1)))] || "I";
}

export function romanToLevel(roman) {
  return NUM_BY_ROMAN[String(roman || "").trim().toUpperCase()] || 0;
}

export function stripFormatting(str) {
  return String(str || "").replace(/§[0-9A-FK-OR]/gi, "");
}

export function formatCustomEnchantLoreLine(enchId, level) {
  const def = CUSTOM_ENCHANTS[enchId];
  if (!def) return "";
  const lvl = Math.max(1, Math.min(def.maxLevel, Math.floor(Number(level) || 1)));
  return `${LORE_ENCHANT_PREFIX}${def.name} ${levelToRoman(lvl)}`;
}

/**
 * Extrae encantamientos custom verificables desde lore (`§d✦ Nombre I/II/III`).
 * Conserva indice de linea para edicion o extraccion segura sin alterar otro lore.
 */
export function parseCustomEnchantsFromLore(loreLines) {
  if (!Array.isArray(loreLines)) return [];
  const found = [];
  const seenIds = new Set();
  for (let i = 0; i < loreLines.length; i++) {
    const raw = String(loreLines[i] || "");
    if (!raw.startsWith(LORE_ENCHANT_PREFIX)) continue;
    const cleanBody = stripFormatting(raw.slice(LORE_ENCHANT_PREFIX.length)).trim();
    const match = cleanBody.match(/^(.+?)\s+(III|II|I)$/i);
    if (!match) continue;
    const nameKey = match[1].trim().toLowerCase();
    const enchId = ENCHANT_BY_CLEAN_NAME[nameKey];
    if (!enchId || seenIds.has(enchId)) continue;
    const def = CUSTOM_ENCHANTS[enchId];
    const lvl = Math.max(1, Math.min(def.maxLevel, romanToLevel(match[2])));
    seenIds.add(enchId);
    found.push({
      id: enchId,
      name: def.name,
      level: lvl,
      lineIndex: i,
      rawLine: raw,
    });
  }
  return found;
}

export function getCustomEnchantLevel(loreLines, enchId) {
  const found = parseCustomEnchantsFromLore(loreLines);
  const hit = found.find((e) => e.id === enchId);
  return hit ? hit.level : 0;
}

export function classifyEnchantableItem(typeId) {
  const id = String(typeId || "").toLowerCase();
  if (!id || id.startsWith("fcx:")) return null;
  if (id.endsWith("_pickaxe")) return "pickaxe";
  if (id.endsWith("_axe")) return "axe";
  if (id.endsWith("_shovel")) return "shovel";
  if (id.endsWith("_hoe")) return "hoe";
  if (id.endsWith("_sword")) return "sword";
  if (id === "minecraft:bow" || id === "minecraft:crossbow") return "bow";
  if (id.endsWith("_helmet") || id === "minecraft:turtle_helmet") return "helmet";
  if (id.endsWith("_chestplate")) return "chestplate";
  if (id.endsWith("_leggings")) return "leggings";
  if (id.endsWith("_boots")) return "boots";
  return null;
}

export function isItemCompatibleWithEnchant(typeId, enchId) {
  const cat = classifyEnchantableItem(typeId);
  const def = CUSTOM_ENCHANTS[enchId];
  if (!cat || !def) return false;
  return def.categories.includes(cat);
}

export function canApplyCustomEnchantToLore(loreLines, typeId, enchId, targetLevel = null) {
  const def = CUSTOM_ENCHANTS[enchId];
  if (!def) return { ok: false, reason: "unknown_enchant" };
  if (!isItemCompatibleWithEnchant(typeId, enchId)) return { ok: false, reason: "incompatible_item" };

  const existing = parseCustomEnchantsFromLore(loreLines);
  const current = existing.find((e) => e.id === enchId);
  const curLvl = current ? current.level : 0;
  const nextLvl = targetLevel === null ? curLvl + 1 : Math.floor(Number(targetLevel) || 0);

  if (nextLvl < 1 || nextLvl > def.maxLevel) return { ok: false, reason: "max_level_reached", currentLevel: curLvl };
  if (nextLvl <= curLvl) return { ok: false, reason: "already_higher_or_equal", currentLevel: curLvl };
  if (!current && existing.length >= MAX_CUSTOM_ENCHANTS_PER_ITEM) {
    return { ok: false, reason: "max_custom_enchants_reached", count: existing.length };
  }
  return { ok: true, currentLevel: curLvl, nextLevel: nextLvl, isUpgrade: Boolean(current) };
}

export function applyCustomEnchantToLore(loreLines, enchId, level) {
  const cleanList = Array.isArray(loreLines) ? [...loreLines] : [];
  const line = formatCustomEnchantLoreLine(enchId, level);
  if (!line) return cleanList;

  const existing = parseCustomEnchantsFromLore(cleanList);
  const match = existing.find((e) => e.id === enchId);
  if (match) {
    cleanList[match.lineIndex] = line;
    return cleanList;
  }
  cleanList.push(line);
  return cleanList;
}

export function removeCustomEnchantFromLore(loreLines, enchId) {
  const cleanList = Array.isArray(loreLines) ? [...loreLines] : [];
  const existing = parseCustomEnchantsFromLore(cleanList);
  const match = existing.find((e) => e.id === enchId);
  if (!match) return { removed: false, lore: cleanList };
  cleanList.splice(match.lineIndex, 1);
  return { removed: true, level: match.level, lore: cleanList };
}

export function getEnchantUpgradeCost(enchId, nextLevel, fromScroll = false) {
  const def = CUSTOM_ENCHANTS[enchId];
  if (!def) return null;
  const base = def.costs[nextLevel];
  if (!base) return null;
  if (!fromScroll) return { ...base };
  return {
    xpLevels: Math.max(1, Math.ceil(base.xpLevels * 0.5)),
    money: Math.max(100, Math.round((base.money * 0.5) / 50) * 50),
    essence: 0,
  };
}

export function buildInscribedScrollData(enchId, level) {
  const def = CUSTOM_ENCHANTS[enchId];
  if (!def) return null;
  const lvl = Math.max(1, Math.min(def.maxLevel, Math.floor(Number(level) || 1)));
  return {
    nameTag: `§d📜 Pergamino: ${def.name} ${levelToRoman(lvl)}`,
    lore: [formatCustomEnchantLoreLine(enchId, lvl), SCROLL_HINT_LINE],
  };
}

export function parseScrollCustomEnchant(loreLines) {
  const found = parseCustomEnchantsFromLore(loreLines);
  return found.length > 0 ? found[0] : null;
}

// === BLINDAJE ANTI-POLVORA + INGENIERIA (PYRO_COMBAT_ADDON) ===

export function computeArmorAntiPowderScore(equippedLoreArrays) {
  if (!Array.isArray(equippedLoreArrays)) return 0;
  let total = 0;
  for (const lore of equippedLoreArrays) {
    const lvl = getCustomEnchantLevel(lore, "blindaje_antipolvora");
    if (lvl > 0) total += lvl * 0.04;
  }
  return Number(total.toFixed(4));
}

export function computeEngineeringBlastBonus(engLevel) {
  const lvl = Math.max(1, Math.min(MAX_SKILL_LEVEL, Math.floor(Number(engLevel) || 1)));
  // Nivel 1: 0% base; Nivel 25: +15% exacto (cap con Blindaje Anti-Polvora en 45%)
  if (lvl <= 1) return 0;
  return Number(Math.min(0.15, ((lvl - 1) / (MAX_SKILL_LEVEL - 1)) * 0.15).toFixed(4));
}

export function computeTotalBlastResistance(equippedLoreArrays, engLevel = 1) {
  const armorPart = computeArmorAntiPowderScore(equippedLoreArrays);
  const engPart = computeEngineeringBlastBonus(engLevel);
  return Number(Math.max(0, Math.min(MAX_BLAST_RESIST, armorPart + engPart)).toFixed(4));
}

export function clampBlastResistance(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(MAX_BLAST_RESIST, n);
}

export function applyBlastResistanceToDamage(rawDamage, blastResist) {
  const dmg = Number(rawDamage) || 0;
  if (dmg <= 0) return 0;
  const resist = clampBlastResistance(blastResist);
  if (resist <= 0) return dmg;
  return Math.max(1, Math.round(dmg * (1 - resist)));
}

export function computeBlastKnockbackScale(blastResist) {
  const resist = clampBlastResistance(blastResist);
  const kbReduce = Math.min(MAX_BLAST_KB_REDUCTION, resist);
  return Number(Math.max(1 - MAX_BLAST_KB_REDUCTION, 1 - kbReduce).toFixed(4));
}

// === AUTO-FUNDICION & TABLAS RPG ===
export const AUTO_SMELT_ORES = Object.freeze({
  "minecraft:iron_ore": { ingotId: "minecraft:iron_ingot", rawIds: ["minecraft:raw_iron"], family: "iron", maxCap: 4, xp: 1 },
  "minecraft:deepslate_iron_ore": { ingotId: "minecraft:iron_ingot", rawIds: ["minecraft:raw_iron"], family: "iron", maxCap: 4, xp: 1 },
  "minecraft:gold_ore": { ingotId: "minecraft:gold_ingot", rawIds: ["minecraft:raw_gold"], family: "gold", maxCap: 4, xp: 2 },
  "minecraft:deepslate_gold_ore": { ingotId: "minecraft:gold_ingot", rawIds: ["minecraft:raw_gold"], family: "gold", maxCap: 4, xp: 2 },
  "minecraft:copper_ore": { ingotId: "minecraft:copper_ingot", rawIds: ["minecraft:raw_copper"], family: "copper", maxCap: 20, xp: 1 },
  "minecraft:deepslate_copper_ore": { ingotId: "minecraft:copper_ingot", rawIds: ["minecraft:raw_copper"], family: "copper", maxCap: 20, xp: 1 },
});

export const MINING_ORE_EXTRA_DROP = Object.freeze({
  "minecraft:coal_ore": "minecraft:coal",
  "minecraft:deepslate_coal_ore": "minecraft:coal",
  "minecraft:copper_ore": "minecraft:raw_copper",
  "minecraft:deepslate_copper_ore": "minecraft:raw_copper",
  "minecraft:iron_ore": "minecraft:raw_iron",
  "minecraft:deepslate_iron_ore": "minecraft:raw_iron",
  "minecraft:gold_ore": "minecraft:raw_gold",
  "minecraft:deepslate_gold_ore": "minecraft:raw_gold",
  "minecraft:redstone_ore": "minecraft:redstone",
  "minecraft:deepslate_redstone_ore": "minecraft:redstone",
  "minecraft:lapis_ore": "minecraft:lapis_lazuli",
  "minecraft:deepslate_lapis_ore": "minecraft:lapis_lazuli",
  "minecraft:diamond_ore": "minecraft:diamond",
  "minecraft:deepslate_diamond_ore": "minecraft:diamond",
  "minecraft:emerald_ore": "minecraft:emerald",
  "minecraft:deepslate_emerald_ore": "minecraft:emerald",
  "minecraft:quartz_ore": "minecraft:quartz",
});

export const MINING_BLOCK_XP = Object.freeze({
  "minecraft:stone": 2,
  "minecraft:cobblestone": 1,
  "minecraft:deepslate": 3,
  "minecraft:netherrack": 1,
  "minecraft:end_stone": 2,
  "minecraft:blackstone": 2,
  "minecraft:basalt": 2,
  "minecraft:coal_ore": 6,
  "minecraft:deepslate_coal_ore": 7,
  "minecraft:copper_ore": 7,
  "minecraft:deepslate_copper_ore": 8,
  "minecraft:iron_ore": 9,
  "minecraft:deepslate_iron_ore": 10,
  "minecraft:gold_ore": 12,
  "minecraft:deepslate_gold_ore": 14,
  "minecraft:redstone_ore": 10,
  "minecraft:lit_redstone_ore": 10,
  "minecraft:deepslate_redstone_ore": 11,
  "minecraft:lit_deepslate_redstone_ore": 11,
  "minecraft:lapis_ore": 12,
  "minecraft:deepslate_lapis_ore": 13,
  "minecraft:diamond_ore": 24,
  "minecraft:deepslate_diamond_ore": 26,
  "minecraft:emerald_ore": 28,
  "minecraft:deepslate_emerald_ore": 30,
  "minecraft:nether_gold_ore": 8,
  "minecraft:quartz_ore": 10,
  "minecraft:ancient_debris": 45,
});

export const GATHERING_CROP_STATES = Object.freeze({
  "minecraft:wheat": { state: "growth", mature: 7, productId: "minecraft:wheat", xp: 8 },
  "minecraft:carrots": { state: "growth", mature: 7, productId: "minecraft:carrot", xp: 8 },
  "minecraft:potatoes": { state: "growth", mature: 7, productId: "minecraft:potato", xp: 8 },
  "minecraft:beetroot": { state: "growth", mature: 7, productId: "minecraft:beetroot", xp: 9 },
  "minecraft:nether_wart": { state: "age", fallbackState: "growth", mature: 3, productId: "minecraft:nether_wart", xp: 10 },
});

export const HOSTILE_MOBS = new Set([
  "minecraft:blaze", "minecraft:bogged", "minecraft:breeze", "minecraft:cave_spider",
  "minecraft:creaking", "minecraft:creeper", "minecraft:drowned", "minecraft:elder_guardian",
  "minecraft:endermite", "minecraft:enderman", "minecraft:evoker", "minecraft:ghast",
  "minecraft:guardian", "minecraft:hoglin", "minecraft:husk", "minecraft:magma_cube",
  "minecraft:phantom", "minecraft:piglin", "minecraft:piglin_brute", "minecraft:pillager",
  "minecraft:ravager", "minecraft:shulker", "minecraft:silverfish", "minecraft:skeleton",
  "minecraft:slime", "minecraft:spider", "minecraft:stray", "minecraft:vex",
  "minecraft:vindicator", "minecraft:warden", "minecraft:witch", "minecraft:wither_skeleton",
  "minecraft:zoglin", "minecraft:zombie", "minecraft:zombie_villager",
  "fcx:frost_golem_boss", "fcx:krampus_boss", "fcx:snow_colossus_boss",
]);

// === ARBOL DE 6 HABILIDADES PASIVAS RPG ===
export const RPG_SKILLS = Object.freeze({
  mining: {
    id: "mining",
    icon: "⛏️",
    name: "Minería",
    desc: "+1% prob. doble drop en menas naturales por nivel (hasta +25%, sin Silk Touch).",
  },
  gathering: {
    id: "gathering",
    icon: "🪓",
    name: "Tala y Granja",
    desc: "+1.2% prob. madera/cosecha extra por nivel (hasta +30%).",
  },
  combat: {
    id: "combat",
    icon: "⚔️",
    name: "Combate",
    desc: "+0.8% daño PvE extra por nivel (hasta +20%) y golpes críticos con destello.",
  },
  defense: {
    id: "defense",
    icon: "🛡️",
    name: "Defensa",
    desc: "+0.6% mitigación ambiental/PvE por nivel (hasta 15%) + Absorción en Lv15/Lv25.",
  },
  agility: {
    id: "agility",
    icon: "💨",
    name: "Agilidad",
    desc: "-1.5% daño de caída por nivel (hasta -37.5%) + ráfaga Speed I al esquivar.",
  },
  engineering: {
    id: "engineering",
    icon: "🧨",
    name: "Ingeniería y Pólvora",
    desc: "Hasta +15% Blindaje Anti-Pólvora (tope total 45%) y hasta 25% ahorro de pólvora.",
  },
});

export const RPG_SKILL_ORDER = Object.freeze([
  "mining",
  "gathering",
  "combat",
  "defense",
  "agility",
  "engineering",
]);

export function xpRequiredForLevel(level) {
  const lvl = Math.max(1, Math.min(MAX_SKILL_LEVEL, Math.floor(Number(level) || 1)));
  return Math.floor(120 * Math.pow(lvl, 1.35));
}

export function createEmptySkillsRecord() {
  const skills = {};
  for (const id of RPG_SKILL_ORDER) {
    skills[id] = { level: 1, xp: 0 };
  }
  return skills;
}

export function normalizePlayerName(value) {
  const raw = typeof value === "object" && value !== null
    ? (value.name ?? value.playerName ?? value.gamertag ?? "")
    : value;
  return stripFormatting(raw).trim().replace(/\s+/g, " ").toLowerCase();
}

export function cleanDisplayName(value, fallback = "Jugador") {
  const txt = stripFormatting(value).trim();
  return txt || fallback;
}

export function recalculateProfileTotals(profile) {
  let totalLevel = 0;
  let totalXp = 0;
  for (const id of RPG_SKILL_ORDER) {
    const s = profile.skills[id] || { level: 1, xp: 0 };
    totalLevel += Math.max(1, Math.min(MAX_SKILL_LEVEL, Math.floor(Number(s.level) || 1)));
    totalXp += Math.max(0, Math.floor(Number(s.xp) || 0));
  }
  profile.totalLevel = totalLevel;
  profile.totalXp = totalXp;
  return profile;
}

export function normalizePlayerProfile(raw, key = "", fallbackDisplay = "Jugador") {
  const obj = raw && typeof raw === "object" ? raw : {};
  const skills = createEmptySkillsRecord();
  const srcSkills = obj.skills && typeof obj.skills === "object" ? obj.skills : {};
  for (const id of RPG_SKILL_ORDER) {
    const entry = srcSkills[id];
    const lvl = Math.max(1, Math.min(MAX_SKILL_LEVEL, Math.floor(Number(entry?.level) || 1)));
    const xp = Math.max(0, Math.floor(Number(entry?.xp) || 0));
    skills[id] = { level: lvl, xp: lvl >= MAX_SKILL_LEVEL ? 0 : xp };
  }
  const profile = {
    key: normalizePlayerName(obj.key || key),
    displayName: cleanDisplayName(obj.displayName || fallbackDisplay || key, "Jugador"),
    muteActionBar: Boolean(obj.muteActionBar),
    updatedAt: Number(obj.updatedAt || 0),
    skills,
    totalLevel: 0,
    totalXp: 0,
  };
  return recalculateProfileTotals(profile);
}

export function normalizeRpgSkillsDb(raw) {
  const parsed = safeJsonParse(raw, {});
  const out = {};
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return out;
  for (const [k, v] of Object.entries(parsed)) {
    const pKey = normalizePlayerName(k);
    if (!pKey) continue;
    out[pKey] = normalizePlayerProfile(v, pKey, v?.displayName || k);
  }
  return out;
}

export function ensurePlayerRpgProfile(db, playerKey, displayName) {
  const pKey = normalizePlayerName(playerKey);
  if (!pKey) return null;
  if (!db[pKey]) {
    db[pKey] = normalizePlayerProfile({}, pKey, displayName);
  } else if (displayName) {
    db[pKey].displayName = cleanDisplayName(displayName, db[pKey].displayName);
  }
  return db[pKey];
}

export function awardRpgSkillXp(profile, skillId, rawXp) {
  if (!profile || !RPG_SKILLS[skillId]) {
    return { leveledUp: false, gainedXp: 0, oldLevel: 1, newLevel: 1 };
  }
  const add = Math.max(0, Math.floor(Number(rawXp) || 0));
  if (!profile.skills) profile.skills = createEmptySkillsRecord();
  if (!profile.skills[skillId]) profile.skills[skillId] = { level: 1, xp: 0 };
  const node = profile.skills[skillId];
  const oldLevel = node.level;

  if (add <= 0 || node.level >= MAX_SKILL_LEVEL) {
    if (node.level >= MAX_SKILL_LEVEL) node.xp = 0;
    return {
      leveledUp: false,
      gainedXp: 0,
      oldLevel,
      newLevel: node.level,
      currentXp: node.xp,
      xpNeeded: xpRequiredForLevel(node.level),
      maxed: node.level >= MAX_SKILL_LEVEL,
    };
  }

  node.xp += add;
  while (node.level < MAX_SKILL_LEVEL) {
    const req = xpRequiredForLevel(node.level);
    if (node.xp < req) break;
    node.xp -= req;
    node.level += 1;
  }
  if (node.level >= MAX_SKILL_LEVEL) node.xp = 0;

  profile.updatedAt = Date.now();
  recalculateProfileTotals(profile);
  return {
    leveledUp: node.level > oldLevel,
    gainedXp: add,
    oldLevel,
    newLevel: node.level,
    currentXp: node.xp,
    xpNeeded: xpRequiredForLevel(node.level),
    maxed: node.level >= MAX_SKILL_LEVEL,
  };
}

export function computeSkillPassiveBonuses(profile) {
  const s = profile?.skills || createEmptySkillsRecord();
  const miningLv = Math.max(1, Math.min(MAX_SKILL_LEVEL, Number(s.mining?.level || 1)));
  const gatherLv = Math.max(1, Math.min(MAX_SKILL_LEVEL, Number(s.gathering?.level || 1)));
  const combatLv = Math.max(1, Math.min(MAX_SKILL_LEVEL, Number(s.combat?.level || 1)));
  const defenseLv = Math.max(1, Math.min(MAX_SKILL_LEVEL, Number(s.defense?.level || 1)));
  const agilityLv = Math.max(1, Math.min(MAX_SKILL_LEVEL, Number(s.agility?.level || 1)));
  const engLv = Math.max(1, Math.min(MAX_SKILL_LEVEL, Number(s.engineering?.level || 1)));

  const miningDoubleChance = Math.min(0.25, miningLv * 0.01);
  const gatheringExtraChance = Math.min(0.30, gatherLv * 0.012);
  const combatPveBonusRatio = Math.min(0.20, combatLv * 0.008);
  const defensePveReduceRatio = Math.min(0.15, defenseLv * 0.006);
  const defenseAbsorptionAmp = defenseLv >= 25 ? 1 : (defenseLv >= 15 ? 0 : -1);
  const agilityFallReduceRatio = Math.min(0.375, agilityLv * 0.015);
  const engineeringBlastBonus = computeEngineeringBlastBonus(engLv);
  const engineeringPowderSaveChance = Math.min(0.25, engLv * 0.01);

  return {
    miningDoubleChance,
    gatheringExtraChance,
    combatPveBonusRatio,
    defensePveReduceRatio,
    defenseAbsorptionAmp,
    agilityFallReduceRatio,
    engineeringBlastBonus,
    engineeringPowderSaveChance,
  };
}

export function formatProgressBar(curXp, reqXp, width = 10) {
  const req = Math.max(1, Number(reqXp) || 1);
  const pct = Math.max(0, Math.min(1, Number(curXp || 0) / req));
  const filled = Math.round(pct * width);
  const empty = Math.max(0, width - filled);
  return `${"§a" + "█".repeat(filled)}${"§8" + "░".repeat(empty)} §f${Math.round(pct * 100)}%`;
}

export function getTopRpgPlayers(db, limit = 10) {
  const cleanDb = db && typeof db === "object" ? db : {};
  const list = Object.values(cleanDb)
    .filter((p) => p && typeof p === "object" && p.skills)
    .map((p) => {
      const normalized = normalizePlayerProfile(p, p.key, p.displayName);
      return {
        key: normalized.key,
        displayName: normalized.displayName,
        totalLevel: normalized.totalLevel,
        totalXp: normalized.totalXp,
        skills: normalized.skills,
      };
    });

  list.sort((a, b) => {
    if (b.totalLevel !== a.totalLevel) return b.totalLevel - a.totalLevel;
    if (b.totalXp !== a.totalXp) return b.totalXp - a.totalXp;
    return a.displayName.localeCompare(b.displayName);
  });
  return list.slice(0, Math.max(1, limit));
}

// === ANILLO ANTI-EXPLOIT DE BLOQUES COLOCADOS ===
export class PlacedBlockRingBuffer {
  constructor(limit = PLACED_BLOCK_RING_LIMIT) {
    this.limit = Math.max(16, Math.floor(Number(limit) || PLACED_BLOCK_RING_LIMIT));
    this.set = new Set();
  }

  static makeKey(dimId, pos) {
    const dim = String(dimId || "minecraft:overworld").replace(/^minecraft:/, "");
    return `${dim}:${Math.floor(pos.x)},${Math.floor(pos.y)},${Math.floor(pos.z)}`;
  }

  markPlaced(dimId, pos) {
    if (!pos) return "";
    const k = PlacedBlockRingBuffer.makeKey(dimId, pos);
    if (this.set.has(k)) this.set.delete(k);
    this.set.add(k);
    while (this.set.size > this.limit) {
      this.set.delete(this.set.values().next().value);
    }
    return k;
  }

  hasPlaced(dimId, pos) {
    if (!pos) return false;
    return this.set.has(PlacedBlockRingBuffer.makeKey(dimId, pos));
  }

  consumeIfPlaced(dimId, pos) {
    if (!pos) return false;
    const k = PlacedBlockRingBuffer.makeKey(dimId, pos);
    return this.set.delete(k);
  }

  clear() {
    this.set.clear();
  }
}

// === MESAS ARCANAS 3D + PERMISOS ===
export function safeJsonParse(raw, fallback = null) {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw === "object") return raw;
  try {
    if (typeof globalThis.__sqlite_read_json_v3__ === "function") {
      return globalThis.__sqlite_read_json_v3__(raw, fallback);
    }
    const text = typeof raw === "string" ? raw.trim() : "";
    return text ? JSON.parse(text) : fallback;
  } catch (e) {
    return fallback;
  }
}

export function matchDimensionId(dim1, dim2) {
  if (!dim1 || !dim2) return false;
  return String(dim1).replace(/^minecraft:/, "") === String(dim2).replace(/^minecraft:/, "");
}

export function formatDimShort(dimId) {
  const d = String(dimId || "minecraft:overworld").replace(/^minecraft:/, "");
  if (d === "nether") return "Nether";
  if (d === "the_end") return "End";
  return "Overworld";
}

export function isPlayerOpSafe(player, operatorLevelValue = "Operator") {
  if (!player) return false;
  try {
    if (player.playerPermissionLevel !== undefined && player.playerPermissionLevel === operatorLevelValue) {
      return true;
    }
  } catch (e) {}
  try {
    return Boolean(
      player.isOp === true ||
      (typeof player.isOp === "function" && player.isOp()) ||
      (typeof player.hasTag === "function" && (player.hasTag("op") || player.hasTag("admin")))
    );
  } catch (e) {
    return false;
  }
}

export function isPosInZone(pos, dimId, zone) {
  if (!zone || zone.disabled === true || !zone.min || !zone.max) return false;
  if (!matchDimensionId(dimId, zone.dimension)) return false;
  const px = Math.floor(Number(pos.x));
  const py = Math.floor(Number(pos.y));
  const pz = Math.floor(Number(pos.z));
  const coversFullHeight = zone.zoneType !== "coliseum" && (
    zone.isAdmin === true || zone.isCommunity === true || zone.zoneType === "claim" || !zone.zoneType
  );
  const inXZ = px >= zone.min.x && px <= zone.max.x && pz >= zone.min.z && pz <= zone.max.z;
  if (!inXZ) return false;
  if (coversFullHeight) return true;
  return py >= zone.min.y && py <= zone.max.y;
}

export function hasClaimAccess(player, zone) {
  if (!player || !zone) return false;
  const pName = normalizePlayerName(player.name);
  if (!pName) return false;
  if (normalizePlayerName(zone.owner) === pName) return true;
  return Array.isArray(zone.trusted) && zone.trusted.some((entry) => normalizePlayerName(entry) === pName);
}

/**
 * Valida permisos de colocacion de Mesa Arcana 3D o acciones de encantamiento sobre bloques:
 * Permitido en claim propio/autorizado o mundo abierto libre; bloqueado en Spawn, SafeZones y claims ajenos.
 */
export function evaluateArcaneTablePlacementPermission(player, pos, dimId, context = {}) {
  if (!player || !pos || !dimId) return { allowed: false, reason: "invalid_args" };
  const spawn = context.spawn;
  const spawnRadius = Number.isFinite(context.spawnRadius) ? context.spawnRadius : SPAWN_SAFE_RADIUS;
  if (spawn && matchDimensionId(dimId, spawn.dimension)) {
    const distXZ = Math.hypot((Math.floor(pos.x) + 0.5) - Number(spawn.x || 0), (Math.floor(pos.z) + 0.5) - Number(spawn.z || 0));
    if (distXZ <= spawnRadius && context.isOp !== true) {
      return { allowed: false, reason: "spawn" };
    }
  }
  if (context.protectionReady === false) {
    return { allowed: false, reason: "bridge_syncing" };
  }
  const zones = Array.isArray(context.zones) ? context.zones : [];
  let inProtectedForeignOrAdmin = false;
  let hasOwnOrTrustedClaim = false;
  for (const z of zones) {
    if (!isPosInZone(pos, dimId, z)) continue;
    if (z.isAdmin === true || z.isCommunity === true || z.zoneType === "coliseum") {
      if (context.isOp !== true) return { allowed: false, reason: "admin_zone" };
      return { allowed: true, reason: "op" };
    }
    if (hasClaimAccess(player, z)) {
      hasOwnOrTrustedClaim = true;
    } else {
      inProtectedForeignOrAdmin = true;
    }
  }
  if (inProtectedForeignOrAdmin && !hasOwnOrTrustedClaim && context.isOp !== true) {
    return { allowed: false, reason: "foreign_claim" };
  }
  return { allowed: true, reason: hasOwnOrTrustedClaim ? "claim" : "wilderness" };
}

export function normalizeArcaneTableRecord(id, raw) {
  if (!raw || typeof raw !== "object") return null;
  const owner = normalizePlayerName(raw.owner || raw.ownerDisplay);
  if (!owner) return null;
  return {
    id: String(id || raw.id || `arc_${Date.now()}`),
    owner,
    ownerDisplay: cleanDisplayName(raw.ownerDisplay || raw.owner, "Jugador"),
    dimension: String(raw.dimension || "minecraft:overworld"),
    x: Number(raw.x || 0),
    y: Number(raw.y || 0),
    z: Number(raw.z || 0),
    yaw: Number(raw.yaw || 0),
    entityId: String(raw.entityId || ""),
    createdAt: Number(raw.createdAt || 0),
  };
}

export function normalizeArcaneTablesDb(raw) {
  const parsed = safeJsonParse(raw, {});
  const out = {};
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return out;
  for (const [id, rec] of Object.entries(parsed)) {
    const clean = normalizeArcaneTableRecord(id, rec);
    if (clean) out[clean.id] = clean;
  }
  return out;
}

export function formatArcaneTableNameTag() {
  return "§5§l✦ Mesa Arcana & Desencantador\n§7Toca para encantar o extraer";
}
