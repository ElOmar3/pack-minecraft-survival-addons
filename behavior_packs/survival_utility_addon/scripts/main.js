import {
  BlockPermutation,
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
import { ErrorReporter } from "./ErrorReporter.js";
import {
  ADDON_ID,
  BACKPACK_DB_KEY,
  BACKPACK_TIERS,
  BREAK_GRACE_PROP,
  CROP_DEFINITIONS,
  DEFAULT_QOL_PREFS,
  LOG_TO_SAPLING,
  MAX_FALLEN_PETS,
  MAX_SCOREBOARD_BALANCE,
  MAX_STORED_PETS,
  MAX_TREE_LOGS,
  MAX_VEIN_ORES,
  NATURAL_CANOPY_BLOCKS,
  ORE_DEFINITIONS,
  PETS_DB_KEY,
  PET_REVIVE_COST,
  PET_SPECIES_LABEL,
  QOL_PREFS_KEY,
  SPAWN_SAFE_RADIUS,
  SUPPORTED_PET_TYPES,
  TREE_BATCH_SIZE,
  VEIN_BATCH_SIZE,
  addFallenPetToState,
  addRecordToBackpackState,
  addStoredPetToState,
  canReplantOnSoil,
  computeOreDropCount,
  deserializeToItemStack,
  evaluateBlockPermission,
  friendlyItemName,
  getBackpackTierFromId,
  getPickaxeTier,
  isAxeTypeId,
  isForbiddenBackpackItemId,
  isPlayerOpSafe,
  normalizeBackpackState,
  normalizePetsState,
  normalizePlayerName,
  planChainBlocks,
  resolveEffectiveBackpackTier,
  safeJsonParse,
  serializeItemStack,
} from "./SurvivalPlusLogic.js";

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
globalThis.__sqlite_local_addons_v3__.add("survival_utility_addon");
globalThis.__sqlite_sync_complete_v2__.delete("survival_utility_addon");
globalThis.__sqlite_request_sync_v3__("survival_utility_addon", 0);
system.runTimeout(() => {
  // Si BDS descartó los stdin emitidos durante el arranque inicial, se re-solicita en vivo en tick 20.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("survival_utility_addon");
    if (state && !state.complete && !state.degraded && (!state.lastPacketAt || (Date.now() - state.lastPacketAt) >= 1500)) {
      globalThis.__sqlite_request_sync_v3__("survival_utility_addon", 1);
    }
  } catch (e) {}
}, 20);
system.runTimeout(() => {
  // Los relays V2 no entregaban una confirmación ordenada durante /reload.
  // Se solicita una sola reconciliación; con el relay V3 no hay segunda carga.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("survival_utility_addon");
    if (!state || (!state.complete && Number(state.protocol || 0) < 3)) globalThis.__sqlite_request_sync_v3__("survival_utility_addon", 2);
  } catch (e) {}
}, 120);
system.runTimeout(() => {
  // Sin demonio (mundo importado sin bridge) se opera en modo degradado tras ~10s: RAM es la fuente de verdad,
  // pero marcando escrituras unhydrated=true para que el demonio nunca permita vaciar la BD si llega tarde.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("survival_utility_addon");
    if (state && !state.complete) {
      state.degraded = true;
      globalThis.__sqlite_sync_complete_v2__.set("survival_utility_addon", Date.now());
      globalThis.__sqlite_flush_pending_v3__("survival_utility_addon", true);
    }
  } catch (e) {}
}, 200);
system.runTimeout(() => {
  // Reconciliación tardía por si BDS demoró >10s en habilitar el transporte de comandos.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("survival_utility_addon");
    if (state && !state.complete && !state.lastPacketAt) {
      try { console.warn("[SQLITE_REQUEST_SYNC] " + JSON.stringify({ addon: "survival_utility_addon", protocol: 3, attempt: 3 })); } catch (e) {}
    }
  } catch (e) {}
}, 400);
// === FIN PERSISTENCIA SQLITE PUENTE V3 ===

console.warn("[Survival+] Addon survival_utility_addon v1.0.0 cargado.");

const COMMAND_NAMESPACE = "s";
const SYNCING_MSG = "§eSincronizando datos, intenta en 2 segundos...";
const playerIdToName = new Map();
const activePlayerChains = new Set();
const activeBackpackOps = new Set();
const activePetOps = new Set();
const harvestCooldowns = new Map();

// === HELPERS DE HIDRATACION, UI SEGURA, PROTECCIONES Y ECONOMIA ===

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

function spawnPetSparkle(dim, pos, rgb = null) {
  if (!dim || !pos) return;
  try {
    const molang = new MolangVariableMap();
    molang.setFloat("variable.r", rgb ? rgb[0] : 0.25);
    molang.setFloat("variable.g", rgb ? rgb[1] : 0.92);
    molang.setFloat("variable.b", rgb ? rgb[2] : 0.78);
    dim.spawnParticle("fcx:sp_pet_sparkle", { x: pos.x, y: pos.y + 0.65, z: pos.z }, molang);
  } catch (e) {
    try {
      dim.spawnParticle("fcx:sp_pet_sparkle", { x: pos.x, y: pos.y + 0.65, z: pos.z });
    } catch (e2) {}
  }
}

function grantPlayerBreakGrace(player, durationMs = 3000) {
  if (!Boolean(player?.isValid)) return 0;
  try {
    const until = Date.now() + durationMs;
    const prev = Number(player.getDynamicProperty(BREAK_GRACE_PROP) || 0);
    if (until > prev) player.setDynamicProperty("fcx_ac_break_grace_until", until);
    return Math.max(prev, until);
  } catch (e) {
    return grantAnticheatBreakGrace(player, durationMs);
  }
}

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

function canPlayerModifyBlockAt(player, pos, dimId, actionType = "break", cachedCtx = null) {
  const ctx = cachedCtx || getProtectionContext(player);
  const res = evaluateBlockPermission(player, pos, dimId, ctx);
  if (!res.allowed) return false;
  if (typeof globalThis.__protection_check_v1__ === "function") {
    try {
      if (!globalThis.__protection_check_v1__(player, pos, dimId, actionType)) return false;
    } catch (e) {}
  }
  return true;
}

// === ECONOMIA COMPARTIDA (MONEY + TARJETA DE DEBITO CURRENCY_ADDON) ===

function getMoneyObjective() {
  let obj = world.scoreboard.getObjective("money");
  if (!obj) {
    try {
      obj = world.scoreboard.addObjective("money", "§e$ Dinero");
    } catch (e) {}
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
    txType: String(type || "survival_plus"),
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
    logBankTransaction(player.name, "compra_survival_plus", price, reason);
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
      txType: "compra_survival_plus",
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
      txType: "reembolso_survival_plus",
      details: "Reembolso automático a ahorros (Débito)",
    });
    notifyCurrencyWealthPing(player.name);
  }
}

// === UTILIDADES DE INVENTARIO Y HERRAMIENTAS ===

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

function getToolEnchants(itemStack) {
  const result = { unbreaking: 0, fortune: 0, silkTouch: false };
  if (!itemStack) return result;
  try {
    const enchComp = itemStack.getComponent?.("minecraft:enchantable");
    const list = enchComp?.getEnchantments?.() || [];
    for (const e of list) {
      const id = String(e?.type?.id || e?.type || "").toLowerCase();
      const lvl = Math.max(1, Math.floor(Number(e?.level) || 1));
      if (id.includes("unbreaking")) result.unbreaking = Math.max(result.unbreaking, lvl);
      else if (id.includes("fortune")) result.fortune = Math.max(result.fortune, lvl);
      else if (id.includes("silk_touch")) result.silkTouch = true;
    }
  } catch (e) {}
  return result;
}

