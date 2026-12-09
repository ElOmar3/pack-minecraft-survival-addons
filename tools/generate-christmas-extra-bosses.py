#!/usr/bin/env python3
"""
Fase 7C: Generador reproducible de los 2 Nuevos Mini-Jefes 3D Navideños:
  1. fcx:krampus_boss       — "Krampus Navideño" (~2.4 bloques, jefe ágil cuerpo a cuerpo)
  2. fcx:snow_colossus_boss — "Coloso de Nieve"  (~2.9 bloques, jefe resistente de ventisca)

Estándar visual 128x128 pixel-art per-face UV (nivel fcx:frost_golem_boss), animaciones
idle/walk/attack/look_at_target, sin toggles experimentales, traducciones duales RP+BP
y panel QA 3D en docs/qa_audit/phase7c_bosses.png (fuera de Git).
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
DOCS_QA = ROOT / "docs" / "qa_audit"

TEX_W = 128
TEX_H = 128


# =============================================================================
# UTILIDADES PIXEL-ART Y GEOMETRÍA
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


def face_uv(u: int, v: int, us: int, vs: int) -> Dict[str, List[int]]:
    return {"uv": [u, v], "uv_size": [us, vs]}


def make_cube(
    origin: List[float],
    size: List[float],
    uv_map: Dict[str, Tuple[int, int, int, int]],
    rotation: List[float] | None = None,
    pivot: List[float] | None = None,
) -> dict:
    cube: dict = {
        "origin": [round(float(x), 4) for x in origin],
        "size": [round(float(x), 4) for x in size],
        "uv": {face: face_uv(*rect) for face, rect in uv_map.items()},
    }
    if rotation is not None:
        cube["rotation"] = [round(float(x), 4) for x in rotation]
    if pivot is not None:
        cube["pivot"] = [round(float(x), 4) for x in pivot]
    return cube


def uniform_uv(rect: Tuple[int, int, int, int]) -> Dict[str, Tuple[int, int, int, int]]:
    return {f: rect for f in ("north", "south", "east", "west", "up", "down")}


def write_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


# =============================================================================
# 1. KRAMPUS NAVIDEÑO (fcx:krampus_boss) — 128x128 PIXEL-ART + GEOMETRÍA 3D
# =============================================================================

def paint_dark_fur(img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 1, frost: bool = True) -> None:
    for dy in range(h):
        for dx in range(w):
            n = h2d(dx, dy, seed)
            streak = 1.08 if ((dx + dy // 2) % 3 == 0) else 0.88
            v = 1.06 - 0.20 * (dy / max(1, h - 1))
            if dx in (0, w - 1) or dy == h - 1:
                v *= 0.78
            base = (48, 36, 38) if n > 0.55 else ((32, 24, 28) if n < 0.25 else (40, 30, 34))
            col = shade(base, streak * v)
            if frost and dy < 3 and n > 0.55:
                col = mix(col[:3], (216, 232, 248), 0.65)
            elif frost and n > 0.92:
                col = mix(col[:3], (188, 212, 236), 0.50)
            set_px(img, x0 + dx, y0 + dy, col)


def paint_krampus_coat(img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 10, front: bool = True) -> None:
    for dy in range(h):
        for dx in range(w):
            n = h2d(dx, dy, seed)
            fold = 1.06 if ((dx // 2 + dy) % 3 == 0) else 0.92
            ao = 0.72 if (dx in (0, w - 1) or dy == h - 1) else 1.0
            # Abrigo rojo carmesí oscuro rasgado en la base
            if dy >= h - 3 and ((dx * 3 + seed) % 5 < 2):
                col = shade((30, 22, 26), 0.9 + n * 0.15)
            else:
                base = (158, 18, 26) if n > 0.6 else ((112, 12, 18) if n < 0.25 else (136, 16, 22))
                col = shade(base, fold * ao)
            # Borde de piel negra-gris en cuello y solapa
            if dy <= 2 or (front and dx in (w // 2 - 1, w // 2)):
                col = shade((38, 32, 36), 0.9 + n * 0.2)
            # Cadena cruzada de hierro y cascabeles dorados
            if front and abs(dx - dy) <= 1 and 3 <= dy <= h - 4:
                col = (156, 166, 178, 255) if ((dx + dy) % 2 == 0) else (84, 92, 104, 255)
            if front and dy in (h - 7, h - 6, h - 5):
                # Cinturón negro con hebilla dorada
                if w // 2 - 3 <= dx <= w // 2 + 2:
                    if dx in (w // 2 - 3, w // 2 + 2) or dy in (h - 7, h - 5):
                        col = (250, 206, 58, 255)
                    else:
                        col = (34, 28, 32, 255)
                else:
                    col = (24, 20, 24, 255)
            set_px(img, x0 + dx, y0 + dy, col)
    # Cascabeles dorados en la cadena frontal
    if front:
        for bx, by in ((5, 6), (11, 12), (17, 16)):
            if bx + 2 < w and by + 2 < h:
                fill_rect(img, x0 + bx, y0 + by, 3, 3, (238, 184, 38, 255))
                set_px(img, x0 + bx, y0 + by, (255, 244, 158, 255))
                set_px(img, x0 + bx + 1, y0 + by + 2, (132, 82, 14, 255))


def paint_horn(img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 30) -> None:
    for dy in range(h):
        for dx in range(w):
            n = h2d(dx, dy, seed)
            ridge = 1.15 if (dy % 3 == 0) else (0.76 if dy % 3 == 2 else 0.96)
            t = dy / max(1, h - 1)
            base = mix((192, 178, 158), (58, 44, 38), t)[:3]
            if dy <= 2 and n > 0.35:
                base = mix(base, (226, 240, 255), 0.55)[:3]  # escarcha en puntas
            cyl = 1.10 - abs((dx + 0.5) / w - 0.35) * 0.45
            set_px(img, x0 + dx, y0 + dy, shade(base, ridge * cyl * (0.95 + n * 0.08)))


def paint_coal_sack(img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 40) -> None:
    for dy in range(h):
        for dx in range(w):
            n = h2d(dx, dy, seed)
            weave = 1.07 if ((dx + dy) % 2 == 0) else 0.90
            ao = 0.72 if (dx in (0, w - 1) or dy in (0, h - 1)) else 1.0
            base = (76, 56, 42) if n > 0.5 else (58, 42, 32)
            col = shade(base, weave * ao)
            # Cuerda roja atada arriba
            if dy in (3, 4):
                col = shade((184, 26, 34), 1.08 if dy == 3 else 0.80)
            # Carbón y brasas brillando en la boca del saco
            if dy <= 2:
                if n > 0.78:
                    col = (255, 118, 28, 255)
                elif n > 0.62:
                    col = (212, 42, 22, 255)
                else:
                    col = shade((24, 22, 26), 0.9 + n * 0.25)
            # Cadena cruzada sobre el saco
            if dy in (10, 11) and dx % 2 == 0:
                col = (146, 154, 168, 255)
            set_px(img, x0 + dx, y0 + dy, col)


def build_krampus_texture() -> Image.Image:
    img = Image.new("RGBA", (TEX_W, TEX_H), (0, 0, 0, 0))

    # (0,0) 24x24: Torso frontal (abrigo navideño rasgado + cadena + cascabeles + cinturón)
    paint_krampus_coat(img, 0, 0, 24, 24, seed=101, front=True)
    # (24,0) 24x24: Torso espalda/lados
    paint_krampus_coat(img, 24, 0, 24, 24, seed=102, front=False)
    # (48,0) 20x16: Pelaje oscuro escarchado (hombros/cuello)
    paint_dark_fur(img, 48, 0, 20, 16, seed=103, frost=True)

    # (0,24) 16x16: Rostro feroz de Krampus (ojos rojo-dorado brillantes, colmillos, ceño)
    paint_dark_fur(img, 0, 24, 16, 16, seed=201, frost=True)
    # Cejas oscuras inclinadas
    for x in range(2, 6):
        set_px(img, x, 27 + (x - 2) // 2, (18, 12, 14, 255))
        set_px(img, 15 - x, 27 + (x - 2) // 2, (18, 12, 14, 255))
    # Ojos rojo-dorado incandescentes
    fill_rect(img, 2, 29, 4, 3, (132, 12, 16, 255))
    fill_rect(img, 10, 29, 4, 3, (132, 12, 16, 255))
    fill_rect(img, 3, 29, 2, 2, (255, 62, 28, 255))
    fill_rect(img, 11, 29, 2, 2, (255, 62, 28, 255))
    set_px(img, 4, 29, (255, 232, 92, 255))
    set_px(img, 11, 29, (255, 232, 92, 255))
    # Hocico/nariz
    fill_rect(img, 6, 31, 4, 2, (26, 18, 20, 255))
    # Boca gruñendo con colmillos blancos
    fill_rect(img, 3, 35, 10, 3, (22, 10, 12, 255))
    fill_rect(img, 4, 36, 8, 1, (148, 22, 32, 255))
    for fx in (4, 6, 9, 11):
        set_px(img, fx, 35, (246, 242, 232, 255))
    set_px(img, 4, 36, (246, 242, 232, 255))
    set_px(img, 11, 36, (246, 242, 232, 255))

    # (16,24) 16x16: Laterales/trasera de cabeza
    paint_dark_fur(img, 16, 24, 16, 16, seed=202, frost=True)

    # (0,40) 20x28: Brazos con pelaje, mangas rojas rasgadas y garras oscuras
    paint_dark_fur(img, 0, 40, 20, 28, seed=301, frost=True)
    paint_krampus_coat(img, 0, 42, 20, 12, seed=302, front=False)
    # Grillete de hierro y garras
    fill_rect(img, 0, 56, 20, 3, (124, 132, 146, 255))
    for dx in range(0, 20, 3):
        set_px(img, dx, 57, (242, 198, 52, 255))
    fill_rect(img, 0, 64, 20, 4, (20, 16, 18, 255))

    # (20,40) 20x24: Piernas peludas y pezuñas oscuras
    paint_dark_fur(img, 20, 40, 20, 18, seed=401, frost=False)
    for dy in range(58, 64):
        for dx in range(20, 40):
            n = h2d(dx, dy, 402)
            set_px(img, dx, dy, shade((24, 20, 22), 0.9 + n * 0.2))

    # (40,40) 24x24: Cuernos retorcidos con escarcha
    paint_horn(img, 40, 40, 24, 24, seed=501)

    # (68,0) 24x24: Saco de carbón y regalos oscuro
    paint_coal_sack(img, 68, 0, 24, 24, seed=601)

    # (68,24) 20x16: Barba oscura escarchada
    paint_dark_fur(img, 68, 24, 20, 16, seed=701, frost=True)

    # (92,0) 20x20: Detalle de cadenas y cascabeles dorados
    for dy in range(20):
        for dx in range(20):
            n = h2d(dx, dy, 801)
            if (dx + dy) % 4 < 2:
                set_px(img, 92 + dx, dy, shade((246, 198, 48), 0.9 + n * 0.18))
            else:
                set_px(img, 92 + dx, dy, shade((112, 120, 134), 0.85 + n * 0.2))

    return img


def build_krampus_geometry() -> dict:
    """Silueta alta y ágil ~39.0 unidades (~2.44 bloques), frente hacia -Z."""
    UV_COAT_F = (0, 0, 24, 24)
    UV_COAT_S = (24, 0, 24, 24)
    UV_FUR = (48, 0, 20, 16)
    UV_FACE = (0, 24, 16, 16)
    UV_HEAD_S = (16, 24, 16, 16)
    UV_ARM = (0, 40, 20, 28)
    UV_LEG = (20, 40, 20, 24)
    UV_HORN = (40, 40, 24, 24)
    UV_SACK = (68, 0, 24, 24)
    UV_BEARD = (68, 24, 20, 16)
    UV_CHAIN = (92, 0, 20, 20)

    bones = [
        {"name": "root", "pivot": [0, 0, 0]},
        {
            "name": "body",
            "parent": "root",
            "pivot": [0, 14, 0],
            "cubes": [
                # Torso musculoso con abrigo navideño rasgado (Y=13..28)
                make_cube([-6.0, 13.0, -4.0], [12.0, 15.0, 8.0], {
                    "north": UV_COAT_F, "south": UV_COAT_S, "east": UV_COAT_S,
                    "west": UV_COAT_S, "up": UV_FUR, "down": UV_FUR,
                }),
                # Cuello de pelaje escarchado
                make_cube([-6.8, 25.5, -4.6], [13.6, 3.2, 9.2], uniform_uv(UV_FUR)),
                # Faldón rasgado trasero/lateral
                make_cube([-5.6, 9.5, -3.5], [11.2, 3.8, 7.0], uniform_uv(UV_COAT_S)),
                # Cascabel grande dorado en el cinturón
                make_cube([-1.6, 13.8, -4.8], [3.2, 3.0, 1.4], uniform_uv(UV_CHAIN)),
                # Saco de carbón y regalos oscuro 3D en la espalda (+Z)
                make_cube([-5.5, 14.5, 3.8], [11.0, 12.5, 7.5], uniform_uv(UV_SACK), rotation=[-10, 0, 0], pivot=[0, 18, 4.5]),
                make_cube([-3.8, 25.8, 5.2], [7.6, 3.2, 4.6], uniform_uv(UV_SACK), rotation=[-14, 0, 0], pivot=[0, 26, 6.0]),
            ],
        },
        {
            "name": "head",
            "parent": "body",
            "pivot": [0, 28, -0.5],
            "cubes": [
                # Cabeza feroz (Y=28..36.5)
                make_cube([-4.5, 28.0, -5.0], [9.0, 8.5, 9.0], {
                    "north": UV_FACE, "south": UV_HEAD_S, "east": UV_HEAD_S,
                    "west": UV_HEAD_S, "up": UV_HEAD_S, "down": UV_HEAD_S,
                }),
                # Barba oscura 3D colgando
                make_cube([-3.2, 24.4, -5.4], [6.4, 4.2, 2.2], uniform_uv(UV_BEARD), rotation=[-8, 0, 0], pivot=[0, 28.0, -4.5]),
                # Orejas puntiagudas
                make_cube([-6.8, 31.8, -1.5], [2.6, 1.8, 2.0], uniform_uv(UV_FUR), rotation=[0, 0, -18], pivot=[-4.5, 32.5, -0.5]),
                make_cube([4.2, 31.8, -1.5], [2.6, 1.8, 2.0], uniform_uv(UV_FUR), rotation=[0, 0, 18], pivot=[4.5, 32.5, -0.5]),
                # Cuerno Izquierdo 3D curvo retorcido (3 segmentos continuos sin huecos)
                make_cube([-5.2, 35.3, -2.2], [2.6, 4.4, 2.6], uniform_uv(UV_HORN), rotation=[-16, 0, -24], pivot=[-3.9, 36.0, -0.9]),
                make_cube([-6.7, 38.1, -0.9], [2.2, 4.2, 2.2], uniform_uv(UV_HORN), rotation=[-34, 0, -30], pivot=[-5.6, 38.6, 0.2]),
                make_cube([-8.0, 40.3, 1.0], [1.7, 3.8, 1.7], uniform_uv(UV_HORN), rotation=[-14, 0, -10], pivot=[-7.1, 40.8, 1.8]),
                # Cuerno Derecho 3D curvo retorcido (3 segmentos continuos sin huecos)
                make_cube([2.6, 35.3, -2.2], [2.6, 4.4, 2.6], uniform_uv(UV_HORN), rotation=[-16, 0, 24], pivot=[3.9, 36.0, -0.9]),
                make_cube([4.5, 38.1, -0.9], [2.2, 4.2, 2.2], uniform_uv(UV_HORN), rotation=[-34, 0, 30], pivot=[5.6, 38.6, 0.2]),
                make_cube([6.3, 40.3, 1.0], [1.7, 3.8, 1.7], uniform_uv(UV_HORN), rotation=[-14, 0, 10], pivot=[7.1, 40.8, 1.8]),
            ],
        },
        {
            "name": "right_arm",
            "parent": "body",
            "pivot": [-7.5, 26.5, 0],
            "cubes": [
                make_cube([-10.5, 11.5, -2.5], [4.5, 16.0, 5.0], uniform_uv(UV_ARM)),
                # Garras oscuras
                make_cube([-10.4, 9.2, -3.2], [1.1, 2.8, 1.4], uniform_uv(UV_HORN), rotation=[-18, 0, 0], pivot=[-9.8, 11.5, -2.5]),
                make_cube([-8.6, 9.0, -3.2], [1.1, 3.0, 1.4], uniform_uv(UV_HORN), rotation=[-18, 0, 0], pivot=[-8.0, 11.5, -2.5]),
                make_cube([-6.8, 9.2, -3.2], [1.1, 2.8, 1.4], uniform_uv(UV_HORN), rotation=[-18, 0, 0], pivot=[-6.2, 11.5, -2.5]),
            ],
        },
        {
            "name": "left_arm",
            "parent": "body",
            "pivot": [7.5, 26.5, 0],
            "cubes": [
                make_cube([6.0, 11.5, -2.5], [4.5, 16.0, 5.0], uniform_uv(UV_ARM)),
                # Garras oscuras
                make_cube([6.1, 9.2, -3.2], [1.1, 2.8, 1.4], uniform_uv(UV_HORN), rotation=[-18, 0, 0], pivot=[6.7, 11.5, -2.5]),
                make_cube([7.9, 9.0, -3.2], [1.1, 3.0, 1.4], uniform_uv(UV_HORN), rotation=[-18, 0, 0], pivot=[8.5, 11.5, -2.5]),
                make_cube([9.7, 9.2, -3.2], [1.1, 2.8, 1.4], uniform_uv(UV_HORN), rotation=[-18, 0, 0], pivot=[10.3, 11.5, -2.5]),
            ],
        },
        {
            "name": "right_leg",
            "parent": "root",
            "pivot": [-3.4, 13.0, 0],
            "cubes": [
                make_cube([-5.6, 0.0, -2.6], [4.6, 13.5, 5.2], uniform_uv(UV_LEG)),
            ],
        },
        {
            "name": "left_leg",
            "parent": "root",
            "pivot": [3.4, 13.0, 0],
            "cubes": [
                make_cube([1.0, 0.0, -2.6], [4.6, 13.5, 5.2], uniform_uv(UV_LEG)),
            ],
        },
    ]

    return {
        "format_version": "1.12.0",
        "minecraft:geometry": [{
            "description": {
                "identifier": "geometry.fcx_krampus_boss",
                "texture_width": TEX_W,
                "texture_height": TEX_H,
                "visible_bounds_width": 3.5,
                "visible_bounds_height": 3.5,
                "visible_bounds_offset": [0, 1.5, 0],
            },
            "bones": bones,
        }],
    }


# =============================================================================
# 2. COLOSO DE NIEVE (fcx:snow_colossus_boss) — 128x128 PIXEL-ART + GEOMETRÍA 3D
# =============================================================================

def paint_snow_armor(img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 1, buttons: bool = False) -> None:
    for dy in range(h):
        for dx in range(w):
            n = h2d(dx, dy, seed)
            t = dy / max(1, h - 1)
            base = mix((248, 252, 255), (186, 212, 238), t * 0.65)[:3]
            if dx in (0, w - 1) or dy >= h - 2:
                base = shade(base, 0.84)[:3]
            if n > 0.88:
                col = (255, 255, 255, 255)
            elif n < 0.14:
                col = mix(base, (132, 178, 222), 0.45)
            else:
                col = shade(base, 0.96 + n * 0.06)
            set_px(img, x0 + dx, y0 + dy, col)
    if buttons:
        cx = w // 2
        for by in (5, 11, 17):
            if by + 3 < h:
                fill_rect(img, x0 + cx - 2, y0 + by, 4, 3, (26, 28, 34, 255))
                set_px(img, x0 + cx - 1, y0 + by, (118, 176, 224, 255))


def paint_ice_armor(img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 20) -> None:
    for dy in range(h):
        for dx in range(w):
            n = h2d(dx, dy, seed)
            t = dy / max(1, h - 1)
            base = mix((168, 236, 255), (48, 134, 198), t * 0.75)[:3]
            if dx == 0 or dy == 0:
                base = mix(base, (236, 254, 255), 0.7)[:3]
            elif dx == w - 1 or dy == h - 1:
                base = shade(base, 0.72)[:3]
            elif (dx + dy) % 5 == 0 and n > 0.4:
                base = mix(base, (236, 254, 255), 0.55)[:3]
            set_px(img, x0 + dx, y0 + dy, (*base, 255))


def paint_emerald_scarf(img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 40) -> None:
    for dy in range(h):
        for dx in range(w):
            n = h2d(dx, dy, seed)
            knit = 1.08 if ((dx + dy) % 2 == 0) else 0.88
            is_gold = dy in (0, h - 1, h - 2) or (dx % 6 == 0 and 2 <= dy <= h - 3)
            if is_gold:
                base = (255, 224, 96) if (dx + dy) % 2 == 0 else (218, 166, 32)
            else:
                base = (34, 168, 82) if n > 0.65 else ((16, 108, 48) if n < 0.2 else (24, 142, 66))
            set_px(img, x0 + dx, y0 + dy, shade(base, knit))


def paint_frozen_wood(img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 50) -> None:
    for dy in range(h):
        for dx in range(w):
            n = h2d(dx, dy, seed)
            grain = 0.86 + 0.22 * math.sin(dx * 0.9 + n * 1.5)
            col = shade((102, 66, 40), grain)
            if dy <= 4 and n > 0.30:
                col = mix(col[:3], (238, 248, 255), 0.80)
            elif dy >= h - 5:
                col = mix((142, 224, 255), (68, 156, 212), (dy - (h - 5)) / 5.0)
            set_px(img, x0 + dx, y0 + dy, col)


def paint_colossus_tophat(img: Image.Image, x0: int, y0: int, w: int, h: int, seed: int = 60, front: bool = True) -> None:
    for dy in range(h):
        for dx in range(w):
            n = h2d(dx, dy, seed)
            hi = 1.24 if dx in (4, 5) else (0.76 if dx in (0, w - 1) else 1.0)
            col = shade((30, 34, 44), hi * (0.92 + n * 0.14))
            # Nieve acumulada en el borde superior del sombrero
            if dy <= 1 and n > 0.35:
                col = (242, 250, 255, 255)
            # Cinta dorada
            if dy in (h - 5, h - 4, h - 3):
                col = (252, 212, 66, 255) if dy != h - 3 else (196, 144, 24, 255)
            # Ramita de acebo verde con bayas rojas al frente
            if front and w - 7 <= dx <= w - 2 and h - 8 <= dy <= h - 3:
                col = (28, 158, 56, 255) if ((dx + dy) % 2 == 0) else (18, 114, 42, 255)
            if front and dx in (w - 5, w - 4) and dy in (h - 5, h - 4):
                col = (244, 32, 42, 255)
            set_px(img, x0 + dx, y0 + dy, col)


def build_colossus_texture() -> Image.Image:
    img = Image.new("RGBA", (TEX_W, TEX_H), (0, 0, 0, 0))

    # (0,0) 24x24: Torso frontal de nieve con 3 botones de carbón
    paint_snow_armor(img, 0, 0, 24, 24, seed=111, buttons=True)
    # (24,0) 24x24: Torso lados/espalda de nieve escarchada
    paint_snow_armor(img, 24, 0, 24, 24, seed=112, buttons=False)
    # (48,0) 20x16: Base inferior pesada de nieve
    paint_snow_armor(img, 48, 0, 20, 16, seed=113, buttons=False)

    # (0,24) 16x16: Cara del Coloso (ojos de carbón con destello azul brillante + boca severa)
    paint_snow_armor(img, 0, 24, 16, 16, seed=211, buttons=False)
    # Cejas heladas
    fill_rect(img, 2, 27, 4, 1, (54, 78, 108, 255))
    fill_rect(img, 10, 27, 4, 1, (54, 78, 108, 255))
    # Ojos de carbón con destello azul hielo
    fill_rect(img, 2, 28, 4, 3, (22, 26, 34, 255))
    fill_rect(img, 10, 28, 4, 3, (22, 26, 34, 255))
    fill_rect(img, 3, 29, 2, 2, (88, 212, 255, 255))
    fill_rect(img, 11, 29, 2, 2, (88, 212, 255, 255))
    set_px(img, 3, 29, (236, 252, 255, 255))
    set_px(img, 11, 29, (236, 252, 255, 255))
    # Boca de carbón severa
    for sx in (3, 5, 7, 8, 10, 12):
        set_px(img, sx, 36, (28, 32, 40, 255))
        set_px(img, sx, 35, (64, 76, 92, 255))

    # (16,24) 16x16: Cabeza lados/atrás
    paint_snow_armor(img, 16, 24, 16, 16, seed=212, buttons=False)

    # (0,40) 20x28: Brazos de madera congelada con nieve y garras de hielo
    paint_frozen_wood(img, 0, 40, 20, 28, seed=311)

    # (20,40) 20x24: Piernas/Base de nieve con placas de hielo
    paint_snow_armor(img, 20, 40, 20, 24, seed=411, buttons=False)
    paint_ice_armor(img, 22, 48, 16, 6, seed=412)

    # (40,40) 24x24: Placas/Cristales de hielo en hombros
    paint_ice_armor(img, 40, 40, 24, 24, seed=511)

    # (68,0) 28x16: Bufanda verde esmeralda y dorada 3D
    paint_emerald_scarf(img, 68, 0, 28, 16, seed=611)
    # (68,16) 16x20: Cola de bufanda con flecos dorados
    paint_emerald_scarf(img, 68, 16, 16, 16, seed=612)
    for dy in range(32, 36):
        for dx in range(68, 84):
            set_px(img, dx, dy, (255, 228, 102, 255) if dx % 2 == 0 else (206, 152, 26, 255))

    # (96,0) 24x20: Sombrero de copa frontal (cinta dorada + acebo)
    paint_colossus_tophat(img, 96, 0, 24, 20, seed=711, front=True)
    # (96,20) 24x20: Sombrero de copa lados/trasera
    paint_colossus_tophat(img, 96, 20, 24, 20, seed=712, front=False)

    # (64,40) 16x16: Nariz de zanahoria gigante con anillos
    for dy in range(16):
        for dx in range(16):
            n = h2d(dx, dy, 811)
            ring = 0.78 if (dx % 4 == 0) else 1.06
            set_px(img, 64 + dx, 40 + dy, shade((246, 118, 22), ring * (0.94 + n * 0.08)))

    return img


def build_colossus_geometry() -> dict:
    """Coloso de Nieve acorazado ~47.0 unidades (~2.94 bloques), frente hacia -Z."""
    UV_TORSO_F = (0, 0, 24, 24)
    UV_TORSO_S = (24, 0, 24, 24)
    UV_BASE = (48, 0, 20, 16)
    UV_FACE = (0, 24, 16, 16)
    UV_HEAD_S = (16, 24, 16, 16)
    UV_ARM = (0, 40, 20, 28)
    UV_LEG = (20, 40, 20, 24)
    UV_ICE = (40, 40, 24, 24)
    UV_SCARF = (68, 0, 28, 16)
    UV_SCARF_T = (68, 16, 16, 20)
    UV_HAT_F = (96, 0, 24, 20)
    UV_HAT_S = (96, 20, 24, 20)
    UV_CARROT = (64, 40, 16, 16)

    bones = [
        {"name": "root", "pivot": [0, 0, 0]},
        {
            "name": "body",
            "parent": "root",
            "pivot": [0, 14, 0],
            "cubes": [
                # Segmento inferior pesado de nieve (Y=9..18)
                make_cube([-9.5, 9.0, -7.5], [19.0, 9.0, 15.0], uniform_uv(UV_BASE)),
                # Segmento medio torso con botones de carbón (Y=18..31)
                make_cube([-8.5, 18.0, -6.5], [17.0, 13.0, 13.0], {
                    "north": UV_TORSO_F, "south": UV_TORSO_S, "east": UV_TORSO_S,
                    "west": UV_TORSO_S, "up": UV_TORSO_S, "down": UV_TORSO_S,
                }),
                # Bloques de hielo incrustados en los hombros
                make_cube([-11.5, 27.0, -5.5], [5.5, 5.5, 11.0], uniform_uv(UV_ICE), rotation=[0, 0, -10], pivot=[-8.5, 29.5, 0]),
                make_cube([6.0, 27.0, -5.5], [5.5, 5.5, 11.0], uniform_uv(UV_ICE), rotation=[0, 0, 10], pivot=[8.5, 29.5, 0]),
                make_cube([-10.5, 31.8, -2.0], [2.4, 4.2, 2.4], uniform_uv(UV_ICE), rotation=[0, 0, -18], pivot=[-9.3, 32.0, -0.8]),
                make_cube([8.1, 31.8, -2.0], [2.4, 4.2, 2.4], uniform_uv(UV_ICE), rotation=[0, 0, 18], pivot=[9.3, 32.0, -0.8]),
                # Bufanda verde esmeralda y dorada 3D alrededor del cuello + puntas colgantes
                make_cube([-7.0, 29.8, -6.8], [14.0, 3.0, 13.6], uniform_uv(UV_SCARF)),
                make_cube([2.4, 21.8, -7.4], [3.6, 8.6, 1.5], uniform_uv(UV_SCARF_T), rotation=[0, 0, -6], pivot=[4.2, 30.0, -6.6]),
                make_cube([-5.2, 23.6, -7.3], [3.0, 6.8, 1.4], uniform_uv(UV_SCARF_T), rotation=[0, 0, 5], pivot=[-3.7, 30.0, -6.6]),
            ],
        },
        {
            "name": "head",
            "parent": "body",
            "pivot": [0, 32.5, 0],
            "cubes": [
                # Cabeza grande de nieve (Y=32.2..41.2)
                make_cube([-5.5, 32.2, -5.5], [11.0, 9.0, 11.0], {
                    "north": UV_FACE, "south": UV_HEAD_S, "east": UV_HEAD_S,
                    "west": UV_HEAD_S, "up": UV_HEAD_S, "down": UV_HEAD_S,
                }),
                # Nariz de zanahoria grande 3D sobresaliendo hacia -Z
                make_cube([-1.3, 35.2, -9.2], [2.6, 2.4, 4.0], uniform_uv(UV_CARROT)),
                make_cube([-0.8, 35.6, -11.4], [1.6, 1.6, 2.4], uniform_uv(UV_CARROT)),
                # Sombrero de copa alto 3D con ala, cinta dorada y acebo (Y=40.8..47.4)
                make_cube([-7.2, 40.8, -7.2], [14.4, 1.4, 14.4], uniform_uv(UV_HAT_S)),
                make_cube([-5.0, 42.0, -5.0], [10.0, 5.6, 10.0], {
                    "north": UV_HAT_F, "south": UV_HAT_S, "east": UV_HAT_S,
                    "west": UV_HAT_S, "up": UV_HAT_S, "down": UV_HAT_S,
                }),
            ],
        },
        {
            "name": "right_arm",
            "parent": "body",
            "pivot": [-11.5, 28.0, 0],
            "cubes": [
                make_cube([-15.0, 12.0, -3.0], [5.2, 16.5, 6.0], uniform_uv(UV_ARM)),
                make_cube([-15.6, 10.0, -3.5], [6.2, 3.8, 7.0], uniform_uv(UV_ICE)),
            ],
        },
        {
            "name": "left_arm",
            "parent": "body",
            "pivot": [11.5, 28.0, 0],
            "cubes": [
                make_cube([9.8, 12.0, -3.0], [5.2, 16.5, 6.0], uniform_uv(UV_ARM)),
                make_cube([9.4, 10.0, -3.5], [6.2, 3.8, 7.0], uniform_uv(UV_ICE)),
            ],
        },
        {
            "name": "right_leg",
            "parent": "root",
            "pivot": [-4.8, 10.0, 0],
            "cubes": [
                make_cube([-8.2, 0.0, -4.5], [6.8, 10.5, 9.0], uniform_uv(UV_LEG)),
            ],
        },
        {
            "name": "left_leg",
            "parent": "root",
            "pivot": [4.8, 10.0, 0],
            "cubes": [
                make_cube([1.4, 0.0, -4.5], [6.8, 10.5, 9.0], uniform_uv(UV_LEG)),
            ],
        },
    ]

    return {
        "format_version": "1.12.0",
        "minecraft:geometry": [{
            "description": {
                "identifier": "geometry.fcx_snow_colossus_boss",
                "texture_width": TEX_W,
                "texture_height": TEX_H,
                "visible_bounds_width": 4.0,
                "visible_bounds_height": 4.0,
                "visible_bounds_offset": [0, 1.8, 0],
            },
            "bones": bones,
        }],
    }


# =============================================================================
# ANIMACIONES, CLIENT ENTITIES, RENDER CONTROLLERS, BP ENTITIES Y LANGS
# =============================================================================

def build_animations(prefix: str, agile: bool = False) -> dict:
    leg_amp = 42.0 if agile else 30.0
    arm_amp = 34.0 if agile else 24.0
    return {
        "format_version": "1.8.0",
        "animations": {
            f"animation.{prefix}.idle": {
                "loop": True,
                "bones": {
                    "body": {
                        "position": [0, "math.sin(query.life_time * 95) * 0.4", 0],
                        "rotation": ["math.sin(query.life_time * 48) * 1.8", 0, 0],
                    },
                    "right_arm": {
                        "rotation": ["math.sin(query.life_time * 95) * 3.5", 0, "4.5 + math.cos(query.life_time * 95) * 2.0"],
                    },
                    "left_arm": {
                        "rotation": ["-math.sin(query.life_time * 95) * 3.5", 0, "-4.5 - math.cos(query.life_time * 95) * 2.0"],
                    },
                },
            },
            f"animation.{prefix}.walk": {
                "loop": True,
                "bones": {
                    "right_leg": {
                        "rotation": [f"math.cos(query.modified_distance_moved * 38.17) * {leg_amp} * query.modified_move_speed", 0, 0],
                    },
                    "left_leg": {
                        "rotation": [f"-math.cos(query.modified_distance_moved * 38.17) * {leg_amp} * query.modified_move_speed", 0, 0],
                    },
                    "right_arm": {
                        "rotation": [f"-math.cos(query.modified_distance_moved * 38.17) * {arm_amp} * query.modified_move_speed", 0, 0],
                    },
                    "left_arm": {
                        "rotation": [f"math.cos(query.modified_distance_moved * 38.17) * {arm_amp} * query.modified_move_speed", 0, 0],
                    },
                    "body": {
                        "rotation": [0, 0, "math.sin(query.modified_distance_moved * 38.17) * 3.2 * query.modified_move_speed"],
                    },
                },
            },
            f"animation.{prefix}.attack": {
                "loop": True,
                "bones": {
                    "right_arm": {"rotation": ["-math.sin(variable.attack_time * 180.0) * 108.0", 0, 0]},
                    "left_arm": {"rotation": ["-math.sin(variable.attack_time * 180.0) * 108.0", 0, 0]},
                    "body": {"rotation": ["math.sin(variable.attack_time * 180.0) * 15.0", 0, 0]},
                },
            },
            f"animation.{prefix}.look_at_target": {
                "loop": True,
                "bones": {
                    "head": {"rotation": ["query.target_x_rotation", "query.target_y_rotation", 0]},
                },
            },
        },
    }


def build_client_entity(identifier: str, prefix: str, tex_name: str, egg_base: str, egg_over: str) -> dict:
    return {
        "format_version": "1.10.0",
        "minecraft:client_entity": {
            "description": {
                "identifier": identifier,
                "materials": {"default": "entity_alphatest"},
                "textures": {"default": f"textures/entity/fcx/{tex_name}"},
                "geometry": {"default": f"geometry.{prefix}"},
                "animations": {
                    "idle": f"animation.{prefix}.idle",
                    "walk": f"animation.{prefix}.walk",
                    "attack": f"animation.{prefix}.attack",
                    "look_at_target": f"animation.{prefix}.look_at_target",
                },
                "scripts": {
                    "animate": [
                        "idle",
                        "walk",
                        {"attack": "variable.attack_time > 0.0"},
                        "look_at_target",
                    ]
                },
                "render_controllers": [f"controller.render.{prefix}"],
                "spawn_egg": {
                    "base_color": egg_base,
                    "overlay_color": egg_over,
                },
            }
        },
    }


def build_render_controller(prefix: str) -> dict:
    return {
        "format_version": "1.8.0",
        "render_controllers": {
            f"controller.render.{prefix}": {
                "geometry": "Geometry.default",
                "materials": [{"*": "Material.default"}],
                "textures": ["Texture.default"],
            }
        },
    }


def build_bp_entity(
    identifier: str,
    family_tag: str,
    hud_name: str,
    width: float,
    height: float,
    health: int,
    movement: float,
    damage: int,
    kb_res: float,
    xp: int,
    fire_immune: bool,
    freeze_immune: bool,
) -> dict:
    comps: dict = {
        "minecraft:type_family": {"family": ["monster", family_tag, "boss", "fcx_christmas"]},
        "minecraft:collision_box": {"width": width, "height": height},
        "minecraft:health": {"value": health, "max": health},
        "minecraft:boss": {
            "hud_range": 48,
            "name": hud_name,
            "should_darken_sky": False,
        },
        "minecraft:knockback_resistance": {"value": kb_res},
        "minecraft:movement": {"value": movement},
        "minecraft:attack": {"damage": damage},
        "minecraft:follow_range": {"value": 40, "max": 48},
        "minecraft:breathable": {"breathes_air": True, "breathes_water": True},
        "minecraft:persistent": {},
        "minecraft:physics": {"has_gravity": True, "has_collision": True},
        "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": True},
        "minecraft:movement.basic": {},
        "minecraft:jump.static": {},
        "minecraft:can_climb": {},
        "minecraft:navigation.walk": {
            "can_path_over_water": True,
            "avoid_damage_blocks": True,
        },
        "minecraft:behavior.float": {"priority": 0},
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
            "entity_types": [{
                "filters": {"test": "is_family", "subject": "other", "value": "player"},
                "max_dist": 36,
            }],
        },
        "minecraft:behavior.hurt_by_target": {"priority": 1},
        "minecraft:behavior.random_stroll": {"priority": 5, "speed_multiplier": 0.75},
        "minecraft:behavior.look_at_player": {"priority": 6, "look_distance": 12.0, "probability": 0.8},
        "minecraft:behavior.random_look_around": {"priority": 7},
        "minecraft:experience_reward": {"on_death": f"query.last_hit_by_player ? {xp} : 0"},
    }
    if fire_immune:
        comps["minecraft:fire_immune"] = {}
    if freeze_immune:
        comps["minecraft:damage_sensor"] = {
            "triggers": [{"cause": "freezing", "deals_damage": "no"}]
        }
    return {
        "format_version": "1.21.0",
        "minecraft:entity": {
            "description": {
                "identifier": identifier,
                "is_spawnable": True,
                "is_summonable": True,
                "is_experimental": False,
            },
            "components": comps,
        },
    }


def merge_lang_files() -> None:
    es_entries = [
        ("entity.fcx:krampus_boss.name", "Krampus Navideño"),
        ("entity.fcx:snow_colossus_boss.name", "Coloso de Nieve"),
    ]
    en_entries = [
        ("entity.fcx:krampus_boss.name", "Christmas Krampus"),
        ("entity.fcx:snow_colossus_boss.name", "Snow Colossus"),
    ]
    for base in (RP_DIR / "texts", BP_DIR / "texts"):
        for fname, entries in [("es_MX.lang", es_entries), ("es_ES.lang", es_entries), ("en_US.lang", en_entries)]:
            lp = base / fname
            existing = {}
            if lp.exists():
                for raw in lp.read_text(encoding="utf-8").splitlines():
                    if "=" in raw:
                        k, v = raw.split("=", 1)
                        existing[k] = v
            for k, v in entries:
                existing[k] = v
            lp.write_text("\n".join(f"{k}={v}" for k, v in existing.items()) + "\n", encoding="utf-8", newline="\n")


# =============================================================================
# MINI-RENDERIZADOR ISOMÉTRICO TEXTURIZADO (docs/qa_audit/phase7c_bosses.png)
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
    geo: dict, tex: Image.Image, size: Tuple[int, int], yaw_deg: float, pitch_deg: float, scale: float, center_y: float
) -> Image.Image:
    w, h = size
    canvas = Image.new("RGBA", (w, h), (18, 22, 32, 255))
    draw = ImageDraw.Draw(canvas)

    yaw = math.radians(yaw_deg)
    pitch = math.radians(pitch_deg)
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)

    def project(pt: Tuple[float, float, float]) -> Tuple[float, float, float]:
        x, y, z = pt[0], pt[1] - center_y, pt[2]
        x1 = x * cy + z * sy
        z1 = -x * sy + z * cy
        y2 = y * cp - z1 * sp
        z2 = y * sp + z1 * cp
        return (w * 0.5 + x1 * scale, h * 0.52 - y2 * scale, z2)

    light_dir = (-0.42, 0.78, -0.46)
    l_len = math.sqrt(sum(c * c for c in light_dir))
    light_dir = tuple(c / l_len for c in light_dir)

    quads = []
    for bone in geo["minecraft:geometry"][0]["bones"]:
        for cube in bone.get("cubes", []):
            ox, oy, oz = cube["origin"]
            sx, sy_c, sz = cube["size"]
            rot = cube.get("rotation", [0, 0, 0])
            piv = cube.get("pivot", bone.get("pivot", [0, 0, 0]))
            uv_dict = cube["uv"]
            v = [
                (ox, oy, oz), (ox + sx, oy, oz), (ox + sx, oy + sy_c, oz), (ox, oy + sy_c, oz),
                (ox, oy, oz + sz), (ox + sx, oy, oz + sz), (ox + sx, oy + sy_c, oz + sz), (ox, oy + sy_c, oz + sz),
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
                e1 = (pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2])
                e2 = (pts[3][0] - pts[0][0], pts[3][1] - pts[0][1], pts[3][2] - pts[0][2])
                nx = e1[1] * e2[2] - e1[2] * e2[1]
                ny = e1[2] * e2[0] - e1[0] * e2[2]
                nz = e1[0] * e2[1] - e1[1] * e2[0]
                nlen = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
                nx, ny, nz = nx / nlen, ny / nlen, nz / nlen

                p2 = [project(p) for p in pts]
                area = (p2[1][0] - p2[0][0]) * (p2[2][1] - p2[0][1]) - (p2[1][1] - p2[0][1]) * (p2[2][0] - p2[0][0])
                if area < 0:
                    continue
                avg_z = sum(p[2] for p in p2) / 4.0
                ndotl = max(0.0, nx * light_dir[0] + ny * light_dir[1] + nz * light_dir[2])
                shade_f = 0.64 + 0.42 * ndotl
                uv_info = uv_dict.get(fname, {"uv": [0, 0], "uv_size": [8, 8]})
                u0, v0 = uv_info["uv"]
                us, vs = uv_info["uv_size"]
                quads.append((avg_z, p2, (u0, v0, us, vs), shade_f))

    quads.sort(key=lambda q: q[0], reverse=True)
    for _, p2, (u0, v0, us, vs), shade_f in quads:
        steps_u = max(4, min(14, us // 2))
        steps_v = max(4, min(14, vs // 2))
        for iv in range(steps_v):
            tv0, tv1 = iv / steps_v, (iv + 1) / steps_v
            for iu in range(steps_u):
                tu0, tu1 = iu / steps_u, (iu + 1) / steps_u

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
                draw.polygon(poly, fill=(clamp(round(r * shade_f)), clamp(round(g * shade_f)), clamp(round(b * shade_f)), 255))
    return canvas


def generate_qa_sheet(k_geo: dict, k_tex: Image.Image, c_geo: dict, c_tex: Image.Image) -> None:
    DOCS_QA.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGBA", (1020, 840), (14, 17, 25, 255))
    draw = ImageDraw.Draw(sheet)

    draw.text((20, 12), "FCX Krampus Navideno (fcx:krampus_boss) - Frontal 3/4", fill=(255, 132, 118, 255))
    draw.text((380, 12), "Krampus - Trasera 3/4 (Saco de Carbon + Cuernos)", fill=(255, 132, 118, 255))
    draw.text((748, 60), "Atlas 128x128 Krampus", fill=(255, 212, 112, 255))

    sheet.paste(render_boss_view(k_geo, k_tex, (340, 360), yaw_deg=32, pitch_deg=-15, scale=6.6, center_y=21.5), (20, 36))
    sheet.paste(render_boss_view(k_geo, k_tex, (340, 360), yaw_deg=212, pitch_deg=-15, scale=6.6, center_y=21.5), (380, 36))
    k_at = k_tex.resize((240, 240), Image.Resampling.NEAREST)
    draw.rectangle([744, 82, 992, 330], fill=(22, 26, 38, 255), outline=(66, 76, 102, 255))
    sheet.paste(k_at, (748, 86), k_at)

    draw.text((20, 428), "FCX Coloso de Nieve (fcx:snow_colossus_boss) - Frontal 3/4", fill=(162, 232, 255, 255))
    draw.text((380, 428), "Coloso de Nieve - Trasera 3/4 (Hombros Hielo + Sombrero)", fill=(162, 232, 255, 255))
    draw.text((748, 476), "Atlas 128x128 Coloso", fill=(162, 232, 255, 255))

    sheet.paste(render_boss_view(c_geo, c_tex, (340, 360), yaw_deg=32, pitch_deg=-15, scale=5.8, center_y=24.0), (20, 452))
    sheet.paste(render_boss_view(c_geo, c_tex, (340, 360), yaw_deg=212, pitch_deg=-15, scale=5.8, center_y=24.0), (380, 452))
    c_at = c_tex.resize((240, 240), Image.Resampling.NEAREST)
    draw.rectangle([744, 498, 992, 746], fill=(22, 26, 38, 255), outline=(66, 76, 102, 255))
    sheet.paste(c_at, (748, 502), c_at)

    out = DOCS_QA / "phase7c_bosses.png"
    sheet.save(out, optimize=True)
    print(f"[OK] Preview QA Fase 7C Bosses guardado en {out}")


def main() -> None:
    tex_dir = RP_DIR / "textures" / "entity" / "fcx"
    tex_dir.mkdir(parents=True, exist_ok=True)

    # 1) Krampus Navideño
    k_tex = build_krampus_texture()
    k_tex.save(tex_dir / "krampus_boss.png", optimize=True)
    k_geo = build_krampus_geometry()
    write_json(RP_DIR / "models" / "entity" / "fcx_krampus_boss.geo.json", k_geo)
    write_json(RP_DIR / "animations" / "fcx_krampus_boss.animation.json", build_animations("fcx_krampus_boss", agile=True))
    write_json(RP_DIR / "entity" / "fcx_krampus_boss.entity.json", build_client_entity("fcx:krampus_boss", "fcx_krampus_boss", "krampus_boss", "#3A1C1E", "#C8202A"))
    write_json(RP_DIR / "render_controllers" / "fcx_krampus_boss.render_controllers.json", build_render_controller("fcx_krampus_boss"))
    write_json(BP_DIR / "entities" / "fcx_krampus_boss.json", build_bp_entity(
        "fcx:krampus_boss", "krampus", "§4§lKrampus Navideño §f[Jefe Festivo]",
        width=1.1, height=2.4, health=400, movement=0.30, damage=8, kb_res=0.6, xp=120,
        fire_immune=True, freeze_immune=False,
    ))

    # 2) Coloso de Nieve
    c_tex = build_colossus_texture()
    c_tex.save(tex_dir / "snow_colossus_boss.png", optimize=True)
    c_geo = build_colossus_geometry()
    write_json(RP_DIR / "models" / "entity" / "fcx_snow_colossus_boss.geo.json", c_geo)
    write_json(RP_DIR / "animations" / "fcx_snow_colossus_boss.animation.json", build_animations("fcx_snow_colossus_boss", agile=False))
    write_json(RP_DIR / "entity" / "fcx_snow_colossus_boss.entity.json", build_client_entity("fcx:snow_colossus_boss", "fcx_snow_colossus_boss", "snow_colossus_boss", "#EAF6FF", "#20A658"))
    write_json(RP_DIR / "render_controllers" / "fcx_snow_colossus_boss.render_controllers.json", build_render_controller("fcx_snow_colossus_boss"))
    write_json(BP_DIR / "entities" / "fcx_snow_colossus_boss.json", build_bp_entity(
        "fcx:snow_colossus_boss", "snow_colossus", "§f§lColoso de Nieve §b[Jefe Invernal]",
        width=1.5, height=2.9, health=500, movement=0.22, damage=9, kb_res=0.9, xp=140,
        fire_immune=False, freeze_immune=True,
    ))

    merge_lang_files()
    generate_qa_sheet(k_geo, k_tex, c_geo, c_tex)
    print("[OK] Krampus Navideño y Coloso de Nieve generados correctamente.")


if __name__ == "__main__":
    main()
