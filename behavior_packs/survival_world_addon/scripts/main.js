import { ErrorReporter } from "./ErrorReporter.js";
import {
  CommandPermissionLevel,
  CustomCommandStatus,
  EnchantmentTypes,
  EquipmentSlot,
  GameMode,
  ItemStack,
  MolangVariableMap,
  PlayerPermissionLevel,
  system,
  world,
} from "@minecraft/server";
import { ActionFormData, FormCancelationReason, ModalFormData } from "@minecraft/server-ui";
import {
  ADDON_ID,
  DEFAULT_MOVE_GRACE_MS,
  MAX_SCOREBOARD_BALANCE,
  MAX_SHOP_BUNDLE_SIZE,
  MAX_SHOP_PRICE,
  MAX_SHOP_STOCK,
  MAX_SHOPS_PER_PLAYER,
  MAX_WAYSTONES_PER_PLAYER,
  MAX_WAYSTONE_TOLL,
  MOVE_GRACE_PROP,
  OFFLINE_PAYOUTS_DB_KEY,
  PROP_ENTITY_ID,
  PROP_VARIANTS,
  SHOPS_DB_KEY,
  SPAWN_SAFE_RADIUS,
  WAYSTONES_DB_KEY,
  WAYSTONE_ACCESS,
  WAYSTONE_COOLDOWN_MS,
  buildItemStacksFromTemplate,
  canAccessWaystone,
  cleanDisplayName,
  evaluateShopPlacementPermission,
  evaluateWaystonePlacementPermission,
  executeShopPurchasePure,
  findSafeTeleportPosition,
  formatDimShort,
  formatShopItemLabel,
  formatShopNameTag,
  formatWaystoneAccessBadge,
  formatWaystoneNameTag,
  friendlyItemName,
  grantAnticheatMoveGrace,
  isForbiddenShopItemId,
  isPlayerOpSafe,
  itemSignature,
  matchDimensionId,
  normalizeOfflinePayoutsDb,
  normalizePlayerName,
  normalizeShopsDb,
  normalizeWaystonesDb,
  popOfflinePayoutsForPlayer,
  queueOfflinePayoutRecord,
  resolveClanKeyByNameFromDb,
  sanitizeWaystoneName,
  serializeShopItem,
} from "./SurvivalWorldLogic.js";
import {
  GOURMET_CATEGORIES,
  GOURMET_CATEGORY_ORDER,
  GOURMET_DISHES,
  GOURMET_PORTION_OPTIONS,
  KITCHEN_COOK_STATS_DB_KEY,
  KITCHEN_STATIONS_DB_KEY,
  KITCHEN_STATION_ITEM_ID,
  MAX_KITCHENS_PER_PLAYER,
  PROP_VARIANT_KITCHEN,
  applyGourmetBuffsToPlayer,
  checkAndMarkGourmetEatCooldown,
  consumeIngredientsAtomic,
  countContainerItemsMap,
  countPlayerKitchens,
  evaluateDishIngredients,
  formatKitchenNameTag,
  friendlyIngredientName,
  getDishesByCategory,
  getGourmetDish,
  normalizeKitchenStationsDb,
  planCookBatchPure,
} from "./CookingGourmetLogic.js";

// === PERSISTENCIA SQLITE PUENTE V3 (SEGURO PARA /reload) ===
if (!globalThis.__sqlite_store_v2__) globalThis.__sqlite_store_v2__ = new Map();
if (!globalThis.__sqlite_write_ts_v3__) globalThis.__sqlite_write_ts_v3__ = new Map();
if (!globalThis.__sqlite_pending_v3__) globalThis.__sqlite_pending_v3__ = new Map();
if (!globalThis.__sqlite_unflushed_v3__) globalThis.__sqlite_unflushed_v3__ = new Map();
if (!globalThis.__sqlite_local_addons_v3__) globalThis.__sqlite_local_addons_v3__ = new Set();
if (!globalThis.__sqlite_rx_keys_v3__) globalThis.__sqlite_rx_keys_v3__ = new Map();
if (!globalThis.__sqlite_hydrated_callbacks_v3__) globalThis.__sqlite_hydrated_callbacks_v3__ = new Map();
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
  globalThis.__sqlite_get_prop_v2__.__is_sqlite_bridge_v3__ = true;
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
if (!globalThis.__sqlite_emit_save_v3__) {
  globalThis.__sqlite_emit_save_v3__ = function(line) {
    try {
      const str = String(line || "");
      if (str.length <= 1800 || !str.startsWith("[SQLITE_SAVE_V1] ")) {
        console.warn(str);
        return;
      }
      const rawJson = str.slice("[SQLITE_SAVE_V1] ".length);
      let parsedAddon = "";
      try { parsedAddon = String(JSON.parse(rawJson).addon || ""); } catch (e) {}
      if (!parsedAddon) { console.warn(str); return; }
      const CH = 1200;
      const chunkId = "s_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
      const count = Math.ceil(rawJson.length / CH);
      for (let i = 0; i < count; i++) {
        console.warn("[SQLITE_SAVE_CHUNK_V1] " + JSON.stringify({
          chunkId: chunkId, addon: parsedAddon, chunkIndex: i, chunkCount: count, dataChunk: rawJson.slice(i * CH, (i + 1) * CH)
        }));
      }
    } catch (e) {}
  };
}
if (!globalThis.__sqlite_is_hydrated_v3__) {
  globalThis.__sqlite_is_hydrated_v3__ = function(addon) {
    if (!globalThis.__sqlite_get_prop_v2__ || !globalThis.__sqlite_get_prop_v2__.__is_sqlite_bridge_v3__) {
      return true;
    }
    const status = globalThis.__sqlite_sync_status_v3__.get(String(addon));
    return Boolean(status && status.complete === true);
  };
}
if (!globalThis.__sqlite_on_hydrated_v3__) {
  globalThis.__sqlite_on_hydrated_v3__ = function(addon, callback) {
    const addonKey = String(addon || "");
    if (!addonKey || typeof callback !== "function") return;
    let list = globalThis.__sqlite_hydrated_callbacks_v3__.get(addonKey);
    if (!list) {
      list = [];
      globalThis.__sqlite_hydrated_callbacks_v3__.set(addonKey, list);
    }
    list.push(callback);
    if (globalThis.__sqlite_is_hydrated_v3__(addonKey)) {
      try { callback(); } catch (e) {}
    }
  };
}
if (!globalThis.__sqlite_set_prop_v2__) {
  globalThis.__sqlite_set_prop_v2__ = function(addon, owner, key, value, opts) {
    if (!addon || owner === undefined || owner === null || key === undefined) return;
    const addonKey = String(addon);
    const ownerKey = globalThis.__sqlite_owner_key_v2__(owner);
    const options = opts && typeof opts === "object" ? opts : {};
    let addonStore = globalThis.__sqlite_store_v2__.get(addonKey);
    if (!addonStore) { addonStore = new Map(); globalThis.__sqlite_store_v2__.set(addonKey, addonStore); }
    let ownerStore = addonStore.get(ownerKey);
    if (!ownerStore) { ownerStore = {}; addonStore.set(ownerKey, ownerStore); }
    const payload = { addon: addonKey, owner: ownerKey, key };
    if (value === undefined) { delete ownerStore[key]; payload.deleted = true; }
    else { ownerStore[key] = value; payload.deleted = false; payload.value = value; }
    if (options.intentional === true) payload.intentional = true;
    if (options.immediate === true) payload.immediate = true;
    const compositeKey = addonKey + "\u0000" + ownerKey + "\u0000" + String(key);
    globalThis.__sqlite_write_ts_v3__.set(compositeKey, Date.now());
    try {
      const ownStatus = globalThis.__sqlite_sync_status_v3__.get(addonKey);
      const isHydrated = ownStatus ? Boolean(ownStatus.complete) : globalThis.__sqlite_local_hydrated_v3__();
      const ready = ownStatus
        ? Boolean(ownStatus.complete || ownStatus.degraded)
        : globalThis.__sqlite_local_ready_v3__();
      if (ready && !isHydrated) payload.unhydrated = true;
      const line = "[SQLITE_SAVE_V1] " + JSON.stringify(payload);
      // Gating: las escrituras previas a sync_complete se encolan y se emiten al confirmar el snapshot.
      if (ready) globalThis.__sqlite_emit_save_v3__(line);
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
if (!globalThis.__sqlite_local_hydrated_v3__) {
  globalThis.__sqlite_local_hydrated_v3__ = function() {
    for (const localAddon of globalThis.__sqlite_local_addons_v3__) {
      if (!globalThis.__sqlite_is_hydrated_v3__(localAddon)) return false;
    }
    return globalThis.__sqlite_local_addons_v3__.size > 0;
  };
}
if (!globalThis.__sqlite_local_ready_v3__) {
  globalThis.__sqlite_local_ready_v3__ = function() {
    for (const localAddon of globalThis.__sqlite_local_addons_v3__) {
      if (!globalThis.__sqlite_is_ready_v3__(localAddon)) return false;
    }
    return globalThis.__sqlite_local_addons_v3__.size > 0;
  };
}
if (!globalThis.__sqlite_flush_pending_v3__) {
  globalThis.__sqlite_flush_pending_v3__ = function(addon, degradedFlush) {
    const addonKey = String(addon);
    const stampUnhydrated = (rawLine) => {
      if (!degradedFlush || !String(rawLine || "").startsWith("[SQLITE_SAVE_V1] ")) return rawLine;
      try {
        const parsed = JSON.parse(rawLine.slice("[SQLITE_SAVE_V1] ".length));
        parsed.unhydrated = true;
        return "[SQLITE_SAVE_V1] " + JSON.stringify(parsed);
      } catch (e) {
        return rawLine;
      }
    };
    const flushOne = (targetKey) => {
      const queue = globalThis.__sqlite_pending_v3__.get(targetKey);
      if (!queue || queue.length === 0) return;
      globalThis.__sqlite_pending_v3__.delete(targetKey);
      globalThis.__sqlite_unflushed_v3__.delete(targetKey);
      for (const line of queue) { globalThis.__sqlite_emit_save_v3__(stampUnhydrated(line)); }
    };
    flushOne(addonKey);
    // Drenar también escrituras cross-addon pendientes una vez listo el runtime local.
    if (globalThis.__sqlite_local_ready_v3__()) {
      for (const pendingAddon of Array.from(globalThis.__sqlite_pending_v3__.keys())) {
        if (!globalThis.__sqlite_sync_status_v3__.has(pendingAddon)) flushOne(pendingAddon);
      }
    }
  };
}
if (!globalThis.__sqlite_record_rx_v3__) {
  globalThis.__sqlite_record_rx_v3__ = function(addon, owner, key) {
    const addonKey = String(addon || "");
    if (!addonKey) return;
    let rxSet = globalThis.__sqlite_rx_keys_v3__.get(addonKey);
    if (!rxSet) {
      rxSet = new Set();
      globalThis.__sqlite_rx_keys_v3__.set(addonKey, rxSet);
    }
    const rxKey = globalThis.__sqlite_owner_key_v2__(owner) + "\u0000" + String(key);
    rxSet.add(rxKey);
    const status = globalThis.__sqlite_sync_status_v3__.get(addonKey);
    if (!status) return;
    status.lastPacketAt = Date.now();
    if (!status.receivedKeys) status.receivedKeys = new Set();
    status.receivedKeys.add(rxKey);
  };
}
if (!globalThis.__sqlite_request_sync_v3__) {
  globalThis.__sqlite_request_sync_v3__ = function(addon, attempt) {
    const addonKey = String(addon || "");
    if (!addonKey) return;
    const previous = globalThis.__sqlite_sync_status_v3__.get(addonKey) || {};
    // Conservar la ventana original en reintentos para que el guard de versión no se relaje.
    const keepWindow = previous.requestedAt && !previous.complete && !previous.degraded;
    if (!keepWindow) globalThis.__sqlite_rx_keys_v3__.delete(addonKey);
    globalThis.__sqlite_sync_status_v3__.set(addonKey, {
      ...previous,
      requestedAt: keepWindow ? previous.requestedAt : Date.now(),
      attempt: Number(attempt || 0),
      complete: false,
      degraded: false,
      protocol: 0,
      receivedKeys: keepWindow && previous.receivedKeys ? previous.receivedKeys : new Set(),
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
          const expected = Number(payload.entryCount || 0);
          const previous = globalThis.__sqlite_sync_status_v3__.get(addonKey) || {};
          const isLocalAddon = globalThis.__sqlite_local_addons_v3__.has(addonKey);
          let hasPendingChunks = false;
          for (const [ck, st] of globalThis.__sqlite_chunk_store_v2__.entries()) {
            if (st && st.addon === addonKey) {
              hasPendingChunks = true;
              globalThis.__sqlite_chunk_store_v2__.delete(ck);
            }
          }
          const rxSet = globalThis.__sqlite_rx_keys_v3__.get(addonKey);
          const receivedCount = rxSet ? rxSet.size : (previous.receivedKeys ? previous.receivedKeys.size : 0);
          if (hasPendingChunks || (expected > 0 && receivedCount < expected)) {
            // Solo el isolate dueño del addon solicita reintentos para evitar tormentas NxN en BDS.
            if (!isLocalAddon) return;
            const retryCount = Number(previous.incompleteRetries || 0);
            globalThis.__sqlite_sync_status_v3__.set(addonKey, {
              ...previous,
              complete: false,
              protocol: 0,
              incompleteRetries: retryCount + 1,
            });
            try { console.warn("[SQLITE_SYNC_INCOMPLETE] " + JSON.stringify({ addon: addonKey, expected, received: receivedCount, pendingChunks: hasPendingChunks })); } catch (e) {}
            if (retryCount < 5 && typeof system.runTimeout === "function") {
              system.runTimeout(() => {
                try {
                  const cur = globalThis.__sqlite_sync_status_v3__.get(addonKey);
                  if (cur && !cur.complete && !cur.degraded) globalThis.__sqlite_request_sync_v3__(addonKey, Number(cur.attempt || 0) + 1);
                } catch (e) {}
              }, 25);
            }
            return;
          }
          globalThis.__sqlite_sync_complete_v2__.set(addonKey, Date.now());
          globalThis.__sqlite_sync_status_v3__.set(addonKey, {
            ...previous,
            complete: true,
            degraded: false,
            completedAt: Date.now(),
            protocol: Number(payload.protocol || 0),
            entryCount: expected,
          });
          globalThis.__sqlite_flush_pending_v3__(addonKey, false);
          const callbacks = globalThis.__sqlite_hydrated_callbacks_v3__.get(addonKey);
          if (Array.isArray(callbacks)) {
            for (const cb of callbacks) {
              try { cb(); } catch (e) {}
            }
          }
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
          state = { addon: String(payload.addon), count: count, chunks: new Array(count), ts: Date.now() };
          globalThis.__sqlite_chunk_store_v2__.set(chunkKey, state);
          while (globalThis.__sqlite_chunk_store_v2__.size > 512) {
            globalThis.__sqlite_chunk_store_v2__.delete(globalThis.__sqlite_chunk_store_v2__.keys().next().value);
          }
        }
        state.ts = Date.now();
        state.chunks[index] = String(payload.valueChunk || "");
        const stAddon = globalThis.__sqlite_sync_status_v3__.get(String(payload.addon));
        if (stAddon) stAddon.lastPacketAt = Date.now();
        for (let partIndex = 0; partIndex < state.count; partIndex++) {
          if (typeof state.chunks[partIndex] !== "string") return;
        }
        const value = JSON.parse(state.chunks.join(""));
        globalThis.__sqlite_record_rx_v3__(payload.addon, payload.owner || "world", payload.key);
        globalThis.__sqlite_rehydrate_v2__(payload.addon, payload.owner || "world", payload.key, value, false);
        globalThis.__sqlite_chunk_store_v2__.delete(chunkKey);
        return;
      }
      if (payload.addon && payload.key !== undefined) {
        globalThis.__sqlite_record_rx_v3__(payload.addon, payload.owner || "world", payload.key);
        globalThis.__sqlite_rehydrate_v2__(payload.addon, payload.owner || "world", payload.key, payload.value, payload.deleted === true);
      }
    } catch (e) {}
    };
    globalThis.__sqlite_listener_callback_v3__ = callback;
    if (signal && typeof signal.subscribe === "function") signal.subscribe(callback);
  }
} catch (e) {}
globalThis.__sqlite_local_addons_v3__.add("survival_world_addon");
globalThis.__sqlite_sync_complete_v2__.delete("survival_world_addon");
globalThis.__sqlite_request_sync_v3__("survival_world_addon", 0);
system.runTimeout(() => {
  // Si BDS descartó los stdin emitidos durante el arranque inicial, se re-solicita en vivo en tick 20.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("survival_world_addon");
    if (state && !state.complete && !state.degraded && (!state.lastPacketAt || (Date.now() - state.lastPacketAt) >= 1500)) {
      globalThis.__sqlite_request_sync_v3__("survival_world_addon", 1);
    }
  } catch (e) {}
}, 20);
system.runTimeout(() => {
  // Los relays V2 no entregaban una confirmación ordenada durante /reload.
  // Se solicita una sola reconciliación; con el relay V3 no hay segunda carga.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("survival_world_addon");
    if (!state || (!state.complete && Number(state.protocol || 0) < 3)) globalThis.__sqlite_request_sync_v3__("survival_world_addon", 2);
  } catch (e) {}
}, 120);
system.runTimeout(() => {
  // Sin demonio (mundo importado sin bridge) se opera en modo degradado tras ~10s: RAM es la fuente de verdad,
  // pero marcando escrituras unhydrated=true para que el demonio nunca permita vaciar la BD si llega tarde.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("survival_world_addon");
    if (state && !state.complete) {
      state.degraded = true;
      globalThis.__sqlite_sync_complete_v2__.set("survival_world_addon", Date.now());
      globalThis.__sqlite_flush_pending_v3__("survival_world_addon", true);
    }
  } catch (e) {}
}, 200);
system.runTimeout(() => {
  // Reconciliación tardía por si BDS demoró >10s en habilitar el transporte de comandos.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("survival_world_addon");
    if (state && !state.complete && !state.lastPacketAt) {
      try { console.warn("[SQLITE_REQUEST_SYNC] " + JSON.stringify({ addon: "survival_world_addon", protocol: 3, attempt: 3 })); } catch (e) {}
    }
  } catch (e) {}
}, 400);
// === FIN PERSISTENCIA SQLITE PUENTE V3 ===

