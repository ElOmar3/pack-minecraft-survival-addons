// XRayMonitor.js — Módulo E: Alerta pasiva Anti-XRay en ventana móvil de 5 minutos (sin kick)
import { Config } from "./Config.js";
import { ExemptionManager } from "./ExemptionManager.js";
import { ViolationManager } from "./ViolationManager.js";
import { playerKey } from "./Identity.js";

const BUCKET_MS = 30 * 1000;
const NUM_BUCKETS = 10; // 10 * 30s = 5 minutos

const VALUABLE_ORES = new Set([
  "minecraft:diamond_ore",
  "minecraft:deepslate_diamond_ore",
  "minecraft:ancient_debris",
]);

const BASE_STONES = new Set([
  "minecraft:stone",
  "minecraft:deepslate",
  "minecraft:netherrack",
  "minecraft:tuff",
  "minecraft:andesite",
  "minecraft:diorite",
  "minecraft:granite",
  "minecraft:blackstone",
  "minecraft:basalt",
]);

export class XRayMonitor {
  static miners = new Map(); // key -> { name, buckets: Array<{ id, ores, stones }>, lastAlertAt }
  static suspects = new Map(); // key -> { name, ores, stones, ratioPct, updatedAt }

  static _getMiner(key, name) {
    let m = this.miners.get(key);
    if (!m) {
      m = {
        name,
        buckets: Array.from({ length: NUM_BUCKETS }, () => ({ id: -1, ores: 0, stones: 0 })),
        lastAlertAt: 0,
      };
      this.miners.set(key, m);
    }
    m.name = name || m.name;
    return m;
  }

  static onBlockBreak(event, now = Date.now()) {
    if (!Config.isModuleEnabled("xray")) return null;
    const player = event?.player;
    if (!player || ExemptionManager.isPlayerExempt(player)) return null;

    const blockId = String(event?.brokenBlockPermutation?.type?.id || event?.block?.typeId || "");
    const isOre = VALUABLE_ORES.has(blockId);
    const isStone = !isOre && BASE_STONES.has(blockId);
    if (!isOre && !isStone) return null;

    const key = playerKey(player);
    if (!key) return null;

    const miner = this._getMiner(key, player.name);
    const bucketId = Math.floor(now / BUCKET_MS);
    const slot = bucketId % NUM_BUCKETS;
    const bucket = miner.buckets[slot];

    if (bucket.id !== bucketId) {
      bucket.id = bucketId;
      bucket.ores = 0;
      bucket.stones = 0;
    }

    if (isOre) bucket.ores++;
    else bucket.stones++;

    if (!isOre) return null;

    // Sumar ventana móvil de últimos 5 minutos
    const minValidBucket = bucketId - (NUM_BUCKETS - 1);
    let ores = 0;
    let stones = 0;
    for (const b of miner.buckets) {
      if (b.id >= minValidBucket) {
        ores += b.ores;
        stones += b.stones;
      }
    }

    const total = ores + stones;
    if (ores < Config.xray.minValuableOres || total < Config.xray.minTotalSamples) {
      return null;
    }

    const ratio = ores / total;
    if (ratio <= Config.xray.minRatio) return null;

    const ratioPct = Number((ratio * 100).toFixed(1));
    this.suspects.set(key, {
      key,
      name: player.name,
      ores,
      stones,
      ratioPct,
      updatedAt: now,
    });

    if (miner.lastAlertAt === 0 || now - miner.lastAlertAt >= Config.xray.alertCooldownMs) {
      miner.lastAlertAt = now;
      ViolationManager.addViolation(
        player,
        "xray.passive_ratio",
        ratioPct,
        Number((Config.xray.minRatio * 100).toFixed(1)),
        0,
        { ores, stones, ratioPct, summary: `${ores} menas / ${stones} piedra (${ratioPct}%)` },
        { passiveOnly: true, skipKick: true, now }
      );
      return { alerted: true, ores, stones, ratioPct };
    }

    return { alerted: false, ores, stones, ratioPct };
  }

  static getSuspects(now = Date.now()) {
    const list = [];
    for (const [key, s] of this.suspects.entries()) {
      if (now - s.updatedAt > Config.xray.windowMs * 2) {
        this.suspects.delete(key);
        continue;
      }
      list.push(s);
    }
    return list.sort((a, b) => b.ratioPct - a.ratioPct);
  }

  static clearPlayer(key) {
    this.miners.delete(key);
    this.suspects.delete(key);
  }
}
