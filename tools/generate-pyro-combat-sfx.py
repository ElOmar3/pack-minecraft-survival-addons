#!/usr/bin/env python3
"""
Generador DSP fisico + post-procesado ffmpeg de los 8 SFX custom OGG Vorbis
para Pirotecnia Clandestina (resource_packs/pyro_combat_rp/sounds/fcx/pc/):

  1. combat_nuke.ogg     (~2.1s) — bombazo sismico subgrave con retumbo de escombros
  2. cluster_crack.ogg   (~1.3s) — fractura metalica + 4 detonaciones cortas
  3. rocket_whoosh.ogg   (~1.2s) — ignicion potente de cohete/bazuca veloz
  4. napalm_ignite.ogg   (~1.7s) — rugido de fuego liquido expandiendose
  5. mine_beep.ogg       (~0.6s) — pitido rapido de alarma antes de explotar
  6. homing_screech.ogg  (~1.1s) — silbido frenetico y agresivo (Buscapies)
  7. barrel_fuse.ogg     (~1.8s) — mecha gruesa chisporroteando con tension
  8. shrapnel_blast.ogg  (~0.9s) — disparo seco tipo trabuco/escopeta de polvora

Post-procesado obligatorio con ffmpeg:
  - Trim de silencio inicial
  - Normalizacion de pico a -1.0 dBFS
  - OGG Vorbis (libvorbis), mono (-ac 1), 22050 Hz (-ar 22050), -q:a 1.5
  - Verificacion con ffprobe + sound_definitions.json (format_version 1.14.0)
"""

from __future__ import annotations

import json
import math
import random
import shutil
import struct
import subprocess
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RP = ROOT / "resource_packs" / "pyro_combat_rp"
OUT_DIR = RP / "sounds" / "fcx" / "pc"
SND_DEF_PATH = RP / "sounds" / "sound_definitions.json"
TMP_DIR = ROOT / ".tmp" / "pc_sfx_raw"

SR = 44100
TARGET_PEAK_DBFS = -1.0
TARGET_PEAK_LIN = 10.0 ** (TARGET_PEAK_DBFS / 20.0)


class Biquad:
    __slots__ = ("b0", "b1", "b2", "a1", "a2", "z1", "z2")

    def __init__(self, mode: str, freq: float, q: float = 0.707, sr: int = SR):
        self.z1 = 0.0
        self.z2 = 0.0
        self.set_params(mode, freq, q, sr)

    def set_params(self, mode: str, freq: float, q: float = 0.707, sr: int = SR) -> None:
        fc = max(20.0, min(sr * 0.45, freq))
        w0 = 2.0 * math.pi * fc / sr
        cw = math.cos(w0)
        sw = math.sin(w0)
        alpha = sw / (2.0 * max(0.1, q))
        if mode == "lp":
            b0, b1, b2 = (1.0 - cw) * 0.5, 1.0 - cw, (1.0 - cw) * 0.5
        elif mode == "hp":
            b0, b1, b2 = (1.0 + cw) * 0.5, -(1.0 + cw), (1.0 + cw) * 0.5
        elif mode == "bp":
            b0, b1, b2 = alpha, 0.0, -alpha
        else:
            raise ValueError(f"Unsupported filter mode: {mode}")
        a0 = 1.0 + alpha
        a1 = -2.0 * cw
        a2 = 1.0 - alpha
        inv = 1.0 / a0
        self.b0, self.b1, self.b2 = b0 * inv, b1 * inv, b2 * inv
        self.a1, self.a2 = a1 * inv, a2 * inv

    def step(self, x: float) -> float:
        y = self.b0 * x + self.z1
        self.z1 = self.b1 * x - self.a1 * y + self.z2
        self.z2 = self.b2 * x - self.a2 * y
        return y


def soft_clip(x: float, drive: float = 1.0) -> float:
    return math.tanh(x * drive)


def apply_echo(buf: list[float], taps: list[tuple[float, float, float]]) -> list[float]:
    n = len(buf)
    out = list(buf)
    for delay_s, gain, lp_hz in taps:
        d = int(delay_s * SR)
        if d <= 0 or d >= n:
            continue
        flt = Biquad("lp", lp_hz, 0.707)
        for i in range(d, n):
            out[i] += flt.step(buf[i - d]) * gain
    return out


def fade_edges(buf: list[float], fi_s: float = 0.002, fo_s: float = 0.05) -> list[float]:
    n = len(buf)
    fi = min(n, int(fi_s * SR))
    fo = min(n, int(fo_s * SR))
    out = list(buf)
    for i in range(fi):
        out[i] *= i / max(1, fi)
    for i in range(fo):
        out[n - 1 - i] *= i / max(1, fo)
    return out


def normalize_peak(buf: list[float], target: float = TARGET_PEAK_LIN) -> list[float]:
    mx = max((abs(v) for v in buf), default=0.0)
    if mx < 1e-9:
        return buf
    sc = target / mx
    return [max(-0.999, min(0.999, v * sc)) for v in buf]


def synth_combat_nuke() -> list[float]:
    """1. combat_nuke (~2.1s): bombazo sismico subgrave con retumbo de escombros."""
    rng = random.Random(101)
    dur = 2.10
    n = int(dur * SR)
    buf = [0.0] * n
    lp_sub = Biquad("lp", 170.0, 0.9)
    lp_rumble = Biquad("lp", 360.0, 0.7)
    bp_crack = Biquad("bp", 1500.0, 0.8)
    ph1 = 0.0
    ph2 = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        f_sub = 28.0 + 115.0 * math.exp(-t / 0.055)
        ph1 += 2.0 * math.pi * f_sub / SR
        ph2 += 2.0 * math.pi * (f_sub * 0.5) / SR
        sub = (math.sin(ph1) * 0.85 + math.sin(ph2) * 0.45) * math.exp(-t / 0.42) * (1.0 - math.exp(-t / 0.003))
        crack = bp_crack.step(w) * math.exp(-t / 0.045) * 1.4
        rumble = lp_rumble.step(w) * math.exp(-t / 0.58) * 1.25
        sub_noise = lp_sub.step(w) * math.exp(-t / 0.75) * 0.9
        buf[i] = soft_clip(sub + crack + rumble + sub_noise, 1.45)
    # Escombros cayendo entre 0.25s y 1.5s
    for _ in range(42):
        t0 = rng.uniform(0.18, 1.45)
        idx = int(t0 * SR)
        flt = Biquad("bp", rng.uniform(450.0, 2600.0), 1.6)
        length = int(rng.uniform(0.012, 0.045) * SR)
        amp = rng.uniform(0.12, 0.36) * math.exp(-t0 / 0.85)
        for j in range(length):
            if idx + j >= n:
                break
            buf[idx + j] += flt.step(rng.uniform(-1.0, 1.0)) * amp * math.exp(-j / (length * 0.35))
    buf = apply_echo(buf, [(0.16, 0.28, 720.0), (0.34, 0.16, 480.0), (0.62, 0.08, 320.0)])
    return normalize_peak(fade_edges(buf, 0.001, 0.16))


def synth_cluster_crack() -> list[float]:
    """2. cluster_crack (~1.3s): fractura metalica seguida de 4 detonaciones cortas."""
    rng = random.Random(202)
    dur = 1.30
    n = int(dur * SR)
    buf = [0.0] * n
    # Fractura metalica inicial + burst
    bp_metal = Biquad("bp", 2400.0, 2.4)
    lp_boom = Biquad("lp", 900.0, 0.8)
    for i in range(int(0.26 * SR)):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        clang = (math.sin(2.0 * math.pi * 1380.0 * t) + 0.6 * math.sin(2.0 * math.pi * 2140.0 * t)) * math.exp(-t / 0.04)
        burst = lp_boom.step(w) * math.exp(-t / 0.08) * 1.1 + bp_metal.step(w) * math.exp(-t / 0.03) * 1.2
        buf[i] = soft_clip(clang * 0.55 + burst, 1.3)
    # 4 sub-detonaciones secas en secuencia cerrada
    for k, t0 in enumerate([0.28, 0.46, 0.65, 0.86]):
        idx = int(t0 * SR)
        ph = 0.0
        flt_bp = Biquad("bp", 1600.0 + k * 250.0, 1.1)
        flt_lp = Biquad("lp", 1100.0, 0.8)
        length = int(0.28 * SR)
        for j in range(length):
            if idx + j >= n:
                break
            tj = j / SR
            f0 = 65.0 + 110.0 * math.exp(-tj / 0.025)
            ph += 2.0 * math.pi * f0 / SR
            w = rng.uniform(-1.0, 1.0)
            pop = math.sin(ph) * math.exp(-tj / 0.065) * 0.8 + flt_bp.step(w) * math.exp(-tj / 0.022) * 1.1 + flt_lp.step(w) * math.exp(-tj / 0.09) * 0.9
            buf[idx + j] += soft_clip(pop, 1.3) * 0.85
    buf = apply_echo(buf, [(0.11, 0.22, 1200.0), (0.24, 0.11, 800.0)])
    return normalize_peak(fade_edges(buf, 0.001, 0.10))


