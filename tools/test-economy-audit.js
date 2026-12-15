#!/usr/bin/env node
/**
 * ==============================================================================
 * AUDITORÍA AUTOMATIZADA DE INTEGRIDAD ECONÓMICA (31 BPs + SQLITE V3)
 * ==============================================================================
 * Verifica:
 *   1. Cero arbitraje, precios válidos y cero IDs duplicados en shop_addon.
 *   2. Ranking de Más Ricos real (efectivo + ahorros + plazos fijos + bolsa +
 *      pagos offline + subastas), ordenado numéricamente y sin duplicados.
 *   3. Sanitización estricta (NaN, negativos, decimales, Infinity, sobregiros)
 *      y cero rollback por tarjeta de débito tras relog.
 *   4. Persistencia en frío SQLite V3 y bloqueo Anti-Wipe sobre claves económicas
 *      en bridge/database.js y bridge/sqlite-daemon.js.
 * ==============================================================================
 */

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");
const { execFileSync } = require("child_process");

const REPO_ROOT = path.resolve(__dirname, "..");
const TMP_DIR = path.join(REPO_ROOT, ".tmp");

let passed = 0;
function ok(label) {
  passed++;
  console.log(`  OK ${label}`);
}

function createMockServerSource() {
  return `
function makeSignal() {
  return {
    _fns: [],
    subscribe(fn) { this._fns.push(fn); return fn; },
    emit(e) { for (const fn of this._fns) fn(e); }
  };
}
const signals = () => new Proxy({}, { get: (t, p) => (p in t) ? t[p] : (t[p] = makeSignal()) });
const objectives = new Map();
function makeObjective(id, displayName = id) {
  const scores = new Map();
  const displayNames = new Map();
  const keyOf = (p) => (p && typeof p === "object" && p.name !== undefined) ? String(p.name).toLowerCase() : String(p);
  const rawNameOf = (p) => (p && typeof p === "object" && p.name !== undefined) ? String(p.name) : String(p);
  return {
    id,
    displayName,
    getScore(p) {
      const k = keyOf(p);
      return scores.has(k) ? scores.get(k) : undefined;
    },
    setScore(p, v) {
      const k = keyOf(p);
      scores.set(k, Math.floor(Number(v)));
      displayNames.set(k, rawNameOf(p));
    },
    getParticipants() {
      return Array.from(displayNames.values()).map((name) => ({ displayName: name }));
    },
    getScores() {
      const out = [];
      for (const [k, score] of scores.entries()) {
        out.push({ participant: { displayName: displayNames.get(k) || k }, score });
      }
      return out;
    },
    removeParticipant(p) {
      const k = keyOf(p);
      scores.delete(k);
      displayNames.delete(k);
    },
    remove() {}
  };
}
export const _sentScriptEvents = [];
export const world = {
  _players: [],
  _messages: [],
  getAllPlayers() { return this._players; },
  getDimension() {
    return {
      id: "minecraft:overworld",
      runCommand() { return { successCount: 1 }; },
      getBlock() { return undefined; },
      getEntities() { return []; },
      spawnItem() {}
    };
  },
  sendMessage(m) { this._messages.push(m); },
  scoreboard: {
    getObjective(id) { return objectives.get(id) || null; },
    addObjective(id, displayName) {
      if (!objectives.has(id)) objectives.set(id, makeObjective(id, displayName));
      return objectives.get(id);
    },
    getObjectives() { return Array.from(objectives.values()); },
    setObjectiveAtDisplaySlot() {},
    clearObjectiveAtDisplaySlot() {},
    removeObjective(id) { objectives.delete(id); }
  },
  gameRules: {},
  afterEvents: signals(),
  beforeEvents: signals()
};
export const system = {
  currentTick: 0,
  run(fn) { try { fn(); } catch (e) {} return 0; },
  runTimeout(fn) { try { fn(); } catch (e) {} return 0; },
  runInterval() { return 0; },
  clearRun() {},
  sendScriptEvent(id, message) {
    _sentScriptEvents.push({ id, message });
    system.afterEvents.scriptEventReceive.emit({
      id,
      message,
      sourceType: "Server",
      sourceEntity: undefined
    });
  },
  afterEvents: { scriptEventReceive: makeSignal() },
  beforeEvents: signals()
};
export class ItemStack {
  constructor(typeId, amount = 1) {
    this.typeId = typeId;
    this.amount = amount;
    this.nameTag = undefined;
    this._lore = [];
    this.maxAmount = 64;
  }
  getLore() { return this._lore.slice(); }
  setLore(l) { this._lore = Array.isArray(l) ? l.slice() : []; }
  getComponent() { return undefined; }
  clone() { const c = new ItemStack(this.typeId, this.amount); c._lore = this._lore.slice(); return c; }
}
export class MolangVariableMap { setFloat() {} }
export const EnchantmentTypes = { get: () => undefined };
export const DisplaySlotId = { Sidebar: "sidebar", List: "list", BelowName: "belowname" };
export const ObjectiveSortOrder = { Ascending: 0, Descending: 1 };
export const PlayerPermissionLevel = { Any: 0, Visitor: 0, Member: 1, Operator: 2 };
export const CommandPermissionLevel = { Any: 0, GameDirectors: 1, Admin: 2, Host: 3, Owner: 4 };
export const CustomCommandStatus = { Success: 0, Failure: 1 };
export const CustomCommandParamType = { String: 0, Integer: 1, Float: 2, Boolean: 3, Entity: 4, Player: 5, Block: 6, Item: 7, Location: 8, Enum: 9 };
`;
}

