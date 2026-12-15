/**
 * EconomyLogic.js — Lógica pura de contabilidad unificada, sanitización y ranking
 * de riqueza para currency_addon (BDS 1.26.x / @minecraft/server 2.11.0).
 * Sin dependencias de @minecraft/server para pruebas automatizadas directas.
 */

export const MAX_OPERATIONAL_BALANCE = 100000000;
export const MAX_SCOREBOARD_BALANCE = 2147483647;
export const MAX_TRANSACTION_AMOUNT = 1000000;

export const BANK_REGISTRY_KEY = "bank_accounts_registry_v2";
export const WEALTH_INDEX_KEY = "wealth_index_v1";

const INVALID_ACCOUNT_KEYS = new Set([
  "",
  "world",
  "commands.scoreboard.players.offlineplayername",
  "offlineplayer",
  "offline player",
]);

export function parseJsonSafe(raw, fallback = null) {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw === "object") return raw;
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed);
  } catch (e) {
    return fallback;
  }
}

export function normalizeAccountKey(name) {
  try {
    const norm = String(name ?? "").normalize("NFKC").trim().toLowerCase();
    if (!norm || INVALID_ACCOUNT_KEYS.has(norm)) return "";
    return norm;
  } catch (e) {
    const norm = String(name ?? "").trim().toLowerCase();
    if (!norm || INVALID_ACCOUNT_KEYS.has(norm)) return "";
    return norm;
  }
}

export function cleanDisplayName(name, fallback = "Jugador") {
  const clean = String(name ?? "").replace(/[\r\n]+/g, " ").trim();
  return clean || fallback;
}

/**
 * Sanitiza montos almacenados/cacheados (rechaza NaN, Infinity, negativos, booleanos).
 * Redondea hacia abajo con Math.floor para mantener contabilidad 100% entera.
 */
export function sanitizeStoredMoney(value, maxLimit = MAX_SCOREBOARD_BALANCE) {
  if (value === undefined || value === null || typeof value === "boolean") return 0;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const floored = Math.floor(num);
  if (!Number.isSafeInteger(floored) || floored <= 0) return 0;
  return Math.min(maxLimit, floored);
}

/**
 * Validación estricta para montos de transacción / input de usuario.
 * Rechaza NaN, Infinity, negativos, decimales y montos fuera de rango.
 */
export function validateStrictMoneyAmount(value, { min = 1, max = MAX_TRANSACTION_AMOUNT } = {}) {
  if (value === undefined || value === null || typeof value === "boolean") {
    return { ok: false, reason: "missing" };
  }
  if (typeof value === "string") {
    const raw = value.trim();
    if (!raw) return { ok: false, reason: "empty" };
    let normalized = raw;
    if (!/^\d+$/.test(raw)) {
      const grouped = /^\d{1,3}([,. ])\d{3}(?:\1\d{3})*$/.exec(raw);
      if (!grouped) return { ok: false, reason: "invalid_format" };
      normalized = raw.split(grouped[1]).join("");
    }
    const parsed = Number(normalized);
    if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
      return { ok: false, reason: "out_of_range" };
    }
    return { ok: true, amount: parsed };
  }
  if (typeof value !== "number" || !Number.isFinite(value) || !Number.isInteger(value)) {
    return { ok: false, reason: "not_integer" };
  }
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    return { ok: false, reason: "out_of_range" };
  }
  return { ok: true, amount: value };
}

/**
 * Normaliza un historial de transacciones (hasta 5 entradas válidas).
 */
function normalizeHistoryList(rawHistory) {
  if (!Array.isArray(rawHistory)) return [];
  const clean = [];
  for (const tx of rawHistory) {
    if (!tx || typeof tx !== "object") continue;
    clean.push({
      timestamp: Number.isFinite(Number(tx.timestamp)) ? Math.floor(Number(tx.timestamp)) : 0,
      type: String(tx.type || "Movimiento").slice(0, 48),
      amount: sanitizeStoredMoney(tx.amount),
      details: String(tx.details || "").slice(0, 140),
    });
  }
  clean.sort((a, b) => b.timestamp - a.timestamp);
  return clean.slice(0, 5);
}

/**
 * Migra y deduplica `bank_accounts_registry_v2` bajo claves normalizadas lowercase,
 * preservando absolutamente todos los saldos legítimos y separando `pendingCash`
 * (pagos offline entrantes por CBU/factura/contrato) del efectivo en mano (`cash`).
 */
