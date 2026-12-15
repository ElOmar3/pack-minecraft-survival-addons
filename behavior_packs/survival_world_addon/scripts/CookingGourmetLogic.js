/**
 * CookingGourmetLogic.js — Nucleo modular puro de Cocina Gourmet 3D (survival_world_addon v1.1.0).
 * Contiene catalogo completo de los 12 platillos/bebidas consumibles, recetas,
 * validacion atomica de ingredientes/espacio, cooldown de consumo, aplicacion
 * segura de buffs compatibles con Anticheat V2 y persistencia de estaciones 3D.
 */

export const KITCHEN_STATIONS_DB_KEY = "kitchen_stations_db";
export const KITCHEN_COOK_STATS_DB_KEY = "kitchen_cook_stats_v1";
export const KITCHEN_STATION_ITEM_ID = "fcx:estacion_cocina";
export const PROP_VARIANT_KITCHEN = 5;
export const MAX_KITCHENS_PER_PLAYER = 4;
export const GOURMET_EAT_COOLDOWN_MS = 2000;
export const GOURMET_PORTION_OPTIONS = Object.freeze([1, 4, 8]);

export const NEGATIVE_EFFECTS_TO_CLEANSE = Object.freeze([
  "poison",
  "nausea",
  "weakness",
  "hunger",
  "wither",
]);

export const GOURMET_CATEGORIES = Object.freeze({
  trabajo_mina: {
    id: "trabajo_mina",
    title: "⛏️ Trabajo y Mina",
    subtitle: "Café, Estofado Minero, Ceviche y Jugo",
  },
  combate_pirotecnia: {
    id: "combate_pirotecnia",
    title: "⚔️ Combate y Pirotecnia",
    subtitle: "Tacos, Pozole, Carne Asada y Elixir",
  },
  curacion_exploracion: {
    id: "curacion_exploracion",
    title: "💚 Curación y Exploración",
    subtitle: "Caldo, Pan Dulce, Chocolate y Banquete",
  },
});

export const GOURMET_CATEGORY_ORDER = Object.freeze([
  "trabajo_mina",
  "combate_pirotecnia",
  "curacion_exploracion",
]);

