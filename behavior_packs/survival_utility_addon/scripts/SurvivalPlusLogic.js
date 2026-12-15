/**
 * SurvivalPlusLogic.js — Nucleo modular puro y helpers reutilizables de Survival+ Paso 1.
 * Disenado para ejecutarse tanto dentro de BDS (@minecraft/server 2.11.0) como en
 * pruebas unitarias Node sin efectos secundarios de arranque al importar.
 */

export const ADDON_ID = "survival_utility_addon";

// === CONSTANTES DE SEGURIDAD Y LIMITES ===
export const BREAK_GRACE_PROP = "fcx_ac_break_grace_until";
export const DEFAULT_BREAK_GRACE_MS = 3000;
export const SPAWN_SAFE_RADIUS = 36;

export const MAX_TREE_LOGS = 48;
export const TREE_BATCH_SIZE = 8;
export const MAX_VEIN_ORES = 28;
export const VEIN_BATCH_SIZE = 6;

export const MAX_STORED_PETS = 5;
export const MAX_FALLEN_PETS = 5;
export const PET_REVIVE_COST = 1500;
export const MAX_SCOREBOARD_BALANCE = 2147483647;

export const QOL_PREFS_KEY = "qol_prefs_v1";
export const BACKPACK_DB_KEY = "bp_inv_v1";
export const PETS_DB_KEY = "pets_db_v1";
export const PET_OWNER_INDEX_KEY = "pet_owner_names_v1";

export const DEFAULT_QOL_PREFS = Object.freeze({
  treeFeller: true,
  veinMiner: true,
  fastHarvest: true,
});

// === MOCHILAS TACTICAS (4 NIVELES) ===
export const BACKPACK_TIERS = Object.freeze({
  1: { tier: 1, id: "fcx:mochila_cuero", name: "Mochila Táctica de Cuero", slots: 9, upgradeCost: 2500 },
  2: { tier: 2, id: "fcx:mochila_hierro", name: "Mochila Táctica de Hierro", slots: 18, upgradeCost: 8000 },
  3: { tier: 3, id: "fcx:mochila_diamante", name: "Mochila Táctica de Diamante", slots: 27, upgradeCost: 22000 },
  4: { tier: 4, id: "fcx:mochila_netherita", name: "Mochila Táctica de Netherita", slots: 36, upgradeCost: null },
});

export const BACKPACK_TIER_BY_ID = Object.freeze({
  "fcx:mochila_cuero": 1,
  "fcx:mochila_hierro": 2,
  "fcx:mochila_diamante": 3,
  "fcx:mochila_netherita": 4,
});

export const FORBIDDEN_BACKPACK_ITEM_IDS = new Set([
  "minecraft:shulker_box",
  "minecraft:undyed_shulker_box",
  "minecraft:bundle",
  "minecraft:written_book",
  "minecraft:writable_book",
  "fcx:mochila_cuero",
  "fcx:mochila_hierro",
  "fcx:mochila_diamante",
  "fcx:mochila_netherita",
]);

export function getBackpackTierFromId(typeId) {
  return BACKPACK_TIER_BY_ID[String(typeId || "").toLowerCase()] || 0;
}

export const ARENA_KIT_LORE = "§8[Arena Pirotecnia]";

export function hasArenaKitLore(loreList) {
  return Array.isArray(loreList) && loreList.some((line) => String(line) === ARENA_KIT_LORE);
}

export function isForbiddenBackpackItemId(typeId) {
  const id = String(typeId || "").toLowerCase();
  if (!id) return true;
  if (FORBIDDEN_BACKPACK_ITEM_IDS.has(id)) return true;
  if (/^minecraft:[a-z_]+_shulker_box$/.test(id)) return true;
  if (/^minecraft:[a-z_]+_bundle$/.test(id)) return true;
  if (id.startsWith("fcx:mochila_")) return true;
  return false;
}

