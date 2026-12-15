/**
 * PyroArenaLogic.js — Lógica pura para la Arena PvP de Pirotecnia Auto-Regenerable (/s:arena).
 * Incluye validación de volumen (<= 64,000), política anti-sangrado en borde interior,
 * compresión/descompresión RLE por paleta, restauración diferencial sin lag,
 * verificación de inventario/lore temporal `§8[Arena Pirotecnia]` y ranking de campeones.
 */

export const ARENA_CONFIG_DB_KEY = "pyro_arena_config_v1";
export const ARENA_SNAPSHOT_DB_KEY = "pyro_arena_snapshot_v1";
export const ARENA_STATS_DB_KEY = "pyro_arena_stats_v1";

export const MAX_ARENA_VOLUME = 64000;
export const MIN_ARENA_DIM_XZ = 5;
export const MIN_ARENA_DIM_Y = 3;
export const MIN_ARENA_SPAWNS = 2;
export const MAX_ARENA_SPAWNS = 8;

export const ARENA_ROUND_SECONDS = 180;
export const ARENA_QUEUE_COUNTDOWN_SECONDS = 12;
export const ARENA_WIN_REWARD = 1500;
export const ARENA_KILL_REWARD = 300;
export const ARENA_MIN_FREE_SLOTS = 6;
export const ARENA_BORDER_SAFETY_MARGIN = 1;
export const ARENA_SCAN_BATCH_SIZE = 400;
export const ARENA_RESTORE_BATCH_SIZE = 160;
export const ARENA_SUPPLY_INTERVAL_TICKS = 45 * 20;

export const ARENA_KIT_LORE = "§8[Arena Pirotecnia]";

export const ARENA_STATUS = Object.freeze({
  IDLE: "IDLE",
  QUEUED: "QUEUED",
  COUNTDOWN: "COUNTDOWN",
  ACTIVE: "ACTIVE",
  RESTORING: "RESTORING",
});

export const ARENA_MODE = Object.freeze({
  KIT: "kit",
  OWN: "own",
});

export const ARENA_KIT_SPECS = Object.freeze([
  { typeId: "fcx:cara_diablo", amount: 4 },
  { typeId: "fcx:garra_tigre", amount: 3 },
  { typeId: "fcx:bomba_impulso", amount: 4 },
  { typeId: "fcx:esfera_plasma", amount: 2 },
  { typeId: "fcx:buscapies_cazador", amount: 2 },
  { typeId: "fcx:bazuca_cohete", amount: 1 },
]);

export const ARENA_SUPPLY_EXOTICS = Object.freeze([
  "fcx:bomba_singularidad",
  "fcx:cohete_tormenta",
  "fcx:tornado_fuego",
  "fcx:dragon_fuego",
  "fcx:bomba_crono",
  "fcx:dron_kamikaze",
  "fcx:cadena_tesla",
  "fcx:disco_sierra",
  "fcx:ventisca_glacial",
  "fcx:rayo_orbital",
]);

export function matchDimensionId(dim1, dim2) {
  if (!dim1 || !dim2) return false;
  return String(dim1).replace(/^minecraft:/, "") === String(dim2).replace(/^minecraft:/, "");
}

export function normalizePlayerKey(value) {
  const raw = typeof value === "object" && value !== null
    ? (value.name ?? value.playerName ?? value.id ?? "")
    : value;
  return String(raw || "")
    .replace(/§[0-9A-FK-OR]/gi, "")
    .trim()
    .toLowerCase();
}

export function cleanPoint(pos, dimId = null) {
  if (!pos || typeof pos !== "object") return null;
  const x = Number(pos.x);
  const y = Number(pos.y);
  const z = Number(pos.z);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  const out = { x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) };
  if (dimId || pos.dimension) out.dimension = String(dimId || pos.dimension);
  return out;
}

export function cleanSpawnPoint(pos, dimId = null) {
  if (!pos || typeof pos !== "object") return null;
  const x = Number(pos.x);
  const y = Number(pos.y);
  const z = Number(pos.z);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  return {
    x: Number((Math.floor(x) + 0.5).toFixed(2)),
    y: Number(y.toFixed(2)),
    z: Number((Math.floor(z) + 0.5).toFixed(2)),
    dimension: String(dimId || pos.dimension || "minecraft:overworld"),
  };
}