export const GOURMET_DISHES = Object.freeze([
  {
    id: "fcx:cafe_espresso",
    key: "cafe_espresso",
    name: "Café Espresso",
    category: "trabajo_mina",
    maxStack: 16,
    description: "Bebida caliente concentrada para picar rápido y desplazarte con agilidad.",
    actionBarSummary: "Prisa I (3m) + Velocidad I (1m30s)",
    ingredients: [
      { item: "minecraft:cocoa_beans", count: 2 },
      { item: "minecraft:sugar", count: 1 },
      { item: "minecraft:glass_bottle", count: 1 },
    ],
    buffs: [
      { effect: "haste", duration: 3600, amplifier: 0, showParticles: true },
      { effect: "speed", duration: 1800, amplifier: 0, showParticles: true },
    ],
    cookXp: 10,
  },
  {
    id: "fcx:estofado_minero",
    key: "estofado_minero",
    name: "Estofado Minero",
    category: "trabajo_mina",
    maxStack: 16,
    description: "Caldo sustancioso de caverna: ilumina la oscuridad y acelera el pico.",
    actionBarSummary: "Visión Nocturna (5m) + Prisa I (2m)",
    ingredients: [
      { item: "minecraft:bowl", count: 1 },
      { item: "minecraft:cooked_beef", count: 1 },
      { item: "minecraft:brown_mushroom", count: 1 },
      { item: "minecraft:carrot", count: 1 },
      { item: "minecraft:baked_potato", count: 1 },
    ],
    buffs: [
      { effect: "night_vision", duration: 6000, amplifier: 0, showParticles: false },
      { effect: "haste", duration: 2400, amplifier: 0, showParticles: true },
    ],
    cookXp: 15,
  },
  {
    id: "fcx:ceviche_buzo",
    key: "ceviche_buzo",
    name: "Ceviche del Buzo",
    category: "trabajo_mina",
    maxStack: 16,
    description: "Platillo marino fresco ideal para explorar monumentos oceánicos y grietas sumergidas.",
    actionBarSummary: "Respiración Acuática (4m) + Visión Nocturna (3m)",
    ingredients: [
      { item: "minecraft:bowl", count: 1 },
      { item: "minecraft:cooked_salmon", count: 1 },
      { item: "minecraft:cooked_cod", count: 1 },
      { item: "minecraft:kelp", count: 1 },
      { item: "minecraft:carrot", count: 1 },
    ],
    buffs: [
      { effect: "water_breathing", duration: 4800, amplifier: 0, showParticles: true },
      { effect: "night_vision", duration: 3600, amplifier: 0, showParticles: false },
    ],
    cookXp: 15,
  },
  {
    id: "fcx:jugo_energetico",
    key: "jugo_energetico",
    name: "Jugo Tropical Energético",
    category: "trabajo_mina",
    maxStack: 16,
    description: "Bebida frutal ligera para explorar terreno irregular con salto mejorado.",
    actionBarSummary: "Velocidad I (2m) + Salto I (2m)",
    ingredients: [
      { item: "minecraft:melon_slice", count: 2 },
      { item: "minecraft:apple", count: 1 },
      { item: "minecraft:sugar", count: 1 },
      { item: "minecraft:glass_bottle", count: 1 },
    ],
    buffs: [
      { effect: "speed", duration: 2400, amplifier: 0, showParticles: true },
      { effect: "jump_boost", duration: 2400, amplifier: 0, showParticles: true },
    ],
    cookXp: 12,
  },
  {
    id: "fcx:tacos_pastor",
    key: "tacos_pastor",
    name: "Tacos al Pastor",
    category: "combate_pirotecnia",
    maxStack: 16,
    description: "Orden callejera energética para entrar y salir rápido de refriegas.",
    actionBarSummary: "Regeneración I (12s) + Velocidad I (1m)",
    ingredients: [
      { item: "minecraft:wheat", count: 2 },
      { item: "minecraft:cooked_porkchop", count: 2 },
      { item: "minecraft:melon_slice", count: 1 },
    ],
    buffs: [
      { effect: "regeneration", duration: 240, amplifier: 0, showParticles: true },
      { effect: "speed", duration: 1200, amplifier: 0, showParticles: true },
    ],
    cookXp: 14,
  },
  {
    id: "fcx:pozole_volcanico",
    key: "pozole_volcanico",
    name: "Pozole Volcánico",
    category: "combate_pirotecnia",
    maxStack: 16,
    description: "Cazuela ardiente contra fuego, lava, Nether y bombas incendiarias.",
    actionBarSummary: "Ignífugo (4m) + Resistencia I (45s)",
    ingredients: [
      { item: "minecraft:bowl", count: 1 },
      { item: "minecraft:cooked_porkchop", count: 1 },
      { item: "minecraft:wheat", count: 2 },
      { item: "minecraft:magma_cream", count: 1 },
    ],
    buffs: [
      { effect: "fire_resistance", duration: 4800, amplifier: 0, showParticles: true },
      { effect: "resistance", duration: 900, amplifier: 0, showParticles: true },
    ],
    cookXp: 18,
  },
  {
    id: "fcx:carne_asada",
    key: "carne_asada",
    name: "Carne Asada Norteña",
    category: "combate_pirotecnia",
    maxStack: 16,
    description: "Corte sellado al carbón que potencia tu golpe cuerpo a cuerpo y saciedad.",
    actionBarSummary: "Fuerza I (2m) + Saturación",
    ingredients: [
      { item: "minecraft:cooked_beef", count: 2 },
      { item: "minecraft:baked_potato", count: 1 },
      { item: "minecraft:blaze_powder", count: 1 },
    ],
    buffs: [
      { effect: "strength", duration: 2400, amplifier: 0, showParticles: true },
      { effect: "saturation", duration: 60, amplifier: 0, showParticles: false },
    ],
    cookXp: 18,
  },
  {
    id: "fcx:elixir_demoledor",
    key: "elixir_demoledor",
    name: "Elixir del Demoledor",
    category: "combate_pirotecnia",
    maxStack: 8,
    description: "Brebaje táctico diseñado para duelos explosivos y Arena PvP de Pirotecnia.",
    actionBarSummary: "Resistencia I (1m) + Absorción I (2m) + Ignífugo (1m30s)",
    ingredients: [
      { item: "minecraft:glass_bottle", count: 1 },
      { item: "minecraft:blaze_powder", count: 1 },
      { item: "minecraft:magma_cream", count: 1 },
      { item: "minecraft:gold_ingot", count: 1 },
      { item: "minecraft:redstone", count: 1 },
    ],
    buffs: [
      { effect: "resistance", duration: 1200, amplifier: 0, showParticles: true },
      { effect: "absorption", duration: 2400, amplifier: 0, showParticles: true },
      { effect: "fire_resistance", duration: 1800, amplifier: 0, showParticles: true },
    ],
    cookXp: 24,
  },
  {
    id: "fcx:caldo_pollo",
    key: "caldo_pollo",
    name: "Caldo de Pollo Casero",
    category: "curacion_exploracion",
    maxStack: 16,
    description: "Remedio reconfortante: cura +6 HP inmediatos y limpia veneno, náusea, debilidad y wither.",
    actionBarSummary: "+6 HP + Limpia efectos negativos + Regeneración I (8s)",
    ingredients: [
      { item: "minecraft:bowl", count: 1 },
      { item: "minecraft:cooked_chicken", count: 1 },
      { item: "minecraft:carrot", count: 2 },
      { item: "minecraft:potato", count: 1 },
    ],
    instantHeal: 6,
    cleanseNegative: true,
    buffs: [
      { effect: "regeneration", duration: 160, amplifier: 0, showParticles: true },
    ],
    cookXp: 14,
  },
  {
    id: "fcx:pan_dulce",
    key: "pan_dulce",
    name: "Pan Dulce de Canela",
    category: "curacion_exploracion",
    maxStack: 32,
    description: "Pieza horneada rendidora para recuperar hambre y salud suavemente en viaje.",
    actionBarSummary: "Saturación + Regeneración I (10s)",
    ingredients: [
      { item: "minecraft:wheat", count: 2 },
      { item: "minecraft:sugar", count: 2 },
      { item: "minecraft:egg", count: 1 },
    ],
    buffs: [
      { effect: "saturation", duration: 40, amplifier: 0, showParticles: false },
      { effect: "regeneration", duration: 200, amplifier: 0, showParticles: true },
    ],
    cookXp: 10,
  },
  {
    id: "fcx:chocolate_caliente",
    key: "chocolate_caliente",
    name: "Chocolate Caliente",
    category: "curacion_exploracion",
    maxStack: 16,
    description: "Bebida espumosa de cacao que otorga corazones dorados extra y regeneración.",
    actionBarSummary: "Absorción I (1m30s) + Regeneración I (12s)",
    ingredients: [
      { item: "minecraft:cocoa_beans", count: 2 },
      { item: "minecraft:sugar", count: 1 },
      { item: "minecraft:milk_bucket", count: 1 },
      { item: "minecraft:glass_bottle", count: 1 },
    ],
    buffs: [
      { effect: "absorption", duration: 1800, amplifier: 0, showParticles: true },
      { effect: "regeneration", duration: 240, amplifier: 0, showParticles: true },
    ],
    cookXp: 14,
  },
  {
    id: "fcx:banquete_real",
    key: "banquete_real",
    name: "Banquete Real Survival",
    category: "curacion_exploracion",
    maxStack: 8,
    description: "Festín supremo para jefes, hordas y asaltos finales con cuádruple bendición.",
    actionBarSummary: "Absorción II (3m) + Reg. II (15s) + Resistencia I (1m30s) + Ignífugo (2m)",
    ingredients: [
      { item: "minecraft:cooked_beef", count: 2 },
      { item: "minecraft:cooked_chicken", count: 1 },
      { item: "minecraft:golden_apple", count: 1 },
      { item: "minecraft:golden_carrot", count: 1 },
    ],
    buffs: [
      { effect: "absorption", duration: 3600, amplifier: 1, showParticles: true },
      { effect: "regeneration", duration: 300, amplifier: 1, showParticles: true },
      { effect: "resistance", duration: 1800, amplifier: 0, showParticles: true },
      { effect: "fire_resistance", duration: 2400, amplifier: 0, showParticles: true },
    ],
    cookXp: 30,
  },
]);

