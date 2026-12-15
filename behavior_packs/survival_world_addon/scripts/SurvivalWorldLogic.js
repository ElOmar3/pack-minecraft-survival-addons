/**
 * SurvivalWorldLogic.js — Nucleo modular puro de Survival+ Paso 2 (survival_world_addon).
 * Gestiona logica pura, contratos, validacion de protecciones/clanes, serializacion
 * anti-dupe, economia offline 24/7, control de acceso a Waystones y ventana de gracia
 * Anticheat V2, operable tanto en BDS 1.26.x como en pruebas unitarias Node.
 */

export const ADDON_ID = "survival_world_addon";
export const PROP_ENTITY_ID = "fcx:survival_prop";

// === CLAVES SQLITE V3 ===
export const SHOPS_DB_KEY = "player_shops_db";
export const WAYSTONES_DB_KEY = "waystones_db";
export const OFFLINE_PAYOUTS_DB_KEY = "offline_payouts_db";

// === ANTICHEAT V2 & SPAWN ===
export const MOVE_GRACE_PROP = "fcx_ac_move_grace_until";
export const DEFAULT_MOVE_GRACE_MS = 3500;
export const SPAWN_SAFE_RADIUS = 36;
export const MAX_SCOREBOARD_BALANCE = 2147483647;

// === LIMITES Y VARIANTES ===
export const MAX_SHOPS_PER_PLAYER = 6;
export const MAX_SHOP_PRICE = 10000000;
export const MAX_SHOP_BUNDLE_SIZE = 64;
export const MAX_SHOP_STOCK = 1728;

export const MAX_WAYSTONES_PER_PLAYER = 4;
export const MAX_WAYSTONE_TOLL = 500;
export const WAYSTONE_COOLDOWN_MS = 10000;

export const PROP_VARIANTS = Object.freeze({
  SHOP_CLASSIC: 0,
  SHOP_GOLD: 1,
  WAYSTONE_STONE: 2,
  WAYSTONE_OBSIDIAN: 3,
  ARCANE_TABLE: 4,
  KITCHEN_STATION: 5,
});

export const WAYSTONE_ACCESS = Object.freeze({
  PRIVATE: "private",
  CLAN: "clan",
  PUBLIC: "public",
});

