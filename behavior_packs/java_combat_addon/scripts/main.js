import { ErrorReporter } from "./ErrorReporter.js";
import {
  CommandPermissionLevel,
  CustomCommandStatus,
  EntityDamageCause,
  EntitySwingSource,
  system,
  world,
} from "@minecraft/server";
import { ADDON_ID, ConfigStore, HUD_MODES } from "./ConfigStore.js";
import { CooldownManager } from "./CooldownManager.js";
import { canHarmTarget } from "./ProtectionGuard.js";
import { ShieldManager } from "./ShieldManager.js";
import {
  ATTACK_TYPES,
  COMBAT_SOUNDS,
  CombatEngine,
  CROSSHAIR_TARGET_RANGE,
  classifyAttack,
  computeDamageAdjustment,
  findAimedLivingTarget,
  grantAnticheatMoveGrace,
  meetsCriticalConditions,
  readAttackerSnapshot,
  shouldCancelSpamAttack,
} from "./CombatEngine.js";
import { RegenEngine } from "./RegenEngine.js";
import { HudBridge } from "./HudBridge.js";
import { readWeaponEnchantments } from "./WeaponData.js";
import {
  isPlayerCombatAdmin,
  openAdminCombatMenu,
  openPlayerCombatMenu,
} from "./CombatMenus.js";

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
globalThis.__sqlite_local_addons_v3__.add("java_combat_addon");
globalThis.__sqlite_sync_complete_v2__.delete("java_combat_addon");
globalThis.__sqlite_request_sync_v3__("java_combat_addon", 0);
system.runTimeout(() => {
  // Si BDS descartó los stdin emitidos durante el arranque inicial, se re-solicita en vivo en tick 20.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("java_combat_addon");
    if (state && !state.complete && !state.degraded && (!state.lastPacketAt || (Date.now() - state.lastPacketAt) >= 1500)) {
      globalThis.__sqlite_request_sync_v3__("java_combat_addon", 1);
    }
  } catch (e) {}
}, 20);
system.runTimeout(() => {
  // Los relays V2 no entregaban una confirmación ordenada durante /reload.
  // Se solicita una sola reconciliación; con el relay V3 no hay segunda carga.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("java_combat_addon");
    if (!state || (!state.complete && Number(state.protocol || 0) < 3)) globalThis.__sqlite_request_sync_v3__("java_combat_addon", 2);
  } catch (e) {}
}, 120);
system.runTimeout(() => {
  // Sin demonio (mundo importado sin bridge) se opera en modo degradado tras ~10s: RAM es la fuente de verdad,
  // pero marcando escrituras unhydrated=true para que el demonio nunca permita vaciar la BD si llega tarde.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("java_combat_addon");
    if (state && !state.complete) {
      state.degraded = true;
      globalThis.__sqlite_sync_complete_v2__.set("java_combat_addon", Date.now());
      globalThis.__sqlite_flush_pending_v3__("java_combat_addon", true);
    }
  } catch (e) {}
}, 200);
system.runTimeout(() => {
  // Reconciliación tardía por si BDS demoró >10s en habilitar el transporte de comandos.
  try {
    const state = globalThis.__sqlite_sync_status_v3__.get("java_combat_addon");
    if (state && !state.complete && !state.lastPacketAt) {
      try { console.warn("[SQLITE_REQUEST_SYNC] " + JSON.stringify({ addon: "java_combat_addon", protocol: 3, attempt: 3 })); } catch (e) {}
    }
  } catch (e) {}
}, 400);
// === FIN PERSISTENCIA SQLITE PUENTE V3 ===

const COMMAND_NAMESPACE = "s";

ConfigStore.init();

function commandOk(message) {
  return { status: CustomCommandStatus.Success, message };
}

