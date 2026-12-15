/**
 * PyroLethalityLogic.js — Motor puro de Letalidad ("Modo Terror") para pyro_combat_addon v1.5.0.
 * - 4 Tiers de letalidad con penetración de onda, desgaste de armadura y efectos breves.
 * - Multiplicador Admin configurable en SQLite V3 (classic 1.0x / lethal 1.5x / brutal 2.0x).
 * - Candado estricto de Tótem de Inmortalidad (nunca mata a través de override).
 * - Acoplamiento completo con Blindaje Anti-Pólvora (fcx_rpg_blast_resist).
 */

export const LETHALITY_MODE_DB_KEY = "fcx_pc_lethality_mode";
export const DEFAULT_LETHALITY_MODE = "lethal";

export const LETHALITY_MODES = Object.freeze({
  classic: { id: "classic", label: "Clásico (1.0x)", shortLabel: "Clásico 1.0x", multiplier: 1.0 },
  lethal: { id: "lethal", label: "Letal (1.5x, defecto)", shortLabel: "Letal 1.5x", multiplier: 1.5 },
  brutal: { id: "brutal", label: "Brutal (2.0x)", shortLabel: "Brutal 2.0x", multiplier: 2.0 },
});

export const LETHALITY_MODE_ORDER = Object.freeze(["classic", "lethal", "brutal"]);

export const LETHALITY_TIER_SPECS = Object.freeze({
  1: {
    tier: 1,
    name: "Petardos / Tácticos Ligeros",
    penetrationRate: 0.30,
    armorWear: 2,
    statusEffect: null,
    statusDurationTicks: 0,
  },
  2: {
    tier: 2,
    name: "Demolición / Armas Pesadas",
    penetrationRate: 0.45,
    armorWear: 3,
    statusEffect: null,
    statusDurationTicks: 0,
  },
  3: {
    tier: 3,
    name: "Arsenal Prohibido Exótico",
    penetrationRate: 0.60,
    armorWear: 5,
    statusEffect: "weakness",
    statusDurationTicks: 40,
  },
  4: {
    tier: 4,
    name: "Armas Definitivas / Mega-Bombas",
    penetrationRate: 0.75,
    armorWear: 8,
    statusEffect: null,
    statusDurationTicks: 0,
  },
});

export const EXPLOSIVE_TIER_BY_ITEM = Object.freeze({
  // Tier 1 — Petardos / Tácticos ligeros (30%)
  "fcx:cara_diablo": 1,
  "fcx:garra_tigre": 1,
  "fcx:vela_belica": 1,
  "fcx:buscapies_cazador": 1,
  "fcx:trabuco_chispas": 1,
  "fcx:bomba_cegadora": 1,
  "fcx:bomba_impulso": 1,
  "fcx:fiesta_confeti": 1,
  "fcx:bomba_domino": 1,

  // Tier 2 — Demolición / Armas pesadas / Autónomos (45% + desgaste 3)
  "fcx:bomba_napalm": 2,
  "fcx:mina_cebollon": 2,
  "fcx:bazuca_cohete": 2,
  "fcx:barril_polvora": 2,
  "fcx:manojo_dinamita": 2,
  "fcx:mortero_artilleria": 2,
  "fcx:granada_criogenica": 2,
  "fcx:torpedo_agua": 2,
  "fcx:carga_c4_polvora": 2,
  "fcx:detonador_remoto": 2,
  "fcx:taladro_tunel": 2,
  "fcx:torito_infernal": 2,
  "fcx:lluvia_cohetes": 2,
  "fcx:dron_kamikaze": 2,
  "fcx:torreta_pirotecnica": 2,
  "fcx:pinata_explosiva": 2,
  "fcx:disco_sierra": 2,
  "fcx:cadena_tesla": 2,
  "fcx:enjambre_cohetes": 2,
  "fcx:cohete_helice": 2,
  "fcx:mina_catapulta": 2,
  "fcx:bomba_sismica": 2,
  "fcx:geiser_magma": 2,
  "fcx:bomba_antigravedad": 2,
  "fcx:rueda_catalina": 2,

  // Tier 3 — Arsenal Prohibido Exótico (60% + desgaste 5 + weakness/wither 2s)
  "fcx:bomba_singularidad": 3,
  "fcx:cohete_tormenta": 3,
  "fcx:tornado_fuego": 3,
  "fcx:esfera_plasma": 3,
  "fcx:bomba_crono": 3,
  "fcx:dragon_fuego": 3,
  "fcx:prisma_laser": 3,
  "fcx:lluvia_meteoros": 3,
  "fcx:ventisca_glacial": 3,
  "fcx:bomba_toxica": 3,
  "fcx:bomba_portal": 3,

  // Tier 4 — Armas Definitivas / Mega-Bombas (75% + desgaste 8)
  "fcx:rayo_orbital": 4,
  "fcx:bateria_caos_50": 4,
  "fcx:bateria_apocalipsis_150": 4,
  "fcx:bateria_supernova_300": 4,
  "fcx:bateria_armagedon_500": 4,
});

