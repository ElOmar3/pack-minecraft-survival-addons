import { ErrorReporter } from "./ErrorReporter.js";
import {
  CommandPermissionLevel,
  CustomCommandStatus,
  EnchantmentTypes,
  EntityDamageCause,
  EquipmentSlot,
  GameMode,
  ItemStack,
  MolangVariableMap,
  PlayerPermissionLevel,
  system,
  world,
} from "@minecraft/server";
import { ActionFormData, FormCancelationReason } from "@minecraft/server-ui";
import {
  ADDON_ID,
  ARCANE_TABLES_DB_KEY,
  AUTO_SMELT_ORES,
  BLAST_RESIST_PROP,
  CUSTOM_ENCHANTS,
  CUSTOM_ENCHANT_ORDER,
  DISENCHANT_COST_MONEY,
  GATHERING_CROP_STATES,
  GUNPOWDER_SAVE_PROP,
  HOSTILE_MOBS,
  MAX_ARCANE_TABLES_PER_PLAYER,
  MAX_CUSTOM_ENCHANTS_PER_ITEM,
  MAX_SCOREBOARD_BALANCE,
  MAX_SKILL_LEVEL,
  MINING_BLOCK_XP,
  MINING_ORE_EXTRA_DROP,
  PLACED_BLOCK_RING_LIMIT,
  PROP_ENTITY_ID,
  PROP_VARIANT_ARCANE_TABLE,
  PlacedBlockRingBuffer,
  RPG_SKILLS,
  RPG_SKILLS_DB_KEY,
  RPG_SKILL_ORDER,
  applyCustomEnchantToLore,
  awardRpgSkillXp,
  buildInscribedScrollData,
  canApplyCustomEnchantToLore,
  classifyEnchantableItem,
  cleanDisplayName,
  computeSkillPassiveBonuses,
  computeTotalBlastResistance,
  ensurePlayerRpgProfile,
  evaluateArcaneTablePlacementPermission,
  formatArcaneTableNameTag,
  formatCustomEnchantLoreLine,
  formatDimShort,
  formatProgressBar,
  getCustomEnchantLevel,
  getEnchantUpgradeCost,
  getTopRpgPlayers,
  levelToRoman,
  matchDimensionId,
  normalizeArcaneTablesDb,
  normalizePlayerName,
  normalizeRpgSkillsDb,
  parseCustomEnchantsFromLore,
  parseScrollCustomEnchant,
  removeCustomEnchantFromLore,
  safeJsonParse,
  xpRequiredForLevel,
} from "./SurvivalRpgLogic.js";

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
globalThis.__sqlite_local_addons_v3__.add("survival_rpg_addon");
globalThis.__sqlite_sync_complete_v2__.delete("survival_rpg_addon");
globalThis.__sqlite_request_sync_v3__("survival_rpg_addon", 0);
system.runTimeout(() => {
  // Si BDS descartó los stdin emitidos durante el arranque inicial, se re-solicita en vivo en tick 20.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("survival_rpg_addon");
    if (state && !state.complete && !state.degraded && (!state.lastPacketAt || (Date.now() - state.lastPacketAt) >= 1500)) {
      globalThis.__sqlite_request_sync_v3__("survival_rpg_addon", 1);
    }
  } catch (e) {}
}, 20);
system.runTimeout(() => {
  // Los relays V2 no entregaban una confirmación ordenada durante /reload.
  // Se solicita una sola reconciliación; con el relay V3 no hay segunda carga.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("survival_rpg_addon");
    if (!state || (!state.complete && Number(state.protocol || 0) < 3)) globalThis.__sqlite_request_sync_v3__("survival_rpg_addon", 2);
  } catch (e) {}
}, 120);
system.runTimeout(() => {
  // Sin demonio (mundo importado sin bridge) se opera en modo degradado tras ~10s: RAM es la fuente de verdad,
  // pero marcando escrituras unhydrated=true para que el demonio nunca permita vaciar la BD si llega tarde.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("survival_rpg_addon");
    if (state && !state.complete) {
      state.degraded = true;
      globalThis.__sqlite_sync_complete_v2__.set("survival_rpg_addon", Date.now());
      globalThis.__sqlite_flush_pending_v3__("survival_rpg_addon", true);
    }
  } catch (e) {}
}, 200);
system.runTimeout(() => {
  // Reconciliación tardía por si BDS demoró >10s en habilitar el transporte de comandos.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("survival_rpg_addon");
    if (state && !state.complete && !state.lastPacketAt) {
      try { console.warn("[SQLITE_REQUEST_SYNC] " + JSON.stringify({ addon: "survival_rpg_addon", protocol: 3, attempt: 3 })); } catch (e) {}
    }
  } catch (e) {}
}, 400);
// === FIN PERSISTENCIA SQLITE PUENTE V3 ===

console.warn("[Survival+] Addon survival_rpg_addon v1.0.0 cargado.");

const COMMAND_NAMESPACE = "s";
const SYNCING_MSG = "§eSincronizando datos RPG, intenta en 2 segundos...";
const ARMOR_SLOTS = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet];

// Estado en RAM acotado y locks atomicos
const placedBlocks = new PlacedBlockRingBuffer(PLACED_BLOCK_RING_LIMIT);
const processedDropEntityIds = new Set();
const applyingBonusDamageTargetIds = new Set();
const activeTableLocks = new Set();
const activePlacementLocks = new Set();
const interactCooldowns = new Map();
const vampirismCooldowns = new Map();
const vitalTouchCooldowns = new Map();
const defenseXpCooldowns = new Map();
const agilityDodgeCooldowns = new Map();
const engineeringXpCooldowns = new Map();
const pyroUseXpCooldowns = new Map();
const lastExplorationPos = new Map();

let cachedRpgDb = null;
let rpgDbDirty = false;
let repairCycleCount = 0;

// === SET DE ITEMS PIROTECNICOS DE PYRO_COMBAT_ADDON PARA XP INGENIERIA ===
const PYRO_ENGINEERING_ITEMS = new Set([
  "fcx:cara_diablo", "fcx:garra_tigre", "fcx:bomba_napalm", "fcx:mina_cebollon",
  "fcx:bazuca_cohete", "fcx:trabuco_chispas", "fcx:vela_belica", "fcx:buscapies_cazador",
  "fcx:barril_polvora", "fcx:manojo_dinamita", "fcx:mortero_artilleria", "fcx:bateria_caos_50",
  "fcx:bomba_cegadora", "fcx:granada_criogenica", "fcx:bomba_impulso", "fcx:torpedo_agua",
  "fcx:carga_c4_polvora", "fcx:detonador_remoto", "fcx:taladro_tunel", "fcx:torito_infernal",
  "fcx:lluvia_cohetes", "fcx:bateria_apocalipsis_150",
  "fcx:bomba_singularidad", "fcx:cohete_tormenta", "fcx:bomba_sismica", "fcx:tornado_fuego",
  "fcx:rayo_orbital", "fcx:bomba_antigravedad", "fcx:geiser_magma", "fcx:esfera_plasma",
  "fcx:enjambre_cohetes", "fcx:bateria_supernova_300",
  "fcx:rueda_catalina", "fcx:dragon_fuego", "fcx:prisma_laser", "fcx:cohete_helice",
  "fcx:bomba_toxica", "fcx:lluvia_meteoros", "fcx:mina_catapulta", "fcx:bomba_domino",
  "fcx:bomba_crono",
  "fcx:dron_kamikaze", "fcx:bomba_portal", "fcx:torreta_pirotecnica", "fcx:pinata_explosiva",
  "fcx:cadena_tesla", "fcx:disco_sierra", "fcx:ventisca_glacial", "fcx:fiesta_confeti",
  "fcx:bateria_armagedon_500",
]);

const LOG_BLOCK_TYPES = new Set([
  "minecraft:oak_log", "minecraft:spruce_log", "minecraft:birch_log", "minecraft:jungle_log",
  "minecraft:acacia_log", "minecraft:dark_oak_log", "minecraft:mangrove_log", "minecraft:cherry_log",
  "minecraft:pale_oak_log", "minecraft:crimson_stem", "minecraft:warped_stem",
]);

const ENGINEERING_ORE_XP = Object.freeze({
  "minecraft:coal_ore": 4,
  "minecraft:deepslate_coal_ore": 4,
  "minecraft:copper_ore": 5,
  "minecraft:deepslate_copper_ore": 5,
  "minecraft:redstone_ore": 7,
  "minecraft:lit_redstone_ore": 7,
  "minecraft:deepslate_redstone_ore": 8,
  "minecraft:lit_deepslate_redstone_ore": 8,
  "minecraft:quartz_ore": 6,
});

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
    onSubmit(response);
  }).catch((err) => {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "safeOpenForm", category: "ui" });
    if (typeof onCancel === "function") onCancel();
  });
}

function isPlayerOp(player) {
  if (!player) return false;
  try {
    if (player.playerPermissionLevel === PlayerPermissionLevel.Operator) return true;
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

function getDimensionSafe(dimId) {
  const id = String(dimId || "minecraft:overworld");
  try {
    return world.getDimension(id);
  } catch (e) {
    return world.getDimension("overworld");
  }
}

function getProtectionContext(player) {
  const spawnX = globalThis.__sqlite_get_prop_v2__?.("home_spawn_addon", "world", "spawn_x");
  const spawnY = globalThis.__sqlite_get_prop_v2__?.("home_spawn_addon", "world", "spawn_y");
  const spawnZ = globalThis.__sqlite_get_prop_v2__?.("home_spawn_addon", "world", "spawn_z");
  const spawnDim = globalThis.__sqlite_get_prop_v2__?.("home_spawn_addon", "world", "spawn_dimension");
  const hasSpawn = Number.isFinite(Number(spawnX)) && Number.isFinite(Number(spawnZ));

  let protReady = true;
  if (typeof globalThis.__sqlite_is_hydrated_v3__ === "function") {
    protReady = Boolean(globalThis.__sqlite_is_hydrated_v3__("protection_addon"));
  }
  const rawZones = globalThis.__sqlite_get_prop_v2__?.("protection_addon", "world", "protecciones_db");
  const zones = safeJsonParse(rawZones, []);
  return {
    isOp: isPlayerOp(player),
    protectionReady: protReady,
    zones: Array.isArray(zones) ? zones : [],
    spawn: hasSpawn ? { x: Number(spawnX), y: Number(spawnY || 64), z: Number(spawnZ), dimension: String(spawnDim || "minecraft:overworld") } : null,
  };
}

function snapCardinalYaw(rawYaw) {
  const norm = ((Number(rawYaw || 0) % 360) + 360) % 360;
  return Math.round(norm / 90) * 90;
}

function spawnSurvivalParticle(dim, particleId, pos, rgb = [0.78, 0.34, 1.0]) {
  if (!dim || !pos) return;
  try {
    const vars = new MolangVariableMap();
    vars.setFloat("variable.r", rgb[0]);
    vars.setFloat("variable.g", rgb[1]);
    vars.setFloat("variable.b", rgb[2]);
    dim.spawnParticle(particleId, pos, vars);
  } catch (e) {}
}

// === ECONOMIA COMPARTIDA CON CURRENCY_ADDON ===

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
    txType: String(type || "survival_rpg"),
    amount: Math.max(0, Math.floor(Number(amount) || 0)),
    details: String(details || ""),
  });
}

