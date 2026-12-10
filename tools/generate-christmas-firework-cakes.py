#!/usr/bin/env python3
"""
Generador reproducible (Fase 9A+ v1.11.0) de Cajas / Baterías Pirotécnicas 3D
por Niveles (5 variantes, incl. Batería Imperial Exclusiva de 1,000 Tiros) y
9 Partículas Emisivas Dinámicas con MolangVariableMap (particles_add)
para Minecraft Bedrock Edition (BDS 1.26.x, cero toggles experimentales).

Genera:
  - 5 íconos pixel-art 16x16 (textures/items/fcx_bateria_*.png) + item_texture.json
  - 1 atlas 128x256 pixel-art compartido (textures/entity/fcx/firework_cakes.png)
  - 5 geometrías 3D per-face UV compactas (models/entity/fcx_firework_cake.geo.json):
      0 = fcx:bateria_chica         (100 Tiros, ~0.75x0.65b, matriz 3x3 morteros)
      1 = fcx:bateria_mediana       (200 Tiros, ~1.0x0.80b, matriz 5x5 morteros + asas)
      2 = fcx:bateria_grande        (300 Tiros, ~1.25x0.95b, cajón madera + morteros en abanico)
      3 = fcx:bateria_suprema       (500 Tiros, ~1.65x1.15b, 3 módulos + fan racks + corona + consola)
      4 = fcx:bateria_imperial_1000 (1,000 Tiros, ~2.20x1.35b, 4 módulos + tarima oro + corona + placa 1000)
  - Animaciones (animations/fcx_firework_cake.animation.json): idle_fuse + firing
  - Render Controller + Client Entity + Behavior Entity (fcx:firework_cake)
  - 9 partículas emisivas (.particle.json 1.10.0, particles_add) con MolangVariableMap
  - 5 ítems BP (1.21.50 con minecraft:display_name) + 5 recetas de crafteo (1.20.10)
  - Traducciones duales (RP y BP, UTF-8 sin BOM)
  - Panel QA 3D per-texel en docs/qa_audit/phase9_imperial_1000_cakes.png
"""

import json
import math
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RP_DIR = os.path.join(ROOT, "resource_packs", "christmas_event_rp")
BP_DIR = os.path.join(ROOT, "behavior_packs", "christmas_event_addon")

RP_ITEMS_TEX = os.path.join(RP_DIR, "textures", "items")
RP_FCX_TEX = os.path.join(RP_DIR, "textures", "entity", "fcx")
RP_PARTICLES = os.path.join(RP_DIR, "particles")
RP_MODELS = os.path.join(RP_DIR, "models", "entity")
RP_ANIMS = os.path.join(RP_DIR, "animations")
RP_RCS = os.path.join(RP_DIR, "render_controllers")
RP_ENTITIES = os.path.join(RP_DIR, "entity")

BP_ITEMS = os.path.join(BP_DIR, "items")
BP_ENTITIES = os.path.join(BP_DIR, "entities")
BP_RECIPES = os.path.join(BP_DIR, "recipes")

QA_DIR = os.path.join(ROOT, "docs", "qa_audit")

for d in (
    RP_ITEMS_TEX, RP_FCX_TEX, RP_PARTICLES,
    RP_MODELS, RP_ANIMS, RP_RCS, RP_ENTITIES,
    BP_ITEMS, BP_ENTITIES, BP_RECIPES, QA_DIR,
):
    os.makedirs(d, exist_ok=True)


def clamp(v):
    return max(0, min(255, int(round(v))))


def shade(rgb, f):
    return (clamp(rgb[0] * f), clamp(rgb[1] * f), clamp(rgb[2] * f), 255)


def hnoise(x, y, seed=0):
    n = (x * 73856093) ^ (y * 19349663) ^ (seed * 83492791)
    n = ((n >> 13) ^ n) * 1274126177
    return ((n >> 16) ^ n) & 255


def write_json(path, data, compact=False):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        if compact:
            json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
        else:
            json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def tile_uv_128(col, row, top_col=None, top_row=None, front_col=None, front_row=None):
    """Grilla 4x4 de tiles 32x32 dentro de 128x128 con soporte de frente y tapa."""
    side = {"uv": [col * 32 + 1, row * 32 + 1], "uv_size": [30, 30]}
    top = (
        {"uv": [top_col * 32 + 1, top_row * 32 + 1], "uv_size": [30, 30]}
        if (top_col is not None and top_row is not None)
        else side
    )
    front = (
        {"uv": [front_col * 32 + 1, front_row * 32 + 1], "uv_size": [30, 30]}
        if (front_col is not None and front_row is not None)
        else side
    )
    return {
        "north": dict(front),
        "south": dict(front),
        "east": dict(side),
        "west": dict(side),
        "up": dict(top),
        "down": dict(top),
    }


def cube(origin, size, uv, rot=None, piv=None):
    c = {
        "origin": [round(float(v), 3) for v in origin],
        "size": [round(float(v), 3) for v in size],
        "uv": uv,
    }
    if rot is not None:
        c["rotation"] = [round(float(v), 3) for v in rot]
    if piv is not None:
        c["pivot"] = [round(float(v), 3) for v in piv]
    return c


def fill_tile(px, col, row, size, fn):
    ox, oy = col * size, row * size
    for y in range(size):
        for x in range(size):
            px[ox + x, oy + y] = fn(x, y)


# =========================================================================
# 1. 4 ÍCONOS PIXEL-ART 16x16 + ACTUALIZACIÓN DE item_texture.json
# =========================================================================

def draw_pixel_art(grid, palette, out_path):
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = img.load()
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            if ch in palette:
                px[x, y] = palette[ch]
    img.save(out_path, optimize=True)
    return img


def generate_item_icons():
    icons = {}

    # 1. Batería Chica (caja roja/dorada compacta con 3 tubos visibles + estrella + mecha)
    chica_grid = [
        "...........y....",
        "..........YW....",
        ".........k......",
        "....ksksksk.....",
        "....kSkSkSk.....",
        "...kYYYYYYYk....",
        "...kRRRRRRRk....",
        "...kRRrYrRRk....",
        "...kRRYyYRRk....",
        "...kRRrYrRRk....",
        "...kYYYYYYYk....",
        "...kRRRRRRRk....",
        "...krrRRRrrk....",
        "...kkkkkkkkk....",
        "................",
        "................",
    ]
    chica_pal = {
        "k": (38, 20, 22, 255),
        "R": (206, 30, 38, 255),
        "r": (162, 20, 28, 255),
        "Y": (244, 196, 46, 255),
        "y": (255, 240, 140, 255),
        "W": (255, 252, 232, 255),
        "s": (214, 222, 232, 255),
        "S": (148, 158, 174, 255),
    }
    icons["fcx_bateria_chica"] = draw_pixel_art(
        chica_grid, chica_pal, os.path.join(RP_ITEMS_TEX, "fcx_bateria_chica.png")
    )

    # 2. Batería Mediana (caja verde/rojo/dorado más ancha, 5 tubos, asas laterales)
    med_grid = [
        "............y...",
        "...........YW...",
        "..........k.....",
        "..ksksksksksk...",
        "..kSkSkSkSkSk...",
        "..kYYYYYYYYYk...",
        ".tkGGGGGGGGGkt..",
        ".tkGGGYyYGGGkt..",
        "..kYYYYYYYYYk...",
        "..kRRRRRRRRRk...",
        "..kRRrYYYrRRk...",
        "..kGGGGGGGGGk...",
        "..kggGGGGGggk...",
        "..kkkkkkkkkkk...",
        "................",
        "................",
    ]
    med_pal = {
        "k": (32, 24, 22, 255),
        "G": (24, 146, 58, 255),
        "g": (16, 108, 42, 255),
        "R": (212, 32, 42, 255),
        "r": (164, 20, 28, 255),
        "Y": (246, 198, 48, 255),
        "y": (255, 242, 148, 255),
        "W": (255, 252, 232, 255),
        "s": (216, 224, 234, 255),
        "S": (146, 156, 172, 255),
        "t": (196, 156, 98, 255),
    }
    icons["fcx_bateria_mediana"] = draw_pixel_art(
        med_grid, med_pal, os.path.join(RP_ITEMS_TEX, "fcx_bateria_mediana.png")
    )

    # 3. Batería Grande (cajón de madera de feria con morteros en abanico + panel tricolor)
    gde_grid = [
        "..y..........y..",
        ".YW.s.s.s.s.WY..",
        "..k.S.S.S.S.k...",
        ".kskSkSkSkSksk..",
        ".kBBBBBBBBBBBk..",
        ".kBGGGGGGGGGBk..",
        ".kBWWWWWWWWWBk..",
        ".kBRRRRRRRRRBk..",
        ".kBYYYYYYYYYBk..",
        ".kBbybybybybBk..",
        ".kBBBBBBBBBBBk..",
        ".kbbBBBBBBBbbk..",
        "..kkkkkkkkkkk...",
        "..kk.......kk...",
        "................",
        "................",
    ]
    gde_pal = {
        "k": (34, 22, 16, 255),
        "B": (154, 102, 54, 255),
        "b": (108, 68, 34, 255),
        "G": (24, 152, 60, 255),
        "W": (244, 246, 252, 255),
        "R": (216, 30, 38, 255),
        "Y": (246, 198, 44, 255),
        "y": (255, 242, 138, 255),
        "s": (218, 226, 236, 255),
        "S": (144, 154, 170, 255),
    }
    icons["fcx_bateria_grande"] = draw_pixel_art(
        gde_grid, gde_pal, os.path.join(RP_ITEMS_TEX, "fcx_bateria_grande.png")
    )

    # 4. Batería Suprema (módulo monumental oscuro con alas en abanico, herrajes oro y corona)
    sup_grid = [
        ".......yW.......",
        ".s....sYYs....s.",
        ".Sk..kSkSkk..kS.",
        "kSkSkYYYYYYkSkSk",
        "kDMkYDDDDDDYkMDk",
        "kDMkYDYyYyDYkMDk",
        "kDYkYDYYYYDYkYDk",
        "kDMkYDRRRRDYkMDk",
        "kDMkYDDCCDDYkMDk",
        "kDYkYDDCCDDYkYDk",
        "kDDkYDDDDDDYkDDk",
        "kYYkYYYYYYYYkYYk",
        ".kkkkkkkkkkkkkk.",
        "..kk........kk..",
        "................",
        "................",
    ]
    sup_pal = {
        "k": (26, 16, 18, 255),
        "D": (78, 44, 34, 255),
        "M": (112, 62, 46, 255),
        "Y": (250, 204, 52, 255),
        "y": (255, 244, 154, 255),
        "W": (255, 255, 242, 255),
        "R": (214, 26, 44, 255),
        "C": (62, 224, 255, 255),
        "s": (222, 230, 242, 255),
        "S": (148, 160, 178, 255),
    }
    icons["fcx_bateria_suprema"] = draw_pixel_art(
        sup_grid, sup_pal, os.path.join(RP_ITEMS_TEX, "fcx_bateria_suprema.png")
    )

    # 5. Batería Imperial 1,000 Tiros (tarima real carmesí/negro/oro + corona + doble abanico + glint)
    imp_grid = [
        "..y...WYYW...y..",
        ".YW..sYYYYs..WY.",
        "..k.kskskskk.k..",
        "skSkYYYYYYYYkSks",
        "kRYkYKKKKKKYkYRk",
        "kRYkYKYYYYKYkYRk",
        "kRKkYKCRRCKYkKRk",
        "kRYkYKKKKKKYkYRk",
        "kRKkYKYyYyKYkKRk",
        "kRYkYKRRRRKYkYRk",
        "kRKkYKKCCKKYkKRk",
        "kYYkYYYYYYYYkYYk",
        "kKKKKKKKKKKKKKKk",
        "kYYYYYYYYYYYYYYk",
        ".kk..........kk.",
        "................",
    ]
    imp_pal = {
        "k": (18, 12, 16, 255),
        "K": (36, 24, 30, 255),
        "R": (198, 20, 38, 255),
        "Y": (252, 204, 46, 255),
        "y": (255, 246, 160, 255),
        "W": (255, 255, 244, 255),
        "C": (72, 236, 255, 255),
        "s": (232, 238, 248, 255),
        "S": (140, 152, 170, 255),
    }
    icons["fcx_bateria_imperial_1000"] = draw_pixel_art(
        imp_grid, imp_pal, os.path.join(RP_ITEMS_TEX, "fcx_bateria_imperial_1000.png")
    )

    # Actualizar textures/item_texture.json preservando entradas existentes
    it_path = os.path.join(RP_DIR, "textures", "item_texture.json")
    with open(it_path, "r", encoding="utf-8") as f:
        it_data = json.load(f)
    td = it_data.setdefault("texture_data", {})
    for key in icons:
        td[key] = {"textures": [f"textures/items/{key}"]}
    write_json(it_path, it_data)

    return icons