function createMockUiSource() {
  return `
export const FormCancelationReason = { UserClosed: "UserClosed", UserBusy: "UserBusy" };
class FormBase {
  constructor() { this._actions = []; this._title = ""; this._body = ""; }
  title(t) { this._title = t; return this; }
  body(b) { this._body = b; return this; }
  button(label) { this._actions.push(label); return this; }
  textField() { return this; }
  dropdown() { return this; }
  slider() { return this; }
  toggle() { return this; }
  async show(player) {
    globalThis.__lastShownForm = { title: this._title, body: this._body, actions: this._actions.slice() };
    const queue = (globalThis.__mockFormResponses__ && globalThis.__mockFormResponses__.get(player.name)) || [];
    if (queue.length > 0) return queue.shift();
    return { canceled: true, cancelationReason: "UserClosed" };
  }
}
export class ActionFormData extends FormBase {}
export class ModalFormData extends FormBase {}
export class MessageFormData extends FormBase { button1(l) { return this.button(l); } button2(l) { return this.button(l); } }
`;
}

function makeSandbox() {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "economy-audit-"));
  const serverDir = path.join(sandbox, "node_modules", "@minecraft", "server");
  const uiDir = path.join(sandbox, "node_modules", "@minecraft", "server-ui");
  fs.mkdirSync(serverDir, { recursive: true });
  fs.mkdirSync(uiDir, { recursive: true });
  fs.writeFileSync(path.join(serverDir, "package.json"), JSON.stringify({ name: "@minecraft/server", version: "2.11.0", type: "module", main: "index.js" }));
  fs.writeFileSync(path.join(uiDir, "package.json"), JSON.stringify({ name: "@minecraft/server-ui", version: "2.3.0", type: "module", main: "index.js" }));
  fs.writeFileSync(path.join(serverDir, "index.js"), createMockServerSource());
  fs.writeFileSync(path.join(uiDir, "index.js"), createMockUiSource());
  fs.mkdirSync(path.join(sandbox, "packs", "shop_addon", "scripts"), { recursive: true });
  fs.mkdirSync(path.join(sandbox, "packs", "currency_addon", "scripts"), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, "behavior_packs", "shop_addon", "scripts"), path.join(sandbox, "packs", "shop_addon", "scripts"), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, "behavior_packs", "currency_addon", "scripts"), path.join(sandbox, "packs", "currency_addon", "scripts"), { recursive: true });
  fs.writeFileSync(path.join(sandbox, "packs", "shop_addon", "scripts", "package.json"), JSON.stringify({ type: "module" }));
  fs.writeFileSync(path.join(sandbox, "packs", "currency_addon", "scripts", "package.json"), JSON.stringify({ type: "module" }));
  return sandbox;
}