function getEffectiveBalance(player) {
  const cash = readMoneyScore(player);
  const debitOn = Boolean(globalThis.__sqlite_get_prop_v2__?.("currency_addon", player, "bank_debit_card_enabled_v1") ?? true);
  const savings = debitOn ? readLiveBankSavings(player) : 0;
  return { cash, savings, maxSinglePayment: Math.max(cash, savings) };
}

function chargePlayerEconomy(player, cost, reason) {
  const rawNum = Number(cost);
  if (!Number.isSafeInteger(rawNum) || rawNum < 0) return { ok: false };
  const price = rawNum;
  if (price === 0) return { ok: true, method: "free" };
  const cash = readMoneyScore(player);
  if (cash >= price) {
    if (!writeMoneyScore(player, cash - price)) return { ok: false };
    logBankTransaction(player.name, "survival_rpg", price, reason);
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
      txType: "survival_rpg",
      details: `${reason} (Débito)`,
    });
    notifyCurrencyWealthPing(player.name);
    return { ok: true, method: "debit", before: savings, after: nextSavings };
  }
  return { ok: false, cash, savings };
}

function refundPlayerEconomy(player, amount, payRes) {
  const rawAmt = Number(amount);
  if (!Number.isSafeInteger(rawAmt) || rawAmt <= 0 || !payRes?.ok) return;
  const amt = rawAmt;
  if (payRes.method === "cash") {
    if (writeMoneyScore(player, readMoneyScore(player) + amt)) {
      notifyCurrencyWealthPing(player.name);
    }
  } else if (payRes.method === "debit") {
    const curSavings = readLiveBankSavings(player);
    const nextSav = curSavings + amt;
    writeLiveBankSavings(player, nextSav);
    notifyCurrencyTx({
      action: "debit_adjust",
      playerName: player.name,
      delta: amt,
      after: nextSav,
      txType: "reembolso_survival_rpg",
      details: "Reembolso automático a ahorros (Débito)",
    });
    notifyCurrencyWealthPing(player.name);
  }
}

// === PERSISTENCIA SQLITE V3 (RPG SKILLS + MESAS ARCANAS) ===

function getRpgDb() {
  if (!isAddonHydrated()) return {};
  if (cachedRpgDb !== null) return cachedRpgDb;
  const raw = globalThis.__sqlite_get_prop_v2__?.(ADDON_ID, "world", RPG_SKILLS_DB_KEY);
  cachedRpgDb = normalizeRpgSkillsDb(raw);
  return cachedRpgDb;
}

function reloadRpgDbFromStore() {
  const raw = globalThis.__sqlite_get_prop_v2__?.(ADDON_ID, "world", RPG_SKILLS_DB_KEY);
  cachedRpgDb = normalizeRpgSkillsDb(raw);
  rpgDbDirty = false;
  return cachedRpgDb;
}

function flushRpgDb(immediate = false) {
  if (!isAddonHydrated()) return;
  const db = getRpgDb();
  if (!db || Object.keys(db).length === 0) return;
  globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, "world", RPG_SKILLS_DB_KEY, db, {
    immediate: Boolean(immediate),
  });
  rpgDbDirty = false;
}

function getOrCreatePlayerProfile(player) {
  if (!Boolean(player?.isValid)) return null;
  const db = getRpgDb();
  const pKey = normalizePlayerName(player.name);
  if (!pKey) return null;
  return ensurePlayerRpgProfile(db, pKey, player.name);
}

function loadArcaneTablesDb() {
  const raw = globalThis.__sqlite_get_prop_v2__?.(ADDON_ID, "world", ARCANE_TABLES_DB_KEY);
  return normalizeArcaneTablesDb(raw);
}

function saveArcaneTablesDb(db, intentionalEmpty = false) {
  const clean = normalizeArcaneTablesDb(db);
  const empty = Object.keys(clean).length === 0;
  globalThis.__sqlite_set_prop_v2__?.(ADDON_ID, "world", ARCANE_TABLES_DB_KEY, clean, {
    immediate: true,
    intentional: Boolean(intentionalEmpty && empty),
  });
}

// === HELPERS DE INVENTARIO, EQUIPO Y PROPS 3D ===

function getContainer(player) {
  return player?.getComponent?.("minecraft:inventory")?.container || null;
}

function getEquippable(player) {
  return player?.getComponent?.("minecraft:equippable") || null;
}

function getMainhandItem(player) {
  try {
    return getEquippable(player)?.getEquipment?.(EquipmentSlot.Mainhand) || null;
  } catch (e) {
    return null;
  }
}

function setMainhandItem(player, stack) {
  try {
    getEquippable(player)?.setEquipment?.(EquipmentSlot.Mainhand, stack);
    return true;
  } catch (e) {
    return false;
  }
}

function getItemLoreSafe(item) {
  if (!item) return [];
  try {
    return typeof item.getLore === "function" ? (item.getLore() || []) : [];
  } catch (e) {
    return [];
  }
}

function getToolVanillaEnchants(item) {
  const out = { silkTouch: false, list: [] };
  if (!item) return out;
  try {
    const comp = item.getComponent?.("minecraft:enchantable");
    const list = comp?.getEnchantments?.() || [];
    for (const e of list) {
      const id = String(e?.type?.id || e?.type || "");
      const lvl = Math.max(1, Math.floor(Number(e?.level) || 1));
      out.list.push({ id, level: lvl, raw: e });
      if (id.toLowerCase().includes("silk_touch")) out.silkTouch = true;
    }
  } catch (e) {}
  return out;
}

function countItemInContainer(container, typeId, filterFn = null) {
  if (!container) return 0;
  let total = 0;
  for (let i = 0; i < container.size; i++) {
    const it = container.getItem(i);
    if (!it || it.typeId !== typeId) continue;
    if (filterFn && !filterFn(it)) continue;
    total += it.amount;
  }
  return total;
}

function consumeItemsFromContainer(container, typeId, amountNeeded, filterFn = null) {
  if (!container || amountNeeded <= 0) return { ok: true, rollback: () => {} };
  if (countItemInContainer(container, typeId, filterFn) < amountNeeded) return { ok: false };
  const snapshot = [];
  let rem = amountNeeded;
  for (let i = 0; i < container.size && rem > 0; i++) {
    const it = container.getItem(i);
    if (!it || it.typeId !== typeId) continue;
    if (filterFn && !filterFn(it)) continue;
    const take = Math.min(rem, it.amount);
    snapshot.push({ slot: i, clone: it.clone() });
    if (it.amount <= take) container.setItem(i, undefined);
    else {
      const upd = it.clone();
      upd.amount -= take;
      container.setItem(i, upd);
    }
    rem -= take;
  }
  return {
    ok: rem === 0,
    rollback: () => {
      for (const s of snapshot) {
        try { container.setItem(s.slot, s.clone); } catch (e) {}
      }
    },
  };
}

function consumeOneFromMainhandOrInv(player, typeId) {
  const main = getMainhandItem(player);
  if (main && main.typeId === typeId) {
    if (main.amount <= 1) return setMainhandItem(player, undefined);
    const upd = main.clone();
    upd.amount -= 1;
    return setMainhandItem(player, upd);
  }
  const container = getContainer(player);
  return consumeItemsFromContainer(container, typeId, 1).ok;
}

function simulateContainerFitAfterConsume(container, stacksToAdd, consumeSpec = null) {
  if (!container) return false;
  const virtualSlots = [];
  let pendingConsume = consumeSpec ? Number(consumeSpec.amount || 0) : 0;
  for (let i = 0; i < container.size; i++) {
    const it = container.getItem(i);
    if (!it) {
      virtualSlots.push(null);
      continue;
    }
    let amt = it.amount;
    if (pendingConsume > 0 && it.typeId === consumeSpec.typeId && (!consumeSpec.filterFn || consumeSpec.filterFn(it))) {
      const take = Math.min(pendingConsume, amt);
      amt -= take;
      pendingConsume -= take;
    }
    virtualSlots.push(amt > 0 ? { item: it, amount: amt, max: Math.max(1, Number(it.maxAmount || 64)) } : null);
  }
  if (pendingConsume > 0) return false;

  for (const inc of stacksToAdd) {
    let rem = Math.max(1, Number(inc.amount || 1));
    const incMax = Math.max(1, Number(inc.maxAmount || 64));
    for (let i = 0; i < virtualSlots.length && rem > 0; i++) {
      const vs = virtualSlots[i];
      if (!vs || vs.item.typeId !== inc.typeId || vs.amount >= vs.max) continue;
      let stackable = false;
      try { stackable = Boolean(vs.item.isStackableWith?.(inc)); } catch (e) {}
      if (stackable) {
        const add = Math.min(rem, vs.max - vs.amount);
        vs.amount += add;
        rem -= add;
      }
    }
    for (let i = 0; i < virtualSlots.length && rem > 0; i++) {
      if (virtualSlots[i] === null) {
        const put = Math.min(rem, incMax);
        virtualSlots[i] = { item: inc, amount: put, max: incMax };
        rem -= put;
      }
    }
    if (rem > 0) return false;
  }
  return true;
}

function getPlayerEquippedArmorLores(player) {
  const eq = getEquippable(player);
  if (!eq) return [];
  const lores = [];
  for (const slot of ARMOR_SLOTS) {
    try {
      const piece = eq.getEquipment(slot);
      if (piece) lores.push(getItemLoreSafe(piece));
    } catch (e) {}
  }
  return lores;
}

function syncPlayerRpgCombatProps(player) {
  if (!Boolean(player?.isValid)) return 0;
  const profile = getOrCreatePlayerProfile(player);
  const engLevel = Number(profile?.skills?.engineering?.level || 1);
  const armorLores = getPlayerEquippedArmorLores(player);
  const totalResist = computeTotalBlastResistance(armorLores, engLevel);
  const gunpowderSaveChance = computeSkillPassiveBonuses(profile).engineeringPowderSaveChance;

  try {
    const prevResist = Number(player.getDynamicProperty?.(BLAST_RESIST_PROP) ?? -1);
    if (Math.abs(prevResist - totalResist) > 0.0001) {
      player.setDynamicProperty?.(BLAST_RESIST_PROP, totalResist);
    }
    const prevSave = Number(player.getDynamicProperty?.(GUNPOWDER_SAVE_PROP) ?? -1);
    if (Math.abs(prevSave - gunpowderSaveChance) > 0.0001) {
      player.setDynamicProperty?.(GUNPOWDER_SAVE_PROP, gunpowderSaveChance);
    }
  } catch (e) {}
  return totalResist;
}

// === PROGRESION RPG ===