def synth_rocket_whoosh() -> list[float]:
    """3. rocket_whoosh (~1.2s): ignicion potente de cohete/bazuca saliendo a toda velocidad."""
    rng = random.Random(303)
    dur = 1.20
    n = int(dur * SR)
    buf = [0.0] * n
    bp_thr = Biquad("bp", 1200.0, 0.7)
    lp_roar = Biquad("lp", 2400.0, 0.7)
    hp_air = Biquad("hp", 2800.0, 0.8)
    ph = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        if i % 64 == 0:
            # Barrido de filtro simula efecto Doppler del cohete alejandose
            fc = 2600.0 * math.exp(-t / 0.42) + 280.0
            lp_roar.set_params("lp", fc, 0.8)
            bp_thr.set_params("bp", 1700.0 * math.exp(-t / 0.48) + 340.0, 1.1)
        # Thump inicial de ignicion del tubo lanzador
        f_thump = 52.0 + 140.0 * math.exp(-t / 0.028)
        ph += 2.0 * math.pi * f_thump / SR
        thump = math.sin(ph) * math.exp(-t / 0.08) * (1.0 - math.exp(-t / 0.002))
        env = math.sin(min(1.0, t / 0.04) * math.pi * 0.5) * math.exp(-max(0.0, t - 0.04) / 0.36)
        roar = lp_roar.step(w) * 1.1 + bp_thr.step(w) * 0.9 + hp_air.step(w) * math.exp(-t / 0.18) * 0.5
        buf[i] = soft_clip(thump * 0.85 + roar * env, 1.3)
    return normalize_peak(fade_edges(buf, 0.001, 0.12))


def synth_napalm_ignite() -> list[float]:
    """4. napalm_ignite (~1.7s): rugido de fuego liquido expandiendose."""
    rng = random.Random(404)
    dur = 1.70
    n = int(dur * SR)
    buf = [0.0] * n
    lp_fire = Biquad("lp", 680.0, 0.7)
    bp_whoosh = Biquad("bp", 1100.0, 0.85)
    hp_crackle = Biquad("hp", 3200.0, 0.8)
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        if i % 96 == 0:
            mod = 1.0 + 0.32 * math.sin(2.0 * math.pi * 6.5 * t)
            lp_fire.set_params("lp", (520.0 + 900.0 * math.exp(-t / 0.45)) * mod, 0.75)
        swell = (1.0 - math.exp(-t / 0.06)) * math.exp(-max(0.0, t - 0.12) / 0.55)
        gust = 0.72 + 0.28 * math.sin(2.0 * math.pi * 4.2 * t + math.sin(2.0 * math.pi * 1.7 * t))
        body = lp_fire.step(w) * 1.45 + bp_whoosh.step(w) * 0.75
        crack = hp_crackle.step(w) * (0.45 if rng.random() < 0.08 else 0.14)
        buf[i] = soft_clip((body + crack) * swell * gust, 1.35)
    buf = apply_echo(buf, [(0.13, 0.20, 950.0)])
    return normalize_peak(fade_edges(buf, 0.003, 0.14))


def synth_mine_beep() -> list[float]:
    """5. mine_beep (~0.6s): pitido rapido de alarma antes de explotar."""
    dur = 0.60
    n = int(dur * SR)
    buf = [0.0] * n
    # 3 pitidos urgentes ascendentes (bi-bi-BEEP!)
    beeps = [(0.01, 0.11, 1480.0, 0.82), (0.17, 0.11, 1680.0, 0.88), (0.33, 0.22, 1980.0, 1.0)]
    for t0, blen, freq, amp in beeps:
        i0 = int(t0 * SR)
        cnt = int(blen * SR)
        for j in range(cnt):
            if i0 + j >= n:
                break
            tj = j / SR
            env = min(1.0, tj / 0.005) * min(1.0, (blen - tj) / 0.012)
            tone = math.sin(2.0 * math.pi * freq * tj) * 0.75 + math.sin(2.0 * math.pi * freq * 2.0 * tj) * 0.22
            buf[i0 + j] += tone * env * amp
    return normalize_peak(fade_edges(buf, 0.001, 0.04))


def synth_homing_screech() -> list[float]:
    """6. homing_screech (~1.1s): silbido frenetico y agresivo (Buscapies Perseguidor)."""
    rng = random.Random(606)
    dur = 1.10
    n = int(dur * SR)
    buf = [0.0] * n
    bp_hiss = Biquad("bp", 2800.0, 1.4)
    ph = 0.0
    for i in range(n):
        t = i / SR
        # Modulacion frenetica FM de silbido perseguidor
        f_whistle = 1350.0 + 720.0 * math.sin(2.0 * math.pi * 11.5 * t) + 340.0 * math.sin(2.0 * math.pi * 27.0 * t)
        ph += 2.0 * math.pi * f_whistle / SR
        whistle = math.sin(ph) * 0.65 + math.sin(ph * 1.98) * 0.25
        hiss = bp_hiss.step(rng.uniform(-1.0, 1.0)) * 0.55
        env = min(1.0, t / 0.025) * math.exp(-max(0.0, t - 0.15) / 0.45)
        buf[i] = soft_clip((whistle + hiss) * env, 1.25)
    return normalize_peak(fade_edges(buf, 0.002, 0.08))


def synth_barrel_fuse() -> list[float]:
    """7. barrel_fuse (~1.8s): mecha gruesa chisporroteando con tension."""
    rng = random.Random(707)
    dur = 1.80
    n = int(dur * SR)
    buf = [0.0] * n
    hp_sizz = Biquad("hp", 2600.0, 0.85)
    bp_mid = Biquad("bp", 1600.0, 1.1)
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        # Intensidad crece ligeramente hacia el final (tension)
        tension = 0.65 + 0.45 * (t / dur)
        sizz = hp_sizz.step(w) * 0.55 + bp_mid.step(w) * 0.35
        buf[i] = sizz * tension
    # Chisporroteos discretos de polvora
    for _ in range(95):
        t0 = rng.uniform(0.02, dur - 0.04)
        idx = int(t0 * SR)
        flt = Biquad("bp", rng.uniform(2200.0, 6800.0), 2.2)
        length = int(rng.uniform(0.003, 0.011) * SR)
        amp = rng.uniform(0.25, 0.72) * (0.7 + 0.5 * (t0 / dur))
        for j in range(length):
            if idx + j >= n:
                break
            buf[idx + j] += flt.step(rng.uniform(-1.0, 1.0)) * amp * math.exp(-j / (length * 0.3))
    return normalize_peak(fade_edges(buf, 0.005, 0.08))


def synth_shrapnel_blast() -> list[float]:
    """8. shrapnel_blast (~0.9s): disparo seco tipo trabuco/escopeta de polvora."""
    rng = random.Random(808)
    dur = 0.90
    n = int(dur * SR)
    buf = [0.0] * n
    bp_snap = Biquad("bp", 2200.0, 0.9)
    lp_punch = Biquad("lp", 760.0, 0.8)
    hp_pellets = Biquad("hp", 3600.0, 0.8)
    ph = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        f_p = 75.0 + 185.0 * math.exp(-t / 0.018)
        ph += 2.0 * math.pi * f_p / SR
        punch = math.sin(ph) * math.exp(-t / 0.055)
        crack = bp_snap.step(w) * math.exp(-t / 0.028) * 1.45
        body = lp_punch.step(w) * math.exp(-t / 0.11) * 1.15
        pellets = hp_pellets.step(w) * math.exp(-t / 0.14) * 0.55
        buf[i] = soft_clip(punch * 0.85 + crack + body + pellets, 1.5)
    buf = apply_echo(buf, [(0.09, 0.24, 1400.0), (0.21, 0.12, 850.0)])
    return normalize_peak(fade_edges(buf, 0.001, 0.08))


# --- FASE 2 SFX ---