// ============================================================================
// 1. AUDITORÍA DEL CATÁLOGO DE SHOP_ADDON (CERO ARBITRAJE, CERO DUPLICADOS)
// ============================================================================
function runShopCatalogAudit(sandbox) {
  console.log("\n[1/4] Auditoría de catálogo y validación en shop_addon:");
  const shopMainUrl = pathToFileURL(path.join(sandbox, "packs", "shop_addon", "scripts", "main.js")).href;
  const shopSrc = fs.readFileSync(path.join(REPO_ROOT, "behavior_packs", "shop_addon", "scripts", "main.js"), "utf8");
  const startIdx = shopSrc.indexOf("const SELL_RULES = new Map();");
  const endIdx = shopSrc.indexOf("SELL_RULES.set(\"minecraft:enchanted_book\"");
  assert(startIdx >= 0 && endIdx > startIdx, "No se pudo delimitar el catálogo de shop_addon");
  const catalogFragment = shopSrc.slice(startIdx, endIdx + "SELL_RULES.set(\"minecraft:enchanted_book\", { price: 500 });".length);

  const probeScript = `
import { ItemStack, system, world } from "@minecraft/server";
const CHRISTMAS_EVENT_ENABLED = true;
${catalogFragment}

const allItems = [];
const seenIds = new Set();
const dupIds = [];
const arbitrageItems = [];
const invalidPrices = [];
const byId = new Map();

for (const cat of CATEGORIES) {
  for (const item of cat.items || []) {
    allItems.push({ cat: cat.name, ...item });
    const key = item.dataValue !== undefined ? item.id + ":" + item.dataValue : item.id;
    if (seenIds.has(key)) dupIds.push({ cat: cat.name, key, item });
    seenIds.add(key);
    byId.set(key, item);

    const buy = Number(item.buyPrice);
    const sell = Number(item.sellPrice ?? 0);
    if (!Number.isSafeInteger(buy) || buy <= 0 || !Number.isSafeInteger(sell) || sell < 0) {
      invalidPrices.push({ cat: cat.name, item });
    }
    if (sell > 0 && buy > 0 && sell >= buy) {
      arbitrageItems.push({ cat: cat.name, item });
    }
  }
}

// Crafteos anti-bucle verificados contra catálogo real
const cobble = byId.get("minecraft:cobblestone");
const cobbleSlab = byId.get("minecraft:cobblestone_slab");
const stone = byId.get("minecraft:stone");
const stoneBrickSlab = byId.get("minecraft:stone_brick_slab");
const oakLog = byId.get("minecraft:oak_log");
const oakSlab = byId.get("minecraft:oak_slab");
const mace = byId.get("minecraft:mace");
const netheriteAxe = byId.get("minecraft:netherite_axe");
const elytra = byId.get("minecraft:elytra");
const totem = byId.get("minecraft:totem_of_undying");

console.log(JSON.stringify({
  totalCategories: CATEGORIES.length,
  totalItems: allItems.length,
  dupIds,
  arbitrageItems,
  invalidPrices,
  checks: {
    cobbleLoopProfit: (cobbleSlab.sellPrice * 6) - (cobble.buyPrice * 3),
    stoneSlabLoopProfit: (stoneBrickSlab.sellPrice * 6) - (stone.buyPrice * 3),
    oakSlabLoopProfit: (oakSlab.sellPrice * 8) - (oakLog.buyPrice * 1),
    maceBuy: mace?.buyPrice ?? -1,
    netheriteAxeBuy: netheriteAxe?.buyPrice ?? -1,
    elytraBuy: elytra?.buyPrice ?? -1,
    totemBuy: totem?.buyPrice ?? -1,
    ironIngotBuy: byId.get("minecraft:iron_ingot")?.buyPrice ?? -1,
    ironIngotSell: byId.get("minecraft:iron_ingot")?.sellPrice ?? -1,
  }
}));
`;
  const probePath = path.join(sandbox, "shop_catalog_audit.mjs");
  fs.writeFileSync(probePath, probeScript, "utf8");
  const out = execFileSync(process.execPath, [probePath], { encoding: "utf8" }).trim();
  const report = JSON.parse(out);

  assert.strictEqual(report.dupIds.length, 0, `IDs duplicados detectados en shop_addon: ${JSON.stringify(report.dupIds)}`);
  ok(`Cero IDs duplicados en ${report.totalItems} artículos (${report.totalCategories} categorías)`);

  assert.strictEqual(report.invalidPrices.length, 0, `Precios inválidos: ${JSON.stringify(report.invalidPrices)}`);
  assert.strictEqual(report.arbitrageItems.length, 0, `Arbitraje sellPrice>=buyPrice detectado: ${JSON.stringify(report.arbitrageItems)}`);
  ok("Cero ítems con sellPrice >= buyPrice o precios inválidos/NaN/negativos");

  assert(report.checks.cobbleLoopProfit < 0, `Loop adoquín->losas sigue dando ganancia: ${report.checks.cobbleLoopProfit}`);
  assert(report.checks.stoneSlabLoopProfit < 0, `Loop piedra->losas ladrillo sigue dando ganancia: ${report.checks.stoneSlabLoopProfit}`);
  assert(report.checks.oakSlabLoopProfit < 0, `Loop tronco->losas roble sigue dando ganancia: ${report.checks.oakSlabLoopProfit}`);
  assert(report.checks.maceBuy >= 18000, `Maza infravalorada: ${report.checks.maceBuy}`);
  assert(report.checks.netheriteAxeBuy >= 3900, `Hacha netherita infravalorada: ${report.checks.netheriteAxeBuy}`);
  assert(report.checks.elytraBuy >= 10000, `Elytra infravalorada: ${report.checks.elytraBuy}`);
  assert(report.checks.totemBuy >= 3000, `Totem infravalorado: ${report.checks.totemBuy}`);
  assert.strictEqual(report.checks.ironIngotBuy, 20);
  assert.strictEqual(report.checks.ironIngotSell, 5);
  ok("Cero bucles de crafteo infinito ni equipo endgame a $45 (hierro preservado 20/5)");

  // Probar runtime real de shop_addon: venta con cantidad "1.5" rechazada + débito envía sync_tx y wealth_ping
  const shopRuntimeProbe = `
import { world, system, ItemStack, _sentScriptEvents } from "@minecraft/server";
const sqliteStore = new Map();
globalThis.__sqlite_get_prop_v2__ = (addon, target, key) => {
  const id = typeof target === "string" ? target : (target?.name || target?.id || "world");
  return sqliteStore.get(addon + ":" + id + ":" + key);
};
globalThis.__sqlite_set_prop_v2__ = (addon, target, key, val) => {
  const id = typeof target === "string" ? target : (target?.name || target?.id || "world");
  const full = addon + ":" + id + ":" + key;
  if (val === undefined) sqliteStore.delete(full); else sqliteStore.set(full, val);
};
globalThis.__sqlite_read_json_v3__ = (raw, fallback) => {
  if (raw === undefined || raw === null || raw === "") return fallback;
  if (typeof raw === "string") { try { return JSON.parse(raw); } catch (e) { return fallback; } }
  return raw;
};
globalThis.__sqlite_is_hydrated_v3__ = () => true;
globalThis.__mockFormResponses__ = new Map();

const invItems = [new ItemStack("minecraft:iron_ingot", 16)];
const player = {
  id: "p-shop-1",
  name: "CompradorTest",
  isValid: true,
  location: { x: 0, y: 64, z: 0 },
  dimension: { id: "minecraft:overworld", spawnItem() {} },
  runCommand() { return { successCount: 1 }; },
  _msgs: [],
  sendMessage(m) { this._msgs.push(m); },
  playSound() {},
  onScreenDisplay: { setActionBar() {} },
  getComponent(id) {
    if (id !== "minecraft:inventory") return undefined;
    return {
      container: {
        size: 36,
        getItem(i) { return invItems[i] || undefined; },
        setItem(i, item) { invItems[i] = item; },
        addItem(item) { invItems.push(item); return undefined; }
      }
    };
  }
};
world._players.push(player);
const moneyObj = world.scoreboard.addObjective("money", "money");
moneyObj.setScore(player, 10);
const savObj = world.scoreboard.addObjective("bank_savings", "Bank Savings");
savObj.setScore(player, 500);
sqliteStore.set("currency_addon:CompradorTest:bank_savings_v1", 500);
sqliteStore.set("currency_addon:world:tax_shop_buy_rate_v1", 0);

await import(${JSON.stringify(shopMainUrl)});

// Localizar comando /s:tienda registrado por customCommandRegistry o usar flujo de venta/compra
const handlers = system.beforeEvents.startup._fns;
let cmdRegistry;
for (const fn of handlers) {
  const cmds = new Map();
  fn({ customCommandRegistry: { registerEnum() {}, registerCommand(def, cb) { cmds.set(def.name, cb); } } });
  if (cmds.has("s:tienda")) cmdRegistry = cmds;
}
if (!cmdRegistry) throw new Error("s:tienda no se registró");

// 1) Intentar vender con texto decimal "1.5" -> debe rechazarse y preservar los 16 lingotes y $10
globalThis.__mockFormResponses__.set(player.name, [
  { canceled: false, selection: ${report.totalCategories + 2} }, // Vender Objetos en menú principal
  { canceled: false, selection: 0 }, // Lingote de Hierro
  { canceled: false, formValues: ["1.5", 1, false] } // qtyText inválido
]);
cmdRegistry.get("s:tienda")({ sourceEntity: player });
await new Promise(r => setTimeout(r, 15));
const balAfterBadSell = moneyObj.getScore(player);
const ingotsAfterBadSell = invItems[0]?.amount ?? 0;

// 2) Buscar "Tarta de Calabaza" ($15) y comprar x2 = $30 via Tarjeta de Débito (tiene $10 efectivo, $500 ahorros)
globalThis.__mockFormResponses__.set(player.name, [
  { canceled: false, selection: 1 }, // Buscar en la Tienda
  { canceled: false, formValues: ["Tarta de Calabaza"] },
  { canceled: false, selection: 0 }, // Tarta de Calabaza
  { canceled: false, formValues: ["2"] }
]);
cmdRegistry.get("s:tienda")({ sourceEntity: player });
await new Promise(r => setTimeout(r, 15));
const savAfterDebit = savObj.getScore(player);
const hasDebitTx = _sentScriptEvents.some(e => e.id === "currency:sync_tx" && e.message.includes("debit_adjust"));
const hasVaultTx = _sentScriptEvents.some(e => e.id === "currency:vault_tx");
const hasWealthPing = _sentScriptEvents.some(e => e.id === "currency:wealth_ping" && e.message === player.name);

console.log(JSON.stringify({ balAfterBadSell, ingotsAfterBadSell, savAfterDebit, hasDebitTx, hasVaultTx, hasWealthPing }));
`;
  const shopRuntimePath = path.join(sandbox, "shop_runtime_audit.mjs");
  fs.writeFileSync(shopRuntimePath, shopRuntimeProbe, "utf8");
  const rtOut = JSON.parse(execFileSync(process.execPath, [shopRuntimePath], { encoding: "utf8" }).trim());
  assert.strictEqual(rtOut.balAfterBadSell, 10);
  assert.strictEqual(rtOut.ingotsAfterBadSell, 16);
  assert.strictEqual(rtOut.savAfterDebit, 470);
  assert.strictEqual(rtOut.hasDebitTx, true);
  assert.strictEqual(rtOut.hasVaultTx, true);
  assert.strictEqual(rtOut.hasWealthPing, true);
  ok("shop_addon rechaza cantidad decimal '1.5' y sincroniza debit_adjust + vault_tx + wealth_ping");
}