export function normalizeAccountRegistry(rawRegistry) {
  const parsed = parseJsonSafe(rawRegistry, {});
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

  const out = {};
  for (const [rawKey, entry] of Object.entries(parsed)) {
    if (!entry || typeof entry !== "object") continue;
    const key = normalizeAccountKey(entry.displayName || rawKey);
    if (!key) continue;

    const entryUpdated = Number.isFinite(Number(entry.lastUpdate)) ? Math.floor(Number(entry.lastUpdate)) : 0;
    const displayName = cleanDisplayName(entry.displayName || rawKey, key);
    const savings = sanitizeStoredMoney(entry.savings, MAX_OPERATIONAL_BALANCE);
    const loan = sanitizeStoredMoney(entry.loan, MAX_OPERATIONAL_BALANCE);

    // Migración segura V2: en código previo `cash` almacenaba dinero pendiente offline
    // (CBU, facturas, contratos). Lo preservamos en `pendingCash` sin perder ni 1 moneda.
    const explicitPending = sanitizeStoredMoney(entry.pendingCash, MAX_SCOREBOARD_BALANCE);
    const legacyPending = entry.cashMigratedV2 === true ? 0 : sanitizeStoredMoney(entry.cash, MAX_SCOREBOARD_BALANCE);
    const pendingCash = Math.min(MAX_SCOREBOARD_BALANCE, explicitPending + legacyPending);

    const history = normalizeHistoryList(entry.history);
    const existing = out[key];

    if (!existing) {
      out[key] = {
        displayName,
        playerId: entry.playerId ? String(entry.playerId) : undefined,
        savings,
        loan,
        pendingCash,
        cashMigratedV2: true,
        cbu: entry.cbu ? String(entry.cbu) : undefined,
        alias: entry.alias ? String(entry.alias).toLowerCase() : undefined,
        hidden: Boolean(entry.hidden),
        lastUpdate: entryUpdated,
        history,
      };
    } else {
      // Consolidar duplicados con distinto case (ej. "Steve" y "steve") sin perder saldo
      const existingNewer = existing.lastUpdate >= entryUpdated;
      existing.displayName = existingNewer ? existing.displayName : displayName;
      existing.playerId = existing.playerId || (entry.playerId ? String(entry.playerId) : undefined);
      existing.savings = existingNewer ? (existing.savings || savings) : (savings || existing.savings);
      existing.loan = existingNewer ? existing.loan : loan;
      existing.pendingCash = Math.min(MAX_SCOREBOARD_BALANCE, existing.pendingCash + pendingCash);
      existing.cashMigratedV2 = true;
      existing.cbu = existing.cbu || (entry.cbu ? String(entry.cbu) : undefined);
      existing.alias = existing.alias || (entry.alias ? String(entry.alias).toLowerCase() : undefined);
      existing.hidden = Boolean(existing.hidden || entry.hidden);
      existing.lastUpdate = Math.max(existing.lastUpdate, entryUpdated);
      existing.history = normalizeHistoryList([...existing.history, ...history]);
    }
  }
  return out;
}

export function findAccountEntryKey(registry, nameOrKey) {
  const key = normalizeAccountKey(nameOrKey);
  if (!key || !registry) return "";
  if (registry[key]) return key;
  for (const k of Object.keys(registry)) {
    if (normalizeAccountKey(k) === key || normalizeAccountKey(registry[k]?.displayName) === key) {
      return k;
    }
  }
  return "";
}

export function computeFixedDepositValue(cdData) {
  if (!cdData || typeof cdData !== "object") return 0;
  return sanitizeStoredMoney(cdData.amount, MAX_OPERATIONAL_BALANCE);
}

export function computePortfolioValue(portfolio, stockMarket) {
  if (!portfolio || typeof portfolio !== "object" || !stockMarket || typeof stockMarket !== "object") return 0;
  let total = 0;
  for (const sectorKey of ["mining", "farming", "building", "trade"]) {
    const shares = sanitizeStoredMoney(portfolio[sectorKey], MAX_OPERATIONAL_BALANCE);
    const price = sanitizeStoredMoney(stockMarket[sectorKey]?.price, 100000);
    if (shares > 0 && price > 0) {
      const val = shares * price;
      if (Number.isSafeInteger(val)) total += val;
    }
  }
  return sanitizeStoredMoney(total, MAX_SCOREBOARD_BALANCE);
}

export function computeWealthTotal(entry) {
  if (!entry || typeof entry !== "object") return 0;
  const sum =
    sanitizeStoredMoney(entry.cash, MAX_SCOREBOARD_BALANCE) +
    sanitizeStoredMoney(entry.savings, MAX_OPERATIONAL_BALANCE) +
    sanitizeStoredMoney(entry.fixedDeposit, MAX_OPERATIONAL_BALANCE) +
    sanitizeStoredMoney(entry.stocksValue, MAX_SCOREBOARD_BALANCE) +
    sanitizeStoredMoney(entry.offlinePending, MAX_SCOREBOARD_BALANCE);
  return sanitizeStoredMoney(sum, MAX_SCOREBOARD_BALANCE);
}