export function resolveEffectiveBackpackTier(storedTier, heldTier = 0, inventoryHighestTier = 0) {
  const cleanStored = Math.max(1, Math.min(4, Math.floor(Number(storedTier) || 1)));
  const cleanHeld = Math.max(0, Math.min(4, Math.floor(Number(heldTier) || 0)));
  const cleanInv = Math.max(0, Math.min(4, Math.floor(Number(inventoryHighestTier) || 0)));
  return Math.max(cleanStored, cleanHeld, cleanInv);
}

// === MASCOTAS SOPORTADAS ===
export const SUPPORTED_PET_TYPES = new Set([
  "minecraft:wolf",
  "minecraft:cat",
  "minecraft:parrot",
  "minecraft:horse",
  "minecraft:donkey",
  "minecraft:mule",
  "minecraft:llama",
  "minecraft:camel",
]);

export const PET_SPECIES_LABEL = Object.freeze({
  "minecraft:wolf": "Lobo",
  "minecraft:cat": "Gato",
  "minecraft:parrot": "Loro",
  "minecraft:horse": "Caballo",
  "minecraft:donkey": "Burro",
  "minecraft:mule": "Mula",
  "minecraft:llama": "Llama",
  "minecraft:camel": "Camello",
});

// === TALA INTELIGENTE Y REPLANTEO ===
export const LOG_TO_SAPLING = Object.freeze({
  "minecraft:oak_log": "minecraft:oak_sapling",
  "minecraft:spruce_log": "minecraft:spruce_sapling",
  "minecraft:birch_log": "minecraft:birch_sapling",
  "minecraft:jungle_log": "minecraft:jungle_sapling",
  "minecraft:acacia_log": "minecraft:acacia_sapling",
  "minecraft:dark_oak_log": "minecraft:dark_oak_sapling",
  "minecraft:mangrove_log": "minecraft:mangrove_propagule",
  "minecraft:cherry_log": "minecraft:cherry_sapling",
  "minecraft:pale_oak_log": "minecraft:pale_oak_sapling",
  "minecraft:crimson_stem": "minecraft:crimson_fungus",
  "minecraft:warped_stem": "minecraft:warped_fungus",
});

export const NATURAL_CANOPY_BLOCKS = new Set([
  "minecraft:oak_leaves",
  "minecraft:spruce_leaves",
  "minecraft:birch_leaves",
  "minecraft:jungle_leaves",
  "minecraft:acacia_leaves",
  "minecraft:dark_oak_leaves",
  "minecraft:mangrove_leaves",
  "minecraft:cherry_leaves",
  "minecraft:pale_oak_leaves",
  "minecraft:azalea_leaves",
  "minecraft:flowering_azalea_leaves",
  "minecraft:nether_wart_block",
  "minecraft:warped_wart_block",
  "minecraft:shroomlight",
  "minecraft:mangrove_roots",
  "minecraft:muddy_mangrove_roots",
]);

export const VALID_REPLANT_SOILS = new Set([
  "minecraft:dirt",
  "minecraft:grass_block",
  "minecraft:podzol",
  "minecraft:coarse_dirt",
  "minecraft:mycelium",
  "minecraft:rooted_dirt",
  "minecraft:moss_block",
  "minecraft:pale_moss_block",
  "minecraft:mud",
  "minecraft:muddy_mangrove_roots",
]);

export const NETHER_REPLANT_SOILS = new Set([
  "minecraft:crimson_nylium",
  "minecraft:warped_nylium",
  "minecraft:netherrack",
  "minecraft:soul_soil",
]);

export function canReplantOnSoil(saplingId, soilId) {
  const s = String(saplingId || "").toLowerCase();
  const ground = String(soilId || "").toLowerCase();
  if (!s || !ground) return false;
  if (s === "minecraft:crimson_fungus" || s === "minecraft:warped_fungus") {
    return NETHER_REPLANT_SOILS.has(ground);
  }
  return VALID_REPLANT_SOILS.has(ground);
}

