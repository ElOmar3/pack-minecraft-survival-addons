import {
  CommandPermissionLevel,
  CustomCommandStatus,
  EquipmentSlot,
  ItemStack,
  PlayerPermissionLevel,
  system,
  world,
} from "@minecraft/server";
import {
  ActionFormData,
  FormCancelationReason,
  ModalFormData,
} from "@minecraft/server-ui";

// === PERSISTENCIA SQLITE PUENTE V3 (SEGURO PARA /reload) ===
if (!globalThis.__sqlite_store_v2__) globalThis.__sqlite_store_v2__ = new Map();
if (!globalThis.__sqlite_write_ts_v3__) globalThis.__sqlite_write_ts_v3__ = new Map();
if (!globalThis.__sqlite_pending_v3__) globalThis.__sqlite_pending_v3__ = new Map();
if (!globalThis.__sqlite_unflushed_v3__) globalThis.__sqlite_unflushed_v3__ = new Map();
if (!globalThis.__sqlite_owner_key_v2__) {
  globalThis.__sqlite_owner_key_v2__ = function(owner) {
    if (typeof owner === "string") return owner;
    if (!owner) return "world";
    if (owner.name) return String(owner.name).toLowerCase();
    if (owner.id !== undefined) return String(owner.id);
    return "world";
  };
}
if (!globalThis.__sqlite_get_prop_v2__) {
  globalThis.__sqlite_get_prop_v2__ = function(addon, owner, key) {
    if (!addon || owner === undefined || owner === null || key === undefined) return undefined;
    const addonStore = globalThis.__sqlite_store_v2__.get(String(addon));
    const ownerStore = addonStore ? addonStore.get(globalThis.__sqlite_owner_key_v2__(owner)) : undefined;
    return ownerStore ? ownerStore[key] : undefined;
  };
}
// Lector tolerante: el demonio rehidrata objetos ya parseados; los datos legacy son strings JSON.
if (!globalThis.__sqlite_read_json_v3__) {
  globalThis.__sqlite_read_json_v3__ = function(raw, fallback) {
    const fb = fallback === undefined ? null : fallback;
    if (raw === undefined || raw === null) return fb;
    if (typeof raw === "object") return raw;
    if (typeof raw !== "string") return raw;
    const text = raw.trim();
    if (!text) return fb;
    try { return JSON.parse(text); } catch (e) { return fb; }
  };
}
if (!globalThis.__sqlite_set_prop_v2__) {
  globalThis.__sqlite_set_prop_v2__ = function(addon, owner, key, value) {
    if (!addon || owner === undefined || owner === null || key === undefined) return;
    const addonKey = String(addon);
    const ownerKey = globalThis.__sqlite_owner_key_v2__(owner);
    let addonStore = globalThis.__sqlite_store_v2__.get(addonKey);
    if (!addonStore) { addonStore = new Map(); globalThis.__sqlite_store_v2__.set(addonKey, addonStore); }
    let ownerStore = addonStore.get(ownerKey);
    if (!ownerStore) { ownerStore = {}; addonStore.set(ownerKey, ownerStore); }
    const payload = { addon: addonKey, owner: ownerKey, key };
    if (value === undefined) { delete ownerStore[key]; payload.deleted = true; }
    else { ownerStore[key] = value; payload.deleted = false; payload.value = value; }
    const compositeKey = addonKey + "\u0000" + ownerKey + "\u0000" + String(key);
    globalThis.__sqlite_write_ts_v3__.set(compositeKey, Date.now());
    try {
      const line = "[SQLITE_SAVE_V1] " + JSON.stringify(payload);
      // Gating: las escrituras previas a sync_complete se encolan y se emiten al confirmar el snapshot.
      if (globalThis.__sqlite_is_ready_v3__(addonKey)) console.warn(line);
      else {
        let queue = globalThis.__sqlite_pending_v3__.get(addonKey);
        if (!queue) { queue = []; globalThis.__sqlite_pending_v3__.set(addonKey, queue); }
        queue.push(line);
        let marks = globalThis.__sqlite_unflushed_v3__.get(addonKey);
        if (!marks) { marks = new Set(); globalThis.__sqlite_unflushed_v3__.set(addonKey, marks); }
        marks.add(compositeKey);
      }
    } catch (e) {}
  };
}
if (!globalThis.__sqlite_rehydrate_v2__) {
  globalThis.__sqlite_rehydrate_v2__ = function(addon, owner, key, value, deleted) {
    if (!addon || owner === undefined || owner === null || key === undefined) return;
    const addonKey = String(addon);
    const ownerKey = globalThis.__sqlite_owner_key_v2__(owner);
    // Versionado: una escritura local posterior a la solicitud de sync (o aún no drenada al demonio) gana sobre el snapshot.
    const status = globalThis.__sqlite_sync_status_v3__.get(addonKey);
    const compositeKey = addonKey + "\u0000" + ownerKey + "\u0000" + String(key);
    const writeTs = globalThis.__sqlite_write_ts_v3__.get(compositeKey);
    const unflushed = globalThis.__sqlite_unflushed_v3__.get(addonKey);
    if (unflushed && unflushed.has(compositeKey)) return;
    if (status && status.requestedAt !== undefined && writeTs !== undefined && writeTs >= status.requestedAt) return;
    let addonStore = globalThis.__sqlite_store_v2__.get(addonKey);
    if (!addonStore) { addonStore = new Map(); globalThis.__sqlite_store_v2__.set(addonKey, addonStore); }
    let ownerStore = addonStore.get(ownerKey);
    if (!ownerStore) { ownerStore = {}; addonStore.set(ownerKey, ownerStore); }
    if (deleted === true) delete ownerStore[key];
    else ownerStore[key] = value;
  };
}
if (!globalThis.__sqlite_sync_complete_v2__) globalThis.__sqlite_sync_complete_v2__ = new Map();
if (!globalThis.__sqlite_sync_status_v3__) globalThis.__sqlite_sync_status_v3__ = new Map();
if (!globalThis.__sqlite_is_ready_v3__) {
  globalThis.__sqlite_is_ready_v3__ = function(addon) {
    const status = globalThis.__sqlite_sync_status_v3__.get(String(addon));
    return Boolean(status && (status.complete || status.degraded));
  };
}
if (!globalThis.__sqlite_flush_pending_v3__) {
  globalThis.__sqlite_flush_pending_v3__ = function(addon) {
    const addonKey = String(addon);
    const queue = globalThis.__sqlite_pending_v3__.get(addonKey);
    if (!queue || queue.length === 0) return;
    globalThis.__sqlite_pending_v3__.delete(addonKey);
    globalThis.__sqlite_unflushed_v3__.delete(addonKey);
    for (const line of queue) { try { console.warn(line); } catch (e) {} }
  };
}
if (!globalThis.__sqlite_request_sync_v3__) {
  globalThis.__sqlite_request_sync_v3__ = function(addon, attempt) {
    const addonKey = String(addon || "");
    if (!addonKey) return;
    const previous = globalThis.__sqlite_sync_status_v3__.get(addonKey) || {};
    // Conservar la ventana original en reintentos para que el guard de versión no se relaje.
    const keepWindow = previous.requestedAt && !previous.complete && !previous.degraded;
    globalThis.__sqlite_sync_status_v3__.set(addonKey, {
      ...previous,
      requestedAt: keepWindow ? previous.requestedAt : Date.now(),
      attempt: Number(attempt || 0),
      complete: false,
      degraded: false,
      protocol: 0,
    });
    try { console.warn("[SQLITE_REQUEST_SYNC] " + JSON.stringify({ addon: addonKey, protocol: 3, attempt: Number(attempt || 0) })); } catch (e) {}
  };
}
try {
  const signal = system.afterEvents && system.afterEvents.scriptEventReceive;
  if (!globalThis.__sqlite_chunk_store_v2__) globalThis.__sqlite_chunk_store_v2__ = new Map();
  if (!globalThis.__sqlite_listener_callback_v3__) {
    const callback = function(event) {
    if (!event || (event.id !== "sqlite:load" && event.id !== "sqlite:sync" && event.id !== "sqlite:load_chunk" && event.id !== "sqlite:sync_complete")) return;
    // Solo el demonio (consola del servidor) puede rehidratar; un jugador jamás debe inyectar estado.
    if (event.sourceEntity && event.sourceEntity.typeId === "minecraft:player") return;
    try {
      const payload = JSON.parse(event.message || "{}");
      if (event.id === "sqlite:sync_complete") {
        if (payload.addon) {
          const addonKey = String(payload.addon);
          globalThis.__sqlite_sync_complete_v2__.set(addonKey, Date.now());
          const previous = globalThis.__sqlite_sync_status_v3__.get(addonKey) || {};
          globalThis.__sqlite_sync_status_v3__.set(addonKey, {
            ...previous,
            complete: true,
            completedAt: Date.now(),
            protocol: Number(payload.protocol || 0),
            entryCount: Number(payload.entryCount || 0),
          });
          globalThis.__sqlite_flush_pending_v3__(addonKey);
        }
        return;
      }
      if (event.id === "sqlite:load_chunk") {
        const count = Number(payload.chunkCount);
        const index = Number(payload.chunkIndex);
        if (!payload.addon || payload.key === undefined || !payload.chunkId || !Number.isInteger(count) || count < 1 || count > 4096 || !Number.isInteger(index) || index < 0 || index >= count) return;
        const chunkKey = String(payload.chunkId);
        let state = globalThis.__sqlite_chunk_store_v2__.get(chunkKey);
        if (!state || state.count !== count) {
          state = { count: count, chunks: new Array(count) };
          globalThis.__sqlite_chunk_store_v2__.set(chunkKey, state);
        }
        state.chunks[index] = String(payload.valueChunk || "");
        for (let partIndex = 0; partIndex < state.count; partIndex++) {
          if (typeof state.chunks[partIndex] !== "string") return;
        }
        const value = JSON.parse(state.chunks.join(""));
        globalThis.__sqlite_rehydrate_v2__(payload.addon, payload.owner || "world", payload.key, value, false);
        globalThis.__sqlite_chunk_store_v2__.delete(chunkKey);
        return;
      }
      if (payload.addon && payload.key !== undefined) {
        globalThis.__sqlite_rehydrate_v2__(payload.addon, payload.owner || "world", payload.key, payload.value, payload.deleted === true);
      }
    } catch (e) {}
    };
    globalThis.__sqlite_listener_callback_v3__ = callback;
    if (signal && typeof signal.subscribe === "function") signal.subscribe(callback);
  }
} catch (e) {}
globalThis.__sqlite_sync_complete_v2__.delete("christmas_event_addon");
globalThis.__sqlite_request_sync_v3__("christmas_event_addon", 0);
system.runTimeout(() => {
  // Los relays V2 no entregaban una confirmación ordenada durante /reload.
  // Se solicita una sola reconciliación; con el relay V3 no hay segunda carga.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("christmas_event_addon");
    if (!state || Number(state.protocol || 0) < 3) globalThis.__sqlite_request_sync_v3__("christmas_event_addon", 1);
  } catch (e) {}
}, 120);
system.runTimeout(() => {
  // Sin demonio (mundo importado sin bridge) se opera en modo degradado tras ~10s: RAM es la fuente de verdad.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("christmas_event_addon");
    if (state && !state.complete) {
      state.degraded = true;
      globalThis.__sqlite_sync_complete_v2__.set("christmas_event_addon", Date.now());
      globalThis.__sqlite_flush_pending_v3__("christmas_event_addon");
    }
  } catch (e) {}
}, 200);
// === FIN PERSISTENCIA SQLITE PUENTE V3 ===

