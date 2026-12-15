#!/usr/bin/env python3
"""
Generador procedural pixel-art (PNG RGBA 100% original) para resource_packs/rgb_xp_bar_rp/:
  - pack_icon.png (128x128)
  - textures/ui/fcx_xp_rgb/xp_empty_frame.png (182x5)
  - textures/ui/fcx_xp_rgb/xp_wave_rainbow.png (2912x5 — 16 frames 182x5)
  - textures/ui/fcx_xp_rgb/xp_pulse_base.png (2912x5 — 16 frames 182x5, base blanca brillante para anim_type color)
  - textures/ui/fcx_xp_rgb/xp_cyber_neon.png (2912x5 — 16 frames 182x5)
  - textures/ui/fcx_xp_rgb/xp_fcx_emerald.png (2912x5 — 16 frames 182x5)
  - textures/ui/fcx_xp_rgb/xp_magma_fire.png (2912x5 — 16 frames 182x5)
  - textures/ui/fcx_xp_rgb/xp_galaxy_amethyst.png (2912x5 — 16 frames 182x5)
  - textures/ui/fcx_xp_rgb/xp_ice_aurora.png (2912x5 — 16 frames 182x5)
"""

from __future__ import annotations

import colorsys
import math
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RP = ROOT / "resource_packs" / "rgb_xp_bar_rp"
UI_DIR = RP / "textures" / "ui" / "fcx_xp_rgb"

BAR_W = 182
BAR_H = 5
FRAME_COUNT = 16


def clamp_u8(v: float) -> int:
    return max(0, min(255, int(round(v))))


def lerp(a: float, b: float, t: float) -> float:
    t = max(0.0, min(1.0, t))
    return a + (b - a) * t