console.warn("[Survival+] Addon survival_world_addon v1.1.0 cargado.");

const COMMAND_NAMESPACE = "s";
const SYNCING_MSG = "§eSincronizando datos de Survival+, intenta en 2 segundos...";
const PVP_COMBAT_WINDOW_MS = 10000;

const activeShopLocks = new Set();
const activeWaystoneLocks = new Set();
const activeKitchenOps = new Set();
const activePlacementPlayers = new Set();
const activePayoutSettlements = new Set();
const interactCooldowns = new Map();
const waystoneTravelCooldowns = new Map();
const gourmetEatCooldowns = new Map();
const pvpCombatUntil = new Map();

// === HELPERS DE HIDRATACION, UI SEGURA, PARTICULAS Y GRACIA ANTICHEAT ===

function isAddonHydrated() {
  if (typeof globalThis.__sqlite_is_hydrated_v3__ === "function") {
    return Boolean(globalThis.__sqlite_is_hydrated_v3__(ADDON_ID));
  }
  return true;
}

function requireHydratedOrWarn(player) {
  if (isAddonHydrated()) return true;
  try {
    if (Boolean(player?.isValid)) player.sendMessage(SYNCING_MSG);
  } catch (e) {}
  return false;
}

function safeOpenForm(player, form, onSubmit, onCancel = null, attempt = 0) {
  if (!Boolean(player?.isValid)) {
    if (typeof onCancel === "function") onCancel();
    return;
  }
  form.show(player).then((response) => {
    if (!Boolean(player?.isValid)) {
      if (typeof onCancel === "function") onCancel();
      return;
    }
    if (response.canceled) {
      if (response.cancelationReason === FormCancelationReason.UserBusy && attempt < 4) {
        system.runTimeout(() => safeOpenForm(player, form, onSubmit, onCancel, attempt + 1), 10);
        return;
      }
      if (typeof onCancel === "function") onCancel(response);
      return;
    }
    if (typeof onSubmit === "function") onSubmit(response);
  }).catch((err) => {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "safeOpenForm", category: "ui" });
    if (typeof onCancel === "function") onCancel();
  });
}

function spawnSurvivalParticle(dim, particleId, pos, rgb = null) {
  if (!dim || !pos) return;
  try {
    const molang = new MolangVariableMap();
    molang.setFloat("variable.r", rgb ? rgb[0] : 0.95);
    molang.setFloat("variable.g", rgb ? rgb[1] : 0.85);
    molang.setFloat("variable.b", rgb ? rgb[2] : 0.30);
    dim.spawnParticle(particleId, { x: pos.x, y: pos.y + 0.5, z: pos.z }, molang);
  } catch (e) {
    try {
      dim.spawnParticle(particleId, { x: pos.x, y: pos.y + 0.5, z: pos.z });
    } catch (e2) {}
  }
}

function grantPlayerMoveGrace(player, durationMs = DEFAULT_MOVE_GRACE_MS) {
  if (!Boolean(player?.isValid)) return 0;
  try {
    const until = Date.now() + durationMs;
    const prev = Number(player.getDynamicProperty(MOVE_GRACE_PROP) || 0);
    if (until > prev) player.setDynamicProperty("fcx_ac_move_grace_until", until);
    return Math.max(prev, until);
  } catch (e) {
    return grantAnticheatMoveGrace(player, durationMs);
  }
}

function getDimensionSafe(dimId) {
  try {
    return world.getDimension(String(dimId || "minecraft:overworld"));
  } catch (e) {
    return world.getDimension("minecraft:overworld");
  }
}

function snapCardinalYaw(rawYaw) {
  const angle = Number(rawYaw || 0);
  const normalized = ((angle % 360) + 360) % 360;
  return Math.round(normalized / 90) * 90 % 360;
}

// === PROTECCIONES, SPAWN Y CLANES ===

function getServerSpawnInfo() {
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ !== "function") {
      return { x: 2.0, y: 69.0, z: 1.0, dimension: "minecraft:overworld" };
    }
    const sx = globalThis.__sqlite_get_prop_v2__("home_spawn_addon", "world", "spawn_x");
    const sy = globalThis.__sqlite_get_prop_v2__("home_spawn_addon", "world", "spawn_y");
    const sz = globalThis.__sqlite_get_prop_v2__("home_spawn_addon", "world", "spawn_z");
    const sdim = globalThis.__sqlite_get_prop_v2__("home_spawn_addon", "world", "spawn_dimension");
    if (sx === undefined || sy === undefined || sz === undefined || sdim === undefined) {
      return { x: 2.0, y: 69.0, z: 1.0, dimension: "minecraft:overworld" };
    }
    return { x: Number(sx), y: Number(sy), z: Number(sz), dimension: String(sdim) };
  } catch (e) {
    return { x: 2.0, y: 69.0, z: 1.0, dimension: "minecraft:overworld" };
  }
}

function getProtectionContext(player) {
  let ready = true;
  let zones = [];
  try {
    if (typeof globalThis.__sqlite_is_hydrated_v3__ === "function" &&
        !globalThis.__sqlite_is_hydrated_v3__("protection_addon")) {
      ready = false;
    } else if (typeof globalThis.__sqlite_get_prop_v2__ === "function") {
      const raw = globalThis.__sqlite_get_prop_v2__("protection_addon", "world", "protecciones_db");
      const parsed = globalThis.__sqlite_read_json_v3__(raw, []);
      zones = Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {
    ready = false;
  }
  return {
    isOp: isPlayerOpSafe(player, PlayerPermissionLevel.Operator),
    spawn: getServerSpawnInfo(),
    spawnRadius: SPAWN_SAFE_RADIUS,
    protectionReady: ready,
    zones,
  };
}

function resolveClanKeyLive(playerOrName) {
  if (!playerOrName) return "";
  try {
    const rawClansDb = globalThis.__sqlite_get_prop_v2__?.("clans_addon", "world", "clans_db");
    const dbKey = resolveClanKeyByNameFromDb(
      typeof playerOrName === "string" ? playerOrName : playerOrName.name,
      rawClansDb,
      globalThis.__sqlite_get_prop_v2__
    );
    if (dbKey) return dbKey;
    if (typeof playerOrName === "object" && typeof playerOrName.getTags === "function") {
      for (const tag of playerOrName.getTags()) {
        if (tag.startsWith("clan:")) return tag.slice(5).trim().toLowerCase();
      }
    }
  } catch (e) {}
  return "";
}

function formatPermissionDenyReason(reason, isShop = true) {
  if (reason === "spawn") return "§cNo puedes colocar esto dentro del Spawn.";
  if (reason === "safezone" || reason === "community" || reason === "coliseum") {
    return "§cNo puedes colocar esto dentro de una zona administrativa o coliseo.";
  }
  if (reason === "foreign_claim") return "§cEse terreno protegido pertenece a otro jugador.";
  if (reason === "no_claim" && isShop) {
    return "§cLas Tiendas 3D solo pueden colocarse dentro de un terreno protegido tuyo o autorizado (§e/s:zona§c).";
  }
  if (reason === "bridge_syncing") return SYNCING_MSG;
  return "§cNo tienes permiso para colocar esto aquí.";
}

// === ECONOMIA ATOMICA (MONEY + TARJETA DE DEBITO CURRENCY_ADDON + OFFLINE) ===

function getMoneyObjective() {
  let obj = world.scoreboard.getObjective("money");
  if (!obj) {
    try { obj = world.scoreboard.addObjective("money", "§e$ Dinero"); } catch (e) {}
  }
  return obj;
}

function readMoneyScore(player) {
  const obj = getMoneyObjective();
  if (!obj || !Boolean(player?.isValid)) return 0;
  try {
    let val = 0;
    try { val = obj.getScore(player) ?? 0; } catch (e) { val = obj.getScore(player.name) ?? 0; }
    return Math.max(0, Math.min(MAX_SCOREBOARD_BALANCE, Math.floor(Number(val) || 0)));
  } catch (e) {
    return 0;
  }
}

function writeMoneyScore(player, amount) {
  const obj = getMoneyObjective();
  if (!obj || !Boolean(player?.isValid)) return false;
  const clean = Math.max(0, Math.min(MAX_SCOREBOARD_BALANCE, Math.floor(Number(amount) || 0)));
  try {
    try { obj.setScore(player, clean); } catch (e) { obj.setScore(player.name, clean); }
    return readMoneyScore(player) === clean;
  } catch (e) {
    return false;
  }
}

function notifyCurrencyTx(payload) {
  if (typeof system?.sendScriptEvent === "function") {
    try { system.sendScriptEvent("currency:sync_tx", JSON.stringify(payload)); } catch (e) {}
  }
}

function notifyCurrencyWealthPing(playerName) {
  const cleanName = String(playerName || "").trim();
  if (!cleanName) return;
  if (typeof system?.sendScriptEvent === "function") {
    try { system.sendScriptEvent("currency:wealth_ping", cleanName); } catch (e) {}
  }
}

function readLiveBankSavings(player) {
  try {
    const obj = world.scoreboard.getObjective("bank_savings");
    if (obj) {
      let val;
      try { val = obj.getScore(player); } catch (e) { try { val = obj.getScore(player.name); } catch (e2) {} }
      if (val !== undefined && val !== null && Number.isFinite(Number(val))) {
        return Math.max(0, Math.min(MAX_SCOREBOARD_BALANCE, Math.floor(Number(val))));
      }
    }
  } catch (e) {}
  return Math.max(0, Math.floor(Number(globalThis.__sqlite_get_prop_v2__?.("currency_addon", player, "bank_savings_v1") ?? 0)));
}

function writeLiveBankSavings(player, nextSavings) {
  const clean = Math.max(0, Math.min(MAX_SCOREBOARD_BALANCE, Math.floor(Number(nextSavings) || 0)));
  try {
    const obj = world.scoreboard.getObjective("bank_savings") || world.scoreboard.addObjective("bank_savings", "Bank Savings");
    if (obj) {
      try { obj.setScore(player, clean); } catch (e) { obj.setScore(player.name, clean); }
    }
  } catch (e) {}
  try {
    globalThis.__sqlite_set_prop_v2__?.("currency_addon", player, "bank_savings_v1", clean, { immediate: true });
  } catch (e) {}
}

function logBankTransaction(playerName, type, amount, details) {
  notifyCurrencyTx({
    action: "tx_log",
    playerName: String(playerName || ""),
    txType: String(type || "survival_world"),
    amount: Math.max(0, Math.floor(Number(amount) || 0)),
    details: String(details || ""),
  });
}

function getEffectiveBalance(player) {
  const cash = readMoneyScore(player);
  const debitOn = Boolean(globalThis.__sqlite_get_prop_v2__?.("currency_addon", player, "bank_debit_card_enabled_v1") ?? true);
  const savings = debitOn ? readLiveBankSavings(player) : 0;
  return { cash, savings, debitOn, maxSinglePayment: Math.max(cash, savings) };
}

function chargePlayerEconomy(player, cost, reason) {
  const rawNum = Number(cost);
  if (!Number.isSafeInteger(rawNum) || rawNum < 0) return { ok: false, reason: "invalid_amount" };
  const price = rawNum;
  if (price === 0) return { ok: true, method: "free" };
  const cash = readMoneyScore(player);
  if (cash >= price) {
    if (!writeMoneyScore(player, cash - price)) return { ok: false, reason: "scoreboard_write_failed" };
    logBankTransaction(player.name, "survival_world", price, reason);
    notifyCurrencyWealthPing(player.name);
    return { ok: true, method: "cash", before: cash, after: cash - price };
  }
  const debitOn = Boolean(globalThis.__sqlite_get_prop_v2__?.("currency_addon", player, "bank_debit_card_enabled_v1") ?? true);
  const savings = readLiveBankSavings(player);
  if (debitOn && savings >= price) {
    const nextSavings = savings - price;
    writeLiveBankSavings(player, nextSavings);
    notifyCurrencyTx({
      action: "debit_adjust",
      playerName: player.name,
      delta: -price,
      after: nextSavings,
      txType: "survival_world",
      details: `${reason} (Débito)`,
    });
    notifyCurrencyWealthPing(player.name);
    return { ok: true, method: "debit", before: savings, after: nextSavings };
  }
  return { ok: false, cash, savings };
}

function refundPlayerEconomy(player, amount, paymentResult) {
  const rawAmt = Number(amount);
  if (!Number.isSafeInteger(rawAmt) || rawAmt <= 0 || !paymentResult?.ok) return;
  const amt = rawAmt;
  if (paymentResult.method === "cash") {
    const cur = readMoneyScore(player);
    if (writeMoneyScore(player, cur + amt)) {
      notifyCurrencyWealthPing(player.name);
    }
  } else if (paymentResult.method === "debit") {
    const curSavings = readLiveBankSavings(player);
    const nextSav = curSavings + amt;
    writeLiveBankSavings(player, nextSav);
    notifyCurrencyTx({
      action: "debit_adjust",
      playerName: player.name,
      delta: amt,
      after: nextSav,
      txType: "reembolso_survival_world",
      details: "Reembolso automático a ahorros (Débito)",
    });
    notifyCurrencyWealthPing(player.name);
  }
}

function findOnlinePlayerByName(name) {
  const targetKey = normalizePlayerName(name);
  if (!targetKey) return null;
  for (const p of world.getAllPlayers()) {
    if (Boolean(p?.isValid) && normalizePlayerName(p.name) === targetKey) return p;
  }
  return null;
}

function creditOnlinePlayer(player, amount, reason) {
  const rawDelta = Number(amount);
  if (!Number.isSafeInteger(rawDelta) || rawDelta < 0) return false;
  const delta = rawDelta;
  if (delta <= 0) return true;
  if (!Boolean(player?.isValid)) return false;
  const curCash = readMoneyScore(player);
  if (curCash + delta <= MAX_SCOREBOARD_BALANCE && writeMoneyScore(player, curCash + delta)) {
    logBankTransaction(player.name, "ingreso_survival_world", delta, reason);
    notifyCurrencyWealthPing(player.name);
    return true;
  }
  // Fallback seguro a cuenta de ahorros si el scoreboard está lleno o no disponible
  try {
    const curSav = readLiveBankSavings(player);
    const nextSav = curSav + delta;
    if (nextSav > MAX_SCOREBOARD_BALANCE) return false;
    writeLiveBankSavings(player, nextSav);
    notifyCurrencyTx({
      action: "debit_adjust",
      playerName: player.name,
      delta,
      after: nextSav,
      txType: "ingreso_survival_world",
      details: `${reason} (Banco)`,
    });
    notifyCurrencyWealthPing(player.name);
    return true;
  } catch (e) {
    return false;
  }
}

// === PERSISTENCIA SQLITE V3 DE COLECCIONES ===

function loadShopsDb() {
  const raw = globalThis.__sqlite_get_prop_v2__?.(ADDON_ID, "world", SHOPS_DB_KEY);
  return normalizeShopsDb(raw);
}

function saveShopsDb(db, intentionalEmpty = false) {
  const clean = normalizeShopsDb(db);
  const empty = Object.keys(clean).length === 0;
  globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, "world", SHOPS_DB_KEY, clean, {
    immediate: true,
    intentional: Boolean(intentionalEmpty && empty),
  });
}

function loadWaystonesDb() {
  const raw = globalThis.__sqlite_get_prop_v2__?.(ADDON_ID, "world", WAYSTONES_DB_KEY);
  return normalizeWaystonesDb(raw);
}

function saveWaystonesDb(db, intentionalEmpty = false) {
  const clean = normalizeWaystonesDb(db);
  const empty = Object.keys(clean).length === 0;
  globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, "world", WAYSTONES_DB_KEY, clean, {
    immediate: true,
    intentional: Boolean(intentionalEmpty && empty),
  });
}