const ADDON_ID = "christmas_event_addon";
const COMMAND_NAMESPACE = "s";
const PREFIX = "§c§l[§fNavidad§c§l]§r";

// Economía estacional aislada (nunca toca money ni emission_earned)
const CANDY_CANES_OBJECTIVE = "candy_canes";
const CANDY_CANES_DISPLAY = "§cBastones";
const MAX_CANDY_CANES_BALANCE = 1000000;

// Claves SQLite
const ADVENT_KEY = "christmas_advent_v1";
const SNOW_PREF_KEY = "christmas_snow_pref_v1";
const COMBAT_DAILY_KEY = "christmas_combat_daily_v1";
const AIRDROP_CONFIG_KEY = "christmas_airdrop_config_v1";

// Constantes de combate anti-AFK
const COMBAT_DROP_CHANCE = 0.18;
const COMBAT_DROP_MIN = 2;
const COMBAT_DROP_MAX = 5;
const COMBAT_DAILY_CAP = 150;
const COMBAT_COOLDOWN_MS = 3000;

// Constantes de Airdrops de Santa
const AIRDROP_INTERVAL_MS = 50 * 60 * 1000; // 50 minutos
const AIRDROP_TTL_MS = 15 * 60 * 1000; // 15 minutos
const AIRDROP_MIN_RADIUS = 60;
const AIRDROP_MAX_RADIUS = 180;
const AIRDROP_MAX_ATTEMPTS = 8;
const AIRDROP_VARIANTS = [
  { event: "fcx:set_red", label: "Rojo Clásico" },
  { event: "fcx:set_green", label: "Verde Pino" },
  { event: "fcx:set_ice", label: "Azul Hielo" },
];

// Constantes de nieve ambiental ligera
const SNOW_INTERVAL_TICKS = 20;
const SNOW_SPAWN_RADIUS_SQ = 96 * 96;
const SNOW_AIRDROP_RADIUS_SQ = 80 * 80;

// Ítems, bloques y entidades custom del evento
const ITEM_CANDY_CANE = "fcx:candy_cane";
const ITEM_COOKIE = "fcx:christmas_cookie";
const ITEM_SANTA_HAT = "fcx:santa_hat";
const ITEM_GIFT = "fcx:christmas_gift_item";
const BLOCK_CHRISTMAS_TREE = "fcx:christmas_tree";
const BLOCK_CHRISTMAS_LIGHTS = "fcx:christmas_lights";
const BLOCK_CHRISTMAS_WREATH = "fcx:christmas_wreath";
const BLOCK_CHRISTMAS_STOCKING = "fcx:christmas_stocking";
const BLOCK_GIFT_DECOR = "fcx:gift_decor_block";
const ENTITY_GIFT = "fcx:christmas_gift";
const ENTITY_SANTA_NPC = "fcx:santa_npc";

// Precios de la Tienda de Bastones
const SHOP_PRICE_SANTA_HAT = 120;
const SHOP_PRICE_GIFT_ITEM = 60;
const SHOP_PRICE_NAVIDAD_KEY = 90;
const SHOP_PRICE_COOKIES_PACK = 20;
const SHOP_PRICE_CANDY_PACK = 25;
const EXCHANGE_CANDY_TO_SCORE = 5; // Asimétrico frente a compra (25 / 4 = 6.25)

// Precios de Decoración 3D (Fase 6A)
const SHOP_PRICE_DECOR_TREE = 45;
const SHOP_PRICE_DECOR_LIGHTS = 20;
const SHOP_PRICE_DECOR_WREATH = 25;
const SHOP_PRICE_DECOR_STOCKING = 20;
const SHOP_PRICE_DECOR_GIFT = 25;

const HOSTILE_MOB_TYPES = new Set([
  "minecraft:blaze", "minecraft:bogged", "minecraft:breeze", "minecraft:cave_spider",
  "minecraft:creaking", "minecraft:creeper", "minecraft:drowned", "minecraft:elder_guardian",
  "minecraft:enderman", "minecraft:endermite", "minecraft:evoker", "minecraft:ghast",
  "minecraft:guardian", "minecraft:hoglin", "minecraft:husk", "minecraft:magma_cube",
  "minecraft:phantom", "minecraft:piglin", "minecraft:piglin_brute", "minecraft:pillager",
  "minecraft:ravager", "minecraft:shulker", "minecraft:silverfish", "minecraft:skeleton",
  "minecraft:slime", "minecraft:spider", "minecraft:stray", "minecraft:vex",
  "minecraft:vindicator", "minecraft:warden", "minecraft:witch", "minecraft:wither",
  "minecraft:wither_skeleton", "minecraft:zoglin", "minecraft:zombie", "minecraft:zombie_villager",
]);

const UNSAFE_SURFACE_BLOCKS = new Set([
  "minecraft:water", "minecraft:flowing_water", "minecraft:lava", "minecraft:flowing_lava",
  "minecraft:powder_snow", "minecraft:cactus", "minecraft:magma", "minecraft:campfire",
  "minecraft:soul_campfire", "minecraft:fire", "minecraft:soul_fire", "minecraft:sweet_berry_bush",
]);

// Estados en memoria (locks, debounces y airdrops activos)
const combatDropCooldowns = new Map();
const santaNpcDebounceTicks = new Map();
const menuOpenDebounceTicks = new Map();
const adventClaimLocks = new Set();
const giftItemOpenLocks = new Set();
const claimingAirdropIds = new Set();
const activeAirdrops = new Map(); // entityId -> { id, x, y, z, dimensionId, spawnedAt, expiresAt, variantLabel }
let nextScheduledAirdropAt = Date.now() + AIRDROP_INTERVAL_MS;

console.warn("[FCX Navidad] christmas_event_addon Fase 5C inicializando...");

// =========================================================================
// UTILIDADES GENERALES, PERMISOS, FECHA Y FORMULARIOS SEGUROS
// =========================================================================

function commandOk(message) {
  return { status: CustomCommandStatus.Success, message };
}

function commandError(message) {
  return { status: CustomCommandStatus.Failure, message };
}

function isValidPlayer(player) {
  return Boolean(player && player.typeId === "minecraft:player" && player.isValid);
}

function isChristmasAdmin(player) {
  if (!isValidPlayer(player)) return false;
  try {
    if (player.playerPermissionLevel === PlayerPermissionLevel.Operator) return true;
  } catch (e) {}
  try {
    if (typeof player.hasTag === "function" && (player.hasTag("op") || player.hasTag("admin"))) {
      return true;
    }
    if (player.isOp === true) return true;
  } catch (e) {}
  return false;
}

