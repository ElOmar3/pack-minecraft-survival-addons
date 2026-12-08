#!/usr/bin/env python3
"""
Generador reproducible de Assets 3D Hero, Ítems Pixel-Art, Attachables, Entidades Cliente,
Animaciones, Render Controllers y Traducciones para Fase 5B (resource_packs/christmas_event_rp).

Genera:
- 4 ítems 16x16 RGBA en textures/items/ + textures/item_texture.json
- Modelo 3D + Textura + Attachable: Gorro de Santa equipable (fcx:santa_hat)
- Entidad 3D + 3 variantes de textura + Animación + Render Controller: Caja de Regalo (fcx:christmas_gift)
- Entidad 3D + Textura + Animación idle + Render Controller: NPC Santa Claus (fcx:santa_npc)
- Traducciones RP: texts/languages.json, es_MX.lang, es_ES.lang, en_US.lang
- Hoja de inspección visual (fuera del commit): docs/christmas_assets_3d_preview.png

Uso:
  python tools/generate-christmas-hero-assets.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Dict, List, Tuple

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
# Paleta pixel-art navideña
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

ICE_HI = (194, 240, 255, 255)
ICE_MID = (118, 202, 242, 255)
ICE_DARK = (66, 152, 206, 255)
CYAN_HI = (224, 252, 255, 255)

GOLD_HI = (255, 244, 156, 255)
GOLD_MID = (250, 204, 52, 255)
GOLD_DARK = (198, 142, 20, 255)

COOKIE_HI = (224, 166, 102, 255)
COOKIE_MID = (192, 128, 66, 255)
COOKIE_DARK = (142, 86, 38, 255)
COOKIE_EDGE = (98, 56, 24, 255)

SKIN_HI = (252, 214, 186, 255)
SKIN_MID = (238, 190, 158, 255)
SKIN_CHEEK = (242, 136, 132, 255)
SKIN_SHADE = (206, 156, 126, 255)

BELT_BLACK = (34, 34, 42, 255)
BELT_SHADE = (20, 20, 26, 255)
BOOT_DARK = (46, 34, 28, 255)
BOOT_MID = (68, 50, 40, 255)

SACK_HI = (184, 134, 82, 255)
SACK_MID = (148, 102, 58, 255)
SACK_DARK = (108, 72, 38, 255)
ROPE_GOLD = (226, 184, 78, 255)


def write_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def write_text(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")


def draw_grid_16(rows: List[str], palette: Dict[str, RGBA]) -> Image.Image:
    assert len(rows) == 16 and all(len(r) == 16 for r in rows), "Se espera una grilla 16x16"
    img = Image.new("RGBA", (16, 16), T)
    px = img.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            px[x, y] = palette[ch]
    return img


# ==============================================================================
# Utilidad de mapeo UV de caja estándar de Bedrock (format_version 1.12.0)
# ==============================================================================
def box_uv_faces(u: int, v: int, dx: int, dy: int, dz: int) -> Dict[str, Tuple[int, int, int, int]]:
    """Devuelve rectángulos (x0, y0, x1, y1) de las 6 caras de un cubo en UV de Bedrock."""
    return {
        "top": (u + dz, v, u + dz + dx, v + dz),
        "bottom": (u + dz + dx, v, u + dz + 2 * dx, v + dz),
        "right": (u, v + dz, u + dz, v + dz + dy),
        "front": (u + dz, v + dz, u + dz + dx, v + dz + dy),
        "left": (u + dz + dx, v + dz, u + 2 * dz + dx, v + dz + dy),
        "back": (u + 2 * dz + dx, v + dz, u + 2 * (dz + dx), v + dz + dy),
    }


def fill_rect(img: Image.Image, rect: Tuple[int, int, int, int], color_fn) -> None:
    px = img.load()
    x0, y0, x1, y1 = rect
    for y in range(y0, y1):
        for x in range(x0, x1):
            px[x, y] = color_fn(x, y, x - x0, y - y0, x1 - x0, y1 - y0)


def paint_box(img: Image.Image, u: int, v: int, dx: int, dy: int, dz: int, color_fn) -> None:
    faces = box_uv_faces(u, v, dx, dy, dz)
    for face_name, rect in faces.items():
        fill_rect(img, rect, lambda x, y, lx, ly, w, h, fn=face_name: color_fn(fn, x, y, lx, ly, w, h))


# ==============================================================================
# A. 4 Ítems pixel-art 16x16 + textures/item_texture.json
# ==============================================================================
def generate_items() -> Dict[str, Path]:
    items_dir = RP_ROOT / "textures" / "items"
    items_dir.mkdir(parents=True, exist_ok=True)
    out: Dict[str, Path] = {}

    # 1. fcx_candy_cane.png — Bastón de caramelo clásico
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
    candy_pal = {
        ".": T,
        "O": OUTLINE,
        "R": RED_MID,
        "H": RED_HI,
        "W": WHITE_HI,
    }
    p_candy = items_dir / "fcx_candy_cane.png"
    draw_grid_16(candy_rows, candy_pal).save(p_candy, format="PNG", optimize=True)
    out["fcx_candy_cane"] = p_candy

    # 2. fcx_christmas_cookie.png — Galleta navideña con glaseado rojo/verde y chispas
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

    # 3. fcx_santa_hat_icon.png — Ícono de Gorro de Santa esponjoso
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
    hat_pal = {
        ".": T,
        "O": OUTLINE,
        "H": RED_HI,
        "R": RED_MID,
        "D": RED_DARK,
        "W": WHITE_HI,
        "S": WHITE_SHADE,
    }
    p_hat = items_dir / "fcx_santa_hat_icon.png"
    draw_grid_16(hat_rows, hat_pal).save(p_hat, format="PNG", optimize=True)
    out["fcx_santa_hat_icon"] = p_hat

    # 4. fcx_christmas_gift_icon.png — Ícono de Caja de Regalo roja con lazo dorado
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
    gift_pal = {
        ".": T,
        "O": OUTLINE,
        "H": RED_HI,
        "R": RED_MID,
        "D": RED_DARK,
        "Y": GOLD_HI,
        "G": GOLD_MID,
    }
    p_gift = items_dir / "fcx_christmas_gift_icon.png"
    draw_grid_16(gift_rows, gift_pal).save(p_gift, format="PNG", optimize=True)
    out["fcx_christmas_gift_icon"] = p_gift

    # textures/item_texture.json
    item_texture = {
        "resource_pack_name": "christmas_event_rp",
        "texture_name": "atlas.items",
        "texture_data": {
            "fcx_candy_cane": {"textures": "textures/items/fcx_candy_cane"},
            "fcx_christmas_cookie": {"textures": "textures/items/fcx_christmas_cookie"},
            "fcx_santa_hat_icon": {"textures": "textures/items/fcx_santa_hat_icon"},
            "fcx_christmas_gift_icon": {"textures": "textures/items/fcx_christmas_gift_icon"},
        },
    }
    write_json(RP_ROOT / "textures" / "item_texture.json", item_texture)
    return out


# ==============================================================================
# B. Modelo 3D + Textura + Attachable: Gorro de Santa equipable (fcx:santa_hat)
# ==============================================================================
def generate_santa_hat() -> Tuple[dict, Path]:
    geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.fcx_santa_hat",
                    "texture_width": 64,
                    "texture_height": 32,
                    "visible_bounds_width": 2,
                    "visible_bounds_height": 2.5,
                    "visible_bounds_offset": [0, 1.5, 0],
                },
                "bones": [
                    {
                        "name": "head",
                        "pivot": [0, 24, 0],
                        "cubes": [
                            {
                                "origin": [-4.75, 29.8, -4.75],
                                "size": [9.5, 2.2, 9.5],
                                "uv": [0, 0],
                            },
                            {
                                "origin": [-4.0, 31.8, -4.0],
                                "size": [8, 3, 8],
                                "uv": [0, 11],
                            },
                            {
                                "origin": [-3.0, 34.4, -2.5],
                                "size": [6, 3, 6],
                                "pivot": [0, 34.4, 0],
                                "rotation": [-10, 0, 8],
                                "uv": [0, 22],
                            },
                            {
                                "origin": [-1.8, 36.8, -0.5],
                                "size": [4, 3, 4],
                                "pivot": [0.5, 36.8, 1.5],
                                "rotation": [-24, 0, 16],
                                "uv": [36, 0],
                            },
                            {
                                "origin": [0.3, 38.6, 2.2],
                                "size": [3, 3, 3],
                                "uv": [36, 11],
                            },
                        ],
                    }
                ],
            }
        ],
    }
    write_json(RP_ROOT / "models" / "entity" / "fcx_santa_hat.geo.json", geo)

    # Textura 64x32 con UVs exactos por cubo
    img = Image.new("RGBA", (64, 32), T)

    def white_fluff(face: str, x: int, y: int, lx: int, ly: int, w: int, h: int) -> RGBA:
        if face == "bottom" or ly == h - 1:
            return WHITE_SHADE if (x + y) % 2 == 0 else WHITE_MID
        return WHITE_HI if (x + y) % 2 == 0 else WHITE_MID

    def red_velvet(face: str, x: int, y: int, lx: int, ly: int, w: int, h: int) -> RGBA:
        if face == "top":
            return RED_HI if (x + y) % 2 == 0 else RED_MID
        if face == "bottom":
            return RED_DEEP
        if ly == 0:
            return RED_HI if lx % 2 == 0 else RED_MID
        if ly == h - 1:
            return RED_DARK
        return RED_MID if (x + y) % 2 == 0 else RED_DARK

    paint_box(img, 0, 0, 9, 2, 9, white_fluff)   # Banda blanca esponjosa
    paint_box(img, 0, 11, 8, 3, 8, red_velvet)   # Cono nivel 1
    paint_box(img, 0, 22, 6, 3, 6, red_velvet)   # Cono nivel 2
    paint_box(img, 36, 0, 4, 3, 4, red_velvet)   # Cono nivel 3
    paint_box(img, 36, 11, 3, 3, 3, white_fluff) # Pompón 3D

    tex_path = RP_ROOT / "textures" / "entity" / "fcx" / "santa_hat.png"
    tex_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(tex_path, format="PNG", optimize=True)

    # Attachable
    attachable = {
        "format_version": "1.10.0",
        "minecraft:attachable": {
            "description": {
                "identifier": "fcx:santa_hat",
                "materials": {
                    "default": "armor",
                    "enchanted": "armor_enchanted",
                },
                "textures": {
                    "default": "textures/entity/fcx/santa_hat",
                    "enchanted": "textures/misc/enchanted_item_glint",
                },
                "geometry": {
                    "default": "geometry.fcx_santa_hat",
                },
                "scripts": {
                    "parent_setup": "variable.helmet_layer_visible = 0.0;",
                },
                "render_controllers": ["controller.render.armor"],
            }
        },
    }
    write_json(RP_ROOT / "attachables" / "fcx_santa_hat.attachable.json", attachable)
    return geo, tex_path


# ==============================================================================
# C. Entidad 3D: Caja de Regalo para Airdrops (fcx:christmas_gift)
# ==============================================================================
def make_gift_texture(
    box_hi: RGBA,
    box_mid: RGBA,
    box_dark: RGBA,
    rib_hi: RGBA,
    rib_mid: RGBA,
    rib_dark: RGBA,
    dst: Path,
) -> Path:
    img = Image.new("RGBA", (64, 64), T)

    def gift_base(face: str, x: int, y: int, lx: int, ly: int, w: int, h: int) -> RGBA:
        cx = w // 2
        cy = h // 2
        on_v = lx in (cx - 1, cx)
        on_h = ly in (cy - 1, cy)
        if face in ("top", "bottom"):
            if on_v or on_h:
                return rib_hi if (on_v and on_h) else (rib_mid if (x + y) % 2 == 0 else rib_dark)
            return box_hi if (x + y) % 2 == 0 else box_mid
        # Laterales de la base: cinta vertical + franja horizontal sutil
        if on_v:
            return rib_hi if lx == cx - 1 and ly % 2 == 0 else (rib_mid if (x + y) % 2 == 0 else rib_dark)
        if ly == 0:
            return box_dark  # Sombra bajo la tapa
        if ly == h - 1:
            return box_dark
        if lx in (0, w - 1):
            return box_dark
        return box_hi if (x + y) % 4 == 0 else box_mid

    def gift_lid(face: str, x: int, y: int, lx: int, ly: int, w: int, h: int) -> RGBA:
        cx = w // 2
        cy = h // 2
        on_v = lx in (cx - 1, cx, cx + 1) if w % 2 == 1 else lx in (cx - 1, cx)
        on_h = ly in (cy - 1, cy, cy + 1) if h % 2 == 1 else ly in (cy - 1, cy)
        if face == "top":
            if lx in (cx - 1, cx) or ly in (cy - 1, cy):
                return rib_hi if (lx in (cx - 1, cx) and ly in (cy - 1, cy)) else (rib_mid if (x + y) % 2 == 0 else rib_dark)
            if lx in (0, w - 1) or ly in (0, h - 1):
                return box_dark
            return box_hi if (x + y) % 2 == 0 else box_mid
        if face == "bottom":
            return box_dark
        if lx in (cx - 1, cx):
            return rib_hi if ly == 0 else rib_mid
        if ly == h - 1:
            return box_dark
        return box_hi if ly == 0 else box_mid

    def bow_paint(face: str, x: int, y: int, lx: int, ly: int, w: int, h: int) -> RGBA:
        if face == "top" or ly == 0:
            return rib_hi if (x + y) % 2 == 0 else rib_mid
        return rib_mid if (x + y) % 2 == 0 else rib_dark

    paint_box(img, 0, 0, 12, 10, 12, gift_base)   # Base 12x10x12
    paint_box(img, 0, 22, 13, 3, 13, gift_lid)    # Tapa 13x3x13
    paint_box(img, 0, 38, 3, 2, 3, bow_paint)     # Nudo central
    paint_box(img, 14, 38, 4, 3, 2, bow_paint)    # Lazo izquierdo
    paint_box(img, 28, 38, 4, 3, 2, bow_paint)    # Lazo derecho
    paint_box(img, 0, 44, 2, 3, 4, bow_paint)     # Lazo frontal
    paint_box(img, 14, 44, 2, 3, 4, bow_paint)    # Lazo trasero

    dst.parent.mkdir(parents=True, exist_ok=True)
    img.save(dst, format="PNG", optimize=True)
    return dst


def generate_christmas_gift() -> Tuple[dict, Dict[str, Path]]:
    geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.fcx_christmas_gift",
                    "texture_width": 64,
                    "texture_height": 64,
                    "visible_bounds_width": 2,
                    "visible_bounds_height": 2,
                    "visible_bounds_offset": [0, 0.75, 0],
                },
                "bones": [
                    {
                        "name": "body",
                        "pivot": [0, 0, 0],
                        "cubes": [
                            {"origin": [-6, 0, -6], "size": [12, 10, 12], "uv": [0, 0]},
                            {"origin": [-6.5, 10, -6.5], "size": [13, 3, 13], "uv": [0, 22]},
                            {"origin": [-1.5, 13, -1.5], "size": [3, 2, 3], "uv": [0, 38]},
                            {
                                "origin": [-4.8, 13.4, -1],
                                "size": [4, 3, 2],
                                "pivot": [-1.2, 13.5, 0],
                                "rotation": [0, 0, 22],
                                "uv": [14, 38],
                            },
                            {
                                "origin": [0.8, 13.4, -1],
                                "size": [4, 3, 2],
                                "pivot": [1.2, 13.5, 0],
                                "rotation": [0, 0, -22],
                                "uv": [28, 38],
                            },
                            {
                                "origin": [-1, 13.2, -4.2],
                                "size": [2, 3, 4],
                                "pivot": [0, 13.5, -1],
                                "rotation": [-18, 0, 0],
                                "uv": [0, 44],
                            },
                            {
                                "origin": [-1, 13.2, 0.2],
                                "size": [2, 3, 4],
                                "pivot": [0, 13.5, 1],
                                "rotation": [18, 0, 0],
                                "uv": [14, 44],
                            },
                        ],
                    }
                ],
            }
        ],
    }
    write_json(RP_ROOT / "models" / "entity" / "fcx_christmas_gift.geo.json", geo)

    tex_dir = RP_ROOT / "textures" / "entity" / "fcx"
    variants = {
        "red": make_gift_texture(RED_HI, RED_MID, RED_DARK, GOLD_HI, GOLD_MID, GOLD_DARK, tex_dir / "christmas_gift_red.png"),
        "green": make_gift_texture(GREEN_HI, GREEN_MID, GREEN_DARK, RED_HI, RED_MID, GOLD_MID, tex_dir / "christmas_gift_green.png"),
        "ice": make_gift_texture(ICE_HI, ICE_MID, ICE_DARK, WHITE_HI, CYAN_HI, WHITE_SHADE, tex_dir / "christmas_gift_ice.png"),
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
                "arrays": {
                    "textures": {
                        "Array.skins": ["Texture.red", "Texture.green", "Texture.ice"],
                    }
                },
                "geometry": "Geometry.default",
                "materials": [{"*": "Material.default"}],
                "textures": ["Array.skins[query.variant]"],
            }
        },
    }
    write_json(
        RP_ROOT / "render_controllers" / "fcx_christmas_gift.render_controllers.json",
        render_controller,
    )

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
                "spawn_egg": {
                    "base_color": "#D41E28",
                    "overlay_color": "#FACC34",
                },
            }
        },
    }
    write_json(RP_ROOT / "entity" / "fcx_christmas_gift.entity.json", entity_client)
    return geo, variants


# ==============================================================================
# D. Entidad 3D: NPC Santa Claus (fcx:santa_npc)
# ==============================================================================
def generate_santa_npc() -> Tuple[dict, Path]:
    geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.fcx_santa_npc",
                    "texture_width": 64,
                    "texture_height": 64,
                    "visible_bounds_width": 2,
                    "visible_bounds_height": 3,
                    "visible_bounds_offset": [0, 1.5, 0],
                },
                "bones": [
                    {
                        "name": "body",
                        "pivot": [0, 24, 0],
                        "cubes": [
                            {"origin": [-4, 12, -2], "size": [8, 12, 4], "uv": [16, 16]},
                            {"origin": [-3.5, 13, 2], "size": [7, 9, 5], "uv": [32, 48]},
                            {"origin": [-2, 22, 2.5], "size": [4, 2, 4], "uv": [40, 16]},
                        ],
                    },
                    {
                        "name": "head",
                        "parent": "body",
                        "pivot": [0, 24, 0],
                        "cubes": [
                            {"origin": [-4, 24, -4], "size": [8, 8, 8], "uv": [0, 0]},
                            {"origin": [-4, 21.5, -5.2], "size": [8, 5, 2], "uv": [32, 0]},
                            {"origin": [-3, 25, -5.4], "size": [6, 2, 1], "uv": [32, 8]},
                            {"origin": [-4.5, 31, -4.5], "size": [9, 2, 9], "uv": [0, 32]},
                            {"origin": [-3.5, 33, -3.5], "size": [7, 3, 7], "uv": [36, 32]},
                            {
                                "origin": [-2, 35.5, -1],
                                "size": [4, 3, 4],
                                "pivot": [0, 35.5, 0],
                                "rotation": [-18, 0, 10],
                                "uv": [40, 22],
                            },
                            {"origin": [-0.2, 37.4, 1.8], "size": [2, 2, 2], "uv": [56, 0]},
                        ],
                    },
                    {
                        "name": "rightArm",
                        "parent": "body",
                        "pivot": [-5, 22, 0],
                        "cubes": [
                            {"origin": [-8, 12, -2], "size": [4, 12, 4], "uv": [0, 48]},
                        ],
                    },
                    {
                        "name": "leftArm",
                        "parent": "body",
                        "pivot": [5, 22, 0],
                        "cubes": [
                            {"origin": [4, 12, -2], "size": [4, 12, 4], "uv": [0, 48], "mirror": True},
                        ],
                    },
                    {
                        "name": "rightLeg",
                        "pivot": [-1.9, 12, 0],
                        "cubes": [
                            {"origin": [-3.9, 0, -2], "size": [4, 12, 4], "uv": [16, 48]},
                        ],
                    },
                    {
                        "name": "leftLeg",
                        "pivot": [1.9, 12, 0],
                        "cubes": [
                            {"origin": [-0.1, 0, -2], "size": [4, 12, 4], "uv": [16, 48], "mirror": True},
                        ],
                    },
                ],
            }
        ],
    }
    write_json(RP_ROOT / "models" / "entity" / "fcx_santa_npc.geo.json", geo)

    # Textura 64x64 de Santa Claus
    img = Image.new("RGBA", (64, 64), T)

    def head_paint(face: str, x: int, y: int, lx: int, ly: int, w: int, h: int) -> RGBA:
        if face in ("top", "back"):
            return WHITE_MID if (x + y) % 2 == 0 else WHITE_SHADE
        if face in ("left", "right"):
            if ly >= 5 or lx <= 2:
                return WHITE_HI if (x + y) % 2 == 0 else WHITE_MID
            return SKIN_MID if (x + y) % 2 == 0 else SKIN_SHADE
        if face == "bottom":
            return WHITE_SHADE
        # Front face (8x8): cejas blancas, ojos alegres, mejillas rosadas, barba inferior
        if ly == 0:
            return WHITE_MID
        if ly == 2 and lx in (1, 2, 5, 6):
            return WHITE_HI  # Cejas
        if ly == 3 and lx in (2, 5):
            return (36, 56, 98, 255)  # Ojos azules alegres
        if ly == 3 and lx in (1, 6):
            return WHITE_HI
        if ly == 4 and lx in (1, 6):
            return SKIN_CHEEK  # Mejillas rosadas
        if ly == 4 and lx in (3, 4):
            return SKIN_CHEEK  # Nariz roja suave
        if ly >= 5:
            return WHITE_HI if (x + y) % 2 == 0 else WHITE_MID
        return SKIN_HI if (x + y) % 2 == 0 else SKIN_MID

    def beard_paint(face: str, x: int, y: int, lx: int, ly: int, w: int, h: int) -> RGBA:
        if face == "front" and ly == h - 1 and lx in (0, w - 1):
            return WHITE_SHADE
        return WHITE_HI if (x + y) % 2 == 0 else WHITE_MID

    def torso_paint(face: str, x: int, y: int, lx: int, ly: int, w: int, h: int) -> RGBA:
        if face == "top":
            return WHITE_HI
        if face == "bottom":
            return RED_DEEP
        # Cinturón negro en ly=8..9 con hebilla dorada al frente
        if ly in (8, 9):
            if face == "front" and lx in (3, 4):
                return GOLD_HI if ly == 8 else GOLD_MID
            if face == "front" and lx in (2, 5):
                return GOLD_DARK
            return BELT_BLACK if (x + y) % 2 == 0 else BELT_SHADE
        # Ribete blanco inferior del abrigo
        if ly == h - 1:
            return WHITE_HI if (x + y) % 2 == 0 else WHITE_MID
        # Franja blanca central en el pecho
        if face == "front" and lx in (3, 4):
            return WHITE_HI if (x + y) % 2 == 0 else WHITE_MID
        return RED_MID if (x + y) % 2 == 0 else RED_DARK

    def arm_paint(face: str, x: int, y: int, lx: int, ly: int, w: int, h: int) -> RGBA:
        if ly >= 10:
            return SKIN_MID if ly == 11 else WHITE_HI  # Guante/puño blanco + mano
        if ly == 9:
            return WHITE_HI if (x + y) % 2 == 0 else WHITE_MID
        return RED_MID if (x + y) % 2 == 0 else RED_DARK

    def leg_paint(face: str, x: int, y: int, lx: int, ly: int, w: int, h: int) -> RGBA:
        if ly >= 8:
            return BOOT_MID if (x + y) % 2 == 0 else BOOT_DARK  # Botas oscuras
        if ly == 7:
            return WHITE_SHADE
        return RED_DARK if (x + y) % 2 == 0 else RED_DEEP

    def sack_paint(face: str, x: int, y: int, lx: int, ly: int, w: int, h: int) -> RGBA:
        if ly == 0:
            return ROPE_GOLD
        if (lx + ly) % 5 == 0:
            return SACK_HI
        return SACK_MID if (x + y) % 2 == 0 else SACK_DARK

    def hat_white(face: str, x: int, y: int, lx: int, ly: int, w: int, h: int) -> RGBA:
        return WHITE_HI if (x + y) % 2 == 0 else WHITE_MID

    def hat_red(face: str, x: int, y: int, lx: int, ly: int, w: int, h: int) -> RGBA:
        return RED_HI if (face == "top" or ly == 0) else (RED_MID if (x + y) % 2 == 0 else RED_DARK)

    paint_box(img, 0, 0, 8, 8, 8, head_paint)     # Cabeza
    paint_box(img, 32, 0, 8, 5, 2, beard_paint)   # Barba 3D
    paint_box(img, 32, 8, 6, 2, 1, beard_paint)   # Bigote 3D
    paint_box(img, 16, 16, 8, 12, 4, torso_paint) # Torso
    paint_box(img, 40, 16, 4, 2, 4, sack_paint)   # Boca del saco
    paint_box(img, 40, 22, 4, 3, 4, hat_red)      # Punta del gorro
    paint_box(img, 0, 32, 9, 2, 9, hat_white)     # Banda blanca del gorro
    paint_box(img, 36, 32, 7, 3, 7, hat_red)      # Copa del gorro
    paint_box(img, 56, 0, 2, 2, 2, hat_white)     # Pompón del gorro
    paint_box(img, 0, 48, 4, 12, 4, arm_paint)    # Brazos
    paint_box(img, 16, 48, 4, 12, 4, leg_paint)   # Piernas
    paint_box(img, 32, 48, 7, 9, 5, sack_paint)   # Saco de regalos en espalda

    tex_path = RP_ROOT / "textures" / "entity" / "fcx" / "santa_npc.png"
    tex_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(tex_path, format="PNG", optimize=True)

    animation = {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_santa_npc.idle": {
                "loop": True,
                "bones": {
                    "body": {
                        "position": [0, "math.sin(query.life_time * 90) * 0.25", 0],
                    },
                    "rightArm": {
                        "rotation": ["math.sin(query.life_time * 90) * 3.0", 0, "2.5 + math.cos(query.life_time * 90) * 1.5"],
                    },
                    "leftArm": {
                        "rotation": ["-math.sin(query.life_time * 90) * 3.0", 0, "-2.5 - math.cos(query.life_time * 90) * 1.5"],
                    },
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
    write_json(
        RP_ROOT / "render_controllers" / "fcx_santa_npc.render_controllers.json",
        render_controller,
    )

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
                "spawn_egg": {
                    "base_color": "#C81E28",
                    "overlay_color": "#F8F8FC",
                },
            }
        },
    }
    write_json(RP_ROOT / "entity" / "fcx_santa_npc.entity.json", entity_client)
    return geo, tex_path


# ==============================================================================
# E. Traducciones del RP (texts/)
# ==============================================================================
def generate_translations() -> None:
    texts_dir = RP_ROOT / "texts"
    write_json(texts_dir / "languages.json", ["es_MX", "es_ES", "en_US"])

    es_lang = (
        "item.fcx:candy_cane.name=Bastón de Caramelo\n"
        "item.fcx:christmas_cookie.name=Galleta Navideña\n"
        "item.fcx:santa_hat.name=Gorro de Santa\n"
        "item.fcx:christmas_gift_item.name=Regalo Navideño\n"
        "entity.fcx:christmas_gift.name=Caja de Regalo Navideña\n"
        "entity.fcx:santa_npc.name=Santa Claus\n"
    )
    en_lang = (
        "item.fcx:candy_cane.name=Candy Cane\n"
        "item.fcx:christmas_cookie.name=Christmas Cookie\n"
        "item.fcx:santa_hat.name=Santa Hat\n"
        "item.fcx:christmas_gift_item.name=Christmas Gift\n"
        "entity.fcx:christmas_gift.name=Christmas Gift Box\n"
        "entity.fcx:santa_npc.name=Santa Claus\n"
    )
    write_text(texts_dir / "es_MX.lang", es_lang)
    write_text(texts_dir / "es_ES.lang", es_lang)
    write_text(texts_dir / "en_US.lang", en_lang)


# ==============================================================================
# F. Preview visual de los nuevos assets 3D y pixel-art (docs/christmas_assets_3d_preview.png)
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

    draw.text((16, 14), "FCX Navidad (Fase 5B) - Preview de Assets 3D Hero e Items Pixel-Art", fill=(248, 248, 252, 255), font=font)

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

    # Row 1: 4 items 16x16 scaled 8x (128x128)
    item_list = [
        ("fcx_candy_cane (16x16 x8)", items["fcx_candy_cane"]),
        ("fcx_christmas_cookie (16x16 x8)", items["fcx_christmas_cookie"]),
        ("fcx_santa_hat_icon (16x16 x8)", items["fcx_santa_hat_icon"]),
        ("fcx_christmas_gift_icon (16x16 x8)", items["fcx_christmas_gift_icon"]),
    ]
    for idx, (label, path) in enumerate(item_list):
        draw_card(16 + idx * 224, 44, 212, 168, label, path, scale=8)

    # Row 2: 3 gift variants (64x64 x2) + santa_hat (64x32 x3)
    draw_card(16, 228, 212, 180, "gift_red (64x64)", gift_textures["red"], scale=2)
    draw_card(240, 228, 212, 180, "gift_green (64x64)", gift_textures["green"], scale=2)
    draw_card(464, 228, 212, 180, "gift_ice (64x64)", gift_textures["ice"], scale=2)
    draw_card(688, 228, 216, 180, "santa_hat (64x32)", hat_tex, scale=3)

    # Row 3: santa_npc (64x64 x2) + geometry summary box
    draw_card(16, 424, 212, 180, "santa_npc (64x64)", santa_tex, scale=2)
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
        "Traducciones RP: texts/languages.json (es_MX, es_ES, en_US)",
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

    print("OK: Assets 3D hero, items pixel-art, attachables, entidades cliente y traducciones generados.")
    print(f"Preview generado en: {PREVIEW_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