// ============================================================================
// 2. RANKING DE MÁS RICOS + SINCRONIZACIÓN CROSS-ADDON Y ANTI-ROLLBACK DÉBITO
// ============================================================================
function runWealthRankingAndCurrencyAudit(sandbox) {
  console.log("\n[2/4] Ranking de Más Ricos, Patrimonio Total y Sincronización Cross-Addon:");
  const economyLogicUrl = pathToFileURL(path.join(sandbox, "packs", "currency_addon", "scripts", "EconomyLogic.js")).href;
  const currencyMainUrl = pathToFileURL(path.join(sandbox, "packs", "currency_addon", "scripts", "main.js")).href;

  const probeScript = `
import assert from "node:assert";
import { world, system, _sentScriptEvents } from "@minecraft/server";
const logic = await import(${JSON.stringify(economyLogicUrl)});

// 2.1 Migración/deduplicación de registry y cash legacy -> pendingCash
const legacyReg = {
  "ElOmar3": { savings: 5000, loan: 100, cash: 250, lastUpdate: 1000, history: [{ type: "Dep", amount: 5000 }] },
  "elomar3": { savings: 7000, loan: 50, lastUpdate: 2000, history: [{ type: "Dep", amount: 2000 }] }
};
const migrated = logic.normalizeAccountRegistry(legacyReg);
assert.strictEqual(Object.keys(migrated).length, 1);
assert.strictEqual(migrated["elomar3"].savings, 7000);
assert.strictEqual(migrated["elomar3"].pendingCash, 250);
assert.strictEqual(migrated["elomar3"].cashMigratedV2, true);
assert.strictEqual(migrated["elomar3"].cash, undefined);

// 2.2 Ranking con 5 jugadores (orden numérico, no lexicográfico "900" > "1000")
let wealth = logic.normalizeWealthIndex({});
logic.upsertWealthEntry(wealth, { key: "alpha", lastName: "Alpha", playerId: "id-a", cash: 500, savings: 400, fixedDeposit: 100, stocksValue: 0, offlinePending: 0 });
logic.upsertWealthEntry(wealth, { key: "beta",  lastName: "Beta",  playerId: "id-b", cash: 900, savings: 900, fixedDeposit: 0, stocksValue: 0, offlinePending: 0 });
logic.upsertWealthEntry(wealth, { key: "gamma", lastName: "Gamma", playerId: "id-g", cash: 10000, savings: 50000, fixedDeposit: 20000, stocksValue: 5000, offlinePending: 7500 });
logic.upsertWealthEntry(wealth, { key: "delta", lastName: "Delta", playerId: "id-d", cash: 5000, savings: 120000, fixedDeposit: 0, stocksValue: 0, offlinePending: 0, hidden: true });
logic.upsertWealthEntry(wealth, { key: "omega", lastName: "Omega", playerId: "id-o", cash: 2000, savings: 1000, fixedDeposit: 10000, stocksValue: 3000, offlinePending: 1500 });
// Actualizar Alpha usando el mismo playerId con cambio de mayúsculas/renombre -> no debe duplicar!
logic.upsertWealthEntry(wealth, { key: "alpha_new", lastName: "ALPHA_NEW", playerId: "id-a", cash: 1100, savings: 400, fixedDeposit: 100, stocksValue: 0, offlinePending: 0 });

const rankedPublic = logic.buildRankedWealthList(wealth, { limit: 10, includeZero: true }).filter(r => !r.hidden);
assert.strictEqual(rankedPublic.length, 4, "Delta oculto y Alpha renombrado deduplicado => 4 públicos");
assert.deepStrictEqual(rankedPublic.map(r => r.lastName), ["Gamma", "Omega", "Beta", "ALPHA_NEW"]);
assert.strictEqual(rankedPublic[0].totalWealth, 92500);
assert.strictEqual(rankedPublic[1].totalWealth, 17500);
assert.strictEqual(rankedPublic[2].totalWealth, 1800);
assert.strictEqual(rankedPublic[3].totalWealth, 1600);

// 2.3 Runtime live currency_addon: debit_adjust, relog sin rollback Math.max, y pagos offline
const sqliteStore = new Map();
let hydrated = true;
globalThis.__is_sqlite_bridge_v3__ = true;
globalThis.__sqlite_is_hydrated_v3__ = () => hydrated;
globalThis.__sqlite_on_hydrated_v3__ = (addon, cb) => { if (hydrated) cb(); };
globalThis.__sqlite_get_prop_v2__ = (addon, target, key) => {
  const id = typeof target === "string" ? target : (target?.name || target?.id || "world");
  return sqliteStore.get(addon + ":" + id + ":" + key);
};
globalThis.__sqlite_set_prop_v2__ = (addon, target, key, val) => {
  const id = typeof target === "string" ? target : (target?.name || target?.id || "world");
  const full = addon + ":" + id + ":" + key;
  if (val === undefined) sqliteStore.delete(full); else sqliteStore.set(full, val);
};
globalThis.__sqlite_read_json_v3__ = (raw, fallback) => {
  if (raw === undefined || raw === null || raw === "") return fallback;
  if (typeof raw === "string") { try { return JSON.parse(raw); } catch (e) { return fallback; } }
  return raw;
};
globalThis.__mockFormResponses__ = new Map();

// Precargar cuentas y pagos offline en otros addons
const preReg = {
  "rica": { displayName: "Rica", savings: 20000, loan: 0, pendingCash: 500, cashMigratedV2: true, lastUpdate: 100 },
  "socio": { displayName: "Socio", savings: 3000, loan: 0, pendingCash: 0, cashMigratedV2: true, lastUpdate: 100 }
};
sqliteStore.set("currency_addon:world:bank_accounts_registry_v2", JSON.stringify(preReg));
sqliteStore.set("currency_addon:Rica:bank_savings_v1", 20000);
sqliteStore.set("currency_addon:Socio:bank_savings_v1", 3000);
sqliteStore.set("survival_world_addon:world:offline_payouts_db", JSON.stringify({ socio: { playerName: "Socio", totalAmount: 4500, opsCount: 2 } }));
sqliteStore.set("auction_house_addon:world:auction_pending_proceeds_v1", JSON.stringify({ socio: { name: "Socio", amount: 1500 } }));

const rica = {
  id: "id-rica", name: "Rica", isValid: true, playerPermissionLevel: 2,
  _msgs: [], sendMessage(m) { this._msgs.push(m); }, playSound() {},
  onScreenDisplay: { setActionBar() {} },
  getComponent() { return undefined; }
};
world._players.push(rica);
const moneyObj = world.scoreboard.addObjective("money", "money");
moneyObj.setScore(rica, 5000);

await import(${JSON.stringify(currencyMainUrl)});
// Disparar playerSpawn de Rica -> recibe pendingCash $500 => efectivo $5500 + savings $20000 = $25500
world.afterEvents.playerSpawn.emit({ player: rica, initialSpawn: true });
assert.strictEqual(moneyObj.getScore(rica), 5500, "Rica debe recibir $500 de pendingCash una sola vez");

// Simular gasto con tarjeta de débito desde otro addon (-$8000): ahorros pasan a $12000
sqliteStore.set("currency_addon:Rica:bank_savings_v1", 12000);
world.scoreboard.getObjective("bank_savings")?.setScore(rica, 12000);
system.sendScriptEvent("currency:sync_tx", JSON.stringify({
  action: "debit_adjust",
  playerName: "Rica",
  delta: -8000,
  after: 12000,
  txType: "Tienda Débito",
  details: "Compra con débito"
}));
// Reloguear a Rica: NO debe ocurrir rollback Math.max(12000, 20000) -> debe quedarse en 12000!
world.afterEvents.playerSpawn.emit({ player: rica, initialSpawn: true });
assert.strictEqual(Number(sqliteStore.get("currency_addon:Rica:bank_savings_v1")), 12000, "Relog no debe revertir gasto de débito!");
assert.strictEqual(moneyObj.getScore(rica), 5500, "pendingCash no debe entregarse dos veces!");

// Verificar wealth_index_v1 y Ranking (/s:baltop)
const liveWealth = JSON.parse(sqliteStore.get("currency_addon:world:wealth_index_v1"));
assert.strictEqual(liveWealth["rica"].totalWealth, 17500, "Rica = 5500 efectivo + 12000 ahorros = 17500");

// Registrar y ejecutar /s:baltop en startup mock
const startupFns = system.beforeEvents.startup._fns;
const cmds = new Map();
for (const fn of startupFns) {
  fn({ customCommandRegistry: { registerEnum() {}, registerCommand(def, cb) { cmds.set(def.name, cb); } } });
}
assert(cmds.has("s:baltop"), "/s:baltop debe estar registrado");
globalThis.__lastShownForm = null;
cmds.get("s:baltop")({ sourceEntity: rica });
await new Promise(r => setTimeout(r, 15));
const baltopBody = String(globalThis.__lastShownForm?.body || "");
assert(baltopBody.includes("Rica") && baltopBody.includes("Socio"), "/s:baltop debe listar a Rica y Socio: " + baltopBody);
assert(baltopBody.includes("17,500") && baltopBody.includes("9,000"), "/s:baltop debe reflejar patrimonios totales $17,500 y $9,000: " + baltopBody);

// Verificar sidebar money_top tiene entradas de Rica ($17,500) y Socio ($9,000 incluyendo $4500 offline_payouts + $1500 subastas)
const topObj = world.scoreboard.getObjective("money_top");
const topScores = topObj.getScores();
assert(topScores.some(s => s.participant.displayName.includes("Rica") && s.score === 17500), "Sidebar debe mostrar $17,500 para Rica");
assert(topScores.some(s => s.participant.displayName.includes("Socio") && s.score === 9000), "Sidebar debe mostrar $9,000 para Socio");

console.log("WEALTH_OK");
`;
  const probePath = path.join(sandbox, "wealth_ranking_audit.mjs");
  fs.writeFileSync(probePath, probeScript, "utf8");
  const out = execFileSync(process.execPath, [probePath], { encoding: "utf8" }).trim();
  assert(out.endsWith("WEALTH_OK"), `Fallo en prueba de ranking: ${out}`);
  ok("Migración/dedup de registro, Ranking numérico exacto (Efectivo+Banco+Plazo+Bolsa+Offline) y cero rollback débito");
  ok("Comandos /s:baltop + sidebar money_top reflejan patrimonio real en vivo");
}