// Fecha calendario UTC-6 (hora México) en formato YYYY-MM-DD
function getTodayDateKey() {
  const mexicoMs = Date.now() - 6 * 60 * 60 * 1000;
  const d = new Date(mexicoMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function playSoundSafe(player, soundId, options = {}) {
  if (!isValidPlayer(player)) return;
  try {
    player.playSound(soundId, options);
  } catch (e) {}
}

function spawnParticleSafe(dimension, particleId, location) {
  try {
    dimension.spawnParticle(particleId, location);
  } catch (e) {}
}

function safeOpenForm(form, player, onSelect, onCancel = undefined, retryCount = 0) {
  if (!isValidPlayer(player)) return;
  form.show(player).then((response) => {
    if (!isValidPlayer(player)) return;
    if (response.canceled) {
      const isBusy =
        response.cancelationReason === FormCancelationReason.UserBusy ||
        response.cancelationReason === "UserBusy";
      if (isBusy && retryCount < 5) {
        system.runTimeout(() => {
          safeOpenForm(form, player, onSelect, onCancel, retryCount + 1);
        }, 10);
        return;
      }
      if (typeof onCancel === "function") {
        system.run(() => {
          if (isValidPlayer(player)) onCancel(response);
        });
      }
      return;
    }
    system.run(() => {
      if (isValidPlayer(player) && typeof onSelect === "function") {
        onSelect(response);
      }
    });
  }).catch((err) => {
    console.warn(`[FCX Navidad] Error en safeOpenForm: ${err}`);
  });
}

// =========================================================================
// INVENTARIO Y ENTREGA SEGURA DE ÍTEMS / LLAVES
// =========================================================================

function getEmptyInventorySlots(player) {
  try {
    const inv = player.getComponent("minecraft:inventory")?.container;
    if (!inv) return 0;
    return Number(inv.emptySlotsCount ?? 0);
  } catch (e) {
    return 0;
  }
}

function giveItemSafe(player, typeId, amount = 1) {
  if (!isValidPlayer(player) || amount <= 0) return { ok: false, dropped: false };
  const inv = player.getComponent("minecraft:inventory")?.container;
  let remaining = Math.floor(amount);
  let dropped = false;
  try {
    while (remaining > 0) {
      const sample = new ItemStack(typeId, 1);
      const maxStack = Math.max(1, Number(sample.maxAmount || 64));
      const chunk = Math.min(remaining, maxStack);
      const stack = new ItemStack(typeId, chunk);
      remaining -= chunk;
      if (inv) {
        const leftover = inv.addItem(stack);
        if (leftover) {
          player.dimension.spawnItem(leftover, player.location);
          dropped = true;
        }
      } else {
        player.dimension.spawnItem(stack, player.location);
        dropped = true;
      }
    }
    return { ok: true, dropped };
  } catch (e) {
    console.warn(`[FCX Navidad] Error entregando ítem ${typeId} x${amount}: ${e}`);
    return { ok: false, dropped };
  }
}

function sendNavidadCrateKey(player) {
  if (!isValidPlayer(player)) return false;
  try {
    const targetToken = String(player.id || player.name);
    system.sendScriptEvent("crates:give_navidad_key", targetToken);
    return true;
  } catch (e) {
    console.warn(`[FCX Navidad] Error disparando crates:give_navidad_key: ${e}`);
    return false;
  }
}

// =========================================================================
// 1. ECONOMÍA ESTACIONAL AISLADA (candy_canes)
// =========================================================================

function getCandyCanesObjective() {
  let obj = world.scoreboard.getObjective(CANDY_CANES_OBJECTIVE);
  if (!obj) {
    try {
      obj = world.scoreboard.addObjective(CANDY_CANES_OBJECTIVE, CANDY_CANES_DISPLAY);
    } catch (e) {
      obj = world.scoreboard.getObjective(CANDY_CANES_OBJECTIVE);
    }
  }
  return obj;
}

function getCandyCanes(player) {
  if (!isValidPlayer(player)) return 0;
  const obj = getCandyCanesObjective();
  if (!obj) return 0;
  try {
    const val = obj.getScore(player);
    if (val !== undefined) return Math.max(0, Math.floor(Number(val) || 0));
  } catch (e) {}
  try {
    const val = obj.getScore(player.name);
    return Math.max(0, Math.floor(Number(val) || 0));
  } catch (e) {
    return 0;
  }
}

function setCandyCanes(player, value) {
  if (!isValidPlayer(player)) return false;
  const obj = getCandyCanesObjective();
  if (!obj) return false;
  const clamped = Math.max(0, Math.min(MAX_CANDY_CANES_BALANCE, Math.floor(Number(value) || 0)));
  try {
    obj.setScore(player, clamped);
    return true;
  } catch (e) {
    try {
      obj.setScore(player.name, clamped);
      return true;
    } catch (e2) {
      return false;
    }
  }
}

function addCandyCanes(player, delta) {
  const amount = Math.floor(Number(delta) || 0);
  if (amount <= 0 || !isValidPlayer(player)) return false;
  const current = getCandyCanes(player);
  const next = Math.min(MAX_CANDY_CANES_BALANCE, current + amount);
  return setCandyCanes(player, next);
}

function spendCandyCanes(player, cost) {
  const amount = Math.floor(Number(cost) || 0);
  if (amount <= 0 || !isValidPlayer(player)) return false;
  const current = getCandyCanes(player);
  if (current < amount) return false;
  return setCandyCanes(player, current - amount);
}

// Combate navideño contra mobs hostiles (18%, 2-5 bastones, tope diario 150 + cooldown 3s)
function getCombatDailyState(player) {
  const today = getTodayDateKey();
  const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, player, COMBAT_DAILY_KEY);
  const parsed = globalThis.__sqlite_read_json_v3__(raw, null);
  if (!parsed || parsed.date !== today) {
    return { date: today, earned: 0 };
  }
  return { date: today, earned: Math.max(0, Math.floor(Number(parsed.earned) || 0)) };
}

function saveCombatDailyState(player, state) {
  globalThis.__sqlite_set_prop_v2__(ADDON_ID, player, COMBAT_DAILY_KEY, JSON.stringify(state));
}

world.afterEvents.entityDie.subscribe((event) => {
  try {
    const dead = event?.deadEntity;
    const killer = event?.damageSource?.damagingEntity;
    if (!dead || !HOSTILE_MOB_TYPES.has(dead.typeId)) return;
    if (!isValidPlayer(killer)) return;

    const now = Date.now();
    const killerKey = String(killer.id || killer.name).toLowerCase();
    const lastTs = combatDropCooldowns.get(killerKey) || 0;
    if (now - lastTs < COMBAT_COOLDOWN_MS) return;

    if (Math.random() >= COMBAT_DROP_CHANCE) return;

    const daily = getCombatDailyState(killer);
    if (daily.earned >= COMBAT_DAILY_CAP) return;

    const roll = randomInt(COMBAT_DROP_MIN, COMBAT_DROP_MAX);
    const granted = Math.min(roll, COMBAT_DAILY_CAP - daily.earned);
    if (granted <= 0) return;

    combatDropCooldowns.set(killerKey, now);
    if (!addCandyCanes(killer, granted)) return;

    daily.earned += granted;
    saveCombatDailyState(killer, daily);

    playSoundSafe(killer, "random.orb", { volume: 0.5, pitch: 1.4 });
    try {
      killer.onScreenDisplay.setActionBar(
        `§c+${granted} Bastones Navideños §7(${daily.earned}/${COMBAT_DAILY_CAP} hoy)`
      );
    } catch (e) {}
  } catch (e) {
    console.warn(`[FCX Navidad] Error en combate navideño: ${e}`);
  }
});

// =========================================================================
// 3. CALENDARIO DE ADVIENTO / REGALO DIARIO (24 HITOS PROGRESIVOS)
// =========================================================================

function getAdventState(player) {
  const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, player, ADVENT_KEY);
  const parsed = globalThis.__sqlite_read_json_v3__(raw, null);
  if (!parsed || typeof parsed !== "object") {
    return { lastClaimDate: "", totalClaims: 0 };
  }
  return {
    lastClaimDate: String(parsed.lastClaimDate || ""),
    totalClaims: Math.max(0, Math.min(24, Math.floor(Number(parsed.totalClaims) || 0))),
  };
}

function saveAdventState(player, state) {
  globalThis.__sqlite_set_prop_v2__(ADDON_ID, player, ADVENT_KEY, JSON.stringify(state));
}

