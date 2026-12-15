// PerformanceMonitor.js — Medición real de TPS (ventana 5s) y auto-pausa por pico de lag (dt > 90ms)
import { system } from "@minecraft/server";
import { Config } from "./Config.js";

const SAMPLE_CAP = 100; // 100 ticks = 5 segundos a 20 TPS

export class PerformanceMonitor {
  static dtSamples = new Float64Array(SAMPLE_CAP);
  static sampleIndex = 0;
  static sampleCount = 0;
  static dtSum = 0;
  static lastTickMs = 0;
  static pauseUntilTick = -1;
  static totalLagPauses = 0;
  static lastDtMs = 50;

  static reset() {
    this.dtSamples.fill(0);
    this.sampleIndex = 0;
    this.sampleCount = 0;
    this.dtSum = 0;
    this.lastTickMs = 0;
    this.pauseUntilTick = -1;
    this.totalLagPauses = 0;
    this.lastDtMs = 50;
  }

  static onTick(now = Date.now(), currentTick = system.currentTick) {
    if (this.lastTickMs <= 0) {
      this.lastTickMs = now;
      return;
    }
    const rawDt = now - this.lastTickMs;
    this.lastTickMs = now;
    this.recordTickDelta(rawDt, currentTick);
  }

  static recordTickDelta(dtMs, currentTick = system.currentTick) {
    const dt = Math.max(1, Math.min(5000, Number(dtMs) || 50));
    this.lastDtMs = dt;

    if (this.sampleCount < SAMPLE_CAP) {
      this.dtSamples[this.sampleIndex] = dt;
      this.dtSum += dt;
      this.sampleCount++;
    } else {
      this.dtSum -= this.dtSamples[this.sampleIndex];
      this.dtSamples[this.sampleIndex] = dt;
      this.dtSum += dt;
    }
    this.sampleIndex = (this.sampleIndex + 1) % SAMPLE_CAP;

    if (dt > Config.performance.lagSpikeThresholdMs) {
      const targetPause = currentTick + Config.performance.pauseTicksOnSpike;
      if (targetPause > this.pauseUntilTick) {
        if (currentTick > this.pauseUntilTick) {
          this.totalLagPauses++;
        }
        this.pauseUntilTick = targetPause;
      }
    }
  }

  static isPaused(currentTick = system.currentTick) {
    return currentTick < this.pauseUntilTick;
  }

  static getPauseRemainingTicks(currentTick = system.currentTick) {
    return Math.max(0, this.pauseUntilTick - currentTick);
  }

  static getEstimatedTps() {
    if (this.sampleCount === 0 || this.dtSum <= 0) return 20.0;
    const avgDt = this.dtSum / this.sampleCount;
    return Math.min(20.0, Math.max(1.0, 1000 / avgDt));
  }

  static shouldSkipSecondaryChecks(currentTick = system.currentTick) {
    return this.isPaused(currentTick);
  }
}