/**
 * Normaliza esquinas y valida volumen (<= 64,000 bloques) y dimensiones mínimas.
 */
export function computeNormalizedBox(pos1, pos2, dimId = null) {
  const p1 = cleanPoint(pos1, dimId);
  const p2 = cleanPoint(pos2, dimId || p1?.dimension);
  if (!p1 || !p2) {
    return { ok: false, error: "Debes marcar Pos1 y Pos2 válidas." };
  }
  const d1 = String(dimId || p1.dimension || "minecraft:overworld");
  const d2 = String(dimId || p2.dimension || d1);
  if (!matchDimensionId(d1, d2)) {
    return { ok: false, error: "Pos1 y Pos2 deben estar en la misma dimensión." };
  }

  const min = {
    x: Math.min(p1.x, p2.x),
    y: Math.min(p1.y, p2.y),
    z: Math.min(p1.z, p2.z),
  };
  const max = {
    x: Math.max(p1.x, p2.x),
    y: Math.max(p1.y, p2.y),
    z: Math.max(p1.z, p2.z),
  };
  const dx = max.x - min.x + 1;
  const dy = max.y - min.y + 1;
  const dz = max.z - min.z + 1;
  const volume = dx * dy * dz;

  if (dx < MIN_ARENA_DIM_XZ || dz < MIN_ARENA_DIM_XZ || dy < MIN_ARENA_DIM_Y) {
    return { ok: false, error: `Tamaño mínimo requerido: ${MIN_ARENA_DIM_XZ}x${MIN_ARENA_DIM_Y}x${MIN_ARENA_DIM_XZ}.` };
  }
  if (!Number.isSafeInteger(volume) || volume <= 0 || volume > MAX_ARENA_VOLUME) {
    return { ok: false, error: `El volumen (${volume.toLocaleString("en-US")}) supera el máximo de ${MAX_ARENA_VOLUME.toLocaleString("en-US")} bloques.` };
  }

  return {
    ok: true,
    box: { dimension: d1, min, max, dx, dy, dz, volume },
  };
}

export function isPointInBox(dimId, pos, box, margin = 0) {
  if (!box || !box.min || !box.max || !pos) return false;
  if (!matchDimensionId(dimId, box.dimension)) return false;
  const px = Math.floor(Number(pos.x));
  const py = Math.floor(Number(pos.y));
  const pz = Math.floor(Number(pos.z));
  const m = Math.max(0, Math.floor(Number(margin) || 0));
  return (
    px >= box.min.x + m && px <= box.max.x - m &&
    py >= box.min.y + m && py <= box.max.y - m &&
    pz >= box.min.z + m && pz <= box.max.z - m
  );
}

/**
 * Evalúa si una explosión cae dentro de una Arena PvP en estado ACTIVE
 * y recorta o neutraliza cualquier radio que toque o exceda el borde exterior (margen 1 bloque).
 */