function getAdventRewardSpec(dayNumber) {
  if (dayNumber === 24) {
    return {
      title: "Gran Premio de Nochebuena (Día 24)",
      candyCanes: 100,
      items: [
        { typeId: ITEM_GIFT, amount: 2, label: "2x Caja de Regalo" },
        { typeId: ITEM_SANTA_HAT, amount: 1, label: "1x Gorro de Santa 3D" },
        { typeId: BLOCK_CHRISTMAS_TREE, amount: 1, label: "1x Árbol de Navidad 3D" },
      ],
      navidadKey: true,
    };
  }

  const candyCanes = 15 + (dayNumber % 5) * 5; // 15..35
  const cookies = 2 + (dayNumber % 3); // 2..4
  const physicalCanes = 2 + (dayNumber % 2); // 2..3
  const items = [
    { typeId: ITEM_COOKIE, amount: cookies, label: `${cookies}x Galleta Navideña` },
    { typeId: ITEM_CANDY_CANE, amount: physicalCanes, label: `${physicalCanes}x Bastón de Caramelo` },
  ];
  let navidadKey = false;
  let title = `Regalo Diario - Día ${dayNumber}`;

  if (dayNumber === 5 || dayNumber === 15) {
    items.push({ typeId: ITEM_GIFT, amount: 1, label: "1x Caja de Regalo" });
    title = `Hito Especial - Día ${dayNumber}`;
  } else if (dayNumber === 8) {
    items.push({ typeId: BLOCK_CHRISTMAS_LIGHTS, amount: 2, label: "2x Luces Navideñas 3D" });
    title = "Hito Decoración - Día 8";
  } else if (dayNumber === 10 || dayNumber === 20) {
    navidadKey = true;
    title = `Hito de Llave Navideña - Día ${dayNumber}`;
  } else if (dayNumber === 12) {
    items.push({ typeId: ITEM_SANTA_HAT, amount: 1, label: "1x Gorro de Santa 3D" });
    title = "Hito de Gorro de Santa - Día 12";
  } else if (dayNumber === 18) {
    items.push({ typeId: BLOCK_CHRISTMAS_TREE, amount: 1, label: "1x Árbol de Navidad 3D" });
    title = "Hito Decoración - Día 18";
  }

  return { title, candyCanes, items, navidadKey };
}

function openAdventMenu(player) {
  if (!isValidPlayer(player)) return;
  const state = getAdventState(player);
  const today = getTodayDateKey();
  const completedAll = state.totalClaims >= 24;
  const alreadyClaimedToday = state.lastClaimDate === today;
  const nextDay = Math.min(24, state.totalClaims + 1);
  const preview = getAdventRewardSpec(nextDay);

  const lines = [
    `§7Fecha actual (UTC-6): §f${today}`,
    `§7Progreso del Calendario: §e${state.totalClaims} / 24 §7días reclamados`,
    "",
  ];

  if (completedAll) {
    lines.push("§a§l¡Has completado los 24 días del Calendario de Adviento!");
    lines.push("§7Gracias por celebrar la Navidad en el servidor.");
  } else if (alreadyClaimedToday) {
    lines.push("§eYa reclamaste tu regalo de hoy.");
    lines.push(`§7Vuelve mañana para reclamar el §fDía ${nextDay}§7.`);
  } else {
    lines.push(`§a§l¡Regalo disponible! §f${preview.title}`);
    lines.push(`§7Incluye: §c+${preview.candyCanes} Bastones`);
    for (const it of preview.items) {
      lines.push(`§7 - §f${it.label}`);
    }
    if (preview.navidadKey) {
      lines.push("§7 - §c§l1x Llave de Crate Navideño");
    }
  }

  lines.push("");
  lines.push("§8Hitos: Día 5 y 15 (Regalo) | Día 10 y 20 (Llave) | Día 12 (Gorro) | Día 24 (Gran Premio)");

  const form = new ActionFormData()
    .title("§c§lCalendario de Adviento")
    .body(lines.join("\n"));

  const canClaim = !completedAll && !alreadyClaimedToday;
  if (canClaim) {
    form.button(`§a§lReclamar Día ${nextDay}\n§7Haz clic para recibir tu premio`);
  }
  form.button("§7Volver al Hub Navideño");

  safeOpenForm(form, player, (res) => {
    if (canClaim && res.selection === 0) {
      claimAdventDay(player);
    } else {
      openChristmasHub(player);
    }
  });
}

function claimAdventDay(player) {
  if (!isValidPlayer(player)) return;
  const lockKey = String(player.id || player.name).toLowerCase();
  if (adventClaimLocks.has(lockKey)) return;
  adventClaimLocks.add(lockKey);

  try {
    const state = getAdventState(player);
    const today = getTodayDateKey();
    if (state.totalClaims >= 24) {
      player.sendMessage(`${PREFIX} §eYa completaste los 24 días del Calendario de Adviento.`);
      return;
    }
    if (state.lastClaimDate === today) {
      player.sendMessage(`${PREFIX} §eYa reclamaste tu regalo de hoy (${today}).`);
      return;
    }

    const nextDay = state.totalClaims + 1;
    const reward = getAdventRewardSpec(nextDay);
    const neededSlots = reward.items.length + (reward.navidadKey ? 1 : 0);
    const emptySlots = getEmptyInventorySlots(player);

    // Guardar reclamo inmediatamente antes de entregar para atomicidad anti-doble-cobro
    const nextState = { lastClaimDate: today, totalClaims: nextDay };
    saveAdventState(player, nextState);

    addCandyCanes(player, reward.candyCanes);

    let anyDropped = false;
    for (const itemSpec of reward.items) {
      const res = giveItemSafe(player, itemSpec.typeId, itemSpec.amount);
      if (res.dropped) anyDropped = true;
    }

    if (reward.navidadKey) {
      sendNavidadCrateKey(player);
    }

    playSoundSafe(player, "random.levelup", { volume: 1.0, pitch: 1.15 });
    spawnParticleSafe(player.dimension, "minecraft:villager_happy", {
      x: player.location.x,
      y: player.location.y + 1.4,
      z: player.location.z,
    });

    player.sendMessage(`${PREFIX} §a¡Reclamaste §f${reward.title}§a! (§c+${reward.candyCanes} Bastones§a)`);
    if (anyDropped || emptySlots < neededSlots) {
      player.sendMessage(`${PREFIX} §eAviso: tu inventario tenía poco espacio; algunos ítems pudieron caer al suelo.`);
    }
  } finally {
    adventClaimLocks.delete(lockKey);
  }
}

// =========================================================================
// 4. TIENDA DE BASTONES (candy_canes)
// =========================================================================

function countAndConsumeItem(player, typeId, maxToConsume = Infinity) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return 0;
  let totalConsumed = 0;
  for (let slot = 0; slot < inv.size && totalConsumed < maxToConsume; slot++) {
    const stack = inv.getItem(slot);
    if (!stack || stack.typeId !== typeId) continue;
    const take = Math.min(stack.amount, maxToConsume - totalConsumed);
    if (take >= stack.amount) {
      inv.setItem(slot, undefined);
    } else {
      stack.amount -= take;
      inv.setItem(slot, stack);
    }
    totalConsumed += take;
  }
  return totalConsumed;
}

function countInventoryItem(player, typeId) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return 0;
  let total = 0;
  for (let slot = 0; slot < inv.size; slot++) {
    const stack = inv.getItem(slot);
    if (stack && stack.typeId === typeId) total += stack.amount;
  }
  return total;
}

function openCandyShop(player) {
  if (!isValidPlayer(player)) return;
  const balance = getCandyCanes(player);
  const physicalCanes = countInventoryItem(player, ITEM_CANDY_CANE);

  const form = new ActionFormData()
    .title("§c§lTienda de Bastones")
    .body(
      `§7Tu saldo actual: §c§l${balance} Bastones\n` +
      `§7Bastones físicos en inventario: §f${physicalCanes}\n\n` +
      `§8Los bastones se obtienen en Adviento, Airdrops y combate contra hostiles.`
    )
    .button(`§cGorro de Santa 3D\n§7Costo: §e${SHOP_PRICE_SANTA_HAT} Bastones`)
    .button(`§6Caja de Regalo Sorpresa\n§7Costo: §e${SHOP_PRICE_GIFT_ITEM} Bastones`)
    .button(`§bLlave Cofre Navideño\n§7Costo: §e${SHOP_PRICE_NAVIDAD_KEY} Bastones`)
    .button(`§2§lDecoración 3D Colocable\n§7Árbol, Luces, Corona, Bota y Regalo`)
    .button(`§ePack 4x Galletas Navideñas\n§7Costo: §e${SHOP_PRICE_COOKIES_PACK} Bastones`)
    .button(`§fPack 4x Bastones Físicos\n§7Costo: §e${SHOP_PRICE_CANDY_PACK} Bastones`)
    .button(`§aCanjear Bastones Físicos -> Saldo\n§7${EXCHANGE_CANDY_TO_SCORE} Bastones c/u (tienes ${physicalCanes})`)
    .button("§7Volver al Hub Navideño");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx === 0) {
      buyShopItem(player, "Gorro de Santa 3D", SHOP_PRICE_SANTA_HAT, () => giveItemSafe(player, ITEM_SANTA_HAT, 1), 1);
    } else if (idx === 1) {
      buyShopItem(player, "Caja de Regalo Sorpresa", SHOP_PRICE_GIFT_ITEM, () => giveItemSafe(player, ITEM_GIFT, 1), 1);
    } else if (idx === 2) {
      buyShopItem(player, "Llave Cofre Navideño", SHOP_PRICE_NAVIDAD_KEY, () => ({ ok: sendNavidadCrateKey(player), dropped: false }), 1);
    } else if (idx === 3) {
      openDecorShop(player);
    } else if (idx === 4) {
      buyShopItem(player, "4x Galletas Navideñas", SHOP_PRICE_COOKIES_PACK, () => giveItemSafe(player, ITEM_COOKIE, 4), 1);
    } else if (idx === 5) {
      buyShopItem(player, "4x Bastones Físicos", SHOP_PRICE_CANDY_PACK, () => giveItemSafe(player, ITEM_CANDY_CANE, 4), 1);
    } else if (idx === 6) {
      exchangePhysicalCandyCanes(player);
    } else {
      openChristmasHub(player);
    }
  });
}

