import { ErrorReporter } from "./ErrorReporter.js";
import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, PlayerPermissionLevel, world, system } from "@minecraft/server";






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
globalThis.__sqlite_local_addons_v3__.add("clans_addon");
globalThis.__sqlite_sync_complete_v2__.delete("clans_addon");
globalThis.__sqlite_request_sync_v3__("clans_addon", 0);
system.runTimeout(() => {
  // Si BDS descartó los stdin emitidos durante el arranque inicial, se re-solicita en vivo en tick 20.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("clans_addon");
    if (state && !state.complete && !state.degraded && (!state.lastPacketAt || (Date.now() - state.lastPacketAt) >= 1500)) {
      globalThis.__sqlite_request_sync_v3__("clans_addon", 1);
    }
  } catch (e) {}
}, 20);
system.runTimeout(() => {
  // Los relays V2 no entregaban una confirmación ordenada durante /reload.
  // Se solicita una sola reconciliación; con el relay V3 no hay segunda carga.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("clans_addon");
    if (!state || (!state.complete && Number(state.protocol || 0) < 3)) globalThis.__sqlite_request_sync_v3__("clans_addon", 2);
  } catch (e) {}
}, 120);
system.runTimeout(() => {
  // Sin demonio (mundo importado sin bridge) se opera en modo degradado tras ~10s: RAM es la fuente de verdad,
  // pero marcando escrituras unhydrated=true para que el demonio nunca permita vaciar la BD si llega tarde.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("clans_addon");
    if (state && !state.complete) {
      state.degraded = true;
      globalThis.__sqlite_sync_complete_v2__.set("clans_addon", Date.now());
      globalThis.__sqlite_flush_pending_v3__("clans_addon", true);
    }
  } catch (e) {}
}, 200);
system.runTimeout(() => {
  // Reconciliación tardía por si BDS demoró >10s en habilitar el transporte de comandos.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("clans_addon");
    if (state && !state.complete && !state.lastPacketAt) {
      try { console.warn("[SQLITE_REQUEST_SYNC] " + JSON.stringify({ addon: "clans_addon", protocol: 3, attempt: 3 })); } catch (e) {}
    }
  } catch (e) {}
}, 400);
// === FIN PERSISTENCIA SQLITE PUENTE V3 ===

// ============================================================================
// SISTEMA DE NIVELES Y MEJORAS DE CLAN (FASE 3)
// ============================================================================
const CLAN_LEVEL_CONFIG = Object.freeze({
  1: { cost: 0, maxMembers: 8, label: "§7Nivel 1 (Incipiente)", perk: "Capacidad máxima: 8 miembros" },
  2: { cost: 25000, maxMembers: 12, label: "§aNivel 2 (Establecido)", perk: "Capacidad máxima: 12 miembros" },
  3: { cost: 75000, maxMembers: 16, label: "§bNivel 3 (Poderoso)", perk: "Capacidad: 16 miembros + Aura de velocidad entre aliados" },
  4: { cost: 150000, maxMembers: 20, label: "§dNivel 4 (Legendario)", perk: "Capacidad: 20 miembros + Bono de experiencia" },
  5: { cost: 300000, maxMembers: 25, label: "§6§l★ Nivel 5 (IMPERIAL) ★", perk: "Capacidad: 25 miembros + Distintivo dorado imperial" }
});

function getClanLevel(clan) {
  return Math.max(1, Math.min(5, Number(clan?.level || 1)));
}

function handleClanUpgrade(player, clan, clanKey) {
  // El liderazgo se persiste como clan.owner en todo el addon; se acepta el
  // campo legacy clan.leader como fallback para no lanzar TypeError con datos viejos.
  const leaderName = String(clan.owner ?? clan.leader ?? "").toLowerCase();
  if (leaderName !== player.name.toLowerCase()) {
    player.sendMessage("§b§l[§3Clanes§b§l]§r §cSolo el líder del clan puede mejorar el nivel del clan.");
    return;
  }

  const currentLevel = getClanLevel(clan);
  if (currentLevel >= 5) {
    player.sendMessage("§b§l[§3Clanes§b§l]§r §6¡Tu clan ya ha alcanzado el nivel máximo (Nivel 5 Imperial)!");
    return;
  }

  const nextLevel = currentLevel + 1;
  const config = CLAN_LEVEL_CONFIG[nextLevel];

  if ((clan.balance || 0) < config.cost) {
    player.sendMessage(`§b§l[§3Clanes§b§l]§r §cEl banco del clan no tiene fondos suficientes para subir a ${config.label}§c. Requiere: §a${config.cost} §c(Fondos actuales: §e${clan.balance || 0}§c).`);
    return;
  }

  const db = loadClansData();
  if (!db[clanKey]) return;

  db[clanKey].balance -= config.cost;
  db[clanKey].level = nextLevel;
  saveClansData(db);

  world.sendMessage(`§b§l[§3Clanes§b§l]§r §6¡El clan §e${clan.name} §6ha ascendido a ${config.label}§6! Ventaja: §a${config.perk}`);
  try { player.playSound("random.levelup", { pitch: 1.1 }); } catch (e) {}
}

function showClanLevelInfo(player, clan) {
  const currentLevel = getClanLevel(clan);
  const currentConfig = CLAN_LEVEL_CONFIG[currentLevel];
  const nextConfig = CLAN_LEVEL_CONFIG[currentLevel + 1];

  player.sendMessage("§6§l=== PROGRESIÓN DEL CLAN ===");
  player.sendMessage(`§7Nivel actual: ${currentConfig.label}`);
  player.sendMessage(`§7Ventaja activa: §a${currentConfig.perk}`);
  player.sendMessage(`§7Fondos en el banco: §e${clan.balance || 0}`);
  if (nextConfig) {
    player.sendMessage(`§7Siguiente nivel: ${nextConfig.label}`);
    player.sendMessage(`§7Costo de mejora: §a${nextConfig.cost} §7(del banco del clan)`);
    player.sendMessage("§eUsa §b/s:clan mejorar §epara subir de nivel cuando tengas los fondos.");
  } else {
    player.sendMessage("§6¡Tu clan ha alcanzado el máximo nivel posible!");
  }
}

console.warn("Clans Addon en JS iniciado.");
system.runTimeout(() => { try { const entries = [].map((id) => { const value = globalThis.__sqlite_get_prop_v2__("clans_addon", "world", id); return { id, size: typeof value === "string" ? value.length : value === undefined ? 0 : String(value).length }; }).sort((a, b) => b.size - a.size); console.warn(`[DP_AUDIT_CLANS_V1] total_chars=${entries.reduce((sum, entry) => sum + entry.size, 0)} largest=${JSON.stringify(entries.slice(0, 12))}`); } catch (e) { console.warn(`[DP_AUDIT_CLANS_V1] failed=${String(e?.message || e)}`); } }, 100);
const COMMAND_NAMESPACE = "s";

function commandOk(message) {
  return { status: CustomCommandStatus.Success, message };
}

function commandError(message) {
  return { status: CustomCommandStatus.Failure, message };
}

const CLAN_COLORS = ["red", "gold", "yellow", "green", "aqua", "blue", "light_purple"];
const CLAN_FRIENDLY_FIRE_ALLOWED = false; // Política comunitaria: nunca se habilita desde clanes.
const MAX_OPERATIONAL_BALANCE = 100000000;
const ECONOMY_DAILY_EMISSION_LIMIT = 50000;
const BEDROCK_COLOR_CODES = {
  "red": "§c",
  "gold": "§6",
  "yellow": "§e",
  "green": "§a",
  "aqua": "§b",
  "blue": "§9",
  "light_purple": "§d"
};
const dynamicJsonCache = new Map();
const pendingAdminClanDissolutions = new Map();

function loadCachedJson(key, fallbackValue) {
  const raw = globalThis.__sqlite_get_prop_v2__("clans_addon", "world", key);
  const cached = dynamicJsonCache.get(key);
  if (cached && cached.raw === raw) return cached.value;

  const value = globalThis.__sqlite_read_json_v3__(raw, fallbackValue);
  dynamicJsonCache.set(key, { raw, value });
  return value;
}

function saveCachedJson(key, value, emptyValue = "") {
  const raw = value === null ? emptyValue : JSON.stringify(value);
  globalThis.__sqlite_set_prop_v2__("clans_addon", "world", key, raw);
  dynamicJsonCache.set(key, { raw, value });
}

const RESERVED_CLAN_WORDS = [
  "admin", "administrador", "administrator", "staff", "mod", "moderador", 
  "soporte", "support", "owner", "creador", "developer", "dev", "root", "system",
  "vip", "mvp", "elite", "oficial", "official", "servidor", "server", "fcx",
  "sheriff", "guardia", "policia", "police", "seguridad", "security", "helper",
  "minecraft", "mojang", "microsoft", "discord", "tebex"
];

