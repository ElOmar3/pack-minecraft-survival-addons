// WeaponData.js — Tabla canónica de armas Java Edition 1.9+ / 1.21+ y modificadores de velocidad/encantamientos

export const TICKS_PER_SECOND = 20;

export const DEFAULT_WEAPON_STATS = Object.freeze({
  id: "default",
  label: "Mano vacía / Otro ítem",
  category: "other",
  javaDamage: 1,
  bedrockDamage: 1,
  aps: 4.0,
});

export const WEAPON_TABLE = Object.freeze({
  // Espadas (1.6 APS)
  "minecraft:wooden_sword": Object.freeze({ label: "Espada de Madera", category: "sword", javaDamage: 4, bedrockDamage: 5, aps: 1.6 }),
  "minecraft:golden_sword": Object.freeze({ label: "Espada de Oro", category: "sword", javaDamage: 4, bedrockDamage: 5, aps: 1.6 }),
  "minecraft:stone_sword": Object.freeze({ label: "Espada de Piedra", category: "sword", javaDamage: 5, bedrockDamage: 6, aps: 1.6 }),
  "minecraft:iron_sword": Object.freeze({ label: "Espada de Hierro", category: "sword", javaDamage: 6, bedrockDamage: 7, aps: 1.6 }),
  "minecraft:diamond_sword": Object.freeze({ label: "Espada de Diamante", category: "sword", javaDamage: 7, bedrockDamage: 8, aps: 1.6 }),
  "minecraft:netherite_sword": Object.freeze({ label: "Espada de Netherita", category: "sword", javaDamage: 8, bedrockDamage: 9, aps: 1.6 }),

  // Hachas (0.8 - 1.0 APS, alto daño base + ruptura de escudo)
  "minecraft:wooden_axe": Object.freeze({ label: "Hacha de Madera", category: "axe", javaDamage: 7, bedrockDamage: 4, aps: 0.8 }),
  "minecraft:golden_axe": Object.freeze({ label: "Hacha de Oro", category: "axe", javaDamage: 7, bedrockDamage: 4, aps: 1.0 }),
  "minecraft:stone_axe": Object.freeze({ label: "Hacha de Piedra", category: "axe", javaDamage: 9, bedrockDamage: 5, aps: 0.8 }),
  "minecraft:iron_axe": Object.freeze({ label: "Hacha de Hierro", category: "axe", javaDamage: 9, bedrockDamage: 6, aps: 0.9 }),
  "minecraft:diamond_axe": Object.freeze({ label: "Hacha de Diamante", category: "axe", javaDamage: 9, bedrockDamage: 7, aps: 1.0 }),
  "minecraft:netherite_axe": Object.freeze({ label: "Hacha de Netherita", category: "axe", javaDamage: 10, bedrockDamage: 8, aps: 1.0 }),

  // Picos (1.2 APS)
  "minecraft:wooden_pickaxe": Object.freeze({ label: "Pico de Madera", category: "pickaxe", javaDamage: 2, bedrockDamage: 3, aps: 1.2 }),
  "minecraft:golden_pickaxe": Object.freeze({ label: "Pico de Oro", category: "pickaxe", javaDamage: 2, bedrockDamage: 3, aps: 1.2 }),
  "minecraft:stone_pickaxe": Object.freeze({ label: "Pico de Piedra", category: "pickaxe", javaDamage: 3, bedrockDamage: 4, aps: 1.2 }),
  "minecraft:iron_pickaxe": Object.freeze({ label: "Pico de Hierro", category: "pickaxe", javaDamage: 4, bedrockDamage: 5, aps: 1.2 }),
  "minecraft:diamond_pickaxe": Object.freeze({ label: "Pico de Diamante", category: "pickaxe", javaDamage: 5, bedrockDamage: 6, aps: 1.2 }),
  "minecraft:netherite_pickaxe": Object.freeze({ label: "Pico de Netherita", category: "pickaxe", javaDamage: 6, bedrockDamage: 7, aps: 1.2 }),

  // Palas (1.0 APS)
  "minecraft:wooden_shovel": Object.freeze({ label: "Pala de Madera", category: "shovel", javaDamage: 2.5, bedrockDamage: 2, aps: 1.0 }),
  "minecraft:golden_shovel": Object.freeze({ label: "Pala de Oro", category: "shovel", javaDamage: 2.5, bedrockDamage: 2, aps: 1.0 }),
  "minecraft:stone_shovel": Object.freeze({ label: "Pala de Piedra", category: "shovel", javaDamage: 3.5, bedrockDamage: 3, aps: 1.0 }),
  "minecraft:iron_shovel": Object.freeze({ label: "Pala de Hierro", category: "shovel", javaDamage: 4.5, bedrockDamage: 4, aps: 1.0 }),
  "minecraft:diamond_shovel": Object.freeze({ label: "Pala de Diamante", category: "shovel", javaDamage: 5.5, bedrockDamage: 5, aps: 1.0 }),
  "minecraft:netherite_shovel": Object.freeze({ label: "Pala de Netherita", category: "shovel", javaDamage: 6.5, bedrockDamage: 6, aps: 1.0 }),

  // Azadas (1.0 / 2.0 / 3.0 / 4.0 APS)
  "minecraft:wooden_hoe": Object.freeze({ label: "Azada de Madera", category: "hoe", javaDamage: 1, bedrockDamage: 2, aps: 1.0 }),
  "minecraft:golden_hoe": Object.freeze({ label: "Azada de Oro", category: "hoe", javaDamage: 1, bedrockDamage: 2, aps: 1.0 }),
  "minecraft:stone_hoe": Object.freeze({ label: "Azada de Piedra", category: "hoe", javaDamage: 1, bedrockDamage: 3, aps: 2.0 }),
  "minecraft:iron_hoe": Object.freeze({ label: "Azada de Hierro", category: "hoe", javaDamage: 1, bedrockDamage: 4, aps: 3.0 }),
  "minecraft:diamond_hoe": Object.freeze({ label: "Azada de Diamante", category: "hoe", javaDamage: 1, bedrockDamage: 5, aps: 4.0 }),
  "minecraft:netherite_hoe": Object.freeze({ label: "Azada de Netherita", category: "hoe", javaDamage: 1, bedrockDamage: 6, aps: 4.0 }),

  // Especiales
  "minecraft:trident": Object.freeze({ label: "Tridente", category: "trident", javaDamage: 9, bedrockDamage: 9, aps: 1.1 }),
  "minecraft:mace": Object.freeze({ label: "Maza", category: "mace", javaDamage: 6, bedrockDamage: 6, aps: 0.6 }),
});