function openDecorShop(player) {
  if (!isValidPlayer(player)) return;
  const balance = getCandyCanes(player);

  const form = new ActionFormData()
    .title("§2§lTienda: Decoración 3D")
    .body(
      `§7Tu saldo actual: §c§l${balance} Bastones\n` +
      `§7Bloques 3D colocables e iluminados para decorar tu base:`
    )
    .button(`§2Árbol de Navidad 3D\n§7Costo: §e${SHOP_PRICE_DECOR_TREE} Bastones §8(Luz 10)`)
    .button(`§e2x Guirnalda de Luces 3D\n§7Costo: §e${SHOP_PRICE_DECOR_LIGHTS} Bastones §8(Luz 13)`)
    .button(`§aCorona Navideña 3D\n§7Costo: §e${SHOP_PRICE_DECOR_WREATH} Bastones §8(Pared/Puerta)`)
    .button(`§cBota Navideña 3D\n§7Costo: §e${SHOP_PRICE_DECOR_STOCKING} Bastones §8(Chimenea)`)
    .button(`§62x Caja de Regalo Decorativa\n§7Costo: §e${SHOP_PRICE_DECOR_GIFT} Bastones §8(Bloque 3D)`)
    .button("§7Volver a Tienda de Bastones");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx === 0) {
      buyShopItem(player, "Árbol de Navidad 3D", SHOP_PRICE_DECOR_TREE, () => giveItemSafe(player, BLOCK_CHRISTMAS_TREE, 1), 1);
    } else if (idx === 1) {
      buyShopItem(player, "2x Guirnalda de Luces 3D", SHOP_PRICE_DECOR_LIGHTS, () => giveItemSafe(player, BLOCK_CHRISTMAS_LIGHTS, 2), 1);
    } else if (idx === 2) {
      buyShopItem(player, "Corona Navideña 3D", SHOP_PRICE_DECOR_WREATH, () => giveItemSafe(player, BLOCK_CHRISTMAS_WREATH, 1), 1);
    } else if (idx === 3) {
      buyShopItem(player, "Bota Navideña 3D", SHOP_PRICE_DECOR_STOCKING, () => giveItemSafe(player, BLOCK_CHRISTMAS_STOCKING, 1), 1);
    } else if (idx === 4) {
      buyShopItem(player, "2x Caja de Regalo Decorativa", SHOP_PRICE_DECOR_GIFT, () => giveItemSafe(player, BLOCK_GIFT_DECOR, 2), 1);
    } else {
      openCandyShop(player);
    }
  }, () => openCandyShop(player));
}

function buyShopItem(player, label, cost, deliverFn, minSlots = 1) {
  if (!isValidPlayer(player)) return;
  const current = getCandyCanes(player);
  if (current < cost) {
    player.sendMessage(`${PREFIX} §cNecesitas §e${cost} Bastones §cpara comprar §f${label} §7(tienes ${current}).`);
    playSoundSafe(player, "note.bass", { volume: 0.8, pitch: 0.6 });
    return;
  }
  if (getEmptyInventorySlots(player) < minSlots) {
    player.sendMessage(`${PREFIX} §cNecesitas al menos §e${minSlots} espacio libre §cen tu inventario.`);
    playSoundSafe(player, "note.bass", { volume: 0.8, pitch: 0.6 });
    return;
  }
  if (!spendCandyCanes(player, cost)) {
    player.sendMessage(`${PREFIX} §cNo se pudo procesar el pago de Bastones.`);
    return;
  }
  const delivery = deliverFn();
  if (!delivery || !delivery.ok) {
    addCandyCanes(player, cost); // rollback seguro
    player.sendMessage(`${PREFIX} §cError entregando §f${label}§c. Se devolvieron tus Bastones.`);
    return;
  }
  playSoundSafe(player, "random.orb", { volume: 0.9, pitch: 1.25 });
  player.sendMessage(`${PREFIX} §aCompraste §f${label} §apor §e${cost} Bastones§a.`);
  if (delivery.dropped) {
    player.sendMessage(`${PREFIX} §eEl ítem cayó al suelo porque tu inventario se llenó.`);
  }
}

function exchangePhysicalCandyCanes(player) {
  if (!isValidPlayer(player)) return;
  const available = countInventoryItem(player, ITEM_CANDY_CANE);
  if (available <= 0) {
    player.sendMessage(`${PREFIX} §cNo tienes bastones físicos (§f${ITEM_CANDY_CANE}§c) en tu inventario.`);
    return;
  }
  const consumed = countAndConsumeItem(player, ITEM_CANDY_CANE, available);
  if (consumed <= 0) return;
  const earned = consumed * EXCHANGE_CANDY_TO_SCORE;
  addCandyCanes(player, earned);
  playSoundSafe(player, "random.orb", { volume: 0.9, pitch: 1.35 });
  player.sendMessage(`${PREFIX} §aCanjeaste §f${consumed}x Bastón físico §apor §c+${earned} Bastones§a de saldo.`);
}

// =========================================================================
// 5. CONSUMIBLES E ÍTEMS INTERACTIVOS
// =========================================================================

world.afterEvents.itemCompleteUse.subscribe((event) => {
  try {
    const player = event?.source;
    const item = event?.itemStack;
    if (!isValidPlayer(player) || !item) return;

    if (item.typeId === ITEM_CANDY_CANE) {
      player.addEffect("speed", 300, { amplifier: 1, showParticles: true });
      player.addEffect("jump_boost", 300, { amplifier: 0, showParticles: true });
      playSoundSafe(player, "random.orb", { volume: 0.85, pitch: 1.45 });
      return;
    }

    if (item.typeId === ITEM_COOKIE) {
      player.addEffect("regeneration", 200, { amplifier: 0, showParticles: true });
      player.addEffect("speed", 400, { amplifier: 0, showParticles: true });
      playSoundSafe(player, "random.burp", { volume: 0.65, pitch: 1.2 });
      const loc = player.location;
      for (let i = 0; i < 4; i++) {
        spawnParticleSafe(player.dimension, "minecraft:heart_particle", {
          x: loc.x + (Math.random() - 0.5) * 1.2,
          y: loc.y + 1.2 + Math.random() * 0.6,
          z: loc.z + (Math.random() - 0.5) * 1.2,
        });
      }
    }
  } catch (e) {
    console.warn(`[FCX Navidad] Error en itemCompleteUse: ${e}`);
  }
});

const GIFT_ITEM_LOOT_TABLE = [
  { weight: 18, label: "§c30 Bastones Navideños", grant: (p) => { addCandyCanes(p, 30); return { ok: true }; } },
  { weight: 14, label: "§e4x Galletas Navideñas", grant: (p) => giveItemSafe(p, ITEM_COOKIE, 4) },
  { weight: 12, label: "§f4x Bastones de Caramelo", grant: (p) => giveItemSafe(p, ITEM_CANDY_CANE, 4) },
  { weight: 11, label: "§b3x Diamantes", grant: (p) => giveItemSafe(p, "minecraft:diamond", 3) },
  { weight: 9, label: "§a6x Esmeraldas", grant: (p) => giveItemSafe(p, "minecraft:emerald", 6) },
  { weight: 8, label: "§62x Manzana Dorada", grant: (p) => giveItemSafe(p, "minecraft:golden_apple", 2) },
  { weight: 6, label: "§21x Árbol de Navidad 3D", grant: (p) => giveItemSafe(p, BLOCK_CHRISTMAS_TREE, 1) },
  { weight: 6, label: "§e2x Guirnalda de Luces 3D", grant: (p) => giveItemSafe(p, BLOCK_CHRISTMAS_LIGHTS, 2) },
  { weight: 9, label: "§c§l1x Llave de Crate Navideño", grant: (p) => ({ ok: sendNavidadCrateKey(p) }) },
  { weight: 7, label: "§c§l1x Gorro de Santa 3D", grant: (p) => giveItemSafe(p, ITEM_SANTA_HAT, 1) },
];

function rollWeighted(table) {
  const total = table.reduce((sum, entry) => sum + entry.weight, 0);
  let r = Math.random() * total;
  for (const entry of table) {
    if (r < entry.weight) return entry;
    r -= entry.weight;
  }
  return table[0];
}