function grantSkillXpToPlayer(player, skillId, amount, labelSuffix = "") {
  if (!Boolean(player?.isValid) || !isAddonHydrated()) return null;
  try {
    const gm = player.getGameMode?.();
    if (gm === GameMode.Creative || gm === GameMode.Spectator) return null;
  } catch (e) {}

  const profile = getOrCreatePlayerProfile(player);
  if (!profile) return null;
  const res = awardRpgSkillXp(profile, skillId, amount);
  if (res.gainedXp <= 0) return res;

  rpgDbDirty = true;
  const spec = RPG_SKILLS[skillId];

  if (res.leveledUp) {
    flushRpgDb(true);
    syncPlayerRpgCombatProps(player);
    try {
      player.playSound("fcx.sp.rpg_levelup", { volume: 0.95, pitch: 1.0 });
      spawnSurvivalParticle(player.dimension, "fcx:sp_rpg_levelup", player.location, [0.98, 0.88, 0.28]);
      player.sendMessage(
        `§6§l⬆ ¡SUBISTE DE NIVEL RPG! §r§f${spec.icon} §b${spec.name} §aNv.${res.oldLevel} → §e§lNv.${res.newLevel} §8(${spec.desc})`
      );
      player.onScreenDisplay?.setActionBar(`§6§l⬆ ${spec.icon} ${spec.name} Nv.${res.newLevel}!`);
    } catch (e) {}
  } else if (!profile.muteActionBar) {
    try {
      const pct = res.maxed ? "MAX" : `${Math.round((res.currentXp / Math.max(1, res.xpNeeded)) * 100)}%`;
      player.onScreenDisplay?.setActionBar(
        `§a+${res.gainedXp} XP ${spec.icon} ${spec.name} §7(Nv.${res.newLevel} • ${pct})${labelSuffix}`
      );
    } catch (e) {}
  }
  return res;
}

// === HIDRATACION INICIAL & MANTENIMIENTO PERIODICO LIGERO ===

try {
  globalThis.__sqlite_on_hydrated_v3__?.(ADDON_ID, () => {
    reloadRpgDbFromStore();
    system.runTimeout(() => {
      for (const p of world.getAllPlayers()) {
        if (Boolean(p?.isValid)) syncPlayerRpgCombatProps(p);
      }
    }, 5);
  });
} catch (e) {}

// Loop ligero cada 40 ticks (2s): sync propiedades anti-polvora, Paso Veloz I, Reconstruccion (c/10s), Agilidad exploracion
system.runInterval(() => {
  repairCycleCount = (repairCycleCount + 1) % 5; // 5 * 40t = 200 ticks = 10s
  const doRepair = repairCycleCount === 0;

  for (const player of world.getAllPlayers()) {
    if (!Boolean(player?.isValid)) continue;
    try {
      if (isAddonHydrated()) syncPlayerRpgCombatProps(player);

      const eq = getEquippable(player);
      if (eq) {
        // Paso Veloz I (Botas) -> Speed I nativo (Anticheat V2 compatible)
        const boots = eq.getEquipment(EquipmentSlot.Feet);
        if (boots && getCustomEnchantLevel(getItemLoreSafe(boots), "paso_veloz") >= 1) {
          player.addEffect("speed", 100, { amplifier: 0, showParticles: false });
        }

        // Reconstruccion I-II (cada 10s): mano principal + armadura equipada (luz natural / en mano)
        if (doRepair) {
          const checkRepairSlot = (slot) => {
            const it = eq.getEquipment(slot);
            if (!it) return;
            const lvl = getCustomEnchantLevel(getItemLoreSafe(it), "reconstruccion");
            if (lvl <= 0) return;
            const dur = it.getComponent?.("minecraft:durability");
            if (!dur || dur.damage <= 0) return;
            dur.damage = Math.max(0, dur.damage - lvl);
            eq.setEquipment(slot, it);
          };
          checkRepairSlot(EquipmentSlot.Mainhand);
          for (const slot of ARMOR_SLOTS) checkRepairSlot(slot);
        }
      }

      // Agilidad RPG: XP ligera al explorar a pie en survival/adventure
      if (isAddonHydrated()) {
        const gm = player.getGameMode?.();
        if ((gm === GameMode.Survival || gm === GameMode.Adventure) && !player.isFlying && !player.isGliding) {
          const loc = player.location;
          const prev = lastExplorationPos.get(player.id);
          const cur = { x: loc.x, y: loc.y, z: loc.z, dimId: player.dimension.id };
          lastExplorationPos.set(player.id, cur);
          if (prev && prev.dimId === cur.dimId) {
            const d = Math.hypot(cur.x - prev.x, cur.z - prev.z);
            if (d >= 6 && d <= 28) {
              grantSkillXpToPlayer(player, "agility", Math.max(2, Math.min(8, Math.round(d * 0.35))));
            }
          }
        }
      }
    } catch (e) {}
  }
}, 40);

// Flush batched de XP RPG cada 18s (360 ticks) para cero saturacion de consola
system.runInterval(() => {
  if (rpgDbDirty && isAddonHydrated()) {
    flushRpgDb(false);
  }
}, 360);

// === ENTIDADES 3D MESA ARCANA ===

function spawnArcaneTableEntity(dim, pos, yaw) {
  if (!dim || !pos) return null;
  try {
    const ent = dim.spawnEntity(PROP_ENTITY_ID, pos);
    if (!ent || !Boolean(ent.isValid)) return null;
    try { ent.triggerEvent(`fcx:set_var_${PROP_VARIANT_ARCANE_TABLE}`); } catch (e) {}
    try { ent.setRotation({ x: 0, y: Number(yaw || 0) }); } catch (e) {}
    try {
      const nt = formatArcaneTableNameTag();
      if (ent.nameTag !== nt) ent.nameTag = nt;
    } catch (e) {}
    return ent;
  } catch (e) {
    ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "spawnArcaneTableEntity", category: "runtime" });
    return null;
  }
}