# =========================================================================
# 2. ATLAS 128x256 COMPARTIDO PIXEL-ART (4x8 TILES DE 32x32, 20 ACTIVOS)
# =========================================================================

def generate_cake_atlas():
    img = Image.new("RGBA", (128, 256), (0, 0, 0, 255))
    px = img.load()

    RED = (206, 28, 38)
    GREEN = (24, 144, 56)
    GOLD = (244, 196, 44)
    CREAM = (244, 242, 232)
    OAK = (164, 114, 62)
    MAHOG = (82, 46, 34)
    IRON = (64, 70, 82)
    FOIL = (212, 220, 232)
    KRAFT = (176, 134, 86)

    def ao_border(x, y, s=32):
        edge = min(x, y, s - 1 - x, s - 1 - y)
        if edge == 0:
            return 0.68
        if edge == 1:
            return 0.84
        return 1.0

    # (0,0) Papel festivo Rojo/Dorado + Etiqueta de Estrella (Batería Chica)
    def t_chica_side(x, y):
        n = 0.94 + (hnoise(x, y, 11) % 6) * 0.02
        ao = ao_border(x, y)
        if y in (1, 2, 29, 30) or x in (1, 2, 29, 30):
            return shade(GOLD, (0.95 + ((x + y) % 3) * 0.06) * ao)
        # Sello central dorado con estrella
        dx, dy = x - 15.5, y - 15.5
        dist = math.hypot(dx, dy)
        if dist < 9.5:
            ang = math.atan2(dy, dx)
            star_r = 4.6 + 2.8 * math.cos(5.0 * (ang + math.pi / 2.0))
            if dist < star_r:
                return shade((255, 244, 152), 1.05 - dist * 0.02)
            if dist > 8.2:
                return shade(GOLD, 0.95)
            return shade((148, 18, 26), n)
        # Rayas diagonales sutiles de papel festivo
        stripe = 1.08 if ((x + y) % 8 < 2) else 0.96
        return shade(RED, stripe * n * ao)

    # (1,0) Bandas Verde/Rojo/Dorado + Calcomanía Pirotécnica (Batería Mediana)
    def t_med_side(x, y):
        n = 0.94 + (hnoise(x, y, 22) % 6) * 0.02
        ao = ao_border(x, y)
        if x < 3 or x >= 29 or y < 2 or y >= 30:
            return shade(GOLD, (0.92 + ((x + y) % 2) * 0.1) * ao)
        if y in (10, 11, 20, 21):
            return shade(GOLD, 1.02 * ao)
        # Estallido pirotécnico pixel-art en el centro
        dx, dy = x - 15.5, y - 15.5
        dist = math.hypot(dx, dy)
        if dist < 8.5:
            ang = math.atan2(dy, dx)
            ray = abs(math.sin(ang * 4.0))
            if dist < 2.2:
                return (255, 252, 220, 255)
            if ray < 0.24 and dist < 7.8:
                return shade((255, 214, 62), 1.08 - dist * 0.03)
        if y < 10:
            return shade(GREEN, n * ao * (1.06 if (x % 4 == 0) else 0.97))
        if y < 20:
            return shade(RED, n * ao)
        return shade(GREEN, n * ao * 0.94)

    # (2,0) Cajón Madera Profesional + Panel Tricolor + Franja Advertencia (Batería Grande)
    def t_gde_side(x, y):
        n = 0.93 + (hnoise(x // 2, y, 33) % 7) * 0.022
        ao = ao_border(x, y)
        # Marco exterior de madera con tornillos
        if x < 4 or x >= 28 or y < 4 or y >= 28:
            if (x in (2, 29)) and (y in (2, 15, 29)):
                return shade(IRON, 1.15)
            plank = 0.90 if (y % 6 == 0 or x % 8 == 0) else 1.04
            return shade(OAK, plank * n * ao)
        # Franja inferior de advertencia amarilla/negra
        if 23 <= y <= 27:
            hazard = ((x + y) // 3) % 2 == 0
            return shade((246, 198, 36) if hazard else (34, 30, 28), 0.98 * ao)
        # Panel tricolor mexicano en el centro
        if x < 12:
            return shade(GREEN, n * 0.98)
        if x < 20:
            # Sello dorado central sobre blanco
            if math.hypot(x - 15.5, y - 13.0) < 3.4:
                return shade(GOLD, 1.05)
            return shade(CREAM, n * 0.96)
        return shade(RED, n * 0.98)

    # (3,0) Madera Oscura Monumental + Herrajes Dorados + Corona Real (Batería Suprema Frente)
    def t_sup_front(x, y):
        n = 0.92 + (hnoise(x, y // 2, 44) % 7) * 0.025
        ao = ao_border(x, y)
        # Marco dorado ornamentado
        if x < 3 or x >= 29 or y < 3 or y >= 29:
            rivet = 1.18 if ((x in (1, 30) and y % 5 == 1) or (y in (1, 30) and x % 5 == 1)) else 0.96
            return shade(GOLD, rivet * ao)
        # Escudo carmesí central con corona dorada (posicionada arriba para no chocar con consola)
        if 5 <= x <= 26 and 4 <= y <= 19:
            if x in (5, 26) or y in (4, 19):
                return shade(GOLD, 1.04)
            # Corona pixel-art (y=7..16, x=9..22)
            in_base = (13 <= y <= 16) and (9 <= x <= 22)
            in_left = (7 <= y <= 13) and (9 <= x <= 12) and (y >= 7 + (x - 9))
            in_mid = (6 <= y <= 13) and (14 <= x <= 17)
            in_right = (7 <= y <= 13) and (19 <= x <= 22) and (y >= 7 + (22 - x))
            if in_base or in_left or in_mid or in_right:
                # Joyas en la banda de la corona
                if y == 14 and x in (11, 15, 16, 20):
                    return (76, 236, 255, 255)
                return shade((255, 218, 66), 1.06 - abs(x - 15.5) * 0.02)
            return shade((132, 18, 30), n)
        plank = 0.88 if (y % 5 == 0) else 1.05
        return shade(MAHOG, plank * n * ao)

    # (0,1) Madera Oscura Lateral + Filigrana Dorada + Banderines (Batería Suprema Alas/Lados)
    def t_sup_side(x, y):
        n = 0.92 + (hnoise(x // 2, y, 55) % 7) * 0.024
        ao = ao_border(x, y)
        if x < 2 or x >= 30 or y < 2 or y >= 30:
            return shade(GOLD, 0.98 * ao)
        # Banderines festivos en la parte superior
        if 3 <= y <= 11:
            local_x = (x - 2) % 7
            tri_h = 8 - abs(local_x - 3) * 2
            if y - 3 < tri_h:
                idx = ((x - 2) // 7) % 3
                col_b = GREEN if idx == 0 else (GOLD if idx == 1 else RED)
                return shade(col_b, 1.02)
        if y == 15 or y == 16:
            return shade(GOLD, 0.95 + ((x % 4 == 0) * 0.12))
        plank = 0.90 if (x % 6 == 0) else 1.04
        return shade(MAHOG, plank * n * ao)

    # (1,1) Tubo de Mortero Lateral (Cartón Kraft + Aros Rojo/Oro + Sombreado Cilíndrico)
    def t_tube_side(x, y):
        cyl = 0.72 + 0.36 * math.sin((x + 0.5) / 32.0 * math.pi)
        n = 0.95 + (hnoise(x, y, 66) % 5) * 0.02
        if y < 4:
            return shade(FOIL, cyl * 0.98)
        if y in (4, 5, 26, 27):
            return shade(GOLD, cyl * 1.04)
        if 12 <= y <= 18:
            return shade(RED, cyl * n)
        return shade(KRAFT, cyl * n)

    # (2,1) Tapa Superior de Tubo de Mortero (Papel Aluminio / Sello Circular)
    def t_tube_top(x, y):
        dx, dy = x - 15.5, y - 15.5
        d = math.hypot(dx, dy)
        n = 0.95 + (hnoise(x, y, 77) % 6) * 0.018
        if d > 13.5:
            return shade((54, 42, 34), 0.85)
        if d > 11.2:
            return shade(KRAFT, 0.88 * n)
        if d < 3.2:
            # Sello central dorado/rojo
            return shade(RED, 1.05)
        # Pliegues radiales de papel aluminio
        ang = math.atan2(dy, dx)
        crimp = 0.90 + 0.14 * math.sin(ang * 6.0)
        return shade(FOIL, crimp * n)

    # (3,1) Herraje Dorado Metálico con Remaches
    def t_gold_trim(x, y):
        ao = ao_border(x, y)
        spec = 1.12 - abs(x - 14) / 32.0 * 0.35
        if (x in (5, 26)) and (y in (5, 26)):
            return shade((255, 246, 178), 1.05)
        return shade(GOLD, spec * ao)

    # (0,2) Cuerda / Asa Trenzada
    def t_rope(x, y):
        twist = 0.78 + 0.30 * math.sin((x + y * 1.3) * 0.9)
        return shade((204, 168, 108), twist)

    # (1,2) Cubierta Superior Festiva Roja/Oro (Baterías 1 y 2)
    def t_deck_festive(x, y):
        ao = ao_border(x, y)
        n = 0.94 + (hnoise(x, y, 88) % 5) * 0.02
        if x < 2 or x >= 30 or y < 2 or y >= 30:
            return shade(GOLD, 0.98 * ao)
        grid = 0.82 if (x % 8 == 0 or y % 8 == 0) else 1.0
        return shade((146, 24, 30), grid * n * ao)

    # (2,2) Cubierta Superior Madera Oscura + Placa Acero (Baterías 3 y 4)
    def t_deck_dark(x, y):
        ao = ao_border(x, y)
        n = 0.93 + (hnoise(x, y, 99) % 6) * 0.02
        if 4 <= x <= 27 and 4 <= y <= 27:
            grid = 0.86 if (x % 6 == 0 or y % 6 == 0) else 1.02
            return shade(IRON, grid * n * ao)
        return shade(MAHOG, n * ao)

    # (3,2) Mecha Encendida Trenzada
    def t_fuse(x, y):
        tw = 0.82 + ((x + y) % 3) * 0.12
        if y < 8:
            return shade((255, 132, 34), tw)
        return shade((96, 82, 68), tw)

    # (0,3) Chispa Luminosa de Mecha
    def t_spark(x, y):
        d = math.hypot(x - 15.5, y - 15.5)
        if d < 7.0:
            return (255, 254, 224, 255)
        if d < 12.5:
            return (255, 212, 62, 255)
        return (255, 118, 28, 255)

    # (1,3) Banderines Festivos
    def t_pennants(x, y):
        idx = (x // 8) % 4
        cols = [RED, GOLD, GREEN, (64, 220, 255)]
        n = 0.95 + (hnoise(x, y, 111) % 5) * 0.02
        if y < 4:
            return shade(GOLD, 1.08)
        return shade(cols[idx], n * (1.0 - y * 0.008))

    # (2,3) Consola de Ignición (Batería Suprema)
    def t_console(x, y):
        ao = ao_border(x, y)
        if x < 2 or x >= 30 or y < 2 or y >= 30:
            return shade(GOLD, 1.0 * ao)
        # LEDs verde, amarillo, rojo
        if 7 <= y <= 11:
            if 6 <= x <= 10:
                return (52, 244, 98, 255)
            if 13 <= x <= 18:
                return (255, 224, 62, 255)
            if 21 <= x <= 25:
                return (255, 58, 68, 255)
        # Botón central de disparo
        if 16 <= y <= 24 and 11 <= x <= 20:
            if x in (11, 20) or y in (16, 24):
                return shade(GOLD, 1.05)
            return shade(RED, 1.08)
        return shade((46, 52, 64), (0.94 + (hnoise(x, y, 121) % 5) * 0.02) * ao)

    # (3,3) Esquinero Reforzado Hierro y Latón
    def t_corner_iron(x, y):
        ao = ao_border(x, y)
        if (x in (6, 25)) and (y in (6, 15, 25)):
            return shade(GOLD, 1.12)
        return shade(IRON, (0.92 + (hnoise(x, y, 131) % 6) * 0.02) * ao)

    # (0,4) Panel Frontal IMPERIAL 1000: Carmesí/Negro/Oro + Corona Imperial + Placa "1000"
    DIGITS_1000 = {
        "1": [
            ".1.",
            "11.",
            ".1.",
            ".1.",
            "111",
        ],
        "0": [
            "111",
            "1.1",
            "1.1",
            "1.1",
            "111",
        ],
    }

    def t_imp_front(x, y):
        n = 0.93 + (hnoise(x, y, 141) % 6) * 0.022
        ao = ao_border(x, y)
        EBONY = (34, 22, 26)
        CRIMSON = (158, 16, 30)
        # Marco dorado imperial doble con remaches diamante
        if x < 2 or x >= 30 or y < 2 or y >= 30:
            if (x in (1, 30) and y in (1, 15, 30)) or (y in (1, 30) and x == 15):
                return (96, 240, 255, 255)
            return shade(GOLD, (1.06 - abs(x - 15.5) * 0.01) * ao)
        if x == 2 or x == 29 or y == 2 or y == 29:
            return shade(EBONY, 0.9)
        # Corona Imperial superior (y=5..12, x=6..25)
        if 5 <= y <= 13 and 5 <= x <= 26:
            in_band = (10 <= y <= 12) and (7 <= x <= 24)
            in_p1 = (6 <= y <= 10) and (7 <= x <= 9) and (y >= 6 + abs(x - 8))
            in_p2 = (5 <= y <= 10) and (11 <= x <= 13) and (y >= 5 + abs(x - 12))
            in_mid = (5 <= y <= 10) and (15 <= x <= 16)
            in_p3 = (5 <= y <= 10) and (18 <= x <= 20) and (y >= 5 + abs(x - 19))
            in_p4 = (6 <= y <= 10) and (22 <= x <= 24) and (y >= 6 + abs(x - 23))
            if in_band or in_p1 or in_p2 or in_mid or in_p3 or in_p4:
                if y == 11 and x in (9, 13, 18, 22):
                    return (220, 28, 46, 255)
                if y == 11 and x in (15, 16):
                    return (88, 242, 255, 255)
                return shade((255, 218, 62), 1.08 - abs(x - 15.5) * 0.015)
        # Placa negra con borde oro y dígitos "1000" (y=14..22, x=4..27 — totalmente arriba de la consola)
        if 14 <= y <= 22 and 4 <= x <= 27:
            if x in (4, 27) or y in (14, 22):
                return shade(GOLD, 1.06)
            # Renderizar "1000" centrado en x=7..24, y=16..20 (4 dígitos x 3px + 2px espacio = 18px)
            if 16 <= y <= 20 and 7 <= x <= 24:
                ry = y - 16
                rel_x = x - 7
                seq = ["1", "0", "0", "0"]
                offsets = [0, 5, 10, 15]
                for ch, ox in zip(seq, offsets):
                    if ox <= rel_x < ox + 3:
                        if DIGITS_1000[ch][ry][rel_x - ox] == "1":
                            return (255, 236, 118, 255) if ry < 2 else shade(GOLD, 1.08)
            return shade((24, 18, 24), n)
        # Fondo carmesí real con rayas sutiles
        stripe = 1.06 if ((x + y) % 6 < 2) else 0.94
        return shade(CRIMSON, stripe * n * ao)

    # (1,4) Lateral/Alas IMPERIAL: Ébano oscuro + Panel Carmesí + Filigrana Dorada
    def t_imp_side(x, y):
        n = 0.92 + (hnoise(x // 2, y, 151) % 6) * 0.024
        ao = ao_border(x, y)
        EBONY = (38, 24, 28)
        CRIMSON = (146, 16, 28)
        if x < 3 or x >= 29 or y < 3 or y >= 29:
            return shade(GOLD, (0.98 + ((x + y) % 3 == 0) * 0.08) * ao)
        if 6 <= x <= 25 and 6 <= y <= 25:
            if x in (6, 25) or y in (6, 25):
                return shade(GOLD, 1.02)
            # Diamante dorado central
            if abs(x - 15.5) + abs(y - 15.5) < 5.5:
                if abs(x - 15.5) + abs(y - 15.5) < 2.4:
                    return (90, 238, 255, 255)
                return shade(GOLD, 1.06)
            return shade(CRIMSON, n)
        plank = 0.88 if (y % 5 == 0) else 1.04
        return shade(EBONY, plank * n * ao)

    # (2,4) Tubo de Mortero Calibre Pesado Imperial (Negro Acero + Aros de Oro + Franja Carmesí)
    def t_imp_tube(x, y):
        cyl = 0.68 + 0.42 * math.sin((x + 0.5) / 32.0 * math.pi)
        n = 0.95 + (hnoise(x, y, 161) % 5) * 0.02
        if y < 4:
            return shade(GOLD, cyl * 1.12)
        if y in (4, 5, 25, 26, 27):
            return shade(GOLD, cyl * 1.05)
        if 12 <= y <= 17:
            return shade((196, 22, 36), cyl * n)
        return shade((44, 48, 58), cyl * n)

    # (3,4) Banderines Dorados Imperiales con Joyas
    def t_imp_pennants(x, y):
        idx = (x // 8) % 4
        cols = [(252, 206, 48), (198, 20, 38), (255, 240, 140), (74, 228, 255)]
        n = 0.95 + (hnoise(x, y, 171) % 5) * 0.02
        if y < 5:
            return shade(GOLD, 1.12)
        return shade(cols[idx], n * (1.0 - y * 0.006))

    tiles = [
        (0, 0, t_chica_side),
        (1, 0, t_med_side),
        (2, 0, t_gde_side),
        (3, 0, t_sup_front),
        (0, 1, t_sup_side),
        (1, 1, t_tube_side),
        (2, 1, t_tube_top),
        (3, 1, t_gold_trim),
        (0, 2, t_rope),
        (1, 2, t_deck_festive),
        (2, 2, t_deck_dark),
        (3, 2, t_fuse),
        (0, 3, t_spark),
        (1, 3, t_pennants),
        (2, 3, t_console),
        (3, 3, t_corner_iron),
        (0, 4, t_imp_front),
        (1, 4, t_imp_side),
        (2, 4, t_imp_tube),
        (3, 4, t_imp_pennants),
    ]
    for col, row, fn in tiles:
        fill_tile(px, col, row, 32, fn)

    out_path = os.path.join(RP_FCX_TEX, "firework_cakes.png")
    img.save(out_path, optimize=True)
    return out_path, img


# =========================================================================
# 3. GEOMETRÍAS 3D (4 NIVELES) + ANIMACIONES + RENDER CONTROLLER + ENTIDAD
# =========================================================================

def generate_cake_models_and_entity():
    uv_chica = tile_uv_128(0, 0, top_col=1, top_row=2)
    uv_med = tile_uv_128(1, 0, top_col=1, top_row=2)
    uv_gde = tile_uv_128(2, 0, top_col=2, top_row=2)
    uv_sup_main = tile_uv_128(0, 1, top_col=2, top_row=2, front_col=3, front_row=0)
    uv_sup_wing = tile_uv_128(0, 1, top_col=2, top_row=2)
    uv_tube = tile_uv_128(1, 1, top_col=2, top_row=1)
    uv_gold = tile_uv_128(3, 1)
    uv_rope = tile_uv_128(0, 2)
    uv_fuse = tile_uv_128(3, 2)
    uv_spark = tile_uv_128(0, 3)
    uv_pennant = tile_uv_128(1, 3)
    uv_console = tile_uv_128(3, 3, top_col=3, top_row=3, front_col=2, front_row=3)
    uv_iron = tile_uv_128(3, 3)
    uv_imp_main = tile_uv_128(1, 4, top_col=2, top_row=2, front_col=0, front_row=4)
    uv_imp_wing = tile_uv_128(1, 4, top_col=2, top_row=2)
    uv_imp_tube = tile_uv_128(2, 4, top_col=2, top_row=1)
    uv_imp_pennant = tile_uv_128(3, 4)

    # ---------------------------------------------------------------------
    # NIVEL 1: Batería Chica (9 Tiros, ~0.75 x 0.65 bloques = 12w x 10.4h)
    # ---------------------------------------------------------------------
    chica_body = [
        # Base con reborde dorado
        cube([-6.3, 0.0, -6.3], [12.6, 1.0, 12.6], uv_gold),
        # Cuerpo principal rojo/dorado con etiqueta estrella
        cube([-6.0, 1.0, -6.0], [12.0, 7.4, 12.0], uv_chica),
        # Cinta dorada lateral envolvente
        cube([-6.2, 4.0, -6.2], [12.4, 1.1, 12.4], uv_gold),
    ]
    # Matriz 3x3 de tubos de mortero visibles arriba con tapas de aluminio
    for ix in (-4.0, -1.1, 1.8):
        for iz in (-4.0, -1.1, 1.8):
            chica_body.append(cube([ix, 8.4, iz], [2.2, 2.8, 2.2], uv_tube))

    geo_chica = {
        "description": {
            "identifier": "geometry.fcx_firework_cake_small",
            "texture_width": 128,
            "texture_height": 256,
            "visible_bounds_width": 1.6,
            "visible_bounds_height": 1.4,
            "visible_bounds_offset": [0, 0.5, 0],
        },
        "bones": [
            {"name": "root", "pivot": [0, 0, 0]},
            {"name": "body", "parent": "root", "pivot": [0, 0, 0], "cubes": chica_body},
            {
                "name": "fuse",
                "parent": "body",
                "pivot": [4.8, 8.4, -4.8],
                "cubes": [
                    cube([4.4, 8.4, -5.2], [0.8, 2.6, 0.8], uv_fuse, rot=[-14, 0, 12], piv=[4.8, 8.4, -4.8]),
                ],
            },
            {
                "name": "spark",
                "parent": "fuse",
                "pivot": [5.2, 11.1, -5.3],
                "cubes": [
                    cube([4.6, 10.5, -5.9], [1.2, 1.2, 1.2], uv_spark),
                ],
            },
        ],
    }

    # ---------------------------------------------------------------------
    # NIVEL 2: Batería Mediana (25 Tiros, ~1.0 x 0.80 bloques = 16w x 12.8h)
    # ---------------------------------------------------------------------
    med_body = [
        # Base reforzada
        cube([-8.3, 0.0, -8.3], [16.6, 1.1, 16.6], uv_iron),
        # Cuerpo principal verde/rojo/dorado con calcomanía
        cube([-8.0, 1.1, -8.0], [16.0, 9.1, 16.0], uv_med),
        # 4 esquineros reforzados
        cube([-8.35, 1.0, -8.35], [1.6, 9.4, 1.6], uv_gold),
        cube([6.75, 1.0, -8.35], [1.6, 9.4, 1.6], uv_gold),
        cube([-8.35, 1.0, 6.75], [1.6, 9.4, 1.6], uv_gold),
        cube([6.75, 1.0, 6.75], [1.6, 9.4, 1.6], uv_gold),
        # Asas laterales de cuerda (izquierda y derecha)
        cube([-8.9, 5.2, -3.0], [0.9, 1.1, 6.0], uv_rope),
        cube([-8.6, 4.6, -3.4], [0.7, 2.2, 1.0], uv_iron),
        cube([-8.6, 4.6, 2.4], [0.7, 2.2, 1.0], uv_iron),
        cube([8.0, 5.2, -3.0], [0.9, 1.1, 6.0], uv_rope),
        cube([7.9, 4.6, -3.4], [0.7, 2.2, 1.0], uv_iron),
        cube([7.9, 4.6, 2.4], [0.7, 2.2, 1.0], uv_iron),
    ]
    # Matriz 5x5 de tubos de mortero (tubos exteriores ligeramente elevados)
    coords_5 = (-6.1, -3.55, -1.0, 1.55, 4.1)
    for xi, ix in enumerate(coords_5):
        for zi, iz in enumerate(coords_5):
            is_outer = xi in (0, 4) or zi in (0, 4)
            h_tube = 3.4 if is_outer else 2.4
            med_body.append(cube([ix, 10.2, iz], [2.0, h_tube, 2.0], uv_tube))

    geo_med = {
        "description": {
            "identifier": "geometry.fcx_firework_cake_medium",
            "texture_width": 128,
            "texture_height": 256,
            "visible_bounds_width": 2.0,
            "visible_bounds_height": 1.6,
            "visible_bounds_offset": [0, 0.6, 0],
        },
        "bones": [
            {"name": "root", "pivot": [0, 0, 0]},
            {"name": "body", "parent": "root", "pivot": [0, 0, 0], "cubes": med_body},
            {
                "name": "fuse",
                "parent": "body",
                "pivot": [6.8, 10.2, -6.8],
                "cubes": [
                    cube([6.4, 10.2, -7.2], [0.8, 3.0, 0.8], uv_fuse, rot=[-15, 0, 14], piv=[6.8, 10.2, -6.8]),
                ],
            },
            {
                "name": "spark",
                "parent": "fuse",
                "pivot": [7.3, 13.2, -7.4],
                "cubes": [
                    cube([6.7, 12.6, -8.0], [1.3, 1.3, 1.3], uv_spark),
                ],
            },
        ],
    }

    # ---------------------------------------------------------------------
    # NIVEL 3: Batería Grande (49 Tiros, ~1.25 x 0.95 bloques = 20w x 15.2h)
    # ---------------------------------------------------------------------
    gde_body = [
        # Patines de madera inferiores (tarima)
        cube([-10.2, 0.0, -7.8], [20.4, 1.4, 2.8], uv_iron),
        cube([-10.2, 0.0, 5.0], [20.4, 1.4, 2.8], uv_iron),
        # Cajón profesional de feria (madera + panel tricolor + advertencia)
        cube([-10.0, 1.4, -8.0], [20.0, 10.0, 16.0], uv_gde),
        # 4 esquineros metálicos + marco superior
        cube([-10.35, 1.3, -8.35], [1.8, 10.4, 1.8], uv_iron),
        cube([8.55, 1.3, -8.35], [1.8, 10.4, 1.8], uv_iron),
        cube([-10.35, 1.3, 6.55], [1.8, 10.4, 1.8], uv_iron),
        cube([8.55, 1.3, 6.55], [1.8, 10.4, 1.8], uv_iron),
        cube([-10.2, 11.1, -8.2], [20.4, 0.8, 1.1], uv_gold),
        cube([-10.2, 11.1, 7.1], [20.4, 0.8, 1.1], uv_gold),
        # Asas laterales reforzadas
        cube([-11.0, 5.8, -3.5], [1.0, 1.2, 7.0], uv_rope),
        cube([10.0, 5.8, -3.5], [1.0, 1.2, 7.0], uv_rope),
    ]
    # Morteros centrales rectos (5x3 = 15 tubos gruesos)
    for ix in (-5.6, -3.2, -0.8, 1.6, 4.0):
        for iz in (-4.8, -1.0, 2.8):
            gde_body.append(cube([ix, 11.4, iz], [2.0, 4.0, 2.0], uv_tube))
    # Filas laterales inclinadas en ángulo (abanico real izquierda y derecha)
    for iz in (-4.8, -1.0, 2.8):
        gde_body.append(
            cube([-8.8, 11.0, iz], [2.0, 4.8, 2.0], uv_tube, rot=[0, 0, -24], piv=[-7.8, 11.0, iz + 1.0])
        )
        gde_body.append(
            cube([6.8, 11.0, iz], [2.0, 4.8, 2.0], uv_tube, rot=[0, 0, 24], piv=[7.8, 11.0, iz + 1.0])
        )

    geo_gde = {
        "description": {
            "identifier": "geometry.fcx_firework_cake_large",
            "texture_width": 128,
            "texture_height": 256,
            "visible_bounds_width": 2.4,
            "visible_bounds_height": 1.9,
            "visible_bounds_offset": [0, 0.8, 0],
        },
        "bones": [
            {"name": "root", "pivot": [0, 0, 0]},
            {"name": "body", "parent": "root", "pivot": [0, 0, 0], "cubes": gde_body},
            {
                "name": "fuse",
                "parent": "body",
                "pivot": [0, 11.4, -7.8],
                "cubes": [
                    # Doble mecha frontal
                    cube([-3.6, 11.4, -8.3], [0.8, 3.2, 0.8], uv_fuse, rot=[-18, 0, -10], piv=[-3.2, 11.4, -7.9]),
                    cube([2.8, 11.4, -8.3], [0.8, 3.2, 0.8], uv_fuse, rot=[-18, 0, 10], piv=[3.2, 11.4, -7.9]),
                ],
            },
            {
                "name": "spark",
                "parent": "fuse",
                "pivot": [0, 14.6, -8.9],
                "cubes": [
                    cube([-4.1, 14.1, -9.4], [1.3, 1.3, 1.3], uv_spark),
                    cube([2.8, 14.1, -9.4], [1.3, 1.3, 1.3], uv_spark),
                ],
            },
        ],
    }

    # ---------------------------------------------------------------------
    # NIVEL 4: Batería Suprema (80 Tiros, ~1.65 x 1.15 bloques = 26.4w x 18.4h)
    # ---------------------------------------------------------------------
    sup_body = [
        # Tarima monumental de base
        cube([-13.4, 0.0, -8.8], [26.8, 1.5, 17.6], uv_iron),
        # Módulo central monumental (madera oscura + herrajes oro + corona dorada al frente)
        cube([-7.4, 1.5, -8.5], [14.8, 12.2, 17.0], uv_sup_main),
        # Esquinas doradas del módulo central
        cube([-7.7, 1.4, -8.8], [1.6, 12.6, 1.6], uv_gold),
        cube([6.1, 1.4, -8.8], [1.6, 12.6, 1.6], uv_gold),
        cube([-7.7, 1.4, 7.2], [1.6, 12.6, 1.6], uv_gold),
        cube([6.1, 1.4, 7.2], [1.6, 12.6, 1.6], uv_gold),
        # Ala lateral izquierda (módulo acoplado)
        cube([-13.2, 1.5, -7.2], [5.8, 9.6, 14.4], uv_sup_wing),
        cube([-13.4, 10.6, -7.4], [6.0, 0.9, 14.8], uv_gold),
        # Ala lateral derecha (módulo acoplado)
        cube([7.4, 1.5, -7.2], [5.8, 9.6, 14.4], uv_sup_wing),
        cube([7.4, 10.6, -7.4], [6.0, 0.9, 14.8], uv_gold),
        # Banderines festivos en la cornisa frontal y trasera del módulo central
        cube([-7.6, 12.1, -8.9], [15.2, 1.6, 0.5], uv_pennant),
        cube([-7.6, 12.1, 8.4], [15.2, 1.6, 0.5], uv_pennant),
        # Consola de ignición frontal (baja para lucir corona dorada superior)
        cube([-3.2, 1.6, -10.1], [6.4, 4.0, 1.7], uv_console),
        cube([-3.4, 5.5, -10.2], [6.8, 0.5, 1.9], uv_gold),
    ]
    # Batería central densa (5x4 = 20 morteros)
    for ix in (-5.8, -3.4, -1.0, 1.4, 3.8):
        for iz in (-6.2, -2.8, 0.6, 4.0):
            h_c = 5.0 if (abs(ix + 1.0) < 2.6 and abs(iz + 1.1) < 2.2) else 4.0
            sup_body.append(cube([ix, 13.7, iz], [2.0, h_c, 2.0], uv_tube))
    # Alas laterales de morteros en abanico (fan racks dobles)
    for iz in (-5.0, -1.8, 1.4, 4.6):
        # Fila interior de alas (±18°)
        sup_body.append(
            cube([-10.2, 11.2, iz], [1.9, 4.8, 1.9], uv_tube, rot=[0, 0, -18], piv=[-9.2, 11.2, iz + 0.95])
        )
        sup_body.append(
            cube([8.3, 11.2, iz], [1.9, 4.8, 1.9], uv_tube, rot=[0, 0, 18], piv=[9.2, 11.2, iz + 0.95])
        )
        # Fila exterior de alas (±32°)
        sup_body.append(
            cube([-12.5, 10.9, iz], [1.9, 5.2, 1.9], uv_tube, rot=[0, 0, -32], piv=[-11.5, 10.9, iz + 0.95])
        )
        sup_body.append(
            cube([10.6, 10.9, iz], [1.9, 5.2, 1.9], uv_tube, rot=[0, 0, 32], piv=[11.5, 10.9, iz + 0.95])
        )

    geo_sup = {
        "description": {
            "identifier": "geometry.fcx_firework_cake_supreme",
            "texture_width": 128,
            "texture_height": 256,
            "visible_bounds_width": 3.0,
            "visible_bounds_height": 2.2,
            "visible_bounds_offset": [0, 0.9, 0],
        },
        "bones": [
            {"name": "root", "pivot": [0, 0, 0]},
            {"name": "body", "parent": "root", "pivot": [0, 0, 0], "cubes": sup_body},
            {
                "name": "fuse",
                "parent": "body",
                "pivot": [0, 6.0, -9.4],
                "cubes": [
                    cube([-0.45, 6.0, -9.85], [0.9, 3.4, 0.9], uv_fuse, rot=[-22, 0, 0], piv=[0, 6.0, -9.4]),
                ],
            },
            {
                "name": "spark",
                "parent": "fuse",
                "pivot": [0, 9.3, -10.8],
                "cubes": [
                    cube([-0.8, 8.5, -11.6], [1.6, 1.6, 1.6], uv_spark),
                ],
            },
        ],
    }

    # ---------------------------------------------------------------------
    # NIVEL 5: Batería Imperial Exclusiva (1,000 Tiros, ~2.20 x 1.35 bloques = 35.2w x 21.6h)
    # ---------------------------------------------------------------------
    imp_body = [
        # Tarima real de madera oscura con bordes dorados
        cube([-17.6, 0.0, -10.4], [35.2, 1.8, 20.8], uv_iron),
        cube([-17.8, 1.5, -10.6], [35.6, 0.7, 21.2], uv_gold),
        # 4 esquineros dorados de la tarima
        cube([-18.0, 0.0, -10.8], [2.4, 2.6, 2.4], uv_gold),
        cube([15.6, 0.0, -10.8], [2.4, 2.6, 2.4], uv_gold),
        cube([-18.0, 0.0, 8.4], [2.4, 2.6, 2.4], uv_gold),
        cube([15.6, 0.0, 8.4], [2.4, 2.6, 2.4], uv_gold),
        # Módulo central monumental (Corona Imperial + Placa "1000" al frente)
        cube([-8.4, 2.2, -9.2], [16.8, 13.6, 18.4], uv_imp_main),
        # Pilares dorados del módulo central
        cube([-8.8, 2.0, -9.6], [1.8, 14.2, 1.8], uv_gold),
        cube([7.0, 2.0, -9.6], [1.8, 14.2, 1.8], uv_gold),
        cube([-8.8, 2.0, 7.8], [1.8, 14.2, 1.8], uv_gold),
        cube([7.0, 2.0, 7.8], [1.8, 14.2, 1.8], uv_gold),
        # Cornisa dorada superior + banderines dorados imperiales
        cube([-8.8, 15.2, -9.6], [17.6, 0.9, 19.2], uv_gold),
        cube([-8.6, 14.3, -9.7], [17.2, 1.2, 0.45], uv_imp_pennant),
        cube([-8.6, 14.3, 9.25], [17.2, 1.2, 0.45], uv_imp_pennant),
        # Módulo Ala Izquierda (fan racks múltiples)
        cube([-17.2, 2.2, -8.2], [8.8, 10.6, 16.4], uv_imp_wing),
        cube([-17.4, 12.2, -8.4], [9.0, 1.0, 16.8], uv_gold),
        cube([-17.3, 10.7, -8.6], [8.6, 1.5, 0.45], uv_imp_pennant),
        # Módulo Ala Derecha (fan racks múltiples)
        cube([8.4, 2.2, -8.2], [8.8, 10.6, 16.4], uv_imp_wing),
        cube([8.4, 12.2, -8.4], [9.0, 1.0, 16.8], uv_gold),
        cube([8.7, 10.7, -8.6], [8.6, 1.5, 0.45], uv_imp_pennant),
        # Consola de ignición imperial delantera (perfil bajo para lucir Corona + placa "1000")
        cube([-3.5, 2.2, -10.9], [7.0, 2.7, 1.8], uv_console),
        cube([-3.7, 4.8, -11.0], [7.4, 0.45, 2.0], uv_gold),
        # Puentes de mecha interconectados entre consola y alas
        cube([-9.5, 3.4, -9.7], [6.0, 0.65, 0.65], uv_fuse),
        cube([3.5, 3.4, -9.7], [6.0, 0.65, 0.65], uv_fuse),
    ]
    # Morteros calibre grueso centrales (5x4 = 20 tubos negros/oro, centro elevado)
    for ix in (-6.6, -3.9, -1.2, 1.5, 4.2):
        for iz in (-6.8, -3.0, 0.8, 4.6):
            is_center = abs(ix + 1.2) < 2.8 and abs(iz + 1.1) < 2.4
            h_imp = 6.2 if is_center else 4.8
            imp_body.append(cube([ix, 16.0, iz], [2.2, h_imp, 2.2], uv_imp_tube))
    # Alas laterales con 3 filas de morteros en abanico (±16°, ±28°, ±40°)
    for iz in (-5.6, -2.0, 1.6, 5.2):
        imp_body.append(cube([-11.2, 13.0, iz], [2.0, 5.2, 2.0], uv_imp_tube, rot=[0, 0, -16], piv=[-10.2, 13.0, iz + 1.0]))
        imp_body.append(cube([9.2, 13.0, iz], [2.0, 5.2, 2.0], uv_imp_tube, rot=[0, 0, 16], piv=[10.2, 13.0, iz + 1.0]))
        imp_body.append(cube([-13.8, 12.7, iz], [2.0, 5.6, 2.0], uv_imp_tube, rot=[0, 0, -28], piv=[-12.8, 12.7, iz + 1.0]))
        imp_body.append(cube([11.8, 12.7, iz], [2.0, 5.6, 2.0], uv_imp_tube, rot=[0, 0, 28], piv=[12.8, 12.7, iz + 1.0]))
        imp_body.append(cube([-16.4, 12.3, iz], [2.0, 6.0, 2.0], uv_imp_tube, rot=[0, 0, -40], piv=[-15.4, 12.3, iz + 1.0]))
        imp_body.append(cube([14.4, 12.3, iz], [2.0, 6.0, 2.0], uv_imp_tube, rot=[0, 0, 40], piv=[15.4, 12.3, iz + 1.0]))

    geo_imp = {
        "description": {
            "identifier": "geometry.fcx_firework_cake_imperial",
            "texture_width": 128,
            "texture_height": 256,
            "visible_bounds_width": 3.8,
            "visible_bounds_height": 2.6,
            "visible_bounds_offset": [0, 1.1, 0],
        },
        "bones": [
            {"name": "root", "pivot": [0, 0, 0]},
            {"name": "body", "parent": "root", "pivot": [0, 0, 0], "cubes": imp_body},
            {
                "name": "fuse",
                "parent": "body",
                "pivot": [0, 5.2, -10.2],
                "cubes": [
                    cube([-0.5, 5.2, -10.7], [1.0, 3.0, 1.0], uv_fuse, rot=[-22, 0, 0], piv=[0, 5.2, -10.2]),
                    cube([-13.0, 12.8, -8.5], [0.8, 3.0, 0.8], uv_fuse, rot=[-16, 0, -14], piv=[-12.6, 12.8, -8.1]),
                    cube([12.2, 12.8, -8.5], [0.8, 3.0, 0.8], uv_fuse, rot=[-16, 0, 14], piv=[12.6, 12.8, -8.1]),
                ],
            },
            {
                "name": "spark",
                "parent": "fuse",
                "pivot": [0, 8.2, -11.5],
                "cubes": [
                    cube([-0.9, 7.3, -12.4], [1.8, 1.8, 1.8], uv_spark),
                    cube([-13.8, 15.2, -9.5], [1.4, 1.4, 1.4], uv_spark),
                    cube([12.4, 15.2, -9.5], [1.4, 1.4, 1.4], uv_spark),
                ],
            },
        ],
    }

    all_geos = [geo_chica, geo_med, geo_gde, geo_sup, geo_imp]
    write_json(
        os.path.join(RP_MODELS, "fcx_firework_cake.geo.json"),
        {
            "format_version": "1.12.0",
            "minecraft:geometry": all_geos,
        },
        compact=True,
    )

    # Animaciones: idle_fuse + firing (recoil vertical rítmico)
    anims = {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_firework_cake.idle_fuse": {
                "loop": True,
                "bones": {
                    "fuse": {
                        "rotation": [
                            "math.sin(query.life_time * 900.0) * 4.5",
                            0,
                            "math.cos(query.life_time * 780.0) * 4.5",
                        ],
                    },
                    "spark": {
                        "rotation": [0, "query.life_time * 540.0", 0],
                        "scale": "0.85 + math.sin(query.life_time * 1440.0) * 0.35",
                    },
                },
            },
            "animation.fcx_firework_cake.firing": {
                "loop": True,
                "bones": {
                    "root": {
                        "scale": [
                            "1.0 + math.max(0.0, math.sin(query.life_time * 1080.0)) * 0.035",
                            "1.0 - math.max(0.0, math.sin(query.life_time * 1080.0)) * 0.055",
                            "1.0 + math.max(0.0, math.sin(query.life_time * 1080.0)) * 0.035",
                        ],
                    },
                },
            },
        },
    }
    write_json(os.path.join(RP_ANIMS, "fcx_firework_cake.animation.json"), anims)

    # Render Controller (5 variantes compartiendo atlas único)
    rc = {
        "format_version": "1.8.0",
        "render_controllers": {
            "controller.render.fcx_firework_cake": {
                "arrays": {
                    "geometries": {
                        "Array.geos": [
                            "Geometry.small",
                            "Geometry.medium",
                            "Geometry.large",
                            "Geometry.supreme",
                            "Geometry.imperial",
                        ]
                    }
                },
                "geometry": "Array.geos[query.variant]",
                "materials": [{"*": "Material.default"}],
                "textures": ["Texture.default"],
            }
        },
    }
    write_json(os.path.join(RP_RCS, "fcx_firework_cake.render_controllers.json"), rc)

    # Client Entity (RP)
    rp_ent = {
        "format_version": "1.10.0",
        "minecraft:client_entity": {
            "description": {
                "identifier": "fcx:firework_cake",
                "materials": {"default": "entity_alphatest"},
                "textures": {
                    "default": "textures/entity/fcx/firework_cakes",
                },
                "geometry": {
                    "small": "geometry.fcx_firework_cake_small",
                    "medium": "geometry.fcx_firework_cake_medium",
                    "large": "geometry.fcx_firework_cake_large",
                    "supreme": "geometry.fcx_firework_cake_supreme",
                    "imperial": "geometry.fcx_firework_cake_imperial",
                },
                "animations": {
                    "idle_fuse": "animation.fcx_firework_cake.idle_fuse",
                    "firing": "animation.fcx_firework_cake.firing",
                },
                "scripts": {
                    "animate": [
                        "idle_fuse",
                        {"firing": "query.mark_variant == 1"},
                    ]
                },
                "render_controllers": ["controller.render.fcx_firework_cake"],
            }
        },
    }
    write_json(os.path.join(RP_ENTITIES, "fcx_firework_cake.entity.json"), rp_ent)

    # Behavior Entity (BP, 1.21.0, persistent: false, invulnerable, sin experimentales)
    bp_ent = {
        "format_version": "1.21.0",
        "minecraft:entity": {
            "description": {
                "identifier": "fcx:firework_cake",
                "is_spawnable": False,
                "is_summonable": True,
                "is_experimental": False,
            },
            "component_groups": {
                "fcx:tier_0": {
                    "minecraft:variant": {"value": 0},
                    "minecraft:collision_box": {"width": 0.75, "height": 0.65},
                },
                "fcx:tier_1": {
                    "minecraft:variant": {"value": 1},
                    "minecraft:collision_box": {"width": 1.0, "height": 0.80},
                },
                "fcx:tier_2": {
                    "minecraft:variant": {"value": 2},
                    "minecraft:collision_box": {"width": 1.25, "height": 0.95},
                },
                "fcx:tier_3": {
                    "minecraft:variant": {"value": 3},
                    "minecraft:collision_box": {"width": 1.65, "height": 1.15},
                },
                "fcx:tier_4": {
                    "minecraft:variant": {"value": 4},
                    "minecraft:collision_box": {"width": 2.15, "height": 1.35},
                },
                "fcx:state_idle": {
                    "minecraft:mark_variant": {"value": 0},
                },
                "fcx:state_firing": {
                    "minecraft:mark_variant": {"value": 1},
                },
            },
            "components": {
                "minecraft:variant": {"value": 0},
                "minecraft:mark_variant": {"value": 0},
                "minecraft:collision_box": {"width": 0.75, "height": 0.65},
                "minecraft:physics": {"has_gravity": True, "has_collision": True},
                "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
                "minecraft:knockback_resistance": {"value": 1.0},
                "minecraft:fire_immune": True,
                "minecraft:damage_sensor": {
                    "triggers": [{"cause": "all", "deals_damage": "no"}]
                },
            },
            "events": {
                "fcx:set_tier_0": {
                    "remove": {"component_groups": ["fcx:tier_1", "fcx:tier_2", "fcx:tier_3", "fcx:tier_4"]},
                    "add": {"component_groups": ["fcx:tier_0", "fcx:state_idle"]},
                },
                "fcx:set_tier_1": {
                    "remove": {"component_groups": ["fcx:tier_0", "fcx:tier_2", "fcx:tier_3", "fcx:tier_4"]},
                    "add": {"component_groups": ["fcx:tier_1", "fcx:state_idle"]},
                },
                "fcx:set_tier_2": {
                    "remove": {"component_groups": ["fcx:tier_0", "fcx:tier_1", "fcx:tier_3", "fcx:tier_4"]},
                    "add": {"component_groups": ["fcx:tier_2", "fcx:state_idle"]},
                },
                "fcx:set_tier_3": {
                    "remove": {"component_groups": ["fcx:tier_0", "fcx:tier_1", "fcx:tier_2", "fcx:tier_4"]},
                    "add": {"component_groups": ["fcx:tier_3", "fcx:state_idle"]},
                },
                "fcx:set_tier_4": {
                    "remove": {"component_groups": ["fcx:tier_0", "fcx:tier_1", "fcx:tier_2", "fcx:tier_3"]},
                    "add": {"component_groups": ["fcx:tier_4", "fcx:state_idle"]},
                },
                "fcx:start_firing": {
                    "remove": {"component_groups": ["fcx:state_idle"]},
                    "add": {"component_groups": ["fcx:state_firing"]},
                },
                "fcx:stop_firing": {
                    "remove": {"component_groups": ["fcx:state_firing"]},
                    "add": {"component_groups": ["fcx:state_idle"]},
                },
            },
        },
    }
    write_json(os.path.join(BP_ENTITIES, "fcx_firework_cake.json"), bp_ent)

    return all_geos


# =========================================================================
# 4. 9 PARTÍCULAS EMISIVAS CON MolangVariableMap (particles_add, 1.10.0)
# =========================================================================

def generate_molang_particles():
    RGB_INIT = (
        "variable.has_rgb = (variable.r + variable.g + variable.b) > 0.001;"
        "variable.cr = variable.has_rgb ? variable.r : 1.0;"
        "variable.cg = variable.has_rgb ? variable.g : 0.85;"
        "variable.cb = variable.has_rgb ? variable.b : 0.25;"
    )
    RGB2_INIT = (
        RGB_INIT
        + "variable.has_rgb2 = (variable.r2 + variable.g2 + variable.b2) > 0.001;"
        + "variable.cr2 = variable.has_rgb2 ? variable.r2 : 0.20;"
        + "variable.cg2 = variable.has_rgb2 ? variable.g2 : 0.92;"
        + "variable.cb2 = variable.has_rgb2 ? variable.b2 : 1.0;"
    )

    def build_particle(ident, comps):
        return {
            "format_version": "1.10.0",
            "particle_effect": {
                "description": {
                    "identifier": ident,
                    "basic_render_parameters": {
                        "material": "particles_add",
                        "texture": "textures/particle/fcx_spark",
                    },
                },
                "components": comps,
            },
        }

    base_uv = {
        "texture_width": 16,
        "texture_height": 16,
        "uv": [0, 0],
        "uv_size": [16, 16],
    }

    particles = {
        # 1. Estela gruesa y brillante del proyectil ascendiendo desde el tubo (~2.1x)
        "fcx_fw_comet_trail.particle.json": build_particle("fcx:fw_comet_trail", {
            "minecraft:emitter_initialization": {
                "creation_expression": RGB_INIT,
            },
            "minecraft:emitter_rate_instant": {"num_particles": 7},
            "minecraft:emitter_lifetime_once": {"active_time": 0.1},
            "minecraft:emitter_shape_sphere": {"radius": 0.16, "direction": "outwards"},
            "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.42, 0.78)"},
            "minecraft:particle_initial_speed": "math.random(0.45, 1.45)",
            "minecraft:particle_motion_dynamic": {
                "linear_acceleration": [0, -1.65, 0],
                "linear_drag_coefficient": 1.85,
            },
            "minecraft:particle_appearance_billboard": {
                "size": [
                    "0.34 * (1.0 - v.particle_age / v.particle_lifetime * 0.72)",
                    "0.34 * (1.0 - v.particle_age / v.particle_lifetime * 0.72)",
                ],
                "facing_camera_mode": "rotate_xyz",
                "uv": base_uv,
            },
            "minecraft:particle_appearance_tinting": {
                "color": [
                    "math.min(1.0, variable.cr + 0.35 * (1.0 - v.particle_age / v.particle_lifetime))",
                    "math.min(1.0, variable.cg + 0.35 * (1.0 - v.particle_age / v.particle_lifetime))",
                    "math.min(1.0, variable.cb + 0.35 * (1.0 - v.particle_age / v.particle_lifetime))",
                    "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.4)",
                ]
            },
        }),

        # 2. Estrella/chispa puntual GIGANTE de alto brillo para figuras en el cielo (~2.0x)
        "fcx_fw_point_star.particle.json": build_particle("fcx:fw_point_star", {
            "minecraft:emitter_initialization": {
                "creation_expression": (
                    RGB_INIT
                    + "variable.spd = math.sqrt(variable.vx * variable.vx + variable.vy * variable.vy + variable.vz * variable.vz);"
                    + "variable.has_vel = variable.spd > 0.01;"
                ),
            },
            "minecraft:emitter_rate_instant": {"num_particles": 2},
            "minecraft:emitter_lifetime_once": {"active_time": 0.1},
            "minecraft:emitter_shape_point": {
                "offset": [0, 0, 0],
                "direction": [
                    "variable.has_vel ? variable.vx : math.random(-0.45, 0.45)",
                    "variable.has_vel ? variable.vy : math.random(-0.45, 0.45)",
                    "variable.has_vel ? variable.vz : math.random(-0.45, 0.45)",
                ],
            },
            "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(1.45, 2.15)"},
            "minecraft:particle_initial_speed": "variable.has_vel ? variable.spd : math.random(0.35, 0.85)",
            "minecraft:particle_motion_dynamic": {
                "linear_acceleration": [0, -1.10, 0],
                "linear_drag_coefficient": 1.65,
            },
            "minecraft:particle_appearance_billboard": {
                "size": [
                    "0.56 * math.min(1.15, 0.65 + (v.particle_age / v.particle_lifetime) * 2.2) * (1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.8) * 0.62)",
                    "0.56 * math.min(1.15, 0.65 + (v.particle_age / v.particle_lifetime) * 2.2) * (1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.8) * 0.62)",
                ],
                "facing_camera_mode": "rotate_xyz",
                "uv": base_uv,
            },
            "minecraft:particle_appearance_tinting": {
                "color": [
                    "math.min(1.0, variable.cr + 0.42 * math.max(0.0, 1.0 - (v.particle_age / v.particle_lifetime) * 3.2))",
                    "math.min(1.0, variable.cg + 0.42 * math.max(0.0, 1.0 - (v.particle_age / v.particle_lifetime) * 3.2))",
                    "math.min(1.0, variable.cb + 0.42 * math.max(0.0, 1.0 - (v.particle_age / v.particle_lifetime) * 3.2))",
                    "1.0 - math.pow(v.particle_age / v.particle_lifetime, 2.0)",
                ]
            },
        }),

        # 3. Sauce llorón / brocado de caída larga y luminosa (~1.9x)
        "fcx_fw_willow_drop.particle.json": build_particle("fcx:fw_willow_drop", {
            "minecraft:emitter_initialization": {
                "creation_expression": RGB_INIT,
            },
            "minecraft:emitter_rate_instant": {"num_particles": 4},
            "minecraft:emitter_lifetime_once": {"active_time": 0.1},
            "minecraft:emitter_shape_sphere": {"radius": 0.34, "direction": "outwards"},
            "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(2.10, 2.85)"},
            "minecraft:particle_initial_speed": "math.random(2.6, 6.2)",
            "minecraft:particle_motion_dynamic": {
                "linear_acceleration": [0, -2.55, 0],
                "linear_drag_coefficient": 1.25,
            },
            "minecraft:particle_appearance_billboard": {
                "size": [
                    "0.38 * (1.0 - v.particle_age / v.particle_lifetime * 0.60)",
                    "0.38 * (1.0 - v.particle_age / v.particle_lifetime * 0.60)",
                ],
                "facing_camera_mode": "rotate_xyz",
                "uv": base_uv,
            },
            "minecraft:particle_appearance_tinting": {
                "color": [
                    "math.min(1.0, variable.cr + 0.22 * (1.0 - v.particle_age / v.particle_lifetime))",
                    "variable.cg * (1.0 - v.particle_age / v.particle_lifetime * 0.22)",
                    "variable.cb * (1.0 - v.particle_age / v.particle_lifetime * 0.38)",
                    "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.85)",
                ]
            },
        }),

        # 4. Destellos parpadeantes intermitentes gigantes (strobe ~1.95x)
        "fcx_fw_strobe_flash.particle.json": build_particle("fcx:fw_strobe_flash", {
            "minecraft:emitter_initialization": {
                "creation_expression": RGB_INIT,
            },
            "minecraft:emitter_rate_instant": {"num_particles": 3},
            "minecraft:emitter_lifetime_once": {"active_time": 0.1},
            "minecraft:emitter_shape_sphere": {"radius": 0.38, "direction": "outwards"},
            "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(1.65, 2.40)"},
            "minecraft:particle_initial_speed": "math.random(0.85, 2.45)",
            "minecraft:particle_motion_dynamic": {
                "linear_acceleration": [0, -0.78, 0],
                "linear_drag_coefficient": 2.15,
            },
            "minecraft:particle_appearance_billboard": {
                "size": [
                    "0.50 * (math.sin(v.particle_age * 1620.0 + v.particle_random_1 * 360.0) > 0.10 ? 1.20 : 0.14)",
                    "0.50 * (math.sin(v.particle_age * 1620.0 + v.particle_random_1 * 360.0) > 0.10 ? 1.20 : 0.14)",
                ],
                "facing_camera_mode": "rotate_xyz",
                "uv": base_uv,
            },
            "minecraft:particle_appearance_tinting": {
                "color": [
                    "math.min(1.0, variable.cr + 0.40)",
                    "math.min(1.0, variable.cg + 0.40)",
                    "math.min(1.0, variable.cb + 0.40)",
                    "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.6)",
                ]
            },
        }),

        # 5. Micro-estallido crepitante secundario de alto impacto (crackle pop ~1.85x)
        "fcx_fw_crackle_pop.particle.json": build_particle("fcx:fw_crackle_pop", {
            "minecraft:emitter_initialization": {
                "creation_expression": RGB_INIT,
            },
            "minecraft:emitter_rate_instant": {"num_particles": 14},
            "minecraft:emitter_lifetime_once": {"active_time": 0.1},
            "minecraft:emitter_shape_sphere": {"radius": 0.25, "direction": "outwards"},
            "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.45, 0.80)"},
            "minecraft:particle_initial_speed": "math.random(4.5, 9.2)",
            "minecraft:particle_motion_dynamic": {
                "linear_acceleration": [0, -4.0, 0],
                "linear_drag_coefficient": 2.8,
            },
            "minecraft:particle_appearance_billboard": {
                "size": [
                    "0.39 * (1.0 - v.particle_age / v.particle_lifetime * 0.74)",
                    "0.39 * (1.0 - v.particle_age / v.particle_lifetime * 0.74)",
                ],
                "facing_camera_mode": "rotate_xyz",
                "uv": base_uv,
            },
            "minecraft:particle_appearance_tinting": {
                "color": [
                    "math.min(1.0, variable.cr + 0.48 * (1.0 - v.particle_age / v.particle_lifetime))",
                    "math.min(1.0, variable.cg + 0.48 * (1.0 - v.particle_age / v.particle_lifetime))",
                    "math.min(1.0, variable.cb + 0.48 * (1.0 - v.particle_age / v.particle_lifetime))",
                    "1.0 - v.particle_age / v.particle_lifetime",
                ]
            },
        }),

        # 6. Chorro vertical / abanico directo desde la boca de la caja (mina terrestre ~1.95x)
        "fcx_fw_ground_mine.particle.json": build_particle("fcx:fw_ground_mine", {
            "minecraft:emitter_initialization": {
                "creation_expression": RGB_INIT,
            },
            "minecraft:emitter_rate_instant": {"num_particles": 20},
            "minecraft:emitter_lifetime_once": {"active_time": 0.12},
            "minecraft:emitter_shape_disc": {
                "radius": 0.38,
                "plane_normal": "y",
                "surface_only": False,
                "direction": [
                    "math.random(-0.62, 0.62)",
                    "math.random(1.45, 2.55)",
                    "math.random(-0.62, 0.62)",
                ],
            },
            "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.85, 1.45)"},
            "minecraft:particle_initial_speed": "math.random(7.5, 13.0)",
            "minecraft:particle_motion_dynamic": {
                "linear_acceleration": [0, -5.4, 0],
                "linear_drag_coefficient": 1.45,
            },
            "minecraft:particle_appearance_billboard": {
                "size": [
                    "0.42 * (1.0 - v.particle_age / v.particle_lifetime * 0.62)",
                    "0.42 * (1.0 - v.particle_age / v.particle_lifetime * 0.62)",
                ],
                "facing_camera_mode": "rotate_xyz",
                "uv": base_uv,
            },
            "minecraft:particle_appearance_tinting": {
                "color": [
                    "math.min(1.0, variable.cr + 0.25 * (1.0 - v.particle_age / v.particle_lifetime))",
                    "math.min(1.0, variable.cg + 0.25 * (1.0 - v.particle_age / v.particle_lifetime))",
                    "math.min(1.0, variable.cb + 0.25 * (1.0 - v.particle_age / v.particle_lifetime))",
                    "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.6)",
                ]
            },
        }),

        # 7. NUEVA: Destello central gigante de detonación (1.8-2.8b visual en particles_add, 0.28s)
        "fcx_fw_burst_flash.particle.json": build_particle("fcx:fw_burst_flash", {
            "minecraft:emitter_initialization": {
                "creation_expression": RGB_INIT,
            },
            "minecraft:emitter_rate_instant": {"num_particles": 2},
            "minecraft:emitter_lifetime_once": {"active_time": 0.08},
            "minecraft:emitter_shape_point": {"offset": [0, 0, 0]},
            "minecraft:particle_lifetime_expression": {"max_lifetime": 0.28},
            "minecraft:particle_initial_speed": 0.0,
            "minecraft:particle_appearance_billboard": {
                "size": [
                    "2.25 * (0.55 + 0.65 * (v.particle_age / v.particle_lifetime))",
                    "2.25 * (0.55 + 0.65 * (v.particle_age / v.particle_lifetime))",
                ],
                "facing_camera_mode": "rotate_xyz",
                "uv": base_uv,
            },
            "minecraft:particle_appearance_tinting": {
                "color": [
                    "math.min(1.0, variable.cr + 0.55 * (1.0 - v.particle_age / v.particle_lifetime))",
                    "math.min(1.0, variable.cg + 0.55 * (1.0 - v.particle_age / v.particle_lifetime))",
                    "math.min(1.0, variable.cb + 0.55 * (1.0 - v.particle_age / v.particle_lifetime))",
                    "math.pow(1.0 - v.particle_age / v.particle_lifetime, 1.35)",
                ]
            },
        }),

        # 8. NUEVA: Chispas brocado / kamuro de caída muy lenta (2.8s-3.4s) y brillo pulsante
        "fcx_fw_glitter_tail.particle.json": build_particle("fcx:fw_glitter_tail", {
            "minecraft:emitter_initialization": {
                "creation_expression": RGB_INIT,
            },
            "minecraft:emitter_rate_instant": {"num_particles": 4},
            "minecraft:emitter_lifetime_once": {"active_time": 0.1},
            "minecraft:emitter_shape_sphere": {"radius": 0.36, "direction": "outwards"},
            "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(2.80, 3.40)"},
            "minecraft:particle_initial_speed": "math.random(2.4, 5.8)",
            "minecraft:particle_motion_dynamic": {
                "linear_acceleration": [0, -1.85, 0],
                "linear_drag_coefficient": 1.15,
            },
            "minecraft:particle_appearance_billboard": {
                "size": [
                    "0.40 * (0.72 + 0.36 * math.sin(v.particle_age * 1100.0 + v.particle_random_1 * 360.0)) * (1.0 - v.particle_age / v.particle_lifetime * 0.45)",
                    "0.40 * (0.72 + 0.36 * math.sin(v.particle_age * 1100.0 + v.particle_random_1 * 360.0)) * (1.0 - v.particle_age / v.particle_lifetime * 0.45)",
                ],
                "facing_camera_mode": "rotate_xyz",
                "uv": base_uv,
            },
            "minecraft:particle_appearance_tinting": {
                "color": [
                    "math.min(1.0, variable.cr + 0.20 * math.abs(math.sin(v.particle_age * 900.0)))",
                    "math.min(1.0, variable.cg + 0.15 * math.abs(math.sin(v.particle_age * 900.0)))",
                    "math.min(1.0, variable.cb + 0.10 * math.abs(math.sin(v.particle_age * 900.0)))",
                    "1.0 - math.pow(v.particle_age / v.particle_lifetime, 2.2)",
                ]
            },
        }),

        # 9. NUEVA: Partícula Camaleón que transiciona de color (r/g/b -> r2/g2/b2) en vivo
        "fcx_fw_color_shift.particle.json": build_particle("fcx:fw_color_shift", {
            "minecraft:emitter_initialization": {
                "creation_expression": (
                    RGB2_INIT
                    + "variable.spd = math.sqrt(variable.vx * variable.vx + variable.vy * variable.vy + variable.vz * variable.vz);"
                    + "variable.has_vel = variable.spd > 0.01;"
                ),
            },
            "minecraft:emitter_rate_instant": {"num_particles": 2},
            "minecraft:emitter_lifetime_once": {"active_time": 0.1},
            "minecraft:emitter_shape_point": {
                "offset": [0, 0, 0],
                "direction": [
                    "variable.has_vel ? variable.vx : math.random(-0.45, 0.45)",
                    "variable.has_vel ? variable.vy : math.random(-0.45, 0.45)",
                    "variable.has_vel ? variable.vz : math.random(-0.45, 0.45)",
                ],
            },
            "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(1.55, 2.30)"},
            "minecraft:particle_initial_speed": "variable.has_vel ? variable.spd : math.random(0.4, 0.9)",
            "minecraft:particle_motion_dynamic": {
                "linear_acceleration": [0, -1.05, 0],
                "linear_drag_coefficient": 1.60,
            },
            "minecraft:particle_appearance_billboard": {
                "size": [
                    "0.58 * math.min(1.15, 0.70 + (v.particle_age / v.particle_lifetime) * 2.0) * (1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.9) * 0.58)",
                    "0.58 * math.min(1.15, 0.70 + (v.particle_age / v.particle_lifetime) * 2.0) * (1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.9) * 0.58)",
                ],
                "facing_camera_mode": "rotate_xyz",
                "uv": base_uv,
            },
            "minecraft:particle_appearance_tinting": {
                "color": [
                    "math.lerp(variable.cr, variable.cr2, math.clamp((v.particle_age / v.particle_lifetime) * 1.45 - 0.15, 0.0, 1.0))",
                    "math.lerp(variable.cg, variable.cg2, math.clamp((v.particle_age / v.particle_lifetime) * 1.45 - 0.15, 0.0, 1.0))",
                    "math.lerp(variable.cb, variable.cb2, math.clamp((v.particle_age / v.particle_lifetime) * 1.45 - 0.15, 0.0, 1.0))",
                    "1.0 - math.pow(v.particle_age / v.particle_lifetime, 2.0)",
                ]
            },
        }),
    }

    for fname, data in particles.items():
        write_json(os.path.join(RP_PARTICLES, fname), data)
    return list(particles.keys())


# =========================================================================
# 5. 5 ÍTEMS BP (1.21.50) + 5 RECETAS (1.20.10) + TRADUCCIONES DUALES
# =========================================================================

CAKE_ITEMS = [
    ("fcx:bateria_chica", "fcx_bateria_chica", 8, "Batería Pirotécnica Chica · 100 Tiros", "Small Firework Battery · 100 Shots", False),
    ("fcx:bateria_mediana", "fcx_bateria_mediana", 4, "Batería Pirotécnica Mediana · 200 Tiros", "Medium Firework Battery · 200 Shots", False),
    ("fcx:bateria_grande", "fcx_bateria_grande", 2, "Batería Pirotécnica Grande · 300 Tiros", "Large Firework Battery · 300 Shots", False),
    ("fcx:bateria_suprema", "fcx_bateria_suprema", 1, "Batería Pirotécnica Suprema · 500 Tiros", "Supreme Firework Battery · 500 Shots", True),
    ("fcx:bateria_imperial_1000", "fcx_bateria_imperial_1000", 1, "Batería Imperial · 1,000 Tiros", "Imperial 1000-Shot Compound Cake", True),
]


def generate_bp_items_and_recipes():
    for ident, icon, stack, name_es, _, has_glint in CAKE_ITEMS:
        short = ident.split(":")[1]
        comps = {
            "minecraft:icon": icon,
            "minecraft:display_name": {"value": name_es},
            "minecraft:max_stack_size": stack,
            "minecraft:hand_equipped": False,
        }
        if has_glint:
            comps["minecraft:glint"] = True
        item_json = {
            "format_version": "1.21.50",
            "minecraft:item": {
                "description": {
                    "identifier": ident,
                    "menu_category": {"category": "items"},
                },
                "components": comps,
            },
        }
        write_json(os.path.join(BP_ITEMS, f"fcx_{short}.json"), item_json)

    # 4 Recetas escalonadas (hierro -> oro -> diamante -> esmeralda/estrella)
    recipes = {
        "fcx_bateria_chica_recipe.json": {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": "fcx:bateria_chica_recipe"},
                "tags": ["crafting_table"],
                "pattern": ["RFR", "PGP", "PIP"],
                "key": {
                    "R": {"item": "minecraft:red_dye"},
                    "F": {"item": "fcx:christmas_firework"},
                    "P": {"item": "minecraft:paper"},
                    "G": {"item": "minecraft:gunpowder"},
                    "I": {"item": "minecraft:iron_ingot"},
                },
                "unlock": [{"item": "minecraft:gunpowder"}],
                "result": {"item": "fcx:bateria_chica", "count": 1},
            },
        },
        "fcx_bateria_mediana_recipe.json": {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": "fcx:bateria_mediana_recipe"},
                "tags": ["crafting_table"],
                "pattern": ["FGF", "DCD", "PBP"],
                "key": {
                    "F": {"item": "fcx:christmas_firework"},
                    "G": {"item": "minecraft:gold_ingot"},
                    "D": {"item": "minecraft:green_dye"},
                    "C": {"item": "fcx:bateria_chica"},
                    "P": {"item": "minecraft:paper"},
                    "B": {"item": "minecraft:gunpowder"},
                },
                "unlock": [{"item": "fcx:bateria_chica"}],
                "result": {"item": "fcx:bateria_mediana", "count": 1},
            },
        },
        "fcx_bateria_grande_recipe.json": {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": "fcx:bateria_grande_recipe"},
                "tags": ["crafting_table"],
                "pattern": ["FDF", "CMC", "BGB"],
                "key": {
                    "F": {"item": "fcx:christmas_firework"},
                    "D": {"item": "minecraft:diamond"},
                    "C": {"item": "fcx:bateria_chica"},
                    "M": {"item": "fcx:bateria_mediana"},
                    "B": {"item": "minecraft:gold_block"},
                    "G": {"item": "minecraft:gunpowder"},
                },
                "unlock": [{"item": "fcx:bateria_mediana"}],
                "result": {"item": "fcx:bateria_grande", "count": 1},
            },
        },
        "fcx_bateria_suprema_recipe.json": {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": "fcx:bateria_suprema_recipe"},
                "tags": ["crafting_table"],
                "pattern": ["FEF", "LGL", "DND"],
                "key": {
                    "F": {"item": "fcx:christmas_firework"},
                    "E": {"item": "minecraft:emerald_block"},
                    "L": {"item": "fcx:bateria_grande"},
                    "G": {"item": "minecraft:gunpowder"},
                    "D": {"item": "minecraft:diamond"},
                    "N": {"item": "minecraft:gold_block"},
                },
                "unlock": [{"item": "fcx:bateria_grande"}],
                "result": {"item": "fcx:bateria_suprema", "count": 1},
            },
        },
        "fcx_bateria_imperial_1000_recipe.json": {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": "fcx:bateria_imperial_1000_recipe"},
                "tags": ["crafting_table"],
                "pattern": ["SNS", "FGF", "DGD"],
                "key": {
                    "S": {"item": "fcx:bateria_suprema"},
                    "N": {"item": "minecraft:nether_star"},
                    "F": {"item": "fcx:christmas_firework"},
                    "G": {"item": "minecraft:gold_block"},
                    "D": {"item": "minecraft:diamond_block"},
                },
                "unlock": [{"item": "fcx:bateria_suprema"}],
                "result": {"item": "fcx:bateria_imperial_1000", "count": 1},
            },
        },
    }

    for fname, data in recipes.items():
        write_json(os.path.join(BP_RECIPES, fname), data)


