import { ErrorReporter } from "./ErrorReporter.js";
import {
  CommandPermissionLevel,
  CustomCommandParamType,
  CustomCommandStatus,
  world,
  system,
} from "@minecraft/server";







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
globalThis.__sqlite_local_addons_v3__.add("newbie_addon");
globalThis.__sqlite_sync_complete_v2__.delete("newbie_addon");
globalThis.__sqlite_request_sync_v3__("newbie_addon", 0);
system.runTimeout(() => {
  // Si BDS descartó los stdin emitidos durante el arranque inicial, se re-solicita en vivo en tick 20.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("newbie_addon");
    if (state && !state.complete && !state.degraded && (!state.lastPacketAt || (Date.now() - state.lastPacketAt) >= 1500)) {
      globalThis.__sqlite_request_sync_v3__("newbie_addon", 1);
    }
  } catch (e) {}
}, 20);
system.runTimeout(() => {
  // Los relays V2 no entregaban una confirmación ordenada durante /reload.
  // Se solicita una sola reconciliación; con el relay V3 no hay segunda carga.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("newbie_addon");
    if (!state || (!state.complete && Number(state.protocol || 0) < 3)) globalThis.__sqlite_request_sync_v3__("newbie_addon", 2);
  } catch (e) {}
}, 120);
system.runTimeout(() => {
  // Sin demonio (mundo importado sin bridge) se opera en modo degradado tras ~10s: RAM es la fuente de verdad,
  // pero marcando escrituras unhydrated=true para que el demonio nunca permita vaciar la BD si llega tarde.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("newbie_addon");
    if (state && !state.complete) {
      state.degraded = true;
      globalThis.__sqlite_sync_complete_v2__.set("newbie_addon", Date.now());
      globalThis.__sqlite_flush_pending_v3__("newbie_addon", true);
    }
  } catch (e) {}
}, 200);
system.runTimeout(() => {
  // Reconciliación tardía por si BDS demoró >10s en habilitar el transporte de comandos.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("newbie_addon");
    if (state && !state.complete && !state.lastPacketAt) {
      try { console.warn("[SQLITE_REQUEST_SYNC] " + JSON.stringify({ addon: "newbie_addon", protocol: 3, attempt: 3 })); } catch (e) {}
    }
  } catch (e) {}
}, 400);
// === FIN PERSISTENCIA SQLITE PUENTE V3 ===

// ============================================================================
// NOVEDADES ONBOARDING Y PROTECCIÓN PVP DE NOVATOS (FASE 1)
// ============================================================================
const PVP_IMMUNITY_DURATION_MS = 30 * 60 * 1000; // 30 minutos

function getPlayerPvpImmunity(player) {
  if (!player || !player.isValid) return 0;
  const until = Number(globalThis.__sqlite_get_prop_v2__("newbie_addon", player, "pvp_immune_until") || 0);
  return until > Date.now() ? until : 0;
}

function handlePvpToggle(player, action) {
  const immuneUntil = getPlayerPvpImmunity(player);
  const act = String(action || "").toLowerCase();

  if (act === "on" || act === "activar" || act === "desactivar_inmunidad") {
    if (!immuneUntil) {
      player.sendMessage("§b§l[PVP] §7Ya tienes el combate PvP habilitado.");
      return;
    }
    globalThis.__sqlite_set_prop_v2__("newbie_addon", player, "pvp_immune_until", 0);
    try { player.removeTag("newbie_pvp_immune"); } catch (e) {}
    player.sendMessage("§c§l[PVP] §eHas renunciado a tu inmunidad de novato. ¡El combate ahora está habilitado en zonas salvajes!");
    try { player.playSound("random.anvil_use", { pitch: 1.2 }); } catch (e) {}
    return;
  }

  if (immuneUntil > 0) {
    const remainingMinutes = Math.ceil((immuneUntil - Date.now()) / 60000);
    player.sendMessage(`§b§l[Novato] §7Te quedan §a${remainingMinutes} minutos §7de protección PvP de novato.`);
    player.sendMessage("§7Escribe §e/s:pvp activar §7si deseas renunciar a tu protección para poder combatir.");
  } else {
    player.sendMessage("§b§l[PVP] §7Tu combate PvP está activo. El daño dependerá de si te encuentras en un terreno protegido.");
  }
}