// === MINERIA EN CADENA / VETAS ===
export const PICKAXE_TIERS = Object.freeze({
  "minecraft:wooden_pickaxe": 1,
  "minecraft:golden_pickaxe": 1,
  "minecraft:stone_pickaxe": 2,
  "minecraft:copper_pickaxe": 2,
  "minecraft:iron_pickaxe": 3,
  "minecraft:diamond_pickaxe": 4,
  "minecraft:netherite_pickaxe": 5,
});

export function getPickaxeTier(typeId) {
  const id = String(typeId || "").toLowerCase();
  if (!id) return 0;
  if (PICKAXE_TIERS[id]) return PICKAXE_TIERS[id];
  if (!id.endsWith("_pickaxe")) return 0;
  if (id.includes("netherite")) return 5;
  if (id.includes("diamond")) return 4;
  if (id.includes("iron")) return 3;
  if (id.includes("stone") || id.includes("copper")) return 2;
  return 1;
}

export function isAxeTypeId(typeId) {
  return String(typeId || "").toLowerCase().endsWith("_axe");
}

export const ORE_DEFINITIONS = Object.freeze({
  "minecraft:coal_ore": { family: "coal", minTier: 1, dropId: "minecraft:coal", silkId: "minecraft:coal_ore", minDrops: 1, maxDrops: 1, xp: 1, fortune: true },
  "minecraft:deepslate_coal_ore": { family: "coal", minTier: 1, dropId: "minecraft:coal", silkId: "minecraft:deepslate_coal_ore", minDrops: 1, maxDrops: 1, xp: 1, fortune: true },
  "minecraft:copper_ore": { family: "copper", minTier: 2, dropId: "minecraft:raw_copper", silkId: "minecraft:copper_ore", minDrops: 2, maxDrops: 5, xp: 1, fortune: true },
  "minecraft:deepslate_copper_ore": { family: "copper", minTier: 2, dropId: "minecraft:raw_copper", silkId: "minecraft:deepslate_copper_ore", minDrops: 2, maxDrops: 5, xp: 1, fortune: true },
  "minecraft:iron_ore": { family: "iron", minTier: 2, dropId: "minecraft:raw_iron", silkId: "minecraft:iron_ore", minDrops: 1, maxDrops: 1, xp: 1, fortune: true },
  "minecraft:deepslate_iron_ore": { family: "iron", minTier: 2, dropId: "minecraft:raw_iron", silkId: "minecraft:deepslate_iron_ore", minDrops: 1, maxDrops: 1, xp: 1, fortune: true },
  "minecraft:gold_ore": { family: "gold", minTier: 3, dropId: "minecraft:raw_gold", silkId: "minecraft:gold_ore", minDrops: 1, maxDrops: 1, xp: 2, fortune: true },
  "minecraft:deepslate_gold_ore": { family: "gold", minTier: 3, dropId: "minecraft:raw_gold", silkId: "minecraft:deepslate_gold_ore", minDrops: 1, maxDrops: 1, xp: 2, fortune: true },
  "minecraft:redstone_ore": { family: "redstone", minTier: 3, dropId: "minecraft:redstone", silkId: "minecraft:redstone_ore", minDrops: 4, maxDrops: 5, xp: 3, fortune: true, redstoneFortune: true },
  "minecraft:lit_redstone_ore": { family: "redstone", minTier: 3, dropId: "minecraft:redstone", silkId: "minecraft:redstone_ore", minDrops: 4, maxDrops: 5, xp: 3, fortune: true, redstoneFortune: true },
  "minecraft:deepslate_redstone_ore": { family: "redstone", minTier: 3, dropId: "minecraft:redstone", silkId: "minecraft:deepslate_redstone_ore", minDrops: 4, maxDrops: 5, xp: 3, fortune: true, redstoneFortune: true },
  "minecraft:lit_deepslate_redstone_ore": { family: "redstone", minTier: 3, dropId: "minecraft:redstone", silkId: "minecraft:deepslate_redstone_ore", minDrops: 4, maxDrops: 5, xp: 3, fortune: true, redstoneFortune: true },
  "minecraft:lapis_ore": { family: "lapis", minTier: 3, dropId: "minecraft:lapis_lazuli", silkId: "minecraft:lapis_ore", minDrops: 4, maxDrops: 9, xp: 3, fortune: true },
  "minecraft:deepslate_lapis_ore": { family: "lapis", minTier: 3, dropId: "minecraft:lapis_lazuli", silkId: "minecraft:deepslate_lapis_ore", minDrops: 4, maxDrops: 9, xp: 3, fortune: true },
  "minecraft:diamond_ore": { family: "diamond", minTier: 3, dropId: "minecraft:diamond", silkId: "minecraft:diamond_ore", minDrops: 1, maxDrops: 1, xp: 5, fortune: true },
  "minecraft:deepslate_diamond_ore": { family: "diamond", minTier: 3, dropId: "minecraft:diamond", silkId: "minecraft:deepslate_diamond_ore", minDrops: 1, maxDrops: 1, xp: 5, fortune: true },
  "minecraft:emerald_ore": { family: "emerald", minTier: 3, dropId: "minecraft:emerald", silkId: "minecraft:emerald_ore", minDrops: 1, maxDrops: 1, xp: 5, fortune: true },
  "minecraft:deepslate_emerald_ore": { family: "emerald", minTier: 3, dropId: "minecraft:emerald", silkId: "minecraft:deepslate_emerald_ore", minDrops: 1, maxDrops: 1, xp: 5, fortune: true },
  "minecraft:nether_gold_ore": { family: "nether_gold", minTier: 1, dropId: "minecraft:gold_nugget", silkId: "minecraft:nether_gold_ore", minDrops: 2, maxDrops: 6, xp: 1, fortune: true },
  "minecraft:quartz_ore": { family: "quartz", minTier: 1, dropId: "minecraft:quartz", silkId: "minecraft:quartz_ore", minDrops: 1, maxDrops: 1, xp: 3, fortune: true },
  "minecraft:ancient_debris": { family: "ancient_debris", minTier: 4, dropId: "minecraft:ancient_debris", silkId: "minecraft:ancient_debris", minDrops: 1, maxDrops: 1, xp: 6, fortune: false },
});