def lerp_rgb(c1: tuple[int, int, int], c2: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return (
        clamp_u8(lerp(c1[0], c2[0], t)),
        clamp_u8(lerp(c1[1], c2[1], t)),
        clamp_u8(lerp(c1[2], c2[2], t)),
    )


def sample_palette(stops: list[tuple[int, int, int]], phase: float) -> tuple[int, int, int]:
    """Muestra ciclica suave sobre una paleta periodica [0..1)."""
    p = phase % 1.0
    n = len(stops)
    scaled = p * n
    idx = int(math.floor(scaled)) % n
    nxt = (idx + 1) % n
    frac = scaled - math.floor(scaled)
    # Suavizado coseno sutil para evitar bandas duras sin perder nitidez pixel
    smooth = 0.5 - 0.5 * math.cos(frac * math.pi)
    return lerp_rgb(stops[idx], stops[nxt], smooth)


def shade_bar_pixel(rgb: tuple[int, int, int], y: int, shimmer: float = 0.0) -> tuple[int, int, int, int]:
    """
    Aplica sombreado pixel-art clasico de 5px de alto:
      y=0: borde superior luminoso (+highlight)
      y=1: núcleo brillante
      y=2: núcleo base (+shimmer)
      y=3: tono medio
      y=4: sombra inferior
    """
    r, g, b = rgb
    if y == 0:
        # Borde superior oscuro sutil para contraste en cualquier bioma + microbrillo
        return (clamp_u8(r * 0.55 + 24), clamp_u8(g * 0.55 + 24), clamp_u8(b * 0.55 + 24), 255)
    if y == 1:
        boost = 1.0 + 0.16 + shimmer * 0.25
        return (
            clamp_u8(r * boost + 26 + shimmer * 32),
            clamp_u8(g * boost + 26 + shimmer * 32),
            clamp_u8(b * boost + 26 + shimmer * 32),
            255,
        )
    if y == 2:
        boost = 1.0 + shimmer * 0.22
        return (
            clamp_u8(r * boost + shimmer * 22),
            clamp_u8(g * boost + shimmer * 22),
            clamp_u8(b * boost + shimmer * 22),
            255,
        )
    if y == 3:
        return (clamp_u8(r * 0.84), clamp_u8(g * 0.84), clamp_u8(b * 0.84), 255)
    return (clamp_u8(r * 0.42), clamp_u8(g * 0.42), clamp_u8(b * 0.42), 255)


def save_png(img: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, format="PNG", optimize=True)


def build_pack_icon() -> None:
    """Icono 128x128 pixel-art nítido: barra XP RGB OLED + nivel 30 esmeralda + destellos."""
    img = Image.new("RGBA", (32, 32), (10, 14, 22, 255))
    px = img.load()

    for y in range(32):
        for x in range(32):
            dist = math.hypot(x - 15.5, y - 15.5) / 22.0
            bg = lerp_rgb((22, 30, 48), (9, 12, 18), min(1.0, dist))
            px[x, y] = (*bg, 255)

    # Marco exterior pixelado con esquinas OLED
    for i in range(32):
        px[i, 0] = (34, 197, 94, 255) if 6 <= i <= 25 else (30, 41, 59, 255)
        px[i, 31] = (34, 197, 94, 255) if 6 <= i <= 25 else (30, 41, 59, 255)
        px[0, i] = (30, 41, 59, 255)
        px[31, i] = (30, 41, 59, 255)

    # Resplandor ambiental tras la barra
    for y in range(11, 27):
        for x in range(2, 30):
            u = (x - 2) / 27.0
            r, g, b = colorsys.hsv_to_rgb((u * 0.85) % 1.0, 0.9, 1.0)
            dy = abs(y - 20.5) / 8.0
            glow = max(0.0, 1.0 - dy) * 0.25
            br, bg_c, bb, _ = px[x, y]
            px[x, y] = (
                clamp_u8(br + r * 255 * glow),
                clamp_u8(bg_c + g * 255 * glow),
                clamp_u8(bb + b * 255 * glow),
                255,
            )

    # Barra XP arcoíris en y=18..23, x=3..28
    for x in range(3, 29):
        px[x, 18] = (15, 23, 42, 255)
        px[x, 23] = (15, 23, 42, 255)
    px[3, 19] = px[3, 20] = px[3, 21] = px[3, 22] = (15, 23, 42, 255)
    px[28, 19] = px[28, 20] = px[28, 21] = px[28, 22] = (15, 23, 42, 255)

    for x in range(4, 28):
        u = (x - 4) / 23.0
        if x <= 23:
            r, g, b = colorsys.hsv_to_rgb((u * 0.92) % 1.0, 0.92, 1.0)
            rgb = (clamp_u8(r * 255), clamp_u8(g * 255), clamp_u8(b * 255))
            px[x, 19] = (clamp_u8(rgb[0] * 0.9 + 25), clamp_u8(rgb[1] * 0.9 + 25), clamp_u8(rgb[2] * 0.9 + 25), 255)
            px[x, 20] = (*rgb, 255)
            px[x, 21] = (clamp_u8(rgb[0] * 0.8), clamp_u8(rgb[1] * 0.8), clamp_u8(rgb[2] * 0.8), 255)
            px[x, 22] = (clamp_u8(rgb[0] * 0.55), clamp_u8(rgb[1] * 0.55), clamp_u8(rgb[2] * 0.55), 255)
        else:
            px[x, 19] = px[x, 20] = px[x, 21] = px[x, 22] = (18, 24, 38, 255)
        # Separadores estilo XP vanilla cada 4px
        if (x - 4) % 4 == 0 and x > 4:
            px[x, 19] = (10, 14, 22, 200)
            px[x, 22] = (10, 14, 22, 220)

    # Número "XP" arriba centrado en pixel-art luminoso (y=7..13)
    glyph = [
        "1000101110",
        "0101001001",
        "0010001110",
        "0101001000",
        "1000101000",
    ]
    ox, oy = 11, 8
    for gy, row in enumerate(glyph):
        for gx, ch in enumerate(row):
            if ch == "1":
                px[ox + gx + 1, oy + gy + 1] = (10, 28, 16, 255)
                px[ox + gx, oy + gy] = (74, 222, 128, 255) if gy <= 1 else (34, 197, 94, 255)

    # Destellos de orbe XP
    for sx, sy, col in [(6, 10, (125, 249, 255, 255)), (25, 9, (250, 204, 21, 255)), (26, 26, (244, 114, 182, 255))]:
        px[sx, sy] = col
        px[sx - 1, sy] = px[sx + 1, sy] = px[sx, sy - 1] = px[sx, sy + 1] = (col[0], col[1], col[2], 140)

    scaled = img.resize((128, 128), resample=Image.NEAREST)
    save_png(scaled, RP / "pack_icon.png")


def build_empty_frame() -> None:
    """Fondo oscuro nítido 182x5 OLED con divisores suaves cada 18px."""
    img = Image.new("RGBA", (BAR_W, BAR_H), (0, 0, 0, 0))
    px = img.load()
    for x in range(BAR_W):
        is_edge = x == 0 or x == BAR_W - 1
        is_notch = (x % 18 == 0) and 0 < x < BAR_W - 1
        for y in range(BAR_H):
            if is_edge or y == 0 or y == BAR_H - 1:
                px[x, y] = (14, 18, 28, 235)
            elif is_notch:
                px[x, y] = (24, 32, 48, 225)
            else:
                px[x, y] = (10, 14, 22, 210)
    save_png(img, UI_DIR / "xp_empty_frame.png")


def build_strip(filename: str, color_fn) -> None:
    """Genera una tira horizontal flipbook 2912x5 (16 frames de 182x5)."""
    img = Image.new("RGBA", (BAR_W * FRAME_COUNT, BAR_H), (0, 0, 0, 0))
    px = img.load()
    for f in range(FRAME_COUNT):
        phase_t = f / float(FRAME_COUNT)
        base_x = f * BAR_W
        for x in range(BAR_W):
            u = x / float(BAR_W)
            for y in range(BAR_H):
                px[base_x + x, y] = color_fn(u, x, y, phase_t)
    save_png(img, UI_DIR / filename)


def theme_rainbow_wave(u: float, x: int, y: int, phase_t: float) -> tuple[int, int, int, int]:
    hue = (u * 1.4 - phase_t) % 1.0
    r, g, b = colorsys.hsv_to_rgb(hue, 0.92, 1.0)
    shimmer = max(0.0, math.sin((u * 2.0 - phase_t) * 2.0 * math.pi)) * 0.25
    return shade_bar_pixel((clamp_u8(r * 255), clamp_u8(g * 255), clamp_u8(b * 255)), y, shimmer)


def theme_pulse_base(u: float, x: int, y: int, phase_t: float) -> tuple[int, int, int, int]:
    # Barra blanca neutra con onda de brillo sutil para combinar con anim_type: color a 60 FPS
    wave = 0.5 + 0.5 * math.sin((u * 2.0 - phase_t) * 2.0 * math.pi)
    v = clamp_u8(210 + 45 * wave)
    return shade_bar_pixel((v, v, v), y, wave * 0.4)


def theme_cyber_neon(u: float, x: int, y: int, phase_t: float) -> tuple[int, int, int, int]:
    stops = [
        (6, 232, 255),    # Cian neón
        (56, 189, 248),   # Azul eléctrico
        (147, 51, 234),   # Violeta synthwave
        (255, 42, 157),   # Magenta fuerte
        (168, 85, 247),   # Neón púrpura
    ]
    rgb = sample_palette(stops, u * 1.8 - phase_t)
    shimmer = max(0.0, math.cos((u * 3.0 - phase_t) * 2.0 * math.pi)) * 0.35
    return shade_bar_pixel(rgb, y, shimmer)


def theme_fcx_emerald(u: float, x: int, y: int, phase_t: float) -> tuple[int, int, int, int]:
    stops = [
        (22, 163, 74),    # Esmeralda profundo
        (34, 197, 94),    # FCX Emerald #22C55E
        (74, 222, 128),   # Verde luminoso
        (167, 243, 208),  # Destello menta OLED
        (34, 197, 94),
    ]
    rgb = sample_palette(stops, u * 1.5 - phase_t)
    pulse = max(0.0, math.sin((u - phase_t) * 2.0 * math.pi)) ** 2 * 0.45
    return shade_bar_pixel(rgb, y, pulse)


def theme_magma_fire(u: float, x: int, y: int, phase_t: float) -> tuple[int, int, int, int]:
    stops = [
        (153, 27, 27),    # Carmesí brasa
        (234, 88, 12),    # Naranja magma
        (250, 204, 21),   # Dorado llama
        (254, 240, 138),  # Chispa incandescente
        (239, 68, 68),    # Rojo fuego
    ]
    rgb = sample_palette(stops, u * 2.0 - phase_t)
    flicker = 0.5 + 0.5 * math.sin((u * 4.0 + phase_t) * 2.0 * math.pi)
    return shade_bar_pixel(rgb, y, flicker * 0.3)


def theme_galaxy_amethyst(u: float, x: int, y: int, phase_t: float) -> tuple[int, int, int, int]:
    stops = [
        (49, 16, 104),    # Índigo cósmico
        (126, 34, 206),   # Amatista intenso
        (192, 132, 252),  # Lila estelar
        (103, 232, 249),  # Destello nebulosa cian
        (147, 51, 234),   # Púrpura profundo
    ]
    rgb = sample_palette(stops, u * 1.6 - phase_t)
    star = 1.0 if ((x * 13 + int(phase_t * 16) * 11) % 37 == 0 and y in (1, 2)) else 0.0
    if star > 0:
        return (240, 249, 255, 255)
    return shade_bar_pixel(rgb, y, 0.15)


def theme_ice_aurora(u: float, x: int, y: int, phase_t: float) -> tuple[int, int, int, int]:
    stops = [
        (14, 165, 233),   # Azul ártico
        (34, 211, 238),   # Cian glacial
        (52, 211, 153),   # Verde aurora
        (167, 243, 208),  # Menta luminosa
        (45, 212, 191),   # Turquesa boreal
    ]
    rgb = sample_palette(stops, u * 1.4 + phase_t)
    wave = 0.5 + 0.5 * math.sin((u * 2.0 + phase_t) * 2.0 * math.pi)
    return shade_bar_pixel(rgb, y, wave * 0.32)


def main() -> None:
    build_pack_icon()
    build_empty_frame()
    build_strip("xp_wave_rainbow.png", theme_rainbow_wave)
    build_strip("xp_pulse_base.png", theme_pulse_base)
    build_strip("xp_cyber_neon.png", theme_cyber_neon)
    build_strip("xp_fcx_emerald.png", theme_fcx_emerald)
    build_strip("xp_magma_fire.png", theme_magma_fire)
    build_strip("xp_galaxy_amethyst.png", theme_galaxy_amethyst)
    build_strip("xp_ice_aurora.png", theme_ice_aurora)
    print(f"Generated 9 PNGs in {RP}")


if __name__ == "__main__":
    main()