export const UNDEAD_MOBS = new Set([
  "minecraft:zombie",
  "minecraft:husk",
  "minecraft:drowned",
  "minecraft:zombie_villager",
  "minecraft:zombie_villager_v2",
  "minecraft:skeleton",
  "minecraft:stray",
  "minecraft:bogged",
  "minecraft:wither_skeleton",
  "minecraft:wither",
  "minecraft:phantom",
  "minecraft:zombified_piglin",
  "minecraft:zombie_pigman",
  "minecraft:zoglin",
  "minecraft:skeleton_horse",
  "minecraft:zombie_horse",
]);

export const ARTHROPOD_MOBS = new Set([
  "minecraft:spider",
  "minecraft:cave_spider",
  "minecraft:silverfish",
  "minecraft:endermite",
  "minecraft:bee",
]);

/**
 * Normaliza el identificador de ítem con prefijo minecraft: si no lo tiene.
 * @param {string|null|undefined} itemTypeId
 */
export function normalizeWeaponId(itemTypeId) {
  if (!itemTypeId) return "";
  const id = String(itemTypeId).trim().toLowerCase();
  if (!id) return "";
  return id.includes(":") ? id : `minecraft:${id}`;
}

/**
 * Obtiene la definición de arma Java/Bedrock para un typeId o ItemStack.
 * @param {string|{typeId?:string}|null|undefined} itemOrId
 */
export function getWeaponStats(itemOrId) {
  const rawId = typeof itemOrId === "string" ? itemOrId : itemOrId?.typeId;
  const id = normalizeWeaponId(rawId);
  if (id && WEAPON_TABLE[id]) {
    return { id, ...WEAPON_TABLE[id] };
  }
  return { ...DEFAULT_WEAPON_STATS, id: id || "hand" };
}

/**
 * Calcula la velocidad de ataque efectiva en APS aplicando Prisa (+10%/nv) y Fatiga (-10%/nv).
 * @param {number} baseAps
 * @param {number} hasteLevel Nivel humano (1 = Haste I, 0 = sin efecto)
 * @param {number} fatigueLevel Nivel humano (1 = Mining Fatigue I, 0 = sin efecto)
 */
