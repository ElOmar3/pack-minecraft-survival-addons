// BlockAnalyzer.js — Módulo C: Bloques (Nuker/FastBreak con Haste/Efficiency/gracia y Scaffold imposible)
import { EquipmentSlot } from "@minecraft/server";
import { Config } from "./Config.js";
import { ExemptionManager } from "./ExemptionManager.js";
import { MovementAnalyzer } from "./MovementAnalyzer.js";
import { ViolationManager } from "./ViolationManager.js";
import { playerKey } from "./Identity.js";

const INDESTRUCTIBLE_BLOCKS = new Set([
  "minecraft:bedrock",
  "minecraft:barrier",
]);

const INSTANT_BREAK_FRAGMENTS = [
  "grass",
  "tallgrass",
  "fern",
  "flower",
  "dandelion",
  "poppy",
  "orchid",
  "allium",
  "tulip",
  "daisy",
  "rose",
  "torch",
  "sapling",
  "wheat",
  "carrots",
  "potatoes",
  "beetroot",
  "sugar_cane",
  "bamboo",
  "vine",
  "deadbush",
  "lily_pad",
  "snow_layer",
  "carpet",
  "scaffolding",
  "leaves",
  "mushroom",
  "kelp",
  "seagrass",
  "coral",
  "fire",
  "candle",
  "button",
  "pressure_plate",
  "rail",
  "redstone_wire",
  "tripwire",
  "slime",
  "honey_block",
  "tnt",
  "netherrack",
  "azalea",
  "dripleaf",
  "moss_carpet",
  "spore_blossom",
];

function isInstantBreakBlock(typeId) {
  const id = String(typeId || "").toLowerCase();
  if (!id) return false;
  return INSTANT_BREAK_FRAGMENTS.some((frag) => id.includes(frag));
}

function getEfficiencyLevel(player) {
  try {
    const eq = player.getComponent?.("minecraft:equippable");
    const tool = eq?.getEquipment(EquipmentSlot?.Mainhand ?? "Mainhand");
    if (!tool) return 0;
    const ench = tool.getComponent?.("minecraft:enchantable")?.getEnchantments?.() || [];
    for (const e of ench) {
      const id = String(e.type?.id || "").replace(/^minecraft:/, "").toLowerCase();
      if (id === "efficiency") return Math.max(0, Number(e.level || 0));
    }
  } catch {}
  return 0;
}

function getHasteLevel(player) {
  try {
    const eff = player.getEffect?.("haste") || player.getEffect?.("minecraft:haste");
    if (!eff) return 0;
    return Math.max(1, Number(eff.amplifier || 0) + 1);
  } catch {
    return 0;
  }
}

export class BlockAnalyzer {
  static breakWindows = new Map(); // key -> number[] timestamps
  static scaffoldStreaks = new Map(); // key -> { count, lastTs }

  static analyzeBlockBreak(event, now = Date.now()) {
    if (!Config.isModuleEnabled("blocks")) return null;

    const player = event?.player;
    const block = event?.block;
    if (!player || !block) return null;
    if (ExemptionManager.isPlayerExempt(player)) return null;

    const blockId = String(block.typeId || "");
    if (INDESTRUCTIBLE_BLOCKS.has(blockId)) {
      if (Config.isPunitiveMode()) event.cancel = true;
      ViolationManager.addViolation(
        player,
        "blocks.indestructible",
        1,
        0,
        5,
        { block: blockId, summary: `ruptura ilegal de ${blockId}` },
        { now }
      );
      return { flagged: "indestructible" };
    }

    // Respetar gracia de Tala/Minería en cadena (fcx_ac_break_grace_until)
    if (ExemptionManager.hasBreakGrace(player, now)) return null;

    // Ignorar bloques de ruptura instantánea
    if (isInstantBreakBlock(blockId)) return null;

    const key = playerKey(player);
    if (!key) return null;

    let breaks = this.breakWindows.get(key) || [];
    breaks = breaks.filter((ts) => now - ts < 1000);
    breaks.push(now);
    this.breakWindows.set(key, breaks);

    const effLevel = getEfficiencyLevel(player);
    const hasteLevel = getHasteLevel(player);
    const baseMax = Config.getMode() === "ESTRICTO"
      ? Config.blocks.strictMaxBreaksPerSec
      : Config.blocks.baseMaxBreaksPerSec;
    const maxBreaksPerSec = baseMax +
      effLevel * Config.blocks.efficiencyBonusPerLevel +
      hasteLevel * Config.blocks.hasteBonusPerLevel;

    if (breaks.length > maxBreaksPerSec) {
      if (Config.isPunitiveMode()) event.cancel = true;
      ViolationManager.addViolation(
        player,
        "blocks.nuker",
        breaks.length,
        maxBreaksPerSec,
        3,
        { block: blockId, effLevel, hasteLevel, summary: `${breaks.length} bloques/s > ${maxBreaksPerSec}` },
        { now }
      );
      return { flagged: "nuker", count: breaks.length, limit: maxBreaksPerSec };
    }

    return null;
  }

