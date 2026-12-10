#!/usr/bin/env python3
"""
Generador y re-masterizador reproducible de 16 SFX de Pirotecnia (DSP fisico + ffmpeg OGG Vorbis):
  - Re-masteriza los 8 SFX base de Fase 9A con mayor punch en graves/medios, recorte limpio
    de silencio inicial y normalizacion de pico a -1.0 dBFS.
  - Genera 8 NUEVOS SFX distintos para la actualizacion de Baterias 100-1,000 tiros:
      1. titanium_salute.ogg (~2.2s) — bombazo seco ultrapotente de trueno metalico + eco largo
      2. zipper_rapid.ogg    (~0.9s) — rafaga ritmica veloz pum-pum-pum-pum para Z_SWEEP_FAST
      3. crossette_split.ogg (~1.4s) — estallido inicial + 4 chasquidos secos repartidos
      4. hummer_spin.ogg     (~1.3s) — zumbido oscilante tipo tourbillon / trompo aereo
      5. screech_serpent.ogg (~1.1s) — chillido agudo erratico de serpiente pirotecnica
      6. kamuro_cascade.ogg  (~2.4s) — siseo dorado profundo y envolvente de brocado pesado
      7. double_pop.ogg      (~1.5s) — doble detonacion encadenada BUM-PAW
      8. distant_echo.ogg    (~2.0s) — retumbo grave reverberado lejano de cielo abierto

Post-procesado obligatorio con ffmpeg:
  - Trim de silencio inicial/final
  - Normalizacion a -1.0 dBFS
  - OGG Vorbis (libvorbis), mono (-ac 1), 22050 Hz (-ar 22050), -q:a 1.5
  - Verificacion con ffprobe + actualizacion de sounds/sound_definitions.json
  - Limpieza automatica de .tmp/fw_sfx_v2_raw/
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
RP_DIR = ROOT / "resource_packs" / "christmas_event_rp"
OUT_DIR = RP_DIR / "sounds" / "fcx" / "fw"
SND_DEF_PATH = RP_DIR / "sounds" / "sound_definitions.json"
TMP_DIR = ROOT / ".tmp" / "fw_sfx_v2_raw"

SR = 44100
TARGET_PEAK_DBFS = -1.0
TARGET_PEAK_LIN = 10.0 ** (TARGET_PEAK_DBFS / 20.0)


# =============================================================================
# Primitivas DSP
# =============================================================================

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
        elif mode == "hp":
            b0 = (1.0 + cw) * 0.5
            b1 = -(1.0 + cw)
            b2 = (1.0 + cw) * 0.5
        elif mode == "bp":
            b0 = alpha
            b1 = 0.0
            b2 = -alpha
        else:
            raise ValueError(f"Unsupported mode: {mode}")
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


def apply_outdoor_echo(buf: list[float], taps: list[tuple[float, float, float]]) -> list[float]:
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


def fade_edges(buf: list[float], fade_in_s: float = 0.002, fade_out_s: float = 0.04) -> list[float]:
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
# 8 NUEVOS SFX (DSP Fisico)
# =============================================================================

def synth_titanium_salute() -> list[float]:
    """1. titanium_salute (~2.2s): bombazo seco ultrapotente de trueno metalico + eco largo."""
    rng = random.Random(901)
    dur = 2.20
    n = int(dur * SR)
    buf = [0.0] * n
    lp_roar = Biquad("lp", 6800.0, 0.8)
    bp_metal = Biquad("bp", 1450.0, 2.2)
    hp_snap = Biquad("hp", 2600.0, 0.7)
    ph = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        if i % 64 == 0:
            lp_roar.set_params("lp", 155.0 + 6400.0 * math.exp(-t / 0.09), 0.78)
        # Subgrave ultrapotente 140 Hz -> 30 Hz
        f_sub = 30.0 + 110.0 * math.exp(-t / 0.042)
        ph += 2.0 * math.pi * f_sub / SR
        sub = math.sin(ph) * math.exp(-t / 0.28) * (1.0 - math.exp(-t / 0.0012))
        snap = hp_snap.step(w) * math.exp(-t / 0.014) * 1.45
        metal = bp_metal.step(w) * math.exp(-t / 0.048) * 1.1
        roar = lp_roar.step(w) * math.exp(-t / 0.36) * 1.5
        buf[i] = soft_clip(sub * 1.35 + snap + metal + roar, 1.65)
    buf = apply_outdoor_echo(buf, [
        (0.16, 0.42, 720.0),
        (0.35, 0.30, 480.0),
        (0.62, 0.20, 320.0),
        (0.95, 0.13, 240.0),
        (1.32, 0.07, 190.0),
    ])
    return normalize_peak(fade_edges(buf, 0.001, 0.12))


def synth_zipper_rapid() -> list[float]:
    """2. zipper_rapid (~0.90s): rafaga ritmica veloz pum-pum-pum-pum para Z_SWEEP_FAST."""
    rng = random.Random(902)
    dur = 0.90
    n = int(dur * SR)
    buf = [0.0] * n
    shots = [0.01, 0.12, 0.23, 0.34, 0.45, 0.56, 0.67]
    for idx, t0 in enumerate(shots):
        start = int(t0 * SR)
        length = int(0.18 * SR)
        pitch_mul = 0.92 + idx * 0.045
        bp_tube = Biquad("bp", 260.0 * pitch_mul, 2.0)
        lp_puff = Biquad("lp", 1600.0, 0.7)
        ph = 0.0
        for j in range(length):
            k = start + j
            if k >= n:
                break
            t = j / SR
            f = (52.0 + 135.0 * math.exp(-t / 0.022)) * pitch_mul
            ph += 2.0 * math.pi * f / SR
            w = rng.uniform(-1.0, 1.0)
            body = math.sin(ph) * math.exp(-t / 0.055)
            tube = bp_tube.step(w) * math.exp(-t / 0.042) * 1.15
            puff = lp_puff.step(w) * math.exp(-t / 0.075) * 0.55
            buf[k] += soft_clip(body * 1.15 + tube + puff, 1.35)
    buf = apply_outdoor_echo(buf, [(0.09, 0.18, 900.0)])
    return normalize_peak(fade_edges(buf, 0.002, 0.06))


def synth_crossette_split() -> list[float]:
    """3. crossette_split (~1.40s): estallido inicial seguido de 4 chasquidos secos repartidos."""
    rng = random.Random(903)
    dur = 1.40
    n = int(dur * SR)
    buf = [0.0] * n
    # Estallido inicial en t=0.0
    lp0 = Biquad("lp", 3600.0, 0.7)
    ph0 = 0.0
    for j in range(int(0.32 * SR)):
        t = j / SR
        w = rng.uniform(-1.0, 1.0)
        f = 48.0 + 95.0 * math.exp(-t / 0.035)
        ph0 += 2.0 * math.pi * f / SR
        buf[j] += soft_clip(math.sin(ph0) * math.exp(-t / 0.11) + lp0.step(w) * math.exp(-t / 0.14) * 0.9, 1.35)
    # 4 chasquidos secos repartidos (cruz N/S/E/O)
    splits = [(0.28, 1.05, 0.95), (0.39, 1.18, 0.90), (0.51, 0.94, 0.95), (0.64, 1.12, 0.88)]
    for t0, pmul, amp in splits:
        start = int(t0 * SR)
        length = int(0.32 * SR)
        hp_c = Biquad("hp", 1400.0 * pmul, 0.8)
        bp_c = Biquad("bp", 480.0 * pmul, 1.5)
        ph = 0.0
        for j in range(length):
            k = start + j
            if k >= n:
                break
            t = j / SR
            w = rng.uniform(-1.0, 1.0)
            ph += 2.0 * math.pi * (65.0 + 115.0 * math.exp(-t / 0.018)) * pmul / SR
            s = math.sin(ph) * math.exp(-t / 0.05) * 0.9 + hp_c.step(w) * math.exp(-t / 0.025) * 1.2 + bp_c.step(w) * math.exp(-t / 0.08) * 0.85
            buf[k] += soft_clip(s * amp, 1.4)
    buf = apply_outdoor_echo(buf, [(0.14, 0.24, 1100.0), (0.30, 0.12, 620.0)])
    return normalize_peak(fade_edges(buf, 0.002, 0.08))


def synth_hummer_spin() -> list[float]:
    """4. hummer_spin (~1.30s): zumbido oscilante tipo trompo/tourbillon girando en el aire."""
    rng = random.Random(904)
    dur = 1.30
    n = int(dur * SR)
    buf = [0.0] * n
    bp_air = Biquad("bp", 1900.0, 1.8)
    ph = 0.0
    lfo_ph = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        # Frecuencia de giro Doppler 14 Hz -> 26 Hz -> 18 Hz
        spin_rate = 14.0 + 12.0 * math.sin(u * math.pi)
        lfo_ph += 2.0 * math.pi * spin_rate / SR
        lfo = math.sin(lfo_ph)
        # Tono zumbador 420-840 Hz modulado por Doppler
        f_base = 460.0 + 340.0 * (u ** 0.7) + 115.0 * lfo
        ph += 2.0 * math.pi * f_base / SR
        env = min(1.0, t / 0.06) * (1.0 - max(0.0, (t - (dur - 0.18)) / 0.18))
        am = 0.62 + 0.38 * math.cos(lfo_ph)
        tone = (math.sin(ph) * 0.72 + math.sin(ph * 2.0) * 0.30 + math.sin(ph * 3.0) * 0.14)
        air = bp_air.step(rng.uniform(-1.0, 1.0)) * (0.35 + 0.25 * abs(lfo))
        buf[i] = soft_clip((tone + air) * am * env, 1.25)
    buf = apply_outdoor_echo(buf, [(0.10, 0.16, 1800.0)])
    return normalize_peak(fade_edges(buf, 0.006, 0.07))


def synth_screech_serpent() -> list[float]:
    """5. screech_serpent (~1.10s): chillido agudo erratico de serpiente pirotecnica subiendo."""
    rng = random.Random(905)
    dur = 1.10
    n = int(dur * SR)
    buf = [0.0] * n
    bp_jet = Biquad("bp", 3400.0, 2.0)
    ph = 0.0
    wob_ph = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        wob_ph += 2.0 * math.pi * (24.0 + 22.0 * u) / SR
        erratic = math.sin(wob_ph) * 320.0 + math.sin(wob_ph * 2.3) * 140.0
        f = 1550.0 + 2600.0 * (u ** 0.85) + erratic
        ph += 2.0 * math.pi * max(400.0, f) / SR
        env = min(1.0, t / 0.04) * (1.0 - max(0.0, (t - (dur - 0.14)) / 0.14))
        sig = math.sin(ph) * 0.74 + math.sin(ph * 2.0 + 0.6) * 0.28 + bp_jet.step(rng.uniform(-1.0, 1.0)) * 0.35
        buf[i] = soft_clip(sig * env, 1.35)
    buf = apply_outdoor_echo(buf, [(0.09, 0.16, 2600.0)])
    return normalize_peak(fade_edges(buf, 0.005, 0.06))


def synth_kamuro_cascade() -> list[float]:
    """6. kamuro_cascade (~2.40s): siseo dorado profundo y envolvente de brocado pesado cayendo."""
    rng = random.Random(906)
    dur = 2.40
    n = int(dur * SR)
    buf = [0.0] * n
    lp_gold = Biquad("lp", 3200.0, 0.7)
    bp_shimmer = Biquad("bp", 4800.0, 1.4)
    bp_warm = Biquad("bp", 920.0, 1.0)
    lp_mod = Biquad("lp", 18.0, 0.7)
    for i in range(n):
        t = i / SR
        u = t / dur
        w = rng.uniform(-1.0, 1.0)
        if i % 128 == 0:
            lp_gold.set_params("lp", 3400.0 - 1800.0 * u, 0.7)
        swell = min(1.0, t / 0.12) * math.exp(-max(0.0, t - 0.25) / 0.95)
        mod = 0.68 + 0.42 * abs(lp_mod.step(rng.uniform(-1.0, 1.0)))
        s = (lp_gold.step(w) * 0.65 + bp_shimmer.step(w) * 0.48 + bp_warm.step(w) * 0.42) * swell * mod
        buf[i] = s
    # 75 micro-destellos suaves de brocado
    for _ in range(75):
        t0 = rng.uniform(0.08, dur - 0.25)
        idx = int(t0 * SR)
        amp = rng.uniform(0.18, 0.52) * math.exp(-t0 / 1.4)
        flt = Biquad("bp", rng.uniform(3600.0, 7600.0), 3.2)
        length = int(rng.uniform(0.004, 0.012) * SR)
        for j in range(length):
            k = idx + j
            if k >= n:
                break
            buf[k] += flt.step(rng.uniform(-1.0, 1.0)) * amp * math.exp(-j / (length * 0.35)) * 1.6
    buf = [soft_clip(v, 1.2) for v in buf]
    return normalize_peak(fade_edges(buf, 0.01, 0.14))


def synth_double_pop() -> list[float]:
    """7. double_pop (~1.50s): doble detonacion encadenada BUM-PAW."""
    rng = random.Random(907)
    dur = 1.50
    n = int(dur * SR)
    buf = [0.0] * n
    events = [(0.0, 0.92, 1.0, 0.22), (0.44, 1.18, 1.12, 0.30)]
    for t0, pmul, amp, decay in events:
        start = int(t0 * SR)
        length = int(0.95 * SR)
        lp = Biquad("lp", 4800.0, 0.75)
        hp = Biquad("hp", 1800.0, 0.8)
        ph = 0.0
        for j in range(length):
            k = start + j
            if k >= n:
                break
            t = j / SR
            w = rng.uniform(-1.0, 1.0)
            if j % 64 == 0:
                lp.set_params("lp", 200.0 + 4800.0 * math.exp(-t / 0.11), 0.75)
            f = (36.0 + 96.0 * math.exp(-t / 0.05)) * pmul
            ph += 2.0 * math.pi * f / SR
            sub = math.sin(ph) * math.exp(-t / decay) * (1.0 - math.exp(-t / 0.002))
            crack = hp.step(w) * math.exp(-t / 0.015) * 1.1
            roar = lp.step(w) * math.exp(-t / (decay * 1.15)) * 1.25
            buf[k] += soft_clip((sub * 1.2 + crack + roar) * amp, 1.45)
    buf = apply_outdoor_echo(buf, [(0.15, 0.28, 720.0), (0.34, 0.16, 420.0)])
    return normalize_peak(fade_edges(buf, 0.002, 0.10))


def synth_distant_echo() -> list[float]:
    """8. distant_echo (~2.00s): retumbo grave reverberado lejano de cielo nocturno abierto."""
    rng = random.Random(908)
    dur = 2.00
    n = int(dur * SR)
    buf = [0.0] * n
    lp1 = Biquad("lp", 360.0, 0.75)
    lp2 = Biquad("lp", 180.0, 0.85)
    lp_mod = Biquad("lp", 7.0, 0.7)
    ph = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        # Ataque suave (retumbo que llega despues del estallido) + cola muy larga
        env = min(1.0, t / 0.14) * math.exp(-max(0.0, t - 0.14) / 0.68)
        swell = 0.68 + 0.42 * abs(lp_mod.step(rng.uniform(-1.0, 1.0)))
        ph += 2.0 * math.pi * (38.0 + 18.0 * math.exp(-t / 0.4)) / SR
        rumble = (lp1.step(w) * 1.25 + lp2.step(w) * 1.35 + math.sin(ph) * 0.45) * env * swell
        buf[i] = soft_clip(rumble, 1.3)
    buf = apply_outdoor_echo(buf, [(0.24, 0.38, 280.0), (0.55, 0.24, 210.0), (0.92, 0.14, 170.0)])
    return normalize_peak(fade_edges(buf, 0.02, 0.18))


# =============================================================================
# Post-procesado con ffmpeg (Remaster + 8 Nuevos -> OGG Vorbis mono 22050 Hz)
# =============================================================================

def run_ffmpeg_encode(in_path: Path, out_ogg: Path, remaster_punch: bool = False) -> None:
    af_parts = [
        "silenceremove=start_periods=1:start_duration=0.005:start_threshold=-52dB",
    ]
    if remaster_punch:
        # Mayor punch en graves/medios para los 8 SFX base
        af_parts.append("equalizer=f=90:t=q:w=1.1:g=2.5")
        af_parts.append("equalizer=f=1200:t=q:w=1.2:g=1.8")
        af_parts.append("alimiter=limit=0.89:attack=2:release=40")
    else:
        af_parts.append("alimiter=limit=0.89:attack=2:release=40")
    af_parts.append("areverse,silenceremove=start_periods=1:start_duration=0.02:start_threshold=-55dB,areverse")

    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(in_path),
        "-af", ",".join(af_parts),
        "-ac", "1",
        "-ar", "22050",
        "-c:a", "libvorbis",
        "-q:a", "1.5",
        str(out_ogg),
    ]
    subprocess.run(cmd, check=True)


def probe_ogg(path: Path) -> tuple[str, int, int, float, int]:
    cmd = [
        "ffprobe", "-v", "error", "-select_streams", "a:0",
        "-show_entries", "stream=codec_name,sample_rate,channels:format=duration",
        "-of", "json", str(path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    data = json.loads(res.stdout)
    st = data["streams"][0]
    dur = float(data["format"]["duration"])
    return st["codec_name"], int(st["sample_rate"]), int(st["channels"]), dur, path.stat().st_size


def update_sound_definitions() -> None:
    with open(SND_DEF_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)
    sd = data.setdefault("sound_definitions", {})

    # Subir max_distance en los 8 SFX base de estallido aereo para alcance imponente (72-96)
    boost_dist = {
        "fcx.fw.fuse_sizzle": (28, 0.95),
        "fcx.fw.mortar_thump": (44, 1.0),
        "fcx.fw.whistle_rise": (64, 0.92),
        "fcx.fw.boom_deep": (86, 1.0),
        "fcx.fw.burst_crisp": (76, 1.0),
        "fcx.fw.crackle_rain": (76, 1.0),
        "fcx.fw.willow_shimmer": (72, 0.95),
        "fcx.fw.mine_whoosh": (44, 1.0),
        "fcx.fw.heavy_cannon": (88, 1.0),
    }
    for key, (dist, vol) in boost_dist.items():
        if key in sd:
            sd[key]["max_distance"] = dist
            if sd[key].get("sounds"):
                sd[key]["sounds"][0]["volume"] = vol

    # Registrar los 8 NUEVOS SFX
    new_defs = {
        "fcx.fw.titanium_salute": ("sounds/fcx/fw/titanium_salute", 96, 1.0),
        "fcx.fw.zipper_rapid": ("sounds/fcx/fw/zipper_rapid", 48, 1.0),
        "fcx.fw.crossette_split": ("sounds/fcx/fw/crossette_split", 78, 1.0),
        "fcx.fw.hummer_spin": ("sounds/fcx/fw/hummer_spin", 64, 0.92),
        "fcx.fw.screech_serpent": ("sounds/fcx/fw/screech_serpent", 68, 0.92),
        "fcx.fw.kamuro_cascade": ("sounds/fcx/fw/kamuro_cascade", 80, 0.96),
        "fcx.fw.double_pop": ("sounds/fcx/fw/double_pop", 82, 1.0),
        "fcx.fw.distant_echo": ("sounds/fcx/fw/distant_echo", 96, 0.92),
    }
    for key, (rel_path, dist, vol) in new_defs.items():
        sd[key] = {
            "category": "neutral",
            "max_distance": dist,
            "sounds": [
                {
                    "name": rel_path,
                    "volume": vol,
                    "load_on_low_memory": True,
                }
            ],
        }

    with open(SND_DEF_PATH, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if TMP_DIR.exists():
        shutil.rmtree(TMP_DIR)
    TMP_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Re-masterizar los 8 SFX base con mayor punch (-1.0 dBFS, EQ graves/medios)
    base_8 = [
        "fuse_sizzle", "mortar_thump", "whistle_rise", "boom_deep",
        "burst_crisp", "crackle_rain", "willow_shimmer", "mine_whoosh",
    ]
    for name in base_8:
        src = OUT_DIR / f"{name}.ogg"
        if src.exists():
            tmp_copy = TMP_DIR / f"{name}_src.ogg"
            shutil.copy2(src, tmp_copy)
            run_ffmpeg_encode(tmp_copy, src, remaster_punch=True)

    # 2. Sintetizar y codificar los 8 NUEVOS SFX
    new_8 = [
        ("titanium_salute", synth_titanium_salute),
        ("zipper_rapid", synth_zipper_rapid),
        ("crossette_split", synth_crossette_split),
        ("hummer_spin", synth_hummer_spin),
        ("screech_serpent", synth_screech_serpent),
        ("kamuro_cascade", synth_kamuro_cascade),
        ("double_pop", synth_double_pop),
        ("distant_echo", synth_distant_echo),
    ]
    for name, fn in new_8:
        wav_path = TMP_DIR / f"{name}.wav"
        ogg_path = OUT_DIR / f"{name}.ogg"
        write_wav(wav_path, fn())
        run_ffmpeg_encode(wav_path, ogg_path, remaster_punch=False)

    # 3. Actualizar sound_definitions.json
    update_sound_definitions()

    # 4. Verificar todos los OGG en sounds/fcx/fw/ con ffprobe
    total_bytes = 0
    cake_16_bytes = 0
    cake_16_set = set(base_8 + [n for n, _ in new_8])
    print("[SFX V2] Verificacion ffprobe:")
    for p in sorted(OUT_DIR.glob("*.ogg")):
        codec, sr, ch, dur, sz = probe_ogg(p)
        assert codec == "vorbis" and sr == 22050 and ch == 1, f"Invalid OGG {p}: {codec} {sr} {ch}"
        total_bytes += sz
        if p.stem in cake_16_set:
            cake_16_bytes += sz
        tag = "NEW" if p.stem in {n for n, _ in new_8} else ("REMASTER" if p.stem in base_8 else "FERIA")
        print(f"  [{tag:8s}] {p.name:22s} | {codec} {sr}Hz mono | {dur:4.2f}s | {sz/1024:5.1f} KB")

    print(f"[OK] 16 SFX Baterias: {cake_16_bytes/1024:.1f} KB | Total 20 SFX en sounds/fcx/fw/: {total_bytes/1024:.1f} KB")

    # 5. Limpiar .tmp
    if TMP_DIR.exists():
        shutil.rmtree(TMP_DIR)
    tmp_root = ROOT / ".tmp"
    if tmp_root.exists() and not any(tmp_root.iterdir()):
        tmp_root.rmdir()
    return 0


if __name__ == "__main__":
    sys.exit(main())