export function normalizeLethalityMode(raw) {
  const key = String(raw || "").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(LETHALITY_MODES, key) ? key : DEFAULT_LETHALITY_MODE;
}

export function getLethalityModeSpec(mode) {
  return LETHALITY_MODES[normalizeLethalityMode(mode)];
}

export function cycleLethalityMode(currentMode) {
  const clean = normalizeLethalityMode(currentMode);
  const idx = LETHALITY_MODE_ORDER.indexOf(clean);
  return LETHALITY_MODE_ORDER[(idx + 1) % LETHALITY_MODE_ORDER.length];
}

export function getLethalityTierSpec(tier) {
  const num = Math.max(1, Math.min(4, Math.floor(Number(tier) || 1)));
  return LETHALITY_TIER_SPECS[num];
}

export function inferLethalityTier(opts = {}) {
  if (opts.lethalityTier !== undefined && opts.lethalityTier !== null) {
    return Math.max(1, Math.min(4, Math.floor(Number(opts.lethalityTier) || 1)));
  }
  const itemId = String(opts.itemId || opts.sourceItemId || "").trim().toLowerCase();
  if (itemId && Object.prototype.hasOwnProperty.call(EXPLOSIVE_TIER_BY_ITEM, itemId)) {
    return EXPLOSIVE_TIER_BY_ITEM[itemId];
  }
  const dmg = Number(opts.damage ?? 0);
  const radius = Number(opts.radius ?? 0);
  if (dmg >= 20 || radius >= 5.2) return 4;
  if (dmg >= 15 || radius >= 3.6) return 3;
  if (dmg >= 9 || radius >= 2.2) return 2;
  return 1;
}