function loadKitchenStationsDb() {
  const raw = globalThis.__sqlite_get_prop_v2__?.(ADDON_ID, "world", KITCHEN_STATIONS_DB_KEY);
  return normalizeKitchenStationsDb(raw);
}

function saveKitchenStationsDb(db, intentionalEmpty = false) {
  const clean = normalizeKitchenStationsDb(db);
  const empty = Object.keys(clean).length === 0;
  globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, "world", KITCHEN_STATIONS_DB_KEY, clean, {
    immediate: true,
    intentional: Boolean(intentionalEmpty && empty),
  });
}

function loadPlayerCookStats(player) {
  const raw = globalThis.__sqlite_get_prop_v2__?.(ADDON_ID, player, KITCHEN_COOK_STATS_DB_KEY);
  const parsed = globalThis.__sqlite_read_json_v3__?.(raw, {}) || {};
  return {
    cookedDishes: Math.max(0, Math.floor(Number(parsed.cookedDishes) || 0)),
    cookXp: Math.max(0, Math.floor(Number(parsed.cookXp) || 0)),
  };
}

function savePlayerCookStats(player, stats) {
  const clean = {
    cookedDishes: Math.max(0, Math.floor(Number(stats?.cookedDishes) || 0)),
    cookXp: Math.max(0, Math.floor(Number(stats?.cookXp) || 0)),
  };
  globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, player, KITCHEN_COOK_STATS_DB_KEY, clean, {
    immediate: false,
  });
}

function loadOfflinePayoutsDb() {
  const raw = globalThis.__sqlite_get_prop_v2__?.(ADDON_ID, "world", OFFLINE_PAYOUTS_DB_KEY);
  return normalizeOfflinePayoutsDb(raw);
}

function saveOfflinePayoutsDb(db, intentionalEmpty = false) {
  const clean = normalizeOfflinePayoutsDb(db);
  const empty = Object.keys(clean).length === 0;
  globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, "world", OFFLINE_PAYOUTS_DB_KEY, clean, {
    immediate: true,
    intentional: Boolean(intentionalEmpty && empty),
  });
}

function payOwnerOrQueueOffline(ownerName, amount, sourceType, label, actorName) {
  const delta = Math.max(0, Math.floor(Number(amount) || 0));
  if (delta <= 0) return { online: true, queued: false };
  const onlineOwner = findOnlinePlayerByName(ownerName);
  if (onlineOwner && creditOnlinePlayer(onlineOwner, delta, `${sourceType}: ${label}`)) {
    try {
      const icon = sourceType === "waystone" ? "🧭" : "🏪";
      const verb = sourceType === "waystone" ? "Peaje de Waystone" : "Venta en Tienda";
      onlineOwner.sendMessage(`§a§l${icon} ${verb}: §f${cleanDisplayName(actorName)} pagó §e+$${delta.toLocaleString("en-US")} §7(${label})`);
      onlineOwner.onScreenDisplay?.setActionBar(`§a+${delta.toLocaleString("en-US")}$ §7(${label})`);
      onlineOwner.playSound("random.orb", { pitch: 1.25, volume: 0.55 });
    } catch (e) {}
    return { online: true, queued: false };
  }

  const curPayouts = loadOfflinePayoutsDb();
  const qRes = queueOfflinePayoutRecord(curPayouts, ownerName, {
    amount: delta,
    sourceType,
    label,
    actor: actorName,
    ts: Date.now(),
  });
  if (qRes.ok) {
    saveOfflinePayoutsDb(qRes.db, false);
    notifyCurrencyWealthPing(ownerName);
    return { online: false, queued: true };
  }
  return { online: false, queued: false };
}

function settleOfflinePayoutsForPlayer(player) {
  if (!Boolean(player?.isValid)) return false;
  if (!isAddonHydrated()) return false;
  const pKey = normalizePlayerName(player.name);
  if (!pKey || activePayoutSettlements.has(pKey)) return false;
  activePayoutSettlements.add(pKey);
  try {
    const db = loadOfflinePayoutsDb();
    const popRes = popOfflinePayoutsForPlayer(db, pKey);
    if (!popRes.found) return false;

    const credited = creditOnlinePlayer(player, popRes.totalAmount, `Liquidación offline (${popRes.opsCount} ops)`);
    if (!credited) return false;

    saveOfflinePayoutsDb(popRes.nextDb, popRes.isEmpty);
    notifyCurrencyWealthPing(player.name);
    try {
      player.playSound("fcx.sp.shop_register", { volume: 0.75, pitch: 1.05 });
    } catch (e) {}
    player.sendMessage(
      `§a§l💰 ¡Ventas/Peajes Offline! §fRecibiste §e+$${popRes.totalAmount.toLocaleString("en-US")} §7(${popRes.opsCount} operaciones)`
    );
    return true;
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "settleOfflinePayoutsForPlayer", category: "economy" });
    return false;
  } finally {
    activePayoutSettlements.delete(pKey);
  }
}

function settleAllOnlinePlayers() {
  if (!isAddonHydrated()) return;
  for (const p of world.getAllPlayers()) {
    settleOfflinePayoutsForPlayer(p);
  }
}

try {
  globalThis.__sqlite_on_hydrated_v3__?.(ADDON_ID, () => {
    system.runTimeout(settleAllOnlinePlayers, 10);
  });
} catch (e) {}

// === HELPERS DE INVENTARIO Y ENTIDADES 3D ===

function getContainer(player) {
  return player?.getComponent?.("minecraft:inventory")?.container || null;
}

function getMainhandItem(player) {
  try {
    return player?.getComponent?.("minecraft:equippable")?.getEquipment?.(EquipmentSlot.Mainhand) || null;
  } catch (e) {
    return null;
  }
}

function setMainhandItem(player, itemStack) {
  try {
    player?.getComponent?.("minecraft:equippable")?.setEquipment?.(EquipmentSlot.Mainhand, itemStack);
    return true;
  } catch (e) {
    return false;
  }
}

function getOffhandItem(player) {
  try {
    return player?.getComponent?.("minecraft:equippable")?.getEquipment?.(EquipmentSlot.Offhand) || null;
  } catch (e) {
    return null;
  }
}

function setOffhandItem(player, itemStack) {
  try {
    player?.getComponent?.("minecraft:equippable")?.setEquipment?.(EquipmentSlot.Offhand, itemStack);
    return true;
  } catch (e) {
    return false;
  }
}

function consumeOneItemFromPlayer(player, expectedTypeId) {
  const main = getMainhandItem(player);
  if (main && main.typeId === expectedTypeId) {
    if (main.amount <= 1) return setMainhandItem(player, undefined);
    const clone = main.clone();
    clone.amount -= 1;
    return setMainhandItem(player, clone);
  }
  const container = getContainer(player);
  if (!container) return false;
  for (let i = 0; i < container.size; i++) {
    const slot = container.getItem(i);
    if (!slot || slot.typeId !== expectedTypeId) continue;
    if (slot.amount <= 1) container.setItem(i, undefined);
    else {
      const clone = slot.clone();
      clone.amount -= 1;
      container.setItem(i, clone);
    }
    return true;
  }
  return false;
}

function canContainerFitStacks(container, stacks) {
  if (!container || !Array.isArray(stacks)) return false;
  if (stacks.length === 0) return true;
  const virtualSlots = [];
  for (let i = 0; i < container.size; i++) {
    const it = container.getItem(i);
    virtualSlots.push(it ? { item: it, amount: it.amount, max: Math.max(1, Number(it.maxAmount || 64)) } : null);
  }

  for (const incoming of stacks) {
    let rem = Math.max(1, Number(incoming.amount || 1));
    const incMax = Math.max(1, Number(incoming.maxAmount || 64));
    for (let i = 0; i < virtualSlots.length && rem > 0; i++) {
      const vs = virtualSlots[i];
      if (!vs) continue;
      if (vs.item.typeId === incoming.typeId && vs.amount < vs.max) {
        let stackable = false;
        try { stackable = Boolean(vs.item.isStackableWith?.(incoming)); } catch (e) {}
        if (stackable) {
          const add = Math.min(rem, vs.max - vs.amount);
          vs.amount += add;
          rem -= add;
        }
      }
    }
    for (let i = 0; i < virtualSlots.length && rem > 0; i++) {
      if (virtualSlots[i] === null) {
        const put = Math.min(rem, incMax);
        virtualSlots[i] = { item: incoming, amount: put, max: incMax };
        rem -= put;
      }
    }
    if (rem > 0) return false;
  }
  return true;
}

function spawnSurvivalPropEntity(dim, pos, yaw, variant, nameTag) {
  if (!dim || !pos) return null;
  try {
    const ent = dim.spawnEntity(PROP_ENTITY_ID, pos);
    if (!ent || !Boolean(ent.isValid)) return null;
    try { ent.triggerEvent(`fcx:set_var_${variant}`); } catch (e) {}
    try { ent.setRotation({ x: 0, y: Number(yaw || 0) }); } catch (e) {}
    try {
      if (ent.nameTag !== nameTag) ent.nameTag = nameTag;
    } catch (e) {}
    return ent;
  } catch (e) {
    ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "spawnSurvivalPropEntity", category: "runtime" });
    return null;
  }
}

function findNearbySurvivalProp(dim, pos, expectedEntityId = "") {
  if (expectedEntityId) {
    try {
      const direct = world.getEntity(expectedEntityId);
      if (direct && Boolean(direct.isValid) && direct.typeId === PROP_ENTITY_ID) return direct;
    } catch (e) {}
  }
  if (!dim || !pos) return null;
  try {
    const list = dim.getEntities({ type: PROP_ENTITY_ID, location: pos, maxDistance: 2.0 });
    return list.find((e) => Boolean(e?.isValid)) || null;
  } catch (e) {
    return null;
  }
}

function updatePropVisual(dim, pos, expectedEntityId, yaw, variant, nameTag) {
  const ent = findNearbySurvivalProp(dim, pos, expectedEntityId);
  if (!ent) return "";
  try { ent.triggerEvent(`fcx:set_var_${variant}`); } catch (e) {}
  try { ent.setRotation({ x: 0, y: Number(yaw || 0) }); } catch (e) {}
  try {
    if (ent.nameTag !== nameTag) ent.nameTag = nameTag;
  } catch (e) {}
  return String(ent.id || expectedEntityId || "");
}

function findShopByEntity(shopsDb, entity) {
  const eid = String(entity?.id || "");
  for (const s of Object.values(shopsDb)) {
    if (eid && s.entityId === eid) return s;
  }
  const loc = entity?.location;
  const dimId = entity?.dimension?.id;
  if (!loc || !dimId) return null;
  for (const s of Object.values(shopsDb)) {
    if (!matchDimensionId(s.dimension, dimId)) continue;
    if (Math.hypot(s.x - loc.x, s.z - loc.z) <= 1.25 && Math.abs(s.y - loc.y) <= 1.8) return s;
  }
  return null;
}

function findWaystoneByEntity(waysDb, entity) {
  const eid = String(entity?.id || "");
  for (const w of Object.values(waysDb)) {
    if (eid && w.entityId === eid) return w;
  }
  const loc = entity?.location;
  const dimId = entity?.dimension?.id;
  if (!loc || !dimId) return null;
  for (const w of Object.values(waysDb)) {
    if (!matchDimensionId(w.dimension, dimId)) continue;
    if (Math.hypot(w.x - loc.x, w.z - loc.z) <= 1.25 && Math.abs(w.y - loc.y) <= 1.8) return w;
  }
  return null;
}

function findKitchenByEntity(kitchenDb, entity) {
  const eid = String(entity?.id || "");
  for (const k of Object.values(kitchenDb)) {
    if (eid && k.entityId === eid) return k;
  }
  const loc = entity?.location;
  const dimId = entity?.dimension?.id;
  if (!loc || !dimId) return null;
  for (const k of Object.values(kitchenDb)) {
    if (!matchDimensionId(k.dimension, dimId)) continue;
    if (Math.hypot(k.x - loc.x, k.z - loc.z) <= 1.25 && Math.abs(k.y - loc.y) <= 1.8) return k;
  }
  return null;
}

function findNearestKitchenForPlayer(kitchenDb, player, maxDist = 6.0) {
  if (!player?.location || !player?.dimension?.id) return null;
  const pPos = player.location;
  const pDim = player.dimension.id;
  let best = null;
  let bestDist = maxDist;
  for (const k of Object.values(kitchenDb)) {
    if (!matchDimensionId(k.dimension, pDim)) continue;
    const d = Math.hypot(k.x - pPos.x, k.z - pPos.z);
    if (d <= bestDist && Math.abs(k.y - pPos.y) <= 3.5) {
      bestDist = d;
      best = k;
    }
  }
  return best;
}

function isPlacementSpaceClear(dim, basePos) {
  try {
    const b1 = dim.getBlock({ x: Math.floor(basePos.x), y: Math.floor(basePos.y), z: Math.floor(basePos.z) });
    const b2 = dim.getBlock({ x: Math.floor(basePos.x), y: Math.floor(basePos.y) + 1, z: Math.floor(basePos.z) });
    if (!b1 || !b2) return false;
    if (b1.isSolid || b2.isSolid) return false;
    const nearProps = dim.getEntities({ type: PROP_ENTITY_ID, location: basePos, maxDistance: 1.8 });
    if (nearProps.length > 0) return false;
    return true;
  } catch (e) {
    return false;
  }
}

// === MODULO 1: TIENDAS FISICAS 3D DE JUGADORES ===

function countPlayerShops(shopsDb, playerName) {
  const key = normalizePlayerName(playerName);
  return Object.values(shopsDb).filter((s) => normalizePlayerName(s.owner) === key).length;
}