function findNearbyArcaneProp(dim, pos, expectedEntityId = "") {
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

function findArcaneTableByEntity(db, entity) {
  if (!db || !entity) return null;
  const eid = String(entity.id || "");
  for (const rec of Object.values(db)) {
    if (rec.entityId && rec.entityId === eid) return rec;
  }
  const dimId = entity.dimension?.id || "";
  const loc = entity.location;
  if (!loc) return null;
  let best = null;
  let bestDist = 1.6;
  for (const rec of Object.values(db)) {
    if (!matchDimensionId(rec.dimension, dimId)) continue;
    const d = Math.hypot(rec.x - loc.x, rec.y - loc.y, rec.z - loc.z);
    if (d < bestDist) {
      bestDist = d;
      best = rec;
    }
  }
  return best;
}

function isPlacementSpaceClear(dim, pos) {
  try {
    const b1 = dim.getBlock({ x: Math.floor(pos.x), y: Math.floor(pos.y), z: Math.floor(pos.z) });
    const b2 = dim.getBlock({ x: Math.floor(pos.x), y: Math.floor(pos.y) + 1, z: Math.floor(pos.z) });
    if (!b1 || !b1.isAir || !b2 || !b2.isAir) return false;
    const nearby = dim.getEntities({ type: PROP_ENTITY_ID, location: pos, maxDistance: 1.5 });
    return nearby.filter((e) => Boolean(e?.isValid)).length === 0;
  } catch (e) {
    return false;
  }
}

function placeArcaneTableAt(player, dim, placePos, yaw) {
  if (!requireHydratedOrWarn(player)) return;
  if (activePlacementLocks.has(player.id)) return;
  activePlacementLocks.add(player.id);
  try {
    const db = loadArcaneTablesDb();
    const pKey = normalizePlayerName(player.name);
    const owned = Object.values(db).filter((t) => t.owner === pKey);
    if (!isPlayerOp(player) && owned.length >= MAX_ARCANE_TABLES_PER_PLAYER) {
      player.sendMessage(`§c[Mesa Arcana] §7Límite de §e${MAX_ARCANE_TABLES_PER_PLAYER} §7Mesas Arcanas alcanzado.`);
      return;
    }

    if (!consumeOneFromMainhandOrInv(player, "fcx:mesa_arcana")) {
      player.sendMessage("§c[Mesa Arcana] §7Necesitas llevar 1 §5Mesa Arcana 3D§7.");
      return;
    }

    const ent = spawnArcaneTableEntity(dim, placePos, yaw);
    if (!ent) {
      const container = getContainer(player);
      container?.addItem(new ItemStack("fcx:mesa_arcana", 1));
      player.sendMessage("§c[Mesa Arcana] §7No se pudo invocar aquí; ítem devuelto.");
      return;
    }

    const id = `arc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    db[id] = {
      id,
      owner: pKey,
      ownerDisplay: cleanDisplayName(player.name),
      dimension: dim.id,
      x: placePos.x,
      y: placePos.y,
      z: placePos.z,
      yaw,
      entityId: String(ent.id || ""),
      createdAt: Date.now(),
    };
    saveArcaneTablesDb(db, false);
    spawnSurvivalParticle(dim, "fcx:sp_arcane_runes", placePos, [0.78, 0.34, 1.0]);
    try { player.playSound("fcx.sp.arcane_enchant", { volume: 0.9, pitch: 1.0 }); } catch (e) {}
    player.sendMessage("§5§l[Mesa Arcana] §r§f¡Mesa Arcana & Desencantador 3D colocada! Toca el pedestal para usarla.");
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "placeArcaneTableAt", category: "runtime" });
  } finally {
    activePlacementLocks.delete(player.id);
  }
}

// === INTERFAZ MESA ARCANA & DESENCANTADOR ===

function openArcaneTableMenu(player, tableId = "") {
  if (!requireHydratedOrWarn(player)) return;
  const db = loadArcaneTablesDb();
  const table = tableId ? db[tableId] : null;
  if (tableId && !table) {
    player.sendMessage("§c[Mesa Arcana] §7Esta Mesa Arcana ya fue recogida.");
    return;
  }

  const held = getMainhandItem(player);
  const heldName = held ? (held.nameTag || held.typeId.replace(/^minecraft:/, "")) : "Ninguno";
  const customList = held ? parseCustomEnchantsFromLore(getItemLoreSafe(held)) : [];
  const vanillaList = held ? getToolVanillaEnchants(held).list : [];

  const pKey = normalizePlayerName(player.name);
  const canPickup = Boolean(table && (table.owner === pKey || isPlayerOp(player)));

  const form = new ActionFormData()
    .title("§5§l✦ Mesa Arcana & Desencantador")
    .body(
      `§7Ítem en mano: §f${heldName}\n` +
      `§7Enc. Custom: §d${customList.length} / ${MAX_CUSTOM_ENCHANTS_PER_ITEM} §8| §7Vanilla: §b${vanillaList.length}\n\n` +
      "§8Elige una operación arcana:"
    )
    .button("✨ Encantar Ítem en Mano\n§810 encantamientos custom Survival+")
    .button("📜 Aplicar Pergamino Arcano\n§8Transfiere un pergamino con descuento")
    .button("🧪 Desencantar / Extraer Encantamientos\n§8Extrae vanilla (libro) o custom (pergamino)");

  if (canPickup) {
    form.button("🗑️ Recoger Mesa Arcana\n§cDevuelve 1 Mesa Arcana 3D");
  }
  form.button("Cerrar");

  safeOpenForm(player, form, (res) => {
    if (res.selection === 0) {
      openEnchantItemMenu(player, tableId);
    } else if (res.selection === 1) {
      openApplyScrollMenu(player, tableId);
    } else if (res.selection === 2) {
      openDisenchantMenu(player, tableId);
    } else if (canPickup && res.selection === 3) {
      pickupArcaneTable(player, tableId);
    }
  });
}

function openEnchantItemMenu(player, tableId) {
  if (!requireHydratedOrWarn(player)) return;
  const held = getMainhandItem(player);
  const cat = held ? classifyEnchantableItem(held.typeId) : null;
  if (!held || !cat) {
    player.sendMessage("§e[Mesa Arcana] §7Sostén una §eherramienta, arma o pieza de armadura §7en tu mano principal.");
    return;
  }

  const lore = getItemLoreSafe(held);
  const currentEnchants = parseCustomEnchantsFromLore(lore);
  const compatible = CUSTOM_ENCHANT_ORDER.filter((id) => CUSTOM_ENCHANTS[id].categories.includes(cat));
  const container = getContainer(player);
  const essenceCount = countItemInContainer(container, "fcx:esencia_arcana");

  const form = new ActionFormData()
    .title("✨ Encantar Ítem Custom")
    .body(
      `§7Ítem: §f${held.nameTag || held.typeId.replace(/^minecraft:/, "")}\n` +
      `§7Ranuras Custom: §d${currentEnchants.length} / ${MAX_CUSTOM_ENCHANTS_PER_ITEM} §8| §7Niveles XP: §a${player.level || 0}\n` +
      `§7Esencia Arcana: §5${essenceCount} §8(opcional: -35% descuento XP y $)`
    );

  const options = [];
  for (const id of compatible) {
    const def = CUSTOM_ENCHANTS[id];
    const check = canApplyCustomEnchantToLore(lore, held.typeId, id);
    if (check.ok) {
      const cost = getEnchantUpgradeCost(id, check.nextLevel, false);
      form.button(
        `§d✦ ${def.name} ${levelToRoman(check.nextLevel)}\n` +
        `§a${cost.xpLevels} Nv XP §8• §6$${cost.money} §8• §5${cost.essence} Esencia (opc.)`
      );
      options.push({ enchId: id, nextLevel: check.nextLevel, cost, check });
    } else {
      const tag = check.reason === "max_level_reached" ? "§eMAX" : "§cLímite 3/3";
      form.button(`§7${def.name} (${tag})\n§8${def.desc.slice(0, 44)}`);
      options.push({ enchId: id, disabledReason: check.reason });
    }
  }
  form.button("⬅ Volver");

  safeOpenForm(player, form, (res) => {
    if (res.selection >= options.length) {
      openArcaneTableMenu(player, tableId);
      return;
    }
    const pick = options[res.selection];
    if (pick.disabledReason) {
      player.sendMessage(
        pick.disabledReason === "max_level_reached"
          ? "§e[Mesa Arcana] §7Ese encantamiento ya está al nivel máximo."
          : `§c[Mesa Arcana] §7Este ítem ya alcanzó el tope de ${MAX_CUSTOM_ENCHANTS_PER_ITEM} encantamientos custom.`
      );
      openEnchantItemMenu(player, tableId);
      return;
    }
    openEnchantConfirmMenu(player, tableId, pick.enchId, pick.nextLevel, false, null);
  });
}

function openEnchantConfirmMenu(player, tableId, enchId, nextLevel, fromScroll, scrollSlotInfo) {
  if (!requireHydratedOrWarn(player)) return;
  const def = CUSTOM_ENCHANTS[enchId];
  const baseCost = getEnchantUpgradeCost(enchId, nextLevel, fromScroll);
  if (!def || !baseCost) return;

  const container = getContainer(player);
  const ownedEssence = countItemInContainer(container, "fcx:esencia_arcana");
  const hasDiscountEssence = !fromScroll && baseCost.essence > 0 && ownedEssence >= baseCost.essence;
  const discXp = Math.max(1, Math.ceil(baseCost.xpLevels * 0.65));
  const discMoney = Math.max(50, Math.round((baseCost.money * 0.65) / 50) * 50);
  const bal = getEffectiveBalance(player);

  const form = new ActionFormData()
    .title(`§5✦ ${def.name} ${levelToRoman(nextLevel)}`)
    .body(
      `§7Efecto: §f${def.desc}\n\n` +
      `§7Tu XP: §a${player.level || 0} Nv §8| §7Saldo: §6$${bal.maxSinglePayment.toLocaleString("en-US")}\n` +
      (fromScroll
        ? `§dCosto con Pergamino: §a${baseCost.xpLevels} Nv XP §8+ §6$${baseCost.money}\n`
        : `§7Costo Normal: §a${baseCost.xpLevels} Nv XP §8+ §6$${baseCost.money}\n` +
          `§5Con ${baseCost.essence} Esencia (-35%): §a${discXp} Nv XP §8+ §6$${discMoney} §8(Tienes: ${ownedEssence})`)
    );

  const actions = [];
  if (hasDiscountEssence) {
    form.button(`§5✨ Encantar con Esencia (-35%)\n§a${discXp} Nv XP §8• §6$${discMoney} §8• §5-${baseCost.essence} Esencia`);
    actions.push({ useEssence: true, xp: discXp, money: discMoney, essence: baseCost.essence });
  }
  form.button(
    fromScroll
      ? `§d📜 Aplicar Pergamino Arcano\n§a${baseCost.xpLevels} Nv XP §8• §6$${baseCost.money}`
      : `§a✔ Encantar Normal\n§a${baseCost.xpLevels} Nv XP §8• §6$${baseCost.money}`
  );
  actions.push({ useEssence: false, xp: baseCost.xpLevels, money: baseCost.money, essence: 0 });
  form.button("⬅ Volver");

  safeOpenForm(player, form, (res) => {
    if (res.selection >= actions.length) {
      if (fromScroll) openApplyScrollMenu(player, tableId);
      else openEnchantItemMenu(player, tableId);
      return;
    }
    const chosen = actions[res.selection];
    executeApplyCustomEnchant(player, tableId, enchId, nextLevel, chosen, fromScroll, scrollSlotInfo);
  });
}

function executeApplyCustomEnchant(player, tableId, enchId, nextLevel, costPlan, fromScroll, scrollSlotInfo) {
  if (!requireHydratedOrWarn(player)) return;
  const lockKey = tableId || `hand_${player.id}`;
  if (activeTableLocks.has(lockKey)) return;
  activeTableLocks.add(lockKey);

  try {
    const held = getMainhandItem(player);
    if (!held) {
      player.sendMessage("§c[Mesa Arcana] §7Ya no sostienes el ítem.");
      return;
    }
    const lore = getItemLoreSafe(held);
    const check = canApplyCustomEnchantToLore(lore, held.typeId, enchId, nextLevel);
    if (!check.ok) {
      player.sendMessage("§c[Mesa Arcana] §7El ítem cambió o ya no admite este encantamiento.");
      return;
    }
    if ((player.level || 0) < costPlan.xp) {
      player.sendMessage(`§c[Mesa Arcana] §7Necesitas §a${costPlan.xp} niveles de XP§7 (tienes ${player.level || 0}).`);
      return;
    }
    const container = getContainer(player);
    if (costPlan.useEssence && costPlan.essence > 0 && countItemInContainer(container, "fcx:esencia_arcana") < costPlan.essence) {
      player.sendMessage("§c[Mesa Arcana] §7Te falta Esencia Arcana en el inventario.");
      return;
    }

    let scrollTx = null;
    if (fromScroll) {
      const slotItem = container?.getItem(scrollSlotInfo.slot);
      const parsed = slotItem?.typeId === "fcx:pergamino_arcano" ? parseScrollCustomEnchant(getItemLoreSafe(slotItem)) : null;
      if (!parsed || parsed.id !== enchId || parsed.level !== nextLevel) {
        player.sendMessage("§c[Mesa Arcana] §7El pergamino cambió de lugar o ya fue usado.");
        return;
      }
      if (slotItem.amount <= 1) container.setItem(scrollSlotInfo.slot, undefined);
      else {
        const u = slotItem.clone();
        u.amount -= 1;
        container.setItem(scrollSlotInfo.slot, u);
      }
      scrollTx = { rollback: () => { try { container.setItem(scrollSlotInfo.slot, slotItem); } catch (e) {} } };
    }

    let essenceTx = { ok: true, rollback: () => {} };
    if (costPlan.useEssence && costPlan.essence > 0) {
      essenceTx = consumeItemsFromContainer(container, "fcx:esencia_arcana", costPlan.essence);
      if (!essenceTx.ok) {
        if (scrollTx) scrollTx.rollback();
        player.sendMessage("§c[Mesa Arcana] §7No se pudo descontar la Esencia Arcana.");
        return;
      }
    }

    const pay = chargePlayerEconomy(player, costPlan.money, `Encantar ${CUSTOM_ENCHANTS[enchId].name} ${levelToRoman(nextLevel)}`);
    if (!pay.ok) {
      essenceTx.rollback();
      if (scrollTx) scrollTx.rollback();
      player.sendMessage(`§c[Mesa Arcana] §7Saldo insuficiente. Necesitas §6$${costPlan.money.toLocaleString("en-US")}§7.`);
      return;
    }

    const nextLore = applyCustomEnchantToLore(lore, enchId, nextLevel);
    const updatedItem = held.clone();
    updatedItem.setLore(nextLore);
    if (!setMainhandItem(player, updatedItem)) {
      refundPlayerEconomy(player, costPlan.money, pay);
      essenceTx.rollback();
      if (scrollTx) scrollTx.rollback();
      player.sendMessage("§c[Mesa Arcana] §7Error al actualizar el ítem; recursos devueltos.");
      return;
    }

    try { player.addLevels(-costPlan.xp); } catch (e) {}
    syncPlayerRpgCombatProps(player);
    grantSkillXpToPlayer(player, "engineering", 18);
    flushRpgDb(true);

    const pfxPos = tableId ? (loadArcaneTablesDb()[tableId] || player.location) : player.location;
    spawnSurvivalParticle(player.dimension, "fcx:sp_arcane_runes", pfxPos, [0.80, 0.34, 1.0]);
    try { player.playSound("fcx.sp.arcane_enchant", { volume: 0.95, pitch: 1.0 }); } catch (e) {}
    player.sendMessage(`§5§l[Mesa Arcana] §r§f¡Aplicado §d✦ ${CUSTOM_ENCHANTS[enchId].name} ${levelToRoman(nextLevel)}§f!`);
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "executeApplyCustomEnchant", category: "runtime" });
  } finally {
    activeTableLocks.delete(lockKey);
  }
}

function openApplyScrollMenu(player, tableId) {
  if (!requireHydratedOrWarn(player)) return;
  const held = getMainhandItem(player);
  const cat = held ? classifyEnchantableItem(held.typeId) : null;
  if (!held || !cat) {
    player.sendMessage("§e[Mesa Arcana] §7Sostén en tu mano el ítem al que deseas aplicar un Pergamino Arcano.");
    return;
  }

  const container = getContainer(player);
  const scrolls = [];
  if (container) {
    for (let i = 0; i < container.size; i++) {
      const it = container.getItem(i);
      if (!it || it.typeId !== "fcx:pergamino_arcano") continue;
      const parsed = parseScrollCustomEnchant(getItemLoreSafe(it));
      if (parsed) scrolls.push({ slot: i, ench: parsed });
    }
  }

  if (scrolls.length === 0) {
    player.sendMessage("§e[Mesa Arcana] §7No tienes ningún §dPergamino Arcano §7grabado en tu inventario.");
    return;
  }

  const lore = getItemLoreSafe(held);
  const form = new ActionFormData()
    .title("📜 Aplicar Pergamino Arcano")
    .body(`§7Ítem objetivo: §f${held.nameTag || held.typeId.replace(/^minecraft:/, "")}\n§7Selecciona un pergamino:`);

  for (const s of scrolls) {
    const check = canApplyCustomEnchantToLore(lore, held.typeId, s.ench.id, s.ench.level);
    const status = check.ok ? "§aCompatible" : "§cNo compatible / ya igual";
    form.button(`§d✦ ${s.ench.name} ${levelToRoman(s.ench.level)}\n${status}`);
  }
  form.button("⬅ Volver");

  safeOpenForm(player, form, (res) => {
    if (res.selection >= scrolls.length) {
      openArcaneTableMenu(player, tableId);
      return;
    }
    const chosen = scrolls[res.selection];
    const check = canApplyCustomEnchantToLore(lore, held.typeId, chosen.ench.id, chosen.ench.level);
    if (!check.ok) {
      player.sendMessage("§c[Mesa Arcana] §7Ese pergamino no es compatible con este ítem o ya tiene nivel mayor/igual o tope 3/3.");
      openApplyScrollMenu(player, tableId);
      return;
    }
    openEnchantConfirmMenu(player, tableId, chosen.ench.id, chosen.ench.level, true, { slot: chosen.slot });
  });
}

function openDisenchantMenu(player, tableId) {
  if (!requireHydratedOrWarn(player)) return;
  const held = getMainhandItem(player);
  if (!held) {
    player.sendMessage("§e[Mesa Arcana] §7Sostén en tu mano el ítem del cual quieres extraer un encantamiento.");
    return;
  }
  const vanillaList = getToolVanillaEnchants(held).list;
  const customList = parseCustomEnchantsFromLore(getItemLoreSafe(held));
  if (vanillaList.length === 0 && customList.length === 0) {
    player.sendMessage("§e[Mesa Arcana] §7Ese ítem no tiene encantamientos vanilla ni custom para extraer.");
    return;
  }

  const container = getContainer(player);
  const blankBooks = countItemInContainer(container, "minecraft:book");
  const blankScrolls = countItemInContainer(container, "fcx:pergamino_arcano", (it) => !parseScrollCustomEnchant(getItemLoreSafe(it)));

  const form = new ActionFormData()
    .title("🧪 Desencantar / Extraer")
    .body(
      `§7Tarifa extracción: §6$${DISENCHANT_COST_MONEY}\n` +
      `§7Libros en blanco: §f${blankBooks} §8(+1 Esencia Arcana bonus al extraer vanilla)\n` +
      `§7Pergaminos vacíos: §d${blankScrolls}`
    );

  const entries = [];
  for (const v of vanillaList) {
    const cleanId = v.id.replace(/^minecraft:/, "");
    form.button(`§b📘 Vanilla: ${cleanId} ${v.level}\n§8Requiere: 1 Libro + $${DISENCHANT_COST_MONEY} → Libro Encantado`);
    entries.push({ kind: "vanilla", ench: v });
  }
  for (const c of customList) {
    form.button(`§d📜 Custom: ${c.name} ${levelToRoman(c.level)}\n§8Requiere: 1 Pergamino vacío + $${DISENCHANT_COST_MONEY}`);
    entries.push({ kind: "custom", ench: c });
  }
  form.button("⬅ Volver");

  safeOpenForm(player, form, (res) => {
    if (res.selection >= entries.length) {
      openArcaneTableMenu(player, tableId);
      return;
    }
    const chosen = entries[res.selection];
    executeDisenchantExtract(player, tableId, chosen);
  });
}

function executeDisenchantExtract(player, tableId, entry) {
  if (!requireHydratedOrWarn(player)) return;
  const lockKey = tableId || `dis_${player.id}`;
  if (activeTableLocks.has(lockKey)) return;
  activeTableLocks.add(lockKey);

  try {
    const held = getMainhandItem(player);
    const container = getContainer(player);
    if (!held || !container) return;

    if (entry.kind === "vanilla") {
      const enchComp = held.getComponent?.("minecraft:enchantable");
      if (!enchComp) return;
      const liveEnch = enchComp.getEnchantments?.().find(
        (e) => String(e?.type?.id || e?.type) === entry.ench.id && e.level === entry.ench.level
      );
      if (!liveEnch) {
        player.sendMessage("§c[Mesa Arcana] §7Ese encantamiento ya no está en el ítem.");
        return;
      }
      if (countItemInContainer(container, "minecraft:book") < 1) {
        player.sendMessage("§c[Mesa Arcana] §7Necesitas §f1 Libro (minecraft:book) §7en tu inventario.");
        return;
      }

      const bookStack = new ItemStack("minecraft:enchanted_book", 1);
      const bookEnchComp = bookStack.getComponent?.("minecraft:enchantable");
      const enchType = EnchantmentTypes.get(entry.ench.id.replace(/^minecraft:/, "")) || liveEnch.type;
      if (!bookEnchComp || !enchType) {
        player.sendMessage("§c[Mesa Arcana] §7No se pudo transferir ese tipo de encantamiento.");
        return;
      }
      bookEnchComp.addEnchantment({ type: enchType, level: entry.ench.level });
      const essenceBonus = new ItemStack("fcx:esencia_arcana", 1);

      if (!simulateContainerFitAfterConsume(container, [bookStack, essenceBonus], { typeId: "minecraft:book", amount: 1 })) {
        player.sendMessage("§c[Mesa Arcana] §7Libera al menos 2 espacios en tu inventario antes de desencantar.");
        return;
      }

      const pay = chargePlayerEconomy(player, DISENCHANT_COST_MONEY, `Extraer ${entry.ench.id} ${entry.ench.level}`);
      if (!pay.ok) {
        player.sendMessage(`§c[Mesa Arcana] §7Necesitas §6$${DISENCHANT_COST_MONEY} §7para extraer el encantamiento.`);
        return;
      }
      const bookTx = consumeItemsFromContainer(container, "minecraft:book", 1);
      if (!bookTx.ok) {
        refundPlayerEconomy(player, DISENCHANT_COST_MONEY, pay);
        return;
      }

      const cloned = held.clone();
      const clonedEnch = cloned.getComponent?.("minecraft:enchantable");
      clonedEnch.removeEnchantment(enchType);
      if (!setMainhandItem(player, cloned)) {
        bookTx.rollback();
        refundPlayerEconomy(player, DISENCHANT_COST_MONEY, pay);
        return;
      }

      container.addItem(bookStack);
      container.addItem(essenceBonus);
    } else {
      // Custom -> fcx:pergamino_arcano
      const lore = getItemLoreSafe(held);
      const remRes = removeCustomEnchantFromLore(lore, entry.ench.id);
      if (!remRes.removed) {
        player.sendMessage("§c[Mesa Arcana] §7Ese encantamiento custom ya no está en el ítem.");
        return;
      }
      const isBlankScroll = (it) => !parseScrollCustomEnchant(getItemLoreSafe(it));
      if (countItemInContainer(container, "fcx:pergamino_arcano", isBlankScroll) < 1) {
        player.sendMessage("§c[Mesa Arcana] §7Necesitas §d1 Pergamino Arcano vacío §7en tu inventario.");
        return;
      }

      const scrollData = buildInscribedScrollData(entry.ench.id, remRes.level);
      const inscribedScroll = new ItemStack("fcx:pergamino_arcano", 1);
      inscribedScroll.nameTag = scrollData.nameTag;
      inscribedScroll.setLore(scrollData.lore);

      if (!simulateContainerFitAfterConsume(container, [inscribedScroll], {
        typeId: "fcx:pergamino_arcano",
        amount: 1,
        filterFn: isBlankScroll,
      })) {
        player.sendMessage("§c[Mesa Arcana] §7Libera al menos 1 espacio en tu inventario para guardar el Pergamino.");
        return;
      }

      const pay = chargePlayerEconomy(player, DISENCHANT_COST_MONEY, `Extraer ${entry.ench.name} ${levelToRoman(remRes.level)}`);
      if (!pay.ok) {
        player.sendMessage(`§c[Mesa Arcana] §7Necesitas §6$${DISENCHANT_COST_MONEY} §7para extraer el encantamiento.`);
        return;
      }
      const scTx = consumeItemsFromContainer(container, "fcx:pergamino_arcano", 1, isBlankScroll);
      if (!scTx.ok) {
        refundPlayerEconomy(player, DISENCHANT_COST_MONEY, pay);
        return;
      }

      const cloned = held.clone();
      cloned.setLore(remRes.lore);
      if (!setMainhandItem(player, cloned)) {
        scTx.rollback();
        refundPlayerEconomy(player, DISENCHANT_COST_MONEY, pay);
        return;
      }

      container.addItem(inscribedScroll);
    }

    syncPlayerRpgCombatProps(player);
    grantSkillXpToPlayer(player, "engineering", 16);
    flushRpgDb(true);
    const pfxPos = tableId ? (loadArcaneTablesDb()[tableId] || player.location) : player.location;
    spawnSurvivalParticle(player.dimension, "fcx:sp_arcane_runes", pfxPos, [0.42, 0.90, 1.0]);
    try { player.playSound("fcx.sp.arcane_disenchant", { volume: 0.92, pitch: 1.0 }); } catch (e) {}
    player.sendMessage("§a§l[Mesa Arcana] §r§f¡Encantamiento extraído con éxito!");
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "executeDisenchantExtract", category: "runtime" });
  } finally {
    activeTableLocks.delete(lockKey);
  }
}

function pickupArcaneTable(player, tableId) {
  if (!requireHydratedOrWarn(player)) return;
  if (activeTableLocks.has(tableId)) return;
  activeTableLocks.add(tableId);
  try {
    const db = loadArcaneTablesDb();
    const t = db[tableId];
    if (!t) return;
    if (t.owner !== normalizePlayerName(player.name) && !isPlayerOp(player)) return;

    const container = getContainer(player);
    const refund = new ItemStack("fcx:mesa_arcana", 1);
    if (!container || !simulateContainerFitAfterConsume(container, [refund], null)) {
      player.sendMessage("§c[Mesa Arcana] §7Libera al menos 1 espacio para recoger tu Mesa Arcana.");
      return;
    }

    const dim = getDimensionSafe(t.dimension);
    const prop = findNearbyArcaneProp(dim, t, t.entityId);
    delete db[tableId];
    saveArcaneTablesDb(db, Object.keys(db).length === 0);
    if (prop) {
      try { prop.remove(); } catch (e) {}
    }
    container.addItem(refund);
    player.playSound("random.pop", { pitch: 0.9, volume: 0.8 });
    player.sendMessage("§a[Mesa Arcana] §fHas recogido tu §5Mesa Arcana 3D§f.");
  } finally {
    activeTableLocks.delete(tableId);
  }
}

// === INTERFAZ COMANDO /s:arcana y /s:habilidades (/s:rpg) ===

function openArcanaDirectoryMenu(player) {
  if (!requireHydratedOrWarn(player)) return;
  const db = loadArcaneTablesDb();
  const pKey = normalizePlayerName(player.name);
  const mine = Object.values(db).filter((t) => t.owner === pKey);

  const form = new ActionFormData()
    .title("§5§l✦ Mesas Arcanas & Encantamientos")
    .body(
      `§7Tus Mesas Arcanas colocadas: §d${mine.length} / ${MAX_ARCANE_TABLES_PER_PLAYER}\n` +
      "§7Craftea una §5Mesa Arcana 3D §7y colócala en tu base para encantar y extraer libros/pergaminos."
    )
    .button("📖 Ver Guía de los 10 Encantamientos Custom")
    .button(`🔧 Mis Mesas / Reparar 3D\n§8${mine.length} colocada(s)`);

  safeOpenForm(player, form, (res) => {
    if (res.selection === 0) {
      const lines = CUSTOM_ENCHANT_ORDER.map((id) => {
        const d = CUSTOM_ENCHANTS[id];
        return `§d✦ ${d.name} (Nv.1-${d.maxLevel})§f: §7${d.desc}`;
      });
      const guide = new ActionFormData()
        .title("📖 Encantamientos Custom")
        .body(lines.join("\n\n"))
        .button("⬅ Volver");
      safeOpenForm(player, guide, () => openArcanaDirectoryMenu(player));
    } else if (res.selection === 1) {
      if (mine.length === 0) {
        player.sendMessage("§e[Mesa Arcana] §7No tienes Mesas Arcanas colocadas todavía.");
        return;
      }
      const listForm = new ActionFormData()
        .title("🔧 Mis Mesas Arcanas")
        .body("§7Selecciona una mesa (<= 48b) para reparar su entidad 3D o abrirla:");
      for (const t of mine) {
        listForm.button(`§5✦ Mesa Arcana\n§8${formatDimShort(t.dimension)} ${Math.floor(t.x)}, ${Math.floor(t.y)}, ${Math.floor(t.z)}`);
      }
      listForm.button("⬅ Volver");
      safeOpenForm(player, listForm, (mRes) => {
        if (mRes.selection >= mine.length) {
          openArcanaDirectoryMenu(player);
          return;
        }
        const chosen = mine[mRes.selection];
        if (!matchDimensionId(player.dimension.id, chosen.dimension) ||
            Math.hypot(player.location.x - chosen.x, player.location.z - chosen.z) > 48) {
          player.sendMessage("§e[Mesa Arcana] §7Acércate a menos de 48 bloques para sincronizar/abrir su entidad 3D.");
          return;
        }
        const dim = getDimensionSafe(chosen.dimension);
        let prop = findNearbyArcaneProp(dim, chosen, chosen.entityId);
        if (!prop) {
          prop = spawnArcaneTableEntity(dim, { x: chosen.x, y: chosen.y, z: chosen.z }, chosen.yaw);
          if (prop) {
            const fresh = loadArcaneTablesDb();
            if (fresh[chosen.id]) {
              fresh[chosen.id].entityId = String(prop.id || "");
              saveArcaneTablesDb(fresh, false);
            }
          }
        }
        openArcaneTableMenu(player, chosen.id);
      });
    }
  });
}

function openRpgSkillsMenu(player) {
  if (!requireHydratedOrWarn(player)) return;
  const profile = getOrCreatePlayerProfile(player);
  const bonuses = computeSkillPassiveBonuses(profile);
  const blastPct = Math.round(syncPlayerRpgCombatProps(player) * 100);
  const powderSavePct = Math.round(bonuses.engineeringPowderSaveChance * 100);

  const form = new ActionFormData()
    .title("§6§l⚔ Árbol de Habilidades RPG")
    .body(
      `§7Jugador: §f${profile.displayName} §8| §7Nivel Total: §e§l${profile.totalLevel} §8/ ${MAX_SKILL_LEVEL * RPG_SKILL_ORDER.length}\n` +
      `§7Blindaje Anti-Pólvora Total: §d${blastPct}% §8(Tope 45%)\n` +
      `§7Ahorro Pólvora Pirotecnia: §a${powderSavePct}%`
    );

  for (const id of RPG_SKILL_ORDER) {
    const def = RPG_SKILLS[id];
    const node = profile.skills[id];
    const req = xpRequiredForLevel(node.level);
    const bar = node.level >= MAX_SKILL_LEVEL ? "§e§lNIVEL MÁXIMO" : formatProgressBar(node.xp, req, 10);
    form.button(`${def.icon} §f${def.name} §eNv.${node.level}/${MAX_SKILL_LEVEL}\n${bar}`);
  }
  form.button("🏆 Top 10 Jugadores RPG\n§8Ranking persistente del servidor");
  form.button(`🔔 Avisos ActionBar: ${profile.muteActionBar ? "§cSILENCIADO" : "§aACTIVO"}`);

  safeOpenForm(player, form, (res) => {
    if (res.selection < RPG_SKILL_ORDER.length) {
      const id = RPG_SKILL_ORDER[res.selection];
      const def = RPG_SKILLS[id];
      const node = profile.skills[id];
      const req = xpRequiredForLevel(node.level);
      const detail = new ActionFormData()
        .title(`${def.icon} ${def.name} — Nv.${node.level}`)
        .body(
          `§7Nivel: §e${node.level} / ${MAX_SKILL_LEVEL}\n` +
          `§7Progreso: ${node.level >= MAX_SKILL_LEVEL ? "§aCompletado" : `§f${node.xp} / ${req} XP`}\n\n` +
          `§bBono Pasivo:\n§f${def.desc}`
        )
        .button("⬅ Volver");
      safeOpenForm(player, detail, () => openRpgSkillsMenu(player));
    } else if (res.selection === RPG_SKILL_ORDER.length) {
      openRpgTop10Menu(player);
    } else if (res.selection === RPG_SKILL_ORDER.length + 1) {
      profile.muteActionBar = !profile.muteActionBar;
      flushRpgDb(true);
      player.playSound("random.click", { volume: 0.7, pitch: 1.1 });
      openRpgSkillsMenu(player);
    }
  });
}

function openRpgTop10Menu(player) {
  if (!requireHydratedOrWarn(player)) return;
  const top = getTopRpgPlayers(getRpgDb(), 10);
  const lines = top.length === 0
    ? ["§7Aún no hay jugadores registrados en el ranking RPG."]
    : top.map((p, idx) => {
        const medal = idx === 0 ? "§6#1" : (idx === 1 ? "§7#2" : (idx === 2 ? "§c#3" : `§8#${idx + 1}`));
        return `${medal} §f${p.displayName} §8— §eNv.Total ${p.totalLevel} §7(${p.totalXp} XP)`;
      });
  const form = new ActionFormData()
    .title("🏆 Top 10 Jugadores RPG")
    .body(lines.join("\n"))
    .button("⬅ Volver");
  safeOpenForm(player, form, () => openRpgSkillsMenu(player));
}

