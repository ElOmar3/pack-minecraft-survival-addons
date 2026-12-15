// QuickCraftEngine.js — Motor atómico anti-dupe de compresión, descompresión y crafteo rápido en inventario

import { CATEGORY_IDS, getKnownMaxStack } from "./QuickCraftRecipes.js";

export const DEFAULT_TOUCH_COOLDOWN_TICKS = 10;

const FORBIDDEN_CONTAINER_EXACT = new Set([
  "minecraft:bundle",
  "minecraft:shulker_box",
  "minecraft:undyed_shulker_box",
  "minecraft:written_book",
  "minecraft:writable_book",
]);

export function isForbiddenQuickCraftId(typeId) {
  const id = String(typeId || "").trim().toLowerCase();
  if (!id) return true;
  if (FORBIDDEN_CONTAINER_EXACT.has(id)) return true;
  if (/^minecraft:[a-z0-9_]+_bundle$/.test(id)) return true;
  if (/^minecraft:[a-z0-9_]+_shulker_box$/.test(id)) return true;
  if (id.startsWith("fcx:mochila_")) return true;
  return false;
}

/**
 * Guardia estricta anti-dupe / anti-pérdida de metadatos:
 * Rechaza cualquier ítem con nameTag, lore, encantamientos, lockMode, keepOnDeath,
 * propiedades dinámicas, durabilidad dañada o contenedores/bundles/shulkers.
 */
export function isEligibleVanillaItem(item) {
  if (!item || !item.typeId) return false;
  const amount = Number(item.amount || 0);
  if (!Number.isFinite(amount) || amount <= 0) return false;

  if (isForbiddenQuickCraftId(item.typeId)) return false;

  if (item.nameTag !== undefined && item.nameTag !== null && String(item.nameTag) !== "") {
    return false;
  }

  try {
    if (typeof item.getLore === "function") {
      const lore = item.getLore();
      if (Array.isArray(lore) && lore.length > 0) return false;
    }
  } catch {
    return false;
  }

  try {
    if (typeof item.getComponent === "function") {
      const enchantable = item.getComponent("minecraft:enchantable");
      if (enchantable && typeof enchantable.getEnchantments === "function") {
        const enchs = enchantable.getEnchantments();
        if (Array.isArray(enchs) && enchs.length > 0) return false;
      }
      const durability = item.getComponent("minecraft:durability");
      if (durability && Number(durability.damage || 0) > 0) {
        return false;
      }
    }
  } catch {
    return false;
  }

  if (item.lockMode !== undefined && item.lockMode !== null) {
    const lockStr = String(item.lockMode).toLowerCase();
    if (lockStr !== "none" && item.lockMode !== 0) return false;
  }

  if (item.keepOnDeath === true) return false;

  try {
    if (typeof item.getDynamicPropertyIds === "function") {
      const dynIds = item.getDynamicPropertyIds();
      if (Array.isArray(dynIds) && dynIds.length > 0) return false;
    }
  } catch {
    return false;
  }

  return true;
}

export function snapshotContainerSlots(container) {
  if (!container || typeof container.size !== "number" || typeof container.getItem !== "function") {
    return [];
  }
  const slots = [];
  for (let i = 0; i < container.size; i++) {
    const item = container.getItem(i);
    if (!item) {
      slots.push({ slot: i, typeId: null, amount: 0, maxAmount: 64, eligible: false });
      continue;
    }
    const typeId = String(item.typeId || "");
    const amount = Math.max(0, Math.floor(Number(item.amount || 0)));
    const maxAmount = Math.max(1, Math.floor(Number(item.maxAmount) || getKnownMaxStack(typeId)));
    slots.push({
      slot: i,
      typeId,
      amount,
      maxAmount,
      eligible: isEligibleVanillaItem(item),
    });
  }
  return slots;
}

function cloneVirtualSlots(slots) {
  return slots.map((s) => ({ ...s }));
}

function buildMaxStackMap(slots) {
  const map = new Map();
  for (const s of slots) {
    if (s.typeId && s.maxAmount > 0 && !map.has(s.typeId)) {
      map.set(s.typeId, s.maxAmount);
    }
  }
  return map;
}

function resolveMaxStack(typeId, stackMap) {
  if (stackMap.has(typeId)) return stackMap.get(typeId);
  return getKnownMaxStack(typeId);
}

/**
 * Simula exactamente `crafts` aplicaciones de `recipe` sobre una copia de `slots`.
 * Devuelve el nuevo arreglo virtual si cabe al 100% sin desbordamiento; `null` si no cabe.
 */