function openCreateShopForm(player, dim, placePos, yaw) {
  if (!requireHydratedOrWarn(player)) return;
  const form = new ModalFormData()
    .title("§6§l🏪 Colocar Tienda 3D")
    .dropdown("Estilo del mostrador", ["Mostrador Clásico (Madera Roble)", "Mostrador Premium (Dorado)"], { defaultValueIndex: 0 })
    .textField("Precio por lote/venta ($)", "Ej. 100", { defaultValue: "100" })
    .textField("Cantidad por venta (1 - 64)", "Ej. 1", { defaultValue: "1" });

  safeOpenForm(player, form, (res) => {
    if (!requireHydratedOrWarn(player)) return;
    if (activePlacementPlayers.has(player.id)) return;
    activePlacementPlayers.add(player.id);
    try {
      const styleIdx = Math.floor(Number(res.formValues?.[0]) || 0);
      const variant = styleIdx === 1 ? PROP_VARIANTS.SHOP_GOLD : PROP_VARIANTS.SHOP_CLASSIC;
      const price = Math.max(1, Math.min(MAX_SHOP_PRICE, Math.floor(Number(res.formValues?.[1]) || 0)));
      const bundleSize = Math.max(1, Math.min(MAX_SHOP_BUNDLE_SIZE, Math.floor(Number(res.formValues?.[2]) || 0)));
      if (!Number.isFinite(price) || price < 1 || !Number.isFinite(bundleSize) || bundleSize < 1) {
        player.sendMessage("§c[Tienda 3D] §7Ingresa precio (>= $1) y lote (1–64) válidos.");
        return;
      }

      const shopsDb = loadShopsDb();
      const isOp = isPlayerOpSafe(player, PlayerPermissionLevel.Operator);
      if (!isOp && countPlayerShops(shopsDb, player.name) >= MAX_SHOPS_PER_PLAYER) {
        player.sendMessage(`§c[Tienda 3D] §7Alcanzaste el límite de §e${MAX_SHOPS_PER_PLAYER} §7tiendas activas.`);
        return;
      }
      const protCtx = getProtectionContext(player);
      const perm = evaluateShopPlacementPermission(player, placePos, dim.id, protCtx);
      if (!perm.allowed) {
        player.sendMessage(formatPermissionDenyReason(perm.reason, true));
        return;
      }
      if (!isPlacementSpaceClear(dim, placePos)) {
        player.sendMessage("§c[Tienda 3D] §7Necesitas 2 bloques libres de aire arriba del bloque elegido y sin otra estructura cerca.");
        return;
      }
      if (!consumeOneItemFromPlayer(player, "fcx:tienda_jugador")) {
        player.sendMessage("§c[Tienda 3D] §7Ya no llevas el Puesto de Tienda 3D en tu inventario.");
        return;
      }

      const shopId = `shop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const rec = {
        id: shopId,
        owner: normalizePlayerName(player.name),
        ownerDisplay: cleanDisplayName(player.name),
        variant,
        price,
        bundleSize,
        stock: 0,
        item: null,
        totalSoldUnits: 0,
        totalEarned: 0,
        dimension: dim.id,
        x: placePos.x,
        y: placePos.y,
        z: placePos.z,
        yaw,
        entityId: "",
        createdAt: Date.now(),
      };
      const tag = formatShopNameTag(rec);
      const ent = spawnSurvivalPropEntity(dim, placePos, yaw, variant, tag);
      if (!ent) {
        // Reembolsar item si spawn fallo
        const c = getContainer(player);
        try { c?.addItem(new ItemStack("fcx:tienda_jugador", 1)); } catch (e) {}
        player.sendMessage("§c[Tienda 3D] §7No se pudo invocar la entidad de tienda aquí.");
        return;
      }
      rec.entityId = String(ent.id || "");
      shopsDb[shopId] = rec;
      saveShopsDb(shopsDb, false);

      spawnSurvivalParticle(dim, "fcx:sp_shop_coin", placePos, [1.0, 0.85, 0.25]);
      try { player.playSound("fcx.sp.shop_register", { volume: 0.85, pitch: 1.0 }); } catch (e) {}
      player.sendMessage(`§a§l[Tienda 3D] §r§f¡Mostrador colocado! Toca la tienda para §aabastecer tu producto §7($${price.toLocaleString("en-US")} / x${bundleSize}).`);
    } finally {
      activePlacementPlayers.delete(player.id);
    }
  });
}

function openShopMenu(player, shopId) {
  if (!requireHydratedOrWarn(player)) return;
  const shopsDb = loadShopsDb();
  const shop = shopsDb[shopId];
  if (!shop) {
    player.sendMessage("§c[Tienda 3D] §7Esta tienda ya fue retirada.");
    return;
  }

  // Sincronizar entityId/nameTag perezosamente si se recargo el chunk
  const dim = getDimensionSafe(shop.dimension);
  const syncedEntId = updatePropVisual(dim, shop, shop.entityId, shop.yaw, shop.variant, formatShopNameTag(shop));
  if (syncedEntId && syncedEntId !== shop.entityId) {
    shop.entityId = syncedEntId;
    saveShopsDb(shopsDb, false);
  }

  const isOwner = normalizePlayerName(player.name) === normalizePlayerName(shop.owner);
  const isOp = isPlayerOpSafe(player, PlayerPermissionLevel.Operator);
  if (isOwner) {
    openShopOwnerMenu(player, shopId);
    return;
  }

  const availableLots = Math.floor(shop.stock / Math.max(1, shop.bundleSize));
  const itemDesc = shop.item ? formatShopItemLabel(shop.item) : "Sin producto configurado";
  const bal = getEffectiveBalance(player);
  const form = new ActionFormData()
    .title(`§6🏪 Tienda de ${shop.ownerDisplay}`)
    .body(
      `§7Producto: §f${itemDesc}\n` +
      `§7Precio por lote: §e$${shop.price.toLocaleString("en-US")} §7(x${shop.bundleSize} u.)\n` +
      `§7Stock disponible: ${availableLots > 0 ? `§a${shop.stock} u. (${availableLots} lotes)` : "§cAGOTADO"}\n` +
      `§7Tu efectivo: §a$${bal.cash.toLocaleString("en-US")} §8| §7Ahorros: §b$${bal.savings.toLocaleString("en-US")}`
    );

  const actions = [];
  if (shop.item && availableLots > 0) {
    form.button(`🛒 Comprar 1 lote (x${shop.bundleSize})\n§6$${shop.price.toLocaleString("en-US")}`);
    actions.push("buy1");
    if (availableLots > 1) {
      form.button(`📦 Comprar varios lotes\n§8Hasta ${availableLots} lote(s)`);
      actions.push("buyMulti");
    }
  } else {
    form.button("⏳ Tienda sin stock\n§7Vuelve más tarde");
    actions.push("noop");
  }
  if (isOp) {
    form.button("🛡️ [Admin] Administrar / Retirar Tienda");
    actions.push("admin");
  }
  form.button("Cerrar");

  safeOpenForm(player, form, (res) => {
    const act = actions[res.selection];
    if (act === "buy1") {
      executeShopPurchaseLive(player, shopId, 1);
    } else if (act === "buyMulti") {
      const freshShop = loadShopsDb()[shopId];
      if (!freshShop) return;
      const maxLots = Math.max(1, Math.min(32, Math.floor(freshShop.stock / freshShop.bundleSize)));
      const qForm = new ModalFormData()
        .title("🛒 Comprar Varios Lotes")
        .slider(`§7Lotes de §f${friendlyItemName(freshShop.item?.typeId)} x${freshShop.bundleSize} §e($${freshShop.price.toLocaleString("en-US")} c/u)`, 1, maxLots, { valueStep: 1, defaultValue: 1 });
      safeOpenForm(player, qForm, (qRes) => {
        const lots = Math.max(1, Math.min(maxLots, Math.floor(Number(qRes.formValues?.[0]) || 1)));
        executeShopPurchaseLive(player, shopId, lots);
      });
    } else if (act === "admin") {
      openShopOwnerMenu(player, shopId);
    }
  });
}

function executeShopPurchaseLive(player, shopId, lotsCount) {
  if (!requireHydratedOrWarn(player)) return;
  if (activeShopLocks.has(shopId)) {
    player.sendMessage("§e[Tienda 3D] §7Otra transacción está en curso, intenta en un instante.");
    return;
  }
  activeShopLocks.add(shopId);
  try {
    const shopsDb = loadShopsDb();
    const payoutsDb = loadOfflinePayoutsDb();
    const container = getContainer(player);
    if (!container) return;

    let lastPay = null;
    const res = executeShopPurchasePure({
      shopsDb,
      payoutsDb,
      shopId,
      lotsCount,
      buyerName: player.name,
      getBuyerBalance: () => getEffectiveBalance(player).maxSinglePayment,
      chargeBuyer: (cost, reason) => {
        lastPay = chargePlayerEconomy(player, cost, reason);
        return lastPay;
      },
      refundBuyer: (cost, pay) => refundPlayerEconomy(player, cost, pay || lastPay),
      canBuyerFit: (tpl, qty) => {
        const stacks = buildItemStacksFromTemplate(tpl, qty, ItemStack, EnchantmentTypes);
        return stacks.length > 0 && canContainerFitStacks(container, stacks);
      },
      giveItemsToBuyer: (tpl, qty) => {
        const stacks = buildItemStacksFromTemplate(tpl, qty, ItemStack, EnchantmentTypes);
        if (stacks.length === 0 || !canContainerFitStacks(container, stacks)) return false;
        for (const st of stacks) {
          const left = container.addItem(st);
          if (left && left.amount > 0) return false;
        }
        return true;
      },
      creditOnlineOwner: (ownerName, amount, nextShop, totalQty, buyerName) => {
        const onlineOwner = findOnlinePlayerByName(ownerName);
        if (!onlineOwner) return false;
        const ok = creditOnlinePlayer(onlineOwner, amount, `Venta tienda: ${friendlyItemName(nextShop.item.typeId)} x${totalQty}`);
        if (ok) {
          try {
            onlineOwner.sendMessage(
              `§a§l🏪 ¡Venta realizada! §f${cleanDisplayName(buyerName)} compró §e${friendlyItemName(nextShop.item.typeId)} x${totalQty} §7(§a+$${amount.toLocaleString("en-US")}§7)`
            );
            onlineOwner.onScreenDisplay?.setActionBar(`§a+$${amount.toLocaleString("en-US")} §7venta en tu Tienda 3D`);
            onlineOwner.playSound("fcx.sp.shop_register", { volume: 0.65, pitch: 1.15 });
          } catch (e) {}
        }
        return ok;
      },
    });

    if (!res.ok) {
      if (res.reason === "insufficient_stock") {
        player.sendMessage(`§c[Tienda 3D] §7Stock insuficiente (lotes disponibles: ${res.availableLots}).`);
      } else if (res.reason === "insufficient_funds" || res.reason === "payment_failed") {
        player.sendMessage(`§c[Tienda 3D] §7Saldo insuficiente. Necesitas §e$${(res.required || 0).toLocaleString("en-US")}§7.`);
      } else if (res.reason === "inventory_full") {
        player.sendMessage("§c[Tienda 3D] §7No tienes espacio libre en tu inventario para recibir la compra.");
      } else if (res.reason === "self_buy_not_allowed") {
        player.sendMessage("§e[Tienda 3D] §7No puedes comprar en tu propia tienda.");
      } else {
        player.sendMessage("§c[Tienda 3D] §7La tienda no está disponible en este momento.");
      }
      return;
    }

    saveShopsDb(res.shopsDb, false);
    if (!res.paidOnline) {
      saveOfflinePayoutsDb(res.payoutsDb, false);
    }

    const dim = getDimensionSafe(res.shop.dimension);
    updatePropVisual(dim, res.shop, res.shop.entityId, res.shop.yaw, res.shop.variant, formatShopNameTag(res.shop));
    spawnSurvivalParticle(dim, "fcx:sp_shop_coin", res.shop, [1.0, 0.85, 0.25]);
    try { player.playSound("fcx.sp.shop_register", { volume: 0.9, pitch: 1.0 }); } catch (e) {}
    player.sendMessage(
      `§a§l[Tienda 3D] §r§fCompraste §e${friendlyItemName(res.shop.item.typeId)} x${res.totalQty} §fpor §6$${res.totalCost.toLocaleString("en-US")}§f!`
    );
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "executeShopPurchaseLive", category: "economy" });
  } finally {
    activeShopLocks.delete(shopId);
  }
}

function openShopOwnerMenu(player, shopId) {
  if (!requireHydratedOrWarn(player)) return;
  const shopsDb = loadShopsDb();
  const shop = shopsDb[shopId];
  if (!shop) return;

  const isOwner = normalizePlayerName(player.name) === normalizePlayerName(shop.owner);
  const isOp = isPlayerOpSafe(player, PlayerPermissionLevel.Operator);
  if (!isOwner && !isOp) return;

  const itemDesc = shop.item ? formatShopItemLabel(shop.item) : "Sin producto asignado";
  const nextStyleLabel = shop.variant === PROP_VARIANTS.SHOP_GOLD ? "Clásico (Madera)" : "Premium (Dorado)";
  const form = new ActionFormData()
    .title(`§6⚙️ Gestionar Tienda 3D`)
    .body(
      `§7Dueño: §f${shop.ownerDisplay}\n` +
      `§7Producto: §b${itemDesc}\n` +
      `§7Precio: §e$${shop.price.toLocaleString("en-US")} §7por lote §f(x${shop.bundleSize})\n` +
      `§7Stock actual: §a${shop.stock} / ${MAX_SHOP_STOCK}\n` +
      `§7Ventas acumuladas: §e${shop.totalSoldUnits} u. §7(§a$${shop.totalEarned.toLocaleString("en-US")}§7)`
    )
    .button("📦 Abastecer producto\n§8Depositar desde tu inventario")
    .button(`💵 Cambiar precio y lote\n§8Actual: $${shop.price} / x${shop.bundleSize}`)
    .button(`🎨 Cambiar aspecto\n§8Cambiar a ${nextStyleLabel}`)
    .button(`📤 Retirar stock sobrante\n§8${shop.stock} unidad(es) en tienda`)
    .button("🗑️ Recoger tienda\n§cDevuelve stock sobrante + Mostrador 3D");

  safeOpenForm(player, form, (res) => {
    if (res.selection === 0) openShopRestockMenu(player, shopId);
    else if (res.selection === 1) openShopEditPriceMenu(player, shopId);
    else if (res.selection === 2) toggleShopVisualStyle(player, shopId);
    else if (res.selection === 3) openShopWithdrawStockMenu(player, shopId);
    else if (res.selection === 4) collectShopAndRefund(player, shopId);
  });
}

function openShopRestockMenu(player, shopId) {
  if (!requireHydratedOrWarn(player)) return;
  const shop = loadShopsDb()[shopId];
  if (!shop) return;
  const container = getContainer(player);
  if (!container) return;

  const entries = [];
  const offhand = getOffhandItem(player);
  if (offhand) entries.push({ slotIndex: -2, item: offhand, prefix: "§b[Mano Sec.] " });
  for (let i = 0; i < container.size; i++) {
    const it = container.getItem(i);
    if (it) entries.push({ slotIndex: i, item: it, prefix: "" });
  }
  if (entries.length === 0) {
    player.sendMessage("§e[Tienda 3D] §7No tienes ítems en tu inventario para abastecer.");
    return;
  }

  const form = new ActionFormData()
    .title("📦 Abastecer Tienda 3D")
    .body(
      shop.item
        ? `§7Producto fijado: §b${formatShopItemLabel(shop.item)}\n§8Solo se aceptan ítems idénticos para no mezclar stacks.`
        : "§7Elige el producto que venderá esta tienda:"
    );

  const curSig = shop.item ? itemSignature(shop.item) : "";
  for (const e of entries) {
    const ser = serializeShopItem(e.item);
    let badge = `§ex${e.item.amount}`;
    if (!ser.ok) badge = "§c[Bloqueado]";
    else if (curSig && itemSignature(ser.template) !== curSig) badge = "§8[Distinto]";
    const label = e.item.nameTag || friendlyItemName(e.item.typeId);
    form.button(`${e.prefix}§f${label} ${badge}`);
  }
  form.button("⬅ Volver");

  safeOpenForm(player, form, (res) => {
    if (res.selection >= entries.length) {
      openShopOwnerMenu(player, shopId);
      return;
    }
    const chosen = entries[res.selection];
    if (isForbiddenShopItemId(chosen.item.typeId)) {
      player.sendMessage("§c[Tienda 3D] §7Ítems con sub-inventario (shulkers, bundles, mochilas o libros escritos) están bloqueados por seguridad.");
      return;
    }
    const ser = serializeShopItem(chosen.item);
    if (!ser.ok) {
      player.sendMessage(
        ser.reason === "arena_kit_item"
          ? "§c[Tienda 3D] §7Los ítems temporales de la Arena PvP (§8[Arena Pirotecnia]§7) no pueden venderse."
          : "§c[Tienda 3D] §7Ese ítem no puede venderse en tiendas."
      );
      return;
    }
    if (curSig && itemSignature(ser.template) !== curSig) {
      player.sendMessage("§c[Tienda 3D] §7Esta tienda ya vende otro producto. Retira todo el stock y recógela si quieres vender otro ítem.");
      return;
    }
    if (chosen.item.amount === 1) {
      executeShopRestock(player, shopId, chosen.slotIndex, chosen.item, 1);
      return;
    }
    const qtyForm = new ModalFormData()
      .title("📦 Cantidad a Abastecer")
      .slider(`§7${friendlyItemName(chosen.item.typeId)} (Tienes ${chosen.item.amount})`, 1, chosen.item.amount, { valueStep: 1, defaultValue: chosen.item.amount });
    safeOpenForm(player, qtyForm, (qRes) => {
      const qty = Math.max(1, Math.min(chosen.item.amount, Math.floor(Number(qRes.formValues?.[0]) || chosen.item.amount)));
      executeShopRestock(player, shopId, chosen.slotIndex, chosen.item, qty);
    });
  });
}

function executeShopRestock(player, shopId, slotIndex, expectedItem, qty) {
  if (!requireHydratedOrWarn(player)) return;
  if (activeShopLocks.has(shopId)) return;
  activeShopLocks.add(shopId);
  try {
    const shopsDb = loadShopsDb();
    const shop = shopsDb[shopId];
    if (!shop) return;
    const container = getContainer(player);
    const liveItem = slotIndex === -2 ? getOffhandItem(player) : container?.getItem(slotIndex);
    if (!liveItem || liveItem.typeId !== expectedItem.typeId || liveItem.amount < qty) {
      player.sendMessage("§c[Tienda 3D] §7El ítem ya no está en esa ranura.");
      return;
    }
    const ser = serializeShopItem(liveItem);
    if (!ser.ok) {
      player.sendMessage(
        ser.reason === "arena_kit_item"
          ? "§c[Tienda 3D] §7Los ítems temporales de la Arena PvP (§8[Arena Pirotecnia]§7) no pueden venderse."
          : "§c[Tienda 3D] §7Ese ítem no está permitido en tiendas."
      );
      return;
    }
    if (shop.item && itemSignature(shop.item) !== itemSignature(ser.template)) {
      player.sendMessage("§c[Tienda 3D] §7El ítem no coincide con el producto configurado.");
      return;
    }
    if (shop.stock + qty > MAX_SHOP_STOCK) {
      player.sendMessage(`§c[Tienda 3D] §7Stock máximo alcanzado (${MAX_SHOP_STOCK} u.).`);
      return;
    }

    // Descontar del inventario antes de guardar
    const rem = liveItem.amount - qty;
    if (slotIndex === -2) {
      setOffhandItem(player, rem > 0 ? (() => { const c = liveItem.clone(); c.amount = rem; return c; })() : undefined);
    } else if (rem <= 0) {
      container.setItem(slotIndex, undefined);
    } else {
      const next = liveItem.clone();
      next.amount = rem;
      container.setItem(slotIndex, next);
    }

    if (!shop.item) shop.item = ser.template;
    shop.stock += qty;
    saveShopsDb(shopsDb, false);
    const dim = getDimensionSafe(shop.dimension);
    updatePropVisual(dim, shop, shop.entityId, shop.yaw, shop.variant, formatShopNameTag(shop));
    player.playSound("random.pop", { pitch: 1.15, volume: 0.75 });
    player.sendMessage(`§a[Tienda 3D] §fAbastecido §e${friendlyItemName(shop.item.typeId)} x${qty} §7(Stock total: §a${shop.stock}§7).`);
    openShopOwnerMenu(player, shopId);
  } finally {
    activeShopLocks.delete(shopId);
  }
}

function openShopEditPriceMenu(player, shopId) {
  if (!requireHydratedOrWarn(player)) return;
  const shop = loadShopsDb()[shopId];
  if (!shop) return;
  const form = new ModalFormData()
    .title("💵 Configurar Precio y Lote")
    .textField("Precio por lote ($)", String(shop.price), { defaultValue: String(shop.price) })
    .textField("Cantidad por venta (1 - 64)", String(shop.bundleSize), { defaultValue: String(shop.bundleSize) });

  safeOpenForm(player, form, (res) => {
    if (!requireHydratedOrWarn(player) || activeShopLocks.has(shopId)) return;
    activeShopLocks.add(shopId);
    try {
      const shopsDb = loadShopsDb();
      const fresh = shopsDb[shopId];
      if (!fresh) return;
      const price = Math.max(1, Math.min(MAX_SHOP_PRICE, Math.floor(Number(res.formValues?.[0]) || 0)));
      const bundle = Math.max(1, Math.min(MAX_SHOP_BUNDLE_SIZE, Math.floor(Number(res.formValues?.[1]) || 0)));
      if (!Number.isFinite(price) || price < 1 || !Number.isFinite(bundle) || bundle < 1) {
        player.sendMessage("§c[Tienda 3D] §7Valores inválidos.");
        return;
      }
      fresh.price = price;
      fresh.bundleSize = bundle;
      saveShopsDb(shopsDb, false);
      const dim = getDimensionSafe(fresh.dimension);
      updatePropVisual(dim, fresh, fresh.entityId, fresh.yaw, fresh.variant, formatShopNameTag(fresh));
      player.sendMessage(`§a[Tienda 3D] §fNuevo precio: §e$${price.toLocaleString("en-US")} §7por lote de §fx${bundle}§7.`);
      openShopOwnerMenu(player, shopId);
    } finally {
      activeShopLocks.delete(shopId);
    }
  });
}

function toggleShopVisualStyle(player, shopId) {
  if (!requireHydratedOrWarn(player) || activeShopLocks.has(shopId)) return;
  activeShopLocks.add(shopId);
  try {
    const shopsDb = loadShopsDb();
    const shop = shopsDb[shopId];
    if (!shop) return;
    shop.variant = shop.variant === PROP_VARIANTS.SHOP_GOLD
      ? PROP_VARIANTS.SHOP_CLASSIC
      : PROP_VARIANTS.SHOP_GOLD;
    saveShopsDb(shopsDb, false);
    const dim = getDimensionSafe(shop.dimension);
    const nextEntId = updatePropVisual(dim, shop, shop.entityId, shop.yaw, shop.variant, formatShopNameTag(shop));
    if (nextEntId && nextEntId !== shop.entityId) {
      shop.entityId = nextEntId;
      saveShopsDb(shopsDb, false);
    }
    player.playSound("random.click", { pitch: 1.15, volume: 0.7 });
    player.sendMessage(`§a[Tienda 3D] §fAspecto actualizado a §e${shop.variant === PROP_VARIANTS.SHOP_GOLD ? "Premium Dorado" : "Clásico Madera"}§f.`);
    openShopOwnerMenu(player, shopId);
  } finally {
    activeShopLocks.delete(shopId);
  }
}

function openShopWithdrawStockMenu(player, shopId) {
  if (!requireHydratedOrWarn(player)) return;
  const shop = loadShopsDb()[shopId];
  if (!shop || !shop.item || shop.stock <= 0) {
    player.sendMessage("§e[Tienda 3D] §7Esta tienda no tiene stock para retirar.");
    return;
  }
  const maxPull = Math.min(shop.stock, Math.max(1, shop.item.maxAmount || 64) * 9);
  const form = new ModalFormData()
    .title("📤 Retirar Stock")
    .slider(`§7Stock disponible: §a${shop.stock} §f${friendlyItemName(shop.item.typeId)}`, 1, maxPull, { valueStep: 1, defaultValue: Math.min(shop.stock, 64) });

  safeOpenForm(player, form, (res) => {
    if (!requireHydratedOrWarn(player) || activeShopLocks.has(shopId)) return;
    activeShopLocks.add(shopId);
    try {
      const shopsDb = loadShopsDb();
      const fresh = shopsDb[shopId];
      if (!fresh || !fresh.item || fresh.stock <= 0) return;
      const qty = Math.max(1, Math.min(fresh.stock, Math.floor(Number(res.formValues?.[0]) || 1)));
      const container = getContainer(player);
      const stacks = buildItemStacksFromTemplate(fresh.item, qty, ItemStack, EnchantmentTypes);
      if (!container || stacks.length === 0 || !canContainerFitStacks(container, stacks)) {
        player.sendMessage("§c[Tienda 3D] §7No tienes suficiente espacio libre en tu inventario.");
        return;
      }
      fresh.stock -= qty;
      saveShopsDb(shopsDb, false);
      for (const st of stacks) container.addItem(st);
      const dim = getDimensionSafe(fresh.dimension);
      updatePropVisual(dim, fresh, fresh.entityId, fresh.yaw, fresh.variant, formatShopNameTag(fresh));
      player.playSound("random.pop", { pitch: 0.9, volume: 0.75 });
      player.sendMessage(`§a[Tienda 3D] §fRetiraste §e${friendlyItemName(fresh.item.typeId)} x${qty}§f.`);
    } finally {
      activeShopLocks.delete(shopId);
    }
  });
}

function collectShopAndRefund(player, shopId) {
  if (!requireHydratedOrWarn(player) || activeShopLocks.has(shopId)) return;
  activeShopLocks.add(shopId);
  try {
    const shopsDb = loadShopsDb();
    const shop = shopsDb[shopId];
    if (!shop) return;
    const container = getContainer(player);
    if (!container) return;

    const stacks = [];
    if (shop.item && shop.stock > 0) {
      stacks.push(...buildItemStacksFromTemplate(shop.item, shop.stock, ItemStack, EnchantmentTypes));
    }
    stacks.push(new ItemStack("fcx:tienda_jugador", 1));

    if (!canContainerFitStacks(container, stacks)) {
      player.sendMessage("§c[Tienda 3D] §7Libera espacio en tu inventario (o retira el stock antes) para recoger la tienda completa sin perder ítems.");
      return;
    }

    const dim = getDimensionSafe(shop.dimension);
    const prop = findNearbySurvivalProp(dim, shop, shop.entityId);
    delete shopsDb[shopId];
    saveShopsDb(shopsDb, Object.keys(shopsDb).length === 0);
    if (prop) {
      try { prop.remove(); } catch (e) {}
    }
    for (const st of stacks) container.addItem(st);

    player.playSound("random.pop", { pitch: 0.85, volume: 0.8 });
    player.sendMessage(`§a[Tienda 3D] §fTienda recogida junto con §e${shop.stock} §fítem(s) de stock restante.`);
  } finally {
    activeShopLocks.delete(shopId);
  }
}

function openMyShopsCommandMenu(player) {
  if (!requireHydratedOrWarn(player)) return;
  const pKey = normalizePlayerName(player.name);
  const shopsDb = loadShopsDb();
  const mine = Object.values(shopsDb).filter((s) => normalizePlayerName(s.owner) === pKey);
  const payouts = loadOfflinePayoutsDb()[pKey];

  const form = new ActionFormData()
    .title("§6🏪 Mis Tiendas Físicas 3D")
    .body(
      `§7Tiendas activas: §e${mine.length} / ${MAX_SHOPS_PER_PLAYER}\n` +
      `§7Ganancias offline pendientes: §a$${(payouts?.totalAmount || 0).toLocaleString("en-US")}\n\n` +
      (mine.length === 0
        ? "§7No tienes tiendas activas. Craftea o compra §ePuesto de Tienda 3D §7y colócalo dentro de tu terreno protegido."
        : "§7Selecciona una tienda para ver su ubicación o reparar su modelo 3D:")
    );

  if (payouts?.totalAmount > 0) {
    form.button(`💰 Cobrar ganancias offline ($${payouts.totalAmount.toLocaleString("en-US")})`);
  }
  for (const s of mine) {
    const label = s.item ? friendlyItemName(s.item.typeId) : "Sin producto";
    form.button(
      `§f${label} §7(${formatDimShort(s.dimension)} ${Math.floor(s.x)},${Math.floor(s.y)},${Math.floor(s.z)})\n` +
      `§e$${s.price}/x${s.bundleSize} §8| §aStock ${s.stock} §8| §bVendidos ${s.totalSoldUnits}`
    );
  }
  form.button("Cerrar");

  safeOpenForm(player, form, (res) => {
    let idx = res.selection;
    if (payouts?.totalAmount > 0) {
      if (idx === 0) {
        settleOfflinePayoutsForPlayer(player);
        return;
      }
      idx -= 1;
    }
    const chosen = mine[idx];
    if (!chosen) return;

    const detail = new ActionFormData()
      .title("🏪 Detalle de Tienda 3D")
      .body(
        `§7Dimensión: §f${formatDimShort(chosen.dimension)}\n` +
        `§7Coordenadas: §e${Math.floor(chosen.x)}, ${Math.floor(chosen.y)}, ${Math.floor(chosen.z)}\n` +
        `§7Producto: §b${chosen.item ? formatShopItemLabel(chosen.item) : "Sin producto"}\n` +
        `§7Stock: §a${chosen.stock} §8| §7Total ganado: §e$${chosen.totalEarned.toLocaleString("en-US")}`
      )
      .button("🔧 Reparar / Reinvocar Prop 3D\n§8(Si estás dentro de 48 bloques)")
      .button("⬅ Volver");

    safeOpenForm(player, detail, (dRes) => {
      if (dRes.selection === 1) {
        openMyShopsCommandMenu(player);
        return;
      }
      if (!matchDimensionId(player.dimension.id, chosen.dimension) ||
          Math.hypot(player.location.x - chosen.x, player.location.z - chosen.z) > 48) {
        player.sendMessage("§e[Tienda 3D] §7Acércate a menos de 48 bloques de la tienda para reparar su modelo 3D.");
        return;
      }
      const dim = getDimensionSafe(chosen.dimension);
      let ent = findNearbySurvivalProp(dim, chosen, chosen.entityId);
      if (!ent) {
        ent = spawnSurvivalPropEntity(dim, { x: chosen.x, y: chosen.y, z: chosen.z }, chosen.yaw, chosen.variant, formatShopNameTag(chosen));
      } else {
        updatePropVisual(dim, chosen, chosen.entityId, chosen.yaw, chosen.variant, formatShopNameTag(chosen));
      }
      if (ent) {
        const freshDb = loadShopsDb();
        if (freshDb[chosen.id]) {
          freshDb[chosen.id].entityId = String(ent.id || "");
          saveShopsDb(freshDb, false);
        }
        player.sendMessage("§a[Tienda 3D] §fModelo 3D verificado/reinvocado correctamente.");
      }
    });
  });
}

// === MODULO 2: RED DE OBELISCOS / WAYSTONES 3D ===

function countPlayerWaystones(waysDb, playerName) {
  const key = normalizePlayerName(playerName);
  return Object.values(waysDb).filter((w) => normalizePlayerName(w.owner) === key).length;
}

function openCreateWaystoneForm(player, dim, placePos, yaw) {
  if (!requireHydratedOrWarn(player)) return;
  const form = new ModalFormData()
    .title("§b§l✦ Consagrar Waystone 3D")
    .textField("Nombre del Obelisco (3 - 24 letras)", "Ej. Base Norte", { defaultValue: `Obelisco de ${cleanDisplayName(player.name).slice(0, 11)}` })
    .dropdown("Estilo del Obelisco", ["Piedra Rúnica Cian (v2)", "Obsidiana Dorada (v3)"], { defaultValueIndex: 0 })
    .dropdown("Nivel de Acceso", ["Privado (solo tú)", "Solo Clan", "Público (todos)"], { defaultValueIndex: 0 })
    .textField("Peaje público ($0 - $500, si es Público)", "0", { defaultValue: "0" });

  safeOpenForm(player, form, (res) => {
    if (!requireHydratedOrWarn(player)) return;
    if (activePlacementPlayers.has(player.id)) return;
    activePlacementPlayers.add(player.id);
    try {
      const name = sanitizeWaystoneName(res.formValues?.[0]);
      if (name.length < 3) {
        player.sendMessage("§c[Waystone] §7El nombre debe tener al menos 3 caracteres.");
        return;
      }
      const styleIdx = Math.floor(Number(res.formValues?.[1]) || 0);
      const variant = styleIdx === 1 ? PROP_VARIANTS.WAYSTONE_OBSIDIAN : PROP_VARIANTS.WAYSTONE_STONE;
      const accIdx = Math.floor(Number(res.formValues?.[2]) || 0);
      const access = accIdx === 2
        ? WAYSTONE_ACCESS.PUBLIC
        : (accIdx === 1 ? WAYSTONE_ACCESS.CLAN : WAYSTONE_ACCESS.PRIVATE);
      const toll = access === WAYSTONE_ACCESS.PUBLIC
        ? Math.max(0, Math.min(MAX_WAYSTONE_TOLL, Math.floor(Number(res.formValues?.[3]) || 0)))
        : 0;

      const waysDb = loadWaystonesDb();
      const isOp = isPlayerOpSafe(player, PlayerPermissionLevel.Operator);
      if (!isOp && countPlayerWaystones(waysDb, player.name) >= MAX_WAYSTONES_PER_PLAYER) {
        player.sendMessage(`§c[Waystone] §7Alcanzaste el límite de §b${MAX_WAYSTONES_PER_PLAYER} §7Obeliscos Waystone.`);
        return;
      }

      const protCtx = getProtectionContext(player);
      const perm = evaluateWaystonePlacementPermission(player, placePos, dim.id, protCtx);
      if (!perm.allowed) {
        player.sendMessage(formatPermissionDenyReason(perm.reason, false));
        return;
      }
      if (!isPlacementSpaceClear(dim, placePos)) {
        player.sendMessage("§c[Waystone] §7Necesitas 2 bloques libres de aire arriba y sin otro prop encima.");
        return;
      }
      if (!consumeOneItemFromPlayer(player, "fcx:obelisco_waystone")) {
        player.sendMessage("§c[Waystone] §7Ya no llevas el Obelisco Waystone 3D en tu inventario.");
        return;
      }

      const wId = `ws_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const rec = {
        id: wId,
        name,
        owner: normalizePlayerName(player.name),
        ownerDisplay: cleanDisplayName(player.name),
        clanKey: resolveClanKeyLive(player),
        variant,
        access,
        toll,
        dimension: dim.id,
        x: placePos.x,
        y: placePos.y,
        z: placePos.z,
        yaw,
        entityId: "",
        usesCount: 0,
        createdAt: Date.now(),
      };

      const ent = spawnSurvivalPropEntity(dim, placePos, yaw, variant, formatWaystoneNameTag(rec));
      if (!ent) {
        try { getContainer(player)?.addItem(new ItemStack("fcx:obelisco_waystone", 1)); } catch (e) {}
        player.sendMessage("§c[Waystone] §7No se pudo invocar el Obelisco aquí.");
        return;
      }
      rec.entityId = String(ent.id || "");
      waysDb[wId] = rec;
      saveWaystonesDb(waysDb, false);

      spawnSurvivalParticle(dim, "fcx:sp_waystone_warp", placePos, variant === PROP_VARIANTS.WAYSTONE_OBSIDIAN ? [0.85, 0.42, 1.0] : [0.22, 0.92, 0.96]);
      try { player.playSound("fcx.sp.waystone_activate", { volume: 0.95, pitch: 1.0 }); } catch (e) {}
      player.sendMessage(`§b§l[Waystone] §r§f¡Obelisco §b✦ ${name} §fconsagrado! [${formatWaystoneAccessBadge(rec)}§f]`);
    } finally {
      activePlacementPlayers.delete(player.id);
    }
  });
}