function commandError(message) {
  return { status: CustomCommandStatus.Failure, message };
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

    const anyPerm = CommandPermissionLevel.Any ?? 0;
    const adminPerm = CommandPermissionLevel.GameDirectors ?? CommandPermissionLevel.Admin ?? anyPerm;

    for (const cmdName of ["combate", "combat", "javacombat"]) {
      try {
        register({
          name: `${COMMAND_NAMESPACE}:${cmdName}`,
          description: "Configura tu HUD y sonidos de Combate Java",
          permissionLevel: anyPerm,
        }, (origin) => {
          const sender = origin?.sourceEntity;
          if (!sender) return commandError("Solo para jugadores.");
          system.run(() => openPlayerCombatMenu(sender));
          return commandOk("Abriendo menú de Combate Java.");
        });
      } catch (e) {
        ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: `register:${cmdName}`, category: "startup" });
      }
    }

    try {
      register({
        name: `${COMMAND_NAMESPACE}:admincombate`,
        description: "Panel admin de módulos de Combate Java",
        permissionLevel: adminPerm,
      }, (origin) => {
        const sender = origin?.sourceEntity;
        if (!sender) return commandError("Solo para jugadores.");
        system.run(() => {
          if (!isPlayerCombatAdmin(sender)) {
            sender.sendMessage("§c[Combate Java] No tienes permisos para usar /s:admincombate.");
            return;
          }
          openAdminCombatMenu(sender);
        });
        return commandOk("Abriendo panel admin de Combate Java.");
      });
    } catch (e) {
      ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "register:admincombate", category: "startup" });
    }
  });
}

registerCustomCommands();

// === RASTREO DE USO DE ESCUDO ===
try {
  world.afterEvents.itemStartUse?.subscribe((event) => {
    if (!event?.source) return;
    ShieldManager.markStartUse(event.source, event.itemStack);
  });
  world.afterEvents.itemStopUse?.subscribe((event) => {
    if (!event?.source) return;
    ShieldManager.markStopUse(event.source, event.itemStack);
  });
  world.afterEvents.itemReleaseUse?.subscribe((event) => {
    if (!event?.source) return;
    ShieldManager.markStopUse(event.source, event.itemStack);
  });
} catch (e) {
  ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "shieldUseEvents", category: "startup" });
}