export function computeOreDropCount(oreDef, fortuneLevel = 0, rng = Math.random) {
  if (!oreDef) return 0;
  const base = oreDef.minDrops === oreDef.maxDrops
    ? oreDef.minDrops
    : oreDef.minDrops + Math.floor(rng() * (oreDef.maxDrops - oreDef.minDrops + 1));
  const f = Math.max(0, Math.floor(Number(fortuneLevel) || 0));
  if (!oreDef.fortune || f <= 0) return base;
  if (oreDef.redstoneFortune) {
    return base + Math.floor(rng() * (f + 1));
  }
  // Multiplicador estandar vanilla de Fortuna (probabilidad 2/(f+2) de base, si no bonus uniforme 2..f+1)
  const roll = rng();
  if (roll < 2 / (f + 2)) return base;
  const mult = 2 + Math.floor(rng() * f);
  return base * mult;
}

// === COSECHA RAPIDA ===
export const CROP_DEFINITIONS = Object.freeze({
  "minecraft:wheat": { state: "growth", mature: 7, productId: "minecraft:wheat", seedId: "minecraft:wheat_seeds", minSeeds: 1, maxSeeds: 4 },
  "minecraft:carrots": { state: "growth", mature: 7, productId: "minecraft:carrot", seedId: "minecraft:carrot", minProduct: 2, maxProduct: 5, sharedSeed: true },
  "minecraft:potatoes": { state: "growth", mature: 7, productId: "minecraft:potato", seedId: "minecraft:potato", minProduct: 2, maxProduct: 5, sharedSeed: true },
  "minecraft:beetroot": { state: "growth", mature: 7, productId: "minecraft:beetroot", seedId: "minecraft:beetroot_seeds", minSeeds: 1, maxSeeds: 4 },
  "minecraft:nether_wart": { state: "age", fallbackState: "growth", mature: 3, productId: "minecraft:nether_wart", seedId: "minecraft:nether_wart", minProduct: 2, maxProduct: 4, sharedSeed: true },
});