export function sanitizeWealthEntry(rawKey, rawEntry) {
  if (!rawEntry || typeof rawEntry !== "object") return null;
  const key = normalizeAccountKey(rawEntry.key || rawEntry.lastName || rawKey);
  if (!key) return null;

  const entry = {
    key,
    lastName: cleanDisplayName(rawEntry.lastName || rawKey, key),
    playerId: rawEntry.playerId ? String(rawEntry.playerId) : "",
    cash: sanitizeStoredMoney(rawEntry.cash, MAX_SCOREBOARD_BALANCE),
    savings: sanitizeStoredMoney(rawEntry.savings, MAX_OPERATIONAL_BALANCE),
    fixedDeposit: sanitizeStoredMoney(rawEntry.fixedDeposit, MAX_OPERATIONAL_BALANCE),
    stocksValue: sanitizeStoredMoney(rawEntry.stocksValue, MAX_SCOREBOARD_BALANCE),
    offlinePending: sanitizeStoredMoney(rawEntry.offlinePending, MAX_SCOREBOARD_BALANCE),
    loan: sanitizeStoredMoney(rawEntry.loan, MAX_OPERATIONAL_BALANCE),
    hidden: Boolean(rawEntry.hidden),
    updatedAt: Number.isFinite(Number(rawEntry.updatedAt)) ? Math.floor(Number(rawEntry.updatedAt)) : 0,
    totalWealth: 0,
  };
  entry.totalWealth = computeWealthTotal(entry);
  return entry;
}

export function normalizeWealthIndex(rawIndex) {
  const parsed = parseJsonSafe(rawIndex, {});
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const index = {};
  const byPlayerId = new Map();

  for (const [rawKey, rawEntry] of Object.entries(parsed)) {
    const clean = sanitizeWealthEntry(rawKey, rawEntry);
    if (!clean) continue;

    // Deduplicación por playerId (si cambió nombre/capitalización) o por clave normalizada
    const existingKeyById = clean.playerId ? byPlayerId.get(clean.playerId) : undefined;
    const existing = (existingKeyById && index[existingKeyById]) || index[clean.key];

    if (existing) {
      const incomingNewer = clean.updatedAt >= existing.updatedAt;
      if (existingKeyById && existingKeyById !== clean.key && incomingNewer) {
        delete index[existingKeyById];
      }
      const targetKey = incomingNewer ? clean.key : existing.key;
      const merged = incomingNewer ? { ...clean } : { ...existing };
      merged.key = targetKey;
      merged.playerId = clean.playerId || existing.playerId;
      merged.hidden = Boolean(clean.hidden || existing.hidden);
      merged.totalWealth = computeWealthTotal(merged);
      index[targetKey] = merged;
      if (merged.playerId) byPlayerId.set(merged.playerId, targetKey);
    } else {
      index[clean.key] = clean;
      if (clean.playerId) byPlayerId.set(clean.playerId, clean.key);
    }
  }
  return index;
}

export function computeWealthSignature(entry) {
  if (!entry) return "";
  return [
    sanitizeStoredMoney(entry.cash, MAX_SCOREBOARD_BALANCE),
    sanitizeStoredMoney(entry.savings, MAX_OPERATIONAL_BALANCE),
    sanitizeStoredMoney(entry.fixedDeposit, MAX_OPERATIONAL_BALANCE),
    sanitizeStoredMoney(entry.stocksValue, MAX_SCOREBOARD_BALANCE),
    sanitizeStoredMoney(entry.offlinePending, MAX_SCOREBOARD_BALANCE),
    sanitizeStoredMoney(entry.loan, MAX_OPERATIONAL_BALANCE),
    entry.hidden ? 1 : 0,
    cleanDisplayName(entry.lastName, entry.key),
    String(entry.playerId || ""),
  ].join("|");
}

export function upsertWealthEntry(index, candidate) {
  const clean = sanitizeWealthEntry(candidate?.key || candidate?.lastName, candidate);
  if (!clean) return { index, changed: false, entry: null };

  let oldIdKey = "";
  if (clean.playerId) {
    for (const [k, existing] of Object.entries(index)) {
      if (existing && existing.playerId === clean.playerId && k !== clean.key) {
        oldIdKey = k;
        break;
      }
    }
  }

  const previous = (oldIdKey && index[oldIdKey]) || index[clean.key];
  if (previous && !clean.hidden && previous.hidden && candidate.hidden === undefined) {
    clean.hidden = true;
  }
  if (previous && computeWealthSignature(previous) === computeWealthSignature(clean) && !oldIdKey) {
    return { index, changed: false, entry: previous };
  }

  if (oldIdKey) delete index[oldIdKey];
  index[clean.key] = clean;
  return { index, changed: true, entry: clean };
}

/**
 * Retorna el ranking ordenado numéricamente descendente por patrimonio total real.
 */
export function buildRankedWealthList(wealthIndex, { limit = 50, includeZero = true } = {}) {
  const deduped = normalizeWealthIndex(wealthIndex);
  const rows = [];
  for (const entry of Object.values(deduped)) {
    if (!entry || !entry.key || INVALID_ACCOUNT_KEYS.has(entry.key)) continue;
    if (!includeZero && entry.totalWealth <= 0) continue;
    rows.push(entry);
  }
  rows.sort((a, b) => {
    if (b.totalWealth !== a.totalWealth) return b.totalWealth - a.totalWealth;
    if (b.savings !== a.savings) return b.savings - a.savings;
    return String(a.lastName).localeCompare(String(b.lastName));
  });
  return limit > 0 ? rows.slice(0, limit) : rows;
}