export const GOURMET_DISH_BY_ID = Object.freeze(
  Object.fromEntries(GOURMET_DISHES.map((d) => [d.id, d]))
);

export const GOURMET_FRIENDLY_NAMES_ES = Object.freeze({
  "fcx:estacion_cocina": "Estación de Cocina 3D",
  ...Object.fromEntries(GOURMET_DISHES.map((d) => [d.id, d.name])),
});

const INGREDIENT_LABELS_ES = Object.freeze({
  "minecraft:bowl": "Cuenco",
  "minecraft:glass_bottle": "Frasco vacío",
  "minecraft:cocoa_beans": "Granos de cacao",
  "minecraft:sugar": "Azúcar",
  "minecraft:cooked_beef": "Filete cocinado",
  "minecraft:cooked_porkchop": "Chuleta cocinada",
  "minecraft:cooked_chicken": "Pollo cocinado",
  "minecraft:cooked_salmon": "Salmón cocinado",
  "minecraft:cooked_cod": "Bacalao cocinado",
  "minecraft:brown_mushroom": "Champiñón marrón",
  "minecraft:carrot": "Zanahoria",
  "minecraft:potato": "Papa",
  "minecraft:baked_potato": "Papa horneada",
  "minecraft:kelp": "Alga marina",
  "minecraft:melon_slice": "Rebanada de sandía",
  "minecraft:apple": "Manzana",
  "minecraft:wheat": "Trigo",
  "minecraft:egg": "Huevo",
  "minecraft:milk_bucket": "Cubeta de leche",
  "minecraft:magma_cream": "Crema de magma",
  "minecraft:blaze_powder": "Polvo de blaze",
  "minecraft:gold_ingot": "Lingote de oro",
  "minecraft:redstone": "Polvo de redstone",
  "minecraft:golden_apple": "Manzana dorada",
  "minecraft:golden_carrot": "Zanahoria dorada",
});

