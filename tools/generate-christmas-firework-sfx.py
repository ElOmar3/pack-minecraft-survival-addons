#!/usr/bin/env python3
"""
Generador reproducible de 8 SFX de Pirotecnia (DSP fisico + post-procesado ffmpeg OGG Vorbis).

Produce 8 efectos limpios en resource_packs/christmas_event_rp/sounds/fcx/fw/*.ogg:
  1. fuse_sizzle.ogg    (~1.8s) — chisporroteo intenso de mecha de polvora
  2. mortar_thump.ogg   (~0.5s) — golpe grave y seco de disparo de tubo de mortero
  3. whistle_rise.ogg   (~1.3s) — silbido agudo ascendente de cohete chiflador
  4. boom_deep.ogg      (~1.9s) — detonacion potente de bomba aerea con subgrave y eco nocturno
  5. burst_crisp.ogg    (~1.2s) — estallido brillante y nitido de fuego artificial mediano
  6. crackle_rain.ogg   (~2.0s) — efecto crackling/popping denso de chispas crepitantes
  7. willow_shimmer.ogg (~2.2s) — caida chispeante suave tipo sauce lloron / cascada dorada
  8. mine_whoosh.ogg    (~1.1s) — chorro rapido y rugiente de mina terrestre saliendo del suelo

Post-procesado obligatorio con ffmpeg:
  - Trim de silencios muertos al inicio/final
  - Normalizacion de pico exacto a -1.5 dBFS (sin saturar en movil)
  - Conversion a OGG Vorbis real (libvorbis), mono (-ac 1), 22050 Hz (-ar 22050), -q:a 2
  - Verificacion con ffprobe y limpieza automatica de .tmp/fw_sfx_raw/
"""

from __future__ import annotations

import json
import math
import os
import random
import shutil
import struct
import subprocess
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "resource_packs" / "christmas_event_rp" / "sounds" / "fcx" / "fw"
TMP_DIR = ROOT / ".tmp" / "fw_sfx_raw"

SR = 44100  # Render interno a 44.1 kHz para filtros sin aliasing; ffmpeg baja a 22050 Hz
TARGET_PEAK_DBFS = -1.5
TARGET_PEAK_LIN = 10.0 ** (TARGET_PEAK_DBFS / 20.0)


# =============================================================================
# Primitivas DSP (Biquad, Envolventes, Eco Exterior, Soft Clip)
# =============================================================================

class Biquad:
    """Filtro biquad Direct Form II Transposed (LP / HP / BP)."""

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
            b0 = (1.0 - cw) * 0.5
            b1 = 1.0 - cw
            b2 = (1.0 - cw) * 0.5
            a0 = 1.0 + alpha
            a1 = -2.0 * cw
            a2 = 1.0 - alpha
        elif mode == "hp":
            b0 = (1.0 + cw) * 0.5
            b1 = -(1.0 + cw)
            b2 = (1.0 + cw) * 0.5
            a0 = 1.0 + alpha
            a1 = -2.0 * cw
            a2 = 1.0 - alpha
        elif mode == "bp":
            b0 = alpha
            b1 = 0.0
            b2 = -alpha
            a0 = 1.0 + alpha
            a1 = -2.0 * cw
            a2 = 1.0 - alpha
        else:
            raise ValueError(f"Unsupported biquad mode: {mode}")
        inv_a0 = 1.0 / a0
        self.b0 = b0 * inv_a0
        self.b1 = b1 * inv_a0
        self.b2 = b2 * inv_a0
        self.a1 = a1 * inv_a0
        self.a2 = a2 * inv_a0

    def step(self, x: float) -> float:
        y = self.b0 * x + self.z1
        self.z1 = self.b1 * x - self.a1 * y + self.z2
        self.z2 = self.b2 * x - self.a2 * y
        return y


def soft_clip(x: float, drive: float = 1.0) -> float:
    return math.tanh(x * drive)


def apply_outdoor_echo(buf: list[float], taps: list[tuple[float, float, float]]) -> list[float]:
    """Agrega reflexiones exteriores (delay_s, gain, lp_hz) para simular cielo nocturno."""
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


def normalize_peak(buf: list[float], peak_lin: float = TARGET_PEAK_LIN) -> list[float]:
    mx = max((abs(v) for v in buf), default=0.0)
    if mx < 1e-9:
        return buf
    scale = peak_lin / mx
    return [max(-0.999, min(0.999, v * scale)) for v in buf]