function getAccessibleWaystonesForPlayer(waysDb, player, excludeId = "") {
  const isOp = isPlayerOpSafe(player, PlayerPermissionLevel.Operator);
  const clanResolver = (target) => resolveClanKeyLive(target);
  const pPos = player.location;
  const pDim = player.dimension.id;

  const list = [];
  for (const w of Object.values(waysDb)) {
    if (excludeId && w.id === excludeId) continue;
    if (!canAccessWaystone(w, player.name, clanResolver, isOp)) continue;
    const sameDim = matchDimensionId(pDim, w.dimension);
    const dist = sameDim ? Math.round(Math.hypot(pPos.x - w.x, pPos.z - w.z)) : null;
    const isOwn = normalizePlayerName(w.owner) === normalizePlayerName(player.name);
    list.push({ waystone: w, sameDim, dist, isOwn });
  }
  list.sort((a, b) => {
    if (a.isOwn !== b.isOwn) return a.isOwn ? -1 : 1;
    if (a.sameDim !== b.sameDim) return a.sameDim ? -1 : 1;
    if (a.dist !== null && b.dist !== null) return a.dist - b.dist;
    return a.waystone.name.localeCompare(b.waystone.name);
  });
  return list;
}

function isPlayerInPvpCombat(player) {
  return Date.now() < Number(pvpCombatUntil.get(player?.id) || 0);
}