function canContainerFit(container, templateItem, amount) {
  if (!container || !templateItem || amount <= 0) return false;
  const maxStack = Math.max(1, Number(templateItem.maxAmount || 64));
  let remaining = amount;
  for (let i = 0; i < container.size; i++) {
    const slot = container.getItem(i);
    if (!slot) {
      remaining -= maxStack;
    } else if (slot.typeId === templateItem.typeId && slot.amount < maxStack) {
      try {
        if (typeof slot.isStackableWith === "function" && slot.isStackableWith(templateItem)) {
          remaining -= (maxStack - slot.amount);
        }
      } catch (e) {}
    }
    if (remaining <= 0) return true;
  }
  return false;
}

function spawnGroupedDrops(dim, pos, dropMap) {
  if (!dim || !pos || !dropMap) return;
  const center = { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 };
  for (const [typeId, totalRaw] of Object.entries(dropMap)) {
    let remaining = Math.floor(Number(totalRaw) || 0);
    if (remaining <= 0) continue;
    try {
      const probe = new ItemStack(typeId, 1);
      const maxStack = Math.max(1, Number(probe.maxAmount || 64));
      while (remaining > 0) {
        const count = Math.min(remaining, maxStack);
        dim.spawnItem(new ItemStack(typeId, count), center);
        remaining -= count;
      }
    } catch (e) {}
  }
}

function applyToolWear(player, toolTypeId, brokenCount, unbreakingLevel) {
  if (!Boolean(player?.isValid) || brokenCount <= 0) return { brokenMore: false };
  try {
    if (player.getGameMode?.() === GameMode.creative) return { brokenMore: false };
  } catch (e) {}
  const tool = getMainhandItem(player);
  if (!tool || tool.typeId !== toolTypeId) return { stop: true, reason: "tool_changed" };
  const dur = tool.getComponent?.("minecraft:durability");
  if (!dur) return { stop: false };
  const maxDur = Number(dur.maxDurability || 0);
  if (maxDur <= 0) return { stop: false };
  let damage = Number(dur.damage || 0);
  const prob = 1 / (Math.max(0, unbreakingLevel) + 1);
  for (let i = 0; i < brokenCount; i++) {
    if (maxDur - damage <= 1) {
      dur.damage = Math.max(0, maxDur - 1);
      setMainhandItem(player, tool);
      return { stop: true, reason: "low_durability" };
    }
    if (Math.random() < prob) damage++;
  }
  if (maxDur - damage <= 1) {
    dur.damage = Math.max(0, maxDur - 1);
    setMainhandItem(player, tool);
    return { stop: true, reason: "low_durability" };
  }
  dur.damage = damage;
  setMainhandItem(player, tool);
  return { stop: false };
}

function getToolRemainingDurabilityBudget(player, toolTypeId) {
  try {
    if (player.getGameMode?.() === GameMode.creative) return 9999;
  } catch (e) {}
  const tool = getMainhandItem(player);
  if (!tool || tool.typeId !== toolTypeId) return 0;
  const dur = tool.getComponent?.("minecraft:durability");
  if (!dur || !dur.maxDurability) return 9999;
  return Math.max(0, dur.maxDurability - Number(dur.damage || 0) - 1);
}

function applyMildExhaustion(player, blocksCount) {
  if (!Boolean(player?.isValid) || blocksCount <= 0) return;
  try {
    if (player.getGameMode?.() === GameMode.creative) return;
  } catch (e) {}
  try {
    const exh = player.getComponent?.("minecraft:player.exhaustion");
    if (exh && typeof exh.setCurrentValue === "function") {
      const cap = Number(exh.effectiveMax || 4);
      const next = Math.min(cap, Number(exh.currentValue || 0) + blocksCount * 0.08);
      exh.setCurrentValue(next);
    }
  } catch (e) {}
}

// === PREFERENCIAS QOL (/s:qol) ===

function loadQolPrefs(player) {
  const raw = globalThis.__sqlite_get_prop_v2__?.(ADDON_ID, player, QOL_PREFS_KEY);
  const parsed = safeJsonParse(raw, {});
  return {
    treeFeller: parsed?.treeFeller !== false,
    veinMiner: parsed?.veinMiner !== false,
    fastHarvest: parsed?.fastHarvest !== false,
  };
}

function saveQolPrefs(player, prefs) {
  globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, player, QOL_PREFS_KEY, {
    treeFeller: Boolean(prefs.treeFeller),
    veinMiner: Boolean(prefs.veinMiner),
    fastHarvest: Boolean(prefs.fastHarvest),
  }, { immediate: true });
}

function openQolPrefsMenu(player) {
  if (!requireHydratedOrWarn(player)) return;
  const prefs = loadQolPrefs(player);
  const form = new ActionFormData()
    .title("§2§lSurvival+ §8· §fPreferencias QoL")
    .body(
      "§7Activa o desactiva tus utilidades de recolección:\n" +
      `§8• §fTala Inteligente: ${prefs.treeFeller ? "§aACTIVA" : "§cINACTIVA"} §7(Agáchate + Hacha)\n` +
      `§8• §fMinería en Veta: ${prefs.veinMiner ? "§aACTIVA" : "§cINACTIVA"} §7(Agáchate + Pico)\n` +
      `§8• §fCosecha Rápida: ${prefs.fastHarvest ? "§aACTIVA" : "§cINACTIVA"} §7(Clic derecho cultivo)`
    )
    .button(`🌳 Tala Inteligente: ${prefs.treeFeller ? "§2[ON]" : "§4[OFF]"}`)
    .button(`⛏ Minería en Veta: ${prefs.veinMiner ? "§2[ON]" : "§4[OFF]"}`)
    .button(`🌾 Cosecha Rápida: ${prefs.fastHarvest ? "§2[ON]" : "§4[OFF]"}`)
    .button("🎒 Abrir Mochila Táctica")
    .button("🐾 Silbato de Mascotas");

  safeOpenForm(player, form, (res) => {
    if (!requireHydratedOrWarn(player)) return;
    if (res.selection === 0) {
      prefs.treeFeller = !prefs.treeFeller;
      saveQolPrefs(player, prefs);
      player.playSound("random.click", { pitch: 1.1, volume: 0.7 });
      openQolPrefsMenu(player);
    } else if (res.selection === 1) {
      prefs.veinMiner = !prefs.veinMiner;
      saveQolPrefs(player, prefs);
      player.playSound("random.click", { pitch: 1.1, volume: 0.7 });
      openQolPrefsMenu(player);
    } else if (res.selection === 2) {
      prefs.fastHarvest = !prefs.fastHarvest;
      saveQolPrefs(player, prefs);
      player.playSound("random.click", { pitch: 1.1, volume: 0.7 });
      openQolPrefsMenu(player);
    } else if (res.selection === 3) {
      handleOpenBackpackCommand(player);
    } else if (res.selection === 4) {
      openPetsMenu(player);
    }
  });
}

// === MODULO 1: TALA INTELIGENTE, MINERIA EN VETA Y COSECHA RAPIDA ===

function detectNaturalCanopy(dim, originPos, candidateLogs) {
  const sample = [originPos, ...candidateLogs.slice(-16)];
  for (const pt of sample) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = 0; dy <= 2; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (dx === 0 && dy === 0 && dz === 0) continue;
          try {
            const blk = dim.getBlock({ x: pt.x + dx, y: pt.y + dy, z: pt.z + dz });
            if (blk && NATURAL_CANOPY_BLOCKS.has(blk.typeId)) return true;
          } catch (e) {}
        }
      }
    }
  }
  return false;
}

function tryConsumeSaplingFromPlayer(player, saplingId) {
  const container = getContainer(player);
  if (!container) return false;
  for (let i = 0; i < container.size; i++) {
    const slot = container.getItem(i);
    if (!slot || slot.typeId !== saplingId) continue;
    if (slot.amount <= 1) {
      container.setItem(i, undefined);
    } else {
      slot.amount -= 1;
      container.setItem(i, slot);
    }
    return true;
  }
  return false;
}