// ============================================================================
// 3. SANITIZACIÓN ESTRICTA, ANTI-NEGATIVOS Y OVERFLOW CROSS-ADDON
// ============================================================================
function runSanitizationAudit(sandbox) {
  console.log("\n[3/4] Sanitización estricta y protección anti-negativos/overflow:");
  const economyLogicUrl = pathToFileURL(path.join(sandbox, "packs", "currency_addon", "scripts", "EconomyLogic.js")).href;

  const probeScript = `
import assert from "node:assert";
const logic = await import(${JSON.stringify(economyLogicUrl)});

for (const bad of [NaN, -500, -1, 1.7, "1.7", "-100", "Infinity", Infinity, -Infinity, "", null, undefined, "1e20", 100000001]) {
  const res = logic.validateStrictMoneyAmount(bad, { min: 1, max: logic.MAX_TRANSACTION_AMOUNT });
  assert.strictEqual(res.ok, false, "Debió rechazar monto inválido: " + String(bad));
}
assert.deepStrictEqual(logic.validateStrictMoneyAmount("2500", { min: 1, max: 10000 }), { ok: true, amount: 2500 });
assert.deepStrictEqual(logic.validateStrictMoneyAmount(0, { min: 0, max: 1000 }), { ok: true, amount: 0 });
assert.strictEqual(logic.sanitizeStoredMoney(-999), 0);
assert.strictEqual(logic.sanitizeStoredMoney(NaN), 0);
assert.strictEqual(logic.sanitizeStoredMoney(Infinity), 0);
assert.strictEqual(logic.sanitizeStoredMoney(999999999999), logic.MAX_SCOREBOARD_BALANCE);
assert.strictEqual(logic.sanitizeStoredMoney(999999999999, logic.MAX_OPERATIONAL_BALANCE), logic.MAX_OPERATIONAL_BALANCE);
assert.strictEqual(logic.sanitizeStoredMoney(123.9), 123);

console.log("SANITIZE_OK");
`;
  const probePath = path.join(sandbox, "sanitize_audit.mjs");
  fs.writeFileSync(probePath, probeScript, "utf8");
  const out = execFileSync(process.execPath, [probePath], { encoding: "utf8" }).trim();
  assert.strictEqual(out, "SANITIZE_OK");
  ok("validateStrictMoneyAmount y sanitizeStoredMoney bloquean NaN, negativos, decimales, Infinity y overflow");

  // Auditar límites y guards estáticos en otros addons críticos que modifican dinero
  const boostersSrc = fs.readFileSync(path.join(REPO_ROOT, "behavior_packs", "server_boosters_addon", "scripts", "main.js"), "utf8");
  assert(boostersSrc.includes("Number.isSafeInteger(rawDelta)") && boostersSrc.includes("getPlayerMoney(player) === next"), "server_boosters_addon debe validar enteros y readback");
  const bloodSrc = fs.readFileSync(path.join(REPO_ROOT, "behavior_packs", "blood_moon_addon", "scripts", "main.js"), "utf8");
  assert(bloodSrc.includes("getPlayerMoney(player) !== nextBal") && bloodSrc.includes("getPlayerMoney(player) !== next"), "blood_moon_addon debe confirmar readback y rollback");
  const hordeSrc = fs.readFileSync(path.join(REPO_ROOT, "behavior_packs", "horde_event_addon", "scripts", "main.js"), "utf8");
  assert(hordeSrc.includes("readBack !== next") && hordeSrc.includes("rollbackEmission(p, reservation)"), "horde_event_addon debe validar readback y rollback");
  const miningSrc = fs.readFileSync(path.join(REPO_ROOT, "behavior_packs", "mining_fever_addon", "scripts", "main.js"), "utf8");
  assert(miningSrc.includes("if (next < 0 || next > MAX_OPERATIONAL_BALANCE) return false;"), "mining_fever_addon debe rechazar saldos negativos");
  ok("Addons auxiliares (boosters, blood_moon, horde_event, mining_fever) validan límites y readback");
}