def fade_edges(buf: list[float], fade_in_s: float = 0.004, fade_out_s: float = 0.04) -> list[float]:
    n = len(buf)
    fi = min(n, int(fade_in_s * SR))
    fo = min(n, int(fade_out_s * SR))
    for i in range(fi):
        buf[i] *= i / max(1, fi)
    for i in range(fo):
        buf[n - 1 - i] *= i / max(1, fo)
    return buf


def write_wav(path: Path, samples: list[float]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = bytearray(len(samples) * 2)
    pack_into = struct.pack_into
    for i, s in enumerate(samples):
        val = int(max(-32767, min(32767, round(s * 32767.0))))
        pack_into("<h", pcm, i * 2, val)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(bytes(pcm))


# =============================================================================
# Sintesis Fisica de los 8 SFX de Pirotecnia
# =============================================================================

def synth_fuse_sizzle() -> list[float]:
    """1. fuse_sizzle (~1.8s): chisporroteo intenso de mecha de polvora."""
    rng = random.Random(101)
    dur = 1.80
    n = int(dur * SR)
    buf = [0.0] * n

    hp_sizzle = Biquad("hp", 3400.0, 0.8)
    bp_mid = Biquad("bp", 1750.0, 1.4)
    bp_air = Biquad("bp", 6800.0, 1.2)
    lp_lfo = Biquad("lp", 32.0, 0.7)

    # Chisporroteo continuo + modulacion caotica de llama
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        mod = 0.62 + 0.55 * abs(lp_lfo.step(rng.uniform(-1.0, 1.0)))
        env = 1.0
        if t < 0.03:
            env = t / 0.03
        elif t > dur - 0.14:
            env = max(0.0, (dur - t) / 0.14)
        # Ligero crescendo hacia el final como mecha acercandose a la carga
        swell = 0.82 + 0.28 * (t / dur)
        s = (
            hp_sizzle.step(w) * 0.58
            + bp_air.step(w) * 0.52
            + bp_mid.step(w) * 0.24
        ) * mod * swell * env
        buf[i] = s

    # 65 chispas puntuales (micro-pops de polvora)
    for _ in range(65):
        t0 = rng.uniform(0.02, dur - 0.08)
        idx = int(t0 * SR)
        amp = rng.uniform(0.28, 0.85)
        f_pop = rng.uniform(3200.0, 8200.0)
        length = int(rng.uniform(0.0025, 0.007) * SR)
        flt = Biquad("bp", f_pop, 3.0)
        for j in range(length):
            k = idx + j
            if k >= n:
                break
            e = math.exp(-j / (length * 0.28))
            buf[k] += flt.step(rng.uniform(-1.0, 1.0)) * amp * e * 1.8

    buf = [soft_clip(v, 1.25) for v in buf]
    return normalize_peak(fade_edges(buf, 0.008, 0.06))


def synth_mortar_thump() -> list[float]:
    """2. mortar_thump (~0.50s): golpe grave y seco de disparo de tubo de mortero."""
    rng = random.Random(202)
    dur = 0.50
    n = int(dur * SR)
    buf = [0.0] * n

    bp_tube1 = Biquad("bp", 240.0, 2.4)
    bp_tube2 = Biquad("bp", 590.0, 2.0)
    lp_puff = Biquad("lp", 1350.0, 0.7)
    hp_click = Biquad("bp", 1600.0, 1.2)

    phase = 0.0
    for i in range(n):
        t = i / SR
        # Pitch drop rapido de presion de mortero: 175 Hz -> 44 Hz
        freq = 44.0 + 131.0 * math.exp(-t / 0.028)
        phase += 2.0 * math.pi * freq / SR
        body_env = math.exp(-t / 0.082) * (1.0 - math.exp(-t / 0.0025))
        body = (math.sin(phase) * 0.85 + math.sin(phase * 2.0) * 0.22) * body_env

        # Resonancia hueca del tubo + soplo de gas caliente
        w = rng.uniform(-1.0, 1.0)
        tube_env = math.exp(-t / 0.055)
        puff_env = math.exp(-t / 0.11)
        click_env = math.exp(-t / 0.007)
        tube = (bp_tube1.step(w) * 1.4 + bp_tube2.step(w) * 0.75) * tube_env
        puff = lp_puff.step(w) * 0.55 * puff_env
        click = hp_click.step(w) * 0.85 * click_env

        buf[i] = soft_clip(body * 1.15 + tube * 0.55 + puff + click * 0.45, 1.4)

    buf = apply_outdoor_echo(buf, [(0.085, 0.16, 650.0), (0.17, 0.08, 400.0)])
    return normalize_peak(fade_edges(buf, 0.001, 0.05))


def synth_whistle_rise() -> list[float]:
    """3. whistle_rise (~1.30s): silbido agudo ascendente de cohete chiflador."""
    rng = random.Random(303)
    dur = 1.30
    n = int(dur * SR)
    buf = [0.0] * n

    bp_jet = Biquad("bp", 2600.0, 1.6)
    phase = 0.0
    vib_phase = 0.0

    for i in range(n):
        t = i / SR
        u = t / dur
        # Barrido ascendente caracteristico con aceleracion y leve caida al apice
        base_f = 1220.0 + 2450.0 * (u ** 0.78) - 220.0 * (u ** 4.0)
        # Flutter / vibrato pirotecnico rapido (30-44 Hz)
        vib_rate = 30.0 + 14.0 * u
        vib_phase += 2.0 * math.pi * vib_rate / SR
        fm = math.sin(vib_phase) * (58.0 + 38.0 * u)
        inst_f = base_f + fm
        phase += 2.0 * math.pi * inst_f / SR

        # Envolvente suave de ascenso
        env = min(1.0, t / 0.07) * (1.0 - 0.12 * u)
        if t > dur - 0.18:
            env *= max(0.0, (dur - t) / 0.18)

        # Timbre de tubo silbador (fundamental dominante + 2a y 3a armonica sutil)
        whistle = (
            math.sin(phase) * 0.78
            + math.sin(phase * 2.0 + 0.4) * 0.20
            + math.sin(phase * 3.0) * 0.07
        )

        # Chorro turbulento de polvora acompaniando el silbido
        if i % 128 == 0:
            bp_jet.set_params("bp", 2200.0 + 2800.0 * u, 1.5)
        jet = bp_jet.step(rng.uniform(-1.0, 1.0)) * (0.28 + 0.12 * math.sin(vib_phase))

        buf[i] = soft_clip((whistle + jet) * env, 1.15)

    buf = apply_outdoor_echo(buf, [(0.11, 0.15, 2800.0), (0.23, 0.08, 1800.0)])
    return normalize_peak(fade_edges(buf, 0.008, 0.07))


def synth_boom_deep() -> list[float]:
    """4. boom_deep (~1.90s): detonacion potente de bomba aerea con subgrave y eco nocturno."""
    rng = random.Random(404)
    dur = 1.90
    n = int(dur * SR)
    buf = [0.0] * n

    lp_roar = Biquad("lp", 4800.0, 0.75)
    bp_punch = Biquad("bp", 130.0, 1.1)
    hp_crack = Biquad("hp", 1800.0, 0.8)

    phase = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)

        # Barrido dinamico de filtro lowpass: la onda expansiva se enfria de 5200 Hz -> 190 Hz
        if i % 64 == 0:
            fc = 190.0 + 5000.0 * math.exp(-t / 0.14)
            lp_roar.set_params("lp", fc, 0.75)

        # Subgrave contundente: 118 Hz -> 34 Hz
        f_sub = 34.0 + 84.0 * math.exp(-t / 0.065)
        phase += 2.0 * math.pi * f_sub / SR
        sub = math.sin(phase) * math.exp(-t / 0.24) * (1.0 - math.exp(-t / 0.003))

        # Crack inicial de onda de choque (0-25 ms)
        crack = hp_crack.step(w) * math.exp(-t / 0.016) * 0.95

        # Rugido de detonacion aerea
        roar_env = math.exp(-t / 0.34) * (1.0 - math.exp(-t / 0.004))
        roar = lp_roar.step(w) * roar_env * 1.35
        punch = bp_punch.step(w) * math.exp(-t / 0.18) * 0.8

        buf[i] = soft_clip(sub * 0.95 + roar + crack + punch, 1.55)

    # Eco abierto de cielo nocturno con reflexiones progresivamente mas oscuras
    buf = apply_outdoor_echo(
        buf,
        [
            (0.145, 0.32, 1100.0),
            (0.275, 0.22, 720.0),
            (0.430, 0.16, 480.0),
            (0.660, 0.11, 340.0),
            (0.950, 0.07, 250.0),
        ],
    )
    return normalize_peak(fade_edges(buf, 0.001, 0.12))