function tryAutoReplantTree(player, dim, basePos, saplingId, protCtx) {
  if (!saplingId || !canPlayerModifyBlockAt(player, basePos, dim.id, "place", protCtx)) return false;
  try {
    const baseBlock = dim.getBlock(basePos);
    const soilBlock = dim.getBlock({ x: basePos.x, y: basePos.y - 1, z: basePos.z });
    if (!baseBlock || !soilBlock) return false;
    if (baseBlock.typeId !== "minecraft:air") return false;
    if (!canReplantOnSoil(saplingId, soilBlock.typeId)) return false;
    tryConsumeSaplingFromPlayer(player, saplingId);
    baseBlock.setPermutation(BlockPermutation.resolve(saplingId));
    return true;
  } catch (e) {
    return false;
  }
}

function runBatchedChainBreak(player, dim, targets, batchSize, opts) {
  const pId = player.id;
  activePlayerChains.add(pId);
  grantPlayerBreakGrace(player, 3000);

  let idx = 0;
  let totalBroken = 0;
  let totalXp = 0;
  const dropTotals = {};
  const isCreative = (() => {
    try { return player.getGameMode?.() === GameMode.creative; } catch (e) { return false; }
  })();

  function finishChain(stopReason = "") {
    activePlayerChains.delete(pId);
    if (!isCreative && totalBroken > 0) {
      spawnGroupedDrops(dim, opts.originPos, dropTotals);
      if (totalXp > 0 && Boolean(player?.isValid)) {
        try { player.addExperience(totalXp); } catch (e) {}
      }
      applyMildExhaustion(player, totalBroken);
    }
    if (opts.replantSaplingId && Boolean(player?.isValid)) {
      tryAutoReplantTree(player, dim, opts.originPos, opts.replantSaplingId, opts.protCtx);
    }
    if (totalBroken > 0 && Boolean(player?.isValid)) {
      try {
        player.playSound("fcx.sp.qol_chain", { volume: 0.7, pitch: 1.05 });
        const label = opts.mode === "tree" ? "Tala Inteligente" : "Minería en Veta";
        const suffix = stopReason === "low_durability" ? " §e(Detenida: durabilidad al límite)" : "";
        player.onScreenDisplay?.setActionBar(`§a§l[Survival+] §f${label}: §e+${totalBroken} bloques${suffix}`);
      } catch (e) {}
    }
  }

  function step() {
    if (!Boolean(player?.isValid) || idx >= targets.length) {
      finishChain();
      return;
    }
    grantPlayerBreakGrace(player, 3000);

    const end = Math.min(idx + batchSize, targets.length);
    let brokenInBatch = 0;
    for (; idx < end; idx++) {
      const target = targets[idx];
      if (!canPlayerModifyBlockAt(player, target, dim.id, "break", opts.protCtx)) continue;
      const budget = isCreative ? 9999 : getToolRemainingDurabilityBudget(player, opts.toolTypeId);
      if (!isCreative && budget <= 0) {
        finishChain("low_durability");
        return;
      }
      try {
        const blk = dim.getBlock(target);
        if (!blk || !opts.isStillTarget(blk.typeId)) continue;
        const brokenType = blk.typeId;
        blk.setType("minecraft:air");
        brokenInBatch++;
        totalBroken++;
        if (!isCreative) {
          const dropInfo = opts.computeDrop(brokenType);
          if (dropInfo?.id && dropInfo.count > 0) {
            dropTotals[dropInfo.id] = (dropTotals[dropInfo.id] || 0) + dropInfo.count;
          }
          totalXp += Number(dropInfo?.xp || 0);
        }
      } catch (e) {}
    }

    if (brokenInBatch > 0 && !isCreative) {
      const wear = applyToolWear(player, opts.toolTypeId, brokenInBatch, opts.enchants.unbreaking);
      if (wear.stop) {
        finishChain(wear.reason || "");
        return;
      }
    }

    if (idx >= targets.length) {
      finishChain();
    } else {
      system.runTimeout(step, 1);
    }
  }

  system.runTimeout(step, 1);
}

world.afterEvents.playerBreakBlock.subscribe((event) => {
  try {
    const player = event.player;
    if (!Boolean(player?.isValid)) return;
    if (!player.isSneaking) return;
    if (activePlayerChains.has(player.id)) return;
    if (!isAddonHydrated()) return;

    const tool = event.itemStackAfterBreak || getMainhandItem(player);
    if (!tool?.typeId) return;
    const brokenId = String(event.brokenBlockPermutation?.type?.id || "");
    if (!brokenId) return;

    const prefs = loadQolPrefs(player);
    const dim = event.dimension;
    const startPos = { x: event.block.x, y: event.block.y, z: event.block.z };
    const protCtx = getProtectionContext(player);

    // 1A. Tala Inteligente
    if (prefs.treeFeller && LOG_TO_SAPLING[brokenId] && isAxeTypeId(tool.typeId)) {
      if (!canPlayerModifyBlockAt(player, startPos, dim.id, "break", protCtx)) return;
      const budget = getToolRemainingDurabilityBudget(player, tool.typeId);
      if (budget <= 0) {
        player.onScreenDisplay?.setActionBar("§e[Survival+] §7Herramienta a 1 de durabilidad: tala detenida.");
        return;
      }

      const enchants = getToolEnchants(tool);
      const saplingId = LOG_TO_SAPLING[brokenId];
      const plan = planChainBlocks({
        startPos,
        dimId: dim.id,
        maxBlocks: MAX_TREE_LOGS - 1,
        minY: startPos.y - 1,
        maxRadiusXZ: 8,
        maxDeltaY: 32,
        getBlockType: (p) => {
          try { return dim.getBlock(p)?.typeId || ""; } catch (e) { return ""; }
        },
        isTargetBlock: (id) => id === brokenId,
        canModifyBlock: (p, d) => canPlayerModifyBlockAt(player, p, d, "break", protCtx),
      });

      const hasCanopy = detectNaturalCanopy(dim, startPos, plan.blocks);
      if (plan.blocks.length >= 2 && !hasCanopy) {
        player.onScreenDisplay?.setActionBar("§e[Survival+] §7Sin hojas naturales detectadas; tala inteligente omitida.");
        return;
      }
      if (plan.blocks.length === 0) {
        if (hasCanopy) tryAutoReplantTree(player, dim, startPos, saplingId, protCtx);
        return;
      }

      grantPlayerBreakGrace(player, 3000);
      runBatchedChainBreak(player, dim, plan.blocks, TREE_BATCH_SIZE, {
        mode: "tree",
        originPos: startPos,
        toolTypeId: tool.typeId,
        enchants,
        protCtx,
        replantSaplingId: hasCanopy ? saplingId : null,
        isStillTarget: (id) => id === brokenId,
        computeDrop: (typeId) => ({ id: typeId, count: 1, xp: 0 }),
      });
      return;
    }

    // 1B. Mineria en Veta
    const oreDef = ORE_DEFINITIONS[brokenId];
    if (prefs.veinMiner && oreDef) {
      const tier = getPickaxeTier(tool.typeId);
      if (tier < oreDef.minTier) return;
      if (!canPlayerModifyBlockAt(player, startPos, dim.id, "break", protCtx)) return;
      const budget = getToolRemainingDurabilityBudget(player, tool.typeId);
      if (budget <= 0) {
        player.onScreenDisplay?.setActionBar("§e[Survival+] §7Pico a 1 de durabilidad: minería detenida.");
        return;
      }

      const enchants = getToolEnchants(tool);
      const targetFamily = oreDef.family;
      const plan = planChainBlocks({
        startPos,
        dimId: dim.id,
        maxBlocks: MAX_VEIN_ORES - 1,
        maxRadiusXZ: 6,
        maxDeltaY: 8,
        getBlockType: (p) => {
          try { return dim.getBlock(p)?.typeId || ""; } catch (e) { return ""; }
        },
        isTargetBlock: (id) => ORE_DEFINITIONS[id]?.family === targetFamily,
        canModifyBlock: (p, d) => canPlayerModifyBlockAt(player, p, d, "break", protCtx),
      });

      if (plan.blocks.length === 0) return;

      grantPlayerBreakGrace(player, 3000);
      runBatchedChainBreak(player, dim, plan.blocks, VEIN_BATCH_SIZE, {
        mode: "vein",
        originPos: startPos,
        toolTypeId: tool.typeId,
        enchants,
        protCtx,
        replantSaplingId: null,
        isStillTarget: (id) => ORE_DEFINITIONS[id]?.family === targetFamily,
        computeDrop: (typeId) => {
          const def = ORE_DEFINITIONS[typeId];
          if (!def) return null;
          if (enchants.silkTouch) {
            return { id: def.silkId, count: 1, xp: 0 };
          }
          const count = computeOreDropCount(def, enchants.fortune);
          return { id: def.dropId, count, xp: def.xp || 0 };
        },
      });
    }
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "playerBreakBlock", category: "runtime" });
  }
});