function executeWaystoneTeleport(player, waystoneId) {
  if (!requireHydratedOrWarn(player)) return;
  if (isPlayerInPvpCombat(player)) {
    player.sendMessage("§c[Waystone] §7No puedes viajar por Waystone mientras estás en combate PvP.");
    return;
  }

  const now = Date.now();
  const cdUntil = Number(waystoneTravelCooldowns.get(player.id) || 0);
  if (now < cdUntil) {
    const secs = Math.max(1, Math.ceil((cdUntil - now) / 1000));
    player.sendMessage(`§e[Waystone] §7Espera §b${secs}s §7antes de usar otro Waystone.`);
    return;
  }

  const waysDb = loadWaystonesDb();
  const w = waysDb[waystoneId];
  if (!w) {
    player.sendMessage("§c[Waystone] §7Ese Obelisco ya no existe.");
    return;
  }

  const isOp = isPlayerOpSafe(player, PlayerPermissionLevel.Operator);
  const clanResolver = (target) => resolveClanKeyLive(target);
  if (!canAccessWaystone(w, player.name, clanResolver, isOp)) {
    player.sendMessage("§c[Waystone] §7No tienes permiso para usar ese Obelisco.");
    return;
  }

  const isOwner = normalizePlayerName(player.name) === normalizePlayerName(w.owner);
  const toll = (w.access === WAYSTONE_ACCESS.PUBLIC && !isOwner) ? Math.max(0, w.toll) : 0;

  let payRes = { ok: true, method: "free" };
  if (toll > 0) {
    payRes = chargePlayerEconomy(player, toll, `Peaje Waystone ${w.name}`);
    if (!payRes.ok) {
      player.sendMessage(`§c[Waystone] §7Saldo insuficiente para pagar el peaje de §e$${toll}§7.`);
      return;
    }
  }

  const targetDim = getDimensionSafe(w.dimension);
  const getBlockSafe = (pos) => {
    try {
      const b = targetDim.getBlock(pos);
      if (!b) return null;
      const tid = String(b.typeId || "");
      const hazardous = tid.includes("lava") || tid.includes("fire") || tid === "minecraft:cactus" || tid === "minecraft:magma";
      return { isSolid: Boolean(b.isSolid), isHazardous: hazardous };
    } catch (e) {
      return null;
    }
  };

  let destPos = findSafeTeleportPosition({ x: w.x, y: w.y, z: w.z }, getBlockSafe);
  let loadedCheck = true;
  if (!destPos) {
    // Si cualquier bloque de la vecindad fue leido pero inseguro (sofocacion/lava), rechazar y reembolsar!
    const probeFloor = getBlockSafe({ x: Math.floor(w.x), y: Math.floor(w.y) - 1, z: Math.floor(w.z) });
    if (probeFloor !== null) {
      if (toll > 0) refundPlayerEconomy(player, toll, payRes);
      player.sendMessage("§c[Waystone] §7El Obelisco destino está obstruido o rodeado de bloques peligrosos; viaje cancelado.");
      return;
    }
    // Chunk remoto aun descargado (p.ej. cross-dimension): posicionar junto al obelisco y verificar al cargar
    loadedCheck = false;
    destPos = { x: Math.floor(w.x) + 1.5, y: Math.floor(w.y), z: Math.floor(w.z) + 0.5 };
  }

  const originDim = player.dimension;
  const originPos = { x: player.location.x, y: player.location.y, z: player.location.z };

  // Ventana de gracia obligatoria Anticheat V2 antes de teleport
  grantPlayerMoveGrace(player, DEFAULT_MOVE_GRACE_MS);

  try {
    player.teleport(destPos, { dimension: targetDim });
  } catch (err) {
    if (toll > 0) refundPlayerEconomy(player, toll, payRes);
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "executeWaystoneTeleport", category: "runtime" });
    player.sendMessage("§c[Waystone] §7No se pudo completar el teletransporte; peaje reembolsado.");
    return;
  }

  if (!loadedCheck) {
    // Al cargar el chunk destino, asegurarse de que el jugador quede en lugar seguro sin sofocarse
    system.runTimeout(() => {
      if (!Boolean(player?.isValid)) return;
      const safeAfterLoad = findSafeTeleportPosition({ x: w.x, y: w.y, z: w.z }, getBlockSafe);
      if (safeAfterLoad) {
        grantPlayerMoveGrace(player, DEFAULT_MOVE_GRACE_MS);
        try { player.teleport(safeAfterLoad, { dimension: targetDim }); } catch (e) {}
      }
    }, 5);
  }

  waystoneTravelCooldowns.set(player.id, Date.now() + WAYSTONE_COOLDOWN_MS);
  if (toll > 0) {
    payOwnerOrQueueOffline(w.owner, toll, "waystone", `Waystone ${w.name}`, player.name);
  }

  w.usesCount = Math.max(0, Number(w.usesCount || 0)) + 1;
  saveWaystonesDb(waysDb, false);

  const particleRgb = w.variant === PROP_VARIANTS.WAYSTONE_OBSIDIAN ? [0.85, 0.42, 1.0] : [0.22, 0.92, 0.96];
  spawnSurvivalParticle(originDim, "fcx:sp_waystone_warp", originPos, particleRgb);
  spawnSurvivalParticle(targetDim, "fcx:sp_waystone_warp", destPos, particleRgb);
  try { player.playSound("fcx.sp.waystone_warp", { volume: 0.92, pitch: 1.0 }); } catch (e) {}
  const tollNote = toll > 0 ? ` §7(Peaje §e$${toll}§7)` : "";
  player.sendMessage(`§b§l[Waystone] §r§fTeletransportado a §b✦ ${w.name}${tollNote}§f.`);
}

function openWaystoneMenu(player, activeWaystoneId = "") {
  if (!requireHydratedOrWarn(player)) return;
  const waysDb = loadWaystonesDb();
  const activeW = activeWaystoneId ? waysDb[activeWaystoneId] : null;
  if (activeWaystoneId && !activeW) {
    player.sendMessage("§c[Waystone] §7Este Obelisco ya fue recogido.");
    return;
  }

  if (activeW) {
    const dim = getDimensionSafe(activeW.dimension);
    const syncedEnt = updatePropVisual(dim, activeW, activeW.entityId, activeW.yaw, activeW.variant, formatWaystoneNameTag(activeW));
    if (syncedEnt && syncedEnt !== activeW.entityId) {
      activeW.entityId = syncedEnt;
      saveWaystonesDb(waysDb, false);
    }
  }

  const accessible = getAccessibleWaystonesForPlayer(waysDb, player, activeWaystoneId);
  const pKey = normalizePlayerName(player.name);
  const isOwner = activeW && normalizePlayerName(activeW.owner) === pKey;
  const isOp = isPlayerOpSafe(player, PlayerPermissionLevel.Operator);
  const canManage = Boolean(activeW && (isOwner || isOp));

  const title = activeW ? `§b✦ ${activeW.name}` : "§b§l🧭 Red de Waystones 3D";
  const body = activeW
    ? `§7Dueño: §f${activeW.ownerDisplay} §8| §7Acceso: ${formatWaystoneAccessBadge(activeW)}\n` +
      `§7Viajes realizados: §e${activeW.usesCount}\n` +
      `§7Destinos disponibles en la red: §b${accessible.length}`
    : `§7Tus Waystones propios: §b${countPlayerWaystones(waysDb, player.name)} / ${MAX_WAYSTONES_PER_PLAYER}\n` +
      `§7Destinos disponibles en la red: §b${accessible.length}\n\n` +
      "§7Selecciona un Obelisco para viajar o gestionar:";

  const form = new ActionFormData().title(title).body(body);
  const actions = [];
  form.button(`🧭 Viajar a un Obelisco\n§8${accessible.length} destino(s) disponible(s)`);
  actions.push("travel");

  if (canManage) {
    form.button("⚙️ Administrar este Obelisco\n§8Renombrar, acceso, peaje o recoger");
    actions.push("manage");
  }
  if (!activeW) {
    form.button("🔧 Mis Obeliscos / Reparar Prop 3D\n§8Administra o reinvoca tus propios Waystones");
    actions.push("myList");
  }
  form.button("Cerrar");

  safeOpenForm(player, form, (res) => {
    const act = actions[res.selection];
    if (act === "travel") {
      openWaystoneDestinationsMenu(player, activeWaystoneId);
    } else if (act === "manage" && activeW) {
      openWaystoneManageMenu(player, activeW.id);
    } else if (act === "myList") {
      openOwnedWaystonesMenu(player);
    }
  });
}

function openWaystoneDestinationsMenu(player, sourceId = "") {
  if (!requireHydratedOrWarn(player)) return;
  const waysDb = loadWaystonesDb();
  const list = getAccessibleWaystonesForPlayer(waysDb, player, sourceId);
  if (list.length === 0) {
    player.sendMessage("§e[Waystone] §7No hay otros Obeliscos accesibles en la red.");
    return;
  }

  const form = new ActionFormData()
    .title("🧭 Viajar por la Red")
    .body("§7Elige tu Obelisco destino (se activa gracia anti-lag al viajar):");

  for (const entry of list) {
    const w = entry.waystone;
    const distText = entry.dist !== null ? `${entry.dist}m` : formatDimShort(w.dimension);
    const ownerTag = entry.isOwn ? "§aTuyo" : (w.access === WAYSTONE_ACCESS.CLAN ? "§dClan" : `§7${w.ownerDisplay}`);
    const tollBadge = (!entry.isOwn && w.access === WAYSTONE_ACCESS.PUBLIC && w.toll > 0) ? ` §e$${w.toll}` : " §aGratis";
    form.button(`§b✦ ${w.name} ${tollBadge}\n${ownerTag} §8• ${distText} (${formatDimShort(w.dimension)})`);
  }
  form.button("⬅ Volver");

  safeOpenForm(player, form, (res) => {
    if (res.selection >= list.length) {
      openWaystoneMenu(player, sourceId);
      return;
    }
    const target = list[res.selection].waystone;
    executeWaystoneTeleport(player, target.id);
  });
}