// Interceptación de daño PvP de novatos
const newbieDamageEvent = world.beforeEvents.entityDamage || world.beforeEvents.entityHurt;
if (newbieDamageEvent) {
  try {
    newbieDamageEvent.subscribe((event) => {
      const victim = event.hurtEntity || event.entity;
      if (!victim || victim.typeId !== "minecraft:player") return;

      const damageSource = event.damageSource;
      let attacker = damageSource?.damagingEntity;
      if (attacker && attacker.typeId !== "minecraft:player") {
        const owner = damageSource?.damagingProjectile?.getComponent?.("minecraft:projectile")?.owner;
        if (owner && owner.typeId === "minecraft:player") attacker = owner;
      }

      if (!attacker || attacker.typeId !== "minecraft:player") return;

      const now = Date.now();
      const victimImmuneUntil = Number(globalThis.__sqlite_get_prop_v2__("newbie_addon", victim, "pvp_immune_until") || 0);
      if (victimImmuneUntil > now) {
        event.cancel = true;
        system.run(() => {
          try {
            attacker.sendMessage(`§b§l[Novato] §7${victim.name} tiene protección PvP de novato activa.`);
          } catch (e) {}
        });
        return;
      }

      const attackerImmuneUntil = Number(globalThis.__sqlite_get_prop_v2__("newbie_addon", attacker, "pvp_immune_until") || 0);
      if (attackerImmuneUntil > now) {
        event.cancel = true;
        system.run(() => {
          try {
            attacker.sendMessage("§b§l[Novato] §cNo puedes atacar mientras tengas inmunidad de novato activa. Usa §e/s:pvp activar §cpara renunciar a ella.");
          } catch (e) {}
        });
        return;
      }
    });
  } catch (err) {
    ErrorReporter.report(err, { addonId: "newbie_addon", moduleId: "main.js", operation: "newbieDamageEvent", category: "runtime" });
  }
}

// Barrido periódico para retirar tag al expirar la inmunidad
system.runInterval(() => {
  if (!isNewbieBridgeReady()) return;
  const now = Date.now();
  for (const player of world.getAllPlayers()) {
    if (player.hasTag("newbie_pvp_immune")) {
      const immuneUntil = Number(globalThis.__sqlite_get_prop_v2__("newbie_addon", player, "pvp_immune_until") || 0);
      if (now >= immuneUntil) {
        try { player.removeTag("newbie_pvp_immune"); } catch (e) {}
        player.sendMessage("§e§l[Protección Novato] §7Tu protección de 30 minutos ha finalizado. ¡El PvP ahora está habilitado en zonas salvajes!");
      }
    }
  }
}, 200);

console.warn("New Player Experience (NPE) Addon iniciado.");

const WELCOME_SEEN_KEY = "npe_welcome_seen";
const LEGACY_FIRST_JOIN_KEY = "first_join_date";
const pendingNewbieWelcomeChecks = new Set();

function isNewbieBridgeReady() {
  return typeof globalThis.__sqlite_is_ready_v3__ !== "function" ||
    Boolean(globalThis.__sqlite_is_ready_v3__("newbie_addon"));
}

function hasAlreadySeenWelcome(player) {
  if (!player) return true;
  if (globalThis.__sqlite_get_prop_v2__("newbie_addon", player, WELCOME_SEEN_KEY) === true) return true;
  if (globalThis.__sqlite_get_prop_v2__("newbie_addon", player, LEGACY_FIRST_JOIN_KEY) !== undefined) return true;
  if (globalThis.__sqlite_get_prop_v2__("newbie_addon", player, "pvp_immune_until") !== undefined) return true;
  if (globalThis.__sqlite_get_prop_v2__("newbie_addon", player, "last_rtp") !== undefined) return true;
  try {
    if (typeof player.hasTag === "function" && player.hasTag(WELCOME_SEEN_KEY)) return true;
  } catch (e) {}
  return false;
}