def synth_flashbang_ring() -> list[float]:
    """9. flashbang_ring (~1.5s): chasquido seco super brillante + eco agudo breve."""
    rng = random.Random(909)
    dur = 1.50
    n = int(dur * SR)
    buf = [0.0] * n
    hp_snap = Biquad("hp", 3200.0, 0.7)
    bp_crack = Biquad("bp", 4800.0, 1.2)
    lp_punch = Biquad("lp", 480.0, 0.9)
    ph = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        # Chasquido seco ultrarrapido + pulso punch
        f_sub = 90.0 + 260.0 * math.exp(-t / 0.012)
        ph += 2.0 * math.pi * f_sub / SR
        snap = (hp_snap.step(w) * 1.5 + bp_crack.step(w) * 1.8) * math.exp(-t / 0.032)
        punch = math.sin(ph) * math.exp(-t / 0.045) * 0.7
        # Eco agudo breve limpio (2.95kHz + 4.42kHz armonico suave)
        ring_env = (1.0 - math.exp(-t / 0.012)) * math.exp(-t / 0.42)
        ring = (math.sin(2.0 * math.pi * 2950.0 * t) * 0.28 + math.sin(2.0 * math.pi * 4420.0 * t) * 0.10) * ring_env
        buf[i] = soft_clip(snap + punch + ring, 1.35)
    buf = apply_echo(buf, [(0.11, 0.25, 3600.0), (0.26, 0.12, 2400.0)])
    return normalize_peak(fade_edges(buf, 0.001, 0.14))


def synth_cryo_shatter() -> list[float]:
    """10. cryo_shatter (~1.4s): estallido cristalino de hielo rompiendose + rafaga gelida."""
    rng = random.Random(1010)
    dur = 1.40
    n = int(dur * SR)
    buf = [0.0] * n
    bp_wind = Biquad("bp", 1800.0, 0.85)
    hp_frost = Biquad("hp", 3600.0, 0.7)
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        if i % 64 == 0:
            bp_wind.set_params("bp", 2400.0 * math.exp(-t / 0.55) + 750.0, 1.0)
        burst = math.exp(-t / 0.06) * 0.9
        gust = (1.0 - math.exp(-t / 0.03)) * math.exp(-t / 0.52)
        buf[i] = (bp_wind.step(w) * 1.15 + hp_frost.step(w) * 0.6) * (burst + gust * 0.65)
    # 28 fragmentos cristalinos tintineantes
    for k in range(28):
        t0 = 0.005 + (k ** 1.35) * 0.014
        if t0 >= dur - 0.12:
            break
        idx = int(t0 * SR)
        f1 = rng.uniform(2200.0, 5600.0)
        f2 = f1 * rng.uniform(1.38, 1.72)
        length = int(rng.uniform(0.05, 0.18) * SR)
        amp = rng.uniform(0.18, 0.45) * math.exp(-t0 / 0.55)
        for j in range(length):
            if idx + j >= n:
                break
            tj = j / SR
            env = (1.0 - math.exp(-tj / 0.0015)) * math.exp(-tj / rng.uniform(0.022, 0.055))
            tone = math.sin(2.0 * math.pi * f1 * tj) * 0.65 + math.sin(2.0 * math.pi * f2 * tj) * 0.35
            buf[idx + j] += tone * env * amp
    buf = apply_echo(buf, [(0.08, 0.24, 4200.0), (0.19, 0.12, 3000.0)])
    return normalize_peak(fade_edges(buf, 0.001, 0.12))


def synth_shockwave_boom() -> list[float]:
    """11. shockwave_boom (~1.1s): golpe neumatico subgrave de onda de choque."""
    rng = random.Random(1111)
    dur = 1.10
    n = int(dur * SR)
    buf = [0.0] * n
    lp_air = Biquad("lp", 920.0, 0.85)
    bp_whoosh = Biquad("bp", 680.0, 0.9)
    ph = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        if i % 64 == 0:
            bp_whoosh.set_params("bp", 1250.0 * math.exp(-t / 0.18) + 180.0, 1.1)
        f_sub = 34.0 + 185.0 * math.exp(-t / 0.032)
        ph += 2.0 * math.pi * f_sub / SR
        thump = math.sin(ph) * math.exp(-t / 0.22) * (1.0 - math.exp(-t / 0.002))
        wave_noise = (lp_air.step(w) * 1.1 + bp_whoosh.step(w) * 0.95) * math.exp(-t / 0.19)
        buf[i] = soft_clip(thump * 1.2 + wave_noise, 1.45)
    buf = apply_echo(buf, [(0.12, 0.22, 650.0), (0.28, 0.10, 420.0)])
    return normalize_peak(fade_edges(buf, 0.001, 0.10))


def synth_torpedo_detonate() -> list[float]:
    """12. torpedo_detonate (~1.6s): explosion sorda y profunda bajo el agua con burbujeo."""
    rng = random.Random(1212)
    dur = 1.60
    n = int(dur * SR)
    buf = [0.0] * n
    lp_depth = Biquad("lp", 240.0, 0.95)
    lp_water = Biquad("lp", 520.0, 0.75)
    ph = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        f_sub = 26.0 + 95.0 * math.exp(-t / 0.065)
        ph += 2.0 * math.pi * f_sub / SR
        sub = math.sin(ph) * math.exp(-t / 0.45) * (1.0 - math.exp(-t / 0.004))
        thud = lp_depth.step(w) * math.exp(-t / 0.48) * 1.45 + lp_water.step(w) * math.exp(-t / 0.35) * 0.75
        buf[i] = soft_clip(sub * 1.15 + thud, 1.35)
    # Burbujeo ascendente post-detonacion entre 0.14s y 1.35s
    for _ in range(36):
        t0 = rng.uniform(0.14, 1.32)
        idx = int(t0 * SR)
        f0 = rng.uniform(280.0, 740.0)
        blen = rng.uniform(0.025, 0.065)
        cnt = int(blen * SR)
        amp = rng.uniform(0.10, 0.28) * math.exp(-(t0 - 0.14) / 0.75)
        bph = 0.0
        for j in range(cnt):
            if idx + j >= n:
                break
            tj = j / SR
            f_cur = f0 + 480.0 * (tj / blen)
            bph += 2.0 * math.pi * f_cur / SR
            env = math.sin(math.pi * (tj / blen))
            buf[idx + j] += math.sin(bph) * env * amp
    buf = apply_echo(buf, [(0.18, 0.25, 380.0), (0.39, 0.13, 280.0)])
    return normalize_peak(fade_edges(buf, 0.002, 0.14))


def synth_c4_click_arm() -> list[float]:
    """13. c4_click_arm (~0.5s): clic tactico de detonador + confirmacion electronica corta."""
    rng = random.Random(1313)
    dur = 0.50
    n = int(dur * SR)
    buf = [0.0] * n
    bp_click = Biquad("bp", 2600.0, 1.8)
    # Clic mecanico inicial 0.00..0.04s
    for i in range(int(0.045 * SR)):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        click = bp_click.step(w) * math.exp(-t / 0.006) * 1.5
        thock = math.sin(2.0 * math.pi * 420.0 * t) * math.exp(-t / 0.008) * 0.6
        buf[i] = soft_clip(click + thock, 1.3)
    # Doble confirmacion electronica nitida ("bip-BIP!")
    for t0, blen, freq, amp in [(0.075, 0.075, 1760.0, 0.72), (0.175, 0.14, 2349.0, 0.92)]:
        i0 = int(t0 * SR)
        cnt = int(blen * SR)
        for j in range(cnt):
            if i0 + j >= n:
                break
            tj = j / SR
            env = min(1.0, tj / 0.003) * min(1.0, (blen - tj) / 0.012)
            tone = math.sin(2.0 * math.pi * freq * tj) * 0.8 + math.sin(2.0 * math.pi * freq * 2.0 * tj) * 0.16
            buf[i0 + j] += tone * env * amp
    return normalize_peak(fade_edges(buf, 0.001, 0.04))


def synth_airstrike_siren() -> list[float]:
    """14. airstrike_siren (~2.2s): silbido descendente dramatico de misiles cayendo del cielo."""
    rng = random.Random(1414)
    dur = 2.20
    n = int(dur * SR)
    buf = [0.0] * n
    bp_air = Biquad("bp", 1600.0, 1.1)
    # 3 misiles superpuestos descendiendo con efecto Doppler y turbulencia de aire
    missiles = [(0.0, 1.75, 1950.0, 390.0, 0.85), (0.28, 1.80, 2150.0, 420.0, 0.72), (0.56, 1.60, 1800.0, 350.0, 0.68)]
    for t0, mlen, f_start, f_end, amp in missiles:
        i0 = int(t0 * SR)
        cnt = int(mlen * SR)
        ph = 0.0
        for j in range(cnt):
            if i0 + j >= n:
                break
            tj = j / SR
            u = tj / mlen
            f_cur = f_start * ((f_end / f_start) ** (u ** 0.85))
            ph += 2.0 * math.pi * f_cur / SR
            env = math.sin(min(1.0, tj / 0.12) * math.pi * 0.5) * (1.0 - math.pow(u, 3.0))
            whistle = math.sin(ph) * 0.62 + math.sin(ph * 2.01) * 0.18
            w = rng.uniform(-1.0, 1.0)
            rush = bp_air.step(w) * (0.25 + 0.45 * u)
            buf[i0 + j] += (whistle + rush) * env * amp
    buf = apply_echo(buf, [(0.14, 0.18, 1800.0)])
    return normalize_peak(fade_edges(buf, 0.008, 0.18))