// === INTERCEPCIÓN DE DAÑO (beforeEvents.entityHurt) ===
try {
  const hurtBefore = world.beforeEvents?.entityHurt;
  if (hurtBefore) {
    hurtBefore.subscribe((event) => {
      try {
        if (!event || event.cancel) return;
        const cfg = ConfigStore.getConfig();
        if (!cfg.enabled) return;

        if (event.damageSource?.cause !== EntityDamageCause.entityAttack) return;
        const attacker = event.damageSource?.damagingEntity;
        const victim = event.hurtEntity;
        if (!attacker || !victim) return;

        const tick = system.currentTick;
        if (CombatEngine.isGuardedScriptDamage(tick, attacker.id, victim.id)) {
          return;
        }

        // Si un mob con hacha (ej. Vindicator / Piglin Brute) golpea a un jugador bloqueando, rompe su escudo.
        if (attacker.typeId !== "minecraft:player") {
          if (cfg.shieldBreakEnabled && victim.typeId === "minecraft:player") {
            const shieldEval = ShieldManager.evaluateHit(attacker, victim, null, tick);
            if (shieldEval.shieldBroken) {
              system.run(() => {
                ShieldManager.breakShield(victim, attacker, system.currentTick, {
                  soundsEnabled: ConfigStore.getPlayerPrefs(victim).soundsEnabled,
                });
                HudBridge.notifyShieldBroken(victim, attacker);
              });
            } else if (shieldEval.blocked) {
              system.run(() => {
                ShieldManager.playShieldSound(victim, attacker, COMBAT_SOUNDS.SHIELD_BLOCK, ConfigStore.getPlayerPrefs(victim).soundsEnabled);
              });
            }
          }
          return;
        }

        const guard = canHarmTarget(attacker, victim);
        if (!guard.allowed) return;

        const timing = CooldownManager.peekPreAttackCharge(attacker, tick);
        const snapshot = readAttackerSnapshot(attacker, timing.weapon);
        const shieldEval = cfg.shieldBreakEnabled
          ? ShieldManager.evaluateHit(attacker, victim, timing.weapon, tick)
          : { blocking: false, shieldBroken: false, blocked: false, disabledActive: false };

        const attackType = classifyAttack({
          inIframes: false,
          charge: timing.charge,
          snapshot,
          config: cfg,
        });

        // Spam puro de Bedrock (<25%): cancelar daño y empuje/juggle vanilla, manteniendo feedback sonoro en entityHitEntity
        const spamCancelled = !shieldEval.shieldBroken && !shieldEval.blocked && shouldCancelSpamAttack(timing.charge, cfg);
        if (spamCancelled) {
          event.cancel = true;
          CombatEngine.registerPendingHit(attacker.id, victim.id, {
            tick,
            attackType: ATTACK_TYPES.WEAK,
            charge: timing.charge,
            weapon: timing.weapon,
            mainhand: timing.mainhand,
            shieldEval,
            adjustedDamage: 0,
            spamCancelled: true,
          });
          return;
        }

        const enchants = readWeaponEnchantments(timing.mainhand);
        const adj = computeDamageAdjustment({
          incomingDamage: event.damage,
          charge: timing.charge,
          attackType,
          weaponStats: timing.weapon,
          enchants,
          victimTypeId: victim.typeId,
          snapshot,
          config: cfg,
        });

        if (!shieldEval.blocked && event.damage > 0) {
          event.damage = adj.adjustedDamage;
        }

        CombatEngine.registerPendingHit(attacker.id, victim.id, {
          tick,
          attackType,
          charge: timing.charge,
          weapon: timing.weapon,
          mainhand: timing.mainhand,
          shieldEval,
          adjustedDamage: adj.adjustedDamage,
          spamCancelled: false,
        });
      } catch (err) {
        ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "beforeEntityHurt", category: "runtime" });
      }
    });
  }
} catch (e) {
  ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "subscribeBeforeEntityHurt", category: "startup" });
}

// === REINICIO POR SWING AL AIRE (playerSwingStart @minecraft/server 2.11.0) ===
try {
  const swingSignal = world.afterEvents?.playerSwingStart;
  if (swingSignal && typeof swingSignal.subscribe === "function") {
    const swingFilter = EntitySwingSource?.Attack ? { swingSource: EntitySwingSource.Attack } : undefined;
    swingSignal.subscribe((event) => {
      try {
        const cfg = ConfigStore.getConfig();
        if (!cfg.enabled) return;
        const player = event?.player;
        if (!player || player.typeId !== "minecraft:player") return;
        if (event.swingSource && event.swingSource !== "Attack") return;
        CooldownManager.resetCooldown(player, system.currentTick);
      } catch (err) {
        ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "playerSwingStart", category: "runtime" });
      }
    }, swingFilter);
  }
} catch (e) {
  ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "subscribePlayerSwingStart", category: "startup" });
}