function processInitialSpawnWelcome(player) {
  if (!player || !player.isValid) return;

  if (hasAlreadySeenWelcome(player)) {
    try {
      if (typeof player.addTag === "function" && !player.hasTag?.(WELCOME_SEEN_KEY)) {
        player.addTag(WELCOME_SEEN_KEY);
      }
    } catch (e) {}
    return;
  }

  globalThis.__sqlite_set_prop_v2__("newbie_addon", player, WELCOME_SEEN_KEY, true);
  try { player.addTag(WELCOME_SEEN_KEY); } catch (e) {}

  // Otorgar 30 minutos de inmunidad PvP solo la primera vez en el servidor
  const immunityEnd = Date.now() + PVP_IMMUNITY_DURATION_MS;
  globalThis.__sqlite_set_prop_v2__("newbie_addon", player, "pvp_immune_until", immunityEnd);
  try { player.addTag("newbie_pvp_immune"); } catch (e) {}

  // Mensaje de bienvenida inicial
  system.runTimeout(() => {
    if (!player || !player.isValid) return;
    player.sendMessage("§a§l=================================");
    player.sendMessage("§a  ¡Bienvenido a Pacífico Comunitario!");
    player.sendMessage("§e  🛡 Tienes §a30 minutos §ede inmunidad contra PvP.");
    player.sendMessage("§7  Usa §b/s:rtp §7para encontrar una zona salvaje segura.");
    player.sendMessage("§7  Abre el menú principal escribiendo §b/s:menu§7.");
    player.sendMessage("§a§l=================================");
    try { player.playSound("random.levelup", { pitch: 1.0 }); } catch (e) {}
  }, 40);

  // Tutorial guiado secuencial de 5 pasos
  const steps = [
    { delay: 140, msg: "§e💡 Guía (1/5): Escribe §b/s:rtp §epara explorar una zona salvaje segura." },
    { delay: 260, msg: "§e💡 Guía (2/5): Marca esquinas con §b/s:pos1 §ey §b/s:pos2 §epara tu terreno." },
    { delay: 380, msg: "§e💡 Guía (3/5): Protege tu base escribiendo §b/s:proteger <nombre>§e." },
    { delay: 500, msg: "§e💡 Guía (4/5): Guarda la ubicación de tu casa con §b/s:guardarcasa§e." },
    { delay: 620, msg: "§e💡 Guía (5/5): Abre el Hub general con §b/s:menu §eo guías con §b/s:guias§e." }
  ];

  for (const step of steps) {
    system.runTimeout(() => {
      if (!player || !player.isValid) return;
      player.onScreenDisplay?.setActionBar(step.msg);
      player.sendMessage(step.msg);
      try { player.playSound("random.orb", { pitch: 1.2 }); } catch (e) {}
    }, step.delay);
  }
}

// Mostrar la bienvenida una sola vez tras confirmar la rehidratación SQLite.
world.afterEvents.playerSpawn.subscribe((event) => {
  const player = event.player;
  if (!player || !event.initialSpawn) return;

  if (isNewbieBridgeReady()) {
    processInitialSpawnWelcome(player);
    return;
  }

  const key = String(player.id || player.name || "").toLowerCase();
  if (!key || pendingNewbieWelcomeChecks.has(key)) return;
  pendingNewbieWelcomeChecks.add(key);

  let ticksElapsed = 0;
  const pollId = system.runInterval(() => {
    ticksElapsed += 10;
    if (!player || !player.isValid) {
      pendingNewbieWelcomeChecks.delete(key);
      system.clearRun(pollId);
      return;
    }
    if (!isNewbieBridgeReady() && ticksElapsed < 240) return;

    pendingNewbieWelcomeChecks.delete(key);
    system.clearRun(pollId);
    processInitialSpawnWelcome(player);
  }, 10);
});

const RTP_MIN_Y = -63;
const RTP_MAX_SAFE_FLOOR_Y = 200;
const RTP_CHUNK_LOAD_ATTEMPTS = 50; // 15 segundos (el sondeo se ejecuta cada 6 ticks)
const RTP_HAZARDOUS_BLOCKS = new Set([
  "minecraft:lava", "minecraft:flowing_lava", "minecraft:magma", "minecraft:fire",
  "minecraft:soul_fire", "minecraft:cactus", "minecraft:campfire", "minecraft:soul_campfire",
  "minecraft:powder_snow", "minecraft:sweet_berry_bush", "minecraft:pointed_dripstone"
]);