def synth_burst_crisp() -> list[float]:
    """5. burst_crisp (~1.20s): estallido brillante y nitido de fuego artificial mediano."""
    rng = random.Random(505)
    dur = 1.20
    n = int(dur * SR)
    buf = [0.0] * n

    lp_body = Biquad("lp", 5600.0, 0.7)
    bp_snap = Biquad("bp", 2600.0, 1.1)
    hp_air = Biquad("hp", 4200.0, 0.9)

    phase = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        if i % 64 == 0:
            fc = 520.0 + 5400.0 * math.exp(-t / 0.09)
            lp_body.set_params("lp", fc, 0.7)

        # Golpe medio-grave agil (155 Hz -> 60 Hz)
        f_mid = 60.0 + 95.0 * math.exp(-t / 0.035)
        phase += 2.0 * math.pi * f_mid / SR
        punch = math.sin(phase) * math.exp(-t / 0.095) * (1.0 - math.exp(-t / 0.002))

        snap = bp_snap.step(w) * math.exp(-t / 0.022) * 1.25
        body = lp_body.step(w) * math.exp(-t / 0.17) * 0.95
        air = hp_air.step(w) * math.exp(-t / 0.26) * 0.45

        buf[i] = soft_clip(punch * 0.8 + snap + body + air, 1.35)

    # 30 micro-chispas luminosas dispersandose tras el estallido
    for _ in range(30):
        t0 = rng.uniform(0.05, 0.82)
        idx = int(t0 * SR)
        amp = rng.uniform(0.14, 0.42) * math.exp(-t0 / 0.55)
        f_sp = rng.uniform(2800.0, 7600.0)
        length = int(rng.uniform(0.003, 0.009) * SR)
        flt = Biquad("bp", f_sp, 2.8)
        for j in range(length):
            k = idx + j
            if k >= n:
                break
            e = math.exp(-j / (length * 0.3))
            buf[k] += flt.step(rng.uniform(-1.0, 1.0)) * amp * e * 1.9

    buf = apply_outdoor_echo(buf, [(0.11, 0.22, 1600.0), (0.24, 0.12, 950.0), (0.42, 0.06, 550.0)])
    return normalize_peak(fade_edges(buf, 0.001, 0.09))