def update_translations():
    for base_dir in (RP_DIR, BP_DIR):
        texts_dir = os.path.join(base_dir, "texts")
        os.makedirs(texts_dir, exist_ok=True)
        for lang in ("es_MX", "es_ES", "en_US"):
            p = os.path.join(texts_dir, f"{lang}.lang")
            existing = {}
            order = []
            if os.path.exists(p):
                for line in open(p, "r", encoding="utf-8").read().splitlines():
                    if "=" in line and not line.strip().startswith("#"):
                        k, v = line.split("=", 1)
                        if k not in existing:
                            order.append(k)
                        existing[k] = v
            for ident, _, _, name_es, name_en, _ in CAKE_ITEMS:
                val = name_en if lang == "en_US" else name_es
                for k in (f"item.{ident}", f"item.{ident}.name"):
                    if k not in existing:
                        order.append(k)
                    existing[k] = val
            ent_k = "entity.fcx:firework_cake.name"
            if ent_k not in existing:
                order.append(ent_k)
            existing[ent_k] = "Firework Battery" if lang == "en_US" else "Batería Pirotécnica"

            with open(p, "w", encoding="utf-8", newline="\n") as f:
                for k in order:
                    f.write(f"{k}={existing[k]}\n")


# =========================================================================
# 6. RENDERIZADOR 3D PER-TEXEL PARA QA VISUAL (phase9a_firework_cakes.png)
# =========================================================================