const PROFANITY_CLAN_WORDS = [
  "puta", "puto", "mierda", "joder", "culiao", "culiado", "marico", "maricon", 
  "pendejo", "gonorrea", "chingar", "chingon", "cabron", "ass", "fuck", "shit", 
  "bitch", "bastard"
];

function normalizeClanName(name) {
  return name.toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function containsForbiddenWord(name, forbiddenWords) {
  const normalized = normalizeClanName(name);
  for (const word of forbiddenWords) {
    if (normalized.includes(word)) {
      return true;
    }
  }
  return false;
}

function isPlayerOp(player) {
  if (!player) return false;
  try {
    if (player.playerPermissionLevel === PlayerPermissionLevel.Operator) return true;
  } catch (e) { ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });}
  try {
    if (typeof player.isOp === "function") {
      return player.isOp() === true;
    }
    if (player.isOp === true) {
      return true;
    }
  } catch (e) { ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });}
  return false;
}

function isForbiddenClanName(name) {
  if (containsForbiddenWord(name, PROFANITY_CLAN_WORDS)) {
    return true;
  }

  if (containsForbiddenWord(name, RESERVED_CLAN_WORDS)) {
    return true;
  }

  return false;
}

// Auxiliares de persistencia
let clansCache = null;
let clansDirty = false;

function loadClansData() {
  if (clansDirty && clansCache !== null) return clansCache;
  try {
    clansCache = loadCachedJson("clans_db", {});
    return clansCache;
  } catch (e) { ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });
    console.warn("Error al cargar la base de datos de clanes: " + e);
    return {};
  }
}

function saveClansData(data, options = {}) {
  clansCache = data;
  if (options?.defer) {
    clansDirty = true;
    return true;
  }
  clansDirty = false;
  try {
    saveCachedJson("clans_db", data);
    return true;
  } catch (e) { ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });
    console.warn("Error al guardar la base de datos de clanes: " + e);
    return false;
  }
}

function flushClansData() {
  if (!clansDirty || clansCache === null) return;
  clansDirty = false;
  try {
    saveCachedJson("clans_db", clansCache);
  } catch (e) { ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "flushClansData", category: "runtime" });
    console.warn("Error al volcar la base de datos de clanes: " + e);
  }
}

system.runInterval(() => {
  flushClansData();
}, 160);

// Sanea clanes creados antes de la política actual sin editar LevelDB fuera de BDS.
function dissolveForbiddenClans() {
  const db = loadClansData();
  const removed = [];
  for (const [key, clan] of Object.entries(db)) {
    const name = String(clan?.name ?? key);
    if (!isForbiddenClanName(name)) continue;
    for (const player of world.getAllPlayers()) {
      if (getPlayerClan(player) === key) {
        setPlayerClan(player, "");
        player.sendMessage(`§c[Clanes] Tu clan §e${name}§c fue disuelto por usar un nombre reservado.`);
      }
    }
    delete db[key];
    removed.push(name);
  }
  if (removed.length) {
    saveClansData(db);
    console.warn(`[CLAN_POLICY_ENFORCEMENT] ${JSON.stringify({ action: "dissolve_reserved_clans", removed })}`);
    world.sendMessage(`§e[Clanes] Se disolvieron ${removed.length} clan(es) con nombres reservados.`);
  }
}

system.run(() => dissolveForbiddenClans());

function adminDissolveClan(admin, key) {
  if (!isPlayerOp(admin)) return admin.sendMessage("§c[Clanes] No tienes permisos administrativos.");
  const db = loadClansData();
  const clan = db[key];
  if (!clan) return admin.sendMessage("§c[Clanes] Ese clan ya no existe.");
  for (const player of world.getAllPlayers()) {
    if (getPlayerClan(player) === key) {
      setPlayerClan(player, "");
      player.sendMessage(`§c[Clanes] Tu clan §e${clan.name}§c fue disuelto por la administración.`);
    }
  }
  delete db[key];
  saveClansData(db);
  console.warn(`[CLAN_ADMIN_AUDIT] ${JSON.stringify({ action: "dissolve", actor: admin.name, clan: clan.name, key, timestamp: Date.now() })}`);
  world.sendMessage(`§c[Clanes] El clan §e${clan.name}§c fue disuelto por la administración.`);
}

function openAdminClanConfirm(admin, key) {
  if (!isPlayerOp(admin)) return admin.sendMessage("§c[Clanes] No tienes permisos administrativos.");
  const clan = loadClansData()[key];
  if (!clan) return admin.sendMessage("§c[Clanes] Ese clan ya no existe.");
  pendingAdminClanDissolutions.set(String(admin.id), { key, expiresAt: Date.now() + 30_000 });
  admin.sendMessage(`§c[Clanes] Confirmación requerida: §e${clan.name}§c (líder: ${clan.owner}, miembros: ${clan.members?.length ?? 0}, banco: $${clan.balance ?? 0}).`);
  admin.sendMessage("§eEscribe §f s:adminclanconfirmar §een los próximos 30 segundos para disolverlo.");
}

function openAdminClansMenu(admin) {
  if (!isPlayerOp(admin)) return admin.sendMessage("§c[Clanes] No tienes permisos administrativos.");
  const entries = Object.entries(loadClansData()).sort(([, a], [, b]) => String(a?.name ?? "").localeCompare(String(b?.name ?? "")));
  if (!entries.length) return admin.sendMessage("§e[Clanes] No hay clanes registrados.");
  admin.sendMessage(`§b[Clanes] §fLista administrativa (${entries.length}):`);
  for (const [, clan] of entries.slice(0, 100)) admin.sendMessage(`§7• §e${clan.name} §7— líder: §f${clan.owner} §7| miembros: §f${clan.members?.length ?? 0}`);
  admin.sendMessage("§eUsa: §f s:adminclandisolver \"nombre\" §epara seleccionar uno.");
}

function getMoneyObjective() {
  let obj = world.scoreboard.getObjective("money");
  if (!obj) {
    try {
      obj = world.scoreboard.addObjective("money", "§e$ Dinero");
    } catch (e) { ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });}
  }
  return obj;
}

function addBalance(playerOrName, amount) {
  const obj = getMoneyObjective();
  if (!obj) return false;
  try {
    const current = obj.getScore(playerOrName) ?? 0;
    const delta = Math.floor(Number(amount) || 0);
    const next = current + delta;
    if (!Number.isSafeInteger(delta) || next < 0 || (delta > 0 && next > MAX_OPERATIONAL_BALANCE)) return false;
    obj.setScore(playerOrName, next);
    const confirmed = (obj.getScore(playerOrName) ?? -1) === next;
    if (confirmed && typeof system?.sendScriptEvent === "function") {
      const pingName = typeof playerOrName === "string" ? playerOrName : playerOrName?.name;
      if (pingName) {
        try { system.sendScriptEvent("currency:wealth_ping", pingName); } catch (e) {}
      }
    }
    return confirmed;
  } catch (e) { ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });
    return false;
  }
}

function getEmissionBudget(player) {
  const day = Math.floor(Date.now() / 86400000);
  try {
    const dayObjective = world.scoreboard.getObjective("emission_day") || world.scoreboard.addObjective("emission_day", "Emission Day");
    const earnedObjective = world.scoreboard.getObjective("emission_earned") || world.scoreboard.addObjective("emission_earned", "Emission Earned");
    const storedDay = Number(dayObjective.getScore(player) ?? -1);
    if (storedDay !== day) {
      if (storedDay !== -1) return { day, earned: 0 };
      const raw = globalThis.__sqlite_get_prop_v2__("clans_addon", player, "economy_emission_budget_v1");
      if (!raw) return { day, earned: 0 };
      const legacy = globalThis.__sqlite_read_json_v3__(raw);
      const legacyEarned = Number(legacy?.earned);
      if (Number(legacy?.day) !== day || !Number.isSafeInteger(legacyEarned) || legacyEarned < 0 || legacyEarned > ECONOMY_DAILY_EMISSION_LIMIT) return null;
      dayObjective.setScore(player, day);
      earnedObjective.setScore(player, legacyEarned);
      return { day, earned: legacyEarned };
    }
    const earned = Number(earnedObjective.getScore(player) ?? 0);
    if (!Number.isSafeInteger(earned) || earned < 0 || earned > ECONOMY_DAILY_EMISSION_LIMIT) return null;
    return { day, earned };
  } catch (e) {
    ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "getEmissionBudget", category: "runtime" });
    return null;
  }
}

function saveEmissionBudget(player, state) {
  try {
    const dayObjective = world.scoreboard.getObjective("emission_day") || world.scoreboard.addObjective("emission_day", "Emission Day");
    const earnedObjective = world.scoreboard.getObjective("emission_earned") || world.scoreboard.addObjective("emission_earned", "Emission Earned");
    dayObjective.setScore(player, Math.floor(Number(state.day) || 0));
    earnedObjective.setScore(player, Math.max(0, Math.floor(Number(state.earned) || 0)));
    return true;
  } catch (e) {
    ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "saveEmissionBudget", category: "runtime" });
    return false;
  }
}

