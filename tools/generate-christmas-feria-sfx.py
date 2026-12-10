#!/usr/bin/env python3
"""
Generador reproducible (Fase 9B v1.9.0) de 4 SFX adicionales de Feria Pirotecnica Mexicana
(DSP fisico puro en Python + post-procesado ffmpeg OGG Vorbis mono 22050 Hz -q:a 2):
  1. snap_pop.ogg      (~0.25s) — tronido seco y rapido (Brujitas, Metralleta, Flash)
  2. buzz_spin.ogg     (~1.20s) — zumbido giratorio agudo (Abejita, Rehilete, Buscapies)
  3. fountain_hiss.ogg (~1.80s) — siseo potente continuo de chorro de polvora (Volcan, Bengala, Torito)
  4. heavy_cannon.ogg  (~2.10s) — detonacion super grave y seca de petardo pesado (R-15, Mortero, Torito)

Actualiza automaticamente resource_packs/christmas_event_rp/sounds/sound_definitions.json
conservando intactos los 8 sonidos de la Fase 9A.
"""

from __future__ import annotations

import json
import math
import os
import random
import shutil
import struct
import subprocess
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "resource_packs" / "christmas_event_rp" / "sounds" / "fcx" / "fw"
SOUND_DEFS_PATH = ROOT / "resource_packs" / "christmas_event_rp" / "sounds" / "sound_definitions.json"
TMP_DIR = ROOT / ".tmp" / "fw_feria_sfx_raw"

SR = 44100
TARGET_PEAK_DBFS = -1.5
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
            raise ValueError(mode)
        inv = 1.0 / a0
        self.b0, self.b1, self.b2 = b0 * inv, b1 * inv, b2 * inv
        self.a1, self.a2 = a1 * inv, a2 * inv

    def step(self, x: float) -> float:
        y = self.b0 * x + self.z1
        self.z1 = self.b1 * x - self.a1 * y + self.z2
        self.z2 = self.b2 * x - self.a2 * y
        return y


def normalize_peak(buf: list[float], peak_lin: float = TARGET_PEAK_LIN) -> list[float]:
    mx = max((abs(v) for v in buf), default=0.0)
    if mx <= 1e-9:
        return buf
    g = peak_lin / mx
    return [max(-0.999, min(0.999, v * g)) for v in buf]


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


def synth_snap_pop() -> list[float]:
    """Tronido seco y rapido (~0.26s) para Brujitas y Metralleta."""
    rng = random.Random(901)
    n = int(0.26 * SR)
    bp = Biquad("bp", 2400.0, 0.85)
    hp = Biquad("hp", 520.0, 0.7)
    out = [0.0] * n
    for i in range(n):
        t = i / SR
        # Crack instantaneo (< 3 ms) + cuerpo seco + mini cola
        crack = math.exp(-t * 210.0) * (rng.uniform(-1.0, 1.0) * 1.4 + math.sin(2.0 * math.pi * 1650.0 * t) * 0.7)
        body = math.exp(-t * 48.0) * bp.step(rng.uniform(-1.0, 1.0)) * 1.15
        tail = math.exp(-t * 18.0) * hp.step(rng.uniform(-1.0, 1.0)) * 0.25
        out[i] = math.tanh((crack + body + tail) * 1.6)
    out = apply_echo(out, [(0.045, 0.22, 2200.0), (0.095, 0.10, 1400.0)])
    return normalize_peak(out)


def synth_buzz_spin() -> list[float]:
    """Zumbido giratorio agudo (~1.22s) para Abejita, Rehilete y Buscapies."""
    rng = random.Random(902)
    n = int(1.22 * SR)
    bp = Biquad("bp", 3200.0, 1.2)
    out = [0.0] * n
    phase = 0.0
    for i in range(n):
        t = i / SR
        u = t / 1.22
        # Aceleracion de giro + modulacion Doppler de aspas
        env = min(1.0, t / 0.05) * (1.0 - max(0.0, (u - 0.80) / 0.20))
        freq = 540.0 + 980.0 * (u ** 0.75) + 85.0 * math.sin(2.0 * math.pi * (14.0 + 18.0 * u) * t)
        phase += 2.0 * math.pi * freq / SR
        spin_am = 0.65 + 0.35 * math.sin(2.0 * math.pi * (18.0 + 26.0 * u) * t)
        tone = (math.sin(phase) * 0.62 + math.sin(phase * 2.0) * 0.28 + math.sin(phase * 3.0) * 0.14) * spin_am
        hiss = bp.step(rng.uniform(-1.0, 1.0)) * (0.45 + 0.35 * spin_am)
        out[i] = math.tanh((tone * 0.68 + hiss * 0.62) * env * 1.35)
    return normalize_peak(out)


def synth_fountain_hiss() -> list[float]:
    """Siseo potente continuo de chorro de polvora (~1.82s) para Volcan, Bengala y Torito."""
    rng = random.Random(903)
    n = int(1.82 * SR)
    hp = Biquad("hp", 1450.0, 0.75)
    bp_mid = Biquad("bp", 920.0, 1.1)
    bp_hi = Biquad("bp", 4800.0, 1.0)
    out = [0.0] * n
    for i in range(n):
        t = i / SR
        u = t / 1.82
        env = min(1.0, t / 0.08) * (1.0 - max(0.0, (u - 0.84) / 0.16))
        w = rng.uniform(-1.0, 1.0)
        # Chorro turbulento + micro-chispas aleatorias
        mod = 0.82 + 0.18 * math.sin(2.0 * math.pi * 11.0 * t) + 0.10 * math.sin(2.0 * math.pi * 27.0 * t)
        jet = hp.step(w) * 0.65 + bp_mid.step(w) * 0.42 + bp_hi.step(w) * 0.55
        spark = (rng.uniform(-1.0, 1.0) * 1.4) if rng.random() < 0.014 else 0.0
        out[i] = math.tanh((jet * mod + spark * 0.55) * env * 1.25)
    return normalize_peak(out)