// 1C. Cosecha Rapida (clic derecho sobre cultivo maduro)
world.afterEvents.playerInteractWithBlock.subscribe((event) => {
  try {
    const player = event.player;
    const block = event.block;
    if (!Boolean(player?.isValid) || !block) return;
    const cropDef = CROP_DEFINITIONS[block.typeId];
    if (!cropDef) return;
    if (!isAddonHydrated()) return;

    const prefs = loadQolPrefs(player);
    if (!prefs.fastHarvest) return;

    const now = Date.now();
    const cdKey = `${player.id}:${block.x}:${block.y}:${block.z}`;
    const prevCd = harvestCooldowns.get(cdKey) || 0;
    if (now - prevCd < 200) return;
    harvestCooldowns.set(cdKey, now);
    while (harvestCooldowns.size > 128) harvestCooldowns.delete(harvestCooldowns.keys().next().value);

    const perm = block.permutation;
    let stateName = cropDef.state;
    let stateVal = perm.getState(stateName);
    if (stateVal === undefined && cropDef.fallbackState) {
      stateName = cropDef.fallbackState;
      stateVal = perm.getState(stateName);
    }
    if (Number(stateVal) !== cropDef.mature) return;

    const dim = block.dimension;
    const pos = { x: block.x, y: block.y, z: block.z };
    if (!canPlayerModifyBlockAt(player, pos, dim.id, "break")) return;

    const mainTool = getMainhandItem(player);
    const { fortune } = getToolEnchants(mainTool);

    const drops = {};
    if (cropDef.sharedSeed) {
      const base = cropDef.minProduct + Math.floor(Math.random() * (cropDef.maxProduct - cropDef.minProduct + 1));
      const bonus = fortune > 0 ? Math.floor(Math.random() * (fortune + 1)) : 0;
      const harvestQty = Math.max(1, (base + bonus) - 1); // -1 semilla replantada
      drops[cropDef.productId] = harvestQty;
      if (block.typeId === "minecraft:potatoes" && Math.random() < 0.02) {
        drops["minecraft:poisonous_potato"] = 1;
      }
    } else {
      drops[cropDef.productId] = 1;
      const baseSeeds = cropDef.minSeeds + Math.floor(Math.random() * (cropDef.maxSeeds - cropDef.minSeeds + 1));
      const bonusSeeds = fortune > 0 ? Math.floor(Math.random() * (fortune + 1)) : 0;
      const extraSeeds = (baseSeeds + bonusSeeds) - 1; // -1 semilla replantada
      if (extraSeeds > 0) drops[cropDef.seedId] = extraSeeds;
    }

    block.setPermutation(perm.withState(stateName, 0));
    spawnGroupedDrops(dim, pos, drops);
    try {
      player.playSound("fcx.sp.qol_chain", { volume: 0.6, pitch: 1.2 });
    } catch (e) {}
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "fastHarvest", category: "runtime" });
  }
});

// === MODULO 2: MOCHILAS TACTICAS MEJORABLES (4 TIERS, SQLITE V3) ===

function loadBackpack(player, heldTier = 0) {
  const raw = globalThis.__sqlite_get_prop_v2__?.(ADDON_ID, player, BACKPACK_DB_KEY);
  const state = normalizeBackpackState(raw);
  const highestInvTier = findHighestBackpackInInventory(player).tier;
  const effectiveTier = resolveEffectiveBackpackTier(state.tier, heldTier, highestInvTier);
  if (effectiveTier > state.tier) {
    state.tier = effectiveTier;
    saveBackpack(player, state, false);
  }
  return state;
}

function saveBackpack(player, state, intentionalEmpty = false) {
  const clean = normalizeBackpackState(state);
  clean.updatedAt = Date.now();
  globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, player, BACKPACK_DB_KEY, clean, {
    immediate: true,
    intentional: Boolean(intentionalEmpty && clean.slots.length === 0),
  });
}

function findHighestBackpackInInventory(player) {
  let bestTier = 0;
  let bestSlot = -1;
  let bestItem = null;
  const container = getContainer(player);
  if (container) {
    for (let i = 0; i < container.size; i++) {
      const slot = container.getItem(i);
      const t = getBackpackTierFromId(slot?.typeId);
      if (t > bestTier) {
        bestTier = t;
        bestSlot = i;
        bestItem = slot;
      }
    }
  }
  const off = getOffhandItem(player);
  const offTier = getBackpackTierFromId(off?.typeId);
  if (offTier > bestTier) {
    bestTier = offTier;
    bestSlot = -2;
    bestItem = off;
  }
  return { tier: bestTier, slot: bestSlot, item: bestItem };
}

function replaceBackpackItemWithTier(player, targetTier) {
  const nextSpec = BACKPACK_TIERS[targetTier];
  if (!nextSpec) return false;
  const newItem = new ItemStack(nextSpec.id, 1);

  const main = getMainhandItem(player);
  const mainTier = getBackpackTierFromId(main?.typeId);
  if (mainTier > 0 && mainTier < targetTier) {
    if (setMainhandItem(player, newItem)) return true;
  }

  const container = getContainer(player);
  if (container) {
    for (let i = 0; i < container.size; i++) {
      const slot = container.getItem(i);
      const t = getBackpackTierFromId(slot?.typeId);
      if (t > 0 && t < targetTier) {
        container.setItem(i, newItem);
        return true;
      }
    }
  }

  const off = getOffhandItem(player);
  const offTier = getBackpackTierFromId(off?.typeId);
  if (offTier > 0 && offTier < targetTier) {
    if (setOffhandItem(player, newItem)) return true;
  }
  return false;
}

function formatSlotSummary(record) {
  const baseName = record.nameTag ? `§f${record.nameTag} §8(${friendlyItemName(record.typeId)})` : `§f${friendlyItemName(record.typeId)}`;
  const tags = [];
  if (record.enchants && record.enchants.length > 0) tags.push(`§b✦${record.enchants.length}enc`);
  if (record.damage > 0) tags.push(`§c-${record.damage}uso`);
  const extra = tags.length > 0 ? ` ${tags.join(" ")}` : "";
  return `${baseName} §ex${record.amount}${extra}`;
}

function openBackpackMenu(player, openedTier = 0) {
  if (!requireHydratedOrWarn(player)) return;
  if (activeBackpackOps.has(player.id)) return;
  const bp = loadBackpack(player, openedTier);
  const tierSpec = BACKPACK_TIERS[bp.tier] || BACKPACK_TIERS[1];
  const nextSpec = BACKPACK_TIERS[bp.tier + 1] || null;

  const form = new ActionFormData()
    .title(`§6§l${tierSpec.name}`)
    .body(
      `§7Nivel: §e${tierSpec.tier} / 4 §8| §7Ranuras: §a${bp.slots.length} §7/ §f${tierSpec.slots}\n` +
      "§8Almacenamiento táctico seguro en SQLite V3.\n" +
      "§8Nota: No admite Shulkers, Bundles, Mochilas ni Libros Escritos."
    )
    .button("📥 Guardar ítem del inventario\n§8Mano secundaria o ranuras")
    .button(`📤 Retirar ítems de la mochila\n§8${bp.slots.length} ranuras ocupadas`)
    .button(
      nextSpec
        ? `⬆ Mejorar a ${nextSpec.name}\n§6$${nextSpec.upgradeCost.toLocaleString("en-US")} §8(${nextSpec.slots} ranuras)`
        : "✅ Nivel Máximo Alcanzado\n§536 ranuras desbloqueadas"
    );

  safeOpenForm(player, form, (res) => {
    if (res.selection === 0) openBackpackDepositMenu(player, bp.tier);
    else if (res.selection === 1) openBackpackWithdrawMenu(player, bp.tier);
    else if (res.selection === 2) {
      if (!nextSpec) {
        player.sendMessage("§5[Survival+] §dTu mochila ya está en el nivel máximo (Netherita, 36 ranuras).");
        return;
      }
      openBackpackUpgradeConfirm(player, bp.tier);
    }
  });
}