// === LISTENERS DE EVENTOS (EVENT-DRIVEN, ANTI-EXPLOIT Y CERO DOBLE DROP) ===

// Anti-exploit: registrar bloques puestos por jugadores
world.afterEvents.playerPlaceBlock.subscribe((event) => {
  try {
    const blk = event?.block;
    const player = event?.player;
    if (!blk || !Boolean(player?.isValid)) return;
    placedBlocks.markPlaced(event.dimension.id, { x: blk.x, y: blk.y, z: blk.z });

    if (blk.typeId === "minecraft:tnt" && isAddonHydrated()) {
      const now = Date.now();
      const prev = engineeringXpCooldowns.get(player.id) || 0;
      if (now - prev >= 2000) {
        engineeringXpCooldowns.set(player.id, now);
        grantSkillXpToPlayer(player, "engineering", 5);
      }
    }
  } catch (e) {}
});

// Auto-Fundicion I + Iman I + Sabiduria I-III + XP Mineria/Tala/Ingenieria + Pasivos Mineria/Tala
world.afterEvents.playerBreakBlock.subscribe((event) => {
  try {
    const player = event?.player;
    const dim = event?.dimension;
    const block = event?.block;
    if (!Boolean(player?.isValid) || !dim || !block) return;

    const brokenId = String(event.brokenBlockPermutation?.type?.id || "");
    if (!brokenId) return;
    const pos = { x: block.x, y: block.y, z: block.z };
    const wasPlaced = placedBlocks.consumeIfPlaced(dim.id, pos);

    const tool = event.itemStackAfterBreak || getMainhandItem(player);
    const lore = tool ? getItemLoreSafe(tool) : [];
    const enchants = getToolVanillaEnchants(tool);
    const hasMagnet = getCustomEnchantLevel(lore, "iman") >= 1;
    const hasAutoSmelt = getCustomEnchantLevel(lore, "auto_fundicion") >= 1 && !enchants.silkTouch;
    const sabLvl = getCustomEnchantLevel(lore, "sabiduria");

    const protCtx = getProtectionContext(player);
    const perm = evaluateArcaneTablePlacementPermission(player, pos, dim.id, protCtx);
    const isCreative = (() => { try { return player.getGameMode?.() === GameMode.Creative; } catch (e) { return false; } })();

    // 1. Auto-Fundicion I + Iman I sobre los drops del bloque roto (fuera de Spawn/claims ajenos)
    const smeltSpec = hasAutoSmelt ? AUTO_SMELT_ORES[brokenId] : null;
    if (perm.allowed && !isCreative && (smeltSpec || hasMagnet)) {
      const center = { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 };
      system.runTimeout(() => {
        if (!Boolean(player?.isValid)) return;
        try {
          const drops = dim.getEntities({
            type: "minecraft:item",
            location: center,
            maxDistance: hasMagnet ? 3.5 : 1.8,
          });
          if (!drops || drops.length === 0) return;

          // Paso A: Auto-Fundicion sobre entidades raw_* recien generadas del bloque
          if (smeltSpec) {
            let remainingCap = smeltSpec.maxCap;
            for (const itemEnt of drops) {
              if (!Boolean(itemEnt?.isValid) || remainingCap <= 0) continue;
              if (processedDropEntityIds.has(itemEnt.id)) continue;
              const dist = Math.hypot(itemEnt.location.x - center.x, itemEnt.location.y - center.y, itemEnt.location.z - center.z);
              if (dist > 1.85) continue;
              const stack = itemEnt.getComponent?.("minecraft:item")?.itemStack;
              if (!stack || !smeltSpec.rawIds.includes(stack.typeId)) continue;

              const smeltQty = Math.min(stack.amount, remainingCap);
              remainingCap -= smeltQty;
              processedDropEntityIds.add(itemEnt.id);
              while (processedDropEntityIds.size > 256) processedDropEntityIds.delete(processedDropEntityIds.values().next().value);

              const entPos = { x: itemEnt.location.x, y: itemEnt.location.y, z: itemEnt.location.z };
              const leftoverQty = stack.amount - smeltQty;
              itemEnt.remove();
              if (leftoverQty > 0) dim.spawnItem(new ItemStack(stack.typeId, leftoverQty), entPos);

              const ingotStack = new ItemStack(smeltSpec.ingotId, smeltQty);
              let absorbedAll = false;
              if (hasMagnet) {
                const inv = getContainer(player);
                const rem = inv?.addItem(ingotStack);
                if (!rem || rem.amount <= 0) absorbedAll = true;
                else if (rem.amount < smeltQty) {
                  dim.spawnItem(rem, entPos);
                  absorbedAll = true;
                }
              }
              if (!absorbedAll) {
                const spawnedIngot = dim.spawnItem(ingotStack, entPos);
                if (spawnedIngot) processedDropEntityIds.add(spawnedIngot.id);
              }
              const baseXp = Math.max(1, smeltSpec.xp * smeltQty);
              const sabMult = sabLvl === 3 ? 1.8 : (sabLvl === 2 ? 1.5 : (sabLvl === 1 ? 1.25 : 1.0));
              try { player.addExperience(Math.round(baseXp * sabMult)); } catch (e) {}
            }
          }

          // Paso B: Iman I absorbe drops restantes del bloque roto
          if (hasMagnet) {
            const inv = getContainer(player);
            if (!inv) return;
            const afterDrops = dim.getEntities({ type: "minecraft:item", location: center, maxDistance: 3.5 });
            for (const itemEnt of afterDrops) {
              if (!Boolean(itemEnt?.isValid) || processedDropEntityIds.has(itemEnt.id)) continue;
              const stack = itemEnt.getComponent?.("minecraft:item")?.itemStack;
              if (!stack) continue;
              processedDropEntityIds.add(itemEnt.id);
              while (processedDropEntityIds.size > 256) processedDropEntityIds.delete(processedDropEntityIds.values().next().value);

              const entPos = { x: itemEnt.location.x, y: itemEnt.location.y, z: itemEnt.location.z };
              const clone = stack.clone();
              itemEnt.remove();
              const leftover = inv.addItem(clone);
              if (leftover && leftover.amount > 0) {
                const sp = dim.spawnItem(leftover, entPos);
                if (sp) processedDropEntityIds.add(sp.id);
              }
            }
          }
        } catch (e) {}
      }, 1);
    }

    if (isCreative || !perm.allowed || !isAddonHydrated()) return;

    const profile = getOrCreatePlayerProfile(player);
    const bonuses = computeSkillPassiveBonuses(profile);

    // 2. XP RPG Mineria & Sabiduria & Pasivo Doble Drop (solo bloques naturales, nunca puestos)
    const miningXp = MINING_BLOCK_XP[brokenId];
    if (miningXp && !wasPlaced) {
      grantSkillXpToPlayer(player, "mining", miningXp);

      if (sabLvl > 0 && MINING_ORE_EXTRA_DROP[brokenId]) {
        const sabRatio = sabLvl === 3 ? 0.80 : (sabLvl === 2 ? 0.50 : 0.25);
        try { player.addExperience(Math.max(1, Math.round((miningXp * 0.25) * sabRatio))); } catch (e) {}
      }

      if (!enchants.silkTouch && MINING_ORE_EXTRA_DROP[brokenId] && Math.random() < bonuses.miningDoubleChance) {
        const dropId = (hasAutoSmelt && AUTO_SMELT_ORES[brokenId])
          ? AUTO_SMELT_ORES[brokenId].ingotId
          : MINING_ORE_EXTRA_DROP[brokenId];
        try {
          const extra = new ItemStack(dropId, 1);
          if (hasMagnet) {
            const rem = getContainer(player)?.addItem(extra);
            if (rem && rem.amount > 0) dim.spawnItem(rem, { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });
          } else {
            dim.spawnItem(extra, { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });
          }
        } catch (e) {}
      }
    }

    // 3. XP Ingenieria por menas relacionadas a polvora/redstone/cobre
    const engXp = ENGINEERING_ORE_XP[brokenId];
    if (engXp && !wasPlaced) {
      grantSkillXpToPlayer(player, "engineering", engXp);
    }

    // 4. XP RPG Tala y Granja (troncos naturales) + bono pasivo madera extra
    if (LOG_BLOCK_TYPES.has(brokenId) && !wasPlaced) {
      grantSkillXpToPlayer(player, "gathering", 6);
      if (Math.random() < bonuses.gatheringExtraChance) {
        try {
          const extraLog = new ItemStack(brokenId, 1);
          if (hasMagnet) {
            const rem = getContainer(player)?.addItem(extraLog);
            if (rem && rem.amount > 0) dim.spawnItem(rem, { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });
          } else {
            dim.spawnItem(extraLog, { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });
          }
        } catch (e) {}
      }
    }

    // 5. Cultivos rotos directamente
    const cropSpec = GATHERING_CROP_STATES[brokenId];
    if (cropSpec) {
      const permBlock = event.brokenBlockPermutation;
      let st = permBlock?.getState?.(cropSpec.state);
      if (st === undefined && cropSpec.fallbackState) st = permBlock?.getState?.(cropSpec.fallbackState);
      if (Number(st) === cropSpec.mature) {
        grantSkillXpToPlayer(player, "gathering", cropSpec.xp);
        if (Math.random() < bonuses.gatheringExtraChance) {
          try {
            dim.spawnItem(new ItemStack(cropSpec.productId, 1), { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });
          } catch (e) {}
        }
      }
    }
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "playerBreakBlock", category: "runtime" });
  }
});