function openWaystoneManageMenu(player, waystoneId) {
  if (!requireHydratedOrWarn(player)) return;
  const w = loadWaystonesDb()[waystoneId];
  if (!w) return;
  const isOwner = normalizePlayerName(player.name) === normalizePlayerName(w.owner);
  const isOp = isPlayerOpSafe(player, PlayerPermissionLevel.Operator);
  if (!isOwner && !isOp) return;

  const nextVariantName = w.variant === PROP_VARIANTS.WAYSTONE_OBSIDIAN ? "Piedra Rúnica Cian (v2)" : "Obsidiana Dorada (v3)";
  const form = new ActionFormData()
    .title(`⚙️ Obelisco: ${w.name}`)
    .body(
      `§7Acceso: ${formatWaystoneAccessBadge(w)}\n` +
      `§7Coordenadas: §e${Math.floor(w.x)}, ${Math.floor(w.y)}, ${Math.floor(w.z)} §8(${formatDimShort(w.dimension)})`
    )
    .button("✏️ Renombrar / Configurar acceso y peaje")
    .button(`🎨 Cambiar estilo visual\n§8Cambiar a ${nextVariantName}`)
    .button("🗑️ Recoger Obelisco\n§cDevuelve 1 Obelisco Waystone 3D");

  safeOpenForm(player, form, (res) => {
    if (res.selection === 0) {
      const fresh = loadWaystonesDb()[waystoneId];
      if (!fresh) return;
      const accIdx = fresh.access === WAYSTONE_ACCESS.PUBLIC ? 2 : (fresh.access === WAYSTONE_ACCESS.CLAN ? 1 : 0);
      const editForm = new ModalFormData()
        .title("✏️ Configurar Obelisco")
        .textField("Nombre (3 - 24 caracteres)", fresh.name, { defaultValue: fresh.name })
        .dropdown("Acceso", ["Privado (solo tú)", "Solo Clan", "Público (todos)"], { defaultValueIndex: accIdx })
        .textField("Peaje público ($0 - $500)", String(fresh.toll), { defaultValue: String(fresh.toll) });

      safeOpenForm(player, editForm, (eRes) => {
        if (!requireHydratedOrWarn(player) || activeWaystoneLocks.has(waystoneId)) return;
        activeWaystoneLocks.add(waystoneId);
        try {
          const waysDb = loadWaystonesDb();
          const cur = waysDb[waystoneId];
          if (!cur) return;
          const newName = sanitizeWaystoneName(eRes.formValues?.[0]);
          if (newName.length < 3) {
            player.sendMessage("§c[Waystone] §7El nombre debe tener mínimo 3 caracteres.");
            return;
          }
          const aIdx = Math.floor(Number(eRes.formValues?.[1]) || 0);
          cur.name = newName;
          cur.access = aIdx === 2 ? WAYSTONE_ACCESS.PUBLIC : (aIdx === 1 ? WAYSTONE_ACCESS.CLAN : WAYSTONE_ACCESS.PRIVATE);
          cur.toll = cur.access === WAYSTONE_ACCESS.PUBLIC
            ? Math.max(0, Math.min(MAX_WAYSTONE_TOLL, Math.floor(Number(eRes.formValues?.[2]) || 0)))
            : 0;
          cur.clanKey = resolveClanKeyLive(player) || cur.clanKey;
          saveWaystonesDb(waysDb, false);
          const dim = getDimensionSafe(cur.dimension);
          updatePropVisual(dim, cur, cur.entityId, cur.yaw, cur.variant, formatWaystoneNameTag(cur));
          player.sendMessage(`§a[Waystone] §fActualizado: §b✦ ${cur.name} §7[${formatWaystoneAccessBadge(cur)}§7]`);
        } finally {
          activeWaystoneLocks.delete(waystoneId);
        }
      });
    } else if (res.selection === 1) {
      if (activeWaystoneLocks.has(waystoneId)) return;
      activeWaystoneLocks.add(waystoneId);
      try {
        const waysDb = loadWaystonesDb();
        const cur = waysDb[waystoneId];
        if (!cur) return;
        cur.variant = cur.variant === PROP_VARIANTS.WAYSTONE_OBSIDIAN
          ? PROP_VARIANTS.WAYSTONE_STONE
          : PROP_VARIANTS.WAYSTONE_OBSIDIAN;
        saveWaystonesDb(waysDb, false);
        const dim = getDimensionSafe(cur.dimension);
        updatePropVisual(dim, cur, cur.entityId, cur.yaw, cur.variant, formatWaystoneNameTag(cur));
        player.playSound("fcx.sp.waystone_activate", { volume: 0.7, pitch: 1.1 });
        openWaystoneManageMenu(player, waystoneId);
      } finally {
        activeWaystoneLocks.delete(waystoneId);
      }
    } else if (res.selection === 2) {
      collectWaystone(player, waystoneId);
    }
  });
}

function collectWaystone(player, waystoneId) {
  if (!requireHydratedOrWarn(player) || activeWaystoneLocks.has(waystoneId)) return;
  activeWaystoneLocks.add(waystoneId);
  try {
    const waysDb = loadWaystonesDb();
    const w = waysDb[waystoneId];
    if (!w) return;
    const container = getContainer(player);
    const refundStack = new ItemStack("fcx:obelisco_waystone", 1);
    if (!container || !canContainerFitStacks(container, [refundStack])) {
      player.sendMessage("§c[Waystone] §7Libera al menos 1 ranura en tu inventario para recoger el Obelisco.");
      return;
    }
    const dim = getDimensionSafe(w.dimension);
    const prop = findNearbySurvivalProp(dim, w, w.entityId);
    delete waysDb[waystoneId];
    saveWaystonesDb(waysDb, Object.keys(waysDb).length === 0);
    if (prop) {
      try { prop.remove(); } catch (e) {}
    }
    container.addItem(refundStack);
    player.playSound("random.pop", { pitch: 0.9, volume: 0.8 });
    player.sendMessage(`§a[Waystone] §fObelisco §b✦ ${w.name} §frecogido.`);
  } finally {
    activeWaystoneLocks.delete(waystoneId);
  }
}

function openOwnedWaystonesMenu(player) {
  if (!requireHydratedOrWarn(player)) return;
  const pKey = normalizePlayerName(player.name);
  const waysDb = loadWaystonesDb();
  const mine = Object.values(waysDb).filter((w) => normalizePlayerName(w.owner) === pKey);
  if (mine.length === 0) {
    player.sendMessage("§e[Waystone] §7No tienes Waystones propios colocados.");
    return;
  }
  const form = new ActionFormData()
    .title("🔧 Mis Obeliscos Waystone")
    .body("§7Toca uno para administrarlo o reparar su modelo 3D:");
  for (const w of mine) {
    form.button(`§b✦ ${w.name} §7(${formatDimShort(w.dimension)} ${Math.floor(w.x)},${Math.floor(w.y)},${Math.floor(w.z)})\n§7[${formatWaystoneAccessBadge(w)}§7]`);
  }
  form.button("⬅ Volver");
  safeOpenForm(player, form, (res) => {
    if (res.selection >= mine.length) {
      openWaystoneMenu(player, "");
      return;
    }
    const chosen = mine[res.selection];
    const sub = new ActionFormData()
      .title(`✦ ${chosen.name}`)
      .body(`§7Ubicación: §e${Math.floor(chosen.x)}, ${Math.floor(chosen.y)}, ${Math.floor(chosen.z)} §8(${formatDimShort(chosen.dimension)})`)
      .button("⚙️ Administrar (Renombrar / Acceso / Recoger)")
      .button("🔧 Reparar / Reinvocar Prop 3D (<= 48b)")
      .button("⬅ Volver");
    safeOpenForm(player, sub, (sRes) => {
      if (sRes.selection === 0) openWaystoneManageMenu(player, chosen.id);
      else if (sRes.selection === 1) {
        if (!matchDimensionId(player.dimension.id, chosen.dimension) ||
            Math.hypot(player.location.x - chosen.x, player.location.z - chosen.z) > 48) {
          player.sendMessage("§e[Waystone] §7Acércate a menos de 48 bloques para reparar su entidad 3D.");
          return;
        }
        const dim = getDimensionSafe(chosen.dimension);
        let ent = findNearbySurvivalProp(dim, chosen, chosen.entityId);
        if (!ent) {
          ent = spawnSurvivalPropEntity(dim, { x: chosen.x, y: chosen.y, z: chosen.z }, chosen.yaw, chosen.variant, formatWaystoneNameTag(chosen));
        } else {
          updatePropVisual(dim, chosen, chosen.entityId, chosen.yaw, chosen.variant, formatWaystoneNameTag(chosen));
        }
        if (ent) {
          const fresh = loadWaystonesDb();
          if (fresh[chosen.id]) {
            fresh[chosen.id].entityId = String(ent.id || "");
            saveWaystonesDb(fresh, false);
          }
          player.sendMessage("§a[Waystone] §fModelo 3D verificado/reinvocado correctamente.");
        }
      } else {
        openOwnedWaystonesMenu(player);
      }
    });
  });
}

// === MODULO 3: ESTACION DE COCINA GOURMET 3D ===

function placeKitchenStation(player, dim, placePos, yaw) {
  if (!requireHydratedOrWarn(player)) return;
  if (activePlacementPlayers.has(player.id)) return;
  activePlacementPlayers.add(player.id);
  try {
    const kitchenDb = loadKitchenStationsDb();
    const isOp = isPlayerOpSafe(player, PlayerPermissionLevel.Operator);
    if (!isOp && countPlayerKitchens(kitchenDb, player.name) >= MAX_KITCHENS_PER_PLAYER) {
      player.sendMessage(`§c[Cocina 3D] §7Alcanzaste el límite de §e${MAX_KITCHENS_PER_PLAYER} §7Estaciones de Cocina activas.`);
      return;
    }
    const protCtx = getProtectionContext(player);
    const perm = evaluateWaystonePlacementPermission(player, placePos, dim.id, protCtx);
    if (!perm.allowed) {
      player.sendMessage(formatPermissionDenyReason(perm.reason, false));
      return;
    }
    if (!isPlacementSpaceClear(dim, placePos)) {
      player.sendMessage("§c[Cocina 3D] §7Necesitas 2 bloques libres de aire arriba y sin otra estructura cerca.");
      return;
    }
    if (!consumeOneItemFromPlayer(player, KITCHEN_STATION_ITEM_ID)) {
      player.sendMessage("§c[Cocina 3D] §7Ya no llevas la Estación de Cocina 3D en tu inventario.");
      return;
    }

    const stationId = `kit_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const rec = {
      id: stationId,
      owner: normalizePlayerName(player.name),
      ownerDisplay: cleanDisplayName(player.name),
      variant: PROP_VARIANT_KITCHEN,
      dimension: dim.id,
      x: placePos.x,
      y: placePos.y,
      z: placePos.z,
      yaw,
      entityId: "",
      dishesCooked: 0,
      createdAt: Date.now(),
    };
    const ent = spawnSurvivalPropEntity(dim, placePos, yaw, PROP_VARIANT_KITCHEN, formatKitchenNameTag(rec));
    if (!ent) {
      try { getContainer(player)?.addItem(new ItemStack(KITCHEN_STATION_ITEM_ID, 1)); } catch (e) {}
      player.sendMessage("§c[Cocina 3D] §7No se pudo invocar la Estación de Cocina aquí.");
      return;
    }
    rec.entityId = String(ent.id || "");
    kitchenDb[stationId] = rec;
    saveKitchenStationsDb(kitchenDb, false);

    spawnSurvivalParticle(dim, "fcx:sp_kitchen_steam", placePos, [1.0, 0.88, 0.62]);
    try { player.playSound("fcx.sp.kitchen_cook", { volume: 0.85, pitch: 1.0 }); } catch (e) {}
    player.sendMessage("§6§l[Cocina 3D] §r§f¡Estación de Cocina Gourmet colocada! Tócala para cocinar los §e12 platillos con buffs§f.");
  } finally {
    activePlacementPlayers.delete(player.id);
  }
}

function openKitchenMenu(player, stationId = "") {
  if (!requireHydratedOrWarn(player)) return;
  const kitchenDb = loadKitchenStationsDb();
  let station = stationId ? kitchenDb[stationId] : null;
  if (stationId && !station) {
    player.sendMessage("§c[Cocina 3D] §7Esta Estación de Cocina ya fue recogida.");
    return;
  }
  if (!station) {
    station = findNearestKitchenForPlayer(kitchenDb, player, 6.0);
  }
  if (station) {
    const dim = getDimensionSafe(station.dimension);
    const syncedEnt = updatePropVisual(dim, station, station.entityId, station.yaw, PROP_VARIANT_KITCHEN, formatKitchenNameTag(station));
    if (syncedEnt && syncedEnt !== station.entityId) {
      station.entityId = syncedEnt;
      saveKitchenStationsDb(kitchenDb, false);
    }
  }

  const pStats = loadPlayerCookStats(player);
  const pKey = normalizePlayerName(player.name);
  const isOwner = station && normalizePlayerName(station.owner) === pKey;
  const isOp = isPlayerOpSafe(player, PlayerPermissionLevel.Operator);
  const canCollect = Boolean(station && (isOwner || isOp));

  const form = new ActionFormData()
    .title("§6§l🍲 Cocina Gourmet 3D")
    .body(
      (station
        ? `§7Estación de: §f${station.ownerDisplay} §8| §aLista para cocinar\n`
        : "§7Modo Recetario: §eConsulta ingredientes y buffs §8(toca o acércate a una Estación 3D para cocinar)\n") +
      `§7Platillos preparados: §e${pStats.cookedDishes} §8| §7Experiencia culinaria: §b${pStats.cookXp} XP\n\n` +
      "§7Elige una categoría gourmet:"
    );

  const actions = [];
  for (const catKey of GOURMET_CATEGORY_ORDER) {
    const cat = GOURMET_CATEGORIES[catKey];
    form.button(`${cat.title}\n§8${cat.subtitle}`);
    actions.push({ type: "category", catKey });
  }
  if (!stationId) {
    const ownedCount = countPlayerKitchens(kitchenDb, player.name);
    form.button(`🔧 Mis Estaciones / Reparar Prop 3D\n§8${ownedCount} / ${MAX_KITCHENS_PER_PLAYER} colocadas`);
    actions.push({ type: "myStations" });
  }
  if (canCollect) {
    form.button("🗑️ Recoger Estación de Cocina 3D\n§cDevuelve 1 Estación de Cocina 3D");
    actions.push({ type: "collect" });
  }
  form.button("Cerrar");

  safeOpenForm(player, form, (res) => {
    const act = actions[res.selection];
    if (!act) return;
    if (act.type === "category") {
      openKitchenCategoryMenu(player, act.catKey, station ? station.id : "");
    } else if (act.type === "myStations") {
      openOwnedKitchensMenu(player);
    } else if (act.type === "collect" && station) {
      collectKitchenStation(player, station.id);
    }
  });
}

function openKitchenCategoryMenu(player, categoryId, stationId = "") {
  if (!requireHydratedOrWarn(player)) return;
  const cat = GOURMET_CATEGORIES[categoryId];
  if (!cat) return;
  const dishes = getDishesByCategory(categoryId);
  const container = getContainer(player);
  const invMap = countContainerItemsMap(container);

  const form = new ActionFormData()
    .title(cat.title)
    .body(
      stationId
        ? "§7Selecciona un platillo para ver su receta y cocinarlo:"
        : "§7Libro de recetas (coloca o toca una §eEstación de Cocina 3D§7 para cocinar):"
    );

  for (const dish of dishes) {
    const eval1 = evaluateDishIngredients(dish, invMap, 1);
    const statusBadge = eval1.ok ? "§a✔ Listo" : "§c✘ Faltan ingredientes";
    form.button(`§f${dish.name} ${statusBadge}\n§8${dish.actionBarSummary}`);
  }
  form.button("⬅ Volver");

  safeOpenForm(player, form, (res) => {
    if (res.selection >= dishes.length) {
      openKitchenMenu(player, stationId);
      return;
    }
    const chosen = dishes[res.selection];
    if (chosen) {
      openKitchenDishDetailMenu(player, chosen.id, categoryId, stationId);
    }
  });
}

function openKitchenDishDetailMenu(player, dishId, categoryId, stationId = "") {
  if (!requireHydratedOrWarn(player)) return;
  const dish = getGourmetDish(dishId);
  if (!dish) return;
  const container = getContainer(player);
  const invMap = countContainerItemsMap(container);
  const eval1 = evaluateDishIngredients(dish, invMap, 1);

  const ingLines = eval1.lines.map((l) => {
    const color = l.ok ? "§a" : "§c";
    return `§7  • ${l.label}: ${color}${l.have}/${l.need}`;
  }).join("\n");

  const form = new ActionFormData()
    .title(`§6🍲 ${dish.name}`)
    .body(
      `§f${dish.description}\n\n` +
      `§eEfectos al consumir:\n§b  • ${dish.actionBarSummary}\n\n` +
      `§eIngredientes (por 1 porción):\n${ingLines}\n\n` +
      (stationId
        ? "§7Elige cuántas porciones preparar:"
        : "§ePara cocinarlo, coloca o toca una Estación de Cocina 3D (§a/s:tienda§e o mesa de crafteo).")
    );

  const actions = [];
  if (stationId) {
    for (const qty of GOURMET_PORTION_OPTIONS) {
      const check = evaluateDishIngredients(dish, invMap, qty);
      const badge = check.ok ? "§a✔ Cocinar" : "§c✘ Faltan";
      form.button(`🍳 Cocinar ${qty} porción${qty > 1 ? "es" : ""}\n${badge}`);
      actions.push(qty);
    }
  }
  form.button("⬅ Volver a Categoría");

  safeOpenForm(player, form, (res) => {
    if (!stationId || res.selection >= actions.length) {
      openKitchenCategoryMenu(player, categoryId, stationId);
      return;
    }
    const portions = actions[res.selection];
    executeCookDish(player, dish.id, portions, stationId, categoryId);
  });
}

function executeCookDish(player, dishId, portions, stationId, categoryId) {
  if (!requireHydratedOrWarn(player)) return;
  const dish = getGourmetDish(dishId);
  if (!dish) return;
  if (activeKitchenOps.has(player.id)) return;
  activeKitchenOps.add(player.id);
  try {
    const kitchenDb = loadKitchenStationsDb();
    const station = kitchenDb[stationId];
    if (!station) {
      player.sendMessage("§c[Cocina 3D] §7La Estación de Cocina ya no existe.");
      return;
    }
    const container = getContainer(player);
    if (!container) return;

    const invMap = countContainerItemsMap(container);
    const outStacks = buildItemStacksFromTemplate(
      { typeId: dish.id, maxAmount: dish.maxStack || 16 },
      portions,
      ItemStack,
      EnchantmentTypes
    );
    const plan = planCookBatchPure({
      dish,
      countsMap: invMap,
      portions,
      canFitOutput: () => outStacks.length > 0 && canContainerFitStacks(container, outStacks),
    });

    if (!plan.ok) {
      if (plan.reason === "missing_ingredients") {
        const missText = (plan.missing || [])
          .map((m) => `${friendlyIngredientName(m.item)} (${m.have}/${m.need})`)
          .join(", ");
        player.sendMessage(`§c[Cocina 3D] §7Te faltan ingredientes para ${portions}x ${dish.name}: §e${missText}§7.`);
      } else if (plan.reason === "inventory_full") {
        player.sendMessage("§c[Cocina 3D] §7No tienes suficiente espacio libre en tu inventario.");
      } else {
        player.sendMessage("§c[Cocina 3D] §7No se pudo preparar la receta.");
      }
      return;
    }

    if (!consumeIngredientsAtomic(container, dish.ingredients, portions)) {
      player.sendMessage("§c[Cocina 3D] §7No se pudieron descontar los ingredientes; operación cancelada.");
      return;
    }
    for (const st of outStacks) {
      const left = container.addItem(st);
      if (left && left.amount > 0) {
        ErrorReporter.report(new Error("addItem overflow after fit check"), {
          addonId: ADDON_ID,
          moduleId: "main.js",
          operation: "executeCookDish",
          category: "inventory",
        });
      }
    }

    station.dishesCooked = Math.max(0, Number(station.dishesCooked || 0)) + portions;
    saveKitchenStationsDb(kitchenDb, false);

    const prevStats = loadPlayerCookStats(player);
    const nextCooked = prevStats.cookedDishes + portions;
    const nextXp = prevStats.cookXp + plan.cookXp;
    savePlayerCookStats(player, { cookedDishes: nextCooked, cookXp: nextXp });

    const dim = getDimensionSafe(station.dimension);
    spawnSurvivalParticle(dim, "fcx:sp_kitchen_steam", station, [1.0, 0.90, 0.65]);
    try { player.playSound("fcx.sp.kitchen_cook", { volume: 0.9, pitch: 1.0 }); } catch (e) {}

    player.sendMessage(`§6§l🍲 [Cocina 3D] §r§fPreparaste §e${dish.name} x${portions}§f! §7(${dish.actionBarSummary})`);
    const milestones = [5, 10, 25, 50, 100, 250];
    const hitMilestone = milestones.find((m) => prevStats.cookedDishes < m && nextCooked >= m);
    if (hitMilestone) {
      player.onScreenDisplay?.setActionBar(`§6§l★ Hito Culinario: §e${hitMilestone} platillos preparados! §7(${nextXp} XP)`);
    } else {
      player.onScreenDisplay?.setActionBar(`§6🍲 ${dish.name} x${portions} §a✔`);
    }

    openKitchenDishDetailMenu(player, dish.id, categoryId, stationId);
  } finally {
    activeKitchenOps.delete(player.id);
  }
}

function collectKitchenStation(player, stationId) {
  if (!requireHydratedOrWarn(player) || activeKitchenOps.has(player.id)) return;
  activeKitchenOps.add(player.id);
  try {
    const kitchenDb = loadKitchenStationsDb();
    const k = kitchenDb[stationId];
    if (!k) return;
    const pKey = normalizePlayerName(player.name);
    if (normalizePlayerName(k.owner) !== pKey && !isPlayerOpSafe(player, PlayerPermissionLevel.Operator)) {
      player.sendMessage("§c[Cocina 3D] §7Solo el dueño puede recoger esta Estación de Cocina.");
      return;
    }
    const container = getContainer(player);
    const refundStack = new ItemStack(KITCHEN_STATION_ITEM_ID, 1);
    if (!container || !canContainerFitStacks(container, [refundStack])) {
      player.sendMessage("§c[Cocina 3D] §7Libera al menos 1 ranura en tu inventario para recoger la Estación de Cocina.");
      return;
    }
    const dim = getDimensionSafe(k.dimension);
    const prop = findNearbySurvivalProp(dim, k, k.entityId);
    delete kitchenDb[stationId];
    saveKitchenStationsDb(kitchenDb, Object.keys(kitchenDb).length === 0);
    if (prop) {
      try { prop.remove(); } catch (e) {}
    }
    container.addItem(refundStack);
    player.playSound("random.pop", { pitch: 0.9, volume: 0.8 });
    player.sendMessage("§a[Cocina 3D] §fEstación de Cocina Gourmet recogida.");
  } finally {
    activeKitchenOps.delete(player.id);
  }
}

function openOwnedKitchensMenu(player) {
  if (!requireHydratedOrWarn(player)) return;
  const pKey = normalizePlayerName(player.name);
  const kitchenDb = loadKitchenStationsDb();
  const mine = Object.values(kitchenDb).filter((k) => normalizePlayerName(k.owner) === pKey);
  if (mine.length === 0) {
    player.sendMessage("§e[Cocina 3D] §7No tienes Estaciones de Cocina colocadas todavía.");
    return;
  }
  const form = new ActionFormData()
    .title("🔧 Mis Estaciones de Cocina 3D")
    .body("§7Selecciona una estación para reparar su modelo 3D (<= 48b) o abrirla:");
  for (const k of mine) {
    form.button(`§6🍲 Cocina #${k.id.slice(-4)} §7(${formatDimShort(k.dimension)} ${Math.floor(k.x)},${Math.floor(k.y)},${Math.floor(k.z)})\n§8Platillos cocinados: ${k.dishesCooked}`);
  }
  form.button("⬅ Volver");
  safeOpenForm(player, form, (res) => {
    if (res.selection >= mine.length) {
      openKitchenMenu(player, "");
      return;
    }
    const chosen = mine[res.selection];
    if (!matchDimensionId(player.dimension.id, chosen.dimension) ||
        Math.hypot(player.location.x - chosen.x, player.location.z - chosen.z) > 48) {
      player.sendMessage("§e[Cocina 3D] §7Acércate a menos de 48 bloques para reparar su entidad 3D.");
      return;
    }
    const dim = getDimensionSafe(chosen.dimension);
    let ent = findNearbySurvivalProp(dim, chosen, chosen.entityId);
    if (!ent) {
      ent = spawnSurvivalPropEntity(dim, { x: chosen.x, y: chosen.y, z: chosen.z }, chosen.yaw, PROP_VARIANT_KITCHEN, formatKitchenNameTag(chosen));
    } else {
      updatePropVisual(dim, chosen, chosen.entityId, chosen.yaw, PROP_VARIANT_KITCHEN, formatKitchenNameTag(chosen));
    }
    if (ent) {
      const fresh = loadKitchenStationsDb();
      if (fresh[chosen.id]) {
        fresh[chosen.id].entityId = String(ent.id || "");
        saveKitchenStationsDb(fresh, false);
      }
      player.sendMessage("§a[Cocina 3D] §fModelo 3D verificado/reinvocado correctamente.");
    }
  });
}