function openBackpackDepositMenu(player, openedTier = 0) {
  if (!requireHydratedOrWarn(player)) return;
  const bp = loadBackpack(player, openedTier);
  const tierSpec = BACKPACK_TIERS[bp.tier] || BACKPACK_TIERS[1];
  const container = getContainer(player);
  if (!container) return;

  const entries = [];
  const offhand = getOffhandItem(player);
  if (offhand) {
    entries.push({ slotIndex: -2, item: offhand, labelPrefix: "§b[Mano Sec.] " });
  }
  for (let i = 0; i < container.size; i++) {
    const it = container.getItem(i);
    if (!it) continue;
    entries.push({ slotIndex: i, item: it, labelPrefix: "" });
  }

  if (entries.length === 0) {
    player.sendMessage("§e[Mochila] §7No llevas ítems en tu inventario para guardar.");
    return;
  }

  const form = new ActionFormData()
    .title("§2📥 Guardar en Mochila")
    .body(`§7Ranuras usadas: §a${bp.slots.length} / ${tierSpec.slots}\n§7Selecciona un ítem para guardar:`);

  for (const e of entries) {
    const forbidden = isForbiddenBackpackItemId(e.item.typeId);
    const title = e.item.nameTag ? `${e.item.nameTag}` : friendlyItemName(e.item.typeId);
    const status = forbidden ? "§c[Bloqueado]" : `§ex${e.item.amount}`;
    form.button(`${e.labelPrefix}§f${title} ${status}`);
  }
  form.button("⬅ Volver");

  safeOpenForm(player, form, (res) => {
    if (res.selection >= entries.length) {
      openBackpackMenu(player, bp.tier);
      return;
    }
    const chosen = entries[res.selection];
    if (isForbiddenBackpackItemId(chosen.item.typeId)) {
      player.sendMessage("§c[Mochila] §7Ese ítem no puede guardarse en la mochila (shulker, bundle, mochila o libro escrito) para evitar pérdidas.");
      return;
    }
    const checkSer = serializeItemStack(chosen.item, 1);
    if (!checkSer.ok && checkSer.reason === "arena_kit_item") {
      player.sendMessage("§c[Mochila] §7Los ítems temporales de la Arena PvP (§8[Arena Pirotecnia]§7) no pueden guardarse en mochilas.");
      return;
    }
    if (chosen.item.amount === 1) {
      executeBackpackDeposit(player, chosen.slotIndex, chosen.item, 1, bp.tier);
      return;
    }
    const qtyForm = new ModalFormData()
      .title("📥 Cantidad a Guardar")
      .slider(`§7Ítem: §f${friendlyItemName(chosen.item.typeId)} §7(Disponible: ${chosen.item.amount})`, 1, chosen.item.amount, { valueStep: 1, defaultValue: chosen.item.amount });
    safeOpenForm(player, qtyForm, (qRes) => {
      const qty = Math.max(1, Math.min(chosen.item.amount, Math.floor(Number(qRes.formValues?.[0]) || chosen.item.amount)));
      executeBackpackDeposit(player, chosen.slotIndex, chosen.item, qty, bp.tier);
    });
  });
}

function executeBackpackDeposit(player, slotIndex, expectedItem, amount, openedTier) {
  if (!requireHydratedOrWarn(player)) return;
  if (activeBackpackOps.has(player.id)) return;
  activeBackpackOps.add(player.id);
  try {
    const container = getContainer(player);
    const liveItem = slotIndex === -2 ? getOffhandItem(player) : container?.getItem(slotIndex);
    if (!liveItem || liveItem.typeId !== expectedItem.typeId || liveItem.amount < amount) {
      player.sendMessage("§c[Mochila] §7El ítem cambió de ranura o ya no está disponible.");
      return;
    }
    const ser = serializeItemStack(liveItem, amount);
    if (!ser.ok) {
      player.sendMessage(
        ser.reason === "arena_kit_item"
          ? "§c[Mochila] §7Los ítems temporales de la Arena PvP (§8[Arena Pirotecnia]§7) no pueden guardarse."
          : "§c[Mochila] §7No se puede guardar ese tipo de ítem."
      );
      return;
    }
    const bp = loadBackpack(player, openedTier);
    const maxStack = Number(liveItem.maxAmount || 64);
    const added = addRecordToBackpackState(bp, ser.record, maxStack);
    if (!added.ok) {
      player.sendMessage(`§c[Mochila] §7Tu mochila está llena (${bp.slots.length}/${BACKPACK_TIERS[bp.tier].slots} ranuras).`);
      return;
    }

    // Mutacion atomica: primero descontar del inventario, si falla abortar
    const rem = liveItem.amount - amount;
    if (slotIndex === -2) {
      setOffhandItem(player, rem > 0 ? (() => { const c = liveItem.clone(); c.amount = rem; return c; })() : undefined);
    } else if (rem <= 0) {
      container.setItem(slotIndex, undefined);
    } else {
      const updated = liveItem.clone();
      updated.amount = rem;
      container.setItem(slotIndex, updated);
    }

    bp.slots = added.slots;
    saveBackpack(player, bp, false);
    player.playSound("random.pop", { pitch: 1.15, volume: 0.7 });
    player.sendMessage(`§a[Mochila] §fGuardado §e${friendlyItemName(ser.record.typeId)} x${amount}§f (${bp.slots.length}/${BACKPACK_TIERS[bp.tier].slots}).`);
    openBackpackMenu(player, bp.tier);
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "executeBackpackDeposit", category: "runtime" });
  } finally {
    activeBackpackOps.delete(player.id);
  }
}

function openBackpackWithdrawMenu(player, openedTier = 0) {
  if (!requireHydratedOrWarn(player)) return;
  const bp = loadBackpack(player, openedTier);
  const tierSpec = BACKPACK_TIERS[bp.tier] || BACKPACK_TIERS[1];
  if (bp.slots.length === 0) {
    player.sendMessage("§e[Mochila] §7Tu mochila está vacía.");
    return;
  }

  const form = new ActionFormData()
    .title("§e📤 Retirar de la Mochila")
    .body(`§7Ranuras ocupadas: §a${bp.slots.length} / ${tierSpec.slots}\n§7Toca una ranura para retirarla a tu inventario:`);

  for (let i = 0; i < bp.slots.length; i++) {
    form.button(`${formatSlotSummary(bp.slots[i])}\n§8Ranura #${i + 1}`);
  }
  form.button("⬅ Volver");

  safeOpenForm(player, form, (res) => {
    if (res.selection >= bp.slots.length) {
      openBackpackMenu(player, bp.tier);
      return;
    }
    executeBackpackWithdraw(player, res.selection, bp.tier);
  });
}