# --- FASE 3 SFX ---

def synth_void_implode() -> list[float]:
    """15. void_implode (~2.2s): succion grave en reversa -> corte seco -> implosion subgrave brutal."""
    rng = random.Random(1515)
    dur = 2.20
    n = int(dur * SR)
    buf = [0.0] * n
    lp_suc = Biquad("lp", 320.0, 0.9)
    bp_vort = Biquad("bp", 420.0, 1.4)
    # 0.00..1.05s: succion ascendente grave y turbulencia en reversa
    suc_end = int(1.05 * SR)
    ph = 0.0
    for i in range(suc_end):
        t = i / SR
        u = t / 1.05
        if i % 64 == 0:
            lp_suc.set_params("lp", 180.0 + 1600.0 * (u ** 2.2), 0.9)
            bp_vort.set_params("bp", 220.0 + 950.0 * (u ** 1.8), 1.5)
        f_rev = 38.0 + 160.0 * (u ** 2.4)
        ph += 2.0 * math.pi * f_rev / SR
        w = rng.uniform(-1.0, 1.0)
        env = (u ** 1.6) * (1.0 if u < 0.94 else max(0.0, (1.0 - u) / 0.06))
        suction = (math.sin(ph) * 0.65 + lp_suc.step(w) * 1.1 + bp_vort.step(w) * 0.85) * env
        buf[i] = soft_clip(suction, 1.35)
    # 1.05..1.14s: silencio tenso (vacio de corte seco)
    # 1.14..2.20s: implosion subgrave brutal con barrido inverso + choque
    imp_idx = int(1.14 * SR)
    lp_boom = Biquad("lp", 160.0, 0.95)
    bp_tear = Biquad("bp", 1300.0, 1.1)
    ph1 = 0.0
    ph2 = 0.0
    for j in range(n - imp_idx):
        tj = j / SR
        w = rng.uniform(-1.0, 1.0)
        f_sub = 24.0 + 145.0 * math.exp(-tj / 0.048)
        ph1 += 2.0 * math.pi * f_sub / SR
        ph2 += 2.0 * math.pi * (f_sub * 0.5) / SR
        sub = (math.sin(ph1) * 0.95 + math.sin(ph2) * 0.55) * math.exp(-tj / 0.44) * (1.0 - math.exp(-tj / 0.002))
        tear = bp_tear.step(w) * math.exp(-tj / 0.045) * 1.35
        rumble = lp_boom.step(w) * math.exp(-tj / 0.58) * 1.25
        buf[imp_idx + j] += soft_clip(sub + tear + rumble, 1.55)
    buf = apply_echo(buf, [(0.17, 0.24, 620.0), (0.36, 0.12, 380.0)])
    return normalize_peak(fade_edges(buf, 0.004, 0.15))


def synth_tesla_zap() -> list[float]:
    """16. tesla_zap (~1.4s): descarga electrica chispeante + trueno seco."""
    rng = random.Random(1616)
    dur = 1.40
    n = int(dur * SR)
    buf = [0.0] * n
    bp_z1 = Biquad("bp", 2600.0, 2.2)
    bp_z2 = Biquad("bp", 4400.0, 2.6)
    lp_thun = Biquad("lp", 320.0, 0.85)
    # Arco electrico inicial rasposo (saw-like + bursts de chispa)
    ph = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        # Zumbido 120Hz + armonicos impares tipico de arco Tesla
        f_arc = 115.0 + 42.0 * math.sin(2.0 * math.pi * 28.0 * t)
        ph += 2.0 * math.pi * f_arc / SR
        buzz = (math.sin(ph) + 0.55 * math.sin(ph * 3.0) + 0.35 * math.sin(ph * 5.0)) * 0.42
        arc_env = math.exp(-t / 0.22) * (0.7 + 0.3 * math.sin(2.0 * math.pi * 45.0 * t))
        sparks = (bp_z1.step(w) * 1.2 + bp_z2.step(w) * 1.1) * math.exp(-t / 0.14)
        # Trueno seco tras 0.04s
        t_th = max(0.0, t - 0.035)
        th_env = (1.0 - math.exp(-t_th / 0.008)) * math.exp(-t_th / 0.42) if t >= 0.035 else 0.0
        thunder = lp_thun.step(w) * th_env * 1.45
        buf[i] = soft_clip((buzz * arc_env + sparks) * 0.95 + thunder, 1.45)
    # Crepitaciones electricas finas
    for _ in range(18):
        t0 = rng.uniform(0.01, 0.55)
        idx = int(t0 * SR)
        flt = Biquad("bp", rng.uniform(3000.0, 6500.0), 2.5)
        length = int(rng.uniform(0.004, 0.014) * SR)
        amp = rng.uniform(0.25, 0.65) * math.exp(-t0 / 0.35)
        for j in range(length):
            if idx + j >= n:
                break
            buf[idx + j] += flt.step(rng.uniform(-1.0, 1.0)) * amp * math.exp(-j / (length * 0.3))
    buf = apply_echo(buf, [(0.12, 0.22, 1600.0), (0.28, 0.11, 900.0)])
    return normalize_peak(fade_edges(buf, 0.001, 0.12))


def synth_seismic_quake() -> list[float]:
    """17. seismic_quake (~1.9s): retumbo tectonico profundo con roca fracturandose."""
    rng = random.Random(1717)
    dur = 1.90
    n = int(dur * SR)
    buf = [0.0] * n
    lp_sub = Biquad("lp", 135.0, 0.9)
    lp_rock = Biquad("lp", 480.0, 0.75)
    ph1 = 0.0
    ph2 = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        f1 = 29.0 + 48.0 * math.exp(-t / 0.08) + 5.0 * math.sin(2.0 * math.pi * 7.5 * t)
        ph1 += 2.0 * math.pi * f1 / SR
        ph2 += 2.0 * math.pi * (f1 * 0.58) / SR
        pulse = 0.65 + 0.35 * math.sin(2.0 * math.pi * 5.2 * t)
        env = (1.0 - math.exp(-t / 0.012)) * math.exp(-max(0.0, t - 0.15) / 0.72)
        sub = (math.sin(ph1) * 0.7 + math.sin(ph2) * 0.5) * env * pulse
        rumble = (lp_sub.step(w) * 1.4 + lp_rock.step(w) * 0.85) * env * pulse
        buf[i] = soft_clip(sub + rumble, 1.45)
    # 24 fracturas secas de roca y grava cayendo
    for _ in range(26):
        t0 = rng.uniform(0.04, 1.45)
        idx = int(t0 * SR)
        flt = Biquad("bp", rng.uniform(280.0, 1650.0), 1.3)
        length = int(rng.uniform(0.015, 0.055) * SR)
        amp = rng.uniform(0.18, 0.52) * math.exp(-t0 / 0.85)
        for j in range(length):
            if idx + j >= n:
                break
            buf[idx + j] += flt.step(rng.uniform(-1.0, 1.0)) * amp * math.exp(-j / (length * 0.32))
    buf = apply_echo(buf, [(0.15, 0.24, 520.0), (0.33, 0.12, 340.0)])
    return normalize_peak(fade_edges(buf, 0.002, 0.16))