export function evaluateArenaExplosionPolicy(dimId, pos, radius, arenaStatus, box, borderMargin = ARENA_BORDER_SAFETY_MARGIN) {
  if (!box || !box.min || !box.max || !pos || !matchDimensionId(dimId, box.dimension)) {
    return { inArenaBox: false, inActiveArena: false, allowed: false, neutralized: false, clippedRadius: radius, reason: "outside" };
  }

  const r = Math.max(0, Number(radius) || 0);
  const m = Math.max(1, Math.floor(Number(borderMargin) || ARENA_BORDER_SAFETY_MARGIN));
  const px = Number(pos.x);
  const py = Number(pos.y);
  const pz = Number(pos.z);

  const insideOuter =
    px >= box.min.x && px < box.max.x + 1 &&
    py >= box.min.y && py < box.max.y + 1 &&
    pz >= box.min.z && pz < box.max.z + 1;

  const hitsOuterFromOutside =
    !insideOuter &&
    px + r >= box.min.x && px - r <= box.max.x + 1 &&
    py + r >= box.min.y && py - r <= box.max.y + 1 &&
    pz + r >= box.min.z && pz - r <= box.max.z + 1;

  if (!insideOuter && !hitsOuterFromOutside) {
    return { inArenaBox: false, inActiveArena: false, allowed: false, neutralized: false, clippedRadius: radius, reason: "outside" };
  }

  if (arenaStatus !== ARENA_STATUS.ACTIVE) {
    // Fuera de ronda ACTIVE jamás otorga excepción destructiva y protege la estructura de la arena
    return {
      inArenaBox: true,
      inActiveArena: false,
      allowed: false,
      neutralized: true,
      clippedRadius: 0,
      reason: "arena_inactive",
    };
  }

  if (!insideOuter) {
    // Explosión externa tratando de sangrar hacia el interior de la arena activa
    return {
      inArenaBox: true,
      inActiveArena: false,
      allowed: false,
      neutralized: true,
      clippedRadius: 0,
      reason: "arena_exterior_bleed",
    };
  }

  // Distancia disponible hasta la frontera interior segura [min + m, max + 1 - m)
  const availXMin = px - (box.min.x + m);
  const availXMax = (box.max.x + 1 - m) - px;
  const availYMin = py - (box.min.y + m);
  const availYMax = (box.max.y + 1 - m) - py;
  const availZMin = pz - (box.min.z + m);
  const availZMax = (box.max.z + 1 - m) - pz;
  const availableRadius = Math.min(availXMin, availXMax, availYMin, availYMax, availZMin, availZMax);

  if (availableRadius < 0.75) {
    return {
      inArenaBox: true,
      inActiveArena: true,
      allowed: false,
      neutralized: true,
      clippedRadius: 0,
      wasClipped: false,
      reason: "arena_border",
    };
  }

  const clippedRadius = Math.min(r, Math.floor(availableRadius * 10) / 10);
  return {
    inArenaBox: true,
    inActiveArena: true,
    allowed: true,
    neutralized: false,
    clippedRadius: Math.max(0.5, clippedRadius),
    wasClipped: clippedRadius < r,
    reason: clippedRadius < r ? "arena_interior_clipped" : "arena_interior",
  };
}

// === SNAPSHOT RLE POR PALETA ===

export function serializeBlockToken(typeId, states = null) {
  const tid = String(typeId || "minecraft:air");
  if (!states || typeof states !== "object") return tid;
  const keys = Object.keys(states).sort();
  if (keys.length === 0) return tid;
  const clean = {};
  let hasAny = false;
  for (const k of keys) {
    const v = states[k];
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      clean[k] = v;
      hasAny = true;
    }
  }
  return hasAny ? `${tid}|${JSON.stringify(clean)}` : tid;
}

export function parseBlockToken(token) {
  const raw = String(token || "minecraft:air");
  const sep = raw.indexOf("|");
  if (sep === -1) return { typeId: raw, states: null };
  const typeId = raw.slice(0, sep) || "minecraft:air";
  try {
    const states = JSON.parse(raw.slice(sep + 1));
    return { typeId, states: states && typeof states === "object" ? states : null };
  } catch (e) {
    return { typeId, states: null };
  }
}

export function indexToBoxCoords(box, index) {
  const { min, dx, dz } = box;
  const layerSize = dx * dz;
  const yOff = Math.floor(index / layerSize);
  const rem = index - yOff * layerSize;
  const zOff = Math.floor(rem / dx);
  const xOff = rem - zOff * dx;
  return { x: min.x + xOff, y: min.y + yOff, z: min.z + zOff };
}

