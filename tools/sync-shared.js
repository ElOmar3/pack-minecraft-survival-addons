#!/usr/bin/env node
/**
 * ==============================================================================
 * SYNC-SHARED — PARIDAD DEL PUENTE SQLITE V3 EN LOS 26 BEHAVIOR PACKS
 * ==============================================================================
 * Reemplaza el bloque compartido entre los marcadores:
 *   // === PERSISTENCIA SQLITE PUENTE V3 (SEGURO PARA /reload) ===
 *   // === FIN PERSISTENCIA SQLITE PUENTE V3 ===
 * por la versión canónica (guard de sourceEntity, lector tolerante, versionado
 * de escrituras, gating de sync_complete con modo degradado) y aplica el codemod
 * JSON.parse(String(EXPR)) -> globalThis.__sqlite_read_json_v3__(EXPR).
 *
 * También centraliza ErrorReporter.js: todos los packs que lo incluyen reciben
 * el reportero canónico ligero (sin telemetría [SOFTFIX_COLLECTOR_V1]).
 *
 * Uso:
 *   node tools/sync-shared.js           # aplica cambios
 *   node tools/sync-shared.js --check   # solo reporta divergencias (CI)
 * ==============================================================================
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PACKS_DIR = path.join(ROOT, "behavior_packs");
const START = "// === PERSISTENCIA SQLITE PUENTE V3 (SEGURO PARA /reload) ===";
const END = "// === FIN PERSISTENCIA SQLITE PUENTE V3 ===";
const CHECK_ONLY = process.argv.includes("--check");

const TEMPLATE = `// === PERSISTENCIA SQLITE PUENTE V3 (SEGURO PARA /reload) ===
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
    const compositeKey = addonKey + "\\u0000" + ownerKey + "\\u0000" + String(key);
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
    const compositeKey = addonKey + "\\u0000" + ownerKey + "\\u0000" + String(key);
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
    const rxKey = globalThis.__sqlite_owner_key_v2__(owner) + "\\u0000" + String(key);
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
globalThis.__sqlite_local_addons_v3__.add("__ADDON__");
globalThis.__sqlite_sync_complete_v2__.delete("__ADDON__");
globalThis.__sqlite_request_sync_v3__("__ADDON__", 0);
system.runTimeout(() => {
  // Si BDS descartó los stdin emitidos durante el arranque inicial, se re-solicita en vivo en tick 20.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("__ADDON__");
    if (state && !state.complete && !state.degraded && (!state.lastPacketAt || (Date.now() - state.lastPacketAt) >= 1500)) {
      globalThis.__sqlite_request_sync_v3__("__ADDON__", 1);
    }
  } catch (e) {}
}, 20);
system.runTimeout(() => {
  // Los relays V2 no entregaban una confirmación ordenada durante /reload.
  // Se solicita una sola reconciliación; con el relay V3 no hay segunda carga.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("__ADDON__");
    if (!state || (!state.complete && Number(state.protocol || 0) < 3)) globalThis.__sqlite_request_sync_v3__("__ADDON__", 2);
  } catch (e) {}
}, 120);
system.runTimeout(() => {
  // Sin demonio (mundo importado sin bridge) se opera en modo degradado tras ~10s: RAM es la fuente de verdad,
  // pero marcando escrituras unhydrated=true para que el demonio nunca permita vaciar la BD si llega tarde.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("__ADDON__");
    if (state && !state.complete) {
      state.degraded = true;
      globalThis.__sqlite_sync_complete_v2__.set("__ADDON__", Date.now());
      globalThis.__sqlite_flush_pending_v3__("__ADDON__", true);
    }
  } catch (e) {}
}, 200);
system.runTimeout(() => {
  // Reconciliación tardía por si BDS demoró >10s en habilitar el transporte de comandos.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("__ADDON__");
    if (state && !state.complete && !state.lastPacketAt) {
      try { console.warn("[SQLITE_REQUEST_SYNC] " + JSON.stringify({ addon: "__ADDON__", protocol: 3, attempt: 3 })); } catch (e) {}
    }
  } catch (e) {}
}, 400);
// === FIN PERSISTENCIA SQLITE PUENTE V3 ===`;

function renderBlock(addon) {
  return TEMPLATE.split("__ADDON__").join(addon);
}

// Reportero canónico: registro local en consola con deduplicación acotada.
// Sin outbox HTTP, sin UUID/HMAC y sin dependencia de @minecraft/server.
const ERROR_REPORTER_TEMPLATE = `// ErrorReporter.js — reportero local ligero, sin colector externo.
// La telemetría [SOFTFIX_COLLECTOR_V1] (outbox HTTP, UUID, HMAC) fue retirada:
// el colector no existe en este despliegue y sólo acumulaba memoria y trabajo.
// Los errores se registran en consola con deduplicación por fingerprint.

const DEDUP_WINDOW_MS = 60000;
const MAX_FINGERPRINTS = 200;
const recentFingerprints = new Map();

export class ErrorReporter {
    static report(error, context, severity = "error") {
        const message = error instanceof Error ? error.message : String(error);
        const stack = error instanceof Error ? error.stack : undefined;
        return this.reportMessage(severity, message, context, stack);
    }

    static reportMessage(severity, message, context, stack = undefined) {
        try {
            const safeContext = context && typeof context === "object" ? context : {};
            const text = String(message ?? "");
            const fingerprint = (safeContext.addonId || "?") + ":" + (safeContext.moduleId || "?") + ":" + (safeContext.operation || "?") + ":" + severity + ":" + text.slice(0, 100);
            const now = Date.now();
            const previous = recentFingerprints.get(fingerprint);
            if (previous !== undefined && now - previous < DEDUP_WINDOW_MS) return "suppressed";
            recentFingerprints.set(fingerprint, now);
            while (recentFingerprints.size > MAX_FINGERPRINTS) {
                recentFingerprints.delete(recentFingerprints.keys().next().value);
            }
            console.warn("[ERROR_REPORT_V1] " + JSON.stringify({
                severity,
                addonId: safeContext.addonId,
                moduleId: safeContext.moduleId,
                operation: safeContext.operation,
                category: safeContext.category,
                message: text.slice(0, 300),
                stack: stack ? String(stack).slice(0, 500) : undefined,
                timestamp: new Date(now).toISOString()
            }));
            return fingerprint;
        } catch (e) {
            return "report_failed";
        }
    }
}

export function safeEventHandler(context, handler) {
    return (event) => {
        try {
            const result = handler(event);
            if (result && typeof result.catch === "function") {
                result.catch((error) => {
                    ErrorReporter.report(error, context, "error");
                });
            }
        } catch (error) {
            ErrorReporter.report(error, context, "error");
        }
    };
}
`;

/**
 * Codemod: JSON.parse(String(EXPR)) -> globalThis.__sqlite_read_json_v3__(EXPR)
 * Escanea con profundidad de paréntesis y estado de comillas para hallar el
 * cierre exacto de String(...). No toca otros JSON.parse.
 */