def synth_orbital_charge() -> list[float]:
    """18. orbital_charge (~2.5s): carga energetica ascendente -> descarga colosal."""
    rng = random.Random(1818)
    dur = 2.50
    n = int(dur * SR)
    buf = [0.0] * n
    bp_hum = Biquad("bp", 420.0, 1.4)
    # 0.00..1.35s: turbina/rayo orbital cargando hacia arriba
    chg_end = int(1.35 * SR)
    ph_a = 0.0
    ph_b = 0.0
    for i in range(chg_end):
        t = i / SR
        u = t / 1.35
        f_a = 180.0 * (2.0 ** (u * 2.85))  # 180Hz -> ~1300Hz
        f_b = f_a * 1.5
        ph_a += 2.0 * math.pi * f_a / SR
        ph_b += 2.0 * math.pi * f_b / SR
        if i % 64 == 0:
            bp_hum.set_params("bp", 350.0 + 2600.0 * (u ** 1.5), 1.5)
        env = (0.15 + 0.85 * (u ** 1.5)) * (1.0 if u < 0.96 else max(0.0, (1.0 - u) / 0.04))
        shimmer = math.sin(ph_a) * 0.55 + math.sin(ph_b) * 0.35 + bp_hum.step(rng.uniform(-1.0, 1.0)) * 0.65
        buf[i] = soft_clip(shimmer * env * 0.85, 1.25)
    # 1.35..2.50s: descarga laser solar colosal + impacto subgrave
    boom_idx = int(1.35 * SR)
    lp_beam = Biquad("lp", 340.0, 0.9)
    bp_laser = Biquad("bp", 1450.0, 1.2)
    ph1 = 0.0
    ph2 = 0.0
    for j in range(n - boom_idx):
        tj = j / SR
        w = rng.uniform(-1.0, 1.0)
        f_sub = 28.0 + 180.0 * math.exp(-tj / 0.042)
        f_zap = 1900.0 * math.exp(-tj / 0.18) + 140.0
        ph1 += 2.0 * math.pi * f_sub / SR
        ph2 += 2.0 * math.pi * f_zap / SR
        sub = math.sin(ph1) * math.exp(-tj / 0.45) * (1.0 - math.exp(-tj / 0.002))
        zap = math.sin(ph2) * math.exp(-tj / 0.16) * 0.65
        noise = lp_beam.step(w) * math.exp(-tj / 0.52) * 1.3 + bp_laser.step(w) * math.exp(-tj / 0.22) * 1.15
        buf[boom_idx + j] += soft_clip(sub + zap + noise, 1.5)
    buf = apply_echo(buf, [(0.14, 0.24, 1400.0), (0.31, 0.13, 820.0)])
    return normalize_peak(fade_edges(buf, 0.004, 0.16))


def synth_plasma_bounce() -> list[float]:
    """19. plasma_bounce (~0.8s): rebote energetico resonante + chispazo de plasma."""
    rng = random.Random(1919)
    dur = 0.80
    n = int(dur * SR)
    buf = [0.0] * n
    bp_zap = Biquad("bp", 2600.0, 1.6)
    ph = 0.0
    ph_fm = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        # Barrido elastico descendente-rebote ("bwoing-ZAP")
        f_car = 185.0 + 620.0 * math.exp(-t / 0.06) + 140.0 * math.sin(2.0 * math.pi * 16.0 * t) * math.exp(-t / 0.25)
        ph += 2.0 * math.pi * f_car / SR
        ph_fm += 2.0 * math.pi * (f_car * 2.4) / SR
        boing = math.sin(ph + 0.85 * math.sin(ph_fm) * math.exp(-t / 0.12)) * math.exp(-t / 0.22)
        spark = bp_zap.step(w) * math.exp(-t / 0.045) * 1.3
        buf[i] = soft_clip(boing * 0.95 + spark, 1.4)
    buf = apply_echo(buf, [(0.09, 0.24, 1900.0), (0.21, 0.11, 1200.0)])
    return normalize_peak(fade_edges(buf, 0.001, 0.08))


def synth_swarm_whine() -> list[float]:
    """20. swarm_whine (~1.5s): coro agudo de multiples micro-cohetes silbando."""
    rng = random.Random(2020)
    dur = 1.50
    n = int(dur * SR)
    buf = [0.0] * n
    bp_air = Biquad("bp", 2400.0, 1.1)
    # 6 voces desfasadas de micro-misiles acelerando en enjambre
    voices = [
        (0.00, 1.15, 1180.0, 2650.0, 0.42, 19.0),
        (0.05, 1.25, 1340.0, 2950.0, 0.40, 23.0),
        (0.11, 1.20, 1520.0, 2400.0, 0.38, 17.0),
        (0.16, 1.25, 1080.0, 2820.0, 0.40, 26.0),
        (0.22, 1.18, 1680.0, 3150.0, 0.36, 21.0),
        (0.28, 1.15, 1420.0, 2520.0, 0.36, 29.0),
    ]
    for t0, vlen, f0, f1, amp, wob in voices:
        i0 = int(t0 * SR)
        cnt = int(vlen * SR)
        ph = 0.0
        for j in range(cnt):
            if i0 + j >= n:
                break
            tj = j / SR
            u = tj / vlen
            f_cur = f0 + (f1 - f0) * (1.0 - math.exp(-u * 2.5)) + 160.0 * math.sin(2.0 * math.pi * wob * tj)
            ph += 2.0 * math.pi * f_cur / SR
            env = math.sin(min(1.0, tj / 0.04) * math.pi * 0.5) * math.exp(-max(0.0, tj - 0.15) / 0.48)
            buf[i0 + j] += (math.sin(ph) * 0.72 + math.sin(ph * 2.0) * 0.18) * env * amp
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        rush = bp_air.step(w) * (1.0 - math.exp(-t / 0.05)) * math.exp(-t / 0.55) * 0.65
        buf[i] = soft_clip(buf[i] + rush, 1.3)
    buf = apply_echo(buf, [(0.10, 0.18, 2200.0)])
    return normalize_peak(fade_edges(buf, 0.002, 0.12))


# --- FASE 4A SFX ---

def synth_wheel_whirl() -> list[float]:
    """21. wheel_whirl (~1.8s): silbido rotatorio acelerado con chisporroteo pirotecnico."""
    rng = random.Random(2121)
    dur = 1.80
    n = int(dur * SR)
    buf = [0.0] * n
    bp_whoosh = Biquad("bp", 750.0, 1.2)
    bp_spark = Biquad("bp", 3800.0, 2.0)
    ph_spin = 0.0
    ph_tone = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        w = rng.uniform(-1.0, 1.0)
        spin_hz = 3.2 + 12.5 * (u ** 1.35)
        ph_spin += 2.0 * math.pi * spin_hz / SR
        doppler = 0.55 + 0.45 * math.sin(ph_spin)
        f_tone = (240.0 + 520.0 * u) * (1.0 + 0.18 * math.sin(ph_spin))
        ph_tone += 2.0 * math.pi * f_tone / SR
        if i % 64 == 0:
            bp_whoosh.set_params("bp", 550.0 + 1600.0 * doppler + 600.0 * u, 1.3)
        env = math.sin(min(1.0, t / 0.10) * math.pi * 0.5) * (1.0 - max(0.0, (u - 0.78) / 0.22) ** 1.5)
        whirl = (bp_whoosh.step(w) * (0.9 + 0.7 * doppler) + math.sin(ph_tone) * 0.28 * doppler) * env
        buf[i] = soft_clip(whirl, 1.35)
    # Chisporroteo pirotecnico sincronizado con los giros
    for _ in range(34):
        t0 = rng.uniform(0.05, 1.68)
        idx = int(t0 * SR)
        length = int(rng.uniform(0.008, 0.022) * SR)
        amp = rng.uniform(0.22, 0.55)
        for j in range(length):
            if idx + j >= n:
                break
            buf[idx + j] += bp_spark.step(rng.uniform(-1.0, 1.0)) * amp * math.exp(-j / (length * 0.35))
    return normalize_peak(fade_edges(buf, 0.004, 0.10))


def synth_dragon_roar() -> list[float]:
    """22. dragon_roar (~1.9s): bramido pirotecnico de fuego + silbido aereo agudo."""
    rng = random.Random(2222)
    dur = 1.90
    n = int(dur * SR)
    buf = [0.0] * n
    lp_fire = Biquad("lp", 420.0, 0.85)
    bp_roar = Biquad("bp", 680.0, 1.5)
    ph_low = 0.0
    ph_sky = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        w = rng.uniform(-1.0, 1.0)
        f_low = 72.0 + 48.0 * math.sin(2.0 * math.pi * 6.5 * t) * math.exp(-t / 1.1)
        f_sky = 980.0 + 1350.0 * math.sin(min(1.0, u * 1.3) * math.pi * 0.5) - 420.0 * (u ** 2)
        ph_low += 2.0 * math.pi * f_low / SR
        ph_sky += 2.0 * math.pi * f_sky / SR
        if i % 64 == 0:
            bp_roar.set_params("bp", 420.0 + 950.0 * math.exp(-t / 0.65), 1.4)
        env_roar = (1.0 - math.exp(-t / 0.035)) * math.exp(-max(0.0, t - 0.25) / 0.68)
        env_whistle = math.sin(min(1.0, t / 0.08) * math.pi * 0.5) * math.exp(-max(0.0, t - 0.18) / 0.72)
        flame = (lp_fire.step(w) * 1.25 + bp_roar.step(w) * 1.1 + (math.sin(ph_low) + 0.5 * math.sin(ph_low * 2.0)) * 0.45) * env_roar
        whistle = (math.sin(ph_sky) * 0.45 + math.sin(ph_sky * 2.01) * 0.14) * env_whistle
        buf[i] = soft_clip(flame + whistle, 1.45)
    buf = apply_echo(buf, [(0.14, 0.22, 1100.0), (0.31, 0.11, 700.0)])
    return normalize_peak(fade_edges(buf, 0.004, 0.14))