export function encodeArenaSnapshot(box, blockTokens) {
  if (!box || !box.min || !box.max) return { ok: false, error: "Box inválido." };
  const expected = box.dx * box.dy * box.dz;
  if (!Array.isArray(blockTokens) || blockTokens.length !== expected) {
    return { ok: false, error: `Cantidad de bloques (${blockTokens?.length || 0}) != volumen esperado (${expected}).` };
  }

  const palette = [];
  const paletteMap = new Map();
  const runs = [];
  let prevIdx = -1;
  let runCount = 0;

  for (let i = 0; i < expected; i++) {
    const token = String(blockTokens[i] || "minecraft:air");
    let pIdx = paletteMap.get(token);
    if (pIdx === undefined) {
      pIdx = palette.length;
      palette.push(token);
      paletteMap.set(token, pIdx);
    }
    if (pIdx === prevIdx) {
      runCount++;
    } else {
      if (prevIdx !== -1) runs.push([prevIdx, runCount]);
      prevIdx = pIdx;
      runCount = 1;
    }
  }
  if (prevIdx !== -1) runs.push([prevIdx, runCount]);

  return {
    ok: true,
    snapshot: {
      version: 1,
      box: {
        dimension: box.dimension,
        min: { ...box.min },
        max: { ...box.max },
        dx: box.dx,
        dy: box.dy,
        dz: box.dz,
        volume: expected,
      },
      totalBlocks: expected,
      palette,
      runs,
      capturedAt: Date.now(),
    },
  };
}

export function decodeArenaSnapshot(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.palette) || !Array.isArray(snapshot.runs)) {
    return { ok: false, error: "Snapshot inválido." };
  }
  const expected = Number(snapshot.totalBlocks || snapshot.box?.volume || 0);
  if (!Number.isSafeInteger(expected) || expected <= 0 || expected > MAX_ARENA_VOLUME) {
    return { ok: false, error: "Volumen de snapshot fuera de límite." };
  }
  const out = new Array(expected);
  let cursor = 0;
  for (const run of snapshot.runs) {
    if (!Array.isArray(run) || run.length < 2) return { ok: false, error: "Run RLE corrupto." };
    const pIdx = Math.floor(Number(run[0]));
    const count = Math.floor(Number(run[1]));
    if (pIdx < 0 || pIdx >= snapshot.palette.length || count <= 0) {
      return { ok: false, error: "Índice o longitud RLE inválida." };
    }
    if (cursor + count > expected) {
      return { ok: false, error: "Overflow en descompresión RLE." };
    }
    const token = String(snapshot.palette[pIdx]);
    for (let k = 0; k < count; k++) {
      out[cursor++] = token;
    }
  }
  if (cursor !== expected) {
    return { ok: false, error: `Longitud descomprimida (${cursor}) != totalBlocks (${expected}).` };
  }
  return { ok: true, tokens: out };
}

/**
 * Cursor incremental O(1) para restaurar un snapshot RLE por lotes sin asignar arreglos gigantes en tick.
 */
export function createArenaRestoreCursor(snapshot) {
  return {
    snapshot,
    runIdx: 0,
    runOffset: 0,
    linearIdx: 0,
    totalBlocks: Number(snapshot?.totalBlocks || 0),
    changedCount: 0,
    skippedCount: 0,
  };
}

export function stepArenaRestoreBatch(cursor, batchSize, applyIfChangedFn) {
  const snap = cursor?.snapshot;
  if (!snap || !Array.isArray(snap.runs) || !Array.isArray(snap.palette)) {
    return { done: true, processed: 0, changed: 0 };
  }
  let processed = 0;
  let changedInBatch = 0;

  while (processed < batchSize && cursor.runIdx < snap.runs.length) {
    const [pIdx, count] = snap.runs[cursor.runIdx];
    const token = snap.palette[pIdx];
    const coords = indexToBoxCoords(snap.box, cursor.linearIdx);
    const didChange = applyIfChangedFn(coords, token, cursor.linearIdx);
    if (didChange) {
      cursor.changedCount++;
      changedInBatch++;
    } else {
      cursor.skippedCount++;
    }
    processed++;
    cursor.linearIdx++;
    cursor.runOffset++;
    if (cursor.runOffset >= count) {
      cursor.runIdx++;
      cursor.runOffset = 0;
    }
  }

  return {
    done: cursor.runIdx >= snap.runs.length || cursor.linearIdx >= cursor.totalBlocks,
    processed,
    changed: changedInBatch,
  };
}

// === INVENTARIO DE ARENA & CONFIG/STATS ===

export function hasArenaKitLore(loreList) {
  return Array.isArray(loreList) && loreList.some((line) => String(line) === ARENA_KIT_LORE);
}

export function isArenaKitItem(itemStack) {
  if (!itemStack) return false;
  try {
    const lore = typeof itemStack.getLore === "function" ? itemStack.getLore() : itemStack.lore;
    return hasArenaKitLore(lore);
  } catch (e) {
    return false;
  }
}