  static analyzeBlockPlace(event, now = Date.now()) {
    if (!Config.isModuleEnabled("blocks")) return null;

    const player = event?.player;
    const block = event?.block;
    if (!player || !block) return null;
    if (ExemptionManager.isPlayerExempt(player)) return null;
    if (ExemptionManager.hasMoveGrace(player, now)) return null;

    const loc = player.location;
    const blockLoc = block.location;
    if (!loc || !blockLoc) return null;

    const key = playerKey(player);
    if (!key) return null;

    const dx = (blockLoc.x + 0.5) - loc.x;
    const dy = blockLoc.y - loc.y;
    const dz = (blockLoc.z + 0.5) - loc.z;
    const dist3D = Math.hypot(dx, dy, dz);

    // 1. Alcance imposible al colocar bloques
    if (dist3D > Config.blocks.scaffoldMaxPlaceDist) {
      ViolationManager.addViolation(
        player,
        "blocks.scaffold_reach",
        dist3D,
        Config.blocks.scaffoldMaxPlaceDist,
        3,
        { dist3D: Number(dist3D.toFixed(2)), summary: `place reach ${dist3D.toFixed(1)}b` },
        { now }
      );
      if (Config.isPunitiveMode()) {
        try { block.setType("minecraft:air"); } catch {}
      }
      return { flagged: "scaffold_reach" };
    }

    // 2. Scaffold imposible: coloca bloque debajo mientras corre rápido mirando hacia arriba
    const horizDist = Math.hypot(dx, dz);
    const isBelowFeet = blockLoc.y <= Math.floor(loc.y) - 0.5 && horizDist <= 2.2;
    let viewY = 0;
    try {
      viewY = Number(player.getViewDirection?.()?.y ?? 0);
    } catch {}
    const speedBps = MovementAnalyzer.getCachedSpeed(key);

    if (isBelowFeet && viewY > Config.blocks.scaffoldUpwardViewY && speedBps > Config.blocks.scaffoldFastSpeedBps) {
      const prev = this.scaffoldStreaks.get(key) || { count: 0, lastTs: 0 };
      const count = (now - prev.lastTs <= 1500) ? prev.count + 1 : 1;
      this.scaffoldStreaks.set(key, { count, lastTs: now });

      if (count >= 2) {
        ViolationManager.addViolation(
          player,
          "blocks.scaffold",
          speedBps,
          Config.blocks.scaffoldFastSpeedBps,
          3,
          { viewY: Number(viewY.toFixed(2)), speedBps: Number(speedBps.toFixed(2)), summary: `scaffold mirando arriba (${speedBps.toFixed(1)} b/s)` },
          { now }
        );
        if (Config.isPunitiveMode()) {
          try { block.setType("minecraft:air"); } catch {}
        }
        this.scaffoldStreaks.set(key, { count: 0, lastTs: now });
        return { flagged: "scaffold" };
      }
    }

    return null;
  }

  static clearPlayer(key) {
    this.breakWindows.delete(key);
    this.scaffoldStreaks.delete(key);
  }
}