export function getEffectiveAttackSpeed(baseAps, hasteLevel = 0, fatigueLevel = 0) {
  const base = Math.max(0.1, Number(baseAps) || DEFAULT_WEAPON_STATS.aps);
  const haste = Math.max(0, Math.floor(Number(hasteLevel) || 0));
  const fatigue = Math.max(0, Math.floor(Number(fatigueLevel) || 0));
  const speedMultiplier = Math.max(0.1, 1 + 0.1 * haste - 0.1 * fatigue);
  return base * speedMultiplier;
}

/**
 * Ticks necesarios para alcanzar el 100% de carga.
 * @param {number} effectiveAps
 */
export function getRequiredChargeTicks(effectiveAps) {
  const aps = Math.max(0.1, Number(effectiveAps) || DEFAULT_WEAPON_STATS.aps);
  return TICKS_PER_SECOND / aps;
}

/**
 * Lee el nivel humano (amplifier + 1) de un efecto de estado de forma segura.
 * @param {import("@minecraft/server").Entity} entity
 * @param {string} effectId
 */
export function getEffectLevel(entity, effectId) {
  if (!entity || typeof entity.getEffect !== "function") return 0;
  try {
    const clean = String(effectId || "").replace(/^minecraft:/, "");
    const eff = entity.getEffect(clean) || entity.getEffect(`minecraft:${clean}`);
    if (!eff) return 0;
    const amp = Number(eff.amplifier ?? 0);
    return Number.isFinite(amp) && amp >= 0 ? amp + 1 : 0;
  } catch {
    return 0;
  }
}

/**
 * Extrae niveles de encantamientos de combate relevantes desde un ItemStack.
 * @param {import("@minecraft/server").ItemStack|null|undefined} itemStack
 */
export function readWeaponEnchantments(itemStack) {
  const result = { sharpness: 0, smite: 0, baneOfArthropods: 0, knockback: 0, sweeping: 0 };
  if (!itemStack || typeof itemStack.getComponent !== "function") return result;

  try {
    const enchComp = itemStack.getComponent("minecraft:enchantable") || itemStack.getComponent("enchantable");
    const list = enchComp?.getEnchantments?.();
    if (!Array.isArray(list)) return result;

    for (const ench of list) {
      const id = String(ench?.type?.id ?? ench?.type ?? "").toLowerCase().replace(/^minecraft:/, "");
      const lvl = Math.max(0, Math.floor(Number(ench?.level) || 0));
      if (!lvl) continue;
      if (id === "sharpness") result.sharpness = lvl;
      else if (id === "smite") result.smite = lvl;
      else if (id === "bane_of_arthropods") result.baneOfArthropods = lvl;
      else if (id === "knockback") result.knockback = lvl;
      else if (id === "sweeping" || id === "sweeping_edge") result.sweeping = lvl;
    }
  } catch {}

  // Gancho opcional en lore por si un ítem custom otorga Filo Barrido
  try {
    const lore = itemStack.getLore?.();
    if (Array.isArray(lore) && result.sweeping === 0) {
      for (const line of lore) {
        const clean = String(line || "").replace(/§[0-9A-FK-OR]/gi, "").trim();
        const m = clean.match(/^Barrido\s+(I{1,3}|[1-3])$/i);
        if (m) {
          const val = m[1].toUpperCase();
          result.sweeping = val === "III" ? 3 : val === "II" ? 2 : val === "I" ? 1 : Number(val) || 0;
        }
      }
    }
  } catch {}

  return result;
}

/**
 * Calcula los bonos de encantamiento tanto en Java como en Bedrock para una víctima dada.
 * @param {{sharpness:number, smite:number, baneOfArthropods:number}} enchants
 * @param {string} victimTypeId
 */
export function computeEnchantDamageBonuses(enchants, victimTypeId = "") {
  const e = enchants || {};
  const typeId = normalizeWeaponId(victimTypeId);

  const sharpLvl = Math.max(0, Number(e.sharpness) || 0);
  const javaSharp = sharpLvl > 0 ? 0.5 * sharpLvl + 0.5 : 0;
  const bedrockSharp = sharpLvl > 0 ? 1.25 * sharpLvl : 0;

  const smiteLvl = UNDEAD_MOBS.has(typeId) ? Math.max(0, Number(e.smite) || 0) : 0;
  const baneLvl = ARTHROPOD_MOBS.has(typeId) ? Math.max(0, Number(e.baneOfArthropods) || 0) : 0;
  const specialBonus = 2.5 * (smiteLvl + baneLvl);

  return {
    javaBonus: javaSharp + specialBonus,
    bedrockBonus: bedrockSharp + specialBonus,
  };
}