def synth_laser_hum() -> list[float]:
    """23. laser_hum (~1.6s): zumbido prismatico cristalino/laser rotando."""
    rng = random.Random(2323)
    dur = 1.60
    n = int(dur * SR)
    buf = [0.0] * n
    bp_beam = Biquad("bp", 1850.0, 1.9)
    ph1 = 0.0
    ph2 = 0.0
    ph_fm = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        lfo = 0.65 + 0.35 * math.sin(2.0 * math.pi * (4.0 + 3.0 * u) * t)
        f1 = 220.0 + 30.0 * math.sin(2.0 * math.pi * 8.0 * t)
        f2 = 880.0 + 180.0 * math.sin(2.0 * math.pi * 5.0 * t)
        ph1 += 2.0 * math.pi * f1 / SR
        ph2 += 2.0 * math.pi * f2 / SR
        ph_fm += 2.0 * math.pi * 440.0 / SR
        env = math.sin(min(1.0, t / 0.06) * math.pi * 0.5) * (1.0 - max(0.0, (u - 0.80) / 0.20) ** 1.5)
        core = math.sin(ph1 + 0.6 * math.sin(ph_fm)) * 0.55 + math.sin(ph2) * 0.38 + math.sin(ph2 * 1.5) * 0.22
        shimmer = bp_beam.step(rng.uniform(-1.0, 1.0)) * 0.48
        buf[i] = soft_clip((core + shimmer) * lfo * env, 1.3)
    buf = apply_echo(buf, [(0.11, 0.20, 2200.0)])
    return normalize_peak(fade_edges(buf, 0.003, 0.12))


def synth_toxic_hiss() -> list[float]:
    """24. toxic_hiss (~1.7s): fuga presurizada de gas acido burbujeando."""
    rng = random.Random(2424)
    dur = 1.70
    n = int(dur * SR)
    buf = [0.0] * n
    bp_gas = Biquad("bp", 3100.0, 0.9)
    bp_sub = Biquad("bp", 1100.0, 1.4)
    for i in range(n):
        t = i / SR
        u = t / dur
        w = rng.uniform(-1.0, 1.0)
        if i % 64 == 0:
            bp_gas.set_params("bp", 3400.0 - 1500.0 * u, 0.95)
        env = (1.0 - math.exp(-t / 0.015)) * math.exp(-max(0.0, t - 0.12) / 0.72)
        hiss = (bp_gas.step(w) * 1.1 + bp_sub.step(w) * 0.7) * env
        buf[i] = soft_clip(hiss, 1.3)
    # 22 burbujas acidas con barrido ascendente corto ("bloop")
    for _ in range(22):
        t0 = rng.uniform(0.06, 1.35)
        idx = int(t0 * SR)
        blen = rng.uniform(0.025, 0.055)
        cnt = int(blen * SR)
        f0 = rng.uniform(320.0, 720.0)
        bph = 0.0
        amp = rng.uniform(0.24, 0.52) * math.exp(-t0 / 1.1)
        for j in range(cnt):
            if idx + j >= n:
                break
            tj = j / SR
            f_cur = f0 * (1.0 + 1.45 * (tj / blen))
            bph += 2.0 * math.pi * f_cur / SR
            env_b = math.sin(math.pi * (tj / blen))
            buf[idx + j] += math.sin(bph) * env_b * amp
    return normalize_peak(fade_edges(buf, 0.002, 0.14))


def synth_catapult_boing() -> list[float]:
    """25. catapult_boing (~0.9s): golpe mecanico de resorte + disparo neumatico."""
    rng = random.Random(2525)
    dur = 0.90
    n = int(dur * SR)
    buf = [0.0] * n
    bp_mech = Biquad("bp", 1700.0, 1.8)
    ph = 0.0
    ph2 = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        # Golpe seco + rebote elastico de resorte metalico vibrando
        f_spring = 145.0 + 290.0 * (1.0 - math.exp(-t / 0.08)) + 52.0 * math.sin(2.0 * math.pi * 24.0 * t) * math.exp(-t / 0.25)
        ph += 2.0 * math.pi * f_spring / SR
        ph2 += 2.0 * math.pi * (f_spring * 2.52) / SR
        spring = (math.sin(ph) * 0.78 + math.sin(ph2) * 0.34) * math.exp(-t / 0.32) * (1.0 - math.exp(-t / 0.002))
        clack = bp_mech.step(w) * math.exp(-t / 0.018) * 1.4
        pneumatic = math.sin(2.0 * math.pi * (92.0 * math.exp(-t / 0.06) + 45.0) * t) * math.exp(-t / 0.12) * 0.65
        buf[i] = soft_clip(spring + clack + pneumatic, 1.4)
    buf = apply_echo(buf, [(0.09, 0.18, 1200.0)])
    return normalize_peak(fade_edges(buf, 0.001, 0.09))


def synth_chrono_tick() -> list[float]:
    """26. chrono_tick (~2.0s): desaceleracion temporal grave + tictac cristalino acelerandose hasta el corte."""
    rng = random.Random(2626)
    dur = 2.00
    n = int(dur * SR)
    buf = [0.0] * n
    lp_warp = Biquad("lp", 360.0, 1.0)
    # Desaceleracion temporal inicial ("BWOOOMMM" descendente)
    ph_warp = 0.0
    for i in range(int(0.85 * SR)):
        t = i / SR
        u = t / 0.85
        f_w = 240.0 * math.exp(-u * 1.65) + 44.0
        ph_warp += 2.0 * math.pi * f_w / SR
        env_w = (1.0 - math.exp(-t / 0.015)) * math.exp(-u / 0.55)
        warp = (math.sin(ph_warp) * 0.75 + math.sin(ph_warp * 0.5) * 0.45 + lp_warp.step(rng.uniform(-1.0, 1.0)) * 0.5) * env_w
        buf[i] += soft_clip(warp, 1.3)
    # Tictacs cristalinos acelerandose hasta corte final en 1.86s
    tick_times = [0.18, 0.52, 0.80, 1.04, 1.24, 1.40, 1.53, 1.64, 1.73, 1.80, 1.86]
    for ti, t0 in enumerate(tick_times):
        idx = int(t0 * SR)
        f_bell = 1480.0 + ti * 115.0 if ti < len(tick_times) - 1 else 2960.0
        tlen = int((0.06 if ti < len(tick_times) - 1 else 0.14) * SR)
        amp = 0.55 + 0.04 * ti
        for j in range(tlen):
            if idx + j >= n:
                break
            tj = j / SR
            env_t = math.exp(-tj / (0.014 if ti < len(tick_times) - 1 else 0.038))
            tone = math.sin(2.0 * math.pi * f_bell * tj) * 0.72 + math.sin(2.0 * math.pi * f_bell * 2.0 * tj) * 0.25
            buf[idx + j] += tone * env_t * amp
    buf = apply_echo(buf, [(0.12, 0.22, 1600.0)])
    return normalize_peak(fade_edges(buf, 0.002, 0.10))


# --- FASE 4B SFX ---

def synth_drone_buzz() -> list[float]:
    """27. drone_buzz (~1.5s): zumbido agudo de rotores acelerando en picada."""
    rng = random.Random(2727)
    dur = 1.50
    n = int(dur * SR)
    buf = [0.0] * n
    bp_prop = Biquad("bp", 1200.0, 1.4)
    ph_main = 0.0
    ph_blade = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        # Acelera de ~165 Hz a ~480 Hz en picada final
        f_motor = 165.0 + 315.0 * (u ** 1.65)
        blade_hz = 46.0 + 78.0 * (u ** 1.4)
        ph_main += 2.0 * math.pi * f_motor / SR
        ph_blade += 2.0 * math.pi * blade_hz / SR
        mod = 0.65 + 0.35 * math.sin(ph_blade)
        if i % 64 == 0:
            bp_prop.set_params("bp", 950.0 + 1850.0 * (u ** 1.4), 1.3)
        motor = (
            math.sin(ph_main) * 0.42
            + math.sin(ph_main * 2.0) * 0.32
            + math.sin(ph_main * 3.0) * 0.16
        ) * mod
        wind = bp_prop.step(rng.uniform(-1.0, 1.0)) * (0.45 + 0.75 * u)
        env = math.sin(min(1.0, t / 0.08) * math.pi * 0.5) * (1.0 - max(0.0, (u - 0.85) / 0.15) ** 1.4)
        buf[i] = soft_clip((motor + wind) * env, 1.35)
    return normalize_peak(fade_edges(buf, 0.004, 0.09))