world.afterEvents.itemUse.subscribe((event) => {
  try {
    const player = event?.source;
    const item = event?.itemStack;
    if (!isValidPlayer(player) || !item || item.typeId !== ITEM_GIFT) return;

    const lockKey = String(player.id || player.name).toLowerCase();
    if (giftItemOpenLocks.has(lockKey)) return;
    giftItemOpenLocks.add(lockKey);

    try {
      const inv = player.getComponent("minecraft:inventory")?.container;
      const slot = player.selectedSlotIndex;
      const held = inv?.getItem(slot);
      if (!inv || !held || held.typeId !== ITEM_GIFT) return;

      // Consumir exactamente 1 unidad
      if (held.amount > 1) {
        held.amount -= 1;
        inv.setItem(slot, held);
      } else {
        inv.setItem(slot, undefined);
      }

      const prize = rollWeighted(GIFT_ITEM_LOOT_TABLE);
      const result = prize.grant(player);

      playSoundSafe(player, "random.levelup", { volume: 1.0, pitch: 1.2 });
      const loc = player.location;
      for (let i = 0; i < 6; i++) {
        spawnParticleSafe(player.dimension, "minecraft:villager_happy", {
          x: loc.x + (Math.random() - 0.5) * 1.4,
          y: loc.y + 1.0 + Math.random() * 0.8,
          z: loc.z + (Math.random() - 0.5) * 1.4,
        });
      }

      player.sendMessage(`${PREFIX} §a¡Abriste una Caja de Regalo y obtuviste: ${prize.label}§a!`);
      if (result?.dropped) {
        player.sendMessage(`${PREFIX} §eTu inventario estaba lleno; el premio cayó al suelo.`);
      }
    } finally {
      system.runTimeout(() => giftItemOpenLocks.delete(lockKey), 5);
    }
  } catch (e) {
    console.warn(`[FCX Navidad] Error abriendo fcx:christmas_gift_item: ${e}`);
  }
});

// =========================================================================
// 6. AIRDROPS DE SANTA (fcx:christmas_gift 3D)
// =========================================================================

function getAirdropConfig() {
  const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, "world", AIRDROP_CONFIG_KEY);
  const parsed = globalThis.__sqlite_read_json_v3__(raw, null);
  if (!parsed || typeof parsed !== "object") {
    return { autoEnabled: true };
  }
  return { autoEnabled: parsed.autoEnabled !== false };
}

function setAirdropConfig(config) {
  globalThis.__sqlite_set_prop_v2__(
    ADDON_ID,
    "world",
    AIRDROP_CONFIG_KEY,
    JSON.stringify({ autoEnabled: Boolean(config.autoEnabled) })
  );
}

function findSafeAirdropLocation(overworld, anchor) {
  for (let attempt = 0; attempt < AIRDROP_MAX_ATTEMPTS; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = AIRDROP_MIN_RADIUS + Math.random() * (AIRDROP_MAX_RADIUS - AIRDROP_MIN_RADIUS);
    const x = Math.floor(anchor.x + Math.cos(angle) * radius);
    const z = Math.floor(anchor.z + Math.sin(angle) * radius);
    try {
      const topBlock = overworld.getTopmostBlock({ x, z });
      if (!topBlock) continue;
      if (topBlock.y < -58 || topBlock.y > 300) continue;
      if (UNSAFE_SURFACE_BLOCKS.has(topBlock.typeId)) continue;
      return { x: x + 0.5, y: topBlock.y + 1, z: z + 0.5 };
    } catch (e) {
      // Chunk no cargado: pasar al siguiente intento sin generar lag
    }
  }
  return null;
}

function spawnSantaAirdrop(preferredAnchor = null, triggeredBy = "automático") {
  let overworld;
  try {
    overworld = world.getDimension("minecraft:overworld");
  } catch (e) {
    return { ok: false, reason: "Overworld no disponible." };
  }

  let anchor = preferredAnchor;
  if (!anchor) {
    const overworldPlayers = world.getAllPlayers().filter(
      (p) => isValidPlayer(p) && p.dimension?.id === "minecraft:overworld"
    );
    if (overworldPlayers.length === 0) {
      return { ok: false, reason: "No hay jugadores en el Overworld." };
    }
    const chosen = overworldPlayers[randomInt(0, overworldPlayers.length - 1)];
    anchor = chosen.location;
  }

  const spawnLoc = findSafeAirdropLocation(overworld, anchor);
  if (!spawnLoc) {
    return { ok: false, reason: "No se encontró una superficie segura en chunks cargados." };
  }

  try {
    const gift = overworld.spawnEntity(ENTITY_GIFT, spawnLoc);
    const variant = AIRDROP_VARIANTS[randomInt(0, AIRDROP_VARIANTS.length - 1)];
    try {
      gift.triggerEvent(variant.event);
    } catch (e) {}
    gift.nameTag = "§c§lRegalo de Santa §e[Click]";

    const now = Date.now();
    const record = {
      id: gift.id,
      x: Math.floor(spawnLoc.x),
      y: Math.floor(spawnLoc.y),
      z: Math.floor(spawnLoc.z),
      dimensionId: "minecraft:overworld",
      spawnedAt: now,
      expiresAt: now + AIRDROP_TTL_MS,
      variantLabel: variant.label,
    };
    activeAirdrops.set(gift.id, record);
    nextScheduledAirdropAt = now + AIRDROP_INTERVAL_MS;

    world.sendMessage(
      `${PREFIX} §e§l¡Airdrop de Santa! §fUn regalo §7(${variant.label}) §fcayó en §aX: ${record.x}, Y: ${record.y}, Z: ${record.z} §7(Overworld). ¡Sé el primero en abrirlo!`
    );
    for (const p of world.getAllPlayers()) {
      playSoundSafe(p, "random.levelup", { volume: 0.7, pitch: 1.3 });
    }
    console.warn(`[FCX Navidad] Airdrop (${triggeredBy}) en ${record.x}, ${record.y}, ${record.z}`);
    return { ok: true, record };
  } catch (e) {
    console.warn(`[FCX Navidad] Error generando Airdrop de Santa: ${e}`);
    return { ok: false, reason: String(e) };
  }
}

function claimAirdropEntity(player, target) {
  if (!isValidPlayer(player) || !target || !target.isValid) return;
  const entityId = target.id;
  if (!entityId || claimingAirdropIds.has(entityId)) return;
  claimingAirdropIds.add(entityId);

  try {
    const loc = { x: target.location.x, y: target.location.y, z: target.location.z };
    const dim = target.dimension;
    activeAirdrops.delete(entityId);

    try {
      target.remove();
    } catch (e) {
      return;
    }

    const candyBonus = randomInt(35, 60);
    addCandyCanes(player, candyBonus);
    const cookieRes = giveItemSafe(player, ITEM_COOKIE, 3);
    const bonusRoll = Math.random();
    let bonusLabel = "";
    let dropped = Boolean(cookieRes.dropped);

    if (bonusRoll < 0.25) {
      sendNavidadCrateKey(player);
      bonusLabel = " + §c§l1x Llave Navideña";
    } else if (bonusRoll < 0.65) {
      const r = giveItemSafe(player, ITEM_GIFT, 1);
      if (r.dropped) dropped = true;
      bonusLabel = " + §61x Caja de Regalo";
    } else {
      const r = giveItemSafe(player, "minecraft:diamond", 4);
      if (r.dropped) dropped = true;
      bonusLabel = " + §b4x Diamantes";
    }

    for (let i = 0; i < 10; i++) {
      spawnParticleSafe(dim, "minecraft:villager_happy", {
        x: loc.x + (Math.random() - 0.5) * 1.6,
        y: loc.y + 0.6 + Math.random() * 1.2,
        z: loc.z + (Math.random() - 0.5) * 1.6,
      });
    }
    playSoundSafe(player, "random.levelup", { volume: 1.0, pitch: 1.1 });

    player.sendMessage(
      `${PREFIX} §a¡Abriste el Regalo de Santa! Recibiste §c+${candyBonus} Bastones§a, §e3x Galletas${bonusLabel}§a.`
    );
    if (dropped) {
      player.sendMessage(`${PREFIX} §eAlgunos ítems cayeron al suelo porque tu inventario estaba lleno.`);
    }
    world.sendMessage(`${PREFIX} §e${player.name} §fencontró y abrió un §cRegalo de Santa§f.`);
  } finally {
    system.runTimeout(() => claimingAirdropIds.delete(entityId), 20);
  }
}

// Intervalo ligero cada 100 ticks (5s): limpia airdrops expirados (O(1) por ID) y programa automáticos
system.runInterval(() => {
  try {
    const now = Date.now();

    for (const [entityId, info] of activeAirdrops.entries()) {
      const entity = world.getEntity(entityId);
      if (now >= info.expiresAt) {
        if (entity && entity.isValid) {
          try { entity.remove(); } catch (e) {}
        }
        activeAirdrops.delete(entityId);
        world.sendMessage(`${PREFIX} §7El Regalo de Santa en §f(${info.x}, ${info.y}, ${info.z}) §7expiró y desapareció.`);
      } else if (entity === undefined) {
        // Si el chunk está descargado, world.getEntity puede devolver undefined; mantenemos hasta expirar.
      }
    }

    const cfg = getAirdropConfig();
    if (cfg.autoEnabled && now >= nextScheduledAirdropAt && activeAirdrops.size < 2) {
      const res = spawnSantaAirdrop(null, "automático");
      if (!res.ok) {
        // Reintentar en 2 minutos si no había jugadores o chunk seguro
        nextScheduledAirdropAt = now + 2 * 60 * 1000;
      }
    }
  } catch (e) {
    console.warn(`[FCX Navidad] Error en ciclo de Airdrops: ${e}`);
  }
}, 100);