def synth_crackle_rain() -> list[float]:
    """6. crackle_rain (~2.00s): efecto crackling/popping denso de chispas crepitantes."""
    rng = random.Random(606)
    dur = 2.00
    n = int(dur * SR)
    buf = [0.0] * n

    # Cama sutil de chisporroteo aereo
    hp_bed = Biquad("hp", 3600.0, 0.8)
    for i in range(n):
        t = i / SR
        bed_env = math.sin(min(1.0, t / 0.25) * math.pi * 0.5) * math.exp(-max(0.0, t - 0.35) / 0.72)
        buf[i] = hp_bed.step(rng.uniform(-1.0, 1.0)) * 0.08 * bed_env

    # 150 micro-detonaciones crepitantes (dragon eggs / crackling stars)
    for _ in range(150):
        # Distribucion con mayor densidad entre 0.12s y 1.35s
        u = rng.random()
        t0 = 0.02 + (u ** 0.82) * 1.72
        idx = int(t0 * SR)
        # Curva de energia global
        macro = math.sin(min(1.0, t0 / 0.18) * math.pi * 0.5) * (1.0 - 0.65 * (t0 / dur))
        amp = rng.uniform(0.32, 1.0) * macro
        f_c = rng.uniform(1900.0, 7400.0)
        q_c = rng.uniform(1.4, 3.6)
        length = int(rng.uniform(0.0022, 0.0085) * SR)
        flt = Biquad("bp", f_c, q_c)
        for j in range(length):
            k = idx + j
            if k >= n:
                break
            e = math.exp(-j / (length * 0.24))
            # Impulso inicial agudo + ruido resonante
            imp = (1.6 if j < 3 else 0.0) + rng.uniform(-1.0, 1.0)
            buf[k] += flt.step(imp) * amp * e * 1.5

    buf = [soft_clip(v, 1.3) for v in buf]
    buf = apply_outdoor_echo(buf, [(0.095, 0.18, 2600.0), (0.21, 0.10, 1400.0)])
    return normalize_peak(fade_edges(buf, 0.004, 0.10))


