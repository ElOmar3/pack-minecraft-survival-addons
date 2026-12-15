import { ErrorReporter } from "./ErrorReporter.js";
import { CommandPermissionLevel, CustomCommandStatus, world, system } from "@minecraft/server";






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
globalThis.__sqlite_local_addons_v3__.add("lag_cleaner_addon");
globalThis.__sqlite_sync_complete_v2__.delete("lag_cleaner_addon");
globalThis.__sqlite_request_sync_v3__("lag_cleaner_addon", 0);
system.runTimeout(() => {
  // Si BDS descartó los stdin emitidos durante el arranque inicial, se re-solicita en vivo en tick 20.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("lag_cleaner_addon");
    if (state && !state.complete && !state.degraded && (!state.lastPacketAt || (Date.now() - state.lastPacketAt) >= 1500)) {
      globalThis.__sqlite_request_sync_v3__("lag_cleaner_addon", 1);
    }
  } catch (e) {}
}, 20);
system.runTimeout(() => {
  // Los relays V2 no entregaban una confirmación ordenada durante /reload.
  // Se solicita una sola reconciliación; con el relay V3 no hay segunda carga.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("lag_cleaner_addon");
    if (!state || (!state.complete && Number(state.protocol || 0) < 3)) globalThis.__sqlite_request_sync_v3__("lag_cleaner_addon", 2);
  } catch (e) {}
}, 120);
system.runTimeout(() => {
  // Sin demonio (mundo importado sin bridge) se opera en modo degradado tras ~10s: RAM es la fuente de verdad,
  // pero marcando escrituras unhydrated=true para que el demonio nunca permita vaciar la BD si llega tarde.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("lag_cleaner_addon");
    if (state && !state.complete) {
      state.degraded = true;
      globalThis.__sqlite_sync_complete_v2__.set("lag_cleaner_addon", Date.now());
      globalThis.__sqlite_flush_pending_v3__("lag_cleaner_addon", true);
    }
  } catch (e) {}
}, 200);
system.runTimeout(() => {
  // Reconciliación tardía por si BDS demoró >10s en habilitar el transporte de comandos.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("lag_cleaner_addon");
    if (state && !state.complete && !state.lastPacketAt) {
      try { console.warn("[SQLITE_REQUEST_SYNC] " + JSON.stringify({ addon: "lag_cleaner_addon", protocol: 3, attempt: 3 })); } catch (e) {}
    }
  } catch (e) {}
}, 400);
// === FIN PERSISTENCIA SQLITE PUENTE V3 ===
console.warn("Lag Cleaner Addon iniciado.");
const COMMAND_NAMESPACE = "s";
const CHRISTMAS_EVENT_ENABLED = true;
const ADMIN_PERMISSION =
  CommandPermissionLevel.GameDirectors ??
  CommandPermissionLevel.Admin ??
  CommandPermissionLevel.Host ??
  CommandPermissionLevel.Owner ??
  CommandPermissionLevel.Any;

function commandOk(message) {
  return { status: CustomCommandStatus.Success, message };
}

function commandError(message) {
  return { status: CustomCommandStatus.Failure, message };
}

const CLEAN_INTERVAL_SECS = 20 * 60; // 20 minutos
const INITIAL_CLEAN_DELAY_SECS = CLEAN_INTERVAL_SECS + (7 * 60); // Desfase inicial de 7 minutos
const ENTITY_LIMIT_INTERVAL_SECS = 60;
const ENTITY_CELL_SIZE = 32;
const MAX_HOSTILE_MOBS_PER_CELL = 40;
const MAX_GROUND_ITEMS_PER_CELL = 100;
const DEATH_LOOT_PROTECTION_SECS = 10 * 60; // coincide con la vida útil de las tumbas de home_spawn
const DEATH_LOOT_RADIUS = 8;
const MAX_TRACKED_DEATHS = 256;