// ============================================================================
// 4. PERSISTENCIA EN REINICIO FRÍO SQLITE V3 Y ANTI-WIPE EN CLAVES ECONÓMICAS
// ============================================================================
function runDatabasePersistenceAndAntiWipeAudit() {
  console.log("\n[4/4] Persistencia en frío SQLite V3 y Anti-Wipe en claves económicas:");
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const dbPath = path.join(TMP_DIR, "test_economy_audit.sqlite");
  for (const sfx of ["", "-wal", "-shm", "-journal"]) {
    if (fs.existsSync(dbPath + sfx)) fs.rmSync(dbPath + sfx, { force: true });
  }

  const { AddonDatabase } = require(path.join(REPO_ROOT, "bridge", "database.js"));
  const db1 = new AddonDatabase({ dbPath, startupWipeGraceMs: 60000 });
  assert.strictEqual(db1.queueWrite("currency_addon", "world", "bank_accounts_registry_v2", {
    elomar3: { displayName: "ElOmar3", savings: 25000, loan: 0, pendingCash: 500, cashMigratedV2: true, lastUpdate: Date.now() }
  }, false, { immediate: true }).accepted, true);
  assert.strictEqual(db1.queueWrite("currency_addon", "world", "wealth_index_v1", {
    elomar3: { lastName: "ElOmar3", totalWealth: 35500, cash: 10000, savings: 25000, fixedDeposit: 0, stocksValue: 0, offlinePending: 500 }
  }, false, { immediate: true }).accepted, true);
  assert.strictEqual(db1.queueWrite("currency_addon", "world", "bank_vault_funds", 150000, false, { immediate: true }).accepted, true);
  assert.strictEqual(db1.queueWrite("currency_addon", "world", "bank_fund_construction", 40000, false, { immediate: true }).accepted, true);
  assert.strictEqual(db1.queueWrite("auction_house_addon", "world", "subastas_db", [{ id: "auc_1", seller: "ElOmar3", price: 5000 }], false, { immediate: true }).accepted, true);
  assert.strictEqual(db1.queueWrite("auction_house_addon", "world", "auction_pending_proceeds_v1", { elomar3: { name: "ElOmar3", amount: 1200 } }, false, { immediate: true }).accepted, true);
  assert.strictEqual(db1.queueWrite("survival_world_addon", "world", "offline_payouts_db", { elomar3: { playerName: "ElOmar3", totalAmount: 900, opsCount: 1 } }, false, { immediate: true }).accepted, true);
  db1.flush();
  db1.close();

  // Reinicio frío
  const db2 = new AddonDatabase({ dbPath, startupWipeGraceMs: 60000 });
  try {
    const restoredWealth = JSON.parse(db2.getCurrentEffectiveValue("currency_addon", "world", "wealth_index_v1").value);
    assert.strictEqual(restoredWealth.elomar3.totalWealth, 35500);
    assert.strictEqual(Number(db2.getCurrentEffectiveValue("currency_addon", "world", "bank_vault_funds").value), 150000);

    // Intentos no hidratados deben ser bloqueados por Anti-Wipe
    assert.strictEqual(db2.queueWrite("currency_addon", "world", "wealth_index_v1", {}, false, { unhydrated: true }).accepted, false, "wealth_index_v1 debió bloquearse sin hidratación");
    assert.strictEqual(db2.queueWrite("currency_addon", "world", "bank_accounts_registry_v2", {}, false, { unhydrated: true }).accepted, false, "bank_accounts_registry_v2 debió bloquearse sin hidratación");
    assert.strictEqual(db2.queueWrite("currency_addon", "world", "bank_vault_funds", 0, false, { unhydrated: true }).accepted, false, "bank_vault_funds=0 debió bloquearse sin hidratación");
    assert.strictEqual(db2.queueWrite("auction_house_addon", "world", "subastas_db", [], false, { unhydrated: true }).accepted, false, "subastas_db=[] debió bloquearse sin hidratación");
    assert.strictEqual(db2.queueWrite("auction_house_addon", "world", "auction_pending_proceeds_v1", {}, false, { unhydrated: true }).accepted, false, "auction_pending_proceeds_v1={} debió bloquearse sin hidratación");
    assert.strictEqual(db2.queueWrite("survival_world_addon", "world", "offline_payouts_db", {}, false, { unhydrated: true }).accepted, false, "offline_payouts_db={} debió bloquearse sin hidratación");
    ok("Anti-Wipe bloquea sobrescritura no hidratada en todas las claves económicas tras reinicio frío");

    // Ahora hidratado pero SIN intentional: true -> vaciado accidental sigue bloqueado
    assert.strictEqual(db2.queueWrite("currency_addon", "world", "wealth_index_v1", {}, false, {}).accepted, false);
    assert.strictEqual(db2.queueWrite("currency_addon", "world", "bank_vault_funds", 0, false, {}).accepted, false);
    assert.strictEqual(db2.queueWrite("auction_house_addon", "world", "subastas_db", [], false, {}).accepted, false);
    ok("Anti-Wipe bloquea vaciado accidental hidratado sin flag intentional=true");

    // Con intentional: true -> vaciado legítimo funciona
    assert.strictEqual(db2.queueWrite("auction_house_addon", "world", "subastas_db", [], false, { immediate: true, intentional: true }).accepted, true);
    assert.strictEqual(db2.getCurrentEffectiveValue("auction_house_addon", "world", "subastas_db").value, "[]");
    ok("Vaciado intencional explícito (intentional:true) permitido limpiamente");

    // Verificar CRITICAL_LOG_KEYS en bridge/sqlite-daemon.js
    const daemonSrc = fs.readFileSync(path.join(REPO_ROOT, "bridge", "sqlite-daemon.js"), "utf8");
    for (const k of ["wealth_index_v1", "bank_vault_funds", "bank_accounts_registry_v2", "subastas_db", "auction_pending_proceeds_v1", "offline_payouts_db"]) {
      assert(daemonSrc.includes(`"${k}"`) || daemonSrc.includes(`'${k}'`), `Falta ${k} en sqlite-daemon.js`);
    }
    ok("bridge/sqlite-daemon.js protege las claves críticas económicas en CRITICAL_LOG_KEYS");
  } finally {
    db2.close();
    for (const sfx of ["", "-wal", "-shm", "-journal"]) {
      if (fs.existsSync(dbPath + sfx)) fs.rmSync(dbPath + sfx, { force: true });
    }
  }
}

function main() {
  const sandbox = makeSandbox();
  try {
    runShopCatalogAudit(sandbox);
    runWealthRankingAndCurrencyAudit(sandbox);
    runSanitizationAudit(sandbox);
    runDatabasePersistenceAndAntiWipeAudit();
    console.log(`\nALL ECONOMY AUDIT TESTS PASSED: ${passed} checks verified.`);
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
}

main();