export function countEmptyInventorySlots(container) {
  if (!container) return 0;
  let empty = 0;
  for (let i = 0; i < container.size; i++) {
    if (!container.getItem(i)) empty++;
  }
  return empty;
}

export function stripArenaKitItemsFromContainer(container) {
  if (!container) return 0;
  let removed = 0;
  for (let i = 0; i < container.size; i++) {
    const it = container.getItem(i);
    if (it && isArenaKitItem(it)) {
      try {
        container.setItem(i, undefined);
        removed++;
      } catch (e) {}
    }
  }
  return removed;
}

export function normalizeArenaConfig(raw) {
  const base = raw && typeof raw === "object" ? raw : {};
  const pos1 = cleanPoint(base.pos1);
  const pos2 = cleanPoint(base.pos2);
  let box = null;
  if (pos1 && pos2) {
    const res = computeNormalizedBox(pos1, pos2, pos1.dimension || pos2.dimension);
    if (res.ok) box = res.box;
  }
  const lobby = cleanSpawnPoint(base.lobby);
  const spawns = Array.isArray(base.spawns)
    ? base.spawns.map((s) => cleanSpawnPoint(s)).filter(Boolean).slice(0, MAX_ARENA_SPAWNS)
    : [];
  const mode = base.mode === ARENA_MODE.OWN ? ARENA_MODE.OWN : ARENA_MODE.KIT;
  return {
    pos1,
    pos2,
    box,
    lobby,
    spawns,
    mode,
    snapshotCapturedAt: Number(base.snapshotCapturedAt || 0) || 0,
    updatedAt: Number(base.updatedAt || 0) || 0,
  };
}

export function isArenaReady(config, snapshot) {
  if (!config || !config.box || !config.lobby) return false;
  if (!Array.isArray(config.spawns) || config.spawns.length < MIN_ARENA_SPAWNS) return false;
  if (!snapshot || !snapshot.box || !Array.isArray(snapshot.runs) || snapshot.runs.length === 0) return false;
  return true;
}

export function normalizeArenaStats(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const out = {};
  for (const [k, v] of Object.entries(src)) {
    if (!v || typeof v !== "object") continue;
    const key = normalizePlayerKey(k);
    if (!key) continue;
    out[key] = {
      name: String(v.name || k).slice(0, 32),
      wins: Math.max(0, Math.floor(Number(v.wins) || 0)),
      kills: Math.max(0, Math.floor(Number(v.kills) || 0)),
      matches: Math.max(0, Math.floor(Number(v.matches) || 0)),
      earnings: Math.max(0, Math.floor(Number(v.earnings) || 0)),
      updatedAt: Number(v.updatedAt || 0) || 0,
    };
  }
  return out;
}

export function recordArenaPlayerResult(stats, playerName, { wins = 0, kills = 0, matches = 0, earnings = 0 } = {}) {
  const clean = normalizeArenaStats(stats);
  const key = normalizePlayerKey(playerName);
  if (!key) return clean;
  const cur = clean[key] || {
    name: String(playerName || key).slice(0, 32),
    wins: 0,
    kills: 0,
    matches: 0,
    earnings: 0,
    updatedAt: 0,
  };
  cur.name = String(playerName || cur.name).slice(0, 32);
  cur.wins += Math.max(0, Math.floor(Number(wins) || 0));
  cur.kills += Math.max(0, Math.floor(Number(kills) || 0));
  cur.matches += Math.max(0, Math.floor(Number(matches) || 0));
  cur.earnings += Math.max(0, Math.floor(Number(earnings) || 0));
  cur.updatedAt = Date.now();
  clean[key] = cur;
  return clean;
}

export function getTopArenaChampions(stats, limit = 10) {
  const clean = normalizeArenaStats(stats);
  return Object.values(clean)
    .sort((a, b) => (
      (b.wins - a.wins) ||
      (b.kills - a.kills) ||
      (b.earnings - a.earnings) ||
      (a.matches - b.matches) ||
      a.name.localeCompare(b.name)
    ))
    .slice(0, Math.max(1, limit));
}