function codemodReadJson(src) {
  const needle = "JSON.parse(String(";
  let out = "";
  let i = 0;
  let count = 0;
  for (;;) {
    const idx = src.indexOf(needle, i);
    if (idx === -1) { out += src.slice(i); break; }
    let j = idx + needle.length;
    let depth = 1;
    let quote = null;
    while (j < src.length && depth > 0) {
      const ch = src[j];
      if (quote) {
        if (ch === "\\") { j += 2; continue; }
        if (ch === quote) quote = null;
        j++;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") { quote = ch; j++; continue; }
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      j++;
    }
    if (depth === 0 && src[j] === ")") {
      const expr = src.slice(idx + needle.length, j - 1);
      out += src.slice(i, idx) + "globalThis.__sqlite_read_json_v3__(" + expr + ")";
      i = j + 1;
      count++;
    } else {
      out += src.slice(i, idx + needle.length);
      i = idx + needle.length;
    }
  }
  return { code: out, count };
}

function walkJs(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJs(p, out);
    else if (entry.name.endsWith(".js")) out.push(p);
  }
  return out;
}

function checkEcosystemRegistryParity() {
  const issues = [];
  const daemonPath = path.join(ROOT, "bridge", "sqlite-daemon.js");
  if (!fs.existsSync(daemonPath)) {
    issues.push("Falta bridge/sqlite-daemon.js");
    return { issues, bpCount: 0, rpCount: 0 };
  }
  const daemonSrc = fs.readFileSync(daemonPath, "utf8");
  const knownMatch = daemonSrc.match(/const KNOWN_ADDONS = new Set\(\[([\s\S]*?)\]\);/);
  const knownAddons = knownMatch
    ? new Set([...knownMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]))
    : new Set();

  const bpDirs = fs.readdirSync(PACKS_DIR).filter((d) =>
    fs.existsSync(path.join(PACKS_DIR, d, "manifest.json"))
  ).sort();
  const rpRoot = path.join(ROOT, "resource_packs");
  const rpDirs = fs.existsSync(rpRoot)
    ? fs.readdirSync(rpRoot).filter((d) => fs.existsSync(path.join(rpRoot, d, "manifest.json"))).sort()
    : [];

  for (const d of bpDirs) {
    if (!knownAddons.has(d)) {
      issues.push(`bridge/sqlite-daemon.js KNOWN_ADDONS no incluye '${d}'`);
    }
  }

  const worldBpPath = path.join(ROOT, "world_config", "world_behavior_packs.json");
  const worldRpPath = path.join(ROOT, "world_config", "world_resource_packs.json");
  const worldBp = JSON.parse(fs.readFileSync(worldBpPath, "utf8"));
  const worldRp = JSON.parse(fs.readFileSync(worldRpPath, "utf8"));

  if (worldBp.length !== bpDirs.length) {
    issues.push(`world_behavior_packs.json tiene ${worldBp.length} entradas vs ${bpDirs.length} packs en behavior_packs/`);
  }
  if (worldRp.length !== rpDirs.length) {
    issues.push(`world_resource_packs.json tiene ${worldRp.length} entradas vs ${rpDirs.length} packs en resource_packs/`);
  }

  for (const d of bpDirs) {
    const manifest = JSON.parse(fs.readFileSync(path.join(PACKS_DIR, d, "manifest.json"), "utf8"));
    const entry = worldBp.find((x) => x.pack_id === manifest.header.uuid);
    if (!entry) {
      issues.push(`world_behavior_packs.json no registra ${d} (${manifest.header.uuid})`);
    } else if (JSON.stringify(entry.version) !== JSON.stringify(manifest.header.version)) {
      issues.push(`world_behavior_packs.json versión desfasada para ${d}: ${JSON.stringify(entry.version)} != ${JSON.stringify(manifest.header.version)}`);
    }
  }
  for (const d of rpDirs) {
    const manifest = JSON.parse(fs.readFileSync(path.join(rpRoot, d, "manifest.json"), "utf8"));
    const entry = worldRp.find((x) => x.pack_id === manifest.header.uuid);
    if (!entry) {
      issues.push(`world_resource_packs.json no registra ${d} (${manifest.header.uuid})`);
    } else if (JSON.stringify(entry.version) !== JSON.stringify(manifest.header.version)) {
      issues.push(`world_resource_packs.json versión desfasada para ${d}: ${JSON.stringify(entry.version)} != ${JSON.stringify(manifest.header.version)}`);
    }
  }

  return { issues, bpCount: bpDirs.length, rpCount: rpDirs.length };
}