export const FORBIDDEN_SHOP_ITEM_IDS = new Set([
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

export function cleanDisplayName(value, fallback = "Jugador") {
  const txt = String(value || "")
    .replace(/§[0-9A-FK-OR]/gi, "")
    .trim();
  return txt || fallback;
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
 * Valida permisos de colocacion para Tiendas Fisicas 3D:
 * Deben estar obligatoriamente dentro de un claim propio o autorizado (trusted).
 * Bloqueado en Spawn, SafeZones, Coliseos, Comunidad, claims ajenos y mundo abierto.
 */
export function evaluateShopPlacementPermission(player, pos, dimId, context = {}) {
  if (!player || !pos || !dimId) return { allowed: false, reason: "invalid_args" };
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
  let matchingPlayerClaim = null;
  for (const z of zones) {
    if (!isPosInZone(pos, dimId, z)) continue;
    if (z.zoneType === "coliseum") return { allowed: false, reason: "coliseum" };
    if (z.isAdmin === true || z.zoneType === "safezone") return { allowed: false, reason: "safezone" };
    if (z.isCommunity === true || z.zoneType === "community") return { allowed: false, reason: "community" };
    matchingPlayerClaim = z;
    if (!hasClaimAccess(player, z)) {
      return { allowed: false, reason: "foreign_claim" };
    }
  }

  if (!matchingPlayerClaim) {
    return { allowed: false, reason: "no_claim" };
  }
  return { allowed: true, reason: "allowed", claimOwner: matchingPlayerClaim.owner };
}

/**
 * Valida permisos de colocacion para Obeliscos Waystones 3D:
 * Permitido en claim propio/autorizado o mundo abierto libre.
 * Bloqueado en Spawn, SafeZones, Coliseos, Comunidad y claims ajenos (salvo OP).
 */
export function evaluateWaystonePlacementPermission(player, pos, dimId, context = {}) {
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
    if (!hasClaimAccess(player, z)) return { allowed: false, reason: "foreign_claim" };
  }
  return { allowed: true, reason: "allowed" };
}

// === ANTICHEAT V2 GRACE WINDOW HELPER ===
export function grantAnticheatMoveGrace(player, durationMs = DEFAULT_MOVE_GRACE_MS, now = Date.now()) {
  if (!player || player.isValid === false) return 0;
  try {
    const until = Number(now) + Math.max(500, Math.floor(Number(durationMs) || DEFAULT_MOVE_GRACE_MS));
    const prev = Number(player.getDynamicProperty?.(MOVE_GRACE_PROP) || 0);
    if (until > prev) {
      player.setDynamicProperty?.(MOVE_GRACE_PROP, until);
      return until;
    }
    return prev;
  } catch (e) {
    return 0;
  }
}

// === SERIALIZACION ANTI-DUPE DE ITEMS DE TIENDA ===
export const ARENA_KIT_LORE = "§8[Arena Pirotecnia]";

export function hasArenaKitLore(loreList) {
  return Array.isArray(loreList) && loreList.some((line) => String(line) === ARENA_KIT_LORE);
}

export function isForbiddenShopItemId(typeId) {
  const id = String(typeId || "").toLowerCase();
  if (!id) return true;
  if (FORBIDDEN_SHOP_ITEM_IDS.has(id)) return true;
  if (/^minecraft:[a-z_]+_shulker_box$/.test(id)) return true;
  if (/^minecraft:[a-z_]+_bundle$/.test(id)) return true;
  if (id.startsWith("fcx:mochila_")) return true;
  return false;
}

export function sanitizeShopItemTemplate(record) {
  if (!record || typeof record !== "object") return null;
  const typeId = String(record.typeId || "").trim();
  if (!typeId || isForbiddenShopItemId(typeId)) return null;
  const out = { typeId };
  if (typeof record.nameTag === "string" && record.nameTag.length > 0) {
    out.nameTag = record.nameTag.slice(0, 64);
  }
  if (Array.isArray(record.lore) && record.lore.length > 0) {
    out.lore = record.lore.slice(0, 12).map((line) => String(line).slice(0, 80));
  }
  const dmg = Math.floor(Number(record.damage) || 0);
  if (dmg > 0) out.damage = dmg;
  if (Array.isArray(record.enchants) && record.enchants.length > 0) {
    const cleanEnch = [];
    for (const e of record.enchants) {
      const id = String(e?.id || e?.type || "").trim();
      const level = Math.floor(Number(e?.level) || 0);
      if (id && level >= 1) cleanEnch.push({ id, level });
    }
    if (cleanEnch.length > 0) out.enchants = cleanEnch;
  }
  const maxAmount = Math.max(1, Math.min(64, Math.floor(Number(record.maxAmount) || 64)));
  out.maxAmount = maxAmount;
  return out;
}

export function serializeShopItem(itemStack) {
  if (!itemStack || !itemStack.typeId) return { ok: false, reason: "empty" };
  const typeId = String(itemStack.typeId);
  if (isForbiddenShopItemId(typeId)) {
    return { ok: false, reason: "forbidden_nested_item" };
  }
  const template = {
    typeId,
    maxAmount: Math.max(1, Math.min(64, Math.floor(Number(itemStack.maxAmount) || 64))),
  };
  if (typeof itemStack.nameTag === "string" && itemStack.nameTag.length > 0) {
    template.nameTag = itemStack.nameTag.slice(0, 64);
  }
  try {
    const lore = typeof itemStack.getLore === "function" ? itemStack.getLore() : itemStack.lore;
    if (hasArenaKitLore(lore)) {
      return { ok: false, reason: "arena_kit_item" };
    }
    if (Array.isArray(lore) && lore.length > 0) {
      template.lore = lore.slice(0, 12).map((line) => String(line).slice(0, 80));
    }
  } catch (e) {}
  try {
    const dur = itemStack.getComponent?.("minecraft:durability");
    if (dur && Number(dur.damage || 0) > 0) {
      template.damage = Math.floor(Number(dur.damage));
    }
  } catch (e) {}
  try {
    const ench = itemStack.getComponent?.("minecraft:enchantable");
    const list = ench?.getEnchantments?.() || [];
    if (Array.isArray(list) && list.length > 0) {
      template.enchants = list
        .map((e) => ({ id: String(e?.type?.id || e?.type || ""), level: Math.floor(Number(e?.level) || 0) }))
        .filter((e) => e.id && e.level >= 1);
      if (template.enchants.length === 0) delete template.enchants;
    }
  } catch (e) {}
  return { ok: true, template };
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

export function buildItemStacksFromTemplate(template, totalAmount, ItemStackCtor, EnchantmentTypesApi) {
  const clean = sanitizeShopItemTemplate(template);
  const qty = Math.floor(Number(totalAmount) || 0);
  if (!clean || qty < 1) return [];
  const stacks = [];
  let rem = qty;
  // Usa maxAmount seguro de la instancia real de BDS para respetar herramientas/perlas/totems.
  let realMax = clean.maxAmount;
  try {
    const probe = new ItemStackCtor(clean.typeId, 1);
    if (Number.isFinite(probe?.maxAmount) && probe.maxAmount >= 1) {
      realMax = Math.max(1, Math.min(64, Math.floor(probe.maxAmount)));
    }
  } catch (e) {
    return [];
  }

  while (rem > 0) {
    const batch = Math.min(rem, realMax);
    const stack = new ItemStackCtor(clean.typeId, batch);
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
    stacks.push(stack);
    rem -= batch;
  }
  return stacks;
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

export function formatShopItemLabel(template) {
  if (!template || !template.typeId) return "Sin producto";
  const base = template.nameTag ? `${template.nameTag} (${friendlyItemName(template.typeId)})` : friendlyItemName(template.typeId);
  const notes = [];
  if (Array.isArray(template.enchants) && template.enchants.length > 0) notes.push(`✦${template.enchants.length}enc`);
  if (Number(template.damage || 0) > 0) notes.push(`-${template.damage}uso`);
  return notes.length > 0 ? `${base} [${notes.join(" ")}]` : base;
}

// === NORMALIZACION Y FORMATO DE TIENDAS Y WAYSTONES ===
export function sanitizeShopRecord(raw) {
  if (!raw || typeof raw !== "object" || !raw.id) return null;
  const ownerKey = normalizePlayerName(raw.ownerName || raw.owner);
  if (!ownerKey) return null;
  const variant = Number(raw.variant) === PROP_VARIANTS.SHOP_GOLD
    ? PROP_VARIANTS.SHOP_GOLD
    : PROP_VARIANTS.SHOP_CLASSIC;
  const price = Math.max(1, Math.min(MAX_SHOP_PRICE, Math.floor(Number(raw.price) || 100)));
  const bundleSize = Math.max(1, Math.min(MAX_SHOP_BUNDLE_SIZE, Math.floor(Number(raw.bundleSize) || 1)));
  const stock = Math.max(0, Math.min(MAX_SHOP_STOCK, Math.floor(Number(raw.stock) || 0)));
  const item = raw.item ? sanitizeShopItemTemplate(raw.item) : null;
  return {
    id: String(raw.id),
    owner: ownerKey,
    ownerDisplay: cleanDisplayName(raw.ownerDisplay || raw.ownerName || raw.owner, ownerKey),
    variant,
    price,
    bundleSize,
    stock: item ? stock : 0,
    item,
    totalSoldUnits: Math.max(0, Math.floor(Number(raw.totalSoldUnits) || 0)),
    totalEarned: Math.max(0, Math.floor(Number(raw.totalEarned) || 0)),
    dimension: String(raw.dimension || "minecraft:overworld"),
    x: Number(raw.x || 0),
    y: Number(raw.y || 64),
    z: Number(raw.z || 0),
    yaw: Number(raw.yaw || 0),
    entityId: raw.entityId ? String(raw.entityId) : "",
    createdAt: Number(raw.createdAt || Date.now()),
  };
}

export function normalizeShopsDb(raw) {
  const parsed = safeJsonParse(raw, {});
  const out = {};
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return out;
  for (const [id, rec] of Object.entries(parsed)) {
    const clean = sanitizeShopRecord({ ...(rec || {}), id: rec?.id || id });
    if (clean) out[clean.id] = clean;
  }
  return out;
}

export function formatShopNameTag(shop) {
  const line1 = `§6§l🏪 Tienda de ${cleanDisplayName(shop.ownerDisplay || shop.owner)}`;
  if (!shop.item) {
    return `${line1}\n§7Sin producto configurado\n§eDueño: toca para abastecer`;
  }
  const itemName = cleanDisplayName(shop.item.nameTag || friendlyItemName(shop.item.typeId), "Producto").slice(0, 28);
  const priceStr = `$${Math.max(1, shop.price).toLocaleString("en-US")}`;
  const line2 = `§f${itemName} §7x${shop.bundleSize} §e${priceStr}`;
  const availableLots = Math.floor(shop.stock / Math.max(1, shop.bundleSize));
  const line3 = availableLots > 0
    ? `§aStock: ${shop.stock} §7| §bToca para comprar`
    : "§cAGOTADO";
  return `${line1}\n${line2}\n${line3}`;
}

export function sanitizeWaystoneName(name) {
  const clean = String(name || "")
    .replace(/§[0-9A-FK-OR]/gi, "")
    .replace(/[\r\n\t]/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 24);
  return clean;
}

export function sanitizeWaystoneRecord(raw) {
  if (!raw || typeof raw !== "object" || !raw.id) return null;
  const ownerKey = normalizePlayerName(raw.ownerName || raw.owner);
  const name = sanitizeWaystoneName(raw.name);
  if (!ownerKey || name.length < 3) return null;
  const variant = Number(raw.variant) === PROP_VARIANTS.WAYSTONE_OBSIDIAN
    ? PROP_VARIANTS.WAYSTONE_OBSIDIAN
    : PROP_VARIANTS.WAYSTONE_STONE;
  const accessRaw = String(raw.access || WAYSTONE_ACCESS.PRIVATE).toLowerCase();
  const access = (accessRaw === WAYSTONE_ACCESS.PUBLIC || accessRaw === WAYSTONE_ACCESS.CLAN)
    ? accessRaw
    : WAYSTONE_ACCESS.PRIVATE;
  const toll = access === WAYSTONE_ACCESS.PUBLIC
    ? Math.max(0, Math.min(MAX_WAYSTONE_TOLL, Math.floor(Number(raw.toll) || 0)))
    : 0;
  return {
    id: String(raw.id),
    name,
    owner: ownerKey,
    ownerDisplay: cleanDisplayName(raw.ownerDisplay || raw.ownerName || raw.owner, ownerKey),
    clanKey: raw.clanKey ? String(raw.clanKey).trim().toLowerCase() : "",
    variant,
    access,
    toll,
    dimension: String(raw.dimension || "minecraft:overworld"),
    x: Number(raw.x || 0),
    y: Number(raw.y || 64),
    z: Number(raw.z || 0),
    yaw: Number(raw.yaw || 0),
    entityId: raw.entityId ? String(raw.entityId) : "",
    usesCount: Math.max(0, Math.floor(Number(raw.usesCount) || 0)),
    createdAt: Number(raw.createdAt || Date.now()),
  };
}

export function normalizeWaystonesDb(raw) {
  const parsed = safeJsonParse(raw, {});
  const out = {};
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return out;
  for (const [id, rec] of Object.entries(parsed)) {
    const clean = sanitizeWaystoneRecord({ ...(rec || {}), id: rec?.id || id });
    if (clean) out[clean.id] = clean;
  }
  return out;
}

export function formatWaystoneAccessBadge(waystone) {
  if (waystone.access === WAYSTONE_ACCESS.CLAN) return "§dClan";
  if (waystone.access === WAYSTONE_ACCESS.PUBLIC) {
    return waystone.toll > 0 ? `§aPúblico §e$${waystone.toll}` : "§aPúblico Gratis";
  }
  return "§7Privado";
}

export function formatWaystoneNameTag(waystone) {
  return `§b§l✦ ${waystone.name}\n§7[${formatWaystoneAccessBadge(waystone)}§7]`;
}

// === CLANES Y CONTROL DE ACCESO A WAYSTONES ===
export function resolveClanKeyByNameFromDb(playerName, clansDbRaw, sqliteGetFn = null) {
  const key = normalizePlayerName(playerName);
  if (!key) return "";
  try {
    if (typeof sqliteGetFn === "function") {
      const direct = sqliteGetFn("clans_addon", key, "clan_key");
      if (typeof direct === "string" && direct.trim()) return direct.trim().toLowerCase();
    }
  } catch (e) {}

  const db = safeJsonParse(clansDbRaw, {});
  if (db && typeof db === "object") {
    for (const [clanKey, clan] of Object.entries(db)) {
      if (!clan || typeof clan !== "object") continue;
      if (normalizePlayerName(clan.owner ?? clan.leader) === key) return String(clanKey).toLowerCase();
      if (Array.isArray(clan.members) && clan.members.some((m) => normalizePlayerName(m) === key)) {
        return String(clanKey).toLowerCase();
      }
    }
  }
  return "";
}

export function areSameClan(playerA, playerB, resolver = null) {
  if (!playerA || !playerB) return false;
  const nameA = typeof playerA === "string" ? normalizePlayerName(playerA) : normalizePlayerName(playerA.name);
  const nameB = typeof playerB === "string" ? normalizePlayerName(playerB) : normalizePlayerName(playerB.name);
  if (!nameA || !nameB) return false;
  if (nameA === nameB) return true;
  if (typeof resolver === "function") {
    const clanA = String(resolver(playerA) || "").trim().toLowerCase();
    if (!clanA) return false;
    const clanB = String(resolver(playerB) || "").trim().toLowerCase();
    return Boolean(clanB && clanA === clanB);
  }
  return false;
}

export function canAccessWaystone(waystone, playerName, clanResolver = null, isOp = false) {
  if (!waystone) return false;
  const pKey = normalizePlayerName(playerName);
  if (!pKey) return false;
  if (isOp === true) return true;
  if (normalizePlayerName(waystone.owner) === pKey) return true;
  if (waystone.access === WAYSTONE_ACCESS.PUBLIC) return true;
  if (waystone.access === WAYSTONE_ACCESS.CLAN) {
    return areSameClan(pKey, waystone.owner, clanResolver);
  }
  return false;
}

// === PAGOS OFFLINE 24/7 ===
export function normalizeOfflinePayoutsDb(raw) {
  const parsed = safeJsonParse(raw, {});
  const out = {};
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return out;
  for (const [ownerRaw, entry] of Object.entries(parsed)) {
    const owner = normalizePlayerName(ownerRaw);
    if (!owner || !entry || typeof entry !== "object") continue;
    const totalAmount = Math.max(0, Math.floor(Number(entry.totalAmount) || 0));
    const opsCount = Math.max(0, Math.floor(Number(entry.opsCount) || (Array.isArray(entry.entries) ? entry.entries.length : 0)));
    if (totalAmount <= 0) continue;
    const entries = Array.isArray(entry.entries)
      ? entry.entries.slice(-20).map((e) => ({
          amount: Math.max(0, Math.floor(Number(e?.amount) || 0)),
          sourceType: String(e?.sourceType || "shop"),
          label: String(e?.label || "").slice(0, 48),
          actor: String(e?.actor || "").slice(0, 32),
          ts: Number(e?.ts || Date.now()),
        })).filter((e) => e.amount > 0)
      : [];
    out[owner] = {
      totalAmount,
      opsCount: Math.max(opsCount, entries.length, 1),
      entries,
      updatedAt: Number(entry.updatedAt || Date.now()),
    };
  }
  return out;
}

export function queueOfflinePayoutRecord(db, ownerName, payout) {
  const owner = normalizePlayerName(ownerName);
  const amount = Math.max(0, Math.floor(Number(payout?.amount) || 0));
  if (!owner || amount <= 0) return { ok: false, db };
  const nextDb = normalizeOfflinePayoutsDb(db);
  const cur = nextDb[owner] || { totalAmount: 0, opsCount: 0, entries: [], updatedAt: Date.now() };
  const nextEntries = [
    ...cur.entries,
    {
      amount,
      sourceType: String(payout?.sourceType || "shop"),
      label: String(payout?.label || "").slice(0, 48),
      actor: cleanDisplayName(payout?.actor || "Jugador", "Jugador").slice(0, 32),
      ts: Number(payout?.ts || Date.now()),
    },
  ].slice(-20);

  nextDb[owner] = {
    totalAmount: Math.min(MAX_SCOREBOARD_BALANCE, cur.totalAmount + amount),
    opsCount: cur.opsCount + 1,
    entries: nextEntries,
    updatedAt: Date.now(),
  };
  return { ok: true, db: nextDb, ownerEntry: nextDb[owner] };
}

export function popOfflinePayoutsForPlayer(db, ownerName) {
  const owner = normalizePlayerName(ownerName);
  const cleanDb = normalizeOfflinePayoutsDb(db);
  const pending = owner ? cleanDb[owner] : null;
  if (!pending || pending.totalAmount <= 0) {
    return { found: false, totalAmount: 0, opsCount: 0, entries: [], nextDb: cleanDb, isEmpty: Object.keys(cleanDb).length === 0 };
  }
  delete cleanDb[owner];
  return {
    found: true,
    totalAmount: pending.totalAmount,
    opsCount: pending.opsCount,
    entries: pending.entries,
    nextDb: cleanDb,
    isEmpty: Object.keys(cleanDb).length === 0,
  };
}

// === VALIDACION PURA DE DESTINO SEGURO PARA TELETRANSPORTE ===
export function findSafeTeleportPosition(originPos, getBlockInfoFn, offsets = null) {
  if (!originPos || typeof getBlockInfoFn !== "function") return null;
  const bx = Math.floor(Number(originPos.x));
  const by = Math.floor(Number(originPos.y));
  const bz = Math.floor(Number(originPos.z));
  const candidates = offsets || [
    { dx: 0, dy: 0, dz: 2 },
    { dx: 0, dy: 0, dz: -2 },
    { dx: 2, dy: 0, dz: 0 },
    { dx: -2, dy: 0, dz: 0 },
    { dx: 1, dy: 0, dz: 1 },
    { dx: -1, dy: 0, dz: -1 },
    { dx: 0, dy: 1, dz: 2 },
    { dx: 0, dy: 1, dz: -2 },
    { dx: 0, dy: -1, dz: 2 },
    { dx: 0, dy: 1, dz: 0 },
  ];

  for (const off of candidates) {
    const tx = bx + off.dx;
    const ty = by + off.dy;
    const tz = bz + off.dz;
    try {
      const floor = getBlockInfoFn({ x: tx, y: ty - 1, z: tz });
      const feet = getBlockInfoFn({ x: tx, y: ty, z: tz });
      const head = getBlockInfoFn({ x: tx, y: ty + 1, z: tz });
      if (!floor || !feet || !head) continue;
      if (floor.isSolid && !floor.isHazardous && !feet.isSolid && !feet.isHazardous && !head.isSolid && !head.isHazardous) {
        return { x: tx + 0.5, y: ty, z: tz + 0.5 };
      }
    } catch (e) {}
  }
  return null;
}

// === LOGICA PURA DE COMPRA ATOMICA EN TIENDA (TESTABLE CON MOCKS) ===
export function executeShopPurchasePure(opts) {
  const {
    shopsDb,
    payoutsDb,
    shopId,
    lotsCount,
    buyerName,
    getBuyerBalance,
    chargeBuyer,
    refundBuyer,
    canBuyerFit,
    giveItemsToBuyer,
    creditOnlineOwner,
    now = Date.now(),
  } = opts;

  const shop = shopsDb?.[shopId];
  if (!shop || !shop.item) return { ok: false, reason: "shop_unavailable" };
  const buyerKey = normalizePlayerName(buyerName);
  if (!buyerKey) return { ok: false, reason: "invalid_buyer" };
  if (buyerKey === normalizePlayerName(shop.owner)) {
    return { ok: false, reason: "self_buy_not_allowed" };
  }

  const lots = Math.floor(Number(lotsCount) || 0);
  if (lots < 1) return { ok: false, reason: "invalid_lots" };
  const totalQty = lots * shop.bundleSize;
  if (shop.stock < totalQty) {
    return { ok: false, reason: "insufficient_stock", availableLots: Math.floor(shop.stock / shop.bundleSize) };
  }

  const totalCost = lots * shop.price;
  if (getBuyerBalance() < totalCost) {
    return { ok: false, reason: "insufficient_funds", required: totalCost };
  }
  if (!canBuyerFit(shop.item, totalQty)) {
    return { ok: false, reason: "inventory_full" };
  }

  // Cobro atomico antes de mutar stock y entregar items
  const payRes = chargeBuyer(totalCost, `Compra tienda ${shop.ownerDisplay}: ${friendlyItemName(shop.item.typeId)} x${totalQty}`);
  if (!payRes?.ok) {
    return { ok: false, reason: "payment_failed", required: totalCost };
  }

  const given = giveItemsToBuyer(shop.item, totalQty);
  if (!given) {
    if (typeof refundBuyer === "function") refundBuyer(totalCost, payRes);
    return { ok: false, reason: "delivery_failed_refunded" };
  }

  const nextShop = {
    ...shop,
    stock: shop.stock - totalQty,
    totalSoldUnits: shop.totalSoldUnits + totalQty,
    totalEarned: shop.totalEarned + totalCost,
  };
  const nextShopsDb = { ...shopsDb, [shopId]: nextShop };

  let nextPayoutsDb = normalizeOfflinePayoutsDb(payoutsDb);
  let paidOnline = false;
  if (typeof creditOnlineOwner === "function" && creditOnlineOwner(shop.owner, totalCost, nextShop, totalQty, buyerName)) {
    paidOnline = true;
  } else {
    const qRes = queueOfflinePayoutRecord(nextPayoutsDb, shop.owner, {
      amount: totalCost,
      sourceType: "shop",
      label: `${friendlyItemName(shop.item.typeId)} x${totalQty}`,
      actor: buyerName,
      ts: now,
    });
    nextPayoutsDb = qRes.db;
  }

  return {
    ok: true,
    totalQty,
    totalCost,
    paidOnline,
    shop: nextShop,
    shopsDb: nextShopsDb,
    payoutsDb: nextPayoutsDb,
  };
}