// === RESOLUCIÓN POST-GOLPE (afterEvents.entityHitEntity) ===
try {
  world.afterEvents?.entityHitEntity?.subscribe((event) => {
    try {
      const cfg = ConfigStore.getConfig();
      if (!cfg.enabled) return;

      const attacker = event?.damagingEntity;
      const victim = event?.hitEntity;
      if (!attacker || attacker.typeId !== "minecraft:player" || !victim || victim.isValid === false) return;

      const tick = system.currentTick;
      const prefs = ConfigStore.getPlayerPrefs(attacker);
      const pending = CombatEngine.consumePendingHit(attacker.id, victim.id, tick);

      if (pending) {
        CooldownManager.resetCooldown(attacker, tick);

        if (pending.spamCancelled) {
          CombatEngine.playCombatSound(attacker, COMBAT_SOUNDS[ATTACK_TYPES.WEAK], prefs.soundsEnabled, { volume: 1.0, pitch: 0.85 });
          if (cfg.debugMode) {
            attacker.sendMessage?.(
              `§8[JC] §cspam_cancel §7carga:${Math.round(pending.charge * 100)}% dmg:0`
            );
          }
          return;
        }

        if (pending.shieldEval?.shieldBroken) {
          ShieldManager.breakShield(victim, attacker, tick, { soundsEnabled: prefs.soundsEnabled });
          HudBridge.notifyShieldBroken(victim, attacker);
          return;
        }
        if (pending.shieldEval?.blocked) {
          ShieldManager.playShieldSound(victim, attacker, COMBAT_SOUNDS.SHIELD_BLOCK, prefs.soundsEnabled);
          return;
        }

        if (pending.adjustedDamage > 0) {
          CombatEngine.recordVictimHurt(victim.id, tick);
        }

        const soundOpts = pending.attackType === ATTACK_TYPES.WEAK ? { volume: 1.0, pitch: 0.96 } : null;
        CombatEngine.playCombatSound(attacker, COMBAT_SOUNDS[pending.attackType], prefs.soundsEnabled, soundOpts);

        if (pending.attackType === ATTACK_TYPES.SPRINT_KNOCKBACK) {
          CombatEngine.applySprintKnockback(attacker, victim);
        } else if (pending.attackType === ATTACK_TYPES.CRITICAL) {
          CombatEngine.spawnCritParticles(victim);
        } else if (pending.attackType === ATTACK_TYPES.SWEEP) {
          CombatEngine.executeSweepAttack(attacker, victim, pending.mainhand, pending.weapon, tick);
        }

        if (cfg.debugMode) {
          attacker.sendMessage?.(
            `§8[JC] §f${pending.attackType} §7carga:${Math.round(pending.charge * 100)}% dmg:${pending.adjustedDamage}`
          );
        }
        return;
      }

      // Caso sin beforeEvents.entityHurt (i-frames, bloqueo completo por escudo o bypass de escudo desactivado):
      // Todo golpe cuerpo a cuerpo reinicia el cooldown de inmediato para evitar recarga entre i-frames.
      const timing = CooldownManager.peekPreAttackCharge(attacker, tick);
      CooldownManager.resetCooldown(attacker, tick);

      const guard = canHarmTarget(attacker, victim);
      if (!guard.allowed) return;

      const inIframes = CombatEngine.isVictimInIframes(victim.id, tick);
      const shieldEval = cfg.shieldBreakEnabled
        ? ShieldManager.evaluateHit(attacker, victim, timing.weapon, tick)
        : { blocking: false, shieldBroken: false, blocked: false, disabledActive: false };

      if (shieldEval.shieldBroken) {
        ShieldManager.breakShield(victim, attacker, tick, { soundsEnabled: prefs.soundsEnabled });
        HudBridge.notifyShieldBroken(victim, attacker);
        return;
      }

      if (shieldEval.blocked) {
        ShieldManager.playShieldSound(victim, attacker, COMBAT_SOUNDS.SHIELD_BLOCK, prefs.soundsEnabled);
        return;
      }

      if (inIframes) {
        CombatEngine.playCombatSound(attacker, COMBAT_SOUNDS[ATTACK_TYPES.NO_DAMAGE], prefs.soundsEnabled);
        return;
      }

      if (shouldCancelSpamAttack(timing.charge, cfg)) {
        CombatEngine.playCombatSound(attacker, COMBAT_SOUNDS[ATTACK_TYPES.WEAK], prefs.soundsEnabled, { volume: 1.0, pitch: 0.85 });
        return;
      }

      // Si el escudo estaba desactivado (100t) y Bedrock lo bloqueó por seguir agachado, aplicamos el golpe directo.
      if (shieldEval.disabledActive) {
        const snapshot = readAttackerSnapshot(attacker, timing.weapon);
        const attackType = classifyAttack({ inIframes: false, charge: timing.charge, snapshot, config: cfg });
        const enchants = readWeaponEnchantments(timing.mainhand);
        const adj = computeDamageAdjustment({
          incomingDamage: timing.weapon.bedrockDamage,
          charge: timing.charge,
          attackType,
          weaponStats: timing.weapon,
          enchants,
          victimTypeId: victim.typeId,
          snapshot,
          config: cfg,
        });
        const gKey = CombatEngine._guardKey(tick, attacker.id, victim.id);
        CombatEngine.activeBypassGuard.add(gKey);
        try {
          if (victim.typeId === "minecraft:player") grantAnticheatMoveGrace(victim, 2500);
          victim.applyDamage(adj.adjustedDamage, { cause: EntityDamageCause.entityAttack, damagingEntity: attacker });
          CombatEngine.recordVictimHurt(victim.id, tick);
          CombatEngine.playCombatSound(attacker, COMBAT_SOUNDS[attackType], prefs.soundsEnabled);
        } catch {}
        system.runTimeout(() => CombatEngine.activeBypassGuard.delete(gKey), 2);
      }
    } catch (err) {
      ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "entityHitEntity", category: "runtime" });
    }
  });
} catch (e) {
  ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "subscribeEntityHitEntity", category: "startup" });
}