def synth_heavy_cannon() -> list[float]:
    """Detonacion super grave y seca de petardo pesado (~2.10s) para R-15 y Mortero."""
    rng = random.Random(904)
    n = int(2.10 * SR)
    lp_sub = Biquad("lp", 190.0, 0.9)
    bp_punch = Biquad("bp", 420.0, 0.8)
    hp_crack = Biquad("hp", 1800.0, 0.7)
    out = [0.0] * n
    phase = 0.0
    for i in range(n):
        t = i / SR
        # Barrido subgrave de impacto (115 Hz -> 34 Hz)
        f_sub = 34.0 + 82.0 * math.exp(-t * 14.0)
        phase += 2.0 * math.pi * f_sub / SR
        sub = math.sin(phase) * math.exp(-t * 3.1) * 1.25
        w = rng.uniform(-1.0, 1.0)
        crack = hp_crack.step(w) * math.exp(-t * 65.0) * 1.35
        punch = bp_punch.step(w) * math.exp(-t * 11.5) * 1.15
        rumble = lp_sub.step(w) * math.exp(-t * 1.85) * 0.85
        out[i] = math.tanh((sub + crack + punch + rumble) * 1.45)
    out = apply_echo(out, [
        (0.14, 0.36, 1200.0),
        (0.31, 0.24, 780.0),
        (0.56, 0.14, 520.0),
        (0.88, 0.08, 360.0),
    ])
    return normalize_peak(out)


def write_wav(path: Path, buf: list[float]) -> None:
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        frames = struct.pack(f"<{len(buf)}h", *[max(-32767, min(32767, int(round(s * 32767.0)))) for s in buf])
        wf.writeframes(frames)


def convert_to_ogg(wav_path: Path, ogg_path: Path) -> dict:
    af = (
        "silenceremove=start_periods=1:start_silence=0.02:start_threshold=-50dB,"
        "areverse,"
        "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-48dB,"
        "areverse,"
        "alimiter=limit=0.841:attack=2:release=40"
    )
    subprocess.run(
        [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-i", str(wav_path),
            "-af", af,
            "-ac", "1", "-ar", "22050",
            "-c:a", "libvorbis", "-q:a", "2",
            str(ogg_path),
        ],
        check=True,
    )
    res = subprocess.run(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration,size:stream=codec_name,channels,sample_rate",
            "-of", "json",
            str(ogg_path),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    info = json.loads(res.stdout)
    stream = info["streams"][0]
    fmt = info["format"]
    return {
        "file": ogg_path.name,
        "codec": stream.get("codec_name"),
        "channels": stream.get("channels"),
        "sample_rate": stream.get("sample_rate"),
        "duration": round(float(fmt.get("duration", 0.0)), 2),
        "bytes": int(fmt.get("size", 0)),
    }


def update_sound_definitions() -> None:
    with open(SOUND_DEFS_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)
    defs = data.setdefault("sound_definitions", {})
    additions = {
        "fcx.fw.snap_pop": ("sounds/fcx/fw/snap_pop", 28, 0.92),
        "fcx.fw.buzz_spin": ("sounds/fcx/fw/buzz_spin", 32, 0.88),
        "fcx.fw.fountain_hiss": ("sounds/fcx/fw/fountain_hiss", 32, 0.88),
        "fcx.fw.heavy_cannon": ("sounds/fcx/fw/heavy_cannon", 64, 1.0),
    }
    for key, (path_no_ext, max_dist, vol) in additions.items():
        defs[key] = {
            "category": "neutral",
            "max_distance": max_dist,
            "sounds": [
                {
                    "name": path_no_ext,
                    "volume": vol,
                    "load_on_low_memory": True,
                }
            ],
        }
    with open(SOUND_DEFS_PATH, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    specs = [
        ("snap_pop", synth_snap_pop),
        ("buzz_spin", synth_buzz_spin),
        ("fountain_hiss", synth_fountain_hiss),
        ("heavy_cannon", synth_heavy_cannon),
    ]
    total_bytes = 0
    try:
        for name, fn in specs:
            wav_p = TMP_DIR / f"{name}.wav"
            ogg_p = OUT_DIR / f"{name}.ogg"
            buf = fn()
            write_wav(wav_p, buf)
            meta = convert_to_ogg(wav_p, ogg_p)
            total_bytes += meta["bytes"]
            print(
                f"OK {meta['file']:18s} | {meta['codec']} {meta['channels']}ch {meta['sample_rate']}Hz "
                f"| {meta['duration']:4.2f}s | {meta['bytes']/1024:.2f} KB"
            )
    finally:
        shutil.rmtree(TMP_DIR, ignore_errors=True)
        # Limpiar .tmp si quedo vacio
        tmp_root = ROOT / ".tmp"
        if tmp_root.exists() and not any(tmp_root.iterdir()):
            tmp_root.rmdir()

    update_sound_definitions()
    print(f"TOTAL 4 nuevos SFX: {total_bytes/1024:.2f} KB ({total_bytes} bytes)")


if __name__ == "__main__":
    main()