// Cosecha rapida de survival_utility_addon (clic derecho) tambien otorga XP Tala y Granja
world.afterEvents.playerInteractWithBlock.subscribe((event) => {
  try {
    const player = event?.player;
    const block = event?.block;
    if (!Boolean(player?.isValid) || !block || !isAddonHydrated()) return;
    const cropSpec = GATHERING_CROP_STATES[block.typeId];
    if (!cropSpec) return;

    const perm = block.permutation;
    let st = perm?.getState?.(cropSpec.state);
    if (st === undefined && cropSpec.fallbackState) st = perm?.getState?.(cropSpec.fallbackState);
    if (Number(st) !== cropSpec.mature) return;

    const pos = { x: block.x, y: block.y, z: block.z };
    const permCheck = evaluateArcaneTablePlacementPermission(player, pos, block.dimension.id, getProtectionContext(player));
    if (!permCheck.allowed) return;

    const now = Date.now();
    const cdKey = `crop:${player.id}:${pos.x}:${pos.y}:${pos.z}`;
    if (now - (interactCooldowns.get(cdKey) || 0) < 400) return;
    interactCooldowns.set(cdKey, now);
    while (interactCooldowns.size > 128) interactCooldowns.delete(interactCooldowns.keys().next().value);

    grantSkillXpToPlayer(player, "gathering", cropSpec.xp);
    const bonuses = computeSkillPassiveBonuses(getOrCreatePlayerProfile(player));
    if (Math.random() < bonuses.gatheringExtraChance) {
      try {
        block.dimension.spawnItem(new ItemStack(cropSpec.productId, 1), { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });
      } catch (e) {}
    }
  } catch (e) {}
});

