// MovementAnalyzer.js — Módulo B: Movimiento suavizado (muestreo cada 5 ticks, cero 1-tick)
import { EquipmentSlot } from "@minecraft/server";
import { Config } from "./Config.js";
import { ExemptionManager } from "./ExemptionManager.js";
import { PerformanceMonitor } from "./PerformanceMonitor.js";
import { ViolationManager } from "./ViolationManager.js";
import { playerKey } from "./Identity.js";

function safeGetBlock(dim, loc) {
  try {
    return dim.getBlock(loc);
  } catch {
    return null;
  }
}

function getEffectSafe(player, id) {
  try {
    return player.getEffect?.(id) || player.getEffect?.(`minecraft:${id}`) || null;
  } catch {
    return null;
  }
}

function isPlayerGlidingSafe(player) {
  if (player.isGliding) return true;
  try {
    const eq = player.getComponent?.("minecraft:equippable");
    if (eq) {
      const chest = eq.getEquipment(EquipmentSlot?.Chest ?? "Chest");
      if (chest && chest.typeId === "minecraft:elytra" && !player.isOnGround) return true;
    }
  } catch {}
  return false;
}

function isPlayerRidingSafe(player) {
  try {
    return Boolean(player.getComponent?.("minecraft:riding")?.entityRidingOn);
  } catch {
    return false;
  }
}

function rubberbandToSafe(player, safePos, reason) {
  if (!safePos || !Boolean(player?.isValid)) return false;
  try {
    if (player.dimension?.id !== safePos.dimensionId) return false;
    player.teleport({ x: safePos.x, y: safePos.y, z: safePos.z }, { dimension: player.dimension });
    try {
      player.onScreenDisplay?.setActionBar(`§c[AC] ${reason}`);
    } catch {}
    return true;
  } catch {
    return false;
  }
}

export class MovementAnalyzer {
  static states = new Map(); // key -> { lastPos, lastTs, dimId, safeGroundPos, speedStreak, flyStreak, airStartMs, airJumpCount, lastDy, lastSpeedBps }

  static getCachedSpeed(key) {
    return this.states.get(key)?.lastSpeedBps || 0;
  }

