#!/usr/bin/env python3
"""
Generador DSP fisico + ffmpeg OGG Vorbis de los 8 SFX originales
para resource_packs/java_combat_rp/sounds/fcx_combat/ (Combate Java FCX v1.0.0).

Contrato exacto en Behavior Pack (CombatEngine.js):
  1. fcx.combat.attack.strong    -> sounds/fcx_combat/attack_strong.ogg
  2. fcx.combat.attack.weak      -> sounds/fcx_combat/attack_weak.ogg
  3. fcx.combat.attack.crit      -> sounds/fcx_combat/attack_crit.ogg
  4. fcx.combat.attack.sweep     -> sounds/fcx_combat/attack_sweep.ogg
  5. fcx.combat.attack.knockback -> sounds/fcx_combat/attack_knockback.ogg
  6. fcx.combat.attack.nodamage  -> sounds/fcx_combat/attack_nodamage.ogg
  7. fcx.combat.shield.block     -> sounds/fcx_combat/shield_block.ogg
  8. fcx.combat.shield.break     -> sounds/fcx_combat/shield_break.ogg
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
RP = ROOT / "resource_packs" / "java_combat_rp"
OUT_DIR = RP / "sounds" / "fcx_combat"
SND_DEF_PATH = RP / "sounds" / "sound_definitions.json"
TMP_DIR = ROOT / ".tmp" / "jc_sfx_raw"

SR = 44100
TARGET_PEAK_DBFS = -1.2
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
            raise ValueError(f"Modo no soportado: {mode}")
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


def fade_edges(buf: list[float], fi_s: float = 0.001, fo_s: float = 0.025) -> list[float]:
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
    return [max(-0.98, min(0.98, v * sc)) for v in buf]


def synth_attack_strong() -> list[float]:
    """Golpe pesado con cuerpo (ataque cargado >=85%)."""
    rng = random.Random(1001)
    dur = 0.28
    n = int(dur * SR)
    buf = [0.0] * n
    lp_thud = Biquad("lp", 340.0, 0.9)
    bp_snap = Biquad("bp", 920.0, 1.1)
    hp_air = Biquad("hp", 2200.0, 0.8)
    ph = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        freq = 68.0 + 135.0 * math.exp(-t / 0.022)
        ph += 2.0 * math.pi * freq / SR
        thud = math.sin(ph) * math.exp(-t / 0.065) * 1.15
        flesh = lp_thud.step(w) * math.exp(-t / 0.055) * 0.95
        snap = bp_snap.step(w) * math.exp(-t / 0.020) * 1.10
        air = hp_air.step(w) * math.exp(-t / 0.014) * 0.35
        buf[i] = soft_clip(thud + flesh + snap + air, 1.25)
    return normalize_peak(fade_edges(buf, 0.001, 0.03), 0.85)


def synth_attack_weak() -> list[float]:
    """Golpe apagado y suave de baja potencia (cooldown <85%)."""
    rng = random.Random(1002)
    dur = 0.20
    n = int(dur * SR)
    buf = [0.0] * n
    bp_tap = Biquad("bp", 420.0, 1.0)
    lp_soft = Biquad("lp", 560.0, 0.7)
    ph = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        freq = 120.0 + 70.0 * math.exp(-t / 0.015)
        ph += 2.0 * math.pi * freq / SR
        tap = math.sin(ph) * math.exp(-t / 0.028) * 0.55
        brush = (bp_tap.step(w) * 0.75 + lp_soft.step(w) * 0.65) * math.exp(-t / 0.032)
        buf[i] = soft_clip(tap + brush, 1.0)
    return normalize_peak(fade_edges(buf, 0.002, 0.03), 0.70)


def synth_attack_crit() -> list[float]:
    """Impacto seco + armonico metalico agudo de golpe critico."""
    rng = random.Random(1003)
    dur = 0.40
    n = int(dur * SR)
    buf = [0.0] * n
    bp_crack = Biquad("bp", 2400.0, 1.2)
    lp_body = Biquad("lp", 480.0, 0.85)
    ph = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        f_punch = 85.0 + 195.0 * math.exp(-t / 0.014)
        ph += 2.0 * math.pi * f_punch / SR
        punch = math.sin(ph) * math.exp(-t / 0.048) * 0.95
        crack = (bp_crack.step(w) * 1.35 + lp_body.step(w) * 0.85) * math.exp(-t / 0.022)
        ring_env = (1.0 - math.exp(-t / 0.002)) * math.exp(-t / 0.115)
        metallic = (
            math.sin(2.0 * math.pi * 1560.0 * t) * 0.45
            + math.sin(2.0 * math.pi * 2340.0 * t) * 0.34
            + math.sin(2.0 * math.pi * 3480.0 * t) * 0.20
        ) * ring_env
        buf[i] = soft_clip(punch + crack + metallic, 1.3)
    return normalize_peak(fade_edges(buf, 0.001, 0.045), 0.88)


def synth_attack_sweep() -> list[float]:
    """Barrido rapido de filo y aire tipo whoosh horizontal."""
    rng = random.Random(1004)
    dur = 0.36
    n = int(dur * SR)
    buf = [0.0] * n
    bp_wind = Biquad("bp", 1200.0, 1.35)
    hp_edge = Biquad("hp", 3100.0, 0.85)
    lp_smooth = Biquad("lp", 4600.0, 0.7)
    ph_blade = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        w = rng.uniform(-1.0, 1.0)
        if i % 32 == 0:
            # Barrido tipo arco rapido: sube hasta el centro del arco y baja
            arch = math.sin(min(1.0, u * 1.15) * math.pi)
            fc = 540.0 + 2650.0 * arch
            bp_wind.set_params("bp", fc, 1.45)
        f_blade = 880.0 + 920.0 * math.sin(min(1.0, u * 1.15) * math.pi)
        ph_blade += 2.0 * math.pi * f_blade / SR
        env = math.sin(min(1.0, t / 0.045) * math.pi * 0.5) * math.exp(-max(0.0, t - 0.04) / 0.095)
        shimmer = math.sin(ph_blade) * 0.14 * env
        whoosh = lp_smooth.step(bp_wind.step(w) * 1.55 + hp_edge.step(w) * 0.42) * env
        buf[i] = soft_clip(whoosh + shimmer, 1.2)
    return normalize_peak(fade_edges(buf, 0.002, 0.04), 0.85)


def synth_attack_knockback() -> list[float]:
    """Golpe contundente de empuje en sprint."""
    rng = random.Random(1005)
    dur = 0.38
    n = int(dur * SR)
    buf = [0.0] * n
    lp_heavy = Biquad("lp", 360.0, 0.9)
    bp_shove = Biquad("bp", 1150.0, 0.85)
    ph1 = 0.0
    ph2 = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        f1 = 52.0 + 175.0 * math.exp(-t / 0.025)
        ph1 += 2.0 * math.pi * f1 / SR
        ph2 += 2.0 * math.pi * (f1 * 1.5) / SR
        kick = (math.sin(ph1) * 0.95 + math.sin(ph2) * 0.35) * math.exp(-t / 0.088)
        shove = (lp_heavy.step(w) * 1.1 + bp_shove.step(w) * 0.95) * math.exp(-t / 0.068)
        buf[i] = soft_clip(kick + shove, 1.35)
    return normalize_peak(fade_edges(buf, 0.001, 0.04), 0.88)


def synth_attack_nodamage() -> list[float]:
    """Golpe sordo y amortiguado cuando el objetivo esta en i-frames."""
    rng = random.Random(1006)
    dur = 0.16
    n = int(dur * SR)
    buf = [0.0] * n
    lp_dull = Biquad("lp", 260.0, 0.85)
    ph = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        f0 = 96.0 - 38.0 * min(1.0, t / 0.12)
        ph += 2.0 * math.pi * f0 / SR
        dull = (math.sin(ph) * 0.55 + lp_dull.step(w) * 0.70) * math.exp(-t / 0.032)
        buf[i] = soft_clip(dull, 1.0)
    return normalize_peak(fade_edges(buf, 0.002, 0.025), 0.68)


def synth_shield_block() -> list[float]:
    """Bloqueo solido de madera de roble + borde metalico de hierro."""
    rng = random.Random(1007)
    dur = 0.34
    n = int(dur * SR)
    buf = [0.0] * n
    bp_wood = Biquad("bp", 480.0, 1.6)
    bp_rim = Biquad("bp", 2200.0, 1.9)
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        wood_body = (
            math.sin(2.0 * math.pi * 178.0 * t) * 0.55
            + math.sin(2.0 * math.pi * 365.0 * t) * 0.38
        ) * math.exp(-t / 0.055)
        wood_knock = bp_wood.step(w) * math.exp(-t / 0.025) * 1.15
        iron_rim = (
            math.sin(2.0 * math.pi * 1340.0 * t) * 0.30
            + math.sin(2.0 * math.pi * 2410.0 * t) * 0.22
        ) * math.exp(-t / 0.075) + bp_rim.step(w) * math.exp(-t / 0.015) * 0.75
        buf[i] = soft_clip(wood_body + wood_knock + iron_rim, 1.3)
    return normalize_peak(fade_edges(buf, 0.001, 0.04), 0.88)


def synth_shield_break() -> list[float]:
    """Crujido seco y quiebre brusco de escudo desactivado por 5s."""
    rng = random.Random(1008)
    dur = 0.62
    n = int(dur * SR)
    buf = [0.0] * n
    lp_crack = Biquad("lp", 900.0, 0.85)
    bp_splinter = Biquad("bp", 2600.0, 1.4)
    # 3 astillados secos rapidos + desplome metalico descendente
    splinters = [(0.00, 0.14, 1.0), (0.045, 0.12, 0.88), (0.095, 0.18, 0.76)]
    for t0, slen, amp in splinters:
        idx = int(t0 * SR)
        cnt = int(slen * SR)
        flt = Biquad("bp", 1900.0 + amp * 650.0, 1.5)
        for j in range(cnt):
            if idx + j >= n:
                break
            tj = j / SR
            w = rng.uniform(-1.0, 1.0)
            snap = flt.step(w) * math.exp(-tj / 0.022) * 1.35 + lp_crack.step(w) * math.exp(-tj / 0.04) * 0.7
            buf[idx + j] += snap * amp

    ph_drop = 0.0
    for i in range(n):
        t = i / SR
        w = rng.uniform(-1.0, 1.0)
        f_drop = 680.0 * math.exp(-t / 0.16) + 120.0
        ph_drop += 2.0 * math.pi * f_drop / SR
        clang = math.sin(ph_drop) * math.exp(-t / 0.17) * 0.55
        rattle = bp_splinter.step(w) * math.exp(-max(0.0, t - 0.05) / 0.14) * 0.45
        buf[i] = soft_clip(buf[i] + clang + rattle, 1.35)
    return normalize_peak(fade_edges(buf, 0.001, 0.06), 0.90)


SFX_SPECS = [
    ("attack_strong", "fcx.combat.attack.strong", 0.90, synth_attack_strong),
    ("attack_weak", "fcx.combat.attack.weak", 0.80, synth_attack_weak),
    ("attack_crit", "fcx.combat.attack.crit", 0.95, synth_attack_crit),
    ("attack_sweep", "fcx.combat.attack.sweep", 0.92, synth_attack_sweep),
    ("attack_knockback", "fcx.combat.attack.knockback", 0.95, synth_attack_knockback),
    ("attack_nodamage", "fcx.combat.attack.nodamage", 0.75, synth_attack_nodamage),
    ("shield_block", "fcx.combat.shield.block", 0.95, synth_shield_block),
    ("shield_break", "fcx.combat.shield.break", 1.00, synth_shield_break),
]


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
    af = "silenceremove=start_periods=1:start_threshold=-55dB:detection=peak"
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(wav_path),
        "-af", af,
        "-c:a", "libvorbis", "-ac", "1", "-ar", "44100", "-q:a", "2",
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

    try:
        for fname, snd_id, vol, synth_fn in SFX_SPECS:
            samples = synth_fn()
            wav_path = TMP_DIR / f"{fname}.wav"
            ogg_path = OUT_DIR / f"{fname}.ogg"
            write_wav(wav_path, samples)
            encode_ogg_ffmpeg(wav_path, ogg_path)
            raw_hdr = ogg_path.read_bytes()[:4]
            assert raw_hdr == b"OggS", f"Cabecera OggS invalida en {fname}: {raw_hdr!r}"
            info = probe_ogg(ogg_path)
            stream = info["streams"][0]
            fmt = info["format"]
            sz = int(fmt["size"])
            dur = float(fmt["duration"])
            total_bytes += sz
            assert stream["codec_name"] == "vorbis", f"Codec invalido: {stream}"
            assert int(stream["sample_rate"]) == 44100, f"Sample rate invalido: {stream}"
            assert sz > 0, f"Tamano vacio: {fname}"
            print(f"  [OGG OK] {fname}.ogg | {dur:.2f}s | {sz / 1024:.2f} KB | {stream['codec_name']} {stream['sample_rate']}Hz ch={stream['channels']}")

            sound_defs[snd_id] = {
                "category": "player",
                "max_distance": 32,
                "sounds": [
                    {
                        "name": f"sounds/fcx_combat/{fname}",
                        "volume": vol,
                        "pitch": 1.0,
                        "load_on_low_memory": True,
                    }
                ],
            }

        SND_DEF_PATH.parent.mkdir(parents=True, exist_ok=True)
        SND_DEF_PATH.write_text(
            json.dumps({"format_version": "1.14.0", "sound_definitions": sound_defs}, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        print(f"[OK] {len(SFX_SPECS)} SFX generados en {OUT_DIR.relative_to(ROOT)} ({total_bytes / 1024:.2f} KB totales)")
    finally:
        shutil.rmtree(TMP_DIR, ignore_errors=True)
        tmp_root = ROOT / ".tmp"
        if tmp_root.exists() and not any(tmp_root.iterdir()):
            tmp_root.rmdir()
    return 0


if __name__ == "__main__":
    sys.exit(main())