def _rot_xyz(pt, rot, piv):
    if not rot or rot == [0, 0, 0]:
        return pt
    px0, py0, pz0 = piv if piv else (0.0, 0.0, 0.0)
    x, y, z = pt[0] - px0, pt[1] - py0, pt[2] - pz0
    rx, ry, rz = [math.radians(a) for a in rot]
    cx, sx = math.cos(rx), math.sin(rx)
    y, z = y * cx - z * sx, y * sx + z * cx
    cy, sy = math.cos(ry), math.sin(ry)
    x, z = x * cy + z * sy, -x * sy + z * cy
    cz, sz = math.cos(rz), math.sin(rz)
    x, y = x * cz - y * sz, x * sz + y * cz
    return (x + px0, y + py0, z + pz0)


def _raster_tri(dst_px, w, h, v0, v1, v2, tex_px, tw, th, light):
    x0, y0, u0, vv0 = v0
    x1, y1, u1, vv1 = v1
    x2, y2, u2, vv2 = v2
    min_x = max(0, int(math.floor(min(x0, x1, x2))))
    max_x = min(w - 1, int(math.ceil(max(x0, x1, x2))))
    min_y = max(0, int(math.floor(min(y0, y1, y2))))
    max_y = min(h - 1, int(math.ceil(max(y0, y1, y2))))
    denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
    if abs(denom) < 1e-6:
        return
    inv = 1.0 / denom
    for py in range(min_y, max_y + 1):
        py_c = py + 0.5
        for px_i in range(min_x, max_x + 1):
            px_c = px_i + 0.5
            w0 = ((y1 - y2) * (px_c - x2) + (x2 - x1) * (py_c - y2)) * inv
            w1 = ((y2 - y0) * (px_c - x2) + (x0 - x2) * (py_c - y2)) * inv
            w2 = 1.0 - w0 - w1
            if w0 >= -1e-4 and w1 >= -1e-4 and w2 >= -1e-4:
                u = w0 * u0 + w1 * u1 + w2 * u2
                vv = w0 * vv0 + w1 * vv1 + w2 * vv2
                tu = max(0, min(tw - 1, int(u)))
                tv = max(0, min(th - 1, int(vv)))
                r, g, b, a = tex_px[tu, tv]
                if a < 20:
                    continue
                dst_px[px_i, py] = (clamp(r * light), clamp(g * light), clamp(b * light), 255)


