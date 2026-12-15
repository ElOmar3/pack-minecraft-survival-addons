import {
  world,
  system,
  ItemStack,
  GameMode,
  EntityDamageCause,
  PlayerPermissionLevel,
  CommandPermissionLevel,
  CustomCommandStatus,
  MolangVariableMap,
  EquipmentSlot,
  BlockPermutation,
} from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { ErrorReporter } from "./ErrorReporter.js";
import {
  LETHALITY_MODE_DB_KEY,
  DEFAULT_LETHALITY_MODE,
  normalizeLethalityMode,
  getLethalityModeSpec,
  cycleLethalityMode,
  computeLethalDamageBreakdown,
  planPenetratingDamageWithTotem,
  computeArmorWearPoints,
  computeNextArmorDamage,
} from "./PyroLethalityLogic.js";
import {
  ARENA_CONFIG_DB_KEY,
  ARENA_SNAPSHOT_DB_KEY,
  ARENA_STATS_DB_KEY,
  ARENA_ROUND_SECONDS,
  ARENA_QUEUE_COUNTDOWN_SECONDS,
  ARENA_WIN_REWARD,
  ARENA_KILL_REWARD,
  ARENA_MIN_FREE_SLOTS,
  ARENA_SCAN_BATCH_SIZE,
  ARENA_RESTORE_BATCH_SIZE,
  ARENA_SUPPLY_INTERVAL_TICKS,
  ARENA_KIT_LORE,
  ARENA_STATUS,
  ARENA_MODE,
  ARENA_KIT_SPECS,
  ARENA_SUPPLY_EXOTICS,
  MAX_ARENA_SPAWNS,
  MIN_ARENA_SPAWNS,
  computeNormalizedBox,
  isPointInBox,
  evaluateArenaExplosionPolicy,
  serializeBlockToken,
  parseBlockToken,
  indexToBoxCoords,
  encodeArenaSnapshot,
  createArenaRestoreCursor,
  stepArenaRestoreBatch,
  isArenaKitItem,
  countEmptyInventorySlots,
  stripArenaKitItemsFromContainer,
  normalizeArenaConfig,
  isArenaReady,
  normalizeArenaStats,
  recordArenaPlayerResult,
  getTopArenaChampions,
  cleanPoint,
  cleanSpawnPoint,
} from "./PyroArenaLogic.js";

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
globalThis.__sqlite_local_addons_v3__.add("pyro_combat_addon");
globalThis.__sqlite_sync_complete_v2__.delete("pyro_combat_addon");
globalThis.__sqlite_request_sync_v3__("pyro_combat_addon", 0);
system.runTimeout(() => {
  // Si BDS descartó los stdin emitidos durante el arranque inicial, se re-solicita en vivo en tick 20.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("pyro_combat_addon");
    if (state && !state.complete && !state.degraded && (!state.lastPacketAt || (Date.now() - state.lastPacketAt) >= 1500)) {
      globalThis.__sqlite_request_sync_v3__("pyro_combat_addon", 1);
    }
  } catch (e) {}
}, 20);
system.runTimeout(() => {
  // Los relays V2 no entregaban una confirmación ordenada durante /reload.
  // Se solicita una sola reconciliación; con el relay V3 no hay segunda carga.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("pyro_combat_addon");
    if (!state || (!state.complete && Number(state.protocol || 0) < 3)) globalThis.__sqlite_request_sync_v3__("pyro_combat_addon", 2);
  } catch (e) {}
}, 120);
system.runTimeout(() => {
  // Sin demonio (mundo importado sin bridge) se opera en modo degradado tras ~10s: RAM es la fuente de verdad,
  // pero marcando escrituras unhydrated=true para que el demonio nunca permita vaciar la BD si llega tarde.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("pyro_combat_addon");
    if (state && !state.complete) {
      state.degraded = true;
      globalThis.__sqlite_sync_complete_v2__.set("pyro_combat_addon", Date.now());
      globalThis.__sqlite_flush_pending_v3__("pyro_combat_addon", true);
    }
  } catch (e) {}
}, 200);
system.runTimeout(() => {
  // Reconciliación tardía por si BDS demoró >10s en habilitar el transporte de comandos.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("pyro_combat_addon");
    if (state && !state.complete && !state.lastPacketAt) {
      try { console.warn("[SQLITE_REQUEST_SYNC] " + JSON.stringify({ addon: "pyro_combat_addon", protocol: 3, attempt: 3 })); } catch (e) {}
    }
  } catch (e) {}
}, 400);
// === FIN PERSISTENCIA SQLITE PUENTE V3 ===

const ADDON_ID = "pyro_combat_addon";
const PREFIX = "§8[§cPirotecnia§8]§r";
const COMMAND_NAMESPACE = "s";
const ADMIN_PERMISSION =
  CommandPermissionLevel.GameDirectors ??
  CommandPermissionLevel.Admin ??
  CommandPermissionLevel.Host ??
  CommandPermissionLevel.Owner ??
  CommandPermissionLevel.Any;

// === LIMITES GLOBALES ANTI-LAG ===
const MAX_ACTIVE_COMBAT_PROJECTILES = 12;
const MAX_ACTIVE_MINES = 16;
const MAX_ACTIVE_BARRELS = 20;
const MAX_ACTIVE_CHAOS_CAKES = 1; // compartido entre caos_50, apocalipsis_150, supernova_300 y armagedon_500
const MAX_ACTIVE_C4_PER_PLAYER = 6;
const MAX_ACTIVE_C4_GLOBAL = 24;
const MAX_ACTIVE_INFERNAL_TORITOS = 1;
const MAX_ACTIVE_AIRSTRIKES = 1;
const MAX_ACTIVE_SINGULARITIES = 1;
const MAX_ACTIVE_STORMS = 1;
const MAX_ACTIVE_TORNADOES = 1;
const MAX_ACTIVE_ORBITALS = 1;
const MAX_ACTIVE_WHEELS = 2;
const MAX_ACTIVE_DRAGONS = 1;
const MAX_ACTIVE_PRISMS = 1;
const MAX_ACTIVE_TOXIC_CLOUDS = 2;
const MAX_ACTIVE_METEOR_SHOWERS = 1;
const MAX_ACTIVE_CHRONO_DOMES = 1;
const MAX_ACTIVE_CATAPULTS = 12;
const MAX_ACTIVE_DRONES = 2;
const MAX_ACTIVE_PORTALS = 1;
const MAX_ACTIVE_TURRETS = 2;
const MAX_ACTIVE_PINATAS = 2;
const MAX_ACTIVE_BLIZZARDS = 1;
const MAX_ACTIVE_SAWBLADES = 3;
const COMBAT_PARTICLE_BUDGET = 80;
const MINE_BARREL_TTL_MS = 10 * 60 * 1000;
const C4_TTL_MS = 10 * 60 * 1000;
const CATAPULT_TTL_MS = 10 * 60 * 1000;
const TURRET_TTL_MS = 25 * 1000;
const SPAWN_SAFE_RADIUS = 36;

// === DYNAMIC PROPERTIES DE CONTROL ADMIN ===
const DP_BLOCK_BREAK = "fcx_pc_block_break";
const DP_PLAYER_DAMAGE = "fcx_pc_player_damage";
const ARMOR_SLOTS = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet];

// === ESTADO ARENA PVP (/s:arena) ===
const arenaRuntime = {
  status: ARENA_STATUS.IDLE,
  queue: [], // array de player.id
  countdownSec: 0,
  countdownTimerId: null,
  roundRemainingSec: 0,
  roundTickCounter: 0,
  roundIntervalId: null,
  isTestRound: false,
  participants: new Set(), // all playerIds that started round
  alive: new Set(), // living playerIds
  killsThisRound: new Map(), // playerId -> { name, count }
  lastAttacker: new Map(), // victimId -> { attackerId, attackerName, at }
  pendingLobbyReturn: new Set(), // playerIds died/left requiring lobby TP on respawn
  scanInProgress: false,
  restoreInProgress: false,
};
let cachedLethalityMode = DEFAULT_LETHALITY_MODE;
let arenaConfigCache = null;
let arenaSnapshotCache = null;
let arenaStatsCache = null;

// === IDENTIFICADORES DE ITEMS Y ENTIDAD ===
const PROP_ENTITY_ID = "fcx:pyro_combat_prop";

const ITEM_CARA_DIABLO = "fcx:cara_diablo";
const ITEM_GARRA_TIGRE = "fcx:garra_tigre";
const ITEM_BOMBA_NAPALM = "fcx:bomba_napalm";
const ITEM_MINA_CEBOLLON = "fcx:mina_cebollon";
const ITEM_BAZUCA_COHETE = "fcx:bazuca_cohete";
const ITEM_TRABUCO_CHISPAS = "fcx:trabuco_chispas";
const ITEM_VELA_BELICA = "fcx:vela_belica";
const ITEM_BUSCAPIES_CAZADOR = "fcx:buscapies_cazador";
const ITEM_BARRIL_POLVORA = "fcx:barril_polvora";
const ITEM_MANOJO_DINAMITA = "fcx:manojo_dinamita";
const ITEM_MORTERO_ARTILLERIA = "fcx:mortero_artilleria";
const ITEM_BATERIA_CAOS = "fcx:bateria_caos_50";

// Fase 2 (10 nuevos items)
const ITEM_BOMBA_CEGADORA = "fcx:bomba_cegadora";
const ITEM_GRANADA_CRIOGENICA = "fcx:granada_criogenica";
const ITEM_BOMBA_IMPULSO = "fcx:bomba_impulso";
const ITEM_TORPEDO_AGUA = "fcx:torpedo_agua";
const ITEM_CARGA_C4 = "fcx:carga_c4_polvora";
const ITEM_DETONADOR_REMOTO = "fcx:detonador_remoto";
const ITEM_TALADRO_TUNEL = "fcx:taladro_tunel";
const ITEM_TORITO_INFERNAL = "fcx:torito_infernal";
const ITEM_LLUVIA_COHETES = "fcx:lluvia_cohetes";
const ITEM_BATERIA_APOCALIPSIS = "fcx:bateria_apocalipsis_150";

// Fase 3 (10 nuevos items Arsenal Prohibido)
const ITEM_BOMBA_SINGULARIDAD = "fcx:bomba_singularidad";
const ITEM_COHETE_TORMENTA = "fcx:cohete_tormenta";
const ITEM_BOMBA_SISMICA = "fcx:bomba_sismica";
const ITEM_TORNADO_FUEGO = "fcx:tornado_fuego";
const ITEM_RAYO_ORBITAL = "fcx:rayo_orbital";
const ITEM_BOMBA_ANTIGRAVEDAD = "fcx:bomba_antigravedad";
const ITEM_GEISER_MAGMA = "fcx:geiser_magma";
const ITEM_ESFERA_PLASMA = "fcx:esfera_plasma";
const ITEM_ENJAMBRE_COHETES = "fcx:enjambre_cohetes";
const ITEM_BATERIA_SUPERNOVA = "fcx:bateria_supernova_300";

// Fase 4A (9 nuevos items Furia Cinetica)
const ITEM_RUEDA_CATALINA = "fcx:rueda_catalina";
const ITEM_DRAGON_FUEGO = "fcx:dragon_fuego";
const ITEM_PRISMA_LASER = "fcx:prisma_laser";
const ITEM_COHETE_HELICE = "fcx:cohete_helice";
const ITEM_BOMBA_TOXICA = "fcx:bomba_toxica";
const ITEM_LLUVIA_METEOROS = "fcx:lluvia_meteoros";
const ITEM_MINA_CATAPULTA = "fcx:mina_catapulta";
const ITEM_BOMBA_DOMINO = "fcx:bomba_domino";
const ITEM_BOMBA_CRONO = "fcx:bomba_crono";

// Fase 4B (9 nuevos items Autonomos, Caos Festivo y Armagedon 500 -> Hito 50)
const ITEM_DRON_KAMIKAZE = "fcx:dron_kamikaze";
const ITEM_BOMBA_PORTAL = "fcx:bomba_portal";
const ITEM_TORRETA_PIROTECNICA = "fcx:torreta_pirotecnica";
const ITEM_PINATA_EXPLOSIVA = "fcx:pinata_explosiva";
const ITEM_CADENA_TESLA = "fcx:cadena_tesla";
const ITEM_DISCO_SIERRA = "fcx:disco_sierra";
const ITEM_VENTISCA_GLACIAL = "fcx:ventisca_glacial";
const ITEM_FIESTA_CONFETI = "fcx:fiesta_confeti";
const ITEM_BATERIA_ARMAGEDON = "fcx:bateria_armagedon_500";

const PHASE12_PYRO_ITEMS = [
  ITEM_CARA_DIABLO,
  ITEM_GARRA_TIGRE,
  ITEM_BOMBA_NAPALM,
  ITEM_MINA_CEBOLLON,
  ITEM_BAZUCA_COHETE,
  ITEM_TRABUCO_CHISPAS,
  ITEM_VELA_BELICA,
  ITEM_BUSCAPIES_CAZADOR,
  ITEM_BARRIL_POLVORA,
  ITEM_MANOJO_DINAMITA,
  ITEM_MORTERO_ARTILLERIA,
  ITEM_BATERIA_CAOS,
  ITEM_BOMBA_CEGADORA,
  ITEM_GRANADA_CRIOGENICA,
  ITEM_BOMBA_IMPULSO,
  ITEM_TORPEDO_AGUA,
  ITEM_CARGA_C4,
  ITEM_DETONADOR_REMOTO,
  ITEM_TALADRO_TUNEL,
  ITEM_TORITO_INFERNAL,
  ITEM_LLUVIA_COHETES,
  ITEM_BATERIA_APOCALIPSIS,
];

const PHASE3_PYRO_ITEMS = [
  ITEM_BOMBA_SINGULARIDAD,
  ITEM_COHETE_TORMENTA,
  ITEM_BOMBA_SISMICA,
  ITEM_TORNADO_FUEGO,
  ITEM_RAYO_ORBITAL,
  ITEM_BOMBA_ANTIGRAVEDAD,
  ITEM_GEISER_MAGMA,
  ITEM_ESFERA_PLASMA,
  ITEM_ENJAMBRE_COHETES,
  ITEM_BATERIA_SUPERNOVA,
];

const PHASE4A_PYRO_ITEMS = [
  ITEM_RUEDA_CATALINA,
  ITEM_DRAGON_FUEGO,
  ITEM_PRISMA_LASER,
  ITEM_COHETE_HELICE,
  ITEM_BOMBA_TOXICA,
  ITEM_LLUVIA_METEOROS,
  ITEM_MINA_CATAPULTA,
  ITEM_BOMBA_DOMINO,
  ITEM_BOMBA_CRONO,
];

const PHASE4B_PYRO_ITEMS = [
  ITEM_DRON_KAMIKAZE,
  ITEM_BOMBA_PORTAL,
  ITEM_TORRETA_PIROTECNICA,
  ITEM_PINATA_EXPLOSIVA,
  ITEM_CADENA_TESLA,
  ITEM_DISCO_SIERRA,
  ITEM_VENTISCA_GLACIAL,
  ITEM_FIESTA_CONFETI,
  ITEM_BATERIA_ARMAGEDON,
];

const ALL_PYRO_ITEMS = [
  ...PHASE12_PYRO_ITEMS,
  ...PHASE3_PYRO_ITEMS,
  ...PHASE4A_PYRO_ITEMS,
  ...PHASE4B_PYRO_ITEMS,
];

const ALL_PYRO_ITEM_SET = new Set(ALL_PYRO_ITEMS);

const COOLDOWNS_MS = {
  [ITEM_CARA_DIABLO]: 2500,
  [ITEM_GARRA_TIGRE]: 3000,
  [ITEM_BOMBA_NAPALM]: 3500,
  [ITEM_MINA_CEBOLLON]: 3000,
  [ITEM_BAZUCA_COHETE]: 3500,
  [ITEM_TRABUCO_CHISPAS]: 2200,
  [ITEM_VELA_BELICA]: 5000,
  [ITEM_BUSCAPIES_CAZADOR]: 3500,
  [ITEM_BARRIL_POLVORA]: 1500,
  [ITEM_MANOJO_DINAMITA]: 3000,
  [ITEM_MORTERO_ARTILLERIA]: 8000,
  [ITEM_BATERIA_CAOS]: 90000,
  [ITEM_BOMBA_CEGADORA]: 2500,
  [ITEM_GRANADA_CRIOGENICA]: 3500,
  [ITEM_BOMBA_IMPULSO]: 2000,
  [ITEM_TORPEDO_AGUA]: 3000,
  [ITEM_CARGA_C4]: 1000,
  [ITEM_DETONADOR_REMOTO]: 1500,
  [ITEM_TALADRO_TUNEL]: 4000,
  [ITEM_TORITO_INFERNAL]: 25000,
  [ITEM_LLUVIA_COHETES]: 15000,
  [ITEM_BATERIA_APOCALIPSIS]: 150000,
  [ITEM_BOMBA_SINGULARIDAD]: 12000,
  [ITEM_COHETE_TORMENTA]: 10000,
  [ITEM_BOMBA_SISMICA]: 5000,
  [ITEM_TORNADO_FUEGO]: 20000,
  [ITEM_RAYO_ORBITAL]: 25000,
  [ITEM_BOMBA_ANTIGRAVEDAD]: 6000,
  [ITEM_GEISER_MAGMA]: 5000,
  [ITEM_ESFERA_PLASMA]: 4000,
  [ITEM_ENJAMBRE_COHETES]: 7000,
  [ITEM_BATERIA_SUPERNOVA]: 210000,
  [ITEM_RUEDA_CATALINA]: 8000,
  [ITEM_DRAGON_FUEGO]: 16000,
  [ITEM_PRISMA_LASER]: 18000,
  [ITEM_COHETE_HELICE]: 4000,
  [ITEM_BOMBA_TOXICA]: 6000,
  [ITEM_LLUVIA_METEOROS]: 22000,
  [ITEM_MINA_CATAPULTA]: 3000,
  [ITEM_BOMBA_DOMINO]: 4500,
  [ITEM_BOMBA_CRONO]: 20000,
  [ITEM_DRON_KAMIKAZE]: 12000,
  [ITEM_BOMBA_PORTAL]: 14000,
  [ITEM_TORRETA_PIROTECNICA]: 20000,
  [ITEM_PINATA_EXPLOSIVA]: 10000,
  [ITEM_CADENA_TESLA]: 6000,
  [ITEM_DISCO_SIERRA]: 5000,
  [ITEM_VENTISCA_GLACIAL]: 14000,
  [ITEM_FIESTA_CONFETI]: 6000,
  [ITEM_BATERIA_ARMAGEDON]: 300000,
};

// === ESTADO EN MEMORIA ===
const activeProjectiles = new Map(); // id -> { entityId, startedAt }
const activeMines = new Map(); // entityId -> state
const activeBarrels = new Map(); // entityId -> state
const activeC4 = new Map(); // entityId -> state
const activeChaosCakes = new Map(); // entityId -> { entityId, startedAt, expiresAt }
const activeInfernalToritos = new Map(); // entityId -> { entityId, startedAt }
const activeAirstrikes = new Map(); // id -> { entityId, startedAt }
const activeSingularities = new Map(); // id -> { entityId, startedAt, cancelled }
const activeStorms = new Map(); // id -> { entityId, startedAt, cancelled }
const activeTornadoes = new Map(); // id -> { entityId, startedAt, cancelled }
const activeOrbitals = new Map(); // id -> { entityId, startedAt, cancelled }
const activeWheels = new Map(); // id -> { entityId, startedAt, cancelled }
const activeDragons = new Map(); // id -> { entityId, startedAt, cancelled }
const activePrisms = new Map(); // id -> { entityId, startedAt, cancelled }
const activeToxicClouds = new Map(); // id -> { id, dimId, center, startedAt, expiresAt, cancelled, reactiveReadyAt, actorId }
const activeMeteorShowers = new Map(); // id -> { entityId, startedAt, cancelled }
const activeChronoDomes = new Map(); // id -> { entityId, startedAt, cancelled }
const activeCatapults = new Map(); // entityId -> state
const activeDominoBombs = new Map(); // id -> { entityId, startedAt, cancelled }
const activeDrones = new Map(); // id -> { entityId, startedAt, cancelled }
const activePortals = new Map(); // id -> { entityId, startedAt, cancelled }
const activeTurrets = new Map(); // entityId -> state
const activePinatas = new Map(); // entityId -> state
const activeBlizzards = new Map(); // id -> { entityId, startedAt, cancelled }
const activeSawblades = new Map(); // id -> { entityId, startedAt, cancelled }
const playerCooldowns = new Map(); // `${playerId}:${itemId}` -> expiresAtMs
const actionBarThrottle = new Map(); // playerId -> lastTick
const useLocks = new Set();

let particleBudgetTick = -1;
let particleBudgetUsed = 0;
let nextSeqId = 1;
let suppressAllExplosionDamageTick = -1;
let controlledExplosionCtx = null; // { tick, attackerId }

// === UTILIDADES BASE ===

function isValidEntity(ent) {
  return Boolean(ent && ent.isValid);
}

function isValidPlayer(player) {
  return Boolean(player && player.typeId === "minecraft:player" && player.isValid);
}

function isPyroAdmin(player) {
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

function isBlockBreakEnabled() {
  try {
    const v = world.getDynamicProperty(DP_BLOCK_BREAK);
    return v === undefined ? true : Boolean(v);
  } catch (e) {
    return true;
  }
}

function isPlayerDamageEnabled() {
  try {
    const v = world.getDynamicProperty(DP_PLAYER_DAMAGE);
    return v === undefined ? true : Boolean(v);
  } catch (e) {
    return true;
  }
}

function setWorldToggle(key, value) {
  try {
    world.setDynamicProperty(key, Boolean(value));
    return true;
  } catch (e) {
    ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "setWorldToggle", category: "runtime" });
    return false;
  }
}

// === MODO DE LETALIDAD Y ARENA PERSISTENCIA SQLITE V3 ===

function getLethalityMode() {
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ === "function") {
      const stored = globalThis.__sqlite_get_prop_v2__(ADDON_ID, "world", LETHALITY_MODE_DB_KEY);
      if (stored !== undefined && stored !== null) {
        cachedLethalityMode = normalizeLethalityMode(stored);
      }
    }
  } catch (e) {}
  return cachedLethalityMode;
}

function setLethalityMode(mode) {
  const clean = normalizeLethalityMode(mode);
  cachedLethalityMode = clean;
  try {
    globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, "world", LETHALITY_MODE_DB_KEY, clean, { immediate: true });
  } catch (e) {}
  return clean;
}

function getArenaConfig() {
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ === "function" && globalThis.__sqlite_is_hydrated_v3__?.(ADDON_ID)) {
      const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, "world", ARENA_CONFIG_DB_KEY);
      if (raw !== undefined && raw !== null) {
        arenaConfigCache = normalizeArenaConfig(globalThis.__sqlite_read_json_v3__?.(raw, raw));
        return arenaConfigCache;
      }
    }
  } catch (e) {}
  if (!arenaConfigCache) arenaConfigCache = normalizeArenaConfig({});
  return arenaConfigCache;
}

function saveArenaConfig(cfg, intentional = false) {
  const clean = normalizeArenaConfig({ ...cfg, updatedAt: Date.now() });
  arenaConfigCache = clean;
  try {
    globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, "world", ARENA_CONFIG_DB_KEY, clean, {
      immediate: true,
      intentional: Boolean(intentional),
    });
  } catch (e) {}
  return clean;
}

function getArenaSnapshot() {
  if (arenaSnapshotCache && arenaSnapshotCache.box && Array.isArray(arenaSnapshotCache.runs)) {
    return arenaSnapshotCache;
  }
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ === "function" && globalThis.__sqlite_is_hydrated_v3__?.(ADDON_ID)) {
      const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, "world", ARENA_SNAPSHOT_DB_KEY);
      const parsed = globalThis.__sqlite_read_json_v3__?.(raw, raw);
      if (parsed && typeof parsed === "object" && Array.isArray(parsed.runs)) {
        arenaSnapshotCache = parsed;
        return arenaSnapshotCache;
      }
    }
  } catch (e) {}
  return null;
}

function saveArenaSnapshot(snap) {
  arenaSnapshotCache = snap;
  try {
    globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, "world", ARENA_SNAPSHOT_DB_KEY, snap, { immediate: true });
  } catch (e) {}
  return snap;
}

function getArenaStats() {
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ === "function" && globalThis.__sqlite_is_hydrated_v3__?.(ADDON_ID)) {
      const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, "world", ARENA_STATS_DB_KEY);
      const parsed = globalThis.__sqlite_read_json_v3__?.(raw, raw);
      if (parsed && typeof parsed === "object") {
        arenaStatsCache = normalizeArenaStats(parsed);
        return arenaStatsCache;
      }
    }
  } catch (e) {}
  if (!arenaStatsCache) arenaStatsCache = {};
  return arenaStatsCache;
}

function saveArenaStats(stats) {
  const clean = normalizeArenaStats(stats);
  arenaStatsCache = clean;
  try {
    globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, "world", ARENA_STATS_DB_KEY, clean, { immediate: true });
  } catch (e) {}
  return clean;
}

function isArenaParticipant(playerOrId) {
  const pid = typeof playerOrId === "string" ? playerOrId : playerOrId?.id;
  if (!pid) return false;
  return arenaRuntime.status === ARENA_STATUS.ACTIVE && arenaRuntime.alive.has(pid);
}

function isPointInArenaCube(dimId, pos, margin = 0) {
  const cfg = getArenaConfig();
  if (!cfg.box) return false;
  return isPointInBox(dimId, pos, cfg.box, margin);
}

function evaluateArenaExplosion(dimId, pos, radius = 0) {
  const cfg = getArenaConfig();
  if (!cfg.box) {
    return { inArenaBox: false, inActiveArena: false, allowed: false, neutralized: false, clippedRadius: radius, reason: "no_arena" };
  }
  return evaluateArenaExplosionPolicy(dimId, pos, radius, arenaRuntime.status, cfg.box);
}

function isAreaBlockedRespectingArena(dimId, pos, radius = 0) {
  const arenaEval = evaluateArenaExplosion(dimId, pos, radius);
  if (arenaEval.inArenaBox) {
    if (arenaEval.inActiveArena && arenaEval.allowed) return { blocked: false, inActiveArena: true };
    return { blocked: true, reason: arenaEval.reason };
  }
  return isAreaBlockedByZoneOrSpawn(dimId, pos, radius);
}

function canEmitParticle(cost = 1) {
  const tick = system.currentTick;
  if (tick !== particleBudgetTick) {
    particleBudgetTick = tick;
    particleBudgetUsed = 0;
  }
  if (particleBudgetUsed + cost > COMBAT_PARTICLE_BUDGET) return false;
  particleBudgetUsed += cost;
  return true;
}

function spawnCombatParticle(dim, particleId, pos, rgb = null) {
  if (!dim || !pos || !canEmitParticle(1)) return false;
  try {
    if (rgb && typeof MolangVariableMap === "function") {
      const m = new MolangVariableMap();
      m.setFloat("variable.r", rgb[0]);
      m.setFloat("variable.g", rgb[1]);
      m.setFloat("variable.b", rgb[2]);
      dim.spawnParticle(particleId, pos, m);
    } else {
      dim.spawnParticle(particleId, pos);
    }
    return true;
  } catch (e) {
    return false;
  }
}

function playCombatSound(dim, soundId, pos, opts = {}) {
  if (!dim || !pos || !soundId) return;
  try {
    if (typeof dim.playSound === "function") {
      dim.playSound(soundId, pos, {
        volume: opts.volume ?? 1.0,
        pitch: opts.pitch ?? 1.0,
      });
      return;
    }
    const maxDist = opts.maxDistance ?? 72;
    const players = dim.getPlayers({ location: pos, maxDistance: maxDist });
    for (const p of players) {
      if (isValidPlayer(p)) {
        p.playSound(soundId, { location: pos, volume: opts.volume ?? 1.0, pitch: opts.pitch ?? 1.0 });
      }
    }
  } catch (e) {}
}

function showBlockedActionBar(player, message = "§cZona protegida: explosión neutralizada") {
  if (!isValidPlayer(player)) return;
  const nowTick = system.currentTick;
  const last = actionBarThrottle.get(player.id) ?? -999;
  if (nowTick - last < 16) return;
  actionBarThrottle.set(player.id, nowTick);
  try {
    player.onScreenDisplay.setActionBar(message);
  } catch (e) {}
}

function safeOpenForm(player, form, onSelect, onCancel = undefined, retryCount = 0) {
  if (!isValidPlayer(player)) return;
  form.show(player).then((response) => {
    if (!isValidPlayer(player)) return;
    if (response.canceled) {
      if (response.cancelationReason === "UserBusy" && retryCount < 5) {
        system.runTimeout(() => safeOpenForm(player, form, onSelect, onCancel, retryCount + 1), 10);
        return;
      }
      if (onCancel) system.run(() => onCancel(response));
      return;
    }
    system.run(() => {
      if (isValidPlayer(player)) onSelect(response);
    });
  }).catch((err) => {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "safeOpenForm", category: "ui" });
  });
}

// === INTEGRACIÓN CON PROTECTION_ADDON, HOME_SPAWN_ADDON Y NEWBIE_ADDON ===

function matchDimensionId(dim1, dim2) {
  if (!dim1 || !dim2) return false;
  return String(dim1).replace(/^minecraft:/, "") === String(dim2).replace(/^minecraft:/, "");
}

function loadProtectionZones() {
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ !== "function") return { ready: true, zones: [] };
    if (typeof globalThis.__sqlite_is_hydrated_v3__ === "function") {
      if (!globalThis.__sqlite_is_hydrated_v3__("protection_addon")) return { ready: false, zones: [] };
    } else if (typeof globalThis.__sqlite_is_ready_v3__ === "function" && !globalThis.__sqlite_is_ready_v3__("protection_addon")) {
      return { ready: false, zones: [] };
    }
    const raw = globalThis.__sqlite_get_prop_v2__("protection_addon", "world", "protecciones_db");
    const parsed = typeof globalThis.__sqlite_read_json_v3__ === "function"
      ? globalThis.__sqlite_read_json_v3__(raw, [])
      : (typeof raw === "string" ? JSON.parse(raw) : Array.isArray(raw) ? raw : []);
    return { ready: true, zones: Array.isArray(parsed) ? parsed : [] };
  } catch (e) {
    return { ready: false, zones: [] };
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

function isZoneIntersecting(pos, dimId, zone, buffer = 0) {
  if (!zone || zone.disabled === true || !zone.min || !zone.max) return false;
  if (!matchDimensionId(dimId, zone.dimension)) return false;
  const px = Math.floor(pos.x);
  const py = Math.floor(pos.y);
  const pz = Math.floor(pos.z);
  const b = Math.max(0, Math.ceil(buffer));
  const coversFullHeight = zone.zoneType !== "coliseum" && (
    zone.isAdmin === true || zone.isCommunity === true || zone.zoneType === "claim" || !zone.zoneType
  );
  const inXZ = px >= zone.min.x - b && px <= zone.max.x + b && pz >= zone.min.z - b && pz <= zone.max.z + b;
  if (!inXZ) return false;
  if (coversFullHeight) return true;
  return py >= zone.min.y - b && py <= zone.max.y + b;
}

function isAreaBlockedByZoneOrSpawn(dimId, pos, radius = 0) {
  // 1. Spawn principal
  const spawn = getServerSpawnInfo();
  if (matchDimensionId(dimId, spawn.dimension)) {
    const distXZ = Math.hypot(pos.x - spawn.x, pos.z - spawn.z);
    if (distXZ <= SPAWN_SAFE_RADIUS + Math.max(0, radius)) {
      return { blocked: true, reason: "spawn" };
    }
  }

  // 2. Zonas y claims de protection_addon (con buffer del radio de explosión)
  const { ready, zones } = loadProtectionZones();
  if (!ready) return { blocked: true, reason: "bridge_syncing" };

  for (const z of zones) {
    if (!isZoneIntersecting(pos, dimId, z, radius)) continue;
    // Safezones admin, zonas comunitarias y coliseos siempre neutralizan explosiones destructivas
    if (z.isAdmin === true || z.isCommunity === true || z.zoneType === "community" || z.zoneType === "coliseum" || z.zoneType === "safezone") {
      return { blocked: true, reason: "safezone" };
    }
    // Claims privados: bloquean si explosiones o PvP están desactivados
    if (z.flags?.explosions !== true || z.flags?.pvp === false) {
      return { blocked: true, reason: "claim" };
    }
  }

  return { blocked: false, reason: "wilderness" };
}

function hasNewbieImmunity(player) {
  if (!isValidPlayer(player)) return false;
  try {
    if (player.hasTag("newbie_pvp_immune")) return true;
    if (typeof globalThis.__sqlite_get_prop_v2__ === "function") {
      const until = Number(globalThis.__sqlite_get_prop_v2__("newbie_addon", player, "pvp_immune_until") || 0);
      if (until > Date.now()) return true;
    }
  } catch (e) {}
  return false;
}

function getPlayerClanKeySafe(player) {
  if (!isValidPlayer(player)) return "";
  try {
    if (typeof globalThis.__sqlite_get_prop_v2__ === "function") {
      const k = globalThis.__sqlite_get_prop_v2__("clans_addon", player, "clan_key");
      if (typeof k === "string" && k.trim()) return k.trim().toLowerCase();
    }
    if (typeof player.getTags === "function") {
      for (const tag of player.getTags()) {
        if (tag.startsWith("clan:")) return tag.slice(5).trim().toLowerCase();
      }
    }
  } catch (e) {}
  return "";
}

function areSameClan(playerA, playerB) {
  try {
    if (!isValidPlayer(playerA) || !isValidPlayer(playerB)) return false;
    if (playerA.id === playerB.id) return true;
    const clanA = getPlayerClanKeySafe(playerA);
    if (!clanA) return false;
    const clanB = getPlayerClanKeySafe(playerB);
    return Boolean(clanB && clanA === clanB);
  } catch (e) {
    return false;
  }
}

function isPlayerProtectedFromPvp(victim, attacker, opts = {}) {
  if (!isValidPlayer(victim)) return true;
  try {
    const gm = victim.getGameMode();
    if (gm === GameMode.Creative || gm === GameMode.Spectator) return true;
  } catch (e) {
    return true;
  }
  // Excepción controlada dentro de Arena PvP ACTIVE para participantes dentro del volumen
  if (opts.inActiveArena && isArenaParticipant(victim) && isPointInArenaCube(victim.dimension.id, victim.location, 0)) {
    return false;
  }
  if (!isPlayerDamageEnabled()) return true;
  if (hasNewbieImmunity(victim)) return true;
  if (attacker && isValidPlayer(attacker) && attacker.id !== victim.id && hasNewbieImmunity(attacker)) {
    return true;
  }
  const victimZone = isAreaBlockedByZoneOrSpawn(victim.dimension.id, victim.location, 0);
  if (victimZone.blocked) return true;
  return false;
}

function isTamedPet(entity) {
  if (!isValidEntity(entity)) return false;
  try {
    const tame = entity.getComponent("minecraft:tameable");
    return Boolean(tame?.isTamed === true);
  } catch (e) {
    return false;
  }
}

function grantAnticheatMoveGrace(entity, durationMs = 4500) {
  if (!entity || entity.typeId !== "minecraft:player") return;
  try {
    const until = Date.now() + durationMs;
    const prev = Number(entity.getDynamicProperty?.("fcx_ac_move_grace_until") || 0);
    if (until > prev) entity.setDynamicProperty?.("fcx_ac_move_grace_until", until);
  } catch (e) {}
}

const MAX_RPG_BLAST_RESIST = 0.45;
const MAX_RPG_BLAST_KB_REDUCTION = 0.40;
const MAX_RPG_GUNPOWDER_SAVE = 0.25;

function getRpgBlastResistance(entity) {
  if (!isValidEntity(entity) || entity.typeId !== "minecraft:player") return 0;
  try {
    const raw = Number(entity.getDynamicProperty?.("fcx_rpg_blast_resist") ?? 0);
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return Math.min(MAX_RPG_BLAST_RESIST, raw);
  } catch (e) {
    return 0;
  }
}

function getBlastKnockbackScale(entity) {
  const resist = getRpgBlastResistance(entity);
  const kbReduce = Math.min(MAX_RPG_BLAST_KB_REDUCTION, resist);
  return Math.max(1 - MAX_RPG_BLAST_KB_REDUCTION, 1 - kbReduce);
}

function applyRpgBlastResistDamage(rawDamage, entity) {
  const dmg = Number(rawDamage) || 0;
  if (dmg <= 0) return 0;
  const resist = getRpgBlastResistance(entity);
  if (resist <= 0) return dmg;
  return Math.max(1, Math.round(dmg * (1 - resist)));
}

function tryRefundRpgGunpowder(player) {
  if (!isValidPlayer(player)) return false;
  try {
    if (player.getGameMode?.() === GameMode.Creative) return false;
    const chance = Math.max(0, Math.min(MAX_RPG_GUNPOWDER_SAVE, Number(player.getDynamicProperty?.("fcx_rpg_gunpowder_save_chance") ?? 0)));
    if (chance <= 0 || Math.random() >= chance) return false;
    const inv = player.getComponent?.("minecraft:inventory")?.container;
    if (!inv) return false;
    const rem = inv.addItem(new ItemStack("minecraft:gunpowder", 1));
    if (rem && rem.amount > 0) player.dimension.spawnItem(rem, player.location);
    player.onScreenDisplay?.setActionBar("§a🧨 Ingeniería RPG: §f¡1 Pólvora ahorrada!");
    return true;
  } catch (e) {
    return false;
  }
}

function applySafeKnockback(entity, origin, horiz, vert, opts = {}) {
  if (!isValidEntity(entity) || entity.typeId === "fcx:survival_prop") return;
  grantAnticheatMoveGrace(entity, 4500);
  const kbScale = opts.ignoreRpgResist ? 1.0 : getBlastKnockbackScale(entity);
  const effHoriz = horiz * kbScale;
  const effVert = vert * kbScale;
  try {
    let dx = entity.location.x - origin.x;
    let dz = entity.location.z - origin.z;
    let len = Math.hypot(dx, dz);
    if (len < 0.08 && typeof entity.getViewDirection === "function") {
      const vd = entity.getViewDirection();
      dx = vd.x;
      dz = vd.z;
      len = Math.max(0.05, Math.hypot(dx, dz));
    } else {
      len = Math.max(0.05, len);
    }
    const nx = dx / len;
    const nz = dz / len;
    if (typeof entity.applyKnockback === "function") {
      try {
        entity.applyKnockback({ x: nx * effHoriz, z: nz * effHoriz }, effVert);
      } catch (e) {
        entity.applyKnockback(nx, nz, effHoriz, effVert);
      }
    }
  } catch (e) {}
}

function hasTotemInHands(player) {
  if (!isValidPlayer(player)) return false;
  try {
    const eq = player.getComponent("minecraft:equippable");
    if (!eq) return false;
    const main = eq.getEquipment(EquipmentSlot.Mainhand);
    if (main && main.typeId === "minecraft:totem_of_undying") return true;
    const off = eq.getEquipment(EquipmentSlot.Offhand);
    if (off && off.typeId === "minecraft:totem_of_undying") return true;
  } catch (e) {}
  return false;
}

function getItemUnbreakingLevel(item) {
  if (!item) return 0;
  try {
    const ench = item.getComponent("minecraft:enchantable");
    const list = ench?.getEnchantments?.() || [];
    for (const e of list) {
      const id = String(e?.type?.id || e?.type || "").replace(/^minecraft:/, "");
      if (id === "unbreaking") return Math.max(0, Math.floor(Number(e.level) || 0));
    }
  } catch (e) {}
  return 0;
}

function damageEquippedArmorPieces(player, rawWearPoints) {
  if (!isValidPlayer(player) || rawWearPoints <= 0) return;
  try {
    if (player.getGameMode() === GameMode.Creative || player.getGameMode() === GameMode.Spectator) return;
    const eq = player.getComponent("minecraft:equippable");
    if (!eq) return;
    for (const slot of ARMOR_SLOTS) {
      const piece = eq.getEquipment(slot);
      if (!piece) continue;
      const dur = piece.getComponent("minecraft:durability");
      if (!dur || !Number.isFinite(dur.maxDurability) || dur.maxDurability <= 0) continue;
      const unb = getItemUnbreakingLevel(piece);
      const pts = computeArmorWearPoints(rawWearPoints, unb);
      if (pts <= 0) continue;
      const { nextDamage, broken } = computeNextArmorDamage(dur.damage, dur.maxDurability, pts);
      if (broken) {
        eq.setEquipment(slot, undefined);
      } else {
        dur.damage = nextDamage;
        eq.setEquipment(slot, piece);
      }
    }
  } catch (e) {}
}

function recordArenaAttacker(victim, attacker) {
  if (!isValidPlayer(victim) || !isValidPlayer(attacker) || victim.id === attacker.id) return;
  if (arenaRuntime.status === ARENA_STATUS.ACTIVE && isArenaParticipant(victim) && isArenaParticipant(attacker)) {
    arenaRuntime.lastAttacker.set(victim.id, {
      attackerId: attacker.id,
      attackerName: attacker.name,
      at: Date.now(),
    });
  }
}

/**
 * Aplica impacto directo letal + penetración anti-i-frame + candado Tótem + desgaste de armadura.
 */
function applyLethalDirectHit(target, baseDamage, cause, opts = {}) {
  if (!isValidEntity(target)) return;
  const attacker = isValidPlayer(opts.attacker) ? opts.attacker : undefined;
  const inActiveArena = Boolean(opts.inActiveArena);
  if (target.typeId !== "minecraft:player") {
    try {
      const modeSpec = getLethalityModeSpec(getLethalityMode());
      const dmg = Math.max(1, Math.round(Number(baseDamage || 0) * modeSpec.multiplier));
      if (dmg > 0) target.applyDamage(dmg, { cause, damagingEntity: attacker });
    } catch (e) {}
    return;
  }

  const breakdown = computeLethalDamageBreakdown({
    baseDamage,
    radius: opts.radius ?? 2.2,
    distance: 0,
    damageRadius: opts.damageRadius ?? 3.5,
    lethalityTier: opts.lethalityTier,
    itemId: opts.itemId,
    lethalityMode: getLethalityMode(),
    rpgBlastResist: getRpgBlastResistance(target),
    statusEffect: opts.statusEffect,
  });
  recordArenaAttacker(target, attacker);
  if (breakdown.absorbedSignificant) {
    showBlockedActionBar(target, "§d✦ Blindaje Anti-Pólvora absorbió parte del impacto");
  }
  try {
    if (breakdown.explosiveDamage > 0) {
      globalThis.__pyro_applying_damage_tick__ = system.currentTick;
      target.applyDamage(breakdown.explosiveDamage, { cause, damagingEntity: attacker });
    }
    if (breakdown.armorWearPoints > 0) {
      damageEquippedArmorPieces(target, breakdown.armorWearPoints);
    }
    if (breakdown.statusEffect && breakdown.statusDurationTicks > 0) {
      target.addEffect(breakdown.statusEffect, breakdown.statusDurationTicks, { amplifier: 0, showParticles: true });
    }
  } catch (e) {}

  if (breakdown.penetratingDamage > 0) {
    const targetId = target.id;
    const penDmg = breakdown.penetratingDamage;
    system.runTimeout(() => {
      if (!isValidPlayer(target)) return;
      if (inActiveArena && !arenaRuntime.alive.has(targetId)) return;
      try {
        const hpComp = target.getComponent("minecraft:health");
        const liveHp = Number(hpComp?.currentValue ?? 0);
        if (liveHp <= 0) return;
        const plan = planPenetratingDamageWithTotem(liveHp, penDmg, hasTotemInHands(target));
        const liveAttacker = isValidPlayer(attacker) ? attacker : undefined;
        if (plan.overrideDamage > 0) {
          target.applyDamage(plan.overrideDamage, {
            cause: EntityDamageCause.override ?? EntityDamageCause.magic,
            damagingEntity: liveAttacker,
          });
        }
        if (plan.followUpExplosionDamage > 0) {
          system.runTimeout(() => {
            if (!isValidPlayer(target)) return;
            if (inActiveArena && !arenaRuntime.alive.has(targetId)) return;
            try {
              const hpAfter = Number(target.getComponent("minecraft:health")?.currentValue ?? 0);
              if (hpAfter <= 0) return;
              globalThis.__pyro_applying_damage_tick__ = system.currentTick;
              target.applyDamage(plan.followUpExplosionDamage, {
                cause: EntityDamageCause.entityExplosion,
                damagingEntity: isValidPlayer(attacker) ? attacker : undefined,
              });
            } catch (e) {}
          }, 1);
        }
      } catch (e) {}
    }, 1);
  }
}

// === GUARDIA CENTRAL ANTI-TROLL PARA EFECTOS EXÓTICOS Y CANDADO DE RAYOS ===

function canApplyExoticEffect(dim, pos, actor, target = null, opts = {}) {
  if (!dim || !pos) return { allowed: false, reason: "invalid" };
  const radius = Math.max(0, Number(opts.radius ?? 0));
  const kind = opts.kind ?? "entity"; // "entity" | "terrain" | "lightning"

  const arenaEval = evaluateArenaExplosion(dim.id, pos, radius);
  if (arenaEval.inArenaBox && arenaEval.neutralized) {
    return { allowed: false, reason: arenaEval.reason };
  }
  const inActiveArena = Boolean(arenaEval.inActiveArena && arenaEval.allowed);

  if (!inActiveArena) {
    const zoneCheck = isAreaBlockedByZoneOrSpawn(dim.id, pos, radius);
    if (zoneCheck.blocked) {
      return { allowed: false, reason: zoneCheck.reason };
    }
    if ((kind === "terrain" || kind === "lightning") && !isBlockBreakEnabled()) {
      return { allowed: false, reason: "block_break_off" };
    }
    if (kind === "lightning" && !isPlayerDamageEnabled()) {
      return { allowed: false, reason: "player_damage_off" };
    }
  }

  if (target) {
    if (!isValidEntity(target)) return { allowed: false, reason: "invalid_target" };
    if (target.typeId === PROP_ENTITY_ID || target.typeId === "fcx:survival_prop" || target.typeId === "minecraft:armor_stand" || target.typeId === "minecraft:xp_orb") {
      return { allowed: false, reason: "protected_prop" };
    }
    if (isTamedPet(target)) {
      return { allowed: false, reason: "pet" };
    }
    if (inActiveArena) {
      if (!isPointInArenaCube(target.dimension.id, target.location, 0)) {
        return { allowed: false, reason: "outside_arena" };
      }
      if (target.typeId === "minecraft:player") {
        try {
          const gm = target.getGameMode();
          if (gm === GameMode.Creative || gm === GameMode.Spectator) {
            return { allowed: false, reason: "gamemode" };
          }
        } catch (e) {
          return { allowed: false, reason: "gamemode" };
        }
        if (!isArenaParticipant(target)) {
          return { allowed: false, reason: "non_participant" };
        }
        if (opts.excludeActor && actor && target.id === actor.id) {
          return { allowed: false, reason: "self" };
        }
      } else if (target.typeId === "minecraft:item" && !opts.allowItems) {
        return { allowed: false, reason: "item" };
      }
      return { allowed: true, reason: "arena_interior", inActiveArena: true };
    }

    const targetZone = isAreaBlockedByZoneOrSpawn(target.dimension.id, target.location, 0);
    if (targetZone.blocked) {
      return { allowed: false, reason: targetZone.reason };
    }
    if (target.typeId === "minecraft:player") {
      try {
        const gm = target.getGameMode();
        if (gm === GameMode.Creative || gm === GameMode.Spectator) {
          return { allowed: false, reason: "gamemode" };
        }
      } catch (e) {
        return { allowed: false, reason: "gamemode" };
      }
      if (!isPlayerDamageEnabled()) {
        return { allowed: false, reason: "player_damage_off" };
      }
      if (hasNewbieImmunity(target)) {
        return { allowed: false, reason: "newbie" };
      }
      if (actor && isValidPlayer(actor) && actor.id !== target.id && hasNewbieImmunity(actor)) {
        return { allowed: false, reason: "newbie_actor" };
      }
      if (opts.excludeActor && actor && target.id === actor.id) {
        return { allowed: false, reason: "self" };
      }
    } else if (target.typeId === "minecraft:item" && !opts.allowItems) {
      return { allowed: false, reason: "item" };
    }
  } else if (!inActiveArena && kind === "entity" && !isPlayerDamageEnabled() && !isBlockBreakEnabled()) {
    return { allowed: false, reason: "toggles_off" };
  }

  return { allowed: true, reason: inActiveArena ? "arena_interior" : "wilderness", inActiveArena };
}

function spawnProtectedLightningBolt(dim, pos, actor = null) {
  if (!dim || !pos) return false;
  const arenaEval = evaluateArenaExplosion(dim.id, pos, 2.5);
  const guard = canApplyExoticEffect(dim, pos, actor, null, { radius: 2.5, kind: "lightning" });
  const inActiveArena = Boolean(arenaEval.inActiveArena && arenaEval.allowed && !arenaEval.wasClipped);
  const zoneCheck = inActiveArena ? { blocked: false } : isAreaBlockedByZoneOrSpawn(dim.id, pos, 2.5);
  const togglesOk = inActiveArena ? true : (isBlockBreakEnabled() && isPlayerDamageEnabled());

  for (let i = 0; i < 3; i++) {
    spawnCombatParticle(dim, "fcx:pc_tesla_arc", { x: pos.x, y: pos.y + 0.5 + i * 1.4, z: pos.z }, [0.42, 0.96, 1.0]);
  }
  playCombatSound(dim, "fcx.pc.tesla_zap", pos, { volume: 1.0, pitch: 0.94 + Math.random() * 0.14, maxDistance: 92 });

  if (!guard.allowed || zoneCheck.blocked || !togglesOk || (arenaEval.inArenaBox && (arenaEval.neutralized || arenaEval.wasClipped))) {
    if ((zoneCheck.blocked || arenaEval.inArenaBox) && isValidPlayer(actor)) {
      showBlockedActionBar(actor, arenaEval.inArenaBox ? "§eBorde de Arena: rayo neutralizado" : "§cZona protegida: rayo neutralizado");
    }
    return false;
  }

  try {
    dim.spawnEntity("minecraft:lightning_bolt", pos);
    return true;
  } catch (e) {
    return false;
  }
}

// === PROTECCIÓN CONTRA DAÑO DE EXPLOSIONES COSMÉTICAS / CONTROLADAS ===
try {
  const dmgBefore = world.beforeEvents.entityDamage || world.beforeEvents.entityHurt;
  if (dmgBefore) {
    dmgBefore.subscribe((event) => {
      try {
        if (event.damageSource?.cause !== EntityDamageCause.entityExplosion) return;
        const tick = system.currentTick;
        const victim = event.hurtEntity || event.entity;
        if (!victim) return;

        if (globalThis.__pyro_applying_damage_tick__ === tick) {
          return;
        }
        if (suppressAllExplosionDamageTick === tick) {
          event.cancel = true;
          return;
        }
        if (controlledExplosionCtx && controlledExplosionCtx.tick === tick) {
          if (victim.typeId === "minecraft:player") {
            event.cancel = true; // aplicamos daño determinístico controlado
            return;
          }
          if (isTamedPet(victim)) {
            const check = isAreaBlockedByZoneOrSpawn(victim.dimension.id, victim.location, 1);
            if (check.blocked) {
              event.cancel = true;
              return;
            }
          }
        }
      } catch (e) {}
    });
  }
} catch (e) {
  ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "subscribeEntityDamage", category: "startup" });
}

// === MOTOR CENTRAL DE EXPLOSIÓN DESTRUCTIVA SEGURA ===

const SOFT_BREAK_SUFFIXES = ["_leaves", "_wool", "_planks", "_log", "_wood", "_glass", "_stained_glass", "_glass_pane", "_fence", "_fence_gate"];
const SOFT_BREAK_EXACT = new Set([
  "minecraft:glass", "minecraft:tinted_glass", "minecraft:glass_pane",
  "minecraft:dirt", "minecraft:grass_block", "minecraft:coarse_dirt", "minecraft:sand",
  "minecraft:red_sand", "minecraft:gravel", "minecraft:snow", "minecraft:snow_layer",
  "minecraft:tallgrass", "minecraft:short_grass", "minecraft:fern", "minecraft:torch",
  "minecraft:vine", "minecraft:web", "minecraft:cobweb",
]);

function isSoftBreakableBlock(typeId) {
  const id = String(typeId || "").toLowerCase();
  if (SOFT_BREAK_EXACT.has(id)) return true;
  return SOFT_BREAK_SUFFIXES.some((s) => id.endsWith(s));
}

function igniteNapalmBlocks(dim, pos, maxFires = 8, radius = 3.5, inActiveArena = false) {
  if (!dim || !pos || (!inActiveArena && !isBlockBreakEnabled())) return;
  let placed = 0;
  for (let attempt = 0; attempt < 28 && placed < maxFires; attempt++) {
    const ang = Math.random() * Math.PI * 2;
    const r = Math.random() * radius;
    const bx = Math.floor(pos.x + Math.cos(ang) * r);
    const bz = Math.floor(pos.z + Math.sin(ang) * r);
    const baseY = Math.floor(pos.y);
    for (let dy = 1; dy >= -2; dy--) {
      const by = baseY + dy;
      const checkPos = { x: bx, y: by, z: bz };
      const arenaChk = evaluateArenaExplosion(dim.id, checkPos, 0.5);
      if (arenaChk.inArenaBox) {
        if (!arenaChk.inActiveArena || !arenaChk.allowed) break;
      } else if (isAreaBlockedByZoneOrSpawn(dim.id, checkPos, 0).blocked) {
        break;
      }
      try {
        const blk = dim.getBlock(checkPos);
        const below = dim.getBlock({ x: bx, y: by - 1, z: bz });
        if (blk && blk.isAir && below && !below.isAir && !below.isLiquid) {
          blk.setType("minecraft:fire");
          placed++;
          break;
        }
      } catch (e) {}
    }
  }
}

/**
 * Motor central de daño letal ("Modo Terror"):
 * - Aplica multiplicador de letalidad y 4 tiers de penetración anti-armadura.
 * - Desfase de 1 tick para onda penetrante anti-i-frames con candado de Tótem de Inmortalidad.
 * - Desgaste real de armadura y efectos breves en Tier 3.
 * - Respeto y retroalimentación de Blindaje Anti-Pólvora (fcx_rpg_blast_resist).
 */
function applyLethalBlastDamage(dim, pos, radius, baseDamage, opts = {}) {
  const dmgRadius = Math.max(radius * 1.35, Number(opts.damageRadius ?? (radius + 1.2)));
  const allowBlockBreak = Boolean(opts.allowBlockBreak);
  const allowPlayerDamage = Boolean(opts.allowPlayerDamage);
  const inActiveArena = Boolean(opts.inActiveArena);
  const knockback = Number(opts.knockback ?? 1.15);
  const knockbackY = Number(opts.knockbackY ?? 0.48);
  const fireDuration = Number(opts.fireDuration ?? 0);
  const attacker = isValidPlayer(opts.attacker) ? opts.attacker : undefined;
  const lethalityMode = getLethalityMode();

  try {
    const targets = dim.getEntities({
      location: pos,
      maxDistance: dmgRadius,
      excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "fcx:survival_prop"],
    });
    for (const target of targets) {
      if (!isValidEntity(target) || target.typeId === "fcx:survival_prop") continue;
      if (isTamedPet(target)) continue;
      const dist = Math.hypot(
        target.location.x - pos.x,
        target.location.y - pos.y,
        target.location.z - pos.z
      );
      if (dist > dmgRadius) continue;

      if (inActiveArena && !isPointInArenaCube(target.dimension.id, target.location, 0)) {
        continue;
      }

      const breakdown = computeLethalDamageBreakdown({
        baseDamage,
        radius,
        distance: dist,
        damageRadius: dmgRadius,
        lethalityTier: opts.lethalityTier,
        itemId: opts.itemId,
        lethalityMode,
        rpgBlastResist: target.typeId === "minecraft:player" ? getRpgBlastResistance(target) : 0,
        statusEffect: opts.statusEffect,
      });

      if (target.typeId === "minecraft:player") {
        const isSelfRocketJump = Boolean(opts.allowSelfRocketJump && attacker && target.id === attacker.id);
        if (isSelfRocketJump) {
          try {
            const gm = target.getGameMode();
            if (gm !== GameMode.Spectator) {
              applySafeKnockback(target, pos, knockback * 0.95, knockbackY * 1.05, { ignoreRpgResist: true });
            }
          } catch (e) {}
          continue;
        }
        if (!allowPlayerDamage || isPlayerProtectedFromPvp(target, attacker, { inActiveArena })) continue;
        if (inActiveArena && !isArenaParticipant(target)) continue;
        if (!inActiveArena && opts.respectClan && attacker && areSameClan(attacker, target)) continue;

        recordArenaAttacker(target, attacker);
        if (breakdown.absorbedSignificant) {
          showBlockedActionBar(target, "§d✦ Blindaje Anti-Pólvora absorbió parte del impacto");
        }

        try {
          if (breakdown.explosiveDamage > 0) {
            globalThis.__pyro_applying_damage_tick__ = system.currentTick;
            target.applyDamage(breakdown.explosiveDamage, {
              cause: EntityDamageCause.entityExplosion,
              damagingEntity: attacker,
            });
          }
          if (breakdown.armorWearPoints > 0) {
            damageEquippedArmorPieces(target, breakdown.armorWearPoints);
          }
          if (knockback > 0 || knockbackY > 0) {
            applySafeKnockback(target, pos, knockback * breakdown.falloff, knockbackY * (0.65 + 0.35 * breakdown.falloff));
          }
          if (fireDuration > 0) target.setOnFire(fireDuration, true);
          if (opts.blindnessTicks > 0) {
            target.addEffect("blindness", opts.blindnessTicks, { amplifier: 0, showParticles: true });
          }
          if (opts.nauseaTicks > 0) {
            target.addEffect("nausea", opts.nauseaTicks, { amplifier: 0, showParticles: true });
          }
          if (opts.slownessTicks > 0) {
            target.addEffect("slowness", opts.slownessTicks, { amplifier: opts.slownessAmp ?? 0, showParticles: true });
          }
          if (breakdown.statusEffect && breakdown.statusDurationTicks > 0) {
            target.addEffect(breakdown.statusEffect, breakdown.statusDurationTicks, { amplifier: 0, showParticles: true });
          }
        } catch (e) {}

        // Onda penetrante con desfase de 1 tick (evita i-frames) y candado estricto de Tótem
        if (breakdown.penetratingDamage > 0) {
          const targetId = target.id;
          const penDmg = breakdown.penetratingDamage;
          system.runTimeout(() => {
            if (!isValidPlayer(target)) return;
            if (inActiveArena && !arenaRuntime.alive.has(targetId)) return;
            try {
              const hpComp = target.getComponent("minecraft:health");
              const liveHp = Number(hpComp?.currentValue ?? 0);
              if (liveHp <= 0) return;
              const plan = planPenetratingDamageWithTotem(liveHp, penDmg, hasTotemInHands(target));
              const liveAttacker = isValidPlayer(attacker) ? attacker : undefined;
              if (plan.overrideDamage > 0) {
                target.applyDamage(plan.overrideDamage, {
                  cause: EntityDamageCause.override ?? EntityDamageCause.magic,
                  damagingEntity: liveAttacker,
                });
              }
              if (plan.followUpExplosionDamage > 0) {
                system.runTimeout(() => {
                  if (!isValidPlayer(target)) return;
                  if (inActiveArena && !arenaRuntime.alive.has(targetId)) return;
                  try {
                    const hpAfter = Number(target.getComponent("minecraft:health")?.currentValue ?? 0);
                    if (hpAfter <= 0) return;
                    globalThis.__pyro_applying_damage_tick__ = system.currentTick;
                    target.applyDamage(plan.followUpExplosionDamage, {
                      cause: EntityDamageCause.entityExplosion,
                      damagingEntity: isValidPlayer(attacker) ? attacker : undefined,
                    });
                  } catch (e) {}
                }, 1);
              }
            } catch (e) {}
          }, 1);
        }
      } else {
        // Mobs / criaturas no domesticadas
        try {
          const mobBonusPen = breakdown.tier >= 2 ? Math.round(breakdown.penetratingDamage * 0.5) : 0;
          const mobTotal = breakdown.explosiveDamage + mobBonusPen;
          if ((!allowBlockBreak || opts.skipBlockExplosion || opts.forceMobDamage || breakdown.tier >= 2) && mobTotal > 0) {
            globalThis.__pyro_applying_damage_tick__ = system.currentTick;
            target.applyDamage(mobTotal, {
              cause: EntityDamageCause.entityExplosion,
              damagingEntity: attacker,
            });
          }
          if (knockback > 0 || knockbackY > 0) {
            applySafeKnockback(target, pos, knockback * breakdown.falloff, knockbackY * 0.8);
          }
          if (fireDuration > 0) target.setOnFire(fireDuration, true);
          if (opts.blindnessTicks > 0) {
            target.addEffect("blindness", opts.blindnessTicks, { amplifier: 0, showParticles: true });
          }
          if (opts.nauseaTicks > 0) {
            target.addEffect("nausea", opts.nauseaTicks, { amplifier: 0, showParticles: true });
          }
          if (opts.slownessTicks > 0) {
            target.addEffect("slowness", opts.slownessTicks, { amplifier: opts.slownessAmp ?? 0, showParticles: true });
          }
          if (breakdown.statusEffect && breakdown.statusDurationTicks > 0) {
            target.addEffect(breakdown.statusEffect, breakdown.statusDurationTicks, { amplifier: 0, showParticles: true });
          }
        } catch (e) {}
      }
    }
  } catch (e) {
    ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "explosionTargets", category: "runtime" });
  }
}

function safeDestructiveExplosion(dim, pos, opts = {}) {
  if (!dim || !pos) return { protected: true, destroyed: false };

  const radius = Math.max(0.5, Number(opts.radius ?? 3.0));
  const damage = Math.max(0, Number(opts.damage ?? 12));
  const causesFire = Boolean(opts.causesFire);
  const allowUnderwater = Boolean(opts.allowUnderwater);
  const fireDuration = Number(opts.fireDuration ?? (causesFire ? 4 : 0));
  const knockback = Number(opts.knockback ?? 1.15);
  const knockbackY = Number(opts.knockbackY ?? 0.48);
  const attacker = isValidPlayer(opts.attacker) ? opts.attacker : undefined;
  const sourceEnt = isValidEntity(opts.source) ? opts.source : attacker;
  const soundId = opts.sound || "fcx.pc.combat_nuke";
  const soundPitch = Number(opts.soundPitch ?? (0.94 + Math.random() * 0.12));

  // Partículas visuales y audio
  const flashRgb = opts.flashRgb || [1.0, 0.58, 0.16];
  const flashCount = opts.flashCount ?? 1;
  for (let i = 0; i < flashCount; i++) {
    spawnCombatParticle(dim, "fcx:pc_blast_flash", {
      x: pos.x + (i === 0 ? 0 : (Math.random() - 0.5) * 0.8),
      y: pos.y + 0.35,
      z: pos.z + (i === 0 ? 0 : (Math.random() - 0.5) * 0.8),
    }, flashRgb);
  }
  const sparkCount = opts.sparkCount ?? 2;
  for (let i = 0; i < sparkCount; i++) {
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.35, z: pos.z }, [1.0, 0.72, 0.22]);
  }
  const smokeCount = opts.smokeCount ?? 1;
  for (let i = 0; i < smokeCount; i++) {
    spawnCombatParticle(dim, "fcx:pc_thick_smoke", { x: pos.x, y: pos.y + 0.45, z: pos.z }, [0.16, 0.16, 0.18]);
  }
  if (opts.fireRainCount) {
    for (let i = 0; i < opts.fireRainCount; i++) {
      spawnCombatParticle(dim, "fcx:pc_fire_rain", {
        x: pos.x + (Math.random() - 0.5) * 1.4,
        y: pos.y + 0.9,
        z: pos.z + (Math.random() - 0.5) * 1.4,
      }, [1.0, 0.36, 0.08]);
    }
  }
  if (opts.shockRingCount) {
    const sRgb = opts.shockRgb || [0.45, 0.92, 1.0];
    for (let i = 0; i < opts.shockRingCount; i++) {
      spawnCombatParticle(dim, "fcx:pc_shockwave_ring", { x: pos.x, y: pos.y + 0.25 + i * 0.2, z: pos.z }, sRgb);
    }
  }
  if (opts.cryoCount) {
    for (let i = 0; i < opts.cryoCount; i++) {
      spawnCombatParticle(dim, "fcx:pc_cryo_shards", { x: pos.x, y: pos.y + 0.45, z: pos.z }, [0.36, 0.92, 1.0]);
    }
  }
  if (opts.teslaArcCount) {
    for (let i = 0; i < opts.teslaArcCount; i++) {
      spawnCombatParticle(dim, "fcx:pc_tesla_arc", { x: pos.x, y: pos.y + 0.45, z: pos.z }, [0.42, 0.95, 1.0]);
    }
  }
  if (opts.plasmaOrbCount) {
    const pRgb = opts.plasmaRgb || [0.52, 1.0, 0.32];
    for (let i = 0; i < opts.plasmaOrbCount; i++) {
      spawnCombatParticle(dim, "fcx:pc_plasma_orb", { x: pos.x, y: pos.y + 0.45, z: pos.z }, pRgb);
    }
  }
  if (opts.orbitalBeamCount) {
    for (let i = 0; i < opts.orbitalBeamCount; i++) {
      spawnCombatParticle(dim, "fcx:pc_orbital_beam", { x: pos.x, y: pos.y + 0.35 + i * 3.5, z: pos.z }, [0.75, 0.96, 1.0]);
    }
  }
  playCombatSound(dim, soundId, pos, { volume: opts.soundVolume ?? 1.0, pitch: soundPitch, maxDistance: 92 });

  // Verificar Excepción controlada de Arena PvP (ACTIVE) o Spawn / Claims protegidos
  const arenaPolicy = evaluateArenaExplosion(dim.id, pos, radius);
  if (arenaPolicy.inArenaBox && arenaPolicy.neutralized) {
    suppressAllExplosionDamageTick = system.currentTick;
    try {
      dim.createExplosion(pos, Math.min(1.2, radius * 0.4), {
        breaksBlocks: false,
        causesFire: false,
        allowUnderwater: false,
      });
    } catch (e) {}
    if (attacker) {
      showBlockedActionBar(
        attacker,
        arenaPolicy.reason === "arena_border" || arenaPolicy.reason === "arena_exterior_bleed"
          ? "§eBorde de Arena: explosión neutralizada"
          : "§cArena inactiva: explosión neutralizada"
      );
    }
    return { protected: true, destroyed: false, reason: arenaPolicy.reason };
  }

  const inActiveArena = Boolean(arenaPolicy.inActiveArena && arenaPolicy.allowed);
  const effRadius = inActiveArena ? arenaPolicy.clippedRadius : radius;

  if (!inActiveArena) {
    const zoneCheck = isAreaBlockedByZoneOrSpawn(dim.id, pos, radius);
    if (zoneCheck.blocked) {
      // Explosión solo cosmética: breaksBlocks: false, causesFire: false, 0 daño
      suppressAllExplosionDamageTick = system.currentTick;
      try {
        dim.createExplosion(pos, Math.min(1.5, radius * 0.5), {
          breaksBlocks: false,
          causesFire: false,
          allowUnderwater: false,
        });
      } catch (e) {}
      if (attacker) showBlockedActionBar(attacker, "§cZona protegida: explosión neutralizada");
      return { protected: true, destroyed: false, reason: zoneCheck.reason };
    }
  }

  const allowBlockBreak = inActiveArena ? true : isBlockBreakEnabled();
  const allowPlayerDamage = inActiveArena ? true : isPlayerDamageEnabled();

  if (allowBlockBreak && !opts.skipBlockExplosion) {
    controlledExplosionCtx = { tick: system.currentTick, attackerId: attacker?.id || null };
    try {
      dim.createExplosion(pos, effRadius, {
        breaksBlocks: true,
        causesFire,
        allowUnderwater,
        source: sourceEnt,
      });
    } catch (e) {
      ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "createExplosion", category: "runtime" });
    } finally {
      controlledExplosionCtx = null;
    }
    if (opts.igniteBlocksCount > 0) {
      const ignRadius = inActiveArena ? Math.min(opts.igniteRadius ?? 3.5, effRadius) : (opts.igniteRadius ?? 3.5);
      igniteNapalmBlocks(dim, pos, opts.igniteBlocksCount, ignRadius, inActiveArena);
    }
  } else {
    // Toggle admin Destrucción de Bloques = OFF o explosión táctica sin romper bloques: daño controlado aparte
    suppressAllExplosionDamageTick = system.currentTick;
    try {
      dim.createExplosion(pos, Math.min(1.5, effRadius * 0.5), {
        breaksBlocks: false,
        causesFire: false,
        allowUnderwater: false,
      });
    } catch (e) {}
  }

  // Aplicar daño real determinístico ("Modo Terror"), knockback y efectos dentro del radio
  applyLethalBlastDamage(dim, pos, effRadius, damage, {
    ...opts,
    fireDuration,
    knockback,
    knockbackY,
    attacker,
    allowBlockBreak,
    allowPlayerDamage,
    inActiveArena,
  });

  // Reacción química de nubes tóxicas activas al recibir explosión/fuego cercano (< 6m)
  if (!opts.skipToxicChain && activeToxicClouds.size > 0) {
    igniteToxicCloudsNear(dim, pos, 6.0, attacker);
  }

  return { protected: false, destroyed: allowBlockBreak && !opts.skipBlockExplosion, allowBlockBreak, inActiveArena };
}

// === INVENTARIO ATÓMICO CON ROLLBACK Y COOLDOWN ===

function checkCooldown(player, itemId) {
  const cdMs = COOLDOWNS_MS[itemId] ?? 1500;
  const key = `${player.id}:${itemId}`;
  const now = Date.now();
  const until = playerCooldowns.get(key) || 0;
  if (now < until) {
    const rem = ((until - now) / 1000).toFixed(1);
    try {
      player.onScreenDisplay.setActionBar(`§eRecarga en §f${rem}s`);
    } catch (e) {}
    return false;
  }
  playerCooldowns.set(key, now + cdMs);
  return true;
}

function clearCooldown(player, itemId) {
  playerCooldowns.delete(`${player.id}:${itemId}`);
}

function consumeOneFromSelectedSlot(player, expectedTypeId) {
  if (!isValidPlayer(player)) return null;
  if (player.getGameMode() === GameMode.Creative) {
    return { creative: true, rollback: () => {} };
  }
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return null;
  const slot = player.selectedSlotIndex;
  const held = inv.getItem(slot);
  if (!held || held.typeId !== expectedTypeId || held.amount < 1) return null;

  const original = held.clone();
  try {
    if (held.amount > 1) {
      held.amount -= 1;
      inv.setItem(slot, held);
    } else {
      inv.setItem(slot, undefined);
    }
  } catch (e) {
    return null;
  }

  return {
    creative: false,
    rollback: () => {
      try {
        if (!isValidPlayer(player)) return;
        const curInv = player.getComponent("minecraft:inventory")?.container;
        if (!curInv) return;
        const cur = curInv.getItem(slot);
        if (!cur) {
          const restored = original.clone();
          restored.amount = 1;
          curInv.setItem(slot, restored);
        } else if (cur.typeId === expectedTypeId && cur.amount < cur.maxAmount) {
          cur.amount += 1;
          curInv.setItem(slot, cur);
        } else {
          const extra = new ItemStack(expectedTypeId, 1);
          const leftover = curInv.addItem(extra);
          if (leftover) player.dimension.spawnItem(leftover, player.location);
        }
      } catch (e) {}
    },
  };
}

function countItemInInventory(inv, typeId) {
  let total = 0;
  for (let i = 0; i < inv.size; i++) {
    const it = inv.getItem(i);
    if (it && it.typeId === typeId) total += it.amount;
  }
  return total;
}

function consumeInventoryReagents(player, requirements) {
  // requirements: array of { typeId, amount }
  if (player.getGameMode() === GameMode.Creative) return { ok: true, rollback: () => {} };
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return { ok: false };
  for (const req of requirements) {
    if (countItemInInventory(inv, req.typeId) < req.amount) return { ok: false };
  }
  const taken = [];
  try {
    for (const req of requirements) {
      let rem = req.amount;
      for (let i = 0; i < inv.size && rem > 0; i++) {
        const it = inv.getItem(i);
        if (!it || it.typeId !== req.typeId) continue;
        const take = Math.min(rem, it.amount);
        taken.push({ slot: i, typeId: req.typeId, amount: take });
        if (it.amount > take) {
          it.amount -= take;
          inv.setItem(i, it);
        } else {
          inv.setItem(i, undefined);
        }
        rem -= take;
      }
    }
  } catch (e) {
    return { ok: false };
  }
  return {
    ok: true,
    rollback: () => {
      try {
        const curInv = player.getComponent("minecraft:inventory")?.container;
        if (!curInv) return;
        for (const t of taken) {
          const left = curInv.addItem(new ItemStack(t.typeId, t.amount));
          if (left) player.dimension.spawnItem(left, player.location);
        }
      } catch (e) {}
    },
  };
}

// === HELPERS DE SPAWN DE ENTIDAD 3D ===

function spawnPropEntity(dim, pos, variantIdx, modeEvent = "fcx:mode_thrown", stateEvent = "fcx:state_idle", yawDeg = null) {
  const ent = dim.spawnEntity(PROP_ENTITY_ID, pos);
  if (!isValidEntity(ent)) return null;
  try {
    ent.triggerEvent(`fcx:set_var_${variantIdx}`);
    if (modeEvent) ent.triggerEvent(modeEvent);
    if (stateEvent) ent.triggerEvent(stateEvent);
    if (yawDeg !== null && Number.isFinite(yawDeg)) {
      ent.setRotation({ x: 0, y: yawDeg });
    }
  } catch (e) {}
  return ent;
}

function getLaunchOriginAndDir(player, distAhead = 0.75) {
  const head = player.getHeadLocation();
  const dir = player.getViewDirection();
  return {
    dir,
    origin: {
      x: head.x + dir.x * distAhead,
      y: Math.max(-62, head.y - 0.12 + dir.y * distAhead),
      z: head.z + dir.z * distAhead,
    },
  };
}

function getPlacementPosInFront(player, dist = 1.65) {
  const dir = player.getViewDirection();
  const horizLen = Math.max(0.01, Math.hypot(dir.x, dir.z));
  const nx = dir.x / horizLen;
  const nz = dir.z / horizLen;
  const pLoc = player.location;
  const tx = pLoc.x + nx * dist;
  const tz = pLoc.z + nz * dist;
  let py = Math.floor(pLoc.y);
  const dim = player.dimension;
  try {
    const rayHit = dim.getBlockFromRay(player.getHeadLocation(), dir, { maxDistance: 5.5, includePassableBlocks: false });
    if (rayHit?.block) {
      const b = rayHit.block;
      const fx = rayHit.face === "East" ? 1 : rayHit.face === "West" ? -1 : 0;
      const fy = rayHit.face === "Up" ? 1 : rayHit.face === "Down" ? -1 : 0;
      const fz = rayHit.face === "South" ? 1 : rayHit.face === "North" ? -1 : 0;
      return {
        x: b.x + 0.5 + fx * 0.55,
        y: b.y + (fy > 0 ? 1.0 : 0.05),
        z: b.z + 0.5 + fz * 0.55,
        yaw: player.getRotation().y,
      };
    }
    for (let dy = 1; dy >= -2; dy--) {
      const check = dim.getBlock({ x: Math.floor(tx), y: py + dy, z: Math.floor(tz) });
      const above = dim.getBlock({ x: Math.floor(tx), y: py + dy + 1, z: Math.floor(tz) });
      if (check && !check.isAir && above && above.isAir) {
        return { x: tx, y: py + dy + 1.0, z: tz, yaw: player.getRotation().y };
      }
    }
  } catch (e) {}
  return { x: tx, y: pLoc.y + 0.05, z: tz, yaw: player.getRotation().y };
}

function isSolidAt(dim, pos) {
  try {
    const blk = dim.getBlock({ x: Math.floor(pos.x), y: Math.floor(pos.y), z: Math.floor(pos.z) });
    return Boolean(blk && !blk.isAir && !blk.isLiquid);
  } catch (e) {
    return false;
  }
}

// =========================================================================
// LAS 12 MECÁNICAS DESTRUCTIVAS Y DE COMBATE
// =========================================================================

// 1. Cara de Diablo / Hulk (variant 0) — arrojadizo con rebote, mecha 2.2s, radio 3.5, daño 14, ceguera 2.5s
function launchCaraDiablo(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.75);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 0, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });

  try {
    ent.applyImpulse({ x: dir.x * 0.92, y: Math.max(-0.15, dir.y * 0.85 + 0.25), z: dir.z * 0.92 });
  } catch (e) {}
  playCombatSound(dim, "fcx.pc.barrel_fuse", origin, { volume: 0.85, pitch: 1.15 });

  let ticks = 0;
  let bounced = false;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.58, z: pos.z }, [0.35, 1.0, 0.35]);

    if (!bounced && ticks >= 6 && ent.isOnGround) {
      bounced = true;
      try {
        const vel = ent.getVelocity();
        ent.applyImpulse({ x: vel.x * 0.45, y: 0.26, z: vel.z * 0.45 });
      } catch (e) {}
    }

    if (ticks >= 44) { // 2.2s
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 3.5,
        damage: 14,
        lethalityTier: 1,
        itemId: ITEM_CARA_DIABLO,
        causesFire: false,
        knockback: 1.45,
        knockbackY: 0.62,
        attacker: player,
        sound: "fcx.pc.combat_nuke",
        smokeCount: 3,
        sparkCount: 2,
        flashCount: 1,
        blindnessTicks: 50, // 2.5s
      });
    }
  }, 2);
  return true;
}

// 2. Garra de Tigre · Racimo (variant 1) — explota al impacto (r=2.0, dmg=8) + 4 sub-petardos en cruz (r=1.8, dmg=7 c/u)
function spawnClusterSubBomb(dim, origin, vx, vy, vz, attacker) {
  let subEnt = null;
  let subPid = null;
  if (activeProjectiles.size < MAX_ACTIVE_COMBAT_PROJECTILES) {
    subEnt = spawnPropEntity(dim, { x: origin.x, y: origin.y + 0.25, z: origin.z }, 1, "fcx:mode_thrown", "fcx:state_lit");
    if (subEnt) {
      subPid = `proj_${nextSeqId++}`;
      activeProjectiles.set(subPid, { entityId: subEnt.id, startedAt: Date.now() });
      try {
        subEnt.applyImpulse({ x: vx, y: vy, z: vz });
      } catch (e) {}
    }
  }

  // Fallback cinemático si el cap global de entidades proyectil se alcanzó
  let vPos = { x: origin.x, y: origin.y + 0.25, z: origin.z };
  let vVel = { x: vx * 0.85, y: vy * 0.85, z: vz * 0.85 };
  let ticks = 0;
  let bounced = false;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (subEnt && !isValidEntity(subEnt)) {
      system.clearRun(iv);
      if (subPid) activeProjectiles.delete(subPid);
      return;
    }
    let pos = vPos;
    if (subEnt) {
      pos = subEnt.location;
      if (!bounced && ticks >= 6 && subEnt.isOnGround) {
        bounced = true;
        try {
          const vel = subEnt.getVelocity();
          subEnt.applyImpulse({ x: vel.x * 0.35, y: 0.22, z: vel.z * 0.35 });
        } catch (e) {}
      }
    } else {
      vVel.y -= 0.08;
      const next = { x: vPos.x + vVel.x, y: vPos.y + vVel.y, z: vPos.z + vVel.z };
      if (isSolidAt(dim, next)) {
        vVel.y = Math.abs(vVel.y) * 0.45;
        vVel.x *= 0.55;
        vVel.z *= 0.55;
      } else {
        vPos = next;
      }
      pos = vPos;
    }

    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.25, z: pos.z }, [1.0, 0.52, 0.12]);

    if (ticks >= 22) { // 1.1s
      system.clearRun(iv);
      if (subPid) activeProjectiles.delete(subPid);
      if (subEnt) {
        try { subEnt.remove(); } catch (e) {}
      }
      safeDestructiveExplosion(dim, pos, {
        radius: 1.8,
        damage: 7,
        causesFire: false,
        knockback: 0.95,
        knockbackY: 0.42,
        attacker,
        sound: "fcx.pc.shrapnel_blast",
        soundPitch: 1.05 + Math.random() * 0.25,
        sparkCount: 2,
        flashCount: 1,
        smokeCount: 1,
      });
    }
  }, 2);
}

function launchGarraTigre(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.75);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 1, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  try {
    ent.applyImpulse({ x: dir.x * 0.96, y: Math.max(-0.15, dir.y * 0.88 + 0.24), z: dir.z * 0.96 });
  } catch (e) {}
  playCombatSound(dim, "random.bow", origin, { volume: 0.85, pitch: 1.1 });

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.45, z: pos.z }, [1.0, 0.55, 0.10]);

    let hitEntity = false;
    if (ticks >= 4) {
      try {
        const near = dim.getEntities({
          location: pos,
          maxDistance: 1.1,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        hitEntity = near.some((e) => e.id !== player.id);
      } catch (e) {}
    }

    if ((ticks >= 6 && ent.isOnGround) || hitEntity || ticks >= 60) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}

      safeDestructiveExplosion(dim, pos, {
        radius: 2.0,
        damage: 8,
        causesFire: false,
        knockback: 1.0,
        knockbackY: 0.45,
        attacker: player,
        sound: "fcx.pc.cluster_crack",
        flashCount: 1,
        sparkCount: 2,
      });

      // 4 sub-petardos en cruz diagonal
      const dirs = [[0.36, 0.34, 0.36], [0.36, 0.34, -0.36], [-0.36, 0.34, 0.36], [-0.36, 0.34, -0.36]];
      for (const [vx, vy, vz] of dirs) {
        spawnClusterSubBomb(dim, pos, vx, vy, vz, player);
      }
    }
  }, 2);
  return true;
}

// 3. Bomba Incendiaria / Napalm (variant 3) — impacto (r=2.2, causesFire=true), rain, 8 fuegos en suelo, quema 6s en r=4.0
function launchBombaNapalm(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.75);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 3, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  try {
    ent.applyImpulse({ x: dir.x * 0.90, y: Math.max(-0.15, dir.y * 0.85 + 0.26), z: dir.z * 0.90 });
  } catch (e) {}
  playCombatSound(dim, "fire.ignite", origin, { volume: 0.9, pitch: 0.95 });

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_fire_rain", { x: pos.x, y: pos.y + 0.55, z: pos.z }, [1.0, 0.42, 0.08]);

    let hitEntity = false;
    if (ticks >= 4) {
      try {
        const near = dim.getEntities({
          location: pos,
          maxDistance: 1.15,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        hitEntity = near.some((e) => e.id !== player.id);
      } catch (e) {}
    }

    if ((ticks >= 6 && ent.isOnGround) || hitEntity || ticks >= 65) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 2.2,
        damage: 8,
        damageRadius: 4.0,
        causesFire: true,
        fireDuration: 6,
        igniteBlocksCount: 8,
        igniteRadius: 3.5,
        knockback: 0.95,
        knockbackY: 0.40,
        attacker: player,
        sound: "fcx.pc.napalm_ignite",
        flashCount: 1,
        fireRainCount: 4,
        smokeCount: 2,
      });
    }
  }, 2);
  return true;
}

// 4. Cebollón Mina de Proximidad (variant 2) — se planta, arma en 3.0s, detecta < 2.3m, alarma 0.5s, r=3.2 dmg=16
function placeMinaCebollon(player) {
  if (activeMines.size >= MAX_ACTIVE_MINES) {
    player.onScreenDisplay.setActionBar(`§eLímite de minas activas alcanzado (${MAX_ACTIVE_MINES}).`);
    return false;
  }
  const place = getPlacementPosInFront(player, 1.5);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 2, "fcx:mode_static", "fcx:state_idle", place.yaw);
  if (!ent) return false;

  const now = Date.now();
  activeMines.set(ent.id, {
    entityId: ent.id,
    dimId: dim.id,
    ownerId: player.id,
    ownerName: player.name,
    plantedAt: now,
    armedAt: now + 3000,
    triggered: false,
    triggerAt: 0,
    announcedArmed: false,
  });

  playCombatSound(dim, "random.click", place, { volume: 0.9, pitch: 0.8 });
  player.onScreenDisplay.setActionBar("§eMina colocada: §7armando en §f3.0s§7...");
  return true;
}

// 5. Bazuca Calibre 70 (variant 4 proyectil recto) — consume munición, 34 bloques, r=3.0 dmg=14
function fireBazucaCohete(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  // Munición en survival: gratuita si usa la Bazuca del Kit dentro de la Arena ACTIVE
  let ammoTx = { ok: true, rollback: () => {} };
  let usedGunpowder = false;
  let arenaKitFreeShot = false;
  try {
    const held = player.getComponent("minecraft:inventory")?.container?.getItem(player.selectedSlotIndex);
    if (held && held.typeId === ITEM_BAZUCA_COHETE && isArenaKitItem(held) && isArenaParticipant(player)) {
      arenaKitFreeShot = true;
    }
  } catch (e) {}
  if (!arenaKitFreeShot && player.getGameMode() !== GameMode.Creative) {
    ammoTx = consumeInventoryReagents(player, [
      { typeId: "minecraft:gunpowder", amount: 2 },
      { typeId: "minecraft:paper", amount: 1 },
    ]);
    if (ammoTx.ok) {
      usedGunpowder = true;
    } else {
      ammoTx = consumeInventoryReagents(player, [{ typeId: "minecraft:firework_rocket", amount: 1 }]);
    }
    if (!ammoTx.ok) {
      player.onScreenDisplay.setActionBar("§cMunición: necesitas §e2 Pólvoras + 1 Papel §co §e1 Cohete§c.");
      return false;
    }
  }

  const { origin, dir } = getLaunchOriginAndDir(player, 1.0);
  const dim = player.dimension;
  const rot = player.getRotation();
  const ent = spawnPropEntity(dim, origin, 4, "fcx:mode_projectile", "fcx:state_fire", rot.y);
  if (!ent) {
    ammoTx.rollback();
    return false;
  }
  if (usedGunpowder) tryRefundRpgGunpowder(player);

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  playCombatSound(dim, "fcx.pc.rocket_whoosh", origin, { volume: 1.0, pitch: 1.0 });

  let pos = { ...origin };
  const speedPerTick = 1.65;
  let traveled = 0;

  const iv = system.runInterval(() => {
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const nextPos = {
      x: pos.x + dir.x * speedPerTick,
      y: pos.y + dir.y * speedPerTick,
      z: pos.z + dir.z * speedPerTick,
    };
    traveled += speedPerTick;

    let hit = isSolidAt(dim, nextPos) || traveled >= 34;
    if (!hit) {
      try {
        const near = dim.getEntities({
          location: nextPos,
          maxDistance: 1.35,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        if (near.some((e) => e.id !== player.id)) hit = true;
      } catch (e) {}
    }

    if (hit) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, nextPos, {
        radius: 3.0,
        damage: 14,
        causesFire: false,
        knockback: 1.35,
        knockbackY: 0.55,
        attacker: player,
        sound: "fcx.pc.combat_nuke",
        flashCount: 2,
        sparkCount: 2,
        smokeCount: 2,
      });
      return;
    }

    pos = nextPos;
    try {
      ent.teleport(pos, { rotation: { x: rot.x, y: rot.y } });
    } catch (e) {}
    spawnCombatParticle(dim, "fcx:pc_thick_smoke", pos, [0.35, 0.35, 0.38]);
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", pos, [1.0, 0.65, 0.15]);
  }, 1);
  return true;
}

// 6. Trabuco de Metralla — consume 1 pólvora, abanico de 5 proyectiles ardientes a 12 bloques, 4 daño + fuego 3s + rompe bloques blandos
function fireTrabucoChispas(player) {
  const ammoTx = consumeInventoryReagents(player, [{ typeId: "minecraft:gunpowder", amount: 1 }]);
  if (!ammoTx.ok) {
    player.onScreenDisplay.setActionBar("§cNecesitas §e1 Pólvora §cpara disparar el Trabuco.");
    return false;
  }
  tryRefundRpgGunpowder(player);

  const { origin, dir } = getLaunchOriginAndDir(player, 0.9);
  const dim = player.dimension;
  playCombatSound(dim, "fcx.pc.shrapnel_blast", origin, { volume: 1.0, pitch: 0.95 });
  spawnCombatParticle(dim, "fcx:pc_blast_flash", origin, [1.0, 0.72, 0.25]);

  const baseYaw = Math.atan2(dir.z, dir.x);
  const horizMag = Math.max(0.01, Math.hypot(dir.x, dir.z));
  const offsets = [-0.22, -0.11, 0.0, 0.11, 0.22];
  const allowBlocks = isBlockBreakEnabled();
  const allowPvp = isPlayerDamageEnabled();

  for (const off of offsets) {
    const yaw = baseYaw + off;
    const pDir = {
      x: Math.cos(yaw) * horizMag,
      y: dir.y + (Math.random() - 0.5) * 0.08,
      z: Math.sin(yaw) * horizMag,
    };
    const len = Math.max(0.01, Math.hypot(pDir.x, pDir.y, pDir.z));
    const ux = pDir.x / len;
    const uy = pDir.y / len;
    const uz = pDir.z / len;

    const hitEntities = new Set();
    for (let step = 1; step <= 12; step++) {
      const pPos = { x: origin.x + ux * step, y: origin.y + uy * step, z: origin.z + uz * step };
      if (step % 2 === 1) {
        spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", pPos, [1.0, 0.68, 0.18]);
      }

      // Entidades impactadas
      try {
        const near = dim.getEntities({
          location: pPos,
          maxDistance: 1.15,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        let stopped = false;
        const pArenaEval = evaluateArenaExplosion(dim.id, pPos, 0.5);
        const pelletInArena = Boolean(pArenaEval.inActiveArena && pArenaEval.allowed);
        for (const t of near) {
          if (!isValidEntity(t) || t.id === player.id || hitEntities.has(t.id) || isTamedPet(t)) continue;
          hitEntities.add(t.id);
          if (t.typeId === "minecraft:player") {
            if ((!pelletInArena && !allowPvp) || isPlayerProtectedFromPvp(t, player, { inActiveArena: pelletInArena })) {
              showBlockedActionBar(player, "§cZona protegida: explosión neutralizada");
              stopped = true;
              break;
            }
          }
          try {
            applyLethalDirectHit(t, 4, EntityDamageCause.entityExplosion, {
              attacker: player,
              lethalityTier: 1,
              itemId: ITEM_TRABUCO_CHISPAS,
              inActiveArena: pelletInArena,
            });
            t.setOnFire(3, true);
            applySafeKnockback(t, origin, 0.72, 0.25);
          } catch (e) {}
          stopped = true;
          break;
        }
        if (stopped) break;
      } catch (e) {}

      // Bloque blando o sólido
      try {
        const blk = dim.getBlock({ x: Math.floor(pPos.x), y: Math.floor(pPos.y), z: Math.floor(pPos.z) });
        if (blk && !blk.isAir && !blk.isLiquid) {
          const blkArena = evaluateArenaExplosion(dim.id, pPos, 0.5);
          const canBreakPellet = blkArena.inArenaBox
            ? (blkArena.inActiveArena && blkArena.allowed)
            : (allowBlocks && !isAreaBlockedByZoneOrSpawn(dim.id, pPos, 0).blocked);
          if ((blkArena.inActiveArena || allowBlocks) && isSoftBreakableBlock(blk.typeId)) {
            if (canBreakPellet) {
              blk.setType("minecraft:air");
              spawnCombatParticle(dim, "fcx:pc_thick_smoke", pPos, [0.45, 0.45, 0.45]);
            } else {
              showBlockedActionBar(player, "§cZona protegida: explosión neutralizada");
              break;
            }
          } else {
            break;
          }
        }
      } catch (e) {}
    }
  }
  return true;
}

// 7. Vela Romana Bélica · 6 Tiros — 6 bolas explosivas cada 7 ticks (r=1.6, causesFire=true, dmg=6)
function launchVelaBelica(player) {
  let shotIndex = 0;
  const iv = system.runInterval(() => {
    if (!isValidPlayer(player)) {
      system.clearRun(iv);
      return;
    }
    shotIndex++;
    const { origin, dir } = getLaunchOriginAndDir(player, 0.9);
    const dim = player.dimension;
    playCombatSound(dim, "fcx.pc.shrapnel_blast", origin, { volume: 0.9, pitch: 0.92 + shotIndex * 0.08 });
    spawnCombatParticle(dim, "fcx:pc_blast_flash", origin, [1.0, 0.45, 0.12]);

    let bPos = { ...origin };
    let dist = 0;
    const speed = 1.45;
    const ballIv = system.runInterval(() => {
      dist += speed;
      const next = { x: bPos.x + dir.x * speed, y: bPos.y + dir.y * speed - 0.015 * dist, z: bPos.z + dir.z * speed };
      let hit = isSolidAt(dim, next) || dist >= 26;
      if (!hit) {
        try {
          const near = dim.getEntities({
            location: next,
            maxDistance: 1.15,
            excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
          });
          if (near.some((e) => e.id !== player.id)) hit = true;
        } catch (e) {}
      }
      if (hit) {
        system.clearRun(ballIv);
        safeDestructiveExplosion(dim, next, {
          radius: 1.6,
          damage: 6,
          causesFire: true,
          fireDuration: 3,
          knockback: 0.75,
          knockbackY: 0.32,
          attacker: player,
          sound: "fcx.pc.shrapnel_blast",
          soundPitch: 1.2 + shotIndex * 0.05,
          flashCount: 1,
          sparkCount: 1,
        });
        return;
      }
      bPos = next;
      spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", bPos, [1.0, 0.35, 0.10]);
      spawnCombatParticle(dim, "fcx:pc_fire_rain", bPos, [1.0, 0.65, 0.15]);
    }, 1);

    if (shotIndex >= 6) {
      system.clearRun(iv);
    }
  }, 7);
  return true;
}

// 8. Buscapiés Perseguidor (variant 4) — 5.5s persiguiendo en zig-zag en radio 14m, explota < 1.6m (r=2.4, dmg=12)
function launchBuscapiesCazador(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const place = getPlacementPosInFront(player, 1.3);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y + 0.15, z: place.z }, 4, "fcx:mode_thrown", "fcx:state_lit", place.yaw);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  playCombatSound(dim, "fcx.pc.homing_screech", place, { volume: 0.95, pitch: 1.05 });

  let ticks = 0;
  let lastDir = player.getViewDirection();
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.25, z: pos.z }, [1.0, 0.18, 0.14]);

    if (ticks % 18 === 0) {
      playCombatSound(dim, "fcx.pc.homing_screech", pos, { volume: 0.85, pitch: 0.95 + Math.random() * 0.25 });
    }

    // Buscar objetivo más cercano en radio 14
    let bestTarget = null;
    let bestDist = 14.5;
    try {
      const candidates = dim.getEntities({
        location: pos,
        maxDistance: 14,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
      });
      for (const c of candidates) {
        if (!isValidEntity(c) || c.id === player.id || isTamedPet(c) || c.typeId === "fcx:survival_prop") continue;
        if (c.typeId === "minecraft:player") {
          try {
            const gm = c.getGameMode();
            if (gm === GameMode.Creative || gm === GameMode.Spectator) continue;
          } catch (e) { continue; }
        }
        const d = Math.hypot(c.location.x - pos.x, c.location.y - pos.y, c.location.z - pos.z);
        if (d < bestDist) {
          bestDist = d;
          bestTarget = c;
        }
      }
    } catch (e) {}

    if (bestTarget && bestDist < 1.6) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 2.4,
        damage: 12,
        causesFire: false,
        knockback: 1.15,
        knockbackY: 0.45,
        attacker: player,
        sound: "fcx.pc.cluster_crack",
        flashCount: 1,
        sparkCount: 2,
        smokeCount: 1,
      });
      return;
    }

    // Movimiento zig-zag por el suelo persiguiendo al objetivo (o avanzando zig-zag)
    let tx = lastDir.x;
    let tz = lastDir.z;
    if (bestTarget) {
      tx = bestTarget.location.x - pos.x;
      tz = bestTarget.location.z - pos.z;
    }
    const tLen = Math.max(0.05, Math.hypot(tx, tz));
    const fx = tx / tLen;
    const fz = tz / tLen;
    const zig = Math.sin(ticks * 0.65) * 0.48;
    const mx = fx - fz * zig;
    const mz = fz + fx * zig;
    const mLen = Math.max(0.05, Math.hypot(mx, mz));
    const speed = 0.42;
    const yawDeg = (-Math.atan2(mx, mz) * 180) / Math.PI;
    try {
      ent.setRotation({ x: 0, y: yawDeg });
      ent.applyImpulse({
        x: (mx / mLen) * speed,
        y: ent.isOnGround ? 0.08 : -0.05,
        z: (mz / mLen) * speed,
      });
    } catch (e) {}

    if (ticks >= 110) { // 5.5s
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 2.4,
        damage: 12,
        causesFire: false,
        knockback: 1.15,
        knockbackY: 0.45,
        attacker: player,
        sound: "fcx.pc.cluster_crack",
        flashCount: 1,
        sparkCount: 2,
        smokeCount: 1,
      });
    }
  }, 2);
  return true;
}

// 9. Barril Clandestino de Pólvora 3D (variant 5) — trigger por golpe, proyectil, fuego o agachado+clic; mecha 2.5s, r=4.5, dmg=18, cadena 6.5m
function placeBarrilPolvora(player) {
  if (activeBarrels.size >= MAX_ACTIVE_BARRELS) {
    player.onScreenDisplay.setActionBar(`§eLímite de barriles activos alcanzado (${MAX_ACTIVE_BARRELS}).`);
    return false;
  }
  const place = getPlacementPosInFront(player, 1.7);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 5, "fcx:mode_static", "fcx:state_idle", place.yaw);
  if (!ent) return false;

  activeBarrels.set(ent.id, {
    entityId: ent.id,
    dimId: dim.id,
    ownerId: player.id,
    plantedAt: Date.now(),
    ignited: false,
  });
  playCombatSound(dim, "dig.wood", place, { volume: 0.9, pitch: 0.85 });
  return true;
}

function igniteBarrel(barrelId, attacker = null, delayTicks = 0) {
  const st = activeBarrels.get(barrelId);
  if (!st || st.ignited) return false;
  st.ignited = true;

  const startFuse = () => {
    let ent = null;
    try { ent = world.getEntity(barrelId); } catch (e) {}
    if (!isValidEntity(ent)) {
      activeBarrels.delete(barrelId);
      return;
    }
    const dim = ent.dimension;
    try { ent.triggerEvent("fcx:state_lit"); } catch (e) {}
    playCombatSound(dim, "fcx.pc.barrel_fuse", ent.location, { volume: 1.0, pitch: 1.0 });

    let ticks = 0;
    const iv = system.runInterval(() => {
      ticks += 2;
      if (!isValidEntity(ent)) {
        system.clearRun(iv);
        activeBarrels.delete(barrelId);
        return;
      }
      const pos = ent.location;
      spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 1.15, z: pos.z }, [1.0, 0.72, 0.18]);
      try {
        const rem = Math.max(0.1, (50 - ticks) / 20).toFixed(1);
        ent.nameTag = `§c§l💣 ${rem}s`;
      } catch (e) {}

      if (ticks >= 50) { // 2.5s
        system.clearRun(iv);
        activeBarrels.delete(barrelId);
        try { ent.remove(); } catch (e) {}

        safeDestructiveExplosion(dim, pos, {
          radius: 4.5,
          damage: 18,
          causesFire: true,
          fireDuration: 4,
          knockback: 1.65,
          knockbackY: 0.72,
          attacker: isValidPlayer(attacker) ? attacker : undefined,
          sound: "fcx.pc.combat_nuke",
          flashCount: 2,
          sparkCount: 3,
          smokeCount: 3,
        });

        // Reacción en cadena en radio 6.5m con retraso escalonado de 0.4s (8 ticks)
        const chainTargets = [];
        for (const [otherId, otherSt] of activeBarrels.entries()) {
          if (otherSt.ignited || otherSt.dimId !== dim.id) continue;
          try {
            const otherEnt = world.getEntity(otherId);
            if (!isValidEntity(otherEnt)) continue;
            const d = Math.hypot(
              otherEnt.location.x - pos.x,
              otherEnt.location.y - pos.y,
              otherEnt.location.z - pos.z
            );
            if (d <= 6.5) chainTargets.push({ id: otherId, dist: d });
          } catch (e) {}
        }
        chainTargets.sort((a, b) => a.dist - b.dist);
        chainTargets.forEach((ct, idx) => {
          igniteBarrel(ct.id, attacker, (idx + 1) * 8);
        });
      }
    }, 2);
  };

  if (delayTicks > 0) {
    system.runTimeout(startFuse, delayTicks);
  } else {
    startFuse();
  }
  return true;
}

// 10. Manojo de Dinamita Pirotécnica 3D (variant 6) — arrojadizo o plantado agachado, mecha 3.0s, r=4.2, dmg=16
function launchManojoDinamita(player) {
  const sneaking = Boolean(player.isSneaking);
  if (!sneaking && activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const dim = player.dimension;
  const startPos = sneaking ? getPlacementPosInFront(player, 1.4) : getLaunchOriginAndDir(player, 0.75).origin;
  const ent = spawnPropEntity(
    dim,
    { x: startPos.x, y: startPos.y, z: startPos.z },
    6,
    sneaking ? "fcx:mode_static" : "fcx:mode_thrown",
    "fcx:state_lit",
    player.getRotation().y
  );
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });

  if (!sneaking) {
    const dir = player.getViewDirection();
    try {
      ent.applyImpulse({ x: dir.x * 0.76, y: Math.max(-0.15, dir.y * 0.72 + 0.20), z: dir.z * 0.76 });
    } catch (e) {}
  }
  playCombatSound(dim, "fcx.pc.barrel_fuse", startPos, { volume: 0.95, pitch: 0.95 });

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.85, z: pos.z }, [1.0, 0.55, 0.15]);

    if (ticks >= 60) { // 3.0s
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 4.2,
        damage: 16,
        causesFire: false,
        knockback: 1.55,
        knockbackY: 0.66,
        attacker: player,
        sound: "fcx.pc.combat_nuke",
        flashCount: 2,
        sparkCount: 2,
        smokeCount: 3,
      });
    }
  }, 2);
  return true;
}

// 11. Mortero de Artillería 3D (variant 7) — se planta mirando hacia vista, mecha 2.0s, dispara 5 obuses parabólicos entre 10 y 18m (r=2.8, causesFire=true, dmg=12)
function spawnArtilleryShell(dim, startPos, targetPos, attacker, radius = 2.8, damage = 12, causesFire = true, fireRain = false, extraOpts = {}) {
  const totalTicks = extraOpts.totalTicks ?? 28;
  const dx = (targetPos.x - startPos.x) / totalTicks;
  const dz = (targetPos.z - startPos.z) / totalTicks;
  const dyBase = (targetPos.y - startPos.y) / totalTicks;
  const arcPeak = extraOpts.arcPeak ?? 7.5;

  let step = 0;
  const iv = system.runInterval(() => {
    step++;
    const t = step / totalTicks;
    const cur = {
      x: startPos.x + dx * step,
      y: startPos.y + dyBase * step + Math.sin(t * Math.PI) * arcPeak,
      z: startPos.z + dz * step,
    };
    spawnCombatParticle(dim, extraOpts.trailParticle || (fireRain ? "fcx:pc_fire_rain" : "fcx:pc_thick_smoke"), cur, extraOpts.trailRgb || (fireRain ? [1.0, 0.35, 0.08] : [0.25, 0.25, 0.28]));
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", cur, extraOpts.sparkRgb || [1.0, 0.72, 0.20]);

    if (step >= 6 && (isSolidAt(dim, cur) || step >= totalTicks)) {
      system.clearRun(iv);
      if (extraOpts.onImpactParticle) {
        spawnCombatParticle(dim, extraOpts.onImpactParticle, cur, extraOpts.onImpactRgb || [1.0, 0.85, 0.25]);
      }
      safeDestructiveExplosion(dim, cur, {
        radius,
        damage,
        lethalityTier: extraOpts.lethalityTier,
        itemId: extraOpts.itemId,
        statusEffect: extraOpts.statusEffect,
        causesFire,
        fireDuration: causesFire ? 4 : 0,
        knockback: extraOpts.knockback ?? 1.15,
        knockbackY: extraOpts.knockbackY ?? 0.48,
        attacker,
        respectClan: Boolean(extraOpts.respectClan),
        slownessTicks: extraOpts.slownessTicks ?? 0,
        slownessAmp: extraOpts.slownessAmp ?? 0,
        sound: extraOpts.sound || (radius >= 5 ? "fcx.pc.combat_nuke" : "fcx.pc.shrapnel_blast"),
        flashCount: radius >= 5 ? 2 : 1,
        sparkCount: 2,
        smokeCount: radius >= 5 ? 3 : 1,
        fireRainCount: fireRain ? 3 : 0,
        shockRingCount: extraOpts.shockRingCount ?? 0,
        shockRgb: extraOpts.shockRgb,
      });
    }
  }, 1);
}

function launchMorteroArtilleria(player) {
  const place = getPlacementPosInFront(player, 1.6);
  const dim = player.dimension;
  const yawDeg = player.getRotation().y;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 7, "fcx:mode_static", "fcx:state_lit", yawDeg);
  if (!ent) return false;

  const dir = player.getViewDirection();
  const baseYawRad = Math.atan2(dir.z, dir.x);
  playCombatSound(dim, "fcx.pc.barrel_fuse", place, { volume: 0.95, pitch: 0.9 });

  let ticks = 0;
  let fired = 0;
  const fanAngles = [-0.30, -0.15, 0.0, 0.15, 0.30];

  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      return;
    }
    const base = ent.location;
    if (ticks < 40) {
      spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: base.x, y: base.y + 0.95, z: base.z }, [1.0, 0.7, 0.2]);
      return;
    }
    if (ticks === 40) {
      try { ent.triggerEvent("fcx:state_fire"); } catch (e) {}
    }

    if ((ticks - 40) % 8 === 0 && fired < 5) {
      const ang = baseYawRad + fanAngles[fired];
      const dist = 10 + Math.random() * 8; // 10..18 bloques adelante
      const targetPos = {
        x: base.x + Math.cos(ang) * dist,
        y: base.y,
        z: base.z + Math.sin(ang) * dist,
      };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(targetPos.x), z: Math.floor(targetPos.z) });
        if (top) targetPos.y = top.y + 1.0;
      } catch (e) {}
      playCombatSound(dim, "fcx.pc.rocket_whoosh", base, { volume: 1.0, pitch: 0.9 + fired * 0.05 });
      spawnCombatParticle(dim, "fcx:pc_blast_flash", { x: base.x, y: base.y + 1.0, z: base.z }, [1.0, 0.65, 0.2]);
      spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.0, z: base.z }, targetPos, player, 2.8, 12, true, false);
      fired++;
    }

    if (fired >= 5 && ticks >= 84) {
      system.clearRun(iv);
      try { ent.remove(); } catch (e) {}
    }
  }, 2);
  return true;
}

// 12. Batería del Caos · 50 Bombas 3D (variant 8) — MAX 1 activa, chat radio 64, mecha 3.5s con nameTag, 30s (50 bombas en anillo 6..22m, r=2.2, dmg=9) + 1 Mega-Bomba Termobárica a 10m (r=5.5, dmg=20)
function launchBateriaCaos(player) {
  if (activeChaosCakes.size >= MAX_ACTIVE_CHAOS_CAKES) {
    player.onScreenDisplay.setActionBar("§4Ya hay una Batería del Caos activa en el servidor.");
    return false;
  }
  const place = getPlacementPosInFront(player, 1.9);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 8, "fcx:mode_static", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  activeChaosCakes.set(ent.id, { entityId: ent.id, startedAt: Date.now(), expiresAt: Date.now() + 90000 });

  // Anuncio en radio 64 bloques
  try {
    const nearby = dim.getPlayers({ location: place, maxDistance: 64 });
    for (const p of nearby) {
      if (isValidPlayer(p)) p.sendMessage("§4§l⚠ ¡BATERÍA DEL CAOS ENCENDIDA! §c¡A cubierto!");
    }
  } catch (e) {}

  playCombatSound(dim, "fcx.pc.barrel_fuse", place, { volume: 1.0, pitch: 0.8 });

  const forward = player.getViewDirection();
  const fLen = Math.max(0.01, Math.hypot(forward.x, forward.z));
  const fx = forward.x / fLen;
  const fz = forward.z / fLen;

  let ticks = 0;
  let bombsFired = 0;
  let megaFired = false;

  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeChaosCakes.delete(ent.id);
      return;
    }
    const base = ent.location;

    // Fase 1: Mecha 3.5s (70 ticks) con nameTag cuenta regresiva
    if (ticks < 70) {
      const rem = ((70 - ticks) / 20).toFixed(1);
      try { ent.nameTag = `§4§l☠ CAOS EN ${rem}s ☠`; } catch (e) {}
      spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: base.x, y: base.y + 1.05, z: base.z }, [1.0, 0.28, 0.12]);
      return;
    }

    if (ticks === 70) {
      try { ent.triggerEvent("fcx:state_fire"); } catch (e) {}
    }

    // Fase 2: 30s = 600 ticks -> 50 bombas (1 cada 12 ticks)
    if (bombsFired < 50 && (ticks - 70) % 12 === 0) {
      bombsFired++;
      try { ent.nameTag = `§4§l☠ CAOS [${bombsFired}/50]`; } catch (e) {}

      const ang = Math.random() * Math.PI * 2;
      const dist = 6 + Math.random() * 16; // anillo 6..22 bloques
      const targetPos = {
        x: base.x + Math.cos(ang) * dist,
        y: base.y,
        z: base.z + Math.sin(ang) * dist,
      };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(targetPos.x), z: Math.floor(targetPos.z) });
        if (top) targetPos.y = top.y + 1.0;
      } catch (e) {}

      if (bombsFired % 2 === 1) {
        playCombatSound(dim, "fcx.pc.rocket_whoosh", base, { volume: 0.9, pitch: 0.95 + Math.random() * 0.25 });
      }
      spawnCombatParticle(dim, "fcx:pc_blast_flash", { x: base.x, y: base.y + 1.0, z: base.z }, [1.0, 0.45, 0.10]);
      spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.05, z: base.z }, targetPos, player, 2.2, 9, false, true, { lethalityTier: 2 });
    }

    // Fase 3: Remate con 1 Mega-Bomba Termobárica a 10 bloques
    if (bombsFired >= 50 && !megaFired && ticks >= 674) {
      megaFired = true;
      try { ent.nameTag = "§4§l☢ MEGA-BOMBA TERMOBÁRICA ☢"; } catch (e) {}
      const megaTarget = {
        x: base.x + fx * 10,
        y: base.y,
        z: base.z + fz * 10,
      };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(megaTarget.x), z: Math.floor(megaTarget.z) });
        if (top) megaTarget.y = top.y + 1.0;
      } catch (e) {}
      playCombatSound(dim, "fcx.pc.rocket_whoosh", base, { volume: 1.0, pitch: 0.72 });
      spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.1, z: base.z }, megaTarget, player, 5.5, 20, true, true, {
        lethalityTier: 4,
        itemId: ITEM_BATERIA_CAOS,
      });
    }

    if (megaFired && ticks >= 690) {
      system.clearRun(iv);
      activeChaosCakes.delete(ent.id);
      try { ent.remove(); } catch (e) {}
    }
  }, 2);
  return true;
}

// =========================================================================
// FASE 2: 10 NUEVAS MECÁNICAS TÁCTICAS, DE ASEDIO Y CONTROL REMOTO
// =========================================================================

const FLASHBANG_GLASS_EXACT = new Set([
  "minecraft:glass",
  "minecraft:tinted_glass",
  "minecraft:glass_pane",
  "minecraft:hard_glass",
  "minecraft:hard_glass_pane",
]);

function isFlashbangBreakableGlass(typeId) {
  const id = String(typeId || "").toLowerCase();
  if (FLASHBANG_GLASS_EXACT.has(id)) return true;
  return id.endsWith("_stained_glass") || id.endsWith("_stained_glass_pane");
}

function shatterGlassInRadius(dim, center, radius = 3.0) {
  if (!dim || !center || (!isBlockBreakEnabled() && !evaluateArenaExplosion(dim.id, center, radius).inActiveArena)) return;
  const r = Math.ceil(radius);
  const cx = Math.floor(center.x);
  const cy = Math.floor(center.y);
  const cz = Math.floor(center.z);
  for (let dx = -r; dx <= r; dx++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.hypot(dx, dy, dz) > radius) continue;
        const bPos = { x: cx + dx, y: cy + dy, z: cz + dz };
        if (isAreaBlockedRespectingArena(dim.id, bPos, 0).blocked) continue;
        try {
          const blk = dim.getBlock(bPos);
          if (blk && isFlashbangBreakableGlass(blk.typeId)) {
            blk.setType("minecraft:air");
            spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: bPos.x + 0.5, y: bPos.y + 0.5, z: bPos.z + 0.5 }, [0.85, 0.96, 1.0]);
          }
        } catch (e) {}
      }
    }
  }
}

function freezeWaterAndLaySnow(dim, center, radius = 3.5) {
  if (!dim || !center || (!isBlockBreakEnabled() && !evaluateArenaExplosion(dim.id, center, radius).inActiveArena)) return;
  const r = Math.ceil(radius);
  const cx = Math.floor(center.x);
  const cy = Math.floor(center.y);
  const cz = Math.floor(center.z);
  for (let dx = -r; dx <= r; dx++) {
    for (let dz = -r; dz <= r; dz++) {
      if (Math.hypot(dx, dz) > radius) continue;
      for (let dy = 2; dy >= -2; dy--) {
        const bPos = { x: cx + dx, y: cy + dy, z: cz + dz };
        if (isAreaBlockedRespectingArena(dim.id, bPos, 0).blocked) continue;
        try {
          const blk = dim.getBlock(bPos);
          if (!blk) continue;
          const tid = blk.typeId;
          if (tid === "minecraft:water" || tid === "minecraft:flowing_water") {
            blk.setType("minecraft:frosted_ice");
          } else if (blk.isAir) {
            const below = dim.getBlock({ x: bPos.x, y: bPos.y - 1, z: bPos.z });
            if (below && !below.isAir && !below.isLiquid && below.typeId !== "minecraft:snow_layer" && below.typeId !== "minecraft:fire") {
              blk.setType("minecraft:snow_layer");
              break;
            }
          }
        } catch (e) {}
      }
    }
  }
}

// 13. Flashbang Pirotécnica (variant 9) — detona 0.9s tras tocar suelo, blinding 4s + nausea 5s + dmg 4 en r=5.5, rompe cristal r=3.0
function launchBombaCegadora(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.75);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 9, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  try {
    ent.applyImpulse({ x: dir.x * 1.12, y: Math.max(-0.12, dir.y * 1.02 + 0.24), z: dir.z * 1.12 });
  } catch (e) {}
  playCombatSound(dim, "random.bow", origin, { volume: 0.85, pitch: 1.25 });

  let ticks = 0;
  let groundedAtTick = -1;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.45, z: pos.z }, [0.55, 0.92, 1.0]);

    if (groundedAtTick < 0 && ticks >= 4 && ent.isOnGround) {
      groundedAtTick = ticks;
      try { ent.triggerEvent("fcx:state_alarm"); } catch (e) {}
    }

    const fuseDone = (groundedAtTick >= 0 && ticks - groundedAtTick >= 18) || ticks >= 70;
    if (fuseDone) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      const res = safeDestructiveExplosion(dim, pos, {
        radius: 1.8,
        damage: 4,
        damageRadius: 5.5,
        causesFire: false,
        knockback: 0.45,
        knockbackY: 0.22,
        attacker: player,
        skipBlockExplosion: true,
        sound: "fcx.pc.flashbang_ring",
        flashCount: 2,
        flashRgb: [0.85, 0.96, 1.0],
        shockRingCount: 1,
        shockRgb: [0.85, 0.96, 1.0],
        sparkCount: 1,
        smokeCount: 0,
        blindnessTicks: 80, // 4s
        nauseaTicks: 100,   // 5s
      });
      if (!res.protected) shatterGlassInRadius(dim, pos, 3.0);
    }
  }, 2);
  return true;
}

// 14. Bomba Criogénica (variant 10) — impacto: cryo_shatter + cryo_shards, slowness III (5s) + dmg 10 en r=4.5, congela agua/nieve en r=3.5
function launchGranadaCriogenica(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.75);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 10, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  try {
    ent.applyImpulse({ x: dir.x * 0.96, y: Math.max(-0.15, dir.y * 0.88 + 0.24), z: dir.z * 0.96 });
  } catch (e) {}
  playCombatSound(dim, "random.bow", origin, { volume: 0.85, pitch: 1.05 });

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_cryo_shards", { x: pos.x, y: pos.y + 0.45, z: pos.z }, [0.5, 0.95, 1.0]);

    let hitEntity = false;
    if (ticks >= 4) {
      try {
        const near = dim.getEntities({
          location: pos,
          maxDistance: 1.15,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        hitEntity = near.some((e) => e.id !== player.id);
      } catch (e) {}
    }

    if ((ticks >= 6 && ent.isOnGround) || hitEntity || ticks >= 65) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      const res = safeDestructiveExplosion(dim, pos, {
        radius: 2.0,
        damage: 10,
        damageRadius: 4.5,
        causesFire: false,
        knockback: 0.85,
        knockbackY: 0.35,
        attacker: player,
        skipBlockExplosion: true,
        sound: "fcx.pc.cryo_shatter",
        flashCount: 1,
        flashRgb: [0.45, 0.94, 1.0],
        cryoCount: 3,
        sparkCount: 0,
        smokeCount: 0,
        slownessTicks: 100, // 5s
        slownessAmp: 2,     // Nivel 3
      });
      if (!res.protected) freezeWaterAndLaySnow(dim, pos, 3.5);
    }
  }, 2);
  return true;
}

// 15. Bomba de Impulso / Onda de Choque (variant 9 con shockwave cian) — gran empuje radial y vertical (rocket-jump), dmg 4 en r=4.5
function launchBombaImpulso(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.75);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 9, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  try {
    ent.applyImpulse({ x: dir.x * 1.06, y: Math.max(-0.15, dir.y * 0.96 + 0.22), z: dir.z * 1.06 });
  } catch (e) {}
  playCombatSound(dim, "random.bow", origin, { volume: 0.85, pitch: 1.35 });

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.35, z: pos.z }, [0.35, 0.92, 1.0]);

    let hitEntity = false;
    if (ticks >= 4) {
      try {
        const near = dim.getEntities({
          location: pos,
          maxDistance: 1.15,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        hitEntity = near.some((e) => e.id !== player.id);
      } catch (e) {}
    }

    if ((ticks >= 6 && ent.isOnGround) || hitEntity || ticks >= 60) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 2.0,
        damage: 4,
        damageRadius: 4.5,
        causesFire: false,
        knockback: 2.35,
        knockbackY: 0.98,
        attacker: player,
        allowSelfRocketJump: true,
        skipBlockExplosion: true,
        sound: "fcx.pc.shockwave_boom",
        flashCount: 1,
        flashRgb: [0.38, 0.94, 1.0],
        shockRingCount: 2,
        shockRgb: [0.35, 0.95, 1.0],
        sparkCount: 1,
        smokeCount: 0,
      });
    }
  }, 2);
  return true;
}

// 16. Torpedo Submarino (variant 11) — funciona bajo el agua, burbujas, allowUnderwater: true, r=3.2 dmg=14
function isWaterAt(dim, pos) {
  try {
    const blk = dim.getBlock({ x: Math.floor(pos.x), y: Math.floor(pos.y), z: Math.floor(pos.z) });
    const tid = blk?.typeId;
    return tid === "minecraft:water" || tid === "minecraft:flowing_water";
  } catch (e) {
    return false;
  }
}

function launchTorpedoAgua(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.85);
  const dim = player.dimension;
  const rot = player.getRotation();
  const ent = spawnPropEntity(dim, origin, 11, "fcx:mode_projectile", "fcx:state_lit", rot.y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  playCombatSound(dim, "random.splash", origin, { volume: 0.9, pitch: 1.0 });

  let pos = { ...origin };
  let vel = { x: dir.x * 0.72, y: dir.y * 0.65, z: dir.z * 0.72 };
  let ticks = 0;
  let submergedTicks = 0;

  const iv = system.runInterval(() => {
    ticks++;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }

    const inWater = isWaterAt(dim, pos);
    if (inWater) {
      submergedTicks++;
      // En el agua avanza estable y se hunde suavemente
      vel.y = Math.max(-0.25, vel.y * 0.92 - 0.008);
      vel.x *= 0.992;
      vel.z *= 0.992;
      if (ticks % 2 === 0) {
        try { dim.spawnParticle("minecraft:bubble_column_up_particle", pos); } catch (e) {}
        spawnCombatParticle(dim, "fcx:pc_cryo_shards", pos, [0.65, 0.95, 1.0]);
      }
    } else {
      // En aire cae por gravedad hasta entrar al agua o tocar suelo
      vel.y -= 0.045;
      if (ticks % 2 === 0) {
        spawnCombatParticle(dim, "fcx:pc_thick_smoke", pos, [0.45, 0.48, 0.52]);
      }
    }

    const nextPos = { x: pos.x + vel.x, y: pos.y + vel.y, z: pos.z + vel.z };
    let hit = isSolidAt(dim, nextPos) || submergedTicks >= 60 || ticks >= 100;
    if (!hit && ticks >= 4) {
      try {
        const near = dim.getEntities({
          location: nextPos,
          maxDistance: 1.2,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        if (near.some((e) => e.id !== player.id)) hit = true;
      } catch (e) {}
    }

    if (hit) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, nextPos, {
        radius: 3.2,
        damage: 14,
        causesFire: false,
        allowUnderwater: true,
        knockback: 1.35,
        knockbackY: 0.55,
        attacker: player,
        sound: "fcx.pc.torpedo_detonate",
        flashCount: 1,
        flashRgb: [0.55, 0.92, 1.0],
        sparkCount: 2,
        smokeCount: 2,
        shockRingCount: 1,
        shockRgb: [0.55, 0.92, 1.0],
      });
      return;
    }

    pos = nextPos;
    const yawDeg = (-Math.atan2(vel.x, vel.z) * 180) / Math.PI;
    try { ent.teleport(pos, { rotation: { x: 0, y: yawDeg } }); } catch (e) {}
  }, 1);
  return true;
}

// 17. Carga C4 de Pólvora 3D (variant 12) + 18. Detonador Remoto
function getPlayerActiveC4List(playerId) {
  const list = [];
  for (const [id, st] of activeC4.entries()) {
    if (st.ownerId !== playerId) continue;
    try {
      const ent = world.getEntity(id);
      if (isValidEntity(ent)) {
        list.push({ id, st, ent });
      } else {
        activeC4.delete(id);
      }
    } catch (e) {
      activeC4.delete(id);
    }
  }
  list.sort((a, b) => a.st.plantedAt - b.st.plantedAt);
  return list;
}

function detonateC4(c4Id, attacker = null) {
  const st = activeC4.get(c4Id);
  if (!st || st.detonated) return false;
  st.detonated = true;
  activeC4.delete(c4Id);

  let ent = null;
  try { ent = world.getEntity(c4Id); } catch (e) {}
  if (!isValidEntity(ent)) return false;

  const dim = ent.dimension;
  const pos = ent.location;
  let owner = isValidPlayer(attacker) ? attacker : null;
  if (!owner && st.ownerId) {
    try { owner = world.getAllPlayers().find((p) => p.id === st.ownerId) || null; } catch (e) {}
  }
  try { ent.remove(); } catch (e) {}

  safeDestructiveExplosion(dim, pos, {
    radius: 3.8,
    damage: 16,
    causesFire: true,
    fireDuration: 4,
    knockback: 1.5,
    knockbackY: 0.65,
    attacker: owner,
    sound: "fcx.pc.combat_nuke",
    flashCount: 2,
    sparkCount: 3,
    smokeCount: 3,
  });
  return true;
}

function detonateBarrelImmediate(barrelId, attacker = null) {
  const st = activeBarrels.get(barrelId);
  if (!st || st.ignited) return false;
  st.ignited = true;
  activeBarrels.delete(barrelId);

  let ent = null;
  try { ent = world.getEntity(barrelId); } catch (e) {}
  if (!isValidEntity(ent)) return false;

  const dim = ent.dimension;
  const pos = ent.location;
  try { ent.remove(); } catch (e) {}

  safeDestructiveExplosion(dim, pos, {
    radius: 4.5,
    damage: 18,
    causesFire: true,
    fireDuration: 4,
    knockback: 1.65,
    knockbackY: 0.72,
    attacker: isValidPlayer(attacker) ? attacker : undefined,
    sound: "fcx.pc.combat_nuke",
    flashCount: 2,
    sparkCount: 3,
    smokeCount: 3,
  });
  return true;
}

function placeCargaC4(player) {
  const playerC4 = getPlayerActiveC4List(player.id);
  if (playerC4.length >= MAX_ACTIVE_C4_PER_PLAYER) {
    // Desarmar la mas vieja del jugador
    const oldest = playerC4[0];
    if (oldest) {
      activeC4.delete(oldest.id);
      try { oldest.ent.remove(); } catch (e) {}
      player.onScreenDisplay.setActionBar("§e7.ª C4 colocada: §7se desarmó tu carga más antigua.");
    }
  } else if (activeC4.size >= MAX_ACTIVE_C4_GLOBAL) {
    player.onScreenDisplay.setActionBar(`§eLímite global de C4 alcanzado (${MAX_ACTIVE_C4_GLOBAL}).`);
    return false;
  }

  const place = getPlacementPosInFront(player, 1.55);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 12, "fcx:mode_static", "fcx:state_idle", place.yaw);
  if (!ent) return false;

  activeC4.set(ent.id, {
    entityId: ent.id,
    dimId: dim.id,
    ownerId: player.id,
    ownerName: player.name,
    plantedAt: Date.now(),
    detonated: false,
  });

  playCombatSound(dim, "fcx.pc.c4_click_arm", place, { volume: 0.95, pitch: 1.0 });
  if (playerC4.length < MAX_ACTIVE_C4_PER_PLAYER) {
    player.onScreenDisplay.setActionBar(`§aCarga C4 armada (§f${playerC4.length + 1}/${MAX_ACTIVE_C4_PER_PLAYER}§a). Usa §eDetonador Remoto§a.`);
  }
  return true;
}

function useDetonadorRemoto(player) {
  const dim = player.dimension;
  const pPos = player.location;

  if (player.isSneaking) {
    const owned = getPlayerActiveC4List(player.id);
    let nearestDist = Infinity;
    for (const c of owned) {
      if (c.st.dimId !== dim.id) continue;
      const d = Math.hypot(c.ent.location.x - pPos.x, c.ent.location.y - pPos.y, c.ent.location.z - pPos.z);
      if (d < nearestDist) nearestDist = d;
    }
    playCombatSound(dim, "fcx.pc.c4_click_arm", pPos, { volume: 0.65, pitch: 1.35 });
    const distTxt = Number.isFinite(nearestDist) ? `${nearestDist.toFixed(1)}m` : "otra dimensión / ninguna";
    player.onScreenDisplay.setActionBar(`§bC4 activas: §f${owned.length}/${MAX_ACTIVE_C4_PER_PLAYER} §8| §7Más cercana: §f${distTxt}`);
    return true;
  }

  // Detonar en cascada (3 ticks de diferencia) todas las C4 del jugador en radio 64 + barriles en radio 32
  const targets = [];
  for (const [id, st] of activeC4.entries()) {
    if (st.ownerId !== player.id || st.detonated || st.dimId !== dim.id) continue;
    try {
      const ent = world.getEntity(id);
      if (!isValidEntity(ent)) { activeC4.delete(id); continue; }
      const d = Math.hypot(ent.location.x - pPos.x, ent.location.y - pPos.y, ent.location.z - pPos.z);
      if (d <= 64) targets.push({ kind: "c4", id, dist: d, ent });
    } catch (e) { activeC4.delete(id); }
  }
  for (const [id, st] of activeBarrels.entries()) {
    if (st.ownerId !== player.id || st.ignited || st.dimId !== dim.id) continue;
    try {
      const ent = world.getEntity(id);
      if (!isValidEntity(ent)) { activeBarrels.delete(id); continue; }
      const d = Math.hypot(ent.location.x - pPos.x, ent.location.y - pPos.y, ent.location.z - pPos.z);
      if (d <= 32) targets.push({ kind: "barrel", id, dist: d, ent });
    } catch (e) { activeBarrels.delete(id); }
  }

  playCombatSound(dim, "fcx.pc.c4_click_arm", pPos, { volume: 1.0, pitch: 1.05 });

  if (targets.length === 0) {
    player.onScreenDisplay.setActionBar("§7Sin C4 (64m) ni Barriles propios (32m) en rango.");
    return true;
  }

  targets.sort((a, b) => a.dist - b.dist);
  let c4Count = 0;
  let barrelCount = 0;
  targets.forEach((t, idx) => {
    if (t.kind === "c4") c4Count++;
    else barrelCount++;
    try { t.ent.triggerEvent("fcx:state_alarm"); } catch (e) {}
    const delay = idx * 3;
    if (delay === 0) {
      if (t.kind === "c4") detonateC4(t.id, player);
      else detonateBarrelImmediate(t.id, player);
    } else {
      system.runTimeout(() => {
        if (t.kind === "c4") detonateC4(t.id, player);
        else detonateBarrelImmediate(t.id, player);
      }, delay);
    }
  });

  player.onScreenDisplay.setActionBar(`§c§lDETONACIÓN REMOTA: §f${c4Count} C4 §7+ §f${barrelCount} Barriles`);
  return true;
}

// 19. Cohete Taladro Perforador — perfora 6 bloques en linea recta ejecutando 4 explosiones encadenadas (r=1.7, dmg=9, cada 5 ticks)
const INDESTRUCTIBLE_DRILL_BLOCKS = new Set([
  "minecraft:bedrock",
  "minecraft:barrier",
  "minecraft:end_portal_frame",
  "minecraft:end_portal",
  "minecraft:end_gateway",
  "minecraft:command_block",
  "minecraft:repeating_command_block",
  "minecraft:chain_command_block",
  "minecraft:reinforced_deepslate",
]);

function isIndestructibleAt(dim, pos) {
  try {
    const blk = dim.getBlock({ x: Math.floor(pos.x), y: Math.floor(pos.y), z: Math.floor(pos.z) });
    return Boolean(blk && INDESTRUCTIBLE_DRILL_BLOCKS.has(blk.typeId));
  } catch (e) {
    return false;
  }
}

function fireTaladroTunel(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.95);
  const dim = player.dimension;
  const rot = player.getRotation();
  const ent = spawnPropEntity(dim, origin, 4, "fcx:mode_projectile", "fcx:state_fire", rot.y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  playCombatSound(dim, "fcx.pc.rocket_whoosh", origin, { volume: 1.0, pitch: 1.15 });

  let pos = { ...origin };
  const speedPerTick = 1.55;
  let traveled = 0;

  const startDrillSequence = (impactPos) => {
    let blastStep = 0;
    const drillIv = system.runInterval(() => {
      const stepPos = {
        x: impactPos.x + dir.x * (blastStep * 1.85),
        y: impactPos.y + dir.y * (blastStep * 1.85),
        z: impactPos.z + dir.z * (blastStep * 1.85),
      };
      if (isIndestructibleAt(dim, stepPos)) {
        system.clearRun(drillIv);
        try { player.onScreenDisplay.setActionBar("§eTaladro detenido por roca madre / bloque indestructible."); } catch (e) {}
        return;
      }
      const res = safeDestructiveExplosion(dim, stepPos, {
        radius: 1.7,
        damage: 9,
        causesFire: false,
        knockback: 0.9,
        knockbackY: 0.35,
        attacker: player,
        sound: "fcx.pc.shrapnel_blast",
        soundPitch: 0.85 + blastStep * 0.12,
        flashCount: 1,
        sparkCount: 2,
        smokeCount: 2,
      });
      if (res.protected) {
        system.clearRun(drillIv);
        return;
      }
      blastStep++;
      if (blastStep >= 4) {
        system.clearRun(drillIv);
      }
    }, 5);
  };

  const iv = system.runInterval(() => {
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const nextPos = {
      x: pos.x + dir.x * speedPerTick,
      y: pos.y + dir.y * speedPerTick,
      z: pos.z + dir.z * speedPerTick,
    };
    traveled += speedPerTick;

    let hit = isSolidAt(dim, nextPos) || traveled >= 32;
    if (!hit) {
      try {
        const near = dim.getEntities({
          location: nextPos,
          maxDistance: 1.25,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        if (near.some((e) => e.id !== player.id)) hit = true;
      } catch (e) {}
    }

    if (hit) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      startDrillSequence(nextPos);
      return;
    }

    pos = nextPos;
    try { ent.teleport(pos, { rotation: { x: rot.x, y: rot.y } }); } catch (e) {}
    spawnCombatParticle(dim, "fcx:pc_thick_smoke", pos, [0.32, 0.32, 0.35]);
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", pos, [1.0, 0.82, 0.25]);
  }, 1);
  return true;
}

// 20. Torito Infernal 3D (variant 14) — MAX 1 activo, mecha 2.0s, 12s persiguiendo en 16m + 4 mini-explosiones + autodestruccion r=4.2 dmg=18
function launchToritoInfernal(player) {
  if (activeInfernalToritos.size >= MAX_ACTIVE_INFERNAL_TORITOS) {
    player.onScreenDisplay.setActionBar("§6Ya hay un Torito Infernal embistiendo en el mundo.");
    return false;
  }
  const place = getPlacementPosInFront(player, 1.85);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 14, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  activeInfernalToritos.set(ent.id, { entityId: ent.id, startedAt: Date.now() });
  playCombatSound(dim, "fcx.pc.barrel_fuse", place, { volume: 1.0, pitch: 1.05 });

  const forward = player.getViewDirection();
  let lastDir = { x: forward.x, z: forward.z };
  let ticks = 0;
  let miniCount = 0;

  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeInfernalToritos.delete(ent.id);
      return;
    }
    const pos = ent.location;

    // Fase 1: Mecha 2.0s (40 ticks)
    if (ticks < 40) {
      const rem = ((40 - ticks) / 20).toFixed(1);
      try { ent.nameTag = `§6§l🐂 TORITO EN ${rem}s`; } catch (e) {}
      spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.85, z: pos.z }, [1.0, 0.45, 0.10]);
      return;
    }

    if (ticks === 40) {
      try { ent.triggerEvent("fcx:state_fire"); } catch (e) {}
      playCombatSound(dim, "fcx.pc.homing_screech", pos, { volume: 1.0, pitch: 0.85 });
    }

    const chargeTicks = ticks - 40; // 0..240 (12s)
    const remCharge = Math.max(0.1, (240 - chargeTicks) / 20).toFixed(1);
    try { ent.nameTag = `§4§l🔥 TORITO INFERNAL §e${remCharge}s`; } catch (e) {}

    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.65, z: pos.z }, [1.0, 0.42, 0.08]);
    if (ticks % 4 === 0) {
      spawnCombatParticle(dim, "fcx:pc_fire_rain", { x: pos.x, y: pos.y + 0.9, z: pos.z }, [1.0, 0.30, 0.05]);
    }
    if (chargeTicks % 32 === 0 && chargeTicks > 0) {
      playCombatSound(dim, "fcx.pc.homing_screech", pos, { volume: 0.9, pitch: 0.82 + Math.random() * 0.25 });
    }

    // Buscar objetivo enemigo más cercano en 16 bloques (ignora lanzador, novatos y mascotas)
    let bestTarget = null;
    let bestDist = 16.5;
    try {
      const candidates = dim.getEntities({
        location: pos,
        maxDistance: 16,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
      });
      for (const c of candidates) {
        if (!isValidEntity(c) || c.id === player.id || isTamedPet(c) || c.typeId === "fcx:survival_prop") continue;
        if (c.typeId === "minecraft:player") {
          if (isPlayerProtectedFromPvp(c, player)) continue;
        }
        const d = Math.hypot(c.location.x - pos.x, c.location.y - pos.y, c.location.z - pos.z);
        if (d < bestDist) {
          bestDist = d;
          bestTarget = c;
        }
      }
    } catch (e) {}

    if (bestTarget) {
      lastDir = { x: bestTarget.location.x - pos.x, z: bestTarget.location.z - pos.z };
    }
    const len = Math.max(0.05, Math.hypot(lastDir.x, lastDir.z));
    const fx = lastDir.x / len;
    const fz = lastDir.z / len;
    const weave = Math.sin(ticks * 0.35) * 0.24;
    const mx = fx - fz * weave;
    const mz = fz + fx * weave;
    const mLen = Math.max(0.05, Math.hypot(mx, mz));
    const speed = bestTarget ? 0.44 : 0.34;
    const yawDeg = (-Math.atan2(mx, mz) * 180) / Math.PI;
    try {
      ent.setRotation({ x: 0, y: yawDeg });
      ent.applyImpulse({
        x: (mx / mLen) * speed,
        y: ent.isOnGround ? 0.14 : -0.04,
        z: (mz / mLen) * speed,
      });
    } catch (e) {}

    // 4 mini-explosiones durante el recorrido (cada 3.0s: chargeTicks 60, 120, 180, 236)
    if (miniCount < 4 && (chargeTicks >= (miniCount + 1) * 58)) {
      miniCount++;
      safeDestructiveExplosion(dim, pos, {
        radius: 1.5,
        damage: 6,
        causesFire: true,
        fireDuration: 3,
        knockback: 0.9,
        knockbackY: 0.38,
        attacker: player,
        sound: "fcx.pc.shrapnel_blast",
        flashCount: 1,
        sparkCount: 2,
        fireRainCount: 2,
      });
    }

    // Autodestrucción final tras 12s de embestida (40 + 240 = 280 ticks)
    if (ticks >= 280) {
      system.clearRun(iv);
      activeInfernalToritos.delete(ent.id);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 4.2,
        damage: 18,
        causesFire: true,
        fireDuration: 5,
        knockback: 1.65,
        knockbackY: 0.72,
        attacker: player,
        sound: "fcx.pc.combat_nuke",
        flashCount: 2,
        sparkCount: 3,
        smokeCount: 3,
        fireRainCount: 4,
      });
    }
  }, 2);
  return true;
}

// 21. Bengala de Bombardeo Aéreo (variant 13) — MAX 1 activo, aviso 48m, humo 3.5s + sirena + 8 misiles diagonales desde +32m
function spawnAirstrikeMissile(dim, targetPos, attacker) {
  const startPos = {
    x: targetPos.x + (Math.random() - 0.5) * 14 - 8,
    y: targetPos.y + 32,
    z: targetPos.z + (Math.random() - 0.5) * 14 - 8,
  };
  const totalTicks = 22;
  const dx = (targetPos.x - startPos.x) / totalTicks;
  const dy = (targetPos.y - startPos.y) / totalTicks;
  const dz = (targetPos.z - startPos.z) / totalTicks;

  let step = 0;
  const iv = system.runInterval(() => {
    step++;
    const cur = {
      x: startPos.x + dx * step,
      y: startPos.y + dy * step,
      z: startPos.z + dz * step,
    };
    spawnCombatParticle(dim, "fcx:pc_thick_smoke", cur, [0.22, 0.22, 0.25]);
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", cur, [1.0, 0.42, 0.14]);
    spawnCombatParticle(dim, "fcx:pc_fire_rain", cur, [1.0, 0.25, 0.08]);

    if (step >= 6 && (isSolidAt(dim, cur) || step >= totalTicks)) {
      system.clearRun(iv);
      safeDestructiveExplosion(dim, cur, {
        radius: 2.8,
        damage: 14,
        causesFire: true,
        fireDuration: 4,
        knockback: 1.35,
        knockbackY: 0.55,
        attacker,
        sound: "fcx.pc.combat_nuke",
        soundPitch: 0.96 + Math.random() * 0.14,
        flashCount: 2,
        sparkCount: 2,
        smokeCount: 2,
        fireRainCount: 3,
      });
    }
  }, 1);
}

function launchLluviaCohetes(player) {
  if (activeAirstrikes.size >= MAX_ACTIVE_AIRSTRIKES) {
    player.onScreenDisplay.setActionBar("§cYa hay un bombardeo aéreo activo en el servidor.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.75);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 13, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const strikeId = `air_${nextSeqId++}`;
  activeAirstrikes.set(strikeId, { entityId: ent.id, startedAt: Date.now() });
  try {
    ent.applyImpulse({ x: dir.x * 0.85, y: Math.max(-0.12, dir.y * 0.78 + 0.22), z: dir.z * 0.85 });
  } catch (e) {}

  let landed = false;
  let ticks = 0;
  let flareTicks = 0;
  let missilesFired = 0;
  let announced = false;

  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeAirstrikes.delete(strikeId);
      return;
    }
    const pos = ent.location;

    if (!landed) {
      spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.75, z: pos.z }, [1.0, 0.22, 0.65]);
      if ((ticks >= 6 && ent.isOnGround) || ticks >= 30) {
        landed = true;
        if (!announced) {
          announced = true;
          try {
            const nearby = dim.getPlayers({ location: pos, maxDistance: 48 });
            for (const p of nearby) {
              if (isValidPlayer(p)) p.sendMessage("§c§l⚠ ¡SEÑAL DE BOMBARDEO DETECTADA!");
            }
          } catch (e) {}
        }
        playCombatSound(dim, "fcx.pc.airstrike_siren", pos, { volume: 1.0, pitch: 1.0, maxDistance: 96 });
      }
      return;
    }

    flareTicks += 2;
    try {
      const rem = Math.max(0.0, (70 - flareTicks) / 20).toFixed(1);
      ent.nameTag = flareTicks < 70 ? `§d§l📡 BOMBARDEO EN ${rem}s` : `§c§l✈ IMPACTO [${missilesFired}/8]`;
    } catch (e) {}

    // Columna de humo/senal carmesi/magenta por 3.5s (70 ticks)
    if (flareTicks <= 70 && flareTicks % 4 === 0) {
      spawnCombatParticle(dim, "fcx:pc_signal_flare", { x: pos.x, y: pos.y + 0.85, z: pos.z }, [1.0, 0.18, 0.62]);
      spawnCombatParticle(dim, "fcx:pc_thick_smoke", { x: pos.x, y: pos.y + 1.0, z: pos.z }, [0.55, 0.12, 0.38]);
    }

    if (flareTicks === 44) {
      playCombatSound(dim, "fcx.pc.airstrike_siren", pos, { volume: 0.95, pitch: 1.08, maxDistance: 96 });
    }

    // Luego 8 misiles caen cada 6 ticks barriendo radio 9m
    if (flareTicks >= 70 && missilesFired < 8 && (flareTicks - 70) % 6 === 0) {
      missilesFired++;
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * 9.0;
      const targetPos = {
        x: pos.x + Math.cos(ang) * r,
        y: pos.y,
        z: pos.z + Math.sin(ang) * r,
      };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(targetPos.x), z: Math.floor(targetPos.z) });
        if (top) targetPos.y = top.y + 1.0;
      } catch (e) {}
      spawnAirstrikeMissile(dim, targetPos, player);
    }

    if (missilesFired >= 8 && flareTicks >= 130) {
      system.clearRun(iv);
      activeAirstrikes.delete(strikeId);
      try { ent.remove(); } catch (e) {}
    }
  }, 2);
  return true;
}

// 22. Batería Apocalipsis · 150 Bombas 3D (variant 15) — comparte MAX_ACTIVE_CHAOS_CAKES = 1, 45s en 4 fases + 3 Mega-Bombas Termobaricas
function launchBateriaApocalipsis(player) {
  if (activeChaosCakes.size >= MAX_ACTIVE_CHAOS_CAKES) {
    player.onScreenDisplay.setActionBar("§4Ya hay una Súper Batería activa en el servidor.");
    return false;
  }
  const place = getPlacementPosInFront(player, 2.2);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 15, "fcx:mode_static", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  activeChaosCakes.set(ent.id, { entityId: ent.id, startedAt: Date.now(), expiresAt: Date.now() + 90000 });

  // Anuncio en radio 96 bloques
  try {
    const nearby = dim.getPlayers({ location: place, maxDistance: 96 });
    for (const p of nearby) {
      if (isValidPlayer(p)) p.sendMessage("§4§l☠ ¡BATERÍA APOCALIPSIS (150 BOMBAS) ENCENDIDA! §c¡BUSQUEN REFUGIO!");
    }
  } catch (e) {}

  playCombatSound(dim, "fcx.pc.barrel_fuse", place, { volume: 1.0, pitch: 0.75, maxDistance: 96 });

  const forward = player.getViewDirection();
  const fLen = Math.max(0.01, Math.hypot(forward.x, forward.z));
  const fx = forward.x / fLen;
  const fz = forward.z / fLen;

  let ticks = 0;
  let bombsFired = 0;
  let megaCount = 0;

  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeChaosCakes.delete(ent.id);
      return;
    }
    const base = ent.location;

    // Mecha 4.0s (80 ticks)
    if (ticks < 80) {
      const rem = ((80 - ticks) / 20).toFixed(1);
      try { ent.nameTag = `§4§l☠ APOCALIPSIS §f[0/150] • Mecha ${rem}s`; } catch (e) {}
      spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: base.x - 0.7, y: base.y + 1.15, z: base.z }, [1.0, 0.35, 0.10]);
      spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: base.x + 0.7, y: base.y + 1.15, z: base.z }, [1.0, 0.72, 0.18]);
      return;
    }

    if (ticks === 80) {
      try { ent.triggerEvent("fcx:state_fire"); } catch (e) {}
      playCombatSound(dim, "fcx.pc.airstrike_siren", base, { volume: 0.95, pitch: 0.9, maxDistance: 96 });
    }

    const fireTicks = ticks - 80; // 45s = 900 ticks

    // 147 ráfagas (1 cada 6 ticks hasta fireTicks=882) + 3 Mega-Bombas Termobáricas = 150 total
    if (bombsFired < 147 && fireTicks % 6 === 0) {
      bombsFired++;
      const phaseRoman = bombsFired <= 40 ? "Fase I" : bombsFired <= 85 ? "Fase II" : bombsFired <= 125 ? "Fase III" : "Fase IV";
      try { ent.nameTag = `§4§l☠ APOCALIPSIS §f[${bombsFired}/150] • ${phaseRoman}`; } catch (e) {}

      const ang = Math.random() * Math.PI * 2;
      const minR = bombsFired <= 40 ? 6 : 7;
      const maxR = bombsFired <= 40 ? 20 : 25;
      const dist = minR + Math.random() * (maxR - minR);
      const targetPos = {
        x: base.x + Math.cos(ang) * dist,
        y: base.y,
        z: base.z + Math.sin(ang) * dist,
      };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(targetPos.x), z: Math.floor(targetPos.z) });
        if (top) targetPos.y = top.y + 1.0;
      } catch (e) {}

      if (bombsFired % 3 === 1) {
        playCombatSound(dim, "fcx.pc.rocket_whoosh", base, { volume: 0.85, pitch: 0.92 + Math.random() * 0.30, maxDistance: 96 });
      }
      spawnCombatParticle(dim, "fcx:pc_blast_flash", { x: base.x, y: base.y + 1.25, z: base.z }, [1.0, 0.55, 0.14]);

      if (bombsFired <= 40) {
        // Fase I: rafagas rapidas ligeras
        spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.25, z: base.z }, targetPos, player, 1.8, 6, false, false, { totalTicks: 22 });
      } else if (bombsFired <= 85) {
        // Fase II: racimos incendiarios
        spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.25, z: base.z }, targetPos, player, 2.1, 7, true, true, { totalTicks: 24, sound: "fcx.pc.napalm_ignite" });
      } else if (bombsFired <= 125) {
        // Fase III: bombas de impulso + fuego
        spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.25, z: base.z }, targetPos, player, 2.2, 8, false, false, {
          totalTicks: 22,
          knockback: 2.05,
          knockbackY: 0.85,
          sound: "fcx.pc.shockwave_boom",
          shockRingCount: 1,
          shockRgb: [0.45, 0.92, 1.0],
          sparkRgb: [0.45, 0.92, 1.0],
        });
      } else {
        // Fase IV: bombardeo pesado previo al clímax
        spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.25, z: base.z }, targetPos, player, 2.5, 9, true, true, { totalTicks: 24 });
      }
    }

    // Cierre: 3 Mega-Bombas Termobáricas escalonadas (bombas 148, 149, 150)
    if (bombsFired >= 147 && megaCount < 3 && fireTicks >= 888 + megaCount * 12) {
      megaCount++;
      const totalNum = 147 + megaCount;
      try { ent.nameTag = `§4§l☠ APOCALIPSIS §f[${totalNum}/150] • Fase IV`; } catch (e) {}

      const spreadYaw = Math.atan2(fz, fx) + (megaCount - 2) * 0.65;
      const megaDist = 11 + megaCount * 2;
      const megaTarget = {
        x: base.x + Math.cos(spreadYaw) * megaDist,
        y: base.y,
        z: base.z + Math.sin(spreadYaw) * megaDist,
      };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(megaTarget.x), z: Math.floor(megaTarget.z) });
        if (top) megaTarget.y = top.y + 1.0;
      } catch (e) {}

      playCombatSound(dim, "fcx.pc.rocket_whoosh", base, { volume: 1.0, pitch: 0.68, maxDistance: 96 });
      spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.3, z: base.z }, megaTarget, player, 5.5, 20, true, true, {
        totalTicks: 26,
        arcPeak: 9.0,
        knockback: 2.0,
        knockbackY: 0.82,
        sound: "fcx.pc.combat_nuke",
        lethalityTier: 4,
        itemId: ITEM_BATERIA_APOCALIPSIS,
      });
    }

    if (megaCount >= 3 && fireTicks >= 930) {
      system.clearRun(iv);
      activeChaosCakes.delete(ent.id);
      try { ent.remove(); } catch (e) {}
    }
  }, 2);
  return true;
}

// =========================================================================
// FASE 3: ARSENAL PROHIBIDO — 10 PIROTECNIAS EXÓTICAS DESTRUCTIVAS (v1.2.0)
// =========================================================================

// 23. Bomba de Singularidad (variant 16) — MAX 1 activa, levita 1.5b, 3.5s succionando en r=11, implosion r=4.5 dmg=18
function launchBombaSingularidad(player) {
  if (activeSingularities.size >= MAX_ACTIVE_SINGULARITIES) {
    player.onScreenDisplay.setActionBar("§5Ya hay una Bomba de Singularidad activa en el servidor.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.8);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 16, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const sid = `sing_${nextSeqId++}`;
  const state = { id: sid, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activeSingularities.set(sid, state);

  try {
    ent.applyImpulse({ x: dir.x * 0.88, y: Math.max(-0.15, dir.y * 0.82 + 0.24), z: dir.z * 0.88 });
  } catch (e) {}
  playCombatSound(dim, "random.bow", origin, { volume: 0.9, pitch: 0.72 });

  let phase = "flight";
  let ticks = 0;
  let vortexTicks = 0;
  let corePos = { ...origin };

  const iv = system.runInterval(() => {
    ticks++;
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activeSingularities.delete(sid);
      return;
    }

    if (phase === "flight") {
      const pos = ent.location;
      if (ticks % 2 === 0) {
        spawnCombatParticle(dim, "fcx:pc_plasma_orb", pos, [0.78, 0.20, 0.98]);
      }
      if ((ticks >= 6 && ent.isOnGround) || ticks >= 24) {
        phase = "vortex";
        corePos = { x: pos.x, y: pos.y + 1.5, z: pos.z };
        try {
          ent.triggerEvent("fcx:mode_projectile");
          ent.triggerEvent("fcx:state_alarm");
          ent.teleport(corePos);
        } catch (e) {}
        playCombatSound(dim, "fcx.pc.void_implode", corePos, { volume: 0.95, pitch: 1.0, maxDistance: 96 });
      }
      return;
    }

    vortexTicks++;
    const rem = Math.max(0.0, (70 - vortexTicks) / 20).toFixed(1);
    try {
      ent.nameTag = `§5§l✦ SINGULARIDAD §d${rem}s`;
      ent.teleport(corePos);
    } catch (e) {}

    if (vortexTicks % 4 === 1) {
      spawnCombatParticle(dim, "fcx:pc_void_vortex", corePos, [0.82, 0.18, 0.98]);
    }

    // Succionar cada 3 ticks hacia el nucleo a jugadores validos, mobs e items sueltos en radio 11
    if (vortexTicks % 3 === 0) {
      try {
        const candidates = dim.getEntities({
          location: corePos,
          maxDistance: 11,
          excludeTypes: ["minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
        });
        for (const t of candidates) {
          if (!isValidEntity(t)) continue;
          const guard = canApplyExoticEffect(dim, corePos, player, t, { allowItems: true, excludeActor: false });
          if (!guard.allowed) continue;
          const dx = corePos.x - t.location.x;
          const dy = corePos.y - t.location.y;
          const dz = corePos.z - t.location.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist < 0.65 || dist > 11.2) continue;
          const ux = dx / dist;
          const uy = dy / dist;
          const uz = dz / dist;
          try {
            if (t.typeId === "minecraft:player") {
              applySafeKnockback(t, { x: t.location.x - ux, y: t.location.y, z: t.location.z - uz }, 0.48, Math.max(0.06, uy * 0.35 + 0.10));
            } else {
              t.applyImpulse({ x: ux * 0.42, y: uy * 0.34 + 0.08, z: uz * 0.42 });
            }
          } catch (e) {}
        }
      } catch (e) {}
    }

    if (vortexTicks >= 70) { // 3.5s
      system.clearRun(iv);
      activeSingularities.delete(sid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, corePos, {
        radius: 4.5,
        damage: 18,
        lethalityTier: 3,
        itemId: ITEM_BOMBA_SINGULARIDAD,
        statusEffect: "wither",
        causesFire: false,
        knockback: 2.25,
        knockbackY: 0.78,
        attacker: player,
        sound: "fcx.pc.void_implode",
        soundPitch: 0.92,
        flashCount: 2,
        flashRgb: [0.85, 0.25, 1.0],
        shockRingCount: 2,
        shockRgb: [0.95, 0.28, 0.98],
        sparkCount: 3,
        smokeCount: 3,
      });
    }
  }, 1);
  return true;
}

// 24. Cohete Tormenta Tesla (variant 17) — MAX 1 activo, sube 12b, nube 6s, 5 descargas cada 22 ticks en r=9 con rayo protegido
function launchCoheteTormenta(player) {
  if (activeStorms.size >= MAX_ACTIVE_STORMS) {
    player.onScreenDisplay.setActionBar("§bYa hay una Nube Tormenta Tesla activa en el servidor.");
    return false;
  }
  const place = getPlacementPosInFront(player, 1.4);
  const dim = player.dimension;
  const startPos = { x: place.x, y: place.y + 0.3, z: place.z };
  const ent = spawnPropEntity(dim, startPos, 17, "fcx:mode_projectile", "fcx:state_lit", place.yaw);
  if (!ent) return false;

  const stId = `storm_${nextSeqId++}`;
  const state = { id: stId, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activeStorms.set(stId, state);

  playCombatSound(dim, "fcx.pc.rocket_whoosh", startPos, { volume: 0.95, pitch: 1.25 });

  let riseStep = 0;
  let stormTicks = 0;
  let strikes = 0;
  let phase = "rising";
  const cloudPos = { x: startPos.x, y: startPos.y + 12.0, z: startPos.z };
  let curPos = { ...startPos };

  const iv = system.runInterval(() => {
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activeStorms.delete(stId);
      return;
    }

    if (phase === "rising") {
      riseStep++;
      curPos = { x: startPos.x, y: startPos.y + Math.min(12.0, riseStep * 0.75), z: startPos.z };
      try { ent.teleport(curPos); } catch (e) {}
      spawnCombatParticle(dim, "fcx:pc_tesla_arc", curPos, [0.42, 0.96, 1.0]);
      if (curPos.y >= cloudPos.y - 0.1 || riseStep >= 16) {
        phase = "storm";
        curPos = { ...cloudPos };
        try { ent.triggerEvent("fcx:state_fire"); } catch (e) {}
      }
      return;
    }

    stormTicks++;
    const rem = Math.max(0.0, (120 - stormTicks) / 20).toFixed(1);
    try { ent.nameTag = `§b§l⚡ TORMENTA TESLA §f${rem}s`; } catch (e) {}

    if (stormTicks % 4 === 1) {
      spawnCombatParticle(dim, "fcx:pc_thick_smoke", {
        x: cloudPos.x + (Math.random() - 0.5) * 3.5,
        y: cloudPos.y + 0.4,
        z: cloudPos.z + (Math.random() - 0.5) * 3.5,
      }, [0.16, 0.22, 0.30]);
      spawnCombatParticle(dim, "fcx:pc_tesla_arc", {
        x: cloudPos.x + (Math.random() - 0.5) * 3.2,
        y: cloudPos.y - 0.2,
        z: cloudPos.z + (Math.random() - 0.5) * 3.2,
      }, [0.45, 0.96, 1.0]);
    }

    // Cada 22 ticks (5 descargas: ticks 22, 44, 66, 88, 110)
    if (strikes < 5 && stormTicks % 22 === 0) {
      strikes++;
      let strikePos = { x: cloudPos.x + (Math.random() - 0.5) * 6, y: startPos.y, z: cloudPos.z + (Math.random() - 0.5) * 6 };
      let chosen = null;
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(strikePos.x), z: Math.floor(strikePos.z) });
        if (top) strikePos.y = top.y + 1.0;
      } catch (e) {}

      try {
        const near = dim.getEntities({
          location: { x: cloudPos.x, y: startPos.y + 2, z: cloudPos.z },
          maxDistance: 12,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
        });
        const valid = [];
        for (const c of near) {
          if (!isValidEntity(c)) continue;
          if (Math.hypot(c.location.x - cloudPos.x, c.location.z - cloudPos.z) > 9.0) continue;
          const g = canApplyExoticEffect(dim, c.location, player, c, { excludeActor: true });
          if (g.allowed) valid.push(c);
        }
        if (valid.length > 0) {
          chosen = valid[Math.floor(Math.random() * valid.length)];
          strikePos = { ...chosen.location };
        }
      } catch (e) {}

      // Arco vertical de chispas desde nube hasta objetivo
      for (let k = 1; k <= 5; k++) {
        const u = k / 5;
        spawnCombatParticle(dim, "fcx:pc_tesla_arc", {
          x: cloudPos.x + (strikePos.x - cloudPos.x) * u + (Math.random() - 0.5) * 0.4,
          y: cloudPos.y + (strikePos.y - cloudPos.y) * u,
          z: cloudPos.z + (strikePos.z - cloudPos.z) * u + (Math.random() - 0.5) * 0.4,
        }, [0.42, 0.96, 1.0]);
      }

      spawnProtectedLightningBolt(dim, strikePos, player);
      safeDestructiveExplosion(dim, strikePos, {
        radius: 2.0,
        damage: 10,
        lethalityTier: 3,
        itemId: ITEM_COHETE_TORMENTA,
        causesFire: false,
        knockback: 1.05,
        knockbackY: 0.48,
        attacker: player,
        sound: "fcx.pc.tesla_zap",
        soundVolume: 0.75,
        flashCount: 1,
        flashRgb: [0.45, 0.96, 1.0],
        teslaArcCount: 2,
        smokeCount: 1,
      });
    }

    if (stormTicks >= 120) { // 6.0s
      system.clearRun(iv);
      activeStorms.delete(stId);
      try { ent.remove(); } catch (e) {}
    }
  }, 1);
  return true;
}

// 25. Bomba Sísmica Tectónica (variant 18) — 3 fisuras tectonicas (0, +/-35 deg), 10b de largo, cada 3 ticks avanza 2b, se detiene en bedrock/claim
function launchBombaSismica(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.75);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 18, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  try {
    ent.applyImpulse({ x: dir.x * 0.86, y: Math.max(-0.15, dir.y * 0.80 + 0.20), z: dir.z * 0.86 });
  } catch (e) {}
  playCombatSound(dim, "random.bow", origin, { volume: 0.9, pitch: 0.78 });

  const baseYaw = Math.atan2(dir.z, dir.x);
  let ticks = 0;

  const triggerFissures = (impactPos) => {
    playCombatSound(dim, "fcx.pc.seismic_quake", impactPos, { volume: 1.0, pitch: 0.95, maxDistance: 96 });
    const branchOffsets = [0, (35 * Math.PI) / 180, (-35 * Math.PI) / 180];
    const branches = branchOffsets.map((off) => ({
      dx: Math.cos(baseYaw + off),
      dz: Math.sin(baseYaw + off),
      lastY: impactPos.y,
      alive: true,
    }));

    let step = 0;
    const fIv = system.runInterval(() => {
      step++; // 1..5 -> 2, 4, 6, 8, 10 bloques
      const dist = step * 2.0;
      let anyAlive = false;

      for (const br of branches) {
        if (!br.alive) continue;
        const bx = impactPos.x + br.dx * dist;
        const bz = impactPos.z + br.dz * dist;
        let by = br.lastY;
        try {
          const top = dim.getTopmostBlock({ x: Math.floor(bx), z: Math.floor(bz) });
          if (top && Math.abs(top.y + 1.0 - br.lastY) <= 4.5) {
            by = top.y + 1.0;
          }
        } catch (e) {}
        br.lastY = by;

        const fPos = { x: bx, y: by, z: bz };
        if (isIndestructibleAt(dim, { x: bx, y: by - 1, z: bz }) || isIndestructibleAt(dim, fPos)) {
          br.alive = false;
          continue;
        }
        const guard = canApplyExoticEffect(dim, fPos, player, null, { radius: 1.8, kind: "entity" });
        if (!guard.allowed) {
          br.alive = false;
          showBlockedActionBar(player, "§cZona protegida: fisura sísmica detenida");
          continue;
        }

        const res = safeDestructiveExplosion(dim, fPos, {
          radius: 1.8,
          damage: 9,
          lethalityTier: 2,
          itemId: ITEM_BOMBA_SISMICA,
          causesFire: false,
          knockback: 1.05,
          knockbackY: 0.86,
          attacker: player,
          sound: "fcx.pc.seismic_quake",
          soundVolume: 0.72,
          soundPitch: 1.02 + step * 0.06,
          flashCount: 1,
          flashRgb: [1.0, 0.52, 0.14],
          sparkCount: 2,
          smokeCount: 2,
        });
        if (res.protected) {
          br.alive = false;
        } else {
          anyAlive = true;
        }
      }

      if (!anyAlive || step >= 5) {
        system.clearRun(fIv);
      }
    }, 3);
  };

  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", { x: pos.x, y: pos.y + 0.65, z: pos.z }, [1.0, 0.45, 0.12]);

    if ((ticks >= 6 && ent.isOnGround) || ticks >= 56) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      triggerFissures(pos);
    }
  }, 2);
  return true;
}

// 26. Tornado de Fuego 3D (variant 19) — MAX 1 activo, mecha 1.5s, 8s vortice 8b altura persiguiendo en r=15 sin invadir claims
function launchTornadoFuego(player) {
  if (activeTornadoes.size >= MAX_ACTIVE_TORNADOES) {
    player.onScreenDisplay.setActionBar("§cYa hay un Tornado de Fuego activo en el servidor.");
    return false;
  }
  const place = getPlacementPosInFront(player, 1.8);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 19, "fcx:mode_static", "fcx:state_lit", place.yaw);
  if (!ent) return false;

  const torId = `tor_${nextSeqId++}`;
  const state = { id: torId, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activeTornadoes.set(torId, state);
  playCombatSound(dim, "fcx.pc.barrel_fuse", place, { volume: 0.95, pitch: 1.05 });

  let ticks = 0;
  let bursts = 0;
  const forward = player.getViewDirection();
  let curPos = { x: place.x, y: place.y, z: place.z };
  let moveDir = { x: forward.x, z: forward.z };

  const iv = system.runInterval(() => {
    ticks += 2;
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activeTornadoes.delete(torId);
      return;
    }

    if (ticks < 30) { // Mecha 1.5s
      const rem = ((30 - ticks) / 20).toFixed(1);
      try { ent.nameTag = `§6§l🌪 TORNADO EN ${rem}s`; } catch (e) {}
      spawnCombatParticle(dim, "fcx:pc_fire_rain", { x: curPos.x, y: curPos.y + 0.85, z: curPos.z }, [1.0, 0.42, 0.10]);
      return;
    }

    if (ticks === 30) {
      try { ent.triggerEvent("fcx:state_fire"); } catch (e) {}
      playCombatSound(dim, "fcx.pc.napalm_ignite", curPos, { volume: 1.0, pitch: 0.9, maxDistance: 96 });
    }

    const activeTicks = ticks - 30; // 0..160 (8.0s)
    const remActive = Math.max(0.0, (160 - activeTicks) / 20).toFixed(1);
    try { ent.nameTag = `§c§l🌪 TORNADO ÍGNEO §e${remActive}s`; } catch (e) {}

    // Buscar objetivo valido mas cercano en radio 15
    let best = null;
    let bestDist = 15.5;
    try {
      const candidates = dim.getEntities({
        location: curPos,
        maxDistance: 15,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
      });
      for (const c of candidates) {
        if (!isValidEntity(c)) continue;
        const g = canApplyExoticEffect(dim, c.location, player, c, { excludeActor: true });
        if (!g.allowed) continue;
        const d = Math.hypot(c.location.x - curPos.x, c.location.y - curPos.y, c.location.z - curPos.z);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
    } catch (e) {}

    if (best) {
      moveDir = { x: best.location.x - curPos.x, z: best.location.z - curPos.z };
    }
    const dLen = Math.max(0.05, Math.hypot(moveDir.x, moveDir.z));
    const stepSpeed = best ? 0.34 : 0.22;
    const candNext = {
      x: curPos.x + (moveDir.x / dLen) * stepSpeed,
      y: curPos.y,
      z: curPos.z + (moveDir.z / dLen) * stepSpeed,
    };
    try {
      const top = dim.getTopmostBlock({ x: Math.floor(candNext.x), z: Math.floor(candNext.z) });
      if (top && Math.abs(top.y + 1.0 - curPos.y) <= 3.5) {
        candNext.y = top.y + 1.0;
      }
    } catch (e) {}

    // Bloquear avance hacia Spawn o claims protegidos
    if (canApplyExoticEffect(dim, candNext, player, null, { radius: 2.2, kind: "entity" }).allowed) {
      curPos = candNext;
      try {
        ent.teleport(curPos, { rotation: { x: 0, y: (ticks * 28) % 360 } });
      } catch (e) {}
    } else {
      // Rebota en borde protegido en lugar de invadir
      moveDir = { x: -moveDir.x, z: -moveDir.z };
    }

    // Anillos helicoidales de fuego de 8 bloques de altura
    for (let h = 0; h <= 8; h += 2) {
      const ang = ticks * 0.45 + h * 0.9;
      const r = 0.65 + (h / 8) * 1.85;
      const fxPos = { x: curPos.x + Math.cos(ang) * r, y: curPos.y + h, z: curPos.z + Math.sin(ang) * r };
      spawnCombatParticle(dim, "fcx:pc_fire_rain", fxPos, [1.0, 0.38, 0.08]);
      if (h === 2 || h === 6) {
        spawnCombatParticle(dim, "fcx:pc_blast_flash", fxPos, [1.0, 0.56, 0.14]);
      }
    }

    // Levantar en espiral y quemar enemigos < 3.5 bloques
    try {
      const nearEnemies = dim.getEntities({
        location: { x: curPos.x, y: curPos.y + 2.0, z: curPos.z },
        maxDistance: 4.5,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
      });
      for (const e of nearEnemies) {
        if (!isValidEntity(e)) continue;
        if (Math.hypot(e.location.x - curPos.x, e.location.z - curPos.z) > 3.5) continue;
        const g = canApplyExoticEffect(dim, curPos, player, e, { excludeActor: true });
        if (!g.allowed) continue;
        try {
          const rx = e.location.x - curPos.x;
          const rz = e.location.z - curPos.z;
          const rLen = Math.max(0.2, Math.hypot(rx, rz));
          // Tangencial + levantamiento en espiral
          const tx = -rz / rLen;
          const tz = rx / rLen;
          applySafeKnockback(e, { x: e.location.x - tx, y: e.location.y, z: e.location.z - tz }, 0.52, 0.56);
          e.setOnFire(4, true);
        } catch (err) {}
      }
    } catch (e) {}

    // 6 detonaciones incendiarias repartidas durante 8s
    if (bursts < 6 && activeTicks >= (bursts + 1) * 25) {
      bursts++;
      playCombatSound(dim, "fcx.pc.napalm_ignite", curPos, { volume: 0.78, pitch: 1.05 + Math.random() * 0.2 });
      safeDestructiveExplosion(dim, { x: curPos.x, y: curPos.y + 0.5, z: curPos.z }, {
        radius: 1.8,
        damage: 6,
        lethalityTier: 3,
        itemId: ITEM_TORNADO_FUEGO,
        causesFire: true,
        fireDuration: 4,
        knockback: 1.0,
        knockbackY: 0.62,
        attacker: player,
        sound: "fcx.pc.napalm_ignite",
        soundVolume: 0.8,
        flashCount: 1,
        fireRainCount: 3,
      });
    }

    if (ticks >= 190) { // 1.5s + 8.0s
      system.clearRun(iv);
      activeTornadoes.delete(torId);
      try { ent.remove(); } catch (e) {}
    }
  }, 2);
  return true;
}

// 27. Rayo Orbital Solar (variant 20) — MAX 1 activo, aviso r=64, haz desde +45b por 3.0s, explosion r=5.2 dmg=20 + segunda 6 ticks despues 3b abajo r=3.6 dmg=12
function launchRayoOrbital(player) {
  if (activeOrbitals.size >= MAX_ACTIVE_ORBITALS) {
    player.onScreenDisplay.setActionBar("§bYa hay un Rayo Orbital fijando objetivo en el servidor.");
    return false;
  }
  const place = getPlacementPosInFront(player, 2.0);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 20, "fcx:mode_static", "fcx:state_lit", place.yaw);
  if (!ent) return false;

  const orbId = `orb_${nextSeqId++}`;
  const state = { id: orbId, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activeOrbitals.set(orbId, state);

  try {
    const nearby = dim.getPlayers({ location: place, maxDistance: 64 });
    for (const p of nearby) {
      if (isValidPlayer(p)) p.sendMessage("§b§l☀ ¡RAYO ORBITAL FIJADO! §e¡Salgan de la zona!");
    }
  } catch (e) {}

  playCombatSound(dim, "fcx.pc.orbital_charge", place, { volume: 1.0, pitch: 1.0, maxDistance: 104 });

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activeOrbitals.delete(orbId);
      return;
    }
    const base = ent.location;
    const rem = Math.max(0.0, (60 - ticks) / 20).toFixed(1);
    try { ent.nameTag = `§b§l☀ RAYO ORBITAL §e${rem}s`; } catch (e) {}

    // Haz guia vertical desde +45 bloques hasta el suelo
    if (ticks % 4 === 2) {
      for (let h = 2; h <= 45; h += 9) {
        spawnCombatParticle(dim, "fcx:pc_orbital_beam", { x: base.x, y: base.y + h, z: base.z }, [0.75, 0.96, 1.0]);
      }
      spawnCombatParticle(dim, "fcx:pc_shockwave_ring", { x: base.x, y: base.y + 0.35, z: base.z }, [0.45, 0.95, 1.0]);
    }

    if (ticks >= 60) { // 3.0s
      system.clearRun(iv);
      activeOrbitals.delete(orbId);
      try { ent.remove(); } catch (e) {}

      // Columna solar densa
      for (let h = 0; h <= 40; h += 5) {
        spawnCombatParticle(dim, "fcx:pc_orbital_beam", { x: base.x, y: base.y + h, z: base.z }, [1.0, 0.92, 0.45]);
      }

      safeDestructiveExplosion(dim, base, {
        radius: 5.2,
        damage: 20,
        lethalityTier: 4,
        itemId: ITEM_RAYO_ORBITAL,
        causesFire: true,
        fireDuration: 5,
        knockback: 2.0,
        knockbackY: 0.85,
        attacker: player,
        sound: "fcx.pc.combat_nuke",
        flashCount: 3,
        flashRgb: [0.95, 0.98, 1.0],
        shockRingCount: 2,
        shockRgb: [0.55, 0.95, 1.0],
        orbitalBeamCount: 4,
        sparkCount: 3,
        smokeCount: 3,
      });

      // Segunda explosion perforante 6 ticks despues 3 bloques mas abajo
      system.runTimeout(() => {
        const deepPos = { x: base.x, y: Math.max(-62, base.y - 3.0), z: base.z };
        safeDestructiveExplosion(dim, deepPos, {
          radius: 3.6,
          damage: 12,
          lethalityTier: 4,
          itemId: ITEM_RAYO_ORBITAL,
          causesFire: true,
          fireDuration: 4,
          knockback: 1.4,
          knockbackY: 0.55,
          attacker: isValidPlayer(player) ? player : undefined,
          sound: "fcx.pc.seismic_quake",
          flashCount: 2,
          flashRgb: [1.0, 0.85, 0.35],
          orbitalBeamCount: 2,
          smokeCount: 2,
        });
      }, 6);
    }
  }, 2);
  return true;
}

// 28. Bomba Antigravedad (variant 21) — cupula esmeralda/cian r=6, levitation ~12b (55t amp 4), pulso seco 2.8s despues (r=2.2, dmg=6)
function launchBombaAntigravedad(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.75);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 21, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  try {
    ent.applyImpulse({ x: dir.x * 0.98, y: Math.max(-0.15, dir.y * 0.90 + 0.24), z: dir.z * 0.98 });
  } catch (e) {}
  playCombatSound(dim, "random.bow", origin, { volume: 0.85, pitch: 1.28 });

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_plasma_orb", { x: pos.x, y: pos.y + 0.45, z: pos.z }, [0.22, 0.95, 0.72]);

    let hitEntity = false;
    if (ticks >= 4) {
      try {
        const near = dim.getEntities({
          location: pos,
          maxDistance: 1.2,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        hitEntity = near.some((e) => e.id !== player.id);
      } catch (e) {}
    }

    if ((ticks >= 6 && ent.isOnGround) || hitEntity || ticks >= 60) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}

      playCombatSound(dim, "fcx.pc.plasma_bounce", pos, { volume: 1.0, pitch: 0.85, maxDistance: 80 });
      spawnCombatParticle(dim, "fcx:pc_shockwave_ring", { x: pos.x, y: pos.y + 0.35, z: pos.z }, [0.22, 0.95, 0.72]);
      spawnCombatParticle(dim, "fcx:pc_plasma_orb", { x: pos.x, y: pos.y + 0.8, z: pos.z }, [0.28, 0.98, 0.82]);

      const zoneBlocked = isAreaBlockedRespectingArena(dim.id, pos, 6.0).blocked;
      if (zoneBlocked) {
        showBlockedActionBar(player, "§cZona protegida: explosión neutralizada");
      } else {
        try {
          const targets = dim.getEntities({
            location: pos,
            maxDistance: 6.0,
            excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
          });
          for (const t of targets) {
            const g = canApplyExoticEffect(dim, pos, player, t, { excludeActor: false });
            if (!g.allowed) continue;
            try {
              grantAnticheatMoveGrace(t, 4500);
              t.addEffect("levitation", 55, { amplifier: 4, showParticles: true });
            } catch (e) {}
          }
        } catch (e) {}
      }

      // 2.8s (56 ticks) despues: pulso seco con impulso descendente
      system.runTimeout(() => {
        safeDestructiveExplosion(dim, pos, {
          radius: 2.2,
          damage: 6,
          damageRadius: 6.5,
          causesFire: false,
          knockback: 1.15,
          knockbackY: -0.92,
          attacker: isValidPlayer(player) ? player : undefined,
          skipBlockExplosion: true,
          sound: "fcx.pc.shockwave_boom",
          shockRingCount: 2,
          shockRgb: [0.22, 0.96, 0.72],
          plasmaOrbCount: 2,
          plasmaRgb: [0.22, 0.96, 0.72],
          smokeCount: 0,
        });
      }, 56);
    }
  }, 2);
  return true;
}

// 29. Géiser de Magma Volcánico (variant 22) — tiembla 2.2s, columna volcanica 14b (dmg 12), 6 bombas magma en r=4..11, convierte magma solo fuera de claims
const MAGMA_CONVERTIBLE = new Set([
  "minecraft:stone",
  "minecraft:cobblestone",
  "minecraft:dirt",
  "minecraft:grass_block",
  "minecraft:andesite",
  "minecraft:deepslate",
]);

function placeSafeMagmaPatch(dim, center, actor) {
  if (!canApplyExoticEffect(dim, center, actor, null, { radius: 2.0, kind: "terrain" }).allowed) return;
  let placed = 0;
  const offsets = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [ox, oz] of offsets) {
    if (placed >= 2) break;
    const bx = Math.floor(center.x) + ox;
    const bz = Math.floor(center.z) + oz;
    const baseY = Math.floor(center.y);
    for (let dy = 0; dy >= -2; dy--) {
      const bPos = { x: bx, y: baseY + dy, z: bz };
      if (!canApplyExoticEffect(dim, bPos, actor, null, { radius: 0, kind: "terrain" }).allowed) break;
      try {
        const blk = dim.getBlock(bPos);
        if (blk && MAGMA_CONVERTIBLE.has(blk.typeId)) {
          blk.setType("minecraft:magma");
          placed++;
          break;
        }
      } catch (e) {}
    }
  }
}

function launchGeiserMagma(player) {
  const place = getPlacementPosInFront(player, 1.75);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 22, "fcx:mode_static", "fcx:state_lit", place.yaw);
  if (!ent) return false;

  playCombatSound(dim, "fcx.pc.seismic_quake", place, { volume: 1.0, pitch: 0.92, maxDistance: 92 });

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      return;
    }
    const base = ent.location;

    if (ticks < 44) { // 2.2s temblando
      const rem = ((44 - ticks) / 20).toFixed(1);
      try { ent.nameTag = `§6§l🌋 GÉISER EN ${rem}s`; } catch (e) {}
      spawnCombatParticle(dim, "fcx:pc_fire_rain", { x: base.x, y: base.y + 0.95, z: base.z }, [1.0, 0.42, 0.08]);
      return;
    }

    system.clearRun(iv);
    try { ent.remove(); } catch (e) {}

    // Columna volcanica de 14 bloques
    for (let h = 0; h <= 14; h += 2) {
      spawnCombatParticle(dim, "fcx:pc_fire_rain", { x: base.x, y: base.y + h, z: base.z }, [1.0, 0.36, 0.06]);
      if (h % 4 === 0) {
        spawnCombatParticle(dim, "fcx:pc_blast_flash", { x: base.x, y: base.y + h, z: base.z }, [1.0, 0.56, 0.12]);
      }
    }

    safeDestructiveExplosion(dim, base, {
      radius: 2.6,
      damage: 12,
      damageRadius: 4.0,
      causesFire: true,
      fireDuration: 5,
      knockback: 0.95,
      knockbackY: 1.25,
      attacker: player,
      sound: "fcx.pc.napalm_ignite",
      flashCount: 2,
      fireRainCount: 4,
      smokeCount: 2,
    });

    // Lanzamiento vertical extra a quien este sobre la columna (verificado)
    try {
      const colEntities = dim.getEntities({
        location: { x: base.x, y: base.y + 6.0, z: base.z },
        maxDistance: 7.5,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
      });
      for (const t of colEntities) {
        if (!isValidEntity(t)) continue;
        if (Math.hypot(t.location.x - base.x, t.location.z - base.z) > 2.8) continue;
        const g = canApplyExoticEffect(dim, base, player, t, { excludeActor: false });
        if (!g.allowed) continue;
        applySafeKnockback(t, base, 0.45, 1.35);
      }
    } catch (e) {}

    // 1-2 bloques de magma centrales solo fuera de zonas protegidas
    placeSafeMagmaPatch(dim, base, player);

    // 6 bombas de magma parabolicas en radio 4..11 bloques
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const dist = 4 + Math.random() * 7;
      const targetPos = { x: base.x + Math.cos(ang) * dist, y: base.y, z: base.z + Math.sin(ang) * dist };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(targetPos.x), z: Math.floor(targetPos.z) });
        if (top) targetPos.y = top.y + 1.0;
      } catch (e) {}
      spawnArtilleryShell(dim, { x: base.x, y: base.y + 2.5, z: base.z }, targetPos, player, 2.2, 9, true, true, {
        totalTicks: 22 + i * 2,
        arcPeak: 8.5,
        sound: "fcx.pc.napalm_ignite",
      });
    }
  }, 2);
  return true;
}

// 30. Esfera de Plasma Rebotante (variant 23) — 5 rebotes fisicos con eje invertido y aceleracion 1.08x cada rebote
function launchEsferaPlasma(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.95);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 23, "fcx:mode_projectile", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  playCombatSound(dim, "fcx.pc.plasma_bounce", origin, { volume: 0.95, pitch: 0.9 });

  let pos = { ...origin };
  let vel = { x: dir.x * 0.95, y: dir.y * 0.95, z: dir.z * 0.95 };
  let bounces = 0;
  let ticks = 0;
  let cooldownBounceTick = -10;

  const iv = system.runInterval(() => {
    ticks++;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }

    // Impacto directo contra entidad
    if (ticks >= 4) {
      try {
        const near = dim.getEntities({
          location: pos,
          maxDistance: 1.25,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        if (near.some((e) => e.id !== player.id)) {
          system.clearRun(iv);
          activeProjectiles.delete(pid);
          try { ent.remove(); } catch (err) {}
          safeDestructiveExplosion(dim, pos, {
            radius: 3.8,
            damage: 15,
            causesFire: false,
            knockback: 1.5,
            knockbackY: 0.62,
            attacker: player,
            sound: "fcx.pc.tesla_zap",
            flashCount: 2,
            flashRgb: [0.62, 1.0, 0.35],
            teslaArcCount: 3,
            plasmaOrbCount: 3,
            shockRingCount: 2,
            shockRgb: [0.96, 0.28, 0.92],
          });
          return;
        }
      } catch (e) {}
    }

    // Avance fisico con deteccion por eje (X, Y, Z)
    let hitWall = false;
    const nxPos = { x: pos.x + vel.x, y: pos.y, z: pos.z };
    if (isSolidAt(dim, nxPos)) {
      vel.x = -vel.x;
      hitWall = true;
    } else {
      pos.x = nxPos.x;
    }

    const nyPos = { x: pos.x, y: pos.y + vel.y, z: pos.z };
    if (isSolidAt(dim, nyPos) || pos.y + vel.y < -62) {
      vel.y = -vel.y;
      hitWall = true;
    } else {
      pos.y = nyPos.y;
    }

    const nzPos = { x: pos.x, y: pos.y, z: pos.z + vel.z };
    if (isSolidAt(dim, nzPos)) {
      vel.z = -vel.z;
      hitWall = true;
    } else {
      pos.z = nzPos.z;
    }

    if (hitWall && ticks - cooldownBounceTick >= 2) {
      cooldownBounceTick = ticks;
      bounces++;
      vel.x *= 1.08;
      vel.y *= 1.08;
      vel.z *= 1.08;

      if (bounces < 5) {
        safeDestructiveExplosion(dim, pos, {
          radius: 2.2,
          damage: 8,
          lethalityTier: 2,
          itemId: ITEM_ESFERA_PLASMA,
          causesFire: false,
          knockback: 1.05,
          knockbackY: 0.45,
          attacker: player,
          sound: "fcx.pc.plasma_bounce",
          soundPitch: 0.92 + bounces * 0.14,
          flashCount: 1,
          flashRgb: [0.52, 1.0, 0.32],
          plasmaOrbCount: 2,
          plasmaRgb: [0.95, 0.28, 0.92],
        });
      } else {
        // 5.o rebote sobrecargado
        system.clearRun(iv);
        activeProjectiles.delete(pid);
        try { ent.remove(); } catch (e) {}
        safeDestructiveExplosion(dim, pos, {
          radius: 3.8,
          damage: 15,
          lethalityTier: 3,
          itemId: ITEM_ESFERA_PLASMA,
          causesFire: false,
          knockback: 1.65,
          knockbackY: 0.68,
          attacker: player,
          sound: "fcx.pc.plasma_bounce",
          soundPitch: 1.45,
          flashCount: 2,
          flashRgb: [0.58, 1.0, 0.35],
          teslaArcCount: 3,
          plasmaOrbCount: 3,
          shockRingCount: 2,
          shockRgb: [0.96, 0.28, 0.92],
        });
        return;
      }
    }

    if (ticks >= 140) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 3.8,
        damage: 15,
        lethalityTier: 3,
        itemId: ITEM_ESFERA_PLASMA,
        causesFire: false,
        knockback: 1.5,
        knockbackY: 0.62,
        attacker: player,
        sound: "fcx.pc.tesla_zap",
        flashCount: 2,
        teslaArcCount: 3,
        plasmaOrbCount: 3,
        shockRingCount: 2,
        shockRgb: [0.96, 0.28, 0.92],
      });
      return;
    }

    try { ent.teleport(pos); } catch (e) {}
    spawnCombatParticle(dim, "fcx:pc_plasma_orb", pos, [0.52, 1.0, 0.32]);
  }, 1);
  return true;
}

// 31. Enjambre de Cohetes (variant 24) — sube 12b, frena 0.4s, swarm_whine, se divide en 8 micro-misiles a entidades en r=18 o espiral
function launchSwarmMicroMissile(dim, startPos, targetEntity, fallbackPos, attacker, delayTicks = 0) {
  const start = () => {
    let cur = { ...startPos };
    const totalTicks = 24;
    let step = 0;
    const curveSide = (Math.random() - 0.5) * 3.0;
    const iv = system.runInterval(() => {
      step++;
      const dest = (targetEntity && isValidEntity(targetEntity)) ? targetEntity.location : fallbackPos;
      const u = step / totalTicks;
      const next = {
        x: startPos.x + (dest.x - startPos.x) * u + Math.sin(u * Math.PI) * curveSide,
        y: startPos.y + (dest.y - startPos.y) * u + Math.sin(u * Math.PI) * 2.2,
        z: startPos.z + (dest.z - startPos.z) * u - Math.sin(u * Math.PI) * curveSide,
      };
      cur = next;
      spawnCombatParticle(dim, "fcx:pc_plasma_orb", cur, [1.0, 0.86, 0.16]);
      if (step % 2 === 0) {
        spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", cur, [1.0, 0.42, 0.12]);
      }

      if (step >= 5 && (isSolidAt(dim, cur) || step >= totalTicks)) {
        system.clearRun(iv);
        safeDestructiveExplosion(dim, cur, {
          radius: 2.0,
          damage: 9,
          causesFire: false,
          knockback: 1.05,
          knockbackY: 0.45,
          attacker,
          sound: "fcx.pc.shrapnel_blast",
          soundPitch: 1.15 + Math.random() * 0.25,
          flashCount: 1,
          flashRgb: [1.0, 0.84, 0.18],
          plasmaOrbCount: 1,
          plasmaRgb: [1.0, 0.84, 0.18],
          sparkCount: 2,
        });
      }
    }, 1);
  };
  if (delayTicks > 0) system.runTimeout(start, delayTicks);
  else start();
}

function launchEnjambreCohetes(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const place = getPlacementPosInFront(player, 1.35);
  const dim = player.dimension;
  const startPos = { x: place.x, y: place.y + 0.3, z: place.z };
  const ent = spawnPropEntity(dim, startPos, 24, "fcx:mode_projectile", "fcx:state_lit", place.yaw);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  playCombatSound(dim, "fcx.pc.rocket_whoosh", startPos, { volume: 0.95, pitch: 1.18 });

  let step = 0;
  let phase = "rising";
  let hoverTicks = 0;
  let apexPos = { x: startPos.x, y: startPos.y + 12.0, z: startPos.z };

  const iv = system.runInterval(() => {
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }

    if (phase === "rising") {
      step++;
      const cur = { x: startPos.x, y: startPos.y + Math.min(12.0, step * 0.85), z: startPos.z };
      try { ent.teleport(cur); } catch (e) {}
      spawnCombatParticle(dim, "fcx:pc_thick_smoke", cur, [0.35, 0.35, 0.38]);
      spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", cur, [1.0, 0.86, 0.18]);
      if (cur.y >= apexPos.y - 0.1 || step >= 15) {
        apexPos = { ...cur };
        phase = "hover";
        playCombatSound(dim, "fcx.pc.swarm_whine", apexPos, { volume: 1.0, pitch: 1.0, maxDistance: 90 });
      }
      return;
    }

    hoverTicks++;
    if (hoverTicks < 8) { // Frena 0.4s
      spawnCombatParticle(dim, "fcx:pc_plasma_orb", apexPos, [1.0, 0.86, 0.18]);
      return;
    }

    system.clearRun(iv);
    activeProjectiles.delete(pid);
    try { ent.remove(); } catch (e) {}

    // Elegir hasta 8 entidades distintas validas en radio 18
    const targets = [];
    try {
      const candidates = dim.getEntities({
        location: { x: apexPos.x, y: startPos.y + 1.0, z: apexPos.z },
        maxDistance: 18,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
      });
      for (const c of candidates) {
        if (!isValidEntity(c) || c.id === player.id) continue;
        const g = canApplyExoticEffect(dim, c.location, player, c, { excludeActor: true });
        if (g.allowed) {
          targets.push(c);
          if (targets.length >= 8) break;
        }
      }
    } catch (e) {}

    for (let i = 0; i < 8; i++) {
      const tgt = i < targets.length ? targets[i] : null;
      const ang = (i / 8) * Math.PI * 2;
      const dist = 4.0 + (i % 4) * 3.0;
      const fb = { x: startPos.x + Math.cos(ang) * dist, y: startPos.y, z: startPos.z + Math.sin(ang) * dist };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(fb.x), z: Math.floor(fb.z) });
        if (top) fb.y = top.y + 1.0;
      } catch (e) {}
      launchSwarmMicroMissile(dim, apexPos, tgt, fb, player, i * 2);
    }
  }, 1);
  return true;
}

// 32. Batería Supernova · 300 Tiros Exóticos (variant 25) — comparte MAX_ACTIVE_CHAOS_CAKES = 1, anuncio r=112, mecha 4.5s, 60s en 5 actos exactos = 300 tiros
function launchBateriaSupernova(player) {
  if (activeChaosCakes.size >= MAX_ACTIVE_CHAOS_CAKES) {
    player.onScreenDisplay.setActionBar("§dYa hay una Súper Batería activa en el servidor.");
    return false;
  }
  const place = getPlacementPosInFront(player, 2.4);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 25, "fcx:mode_static", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  activeChaosCakes.set(ent.id, { entityId: ent.id, startedAt: Date.now(), expiresAt: Date.now() + 95000 });

  // Anuncio en radio 112 bloques
  try {
    const nearby = dim.getPlayers({ location: place, maxDistance: 112 });
    for (const p of nearby) {
      if (isValidPlayer(p)) p.sendMessage("§d§l✦ ¡BATERÍA SUPERNOVA (300 TIROS EXÓTICOS) ACTIVADA! §5¡EVACUEN EL ÁREA!");
    }
  } catch (e) {}

  playCombatSound(dim, "fcx.pc.barrel_fuse", place, { volume: 1.0, pitch: 0.7, maxDistance: 104 });

  let ticks = 0;
  let shotsFired = 0; // 297 tiros + 3 mega-explosiones = 300 tiros exactos
  let vortexSpawned = false;
  let megaCount = 0;

  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeChaosCakes.delete(ent.id);
      return;
    }
    const base = ent.location;

    // Mecha 4.5s (90 ticks)
    if (ticks < 90) {
      const rem = ((90 - ticks) / 20).toFixed(1);
      try { ent.nameTag = `§d§l✦ SUPERNOVA §f[0/300] • Mecha ${rem}s`; } catch (e) {}
      spawnCombatParticle(dim, "fcx:pc_plasma_orb", { x: base.x - 0.9, y: base.y + 1.35, z: base.z }, [0.35, 0.95, 1.0]);
      spawnCombatParticle(dim, "fcx:pc_plasma_orb", { x: base.x + 0.9, y: base.y + 1.35, z: base.z }, [0.98, 0.28, 0.92]);
      return;
    }

    if (ticks === 90) {
      try { ent.triggerEvent("fcx:state_fire"); } catch (e) {}
      playCombatSound(dim, "fcx.pc.orbital_charge", base, { volume: 1.0, pitch: 1.05, maxDistance: 104 });
    }

    const fireTicks = ticks - 90; // 0..1200 (60s)

    // 297 tiros secuenciales cada 4 ticks (fireTicks 0..1184) + 3 Mega-Explosiones Orbitales = 300 exactos
    if (shotsFired < 297 && fireTicks % 4 === 0) {
      shotsFired++;
      const actRoman =
        shotsFired <= 65 ? "Acto I" :
        shotsFired <= 125 ? "Acto II" :
        shotsFired <= 180 ? "Acto III" :
        shotsFired <= 240 ? "Acto IV" : "Acto V";
      try { ent.nameTag = `§d§l✦ SUPERNOVA §f[${shotsFired}/300] • ${actRoman}`; } catch (e) {}

      const ang = Math.random() * Math.PI * 2;
      const dist = shotsFired <= 125 ? (8 + Math.random() * 12) : (7 + Math.random() * 17);
      const targetPos = { x: base.x + Math.cos(ang) * dist, y: base.y, z: base.z + Math.sin(ang) * dist };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(targetPos.x), z: Math.floor(targetPos.z) });
        if (top) targetPos.y = top.y + 1.0;
      } catch (e) {}

      if (shotsFired <= 65) {
        // Acto I (65 tiros): rafagas de plasma neon y micro-enjambres en abanico
        const rgb = shotsFired % 2 === 0 ? [0.52, 1.0, 0.32] : [0.96, 0.28, 0.92];
        if (shotsFired % 4 === 1) {
          playCombatSound(dim, "fcx.pc.swarm_whine", base, { volume: 0.78, pitch: 1.05 + Math.random() * 0.2, maxDistance: 96 });
        }
        spawnCombatParticle(dim, "fcx:pc_plasma_orb", { x: base.x, y: base.y + 1.4, z: base.z }, rgb);
        spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.35, z: base.z }, targetPos, player, 1.8, 7, false, false, {
          totalTicks: 20,
          sound: "fcx.pc.plasma_bounce",
          sparkRgb: rgb,
        });
      } else if (shotsFired <= 125) {
        // Acto II (60 tiros): tormenta electrica en anillo (arcos + rayos seguros en r=8..20)
        spawnCombatParticle(dim, "fcx:pc_tesla_arc", { x: base.x, y: base.y + 1.5, z: base.z }, [0.42, 0.96, 1.0]);
        if ((shotsFired - 65) % 10 === 1) {
          spawnProtectedLightningBolt(dim, targetPos, player);
        }
        spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.4, z: base.z }, targetPos, player, 2.0, 8, false, false, {
          totalTicks: 18,
          sound: "fcx.pc.tesla_zap",
          sparkRgb: [0.42, 0.96, 1.0],
        });
      } else if (shotsFired <= 180) {
        // Acto III (55 tiros): pulsos antigravedad + detonaciones aereas multicolor
        const colors = [[0.24, 0.96, 0.72], [0.96, 0.28, 0.92], [0.38, 0.92, 1.0], [1.0, 0.84, 0.22]];
        const cRgb = colors[shotsFired % colors.length];
        if ((shotsFired - 125) % 11 === 1) {
          playCombatSound(dim, "fcx.pc.shockwave_boom", base, { volume: 0.85, pitch: 1.15, maxDistance: 96 });
          try {
            const near = dim.getEntities({
              location: base,
              maxDistance: 12,
              excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
            });
            for (const t of near) {
              const g = canApplyExoticEffect(dim, base, player, t, { excludeActor: true });
              if (g.allowed) t.addEffect("levitation", 30, { amplifier: 3, showParticles: true });
            }
          } catch (e) {}
        }
        spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.4, z: base.z }, { ...targetPos, y: targetPos.y + 3.5 }, player, 2.1, 8, false, false, {
          totalTicks: 20,
          shockRingCount: 1,
          shockRgb: cRgb,
          sparkRgb: cRgb,
          sound: "fcx.pc.shockwave_boom",
        });
      } else if (shotsFired <= 240) {
        // Acto IV (60 tiros): geiseres de magma y olas sismicas alrededor
        if ((shotsFired - 180) % 8 === 1) {
          playCombatSound(dim, "fcx.pc.seismic_quake", base, { volume: 0.85, pitch: 1.0, maxDistance: 96 });
        }
        spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.4, z: base.z }, targetPos, player, 2.3, 10, true, true, {
          totalTicks: 22,
          knockback: 1.45,
          knockbackY: 0.82,
          sound: "fcx.pc.napalm_ignite",
        });
      } else {
        // Acto V (57 tiros previos + 3 mega-explosiones): lluvia intensa mientras carga singularidad aerea
        spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.4, z: base.z }, targetPos, player, 2.2, 9, true, true, {
          totalTicks: 20,
          sound: "fcx.pc.plasma_bounce",
          sparkRgb: [0.92, 0.35, 1.0],
        });
      }
    }

    // Singularidad aerea de 2.5s al cierre del Acto V (fireTicks ~1130..1180)
    if (shotsFired >= 285 && !vortexSpawned) {
      vortexSpawned = true;
      const vCenter = { x: base.x, y: base.y + 5.0, z: base.z };
      playCombatSound(dim, "fcx.pc.void_implode", vCenter, { volume: 1.0, pitch: 0.95, maxDistance: 104 });
      let vt = 0;
      const vIv = system.runInterval(() => {
        vt += 2;
        if (!isValidEntity(ent) || !activeChaosCakes.has(ent.id)) {
          system.clearRun(vIv);
          return;
        }
        if (vt % 4 === 2) {
          spawnCombatParticle(dim, "fcx:pc_void_vortex", vCenter, [0.88, 0.24, 1.0]);
          spawnCombatParticle(dim, "fcx:pc_orbital_beam", vCenter, [0.75, 0.96, 1.0]);
        }
        try {
          const targets = dim.getEntities({
            location: vCenter,
            maxDistance: 12,
            excludeTypes: ["minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
          });
          for (const t of targets) {
            const g = canApplyExoticEffect(dim, vCenter, player, t, { allowItems: true, excludeActor: true });
            if (!g.allowed) continue;
            const dx = vCenter.x - t.location.x;
            const dy = vCenter.y - t.location.y;
            const dz = vCenter.z - t.location.z;
            const d = Math.max(0.4, Math.hypot(dx, dy, dz));
            if (t.typeId === "minecraft:player") {
              applySafeKnockback(t, { x: t.location.x - dx / d, y: t.location.y, z: t.location.z - dz / d }, 0.35, 0.14);
            } else {
              try { t.applyImpulse({ x: (dx / d) * 0.32, y: (dy / d) * 0.25 + 0.06, z: (dz / d) * 0.32 }); } catch (e) {}
            }
          }
        } catch (e) {}
        if (vt >= 50) system.clearRun(vIv);
      }, 2);
    }

    // Gran Final: Supernova Orbital — 3 mega-explosiones escalonadas (tiros 298, 299, 300)
    if (shotsFired >= 297 && megaCount < 3 && fireTicks >= 1190 + megaCount * 8) {
      megaCount++;
      const totalNum = 297 + megaCount;
      try { ent.nameTag = `§d§l✦ SUPERNOVA ORBITAL §f[${totalNum}/300] • Acto V`; } catch (e) {}

      const fAng = (megaCount / 3) * Math.PI * 2;
      const fPos = { x: base.x + Math.cos(fAng) * 9.0, y: base.y + 1.0, z: base.z + Math.sin(fAng) * 9.0 };
      if (megaCount === 1) {
        playCombatSound(dim, "fcx.pc.orbital_charge", base, { volume: 1.0, pitch: 0.9, maxDistance: 112 });
      }
      for (let h = 0; h <= 36; h += 6) {
        spawnCombatParticle(dim, "fcx:pc_orbital_beam", { x: fPos.x, y: fPos.y + h, z: fPos.z }, [0.95, 0.72, 1.0]);
      }
      safeDestructiveExplosion(dim, fPos, {
        radius: 5.5,
        damage: 20,
        lethalityTier: 4,
        itemId: ITEM_BATERIA_SUPERNOVA,
        causesFire: true,
        fireDuration: 5,
        knockback: 2.2,
        knockbackY: 0.9,
        attacker: player,
        sound: megaCount === 3 ? "fcx.pc.void_implode" : "fcx.pc.combat_nuke",
        flashCount: 3,
        flashRgb: [0.92, 0.55, 1.0],
        orbitalBeamCount: 3,
        shockRingCount: 2,
        shockRgb: [0.65, 0.96, 1.0],
        smokeCount: 3,
      });
    }

    if (megaCount >= 3 && fireTicks >= 1220) {
      system.clearRun(iv);
      activeChaosCakes.delete(ent.id);
      try { ent.remove(); } catch (e) {}
    }
  }, 2);
  return true;
}

// =========================================================================
// FASE 4A: FURIA CINÉTICA Y ESPECTÁCULO MORTAL — 9 PIROTECNIAS ANIMADAS (v1.3.0)
// =========================================================================

const ORGANIC_CORRODE_EXACT = new Set([
  "minecraft:vine", "minecraft:glow_lichen", "minecraft:short_grass", "minecraft:tallgrass",
  "minecraft:fern", "minecraft:large_fern", "minecraft:web", "minecraft:cobweb",
  "minecraft:moss_block", "minecraft:moss_carpet", "minecraft:hay_block",
  "minecraft:azalea_leaves", "minecraft:flowering_azalea_leaves",
]);

function isOrganicOrCorrodible(typeId) {
  const id = String(typeId || "").toLowerCase();
  return isSoftBreakableBlock(id) || ORGANIC_CORRODE_EXACT.has(id);
}

function findNearestValidTarget(dim, center, actor, maxDist, excludeActor = true) {
  let best = null;
  let bestDist = Infinity;
  try {
    const candidates = dim.getEntities({
      location: center,
      maxDistance: maxDist,
      excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
    });
    for (const c of candidates) {
      if (!canApplyExoticEffect(dim, center, actor, c, { excludeActor }).allowed) continue;
      const d = Math.hypot(c.location.x - center.x, c.location.y - center.y, c.location.z - center.z);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
  } catch (e) {}
  return best;
}

// 33. Rueda Catalina Pirotécnica 3D (variant 26) — MAX 2 activas, 6s girando/chispas + suelta y rueda 1.5s hasta detonar r=3.4 dmg=14
function launchRuedaCatalina(player) {
  if (activeWheels.size >= MAX_ACTIVE_WHEELS) {
    player.onScreenDisplay.setActionBar("§eYa hay 2 Ruedas Catalina activas.");
    return false;
  }
  const place = getPlacementPosInFront(player, 1.5);
  const dim = player.dimension;
  const startPos = { x: place.x, y: place.y, z: place.z };
  const ent = spawnPropEntity(dim, startPos, 26, "fcx:mode_static", "fcx:state_lit", place.yaw);
  if (!ent) return false;

  const wid = `wheel_${nextSeqId++}`;
  const state = { id: wid, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activeWheels.set(wid, state);

  playCombatSound(dim, "fcx.pc.wheel_whirl", startPos, { volume: 1.0, pitch: 1.0, maxDistance: 84 });

  let ticks = 0;
  let phase = "spin";
  let rollTicks = 0;
  let rollDir = {
    x: Math.cos((place.yaw + 90) * Math.PI / 180),
    z: Math.sin((place.yaw + 90) * Math.PI / 180),
  };

  const iv = system.runInterval(() => {
    ticks += 2;
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activeWheels.delete(wid);
      return;
    }

    const pos = ent.location;

    if (phase === "spin") {
      if (ticks === 60) {
        try { ent.triggerEvent("fcx:state_fire"); } catch (e) {}
      }
      if (ticks % 32 === 0 && ticks < 116) {
        playCombatSound(dim, "fcx.pc.wheel_whirl", pos, { volume: 0.95, pitch: 1.0 + ticks / 240, maxDistance: 84 });
      }
      // Chispas espirales en 360 grados desde el eje
      const spinAng = ticks * 0.65;
      for (let k = 0; k < 2; k++) {
        const a = spinAng + k * Math.PI;
        const sp = { x: pos.x + Math.cos(a) * 0.85, y: pos.y + 0.72 + Math.sin(a) * 0.45, z: pos.z + Math.sin(a) * 0.85 };
        const rgb = k === 0 ? [1.0, 0.28, 0.16] : [1.0, 0.86, 0.22];
        spawnCombatParticle(dim, "fcx:pc_helix_spark", sp, rgb);
      }

      // Cada 12 ticks dispara chispa explosiva tangencial a 4..8 bloques
      if (ticks % 12 === 0 && ticks < 120) {
        const tangAng = spinAng + (Math.random() - 0.5) * 0.6;
        const dist = 4 + Math.random() * 4;
        const targetPos = { x: pos.x + Math.cos(tangAng) * dist, y: pos.y + 0.2, z: pos.z + Math.sin(tangAng) * dist };
        spawnArtilleryShell(dim, { x: pos.x, y: pos.y + 0.85, z: pos.z }, targetPos, player, 1.5, 6, true, false, {
          totalTicks: 14,
          arcPeak: 2.8,
          sound: "fcx.pc.shrapnel_blast",
          sparkRgb: [1.0, 0.82, 0.22],
        });
      }

      if (ticks >= 120) { // 6.0s -> se desprende del eje
        phase = "roll";
        const target = findNearestValidTarget(dim, pos, player, 16, true);
        if (target) {
          const dx = target.location.x - pos.x;
          const dz = target.location.z - pos.z;
          const d = Math.max(0.1, Math.hypot(dx, dz));
          rollDir = { x: dx / d, z: dz / d };
        }
        try {
          ent.triggerEvent("fcx:mode_thrown");
          ent.setRotation({ x: 0, y: Math.atan2(rollDir.z, rollDir.x) * 180 / Math.PI - 90 });
        } catch (e) {}
        playCombatSound(dim, "fcx.pc.wheel_whirl", pos, { volume: 1.0, pitch: 1.35, maxDistance: 84 });
      }
      return;
    }

    // Fase rodante 1.5s (30 ticks)
    rollTicks += 2;
    try {
      const vel = ent.getVelocity();
      ent.applyImpulse({
        x: rollDir.x * 0.42 - vel.x * 0.25,
        y: ent.isOnGround ? 0.14 : -0.05,
        z: rollDir.z * 0.42 - vel.z * 0.25,
      });
    } catch (e) {}
    spawnCombatParticle(dim, "fcx:pc_helix_spark", { x: pos.x, y: pos.y + 0.5, z: pos.z }, [1.0, 0.45, 0.12]);
    if (rollTicks % 6 === 0 && canApplyExoticEffect(dim, pos, player, null, { radius: 0, kind: "terrain" }).allowed) {
      try {
        const blk = dim.getBlock({ x: Math.floor(pos.x), y: Math.floor(pos.y), z: Math.floor(pos.z) });
        const below = dim.getBlock({ x: Math.floor(pos.x), y: Math.floor(pos.y) - 1, z: Math.floor(pos.z) });
        if (blk && blk.isAir && below && !below.isAir && !below.isLiquid) blk.setType("minecraft:fire");
      } catch (e) {}
    }

    if (rollTicks >= 30) {
      system.clearRun(iv);
      activeWheels.delete(wid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, pos, {
        radius: 3.4,
        damage: 14,
        causesFire: true,
        fireDuration: 4,
        knockback: 1.45,
        knockbackY: 0.58,
        attacker: player,
        sound: "fcx.pc.combat_nuke",
        flashCount: 2,
        sparkCount: 3,
        smokeCount: 2,
      });
    }
  }, 2);
  return true;
}

// 34. Dragón de Fuego Chino 3D (variant 27) — MAX 1 activo, 8s ondas sinusoidales, escupe fuego cada 18 ticks, picada explosiva r=4.2 dmg=18
function launchDragonFuego(player) {
  if (activeDragons.size >= MAX_ACTIVE_DRAGONS) {
    player.onScreenDisplay.setActionBar("§cYa hay un Dragón de Fuego Chino volando en el servidor.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 1.1);
  const dim = player.dimension;
  const hLen = Math.max(0.01, Math.hypot(dir.x, dir.z));
  const fwd = { x: dir.x / hLen, z: dir.z / hLen };
  const right = { x: -fwd.z, z: fwd.x };
  const initYaw = Math.atan2(-fwd.x, fwd.z) * 180 / Math.PI + 180;

  const ent = spawnPropEntity(dim, origin, 27, "fcx:mode_projectile", "fcx:state_fire", initYaw);
  if (!ent) return false;

  const did = `dragon_${nextSeqId++}`;
  const state = { id: did, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activeDragons.set(did, state);

  playCombatSound(dim, "fcx.pc.dragon_roar", origin, { volume: 1.0, pitch: 1.0, maxDistance: 96 });

  let ticks = 0;
  let pos = { ...origin };
  const climbTargetY = origin.y + 6.0;
  let diveTarget = null;

  const iv = system.runInterval(() => {
    ticks += 2;
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activeDragons.delete(did);
      return;
    }

    const prevPos = { ...pos };
    if (ticks < 120) {
      // Vuelo sinusoidal fluido ascendiendo 6 bloques en los primeros 12 ticks
      const progressY = ticks <= 14 ? (origin.y + (climbTargetY - origin.y) * (ticks / 14)) : (climbTargetY + Math.sin(ticks * 0.16) * 1.4);
      const sway = Math.sin(ticks * 0.14) * 0.42;
      pos = {
        x: pos.x + fwd.x * 0.36 + right.x * sway,
        y: progressY,
        z: pos.z + fwd.z * 0.36 + right.z * sway,
      };
      // Cada 18 ticks escupe bola de fuego hacia el suelo
      if (ticks >= 18 && ticks % 18 === 0) {
        let dropPos = { x: pos.x, y: pos.y - 6.0, z: pos.z };
        try {
          const top = dim.getTopmostBlock({ x: Math.floor(pos.x), z: Math.floor(pos.z) });
          if (top && top.y < pos.y) dropPos.y = top.y + 1.0;
        } catch (e) {}
        spawnArtilleryShell(dim, { x: pos.x, y: pos.y - 0.3, z: pos.z }, dropPos, player, 1.8, 8, true, true, {
          totalTicks: 14,
          arcPeak: 0.4,
          sound: "fcx.pc.napalm_ignite",
          sparkRgb: [1.0, 0.72, 0.15],
        });
      }
      if (ticks === 60 || ticks === 100) {
        playCombatSound(dim, "fcx.pc.dragon_roar", pos, { volume: 0.9, pitch: 1.1, maxDistance: 96 });
      }
    } else {
      // Ultimos 2.0s (ticks 120..160): fija enemigo en r=20 o terreno y se lanza en picada explosiva
      if (!diveTarget) {
        const tgt = findNearestValidTarget(dim, pos, player, 20, true);
        if (tgt) {
          diveTarget = { entity: tgt, fallback: { ...tgt.location } };
        } else {
          let gx = pos.x + fwd.x * 6.0;
          let gz = pos.z + fwd.z * 6.0;
          let gy = Math.max(-60, pos.y - 7.0);
          try {
            const top = dim.getTopmostBlock({ x: Math.floor(gx), z: Math.floor(gz) });
            if (top) gy = top.y + 1.0;
          } catch (e) {}
          diveTarget = { entity: null, fallback: { x: gx, y: gy, z: gz } };
        }
        playCombatSound(dim, "fcx.pc.dragon_roar", pos, { volume: 1.0, pitch: 1.28, maxDistance: 96 });
      }
      const dest = (diveTarget.entity && isValidEntity(diveTarget.entity)) ? diveTarget.entity.location : diveTarget.fallback;
      const dx = dest.x - pos.x;
      const dy = dest.y - pos.y;
      const dz = dest.z - pos.z;
      const dist = Math.max(0.01, Math.hypot(dx, dy, dz));
      const stepLen = Math.min(dist, 0.95);
      pos = {
        x: pos.x + (dx / dist) * stepLen,
        y: pos.y + (dy / dist) * stepLen,
        z: pos.z + (dz / dist) * stepLen,
      };
      if (dist <= 1.35 || isSolidAt(dim, pos) || ticks >= 160) {
        system.clearRun(iv);
        activeDragons.delete(did);
        try { ent.remove(); } catch (e) {}
        safeDestructiveExplosion(dim, pos, {
          radius: 4.2,
          damage: 18,
          lethalityTier: 3,
          itemId: ITEM_DRAGON_FUEGO,
          statusEffect: "wither",
          causesFire: true,
          fireDuration: 5,
          knockback: 1.85,
          knockbackY: 0.78,
          attacker: player,
          sound: "fcx.pc.combat_nuke",
          flashCount: 2,
          fireRainCount: 4,
          sparkCount: 3,
          smokeCount: 2,
        });
        return;
      }
    }

    const vx = pos.x - prevPos.x;
    const vz = pos.z - prevPos.z;
    const yawDeg = Math.atan2(-vx, vz) * 180 / Math.PI + 180;
    try {
      ent.teleport(pos);
      ent.setRotation({ x: 0, y: yawDeg });
    } catch (e) {}
    spawnCombatParticle(dim, "fcx:pc_meteor_trail", pos, [1.0, 0.45, 0.08]);
    spawnCombatParticle(dim, "fcx:pc_helix_spark", pos, [1.0, 0.88, 0.22]);
  }, 2);
  return true;
}

// 35. Prisma Láser Mortal 3D (variant 28) — MAX 1 activo, levita 1.8b, 5s girando 4 haces de 10b (dmg 5 + fuego + corta blandos fuera de claims) + destello final
function launchPrismaLaser(player) {
  if (activePrisms.size >= MAX_ACTIVE_PRISMS) {
    player.onScreenDisplay.setActionBar("§bYa hay un Prisma Láser activo en el servidor.");
    return false;
  }
  const place = getPlacementPosInFront(player, 1.5);
  const dim = player.dimension;
  const startPos = { x: place.x, y: place.y + 0.2, z: place.z };
  const ent = spawnPropEntity(dim, startPos, 28, "fcx:mode_projectile", "fcx:state_lit", place.yaw);
  if (!ent) return false;

  const prid = `prism_${nextSeqId++}`;
  const state = { id: prid, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activePrisms.set(prid, state);

  const corePos = { x: startPos.x, y: startPos.y + 1.8, z: startPos.z };
  try { ent.teleport(corePos); } catch (e) {}
  playCombatSound(dim, "fcx.pc.laser_hum", corePos, { volume: 1.0, pitch: 1.0, maxDistance: 84 });

  const beamColors = [
    [0.24, 0.96, 1.0], // cian
    [0.98, 0.26, 0.92], // magenta
    [1.0, 0.86, 0.18], // oro
    [0.36, 1.0, 0.34], // verde
  ];

  let ticks = 0;
  let angle = 0;
  let warnedProtected = false;
  const hitCooldown = new Map();

  const iv = system.runInterval(() => {
    ticks += 2;
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activePrisms.delete(prid);
      return;
    }

    if (ticks === 50) {
      playCombatSound(dim, "fcx.pc.laser_hum", corePos, { volume: 0.95, pitch: 1.08, maxDistance: 84 });
    }
    angle += 0.14;
    try {
      ent.teleport(corePos);
      ent.setRotation({ x: 0, y: (angle * 180 / Math.PI) % 360 });
    } catch (e) {}

    // Trazar los 4 rayos en cruz de 10 bloques y comprobar impactos cada 4 ticks
    const doLogic = ticks % 4 === 0;
    const hitTargets = doLogic ? dim.getEntities({
      location: corePos,
      maxDistance: 10.6,
      excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
    }) : [];

    for (let bi = 0; bi < 4; bi++) {
      const a = angle + bi * (Math.PI * 0.5);
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const rgb = beamColors[bi];
      // Puntos visuales del haz cada 1.25 bloques hasta 10b (alternando pasos para respetar budget)
      for (let d = 1.5; d <= 10.0; d += 1.7) {
        spawnCombatParticle(dim, "fcx:pc_laser_beam", {
          x: corePos.x + dx * d,
          y: corePos.y + 0.45,
          z: corePos.z + dz * d,
        }, rgb);
      }

      if (!doLogic) continue;
      // Comprobar bloques blandos a lo largo del haz
      for (let d = 1.5; d <= 10.0; d += 1.25) {
        const bx = Math.floor(corePos.x + dx * d);
        const by = Math.floor(corePos.y + 0.45);
        const bz = Math.floor(corePos.z + dz * d);
        const bPos = { x: bx, y: by, z: bz };
        try {
          const blk = dim.getBlock(bPos);
          if (blk && isSoftBreakableBlock(blk.typeId)) {
            if (canApplyExoticEffect(dim, bPos, player, null, { radius: 0, kind: "terrain" }).allowed) {
              blk.setType("minecraft:air");
              spawnCombatParticle(dim, "fcx:pc_helix_spark", { x: bx + 0.5, y: by + 0.5, z: bz + 0.5 }, rgb);
            } else if (!warnedProtected && isAreaBlockedByZoneOrSpawn(dim.id, bPos, 0).blocked) {
              warnedProtected = true;
              showBlockedActionBar(player, "§cZona protegida: explosión neutralizada");
            }
          }
        } catch (e) {}
      }

      // Comprobar entidades en este rayo
      for (const t of hitTargets) {
        if (!isValidEntity(t)) continue;
        const lastHit = hitCooldown.get(t.id) ?? -20;
        if (ticks - lastHit < 8) continue;
        const rx = t.location.x - corePos.x;
        const rz = t.location.z - corePos.z;
        const proj = rx * dx + rz * dz;
        if (proj < 0.8 || proj > 10.2) continue;
        const perp = Math.abs(rx * (-dz) + rz * dx);
        const dy = Math.abs(t.location.y - corePos.y);
        if (perp > 1.05 || dy > 1.8) continue;

        const g = canApplyExoticEffect(dim, corePos, player, t, { excludeActor: true });
        if (!g.allowed) {
          if (!warnedProtected && (g.reason === "spawn" || g.reason === "safezone" || g.reason === "claim")) {
            warnedProtected = true;
            showBlockedActionBar(player, "§cZona protegida: explosión neutralizada");
          }
          continue;
        }
        hitCooldown.set(t.id, ticks);
        try {
          applyLethalDirectHit(t, 5, EntityDamageCause.fire, {
            attacker: player,
            lethalityTier: 3,
            itemId: ITEM_PRISMA_LASER,
            inActiveArena: Boolean(g.inActiveArena),
          });
          t.setOnFire(2, true);
          spawnCombatParticle(dim, "fcx:pc_helix_spark", { x: t.location.x, y: t.location.y + 0.7, z: t.location.z }, rgb);
        } catch (e) {}
      }
    }

    if (ticks >= 100) { // 5.0s -> destello prismatico final
      system.clearRun(iv);
      activePrisms.delete(prid);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, corePos, {
        radius: 3.2,
        damage: 12,
        lethalityTier: 3,
        itemId: ITEM_PRISMA_LASER,
        causesFire: false,
        knockback: 1.35,
        knockbackY: 0.55,
        attacker: player,
        sound: "fcx.pc.flashbang_ring",
        flashCount: 2,
        flashRgb: [0.42, 0.96, 1.0],
        shockRingCount: 2,
        shockRgb: [0.98, 0.32, 0.94],
        sparkCount: 2,
        smokeCount: 1,
      });
    }
  }, 2);
  return true;
}

// 36. Cohete Doble Hélice 3D (variant 29) — recto hacia vista con doble estela espiral cian/magenta y doble explosion cruzada (centro r=2.8 dmg=12 + 4 nodos r=1.5 dmg=6)
function launchCoheteHelice(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 1.05);
  const dim = player.dimension;
  const hLen = Math.max(0.001, Math.hypot(dir.x, dir.z));
  const yawDeg = Math.atan2(-dir.x, dir.z) * 180 / Math.PI + 180;
  const ent = spawnPropEntity(dim, origin, 29, "fcx:mode_projectile", "fcx:state_fire", yawDeg);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  playCombatSound(dim, "fcx.pc.rocket_whoosh", origin, { volume: 1.0, pitch: 1.15, maxDistance: 84 });

  // Base ortogonal perpendicular a dir para dibujar las dos helices en fase opuesta
  const right = { x: -dir.z / hLen, y: 0, z: dir.x / hLen };
  const upVec = {
    x: right.y * dir.z - right.z * dir.y,
    y: right.z * dir.x - right.x * dir.z,
    z: right.x * dir.y - right.y * dir.x,
  };
  const upLen = Math.max(0.001, Math.hypot(upVec.x, upVec.y, upVec.z));
  const up = { x: upVec.x / upLen, y: upVec.y / upLen, z: upVec.z / upLen };

  let pos = { ...origin };
  const speed = 1.25;
  let traveled = 0;
  let step = 0;

  const iv = system.runInterval(() => {
    step++;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }

    pos = { x: pos.x + dir.x * speed, y: pos.y + dir.y * speed, z: pos.z + dir.z * speed };
    traveled += speed;
    try { ent.teleport(pos); } catch (e) {}

    // Dos estelas espirales entrelazadas (fase a y a + PI)
    const ang = step * 0.85;
    const rad = 0.65;
    for (let k = 0; k < 2; k++) {
      const ph = ang + k * Math.PI;
      const c = Math.cos(ph) * rad;
      const s = Math.sin(ph) * rad;
      const hPos = {
        x: pos.x + right.x * c + up.x * s,
        y: pos.y + right.y * c + up.y * s,
        z: pos.z + right.z * c + up.z * s,
      };
      spawnCombatParticle(dim, "fcx:pc_helix_spark", hPos, k === 0 ? [0.22, 0.96, 1.0] : [0.98, 0.26, 0.90]);
    }

    let hitEntity = false;
    if (step >= 2) {
      try {
        const near = dim.getEntities({
          location: pos,
          maxDistance: 1.35,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        hitEntity = near.some((e) => e.id !== player.id);
      } catch (e) {}
    }

    if (isSolidAt(dim, pos) || hitEntity || traveled >= 32) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}

      safeDestructiveExplosion(dim, pos, {
        radius: 2.8,
        damage: 12,
        causesFire: false,
        knockback: 1.35,
        knockbackY: 0.55,
        attacker: player,
        sound: "fcx.pc.combat_nuke",
        flashCount: 2,
        flashRgb: [0.65, 0.96, 1.0],
        shockRingCount: 1,
        shockRgb: [0.98, 0.28, 0.92],
        sparkCount: 2,
        smokeCount: 2,
      });

      // 4 nodos en X a 2.5 bloques alrededor del impacto
      const diag = 2.5 * 0.7071;
      const xOffsets = [
        [diag, diag],
        [-diag, diag],
        [diag, -diag],
        [-diag, -diag],
      ];
      xOffsets.forEach(([ox, oz], ni) => {
        system.runTimeout(() => {
          const nPos = { x: pos.x + ox, y: pos.y + 0.3, z: pos.z + oz };
          safeDestructiveExplosion(dim, nPos, {
            radius: 1.5,
            damage: 6,
            causesFire: false,
            knockback: 0.85,
            knockbackY: 0.35,
            attacker: isValidPlayer(player) ? player : undefined,
            sound: "fcx.pc.shrapnel_blast",
            soundPitch: 1.15 + ni * 0.08,
            flashCount: 1,
            flashRgb: ni % 2 === 0 ? [0.24, 0.96, 1.0] : [0.98, 0.28, 0.92],
            sparkCount: 1,
            smokeCount: 0,
          });
        }, 2);
      });
    }
  }, 1);
  return true;
}

// 37. Bomba de Esporas Tóxicas 3D (variant 30) — nube toxica 7s r=5.5 (poison+wither, corroe organicos fuera de claims, reaccion quimica r=4.8 dmg=18)
function detonateToxicCloudReaction(cloud, triggerAttacker) {
  if (!cloud || cloud.cancelled) return;
  cloud.cancelled = true;
  activeToxicClouds.delete(cloud.id);
  const attacker = isValidPlayer(triggerAttacker) ? triggerAttacker : (isValidPlayer(cloud.attacker) ? cloud.attacker : undefined);
  safeDestructiveExplosion(cloud.dim, cloud.center, {
    radius: 4.8,
    damage: 18,
    lethalityTier: 3,
    itemId: ITEM_BOMBA_TOXICA,
    statusEffect: "wither",
    causesFire: true,
    fireDuration: 5,
    knockback: 1.85,
    knockbackY: 0.72,
    attacker,
    skipToxicChain: true,
    sound: "fcx.pc.napalm_ignite",
    soundPitch: 0.88,
    flashCount: 2,
    flashRgb: [0.46, 1.0, 0.22],
    shockRingCount: 2,
    shockRgb: [0.48, 1.0, 0.25],
    fireRainCount: 3,
    sparkCount: 2,
    smokeCount: 2,
  });
}

function igniteToxicCloudsNear(dim, explosionPos, maxRadius = 6.0, attacker = null) {
  if (!dim || !explosionPos) return;
  const now = Date.now();
  for (const cloud of Array.from(activeToxicClouds.values())) {
    if (cloud.cancelled || cloud.dimId !== dim.id) continue;
    if (now < cloud.reactiveReadyAt) continue;
    const dist = Math.hypot(
      cloud.center.x - explosionPos.x,
      cloud.center.y - explosionPos.y,
      cloud.center.z - explosionPos.z
    );
    if (dist <= maxRadius) {
      detonateToxicCloudReaction(cloud, attacker);
    }
  }
}

function deployToxicCloud(dim, center, actor) {
  if (activeToxicClouds.size >= MAX_ACTIVE_TOXIC_CLOUDS) {
    const oldestKey = activeToxicClouds.keys().next().value;
    const oldest = activeToxicClouds.get(oldestKey);
    if (oldest) oldest.cancelled = true;
    activeToxicClouds.delete(oldestKey);
  }
  const cid = `toxic_${nextSeqId++}`;
  const now = Date.now();
  const cloud = {
    id: cid,
    dim,
    dimId: dim.id,
    center: { ...center },
    attacker: actor,
    startedAt: now,
    expiresAt: now + 7000,
    reactiveReadyAt: now + 350,
    cancelled: false,
  };
  activeToxicClouds.set(cid, cloud);

  let ticks = 0;
  let warnedProtected = false;
  const iv = system.runInterval(() => {
    ticks += 10;
    if (cloud.cancelled || Date.now() >= cloud.expiresAt) {
      system.clearRun(iv);
      activeToxicClouds.delete(cid);
      return;
    }

    // Dibuja nube toxica densa r=5.5
    for (let p = 0; p < 5; p++) {
      const ang = Math.random() * Math.PI * 2;
      const rr = Math.random() * 4.8;
      spawnCombatParticle(dim, "fcx:pc_toxic_cloud", {
        x: center.x + Math.cos(ang) * rr,
        y: center.y + 0.5 + Math.random() * 1.4,
        z: center.z + Math.sin(ang) * rr,
      }, [0.42, 1.0, 0.16]);
    }

    // Detectar fuego abierto dentro de la nube (< 5.5m) para reaccion quimica
    if (Date.now() >= cloud.reactiveReadyAt) {
      let foundFire = false;
      for (let attempt = 0; attempt < 12; attempt++) {
        const ang = Math.random() * Math.PI * 2;
        const rr = Math.random() * 5.2;
        const bx = Math.floor(center.x + Math.cos(ang) * rr);
        const bz = Math.floor(center.z + Math.sin(ang) * rr);
        const by = Math.floor(center.y);
        for (let dy = 1; dy >= -1; dy--) {
          try {
            const blk = dim.getBlock({ x: bx, y: by + dy, z: bz });
            if (blk && (blk.typeId === "minecraft:fire" || blk.typeId === "minecraft:soul_fire")) {
              foundFire = true;
              break;
            }
          } catch (e) {}
        }
        if (foundFire) break;
      }
      if (foundFire) {
        system.clearRun(iv);
        detonateToxicCloudReaction(cloud, actor);
        return;
      }
    }

    // Efectos Poison + Wither a objetivos validos en r=5.5
    try {
      const targets = dim.getEntities({
        location: center,
        maxDistance: 5.5,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
      });
      for (const t of targets) {
        const g = canApplyExoticEffect(dim, center, actor, t, { excludeActor: true });
        if (!g.allowed) {
          if (!warnedProtected && (g.reason === "spawn" || g.reason === "safezone" || g.reason === "claim")) {
            warnedProtected = true;
            if (isValidPlayer(actor)) showBlockedActionBar(actor, "§cZona protegida: explosión neutralizada");
          }
          continue;
        }
        try {
          t.addEffect("poison", 80, { amplifier: 1, showParticles: true }); // 4s
          t.addEffect("wither", 40, { amplifier: 0, showParticles: true }); // 2s
        } catch (e) {}
      }
    } catch (e) {}

    // Corroer hasta 3 bloques organicos/blandos por pulso fuera de claims/Spawn
    if (isBlockBreakEnabled()) {
      let corroded = 0;
      for (let attempt = 0; attempt < 20 && corroded < 3; attempt++) {
        const ang = Math.random() * Math.PI * 2;
        const rr = Math.random() * 5.2;
        const bx = Math.floor(center.x + Math.cos(ang) * rr);
        const bz = Math.floor(center.z + Math.sin(ang) * rr);
        const by = Math.floor(center.y + (Math.random() * 4 - 1));
        const bPos = { x: bx, y: by, z: bz };
        if (!canApplyExoticEffect(dim, bPos, actor, null, { radius: 0, kind: "terrain" }).allowed) continue;
        try {
          const blk = dim.getBlock(bPos);
          if (blk && isOrganicOrCorrodible(blk.typeId)) {
            blk.setType("minecraft:air");
            corroded++;
            spawnCombatParticle(dim, "fcx:pc_toxic_cloud", { x: bx + 0.5, y: by + 0.5, z: bz + 0.5 }, [0.55, 1.0, 0.20]);
          }
        } catch (e) {}
      }
    }

    if (ticks >= 140) { // 7.0s
      system.clearRun(iv);
      activeToxicClouds.delete(cid);
    }
  }, 10);
}

function launchBombaToxica(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.78);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 30, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  try {
    ent.applyImpulse({ x: dir.x * 0.96, y: Math.max(-0.15, dir.y * 0.88 + 0.22), z: dir.z * 0.96 });
  } catch (e) {}
  playCombatSound(dim, "random.bow", origin, { volume: 0.85, pitch: 0.9 });

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const pos = ent.location;
    spawnCombatParticle(dim, "fcx:pc_toxic_cloud", { x: pos.x, y: pos.y + 0.45, z: pos.z }, [0.42, 1.0, 0.18]);

    let hitEntity = false;
    if (ticks >= 4) {
      try {
        const near = dim.getEntities({
          location: pos,
          maxDistance: 1.2,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID],
        });
        hitEntity = near.some((e) => e.id !== player.id);
      } catch (e) {}
    }

    if ((ticks >= 6 && ent.isOnGround) || hitEntity || ticks >= 65) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}

      safeDestructiveExplosion(dim, pos, {
        radius: 1.6,
        damage: 5,
        causesFire: false,
        knockback: 0.65,
        knockbackY: 0.25,
        attacker: player,
        skipToxicChain: true,
        sound: "fcx.pc.toxic_hiss",
        flashCount: 1,
        flashRgb: [0.45, 1.0, 0.20],
        sparkCount: 1,
        smokeCount: 0,
      });
      deployToxicCloud(dim, pos, player);
    }
  }, 2);
  return true;
}

// 38. Orbe Lluvia de Meteoritos 3D (variant 31) — MAX 1 activa, alerta r=64, portal +36b, 5 meteoritos lentos r=12 (r=3.4 causesFire dmg=15 magma/basalt fuera de claims)
const METEOR_CONVERTIBLE = new Set([
  "minecraft:stone", "minecraft:cobblestone", "minecraft:dirt",
  "minecraft:grass_block", "minecraft:andesite", "minecraft:deepslate", "minecraft:sand",
]);

function placeSafeMeteorPatch(dim, center, actor) {
  if (!canApplyExoticEffect(dim, center, actor, null, { radius: 2.0, kind: "terrain" }).allowed) return;
  let placed = 0;
  const offsets = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [ox, oz] of offsets) {
    if (placed >= 2) break;
    const bx = Math.floor(center.x) + ox;
    const bz = Math.floor(center.z) + oz;
    const baseY = Math.floor(center.y);
    for (let dy = 0; dy >= -2; dy--) {
      const bPos = { x: bx, y: baseY + dy, z: bz };
      if (!canApplyExoticEffect(dim, bPos, actor, null, { radius: 0, kind: "terrain" }).allowed) break;
      try {
        const blk = dim.getBlock(bPos);
        if (blk && METEOR_CONVERTIBLE.has(blk.typeId)) {
          blk.setType(placed === 0 ? "minecraft:magma" : "minecraft:basalt");
          placed++;
          break;
        }
      } catch (e) {}
    }
  }
}

function spawnMeteorDrop(dim, skyOrigin, targetPos, attacker) {
  const totalTicks = 28;
  let step = 0;
  const iv = system.runInterval(() => {
    step++;
    const t = step / totalTicks;
    const cur = {
      x: skyOrigin.x + (targetPos.x - skyOrigin.x) * t,
      y: skyOrigin.y + (targetPos.y - skyOrigin.y) * t,
      z: skyOrigin.z + (targetPos.z - skyOrigin.z) * t,
    };
    spawnCombatParticle(dim, "fcx:pc_meteor_trail", cur, [1.0, 0.45, 0.08]);
    if (step % 2 === 0) {
      spawnCombatParticle(dim, "fcx:pc_blast_flash", cur, [1.0, 0.62, 0.14]);
    }
    if (step >= 10 && (isSolidAt(dim, cur) || step >= totalTicks)) {
      system.clearRun(iv);
      safeDestructiveExplosion(dim, cur, {
        radius: 3.4,
        damage: 15,
        lethalityTier: 3,
        itemId: ITEM_LLUVIA_METEOROS,
        causesFire: true,
        fireDuration: 5,
        knockback: 1.55,
        knockbackY: 0.65,
        attacker,
        sound: "fcx.pc.combat_nuke",
        flashCount: 2,
        flashRgb: [1.0, 0.48, 0.10],
        fireRainCount: 3,
        sparkCount: 2,
        smokeCount: 2,
      });
      placeSafeMeteorPatch(dim, cur, attacker);
    }
  }, 1);
}

function launchLluviaMeteoros(player) {
  if (activeMeteorShowers.size >= MAX_ACTIVE_METEOR_SHOWERS) {
    player.onScreenDisplay.setActionBar("§6Ya hay una Lluvia de Meteoritos activa en el servidor.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.8);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 31, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const mid = `meteor_${nextSeqId++}`;
  const state = { id: mid, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activeMeteorShowers.set(mid, state);

  try {
    ent.applyImpulse({ x: dir.x * 0.92, y: Math.max(-0.15, dir.y * 0.85 + 0.25), z: dir.z * 0.92 });
  } catch (e) {}
  playCombatSound(dim, "random.bow", origin, { volume: 0.85, pitch: 0.78 });

  let phase = "flight";
  let ticks = 0;
  let meteorTicks = 0;
  let dropped = 0;
  let center = { ...origin };

  const iv = system.runInterval(() => {
    ticks += 2;
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activeMeteorShowers.delete(mid);
      return;
    }

    if (phase === "flight") {
      const pos = ent.location;
      spawnCombatParticle(dim, "fcx:pc_meteor_trail", pos, [1.0, 0.48, 0.08]);
      if ((ticks >= 6 && ent.isOnGround) || ticks >= 30) {
        phase = "portal";
        center = { ...pos };
        try {
          ent.triggerEvent("fcx:mode_static");
          ent.triggerEvent("fcx:state_fire");
          ent.nameTag = "§6§l☄ PORTAL METEÓRICO";
        } catch (e) {}
        try {
          const players = dim.getPlayers({ location: center, maxDistance: 64 });
          for (const p of players) {
            if (isValidPlayer(p)) p.sendMessage("§6§l☄ ¡LLUVIA DE METEORITOS INMINENTE!");
          }
        } catch (e) {}
      }
      return;
    }

    meteorTicks += 2;
    const portalPos = { x: center.x + 8.0, y: Math.min(315, center.y + 36.0), z: center.z - 6.0 };
    if (meteorTicks % 4 === 2) {
      spawnCombatParticle(dim, "fcx:pc_blast_flash", portalPos, [1.0, 0.50, 0.12]);
      spawnCombatParticle(dim, "fcx:pc_meteor_trail", portalPos, [1.0, 0.35, 0.06]);
    }

    if (dropped < 5 && meteorTicks >= 16 + dropped * 16) {
      dropped++;
      playCombatSound(dim, "fcx.pc.airstrike_siren", center, { volume: 0.95, pitch: 0.82 + dropped * 0.05, maxDistance: 96 });
      const ang = (dropped / 5) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const dist = 2 + Math.random() * 10; // dentro de r=12
      const targetPos = { x: center.x + Math.cos(ang) * dist, y: center.y, z: center.z + Math.sin(ang) * dist };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(targetPos.x), z: Math.floor(targetPos.z) });
        if (top) targetPos.y = top.y + 1.0;
      } catch (e) {}
      spawnMeteorDrop(dim, portalPos, targetPos, player);
    }

    if (dropped >= 5 && meteorTicks >= 106) {
      system.clearRun(iv);
      activeMeteorShowers.delete(mid);
      try { ent.remove(); } catch (e) {}
    }
  }, 2);
  return true;
}

// 39. Mina Catapulta Aérea 3D (variant 32) — MAX 12 activas, TTL 10 min, lanza alto y explota a los 1.1s debajo del objetivo
function placeMinaCatapulta(player) {
  if (activeCatapults.size >= MAX_ACTIVE_CATAPULTS) {
    player.onScreenDisplay.setActionBar(`§cLímite global de ${MAX_ACTIVE_CATAPULTS} Minas Catapulta alcanzado.`);
    return false;
  }
  const place = getPlacementPosInFront(player, 1.5);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 32, "fcx:mode_static", "fcx:state_idle", place.yaw);
  if (!ent) return false;

  const now = Date.now();
  activeCatapults.set(ent.id, {
    ownerId: player.id,
    dimId: dim.id,
    plantedAt: now,
    armedAt: now + 3000, // 3.0s armando
    announcedArmed: false,
    triggered: false,
    cancelled: false,
  });
  playCombatSound(dim, "random.click", place, { volume: 0.9, pitch: 0.85 });
  player.onScreenDisplay.setActionBar("§eMina Catapulta plantada. Se arma en 3.0s.");
  return true;
}

// 40. Bomba Dominó Rebotante 3D (variant 33) — 7 rebotes parabólicos progresivos (r = 1.4+i*0.25, dmg = 5+i); frena si toca claim/Spawn
function launchBombaDomino(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.85);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 33, "fcx:mode_projectile", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  const did = `domino_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });
  const state = { id: did, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activeDominoBombs.set(did, state);

  playCombatSound(dim, "random.bow", origin, { volume: 0.85, pitch: 1.05 });

  const hLen = Math.max(0.01, Math.hypot(dir.x, dir.z));
  let hAngle = Math.atan2(dir.z / hLen, dir.x / hLen);
  let pos = { ...origin };
  let vy = Math.max(0.18, dir.y * 0.45 + 0.28);
  let bounceCount = 0;
  let step = 0;

  const finishDomino = () => {
    activeProjectiles.delete(pid);
    activeDominoBombs.delete(did);
    try { ent.remove(); } catch (e) {}
  };

  const iv = system.runInterval(() => {
    step++;
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      activeDominoBombs.delete(did);
      return;
    }

    const hSpeed = 0.48 + bounceCount * 0.03;
    vy -= 0.065; // gravedad parabolica
    const nextPos = {
      x: pos.x + Math.cos(hAngle) * hSpeed,
      y: pos.y + vy,
      z: pos.z + Math.sin(hAngle) * hSpeed,
    };

    const hitFloor = (vy < 0 && isSolidAt(dim, { x: nextPos.x, y: nextPos.y - 0.15, z: nextPos.z })) || nextPos.y < -61;
    const hitWall = isSolidAt(dim, { x: nextPos.x, y: nextPos.y + 0.35, z: nextPos.z });

    if ((hitFloor || hitWall) && step >= 4) {
      bounceCount++;
      const radius = 1.4 + bounceCount * 0.25;
      const damage = 5 + bounceCount;
      const res = safeDestructiveExplosion(dim, nextPos, {
        radius,
        damage,
        causesFire: false,
        knockback: 1.0 + bounceCount * 0.08,
        knockbackY: 0.42,
        attacker: player,
        sound: "fcx.pc.plasma_bounce",
        soundPitch: 0.85 + bounceCount * 0.11,
        flashCount: 1,
        flashRgb: [1.0, 0.55 + bounceCount * 0.04, 0.12],
        shockRingCount: 1,
        shockRgb: [1.0, 0.65, 0.15],
        sparkCount: 2,
        smokeCount: 1,
      });

      if (res.protected || bounceCount >= 7) {
        system.clearRun(iv);
        finishDomino();
        return;
      }

      // Preparar siguiente bote con ligera curva progresiva
      hAngle += (bounceCount % 2 === 0 ? 1 : -1) * 0.12;
      pos = { x: nextPos.x, y: nextPos.y + 0.35, z: nextPos.z };
      vy = 0.44 + bounceCount * 0.025;
      if (hitWall) hAngle += Math.PI * 0.25;
    } else {
      pos = nextPos;
    }

    if (step >= 180) {
      system.clearRun(iv);
      finishDomino();
      return;
    }

    try { ent.teleport(pos); } catch (e) {}
    spawnCombatParticle(dim, "fcx:pc_helix_spark", { x: pos.x, y: pos.y + 0.35, z: pos.z }, [1.0, 0.62, 0.12]);
  }, 1);
  return true;
}

// 41. Bomba Crono Temporal 3D (variant 34) — MAX 1 activo, levita 2b, domo 4.5s r=6.5 (camara lenta extrema + 6 nodos susp.) -> detonan TODOS a la vez
function launchBombaCrono(player) {
  if (activeChronoDomes.size >= MAX_ACTIVE_CHRONO_DOMES) {
    player.onScreenDisplay.setActionBar("§bYa hay un Domo Crono Temporal activo en el servidor.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.8);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 34, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const chId = `chrono_${nextSeqId++}`;
  const state = { id: chId, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activeChronoDomes.set(chId, state);

  try {
    ent.applyImpulse({ x: dir.x * 0.88, y: Math.max(-0.15, dir.y * 0.80 + 0.24), z: dir.z * 0.88 });
  } catch (e) {}
  playCombatSound(dim, "random.bow", origin, { volume: 0.85, pitch: 1.15 });

  let phase = "flight";
  let ticks = 0;
  let domeTicks = 0;
  let corePos = { ...origin };
  let warnedProtected = false;
  const nodeAngles = [0, 1, 2, 3, 4, 5].map((i) => (i / 6) * Math.PI * 2);

  const iv = system.runInterval(() => {
    ticks += 2;
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activeChronoDomes.delete(chId);
      return;
    }

    if (phase === "flight") {
      const pos = ent.location;
      spawnCombatParticle(dim, "fcx:pc_chrono_spark", pos, [0.38, 0.96, 1.0]);
      if ((ticks >= 6 && ent.isOnGround) || ticks >= 24) {
        phase = "dome";
        corePos = { x: pos.x, y: pos.y + 2.0, z: pos.z };
        try {
          ent.triggerEvent("fcx:mode_projectile");
          ent.triggerEvent("fcx:state_alarm");
          ent.teleport(corePos);
        } catch (e) {}
        playCombatSound(dim, "fcx.pc.chrono_tick", corePos, { volume: 1.0, pitch: 1.0, maxDistance: 92 });
      }
      return;
    }

    domeTicks += 2;
    const rem = Math.max(0.0, (90 - domeTicks) / 20).toFixed(1);
    try {
      ent.nameTag = `§b§l⏳ DOMO CRONO §e${rem}s`;
      ent.teleport(corePos);
    } catch (e) {}

    if (domeTicks === 46) {
      playCombatSound(dim, "fcx.pc.chrono_tick", corePos, { volume: 0.95, pitch: 1.18, maxDistance: 92 });
    }

    // Dibujar los 6 nodos explosivos dorados suspendidos + chispas cian inmoviles
    const vibAmp = 0.08 + (domeTicks / 90) * 0.25;
    if (domeTicks % 6 === 0) {
      for (let i = 0; i < 6; i++) {
        const a = nodeAngles[i] + domeTicks * 0.015;
        const nPos = {
          x: corePos.x + Math.cos(a) * 3.8 + (Math.random() - 0.5) * vibAmp,
          y: corePos.y + Math.sin(domeTicks * 0.25 + i) * vibAmp,
          z: corePos.z + Math.sin(a) * 3.8 + (Math.random() - 0.5) * vibAmp,
        };
        spawnCombatParticle(dim, "fcx:pc_plasma_orb", nPos, [1.0, 0.86, 0.22]);
      }
    }
    if (domeTicks % 8 === 2) {
      for (let s = 0; s < 3; s++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 5.8;
        spawnCombatParticle(dim, "fcx:pc_chrono_spark", {
          x: corePos.x + Math.cos(a) * r,
          y: corePos.y + (Math.random() - 0.5) * 2.2,
          z: corePos.z + Math.sin(a) * r,
        }, s % 2 === 0 ? [0.35, 0.96, 1.0] : [1.0, 0.84, 0.24]);
      }
    }

    // Cada 10 ticks aplicar camara lenta extrema (Slowness IV amp 4 + Mining Fatigue amp 2)
    if (domeTicks % 10 === 0) {
      try {
        const targets = dim.getEntities({
          location: corePos,
          maxDistance: 6.5,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
        });
        for (const t of targets) {
          const g = canApplyExoticEffect(dim, corePos, player, t, { excludeActor: true });
          if (!g.allowed) {
            if (!warnedProtected && (g.reason === "spawn" || g.reason === "safezone" || g.reason === "claim")) {
              warnedProtected = true;
              showBlockedActionBar(player, "§cZona protegida: explosión neutralizada");
            }
            continue;
          }
          try {
            t.addEffect("slowness", 25, { amplifier: 4, showParticles: true });
            t.addEffect("mining_fatigue", 25, { amplifier: 2, showParticles: true });
          } catch (e) {}
        }
      } catch (e) {}
    }

    if (domeTicks >= 90) { // 4.5s -> detonacion simultanea de 6 nodos + centro en el mismo tick
      system.clearRun(iv);
      activeChronoDomes.delete(chId);
      try { ent.remove(); } catch (e) {}

      safeDestructiveExplosion(dim, corePos, {
        radius: 3.5,
        damage: 12,
        lethalityTier: 3,
        itemId: ITEM_BOMBA_CRONO,
        causesFire: false,
        knockback: 1.75,
        knockbackY: 0.72,
        attacker: player,
        sound: "fcx.pc.void_implode",
        soundPitch: 1.05,
        flashCount: 2,
        flashRgb: [1.0, 0.88, 0.28],
        shockRingCount: 2,
        shockRgb: [1.0, 0.88, 0.28],
        sparkCount: 2,
        smokeCount: 2,
      });

      for (let i = 0; i < 6; i++) {
        const a = nodeAngles[i] + domeTicks * 0.015;
        const nPos = { x: corePos.x + Math.cos(a) * 3.8, y: corePos.y, z: corePos.z + Math.sin(a) * 3.8 };
        safeDestructiveExplosion(dim, nPos, {
          radius: 2.2,
          damage: 8,
          causesFire: false,
          knockback: 1.1,
          knockbackY: 0.45,
          attacker: player,
          sound: "fcx.pc.shrapnel_blast",
          soundPitch: 1.2 + i * 0.05,
          flashCount: 1,
          flashRgb: [0.40, 0.96, 1.0],
          sparkCount: 1,
          smokeCount: 0,
        });
      }
    }
  }, 2);
  return true;
}

// =========================================================================
// FASE 4B: AUTÓNOMOS, CAOS FESTIVO Y ARMAGEDÓN 500 — HITO 50 EXPLOSIVOS (v1.4.0)
// =========================================================================

function findOwnedWeaponTarget(dim, origin, maxDist, owner, excludeIds = null) {
  let best = null;
  let bestDist = Infinity;
  try {
    const near = dim.getEntities({
      location: origin,
      maxDistance: maxDist,
      excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
    });
    for (const cand of near) {
      if (!isValidEntity(cand)) continue;
      if (excludeIds && excludeIds.has(cand.id)) continue;
      if (isTamedPet(cand)) continue;
      if (cand.typeId === "minecraft:player") {
        if (owner && cand.id === owner.id) continue;
        if (owner && areSameClan(owner, cand)) continue;
      }
      const g = canApplyExoticEffect(dim, cand.location, owner, cand, { excludeActor: true });
      if (!g.allowed) continue;
      const d = Math.hypot(
        cand.location.x - origin.x,
        cand.location.y - origin.y,
        cand.location.z - origin.z
      );
      if (d < bestDist) {
        bestDist = d;
        best = cand;
      }
    }
  } catch (e) {}
  return best;
}

// 42. Dron Kamikaze 3D (variant 35) — MAX 2 activos, asciende 4b, escanea r=22 (ignora dueno/clan/claims), picada directa, r=3.6 dmg=16
function launchDronKamikaze(player) {
  if (activeDrones.size >= MAX_ACTIVE_DRONES) {
    player.onScreenDisplay.setActionBar(`§cLímite global de ${MAX_ACTIVE_DRONES} Drones Kamikaze activos.`);
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 1.1);
  const dim = player.dimension;
  const yawDeg = player.getRotation().y;
  const startPos = { x: origin.x + dir.x * 0.6, y: origin.y + 0.4, z: origin.z + dir.z * 0.6 };
  const ent = spawnPropEntity(dim, startPos, 35, "fcx:mode_projectile", "fcx:state_lit", yawDeg);
  if (!ent) return false;

  const droneId = `drone_${nextSeqId++}`;
  const state = { id: droneId, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activeDrones.set(droneId, state);

  playCombatSound(dim, "fcx.pc.drone_buzz", startPos, { volume: 1.0, pitch: 0.96, maxDistance: 84 });

  let ticks = 0;
  let targetEntity = null;
  let diving = false;
  let cur = { ...startPos };
  const hoverTargetY = startPos.y + 4.0;
  let orbitAngle = (yawDeg * Math.PI) / 180;

  const iv = system.runInterval(() => {
    ticks += 2;
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activeDrones.delete(droneId);
      return;
    }

    if (ticks < 16) {
      // Despegue vertical +4 bloques
      cur = {
        x: cur.x + dir.x * 0.25,
        y: Math.min(hoverTargetY, cur.y + 0.52),
        z: cur.z + dir.z * 0.25,
      };
      try { ent.teleport(cur); } catch (e) {}
      spawnCombatParticle(dim, "fcx:pc_helix_spark", cur, [0.24, 0.94, 1.0]);
      return;
    }

    // Escanear objetivo cada 4 ticks (ignorando dueno, clan y claims/Spawn)
    if (ticks % 4 === 0) {
      const candidate = findOwnedWeaponTarget(dim, cur, 22, player);
      if (candidate) {
        if (!targetEntity || targetEntity.id !== candidate.id) {
          playCombatSound(dim, "fcx.pc.drone_buzz", cur, { volume: 1.0, pitch: 1.24, maxDistance: 84 });
        }
        targetEntity = candidate;
        diving = true;
      } else if (targetEntity && !isValidEntity(targetEntity)) {
        targetEntity = null;
        diving = false;
      }
    }

    let nextPos = cur;
    if (diving && targetEntity && isValidEntity(targetEntity)) {
      const tLoc = targetEntity.location;
      const aim = { x: tLoc.x, y: tLoc.y + 0.85, z: tLoc.z };
      const dx = aim.x - cur.x;
      const dy = aim.y - cur.y;
      const dz = aim.z - cur.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 1.8) {
        system.clearRun(iv);
        activeDrones.delete(droneId);
        try { ent.remove(); } catch (e) {}
        safeDestructiveExplosion(dim, aim, {
          radius: 3.6,
          damage: 16,
          causesFire: true,
          fireDuration: 4,
          knockback: 1.55,
          knockbackY: 0.65,
          attacker: player,
          respectClan: true,
          sound: "fcx.pc.combat_nuke",
          flashCount: 2,
          flashRgb: [1.0, 0.36, 0.16],
          sparkCount: 2,
          smokeCount: 2,
        });
        return;
      }
      const speed = Math.min(dist, 0.92 + Math.min(0.42, ticks * 0.005));
      nextPos = {
        x: cur.x + (dx / dist) * speed,
        y: cur.y + (dy / dist) * speed,
        z: cur.z + (dz / dist) * speed,
      };
      try {
        const aimYaw = (Math.atan2(-dx, dz) * 180) / Math.PI;
        ent.setRotation({ x: 0, y: aimYaw });
      } catch (e) {}
      spawnCombatParticle(dim, ticks % 4 === 0 ? "fcx:pc_shrapnel_spark" : "fcx:pc_helix_spark", cur, ticks % 4 === 0 ? [1.0, 0.22, 0.18] : [0.24, 0.96, 1.0]);
    } else {
      // Patrulla en circulo ligero mientras busca objetivo
      orbitAngle += 0.14;
      nextPos = {
        x: startPos.x + Math.cos(orbitAngle) * 2.2,
        y: hoverTargetY + Math.sin(ticks * 0.2) * 0.35,
        z: startPos.z + Math.sin(orbitAngle) * 2.2,
      };
      try {
        const patrolYaw = (Math.atan2(Math.sin(orbitAngle), -Math.cos(orbitAngle)) * 180) / Math.PI;
        ent.setRotation({ x: 0, y: patrolYaw });
      } catch (e) {}
      if (ticks % 4 === 0) {
        spawnCombatParticle(dim, "fcx:pc_helix_spark", cur, [0.24, 0.94, 1.0]);
      }
    }

    if (ticks % 28 === 0) {
      playCombatSound(dim, "fcx.pc.drone_buzz", nextPos, { volume: 0.85, pitch: diving ? 1.28 : 1.02, maxDistance: 84 });
    }

    const hitWall = isSolidAt(dim, nextPos);
    cur = nextPos;
    try { ent.teleport(cur); } catch (e) {}

    try { ent.nameTag = diving ? "§c§l✦ DRON EN PICADA" : `§e§l✦ DRON PATRULLA ${Math.max(0, (140 - ticks) / 20).toFixed(1)}s`; } catch (e) {}

    if (hitWall || ticks >= 140) {
      system.clearRun(iv);
      activeDrones.delete(droneId);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, cur, {
        radius: 3.6,
        damage: 16,
        causesFire: true,
        fireDuration: 4,
        knockback: 1.55,
        knockbackY: 0.65,
        attacker: player,
        respectClan: true,
        sound: "fcx.pc.combat_nuke",
        flashCount: 2,
        flashRgb: [1.0, 0.36, 0.16],
        sparkCount: 2,
        smokeCount: 2,
      });
    }
  }, 2);
  return true;
}

// 43. Bomba Portal de Caos 3D (variant 36) — MAX 1 activo, grieta +1.5b 4.5s, 4 cargas (r=1.7 dmg=7), teleport seguro a 2.0s (origen y destino validados + suelo solido + 2 aire), colapso r=3.2 dmg=12
function findSafePortalDest(dim, originPos, actor, target) {
  for (let attempt = 0; attempt < 18; attempt++) {
    const ang = Math.random() * Math.PI * 2;
    const dist = 6.0 + Math.random() * 6.0;
    const bx = Math.floor(originPos.x + Math.cos(ang) * dist);
    const bz = Math.floor(originPos.z + Math.sin(ang) * dist);
    let candidateY = null;

    for (let dy = 4; dy >= -4; dy--) {
      const cy = Math.floor(originPos.y) + dy;
      if (cy <= -60) continue;
      try {
        const below = dim.getBlock({ x: bx, y: cy - 1, z: bz });
        const feet = dim.getBlock({ x: bx, y: cy, z: bz });
        const head = dim.getBlock({ x: bx, y: cy + 1, z: bz });
        if (
          below && !below.isAir && !below.isLiquid &&
          below.typeId !== "minecraft:lava" && below.typeId !== "minecraft:flowing_lava" &&
          below.typeId !== "minecraft:magma" && below.typeId !== "minecraft:bedrock" &&
          feet && feet.isAir && head && head.isAir
        ) {
          candidateY = cy;
          break;
        }
      } catch (e) {}
    }

    if (candidateY === null) {
      try {
        const top = dim.getTopmostBlock({ x: bx, z: bz });
        if (top && !top.isLiquid && top.y > -60 && Math.abs(top.y - originPos.y) <= 10) {
          const cy = top.y + 1;
          const feet = dim.getBlock({ x: bx, y: cy, z: bz });
          const head = dim.getBlock({ x: bx, y: cy + 1, z: bz });
          if (
            top.typeId !== "minecraft:lava" && top.typeId !== "minecraft:flowing_lava" &&
            top.typeId !== "minecraft:magma" && feet && feet.isAir && head && head.isAir
          ) {
            candidateY = cy;
          }
        }
      } catch (e) {}
    }

    if (candidateY === null) continue;
    const destPos = { x: bx + 0.5, y: candidateY + 0.05, z: bz + 0.5 };
    const destGuard = canApplyExoticEffect(dim, destPos, actor, target, { radius: 1.0, excludeActor: true });
    if (destGuard.allowed) {
      return destPos;
    }
  }
  return null;
}

function launchBombaPortal(player) {
  if (activePortals.size >= MAX_ACTIVE_PORTALS) {
    player.onScreenDisplay.setActionBar("§5Ya hay una Grieta Portal activa en el servidor.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.8);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 36, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const portalId = `portal_${nextSeqId++}`;
  const state = { id: portalId, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activePortals.set(portalId, state);

  try {
    ent.applyImpulse({ x: dir.x * 0.92, y: Math.max(-0.1, dir.y * 0.82 + 0.24), z: dir.z * 0.92 });
  } catch (e) {}

  let ticks = 0;
  let deployed = false;
  let activeTicks = 0;
  let pulseCount = 0;
  let teleported = false;
  let riftCenter = null;

  const iv = system.runInterval(() => {
    ticks += 2;
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activePortals.delete(portalId);
      return;
    }

    if (!deployed) {
      const p = ent.location;
      let velY = 0;
      try { velY = Math.abs(ent.getVelocity().y); } catch (e) {}
      const landed = ticks >= 8 && (isSolidAt(dim, { x: p.x, y: p.y - 0.35, z: p.z }) || velY < 0.03);
      if (!landed && ticks < 30) {
        spawnCombatParticle(dim, "fcx:pc_portal_rift", p, [0.88, 0.28, 1.0]);
        return;
      }
      deployed = true;
      riftCenter = { x: p.x, y: p.y + 1.5, z: p.z };
      try {
        ent.triggerEvent("fcx:mode_projectile");
        ent.teleport(riftCenter);
      } catch (e) {}
      playCombatSound(dim, "fcx.pc.portal_warp", riftCenter, { volume: 1.0, pitch: 1.0, maxDistance: 88 });
      spawnCombatParticle(dim, "fcx:pc_portal_rift", riftCenter, [0.92, 0.36, 1.0]);
      return;
    }

    activeTicks += 2;
    spawnCombatParticle(dim, "fcx:pc_portal_rift", riftCenter, [0.86, 0.28, 1.0]);
    try { ent.nameTag = `§d§l◈ PORTAL CAOS §f${Math.max(0, (90 - activeTicks) / 20).toFixed(1)}s`; } catch (e) {}

    // Cada 18 ticks (18, 36, 54, 72) -> 4 micro-cargas energeticas hacia afuera
    if (pulseCount < 4 && activeTicks >= (pulseCount + 1) * 18) {
      pulseCount++;
      const ang = (pulseCount / 4) * Math.PI * 2 + Math.random() * 0.4;
      const targetPos = { x: riftCenter.x + Math.cos(ang) * 7.5, y: riftCenter.y - 1.2, z: riftCenter.z + Math.sin(ang) * 7.5 };
      try {
        const top = dim.getTopmostBlock({ x: Math.floor(targetPos.x), z: Math.floor(targetPos.z) });
        if (top && Math.abs(top.y - riftCenter.y) <= 8) targetPos.y = top.y + 1.0;
      } catch (e) {}
      spawnArtilleryShell(dim, riftCenter, targetPos, player, 1.7, 7, false, false, {
        totalTicks: 16,
        arcPeak: 2.2,
        trailParticle: "fcx:pc_portal_rift",
        trailRgb: [0.88, 0.30, 1.0],
        sparkRgb: [0.96, 0.52, 1.0],
        sound: "fcx.pc.plasma_bounce",
      });
    }

    // Al segundo 2.0 (activeTicks === 40): teletransporte seguro validando origen Y destino + suelo solido + 2 bloques aire
    if (!teleported && activeTicks >= 40) {
      teleported = true;
      let anyBlockedMsg = false;
      try {
        const candidates = dim.getEntities({
          location: riftCenter,
          maxDistance: 5.5,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
        });
        for (const tgt of candidates) {
          if (!isValidEntity(tgt) || isTamedPet(tgt)) continue;
          if (player && tgt.id === player.id) continue;
          const origGuard = canApplyExoticEffect(dim, tgt.location, player, tgt, { radius: 1.0, excludeActor: true });
          if (!origGuard.allowed) {
            if (origGuard.reason === "spawn" || origGuard.reason === "safezone" || origGuard.reason === "claim") {
              anyBlockedMsg = true;
            }
            continue;
          }
          const destPos = findSafePortalDest(dim, tgt.location, player, tgt);
          if (!destPos) continue;
          const prevPos = { ...tgt.location };
          try {
            grantAnticheatMoveGrace(tgt, 4500);
            spawnCombatParticle(dim, "fcx:pc_portal_rift", prevPos, [0.92, 0.35, 1.0]);
            tgt.teleport(destPos);
            spawnCombatParticle(dim, "fcx:pc_portal_rift", destPos, [0.45, 0.96, 1.0]);
          } catch (e) {}
        }
        playCombatSound(dim, "fcx.pc.portal_warp", riftCenter, { volume: 1.0, pitch: 1.2, maxDistance: 88 });
      } catch (e) {}
      if (anyBlockedMsg && isValidPlayer(player)) {
        showBlockedActionBar(player, "§cZona protegida: explosión neutralizada");
      }
    }

    // Al segundo 4.5 (90 ticks): colapso explosivo
    if (activeTicks >= 90) {
      system.clearRun(iv);
      activePortals.delete(portalId);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, riftCenter, {
        radius: 3.2,
        damage: 12,
        lethalityTier: 3,
        itemId: ITEM_BOMBA_PORTAL,
        causesFire: false,
        knockback: 1.6,
        knockbackY: 0.65,
        attacker: player,
        sound: "fcx.pc.void_implode",
        flashCount: 2,
        flashRgb: [0.90, 0.32, 1.0],
        shockRingCount: 2,
        shockRgb: [0.88, 0.28, 1.0],
        sparkCount: 2,
        smokeCount: 1,
      });
    }
  }, 2);
  return true;
}

// 44. Torreta Pirotecnica 3D (variant 37) — MAX 2 activas, TTL 25s, 20s o 12 tiros c/28 ticks, r=16, ignora dueno/clan/claims
function launchTurretProjectile(dim, turretPos, targetPos, owner) {
  const start = { x: turretPos.x, y: turretPos.y + 0.72, z: turretPos.z };
  const aim = { x: targetPos.x, y: targetPos.y + 0.9, z: targetPos.z };
  const dx = aim.x - start.x;
  const dy = aim.y - start.y;
  const dz = aim.z - start.z;
  const dist = Math.max(0.5, Math.hypot(dx, dy, dz));
  const totalSteps = Math.max(4, Math.min(14, Math.ceil(dist / 1.55)));
  let step = 0;

  const iv = system.runInterval(() => {
    step++;
    const u = step / totalSteps;
    const cur = { x: start.x + dx * u, y: start.y + dy * u, z: start.z + dz * u };
    spawnCombatParticle(dim, "fcx:pc_shrapnel_spark", cur, [1.0, 0.78, 0.20]);
    if (step >= totalSteps || (step >= 2 && isSolidAt(dim, cur))) {
      system.clearRun(iv);
      safeDestructiveExplosion(dim, cur, {
        radius: 1.6,
        damage: 7,
        causesFire: false,
        knockback: 0.95,
        knockbackY: 0.35,
        attacker: owner,
        respectClan: true,
        sound: "fcx.pc.shrapnel_blast",
        soundPitch: 1.18,
        flashCount: 1,
        flashRgb: [1.0, 0.80, 0.24],
        sparkCount: 2,
        smokeCount: 0,
      });
    }
  }, 1);
}

function destroyTurretEarly(turretId, attacker) {
  const st = activeTurrets.get(turretId);
  if (!st || st.cancelled) return;
  st.cancelled = true;
  activeTurrets.delete(turretId);

  let ent = null;
  try { ent = world.getEntity(turretId); } catch (e) {}
  if (!isValidEntity(ent)) return;
  const dim = ent.dimension;
  const pos = ent.location;
  try { ent.remove(); } catch (e) {}

  let owner = null;
  try { owner = world.getAllPlayers().find((p) => p.id === st.ownerId); } catch (e) {}
  safeDestructiveExplosion(dim, pos, {
    radius: 2.4,
    damage: 8,
    causesFire: false,
    knockback: 1.2,
    knockbackY: 0.5,
    attacker: attacker || owner,
    respectClan: true,
    sound: "fcx.pc.shrapnel_blast",
    flashCount: 1,
    sparkCount: 2,
    smokeCount: 2,
  });
}

function placeTorretaPirotecnica(player) {
  if (activeTurrets.size >= MAX_ACTIVE_TURRETS) {
    player.onScreenDisplay.setActionBar(`§cLímite global de ${MAX_ACTIVE_TURRETS} Torretas Pirotécnicas activas.`);
    return false;
  }
  const place = getPlacementPosInFront(player, 1.8);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 37, "fcx:mode_static", "fcx:state_idle", place.yaw);
  if (!ent) return false;

  const now = Date.now();
  try { ent.nameTag = "§6§l⚙ TORRETA §e[12/12]"; } catch (e) {}
  activeTurrets.set(ent.id, {
    entityId: ent.id,
    ownerId: player.id,
    plantedAt: now,
    expiresAt: now + 20000, // 20s max
    shotsLeft: 12,
    lastShotAt: now - 800, // primer disparo pronto al detectar objetivo
    cancelled: false,
  });
  playCombatSound(dim, "fcx.pc.c4_click_arm", place, { volume: 0.9, pitch: 1.0 });
  player.onScreenDisplay.setActionBar("§6Torreta Pirotécnica desplegada §7(12 tiros / 20s • Clan aliado protegido)");
  return true;
}

// 45. Piñata Explosiva Mexicana 3D (variant 38) — MAX 2 activas, flota +2.5b, explota si la golpean/disparan o a 10s -> confeti + 6 mini-bombas + 3-5 items bonus
function detonatePinata(pinataId, triggerAttacker = null) {
  const st = activePinatas.get(pinataId);
  if (!st || st.exploded || st.cancelled) return;
  st.exploded = true;
  activePinatas.delete(pinataId);

  let ent = null;
  try { ent = world.getEntity(pinataId); } catch (e) {}
  if (!isValidEntity(ent)) return;
  const dim = ent.dimension;
  const pos = ent.location;
  try { ent.remove(); } catch (e) {}

  let owner = null;
  try { owner = world.getAllPlayers().find((p) => p.id === st.ownerId); } catch (e) {}
  const effectiveAttacker = owner || (isValidPlayer(triggerAttacker) ? triggerAttacker : undefined);

  playCombatSound(dim, "fcx.pc.pinata_burst", pos, { volume: 1.0, pitch: 1.0, maxDistance: 84 });
  const confettiPalette = [[0.98, 0.20, 0.62], [0.22, 0.92, 1.0], [1.0, 0.86, 0.22]];
  for (let i = 0; i < confettiPalette.length; i++) {
    spawnCombatParticle(dim, "fcx:pc_confetti_burst", pos, confettiPalette[i]);
  }

  // Explosion principal + verificacion central
  const res = safeDestructiveExplosion(dim, pos, {
    radius: 2.2,
    damage: 8,
    causesFire: false,
    knockback: 1.35,
    knockbackY: 0.65,
    attacker: effectiveAttacker,
    sound: "fcx.pc.party_horn_boom",
    flashCount: 1,
    flashRgb: [1.0, 0.42, 0.86],
    sparkCount: 2,
    smokeCount: 1,
  });

  // 6 mini-bombas saltarinas en arco (1.0s vuelo)
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.25;
    const dist = 3.2 + Math.random() * 2.5;
    const dropTarget = { x: pos.x + Math.cos(ang) * dist, y: pos.y - 2.0, z: pos.z + Math.sin(ang) * dist };
    spawnArtilleryShell(dim, pos, dropTarget, effectiveAttacker, 1.8, 8, false, false, {
      totalTicks: 20,
      arcPeak: 3.4,
      trailParticle: "fcx:pc_confetti_burst",
      trailRgb: confettiPalette[i % confettiPalette.length],
      sparkRgb: confettiPalette[(i + 1) % confettiPalette.length],
      sound: "fcx.pc.cluster_crack",
    });
  }

  // Soltar 3-5 items festivos bonus (solo fuera de zonas protegidas para cero spam en Spawn)
  if (!res?.protected) {
    const bonusPool = [
      "minecraft:gunpowder",
      "minecraft:sugar",
      "minecraft:firework_rocket",
      "minecraft:cookie",
      "minecraft:gold_nugget",
    ];
    const dropCount = 3 + Math.floor(Math.random() * 3); // 3..5
    for (let d = 0; d < dropCount; d++) {
      try {
        const pick = bonusPool[Math.floor(Math.random() * bonusPool.length)];
        const dPos = {
          x: pos.x + (Math.random() - 0.5) * 1.4,
          y: pos.y,
          z: pos.z + (Math.random() - 0.5) * 1.4,
        };
        dim.spawnItem(new ItemStack(pick, 1), dPos);
      } catch (e) {}
    }
  }
}

function launchPinataExplosiva(player) {
  if (activePinatas.size >= MAX_ACTIVE_PINATAS) {
    player.onScreenDisplay.setActionBar(`§dLímite global de ${MAX_ACTIVE_PINATAS} Piñatas Explosivas activas.`);
    return false;
  }
  const place = getPlacementPosInFront(player, 2.0);
  const dim = player.dimension;
  const hoverPos = { x: place.x, y: place.y + 2.5, z: place.z };
  const ent = spawnPropEntity(dim, hoverPos, 38, "fcx:mode_projectile", "fcx:state_lit", place.yaw);
  if (!ent) return false;

  const now = Date.now();
  try { ent.nameTag = "§d§l★ PIÑATA EXPLOSIVA §e¡PÉGALE!"; } catch (e) {}
  activePinatas.set(ent.id, {
    entityId: ent.id,
    ownerId: player.id,
    startedAt: now,
    expiresAt: now + 10000,
    exploded: false,
    cancelled: false,
  });
  playCombatSound(dim, "fcx.pc.party_horn_boom", hoverPos, { volume: 0.75, pitch: 1.25 });
  spawnCombatParticle(dim, "fcx:pc_confetti_burst", hoverPos, [0.98, 0.25, 0.66]);
  return true;
}

// 46. Granada Cadena Tesla 3D (variant 39) — cadena saltarina de hasta 5 objetivos (< 7b, 3 ticks entre saltos, dmg=9 + slowness 2.5s + r=1.4 intermedios breaksBlocks=false / r=2.2 final)
function triggerTeslaChain(dim, originPos, player) {
  const zoneCheck = isAreaBlockedRespectingArena(dim.id, originPos, 2.0);
  if (zoneCheck.blocked) {
    spawnCombatParticle(dim, "fcx:pc_tesla_arc", originPos, [0.42, 0.96, 1.0]);
    playCombatSound(dim, "fcx.pc.tesla_zap", originPos, { volume: 0.85, pitch: 1.1 });
    if (isValidPlayer(player)) showBlockedActionBar(player, "§cZona protegida: explosión neutralizada");
    return;
  }

  // Preseleccionar la cadena de hasta 5 objetivos unicos < 7.0m (si el primero no existe, descarga en suelo)
  const visited = new Set();
  const chainTargets = [];
  let cursor = { ...originPos };
  for (let hop = 0; hop < 5; hop++) {
    const next = findOwnedWeaponTarget(dim, cursor, 7.0, player, visited);
    if (!next) break;
    visited.add(next.id);
    chainTargets.push(next);
    cursor = { ...next.location };
  }

  if (chainTargets.length === 0) {
    safeDestructiveExplosion(dim, originPos, {
      radius: 2.2,
      damage: 8,
      causesFire: false,
      knockback: 1.0,
      knockbackY: 0.4,
      attacker: player,
      sound: "fcx.pc.tesla_zap",
      teslaArcCount: 3,
      flashCount: 1,
      flashRgb: [0.42, 0.96, 1.0],
    });
    return;
  }

  let prevAnchor = { x: originPos.x, y: originPos.y + 0.6, z: originPos.z };
  chainTargets.forEach((target, hopIdx) => {
    const isLast = hopIdx === chainTargets.length - 1;
    system.runTimeout(() => {
      if (!isValidEntity(target)) return;
      const tPos = { x: target.location.x, y: target.location.y + 0.9, z: target.location.z };
      const g = canApplyExoticEffect(dim, tPos, player, target, { radius: isLast ? 2.2 : 1.4, excludeActor: true });
      if (!g.allowed) return;

      // Trazar arco continuo entre prevAnchor y tPos
      for (let s = 0; s <= 5; s++) {
        const u = s / 5;
        spawnCombatParticle(dim, "fcx:pc_tesla_arc", {
          x: prevAnchor.x + (tPos.x - prevAnchor.x) * u,
          y: prevAnchor.y + (tPos.y - prevAnchor.y) * u + Math.sin(u * Math.PI) * 0.45,
          z: prevAnchor.z + (tPos.z - prevAnchor.z) * u,
        }, [0.42, 0.96, 1.0]);
      }
      prevAnchor = tPos;

      playCombatSound(dim, "fcx.pc.tesla_zap", tPos, { volume: 1.0, pitch: 0.95 + hopIdx * 0.12, maxDistance: 84 });
      try {
        applyLethalDirectHit(target, 9, EntityDamageCause.lightning ?? EntityDamageCause.magic, {
          attacker: player,
          lethalityTier: 2,
          itemId: ITEM_CADENA_TESLA,
          inActiveArena: Boolean(g.inActiveArena),
        });
        target.addEffect("slowness", 50, { amplifier: 1, showParticles: true }); // 2.5s
      } catch (e) {}

      safeDestructiveExplosion(dim, tPos, {
        radius: isLast ? 2.2 : 1.4,
        damage: 0, // daño ya aplicado exactamente (9) por salto
        causesFire: false,
        knockback: 0.85,
        knockbackY: 0.35,
        attacker: player,
        skipBlockExplosion: !isLast,
        sound: "fcx.pc.tesla_zap",
        soundPitch: 1.0 + hopIdx * 0.12,
        teslaArcCount: 2,
        flashCount: 1,
        flashRgb: [0.45, 0.96, 1.0],
        smokeCount: isLast ? 1 : 0,
      });
    }, hopIdx * 3);
  });
}

function launchCadenaTesla(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.8);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 39, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });

  try {
    ent.applyImpulse({ x: dir.x * 0.96, y: Math.max(-0.1, dir.y * 0.86 + 0.24), z: dir.z * 0.96 });
  } catch (e) {}

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const p = ent.location;
    spawnCombatParticle(dim, "fcx:pc_tesla_arc", p, [0.42, 0.96, 1.0]);
    let vel = 1;
    try {
      const v = ent.getVelocity();
      vel = Math.hypot(v.x, v.y, v.z);
    } catch (e) {}

    let hitTarget = false;
    try {
      const near = dim.getEntities({
        location: p,
        maxDistance: 1.4,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
      });
      hitTarget = near.some((e) => e.id !== player.id && !isTamedPet(e));
    } catch (e) {}

    if ((ticks >= 6 && (hitTarget || isSolidAt(dim, { x: p.x, y: p.y - 0.35, z: p.z }) || vel < 0.08)) || ticks >= 60) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}
      triggerTeslaChain(dim, p, player);
    }
  }, 2);
  return true;
}

// 47. Disco Sierra Llameante 3D (variant 40) — MAX 3 activos, altura torso (+1.0b), 24b alcance, 1 rebote en muro, perfora enemigos (dmg=10 + fuego 4s), corta blandos fuera de claims, final r=2.6 dmg=10
function cutSoftBlockIfSafe(dim, pos, actor) {
  try {
    const bx = Math.floor(pos.x);
    const by = Math.floor(pos.y);
    const bz = Math.floor(pos.z);
    const bPos = { x: bx, y: by, z: bz };
    const blk = dim.getBlock(bPos);
    if (!blk || blk.isAir || blk.isLiquid) return false;
    if (!isSoftBreakableBlock(blk.typeId)) return false;
    const guard = canApplyExoticEffect(dim, bPos, actor, null, { radius: 0, kind: "terrain" });
    if (!guard.allowed) return false;
    blk.setType("minecraft:air");
    spawnCombatParticle(dim, "fcx:pc_saw_sparks", { x: bx + 0.5, y: by + 0.5, z: bz + 0.5 }, [1.0, 0.65, 0.18]);
    return true;
  } catch (e) {
    return false;
  }
}

function launchDiscoSierra(player) {
  if (activeSawblades.size >= MAX_ACTIVE_SAWBLADES) {
    player.onScreenDisplay.setActionBar(`§cLímite global de ${MAX_ACTIVE_SAWBLADES} Discos Sierra activos.`);
    return false;
  }
  const pLoc = player.location;
  const dir = player.getViewDirection();
  const hLen = Math.max(0.01, Math.hypot(dir.x, dir.z));
  let vx = dir.x / hLen;
  let vz = dir.z / hLen;
  let vy = Math.max(-0.22, Math.min(0.22, dir.y * 0.45));
  const norm = Math.max(0.01, Math.hypot(vx, vy, vz));
  vx /= norm;
  vy /= norm;
  vz /= norm;

  const dim = player.dimension;
  let cur = { x: pLoc.x + vx * 1.1, y: pLoc.y + 1.0, z: pLoc.z + vz * 1.1 };
  const ent = spawnPropEntity(dim, cur, 40, "fcx:mode_projectile", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const sawId = `saw_${nextSeqId++}`;
  const state = { id: sawId, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activeSawblades.set(sawId, state);

  playCombatSound(dim, "fcx.pc.sawblade_whir", cur, { volume: 1.0, pitch: 1.05, maxDistance: 80 });

  const stepSpeed = 0.85;
  const maxSteps = Math.ceil(24 / stepSpeed); // ~24 bloques
  let step = 0;
  let bounced = false;
  const recentHitTick = new Map();

  const iv = system.runInterval(() => {
    step++;
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activeSawblades.delete(sawId);
      return;
    }

    const next = { x: cur.x + vx * stepSpeed, y: cur.y + vy * stepSpeed, z: cur.z + vz * stepSpeed };

    // Cortar bloques blandos en su trayectoria (solo wilderness/claims permitidos)
    cutSoftBlockIfSafe(dim, next, player);
    cutSoftBlockIfSafe(dim, { x: next.x, y: next.y + 0.5, z: next.z }, player);

    // Verificar muro solido no blando
    if (isSolidAt(dim, next)) {
      const zoneChk = isAreaBlockedRespectingArena(dim.id, next, 0.5);
      if (zoneChk.blocked || bounced) {
        if (zoneChk.blocked && isValidPlayer(player)) showBlockedActionBar(player, "§cZona protegida: explosión neutralizada");
        system.clearRun(iv);
        activeSawblades.delete(sawId);
        try { ent.remove(); } catch (e) {}
        safeDestructiveExplosion(dim, cur, {
          radius: 2.6,
          damage: 10,
          causesFire: true,
          fireDuration: 4,
          knockback: 1.3,
          knockbackY: 0.45,
          attacker: player,
          sound: "fcx.pc.combat_nuke",
          flashCount: 2,
          flashRgb: [1.0, 0.58, 0.16],
          sparkCount: 3,
          smokeCount: 1,
        });
        return;
      }
      // 1 rebote limpio contra pared solida
      bounced = true;
      const hitX = isSolidAt(dim, { x: next.x, y: cur.y, z: cur.z });
      const hitZ = isSolidAt(dim, { x: cur.x, y: cur.y, z: next.z });
      const hitY = isSolidAt(dim, { x: cur.x, y: next.y, z: cur.z });
      if (hitX) vx = -vx;
      if (hitZ) vz = -vz;
      if (hitY) vy = -vy;
      if (!hitX && !hitZ && !hitY) { vx = -vx; vz = -vz; }
      playCombatSound(dim, "fcx.pc.sawblade_whir", cur, { volume: 0.95, pitch: 1.25 });
      spawnCombatParticle(dim, "fcx:pc_saw_sparks", cur, [1.0, 0.72, 0.22]);
    } else {
      cur = next;
    }

    try { ent.teleport(cur); } catch (e) {}
    if (step % 2 === 0) {
      spawnCombatParticle(dim, "fcx:pc_saw_sparks", cur, [1.0, 0.60, 0.14]);
    }
    if (step === 16) {
      playCombatSound(dim, "fcx.pc.sawblade_whir", cur, { volume: 0.85, pitch: 0.95 });
    }

    // Atravesar multiples enemigos aplicando 10 dmg + fuego 4s + empujon lateral
    try {
      const hits = dim.getEntities({
        location: cur,
        maxDistance: 1.65,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
      });
      for (const h of hits) {
        if (!isValidEntity(h) || h.id === player.id) continue;
        const lastHit = recentHitTick.get(h.id) ?? -99;
        if (step - lastHit < 8) continue;
        const g = canApplyExoticEffect(dim, cur, player, h, { excludeActor: true });
        if (!g.allowed) continue;
        recentHitTick.set(h.id, step);
        try {
          applyLethalDirectHit(h, 10, EntityDamageCause.entityAttack, {
            attacker: player,
            lethalityTier: 2,
            itemId: ITEM_DISCO_SIERRA,
            inActiveArena: Boolean(g.inActiveArena),
          });
          h.setOnFire(4, true);
          applySafeKnockback(h, { x: cur.x - vz, y: cur.y, z: cur.z + vx }, 1.05, 0.35);
          spawnCombatParticle(dim, "fcx:pc_saw_sparks", h.location, [1.0, 0.75, 0.20]);
        } catch (e) {}
      }
    } catch (e) {}

    if (step >= maxSteps) {
      system.clearRun(iv);
      activeSawblades.delete(sawId);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, cur, {
        radius: 2.6,
        damage: 10,
        causesFire: true,
        fireDuration: 4,
        knockback: 1.3,
        knockbackY: 0.45,
        attacker: player,
        sound: "fcx.pc.combat_nuke",
        flashCount: 2,
        flashRgb: [1.0, 0.58, 0.16],
        sparkCount: 3,
        smokeCount: 1,
      });
    }
  }, 1);
  return true;
}

// 48. Nucleo Ventisca Glacial 3D (variant 41) — MAX 1 activo, r=7.0 6.0s, c/15 ticks slowness amp=2 + 3 dmg gelido + congela hasta 4 bloques agua/nieve, cierre r=3.4 dmg=14
function freezeBlizzardSurfaceBlocks(dim, center, actor, maxChanges = 4, radius = 7.0) {
  if (!isBlockBreakEnabled() && !evaluateArenaExplosion(dim.id, center, radius).inActiveArena) return;
  let changed = 0;
  for (let attempt = 0; attempt < 22 && changed < maxChanges; attempt++) {
    const ang = Math.random() * Math.PI * 2;
    const r = Math.random() * radius;
    const bx = Math.floor(center.x + Math.cos(ang) * r);
    const bz = Math.floor(center.z + Math.sin(ang) * r);
    const baseY = Math.floor(center.y);
    for (let dy = 2; dy >= -2; dy--) {
      const by = baseY + dy;
      const bPos = { x: bx, y: by, z: bz };
      if (!canApplyExoticEffect(dim, bPos, actor, null, { radius: 0, kind: "terrain" }).allowed) continue;
      try {
        const blk = dim.getBlock(bPos);
        if (!blk) continue;
        if (blk.typeId === "minecraft:water" || blk.typeId === "minecraft:flowing_water") {
          blk.setType("minecraft:frosted_ice");
          changed++;
          break;
        }
        const below = dim.getBlock({ x: bx, y: by - 1, z: bz });
        if (blk.isAir && below && !below.isAir && !below.isLiquid && below.typeId !== "minecraft:snow_layer" && below.typeId !== "minecraft:fire") {
          blk.setType("minecraft:snow_layer");
          changed++;
          break;
        }
      } catch (e) {}
    }
  }
}

function launchVentiscaGlacial(player) {
  if (activeBlizzards.size >= MAX_ACTIVE_BLIZZARDS) {
    player.onScreenDisplay.setActionBar("§bYa hay una Ventisca Glacial activa en el servidor.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.8);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 41, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const blizId = `bliz_${nextSeqId++}`;
  const state = { id: blizId, entityId: ent.id, startedAt: Date.now(), cancelled: false };
  activeBlizzards.set(blizId, state);

  try {
    ent.applyImpulse({ x: dir.x * 0.92, y: Math.max(-0.1, dir.y * 0.84 + 0.24), z: dir.z * 0.92 });
  } catch (e) {}

  let ticks = 0;
  let deployed = false;
  let stormTicks = 0;
  let center = null;
  let warnedProtected = false;

  const iv = system.runInterval(() => {
    ticks += 3;
    if (state.cancelled || !isValidEntity(ent)) {
      system.clearRun(iv);
      activeBlizzards.delete(blizId);
      return;
    }

    if (!deployed) {
      const p = ent.location;
      let velY = 0;
      try { velY = Math.abs(ent.getVelocity().y); } catch (e) {}
      if (ticks < 36 && !(ticks >= 9 && (isSolidAt(dim, { x: p.x, y: p.y - 0.35, z: p.z }) || velY < 0.04))) {
        spawnCombatParticle(dim, "fcx:pc_cryo_shards", p, [0.55, 0.94, 1.0]);
        return;
      }
      deployed = true;
      center = { x: p.x, y: p.y + 0.8, z: p.z };
      try {
        ent.triggerEvent("fcx:mode_projectile");
        ent.teleport(center);
        ent.nameTag = "§b§l❄ VENTISCA GLACIAL §f6.0s";
      } catch (e) {}
      playCombatSound(dim, "fcx.pc.cryo_shatter", center, { volume: 1.0, pitch: 0.92, maxDistance: 84 });
      return;
    }

    stormTicks += 3;
    try { ent.nameTag = `§b§l❄ VENTISCA GLACIAL §f${Math.max(0, (120 - stormTicks) / 20).toFixed(1)}s`; } catch (e) {}

    // Particulas giratorias en radio 7.0
    for (let s = 0; s < 2; s++) {
      const a = stormTicks * 0.28 + s * Math.PI;
      const r = 2.0 + ((stormTicks + s * 15) % 45) * 0.11;
      spawnCombatParticle(dim, "fcx:pc_blizzard_gust", {
        x: center.x + Math.cos(a) * r,
        y: center.y + Math.sin(stormTicks * 0.15 + s) * 1.1,
        z: center.z + Math.sin(a) * r,
      }, [0.62, 0.95, 1.0]);
    }
    if (stormTicks % 9 === 0) {
      spawnCombatParticle(dim, "fcx:pc_cryo_shards", center, [0.46, 0.94, 1.0]);
    }

    // Cada 15 ticks (3 * 5 = 15): slowness amp 2 + 3 dmg gelido + hasta 4 bloques agua/nieve
    if (stormTicks % 15 === 0) {
      playCombatSound(dim, "fcx.pc.cryo_shatter", center, { volume: 0.72, pitch: 1.18, maxDistance: 72 });
      freezeBlizzardSurfaceBlocks(dim, center, player, 4, 7.0);
      try {
        const near = dim.getEntities({
          location: center,
          maxDistance: 7.0,
          excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
        });
        for (const t of near) {
          const g = canApplyExoticEffect(dim, center, player, t, { excludeActor: true });
          if (!g.allowed) {
            if (!warnedProtected && (g.reason === "spawn" || g.reason === "safezone" || g.reason === "claim")) {
              warnedProtected = true;
              showBlockedActionBar(player, "§cZona protegida: explosión neutralizada");
            }
            continue;
          }
          try {
            t.addEffect("slowness", 60, { amplifier: 2, showParticles: true }); // 3s
            applyLethalDirectHit(t, 3, EntityDamageCause.freezing ?? EntityDamageCause.magic, {
              attacker: player,
              lethalityTier: 3,
              itemId: ITEM_VENTISCA_GLACIAL,
              inActiveArena: Boolean(g.inActiveArena),
            });
          } catch (e) {}
        }
      } catch (e) {}
    }

    if (stormTicks >= 120) { // 6.0s cierre glacial
      system.clearRun(iv);
      activeBlizzards.delete(blizId);
      try { ent.remove(); } catch (e) {}
      safeDestructiveExplosion(dim, center, {
        radius: 3.4,
        damage: 14,
        lethalityTier: 3,
        itemId: ITEM_VENTISCA_GLACIAL,
        causesFire: false,
        knockback: 1.5,
        knockbackY: 0.65,
        attacker: player,
        sound: "fcx.pc.cryo_shatter",
        cryoCount: 3,
        shockRingCount: 2,
        shockRgb: [0.55, 0.94, 1.0],
        smokeCount: 1,
      });
    }
  }, 3);
  return true;
}

// 49. Canon Fiesta Confeti 3D (variant 42) — nube confeti arcoiris (r=5.5, nausea 4s + brinco divertido) -> 1.5s despues 5 petardos sorpresa en circulo (r=1.9 dmg=8)
function launchFiestaConfeti(player) {
  if (activeProjectiles.size >= MAX_ACTIVE_COMBAT_PROJECTILES) {
    player.onScreenDisplay.setActionBar("§eDemasiados proyectiles activos en el mundo.");
    return false;
  }
  const { origin, dir } = getLaunchOriginAndDir(player, 0.8);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, origin, 42, "fcx:mode_thrown", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  const pid = `proj_${nextSeqId++}`;
  activeProjectiles.set(pid, { entityId: ent.id, startedAt: Date.now() });

  try {
    ent.applyImpulse({ x: dir.x * 0.90, y: Math.max(-0.1, dir.y * 0.82 + 0.24), z: dir.z * 0.90 });
  } catch (e) {}

  let ticks = 0;
  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      return;
    }
    const p = ent.location;
    let vel = 1;
    try {
      const v = ent.getVelocity();
      vel = Math.hypot(v.x, v.y, v.z);
    } catch (e) {}

    if ((ticks >= 6 && (isSolidAt(dim, { x: p.x, y: p.y - 0.35, z: p.z }) || vel < 0.08)) || ticks >= 50) {
      system.clearRun(iv);
      activeProjectiles.delete(pid);
      try { ent.remove(); } catch (e) {}

      // Fase 1: Explosion festiva inocente de confeti + nausea 4s + brinco divertido
      playCombatSound(dim, "fcx.pc.party_horn_boom", p, { volume: 1.0, pitch: 1.0, maxDistance: 84 });
      const rainbow = [[0.98, 0.22, 0.64], [0.24, 0.92, 1.0], [1.0, 0.86, 0.22], [0.46, 0.96, 0.28]];
      for (let c = 0; c < rainbow.length; c++) {
        spawnCombatParticle(dim, "fcx:pc_confetti_burst", { x: p.x, y: p.y + 0.7, z: p.z }, rainbow[c]);
      }

      const zoneCheck = isAreaBlockedRespectingArena(dim.id, p, 3.0);
      if (!zoneCheck.blocked) {
        try {
          const near = dim.getEntities({
            location: p,
            maxDistance: 5.5,
            excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
          });
          for (const t of near) {
            const g = canApplyExoticEffect(dim, p, player, t, { excludeActor: true });
            if (!g.allowed) continue;
            try {
              t.addEffect("nausea", 80, { amplifier: 0, showParticles: true }); // 4s
              applySafeKnockback(t, p, 0.28, 0.82);
            } catch (e) {}
          }
        } catch (e) {}
      } else if (isValidPlayer(player)) {
        showBlockedActionBar(player, "§cZona protegida: explosión neutralizada");
      }

      // Fase 2: 1.5s (30 ticks) despues -> 5 petardos sorpresa ocultos en circulo
      system.runTimeout(() => {
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          const bPos = { x: p.x + Math.cos(a) * 3.0, y: p.y + 0.35, z: p.z + Math.sin(a) * 3.0 };
          system.runTimeout(() => {
            spawnCombatParticle(dim, "fcx:pc_confetti_burst", bPos, rainbow[k % rainbow.length]);
            safeDestructiveExplosion(dim, bPos, {
              radius: 1.9,
              damage: 8,
              lethalityTier: 1,
              itemId: ITEM_FIESTA_CONFETI,
              causesFire: false,
              knockback: 1.25,
              knockbackY: 0.55,
              attacker: isValidPlayer(player) ? player : undefined,
              sound: "fcx.pc.cluster_crack",
              soundPitch: 1.05 + k * 0.08,
              flashCount: 1,
              flashRgb: rainbow[k % rainbow.length],
              sparkCount: 2,
              smokeCount: 1,
            });
          }, k * 2);
        }
      }, 30);
    }
  }, 2);
  return true;
}

// 50. Bateria Armagedon · 500 Tiros 3D (variant 43) — comparte MAX_ACTIVE_CHAOS_CAKES = 1, anuncio r=128, mecha 5.0s, 75s en 6 actos = 500 tiros exactos
function launchBateriaArmagedon(player) {
  if (activeChaosCakes.size >= MAX_ACTIVE_CHAOS_CAKES) {
    player.onScreenDisplay.setActionBar("§4Ya hay una Súper Batería activa en el servidor.");
    return false;
  }
  const place = getPlacementPosInFront(player, 2.6);
  const dim = player.dimension;
  const ent = spawnPropEntity(dim, { x: place.x, y: place.y, z: place.z }, 43, "fcx:mode_static", "fcx:state_lit", player.getRotation().y);
  if (!ent) return false;

  activeChaosCakes.set(ent.id, { entityId: ent.id, startedAt: Date.now(), expiresAt: Date.now() + 100000 });

  // Anuncio en radio 128 bloques
  try {
    const nearby = dim.getPlayers({ location: place, maxDistance: 128 });
    for (const p of nearby) {
      if (isValidPlayer(p)) p.sendMessage("§4§l☄ ¡BATERÍA ARMAGEDÓN (500 TIROS) ACTIVADA! §c¡SÁLVESE QUIEN PUEDA!");
    }
  } catch (e) {}

  playCombatSound(dim, "fcx.pc.barrel_fuse", place, { volume: 1.0, pitch: 0.65, maxDistance: 108 });

  let ticks = 0;
  let shotsFired = 0; // 496 tiros secuenciales + 4 mega-explosiones orbitales = 500 exactos
  let shotAcc = 0;
  let chronoTriggered = false;
  let finalMegaCount = 0;

  const iv = system.runInterval(() => {
    ticks += 2;
    if (!isValidEntity(ent)) {
      system.clearRun(iv);
      activeChaosCakes.delete(ent.id);
      return;
    }
    const base = ent.location;

    // Mecha 5.0s (100 ticks)
    if (ticks < 100) {
      const rem = ((100 - ticks) / 20).toFixed(1);
      try { ent.nameTag = `§4§l☄ ARMAGEDÓN §f[0/500] • Mecha ${rem}s`; } catch (e) {}
      if (ticks % 4 === 0) {
        spawnCombatParticle(dim, "fcx:pc_plasma_orb", { x: base.x, y: base.y + 1.55, z: base.z }, [0.32, 0.96, 1.0]);
        spawnCombatParticle(dim, "fcx:pc_portal_rift", { x: base.x, y: base.y + 1.65, z: base.z }, [0.96, 0.24, 0.92]);
      }
      return;
    }

    if (ticks === 100) {
      try { ent.triggerEvent("fcx:state_fire"); } catch (e) {}
      playCombatSound(dim, "fcx.pc.orbital_charge", base, { volume: 1.0, pitch: 0.96, maxDistance: 112 });
    }

    const fireTicks = ticks - 100; // 0..1500 (75s)

    // Fase 1..6 (496 tiros suaves sobre 720 steps = 1440 ticks / 72.0s)
    if (shotsFired < 496 && fireTicks <= 1444) {
      shotAcc += 496 / 720;
      const toFire = Math.min(496 - shotsFired, Math.floor(shotAcc + 1e-6));
      if (toFire > 0) shotAcc -= toFire;

      for (let f = 0; f < toFire; f++) {
        shotsFired++;
        const actRoman =
          shotsFired <= 90 ? "Acto I" :
          shotsFired <= 175 ? "Acto II" :
          shotsFired <= 255 ? "Acto III" :
          shotsFired <= 340 ? "Acto IV" :
          shotsFired <= 420 ? "Acto V" : "Acto VI";
        try { ent.nameTag = `§4§l☄ ARMAGEDÓN §f[${shotsFired}/500] • ${actRoman}`; } catch (e) {}

        const ang = Math.random() * Math.PI * 2;
        const dist = shotsFired <= 175 ? (8 + Math.random() * 16) : (6 + Math.random() * 19);
        const targetPos = { x: base.x + Math.cos(ang) * dist, y: base.y, z: base.z + Math.sin(ang) * dist };
        try {
          const top = dim.getTopmostBlock({ x: Math.floor(targetPos.x), z: Math.floor(targetPos.z) });
          if (top && Math.abs(top.y - base.y) <= 14) targetPos.y = top.y + 1.0;
        } catch (e) {}

        if (shotsFired <= 90) {
          // Acto I (90): espirales cineticas neon + discos incendiarios en abanico
          const rgb = shotsFired % 2 === 0 ? [0.24, 0.96, 1.0] : [1.0, 0.28, 0.88];
          if (shotsFired % 10 === 1) {
            playCombatSound(dim, shotsFired % 20 === 1 ? "fcx.pc.wheel_whirl" : "fcx.pc.sawblade_whir", base, { volume: 0.78, pitch: 1.05, maxDistance: 96 });
          }
          spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.55, z: base.z }, targetPos, player, 1.9, 7, shotsFired % 3 === 0, false, {
            totalTicks: 18,
            arcPeak: 6.5,
            trailParticle: shotsFired % 2 === 0 ? "fcx:pc_helix_spark" : "fcx:pc_saw_sparks",
            trailRgb: rgb,
            sparkRgb: rgb,
            sound: "fcx.pc.rocket_whoosh",
          });
        } else if (shotsFired <= 175) {
          // Acto II (85): salvas de plasma rebotante y micro-enjambres en anillo 8-24b
          const rgb = shotsFired % 2 === 0 ? [0.46, 1.0, 0.36] : [1.0, 0.86, 0.22];
          if (shotsFired % 12 === 1) {
            playCombatSound(dim, "fcx.pc.swarm_whine", base, { volume: 0.76, pitch: 1.05, maxDistance: 96 });
          }
          spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.55, z: base.z }, targetPos, player, 2.0, 8, false, false, {
            totalTicks: 19,
            arcPeak: 7.2,
            trailParticle: "fcx:pc_plasma_orb",
            trailRgb: rgb,
            sparkRgb: rgb,
            sound: "fcx.pc.plasma_bounce",
          });
        } else if (shotsFired <= 255) {
          // Acto III (80): oleada elemental alternando Tesla seguros y ventisca glacial
          const isIce = shotsFired % 2 === 0;
          if (!isIce && (shotsFired - 175) % 10 === 1) {
            spawnProtectedLightningBolt(dim, targetPos, player);
          } else if (isIce && (shotsFired - 175) % 10 === 6) {
            playCombatSound(dim, "fcx.pc.cryo_shatter", base, { volume: 0.8, pitch: 1.08, maxDistance: 96 });
          }
          spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.55, z: base.z }, targetPos, player, 2.1, 8, false, false, {
            totalTicks: 18,
            arcPeak: 7.0,
            trailParticle: isIce ? "fcx:pc_blizzard_gust" : "fcx:pc_tesla_arc",
            trailRgb: isIce ? [0.62, 0.95, 1.0] : [0.42, 0.96, 1.0],
            sparkRgb: isIce ? [0.80, 0.98, 1.0] : [0.45, 0.96, 1.0],
            slownessTicks: isIce ? 40 : 0,
            slownessAmp: 1,
            sound: isIce ? "fcx.pc.cryo_shatter" : "fcx.pc.tesla_zap",
          });
        } else if (shotsFired <= 340) {
          // Acto IV (85): bombardeo meteoritos diagonales y geiseres magma
          if ((shotsFired - 255) % 12 === 1) {
            playCombatSound(dim, "fcx.pc.seismic_quake", base, { volume: 0.85, pitch: 0.95, maxDistance: 96 });
          }
          spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.55, z: base.z }, targetPos, player, 2.4, 10, true, true, {
            totalTicks: 21,
            arcPeak: 9.0,
            trailParticle: "fcx:pc_meteor_trail",
            trailRgb: [1.0, 0.42, 0.12],
            sparkRgb: [1.0, 0.72, 0.22],
            knockback: 1.4,
            knockbackY: 0.75,
            sound: "fcx.pc.napalm_ignite",
          });
        } else if (shotsFired <= 420) {
          // Acto V (80): caos dimensional (portal rift, confeti trampa, antigravedad)
          const pickMode = shotsFired % 3;
          if (pickMode === 0 && (shotsFired - 340) % 12 === 0) {
            playCombatSound(dim, "fcx.pc.portal_warp", base, { volume: 0.82, pitch: 1.08, maxDistance: 96 });
          }
          if (pickMode === 1 && (shotsFired - 340) % 12 === 4) {
            playCombatSound(dim, "fcx.pc.party_horn_boom", base, { volume: 0.82, pitch: 1.12, maxDistance: 96 });
          }
          if (pickMode === 2 && (shotsFired - 340) % 15 === 2) {
            try {
              const near = dim.getEntities({
                location: base,
                maxDistance: 12,
                excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
              });
              for (const t of near) {
                const g = canApplyExoticEffect(dim, base, player, t, { excludeActor: true });
                if (g.allowed) t.addEffect("levitation", 28, { amplifier: 3, showParticles: true });
              }
            } catch (e) {}
          }
          const trailP = pickMode === 0 ? "fcx:pc_portal_rift" : (pickMode === 1 ? "fcx:pc_confetti_burst" : "fcx:pc_plasma_orb");
          const trRgb = pickMode === 0 ? [0.88, 0.28, 1.0] : (pickMode === 1 ? [1.0, 0.36, 0.80] : [0.34, 0.96, 0.82]);
          spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.55, z: base.z }, targetPos, player, 2.2, 9, false, false, {
            totalTicks: 19,
            arcPeak: 7.8,
            trailParticle: trailP,
            trailRgb: trRgb,
            sparkRgb: trRgb,
            shockRingCount: pickMode === 2 ? 1 : 0,
            shockRgb: trRgb,
            sound: pickMode === 1 ? "fcx.pc.pinata_burst" : "fcx.pc.plasma_bounce",
          });
        } else {
          // Acto VI (primeros 76 tiros de 421..496): bombardeo final mixto
          spawnArtilleryShell(dim, { x: base.x, y: base.y + 1.55, z: base.z }, targetPos, player, 2.5, 11, true, true, {
            totalTicks: 18,
            arcPeak: 8.5,
            trailParticle: shotsFired % 2 === 0 ? "fcx:pc_meteor_trail" : "fcx:pc_portal_rift",
            trailRgb: shotsFired % 2 === 0 ? [1.0, 0.38, 0.14] : [0.95, 0.35, 1.0],
            sound: "fcx.pc.cluster_crack",
          });
        }
      }
    }

    // Pausa Crono de 2.0s (fireTicks = 1440..1480) + Doble Singularidad aerea
    if (fireTicks >= 1440 && fireTicks < 1480) {
      if (!chronoTriggered) {
        chronoTriggered = true;
        playCombatSound(dim, "fcx.pc.chrono_tick", base, { volume: 1.0, pitch: 0.95, maxDistance: 112 });
        try {
          const near = dim.getEntities({
            location: base,
            maxDistance: 14,
            excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
          });
          for (const t of near) {
            const g = canApplyExoticEffect(dim, base, player, t, { excludeActor: true });
            if (g.allowed) {
              t.addEffect("slowness", 38, { amplifier: 4, showParticles: true });
              t.addEffect("mining_fatigue", 38, { amplifier: 2, showParticles: true });
            }
          }
        } catch (e) {}
      }
      try { ent.nameTag = `§e§l⏳ ARMAGEDÓN CRONO §f[${shotsFired}/500] • Acto VI`; } catch (e) {}
      if (fireTicks % 4 === 0) {
        spawnCombatParticle(dim, "fcx:pc_chrono_spark", { x: base.x + (Math.random() - 0.5) * 6, y: base.y + 2.2, z: base.z + (Math.random() - 0.5) * 6 }, [1.0, 0.86, 0.24]);
        spawnCombatParticle(dim, "fcx:pc_void_vortex", { x: base.x - 4.5, y: base.y + 6.5, z: base.z }, [0.88, 0.24, 1.0]);
        spawnCombatParticle(dim, "fcx:pc_void_vortex", { x: base.x + 4.5, y: base.y + 6.5, z: base.z }, [0.36, 0.94, 1.0]);
      }
      return;
    }

    // Apocalipsis Final (fireTicks = 1480..1500): Doble Singularidad + Rayo Orbital Final -> 4 mega-explosiones (497..500)
    if (fireTicks >= 1480 && finalMegaCount < 4 && fireTicks >= 1480 + finalMegaCount * 6) {
      finalMegaCount++;
      shotsFired = 496 + finalMegaCount;
      try { ent.nameTag = `§4§l☄ ARMAGEDÓN FINAL §f[${shotsFired}/500] • Acto VI`; } catch (e) {}

      if (finalMegaCount === 1) {
        playCombatSound(dim, "fcx.pc.orbital_charge", base, { volume: 1.0, pitch: 0.88, maxDistance: 120 });
      }
      const fAng = ((finalMegaCount - 1) / 4) * Math.PI * 2;
      const fDist = finalMegaCount === 4 ? 0.0 : 9.5;
      const fPos = { x: base.x + Math.cos(fAng) * fDist, y: base.y + 1.0, z: base.z + Math.sin(fAng) * fDist };
      for (let h = 0; h <= 40; h += 6) {
        spawnCombatParticle(dim, "fcx:pc_orbital_beam", { x: fPos.x, y: fPos.y + h, z: fPos.z }, [0.95, 0.82, 1.0]);
      }
      safeDestructiveExplosion(dim, fPos, {
        radius: 5.5,
        damage: 20,
        lethalityTier: 4,
        itemId: ITEM_BATERIA_ARMAGEDON,
        causesFire: true,
        fireDuration: 6,
        knockback: 2.3,
        knockbackY: 0.95,
        attacker: player,
        sound: finalMegaCount === 4 ? "fcx.pc.void_implode" : "fcx.pc.combat_nuke",
        flashCount: 3,
        flashRgb: [1.0, 0.48, 0.92],
        orbitalBeamCount: 4,
        shockRingCount: 2,
        shockRgb: [0.55, 0.96, 1.0],
        smokeCount: 3,
      });
    }

    if (finalMegaCount >= 4 && fireTicks >= 1500) {
      system.clearRun(iv);
      activeChaosCakes.delete(ent.id);
      try { ent.remove(); } catch (e) {}
    }
  }, 2);
  return true;
}

// === DISPATCHER DE USO DE LOS 50 ÍTEMS ===

const CONSUMABLE_THROW_ITEMS = new Set([
  ITEM_CARA_DIABLO,
  ITEM_GARRA_TIGRE,
  ITEM_BOMBA_NAPALM,
  ITEM_MINA_CEBOLLON,
  ITEM_VELA_BELICA,
  ITEM_BUSCAPIES_CAZADOR,
  ITEM_BARRIL_POLVORA,
  ITEM_MANOJO_DINAMITA,
  ITEM_MORTERO_ARTILLERIA,
  ITEM_BATERIA_CAOS,
  ITEM_BOMBA_CEGADORA,
  ITEM_GRANADA_CRIOGENICA,
  ITEM_BOMBA_IMPULSO,
  ITEM_TORPEDO_AGUA,
  ITEM_CARGA_C4,
  ITEM_TALADRO_TUNEL,
  ITEM_TORITO_INFERNAL,
  ITEM_LLUVIA_COHETES,
  ITEM_BATERIA_APOCALIPSIS,
  ITEM_BOMBA_SINGULARIDAD,
  ITEM_COHETE_TORMENTA,
  ITEM_BOMBA_SISMICA,
  ITEM_TORNADO_FUEGO,
  ITEM_RAYO_ORBITAL,
  ITEM_BOMBA_ANTIGRAVEDAD,
  ITEM_GEISER_MAGMA,
  ITEM_ESFERA_PLASMA,
  ITEM_ENJAMBRE_COHETES,
  ITEM_BATERIA_SUPERNOVA,
  ITEM_RUEDA_CATALINA,
  ITEM_DRAGON_FUEGO,
  ITEM_PRISMA_LASER,
  ITEM_COHETE_HELICE,
  ITEM_BOMBA_TOXICA,
  ITEM_LLUVIA_METEOROS,
  ITEM_MINA_CATAPULTA,
  ITEM_BOMBA_DOMINO,
  ITEM_BOMBA_CRONO,
  ITEM_DRON_KAMIKAZE,
  ITEM_BOMBA_PORTAL,
  ITEM_TORRETA_PIROTECNICA,
  ITEM_PINATA_EXPLOSIVA,
  ITEM_CADENA_TESLA,
  ITEM_DISCO_SIERRA,
  ITEM_VENTISCA_GLACIAL,
  ITEM_FIESTA_CONFETI,
  ITEM_BATERIA_ARMAGEDON,
]);

function handlePyroItemUse(player, item) {
  const id = item.typeId;
  if (!ALL_PYRO_ITEM_SET.has(id)) return;
  if (useLocks.has(player.id)) return;
  useLocks.add(player.id);

  try {
    if (!checkCooldown(player, id)) return;

    let consumeTx = null;
    if (CONSUMABLE_THROW_ITEMS.has(id)) {
      consumeTx = consumeOneFromSelectedSlot(player, id);
      if (!consumeTx) {
        clearCooldown(player, id);
        return;
      }
    }

    let ok = false;
    if (id === ITEM_CARA_DIABLO) ok = launchCaraDiablo(player);
    else if (id === ITEM_GARRA_TIGRE) ok = launchGarraTigre(player);
    else if (id === ITEM_BOMBA_NAPALM) ok = launchBombaNapalm(player);
    else if (id === ITEM_MINA_CEBOLLON) ok = placeMinaCebollon(player);
    else if (id === ITEM_BAZUCA_COHETE) ok = fireBazucaCohete(player);
    else if (id === ITEM_TRABUCO_CHISPAS) ok = fireTrabucoChispas(player);
    else if (id === ITEM_VELA_BELICA) ok = launchVelaBelica(player);
    else if (id === ITEM_BUSCAPIES_CAZADOR) ok = launchBuscapiesCazador(player);
    else if (id === ITEM_BARRIL_POLVORA) ok = placeBarrilPolvora(player);
    else if (id === ITEM_MANOJO_DINAMITA) ok = launchManojoDinamita(player);
    else if (id === ITEM_MORTERO_ARTILLERIA) ok = launchMorteroArtilleria(player);
    else if (id === ITEM_BATERIA_CAOS) ok = launchBateriaCaos(player);
    else if (id === ITEM_BOMBA_CEGADORA) ok = launchBombaCegadora(player);
    else if (id === ITEM_GRANADA_CRIOGENICA) ok = launchGranadaCriogenica(player);
    else if (id === ITEM_BOMBA_IMPULSO) ok = launchBombaImpulso(player);
    else if (id === ITEM_TORPEDO_AGUA) ok = launchTorpedoAgua(player);
    else if (id === ITEM_CARGA_C4) ok = placeCargaC4(player);
    else if (id === ITEM_DETONADOR_REMOTO) ok = useDetonadorRemoto(player);
    else if (id === ITEM_TALADRO_TUNEL) ok = fireTaladroTunel(player);
    else if (id === ITEM_TORITO_INFERNAL) ok = launchToritoInfernal(player);
    else if (id === ITEM_LLUVIA_COHETES) ok = launchLluviaCohetes(player);
    else if (id === ITEM_BATERIA_APOCALIPSIS) ok = launchBateriaApocalipsis(player);
    else if (id === ITEM_BOMBA_SINGULARIDAD) ok = launchBombaSingularidad(player);
    else if (id === ITEM_COHETE_TORMENTA) ok = launchCoheteTormenta(player);
    else if (id === ITEM_BOMBA_SISMICA) ok = launchBombaSismica(player);
    else if (id === ITEM_TORNADO_FUEGO) ok = launchTornadoFuego(player);
    else if (id === ITEM_RAYO_ORBITAL) ok = launchRayoOrbital(player);
    else if (id === ITEM_BOMBA_ANTIGRAVEDAD) ok = launchBombaAntigravedad(player);
    else if (id === ITEM_GEISER_MAGMA) ok = launchGeiserMagma(player);
    else if (id === ITEM_ESFERA_PLASMA) ok = launchEsferaPlasma(player);
    else if (id === ITEM_ENJAMBRE_COHETES) ok = launchEnjambreCohetes(player);
    else if (id === ITEM_BATERIA_SUPERNOVA) ok = launchBateriaSupernova(player);
    else if (id === ITEM_RUEDA_CATALINA) ok = launchRuedaCatalina(player);
    else if (id === ITEM_DRAGON_FUEGO) ok = launchDragonFuego(player);
    else if (id === ITEM_PRISMA_LASER) ok = launchPrismaLaser(player);
    else if (id === ITEM_COHETE_HELICE) ok = launchCoheteHelice(player);
    else if (id === ITEM_BOMBA_TOXICA) ok = launchBombaToxica(player);
    else if (id === ITEM_LLUVIA_METEOROS) ok = launchLluviaMeteoros(player);
    else if (id === ITEM_MINA_CATAPULTA) ok = placeMinaCatapulta(player);
    else if (id === ITEM_BOMBA_DOMINO) ok = launchBombaDomino(player);
    else if (id === ITEM_BOMBA_CRONO) ok = launchBombaCrono(player);
    else if (id === ITEM_DRON_KAMIKAZE) ok = launchDronKamikaze(player);
    else if (id === ITEM_BOMBA_PORTAL) ok = launchBombaPortal(player);
    else if (id === ITEM_TORRETA_PIROTECNICA) ok = placeTorretaPirotecnica(player);
    else if (id === ITEM_PINATA_EXPLOSIVA) ok = launchPinataExplosiva(player);
    else if (id === ITEM_CADENA_TESLA) ok = launchCadenaTesla(player);
    else if (id === ITEM_DISCO_SIERRA) ok = launchDiscoSierra(player);
    else if (id === ITEM_VENTISCA_GLACIAL) ok = launchVentiscaGlacial(player);
    else if (id === ITEM_FIESTA_CONFETI) ok = launchFiestaConfeti(player);
    else if (id === ITEM_BATERIA_ARMAGEDON) ok = launchBateriaArmagedon(player);

    if (!ok) {
      if (consumeTx) consumeTx.rollback();
      clearCooldown(player, id);
    }
  } catch (e) {
    ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "handlePyroItemUse", category: "runtime" });
  } finally {
    system.runTimeout(() => useLocks.delete(player.id), 4);
  }
}

world.afterEvents.itemUse.subscribe((event) => {
  try {
    const player = event?.source;
    const item = event?.itemStack;
    if (!isValidPlayer(player) || !item) return;
    if (!ALL_PYRO_ITEM_SET.has(item.typeId)) return;
    handlePyroItemUse(player, item);
  } catch (e) {
    ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "itemUse", category: "runtime" });
  }
});

// === TRIGGERS DE BARRILES Y CARGAS C4 (GOLPE, PROYECTIL, INTERACT, FUEGO) Y MINAS ===

world.afterEvents.entityHitEntity.subscribe((event) => {
  try {
    const target = event?.hitEntity;
    if (!isValidEntity(target) || target.typeId !== PROP_ENTITY_ID) return;
    if (activeBarrels.has(target.id)) {
      igniteBarrel(target.id, event.damagingEntity);
    } else if (activeC4.has(target.id)) {
      detonateC4(target.id, event.damagingEntity);
    } else if (activePinatas.has(target.id)) {
      detonatePinata(target.id, event.damagingEntity);
    } else if (activeTurrets.has(target.id)) {
      destroyTurretEarly(target.id, event.damagingEntity);
    }
  } catch (e) {}
});

world.afterEvents.projectileHitEntity.subscribe((event) => {
  try {
    const hitInfo = event?.getEntityHit?.();
    const target = hitInfo?.entity;
    if (!isValidEntity(target) || target.typeId !== PROP_ENTITY_ID) return;
    if (activeBarrels.has(target.id)) {
      igniteBarrel(target.id, event.source);
    } else if (activeC4.has(target.id)) {
      detonateC4(target.id, event.source);
    } else if (activePinatas.has(target.id)) {
      detonatePinata(target.id, event.source);
    } else if (activeTurrets.has(target.id)) {
      destroyTurretEarly(target.id, event.source);
    }
  } catch (e) {}
});

world.afterEvents.playerInteractWithEntity.subscribe((event) => {
  try {
    const player = event?.player;
    const target = event?.target;
    if (!isValidPlayer(player) || !isValidEntity(target) || target.typeId !== PROP_ENTITY_ID) return;
    if (!activeBarrels.has(target.id)) return;
    const inv = player.getComponent("minecraft:inventory")?.container;
    const held = inv?.getItem(player.selectedSlotIndex);
    const hasLighter = held && (held.typeId === "minecraft:flint_and_steel" || held.typeId === "minecraft:fire_charge");
    if (player.isSneaking || hasLighter) {
      igniteBarrel(target.id, player);
    } else {
      player.onScreenDisplay.setActionBar("§eAgáchate + clic o golpéalo para encender la mecha");
    }
  } catch (e) {}
});

// Monitor periódico de Minas de Proximidad (cada 4 ticks), Barriles cerca de fuego (cada 12 ticks) y limpieza por chunk/TTL
let monitorTickCount = 0;
system.runInterval(() => {
  monitorTickCount++;
  const now = Date.now();

  // 1. Minas de proximidad
  for (const [mineId, st] of activeMines.entries()) {
    let ent = null;
    try { ent = world.getEntity(mineId); } catch (e) {}
    if (!isValidEntity(ent)) {
      activeMines.delete(mineId);
      continue;
    }
    if (now - st.plantedAt >= MINE_BARREL_TTL_MS) {
      try { ent.remove(); } catch (e) {}
      activeMines.delete(mineId);
      continue;
    }
    if (now < st.armedAt) continue;

    if (!st.announcedArmed) {
      st.announcedArmed = true;
      try {
        const owner = world.getAllPlayers().find((p) => p.id === st.ownerId);
        if (isValidPlayer(owner)) owner.onScreenDisplay.setActionBar("§aCebollón Mina armada y lista.");
      } catch (e) {}
    }

    const dim = ent.dimension;
    const pos = ent.location;
    if (st.triggered) {
      if (now >= st.triggerAt) {
        activeMines.delete(mineId);
        try { ent.remove(); } catch (e) {}
        let owner = null;
        try { owner = world.getAllPlayers().find((p) => p.id === st.ownerId); } catch (e) {}
        safeDestructiveExplosion(dim, pos, {
          radius: 3.2,
          damage: 16,
          causesFire: false,
          knockback: 1.4,
          knockbackY: 0.6,
          attacker: owner,
          sound: "fcx.pc.combat_nuke",
          flashCount: 1,
          sparkCount: 2,
          smokeCount: 2,
        });
      }
      continue;
    }

    try {
      const near = dim.getEntities({
        location: pos,
        maxDistance: 2.3,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
      });
      const prey = near.find((e) => {
        if (!isValidEntity(e) || isTamedPet(e)) return false;
        if (e.typeId === "minecraft:player") {
          if (e.id === st.ownerId) return false;
          try {
            const gm = e.getGameMode();
            if (gm === GameMode.Creative || gm === GameMode.Spectator) return false;
          } catch (err) { return false; }
          return true;
        }
        return true;
      });
      if (prey) {
        st.triggered = true;
        st.triggerAt = now + 500; // 0.5s alarma
        try { ent.triggerEvent("fcx:state_alarm"); } catch (e) {}
        playCombatSound(dim, "fcx.pc.mine_beep", pos, { volume: 1.0, pitch: 1.0 });
      }
    } catch (e) {}
  }

  // 1B. Minas Catapulta Aérea (TTL 10 min, 3s armado, lanza ~20-22b vertical y estalla 1.1s despues debajo del objetivo)
  for (const [catId, st] of activeCatapults.entries()) {
    let ent = null;
    try { ent = world.getEntity(catId); } catch (e) {}
    if (!isValidEntity(ent) || st.cancelled) {
      activeCatapults.delete(catId);
      continue;
    }
    if (!st.triggered && now - st.plantedAt >= CATAPULT_TTL_MS) {
      try { ent.remove(); } catch (e) {}
      activeCatapults.delete(catId);
      continue;
    }
    if (st.triggered || now < st.armedAt) continue;

    if (!st.announcedArmed) {
      st.announcedArmed = true;
      try {
        const owner = world.getAllPlayers().find((p) => p.id === st.ownerId);
        if (isValidPlayer(owner)) owner.onScreenDisplay.setActionBar("§aMina Catapulta armada y lista.");
      } catch (e) {}
    }

    const dim = ent.dimension;
    const pos = ent.location;
    try {
      const near = dim.getEntities({
        location: pos,
        maxDistance: 2.2,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", PROP_ENTITY_ID, "minecraft:armor_stand"],
      });
      const prey = near.find((e) => {
        if (!isValidEntity(e) || isTamedPet(e)) return false;
        if (e.typeId === "minecraft:player") {
          if (e.id === st.ownerId) return false;
          try {
            const gm = e.getGameMode();
            if (gm === GameMode.Creative || gm === GameMode.Spectator) return false;
          } catch (err) { return false; }
          return true;
        }
        return true;
      });
      if (prey) {
        st.triggered = true;
        activeCatapults.delete(catId);
        let owner = null;
        try { owner = world.getAllPlayers().find((p) => p.id === st.ownerId); } catch (e) {}

        const zoneGuard = canApplyExoticEffect(dim, pos, owner, prey, { radius: 2.2, excludeActor: false });
        if (!zoneGuard.allowed) {
          try { ent.remove(); } catch (e) {}
          spawnCombatParticle(dim, "fcx:pc_thick_smoke", { x: pos.x, y: pos.y + 0.4, z: pos.z }, [0.90, 0.92, 0.95]);
          playCombatSound(dim, "random.fizz", pos, { volume: 0.7, pitch: 1.2 });
          if (isValidPlayer(owner) && (zoneGuard.reason === "spawn" || zoneGuard.reason === "safezone" || zoneGuard.reason === "claim")) {
            showBlockedActionBar(owner, "§cZona protegida: explosión neutralizada");
          }
          continue;
        }

        // Animacion violenta del resorte + audio neumatico + columna humo blanco + lanzamiento ~20-22 bloques
        try { ent.triggerEvent("fcx:state_fire"); } catch (e) {}
        playCombatSound(dim, "fcx.pc.catapult_boing", pos, { volume: 1.0, pitch: 1.0, maxDistance: 76 });
        for (let h = 0; h < 3; h++) {
          spawnCombatParticle(dim, "fcx:pc_thick_smoke", { x: pos.x, y: pos.y + 0.4 + h * 0.7, z: pos.z }, [0.94, 0.96, 0.98]);
        }
        applySafeKnockback(prey, pos, 0.35, 2.15);

        system.runTimeout(() => {
          try { if (isValidEntity(ent)) ent.remove(); } catch (e) {}
        }, 14);

        const lastPreyPos = { ...prey.location };
        system.runTimeout(() => {
          const blastPos = isValidEntity(prey)
            ? { x: prey.location.x, y: prey.location.y - 0.85, z: prey.location.z }
            : { x: lastPreyPos.x, y: lastPreyPos.y + 14.0, z: lastPreyPos.z };
          const ceilingPos = { x: blastPos.x, y: blastPos.y + 2.2, z: blastPos.z };
          const hitCeiling = isSolidAt(dim, ceilingPos);
          safeDestructiveExplosion(dim, blastPos, {
            radius: 2.2,
            damage: 10,
            causesFire: false,
            knockback: 1.15,
            knockbackY: 0.45,
            attacker: isValidPlayer(owner) ? owner : undefined,
            skipBlockExplosion: !hitCeiling,
            sound: "fcx.pc.shrapnel_blast",
            soundPitch: 0.95,
            flashCount: 1,
            flashRgb: [1.0, 0.86, 0.25],
            sparkCount: 2,
            smokeCount: 2,
          });
        }, 22); // 1.1s
      }
    } catch (e) {}
  }

  // 2. Barriles: TTL y detección de fuego/lava cercana (cada 3 ciclos = 12 ticks)
  if (monitorTickCount % 3 === 0) {
    for (const [barrelId, st] of activeBarrels.entries()) {
      let ent = null;
      try { ent = world.getEntity(barrelId); } catch (e) {}
      if (!isValidEntity(ent)) {
        activeBarrels.delete(barrelId);
        continue;
      }
      if (!st.ignited && now - st.plantedAt >= MINE_BARREL_TTL_MS) {
        try { ent.remove(); } catch (e) {}
        activeBarrels.delete(barrelId);
        continue;
      }
      if (st.ignited) continue;
      const dim = ent.dimension;
      const bLoc = ent.location;
      const bx = Math.floor(bLoc.x);
      const by = Math.floor(bLoc.y);
      const bz = Math.floor(bLoc.z);
      const checkOffsets = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];
      for (const [ox, oy, oz] of checkOffsets) {
        try {
          const blk = dim.getBlock({ x: bx + ox, y: by + oy, z: bz + oz });
          const tid = blk?.typeId;
          if (tid === "minecraft:fire" || tid === "minecraft:soul_fire" || tid === "minecraft:lava" || tid === "minecraft:flowing_lava") {
            igniteBarrel(barrelId, null, 0);
            break;
          }
        } catch (e) {}
      }
    }
  }

  // 3. Limpieza de C4 (TTL 10 min / chunk descargado), proyectiles, toritos, bombardeos y chaos cakes expirados
  if (monitorTickCount % 15 === 0) {
    for (const [c4Id, st] of activeC4.entries()) {
      try {
        const e = world.getEntity(c4Id);
        if (!isValidEntity(e) || now - st.plantedAt >= C4_TTL_MS) {
          if (isValidEntity(e)) e.remove();
          activeC4.delete(c4Id);
        }
      } catch (e) {
        activeC4.delete(c4Id);
      }
    }
    for (const [pid, st] of activeProjectiles.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 45000) {
          if (isValidEntity(e)) e.remove();
          activeProjectiles.delete(pid);
        }
      } catch (e) {
        activeProjectiles.delete(pid);
      }
    }
    for (const [tid, st] of activeInfernalToritos.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 30000) {
          if (isValidEntity(e)) e.remove();
          activeInfernalToritos.delete(tid);
        }
      } catch (e) {
        activeInfernalToritos.delete(tid);
      }
    }
    for (const [aid, st] of activeAirstrikes.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 35000) {
          if (isValidEntity(e)) e.remove();
          activeAirstrikes.delete(aid);
        }
      } catch (e) {
        activeAirstrikes.delete(aid);
      }
    }
    for (const [cid, st] of activeChaosCakes.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        const expAt = st.expiresAt ?? (st.startedAt + 95000);
        if (!isValidEntity(e) || now > expAt) {
          if (isValidEntity(e)) e.remove();
          activeChaosCakes.delete(cid);
        }
      } catch (e) {
        activeChaosCakes.delete(cid);
      }
    }
    for (const [sid, st] of activeSingularities.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 20000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activeSingularities.delete(sid);
        }
      } catch (e) {
        activeSingularities.delete(sid);
      }
    }
    for (const [sid, st] of activeStorms.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 25000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activeStorms.delete(sid);
        }
      } catch (e) {
        activeStorms.delete(sid);
      }
    }
    for (const [tid, st] of activeTornadoes.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 25000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activeTornadoes.delete(tid);
        }
      } catch (e) {
        activeTornadoes.delete(tid);
      }
    }
    for (const [oid, st] of activeOrbitals.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 20000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activeOrbitals.delete(oid);
        }
      } catch (e) {
        activeOrbitals.delete(oid);
      }
    }
    for (const [wid, st] of activeWheels.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 20000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activeWheels.delete(wid);
        }
      } catch (e) {
        activeWheels.delete(wid);
      }
    }
    for (const [did, st] of activeDragons.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 25000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activeDragons.delete(did);
        }
      } catch (e) {
        activeDragons.delete(did);
      }
    }
    for (const [pid, st] of activePrisms.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 20000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activePrisms.delete(pid);
        }
      } catch (e) {
        activePrisms.delete(pid);
      }
    }
    for (const [cid, st] of activeToxicClouds.entries()) {
      if (st.cancelled || now >= st.expiresAt + 1500) {
        st.cancelled = true;
        activeToxicClouds.delete(cid);
      }
    }
    for (const [mid, st] of activeMeteorShowers.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 25000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activeMeteorShowers.delete(mid);
        }
      } catch (e) {
        activeMeteorShowers.delete(mid);
      }
    }
    for (const [chid, st] of activeChronoDomes.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 20000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activeChronoDomes.delete(chid);
        }
      } catch (e) {
        activeChronoDomes.delete(chid);
      }
    }
    for (const [did, st] of activeDominoBombs.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 25000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activeDominoBombs.delete(did);
        }
      } catch (e) {
        activeDominoBombs.delete(did);
      }
    }
    for (const [drid, st] of activeDrones.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 20000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activeDrones.delete(drid);
        }
      } catch (e) {
        activeDrones.delete(drid);
      }
    }
    for (const [ptid, st] of activePortals.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 20000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activePortals.delete(ptid);
        }
      } catch (e) {
        activePortals.delete(ptid);
      }
    }
    for (const [blid, st] of activeBlizzards.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 22000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activeBlizzards.delete(blid);
        }
      } catch (e) {
        activeBlizzards.delete(blid);
      }
    }
    for (const [swid, st] of activeSawblades.entries()) {
      try {
        const e = world.getEntity(st.entityId);
        if (!isValidEntity(e) || now - st.startedAt > 15000) {
          st.cancelled = true;
          if (isValidEntity(e)) e.remove();
          activeSawblades.delete(swid);
        }
      } catch (e) {
        activeSawblades.delete(swid);
      }
    }
  }

  // 4. Torretas Pirotécnicas Autónomas (20s / 12 tiros c/ 28 ticks = 1400ms, TTL 25s, clan/dueno/claims protegidos)
  for (const [turId, st] of activeTurrets.entries()) {
    let ent = null;
    try { ent = world.getEntity(turId); } catch (e) {}
    if (!isValidEntity(ent) || st.cancelled) {
      activeTurrets.delete(turId);
      continue;
    }
    const dim = ent.dimension;
    const tPos = ent.location;
    if (now >= st.expiresAt || st.shotsLeft <= 0 || now - st.plantedAt >= TURRET_TTL_MS) {
      activeTurrets.delete(turId);
      try { ent.remove(); } catch (e) {}
      let owner = null;
      try { owner = world.getAllPlayers().find((p) => p.id === st.ownerId); } catch (e) {}
      safeDestructiveExplosion(dim, tPos, {
        radius: 2.4,
        damage: 8,
        causesFire: false,
        knockback: 1.2,
        knockbackY: 0.5,
        attacker: owner,
        respectClan: true,
        sound: "fcx.pc.shrapnel_blast",
        flashCount: 1,
        sparkCount: 2,
        smokeCount: 2,
      });
      continue;
    }

    if (now - st.lastShotAt >= 1400) {
      let owner = null;
      try { owner = world.getAllPlayers().find((p) => p.id === st.ownerId); } catch (e) {}
      const target = findOwnedWeaponTarget(dim, tPos, 16, owner);
      if (target) {
        st.lastShotAt = now;
        st.shotsLeft -= 1;
        try {
          const dx = target.location.x - tPos.x;
          const dz = target.location.z - tPos.z;
          const yaw = (Math.atan2(-dx, dz) * 180) / Math.PI;
          ent.setRotation({ x: 0, y: yaw });
          ent.triggerEvent("fcx:state_fire");
          ent.nameTag = `§6§l⚙ TORRETA §e[${st.shotsLeft}/12]`;
        } catch (e) {}
        playCombatSound(dim, "fcx.pc.turret_fire", tPos, { volume: 1.0, pitch: 0.96 + Math.random() * 0.1, maxDistance: 76 });
        launchTurretProjectile(dim, tPos, target.location, owner);
        system.runTimeout(() => {
          try { if (isValidEntity(ent) && activeTurrets.has(turId)) ent.triggerEvent("fcx:state_idle"); } catch (e) {}
        }, 8);
      }
    }
  }

  // 5. Piñatas Explosivas (oscilan hasta 10s o detonación al golpear)
  for (const [pinId, st] of activePinatas.entries()) {
    let ent = null;
    try { ent = world.getEntity(pinId); } catch (e) {}
    if (!isValidEntity(ent) || st.exploded || st.cancelled) {
      activePinatas.delete(pinId);
      continue;
    }
    if (monitorTickCount % 2 === 0) {
      spawnCombatParticle(ent.dimension, "fcx:pc_confetti_burst", ent.location, monitorTickCount % 4 === 0 ? [0.98, 0.24, 0.68] : [0.28, 0.94, 1.0]);
    }
    if (now >= st.expiresAt) {
      detonatePinata(pinId, null);
    }
  }
}, 4);

// Limpieza de cooldowns y manejo de salida en Arena PvP
world.afterEvents.playerLeave.subscribe((event) => {
  const pid = event?.playerId;
  if (!pid) return;
  useLocks.delete(pid);
  actionBarThrottle.delete(pid);
  for (const key of Array.from(playerCooldowns.keys())) {
    if (key.startsWith(`${pid}:`)) playerCooldowns.delete(key);
  }
  const qIdx = arenaRuntime.queue.indexOf(pid);
  if (qIdx !== -1) arenaRuntime.queue.splice(qIdx, 1);
  if (arenaRuntime.status === ARENA_STATUS.ACTIVE && arenaRuntime.alive.has(pid)) {
    arenaRuntime.alive.delete(pid);
    arenaRuntime.lastAttacker.delete(pid);
    checkArenaRoundCompletion();
  }
});

// =========================================================================
// MOTOR DE ARENA PVP DE PIROTECNIA AUTO-REGENERABLE (/s:arena)
// =========================================================================

const ARENA_PREFIX = "§8[§cArena Piro§8]§r";
const ECONOMY_DAILY_EMISSION_LIMIT = 50000;
const MAX_OPERATIONAL_BALANCE = 100000000;

function getPlayerEmissionBudget(player) {
  const day = Math.floor(Date.now() / 86400000);
  try {
    const dayObj = world.scoreboard.getObjective("emission_day") || world.scoreboard.addObjective("emission_day", "Emission Day");
    const earnedObj = world.scoreboard.getObjective("emission_earned") || world.scoreboard.addObjective("emission_earned", "Emission Earned");
    const storedDay = Number(dayObj.getScore(player) ?? -1);
    if (storedDay !== day) return { day, earned: 0 };
    const earned = Number(earnedObj.getScore(player) ?? 0);
    if (!Number.isSafeInteger(earned) || earned < 0 || earned > ECONOMY_DAILY_EMISSION_LIMIT) return null;
    return { day, earned };
  } catch (e) {
    return null;
  }
}

function savePlayerEmissionBudget(player, state) {
  try {
    const dayObj = world.scoreboard.getObjective("emission_day") || world.scoreboard.addObjective("emission_day", "Emission Day");
    const earnedObj = world.scoreboard.getObjective("emission_earned") || world.scoreboard.addObjective("emission_earned", "Emission Earned");
    dayObj.setScore(player, Math.floor(Number(state.day) || 0));
    earnedObj.setScore(player, Math.max(0, Math.floor(Number(state.earned) || 0)));
    return true;
  } catch (e) {
    return false;
  }
}

function payArenaEconomyReward(player, rawAmount, reason) {
  const amount = Math.floor(Number(rawAmount) || 0);
  if (!isValidPlayer(player) || !Number.isSafeInteger(amount) || amount <= 0) return { ok: false, paid: 0 };
  try {
    const moneyObj = world.scoreboard.getObjective("money") || world.scoreboard.addObjective("money", "Dinero");
    if (!moneyObj) return { ok: false, paid: 0 };
    let cur = 0;
    try { cur = moneyObj.getScore(player) ?? 0; } catch (e) { try { cur = moneyObj.getScore(player.name) ?? 0; } catch (e2) { cur = 0; } }
    cur = Math.max(0, Math.floor(Number(cur) || 0));
    if (cur + amount > MAX_OPERATIONAL_BALANCE) return { ok: false, paid: 0 };

    const prev = getPlayerEmissionBudget(player);
    if (!prev || prev.earned + amount > ECONOMY_DAILY_EMISSION_LIMIT) return { ok: false, paid: 0, limitReached: true };
    const reserved = { day: prev.day, earned: prev.earned + amount };
    if (!savePlayerEmissionBudget(player, reserved)) {
      savePlayerEmissionBudget(player, prev);
      return { ok: false, paid: 0 };
    }

    const next = cur + amount;
    try { moneyObj.setScore(player, next); } catch (e) { moneyObj.setScore(player.name, next); }
    let readBack = -1;
    try { readBack = moneyObj.getScore(player) ?? -1; } catch (e) { try { readBack = moneyObj.getScore(player.name) ?? -1; } catch (e2) {} }
    if (readBack !== next) {
      savePlayerEmissionBudget(player, prev);
      return { ok: false, paid: 0 };
    }

    if (typeof system?.sendScriptEvent === "function") {
      try {
        system.sendScriptEvent("currency:sync_tx", JSON.stringify({
          action: "tx_log",
          playerName: player.name,
          txType: "arena_pirotecnia",
          amount,
          details: String(reason || "Premio Arena Pirotecnia"),
        }));
      } catch (e) {}
      try { system.sendScriptEvent("currency:wealth_ping", player.name); } catch (e) {}
    }
    return { ok: true, paid: amount };
  } catch (e) {
    return { ok: false, paid: 0 };
  }
}

function getDimensionSafe(dimId) {
  try {
    return world.getDimension(String(dimId || "minecraft:overworld"));
  } catch (e) {
    try { return world.getDimension("minecraft:overworld"); } catch (e2) { return null; }
  }
}

function teleportPlayerSafe(player, targetPos) {
  if (!isValidPlayer(player) || !targetPos) return false;
  grantAnticheatMoveGrace(player, 3500);
  const dim = getDimensionSafe(targetPos.dimension || player.dimension.id);
  try {
    if (dim) {
      player.teleport({ x: targetPos.x, y: targetPos.y, z: targetPos.z }, { dimension: dim });
    } else {
      player.teleport({ x: targetPos.x, y: targetPos.y, z: targetPos.z });
    }
    return true;
  } catch (e) {
    return false;
  }
}

function stripArenaItemsFromPlayer(player) {
  if (!isValidPlayer(player)) return 0;
  let removed = 0;
  try {
    const inv = player.getComponent("minecraft:inventory")?.container;
    removed += stripArenaKitItemsFromContainer(inv);
  } catch (e) {}
  try {
    const eq = player.getComponent("minecraft:equippable");
    if (eq) {
      for (const slot of [EquipmentSlot.Offhand, ...ARMOR_SLOTS]) {
        const piece = eq.getEquipment(slot);
        if (piece && isArenaKitItem(piece)) {
          eq.setEquipment(slot, undefined);
          removed++;
        }
      }
    }
  } catch (e) {}
  return removed;
}

function readBlockTokenSafe(blk) {
  if (!blk || blk.isAir) return "minecraft:air";
  try {
    const states = blk.permutation?.getAllStates?.();
    return serializeBlockToken(blk.typeId, states);
  } catch (e) {
    return blk.typeId || "minecraft:air";
  }
}

function applyBlockTokenSafe(blk, targetToken) {
  const parsed = parseBlockToken(targetToken);
  if (parsed.typeId === "minecraft:air") {
    blk.setType("minecraft:air");
    return;
  }
  if (parsed.states && typeof BlockPermutation?.resolve === "function") {
    try {
      const perm = BlockPermutation.resolve(parsed.typeId, parsed.states);
      blk.setPermutation(perm);
      return;
    } catch (e) {}
  }
  try {
    if (typeof BlockPermutation?.resolve === "function") {
      blk.setPermutation(BlockPermutation.resolve(parsed.typeId));
      return;
    }
  } catch (e) {}
  try { blk.setType(parsed.typeId); } catch (e) {}
}

function requireArenaHydratedOrWarn(player) {
  if (typeof globalThis.__sqlite_is_hydrated_v3__ === "function" && !globalThis.__sqlite_is_hydrated_v3__(ADDON_ID)) {
    if (isValidPlayer(player)) {
      player.sendMessage(`${ARENA_PREFIX} §eSincronizando datos, intenta en 2 segundos...`);
    }
    return false;
  }
  return true;
}

function findOnlinePlayerById(pid) {
  for (const p of world.getAllPlayers()) {
    if (isValidPlayer(p) && p.id === pid) return p;
  }
  return null;
}

function createArenaTaggedItem(typeId, amount = 1) {
  const item = new ItemStack(typeId, amount);
  item.setLore([ARENA_KIT_LORE]);
  return item;
}

function deliverArenaKit(player) {
  if (!isValidPlayer(player)) return false;
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return false;
  for (const spec of ARENA_KIT_SPECS) {
    const st = createArenaTaggedItem(spec.typeId, spec.amount);
    const left = inv.addItem(st);
    if (left) player.dimension.spawnItem(left, player.location);
  }
  return true;
}

function disarmAllPyroInBox(dim, box) {
  if (!dim || !box) return;
  const cx = (box.min.x + box.max.x) / 2;
  const cy = (box.min.y + box.max.y) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const r = Math.ceil(Math.hypot(box.dx, box.dy, box.dz) / 2) + 8;

  try {
    const props = dim.getEntities({ type: PROP_ENTITY_ID, location: { x: cx, y: cy, z: cz }, maxDistance: r });
    for (const ent of props) {
      if (!isValidEntity(ent)) continue;
      if (!isPointInBox(dim.id, ent.location, box, -2)) continue;
      activeMines.delete(ent.id);
      activeBarrels.delete(ent.id);
      activeC4.delete(ent.id);
      activeCatapults.delete(ent.id);
      activeChaosCakes.delete(ent.id);
      activeInfernalToritos.delete(ent.id);
      if (activeTurrets.has(ent.id)) {
        const t = activeTurrets.get(ent.id);
        if (t) t.cancelled = true;
        activeTurrets.delete(ent.id);
      }
      if (activePinatas.has(ent.id)) {
        const p = activePinatas.get(ent.id);
        if (p) p.cancelled = true;
        activePinatas.delete(ent.id);
      }
      for (const [aid, ast] of activeAirstrikes.entries()) {
        if (ast.entityId === ent.id) activeAirstrikes.delete(aid);
      }
      for (const mapRef of [activeSingularities, activeStorms, activeTornadoes, activeOrbitals, activeWheels, activeDragons, activePrisms, activeMeteorShowers, activeChronoDomes, activeDominoBombs, activeDrones, activePortals, activeBlizzards, activeSawblades]) {
        for (const [k, st] of mapRef.entries()) {
          if (st.entityId === ent.id) {
            st.cancelled = true;
            mapRef.delete(k);
          }
        }
      }
      try { ent.remove(); } catch (e) {}
    }
  } catch (e) {}

  for (const [cid, cl] of activeToxicClouds.entries()) {
    if (isPointInBox(cl.dimId, cl.center, box, -2)) {
      cl.cancelled = true;
      activeToxicClouds.delete(cid);
    }
  }

  try {
    const drops = dim.getEntities({ type: "minecraft:item", location: { x: cx, y: cy, z: cz }, maxDistance: r });
    for (const drop of drops) {
      if (!isValidEntity(drop) || !isPointInBox(dim.id, drop.location, box, -1)) continue;
      const itemStack = drop.getComponent("minecraft:item")?.itemStack;
      if (itemStack && isArenaKitItem(itemStack)) {
        try { drop.remove(); } catch (e) {}
      }
    }
  } catch (e) {}
}

function cleanupArenaGroundKitItems(dim, box) {
  if (!dim || !box) return;
  const cx = (box.min.x + box.max.x) / 2;
  const cy = (box.min.y + box.max.y) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const r = Math.ceil(Math.hypot(box.dx, box.dy, box.dz) / 2) + 6;
  try {
    const drops = dim.getEntities({ type: "minecraft:item", location: { x: cx, y: cy, z: cz }, maxDistance: r });
    for (const drop of drops) {
      if (!isValidEntity(drop) || !isPointInBox(dim.id, drop.location, box, -1)) continue;
      const itemStack = drop.getComponent("minecraft:item")?.itemStack;
      if (itemStack && isArenaKitItem(itemStack)) {
        try { drop.remove(); } catch (e) {}
      }
    }
  } catch (e) {}
}

function broadcastToArenaGroup(msg) {
  const notified = new Set();
  for (const pid of [...arenaRuntime.participants, ...arenaRuntime.queue]) {
    if (notified.has(pid)) continue;
    notified.add(pid);
    const p = findOnlinePlayerById(pid);
    if (p) p.sendMessage(`${ARENA_PREFIX} ${msg}`);
  }
}

function startArenaSnapshotScan(adminPlayer) {
  if (!requireArenaHydratedOrWarn(adminPlayer)) return;
  if (arenaRuntime.scanInProgress || arenaRuntime.restoreInProgress) {
    adminPlayer.sendMessage(`${ARENA_PREFIX} §eYa hay un escaneo o restauración en curso.`);
    return;
  }
  if (arenaRuntime.status === ARENA_STATUS.ACTIVE) {
    adminPlayer.sendMessage(`${ARENA_PREFIX} §cEspera a que termine la ronda actual antes de capturar un nuevo snapshot.`);
    return;
  }
  const cfg = getArenaConfig();
  if (!cfg.box) {
    adminPlayer.sendMessage(`${ARENA_PREFIX} §cMarca primero Pos1 y Pos2 válidas (<= 64,000 bloques).`);
    return;
  }
  const dim = getDimensionSafe(cfg.box.dimension);
  if (!dim) {
    adminPlayer.sendMessage(`${ARENA_PREFIX} §cNo se pudo acceder a la dimensión de la Arena.`);
    return;
  }

  arenaRuntime.scanInProgress = true;
  const total = cfg.box.volume;
  const tokens = new Array(total);
  let idx = 0;

  adminPlayer.sendMessage(`${ARENA_PREFIX} §eCapturando snapshot de §f${total.toLocaleString("en-US")} §ebloques por lotes...`);

  const iv = system.runInterval(() => {
    try {
      const limit = Math.min(total, idx + ARENA_SCAN_BATCH_SIZE);
      for (; idx < limit; idx++) {
        const coords = indexToBoxCoords(cfg.box, idx);
        let tok = "minecraft:air";
        try {
          const blk = dim.getBlock(coords);
          if (blk) tok = readBlockTokenSafe(blk);
        } catch (e) {}
        tokens[idx] = tok;
      }

      if (isValidPlayer(adminPlayer)) {
        const pct = Math.min(100, Math.floor((idx / total) * 100));
        adminPlayer.onScreenDisplay.setActionBar(`§e📸 Escaneando Arena: §f${pct}% §8(${idx}/${total})`);
      }

      if (idx >= total) {
        system.clearRun(iv);
        arenaRuntime.scanInProgress = false;
        const encoded = encodeArenaSnapshot(cfg.box, tokens);
        if (!encoded.ok) {
          if (isValidPlayer(adminPlayer)) adminPlayer.sendMessage(`${ARENA_PREFIX} §cError al codificar snapshot: ${encoded.error}`);
          return;
        }
        saveArenaSnapshot(encoded.snapshot);
        saveArenaConfig({ ...cfg, snapshotCapturedAt: Date.now() }, false);
        if (isValidPlayer(adminPlayer)) {
          adminPlayer.sendMessage(
            `${ARENA_PREFIX} §a§l✔ ¡Snapshot guardado en SQLite V3! §r§7Paleta: §f${encoded.snapshot.palette.length} tipos §8| §7Runs RLE: §f${encoded.snapshot.runs.length}`
          );
          adminPlayer.playSound("random.levelup", { pitch: 1.1, volume: 0.9 });
        }
      }
    } catch (err) {
      system.clearRun(iv);
      arenaRuntime.scanInProgress = false;
      ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "startArenaSnapshotScan", category: "runtime" });
    }
  }, 1);
}

function startArenaRestore(requester = null, onComplete = null) {
  const snap = getArenaSnapshot();
  if (!snap || !snap.box) {
    if (isValidPlayer(requester)) requester.sendMessage(`${ARENA_PREFIX} §cNo hay ningún snapshot guardado de la Arena.`);
    if (onComplete) onComplete(false);
    return;
  }
  if (arenaRuntime.restoreInProgress) {
    if (isValidPlayer(requester)) requester.sendMessage(`${ARENA_PREFIX} §eLa Arena ya se está restaurando.`);
    return;
  }
  const dim = getDimensionSafe(snap.box.dimension);
  if (!dim) {
    if (onComplete) onComplete(false);
    return;
  }

  arenaRuntime.status = ARENA_STATUS.RESTORING;
  arenaRuntime.restoreInProgress = true;
  const cursor = createArenaRestoreCursor(snap);
  const cfg = getArenaConfig();

  const iv = system.runInterval(() => {
    try {
      const stepRes = stepArenaRestoreBatch(cursor, ARENA_RESTORE_BATCH_SIZE, (coords, targetToken) => {
        try {
          const blk = dim.getBlock(coords);
          if (!blk) return false;
          const targetParsed = parseBlockToken(targetToken);
          if (targetParsed.typeId === "minecraft:air") {
            if (blk.isAir) return false;
            blk.setType("minecraft:air");
            return true;
          }
          if (blk.typeId === targetParsed.typeId && (!targetParsed.states || readBlockTokenSafe(blk) === targetToken)) {
            return false;
          }
          applyBlockTokenSafe(blk, targetToken);
          return true;
        } catch (e) {
          return false;
        }
      });

      const pct = cursor.totalBlocks > 0 ? Math.min(100, Math.floor((cursor.linearIdx / cursor.totalBlocks) * 100)) : 100;
      if (cfg.lobby) {
        const lobbyDim = getDimensionSafe(cfg.lobby.dimension);
        if (lobbyDim) {
          try {
            const nearLobby = lobbyDim.getPlayers({ location: cfg.lobby, maxDistance: 48 });
            for (const lp of nearLobby) {
              if (isValidPlayer(lp)) lp.onScreenDisplay.setActionBar(`§b♻ Restaurando Arena PvP: §f${pct}% §8(${cursor.changedCount} bloques repuestos)`);
            }
          } catch (e) {}
        }
      }

      if (stepRes.done) {
        system.clearRun(iv);
        arenaRuntime.restoreInProgress = false;
        arenaRuntime.status = arenaRuntime.queue.length > 0 ? ARENA_STATUS.QUEUED : ARENA_STATUS.IDLE;
        if (cfg.lobby) {
          const lobbyDim = getDimensionSafe(cfg.lobby.dimension);
          if (lobbyDim) {
            try {
              const nearLobby = lobbyDim.getPlayers({ location: cfg.lobby, maxDistance: 48 });
              for (const lp of nearLobby) {
                if (isValidPlayer(lp)) {
                  lp.sendMessage(`§a§l♻ ¡Arena PvP restaurada y lista para la siguiente ronda! §8(${cursor.changedCount} cambios)`);
                  lp.playSound("random.levelup", { pitch: 1.25, volume: 0.7 });
                }
              }
            } catch (e) {}
          }
        }
        if (isValidPlayer(requester)) {
          requester.sendMessage(`${ARENA_PREFIX} §aArena restaurada (§f${cursor.changedCount}§a bloques reparados, §7${cursor.skippedCount}§a intactos).`);
        }
        if (arenaRuntime.queue.length >= 2) {
          startArenaQueueCountdown();
        }
        if (onComplete) onComplete(true);
      }
    } catch (err) {
      system.clearRun(iv);
      arenaRuntime.restoreInProgress = false;
      arenaRuntime.status = ARENA_STATUS.IDLE;
      ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "startArenaRestore", category: "runtime" });
      if (onComplete) onComplete(false);
    }
  }, 1);
}

function cancelArenaCountdown() {
  if (arenaRuntime.countdownTimerId !== null) {
    try { system.clearRun(arenaRuntime.countdownTimerId); } catch (e) {}
    arenaRuntime.countdownTimerId = null;
  }
  arenaRuntime.countdownSec = 0;
}

function startArenaQueueCountdown() {
  if (arenaRuntime.status === ARENA_STATUS.ACTIVE || arenaRuntime.status === ARENA_STATUS.RESTORING) return;
  if (arenaRuntime.queue.length < 2) {
    cancelArenaCountdown();
    arenaRuntime.status = arenaRuntime.queue.length > 0 ? ARENA_STATUS.QUEUED : ARENA_STATUS.IDLE;
    return;
  }
  if (arenaRuntime.status === ARENA_STATUS.COUNTDOWN) return;

  arenaRuntime.status = ARENA_STATUS.COUNTDOWN;
  arenaRuntime.countdownSec = ARENA_QUEUE_COUNTDOWN_SECONDS;
  broadcastToArenaGroup(`§e⏳ Ronda iniciando en §f${arenaRuntime.countdownSec}s §7(${arenaRuntime.queue.length} jugadores en cola).`);

  arenaRuntime.countdownTimerId = system.runInterval(() => {
    arenaRuntime.queue = arenaRuntime.queue.filter((pid) => isValidPlayer(findOnlinePlayerById(pid)));
    if (arenaRuntime.queue.length < 2) {
      cancelArenaCountdown();
      arenaRuntime.status = arenaRuntime.queue.length > 0 ? ARENA_STATUS.QUEUED : ARENA_STATUS.IDLE;
      broadcastToArenaGroup("§cNo hay suficientes jugadores en cola; cuenta regresiva pausada.");
      return;
    }

    arenaRuntime.countdownSec--;
    if (arenaRuntime.countdownSec > 0) {
      if (arenaRuntime.countdownSec <= 5 || arenaRuntime.countdownSec === 10) {
        for (const pid of arenaRuntime.queue) {
          const p = findOnlinePlayerById(pid);
          if (p) {
            p.onScreenDisplay.setActionBar(`§e⏳ Arena PvP en §f${arenaRuntime.countdownSec}s...`);
            p.playSound("note.hat", { volume: 0.7, pitch: 1.2 });
          }
        }
      }
      return;
    }

    cancelArenaCountdown();
    beginArenaRound(false);
  }, 20);
}

function beginArenaRound(isTestRound = false, testPlayer = null) {
  const cfg = getArenaConfig();
  const snap = getArenaSnapshot();
  if (!isArenaReady(cfg, snap)) {
    broadcastToArenaGroup("§cLa Arena aún no está lista (verifica esquinas, lobby, spawns y snapshot).");
    arenaRuntime.status = ARENA_STATUS.IDLE;
    arenaRuntime.queue = [];
    return false;
  }

  let candidates = [];
  if (isTestRound && isValidPlayer(testPlayer)) {
    candidates = [testPlayer];
  } else {
    for (const pid of arenaRuntime.queue) {
      const p = findOnlinePlayerById(pid);
      if (p) candidates.push(p);
    }
    arenaRuntime.queue = [];
  }

  // Filtrar jugadores válidos y con >= 6 ranuras libres en modo Kit
  const readyFighters = [];
  for (const p of candidates) {
    try {
      const gm = p.getGameMode();
      if (gm === GameMode.Creative || gm === GameMode.Spectator) {
        if (!isTestRound) {
          p.sendMessage(`${ARENA_PREFIX} §cCambia a Supervivencia antes de entrar a la Arena.`);
          continue;
        }
      }
    } catch (e) {}
    if (cfg.mode === ARENA_MODE.KIT) {
      const inv = p.getComponent("minecraft:inventory")?.container;
      const free = countEmptyInventorySlots(inv);
      if (free < ARENA_MIN_FREE_SLOTS) {
        const missing = ARENA_MIN_FREE_SLOTS - free;
        p.sendMessage(`${ARENA_PREFIX} §cNecesitas liberar §e${missing} ranura(s) más §7(mínimo ${ARENA_MIN_FREE_SLOTS} libres para el Kit seguro de Arena).`);
        continue;
      }
    }
    readyFighters.push(p);
  }

  if ((!isTestRound && readyFighters.length < 2) || (isTestRound && readyFighters.length < 1)) {
    for (const p of readyFighters) {
      if (!isTestRound) arenaRuntime.queue.push(p.id);
    }
    arenaRuntime.status = arenaRuntime.queue.length > 0 ? ARENA_STATUS.QUEUED : ARENA_STATUS.IDLE;
    broadcastToArenaGroup("§cNo se alcanzó el mínimo de participantes listos para iniciar la ronda.");
    return false;
  }

  arenaRuntime.status = ARENA_STATUS.ACTIVE;
  arenaRuntime.isTestRound = Boolean(isTestRound);
  arenaRuntime.roundRemainingSec = ARENA_ROUND_SECONDS;
  arenaRuntime.roundTickCounter = 0;
  arenaRuntime.participants = new Set();
  arenaRuntime.alive = new Set();
  arenaRuntime.killsThisRound = new Map();
  arenaRuntime.lastAttacker = new Map();
  arenaRuntime.pendingLobbyReturn = new Set();

  readyFighters.forEach((p, idx) => {
    const sp = cfg.spawns[idx % cfg.spawns.length];
    stripArenaItemsFromPlayer(p);
    teleportPlayerSafe(p, sp);
    try {
      const hp = p.getComponent("minecraft:health");
      if (hp && typeof hp.resetToMaxValue === "function") hp.resetToMaxValue();
    } catch (e) {}
    try {
      p.extinguishFire?.(true);
      p.addEffect("resistance", 60, { amplifier: 4, showParticles: true }); // 3s protección inicial
      p.addEffect("saturation", 40, { amplifier: 5, showParticles: false });
    } catch (e) {}

    if (cfg.mode === ARENA_MODE.KIT) {
      deliverArenaKit(p);
    }

    arenaRuntime.participants.add(p.id);
    arenaRuntime.alive.add(p.id);
    arenaRuntime.killsThisRound.set(p.id, { name: p.name, count: 0 });

    p.playSound("mob.enderdragon.growl", { volume: 0.7, pitch: 1.2 });
    p.sendMessage(
      `${ARENA_PREFIX} §c§l⚔ ¡INICIA LA RONDA! §r§7(${isTestRound ? "Modo Prueba 1 jugador" : `${readyFighters.length} combatientes`}) — §e3s de inmunidad inicial.`
    );
  });

  if (arenaRuntime.roundIntervalId !== null) {
    try { system.clearRun(arenaRuntime.roundIntervalId); } catch (e) {}
  }

  arenaRuntime.roundIntervalId = system.runInterval(() => {
    if (arenaRuntime.status !== ARENA_STATUS.ACTIVE) {
      try { system.clearRun(arenaRuntime.roundIntervalId); } catch (e) {}
      arenaRuntime.roundIntervalId = null;
      return;
    }

    arenaRuntime.roundTickCounter += 20;
    arenaRuntime.roundRemainingSec = Math.max(0, arenaRuntime.roundRemainingSec - 1);

    const cfgLive = getArenaConfig();
    const min = Math.floor(arenaRuntime.roundRemainingSec / 60);
    const sec = arenaRuntime.roundRemainingSec % 60;
    const mm = String(min).padStart(2, "0");
    const ss = String(sec).padStart(2, "0");

    for (const pid of Array.from(arenaRuntime.alive)) {
      const p = findOnlinePlayerById(pid);
      if (!p) {
        arenaRuntime.alive.delete(pid);
        continue;
      }
      // Verificar que no haya salido del volumen de la Arena
      if (cfgLive.box && !isPointInBox(p.dimension.id, p.location, cfgLive.box, 0)) {
        eliminateArenaPlayer(p, "left_bounds");
        continue;
      }
      const myKills = arenaRuntime.killsThisRound.get(pid)?.count || 0;
      p.onScreenDisplay.setActionBar(
        `§c§l🏟 ARENA PIRO §f| §e⏱ ${mm}:${ss} §f| §aVivos: ${arenaRuntime.alive.size} §f| §6Bajas: ${myKills}`
      );
    }

    // Suministro sorpresa exótico cada 45s (900 ticks)
    if (arenaRuntime.roundRemainingSec > 0 && arenaRuntime.roundTickCounter % ARENA_SUPPLY_INTERVAL_TICKS === 0 && cfgLive.mode === ARENA_MODE.KIT) {
      const exoticId = ARENA_SUPPLY_EXOTICS[Math.floor(Math.random() * ARENA_SUPPLY_EXOTICS.length)];
      for (const pid of arenaRuntime.alive) {
        const p = findOnlinePlayerById(pid);
        if (!p) continue;
        const gift = createArenaTaggedItem(exoticId, 1);
        const inv = p.getComponent("minecraft:inventory")?.container;
        const left = inv?.addItem(gift);
        if (left) p.dimension.spawnItem(left, p.location);
        p.sendMessage(`${ARENA_PREFIX} §d✨ ¡Suministro exótico recibido! §7(Etiquetado temporalmente para la Arena)`);
        p.playSound("random.orb", { pitch: 1.25, volume: 0.85 });
      }
    }

    if (checkArenaRoundCompletion()) return;
    if (arenaRuntime.roundRemainingSec <= 0) {
      finishArenaRound("time_up");
    }
  }, 20);

  return true;
}

function eliminateArenaPlayer(victim, reason = "eliminated") {
  if (!isValidPlayer(victim) || arenaRuntime.status !== ARENA_STATUS.ACTIVE) return;
  if (!arenaRuntime.alive.has(victim.id)) return;
  arenaRuntime.alive.delete(victim.id);

  // Atribución de baja pirotécnica en ventana de 10s
  const lastAtt = arenaRuntime.lastAttacker.get(victim.id);
  arenaRuntime.lastAttacker.delete(victim.id);
  let killerName = "";
  if (lastAtt && (Date.now() - lastAtt.at) <= 10000 && lastAtt.attackerId !== victim.id) {
    const rec = arenaRuntime.killsThisRound.get(lastAtt.attackerId) || { name: lastAtt.attackerName, count: 0 };
    rec.count += 1;
    arenaRuntime.killsThisRound.set(lastAtt.attackerId, rec);
    killerName = rec.name;

    const killer = findOnlinePlayerById(lastAtt.attackerId);
    if (killer && !arenaRuntime.isTestRound) {
      const pay = payArenaEconomyReward(killer, ARENA_KILL_REWARD, `Baja en Arena PvP (${victim.name})`);
      killer.sendMessage(
        `${ARENA_PREFIX} §6💥 ¡Eliminaste a §f${victim.name}§6!${pay.ok ? ` §a+$${pay.paid}` : ""}`
      );
      killer.playSound("random.orb", { pitch: 1.35, volume: 0.9 });
    }
  }

  stripArenaItemsFromPlayer(victim);
  const cfg = getArenaConfig();
  if (reason === "left_bounds" && cfg.lobby) {
    teleportPlayerSafe(victim, cfg.lobby);
    victim.sendMessage(`${ARENA_PREFIX} §eSaliste del perímetro de la Arena y fuiste devuelto al Lobby.`);
  } else {
    arenaRuntime.pendingLobbyReturn.add(victim.id);
    if (cfg.box) {
      const dim = getDimensionSafe(cfg.box.dimension);
      system.runTimeout(() => cleanupArenaGroundKitItems(dim, cfg.box), 2);
    }
  }

  broadcastToArenaGroup(
    killerName
      ? `§c☠ §f${victim.name} §7cayó ante §6${killerName} §8(Vivos: ${arenaRuntime.alive.size})`
      : `§c☠ §f${victim.name} §7fue eliminado §8(Vivos: ${arenaRuntime.alive.size})`
  );
  checkArenaRoundCompletion();
}

function checkArenaRoundCompletion() {
  if (arenaRuntime.status !== ARENA_STATUS.ACTIVE) return false;
  const aliveCount = arenaRuntime.alive.size;
  if (!arenaRuntime.isTestRound && aliveCount <= 1) {
    finishArenaRound(aliveCount === 1 ? "last_standing" : "mutual_ko");
    return true;
  }
  if (arenaRuntime.isTestRound && aliveCount === 0) {
    finishArenaRound("test_ended");
    return true;
  }
  return false;
}

function finishArenaRound(reason = "finished") {
  if (arenaRuntime.status !== ARENA_STATUS.ACTIVE) return;
  if (arenaRuntime.roundIntervalId !== null) {
    try { system.clearRun(arenaRuntime.roundIntervalId); } catch (e) {}
    arenaRuntime.roundIntervalId = null;
  }

  const cfg = getArenaConfig();
  const dim = cfg.box ? getDimensionSafe(cfg.box.dimension) : null;
  if (dim && cfg.box) {
    disarmAllPyroInBox(dim, cfg.box);
  }

  // Determinar ganador antes de limpiar vivos
  const survivors = Array.from(arenaRuntime.alive).map((pid) => findOnlinePlayerById(pid)).filter(Boolean);
  let winner = null;
  if (!arenaRuntime.isTestRound) {
    if (survivors.length === 1) {
      winner = survivors[0];
    } else if (survivors.length > 1) {
      // Empate por tiempo: mayor número de bajas entre sobrevivientes
      survivors.sort((a, b) => {
        const ka = arenaRuntime.killsThisRound.get(a.id)?.count || 0;
        const kb = arenaRuntime.killsThisRound.get(b.id)?.count || 0;
        return kb - ka;
      });
      winner = survivors[0];
    }
  }

  // Limpiar kits y regresar sobrevivientes al Lobby
  for (const pid of arenaRuntime.participants) {
    const p = findOnlinePlayerById(pid);
    if (!p) continue;
    stripArenaItemsFromPlayer(p);
    if (arenaRuntime.alive.has(pid) && cfg.lobby) {
      try { p.extinguishFire?.(true); } catch (e) {}
      try {
        const hp = p.getComponent("minecraft:health");
        if (hp && typeof hp.resetToMaxValue === "function") hp.resetToMaxValue();
      } catch (e) {}
      teleportPlayerSafe(p, cfg.lobby);
    }
  }
  if (dim && cfg.box) {
    cleanupArenaGroundKitItems(dim, cfg.box);
  }

  // Pagar premio y actualizar estadísticas SQLite V3
  if (!arenaRuntime.isTestRound) {
    let stats = getArenaStats();
    let winnerPaid = 0;
    if (winner) {
      const pay = payArenaEconomyReward(winner, ARENA_WIN_REWARD, "Victoria en Arena PvP de Pirotecnia");
      winnerPaid = pay.ok ? pay.paid : 0;
    }
    for (const pid of arenaRuntime.participants) {
      const p = findOnlinePlayerById(pid);
      const killsRec = arenaRuntime.killsThisRound.get(pid);
      const pName = p?.name || killsRec?.name;
      if (!pName) continue;
      const isWin = Boolean(winner && winner.id === pid);
      const killsCount = killsRec?.count || 0;
      const earned = (isWin ? winnerPaid : 0) + (killsCount * ARENA_KILL_REWARD);
      stats = recordArenaPlayerResult(stats, pName, {
        wins: isWin ? 1 : 0,
        kills: killsCount,
        matches: 1,
        earnings: earned,
      });
    }
    saveArenaStats(stats);

    if (winner) {
      broadcastToArenaGroup(
        `§6§l🏆 ¡${winner.name} GANÓ LA ARENA DE PIROTECNIA! §a+$${winnerPaid.toLocaleString("en-US")}`
      );
      winner.playSound("ui.toast.challenge_complete", { volume: 1.0, pitch: 1.0 });
    } else {
      broadcastToArenaGroup("§eEmpate sin sobrevivientes en la Arena. ¡Regenerando el campo!");
    }
  } else {
    broadcastToArenaGroup("§b🧪 Ronda de prueba finalizada. Regenerando la Arena...");
  }

  arenaRuntime.alive.clear();
  arenaRuntime.lastAttacker.clear();
  arenaRuntime.killsThisRound.clear();
  arenaRuntime.isTestRound = false;

  startArenaRestore(null, () => {
    arenaRuntime.participants.clear();
  });
}

// Eventos de muerte y spawn para limpieza total de kit y regreso limpio al lobby
world.afterEvents.entityDie.subscribe((event) => {
  try {
    const dead = event?.deadEntity;
    if (!isValidPlayer(dead)) return;
    if (arenaRuntime.status === ARENA_STATUS.ACTIVE && arenaRuntime.alive.has(dead.id)) {
      eliminateArenaPlayer(dead, "died");
    }
  } catch (e) {}
});

world.afterEvents.playerSpawn.subscribe((event) => {
  try {
    const player = event?.player;
    if (!isValidPlayer(player)) return;
    if (!isArenaParticipant(player)) {
      stripArenaItemsFromPlayer(player);
    }
    if (arenaRuntime.pendingLobbyReturn.has(player.id)) {
      arenaRuntime.pendingLobbyReturn.delete(player.id);
      const cfg = getArenaConfig();
      if (cfg.lobby) {
        system.runTimeout(() => {
          if (isValidPlayer(player)) {
            teleportPlayerSafe(player, cfg.lobby);
            player.sendMessage(`${ARENA_PREFIX} §7Regresaste al Lobby de la Arena.`);
          }
        }, 2);
      }
    }
  } catch (e) {}
});

function getArenaStatusBadge(status) {
  if (status === ARENA_STATUS.ACTIVE) return "§cEN CURSO";
  if (status === ARENA_STATUS.COUNTDOWN) return `§eINICIANDO (${arenaRuntime.countdownSec}s)`;
  if (status === ARENA_STATUS.QUEUED) return "§bEN COLA";
  if (status === ARENA_STATUS.RESTORING) return "§dRESTAURANDO";
  return "§aLISTA";
}

function openArenaLeaderboard(player) {
  const stats = getArenaStats();
  const top = getTopArenaChampions(stats, 10);
  let body = "§7Clasificación histórica de la Arena de Pirotecnia:\n\n";
  if (top.length === 0) {
    body += "§8Todavía no hay campeones registrados.";
  } else {
    top.forEach((row, idx) => {
      const medal = idx === 0 ? "§6🥇" : idx === 1 ? "§f🥈" : idx === 2 ? "§c🥉" : `§7#${idx + 1}`;
      body += `${medal} §f${row.name} §8— §a${row.wins}W §7| §c${row.kills}K §7| §e${row.matches}P\n`;
    });
  }
  const form = new ActionFormData()
    .title("§6§l🏆 Top 10 Campeones de Arena")
    .body(body)
    .button("🔙 Volver");
  safeOpenForm(player, form, () => openArenaMenu(player));
}

function openArenaRules(player) {
  const form = new ActionFormData()
    .title("§b§l📜 Reglas de la Arena Piro")
    .body(
      "§6§l⚔️ ¿Cómo se juega?\n" +
      "§7• Únete a la cola en §e/s:arena§7; al juntarse 2+ jugadores inicia la cuenta regresiva.\n" +
      "§7• En modo §aKit Automático§7 no pierdes tus cosas: te damos explosivos etiquetados que desaparecen al terminar.\n" +
      "§7• Necesitas al menos §f6 ranuras libres§7 en tu inventario para recibir el kit.\n" +
      "§7• Cada §e45s§7 recibirás un explosivo exótico sorpresa.\n\n" +
      "§a💰 Premios y Regeneración:\n" +
      `§7• §a+$${ARENA_WIN_REWARD.toLocaleString("en-US")} §7al ganador + §e+$${ARENA_KILL_REWARD} §7por cada baja.\n` +
      "§7• Al terminar, la Arena se reconstruye sola bloque por bloque."
    )
    .button("🔙 Volver");
  safeOpenForm(player, form, () => openArenaMenu(player));
}

function openArenaAdminMenu(player) {
  if (!isPyroAdmin(player)) {
    player.sendMessage(`${ARENA_PREFIX} §cSolo administradores.`);
    return;
  }
  if (!requireArenaHydratedOrWarn(player)) return;
  const cfg = getArenaConfig();
  const snap = getArenaSnapshot();
  const ready = isArenaReady(cfg, snap);

  const boxTxt = cfg.box
    ? `§a${cfg.box.dx}x${cfg.box.dy}x${cfg.box.dz} (${cfg.box.volume.toLocaleString("en-US")} b)`
    : (cfg.pos1 || cfg.pos2 ? "§eFalta 1 esquina" : "§cSin marcar");
  const lobbyTxt = cfg.lobby ? `§a(${Math.floor(cfg.lobby.x)}, ${Math.floor(cfg.lobby.y)}, ${Math.floor(cfg.lobby.z)})` : "§cSin fijar";
  const snapTxt = snap ? `§a✔ ${snap.palette.length} tipos / ${snap.runs.length} runs` : "§cSin snapshot";

  const form = new ActionFormData()
    .title("§4§l⚙ Administrar Arena PvP")
    .body(
      `§7Estado general: ${ready ? "§a✔ COMPLETA" : "§e⚠ PENDIENTE"}\n` +
      `§f• Volumen: ${boxTxt}\n` +
      `§f• Lobby: ${lobbyTxt}\n` +
      `§f• Spawns: §e${cfg.spawns.length}/${MAX_ARENA_SPAWNS} §8(mín ${MIN_ARENA_SPAWNS})\n` +
      `§f• Snapshot: ${snapTxt}\n` +
      `§f• Modo: ${cfg.mode === ARENA_MODE.KIT ? "§aKit Automático" : "§6Pirotecnia Propia"}`
    )
    .button("📍 Marcar Esquina 1 (Pos1)")
    .button("📍 Marcar Esquina 2 (Pos2)")
    .button("🏛️ Fijar Lobby / Espectadores")
    .button(`🎯 Añadir Spawn de Arena (${cfg.spawns.length}/${MAX_ARENA_SPAWNS})`)
    .button("📸 Guardar Snapshot de Arena")
    .button("♻ Restaurar Arena Ahora")
    .button(`⚙️ Modo: ${cfg.mode === ARENA_MODE.KIT ? "Kit Automático" : "Trae tu Pirotecnia"}`)
    .button("🧹 Limpiar Spawns de Arena")
    .button("🔙 Volver");

  safeOpenForm(player, form, (res) => {
    const fresh = getArenaConfig();
    if (res.selection === 0 || res.selection === 1) {
      const pt = cleanPoint(player.location, player.dimension.id);
      if (!pt) return;
      const nextPos1 = res.selection === 0 ? pt : fresh.pos1;
      const nextPos2 = res.selection === 1 ? pt : fresh.pos2;
      if (nextPos1 && nextPos2) {
        const boxRes = computeNormalizedBox(nextPos1, nextPos2, pt.dimension);
        if (!boxRes.ok) {
          player.sendMessage(`${ARENA_PREFIX} §c${boxRes.error}`);
          openArenaAdminMenu(player);
          return;
        }
        saveArenaConfig({ ...fresh, pos1: nextPos1, pos2: nextPos2 }, false);
        player.sendMessage(`${ARENA_PREFIX} §aEsquina ${res.selection + 1} guardada. Volumen: §f${boxRes.box.volume.toLocaleString("en-US")} bloques§a.`);
      } else {
        saveArenaConfig({ ...fresh, pos1: nextPos1, pos2: nextPos2 }, false);
        player.sendMessage(`${ARENA_PREFIX} §aEsquina ${res.selection + 1} guardada (${pt.x}, ${pt.y}, ${pt.z}). Marca la otra esquina.`);
      }
      openArenaAdminMenu(player);
    } else if (res.selection === 2) {
      if (fresh.box && isPointInBox(player.dimension.id, player.location, fresh.box, 0)) {
        player.sendMessage(`${ARENA_PREFIX} §cEl Lobby debe estar FUERA del cubo destructible de la Arena.`);
        openArenaAdminMenu(player);
        return;
      }
      const lobbyPt = cleanSpawnPoint(player.location, player.dimension.id);
      saveArenaConfig({ ...fresh, lobby: lobbyPt }, false);
      player.sendMessage(`${ARENA_PREFIX} §aLobby guardado en (${lobbyPt.x}, ${lobbyPt.y}, ${lobbyPt.z}).`);
      openArenaAdminMenu(player);
    } else if (res.selection === 3) {
      if (!fresh.box || !isPointInBox(player.dimension.id, player.location, fresh.box, 1)) {
        player.sendMessage(`${ARENA_PREFIX} §cEl spawn debe estar dentro del volumen interior de la Arena.`);
        openArenaAdminMenu(player);
        return;
      }
      if (fresh.spawns.length >= MAX_ARENA_SPAWNS) {
        player.sendMessage(`${ARENA_PREFIX} §cMáximo ${MAX_ARENA_SPAWNS} spawns alcanzado.`);
        openArenaAdminMenu(player);
        return;
      }
      const sp = cleanSpawnPoint(player.location, player.dimension.id);
      saveArenaConfig({ ...fresh, spawns: [...fresh.spawns, sp] }, false);
      player.sendMessage(`${ARENA_PREFIX} §aSpawn #${fresh.spawns.length + 1} agregado.`);
      openArenaAdminMenu(player);
    } else if (res.selection === 4) {
      startArenaSnapshotScan(player);
    } else if (res.selection === 5) {
      if (arenaRuntime.status === ARENA_STATUS.ACTIVE) {
        player.sendMessage(`${ARENA_PREFIX} §cNo se puede restaurar mientras hay una ronda ACTIVE.`);
        return;
      }
      startArenaRestore(player);
    } else if (res.selection === 6) {
      const nextMode = fresh.mode === ARENA_MODE.KIT ? ARENA_MODE.OWN : ARENA_MODE.KIT;
      saveArenaConfig({ ...fresh, mode: nextMode }, false);
      player.sendMessage(`${ARENA_PREFIX} §fModo cambiado a: §e${nextMode === ARENA_MODE.KIT ? "Kit de Arena Automático" : "Trae tu Propia Pirotecnia"}§f.`);
      openArenaAdminMenu(player);
    } else if (res.selection === 7) {
      saveArenaConfig({ ...fresh, spawns: [] }, false);
      player.sendMessage(`${ARENA_PREFIX} §eSpawns de Arena limpiados.`);
      openArenaAdminMenu(player);
    } else {
      openArenaMenu(player);
    }
  });
}

function openArenaMenu(player) {
  if (!isValidPlayer(player)) return;
  if (!requireArenaHydratedOrWarn(player)) return;
  const cfg = getArenaConfig();
  const snap = getArenaSnapshot();
  const ready = isArenaReady(cfg, snap);
  const inQueue = arenaRuntime.queue.includes(player.id);
  const isAdmin = isPyroAdmin(player);

  const form = new ActionFormData()
    .title("§c§l🏟 Arena PvP de Pirotecnia")
    .body(
      `§f• Estado: ${getArenaStatusBadge(arenaRuntime.status)}\n` +
      `§f• Modo: ${cfg.mode === ARENA_MODE.KIT ? "§aKit Automático (6 ranuras)" : "§6Trae tu Pirotecnia"}\n` +
      `§f• Premio: §a$${ARENA_WIN_REWARD.toLocaleString("en-US")} §7victoria + §e$${ARENA_KILL_REWARD} §7por baja\n` +
      `§f• Duración: §e3 min §8| §fCola actual: §b${arenaRuntime.queue.length} jugador(es)` +
      (!ready ? "\n\n§c⚠ Arena en mantenimiento (pendiente de configuración admin)." : "")
    );

  const actions = [];
  form.button(inQueue ? "§c🚪 Salir de la Cola" : "§a⚔️ Unirse a la Cola");
  actions.push("toggle_queue");

  if (isAdmin) {
    form.button("§d🧪 Iniciar Ronda de Prueba (1 jugador)");
    actions.push("test_round");
  }
  form.button("§6🏆 Top 10 Campeones de Arena");
  actions.push("top");
  form.button("§b📜 Reglas rápidas de la Arena");
  actions.push("rules");
  if (isAdmin) {
    form.button("§4⚙ Administrar Arena");
    actions.push("admin");
  }

  safeOpenForm(player, form, (res) => {
    const act = actions[res.selection];
    if (act === "toggle_queue") {
      if (!ready) {
        player.sendMessage(`${ARENA_PREFIX} §cLa Arena aún no está configurada por un administrador.`);
        return;
      }
      if (arenaRuntime.status === ARENA_STATUS.ACTIVE || arenaRuntime.status === ARENA_STATUS.RESTORING) {
        player.sendMessage(`${ARENA_PREFIX} §eLa Arena está ocupada (${getArenaStatusBadge(arenaRuntime.status)}§e). Espera un momento.`);
        return;
      }
      const existingIdx = arenaRuntime.queue.indexOf(player.id);
      if (existingIdx !== -1) {
        arenaRuntime.queue.splice(existingIdx, 1);
        player.sendMessage(`${ARENA_PREFIX} §eSaliste de la cola de la Arena.`);
        if (arenaRuntime.queue.length < 2) {
          cancelArenaCountdown();
          arenaRuntime.status = arenaRuntime.queue.length > 0 ? ARENA_STATUS.QUEUED : ARENA_STATUS.IDLE;
        }
        return;
      }
      if (cfg.mode === ARENA_MODE.KIT) {
        const inv = player.getComponent("minecraft:inventory")?.container;
        const free = countEmptyInventorySlots(inv);
        if (free < ARENA_MIN_FREE_SLOTS) {
          const need = ARENA_MIN_FREE_SLOTS - free;
          player.sendMessage(`${ARENA_PREFIX} §cLibera §e${need} ranura(s) más §7en tu inventario (requiere ${ARENA_MIN_FREE_SLOTS} libres).`);
          return;
        }
      }
      arenaRuntime.queue.push(player.id);
      if (arenaRuntime.status === ARENA_STATUS.IDLE) arenaRuntime.status = ARENA_STATUS.QUEUED;
      player.sendMessage(`${ARENA_PREFIX} §aTe uniste a la cola (§f${arenaRuntime.queue.length}§a en espera).`);
      if (arenaRuntime.queue.length >= 2) startArenaQueueCountdown();
    } else if (act === "test_round") {
      if (!ready) {
        player.sendMessage(`${ARENA_PREFIX} §cConfigura esquinas, lobby, spawns y snapshot antes de probar.`);
        return;
      }
      if (arenaRuntime.status === ARENA_STATUS.ACTIVE || arenaRuntime.status === ARENA_STATUS.RESTORING) {
        player.sendMessage(`${ARENA_PREFIX} §cEspera a que termine el ciclo actual de la Arena.`);
        return;
      }
      cancelArenaCountdown();
      beginArenaRound(true, player);
    } else if (act === "top") {
      openArenaLeaderboard(player);
    } else if (act === "rules") {
      openArenaRules(player);
    } else if (act === "admin") {
      openArenaAdminMenu(player);
    }
  });
}

// === PANEL DE CONTROL ADMIN (/s:caos) ===

function giveKitPhase12(player) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  let dropped = false;
  const singleQtyItems = new Set([
    ITEM_BAZUCA_COHETE,
    ITEM_TRABUCO_CHISPAS,
    ITEM_BATERIA_CAOS,
    ITEM_DETONADOR_REMOTO,
    ITEM_BATERIA_APOCALIPSIS,
  ]);
  for (const id of PHASE12_PYRO_ITEMS) {
    const qty = singleQtyItems.has(id) ? 1 : (id === ITEM_TORITO_INFERNAL ? 2 : 4);
    const leftover = inv.addItem(new ItemStack(id, qty));
    if (leftover) {
      player.dimension.spawnItem(leftover, player.location);
      dropped = true;
    }
  }
  const gunLeft = inv.addItem(new ItemStack("minecraft:gunpowder", 32));
  if (gunLeft) player.dimension.spawnItem(gunLeft, player.location);
  const papLeft = inv.addItem(new ItemStack("minecraft:paper", 16));
  if (papLeft) player.dimension.spawnItem(papLeft, player.location);

  player.sendMessage(`${PREFIX} §a¡Kit Fase 1–2 (22 Ítems + pólvora/papel) entregado!${dropped ? " §e(Excedente al suelo)" : ""}`);
}

function giveKitPhase3(player) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  let dropped = false;
  for (const id of PHASE3_PYRO_ITEMS) {
    const qty = id === ITEM_BATERIA_SUPERNOVA ? 1 : (id === ITEM_TORNADO_FUEGO || id === ITEM_RAYO_ORBITAL ? 2 : 4);
    const leftover = inv.addItem(new ItemStack(id, qty));
    if (leftover) {
      player.dimension.spawnItem(leftover, player.location);
      dropped = true;
    }
  }
  player.sendMessage(`${PREFIX} §d¡Kit Arsenal Prohibido Fase 3 (10 Ítems) entregado!${dropped ? " §e(Excedente al suelo)" : ""}`);
}

function giveKitPhase4A(player) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  let dropped = false;
  for (const id of PHASE4A_PYRO_ITEMS) {
    const qty = (id === ITEM_DRAGON_FUEGO || id === ITEM_PRISMA_LASER || id === ITEM_LLUVIA_METEOROS || id === ITEM_BOMBA_CRONO) ? 2 : 4;
    const leftover = inv.addItem(new ItemStack(id, qty));
    if (leftover) {
      player.dimension.spawnItem(leftover, player.location);
      dropped = true;
    }
  }
  player.sendMessage(`${PREFIX} §b¡Kit Fase 4A · Furia Cinética (9 Ítems) entregado!${dropped ? " §e(Excedente al suelo)" : ""}`);
}

function giveKitPhase4B(player) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  if (!inv) return;
  let dropped = false;
  for (const id of PHASE4B_PYRO_ITEMS) {
    const qty = id === ITEM_BATERIA_ARMAGEDON ? 1 : (id === ITEM_TORRETA_PIROTECNICA ? 2 : 4);
    const leftover = inv.addItem(new ItemStack(id, qty));
    if (leftover) {
      player.dimension.spawnItem(leftover, player.location);
      dropped = true;
    }
  }
  player.sendMessage(`${PREFIX} §e¡Kit Fase 4B · Hito 50 (9 Ítems) entregado!${dropped ? " §e(Excedente al suelo)" : ""}`);
}

function disarmAllPyroInRadius(player, radius = 48) {
  const dim = player.dimension;
  const pos = player.location;
  let removed = 0;
  try {
    const props = dim.getEntities({ type: PROP_ENTITY_ID, location: pos, maxDistance: radius });
    for (const ent of props) {
      if (!isValidEntity(ent)) continue;
      activeMines.delete(ent.id);
      activeBarrels.delete(ent.id);
      activeC4.delete(ent.id);
      activeCatapults.delete(ent.id);
      activeChaosCakes.delete(ent.id);
      activeInfernalToritos.delete(ent.id);
      if (activeTurrets.has(ent.id)) {
        const t = activeTurrets.get(ent.id);
        if (t) t.cancelled = true;
        activeTurrets.delete(ent.id);
      }
      if (activePinatas.has(ent.id)) {
        const p = activePinatas.get(ent.id);
        if (p) p.cancelled = true;
        activePinatas.delete(ent.id);
      }
      for (const [aid, ast] of activeAirstrikes.entries()) {
        if (ast.entityId === ent.id) activeAirstrikes.delete(aid);
      }
      for (const mapRef of [activeSingularities, activeStorms, activeTornadoes, activeOrbitals, activeWheels, activeDragons, activePrisms, activeMeteorShowers, activeChronoDomes, activeDominoBombs, activeDrones, activePortals, activeBlizzards, activeSawblades]) {
        for (const [k, st] of mapRef.entries()) {
          if (st.entityId === ent.id) {
            st.cancelled = true;
            mapRef.delete(k);
          }
        }
      }
      try {
        ent.remove();
        removed++;
      } catch (e) {}
    }
  } catch (e) {}
  for (const [cid, cl] of activeToxicClouds.entries()) {
    if (cl.dimId === dim.id && Math.hypot(cl.center.x - pos.x, cl.center.y - pos.y, cl.center.z - pos.z) <= radius) {
      cl.cancelled = true;
      activeToxicClouds.delete(cid);
      removed++;
    }
  }
  player.sendMessage(`${PREFIX} §aDetenidos y desarmados §f${removed} §aartefactos/nubes activas (minas, C4, torretas, drones, portales, piñatas, sierras, ventiscas y baterías) en radio ${radius}m.`);
}

function openCaosAdminMenu(player) {
  if (!isPyroAdmin(player)) {
    player.sendMessage(`${PREFIX} §cSolo los administradores pueden abrir /${COMMAND_NAMESPACE}:caos.`);
    return;
  }
  const blockBreak = isBlockBreakEnabled();
  const playerDmg = isPlayerDamageEnabled();
  const lethalitySpec = getLethalityModeSpec(getLethalityMode());

  const form = new ActionFormData()
    .title("§4§l☠ Panel Pirotecnia Clandestina")
    .body(
      `§7Control en vivo del sistema explosivo (50 ítems · v1.5.0):\n` +
      `§f• Destrucción de Bloques: ${blockBreak ? "§aON" : "§cOFF"}\n` +
      `§f• Daño a Jugadores: ${playerDmg ? "§aON" : "§cOFF"}\n` +
      `§f• Letalidad ("Modo Terror"): §e${lethalitySpec.label}\n` +
      `§8Minas: ${activeMines.size}/${MAX_ACTIVE_MINES} | Catap: ${activeCatapults.size}/${MAX_ACTIVE_CATAPULTS} | Barr: ${activeBarrels.size}/${MAX_ACTIVE_BARRELS} | C4: ${activeC4.size}/${MAX_ACTIVE_C4_GLOBAL}\n` +
      `§8Dron: ${activeDrones.size}/${MAX_ACTIVE_DRONES} | Tor: ${activeTurrets.size}/${MAX_ACTIVE_TURRETS} | Port: ${activePortals.size}/${MAX_ACTIVE_PORTALS} | Piñ: ${activePinatas.size}/${MAX_ACTIVE_PINATAS}\n` +
      `§8Sierr: ${activeSawblades.size}/${MAX_ACTIVE_SAWBLADES} | Vent: ${activeBlizzards.size}/${MAX_ACTIVE_BLIZZARDS} | Bat: ${activeChaosCakes.size}/${MAX_ACTIVE_CHAOS_CAKES}`
    )
    .button(`Destrucción de Bloques: ${blockBreak ? "§aON" : "§cOFF"}`)
    .button(`Daño a Jugadores: ${playerDmg ? "§aON" : "§cOFF"}`)
    .button(`🔥 Letalidad: ${lethalitySpec.shortLabel}`)
    .button("§6Kit Fase 1–2 (22 ítems)")
    .button("§dKit Arsenal Prohibido Fase 3 (10 ítems)")
    .button("§bKit Fase 4A · Furia Cinética (9 ítems)")
    .button("§eKit Fase 4B · Hito 50 (9 ítems)")
    .button("§cDetener/Desarmar TODO en radio 48");

  safeOpenForm(player, form, (res) => {
    if (res.selection === 0) {
      const next = !isBlockBreakEnabled();
      setWorldToggle(DP_BLOCK_BREAK, next);
      player.sendMessage(`${PREFIX} §fDestrucción de Bloques: ${next ? "§aACTIVADA" : "§cDESACTIVADA"}§f.`);
      openCaosAdminMenu(player);
    } else if (res.selection === 1) {
      const next = !isPlayerDamageEnabled();
      setWorldToggle(DP_PLAYER_DAMAGE, next);
      player.sendMessage(`${PREFIX} §fDaño a Jugadores: ${next ? "§aACTIVADO" : "§cDESACTIVADO"}§f.`);
      openCaosAdminMenu(player);
    } else if (res.selection === 2) {
      const nextMode = setLethalityMode(cycleLethalityMode(getLethalityMode()));
      const nextSpec = getLethalityModeSpec(nextMode);
      player.sendMessage(`${PREFIX} §e🔥 Letalidad cambiada a: §f${nextSpec.label}§e.`);
      openCaosAdminMenu(player);
    } else if (res.selection === 3) {
      giveKitPhase12(player);
    } else if (res.selection === 4) {
      giveKitPhase3(player);
    } else if (res.selection === 5) {
      giveKitPhase4A(player);
    } else if (res.selection === 6) {
      giveKitPhase4B(player);
    } else if (res.selection === 7) {
      disarmAllPyroInRadius(player, 48);
    }
  });
}

try {
  if (system.beforeEvents?.startup) {
    system.beforeEvents.startup.subscribe((event) => {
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
            name: `${COMMAND_NAMESPACE}:caos`,
            description: "Abre el Panel Admin de Pirotecnia Clandestina",
            permissionLevel: ADMIN_PERMISSION,
          },
          (origin) => {
            const sender = origin?.sourceEntity;
            if (!isValidPlayer(sender)) {
              return { status: CustomCommandStatus.Failure, message: "Este comando solo puede usarse por jugadores." };
            }
            if (!isPyroAdmin(sender)) {
              return { status: CustomCommandStatus.Failure, message: "No tienes permisos de administrador." };
            }
            system.run(() => openCaosAdminMenu(sender));
            return { status: CustomCommandStatus.Success, message: "Abriendo panel de Pirotecnia Clandestina." };
          }
        );
      } catch (e) {
        ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "registerCaosCommand", category: "startup" });
      }
      try {
        register(
          {
            name: `${COMMAND_NAMESPACE}:arena`,
            description: "Arena PvP de Pirotecnia auto-regenerable",
            permissionLevel: CommandPermissionLevel.Any,
          },
          (origin) => {
            const sender = origin?.sourceEntity;
            if (!isValidPlayer(sender)) {
              return { status: CustomCommandStatus.Failure, message: "Este comando solo puede usarse por jugadores." };
            }
            system.run(() => openArenaMenu(sender));
            return { status: CustomCommandStatus.Success, message: "Abriendo Arena PvP de Pirotecnia." };
          }
        );
      } catch (e) {
        ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "registerArenaCommand", category: "startup" });
      }
    });
  }
} catch (e) {
  ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "startupSubscribe", category: "startup" });
}