// Combate, Defensa, Agilidad, Vampirismo, Cazador de Hordas, Pluma Real, Toque Vital
world.afterEvents.entityHurt.subscribe((event) => {
  try {
    const victim = event?.hurtEntity;
    if (!Boolean(victim?.isValid)) return;
    const damage = Number(event.damage || 0);
    if (damage <= 0) return;

    const cause = event.damageSource?.cause;
    const attacker = event.damageSource?.damagingEntity;
    const isVictimPlayer = victim.typeId === "minecraft:player";

    // A) Atacante jugador -> Vampirismo, Cazador de Hordas y Combate RPG PvE
    if (attacker && attacker.typeId === "minecraft:player" && Boolean(attacker.isValid) && victim.id !== attacker.id) {
      if (victim.typeId !== PROP_ENTITY_ID && !applyingBonusDamageTargetIds.has(victim.id)) {
        const held = getMainhandItem(attacker);
        const heldLore = held ? getItemLoreSafe(held) : [];
        const isHostile = HOSTILE_MOBS.has(victim.typeId) || Boolean(victim.hasTag?.("horde_mob")) || Boolean(victim.hasTag?.("horde_apocalypse_mob"));

        // Cazador de Hordas + Bono pasivo Combate PvE
        let extraDmg = 0;
        if (isHostile) {
          const hunterLvl = getCustomEnchantLevel(heldLore, "cazador_hordas");
          if (hunterLvl > 0) extraDmg += hunterLvl * 1.5;
          if (isAddonHydrated()) {
            const cBonus = computeSkillPassiveBonuses(getOrCreatePlayerProfile(attacker)).combatPveBonusRatio;
            extraDmg += damage * cBonus;
          }
          // Golpe critico visual en Combate >= 5
          const combatLv = Number(getOrCreatePlayerProfile(attacker)?.skills?.combat?.level || 1);
          if (combatLv >= 5 && Math.random() < 0.20) {
            extraDmg += 1.5;
            spawnSurvivalParticle(victim.dimension, "fcx:sp_pet_sparkle", victim.location, [1.0, 0.35, 0.25]);
          }
        }

        if (extraDmg >= 0.4) {
          const hpComp = victim.getComponent?.("minecraft:health");
          if (hpComp && hpComp.currentValue > 0) {
            applyingBonusDamageTargetIds.add(victim.id);
            try {
              victim.applyDamage(Number(extraDmg.toFixed(1)), {
                cause: EntityDamageCause.entityAttack,
                damagingEntity: attacker,
              });
            } catch (e) {} finally {
              applyingBonusDamageTargetIds.delete(victim.id);
            }
          }
        }

        // Vampirismo I-II (15% / 25% curar 1 / 2 HP, CD 1.5s)
        const vampLvl = getCustomEnchantLevel(heldLore, "vampirismo");
        if (vampLvl > 0 && held && (held.typeId.endsWith("_sword") || held.typeId.endsWith("_axe"))) {
          const now = Date.now();
          if (now - (vampirismCooldowns.get(attacker.id) || 0) >= 1500) {
            const chance = vampLvl === 2 ? 0.25 : 0.15;
            if (Math.random() < chance) {
              vampirismCooldowns.set(attacker.id, now);
              const hpAtk = attacker.getComponent?.("minecraft:health");
              if (hpAtk && hpAtk.currentValue > 0 && hpAtk.currentValue < hpAtk.effectiveMax) {
                hpAtk.setCurrentValue(Math.min(hpAtk.effectiveMax, hpAtk.currentValue + vampLvl));
                spawnSurvivalParticle(attacker.dimension, "fcx:sp_pet_sparkle", attacker.location, [0.95, 0.22, 0.36]);
              }
            }
          }
        }

        // XP Combate RPG en PvP valido
        if (isVictimPlayer && isAddonHydrated()) {
          const now = Date.now();
          const key = `pvp:${attacker.id}`;
          if (now - (defenseXpCooldowns.get(key) || 0) >= 2500) {
            defenseXpCooldowns.set(key, now);
            grantSkillXpToPlayer(attacker, "combat", 8);
          }
        }
      }
    }

    // B) Victima jugador -> Defensa, Agilidad, Pluma Real, Toque Vital, Blindaje Anti-Polvora (vanilla)
    if (isVictimPlayer) {
      try {
        const gm = victim.getGameMode?.();
        if (gm === GameMode.Creative || gm === GameMode.Spectator) return;
      } catch (e) {}

      const hpComp = victim.getComponent?.("minecraft:health");
      if (!hpComp || hpComp.currentValue <= 0) return;

      const eq = getEquippable(victim);
      const boots = eq?.getEquipment?.(EquipmentSlot.Feet);
      const chest = eq?.getEquipment?.(EquipmentSlot.Chest);
      const profile = isAddonHydrated() ? getOrCreatePlayerProfile(victim) : null;
      const bonuses = profile ? computeSkillPassiveBonuses(profile) : null;

      // 1. Mitigacion Caida (Pluma Real I-II + Agilidad)
      if (cause === EntityDamageCause.fall) {
        const featherLvl = boots ? getCustomEnchantLevel(getItemLoreSafe(boots), "pluma_real") : 0;
        const enchRed = featherLvl === 2 ? 0.50 : (featherLvl === 1 ? 0.25 : 0);
        const skillRed = bonuses ? bonuses.agilityFallReduceRatio : 0;
        const totalRed = Math.min(0.75, enchRed + skillRed);
        if (totalRed > 0 && hpComp.currentValue < hpComp.effectiveMax) {
          const heal = Math.min(damage * totalRed, hpComp.effectiveMax - hpComp.currentValue);
          if (heal > 0.1) hpComp.setCurrentValue(Math.min(hpComp.effectiveMax, hpComp.currentValue + heal));
        }
        if (isAddonHydrated()) {
          grantSkillXpToPlayer(victim, "agility", Math.max(3, Math.min(18, Math.round(damage * 2))));
        }
        return;
      }

      // 2. Mitigacion Explosiva Vanilla (Creeper / TNT), evitando doble-descuento con pyro_combat_addon
      if (cause === EntityDamageCause.entityExplosion || cause === EntityDamageCause.blockExplosion) {
        if (globalThis.__pyro_applying_damage_tick__ !== system.currentTick) {
          const blastResist = Math.max(0, Math.min(0.45, Number(victim.getDynamicProperty?.(BLAST_RESIST_PROP) || 0)));
          if (blastResist > 0 && hpComp.currentValue < hpComp.effectiveMax) {
            const heal = Math.min(damage * blastResist, hpComp.effectiveMax - hpComp.currentValue);
            if (heal > 0.1) hpComp.setCurrentValue(Math.min(hpComp.effectiveMax, hpComp.currentValue + heal));
          }
        }
      } else if (bonuses && bonuses.defensePveReduceRatio > 0 && (!attacker || attacker.typeId !== "minecraft:player")) {
        // 3. Defensa RPG: mitigacion PvE / ambiental (hasta 15%)
        if (hpComp.currentValue < hpComp.effectiveMax) {
          const heal = Math.min(damage * bonuses.defensePveReduceRatio, hpComp.effectiveMax - hpComp.currentValue);
          if (heal > 0.1) hpComp.setCurrentValue(Math.min(hpComp.effectiveMax, hpComp.currentValue + heal));
        }
      }

      // 4. Toque Vital I-II (Pechera, <= 30% HP, CD 60s) + Defensa Nv15/25 Absorcion controlada
      const now = Date.now();
      const vitalLvl = chest ? getCustomEnchantLevel(getItemLoreSafe(chest), "toque_vital") : 0;
      if (vitalLvl > 0 && (hpComp.currentValue / Math.max(1, hpComp.effectiveMax)) <= 0.30) {
        if (now - (vitalTouchCooldowns.get(victim.id) || 0) >= 60000) {
          vitalTouchCooldowns.set(victim.id, now);
          victim.addEffect("absorption", 200, { amplifier: vitalLvl >= 2 ? 1 : 0, showParticles: true });
          try { victim.playSound("random.orb", { volume: 0.85, pitch: 1.2 }); } catch (e) {}
          spawnSurvivalParticle(victim.dimension, "fcx:sp_pet_sparkle", victim.location, [1.0, 0.85, 0.25]);
        }
      } else if (bonuses && bonuses.defenseAbsorptionAmp >= 0 && (hpComp.currentValue / Math.max(1, hpComp.effectiveMax)) <= 0.50) {
        const defAbKey = `defabs:${victim.id}`;
        if (now - (vitalTouchCooldowns.get(defAbKey) || 0) >= 45000) {
          vitalTouchCooldowns.set(defAbKey, now);
          victim.addEffect("absorption", 180, { amplifier: bonuses.defenseAbsorptionAmp, showParticles: false });
        }
      }

      // 5. Agilidad: burst breve Speed I (3s) al recibir golpe en combate
      if (attacker && profile && profile.skills.agility.level >= 3) {
        if (now - (agilityDodgeCooldowns.get(victim.id) || 0) >= 20000) {
          agilityDodgeCooldowns.set(victim.id, now);
          victim.addEffect("speed", 60, { amplifier: 0, showParticles: false });
        }
      }

      // 6. XP Defensa (cooldown 4s anti-farmeo en lava/cactus)
      if (isAddonHydrated() && now - (defenseXpCooldowns.get(victim.id) || 0) >= 4000) {
        defenseXpCooldowns.set(victim.id, now);
        grantSkillXpToPlayer(victim, "defense", Math.max(4, Math.min(18, Math.round(damage * 2.2))));
      }
    }
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "entityHurt", category: "runtime" });
  }
});

