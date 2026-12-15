// CombatAnalyzer.js — Módulo A: Combate (Reach 3D, KillAura Ángulo, Autoclicker CPS, Combat-Log)
import { Config } from "./Config.js";
import { ExemptionManager } from "./ExemptionManager.js";
import { PerformanceMonitor } from "./PerformanceMonitor.js";
import { ViolationManager } from "./ViolationManager.js";
import { playerKey, rememberPlayer } from "./Identity.js";

function computeReach3D(attacker, victim) {
  const locA = attacker.location;
  const locV = victim.location;
  let eye;
  try {
    eye = attacker.getHeadLocation?.() || { x: locA.x, y: locA.y + 1.62, z: locA.z };
  } catch {
    eye = { x: locA.x, y: locA.y + 1.62, z: locA.z };
  }

  let minX = locV.x - 0.45;
  let maxX = locV.x + 0.45;
  let minY = locV.y;
  let maxY = locV.y + 1.9;
  let minZ = locV.z - 0.45;
  let maxZ = locV.z + 0.45;

  try {
    if (typeof victim.getAABB === "function") {
      const aabb = victim.getAABB();
      if (aabb?.center && aabb?.extent) {
        minX = aabb.center.x - aabb.extent.x;
        maxX = aabb.center.x + aabb.extent.x;
        minY = aabb.center.y - aabb.extent.y;
        maxY = aabb.center.y + aabb.extent.y;
        minZ = aabb.center.z - aabb.extent.z;
        maxZ = aabb.center.z + aabb.extent.z;
      }
    }
  } catch {}

  const cx = Math.max(minX, Math.min(eye.x, maxX));
  const cy = Math.max(minY, Math.min(eye.y, maxY));
  const cz = Math.max(minZ, Math.min(eye.z, maxZ));
  return Math.hypot(eye.x - cx, eye.y - cy, eye.z - cz);
}

export class CombatAnalyzer {
  static states = new Map(); // key -> { windowStartMs, windowCount, highCpsStreak, lastCpsFlagMs, angleStreak }
  static combatTags = new Map(); // key -> expiresAtMs

  static _getState(key, now) {
    let st = this.states.get(key);
    if (!st) {
      st = {
        windowStartMs: now,
        windowCount: 0,
        highCpsStreak: 0,
        lastCpsFlagMs: 0,
        angleStreak: 0,
      };
      this.states.set(key, st);
    }
    return st;
  }