// === LISTENERS DE EVENTOS ===

world.afterEvents.itemUse.subscribe((event) => {
  try {
    const player = event.source;
    const item = event.itemStack;
    if (!Boolean(player?.isValid) || !item?.typeId) return;
    if (item.typeId !== "fcx:tienda_jugador" &&
        item.typeId !== "fcx:obelisco_waystone" &&
        item.typeId !== KITCHEN_STATION_ITEM_ID) return;
    if (!requireHydratedOrWarn(player)) return;

    const hit = player.getBlockFromViewDirection?.({ maxDistance: 5.5 });
    const block = hit?.block;
    if (!block || !block.isSolid) {
      player.sendMessage("§e[Survival+] §7Apunta a un bloque sólido a menos de 5 bloques para colocar esta estructura 3D.");
      return;
    }
    const dim = player.dimension;
    const placePos = {
      x: Math.floor(block.x) + 0.5,
      y: Math.floor(block.y) + 1,
      z: Math.floor(block.z) + 0.5,
    };
    const pRot = player.getRotation?.() || { y: 0 };
    const yaw = snapCardinalYaw((pRot.y || 0) + 180);
    const protCtx = getProtectionContext(player);

    if (item.typeId === "fcx:tienda_jugador") {
      const perm = evaluateShopPlacementPermission(player, placePos, dim.id, protCtx);
      if (!perm.allowed) {
        player.sendMessage(formatPermissionDenyReason(perm.reason, true));
        return;
      }
      if (!isPlacementSpaceClear(dim, placePos)) {
        player.sendMessage("§c[Tienda 3D] §7Necesitas 2 bloques de aire libres encima y sin otra estructura cerca.");
        return;
      }
      openCreateShopForm(player, dim, placePos, yaw);
      return;
    }

    if (item.typeId === "fcx:obelisco_waystone") {
      const perm = evaluateWaystonePlacementPermission(player, placePos, dim.id, protCtx);
      if (!perm.allowed) {
        player.sendMessage(formatPermissionDenyReason(perm.reason, false));
        return;
      }
      if (!isPlacementSpaceClear(dim, placePos)) {
        player.sendMessage("§c[Waystone] §7Necesitas 2 bloques de aire libres encima y sin otro prop cerca.");
        return;
      }
      openCreateWaystoneForm(player, dim, placePos, yaw);
      return;
    }

    if (item.typeId === KITCHEN_STATION_ITEM_ID) {
      placeKitchenStation(player, dim, placePos, yaw);
    }
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "itemUse", category: "runtime" });
  }
});

world.afterEvents.playerInteractWithEntity.subscribe((event) => {
  try {
    const player = event.player;
    const target = event.target;
    if (!Boolean(player?.isValid) || !Boolean(target?.isValid)) return;
    if (target.typeId !== PROP_ENTITY_ID) return;

    // Variante 4 (Mesa Arcana & Desencantador 3D) pertenece a survival_rpg_addon: ignorar limpiamente
    const variantVal = target.getComponent?.("minecraft:variant")?.value;
    if (variantVal === PROP_VARIANTS.ARCANE_TABLE) return;

    const now = Date.now();
    const prev = interactCooldowns.get(player.id) || 0;
    if (now - prev < 450) return;
    interactCooldowns.set(player.id, now);
    while (interactCooldowns.size > 128) interactCooldowns.delete(interactCooldowns.keys().next().value);

    if (!requireHydratedOrWarn(player)) return;

    if (variantVal === PROP_VARIANT_KITCHEN) {
      const kitchenDb = loadKitchenStationsDb();
      const station = findKitchenByEntity(kitchenDb, target);
      if (station) {
        openKitchenMenu(player, station.id);
      } else {
        openKitchenMenu(player, "");
      }
      return;
    }

    const shopsDb = loadShopsDb();
    const shop = findShopByEntity(shopsDb, target);
    if (shop) {
      openShopMenu(player, shop.id);
      return;
    }

    const waysDb = loadWaystonesDb();
    const waystone = findWaystoneByEntity(waysDb, target);
    if (waystone) {
      openWaystoneMenu(player, waystone.id);
      return;
    }

    const kitchenDb = loadKitchenStationsDb();
    const station = findKitchenByEntity(kitchenDb, target);
    if (station) {
      openKitchenMenu(player, station.id);
      return;
    }

    player.sendMessage("§e[Survival+] §7Esta estructura ya no está registrada en la base de datos.");
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "playerInteractWithEntity", category: "runtime" });
  }
});

// Consumo de los 12 platillos y bebidas gourmet con cooldown breve anti-spam
world.afterEvents.itemCompleteUse.subscribe((event) => {
  try {
    const player = event?.source;
    const item = event?.itemStack;
    if (!Boolean(player?.isValid) || !item?.typeId) return;
    const dish = getGourmetDish(item.typeId);
    if (!dish) return;

    const cd = checkAndMarkGourmetEatCooldown(gourmetEatCooldowns, player.id, Date.now());
    if (!cd.allowed) {
      try {
        player.onScreenDisplay?.setActionBar("§e[Cocina] §7Espera un momento antes de activar otro buff gourmet.");
      } catch (e) {}
      return;
    }

    applyGourmetBuffsToPlayer(player, dish);
    try { player.playSound("fcx.sp.gourmet_eat", { volume: 0.88, pitch: 1.0 }); } catch (e) {}
    try {
      player.onScreenDisplay?.setActionBar(`§6§l🍲 ${dish.name}: §a${dish.actionBarSummary}`);
    } catch (e) {}
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "itemCompleteUse", category: "runtime" });
  }
});

// Rastreo ligero de combate PvP y limpieza segura en desconexion
world.afterEvents.entityHurt.subscribe((event) => {
  try {
    const victim = event.hurtEntity;
    const attacker = event.damageSource?.damagingEntity;
    if (!victim || victim.typeId !== "minecraft:player" || !attacker || attacker.typeId !== "minecraft:player") return;
    if (victim.id === attacker.id) return;
    const until = Date.now() + PVP_COMBAT_WINDOW_MS;
    pvpCombatUntil.set(victim.id, until);
    pvpCombatUntil.set(attacker.id, until);
    while (pvpCombatUntil.size > 256) pvpCombatUntil.delete(pvpCombatUntil.keys().next().value);
  } catch (e) {}
});

world.afterEvents.playerSpawn.subscribe((event) => {
  try {
    const player = event.player;
    if (!Boolean(player?.isValid)) return;
    system.runTimeout(() => {
      if (Boolean(player?.isValid)) settleOfflinePayoutsForPlayer(player);
    }, 20);
  } catch (e) {}
});

world.afterEvents.playerLeave.subscribe((event) => {
  const pid = event?.playerId;
  if (!pid) return;
  pvpCombatUntil.delete(pid);
  interactCooldowns.delete(pid);
  waystoneTravelCooldowns.delete(pid);
  gourmetEatCooldowns.delete(pid);
  activeKitchenOps.delete(pid);
  activePlacementPlayers.delete(pid);
});

// === COMANDOS CUSTOM (/s:mitienda, /s:waystones y /s:cocina) ===

system.beforeEvents.startup.subscribe(({ customCommandRegistry }) => {
  const register = (name, description, handler) => {
    customCommandRegistry.registerCommand(
      {
        name: `${COMMAND_NAMESPACE}:${name}`,
        description,
        permissionLevel: CommandPermissionLevel.Any,
      },
      (origin) => {
        const player = origin.sourceEntity;
        if (!player || player.typeId !== "minecraft:player") {
          return { status: CustomCommandStatus.Failure, message: "Solo jugadores pueden ejecutar este comando." };
        }
        system.run(() => handler(player));
        return { status: CustomCommandStatus.Success, message: "Menú Survival+ Mundo abierto." };
      }
    );
  };

  register("mitienda", "Administra tus Tiendas Físicas 3D y cobra ganancias offline", openMyShopsCommandMenu);
  register("waystones", "Abre el directorio de la Red de Obeliscos / Waystones 3D", (p) => openWaystoneMenu(p, ""));
  register("cocina", "Abre el recetario de Cocina Gourmet 3D y administra tus estaciones", (p) => openKitchenMenu(p, ""));
});