function executeBackpackWithdraw(player, slotIdx, openedTier) {
  if (!requireHydratedOrWarn(player)) return;
  if (activeBackpackOps.has(player.id)) return;
  activeBackpackOps.add(player.id);
  try {
    const bp = loadBackpack(player, openedTier);
    const record = bp.slots[slotIdx];
    if (!record) {
      player.sendMessage("§c[Mochila] §7Esa ranura ya fue retirada.");
      return;
    }
    const container = getContainer(player);
    if (!container) return;

    const itemStack = deserializeToItemStack(record, ItemStack, EnchantmentTypes);
    if (!itemStack) {
      player.sendMessage("§c[Mochila] §7Registro inválido en ranura.");
      return;
    }
    if (!canContainerFit(container, itemStack, itemStack.amount)) {
      player.sendMessage("§c[Mochila] §7No tienes suficiente espacio libre en tu inventario.");
      return;
    }

    // Transaccion atomica: quitar ranura y persistir primero, luego entregar; si falla addItem, restaurar
    const prevSlots = bp.slots.map((s) => ({ ...s }));
    bp.slots.splice(slotIdx, 1);
    saveBackpack(player, bp, bp.slots.length === 0);

    const leftover = container.addItem(itemStack);
    if (leftover && leftover.amount > 0) {
      bp.slots = prevSlots;
      saveBackpack(player, bp, false);
      player.sendMessage("§c[Mochila] §7Tu inventario se llenó inesperadamente; operación revertida sin pérdida.");
      return;
    }

    player.playSound("random.pop", { pitch: 0.9, volume: 0.75 });
    player.sendMessage(`§a[Mochila] §fRetiraste §e${friendlyItemName(record.typeId)} x${record.amount}§f.`);
    if (bp.slots.length > 0) openBackpackWithdrawMenu(player, bp.tier);
    else openBackpackMenu(player, bp.tier);
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "executeBackpackWithdraw", category: "runtime" });
  } finally {
    activeBackpackOps.delete(player.id);
  }
}

function openBackpackUpgradeConfirm(player, openedTier) {
  if (!requireHydratedOrWarn(player)) return;
  const bp = loadBackpack(player, openedTier);
  const nextSpec = BACKPACK_TIERS[bp.tier + 1];
  if (!nextSpec) return;

  const bal = getEffectiveBalance(player);
  const form = new ActionFormData()
    .title("§6⬆ Mejorar Mochila Táctica")
    .body(
      `§7Actual: §f${BACKPACK_TIERS[bp.tier].name} (${BACKPACK_TIERS[bp.tier].slots} ranuras)\n` +
      `§7Siguiente: §b${nextSpec.name} (${nextSpec.slots} ranuras)\n\n` +
      `§6Costo: §e$${nextSpec.upgradeCost.toLocaleString("en-US")}\n` +
      `§7Tu efectivo: §a$${bal.cash.toLocaleString("en-US")} §8| §7Ahorros: §b$${bal.savings.toLocaleString("en-US")}`
    )
    .button(`§a✔ Confirmar Mejora ($${nextSpec.upgradeCost.toLocaleString("en-US")})`)
    .button("⬅ Cancelar");

  safeOpenForm(player, form, (res) => {
    if (res.selection !== 0) {
      openBackpackMenu(player, bp.tier);
      return;
    }
    if (!requireHydratedOrWarn(player)) return;
    if (activeBackpackOps.has(player.id)) return;
    activeBackpackOps.add(player.id);
    try {
      const freshBp = loadBackpack(player, openedTier);
      const targetSpec = BACKPACK_TIERS[freshBp.tier + 1];
      if (!targetSpec) return;

      const pay = chargePlayerEconomy(player, targetSpec.upgradeCost, `Mejora a ${targetSpec.name}`);
      if (!pay.ok) {
        player.sendMessage(`§c[Mochila] §7Saldo insuficiente. Necesitas §6$${targetSpec.upgradeCost.toLocaleString("en-US")}§7.`);
        return;
      }

      freshBp.tier = targetSpec.tier;
      saveBackpack(player, freshBp, false);
      replaceBackpackItemWithTier(player, targetSpec.tier);
      spawnPetSparkle(player.dimension, player.location, [0.98, 0.82, 0.24]);
      try { player.playSound("random.levelup", { pitch: 1.15, volume: 0.9 }); } catch (e) {}
      player.sendMessage(`§a§l[Mochila] §r§f¡Mejorada a §b${targetSpec.name}§f (§a${targetSpec.slots} ranuras§f)!`);
    } finally {
      activeBackpackOps.delete(player.id);
    }
  });
}

function handleOpenBackpackCommand(player) {
  if (!requireHydratedOrWarn(player)) return;
  const highest = findHighestBackpackInInventory(player);
  if (highest.tier <= 0) {
    player.sendMessage("§c[Mochila] §7Debes llevar una §eMochila Táctica §7en tu inventario (craftéala o cómprala en §e/s:tienda§7).");
    return;
  }
  try { player.playSound("fcx.sp.backpack_open", { volume: 0.85, pitch: 1.0 }); } catch (e) {}
  openBackpackMenu(player, highest.tier);
}

// === MODULO 3: SILBATO DE MASCOTAS (GUARDAR, INVOCAR, LLAMAR Y REVIVIR) ===

function loadPetsState(owner) {
  const raw = globalThis.__sqlite_get_prop_v2__?.(ADDON_ID, owner, PETS_DB_KEY);
  return normalizePetsState(raw);
}

function savePetsState(owner, state, intentionalEmpty = false) {
  const clean = normalizePetsState(state);
  clean.updatedAt = Date.now();
  const isCompletelyEmpty = clean.stored.length === 0 && clean.fallen.length === 0;
  globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, owner, PETS_DB_KEY, clean, {
    immediate: true,
    intentional: Boolean(intentionalEmpty && isCompletelyEmpty),
  });
}

function getPetOwnerId(entity) {
  if (!entity) return "";
  try {
    const tame = entity.getComponent("minecraft:tameable");
    if (tame?.isTamed) {
      if (tame.tamedToPlayerId) return String(tame.tamedToPlayerId);
      if (tame.tamedToPlayer?.id) return String(tame.tamedToPlayer.id);
    }
  } catch (e) {}
  try {
    const mount = entity.getComponent("minecraft:tamemount");
    if (mount?.isTamed) {
      if (mount.tamedToPlayerId) return String(mount.tamedToPlayerId);
      if (mount.tamedToPlayer?.id) return String(mount.tamedToPlayer.id);
    }
  } catch (e) {}
  return "";
}

function isPetOwnedByPlayer(entity, player) {
  if (!entity || !player) return false;
  if (!SUPPORTED_PET_TYPES.has(entity.typeId)) return false;
  const ownerId = getPetOwnerId(entity);
  if (ownerId && ownerId === String(player.id)) return true;
  try {
    const mount = entity.getComponent("minecraft:tamemount");
    if (mount && typeof mount.isTamedToPlayer === "function" && mount.isTamedToPlayer(player)) return true;
  } catch (e) {}
  return false;
}

function hasMountStoredItems(entity) {
  try {
    const inv = entity.getComponent("minecraft:inventory")?.container;
    if (!inv) return false;
    for (let i = 0; i < inv.size; i++) {
      if (inv.getItem(i)) return true;
    }
  } catch (e) {}
  return false;
}