  static analyzeHit(event, now = Date.now()) {
    if (!Config.isModuleEnabled("combat")) return null;

    const attacker = event?.damagingEntity;
    const victim = event?.hitEntity;
    if (!attacker || attacker.typeId !== "minecraft:player" || !victim) return null;
    if (victim.isValid === false) return null;
    if (ExemptionManager.isPlayerExempt(attacker)) return null;

    const key = playerKey(attacker);
    if (!key) return null;
    rememberPlayer(attacker);

    const st = this._getState(key, now);
    const flags = [];
    const hasCombatGrace = ExemptionManager.hasCombatGrace(attacker, now);

    // 1. Reach real 3D
    const reach = computeReach3D(attacker, victim);
    if (!hasCombatGrace && reach > Config.combat.maxReachBlocks) {
      const weight = reach > 6.2 ? 4 : 2;
      ViolationManager.addViolation(
        attacker,
        "combat.reach",
        reach,
        Config.combat.maxReachBlocks,
        weight,
        { reach: Number(reach.toFixed(2)), target: victim.typeId, summary: `reach ${reach.toFixed(2)}b > ${Config.combat.maxReachBlocks}b` },
        { now }
      );
      flags.push("reach");
    }

    // 2. KillAura / Ángulo imposible (producto punto con racha para tolerar giros en móvil)
    if (!hasCombatGrace) {
      try {
        const viewDir = attacker.getViewDirection?.();
        if (viewDir && victim.location && attacker.location) {
          let eye;
          try {
            eye = attacker.getHeadLocation?.() || { x: attacker.location.x, y: attacker.location.y + 1.62, z: attacker.location.z };
          } catch {
            eye = { x: attacker.location.x, y: attacker.location.y + 1.62, z: attacker.location.z };
          }
          const dx = victim.location.x - eye.x;
          const dy = (victim.location.y + 0.9) - eye.y;
          const dz = victim.location.z - eye.z;
          const horizDist = Math.hypot(dx, dz);
          const mag = Math.hypot(dx, dy, dz);

          if (horizDist > Config.combat.minAngleCheckDist && mag > 0.01) {
            const dot = ((viewDir.x * dx) + (viewDir.y * dy) + (viewDir.z * dz)) / mag;
            if (dot < Config.combat.minAngleDot) {
              st.angleStreak++;
              if (st.angleStreak >= Config.combat.angleStreakThreshold) {
                const weight = dot < 0 ? 4 : 3;
                ViolationManager.addViolation(
                  attacker,
                  "combat.killaura_angle",
                  dot,
                  Config.combat.minAngleDot,
                  weight,
                  { dot: Number(dot.toFixed(3)), streak: st.angleStreak, summary: `dot ${dot.toFixed(2)} (${st.angleStreak} golpes)` },
                  { now }
                );
                st.angleStreak = 0;
                flags.push("angle");
              }
            } else {
              st.angleStreak = Math.max(0, st.angleStreak - 1);
            }
          }
        }
      } catch {}
    }

    // 3. Autoclicker / CPS (> 19 CPS sostenidos durante 2 ventanas consecutivas, auto-pausa por TPS)
    if (!hasCombatGrace && !PerformanceMonitor.isPaused()) {
      const elapsed = now - st.windowStartMs;
      if (elapsed >= 1000) {
        const prevCps = st.windowCount;
        if (prevCps > Config.combat.maxCps) {
          st.highCpsStreak++;
        } else {
          st.highCpsStreak = 0;
        }
        st.windowStartMs = now;
        st.windowCount = 1;

        if (st.highCpsStreak >= 2 && (now - st.lastCpsFlagMs) >= 900) {
          st.lastCpsFlagMs = now;
          ViolationManager.addViolation(
            attacker,
            "combat.autoclicker",
            prevCps,
            Config.combat.maxCps,
            3,
            { cps: prevCps, streak: st.highCpsStreak, summary: `${prevCps} CPS sostenidos` },
            { now }
          );
          st.highCpsStreak = 0;
          flags.push("autoclicker");
        }
      } else {
        st.windowCount++;
        if (st.windowCount > Config.combat.maxCps && st.highCpsStreak >= 1 && (now - st.lastCpsFlagMs) >= 900) {
          const curCps = st.windowCount;
          st.lastCpsFlagMs = now;
          st.highCpsStreak = 0;
          st.windowStartMs = now;
          st.windowCount = 0;
          ViolationManager.addViolation(
            attacker,
            "combat.autoclicker",
            curCps,
            Config.combat.maxCps,
            3,
            { cps: curCps, streak: 2, summary: `${curCps} CPS (2 ventanas)` },
            { now }
          );
          flags.push("autoclicker");
        }
      }
    }

    // 4. Combat Tag PvP (Anti-Combat Log)
    if (victim.typeId === "minecraft:player") {
      const expiresAt = now + 10000;
      rememberPlayer(victim);
      this.combatTags.set(key, expiresAt);
      this.combatTags.set(playerKey(victim), expiresAt);
      try {
        attacker.onScreenDisplay?.setActionBar("§c§l¡EN COMBATE! §7No te desconectes (10s)");
        victim.onScreenDisplay?.setActionBar("§c§l¡EN COMBATE! §7No te desconectes (10s)");
      } catch {}
    }

    return { reach, flags };
  }

  static isInCombat(key) {
    const expires = this.combatTags.get(key);
    if (!expires) return false;
    if (Date.now() > expires) {
      this.combatTags.delete(key);
      return false;
    }
    return true;
  }

  static clearPlayer(key) {
    this.states.delete(key);
    this.combatTags.delete(key);
  }
}