def synth_portal_warp() -> list[float]:
    """28. portal_warp (~1.6s): distorsion dimensional grave-aguda con eco espacial."""
    rng = random.Random(2828)
    dur = 1.60
    n = int(dur * SR)
    buf = [0.0] * n
    bp_void = Biquad("bp", 880.0, 1.6)
    ph1 = 0.0
    ph2 = 0.0
    ph_sub = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        f_sub = 58.0 + 95.0 * math.sin(math.pi * u)
        f_fm = 290.0 + 760.0 * math.exp(-abs(u - 0.38) * 5.2)
        ph_sub += 2.0 * math.pi * f_sub / SR
        ph1 += 2.0 * math.pi * f_fm / SR
        ph2 += 2.0 * math.pi * (f_fm * 1.498) / SR
        warp = (
            math.sin(ph1 + 1.35 * math.sin(ph2)) * 0.62
            + math.sin(ph_sub) * 0.72
            + bp_void.step(rng.uniform(-1.0, 1.0)) * 0.55
        )
        env = (1.0 - math.exp(-t / 0.04)) * math.exp(-max(0.0, t - 0.28) / 0.62)
        buf[i] = soft_clip(warp * env, 1.4)
    buf = apply_echo(buf, [(0.11, 0.28, 1750.0), (0.24, 0.18, 1200.0), (0.41, 0.10, 820.0)])
    return normalize_peak(fade_edges(buf, 0.004, 0.14))


def synth_turret_fire() -> list[float]:
    """29. turret_fire (~0.7s): disparo mecanico seco de canon pirotecnico + silbido corto."""
    rng = random.Random(2929)
    dur = 0.70
    n = int(dur * SR)
    buf = [0.0] * n
    bp_mech = Biquad("bp", 1900.0, 1.8)
    bp_air = Biquad("bp", 2600.0, 1.2)
    ph_thump = 0.0
    ph_whist = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        f_th = 52.0 + 185.0 * math.exp(-t / 0.025)
        f_wh = 1650.0 - 950.0 * (1.0 - math.exp(-t / 0.22))
        ph_thump += 2.0 * math.pi * f_th / SR
        ph_whist += 2.0 * math.pi * f_wh / SR
        mech = bp_mech.step(w) * math.exp(-t / 0.016) * 1.45
        thump = math.sin(ph_thump) * math.exp(-t / 0.075) * 1.15
        whist = (math.sin(ph_whist) * 0.42 + bp_air.step(w) * 0.38) * math.exp(-t / 0.18) * (1.0 - math.exp(-t / 0.015))
        buf[i] = soft_clip(mech + thump + whist, 1.45)
    buf = apply_echo(buf, [(0.08, 0.18, 1400.0)])
    return normalize_peak(fade_edges(buf, 0.001, 0.08))


def synth_pinata_burst() -> list[float]:
    """30. pinata_burst (~1.3s): estallido hueco de carton + cascada alegre de chasquidos."""
    rng = random.Random(3030)
    dur = 1.30
    n = int(dur * SR)
    buf = [0.0] * n
    bp_box = Biquad("bp", 340.0, 1.5)
    bp_pop = Biquad("bp", 3200.0, 1.6)
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        thump = math.sin(2.0 * math.pi * (115.0 * math.exp(-t / 0.04) + 52.0) * t) * math.exp(-t / 0.09) * 1.25
        paper = bp_box.step(w) * math.exp(-t / 0.065) * 1.4
        buf[i] = soft_clip(thump + paper, 1.35)
    # Cascada alegre de 16 chasquidos/caramelos/confeti saltando
    for k in range(16):
        t0 = 0.06 + k * 0.065 + rng.uniform(-0.012, 0.012)
        idx = max(0, int(t0 * SR))
        plen = int(rng.uniform(0.018, 0.040) * SR)
        f_p = rng.uniform(900.0, 2400.0)
        amp = rng.uniform(0.32, 0.62) * (1.0 - k / 22.0)
        for j in range(plen):
            if idx + j >= n:
                break
            tj = j / SR
            env_p = math.exp(-tj / 0.009)
            snap = math.sin(2.0 * math.pi * f_p * tj) * 0.55 + bp_pop.step(rng.uniform(-1.0, 1.0)) * 0.65
            buf[idx + j] += snap * env_p * amp
    buf = apply_echo(buf, [(0.11, 0.16, 1800.0)])
    return normalize_peak(fade_edges(buf, 0.001, 0.12))


def synth_sawblade_whir() -> list[float]:
    """31. sawblade_whir (~1.4s): silbido metalico cortante de sierra giratoria."""
    rng = random.Random(3131)
    dur = 1.40
    n = int(dur * SR)
    buf = [0.0] * n
    bp_edge = Biquad("bp", 2900.0, 2.2)
    ph_ring = 0.0
    ph_mod = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        w = rng.uniform(-1.0, 1.0)
        tooth_hz = 28.0 + 36.0 * math.sin(math.pi * min(1.0, u * 1.2))
        f_steel = 620.0 + 340.0 * math.sin(math.pi * u)
        ph_mod += 2.0 * math.pi * tooth_hz / SR
        ph_ring += 2.0 * math.pi * f_steel / SR
        tooth = 0.68 + 0.32 * math.sin(ph_mod)
        steel = (
            math.sin(ph_ring) * 0.52
            + math.sin(ph_ring * 2.13) * 0.34
            + math.sin(ph_ring * 3.41) * 0.20
            + bp_edge.step(w) * 0.62
        ) * tooth
        env = math.sin(min(1.0, t / 0.05) * math.pi * 0.5) * (1.0 - max(0.0, (u - 0.72) / 0.28) ** 1.4)
        buf[i] = soft_clip(steel * env, 1.35)
    buf = apply_echo(buf, [(0.08, 0.18, 2200.0)])
    return normalize_peak(fade_edges(buf, 0.002, 0.10))


def synth_party_horn_boom() -> list[float]:
    """32. party_horn_boom (~1.5s): corneta festiva juguetona seguida de pop explosivo."""
    rng = random.Random(3232)
    dur = 1.50
    n = int(dur * SR)
    buf = [0.0] * n
    bp_pop = Biquad("bp", 1500.0, 1.2)
    # 0.00..0.72s: acorde/corneta festiva estilo kazoo/fanfarria alegre
    ph1 = 0.0
    ph2 = 0.0
    for i in range(int(0.75 * SR)):
        t = i / SR
        f1 = 523.25 if t < 0.16 else (659.25 if t < 0.32 else 783.99 * (1.0 + 0.04 * math.sin(2.0 * math.pi * 12.0 * t)))
        ph1 += 2.0 * math.pi * f1 / SR
        ph2 += 2.0 * math.pi * (f1 * 1.5) / SR
        # Forma rica tipo lengüeta/corneta festiva
        brass = (math.sin(ph1) * 0.6 + math.sin(ph1 * 2.0) * 0.35 + math.sin(ph1 * 3.0) * 0.22 + math.sin(ph2) * 0.35)
        env = math.sin(min(1.0, t / 0.025) * math.pi * 0.5) * math.exp(-max(0.0, t - 0.45) / 0.18)
        buf[i] += soft_clip(brass * env, 1.3) * 0.85
    # 0.78s..1.50s: POP explosivo brillante + lluvia confeti
    i_pop = int(0.78 * SR)
    for j in range(n - i_pop):
        tj = j / SR
        w = rng.uniform(-1.0, 1.0)
        pop_thump = math.sin(2.0 * math.pi * (140.0 * math.exp(-tj / 0.03) + 55.0) * tj) * math.exp(-tj / 0.085) * 1.35
        crack = bp_pop.step(w) * math.exp(-tj / 0.14) * 1.1
        buf[i_pop + j] += soft_clip(pop_thump + crack, 1.4)
    buf = apply_echo(buf, [(0.11, 0.20, 1800.0)])
    return normalize_peak(fade_edges(buf, 0.003, 0.12))


