#!/usr/bin/env python3
"""
Generador reproducible de texturas navideñas pixel-art para TODOS los mobs vanilla
de Minecraft Bedrock Edition (Fase 5A — resource_packs/christmas_event_rp).

Características:
- Lee texturas .png y .tga reales desde .tmp/bedrock-samples/resource_pack/textures/entity.
- Excluye mapas PBR (*_mers.tga, *_mer.tga, *_normal.tga, *.texture_set.json),
  entidades no-mob (barcos, camas, carteles, escudos, flechas, proyectiles, etc.)
  y capas auxiliares/emisivas/armaduras que romperían overlays si se pintaran encima.
- Mantiene 100% el canal alfa original (ningún píxel con alpha == 0 es ensuciado y
  los píxeles semitransparentes/emisivos de .tga se preservan intactos).
- Organizado en 5 familias temáticas + cofres festivos opcionales + fallback garantizado.
- Genera docs/christmas_mobs_report.md y docs/christmas_mobs_preview.png.

Uso:
  python tools/generate-christmas-mob-textures.py
"""

from __future__ import annotations

import argparse
import math
import os
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Callable, Dict, List, Optional, Sequence, Tuple

try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    print(
        "ERROR: Se requiere la librería Pillow (PIL). Instálala con: pip install Pillow",
        file=sys.stderr,
    )
    sys.exit(1)

# ==============================================================================
# Paleta pixel-art navideña (RGB sin antialiasing)
# ==============================================================================
RED_BRIGHT = (218, 34, 42)
RED_DARK = (158, 20, 28)
RED_HI = (242, 74, 78)
WHITE_PURE = (248, 248, 252)
WHITE_SHADE = (218, 224, 234)
GREEN_BRIGHT = (34, 146, 58)
GREEN_DARK = (20, 102, 40)
GOLD_BRIGHT = (252, 208, 52)
GOLD_DARK = (208, 152, 24)
GOLD_HI = (255, 240, 140)
RUDOLPH_RED = (232, 26, 32)
RUDOLPH_HI = (255, 130, 130)
FROST_WHITE = (234, 246, 255)
FROST_ICE = (182, 224, 252)

# ==============================================================================
# Reglas de exclusión (no-mobs, PBR, overlays/armaduras/ojos emisivos)
# ==============================================================================
EXCLUDED_TOP_FOLDERS = {
    "banner",
    "bed",
    "bell",
    "boat",
    "cushion",
    "endercrystal",
    "harness",
    "npc",
    "pistonarm",
    "shield_patterns",
    "skulls",
    "spear",
}

EXCLUDED_ROOT_EXACT = {
    "agent.png",
    "alex.png",
    "armor_stand.png",
    "arrows.png",
    "beacon_beam.png",
    "camera_tripod.png",
    "cape_invisible.png",
    "char.png",
    "dummy.png",
    "enchanting_table_book.png",
    "enchanting_table_book_shadow.png",
    "end_portal.png",
    "experience_orb.png",
    "fireworks.png",
    "fishhook.png",
    "guardian_beam.png",
    "lead_knot.png",
    "lead_rope.png",
    "loyalty_rope.png",
    "minecart.png",
    "saddle.png",
    "saddle_v2.png",
    "shield.png",
    "sign.png",
    "spyglass.png",
    "steve.png",
    "trident.png",
    "trident_riptide.png",
    "wind_charge.png",
}

# Cofres que convertimos opcionalmente en cajas de regalo limpias
INCLUDED_CHESTS = {
    "chest/normal.png",
    "chest/ender.png",
    "chest/trapped.png",
    "chest/trapped_double.png",
}

EXCLUDED_SUBPATH_CONTAINS = (
    "/armor/",
    "/biomes/",
    "/levels/",
    "/professions/",
    "/decor/",
    "horse_markings_",
    "wolf_armor",
    "cracked_",
    "creeper_armor",
    "shulker/spark",
    "llama/spit",
    "illager/fangs",
    "wither_armor_",
    "warden_bioluminescent",
    "warden_ears",
    "warden_heart",
    "warden_pulsating",
    "warden_tendrils",
    "breeze_eyes",
    "breeze_wind",
    "creaking_eyes",
    "dragon_eyes",
    "dragon_exploding",
    "happy_ghast_ropes",
    "copper_golem_eyes",
    "copper_golem_flower",
    "nautilus_saddle",
    "pig_saddle",
    "bogged_clothes",
    "stray_overlay",
)


def is_pbr_or_meta(filename: str) -> bool:
    ext = os.path.splitext(filename)[1].lower()
    if ext not in (".png", ".tga"):
        return True
    stem = os.path.splitext(filename)[0].lower()
    return stem.endswith(("_mers", "_mer", "_normal", "_heightmap", "_s"))


def should_process(rel_posix: str) -> Tuple[bool, str]:
    """Devuelve (incluir, motivo_si_excluido)."""
    parts = rel_posix.split("/")
    fname = parts[-1]
    if is_pbr_or_meta(fname):
        return False, "pbr_or_non_image"

    if len(parts) == 1:
        low = fname.lower()
        if low in EXCLUDED_ROOT_EXACT or "sign" in low:
            return False, "non_mob_root"
        return True, ""

    top = parts[0].lower()
    if top == "chest":
        if rel_posix.lower() in INCLUDED_CHESTS:
            return True, ""
        return False, "chest_variant_excluded"

    if top in EXCLUDED_TOP_FOLDERS:
        return False, f"non_mob_folder:{top}"

    low_rel = rel_posix.lower()
    for token in EXCLUDED_SUBPATH_CONTAINS:
        if token in low_rel:
            return False, f"overlay_or_aux:{token.strip('/')}"

    return True, ""


# ==============================================================================
# Primitivas de dibujo pixel-art respetando alpha original al 100%
# ==============================================================================
class SafePixelCanvas:
    """Wrapper sobre Image RGBA que nunca ensucia alpha==0 ni rompe máscaras TGA."""

    def __init__(self, img: Image.Image, preserve_partial_alpha: bool = True):
        self.img = img.convert("RGBA")
        self.w, self.h = self.img.size
        self.px = self.img.load()
        # Si toda la textura es emisiva (ej. blaze.tga, magmacube.tga, glow_squid.tga con max_a < 250),
        # permitimos pintar RGB sobre píxeles con alpha > 0 preservando siempre su alpha original exacto.
        if preserve_partial_alpha:
            max_a = self.img.getchannel("A").getextrema()[1]
            if max_a < 250:
                preserve_partial_alpha = False
        self.preserve_partial_alpha = preserve_partial_alpha
        self.modified_pixels = 0

    def is_paintable(self, x: int, y: int) -> bool:
        if x < 0 or y < 0 or x >= self.w or y >= self.h:
            return False
        a = self.px[x, y][3]
        if a == 0:
            return False
        if self.preserve_partial_alpha and a < 250:
            return False
        return True

    def put(self, x: int, y: int, rgb: Tuple[int, int, int]) -> bool:
        if not self.is_paintable(x, y):
            return False
        orig_a = self.px[x, y][3]
        self.px[x, y] = (rgb[0], rgb[1], rgb[2], orig_a)
        self.modified_pixels += 1
        return True

    def blend(self, x: int, y: int, rgb: Tuple[int, int, int], t: float) -> bool:
        if not self.is_paintable(x, y):
            return False
        r, g, b, a = self.px[x, y]
        nr = int(round(r * (1.0 - t) + rgb[0] * t))
        ng = int(round(g * (1.0 - t) + rgb[1] * t))
        nb = int(round(b * (1.0 - t) + rgb[2] * t))
        self.px[x, y] = (nr, ng, nb, a)
        self.modified_pixels += 1
        return True

    def fill_rect(
        self,
        x0: int,
        y0: int,
        x1: int,
        y1: int,
        color_fn: Callable[[int, int], Tuple[int, int, int]],
    ) -> int:
        count = 0
        for y in range(max(0, y0), min(self.h, y1)):
            for x in range(max(0, x0), min(self.w, x1)):
                if self.put(x, y, color_fn(x, y)):
                    count += 1
        return count

    def opaque_bbox(
        self, x0: int = 0, y0: int = 0, x1: Optional[int] = None, y1: Optional[int] = None
    ) -> Optional[Tuple[int, int, int, int]]:
        x1 = self.w if x1 is None else min(self.w, x1)
        y1 = self.h if y1 is None else min(self.h, y1)
        min_x, min_y, max_x, max_y = x1, y1, -1, -1
        for y in range(max(0, y0), y1):
            for x in range(max(0, x0), x1):
                if self.is_paintable(x, y):
                    if x < min_x:
                        min_x = x
                    if y < min_y:
                        min_y = y
                    if x > max_x:
                        max_x = x
                    if y > max_y:
                        max_y = y
        if max_x < min_x:
            return None
        return (min_x, min_y, max_x + 1, max_y + 1)