// Ítems que nunca se purgan del suelo: materiales y equipo de alto valor.
const VALUABLE_ITEM_IDS = new Set([
  "minecraft:diamond", "minecraft:netherite_ingot", "minecraft:netherite_scrap", "minecraft:ancient_debris",
  "minecraft:elytra", "minecraft:totem_of_undying", "minecraft:nether_star", "minecraft:beacon",
  "minecraft:enchanted_golden_apple", "minecraft:dragon_egg", "minecraft:trident", "minecraft:mace",
  "minecraft:heavy_core", "minecraft:enchanted_book",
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
  "fcx:mochila_cuero", "fcx:mochila_hierro", "fcx:mochila_diamante",
  "fcx:mochila_netherita", "fcx:silbato_mascotas",
  "fcx:tienda_jugador", "fcx:obelisco_waystone",
  "fcx:mesa_arcana", "fcx:pergamino_arcano", "fcx:esencia_arcana",
  "fcx:estacion_cocina", "fcx:elixir_demoledor", "fcx:banquete_real",
  ...(CHRISTMAS_EVENT_ENABLED ? [
    "fcx:santa_hat", "fcx:christmas_gift_item", "fcx:candy_cane", "fcx:christmas_cookie",
    "fcx:christmas_tree", "fcx:christmas_lights", "fcx:christmas_wreath", "fcx:christmas_stocking", "fcx:gift_decor_block",
    "fcx:cebollita", "fcx:luz_bengala", "fcx:coheton_mexicano", "fcx:christmas_firework",
    "fcx:castillo_pirotecnico", "fcx:castillo_mediano", "fcx:castillo_grande",
    "fcx:pinata_estrella", "fcx:nutcracker_decor", "fcx:snowman_decor", "fcx:candy_cane_lamp", "fcx:candle_centerpiece",
    "fcx:ponche_navideno", "fcx:chocolate_caliente", "fcx:bunuelo", "fcx:tamal_navideno", "fcx:pavo_horneado", "fcx:rosca_reyes",
    "fcx:christmas_fireplace", "fcx:christmas_sleigh", "fcx:santa_mailbox", "fcx:posada_table", "fcx:snow_globe", "fcx:star_of_bethlehem",
    "fcx:christmas_bell", "fcx:frost_snowball", "fcx:confetti_cannon", "fcx:snow_wand", "fcx:christmas_music_box",
    "fcx:bateria_chica", "fcx:bateria_mediana", "fcx:bateria_grande", "fcx:bateria_suprema", "fcx:bateria_imperial_1000",
    "fcx:brujita", "fcx:huevo_codorniz", "fcx:bomba_humo", "fcx:buscapies", "fcx:paloma_r15",
    "fcx:abejita", "fcx:flash_strobe", "fcx:vela_romana", "fcx:chiflador", "fcx:mortero_mano",
    "fcx:volcan_dorado", "fcx:rehilete", "fcx:metralleta", "fcx:tubo_mortero", "fcx:torito_feria"
  ] : [])
]);

const HOSTILE_MOBS = new Set([
  "minecraft:blaze", "minecraft:bogged", "minecraft:breeze", "minecraft:cave_spider",
  "minecraft:creaking", "minecraft:creeper", "minecraft:drowned", "minecraft:elder_guardian", "minecraft:endermite",
  "minecraft:enderman", "minecraft:evoker", "minecraft:ghast", "minecraft:guardian",
  "minecraft:hoglin", "minecraft:husk", "minecraft:magma_cube", "minecraft:phantom",
  "minecraft:piglin", "minecraft:piglin_brute", "minecraft:pillager", "minecraft:ravager",
  "minecraft:shulker", "minecraft:silverfish", "minecraft:skeleton", "minecraft:slime",
  "minecraft:spider", "minecraft:stray", "minecraft:vex", "minecraft:vindicator",
  "minecraft:warden", "minecraft:witch", "minecraft:wither_skeleton", "minecraft:zoglin",
  "minecraft:zombie", "minecraft:zombie_villager"
]);
const PASSIVE_MOBS = new Set([
  "minecraft:allay", "minecraft:armadillo", "minecraft:axolotl", "minecraft:bee",
  "minecraft:camel", "minecraft:cat", "minecraft:chicken", "minecraft:cow",
  "minecraft:donkey", "minecraft:fox", "minecraft:frog", "minecraft:goat",
  "minecraft:horse", "minecraft:llama", "minecraft:mooshroom", "minecraft:mule",
  "minecraft:ocelot", "minecraft:panda", "minecraft:parrot", "minecraft:pig",
  "minecraft:polar_bear", "minecraft:rabbit", "minecraft:sheep", "minecraft:sniffer",
  "minecraft:snow_golem", "minecraft:turtle", "minecraft:wolf"
]);