export function trySimulateCrafts(slots, recipe, crafts, stackMap = null) {
  if (!Number.isInteger(crafts) || crafts <= 0) return null;
  const sMap = stackMap || buildMaxStackMap(slots);
  const next = cloneVirtualSlots(slots);

  // 1. Consumir ingredientes elegibles (empezando por pilas más pequeñas para liberar slots cuanto antes)
  for (const req of recipe.inputs) {
    const allowed = new Set(req.match);
    let remainingToTake = crafts * req.count;
    const candidates = next
      .filter((s) => s.eligible && s.amount > 0 && allowed.has(s.typeId))
      .sort((a, b) => a.amount - b.amount || a.slot - b.slot);

    for (const slotObj of candidates) {
      if (remainingToTake <= 0) break;
      const take = Math.min(slotObj.amount, remainingToTake);
      slotObj.amount -= take;
      remainingToTake -= take;
      if (slotObj.amount === 0) {
        slotObj.typeId = null;
        slotObj.eligible = false;
        slotObj.maxAmount = 64;
      }
    }
    if (remainingToTake > 0) return null;
  }

  // 2. Depositar resultado en stacks elegibles existentes y luego en slots vacíos
  const outType = recipe.output.typeId;
  const outMax = resolveMaxStack(outType, sMap);
  let remainingToGive = crafts * recipe.output.count;

  for (const slotObj of next) {
    if (remainingToGive <= 0) break;
    if (!slotObj.eligible || slotObj.typeId !== outType || slotObj.amount >= outMax) continue;
    const room = outMax - slotObj.amount;
    const put = Math.min(room, remainingToGive);
    slotObj.amount += put;
    remainingToGive -= put;
  }

  for (const slotObj of next) {
    if (remainingToGive <= 0) break;
    if (slotObj.typeId !== null) continue;
    const put = Math.min(outMax, remainingToGive);
    slotObj.typeId = outType;
    slotObj.amount = put;
    slotObj.maxAmount = outMax;
    slotObj.eligible = true;
    remainingToGive -= put;
  }

  if (remainingToGive > 0) return null;
  return next;
}

/**
 * Calcula el máximo exacto de crafteos posibles que caben sin perder ni un solo ítem.
 */
export function planRecipeOnSlots(slots, recipe) {
  if (!Array.isArray(slots) || !recipe || !Array.isArray(recipe.inputs) || !recipe.output) {
    return { crafts: 0, inputConsumed: 0, outputProduced: 0, nextSlots: slots };
  }

  // Calcular disponibilidad total por cada ingrediente (evitando doble conteo si 2 inputs comparten tipos)
  const poolByType = new Map();
  for (const s of slots) {
    if (!s.eligible || !s.typeId || s.amount <= 0) continue;
    poolByType.set(s.typeId, (poolByType.get(s.typeId) || 0) + s.amount);
  }

  let maxByInputs = Infinity;
  const virtualPool = new Map(poolByType);
  for (const req of recipe.inputs) {
    let available = 0;
    for (const tid of req.match) {
      available += virtualPool.get(tid) || 0;
    }
    const maxForReq = Math.floor(available / req.count);
    if (maxForReq < maxByInputs) maxByInputs = maxForReq;
    // Reservar proporcionalmente no necesario salvo que compartan id; los pares reales del repo son disjuntos.
  }

  if (!Number.isFinite(maxByInputs) || maxByInputs <= 0) {
    return { crafts: 0, inputConsumed: 0, outputProduced: 0, nextSlots: slots };
  }

  const stackMap = buildMaxStackMap(slots);
  const outType = recipe.output.typeId;
  const outMax = resolveMaxStack(outType, stackMap);

  // Límite superior teórico de capacidad (por si el inventario tiene pocos huecos libres)
  let currentOutputRoom = 0;
  let emptyCount = 0;
  let totalInventorySlots = slots.length;
  for (const s of slots) {
    if (s.typeId === null) emptyCount++;
    else if (s.eligible && s.typeId === outType && s.amount < outMax) {
      currentOutputRoom += (outMax - s.amount);
    }
  }
  const theoreticalMaxOutputs = currentOutputRoom + totalInventorySlots * outMax;
  const upperBound = Math.min(maxByInputs, Math.floor(theoreticalMaxOutputs / Math.max(1, recipe.output.count)));

  for (let k = upperBound; k >= 1; k--) {
    const sim = trySimulateCrafts(slots, recipe, k, stackMap);
    if (sim) {
      const perCraftIn = recipe.inputs.reduce((acc, r) => acc + r.count, 0);
      return {
        crafts: k,
        inputConsumed: k * perCraftIn,
        outputProduced: k * recipe.output.count,
        nextSlots: sim,
      };
    }
  }

  return { crafts: 0, inputConsumed: 0, outputProduced: 0, nextSlots: slots };
}

/**
 * Planifica múltiples recetas secuencialmente (ej. Comprimir Todo o Descomprimir Todo).
 */
export function planBatchOnSlots(slots, recipes) {
  let working = cloneVirtualSlots(slots);
  const applied = [];
  let totalCrafts = 0;
  let totalOutputs = 0;

  for (const recipe of recipes) {
    const res = planRecipeOnSlots(working, recipe);
    if (res.crafts > 0) {
      working = res.nextSlots;
      totalCrafts += res.crafts;
      totalOutputs += res.outputProduced;
      applied.push({
        recipeId: recipe.id,
        label: recipe.label,
        crafts: res.crafts,
        outputTypeId: recipe.output.typeId,
        outputProduced: res.outputProduced,
      });
    }
  }

  const diffs = [];
  for (let i = 0; i < slots.length; i++) {
    const before = slots[i];
    const after = working[i];
    if (before.typeId !== after.typeId || before.amount !== after.amount) {
      diffs.push({
        slot: i,
        before,
        after,
      });
    }
  }

  return {
    totalCrafts,
    totalOutputs,
    applied,
    diffs,
    finalSlots: working,
  };
}