def synth_willow_shimmer() -> list[float]:
    """7. willow_shimmer (~2.20s): caida chispeante suave tipo sauce lloron / cascada dorada."""
    rng = random.Random(707)
    dur = 2.20
    n = int(dur * SR)
    buf = [0.0] * n

    bp_puff = Biquad("bp", 420.0, 0.9)
    bp_shimmer = Biquad("bp", 5400.0, 1.2)
    hp_silk = Biquad("hp", 3100.0, 0.7)
    lp_mod = Biquad("lp", 18.0, 0.7)

    for i in range(n):
        t = i / SR
        u = t / dur
        w = rng.uniform(-1.0, 1.0)

        # Apertura suave (bloom) en los primeros 220 ms
        puff_env = math.exp(-t / 0.16) * (1.0 - math.exp(-t / 0.015))
        puff = bp_puff.step(w) * puff_env * 0.55

        # Cortina sedosa descendente de chispas doradas
        if i % 128 == 0:
            bp_shimmer.set_params("bp", 6200.0 - 2400.0 * u, 1.2)
        mod = 0.65 + 0.45 * abs(lp_mod.step(rng.uniform(-1.0, 1.0)))
        curtain_env = min(1.0, t / 0.12) * math.exp(-max(0.0, t - 0.25) / 0.85)
        curtain = (bp_shimmer.step(w) * 0.65 + hp_silk.step(w) * 0.42) * mod * curtain_env

        buf[i] = puff + curtain

    # 95 micro-destellos dorados cayendo en cascada
    for _ in range(95):
        t0 = rng.uniform(0.08, dur - 0.20)
        idx = int(t0 * SR)
        u0 = t0 / dur
        amp = rng.uniform(0.12, 0.36) * (1.0 - 0.65 * u0)
        f_sp = rng.uniform(3600.0, 8600.0) * (1.0 - 0.25 * u0)
        length = int(rng.uniform(0.004, 0.014) * SR)
        flt = Biquad("bp", f_sp, 4.5)
        for j in range(length):
            k = idx + j
            if k >= n:
                break
            e = math.sin(min(1.0, j / max(1, length * 0.2)) * math.pi * 0.5) * math.exp(-j / (length * 0.35))
            buf[k] += flt.step(rng.uniform(-1.0, 1.0)) * amp * e * 2.2

    buf = [soft_clip(v, 1.15) for v in buf]
    buf = apply_outdoor_echo(buf, [(0.13, 0.22, 3200.0), (0.28, 0.12, 1800.0)])
    return normalize_peak(fade_edges(buf, 0.01, 0.14))


def synth_mine_whoosh() -> list[float]:
    """8. mine_whoosh (~1.10s): chorro rapido y rugiente de mina terrestre saliendo del suelo."""
    rng = random.Random(808)
    dur = 1.10
    n = int(dur * SR)
    buf = [0.0] * n

    bp_low = Biquad("bp", 450.0, 1.1)
    bp_high = Biquad("bp", 1600.0, 1.2)
    hp_spray = Biquad("hp", 3400.0, 0.8)

    phase = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        w = rng.uniform(-1.0, 1.0)

        # Barrido rapido ascendente del chorro de propulsion
        if i % 64 == 0:
            sweep = min(1.0, t / 0.38)
            bp_low.set_params("bp", 380.0 + 1900.0 * sweep, 1.1)
            bp_high.set_params("bp", 1300.0 + 3800.0 * sweep, 1.2)

        # Golpe inicial de ignicion en la base (0-90 ms)
        f_base = 58.0 + 108.0 * math.exp(-t / 0.03)
        phase += 2.0 * math.pi * f_base / SR
        thump = math.sin(phase) * math.exp(-t / 0.075) * (1.0 - math.exp(-t / 0.002))

        # Rugido jet ascendente
        jet_env = min(1.0, t / 0.035) * math.exp(-max(0.0, t - 0.14) / 0.32)
        roar = (bp_low.step(w) * 1.1 + bp_high.step(w) * 0.95 + hp_spray.step(w) * 0.45) * jet_env

        buf[i] = soft_clip(thump * 0.95 + roar, 1.4)

    # 38 brasas/chispas saliendo disparadas con el chorro
    for _ in range(38):
        t0 = rng.uniform(0.03, 0.72)
        idx = int(t0 * SR)
        amp = rng.uniform(0.18, 0.48) * math.exp(-t0 / 0.55)
        f_sp = rng.uniform(2600.0, 7200.0)
        length = int(rng.uniform(0.003, 0.008) * SR)
        flt = Biquad("bp", f_sp, 2.6)
        for j in range(length):
            k = idx + j
            if k >= n:
                break
            e = math.exp(-j / (length * 0.28))
            buf[k] += flt.step(rng.uniform(-1.0, 1.0)) * amp * e * 1.8

    buf = apply_outdoor_echo(buf, [(0.10, 0.18, 1500.0), (0.22, 0.09, 850.0)])
    return normalize_peak(fade_edges(buf, 0.002, 0.08))