function isShulkerBoxItemEntity(entity) {
  try {
    const itemComp = entity?.getComponent?.("minecraft:item") || entity?.getComponent?.("item");
    const typeId = String(itemComp?.itemStack?.typeId || "").toLowerCase();
    return typeId === "minecraft:shulker_box" || /^minecraft:[a-z_]+_shulker_box$/.test(typeId);
  } catch (error) {
    ErrorReporter.report(error, { addonId: "lag_cleaner_addon", moduleId: "main.js", operation: "inspectGroundItem", category: "runtime" });
    return false;
  }
}

function isProtectedEntity(entity) {
  try {
    if (entity?.typeId === "fcx:pyro_combat_prop" || entity?.typeId === "fcx:survival_prop") return true;
    if (CHRISTMAS_EVENT_ENABLED && (entity?.typeId === "fcx:santa_npc" || entity?.typeId === "fcx:pirotecnia_stall" || entity?.typeId === "fcx:christmas_gift" || entity?.typeId === "fcx:frost_golem_boss" || entity?.typeId === "fcx:krampus_boss" || entity?.typeId === "fcx:snow_colossus_boss" || entity?.typeId === "fcx:firework_prop" || entity?.typeId === "fcx:firework_cake" || entity?.typeId === "fcx:firework_feria_prop" || entity?.typeId === "fcx:pinata_estrella")) return true;
    if (String(entity?.nameTag || "").trim()) return true;
    const tameable = entity?.getComponent?.("minecraft:tameable");
    if (tameable?.isTamed === true) return true;
    const leashable = entity?.getComponent?.("minecraft:leashable");
    if (leashable?.isLeashed === true) return true;
    return false;
  } catch (error) {
    ErrorReporter.report(error, { addonId: "lag_cleaner_addon", moduleId: "main.js", operation: "inspectProtectedEntity", category: "runtime" });
    return true;
  }
}

function entityLimitCategory(entity) {
  const typeId = String(entity?.typeId || "");
  if (typeId === "minecraft:xp_orb") return "xp";
  if (typeId === "minecraft:item") return isShulkerBoxItemEntity(entity) ? "protected" : "item";
  if (isProtectedEntity(entity) || typeId === "minecraft:villager" || typeId === "minecraft:wandering_trader") return "protected";
  if (HOSTILE_MOBS.has(typeId)) return "hostile";
  if (PASSIVE_MOBS.has(typeId)) return "passive";
  return "protected";
}

function entityCellKey(entity) {
  const location = entity?.location;
  if (!location) return "";
  return `${Math.floor(location.x / ENTITY_CELL_SIZE)}:${Math.floor(location.z / ENTITY_CELL_SIZE)}`;
}

function limitFarmEntities() {
  const dimensions = ["minecraft:overworld", "minecraft:nether", "minecraft:the_end"];
  // El ganado pacífico y los orbes de XP de jugadores nunca se eliminan: solo hostiles e ítems excedentes.
  const limits = { hostile: MAX_HOSTILE_MOBS_PER_CELL, item: MAX_GROUND_ITEMS_PER_CELL };
  const counts = new Map();
  const removed = { hostile: 0, item: 0 };
  for (const dimId of dimensions) {
    try {
      const entities = world.getDimension(dimId).getEntities({
        excludeTypes: ["minecraft:player", "minecraft:xp_orb", "minecraft:villager", "minecraft:wandering_trader"]
      });
      for (const entity of entities) {
        const category = entityLimitCategory(entity);
        if (!(category in limits)) continue;
        const cell = entityCellKey(entity);
        if (!cell) continue;
        const key = `${dimId}:${category}:${cell}`;
        const count = (counts.get(key) || 0) + 1;
        counts.set(key, count);
        if (count <= limits[category]) continue;
        if (category === "item" && (isValuableGroundItem(entity) || isRecentDeathLoot(entity))) continue;
        try {
          entity.remove();
          removed[category]++;
        } catch (error) {
          ErrorReporter.report(error, { addonId: "lag_cleaner_addon", moduleId: "main.js", operation: "removeExcessEntity", category: "runtime" });
        }
      }
    } catch (error) {
      ErrorReporter.report(error, { addonId: "lag_cleaner_addon", moduleId: "main.js", operation: "scanEntityLimits", category: "runtime" });
    }
  }
  const total = Object.values(removed).reduce((sum, value) => sum + value, 0);
  if (total) console.warn(`[Lag Cleaner] Límite de granjas: ${total} eliminadas (hostiles=${removed.hostile}, items=${removed.item}).`);
  return removed;
}