def red_dither(x: int, y: int) -> Tuple[int, int, int]:
    return RED_BRIGHT if (x + y) % 2 == 0 else RED_DARK


def white_fur(x: int, y: int) -> Tuple[int, int, int]:
    return WHITE_PURE if (x + y) % 2 == 0 else WHITE_SHADE


def scarf_pattern(x: int, y: int) -> Tuple[int, int, int]:
    m = (x + y) % 4
    if m in (0, 1):
        return RED_BRIGHT
    if m == 2:
        return WHITE_PURE
    return GREEN_BRIGHT


def ribbon_gold_red(x: int, y: int, center_x: Optional[int] = None, center_y: Optional[int] = None) -> Tuple[int, int, int]:
    if center_x is not None and x == center_x:
        return GOLD_BRIGHT if (x + y) % 2 == 0 else GOLD_DARK
    if center_y is not None and y == center_y:
        return GOLD_BRIGHT if (x + y) % 2 == 0 else GOLD_DARK
    return RED_BRIGHT if (x + y) % 2 == 0 else RED_DARK


# ==============================================================================
# Familia 1: Humanoides estándar (Gorro de Santa + Bufanda festiva)
# ==============================================================================
# ==============================================================================
# Mobs promovidos a Accesorios 3D Reales (Fase 5D)
# En sus texturas adultas se omite el gorro/nariz/moño 2D plano en la cabeza
# para evitar doble superposición con el overlay 3D, conservando el detalle corporal.
# ==============================================================================
def has_3d_head_accessory(rel: str) -> bool:
    low = rel.lower()
    if "baby" in low or "snifflet" in low:
        return False
    # Grupo 1 — Gorro de Santa 3D
    if low.startswith(("zombie/", "zombie_villager2/", "villager2/", "villager/")):
        return True
    if low.startswith("skeleton/") and any(
        k in low for k in ("skeleton.png", "stray.png", "wither_skeleton.png", "bogged.png")
    ):
        return True
    if any(k in low for k in ("pillager.png", "vindicator.png", "evoker.png")):
        return True
    if low.startswith("piglin/"):
        return True
    if low.startswith("enderman/"):
        return True
    if "iron_golem" in low or "snow_golem" in low:
        return True
    if "chicken" in low or low.startswith("bee/"):
        return True
    # Grupo 2 — Moño de Regalo 3D
    if low.startswith("creeper/"):
        return True
    if low in ("ghast/ghast.png", "ghast/ghast_shooting.png"):
        return True
    if low == "slime/slime.png":
        return True
    # Grupo 3 — Cuernos de Reno + Nariz Roja 3D
    if low.startswith(("wolf/", "cow/", "pig/", "sheep/", "fox/", "panda/")):
        return True
    if "polar" in low:
        return True
    if low.startswith("cat/") and "ocelot" not in low:
        return True
    if low.startswith("llama/") and "trader" not in low:
        return True
    if low.startswith("horse2/") and "horse_" in low and not any(
        k in low for k in ("donkey", "mule", "skeleton", "zombie")
    ):
        return True
    return False


def style_humanoid(canvas: SafePixelCanvas, rel: str, skip_head_2d: bool = False) -> str:
    low = rel.lower()
    w, h = canvas.w, canvas.h

    # Allay / Vex (32x32)
    if w == 32 and h == 32 and ("allay" in low or "vex" in low):
        # Head 5x5x5: top (5..10, 0..5), sides (0..20, 5..10)
        canvas.fill_rect(5, 0, 10, 5, red_dither)
        canvas.put(7, 2, WHITE_PURE)
        canvas.put(7, 3, WHITE_SHADE)
        canvas.fill_rect(0, 5, 20, 6, red_dither)
        canvas.fill_rect(0, 6, 20, 7, white_fur)
        # Scarf on small body
        canvas.fill_rect(0, 14, 16, 16, scarf_pattern)
        canvas.put(5, 16, GOLD_BRIGHT)
        return "santa_hat_small_humanoid_32"

    # Villager / Illager / Witch / Wandering Trader (8x10x8 head)
    is_villager_like = any(
        k in low
        for k in (
            "villager",
            "pillager",
            "vindicator",
            "evoker",
            "witch",
            "wandering_trader",
        )
    )
    if is_villager_like and w >= 64 and h >= 64:
        if not skip_head_2d:
            # Head top (8..16, 0..8)
            canvas.fill_rect(8, 0, 16, 8, red_dither)
            for px, py in ((11, 3), (12, 3), (11, 4), (12, 4)):
                canvas.put(px, py, WHITE_PURE if (px + py) % 2 == 0 else WHITE_SHADE)
            # Head sides (0..32, 8..11) — sits cleanly above eyebrows (y=11)
            canvas.fill_rect(0, 8, 32, 10, red_dither)
            canvas.fill_rect(0, 10, 32, 11, white_fur)
            # Hat overlay layer if present (32..64, 0..11)
            if canvas.opaque_bbox(32, 0, 64, 12):
                canvas.fill_rect(40, 0, 48, 8, red_dither)
                canvas.fill_rect(32, 8, 64, 10, red_dither)
                canvas.fill_rect(32, 10, 64, 11, white_fur)
        # Scarf at neck/upper robe (16..44, 26..28)
        canvas.fill_rect(16, 26, 44, 28, scarf_pattern)
        canvas.fill_rect(26, 28, 28, 31, red_dither)
        canvas.put(26, 31, GOLD_BRIGHT)
        canvas.put(27, 31, GOLD_DARK)
        return "body_scarf_3d_hat_villager" if skip_head_2d else "santa_hat_villager_illager"

    # Copper Golem (64x64)
    if "copper_golem" in low and w == 64 and h == 64:
        # Head top + brow + chest scarf
        canvas.fill_rect(8, 0, 16, 8, red_dither)
        canvas.put(11, 3, WHITE_PURE)
        canvas.put(12, 3, WHITE_PURE)
        canvas.fill_rect(0, 8, 32, 10, red_dither)
        canvas.fill_rect(0, 10, 32, 11, white_fur)
        canvas.fill_rect(0, 22, 32, 24, scarf_pattern)
        canvas.put(12, 24, GOLD_BRIGHT)
        if canvas.modified_pixels < 20:
            style_fallback(canvas, rel)
        return "santa_hat_copper_golem"

    # Standard Humanoid (64x64 or 64x32): Zombie, Husk, Drowned, Piglin, Enderman, Skeleton, Stray, Bogged, Parched, Blaze
    if w >= 64 and h >= 32:
        if not skip_head_2d:
            # Head top (8..16, 0..8)
            canvas.fill_rect(8, 0, 16, 8, red_dither)
            for px, py in ((11, 3), (12, 3), (11, 4), (12, 4)):
                canvas.put(px, py, WHITE_PURE if (px + py) % 2 == 0 else WHITE_SHADE)
            # Head sides top band (0..32, 8..10) + white fur trim (y=10)
            canvas.fill_rect(0, 8, 32, 10, red_dither)
            canvas.fill_rect(0, 10, 32, 11, white_fur)
            # Overlay hat layer if opaque (32..64, 0..11)
            if canvas.opaque_bbox(32, 0, 64, 12):
                canvas.fill_rect(40, 0, 48, 8, red_dither)
                canvas.fill_rect(32, 8, 64, 10, red_dither)
                canvas.fill_rect(32, 10, 64, 11, white_fur)
        # Scarf on torso (16..40, 20..22) + hanging tail on chest (25..27, 22..25)
        canvas.fill_rect(16, 20, 40, 22, scarf_pattern)
        canvas.fill_rect(25, 22, 27, 25, red_dither)
        canvas.put(25, 25, GOLD_BRIGHT)
        canvas.put(26, 25, GOLD_DARK)
        return "body_scarf_3d_hat" if skip_head_2d else "santa_hat_standard_humanoid"

    return style_fallback(canvas, rel)