function main() {
  const packs = fs.readdirSync(PACKS_DIR).filter(d =>
    fs.existsSync(path.join(PACKS_DIR, d, "scripts", "main.js"))
  );
  let changedPacks = 0;
  let totalCodemods = 0;
  let reporterDrift = 0;
  let reporterTotal = 0;
  const errors = [];

  for (const pack of packs) {
    const mainPath = path.join(PACKS_DIR, pack, "scripts", "main.js");
    const src = fs.readFileSync(mainPath, "utf8");
    const s = src.indexOf(START);
    const e = src.indexOf(END);
    if (s === -1 || e === -1 || e < s) {
      errors.push(`${pack}: marcadores del puente no encontrados`);
      continue;
    }
    const block = src.slice(s, e + END.length);
    const nameMatch = block.match(/__sqlite_request_sync_v3__\("([^"]+)", 0\)/);
    if (!nameMatch) {
      errors.push(`${pack}: no se pudo derivar el nombre del addon`);
      continue;
    }
    if (nameMatch[1] !== pack) {
      errors.push(`${pack}: clave '${nameMatch[1]}' no coincide con el directorio`);
      continue;
    }
    const replaced = src.slice(0, s) + renderBlock(pack) + src.slice(e + END.length);
    const { code, count } = codemodReadJson(replaced);
    totalCodemods += count;
    if (code !== src) {
      changedPacks++;
      if (CHECK_ONLY) {
        console.log(`[DRIFT] ${pack} (bloque + ${count} lecturas)`);
      } else {
        fs.writeFileSync(mainPath, code);
        console.log(`[SYNC]  ${pack} (bloque canónico + ${count} lecturas tolerantes)`);
      }
    } else if (!CHECK_ONLY) {
      console.log(`[OK]    ${pack}`);
    }

    // Paridad del reportero de errores: sólo en packs que ya lo incluyen.
    const reporterPath = path.join(PACKS_DIR, pack, "scripts", "ErrorReporter.js");
    if (fs.existsSync(reporterPath)) {
      reporterTotal++;
      const current = fs.readFileSync(reporterPath, "utf8");
      if (current !== ERROR_REPORTER_TEMPLATE) {
        reporterDrift++;
        if (CHECK_ONLY) {
          console.log(`[DRIFT] ${pack}/ErrorReporter.js (reportero no canónico)`);
        } else {
          fs.writeFileSync(reporterPath, ERROR_REPORTER_TEMPLATE);
          console.log(`[SYNC]  ${pack}/ErrorReporter.js (reportero canónico)`);
        }
      }
    }
  }

  // Codemod en módulos auxiliares (p. ej. fcx_limited_admin) que leen del store.
  for (const file of walkJs(PACKS_DIR)) {
    if (path.basename(file) === "main.js") continue;
    const src = fs.readFileSync(file, "utf8");
    if (src.includes(START)) {
      errors.push(`${path.relative(ROOT, file)}: bloque puente fuera de main.js (revisar manualmente)`);
      continue;
    }
    const { code, count } = codemodReadJson(src);
    if (count === 0) continue;
    totalCodemods += count;
    const rel = path.relative(ROOT, file);
    if (CHECK_ONLY) {
      if (code !== src) { console.log(`[DRIFT] ${rel} (${count} lecturas)`); changedPacks++; }
    } else {
      fs.writeFileSync(file, code);
      console.log(`[SYNC]  ${rel} (${count} lecturas tolerantes)`);
    }
  }

  const regCheck = checkEcosystemRegistryParity();

  if (CHECK_ONLY) {
    const drift = changedPacks > 0 || reporterDrift > 0 || regCheck.issues.length > 0;
    if (regCheck.issues.length > 0) {
      console.error("\nDESAJUSTES DE REGISTRO (KNOWN_ADDONS / world_config):");
      for (const iss of regCheck.issues) console.error("  - " + iss);
    }
    console.log(drift
      ? `\nParidad rota: ${changedPacks} packs, ${reporterDrift} reporteros y ${regCheck.issues.length} desajustes de registro. Ejecuta: node tools/sync-shared.js`
      : `\nParidad OK: ${packs.length} packs alineados (${totalCodemods} lecturas ya tolerantes, ${reporterTotal} reporteros canónicos; ${regCheck.bpCount} BP + ${regCheck.rpCount} RP verificados en KNOWN_ADDONS y world_config).`);
    process.exit(drift ? 1 : 0);
  }

  if (regCheck.issues.length > 0) {
    errors.push(...regCheck.issues);
  }

  if (errors.length > 0) {
    console.error("\nERRORES:");
    for (const err of errors) console.error("  - " + err);
    process.exit(1);
  }
  console.log(`\nListo: ${packs.length} packs, ${changedPacks} actualizados, ${totalCodemods} lecturas convertidas al helper tolerante, ${reporterDrift}/${reporterTotal} reporteros sincronizados.`);
}

main();