def render_geo_tile(geo, tex_img, w=220, h=240, yaw_deg=30.0, pitch_deg=24.0, fixed_scale=None, ground_y_px=None):
    tw, th = tex_img.size
    tex_px = tex_img.load()
    face_defs = [
        ("north", (0, 1, 2, 3), 0.98),
        ("south", (5, 4, 7, 6), 0.78),
        ("west",  (4, 0, 3, 7), 0.84),
        ("east",  (1, 5, 6, 2), 0.92),
        ("up",    (4, 5, 1, 0), 1.08),
        ("down",  (3, 2, 6, 7), 0.58),
    ]
    yaw, pitch = math.radians(yaw_deg), math.radians(pitch_deg)
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)

    def proj(p):
        x, y, z = p
        x1 = x * cy + z * sy
        z1 = -x * sy + z * cy
        y2 = y * cp - z1 * sp
        z2 = y * sp + z1 * cp
        return (x1, y2, z2)

    quads = []
    for b in geo["bones"]:
        for c in b.get("cubes", []):
            ox, oy, oz = c["origin"]
            sx, sy_, sz = c["size"]
            corners = [
                (ox, oy + sy_, oz),
                (ox + sx, oy + sy_, oz),
                (ox + sx, oy, oz),
                (ox, oy, oz),
                (ox, oy + sy_, oz + sz),
                (ox + sx, oy + sy_, oz + sz),
                (ox + sx, oy, oz + sz),
                (ox, oy, oz + sz),
            ]
            if "rotation" in c:
                corners = [_rot_xyz(pt, c["rotation"], c.get("pivot")) for pt in corners]
            uv_map = c["uv"]
            for fname, idxs, light in face_defs:
                f = uv_map[fname]
                u0, v0 = f["uv"]
                uw, vh = f["uv_size"]
                pts3 = [proj(corners[i]) for i in idxs]
                ux, uy = pts3[1][0] - pts3[0][0], pts3[1][1] - pts3[0][1]
                vx, vy = pts3[2][0] - pts3[0][0], pts3[2][1] - pts3[0][1]
                if ux * vy - uy * vx > 0:
                    continue
                depth = sum(p[2] for p in pts3) * 0.25
                uvs = [(u0, v0), (u0 + uw, v0), (u0 + uw, v0 + vh), (u0, v0 + vh)]
                quads.append((depth, pts3, uvs, light))

    tile = Image.new("RGBA", (w, h), (18, 24, 36, 255))
    if not quads:
        return tile
    xs = [p[0] for q in quads for p in q[1]]
    ys = [p[1] for q in quads for p in q[1]]
    span_x = max(1.0, max(xs) - min(xs))
    span_y = max(1.0, max(ys) - min(ys))
    scale = fixed_scale if fixed_scale is not None else min((w - 26) / span_x, (h - 44) / span_y)
    cx = (min(xs) + max(xs)) * 0.5
    if ground_y_px is not None:
        base_y = proj((0.0, 0.0, 0.0))[1]
        y_off = ground_y_px
        def to_sy(py_val):
            return y_off - (py_val - base_y) * scale
    else:
        cy_mid = (min(ys) + max(ys)) * 0.5
        def to_sy(py_val):
            return (h - 20) * 0.5 - (py_val - cy_mid) * scale

    quads.sort(key=lambda q: q[0], reverse=True)
    dst_px = tile.load()
    for _, pts3, uvs, light in quads:
        spts = [
            (w * 0.5 + (p[0] - cx) * scale, to_sy(p[1]), uvs[i][0], uvs[i][1])
            for i, p in enumerate(pts3)
        ]
        _raster_tri(dst_px, w, h, spts[0], spts[1], spts[2], tex_px, tw, th, light)
        _raster_tri(dst_px, w, h, spts[0], spts[2], spts[3], tex_px, tw, th, light)
    return tile