function reserveEmission(player, amount, reason) {
  const delta = Math.floor(Number(amount) || 0);
  const previous = getEmissionBudget(player);
  if (!previous || delta <= 0 || previous.earned + delta > ECONOMY_DAILY_EMISSION_LIMIT) {
    console.warn(`[ECONOMY_TX] REJECT player=${player?.name || "unknown"} delta=${delta} reason=${reason} cause=emission_budget`);
    return null;
  }
  const reserved = { day: previous.day, earned: previous.earned + delta };
  if (!saveEmissionBudget(player, reserved)) {
    saveEmissionBudget(player, previous);
    console.warn(`[ECONOMY_TX] REJECT player=${player?.name || "unknown"} delta=${delta} reason=${reason} cause=emission_persistence`);
    return null;
  }
  return { previous, reserved, delta, reason };
}

function rollbackEmission(player, reservation) {
  const current = getEmissionBudget(player);
  if (!current || current.day !== reservation.reserved.day || current.earned !== reservation.reserved.earned || !saveEmissionBudget(player, reservation.previous)) {
    console.warn(`[ECONOMY_CRITICAL] emission_rollback_failed player=${player?.name || "unknown"} delta=${reservation.delta} reason=${reservation.reason}`);
    return false;
  }
  return true;
}

function commitEmission(player, reservation) {
  console.warn(`[ECONOMY_TX] COMMIT player=${player?.name || "unknown"} delta=${reservation.delta} reason=${reservation.reason} emission_today=${reservation.reserved.earned} emission_limit=${ECONOMY_DAILY_EMISSION_LIMIT}`);
}

function getDamageSourcePlayer(damageSource) {
  const direct = damageSource?.damagingEntity;
  if (direct?.typeId === "minecraft:player") return direct;
  try {
    const projectile = damageSource?.damagingProjectile || direct;
    const owner = projectile?.getComponent?.("minecraft:projectile")?.owner;
    return owner?.typeId === "minecraft:player" ? owner : undefined;
  } catch (error) {
    return undefined;
  }
}

function getPlayerClan(player) {
  return globalThis.__sqlite_get_prop_v2__("clans_addon", player, "clan_key") || "";
}

function updateClanTags(player, clanName, clanColor) {
  try {
    for (const tag of player.getTags()) {
      if (tag.startsWith("clan:") || tag.startsWith("clan_color:")) {
        player.removeTag(tag);
      }
    }
    if (clanName) {
      player.addTag("clan:" + clanName);
    }
    if (clanColor) {
      player.addTag("clan_color:" + clanColor);
    }
  } catch (e) { ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });
    console.warn(`Error al actualizar tags de clan para ${player.name}: ${e}`);
  }
}

function setPlayerClan(player, clanKey) {
  globalThis.__sqlite_set_prop_v2__("clans_addon", player, "clan_key", clanKey || "");
  if (clanKey) {
    const db = loadClansData();
    const clan = db[clanKey];
    if (clan) {
      updateClanTags(player, clan.name, clan.color);
    } else {
      updateClanTags(player, "", "");
    }
  } else {
    updateClanTags(player, "", "");
  }
  applyClanNametag(player);
}

const FCX_ADMIN_VISUAL_ROLE_PROPERTY = "fcx_admin:visual_role_v1";
const FCX_ADMIN_VISUAL_LEASE_PROPERTY = "fcx_admin:visual_role_lease_v1";
const FCX_ADMIN_VISUAL_ROLE_TAG_PREFIX = "fcx_admin:badge_role:";
const FCX_ADMIN_VISUAL_LEASE_MAX_AGE_MS = 10000;
const FCX_ADMIN_ROLE_PREFIXES = Object.freeze({
  OWNER: "§4§l[OWNER] §r",
  SECURITY_ADMIN: "§c§l[SECURITY ADMIN] §r",
  MODERATOR: "§2§l[MODERATOR] §r",
  SHERIFF: "§6§l[SHERIFF] §r",
  SUPPORT: "§3§l[SUPPORT] §r",
  ESTELAR: "§b§l[ESTELAR] §r",
  AUDITOR: "§7§l[AUDITOR] §r"
});
const SPECIAL_LABEL_PROPERTY = "ranks:special_label_v1";
const SPECIAL_LABELS = Object.freeze({
  APOYADOR: "§6§l[APOYADOR] §r",
  VIP: "§d§l[VIP] §r",
  DONADOR: "§6§l[DONADOR] §r",
  DONADOR_PLUS: "§g§l[DONADOR+] §r",
  MVP: "§b§l[MVP] §r",
  ELITE: "§5§l[ÉLITE] §r",
  LEYENDA: "§c§l[LEYENDA] §r",
  VETERANO: "§8§l[VETERANO] §r",
  FUNDADOR: "§4§l[FUNDADOR] §r",
  PIONERO: "§3§l[PIONERO] §r",
  CAMPEON: "§e§l[CAMPEÓN] §r",
  CREADOR: "§d§l[CREADOR] §r",
  STREAMER: "§5§l[STREAMER] §r",
  YOUTUBER: "§c§l[YOUTUBER] §r",
  BUILDER: "§2§l[BUILDER] §r",
  COLECCIONISTA: "§6§l[COLECCIONISTA] §r"
});

function getFcxAdminRolePrefix(player) {
  try {
    const lease = Number(globalThis.__sqlite_get_prop_v2__("clans_addon", "world", FCX_ADMIN_VISUAL_LEASE_PROPERTY));
    const age = Date.now() - lease;
    const leaseFresh = Number.isFinite(lease) && age >= 0 && age <= FCX_ADMIN_VISUAL_LEASE_MAX_AGE_MS;
    const taggedRole = player.getTags().find((tag) => tag.startsWith(FCX_ADMIN_VISUAL_ROLE_TAG_PREFIX))?.slice(FCX_ADMIN_VISUAL_ROLE_TAG_PREFIX.length) ?? "";
    const role = leaseFresh ? String(globalThis.__sqlite_get_prop_v2__("clans_addon", player, FCX_ADMIN_VISUAL_ROLE_PROPERTY) ?? "") : taggedRole;
    return FCX_ADMIN_ROLE_PREFIXES[role] ?? "";
  } catch {
    return "";
  }
}

function getSpecialLabelPrefix(player) {
  try {
    const label = String(globalThis.__sqlite_get_prop_v2__("ranks_addon", player, SPECIAL_LABEL_PROPERTY) ?? "");
    const equippedTitle = String(globalThis.__sqlite_get_prop_v2__("ranks_addon", player, "equipped_title") ?? "").toUpperCase();
    if (label === "VIP" && equippedTitle === "VIP") return "";
    return SPECIAL_LABELS[label] ?? "";
  } catch {
    return "";
  }
}

function getBadgePrefix(player) {
  try {
    const tags = player.getTags();
    let badgePrefix = "";
    for (const tag of tags) {
      if (tag.startsWith("badge:")) {
        const bName = tag.substring(6);
        let bColor = "§e";
        for (const t of tags) {
          if (t.startsWith("badge_color:")) {
            const c = t.substring(12);
            const colors = { "white": "§f", "red": "§c", "blue": "§b", "green": "§a", "yellow": "§e", "purple": "§d", "orange": "§6", "gray": "§7", "black": "§0", "gold": "§g", "aqua": "§b", "light_purple": "§d" };
            bColor = colors[c] || "§e";
          }
        }
        badgePrefix = `${bColor}[${bName}] §r`;
      }
    }
    return badgePrefix;
  } catch {
    return "";
  }
}

function applyClanNametag(player) {
  try {
    const clanKey = globalThis.__sqlite_get_prop_v2__("clans_addon", player, "clan_key");
    const healthComp = player.getComponent("minecraft:health");
    let heartBar = "";
    if (healthComp) {
      const current = healthComp.currentValue;
      const max = healthComp.effectiveMax;
      let heartColor = "§c";
      if (current / max > 0.6) heartColor = "§a";
      else if (current / max > 0.25) heartColor = "§e";
      heartBar = `\n${heartColor}❤ §7${Math.round(current)}/${Math.round(max)}`;
    }

    let rolePrefix = getFcxAdminRolePrefix(player);
    const specialLabelPrefix = getSpecialLabelPrefix(player);
    const badgePrefix = getBadgePrefix(player);

    if (!clanKey) {
      player.nameTag = `${rolePrefix}${specialLabelPrefix}${badgePrefix}${player.name}${heartBar}`;
      updateClanTags(player, "", "");
      return;
    }
    const db = loadClansData();
    const clan = db[clanKey];
    if (!clan) {
      player.nameTag = `${rolePrefix}${specialLabelPrefix}${badgePrefix}${player.name}${heartBar}`;
      globalThis.__sqlite_set_prop_v2__("clans_addon", player, "clan_key", "");
      updateClanTags(player, "", "");
      return;
    }
    const colorCode = BEDROCK_COLOR_CODES[clan.color] || "§6";
    player.nameTag = `${rolePrefix}${specialLabelPrefix}${badgePrefix}${colorCode}[${clan.name}] §r${player.name}${heartBar}`;
    updateClanTags(player, clan.name, clan.color);
  } catch (error) { ErrorReporter.report(error, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });
    console.warn(`Error aplicando nametag a ${player.name}: ${error}`);
  }
}