// === HELPER PURO DE PROTECCIONES Y SPAWN ===
export function matchDimensionId(dim1, dim2) {
  if (!dim1 || !dim2) return false;
  return String(dim1).replace(/^minecraft:/, "") === String(dim2).replace(/^minecraft:/, "");
}

export function normalizePlayerName(value) {
  const raw = typeof value === "object" && value !== null
    ? (value.name ?? value.playerName ?? value.gamertag ?? "")
    : value;
  return String(raw || "")
    .replace(/§[0-9A-FK-OR]/gi, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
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

export function evaluateBlockPermission(player, pos, dimId, context = {}) {
  if (!player || !pos || !dimId) return { allowed: false, reason: "invalid_args" };
  if (context.isOp === true) return { allowed: true, reason: "op" };

  const spawn = context.spawn;
  const spawnRadius = Number.isFinite(context.spawnRadius) ? context.spawnRadius : SPAWN_SAFE_RADIUS;
  if (spawn && matchDimensionId(dimId, spawn.dimension)) {
    const distXZ = Math.hypot((pos.x + 0.5) - Number(spawn.x || 0), (pos.z + 0.5) - Number(spawn.z || 0));
    if (distXZ <= spawnRadius) {
      return { allowed: false, reason: "spawn" };
    }
  }

  if (context.protectionReady === false) {
    return { allowed: false, reason: "bridge_syncing" };
  }

  const zones = Array.isArray(context.zones) ? context.zones : [];
  for (const z of zones) {
    if (!isPosInZone(pos, dimId, z)) continue;
    if (z.zoneType === "coliseum") return { allowed: false, reason: "coliseum" };
    if (z.isAdmin === true || z.zoneType === "safezone") return { allowed: false, reason: "safezone" };
    if (z.isCommunity === true || z.zoneType === "community") return { allowed: false, reason: "community" };
    if (!hasClaimAccess(player, z)) return { allowed: false, reason: "claim" };
  }

  return { allowed: true, reason: "allowed" };
}

// === ANTICHEAT V2 GRACE WINDOW HELPER ===
export function grantAnticheatBreakGrace(player, durationMs = DEFAULT_BREAK_GRACE_MS, now = Date.now()) {
  if (!player || player.isValid === false) return 0;
  try {
    const until = Number(now) + Math.max(500, Math.floor(Number(durationMs) || DEFAULT_BREAK_GRACE_MS));
    const prev = Number(player.getDynamicProperty?.(BREAK_GRACE_PROP) || 0);
    if (until > prev) {
      player.setDynamicProperty?.(BREAK_GRACE_PROP, until);
      return until;
    }
    return prev;
  } catch (e) {
    return 0;
  }
}

// === SERIALIZACION DE ITEMS EN MOCHILA ===
export function sanitizeBackpackSlotRecord(record) {
  if (!record || typeof record !== "object") return null;
  const typeId = String(record.typeId || "").trim();
  if (!typeId || isForbiddenBackpackItemId(typeId)) return null;
  const amount = Math.floor(Number(record.amount) || 0);
  if (amount < 1) return null;

  const out = { typeId, amount };
  if (typeof record.nameTag === "string" && record.nameTag.length > 0) {
    out.nameTag = record.nameTag.slice(0, 64);
  }
  if (Array.isArray(record.lore) && record.lore.length > 0) {
    out.lore = record.lore.slice(0, 12).map((line) => String(line).slice(0, 80));
  }
  const dmg = Math.floor(Number(record.damage) || 0);
  if (dmg > 0) {
    out.damage = dmg;
  }
  if (Array.isArray(record.enchants) && record.enchants.length > 0) {
    const cleanEnch = [];
    for (const e of record.enchants) {
      const id = String(e?.id || e?.type || "").trim();
      const level = Math.floor(Number(e?.level) || 0);
      if (id && level >= 1) cleanEnch.push({ id, level });
    }
    if (cleanEnch.length > 0) out.enchants = cleanEnch;
  }
  return out;
}

export function serializeItemStack(itemStack, amountOverride = null) {
  if (!itemStack || !itemStack.typeId) return { ok: false, reason: "empty" };
  const typeId = String(itemStack.typeId);
  if (isForbiddenBackpackItemId(typeId)) {
    return { ok: false, reason: "forbidden_nested_item" };
  }

  const rawQty = amountOverride !== null && amountOverride !== undefined ? amountOverride : itemStack.amount;
  const amount = Math.floor(Number(rawQty) || 0);
  if (amount < 1) return { ok: false, reason: "invalid_amount" };

  const record = { typeId, amount };
  if (typeof itemStack.nameTag === "string" && itemStack.nameTag.length > 0) {
    record.nameTag = itemStack.nameTag.slice(0, 64);
  }
  try {
    const lore = typeof itemStack.getLore === "function" ? itemStack.getLore() : itemStack.lore;
    if (hasArenaKitLore(lore)) {
      return { ok: false, reason: "arena_kit_item" };
    }
    if (Array.isArray(lore) && lore.length > 0) {
      record.lore = lore.slice(0, 12).map((line) => String(line).slice(0, 80));
    }
  } catch (e) {}
  try {
    const dur = itemStack.getComponent?.("minecraft:durability");
    if (dur && Number(dur.damage || 0) > 0) {
      record.damage = Math.floor(Number(dur.damage));
    }
  } catch (e) {}
  try {
    const ench = itemStack.getComponent?.("minecraft:enchantable");
    const list = ench?.getEnchantments?.() || [];
    if (Array.isArray(list) && list.length > 0) {
      record.enchants = list
        .map((e) => ({ id: String(e?.type?.id || e?.type || ""), level: Math.floor(Number(e?.level) || 0) }))
        .filter((e) => e.id && e.level >= 1);
      if (record.enchants.length === 0) delete record.enchants;
    }
  } catch (e) {}

  return { ok: true, record };
}

export function itemSignature(record) {
  if (!record) return "";
  return JSON.stringify({
    t: record.typeId,
    n: record.nameTag || "",
    l: Array.isArray(record.lore) ? record.lore : [],
    d: Number(record.damage || 0),
    e: Array.isArray(record.enchants) ? record.enchants : [],
  });
}

export function deserializeToItemStack(record, ItemStackCtor, EnchantmentTypesApi) {
  const clean = sanitizeBackpackSlotRecord(record);
  if (!clean) return null;
  const stack = new ItemStackCtor(clean.typeId, clean.amount);
  if (clean.nameTag) stack.nameTag = clean.nameTag;
  if (clean.lore && clean.lore.length > 0 && typeof stack.setLore === "function") {
    stack.setLore(clean.lore);
  }
  if (clean.damage > 0) {
    try {
      const dur = stack.getComponent?.("minecraft:durability");
      if (dur) {
        const cap = Number.isFinite(dur.maxDurability) ? dur.maxDurability : clean.damage;
        dur.damage = Math.max(0, Math.min(cap, clean.damage));
      }
    } catch (e) {}
  }
  if (clean.enchants && clean.enchants.length > 0 && EnchantmentTypesApi) {
    try {
      const enchComp = stack.getComponent?.("minecraft:enchantable");
      if (enchComp) {
        for (const e of clean.enchants) {
          let typeObj = EnchantmentTypesApi.get(e.id);
          if (!typeObj) typeObj = EnchantmentTypesApi.get(String(e.id).replace(/^minecraft:/, ""));
          if (!typeObj && !String(e.id).startsWith("minecraft:")) typeObj = EnchantmentTypesApi.get(`minecraft:${e.id}`);
          if (typeObj) enchComp.addEnchantment({ type: typeObj, level: e.level });
        }
      }
    } catch (e) {}
  }
  return stack;
}

export function addRecordToBackpackState(bpState, record, maxStackSize = 64) {
  const clean = sanitizeBackpackSlotRecord(record);
  if (!clean) return { ok: false, reason: "invalid_or_forbidden" };
  const tierSpec = BACKPACK_TIERS[bpState.tier] || BACKPACK_TIERS[1];
  const maxSlots = tierSpec.slots;
  const sig = itemSignature(clean);
  const stackLimit = Math.max(1, Math.min(64, Math.floor(Number(maxStackSize) || 64)));

  // Clonar slots para mutacion atomica tras validar capacidad
  const nextSlots = (Array.isArray(bpState.slots) ? bpState.slots : []).map((s) => ({ ...s }));
  let remaining = clean.amount;

  for (const slot of nextSlots) {
    if (remaining <= 0) break;
    if (slot.amount < stackLimit && itemSignature(slot) === sig) {
      const canAdd = Math.min(remaining, stackLimit - slot.amount);
      slot.amount += canAdd;
      remaining -= canAdd;
    }
  }
  while (remaining > 0) {
    if (nextSlots.length >= maxSlots) {
      return { ok: false, reason: "backpack_full", maxSlots };
    }
    const batch = Math.min(remaining, stackLimit);
    nextSlots.push({ ...clean, amount: batch });
    remaining -= batch;
  }

  return { ok: true, slots: nextSlots };
}

export function normalizeBackpackState(raw) {
  const obj = typeof raw === "string" ? safeJsonParse(raw, {}) : (raw && typeof raw === "object" ? raw : {});
  const tier = Math.max(1, Math.min(4, Math.floor(Number(obj.tier) || 1)));
  const rawSlots = Array.isArray(obj.slots) ? obj.slots : [];
  const slots = [];
  for (const s of rawSlots) {
    const clean = sanitizeBackpackSlotRecord(s);
    if (clean) slots.push(clean);
  }
  return {
    tier,
    slots,
    updatedAt: Number(obj.updatedAt || Date.now()),
  };
}

// === NORMALIZACION Y LIMITES DE MASCOTAS ===
export function normalizePetsState(raw) {
  const obj = typeof raw === "string" ? safeJsonParse(raw, {}) : (raw && typeof raw === "object" ? raw : {});
  const stored = Array.isArray(obj.stored) ? obj.stored.filter((p) => p && SUPPORTED_PET_TYPES.has(p.typeId)).slice(0, MAX_STORED_PETS) : [];
  const fallen = Array.isArray(obj.fallen) ? obj.fallen.filter((p) => p && SUPPORTED_PET_TYPES.has(p.typeId)).slice(0, MAX_FALLEN_PETS) : [];
  return {
    stored,
    fallen,
    updatedAt: Number(obj.updatedAt || Date.now()),
  };
}

export function addStoredPetToState(petsState, petRecord) {
  if (!petRecord || !SUPPORTED_PET_TYPES.has(petRecord.typeId)) {
    return { ok: false, reason: "unsupported_species" };
  }
  if (petsState.stored.length >= MAX_STORED_PETS) {
    return { ok: false, reason: "limit_reached", max: MAX_STORED_PETS };
  }
  const next = {
    ...petsState,
    stored: [...petsState.stored, petRecord],
    updatedAt: Date.now(),
  };
  return { ok: true, state: next };
}

export function addFallenPetToState(petsState, petRecord) {
  if (!petRecord || !SUPPORTED_PET_TYPES.has(petRecord.typeId)) {
    return { ok: false, reason: "unsupported_species" };
  }
  const filtered = petsState.fallen.filter((p) => p.id !== petRecord.id);
  const nextFallen = [petRecord, ...filtered].slice(0, MAX_FALLEN_PETS);
  return {
    ok: true,
    state: {
      ...petsState,
      fallen: nextFallen,
      updatedAt: Date.now(),
    },
  };
}

// === BFS PURO PARA TALA INTELIGENTE Y MINERIA EN VETA (TESTABLE SIN BDS) ===
function posKey(p) {
  return `${Math.floor(p.x)}:${Math.floor(p.y)}:${Math.floor(p.z)}`;
}

export function planChainBlocks(opts) {
  const {
    startPos,
    dimId,
    maxBlocks,
    getBlockType,
    isTargetBlock,
    canModifyBlock,
    minY = -64,
    maxRadiusXZ = 10,
    maxDeltaY = 32,
  } = opts;

  const startFloor = { x: Math.floor(startPos.x), y: Math.floor(startPos.y), z: Math.floor(startPos.z) };
  const visited = new Set([posKey(startFloor)]);
  const queue = [startFloor];
  const matched = [];
  let blockedCount = 0;

  while (queue.length > 0 && matched.length < maxBlocks) {
    const cur = queue.shift();
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (dx === 0 && dy === 0 && dz === 0) continue;
          const nx = cur.x + dx;
          const ny = cur.y + dy;
          const nz = cur.z + dz;
          if (ny < minY) continue;
          if (Math.abs(nx - startFloor.x) > maxRadiusXZ || Math.abs(nz - startFloor.z) > maxRadiusXZ) continue;
          if (Math.abs(ny - startFloor.y) > maxDeltaY) continue;
          const nk = `${nx}:${ny}:${nz}`;
          if (visited.has(nk)) continue;
          visited.add(nk);

          const typeId = getBlockType({ x: nx, y: ny, z: nz });
          if (!typeId || !isTargetBlock(typeId)) continue;

          if (canModifyBlock && !canModifyBlock({ x: nx, y: ny, z: nz }, dimId)) {
            blockedCount++;
            continue;
          }

          const pt = { x: nx, y: ny, z: nz, typeId };
          matched.push(pt);
          queue.push(pt);
          if (matched.length >= maxBlocks) break;
        }
        if (matched.length >= maxBlocks) break;
      }
      if (matched.length >= maxBlocks) break;
    }
  }

  return { blocks: matched, blockedCount };
}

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

