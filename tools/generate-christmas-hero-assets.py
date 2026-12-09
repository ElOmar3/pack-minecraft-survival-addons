#!/usr/bin/env python3
"""
Generador reproducible de Assets 3D Hero (calidad 6A-Polish/6B), Ítems Pixel-Art,
Attachables, Entidades Cliente, Animaciones, Render Controllers y Traducciones
para resource_packs/christmas_event_rp.

Genera:
- 4 ítems 16x16 RGBA en textures/items/ + textures/item_texture.json (arrays mct-compliant)
- Modelo 3D + Textura 64x64 per-face UV + Attachable: Gorro de Santa equipable (fcx:santa_hat)
- Entidad 3D + 3 variantes de textura 64x64 per-face UV + Animación + RC: Caja de Regalo (fcx:christmas_gift)
- Entidad 3D + Textura 128x128 per-face UV + Animación + RC: NPC Santa Claus (fcx:santa_npc)
- Traducciones RP completas (UTF-8 sin BOM): texts/languages.json, es_MX.lang, es_ES.lang, en_US.lang
- Hoja de inspección visual (fuera del commit): docs/christmas_assets_3d_preview.png

Uso:
  python tools/generate-christmas-hero-assets.py
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple

try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    print("ERROR: Se requiere Pillow (PIL). Instálala con: pip install Pillow", file=sys.stderr)
    sys.exit(1)

ROOT = Path(__file__).resolve().parent.parent
RP_ROOT = ROOT / "resource_packs" / "christmas_event_rp"
PREVIEW_PATH = ROOT / "docs" / "christmas_assets_3d_preview.png"

RGBA = Tuple[int, int, int, int]

# ==============================================================================
# Paleta pixel-art navideña y utilidades de sombreado orgánico (6A-Polish / 6B)
# ==============================================================================
T = (0, 0, 0, 0)
OUTLINE = (36, 22, 24, 255)
RED_HI = (244, 72, 78, 255)
RED_MID = (212, 30, 40, 255)
RED_DARK = (148, 18, 26, 255)
RED_DEEP = (104, 12, 18, 255)

WHITE_HI = (252, 252, 255, 255)
WHITE_MID = (232, 236, 244, 255)
WHITE_SHADE = (196, 204, 218, 255)

GREEN_HI = (68, 178, 84, 255)
GREEN_MID = (34, 134, 52, 255)
GREEN_DARK = (18, 92, 34, 255)

GOLD_HI = (255, 244, 156, 255)
GOLD_MID = (250, 204, 52, 255)
GOLD_DARK = (198, 142, 20, 255)

COOKIE_HI = (224, 166, 102, 255)
COOKIE_MID = (192, 128, 66, 255)
COOKIE_DARK = (142, 86, 38, 255)
COOKIE_EDGE = (98, 56, 24, 255)


def write_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def write_text(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")


def clamp(v: float, lo: int = 0, hi: int = 255) -> int:
    return max(lo, min(hi, int(round(v))))


def hnoise(x: int, y: int, seed: int = 0) -> int:
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return (n ^ (n >> 16)) & 0xFF


def shade(rgb: Tuple[int, int, int], factor: float) -> RGBA:
    return (clamp(rgb[0] * factor), clamp(rgb[1] * factor), clamp(rgb[2] * factor), 255)


def blend(c1: Tuple[int, int, int], c2: Tuple[int, int, int], t: float) -> RGBA:
    return (
        clamp(c1[0] * (1 - t) + c2[0] * t),
        clamp(c1[1] * (1 - t) + c2[1] * t),
        clamp(c1[2] * (1 - t) + c2[2] * t),
        255,
    )


def tile_uv_all(tx: int, ty: int, size: int = 16) -> dict:
    f = {"uv": [tx * size, ty * size], "uv_size": [size, size]}
    return {k: dict(f) for k in ("north", "south", "east", "west", "up", "down")}


def tile_uv_faces(
    north: Tuple[int, int],
    south: Optional[Tuple[int, int]] = None,
    east: Optional[Tuple[int, int]] = None,
    west: Optional[Tuple[int, int]] = None,
    up: Optional[Tuple[int, int]] = None,
    down: Optional[Tuple[int, int]] = None,
    size: int = 16,
) -> dict:
    south = south or north
    east = east or south
    west = west or east
    up = up or south
    down = down or up
    return {
        "north": {"uv": [north[0] * size, north[1] * size], "uv_size": [size, size]},
        "south": {"uv": [south[0] * size, south[1] * size], "uv_size": [size, size]},
        "east": {"uv": [east[0] * size, east[1] * size], "uv_size": [size, size]},
        "west": {"uv": [west[0] * size, west[1] * size], "uv_size": [size, size]},
        "up": {"uv": [up[0] * size, up[1] * size], "uv_size": [size, size]},
        "down": {"uv": [down[0] * size, down[1] * size], "uv_size": [size, size]},
    }


def make_cube(
    origin: List[float],
    size: List[float],
    uv: dict,
    rotation: Optional[List[float]] = None,
    pivot: Optional[List[float]] = None,
) -> dict:
    c: dict = {
        "origin": [round(float(v), 3) for v in origin],
        "size": [round(float(v), 3) for v in size],
        "uv": uv,
    }
    if rotation is not None:
        c["rotation"] = [round(float(v), 3) for v in rotation]
    if pivot is not None:
        c["pivot"] = [round(float(v), 3) for v in pivot]
    return c


def paint_fur_tile(px, ox: int, oy: int, size: int = 16, seed: int = 11, ao_bottom: bool = True) -> None:
    """Pinta pelaje blanco mullido con sombras suaves y cero patrón cuadriculado."""
    for y in range(size):
        for x in range(size):
            n = hnoise(x, y, seed) / 255.0
            tuft = math.sin(x * 0.9 + n * 1.4) * 0.04 + math.cos(y * 0.8) * 0.03
            base = (242, 245, 252)
            fac = 0.96 + tuft + (n - 0.5) * 0.08
            if y == 0:
                fac += 0.05
            if ao_bottom and y >= size - 2:
                fac *= 0.80 if y == size - 1 else 0.90
            if x in (0, size - 1):
                fac *= 0.94
            px[ox + x, oy + y] = shade(base, fac)


def paint_velvet_tile(
    px, ox: int, oy: int, base_rgb: Tuple[int, int, int], size: int = 16, seed: int = 23, ao_bottom: bool = True
) -> None:
    """Pinta terciopelo con pliegues direccionales suaves y sombreado de profundidad."""
    for y in range(size):
        for x in range(size):
            n = hnoise(x, y, seed) / 255.0
            fold = math.sin((x * 0.55 + y * 0.25)) * 0.10
            grad = 1.08 - (y / max(1, size - 1)) * 0.24
            fac = grad + fold + (n - 0.5) * 0.06
            if ao_bottom and y == size - 1:
                fac *= 0.78
            if x in (0, size - 1):
                fac *= 0.90
            px[ox + x, oy + y] = shade(base_rgb, fac)


def draw_grid_16(rows: List[str], palette: Dict[str, RGBA]) -> Image.Image:
    assert len(rows) == 16 and all(len(r) == 16 for r in rows), "Se espera una grilla 16x16"
    img = Image.new("RGBA", (16, 16), T)
    px = img.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            px[x, y] = palette[ch]
    return img


# ==============================================================================
# A. 4 Ítems pixel-art 16x16 + textures/item_texture.json (arrays mct-compliant)
# ==============================================================================
def generate_items() -> Dict[str, Path]:
    items_dir = RP_ROOT / "textures" / "items"
    items_dir.mkdir(parents=True, exist_ok=True)
    out: Dict[str, Path] = {}

    candy_rows = [
        "................",
        "......OOOO......",
        "....OOWHRROO....",
        "...OWHHRRRWWO...",
        "...ORRRWWWHHO...",
        "...ORROOOWRRO...",
        "....OO...OWWO...",
        ".........ORRO...",
        "........OWWRO...",
        ".......OWRRWO...",
        "......OWRWWOO...",
        ".....OWRRWO.....",
        "....OWRWWOO.....",
        "...OWRRWO.......",
        "...OWWOO........",
        "....OO..........",
    ]
    candy_pal = {".": T, "O": OUTLINE, "R": RED_MID, "H": RED_HI, "W": WHITE_HI}
    p_candy = items_dir / "fcx_candy_cane.png"
    draw_grid_16(candy_rows, candy_pal).save(p_candy, format="PNG", optimize=True)
    out["fcx_candy_cane"] = p_candy

    cookie_rows = [
        "................",
        ".....OOOOOO.....",
        "...OOHMMMMDOO...",
        "..OHMWWWWMMMD...",
        ".OHMWWRWGGWWMD..",
        ".OMMMWWWWMMMMO..",
        ".OMMRMMMMGMMDO..",
        ".OHMMMMYMMMMDO..",
        ".OMMGGMMMRMMDO..",
        ".OMMMMWWMMMMDO..",
        ".OMRYMWWMMGMDO..",
        ".ODMMMMMMMMMDO..",
        "..ODMMMWWMMDO...",
        "...OODDDDDDO....",
        ".....OOOOOO.....",
        "................",
    ]
    cookie_pal = {
        ".": T,
        "O": COOKIE_EDGE,
        "H": COOKIE_HI,
        "M": COOKIE_MID,
        "D": COOKIE_DARK,
        "W": WHITE_HI,
        "R": RED_MID,
        "G": GREEN_HI,
        "Y": GOLD_MID,
    }
    p_cookie = items_dir / "fcx_christmas_cookie.png"
    draw_grid_16(cookie_rows, cookie_pal).save(p_cookie, format="PNG", optimize=True)
    out["fcx_christmas_cookie"] = p_cookie

    hat_rows = [
        "................",
        "..........OOO...",
        ".........OWWWO..",
        "......OOOWWSWO..",
        "....OOHRROWWOO..",
        "...OHHRRRROO....",
        "..OHRRRRRRO.....",
        "..ORRRRRRRO.....",
        ".ORRRRRRRDO.....",
        ".OOWWWWWWWOO....",
        "OWWWWWWWWWWWOO..",
        "OWSWWWWWWWWSWO..",
        "OSSSSSSSSSSSSO..",
        ".OOOOOOOOOOOO...",
        "................",
        "................",
    ]
    hat_pal = {".": T, "O": OUTLINE, "H": RED_HI, "R": RED_MID, "D": RED_DARK, "W": WHITE_HI, "S": WHITE_SHADE}
    p_hat = items_dir / "fcx_santa_hat_icon.png"
    draw_grid_16(hat_rows, hat_pal).save(p_hat, format="PNG", optimize=True)
    out["fcx_santa_hat_icon"] = p_hat

    gift_rows = [
        "................",
        "....OOO..OOO....",
        "...OYYYOYYYO....",
        "...OYGYOYGYO....",
        "..OOOOOOOOOOOO..",
        ".OHHRRRYGRRRHDO.",
        ".ORRRRRGGRRRRDO.",
        ".OOOOOOOOOOOOOO.",
        "..ORRRRYGRRRDO..",
        "..ORRRRGGRRRDO..",
        "..OYGGGGGGGGYO..",
        "..ORRRRYGRRRDO..",
        "..ORRRRGGRRRDO..",
        "..ODDDDYGDDDDO..",
        "..OOOOOOOOOOOO..",
        "................",
    ]
    gift_pal = {".": T, "O": OUTLINE, "H": RED_HI, "R": RED_MID, "D": RED_DARK, "Y": GOLD_HI, "G": GOLD_MID}
    p_gift = items_dir / "fcx_christmas_gift_icon.png"
    draw_grid_16(gift_rows, gift_pal).save(p_gift, format="PNG", optimize=True)
    out["fcx_christmas_gift_icon"] = p_gift

    item_texture = {
        "resource_pack_name": "christmas_event_rp",
        "texture_name": "atlas.items",
        "texture_data": {
            "fcx_candy_cane": {"textures": ["textures/items/fcx_candy_cane"]},
            "fcx_christmas_cookie": {"textures": ["textures/items/fcx_christmas_cookie"]},
            "fcx_santa_hat_icon": {"textures": ["textures/items/fcx_santa_hat_icon"]},
            "fcx_christmas_gift_icon": {"textures": ["textures/items/fcx_christmas_gift_icon"]},
        },
    }
    write_json(RP_ROOT / "textures" / "item_texture.json", item_texture)
    return out


# ==============================================================================
# B. Gorro de Santa 3D Equipable (fcx:santa_hat) — 64x64 per-face UV (6A-Polish)
# ==============================================================================
def generate_santa_hat() -> Tuple[dict, Path]:
    img = Image.new("RGBA", (64, 64), (242, 245, 252, 255))
    px = img.load()

    # Tile (0,0): Pelaje blanco mullido lateral de la banda (con AO inferior)
    paint_fur_tile(px, 0, 0, 16, seed=101, ao_bottom=True)
    # Tile (1,0): Pelaje blanco superior/inferior
    paint_fur_tile(px, 16, 0, 16, seed=102, ao_bottom=False)
    # Tile (2,0): Terciopelo rojo principal con pliegues y AO en base
    paint_velvet_tile(px, 32, 0, (206, 28, 38), 16, seed=103, ao_bottom=True)
    # Tile (3,0): Terciopelo rojo luminoso (copa superior/punta)
    paint_velvet_tile(px, 48, 0, (226, 40, 48), 16, seed=104, ao_bottom=False)
    # Tile (0,1): Pompón mullido con sombreado esférico
    for y in range(16):
        for x in range(16):
            dx = (x - 7.5) / 7.5
            dy = (y - 7.5) / 7.5
            dist = math.sqrt(dx * dx + dy * dy)
            n = hnoise(x, y, 105) / 255.0
            fac = max(0.76, min(1.06, 1.05 - dist * 0.24 + (n - 0.5) * 0.08))
            if dx < -0.15 and dy < -0.15 and dist < 0.55:
                fac = 1.08
            px[x, 16 + y] = shade((246, 248, 255), fac)
    # Tile (1,1): Ribete dorado sutil interior / costura festiva
    for y in range(16):
        for x in range(16):
            n = hnoise(x, y, 106) / 255.0
            if y in (13, 14):
                px[16 + x, 16 + y] = shade((244, 198, 52), 0.94 + (n - 0.5) * 0.1)
            else:
                px[16 + x, 16 + y] = shade((196, 24, 34), 0.92 + (n - 0.5) * 0.08)

    tex_path = RP_ROOT / "textures" / "entity" / "fcx" / "santa_hat.png"
    tex_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(tex_path, format="PNG", optimize=True)

    brim_uv = tile_uv_faces(north=(0, 0), south=(0, 0), east=(0, 0), west=(0, 0), up=(1, 0), down=(1, 0))
    velvet_base_uv = tile_uv_faces(north=(1, 1), south=(1, 1), east=(1, 1), west=(1, 1), up=(3, 0), down=(2, 0))
    velvet_mid_uv = tile_uv_faces(north=(2, 0), south=(2, 0), east=(2, 0), west=(2, 0), up=(3, 0), down=(2, 0))
    velvet_tip_uv = tile_uv_all(3, 0)
    pom_uv = tile_uv_all(0, 1)

    # Cabeza jugador estándar: [-4..4, 24..32, -4..4]. Banda abraza firmemente con +1.0 de holgura.
    cubes = [
        # Banda blanca esponjosa sólida (cero huecos, cero clipping)
        make_cube([-5.0, 30.2, -5.0], [10.0, 2.4, 10.0], brim_uv),
        # Nivel 1 de copa roja con fino ribete dorado sobre la banda
        make_cube([-4.1, 32.3, -4.1], [8.2, 2.8, 8.2], velvet_base_uv, rotation=[-4, 0, 2], pivot=[0, 32.3, 0]),
        # Nivel 2 ligeramente inclinado hacia atrás (+Z) y lado
        make_cube([-3.2, 34.7, -2.7], [6.4, 2.7, 6.4], velvet_mid_uv, rotation=[-14, 0, 7], pivot=[0, 34.7, 0.5]),
        # Nivel 3 curvando hacia atrás
        make_cube([-2.1, 36.8, -0.7], [4.4, 2.5, 4.4], velvet_tip_uv, rotation=[-28, 0, 13], pivot=[0.2, 36.8, 1.5]),
        # Nivel 4 punta caída suavemente hacia la espalda
        make_cube([-1.1, 38.0, 1.8], [2.8, 2.3, 2.8], velvet_tip_uv, rotation=[-48, 0, 18], pivot=[0.4, 38.0, 3.0]),
        # Pompón blanco mullido 3D en la punta
        make_cube([-0.4, 37.3, 3.6], [2.8, 2.8, 2.8], pom_uv, rotation=[-12, 0, 8], pivot=[1.0, 38.7, 5.0]),
    ]

    geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.fcx_santa_hat",
                    "texture_width": 64,
                    "texture_height": 64,
                    "visible_bounds_width": 2.2,
                    "visible_bounds_height": 2.6,
                    "visible_bounds_offset": [0, 1.6, 0],
                },
                "bones": [
                    {
                        "name": "head",
                        "pivot": [0, 24, 0],
                        "cubes": cubes,
                    }
                ],
            }
        ],
    }
    write_json(RP_ROOT / "models" / "entity" / "fcx_santa_hat.geo.json", geo)

    attachable = {
        "format_version": "1.10.0",
        "minecraft:attachable": {
            "description": {
                "identifier": "fcx:santa_hat",
                "materials": {"default": "armor", "enchanted": "armor_enchanted"},
                "textures": {
                    "default": "textures/entity/fcx/santa_hat",
                    "enchanted": "textures/misc/enchanted_item_glint",
                },
                "geometry": {"default": "geometry.fcx_santa_hat"},
                "scripts": {"parent_setup": "variable.helmet_layer_visible = 0.0;"},
                "render_controllers": ["controller.render.armor"],
            }
        },
    }
    write_json(RP_ROOT / "attachables" / "fcx_santa_hat.attachable.json", attachable)
    return geo, tex_path


# ==============================================================================
# C. Entidad 3D: Caja de Regalo Airdrop (fcx:christmas_gift) — 64x64 6A-Polish
# ==============================================================================
def make_gift_texture_polished(
    paper_base: Tuple[int, int, int],
    paper_accent: Tuple[int, int, int],
    rib_edge: Tuple[int, int, int],
    rib_mid: Tuple[int, int, int],
    rib_hi: Tuple[int, int, int],
    tag_border: Tuple[int, int, int],
    dst: Path,
    seed: int,
) -> Path:
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # (0,0) Papel de regalo cuerpo con trama diagonal sutil + AO bajo la tapa
    for y in range(16):
        for x in range(16):
            diag = ((x + y) % 4) == 0
            c = paper_accent if diag else paper_base
            n = hnoise(x, y, seed) / 255.0
            fac = 0.96 + (n - 0.5) * 0.06
            if y <= 1:
                fac *= 0.56  # Sombra de contacto (AO) bajo la tapa
            elif y == 2:
                fac *= 0.78
            elif y == 15:
                fac *= 0.76
            if x in (0, 15):
                fac *= 0.88
            px[x, y] = shade(c, fac)

    # (1,0) Papel superior de tapa (más luminoso)
    ox = 16
    for y in range(16):
        for x in range(16):
            diag = ((x + y) % 4) == 0
            c = paper_accent if diag else paper_base
            fac = 1.08
            if x in (0, 15) or y in (0, 15):
                fac = 0.84
            px[ox + x, y] = shade(c, fac)

    # (2,0) Lateral de tapa con borde inferior sombreado
    ox = 32
    for y in range(16):
        for x in range(16):
            fac = 1.04 if y <= 3 else (0.76 if y >= 14 else 0.96)
            px[ox + x, y] = shade(paper_base, fac)

    # (3,0) Cinta en relieve: borde oscuro + centro brillante especular
    ox = 48
    for y in range(16):
        for x in range(16):
            if x in (0, 1, 14, 15):
                px[ox + x, y] = (*rib_edge, 255)
            elif 6 <= x <= 9:
                px[ox + x, y] = (*rib_hi, 255)
            else:
                px[ox + x, y] = (*rib_mid, 255)

    # (0,1) Lazo del moño con pliegue sombreado suave
    ox, oy = 0, 16
    for y in range(16):
        for x in range(16):
            d = abs(y - 7.5) / 7.5
            fac = 1.14 - d * 0.34
            if x in (0, 15):
                fac *= 0.74
            px[ox + x, oy + y] = shade(rib_mid, fac)

    # (1,1) Etiqueta de regalo crema con marco temático y texto simulado
    ox, oy = 16, 16
    for y in range(16):
        for x in range(16):
            if x in (0, 15) or y in (0, 15):
                px[ox + x, oy + y] = (*tag_border, 255)
            elif x in (1, 14) or y in (1, 14):
                px[ox + x, oy + y] = (242, 234, 210, 255)
            else:
                px[ox + x, oy + y] = (252, 247, 230, 255)
    px[ox + 3, oy + 3] = (*rib_edge, 255)
    for lx in range(6, 13):
        if lx % 3 != 0:
            px[ox + lx, oy + 5] = (92, 62, 48, 255)
    for lx in range(3, 13):
        if lx != 8:
            px[ox + lx, oy + 9] = (*tag_border, 255)
    for lx in range(4, 11):
        px[ox + lx, oy + 12] = (92, 62, 48, 255)

    dst.parent.mkdir(parents=True, exist_ok=True)
    img.save(dst, format="PNG", optimize=True)
    return dst


def generate_christmas_gift() -> Tuple[dict, Dict[str, Path]]:
    body_uv = tile_uv_faces(north=(0, 0), south=(0, 0), east=(0, 0), west=(0, 0), up=(1, 0), down=(0, 0))
    lid_uv = tile_uv_faces(north=(2, 0), south=(2, 0), east=(2, 0), west=(2, 0), up=(1, 0), down=(0, 0))
    ribbon_uv = tile_uv_all(3, 0)
    bow_uv = tile_uv_all(0, 1)
    tag_uv = tile_uv_all(1, 1)

    cubes = [
        # Base cúbica 12x9.6x12
        make_cube([-6.0, 0.0, -6.0], [12.0, 9.6, 12.0], body_uv),
        # Tapa sobresaliendo 13.2x3.2x13.2
        make_cube([-6.6, 9.4, -6.6], [13.2, 3.2, 13.2], lid_uv),
        # Cintas 3D en relieve (+0.3 sobre cuerpo y tapa)
        make_cube([-1.4, 0.0, -6.3], [2.8, 9.5, 12.6], ribbon_uv),
        make_cube([-6.3, 0.0, -1.4], [12.6, 9.5, 2.8], ribbon_uv),
        make_cube([-1.5, 9.4, -6.95], [3.0, 3.45, 13.9], ribbon_uv),
        make_cube([-6.95, 9.4, -1.5], [13.9, 3.45, 3.0], ribbon_uv),
        # Moño 3D volumétrico de 4 lazos inclinados + nudo central
        make_cube([-1.6, 12.8, -1.6], [3.2, 2.3, 3.2], bow_uv),
        make_cube([-5.2, 13.2, -1.35], [3.9, 2.6, 2.7], bow_uv, rotation=[0, 0, 22], pivot=[-1.3, 13.8, 0.0]),
        make_cube([1.3, 13.2, -1.35], [3.9, 2.6, 2.7], bow_uv, rotation=[0, 0, -22], pivot=[1.3, 13.8, 0.0]),
        make_cube([-1.35, 13.2, -5.2], [2.7, 2.6, 3.9], bow_uv, rotation=[-22, 0, 0], pivot=[0.0, 13.8, -1.3]),
        make_cube([-1.35, 13.2, 1.3], [2.7, 2.6, 3.9], bow_uv, rotation=[22, 0, 0], pivot=[0.0, 13.8, 1.3]),
        # Etiqueta de regalo inclinada en la tapa
        make_cube([2.2, 12.7, -5.5], [3.5, 0.45, 2.5], tag_uv, rotation=[6, -24, 4], pivot=[3.9, 12.9, -4.2]),
    ]

    geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.fcx_christmas_gift",
                    "texture_width": 64,
                    "texture_height": 64,
                    "visible_bounds_width": 2.2,
                    "visible_bounds_height": 2.2,
                    "visible_bounds_offset": [0, 0.85, 0],
                },
                "bones": [{"name": "body", "pivot": [0, 0, 0], "cubes": cubes}],
            }
        ],
    }
    write_json(RP_ROOT / "models" / "entity" / "fcx_christmas_gift.geo.json", geo)

    tex_dir = RP_ROOT / "textures" / "entity" / "fcx"
    variants = {
        "red": make_gift_texture_polished(
            (196, 26, 36), (222, 42, 50), (176, 122, 18), (246, 200, 52), (255, 240, 140),
            (184, 30, 38), tex_dir / "christmas_gift_red.png", seed=201
        ),
        "green": make_gift_texture_polished(
            (30, 122, 48), (46, 148, 64), (150, 20, 28), (218, 36, 46), (255, 118, 122),
            (30, 110, 44), tex_dir / "christmas_gift_green.png", seed=202
        ),
        "ice": make_gift_texture_polished(
            (74, 158, 214), (110, 194, 240), (138, 196, 224), (226, 246, 255), (255, 255, 255),
            (62, 134, 188), tex_dir / "christmas_gift_ice.png", seed=203
        ),
    }

    animation = {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_christmas_gift.float_spin": {
                "loop": True,
                "bones": {
                    "body": {
                        "position": [0, "math.sin(query.life_time * 180) * 1.5 + 1.5", 0],
                        "rotation": [0, "query.life_time * 36", 0],
                    }
                },
            }
        },
    }
    write_json(RP_ROOT / "animations" / "fcx_christmas_gift.animation.json", animation)

    render_controller = {
        "format_version": "1.8.0",
        "render_controllers": {
            "controller.render.fcx_christmas_gift": {
                "arrays": {"textures": {"Array.skins": ["Texture.red", "Texture.green", "Texture.ice"]}},
                "geometry": "Geometry.default",
                "materials": [{"*": "Material.default"}],
                "textures": ["Array.skins[query.variant]"],
            }
        },
    }
    write_json(RP_ROOT / "render_controllers" / "fcx_christmas_gift.render_controllers.json", render_controller)

    entity_client = {
        "format_version": "1.10.0",
        "minecraft:client_entity": {
            "description": {
                "identifier": "fcx:christmas_gift",
                "materials": {"default": "entity_alphatest"},
                "textures": {
                    "red": "textures/entity/fcx/christmas_gift_red",
                    "green": "textures/entity/fcx/christmas_gift_green",
                    "ice": "textures/entity/fcx/christmas_gift_ice",
                },
                "geometry": {"default": "geometry.fcx_christmas_gift"},
                "animations": {"float_spin": "animation.fcx_christmas_gift.float_spin"},
                "scripts": {"animate": ["float_spin"]},
                "render_controllers": ["controller.render.fcx_christmas_gift"],
                "spawn_egg": {"base_color": "#D41E28", "overlay_color": "#FACC34"},
            }
        },
    }
    write_json(RP_ROOT / "entity" / "fcx_christmas_gift.entity.json", entity_client)
    return geo, variants


# ==============================================================================
# D. Entidad 3D: NPC Santa Claus (fcx:santa_npc) — 128x128 per-face UV (6B quality)
# ==============================================================================
def generate_santa_npc() -> Tuple[dict, Path]:
    # Atlas 128x128 dividido en 8x8 tiles de 16x16
    img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    px = img.load()

    # (0,0) Cara frontal de Santa (16x16 alta nitidez: cejas tupidas, ojos alegres, mejillas rosadas)
    for y in range(16):
        for x in range(16):
            n = hnoise(x, y, 301) / 255.0
            skin = shade((242, 198, 168), 0.98 + (n - 0.5) * 0.05)
            px[x, y] = skin
    # Sombra suave bajo el gorro
    for x in range(16):
        px[x, 0] = shade((210, 160, 130), 0.92)
        px[x, 1] = shade((228, 178, 148), 0.95)
    # Cabello blanco en patillas
    for y in range(16):
        for x in (0, 1, 14, 15):
            px[x, y] = shade((238, 242, 250), 0.95 + (hnoise(x, y, 302) / 255.0 - 0.5) * 0.08)
    # Cejas blancas esponjosas
    for x in (3, 4, 5, 6, 9, 10, 11, 12):
        px[x, 4] = (252, 252, 255, 255)
        px[x, 5] = (232, 236, 244, 255)
    # Ojos azules amigables con brillo especular
    for ox_eye in (4, 10):
        px[ox_eye, 6] = (250, 252, 255, 255)
        px[ox_eye + 1, 6] = (34, 62, 118, 255)
        px[ox_eye, 7] = (34, 62, 118, 255)
        px[ox_eye + 1, 7] = (24, 42, 86, 255)
    # Mejillas rosadas cálidas
    for cy in (8, 9):
        for cx in (2, 3, 12, 13):
            px[cx, cy] = (244, 148, 144, 255)
    # Base de barba en parte inferior de la cara
    for y in range(11, 16):
        for x in range(16):
            px[x, y] = shade((242, 245, 252), 0.95 - (y - 11) * 0.03)

    # (1,0) Lateral/trasera de la cabeza (cabello blanco mullido + oreja sutil)
    paint_fur_tile(px, 16, 0, 16, seed=303, ao_bottom=True)

    # (2,0) Pelaje blanco mullido (barba 3D, bigote, banda de gorro, puños)
    paint_fur_tile(px, 32, 0, 16, seed=304, ao_bottom=True)

    # (3,0) Nariz rosada 3D
    for y in range(16):
        for x in range(16):
            d = math.hypot((x - 7.5) / 7.5, (y - 7.5) / 7.5)
            fac = max(0.75, 1.12 - d * 0.30)
            px[48 + x, y] = shade((234, 126, 122), fac)

    # (4,0) Terciopelo rojo del abrigo/gorro
    paint_velvet_tile(px, 64, 0, (198, 26, 36), 16, seed=305, ao_bottom=True)

    # (5,0) Terciopelo rojo brillante (copa gorro)
    paint_velvet_tile(px, 80, 0, (224, 38, 48), 16, seed=306, ao_bottom=False)

    # (6,0) Torso frontal: abrigo rojo con solapa central blanca + botones dorados + ribete inferior
    paint_velvet_tile(px, 96, 0, (198, 26, 36), 16, seed=307, ao_bottom=False)
    for y in range(16):
        for x in range(6, 10):
            n = hnoise(x, y, 308) / 255.0
            fac = 0.98 + (n - 0.5) * 0.08
            if x in (6, 9):
                fac *= 0.88
            px[96 + x, y] = shade((244, 247, 254), fac)
    for by in (3, 7):
        px[96 + 7, by] = (252, 212, 68, 255)
        px[96 + 8, by] = (224, 174, 34, 255)
    # Ribete blanco inferior del abrigo
    for y in (13, 14, 15):
        for x in range(16):
            px[96 + x, y] = shade((242, 246, 252), 0.96 if y < 15 else 0.80)

    # (7,0) Torso espalda/lados: abrigo rojo con ribete blanco inferior
    paint_velvet_tile(px, 112, 0, (194, 24, 34), 16, seed=309, ao_bottom=False)
    for y in (13, 14, 15):
        for x in range(16):
            px[112 + x, y] = shade((240, 244, 250), 0.94 if y < 15 else 0.78)

    # (0,1) Cinturón de cuero negro con brillo sutil
    for y in range(16):
        for x in range(16):
            n = hnoise(x, y, 310) / 255.0
            fac = 1.15 if y in (2, 3) else (0.78 if y in (0, 15) else 0.96)
            px[x, 16 + y] = shade((36, 34, 42), fac + (n - 0.5) * 0.08)

    # (1,1) Hebilla dorada brillante 3D
    for y in range(16):
        for x in range(16):
            border = x <= 2 or x >= 13 or y <= 2 or y >= 13
            if border:
                fac = 1.12 if y <= 3 else (0.78 if y >= 13 else 0.98)
                px[16 + x, 16 + y] = shade((248, 202, 52), fac)
            else:
                px[16 + x, 16 + y] = (34, 32, 40, 255)

    # (2,1) Guante / manopla oscura cálida
    for y in range(16):
        for x in range(16):
            n = hnoise(x, y, 311) / 255.0
            px[32 + x, 16 + y] = shade((58, 42, 36), 0.96 + (n - 0.5) * 0.10)

    # (3,1) Pantalón rojo oscuro + bota de cuero con ribete
    for y in range(16):
        for x in range(16):
            n = hnoise(x, y, 312) / 255.0
            if y < 8:
                px[48 + x, 16 + y] = shade((154, 20, 28), 0.96 + (n - 0.5) * 0.08)
            elif y < 10:
                px[48 + x, 16 + y] = shade((234, 238, 246), 0.94)
            else:
                fac = 1.05 if y == 10 else (0.76 if y >= 14 else 0.94)
                px[48 + x, 16 + y] = shade((52, 38, 30), fac + (n - 0.5) * 0.08)

    # (4,1) Saco de arpillera tejido (con costura y sombras orgánicas)
    for y in range(16):
        for x in range(16):
            weave = 1.06 if (x % 2 == 0) ^ (y % 2 == 0) else 0.94
            n = hnoise(x, y, 313) / 255.0
            fac = weave * (0.98 - (y / 15.0) * 0.16) + (n - 0.5) * 0.08
            if x in (0, 15) or y == 15:
                fac *= 0.80
            px[64 + x, 16 + y] = shade((154, 108, 62), fac)

    # (5,1) Cuerda dorada del saco
    for y in range(16):
        for x in range(16):
            stripe = ((x + y) % 3) == 0
            px[80 + x, 16 + y] = shade((234, 188, 66), 1.08 if stripe else 0.86)

    # (6,1) Regalo asomándose del saco (verde con cinta roja/dorada)
    for y in range(16):
        for x in range(16):
            if 6 <= x <= 9 or 6 <= y <= 9:
                px[96 + x, 16 + y] = (244, 198, 52, 255)
            else:
                px[96 + x, 16 + y] = shade((36, 138, 56), 0.96 if y < 13 else 0.78)

    # (7,1) Bastón de caramelo asomándose del saco
    for y in range(16):
        for x in range(16):
            stripe = ((x + y) // 3) % 2 == 0
            px[112 + x, 16 + y] = (232, 36, 46, 255) if stripe else (250, 250, 255, 255)

    tex_path = RP_ROOT / "textures" / "entity" / "fcx" / "santa_npc.png"
    tex_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(tex_path, format="PNG", optimize=True)

    head_uv = tile_uv_faces(north=(0, 0), south=(1, 0), east=(1, 0), west=(1, 0), up=(1, 0), down=(2, 0))
    fur_uv = tile_uv_all(2, 0)
    nose_uv = tile_uv_all(3, 0)
    velvet_uv = tile_uv_all(4, 0)
    hat_tip_uv = tile_uv_all(5, 0)
    torso_uv = tile_uv_faces(north=(6, 0), south=(7, 0), east=(7, 0), west=(7, 0), up=(2, 0), down=(4, 0))
    belt_uv = tile_uv_all(0, 1)
    buckle_uv = tile_uv_all(1, 1)
    glove_uv = tile_uv_all(2, 1)
    leg_uv = tile_uv_all(3, 1)
    sack_uv = tile_uv_all(4, 1)
    rope_uv = tile_uv_all(5, 1)
    mini_gift_uv = tile_uv_all(6, 1)
    cane_uv = tile_uv_all(7, 1)

    geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.fcx_santa_npc",
                    "texture_width": 128,
                    "texture_height": 128,
                    "visible_bounds_width": 2.4,
                    "visible_bounds_height": 3.2,
                    "visible_bounds_offset": [0, 1.5, 0],
                },
                "bones": [
                    {
                        "name": "body",
                        "pivot": [0, 24, 0],
                        "cubes": [
                            # Torso con abrigo rojo y ribete blanco
                            make_cube([-4.2, 11.8, -2.3], [8.4, 12.2, 4.6], torso_uv),
                            # Cinturón 3D en relieve
                            make_cube([-4.55, 14.3, -2.65], [9.1, 2.0, 5.3], belt_uv),
                            # Hebilla dorada 3D al frente
                            make_cube([-1.35, 14.05, -2.95], [2.7, 2.5, 0.7], buckle_uv),
                            # Cuello blanco esponjoso
                            make_cube([-4.35, 22.8, -2.5], [8.7, 1.4, 5.0], fur_uv),
                            # Saco de regalos 3D en espalda (cuerpo + boca + cuerda + regalos asomándose)
                            make_cube([-3.8, 12.6, 2.2], [7.6, 8.8, 5.2], sack_uv, rotation=[4, 0, 0], pivot=[0, 17, 4.5]),
                            make_cube([-2.3, 21.0, 2.8], [4.6, 1.3, 4.0], rope_uv),
                            make_cube([-2.8, 22.1, 2.6], [5.6, 2.0, 4.4], sack_uv),
                            # Regalo mini y bastón asomándose del saco
                            make_cube([-2.1, 23.4, 3.2], [2.4, 2.4, 2.4], mini_gift_uv, rotation=[8, 18, -10], pivot=[-0.9, 24.4, 4.4]),
                            make_cube([0.8, 23.2, 3.8], [0.9, 3.4, 0.9], cane_uv, rotation=[-10, 0, 14], pivot=[1.2, 23.5, 4.2]),
                        ],
                    },
                    {
                        "name": "head",
                        "parent": "body",
                        "pivot": [0, 24, 0],
                        "cubes": [
                            # Cabeza base
                            make_cube([-4.0, 24.0, -4.0], [8.0, 8.0, 8.0], head_uv),
                            # Nariz rosada 3D
                            make_cube([-0.8, 26.8, -4.75], [1.6, 1.4, 1.0], nose_uv),
                            # Bigote 3D en 2 alas ligeramente inclinadas
                            make_cube([-3.3, 25.5, -5.05], [3.4, 1.5, 1.2], fur_uv, rotation=[0, 0, -10], pivot=[0, 26.2, -4.5]),
                            make_cube([-0.1, 25.5, -5.05], [3.4, 1.5, 1.2], fur_uv, rotation=[0, 0, 10], pivot=[0, 26.2, -4.5]),
                            # Barba 3D esculpida en 2 niveles
                            make_cube([-3.9, 21.8, -4.7], [7.8, 4.4, 1.8], fur_uv),
                            make_cube([-2.8, 19.6, -4.5], [5.6, 2.6, 1.6], fur_uv, rotation=[-6, 0, 0], pivot=[0, 21.8, -4.0]),
                            # Gorro de Santa 3D mullido (banda + 3 niveles curvos + pompón)
                            make_cube([-4.7, 30.8, -4.7], [9.4, 2.2, 9.4], fur_uv),
                            make_cube([-3.8, 32.8, -3.8], [7.6, 2.6, 7.6], velvet_uv, rotation=[-5, 0, 2], pivot=[0, 32.8, 0]),
                            make_cube([-2.8, 35.0, -2.3], [5.6, 2.5, 5.6], hat_tip_uv, rotation=[-18, 0, 8], pivot=[0, 35.0, 0.5]),
                            make_cube([-1.6, 36.8, -0.1], [3.4, 2.4, 3.4], hat_tip_uv, rotation=[-38, 0, 15], pivot=[0.2, 36.8, 1.6]),
                            make_cube([-0.4, 36.7, 2.5], [2.4, 2.4, 2.4], fur_uv),
                        ],
                    },
                    {
                        "name": "rightArm",
                        "parent": "body",
                        "pivot": [-5.2, 22, 0],
                        "cubes": [
                            make_cube([-8.2, 13.8, -2.0], [4.0, 10.2, 4.0], velvet_uv),
                            make_cube([-8.55, 13.0, -2.35], [4.7, 1.6, 4.7], fur_uv),
                            make_cube([-8.0, 11.4, -1.8], [3.6, 2.0, 3.6], glove_uv),
                        ],
                    },
                    {
                        "name": "leftArm",
                        "parent": "body",
                        "pivot": [5.2, 22, 0],
                        "cubes": [
                            make_cube([4.2, 13.8, -2.0], [4.0, 10.2, 4.0], velvet_uv),
                            make_cube([3.85, 13.0, -2.35], [4.7, 1.6, 4.7], fur_uv),
                            make_cube([4.4, 11.4, -1.8], [3.6, 2.0, 3.6], glove_uv),
                        ],
                    },
                    {
                        "name": "rightLeg",
                        "pivot": [-1.9, 12, 0],
                        "cubes": [
                            make_cube([-3.9, 0.0, -2.0], [4.0, 12.0, 4.0], leg_uv),
                        ],
                    },
                    {
                        "name": "leftLeg",
                        "pivot": [1.9, 12, 0],
                        "cubes": [
                            make_cube([-0.1, 0.0, -2.0], [4.0, 12.0, 4.0], leg_uv),
                        ],
                    },
                ],
            }
        ],
    }
    write_json(RP_ROOT / "models" / "entity" / "fcx_santa_npc.geo.json", geo)

    animation = {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_santa_npc.idle": {
                "loop": True,
                "bones": {
                    "body": {"position": [0, "math.sin(query.life_time * 90) * 0.25", 0]},
                    "rightArm": {"rotation": ["math.sin(query.life_time * 90) * 3.0", 0, "2.5 + math.cos(query.life_time * 90) * 1.5"]},
                    "leftArm": {"rotation": ["-math.sin(query.life_time * 90) * 3.0", 0, "-2.5 - math.cos(query.life_time * 90) * 1.5"]},
                },
            },
            "animation.fcx_santa_npc.look_at_target": {
                "loop": True,
                "bones": {
                    "head": {
                        "relative_to": {"rotation": "entity"},
                        "rotation": ["query.target_x_rotation", "query.target_y_rotation", 0],
                    }
                },
            },
        },
    }
    write_json(RP_ROOT / "animations" / "fcx_santa_npc.animation.json", animation)

    render_controller = {
        "format_version": "1.8.0",
        "render_controllers": {
            "controller.render.fcx_santa_npc": {
                "geometry": "Geometry.default",
                "materials": [{"*": "Material.default"}],
                "textures": ["Texture.default"],
            }
        },
    }
    write_json(RP_ROOT / "render_controllers" / "fcx_santa_npc.render_controllers.json", render_controller)

    entity_client = {
        "format_version": "1.10.0",
        "minecraft:client_entity": {
            "description": {
                "identifier": "fcx:santa_npc",
                "materials": {"default": "entity_alphatest"},
                "textures": {"default": "textures/entity/fcx/santa_npc"},
                "geometry": {"default": "geometry.fcx_santa_npc"},
                "animations": {
                    "idle": "animation.fcx_santa_npc.idle",
                    "look_at_target": "animation.fcx_santa_npc.look_at_target",
                },
                "scripts": {"animate": ["idle", "look_at_target"]},
                "render_controllers": ["controller.render.fcx_santa_npc"],
                "spawn_egg": {"base_color": "#C81E28", "overlay_color": "#F8F8FC"},
            }
        },
    }
    write_json(RP_ROOT / "entity" / "fcx_santa_npc.entity.json", entity_client)
    return geo, tex_path


# ==============================================================================
# E. Traducciones completas del RP y BP (UTF-8 sin BOM, claves duales)
# ==============================================================================
def generate_translations() -> None:
    es_lang = (
        "item.fcx:candy_cane=Bastón de Caramelo\n"
        "item.fcx:candy_cane.name=Bastón de Caramelo\n"
        "item.fcx:christmas_cookie=Galleta Navideña\n"
        "item.fcx:christmas_cookie.name=Galleta Navideña\n"
        "item.fcx:santa_hat=Gorro de Santa\n"
        "item.fcx:santa_hat.name=Gorro de Santa\n"
        "item.fcx:christmas_gift_item=Caja de Regalo Sorpresa\n"
        "item.fcx:christmas_gift_item.name=Caja de Regalo Sorpresa\n"
        "tile.fcx:christmas_tree.name=Árbol de Navidad 3D\n"
        "tile.fcx:christmas_lights.name=Luces Navideñas 3D\n"
        "tile.fcx:christmas_wreath.name=Corona Navideña 3D\n"
        "tile.fcx:christmas_stocking.name=Bota Navideña 3D\n"
        "tile.fcx:gift_decor_block.name=Regalo Decorativo 3D\n"
        "entity.fcx:christmas_gift.name=Caja de Regalo Navideña\n"
        "entity.fcx:santa_npc.name=Santa Claus\n"
        "entity.fcx:frost_golem_boss.name=Rey de la Escarcha\n"
    )
    en_lang = (
        "item.fcx:candy_cane=Candy Cane\n"
        "item.fcx:candy_cane.name=Candy Cane\n"
        "item.fcx:christmas_cookie=Christmas Cookie\n"
        "item.fcx:christmas_cookie.name=Christmas Cookie\n"
        "item.fcx:santa_hat=Santa Hat\n"
        "item.fcx:santa_hat.name=Santa Hat\n"
        "item.fcx:christmas_gift_item=Surprise Christmas Gift\n"
        "item.fcx:christmas_gift_item.name=Surprise Christmas Gift\n"
        "tile.fcx:christmas_tree.name=3D Christmas Tree\n"
        "tile.fcx:christmas_lights.name=3D Christmas Lights\n"
        "tile.fcx:christmas_wreath.name=3D Christmas Wreath\n"
        "tile.fcx:christmas_stocking.name=3D Christmas Stocking\n"
        "tile.fcx:gift_decor_block.name=3D Decorative Gift\n"
        "entity.fcx:christmas_gift.name=Christmas Gift Box\n"
        "entity.fcx:santa_npc.name=Santa Claus\n"
        "entity.fcx:frost_golem_boss.name=Frost King\n"
    )
    for base in (RP_ROOT, ROOT / "behavior_packs" / "christmas_event_addon"):
        texts_dir = base / "texts"
        write_json(texts_dir / "languages.json", ["es_MX", "es_ES", "en_US"])
        write_text(texts_dir / "es_MX.lang", es_lang)
        write_text(texts_dir / "es_ES.lang", es_lang)
        write_text(texts_dir / "en_US.lang", en_lang)


# ==============================================================================
# F. Preview visual de los assets (docs/christmas_assets_3d_preview.png)
# ==============================================================================
def geo_summary(geo: dict) -> str:
    entry = geo["minecraft:geometry"][0]
    desc = entry["description"]
    bones = entry["bones"]
    cubes = sum(len(b.get("cubes", [])) for b in bones)
    return f"{desc['identifier']} ({desc['texture_width']}x{desc['texture_height']}): {len(bones)} bones, {cubes} cubes"


def build_preview(
    items: Dict[str, Path],
    hat_geo: dict,
    hat_tex: Path,
    gift_geo: dict,
    gift_textures: Dict[str, Path],
    santa_geo: dict,
    santa_tex: Path,
) -> None:
    sheet = Image.new("RGBA", (920, 620), (18, 24, 36, 255))
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default()
    draw.text((16, 14), "FCX Navidad (v1.1.1 Polished) - Assets 3D Hero e Items Pixel-Art", fill=(248, 248, 252, 255), font=font)

    def draw_card(x: int, y: int, w: int, h: int, title: str, img_path: Path, scale: int) -> None:
        draw.rectangle([x, y, x + w, y + h], fill=(30, 38, 54, 255), outline=(74, 90, 118, 255))
        bx, by, bw, bh = x + 8, y + 8, w - 16, h - 32
        for cy in range(by, by + bh, 8):
            for cx in range(bx, bx + bw, 8):
                chk = (44, 52, 68, 255) if ((cx // 8 + cy // 8) % 2 == 0) else (36, 44, 58, 255)
                draw.rectangle([cx, cy, min(cx + 8, bx + bw), min(cy + 8, by + bh)], fill=chk)
        with Image.open(img_path) as im:
            rgba = im.convert("RGBA")
            nw = min(bw, rgba.width * scale)
            nh = min(bh, rgba.height * scale)
            aspect = min(nw / rgba.width, nh / rgba.height)
            rw, rh = max(1, int(rgba.width * aspect)), max(1, int(rgba.height * aspect))
            resized = rgba.resize((rw, rh), Image.Resampling.NEAREST)
            sheet.alpha_composite(resized, (bx + (bw - rw) // 2, by + (bh - rh) // 2))
        draw.text((x + 8, y + h - 20), title, fill=(232, 240, 248, 255), font=font)

    item_list = [
        ("fcx_candy_cane (16x16 x8)", items["fcx_candy_cane"]),
        ("fcx_christmas_cookie (16x16 x8)", items["fcx_christmas_cookie"]),
        ("fcx_santa_hat_icon (16x16 x8)", items["fcx_santa_hat_icon"]),
        ("fcx_christmas_gift_icon (16x16 x8)", items["fcx_christmas_gift_icon"]),
    ]
    for idx, (label, path) in enumerate(item_list):
        draw_card(16 + idx * 224, 44, 212, 168, label, path, scale=8)

    draw_card(16, 228, 212, 180, "gift_red (64x64)", gift_textures["red"], scale=2)
    draw_card(240, 228, 212, 180, "gift_green (64x64)", gift_textures["green"], scale=2)
    draw_card(464, 228, 212, 180, "gift_ice (64x64)", gift_textures["ice"], scale=2)
    draw_card(688, 228, 216, 180, "santa_hat (64x64)", hat_tex, scale=2)

    draw_card(16, 424, 212, 180, "santa_npc (128x128)", santa_tex, scale=1)
    sx, sy, sw, sh = 240, 424, 664, 180
    draw.rectangle([sx, sy, sx + sw, sy + sh], fill=(26, 34, 48, 255), outline=(74, 90, 118, 255))
    draw.text((sx + 14, sy + 14), "Resumen de Geometrias 3D (.geo.json - format_version 1.12.0):", fill=(252, 208, 52, 255), font=font)
    lines = [
        f"- {geo_summary(hat_geo)}",
        f"- {geo_summary(gift_geo)}",
        f"- {geo_summary(santa_geo)}",
        "",
        "Attachable: attachables/fcx_santa_hat.attachable.json (slot.armor.head)",
        "Entidades cliente: entity/fcx_christmas_gift.entity.json, entity/fcx_santa_npc.entity.json",
        "Render controllers: Array.skins[query.variant] (0=red, 1=green, 2=ice) + Santa NPC",
        "Traducciones RP+BP: texts/languages.json (es_MX, es_ES, en_US)",
    ]
    for i, line in enumerate(lines):
        draw.text((sx + 14, sy + 40 + i * 16), line, fill=(224, 232, 244, 255), font=font)

    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(PREVIEW_PATH, format="PNG", optimize=True)


def main() -> int:
    items = generate_items()
    hat_geo, hat_tex = generate_santa_hat()
    gift_geo, gift_textures = generate_christmas_gift()
    santa_geo, santa_tex = generate_santa_npc()
    generate_translations()
    build_preview(items, hat_geo, hat_tex, gift_geo, gift_textures, santa_geo, santa_tex)
    print("OK: Assets 3D hero (6A-Polish/6B), items, attachables, entidades y traducciones generados.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