// Reconciliación al unirse/aparecer (resuelve expulsión/disolución offline)
function reconcilePlayer(player) {
  const clanKey = globalThis.__sqlite_get_prop_v2__("clans_addon", player, "clan_key");
  if (clanKey) {
    const db = loadClansData();
    const clan = db[clanKey];
    if (!clan || !clan.members.includes(player.name)) {
      // Fuimos expulsados o el clan se disolvió mientras estábamos desconectados
      globalThis.__sqlite_set_prop_v2__("clans_addon", player, "clan_key", "");
      applyClanNametag(player);
      updateClanTags(player, "", "");
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cYa no perteneces a tu clan anterior (fuiste expulsado o el clan se disolvió).");
    } else {
      applyClanNametag(player);
      updateClanTags(player, clan.name, clan.color);
    }
  } else {
    applyClanNametag(player);
    updateClanTags(player, "", "");
  }
}

function isClansBridgeReady() {
  return typeof globalThis.__sqlite_is_ready_v3__ !== "function" ||
    Boolean(globalThis.__sqlite_is_ready_v3__("clans_addon"));
}

world.afterEvents.playerSpawn.subscribe((event) => {
  const player = event.player;
  if (!player) return;
  const runReconcile = () => {
    try {
      if (player.isValid !== false) reconcilePlayer(player);
    } catch (e) {
      ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "reconcilePlayerOnSpawn", category: "runtime" });
    }
  };
  if (isClansBridgeReady()) {
    runReconcile();
    return;
  }
  let elapsed = 0;
  const timerId = system.runInterval(() => {
    elapsed += 10;
    if (player.isValid === false) { system.clearRun(timerId); return; }
    if (!isClansBridgeReady() && elapsed < 240) return;
    system.clearRun(timerId);
    runReconcile();
  }, 10);
});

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
      register({
        name: `${COMMAND_NAMESPACE}:c`,
        description: "Envia mensaje al chat del clan",
        permissionLevel: CommandPermissionLevel.Any,
        mandatoryParameters: [{ name: "mensaje", type: CustomCommandParamType.String }],
      }, (origin, mensaje) => {
        const sender = origin?.sourceEntity;
        if (!sender) return commandError("Solo para jugadores.");
        system.run(async () => {
          await handleClanCommand(sender, "c", ["c", String(mensaje)]);
        });
        return commandOk("Procesando chat de clan.");
      });

      register({
        name: `${COMMAND_NAMESPACE}:clan`,
        description: "Gestiona clanes",
        permissionLevel: CommandPermissionLevel.Any,
        optionalParameters: [
          { name: "subcomando", type: CustomCommandParamType.String },
          { name: "arg1", type: CustomCommandParamType.String },
          { name: "arg2", type: CustomCommandParamType.String },
          { name: "arg3", type: CustomCommandParamType.String },
        ],
      }, (origin, subcomando, arg1, arg2, arg3) => {
        const sender = origin?.sourceEntity;
        if (!sender) return commandError("Solo para jugadores.");
        const args = ["clan"];
        for (const value of [subcomando, arg1, arg2, arg3]) {
          if (value !== undefined && value !== null && String(value).trim()) {
            args.push(String(value));
          }
        }
        system.run(async () => {
          await handleClanCommand(sender, "clan", args);
        });
        return commandOk("Procesando comando de clan.");
      });

    } catch (e) { ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });
      console.warn("[Clans Addon] Error registrando custom commands: " + e);
    }
  });
}

registerCustomCommands();

// Comandos administrativos por chat: se usan sin '/' para que puedan activarse con reload.
const adminClanChat = world.beforeEvents?.chatSend || world.beforeEvents?.chat;
if (adminClanChat?.subscribe) adminClanChat.subscribe((event) => {
  const raw = String(event.message ?? "").trim();
  const normalized = raw.toLowerCase();
  if (normalized === "s:adminclanes" || normalized.startsWith("s:adminclandisolver ") || normalized === "s:adminclanconfirmar") {
    if (event.cancel !== undefined) event.cancel = true;
    if (!isPlayerOp(event.sender)) {
      system.run(() => event.sender.sendMessage("§c[Clanes] No tienes permisos administrativos."));
      return;
    }
    if (normalized === "s:adminclanes") {
      system.run(() => openAdminClansMenu(event.sender));
      return;
    }
    if (normalized.startsWith("s:adminclandisolver ")) {
      const wanted = raw.slice("s:adminclandisolver".length).trim().replace(/^"|"$/g, "").toLowerCase();
      system.run(() => {
        const entry = Object.entries(loadClansData()).find(([key, clan]) => key.toLowerCase() === wanted || String(clan?.name ?? "").toLowerCase() === wanted);
        if (!entry) return event.sender.sendMessage("§c[Clanes] Clan no encontrado.");
        openAdminClanConfirm(event.sender, entry[0]);
      });
      return;
    }
    if (normalized === "s:adminclanconfirmar") {
      system.run(() => {
        const pending = pendingAdminClanDissolutions.get(String(event.sender.id));
        pendingAdminClanDissolutions.delete(String(event.sender.id));
        if (!pending || pending.expiresAt < Date.now()) return event.sender.sendMessage("§c[Clanes] No hay una disolución pendiente o la confirmación expiró.");
        adminDissolveClan(event.sender, pending.key);
      });
      return;
    }
  }
});

// Manejador alternativo por /scriptevent
try {
  if (system && system.afterEvents && system.afterEvents.scriptEventReceive && typeof system.afterEvents.scriptEventReceive.subscribe === "function") {
    system.afterEvents.scriptEventReceive.subscribe((event) => {
      if (event.id !== "cmd") return;
      const message = String(event.message || "").trim();
      if (!message) return;
      const args = message.split(/\s+/);
      const command = args[0].toLowerCase();
      
      if (command !== "clan" && command !== "c") return;
      const sender = event.sourceEntity;
      if (!sender || sender.typeId !== "minecraft:player") return;
      
      system.run(async () => {
        try {
          await handleClanCommand(sender, command, [command, ...args.slice(1)]);
        } catch (err) { ErrorReporter.report(err, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });
          console.warn(`Error ejecutando scriptevent de clan: ${err}`);
        }
      });
    });
  }
} catch (e) { ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });
  console.warn("[Clans Addon] ScriptEvent listener error: " + e);
}

const QUEST_TEMPLATES = [
  { id: "mine_iron", description: "Minar 200 menas de Hierro", target: 200, reward: 5000 },
  { id: "mine_coal", description: "Minar 500 menas de Carbón", target: 500, reward: 3000 },
  { id: "mine_diamond", description: "Minar 30 menas de Diamante", target: 30, reward: 8000 },
  { id: "mine_gold", description: "Minar 100 menas de Oro", target: 100, reward: 4500 },
  { id: "mine_redstone", description: "Minar 150 menas de Redstone", target: 150, reward: 3500 },
  { id: "mine_copper", description: "Minar 300 menas de Cobre", target: 300, reward: 3500 },
  { id: "mine_lapis", description: "Minar 150 menas de Lapislázuli", target: 150, reward: 4000 },
  { id: "mine_quartz", description: "Minar 400 menas de Cuarzo del Nether", target: 400, reward: 4500 },
  { id: "mine_debris", description: "Minar 10 escombros ancestrales (Ancient Debris)", target: 10, reward: 12000 },
  { id: "mine_emerald", description: "Minar 25 menas de Esmeralda", target: 25, reward: 7000 },
  { id: "chop_wood", description: "Talar 400 troncos de Madera", target: 400, reward: 3000 },
  { id: "mine_obsidian", description: "Picar 80 bloques de Obsidiana", target: 80, reward: 5000 },
  { id: "mine_glowstone", description: "Picar 100 bloques de Piedra Luminosa", target: 100, reward: 3500 },
  { id: "kill_zombies", description: "Eliminar 150 Zombis", target: 150, reward: 4000 },
  { id: "kill_skeletons", description: "Eliminar 150 Esqueletos", target: 150, reward: 4000 },
  { id: "kill_creepers", description: "Eliminar 80 Creepers", target: 80, reward: 5000 },
  { id: "kill_endermen", description: "Eliminar 30 Endermans", target: 30, reward: 6000 },
  { id: "kill_spiders", description: "Eliminar 120 Arañas", target: 120, reward: 3500 },
  { id: "kill_witches", description: "Eliminar 20 Brujas", target: 20, reward: 6000 },
  { id: "kill_blazes", description: "Eliminar 50 Blazes", target: 50, reward: 5500 },
  { id: "kill_ghasts", description: "Eliminar 10 Ghasts", target: 10, reward: 7000 },
  { id: "kill_slimes", description: "Eliminar 60 Slimes", target: 60, reward: 4500 },
  { id: "kill_phantoms", description: "Eliminar 30 Phantoms", target: 30, reward: 5500 },
  { id: "kill_piglins", description: "Eliminar 100 Piglins o variantes", target: 100, reward: 5000 },
  { id: "kill_magmacubes", description: "Eliminar 50 Cubos de Magma", target: 50, reward: 4000 }
];

