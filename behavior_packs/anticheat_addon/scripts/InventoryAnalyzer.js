// InventoryAnalyzer.js — Módulo D: Muestreo round-robin (1-2 jugadores/20t), ítems prohibidos, 32k y stacks
import { world } from "@minecraft/server";
import { Config } from "./Config.js";
import { ExemptionManager } from "./ExemptionManager.js";
import { ViolationManager } from "./ViolationManager.js";
import { playerKey } from "./Identity.js";

export const FORBIDDEN_ITEMS = new Set([
  "minecraft:command_block",
  "minecraft:chain_command_block",
  "minecraft:repeating_command_block",
  "minecraft:command_block_minecart",
  "minecraft:barrier",
  "minecraft:structure_block",
  "minecraft:structure_void",
  "minecraft:bedrock",
  "minecraft:allow",
  "minecraft:deny",
  "minecraft:border_block",
  "minecraft:jigsaw",
  "minecraft:light_block",
]);

export const MAX_ENCHANTS = Object.freeze({
  sharpness: 5,
  efficiency: 5,
  protection: 4,
  unbreaking: 3,
  fortune: 3,
  looting: 3,
  mending: 1,
  knockback: 2,
  fire_aspect: 2,
  power: 5,
  punch: 2,
  flame: 1,
  infinity: 1,
  feather_falling: 4,
  thorns: 3,
  respiration: 3,
  aqua_affinity: 1,
  depth_strider: 3,
  fire_protection: 4,
  blast_protection: 4,
  projectile_protection: 4,
  soul_speed: 3,
  swift_sneak: 3,
  frost_walker: 2,
  silk_touch: 1,
  smite: 5,
  bane_of_arthropods: 5,
  lure: 3,
  luck_of_the_sea: 3,
  channeling: 1,
  loyalty: 3,
  riptide: 3,
  impaling: 5,
  multishot: 1,
  piercing: 4,
  quick_charge: 3,
  density: 5,
  breach: 4,
  wind_burst: 3,
  binding: 1,
  vanishing: 1,
  lunge: 3,
});

function isForbiddenItem(item) {
  const id = String(item?.typeId || "");
  if (!id) return false;
  // Respetar explícitamente los ítems legítimos del ecosistema fcx:*
  if (id.startsWith("fcx:")) return false;
  if (FORBIDDEN_ITEMS.has(id)) return true;
  if (id === "minecraft:spawn_egg") return true;
  if (id.startsWith("minecraft:") && id.endsWith("_spawn_egg")) {
    const lore = item.getLore?.();
    if (!Array.isArray(lore) || lore.length === 0) return true;
  }
  return false;
}

export class InventoryAnalyzer {
  static rrCursor = 0;

  static tickRoundRobin(players = world.getAllPlayers(), now = Date.now()) {
    if (!Config.isModuleEnabled("inventory")) return 0;
    if (!Array.isArray(players) || players.length === 0) return 0;

    const batchSize = Math.min(players.length, Config.inventory.playersPerBatch);
    let scanned = 0;

    for (let step = 0; step < batchSize; step++) {
      const idx = (this.rrCursor + step) % players.length;
      const player = players[idx];
      if (!player || player.isValid === false) continue;
      this.analyzeInventory(player, now);
      scanned++;
    }

    this.rrCursor = (this.rrCursor + batchSize) % players.length;
    return scanned;
  }

  static analyzeInventory(player, now = Date.now()) {
    if (!Config.isModuleEnabled("inventory")) return [];
    if (ExemptionManager.isPlayerExempt(player)) return [];

    const container = player.getComponent?.("minecraft:inventory")?.container;
    if (!container) return [];

    const findings = [];
    const punitive = Config.isPunitiveMode();

    for (let i = 0; i < container.size; i++) {
      const item = container.getItem(i);
      if (!item) continue;

      // 1. Ítems prohibidos (respeta fcx:*)
      if (Config.inventory.cleanForbidden && isForbiddenItem(item)) {
        if (punitive) container.setItem(i, undefined);
        ViolationManager.addViolation(
          player,
          "inventory.forbidden_item",
          1,
          0,
          4,
          { item: item.typeId, summary: `ítem prohibido ${item.typeId}` },
          { now }
        );
        findings.push({ slot: i, type: "forbidden", item: item.typeId });
        continue;
      }

      // 2. Stacks imposibles
      if (Config.inventory.sanitizeInvalidStacks) {
        const maxAmount = Math.max(1, Number(item.maxAmount || 64));
        if (item.amount <= 0 || item.amount > maxAmount) {
          ViolationManager.addViolation(
            player,
            "inventory.invalid_stack",
            item.amount,
            maxAmount,
            4,
            { item: item.typeId, summary: `stack ${item.amount}/${maxAmount} de ${item.typeId}` },
            { now }
          );
          if (punitive) {
            if (item.amount <= 0) {
              container.setItem(i, undefined);
            } else {
              const repaired = item.clone ? item.clone() : item;
              repaired.amount = maxAmount;
              container.setItem(i, repaired);
            }
          }
          findings.push({ slot: i, type: "invalid_stack", item: item.typeId, amount: item.amount });
        }
      }

      // 3. Encantamientos 32k / fuera de límite vanilla
      if (Config.inventory.correctEnchants) {
        const enchantable = item.getComponent?.("minecraft:enchantable");
        if (enchantable) {
          const activeEnchants = enchantable.getEnchantments?.() || [];
          let modified = false;

          for (const enchant of activeEnchants) {
            const rawId = String(enchant.type?.id || "");
            const encId = rawId.replace(/^minecraft:/, "").toLowerCase();
            const maxAllowed = MAX_ENCHANTS[encId];
            const lvl = Number(enchant.level || 0);
            const illegal = (maxAllowed !== undefined && lvl > maxAllowed) || lvl > 10 || lvl < 1;

            if (illegal) {
              const cap = maxAllowed !== undefined ? maxAllowed : 5;
              ViolationManager.addViolation(
                player,
                "inventory.illegal_enchant",
                lvl,
                cap,
                4,
                { item: item.typeId, enchant: encId, summary: `${encId} nv.${lvl} > ${cap}` },
                { now }
              );
              if (punitive) {
                try {
                  enchantable.removeEnchantment(enchant.type);
                  if (lvl > 0 && cap >= 1) {
                    enchantable.addEnchantment({ type: enchant.type, level: cap });
                  }
                  modified = true;
                } catch {}
              }
              findings.push({ slot: i, type: "illegal_enchant", item: item.typeId, enchant: encId, level: lvl });
            }
          }

          if (modified && punitive) {
            try { container.setItem(i, item); } catch {}
          }
        }
      }
    }

    return findings;
  }

  static clearPlayer(key) {
    // Sin estado por jugador permanente requerido
    void key;
  }
}