SFX_SPECS = [
    ("combat_nuke", "fcx.pc.combat_nuke", 96, 1.0, synth_combat_nuke),
    ("cluster_crack", "fcx.pc.cluster_crack", 80, 0.96, synth_cluster_crack),
    ("rocket_whoosh", "fcx.pc.rocket_whoosh", 76, 0.95, synth_rocket_whoosh),
    ("napalm_ignite", "fcx.pc.napalm_ignite", 80, 0.95, synth_napalm_ignite),
    ("mine_beep", "fcx.pc.mine_beep", 64, 0.95, synth_mine_beep),
    ("homing_screech", "fcx.pc.homing_screech", 72, 0.92, synth_homing_screech),
    ("barrel_fuse", "fcx.pc.barrel_fuse", 64, 0.90, synth_barrel_fuse),
    ("shrapnel_blast", "fcx.pc.shrapnel_blast", 72, 0.98, synth_shrapnel_blast),
    ("flashbang_ring", "fcx.pc.flashbang_ring", 76, 0.96, synth_flashbang_ring),
    ("cryo_shatter", "fcx.pc.cryo_shatter", 76, 0.96, synth_cryo_shatter),
    ("shockwave_boom", "fcx.pc.shockwave_boom", 80, 0.98, synth_shockwave_boom),
    ("torpedo_detonate", "fcx.pc.torpedo_detonate", 88, 1.0, synth_torpedo_detonate),
    ("c4_click_arm", "fcx.pc.c4_click_arm", 48, 0.92, synth_c4_click_arm),
    ("airstrike_siren", "fcx.pc.airstrike_siren", 96, 0.98, synth_airstrike_siren),
    ("void_implode", "fcx.pc.void_implode", 96, 1.0, synth_void_implode),
    ("tesla_zap", "fcx.pc.tesla_zap", 84, 0.98, synth_tesla_zap),
    ("seismic_quake", "fcx.pc.seismic_quake", 96, 1.0, synth_seismic_quake),
    ("orbital_charge", "fcx.pc.orbital_charge", 104, 1.0, synth_orbital_charge),
    ("plasma_bounce", "fcx.pc.plasma_bounce", 68, 0.94, synth_plasma_bounce),
    ("swarm_whine", "fcx.pc.swarm_whine", 84, 0.95, synth_swarm_whine),
    ("wheel_whirl", "fcx.pc.wheel_whirl", 80, 0.95, synth_wheel_whirl),
    ("dragon_roar", "fcx.pc.dragon_roar", 92, 0.98, synth_dragon_roar),
    ("laser_hum", "fcx.pc.laser_hum", 80, 0.95, synth_laser_hum),
    ("toxic_hiss", "fcx.pc.toxic_hiss", 76, 0.95, synth_toxic_hiss),
    ("catapult_boing", "fcx.pc.catapult_boing", 72, 0.96, synth_catapult_boing),
    ("chrono_tick", "fcx.pc.chrono_tick", 88, 0.96, synth_chrono_tick),
    ("drone_buzz", "fcx.pc.drone_buzz", 84, 0.95, synth_drone_buzz),
    ("portal_warp", "fcx.pc.portal_warp", 88, 0.98, synth_portal_warp),
    ("turret_fire", "fcx.pc.turret_fire", 76, 0.95, synth_turret_fire),
    ("pinata_burst", "fcx.pc.pinata_burst", 80, 0.96, synth_pinata_burst),
    ("sawblade_whir", "fcx.pc.sawblade_whir", 80, 0.95, synth_sawblade_whir),
    ("party_horn_boom", "fcx.pc.party_horn_boom", 84, 0.96, synth_party_horn_boom),
]
PHASE2_SFX = {"flashbang_ring", "cryo_shatter", "shockwave_boom", "torpedo_detonate", "c4_click_arm", "airstrike_siren"}
PHASE3_SFX = {"void_implode", "tesla_zap", "seismic_quake", "orbital_charge", "plasma_bounce", "swarm_whine"}
PHASE4A_SFX = {"wheel_whirl", "dragon_roar", "laser_hum", "toxic_hiss", "catapult_boing", "chrono_tick"}
PHASE4B_SFX = {"drone_buzz", "portal_warp", "turret_fire", "pinata_burst", "sawblade_whir", "party_horn_boom"}


def write_wav(path: Path, samples: list[float]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        pcm = bytearray()
        for s in samples:
            v = max(-32767, min(32767, int(round(s * 32767.0))))
            pcm.extend(struct.pack("<h", v))
        wf.writeframes(bytes(pcm))


def encode_ogg_ffmpeg(wav_path: Path, ogg_path: Path) -> None:
    ogg_path.parent.mkdir(parents=True, exist_ok=True)
    # Trim de silencio inicial, pico a -1.0 dBFS, OGG Vorbis mono 22050 Hz q=1.5
    af = "silenceremove=start_periods=1:start_threshold=-55dB:detection=peak"
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(wav_path),
        "-af", af,
        "-c:a", "libvorbis", "-ac", "1", "-ar", "22050", "-q:a", "1.5",
        str(ogg_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg fallo en {wav_path.name}: {res.stderr}")


def probe_ogg(ogg_path: Path) -> dict:
    cmd = [
        "ffprobe", "-v", "error", "-show_entries",
        "stream=codec_name,sample_rate,channels:format=duration,size",
        "-of", "json", str(ogg_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return json.loads(res.stdout)


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    sound_defs: dict = {}
    total_bytes = 0
    phase2_bytes = 0
    phase3_bytes = 0
    phase4a_bytes = 0
    phase4b_bytes = 0

    try:
        for fname, snd_id, max_dist, vol, synth_fn in SFX_SPECS:
            samples = synth_fn()
            wav_path = TMP_DIR / f"{fname}.wav"
            ogg_path = OUT_DIR / f"{fname}.ogg"
            write_wav(wav_path, samples)
            encode_ogg_ffmpeg(wav_path, ogg_path)
            info = probe_ogg(ogg_path)
            stream = info["streams"][0]
            fmt = info["format"]
            sz = int(fmt["size"])
            dur = float(fmt["duration"])
            total_bytes += sz
            if fname in PHASE2_SFX:
                phase2_bytes += sz
            if fname in PHASE3_SFX:
                phase3_bytes += sz
            if fname in PHASE4A_SFX:
                phase4a_bytes += sz
            if fname in PHASE4B_SFX:
                phase4b_bytes += sz
            assert stream["codec_name"] == "vorbis", f"Codec invalido: {stream}"
            assert int(stream["channels"]) == 1, f"No mono: {stream}"
            assert int(stream["sample_rate"]) == 22050, f"Sample rate invalido: {stream}"
            assert sz > 0, f"Tamano vacio: {fname}"
            print(f"  [OGG OK] {fname}.ogg | {dur:.2f}s | {sz / 1024:.2f} KB | {stream['codec_name']} {stream['sample_rate']}Hz mono")

            sound_defs[snd_id] = {
                "category": "neutral",
                "max_distance": max_dist,
                "sounds": [
                    {
                        "name": f"sounds/fcx/pc/{fname}",
                        "volume": vol,
                        "load_on_low_memory": True,
                    }
                ],
            }

        SND_DEF_PATH.parent.mkdir(parents=True, exist_ok=True)
        SND_DEF_PATH.write_text(
            json.dumps({"format_version": "1.14.0", "sound_definitions": sound_defs}, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        assert phase2_bytes < 95 * 1024, f"Los 6 SFX Fase 2 exceden 95 KB: {phase2_bytes / 1024:.2f} KB"
        assert phase3_bytes < 100 * 1024, f"Los 6 SFX Fase 3 exceden 100 KB: {phase3_bytes / 1024:.2f} KB"
        assert phase4a_bytes < 95 * 1024, f"Los 6 SFX Fase 4A exceden 95 KB: {phase4a_bytes / 1024:.2f} KB"
        assert phase4b_bytes < 95 * 1024, f"Los 6 SFX Fase 4B exceden 95 KB: {phase4b_bytes / 1024:.2f} KB"
        print(f"[OK] {len(SFX_SPECS)} SFX generados | Fase 4B (6 nuevos): {phase4b_bytes / 1024:.2f} KB (< 95 KB) | Total ({len(SFX_SPECS)} .ogg): {total_bytes / 1024:.2f} KB")
    finally:
        shutil.rmtree(TMP_DIR, ignore_errors=True)
        tmp_root = ROOT / ".tmp"
        if tmp_root.exists() and not any(tmp_root.iterdir()):
            tmp_root.rmdir()
    return 0


if __name__ == "__main__":
    sys.exit(main())