function assignRandomClanQuest(clan) {
  const template = QUEST_TEMPLATES[Math.floor(Math.random() * QUEST_TEMPLATES.length)];
  clan.quest = {
    id: template.id,
    description: template.description,
    progress: 0,
    target: template.target,
    reward: template.reward,
    active: true
  };
}

function announceClanQuestProgress(clan, progress, target) {
  const percent = Math.floor((progress / target) * 100);
  const oldPercent = Math.floor(((progress - 1) / target) * 100);
  
  // Anunciar en hitos de 25%, 50%, 75%, 90% o en los últimos 5 bloques/enemigos
  const isMilestone = (percent !== oldPercent && (percent === 25 || percent === 50 || percent === 75 || percent === 90)) || (target - progress <= 5);
  
  if (isMilestone) {
    const msg = `§b§l[§3Clanes§b§l]§r §a¡Progreso cooperativo! Misión: §e"${clan.quest.description}"§a progresando §e${progress}/${target} §7(${percent}%)§a.`;
    const membersLower = clan.members.map(m => m.toLowerCase());
    world.getAllPlayers().forEach(p => {
      if (p.isValid && membersLower.includes(p.name.toLowerCase())) {
        p.sendMessage(msg);
      }
    });
  }
}

function completeClanQuest(clanKey, clan, triggeringPlayer = null) {
  const reward = clan.quest.reward;
  let emissionReservation = null;
  if (triggeringPlayer && reward > 0) {
    emissionReservation = reserveEmission(triggeringPlayer, reward, "clan_quest");
  }
  const credited = (emissionReservation || !triggeringPlayer) ? reward : 0;
  if (credited > 0) {
    clan.balance = (clan.balance ?? 0) + credited;
  }

  const msg = credited > 0
    ? `§b§l[§3Clanes§b§l]§r §a¡Misión cooperativa completada! §e"${clan.quest.description}"§a finalizada. Se han depositado §e$${credited}§a en el banco del clan.`
    : `§b§l[§3Clanes§b§l]§r §eMisión cooperativa §f"${clan.quest.description}"§e finalizada, pero se alcanzó el límite diario de emisión.`;
  
  // Asignar nueva misión inmediatamente
  assignRandomClanQuest(clan);
  
  const db = loadClansData();
  db[clanKey] = clan;
  if (!saveClansData(db) && emissionReservation && triggeringPlayer) {
    rollbackEmission(triggeringPlayer, emissionReservation);
  }

  // Enviar mensaje a todos los miembros online
  const membersLower = clan.members.map(m => m.toLowerCase());
  world.getAllPlayers().forEach(p => {
    if (p.isValid && membersLower.includes(p.name.toLowerCase())) {
      p.sendMessage(msg);
    }
  });
}

