// AntiFloodGuard.js — Módulo F: Anti-Spam / Anti-Flood compatible con BDS 1.26.x (@minecraft/server 2.11.0)
import { Config } from "./Config.js";
import { ExemptionManager } from "./ExemptionManager.js";
import { ViolationManager } from "./ViolationManager.js";
import { playerKey } from "./Identity.js";

export class AntiFloodGuard {
  static interactBuckets = new Map(); // key -> { startMs, count }
  static scriptBuckets = new Map(); // key -> { startMs, count }
  static textHistory = new Map(); // key -> { timestamps: number[], lastText: string, repeats: number }

  static recordInteraction(player, now = Date.now()) {
    if (!Config.isModuleEnabled("chat")) return true;
    if (!player || ExemptionManager.isPlayerExempt(player)) return true;

    const key = playerKey(player);
    if (!key) return true;

    let b = this.interactBuckets.get(key);
    if (!b || now - b.startMs >= 1000) {
      b = { startMs: now, count: 1 };
      this.interactBuckets.set(key, b);
      return true;
    }

    b.count++;
    if (b.count > Config.chat.maxInteractionsPerSec) {
      if (b.count === Config.chat.maxInteractionsPerSec + 1) {
        ViolationManager.addViolation(
          player,
          "flood.interact",
          b.count,
          Config.chat.maxInteractionsPerSec,
          1,
          { summary: `${b.count} interacciones/s` },
          { now }
        );
      }
      return false;
    }
    return true;
  }

  static recordScriptEvent(player, eventId, now = Date.now()) {
    if (!Config.isModuleEnabled("chat")) return true;
    if (!player || ExemptionManager.isPlayerExempt(player)) return true;

    const key = playerKey(player);
    if (!key) return true;

    let b = this.scriptBuckets.get(key);
    if (!b || now - b.startMs >= 2000) {
      b = { startMs: now, count: 1 };
      this.scriptBuckets.set(key, b);
      return true;
    }

    b.count++;
    if (b.count > Config.chat.maxScriptEventsPer2s) {
      if (b.count === Config.chat.maxScriptEventsPer2s + 1) {
        ViolationManager.addViolation(
          player,
          "flood.scriptevent",
          b.count,
          Config.chat.maxScriptEventsPer2s,
          2,
          { eventId, summary: `flood scriptevent (${b.count}/2s)` },
          { now }
        );
      }
      return false;
    }
    return true;
  }

  static checkTextSpam(player, rawText, now = Date.now()) {
    if (!Config.isModuleEnabled("chat")) return { allowed: true };
    if (!player || ExemptionManager.isPlayerExempt(player)) return { allowed: true };

    const key = playerKey(player);
    if (!key) return { allowed: true };

    const text = String(rawText || "").trim().toLowerCase();
    const st = this.textHistory.get(key) || { timestamps: [], lastText: "", repeats: 0 };
    st.timestamps = st.timestamps.filter((ts) => now - ts < Config.chat.windowMs);
    st.timestamps.push(now);

    if (text && text === st.lastText) {
      st.repeats++;
    } else {
      st.lastText = text;
      st.repeats = 1;
    }
    this.textHistory.set(key, st);

    if (st.timestamps.length > Config.chat.maxActionsPerWindow) {
      ViolationManager.addViolation(
        player,
        "flood.rate",
        st.timestamps.length,
        Config.chat.maxActionsPerWindow,
        1,
        { summary: `${st.timestamps.length} mensajes en ${Config.chat.windowMs / 1000}s` },
        { now }
      );
      return { allowed: false, reason: "rate_limit" };
    }

    if (st.repeats >= Config.chat.maxRepeats) {
      ViolationManager.addViolation(
        player,
        "flood.repeat",
        st.repeats,
        Config.chat.maxRepeats - 1,
        1,
        { summary: `mensaje repetido x${st.repeats}` },
        { now }
      );
      return { allowed: false, reason: "repeat" };
    }

    return { allowed: true };
  }

  static clearPlayer(key) {
    this.interactBuckets.delete(key);
    this.scriptBuckets.delete(key);
    this.textHistory.delete(key);
  }
}