function extractPetSnapshot(entity) {
  const hpComp = entity.getComponent?.("minecraft:health");
  const varComp = entity.getComponent?.("minecraft:variant");
  const mvComp = entity.getComponent?.("minecraft:mark_variant");
  const colComp = entity.getComponent?.("minecraft:color");
  return {
    id: `pet_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    typeId: entity.typeId,
    nameTag: String(entity.nameTag || "").slice(0, 48),
    variant: Number.isFinite(varComp?.value) ? varComp.value : null,
    markVariant: Number.isFinite(mvComp?.value) ? mvComp.value : null,
    color: Number.isFinite(colComp?.value) ? colComp.value : null,
    hp: Number.isFinite(hpComp?.currentValue) ? Number(hpComp.currentValue.toFixed(1)) : 20,
    maxHp: Number.isFinite(hpComp?.effectiveMax) ? Number(hpComp.effectiveMax.toFixed(1)) : 20,
    savedAt: Date.now(),
  };
}

function formatPetLabel(pet) {
  const species = PET_SPECIES_LABEL[pet.typeId] || friendlyItemName(pet.typeId);
  return pet.nameTag ? `§f${pet.nameTag} §8(${species})` : `§f${species}`;
}

function findNearbyOwnedPets(player, maxDistance = 12) {
  try {
    const list = player.dimension.getEntities({
      location: player.location,
      maxDistance,
    });
    return list.filter((e) => e.id !== player.id && isPetOwnedByPlayer(e, player));
  } catch (e) {
    return [];
  }
}

function tryStoreSinglePet(player, petEntity) {
  if (!requireHydratedOrWarn(player)) return false;
  if (activePetOps.has(player.id)) return false;
  activePetOps.add(player.id);
  try {
    if (!petEntity || petEntity.isValid === false || !isPetOwnedByPlayer(petEntity, player)) {
      player.sendMessage("§c[Silbato] §7Esa mascota no te pertenece o ya no está disponible.");
      return false;
    }
    if (hasMountStoredItems(petEntity)) {
      player.sendMessage("§c[Silbato] §7Vacía las alforjas/cofre de tu montura antes de guardarla para no perder ítems.");
      return false;
    }

    const state = loadPetsState(player);
    const snap = extractPetSnapshot(petEntity);
    const added = addStoredPetToState(state, snap);
    if (!added.ok) {
      player.sendMessage(`§c[Silbato] §7Límite de §e${MAX_STORED_PETS} §7mascotas guardadas alcanzado.`);
      return false;
    }

    const pos = { x: petEntity.location.x, y: petEntity.location.y, z: petEntity.location.z };
    const dim = petEntity.dimension;
    savePetsState(player, added.state, false);
    petEntity.remove();
    spawnPetSparkle(dim, pos);
    try { player.playSound("fcx.sp.pet_whistle", { volume: 0.9, pitch: 1.05 }); } catch (e) {}
    player.sendMessage(`§a[Silbato] §fMascota guardada: ${formatPetLabel(snap)} §7(${added.state.stored.length}/${MAX_STORED_PETS}).`);
    return true;
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "tryStoreSinglePet", category: "runtime" });
    return false;
  } finally {
    activePetOps.delete(player.id);
  }
}

function findSafePetSpawnPos(player) {
  const dim = player.dimension;
  const dir = player.getViewDirection?.() || { x: 0, z: 1 };
  const hLen = Math.hypot(dir.x, dir.z) || 1;
  const base = player.location;
  const candidates = [
    { x: base.x + (dir.x / hLen) * 1.6, y: base.y, z: base.z + (dir.z / hLen) * 1.6 },
    { x: base.x + 1.4, y: base.y, z: base.z },
    { x: base.x - 1.4, y: base.y, z: base.z },
    { x: base.x, y: base.y, z: base.z },
  ];
  for (const c of candidates) {
    try {
      const b = dim.getBlock({ x: Math.floor(c.x), y: Math.floor(c.y), z: Math.floor(c.z) });
      const bUp = dim.getBlock({ x: Math.floor(c.x), y: Math.floor(c.y) + 1, z: Math.floor(c.z) });
      if (b && !b.isSolid && (!bUp || !bUp.isSolid)) return c;
    } catch (e) {}
  }
  return { x: base.x, y: base.y + 0.2, z: base.z };
}

function applyPetAttributesAfterSpawn(entity, player, pet, fullHeal = false) {
  try {
    const tame = entity.getComponent("minecraft:tameable");
    if (tame && typeof tame.tame === "function") tame.tame(player);
  } catch (e) {}
  try {
    const mount = entity.getComponent("minecraft:tamemount");
    if (mount && typeof mount.tameToPlayer === "function") mount.tameToPlayer(true, player);
  } catch (e) {}

  if (pet.nameTag) {
    try { entity.nameTag = pet.nameTag; } catch (e) {}
  }
  if (pet.color !== null && pet.color !== undefined) {
    try {
      const col = entity.getComponent("minecraft:color");
      if (col) col.value = Number(pet.color);
    } catch (e) {}
  }
  try {
    const hpComp = entity.getComponent("minecraft:health");
    if (hpComp && typeof hpComp.setCurrentValue === "function") {
      const maxVal = Number(hpComp.effectiveMax || pet.maxHp || 20);
      const targetHp = fullHeal ? maxVal : Math.max(1, Math.min(maxVal, Number(pet.hp || maxVal)));
      hpComp.setCurrentValue(targetHp);
    }
  } catch (e) {}
}

function executeSummonStoredPet(player, petIdx) {
  if (!requireHydratedOrWarn(player)) return;
  if (activePetOps.has(player.id)) return;
  activePetOps.add(player.id);
  try {
    const state = loadPetsState(player);
    const pet = state.stored[petIdx];
    if (!pet) return;
    const dim = player.dimension;
    const spawnPos = findSafePetSpawnPos(player);
    const spawned = dim.spawnEntity(pet.typeId, spawnPos);
    if (!spawned) {
      player.sendMessage("§c[Silbato] §7No se pudo invocar la mascota aquí.");
      return;
    }
    applyPetAttributesAfterSpawn(spawned, player, pet, false);

    state.stored.splice(petIdx, 1);
    savePetsState(player, state, state.stored.length === 0 && state.fallen.length === 0);
    spawnPetSparkle(dim, spawnPos);
    try { player.playSound("fcx.sp.pet_whistle", { volume: 0.95, pitch: 1.0 }); } catch (e) {}
    player.sendMessage(`§a[Silbato] §fHas invocado a ${formatPetLabel(pet)}§f!`);
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "executeSummonStoredPet", category: "runtime" });
  } finally {
    activePetOps.delete(player.id);
  }
}

function executeCallNearbyActivePets(player) {
  const pets = findNearbyOwnedPets(player, 64);
  if (pets.length === 0) {
    player.sendMessage("§e[Silbato] §7No hay mascotas tuyas activas cargadas en radio de 64 bloques.");
    return;
  }
  const dest = findSafePetSpawnPos(player);
  let moved = 0;
  for (const e of pets) {
    try {
      e.teleport(dest, { dimension: player.dimension });
      moved++;
    } catch (err) {}
  }
  spawnPetSparkle(player.dimension, dest, [0.35, 0.88, 1.0]);
  try { player.playSound("fcx.sp.pet_whistle", { volume: 0.95, pitch: 1.1 }); } catch (e) {}
  player.sendMessage(`§a[Silbato] §fAcudieron a tu llamado §e${moved} §fmascota(s).`);
}

function executeReviveFallenPet(player, fallenIdx) {
  if (!requireHydratedOrWarn(player)) return;
  if (activePetOps.has(player.id)) return;
  activePetOps.add(player.id);
  try {
    const state = loadPetsState(player);
    const pet = state.fallen[fallenIdx];
    if (!pet) return;

    const pay = chargePlayerEconomy(player, PET_REVIVE_COST, `Revivir mascota ${pet.nameTag || pet.typeId}`);
    if (!pay.ok) {
      player.sendMessage(`§c[Silbato] §7Necesitas §6$${PET_REVIVE_COST.toLocaleString("en-US")} §7para revivir a ${formatPetLabel(pet)}§7.`);
      return;
    }

    const dim = player.dimension;
    const spawnPos = findSafePetSpawnPos(player);
    let spawned = null;
    try {
      spawned = dim.spawnEntity(pet.typeId, spawnPos);
    } catch (e) {}
    if (!spawned) {
      refundPlayerEconomy(player, PET_REVIVE_COST, pay);
      player.sendMessage("§c[Silbato] §7No se pudo revocar/invocar en esta ubicación; dinero reembolsado.");
      return;
    }

    applyPetAttributesAfterSpawn(spawned, player, pet, true);
    state.fallen.splice(fallenIdx, 1);
    savePetsState(player, state, state.stored.length === 0 && state.fallen.length === 0);

    spawnPetSparkle(dim, spawnPos, [1.0, 0.86, 0.28]);
    try { player.playSound("fcx.sp.pet_revive", { volume: 0.96, pitch: 1.0 }); } catch (e) {}
    player.sendMessage(`§a§l[Silbato] §r§f¡Has revivido a ${formatPetLabel(pet)} §fcon vida completa!`);
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "executeReviveFallenPet", category: "runtime" });
  } finally {
    activePetOps.delete(player.id);
  }
}

function openPetsMenu(player) {
  if (!requireHydratedOrWarn(player)) return;
  const state = loadPetsState(player);
  const nearby = findNearbyOwnedPets(player, 12);

  const form = new ActionFormData()
    .title("§b§lSilbato de Mascotas")
    .body(
      `§7Guardadas: §a${state.stored.length} / ${MAX_STORED_PETS}\n` +
      `§7Caídas revivibles: §e${state.fallen.length} / ${MAX_FALLEN_PETS} §8(Revivir: $${PET_REVIVE_COST.toLocaleString("en-US")})\n` +
      `§7Cercanas (12b): §f${nearby.length}\n\n` +
      "§8Tip: Agáchate + usa el Silbato mirando a una mascota para guardarla al instante."
    )
    .button(`📥 Guardar mascota cercana\n§8${nearby.length} disponible(s) en 12 bloques`)
    .button(`🐾 Invocar mascota guardada\n§8${state.stored.length} en almacenamiento`)
    .button("📣 Llamar mascotas activas cercanas\n§8Teleporta mascotas en 64 bloques")
    .button(`✨ Revivir mascota caída\n§6$${PET_REVIVE_COST.toLocaleString("en-US")} §8(${state.fallen.length} caída(s))`);

  safeOpenForm(player, form, (res) => {
    if (res.selection === 0) {
      const freshNear = findNearbyOwnedPets(player, 12);
      if (freshNear.length === 0) {
        player.sendMessage("§e[Silbato] §7No se encontró ninguna mascota tuya domesticada dentro de 12 bloques.");
        return;
      }
      if (freshNear.length === 1) {
        tryStoreSinglePet(player, freshNear[0]);
        return;
      }
      const pick = new ActionFormData()
        .title("📥 Elegir Mascota a Guardar")
        .body("§7Selecciona cuál mascota guardar:");
      for (const e of freshNear) {
        const label = e.nameTag ? `${e.nameTag} (${PET_SPECIES_LABEL[e.typeId] || e.typeId})` : (PET_SPECIES_LABEL[e.typeId] || e.typeId);
        pick.button(`§f${label}`);
      }
      pick.button("⬅ Volver");
      safeOpenForm(player, pick, (pRes) => {
        if (pRes.selection < freshNear.length) tryStoreSinglePet(player, freshNear[pRes.selection]);
        else openPetsMenu(player);
      });
    } else if (res.selection === 1) {
      const freshState = loadPetsState(player);
      if (freshState.stored.length === 0) {
        player.sendMessage("§e[Silbato] §7No tienes mascotas guardadas.");
        return;
      }
      const invForm = new ActionFormData()
        .title("🐾 Invocar Mascota Guardada")
        .body("§7Elige una mascota para invocarla junto a ti:");
      for (const pet of freshState.stored) {
        invForm.button(`${formatPetLabel(pet)}\n§8HP ${pet.hp}/${pet.maxHp}`);
      }
      invForm.button("⬅ Volver");
      safeOpenForm(player, invForm, (sRes) => {
        if (sRes.selection < freshState.stored.length) executeSummonStoredPet(player, sRes.selection);
        else openPetsMenu(player);
      });
    } else if (res.selection === 2) {
      executeCallNearbyActivePets(player);
    } else if (res.selection === 3) {
      const freshState = loadPetsState(player);
      if (freshState.fallen.length === 0) {
        player.sendMessage("§e[Silbato] §7No tienes mascotas caídas pendientes de revivir.");
        return;
      }
      const revForm = new ActionFormData()
        .title("✨ Revivir Mascota Caída")
        .body(`§7Costo de resurrección mágica: §6$${PET_REVIVE_COST.toLocaleString("en-US")}\n§7Elige a quién traer de vuelta:`);
      for (const pet of freshState.fallen) {
        revForm.button(`${formatPetLabel(pet)}\n§6Revivir ($${PET_REVIVE_COST.toLocaleString("en-US")})`);
      }
      revForm.button("⬅ Volver");
      safeOpenForm(player, revForm, (rRes) => {
        if (rRes.selection < freshState.fallen.length) executeReviveFallenPet(player, rRes.selection);
        else openPetsMenu(player);
      });
    }
  });
}

// Uso de items custom (fcx:mochila_* y fcx:silbato_mascotas)
world.afterEvents.itemUse.subscribe((event) => {
  try {
    const player = event.source;
    const item = event.itemStack;
    if (!Boolean(player?.isValid) || !item?.typeId) return;

    const backpackTier = getBackpackTierFromId(item.typeId);
    if (backpackTier > 0) {
      if (!requireHydratedOrWarn(player)) return;
      try { player.playSound("fcx.sp.backpack_open", { volume: 0.85, pitch: 1.0 }); } catch (e) {}
      openBackpackMenu(player, backpackTier);
      return;
    }

    if (item.typeId === "fcx:silbato_mascotas") {
      if (!requireHydratedOrWarn(player)) return;
      if (player.isSneaking) {
        // Atajo rapido: buscar mascota en mira o mas cercana dentro de 12 bloques
        let target = null;
        try {
          const hits = player.getEntitiesFromViewDirection?.({ maxDistance: 10 }) || [];
          for (const h of hits) {
            if (isPetOwnedByPlayer(h.entity, player)) {
              target = h.entity;
              break;
            }
          }
        } catch (e) {}
        if (!target) {
          const nearby = findNearbyOwnedPets(player, 12);
          if (nearby.length > 0) target = nearby[0];
        }
        if (target) {
          tryStoreSinglePet(player, target);
          return;
        }
      }
      openPetsMenu(player);
    }
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "itemUse", category: "runtime" });
  }
});

// Auto-registro de muerte de mascotas domesticadas
world.afterEvents.entityDie.subscribe((event) => {
  try {
    const dead = event.deadEntity;
    if (!dead || !SUPPORTED_PET_TYPES.has(dead.typeId)) return;
    const ownerId = getPetOwnerId(dead);
    if (!ownerId) return;

    const onlineOwner = world.getAllPlayers().find((p) => String(p.id) === ownerId);
    const ownerKey = onlineOwner
      ? normalizePlayerName(onlineOwner.name)
      : playerIdToName.get(ownerId);
    if (!ownerKey) return;
    if (!isAddonHydrated()) return;

    const snap = extractPetSnapshot(dead);
    const state = loadPetsState(ownerKey);
    const added = addFallenPetToState(state, snap);
    if (!added.ok) return;
    savePetsState(ownerKey, added.state, false);

    if (onlineOwner && Boolean(onlineOwner.isValid)) {
      onlineOwner.sendMessage(
        `§c🐾 Tu mascota ${formatPetLabel(snap)} §cha caído. Usa tu §bSilbato de Mascotas §co §e/s:mascotas §cpara revivirla (§6$${PET_REVIVE_COST.toLocaleString("en-US")}§c).`
      );
    }
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "entityDie", category: "runtime" });
  }
});

// Cache ligera player.id -> nombre para atribuir muertes de mascotas incluso durante reconexion
world.afterEvents.playerSpawn.subscribe((event) => {
  try {
    const p = event.player;
    if (Boolean(p?.isValid) && p.id && p.name) {
      playerIdToName.set(String(p.id), normalizePlayerName(p.name));
    }
  } catch (e) {}
});

// === COMANDOS CUSTOM (/s:qol, /s:mochila, /s:mascotas) ===

function okCmd(msg) {
  return { status: CustomCommandStatus.Success, message: msg };
}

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
        return okCmd("Menú Survival+ abierto.");
      }
    );
  };

  register("qol", "Configura Tala Inteligente, Minería en Veta y Cosecha Rápida", openQolPrefsMenu);
  register("mochila", "Abre tu Mochila Táctica si llevas una en el inventario", handleOpenBackpackCommand);
  register("mascotas", "Abre el menú del Silbato de Mascotas (guardar, invocar y revivir)", openPetsMenu);
});