export const FRIENDLY_ITEM_NAMES_ES = Object.freeze({
  "fcx:mochila_cuero": "Mochila Táctica de Cuero",
  "fcx:mochila_hierro": "Mochila Táctica de Hierro",
  "fcx:mochila_diamante": "Mochila Táctica de Diamante",
  "fcx:mochila_netherita": "Mochila Táctica de Netherita",
  "fcx:silbato_mascotas": "Silbato de Mascotas",
  "fcx:tienda_jugador": "Puesto de Tienda 3D",
  "fcx:obelisco_waystone": "Obelisco Waystone 3D",
  "fcx:mesa_arcana": "Mesa Arcana 3D",
  "fcx:pergamino_arcano": "Pergamino Arcano",
  "fcx:esencia_arcana": "Esencia Arcana",
  "fcx:estacion_cocina": "Estación de Cocina 3D",
  "fcx:cafe_espresso": "Café Espresso",
  "fcx:estofado_minero": "Estofado Minero",
  "fcx:ceviche_buzo": "Ceviche del Buzo",
  "fcx:tacos_pastor": "Tacos al Pastor",
  "fcx:pozole_volcanico": "Pozole Volcánico",
  "fcx:carne_asada": "Carne Asada Norteña",
  "fcx:elixir_demoledor": "Elixir del Demoledor",
  "fcx:caldo_pollo": "Caldo de Pollo Casero",
  "fcx:pan_dulce": "Pan Dulce de Canela",
  "fcx:chocolate_caliente": "Chocolate Caliente",
  "fcx:jugo_energetico": "Jugo Tropical Energético",
  "fcx:banquete_real": "Banquete Real Survival",
});

export function friendlyItemName(typeId) {
  const id = String(typeId || "unknown");
  if (FRIENDLY_ITEM_NAMES_ES[id]) return FRIENDLY_ITEM_NAMES_ES[id];
  const short = id.split(":")[1] || id;
  return short.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
