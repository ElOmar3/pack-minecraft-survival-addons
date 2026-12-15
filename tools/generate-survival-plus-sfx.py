#!/usr/bin/env python3
"""
Generador DSP fisico + post-procesado ffmpeg de los 10 SFX custom OGG Vorbis
para Survival+ Paso 1, Paso 2 & Paso 3 (resource_packs/survival_plus_rp/sounds/fcx/sp/):

  1. backpack_open.ogg     (~0.65s) — cremallera tactil + cuero abriendose
  2. pet_whistle.ogg       (~0.85s) — silbido limpio ascendente de dos tonos
  3. pet_revive.ogg        (~1.50s) — acorde magico calido ascendente con brillo cristalino
  4. qol_chain.ogg         (~0.55s) — crujido seco organico + pop suave al completar tala/veta/cosecha
  5. shop_register.ogg     (~0.75s) — timbre metalico limpio de caja registradora + tintineo monedas
  6. waystone_activate.ogg (~1.20s) — resonancia petrea profunda + acorde cristalino al consagrar obelisco
  7. waystone_warp.ogg     (~1.35s) — barrido espacial luminoso y suave de teletransporte
  8. arcane_enchant.ogg    (~1.25s) — resonancia mistica cristalina + destello armonico ascendente
  9. arcane_disenchant.ogg (~1.05s) — succion cristalina descendente + chasquido limpio de extraccion
 10. rpg_levelup.ogg       (~1.45s) — fanfarria calida corta de 3 notas brillantes al subir nivel RPG

Especificaciones obligatorias:
  - Trim de silencio inicial
  - Normalizacion de pico a -1.0 dBFS
  - OGG Vorbis (libvorbis), mono (-ac 1), 22050 Hz (-ar 22050), -q:a 1.5
  - Peso combinado 3 nuevos SFX < 45 KB (total 10 < 140 KB), verificados con ffprobe
  - sound_definitions.json (format_version 1.14.0)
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
RP = ROOT / "resource_packs" / "survival_plus_rp"
OUT_DIR = RP / "sounds" / "fcx" / "sp"
SND_DEF_PATH = RP / "sounds" / "sound_definitions.json"
TMP_DIR = ROOT / ".tmp" / "sp_sfx_raw"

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


def fade_edges(buf: list[float], fi_s: float = 0.002, fo_s: float = 0.04) -> list[float]:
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


def synth_backpack_open() -> list[float]:
    """1. backpack_open (~0.65s): cremallera tactil de dientes rapidos + roce suave de cuero."""
    rng = random.Random(301)
    dur = 0.65
    n = int(dur * SR)
    out = [0.0] * n
    bp_zip = Biquad("bp", 2800.0, 2.4)
    lp_leather = Biquad("lp", 920.0, 0.8)

    # Dientes de cremallera (~0.02s..0.38s) acelerando ligeramente
    t_tooth = 0.015
    idx = 0
    while t_tooth < 0.38:
        i0 = int(t_tooth * SR)
        click_len = int(0.008 * SR)
        freq = 2200.0 + idx * 65.0
        for k in range(click_len):
            if i0 + k >= n:
                break
            lt = k / SR
            env = math.exp(-lt * 460.0)
            tone = math.sin(2.0 * math.pi * freq * lt) * 0.55 + rng.uniform(-0.5, 0.5)
            out[i0 + k] += bp_zip.step(tone) * env * 0.85
        dt = max(0.011, 0.020 - idx * 0.00035)
        t_tooth += dt
        idx += 1

    # Cuerpo de cuero abriendose + broche suave final (0.36s..0.60s)
    for i in range(n):
        t = i / SR
        roce = lp_leather.step(rng.uniform(-1.0, 1.0))
        roce_env = math.sin(math.pi * min(1.0, max(0.0, (t - 0.04) / 0.42))) ** 1.4 if 0.04 <= t <= 0.46 else 0.0
        thud = 0.0
        if t >= 0.36:
            lt = t - 0.36
            thud = math.sin(2.0 * math.pi * 165.0 * lt) * math.exp(-lt * 24.0) * 0.72
        out[i] += roce * roce_env * 0.60 + thud

    return normalize_peak(fade_edges(out, 0.002, 0.05))


def synth_pet_whistle() -> list[float]:
    """2. pet_whistle (~0.85s): silbido limpio ascendente de dos tonos con leve aire natural."""
    rng = random.Random(302)
    dur = 0.85
    n = int(dur * SR)
    out = [0.0] * n
    bp_air = Biquad("bp", 2400.0, 1.6)
    phase = 0.0

    for i in range(n):
        t = i / SR
        # Primer silbo corto (0.02..0.24s) y segundo silbo ascendente expresivo (0.28..0.80s)
        if 0.02 <= t <= 0.25:
            lt = (t - 0.02) / 0.23
            freq = 1760.0 + 340.0 * (lt ** 1.2)
            env = math.sin(math.pi * lt) ** 0.75
        elif 0.28 <= t <= 0.82:
            lt = (t - 0.28) / 0.54
            freq = 1980.0 + 660.0 * math.sin(lt * math.pi * 0.5)
            # Vibrato leve hacia la cola
            freq += 32.0 * math.sin(2.0 * math.pi * 7.5 * lt) * max(0.0, lt - 0.2)
            env = (min(1.0, lt / 0.08)) * ((1.0 - lt) ** 0.65)
        else:
            freq = 1800.0
            env = 0.0

        phase += 2.0 * math.pi * freq / SR
        # Armonico fundamental puro + toque minimo de octava + soplo filtrado
        pure = math.sin(phase) * 0.85 + math.sin(phase * 2.0) * 0.12
        air = bp_air.step(rng.uniform(-0.18, 0.18)) * 0.28
        out[i] = (pure + air) * env

    return normalize_peak(fade_edges(out, 0.004, 0.05))


def synth_pet_revive() -> list[float]:
    """3. pet_revive (~1.50s): acorde magico calido ascendente con brillo cristalino."""
    dur = 1.50
    n = int(dur * SR)
    out = [0.0] * n
    # Arpegio/acorde mayor calido: C5 -> E5 -> G5 -> B5 -> C6
    notes = [
        (0.00, 523.25, 0.55),
        (0.11, 659.25, 0.55),
        (0.22, 783.99, 0.60),
        (0.34, 987.77, 0.52),
        (0.46, 1046.50, 0.72),
    ]
    for start_s, freq, gain in notes:
        i0 = int(start_s * SR)
        for i in range(i0, n):
            lt = (i - i0) / SR
            attack = min(1.0, lt / 0.018)
            decay = math.exp(-lt * 2.45)
            shimmer = 1.0 + 0.003 * math.sin(2.0 * math.pi * 5.2 * lt)
            sig = (
                math.sin(2.0 * math.pi * freq * shimmer * lt) * 0.68
                + math.sin(2.0 * math.pi * freq * 2.0 * lt) * 0.24 * math.exp(-lt * 3.5)
                + math.sin(2.0 * math.pi * freq * 3.0 * lt) * 0.08 * math.exp(-lt * 5.0)
            )
            out[i] += sig * attack * decay * gain

    # Destellos cristalinos suaves arriba
    rng = random.Random(303)
    for k in range(6):
        t0 = 0.42 + k * 0.12
        f = 1568.0 + k * 210.0 + rng.uniform(-25.0, 25.0)
        i0 = int(t0 * SR)
        for i in range(i0, n):
            lt = (i - i0) / SR
            env = min(1.0, lt / 0.006) * math.exp(-lt * 6.5)
            out[i] += math.sin(2.0 * math.pi * f * lt) * env * 0.22

    return normalize_peak(fade_edges(out, 0.004, 0.12))


def synth_qol_chain() -> list[float]:
    """4. qol_chain (~0.55s): crujido seco organico + pop suave de recoleccion."""
    rng = random.Random(304)
    dur = 0.55
    n = int(dur * SR)
    out = [0.0] * n
    bp_wood = Biquad("bp", 780.0, 1.5)
    pop_phase = 0.0

    # Tres micro-crujidos organicos rapidos (t=0.01, 0.06, 0.11)
    for idx, t0 in enumerate((0.01, 0.055, 0.10)):
        i0 = int(t0 * SR)
        c_freq = 440.0 + idx * 120.0
        for k in range(int(0.05 * SR)):
            if i0 + k >= n:
                break
            lt = k / SR
            env = math.exp(-lt * 85.0)
            wood = math.sin(2.0 * math.pi * c_freq * lt) * 0.45 + bp_wood.step(rng.uniform(-0.8, 0.8)) * 0.75
            out[i0 + k] += wood * env * 0.72

    # Pop suave cristalino (t=0.15..0.52)
    i_pop = int(0.15 * SR)
    for i in range(i_pop, n):
        lt = (i - i_pop) / SR
        freq = 540.0 + 480.0 * min(1.0, lt / 0.08)
        pop_phase += 2.0 * math.pi * freq / SR
        env = min(1.0, lt / 0.008) * math.exp(-lt * 9.5)
        out[i] += (math.sin(pop_phase) * 0.75 + math.sin(pop_phase * 2.0) * 0.18) * env * 0.78

    return normalize_peak(fade_edges(out, 0.002, 0.05))


def synth_shop_register() -> list[float]:
    """5. shop_register (~0.75s): timbre metalico limpio de caja registradora + tintineo monedas."""
    dur = 0.75
    n = int(dur * SR)
    out = [0.0] * n

    # Golpe mecanico cajon (0.00..0.09s)
    for i in range(int(0.09 * SR)):
        lt = i / SR
        out[i] += math.sin(2.0 * math.pi * 190.0 * math.exp(-lt * 14.0) * lt) * math.exp(-lt * 42.0) * 0.60

    # Timbre "Ka-Ching!" metalico de campana doble (t=0.05s y t=0.14s)
    bells = [
        (0.05, 1760.0, 0.55, 11.0),
        (0.14, 2349.32, 0.75, 7.5),
    ]
    for start_s, f0, gain, decay_rate in bells:
        i0 = int(start_s * SR)
        for i in range(i0, n):
            lt = (i - i0) / SR
            env = min(1.0, lt / 0.003) * math.exp(-lt * decay_rate)
            bell = (
                math.sin(2.0 * math.pi * f0 * lt) * 0.70
                + math.sin(2.0 * math.pi * f0 * 2.01 * lt) * 0.22 * math.exp(-lt * 10.0)
                + math.sin(2.0 * math.pi * f0 * 3.03 * lt) * 0.08 * math.exp(-lt * 16.0)
            )
            out[i] += bell * env * gain

    # Tres micro-monedas cayendo (0.28s, 0.37s, 0.48s)
    for idx, (t0, cf) in enumerate(((0.28, 3136.0), (0.37, 3520.0), (0.48, 3951.0))):
        i0 = int(t0 * SR)
        for i in range(i0, n):
            lt = (i - i0) / SR
            env = min(1.0, lt / 0.002) * math.exp(-lt * 18.0)
            out[i] += (math.sin(2.0 * math.pi * cf * lt) * 0.7 + math.sin(2.0 * math.pi * cf * 1.48 * lt) * 0.3) * env * 0.34

    return normalize_peak(fade_edges(out, 0.002, 0.06))


def synth_waystone_activate() -> list[float]:
    """6. waystone_activate (~1.20s): resonancia petrea profunda + acorde cristalino al consagrar obelisco."""
    rng = random.Random(306)
    dur = 1.20
    n = int(dur * SR)
    out = [0.0] * n
    lp_stone = Biquad("lp", 340.0, 1.2)

    # Impacto petreo grave + rumble inicial (0.00..0.55s)
    for i in range(int(0.60 * SR)):
        lt = i / SR
        stone_tone = math.sin(2.0 * math.pi * (82.0 - 18.0 * min(1.0, lt / 0.35)) * lt) * math.exp(-lt * 5.2)
        stone_grit = lp_stone.step(rng.uniform(-1.0, 1.0)) * math.exp(-lt * 7.5)
        out[i] += stone_tone * 0.72 + stone_grit * 0.55

    # Acorde cristalino etereo ascendente (D5 -> A5 -> D6 -> F#6)
    chime_notes = [
        (0.12, 587.33, 0.45),
        (0.22, 880.00, 0.50),
        (0.34, 1174.66, 0.58),
        (0.46, 1479.98, 0.48),
    ]
    for start_s, freq, gain in chime_notes:
        i0 = int(start_s * SR)
        for i in range(i0, n):
            lt = (i - i0) / SR
            env = min(1.0, lt / 0.014) * math.exp(-lt * 3.1)
            sig = (
                math.sin(2.0 * math.pi * freq * lt) * 0.72
                + math.sin(2.0 * math.pi * freq * 2.0 * lt) * 0.20 * math.exp(-lt * 4.5)
                + math.sin(2.0 * math.pi * freq * 3.0 * lt) * 0.08 * math.exp(-lt * 7.0)
            )
            out[i] += sig * env * gain

    return normalize_peak(fade_edges(out, 0.003, 0.10))


def synth_waystone_warp() -> list[float]:
    """7. waystone_warp (~1.35s): barrido espacial luminoso y suave de teletransporte."""
    rng = random.Random(307)
    dur = 1.35
    n = int(dur * SR)
    out = [0.0] * n
    bp_whoosh = Biquad("bp", 900.0, 1.4)
    p1 = 0.0
    p2 = 0.0

    for i in range(n):
        t = i / SR
        norm = t / dur
        # Barrido suave ascendente con vibrato sutil
        f_base = 280.0 + 780.0 * (norm ** 1.35)
        f_harm = f_base * 1.5
        p1 += 2.0 * math.pi * f_base / SR
        p2 += 2.0 * math.pi * f_harm / SR
        sweep_env = (math.sin(math.pi * min(1.0, norm / 0.85)) ** 0.9) * math.exp(-max(0.0, t - 0.65) * 3.4)

        if i % 64 == 0:
            bp_whoosh.set_params("bp", min(3800.0, 520.0 + norm * 2400.0), 1.5)
        air = bp_whoosh.step(rng.uniform(-0.6, 0.6)) * sweep_env * 0.38

        tonal = (math.sin(p1) * 0.62 + math.sin(p2) * 0.30) * sweep_env * 0.68
        out[i] += tonal + air

        # Destello de llegada cristalino (t=0.58s..1.30s)
        if t >= 0.58:
            lt = t - 0.58
            chime_env = min(1.0, lt / 0.012) * math.exp(-lt * 4.2)
            out[i] += (
                math.sin(2.0 * math.pi * 1318.51 * lt) * 0.42
                + math.sin(2.0 * math.pi * 1975.53 * lt) * 0.25
            ) * chime_env

    return normalize_peak(fade_edges(out, 0.004, 0.11))


def synth_arcane_enchant() -> list[float]:
    """8. arcane_enchant (~1.25s): resonancia mistica cristalina + destello armonico ascendente."""
    rng = random.Random(308)
    dur = 1.25
    n = int(dur * SR)
    out = [0.0] * n
    bp_shimmer = Biquad("bp", 1800.0, 2.2)

    # Arpegio mistico suspendido (F#4 -> A4 -> C#5 -> E5 -> G#5)
    notes = [
        (0.00, 369.99, 0.45),
        (0.09, 440.00, 0.50),
        (0.18, 554.37, 0.55),
        (0.28, 659.25, 0.60),
        (0.40, 830.61, 0.65),
        (0.52, 1108.73, 0.50),
    ]
    for start_s, freq, gain in notes:
        i0 = int(start_s * SR)
        for i in range(i0, n):
            lt = (i - i0) / SR
            env = min(1.0, lt / 0.015) * math.exp(-lt * 2.8)
            vib = 1.0 + 0.003 * math.sin(2.0 * math.pi * 5.5 * lt)
            sig = (
                math.sin(2.0 * math.pi * freq * vib * lt) * 0.68
                + math.sin(2.0 * math.pi * freq * 2.0 * lt) * 0.22 * math.exp(-lt * 4.0)
                + math.sin(2.0 * math.pi * freq * 3.0 * lt) * 0.10 * math.exp(-lt * 6.0)
            )
            out[i] += sig * env * gain

    for i in range(n):
        t = i / SR
        air_env = math.sin(math.pi * min(1.0, t / 1.15)) ** 1.3
        out[i] += bp_shimmer.step(rng.uniform(-0.35, 0.35)) * air_env * 0.35

    return normalize_peak(fade_edges(out, 0.003, 0.10))


def synth_arcane_disenchant() -> list[float]:
    """9. arcane_disenchant (~1.05s): succion cristalina descendente + chasquido limpio de extraccion."""
    rng = random.Random(309)
    dur = 1.05
    n = int(dur * SR)
    out = [0.0] * n
    bp_vac = Biquad("bp", 1500.0, 1.8)
    p1 = 0.0
    p2 = 0.0

    for i in range(n):
        t = i / SR
        if t <= 0.62:
            norm = t / 0.62
            freq = 1240.0 - 780.0 * (norm ** 1.25)
            p1 += 2.0 * math.pi * freq / SR
            p2 += 2.0 * math.pi * (freq * 1.498) / SR
            env = min(1.0, norm / 0.08) * (1.0 - norm * 0.25) * math.sin(math.pi * norm) ** 0.4
            if i % 64 == 0:
                bp_vac.set_params("bp", max(380.0, 2200.0 - norm * 1650.0), 1.8)
            air = bp_vac.step(rng.uniform(-0.55, 0.55)) * env * 0.42
            out[i] += (math.sin(p1) * 0.65 + math.sin(p2) * 0.28) * env * 0.72 + air

        # Chasquido cristalino de extraccion a t=0.58s
        if t >= 0.58:
            lt = t - 0.58
            snap = math.sin(2.0 * math.pi * 1760.0 * lt) * math.exp(-lt * 16.0) * 0.62
            pop = math.sin(2.0 * math.pi * 660.0 * lt) * math.exp(-lt * 24.0) * 0.52
            spark = math.sin(2.0 * math.pi * 2637.02 * lt) * math.exp(-lt * 9.5) * 0.35
            out[i] += snap + pop + spark

    return normalize_peak(fade_edges(out, 0.003, 0.09))


def synth_rpg_levelup() -> list[float]:
    """10. rpg_levelup (~1.45s): fanfarria calida corta de 3 notas brillantes al subir nivel RPG."""
    dur = 1.45
    n = int(dur * SR)
    out = [0.0] * n
    # Tres notas brillantes ascendentes G4 -> B4 -> D5 -> G5
    triad = [
        (0.00, 392.00, 0.52, 5.2),
        (0.14, 493.88, 0.58, 4.8),
        (0.28, 587.33, 0.66, 3.8),
        (0.43, 783.99, 0.82, 2.3),
        (0.43, 1567.98, 0.28, 3.4),
    ]
    for start_s, freq, gain, decay in triad:
        i0 = int(start_s * SR)
        for i in range(i0, n):
            lt = (i - i0) / SR
            env = min(1.0, lt / 0.012) * math.exp(-lt * decay)
            sig = (
                math.sin(2.0 * math.pi * freq * lt) * 0.66
                + math.sin(2.0 * math.pi * freq * 2.0 * lt) * 0.24 * math.exp(-lt * 4.0)
                + math.sin(2.0 * math.pi * freq * 3.0 * lt) * 0.10 * math.exp(-lt * 6.5)
            )
            out[i] += sig * env * gain

    return normalize_peak(fade_edges(out, 0.003, 0.12))


def synth_kitchen_cook() -> list[float]:
    """11. kitchen_cook (~1.10s): chisporroteo de sarten/olla burbujeando + campanita breve de platillo listo."""
    rng = random.Random(311)
    dur = 1.10
    n = int(dur * SR)
    out = [0.0] * n
    bp_sizzle = Biquad("bp", 3400.0, 1.2)

    # Chisporroteo continuo suave (0.00..0.72s) + burbujas en olla
    for i in range(int(0.75 * SR)):
        t = i / SR
        sizzle_env = math.sin(math.pi * min(1.0, t / 0.75)) ** 0.7
        noise = rng.uniform(-1.0, 1.0)
        burst = 1.0 + (1.4 if rng.random() < 0.012 else 0.0)
        out[i] += bp_sizzle.step(noise * burst) * sizzle_env * 0.48

    # Cuatro burbujas organicas ascendentes en caldo
    for t0, bf in ((0.10, 290.0), (0.24, 340.0), (0.40, 390.0), (0.55, 450.0)):
        i0 = int(t0 * SR)
        ph = 0.0
        for k in range(int(0.06 * SR)):
            if i0 + k >= n:
                break
            lt = k / SR
            f = bf + 320.0 * (lt / 0.06)
            ph += 2.0 * math.pi * f / SR
            out[i0 + k] += math.sin(ph) * math.exp(-lt * 52.0) * 0.45

    # Campanita metalica limpia "Orden lista!" a t=0.68s
    i_bell = int(0.68 * SR)
    for i in range(i_bell, n):
        lt = (i - i_bell) / SR
        env = min(1.0, lt / 0.003) * math.exp(-lt * 7.8)
        bell = (
            math.sin(2.0 * math.pi * 1567.98 * lt) * 0.68
            + math.sin(2.0 * math.pi * 3135.96 * lt) * 0.24 * math.exp(-lt * 10.0)
        )
        out[i] += bell * env * 0.78

    return normalize_peak(fade_edges(out, 0.003, 0.08))


def synth_gourmet_eat() -> list[float]:
    """12. gourmet_eat (~0.75s): chispazo calido y satisfactorio al activarse el buff gourmet."""
    dur = 0.75
    n = int(dur * SR)
    out = [0.0] * n
    # Dos notas calidas dulces + destello suave (E5 -> A5 -> C#6)
    chords = [
        (0.00, 659.25, 0.55, 6.2),
        (0.09, 880.00, 0.64, 5.2),
        (0.19, 1108.73, 0.70, 4.2),
    ]
    for start_s, freq, gain, decay in chords:
        i0 = int(start_s * SR)
        for i in range(i0, n):
            lt = (i - i0) / SR
            env = min(1.0, lt / 0.010) * math.exp(-lt * decay)
            sig = (
                math.sin(2.0 * math.pi * freq * lt) * 0.70
                + math.sin(2.0 * math.pi * freq * 2.0 * lt) * 0.22 * math.exp(-lt * 5.0)
            )
            out[i] += sig * env * gain

    return normalize_peak(fade_edges(out, 0.003, 0.08))


SFX_SPECS = [
    ("backpack_open", "fcx.sp.backpack_open", synth_backpack_open, 16, 0.90),
    ("pet_whistle", "fcx.sp.pet_whistle", synth_pet_whistle, 32, 0.95),
    ("pet_revive", "fcx.sp.pet_revive", synth_pet_revive, 36, 0.96),
    ("qol_chain", "fcx.sp.qol_chain", synth_qol_chain, 24, 0.85),
    ("shop_register", "fcx.sp.shop_register", synth_shop_register, 24, 0.92),
    ("waystone_activate", "fcx.sp.waystone_activate", synth_waystone_activate, 36, 0.96),
    ("waystone_warp", "fcx.sp.waystone_warp", synth_waystone_warp, 36, 0.94),
    ("arcane_enchant", "fcx.sp.arcane_enchant", synth_arcane_enchant, 28, 0.94),
    ("arcane_disenchant", "fcx.sp.arcane_disenchant", synth_arcane_disenchant, 28, 0.92),
    ("rpg_levelup", "fcx.sp.rpg_levelup", synth_rpg_levelup, 32, 0.96),
    ("kitchen_cook", "fcx.sp.kitchen_cook", synth_kitchen_cook, 28, 0.92),
    ("gourmet_eat", "fcx.sp.gourmet_eat", synth_gourmet_eat, 24, 0.90),
]


def write_wav(path: Path, samples: list[float]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        frames = bytearray()
        for s in samples:
            v = int(max(-32767, min(32767, round(s * 32767.0))))
            frames.extend(struct.pack("<h", v))
        wf.writeframes(bytes(frames))


def run_ffmpeg_and_probe(wav_path: Path, ogg_path: Path) -> dict:
    ogg_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-i", str(wav_path),
        "-af", "silenceremove=start_periods=1:start_threshold=-55dB",
        "-c:a", "libvorbis", "-ac", "1", "-ar", "22050", "-q:a", "1.5",
        str(ogg_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg fallo para {ogg_path.name}: {res.stderr}")

    probe_cmd = [
        "ffprobe", "-v", "error",
        "-show_entries", "stream=codec_name,sample_rate,channels:format=duration,size",
        "-of", "json", str(ogg_path),
    ]
    p = subprocess.run(probe_cmd, capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"ffprobe fallo para {ogg_path.name}: {p.stderr}")
    data = json.loads(p.stdout)
    stream = data["streams"][0]
    fmt = data["format"]
    if stream["codec_name"] != "vorbis" or int(stream["sample_rate"]) != 22050 or int(stream["channels"]) != 1:
        raise RuntimeError(f"Stream invalido en {ogg_path.name}: {stream}")
    return {
        "name": ogg_path.name,
        "bytes": int(fmt["size"]),
        "duration": float(fmt["duration"]),
    }


def main() -> int:
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        print("ERROR: ffmpeg y ffprobe son requeridos en PATH.", file=sys.stderr)
        return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    sound_defs: dict[str, dict] = {}
    total_bytes = 0

    try:
        for file_stem, sound_id, synth_fn, max_dist, vol in SFX_SPECS:
            samples = synth_fn()
            wav_path = TMP_DIR / f"{file_stem}.wav"
            ogg_path = OUT_DIR / f"{file_stem}.ogg"
            write_wav(wav_path, samples)
            info = run_ffmpeg_and_probe(wav_path, ogg_path)
            total_bytes += info["bytes"]
            print(
                f"OK {info['name']}: {info['bytes']} bytes "
                f"({info['bytes'] / 1024:.2f} KB), {info['duration']:.2f}s, 22050 Hz mono Vorbis"
            )
            sound_defs[sound_id] = {
                "category": "neutral",
                "max_distance": max_dist,
                "sounds": [
                    {
                        "name": f"sounds/fcx/sp/{file_stem}",
                        "volume": vol,
                        "load_on_low_memory": True,
                    }
                ],
            }
    finally:
        shutil.rmtree(TMP_DIR, ignore_errors=True)
        if (ROOT / ".tmp").is_dir() and not any((ROOT / ".tmp").iterdir()):
            (ROOT / ".tmp").rmdir()

    SND_DEF_PATH.parent.mkdir(parents=True, exist_ok=True)
    SND_DEF_PATH.write_text(
        json.dumps({"format_version": "1.14.0", "sound_definitions": sound_defs}, indent=2) + "\n",
        encoding="utf-8",
    )

    total_kb = total_bytes / 1024.0
    print(f"TOTAL_SFX: {total_bytes} bytes ({total_kb:.2f} KB)")
    if total_kb >= 170.0:
        print(f"ERROR: peso combinado {total_kb:.2f} KB >= 170 KB!", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