// =========================================================================
// NIEVE AMBIENTAL LIGERA (TOGGLE PERSONAL EN SQLITE)
// =========================================================================

function isSnowEnabledForPlayer(player) {
  const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, player, SNOW_PREF_KEY);
  if (raw === undefined || raw === null) return true;
  if (typeof raw === "boolean") return raw;
  return String(raw) !== "false";
}

function setSnowEnabledForPlayer(player, enabled) {
  globalThis.__sqlite_set_prop_v2__(ADDON_ID, player, SNOW_PREF_KEY, Boolean(enabled));
}

function isNearSnowZone(player) {
  if (player.dimension?.id !== "minecraft:overworld") return false;
  const loc = player.location;
  let spawn = { x: 0, z: 0 };
  try {
    const ws = world.getDefaultSpawnLocation();
    if (ws && Number.isFinite(ws.x) && Number.isFinite(ws.z)) spawn = ws;
  } catch (e) {}

  const dx = loc.x - spawn.x;
  const dz = loc.z - spawn.z;
  if (dx * dx + dz * dz <= SNOW_SPAWN_RADIUS_SQ) return true;

  for (const drop of activeAirdrops.values()) {
    const adx = loc.x - drop.x;
    const adz = loc.z - drop.z;
    if (adx * adx + adz * adz <= SNOW_AIRDROP_RADIUS_SQ) return true;
  }
  return false;
}

system.runInterval(() => {
  try {
    const players = world.getAllPlayers();
    if (players.length === 0) return;
    for (const player of players) {
      if (!isValidPlayer(player)) continue;
      if (!isSnowEnabledForPlayer(player)) continue;
      if (!isNearSnowZone(player)) continue;
      const loc = player.location;
      for (let i = 0; i < 2; i++) {
        spawnParticleSafe(player.dimension, "minecraft:snowflake_particle", {
          x: loc.x + (Math.random() - 0.5) * 10,
          y: loc.y + 3 + Math.random() * 4,
          z: loc.z + (Math.random() - 0.5) * 10,
        });
      }
    }
  } catch (e) {}
}, SNOW_INTERVAL_TICKS);

// =========================================================================
// 2. HUB NAVIDEÑO UI + PANEL ADMIN
// =========================================================================

function openAirdropStatusMenu(player) {
  if (!isValidPlayer(player)) return;
  const cfg = getAirdropConfig();
  const lines = [
    `§7Airdrops automáticos: ${cfg.autoEnabled ? "§aACTIVOS" : "§cPAUSADOS"}`,
    "",
  ];

  if (activeAirdrops.size > 0) {
    lines.push("§a§lAirdrops activos ahora:");
    const now = Date.now();
    for (const drop of activeAirdrops.values()) {
      const minsLeft = Math.max(1, Math.ceil((drop.expiresAt - now) / 60000));
      lines.push(`§7- §f(${drop.variantLabel}) §eX: ${drop.x}, Y: ${drop.y}, Z: ${drop.z} §8(~${minsLeft}m)`);
    }
  } else {
    const minsToNext = Math.max(1, Math.ceil((nextScheduledAirdropAt - Date.now()) / 60000));
    lines.push("§7No hay ningún Regalo de Santa activo en este momento.");
    if (cfg.autoEnabled) {
      lines.push(`§7Próximo airdrop aproximado en: §e~${minsToNext} minutos§7.`);
    }
  }

  const form = new ActionFormData()
    .title("§c§lAirdrop de Santa")
    .body(lines.join("\n"))
    .button("§7Volver al Hub Navideño");

  safeOpenForm(form, player, () => openChristmasHub(player));
}

function openAdminGiveForm(admin) {
  if (!isChristmasAdmin(admin)) return;
  const players = world.getAllPlayers().filter((p) => isValidPlayer(p));
  if (players.length === 0) {
    admin.sendMessage(`${PREFIX} §cNo hay jugadores conectados.`);
    return;
  }
  const names = players.map((p) => p.name);
  const rewardChoices = [
    "Bastones de saldo (candy_canes)",
    "Gorro de Santa 3D (fcx:santa_hat)",
    "Caja de Regalo (fcx:christmas_gift_item)",
    "Bastón físico (fcx:candy_cane)",
    "Galleta Navideña (fcx:christmas_cookie)",
    "Llave Cofre Navideño",
    "Árbol de Navidad 3D (fcx:christmas_tree)",
    "Guirnalda de Luces 3D (fcx:christmas_lights)",
    "Corona Navideña 3D (fcx:christmas_wreath)",
    "Bota Navideña 3D (fcx:christmas_stocking)",
    "Regalo Decorativo 3D (fcx:gift_decor_block)",
    "Pack Completo Decoración 3D (1 de c/u)",
  ];

  const form = new ModalFormData()
    .title("§c§lAdmin: Entregar Premio")
    .dropdown("Jugador conectado:", names)
    .dropdown("Tipo de entrega:", rewardChoices)
    .textField("Cantidad:", "1");

  safeOpenForm(form, admin, (res) => {
    const targetName = names[Number(res.formValues?.[0] || 0)];
    const choiceIdx = Number(res.formValues?.[1] || 0);
    const amount = Math.max(1, Math.min(10000, parseInt(String(res.formValues?.[2] || "1"), 10) || 1));
    const target = world.getAllPlayers().find((p) => isValidPlayer(p) && p.name === targetName);
    if (!target) {
      admin.sendMessage(`${PREFIX} §cEl jugador §f${targetName} §cya no está conectado.`);
      return;
    }

    if (choiceIdx === 0) {
      addCandyCanes(target, amount);
      admin.sendMessage(`${PREFIX} §aEntregaste §c+${amount} Bastones §aa §f${target.name}§a.`);
      target.sendMessage(`${PREFIX} §aUn administrador te otorgó §c+${amount} Bastones Navideños§a.`);
    } else if (choiceIdx === 1) {
      giveItemSafe(target, ITEM_SANTA_HAT, Math.min(amount, 16));
      admin.sendMessage(`${PREFIX} §aEntregaste Gorro de Santa 3D a §f${target.name}§a.`);
    } else if (choiceIdx === 2) {
      giveItemSafe(target, ITEM_GIFT, Math.min(amount, 64));
      admin.sendMessage(`${PREFIX} §aEntregaste ${Math.min(amount, 64)}x Caja de Regalo a §f${target.name}§a.`);
    } else if (choiceIdx === 3) {
      giveItemSafe(target, ITEM_CANDY_CANE, Math.min(amount, 64));
      admin.sendMessage(`${PREFIX} §aEntregaste ${Math.min(amount, 64)}x Bastón físico a §f${target.name}§a.`);
    } else if (choiceIdx === 4) {
      giveItemSafe(target, ITEM_COOKIE, Math.min(amount, 64));
      admin.sendMessage(`${PREFIX} §aEntregaste ${Math.min(amount, 64)}x Galleta Navideña a §f${target.name}§a.`);
    } else if (choiceIdx === 5) {
      const count = Math.min(amount, 16);
      for (let i = 0; i < count; i++) sendNavidadCrateKey(target);
      admin.sendMessage(`${PREFIX} §aEnviaste ${count}x Llave Navideña a §f${target.name}§a.`);
    } else if (choiceIdx === 6) {
      giveItemSafe(target, BLOCK_CHRISTMAS_TREE, Math.min(amount, 64));
      admin.sendMessage(`${PREFIX} §aEntregaste ${Math.min(amount, 64)}x Árbol de Navidad 3D a §f${target.name}§a.`);
    } else if (choiceIdx === 7) {
      giveItemSafe(target, BLOCK_CHRISTMAS_LIGHTS, Math.min(amount, 64));
      admin.sendMessage(`${PREFIX} §aEntregaste ${Math.min(amount, 64)}x Guirnalda de Luces 3D a §f${target.name}§a.`);
    } else if (choiceIdx === 8) {
      giveItemSafe(target, BLOCK_CHRISTMAS_WREATH, Math.min(amount, 64));
      admin.sendMessage(`${PREFIX} §aEntregaste ${Math.min(amount, 64)}x Corona Navideña 3D a §f${target.name}§a.`);
    } else if (choiceIdx === 9) {
      giveItemSafe(target, BLOCK_CHRISTMAS_STOCKING, Math.min(amount, 64));
      admin.sendMessage(`${PREFIX} §aEntregaste ${Math.min(amount, 64)}x Bota Navideña 3D a §f${target.name}§a.`);
    } else if (choiceIdx === 10) {
      giveItemSafe(target, BLOCK_GIFT_DECOR, Math.min(amount, 64));
      admin.sendMessage(`${PREFIX} §aEntregaste ${Math.min(amount, 64)}x Regalo Decorativo 3D a §f${target.name}§a.`);
    } else if (choiceIdx === 11) {
      const count = Math.min(amount, 16);
      giveItemSafe(target, BLOCK_CHRISTMAS_TREE, count);
      giveItemSafe(target, BLOCK_CHRISTMAS_LIGHTS, count * 2);
      giveItemSafe(target, BLOCK_CHRISTMAS_WREATH, count);
      giveItemSafe(target, BLOCK_CHRISTMAS_STOCKING, count);
      giveItemSafe(target, BLOCK_GIFT_DECOR, count * 2);
      admin.sendMessage(`${PREFIX} §aEntregaste ${count}x Pack Completo de Decoración 3D a §f${target.name}§a.`);
    }
  }, () => openChristmasAdminMenu(admin));
}