  static analyze(player, now = Date.now(), isLagPaused = PerformanceMonitor.isPaused()) {
    if (!Config.isModuleEnabled("movement")) return null;
    if (!player || player.isValid === false) return null;

    const key = playerKey(player);
    if (!key) return null;

    if (ExemptionManager.isPlayerExempt(player)) {
      this.states.delete(key);
      return null;
    }

    const loc = player.location;
    const dimId = player.dimension?.id || "minecraft:overworld";
    const onGround = Boolean(player.isOnGround);
    const inWater = Boolean(player.isInWater || player.isSwimming);
    const climbing = Boolean(player.isClimbing);
    const gliding = isPlayerGlidingSafe(player);
    const riding = isPlayerRidingSafe(player);

    let st = this.states.get(key);
    if (!st) {
      st = {
        lastPos: { x: loc.x, y: loc.y, z: loc.z },
        lastTs: now,
        dimId,
        safeGroundPos: onGround ? { x: loc.x, y: loc.y, z: loc.z, dimensionId: dimId } : null,
        speedStreak: 0,
        flyStreak: 0,
        airStartMs: 0,
        airJumpCount: 0,
        lastDy: 0,
        lastSpeedBps: 0,
      };
      this.states.set(key, st);
      return null;
    }

    const syncBaseline = (resetAir = true) => {
      st.lastPos = { x: loc.x, y: loc.y, z: loc.z };
      st.lastTs = now;
      st.dimId = dimId;
      st.lastDy = 0;
      st.lastSpeedBps = 0;
      if (onGround && !inWater) {
        st.safeGroundPos = { x: loc.x, y: loc.y, z: loc.z, dimensionId: dimId };
      }
      if (resetAir) {
        st.airStartMs = 0;
        st.flyStreak = 0;
        st.airJumpCount = 0;
        st.speedStreak = 0;
      }
    };

    // Auto-pausa por TPS o cambio de dimensión
    if (isLagPaused || st.dimId !== dimId) {
      syncBaseline(true);
      return null;
    }

    // Ventana de gracia de movimiento (pyro_combat_addon / home_spawn_addon / etc.)
    if (ExemptionManager.hasMoveGrace(player, now)) {
      syncBaseline(true);
      return null;
    }

    // Estados legítimos de movimiento especial
    if (gliding || inWater || climbing || riding) {
      syncBaseline(true);
      return null;
    }

    const levitation = getEffectSafe(player, "levitation");
    const slowFalling = getEffectSafe(player, "slow_falling");
    if (levitation || slowFalling) {
      syncBaseline(true);
      return null;
    }

    const dx = loc.x - st.lastPos.x;
    const dy = loc.y - st.lastPos.y;
    const dz = loc.z - st.lastPos.z;
    const distH = Math.hypot(dx, dz);
    const dtSec = Math.max(0.05, (now - st.lastTs) / 1000);
    const speedBps = distH / dtSec;
    st.lastSpeedBps = speedBps;

    // Teleporte implícito de otro addon (> 35 bloques en un intervalo)
    if (distH > Config.movement.implicitTeleportDist) {
      syncBaseline(true);
      return null;
    }

    if (onGround && !inWater && st.speedStreak === 0 && st.flyStreak === 0) {
      st.safeGroundPos = { x: loc.x, y: loc.y, z: loc.z, dimensionId: dimId };
    }

    const speedEffect = getEffectSafe(player, "speed");
    const jumpEffect = getEffectSafe(player, "jump_boost");

    let flagged = null;

    // 1. Speed Check
    let maxAllowedBps = Config.movement.baseMaxSpeedBps;
    if (speedEffect) {
      maxAllowedBps += (speedEffect.amplifier + 1) * Config.movement.speedEffectBonusBps;
    }
    if (jumpEffect) {
      maxAllowedBps += (jumpEffect.amplifier + 1) * Config.movement.jumpEffectHorizontalBps;
    }
    if (dy < -0.5) {
      maxAllowedBps += 2.5;
    }

    // Comprobación perezosa de hielo: SOLO cuando supera el máximo base (0 getBlock en uso normal)
    if (speedBps > maxAllowedBps && player.dimension) {
      const below = safeGetBlock(player.dimension, {
        x: Math.floor(loc.x),
        y: Math.floor(loc.y - 0.5),
        z: Math.floor(loc.z),
      });
      if (below && String(below.typeId || "").includes("ice")) {
        maxAllowedBps *= Config.movement.iceSpeedMultiplier;
      }
    }

    if (speedBps > maxAllowedBps) {
      st.speedStreak++;
      if (st.speedStreak >= Config.movement.speedStreakThreshold) {
        const action = ViolationManager.addViolation(
          player,
          "movement.speed",
          speedBps,
          maxAllowedBps,
          2,
          { speedBps: Number(speedBps.toFixed(2)), maxAllowedBps: Number(maxAllowedBps.toFixed(2)), summary: `${speedBps.toFixed(1)} b/s > ${maxAllowedBps.toFixed(1)} b/s` },
          { now }
        );
        if (Config.isPunitiveMode() && action !== "log" && st.safeGroundPos) {
          rubberbandToSafe(player, st.safeGroundPos, "Velocidad anómala detectada");
          syncBaseline(true);
          return { flagged: "speed" };
        }
        st.speedStreak = 0;
        flagged = "speed";
      }
    } else {
      st.speedStreak = Math.max(0, st.speedStreak - 1);
    }

    // 2. Fly / AirJump Check
    if (!onGround) {
      if (st.airStartMs === 0) {
        st.airStartMs = now;
        st.airJumpCount = 0;
      }
      if (st.lastDy < -0.25 && dy > 0.25) {
        st.airJumpCount++;
      }

      const airDurationMs = now - st.airStartMs;
      const maxAirMs = Config.movement.baseMaxAirMs + (jumpEffect ? (jumpEffect.amplifier + 1) * Config.movement.jumpAirBonusMs : 0);
      const isHoverOrAscend = airDurationMs > maxAirMs && dy >= -0.08;
      const isAirJump = st.airJumpCount >= 2;

      if (isHoverOrAscend || isAirJump) {
        // Comprobación perezosa de soporte bajo pies SOLO cuando es sospechoso
        let hasSupport = false;
        if (player.dimension) {
          for (const yOff of [0.8, 1.5]) {
            const b = safeGetBlock(player.dimension, {
              x: Math.floor(loc.x),
              y: Math.floor(loc.y - yOff),
              z: Math.floor(loc.z),
            });
            if (b && !b.isAir) {
              hasSupport = true;
              break;
            }
          }
        }

        if (hasSupport) {
          st.airStartMs = 0;
          st.flyStreak = 0;
          st.airJumpCount = 0;
        } else {
          st.flyStreak++;
          if (st.flyStreak >= Config.movement.flyStreakThreshold) {
            const detector = isAirJump ? "movement.airjump" : "movement.fly";
            const action = ViolationManager.addViolation(
              player,
              detector,
              isAirJump ? st.airJumpCount : airDurationMs,
              isAirJump ? 1 : maxAirMs,
              3,
              { airDurationMs, dy: Number(dy.toFixed(2)), summary: isAirJump ? `airjump x${st.airJumpCount}` : `${airDurationMs}ms en aire` },
              { now }
            );
            if (Config.isPunitiveMode() && action !== "log" && st.safeGroundPos) {
              rubberbandToSafe(player, st.safeGroundPos, "Movimiento aéreo no permitido");
              syncBaseline(true);
              return { flagged: detector };
            }
            st.flyStreak = 0;
            st.airStartMs = 0;
            st.airJumpCount = 0;
            flagged = detector;
          }
        }
      }
    } else {
      st.airStartMs = 0;
      st.flyStreak = 0;
      st.airJumpCount = 0;
    }

    st.lastPos = { x: loc.x, y: loc.y, z: loc.z };
    st.lastTs = now;
    st.lastDy = dy;
    st.dimId = dimId;
    return { speedBps, flagged };
  }

  static clearPlayer(key) {
    this.states.delete(key);
  }
}
