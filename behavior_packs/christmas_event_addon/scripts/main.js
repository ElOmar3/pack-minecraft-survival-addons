import {
  CommandPermissionLevel,
  CustomCommandStatus,
  EnchantmentType,
  EntityDamageCause,
  EquipmentSlot,
  GameMode,
  ItemStack,
  MolangVariableMap,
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
globalThis.__sqlite_local_addons_v3__.add("christmas_event_addon");
globalThis.__sqlite_sync_complete_v2__.delete("christmas_event_addon");
globalThis.__sqlite_request_sync_v3__("christmas_event_addon", 0);
system.runTimeout(() => {
  // Si BDS descartó los stdin emitidos durante el arranque inicial, se re-solicita en vivo en tick 20.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("christmas_event_addon");
    if (state && !state.complete && !state.degraded && (!state.lastPacketAt || (Date.now() - state.lastPacketAt) >= 1500)) {
      globalThis.__sqlite_request_sync_v3__("christmas_event_addon", 1);
    }
  } catch (e) {}
}, 20);
system.runTimeout(() => {
  // Los relays V2 no entregaban una confirmación ordenada durante /reload.
  // Se solicita una sola reconciliación; con el relay V3 no hay segunda carga.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("christmas_event_addon");
    if (!state || (!state.complete && Number(state.protocol || 0) < 3)) globalThis.__sqlite_request_sync_v3__("christmas_event_addon", 2);
  } catch (e) {}
}, 120);
system.runTimeout(() => {
  // Sin demonio (mundo importado sin bridge) se opera en modo degradado tras ~10s: RAM es la fuente de verdad,
  // pero marcando escrituras unhydrated=true para que el demonio nunca permita vaciar la BD si llega tarde.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("christmas_event_addon");
    if (state && !state.complete) {
      state.degraded = true;
      globalThis.__sqlite_sync_complete_v2__.set("christmas_event_addon", Date.now());
      globalThis.__sqlite_flush_pending_v3__("christmas_event_addon", true);
    }
  } catch (e) {}
}, 200);
system.runTimeout(() => {
  // Reconciliación tardía por si BDS demoró >10s en habilitar el transporte de comandos.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("christmas_event_addon");
    if (state && !state.complete && !state.lastPacketAt) {
      try { console.warn("[SQLITE_REQUEST_SYNC] " + JSON.stringify({ addon: "christmas_event_addon", protocol: 3, attempt: 3 })); } catch (e) {}
    }
  } catch (e) {}
}, 400);
// === FIN PERSISTENCIA SQLITE PUENTE V3 ===

const ADDON_ID = "christmas_event_addon";
const COMMAND_NAMESPACE = "s";
const PREFIX = "§c§l[§fNavidad§c§l]§r";

// Economía estacional aislada (nunca toca money ni emission_earned)
const CANDY_CANES_OBJECTIVE = "candy_canes";
const CANDY_CANES_DISPLAY = "§cBastones";
const CANDY_EARNED_OBJECTIVE = "fcx_bastones_top";
const CANDY_EARNED_DISPLAY = "§cBastones Ganados";
const MAX_CANDY_CANES_BALANCE = 1000000;

// Claves SQLite
const ADVENT_KEY = "christmas_advent_v1";
const SNOW_PREF_KEY = "christmas_snow_pref_v1";
const COMBAT_DAILY_KEY = "christmas_combat_daily_v1";
const CANDY_STATS_KEY = "christmas_candy_stats_v1";
const AIRDROP_CONFIG_KEY = "christmas_airdrop_config_v1";
const BOSS_CONFIG_KEY = "christmas_boss_config_v1";
const MAILBOX_KEY = "christmas_mailbox_v1";
const KNOWN_PLAYERS_KEY = "christmas_known_players_v1";
const STALL_LIGHTS_KEY = "christmas_stall_lights_v1";

// Constantes de los 3 Mini-Jefes 3D Navideños (Rotación Unificada Fase 7C)
const ENTITY_FROST_BOSS = "fcx:frost_golem_boss";
const ENTITY_KRAMPUS_BOSS = "fcx:krampus_boss";
const ENTITY_SNOW_COLOSSUS_BOSS = "fcx:snow_colossus_boss";
const BOSS_INTERVAL_MS = 180 * 60 * 1000; // 180 minutos
const BOSS_TTL_MS = 25 * 60 * 1000; // 25 minutos
const BOSS_MIN_DAMAGE_REWARD = 30;
const BOSS_MAX_STRAYS = 3;
const BOSS_MAX_KRAMPUS_MINIONS = 3;
const BOSS_PHASE_COOLDOWNS = { 1: 110, 2: 84, 3: 68 }; // 5.5s, 4.2s, 3.4s

const BOSS_ROSTER = [
  {
    typeId: ENTITY_FROST_BOSS,
    name: "Rey de la Escarcha",
    nameTag: "§b§lRey de la Escarcha §f[Jefe Navideño]",
    color: "§b",
    hpLabel: "750 HP",
    abilityTicks: 110,
    abilityRadius: 18,
    retreatMsg: "§bEl Rey de la Escarcha se ha retirado entre la ventisca al pasar 25 minutos.",
  },
  {
    typeId: ENTITY_KRAMPUS_BOSS,
    name: "Krampus Navideño",
    nameTag: "§4§lKrampus Navideño §f[Jefe Festivo]",
    color: "§c",
    hpLabel: "680 HP",
    abilityTicks: 110,
    abilityRadius: 18,
    retreatMsg: "§cKrampus Navideño ha desaparecido entre las sombras al pasar 25 minutos.",
  },
  {
    typeId: ENTITY_SNOW_COLOSSUS_BOSS,
    name: "Coloso de Nieve",
    nameTag: "§f§lColoso de Nieve §b[Jefe Invernal]",
    color: "§f",
    hpLabel: "850 HP",
    abilityTicks: 110,
    abilityRadius: 18,
    retreatMsg: "§fEl Coloso de Nieve se ha desvanecido en la tormenta al pasar 25 minutos.",
  },
];
const BOSS_ROSTER_BY_ID = new Map(BOSS_ROSTER.map((b) => [b.typeId, b]));

// Constantes del Buzón / Amigo Secreto
const MAILBOX_MAX_PENDING = 20;
const MAILBOX_SEND_COOLDOWN_MS = 30 * 1000; // 30 segundos
const MAILBOX_MAX_MESSAGE_LEN = 80;
const KNOWN_PLAYERS_MAX = 250;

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

// Constantes de nieve ambiental ligera (compatible con /reload)
const SNOW_INTERVAL_TICKS = 8;
const SNOW_SPAWN_RADIUS_SQ = 96 * 96;
const SNOW_AIRDROP_RADIUS_SQ = 80 * 80;
const SNOW_OVERWORLD_MIN_Y = -60;
const SNOW_OVERWORLD_MAX_Y = 315;
const SNOW_CACHE_MAX_ENTRIES = 200;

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
const ENTITY_PIROTECNIA_STALL = "fcx:pirotecnia_stall";
const ENTITY_FIREWORK_PROP = "fcx:firework_prop";
const ENTITY_FIREWORK_CAKE = "fcx:firework_cake";
const ENTITY_FIREWORK_FERIA = "fcx:firework_feria_prop";

// Ítems de Pirotecnia Mexicana + Cohetes Navideños (Fase 7A / Fase 8A 2.0 / Fase 9A / Fase 9B)
const ITEM_CEBOLLITA = "fcx:cebollita";
const ITEM_LUZ_BENGALA = "fcx:luz_bengala";
const ITEM_COHETON = "fcx:coheton_mexicano";
const ITEM_XMAS_FIREWORK = "fcx:christmas_firework";
const ITEM_CASTILLO = "fcx:castillo_pirotecnico";
const ITEM_CASTILLO_MEDIANO = "fcx:castillo_mediano";
const ITEM_CASTILLO_GRANDE = "fcx:castillo_grande";
const ITEM_BATERIA_CHICA = "fcx:bateria_chica";
const ITEM_BATERIA_MEDIANA = "fcx:bateria_mediana";
const ITEM_BATERIA_GRANDE = "fcx:bateria_grande";
const ITEM_BATERIA_SUPREMA = "fcx:bateria_suprema";
const ITEM_BATERIA_IMPERIAL = "fcx:bateria_imperial_1000";

// Fase 9B: Gran Feria Pirotécnica Mexicana (16 Pirotecnias Reales; luz_bengala mejorada)
const ITEM_BRUJITA = "fcx:brujita";
const ITEM_HUEVO_CODORNIZ = "fcx:huevo_codorniz";
const ITEM_BOMBA_HUMO = "fcx:bomba_humo";
const ITEM_BUSCAPIES = "fcx:buscapies";
const ITEM_PALOMA_R15 = "fcx:paloma_r15";
const ITEM_ABEJITA = "fcx:abejita";
const ITEM_FLASH_STROBE = "fcx:flash_strobe";
const ITEM_VELA_ROMANA = "fcx:vela_romana";
const ITEM_CHIFLADOR = "fcx:chiflador";
const ITEM_MORTERO_MANO = "fcx:mortero_mano";
const ITEM_VOLCAN_DORADO = "fcx:volcan_dorado";
const ITEM_REHILETE = "fcx:rehilete";
const ITEM_METRALLETA = "fcx:metralleta";
const ITEM_TUBO_MORTERO = "fcx:tubo_mortero";
const ITEM_TORITO_FERIA = "fcx:torito_feria";

// Fase 7B: Piñata Interactiva, 4 Bloques Decorativos 3D y 6 Comidas de Posada
const ITEM_PINATA = "fcx:pinata_estrella";
const ENTITY_PINATA = "fcx:pinata_estrella";
const BLOCK_NUTCRACKER = "fcx:nutcracker_decor";
const BLOCK_SNOWMAN_DECOR = "fcx:snowman_decor";
const BLOCK_CANDY_CANE_LAMP = "fcx:candy_cane_lamp";
const BLOCK_CANDLE_CENTER = "fcx:candle_centerpiece";
const ITEM_PONCHE = "fcx:ponche_navideno";
const ITEM_CHOCOLATE = "fcx:chocolate_caliente";
const ITEM_BUNUELO = "fcx:bunuelo";
const ITEM_TAMAL = "fcx:tamal_navideno";
const ITEM_PAVO = "fcx:pavo_horneado";
const ITEM_ROSCA = "fcx:rosca_reyes";

// Fase 8C: 6 Nuevos Bloques Decorativos 3D + 5 Ítems Interactivos Festivos
const BLOCK_FIREPLACE = "fcx:christmas_fireplace";
const BLOCK_SLEIGH = "fcx:christmas_sleigh";
const BLOCK_MAILBOX = "fcx:santa_mailbox";
const BLOCK_POSADA_TABLE = "fcx:posada_table";
const BLOCK_SNOW_GLOBE = "fcx:snow_globe";
const BLOCK_STAR_BETHLEHEM = "fcx:star_of_bethlehem";

const ITEM_BELL = "fcx:christmas_bell";
const ITEM_FROST_SNOWBALL = "fcx:frost_snowball";
const ITEM_CONFETTI_CANNON = "fcx:confetti_cannon";
const ITEM_SNOW_WAND = "fcx:snow_wand";
const ITEM_MUSIC_BOX = "fcx:christmas_music_box";

const TOY_ITEM_IDS = new Set([
  ITEM_BELL,
  ITEM_FROST_SNOWBALL,
  ITEM_CONFETTI_CANNON,
  ITEM_SNOW_WAND,
  ITEM_MUSIC_BOX,
]);

const SHOP_PRICE_DECOR_FIREPLACE = 55;
const SHOP_PRICE_DECOR_SLEIGH = 65;
const SHOP_PRICE_DECOR_MAILBOX = 42;
const SHOP_PRICE_DECOR_POSADA_TABLE = 38;
const SHOP_PRICE_DECOR_SNOW_GLOBE = 35;
const SHOP_PRICE_DECOR_STAR = 45;

const SHOP_PRICE_TOY_BELL = 55;
const SHOP_PRICE_TOY_FROST_SNOWBALL = 14;
const SHOP_PRICE_TOY_CONFETTI = 16;
const SHOP_PRICE_TOY_SNOW_WAND = 140;
const SHOP_PRICE_TOY_MUSIC_BOX = 125;

const mailboxBlockDebounceTicks = new Map(); // playerKey -> tick
const toyCooldowns = new Map(); // playerKey:itemId -> timestampMs
const trackedFrostSnowballs = new Map(); // entityId -> { shooterId, shooterName, dimId, spawnedAt }
const activeMusicBoxes = new Map(); // playerKey -> { sessionId, dimId, x, y, z, endsAt }
let musicBoxSeq = 0;

const MAX_ACTIVE_PINATAS = 4;
const PINATA_COOLDOWN_MS = 10000;
const PINATA_TTL_MS = 5 * 60 * 1000;
const PINATA_HITS_REQUIRED = 6;
const ROSCA_COOLDOWN_MS = 20000;

const SHOP_PRICE_DECOR_NUTCRACKER = 35;
const SHOP_PRICE_DECOR_SNOWMAN = 30;
const SHOP_PRICE_DECOR_LAMP = 40;
const SHOP_PRICE_DECOR_CANDLES = 28;
const SHOP_PRICE_POSADA_PINATA = 55;
const SHOP_PRICE_POSADA_PONCHE = 16;
const SHOP_PRICE_POSADA_CHOCO = 16;
const SHOP_PRICE_POSADA_BUNUELO = 14;
const SHOP_PRICE_POSADA_TAMAL = 20;
const SHOP_PRICE_POSADA_PAVO = 28;
const SHOP_PRICE_POSADA_ROSCA = 24;

const activePinatas = new Map(); // entityId -> { id, dimId, hits, spawnedAt, lastHitTick }
const pinataCooldowns = new Map(); // playerKey -> timestampMs
const roscaCooldowns = new Map(); // playerKey -> timestampMs

const FIREWORK_ITEM_IDS = new Set([
  ITEM_CEBOLLITA,
  ITEM_LUZ_BENGALA,
  ITEM_COHETON,
  ITEM_XMAS_FIREWORK,
  ITEM_CASTILLO,
  ITEM_CASTILLO_MEDIANO,
  ITEM_CASTILLO_GRANDE,
  ITEM_BATERIA_CHICA,
  ITEM_BATERIA_MEDIANA,
  ITEM_BATERIA_GRANDE,
  ITEM_BATERIA_SUPREMA,
  ITEM_BATERIA_IMPERIAL,
]);

const CASTLE_ITEM_IDS = new Set([
  ITEM_CASTILLO,
  ITEM_CASTILLO_MEDIANO,
  ITEM_CASTILLO_GRANDE,
]);

const CAKE_ITEM_IDS = new Set([
  ITEM_BATERIA_CHICA,
  ITEM_BATERIA_MEDIANA,
  ITEM_BATERIA_GRANDE,
  ITEM_BATERIA_SUPREMA,
  ITEM_BATERIA_IMPERIAL,
]);

const FERIA_9B_ITEM_IDS = new Set([
  ITEM_BRUJITA,
  ITEM_HUEVO_CODORNIZ,
  ITEM_BOMBA_HUMO,
  ITEM_BUSCAPIES,
  ITEM_PALOMA_R15,
  ITEM_ABEJITA,
  ITEM_FLASH_STROBE,
  ITEM_VELA_ROMANA,
  ITEM_CHIFLADOR,
  ITEM_MORTERO_MANO,
  ITEM_VOLCAN_DORADO,
  ITEM_REHILETE,
  ITEM_METRALLETA,
  ITEM_TUBO_MORTERO,
  ITEM_TORITO_FERIA,
]);

// Límites anti-lag de pirotecnia (100% no destructiva)
const MAX_ACTIVE_FIREWORKS = 6; // Arrojadizos y cohetes simultáneos
const MAX_ACTIVE_CASTLES = 2;   // Castillos pirotécnicos simultáneos
const MAX_ACTIVE_CAKES = 2;     // Baterías pirotécnicas 3D simultáneas
const MAX_ACTIVE_IMPERIAL = 1;  // Batería Imperial 1,000 tiros exclusiva (bloquea otras cajas mientras corre)
const MAX_ACTIVE_THROWABLES_9B = 10; // Arrojadizos 9B simultáneos
const MAX_ACTIVE_GROUND_FX_9B = 4;   // Efectos de piso 3D 9B simultáneos
const MAX_ACTIVE_TORITOS = 1;        // Torito de Feria simultáneo
const MAX_ACTIVE_HANDHELD_FX = 6;    // Efectos de mano simultáneos (Bengala/Vela/Chiflador)
const FW_COOLDOWN_NORMAL_MS = 3000;
const FW_COOLDOWN_BENGALA_MS = 2000;
const FW_COOLDOWN_CASTILLO_CHICO_MS = 15000;
const FW_COOLDOWN_CASTILLO_MEDIANO_MS = 25000;
const FW_COOLDOWN_CASTILLO_GRANDE_MS = 40000;
const FW_COOLDOWN_CAKE_CHICA_MS = 30000;
const FW_COOLDOWN_CAKE_MEDIANA_MS = 45000;
const FW_COOLDOWN_CAKE_GRANDE_MS = 60000;
const FW_COOLDOWN_CAKE_SUPREMA_MS = 90000;
const FW_COOLDOWN_CAKE_IMPERIAL_MS = 180000;

// Precios de Pirotecnia en Tienda de Bastones (Fase 8A / 9A / 9B)
const SHOP_PRICE_9B_BRUJITA = 8;        // Pack 8x
const SHOP_PRICE_9B_HUEVO = 12;         // Pack 4x
const SHOP_PRICE_9B_HUMO = 14;          // Pack 4x
const SHOP_PRICE_9B_BUSCAPIES = 14;     // Pack 4x
const SHOP_PRICE_9B_R15 = 22;           // Pack 2x
const SHOP_PRICE_9B_ABEJITA = 14;       // Pack 4x
const SHOP_PRICE_9B_STROBE = 16;        // Pack 3x
const SHOP_PRICE_9B_VELA = 26;          // Pack 2x
const SHOP_PRICE_9B_CHIFLADOR = 14;     // Pack 4x
const SHOP_PRICE_9B_MORTERO_MANO = 240; // 1x reutilizable
const SHOP_PRICE_9B_VOLCAN = 28;        // Pack 2x
const SHOP_PRICE_9B_REHILETE = 30;      // Pack 2x
const SHOP_PRICE_9B_METRALLETA = 34;    // Pack 2x
const SHOP_PRICE_9B_TUBO_MORTERO = 42;  // 1x
const SHOP_PRICE_9B_TORITO = 210;       // 1x Torito de Feria 3D

// Precios de Pirotecnia en Tienda de Bastones
const SHOP_PRICE_FW_CEBOLLITA = 12;     // Pack 4x
const SHOP_PRICE_FW_BENGALA = 12;       // Pack 4x
const SHOP_PRICE_FW_COHETON = 16;       // Pack 2x
const SHOP_PRICE_FW_ROCKET = 18;        // Pack 3x
const SHOP_PRICE_FW_CASTILLO = 85;      // 1x Castillo Chico
const SHOP_PRICE_FW_CASTILLO_MED = 190; // 1x Castillo Mediano
const SHOP_PRICE_FW_CASTILLO_GDE = 380; // 1x Castillo Grande
const SHOP_PRICE_CAKE_CHICA = 65;       // 1x Batería Chica (100 Tiros)
const SHOP_PRICE_CAKE_MEDIANA = 150;    // 1x Batería Mediana (200 Tiros)
const SHOP_PRICE_CAKE_GRANDE = 300;     // 1x Batería Grande (300 Tiros)
const SHOP_PRICE_CAKE_SUPREMA = 550;    // 1x Batería Suprema (500 Tiros)
const SHOP_PRICE_CAKE_IMPERIAL = 1800;  // 1x Batería Imperial Exclusiva (1,000 Tiros)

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

// Estados en memoria (locks, debounces, airdrops, jefe y jingles)
const combatDropCooldowns = new Map();
const santaNpcDebounceTicks = new Map();
const menuOpenDebounceTicks = new Map();
const adventClaimLocks = new Set();
const giftItemOpenLocks = new Set();
const claimedGiftEntityIds = new Set();
const activeJingleLocks = new Set();
const mailboxSendCooldowns = new Map();
const mailboxClaimLocks = new Set();
const activeAirdrops = new Map(); // entityId -> { id, x, y, z, dimensionId, spawnedAt, expiresAt, variantLabel }
let nextScheduledAirdropAt = Date.now() + AIRDROP_INTERVAL_MS;

// Estado del Mini-Jefe Rey de la Escarcha (máximo 1 activo a la vez)
let activeBoss = null; // { id, x, y, z, dimensionId, spawnedAt, expiresAt, enraged }
const bossDamageMap = new Map(); // playerId -> { name, damage }
let nextScheduledBossAt = Date.now() + BOSS_INTERVAL_MS;

console.warn("[FCX Navidad] christmas_event_addon Fase 6B inicializando...");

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

// =========================================================================
// MINI-MOTOR DE VILLANCICOS / JINGLES NAVIDEÑOS (0 KB EXTRA)
// =========================================================================

const SERVER_BRAND_NAME = "Laniatek Server's";
const CHRISTMAS_WELCOME_ENABLED = true;
const WELCOME_COOLDOWN_MS = 120 * 1000; // 120s anti-spam
const welcomeCooldowns = new Map();

const JINGLE_PATTERNS = {
  // Motivo rápido de 6 notas (Jingle Bells, ~1.2s)
  gift: [
    { tick: 0,  sound: "note.bell",  pitch: 1.12, volume: 0.65 },
    { tick: 4,  sound: "note.bell",  pitch: 1.12, volume: 0.65 },
    { tick: 8,  sound: "note.chime", pitch: 1.12, volume: 0.65 },
    { tick: 14, sound: "note.bell",  pitch: 1.33, volume: 0.65 },
    { tick: 18, sound: "note.bell",  pitch: 0.89, volume: 0.65 },
    { tick: 22, sound: "note.chime", pitch: 1.12, volume: 0.70 },
  ],
  // Acorde festivo ascendente de 5 notas (Adviento)
  advent: [
    { tick: 0,  sound: "note.bell",  pitch: 0.89, volume: 0.65 },
    { tick: 4,  sound: "note.bell",  pitch: 1.00, volume: 0.65 },
    { tick: 8,  sound: "note.bell",  pitch: 1.12, volume: 0.65 },
    { tick: 12, sound: "note.chime", pitch: 1.33, volume: 0.65 },
    { tick: 17, sound: "note.chime", pitch: 1.50, volume: 0.70 },
  ],
  // Fanfarria invernal de 7 notas (Victoria contra Rey de la Escarcha)
  boss: [
    { tick: 0,  sound: "note.bell",  pitch: 0.89, volume: 0.65 },
    { tick: 4,  sound: "note.bell",  pitch: 1.12, volume: 0.65 },
    { tick: 8,  sound: "note.bell",  pitch: 1.33, volume: 0.65 },
    { tick: 13, sound: "note.chime", pitch: 1.50, volume: 0.65 },
    { tick: 18, sound: "note.bell",  pitch: 1.33, volume: 0.65 },
    { tick: 22, sound: "note.chime", pitch: 1.50, volume: 0.65 },
    { tick: 27, sound: "note.chime", pitch: 1.78, volume: 0.72 },
  ],
  welcome: [
    { tick: 0, sound: "note.bell", pitch: 1.00, volume: 0.35 },
    { tick: 5, sound: "note.chime", pitch: 1.26, volume: 0.38 },
    { tick: 10, sound: "note.bell", pitch: 1.50, volume: 0.40 },
    { tick: 16, sound: "note.chime", pitch: 1.78, volume: 0.42 },
  ],
  // Arreglo navideño de 2 voces (~5.5s, estilo Jingle Bells en Sol mayor, 0 KB extra)
  welcome_song: [
    { tick: 0,   sound: "note.bell",  pitch: 1.335, volume: 0.52 },
    { tick: 0,   sound: "note.harp",  pitch: 1.059, volume: 0.34 },
    { tick: 6,   sound: "note.bell",  pitch: 1.335, volume: 0.50 },
    { tick: 12,  sound: "note.bell",  pitch: 1.335, volume: 0.54 },
    { tick: 12,  sound: "note.chime", pitch: 0.794, volume: 0.34 },
    { tick: 22,  sound: "note.bell",  pitch: 1.335, volume: 0.52 },
    { tick: 22,  sound: "note.harp",  pitch: 1.059, volume: 0.34 },
    { tick: 28,  sound: "note.bell",  pitch: 1.335, volume: 0.50 },
    { tick: 34,  sound: "note.bell",  pitch: 1.335, volume: 0.54 },
    { tick: 34,  sound: "note.chime", pitch: 0.794, volume: 0.34 },
    { tick: 44,  sound: "note.bell",  pitch: 1.335, volume: 0.52 },
    { tick: 44,  sound: "note.harp",  pitch: 1.059, volume: 0.34 },
    { tick: 50,  sound: "note.bell",  pitch: 1.587, volume: 0.54 },
    { tick: 56,  sound: "note.bell",  pitch: 1.059, volume: 0.52 },
    { tick: 56,  sound: "note.harp",  pitch: 0.794, volume: 0.32 },
    { tick: 62,  sound: "note.bell",  pitch: 1.189, volume: 0.52 },
    { tick: 68,  sound: "note.bell",  pitch: 1.335, volume: 0.55 },
    { tick: 68,  sound: "note.chime", pitch: 1.059, volume: 0.36 },
    { tick: 80,  sound: "note.bell",  pitch: 1.414, volume: 0.52 },
    { tick: 80,  sound: "note.harp",  pitch: 1.059, volume: 0.34 },
    { tick: 86,  sound: "note.bell",  pitch: 1.414, volume: 0.50 },
    { tick: 92,  sound: "note.bell",  pitch: 1.335, volume: 0.52 },
    { tick: 92,  sound: "note.harp",  pitch: 1.059, volume: 0.34 },
    { tick: 98,  sound: "note.bell",  pitch: 1.189, volume: 0.52 },
    { tick: 98,  sound: "note.harp",  pitch: 0.794, volume: 0.34 },
    { tick: 104, sound: "note.chime", pitch: 1.587, volume: 0.55 },
    { tick: 104, sound: "note.bell",  pitch: 1.059, volume: 0.50 },
    { tick: 104, sound: "note.harp",  pitch: 1.335, volume: 0.36 },
  ],
  castle_fanfare: [
    { tick: 0,  sound: "note.bell",  pitch: 0.89, volume: 0.72 },
    { tick: 4,  sound: "note.bell",  pitch: 1.12, volume: 0.72 },
    { tick: 8,  sound: "note.chime", pitch: 1.33, volume: 0.72 },
    { tick: 12, sound: "note.bell",  pitch: 1.50, volume: 0.75 },
    { tick: 17, sound: "note.chime", pitch: 1.33, volume: 0.72 },
    { tick: 21, sound: "note.bell",  pitch: 1.50, volume: 0.75 },
    { tick: 26, sound: "note.chime", pitch: 1.78, volume: 0.80 },
    { tick: 32, sound: "note.bell",  pitch: 1.50, volume: 0.75 },
    { tick: 36, sound: "note.chime", pitch: 1.78, volume: 0.82 },
    { tick: 42, sound: "note.chime", pitch: 2.00, volume: 0.85 },
  ],
};

function playChristmasJingle(player, kind = "gift") {
  if (!isValidPlayer(player)) return;
  const notes = JINGLE_PATTERNS[kind] || JINGLE_PATTERNS.gift;
  const lockKey = String(player.id || player.name).toLowerCase();
  if (activeJingleLocks.has(lockKey)) return;
  activeJingleLocks.add(lockKey);

  let maxTick = 0;
  for (const note of notes) {
    if (note.tick > maxTick) maxTick = note.tick;
    system.runTimeout(() => {
      if (!isValidPlayer(player)) return;
      playSoundSafe(player, note.sound, { pitch: note.pitch, volume: note.volume });
    }, note.tick);
  }
  system.runTimeout(() => {
    activeJingleLocks.delete(lockKey);
  }, maxTick + 6);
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

function getCandyEarnedObjective() {
  let obj = world.scoreboard.getObjective(CANDY_EARNED_OBJECTIVE);
  if (!obj) {
    try {
      obj = world.scoreboard.addObjective(CANDY_EARNED_OBJECTIVE, CANDY_EARNED_DISPLAY);
    } catch (e) {
      obj = world.scoreboard.getObjective(CANDY_EARNED_OBJECTIVE);
    }
  }
  return obj;
}

function syncCandyEarnedScoreboard(player, earnedValue) {
  if (!isValidPlayer(player)) return;
  const obj = getCandyEarnedObjective();
  if (!obj) return;
  const clamped = Math.max(0, Math.min(MAX_CANDY_CANES_BALANCE, Math.floor(Number(earnedValue) || 0)));
  try {
    const current = obj.getScore(player);
    if (current === clamped) return;
  } catch (e) {}
  try {
    obj.setScore(player, clamped);
  } catch (e) {
    try {
      obj.setScore(player.name, clamped);
    } catch (e2) {}
  }
}

function getPlayerCandyStats(player, allowMigrate = true) {
  if (!isValidPlayer(player)) return { name: "", earned: 0 };
  const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, player, CANDY_STATS_KEY);
  const parsed = globalThis.__sqlite_read_json_v3__(raw, null);
  if (parsed && typeof parsed === "object" && Number.isFinite(Number(parsed.earned))) {
    const earned = Math.max(0, Math.min(MAX_CANDY_CANES_BALANCE, Math.floor(Number(parsed.earned))));
    return { name: String(parsed.name || player.name), earned };
  }
  // Migración automática: si el jugador ya tiene saldo sin campo earned, inicializa earned con su saldo actual
  const currentBal = getCandyCanes(player);
  const migrated = { name: player.name, earned: currentBal };
  const sqliteReady = typeof globalThis.__sqlite_is_ready_v3__ === "function"
    ? globalThis.__sqlite_is_ready_v3__(ADDON_ID)
    : true;
  if (allowMigrate && sqliteReady) {
    globalThis.__sqlite_set_prop_v2__(ADDON_ID, player, CANDY_STATS_KEY, JSON.stringify(migrated));
  }
  return migrated;
}

function recordCandyCanesEarned(player, delta) {
  const amount = Math.floor(Number(delta) || 0);
  if (amount <= 0 || !isValidPlayer(player)) return 0;
  const stats = getPlayerCandyStats(player, false);
  const nextEarned = Math.min(MAX_CANDY_CANES_BALANCE, stats.earned + amount);
  const updated = { name: player.name, earned: nextEarned };
  globalThis.__sqlite_set_prop_v2__(ADDON_ID, player, CANDY_STATS_KEY, JSON.stringify(updated));
  syncCandyEarnedScoreboard(player, nextEarned);
  return nextEarned;
}

function syncOnlinePlayersCandyEarned() {
  try {
    for (const player of world.getAllPlayers()) {
      if (!isValidPlayer(player)) continue;
      const stats = getPlayerCandyStats(player, true);
      syncCandyEarnedScoreboard(player, stats.earned);
    }
  } catch (e) {}
}

function getCandyEarnedLeaderboard() {
  const byKey = new Map();
  try {
    const addonStore = globalThis.__sqlite_store_v2__?.get(ADDON_ID);
    if (addonStore && typeof addonStore.entries === "function") {
      for (const [ownerKey, props] of addonStore.entries()) {
        if (!ownerKey || ownerKey === "world" || !props) continue;
        const raw = props[CANDY_STATS_KEY];
        if (raw === undefined) continue;
        const parsed = globalThis.__sqlite_read_json_v3__(raw, null);
        if (!parsed || typeof parsed !== "object") continue;
        const earned = Math.max(0, Math.min(MAX_CANDY_CANES_BALANCE, Math.floor(Number(parsed.earned) || 0)));
        const displayName = String(parsed.name || ownerKey).trim();
        if (!displayName) continue;
        byKey.set(String(ownerKey).toLowerCase(), { name: displayName, earned });
      }
    }
  } catch (e) {}

  for (const player of world.getAllPlayers()) {
    if (!isValidPlayer(player)) continue;
    const stats = getPlayerCandyStats(player, true);
    syncCandyEarnedScoreboard(player, stats.earned);
    byKey.set(player.name.toLowerCase(), { name: player.name, earned: stats.earned });
  }

  return Array.from(byKey.values()).sort((a, b) => {
    if (b.earned !== a.earned) return b.earned - a.earned;
    return a.name.localeCompare(b.name);
  });
}

function openCandyEarnedRankingMenu(player) {
  if (!isValidPlayer(player)) return;
  const leaderboard = getCandyEarnedLeaderboard();
  const top10 = leaderboard.slice(0, 10);
  const myKey = player.name.toLowerCase();
  const myIdx = leaderboard.findIndex((e) => e.name.toLowerCase() === myKey);
  const myStats = getPlayerCandyStats(player, true);
  const myBalance = getCandyCanes(player);

  const lines = [
    "§c❄ §e§lTOP 10 BASTONES GANADOS §a❄",
    "§7Acumulado histórico de la temporada (no baja al comprar).",
    "",
  ];

  if (top10.length === 0) {
    lines.push("§7Aún no hay jugadores registrados en el ranking.");
  } else {
    for (let i = 0; i < top10.length; i++) {
      const entry = top10[i];
      const rank = i + 1;
      const medal = rank === 1 ? "§e★" : rank === 2 ? "§7★" : rank === 3 ? "§6★" : "§a•";
      const isMe = entry.name.toLowerCase() === myKey;
      const nameColor = isMe ? "§b§l" : rank <= 3 ? "§f" : "§7";
      lines.push(`${medal} §8#${rank} ${nameColor}${entry.name} §8» §c${entry.earned} §7bastones`);
    }
  }

  lines.push("");
  const rankLabel = myIdx >= 0 ? `#${myIdx + 1} de ${leaderboard.length}` : "Sin puesto";
  lines.push(`§fTu puesto: §e${rankLabel}`);
  lines.push(`§fGanados totales: §c§l${myStats.earned} §8| §fSaldo actual: §a${myBalance}`);

  const form = new ActionFormData()
    .title("§c§lTop Bastones Ganados")
    .body(lines.join("\n"))
    .button("§7Volver al Hub");

  safeOpenForm(form, player, () => openChristmasHub(player), () => openChristmasHub(player));
}

function addCandyCanes(player, delta, trackEarned = true) {
  const amount = Math.floor(Number(delta) || 0);
  if (amount <= 0 || !isValidPlayer(player)) return false;
  const current = getCandyCanes(player);
  const next = Math.min(MAX_CANDY_CANES_BALANCE, current + amount);
  const ok = setCandyCanes(player, next);
  if (ok && trackEarned) {
    recordCandyCanesEarned(player, amount);
  }
  return ok;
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
    if (!dead) return;

    // 1. Muerte de cualquiera de los 3 Mini-Jefes 3D Navideños
    if (BOSS_ROSTER_BY_ID.has(dead.typeId)) {
      handleFrostBossDeath(dead, event?.damageSource?.damagingEntity);
      return;
    }

    const killer = event?.damageSource?.damagingEntity;
    if (!HOSTILE_MOB_TYPES.has(dead.typeId)) return;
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

    playChristmasJingle(player, "advent");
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
    .button(`§2§lDecoración 3D Colocable\n§7Árbol, Chimenea, Trineo, Buzón y más`)
    .button(`§b§lJuguetes e Interactivos\n§7Campana, Varita, Cajita Musical y más`)
    .button(`§6§lPirotecnia Mexicana y Cohetes\n§7Cebollitas, Bengala, Cohetón y Castillo`)
    .button(`§d§lComida de Posada y Piñata\n§7Piñata 7 Picos, Ponche, Tamal, Pavo y Rosca`)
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
      openToysShop(player);
    } else if (idx === 5) {
      openFireworksShop(player);
    } else if (idx === 6) {
      openPosadaShop(player);
    } else if (idx === 7) {
      buyShopItem(player, "4x Galletas Navideñas", SHOP_PRICE_COOKIES_PACK, () => giveItemSafe(player, ITEM_COOKIE, 4), 1);
    } else if (idx === 8) {
      buyShopItem(player, "4x Bastones Físicos", SHOP_PRICE_CANDY_PACK, () => giveItemSafe(player, ITEM_CANDY_CANE, 4), 1);
    } else if (idx === 9) {
      exchangePhysicalCandyCanes(player);
    } else {
      openChristmasHub(player);
    }
  });
}

function openToysShop(player) {
  if (!isValidPlayer(player)) return;
  const balance = getCandyCanes(player);

  const form = new ActionFormData()
    .title("§b§lJuguetes e Interactivos")
    .body(
      `§7Tu saldo actual: §c§l${balance} Bastones\n` +
      `§7Ítems festivos interactivos (100% seguros y no destructivos):`
    )
    .button(`§e1x Campana Navideña\n§7Costo: §e${SHOP_PRICE_TOY_BELL} Bastones §8(Reutilizable, 8 notas musicales)`)
    .button(`§b4x Bola de Nieve Escarchada\n§7Costo: §e${SHOP_PRICE_TOY_FROST_SNOWBALL} Bastones §8(Guerra de nieve + Slowness)`)
    .button(`§a2x Cañón de Confeti Navideño\n§7Costo: §e${SHOP_PRICE_TOY_CONFETTI} Bastones §8(Cono festivo de confeti)`)
    .button(`§3§l1x Varita de Nieve\n§7Costo: §e${SHOP_PRICE_TOY_SNOW_WAND} Bastones §8(Reutilizable, nube de nieve)`)
    .button(`§d§l1x Cajita Musical Navideña\n§7Costo: §e${SHOP_PRICE_TOY_MUSIC_BOX} Bastones §8(Reutilizable, 3 villancicos)`)
    .button("§7Volver a Tienda de Bastones");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx === 0) {
      buyShopItem(player, "Campana Navideña", SHOP_PRICE_TOY_BELL, () => giveItemSafe(player, ITEM_BELL, 1), 1);
    } else if (idx === 1) {
      buyShopItem(player, "4x Bola de Nieve Escarchada", SHOP_PRICE_TOY_FROST_SNOWBALL, () => giveItemSafe(player, ITEM_FROST_SNOWBALL, 4), 1);
    } else if (idx === 2) {
      buyShopItem(player, "2x Cañón de Confeti Navideño", SHOP_PRICE_TOY_CONFETTI, () => giveItemSafe(player, ITEM_CONFETTI_CANNON, 2), 1);
    } else if (idx === 3) {
      buyShopItem(player, "Varita de Nieve", SHOP_PRICE_TOY_SNOW_WAND, () => giveItemSafe(player, ITEM_SNOW_WAND, 1), 1);
    } else if (idx === 4) {
      buyShopItem(player, "Cajita Musical Navideña", SHOP_PRICE_TOY_MUSIC_BOX, () => giveItemSafe(player, ITEM_MUSIC_BOX, 1), 1);
    } else {
      openCandyShop(player);
    }
  }, () => openCandyShop(player));
}

function openPosadaShop(player) {
  if (!isValidPlayer(player)) return;
  const balance = getCandyCanes(player);

  const form = new ActionFormData()
    .title("§d§lPosada Mexicana y Piñata")
    .body(
      `§7Tu saldo actual: §c§l${balance} Bastones\n` +
      `§7Celebra posadas con piñata interactiva y comidas con buffs:`
    )
    .button(`§e§l1x Piñata de Posada (7 Picos)\n§7Costo: §e${SHOP_PRICE_POSADA_PINATA} Bastones §8(Rompible a 6 golpes)`)
    .button(`§c2x Ponche Navideño\n§7Costo: §e${SHOP_PRICE_POSADA_PONCHE} Bastones §8(Res. Fuego + Regen)`)
    .button(`§62x Chocolate Caliente\n§7Costo: §e${SHOP_PRICE_POSADA_CHOCO} Bastones §8(Velocidad + Regen)`)
    .button(`§e3x Buñuelo con Miel\n§7Costo: §e${SHOP_PRICE_POSADA_BUNUELO} Bastones §8(Velocidad + Salto)`)
    .button(`§a2x Tamal Navideño\n§7Costo: §e${SHOP_PRICE_POSADA_TAMAL} Bastones §8(Fuerza + Saturación)`)
    .button(`§61x Pavo Horneado\n§7Costo: §e${SHOP_PRICE_POSADA_PAVO} Bastones §8(Absorción + Regen)`)
    .button(`§d2x Rosca de Reyes\n§7Costo: §e${SHOP_PRICE_POSADA_ROSCA} Bastones §8(25% Muñequito + Premio)`)
    .button("§7Volver a Tienda de Bastones");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx === 0) {
      buyShopItem(player, "Piñata de Posada (7 Picos)", SHOP_PRICE_POSADA_PINATA, () => giveItemSafe(player, ITEM_PINATA, 1), 1);
    } else if (idx === 1) {
      buyShopItem(player, "2x Ponche Navideño", SHOP_PRICE_POSADA_PONCHE, () => giveItemSafe(player, ITEM_PONCHE, 2), 1);
    } else if (idx === 2) {
      buyShopItem(player, "2x Chocolate Caliente", SHOP_PRICE_POSADA_CHOCO, () => giveItemSafe(player, ITEM_CHOCOLATE, 2), 1);
    } else if (idx === 3) {
      buyShopItem(player, "3x Buñuelo con Miel", SHOP_PRICE_POSADA_BUNUELO, () => giveItemSafe(player, ITEM_BUNUELO, 3), 1);
    } else if (idx === 4) {
      buyShopItem(player, "2x Tamal Navideño", SHOP_PRICE_POSADA_TAMAL, () => giveItemSafe(player, ITEM_TAMAL, 2), 1);
    } else if (idx === 5) {
      buyShopItem(player, "1x Pavo Horneado", SHOP_PRICE_POSADA_PAVO, () => giveItemSafe(player, ITEM_PAVO, 1), 1);
    } else if (idx === 6) {
      buyShopItem(player, "2x Rosca de Reyes", SHOP_PRICE_POSADA_ROSCA, () => giveItemSafe(player, ITEM_ROSCA, 2), 1);
    } else {
      openCandyShop(player);
    }
  }, () => openCandyShop(player));
}

function openFireworksShop(player) {
  if (!isValidPlayer(player)) return;
  const balance = getCandyCanes(player);

  const form = new ActionFormData()
    .title("§6§lGran Feria Pirotécnica")
    .body(
      `§7Tu saldo actual: §c§l${balance} Bastones\n` +
      `§7Elige una categoría de pirotecnia mexicana 100% no destructiva:`
    )
    .button("§c§lArrojadizos y Chispas\n§7Brujitas, Huevo, Humo, Buscapiés, R-15, Abejita...")
    .button("§e§lDe Mano y Apuntados\n§7Bengala, Chiflador, Vela Romana, Mortero de Mano")
    .button("§6§lDe Piso, Baterías, Castillos y Torito\n§7Volcán, Rehilete, Metralleta, Mortero, Torito, Baterías")
    .button("§7Volver a Tienda de Bastones");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx === 0) openFireworksThrowablesShop(player);
    else if (idx === 1) openFireworksHandheldShop(player);
    else if (idx === 2) openFireworksGroundShop(player);
    else openCandyShop(player);
  }, () => openCandyShop(player));
}

function openFireworksThrowablesShop(player) {
  if (!isValidPlayer(player)) return;
  const balance = getCandyCanes(player);
  const form = new ActionFormData()
    .title("§c§lPirotecnia: Arrojadizos")
    .body(`§7Tu saldo actual: §c§l${balance} Bastones\n§7Arrojadizos con física real y 0 daño a bloques:`)
    .button(`§c4x Cebollita Pirotécnica\n§7Costo: §e${SHOP_PRICE_FW_CEBOLLITA} Bastones §8(Gira 4.2s en suelo)`)
    .button(`§62x Paloma / Cohetón\n§7Costo: §e${SHOP_PRICE_FW_COHETON} Bastones §8(Arrojadiza, gran estallido)`)
    .button(`§f8x Brujitas / Tronadores\n§7Costo: §e${SHOP_PRICE_9B_BRUJITA} Bastones §8(Impacto instantáneo)`)
    .button(`§e4x Huevo de Codorniz\n§7Costo: §e${SHOP_PRICE_9B_HUEVO} Bastones §8(Rebota + lluvia crepitante)`)
    .button(`§b4x Bomba de Humo Colores\n§7Costo: §e${SHOP_PRICE_9B_HUMO} Bastones §8(5s de nube RGB densa)`)
    .button(`§c4x Buscapiés / Ratón Loco\n§7Costo: §e${SHOP_PRICE_9B_BUSCAPIES} Bastones §8(Zigzaguea 3.5s a ras de suelo)`)
    .button(`§4§l2x R-15 Cañón Trueno\n§7Costo: §e${SHOP_PRICE_9B_R15} Bastones §8(Detonación masiva + onda)`)
    .button(`§a4x Abejita Giratoria\n§7Costo: §e${SHOP_PRICE_9B_ABEJITA} Bastones §8(Gira y despega en espiral)`)
    .button(`§b3x Bomba Estroboscópica\n§7Costo: §e${SHOP_PRICE_9B_STROBE} Bastones §8(12 flashes acelerados)`)
    .button("§7Volver a Gran Feria Pirotécnica");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx === 0) buyShopItem(player, "4x Cebollita Pirotécnica", SHOP_PRICE_FW_CEBOLLITA, () => giveItemSafe(player, ITEM_CEBOLLITA, 4), 1);
    else if (idx === 1) buyShopItem(player, "2x Paloma / Cohetón", SHOP_PRICE_FW_COHETON, () => giveItemSafe(player, ITEM_COHETON, 2), 1);
    else if (idx === 2) buyShopItem(player, "8x Brujitas / Tronadores", SHOP_PRICE_9B_BRUJITA, () => giveItemSafe(player, ITEM_BRUJITA, 8), 1);
    else if (idx === 3) buyShopItem(player, "4x Huevo de Codorniz", SHOP_PRICE_9B_HUEVO, () => giveItemSafe(player, ITEM_HUEVO_CODORNIZ, 4), 1);
    else if (idx === 4) buyShopItem(player, "4x Bomba de Humo Colores", SHOP_PRICE_9B_HUMO, () => giveItemSafe(player, ITEM_BOMBA_HUMO, 4), 1);
    else if (idx === 5) buyShopItem(player, "4x Buscapiés / Ratón Loco", SHOP_PRICE_9B_BUSCAPIES, () => giveItemSafe(player, ITEM_BUSCAPIES, 4), 1);
    else if (idx === 6) buyShopItem(player, "2x R-15 Cañón Trueno", SHOP_PRICE_9B_R15, () => giveItemSafe(player, ITEM_PALOMA_R15, 2), 1);
    else if (idx === 7) buyShopItem(player, "4x Abejita Giratoria", SHOP_PRICE_9B_ABEJITA, () => giveItemSafe(player, ITEM_ABEJITA, 4), 1);
    else if (idx === 8) buyShopItem(player, "3x Bomba Estroboscópica", SHOP_PRICE_9B_STROBE, () => giveItemSafe(player, ITEM_FLASH_STROBE, 3), 1);
    else openFireworksShop(player);
  }, () => openFireworksShop(player));
}

function openFireworksHandheldShop(player) {
  if (!isValidPlayer(player)) return;
  const balance = getCandyCanes(player);
  const form = new ActionFormData()
    .title("§e§lPirotecnia: De Mano")
    .body(`§7Tu saldo actual: §c§l${balance} Bastones\n§7Se activan directo desde tu mano hacia donde apuntas:`)
    .button(`§a3x Cohete Navideño\n§7Costo: §e${SHOP_PRICE_FW_ROCKET} Bastones §8(Doble corona en cielo)`)
    .button(`§e4x Luz de Bengala\n§7Costo: §e${SHOP_PRICE_FW_BENGALA} Bastones §8(10s en mano · agacha=arcoíris)`)
    .button(`§b4x Chiflador de Varita\n§7Costo: §e${SHOP_PRICE_9B_CHIFLADOR} Bastones §8(Silbido agudo dirigido)`)
    .button(`§d2x Vela Romana (8 Tiros)\n§7Costo: §e${SHOP_PRICE_9B_VELA} Bastones §8(8 bolas luminosas en ráfaga)`)
    .button(`§6§l1x Mortero de Mano Festivo\n§7Costo: §e${SHOP_PRICE_9B_MORTERO_MANO} Bastones §8(Reutilizable · 6 diseños)`)
    .button("§7Volver a Gran Feria Pirotécnica");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx === 0) buyShopItem(player, "3x Cohete Navideño", SHOP_PRICE_FW_ROCKET, () => giveItemSafe(player, ITEM_XMAS_FIREWORK, 3), 1);
    else if (idx === 1) buyShopItem(player, "4x Luz de Bengala", SHOP_PRICE_FW_BENGALA, () => giveItemSafe(player, ITEM_LUZ_BENGALA, 4), 1);
    else if (idx === 2) buyShopItem(player, "4x Chiflador de Varita", SHOP_PRICE_9B_CHIFLADOR, () => giveItemSafe(player, ITEM_CHIFLADOR, 4), 1);
    else if (idx === 3) buyShopItem(player, "2x Vela Romana (8 Tiros)", SHOP_PRICE_9B_VELA, () => giveItemSafe(player, ITEM_VELA_ROMANA, 2), 1);
    else if (idx === 4) buyShopItem(player, "1x Mortero de Mano Festivo", SHOP_PRICE_9B_MORTERO_MANO, () => giveItemSafe(player, ITEM_MORTERO_MANO, 1), 1);
    else openFireworksShop(player);
  }, () => openFireworksShop(player));
}

function openFireworksGroundShop(player) {
  if (!isValidPlayer(player)) return;
  const balance = getCandyCanes(player);
  const form = new ActionFormData()
    .title("§6§lPiso, Baterías y Torito")
    .body(`§7Tu saldo actual: §c§l${balance} Bastones\n§7Espectáculos 3D colocables, Baterías, Castillos y Torito de Feria:`)
    .button(`§62x Volcán Pirotécnico 3D\n§7Costo: §e${SHOP_PRICE_9B_VOLCAN} Bastones §8(Erupción 8s hasta 7b)`)
    .button(`§a2x Rehilete 3D\n§7Costo: §e${SHOP_PRICE_9B_REHILETE} Bastones §8(Rueda giratoria multicolor 7s)`)
    .button(`§c2x Metralleta 24 Tiros 3D\n§7Costo: §e${SHOP_PRICE_9B_METRALLETA} Bastones §8(Ristra rápida + remate)`)
    .button(`§41x Mortero Calibre Grueso 3D\n§7Costo: §e${SHOP_PRICE_9B_TUBO_MORTERO} Bastones §8(Mega-bomba a 24b)`)
    .button(`§c§l1x Torito de Feria 3D\n§7Costo: §e${SHOP_PRICE_9B_TORITO} Bastones §8(Show 16s + final tricolor)`)
    .button(`§c1x Batería Chica (100 Tiros)\n§7Costo: §e${SHOP_PRICE_CAKE_CHICA} Bastones §8(~32s · 10+ Diseños)`)
    .button(`§a1x Batería Mediana (200 Tiros)\n§7Costo: §e${SHOP_PRICE_CAKE_MEDIANA} Bastones §8(~48s · Camaleón)`)
    .button(`§b1x Batería Grande (300 Tiros)\n§7Costo: §e${SHOP_PRICE_CAKE_GRANDE} Bastones §8(~65s · 6 Actos)`)
    .button(`§6§l1x Batería Suprema (500 Tiros)\n§7Costo: §e${SHOP_PRICE_CAKE_SUPREMA} Bastones §8(22 Diseños · ~90s)`)
    .button(`§4§l★ 1x Batería Imperial (1,000 Tiros) ★\n§7Costo: §e${SHOP_PRICE_CAKE_IMPERIAL} Bastones §8(EXCLUSIVA · 8 Actos · 2m15s)`)
    .button(`§d1x Castillo Chico\n§7Costo: §e${SHOP_PRICE_FW_CASTILLO} Bastones §8(12s)`)
    .button(`§b1x Castillo Mediano\n§7Costo: §e${SHOP_PRICE_FW_CASTILLO_MED} Bastones §8(20s)`)
    .button(`§61x Castillo Grande\n§7Costo: §e${SHOP_PRICE_FW_CASTILLO_GDE} Bastones §8(30s)`)
    .button("§7Volver a Gran Feria Pirotécnica");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx === 0) buyShopItem(player, "2x Volcán Pirotécnico 3D", SHOP_PRICE_9B_VOLCAN, () => giveItemSafe(player, ITEM_VOLCAN_DORADO, 2), 1);
    else if (idx === 1) buyShopItem(player, "2x Rehilete 3D", SHOP_PRICE_9B_REHILETE, () => giveItemSafe(player, ITEM_REHILETE, 2), 1);
    else if (idx === 2) buyShopItem(player, "2x Metralleta 24 Tiros 3D", SHOP_PRICE_9B_METRALLETA, () => giveItemSafe(player, ITEM_METRALLETA, 2), 1);
    else if (idx === 3) buyShopItem(player, "1x Mortero Calibre Grueso 3D", SHOP_PRICE_9B_TUBO_MORTERO, () => giveItemSafe(player, ITEM_TUBO_MORTERO, 1), 1);
    else if (idx === 4) buyShopItem(player, "1x Torito de Feria 3D", SHOP_PRICE_9B_TORITO, () => giveItemSafe(player, ITEM_TORITO_FERIA, 1), 1);
    else if (idx === 5) buyShopItem(player, "1x Batería Pirotécnica Chica (100 Tiros)", SHOP_PRICE_CAKE_CHICA, () => giveItemSafe(player, ITEM_BATERIA_CHICA, 1), 1);
    else if (idx === 6) buyShopItem(player, "1x Batería Pirotécnica Mediana (200 Tiros)", SHOP_PRICE_CAKE_MEDIANA, () => giveItemSafe(player, ITEM_BATERIA_MEDIANA, 1), 1);
    else if (idx === 7) buyShopItem(player, "1x Batería Pirotécnica Grande (300 Tiros)", SHOP_PRICE_CAKE_GRANDE, () => giveItemSafe(player, ITEM_BATERIA_GRANDE, 1), 1);
    else if (idx === 8) buyShopItem(player, "1x Batería Pirotécnica Suprema (500 Tiros)", SHOP_PRICE_CAKE_SUPREMA, () => giveItemSafe(player, ITEM_BATERIA_SUPREMA, 1), 1);
    else if (idx === 9) buyShopItem(player, "1x Batería Imperial (1,000 Tiros)", SHOP_PRICE_CAKE_IMPERIAL, () => giveItemSafe(player, ITEM_BATERIA_IMPERIAL, 1), 1);
    else if (idx === 10) buyShopItem(player, "1x Castillo Pirotécnico Chico", SHOP_PRICE_FW_CASTILLO, () => giveItemSafe(player, ITEM_CASTILLO, 1), 1);
    else if (idx === 11) buyShopItem(player, "1x Castillo Pirotécnico Mediano", SHOP_PRICE_FW_CASTILLO_MED, () => giveItemSafe(player, ITEM_CASTILLO_MEDIANO, 1), 1);
    else if (idx === 12) buyShopItem(player, "1x Castillo Pirotécnico Grande", SHOP_PRICE_FW_CASTILLO_GDE, () => giveItemSafe(player, ITEM_CASTILLO_GRANDE, 1), 1);
    else openFireworksShop(player);
  }, () => openFireworksShop(player));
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
    .button(`§cCascanueces 3D\n§7Costo: §e${SHOP_PRICE_DECOR_NUTCRACKER} Bastones §8(Soldadito 3D)`)
    .button(`§fMuñeco de Nieve Mini 3D\n§7Costo: §e${SHOP_PRICE_DECOR_SNOWMAN} Bastones §8(Luz 2)`)
    .button(`§ePoste de Bastón Luminoso\n§7Costo: §e${SHOP_PRICE_DECOR_LAMP} Bastones §8(Luz 14)`)
    .button(`§6Centro de Mesa con Velas\n§7Costo: §e${SHOP_PRICE_DECOR_CANDLES} Bastones §8(Luz 10)`)
    .button(`§cChimenea Navideña 3D\n§7Costo: §e${SHOP_PRICE_DECOR_FIREPLACE} Bastones §8(Luz 14)`)
    .button(`§4Trineo de Santa 3D\n§7Costo: §e${SHOP_PRICE_DECOR_SLEIGH} Bastones §8(Con saco y regalo)`)
    .button(`§dBuzón de Santa 3D\n§7Costo: §e${SHOP_PRICE_DECOR_MAILBOX} Bastones §8(Interactivo: Amigo Secreto)`)
    .button(`§6Mesa de Posada 3D\n§7Costo: §e${SHOP_PRICE_DECOR_POSADA_TABLE} Bastones §8(Buñuelos, tamales y ponche)`)
    .button(`§bEsfera de Nieve 3D\n§7Costo: §e${SHOP_PRICE_DECOR_SNOW_GLOBE} Bastones §8(Luz 8)`)
    .button(`§eEstrella de Belén 3D\n§7Costo: §e${SHOP_PRICE_DECOR_STAR} Bastones §8(Luz 15)`)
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
    } else if (idx === 5) {
      buyShopItem(player, "Cascanueces 3D", SHOP_PRICE_DECOR_NUTCRACKER, () => giveItemSafe(player, BLOCK_NUTCRACKER, 1), 1);
    } else if (idx === 6) {
      buyShopItem(player, "Muñeco de Nieve Mini 3D", SHOP_PRICE_DECOR_SNOWMAN, () => giveItemSafe(player, BLOCK_SNOWMAN_DECOR, 1), 1);
    } else if (idx === 7) {
      buyShopItem(player, "Poste de Bastón Luminoso", SHOP_PRICE_DECOR_LAMP, () => giveItemSafe(player, BLOCK_CANDY_CANE_LAMP, 1), 1);
    } else if (idx === 8) {
      buyShopItem(player, "Centro de Mesa con Velas", SHOP_PRICE_DECOR_CANDLES, () => giveItemSafe(player, BLOCK_CANDLE_CENTER, 1), 1);
    } else if (idx === 9) {
      buyShopItem(player, "Chimenea Navideña 3D", SHOP_PRICE_DECOR_FIREPLACE, () => giveItemSafe(player, BLOCK_FIREPLACE, 1), 1);
    } else if (idx === 10) {
      buyShopItem(player, "Trineo de Santa 3D", SHOP_PRICE_DECOR_SLEIGH, () => giveItemSafe(player, BLOCK_SLEIGH, 1), 1);
    } else if (idx === 11) {
      buyShopItem(player, "Buzón de Santa 3D", SHOP_PRICE_DECOR_MAILBOX, () => giveItemSafe(player, BLOCK_MAILBOX, 1), 1);
    } else if (idx === 12) {
      buyShopItem(player, "Mesa de Posada 3D", SHOP_PRICE_DECOR_POSADA_TABLE, () => giveItemSafe(player, BLOCK_POSADA_TABLE, 1), 1);
    } else if (idx === 13) {
      buyShopItem(player, "Esfera de Nieve 3D", SHOP_PRICE_DECOR_SNOW_GLOBE, () => giveItemSafe(player, BLOCK_SNOW_GLOBE, 1), 1);
    } else if (idx === 14) {
      buyShopItem(player, "Estrella de Belén 3D", SHOP_PRICE_DECOR_STAR, () => giveItemSafe(player, BLOCK_STAR_BETHLEHEM, 1), 1);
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
    addCandyCanes(player, cost, false); // rollback seguro (no cuenta como ganado)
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
      return;
    }

    if (item.typeId === ITEM_PONCHE) {
      player.addEffect("fire_resistance", 600, { amplifier: 0, showParticles: true });
      player.addEffect("regeneration", 160, { amplifier: 0, showParticles: true });
      playSoundSafe(player, "random.drink", { volume: 0.75, pitch: 1.15 });
      const loc = player.location;
      for (let i = 0; i < 5; i++) {
        spawnParticleSafe(player.dimension, "minecraft:lava_particle", {
          x: loc.x + (Math.random() - 0.5) * 0.9,
          y: loc.y + 1.3 + Math.random() * 0.5,
          z: loc.z + (Math.random() - 0.5) * 0.9,
        });
      }
      return;
    }

    if (item.typeId === ITEM_CHOCOLATE) {
      player.addEffect("speed", 400, { amplifier: 0, showParticles: true });
      player.addEffect("regeneration", 160, { amplifier: 0, showParticles: true });
      playSoundSafe(player, "random.orb", { volume: 0.7, pitch: 1.3 });
      return;
    }

    if (item.typeId === ITEM_BUNUELO) {
      player.addEffect("speed", 300, { amplifier: 0, showParticles: true });
      player.addEffect("jump_boost", 300, { amplifier: 0, showParticles: true });
      playSoundSafe(player, "random.orb", { volume: 0.75, pitch: 1.4 });
      return;
    }

    if (item.typeId === ITEM_TAMAL) {
      player.addEffect("strength", 300, { amplifier: 0, showParticles: true });
      player.addEffect("saturation", 40, { amplifier: 0, showParticles: false });
      playSoundSafe(player, "random.burp", { volume: 0.65, pitch: 0.95 });
      return;
    }

    if (item.typeId === ITEM_PAVO) {
      player.addEffect("absorption", 600, { amplifier: 0, showParticles: true });
      player.addEffect("regeneration", 200, { amplifier: 0, showParticles: true });
      playSoundSafe(player, "random.levelup", { volume: 0.6, pitch: 1.25 });
      return;
    }

    if (item.typeId === ITEM_ROSCA) {
      player.addEffect("regeneration", 160, { amplifier: 0, showParticles: true });
      playSoundSafe(player, "random.burp", { volume: 0.6, pitch: 1.15 });
      const pKey = String(player.id || player.name).toLowerCase();
      const now = Date.now();
      const lastRosca = roscaCooldowns.get(pKey) || 0;
      if (Math.random() < 0.25 && (now - lastRosca >= ROSCA_COOLDOWN_MS)) {
        roscaCooldowns.set(pKey, now);
        addCandyCanes(player, 10);
        if (getEmptyInventorySlots(player) >= 1) {
          giveItemSafe(player, ITEM_TAMAL, 1);
        }
        try {
          world.sendMessage(`§e§l[Rosca de Reyes] §f¡A §b${player.name} §fle salió el muñequito! §6¡Le tocan los tamales!`);
        } catch (e) {}
        playJingle(player, "gift");
        player.sendMessage(`${PREFIX} §e¡Te salió el muñequito! Recibiste §c+10 Bastones §ey §a1x Tamal Navideño§e.`);
      }
      return;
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

// =========================================================================
// 5B. PIROTECNIA MEXICANA 2.0: ARROJADIZOS + CASTILLOS 3D POR NIVELES
// =========================================================================

const activeFireworks = new Map(); // fwId -> { entityId, startedAt, ttlMs }
const activeCastles = new Map();   // castleId -> { entityId, startedAt, ttlMs }
const activeCakes = new Map();     // cakeId -> { entityId, startedAt, ttlMs }
const activeThrowables9B = new Map(); // id -> { entityId, startedAt, ttlMs }
const activeGroundFx9B = new Map();   // id -> { entityId, startedAt, ttlMs }
const activeToritos9B = new Map();    // id -> { entityId, startedAt, ttlMs }
const activeHandheldFx9B = new Map(); // id -> { startedAt, ttlMs }
const feriaCooldowns9B = new Map();   // playerKey:itemId -> timestampMs
const handMortarModeByPlayer = new Map(); // playerKey -> modeIdx (0..5)
const fireworkCooldowns = new Map(); // playerKey -> { normal, bengala, castilloChico, castilloMed, castilloGde, cakeChica, cakeMed, cakeGde, cakeSup }
const activeBengalas = new Set(); // playerKey
let nextFireworkSeq = 1;

function fwPitch(base = 1.0) {
  return Number((base * (0.88 + Math.random() * 0.26)).toFixed(3));
}

function playSoundAtLocation(dimension, soundId, location, opts = {}) {
  try {
    if (!dimension || !location) return;
    if (typeof dimension.playSound === "function") {
      const soundOpts = {};
      if (opts.volume !== undefined) soundOpts.volume = opts.volume;
      if (opts.pitch !== undefined) soundOpts.pitch = opts.pitch;
      dimension.playSound(soundId, location, soundOpts);
      return;
    }
    const nearby = dimension.getPlayers({ location, maxDistance: opts.maxDistance || 24 });
    for (const p of nearby) {
      if (isValidPlayer(p)) playSoundSafe(p, soundId, { volume: opts.volume ?? 0.85, pitch: opts.pitch ?? 1.0 });
    }
  } catch (e) {}
}

function getFireworkGroundLocation(player) {
  try {
    const hit = player.getBlockFromViewDirection({ maxDistance: 5 });
    if (hit && hit.block) {
      const b = hit.block.location;
      return { x: b.x + 0.5, y: b.y + 1.02, z: b.z + 0.5 };
    }
  } catch (e) {}
  const loc = player.location;
  const view = player.getViewDirection();
  const horizLen = Math.max(0.001, Math.hypot(view.x, view.z));
  return {
    x: loc.x + (view.x / horizLen) * 1.8,
    y: loc.y + 0.05,
    z: loc.z + (view.z / horizLen) * 1.8,
  };
}

function getThrowOriginAndDir(player) {
  let head = null;
  try {
    if (typeof player.getHeadLocation === "function") head = player.getHeadLocation();
  } catch (e) {}
  if (!head) {
    const loc = player.location;
    head = { x: loc.x, y: loc.y + 1.55, z: loc.z };
  }
  const view = player.getViewDirection();
  return {
    origin: {
      x: head.x + view.x * 0.85,
      y: head.y + view.y * 0.85,
      z: head.z + view.z * 0.85,
    },
    view,
  };
}

function cleanupStaleFireworks() {
  const now = Date.now();
  for (const [fwId, entry] of activeFireworks.entries()) {
    if (now - entry.startedAt > (entry.ttlMs || 20000)) {
      try {
        const ent = entry.entityId ? world.getEntity(entry.entityId) : null;
        if (ent && Boolean(ent.isValid)) ent.remove();
      } catch (e) {}
      activeFireworks.delete(fwId);
    }
  }
  for (const [cId, entry] of activeCastles.entries()) {
    if (now - entry.startedAt > (entry.ttlMs || 45000)) {
      try {
        const ent = entry.entityId ? world.getEntity(entry.entityId) : null;
        if (ent && Boolean(ent.isValid)) ent.remove();
      } catch (e) {}
      activeCastles.delete(cId);
    }
  }
  for (const [kId, entry] of activeCakes.entries()) {
    if (now - entry.startedAt > (entry.ttlMs || 65000)) {
      try {
        const ent = entry.entityId ? world.getEntity(entry.entityId) : null;
        if (ent && Boolean(ent.isValid)) ent.remove();
      } catch (e) {}
      activeCakes.delete(kId);
    }
  }
  for (const map of [activeThrowables9B, activeGroundFx9B, activeToritos9B]) {
    for (const [id, entry] of map.entries()) {
      if (now - entry.startedAt > (entry.ttlMs || 25000)) {
        try {
          const ent = entry.entityId ? world.getEntity(entry.entityId) : null;
          if (ent && Boolean(ent.isValid)) ent.remove();
        } catch (e) {}
        map.delete(id);
      }
    }
  }
  for (const [id, entry] of activeHandheldFx9B.entries()) {
    if (now - entry.startedAt > (entry.ttlMs || 15000)) {
      activeHandheldFx9B.delete(id);
    }
  }
}

function releaseFireworkSlot(fwId, ent, isCastle = false) {
  try {
    if (ent && Boolean(ent.isValid)) ent.remove();
  } catch (e) {}
  if (isCastle) activeCastles.delete(fwId);
  else activeFireworks.delete(fwId);
}

function spawnFireworkProp(dimension, loc, variantEvent, extraEvent = null) {
  const ent = dimension.spawnEntity(ENTITY_FIREWORK_PROP, loc);
  if (ent && Boolean(ent.isValid)) {
    if (variantEvent) {
      try { ent.triggerEvent(variantEvent); } catch (e) {}
    }
    if (extraEvent) {
      try { ent.triggerEvent(extraEvent); } catch (e) {}
    }
  }
  return ent;
}

function launchRocketBurstSequence(dimension, startLoc, isMiniFromCastillo = false, opts = {}) {
  const fwId = isMiniFromCastillo ? null : `fw_${nextFireworkSeq++}`;
  let ent = null;
  try {
    ent = spawnFireworkProp(dimension, startLoc, "fcx:set_rocket");
  } catch (e) {
    return false;
  }
  if (!ent || !Boolean(ent.isValid)) return false;
  if (fwId) activeFireworks.set(fwId, { entityId: ent.id, startedAt: Date.now(), ttlMs: 12000 });

  const totalSteps = opts.heightSteps || 14; // cada step = 2 ticks (~1 bloque/step)
  const useMega = Boolean(opts.megaBurst);
  playSoundAtLocation(dimension, "fcx.fw.mortar_thump", startLoc, { volume: 0.95, pitch: fwPitch(1.02), maxDistance: 32 });
  if (useMega || totalSteps >= 16) {
    playSoundAtLocation(dimension, "fcx.fw.whistle_rise", startLoc, { volume: 0.85, pitch: fwPitch(1.0), maxDistance: 52 });
  }
  let step = 0;
  const driftX = opts.driftX ?? ((Math.random() - 0.5) * 0.12);
  const driftZ = opts.driftZ ?? ((Math.random() - 0.5) * 0.12);
  let curLoc = { x: startLoc.x, y: startLoc.y, z: startLoc.z };

  const intervalId = system.runInterval(() => {
    step++;
    if (!ent || !Boolean(ent.isValid)) {
      system.clearRun(intervalId);
      if (fwId) activeFireworks.delete(fwId);
      return;
    }
    curLoc = { x: curLoc.x + driftX, y: curLoc.y + 1.0, z: curLoc.z + driftZ };
    try { ent.teleport(curLoc); } catch (e) {}
    spawnParticleSafe(dimension, "fcx:christmas_rocket_trail", curLoc);

    if (step >= totalSteps) {
      system.clearRun(intervalId);
      if (useMega) {
        spawnParticleSafe(dimension, "fcx:firework_mega_burst", curLoc);
        spawnParticleSafe(dimension, "fcx:castle_crown_star", { x: curLoc.x, y: curLoc.y + 0.8, z: curLoc.z });
      } else {
        spawnParticleSafe(dimension, "fcx:christmas_rocket_burst", curLoc);
        spawnParticleSafe(dimension, "fcx:christmas_rocket_burst", { x: curLoc.x, y: curLoc.y + 0.6, z: curLoc.z });
      }
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI * 2 * i) / 6;
        spawnParticleSafe(dimension, "minecraft:snowflake_particle", {
          x: curLoc.x + Math.cos(ang) * 1.4,
          y: curLoc.y + (Math.random() - 0.5) * 1.0,
          z: curLoc.z + Math.sin(ang) * 1.4,
        });
      }
      playSoundAtLocation(dimension, useMega ? "fcx.fw.boom_deep" : "fcx.fw.burst_crisp", curLoc, { volume: useMega ? 1.4 : 1.2, pitch: fwPitch(1.0), maxDistance: 64 });
      system.runTimeout(() => {
        playSoundAtLocation(dimension, useMega ? "fcx.fw.crackle_rain" : "fcx.fw.willow_shimmer", curLoc, { volume: 0.85, pitch: fwPitch(1.02), maxDistance: 56 });
      }, 4);
      if (fwId) releaseFireworkSlot(fwId, ent, false);
      else { try { if (Boolean(ent.isValid)) ent.remove(); } catch (e) {} }
    }
  }, 2);
  return true;
}

// --- Cebollita Arrojadiza: vuelo parabólico -> 4.2s girando con pequeños brincos y chispas ---
function runThrownCebollitaSequence(player) {
  const dimension = player.dimension;
  const { origin, view } = getThrowOriginAndDir(player);
  const fwId = `fw_${nextFireworkSeq++}`;
  let ent = null;
  try {
    ent = spawnFireworkProp(dimension, origin, "fcx:set_cebollita", "fcx:set_thrown");
  } catch (e) {
    return false;
  }
  if (!ent || !Boolean(ent.isValid)) return false;
  activeFireworks.set(fwId, { entityId: ent.id, startedAt: Date.now(), ttlMs: 15000 });

  try {
    ent.applyImpulse({
      x: view.x * 0.85,
      y: Math.max(-0.2, view.y * 0.75 + 0.28),
      z: view.z * 0.85,
    });
  } catch (e) {}
  playSoundAtLocation(dimension, "random.bow", origin, { volume: 0.8, pitch: 1.35, maxDistance: 20 });
  playSoundAtLocation(dimension, "fire.ignite", origin, { volume: 0.85, pitch: 1.25, maxDistance: 20 });

  let flightTicks = 0;
  let landed = false;
  let spinStep = 0; // pasos de 4 ticks (21 pasos = 84 ticks = 4.2s)

  const flightInterval = system.runInterval(() => {
    flightTicks += 2;
    if (!ent || !Boolean(ent.isValid)) {
      system.clearRun(flightInterval);
      activeFireworks.delete(fwId);
      return;
    }
    const pos = ent.location;
    spawnParticleSafe(dimension, "fcx:bengala_spark", { x: pos.x, y: pos.y + 0.25, z: pos.z });

    const onGround = Boolean(ent.isOnGround);
    if ((flightTicks >= 6 && onGround) || flightTicks >= 35) {
      landed = true;
      system.clearRun(flightInterval);
      playSoundAtLocation(dimension, "random.fuse", pos, { volume: 0.75, pitch: 1.35, maxDistance: 24 });

      const spinInterval = system.runInterval(() => {
        spinStep++;
        if (!ent || !Boolean(ent.isValid)) {
          system.clearRun(spinInterval);
          activeFireworks.delete(fwId);
          return;
        }
        const base = ent.location;
        spawnParticleSafe(dimension, "fcx:cebollita_spark", { x: base.x, y: base.y + 0.30, z: base.z });
        // Pequeños brincos / deslizamientos aleatorios cada ~12 ticks (3 pasos de 4t)
        if (spinStep % 3 === 0 && spinStep < 20) {
          try {
            const ang = Math.random() * Math.PI * 2;
            ent.applyImpulse({
              x: Math.cos(ang) * 0.08,
              y: 0.04,
              z: Math.sin(ang) * 0.08,
            });
          } catch (e) {}
        }
        if (spinStep % 4 === 0) {
          playSoundAtLocation(dimension, "fire.ignite", base, { volume: 0.55, pitch: 1.3 + (spinStep % 3) * 0.1, maxDistance: 24 });
        }
        if (spinStep >= 21) {
          system.clearRun(spinInterval);
          spawnParticleSafe(dimension, "fcx:cebollita_spark", { x: base.x, y: base.y + 0.42, z: base.z });
          playSoundAtLocation(dimension, "firework.twinkle", base, { volume: 0.95, pitch: 1.32, maxDistance: 28 });
          releaseFireworkSlot(fwId, ent, false);
        }
      }, 4);
    }
  }, 2);
  return true;
}

// --- Paloma / Cohetón Arrojadizo: vuelo parabólico -> 1.4s mecha humeante -> estallido doble ---
function runThrownCohetonSequence(player) {
  const dimension = player.dimension;
  const { origin, view } = getThrowOriginAndDir(player);
  const fwId = `fw_${nextFireworkSeq++}`;
  let ent = null;
  try {
    ent = spawnFireworkProp(dimension, origin, "fcx:set_coheton", "fcx:set_thrown");
  } catch (e) {
    return false;
  }
  if (!ent || !Boolean(ent.isValid)) return false;
  activeFireworks.set(fwId, { entityId: ent.id, startedAt: Date.now(), ttlMs: 14000 });

  try {
    ent.applyImpulse({
      x: view.x * 0.85,
      y: Math.max(-0.2, view.y * 0.75 + 0.28),
      z: view.z * 0.85,
    });
  } catch (e) {}
  playSoundAtLocation(dimension, "random.bow", origin, { volume: 0.85, pitch: 1.15, maxDistance: 22 });
  playSoundAtLocation(dimension, "fire.ignite", origin, { volume: 0.85, pitch: 1.1, maxDistance: 22 });

  let flightTicks = 0;
  let fuseStep = 0; // 7 pasos de 4 ticks = 28 ticks = 1.4s

  const flightInterval = system.runInterval(() => {
    flightTicks += 2;
    if (!ent || !Boolean(ent.isValid)) {
      system.clearRun(flightInterval);
      activeFireworks.delete(fwId);
      return;
    }
    const pos = ent.location;
    spawnParticleSafe(dimension, "fcx:bengala_spark", { x: pos.x, y: pos.y + 0.30, z: pos.z });

    const onGround = Boolean(ent.isOnGround);
    if ((flightTicks >= 6 && onGround) || flightTicks >= 35) {
      system.clearRun(flightInterval);
      playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", pos, { volume: 0.95, pitch: fwPitch(1.0), maxDistance: 24 });

      const fuseInterval = system.runInterval(() => {
        fuseStep++;
        if (!ent || !Boolean(ent.isValid)) {
          system.clearRun(fuseInterval);
          activeFireworks.delete(fwId);
          return;
        }
        const base = ent.location;
        spawnParticleSafe(dimension, "fcx:bengala_spark", { x: base.x, y: base.y + 0.52, z: base.z });
        spawnParticleSafe(dimension, "minecraft:basic_smoke_particle", { x: base.x, y: base.y + 0.62, z: base.z });
        if (fuseStep === 5) {
          playSoundAtLocation(dimension, "fcx.fw.whistle_rise", base, { volume: 0.75, pitch: fwPitch(1.12), maxDistance: 40 });
        }
        if (fuseStep >= 7) {
          system.clearRun(fuseInterval);
          // Estallido contundente 100% cosmético (doble anillo + humo + onda ligera radio 4)
          spawnParticleSafe(dimension, "fcx:coheton_blast", { x: base.x, y: base.y + 0.55, z: base.z });
          spawnParticleSafe(dimension, "fcx:cebollita_spark", { x: base.x, y: base.y + 0.75, z: base.z });
          spawnParticleSafe(dimension, "minecraft:large_explosion", { x: base.x, y: base.y + 0.65, z: base.z });
          playSoundAtLocation(dimension, "fcx.fw.boom_deep", base, { volume: 1.35, pitch: fwPitch(0.96), maxDistance: 64 });
          try {
            const closePlayers = dimension.getPlayers({ location: base, maxDistance: 4.0 });
            for (const p of closePlayers) {
              if (!isValidPlayer(p)) continue;
              const dx = p.location.x - base.x;
              const dz = p.location.z - base.z;
              const len = Math.max(0.25, Math.hypot(dx, dz));
              if (typeof p.applyKnockback === "function") {
                p.applyKnockback({ x: (dx / len) * 0.42, z: (dz / len) * 0.42 }, 0.28);
              }
            }
          } catch (e) {}
          releaseFireworkSlot(fwId, ent, false);
        }
      }, 4);
    }
  }, 2);
  return true;
}

// --- Castillo Pirotécnico Chico (12s = 48 pasos de 5 ticks, 1 rueda + 3 cohetes) ---
function runCastilloChicoSequence(dimension, loc) {
  const cId = `castle_${nextFireworkSeq++}`;
  let ent = null;
  try { ent = spawnFireworkProp(dimension, loc, "fcx:set_castillo"); } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;
  activeCastles.set(cId, { entityId: ent.id, startedAt: Date.now(), ttlMs: 22000 });

  playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", loc, { volume: 0.95, pitch: fwPitch(1.0), maxDistance: 24 });
  let step = 0; // 5 ticks/step -> 48 steps = 12s
  const intervalId = system.runInterval(() => {
    step++;
    if (!ent || !Boolean(ent.isValid)) {
      system.clearRun(intervalId);
      activeCastles.delete(cId);
      return;
    }
    const base = ent.location;

    if (step <= 16) {
      // 0 - 4s: Fuente dorada ascendente + chispas verdes/rojas en la base
      const h = 0.4 + (step % 8) * 0.22;
      spawnParticleSafe(dimension, "fcx:bengala_spark", { x: base.x, y: base.y + h, z: base.z });
      if (step % 2 === 0) {
        spawnParticleSafe(dimension, "fcx:cebollita_spark", { x: base.x, y: base.y + 0.35, z: base.z });
      }
      if (step % 4 === 1) {
        playSoundAtLocation(dimension, "random.fizz", base, { volume: 0.55, pitch: 1.45, maxDistance: 26 });
      }
    } else if (step <= 34) {
      // 4 - 8.5s: Rueda central girando en espiral tricolor + chisporroteo
      spawnParticleSafe(dimension, "fcx:castle_wheel_tricolor", { x: base.x, y: base.y + 1.05, z: base.z - 0.4 });
      if (step % 3 === 0) {
        spawnParticleSafe(dimension, "fcx:castillo_wheel", { x: base.x, y: base.y + 1.05, z: base.z + 0.3 });
      }
      if (step % 4 === 0) {
        playSoundAtLocation(dimension, "fire.ignite", base, { volume: 0.68, pitch: 1.25, maxDistance: 28 });
      }
    } else if (step <= 48) {
      // 8.5 - 12s: Lanzamiento de 3 Cohetes Navideños escalonados + jingle radio 28
      spawnParticleSafe(dimension, "fcx:cebollita_spark", { x: base.x, y: base.y + 2.25, z: base.z });
      if (step === 36) {
        launchRocketBurstSequence(dimension, { x: base.x - 0.25, y: base.y + 2.3, z: base.z }, true, { heightSteps: 13 });
      } else if (step === 40) {
        launchRocketBurstSequence(dimension, { x: base.x, y: base.y + 2.4, z: base.z }, true, { heightSteps: 15 });
      } else if (step === 44) {
        launchRocketBurstSequence(dimension, { x: base.x + 0.25, y: base.y + 2.3, z: base.z }, true, { heightSteps: 14 });
        try {
          const audience = dimension.getPlayers({ location: base, maxDistance: 28 });
          for (const p of audience) {
            if (isValidPlayer(p)) playChristmasJingle(p, "gift");
          }
        } catch (e) {}
      }
    }

    if (step >= 49) {
      system.clearRun(intervalId);
      releaseFireworkSlot(cId, ent, true);
    }
  }, 5);
  return true;
}

// --- Castillo Pirotécnico Mediano (20s = 80 pasos de 5 ticks, 2 ruedas + 6 cohetes) ---
function runCastilloMedianoSequence(dimension, loc, launcherName = "") {
  const cId = `castle_${nextFireworkSeq++}`;
  let ent = null;
  try { ent = spawnFireworkProp(dimension, loc, "fcx:set_castillo_mediano"); } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;
  activeCastles.set(cId, { entityId: ent.id, startedAt: Date.now(), ttlMs: 32000 });

  playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", loc, { volume: 1.0, pitch: fwPitch(0.98), maxDistance: 28 });
  playSoundAtLocation(dimension, "fcx.fw.mine_whoosh", loc, { volume: 0.85, pitch: fwPitch(1.0), maxDistance: 32 });
  try {
    const nearby = dimension.getPlayers({ location: loc, maxDistance: 32 });
    for (const p of nearby) {
      if (isValidPlayer(p)) {
        p.onScreenDisplay.setActionBar(`§6§l✨ Castillo Pirotécnico Mediano §fencendido${launcherName ? ` por §e${launcherName}` : ""}§f!`);
      }
    }
  } catch (e) {}

  let step = 0; // 5 ticks/step -> 80 steps = 20s
  const intervalId = system.runInterval(() => {
    step++;
    if (!ent || !Boolean(ent.isValid)) {
      system.clearRun(intervalId);
      activeCastles.delete(cId);
      return;
    }
    const base = ent.location;

    if (step <= 18) {
      // 0 - 4.5s: Doble fuente cruzada dorada/plateada desde la base
      const h = 0.5 + (step % 9) * 0.25;
      spawnParticleSafe(dimension, "fcx:bengala_spark", { x: base.x - 0.55, y: base.y + h, z: base.z });
      spawnParticleSafe(dimension, "fcx:christmas_rocket_trail", { x: base.x + 0.55, y: base.y + h, z: base.z });
      if (step % 4 === 1) {
        playSoundAtLocation(dimension, "random.fizz", base, { volume: 0.6, pitch: 1.35, maxDistance: 30 });
      }
    } else if (step <= 40) {
      // 4.5 - 10s: Rueda inferior tricolor + cascada dorada cayendo
      spawnParticleSafe(dimension, "fcx:castle_wheel_tricolor", { x: base.x, y: base.y + 1.15, z: base.z - 0.48 });
      if (step % 2 === 0) {
        spawnParticleSafe(dimension, "fcx:castle_cascade_gold", { x: base.x, y: base.y + 1.95, z: base.z });
      }
      if (step % 4 === 0) {
        playSoundAtLocation(dimension, "fire.ignite", base, { volume: 0.72, pitch: 1.2, maxDistance: 32 });
      }
    } else if (step <= 60) {
      // 10 - 15s: Rueda superior alta velocidad + 2 bengalas laterales en abanico
      spawnParticleSafe(dimension, "fcx:castle_crown_star", { x: base.x, y: base.y + 2.35, z: base.z - 0.38 });
      if (step % 2 === 0) {
        spawnParticleSafe(dimension, "fcx:castillo_wheel", { x: base.x, y: base.y + 1.15, z: base.z - 0.48 });
        spawnParticleSafe(dimension, "fcx:bengala_spark", { x: base.x - 0.9, y: base.y + 2.1, z: base.z });
        spawnParticleSafe(dimension, "fcx:bengala_spark", { x: base.x + 0.9, y: base.y + 2.1, z: base.z });
      }
      if (step % 4 === 0) {
        playSoundAtLocation(dimension, "firework.twinkle", base, { volume: 0.65, pitch: 1.35, maxDistance: 34 });
      }
    } else if (step <= 80) {
      // 15 - 20s: Gran cierre lanzando 6 Cohetes Navideños en 3 pares sincronizados + fanfarria
      spawnParticleSafe(dimension, "fcx:castle_crown_star", { x: base.x, y: base.y + 3.45, z: base.z });
      if (step === 62) {
        launchRocketBurstSequence(dimension, { x: base.x - 0.55, y: base.y + 3.2, z: base.z }, true, { heightSteps: 14, driftX: -0.14 });
        launchRocketBurstSequence(dimension, { x: base.x + 0.55, y: base.y + 3.2, z: base.z }, true, { heightSteps: 14, driftX: 0.14 });
      } else if (step === 67) {
        launchRocketBurstSequence(dimension, { x: base.x, y: base.y + 3.3, z: base.z - 0.5 }, true, { heightSteps: 16, driftZ: -0.14 });
        launchRocketBurstSequence(dimension, { x: base.x, y: base.y + 3.3, z: base.z + 0.5 }, true, { heightSteps: 16, driftZ: 0.14 });
      } else if (step === 72) {
        launchRocketBurstSequence(dimension, { x: base.x - 0.35, y: base.y + 3.5, z: base.z }, true, { heightSteps: 18, megaBurst: true, driftX: -0.08 });
        launchRocketBurstSequence(dimension, { x: base.x + 0.35, y: base.y + 3.5, z: base.z }, true, { heightSteps: 18, megaBurst: true, driftX: 0.08 });
        try {
          const audience = dimension.getPlayers({ location: base, maxDistance: 34 });
          for (const p of audience) {
            if (isValidPlayer(p)) playChristmasJingle(p, "castle_fanfare");
          }
        } catch (e) {}
      }
    }

    if (step >= 81) {
      system.clearRun(intervalId);
      releaseFireworkSlot(cId, ent, true);
    }
  }, 5);
  return true;
}

// --- Castillo Pirotécnico Grande (30s = 120 pasos de 5 ticks, 5 actos + 10 cohetes + anuncio global) ---
function runCastilloGrandeSequence(dimension, loc, launcherName = "") {
  const cId = `castle_${nextFireworkSeq++}`;
  let ent = null;
  try { ent = spawnFireworkProp(dimension, loc, "fcx:set_castillo_grande"); } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;
  activeCastles.set(cId, { entityId: ent.id, startedAt: Date.now(), ttlMs: 45000 });

  const gx = Math.floor(loc.x);
  const gy = Math.floor(loc.y);
  const gz = Math.floor(loc.z);
  try {
    world.sendMessage(
      `${PREFIX} §6§l🎆 ¡CASTILLO PIROTÉCNICO GRANDE! §f${launcherName ? `§e${launcherName} §fencendió` : "Se encendió"} ` +
      `un espectáculo monumental en §bX:${gx} Y:${gy} Z:${gz} §7(30s de show).`
    );
  } catch (e) {}

  playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", loc, { volume: 1.0, pitch: fwPitch(0.95), maxDistance: 28 });
  playSoundAtLocation(dimension, "fcx.fw.mine_whoosh", loc, { volume: 0.95, pitch: fwPitch(0.96), maxDistance: 32 });
  let step = 0; // 5 ticks/step -> 120 steps = 30s
  const intervalId = system.runInterval(() => {
    step++;
    if (!ent || !Boolean(ent.isValid)) {
      system.clearRun(intervalId);
      activeCastles.delete(cId);
      return;
    }
    const base = ent.location;

    if (step <= 20) {
      // Acto 1 (0 - 5s): Encendido ceremonial — 4 fuentes en cruz + lluvia blanca + redoble
      const h = 0.5 + (step % 10) * 0.25;
      if (step % 2 === 0) {
        spawnParticleSafe(dimension, "fcx:bengala_spark", { x: base.x - 0.8, y: base.y + h, z: base.z });
        spawnParticleSafe(dimension, "fcx:bengala_spark", { x: base.x + 0.8, y: base.y + h, z: base.z });
      } else {
        spawnParticleSafe(dimension, "fcx:christmas_rocket_trail", { x: base.x, y: base.y + h, z: base.z - 0.8 });
        spawnParticleSafe(dimension, "fcx:christmas_rocket_trail", { x: base.x, y: base.y + h, z: base.z + 0.8 });
      }
      if (step % 5 === 1) {
        playSoundAtLocation(dimension, "firework.launch", base, { volume: 0.85, pitch: 0.95 + (step % 4) * 0.1, maxDistance: 44 });
      }
    } else if (step <= 44) {
      // Acto 2 (5 - 11s): Rueda Baja + Cortina de Cascada Dorada desde nivel 2
      spawnParticleSafe(dimension, "fcx:castle_wheel_tricolor", { x: base.x, y: base.y + 1.25, z: base.z - 0.6 });
      if (step % 2 === 0) {
        spawnParticleSafe(dimension, "fcx:castle_cascade_gold", { x: base.x - 0.5, y: base.y + 3.1, z: base.z });
        spawnParticleSafe(dimension, "fcx:castle_cascade_gold", { x: base.x + 0.5, y: base.y + 3.1, z: base.z });
      }
      if (step % 4 === 0) {
        playSoundAtLocation(dimension, "fire.ignite", base, { volume: 0.78, pitch: 1.15, maxDistance: 40 });
      }
    } else if (step <= 68) {
      // Acto 3 (11 - 17s): Rueda Media + Rueda Baja en contra-rotación + abanicos laterales
      spawnParticleSafe(dimension, "fcx:castle_wheel_tricolor", { x: base.x, y: base.y + 1.25, z: base.z - 0.6 });
      spawnParticleSafe(dimension, "fcx:castillo_wheel", { x: base.x, y: base.y + 2.55, z: base.z - 0.5 });
      if (step % 3 === 0) {
        spawnParticleSafe(dimension, "fcx:cebollita_spark", { x: base.x - 1.0, y: base.y + 2.2, z: base.z });
        spawnParticleSafe(dimension, "fcx:cebollita_spark", { x: base.x + 1.0, y: base.y + 2.2, z: base.z });
      }
      if (step % 4 === 0) {
        playSoundAtLocation(dimension, "firework.twinkle", base, { volume: 0.72, pitch: 1.2, maxDistance: 42 });
      }
    } else if (step <= 92) {
      // Acto 4 (17 - 23s): Corona Superior + doble hélice ascendente alrededor de los 5 bloques
      const phase = step - 68;
      const ang = phase * 0.55;
      const hy = 0.6 + (phase / 24) * 4.4;
      spawnParticleSafe(dimension, "fcx:castle_crown_star", { x: base.x, y: base.y + 4.85, z: base.z });
      spawnParticleSafe(dimension, "fcx:christmas_rocket_trail", {
        x: base.x + Math.cos(ang) * 1.15,
        y: base.y + hy,
        z: base.z + Math.sin(ang) * 1.15,
      });
      spawnParticleSafe(dimension, "fcx:bengala_spark", {
        x: base.x - Math.cos(ang) * 1.15,
        y: base.y + hy,
        z: base.z - Math.sin(ang) * 1.15,
      });
      if (step % 3 === 0) {
        spawnParticleSafe(dimension, "fcx:castle_wheel_tricolor", { x: base.x, y: base.y + 3.7, z: base.z - 0.4 });
      }
      if (step % 5 === 0) {
        playSoundAtLocation(dimension, "note.chime", base, { volume: 0.7, pitch: 1.2 + (phase % 5) * 0.14, maxDistance: 42 });
      }
    } else if (step <= 120) {
      // Acto 5 (23 - 30s): Gran Final de Feria — 10 Cohetes coreografiados en bóveda (pausas 10-15t)
      if (step % 2 === 0) {
        spawnParticleSafe(dimension, "fcx:castle_cascade_gold", { x: base.x, y: base.y + 4.6, z: base.z });
      }
      const finaleShots = {
        93:  { dx: -0.7, dz:  0.0, h: 14, driftX: -0.18, driftZ:  0.0,  mega: false },
        95:  { dx:  0.7, dz:  0.0, h: 14, driftX:  0.18, driftZ:  0.0,  mega: false },
        98:  { dx:  0.0, dz: -0.7, h: 16, driftX:  0.0,  driftZ: -0.18, mega: false },
        100: { dx:  0.0, dz:  0.7, h: 16, driftX:  0.0,  driftZ:  0.18, mega: false },
        103: { dx: -0.6, dz: -0.6, h: 17, driftX: -0.14, driftZ: -0.14, mega: true },
        105: { dx:  0.6, dz:  0.6, h: 17, driftX:  0.14, driftZ:  0.14, mega: true },
        108: { dx: -0.6, dz:  0.6, h: 18, driftX: -0.14, driftZ:  0.14, mega: true },
        110: { dx:  0.6, dz: -0.6, h: 18, driftX:  0.14, driftZ: -0.14, mega: true },
        113: { dx:  0.0, dz:  0.0, h: 20, driftX: -0.05, driftZ:  0.05, mega: true },
        116: { dx:  0.0, dz:  0.0, h: 22, driftX:  0.0,  driftZ:  0.0,  mega: true },
      };
      const shot = finaleShots[step];
      if (shot) {
        launchRocketBurstSequence(
          dimension,
          { x: base.x + shot.dx, y: base.y + 4.5, z: base.z + shot.dz },
          true,
          { heightSteps: shot.h, driftX: shot.driftX, driftZ: shot.driftZ, megaBurst: shot.mega }
        );
      }
      if (step === 116) {
        try {
          const audience = dimension.getPlayers({ location: base, maxDistance: 40 });
          for (const p of audience) {
            if (isValidPlayer(p)) playChristmasJingle(p, "castle_fanfare");
          }
        } catch (e) {}
      }
    }

    if (step >= 121) {
      system.clearRun(intervalId);
      releaseFireworkSlot(cId, ent, true);
    }
  }, 5);
  return true;
}

function runBengalaSequence(player, playerKey) {
  if (activeHandheldFx9B.size >= MAX_ACTIVE_HANDHELD_FX) {
    player.sendMessage(`${PREFIX} §eYa hay §f${MAX_ACTIVE_HANDHELD_FX} §epirotecnias de mano activas. Espera un momento.`);
    return false;
  }
  const fxId = `hh_${nextFireworkSeq++}`;
  activeBengalas.add(playerKey);
  activeHandheldFx9B.set(fxId, { startedAt: Date.now(), ttlMs: 12000 });
  playSoundAtLocation(player.dimension, "fcx.fw.fuse_sizzle", player.location, { volume: 0.65, pitch: fwPitch(1.22), maxDistance: 16 });
  let step = 0; // 50 steps * 4 ticks = 200 ticks (10.0s)
  const rainbow = FW_PALETTES.RAINBOW_7;
  const intervalId = system.runInterval(() => {
    step++;
    if (!isValidPlayer(player) || step > 50) {
      system.clearRun(intervalId);
      activeBengalas.delete(playerKey);
      activeHandheldFx9B.delete(fxId);
      return;
    }
    try {
      const loc = player.location;
      const view = player.getViewDirection();
      const rightX = -view.z;
      const rightZ = view.x;
      const rLen = Math.max(0.001, Math.hypot(rightX, rightZ));
      const tipLoc = {
        x: loc.x + view.x * 0.92 + (rightX / rLen) * 0.36,
        y: loc.y + (player.isSneaking ? 1.12 : 1.38) + view.y * 0.42,
        z: loc.z + view.z * 0.92 + (rightZ / rLen) * 0.36,
      };
      const rgb = player.isSneaking
        ? rainbow[step % rainbow.length]
        : (step % 2 === 0 ? [1.0, 0.88, 0.28] : [0.98, 0.98, 1.0]);
      spawnColoredParticle(player.dimension, "fcx:fw_fountain_spark", tipLoc, rgb, { vx: 0, vy: 1.6, vz: 0 });
      if (step % 9 === 1) {
        playSoundAtLocation(player.dimension, "fcx.fw.fountain_hiss", tipLoc, { volume: 0.42, pitch: fwPitch(1.25), maxDistance: 16 });
      }
    } catch (e) {}
  }, 4);
  return true;
}

// =========================================================================
// 5B-2. BATERÍAS PIROTÉCNICAS 3D (100-1,000 TIROS) + MOTOR DE 24 DISEÑOS Y 24+ PALETAS (v1.11.0)
// =========================================================================

// Presupuesto dinámico de partículas por tick y limitador suave de voces de audio (TPS/FPS safe)
const PARTICLE_TICK_BUDGET = 95;
let fwBudgetTick = -1;
let fwBudgetUsed = 0;
let fwAudioWindowStart = -1;
let fwAudioVoices = 0;

function resetFwTickBudgetIfNeeded() {
  const ct = system.currentTick;
  if (ct !== fwBudgetTick) {
    fwBudgetTick = ct;
    fwBudgetUsed = 0;
  }
}

function getFwDensityFactor(weight) {
  resetFwTickBudgetIfNeeded();
  if (weight === "light") {
    if (fwBudgetUsed >= PARTICLE_TICK_BUDGET) return 0.42;
    if (fwBudgetUsed >= PARTICLE_TICK_BUDGET * 0.72) return 0.65;
    return 1.0;
  }
  if (weight === "medium") {
    if (fwBudgetUsed >= PARTICLE_TICK_BUDGET * 1.15) return 0.52;
    if (fwBudgetUsed >= PARTICLE_TICK_BUDGET * 0.85) return 0.72;
    return 1.0;
  }
  // heavy / hero nunca se cancela; solo suaviza si el tick está muy saturado
  if (fwBudgetUsed >= PARTICLE_TICK_BUDGET * 1.30) return 0.76;
  return 1.0;
}

function playFwSoundLayered(dimension, soundId, pos, opts = {}, isHero = false) {
  const ct = system.currentTick;
  if (ct - fwAudioWindowStart >= 2 || ct < fwAudioWindowStart) {
    fwAudioWindowStart = ct;
    fwAudioVoices = 0;
  }
  const cap = isHero ? 8 : 5;
  if (fwAudioVoices >= cap) return;
  fwAudioVoices++;
  const basePitch = opts.pitch ?? 1.0;
  const pitch = Math.max(0.84, Math.min(1.18, basePitch * (0.90 + Math.random() * 0.22)));
  playSoundAtLocation(dimension, soundId, pos, {
    volume: opts.volume ?? 1.25,
    pitch,
    maxDistance: opts.maxDistance ?? 72,
  });
}

function scheduleDistantEcho(dimension, center, delayTicks = 5, vol = 0.85) {
  system.runTimeout(() => {
    playFwSoundLayered(dimension, "fcx.fw.distant_echo", center, { volume: vol, pitch: 0.94, maxDistance: 96 }, true);
  }, delayTicks);
}

// 24 Paletas Curadas de Alta Saturación (optimizadas para particles_add) + alias de compatibilidad
const FW_PALETTES = {
  // Clásicas y Metálicas (6)
  GOLD_BROCADE:        [[1.00, 0.84, 0.20], [1.00, 0.96, 0.72], [0.96, 0.64, 0.12]],
  PLATINUM_SILVER:     [[0.92, 0.96, 1.00], [0.72, 0.84, 1.00], [1.00, 1.00, 1.00]],
  ROSE_GOLD_CHAMPAGNE: [[1.00, 0.62, 0.68], [1.00, 0.88, 0.64], [1.00, 0.96, 0.86]],
  COPPER_AMBER:        [[1.00, 0.46, 0.12], [1.00, 0.74, 0.22], [0.92, 0.30, 0.08]],
  CRIMSON_GOLD:        [[1.00, 0.10, 0.18], [1.00, 0.84, 0.20], [1.00, 0.32, 0.22]],
  EMERALD_GOLD:        [[0.08, 0.92, 0.36], [1.00, 0.86, 0.22], [0.42, 1.00, 0.56]],
  // Neón y Eléctricas (6)
  CYBER_MAGENTA_CYAN:  [[1.00, 0.12, 0.76], [0.12, 0.94, 1.00], [0.88, 0.32, 1.00]],
  ELECTRIC_VIOLET_LIME:[[0.62, 0.16, 1.00], [0.46, 1.00, 0.16], [0.86, 0.44, 1.00]],
  LASER_TURQUOISE_WHITE:[[0.08, 1.00, 0.88], [0.96, 1.00, 1.00], [0.16, 0.72, 1.00]],
  ACID_LIME_YELLOW:    [[0.52, 1.00, 0.12], [1.00, 0.96, 0.16], [0.22, 0.96, 0.38]],
  ULTRAVIOLET_PINK:    [[0.54, 0.12, 1.00], [1.00, 0.22, 0.68], [1.00, 0.56, 0.88]],
  COBALT_ICE:          [[0.16, 0.42, 1.00], [0.32, 0.92, 1.00], [0.90, 0.98, 1.00]],
  // Festivas y Mexicanas (6)
  MEXICO_TRICOLOR:     [[0.08, 0.90, 0.30], [1.00, 1.00, 1.00], [1.00, 0.12, 0.18]],
  ROSA_MEXICANO_ORO:   [[1.00, 0.08, 0.52], [1.00, 0.84, 0.18], [1.00, 0.36, 0.72]],
  CANDY_CANE:          [[1.00, 0.10, 0.16], [1.00, 0.98, 0.98], [1.00, 0.40, 0.46]],
  AURORA_BOREAL:       [[0.10, 0.96, 0.58], [0.18, 0.88, 1.00], [0.64, 0.26, 1.00]],
  FROST_DIAMOND:       [[0.36, 0.94, 1.00], [0.96, 1.00, 1.00], [0.58, 0.76, 1.00]],
  WINTER_BERRY:        [[0.96, 0.10, 0.32], [0.76, 0.16, 0.88], [1.00, 0.72, 0.84]],
  // Atardecer, Pastel y Prismáticas (6)
  SUNSET_CORAL_GOLD:   [[1.00, 0.36, 0.26], [1.00, 0.78, 0.20], [1.00, 0.18, 0.44]],
  TROPICAL_MANGO_TEAL: [[1.00, 0.64, 0.10], [0.10, 0.90, 0.78], [1.00, 0.90, 0.24]],
  COTTON_CANDY_PASTEL: [[1.00, 0.52, 0.82], [0.46, 0.88, 1.00], [0.96, 0.86, 1.00]],
  GALAXY_NEBULA:       [[0.46, 0.18, 1.00], [1.00, 0.18, 0.66], [0.18, 0.86, 1.00]],
  FIRE_INFERNO:        [[1.00, 0.18, 0.06], [1.00, 0.56, 0.08], [1.00, 0.92, 0.24]],
  PRISMATIC_RAINBOW_9: [
    [1.00, 0.10, 0.16], [1.00, 0.44, 0.08], [1.00, 0.88, 0.12],
    [0.36, 1.00, 0.18], [0.08, 0.94, 0.56], [0.12, 0.88, 1.00],
    [0.24, 0.44, 1.00], [0.64, 0.20, 1.00], [1.00, 0.16, 0.72],
  ],
  // Alias de compatibilidad (Fases 9A / 9B)
  GOLD_WHITE:          [[1.00, 0.84, 0.22], [1.00, 0.98, 0.88], [1.00, 0.68, 0.14]],
  RED_GOLD:            [[1.00, 0.14, 0.20], [1.00, 0.84, 0.22], [1.00, 0.36, 0.24]],
  ICE_CYAN:            [[0.24, 0.88, 1.00], [0.92, 0.98, 1.00], [0.16, 0.58, 1.00]],
  MAGENTA_GOLD:        [[1.00, 0.18, 0.68], [1.00, 0.84, 0.24], [0.92, 0.36, 1.00]],
  EMERALD_LIME:        [[0.10, 0.84, 0.34], [0.54, 1.00, 0.22], [0.88, 1.00, 0.72]],
  ROYAL_PURPLE_CYAN:   [[0.58, 0.22, 1.00], [0.22, 0.92, 1.00], [0.84, 0.56, 1.00]],
  SUNSET_ORANGE:       [[1.00, 0.44, 0.10], [1.00, 0.78, 0.18], [1.00, 0.20, 0.26]],
  RAINBOW_7: [
    [1.00, 0.14, 0.18], [1.00, 0.52, 0.10], [1.00, 0.90, 0.16],
    [0.16, 0.92, 0.34], [0.18, 0.86, 1.00], [0.34, 0.36, 1.00], [0.86, 0.22, 1.00],
  ],
};

function spawnColoredParticle(dimension, particleId, location, rgb, extraVars) {
  try {
    if (!dimension || !location) return;
    resetFwTickBudgetIfNeeded();
    fwBudgetUsed++;
    const vars = new MolangVariableMap();
    const r = Array.isArray(rgb) ? Number(rgb[0] ?? 1.0) : 1.0;
    const g = Array.isArray(rgb) ? Number(rgb[1] ?? 0.85) : 0.85;
    const b = Array.isArray(rgb) ? Number(rgb[2] ?? 0.25) : 0.25;
    vars.setFloat("variable.r", r);
    vars.setFloat("variable.g", g);
    vars.setFloat("variable.b", b);
    if (extraVars) {
      if (extraVars.vx !== undefined) vars.setFloat("variable.vx", Number(extraVars.vx));
      if (extraVars.vy !== undefined) vars.setFloat("variable.vy", Number(extraVars.vy));
      if (extraVars.vz !== undefined) vars.setFloat("variable.vz", Number(extraVars.vz));
      if (Array.isArray(extraVars.rgb2)) {
        vars.setFloat("variable.r2", Number(extraVars.rgb2[0] ?? 0.2));
        vars.setFloat("variable.g2", Number(extraVars.rgb2[1] ?? 0.92));
        vars.setFloat("variable.b2", Number(extraVars.rgb2[2] ?? 1.0));
      }
    }
    dimension.spawnParticle(particleId, location, vars);
  } catch (e) {}
}

function getPaletteColors(paletteKey) {
  return FW_PALETTES[paletteKey] || FW_PALETTES.GOLD_BROCADE;
}

function rotate2DPlaneToWorld(lx, ly, yawRad, tiltRad = 0.26) {
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);
  const cosT = Math.cos(tiltRad);
  const sinT = Math.sin(tiltRad);
  const wy = ly * cosT;
  const depth = ly * sinT;
  const wx = lx * cosY - depth * sinY;
  const wz = lx * sinY + depth * cosY;
  return { x: wx, y: wy, z: wz };
}

function burstFireworkDesign(dimension, center, design, paletteKey, facingYaw = 0, scale = 1.0, opts = {}) {
  const pal = getPaletteColors(paletteKey);
  const c0 = pal[0];
  const c1 = pal[1 % pal.length];
  const c2 = pal[2 % pal.length];
  const weight = opts.weight || (scale >= 1.25 ? "heavy" : (scale <= 0.85 ? "light" : "medium"));
  const density = getFwDensityFactor(weight);
  const colorShift = Boolean(opts.colorShift);
  const rainbowAngle = Boolean(opts.rainbowAngle);
  const pr9 = FW_PALETTES.PRISMATIC_RAINBOW_9;

  // Escala aérea 1.6x–2.2x más grande y vistosa
  const s = Math.max(0.80, Math.min(2.25, scale * 1.75));

  const pickRgb = (idx, fallback) => (rainbowAngle ? pr9[idx % pr9.length] : (fallback || pal[idx % pal.length]));

  const emitStar = (dx, dy, dz, rgb, velMul = 0.88, idx = 0) => {
    const pid = colorShift ? "fcx:fw_color_shift" : "fcx:fw_point_star";
    const extra = { vx: dx * velMul, vy: dy * velMul, vz: dz * velMul };
    if (colorShift) extra.rgb2 = pal[(idx + 1) % pal.length];
    spawnColoredParticle(dimension, pid, { x: center.x + dx, y: center.y + dy, z: center.z + dz }, rgb, extra);
  };

  // Destello central gigante en tiros medios y pesados
  if (weight !== "light") {
    spawnColoredParticle(dimension, "fcx:fw_burst_flash", center, c0);
  }

  const countFor = (base, minN = 6) => Math.max(minN, Math.round(base * density));

  // 1. peony — Esfera densa simétrica
  if (design === "peony") {
    const n = countFor(weight === "light" ? 10 : 28, 7);
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / Math.max(1, n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = ga * i;
      const rad = 3.2 * s;
      emitStar(Math.cos(th) * r * rad, y * rad, Math.sin(th) * r * rad, pickRgb(i), 0.95, i);
    }
    playFwSoundLayered(dimension, "fcx.fw.burst_crisp", center, { volume: weight === "light" ? 0.95 : 1.4, maxDistance: 76 });
    return;
  }

  // 2. chrysanthemum — Doble capa interior + exterior contrastante
  if (design === "chrysanthemum") {
    const nIn = countFor(14, 7);
    const nOut = countFor(24, 10);
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < nIn; i++) {
      const y = 1 - (i / Math.max(1, nIn - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = ga * i;
      emitStar(Math.cos(th) * r * 1.65 * s, y * 1.65 * s, Math.sin(th) * r * 1.65 * s, c1, 0.68, i);
    }
    for (let i = 0; i < nOut; i++) {
      const y = 1 - (i / Math.max(1, nOut - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = ga * i + 0.5;
      emitStar(Math.cos(th) * r * 3.7 * s, y * 3.7 * s, Math.sin(th) * r * 3.7 * s, pickRgb(i, c0), 1.05, i);
    }
    playFwSoundLayered(dimension, "fcx.fw.boom_deep", center, { volume: 1.5, maxDistance: 86 }, weight === "heavy");
    if (weight === "heavy") scheduleDistantEcho(dimension, center, 5, 0.85);
    return;
  }

  // 3. willow — Sauce llorón dorado/plateado de caída larga
  if (design === "willow") {
    const n = countFor(24, 10);
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / Math.max(1, n - 1)) * 1.5;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = ga * i;
      spawnColoredParticle(dimension, "fcx:fw_willow_drop", {
        x: center.x + Math.cos(th) * r * 2.4 * s,
        y: center.y + y * 1.8 * s,
        z: center.z + Math.sin(th) * r * 2.4 * s,
      }, i % 3 === 0 ? c1 : c0);
    }
    playFwSoundLayered(dimension, "fcx.fw.boom_deep", center, { volume: 1.35, pitch: 0.92, maxDistance: 86 }, true);
    system.runTimeout(() => {
      playFwSoundLayered(dimension, "fcx.fw.willow_shimmer", center, { volume: 1.25, maxDistance: 72 });
    }, 3);
    return;
  }

  // 4. palm — 7 ramas gruesas arqueadas hacia afuera + centro brillante
  if (design === "palm") {
    emitStar(0, 0, 0, [1.0, 0.98, 0.88], 0.25, 0);
    const branches = 7;
    const stepsPer = density < 0.7 ? 3 : 4;
    for (let b = 0; b < branches; b++) {
      const ang = (Math.PI * 2 * b) / branches + facingYaw;
      for (let k = 1; k <= stepsPer; k++) {
        const dist = k * 1.15 * s;
        const archY = (2.2 - k * 0.42) * k * 0.42 * s;
        const rgb = k === stepsPer ? [1.0, 0.86, 0.24] : pickRgb(b);
        emitStar(Math.cos(ang) * dist, archY, Math.sin(ang) * dist, rgb, 0.72, b);
      }
    }
    playFwSoundLayered(dimension, "fcx.fw.boom_deep", center, { volume: 1.4, pitch: 0.96, maxDistance: 86 });
    system.runTimeout(() => {
      playFwSoundLayered(dimension, "fcx.fw.willow_shimmer", center, { volume: 1.1, maxDistance: 72 });
    }, 3);
    return;
  }

  // 5. ring — Anillo inclinado gigante
  if (design === "ring") {
    const n = countFor(weight === "light" ? 12 : 24, 10);
    const rad = 3.7 * s;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      const p = rotate2DPlaneToWorld(Math.cos(a) * rad, Math.sin(a) * rad, facingYaw, 0.62);
      emitStar(p.x, p.y, p.z, pickRgb(i), 0.75, i);
    }
    playFwSoundLayered(dimension, "fcx.fw.burst_crisp", center, { volume: 1.35, pitch: 1.04, maxDistance: 76 });
    return;
  }

  // 6. double_ring — Dos anillos cruzados 90°
  if (design === "double_ring") {
    const n = countFor(16, 10);
    const rad1 = 3.6 * s;
    const rad2 = 2.5 * s;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      const p1 = rotate2DPlaneToWorld(Math.cos(a) * rad1, Math.sin(a) * rad1, facingYaw, 0.45);
      emitStar(p1.x, p1.y, p1.z, c0, 0.78, i);
      const p2 = rotate2DPlaneToWorld(Math.cos(a) * rad2, Math.sin(a) * rad2, facingYaw + Math.PI / 2, 0.45);
      emitStar(p2.x, p2.y, p2.z, c1, 0.72, i + 1);
    }
    playFwSoundLayered(dimension, "fcx.fw.burst_crisp", center, { volume: 1.45, maxDistance: 76 });
    return;
  }

  // 7. star_5 — Estrella de 5 puntas gigante
  if (design === "star_5") {
    const rOut = 4.1 * s;
    const rIn = 1.72 * s;
    const verts = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? rOut : rIn;
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      verts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    let idx = 0;
    for (let i = 0; i < 10; i++) {
      const [x0, y0] = verts[i];
      const [x1, y1] = verts[(i + 1) % 10];
      const steps = density < 0.7 ? 2 : (i % 2 === 0 ? 3 : 2);
      for (let st = 0; st < steps; st++) {
        const t = st / steps;
        const p = rotate2DPlaneToWorld(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, facingYaw, 0.22);
        emitStar(p.x, p.y, p.z, idx % 2 === 0 ? c0 : c1, 0.58, idx);
        idx++;
      }
    }
    playFwSoundLayered(dimension, "fcx.fw.burst_crisp", center, { volume: 1.45, pitch: 1.06, maxDistance: 76 });
    return;
  }

  // 8. heart — Corazón paramétrico gigante
  if (design === "heart") {
    const heartA = paletteKey === "CANDY_CANE" || paletteKey === "ROSA_MEXICANO_ORO" ? c0 : [1.0, 0.12, 0.34];
    const heartB = [1.0, 0.44, 0.72];
    const n = countFor(28, 16);
    const sc = 0.25 * s;
    for (let i = 0; i < n; i++) {
      const t = (Math.PI * 2 * i) / n;
      const hx = 16 * Math.pow(Math.sin(t), 3) * sc;
      const hy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * sc;
      const p = rotate2DPlaneToWorld(hx, hy, facingYaw, 0.20);
      emitStar(p.x, p.y, p.z, i % 3 === 0 ? heartB : heartA, 0.54, i);
    }
    playFwSoundLayered(dimension, "fcx.fw.burst_crisp", center, { volume: 1.45, pitch: 1.08, maxDistance: 76 });
    return;
  }

  // 9. snowflake — Copo de nieve hexagonal gigante
  if (design === "snowflake") {
    const iceA = [0.34, 0.94, 1.0];
    const iceB = [0.96, 1.0, 1.0];
    emitStar(0, 0, 0, iceB, 0.25, 0);
    for (let arm = 0; arm < 6; arm++) {
      const a = (Math.PI * 2 * arm) / 6;
      const ca = Math.cos(a), sa = Math.sin(a);
      for (const frac of [1.4, 2.8, 4.1]) {
        const p = rotate2DPlaneToWorld(ca * frac * s, sa * frac * s, facingYaw, 0.24);
        emitStar(p.x, p.y, p.z, frac > 3.0 ? iceB : iceA, 0.48, arm);
      }
      if (density >= 0.65) {
        const bAng = a + 0.55;
        const pB = rotate2DPlaneToWorld((ca * 2.5 + Math.cos(bAng) * 1.15) * s, (sa * 2.5 + Math.sin(bAng) * 1.15) * s, facingYaw, 0.24);
        emitStar(pB.x, pB.y, pB.z, iceA, 0.48, arm);
      }
    }
    playFwSoundLayered(dimension, "fcx.fw.burst_crisp", center, { volume: 1.35, pitch: 1.12, maxDistance: 76 });
    return;
  }

  // 10. creeper_face — Cara de Creeper verde neón gigante
  if (design === "creeper_face") {
    const neon = [0.16, 1.0, 0.24];
    const lime = [0.64, 1.0, 0.34];
    const pts = [
      [-3.2, 3.2], [-1.0, 3.2], [1.0, 3.2], [3.2, 3.2],
      [-3.2, 1.0], [3.2, 1.0], [-3.2, -1.0], [3.2, -1.0],
      [-3.2, -3.2], [-1.0, -3.2], [1.0, -3.2], [3.2, -3.2],
      [-1.9, 1.6], [-1.0, 1.6], [-1.9, 0.7], [-1.0, 0.7],
      [1.0, 1.6], [1.9, 1.6], [1.0, 0.7], [1.9, 0.7],
      [-0.45, -0.1], [0.45, -0.1],
      [-1.25, -1.0], [0.0, -1.0], [1.25, -1.0],
      [-1.25, -2.0], [1.25, -2.0], [0.0, -1.7],
    ];
    for (let i = 0; i < pts.length; i++) {
      const p = rotate2DPlaneToWorld(pts[i][0] * s, pts[i][1] * s, facingYaw, 0.18);
      emitStar(p.x, p.y, p.z, i < 12 ? lime : neon, 0.42, i);
    }
    playFwSoundLayered(dimension, "fcx.fw.boom_deep", center, { volume: 1.55, pitch: 0.94, maxDistance: 86 }, true);
    return;
  }

  // 11. pine_tree — Árbol de Navidad gigante con esferas y estrella dorada
  if (design === "pine_tree") {
    const green = [0.10, 0.90, 0.30];
    const red = [1.0, 0.12, 0.20];
    const gold = [1.0, 0.88, 0.20];
    const trunk = [0.72, 0.44, 0.18];
    const treePts = [
      [0.0, 4.1, gold],
      [-0.8, 3.1, green], [0.8, 3.1, green], [0.0, 2.8, red],
      [-1.6, 1.9, green], [-0.55, 1.9, green], [0.55, 1.9, red], [1.6, 1.9, green],
      [-2.4, 0.7, green], [-1.1, 0.7, red], [0.0, 0.7, green], [1.1, 0.7, green], [2.4, 0.7, green],
      [-3.1, -0.5, green], [-1.7, -0.5, green], [-0.45, -0.5, gold], [0.8, -0.5, red], [2.0, -0.5, green], [3.1, -0.5, green],
      [-3.6, -1.8, green], [-2.2, -1.8, red], [-0.9, -1.8, green], [0.45, -1.8, green], [1.8, -1.8, gold], [3.6, -1.8, green],
      [-0.45, -2.8, trunk], [0.45, -2.8, trunk], [0.0, -3.5, trunk],
    ];
    for (let i = 0; i < treePts.length; i++) {
      const [lx, ly, col] = treePts[i];
      const p = rotate2DPlaneToWorld(lx * s, ly * s, facingYaw, 0.18);
      emitStar(p.x, p.y, p.z, col, 0.42, i);
    }
    playFwSoundLayered(dimension, "fcx.fw.burst_crisp", center, { volume: 1.45, maxDistance: 76 });
    return;
  }

  // 12. spiral_helix — Espiral luminosa 3D gigante
  if (design === "spiral_helix") {
    const n = countFor(28, 12);
    for (let i = 0; i < n; i++) {
      const t = i / Math.max(1, n - 1);
      const ang = t * Math.PI * 5.0 + facingYaw;
      const rad = (0.5 + t * 3.7) * s;
      const dy = (t - 0.5) * 3.8 * s;
      emitStar(Math.cos(ang) * rad, dy, Math.sin(ang) * rad, pickRgb(i), 0.80, i);
    }
    playFwSoundLayered(dimension, "fcx.fw.hummer_spin", center, { volume: 1.35, maxDistance: 68 });
    return;
  }

  // 13. strobe_cloud — Nube de destellos parpadeantes
  if (design === "strobe_cloud") {
    const n = countFor(22, 10);
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / Math.max(1, n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = ga * i;
      const rad = (2.1 + (i % 3) * 0.95) * s;
      spawnColoredParticle(dimension, "fcx:fw_strobe_flash", {
        x: center.x + Math.cos(th) * r * rad,
        y: center.y + y * rad,
        z: center.z + Math.sin(th) * r * rad,
      }, pickRgb(i));
    }
    playFwSoundLayered(dimension, "fcx.fw.burst_crisp", center, { volume: 1.3, maxDistance: 76 });
    system.runTimeout(() => {
      playFwSoundLayered(dimension, "fcx.fw.crackle_rain", center, { volume: 1.3, maxDistance: 76 });
    }, 4);
    return;
  }

  // 14. crackle_double — Estallido inicial + 6 micro-detonaciones crepitantes
  if (design === "crackle_double") {
    const n = countFor(18, 9);
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / Math.max(1, n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = ga * i;
      emitStar(Math.cos(th) * r * 2.8 * s, y * 2.8 * s, Math.sin(th) * r * 2.8 * s, pickRgb(i), 0.86, i);
    }
    playFwSoundLayered(dimension, "fcx.fw.burst_crisp", center, { volume: 1.4, maxDistance: 76 });
    system.runTimeout(() => {
      const pops = density < 0.7 ? 4 : 6;
      for (let k = 0; k < pops; k++) {
        const a = (Math.PI * 2 * k) / pops;
        const popLoc = {
          x: center.x + Math.cos(a) * 3.5 * s,
          y: center.y + ((k % 2 === 0 ? 1.4 : -1.1) * s),
          z: center.z + Math.sin(a) * 3.5 * s,
        };
        spawnColoredParticle(dimension, "fcx:fw_crackle_pop", popLoc, pickRgb(k));
      }
      playFwSoundLayered(dimension, "fcx.fw.crackle_rain", center, { volume: 1.5, maxDistance: 76 }, true);
    }, 9);
    return;
  }

  // 16. crossette_split — Cometa que se parte en 4 sub-proyectiles en cruz (N/S/E/O)
  if (design === "crossette_split") {
    spawnColoredParticle(dimension, "fcx:fw_burst_flash", center, c0);
    playFwSoundLayered(dimension, "fcx.fw.crossette_split", center, { volume: 1.45, maxDistance: 78 }, true);
    const dirs = [
      { x: 1, y: 0.35, z: 0 },
      { x: -1, y: 0.35, z: 0 },
      { x: 0, y: 0.35, z: 1 },
      { x: 0, y: 0.35, z: -1 },
    ];
    for (let d = 0; d < 4; d++) {
      const dir = dirs[d];
      const col = pickRgb(d);
      for (let st = 1; st <= 4; st++) {
        system.runTimeout(() => {
          const dist = st * 1.45 * s;
          const subPos = {
            x: center.x + dir.x * dist,
            y: center.y + dir.y * dist - st * st * 0.12,
            z: center.z + dir.z * dist,
          };
          if (st < 4) {
            spawnColoredParticle(dimension, "fcx:fw_comet_trail", subPos, col);
          } else {
            spawnColoredParticle(dimension, "fcx:fw_crackle_pop", subPos, col);
            for (let k = 0; k < 4; k++) {
              const ka = (Math.PI * 2 * k) / 4;
              spawnColoredParticle(dimension, "fcx:fw_point_star", subPos, pickRgb(d + k), {
                vx: Math.cos(ka) * 2.2, vy: 0.8, vz: Math.sin(ka) * 2.2,
              });
            }
          }
        }, st * 2);
      }
    }
    return;
  }

  // 17. kamuro_curtain — Brocado dorado/plateado ultra-denso cayendo ~3 segundos
  if (design === "kamuro_curtain") {
    const n = countFor(32, 16);
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / Math.max(1, n - 1)) * 1.4;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = ga * i;
      spawnColoredParticle(dimension, "fcx:fw_glitter_tail", {
        x: center.x + Math.cos(th) * r * 3.0 * s,
        y: center.y + y * 2.2 * s,
        z: center.z + Math.sin(th) * r * 3.0 * s,
      }, i % 3 === 0 ? c1 : c0);
    }
    playFwSoundLayered(dimension, "fcx.fw.boom_deep", center, { volume: 1.55, pitch: 0.88, maxDistance: 86 }, true);
    system.runTimeout(() => {
      playFwSoundLayered(dimension, "fcx.fw.kamuro_cascade", center, { volume: 1.4, maxDistance: 80 }, true);
    }, 3);
    scheduleDistantEcho(dimension, center, 6, 0.9);
    return;
  }

  // 18. saturn_ring — Esfera central brillante rodeada por anillo planetario inclinado
  if (design === "saturn_ring") {
    const nCore = countFor(14, 8);
    const nRing = countFor(22, 12);
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < nCore; i++) {
      const y = 1 - (i / Math.max(1, nCore - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = ga * i;
      emitStar(Math.cos(th) * r * 1.85 * s, y * 1.85 * s, Math.sin(th) * r * 1.85 * s, c0, 0.65, i);
    }
    const ringRad = 4.2 * s;
    for (let i = 0; i < nRing; i++) {
      const a = (Math.PI * 2 * i) / nRing;
      const p = rotate2DPlaneToWorld(Math.cos(a) * ringRad, Math.sin(a) * ringRad * 0.42, facingYaw, 0.36);
      emitStar(p.x, p.y, p.z, c1, 0.78, i + 1);
    }
    playFwSoundLayered(dimension, "fcx.fw.boom_deep", center, { volume: 1.45, maxDistance: 86 }, true);
    return;
  }

  // 19. double_break — Doble detonación encadenada (+4 bloques arriba 10 ticks después)
  if (design === "double_break") {
    const n1 = countFor(20, 10);
    const rad1 = 3.2 * s;
    for (let i = 0; i < n1; i++) {
      const a = (Math.PI * 2 * i) / n1;
      const p = rotate2DPlaneToWorld(Math.cos(a) * rad1, Math.sin(a) * rad1, facingYaw, 0.55);
      emitStar(p.x, p.y, p.z, c0, 0.80, i);
    }
    playFwSoundLayered(dimension, "fcx.fw.double_pop", center, { volume: 1.55, maxDistance: 82 }, true);
    system.runTimeout(() => {
      const upper = { x: center.x, y: center.y + 4.2, z: center.z };
      spawnColoredParticle(dimension, "fcx:fw_burst_flash", upper, c1);
      const n2 = countFor(24, 12);
      const ga = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < n2; i++) {
        const y = 1 - (i / Math.max(1, n2 - 1)) * 2;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        const th = ga * i;
        spawnColoredParticle(dimension, "fcx:fw_color_shift", {
          x: upper.x + Math.cos(th) * r * 3.8 * s,
          y: upper.y + y * 3.8 * s,
          z: upper.z + Math.sin(th) * r * 3.8 * s,
        }, c1, { vx: Math.cos(th) * r * 3.2, vy: y * 3.2, vz: Math.sin(th) * r * 3.2, rgb2: c2 });
      }
      scheduleDistantEcho(dimension, upper, 5, 0.85);
    }, 10);
    return;
  }

  // 20. tourbillon_spinner — Giro helicoidal horizontal escupiendo remolino antes de abrir
  if (design === "tourbillon_spinner") {
    playFwSoundLayered(dimension, "fcx.fw.hummer_spin", center, { volume: 1.35, maxDistance: 68 });
    for (let step = 0; step < 6; step++) {
      system.runTimeout(() => {
        const ang = step * 1.15 + facingYaw;
        const rad = (1.1 + step * 0.45) * s;
        const p1 = { x: center.x + Math.cos(ang) * rad, y: center.y + step * 0.25, z: center.z + Math.sin(ang) * rad };
        const p2 = { x: center.x - Math.cos(ang) * rad, y: center.y + step * 0.25, z: center.z - Math.sin(ang) * rad };
        spawnColoredParticle(dimension, "fcx:fw_comet_trail", p1, pickRgb(step, c0));
        spawnColoredParticle(dimension, "fcx:fw_comet_trail", p2, pickRgb(step + 1, c1));
        if (step === 5) {
          spawnColoredParticle(dimension, "fcx:fw_burst_flash", center, c0);
          const n = countFor(18, 10);
          for (let i = 0; i < n; i++) {
            const a = (Math.PI * 2 * i) / n;
            emitStar(Math.cos(a) * 3.4 * s, (i % 2 === 0 ? 0.6 : -0.6) * s, Math.sin(a) * 3.4 * s, pickRgb(i), 0.9, i);
          }
          playFwSoundLayered(dimension, "fcx.fw.burst_crisp", center, { volume: 1.35, maxDistance: 76 });
        }
      }, step * 2);
    }
    return;
  }

  // 21. horsetail_cascade — Cola de caballo dorada/rosa oro de caída larga asimétrica
  if (design === "horsetail_cascade") {
    const n = countFor(24, 12);
    const dirX = Math.cos(facingYaw);
    const dirZ = Math.sin(facingYaw);
    for (let i = 0; i < n; i++) {
      const frac = i / Math.max(1, n - 1);
      const spreadA = (frac - 0.5) * 1.4;
      const dist = (0.8 + frac * 4.2) * s;
      const dropY = (1.6 - frac * frac * 3.8) * s;
      spawnColoredParticle(dimension, "fcx:fw_glitter_tail", {
        x: center.x + (dirX * Math.cos(spreadA) - dirZ * Math.sin(spreadA)) * dist,
        y: center.y + dropY,
        z: center.z + (dirZ * Math.cos(spreadA) + dirX * Math.sin(spreadA)) * dist,
      }, i % 2 === 0 ? c0 : c1);
    }
    playFwSoundLayered(dimension, "fcx.fw.kamuro_cascade", center, { volume: 1.35, maxDistance: 80 });
    return;
  }

  // 22. crown_diadem — Corona imperial de 8 puntas hacia arriba con joyas estroboscópicas
  if (design === "crown_diadem") {
    const pts = 8;
    const radBase = 3.2 * s;
    for (let i = 0; i < pts; i++) {
      const a = (Math.PI * 2 * i) / pts + facingYaw;
      const aMid = a + Math.PI / pts;
      // Base del aro
      emitStar(Math.cos(a) * radBase, -0.6 * s, Math.sin(a) * radBase, c0, 0.55, i);
      emitStar(Math.cos(aMid) * radBase, -0.3 * s, Math.sin(aMid) * radBase, c0, 0.55, i);
      // Cresta de la punta
      emitStar(Math.cos(a) * radBase * 1.12, 2.3 * s, Math.sin(a) * radBase * 1.12, c1, 0.62, i + 1);
      // Joya estroboscópica en la punta
      if (density >= 0.65 || i % 2 === 0) {
        spawnColoredParticle(dimension, "fcx:fw_strobe_flash", {
          x: center.x + Math.cos(a) * radBase * 1.18,
          y: center.y + 2.8 * s,
          z: center.z + Math.sin(a) * radBase * 1.18,
        }, c2);
      }
    }
    playFwSoundLayered(dimension, "fcx.fw.burst_crisp", center, { volume: 1.45, pitch: 1.05, maxDistance: 76 });
    return;
  }

  // 23. bowtie_butterfly — Mariposa / moño simétrico bicolor de alto contraste
  if (design === "bowtie_butterfly") {
    const n = countFor(28, 16);
    const sc = 1.65 * s;
    for (let i = 0; i < n; i++) {
      const t = (Math.PI * 2 * i) / n;
      const wing = Math.sin(t) * (Math.exp(Math.cos(t)) - 2 * Math.cos(4 * t));
      const bx = Math.sin(t) * Math.abs(Math.cos(t)) * 3.4 * sc + Math.cos(t) * 0.35 * sc;
      const by = (Math.sin(2 * t) * 1.8 + wing * 0.25) * sc;
      const p = rotate2DPlaneToWorld(bx, by, facingYaw, 0.22);
      emitStar(p.x, p.y, p.z, bx >= 0 ? c0 : c1, 0.54, i);
    }
    emitStar(0, 0, 0, c2, 0.2, 0);
    playFwSoundLayered(dimension, "fcx.fw.burst_crisp", center, { volume: 1.4, pitch: 1.06, maxDistance: 76 });
    return;
  }

  // 24. mega_salute_flash — Bomba de trueno de feria ultrabrillante (titanium salute)
  if (design === "mega_salute_flash") {
    const white = [1.0, 0.99, 0.96];
    spawnColoredParticle(dimension, "fcx:fw_burst_flash", center, white);
    spawnColoredParticle(dimension, "fcx:fw_burst_flash", { x: center.x, y: center.y + 0.6, z: center.z }, c0);
    spawnColoredParticle(dimension, "fcx:fw_shock_ring", center, white);
    const n = countFor(18, 10);
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / Math.max(1, n - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = ga * i;
      emitStar(Math.cos(th) * r * 3.4 * s, y * 3.4 * s, Math.sin(th) * r * 3.4 * s, i % 2 === 0 ? white : c0, 1.15, i);
    }
    playFwSoundLayered(dimension, "fcx.fw.titanium_salute", center, { volume: 1.8, maxDistance: 96 }, true);
    scheduleDistantEcho(dimension, center, 6, 1.0);
    return;
  }

  // 15. tricolor_finale — Bomba gigante de 3 capas (verde-blanco-rojo o prismática)
  const layers = [
    { rad: 1.7 * s, count: countFor(10, 6), col: c0 },
    { rad: 2.9 * s, count: countFor(14, 8), col: c1 },
    { rad: 4.2 * s, count: countFor(18, 10), col: c2 },
  ];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (const ly of layers) {
    for (let i = 0; i < ly.count; i++) {
      const y = 1 - (i / Math.max(1, ly.count - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = ga * i;
      emitStar(Math.cos(th) * r * ly.rad, y * ly.rad, Math.sin(th) * r * ly.rad, ly.col, 0.95, i);
    }
  }
  playFwSoundLayered(dimension, "fcx.fw.boom_deep", center, { volume: 1.7, pitch: 0.94, maxDistance: 86 }, true);
  scheduleDistantEcho(dimension, center, 5, 0.9);
  system.runTimeout(() => {
    playFwSoundLayered(dimension, "fcx.fw.crackle_rain", center, { volume: 1.2, maxDistance: 76 });
  }, 5);
}

function launchCakeShell(dimension, origin, opts) {
  const {
    design = "peony",
    palette = "GOLD_BROCADE",
    height = 24,
    dx = 0,
    dz = 0,
    facingYaw = 0,
    scale = 1.05,
    weight = "medium",
    colorShift = false,
    rainbowAngle = false,
    withMine = false,
    whistle = false,
    serpent = false,
    silentLaunch = false,
  } = opts || {};

  const pal = getPaletteColors(palette);
  const trailColor = pal[0];

  if (withMine) {
    spawnColoredParticle(dimension, "fcx:fw_ground_mine", { x: origin.x, y: origin.y + 0.35, z: origin.z }, pal[1 % pal.length]);
    playFwSoundLayered(dimension, "fcx.fw.mine_whoosh", origin, { volume: 1.15, maxDistance: 44 });
  }
  if (!silentLaunch) {
    playFwSoundLayered(dimension, "fcx.fw.mortar_thump", origin, { volume: 1.1, maxDistance: 44 });
  }
  if (serpent) {
    playFwSoundLayered(dimension, "fcx.fw.screech_serpent", origin, { volume: 1.0, maxDistance: 68 });
  } else if (design === "spiral_helix" || design === "tourbillon_spinner" || whistle) {
    playFwSoundLayered(dimension, "fcx.fw.whistle_rise", origin, { volume: 0.95, maxDistance: 64 });
  }

  // Ascenso proporcionado a la altura (16-22 ligeros -> 6 steps, 22-28 medios -> 8 steps, 28-38 hero -> 10 steps)
  const totalSteps = height >= 29 ? 10 : (height >= 22 ? 8 : 6);
  const isHelix = design === "spiral_helix" || design === "tourbillon_spinner";
  let step = 0;

  const iv = system.runInterval(() => {
    step++;
    const t = step / totalSteps;
    const easeY = 1 - Math.pow(1 - t, 1.65);
    const spiralR = isHelix ? 1.05 * Math.sin(t * Math.PI) : 0;
    const spiralAng = t * Math.PI * 5.0;
    const pos = {
      x: origin.x + dx * t + (isHelix ? Math.cos(spiralAng) * spiralR : 0),
      y: origin.y + height * easeY,
      z: origin.z + dz * t + (isHelix ? Math.sin(spiralAng) * spiralR : 0),
    };
    // En tiros ligeros durante zippers rápidos emitimos estela cada 2 pasos para ahorrar presupuesto
    if (weight !== "light" || step % 2 === 1 || step === totalSteps) {
      spawnColoredParticle(dimension, "fcx:fw_comet_trail", pos, trailColor);
    }
    if (step >= totalSteps) {
      system.clearRun(iv);
      burstFireworkDesign(dimension, pos, design, palette, facingYaw, scale, {
        weight,
        colorShift,
        rainbowAngle,
      });
    }
  }, 2);
}

// 10 Patrones de Trayectoria: I, V, W, FAN_5, FAN_7, Z_SWEEP_FAST (alias Z_SWEEP), CROSS_X, SPIRAL_RING, DOUBLE_WAVE, SALVO_BARRAGE
function countPatternShots(volley) {
  const p = volley.pattern || "I";
  if (p === "I") return 1;
  if (p === "V") return 2;
  if (p === "W") return 3;
  if (p === "FAN_5") return 5;
  if (p === "FAN_7") return 7;
  if (p === "CROSS_X") return volley.count || 2;
  if (p === "Z_SWEEP_FAST" || p === "Z_SWEEP") return volley.count || 10;
  if (p === "SPIRAL_RING") return volley.count || 8;
  if (p === "DOUBLE_WAVE") return volley.count || 8;
  if (p === "SALVO_BARRAGE") return volley.count || 10;
  return 1;
}

function fireCakePattern(dimension, origin, facingYaw, volley, onShotFired) {
  const {
    pattern = "I",
    design = "peony",
    palette = "GOLD_BROCADE",
    height = 24,
    spread = 6.0,
    scale = 1.05,
    weight = "medium",
    colorShift = false,
    rainbowAngle = false,
    withMine = false,
    designs = null,
    palettes = null,
    count = null,
  } = volley;

  const cosY = Math.cos(facingYaw);
  const sinY = Math.sin(facingYaw);
  const sideOffset = (sVal) => ({ dx: sVal * cosY, dz: sVal * sinY });

  const pickDesign = (i) => (Array.isArray(designs) && designs.length ? designs[i % designs.length] : design);
  const pickPalette = (i) => (Array.isArray(palettes) && palettes.length ? palettes[i % palettes.length] : palette);

  const fireOne = (idx, offsetS, hBonus = 0, extra = {}) => {
    const off = extra.dx !== undefined ? { dx: extra.dx, dz: extra.dz } : sideOffset(offsetS);
    const shotHeight = height + hBonus;
    launchCakeShell(dimension, {
      x: origin.x + (extra.ox || 0),
      y: origin.y,
      z: origin.z + (extra.oz || 0),
    }, {
      design: pickDesign(idx),
      palette: pickPalette(idx),
      height: shotHeight,
      dx: off.dx,
      dz: off.dz,
      facingYaw,
      scale,
      weight,
      colorShift,
      rainbowAngle,
      withMine: withMine && (idx === 0 || idx === 3 || idx === 6),
      whistle: Boolean(extra.whistle) || (shotHeight >= 30 && idx === 2),
      serpent: Boolean(extra.serpent),
      silentLaunch: Boolean(extra.silentLaunch),
    });
    if (onShotFired) onShotFired(1);
  };

  if (pattern === "I") {
    fireOne(0, 0, 0);
  } else if (pattern === "V") {
    fireOne(0, -spread * 0.78, 0);
    fireOne(1, spread * 0.78, 0);
  } else if (pattern === "W") {
    fireOne(0, -spread, -1.2);
    fireOne(1, 0, 2.0);
    fireOne(2, spread, -1.2);
  } else if (pattern === "FAN_5") {
    playFwSoundLayered(dimension, "fcx.fw.mine_whoosh", origin, { volume: 1.2, maxDistance: 44 });
    const slots = [-1.0, -0.5, 0, 0.5, 1.0];
    for (let i = 0; i < 5; i++) {
      fireOne(i, slots[i] * spread * 1.35, (1 - Math.abs(slots[i])) * 3.0, {
        whistle: i === 2 && height >= 26,
        silentLaunch: i % 2 === 1,
      });
    }
  } else if (pattern === "FAN_7") {
    playFwSoundLayered(dimension, "fcx.fw.mine_whoosh", origin, { volume: 1.35, maxDistance: 48 }, true);
    const slots = [-1.0, -0.66, -0.33, 0, 0.33, 0.66, 1.0];
    for (let i = 0; i < 7; i++) {
      fireOne(i, slots[i] * spread * 1.55, (1 - Math.abs(slots[i])) * 3.8, {
        whistle: i === 3,
        serpent: i === 0 || i === 6,
        silentLaunch: i % 2 === 1,
      });
    }
  } else if (pattern === "CROSS_X") {
    const n = count || 2;
    const pairs = Math.max(1, Math.floor(n / 2));
    for (let p = 0; p < pairs; p++) {
      system.runTimeout(() => {
        const leftStart = sideOffset(-1.3);
        const rightStart = sideOffset(1.3);
        const leftTarget = sideOffset(spread * 1.05);
        const rightTarget = sideOffset(-spread * 1.05);
        fireOne(p * 2, 0, p * 1.5, { ox: leftStart.dx, oz: leftStart.dz, dx: leftTarget.dx, dz: leftTarget.dz, serpent: p === 0 });
        fireOne(p * 2 + 1, 0, p * 1.5, { ox: rightStart.dx, oz: rightStart.dz, dx: rightTarget.dx, dz: rightTarget.dz, silentLaunch: true });
      }, p * 5);
    }
  } else if (pattern === "Z_SWEEP_FAST" || pattern === "Z_SWEEP") {
    const n = count || 10;
    playFwSoundLayered(dimension, "fcx.fw.zipper_rapid", origin, { volume: 1.25, maxDistance: 48 }, true);
    for (let i = 0; i < n; i++) {
      const half = Math.max(1, Math.floor(n / 2));
      const posFrac = i < half
        ? -1.0 + (2.0 * i) / Math.max(1, half - 1)
        : 1.0 - (2.0 * (i - half)) / Math.max(1, n - half - 1);
      system.runTimeout(() => {
        fireOne(i, posFrac * spread * 1.35, (i % 3) * 1.4, {
          silentLaunch: i > 0,
          whistle: i === 0 || i === half,
        });
      }, i * 2);
    }
  } else if (pattern === "SPIRAL_RING") {
    const n = count || 8;
    playFwSoundLayered(dimension, "fcx.fw.zipper_rapid", origin, { volume: 1.15, maxDistance: 48 });
    for (let i = 0; i < n; i++) {
      const ang = (Math.PI * 2 * i) / n + facingYaw;
      const rad = spread * 1.15;
      system.runTimeout(() => {
        fireOne(i, 0, (i % 2) * 1.6, {
          dx: Math.cos(ang) * rad,
          dz: Math.sin(ang) * rad,
          silentLaunch: i % 2 === 1,
        });
      }, i * 2);
    }
  } else if (pattern === "DOUBLE_WAVE") {
    const n = count || 8;
    const pairs = Math.max(1, Math.floor(n / 2));
    playFwSoundLayered(dimension, "fcx.fw.mine_whoosh", origin, { volume: 1.2, maxDistance: 44 });
    for (let p = 0; p < pairs; p++) {
      const frac = 1.0 - p / Math.max(1, pairs);
      system.runTimeout(() => {
        fireOne(p * 2, -frac * spread * 1.45, p * 1.4, { silentLaunch: p > 0 });
        fireOne(p * 2 + 1, frac * spread * 1.45, p * 1.4, { silentLaunch: true });
      }, p * 3);
    }
  } else if (pattern === "SALVO_BARRAGE") {
    const n = count || 10;
    playFwSoundLayered(dimension, "fcx.fw.mine_whoosh", origin, { volume: 1.4, maxDistance: 56 }, true);
    for (let i = 0; i < n; i++) {
      const ang = (Math.PI * 2 * i) / n + facingYaw;
      const rad = spread * (0.65 + (i % 2) * 0.65);
      system.runTimeout(() => {
        fireOne(i, 0, (i % 3) * 2.4, {
          dx: Math.cos(ang) * rad,
          dz: Math.sin(ang) * rad,
          silentLaunch: i % 3 !== 0,
        });
      }, Math.floor(i / 3) * 2);
    }
  }
}

function buildCakeChoreography(tier) {
  const volleys = [];
  const pushV = (tick, spec) => {
    volleys.push({ tick, ...spec });
    return countPatternShots(spec);
  };

  if (tier === 0) {
    // Nivel 1: Batería Chica — 100 Tiros exactos (~32s)
    // Tanda 1 (24): Apertura rápida Z_SWEEP_FAST + abanicos V/W
    pushV(0,   { pattern: "Z_SWEEP_FAST", count: 10, design: "peony", palettes: ["CRIMSON_GOLD", "GOLD_BROCADE", "EMERALD_GOLD", "LASER_TURQUOISE_WHITE", "ROSA_MEXICANO_ORO"], height: 18, spread: 5.5, scale: 0.90, weight: "light", withMine: true });
    pushV(38,  { pattern: "V", design: "ring", palette: "COBALT_ICE", height: 22, spread: 5.5, scale: 1.0, weight: "medium" });
    pushV(62,  { pattern: "W", design: "chrysanthemum", palette: "CRIMSON_GOLD", height: 23, spread: 6.0, scale: 1.02, weight: "medium" });
    pushV(90,  { pattern: "Z_SWEEP_FAST", count: 9, design: "ring", palette: "PRISMATIC_RAINBOW_9", height: 19, spread: 6.0, scale: 0.88, weight: "light", rainbowAngle: true });
    // Tanda 2 (26): Figuras y color
    pushV(132, { pattern: "V", design: "star_5", palette: "GOLD_BROCADE", height: 24, spread: 5.8, scale: 1.05, weight: "medium" });
    pushV(162, { pattern: "W", design: "saturn_ring", palette: "CYBER_MAGENTA_CYAN", height: 25, spread: 6.2, scale: 1.05, weight: "medium" });
    pushV(194, { pattern: "SPIRAL_RING", count: 8, design: "peony", palette: "AURORA_BOREAL", height: 20, spread: 5.8, scale: 0.88, weight: "light", colorShift: true });
    pushV(232, { pattern: "V", design: "heart", palette: "ROSA_MEXICANO_ORO", height: 25, spread: 5.6, scale: 1.08, weight: "medium" });
    pushV(262, { pattern: "DOUBLE_WAVE", count: 8, design: "strobe_cloud", palette: "PLATINUM_SILVER", height: 21, spread: 6.0, scale: 0.90, weight: "light" });
    pushV(298, { pattern: "W", design: "palm", palette: "SUNSET_CORAL_GOLD", height: 25, spread: 6.2, scale: 1.05, weight: "medium" });
    // Tanda 3 (24): Ritmo acelerado
    pushV(334, { pattern: "Z_SWEEP_FAST", count: 10, design: "peony", palette: "TROPICAL_MANGO_TEAL", height: 20, spread: 6.2, scale: 0.90, weight: "light", colorShift: true });
    pushV(372, { pattern: "CROSS_X", count: 4, design: "double_ring", palettes: ["ELECTRIC_VIOLET_LIME", "FIRE_INFERNO"], height: 25, spread: 6.2, scale: 1.05, weight: "medium" });
    pushV(408, { pattern: "FAN_5", design: "crackle_double", palette: "MEXICO_TRICOLOR", height: 26, spread: 6.5, scale: 1.05, weight: "medium", withMine: true });
    pushV(446, { pattern: "FAN_5", design: "willow", palette: "GOLD_BROCADE", height: 27, spread: 6.8, scale: 1.10, weight: "medium" });
    // Tanda 4 (26): Cierre triple con brocado + salutes
    pushV(484, { pattern: "Z_SWEEP_FAST", count: 10, design: "chrysanthemum", palette: "PRISMATIC_RAINBOW_9", height: 22, spread: 6.8, scale: 0.92, weight: "light", rainbowAngle: true });
    pushV(520, { pattern: "FAN_5", design: "kamuro_curtain", palette: "GOLD_BROCADE", height: 28, spread: 7.0, scale: 1.15, weight: "heavy", withMine: true });
    pushV(552, { pattern: "W", design: "tricolor_finale", palette: "MEXICO_TRICOLOR", height: 29, spread: 6.8, scale: 1.18, weight: "heavy" });
    pushV(574, { pattern: "SALVO_BARRAGE", count: 8, designs: ["kamuro_curtain", "crackle_double", "mega_salute_flash"], palettes: ["GOLD_BROCADE", "CRIMSON_GOLD", "PLATINUM_SILVER"], height: 30, spread: 7.2, scale: 1.18, weight: "heavy", withMine: true });
    return {
      title: "§c§lBatería Chica",
      totalShots: 100,
      ttlMs: 44000,
      event: "fcx:set_tier_0",
      endTick: 630,
      volleys,
    };
  }

  if (tier === 1) {
    // Nivel 2: Batería Mediana — 200 Tiros exactos (~48s)
    // Tanda 1 (40): Zippers arcoíris + apertura
    pushV(0,   { pattern: "Z_SWEEP_FAST", count: 12, design: "peony", palette: "PRISMATIC_RAINBOW_9", height: 19, spread: 6.2, scale: 0.90, weight: "light", rainbowAngle: true, withMine: true });
    pushV(44,  { pattern: "FAN_5", design: "chrysanthemum", palette: "CRIMSON_GOLD", height: 24, spread: 6.5, scale: 1.05, weight: "medium" });
    pushV(82,  { pattern: "DOUBLE_WAVE", count: 10, design: "ring", palette: "CYBER_MAGENTA_CYAN", height: 21, spread: 6.6, scale: 0.92, weight: "light", colorShift: true });
    pushV(124, { pattern: "Z_SWEEP_FAST", count: 13, design: "peony", palette: "AURORA_BOREAL", height: 20, spread: 6.8, scale: 0.90, weight: "light", colorShift: true });
    // Tanda 2 (40): Figuras grandes (star_5, heart, bowtie_butterfly, saturn_ring)
    pushV(172, { pattern: "FAN_5", design: "star_5", palettes: ["GOLD_BROCADE", "CRIMSON_GOLD", "COBALT_ICE"], height: 26, spread: 6.8, scale: 1.12, weight: "medium" });
    pushV(212, { pattern: "W", design: "heart", palette: "ROSA_MEXICANO_ORO", height: 27, spread: 6.4, scale: 1.15, weight: "medium" });
    pushV(248, { pattern: "FAN_5", design: "bowtie_butterfly", palette: "COTTON_CANDY_PASTEL", height: 27, spread: 6.8, scale: 1.15, weight: "medium" });
    pushV(288, { pattern: "FAN_5", design: "saturn_ring", palette: "GALAXY_NEBULA", height: 27, spread: 7.0, scale: 1.15, weight: "medium" });
    pushV(328, { pattern: "SPIRAL_RING", count: 12, design: "strobe_cloud", palette: "PLATINUM_SILVER", height: 22, spread: 6.8, scale: 0.92, weight: "light" });
    pushV(372, { pattern: "CROSS_X", count: 4, design: "double_ring", palettes: ["ELECTRIC_VIOLET_LIME", "TROPICAL_MANGO_TEAL"], height: 26, spread: 6.8, scale: 1.12, weight: "medium" });
    pushV(410, { pattern: "CROSS_X", count: 6, design: "palm", palette: "SUNSET_CORAL_GOLD", height: 26, spread: 7.0, scale: 1.08, weight: "medium" });
    // Tanda 3 (40): Bombas camaleón y espirales
    pushV(454, { pattern: "Z_SWEEP_FAST", count: 14, design: "peony", palette: "ULTRAVIOLET_PINK", height: 21, spread: 7.0, scale: 0.92, weight: "light", colorShift: true });
    pushV(502, { pattern: "SPIRAL_RING", count: 10, design: "spiral_helix", palette: "PRISMATIC_RAINBOW_9", height: 24, spread: 7.0, scale: 1.02, weight: "medium", rainbowAngle: true });
    pushV(546, { pattern: "FAN_5", design: "crossette_split", palette: "ACID_LIME_YELLOW", height: 27, spread: 7.0, scale: 1.12, weight: "medium" });
    pushV(588, { pattern: "DOUBLE_WAVE", count: 11, design: "chrysanthemum", palette: "WINTER_BERRY", height: 23, spread: 7.0, scale: 0.95, weight: "light", colorShift: true });
    // Tanda 4 (40): Cascadas y ritmo
    pushV(634, { pattern: "FAN_5", design: "horsetail_cascade", palette: "ROSE_GOLD_CHAMPAGNE", height: 28, spread: 7.2, scale: 1.15, weight: "medium" });
    pushV(676, { pattern: "Z_SWEEP_FAST", count: 14, design: "crackle_double", palette: "FIRE_INFERNO", height: 22, spread: 7.2, scale: 0.92, weight: "light" });
    pushV(724, { pattern: "FAN_5", design: "crown_diadem", palette: "GOLD_BROCADE", height: 28, spread: 7.0, scale: 1.15, weight: "medium" });
    pushV(764, { pattern: "DOUBLE_WAVE", count: 10, design: "willow", palette: "COPPER_AMBER", height: 26, spread: 7.2, scale: 1.02, weight: "medium" });
    pushV(804, { pattern: "CROSS_X", count: 6, design: "double_break", palette: "CYBER_MAGENTA_CYAN", height: 27, spread: 7.0, scale: 1.12, weight: "heavy" });
    // Tanda 5 (40): Gran cierre con 9 tiros finales
    pushV(848, { pattern: "Z_SWEEP_FAST", count: 14, design: "peony", palette: "MEXICO_TRICOLOR", height: 22, spread: 7.4, scale: 0.94, weight: "light", withMine: true });
    pushV(888, { pattern: "FAN_7", design: "kamuro_curtain", palette: "GOLD_BROCADE", height: 29, spread: 7.6, scale: 1.20, weight: "heavy", withMine: true });
    pushV(918, { pattern: "SALVO_BARRAGE", count: 10, designs: ["tricolor_finale", "crackle_double"], palettes: ["MEXICO_TRICOLOR", "GOLD_BROCADE"], height: 30, spread: 7.6, scale: 1.20, weight: "heavy" });
    pushV(942, { pattern: "SALVO_BARRAGE", count: 9, designs: ["kamuro_curtain", "mega_salute_flash", "tricolor_finale"], palettes: ["GOLD_BROCADE", "PLATINUM_SILVER", "MEXICO_TRICOLOR"], height: 32, spread: 8.0, scale: 1.25, weight: "heavy", withMine: true });
    return {
      title: "§a§lBatería Mediana",
      totalShots: 200,
      ttlMs: 64000,
      event: "fcx:set_tier_1",
      endTick: 995,
      volleys,
    };
  }

  if (tier === 2) {
    // Nivel 3: Batería Grande — 300 Tiros exactos (~65s, 6 Actos)
    // Acto I (50): Minas terrestres + zippers
    pushV(0,    { pattern: "Z_SWEEP_FAST", count: 16, design: "peony", palette: "MEXICO_TRICOLOR", height: 19, spread: 6.8, scale: 0.90, weight: "light", withMine: true });
    pushV(50,   { pattern: "FAN_7", design: "chrysanthemum", palette: "CRIMSON_GOLD", height: 25, spread: 7.2, scale: 1.10, weight: "medium", withMine: true });
    pushV(94,   { pattern: "SPIRAL_RING", count: 12, design: "ring", palette: "PRISMATIC_RAINBOW_9", height: 22, spread: 7.0, scale: 0.95, weight: "light", rainbowAngle: true });
    pushV(140,  { pattern: "Z_SWEEP_FAST", count: 15, design: "peony", palette: "LASER_TURQUOISE_WHITE", height: 20, spread: 7.2, scale: 0.92, weight: "light", colorShift: true });
    // Acto II (50): Crossettes + Tourbillon + Saturno
    pushV(192,  { pattern: "FAN_5", design: "crossette_split", palette: "CYBER_MAGENTA_CYAN", height: 27, spread: 7.4, scale: 1.15, weight: "medium" });
    pushV(240,  { pattern: "FAN_5", design: "tourbillon_spinner", palette: "ELECTRIC_VIOLET_LIME", height: 27, spread: 7.2, scale: 1.15, weight: "medium" });
    pushV(288,  { pattern: "DOUBLE_WAVE", count: 12, design: "peony", palette: "GALAXY_NEBULA", height: 22, spread: 7.4, scale: 0.94, weight: "light", colorShift: true });
    pushV(336,  { pattern: "FAN_5", design: "saturn_ring", palette: "TROPICAL_MANGO_TEAL", height: 28, spread: 7.4, scale: 1.18, weight: "medium" });
    pushV(380,  { pattern: "Z_SWEEP_FAST", count: 15, design: "strobe_cloud", palette: "COBALT_ICE", height: 22, spread: 7.4, scale: 0.94, weight: "light" });
    pushV(430,  { pattern: "CROSS_X", count: 8, design: "spiral_helix", palette: "AURORA_BOREAL", height: 26, spread: 7.4, scale: 1.10, weight: "medium" });
    // Acto III (50): Figuras Navideñas y Clásicas (snowflake, pine_tree, creeper_face, heart, star_5)
    pushV(482,  { pattern: "FAN_5", design: "snowflake", palette: "FROST_DIAMOND", height: 28, spread: 7.4, scale: 1.18, weight: "medium" });
    pushV(528,  { pattern: "FAN_5", design: "pine_tree", palette: "EMERALD_GOLD", height: 28, spread: 7.4, scale: 1.18, weight: "medium" });
    pushV(574,  { pattern: "W", design: "creeper_face", palette: "ACID_LIME_YELLOW", height: 29, spread: 7.0, scale: 1.22, weight: "heavy" });
    pushV(616,  { pattern: "FAN_5", design: "heart", palette: "ROSA_MEXICANO_ORO", height: 28, spread: 7.4, scale: 1.18, weight: "medium" });
    pushV(660,  { pattern: "Z_SWEEP_FAST", count: 16, design: "peony", palette: "CANDY_CANE", height: 21, spread: 7.6, scale: 0.92, weight: "light" });
    pushV(710,  { pattern: "FAN_5", design: "bowtie_butterfly", palette: "COTTON_CANDY_PASTEL", height: 28, spread: 7.4, scale: 1.18, weight: "medium" });
    pushV(754,  { pattern: "SPIRAL_RING", count: 11, design: "star_5", palette: "GOLD_BROCADE", height: 25, spread: 7.4, scale: 1.05, weight: "light" });
    // Acto IV (50): Doble ruptura y camaleón
    pushV(806,  { pattern: "FAN_5", design: "double_break", palette: "ULTRAVIOLET_PINK", height: 28, spread: 7.6, scale: 1.20, weight: "heavy" });
    pushV(856,  { pattern: "Z_SWEEP_FAST", count: 16, design: "ring", palette: "SUNSET_CORAL_GOLD", height: 22, spread: 7.6, scale: 0.94, weight: "light", colorShift: true });
    pushV(904,  { pattern: "DOUBLE_WAVE", count: 12, design: "crackle_double", palette: "FIRE_INFERNO", height: 25, spread: 7.6, scale: 1.02, weight: "medium" });
    pushV(950,  { pattern: "FAN_7", design: "crown_diadem", palette: "GOLD_BROCADE", height: 29, spread: 7.8, scale: 1.20, weight: "heavy" });
    pushV(996,  { pattern: "SALVO_BARRAGE", count: 10, design: "chrysanthemum", palette: "WINTER_BERRY", height: 27, spread: 7.8, scale: 1.10, weight: "medium", colorShift: true });
    // Acto V (45): Falso final + pausa dramática (26 ticks)
    pushV(1042, { pattern: "Z_SWEEP_FAST", count: 15, design: "peony", palette: "PRISMATIC_RAINBOW_9", height: 23, spread: 7.8, scale: 0.95, weight: "light", rainbowAngle: true });
    pushV(1084, { pattern: "FAN_7", design: "horsetail_cascade", palette: "ROSE_GOLD_CHAMPAGNE", height: 29, spread: 8.0, scale: 1.20, weight: "heavy" });
    pushV(1124, { pattern: "SALVO_BARRAGE", count: 11, design: "tricolor_finale", palette: "MEXICO_TRICOLOR", height: 30, spread: 8.0, scale: 1.22, weight: "heavy", withMine: true });
    pushV(1154, { pattern: "SALVO_BARRAGE", count: 12, design: "crackle_double", palette: "GOLD_BROCADE", height: 30, spread: 8.2, scale: 1.20, weight: "heavy" });
    // Acto VI (55): Gran Cierre Kamuro + Salutes
    pushV(1204, { pattern: "Z_SWEEP_FAST", count: 16, design: "peony", palette: "GOLD_BROCADE", height: 24, spread: 8.2, scale: 0.95, weight: "light", withMine: true });
    pushV(1240, { pattern: "FAN_7", design: "kamuro_curtain", palette: "GOLD_BROCADE", height: 31, spread: 8.4, scale: 1.28, weight: "heavy", withMine: true });
    pushV(1268, { pattern: "FAN_7", design: "kamuro_curtain", palette: "PLATINUM_SILVER", height: 32, spread: 8.4, scale: 1.28, weight: "heavy" });
    pushV(1292, { pattern: "SALVO_BARRAGE", count: 13, designs: ["tricolor_finale", "kamuro_curtain"], palettes: ["MEXICO_TRICOLOR", "GOLD_BROCADE"], height: 33, spread: 8.6, scale: 1.30, weight: "heavy", withMine: true });
    pushV(1312, { pattern: "SALVO_BARRAGE", count: 12, designs: ["mega_salute_flash", "kamuro_curtain"], palettes: ["PLATINUM_SILVER", "GOLD_BROCADE"], height: 34, spread: 8.8, scale: 1.32, weight: "heavy", withMine: true });
    return {
      title: "§b§lBatería Grande",
      totalShots: 300,
      ttlMs: 82000,
      event: "fcx:set_tier_2",
      endTick: 1365,
      volleys,
    };
  }

  if (tier === 3) {
    // Nivel 4: Batería Suprema — 500 Tiros exactos (~90s, 6 Actos Cinematográficos, 22+ Diseños)
    const acts = [
      { label: "Acto I · Apertura", tick: 0 },
      { label: "Acto II · Figuras", tick: 300 },
      { label: "Acto III · Neón", tick: 600 },
      { label: "Acto IV · Camaleón", tick: 900 },
      { label: "Acto V · Oro Real", tick: 1200 },
      { label: "Acto VI · Gran Final", tick: 1500 },
    ];
    // Acto I (80)
    pushV(0,    { pattern: "Z_SWEEP_FAST", count: 20, design: "peony", palette: "MEXICO_TRICOLOR", height: 20, spread: 7.4, scale: 0.92, weight: "light", withMine: true });
    pushV(58,   { pattern: "FAN_7", design: "chrysanthemum", palette: "CRIMSON_GOLD", height: 26, spread: 7.8, scale: 1.15, weight: "medium", withMine: true });
    pushV(104,  { pattern: "SPIRAL_RING", count: 16, design: "ring", palette: "PRISMATIC_RAINBOW_9", height: 22, spread: 7.6, scale: 0.95, weight: "light", rainbowAngle: true });
    pushV(154,  { pattern: "DOUBLE_WAVE", count: 14, design: "double_ring", palette: "CYBER_MAGENTA_CYAN", height: 24, spread: 7.8, scale: 1.02, weight: "light", colorShift: true });
    pushV(204,  { pattern: "Z_SWEEP_FAST", count: 16, design: "peony", palette: "GOLD_BROCADE", height: 21, spread: 7.8, scale: 0.92, weight: "light" });
    pushV(254,  { pattern: "FAN_7", design: "palm", palette: "SUNSET_CORAL_GOLD", height: 27, spread: 8.0, scale: 1.18, weight: "medium" });
    // Acto II (80): Galería de Figuras
    pushV(300,  { pattern: "FAN_7", design: "heart", palette: "ROSA_MEXICANO_ORO", height: 28, spread: 8.0, scale: 1.20, weight: "medium" });
    pushV(348,  { pattern: "FAN_7", design: "star_5", palette: "GOLD_BROCADE", height: 29, spread: 8.0, scale: 1.20, weight: "medium" });
    pushV(394,  { pattern: "Z_SWEEP_FAST", count: 18, design: "peony", palette: "COTTON_CANDY_PASTEL", height: 21, spread: 8.0, scale: 0.92, weight: "light" });
    pushV(444,  { pattern: "FAN_7", design: "snowflake", palette: "FROST_DIAMOND", height: 29, spread: 8.0, scale: 1.20, weight: "medium" });
    pushV(490,  { pattern: "FAN_5", design: "creeper_face", palette: "ACID_LIME_YELLOW", height: 30, spread: 7.6, scale: 1.24, weight: "heavy" });
    pushV(532,  { pattern: "FAN_7", design: "pine_tree", palette: "EMERALD_GOLD", height: 29, spread: 8.0, scale: 1.20, weight: "medium" });
    pushV(572,  { pattern: "FAN_7", design: "bowtie_butterfly", palette: "ULTRAVIOLET_PINK", height: 29, spread: 8.0, scale: 1.20, weight: "medium" });
    pushV(600,  { pattern: "Z_SWEEP_FAST", count: 22, design: "peony", palette: "LASER_TURQUOISE_WHITE", height: 21, spread: 8.2, scale: 0.92, weight: "light", colorShift: true });
    // Acto III (85): Crossettes, Tourbillon, Espirales y Saturno
    pushV(656,  { pattern: "FAN_7", design: "crossette_split", palette: "CYBER_MAGENTA_CYAN", height: 28, spread: 8.2, scale: 1.18, weight: "medium" });
    pushV(706,  { pattern: "FAN_7", design: "tourbillon_spinner", palette: "ELECTRIC_VIOLET_LIME", height: 28, spread: 8.2, scale: 1.18, weight: "medium" });
    pushV(756,  { pattern: "SPIRAL_RING", count: 18, design: "spiral_helix", palette: "PRISMATIC_RAINBOW_9", height: 24, spread: 8.2, scale: 0.98, weight: "light", rainbowAngle: true });
    pushV(808,  { pattern: "FAN_7", design: "saturn_ring", palette: "GALAXY_NEBULA", height: 29, spread: 8.2, scale: 1.20, weight: "medium" });
    pushV(852,  { pattern: "CROSS_X", count: 10, design: "strobe_cloud", palette: "COBALT_ICE", height: 26, spread: 8.0, scale: 1.05, weight: "light" });
    pushV(896,  { pattern: "Z_SWEEP_FAST", count: 18, design: "peony", palette: "TROPICAL_MANGO_TEAL", height: 22, spread: 8.2, scale: 0.94, weight: "light", colorShift: true });
    pushV(944,  { pattern: "DOUBLE_WAVE", count: 18, design: "chrysanthemum", palette: "AURORA_BOREAL", height: 25, spread: 8.4, scale: 1.02, weight: "light", colorShift: true });
    // Acto IV (85): Camaleón, Doble Ruptura y Crackle
    pushV(998,  { pattern: "FAN_7", design: "double_break", palette: "FIRE_INFERNO", height: 29, spread: 8.4, scale: 1.22, weight: "heavy" });
    pushV(1050, { pattern: "Z_SWEEP_FAST", count: 20, design: "ring", palette: "WINTER_BERRY", height: 22, spread: 8.4, scale: 0.94, weight: "light", colorShift: true });
    pushV(1102, { pattern: "SPIRAL_RING", count: 18, design: "crackle_double", palette: "CRIMSON_GOLD", height: 25, spread: 8.2, scale: 1.02, weight: "light" });
    pushV(1152, { pattern: "FAN_7", design: "crown_diadem", palette: "GOLD_BROCADE", height: 30, spread: 8.4, scale: 1.24, weight: "heavy" });
    pushV(1196, { pattern: "DOUBLE_WAVE", count: 16, design: "peony", palette: "PRISMATIC_RAINBOW_9", height: 23, spread: 8.4, scale: 0.95, weight: "light", rainbowAngle: true });
    pushV(1246, { pattern: "FAN_7", design: "double_break", palette: "CYBER_MAGENTA_CYAN", height: 30, spread: 8.4, scale: 1.24, weight: "heavy" });
    pushV(1292, { pattern: "SALVO_BARRAGE", count: 10, design: "tricolor_finale", palette: "MEXICO_TRICOLOR", height: 31, spread: 8.4, scale: 1.24, weight: "heavy", withMine: true });
    // Acto V (80): Cortina Imperial de Oro, Plata y Rosa Oro
    pushV(1344, { pattern: "Z_SWEEP_FAST", count: 20, design: "peony", palette: "GOLD_BROCADE", height: 23, spread: 8.4, scale: 0.94, weight: "light", withMine: true });
    pushV(1392, { pattern: "FAN_7", design: "kamuro_curtain", palette: "GOLD_BROCADE", height: 31, spread: 8.6, scale: 1.26, weight: "heavy" });
    pushV(1436, { pattern: "FAN_7", design: "horsetail_cascade", palette: "ROSE_GOLD_CHAMPAGNE", height: 31, spread: 8.6, scale: 1.25, weight: "heavy" });
    pushV(1480, { pattern: "DOUBLE_WAVE", count: 18, design: "willow", palette: "COPPER_AMBER", height: 28, spread: 8.6, scale: 1.08, weight: "medium" });
    pushV(1526, { pattern: "FAN_7", design: "kamuro_curtain", palette: "PLATINUM_SILVER", height: 32, spread: 8.6, scale: 1.28, weight: "heavy" });
    pushV(1568, { pattern: "Z_SWEEP_FAST", count: 21, design: "crackle_double", palette: "PRISMATIC_RAINBOW_9", height: 24, spread: 8.6, scale: 0.95, weight: "light", rainbowAngle: true });
    // Acto VI (90): Gran Final Suprema con Salutes
    pushV(1622, { pattern: "Z_SWEEP_FAST", count: 22, design: "peony", palette: "MEXICO_TRICOLOR", height: 24, spread: 8.8, scale: 0.96, weight: "light", withMine: true });
    pushV(1666, { pattern: "FAN_7", design: "tricolor_finale", palette: "MEXICO_TRICOLOR", height: 32, spread: 8.8, scale: 1.28, weight: "heavy", withMine: true });
    pushV(1698, { pattern: "SALVO_BARRAGE", count: 16, design: "kamuro_curtain", palette: "GOLD_BROCADE", height: 33, spread: 9.0, scale: 1.30, weight: "heavy" });
    pushV(1728, { pattern: "SALVO_BARRAGE", count: 16, designs: ["crackle_double", "tricolor_finale"], palettes: ["GOLD_BROCADE", "PRISMATIC_RAINBOW_9"], height: 33, spread: 9.0, scale: 1.30, weight: "heavy", withMine: true });
    pushV(1756, { pattern: "SALVO_BARRAGE", count: 15, designs: ["kamuro_curtain", "tricolor_finale"], palettes: ["PLATINUM_SILVER", "MEXICO_TRICOLOR"], height: 34, spread: 9.2, scale: 1.32, weight: "heavy" });
    pushV(1780, { pattern: "SALVO_BARRAGE", count: 14, design: "mega_salute_flash", palette: "PLATINUM_SILVER", height: 35, spread: 9.4, scale: 1.36, weight: "heavy", withMine: true });
    return {
      title: "§6§l✦ Batería Suprema ✦",
      totalShots: 500,
      ttlMs: 108000,
      event: "fcx:set_tier_3",
      endTick: 1845,
      announceGlobal: true,
      acts,
      volleys,
    };
  }

  // =========================================================================
  // NIVEL 5 EXCLUSIVO: BATERÍA IMPERIAL — 1,000 TIROS EXACTOS (~2 min 15 s, 8 Actos)
  // =========================================================================
  const impActs = [
    { label: "Acto I",   tick: 0 },
    { label: "Acto II",  tick: 320 },
    { label: "Acto III", tick: 640 },
    { label: "Acto IV",  tick: 980 },
    { label: "Acto V",   tick: 1320 },
    { label: "Acto VI",  tick: 1660 },
    { label: "Acto VII", tick: 2000 },
    { label: "Acto VIII",tick: 2340 },
  ];

  // ACTO I — Apertura de Minas y Barridos (120 tiros exactos: 24+24+20+24+14+14 = 120)
  pushV(0,    { pattern: "Z_SWEEP_FAST", count: 24, design: "peony", palette: "PRISMATIC_RAINBOW_9", height: 19, spread: 8.0, scale: 0.90, weight: "light", rainbowAngle: true, withMine: true });
  pushV(58,   { pattern: "Z_SWEEP_FAST", count: 24, design: "ring", palette: "GOLD_BROCADE", height: 20, spread: 8.2, scale: 0.90, weight: "light", withMine: true });
  pushV(116,  { pattern: "DOUBLE_WAVE",  count: 20, design: "peony", palette: "CRIMSON_GOLD", height: 22, spread: 8.4, scale: 0.92, weight: "light", withMine: true });
  pushV(172,  { pattern: "Z_SWEEP_FAST", count: 24, design: "peony", palette: "AURORA_BOREAL", height: 20, spread: 8.4, scale: 0.92, weight: "light", rainbowAngle: true, withMine: true });
  pushV(230,  { pattern: "FAN_7", design: "chrysanthemum", palette: "GOLD_BROCADE", height: 27, spread: 8.4, scale: 1.18, weight: "medium", withMine: true });
  pushV(274,  { pattern: "FAN_7", design: "chrysanthemum", palette: "CRIMSON_GOLD", height: 28, spread: 8.6, scale: 1.20, weight: "medium", withMine: true });
  pushV(296,  { pattern: "SALVO_BARRAGE", count: 14, design: "peony", palette: "PRISMATIC_RAINBOW_9", height: 24, spread: 8.6, scale: 0.96, weight: "light", rainbowAngle: true });

  // ACTO II — Galería de Figuras Gigantes (100 tiros exactos: 7+7+16+7+7+16+7+7+12+7+7 = 100)
  pushV(320,  { pattern: "FAN_7", design: "heart", palette: "ROSA_MEXICANO_ORO", height: 30, spread: 8.6, scale: 1.24, weight: "medium" });
  pushV(362,  { pattern: "FAN_7", design: "star_5", palette: "GOLD_BROCADE", height: 30, spread: 8.6, scale: 1.24, weight: "medium" });
  pushV(400,  { pattern: "Z_SWEEP_FAST", count: 16, design: "peony", palette: "COTTON_CANDY_PASTEL", height: 21, spread: 8.4, scale: 0.90, weight: "light" });
  pushV(442,  { pattern: "FAN_7", design: "bowtie_butterfly", palette: "ULTRAVIOLET_PINK", height: 30, spread: 8.6, scale: 1.24, weight: "medium" });
  pushV(480,  { pattern: "FAN_7", design: "snowflake", palette: "FROST_DIAMOND", height: 30, spread: 8.6, scale: 1.24, weight: "medium" });
  pushV(518,  { pattern: "SPIRAL_RING", count: 16, design: "ring", palette: "COBALT_ICE", height: 23, spread: 8.4, scale: 0.94, weight: "light" });
  pushV(558,  { pattern: "FAN_7", design: "pine_tree", palette: "EMERALD_GOLD", height: 31, spread: 8.6, scale: 1.24, weight: "medium" });
  pushV(596,  { pattern: "FAN_7", design: "creeper_face", palette: "ACID_LIME_YELLOW", height: 31, spread: 8.4, scale: 1.26, weight: "heavy" });
  pushV(620,  { pattern: "DOUBLE_WAVE", count: 12, design: "star_5", palette: "GOLD_BROCADE", height: 26, spread: 8.6, scale: 1.05, weight: "light" });
  pushV(630,  { pattern: "FAN_7", design: "heart", palette: "CANDY_CANE", height: 31, spread: 8.8, scale: 1.22, weight: "medium" });
  pushV(636,  { pattern: "FAN_7", design: "bowtie_butterfly", palette: "CYBER_MAGENTA_CYAN", height: 32, spread: 8.8, scale: 1.22, weight: "medium" });

  // ACTO III — Tormenta de Crossettes y Espirales Neón (130 tiros exactos: 7+22+7+22+7+22+7+22+14 = 130)
  pushV(640,  { pattern: "FAN_7", design: "crossette_split", palette: "CYBER_MAGENTA_CYAN", height: 29, spread: 8.6, scale: 1.22, weight: "medium" });
  pushV(680,  { pattern: "Z_SWEEP_FAST", count: 22, design: "peony", palette: "ELECTRIC_VIOLET_LIME", height: 21, spread: 8.6, scale: 0.92, weight: "light" });
  pushV(726,  { pattern: "FAN_7", design: "tourbillon_spinner", palette: "LASER_TURQUOISE_WHITE", height: 29, spread: 8.6, scale: 1.22, weight: "medium" });
  pushV(768,  { pattern: "SPIRAL_RING", count: 22, design: "spiral_helix", palette: "PRISMATIC_RAINBOW_9", height: 24, spread: 8.6, scale: 0.98, weight: "light", rainbowAngle: true });
  pushV(816,  { pattern: "FAN_7", design: "saturn_ring", palette: "GALAXY_NEBULA", height: 30, spread: 8.8, scale: 1.24, weight: "medium" });
  pushV(856,  { pattern: "Z_SWEEP_FAST", count: 22, design: "ring", palette: "ACID_LIME_YELLOW", height: 22, spread: 8.8, scale: 0.92, weight: "light" });
  pushV(902,  { pattern: "FAN_7", design: "crossette_split", palette: "ULTRAVIOLET_PINK", height: 30, spread: 8.8, scale: 1.24, weight: "medium" });
  pushV(942,  { pattern: "DOUBLE_WAVE", count: 22, design: "spiral_helix", palette: "CYBER_MAGENTA_CYAN", height: 25, spread: 8.8, scale: 0.98, weight: "light" });
  pushV(966,  { pattern: "SALVO_BARRAGE", count: 14, designs: ["saturn_ring", "tourbillon_spinner"], palettes: ["GALAXY_NEBULA", "LASER_TURQUOISE_WHITE"], height: 31, spread: 9.0, scale: 1.22, weight: "heavy" });

  // ACTO IV — Danza de Colores Camaleón (130 tiros exactos: 24+20+24+20+24+18 = 130)
  pushV(980,  { pattern: "SPIRAL_RING", count: 24, design: "peony", palette: "TROPICAL_MANGO_TEAL", height: 23, spread: 8.6, scale: 0.96, weight: "light", colorShift: true });
  pushV(1036, { pattern: "DOUBLE_WAVE", count: 20, design: "chrysanthemum", palette: "AURORA_BOREAL", height: 26, spread: 8.8, scale: 1.05, weight: "light", colorShift: true });
  pushV(1092, { pattern: "Z_SWEEP_FAST", count: 24, design: "ring", palette: "SUNSET_CORAL_GOLD", height: 22, spread: 8.8, scale: 0.94, weight: "light", colorShift: true });
  pushV(1148, { pattern: "SPIRAL_RING", count: 20, design: "double_ring", palette: "WINTER_BERRY", height: 26, spread: 8.8, scale: 1.06, weight: "light", colorShift: true });
  pushV(1204, { pattern: "DOUBLE_WAVE", count: 24, design: "peony", palette: "PRISMATIC_RAINBOW_9", height: 24, spread: 9.0, scale: 0.96, weight: "light", colorShift: true, rainbowAngle: true });
  pushV(1264, { pattern: "SALVO_BARRAGE", count: 18, design: "chrysanthemum", palette: "CYBER_MAGENTA_CYAN", height: 31, spread: 9.0, scale: 1.22, weight: "heavy", colorShift: true });

  // ACTO V — Noche Mexicana Tricolor (120 tiros exactos: 24+7+20+7+22+7+19+14 = 120)
  pushV(1320, { pattern: "Z_SWEEP_FAST", count: 24, design: "peony", palette: "MEXICO_TRICOLOR", height: 21, spread: 8.8, scale: 0.94, weight: "light", withMine: true });
  pushV(1372, { pattern: "FAN_7", design: "tricolor_finale", palette: "MEXICO_TRICOLOR", height: 31, spread: 8.8, scale: 1.26, weight: "heavy", withMine: true });
  pushV(1414, { pattern: "DOUBLE_WAVE", count: 20, design: "crackle_double", palette: "ROSA_MEXICANO_ORO", height: 25, spread: 8.8, scale: 1.00, weight: "light" });
  pushV(1464, { pattern: "FAN_7", design: "crown_diadem", palette: "GOLD_BROCADE", height: 32, spread: 9.0, scale: 1.28, weight: "heavy" });
  pushV(1506, { pattern: "Z_SWEEP_FAST", count: 22, design: "peony", palette: "MEXICO_TRICOLOR", height: 22, spread: 9.0, scale: 0.95, weight: "light", withMine: true });
  pushV(1554, { pattern: "FAN_7", design: "tricolor_finale", palette: "MEXICO_TRICOLOR", height: 32, spread: 9.0, scale: 1.28, weight: "heavy", withMine: true });
  pushV(1596, { pattern: "SPIRAL_RING", count: 19, design: "crackle_double", palette: "CRIMSON_GOLD", height: 26, spread: 8.8, scale: 1.02, weight: "light" });
  pushV(1636, { pattern: "SALVO_BARRAGE", count: 14, designs: ["tricolor_finale", "crown_diadem"], palettes: ["MEXICO_TRICOLOR", "GOLD_BROCADE"], height: 33, spread: 9.2, scale: 1.30, weight: "heavy", withMine: true });

  // ACTO VI — Cascada Imperial de Oro y Plata (120 tiros exactos: 24+7+20+7+22+7+19+14 = 120)
  pushV(1660, { pattern: "Z_SWEEP_FAST", count: 24, design: "peony", palette: "GOLD_BROCADE", height: 22, spread: 8.8, scale: 0.94, weight: "light", withMine: true });
  pushV(1712, { pattern: "FAN_7", design: "kamuro_curtain", palette: "GOLD_BROCADE", height: 32, spread: 9.0, scale: 1.30, weight: "heavy" });
  pushV(1756, { pattern: "DOUBLE_WAVE", count: 20, design: "willow", palette: "PLATINUM_SILVER", height: 28, spread: 9.0, scale: 1.06, weight: "light" });
  pushV(1806, { pattern: "FAN_7", design: "horsetail_cascade", palette: "ROSE_GOLD_CHAMPAGNE", height: 32, spread: 9.0, scale: 1.28, weight: "heavy" });
  pushV(1850, { pattern: "SPIRAL_RING", count: 22, design: "willow", palette: "COPPER_AMBER", height: 27, spread: 9.0, scale: 1.04, weight: "light" });
  pushV(1898, { pattern: "FAN_7", design: "kamuro_curtain", palette: "PLATINUM_SILVER", height: 33, spread: 9.2, scale: 1.32, weight: "heavy" });
  pushV(1940, { pattern: "Z_SWEEP_FAST", count: 19, design: "horsetail_cascade", palette: "GOLD_BROCADE", height: 25, spread: 9.0, scale: 1.00, weight: "light" });
  pushV(1976, { pattern: "SALVO_BARRAGE", count: 14, design: "kamuro_curtain", palette: "GOLD_BROCADE", height: 34, spread: 9.4, scale: 1.34, weight: "heavy", withMine: true });

  // ACTO VII — Falso Final de Doble Ruptura + Pausa Dramática de 1.8s (36 ticks) (110 tiros exactos: 7+24+7+22+7+21+22 = 110)
  pushV(2000, { pattern: "FAN_7", design: "double_break", palette: "FIRE_INFERNO", height: 30, spread: 8.8, scale: 1.26, weight: "heavy" });
  pushV(2044, { pattern: "Z_SWEEP_FAST", count: 24, design: "strobe_cloud", palette: "PLATINUM_SILVER", height: 23, spread: 9.0, scale: 0.96, weight: "light" });
  pushV(2094, { pattern: "FAN_7", design: "double_break", palette: "CYBER_MAGENTA_CYAN", height: 31, spread: 9.0, scale: 1.26, weight: "heavy" });
  pushV(2138, { pattern: "DOUBLE_WAVE", count: 22, design: "strobe_cloud", palette: "FROST_DIAMOND", height: 25, spread: 9.0, scale: 0.98, weight: "light" });
  pushV(2186, { pattern: "FAN_7", design: "double_break", palette: "GOLD_BROCADE", height: 32, spread: 9.2, scale: 1.28, weight: "heavy" });
  pushV(2230, { pattern: "Z_SWEEP_FAST", count: 21, design: "crackle_double", palette: "PRISMATIC_RAINBOW_9", height: 25, spread: 9.2, scale: 0.98, weight: "light", rainbowAngle: true });
  pushV(2274, { pattern: "SALVO_BARRAGE", count: 22, designs: ["double_break", "strobe_cloud", "crackle_double"], palettes: ["GOLD_BROCADE", "PLATINUM_SILVER", "CRIMSON_GOLD"], height: 33, spread: 9.4, scale: 1.30, weight: "heavy", withMine: true });
  // Pausa dramática silenciosa de 36 ticks (1.8s) entre tick 2304 y 2340

  // ACTO VIII — Gran Final Apoteósico (170 tiros exactos: 26+24+24+24+20+20+20+12 = 170)
  pushV(2340, { pattern: "Z_SWEEP_FAST", count: 26, design: "peony", palette: "PRISMATIC_RAINBOW_9", height: 23, spread: 9.2, scale: 0.96, weight: "light", rainbowAngle: true, withMine: true });
  pushV(2384, { pattern: "Z_SWEEP_FAST", count: 24, design: "crackle_double", palette: "MEXICO_TRICOLOR", height: 25, spread: 9.4, scale: 0.98, weight: "light", withMine: true });
  pushV(2426, { pattern: "DOUBLE_WAVE", count: 24, design: "kamuro_curtain", palette: "GOLD_BROCADE", height: 30, spread: 9.4, scale: 1.15, weight: "medium", withMine: true });
  pushV(2466, { pattern: "SPIRAL_RING", count: 24, design: "tricolor_finale", palette: "MEXICO_TRICOLOR", height: 31, spread: 9.6, scale: 1.18, weight: "medium", withMine: true });
  pushV(2504, { pattern: "SALVO_BARRAGE", count: 20, design: "kamuro_curtain", palette: "GOLD_BROCADE", height: 33, spread: 9.6, scale: 1.32, weight: "heavy", withMine: true });
  pushV(2536, { pattern: "SALVO_BARRAGE", count: 20, designs: ["tricolor_finale", "crackle_double"], palettes: ["PRISMATIC_RAINBOW_9", "GOLD_BROCADE"], height: 34, spread: 9.8, scale: 1.34, weight: "heavy", rainbowAngle: true, withMine: true });
  pushV(2566, { pattern: "SALVO_BARRAGE", count: 20, designs: ["kamuro_curtain", "crown_diadem"], palettes: ["GOLD_BROCADE", "PLATINUM_SILVER"], height: 35, spread: 10.0, scale: 1.36, weight: "heavy", withMine: true });
  // 12 mega_salute_flash apoteósicos retumbando en todo el cielo
  pushV(2596, { pattern: "SALVO_BARRAGE", count: 12, design: "mega_salute_flash", palette: "PLATINUM_SILVER", height: 37, spread: 10.2, scale: 1.45, weight: "heavy", withMine: true });

  return {
    title: "§6§l★ BATERÍA IMPERIAL ★",
    totalShots: 1000,
    ttlMs: 155000,
    event: "fcx:set_tier_4",
    endTick: 2660,
    announceGlobal: true,
    isImperial: true,
    acts: impActs,
    volleys,
  };
}

function playSupremeFanfare(dimension, center, isImperial = false) {
  const notes = isImperial
    ? [
        { tick: 0, pitch: 1.0 },
        { tick: 4, pitch: 1.25 },
        { tick: 8, pitch: 1.5 },
        { tick: 12, pitch: 1.68 },
        { tick: 16, pitch: 2.0 },
        { tick: 22, pitch: 1.5 },
        { tick: 28, pitch: 2.0 },
      ]
    : [
        { tick: 0, pitch: 1.0 },
        { tick: 4, pitch: 1.189 },
        { tick: 8, pitch: 1.498 },
        { tick: 13, pitch: 1.782 },
        { tick: 18, pitch: 2.0 },
      ];
  const dist = isImperial ? 80 : 56;
  for (const n of notes) {
    system.runTimeout(() => {
      playSoundAtLocation(dimension, "note.bell", center, { volume: 1.8, pitch: n.pitch, maxDistance: dist });
      playSoundAtLocation(dimension, "note.chime", center, { volume: 1.5, pitch: n.pitch, maxDistance: dist });
    }, n.tick);
  }
}

function runFireworkCakeSequence(dimension, groundLoc, tier, ownerName, facingYaw = 0) {
  const plan = buildCakeChoreography(tier);
  let ent = null;
  try {
    ent = dimension.spawnEntity(ENTITY_FIREWORK_CAKE, groundLoc);
    ent.triggerEvent(plan.event);
  } catch (e) {
    return false;
  }

  const cakeId = `cake_${nextFireworkSeq++}`;
  activeCakes.set(cakeId, {
    entityId: ent.id,
    startedAt: Date.now(),
    ttlMs: plan.ttlMs,
    isImperial: Boolean(plan.isImperial),
  });

  const baseLoc = { x: groundLoc.x, y: groundLoc.y + (tier === 4 ? 1.15 : 0.85), z: groundLoc.z };
  playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", groundLoc, { volume: 1.1, pitch: fwPitch(1.0), maxDistance: 28 });

  if (plan.announceGlobal) {
    try {
      const bx = Math.floor(groundLoc.x);
      const by = Math.floor(groundLoc.y);
      const bz = Math.floor(groundLoc.z);
      if (plan.isImperial) {
        world.sendMessage(
          `${PREFIX} §6§l★ ¡ESPECTÁCULO IMPERIAL EXCLUSIVO (1,000 TIROS)! ★\n§e${ownerName || "Un jugador"} §fencendió la §4§lBatería Imperial de 1,000 Tiros §fen §b(${bx}, ${by}, ${bz})§f. §6¡8 actos épicos en el cielo!`
        );
        playSupremeFanfare(dimension, baseLoc, true);
      } else {
        world.sendMessage(
          `${PREFIX} §6§l★ ¡GRAN ESPECTÁCULO PIROTÉCNICO! §f${ownerName || "Un jugador"} §eencendió una §6§lBatería Suprema (500 Tiros) §een §b(${bx}, ${by}, ${bz})§e. ¡Miren al cielo!`
        );
      }
    } catch (e) {}
  }

  let shotsFired = 0;
  let currentActLabel = plan.acts?.[0]?.label || "";
  let lastTagUpdateTick = -10;
  let cleaned = false;

  const updateCakeTag = (force = false) => {
    const ct = system.currentTick;
    if (!force && ct - lastTagUpdateTick < 3) return;
    lastTagUpdateTick = ct;
    try {
      if (!ent || !Boolean(ent.isValid)) return;
      if (plan.isImperial) {
        ent.nameTag = `${plan.title}\n§eTiros: §f${shotsFired}§7/§61000 §8• §b${currentActLabel}`;
      } else if (currentActLabel) {
        ent.nameTag = `${plan.title} §f[${shotsFired}/${plan.totalShots}] §8• §b${currentActLabel}`;
      } else {
        ent.nameTag = `${plan.title} §f[${shotsFired}/${plan.totalShots}]`;
      }
    } catch (e) {}
  };

  const cleanupCake = () => {
    if (cleaned) return;
    cleaned = true;
    try {
      if (ent && Boolean(ent.isValid)) ent.remove();
    } catch (e) {}
    activeCakes.delete(cakeId);
  };

  try { ent.nameTag = `${plan.title} §e[Mecha: 2s]`; } catch (e) {}
  spawnColoredParticle(dimension, "fcx:fw_comet_trail", baseLoc, [1.0, 0.84, 0.24]);

  system.runTimeout(() => {
    if (cleaned || !ent || !Boolean(ent.isValid)) { cleanupCake(); return; }
    try { ent.nameTag = `${plan.title} §c[Mecha: 1s]`; } catch (e) {}
    playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", baseLoc, { volume: 0.95, pitch: fwPitch(1.1), maxDistance: 28 });
    spawnColoredParticle(dimension, "fcx:fw_comet_trail", baseLoc, [1.0, 0.50, 0.14]);
  }, 20);

  system.runTimeout(() => {
    if (cleaned || !ent || !Boolean(ent.isValid)) { cleanupCake(); return; }
    try {
      ent.triggerEvent("fcx:start_firing");
    } catch (e) {}
    updateCakeTag(true);

    if (Array.isArray(plan.acts)) {
      for (const act of plan.acts) {
        system.runTimeout(() => {
          if (cleaned) return;
          currentActLabel = act.label;
          updateCakeTag(true);
        }, act.tick);
      }
    }

    for (const volley of plan.volleys) {
      system.runTimeout(() => {
        if (cleaned) return;
        if (!ent || !Boolean(ent.isValid)) { cleanupCake(); return; }
        let curOrigin = baseLoc;
        try {
          const el = ent.location;
          curOrigin = { x: el.x, y: el.y + (tier === 4 ? 1.15 : 0.85), z: el.z };
        } catch (e) {
          cleanupCake();
          return;
        }
        fireCakePattern(dimension, curOrigin, facingYaw, volley, (inc) => {
          shotsFired = Math.min(plan.totalShots, shotsFired + inc);
          updateCakeTag(shotsFired >= plan.totalShots);
        });
      }, volley.tick);
    }

    if (tier === 3 || tier === 4) {
      system.runTimeout(() => {
        if (!cleaned) playSupremeFanfare(dimension, baseLoc, tier === 4);
      }, plan.endTick - 40);
    }

    system.runTimeout(() => {
      try {
        if (ent && Boolean(ent.isValid)) {
          ent.triggerEvent("fcx:stop_firing");
          ent.nameTag = `${plan.title} §a[Completado · ${plan.totalShots} Tiros]`;
        }
      } catch (e) {}
      system.runTimeout(cleanupCake, 18);
    }, plan.endTick);
  }, 40);

  return true;
}

// =========================================================================
// 5B-3. GRAN FERIA PIROTÉCNICA MEXICANA — 16 PIROTECNIAS REALES (FASE 9B v1.9.0)
// =========================================================================

const HAND_MORTAR_MODES = [
  { design: "heart", palette: "RED_GOLD", label: "§cCorazón" },
  { design: "star_5", palette: "GOLD_WHITE", label: "§eEstrella" },
  { design: "snowflake", palette: "ICE_CYAN", label: "§bCopo de Nieve" },
  { design: "creeper_face", palette: "EMERALD_LIME", label: "§aCara de Creeper" },
  { design: "pine_tree", palette: "EMERALD_LIME", label: "§2Pino Navideño" },
  { design: "tricolor_finale", palette: "MEXICO_TRICOLOR", label: "§aBo§fmba §cTricolor" },
];

const SMOKE_BOMB_COLORS = [
  [0.98, 0.16, 0.22], // Rojo
  [0.12, 0.88, 0.38], // Verde esmeralda
  [0.18, 0.88, 1.00], // Cian
  [0.96, 0.22, 0.78], // Magenta
  [1.00, 0.84, 0.20], // Dorado
  [1.00, 0.48, 0.12], // Naranja
];

const NON_SOLID_IDS_9B = new Set([
  "minecraft:air",
  "minecraft:cave_air",
  "minecraft:void_air",
  "minecraft:water",
  "minecraft:flowing_water",
  "minecraft:lava",
  "minecraft:flowing_lava",
  "minecraft:tallgrass",
  "minecraft:short_grass",
  "minecraft:snow_layer",
  "minecraft:vine",
  "minecraft:deadbush",
  "minecraft:fern",
]);

const HAZARD_LIQUID_IDS_9B = new Set([
  "minecraft:water",
  "minecraft:flowing_water",
  "minecraft:lava",
  "minecraft:flowing_lava",
  "minecraft:fire",
  "minecraft:soul_fire",
  "minecraft:campfire",
  "minecraft:soul_campfire",
  "minecraft:magma",
  "minecraft:cactus",
]);

function isBlockSolid9B(dimension, x, y, z) {
  try {
    const b = dimension.getBlock({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) });
    if (!b) return false;
    if (b.isAir || b.isLiquid) return false;
    return !NON_SOLID_IDS_9B.has(b.typeId);
  } catch (e) {
    return false;
  }
}

function isHazardBlock9B(dimension, x, y, z) {
  try {
    const b = dimension.getBlock({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) });
    if (!b) return true;
    return Boolean(b.isLiquid) || HAZARD_LIQUID_IDS_9B.has(b.typeId);
  } catch (e) {
    return true;
  }
}

function spawnFeriaProp(dimension, loc, variantIdx, active = false) {
  const ent = dimension.spawnEntity(ENTITY_FIREWORK_FERIA, loc);
  if (ent && Boolean(ent.isValid)) {
    try { ent.triggerEvent(`fcx:set_v${variantIdx}`); } catch (e) {}
    if (active) {
      try { ent.triggerEvent("fcx:set_active"); } catch (e) {}
    }
  }
  return ent;
}

function safeTeleport9B(ent, loc, facingYawRad = null) {
  try {
    if (!ent || !Boolean(ent.isValid)) return false;
    if (facingYawRad !== null) {
      const yawDeg = (facingYawRad * 180) / Math.PI;
      ent.teleport(loc, { rotation: { x: 0, y: yawDeg } });
    } else {
      ent.teleport(loc);
    }
    return true;
  } catch (e) {
    return false;
  }
}

function applyCosmeticNudge9B(dimension, center, radius = 3.0, horiz = 0.52, vert = 0.28) {
  try {
    const players = dimension.getPlayers({ location: center, maxDistance: radius });
    for (const p of players) {
      if (!isValidPlayer(p)) continue;
      let gm = null;
      try { gm = p.getGameMode(); } catch (e) {}
      if (gm === GameMode.Creative || gm === GameMode.Spectator || gm === "creative" || gm === "spectator") continue;
      const dx = p.location.x - center.x;
      const dz = p.location.z - center.z;
      const len = Math.max(0.15, Math.hypot(dx, dz));
      if (typeof p.applyKnockback === "function") {
        try {
          p.applyKnockback({ x: (dx / len) * horiz, z: (dz / len) * horiz }, vert);
        } catch (e) {}
      }
    }
  } catch (e) {}
}

function getRightHandOrigin9B(player) {
  const loc = player.location;
  const view = player.getViewDirection();
  const rx = -view.z;
  const rz = view.x;
  const rLen = Math.max(0.001, Math.hypot(rx, rz));
  return {
    origin: {
      x: loc.x + view.x * 0.85 + (rx / rLen) * 0.34,
      y: loc.y + (player.isSneaking ? 1.15 : 1.42) + view.y * 0.45,
      z: loc.z + view.z * 0.85 + (rz / rLen) * 0.34,
    },
    view,
  };
}

function consumeAmmoForHandMortar(player) {
  let gm = null;
  try { gm = player.getGameMode(); } catch (e) {}
  if (gm === GameMode.Creative || gm === "creative") return true;
  try {
    const inv = player.getComponent("minecraft:inventory")?.container;
    if (!inv) return false;
    for (let i = 0; i < inv.size; i++) {
      const it = inv.getItem(i);
      if (!it) continue;
      if (it.typeId === "minecraft:gunpowder" || it.typeId === "minecraft:firework_rocket") {
        if (it.amount > 1) {
          it.amount -= 1;
          inv.setItem(i, it);
        } else {
          inv.setItem(i, undefined);
        }
        return true;
      }
    }
  } catch (e) {}
  return false;
}

// 1. Brujitas / Tronadores — impacto instantáneo
function runBrujita9B(player) {
  const dimension = player.dimension;
  const { origin, view } = getThrowOriginAndDir(player);
  const id = `th9b_${nextFireworkSeq++}`;
  activeThrowables9B.set(id, { entityId: null, startedAt: Date.now(), ttlMs: 4000 });
  playSoundAtLocation(dimension, "random.bow", origin, { volume: 0.55, pitch: 1.45, maxDistance: 14 });

  let x = origin.x;
  let y = origin.y;
  let z = origin.z;
  let vx = view.x * 0.78;
  let vy = view.y * 0.78 + 0.16;
  let vz = view.z * 0.78;
  let step = 0;

  const popAt = (px, py, pz) => {
    const pos = { x: px, y: py + 0.12, z: pz };
    playSoundAtLocation(dimension, "fcx.fw.snap_pop", pos, { volume: 1.0, pitch: Number((0.95 + Math.random() * 0.35).toFixed(3)), maxDistance: 24 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      spawnColoredParticle(dimension, "fcx:fw_point_star", pos, [1.0, 0.98, 0.92], { vx: Math.cos(a) * 1.6, vy: 1.2 + Math.random() * 1.0, vz: Math.sin(a) * 1.6 });
    }
    spawnColoredParticle(dimension, "fcx:fw_color_smoke", pos, [0.92, 0.92, 0.94]);
    spawnColoredParticle(dimension, "fcx:fw_color_smoke", { x: px, y: py + 0.25, z: pz }, [0.85, 0.85, 0.88]);
    activeThrowables9B.delete(id);
  };

  const iv = system.runInterval(() => {
    step++;
    const nx = x + vx;
    const ny = y + vy;
    const nz = z + vz;
    vy -= 0.075;
    if (isBlockSolid9B(dimension, nx, ny, nz) || step >= 28) {
      system.clearRun(iv);
      popAt(x, y, z);
      return;
    }
    x = nx; y = ny; z = nz;
    if (step % 2 === 0) {
      spawnColoredParticle(dimension, "fcx:fw_comet_trail", { x, y, z }, [1.0, 0.96, 0.85]);
    }
  }, 1);
  return true;
}

// 2. Huevo de Codorniz — 1 rebote corto + 1.2s lluvia crepitante dorada
function runHuevoCodorniz9B(player) {
  const dimension = player.dimension;
  const { origin, view } = getThrowOriginAndDir(player);
  let ent = null;
  try { ent = spawnFeriaProp(dimension, origin, 5, true); } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;

  const id = `th9b_${nextFireworkSeq++}`;
  activeThrowables9B.set(id, { entityId: ent.id, startedAt: Date.now(), ttlMs: 8000 });
  playSoundAtLocation(dimension, "random.bow", origin, { volume: 0.7, pitch: 1.25, maxDistance: 18 });

  let x = origin.x, y = origin.y, z = origin.z;
  let vx = view.x * 0.68, vy = view.y * 0.68 + 0.22, vz = view.z * 0.68;
  let bounces = 0;
  let phase = "fly";
  let timer = 0;

  const finish = () => {
    try { if (ent && Boolean(ent.isValid)) ent.remove(); } catch (e) {}
    activeThrowables9B.delete(id);
  };

  const iv = system.runInterval(() => {
    if (!ent || !Boolean(ent.isValid)) { system.clearRun(iv); finish(); return; }
    timer++;
    if (phase === "fly") {
      const nx = x + vx, ny = y + vy, nz = z + vz;
      vy -= 0.068;
      if (isBlockSolid9B(dimension, nx, y, z)) vx = -vx * 0.45;
      else x = nx;
      if (isBlockSolid9B(dimension, x, y, nz)) vz = -vz * 0.45;
      else z = nz;
      if (isBlockSolid9B(dimension, x, ny - 0.1, z) && vy < 0) {
        y = Math.floor(ny - 0.1) + 1.02;
        if (bounces === 0) {
          bounces = 1;
          vy = Math.abs(vy) * 0.42;
          vx *= 0.55;
          vz *= 0.55;
          playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", { x, y, z }, { volume: 0.7, pitch: fwPitch(1.2), maxDistance: 20 });
        } else {
          phase = "crackle";
          timer = 0;
          playSoundAtLocation(dimension, "fcx.fw.crackle_rain", { x, y, z }, { volume: 1.1, pitch: fwPitch(1.08), maxDistance: 36 });
        }
      } else {
        y = ny;
      }
      safeTeleport9B(ent, { x, y, z });
      spawnColoredParticle(dimension, "fcx:fw_comet_trail", { x, y: y + 0.35, z }, [1.0, 0.86, 0.30]);
      if (timer >= 42) {
        phase = "crackle";
        timer = 0;
        playSoundAtLocation(dimension, "fcx.fw.crackle_rain", { x, y, z }, { volume: 1.1, pitch: fwPitch(1.08), maxDistance: 36 });
      }
    } else {
      // 1.2s (12 steps * 2 ticks = 24 ticks)
      if (timer % 2 === 0) {
        for (let k = 0; k < 2; k++) {
          const popLoc = {
            x: x + (Math.random() - 0.5) * 1.8,
            y: y + 0.3 + Math.random() * 1.4,
            z: z + (Math.random() - 0.5) * 1.8,
          };
          spawnColoredParticle(dimension, "fcx:fw_crackle_pop", popLoc, k === 0 ? [1.0, 0.84, 0.22] : [1.0, 0.96, 0.76]);
        }
      }
      if (timer >= 24) {
        system.clearRun(iv);
        finish();
      }
    }
  }, 1);
  return true;
}

// 3. Bomba de Humo de Colores — rebota/rueda 1s + 5.0s nube RGB densa
function runBombaHumo9B(player) {
  const dimension = player.dimension;
  const { origin, view } = getThrowOriginAndDir(player);
  let ent = null;
  try { ent = spawnFeriaProp(dimension, origin, 6, true); } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;

  const id = `th9b_${nextFireworkSeq++}`;
  activeThrowables9B.set(id, { entityId: ent.id, startedAt: Date.now(), ttlMs: 12000 });
  const smokeRgb = SMOKE_BOMB_COLORS[Math.floor(Math.random() * SMOKE_BOMB_COLORS.length)];
  playSoundAtLocation(dimension, "random.bow", origin, { volume: 0.72, pitch: 1.1, maxDistance: 18 });

  let x = origin.x, y = origin.y, z = origin.z;
  let vx = view.x * 0.62, vy = view.y * 0.62 + 0.20, vz = view.z * 0.62;
  let phase = "fly";
  let timer = 0;

  const finish = () => {
    try { if (ent && Boolean(ent.isValid)) ent.remove(); } catch (e) {}
    activeThrowables9B.delete(id);
  };

  const iv = system.runInterval(() => {
    if (!ent || !Boolean(ent.isValid)) { system.clearRun(iv); finish(); return; }
    timer++;
    if (phase === "fly") {
      const nx = x + vx, ny = y + vy, nz = z + vz;
      vy -= 0.068;
      if (isBlockSolid9B(dimension, nx, y, z)) vx = -vx * 0.4; else x = nx;
      if (isBlockSolid9B(dimension, x, y, nz)) vz = -vz * 0.4; else z = nz;
      if (isBlockSolid9B(dimension, x, ny - 0.1, z) && vy < 0) {
        y = Math.floor(ny - 0.1) + 1.02;
        vy = Math.abs(vy) > 0.14 ? Math.abs(vy) * 0.35 : 0;
        vx *= 0.68;
        vz *= 0.68;
      } else {
        y = ny;
      }
      safeTeleport9B(ent, { x, y, z });
      if (timer >= 20 && Math.hypot(vx, vz) < 0.08) {
        phase = "smoke";
        timer = 0;
        playSoundAtLocation(dimension, "fcx.fw.fountain_hiss", { x, y, z }, { volume: 0.68, pitch: fwPitch(0.95), maxDistance: 26 });
      } else if (timer >= 36) {
        phase = "smoke";
        timer = 0;
        playSoundAtLocation(dimension, "fcx.fw.fountain_hiss", { x, y, z }, { volume: 0.68, pitch: fwPitch(0.95), maxDistance: 26 });
      }
    } else {
      // 5.0s = 100 ticks
      if (timer % 3 === 0) {
        for (let k = 0; k < 2; k++) {
          spawnColoredParticle(dimension, "fcx:fw_color_smoke", {
            x: x + (Math.random() - 0.5) * 1.1,
            y: y + 0.35 + Math.random() * 0.5,
            z: z + (Math.random() - 0.5) * 1.1,
          }, smokeRgb);
        }
      }
      if (timer === 36 || timer === 72) {
        playSoundAtLocation(dimension, "fcx.fw.fountain_hiss", { x, y, z }, { volume: 0.62, pitch: fwPitch(0.92), maxDistance: 26 });
      }
      if (timer >= 100) {
        system.clearRun(iv);
        finish();
      }
    }
  }, 1);
  return true;
}

// 4. Buscapiés / Ratón Loco — 3.5s zigzagueando a ras de suelo + pop final
function runBuscapies9B(player) {
  const dimension = player.dimension;
  const { origin, view } = getThrowOriginAndDir(player);
  let ent = null;
  try { ent = spawnFeriaProp(dimension, origin, 7, true); } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;

  const id = `th9b_${nextFireworkSeq++}`;
  activeThrowables9B.set(id, { entityId: ent.id, startedAt: Date.now(), ttlMs: 10000 });
  playSoundAtLocation(dimension, "random.bow", origin, { volume: 0.72, pitch: 1.3, maxDistance: 18 });

  let x = origin.x, y = origin.y, z = origin.z;
  let vx = view.x * 0.58, vy = view.y * 0.58 + 0.14, vz = view.z * 0.58;
  let phase = "fly";
  let timer = 0;
  let nextTurn = 6;
  let dirYaw = Math.atan2(view.x, view.z);

  const finish = () => {
    try { if (ent && Boolean(ent.isValid)) ent.remove(); } catch (e) {}
    activeThrowables9B.delete(id);
  };

  const iv = system.runInterval(() => {
    if (!ent || !Boolean(ent.isValid)) { system.clearRun(iv); finish(); return; }
    timer++;
    if (phase === "fly") {
      const nx = x + vx, ny = y + vy, nz = z + vz;
      vy -= 0.072;
      if (isBlockSolid9B(dimension, nx, y, z)) vx = -vx * 0.5; else x = nx;
      if (isBlockSolid9B(dimension, x, y, nz)) vz = -vz * 0.5; else z = nz;
      if (isBlockSolid9B(dimension, x, ny - 0.1, z) && vy < 0) {
        y = Math.floor(ny - 0.1) + 1.02;
        phase = "chase";
        timer = 0;
        playSoundAtLocation(dimension, "fcx.fw.buzz_spin", { x, y, z }, { volume: 0.9, pitch: fwPitch(1.12), maxDistance: 28 });
      } else {
        y = ny;
      }
      safeTeleport9B(ent, { x, y, z }, dirYaw);
      if (timer >= 32) { phase = "chase"; timer = 0; }
    } else {
      // 3.5s = 70 ticks
      if (timer >= nextTurn) {
        dirYaw += (Math.random() < 0.5 ? -1 : 1) * (0.75 + Math.random() * 1.15);
        nextTurn = timer + 5 + Math.floor(Math.random() * 4);
      }
      const spd = 0.44;
      const dx = Math.sin(dirYaw) * spd;
      const dz = Math.cos(dirYaw) * spd;
      if (isBlockSolid9B(dimension, x + dx, y + 0.15, z)) {
        dirYaw = -dirYaw;
      } else {
        x += dx;
      }
      if (isBlockSolid9B(dimension, x, y + 0.15, z + dz)) {
        dirYaw = Math.PI - dirYaw;
      } else {
        z += dz;
      }
      // Mantener contacto con el piso (baja hasta 1 bloque si hay escalón)
      if (!isBlockSolid9B(dimension, x, y - 0.2, z) && isBlockSolid9B(dimension, x, y - 1.2, z)) {
        y = Math.floor(y - 1.2) + 1.02;
      }
      safeTeleport9B(ent, { x, y, z }, dirYaw);
      if (timer % 2 === 0) {
        spawnColoredParticle(dimension, "fcx:fw_fountain_spark", { x, y: y + 0.15, z }, [1.0, 0.52, 0.10], { vx: -dx * 5, vy: 1.4, vz: -dz * 5 });
      }
      if (timer === 24 || timer === 48) {
        playSoundAtLocation(dimension, "fcx.fw.buzz_spin", { x, y, z }, { volume: 0.85, pitch: fwPitch(1.18), maxDistance: 28 });
      }
      if (timer >= 70) {
        playSoundAtLocation(dimension, "fcx.fw.snap_pop", { x, y, z }, { volume: 1.0, pitch: fwPitch(1.05), maxDistance: 28 });
        spawnColoredParticle(dimension, "fcx:fw_crackle_pop", { x, y: y + 0.2, z }, [1.0, 0.72, 0.18]);
        system.clearRun(iv);
        finish();
      }
    }
  }, 1);
  return true;
}

// 5. R-15 Cañón Trueno — arco pesado + mecha 2.2s + detonación masiva + empujón cosmético suave
function runPalomaR159B(player) {
  const dimension = player.dimension;
  const { origin, view } = getThrowOriginAndDir(player);
  let ent = null;
  try { ent = spawnFeriaProp(dimension, origin, 8, true); } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;

  const id = `th9b_${nextFireworkSeq++}`;
  activeThrowables9B.set(id, { entityId: ent.id, startedAt: Date.now(), ttlMs: 10000 });
  playSoundAtLocation(dimension, "random.bow", origin, { volume: 0.85, pitch: 0.9, maxDistance: 20 });

  let x = origin.x, y = origin.y, z = origin.z;
  let vx = view.x * 0.56, vy = view.y * 0.56 + 0.24, vz = view.z * 0.56;
  let phase = "fly";
  let timer = 0;

  const finish = () => {
    try { if (ent && Boolean(ent.isValid)) ent.remove(); } catch (e) {}
    activeThrowables9B.delete(id);
  };

  const iv = system.runInterval(() => {
    if (!ent || !Boolean(ent.isValid)) { system.clearRun(iv); finish(); return; }
    timer++;
    if (phase === "fly") {
      const nx = x + vx, ny = y + vy, nz = z + vz;
      vy -= 0.072;
      if (isBlockSolid9B(dimension, nx, y, z)) vx = -vx * 0.35; else x = nx;
      if (isBlockSolid9B(dimension, x, y, nz)) vz = -vz * 0.35; else z = nz;
      if (isBlockSolid9B(dimension, x, ny - 0.1, z) && vy < 0) {
        y = Math.floor(ny - 0.1) + 1.02;
        if (Math.abs(vy) > 0.22) {
          vy = Math.abs(vy) * 0.32;
          vx *= 0.45; vz *= 0.45;
        } else {
          phase = "fuse";
          timer = 0;
          playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", { x, y, z }, { volume: 1.0, pitch: fwPitch(0.95), maxDistance: 28 });
        }
      } else {
        y = ny;
      }
      safeTeleport9B(ent, { x, y, z });
      if (timer >= 34) {
        phase = "fuse";
        timer = 0;
        playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", { x, y, z }, { volume: 1.0, pitch: fwPitch(0.95), maxDistance: 28 });
      }
    } else {
      // 2.2s = 44 ticks
      if (timer % 3 === 0) {
        spawnColoredParticle(dimension, "fcx:fw_fountain_spark", { x, y: y + 0.55, z }, [1.0, 0.78, 0.24], { vx: 0, vy: 2.2, vz: 0 });
      }
      if (timer >= 44) {
        const boomLoc = { x, y: y + 0.35, z };
        playSoundAtLocation(dimension, "fcx.fw.heavy_cannon", boomLoc, { volume: 1.5, pitch: fwPitch(0.96), maxDistance: 48 });
        spawnColoredParticle(dimension, "fcx:fw_shock_ring", boomLoc, [1.0, 0.96, 0.80]);
        spawnColoredParticle(dimension, "fcx:fw_crackle_pop", boomLoc, [1.0, 0.42, 0.14]);
        for (let k = 0; k < 5; k++) {
          spawnColoredParticle(dimension, "fcx:fw_color_smoke", { x: x + (Math.random() - 0.5) * 0.8, y: y + 0.4 + k * 0.55, z: z + (Math.random() - 0.5) * 0.8 }, [0.78, 0.78, 0.82]);
        }
        applyCosmeticNudge9B(dimension, boomLoc, 3.0, 0.56, 0.30);
        system.clearRun(iv);
        finish();
      }
    }
  }, 1);
  return true;
}

// 6. Abejita / Helicóptero Giratorio — gira 0.7s en suelo y despega 10b en espiral
function runAbejita9B(player) {
  const dimension = player.dimension;
  const { origin, view } = getThrowOriginAndDir(player);
  let ent = null;
  try { ent = spawnFeriaProp(dimension, origin, 9, false); } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;

  const id = `th9b_${nextFireworkSeq++}`;
  activeThrowables9B.set(id, { entityId: ent.id, startedAt: Date.now(), ttlMs: 10000 });
  playSoundAtLocation(dimension, "random.bow", origin, { volume: 0.7, pitch: 1.35, maxDistance: 18 });

  let x = origin.x, y = origin.y, z = origin.z;
  let vx = view.x * 0.52, vy = view.y * 0.52 + 0.14, vz = view.z * 0.52;
  let baseX = x, baseZ = z, startY = y;
  let phase = "fly";
  let timer = 0;

  const finish = () => {
    try { if (ent && Boolean(ent.isValid)) ent.remove(); } catch (e) {}
    activeThrowables9B.delete(id);
  };

  const iv = system.runInterval(() => {
    if (!ent || !Boolean(ent.isValid)) { system.clearRun(iv); finish(); return; }
    timer++;
    if (phase === "fly") {
      const nx = x + vx, ny = y + vy, nz = z + vz;
      vy -= 0.07;
      if (!isBlockSolid9B(dimension, nx, y, z)) x = nx;
      if (!isBlockSolid9B(dimension, x, y, nz)) z = nz;
      if (isBlockSolid9B(dimension, x, ny - 0.1, z) && vy < 0) {
        y = Math.floor(ny - 0.1) + 1.02;
        baseX = x; baseZ = z; startY = y;
        phase = "spin";
        timer = 0;
        try { ent.triggerEvent("fcx:set_active"); } catch (e) {}
        playSoundAtLocation(dimension, "fcx.fw.buzz_spin", { x, y, z }, { volume: 0.92, pitch: fwPitch(1.15), maxDistance: 32 });
      } else {
        y = ny;
      }
      safeTeleport9B(ent, { x, y, z });
      if (timer >= 28) {
        baseX = x; baseZ = z; startY = y;
        phase = "spin"; timer = 0;
        try { ent.triggerEvent("fcx:set_active"); } catch (e) {}
      }
    } else if (phase === "spin") {
      // 0.7s = 14 ticks
      if (timer % 2 === 0) {
        const ang = timer * 0.9;
        spawnColoredParticle(dimension, "fcx:fw_fountain_spark", { x, y: y + 0.25, z }, timer % 4 === 0 ? [0.22, 0.96, 0.36] : [1.0, 0.88, 0.18], { vx: Math.cos(ang) * 2.2, vy: 1.0, vz: Math.sin(ang) * 2.2 });
      }
      if (timer >= 14) {
        phase = "rise";
        timer = 0;
        playSoundAtLocation(dimension, "fcx.fw.buzz_spin", { x, y, z }, { volume: 1.0, pitch: fwPitch(1.28), maxDistance: 36 });
      }
    } else {
      // Sube 10 bloques en espiral durante 28 ticks
      const t = timer / 28.0;
      const ang = timer * 0.72;
      const rad = 0.45 + t * 0.55;
      const nx = baseX + Math.cos(ang) * rad;
      const ny = startY + t * 10.0;
      const nz = baseZ + Math.sin(ang) * rad;
      if (isBlockSolid9B(dimension, nx, ny + 0.3, nz) || timer >= 28) {
        const burstPos = { x: nx, y: ny, z: nz };
        playSoundAtLocation(dimension, "fcx.fw.burst_crisp", burstPos, { volume: 1.05, pitch: fwPitch(1.2), maxDistance: 40 });
        burstFireworkDesign(dimension, burstPos, "star_5", "RAINBOW_7", 0, 0.78);
        system.clearRun(iv);
        finish();
        return;
      }
      x = nx; y = ny; z = nz;
      safeTeleport9B(ent, { x, y, z });
      if (timer % 2 === 0) {
        spawnColoredParticle(dimension, "fcx:fw_comet_trail", { x, y, z }, timer % 4 === 0 ? [0.25, 0.98, 0.42] : [1.0, 0.90, 0.22]);
      }
    }
  }, 1);
  return true;
}

// 7. Bomba Estroboscópica — mecha 0.8s + 12 flashes acelerados durante 4.0s
function runFlashStrobe9B(player) {
  const dimension = player.dimension;
  const { origin, view } = getThrowOriginAndDir(player);
  let ent = null;
  try { ent = spawnFeriaProp(dimension, origin, 10, true); } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;

  const id = `th9b_${nextFireworkSeq++}`;
  activeThrowables9B.set(id, { entityId: ent.id, startedAt: Date.now(), ttlMs: 10000 });
  playSoundAtLocation(dimension, "random.bow", origin, { volume: 0.7, pitch: 1.2, maxDistance: 18 });

  let x = origin.x, y = origin.y, z = origin.z;
  let vx = view.x * 0.56, vy = view.y * 0.56 + 0.16, vz = view.z * 0.56;
  let phase = "fly";
  let timer = 0;
  // 12 flashes acelerados dentro de 80 ticks (4.0s)
  const flashTicks = new Set([10, 20, 29, 37, 44, 51, 57, 62, 67, 71, 75, 79]);

  const finish = () => {
    try { if (ent && Boolean(ent.isValid)) ent.remove(); } catch (e) {}
    activeThrowables9B.delete(id);
  };

  const iv = system.runInterval(() => {
    if (!ent || !Boolean(ent.isValid)) { system.clearRun(iv); finish(); return; }
    timer++;
    if (phase === "fly") {
      const nx = x + vx, ny = y + vy, nz = z + vz;
      vy -= 0.07;
      if (!isBlockSolid9B(dimension, nx, y, z)) x = nx;
      if (!isBlockSolid9B(dimension, x, y, nz)) z = nz;
      if (isBlockSolid9B(dimension, x, ny - 0.1, z) && vy < 0) {
        y = Math.floor(ny - 0.1) + 1.02;
        phase = "fuse";
        timer = 0;
        playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", { x, y, z }, { volume: 0.72, pitch: fwPitch(1.25), maxDistance: 20 });
      } else {
        y = ny;
      }
      safeTeleport9B(ent, { x, y, z });
      if (timer >= 28) { phase = "fuse"; timer = 0; }
    } else if (phase === "fuse") {
      if (timer >= 16) { phase = "strobe"; timer = 0; }
    } else {
      if (flashTicks.has(timer)) {
        const pos = { x, y: y + 0.45, z };
        playSoundAtLocation(dimension, "fcx.fw.snap_pop", pos, { volume: 0.85, pitch: Number((1.25 + (timer / 80) * 0.35).toFixed(3)), maxDistance: 32 });
        spawnColoredParticle(dimension, "fcx:fw_strobe_flash", pos, [0.85, 0.98, 1.0]);
        spawnColoredParticle(dimension, "fcx:fw_strobe_flash", { x: x + (Math.random() - 0.5) * 0.6, y: y + 0.65, z: z + (Math.random() - 0.5) * 0.6 }, [0.35, 0.94, 1.0]);
      }
      if (timer >= 82) {
        system.clearRun(iv);
        finish();
      }
    }
  }, 1);
  return true;
}

// 8. Vela Romana / Escupidor — 8 bolas luminosas cada 10 ticks (4.0s) desde la mano derecha
function runVelaRomana9B(player) {
  if (activeHandheldFx9B.size >= MAX_ACTIVE_HANDHELD_FX) {
    player.sendMessage(`${PREFIX} §eYa hay §f${MAX_ACTIVE_HANDHELD_FX} §epirotecnias de mano activas.`);
    return false;
  }
  const fxId = `hh_${nextFireworkSeq++}`;
  activeHandheldFx9B.set(fxId, { startedAt: Date.now(), ttlMs: 8000 });
  const colors = [
    [1.0, 0.16, 0.22],
    [0.14, 0.92, 0.36],
    [1.0, 0.84, 0.20],
    [0.20, 0.90, 1.0],
    [0.98, 0.22, 0.78],
  ];
  let shots = 0;
  const fireBall = () => {
    if (!isValidPlayer(player)) return;
    const dim = player.dimension;
    const { origin, view } = getRightHandOrigin9B(player);
    const rgb = colors[shots % colors.length];
    playSoundAtLocation(dim, "fcx.fw.mortar_thump", origin, { volume: 0.72, pitch: fwPitch(1.22), maxDistance: 24 });
    let x = origin.x, y = origin.y, z = origin.z;
    let dist = 0;
    const ivBall = system.runInterval(() => {
      dist += 1.0;
      const nx = x + view.x * 1.0;
      const ny = y + view.y * 1.0;
      const nz = z + view.z * 1.0;
      if (isBlockSolid9B(dim, nx, ny, nz) || dist >= 18) {
        const hit = { x, y, z };
        playSoundAtLocation(dim, "fcx.fw.burst_crisp", hit, { volume: 0.75, pitch: fwPitch(1.25), maxDistance: 28 });
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          spawnColoredParticle(dim, "fcx:fw_point_star", hit, rgb, { vx: Math.cos(a) * 2.2, vy: (Math.random() - 0.3) * 2.0, vz: Math.sin(a) * 2.2 });
        }
        system.clearRun(ivBall);
        return;
      }
      x = nx; y = ny; z = nz;
      spawnColoredParticle(dim, "fcx:fw_comet_trail", { x, y, z }, rgb);
    }, 1);
  };

  fireBall();
  shots = 1;
  const iv = system.runInterval(() => {
    if (!isValidPlayer(player) || shots >= 8) {
      system.clearRun(iv);
      activeHandheldFx9B.delete(fxId);
      return;
    }
    fireBall();
    shots++;
    if (shots >= 8) {
      system.clearRun(iv);
      system.runTimeout(() => activeHandheldFx9B.delete(fxId), 15);
    }
  }, 10);
  return true;
}

// 10. Chiflador de Varita — trayectoria ondulante rápida + silbido agudo + tronido a 20b
function runChiflador9B(player) {
  if (activeHandheldFx9B.size >= MAX_ACTIVE_HANDHELD_FX) {
    player.sendMessage(`${PREFIX} §eYa hay §f${MAX_ACTIVE_HANDHELD_FX} §epirotecnias de mano activas.`);
    return false;
  }
  const fxId = `hh_${nextFireworkSeq++}`;
  activeHandheldFx9B.set(fxId, { startedAt: Date.now(), ttlMs: 4000 });
  const dim = player.dimension;
  const { origin, view } = getRightHandOrigin9B(player);
  playSoundAtLocation(dim, "fcx.fw.whistle_rise", origin, { volume: 0.92, pitch: fwPitch(1.22), maxDistance: 44 });

  let x = origin.x, y = origin.y, z = origin.z;
  let step = 0;
  const phaseOff = Math.random() * Math.PI * 2;

  const iv = system.runInterval(() => {
    step++;
    const wobX = Math.sin(step * 0.65 + phaseOff) * 0.14;
    const wobY = Math.cos(step * 0.55 + phaseOff) * 0.10;
    const wobZ = Math.cos(step * 0.65 + phaseOff) * 0.14;
    const nx = x + view.x * 1.15 + wobX;
    const ny = y + view.y * 1.15 + wobY;
    const nz = z + view.z * 1.15 + wobZ;
    if (isBlockSolid9B(dim, nx, ny, nz) || step >= 18) {
      const pos = { x, y, z };
      playSoundAtLocation(dim, "fcx.fw.burst_crisp", pos, { volume: 1.0, pitch: fwPitch(1.3), maxDistance: 40 });
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        spawnColoredParticle(dim, "fcx:fw_point_star", pos, i % 2 === 0 ? [0.96, 0.98, 1.0] : [1.0, 0.86, 0.24], { vx: Math.cos(a) * 2.6, vy: (Math.random() - 0.2) * 2.2, vz: Math.sin(a) * 2.6 });
      }
      system.clearRun(iv);
      activeHandheldFx9B.delete(fxId);
      return;
    }
    x = nx; y = ny; z = nz;
    spawnColoredParticle(dim, "fcx:fw_comet_trail", { x, y, z }, [0.92, 0.96, 1.0]);
  }, 1);
  return true;
}

// 11. Mortero de Mano Festivo — reutilizable, agachar cicla 6 diseños de Fase 9A
function runMorteroMano9B(player, playerKey) {
  const curIdx = handMortarModeByPlayer.get(playerKey) || 0;
  if (player.isSneaking) {
    const nextIdx = (curIdx + 1) % HAND_MORTAR_MODES.length;
    handMortarModeByPlayer.set(playerKey, nextIdx);
    const mode = HAND_MORTAR_MODES[nextIdx];
    try { player.onScreenDisplay.setActionBar(`§6Mortero de Mano §7» Diseño: ${mode.label}`); } catch (e) {}
    playSoundSafe(player, "random.click", { volume: 0.7, pitch: 1.3 });
    return "cycled";
  }

  if (activeHandheldFx9B.size >= MAX_ACTIVE_HANDHELD_FX) {
    player.sendMessage(`${PREFIX} §eYa hay §f${MAX_ACTIVE_HANDHELD_FX} §epirotecnias de mano activas.`);
    return false;
  }
  if (!consumeAmmoForHandMortar(player)) {
    player.sendMessage(`${PREFIX} §eNecesitas §f1x Pólvora §eo §f1x Cohete §een tu inventario para disparar el Mortero de Mano.`);
    return false;
  }

  const mode = HAND_MORTAR_MODES[curIdx];
  const dim = player.dimension;
  const { origin, view } = getRightHandOrigin9B(player);
  const facingYaw = Math.atan2(-view.x, view.z);
  const fxId = `hh_${nextFireworkSeq++}`;
  activeHandheldFx9B.set(fxId, { startedAt: Date.now(), ttlMs: 6000 });
  playSoundAtLocation(dim, "fcx.fw.mortar_thump", origin, { volume: 1.0, pitch: fwPitch(0.95), maxDistance: 36 });

  let x = origin.x, y = origin.y, z = origin.z;
  let vx = view.x * 1.05, vy = Math.max(0.35, view.y * 1.05 + 0.32), vz = view.z * 1.05;
  let step = 0;

  const iv = system.runInterval(() => {
    step++;
    const nx = x + vx, ny = y + vy, nz = z + vz;
    vy -= 0.042;
    const hit = isBlockSolid9B(dim, nx, ny, nz);
    const apex = step >= 10 && vy <= 0.02;
    if (hit || apex || step >= 28) {
      const burstLoc = { x, y, z };
      burstFireworkDesign(dim, burstLoc, mode.design, mode.palette, facingYaw, 1.05);
      system.clearRun(iv);
      activeHandheldFx9B.delete(fxId);
      return;
    }
    x = nx; y = ny; z = nz;
    spawnColoredParticle(dim, "fcx:fw_comet_trail", { x, y, z }, getPaletteColors(mode.palette)[0]);
  }, 1);
  return true;
}

// 12. Volcán Pirotécnico 3D — mecha 1.5s + erupción progresiva 8.0s (2 -> 7b) + crackle final
function runVolcanDorado9B(dimension, groundLoc) {
  let ent = null;
  try { ent = spawnFeriaProp(dimension, groundLoc, 0, true); } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;

  const id = `gr9b_${nextFireworkSeq++}`;
  activeGroundFx9B.set(id, { entityId: ent.id, startedAt: Date.now(), ttlMs: 14000 });
  playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", groundLoc, { volume: 0.9, pitch: fwPitch(1.0), maxDistance: 24 });

  let step = 0; // Cada 2 ticks: 0..14 mecha (1.5s), 15..95 erupción (8.0s)
  const finish = () => {
    try { if (ent && Boolean(ent.isValid)) ent.remove(); } catch (e) {}
    activeGroundFx9B.delete(id);
  };

  const iv = system.runInterval(() => {
    if (!ent || !Boolean(ent.isValid)) { system.clearRun(iv); finish(); return; }
    step++;
    const top = { x: groundLoc.x, y: groundLoc.y + 0.92, z: groundLoc.z };
    if (step <= 15) {
      if (step % 2 === 0) spawnColoredParticle(dimension, "fcx:fw_fountain_spark", top, [1.0, 0.82, 0.25], { vx: 0, vy: 1.5, vz: 0 });
      return;
    }
    const p = Math.min(1.0, (step - 15) / 80.0);
    const vyPower = 2.6 + p * 5.2;
    const rgb = step % 3 === 0 ? [0.98, 0.98, 1.0] : [1.0, 0.84, 0.22];
    spawnColoredParticle(dimension, "fcx:fw_fountain_spark", top, rgb, { vx: 0, vy: vyPower, vz: 0 });
    if (p > 0.35) {
      spawnColoredParticle(dimension, "fcx:fw_fountain_spark", { x: top.x, y: top.y + p * 2.5, z: top.z }, [1.0, 0.68, 0.16], { vx: 0, vy: vyPower * 0.8, vz: 0 });
    }
    if (step === 16 || step === 40 || step === 66) {
      playSoundAtLocation(dimension, "fcx.fw.fountain_hiss", top, { volume: 0.92, pitch: fwPitch(0.95 + p * 0.2), maxDistance: 32 });
    }
    if (step >= 95) {
      playSoundAtLocation(dimension, "fcx.fw.crackle_rain", { x: top.x, y: top.y + 4.0, z: top.z }, { volume: 1.2, pitch: fwPitch(1.05), maxDistance: 44 });
      for (let k = 0; k < 6; k++) {
        spawnColoredParticle(dimension, "fcx:fw_crackle_pop", {
          x: top.x + (Math.random() - 0.5) * 2.4,
          y: top.y + 2.5 + Math.random() * 4.2,
          z: top.z + (Math.random() - 0.5) * 2.4,
        }, k % 2 === 0 ? [1.0, 0.88, 0.24] : [1.0, 0.98, 0.90]);
      }
      system.clearRun(iv);
      finish();
    }
  }, 2);
  return true;
}

// 13. Rehilete / Rueda de Santa Catarina 3D — gira 7.0s con espiral centrífuga multicolor
function runRehilete9B(dimension, groundLoc, facingYaw) {
  let ent = null;
  try { ent = spawnFeriaProp(dimension, groundLoc, 1, true); } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;
  safeTeleport9B(ent, groundLoc, facingYaw);

  const id = `gr9b_${nextFireworkSeq++}`;
  activeGroundFx9B.set(id, { entityId: ent.id, startedAt: Date.now(), ttlMs: 12000 });
  playSoundAtLocation(dimension, "fcx.fw.buzz_spin", groundLoc, { volume: 0.95, pitch: fwPitch(0.96), maxDistance: 32 });
  playSoundAtLocation(dimension, "fcx.fw.fountain_hiss", groundLoc, { volume: 0.8, pitch: fwPitch(1.05), maxDistance: 30 });

  let step = 0; // 70 steps * 2 ticks = 140 ticks (7.0s)
  let angle = 0;
  const finish = () => {
    try { if (ent && Boolean(ent.isValid)) ent.remove(); } catch (e) {}
    activeGroundFx9B.delete(id);
  };

  const iv = system.runInterval(() => {
    if (!ent || !Boolean(ent.isValid)) { system.clearRun(iv); finish(); return; }
    step++;
    const p = step / 70.0;
    angle += 0.45 + p * 0.85;
    const hubY = groundLoc.y + 1.05;
    const rgb = p < 0.33
      ? [1.0, 0.84, 0.22]
      : (p < 0.66 ? (step % 2 === 0 ? [1.0, 0.16, 0.22] : [0.14, 0.90, 0.36]) : (step % 2 === 0 ? [0.22, 0.72, 1.0] : [0.96, 0.22, 0.82]));

    for (let arm = 0; arm < 2; arm++) {
      const a = angle + arm * Math.PI;
      const lx = Math.cos(a) * 0.55;
      const ly = Math.sin(a) * 0.55;
      const wOff = rotate2DPlaneToWorld(lx, ly, facingYaw, 0.0);
      const tVel = rotate2DPlaneToWorld(-Math.sin(a) * 3.8, Math.cos(a) * 3.8, facingYaw, 0.0);
      spawnColoredParticle(dimension, "fcx:fw_fountain_spark", { x: groundLoc.x + wOff.x, y: hubY + wOff.y, z: groundLoc.z + wOff.z }, rgb, { vx: tVel.x, vy: tVel.y + 1.0, vz: tVel.z });
    }
    if (step === 22 || step === 46) {
      playSoundAtLocation(dimension, "fcx.fw.buzz_spin", groundLoc, { volume: 0.92, pitch: fwPitch(1.06 + p * 0.2), maxDistance: 32 });
      playSoundAtLocation(dimension, "fcx.fw.fountain_hiss", groundLoc, { volume: 0.75, pitch: fwPitch(1.1), maxDistance: 30 });
    }
    if (step >= 70) {
      system.clearRun(iv);
      finish();
    }
  }, 2);
  return true;
}

// 14. Metralleta / Ristra de 24 Tiros 3D — 4.5s recorriendo la cuerda + remate heavy_cannon
function runMetralleta9B(dimension, groundLoc, facingYaw) {
  let ent = null;
  try { ent = spawnFeriaProp(dimension, groundLoc, 2, true); } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;
  safeTeleport9B(ent, groundLoc, facingYaw);

  const id = `gr9b_${nextFireworkSeq++}`;
  activeGroundFx9B.set(id, { entityId: ent.id, startedAt: Date.now(), ttlMs: 9000 });
  playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", groundLoc, { volume: 0.8, pitch: fwPitch(1.15), maxDistance: 24 });

  let shot = 0; // 24 tiros cada 3.5 ticks (~4.5s)
  const fxSin = Math.sin(facingYaw);
  const fxCos = Math.cos(facingYaw);
  const finish = () => {
    try { if (ent && Boolean(ent.isValid)) ent.remove(); } catch (e) {}
    activeGroundFx9B.delete(id);
  };

  const iv = system.runInterval(() => {
    if (!ent || !Boolean(ent.isValid)) { system.clearRun(iv); finish(); return; }
    shot++;
    const frac = (shot - 1) / 23.0;
    const along = -0.8 + frac * 1.6;
    const px = groundLoc.x + fxSin * along + (Math.random() - 0.5) * 0.25;
    const py = groundLoc.y + 0.18;
    const pz = groundLoc.z + fxCos * along + (Math.random() - 0.5) * 0.25;

    if (shot <= 24) {
      playSoundAtLocation(dimension, "fcx.fw.snap_pop", { x: px, y: py, z: pz }, { volume: 0.95, pitch: Number((0.88 + Math.random() * 0.42).toFixed(3)), maxDistance: 34 });
      spawnColoredParticle(dimension, "fcx:fw_fountain_spark", { x: px, y: py, z: pz }, [1.0, 0.22, 0.18], { vx: (Math.random() - 0.5) * 2.5, vy: 2.2, vz: (Math.random() - 0.5) * 2.5 });
      if (shot % 2 === 0) {
        spawnColoredParticle(dimension, "fcx:fw_color_smoke", { x: px, y: py + 0.15, z: pz }, shot % 4 === 0 ? [0.85, 0.32, 0.30] : [0.76, 0.76, 0.80]);
      }
    }
    if (shot >= 25) {
      const endPos = { x: groundLoc.x + fxSin * 0.85, y: groundLoc.y + 0.3, z: groundLoc.z + fxCos * 0.85 };
      playSoundAtLocation(dimension, "fcx.fw.heavy_cannon", endPos, { volume: 1.35, pitch: fwPitch(1.02), maxDistance: 48 });
      spawnColoredParticle(dimension, "fcx:fw_strobe_flash", endPos, [1.0, 0.94, 0.78]);
      spawnColoredParticle(dimension, "fcx:fw_shock_ring", endPos, [1.0, 0.45, 0.22]);
      system.clearRun(iv);
      finish();
    }
  }, 4);
  return true;
}

// 15. Mortero Calibre Grueso 3D — mecha 2.0s + disparo heavy_cannon + sube 24b + mega-bomba doble capa
function runTuboMortero9B(dimension, groundLoc, facingYaw) {
  let ent = null;
  try { ent = spawnFeriaProp(dimension, groundLoc, 3, true); } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;

  const id = `gr9b_${nextFireworkSeq++}`;
  activeGroundFx9B.set(id, { entityId: ent.id, startedAt: Date.now(), ttlMs: 10000 });
  playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", groundLoc, { volume: 0.95, pitch: fwPitch(0.95), maxDistance: 26 });

  let step = 0;
  let rocketY = groundLoc.y + 1.1;
  const finish = () => {
    try { if (ent && Boolean(ent.isValid)) ent.remove(); } catch (e) {}
    activeGroundFx9B.delete(id);
  };

  const iv = system.runInterval(() => {
    if (!ent || !Boolean(ent.isValid)) { system.clearRun(iv); finish(); return; }
    step++;
    if (step <= 20) {
      // Mecha 2.0s (20 * 2 ticks)
      if (step % 2 === 0) {
        spawnColoredParticle(dimension, "fcx:fw_fountain_spark", { x: groundLoc.x + 0.25, y: groundLoc.y + 0.35, z: groundLoc.z }, [1.0, 0.80, 0.22], { vx: 0.8, vy: 1.6, vz: 0 });
      }
      return;
    }
    if (step === 21) {
      const muzzle = { x: groundLoc.x, y: groundLoc.y + 1.15, z: groundLoc.z };
      playSoundAtLocation(dimension, "fcx.fw.heavy_cannon", muzzle, { volume: 1.4, pitch: fwPitch(0.92), maxDistance: 56 });
      spawnColoredParticle(dimension, "fcx:fw_ground_mine", muzzle, [1.0, 0.86, 0.28]);
      spawnColoredParticle(dimension, "fcx:fw_color_smoke", muzzle, [0.82, 0.82, 0.86]);
    }
    // Sube 24 bloques en 16 pasos (1.5b/paso)
    const riseStep = step - 21;
    rocketY = groundLoc.y + 1.1 + riseStep * 1.5;
    spawnColoredParticle(dimension, "fcx:fw_comet_trail", { x: groundLoc.x, y: rocketY, z: groundLoc.z }, [1.0, 0.90, 0.32]);
    if (riseStep >= 16) {
      const apex = { x: groundLoc.x, y: rocketY, z: groundLoc.z };
      playSoundAtLocation(dimension, "fcx.fw.boom_deep", apex, { volume: 1.65, pitch: fwPitch(0.9), maxDistance: 64 });
      spawnColoredParticle(dimension, "fcx:fw_shock_ring", apex, [1.0, 0.96, 0.84]);
      burstFireworkDesign(dimension, apex, "chrysanthemum", "RED_GOLD", facingYaw, 1.4);
      system.runTimeout(() => {
        burstFireworkDesign(dimension, apex, "willow", "GOLD_WHITE", facingYaw, 1.35);
      }, 6);
      system.clearRun(iv);
      system.runTimeout(finish, 18);
    }
  }, 2);
  return true;
}

// 16. Torito de Feria 3D — 16s de embestidas erráticas, chispas, buscapiés, empujón suave y gran final tricolor
function runToritoFeria9B(dimension, groundLoc, playerName) {
  let ent = null;
  try {
    ent = spawnFeriaProp(dimension, groundLoc, 4, false);
    if (ent && Boolean(ent.isValid)) ent.nameTag = "§c§l¡Torito de Feria!";
  } catch (e) { return false; }
  if (!ent || !Boolean(ent.isValid)) return false;

  const id = `torito_${nextFireworkSeq++}`;
  activeToritos9B.set(id, { entityId: ent.id, startedAt: Date.now(), ttlMs: 24000 });
  playSoundAtLocation(dimension, "fcx.fw.fuse_sizzle", groundLoc, { volume: 1.0, pitch: fwPitch(0.95), maxDistance: 36 });
  try {
    const audience = dimension.getPlayers({ location: groundLoc, maxDistance: 32 });
    for (const p of audience) {
      if (isValidPlayer(p)) p.sendMessage(`${PREFIX} §c§l¡Aguas! §f${playerName} §eencendió un §6§lTorito de Feria 3D§e.`);
    }
  } catch (e) {}

  let x = groundLoc.x, y = groundLoc.y, z = groundLoc.z;
  const anchorX = x, anchorZ = z;
  let yaw = Math.random() * Math.PI * 2;
  let step = 0; // cada 2 ticks: 1..20 mecha (2s), 21..160 carrera (14s), 161..180 final (2s)
  let nextTurn = 28;
  const triColors = FW_PALETTES.MEXICO_TRICOLOR;

  const finish = () => {
    try { if (ent && Boolean(ent.isValid)) ent.remove(); } catch (e) {}
    activeToritos9B.delete(id);
  };

  const iv = system.runInterval(() => {
    if (!ent || !Boolean(ent.isValid)) { system.clearRun(iv); finish(); return; }
    step++;

    if (step <= 20) {
      // Mecha 2.0s
      if (step % 2 === 0) {
        spawnColoredParticle(dimension, "fcx:fw_fountain_spark", { x, y: y + 1.35, z }, [1.0, 0.84, 0.22], { vx: 0, vy: 2.0, vz: 0 });
      }
      if (step === 20) {
        try { ent.triggerEvent("fcx:set_active"); } catch (e) {}
        playSoundAtLocation(dimension, "fcx.fw.fountain_hiss", { x, y, z }, { volume: 1.0, pitch: fwPitch(1.0), maxDistance: 36 });
      }
      return;
    }

    if (step <= 160) {
      // Correteo y embestidas durante 14s (hacia jugadores cercanos o círculos erráticos)
      if (step >= nextTurn) {
        let aimed = false;
        const distHome = Math.hypot(x - anchorX, z - anchorZ);
        if (distHome > 9.0) {
          yaw = Math.atan2(anchorX - x, anchorZ - z) + (Math.random() - 0.5) * 0.5;
          aimed = true;
        } else if (Math.random() < 0.45) {
          try {
            const near = dimension.getPlayers({ location: { x, y, z }, maxDistance: 10 });
            if (near.length > 0) {
              const t = near[Math.floor(Math.random() * near.length)];
              if (isValidPlayer(t)) {
                yaw = Math.atan2(t.location.x - x, t.location.z - z) + (Math.random() - 0.5) * 0.35;
                aimed = true;
              }
            }
          } catch (e) {}
        }
        if (!aimed) yaw += (Math.random() < 0.5 ? -1 : 1) * (0.65 + Math.random() * 1.1);
        nextTurn = step + 8 + Math.floor(Math.random() * 10);
      }

      const spd = 0.42;
      const nx = x + Math.sin(yaw) * spd;
      const nz = z + Math.cos(yaw) * spd;
      const blocked = isBlockSolid9B(dimension, nx, y + 0.5, nz) || isBlockSolid9B(dimension, nx, y + 1.3, nz);
      const hazard = isHazardBlock9B(dimension, nx, y - 0.4, nz) || isHazardBlock9B(dimension, nx, y + 0.2, nz);
      const hasFloor = isBlockSolid9B(dimension, nx, y - 0.3, nz);
      const hasStepDown = !hasFloor && isBlockSolid9B(dimension, nx, y - 1.3, nz) && !isHazardBlock9B(dimension, nx, y - 1.3, nz);
      const canStepUp = blocked && !isBlockSolid9B(dimension, nx, y + 1.5, nz) && !isBlockSolid9B(dimension, nx, y + 2.3, nz) && !isHazardBlock9B(dimension, nx, y + 0.5, nz);

      if (hazard || (!hasFloor && !hasStepDown && !canStepUp)) {
        yaw += Math.PI * (0.75 + Math.random() * 0.5);
      } else if (canStepUp) {
        x = nx; z = nz; y = Math.floor(y + 0.5) + 1.02;
      } else if (!blocked) {
        x = nx; z = nz;
        if (hasStepDown) y = Math.floor(y - 1.3) + 1.02;
      } else {
        yaw += Math.PI * (0.7 + Math.random() * 0.6);
      }

      // La cabeza del Torito mira a -Z en su geo, por eso sumamos PI al yaw visual
      safeTeleport9B(ent, { x, y, z }, yaw + Math.PI);

      // Chorros laterales de chispas doradas/tricolores desde el lomo
      const sideX = Math.cos(yaw);
      const sideZ = -Math.sin(yaw);
      const col = step % 2 === 0 ? [1.0, 0.84, 0.22] : triColors[step % 3];
      spawnColoredParticle(dimension, "fcx:fw_fountain_spark", { x: x + sideX * 0.5, y: y + 1.25, z: z + sideZ * 0.5 }, col, { vx: sideX * 3.2, vy: 2.2, vz: sideZ * 3.2 });
      spawnColoredParticle(dimension, "fcx:fw_fountain_spark", { x: x - sideX * 0.5, y: y + 1.25, z: z - sideZ * 0.5 }, col, { vx: -sideX * 3.2, vy: 2.2, vz: -sideZ * 3.2 });

      if (step % 14 === 0) {
        playSoundAtLocation(dimension, "fcx.fw.fountain_hiss", { x, y, z }, { volume: 0.9, pitch: fwPitch(1.04), maxDistance: 34 });
      }
      if (step % 9 === 0) {
        const spLoc = { x: x + (Math.random() - 0.5) * 1.4, y: y + 0.3, z: z + (Math.random() - 0.5) * 1.4 };
        playSoundAtLocation(dimension, "fcx.fw.snap_pop", spLoc, { volume: 0.9, pitch: fwPitch(1.1), maxDistance: 32 });
        spawnColoredParticle(dimension, "fcx:fw_crackle_pop", spLoc, [1.0, 0.55, 0.14]);
      }
      if (step % 5 === 0) {
        const frontPos = { x: x + Math.sin(yaw) * 0.8, y: y + 0.6, z: z + Math.cos(yaw) * 0.8 };
        applyCosmeticNudge9B(dimension, frontPos, 2.2, 0.48, 0.26);
      }
      return;
    }

    // Segundo 14 (step 161): se detiene, brama y dispara ráfaga tricolor final al cielo
    if (step === 161) {
      try { ent.triggerEvent("fcx:set_idle"); } catch (e) {}
      playSoundAtLocation(dimension, "fcx.fw.heavy_cannon", { x, y: y + 1.0, z }, { volume: 1.45, pitch: fwPitch(0.88), maxDistance: 56 });
      spawnColoredParticle(dimension, "fcx:fw_shock_ring", { x, y: y + 1.1, z }, [1.0, 0.88, 0.30]);
      const skyPos = { x, y: y + 14.0, z };
      system.runTimeout(() => {
        burstFireworkDesign(dimension, skyPos, "tricolor_finale", "MEXICO_TRICOLOR", yaw, 1.35);
        playSoundAtLocation(dimension, "fcx.fw.crackle_rain", skyPos, { volume: 1.3, pitch: fwPitch(1.0), maxDistance: 56 });
      }, 10);
    }

    if (step >= 180) {
      system.clearRun(iv);
      finish();
    }
  }, 2);
  return true;
}

const FERIA_9B_COOLDOWNS_MS = {
  [ITEM_BRUJITA]: 250,
  [ITEM_HUEVO_CODORNIZ]: 800,
  [ITEM_BOMBA_HUMO]: 2000,
  [ITEM_BUSCAPIES]: 1500,
  [ITEM_PALOMA_R15]: 3000,
  [ITEM_ABEJITA]: 1200,
  [ITEM_FLASH_STROBE]: 2500,
  [ITEM_VELA_ROMANA]: 5000,
  [ITEM_CHIFLADOR]: 700,
  [ITEM_MORTERO_MANO]: 4500,
  [ITEM_VOLCAN_DORADO]: 4000,
  [ITEM_REHILETE]: 4000,
  [ITEM_METRALLETA]: 4500,
  [ITEM_TUBO_MORTERO]: 5000,
  [ITEM_TORITO_FERIA]: 20000,
};

function handleFeria9BItemUse(player, item) {
  const typeId = item.typeId;
  const playerKey = String(player.id || player.name).toLowerCase();
  const cdKey = `${playerKey}:${typeId}`;
  const now = Date.now();

  // Mortero de Mano: agachar solo cicla modo (sin cooldown ni consumo)
  if (typeId === ITEM_MORTERO_MANO && player.isSneaking) {
    runMorteroMano9B(player, playerKey);
    return;
  }

  const cdUntil = feriaCooldowns9B.get(cdKey) || 0;
  if (now < cdUntil) {
    const rem = Math.max(1, Math.ceil((cdUntil - now) / 1000));
    if (typeId !== ITEM_BRUJITA) {
      player.sendMessage(`${PREFIX} §eEspera §f${rem}s §eantes de usar esta pirotecnia de nuevo.`);
    }
    return;
  }

  cleanupStaleFireworks();
  const isThrowable = (
    typeId === ITEM_BRUJITA || typeId === ITEM_HUEVO_CODORNIZ || typeId === ITEM_BOMBA_HUMO ||
    typeId === ITEM_BUSCAPIES || typeId === ITEM_PALOMA_R15 || typeId === ITEM_ABEJITA || typeId === ITEM_FLASH_STROBE
  );
  const isGround = (
    typeId === ITEM_VOLCAN_DORADO || typeId === ITEM_REHILETE || typeId === ITEM_METRALLETA || typeId === ITEM_TUBO_MORTERO
  );
  const isTorito = typeId === ITEM_TORITO_FERIA;

  if (isThrowable && activeThrowables9B.size >= MAX_ACTIVE_THROWABLES_9B) {
    player.sendMessage(`${PREFIX} §eYa hay §f${MAX_ACTIVE_THROWABLES_9B} §earrojadizos activos. Espera un segundo.`);
    return;
  }
  if (isGround && activeGroundFx9B.size >= MAX_ACTIVE_GROUND_FX_9B) {
    player.sendMessage(`${PREFIX} §eYa hay §f${MAX_ACTIVE_GROUND_FX_9B} §epirotecnias de piso 3D activas.`);
    return;
  }
  if (isTorito && activeToritos9B.size >= MAX_ACTIVE_TORITOS) {
    player.sendMessage(`${PREFIX} §eYa hay un §cTorito de Feria §ecorriendo. Espera a que termine su show.`);
    return;
  }

  // Mortero de mano es reutilizable (no se consume a sí mismo)
  if (typeId === ITEM_MORTERO_MANO) {
    const ok = runMorteroMano9B(player, playerKey);
    if (ok === true) feriaCooldowns9B.set(cdKey, now + FERIA_9B_COOLDOWNS_MS[typeId]);
    return;
  }

  // Consumo atómico con rollback para todos los demás ítems 9B
  const inv = player.getComponent("minecraft:inventory")?.container;
  const slot = player.selectedSlotIndex;
  const held = inv?.getItem(slot);
  if (!inv || !held || held.typeId !== typeId) return;

  const prevAmount = held.amount;
  if (held.amount > 1) {
    held.amount -= 1;
    inv.setItem(slot, held);
  } else {
    inv.setItem(slot, undefined);
  }

  let started = false;
  try {
    if (typeId === ITEM_BRUJITA) started = runBrujita9B(player);
    else if (typeId === ITEM_HUEVO_CODORNIZ) started = runHuevoCodorniz9B(player);
    else if (typeId === ITEM_BOMBA_HUMO) started = runBombaHumo9B(player);
    else if (typeId === ITEM_BUSCAPIES) started = runBuscapies9B(player);
    else if (typeId === ITEM_PALOMA_R15) started = runPalomaR159B(player);
    else if (typeId === ITEM_ABEJITA) started = runAbejita9B(player);
    else if (typeId === ITEM_FLASH_STROBE) started = runFlashStrobe9B(player);
    else if (typeId === ITEM_VELA_ROMANA) started = runVelaRomana9B(player);
    else if (typeId === ITEM_CHIFLADOR) started = runChiflador9B(player);
    else {
      const groundLoc = getFireworkGroundLocation(player);
      const v = player.getViewDirection();
      const facingYaw = Math.atan2(-v.x, v.z);
      if (typeId === ITEM_VOLCAN_DORADO) started = runVolcanDorado9B(player.dimension, groundLoc);
      else if (typeId === ITEM_REHILETE) started = runRehilete9B(player.dimension, groundLoc, facingYaw);
      else if (typeId === ITEM_METRALLETA) started = runMetralleta9B(player.dimension, groundLoc, facingYaw);
      else if (typeId === ITEM_TUBO_MORTERO) started = runTuboMortero9B(player.dimension, groundLoc, facingYaw);
      else if (typeId === ITEM_TORITO_FERIA) started = runToritoFeria9B(player.dimension, groundLoc, player.name);
    }
  } catch (e) {
    started = false;
  }

  if (!started) {
    try { inv.setItem(slot, new ItemStack(typeId, prevAmount)); } catch (e) {}
    return;
  }
  feriaCooldowns9B.set(cdKey, now + (FERIA_9B_COOLDOWNS_MS[typeId] || 1500));
}

function handleFireworkItemUse(player, item) {
  const playerKey = String(player.id || player.name).toLowerCase();
  const typeId = item.typeId;
  const now = Date.now();
  const cdRec = fireworkCooldowns.get(playerKey) || {
    normal: 0,
    bengala: 0,
    castilloChico: 0,
    castilloMed: 0,
    castilloGde: 0,
    cakeChica: 0,
    cakeMed: 0,
    cakeGde: 0,
    cakeSup: 0,
  };

  if (typeId === ITEM_LUZ_BENGALA) {
    if (activeBengalas.has(playerKey) || now < cdRec.bengala) {
      const rem = Math.max(1, Math.ceil((cdRec.bengala - now) / 1000));
      player.sendMessage(`${PREFIX} §eYa tienes una Luz de Bengala activa (espera §f${rem}s§e).`);
      return;
    }
  } else if (typeId === ITEM_CASTILLO) {
    if (now < (cdRec.castilloChico || 0)) {
      const rem = Math.max(1, Math.ceil((cdRec.castilloChico - now) / 1000));
      player.sendMessage(`${PREFIX} §eEspera §f${rem}s §eantes de encender otro Castillo Chico.`);
      return;
    }
  } else if (typeId === ITEM_CASTILLO_MEDIANO) {
    if (now < (cdRec.castilloMed || 0)) {
      const rem = Math.max(1, Math.ceil((cdRec.castilloMed - now) / 1000));
      player.sendMessage(`${PREFIX} §eEspera §f${rem}s §eantes de encender otro Castillo Mediano.`);
      return;
    }
  } else if (typeId === ITEM_CASTILLO_GRANDE) {
    if (now < (cdRec.castilloGde || 0)) {
      const rem = Math.max(1, Math.ceil((cdRec.castilloGde - now) / 1000));
      player.sendMessage(`${PREFIX} §eEspera §f${rem}s §eantes de encender otro Castillo Grande.`);
      return;
    }
  } else if (typeId === ITEM_BATERIA_CHICA) {
    if (now < (cdRec.cakeChica || 0)) {
      const rem = Math.max(1, Math.ceil((cdRec.cakeChica - now) / 1000));
      player.sendMessage(`${PREFIX} §eEspera §f${rem}s §eantes de encender otra Batería Chica.`);
      return;
    }
  } else if (typeId === ITEM_BATERIA_MEDIANA) {
    if (now < (cdRec.cakeMed || 0)) {
      const rem = Math.max(1, Math.ceil((cdRec.cakeMed - now) / 1000));
      player.sendMessage(`${PREFIX} §eEspera §f${rem}s §eantes de encender otra Batería Mediana.`);
      return;
    }
  } else if (typeId === ITEM_BATERIA_GRANDE) {
    if (now < (cdRec.cakeGde || 0)) {
      const rem = Math.max(1, Math.ceil((cdRec.cakeGde - now) / 1000));
      player.sendMessage(`${PREFIX} §eEspera §f${rem}s §eantes de encender otra Batería Grande.`);
      return;
    }
  } else if (typeId === ITEM_BATERIA_SUPREMA) {
    if (now < (cdRec.cakeSup || 0)) {
      const rem = Math.max(1, Math.ceil((cdRec.cakeSup - now) / 1000));
      player.sendMessage(`${PREFIX} §eEspera §f${rem}s §eantes de encender otra Batería Suprema.`);
      return;
    }
  } else if (typeId === ITEM_BATERIA_IMPERIAL) {
    if (now < (cdRec.cakeImp || 0)) {
      const rem = Math.max(1, Math.ceil((cdRec.cakeImp - now) / 1000));
      player.sendMessage(`${PREFIX} §eEspera §f${rem}s §eantes de encender otra Batería Imperial (1,000 Tiros).`);
      return;
    }
  } else {
    if (now < cdRec.normal) {
      const rem = Math.max(1, Math.ceil((cdRec.normal - now) / 1000));
      player.sendMessage(`${PREFIX} §eEspera §f${rem}s §eantes de lanzar otra pirotecnia.`);
      return;
    }
  }

  cleanupStaleFireworks();
  const isCastle = CASTLE_ITEM_IDS.has(typeId);
  const isCake = CAKE_ITEM_IDS.has(typeId);
  const isImperial = typeId === ITEM_BATERIA_IMPERIAL;
  let hasActiveImperial = false;
  for (const entry of activeCakes.values()) {
    if (entry.isImperial) { hasActiveImperial = true; break; }
  }
  if (isCastle && activeCastles.size >= MAX_ACTIVE_CASTLES) {
    player.sendMessage(`${PREFIX} §eYa hay §f${MAX_ACTIVE_CASTLES} §ecastillos pirotécnicos activos. Espera a que termine uno.`);
    return;
  }
  if (isCake && hasActiveImperial) {
    player.sendMessage(`${PREFIX} §6★ Hay una §c§lBatería Imperial (1,000 Tiros) §6en curso. Espera a que concluya su espectáculo antes de encender otra batería.`);
    return;
  }
  if (isImperial && activeCakes.size > 0) {
    player.sendMessage(`${PREFIX} §eEspera a que terminen las baterías activas antes de encender la §6§lBatería Imperial (1,000 Tiros)§e.`);
    return;
  }
  if (isCake && activeCakes.size >= MAX_ACTIVE_CAKES) {
    player.sendMessage(`${PREFIX} §eYa hay §f${MAX_ACTIVE_CAKES} §ebaterías pirotécnicas activas. Espera a que termine una.`);
    return;
  }
  if (!isCastle && !isCake && typeId !== ITEM_LUZ_BENGALA && activeFireworks.size >= MAX_ACTIVE_FIREWORKS) {
    player.sendMessage(`${PREFIX} §eYa hay §f${MAX_ACTIVE_FIREWORKS} §epirotecnias activas en el servidor. Espera unos segundos.`);
    return;
  }

  // Consumo atómico de 1 unidad antes de activar (con rollback si falla el spawn)
  const inv = player.getComponent("minecraft:inventory")?.container;
  const slot = player.selectedSlotIndex;
  const held = inv?.getItem(slot);
  if (!inv || !held || held.typeId !== typeId) return;

  const prevAmount = held.amount;
  if (held.amount > 1) {
    held.amount -= 1;
    inv.setItem(slot, held);
  } else {
    inv.setItem(slot, undefined);
  }

  let started = false;
  try {
    if (typeId === ITEM_LUZ_BENGALA) {
      started = runBengalaSequence(player, playerKey);
      if (started) cdRec.bengala = now + FW_COOLDOWN_BENGALA_MS;
    } else if (typeId === ITEM_CEBOLLITA) {
      started = runThrownCebollitaSequence(player);
      if (started) cdRec.normal = now + FW_COOLDOWN_NORMAL_MS;
    } else if (typeId === ITEM_COHETON) {
      started = runThrownCohetonSequence(player);
      if (started) cdRec.normal = now + FW_COOLDOWN_NORMAL_MS;
    } else {
      const groundLoc = getFireworkGroundLocation(player);
      if (typeId === ITEM_XMAS_FIREWORK) {
        started = launchRocketBurstSequence(player.dimension, groundLoc, false);
        if (started) cdRec.normal = now + FW_COOLDOWN_NORMAL_MS;
      } else if (typeId === ITEM_CASTILLO) {
        started = runCastilloChicoSequence(player.dimension, groundLoc);
        if (started) cdRec.castilloChico = now + FW_COOLDOWN_CASTILLO_CHICO_MS;
      } else if (typeId === ITEM_CASTILLO_MEDIANO) {
        started = runCastilloMedianoSequence(player.dimension, groundLoc, player.name);
        if (started) cdRec.castilloMed = now + FW_COOLDOWN_CASTILLO_MEDIANO_MS;
      } else if (typeId === ITEM_CASTILLO_GRANDE) {
        started = runCastilloGrandeSequence(player.dimension, groundLoc, player.name);
        if (started) cdRec.castilloGde = now + FW_COOLDOWN_CASTILLO_GRANDE_MS;
      } else if (isCake) {
        const v = player.getViewDirection();
        const facingYaw = Math.atan2(-v.x, v.z);
        if (typeId === ITEM_BATERIA_CHICA) {
          started = runFireworkCakeSequence(player.dimension, groundLoc, 0, player.name, facingYaw);
          if (started) cdRec.cakeChica = now + FW_COOLDOWN_CAKE_CHICA_MS;
        } else if (typeId === ITEM_BATERIA_MEDIANA) {
          started = runFireworkCakeSequence(player.dimension, groundLoc, 1, player.name, facingYaw);
          if (started) cdRec.cakeMed = now + FW_COOLDOWN_CAKE_MEDIANA_MS;
        } else if (typeId === ITEM_BATERIA_GRANDE) {
          started = runFireworkCakeSequence(player.dimension, groundLoc, 2, player.name, facingYaw);
          if (started) cdRec.cakeGde = now + FW_COOLDOWN_CAKE_GRANDE_MS;
        } else if (typeId === ITEM_BATERIA_SUPREMA) {
          started = runFireworkCakeSequence(player.dimension, groundLoc, 3, player.name, facingYaw);
          if (started) cdRec.cakeSup = now + FW_COOLDOWN_CAKE_SUPREMA_MS;
        } else if (typeId === ITEM_BATERIA_IMPERIAL) {
          started = runFireworkCakeSequence(player.dimension, groundLoc, 4, player.name, facingYaw);
          if (started) cdRec.cakeImp = now + FW_COOLDOWN_CAKE_IMPERIAL_MS;
        }
      }
    }
  } catch (e) {
    started = false;
  }

  if (!started) {
    try {
      const restore = new ItemStack(typeId, prevAmount);
      inv.setItem(slot, restore);
    } catch (e) {}
    player.sendMessage(`${PREFIX} §cNo se pudo encender la pirotecnia aquí. Intenta en un espacio más abierto.`);
    return;
  }

  fireworkCooldowns.set(playerKey, cdRec);
}

// =========================================================================
// 5C. PIÑATA MEXICANA DE 7 PICOS INTERACTIVA (FASE 7B)
// =========================================================================

function spawnPinataFromItem(player) {
  if (!isValidPlayer(player)) return;
  const pKey = String(player.id || player.name).toLowerCase();
  const now = Date.now();
  const lastUse = pinataCooldowns.get(pKey) || 0;
  if (now - lastUse < PINATA_COOLDOWN_MS) {
    const waitSec = Math.ceil((PINATA_COOLDOWN_MS - (now - lastUse)) / 1000);
    player.sendMessage(`${PREFIX} §eEspera §f${waitSec}s §eantes de colgar otra Piñata.`);
    return;
  }
  if (activePinatas.size >= MAX_ACTIVE_PINATAS) {
    player.sendMessage(`${PREFIX} §eYa hay §f${MAX_ACTIVE_PINATAS} §epiñatas activas en el servidor. ¡Rómpanlas primero!`);
    return;
  }

  const inv = player.getComponent("minecraft:inventory")?.container;
  const slot = player.selectedSlotIndex;
  const held = inv?.getItem(slot);
  if (!inv || !held || held.typeId !== ITEM_PINATA) return;

  // Consumo atómico con rollback
  const prevAmount = held.amount;
  if (held.amount > 1) {
    held.amount -= 1;
    inv.setItem(slot, held);
  } else {
    inv.setItem(slot, undefined);
  }

  try {
    const dim = player.dimension;
    const view = player.getViewDirection();
    const loc = player.location;
    const tx = loc.x + view.x * 2.3;
    const tz = loc.z + view.z * 2.3;
    const ty = loc.y + 1.7;
    const spawnLoc = { x: tx, y: ty, z: tz };
    const ent = dim.spawnEntity(ENTITY_PINATA, spawnLoc);
    ent.nameTag = `§e§lPiñata de Posada §f[0/${PINATA_HITS_REQUIRED}]`;
    activePinatas.set(ent.id, {
      id: ent.id,
      dimId: dim.id,
      hits: 0,
      spawnedAt: now,
      lastHitTick: -999,
    });
    pinataCooldowns.set(pKey, now);
    playSoundSafe(player, "block.bamboo.place", { volume: 0.9, pitch: 1.2 });
    player.sendMessage(`${PREFIX} §e¡Piñata de 7 Picos colgada! §7Golpéala §f${PINATA_HITS_REQUIRED} veces §7para romperla y soltar dulces.`);
  } catch (e) {
    try {
      const rollback = new ItemStack(ITEM_PINATA, prevAmount);
      inv.setItem(slot, rollback);
    } catch (e2) {}
    player.sendMessage(`${PREFIX} §cNo se pudo colgar la piñata aquí. Intenta en un espacio más abierto.`);
  }
}

function handlePinataHit(player, entity) {
  try {
    if (!isValidPlayer(player) || !entity || !entity.isValid || entity.typeId !== ENTITY_PINATA) return;
    let state = activePinatas.get(entity.id);
    if (!state) {
      state = { id: entity.id, dimId: entity.dimension.id, hits: 0, spawnedAt: Date.now(), lastHitTick: -999 };
      activePinatas.set(entity.id, state);
    }
    const nowTick = system.currentTick;
    if (nowTick - state.lastHitTick < 8) return;
    state.lastHitTick = nowTick;
    state.hits += 1;

    const dim = entity.dimension;
    const loc = entity.location;

    if (state.hits < PINATA_HITS_REQUIRED) {
      try { entity.nameTag = `§e§lPiñata de Posada §f[${state.hits}/${PINATA_HITS_REQUIRED}]`; } catch (e) {}
      try { entity.triggerEvent("fcx:shake_on"); } catch (e) {}
      const eid = entity.id;
      system.runTimeout(() => {
        try {
          const ent = world.getEntity(eid);
          if (ent && ent.isValid) ent.triggerEvent("fcx:shake_off");
        } catch (e) {}
      }, 10);

      playSoundSafe(player, "block.bamboo.hit", { volume: 0.9, pitch: 0.9 + state.hits * 0.1 });
      playSoundSafe(player, "note.bass", { volume: 0.6, pitch: 0.8 + state.hits * 0.12 });
      for (let i = 0; i < 6; i++) {
        spawnParticleSafe(dim, "fcx:cebollita_spark", {
          x: loc.x + (Math.random() - 0.5) * 1.1,
          y: loc.y + 0.6 + Math.random() * 0.8,
          z: loc.z + (Math.random() - 0.5) * 1.1,
        });
      }
      return;
    }

    // 6.º golpe: ¡Romper piñata y soltar lluvia de dulces!
    activePinatas.delete(entity.id);
    try { entity.remove(); } catch (e) {}

    for (let i = 0; i < 16; i++) {
      spawnParticleSafe(dim, "fcx:cebollita_spark", {
        x: loc.x + (Math.random() - 0.5) * 2.2,
        y: loc.y + 0.5 + Math.random() * 1.4,
        z: loc.z + (Math.random() - 0.5) * 2.2,
      });
    }
    spawnParticleSafe(dim, "minecraft:totem_particle", { x: loc.x, y: loc.y + 0.8, z: loc.z });

    const candyDrops = [
      { id: ITEM_CANDY_CANE, count: 2 },
      { id: ITEM_COOKIE, count: 2 },
      { id: ITEM_BUNUELO, count: 2 },
      { id: ITEM_CHOCOLATE, count: 1 },
    ];
    for (const drop of candyDrops) {
      try {
        dim.spawnItem(new ItemStack(drop.id, drop.count), {
          x: loc.x + (Math.random() - 0.5) * 1.6,
          y: loc.y + 0.6,
          z: loc.z + (Math.random() - 0.5) * 1.6,
        });
      } catch (e) {}
    }

    // Bono directo de 15-25 candy_canes a jugadores cercanos en radio 8
    const nearby = dim.getPlayers({ location: loc, maxDistance: 8 });
    for (const p of nearby) {
      if (!isValidPlayer(p)) continue;
      const bonus = 15 + Math.floor(Math.random() * 11);
      addCandyCanes(p, bonus);
      playSoundSafe(p, "firework.twinkle", { volume: 0.9, pitch: 1.2 });
      playJingle(p, "gift");
      p.sendMessage(`${PREFIX} §e§l¡DALE, DALE, DALE! §a${player.name} §frompió la Piñata. Recibiste §c+${bonus} Bastones §fy lluvia de dulces.`);
    }
  } catch (e) {
    console.warn(`[FCX Navidad] Error en handlePinataHit: ${e}`);
  }
}

world.afterEvents.entityHitEntity.subscribe((event) => {
  try {
    const damager = event?.damagingEntity;
    const hit = event?.hitEntity;
    if (!damager || damager.typeId !== "minecraft:player") return;
    if (!hit || !hit.isValid) return;
    if (hit.typeId === ENTITY_GIFT) {
      system.run(() => claimAirdropEntity(damager, hit));
      return;
    }
    if (hit.typeId === ENTITY_PINATA) {
      system.run(() => handlePinataHit(damager, hit));
      return;
    }
    if (hit.typeId === ENTITY_PIROTECNIA_STALL) {
      if (isChristmasAdmin(damager) && damager.isSneaking) return;
      system.run(() => openFireworksStallCatalog(damager, hit));
    }
  } catch (e) {}
});

system.runInterval(() => {
  if (activePinatas.size === 0) return;
  const now = Date.now();
  for (const [id, st] of activePinatas.entries()) {
    try {
      const ent = world.getEntity(id);
      if (!ent || !ent.isValid) {
        activePinatas.delete(id);
        continue;
      }
      if (now - st.spawnedAt >= PINATA_TTL_MS) {
        ent.remove();
        activePinatas.delete(id);
      }
    } catch (e) {
      activePinatas.delete(id);
    }
  }
}, 200);

world.afterEvents.itemUse.subscribe((event) => {
  try {
    const player = event?.source;
    const item = event?.itemStack;
    if (!isValidPlayer(player) || !item) return;

    if (TOY_ITEM_IDS.has(item.typeId)) {
      handleToyItemUse(player, item);
      return;
    }

    if (item.typeId === ITEM_PINATA) {
      spawnPinataFromItem(player);
      return;
    }

    if (FERIA_9B_ITEM_IDS.has(item.typeId)) {
      handleFeria9BItemUse(player, item);
      return;
    }

    if (FIREWORK_ITEM_IDS.has(item.typeId)) {
      handleFireworkItemUse(player, item);
      return;
    }

    if (item.typeId !== ITEM_GIFT) return;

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

      playChristmasJingle(player, "gift");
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
  if (target.typeId !== ENTITY_GIFT) return;
  const entityId = target.id;
  if (!entityId || claimedGiftEntityIds.has(entityId)) return;
  claimedGiftEntityIds.add(entityId);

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

    for (let i = 0; i < 12; i++) {
      spawnParticleSafe(dim, "minecraft:villager_happy", {
        x: loc.x + (Math.random() - 0.5) * 1.6,
        y: loc.y + 0.6 + Math.random() * 1.2,
        z: loc.z + (Math.random() - 0.5) * 1.6,
      });
    }
    playChristmasJingle(player, "gift");

    player.sendMessage(
      `${PREFIX} §a¡Abriste el Regalo de Santa! Recibiste §c+${candyBonus} Bastones§a, §e3x Galletas${bonusLabel}§a.`
    );
    if (dropped) {
      player.sendMessage(`${PREFIX} §eAlgunos ítems cayeron al suelo porque tu inventario estaba lleno.`);
    }
    world.sendMessage(`${PREFIX} §e${player.name} §fencontró y abrió un §cRegalo de Santa§f.`);
  } finally {
    system.runTimeout(() => claimedGiftEntityIds.delete(entityId), 60);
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

    // Ciclo de expiración y programación del Mini-Jefe 3D: Rey de la Escarcha
    tickFrostBossLifecycle(now);
  } catch (e) {
    console.warn(`[FCX Navidad] Error en ciclo de Airdrops/Jefe: ${e}`);
  }
}, 100);

// =========================================================================
// 7. SISTEMA UNIFICADO DE 3 MINI-JEFES 3D NAVIDEÑOS (ROTACIÓN FASE 7C)
// =========================================================================

function getBossConfig() {
  const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, "world", BOSS_CONFIG_KEY);
  const parsed = globalThis.__sqlite_read_json_v3__(raw, null);
  if (!parsed || typeof parsed !== "object") {
    return { autoEnabled: true, lastIndex: -1 };
  }
  return {
    autoEnabled: parsed.autoEnabled !== false,
    lastIndex: Number.isInteger(parsed.lastIndex) ? parsed.lastIndex : -1,
  };
}

function setBossConfig(config) {
  const cur = getBossConfig();
  globalThis.__sqlite_set_prop_v2__(
    ADDON_ID,
    "world",
    BOSS_CONFIG_KEY,
    JSON.stringify({
      autoEnabled: config.autoEnabled !== undefined ? Boolean(config.autoEnabled) : cur.autoEnabled,
      lastIndex: Number.isInteger(config.lastIndex) ? config.lastIndex : cur.lastIndex,
    })
  );
}

function clearActiveBossState() {
  activeBoss = null;
  bossDamageMap.clear();
}

function pickNextBossSpec(requestedTypeId = null) {
  if (requestedTypeId && BOSS_ROSTER_BY_ID.has(requestedTypeId)) {
    const idx = BOSS_ROSTER.findIndex((b) => b.typeId === requestedTypeId);
    return { spec: BOSS_ROSTER_BY_ID.get(requestedTypeId), idx };
  }
  const cfg = getBossConfig();
  const nextIdx = (cfg.lastIndex + 1 + BOSS_ROSTER.length) % BOSS_ROSTER.length;
  return { spec: BOSS_ROSTER[nextIdx], idx: nextIdx };
}

function spawnChristmasBoss(preferredLocation = null, triggeredBy = "automático", requestedTypeId = null) {
  if (activeBoss) {
    const existing = world.getEntity(activeBoss.id);
    if (existing && existing.isValid) {
      return { ok: false, reason: `Ya hay un jefe activo en el mundo (${activeBoss.name}).` };
    }
    clearActiveBossState();
  }

  let dim;
  let spawnLoc = null;

  if (preferredLocation && preferredLocation.dimension) {
    dim = preferredLocation.dimension;
    spawnLoc = {
      x: preferredLocation.x,
      y: preferredLocation.y,
      z: preferredLocation.z,
    };
  } else {
    try {
      dim = world.getDimension("minecraft:overworld");
    } catch (e) {
      return { ok: false, reason: "Overworld no disponible." };
    }
    const overworldPlayers = world.getAllPlayers().filter(
      (p) => isValidPlayer(p) && p.dimension?.id === "minecraft:overworld"
    );
    if (triggeredBy === "automático" && overworldPlayers.length < 2) {
      return { ok: false, reason: "Se requieren al menos 2 jugadores en Overworld." };
    }
    if (overworldPlayers.length === 0) {
      return { ok: false, reason: "No hay jugadores en el Overworld." };
    }
    const chosen = overworldPlayers[randomInt(0, overworldPlayers.length - 1)];
    spawnLoc = findSafeAirdropLocation(dim, chosen.location);
    if (!spawnLoc) {
      return { ok: false, reason: "No se encontró una superficie segura en chunks cargados." };
    }
  }

  const { spec, idx } = pickNextBossSpec(requestedTypeId);

  try {
    const boss = dim.spawnEntity(spec.typeId, spawnLoc);
    boss.nameTag = spec.nameTag;

    const now = Date.now();
    activeBoss = {
      id: boss.id,
      typeId: spec.typeId,
      name: spec.name,
      color: spec.color,
      x: Math.floor(spawnLoc.x),
      y: Math.floor(spawnLoc.y),
      z: Math.floor(spawnLoc.z),
      dimensionId: dim.id,
      spawnedAt: now,
      expiresAt: now + BOSS_TTL_MS,
      nextAbilityTick: system.currentTick + 70,
      nextAntiCamperTick: system.currentTick + 80,
      busyUntilTick: 0,
      phase: 1,
      abilitySeq: 0,
      scaledForGroup: false,
      phase3AddsSpawned: false,
    };
    bossDamageMap.clear();
    nextScheduledBossAt = now + BOSS_INTERVAL_MS;
    setBossConfig({ lastIndex: idx });

    spawnParticleSafe(dim, "fcx:boss_phase_aura", {
      x: spawnLoc.x,
      y: spawnLoc.y + 0.3,
      z: spawnLoc.z,
    });
    world.sendMessage(
      `${PREFIX} ${spec.color}§l¡HA APARECIDO ${spec.name.toUpperCase()} (${spec.hpLabel})! §fEn §eX: ${activeBoss.x}, Y: ${activeBoss.y}, Z: ${activeBoss.z} §7(Overworld). ¡Combate de 3 fases — derrota al jefe en equipo!`
    );
    applyBossGroupScaling(boss, spec);
    for (const p of world.getAllPlayers()) {
      playSoundSafe(p, "mob.wither.spawn", { volume: 0.55, pitch: spec.typeId === ENTITY_KRAMPUS_BOSS ? 0.85 : 1.35 });
    }
    console.warn(`[FCX Navidad] ${spec.name} (${triggeredBy}) en ${activeBoss.x}, ${activeBoss.y}, ${activeBoss.z}`);
    return { ok: true, record: activeBoss };
  } catch (e) {
    console.warn(`[FCX Navidad] Error invocando ${spec.name}: ${e}`);
    return { ok: false, reason: String(e) };
  }
}

function tickFrostBossLifecycle(now) {
  if (activeBoss) {
    const entity = world.getEntity(activeBoss.id);
    if (entity && entity.isValid) {
      activeBoss.x = Math.floor(entity.location.x);
      activeBoss.y = Math.floor(entity.location.y);
      activeBoss.z = Math.floor(entity.location.z);
    }
    if (now >= activeBoss.expiresAt) {
      if (entity && entity.isValid) {
        try { entity.remove(); } catch (e) {}
      }
      const spec = BOSS_ROSTER_BY_ID.get(activeBoss.typeId) || BOSS_ROSTER[0];
      world.sendMessage(`${PREFIX} ${spec.retreatMsg}`);
      clearActiveBossState();
    }
    return;
  }

  const cfg = getBossConfig();
  if (cfg.autoEnabled && now >= nextScheduledBossAt) {
    const res = spawnChristmasBoss(null, "automático");
    if (!res.ok) {
      // Reintentar en 5 minutos si faltan jugadores o chunk seguro
      nextScheduledBossAt = now + 5 * 60 * 1000;
    }
  }
}

function isCombatTargetPlayer(player) {
  if (!isValidPlayer(player)) return false;
  try {
    const gm = player.getGameMode();
    if (
      gm === GameMode.Creative ||
      gm === GameMode.Spectator ||
      gm === "creative" ||
      gm === "spectator"
    ) {
      return false;
    }
  } catch (e) {}
  return true;
}

function getCombatPlayersNear(dim, location, maxDistance) {
  try {
    const list = dim.getPlayers({ location, maxDistance });
    return list.filter((p) => isCombatTargetPlayer(p));
  } catch (e) {
    return [];
  }
}

function safeKnockback(entity, dx, dz, horiz, vert) {
  if (!entity || !entity.isValid) return;
  const len = Math.sqrt(dx * dx + dz * dz) || 1;
  try {
    entity.applyKnockback({ x: (dx / len) * horiz, z: (dz / len) * horiz }, vert);
  } catch (e) {
    try {
      entity.applyKnockback(dx / len, dz / len, horiz, vert);
    } catch (e2) {}
  }
}

function safeBossImpulse(boss, vx, vy, vz) {
  if (!boss || !boss.isValid) return;
  try {
    boss.applyImpulse({ x: vx, y: vy, z: vz });
  } catch (e) {}
}

function safeApplyBossDamage(target, amount, boss) {
  if (!isCombatTargetPlayer(target) || amount <= 0) return;
  try {
    const opts = { cause: EntityDamageCause.entityAttack };
    if (boss && boss.isValid) opts.damagingEntity = boss;
    target.applyDamage(amount, opts);
  } catch (e) {}
}

function sendBossActionBar(players, text) {
  for (const p of players) {
    if (!isValidPlayer(p)) continue;
    try {
      p.onScreenDisplay.setActionBar(text);
    } catch (e) {}
  }
}

function spawnParticleBeam(dim, particleId, fromLoc, toLoc, steps = 6) {
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    spawnParticleSafe(dim, particleId, {
      x: fromLoc.x + (toLoc.x - fromLoc.x) * t,
      y: fromLoc.y + (toLoc.y - fromLoc.y) * t,
      z: fromLoc.z + (toLoc.z - fromLoc.z) * t,
    });
  }
}

function applyBossGroupScaling(boss, spec) {
  if (!activeBoss || activeBoss.scaledForGroup || !boss || !boss.isValid) return;
  const group = getCombatPlayersNear(boss.dimension, boss.location, 32);
  if (group.length < 3) return;
  activeBoss.scaledForGroup = true;
  const absAmp = group.length >= 6 ? 2 : 1;
  try {
    boss.addEffect("resistance", 3600, { amplifier: 0, showParticles: false });
    boss.addEffect("absorption", 2400, { amplifier: absAmp, showParticles: false });
  } catch (e) {}
  world.sendMessage(
    `${PREFIX} ${spec.color}§l[Escalado Grupal] §f${group.length} jugadores detectados cerca de §e${spec.name}§f: el jefe fortalece su coraza invernal.`
  );
}

function triggerBossPhaseTransitions(boss, spec) {
  if (!activeBoss || !boss || !boss.isValid) return;
  const health = boss.getComponent("minecraft:health");
  if (!health || health.effectiveMax <= 0) return;
  const ratio = health.currentValue / health.effectiveMax;
  const loc = boss.location;
  const dim = boss.dimension;

  // Fase 2 (<= 70% HP — Despertar)
  if (activeBoss.phase < 2 && ratio <= 0.70) {
    activeBoss.phase = 2;
    spawnParticleSafe(dim, "fcx:boss_phase_aura", { x: loc.x, y: loc.y + 0.4, z: loc.z });
    try {
      boss.addEffect("speed", 6000, { amplifier: 0, showParticles: true });
    } catch (e) {}
    const audience = getCombatPlayersNear(dim, loc, 36);
    for (const p of audience) {
      playSoundSafe(p, "mob.enderdragon.growl", { volume: 0.7, pitch: 0.95 });
    }
    world.sendMessage(
      `${PREFIX} ${spec.color}§l¡${spec.name} entra en FASE 2 — DESPERTAR (<70% HP)! §7Acelera sus ataques y desbloquea su habilidad secundaria.`
    );
  }

  // Fase 3 (<= 35% HP — Furia Final)
  if (activeBoss.phase < 3 && ratio <= 0.35) {
    activeBoss.phase = 3;
    spawnParticleSafe(dim, "fcx:boss_phase_aura", { x: loc.x, y: loc.y + 0.4, z: loc.z });
    spawnParticleSafe(dim, "fcx:boss_phase_aura", { x: loc.x, y: loc.y + 1.4, z: loc.z });
    const audience = getCombatPlayersNear(dim, loc, 36);
    for (const p of audience) {
      playSoundSafe(p, "mob.wither.spawn", { volume: 0.65, pitch: 1.15 });
      playSoundSafe(p, "mob.enderdragon.growl", { volume: 0.75, pitch: 0.8 });
    }

    if (!activeBoss.phase3AddsSpawned) {
      activeBoss.phase3AddsSpawned = true;
      if (spec.typeId === ENTITY_FROST_BOSS) {
        world.sendMessage(
          `${PREFIX} §b§l¡${spec.name} entra en FASE 3 — FURIA FINAL (<35% HP)! §7Invoca Llamado Invernal (3 Strays) y refuerza su escudo de hielo.`
        );
        try {
          boss.addEffect("resistance", 240, { amplifier: 0, showParticles: true });
        } catch (e) {}
        for (let i = 0; i < BOSS_MAX_STRAYS; i++) {
          const ang = (Math.PI * 2 * i) / BOSS_MAX_STRAYS;
          try {
            dim.spawnEntity("minecraft:stray", {
              x: loc.x + Math.cos(ang) * 3.5,
              y: loc.y + 0.5,
              z: loc.z + Math.sin(ang) * 3.5,
            });
          } catch (e) {}
        }
      } else if (spec.typeId === ENTITY_KRAMPUS_BOSS) {
        world.sendMessage(
          `${PREFIX} §c§l¡${spec.name} entra en FASE 3 — FURIA FINAL (<35% HP)! §7Desata Cadenas del Invierno, invoca 3 Esqueletos Wither y atrae a sus presas.`
        );
        try {
          boss.addEffect("speed", 300, { amplifier: 1, showParticles: true });
        } catch (e) {}
        for (let i = 0; i < BOSS_MAX_KRAMPUS_MINIONS; i++) {
          const ang = (Math.PI * 2 * i) / BOSS_MAX_KRAMPUS_MINIONS;
          try {
            dim.spawnEntity("minecraft:wither_skeleton", {
              x: loc.x + Math.cos(ang) * 3.2,
              y: loc.y + 0.5,
              z: loc.z + Math.sin(ang) * 3.2,
            });
          } catch (e) {}
        }
        for (const p of getCombatPlayersNear(dim, loc, 14)) {
          const dx = loc.x - p.location.x;
          const dz = loc.z - p.location.z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist > 4.5) {
            safeKnockback(p, dx, dz, 0.9, 0.22);
            playSoundSafe(p, "mob.wither.hurt", { volume: 0.7, pitch: 0.8 });
          }
        }
      } else {
        world.sendMessage(
          `${PREFIX} §f§l¡${spec.name} entra en FASE 3 — FURIA FINAL (<35% HP)! §7Activa Coraza Glacial (+100 HP) e invoca 3 Strays.`
        );
        try {
          health.setCurrentValue(Math.min(health.effectiveMax, health.currentValue + 100));
          boss.addEffect("resistance", 200, { amplifier: 0, showParticles: true });
        } catch (e) {}
        for (let i = 0; i < BOSS_MAX_STRAYS; i++) {
          const ang = (Math.PI * 2 * i) / BOSS_MAX_STRAYS;
          try {
            dim.spawnEntity("minecraft:stray", {
              x: loc.x + Math.cos(ang) * 3.8,
              y: loc.y + 0.5,
              z: loc.z + Math.sin(ang) * 3.8,
            });
          } catch (e) {}
        }
      }
    }
  }
}

function tryBossAntiCamper(boss, spec, nearbyPlayers) {
  if (!activeBoss || system.currentTick < (activeBoss.nextAntiCamperTick || 0)) return false;
  const loc = boss.location;
  let camper = null;
  let bestDist = Infinity;
  for (const p of nearbyPlayers) {
    const dy = p.location.y - loc.y;
    if (dy < 3.2) continue;
    const dx = p.location.x - loc.x;
    const dz = p.location.z - loc.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist <= 16 && dist < bestDist) {
      bestDist = dist;
      camper = p;
    }
  }
  if (!camper) return false;

  activeBoss.nextAntiCamperTick = system.currentTick + 100; // ~5s
  const dim = boss.dimension;
  const isFire = spec.typeId === ENTITY_KRAMPUS_BOSS;
  const marked = { x: camper.location.x, y: camper.location.y, z: camper.location.z };
  const bossId = boss.id;
  const targetId = camper.id;
  const phase = activeBoss.phase || 1;

  spawnParticleSafe(dim, isFire ? "fcx:boss_telegraph_fire" : "fcx:boss_telegraph_ice", {
    x: marked.x,
    y: marked.y + 0.15,
    z: marked.z,
  });
  sendBossActionBar([camper], `${spec.color}⚠ ¡${spec.name} detectó tu torre! ¡Muévete!`);
  playSoundSafe(camper, "mob.blaze.shoot", { volume: 0.75, pitch: isFire ? 0.75 : 1.25 });

  system.runTimeout(() => {
    const b = world.getEntity(bossId);
    if (!b || !b.isValid) return;
    const bHead = { x: b.location.x, y: b.location.y + 2.0, z: b.location.z };
    const tgt = world.getEntity(targetId);
    const impact = (tgt && isCombatTargetPlayer(tgt))
      ? { x: tgt.location.x, y: tgt.location.y + 0.8, z: tgt.location.z }
      : { x: marked.x, y: marked.y + 0.5, z: marked.z };

    spawnParticleBeam(dim, isFire ? "fcx:cebollita_spark" : "minecraft:snowflake_particle", bHead, impact, 7);
    spawnParticleSafe(dim, isFire ? "fcx:boss_coal_burst" : "fcx:boss_shockwave_frost", impact);

    const hitPlayers = getCombatPlayersNear(dim, impact, 3.2);
    const dmg = phase >= 3 ? 7 : phase === 2 ? 6 : 5;
    for (const hp of hitPlayers) {
      safeApplyBossDamage(hp, dmg, b);
      safeKnockback(hp, hp.location.x - b.location.x, hp.location.z - b.location.z, 1.05, 0.35);
      playSoundSafe(hp, isFire ? "random.explode" : "random.glass", { volume: 0.65, pitch: 1.1 });
    }
  }, 16); // 0.8s telegraph
  return true;
}

function runFrostGolemAbility(boss, spec, nearbyPlayers, phase, useSecondary) {
  const dim = boss.dimension;
  const bossId = boss.id;

  if (useSecondary) {
    // Picos de Escarcha (Fase 2+): marca hasta 3 jugadores (1.2s telegraph)
    const targets = nearbyPlayers.slice(0, 3);
    const marks = targets.map((p) => ({ x: p.location.x, y: p.location.y, z: p.location.z }));
    sendBossActionBar(nearbyPlayers, "§b❄ ¡Picos de Escarcha bajo tus pies! ¡Muévete >2.5 bloques!");
    for (const m of marks) {
      spawnParticleSafe(dim, "fcx:boss_telegraph_ice", { x: m.x, y: m.y + 0.12, z: m.z });
    }
    for (const p of nearbyPlayers) {
      playSoundSafe(p, "note.chime", { volume: 0.75, pitch: 1.6 });
    }
    activeBoss.busyUntilTick = system.currentTick + 26;

    system.runTimeout(() => {
      const b = world.getEntity(bossId);
      if (!b || !b.isValid) return;
      for (const m of marks) {
        spawnParticleSafe(dim, "fcx:boss_shockwave_frost", { x: m.x, y: m.y + 0.2, z: m.z });
        spawnParticleSafe(dim, "minecraft:snowflake_particle", { x: m.x, y: m.y + 1.0, z: m.z });
        for (const p of getCombatPlayersNear(dim, m, 2.5)) {
          safeApplyBossDamage(p, 8, b);
          try {
            p.addEffect("slowness", 50, { amplifier: 2, showParticles: true });
          } catch (e) {}
          playSoundSafe(p, "random.glass", { volume: 0.7, pitch: 0.8 });
        }
      }
    }, 24);
    return;
  }

  // Salto Aplastante Glacial (1.1s telegraph -> salto -> caída +0.55s)
  const target = nearbyPlayers[0];
  const loc = boss.location;
  spawnParticleSafe(dim, "fcx:boss_telegraph_ice", { x: loc.x, y: loc.y + 0.15, z: loc.z });
  sendBossActionBar(nearbyPlayers, "§b❄ ¡Salto Aplastante Glacial! ¡Prepárate para esquivar!");
  for (const p of nearbyPlayers) {
    playSoundSafe(p, "random.glass", { volume: 0.65, pitch: 1.35 });
  }
  activeBoss.busyUntilTick = system.currentTick + 36;
  const targetId = target.id;

  system.runTimeout(() => {
    const b = world.getEntity(bossId);
    if (!b || !b.isValid) return;
    const tgt = world.getEntity(targetId);
    const bLoc = b.location;
    if (tgt && isCombatTargetPlayer(tgt)) {
      const dx = tgt.location.x - bLoc.x;
      const dz = tgt.location.z - bLoc.z;
      const dist = Math.sqrt(dx * dx + dz * dz) || 1;
      const speed = Math.min(1.25, Math.max(0.55, dist * 0.14));
      safeBossImpulse(b, (dx / dist) * speed, 0.72, (dz / dist) * speed);
    } else {
      safeBossImpulse(b, 0, 0.68, 0);
    }
    for (const p of getCombatPlayersNear(dim, bLoc, 16)) {
      playSoundSafe(p, "mob.irongolem.throw", { volume: 0.8, pitch: 0.75 });
    }

    system.runTimeout(() => {
      const b2 = world.getEntity(bossId);
      if (!b2 || !b2.isValid) return;
      const land = b2.location;
      spawnParticleSafe(dim, "fcx:boss_shockwave_frost", { x: land.x, y: land.y + 0.2, z: land.z });
      const dmg = phase === 1 ? 7 : phase === 2 ? 8 : 10;
      for (const p of getCombatPlayersNear(dim, land, 7.0)) {
        safeApplyBossDamage(p, dmg, b2);
        try {
          p.addEffect("slowness", 80, { amplifier: 1, showParticles: true });
        } catch (e) {}
        safeKnockback(p, p.location.x - land.x, p.location.z - land.z, 0.92, 0.34);
        playSoundSafe(p, "mob.irongolem.death", { volume: 0.75, pitch: 0.85 });
      }
    }, 11);
  }, 22);
}

function runKrampusAbility(boss, spec, nearbyPlayers, phase, useSecondary) {
  const dim = boss.dimension;
  const bossId = boss.id;

  if (useSecondary) {
    // Lluvia de Carbón Ardiente (Fase 2+): 3 zonas marcadas (1.1s telegraph)
    const zones = [];
    for (let i = 0; i < 3; i++) {
      const base = nearbyPlayers[i % nearbyPlayers.length].location;
      const offAng = (Math.PI * 2 * i) / 3 + Math.random() * 0.6;
      const offR = nearbyPlayers.length === 1 && i > 0 ? 2.4 : 0.4;
      zones.push({
        x: base.x + Math.cos(offAng) * offR,
        y: base.y,
        z: base.z + Math.sin(offAng) * offR,
      });
    }
    sendBossActionBar(nearbyPlayers, "§c🔥 ¡Lluvia de Carbón Ardiente! ¡Sal de los círculos rojos!");
    for (const z of zones) {
      spawnParticleSafe(dim, "fcx:boss_telegraph_fire", { x: z.x, y: z.y + 0.12, z: z.z });
    }
    for (const p of nearbyPlayers) {
      playSoundSafe(p, "fire.ignite", { volume: 0.75, pitch: 0.85 });
    }
    activeBoss.busyUntilTick = system.currentTick + 24;

    system.runTimeout(() => {
      const b = world.getEntity(bossId);
      if (!b || !b.isValid) return;
      for (const z of zones) {
        spawnParticleSafe(dim, "fcx:boss_coal_burst", { x: z.x, y: z.y + 0.4, z: z.z });
        spawnParticleSafe(dim, "minecraft:basic_smoke_particle", { x: z.x, y: z.y + 0.6, z: z.z });
        for (const p of getCombatPlayersNear(dim, z, 2.8)) {
          safeApplyBossDamage(p, 7, b);
          safeKnockback(p, p.location.x - z.x, p.location.z - z.z, 0.85, 0.30);
          playSoundSafe(p, "random.explode", { volume: 0.65, pitch: 1.15 });
        }
      }
    }, 22);
    return;
  }

  // Embestida Sombría (0.95s telegraph -> dash veloz -> impacto radio 3.5)
  const target = nearbyPlayers[0];
  const loc = boss.location;
  spawnParticleSafe(dim, "fcx:boss_telegraph_fire", { x: loc.x, y: loc.y + 0.15, z: loc.z });
  sendBossActionBar(nearbyPlayers, "§c🔥 ¡Krampus prepara Embestida Sombría! ¡Cuidado!");
  for (const p of nearbyPlayers) {
    playSoundSafe(p, "mob.ravager.roar", { volume: 0.7, pitch: 0.82 });
  }
  activeBoss.busyUntilTick = system.currentTick + 32;
  const targetId = target.id;

  system.runTimeout(() => {
    const b = world.getEntity(bossId);
    if (!b || !b.isValid) return;
    const tgt = world.getEntity(targetId);
    const bLoc = b.location;
    if (tgt && isCombatTargetPlayer(tgt)) {
      const dx = tgt.location.x - bLoc.x;
      const dz = tgt.location.z - bLoc.z;
      const dist = Math.sqrt(dx * dx + dz * dz) || 1;
      safeBossImpulse(b, (dx / dist) * 1.45, 0.30, (dz / dist) * 1.45);
    }
    for (const trailTick of [2, 5, 8]) {
      system.runTimeout(() => {
        const bt = world.getEntity(bossId);
        if (!bt || !bt.isValid) return;
        spawnParticleSafe(dim, "fcx:cebollita_spark", { x: bt.location.x, y: bt.location.y + 1.0, z: bt.location.z });
      }, trailTick);
    }
    system.runTimeout(() => {
      const b2 = world.getEntity(bossId);
      if (!b2 || !b2.isValid) return;
      const hitLoc = b2.location;
      spawnParticleSafe(dim, "fcx:boss_coal_burst", { x: hitLoc.x, y: hitLoc.y + 1.0, z: hitLoc.z });
      const dmg = phase === 1 ? 8 : phase === 2 ? 9 : 11;
      for (const p of getCombatPlayersNear(dim, hitLoc, 3.6)) {
        safeApplyBossDamage(p, dmg, b2);
        try {
          p.addEffect("wither", 60, { amplifier: 0, showParticles: true });
          p.addEffect("darkness", 50, { amplifier: 0, showParticles: false });
        } catch (e) {}
        safeKnockback(p, p.location.x - hitLoc.x, p.location.z - hitLoc.z, 0.78, 0.25);
        playSoundSafe(p, "mob.wither.hurt", { volume: 0.75, pitch: 0.85 });
      }
    }, 9);
  }, 19);
}

function runSnowColossusAbility(boss, spec, nearbyPlayers, phase, useSecondary) {
  const dim = boss.dimension;
  const bossId = boss.id;

  if (useSecondary) {
    // Ventisca Empujadora (Fase 2+): 1.2s telegraph -> pulso ciclónico radio 10
    const loc = boss.location;
    spawnParticleSafe(dim, "fcx:boss_blizzard_vortex", { x: loc.x, y: loc.y + 0.5, z: loc.z });
    sendBossActionBar(nearbyPlayers, "§b🌪 ¡Ventisca Empujadora del Coloso! ¡Aléjate!");
    for (const p of nearbyPlayers) {
      playSoundSafe(p, "weather.rain", { volume: 0.65, pitch: 0.75 });
    }
    activeBoss.busyUntilTick = system.currentTick + 26;

    system.runTimeout(() => {
      const b = world.getEntity(bossId);
      if (!b || !b.isValid) return;
      const bLoc = b.location;
      spawnParticleSafe(dim, "fcx:boss_blizzard_vortex", { x: bLoc.x, y: bLoc.y + 0.6, z: bLoc.z });
      spawnParticleSafe(dim, "fcx:boss_shockwave_frost", { x: bLoc.x, y: bLoc.y + 0.25, z: bLoc.z });
      const dmg = phase >= 3 ? 8 : 6;
      for (const p of getCombatPlayersNear(dim, bLoc, 10.0)) {
        safeApplyBossDamage(p, dmg, b);
        try {
          p.addEffect("slowness", 80, { amplifier: 1, showParticles: true });
        } catch (e) {}
        safeKnockback(p, p.location.x - bLoc.x, p.location.z - bLoc.z, 1.45, 0.38);
        playSoundSafe(p, "mob.snowgolem.shoot", { volume: 0.85, pitch: 0.65 });
      }
    }, 24);
    return;
  }

  // Descarga de Bolas de Nieve Pesadas: 3 ráfagas dirigidas (0.35s entre cada una)
  sendBossActionBar(nearbyPlayers, "§f❄ ¡Descarga de Bolas de Nieve Pesadas! ¡Muévete lateralmente!");
  activeBoss.busyUntilTick = system.currentTick + 26;
  const dmg = phase === 1 ? 5 : phase === 2 ? 6 : 7;

  for (let burst = 0; burst < 3; burst++) {
    system.runTimeout(() => {
      const b = world.getEntity(bossId);
      if (!b || !b.isValid) return;
      const bLoc = b.location;
      const candidates = getCombatPlayersNear(dim, bLoc, 18);
      if (candidates.length === 0) return;
      const tgt = candidates[burst % candidates.length];
      const bHead = { x: bLoc.x, y: bLoc.y + 2.2, z: bLoc.z };
      const aim = { x: tgt.location.x, y: tgt.location.y + 0.9, z: tgt.location.z };
      spawnParticleBeam(dim, "minecraft:snowflake_particle", bHead, aim, 7);
      spawnParticleSafe(dim, "fcx:boss_shockwave_frost", aim);
      for (const p of getCombatPlayersNear(dim, aim, 2.6)) {
        safeApplyBossDamage(p, dmg, b);
        try {
          p.addEffect("slowness", 60, { amplifier: 0, showParticles: true });
        } catch (e) {}
        safeKnockback(p, p.location.x - bLoc.x, p.location.z - bLoc.z, 0.78, 0.24);
        playSoundSafe(p, "mob.snowgolem.shoot", { volume: 0.75, pitch: 0.8 + burst * 0.1 });
      }
    }, 8 + burst * 7);
  }
}

// Motor de Combate 2.0 de los 3 Jefes Navideños (3 fases, anti-camper y habilidades telegrafiadas)
system.runInterval(() => {
  try {
    if (!activeBoss) return;
    const boss = world.getEntity(activeBoss.id);
    if (!boss || !boss.isValid) return;

    const spec = BOSS_ROSTER_BY_ID.get(activeBoss.typeId) || BOSS_ROSTER[0];
    const loc = boss.location;
    const dim = boss.dimension;
    activeBoss.x = Math.floor(loc.x);
    activeBoss.y = Math.floor(loc.y);
    activeBoss.z = Math.floor(loc.z);

    // 1. Escalado grupal y transiciones de fase (1 -> 2 -> 3)
    applyBossGroupScaling(boss, spec);
    triggerBossPhaseTransitions(boss, spec);

    const nearbyPlayers = getCombatPlayersNear(dim, loc, spec.abilityRadius);
    if (nearbyPlayers.length === 0) return;

    // 2. Mecánica Anti-Camper / Anti-Torre
    tryBossAntiCamper(boss, spec, nearbyPlayers);

    // 3. Ciclo de habilidades telegrafiadas según fase
    if (system.currentTick < (activeBoss.nextAbilityTick || 0)) return;
    if (system.currentTick < (activeBoss.busyUntilTick || 0)) return;

    const phase = activeBoss.phase || 1;
    const cd = BOSS_PHASE_COOLDOWNS[phase] || 110;
    activeBoss.nextAbilityTick = system.currentTick + cd;
    activeBoss.abilitySeq = (activeBoss.abilitySeq || 0) + 1;
    const useSecondary = phase >= 2 && activeBoss.abilitySeq % 2 === 0;

    if (spec.typeId === ENTITY_KRAMPUS_BOSS) {
      runKrampusAbility(boss, spec, nearbyPlayers, phase, useSecondary);
    } else if (spec.typeId === ENTITY_SNOW_COLOSSUS_BOSS) {
      runSnowColossusAbility(boss, spec, nearbyPlayers, phase, useSecondary);
    } else {
      runFrostGolemAbility(boss, spec, nearbyPlayers, phase, useSecondary);
    }
  } catch (e) {
    console.warn(`[FCX Navidad] Error en motor de combate de Jefe Navideño: ${e}`);
  }
}, 20);

// Tracking de daño por jugador contra cualquiera de los 3 Jefes Navideños
world.afterEvents.entityHurt.subscribe((event) => {
  try {
    const hurt = event?.hurtEntity;
    if (!hurt || !BOSS_ROSTER_BY_ID.has(hurt.typeId)) return;
    const attacker = event?.damageSource?.damagingEntity;
    if (!isValidPlayer(attacker)) return;

    // Si un admin invocó un jefe con /summon, adoptarlo automáticamente si no hay otro activo
    if (!activeBoss) {
      const spec = BOSS_ROSTER_BY_ID.get(hurt.typeId);
      const now = Date.now();
      activeBoss = {
        id: hurt.id,
        typeId: spec.typeId,
        name: spec.name,
        color: spec.color,
        x: Math.floor(hurt.location.x),
        y: Math.floor(hurt.location.y),
        z: Math.floor(hurt.location.z),
        dimensionId: hurt.dimension?.id || "minecraft:overworld",
        spawnedAt: now,
        expiresAt: now + BOSS_TTL_MS,
        nextAbilityTick: system.currentTick + 70,
        nextAntiCamperTick: system.currentTick + 80,
        busyUntilTick: 0,
        phase: 1,
        abilitySeq: 0,
        scaledForGroup: false,
        phase3AddsSpawned: false,
      };
    }
    if (hurt.id !== activeBoss.id) return;

    const dmg = Math.max(0, Number(event.damage || 0));
    if (dmg <= 0) return;

    const pid = String(attacker.id || attacker.name);
    const prev = bossDamageMap.get(pid) || { name: attacker.name, damage: 0 };
    prev.name = attacker.name;
    prev.damage += dmg;
    bossDamageMap.set(pid, prev);
  } catch (e) {}
});

function handleFrostBossDeath(deadBoss, killer) {
  const spec = BOSS_ROSTER_BY_ID.get(deadBoss?.typeId) || BOSS_ROSTER[0];
  try {
    if (isValidPlayer(killer)) {
      const kId = String(killer.id || killer.name);
      const prev = bossDamageMap.get(kId) || { name: killer.name, damage: 0 };
      if (prev.damage < BOSS_MIN_DAMAGE_REWARD) {
        prev.damage = BOSS_MIN_DAMAGE_REWARD;
      }
      prev.name = killer.name;
      bossDamageMap.set(kId, prev);
    }

    const qualifiers = Array.from(bossDamageMap.entries())
      .map(([pid, info]) => ({ pid, name: info.name, damage: Math.round(info.damage) }))
      .filter((entry) => entry.damage >= BOSS_MIN_DAMAGE_REWARD)
      .sort((a, b) => b.damage - a.damage);

    const totalDamage = qualifiers.reduce((acc, e) => acc + e.damage, 0) || 1;
    const onlineById = new Map();
    const onlineByName = new Map();
    for (const p of world.getAllPlayers()) {
      if (!isValidPlayer(p)) continue;
      onlineById.set(String(p.id), p);
      onlineByName.set(p.name.toLowerCase(), p);
    }

    const podiumLines = [];
    for (let rank = 0; rank < qualifiers.length; rank++) {
      const entry = qualifiers[rank];
      const player = onlineById.get(entry.pid) || onlineByName.get(entry.name.toLowerCase());
      const candyReward = rank === 0 ? 120 : rank < 3 ? 80 : 45;
      const giftCount = rank === 0 ? 2 : 1;

      if (rank < 3) {
        const medal = rank === 0 ? "§6#1 MVP" : rank === 1 ? "§f#2" : "§c#3";
        podiumLines.push(`${medal} §e${entry.name} §7(${entry.damage} daño)`);
      }

      if (!player) continue;

      addCandyCanes(player, candyReward);
      const giftRes = giveItemSafe(player, ITEM_GIFT, giftCount);
      let extraText = "";
      let dropped = Boolean(giftRes.dropped);

      if (rank === 0) {
        // Top 1 (MVP): Llave Navideña garantizada + premio temático especial
        sendNavidadCrateKey(player);
        extraText += " + §c§l1x Llave Navideña";
        if (spec.typeId === ENTITY_FROST_BOSS) {
          if (giveItemSafe(player, ITEM_CASTILLO_MEDIANO, 1).dropped) dropped = true;
          extraText += " + §e1x Castillo Pirotécnico Mediano";
        } else if (spec.typeId === ENTITY_KRAMPUS_BOSS) {
          if (giveItemSafe(player, ITEM_PINATA, 1).dropped) dropped = true;
          extraText += " + §d1x Piñata de 7 Picos";
        } else {
          if (giveItemSafe(player, ITEM_PAVO, 2).dropped) dropped = true;
          extraText += " + §62x Pavo Navideño Horneado";
        }
      } else if (rank < 3) {
        // Top 2-3: 70% Llave Navideña + comida/pirotecnia temática
        if (Math.random() < 0.7) {
          sendNavidadCrateKey(player);
          extraText += " + §c§l1x Llave Navideña";
        } else {
          if (giveItemSafe(player, BLOCK_CHRISTMAS_TREE, 1).dropped) dropped = true;
          extraText += " + §21x Árbol de Navidad 3D";
        }
        if (spec.typeId === ENTITY_FROST_BOSS) {
          if (giveItemSafe(player, ITEM_FIREWORK_XMAS, 2).dropped) dropped = true;
          extraText += " + §b2x Cohete Navideño";
        } else if (spec.typeId === ENTITY_KRAMPUS_BOSS) {
          if (giveItemSafe(player, ITEM_COHETON, 2).dropped) dropped = true;
          extraText += " + §e2x Cohetón Mexicano";
        } else {
          if (giveItemSafe(player, ITEM_CHOCOLATE, 2).dropped) dropped = true;
          extraText += " + §f2x Chocolate Caliente";
        }
      } else {
        // Resto de participantes (>= 30 daño): consumibles navideños
        if (giveItemSafe(player, ITEM_COOKIE, 2).dropped) dropped = true;
        if (giveItemSafe(player, ITEM_CANDY_CANE, 2).dropped) dropped = true;
        extraText += " + §e2x Galleta + 2x Bastón";
      }

      playChristmasJingle(player, "boss");
      player.sendMessage(
        `${PREFIX} ${spec.color}§l¡Victoria contra ${spec.name}! §a(Puesto #${rank + 1}, ${entry.damage} daño) ` +
        `Recibiste §c+${candyReward} Bastones§a, §6${giftCount}x Caja de Regalo${extraText}§a.`
      );
      if (dropped) {
        player.sendMessage(`${PREFIX} §eAlgunos premios cayeron al suelo porque tu inventario estaba lleno.`);
      }
    }

    if (podiumLines.length > 0) {
      world.sendMessage(
        `${PREFIX} ${spec.color}§l¡${spec.name} ha sido derrotado! §fPodio: ${podiumLines.join(" §8| ")}`
      );
    } else {
      world.sendMessage(`${PREFIX} ${spec.color}${spec.name} ha caído.`);
    }
  } catch (e) {
    console.warn(`[FCX Navidad] Error procesando muerte de ${spec.name}: ${e}`);
  } finally {
    if (!activeBoss || activeBoss.id === deadBoss.id) {
      clearActiveBossState();
    }
  }
}

// =========================================================================
// 8. SISTEMA SOCIAL "AMIGO SECRETO / BUZÓN DE REGALOS" (SQLITE)
// =========================================================================

function getKnownPlayersList() {
  const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, "world", KNOWN_PLAYERS_KEY);
  const parsed = globalThis.__sqlite_read_json_v3__(raw, []);
  return Array.isArray(parsed) ? parsed.filter((n) => typeof n === "string" && n.trim().length > 0) : [];
}

function registerKnownPlayer(name) {
  const clean = String(name || "").trim();
  if (!clean) return;
  const list = getKnownPlayersList();
  const idx = list.findIndex((n) => n.toLowerCase() === clean.toLowerCase());
  if (idx !== -1) list.splice(idx, 1);
  list.unshift(clean);
  if (list.length > KNOWN_PLAYERS_MAX) list.length = KNOWN_PLAYERS_MAX;
  globalThis.__sqlite_set_prop_v2__(ADDON_ID, "world", KNOWN_PLAYERS_KEY, JSON.stringify(list));
}

function getMailbox(ownerName) {
  const key = String(ownerName || "").trim().toLowerCase();
  if (!key) return [];
  const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, key, MAILBOX_KEY);
  const parsed = globalThis.__sqlite_read_json_v3__(raw, []);
  return Array.isArray(parsed) ? parsed : [];
}

function saveMailbox(ownerName, entries) {
  const key = String(ownerName || "").trim().toLowerCase();
  if (!key) throw new Error("Destinatario inválido.");
  globalThis.__sqlite_set_prop_v2__(ADDON_ID, key, MAILBOX_KEY, JSON.stringify(entries));
}

function sanitizeDedication(text) {
  return String(text || "")
    .replace(/§./g, "")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .slice(0, MAILBOX_MAX_MESSAGE_LEN);
}

function formatItemDisplayName(typeId, nameTag) {
  if (nameTag && String(nameTag).trim()) return String(nameTag).trim();
  const short = String(typeId || "item").replace(/^minecraft:|^fcx:/, "").replace(/_/g, " ");
  return short.replace(/\b\w/g, (c) => c.toUpperCase());
}

// Blindaje anti-dupeo estricto: rechaza contenedores, cheques bancarios y llaves de crates
function getGiftForbiddenReason(itemStack) {
  if (!itemStack || !itemStack.typeId || itemStack.typeId === "minecraft:air") {
    return "Debes sostener un ítem válido en tu mano principal.";
  }
  const idLower = String(itemStack.typeId).toLowerCase();
  if (idLower.includes("shulker_box") || idLower.includes("bundle")) {
    return "No se pueden envolver Shulker Boxes ni Bundles por seguridad anti-dupeo.";
  }

  const nameLower = String(itemStack.nameTag || "").replace(/§./g, "").toLowerCase();
  let loreText = "";
  try {
    const lore = itemStack.getLore();
    if (Array.isArray(lore)) {
      loreText = lore.join(" ").replace(/§./g, "").toLowerCase();
    }
  } catch (e) {}

  const combined = `${nameLower} ${loreText}`;
  if (
    combined.includes("cheque") ||
    combined.includes("bank check") ||
    combined.includes("llave") ||
    combined.includes("crate key") ||
    combined.includes("fcx_key") ||
    /\bid\s*[:#]\s*[a-z0-9_-]{4,}/i.test(combined)
  ) {
    return "No se pueden enviar cheques bancarios ni llaves de crates por el Buzón.";
  }
  return null;
}

function serializeGiftItem(itemStack, amount) {
  const enchantments = [];
  try {
    const enchComp = itemStack.getComponent("minecraft:enchantable");
    const list = enchComp?.getEnchantments?.() || [];
    for (const e of list) {
      const eid = String(e?.type?.id || e?.type || "").trim();
      const lvl = Math.max(1, Math.floor(Number(e?.level) || 1));
      if (eid) enchantments.push({ id: eid, level: lvl });
    }
  } catch (e) {}

  let lore = [];
  try {
    const rawLore = itemStack.getLore();
    if (Array.isArray(rawLore)) {
      lore = rawLore.slice(0, 4).map((line) => String(line).slice(0, 64));
    }
  } catch (e) {}

  return {
    typeId: String(itemStack.typeId),
    amount: Math.max(1, Math.floor(Number(amount) || 1)),
    nameTag: itemStack.nameTag ? String(itemStack.nameTag).slice(0, 48) : "",
    lore,
    enchantments,
  };
}

function deserializeGiftItem(gift) {
  const stack = new ItemStack(gift.typeId, Math.max(1, Math.floor(Number(gift.amount) || 1)));
  if (gift.nameTag) {
    try { stack.nameTag = String(gift.nameTag); } catch (e) {}
  }
  if (Array.isArray(gift.lore) && gift.lore.length > 0) {
    try { stack.setLore(gift.lore); } catch (e) {}
  }
  if (Array.isArray(gift.enchantments) && gift.enchantments.length > 0) {
    try {
      const enchComp = stack.getComponent("minecraft:enchantable");
      if (enchComp) {
        for (const e of gift.enchantments) {
          try {
            const typeObj = new EnchantmentType(e.id);
            enchComp.addEnchantment({ type: typeObj, level: Math.max(1, Number(e.level) || 1) });
          } catch (e2) {}
        }
      }
    } catch (e) {}
  }
  return stack;
}

function openMailboxHub(player, fromBlock = false) {
  if (!isValidPlayer(player)) return;
  const inbox = getMailbox(player.name);
  const form = new ActionFormData()
    .title("§d§lAmigo Secreto y Buzón")
    .body(
      `§7Regalos esperando en tu buzón: §e§l${inbox.length}§7/${MAILBOX_MAX_PENDING}\n\n` +
      `§fEnvuelve el ítem que sostienes en tu mano principal y envíalo con dedicatoria (o como §dAmigo Secreto§f).`
    )
    .button(`§aAbrir Buzón de Regalos\n§7${inbox.length > 0 ? `¡Tienes ${inbox.length} regalo(s) pendiente(s)!` : "Sin regalos pendientes"}`)
    .button("§cEnviar Regalo (Ítem en mano)\n§7Envuelve y dedica el ítem actual")
    .button("§7Volver al Hub Navideño");

  safeOpenForm(form, player, (res) => {
    if (res.selection === 0) {
      openMailboxInbox(player);
    } else if (res.selection === 1) {
      openSendGiftForm(player);
    } else {
      openChristmasHub(player);
    }
  }, fromBlock ? undefined : () => openChristmasHub(player));
}

function openSendGiftForm(player) {
  if (!isValidPlayer(player)) return;
  const now = Date.now();
  const cdKey = String(player.id || player.name).toLowerCase();
  const lastSend = mailboxSendCooldowns.get(cdKey) || 0;
  if (now - lastSend < MAILBOX_SEND_COOLDOWN_MS) {
    const waitSecs = Math.ceil((MAILBOX_SEND_COOLDOWN_MS - (now - lastSend)) / 1000);
    player.sendMessage(`${PREFIX} §eEspera §f${waitSecs}s §eantes de enviar otro regalo.`);
    return;
  }

  const inv = player.getComponent("minecraft:inventory")?.container;
  const heldSlot = player.selectedSlotIndex;
  const held = inv?.getItem(heldSlot);
  const forbidden = getGiftForbiddenReason(held);
  if (forbidden) {
    player.sendMessage(`${PREFIX} §c${forbidden}`);
    playSoundSafe(player, "note.bass", { volume: 0.8, pitch: 0.6 });
    return;
  }

  const onlineOthers = world.getAllPlayers()
    .filter((p) => isValidPlayer(p) && p.name.toLowerCase() !== player.name.toLowerCase())
    .map((p) => p.name);
  const dropdownOptions = ["(Escribir nombre abajo)", ...onlineOthers];
  const itemLabel = formatItemDisplayName(held.typeId, held.nameTag);

  const form = new ModalFormData()
    .title("§c§lEnviar Regalo Navideño")
    .dropdown(`Jugador conectado (Ítem: ${itemLabel} x${held.amount}):`, dropdownOptions)
    .textField("O escribe el nombre exacto del destinatario:", "Ej: Steve")
    .textField("Dedicatoria corta (máx. 80 caracteres):", "¡Feliz Navidad!")
    .slider("Cantidad a envolver:", 1, Math.max(1, held.amount), { valueStep: 1, defaultValue: 1 })
    .toggle("Enviar como Amigo Secreto (Anónimo)", { defaultValue: false });

  safeOpenForm(form, player, (res) => {
    const dropIdx = Number(res.formValues?.[0] || 0);
    const typedName = String(res.formValues?.[1] || "").trim();
    const dedication = sanitizeDedication(res.formValues?.[2] || "¡Feliz Navidad!") || "¡Feliz Navidad!";
    const requestedAmount = Math.max(1, Math.floor(Number(res.formValues?.[3] || 1)));
    const isAnonymous = Boolean(res.formValues?.[4]);

    let targetName = dropIdx > 0 ? dropdownOptions[dropIdx] : typedName;
    if (!targetName) {
      player.sendMessage(`${PREFIX} §cDebes seleccionar o escribir un destinatario válido.`);
      return;
    }
    if (targetName.toLowerCase() === player.name.toLowerCase()) {
      player.sendMessage(`${PREFIX} §cNo puedes enviarte un regalo a ti mismo.`);
      return;
    }

    // Validar destinatario contra jugadores conectados o conocidos en el servidor
    const onlineTarget = world.getAllPlayers().find(
      (p) => isValidPlayer(p) && p.name.toLowerCase() === targetName.toLowerCase()
    );
    const knownList = getKnownPlayersList();
    const knownMatch = knownList.find((n) => n.toLowerCase() === targetName.toLowerCase());
    if (!onlineTarget && !knownMatch) {
      player.sendMessage(`${PREFIX} §cNo se encontró al jugador §f${targetName} §cen el servidor.`);
      return;
    }
    targetName = onlineTarget ? onlineTarget.name : knownMatch;

    // Verificar límite de 20 regalos pendientes en el buzón destino
    const targetInbox = getMailbox(targetName);
    if (targetInbox.length >= MAILBOX_MAX_PENDING) {
      player.sendMessage(`${PREFIX} §cEl buzón de §f${targetName} §cestá lleno (${MAILBOX_MAX_PENDING}/${MAILBOX_MAX_PENDING}).`);
      return;
    }

    // Revalidar ítem en mano en vivo justo antes de descontar (atomicidad anti-dupeo)
    const liveInv = player.getComponent("minecraft:inventory")?.container;
    const liveSlot = player.selectedSlotIndex;
    const liveHeld = liveInv?.getItem(liveSlot);
    const liveForbidden = getGiftForbiddenReason(liveHeld);
    if (
      liveForbidden ||
      !liveHeld ||
      liveHeld.typeId !== held.typeId ||
      liveHeld.amount < requestedAmount
    ) {
      player.sendMessage(`${PREFIX} §cTu ítem en mano cambió o ya no es válido. Inténtalo de nuevo.`);
      return;
    }

    const serialized = serializeGiftItem(liveHeld, requestedAmount);
    const backupStack = liveHeld.clone();

    // 1) Descontar ítem de la mano PRIMERO
    if (liveHeld.amount > requestedAmount) {
      liveHeld.amount -= requestedAmount;
      liveInv.setItem(liveSlot, liveHeld);
    } else {
      liveInv.setItem(liveSlot, undefined);
    }

    // 2) Persistir en SQLite; si falla, restaurar el ítem al instante
    const giftRecord = {
      id: `${Date.now().toString(36)}_${randomInt(100, 999)}`,
      ...serialized,
      senderName: player.name,
      anonymous: isAnonymous,
      message: dedication,
      sentAt: getTodayDateKey(),
    };
    targetInbox.push(giftRecord);

    try {
      saveMailbox(targetName, targetInbox);
    } catch (err) {
      try {
        liveInv.setItem(liveSlot, backupStack);
      } catch (e2) {}
      player.sendMessage(`${PREFIX} §cError guardando el regalo. Tu ítem fue restaurado.`);
      return;
    }

    mailboxSendCooldowns.set(cdKey, Date.now());
    playSoundSafe(player, "note.bell", { volume: 0.7, pitch: 1.25 });
    player.sendMessage(
      `${PREFIX} §a¡Enviaste §f${requestedAmount}x ${formatItemDisplayName(serialized.typeId, serialized.nameTag)} §aa §e${targetName}§a` +
      `${isAnonymous ? " §d(como Amigo Secreto)" : ""}§a!`
    );

    if (onlineTarget && isValidPlayer(onlineTarget)) {
      const fromText = isAnonymous ? "§dun Amigo Secreto" : `§e${player.name}`;
      onlineTarget.sendMessage(
        `${PREFIX} §a¡Has recibido un regalo navideño de ${fromText}§a! Ábrelo en §f/s:navidad §7-> §dBuzón§a.`
      );
      playChristmasJingle(onlineTarget, "gift");
    }
  }, () => openMailboxHub(player));
}

function openMailboxInbox(player) {
  if (!isValidPlayer(player)) return;
  const inbox = getMailbox(player.name);
  if (inbox.length === 0) {
    const emptyForm = new ActionFormData()
      .title("§d§lTu Buzón de Regalos")
      .body("§7No tienes regalos pendientes en este momento.\n§7¡Pide a tus amigos que te envíen un detalle navideño!")
      .button("§7Volver");
    safeOpenForm(emptyForm, player, () => openMailboxHub(player), () => openMailboxHub(player));
    return;
  }

  const form = new ActionFormData()
    .title(`§d§lTu Buzón (${inbox.length}/${MAILBOX_MAX_PENDING})`)
    .body("§7Selecciona un regalo para ver su dedicatoria y reclamarlo:");

  for (const gift of inbox) {
    const senderLabel = gift.anonymous ? "§dAmigo Secreto" : `§e${gift.senderName}`;
    const itemLabel = formatItemDisplayName(gift.typeId, gift.nameTag);
    form.button(`${senderLabel} §8- §f${gift.amount}x ${itemLabel}\n§7"${gift.message}"`);
  }
  form.button("§7Volver");

  safeOpenForm(form, player, (res) => {
    const idx = Number(res.selection);
    if (idx < 0 || idx >= inbox.length) {
      openMailboxHub(player);
      return;
    }
    claimMailboxGift(player, inbox[idx].id);
  }, () => openMailboxHub(player));
}

function claimMailboxGift(player, giftId) {
  if (!isValidPlayer(player)) return;
  const lockKey = String(player.id || player.name).toLowerCase();
  if (mailboxClaimLocks.has(lockKey)) return;
  mailboxClaimLocks.add(lockKey);

  try {
    // Verificar espacio libre en inventario ANTES de borrar del buzón (atomicidad total)
    if (getEmptyInventorySlots(player) < 1) {
      player.sendMessage(`${PREFIX} §cTu inventario está lleno. Libera al menos 1 espacio para reclamar tu regalo.`);
      playSoundSafe(player, "note.bass", { volume: 0.8, pitch: 0.6 });
      return;
    }

    const inbox = getMailbox(player.name);
    const idx = inbox.findIndex((g) => g.id === giftId);
    if (idx === -1) {
      player.sendMessage(`${PREFIX} §eEse regalo ya fue reclamado.`);
      return;
    }

    const gift = inbox[idx];
    let rebuilt;
    try {
      rebuilt = deserializeGiftItem(gift);
    } catch (e) {
      player.sendMessage(`${PREFIX} §cNo se pudo reconstruir el ítem del regalo (${gift.typeId}).`);
      return;
    }

    const inv = player.getComponent("minecraft:inventory")?.container;
    if (!inv) return;

    // Quitar del buzón y guardar antes de entregar para evitar doble reclamo
    inbox.splice(idx, 1);
    saveMailbox(player.name, inbox);

    const leftover = inv.addItem(rebuilt);
    if (leftover) {
      // Si por alguna razón falló la inserción, restaurar al buzón sin perder nada
      inbox.splice(idx, 0, gift);
      saveMailbox(player.name, inbox);
      player.sendMessage(`${PREFIX} §cNo hubo espacio suficiente en tu inventario. El regalo sigue seguro en tu buzón.`);
      return;
    }

    playChristmasJingle(player, "gift");
    const loc = player.location;
    for (let i = 0; i < 6; i++) {
      spawnParticleSafe(player.dimension, "minecraft:villager_happy", {
        x: loc.x + (Math.random() - 0.5) * 1.4,
        y: loc.y + 1.0 + Math.random() * 0.8,
        z: loc.z + (Math.random() - 0.5) * 1.4,
      });
    }

    const fromText = gift.anonymous ? "§dAmigo Secreto" : `§e${gift.senderName}`;
    player.sendMessage(
      `${PREFIX} §a¡Reclamaste §f${gift.amount}x ${formatItemDisplayName(gift.typeId, gift.nameTag)} §ade ${fromText}§a! §7("${gift.message}")`
    );
  } finally {
    mailboxClaimLocks.delete(lockKey);
  }
}

// =========================================================================
// NIEVE AMBIENTAL DE 3 NIVELES (OFF / EVENTOS / GLOBAL) EN SQLITE + CACHÉ
// =========================================================================

const snowModeCache = new Map(); // ownerKey -> { mode, writtenAt, syncedAt }
let snowLoopStep = 0;

function getSnowOwnerKey(player) {
  if (typeof globalThis.__sqlite_owner_key_v2__ === "function") {
    return globalThis.__sqlite_owner_key_v2__(player);
  }
  return String(player?.name || player?.id || "world").toLowerCase();
}

function normalizeSnowMode(raw) {
  if (raw === undefined || raw === null) return null;
  let val = raw;
  if (typeof val === "string" && typeof globalThis.__sqlite_read_json_v3__ === "function") {
    const trimmed = val.trim();
    if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || trimmed === "true" || trimmed === "false") {
      val = globalThis.__sqlite_read_json_v3__(trimmed, trimmed);
    }
  }
  if (val === false) return "off";
  if (val === true) return "events";
  const str = String(val).trim().toLowerCase();
  if (str === "off" || str === "false" || str === "0") return "off";
  if (str === "global" || str === "2") return "global";
  if (str === "events" || str === "true" || str === "1" || str === "spawn") return "events";
  return "events";
}

function setSnowCacheEntry(ownerKey, entry) {
  if (snowModeCache.has(ownerKey)) snowModeCache.delete(ownerKey);
  snowModeCache.set(ownerKey, entry);
  while (snowModeCache.size > SNOW_CACHE_MAX_ENTRIES) {
    const oldestKey = snowModeCache.keys().next().value;
    if (oldestKey === undefined) break;
    snowModeCache.delete(oldestKey);
  }
}

function getSnowModeForPlayer(player) {
  const ownerKey = getSnowOwnerKey(player);
  const syncTs = Number(globalThis.__sqlite_sync_complete_v2__?.get(ADDON_ID) || 0);
  const cached = snowModeCache.get(ownerKey);
  if (cached) {
    if (cached.writtenAt > 0 && cached.writtenAt >= syncTs) return cached.mode;
    if (syncTs > 0 && cached.syncedAt >= syncTs) return cached.mode;
  }

  const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, player, SNOW_PREF_KEY);
  const normalized = normalizeSnowMode(raw);
  if (normalized !== null) {
    setSnowCacheEntry(ownerKey, { mode: normalized, writtenAt: 0, syncedAt: syncTs });
    return normalized;
  }

  if (cached) return cached.mode;
  if (syncTs > 0) {
    setSnowCacheEntry(ownerKey, { mode: "events", writtenAt: 0, syncedAt: syncTs });
  }
  return "events";
}

function setSnowModeForPlayer(player, mode) {
  const valid = normalizeSnowMode(mode) || "events";
  const ownerKey = getSnowOwnerKey(player);
  const syncTs = Number(globalThis.__sqlite_sync_complete_v2__?.get(ADDON_ID) || 0);
  setSnowCacheEntry(ownerKey, { mode: valid, writtenAt: Date.now(), syncedAt: syncTs });
  globalThis.__sqlite_set_prop_v2__(ADDON_ID, player, SNOW_PREF_KEY, valid);
  return valid;
}

function rehydrateOnlineSnowModes() {
  try {
    const syncTs = Number(globalThis.__sqlite_sync_complete_v2__?.get(ADDON_ID) || 0);
    const players = world.getAllPlayers();
    for (const player of players) {
      if (!isValidPlayer(player)) continue;
      const ownerKey = getSnowOwnerKey(player);
      const cached = snowModeCache.get(ownerKey);
      if (cached && cached.writtenAt > 0 && cached.writtenAt >= syncTs) continue;
      const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, player, SNOW_PREF_KEY);
      const normalized = normalizeSnowMode(raw);
      if (normalized !== null) {
        setSnowCacheEntry(ownerKey, { mode: normalized, writtenAt: 0, syncedAt: syncTs });
      }
    }
  } catch (e) {}
}

// Re-hidratación automática tras /reload para jugadores ya conectados
for (const delayTick of [10, 40, 100, 210]) {
  system.runTimeout(() => {
    rehydrateOnlineSnowModes();
    syncOnlinePlayersCandyEarned();
  }, delayTick);
}

function getSnowModeLabel(mode) {
  if (mode === "global") return "§bNevada Global";
  if (mode === "events") return "§aEventos y Spawn";
  return "§cOFF";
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

  if (activeBoss && activeBoss.dimensionId === "minecraft:overworld") {
    const bdx = loc.x - activeBoss.x;
    const bdz = loc.z - activeBoss.z;
    if (bdx * bdx + bdz * bdz <= SNOW_AIRDROP_RADIUS_SQ) return true;
  }
  return false;
}

function isOutdoorsOverworld(player) {
  if (player.dimension?.id !== "minecraft:overworld") return false;
  try {
    const loc = player.location;
    const topBlock = player.dimension.getTopmostBlock({
      x: Math.floor(loc.x),
      z: Math.floor(loc.z),
    });
    if (!topBlock) return true;
    const topY = topBlock.location ? topBlock.location.y : topBlock.y;
    if (!Number.isFinite(topY)) return false;
    return topY <= Math.floor(loc.y) + 2;
  } catch (e) {
    // Chunk aún no listo o límite vertical: omitir este tick sin romper el intervalo
    return false;
  }
}

function spawnSnowParticleAt(dimension, particleId, x, y, z) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
  if (y < SNOW_OVERWORLD_MIN_Y || y > SNOW_OVERWORLD_MAX_Y) return;
  try {
    dimension.spawnParticle(particleId, { x, y, z });
  } catch (e) {}
}

function spawnSnowFlurryAroundPlayer(
  player,
  fallingCount,
  flakeCount,
  minRadius,
  maxRadius,
  forwardBias,
  minYOffset,
  maxYOffset
) {
  const dim = player.dimension;
  const loc = player.location;
  let fx = 0;
  let fz = 0;
  try {
    const view = player.getViewDirection();
    const horizLen = Math.hypot(view.x, view.z);
    if (horizLen > 0.01) {
      fx = view.x / horizLen;
      fz = view.z / horizLen;
    }
  } catch (e) {}

  const cx = loc.x + fx * forwardBias;
  const cz = loc.z + fz * forwardBias;
  const radiusSpan = Math.max(0.1, maxRadius - minRadius);
  const ySpan = Math.max(0.1, maxYOffset - minYOffset);

  for (let i = 0; i < fallingCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = minRadius + Math.random() * radiusSpan;
    spawnSnowParticleAt(
      dim,
      "minecraft:falling_dust_top_snow_particle",
      cx + Math.cos(angle) * dist,
      loc.y + minYOffset + Math.random() * ySpan,
      cz + Math.sin(angle) * dist
    );
  }

  for (let i = 0; i < flakeCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = minRadius + Math.random() * radiusSpan;
    spawnSnowParticleAt(
      dim,
      "minecraft:snowflake_particle",
      cx + Math.cos(angle) * dist,
      loc.y + minYOffset + Math.random() * ySpan,
      cz + Math.sin(angle) * dist
    );
  }
}

function spawnSnowTestBurst(player) {
  if (!isValidPlayer(player)) return;
  spawnSnowFlurryAroundPlayer(player, 10, 6, 1.0, 4.5, 2.5, 1.8, 4.2);
  playSoundSafe(player, "dig.snow", { volume: 0.6, pitch: 1.25 });
  system.runTimeout(() => {
    if (!isValidPlayer(player)) return;
    spawnSnowFlurryAroundPlayer(player, 8, 5, 1.2, 5.5, 2.5, 2.2, 5.0);
  }, 6);
}

system.runInterval(() => {
  try {
    snowLoopStep++;
    const players = world.getAllPlayers();
    if (players.length === 0) return;
    for (const player of players) {
      if (!isValidPlayer(player)) continue;
      if (player.dimension?.id !== "minecraft:overworld") continue;
      const mode = getSnowModeForPlayer(player);
      if (mode === "off") continue;

      if (mode === "global") {
        if (!isOutdoorsOverworld(player)) continue;
        spawnSnowFlurryAroundPlayer(player, 5, 3, 1.5, 9.0, 2.5, 2.5, 6.5);
      } else if (snowLoopStep % 2 === 0 && isNearSnowZone(player) && isOutdoorsOverworld(player)) {
        spawnSnowFlurryAroundPlayer(player, 3, 2, 1.5, 8.0, 2.0, 2.5, 6.0);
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
  const bossCfg = getBossConfig();
  const now = Date.now();
  const lines = [
    "§6§l--- Airdrops de Santa ---",
    `§7Automáticos: ${cfg.autoEnabled ? "§aACTIVOS" : "§cPAUSADOS"}`,
  ];

  if (activeAirdrops.size > 0) {
    for (const drop of activeAirdrops.values()) {
      const minsLeft = Math.max(1, Math.ceil((drop.expiresAt - now) / 60000));
      lines.push(`§7- §f(${drop.variantLabel}) §eX: ${drop.x}, Y: ${drop.y}, Z: ${drop.z} §8(~${minsLeft}m)`);
    }
  } else {
    const minsToNext = Math.max(1, Math.ceil((nextScheduledAirdropAt - now) / 60000));
    lines.push("§7Sin Airdrop activo ahora.");
    if (cfg.autoEnabled) {
      lines.push(`§7Próximo aproximado en: §e~${minsToNext}m§7.`);
    }
  }

  lines.push("");
  lines.push("§b§l--- Jefes Navideños en Rotación (3) ---");
  lines.push(`§7Rotación automática: ${bossCfg.autoEnabled ? "§aACTIVA" : "§cPAUSADA"} §8(Escarcha / Krampus / Coloso)`);
  if (activeBoss) {
    const minsLeft = Math.max(1, Math.ceil((activeBoss.expiresAt - now) / 60000));
    lines.push(`${activeBoss.color || "§b"}§l¡${activeBoss.name || "Jefe"} ACTIVO! §eX: ${activeBoss.x}, Y: ${activeBoss.y}, Z: ${activeBoss.z} §8(~${minsLeft}m)`);
    lines.push(`§7Participantes en combate: §f${bossDamageMap.size}`);
  } else {
    const minsBoss = Math.max(1, Math.ceil((nextScheduledBossAt - now) / 60000));
    lines.push("§7Sin Jefe Navideño activo ahora.");
    if (bossCfg.autoEnabled) {
      lines.push(`§7Próximo en rotación en: §e~${minsBoss}m §8(req. 2+ jugadores)`);
    }
  }

  const form = new ActionFormData()
    .title("§c§lEventos: Airdrops y Jefe")
    .body(lines.join("\n"))
    .button("§7Volver al Hub Navideño");

  safeOpenForm(form, player, () => openChristmasHub(player), () => openChristmasHub(player));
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
    "Pack Pirotecnia Mexicana (4 Cebollitas, 4 Bengala, 2 Cohetón, 3 Cohetes, 1 Castillo Chico)",
    "Pack Posada + Piñata (Piñata 7 Picos + 6 Comidas de Posada)",
    "Pack Decoración Posada 3D (Cascanueces, Muñeco, Poste, Velas)",
    "Pack 3 Castillos Pirotécnicos (Chico + Mediano + Grande)",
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
    } else if (choiceIdx === 12) {
      const count = Math.min(amount, 8);
      giveItemSafe(target, ITEM_CEBOLLITA, count * 4);
      giveItemSafe(target, ITEM_LUZ_BENGALA, count * 4);
      giveItemSafe(target, ITEM_COHETON, count * 2);
      giveItemSafe(target, ITEM_XMAS_FIREWORK, count * 3);
      giveItemSafe(target, ITEM_CASTILLO, count);
      admin.sendMessage(`${PREFIX} §aEntregaste ${count}x Pack Pirotecnia Mexicana a §f${target.name}§a.`);
    } else if (choiceIdx === 13) {
      const count = Math.min(amount, 8);
      giveItemSafe(target, ITEM_PINATA, count);
      giveItemSafe(target, ITEM_PONCHE, count * 2);
      giveItemSafe(target, ITEM_CHOCOLATE, count * 2);
      giveItemSafe(target, ITEM_BUNUELO, count * 3);
      giveItemSafe(target, ITEM_TAMAL, count * 2);
      giveItemSafe(target, ITEM_PAVO, count);
      giveItemSafe(target, ITEM_ROSCA, count * 2);
      admin.sendMessage(`${PREFIX} §aEntregaste ${count}x Pack Posada + Piñata a §f${target.name}§a.`);
    } else if (choiceIdx === 14) {
      const count = Math.min(amount, 16);
      giveItemSafe(target, BLOCK_NUTCRACKER, count);
      giveItemSafe(target, BLOCK_SNOWMAN_DECOR, count);
      giveItemSafe(target, BLOCK_CANDY_CANE_LAMP, count);
      giveItemSafe(target, BLOCK_CANDLE_CENTER, count);
      admin.sendMessage(`${PREFIX} §aEntregaste ${count}x Pack Decoración Posada 3D a §f${target.name}§a.`);
    } else if (choiceIdx === 15) {
      const count = Math.min(amount, 4);
      giveItemSafe(target, ITEM_CASTILLO, count);
      giveItemSafe(target, ITEM_CASTILLO_MEDIANO, count);
      giveItemSafe(target, ITEM_CASTILLO_GRANDE, count);
      admin.sendMessage(`${PREFIX} §aEntregaste ${count}x Pack 3 Castillos Pirotécnicos (Chico/Mediano/Grande) a §f${target.name}§a.`);
    }
  }, () => openChristmasAdminMenu(admin));
}

function openAdminBossSelector(player) {
  if (!isChristmasAdmin(player)) return;
  const form = new ActionFormData()
    .title("§c§lAdmin: Invocar Jefe 3D (2.0)")
    .body("§7Elige cuál de los 3 Jefes Navideños 2.0 (3 fases, anti-camper) invocar en tu posición:")
    .button("§b§lRey de la Escarcha\n§7750 HP | Salto Glacial + Picos + Strays")
    .button("§4§lKrampus Navideño\n§7680 HP | Embestida + Carbón + Cadenas")
    .button("§f§lColoso de Nieve\n§7850 HP | Bolas Nieve + Ventisca + Coraza")
    .button("§e§lSiguiente en Rotación / Aleatorio\n§7Alterna entre los 3 jefes")
    .button("§7Volver al Panel Admin");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx === 4) {
      openChristmasAdminMenu(player);
      return;
    }
    const loc = {
      dimension: player.dimension,
      x: player.location.x,
      y: player.location.y,
      z: player.location.z,
    };
    let reqId = null;
    if (idx === 0) reqId = ENTITY_FROST_BOSS;
    else if (idx === 1) reqId = ENTITY_KRAMPUS_BOSS;
    else if (idx === 2) reqId = ENTITY_SNOW_COLOSSUS_BOSS;
    const result = spawnChristmasBoss(loc, `admin:${player.name}`, reqId);
    if (!result.ok) {
      player.sendMessage(`${PREFIX} §cNo se pudo invocar al jefe: ${result.reason}`);
    }
  }, () => openChristmasAdminMenu(player));
}

function openChristmasAdminMenu(player) {
  if (!isChristmasAdmin(player)) {
    player.sendMessage(`${PREFIX} §cSolo administradores autorizados pueden usar este panel.`);
    return;
  }
  const cfg = getAirdropConfig();
  const bossCfg = getBossConfig();
  const form = new ActionFormData()
    .title("§c§lPanel Admin Navidad")
    .body(
      `§7Airdrops activos: §e${activeAirdrops.size} §8(${cfg.autoEnabled ? "§aAuto ON" : "§cAuto OFF"}§8)\n` +
      `§7Jefe Navideño: ${activeBoss ? `${activeBoss.color || "§b"}${activeBoss.name || "ACTIVO"}` : "§7Inactivo"} §8(${bossCfg.autoEnabled ? "§aRotación ON" : "§cRotación OFF"}§8)`
    )
    .button("§aInvocar NPC Santa Claus\n§7En tu posición actual")
    .button("§6§lPuesto de Pirotecnia (Spawn)\n§7Colocar, girar 90° o retirar Puesto 3D")
    .button("§eLanzar Airdrop de Santa ahora\n§7Cerca de tu posición / Overworld")
    .button("§b§lInvocar Jefe Navideño aquí\n§7Elegir: Escarcha / Krampus / Coloso")
    .button("§2Kit Rápido Decoración Spawn\n§7Recibe los 9 bloques decorativos 3D")
    .button("§bKit Fase 8C (6 Bloques + 5 Ítems)\n§7Chimenea, Trineo, Buzón, Campana, Varita...")
    .button("§6Kit 5 Baterías Pirotécnicas\n§7Chica (100), Mediana (200), Grande (300), Suprema (500), Imperial (1,000)")
    .button("§c§lKit Gran Feria 9B (16 Pirotecnias)\n§7Arrojadizos, de Mano, Piso 3D y Torito de Feria")
    .button("§fEntregar Bastones o Ítems\n§7A un jugador conectado")
    .button("§dProbar Bienvenida + Música Navideña\n§7Previsualiza título, banner y canción")
    .button("§bProbar Ráfaga de Nieve aquí\n§7Dispara partículas de nieve al instante")
    .button(cfg.autoEnabled ? "§cPausar Airdrops automáticos" : "§aActivar Airdrops automáticos")
    .button(bossCfg.autoEnabled ? "§cPausar Rotación de Jefes (180m)" : "§aActivar Rotación de Jefes (180m)")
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
      openAdminStallMenu(player);
    } else if (idx === 2) {
      const anchor = player.dimension?.id === "minecraft:overworld" ? player.location : null;
      const result = spawnSantaAirdrop(anchor, `admin:${player.name}`);
      if (!result.ok) {
        player.sendMessage(`${PREFIX} §cNo se pudo lanzar el Airdrop: ${result.reason}`);
      }
    } else if (idx === 3) {
      openAdminBossSelector(player);
    } else if (idx === 4) {
      giveItemSafe(player, BLOCK_CHRISTMAS_TREE, 2);
      giveItemSafe(player, BLOCK_CHRISTMAS_LIGHTS, 4);
      giveItemSafe(player, BLOCK_CHRISTMAS_WREATH, 2);
      giveItemSafe(player, BLOCK_CHRISTMAS_STOCKING, 2);
      giveItemSafe(player, BLOCK_GIFT_DECOR, 4);
      giveItemSafe(player, BLOCK_NUTCRACKER, 2);
      giveItemSafe(player, BLOCK_SNOWMAN_DECOR, 2);
      giveItemSafe(player, BLOCK_CANDY_CANE_LAMP, 4);
      giveItemSafe(player, BLOCK_CANDLE_CENTER, 2);
      player.sendMessage(`${PREFIX} §aRecibiste el §2Kit Rápido de Decoración 3D §a(los 9 bloques navideños).`);
      playChristmasJingle(player, "gift");
    } else if (idx === 5) {
      giveItemSafe(player, BLOCK_FIREPLACE, 1);
      giveItemSafe(player, BLOCK_SLEIGH, 1);
      giveItemSafe(player, BLOCK_MAILBOX, 1);
      giveItemSafe(player, BLOCK_POSADA_TABLE, 1);
      giveItemSafe(player, BLOCK_SNOW_GLOBE, 1);
      giveItemSafe(player, BLOCK_STAR_BETHLEHEM, 1);
      giveItemSafe(player, ITEM_BELL, 1);
      giveItemSafe(player, ITEM_FROST_SNOWBALL, 8);
      giveItemSafe(player, ITEM_CONFETTI_CANNON, 4);
      giveItemSafe(player, ITEM_SNOW_WAND, 1);
      giveItemSafe(player, ITEM_MUSIC_BOX, 1);
      player.sendMessage(`${PREFIX} §aRecibiste el §bKit Fase 8C §a(6 bloques 3D nuevos + 5 ítems interactivos).`);
      playChristmasJingle(player, "gift");
    } else if (idx === 6) {
      giveItemSafe(player, ITEM_BATERIA_CHICA, 1);
      giveItemSafe(player, ITEM_BATERIA_MEDIANA, 1);
      giveItemSafe(player, ITEM_BATERIA_GRANDE, 1);
      giveItemSafe(player, ITEM_BATERIA_SUPREMA, 1);
      giveItemSafe(player, ITEM_BATERIA_IMPERIAL, 1);
      player.sendMessage(`${PREFIX} §aRecibiste el §6Kit 5 Baterías Pirotécnicas §a(Chica 100, Mediana 200, Grande 300, Suprema 500 e §4§lImperial 1,000§a).`);
      playChristmasJingle(player, "gift");
    } else if (idx === 7) {
      giveItemSafe(player, ITEM_BRUJITA, 16);
      giveItemSafe(player, ITEM_HUEVO_CODORNIZ, 4);
      giveItemSafe(player, ITEM_BOMBA_HUMO, 4);
      giveItemSafe(player, ITEM_BUSCAPIES, 4);
      giveItemSafe(player, ITEM_PALOMA_R15, 4);
      giveItemSafe(player, ITEM_ABEJITA, 4);
      giveItemSafe(player, ITEM_FLASH_STROBE, 4);
      giveItemSafe(player, ITEM_VELA_ROMANA, 2);
      giveItemSafe(player, ITEM_LUZ_BENGALA, 4);
      giveItemSafe(player, ITEM_CHIFLADOR, 4);
      giveItemSafe(player, ITEM_MORTERO_MANO, 1);
      giveItemSafe(player, ITEM_VOLCAN_DORADO, 2);
      giveItemSafe(player, ITEM_REHILETE, 2);
      giveItemSafe(player, ITEM_METRALLETA, 2);
      giveItemSafe(player, ITEM_TUBO_MORTERO, 2);
      giveItemSafe(player, ITEM_TORITO_FERIA, 1);
      player.sendMessage(`${PREFIX} §aRecibiste el §c§lKit Gran Feria 9B §a(las 16 pirotecnias mexicanas 3D + Torito).`);
      playChristmasJingle(player, "gift");
    } else if (idx === 8) {
      openAdminGiveForm(player);
    } else if (idx === 9) {
      showChristmasWelcome(player, true);
    } else if (idx === 10) {
      spawnSnowTestBurst(player);
      player.sendMessage(`${PREFIX} §bRáfaga de nieve de prueba disparada frente a ti.`);
    } else if (idx === 11) {
      const nextEnabled = !cfg.autoEnabled;
      setAirdropConfig({ autoEnabled: nextEnabled });
      player.sendMessage(`${PREFIX} §eAirdrops automáticos: ${nextEnabled ? "§aACTIVADOS" : "§cPAUSADOS"}§e.`);
      openChristmasAdminMenu(player);
    } else if (idx === 12) {
      const nextBossEnabled = !bossCfg.autoEnabled;
      setBossConfig({ autoEnabled: nextBossEnabled });
      player.sendMessage(`${PREFIX} §bRotación automática de Jefes: ${nextBossEnabled ? "§aACTIVADA" : "§cPAUSADA"}§b.`);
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
  const snowMode = getSnowModeForPlayer(player);
  const inboxCount = getMailbox(player.name).length;
  const isAdmin = isChristmasAdmin(player);

  const adventStatus = advent.totalClaims >= 24
    ? "§aCompletado (24/24)"
    : canClaimToday
      ? `§a¡Día ${advent.totalClaims + 1} disponible!`
      : `§7Día ${advent.totalClaims}/24 (reclamado hoy)`;

  const mailboxSub = inboxCount > 0
    ? `§a¡${inboxCount} regalo(s) esperando!`
    : "§7Envía o recibe regalos con dedicatoria";

  const eventsSub = activeBoss
    ? `${activeBoss.color || "§b"}¡${activeBoss.name || "Jefe"} activo! §8(${activeAirdrops.size} airdrop)`
    : activeAirdrops.size > 0
      ? `§a${activeAirdrops.size} Airdrop(s) activo(s)`
      : `§7Próximo Airdrop en ~${Math.max(1, Math.ceil((nextScheduledAirdropAt - Date.now()) / 60000))}m`;

  const form = new ActionFormData()
    .title("§c§lEvento Navideño FCX")
    .body(
      `§f¡Felices Fiestas, §e${player.name}§f!\n` +
      `§7Bastones Navideños: §c§l${balance}\n` +
      `§7Elige una opción del menú festivo:`
    )
    .button(`§eCalendario de Adviento\n${adventStatus}`)
    .button(`§cTienda de Bastones\n§7Saldo: §f${balance} Bastones`)
    .button(`§dAmigo Secreto / Buzón\n${mailboxSub}`)
    .button(`§6Eventos: Airdrops y Jefe\n${eventsSub}`)
    .button(`§eTop Bastones Ganados\n§7Ranking histórico de la temporada`)
    .button(`§bNieve Ambiental: ${getSnowModeLabel(snowMode)}\n§7Clic para cambiar (OFF / Eventos / Global)`);

  if (isAdmin) {
    form.button("§5Panel Admin Navidad\n§7NPC Santa, Rey de la Escarcha y Airdrops");
  }
  form.button("§7Cerrar");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx === 0) {
      openAdventMenu(player);
    } else if (idx === 1) {
      openCandyShop(player);
    } else if (idx === 2) {
      openMailboxHub(player);
    } else if (idx === 3) {
      openAirdropStatusMenu(player);
    } else if (idx === 4) {
      openCandyEarnedRankingMenu(player);
    } else if (idx === 5) {
      const nextMode = snowMode === "events" ? "global" : snowMode === "global" ? "off" : "events";
      const applied = setSnowModeForPlayer(player, nextMode);
      if (applied === "global") {
        player.sendMessage(`${PREFIX} §bModo de nieve activo: §b§lNevada Global §7(nieva al aire libre en todo el Overworld).`);
        if (player.dimension?.id === "minecraft:overworld") {
          spawnSnowTestBurst(player);
        } else {
          player.sendMessage(`${PREFIX} §7(Verás la nevada al volver al Overworld.)`);
        }
      } else if (applied === "events") {
        player.sendMessage(`${PREFIX} §bModo de nieve activo: §a§lEventos y Spawn §7(nieva cerca del spawn, airdrops y jefes).`);
      } else {
        player.sendMessage(`${PREFIX} §bModo de nieve activo: §c§lOFF §7(nieve ambiental desactivada).`);
      }
      menuOpenDebounceTicks.delete(key);
      openChristmasHub(player);
    } else if (isAdmin && idx === 6) {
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
      try {
        const blockRegistry = event?.blockComponentRegistry;
        if (blockRegistry && typeof blockRegistry.registerCustomComponent === "function") {
          blockRegistry.registerCustomComponent("fcx:santa_mailbox_interact", {
            onPlayerInteract(ev) {
              try {
                handleSantaMailboxInteract(ev?.player);
              } catch (e) {}
            },
          });
          console.warn("[FCX Navidad] Registrado componente custom fcx:santa_mailbox_interact");
        }
      } catch (e) {
        console.warn(`[FCX Navidad] Error registrando fcx:santa_mailbox_interact: ${e}`);
      }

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

    if (target.typeId === ENTITY_PIROTECNIA_STALL) {
      system.run(() => openFireworksStallCatalog(player, target));
      return;
    }

    if (target.typeId === ENTITY_GIFT) {
      system.run(() => claimAirdropEntity(player, target));
      return;
    }

    if (target.typeId === ENTITY_PINATA) {
      system.run(() => handlePinataHit(player, target));
    }
  } catch (e) {
    console.warn(`[FCX Navidad] Error en playerInteractWithEntity: ${e}`);
  }
});

function showChristmasWelcome(player, isPreview = false) {
  if (!isValidPlayer(player)) return;
  if (!CHRISTMAS_WELCOME_ENABLED && !isPreview) return;

  const key = String(player.id || player.name).toLowerCase();
  const now = Date.now();
  if (!isPreview) {
    const last = welcomeCooldowns.get(key) || 0;
    if (now - last < WELCOME_COOLDOWN_MS) return;
    welcomeCooldowns.set(key, now);
    if (welcomeCooldowns.size > 200) {
      for (const [k, ts] of welcomeCooldowns.entries()) {
        if (now - ts >= WELCOME_COOLDOWN_MS) welcomeCooldowns.delete(k);
      }
    }
  }

  try {
    player.onScreenDisplay.setTitle("§c❄ §e§lLANIATEK §a❄", {
      subtitle: `§fBienvenido a §e${SERVER_BRAND_NAME} §7• §aNavidad`,
      fadeInDuration: 12,
      stayDuration: 70,
      fadeOutDuration: 18,
    });
  } catch (e) {}

  const bannerLine = "§c━§f━§a━§c━§f━§a━§c━§f━§a━§c━§f━§a━§c━§f━§a━§c━§f━§a━";
  player.sendMessage(bannerLine);
  player.sendMessage(`§a❄ §fBienvenido a §e§l${SERVER_BRAND_NAME} §c❄`);
  player.sendMessage("§7Usa §e/s:navidad §7(eventos) y §e/s:shop §7(tienda)");
  player.sendMessage(bannerLine);

  const pending = getMailbox(player.name);
  if (pending.length > 0) {
    player.sendMessage(
      `${PREFIX} §d¡Tienes §e${pending.length} regalo(s) §dpendiente(s) en tu Buzón! Abre §f/s:navidad §dpara reclamarlos.`
    );
  }

  const snowPref = getSnowModeForPlayer(player);
  if (snowPref !== "off" || isPreview) {
    playChristmasJingle(player, "welcome_song");
    for (const pulseTick of [0, 20, 40]) {
      system.runTimeout(() => {
        if (!isValidPlayer(player)) return;
        const loc = player.location;
        const dim = player.dimension;
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI * 2 * i) / 6 + pulseTick * 0.05;
          spawnParticleSafe(dim, "minecraft:snowflake_particle", {
            x: loc.x + Math.cos(ang) * 2.2,
            y: loc.y + 1.8 + (i % 3) * 0.4,
            z: loc.z + Math.sin(ang) * 2.2,
          });
        }
      }, pulseTick);
    }
  } else if (pending.length > 0) {
    playSoundSafe(player, "note.bell", { volume: 0.55, pitch: 1.25 });
  }
}

function isChristmasBridgeReady() {
  return typeof globalThis.__sqlite_is_ready_v3__ !== "function" ||
    Boolean(globalThis.__sqlite_is_ready_v3__(ADDON_ID));
}

world.afterEvents.playerSpawn.subscribe((event) => {
  try {
    const player = event?.player;
    if (!isValidPlayer(player)) return;
    const isInitial = Boolean(event.initialSpawn);
    const syncPlayerOnJoin = () => {
      try {
        if (!isValidPlayer(player)) return;
        registerKnownPlayer(player.name);
        const stats = getPlayerCandyStats(player, true);
        syncCandyEarnedScoreboard(player, stats.earned);
        if (isInitial) {
          system.runTimeout(() => {
            showChristmasWelcome(player, false);
          }, 35);
        }
      } catch (e) {}
    };
    if (isChristmasBridgeReady()) {
      syncPlayerOnJoin();
      return;
    }
    let elapsed = 0;
    const pollId = system.runInterval(() => {
      elapsed += 10;
      if (!isValidPlayer(player)) { system.clearRun(pollId); return; }
      if (!isChristmasBridgeReady() && elapsed < 240) return;
      system.clearRun(pollId);
      syncPlayerOnJoin();
    }, 10);
  } catch (e) {}
});

// =========================================================================
// FASE 8C: BUZÓN INTERACTIVO (fcx:santa_mailbox) Y 5 ÍTEMS INTERACTIVOS
// =========================================================================

const BELL_SCALE_PITCHES = [0.707, 0.794, 0.891, 0.944, 1.059, 1.189, 1.335, 1.414];

const MUSIC_BOX_SONGS = {
  jingle_bells: {
    name: "Jingle Bells",
    durationMs: 7400,
    notes: [
      { t: 0, s: "note.bell", p: 1.189, v: 0.75 }, { t: 0, s: "note.harp", p: 0.794, v: 0.42 },
      { t: 6, s: "note.bell", p: 1.189, v: 0.75 },
      { t: 12, s: "note.bell", p: 1.189, v: 0.82 }, { t: 12, s: "note.chime", p: 1.189, v: 0.45 },
      { t: 24, s: "note.bell", p: 1.189, v: 0.75 }, { t: 24, s: "note.harp", p: 0.794, v: 0.42 },
      { t: 30, s: "note.bell", p: 1.189, v: 0.75 },
      { t: 36, s: "note.bell", p: 1.189, v: 0.82 }, { t: 36, s: "note.chime", p: 1.189, v: 0.45 },
      { t: 48, s: "note.bell", p: 1.189, v: 0.78 }, { t: 48, s: "note.harp", p: 0.944, v: 0.42 },
      { t: 54, s: "note.bell", p: 1.414, v: 0.82 },
      { t: 60, s: "note.bell", p: 0.944, v: 0.78 },
      { t: 68, s: "note.bell", p: 1.059, v: 0.78 },
      { t: 74, s: "note.bell", p: 1.189, v: 0.88 }, { t: 74, s: "note.chime", p: 1.189, v: 0.50 },
      { t: 92, s: "note.bell", p: 1.260, v: 0.80 }, { t: 92, s: "note.harp", p: 0.794, v: 0.42 },
      { t: 98, s: "note.bell", p: 1.260, v: 0.80 },
      { t: 104, s: "note.bell", p: 1.260, v: 0.82 },
      { t: 112, s: "note.bell", p: 1.260, v: 0.78 },
      { t: 118, s: "note.bell", p: 1.189, v: 0.78 },
      { t: 124, s: "note.bell", p: 1.189, v: 0.78 },
      { t: 130, s: "note.bell", p: 1.059, v: 0.78 },
      { t: 136, s: "note.bell", p: 1.059, v: 0.78 },
      { t: 142, s: "note.bell", p: 0.944, v: 0.90 }, { t: 142, s: "note.chime", p: 1.414, v: 0.55 },
    ],
  },
  noche_de_paz: {
    name: "Noche de Paz",
    durationMs: 8200,
    notes: [
      { t: 0, s: "note.chime", p: 1.059, v: 0.72 }, { t: 0, s: "note.harp", p: 0.707, v: 0.38 },
      { t: 12, s: "note.chime", p: 1.189, v: 0.70 },
      { t: 18, s: "note.chime", p: 1.059, v: 0.72 },
      { t: 26, s: "note.chime", p: 0.891, v: 0.78 }, { t: 26, s: "note.bell", p: 0.891, v: 0.40 },
      { t: 44, s: "note.chime", p: 1.059, v: 0.72 }, { t: 44, s: "note.harp", p: 0.707, v: 0.38 },
      { t: 56, s: "note.chime", p: 1.189, v: 0.70 },
      { t: 62, s: "note.chime", p: 1.059, v: 0.72 },
      { t: 70, s: "note.chime", p: 0.891, v: 0.78 }, { t: 70, s: "note.bell", p: 0.891, v: 0.40 },
      { t: 88, s: "note.bell", p: 1.414, v: 0.76 }, { t: 88, s: "note.harp", p: 0.944, v: 0.40 },
      { t: 100, s: "note.bell", p: 1.414, v: 0.74 },
      { t: 108, s: "note.bell", p: 1.189, v: 0.80 },
      { t: 124, s: "note.bell", p: 1.335, v: 0.78 }, { t: 124, s: "note.harp", p: 0.891, v: 0.40 },
      { t: 136, s: "note.bell", p: 1.335, v: 0.76 },
      { t: 146, s: "note.bell", p: 1.059, v: 0.85 }, { t: 146, s: "note.chime", p: 1.414, v: 0.50 },
    ],
  },
  campanas_posada: {
    name: "Campanas de Posada",
    durationMs: 6600,
    notes: [
      { t: 0, s: "note.bell", p: 0.944, v: 0.78 }, { t: 0, s: "note.harp", p: 0.707, v: 0.42 },
      { t: 5, s: "note.bell", p: 1.189, v: 0.78 },
      { t: 10, s: "note.bell", p: 1.414, v: 0.82 },
      { t: 16, s: "note.bell", p: 1.189, v: 0.76 },
      { t: 22, s: "note.bell", p: 1.260, v: 0.80 }, { t: 22, s: "note.chime", p: 1.260, v: 0.45 },
      { t: 28, s: "note.bell", p: 1.059, v: 0.78 },
      { t: 36, s: "note.bell", p: 0.944, v: 0.78 }, { t: 36, s: "note.harp", p: 0.707, v: 0.42 },
      { t: 41, s: "note.bell", p: 1.189, v: 0.78 },
      { t: 46, s: "note.bell", p: 1.414, v: 0.84 },
      { t: 52, s: "note.bell", p: 1.587, v: 0.84 },
      { t: 60, s: "note.bell", p: 1.414, v: 0.82 }, { t: 60, s: "note.chime", p: 1.414, v: 0.48 },
      { t: 68, s: "note.bell", p: 1.189, v: 0.78 },
      { t: 74, s: "note.bell", p: 1.260, v: 0.80 },
      { t: 80, s: "note.bell", p: 1.414, v: 0.82 },
      { t: 88, s: "note.bell", p: 1.587, v: 0.85 }, { t: 88, s: "note.harp", p: 1.059, v: 0.45 },
      { t: 96, s: "note.bell", p: 1.414, v: 0.80 },
      { t: 104, s: "note.bell", p: 1.189, v: 0.80 },
      { t: 112, s: "note.bell", p: 1.414, v: 0.88 }, { t: 112, s: "note.chime", p: 1.888, v: 0.52 },
      { t: 122, s: "note.bell", p: 1.587, v: 0.90 },
    ],
  },
};

function checkToyCooldown(player, itemId, cooldownMs) {
  const key = `${String(player.id || player.name).toLowerCase()}:${itemId}`;
  const now = Date.now();
  const until = toyCooldowns.get(key) || 0;
  if (now < until) {
    const rem = Math.max(0.1, (until - now) / 1000).toFixed(1);
    try { player.onScreenDisplay.setActionBar(`§eEspera §f${rem}s §epara volver a usarlo.`); } catch (e) {}
    return false;
  }
  toyCooldowns.set(key, now + cooldownMs);
  if (toyCooldowns.size > 300) {
    for (const [k, ts] of toyCooldowns.entries()) {
      if (now >= ts) toyCooldowns.delete(k);
    }
  }
  return true;
}

function consumeOneHeldItem(player, expectedTypeId) {
  const inv = player.getComponent("minecraft:inventory")?.container;
  const slot = player.selectedSlotIndex;
  const held = inv?.getItem(slot);
  if (!inv || !held || held.typeId !== expectedTypeId) return false;
  if (held.amount > 1) {
    held.amount -= 1;
    inv.setItem(slot, held);
  } else {
    inv.setItem(slot, undefined);
  }
  return true;
}

function playSoundNear(dim, location, maxDistance, soundId, opts) {
  try {
    const players = dim.getPlayers({ location, maxDistance });
    for (const p of players) {
      if (isValidPlayer(p)) playSoundSafe(p, soundId, opts);
    }
  } catch (e) {}
}

function playMusicBoxCarol(player, songKey) {
  if (!isValidPlayer(player)) return;
  const song = MUSIC_BOX_SONGS[songKey];
  if (!song) return;

  const pKey = String(player.id || player.name).toLowerCase();
  const now = Date.now();
  const dim = player.dimension;
  const loc = player.location;

  // Evitar que dos cajitas musicales suenen encimadas en la misma zona (radio 18)
  for (const [otherKey, session] of activeMusicBoxes.entries()) {
    if (now >= session.endsAt) {
      activeMusicBoxes.delete(otherKey);
      continue;
    }
    if (otherKey !== pKey && session.dimId === dim.id) {
      const dx = session.x - loc.x;
      const dy = session.y - loc.y;
      const dz = session.z - loc.z;
      if (dx * dx + dy * dy + dz * dz <= 18 * 18) {
        player.sendMessage(`${PREFIX} §eYa hay una Cajita Musical sonando muy cerca. Espera unos segundos.`);
        return;
      }
    }
  }

  const sessionId = ++musicBoxSeq;
  const endsAt = now + song.durationMs;
  activeMusicBoxes.set(pKey, { sessionId, dimId: dim.id, x: loc.x, y: loc.y, z: loc.z, endsAt });
  player.sendMessage(`${PREFIX} §d♪ Reproduciendo §e${song.name} §dpara los jugadores cercanos.`);

  for (const note of song.notes) {
    system.runTimeout(() => {
      const current = activeMusicBoxes.get(pKey);
      if (!current || current.sessionId !== sessionId) return;
      if (!isValidPlayer(player)) {
        activeMusicBoxes.delete(pKey);
        return;
      }
      const pLoc = player.location;
      current.x = pLoc.x; current.y = pLoc.y; current.z = pLoc.z;
      playSoundNear(player.dimension, pLoc, 12, note.s, { volume: note.v, pitch: note.p });
    }, note.t);
  }

  const totalTicks = Math.ceil(song.durationMs / 50);
  for (let tick = 0; tick < totalTicks; tick += 12) {
    system.runTimeout(() => {
      const current = activeMusicBoxes.get(pKey);
      if (!current || current.sessionId !== sessionId || !isValidPlayer(player)) return;
      const pLoc = player.location;
      spawnParticleSafe(player.dimension, "minecraft:note_particle", {
        x: pLoc.x + (Math.random() - 0.5) * 0.9,
        y: pLoc.y + 2.15,
        z: pLoc.z + (Math.random() - 0.5) * 0.9,
      });
    }, tick);
  }

  system.runTimeout(() => {
    const current = activeMusicBoxes.get(pKey);
    if (current && current.sessionId === sessionId) activeMusicBoxes.delete(pKey);
  }, totalTicks + 5);
}

function openMusicBoxMenu(player) {
  if (!isValidPlayer(player)) return;
  const form = new ActionFormData()
    .title("§d§lCajita Musical Navideña")
    .body("§7Elige un villancico para reproducir en radio §e12 bloques§7:")
    .button("§a♪ Jingle Bells\n§7Alegre y festivo (~7s)")
    .button("§b♪ Noche de Paz\n§7Suave y tranquilo (~8s)")
    .button("§e♪ Campanas de Posada\n§7Festivo rápido (~6.5s)")
    .button("§cSilenciar música cercana\n§7Detiene tu reproducción actual");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    const pKey = String(player.id || player.name).toLowerCase();
    if (idx === 0) playMusicBoxCarol(player, "jingle_bells");
    else if (idx === 1) playMusicBoxCarol(player, "noche_de_paz");
    else if (idx === 2) playMusicBoxCarol(player, "campanas_posada");
    else if (idx === 3) {
      if (activeMusicBoxes.delete(pKey)) {
        player.sendMessage(`${PREFIX} §7Has silenciado tu Cajita Musical.`);
      } else {
        player.sendMessage(`${PREFIX} §7No tenías ninguna melodía activa.`);
      }
    }
  });
}

function handleToyItemUse(player, item) {
  if (!isValidPlayer(player) || !item) return;
  const typeId = item.typeId;
  const dim = player.dimension;

  if (typeId === ITEM_BELL) {
    if (!checkToyCooldown(player, ITEM_BELL, 1500)) return;
    const rot = player.getRotation();
    // pitch: -90 (arriba = agudo) a +90 (abajo = grave)
    const norm = Math.max(0, Math.min(1, (90 - (rot?.x || 0)) / 180));
    const idx = Math.min(BELL_SCALE_PITCHES.length - 1, Math.floor(norm * BELL_SCALE_PITCHES.length));
    const basePitch = BELL_SCALE_PITCHES[idx];
    const loc = player.location;

    if (player.isSneaking) {
      for (const step of [
        { t: 0, p: basePitch },
        { t: 3, p: Math.min(2.0, basePitch * 1.122) },
        { t: 6, p: Math.min(2.0, basePitch * 1.26) },
      ]) {
        system.runTimeout(() => {
          if (!isValidPlayer(player)) return;
          playSoundNear(player.dimension, player.location, 12, "note.bell", { volume: 0.85, pitch: step.p });
        }, step.t);
      }
    } else {
      playSoundNear(dim, loc, 12, "note.bell", { volume: 0.85, pitch: basePitch });
    }
    for (let i = 0; i < 4; i++) {
      spawnParticleSafe(dim, i % 2 === 0 ? "minecraft:note_particle" : "minecraft:endrod", {
        x: loc.x + (Math.random() - 0.5) * 1.1,
        y: loc.y + 1.6 + Math.random() * 0.6,
        z: loc.z + (Math.random() - 0.5) * 1.1,
      });
    }
    return;
  }

  if (typeId === ITEM_FROST_SNOWBALL) {
    if (!checkToyCooldown(player, ITEM_FROST_SNOWBALL, 1200)) return;
    if (!consumeOneHeldItem(player, ITEM_FROST_SNOWBALL)) return;
    try {
      const head = player.getHeadLocation();
      const dir = player.getViewDirection();
      const spawnPos = { x: head.x + dir.x * 1.15, y: head.y + dir.y * 1.15, z: head.z + dir.z * 1.15 };
      const proj = dim.spawnEntity("minecraft:snowball", spawnPos);
      try {
        proj.applyImpulse({ x: dir.x * 1.5, y: dir.y * 1.5 + 0.12, z: dir.z * 1.5 });
      } catch (e) {}
      playSoundNear(dim, head, 12, "random.bow", { volume: 0.7, pitch: 1.35 });

      const projId = proj.id;
      trackedFrostSnowballs.set(projId, {
        shooterId: player.id,
        shooterName: player.name,
        dimId: dim.id,
        spawnedAt: Date.now(),
      });
      if (trackedFrostSnowballs.size > 40) {
        const now = Date.now();
        for (const [k, v] of trackedFrostSnowballs.entries()) {
          if (now - v.spawnedAt > 6000) trackedFrostSnowballs.delete(k);
        }
      }
      for (let step = 1; step <= 14; step++) {
        system.runTimeout(() => {
          if (!trackedFrostSnowballs.has(projId)) return;
          const ent = world.getEntity(projId);
          if (!ent || !ent.isValid) {
            trackedFrostSnowballs.delete(projId);
            return;
          }
          spawnParticleSafe(ent.dimension, "minecraft:snowflake_particle", ent.location);
        }, step * 2);
      }
      system.runTimeout(() => trackedFrostSnowballs.delete(projId), 100);
    } catch (e) {
      giveItemSafe(player, ITEM_FROST_SNOWBALL, 1); // rollback
    }
    return;
  }

  if (typeId === ITEM_CONFETTI_CANNON) {
    if (!checkToyCooldown(player, ITEM_CONFETTI_CANNON, 2500)) return;
    if (!consumeOneHeldItem(player, ITEM_CONFETTI_CANNON)) return;
    const head = player.getHeadLocation();
    const dir = player.getViewDirection();
    for (const dist of [1.1, 2.2, 3.3, 4.4]) {
      spawnParticleSafe(dim, "fcx:confetti_burst", {
        x: head.x + dir.x * dist + (Math.random() - 0.5) * 0.4,
        y: head.y + dir.y * dist + 0.15 * dist,
        z: head.z + dir.z * dist + (Math.random() - 0.5) * 0.4,
      });
    }
    playSoundNear(dim, head, 14, "firework.blast", { volume: 0.75, pitch: 1.28 });
    system.runTimeout(() => {
      if (!isValidPlayer(player)) return;
      playSoundNear(player.dimension, player.location, 14, "firework.twinkle", { volume: 0.65, pitch: 1.32 });
    }, 4);
    return;
  }

  if (typeId === ITEM_SNOW_WAND) {
    if (!checkToyCooldown(player, ITEM_SNOW_WAND, 4000)) return;
    const head = player.getHeadLocation();
    const dir = player.getViewDirection();
    const cloud = {
      x: head.x + dir.x * 3.0,
      y: head.y + Math.max(-0.5, dir.y * 2.0) + 1.8,
      z: head.z + dir.z * 3.0,
    };
    playSoundNear(dim, head, 12, "beacon.power", { volume: 0.55, pitch: 1.48 });

    for (let pulse = 0; pulse < 7; pulse++) {
      system.runTimeout(() => {
        for (let i = 0; i < 6; i++) {
          spawnParticleSafe(dim, "minecraft:snowflake_particle", {
            x: cloud.x + (Math.random() - 0.5) * 2.2,
            y: cloud.y + (Math.random() - 0.5) * 0.6,
            z: cloud.z + (Math.random() - 0.5) * 2.2,
          });
        }
        spawnParticleSafe(dim, "minecraft:endrod", {
          x: cloud.x + (Math.random() - 0.5) * 1.4,
          y: cloud.y - 0.3,
          z: cloud.z + (Math.random() - 0.5) * 1.4,
        });
      }, pulse * 10);
    }

    if (player.isSneaking) {
      try {
        player.addEffect("speed", 80, { amplifier: 0, showParticles: true });
        player.onScreenDisplay.setActionBar("§b❄ ¡Brisa invernal! §fVelocidad I (4s)");
      } catch (e) {}
    }
    return;
  }

  if (typeId === ITEM_MUSIC_BOX) {
    if (!checkToyCooldown(player, ITEM_MUSIC_BOX, 2000)) return;
    openMusicBoxMenu(player);
  }
}

function handleSantaMailboxInteract(player) {
  if (!isValidPlayer(player)) return;
  const pKey = String(player.id || player.name).toLowerCase();
  const nowTick = system.currentTick;
  const lastTick = mailboxBlockDebounceTicks.get(pKey);
  if (lastTick !== undefined) {
    const delta = nowTick - lastTick;
    if (delta >= 0 && delta < 15) return;
  }
  mailboxBlockDebounceTicks.set(pKey, nowTick);
  if (mailboxBlockDebounceTicks.size > 200) {
    for (const [k, t] of mailboxBlockDebounceTicks.entries()) {
      if (nowTick - t >= 60 || nowTick < t) mailboxBlockDebounceTicks.delete(k);
    }
  }
  playSoundSafe(player, "note.bell", { volume: 0.7, pitch: 1.25 });
  system.run(() => openMailboxHub(player, true));
}

try {
  world.afterEvents.playerInteractWithBlock.subscribe((event) => {
    try {
      const player = event?.player;
      const block = event?.block;
      if (!isValidPlayer(player) || !block || block.typeId !== BLOCK_MAILBOX) return;
      handleSantaMailboxInteract(player);
    } catch (e) {}
  });
} catch (e) {}

try {
  world.afterEvents.projectileHitEntity.subscribe((event) => {
    try {
      const proj = event?.projectile;
      if (!proj) return;
      const meta = trackedFrostSnowballs.get(proj.id);
      if (!meta) return;
      trackedFrostSnowballs.delete(proj.id);

      const hitInfo = event.getEntityHit?.();
      const target = hitInfo?.entity;
      const loc = event.location || target?.location;
      const dim = event.dimension || target?.dimension;

      if (dim && loc) {
        for (let i = 0; i < 8; i++) {
          spawnParticleSafe(dim, "minecraft:snowflake_particle", {
            x: loc.x + (Math.random() - 0.5) * 0.9,
            y: loc.y + 0.4 + Math.random() * 0.8,
            z: loc.z + (Math.random() - 0.5) * 0.9,
          });
        }
        playSoundNear(dim, loc, 10, "dig.snow", { volume: 0.85, pitch: 1.2 });
      }

      if (!target || !target.isValid) return;
      if (target.typeId === "minecraft:player") {
        if (target.id === meta.shooterId || !isCombatTargetPlayer(target)) return;
        target.addEffect("slowness", 60, { amplifier: 0, showParticles: true });
        try {
          target.onScreenDisplay.setActionBar(`§b❄ ¡${meta.shooterName} te lanzó una Bola Escarchada!`);
        } catch (e) {}
      } else if (HOSTILE_MOB_TYPES.has(target.typeId)) {
        target.addEffect("slowness", 60, { amplifier: 0, showParticles: true });
      }
    } catch (e) {}
  });
} catch (e) {}

try {
  world.afterEvents.projectileHitBlock.subscribe((event) => {
    try {
      const proj = event?.projectile;
      if (!proj) return;
      if (!trackedFrostSnowballs.has(proj.id)) return;
      trackedFrostSnowballs.delete(proj.id);
      const dim = event.dimension;
      const loc = event.location;
      if (dim && loc) {
        for (let i = 0; i < 6; i++) {
          spawnParticleSafe(dim, "minecraft:snowflake_particle", {
            x: loc.x + (Math.random() - 0.5) * 0.7,
            y: loc.y + 0.2 + Math.random() * 0.5,
            z: loc.z + (Math.random() - 0.5) * 0.7,
          });
        }
        playSoundNear(dim, loc, 10, "dig.snow", { volume: 0.75, pitch: 1.15 });
      }
    } catch (e) {}
  });
} catch (e) {}

// =========================================================================
// FASE 9C (v1.10.0): PUESTO 3D DE PIROTECNIA ("EL PUESTO DE DON COHETE")
// =========================================================================

const STALL_MAX_MONEY = 2147483647;
const STALL_INTERACT_DEBOUNCE_TICKS = 15;
const STALL_GREET_COOLDOWN_MS = 10000;
const STALL_AMBIENT_INTERVAL_TICKS = 110;
const STALL_AMBIENT_RADIUS_SQ = 14 * 14;

const stallInteractDebounceTicks = new Map(); // playerKey -> tick
const stallGreetCooldowns = new Map();        // playerKey -> timestampMs
const stallPurchaseLocks = new Set();         // playerKey
const stallCurrencyPref = new Map();          // playerKey -> "bastones" | "money"
let stallGreetIndex = 0;

const STALL_GREETINGS = [
  '§6Don Cohete: §f"¡Pásele! Hay baterías, toritos y cohetes recién salidos."',
  '§6Don Cohete: §f"¡Aproveche los Combos de Fiesta con 15% de ahorro!"',
  '§6Don Cohete: §f"Pura pólvora segura: show en grande y cero daño a bloques."',
  '§6Don Cohete: §f"¿Armando la posada? Aquí hay desde brujitas hasta la Suprema."',
];

const STALL_CATALOG = {
  throwables: {
    title: "§c§lArrojadizos y Chispas",
    subtitle: "§7Pirotecnia arrojadiza con física real (0 daño a bloques):",
    items: [
      { id: ITEM_CEBOLLITA, name: "Cebollita Pirotécnica", desc: "Gira 4.2s en suelo", bastones: 3, money: 25, maxStack: 64, icon: "textures/items/fcx_cebollita" },
      { id: ITEM_COHETON, name: "Paloma / Cohetón", desc: "Mecha + gran estallido", bastones: 8, money: 40, maxStack: 32, icon: "textures/items/fcx_coheton_mexicano" },
      { id: ITEM_BRUJITA, name: "Brujitas / Tronadores", desc: "Impacto instantáneo", bastones: 1, money: 15, maxStack: 32, icon: "textures/items/fcx_brujita" },
      { id: ITEM_HUEVO_CODORNIZ, name: "Huevo de Codorniz", desc: "Rebota + lluvia crepitante", bastones: 3, money: 35, maxStack: 16, icon: "textures/items/fcx_huevo_codorniz" },
      { id: ITEM_BOMBA_HUMO, name: "Bomba de Humo Colores", desc: "5s de nube RGB densa", bastones: 4, money: 45, maxStack: 16, icon: "textures/items/fcx_bomba_humo" },
      { id: ITEM_BUSCAPIES, name: "Buscapiés / Ratón Loco", desc: "Zigzaguea 3.5s en piso", bastones: 4, money: 45, maxStack: 16, icon: "textures/items/fcx_buscapies" },
      { id: ITEM_PALOMA_R15, name: "R-15 Cañón Trueno", desc: "Detonación + onda de choque", bastones: 11, money: 95, maxStack: 8, icon: "textures/items/fcx_paloma_r15" },
      { id: ITEM_ABEJITA, name: "Abejita Giratoria", desc: "Despega en espiral", bastones: 4, money: 50, maxStack: 16, icon: "textures/items/fcx_abejita" },
      { id: ITEM_FLASH_STROBE, name: "Bomba Estroboscópica", desc: "12 flashes acelerados", bastones: 6, money: 65, maxStack: 12, icon: "textures/items/fcx_flash_strobe" },
    ],
  },
  handheld: {
    title: "§e§lDe Mano y Apuntados",
    subtitle: "§7Se disparan directo desde tu mano hacia donde miras:",
    items: [
      { id: ITEM_XMAS_FIREWORK, name: "Cohete Navideño", desc: "Doble corona en el cielo", bastones: 6, money: 50, maxStack: 64, icon: "textures/items/fcx_christmas_firework" },
      { id: ITEM_LUZ_BENGALA, name: "Luz de Bengala", desc: "10s en mano • agacha=arcoíris", bastones: 3, money: 30, maxStack: 16, icon: "textures/items/fcx_luz_bengala" },
      { id: ITEM_CHIFLADOR, name: "Chiflador de Varita", desc: "Silbido agudo dirigido", bastones: 4, money: 45, maxStack: 16, icon: "textures/items/fcx_chiflador" },
      { id: ITEM_VELA_ROMANA, name: "Vela Romana (8 Tiros)", desc: "8 bolas luminosas", bastones: 13, money: 110, maxStack: 4, icon: "textures/items/fcx_vela_romana" },
      { id: ITEM_MORTERO_MANO, name: "Mortero de Mano Festivo", desc: "Reutilizable • 6 diseños", bastones: 240, money: 1200, maxStack: 1, icon: "textures/items/fcx_mortero_mano" },
    ],
  },
  ground: {
    title: "§6§lPiso 3D y Torito de Feria",
    subtitle: "§7Espectáculos 3D colocables en el suelo y Torito artesanal:",
    items: [
      { id: ITEM_VOLCAN_DORADO, name: "Volcán Dorado 3D", desc: "Erupción 8s hasta 7b", bastones: 14, money: 140, maxStack: 8, icon: "textures/items/fcx_volcan_dorado" },
      { id: ITEM_REHILETE, name: "Rehilete 3D", desc: "Rueda giratoria 7s", bastones: 15, money: 160, maxStack: 8, icon: "textures/items/fcx_rehilete" },
      { id: ITEM_METRALLETA, name: "Metralleta 24 Tiros 3D", desc: "Ristra rápida + remate", bastones: 17, money: 185, maxStack: 8, icon: "textures/items/fcx_metralleta" },
      { id: ITEM_TUBO_MORTERO, name: "Mortero Calibre Grueso 3D", desc: "Mega-bomba a 24b", bastones: 42, money: 240, maxStack: 8, icon: "textures/items/fcx_tubo_mortero" },
      { id: ITEM_TORITO_FERIA, name: "Torito de Feria 3D", desc: "Show 16s + final tricolor", bastones: 210, money: 950, maxStack: 2, icon: "textures/items/fcx_torito_feria" },
    ],
  },
  bigshows: {
    title: "§d§lBaterías y Castillos",
    subtitle: "§7Baterías 3D (24 diseños · 100 a 1,000 tiros) y Castillos monumentales:",
    items: [
      { id: ITEM_BATERIA_CHICA, name: "Batería Chica (100 Tiros)", desc: "Show ~32s • 3x3", bastones: 65, money: 280, maxStack: 8, icon: "textures/items/fcx_bateria_chica" },
      { id: ITEM_BATERIA_MEDIANA, name: "Batería Mediana (200 Tiros)", desc: "Show ~48s • 5x5", bastones: 150, money: 680, maxStack: 4, icon: "textures/items/fcx_bateria_mediana" },
      { id: ITEM_BATERIA_GRANDE, name: "Batería Grande (300 Tiros)", desc: "Show ~65s • 6 Actos", bastones: 300, money: 1450, maxStack: 2, icon: "textures/items/fcx_bateria_grande" },
      { id: ITEM_BATERIA_SUPREMA, name: "Batería Suprema (500 Tiros)", desc: "22 Diseños • ~90s", bastones: 550, money: 2800, maxStack: 1, icon: "textures/items/fcx_bateria_suprema" },
      { id: ITEM_BATERIA_IMPERIAL, name: "★ Batería Imperial (1,000 Tiros)", desc: "EXCLUSIVA • 8 Actos • 2m15s", bastones: 1800, money: 12500, maxStack: 1, icon: "textures/items/fcx_bateria_imperial_1000" },
      { id: ITEM_CASTILLO, name: "Castillo Chico", desc: "Torre 3D • 12s", bastones: 85, money: 350, maxStack: 8, icon: "textures/items/fcx_castillo_pirotecnico" },
      { id: ITEM_CASTILLO_MEDIANO, name: "Castillo Mediano", desc: "2 ruedas + 6 cohetes • 20s", bastones: 190, money: 850, maxStack: 4, icon: "textures/items/fcx_castillo_mediano" },
      { id: ITEM_CASTILLO_GRANDE, name: "Castillo Grande", desc: "Monumental 5b • 30s", bastones: 380, money: 1800, maxStack: 2, icon: "textures/items/fcx_castillo_grande" },
    ],
  },
};

const STALL_COMBOS = [
  {
    id: "bolsa_callejera",
    name: "Bolsa Callejera",
    summary: "16x Brujitas • 4x Cebollitas • 4x Bengala • 2x Buscapiés",
    bastones: 40,
    bastonesRegular: 48,
    money: 465,
    moneyRegular: 550,
    slotsNeeded: 4,
    icon: "textures/items/fcx_brujita",
    items: [
      { id: ITEM_BRUJITA, amount: 16 },
      { id: ITEM_CEBOLLITA, amount: 4 },
      { id: ITEM_LUZ_BENGALA, amount: 4 },
      { id: ITEM_BUSCAPIES, amount: 2 },
    ],
  },
  {
    id: "posada_familiar",
    name: "Pack Posada Familiar",
    summary: "1x Batería Chica • 2x Volcán • 1x Rehilete • 2x Vela Romana",
    bastones: 114,
    bastonesRegular: 134,
    money: 799,
    moneyRegular: 940,
    slotsNeeded: 4,
    icon: "textures/items/fcx_bateria_chica",
    items: [
      { id: ITEM_BATERIA_CHICA, amount: 1 },
      { id: ITEM_VOLCAN_DORADO, amount: 2 },
      { id: ITEM_REHILETE, amount: 1 },
      { id: ITEM_VELA_ROMANA, amount: 2 },
    ],
  },
  {
    id: "gran_feria",
    name: "Pack Gran Feria Mexicana",
    summary: "1x Batería Grande • 1x Torito • 1x Metralleta • 2x R-15",
    bastones: 465,
    bastonesRegular: 549,
    money: 2355,
    moneyRegular: 2775,
    slotsNeeded: 4,
    icon: "textures/items/fcx_torito_feria",
    items: [
      { id: ITEM_BATERIA_GRANDE, amount: 1 },
      { id: ITEM_TORITO_FERIA, amount: 1 },
      { id: ITEM_METRALLETA, amount: 1 },
      { id: ITEM_PALOMA_R15, amount: 2 },
    ],
  },
  {
    id: "show_supremo",
    name: "Pack Show Supremo",
    summary: "1x Batería Suprema • 1x Castillo Mediano • 2x Mortero • 1x Torito",
    bastones: 879,
    bastonesRegular: 1034,
    money: 4315,
    moneyRegular: 5080,
    slotsNeeded: 4,
    icon: "textures/items/fcx_bateria_suprema",
    items: [
      { id: ITEM_BATERIA_SUPREMA, amount: 1 },
      { id: ITEM_CASTILLO_MEDIANO, amount: 1 },
      { id: ITEM_TUBO_MORTERO, amount: 2 },
      { id: ITEM_TORITO_FERIA, amount: 1 },
    ],
  },
];

function getMoneyObjectiveSafe() {
  try {
    return world.scoreboard.getObjective("money") || null;
  } catch (e) {
    return null;
  }
}

function getMoneyBalanceSafe(player) {
  if (!isValidPlayer(player)) return 0;
  const obj = getMoneyObjectiveSafe();
  if (!obj) return 0;
  try {
    const score = obj.getScore(player);
    if (score !== undefined) return Math.max(0, Math.min(STALL_MAX_MONEY, Math.floor(Number(score) || 0)));
  } catch (e) {}
  try {
    const score = obj.getScore(player.name);
    return Math.max(0, Math.min(STALL_MAX_MONEY, Math.floor(Number(score) || 0)));
  } catch (e) {
    return 0;
  }
}

function writeMoneyBalanceSafe(player, amount) {
  const obj = getMoneyObjectiveSafe();
  if (!obj || !isValidPlayer(player)) return false;
  const normalized = Math.floor(Number(amount));
  if (!Number.isSafeInteger(normalized) || normalized < 0 || normalized > STALL_MAX_MONEY) return false;
  try {
    try {
      obj.setScore(player, normalized);
    } catch (e) {
      obj.setScore(player.name, normalized);
    }
    const confirmed = getMoneyBalanceSafe(player) === normalized;
    if (confirmed && player?.name && typeof system?.sendScriptEvent === "function") {
      try { system.sendScriptEvent("currency:wealth_ping", player.name); } catch (e) {}
    }
    return confirmed;
  } catch (e) {
    return false;
  }
}

function formatStallCurrency(amount) {
  return String(Math.max(0, Math.floor(Number(amount) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function executeStallPurchase(player, label, costBastones, costMoney, currencyMode, deliverItems, slotsNeeded) {
  if (!isValidPlayer(player)) return false;
  const pKey = String(player.id || player.name).toLowerCase();
  if (stallPurchaseLocks.has(pKey)) return false;
  stallPurchaseLocks.add(pKey);

  try {
    const useMoney = currencyMode === "money";
    const cost = useMoney ? Math.floor(costMoney) : Math.floor(costBastones);
    if (!Number.isSafeInteger(cost) || cost <= 0) return false;

    const emptySlots = getEmptyInventorySlots(player);
    if (emptySlots < slotsNeeded) {
      player.sendMessage(
        `${PREFIX} §cNecesitas al menos §e${slotsNeeded} espacio(s) libre(s) §cen tu inventario §7(tienes ${emptySlots}).`
      );
      playSoundSafe(player, "note.bass", { volume: 0.8, pitch: 0.65 });
      return false;
    }

    let moneyBefore = 0;
    if (useMoney) {
      moneyBefore = getMoneyBalanceSafe(player);
      if (moneyBefore < cost) {
        player.sendMessage(
          `${PREFIX} §cSaldo insuficiente: necesitas §e$${formatStallCurrency(cost)} §7(tienes $${formatStallCurrency(moneyBefore)}).`
        );
        playSoundSafe(player, "note.bass", { volume: 0.8, pitch: 0.65 });
        return false;
      }
      if (!writeMoneyBalanceSafe(player, moneyBefore - cost)) {
        player.sendMessage(`${PREFIX} §cNo se pudo procesar el pago con Dinero. Intenta de nuevo.`);
        return false;
      }
    } else {
      const canesBefore = getCandyCanes(player);
      if (canesBefore < cost) {
        player.sendMessage(
          `${PREFIX} §cTe faltan Bastones: necesitas §c${cost} Bastones §7(tienes ${canesBefore}).`
        );
        playSoundSafe(player, "note.bass", { volume: 0.8, pitch: 0.65 });
        return false;
      }
      if (!spendCandyCanes(player, cost)) {
        player.sendMessage(`${PREFIX} §cNo se pudo procesar el pago con Bastones.`);
        return false;
      }
    }

    // Entrega atómica con rollback garantizado si algún ítem falla
    const deliveredSoFar = [];
    let anyDropped = false;
    let deliveryOk = true;
    for (const spec of deliverItems) {
      const res = giveItemSafe(player, spec.id, spec.amount);
      if (!res || !res.ok) {
        deliveryOk = false;
        break;
      }
      if (res.dropped) anyDropped = true;
      deliveredSoFar.push(spec);
    }

    if (!deliveryOk) {
      // Revertir los ítems parcialmente entregados y devolver el pago
      for (const prev of deliveredSoFar) {
        try { countAndConsumeItem(player, prev.id, prev.amount); } catch (e) {}
      }
      if (useMoney) {
        writeMoneyBalanceSafe(player, moneyBefore);
      } else {
        addCandyCanes(player, cost, false);
      }
      player.sendMessage(`${PREFIX} §cError entregando §f${label}§c. Tu saldo fue devuelto íntegramente.`);
      return false;
    }

    stallCurrencyPref.set(pKey, useMoney ? "money" : "bastones");
    playSoundSafe(player, "random.orb", { volume: 0.85, pitch: 1.25 });
    playSoundAtLocation(player.dimension, "fcx.fw.snap_pop", {
      x: player.location.x,
      y: player.location.y + 1.4,
      z: player.location.z,
    }, { volume: 0.42, pitch: 1.28, maxDistance: 14 });

    const paidText = useMoney
      ? `§e$${formatStallCurrency(cost)}`
      : `§c${cost} Bastones`;
    player.sendMessage(`${PREFIX} §6Don Cohete: §a¡Gracias! Llevas §f${label} §apor ${paidText}§a.`);
    if (anyDropped) {
      player.sendMessage(`${PREFIX} §eAviso: algún ítem cayó al suelo porque tu inventario se llenó.`);
    }
    return true;
  } finally {
    stallPurchaseLocks.delete(pKey);
  }
}

function openStallMainMenu(player) {
  if (!isValidPlayer(player)) return;
  const canes = getCandyCanes(player);
  const money = getMoneyBalanceSafe(player);

  const form = new ActionFormData()
    .title("§6§lPuesto de Don Cohete")
    .body(
      `§e★ §f¡Bienvenido al Puesto de Pirotecnia Mexicana! §e★\n` +
      `§7Bastones: §c§l${canes} §8| §7Dinero: §e§l$${formatStallCurrency(money)}\n` +
      `§8Elige Bastones o Dinero ($) al confirmar cada compra.`
    )
    .button(
      "§e§l★ Combos de Fiesta (Ahorro 15%)\n§7Exclusivos del Puesto • 4 packs listos",
      "textures/items/fcx_bateria_suprema"
    )
    .button(
      "§c§lArrojadizos y Chispas\n§7Brujitas, Cebollita, Paloma, R-15, Buscapiés...",
      "textures/items/fcx_paloma_r15"
    )
    .button(
      "§e§lDe Mano y Apuntados\n§7Cohete, Bengala, Chiflador, Vela Romana, Mortero",
      "textures/items/fcx_vela_romana"
    )
    .button(
      "§6§lPiso 3D y Torito de Feria\n§7Volcán, Rehilete, Metralleta, Mortero y Torito",
      "textures/items/fcx_torito_feria"
    )
    .button(
      "§d§lBaterías y Castillos (Show Grande)\n§7Baterías 100 a 1,000 tiros y Castillos 3D",
      "textures/items/fcx_castillo_grande"
    )
    .button("§7Cerrar");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx === 0) openStallCombosMenu(player);
    else if (idx === 1) openStallCategoryMenu(player, "throwables");
    else if (idx === 2) openStallCategoryMenu(player, "handheld");
    else if (idx === 3) openStallCategoryMenu(player, "ground");
    else if (idx === 4) openStallCategoryMenu(player, "bigshows");
  });
}

function openStallCombosMenu(player) {
  if (!isValidPlayer(player)) return;
  const canes = getCandyCanes(player);
  const money = getMoneyBalanceSafe(player);

  const form = new ActionFormData()
    .title("§e§l★ Combos de Fiesta (-15%)")
    .body(
      `§7Bastones: §c§l${canes} §8| §7Dinero: §e§l$${formatStallCurrency(money)}\n` +
      `§aExclusivos del Puesto de Don Cohete (requieren 4 espacios libres):`
    );

  for (const combo of STALL_COMBOS) {
    form.button(
      `§e★ ${combo.name}\n§c${combo.bastones} Bastones §8| §e$${formatStallCurrency(combo.money)} §a(-15%)`,
      combo.icon
    );
  }
  form.button("§7← Volver al Puesto");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx >= 0 && idx < STALL_COMBOS.length) {
      openStallComboConfirm(player, STALL_COMBOS[idx]);
    } else {
      openStallMainMenu(player);
    }
  }, () => openStallMainMenu(player));
}

function openStallComboConfirm(player, combo) {
  if (!isValidPlayer(player) || !combo) return;
  const pKey = String(player.id || player.name).toLowerCase();
  const canes = getCandyCanes(player);
  const money = getMoneyBalanceSafe(player);
  const prefIdx = stallCurrencyPref.get(pKey) === "money" ? 1 : 0;

  const payOptions = [
    `Bastones (${combo.bastones} B • Tienes: ${canes})`,
    `Dinero ($${formatStallCurrency(combo.money)} • Tienes: $${formatStallCurrency(money)})`,
  ];

  const form = new ModalFormData()
    .title(`§e★ ${combo.name}`)
    .dropdown(
      `§fIncluye: §7${combo.summary}\n§aAhorro 15% §8(suelto: ${combo.bastonesRegular} B / $${formatStallCurrency(combo.moneyRegular)})\n§7Requiere §e${combo.slotsNeeded} espacios libres§7.\n\n§fMétodo de pago:`,
      payOptions,
      { defaultValueIndex: prefIdx }
    );

  safeOpenForm(form, player, (res) => {
    const modeIdx = Number(res.formValues?.[0] || 0);
    const currencyMode = modeIdx === 1 ? "money" : "bastones";
    const ok = executeStallPurchase(
      player,
      combo.name,
      combo.bastones,
      combo.money,
      currencyMode,
      combo.items,
      combo.slotsNeeded
    );
    if (ok) {
      system.runTimeout(() => openStallCombosMenu(player), 4);
    } else {
      system.runTimeout(() => openStallCombosMenu(player), 4);
    }
  }, () => openStallCombosMenu(player));
}

function openStallCategoryMenu(player, catKey) {
  if (!isValidPlayer(player)) return;
  const cat = STALL_CATALOG[catKey];
  if (!cat) {
    openStallMainMenu(player);
    return;
  }
  const canes = getCandyCanes(player);
  const money = getMoneyBalanceSafe(player);

  const form = new ActionFormData()
    .title(cat.title)
    .body(
      `§7Bastones: §c§l${canes} §8| §7Dinero: §e§l$${formatStallCurrency(money)}\n` +
      `${cat.subtitle}`
    );

  for (const item of cat.items) {
    form.button(
      `§f${item.name}\n§c${item.bastones} B §8| §e$${formatStallCurrency(item.money)} §8• ${item.desc}`,
      item.icon
    );
  }
  form.button("§7← Volver al Puesto");

  safeOpenForm(form, player, (res) => {
    const idx = res.selection;
    if (idx >= 0 && idx < cat.items.length) {
      openStallItemBuyModal(player, catKey, cat.items[idx]);
    } else {
      openStallMainMenu(player);
    }
  }, () => openStallMainMenu(player));
}

function openStallItemBuyModal(player, catKey, item) {
  if (!isValidPlayer(player) || !item) return;
  const pKey = String(player.id || player.name).toLowerCase();
  const canes = getCandyCanes(player);
  const money = getMoneyBalanceSafe(player);
  const prefIdx = stallCurrencyPref.get(pKey) === "money" ? 1 : 0;

  const qtyChoices = [1];
  for (const q of [2, 4, 8, 16]) {
    if (q <= item.maxStack) qtyChoices.push(q);
  }
  const qtyLabels = qtyChoices.map(
    (q) => `x${q}  (${q * item.bastones} Bastones  /  $${formatStallCurrency(q * item.money)})`
  );
  const payOptions = [
    `Bastones (Tienes: ${canes})`,
    `Dinero $ (Tienes: $${formatStallCurrency(money)})`,
  ];

  const form = new ModalFormData()
    .title(`§6${item.name}`)
    .dropdown(
      `§7${item.desc}\n§7Precio unitario: §c${item.bastones} Bastones §8| §e$${formatStallCurrency(item.money)}\n\n§fCantidad:`,
      qtyLabels,
      { defaultValueIndex: 0 }
    )
    .dropdown("§fMétodo de pago:", payOptions, { defaultValueIndex: prefIdx });

  safeOpenForm(form, player, (res) => {
    const qIdx = Math.max(0, Math.min(qtyChoices.length - 1, Number(res.formValues?.[0] || 0)));
    const qty = qtyChoices[qIdx];
    const modeIdx = Number(res.formValues?.[1] || 0);
    const currencyMode = modeIdx === 1 ? "money" : "bastones";
    const slotsNeeded = Math.max(1, Math.ceil(qty / Math.max(1, item.maxStack)));

    executeStallPurchase(
      player,
      `${qty}x ${item.name}`,
      qty * item.bastones,
      qty * item.money,
      currencyMode,
      [{ id: item.id, amount: qty }],
      slotsNeeded
    );
    system.runTimeout(() => openStallCategoryMenu(player, catKey), 4);
  }, () => openStallCategoryMenu(player, catKey));
}

function openFireworksStallCatalog(player, stallEntity) {
  if (!isValidPlayer(player)) return;
  const pKey = String(player.id || player.name).toLowerCase();
  const nowTick = system.currentTick;
  const lastTick = stallInteractDebounceTicks.get(pKey);
  if (lastTick !== undefined) {
    const delta = nowTick - lastTick;
    if (delta >= 0 && delta < STALL_INTERACT_DEBOUNCE_TICKS) return;
  }
  stallInteractDebounceTicks.set(pKey, nowTick);
  if (stallInteractDebounceTicks.size > 200) {
    for (const [k, t] of stallInteractDebounceTicks.entries()) {
      if (nowTick - t >= 100 || nowTick < t) stallInteractDebounceTicks.delete(k);
    }
  }

  playSoundSafe(player, "note.bell", { volume: 0.72, pitch: 1.12 });

  const now = Date.now();
  const lastGreet = stallGreetCooldowns.get(pKey) || 0;
  if (now - lastGreet >= STALL_GREET_COOLDOWN_MS) {
    stallGreetCooldowns.set(pKey, now);
    const msg = STALL_GREETINGS[stallGreetIndex % STALL_GREETINGS.length];
    stallGreetIndex++;
    try {
      player.onScreenDisplay.setActionBar(msg);
    } catch (e) {}
  }

  // Saludo animado de Don Cohete + 4 chispas doradas sobre el mostrador
  if (stallEntity && Boolean(stallEntity.isValid)) {
    try {
      stallEntity.triggerEvent("fcx:start_greet");
      const entId = stallEntity.id;
      system.runTimeout(() => {
        try {
          const ent = world.getEntity(entId);
          if (ent && Boolean(ent.isValid)) ent.triggerEvent("fcx:stop_greet");
        } catch (e) {}
      }, 34);
    } catch (e) {}

    try {
      const loc = stallEntity.location;
      const dim = stallEntity.dimension;
      for (let i = 0; i < 4; i++) {
        const ox = (Math.random() - 0.5) * 1.4;
        const oz = (Math.random() - 0.5) * 0.9;
        spawnColoredParticle(
          dim,
          "fcx:fw_point_star",
          { x: loc.x + ox, y: loc.y + 1.45 + Math.random() * 0.35, z: loc.z + oz },
          [1.0, 0.85, 0.30],
          { vx: 0, vy: 0.35, vz: 0 }
        );
      }
    } catch (e) {}
  }

  openStallMainMenu(player);
}

// --- Persistencia SQLite del bloque de luz invisible reversible ---

function getStallLightsMap() {
  const raw = globalThis.__sqlite_get_prop_v2__(ADDON_ID, "world", STALL_LIGHTS_KEY);
  const parsed = globalThis.__sqlite_read_json_v3__(raw, {});
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
}

function saveStallLightsMap(map) {
  try {
    globalThis.__sqlite_set_prop_v2__(ADDON_ID, "world", STALL_LIGHTS_KEY, JSON.stringify(map || {}));
  } catch (e) {}
}

function snapCardinalYaw(rawYaw) {
  let y = Number(rawYaw) || 0;
  y = ((y % 360) + 540) % 360 - 180; // [-180, 180)
  const cardinals = [-90, 0, 90, 180];
  let best = 0;
  let bestDiff = 999;
  for (const c of cardinals) {
    let diff = Math.abs(y - c);
    if (diff > 180) diff = 360 - diff;
    if (diff < bestDiff) {
      bestDiff = diff;
      best = c;
    }
  }
  return best;
}

function findNearestStall(player, maxDistance = 8) {
  try {
    const stalls = player.dimension.getEntities({
      type: ENTITY_PIROTECNIA_STALL,
      location: player.location,
      maxDistance,
    });
    if (!stalls || stalls.length === 0) return null;
    const pLoc = player.location;
    let best = null;
    let bestDistSq = Infinity;
    for (const st of stalls) {
      if (!st || !Boolean(st.isValid)) continue;
      const dx = st.location.x - pLoc.x;
      const dy = st.location.y - pLoc.y;
      const dz = st.location.z - pLoc.z;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = st;
      }
    }
    return best;
  } catch (e) {
    return null;
  }
}

function placeStallAtAdmin(admin) {
  if (!isChristmasAdmin(admin)) return;
  try {
    const dim = admin.dimension;
    const pLoc = admin.location;
    const view = admin.getViewDirection();
    const hLen = Math.max(0.001, Math.hypot(view.x, view.z));
    const targetX = Math.floor(pLoc.x + (view.x / hLen) * 2.5) + 0.5;
    const targetY = Math.floor(pLoc.y);
    const targetZ = Math.floor(pLoc.z + (view.z / hLen) * 2.5) + 0.5;

    const pRot = admin.getRotation();
    const snappedYaw = snapCardinalYaw((pRot?.y || 0) + 180);

    const stall = dim.spawnEntity(ENTITY_PIROTECNIA_STALL, { x: targetX, y: targetY, z: targetZ });
    if (!stall || !Boolean(stall.isValid)) {
      admin.sendMessage(`${PREFIX} §cNo se pudo colocar el Puesto de Pirotecnia.`);
      return;
    }

    try { stall.setRotation({ x: 0, y: snappedYaw }); } catch (e) {}
    try { stall.nameTag = "§6§lPuesto de Don Cohete §e[Pirotecnia]"; } catch (e) {}

    // Colocar luz cálida invisible (light_block_12) ~2 bloques arriba del mostrador SOLO si es aire
    const lightX = Math.floor(targetX);
    const lightY = targetY + 2;
    const lightZ = Math.floor(targetZ);
    let lightPlaced = false;
    try {
      const blk = dim.getBlock({ x: lightX, y: lightY, z: lightZ });
      if (blk && blk.typeId === "minecraft:air") {
        blk.setType("minecraft:light_block_12");
        lightPlaced = true;
      }
    } catch (e) {}

    if (lightPlaced) {
      const map = getStallLightsMap();
      map[String(stall.id)] = {
        dimId: dim.id,
        x: targetX,
        y: targetY,
        z: targetZ,
        lightX,
        lightY,
        lightZ,
      };
      saveStallLightsMap(map);
    }

    playSoundAtLocation(dim, "note.bell", { x: targetX, y: targetY + 1.5, z: targetZ }, { volume: 0.9, pitch: 1.15, maxDistance: 18 });
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8;
      spawnColoredParticle(
        dim,
        "fcx:fw_point_star",
        { x: targetX + Math.cos(ang) * 1.1, y: targetY + 2.0, z: targetZ + Math.sin(ang) * 1.1 },
        i % 2 === 0 ? [1.0, 0.84, 0.28] : [0.95, 0.24, 0.26],
        { vx: Math.cos(ang) * 0.4, vy: 0.4, vz: Math.sin(ang) * 0.4 }
      );
    }
    admin.sendMessage(
      `${PREFIX} §aPuesto de Pirotecnia colocado en §e${Math.floor(targetX)}, ${targetY}, ${Math.floor(targetZ)} §7(eje ${snappedYaw}°${lightPlaced ? ", luz cálida ON" : ""}).`
    );
  } catch (e) {
    admin.sendMessage(`${PREFIX} §cError colocando Puesto de Pirotecnia: ${e}`);
  }
}

function rotateNearestStall(admin) {
  if (!isChristmasAdmin(admin)) return;
  const stall = findNearestStall(admin, 8);
  if (!stall) {
    admin.sendMessage(`${PREFIX} §cNo hay ningún Puesto de Pirotecnia en un radio de 8 bloques.`);
    return;
  }
  try {
    const curYaw = snapCardinalYaw(stall.getRotation()?.y || 0);
    const nextYaw = snapCardinalYaw(curYaw + 90);
    stall.setRotation({ x: 0, y: nextYaw });
    playSoundSafe(admin, "random.click", { volume: 0.8, pitch: 1.25 });
    admin.sendMessage(`${PREFIX} §aPuesto girado +90° §7(nueva orientación: §e${nextYaw}°§7).`);
  } catch (e) {
    admin.sendMessage(`${PREFIX} §cNo se pudo girar el Puesto: ${e}`);
  }
}

function removeNearestStall(admin) {
  if (!isChristmasAdmin(admin)) return;
  const stall = findNearestStall(admin, 8);
  if (!stall) {
    admin.sendMessage(`${PREFIX} §cNo hay ningún Puesto de Pirotecnia en un radio de 8 bloques.`);
    return;
  }
  try {
    const dim = stall.dimension;
    const loc = stall.location;
    const entId = String(stall.id);
    const map = getStallLightsMap();
    let recKey = map[entId] ? entId : null;
    if (!recKey) {
      for (const [k, rec] of Object.entries(map)) {
        if (rec && rec.dimId === dim.id) {
          const dist = Math.hypot((rec.x || 0) - loc.x, (rec.y || 0) - loc.y, (rec.z || 0) - loc.z);
          if (dist <= 1.8) {
            recKey = k;
            break;
          }
        }
      }
    }

    let lightRemoved = false;
    const tryClearLight = (lx, ly, lz) => {
      try {
        const blk = dim.getBlock({ x: lx, y: ly, z: lz });
        if (blk && (blk.typeId === "minecraft:light_block_12" || blk.typeId === "minecraft:light_block")) {
          blk.setType("minecraft:air");
          return true;
        }
      } catch (e) {}
      return false;
    };

    if (recKey && map[recKey]) {
      const rec = map[recKey];
      lightRemoved = tryClearLight(rec.lightX, rec.lightY, rec.lightZ);
      delete map[recKey];
      saveStallLightsMap(map);
    } else {
      // Respaldo seguro por si el puesto existía antes del sync de SQLite
      lightRemoved = tryClearLight(Math.floor(loc.x), Math.floor(loc.y) + 2, Math.floor(loc.z));
    }

    stall.remove();
    playSoundSafe(admin, "random.pop", { volume: 0.85, pitch: 0.95 });
    admin.sendMessage(
      `${PREFIX} §aPuesto de Pirotecnia retirado limpiamente${lightRemoved ? " §7(bloque de luz restaurado a aire)" : ""}.`
    );
  } catch (e) {
    admin.sendMessage(`${PREFIX} §cError retirando Puesto de Pirotecnia: ${e}`);
  }
}

function openAdminStallMenu(admin) {
  if (!isChristmasAdmin(admin)) return;
  const near = findNearestStall(admin, 8);
  const nearStatus = near
    ? `§aPuesto detectado a §e${Math.hypot(near.location.x - admin.location.x, near.location.z - admin.location.z).toFixed(1)}b`
    : "§7Sin Puesto en radio 8b";

  const form = new ActionFormData()
    .title("§6§lPuesto de Pirotecnia (Spawn)")
    .body(
      `§7Control limpio y 100% reversible para el Spawn.\n` +
      `§7Estado cercano: ${nearStatus}`
    )
    .button("§a§lColocar Puesto de Pirotecnia aquí\n§7A 2.5b frente a ti, alineado a eje cardinal + luz")
    .button("§eGirar Puesto cercano 90°\n§7Rota el puesto más cercano (radio 8b)")
    .button("§cRetirar Puesto cercano\n§7Elimina la entidad y restaura su bloque de luz")
    .button("§7← Volver al Panel Admin");

  safeOpenForm(form, admin, (res) => {
    const idx = res.selection;
    if (idx === 0) {
      placeStallAtAdmin(admin);
      system.runTimeout(() => openAdminStallMenu(admin), 4);
    } else if (idx === 1) {
      rotateNearestStall(admin);
      system.runTimeout(() => openAdminStallMenu(admin), 4);
    } else if (idx === 2) {
      removeNearestStall(admin);
      system.runTimeout(() => openAdminStallMenu(admin), 4);
    } else {
      openChristmasAdminMenu(admin);
    }
  }, () => openChristmasAdminMenu(admin));
}

// Ambiente nocturno ligero y TPS-safe cada 110 ticks (~5.5s): 2 chispas doradas cerca de las linternas
system.runInterval(() => {
  try {
    const players = world.getAllPlayers();
    if (players.length === 0) return;
    const owPlayers = [];
    for (const p of players) {
      if (isValidPlayer(p) && p.dimension?.id === "minecraft:overworld") {
        owPlayers.push(p);
      }
    }
    if (owPlayers.length === 0) return;

    const overworld = world.getDimension("minecraft:overworld");
    const stalls = overworld.getEntities({ type: ENTITY_PIROTECNIA_STALL });
    if (!stalls || stalls.length === 0) return;

    for (const stall of stalls) {
      if (!stall || !Boolean(stall.isValid)) continue;
      const loc = stall.location;
      let someoneNear = false;
      for (const p of owPlayers) {
        const dx = p.location.x - loc.x;
        const dy = p.location.y - loc.y;
        const dz = p.location.z - loc.z;
        if (dx * dx + dy * dy + dz * dz <= STALL_AMBIENT_RADIUS_SQ) {
          someoneNear = true;
          break;
        }
      }
      if (!someoneNear) continue;

      const yawRad = ((stall.getRotation()?.y || 0) * Math.PI) / 180;
      // En Bedrock: frente = (-sin(yaw), cos(yaw)), derecha = (cos(yaw), sin(yaw))
      const fx = -Math.sin(yawRad) * 0.72;
      const fz = Math.cos(yawRad) * 0.72;
      const rx = Math.cos(yawRad) * 1.05;
      const rz = Math.sin(yawRad) * 1.05;

      spawnColoredParticle(
        overworld,
        "fcx:fw_point_star",
        { x: loc.x + fx + rx, y: loc.y + 1.88, z: loc.z + fz + rz },
        [1.0, 0.82, 0.34],
        { vx: 0, vy: 0.22, vz: 0 }
      );
      spawnColoredParticle(
        overworld,
        "fcx:fw_point_star",
        { x: loc.x + fx - rx, y: loc.y + 1.88, z: loc.z + fz - rz },
        [1.0, 0.78, 0.28],
        { vx: 0, vy: 0.22, vz: 0 }
      );
    }
  } catch (e) {}
}, STALL_AMBIENT_INTERVAL_TICKS);

world.afterEvents.worldLoad.subscribe(() => {
  try {
    getCandyCanesObjective();
    console.warn("[FCX Navidad] christmas_event_addon listo (v1.10.0 - Fase 9C).");
  } catch (e) {
    console.warn(`[FCX Navidad] Error en worldLoad: ${e}`);
  }
});