function openChristmasAdminMenu(player) {
  if (!isChristmasAdmin(player)) {
    player.sendMessage(`${PREFIX} §cSolo administradores autorizados pueden usar este panel.`);
    return;
  }
  const cfg = getAirdropConfig();
  const form = new ActionFormData()
    .title("§c§lPanel Admin Navidad")
    .body(
      `§7Airdrops activos: §e${activeAirdrops.size}\n` +
      `§7Airdrops automáticos: ${cfg.autoEnabled ? "§aACTIVOS" : "§cPAUSADOS"}`
    )
    .button("§aInvocar NPC Santa Claus\n§7En tu posición actual")
    .button("§eLanzar Airdrop de Santa ahora\n§7Cerca de tu posición / Overworld")
    .button("§bEntregar Bastones o Ítems\n§7A un jugador conectado")
    .button(cfg.autoEnabled ? "§cPausar Airdrops automáticos" : "§aActivar Airdrops automáticos")
    .button("§7Volver al Hub Navideño");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx === 0) {
      try {
        const npc = player.dimension.spawnEntity(ENTITY_SANTA_NPC, player.location);
        npc.nameTag = "§c§lSanta Claus §f[Navidad]";
        player.sendMessage(`${PREFIX} §aNPC Santa Claus invocado en tu posición.`);
        playSoundSafe(player, "random.orb", { volume: 0.9, pitch: 1.2 });
      } catch (e) {
        player.sendMessage(`${PREFIX} §cNo se pudo invocar a Santa Claus: ${e}`);
      }
    } else if (idx === 1) {
      const anchor = player.dimension?.id === "minecraft:overworld" ? player.location : null;
      const result = spawnSantaAirdrop(anchor, `admin:${player.name}`);
      if (!result.ok) {
        player.sendMessage(`${PREFIX} §cNo se pudo lanzar el Airdrop: ${result.reason}`);
      }
    } else if (idx === 2) {
      openAdminGiveForm(player);
    } else if (idx === 3) {
      const nextEnabled = !cfg.autoEnabled;
      setAirdropConfig({ autoEnabled: nextEnabled });
      player.sendMessage(`${PREFIX} §eAirdrops automáticos: ${nextEnabled ? "§aACTIVADOS" : "§cPAUSADOS"}§e.`);
      openChristmasAdminMenu(player);
    } else {
      openChristmasHub(player);
    }
  });
}

function openChristmasHub(player) {
  if (!isValidPlayer(player)) return;
  const nowTick = system.currentTick;
  const key = String(player.id || player.name).toLowerCase();
  if (nowTick - (menuOpenDebounceTicks.get(key) || -999) < 8) return;
  menuOpenDebounceTicks.set(key, nowTick);

  const balance = getCandyCanes(player);
  const advent = getAdventState(player);
  const today = getTodayDateKey();
  const canClaimToday = advent.totalClaims < 24 && advent.lastClaimDate !== today;
  const snowOn = isSnowEnabledForPlayer(player);
  const isAdmin = isChristmasAdmin(player);

  const adventStatus = advent.totalClaims >= 24
    ? "§aCompletado (24/24)"
    : canClaimToday
      ? `§a¡Día ${advent.totalClaims + 1} disponible!`
      : `§7Día ${advent.totalClaims}/24 (reclamado hoy)`;

  const airdropSub = activeAirdrops.size > 0
    ? `§a${activeAirdrops.size} activo(s) ahora`
    : `§7Próximo en ~${Math.max(1, Math.ceil((nextScheduledAirdropAt - Date.now()) / 60000))}m`;

  const form = new ActionFormData()
    .title("§c§lEvento Navideño FCX")
    .body(
      `§f¡Felices Fiestas, §e${player.name}§f!\n` +
      `§7Bastones Navideños: §c§l${balance}\n` +
      `§7Elige una opción del menú festivo:`
    )
    .button(`§eCalendario de Adviento\n${adventStatus}`)
    .button(`§cTienda de Bastones\n§7Saldo: §f${balance} Bastones`)
    .button(`§6Estado del Airdrop de Santa\n${airdropSub}`)
    .button(`§bNieve Ambiental: ${snowOn ? "§aON" : "§cOFF"}\n§7Partículas ligeras en Spawn y eventos`);

  if (isAdmin) {
    form.button("§dPanel Admin Navidad\n§7NPC Santa, Airdrops y entregas");
  }
  form.button("§7Cerrar");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx === 0) {
      openAdventMenu(player);
    } else if (idx === 1) {
      openCandyShop(player);
    } else if (idx === 2) {
      openAirdropStatusMenu(player);
    } else if (idx === 3) {
      const next = !snowOn;
      setSnowEnabledForPlayer(player, next);
      player.sendMessage(`${PREFIX} §bNieve ambiental: ${next ? "§aACTIVADA" : "§cDESACTIVADA"}§b.`);
      openChristmasHub(player);
    } else if (isAdmin && idx === 4) {
      openChristmasAdminMenu(player);
    }
  });
}

// =========================================================================
// REGISTRO DE COMANDO /s:navidad, SCRIPTEVENT E INTERACCIONES DE ENTIDADES
// =========================================================================

try {
  const startupSignal = system?.beforeEvents?.startup;
  if (startupSignal && typeof startupSignal.subscribe === "function") {
    startupSignal.subscribe((event) => {
      const registry = event?.customCommandRegistry;
      const register = typeof registry?.registerCommand === "function"
        ? registry.registerCommand.bind(registry)
        : typeof registry?.register === "function"
          ? registry.register.bind(registry)
          : undefined;
      if (!register) return;

      try {
        register(
          {
            name: `${COMMAND_NAMESPACE}:navidad`,
            description: "Abre el Hub del Evento Navideño",
            permissionLevel: CommandPermissionLevel.Any,
          },
          (origin) => {
            const sender = origin?.sourceEntity;
            if (!isValidPlayer(sender)) return commandError("Este comando solo puede usarse por jugadores.");
            system.run(() => openChristmasHub(sender));
            return commandOk("Abriendo Hub Navideño.");
          }
        );
        console.warn(`[FCX Navidad] Registrado /${COMMAND_NAMESPACE}:navidad`);
      } catch (e) {
        console.warn(`[FCX Navidad] Error registrando /${COMMAND_NAMESPACE}:navidad: ${e}`);
      }
    });
  }
} catch (e) {
  console.warn(`[FCX Navidad] Error suscribiendo startup: ${e}`);
}

try {
  const scriptEventSignal = system?.afterEvents?.scriptEventReceive;
  if (scriptEventSignal && typeof scriptEventSignal.subscribe === "function") {
    scriptEventSignal.subscribe((event) => {
      if (!event || event.id !== "navidad:open_menu") return;
      let targetPlayer = isValidPlayer(event.sourceEntity) ? event.sourceEntity : null;
      if (!targetPlayer) {
        const msg = String(event.message || "").trim();
        if (msg) {
          const msgLower = msg.toLowerCase();
          targetPlayer = world.getAllPlayers().find(
            (p) => isValidPlayer(p) && (String(p.id) === msg || p.name.toLowerCase() === msgLower)
          ) || null;
        }
      }
      if (!isValidPlayer(targetPlayer)) return;
      system.run(() => openChristmasHub(targetPlayer));
    });
  }
} catch (e) {
  console.warn(`[FCX Navidad] Error suscribiendo scriptEventReceive: ${e}`);
}

world.afterEvents.playerInteractWithEntity.subscribe((event) => {
  try {
    const player = event?.player;
    const target = event?.target;
    if (!isValidPlayer(player) || !target || !target.isValid) return;

    if (target.typeId === ENTITY_SANTA_NPC) {
      const key = String(player.id || player.name).toLowerCase();
      const nowTick = system.currentTick;
      if (nowTick - (santaNpcDebounceTicks.get(key) || -999) < 15) return;
      santaNpcDebounceTicks.set(key, nowTick);
      system.run(() => openChristmasHub(player));
      return;
    }

    if (target.typeId === ENTITY_GIFT) {
      system.run(() => claimAirdropEntity(player, target));
    }
  } catch (e) {
    console.warn(`[FCX Navidad] Error en playerInteractWithEntity: ${e}`);
  }
});

world.afterEvents.worldLoad.subscribe(() => {
  try {
    getCandyCanesObjective();
    console.warn("[FCX Navidad] christmas_event_addon listo (Fase 5C).");
  } catch (e) {
    console.warn(`[FCX Navidad] Error en worldLoad: ${e}`);
  }
});