# ==============================================================================
# Familia 2: Regalos vivientes (Creeper, Shulker, Slime, Magma, Ghast, Cofres)
# ==============================================================================
def draw_gift_bow(canvas: SafePixelCanvas, cx: int, cy: int, radius: int = 2) -> None:
    """Dibuja un moño pixel-art dorado/rojo centrado en (cx, cy)."""
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            if abs(dx) == abs(dy) or dx == 0 or dy == 0:
                col = GOLD_HI if (dx == 0 and dy == 0) else (GOLD_BRIGHT if (dx + dy) % 2 == 0 else RED_BRIGHT)
                canvas.put(cx + dx, cy + dy, col)


def style_living_gift(canvas: SafePixelCanvas, rel: str, skip_head_2d: bool = False) -> str:
    low = rel.lower()
    w, h = canvas.w, canvas.h

    # Creeper (64x32) — keeps iconic eyes/mouth 100% intact!
    if "creeper" in low and w == 64 and h == 32:
        if not skip_head_2d:
            # Top of head (8..16, 0..8): ribbon cross + gold bow
            canvas.fill_rect(11, 0, 13, 8, lambda x, y: ribbon_gold_red(x, y, center_x=11))
            canvas.fill_rect(8, 3, 16, 5, lambda x, y: ribbon_gold_red(x, y, center_y=3))
            draw_gift_bow(canvas, 11, 3, 2)
            # Thin ribbon crown at very top row of head sides (y=8), avoiding eyes (y=10..11)
            canvas.fill_rect(0, 8, 32, 9, lambda x, y: RED_BRIGHT if x % 2 == 0 else GOLD_BRIGHT)
        # Body (16..40, 16..32): horizontal + vertical gift ribbons
        canvas.fill_rect(16, 24, 40, 26, lambda x, y: ribbon_gold_red(x, y, center_y=24))
        canvas.fill_rect(23, 20, 25, 32, lambda x, y: ribbon_gold_red(x, y, center_x=23))
        canvas.fill_rect(35, 20, 37, 32, lambda x, y: ribbon_gold_red(x, y, center_x=35))
        return "gift_body_3d_bow_creeper" if skip_head_2d else "gift_box_creeper"

    # Shulker (64x64) — all 17 color variants
    if "shulker" in low and w == 64 and h == 64:
        # Lid top face (16..32, 0..16)
        canvas.fill_rect(23, 0, 25, 16, lambda x, y: ribbon_gold_red(x, y, center_x=23))
        canvas.fill_rect(16, 7, 32, 9, lambda x, y: ribbon_gold_red(x, y, center_y=7))
        draw_gift_bow(canvas, 23, 7, 3)
        # Lid sides (0..64, 16..28)
        canvas.fill_rect(0, 21, 64, 23, lambda x, y: ribbon_gold_red(x, y, center_y=21))
        for cx in (7, 23, 39, 55):
            canvas.fill_rect(cx, 16, cx + 2, 28, lambda x, y, c=cx: ribbon_gold_red(x, y, center_x=c))
            canvas.fill_rect(cx, 44, cx + 2, 52, lambda x, y, c=cx: ribbon_gold_red(x, y, center_x=c))
        # Cute mini Santa hat on inner shulker head (0..24, 52..64)
        canvas.fill_rect(6, 52, 12, 56, red_dither)
        canvas.fill_rect(0, 56, 24, 58, white_fur)
        return "gift_box_shulker"

    # Slime / Magma Cube / Sulfur Cube
    if any(k in low for k in ("slime", "magmacube", "sulfur_cube")):
        if w == 64 and h in (32, 64):
            if not skip_head_2d:
                # Outer cube top (8..16, 0..8) & sides (0..32, 8..16)
                canvas.fill_rect(11, 0, 13, 8, lambda x, y: ribbon_gold_red(x, y, center_x=11))
                canvas.fill_rect(8, 3, 16, 5, lambda x, y: ribbon_gold_red(x, y, center_y=3))
                draw_gift_bow(canvas, 11, 3, 2)
            # Ribbons on sides (avoiding center face eyes on 8..16, 10..14)
            canvas.fill_rect(0, 8, 32, 10, lambda x, y: RED_BRIGHT if x % 2 == 0 else GOLD_BRIGHT)
            canvas.fill_rect(3, 8, 5, 16, lambda x, y: ribbon_gold_red(x, y, center_x=3))
            canvas.fill_rect(19, 8, 21, 16, lambda x, y: ribbon_gold_red(x, y, center_x=19))
            canvas.fill_rect(27, 8, 29, 16, lambda x, y: ribbon_gold_red(x, y, center_x=27))
            if canvas.modified_pixels < 15:
                style_fallback(canvas, rel)
            return "gift_body_3d_bow_slime" if skip_head_2d else "gift_box_slime_cube"
        # Larger sulfur_cube (128x128)
        bbox = canvas.opaque_bbox()
        if bbox:
            bx0, by0, bx1, by1 = bbox
            mx = (bx0 + bx1) // 2
            my = (by0 + by1) // 2
            canvas.fill_rect(mx - 2, by0, mx + 2, by1, lambda x, y: ribbon_gold_red(x, y, center_x=mx))
            canvas.fill_rect(bx0, my - 2, bx1, my + 2, lambda x, y: ribbon_gold_red(x, y, center_y=my))
            draw_gift_bow(canvas, mx, my, 4)
        return "gift_box_cube_large"

    # Ghast / Happy Ghast / Ghastling
    if "ghast" in low:
        if w == 128 and h == 64:
            if not skip_head_2d:
                # Ghast 16x16x16 cube scaled 2x -> 32x32 faces (top: 32..64, 0..32)
                canvas.fill_rect(46, 0, 50, 32, lambda x, y: ribbon_gold_red(x, y, center_x=47))
                canvas.fill_rect(32, 14, 64, 18, lambda x, y: ribbon_gold_red(x, y, center_y=15))
                draw_gift_bow(canvas, 48, 16, 4)
            # Top ribbon band on sides (y=32..36), keeps face eyes/mouth (y=40..56) completely clear!
            canvas.fill_rect(0, 32, 128, 36, lambda x, y: ribbon_gold_red(x, y, center_y=33))
            # Vertical ribbons on Left/Right/Back faces (not front face 32..64)
            for cx in (14, 78, 110):
                canvas.fill_rect(cx, 32, cx + 4, 64, lambda x, y, c=cx: ribbon_gold_red(x, y, center_x=c + 1))
            return "gift_body_3d_bow_ghast" if skip_head_2d else "gift_box_ghast"
        # Happy Ghast (128x128) or Ghastling (64x64)
        s = w // 64
        canvas.fill_rect(16 * s, 0, 32 * s, 16 * s, lambda x, y: RED_BRIGHT if (x == 23 * s or y == 7 * s) else canvas.px[x, y][:3])
        canvas.fill_rect(22 * s, 0, 26 * s, 16 * s, lambda x, y: ribbon_gold_red(x, y, center_x=23 * s))
        canvas.fill_rect(16 * s, 6 * s, 32 * s, 10 * s, lambda x, y: ribbon_gold_red(x, y, center_y=7 * s))
        draw_gift_bow(canvas, 24 * s, 8 * s, 2 * s)
        canvas.fill_rect(0, 16 * s, w, 19 * s, lambda x, y: ribbon_gold_red(x, y, center_y=17 * s))
        return "gift_box_happy_ghast"

    # Optional Festive Chests (normal, ender, trapped, trapped_double)
    if low.startswith("chest/"):
        is_ender = "ender" in low
        rib = (lambda x, y: GREEN_BRIGHT if (x + y) % 2 == 0 else GOLD_BRIGHT) if is_ender else red_dither
        if w == 64 and h == 64:
            # Lid top (14..28, 0..14) + lid sides (0..56, 14..19) + base sides (0..56, 33..43)
            canvas.fill_rect(20, 0, 22, 14, rib)
            canvas.fill_rect(14, 6, 28, 8, rib)
            draw_gift_bow(canvas, 21, 7, 2)
            for cx in (6, 20, 34, 48):
                canvas.fill_rect(cx, 14, cx + 2, 19, rib)
                canvas.fill_rect(cx, 33, cx + 2, 43, rib)
            canvas.fill_rect(0, 37, 56, 39, lambda x, y: GOLD_BRIGHT if (x + y) % 2 == 0 else GOLD_DARK)
            return "gift_box_chest_single"
        if w == 128 and h == 64:
            # Double chest lid top (14..44, 0..14)
            canvas.fill_rect(28, 0, 31, 14, rib)
            canvas.fill_rect(14, 6, 44, 8, rib)
            draw_gift_bow(canvas, 29, 7, 3)
            for cx in (6, 28, 50, 72):
                canvas.fill_rect(cx, 14, cx + 2, 19, rib)
                canvas.fill_rect(cx, 33, cx + 2, 43, rib)
            canvas.fill_rect(0, 37, 88, 39, lambda x, y: GOLD_BRIGHT if (x + y) % 2 == 0 else GOLD_DARK)
            return "gift_box_chest_double"

    return style_fallback(canvas, rel)