async function handleClanCommand(player, command, args) {
  const db = loadClansData();
  const playerClanKey = getPlayerClan(player);
  
  if (playerClanKey && db[playerClanKey]) {
    const clan = db[playerClanKey];
    let updated = false;
    if (clan.balance === undefined) {
      clan.balance = 0;
      updated = true;
    }
    if (!clan.quest) {
      assignRandomClanQuest(clan);
      updated = true;
    }
    if (updated) {
      db[playerClanKey] = clan;
      saveClansData(db);
    }
  }
  
  if (command === "c") {
    const chatMsg = args.slice(1).join(" ").trim();
    if (!playerClanKey || !db[playerClanKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo perteneces a ningún clan.");
      return;
    }
    if (!chatMsg) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cUso: /s:c <mensaje>");
      return;
    }
    sendClanMessage(player, db[playerClanKey], chatMsg);
    return;
  }
  
  let sub = args[1] ? args[1].toLowerCase() : "ayuda";
  if (sub === 'help') sub = "ayuda";
  if (sub === 'create') sub = "crear";
  if (sub === 'invite') sub = "invitar";
  if (sub === 'join') sub = "unirse";
  if (sub === 'leave') sub = "salir";
  if (sub === 'kick') sub = "expulsar";
  if (sub === 'list') sub = "lista";
  if (sub === 'promote') sub = "promover";
  if (sub === 'disband') sub = "disolver";
  if (sub === 'deposit') sub = "depositar";
  if (sub === 'withdraw') sub = "retirar";
  if (sub === 'quest') sub = "mision";
  if (sub === 'level') sub = "nivel";
  if (sub === 'upgrade') sub = "mejorar";

  
  if (sub === "nivel") {
    if (!playerClanKey || !db[playerClanKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo perteneces a ningún clan.");
      return;
    }
    showClanLevelInfo(player, db[playerClanKey]);
    return;
  }

  if (sub === "mejorar") {
    if (!playerClanKey || !db[playerClanKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo perteneces a ningún clan.");
      return;
    }
    handleClanUpgrade(player, db[playerClanKey], playerClanKey);
    return;
  }

  if (sub === "ayuda") { // if (sub === "help")
    player.sendMessage("§b§l[§3Clanes§b§l]§r §eClanes comunitarios y cooperativos:");
    player.sendMessage("§7/s:clan crear <nombre> §8- Crea un nuevo clan.");
    player.sendMessage("§7/s:clan invitar <jugador> §8- Invita a un jugador a tu clan.");
    player.sendMessage("§7/s:clan unirse <nombre> §8- Acepta invitación y únete.");
    player.sendMessage("§7/s:clan salir §8- Sal del clan actual.");
    player.sendMessage("§7/s:clan expulsar <jugador> §8- Expulsa a un miembro.");
    player.sendMessage("§7/s:clan info [nombre] §8- Muestra información del clan.");
    player.sendMessage("§7/s:clan lista §8- Muestra los clanes del servidor.");
    player.sendMessage("§7/s:clan promover <jugador> §8- Transfiere el liderazgo.");
    player.sendMessage("§7/s:clan disolver §8- Disuelve tu clan.");
    player.sendMessage("§7/s:clan depositar <cantidad> §8- Deposita dinero al banco del clan.");
    player.sendMessage("§7/s:clan retirar <cantidad> §8- Retira dinero del banco (Líder).");
    player.sendMessage("§7/s:clan mision §8- Muestra la misión cooperativa activa.");
    player.sendMessage("§7/s:clan nivel §8- Consulta el nivel y ventajas de tu clan.");
    player.sendMessage("§7/s:clan mejorar §8- Sube de nivel tu clan con dinero del banco.");
    player.sendMessage("§7/s:clan chat <mensaje> §8- Envía mensaje al chat de clan.");
    player.sendMessage("§7/s:c <mensaje> §8- Atajo para chat de clan.");
    player.sendMessage("§aEl fuego amigo está desactivado permanentemente entre compañeros de clan.");
    return;
  }
  
  if (sub === "crear") { // if (sub === "create")
    const name = args.slice(2).join(" ").replace(/^["']|["']$/g, "").trim();
    const key = name.toLowerCase().replace(/\s+/g, "_");
    
    if (!name) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cUso: /s:clan create <nombre>");
      return;
    }
    
    const isValidName = /^[A-Za-z0-9 _.-áéíóúÁÉÍÓÚñÑ]{2,20}$/.test(name);
    if (!isValidName) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNombre de clan inválido. Usa letras, números, guiones o espacios (2-20 caracteres).");
      return;
    }
    
    if (isForbiddenClanName(name)) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cEl nombre de ese clan está prohibido por contener términos reservados o inapropiados.");
      return;
    }
    
    if (playerClanKey) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cYa perteneces a un clan. Debes salir primero.");
      return;
    }
    
    if (db[key]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cYa existe un clan con ese nombre.");
      return;
    }
    
    // Crear clan
    db[key] = {
      name: name,
      color: CLAN_COLORS[Math.floor(Math.random() * CLAN_COLORS.length)],
      owner: player.name,
      members: [player.name],
      pvpDisabled: true,
      balance: 0
    };
    assignRandomClanQuest(db[key]);
    
    saveClansData(db);
    setPlayerClan(player, key);
    
    world.sendMessage(`§b§l[§3Clanes§b§l]§r §a¡El jugador §b${player.name} §acreó el clan §e${name}§a!`);
    return;
  }
  
  if (sub === "invitar") { // if (sub === "invite")
    const targetName = args.slice(2).join(" ").replace(/^["']|["']$/g, "").trim();
    if (!playerClanKey || !db[playerClanKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo perteneces a ningún clan.");
      return;
    }
    const clan = db[playerClanKey];
    if (clan.owner !== player.name) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cSolo el líder del clan puede invitar jugadores.");
      return;
    }
    const maxMembers = CLAN_LEVEL_CONFIG[getClanLevel(clan)].maxMembers;
    if ((clan.members?.length || 0) >= maxMembers) {
      player.sendMessage(`§b§l[§3Clanes§b§l]§r §cTu clan alcanzó el límite de ${maxMembers} miembros para su nivel actual. Mejora el clan con /s:clan mejorar.`);
      return;
    }
    if (!targetName) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cUso: /s:clan invite <jugador>");
      return;
    }
    
    const target = world.getAllPlayers().find(p => p.name.toLowerCase() === targetName.toLowerCase());
    if (!target) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cJugador no encontrado online.");
      return;
    }
    if (target.name === player.name) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo puedes invitarte a ti mismo.");
      return;
    }
    if (getPlayerClan(target)) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cEse jugador ya pertenece a un clan.");
      return;
    }
    
    // Guardar invitación en el jugador destino
    globalThis.__sqlite_set_prop_v2__("clans_addon", target, "clan_invite", playerClanKey);
    
    player.sendMessage(`§b§l[§3Clanes§b§l]§r §aInvitación enviada correctamente a §b${target.name}§a.`);
    target.sendMessage(`§b§l[§3Clanes§b§l]§r §eHas sido invitado a unirte al clan §6${clan.name}§e.\n§7Escribe §a/s:clan join ${clan.name} §7para aceptar la invitación.`);
    return;
  }
  
  if (sub === "unirse") {
    const inputClanName = args.slice(2).join(" ").replace(/^["']|["']$/g, "").trim();
    if (!inputClanName) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cUso: /s:clan join <nombre_del_clan>");
      return;
    }
    
    const inviteKey = globalThis.__sqlite_get_prop_v2__("clans_addon", player, "clan_invite");
    if (!inviteKey || !db[inviteKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo tienes invitaciones pendientes de ningún clan.");
      return;
    }
    
    const clan = db[inviteKey];
    if (normalizeClanName(clan.name) !== normalizeClanName(inputClanName)) {
      player.sendMessage(`§b§l[§3Clanes§b§l]§r §cLa invitación pendiente no corresponde al clan §e${inputClanName}§c.`);
      return;
    }
    
    if (playerClanKey) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cYa perteneces a un clan.");
      return;
    }
    const maxMembers = CLAN_LEVEL_CONFIG[getClanLevel(clan)].maxMembers;
    if ((clan.members?.length || 0) >= maxMembers) {
      player.sendMessage(`§b§l[§3Clanes§b§l]§r §cEl clan §e${clan.name}§c ya alcanzó el límite de ${maxMembers} miembros para su nivel actual.`);
      return;
    }
    
    // Unirse
    clan.members.push(player.name);
    db[inviteKey] = clan;
    saveClansData(db);
    
    setPlayerClan(player, inviteKey);
    globalThis.__sqlite_set_prop_v2__("clans_addon", player, "clan_invite", "");
    
    world.sendMessage(`§b§l[§3Clanes§b§l]§r §e${player.name} §ase unió al clan §e${clan.name}§a.`);
    return;
  }
  
  if (sub === "salir") {
    if (!playerClanKey || !db[playerClanKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo perteneces a ningún clan.");
      return;
    }
    const clan = db[playerClanKey];
    if (clan.owner === player.name) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cEres el líder. Debes promover a otro miembro (/s:clan promote) o disolver el clan (/s:clan disband) primero.");
      return;
    }
    
    clan.members = clan.members.filter(m => m !== player.name);
    db[playerClanKey] = clan;
    saveClansData(db);
    
    setPlayerClan(player, "");
    world.sendMessage(`§b§l[§3Clanes§b§l]§r §e${player.name} §csalió del clan §e${clan.name}§c.`);
    return;
  }
  
  if (sub === "expulsar") {
    const targetName = args.slice(2).join(" ").replace(/^["']|["']$/g, "").trim();
    if (!playerClanKey || !db[playerClanKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo perteneces a ningún clan.");
      return;
    }
    const clan = db[playerClanKey];
    if (clan.owner !== player.name) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cSolo el líder puede expulsar miembros.");
      return;
    }
    if (!targetName) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cUso: /s:clan kick <jugador>");
      return;
    }
    
    const isMember = clan.members.some(m => m.toLowerCase() === targetName.toLowerCase());
    if (!isMember) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cEse jugador no pertenece a tu clan.");
      return;
    }
    if (player.name.toLowerCase() === targetName.toLowerCase()) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo puedes expulsarte a ti mismo. Usa /s:clan leave o /s:clan disband.");
      return;
    }
    
    // Remover
    const resolvedName = clan.members.find(m => m.toLowerCase() === targetName.toLowerCase());
    clan.members = clan.members.filter(m => m.toLowerCase() !== targetName.toLowerCase());
    db[playerClanKey] = clan;
    saveClansData(db);
    
    // Si está online, le quitamos el tag inmediatamente
    const targetPlayer = world.getAllPlayers().find(p => p.name.toLowerCase() === targetName.toLowerCase());
    if (targetPlayer) {
      setPlayerClan(targetPlayer, "");
      targetPlayer.sendMessage(`§b§l[§3Clanes§b§l]§r §cHas sido expulsado del clan §e${clan.name}§c.`);
    }
    
    world.sendMessage(`§b§l[§3Clanes§b§l]§r §e${resolvedName} §cfue expulsado del clan §e${clan.name}§c.`);
    return;
  }
  
  if (sub === "info") {
    let targetClanKey = playerClanKey;
    const searchClanName = args.slice(2).join(" ").trim();
    
    if (searchClanName) {
      // Buscar key del clan por nombre
      const foundKey = Object.keys(db).find(k => db[k].name.toLowerCase() === searchClanName.toLowerCase());
      if (!foundKey) {
        player.sendMessage("§b§l[§3Clanes§b§l]§r §cClan no encontrado.");
        return;
      }
      targetClanKey = foundKey;
    }
    
    if (!targetClanKey || !db[targetClanKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo perteneces a ningún clan o no indicaste un nombre válido.");
      return;
    }
    
    const clan = db[targetClanKey];
    const colorCode = BEDROCK_COLOR_CODES[clan.color] || "§6";
    
    player.sendMessage(`§b§l[§3Clanes§b§l]§r ${colorCode}§l${clan.name}§r`);
    player.sendMessage(`§7Líder: §f${clan.owner}`);
    player.sendMessage(`§7Banco: §a$${clan.balance ?? 0}`);
    player.sendMessage(`§7Miembros: §f${clan.members.join(", ")}`);
    player.sendMessage("§7Convivencia: §aPacífica §7(sin fuego amigo entre compañeros)");
    return;
  }
  
  if (sub === "lista") {
    const list = Object.values(db);
    if (list.length === 0) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §7No hay clanes registrados todavía.");
      return;
    }
    
    player.sendMessage("§b§l[§3Clanes§b§l]§r §eLista de clanes:");
    list.forEach(c => {
      const colorCode = BEDROCK_COLOR_CODES[c.color] || "§6";
      player.sendMessage(`§7- ${colorCode}${c.name} §7(Miembros: ${c.members.length})`);
    });
    return;
  }
  
  if (sub === "promover") {
    const targetName = args.slice(2).join(" ").replace(/^["']|["']$/g, "").trim();
    if (!playerClanKey || !db[playerClanKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo perteneces a ningún clan.");
      return;
    }
    const clan = db[playerClanKey];
    if (clan.owner !== player.name) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cSolo el líder del clan puede transferir el liderazgo.");
      return;
    }
    if (!targetName) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cUso: /s:clan promote <miembro>");
      return;
    }
    
    const isMember = clan.members.some(m => m.toLowerCase() === targetName.toLowerCase());
    if (!isMember) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cEl jugador debe pertenecer a tu clan.");
      return;
    }
    if (player.name.toLowerCase() === targetName.toLowerCase()) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cYa eres el líder.");
      return;
    }
    
    const resolvedName = clan.members.find(m => m.toLowerCase() === targetName.toLowerCase());
    clan.owner = resolvedName;
    db[playerClanKey] = clan;
    saveClansData(db);
    
    world.sendMessage(`§b§l[§3Clanes§b§l]§r §a¡§b${resolvedName} §aes el nuevo líder del clan §e${clan.name}§a!`);
    return;
  }
  
  if (sub === "disolver") {
    if (!playerClanKey || !db[playerClanKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo perteneces a ningún clan.");
      return;
    }
    const clan = db[playerClanKey];
    if (clan.owner !== player.name) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cSolo el líder del clan puede disolverlo.");
      return;
    }
    
    // Quitar tags a todos los miembros online inmediatamente
    world.getAllPlayers().forEach(p => {
      if (getPlayerClan(p) === playerClanKey) {
        setPlayerClan(p, "");
        p.sendMessage(`§b§l[§3Clanes§b§l]§r §cTu clan §e${clan.name} §cha sido disuelto por el líder.`);
      }
    });
    
    delete db[playerClanKey];
    saveClansData(db);
    
    world.sendMessage(`§b§l[§3Clanes§b§l]§r §cEl clan §e${clan.name} §cha sido disuelto.`);
    return;
  }
  
  if (sub === "chat") {
    const chatMsg = args.slice(2).join(" ").trim();
    if (!playerClanKey || !db[playerClanKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo perteneces a ningún clan.");
      return;
    }
    if (!chatMsg) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cUso: /s:clan chat <mensaje>");
      return;
    }
    sendClanMessage(player, db[playerClanKey], chatMsg);
    return;
  }

  if (sub === "depositar") {
    const amountArg = args[2];
    const amount = Math.floor(Number(amountArg) || 0);
    if (!playerClanKey || !db[playerClanKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo perteneces a ningún clan.");
      return;
    }
    if (!amountArg || isNaN(amount) || amount <= 0) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cUso: /s:clan depositar <cantidad>");
      return;
    }

    const moneyObj = getMoneyObjective();
    if (!moneyObj) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cEl sistema de economía no está disponible.");
      return;
    }
    const currentScore = moneyObj.getScore(player) ?? 0;
    if (currentScore < amount) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo tienes suficiente dinero.");
      return;
    }

    if (addBalance(player, -amount)) {
      const clan = db[playerClanKey];
      clan.balance = (clan.balance ?? 0) + amount;
      db[playerClanKey] = clan;
      saveClansData(db);
      
      player.sendMessage(`§b§l[§3Clanes§b§l]§r §aHas depositado §e$${amount}§a en el banco de tu clan.`);
      const formatted = `§b§l[§3Clanes§b§l]§r §e${player.name} §7depositó §a$${amount} §7en el banco del clan (Saldo total: §e$${clan.balance}§7).`;
      const membersLower = clan.members.map(m => m.toLowerCase());
      world.getAllPlayers().forEach(p => {
        if (p.isValid && membersLower.includes(p.name.toLowerCase())) {
          p.sendMessage(formatted);
        }
      });
    } else {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cError al realizar la transacción.");
    }
    return;
  }

  if (sub === "retirar") {
    const amountArg = args[2];
    const amount = Math.floor(Number(amountArg) || 0);
    if (!playerClanKey || !db[playerClanKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo perteneces a ningún clan.");
      return;
    }
    const clan = db[playerClanKey];
    if (clan.owner !== player.name) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cSolo el líder del clan puede retirar dinero.");
      return;
    }
    if (!amountArg || isNaN(amount) || amount <= 0) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cUso: /s:clan retirar <cantidad>");
      return;
    }

    if ((clan.balance ?? 0) < amount) {
      player.sendMessage(`§b§l[§3Clanes§b§l]§r §cEl clan no tiene suficiente dinero. Saldo actual: §e$${clan.balance ?? 0}§c.`);
      return;
    }

    const previousBalance = clan.balance ?? 0;
    clan.balance = previousBalance - amount;
    db[playerClanKey] = clan;
    if (!saveClansData(db)) {
      clan.balance = previousBalance;
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo se pudo actualizar el saldo del clan. Intenta de nuevo.");
      return;
    }

    if (addBalance(player, amount)) {
      player.sendMessage(`§b§l[§3Clanes§b§l]§r §aHas retirado §e$${amount}§a del banco de tu clan.`);
      const formatted = `§b§l[§3Clanes§b§l]§r §e${player.name} §7retiró §c$${amount} §7del banco del clan (Saldo total: §e$${clan.balance}§7).`;
      const membersLower = clan.members.map(m => m.toLowerCase());
      world.getAllPlayers().forEach(p => {
        if (p.isValid && membersLower.includes(p.name.toLowerCase())) {
          p.sendMessage(formatted);
        }
      });
    } else {
      clan.balance = previousBalance;
      db[playerClanKey] = clan;
      saveClansData(db);
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cError al realizar la transacción. El saldo del clan fue restaurado.");
    }
    return;
  }

  if (sub === "mision") {
    if (!playerClanKey || !db[playerClanKey]) {
      player.sendMessage("§b§l[§3Clanes§b§l]§r §cNo perteneces a ningún clan.");
      return;
    }
    const clan = db[playerClanKey];
    if (!clan.quest) {
      assignRandomClanQuest(clan);
      db[playerClanKey] = clan;
      saveClansData(db);
    }
    player.sendMessage(`§b§l[§3Clanes§b§l]§r §eMisión Cooperativa Activa:`);
    player.sendMessage(`§7Descripción: §f${clan.quest.description}`);
    player.sendMessage(`§7Progreso: §e${clan.quest.progress} / ${clan.quest.target}`);
    player.sendMessage(`§7Recompensa: §a$${clan.quest.reward} (al banco del clan)`);
    return;
  }
  
  if (sub === "disable" || sub === "enable" || sub === "pvp" || sub === "activar" || sub === "desactivar") { // if (sub === "disable" || sub === "enable" || sub === "pvp")
    player.sendMessage("§b§l[§3Clanes§b§l]§r §eEl fuego amigo no puede activarse: los clanes son cooperativos.");
    return;
  }
}