// Sabiduria + Combate RPG XP al derrotar mobs
world.afterEvents.entityDie.subscribe((event) => {
  try {
    const dead = event?.deadEntity;
    const killer = event?.damageSource?.damagingEntity;
    if (!dead || !killer || killer.typeId !== "minecraft:player" || !Boolean(killer.isValid)) return;
    if (!isAddonHydrated()) return;

    const isHostile = HOSTILE_MOBS.has(dead.typeId) || Boolean(dead.hasTag?.("horde_mob")) || Boolean(dead.hasTag?.("horde_apocalypse_mob"));
    if (!isHostile) return;

    const isBoss = dead.typeId.startsWith("fcx:") && dead.typeId.includes("_boss");
    grantSkillXpToPlayer(killer, "combat", isBoss ? 40 : 14);

    const held = getMainhandItem(killer);
    const sabLvl = held ? getCustomEnchantLevel(getItemLoreSafe(held), "sabiduria") : 0;
    if (sabLvl > 0) {
      const bonusXp = sabLvl === 3 ? 8 : (sabLvl === 2 ? 5 : 3);
      try { killer.addExperience(bonusXp); } catch (e) {}
    }
  } catch (e) {}
});

// Colocacion Mesa Arcana + XP Ingenieria usando explosivos de pyro_combat_addon
world.afterEvents.itemUse.subscribe((event) => {
  try {
    const player = event?.source;
    const item = event?.itemStack;
    if (!Boolean(player?.isValid) || !item?.typeId) return;

    if (PYRO_ENGINEERING_ITEMS.has(item.typeId) && isAddonHydrated()) {
      const now = Date.now();
      if (now - (pyroUseXpCooldowns.get(player.id) || 0) >= 1500) {
        pyroUseXpCooldowns.set(player.id, now);
        grantSkillXpToPlayer(player, "engineering", 9);
      }
      return;
    }

    if (item.typeId !== "fcx:mesa_arcana") return;
    if (!requireHydratedOrWarn(player)) return;

    const hit = player.getBlockFromViewDirection?.({ maxDistance: 5.5 });
    const block = hit?.block;
    if (!block || !block.isSolid) {
      player.sendMessage("§e[Mesa Arcana] §7Apunta a un bloque sólido a menos de 5 bloques.");
      return;
    }

    const dim = player.dimension;
    const placePos = {
      x: Math.floor(block.x) + 0.5,
      y: Math.floor(block.y) + 1,
      z: Math.floor(block.z) + 0.5,
    };
    const perm = evaluateArcaneTablePlacementPermission(player, placePos, dim.id, getProtectionContext(player));
    if (!perm.allowed) {
      const msg = perm.reason === "spawn"
        ? "§c[Mesa Arcana] §7No puedes colocar Mesas Arcanas dentro del Spawn."
        : perm.reason === "bridge_syncing"
          ? SYNCING_MSG
          : "§c[Mesa Arcana] §7Zona protegida por otro jugador o SafeZone.";
      player.sendMessage(msg);
      return;
    }
    if (!isPlacementSpaceClear(dim, placePos)) {
      player.sendMessage("§c[Mesa Arcana] §7Necesitas 2 bloques de aire libres encima.");
      return;
    }

    const pRot = player.getRotation?.() || { y: 0 };
    const yaw = snapCardinalYaw((pRot.y || 0) + 180);
    placeArcaneTableAt(player, dim, placePos, yaw);
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "itemUse", category: "runtime" });
  }
});

// Interaccion con fcx:survival_prop (solo variant 4 / Mesas Arcanas)
world.afterEvents.playerInteractWithEntity.subscribe((event) => {
  try {
    const player = event?.player;
    const target = event?.target;
    if (!Boolean(player?.isValid) || !Boolean(target?.isValid)) return;
    if (target.typeId !== PROP_ENTITY_ID) return;

    const variantVal = target.getComponent?.("minecraft:variant")?.value;
    if (!isAddonHydrated()) {
      if (variantVal === PROP_VARIANT_ARCANE_TABLE) player.sendMessage(SYNCING_MSG);
      return;
    }

    const db = loadArcaneTablesDb();
    const matched = findArcaneTableByEntity(db, target);
    if (variantVal !== PROP_VARIANT_ARCANE_TABLE && !matched) return;

    const now = Date.now();
    const prev = interactCooldowns.get(player.id) || 0;
    if (now - prev < 450) return;
    interactCooldowns.set(player.id, now);
    while (interactCooldowns.size > 128) interactCooldowns.delete(interactCooldowns.keys().next().value);

    if (matched) {
      openArcaneTableMenu(player, matched.id);
    } else {
      player.sendMessage("§e[Mesa Arcana] §7Esta Mesa Arcana ya no está registrada en la base de datos.");
    }
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "playerInteractWithEntity", category: "runtime" });
  }
});

world.afterEvents.playerSpawn.subscribe((event) => {
  try {
    const p = event?.player;
    if (!Boolean(p?.isValid)) return;
    system.runTimeout(() => {
      if (Boolean(p?.isValid) && isAddonHydrated()) syncPlayerRpgCombatProps(p);
    }, 10);
  } catch (e) {}
});

world.afterEvents.playerLeave.subscribe((event) => {
  const pid = event?.playerId;
  if (pid) {
    lastExplorationPos.delete(pid);
    vampirismCooldowns.delete(pid);
    vitalTouchCooldowns.delete(pid);
    defenseXpCooldowns.delete(pid);
    agilityDodgeCooldowns.delete(pid);
    engineeringXpCooldowns.delete(pid);
    pyroUseXpCooldowns.delete(pid);
    interactCooldowns.delete(pid);
    activePlacementLocks.delete(pid);
  }
  if (rpgDbDirty && isAddonHydrated()) {
    flushRpgDb(true);
  }
});

// === COMANDOS CUSTOM (/s:arcana, /s:habilidades, /s:rpg) ===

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
        return { status: CustomCommandStatus.Success, message: "Menú Survival+ RPG abierto." };
      }
    );
  };

  register("arcana", "Administra tus Mesas Arcanas 3D y consulta los 10 encantamientos custom", openArcanaDirectoryMenu);
  register("habilidades", "Abre tu árbol de 6 Habilidades Pasivas RPG y Top 10", openRpgSkillsMenu);
  register("rpg", "Alias de /s:habilidades — abre tu árbol RPG y Top 10", openRpgSkillsMenu);
});