# ==============================================================================
# Familia 3: Animales y monturas (Nariz roja Rodolfo + Collar/Bufanda + Cascabel)
# ==============================================================================
def draw_rudolph_nose(canvas: SafePixelCanvas, x0: int, y0: int, x1: int, y1: int) -> int:
    count = 0
    for y in range(y0, y1):
        for x in range(x0, x1):
            col = RUDOLPH_HI if (x == x0 and y == y0) else RUDOLPH_RED
            if canvas.put(x, y, col):
                count += 1
    return count


def draw_collar_with_bell(
    canvas: SafePixelCanvas, x0: int, y0: int, x1: int, y1: int, bell_x: int
) -> int:
    count = canvas.fill_rect(x0, y0, x1, y1, scarf_pattern)
    by = y1
    for bx in (bell_x - 1, bell_x):
        if canvas.put(bx, by, GOLD_BRIGHT):
            count += 1
        if canvas.put(bx, by + 1, GOLD_DARK):
            count += 1
    canvas.put(bell_x - 1, by, GOLD_HI)
    return count


def style_animal(canvas: SafePixelCanvas, rel: str, skip_head_2d: bool = False) -> str:
    low = rel.lower()
    w, h = canvas.w, canvas.h
    is_baby = "baby" in low or "snifflet" in low

    # Cow / Mooshroom (64x32 or 64x64)
    if low.startswith("cow/") and w == 64:
        if not skip_head_2d:
            # Head front is x=6..14, y=6..14 -> nose at x=9..11, y=11..13
            draw_rudolph_nose(canvas, 9, 11, 11, 13)
            # Festive mini hat on top of head (x=6..14, y=0..4)
            canvas.fill_rect(7, 1, 13, 4, red_dither)
            canvas.fill_rect(6, 4, 14, 5, white_fur)
        # Neck/body front collar at body front (x=28..40, y=14..16)
        draw_collar_with_bell(canvas, 28, 14, 40, 16, 34)
        return "collar_3d_reindeer_cow" if skip_head_2d else "rudolph_cow"

    # Pig (64x32, 64x64, or 32x32 baby)
    if low.startswith("pig/"):
        if w == 64:
            if not skip_head_2d:
                # Snout front is x=17..21, y=17..20 (classic pig snout box)
                draw_rudolph_nose(canvas, 18, 17, 20, 19)
                draw_rudolph_nose(canvas, 11, 12, 13, 14)
                canvas.fill_rect(8, 0, 16, 4, red_dither)
                canvas.fill_rect(8, 4, 16, 5, white_fur)
            draw_collar_with_bell(canvas, 36, 16, 46, 18, 41)
            return "collar_3d_reindeer_pig" if skip_head_2d else "rudolph_pig"
        # Baby 32x32
        draw_rudolph_nose(canvas, 6, 8, 8, 10)
        draw_collar_with_bell(canvas, 14, 12, 24, 14, 19)
        if canvas.modified_pixels < 10:
            style_animal_generic(canvas)
        return "rudolph_pig_baby"

    # Sheep (64x64 or 32x32 .tga)
    if low.startswith("sheep/"):
        if w == 64:
            if not skip_head_2d:
                # Head front x=6..12, y=8..14 -> nose at 8..10, 11..13
                draw_rudolph_nose(canvas, 8, 11, 10, 13)
                canvas.fill_rect(6, 0, 12, 4, red_dither)
                canvas.fill_rect(6, 4, 12, 5, white_fur)
            # Red/green collar on sheep body neck (28..40, 14..16)
            draw_collar_with_bell(canvas, 28, 14, 40, 16, 34)
            return "collar_3d_reindeer_sheep" if skip_head_2d else "rudolph_sheep"
        style_animal_generic(canvas)
        return "rudolph_sheep_baby"

    # Chicken (64x32 or 16x16 baby)
    if "chicken" in low:
        if w == 64:
            if not skip_head_2d:
                # Beak at x=16..18, y=2..4 & head top (4..8, 0..4)
                draw_rudolph_nose(canvas, 16, 2, 18, 4)
                canvas.fill_rect(4, 0, 8, 3, red_dither)
                canvas.fill_rect(0, 3, 14, 4, white_fur)
            draw_collar_with_bell(canvas, 6, 15, 16, 17, 11)
            return "collar_3d_hat_chicken" if skip_head_2d else "rudolph_chicken"
        style_animal_generic(canvas)
        return "rudolph_chicken_baby"

    # Wolf (64x32, 64x64, 32x32)
    if low.startswith("wolf/"):
        if w == 64:
            if not skip_head_2d:
                # Nose box (x=0..10, y=10..16), front of nose is x=3..6, y=13..16
                draw_rudolph_nose(canvas, 4, 13, 6, 15)
                # Mini Santa cap on head top (x=6..12, y=0..4)
                canvas.fill_rect(6, 0, 12, 3, red_dither)
                canvas.fill_rect(6, 3, 12, 4, white_fur)
            # Mane/neck collar (x=21..49, y=6..8)
            draw_collar_with_bell(canvas, 21, 6, 49, 8, 35)
            return "collar_3d_reindeer_wolf" if skip_head_2d else "rudolph_wolf"
        style_animal_generic(canvas)
        return "rudolph_wolf_baby"

    # Cat / Ocelot (64x32 or 32x32)
    if low.startswith("cat/"):
        if w == 64:
            if not skip_head_2d:
                # Nose at x=2..5, y=26..28 (front of snout)
                draw_rudolph_nose(canvas, 2, 26, 4, 28)
                # Head top Santa cap (x=5..10, y=0..4)
                canvas.fill_rect(5, 0, 10, 3, red_dither)
                canvas.fill_rect(5, 3, 10, 4, white_fur)
            # Collar on body front (x=24..34, y=6..8)
            draw_collar_with_bell(canvas, 24, 6, 34, 8, 29)
            return "collar_3d_reindeer_cat" if skip_head_2d else "rudolph_cat"
        style_animal_generic(canvas)
        return "rudolph_cat_baby"

    # Fox (64x32 or 32x32)
    if low.startswith("fox/"):
        if w == 64:
            if not skip_head_2d:
                # Snout at x=6..18, y=18..24
                draw_rudolph_nose(canvas, 9, 20, 11, 22)
                canvas.fill_rect(6, 1, 14, 4, red_dither)
                canvas.fill_rect(6, 4, 14, 5, white_fur)
            draw_collar_with_bell(canvas, 30, 20, 44, 22, 37)
            return "collar_3d_reindeer_fox" if skip_head_2d else "rudolph_fox"
        style_animal_generic(canvas)
        return "rudolph_fox_baby"

    # Horse / Donkey / Mule (128x128 or 64x64)
    if low.startswith(("horse/", "horse2/")):
        if w == 128 and h == 128:
            if not skip_head_2d:
                # Horse2 (64x64 scaled 2x -> 128x128): snout at x=10..20, y=60..72; neck at x=0..30, y=70..76
                draw_rudolph_nose(canvas, 10, 62, 16, 68)
                # Santa cap on head top (x=14..26, y=24..34)
                canvas.fill_rect(14, 24, 26, 30, red_dither)
                canvas.fill_rect(14, 30, 26, 33, white_fur)
            # Festive reindeer collar around neck (x=0..44, y=72..78)
            draw_collar_with_bell(canvas, 0, 72, 44, 78, 20)
            if canvas.modified_pixels < 30 and not skip_head_2d:
                style_animal_generic(canvas)
            return "collar_3d_reindeer_horse_128" if skip_head_2d else "rudolph_horse_128"
        if w == 64 and h == 64:
            if not skip_head_2d:
                draw_rudolph_nose(canvas, 5, 31, 8, 34)
                canvas.fill_rect(7, 12, 13, 15, red_dither)
                canvas.fill_rect(7, 15, 13, 17, white_fur)
            draw_collar_with_bell(canvas, 0, 36, 22, 39, 10)
            if canvas.modified_pixels < 15 and not skip_head_2d:
                style_animal_generic(canvas)
            return "collar_3d_reindeer_horse_64" if skip_head_2d else "rudolph_horse_64"

    # Llama (128x64 or 64x64)
    if low.startswith("llama/"):
        if w == 128 and h == 64:
            if not skip_head_2d:
                # Snout front x=4..8, y=4..8
                draw_rudolph_nose(canvas, 4, 4, 8, 7)
                canvas.fill_rect(8, 14, 16, 18, red_dither)
                canvas.fill_rect(8, 18, 16, 20, white_fur)
            # Neck scarf (x=0..24, y=22..26)
            draw_collar_with_bell(canvas, 0, 22, 24, 26, 12)
            return "collar_3d_reindeer_llama" if skip_head_2d else "rudolph_llama"
        style_animal_generic(canvas)
        return "rudolph_llama_baby"

    # Bee (64x64 or 32x32)
    if low.startswith("bee/"):
        if w == 64:
            if not skip_head_2d:
                # Bee body cube: front face (10..17, 10..17), top face (10..17, 0..10)
                draw_rudolph_nose(canvas, 13, 13, 15, 15)
                # Festive red/white stripe across bee back (x=10..17, y=3..6)
                canvas.fill_rect(10, 3, 17, 5, red_dither)
                canvas.fill_rect(10, 5, 17, 6, white_fur)
            canvas.fill_rect(0, 10, 10, 12, scarf_pattern)
            canvas.fill_rect(17, 10, 27, 12, scarf_pattern)
            return "collar_3d_hat_bee" if skip_head_2d else "rudolph_bee"
        style_animal_generic(canvas)
        return "rudolph_bee_baby"

    # Panda (64x64)
    if low.startswith("panda/") and w == 64:
        if not skip_head_2d:
            # Head front: nose at x=47..51, y=18..20 or x=15..19, y=16..18
            draw_rudolph_nose(canvas, 47, 18, 50, 20)
            draw_rudolph_nose(canvas, 15, 15, 18, 17)
            # Santa cap on head top (x=10..22, y=6..10)
            canvas.fill_rect(10, 6, 22, 9, red_dither)
            canvas.fill_rect(10, 9, 22, 11, white_fur)
        # Collar on chest (x=16..34, y=38..40)
        draw_collar_with_bell(canvas, 16, 38, 34, 40, 25)
        if canvas.modified_pixels < 15 and not skip_head_2d:
            style_animal_generic(canvas)
        return "collar_3d_reindeer_panda" if skip_head_2d else "rudolph_panda"

    # Polar Bear (128x64 or 64x64)
    if "polar" in low:
        if w == 128 and h == 64:
            if not skip_head_2d:
                draw_rudolph_nose(canvas, 4, 48, 8, 51)
                canvas.fill_rect(7, 0, 14, 5, red_dither)
                canvas.fill_rect(7, 5, 14, 7, white_fur)
            draw_collar_with_bell(canvas, 14, 30, 42, 34, 28)
            return "collar_3d_reindeer_polar_bear" if skip_head_2d else "rudolph_polar_bear"
        style_animal_generic(canvas)
        return "rudolph_polar_bear_baby"

    # Axolotl (64x64 or 32x32)
    if low.startswith("axolotl/"):
        if w == 64:
            draw_rudolph_nose(canvas, 8, 8, 10, 10)
            canvas.fill_rect(5, 1, 13, 4, red_dither)
            canvas.fill_rect(5, 4, 13, 5, white_fur)
            draw_collar_with_bell(canvas, 10, 18, 22, 20, 16)
            return "rudolph_axolotl"
        style_animal_generic(canvas)
        return "rudolph_axolotl_baby"

    # Goat / Rabbit / Frog / Camel / Sniffer / Armadillo / Dolphin / Parrot / Bat / Strider / Hoglin / Zoglin / Turtle / Frostbite
    style_animal_generic(canvas)
    return "rudolph_animal_baby" if is_baby else "rudolph_animal_adaptive"