// === TICK DE COOLDOWN, HUD Y REGENERACIÓN POR SATURACIÓN ===
system.runInterval(() => {
  try {
    const cfg = ConfigStore.getConfig();
    if (!cfg.enabled) return;

    const tick = system.currentTick;
    const players = world.getAllPlayers();
    if (players.length === 0) return;

    for (const player of players) {
      if (!Boolean(player?.isValid)) continue;
      const timing = CooldownManager.syncSlotAndWeapon(player, tick);
      const prefs = ConfigStore.getPlayerPrefs(player);
      const shieldDisableTicks = ShieldManager.getRemainingDisableTicks(player, tick);
      const snap = readAttackerSnapshot(player, timing.weapon);
      const isCritReady = cfg.criticalsEnabled && !snap.isSprinting && meetsCriticalConditions(snap);
      const hasTarget =
        cfg.cooldownEnabled &&
        timing.isFull &&
        shieldDisableTicks <= 0 &&
        prefs.hudMode !== HUD_MODES.OFF &&
        Boolean(findAimedLivingTarget(player, CROSSHAIR_TARGET_RANGE));

      HudBridge.updatePlayerHud(
        player,
        {
          mode: prefs.hudMode,
          charge: timing.charge,
          hasTarget,
          isCritReady,
          shieldDisableTicks,
          cooldownEnabled: cfg.cooldownEnabled,
        },
        tick
      );
    }

    if (cfg.saturationRegenEnabled) {
      RegenEngine.tick(players, tick, world, true);
    }
  } catch (err) {
    ErrorReporter.report(err, { addonId: ADDON_ID, moduleId: "main.js", operation: "tickLoop", category: "runtime" });
  }
}, 1);

// === LISTENER DE SINCRONIZACIÓN HUD COMPARTIDA (§f§c§) ===
try {
  system.afterEvents?.scriptEventReceive?.subscribe((event) => {
    try {
      HudBridge.handleHudSyncEvent(event);
    } catch {}
  }, { namespaces: ["fcx"] });
} catch {}

// === LIMPIEZA DE MEMORIA ===
try {
  world.afterEvents.playerLeave?.subscribe((event) => {
    const id = event?.playerId || event?.playerName;
    CooldownManager.cleanupPlayer(id);
    ShieldManager.cleanupPlayer(id);
    CombatEngine.cleanupEntity(id);
    RegenEngine.cleanupPlayer(id);
    HudBridge.cleanupPlayer(id);
    if (event?.playerName) ConfigStore.clearPlayerCache(event.playerName);
  });

  world.afterEvents.entityDie?.subscribe((event) => {
    const id = event?.deadEntity?.id;
    if (id) CombatEngine.cleanupEntity(id);
  });
} catch (e) {
  ErrorReporter.report(e, { addonId: ADDON_ID, moduleId: "main.js", operation: "cleanupEvents", category: "startup" });
}