SOUNDS = [
    ("fuse_sizzle", synth_fuse_sizzle),
    ("mortar_thump", synth_mortar_thump),
    ("whistle_rise", synth_whistle_rise),
    ("boom_deep", synth_boom_deep),
    ("burst_crisp", synth_burst_crisp),
    ("crackle_rain", synth_crackle_rain),
    ("willow_shimmer", synth_willow_shimmer),
    ("mine_whoosh", synth_mine_whoosh),
]


def convert_with_ffmpeg(wav_path: Path, ogg_path: Path) -> dict:
    """Recorta silencios muertos, limita/normaliza a -1.5 dBFS y codifica OGG Vorbis mono 22050 Hz q=2."""
    ogg_path.parent.mkdir(parents=True, exist_ok=True)
    # Trim silencios muertos al inicio/final + seguridad de pico (-1.5 dBFS ≈ 0.8414)
    af = (
        "silenceremove=start_periods=1:start_duration=0.01:start_threshold=-55dB,"
        "areverse,"
        "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-55dB,"
        "areverse,"
        "alimiter=limit=0.841:attack=2:release=40:level=false"
    )
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(wav_path),
        "-af", af,
        "-ac", "1",
        "-ar", "22050",
        "-c:a", "libvorbis",
        "-q:a", "2",
        str(ogg_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg fallo en {wav_path.name}: {res.stderr}")

    probe = subprocess.run(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=format_name,duration,size,bit_rate:stream=codec_name,sample_rate,channels",
            "-of", "json",
            str(ogg_path),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    info = json.loads(probe.stdout)
    fmt = info["format"]
    st = info["streams"][0]
    return {
        "file": ogg_path.name,
        "codec": st["codec_name"],
        "sample_rate": int(st["sample_rate"]),
        "channels": int(st["channels"]),
        "duration": float(fmt["duration"]),
        "size_bytes": int(fmt["size"]),
    }


def main() -> int:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    results = []
    try:
        for name, fn in SOUNDS:
            wav_path = TMP_DIR / f"{name}.wav"
            ogg_path = OUT_DIR / f"{name}.ogg"
            samples = fn()
            write_wav(wav_path, samples)
            meta = convert_with_ffmpeg(wav_path, ogg_path)
            results.append(meta)
            assert meta["codec"] == "vorbis", f"Codec invalido en {name}: {meta['codec']}"
            assert meta["sample_rate"] == 22050, f"Sample rate invalido en {name}: {meta['sample_rate']}"
            assert meta["channels"] == 1, f"Canales invalidos en {name}: {meta['channels']}"
    finally:
        shutil.rmtree(TMP_DIR, ignore_errors=True)
        tmp_root = ROOT / ".tmp"
        if tmp_root.exists() and not any(tmp_root.iterdir()):
            tmp_root.rmdir()

    total_bytes = sum(r["size_bytes"] for r in results)
    print("=== Firework SFX OGG Vorbis (22050 Hz, Mono, q=2) ===")
    for r in results:
        kb = r["size_bytes"] / 1024.0
        print(
            f"  {r['file']:20s} | {r['codec']:6s} | {r['sample_rate']} Hz | {r['channels']}ch | "
            f"{r['duration']:.2f}s | {kb:5.2f} KB"
        )
    print(f"TOTAL: {len(results)} archivos | {total_bytes / 1024.0:.2f} KB ({total_bytes} bytes)")
    if total_bytes > 220 * 1024:
        print("ERROR: Peso total supera 220 KB!", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