export function clampRpgBlastResist(rawResist) {
  const n = Number(rawResist ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(0.45, n);
}

/**
 * Calcula el desglose determinístico de daño explosivo, penetrante (anti-armadura),
 * desgaste de armadura y efecto breve por tier.
 */
export function computeLethalDamageBreakdown({
  baseDamage = 0,
  radius = 3.0,
  distance = 0,
  damageRadius = 4.2,
  lethalityTier = null,
  itemId = "",
  lethalityMode = DEFAULT_LETHALITY_MODE,
  rpgBlastResist = 0,
  statusEffect = undefined,
} = {}) {
  const cleanBase = Math.max(0, Number(baseDamage) || 0);
  const tier = inferLethalityTier({ lethalityTier, itemId, damage: cleanBase, radius });
  const tierSpec = getLethalityTierSpec(tier);
  const modeSpec = getLethalityModeSpec(lethalityMode);
  const resist = clampRpgBlastResist(rpgBlastResist);

  if (cleanBase <= 0) {
    return {
      tier,
      mode: modeSpec.id,
      multiplier: modeSpec.multiplier,
      falloff: 0,
      resist,
      explosiveDamage: 0,
      penetratingDamage: 0,
      armorWearPoints: 0,
      statusEffect: null,
      statusDurationTicks: 0,
      absorbedSignificant: false,
    };
  }

  const effDmgRadius = Math.max(1.0, Number(damageRadius) || Math.max(radius * 1.35, radius + 1.2));
  const dist = Math.max(0, Number(distance) || 0);
  const falloff = Math.max(0.25, 1.0 - dist / (effDmgRadius + 0.5));
  const scaledBase = cleanBase * modeSpec.multiplier * falloff;

  const explosiveDamage = Math.max(1, Math.round(scaledBase * (1 - resist)));
  const rawPen = scaledBase * tierSpec.penetrationRate;
  const penetratingDamage = Math.max(0, Math.round(rawPen * (1 - resist)));

  const distWearScale = Math.max(0.5, falloff);
  const armorWearPoints = Math.max(2, Math.min(8, Math.round(tierSpec.armorWear * distWearScale)));

  const directHit = dist <= Math.max(2.2, Number(radius || 3.0) * 0.65);
  const chosenEffect = statusEffect !== undefined ? statusEffect : tierSpec.statusEffect;
  const applyStatus = directHit && chosenEffect ? chosenEffect : null;

  return {
    tier,
    mode: modeSpec.id,
    multiplier: modeSpec.multiplier,
    falloff,
    resist,
    explosiveDamage,
    penetratingDamage,
    armorWearPoints,
    statusEffect: applyStatus,
    statusDurationTicks: applyStatus ? tierSpec.statusDurationTicks : 0,
    absorbedSignificant: resist >= 0.12 && scaledBase >= 8,
  };
}

/**
 * Candado Tótem de Inmortalidad:
 * En Bedrock, EntityDamageCause.override letal ignora el Tótem en manos.
 * Si `hasTotem === true` y `penetratingDamage >= currentHp`, limita el override
 * para dejar al jugador en >= 1 HP y programa un remate con `entityExplosion`
 * en el siguiente tick para que el Tótem salte legítimamente.
 */
export function planPenetratingDamageWithTotem(currentHp, penetratingDamage, hasTotem = false) {
  const hp = Number(currentHp);
  const dmg = Math.max(0, Math.round(Number(penetratingDamage) || 0));
  if (dmg <= 0 || !Number.isFinite(hp) || hp <= 0) {
    return { overrideDamage: 0, followUpExplosionDamage: 0, totemProtected: false };
  }
  if (!hasTotem || hp - dmg >= 1) {
    return { overrideDamage: dmg, followUpExplosionDamage: 0, totemProtected: false };
  }
  const safeOverride = Math.max(0, Math.floor(hp - 1));
  const followUpExplosionDamage = Math.max(12, Math.ceil(dmg * 2.5));
  return {
    overrideDamage: safeOverride,
    followUpExplosionDamage,
    totemProtected: true,
  };
}

/**
 * Calcula puntos efectivos de desgaste de armadura respetando Unbreaking (fórmula vanilla de armadura).
 */
export function computeArmorWearPoints(rawPoints, unbreakingLevel = 0, rng = Math.random) {
  const pts = Math.max(0, Math.floor(Number(rawPoints) || 0));
  const unb = Math.max(0, Math.floor(Number(unbreakingLevel) || 0));
  if (pts <= 0) return 0;
  if (unb <= 0) return pts;
  const breakChance = 0.6 + 0.4 / (unb + 1);
  let applied = 0;
  for (let i = 0; i < pts; i++) {
    if (rng() < breakChance) applied++;
  }
  return applied;
}

/**
 * Calcula nuevo daño de durabilidad de una pieza de armadura sin permitir negativos ni exceder maxDurability.
 */
export function computeNextArmorDamage(currentDamage, maxDurability, wearApplied) {
  const maxDur = Math.max(0, Math.floor(Number(maxDurability) || 0));
  const cur = Math.max(0, Math.floor(Number(currentDamage) || 0));
  const wear = Math.max(0, Math.floor(Number(wearApplied) || 0));
  if (maxDur <= 0) {
    return { nextDamage: 0, broken: false };
  }
  const sum = Math.max(0, cur + wear);
  return {
    nextDamage: Math.min(maxDur, sum),
    broken: sum >= maxDur,
  };
}