def generate_qa_sheet(geos, atlas_img, icons):
    pad = 12
    tile_w = 166
    pair_w = tile_w * 2 + 4
    row1_h = 252
    row2_h = 216
    w = 5 * pair_w + 6 * pad
    h = 44 + row1_h + pad + row2_h + 2 * pad

    sheet = Image.new("RGBA", (w, h), (12, 16, 26, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text(
        (pad, 14),
        "FCX Navidad v1.11.0 - 5 Baterias Pirotecnicas 3D a Escala (incl. Imperial 1,000 Tiros) + Atlas 128x256 + 5 Iconos 16x16",
        fill=(252, 224, 128, 255),
    )

    specs = [
        (0, "Nv1: Chica (100 Tiros)"),
        (1, "Nv2: Mediana (200 Tiros)"),
        (2, "Nv3: Grande (300 Tiros)"),
        (3, "Nv4: Suprema (500 Tiros)"),
        (4, "Nv5: IMPERIAL (1,000 Tiros)"),
    ]
    shared_scale = 3.9
    ground_y = 180
    for i, (gidx, lbl) in enumerate(specs):
        x0 = pad + i * (pair_w + pad)
        y0 = 44
        front = render_geo_tile(geos[gidx], atlas_img, tile_w, row1_h - 26, yaw_deg=26.0, pitch_deg=-24.0, fixed_scale=shared_scale, ground_y_px=ground_y)
        back = render_geo_tile(geos[gidx], atlas_img, tile_w, row1_h - 26, yaw_deg=206.0, pitch_deg=-24.0, fixed_scale=shared_scale, ground_y_px=ground_y)
        ImageDraw.Draw(front).line([(8, ground_y), (tile_w - 8, ground_y)], fill=(64, 82, 112, 255), width=1)
        ImageDraw.Draw(back).line([(8, ground_y), (tile_w - 8, ground_y)], fill=(64, 82, 112, 255), width=1)
        ImageDraw.Draw(front).text((6, 6), "Frontal 3/4", fill=(180, 210, 245, 255))
        ImageDraw.Draw(back).text((6, 6), "Trasera 3/4", fill=(180, 210, 245, 255))
        sheet.paste(front, (x0, y0))
        sheet.paste(back, (x0 + tile_w + 4, y0))
        bg_bar = (54, 24, 34, 255) if gidx == 4 else (22, 30, 46, 255)
        fg_bar = (255, 224, 112, 255) if gidx == 4 else (246, 248, 255, 255)
        draw.rectangle([x0, y0 + row1_h - 26, x0 + pair_w, y0 + row1_h], fill=bg_bar)
        draw.text((x0 + 10, y0 + row1_h - 20), lbl, fill=fg_bar)

    # Fila 2: Atlas 128x160 activo ampliado + 5 iconos 16x16
    y2 = 44 + row1_h + pad
    atlas_box_w = 240
    draw.rectangle([pad, y2, pad + atlas_box_w, y2 + row2_h], fill=(20, 26, 40, 255))
    atlas_crop = atlas_img.crop((0, 0, 128, 160)).resize((140, 175), Image.NEAREST)
    sheet.paste(atlas_crop, (pad + (atlas_box_w - 140) // 2, y2 + 10), atlas_crop)
    draw.text((pad + 14, y2 + row2_h - 22), "Atlas Activo (128x256)", fill=(242, 246, 255, 255))

    icon_keys = [
        ("fcx_bateria_chica", "Chica (100)"),
        ("fcx_bateria_mediana", "Mediana (200)"),
        ("fcx_bateria_grande", "Grande (300)"),
        ("fcx_bateria_suprema", "Suprema (500)"),
        ("fcx_bateria_imperial_1000", "IMPERIAL (1,000)"),
    ]
    cur_x = pad + atlas_box_w + pad
    rem_w = w - cur_x - pad
    slot_w = (rem_w - (len(icon_keys) - 1) * pad) // len(icon_keys)
    for i, (ikey, lbl) in enumerate(icon_keys):
        ix = cur_x + i * (slot_w + pad)
        draw.rectangle([ix, y2, ix + slot_w, y2 + row2_h], fill=(38, 20, 28, 255) if i == 4 else (20, 26, 40, 255))
        scaled = icons[ikey].resize((128, 128), Image.NEAREST)
        sheet.paste(scaled, (ix + (slot_w - 128) // 2, y2 + 28), scaled)
        draw.text((ix + 16, y2 + row2_h - 22), lbl, fill=(255, 224, 112, 255) if i == 4 else (242, 246, 255, 255))

    out = os.path.join(QA_DIR, "phase9_imperial_1000_cakes.png")
    sheet.save(out, optimize=True)
    return out


def main():
    icons = generate_item_icons()
    atlas_path, atlas_img = generate_cake_atlas()
    geos = generate_cake_models_and_entity()
    parts = generate_molang_particles()
    generate_bp_items_and_recipes()
    update_translations()
    qa_png = generate_qa_sheet(geos, atlas_img, icons)
    print(f"[OK] Baterias 100-1000 generadas: {len(icons)} iconos, atlas={os.path.basename(atlas_path)} ({atlas_img.size[0]}x{atlas_img.size[1]}), {len(geos)} modelos 3D, {len(parts)} particulas Molang, 5 items + 5 recetas.")
    print(f"[OK] Preview QA generado: {qa_png}")


if __name__ == "__main__":
    main()