function sendClanMessage(sender, clan, message) {
  const colorCode = BEDROCK_COLOR_CODES[clan.color] || "§6";
  const formatted = `${colorCode}[Clan ${clan.name}] §f${sender.name}: ${message}`;
  
  world.getAllPlayers().forEach(p => {
    if (clan.members.includes(p.name)) {
      p.sendMessage(formatted);
    }
  });
}

// Política de clanes: el fuego amigo nunca se habilita desde este addon.
try {
  if (world.beforeEvents && world.beforeEvents.entityHurt && typeof world.beforeEvents.entityHurt.subscribe === "function") {
    world.beforeEvents.entityHurt.subscribe((event) => {
      const victim = event.hurtEntity;
      const attacker = getDamageSourcePlayer(event.damageSource) || event.damageSource.damagingEntity;
      if (victim && attacker && victim.typeId === "minecraft:player" && attacker.typeId === "minecraft:player") {
        const clanKeyVictim = globalThis.__sqlite_get_prop_v2__("clans_addon", victim, "clan_key");
        const clanKeyAttacker = globalThis.__sqlite_get_prop_v2__("clans_addon", attacker, "clan_key");
        if (clanKeyVictim && clanKeyVictim === clanKeyAttacker) {
          if (!CLAN_FRIENDLY_FIRE_ALLOWED) {
            event.cancel = true;
          }
        }
      }
    });
  }
} catch (error) { ErrorReporter.report(error, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });
  console.warn(`[Clans Addon] Error registrando entityHurt: ${error}`);
}

const TITLE_COLORS = {
  "Cazador": "§a",
  "Aventurero": "§b",
  "Guerrero": "§e",
  "VIP": "§d",
  "Millonario": "§6",
  "Rey": "§c"
};
const lastRenderedNameTags = new Map();

// Bucle para actualizar la barra de salud sobre la cabeza de los jugadores (respetando clanes)
system.runInterval(() => {
  try {
    const db = loadClansData();
    for (const player of world.getAllPlayers()) {
      const healthComp = player.getComponent("minecraft:health");
      if (!healthComp) continue;

      const current = healthComp.currentValue;
      const max = healthComp.effectiveMax;

      // Color del corazón según la cantidad de vida
      let heartColor = "§c"; // rojo si tiene poca vida
      if (current / max > 0.6) {
        heartColor = "§a"; // verde si tiene buena vida
      } else if (current / max > 0.25) {
        heartColor = "§e"; // amarillo si está herido medio
      }

      const heartBar = `${heartColor}❤ §7${Math.round(current)}/${Math.round(max)}`;
      
      const title = globalThis.__sqlite_get_prop_v2__("ranks_addon", player, "equipped_title") || "";
      let titlePrefix = "";
      if (title) {
        const titleColor = TITLE_COLORS[title] || "§7";
        titlePrefix = `${titleColor}[${title}] §r`;
      }
      const specialLabelPrefix = getSpecialLabelPrefix(player);
      const badgePrefix = getBadgePrefix(player);

      const clanKey = globalThis.__sqlite_get_prop_v2__("clans_addon", player, "clan_key");
      let clanPrefix = "";
      if (clanKey && db[clanKey]) {
        const clan = db[clanKey];
        if (clan.members.includes(player.name)) {
          const colorCode = BEDROCK_COLOR_CODES[clan.color] || "§6";
          clanPrefix = `${colorCode}[${clan.name}] §r`;
        } else {
          // Player was kicked
          globalThis.__sqlite_set_prop_v2__("clans_addon", player, "clan_key", "");
          updateClanTags(player, "", "");
        }
      } else if (clanKey) {
        // Clan was disbanded
        globalThis.__sqlite_set_prop_v2__("clans_addon", player, "clan_key", "");
        updateClanTags(player, "", "");
      }

      const rolePrefix = getFcxAdminRolePrefix(player);

      // Actualizar el nametag del jugador
      const nextNameTag = `${titlePrefix}${specialLabelPrefix}${badgePrefix}${clanPrefix}${rolePrefix}${player.name}\n${heartBar}`;
      if (lastRenderedNameTags.get(player.id) !== nextNameTag) {
        player.nameTag = nextNameTag;
        lastRenderedNameTags.set(player.id, nextNameTag);
      }
    }
  } catch (err) { ErrorReporter.report(err, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });
    // Silenciar errores en ejecución periódica
  }
}, 40); // Cada 2 segundos; evita reescrituras redundantes