function isRtpEmptySpace(block) {
  const typeId = String(block?.typeId || "").toLowerCase();
  return block?.isAir === true || [
    "minecraft:air", "minecraft:cave_air", "minecraft:void_air", "minecraft:tallgrass",
    "minecraft:short_grass", "minecraft:fern", "minecraft:large_fern", "minecraft:deadbush",
    "minecraft:vine", "minecraft:snow_layer"
  ].includes(typeId);
}

function findSafeRtpPosition(dimension, x, z) {
  const blockX = Math.floor(x);
  const blockZ = Math.floor(z);
  for (let y = RTP_MAX_SAFE_FLOOR_Y; y >= RTP_MIN_Y; y--) {
    const floor = dimension.getBlock({ x: blockX, y, z: blockZ });
    const feet = dimension.getBlock({ x: blockX, y: y + 1, z: blockZ });
    const head = dimension.getBlock({ x: blockX, y: y + 2, z: blockZ });
    const floorId = String(floor?.typeId || "").toLowerCase();

    if (!floor || RTP_HAZARDOUS_BLOCKS.has(floorId) || floor.isLiquid || floor.isAir || floor.isSolid === false) continue;
    if (!isRtpEmptySpace(feet) || !isRtpEmptySpace(head)) continue;
    return { x: blockX + 0.5, y: y + 1, z: blockZ + 0.5 };
  }
  return undefined;
}

function clearRtpProtectionEffects(player) {
  if (!player?.isValid) return;
  for (const effectId of ["resistance", "slow_falling", "fire_resistance"]) {
    try { player.removeEffect(effectId); } catch (e) {}
  }
}

function applyRtpProtectionEffects(player) {
  if (!player?.isValid) return;
  try { player.addEffect("resistance", 100, { amplifier: 255, showParticles: false }); } catch (e) {}
  try { player.addEffect("slow_falling", 100, { amplifier: 1, showParticles: false }); } catch (e) {}
  try { player.addEffect("fire_resistance", 100, { amplifier: 1, showParticles: false }); } catch (e) {}
}