export function friendlyIngredientName(typeId) {
  const id = String(typeId || "");
  if (INGREDIENT_LABELS_ES[id]) return INGREDIENT_LABELS_ES[id];
  const short = id.split(":")[1] || id;
  return short.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function getGourmetDish(typeId) {
  return GOURMET_DISH_BY_ID[String(typeId || "")] || null;
}

export function getDishesByCategory(categoryId) {
  return GOURMET_DISHES.filter((d) => d.category === categoryId);
}

export function countContainerItemsMap(container) {
  const counts = new Map();
  if (!container) return counts;
  const size = Number(container.size || 0);
  for (let i = 0; i < size; i++) {
    const item = container.getItem(i);
    if (!item || !item.typeId) continue;
    const prev = counts.get(item.typeId) || 0;
    counts.set(item.typeId, prev + Math.max(0, Math.floor(Number(item.amount) || 0)));
  }
  return counts;
}

export function evaluateDishIngredients(dish, countsMap, portions = 1) {
  if (!dish || !Array.isArray(dish.ingredients)) {
    return { ok: false, missing: [], lines: [] };
  }
  const qty = Math.max(1, Math.min(8, Math.floor(Number(portions) || 1)));
  const missing = [];
  const lines = [];
  for (const req of dish.ingredients) {
    const need = req.count * qty;
    const have = countsMap instanceof Map ? (countsMap.get(req.item) || 0) : Number(countsMap?.[req.item] || 0);
    const ok = have >= need;
    if (!ok) missing.push({ item: req.item, need, have });
    lines.push({ item: req.item, label: friendlyIngredientName(req.item), need, have, ok });
  }
  return { ok: missing.length === 0, missing, lines };
}

/**
 * Planifica y valida de forma pura una coccion atómica (1, 4 u 8 porciones).
 */
export function planCookBatchPure(opts) {
  const { dish, countsMap, portions = 1, canFitOutput = () => true } = opts || {};
  if (!dish) return { ok: false, reason: "unknown_dish" };
  const p = Math.floor(Number(portions) || 0);
  if (!Number.isSafeInteger(p) || p < 1 || p > 8) {
    return { ok: false, reason: "invalid_portions" };
  }
  const ingCheck = evaluateDishIngredients(dish, countsMap, p);
  if (!ingCheck.ok) {
    return { ok: false, reason: "missing_ingredients", missing: ingCheck.missing };
  }
  if (!canFitOutput(dish, p)) {
    return { ok: false, reason: "inventory_full" };
  }
  return {
    ok: true,
    portions: p,
    dishId: dish.id,
    consumed: dish.ingredients.map((r) => ({ item: r.item, count: r.count * p })),
    cookXp: (dish.cookXp || 10) * p,
  };
}

/**
 * Descuenta de manera atomica todos los ingredientes requeridos de un container BDS/mock.
 * Verifica primero que cada ingrediente tenga saldo completo antes de mutar ninguna ranura.
 */
export function consumeIngredientsAtomic(container, ingredients, portions = 1) {
  if (!container || !Array.isArray(ingredients)) return false;
  const qty = Math.max(1, Math.min(8, Math.floor(Number(portions) || 1)));
  const counts = countContainerItemsMap(container);
  for (const req of ingredients) {
    if ((counts.get(req.item) || 0) < req.count * qty) return false;
  }

  for (const req of ingredients) {
    let rem = req.count * qty;
    for (let i = 0; i < container.size && rem > 0; i++) {
      const slot = container.getItem(i);
      if (!slot || slot.typeId !== req.item) continue;
      if (slot.amount <= rem) {
        rem -= slot.amount;
        container.setItem(i, undefined);
      } else {
        const next = typeof slot.clone === "function" ? slot.clone() : { ...slot };
        next.amount = slot.amount - rem;
        container.setItem(i, next);
        rem = 0;
      }
    }
    if (rem > 0) return false;
  }
  return true;
}

export function checkAndMarkGourmetEatCooldown(cooldownMap, playerId, now = Date.now()) {
  if (!cooldownMap || !playerId) return { allowed: true, remainingMs: 0 };
  const prev = Number(cooldownMap.get(playerId) || 0);
  if (now - prev < GOURMET_EAT_COOLDOWN_MS) {
    return { allowed: false, remainingMs: GOURMET_EAT_COOLDOWN_MS - (now - prev) };
  }
  cooldownMap.set(playerId, now);
  while (cooldownMap.size > 256) cooldownMap.delete(cooldownMap.keys().next().value);
  return { allowed: true, remainingMs: 0 };
}

/**
 * Aplica los buffs vanilla seguros, limpieza de efectos negativos y curacion controlada.
 */
export function applyGourmetBuffsToPlayer(player, dish) {
  if (!player || !dish) return { ok: false, appliedEffects: [], cleansed: [], healed: 0 };
  const appliedEffects = [];
  const cleansed = [];
  let healed = 0;

  if (dish.cleanseNegative === true && typeof player.removeEffect === "function") {
    for (const negId of NEGATIVE_EFFECTS_TO_CLEANSE) {
      try {
        if (player.removeEffect(negId)) cleansed.push(negId);
      } catch (e) {}
    }
  }

  if (Number(dish.instantHeal) > 0) {
    try {
      const healthComp = player.getComponent?.("minecraft:health");
      if (healthComp && typeof healthComp.setCurrentValue === "function") {
        const maxVal = Number(healthComp.effectiveMax ?? 20);
        const curVal = Number(healthComp.currentValue ?? 0);
        const target = Math.min(maxVal, curVal + Number(dish.instantHeal));
        healed = Math.max(0, target - curVal);
        healthComp.setCurrentValue(target);
      }
    } catch (e) {}
  }

  if (Array.isArray(dish.buffs) && typeof player.addEffect === "function") {
    for (const b of dish.buffs) {
      try {
        player.addEffect(b.effect, b.duration, {
          amplifier: b.amplifier ?? 0,
          showParticles: b.showParticles !== false,
        });
        appliedEffects.push(b);
      } catch (e) {}
    }
  }

  return { ok: true, appliedEffects, cleansed, healed };
}

// === PERSISTENCIA Y FORMATO DE ESTACIONES DE COCINA 3D ===

function cleanName(val, fallback = "Chef") {
  const s = String(val || "").replace(/§[0-9A-FK-OR]/gi, "").trim();
  return s || fallback;
}

function normOwner(val) {
  return cleanName(val, "").replace(/\s+/g, " ").toLowerCase();
}

export function sanitizeKitchenRecord(raw) {
  if (!raw || typeof raw !== "object" || !raw.id) return null;
  const owner = normOwner(raw.ownerName || raw.owner);
  if (!owner) return null;
  return {
    id: String(raw.id),
    owner,
    ownerDisplay: cleanName(raw.ownerDisplay || raw.ownerName || raw.owner, owner),
    variant: PROP_VARIANT_KITCHEN,
    dimension: String(raw.dimension || "minecraft:overworld"),
    x: Number(raw.x || 0),
    y: Number(raw.y || 64),
    z: Number(raw.z || 0),
    yaw: Number(raw.yaw || 0),
    entityId: raw.entityId ? String(raw.entityId) : "",
    dishesCooked: Math.max(0, Math.floor(Number(raw.dishesCooked) || 0)),
    createdAt: Number(raw.createdAt || Date.now()),
  };
}

export function normalizeKitchenStationsDb(raw) {
  let parsed = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try { parsed = JSON.parse(trimmed); } catch (e) { return {}; }
  }
  const out = {};
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return out;
  for (const [id, rec] of Object.entries(parsed)) {
    const clean = sanitizeKitchenRecord({ ...(rec || {}), id: rec?.id || id });
    if (clean) out[clean.id] = clean;
  }
  return out;
}

export function formatKitchenNameTag() {
  return "§6§l🍲 Estación de Cocina Gourmet\n§7Toca para cocinar platillos";
}

export function countPlayerKitchens(db, playerName) {
  const key = normOwner(playerName);
  if (!key || !db) return 0;
  return Object.values(db).filter((k) => normOwner(k.owner) === key).length;
}