try {
  world.afterEvents.playerLeave.subscribe((event) => {
    lastRenderedNameTags.delete(event.playerId);
  });
} catch (e) { ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "try-catch", category: "runtime" });}

// Anti-farm de banco: un jugador no debe poder colocar y romper el mismo bloque
// para progresar misiones cooperativas e inflar la tesorería del clan. Se registran
// los bloques colocados por jugadores (buffer acotado en RAM) y se descartan al
// romperse, de modo que solo la minería de recursos naturales cuenta para la misión.
const PLACED_BLOCK_TRACKER_LIMIT = 4096;
const placedBlockTracker = new Map();

function blockPositionKey(dimensionId, block) {
  return `${dimensionId}:${Math.floor(block.x)}:${Math.floor(block.y)}:${Math.floor(block.z)}`;
}

function trackPlacedBlock(dimensionId, block) {
  const key = blockPositionKey(dimensionId, block);
  if (placedBlockTracker.has(key)) placedBlockTracker.delete(key);
  placedBlockTracker.set(key, Date.now());
  while (placedBlockTracker.size > PLACED_BLOCK_TRACKER_LIMIT) {
    placedBlockTracker.delete(placedBlockTracker.keys().next().value);
  }
}

function consumePlacedBlock(dimensionId, block) {
  const key = blockPositionKey(dimensionId, block);
  if (!placedBlockTracker.has(key)) return false;
  placedBlockTracker.delete(key);
  return true;
}

try {
  world.afterEvents.playerPlaceBlock.subscribe((event) => {
    try {
      const block = event.block;
      if (!block) return;
      const dimensionId = event.dimension?.id || block.dimension?.id || event.player?.dimension?.id;
      if (!dimensionId) return;
      trackPlacedBlock(dimensionId, block);
    } catch (e) {
      ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "quest_place_block", category: "runtime" });
    }
  });
} catch (e) {
  console.warn("[Clans Addon] Error al registrar playerPlaceBlock para anti-farm: " + e);
}

// Progresar misiones de clan al romper bloques
try {
  world.afterEvents.playerBreakBlock.subscribe((event) => {
    try {
      const player = event.player;
      if (!player) return;
      const clanKey = getPlayerClan(player);
      if (!clanKey) return;

      const db = loadClansData();
      const clan = db[clanKey];
      if (!clan || !clan.quest || !clan.quest.active) return;

      const dimensionId = event.dimension?.id || event.block?.dimension?.id || player.dimension?.id;
      if (event.block && dimensionId && consumePlacedBlock(dimensionId, event.block)) {
        return; // Bloque colocado por un jugador: no progresa la misión (anti-farm).
      }

      const blockTypeId = event.brokenBlockPermutation.type.id;
      let progressed = false;

      if (clan.quest.id === "mine_iron" && (blockTypeId === "minecraft:iron_ore" || blockTypeId === "minecraft:deepslate_iron_ore")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "mine_coal" && (blockTypeId === "minecraft:coal_ore" || blockTypeId === "minecraft:deepslate_coal_ore")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "mine_diamond" && (blockTypeId === "minecraft:diamond_ore" || blockTypeId === "minecraft:deepslate_diamond_ore")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "mine_gold" && (blockTypeId === "minecraft:gold_ore" || blockTypeId === "minecraft:deepslate_gold_ore" || blockTypeId === "minecraft:nether_gold_ore")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "mine_redstone" && (blockTypeId === "minecraft:redstone_ore" || blockTypeId === "minecraft:deepslate_redstone_ore" || blockTypeId === "minecraft:lit_redstone_ore" || blockTypeId === "minecraft:deepslate_lit_redstone_ore")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "mine_copper" && (blockTypeId === "minecraft:copper_ore" || blockTypeId === "minecraft:deepslate_copper_ore")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "mine_lapis" && (blockTypeId === "minecraft:lapis_ore" || blockTypeId === "minecraft:deepslate_lapis_ore")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "mine_quartz" && (blockTypeId === "minecraft:quartz_ore" || blockTypeId === "minecraft:nether_quartz_ore")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "mine_debris" && blockTypeId === "minecraft:ancient_debris") {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "mine_emerald" && (blockTypeId === "minecraft:emerald_ore" || blockTypeId === "minecraft:deepslate_emerald_ore")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "chop_wood" && (blockTypeId.endsWith("_log") || blockTypeId.endsWith("_wood") || blockTypeId === "minecraft:log" || blockTypeId === "minecraft:log2")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "mine_obsidian" && (blockTypeId === "minecraft:obsidian" || blockTypeId === "minecraft:crying_obsidian")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "mine_glowstone" && blockTypeId === "minecraft:glowstone") {
        clan.quest.progress++;
        progressed = true;
      }

      if (progressed) {
        if (clan.quest.progress >= clan.quest.target) {
          completeClanQuest(clanKey, clan, player);
        } else {
          db[clanKey] = clan;
          saveClansData(db, { defer: true });
          announceClanQuestProgress(clan, clan.quest.progress, clan.quest.target);
        }
      }
    } catch (e) {
      ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "quest_break_block", category: "runtime" });
    }
  });
} catch (e) {
  console.warn("[Clans Addon] Error al registrar playerBreakBlock para misiones: " + e);
}

// Progresar misiones de clan al derrotar mobs
try {
  world.afterEvents.entityDie.subscribe((event) => {
    try {
      const deadEntity = event.deadEntity;
      const damageSource = event.damageSource;
      if (!deadEntity || !damageSource) return;
      const killer = damageSource.damagingEntity;
      if (!killer || killer.typeId !== "minecraft:player") return;

      const clanKey = getPlayerClan(killer);
      if (!clanKey) return;

      const db = loadClansData();
      const clan = db[clanKey];
      if (!clan || !clan.quest || !clan.quest.active) return;

      let progressed = false;
      const typeId = deadEntity.typeId;

      if (clan.quest.id === "kill_zombies" && (typeId === "minecraft:zombie" || typeId === "minecraft:husk" || typeId === "minecraft:drowned")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "kill_skeletons" && (typeId === "minecraft:skeleton" || typeId === "minecraft:stray")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "kill_creepers" && typeId === "minecraft:creeper") {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "kill_endermen" && typeId === "minecraft:enderman") {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "kill_spiders" && (typeId === "minecraft:spider" || typeId === "minecraft:cave_spider")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "kill_witches" && typeId === "minecraft:witch") {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "kill_blazes" && typeId === "minecraft:blaze") {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "kill_ghasts" && typeId === "minecraft:ghast") {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "kill_slimes" && typeId === "minecraft:slime") {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "kill_phantoms" && typeId === "minecraft:phantom") {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "kill_piglins" && (typeId === "minecraft:piglin" || typeId === "minecraft:piglin_brute" || typeId === "minecraft:zombified_piglin")) {
        clan.quest.progress++;
        progressed = true;
      } else if (clan.quest.id === "kill_magmacubes" && typeId === "minecraft:magma_cube") {
        clan.quest.progress++;
        progressed = true;
      }

      if (progressed) {
        if (clan.quest.progress >= clan.quest.target) {
          completeClanQuest(clanKey, clan, killer);
        } else {
          db[clanKey] = clan;
          saveClansData(db, { defer: true });
          announceClanQuestProgress(clan, clan.quest.progress, clan.quest.target);
        }
      }
    } catch (e) {
      ErrorReporter.report(e, { addonId: "clans_addon", moduleId: "main.js", operation: "quest_entity_die", category: "runtime" });
    }
  });
} catch (e) {
  console.warn("[Clans Addon] Error al registrar entityDie para misiones: " + e);
}