function handleRtp(player) {
  // Cooldown de RTP de 10 minutos
  const previousLastRtp = Number(globalThis.__sqlite_get_prop_v2__("newbie_addon", player, "last_rtp") || 0);
  if (Date.now() - previousLastRtp < 10 * 60 * 1000) {
    const remaining = Math.ceil((10 * 60 * 1000 - (Date.now() - previousLastRtp)) / 60000);
    player.sendMessage(`§cDebes esperar ${remaining} minutos para usar RTP de nuevo.`);
    return false;
  }
  
  system.run(() => {
    if (!player || !player.isValid) return;
    globalThis.__sqlite_set_prop_v2__("newbie_addon", player, "last_rtp", Date.now());
    player.sendMessage("§aBuscando una zona segura aleatoria... Por favor espera.");
    const origin = {
      location: { x: player.location.x, y: player.location.y, z: player.location.z },
      dimension: player.dimension,
    };
    let finished = false;

    const returnToOrigin = (message, rollbackCooldown = true) => {
      if (finished) return;
      finished = true;
      if (!player || !player.isValid) return;
      if (rollbackCooldown) {
        try { globalThis.__sqlite_set_prop_v2__("newbie_addon", player, "last_rtp", previousLastRtp); } catch (e) {}
      }
      try {
        player.teleport(origin.location, { dimension: origin.dimension });
      } catch (error) {
        ErrorReporter.report(error, { addonId: "newbie_addon", moduleId: "main.js", operation: "rtp-return-origin", category: "runtime" });
      }
      try {
        clearRtpProtectionEffects(player);
        player.sendMessage(message);
      } catch (e) {}
    };
    
    try {
      // Protección corta renovable mientras se genera y valida el destino.
      applyRtpProtectionEffects(player);
      // maxHeight evita que el propio comando deje al jugador en Y=300 mientras carga terreno.
      player.runCommand("spreadplayers 0 0 1000 5000 @s 200");
      
      let attempts = 0;
      const checkInterval = system.runInterval(() => {
        attempts++;
        if (!player || !player.isValid) {
          system.clearRun(checkInterval);
          return;
        }
        // Renovar protección corta mientras dure la búsqueda (~5s por ciclo)
        if (attempts % 10 === 0) {
          applyRtpProtectionEffects(player);
        }
        try {
          const pos = player.location;
          const dimension = player.dimension;
          
          // Provocará un error si el chunk no se ha cargado todavía
          dimension.getBlock({ x: Math.floor(pos.x), y: Math.floor(pos.y), z: Math.floor(pos.z) });
          
          const safePosition = findSafeRtpPosition(dimension, pos.x, pos.z);
          if (!safePosition) {
            system.clearRun(checkInterval);
            console.warn(`[RTP] destino rechazado player=${player.name} x=${Math.floor(pos.x)} y=${Math.floor(pos.y)} z=${Math.floor(pos.z)} reason=no_safe_ground`);
            returnToOrigin("§cNo se encontró suelo seguro para RTP. Permaneces en tu ubicación anterior.");
            return;
          }

          system.clearRun(checkInterval);
          player.teleport(safePosition, { dimension });
          finished = true;
          clearRtpProtectionEffects(player);
          player.sendMessage("§a¡Has sido teletransportado aleatoriamente de forma segura!");
        } catch (e) {
          // Si el chunk no carga en 15 segundos, se revierte el teletransporte.
          if (attempts >= RTP_CHUNK_LOAD_ATTEMPTS) {
            system.clearRun(checkInterval);
            console.warn(`[RTP] destino no cargó player=${player.name} attempts=${attempts}`);
            returnToOrigin("§cEl destino RTP no pudo validarse. Permaneces en tu ubicación anterior.");
          }
        }
      }, 6);
      
    } catch (e) {
      player.sendMessage("§cError al ejecutar RTP. Puede que el mundo no esté generado ahí.");
      returnToOrigin("§cNo se pudo encontrar un destino RTP seguro. Permaneces en tu ubicación anterior.");
    }
  });
  return true;
}

// Comando público seguro. El scriptevent se conserva solo por compatibilidad interna.
system.beforeEvents.startup.subscribe((event) => {
  const registry = event?.customCommandRegistry;
  const register = typeof registry?.registerCommand === "function"
    ? registry.registerCommand.bind(registry)
    : typeof registry?.register === "function"
      ? registry.register.bind(registry)
      : undefined;
  if (!register) return;

  try {

    register({
      name: "s:pvp",
      description: "Consulta o renuncia a tu protección PvP de novato",
      permissionLevel: CommandPermissionLevel.Any,
      optionalParameters: [{ name: "accion", type: CustomCommandParamType.String }],
    }, (origin, accion) => {
      const player = origin?.sourceEntity;
      if (!player || player.typeId !== "minecraft:player") {
        return { status: CustomCommandStatus.Failure, message: "Solo para jugadores." };
      }
      system.run(() => handlePvpToggle(player, accion !== undefined ? String(accion) : ""));
      return { status: CustomCommandStatus.Success, message: "Procesando pvp." };
    });
    register({
      name: "s:rtp",
      description: "Teletransporte aleatorio seguro",
      permissionLevel: CommandPermissionLevel.Any,
    }, (origin) => {
      const player = origin?.sourceEntity;
      if (!player || player.typeId !== "minecraft:player") {
        return { status: CustomCommandStatus.Failure, message: "Solo para jugadores." };
      }
      system.run(() => handleRtp(player));
      return { status: CustomCommandStatus.Success, message: "Buscando zona segura." };
    });
  } catch (error) {
    ErrorReporter.report(error, { addonId: "newbie_addon", moduleId: "main.js", operation: "register-rtp", category: "bootstrap" });
    console.warn("[NPE] No se pudo registrar /s:rtp: " + error);
  }
});

system.afterEvents.scriptEventReceive.subscribe((event) => {
  if (event.id !== "cmd:rtp") return;
  const player = event.sourceEntity;
  if (!player || player.typeId !== "minecraft:player") return;
  handleRtp(player);
});
