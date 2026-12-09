#!/usr/bin/env python3
"""
Fase 6B: Generador reproducible del Mini-Jefe 3D "Rey de la Escarcha" (fcx:frost_golem_boss).

Genera:
  - resource_packs/christmas_event_rp/models/entity/fcx_frost_golem_boss.geo.json (1.12.0, 128x128)
  - resource_packs/christmas_event_rp/textures/entity/fcx/frost_golem_boss.png (128x128 pixel-art)
  - resource_packs/christmas_event_rp/animations/fcx_frost_golem_boss.animation.json (1.8.0)
  - resource_packs/christmas_event_rp/entity/fcx_frost_golem_boss.entity.json (1.10.0)
  - resource_packs/christmas_event_rp/render_controllers/fcx_frost_golem_boss.render_controllers.json
  - behavior_packs/christmas_event_addon/entities/fcx_frost_golem_boss.json (1.21.0, sin experimentales)
  - docs/christmas_boss_3d_render.png (preview isométrico 3D local, fuera de Git)

Uso:
  python tools/generate-christmas-boss.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Dict, List, Tuple

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RP_DIR = ROOT / "resource_packs" / "christmas_event_rp"
BP_DIR = ROOT / "behavior_packs" / "christmas_event_addon"
DOCS_DIR = ROOT / "docs"

TEX_W = 128
TEX_H = 128


# =============================================================================
# UTILIDADES DE COLOR Y PIXEL-ART PROCEDURAL
# =============================================================================

def clamp(v: int, lo: int = 0, hi: int = 255) -> int:
    return max(lo, min(hi, int(v)))


def shade(rgb: Tuple[int, int, int], factor: float, alpha: int = 255) -> Tuple[int, int, int, int]:
    return (
        clamp(round(rgb[0] * factor)),
        clamp(round(rgb[1] * factor)),
        clamp(round(rgb[2] * factor)),
        alpha,
    )


def mix(c1: Tuple[int, int, int], c2: Tuple[int, int, int], t: float, alpha: int = 255) -> Tuple[int, int, int, int]:
    t = max(0.0, min(1.0, t))
    return (
        clamp(round(c1[0] * (1.0 - t) + c2[0] * t)),
        clamp(round(c1[1] * (1.0 - t) + c2[1] * t)),
        clamp(round(c1[2] * (1.0 - t) + c2[2] * t)),
        alpha,
    )


def h2d(x: int, y: int, seed: int = 0) -> float:
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def set_px(img: Image.Image, x: int, y: int, rgba: Tuple[int, int, int, int]) -> None:
    if 0 <= x < img.width and 0 <= y < img.height:
        img.putpixel((x, y), rgba)


def fill_rect(img: Image.Image, x0: int, y0: int, w: int, h: int, rgba: Tuple[int, int, int, int]) -> None:
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            set_px(img, x, y, rgba)


# Paleta invernal / navideña del Rey de la Escarcha
C_ROCK_DARK = (46, 63, 84)
C_ROCK_MID = (68, 92, 118)
C_ROCK_LIGHT = (98, 128, 156)
C_ICE_DEEP = (38, 116, 178)
C_ICE_MID = (86, 184, 232)
C_ICE_BRIGHT = (156, 232, 255)
C_ICE_CORE = (224, 252, 255)
C_SNOW = (238, 246, 255)
C_SNOW_SHADE = (182, 206, 232)

C_RED_DARK = (128, 16, 26)
C_RED_MID = (186, 26, 38)
C_RED_BRIGHT = (226, 52, 62)
C_GOLD_DARK = (168, 118, 22)
C_GOLD_MID = (232, 182, 48)
C_GOLD_BRIGHT = (255, 232, 126)


def paint_frosted_stone(
    img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 1,
    snow_cap: bool = False, cracks: bool = True, ao_bottom: bool = True
) -> None:
    """Roca helada con vetas de hielo cian, grietas brillantes y ambient occlusion."""
    for dy in range(h):
        for dx in range(w):
            n = h2d(dx, dy, seed)
            n2 = h2d(dx // 2, dy // 2, seed + 17)
            # Base de roca azulada con variación orgánica
            if n2 < 0.30:
                base = C_ROCK_DARK
            elif n2 < 0.72:
                base = C_ROCK_MID
            else:
                base = C_ROCK_LIGHT

            # Sombreado vertical (más luz arriba, AO abajo)
            v_factor = 1.08 - 0.16 * (dy / max(1, h - 1))
            if ao_bottom and dy >= h - 2:
                v_factor *= 0.80
            if dx == 0 or dx == w - 1:
                v_factor *= 0.90

            col = shade(base, v_factor)

            # Escarcha aleatoria y vetas heladas
            if n > 0.84:
                col = mix(col[:3], C_ICE_MID, 0.55)
            elif n < 0.08:
                col = shade(C_ROCK_DARK, 0.85)

            # Grietas diagonales de hielo brillante
            if cracks and ((dx * 2 + dy + seed) % 11 == 0) and n > 0.35:
                col = mix(C_ICE_MID, C_ICE_BRIGHT, 0.65)
                if n > 0.72:
                    col = (*C_ICE_CORE, 255)

            # Nieve irregular en borde superior
            if snow_cap:
                snow_depth = 1 + int(h2d(dx, 0, seed + 91) * 2.4)
                if dy < snow_depth:
                    col = (*C_SNOW, 255) if dy == 0 else (*C_SNOW_SHADE, 255)
                elif dy == snow_depth:
                    col = shade(col[:3], 0.78)  # sombra de contacto bajo nieve

            set_px(img, x0 + dx, y0 + dy, col)


def paint_ice_crystal(
    img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 20, bright: bool = False
) -> None:
    """Cristal de hielo facetado con aristas luminosas y centro traslúcido."""
    for dy in range(h):
        for dx in range(w):
            t_y = dy / max(1, h - 1)
            t_x = abs((dx / max(1, w - 1)) - 0.5) * 2.0
            n = h2d(dx, dy, seed)

            base = mix(C_ICE_BRIGHT if bright else C_ICE_MID, C_ICE_DEEP, t_y * 0.7 + t_x * 0.25)[:3]
            if dx == 0 or dy == 0:
                base = mix(base, C_ICE_CORE, 0.65)[:3]
            elif dx == w - 1 or dy == h - 1:
                base = shade(base, 0.72)[:3]
            elif ((dx + dy) % 5 == 0) and n > 0.4:
                base = mix(base, C_ICE_CORE, 0.5)[:3]

            set_px(img, x0 + dx, y0 + dy, (*base, 255))


def paint_scarf(
    img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 40, stripes: bool = True
) -> None:
    """Tela tejida roja navideña con franjas doradas y textura de punto."""
    for dy in range(h):
        for dx in range(w):
            n = h2d(dx, dy, seed)
            knit = 1.05 if ((dx + dy) % 2 == 0) else 0.91
            is_gold = stripes and (dy == h - 1 or (h >= 5 and dy == h - 2 and dx % 2 == 0) or (dx % 6 == 0 and dy % 2 == 1))
            if is_gold:
                base = C_GOLD_BRIGHT if (dx + dy) % 2 == 0 else C_GOLD_MID
                if dy == h - 1 and dx % 2 == 1:
                    base = C_GOLD_DARK
            else:
                base = C_RED_BRIGHT if n > 0.72 else (C_RED_DARK if n < 0.2 else C_RED_MID)
            if dy == 0:
                knit *= 1.08
            elif dy == h - 1:
                knit *= 0.85
            set_px(img, x0 + dx, y0 + dy, shade(base, knit))


def paint_fur(img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 60) -> None:
    """Borde blanco esponjoso de gorro de Santa con sombras suaves."""
    for dy in range(h):
        for dx in range(w):
            n = h2d(dx, dy, seed)
            if dy == h - 1:
                col = mix(C_SNOW_SHADE, C_ROCK_LIGHT, 0.28)
            elif n > 0.68:
                col = (*C_SNOW, 255)
            elif n < 0.22:
                col = (*C_SNOW_SHADE, 255)
            else:
                col = mix(C_SNOW, C_SNOW_SHADE, 0.35)
            set_px(img, x0 + dx, y0 + dy, col)


def paint_hat_red(img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 70) -> None:
    """Tela roja aterciopelada del gorro con pliegues y sombra inferior."""
    for dy in range(h):
        for dx in range(w):
            n = h2d(dx, dy, seed)
            v = 1.08 - 0.24 * (dy / max(1, h - 1))
            if dx == 0 or dx == w - 1:
                v *= 0.86
            base = C_RED_BRIGHT if n > 0.75 else (C_RED_DARK if n < 0.18 else C_RED_MID)
            set_px(img, x0 + dx, y0 + dy, shade(base, v))


def build_boss_texture() -> Image.Image:
    """Construye el atlas 128x128 con piezas detalladas por región UV."""
    img = Image.new("RGBA", (TEX_W, TEX_H), (0, 0, 0, 0))

    # --- REGIÓN 1: TORSO FRONTAL CON NÚCLEO CRISTALINO (0, 0, 24, 24) ---
    paint_frosted_stone(img, 0, 0, 24, 24, seed=101, snow_cap=True, cracks=True, ao_bottom=True)
    # Placa pectoral biselada y núcleo de cristal cian brillante
    cx, cy = 12, 11
    for dy in range(24):
        for dx in range(24):
            dist = abs(dx - cx) + abs(dy - cy)
            if dist <= 2:
                set_px(img, dx, dy, (*C_ICE_CORE, 255))
            elif dist <= 4:
                set_px(img, dx, dy, (*C_ICE_BRIGHT, 255))
            elif dist == 5:
                set_px(img, dx, dy, (*C_ICE_MID, 255))
            elif dist == 6:
                set_px(img, dx, dy, shade(C_ROCK_DARK, 0.75))
    # Venas de energía saliendo del núcleo
    for ox, oy in [(-7, 0), (-6, -1), (7, 0), (6, 1), (0, 7), (0, -6)]:
        set_px(img, cx + ox, cy + oy, (*C_ICE_BRIGHT, 255))

    # --- REGIÓN 2: TORSO LATERAL / TRASERO / SUPERIOR (24, 0, 24, 24) ---
    paint_frosted_stone(img, 24, 0, 24, 24, seed=102, snow_cap=True, cracks=True, ao_bottom=True)
    # Espina helada en espalda
    for dy in range(4, 20):
        col = (*C_ICE_BRIGHT, 255) if dy % 3 == 0 else (*C_ICE_MID, 255)
        set_px(img, 35, dy, col)
        set_px(img, 36, dy, col)

    # --- REGIÓN 3: CINTURA / PELVIS HELADA (48, 0, 20, 16) ---
    paint_frosted_stone(img, 48, 0, 20, 16, seed=103, snow_cap=False, cracks=True, ao_bottom=True)
    # Cinturón navideño con hebilla dorada
    for dx in range(20):
        for dy in range(5, 9):
            set_px(img, 48 + dx, dy, shade(C_RED_DARK, 0.9 if dy in (5, 8) else 1.1))
    fill_rect(img, 55, 4, 6, 6, (*C_GOLD_MID, 255))
    fill_rect(img, 56, 5, 4, 4, (*C_ICE_DEEP, 255))
    set_px(img, 55, 4, (*C_GOLD_BRIGHT, 255))
    set_px(img, 60, 4, (*C_GOLD_BRIGHT, 255))

    # --- REGIÓN 4: CARA FRONTAL DEL REY DE LA ESCARCHA (0, 24, 16, 16) ---
    paint_frosted_stone(img, 0, 24, 16, 16, seed=201, snow_cap=True, cracks=False, ao_bottom=True)
    # Cejas fruncidas de hielo oscuro
    fill_rect(img, 2, 28, 4, 1, shade(C_ROCK_DARK, 0.72))
    fill_rect(img, 10, 28, 4, 1, shade(C_ROCK_DARK, 0.72))
    # Ojos celestes brillantes (con halo cian)
    fill_rect(img, 2, 29, 4, 3, (*C_ICE_DEEP, 255))
    fill_rect(img, 10, 29, 4, 3, (*C_ICE_DEEP, 255))
    fill_rect(img, 3, 29, 2, 2, (*C_ICE_CORE, 255))
    fill_rect(img, 11, 29, 2, 2, (*C_ICE_CORE, 255))
    set_px(img, 5, 30, (*C_ICE_BRIGHT, 255))
    set_px(img, 10, 30, (*C_ICE_BRIGHT, 255))
    # Nariz / puente glacial
    fill_rect(img, 7, 30, 2, 4, (*C_ROCK_LIGHT, 255))
    set_px(img, 7, 30, (*C_SNOW_SHADE, 255))
    # Mandíbula helada
    fill_rect(img, 4, 35, 8, 2, shade(C_ROCK_DARK, 0.75))
    for dx in (5, 7, 9, 10):
        set_px(img, dx, 35, (*C_ICE_BRIGHT, 255))

    # --- REGIÓN 5: LATERALES Y TRASERA DE CABEZA (16, 24, 16, 16) ---
    paint_frosted_stone(img, 16, 24, 16, 16, seed=202, snow_cap=True, cracks=True, ao_bottom=True)

    # --- REGIÓN 6: BRAZOS Y PUÑOS CONGELADOS (0, 40, 20, 28) ---
    paint_frosted_stone(img, 0, 40, 20, 28, seed=301, snow_cap=True, cracks=True, ao_bottom=True)
    # Puño congelado inferior (últimos 8px en hielo intenso)
    paint_ice_crystal(img, 0, 60, 20, 8, seed=302, bright=False)
    # Brazalete navideño rojo/dorado en el antebrazo
    paint_scarf(img, 0, 56, 20, 4, seed=303, stripes=True)

    # --- REGIÓN 7: PIERNAS CON ARMADURA HELADA (20, 40, 20, 24) ---
    paint_frosted_stone(img, 20, 40, 20, 24, seed=401, snow_cap=False, cracks=True, ao_bottom=True)
    # Rodilleras de hielo brillante y botas escarchadas
    paint_ice_crystal(img, 22, 46, 16, 5, seed=402, bright=True)
    for dy in range(60, 64):
        for dx in range(20, 40):
            set_px(img, dx, dy, shade(C_ROCK_DARK, 0.85 if dy == 63 else 1.0))

    # --- REGIÓN 8: CRISTALES DE HIELO / CARÁMBANOS / CORONA (40, 40, 24, 24) ---
    paint_ice_crystal(img, 40, 40, 24, 24, seed=501, bright=True)

    # --- REGIÓN 9: BUFANDA NAVIDEÑA 3D (68, 0, 28, 16) ---
    paint_scarf(img, 68, 0, 28, 16, seed=601, stripes=True)

    # --- REGIÓN 10: COLA DE BUFANDA CON FLECOS DORADOS (68, 16, 16, 20) ---
    paint_scarf(img, 68, 16, 16, 16, seed=602, stripes=True)
    for dy in range(32, 36):
        for dx in range(68, 84):
            if dx % 2 == 0:
                set_px(img, dx, dy, (*C_GOLD_BRIGHT, 255) if dy < 35 else (*C_GOLD_DARK, 255))
            else:
                set_px(img, dx, dy, (*C_GOLD_MID, 255))

    # --- REGIÓN 11: GORRO DE SANTA ROJO (96, 0, 24, 20) ---
    paint_hat_red(img, 96, 0, 24, 20, seed=701)

    # --- REGIÓN 12: BORDE BLANCO ESPONJOSO Y POMPÓN (96, 20, 24, 16) ---
    paint_fur(img, 96, 20, 24, 16, seed=702)

    # --- REGIÓN 13: BARBA DE CARÁMBANOS (64, 40, 20, 16) ---
    paint_ice_crystal(img, 64, 40, 20, 16, seed=801, bright=True)
    for dx in range(64, 84):
        set_px(img, dx, 40, (*C_SNOW, 255))
        if dx % 3 == 0:
            set_px(img, dx, 41, (*C_SNOW, 255))

    # --- REGIÓN 14: HOMBRERAS DE HIELO Y NIEVE (84, 40, 24, 24) ---
    paint_frosted_stone(img, 84, 40, 24, 24, seed=901, snow_cap=True, cracks=True, ao_bottom=True)
    paint_ice_crystal(img, 88, 44, 16, 8, seed=902, bright=False)

    return img


# =============================================================================
# CONSTRUCCIÓN DE GEOMETRÍA 1.12.0 CON PER-FACE UVs EXACTOS
# =============================================================================

def face_uv(u: int, v: int, us: int, vs: int) -> Dict[str, List[int]]:
    return {"uv": [u, v], "uv_size": [us, vs]}


def make_cube(
    origin: List[float],
    size: List[float],
    uv_map: Dict[str, Tuple[int, int, int, int]],
    rotation: List[float] | None = None,
    pivot: List[float] | None = None,
    inflate: float | None = None,
) -> dict:
    cube: dict = {
        "origin": origin,
        "size": size,
        "uv": {face: face_uv(*rect) for face, rect in uv_map.items()},
    }
    if rotation is not None:
        cube["rotation"] = rotation
    if pivot is not None:
        cube["pivot"] = pivot
    if inflate is not None:
        cube["inflate"] = inflate
    return cube


def uniform_uv(rect: Tuple[int, int, int, int]) -> Dict[str, Tuple[int, int, int, int]]:
    return {f: rect for f in ("north", "south", "east", "west", "up", "down")}


def build_boss_geometry() -> dict:
    """
    Coloso invernal ~44.5 unidades de alto (~2.78 bloques) con huesos jerárquicos:
      root -> body -> head, right_arm, left_arm
      root -> right_leg, left_leg
    Sistema de coordenadas Bedrock: frente mirando hacia -Z (north).
    """
    UV_TORSO_FRONT = (0, 0, 24, 24)
    UV_TORSO_SIDE = (24, 0, 24, 24)
    UV_WAIST = (48, 0, 20, 16)
    UV_FACE_FRONT = (0, 24, 16, 16)
    UV_HEAD_SIDE = (16, 24, 16, 16)
    UV_ARM = (0, 40, 20, 28)
    UV_LEG = (20, 40, 20, 24)
    UV_CRYSTAL = (40, 40, 24, 24)
    UV_SCARF = (68, 0, 28, 16)
    UV_SCARF_TAIL = (68, 16, 16, 20)
    UV_HAT_RED = (96, 0, 24, 20)
    UV_FUR = (96, 20, 24, 16)
    UV_BEARD = (64, 40, 20, 16)
    UV_SHOULDER = (84, 40, 24, 24)

    bones = [
        {
            "name": "root",
            "pivot": [0, 0, 0],
        },
        # --- TORSO + NÚCLEO CRISTALINO + BUFANDA NAVIDEÑA 3D ---
        {
            "name": "body",
            "parent": "root",
            "pivot": [0, 15, 0],
            "cubes": [
                # Pelvis / cintura con cinturón festivo
                make_cube(
                    [-8, 13, -5], [16, 6, 10],
                    uniform_uv(UV_WAIST),
                ),
                # Pecho masivo de piedra helada con núcleo en cara frontal (-Z = north)
                make_cube(
                    [-11, 19, -6.5], [22, 13, 13],
                    {
                        "north": UV_TORSO_FRONT,
                        "south": UV_TORSO_SIDE,
                        "east": UV_TORSO_SIDE,
                        "west": UV_TORSO_SIDE,
                        "up": UV_TORSO_SIDE,
                        "down": UV_WAIST,
                    },
                ),
                # Núcleo cristalino 3D sobresaliendo del pecho
                make_cube(
                    [-3, 23, -7.8], [6, 6, 2],
                    uniform_uv(UV_CRYSTAL),
                    rotation=[0, 0, 45],
                    pivot=[0, 26, -6.8],
                ),
                # Espinas de hielo en la espalda
                make_cube(
                    [-2, 23, 5.5], [4, 7, 3],
                    uniform_uv(UV_CRYSTAL),
                    rotation=[-20, 0, 0],
                    pivot=[0, 26, 6.5],
                ),
                make_cube(
                    [-1.5, 19, 5.2], [3, 5, 2.5],
                    uniform_uv(UV_CRYSTAL),
                    rotation=[-30, 0, 0],
                    pivot=[0, 21, 6.0],
                ),
                # Bufanda navideña 3D rodeando el cuello
                make_cube(
                    [-9.5, 30.8, -7.4], [19, 3.4, 14.8],
                    uniform_uv(UV_SCARF),
                ),
                # Punta colgante frontal izquierda de la bufanda
                make_cube(
                    [2.5, 22.0, -8.3], [4.0, 9.5, 1.5],
                    uniform_uv(UV_SCARF_TAIL),
                    rotation=[-8, 0, -6],
                    pivot=[4.5, 31.0, -7.5],
                ),
                # Punta colgante frontal secundaria
                make_cube(
                    [5.5, 24.5, -7.8], [3.2, 6.8, 1.3],
                    uniform_uv(UV_SCARF_TAIL),
                    rotation=[-12, 8, -14],
                    pivot=[7.0, 31.0, -7.2],
                ),
            ],
        },
        # --- CABEZA + BARBA DE CARÁMBANOS + CORONA DE HIELO + GORRO DE SANTA 3D ---
        {
            "name": "head",
            "parent": "body",
            "pivot": [0, 33, 0],
            "cubes": [
                # Cabeza principal
                make_cube(
                    [-5.5, 33, -5.5], [11, 10, 11],
                    {
                        "north": UV_FACE_FRONT,
                        "south": UV_HEAD_SIDE,
                        "east": UV_HEAD_SIDE,
                        "west": UV_HEAD_SIDE,
                        "up": UV_HEAD_SIDE,
                        "down": UV_HEAD_SIDE,
                    },
                ),
                # Barba 3D de carámbanos (3 carámbanos escalonados colgando al frente del cuello)
                make_cube(
                    [-4.0, 30.8, -7.7], [8.0, 3.2, 2.2],
                    uniform_uv(UV_BEARD),
                ),
                make_cube(
                    [-2.4, 28.2, -7.9], [4.8, 2.8, 1.9],
                    uniform_uv(UV_BEARD),
                ),
                make_cube(
                    [-1.0, 26.0, -8.0], [2.0, 2.4, 1.6],
                    uniform_uv(UV_BEARD),
                ),
                # Corona de hielo (4 puntas cristalinas alrededor de la frente)
                make_cube(
                    [-4.8, 42.2, -6.2], [2.0, 4.2, 1.8],
                    uniform_uv(UV_CRYSTAL),
                    rotation=[-10, 0, -14],
                    pivot=[-3.8, 42.5, -5.3],
                ),
                make_cube(
                    [2.8, 42.2, -6.2], [2.0, 4.2, 1.8],
                    uniform_uv(UV_CRYSTAL),
                    rotation=[-10, 0, 14],
                    pivot=[3.8, 42.5, -5.3],
                ),
                make_cube(
                    [-1.2, 42.6, -6.4], [2.4, 5.2, 1.8],
                    uniform_uv(UV_CRYSTAL),
                    rotation=[-12, 0, 0],
                    pivot=[0, 42.6, -5.5],
                ),
                # Gorro de Santa 3D: banda blanca esponjosa
                make_cube(
                    [-6.4, 41.6, -6.4], [12.8, 2.6, 12.8],
                    uniform_uv(UV_FUR),
                ),
                # Gorro de Santa 3D: base roja
                make_cube(
                    [-5.2, 43.8, -5.0], [10.4, 3.2, 10.4],
                    uniform_uv(UV_HAT_RED),
                    rotation=[10, 0, 6],
                    pivot=[0, 44.0, 0],
                ),
                # Gorro de Santa 3D: nivel medio inclinado
                make_cube(
                    [-3.6, 46.2, -2.8], [7.2, 3.0, 7.2],
                    uniform_uv(UV_HAT_RED),
                    rotation=[22, 0, 14],
                    pivot=[0, 46.5, 0.5],
                ),
                # Gorro de Santa 3D: punta doblada
                make_cube(
                    [-1.4, 47.6, 0.8], [4.2, 2.8, 4.2],
                    uniform_uv(UV_HAT_RED),
                    rotation=[42, 0, 26],
                    pivot=[0.5, 48.0, 2.5],
                ),
                # Pompón blanco 3D
                make_cube(
                    [0.8, 47.0, 3.8], [3.4, 3.4, 3.4],
                    uniform_uv(UV_FUR),
                ),
            ],
        },
        # --- BRAZO DERECHO MASIVO + HOMBRERA DE CRISTALES ---
        {
            "name": "right_arm",
            "parent": "body",
            "pivot": [-14, 30, 0],
            "cubes": [
                # Hombrera blindada
                make_cube(
                    [-18.5, 27.5, -5.0], [7.5, 7.0, 10.0],
                    uniform_uv(UV_SHOULDER),
                ),
                # Cristales de hielo en el hombro
                make_cube(
                    [-17.8, 33.2, -1.8], [3.2, 6.2, 3.6],
                    uniform_uv(UV_CRYSTAL),
                    rotation=[0, 0, -24],
                    pivot=[-16.2, 34.0, 0],
                ),
                make_cube(
                    [-19.8, 31.2, 1.0], [2.4, 4.8, 2.6],
                    uniform_uv(UV_CRYSTAL),
                    rotation=[-12, 0, -40],
                    pivot=[-18.5, 32.0, 2.0],
                ),
                # Brazo + puño congelado
                make_cube(
                    [-17.5, 8.5, -4.0], [6.5, 19.5, 8.0],
                    uniform_uv(UV_ARM),
                ),
                # Nudillos de hielo
                make_cube(
                    [-18.2, 8.0, -4.6], [7.6, 5.5, 9.2],
                    uniform_uv(UV_CRYSTAL),
                ),
            ],
        },
        # --- BRAZO IZQUIERDO MASIVO + HOMBRERA DE CRISTALES ---
        {
            "name": "left_arm",
            "parent": "body",
            "pivot": [14, 30, 0],
            "cubes": [
                make_cube(
                    [11.0, 27.5, -5.0], [7.5, 7.0, 10.0],
                    uniform_uv(UV_SHOULDER),
                ),
                make_cube(
                    [14.6, 33.2, -1.8], [3.2, 6.2, 3.6],
                    uniform_uv(UV_CRYSTAL),
                    rotation=[0, 0, 24],
                    pivot=[16.2, 34.0, 0],
                ),
                make_cube(
                    [17.4, 31.2, 1.0], [2.4, 4.8, 2.6],
                    uniform_uv(UV_CRYSTAL),
                    rotation=[-12, 0, 40],
                    pivot=[18.5, 32.0, 2.0],
                ),
                make_cube(
                    [11.0, 8.5, -4.0], [6.5, 19.5, 8.0],
                    uniform_uv(UV_ARM),
                ),
                make_cube(
                    [10.6, 8.0, -4.6], [7.6, 5.5, 9.2],
                    uniform_uv(UV_CRYSTAL),
                ),
            ],
        },
        # --- PIERNA DERECHA ---
        {
            "name": "right_leg",
            "parent": "root",
            "pivot": [-4.5, 13, 0],
            "cubes": [
                make_cube(
                    [-8.0, 0, -4.0], [7.0, 13.5, 8.0],
                    uniform_uv(UV_LEG),
                ),
            ],
        },
        # --- PIERNA IZQUIERDA ---
        {
            "name": "left_leg",
            "parent": "root",
            "pivot": [4.5, 13, 0],
            "cubes": [
                make_cube(
                    [1.0, 0, -4.0], [7.0, 13.5, 8.0],
                    uniform_uv(UV_LEG),
                ),
            ],
        },
    ]

    return {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.fcx_frost_golem_boss",
                    "texture_width": TEX_W,
                    "texture_height": TEX_H,
                    "visible_bounds_width": 4.0,
                    "visible_bounds_height": 4.0,
                    "visible_bounds_offset": [0, 1.8, 0],
                },
                "bones": bones,
            }
        ],
    }


def build_boss_animations() -> dict:
    return {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_frost_golem_boss.idle": {
                "loop": True,
                "bones": {
                    "body": {
                        "position": [0, "math.sin(query.life_time * 90) * 0.45", 0],
                        "rotation": ["math.sin(query.life_time * 45) * 1.5", 0, 0],
                    },
                    "right_arm": {
                        "rotation": ["math.sin(query.life_time * 90) * 3.0", 0, "4.0 + math.cos(query.life_time * 90) * 1.8"],
                    },
                    "left_arm": {
                        "rotation": ["-math.sin(query.life_time * 90) * 3.0", 0, "-4.0 - math.cos(query.life_time * 90) * 1.8"],
                    },
                },
            },
            "animation.fcx_frost_golem_boss.walk": {
                "loop": True,
                "bones": {
                    "right_leg": {
                        "rotation": ["math.cos(query.modified_distance_moved * 38.17) * 34.0 * query.modified_move_speed", 0, 0],
                    },
                    "left_leg": {
                        "rotation": ["-math.cos(query.modified_distance_moved * 38.17) * 34.0 * query.modified_move_speed", 0, 0],
                    },
                    "right_arm": {
                        "rotation": ["-math.cos(query.modified_distance_moved * 38.17) * 26.0 * query.modified_move_speed", 0, 0],
                    },
                    "left_arm": {
                        "rotation": ["math.cos(query.modified_distance_moved * 38.17) * 26.0 * query.modified_move_speed", 0, 0],
                    },
                    "body": {
                        "rotation": [0, 0, "math.sin(query.modified_distance_moved * 38.17) * 3.5 * query.modified_move_speed"],
                    },
                },
            },
            "animation.fcx_frost_golem_boss.attack": {
                "loop": True,
                "bones": {
                    "right_arm": {
                        "rotation": ["-math.sin(variable.attack_time * 180.0) * 105.0", 0, 0],
                    },
                    "left_arm": {
                        "rotation": ["-math.sin(variable.attack_time * 180.0) * 105.0", 0, 0],
                    },
                    "body": {
                        "rotation": ["math.sin(variable.attack_time * 180.0) * 14.0", 0, 0],
                    },
                },
            },
            "animation.fcx_frost_golem_boss.look_at_target": {
                "loop": True,
                "bones": {
                    "head": {
                        "rotation": ["query.target_x_rotation", "query.target_y_rotation", 0],
                    }
                },
            },
        },
    }


def build_boss_client_entity() -> dict:
    return {
        "format_version": "1.10.0",
        "minecraft:client_entity": {
            "description": {
                "identifier": "fcx:frost_golem_boss",
                "materials": {
                    "default": "entity_alphatest",
                },
                "textures": {
                    "default": "textures/entity/fcx/frost_golem_boss",
                },
                "geometry": {
                    "default": "geometry.fcx_frost_golem_boss",
                },
                "animations": {
                    "idle": "animation.fcx_frost_golem_boss.idle",
                    "walk": "animation.fcx_frost_golem_boss.walk",
                    "attack": "animation.fcx_frost_golem_boss.attack",
                    "look_at_target": "animation.fcx_frost_golem_boss.look_at_target",
                },
                "scripts": {
                    "animate": [
                        "idle",
                        "walk",
                        {"attack": "variable.attack_time > 0.0"},
                        "look_at_target",
                    ]
                },
                "render_controllers": [
                    "controller.render.fcx_frost_golem_boss",
                ],
                "spawn_egg": {
                    "base_color": "#48A6DE",
                    "overlay_color": "#D42632",
                },
            }
        },
    }


def build_boss_render_controller() -> dict:
    return {
        "format_version": "1.8.0",
        "render_controllers": {
            "controller.render.fcx_frost_golem_boss": {
                "geometry": "Geometry.default",
                "materials": [{"*": "Material.default"}],
                "textures": ["Texture.default"],
            }
        },
    }


def build_boss_bp_entity() -> dict:
    return {
        "format_version": "1.21.0",
        "minecraft:entity": {
            "description": {
                "identifier": "fcx:frost_golem_boss",
                "is_spawnable": true_val(),
                "is_summonable": true_val(),
                "is_experimental": False,
            },
            "components": {
                "minecraft:type_family": {
                    "family": ["monster", "frost_golem", "boss", "fcx_christmas"],
                },
                "minecraft:collision_box": {
                    "width": 1.4,
                    "height": 2.8,
                },
                "minecraft:health": {
                    "value": 450,
                    "max": 450,
                },
                "minecraft:boss": {
                    "hud_range": 48,
                    "name": "§b§lRey de la Escarcha §f[Jefe Navideño]",
                    "should_darken_sky": False,
                },
                "minecraft:knockback_resistance": {
                    "value": 0.85,
                },
                "minecraft:movement": {
                    "value": 0.24,
                },
                "minecraft:attack": {
                    "damage": 9,
                },
                "minecraft:follow_range": {
                    "value": 40,
                    "max": 48,
                },
                "minecraft:fire_immune": {},
                "minecraft:breathable": {
                    "breathes_air": True,
                    "breathes_water": True,
                },
                "minecraft:persistent": {},
                "minecraft:physics": {
                    "has_gravity": True,
                    "has_collision": True,
                },
                "minecraft:pushable": {
                    "is_pushable": False,
                    "is_pushable_by_piston": True,
                },
                "minecraft:movement.basic": {},
                "minecraft:jump.static": {},
                "minecraft:can_climb": {},
                "minecraft:navigation.walk": {
                    "can_path_over_water": True,
                    "avoid_damage_blocks": True,
                },
                "minecraft:behavior.float": {
                    "priority": 0,
                },
                "minecraft:behavior.melee_attack": {
                    "priority": 2,
                    "speed_multiplier": 1.15,
                    "track_target": True,
                },
                "minecraft:behavior.nearest_attackable_target": {
                    "priority": 1,
                    "must_see": False,
                    "reselect_targets": True,
                    "within_radius": 36.0,
                    "entity_types": [
                        {
                            "filters": {
                                "test": "is_family",
                                "subject": "other",
                                "value": "player",
                            },
                            "max_dist": 36,
                        }
                    ],
                },
                "minecraft:behavior.hurt_by_target": {
                    "priority": 1,
                },
                "minecraft:behavior.random_stroll": {
                    "priority": 5,
                    "speed_multiplier": 0.75,
                },
                "minecraft:behavior.look_at_player": {
                    "priority": 6,
                    "look_distance": 12.0,
                    "probability": 0.8,
                },
                "minecraft:behavior.random_look_around": {
                    "priority": 7,
                },
                "minecraft:experience_reward": {
                    "on_death": "query.last_hit_by_player ? 120 : 0",
                },
            },
        },
    }


def true_val() -> bool:
    return True


# =============================================================================
# MINI-RENDERIZADOR ISOMÉTRICO 3D (PILLOW PURO) PARA PREVIEW LOCAL
# =============================================================================

def rot_point(pt: Tuple[float, float, float], rot_deg: List[float], pivot: List[float]) -> Tuple[float, float, float]:
    px, py, pz = pivot
    x, y, z = pt[0] - px, pt[1] - py, pt[2] - pz
    rx, ry, rz = [math.radians(a) for a in rot_deg]

    if rx:
        c, s = math.cos(rx), math.sin(rx)
        y, z = y * c - z * s, y * s + z * c
    if ry:
        c, s = math.cos(ry), math.sin(ry)
        x, z = x * c + z * s, -x * s + z * c
    if rz:
        c, s = math.cos(rz), math.sin(rz)
        x, y = x * c - y * s, x * s + y * c

    return (x + px, y + py, z + pz)


def render_boss_view(
    geo: dict, tex: Image.Image, size: Tuple[int, int], yaw_deg: float, pitch_deg: float, scale: float
) -> Image.Image:
    w, h = size
    canvas = Image.new("RGBA", (w, h), (18, 24, 36, 255))
    draw = ImageDraw.Draw(canvas)

    yaw = math.radians(yaw_deg)
    pitch = math.radians(pitch_deg)
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)

    # Centro aproximado del coloso (altura ~48u -> centro en Y=24)
    center = (0.0, 24.5, 0.0)

    def project(pt: Tuple[float, float, float]) -> Tuple[float, float, float]:
        x = pt[0] - center[0]
        y = pt[1] - center[1]
        z = pt[2] - center[2]
        # Rotación Y (yaw)
        x1 = x * cy + z * sy
        z1 = -x * sy + z * cy
        # Rotación X (pitch mirando ligeramente desde arriba)
        y2 = y * cp - z1 * sp
        z2 = y * sp + z1 * cp
        sx = w * 0.5 + x1 * scale
        sy_px = h * 0.52 - y2 * scale
        return (sx, sy_px, z2)

    light_dir = (-0.42, 0.78, -0.46)
    l_len = math.sqrt(sum(c * c for c in light_dir))
    light_dir = tuple(c / l_len for c in light_dir)

    quads = []
    bones = geo["minecraft:geometry"][0]["bones"]
    for bone in bones:
        for cube in bone.get("cubes", []):
            ox, oy, oz = cube["origin"]
            sx, sy_c, sz = cube["size"]
            rot = cube.get("rotation", [0, 0, 0])
            piv = cube.get("pivot", bone.get("pivot", [0, 0, 0]))
            uv_dict = cube["uv"]

            # 8 esquinas del cubo
            v = [
                (ox, oy, oz),
                (ox + sx, oy, oz),
                (ox + sx, oy + sy_c, oz),
                (ox, oy + sy_c, oz),
                (ox, oy, oz + sz),
                (ox + sx, oy, oz + sz),
                (ox + sx, oy + sy_c, oz + sz),
                (ox, oy + sy_c, oz + sz),
            ]
            if any(rot):
                v = [rot_point(p, rot, piv) for p in v]

            faces = [
                ("north", [v[3], v[2], v[1], v[0]]),
                ("south", [v[6], v[7], v[4], v[5]]),
                ("west",  [v[7], v[3], v[0], v[4]]),
                ("east",  [v[2], v[6], v[5], v[1]]),
                ("up",    [v[7], v[6], v[2], v[3]]),
                ("down",  [v[0], v[1], v[5], v[4]]),
            ]

            for fname, pts in faces:
                # Normal en espacio mundo
                e1 = (pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2])
                e2 = (pts[3][0] - pts[0][0], pts[3][1] - pts[0][1], pts[3][2] - pts[0][2])
                nx = e1[1] * e2[2] - e1[2] * e2[1]
                ny = e1[2] * e2[0] - e1[0] * e2[2]
                nz = e1[0] * e2[1] - e1[1] * e2[0]
                nlen = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
                nx, ny, nz = nx / nlen, ny / nlen, nz / nlen

                p2 = [project(p) for p in pts]
                # Backface culling en pantalla
                area = (p2[1][0] - p2[0][0]) * (p2[2][1] - p2[0][1]) - (p2[1][1] - p2[0][1]) * (p2[2][0] - p2[0][0])
                if area < 0:
                    continue

                avg_z = sum(p[2] for p in p2) / 4.0
                ndotl = max(0.0, nx * light_dir[0] + ny * light_dir[1] + nz * light_dir[2])
                shade_f = 0.62 + 0.44 * ndotl

                uv_info = uv_dict.get(fname, {"uv": [0, 0], "uv_size": [8, 8]})
                u0, v0 = uv_info["uv"]
                us, vs = uv_info["uv_size"]
                quads.append((avg_z, p2, (u0, v0, us, vs), shade_f))

    # Painter's algorithm: de atrás (mayor Z o menor Z según proyección; aquí +Z apunta hacia la cámara si pitch>0/yaw)
    # Verificamos dirección de cámara: con z2 = y*sp + z1*cp y yaw=35, -Z está al frente => menor z2 está más cerca del espectador
    quads.sort(key=lambda q: q[0], reverse=True)

    # Subdivisión por píxel texel (rasterizado nítido 4x4 por cara)
    for _, p2, (u0, v0, us, vs), shade_f in quads:
        steps_u = max(4, min(12, us // 2))
        steps_v = max(4, min(12, vs // 2))
        for iv in range(steps_v):
            tv0 = iv / steps_v
            tv1 = (iv + 1) / steps_v
            for iu in range(steps_u):
                tu0 = iu / steps_u
                tu1 = (iu + 1) / steps_u

                def bilerp(tu: float, tv: float) -> Tuple[float, float]:
                    tx0 = p2[0][0] * (1 - tu) + p2[1][0] * tu
                    ty0 = p2[0][1] * (1 - tu) + p2[1][1] * tu
                    tx1 = p2[3][0] * (1 - tu) + p2[2][0] * tu
                    ty1 = p2[3][1] * (1 - tu) + p2[2][1] * tu
                    return (tx0 * (1 - tv) + tx1 * tv, ty0 * (1 - tv) + ty1 * tv)

                poly = [bilerp(tu0, tv0), bilerp(tu1, tv0), bilerp(tu1, tv1), bilerp(tu0, tv1)]
                su = clamp(int(u0 + (tu0 + tu1) * 0.5 * us), 0, tex.width - 1)
                sv = clamp(int(v0 + (tv0 + tv1) * 0.5 * vs), 0, tex.height - 1)
                r, g, b, a = tex.getpixel((su, sv))
                if a < 16:
                    continue
                col = (clamp(round(r * shade_f)), clamp(round(g * shade_f)), clamp(round(b * shade_f)), 255)
                draw.polygon(poly, fill=col)

    return canvas


def generate_preview(geo: dict, tex: Image.Image) -> None:
    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGBA", (960, 440), (14, 18, 28, 255))
    draw = ImageDraw.Draw(sheet)

    front_view = render_boss_view(geo, tex, (340, 380), yaw_deg=32, pitch_deg=-16, scale=6.2)
    back_view = render_boss_view(geo, tex, (340, 380), yaw_deg=212, pitch_deg=-16, scale=6.2)
    atlas_scaled = tex.resize((224, 224), Image.Resampling.NEAREST)

    sheet.paste(front_view, (20, 42))
    sheet.paste(back_view, (376, 42))
    sheet.paste(atlas_scaled, (724, 96))

    draw.text((20, 14), "FCX Rey de la Escarcha (fcx:frost_golem_boss) - Vista Frontal 3/4", fill=(180, 235, 255, 255))
    draw.text((376, 14), "Vista Trasera 3/4 (Espinas + Gorro)", fill=(180, 235, 255, 255))
    draw.text((724, 72), "Atlas 128x128 (pixel-art)", fill=(255, 224, 130, 255))

    out = DOCS_DIR / "christmas_boss_3d_render.png"
    sheet.save(out, optimize=True)
    print(f"[OK] Preview 3D guardado en {out}")


def write_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main() -> None:
    tex = build_boss_texture()
    tex_path = RP_DIR / "textures" / "entity" / "fcx" / "frost_golem_boss.png"
    tex_path.parent.mkdir(parents=True, exist_ok=True)
    tex.save(tex_path, optimize=True)

    geo = build_boss_geometry()
    write_json(RP_DIR / "models" / "entity" / "fcx_frost_golem_boss.geo.json", geo)
    write_json(RP_DIR / "animations" / "fcx_frost_golem_boss.animation.json", build_boss_animations())
    write_json(RP_DIR / "entity" / "fcx_frost_golem_boss.entity.json", build_boss_client_entity())
    write_json(
        RP_DIR / "render_controllers" / "fcx_frost_golem_boss.render_controllers.json",
        build_boss_render_controller(),
    )
    write_json(BP_DIR / "entities" / "fcx_frost_golem_boss.json", build_boss_bp_entity())

    generate_preview(geo, tex)

    total_cubes = sum(len(b.get("cubes", [])) for b in geo["minecraft:geometry"][0]["bones"])
    print(
        f"[OK] Rey de la Escarcha generado: {len(geo['minecraft:geometry'][0]['bones'])} huesos, "
        f"{total_cubes} cubos, textura {TEX_W}x{TEX_H} ({tex_path.stat().st_size} bytes)."
    )


if __name__ == "__main__":
    main()