def style_animal_generic(canvas: SafePixelCanvas) -> None:
    """Coloca nariz roja Rodolfo + gorrito superior + collar rojo/verde con cascabel dorado
    adaptado dinámicamente a las islas opacas reales de cualquier textura animal."""
    w, h = canvas.w, canvas.h
    bbox = canvas.opaque_bbox()
    if not bbox:
        return
    bx0, by0, bx1, by1 = bbox
    bw, bh = bx1 - bx0, by1 - by0

    # 1. Top-left quadrant usually holds the head in Bedrock entity UVs
    head_box = canvas.opaque_bbox(bx0, by0, bx0 + max(8, bw // 2), by0 + max(8, bh // 2))
    if not head_box:
        head_box = bbox
    hx0, hy0, hx1, hy1 = head_box
    hw, hh = hx1 - hx0, hy1 - hy0

    # Mini Santa cap on top edge of head block
    cap_h = max(1, min(3, hh // 5))
    canvas.fill_rect(hx0 + hw // 4, hy0, hx0 + (3 * hw) // 4, hy0 + cap_h, red_dither)
    canvas.fill_rect(hx0 + hw // 4, hy0 + cap_h, hx0 + (3 * hw) // 4, hy0 + cap_h + 1, white_fur)

    # Rudolph bright red nose near center-lower of head block
    nx = hx0 + hw // 2 - 1
    ny = hy0 + (hh * 2) // 3
    nr = 2 if w >= 64 else 1
    draw_rudolph_nose(canvas, nx, ny, nx + nr, ny + nr)

    # 2. Festive red/white/green collar + golden jingle bell across mid-body opaque strip
    cy = by0 + int(bh * 0.55)
    collar_h = 2 if h >= 32 else 1
    row_box = canvas.opaque_bbox(bx0, max(by0, cy - 2), bx1, min(by1, cy + collar_h + 3))
    if row_box:
        rx0, ry0, rx1, _ = row_box
        cx = (rx0 + rx1) // 2
        draw_collar_with_bell(canvas, rx0, ry0, rx1, ry0 + collar_h, cx)


# ==============================================================================
# Familia 4: Jefes y mobs grandes (Bufanda/lazo rojo-dorado + corona + escarcha)
# ==============================================================================
def add_frost_sparkles(canvas: SafePixelCanvas, step: int = 5) -> None:
    """Aplica destellos pixel-art de escarcha/nieve en bordes superiores de zonas opacas."""
    w, h = canvas.w, canvas.h
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if not canvas.is_paintable(x, y):
                continue
            # Upper edge of an opaque UV island (pixel above is transparent)
            if canvas.px[x, y - 1][3] == 0 and (x % step == 0):
                canvas.put(x, y, FROST_WHITE)
                if canvas.is_paintable(x, y + 1):
                    canvas.blend(x, y + 1, FROST_ICE, 0.55)


def style_boss_large(canvas: SafePixelCanvas, rel: str, skip_head_2d: bool = False) -> str:
    low = rel.lower()
    w, h = canvas.w, canvas.h

    # Iron Golem (128x128)
    if "iron_golem" in low and w == 128 and h == 128:
        if not skip_head_2d:
            # Head (0..32, 0..18): top (8..16, 0..8)
            canvas.fill_rect(8, 0, 16, 8, red_dither)
            canvas.fill_rect(11, 3, 13, 5, white_fur)
            canvas.fill_rect(0, 8, 32, 11, red_dither)
            canvas.fill_rect(0, 11, 32, 13, white_fur)
        # Torso scarf (0..58, 51..55)
        canvas.fill_rect(0, 51, 58, 55, scarf_pattern)
        draw_gift_bow(canvas, 20, 56, 3)
        add_frost_sparkles(canvas, step=4)
        return "boss_body_3d_hat_iron_golem" if skip_head_2d else "boss_iron_golem"

    # Snow Golem (64x64)
    if "snow_golem" in low and w == 64 and h == 64:
        if not skip_head_2d:
            # Head (0..32, 0..16)
            canvas.fill_rect(8, 0, 16, 8, red_dither)
            canvas.fill_rect(0, 8, 32, 10, red_dither)
            canvas.fill_rect(0, 10, 32, 11, white_fur)
        # Torso festive scarf (0..44, 26..29)
        canvas.fill_rect(0, 26, 44, 29, scarf_pattern)
        canvas.fill_rect(14, 29, 17, 34, red_dither)
        canvas.put(15, 34, GOLD_BRIGHT)
        add_frost_sparkles(canvas, step=5)
        return "boss_body_3d_hat_snow_golem" if skip_head_2d else "boss_snow_golem"

    # Wither (64x64)
    if "wither" in low and w == 64 and h == 64:
        # Center head (0..32, 0..16) + side heads (32..56, 0..12)
        canvas.fill_rect(8, 0, 16, 8, red_dither)
        canvas.fill_rect(0, 8, 32, 10, red_dither)
        canvas.fill_rect(0, 10, 32, 11, white_fur)
        canvas.fill_rect(38, 0, 44, 6, red_dither)
        canvas.fill_rect(32, 6, 56, 8, white_fur)
        # Spine festive ribbon (0..28, 22..25)
        canvas.fill_rect(0, 22, 28, 25, lambda x, y: ribbon_gold_red(x, y, center_y=23))
        add_frost_sparkles(canvas, step=4)
        return "boss_wither"

    # Ender Dragon (256x256 .tga)
    if "dragon" in low and w == 256 and h == 256:
        # Head region (~112..176, 30..62) & Body (~0..120, 0..64)
        canvas.fill_rect(128, 30, 144, 46, red_dither)
        canvas.fill_rect(112, 46, 176, 50, white_fur)
        # Festive red-gold sash across body
        canvas.fill_rect(0, 24, 112, 30, lambda x, y: ribbon_gold_red(x, y, center_y=26))
        draw_gift_bow(canvas, 48, 27, 5)
        add_frost_sparkles(canvas, step=6)
        return "boss_ender_dragon"

    # Guardian / Elder Guardian (64x64)
    if "guardian" in low and w == 64 and h == 64:
        # Top & sides band (keeping big center eye 16..28, 16..28 clear!)
        canvas.fill_rect(16, 0, 28, 12, red_dither)
        draw_gift_bow(canvas, 22, 6, 3)
        canvas.fill_rect(0, 12, 64, 15, white_fur)
        canvas.fill_rect(0, 28, 64, 30, scarf_pattern)
        add_frost_sparkles(canvas, step=4)
        return "boss_guardian"

    # Warden / Ravager / Breeze / Creaking (adaptive boss treatment)
    bbox = canvas.opaque_bbox()
    if bbox:
        bx0, by0, bx1, by1 = bbox
        bw, bh = bx1 - bx0, by1 - by0
        # Red-white festive crown on top-left head region
        head_box = canvas.opaque_bbox(bx0, by0, bx0 + max(16, bw // 2), by0 + max(16, bh // 3))
        if head_box:
            hx0, hy0, hx1, hy1 = head_box
            cap_h = max(2, min(6, (hy1 - hy0) // 4))
            canvas.fill_rect(hx0, hy0, hx1, hy0 + cap_h, red_dither)
            canvas.fill_rect(hx0, hy0 + cap_h, hx1, hy0 + cap_h + 2, white_fur)
        # Red-gold festive sash across torso
        sy = by0 + int(bh * 0.48)
        sh = max(2, min(5, bh // 20))
        canvas.fill_rect(bx0, sy, bx1, sy + sh, lambda x, y: ribbon_gold_red(x, y, center_y=sy + sh // 2))
        draw_gift_bow(canvas, (bx0 + bx1) // 2, sy + sh // 2, max(2, sh))
        add_frost_sparkles(canvas, step=4 if w >= 64 else 3)
    return "boss_festive_frost"


# ==============================================================================
# Familia 5: Acuáticos, artrópodos y fallback garantizado (100% cobertura)
# ==============================================================================
def style_spider(canvas: SafePixelCanvas) -> str:
    """Regla UV dedicada para spider.tga y cave_spider.tga (64x32):
    - Confina el diseño estrictamente a las islas UV reales de cabeza, cuello y abdomen
      (nunca pinta zonas de fondo sin UV).
    - Evita la región emisiva de ojos (x=39..48, y=12..16) y preserva alpha exacto."""
    # Cabeza (8x8x8 en UV [32, 4]): cara superior (40..48, 4..12)
    canvas.fill_rect(40, 4, 48, 11, red_dither)
    canvas.fill_rect(40, 11, 48, 12, white_fur)
    for px, py in ((43, 7), (44, 7), (43, 8), (44, 8)):
        canvas.put(px, py, WHITE_PURE if (px + py) % 2 == 0 else WHITE_SHADE)
    # Borde blanco en laterales/trasera de la cabeza (excluyendo cara frontal de ojos x=39..48)
    canvas.fill_rect(32, 12, 39, 13, white_fur)
    canvas.fill_rect(49, 12, 64, 13, white_fur)

    # Cuello / body0 (6x6x6 en UV [0, 0]): bufanda festiva en laterales (0..24, 8..10) + cascabel
    canvas.fill_rect(0, 8, 24, 10, scarf_pattern)
    canvas.put(8, 10, GOLD_HI)
    canvas.put(9, 10, GOLD_BRIGHT)
    canvas.put(8, 11, GOLD_BRIGHT)
    canvas.put(9, 11, GOLD_DARK)

    # Abdomen / body1 (10x8x12 en UV [0, 12]): lazo festivo en la cara superior (12..22, 12..24)
    canvas.fill_rect(16, 12, 18, 24, lambda x, y: ribbon_gold_red(x, y, center_x=16))
    canvas.fill_rect(12, 17, 22, 19, lambda x, y: ribbon_gold_red(x, y, center_y=17))
    draw_gift_bow(canvas, 17, 18, 2)
    return "festive_spider_uv_safe"


def style_fallback(canvas: SafePixelCanvas, rel: str) -> str:
    low = rel.lower()
    w, h = canvas.w, canvas.h
    if "spider" in low and w == 64 and h == 32:
        return style_spider(canvas)
    bbox = canvas.opaque_bbox()
    if not bbox:
        return "empty_transparent_skipped"

    bx0, by0, bx1, by1 = bbox
    bw, bh = bx1 - bx0, by1 - by0

    # 1. Mini Santa cap trim on upper opaque block
    cap_h = max(1, min(3, bh // 8))
    canvas.fill_rect(bx0, by0, min(bx1, bx0 + max(4, bw // 2)), by0 + cap_h, red_dither)
    canvas.fill_rect(bx0, by0 + cap_h, min(bx1, bx0 + max(4, bw // 2)), by0 + cap_h + 1, white_fur)

    # 2. Festive red-white-green ribbon band across middle opaque strip
    my = by0 + bh // 2
    band_h = 2 if h >= 32 else 1
    canvas.fill_rect(bx0, my, bx1, my + band_h, scarf_pattern)

    # 3. Golden jingle bell pixel cluster at center of ribbon
    cx = (bx0 + bx1) // 2
    canvas.put(cx, my, GOLD_HI)
    canvas.put(cx + 1, my, GOLD_BRIGHT)
    if band_h >= 2:
        canvas.put(cx, my + 1, GOLD_BRIGHT)
        canvas.put(cx + 1, my + 1, GOLD_DARK)

    return "festive_seal_fallback"


# ==============================================================================
# Clasificación por familias
# ==============================================================================
HUMANOID_KEYS = (
    "zombie/",
    "villager/",
    "villager2/",
    "zombie_villager/",
    "zombie_villager2/",
    "pillager",
    "vindicator",
    "wandering_trader",
    "witch",
    "illager/evoker",
    "piglin/",
    "enderman/",
    "skeleton/",
    "parched/",
    "allay/",
    "vex/",
    "copper_golem/",
    "blaze",
)

GIFT_KEYS = (
    "creeper/",
    "shulker/",
    "slime/",
    "sulfur_cube/",
    "ghast/",
    "happy_ghast/",
    "chest/",
)

ANIMAL_KEYS = (
    "cow/",
    "pig/",
    "sheep/",
    "chicken",
    "wolf/",
    "cat/",
    "fox/",
    "horse/",
    "horse2/",
    "llama/",
    "camel/",
    "camel_husk/",
    "goat/",
    "rabbit/",
    "panda/",
    "polar_bear",
    "polarbear",
    "sniffer/",
    "armadillo",
    "bee/",
    "frog/",
    "turtle/",
    "sea_turtle",
    "axolotl/",
    "dolphin",
    "parrot/",
    "bat",
    "strider/",
    "hoglin/",
    "zoglin/",
    "frostbite/",
)

BOSS_KEYS = (
    "iron_golem",
    "snow_golem",
    "illager/ravager",
    "warden/",
    "wither_boss/",
    "dragon/",
    "guardian",
    "breeze/",
    "creaking/",
)

FAMILY_LABELS = {
    "humanoid": "1. Humanoides estándar",
    "living_gifts": "2. Regalos vivientes (cúbicos y cofres)",
    "animals_mounts": "3. Animales y monturas",
    "bosses_large": "4. Jefes y mobs grandes",
    "aquatic_arthropods": "5. Acuáticos, artrópodos y restantes",
}


def classify_mob(rel: str) -> str:
    low = rel.lower()
    if any(k in low for k in BOSS_KEYS):
        return "bosses_large"
    if any(k in low for k in GIFT_KEYS):
        return "living_gifts"
    if any(k in low for k in HUMANOID_KEYS):
        return "humanoid"
    if any(k in low for k in ANIMAL_KEYS):
        return "animals_mounts"
    return "aquatic_arthropods"


def process_texture(src_path: Path, dst_path: Path, rel: str) -> Tuple[str, str, int, Tuple[int, int]]:
    family = classify_mob(rel)
    ext = src_path.suffix.lower()

    with Image.open(src_path) as raw:
        # En .tga de Bedrock, alpha < 255 puede ser máscara emisiva o de tinte; lo preservamos intacto.
        canvas = SafePixelCanvas(raw, preserve_partial_alpha=(ext == ".tga"))

    skip_head_2d = has_3d_head_accessory(rel)

    if family == "humanoid":
        method = style_humanoid(canvas, rel, skip_head_2d=skip_head_2d)
    elif family == "living_gifts":
        method = style_living_gift(canvas, rel, skip_head_2d=skip_head_2d)
    elif family == "animals_mounts":
        method = style_animal(canvas, rel, skip_head_2d=skip_head_2d)
    elif family == "bosses_large":
        method = style_boss_large(canvas, rel, skip_head_2d=skip_head_2d)
    else:
        method = style_fallback(canvas, rel)

    # Garantía de cobertura: si una textura válida tuvo 0 píxeles tocados por UV distinta, aplicar fallback
    if canvas.modified_pixels == 0:
        method = style_fallback(canvas, rel)

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    if ext == ".tga":
        canvas.img.save(dst_path, format="TGA", compression="tga_rle")
    else:
        canvas.img.save(dst_path, format="PNG", optimize=True)

    return family, method, canvas.modified_pixels, (canvas.w, canvas.h)


# ==============================================================================
# Generación de reporte Markdown y hoja de contacto visual (Preview Grid)
# ==============================================================================
PREVIEW_PRIORITY = [
    "zombie/zombie.png",
    "zombie/drowned.tga",
    "skeleton/skeleton.png",
    "skeleton/wither_skeleton.png",
    "villager2/villager.png",
    "pillager.png",
    "witch.png",
    "enderman/enderman.tga",
    "piglin/piglin.png",
    "allay/allay.png",
    "creeper/creeper.png",
    "shulker/shulker_red.png",
    "shulker/shulker_purple.png",
    "slime/slime.png",
    "slime/magmacube.tga",
    "ghast/ghast.png",
    "chest/normal.png",
    "chest/ender.png",
    "cow/cow.png",
    "pig/pig.png",
    "sheep/sheep.tga",
    "chicken.png",
    "wolf/wolf.png",
    "cat/calico.png",
    "fox/fox.png",
    "horse2/horse_brown.png",
    "bee/bee.png",
    "axolotl/axolotl_pink.png",
    "panda/panda.png",
    "iron_golem/iron_golem.png",
    "snow_golem.png",
    "warden/warden.png",
    "wither_boss/wither.png",
    "dragon/dragon.tga",
    "guardian.png",
    "spider/spider.tga",
]


def build_preview_sheet(out_root: Path, processed_rels: List[str], preview_path: Path) -> int:
    available = set(processed_rels)
    chosen = [r for r in PREVIEW_PRIORITY if r in available]
    if len(chosen) < 36:
        for r in processed_rels:
            if r not in chosen:
                chosen.append(r)
            if len(chosen) >= 36:
                break
    chosen = chosen[:36]

    cols = 6
    rows = math.ceil(len(chosen) / cols)
    tile_w, tile_h = 160, 140
    pad = 12
    header_h = 44

    sheet = Image.new(
        "RGBA",
        (cols * (tile_w + pad) + pad, header_h + rows * (tile_h + pad) + pad),
        (18, 24, 36, 255),
    )
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default()
    draw.text(
        (pad, 14),
        f"FCX Navidad (Fase 5A) - Muestra de {len(chosen)}/{len(processed_rels)} texturas vanilla generadas",
        fill=(248, 248, 252, 255),
        font=font,
    )

    for idx, rel in enumerate(chosen):
        c = idx % cols
        r = idx // cols
        x0 = pad + c * (tile_w + pad)
        y0 = header_h + pad + r * (tile_h + pad)

        # Card background with checkerboard for transparency inspection
        draw.rectangle([x0, y0, x0 + tile_w, y0 + tile_h], fill=(32, 40, 56, 255), outline=(72, 86, 112, 255))
        box_w, box_h = tile_w - 12, tile_h - 32
        bx, by = x0 + 6, y0 + 6
        for cy in range(by, by + box_h, 8):
            for cx in range(bx, bx + box_w, 8):
                chk = (44, 52, 68, 255) if ((cx // 8 + cy // 8) % 2 == 0) else (36, 44, 58, 255)
                draw.rectangle([cx, cy, min(cx + 8, bx + box_w), min(cy + 8, by + box_h)], fill=chk)

        with Image.open(out_root / rel) as im:
            im_rgba = im.convert("RGBA")
            scale = min(box_w / im_rgba.width, box_h / im_rgba.height)
            nw = max(1, int(im_rgba.width * scale))
            nh = max(1, int(im_rgba.height * scale))
            resized = im_rgba.resize((nw, nh), Image.Resampling.NEAREST)
            px = bx + (box_w - nw) // 2
            py = by + (box_h - nh) // 2
            sheet.alpha_composite(resized, (px, py))

        label = rel if len(rel) <= 24 else "..." + rel[-21:]
        draw.text((x0 + 6, y0 + tile_h - 20), label, fill=(230, 238, 248, 255), font=font)

    preview_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(preview_path, format="PNG", optimize=True)
    return len(chosen)


def write_report(
    report_path: Path,
    records: List[dict],
    excluded_counts: Counter,
    total_bytes: int,
) -> None:
    by_family: Dict[str, List[dict]] = defaultdict(list)
    for rec in records:
        by_family[rec["family"]].append(rec)

    lines = [
        "# Reporte de Texturas Navideñas — Fase 5A (`christmas_event_rp`)",
        "",
        f"- **Total de texturas generadas:** `{len(records)}`",
        f"- **Peso total de texturas generadas:** `{total_bytes / 1024:.1f} KB` (`{total_bytes / (1024 * 1024):.2f} MB`)",
        f"- **Formatos respetados:** `.png` (`{sum(1 for r in records if r['rel'].endswith('.png'))}`) y `.tga` (`{sum(1 for r in records if r['rel'].endswith('.tga'))}`)",
        "",
        "## Resumen por Familia",
        "",
        "| Familia | Texturas | Métodos aplicados |",
        "| --- | ---: | --- |",
    ]
    for fam_key, fam_label in FAMILY_LABELS.items():
        items = by_family.get(fam_key, [])
        methods = Counter(r["method"] for r in items)
        m_str = ", ".join(f"`{k}` ({v})" for k, v in methods.most_common())
        lines.append(f"| {fam_label} | {len(items)} | {m_str or '-'} |")

    lines += [
        "",
        "## Exclusiones de seguridad (PBR, no-mobs y capas auxiliares)",
        "",
        "| Categoría excluida | Archivos omitidos |",
        "| --- | ---: |",
    ]
    for reason, cnt in excluded_counts.most_common():
        lines.append(f"| `{reason}` | {cnt} |")

    lines += [
        "",
        "## Detalle de Texturas Procesadas",
        "",
        "| Ruta relativa (`textures/entity/...`) | Familia | Dimensiones | Método | Píxeles tematizados |",
        "| --- | --- | --- | --- | ---: |",
    ]
    for rec in sorted(records, key=lambda r: (r["family"], r["rel"])):
        w, h = rec["size"]
        lines.append(
            f"| `{rec['rel']}` | {FAMILY_LABELS[rec['family']]} | {w}x{h} | `{rec['method']}` | {rec['pixels']} |"
        )

    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Genera texturas navideñas pixel-art para todos los mobs vanilla.")
    parser.add_argument(
        "--source",
        default=".tmp/bedrock-samples/resource_pack/textures/entity",
        help="Carpeta fuente de textures/entity de bedrock-samples",
    )
    parser.add_argument(
        "--output",
        default="resource_packs/christmas_event_rp/textures/entity",
        help="Carpeta destino dentro del Resource Pack",
    )
    parser.add_argument(
        "--report",
        default="docs/christmas_mobs_report.md",
        help="Ruta del reporte Markdown generado",
    )
    parser.add_argument(
        "--preview",
        default="docs/christmas_mobs_preview.png",
        help="Ruta de la hoja de contacto PNG generada",
    )
    args = parser.parse_args()

    src_root = Path(args.source)
    out_root = Path(args.output)
    if not src_root.is_dir():
        print(f"ERROR: No existe la carpeta fuente '{src_root}'.", file=sys.stderr)
        return 1

    records: List[dict] = []
    excluded_counts: Counter = Counter()
    total_bytes = 0

    for dp, _, filenames in os.walk(src_root):
        for fname in sorted(filenames):
            src_path = Path(dp) / fname
            rel = src_path.relative_to(src_root).as_posix()
            ok, reason = should_process(rel)
            if not ok:
                excluded_counts[reason] += 1
                continue

            dst_path = out_root / rel
            family, method, pixels, size = process_texture(src_path, dst_path, rel)
            total_bytes += dst_path.stat().st_size
            records.append(
                {
                    "rel": rel,
                    "family": family,
                    "method": method,
                    "pixels": pixels,
                    "size": size,
                }
            )

    write_report(Path(args.report), records, excluded_counts, total_bytes)
    preview_count = build_preview_sheet(out_root, [r["rel"] for r in records], Path(args.preview))

    print(f"OK: {len(records)} texturas navideñas generadas en {out_root}")
    print(f"Peso total texturas: {total_bytes / 1024:.1f} KB ({total_bytes / (1024 * 1024):.2f} MB)")
    print(f"Reporte: {args.report}")
    print(f"Preview ({preview_count} muestras): {args.preview}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