function isValuableGroundItem(entity) {
  try {
    const itemComp = entity?.getComponent?.("minecraft:item") || entity?.getComponent?.("item");
    const stack = itemComp?.itemStack;
    if (!stack) return true; // sin stack inspeccionable se protege por defecto
    const typeId = String(stack.typeId || "");
    if (VALUABLE_ITEM_IDS.has(typeId)) return true;
    if (typeId.startsWith("minecraft:diamond_") || typeId.startsWith("minecraft:netherite_")) return true;
    if (stack.nameTag) return true; // ítems renombrados por jugadores
    const enchantable = stack.getComponent?.("minecraft:enchantable");
    if (enchantable) {
      const enchantments = enchantable.getEnchantments?.();
      // Ante duda (API inesperada) se protege: nunca purgar equipo encantado por error.
      if (!Array.isArray(enchantments) || enchantments.length > 0) return true;
    }
    return false;
  } catch (error) {
    ErrorReporter.report(error, { addonId: "lag_cleaner_addon", moduleId: "main.js", operation: "inspectValuableItem", category: "runtime" });
    return true;
  }
}

// Loot de muerte reciente: al morir un jugador se protege el suelo alrededor del punto de muerte.
const recentPlayerDeaths = [];
try {
  world.afterEvents.entityDie.subscribe((event) => {
    try {
      const entity = event?.deadEntity;
      if (!entity || entity.typeId !== "minecraft:player") return;
      const location = entity.location;
      recentPlayerDeaths.push({
        x: location.x, y: location.y, z: location.z,
        dimId: entity.dimension.id,
        expiresAt: Date.now() + DEATH_LOOT_PROTECTION_SECS * 1000
      });
      if (recentPlayerDeaths.length > MAX_TRACKED_DEATHS) recentPlayerDeaths.splice(0, recentPlayerDeaths.length - MAX_TRACKED_DEATHS);
    } catch (e) {}
  });
} catch (e) {}

function isRecentDeathLoot(entity) {
  try {
    const location = entity?.location;
    if (!location || recentPlayerDeaths.length === 0) return false;
    const dimId = entity.dimension.id;
    const now = Date.now();
    const radiusSq = DEATH_LOOT_RADIUS * DEATH_LOOT_RADIUS;
    for (const death of recentPlayerDeaths) {
      if (death.expiresAt <= now || death.dimId !== dimId) continue;
      const dx = location.x - death.x;
      const dy = location.y - death.y;
      const dz = location.z - death.z;
      if (dx * dx + dy * dy + dz * dz <= radiusSq) return true;
    }
    return false;
  } catch (e) {
    return false;
  }
}

