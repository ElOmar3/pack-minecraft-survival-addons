// RegenEngine.js — Regeneración rápida por saturación tipo Java Edition (respetando naturalRegeneration)

export const FAST_REGEN_INTERVAL_TICKS = 10; // 0.5 s cuando hunger >= 20 y saturation > 0
export const SLOW_REGEN_INTERVAL_TICKS = 80; // 4.0 s cuando hunger >= 18 y saturation <= 0
export const FAST_REGEN_SATURATION_COST = 1.5; // equivalente Java a 6.0 exhaustion
export const SLOW_REGEN_EXHAUSTION_STEP = 1.5; // desgaste gradual sin vaciar comida de golpe

/**
 * Función pura que evalúa un paso de regeneración Java para un jugador.
 * Retorna la acción a aplicar ({ healAmount, saturationDelta, exhaustionDelta, hungerDelta, mode }).
 */
export function evaluateRegenStep(state, currentTick, naturalRegenEnabled = true) {
  if (!naturalRegenEnabled || !state) {
    return { shouldHeal: false, mode: "disabled" };
  }

  const health = Number(state.health ?? 0);
  const maxHealth = Number(state.maxHealth ?? 20);
  const hunger = Number(state.hunger ?? 0);
  const saturation = Number(state.saturation ?? 0);
  const lastFastTick = Number(state.lastFastHealTick ?? -1000);
  const lastSlowTick = Number(state.lastSlowHealTick ?? -1000);

  if (!Number.isFinite(health) || health <= 0 || health >= maxHealth) {
    return { shouldHeal: false, mode: "full_or_dead" };
  }

  if (hunger >= 20 && saturation > 0) {
    if (currentTick - lastFastTick >= FAST_REGEN_INTERVAL_TICKS) {
      const satCost = Math.min(saturation, FAST_REGEN_SATURATION_COST);
      return {
        shouldHeal: true,
        mode: "fast_saturation",
        healAmount: Math.min(1, maxHealth - health),
        newSaturation: Math.max(0, Number((saturation - satCost).toFixed(3))),
        exhaustionAdd: 0,
      };
    }
    return { shouldHeal: false, mode: "fast_waiting" };
  }

  if (hunger >= 18 && saturation <= 0) {
    if (currentTick - lastSlowTick >= SLOW_REGEN_INTERVAL_TICKS) {
      return {
        shouldHeal: true,
        mode: "slow_hunger",
        healAmount: Math.min(1, maxHealth - health),
        newSaturation: 0,
        exhaustionAdd: SLOW_REGEN_EXHAUSTION_STEP,
      };
    }
    return { shouldHeal: false, mode: "slow_waiting" };
  }

  return { shouldHeal: false, mode: "hungry" };
}

export class RegenEngine {
  static states = new Map(); // playerId -> { lastFastHealTick, lastSlowHealTick, lastHealth }

  static _key(player) {
    return String(player?.id || player?.name || "");
  }

  static _getState(key) {
    let st = this.states.get(key);
    if (!st) {
      st = { lastFastHealTick: -1000, lastSlowHealTick: -1000, lastHealth: -1 };
      this.states.set(key, st);
    }
    return st;
  }

  static isNaturalRegenEnabled(worldObj) {
    try {
      return worldObj?.gameRules?.naturalRegeneration !== false;
    } catch {
      return true;
    }
  }

  static processPlayer(player, currentTick, naturalRegenEnabled = true) {
    if (!player || player.isValid === false) return null;
    try {
      const gm = String(player.getGameMode?.() ?? "").toLowerCase();
      if (gm === "creative" || gm === "spectator") return null;
    } catch {}

    const healthComp = player.getComponent?.("minecraft:health");
    const hungerComp = player.getComponent?.("minecraft:player.hunger");
    const satComp = player.getComponent?.("minecraft:player.saturation");
    const exhComp = player.getComponent?.("minecraft:player.exhaustion");
    if (!healthComp || !hungerComp || !satComp) return null;

    const key = this._key(player);
    const st = this._getState(key);

    const curHealth = Number(healthComp.currentValue ?? 0);
    const maxHealth = Number(healthComp.effectiveMax ?? 20);
    // Si Bedrock vanilla curó naturalmente en el ciclo lento, sincronizamos lastSlowHealTick para no duplicar curación.
    if (st.lastHealth >= 0 && curHealth > st.lastHealth && Number(satComp.currentValue ?? 0) <= 0) {
      st.lastSlowHealTick = currentTick;
    }

    const step = evaluateRegenStep(
      {
        health: curHealth,
        maxHealth,
        hunger: Number(hungerComp.currentValue ?? 0),
        saturation: Number(satComp.currentValue ?? 0),
        lastFastHealTick: st.lastFastHealTick,
        lastSlowHealTick: st.lastSlowHealTick,
      },
      currentTick,
      naturalRegenEnabled
    );

    if (!step.shouldHeal) {
      st.lastHealth = curHealth;
      return step;
    }

    try {
      const nextHealth = Math.min(maxHealth, curHealth + step.healAmount);
      healthComp.setCurrentValue(nextHealth);
      st.lastHealth = nextHealth;

      if (step.mode === "fast_saturation") {
        st.lastFastHealTick = currentTick;
        satComp.setCurrentValue(step.newSaturation);
      } else if (step.mode === "slow_hunger") {
        st.lastSlowHealTick = currentTick;
        if (exhComp && typeof exhComp.setCurrentValue === "function") {
          const curExh = Number(exhComp.currentValue ?? 0);
          const nextExh = curExh + step.exhaustionAdd;
          if (nextExh >= 4.0 && Number(hungerComp.currentValue ?? 0) > 0) {
            exhComp.setCurrentValue(Math.max(0, nextExh - 4.0));
            hungerComp.setCurrentValue(Math.max(0, Number(hungerComp.currentValue) - 1));
          } else {
            exhComp.setCurrentValue(nextExh);
          }
        }
      }
    } catch {}

    return step;
  }

  static tick(players, currentTick, worldObj, enabled = true) {
    if (!enabled) return;
    if (!this.isNaturalRegenEnabled(worldObj)) return;
    for (const player of players) {
      this.processPlayer(player, currentTick, true);
    }
  }

  static cleanupPlayer(playerOrId) {
    const k = typeof playerOrId === "string" ? playerOrId : this._key(playerOrId);
    if (k) this.states.delete(k);
  }
}