export class QuickCraftEngine {
  static _cooldowns = new Map();

  static checkCooldown(playerKey, tick, cooldownTicks = DEFAULT_TOUCH_COOLDOWN_TICKS) {
    const cd = Math.max(0, Math.floor(Number(cooldownTicks) || 0));
    if (cd <= 0) return { allowed: true, remainingTicks: 0 };
    const key = String(playerKey || "");
    if (!key) return { allowed: true, remainingTicks: 0 };
    const until = this._cooldowns.get(key) || 0;
    if (tick < until) {
      return { allowed: false, remainingTicks: until - tick };
    }
    return { allowed: true, remainingTicks: 0 };
  }

  static markUsed(playerKey, tick, cooldownTicks = DEFAULT_TOUCH_COOLDOWN_TICKS) {
    const cd = Math.max(0, Math.floor(Number(cooldownTicks) || 0));
    const key = String(playerKey || "");
    if (!key || cd <= 0) return;
    this._cooldowns.set(key, tick + cd);
    while (this._cooldowns.size > 512) {
      this._cooldowns.delete(this._cooldowns.keys().next().value);
    }
  }

  static cleanupPlayer(playerKey) {
    if (!playerKey) return;
    this._cooldowns.delete(String(playerKey));
  }

  static clearCooldowns() {
    this._cooldowns.clear();
  }

  /**
   * Ejecuta un lote de recetas de forma atómica con snapshot, verificación previa y rollback garantizado.
   */
  static executeRecipesAtomic({
    player,
    container,
    createItemStack,
    recipes,
    tick = 0,
    config = {},
  }) {
    if (!container || typeof container.size !== "number" || typeof createItemStack !== "function") {
      return { ok: false, reason: "invalid_container", applied: [], totalCrafts: 0, totalOutputs: 0 };
    }

    const playerKey = player ? String(player.id || player.name || "") : "";
    const cooldownTicks = config.cooldownTicks ?? DEFAULT_TOUCH_COOLDOWN_TICKS;
    if (playerKey) {
      const cdCheck = this.checkCooldown(playerKey, tick, cooldownTicks);
      if (!cdCheck.allowed) {
        return {
          ok: false,
          reason: "cooldown",
          remainingTicks: cdCheck.remainingTicks,
          applied: [],
          totalCrafts: 0,
          totalOutputs: 0,
        };
      }
    }

    const snapshot = snapshotContainerSlots(container);
    const plan = planBatchOnSlots(snapshot, Array.isArray(recipes) ? recipes : [recipes]);

    if (plan.diffs.length === 0 || plan.totalCrafts === 0) {
      return { ok: false, reason: "nothing_to_craft", applied: [], totalCrafts: 0, totalOutputs: 0 };
    }

    // Respaldo exacto de cada slot que cambiará (permite rollback íntegro si falla el container.setItem)
    const backups = [];
    for (const diff of plan.diffs) {
      const orig = container.getItem(diff.slot);
      let cloned = undefined;
      if (orig) {
        try {
          cloned = typeof orig.clone === "function" ? orig.clone() : orig;
        } catch {
          cloned = createItemStack(orig.typeId, orig.amount);
        }
      }
      backups.push({ slot: diff.slot, item: cloned });
    }

    try {
      for (const diff of plan.diffs) {
        if (!diff.after.typeId || diff.after.amount <= 0) {
          container.setItem(diff.slot, undefined);
        } else {
          const stack = createItemStack(diff.after.typeId, diff.after.amount);
          container.setItem(diff.slot, stack);
        }
      }
    } catch (err) {
      // Rollback atómico ante cualquier fallo de escritura
      for (const b of backups) {
        try {
          container.setItem(b.slot, b.item);
        } catch {}
      }
      return {
        ok: false,
        reason: "rollback",
        error: err instanceof Error ? err.message : String(err),
        applied: [],
        totalCrafts: 0,
        totalOutputs: 0,
      };
    }

    if (playerKey) {
      this.markUsed(playerKey, tick, cooldownTicks);
    }

    return {
      ok: true,
      reason: "ok",
      applied: plan.applied,
      totalCrafts: plan.totalCrafts,
      totalOutputs: plan.totalOutputs,
    };
  }
}

export function getActiveCompressionRecipes(config) {
  const list = [];
  if (config?.compress9to1Enabled !== false) {
    // Filtrado en QuickCraftMenus/Caller con los arreglos de recetas
    list.push(CATEGORY_IDS.COMPRESS_9TO1);
  }
  if (config?.compress4to1Enabled !== false) {
    list.push(CATEGORY_IDS.COMPRESS_4TO1);
  }
  return list;
}