// Función de Limpieza de items en el suelo
function cleanGroundItems() {
  const dimensions = ["minecraft:overworld", "minecraft:nether", "minecraft:the_end"];
  let totalRemoved = 0;
  const now = Date.now();
  for (let i = recentPlayerDeaths.length - 1; i >= 0; i--) {
    if (recentPlayerDeaths[i].expiresAt <= now) recentPlayerDeaths.splice(i, 1);
  }

  for (const dimId of dimensions) {
    try {
      const dim = world.getDimension(dimId);
      // OBTENEMOS EXCLUSIVAMENTE entidades tipo minecraft:item (items tirados)
      const items = dim.getEntities({ type: "minecraft:item" });
      
      for (const item of items) {
        if (!item?.isValid) continue;
        // Las shulkers pueden contener inventario: nunca se eliminan al caer al suelo.
        if (isShulkerBoxItemEntity(item)) continue;
        if (isValuableGroundItem(item)) continue;
        if (isRecentDeathLoot(item)) continue;
        try {
          item.remove();
          totalRemoved++;
        } catch (err) {
          ErrorReporter.report(err, { addonId: "lag_cleaner_addon", moduleId: "main.js", operation: "removeGroundItem", category: "runtime" });
        }
      }
    } catch (error) { ErrorReporter.report(error, { addonId: "lag_cleaner_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });
      console.warn(`Error limpiando la dimensión ${dimId}: ${error}`);
    }
  }
  return totalRemoved;
}

function registerCustomCommands() {
  const startupSignal = system?.beforeEvents?.startup;
  if (!startupSignal || typeof startupSignal.subscribe !== "function") return;
  startupSignal.subscribe((event) => {
    const registry = event?.customCommandRegistry;
    const register = typeof registry?.registerCommand === "function"
      ? registry.registerCommand.bind(registry)
      : typeof registry?.register === "function"
        ? registry.register.bind(registry)
        : undefined;
    if (!register) return;

    try {
      register({ name: `${COMMAND_NAMESPACE}:limpiar`, description: "Fuerza limpieza de items", permissionLevel: ADMIN_PERMISSION }, (origin) => {
        const sender = origin?.sourceEntity;
        if (!sender) return commandError("Solo para jugadores.");
        system.run(() => {
          const isOp = (typeof sender.isOp === "function" ? sender.isOp() : sender.isOp === true) || sender.hasTag("op") || sender.hasTag("admin");
          if (!isOp) return sender.sendMessage("§b§l[§3Limpieza§b§l]§r §cSolo los operadores pueden usar este comando.");
          const cleared = cleanGroundItems();
          world.sendMessage(`§b§l[§3Limpieza§b§l]§r §7Limpieza forzada. Se eliminaron §e${cleared} §7objetos del suelo.`);
        });
        return commandOk("Procesando limpieza.");
      });
    } catch (e) { ErrorReporter.report(e, { addonId: "lag_cleaner_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });
      console.warn("[Lag Cleaner Addon] Error registrando custom commands: " + e);
    }
  });
}

registerCustomCommands();

function scheduleCleanup(delaySeconds) {
  if (delaySeconds > 60) {
    system.runTimeout(() => {
      world.sendMessage("§b§l[§3Limpieza§b§l]§r §7Limpieza de suelo en §e60 segundos§7.");
    }, (delaySeconds - 60) * 20);
  }

  if (delaySeconds > 10) {
    system.runTimeout(() => {
      world.sendMessage("§b§l[§3Limpieza§b§l]§r §7Limpieza de suelo en §c10 segundos§7.");
    }, (delaySeconds - 10) * 20);
  }

  const cleanDelayTicks = Math.max(20, Math.floor(delaySeconds * 20));
  system.runTimeout(() => {
    const cleared = cleanGroundItems();
    world.sendMessage(`§b§l[§3Limpieza§b§l]§r §7Limpieza completada. Se eliminaron §e${cleared} §7objetos del suelo.`);
    scheduleCleanup(CLEAN_INTERVAL_SECS);
  }, cleanDelayTicks);
}

scheduleCleanup(INITIAL_CLEAN_DELAY_SECS);
system.runInterval(limitFarmEntities, ENTITY_LIMIT_INTERVAL_SECS * 20);

// Manejador alternativo por /scriptevent
try {
  if (system && system.afterEvents && system.afterEvents.scriptEventReceive && typeof system.afterEvents.scriptEventReceive.subscribe === "function") {
    system.afterEvents.scriptEventReceive.subscribe((event) => {
      if (event.id !== "cmd") return;
      const message = String(event.message || "").trim().toLowerCase();
      if (message === "limpiar") {
        const sender = event.sourceEntity;
        if (!sender || sender.typeId !== "minecraft:player") return;
        
        system.run(async () => {
          const isOp = (typeof sender.isOp === "function" ? sender.isOp() : sender.isOp === true) || sender.hasTag("op") || sender.hasTag("admin");
          
          if (!isOp) {
            sender.sendMessage("§b§l[§3Limpieza§b§l]§r §cSolo los operadores pueden usar este comando.");
            return;
          }
          
          const cleared = cleanGroundItems();
          world.sendMessage(`§b§l[§3Limpieza§b§l]§r §7Limpieza forzada. Se eliminaron §e${cleared} §7objetos del suelo.`);
        });
      }
    });
  }
} catch (e) { ErrorReporter.report(e, { addonId: "lag_cleaner_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });
  console.warn("[Lag Cleaner Addon] ScriptEvent listener error: " + e);
}
