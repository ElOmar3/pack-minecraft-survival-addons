#!/usr/bin/env python3
"""
Generador reproducible (Fase 9B v1.9.0) — Gran Feria Pirotecnica Mexicana:
16 Pirotecnias Reales (Arrojadizas, de Mano, de Piso 3D y Torito de Feria).

Genera:
  - 1 atlas 128x128 pixel-art compartido (textures/entity/fcx/firework_feria.png)
  - 11 geometrias 3D per-face UV compactas (models/entity/fcx_firework_feria.geo.json):
      0 = Volcan Dorado 3D
      1 = Rehilete / Rueda de Santa Catarina 3D
      2 = Metralleta / Ristra 3D
      3 = Mortero Calibre Grueso 3D
      4 = Torito de Feria 3D
      5 = Huevo de Codorniz
      6 = Bomba de Humo
      7 = Buscapies / Raton Loco
      8 = R-15 Canon Trueno
      9 = Abejita / Helicoptero
     10 = Bomba Estroboscopica
  - Animaciones (animations/fcx_firework_feria.animation.json)
  - Render Controller + Client Entity + Behavior Entity (fcx:firework_feria_prop)
  - 3 particulas custom 1.10.0 con MolangVariableMap:
      fcx:fw_color_smoke, fcx:fw_fountain_spark, fcx:fw_shock_ring
  - 16 iconos 16x16 pixel-art + item_texture.json + 16 items BP (1.21.50)
  - 12 recetas crafteables (1.20.10 con unlock)
  - Traducciones duales RP + BP (es_MX, es_ES, en_US, UTF-8 sin BOM)
  - Panel QA 3D per-texel en docs/qa_audit/phase9b_feria_pirotecnia.png
"""

from __future__ import annotations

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


def clamp(v: float) -> int:
    return max(0, min(255, int(round(v))))


def shade(rgb: tuple[int, int, int], f: float) -> tuple[int, int, int, int]:
    return (clamp(rgb[0] * f), clamp(rgb[1] * f), clamp(rgb[2] * f), 255)


def hnoise(x: int, y: int, seed: int = 0) -> int:
    n = (x * 73856093) ^ (y * 19349663) ^ (seed * 83492791)
    n = ((n >> 13) ^ n) * 1274126177
    return ((n >> 16) ^ n) & 255


def write_json(path: str, data: object, compact: bool = False) -> None:
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        if compact:
            json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
        else:
            json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def tile_uv_128(
    col: int,
    row: int,
    top_col: int | None = None,
    top_row: int | None = None,
    front_col: int | None = None,
    front_row: int | None = None,
) -> dict:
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


def cube(origin, size, uv, rot=None, piv=None) -> dict:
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


def fill_tile(px, col: int, row: int, size: int, fn) -> None:
    ox, oy = col * size, row * size
    for y in range(size):
        for x in range(size):
            px[ox + x, oy + y] = fn(x, y)


# =========================================================================
# 1. ATLAS COMPARTIDO 128x128 PIXEL-ART (textures/entity/fcx/firework_feria.png)
# =========================================================================
# Grilla 4x4 (tiles de 32x32):
# (0,0) Papel rojo/oro con etiqueta de llamas (Volcan)
# (1,0) Boquilla quemada / polvora oscura + aro dorado
# (2,0) Madera artesanal / poste + vetas y clavos (Rehilete, Mortero, Torito)
# (3,0) Rueda multicolor festiva + espiral (Rehilete)
# (0,1) Cohetito rojo metralleta con bandas doradas
# (1,1) Cuerda trenzada / mecha de polvora + punta encendida
# (2,1) Tubo de mortero acero negro/dorado reforzado con remaches
# (3,1) Franja diagonal amarillo/negro/rojo de peligro (Mortero & R-15)
# (0,2) Cuerpo de Torito artesanal rojo/negro con motivos dorados
# (1,2) Cabeza de Torito (ojos brillantes, morro oscuro, nariz con argolla)
# (2,2) Cuerno blanco marfil sombreado + base oscura
# (3,2) Huevo de codorniz crema moteado marron
# (0,3) Cilindro metalico tricolor (Bomba de Humo)
# (1,3) Buscapies rojo/amarillo rayado con chispa
# (2,3) Abejita rayada amarillo/negro + ala translúcida
# (3,3) Bomba Estroboscopica blanca/cian con nucleo luminoso

def generate_feria_atlas() -> str:
    img = Image.new("RGBA", (128, 128), (0, 0, 0, 255))
    px = img.load()

    def ao_edge(x: int, y: int) -> float:
        d = min(x, y, 31 - x, 31 - y)
        if d <= 1:
            return 0.72
        if d == 2:
            return 0.86
        return 1.0

    # (0,0) Volcan rojo/oro con llamas
    def t_volcan_body(x, y):
        n = (hnoise(x, y, 11) - 128) / 900.0
        grad = 1.08 - (y / 31.0) * 0.24
        base = (196, 30, 34)
        # Borde dorado superior/inferior
        if y in (2, 3, 28, 29):
            base = (242, 198, 56)
        # Llamas pixel-art en el centro
        elif 9 <= y <= 24:
            wave = math.sin(x * 0.65) * 3.0 + math.cos(x * 1.3) * 1.5
            flame_top = 12 + wave
            if y >= flame_top:
                if y >= flame_top + 4:
                    base = (255, 224, 72)
                else:
                    base = (248, 132, 26)
        return shade(base, grad * ao_edge(x, y) + n)

    # (1,0) Boquilla quemada / polvora oscura
    def t_charred_nozzle(x, y):
        dx, dy = x - 15.5, y - 15.5
        dist = math.hypot(dx, dy)
        n = (hnoise(x, y, 22) - 128) / 700.0
        if dist < 8.5:
            return shade((28, 26, 30), 0.9 + n)
        if dist < 11.2:
            return shade((232, 184, 52), 1.0 + n)
        if dist < 13.5:
            return shade((142, 32, 28), 0.92 + n)
        return shade((56, 48, 44), 0.88 * ao_edge(x, y) + n)

    # (2,0) Madera artesanal con vetas y clavos
    def t_wood(x, y):
        grain = math.sin(y * 0.55 + (hnoise(x // 3, y, 33) / 120.0)) * 0.08
        n = (hnoise(x, y, 34) - 128) / 900.0
        base = (132, 86, 46)
        if x % 8 == 0:
            base = (98, 60, 30)
        if (x in (4, 27)) and (y in (4, 27)):
            return shade((212, 182, 92), 1.05)  # clavo dorado
        return shade(base, (1.0 + grain) * ao_edge(x, y) + n)

    # (3,0) Rueda multicolor festiva (Rehilete)
    def t_rehilete_wheel(x, y):
        dx, dy = x - 15.5, y - 15.5
        ang = (math.atan2(dy, dx) + math.pi) / (2.0 * math.pi)
        dist = math.hypot(dx, dy)
        n = (hnoise(x, y, 41) - 128) / 900.0
        if dist < 4.0:
            return shade((246, 206, 62), 1.05 + n)
        if dist > 13.5:
            return shade((230, 180, 44), 0.95 + n)
        sector = int((ang * 8.0 + dist * 0.08) % 4)
        cols = [(216, 36, 42), (34, 168, 72), (245, 206, 54), (42, 142, 232)]
        return shade(cols[sector], (1.06 - dist * 0.015) * ao_edge(x, y) + n)

    # (0,1) Cohetito rojo metralleta con bandas doradas
    def t_firecracker_red(x, y):
        n = (hnoise(x, y, 51) - 128) / 850.0
        cyl = 0.84 + 0.24 * math.sin((x / 31.0) * math.pi)
        base = (212, 28, 32)
        if y in (4, 5, 26, 27):
            base = (248, 208, 62)
        elif 13 <= y <= 18 and 10 <= x <= 21:
            base = (246, 236, 198)
            if (x + y) % 3 == 0:
                base = (204, 34, 34)
        return shade(base, cyl * ao_edge(x, y) + n)

    # (1,1) Cuerda trenzada / mecha de polvora
    def t_rope_fuse(x, y):
        n = (hnoise(x, y, 61) - 128) / 750.0
        braid = ((x + y) // 3) % 2
        base = (198, 174, 126) if braid == 0 else (154, 130, 88)
        if y < 5:
            base = (255, 162, 42) if (x + y) % 2 == 0 else (255, 236, 120)
        return shade(base, ao_edge(x, y) + n)

    # (2,1) Tubo de mortero acero negro/dorado reforzado
    def t_mortar_steel(x, y):
        n = (hnoise(x, y, 71) - 128) / 850.0
        cyl = 0.78 + 0.34 * math.sin((x / 31.0) * math.pi)
        base = (48, 52, 62)
        if y in (3, 4, 15, 16, 27, 28):
            base = (224, 178, 54)
            if x % 6 == 2:
                base = (255, 232, 128)  # remache
        return shade(base, cyl * ao_edge(x, y) + n)

    # (3,1) Franja de peligro rojo/amarillo/negro (Mortero & R-15)
    def t_hazard(x, y):
        n = (hnoise(x, y, 81) - 128) / 850.0
        stripe = ((x + y) // 5) % 3
        if stripe == 0:
            base = (214, 34, 36)
        elif stripe == 1:
            base = (246, 202, 44)
        else:
            base = (34, 34, 40)
        return shade(base, ao_edge(x, y) + n)

    # (0,2) Cuerpo de Torito artesanal rojo/negro con motivos dorados
    def t_torito_body(x, y):
        n = (hnoise(x, y, 91) - 128) / 850.0
        grad = 1.08 - (y / 31.0) * 0.22
        base = (42, 34, 36) if y < 14 else (194, 28, 34)
        # Borde y greca dorada mexicana
        if y in (13, 14, 28, 29):
            base = (246, 198, 54)
        elif y in (6, 7, 21, 22) and ((x // 4) % 2 == 0):
            base = (248, 214, 78)
        elif (x in (2, 3, 28, 29)):
            base = (224, 176, 48)
        # Textura de carrizo cruzado sutil
        if (x % 6 == 0 or y % 6 == 0) and base == (42, 34, 36):
            base = (64, 52, 54)
        return shade(base, grad * ao_edge(x, y) + n)

    # (1,2) Cabeza de Torito (ojos brillantes, morro, argolla dorada)
    def t_torito_head(x, y):
        n = (hnoise(x, y, 101) - 128) / 850.0
        base = (46, 36, 38)
        # Frente roja decorada
        if 3 <= y <= 10 and 8 <= x <= 23:
            base = (198, 30, 36)
            if y in (6, 7) and 13 <= x <= 18:
                base = (248, 206, 56)
        # Ojos feroces amarillos con pupila roja
        if (11 <= y <= 15) and ((6 <= x <= 11) or (20 <= x <= 25)):
            base = (255, 228, 72)
            if (12 <= y <= 14) and ((8 <= x <= 9) or (22 <= x <= 23)):
                base = (210, 24, 24)
        # Morro y fosas
        if 19 <= y <= 27 and 7 <= x <= 24:
            base = (72, 56, 56)
            if (21 <= y <= 23) and (x in (10, 11, 20, 21)):
                base = (24, 18, 20)
        # Argolla dorada en nariz
        if (24 <= y <= 29) and (13 <= x <= 18):
            if y in (24, 29) or x in (13, 18):
                base = (252, 212, 64)
        return shade(base, ao_edge(x, y) + n)

    # (2,2) Cuerno marfil sombreado
    def t_horn(x, y):
        n = (hnoise(x, y, 111) - 128) / 900.0
        f = 1.06 - (y / 31.0) * 0.25
        base = (244, 236, 216) if y < 22 else (112, 98, 86)
        return shade(base, f * ao_edge(x, y) + n)

    # (3,2) Huevo de codorniz crema moteado
    def t_quail_egg(x, y):
        n = hnoise(x, y, 121)
        base = (232, 224, 202)
        if ((x * 3 + y * 5) % 11 == 0 and n > 110) or (n > 218):
            base = (96, 74, 52)
        elif n > 188:
            base = (146, 118, 86)
        grad = 1.08 - (y / 31.0) * 0.24
        return shade(base, grad * ao_edge(x, y))

    # (0,3) Bomba de Humo (cilindro metalico tricolor)
    def t_smoke_can(x, y):
        n = (hnoise(x, y, 131) - 128) / 850.0
        cyl = 0.80 + 0.30 * math.sin((x / 31.0) * math.pi)
        if y < 6 or y > 25:
            base = (168, 176, 186)
        elif y < 12:
            base = (28, 174, 82)
        elif y < 19:
            base = (244, 244, 246)
        else:
            base = (214, 34, 42)
        return shade(base, cyl * ao_edge(x, y) + n)

    # (1,3) Buscapies rojo/amarillo rayado
    def t_buscapies(x, y):
        n = (hnoise(x, y, 141) - 128) / 850.0
        cyl = 0.82 + 0.26 * math.sin((x / 31.0) * math.pi)
        stripe = ((x + y * 2) // 6) % 2
        base = (224, 36, 28) if stripe == 0 else (252, 206, 42)
        return shade(base, cyl * ao_edge(x, y) + n)

    # (2,3) Abejita rayada amarillo/negro
    def t_abejita(x, y):
        n = (hnoise(x, y, 151) - 128) / 850.0
        cyl = 0.84 + 0.26 * math.sin((x / 31.0) * math.pi)
        band = (y // 5) % 2
        base = (250, 206, 36) if band == 0 else (34, 32, 38)
        if y in (0, 1, 30, 31):
            base = (48, 198, 92)
        return shade(base, cyl * ao_edge(x, y) + n)

    # (3,3) Bomba Estroboscopica blanca/cian con nucleo brillante
    def t_strobe(x, y):
        n = (hnoise(x, y, 161) - 128) / 850.0
        cyl = 0.84 + 0.26 * math.sin((x / 31.0) * math.pi)
        if 11 <= y <= 20:
            base = (96, 242, 255) if (x + y) % 2 == 0 else (228, 252, 255)
        elif y in (9, 10, 21, 22):
            base = (36, 154, 216)
        else:
            base = (232, 238, 246)
        return shade(base, cyl * ao_edge(x, y) + n)

    tiles = [
        (0, 0, t_volcan_body),
        (1, 0, t_charred_nozzle),
        (2, 0, t_wood),
        (3, 0, t_rehilete_wheel),
        (0, 1, t_firecracker_red),
        (1, 1, t_rope_fuse),
        (2, 1, t_mortar_steel),
        (3, 1, t_hazard),
        (0, 2, t_torito_body),
        (1, 2, t_torito_head),
        (2, 2, t_horn),
        (3, 2, t_quail_egg),
        (0, 3, t_smoke_can),
        (1, 3, t_buscapies),
        (2, 3, t_abejita),
        (3, 3, t_strobe),
    ]
    for col, row, fn in tiles:
        fill_tile(px, col, row, 32, fn)

    out_path = os.path.join(RP_FCX_TEX, "firework_feria.png")
    img.save(out_path, optimize=True)
    return out_path


# =========================================================================
# 2. GEOMETRIAS 3D (11 VARIANTES EN models/entity/fcx_firework_feria.geo.json)
# =========================================================================

def build_volcan_geo() -> dict:
    uv_base = tile_uv_128(2, 0, top_col=2, top_row=0)
    uv_cone = tile_uv_128(0, 0, top_col=1, top_row=0, front_col=0, front_row=0)
    uv_noz = tile_uv_128(1, 0, top_col=1, top_row=0)
    uv_fuse = tile_uv_128(1, 1, top_col=1, top_row=1)
    return {
        "description": {
            "identifier": "geometry.fcx_feria_volcan",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 2.0,
            "visible_bounds_height": 2.0,
            "visible_bounds_offset": [0, 0.8, 0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0, 0, 0],
                "cubes": [
                    cube([-5.5, 0, -5.5], [11, 1.5, 11], uv_base),
                    cube([-4.5, 1.5, -4.5], [9, 3.5, 9], uv_cone),
                    cube([-3.5, 5.0, -3.5], [7, 3.5, 7], uv_cone),
                    cube([-2.5, 8.5, -2.5], [5, 3.0, 5], uv_cone),
                    cube([-1.6, 11.5, -1.6], [3.2, 2.0, 3.2], uv_noz),
                ],
            },
            {
                "name": "fuse",
                "parent": "root",
                "pivot": [0, 13.5, 0],
                "cubes": [
                    cube([-0.4, 13.3, -0.4], [0.8, 2.4, 0.8], uv_fuse, rot=[12, 0, 8], piv=[0, 13.5, 0]),
                ],
            },
        ],
    }


def build_rehilete_geo() -> dict:
    uv_wood = tile_uv_128(2, 0, top_col=2, top_row=0)
    uv_wheel = tile_uv_128(3, 0, top_col=3, top_row=0, front_col=3, front_row=0)
    uv_cart = tile_uv_128(0, 1, top_col=1, top_row=0)
    uv_hub = tile_uv_128(1, 0, top_col=1, top_row=0)
    wheel_cubes = [
        # Nucleo + disco octagonal (2 cuadrados rotados 45°)
        cube([-5.0, 11.0, -2.4], [10.0, 10.0, 1.2], uv_wheel),
        cube([-5.0, 11.0, -2.2], [10.0, 10.0, 1.0], uv_wheel, rot=[0, 0, 45], piv=[0, 16.0, -1.7]),
        cube([-1.5, 14.5, -3.0], [3.0, 3.0, 2.0], uv_hub),
        # 4 cartuchos tangenciales de polvora alrededor del borde
        cube([-2.8, 20.6, -2.6], [5.6, 1.8, 1.8], uv_cart),
        cube([-2.8, 9.6, -2.6], [5.6, 1.8, 1.8], uv_cart),
        cube([4.6, 13.2, -2.6], [1.8, 5.6, 1.8], uv_cart),
        cube([-6.4, 13.2, -2.6], [1.8, 5.6, 1.8], uv_cart),
    ]
    return {
        "description": {
            "identifier": "geometry.fcx_feria_rehilete",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 2.2,
            "visible_bounds_height": 2.4,
            "visible_bounds_offset": [0, 1.1, 0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0, 0, 0],
                "cubes": [
                    cube([-4.0, 0, -4.0], [8.0, 1.5, 8.0], uv_wood),
                    cube([-1.2, 1.5, -1.0], [2.4, 16.5, 2.4], uv_wood),
                ],
            },
            {
                "name": "wheel",
                "parent": "root",
                "pivot": [0, 16.0, -1.7],
                "cubes": wheel_cubes,
            },
        ],
    }


def build_metralleta_geo() -> dict:
    uv_rope = tile_uv_128(1, 1, top_col=1, top_row=1)
    uv_red = tile_uv_128(0, 1, top_col=1, top_row=0)
    uv_haz = tile_uv_128(3, 1, top_col=1, top_row=0)
    cubes = [
        # Cuerda trenzada extendida en el suelo (24 px = 1.5 bloques)
        cube([-0.6, 0.2, -12.0], [1.2, 0.9, 24.0], uv_rope),
        # Cabeza detonadora al final
        cube([-1.8, 0.0, 10.5], [3.6, 2.2, 3.2], uv_haz),
    ]
    # 12 cohetitos rojos atados en espiga (izquierda / derecha alternados)
    for i in range(12):
        z = -10.2 + i * 1.85
        side = -1 if (i % 2 == 0) else 1
        ox = -3.4 if side < 0 else 0.4
        cubes.append(
            cube(
                [ox, 0.2, z],
                [3.0, 1.1, 1.1],
                uv_red,
                rot=[0, 26 * side, 0],
                piv=[0, 0.75, z + 0.55],
            )
        )
    return {
        "description": {
            "identifier": "geometry.fcx_feria_metralleta",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 2.4,
            "visible_bounds_height": 1.2,
            "visible_bounds_offset": [0, 0.4, 0],
        },
        "bones": [
            {"name": "root", "pivot": [0, 0, 0], "cubes": cubes},
            {
                "name": "fuse",
                "parent": "root",
                "pivot": [0, 0.8, -12.0],
                "cubes": [
                    cube([-0.4, 0.4, -14.2], [0.8, 0.8, 2.4], uv_rope, rot=[10, 12, 0], piv=[0, 0.8, -12.0]),
                ],
            },
        ],
    }


def build_mortero_geo() -> dict:
    uv_wood = tile_uv_128(2, 0, top_col=2, top_row=0)
    uv_steel = tile_uv_128(2, 1, top_col=1, top_row=0)
    uv_haz = tile_uv_128(3, 1, top_col=1, top_row=0)
    uv_fuse = tile_uv_128(1, 1, top_col=1, top_row=1)
    return {
        "description": {
            "identifier": "geometry.fcx_feria_mortero",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 2.0,
            "visible_bounds_height": 2.2,
            "visible_bounds_offset": [0, 0.9, 0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0, 0, 0],
                "cubes": [
                    # Base de madera en cruz
                    cube([-6.5, 0.0, -2.2], [13.0, 1.8, 4.4], uv_wood),
                    cube([-2.2, 0.0, -6.5], [4.4, 1.8, 13.0], uv_wood),
                    # Soportes angulados laterales
                    cube([-4.2, 1.8, -1.2], [1.6, 4.5, 2.4], uv_wood, rot=[0, 0, -20], piv=[-3.4, 1.8, 0]),
                    cube([2.6, 1.8, -1.2], [1.6, 4.5, 2.4], uv_wood, rot=[0, 0, 20], piv=[3.4, 1.8, 0]),
                    # Tubo calibre grueso reforzado
                    cube([-3.0, 1.8, -3.0], [6.0, 14.5, 6.0], uv_steel),
                    # Franja de peligro roja/amarilla
                    cube([-3.25, 8.5, -3.25], [6.5, 3.2, 6.5], uv_haz),
                    # Collarin superior
                    cube([-3.4, 15.6, -3.4], [6.8, 1.4, 6.8], uv_steel),
                ],
            },
            {
                "name": "fuse",
                "parent": "root",
                "pivot": [3.0, 4.0, 0],
                "cubes": [
                    cube([2.8, 3.6, -0.4], [3.2, 0.8, 0.8], uv_fuse, rot=[0, 0, -25], piv=[3.0, 4.0, 0]),
                ],
            },
        ],
    }


def build_torito_geo() -> dict:
    uv_body = tile_uv_128(0, 2, top_col=0, top_row=2, front_col=0, front_row=2)
    uv_head = tile_uv_128(0, 2, top_col=0, top_row=2, front_col=1, front_row=2)
    uv_horn = tile_uv_128(2, 2, top_col=2, top_row=2)
    uv_wood = tile_uv_128(2, 0, top_col=2, top_row=0)
    uv_red = tile_uv_128(0, 1, top_col=1, top_row=0)
    uv_wheel = tile_uv_128(3, 0, top_col=3, top_row=0)
    uv_haz = tile_uv_128(3, 1, top_col=1, top_row=0)

    # Arcos superiores cargados de cohetitos
    sparks_cubes = [
        # 2 arcos de carrizo longitudinales + travesanos
        cube([-6.0, 15.0, -7.5], [1.2, 5.5, 1.2], uv_wood, rot=[0, 0, 22], piv=[-5.4, 15.0, -6.9]),
        cube([4.8, 15.0, -7.5], [1.2, 5.5, 1.2], uv_wood, rot=[0, 0, -22], piv=[5.4, 15.0, -6.9]),
        cube([-4.2, 19.6, -7.5], [8.4, 1.2, 1.2], uv_wood),
        cube([-6.0, 15.0, 0.0], [1.2, 6.2, 1.2], uv_wood, rot=[0, 0, 20], piv=[-5.4, 15.0, 0.6]),
        cube([4.8, 15.0, 0.0], [1.2, 6.2, 1.2], uv_wood, rot=[0, 0, -20], piv=[5.4, 15.0, 0.6]),
        cube([-4.2, 20.2, 0.0], [8.4, 1.2, 1.2], uv_wood),
        cube([-6.0, 15.0, 6.5], [1.2, 5.5, 1.2], uv_wood, rot=[0, 0, 22], piv=[-5.4, 15.0, 7.1]),
        cube([4.8, 15.0, 6.5], [1.2, 5.5, 1.2], uv_wood, rot=[0, 0, -22], piv=[5.4, 15.0, 7.1]),
        cube([-4.2, 19.6, 6.5], [8.4, 1.2, 1.2], uv_wood),
        # Riel central superior
        cube([-0.8, 20.2, -8.0], [1.6, 1.2, 16.0], uv_wood),
        # Cohetitos y mini-rehiletes montados en el lomo
        cube([-3.6, 20.6, -7.6], [1.4, 3.6, 1.4], uv_red),
        cube([2.2, 20.6, -7.6], [1.4, 3.6, 1.4], uv_red),
        cube([-3.6, 21.2, -0.2], [1.4, 4.2, 1.4], uv_haz),
        cube([-0.7, 21.4, -0.2], [1.4, 4.6, 1.4], uv_red),
        cube([2.2, 21.2, -0.2], [1.4, 4.2, 1.4], uv_haz),
        cube([-3.6, 20.6, 6.4], [1.4, 3.6, 1.4], uv_red),
        cube([2.2, 20.6, 6.4], [1.4, 3.6, 1.4], uv_red),
        # Mini ruedas laterales decorativas
        cube([-7.2, 11.5, -2.5], [1.0, 5.0, 5.0], uv_wheel),
        cube([6.2, 11.5, -2.5], [1.0, 5.0, 5.0], uv_wheel),
    ]

    return {
        "description": {
            "identifier": "geometry.fcx_feria_torito",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 3.0,
            "visible_bounds_height": 2.6,
            "visible_bounds_offset": [0, 1.1, 0],
        },
        "bones": [
            {"name": "root", "pivot": [0, 0, 0]},
            {
                "name": "body",
                "parent": "root",
                "pivot": [0, 9.0, 0],
                "cubes": [
                    # Estructura artesanal del cuerpo del toro
                    cube([-6.0, 6.5, -9.0], [12.0, 9.0, 18.0], uv_body),
                    # 4 patas de madera/carrizo con refuerzo
                    cube([-5.6, 0.0, -8.2], [2.2, 6.8, 2.2], uv_wood),
                    cube([3.4, 0.0, -8.2], [2.2, 6.8, 2.2], uv_wood),
                    cube([-5.6, 0.0, 6.0], [2.2, 6.8, 2.2], uv_wood),
                    cube([3.4, 0.0, 6.0], [2.2, 6.8, 2.2], uv_wood),
                    # Cola trenzada con mecha trasera
                    cube([-0.8, 10.0, 9.0], [1.6, 1.6, 4.2], uv_red, rot=[-25, 0, 0], piv=[0, 10.8, 9.0]),
                ],
            },
            {
                "name": "head",
                "parent": "body",
                "pivot": [0, 12.0, -9.0],
                "cubes": [
                    # Cabeza de toro (frente mirando a -Z)
                    cube([-4.5, 8.2, -16.0], [9.0, 7.6, 7.2], uv_head),
                    # Morro saliente
                    cube([-3.2, 8.0, -18.0], [6.4, 3.8, 2.2], uv_head),
                    # Cuernos blancos curvos
                    cube([-8.5, 13.6, -14.2], [4.2, 1.8, 1.8], uv_horn, rot=[0, 18, 12], piv=[-4.5, 14.5, -13.3]),
                    cube([-9.8, 14.8, -16.4], [1.8, 3.6, 1.8], uv_horn, rot=[24, 0, -14], piv=[-8.8, 14.8, -15.4]),
                    cube([4.3, 13.6, -14.2], [4.2, 1.8, 1.8], uv_horn, rot=[0, -18, -12], piv=[4.5, 14.5, -13.3]),
                    cube([8.0, 14.8, -16.4], [1.8, 3.6, 1.8], uv_horn, rot=[24, 0, 14], piv=[8.8, 14.8, -15.4]),
                ],
            },
            {
                "name": "sparks_frame",
                "parent": "body",
                "pivot": [0, 15.5, 0],
                "cubes": sparks_cubes,
            },
        ],
    }


def build_huevo_geo() -> dict:
    uv_egg = tile_uv_128(3, 2, top_col=3, top_row=2)
    uv_fuse = tile_uv_128(1, 1, top_col=1, top_row=1)
    return {
        "description": {
            "identifier": "geometry.fcx_feria_huevo",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 1.0,
            "visible_bounds_height": 1.0,
            "visible_bounds_offset": [0, 0.3, 0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0, 0, 0],
                "cubes": [
                    cube([-2.2, 0.2, -2.2], [4.4, 4.8, 4.4], uv_egg),
                    cube([-1.6, 4.8, -1.6], [3.2, 1.2, 3.2], uv_egg),
                ],
            },
            {
                "name": "fuse",
                "parent": "root",
                "pivot": [0, 6.0, 0],
                "cubes": [cube([-0.4, 5.8, -0.4], [0.8, 1.8, 0.8], uv_fuse, rot=[14, 0, 10], piv=[0, 6.0, 0])],
            },
        ],
    }


def build_humo_geo() -> dict:
    uv_can = tile_uv_128(0, 3, top_col=1, top_row=0)
    uv_ring = tile_uv_128(2, 1, top_col=2, top_row=1)
    return {
        "description": {
            "identifier": "geometry.fcx_feria_humo",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 1.0,
            "visible_bounds_height": 1.0,
            "visible_bounds_offset": [0, 0.35, 0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0, 0, 0],
                "cubes": [
                    cube([-2.0, 0.0, -2.0], [4.0, 6.2, 4.0], uv_can),
                    cube([-1.2, 6.2, -1.2], [2.4, 1.0, 2.4], uv_ring),
                    cube([1.0, 6.5, -0.4], [1.8, 1.4, 0.8], uv_ring),
                ],
            },
        ],
    }


def build_buscapies_geo() -> dict:
    uv_bp = tile_uv_128(1, 3, top_col=1, top_row=3)
    uv_fuse = tile_uv_128(1, 1, top_col=1, top_row=1)
    return {
        "description": {
            "identifier": "geometry.fcx_feria_buscapies",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 1.2,
            "visible_bounds_height": 0.8,
            "visible_bounds_offset": [0, 0.2, 0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0, 1.0, 0],
                "cubes": [
                    cube([-1.2, 0.3, -4.5], [2.4, 2.0, 7.6], uv_bp),
                    cube([-0.8, 0.6, -6.2], [1.6, 1.4, 1.8], uv_bp),
                ],
            },
            {
                "name": "fuse",
                "parent": "root",
                "pivot": [0, 1.2, 3.1],
                "cubes": [cube([-0.4, 0.8, 3.1], [0.8, 0.8, 2.6], uv_fuse)],
            },
        ],
    }


def build_r15_geo() -> dict:
    uv_haz = tile_uv_128(3, 1, top_col=1, top_row=0)
    uv_red = tile_uv_128(0, 1, top_col=1, top_row=0)
    uv_fuse = tile_uv_128(1, 1, top_col=1, top_row=1)
    return {
        "description": {
            "identifier": "geometry.fcx_feria_r15",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 1.2,
            "visible_bounds_height": 1.2,
            "visible_bounds_offset": [0, 0.4, 0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0, 0, 0],
                "cubes": [
                    # Cuerpo triangular/trapezoidal grande R-15
                    cube([-3.6, 0.0, -2.4], [7.2, 2.8, 4.8], uv_red),
                    cube([-2.6, 2.8, -2.0], [5.2, 2.4, 4.0], uv_haz),
                    cube([-1.5, 5.2, -1.5], [3.0, 1.6, 3.0], uv_red),
                ],
            },
            {
                "name": "fuse",
                "parent": "root",
                "pivot": [0, 6.8, 0],
                "cubes": [cube([-0.5, 6.6, -0.5], [1.0, 2.6, 1.0], uv_fuse, rot=[16, 0, -12], piv=[0, 6.8, 0])],
            },
        ],
    }


def build_abejita_geo() -> dict:
    uv_bee = tile_uv_128(2, 3, top_col=1, top_row=0)
    uv_wing = tile_uv_128(3, 3, top_col=3, top_row=3)
    return {
        "description": {
            "identifier": "geometry.fcx_feria_abejita",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 1.4,
            "visible_bounds_height": 1.0,
            "visible_bounds_offset": [0, 0.3, 0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0, 0, 0],
                "cubes": [
                    cube([-1.5, 0.0, -1.5], [3.0, 4.6, 3.0], uv_bee),
                ],
            },
            {
                "name": "rotor",
                "parent": "root",
                "pivot": [0, 4.4, 0],
                "cubes": [
                    cube([-5.8, 4.2, -0.8], [11.6, 0.6, 1.6], uv_wing, rot=[18, 0, 0], piv=[0, 4.5, 0]),
                    cube([-0.8, 4.2, -5.8], [1.6, 0.6, 11.6], uv_wing, rot=[0, 0, 18], piv=[0, 4.5, 0]),
                ],
            },
        ],
    }


def build_strobe_geo() -> dict:
    uv_st = tile_uv_128(3, 3, top_col=1, top_row=0)
    uv_fuse = tile_uv_128(1, 1, top_col=1, top_row=1)
    return {
        "description": {
            "identifier": "geometry.fcx_feria_strobe",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 1.0,
            "visible_bounds_height": 1.0,
            "visible_bounds_offset": [0, 0.3, 0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0, 0, 0],
                "cubes": [
                    cube([-2.0, 0.0, -2.0], [4.0, 5.2, 4.0], uv_st),
                    cube([-2.3, 1.6, -2.3], [4.6, 2.0, 4.6], uv_st),
                ],
            },
            {
                "name": "fuse",
                "parent": "root",
                "pivot": [0, 5.2, 0],
                "cubes": [cube([-0.4, 5.0, -0.4], [0.8, 1.6, 0.8], uv_fuse)],
            },
        ],
    }


def generate_feria_models_and_entity() -> None:
    geo_bundle = {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            build_volcan_geo(),
            build_rehilete_geo(),
            build_metralleta_geo(),
            build_mortero_geo(),
            build_torito_geo(),
            build_huevo_geo(),
            build_humo_geo(),
            build_buscapies_geo(),
            build_r15_geo(),
            build_abejita_geo(),
            build_strobe_geo(),
        ],
    }
    write_json(os.path.join(RP_MODELS, "fcx_firework_feria.geo.json"), geo_bundle, compact=True)

    # Animaciones
    anims = {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_feria.wheel_spin": {
                "loop": True,
                "bones": {
                    "wheel": {
                        "rotation": [0, 0, "query.life_time * 780.0"],
                    },
                },
            },
            "animation.fcx_feria.bee_spin": {
                "loop": True,
                "bones": {
                    "rotor": {
                        "rotation": [0, "query.life_time * 1650.0", 0],
                    },
                    "root": {
                        "rotation": ["math.sin(query.life_time * 40.0) * 6.0", 0, "math.cos(query.life_time * 40.0) * 6.0"],
                    },
                },
            },
            "animation.fcx_feria.torito_charge": {
                "loop": True,
                "bones": {
                    "body": {
                        "position": [0, "math.abs(math.sin(query.life_time * 14.0)) * 1.4", 0],
                        "rotation": ["math.sin(query.life_time * 14.0) * 5.0", 0, "math.cos(query.life_time * 7.0) * 4.5"],
                    },
                    "head": {
                        "rotation": ["math.sin(query.life_time * 14.0) * 9.0 - 4.0", "math.sin(query.life_time * 6.0) * 7.0", 0],
                    },
                    "sparks_frame": {
                        "rotation": [0, 0, "math.sin(query.life_time * 28.0) * 3.5"],
                    },
                },
            },
            "animation.fcx_feria.fuse_shake": {
                "loop": True,
                "bones": {
                    "fuse": {
                        "rotation": ["math.sin(query.life_time * 38.0) * 9.0", 0, "math.cos(query.life_time * 34.0) * 9.0"],
                    },
                    "root": {
                        "scale": [
                            "1.0 + math.sin(query.life_time * 26.0) * 0.02",
                            "1.0 - math.sin(query.life_time * 26.0) * 0.02",
                            "1.0 + math.sin(query.life_time * 26.0) * 0.02",
                        ],
                    },
                },
            },
        },
    }
    write_json(os.path.join(RP_ANIMS, "fcx_firework_feria.animation.json"), anims)

    # Render controller
    rc = {
        "format_version": "1.8.0",
        "render_controllers": {
            "controller.render.fcx_firework_feria": {
                "arrays": {
                    "geometries": {
                        "Array.geos": [
                            "Geometry.v0",
                            "Geometry.v1",
                            "Geometry.v2",
                            "Geometry.v3",
                            "Geometry.v4",
                            "Geometry.v5",
                            "Geometry.v6",
                            "Geometry.v7",
                            "Geometry.v8",
                            "Geometry.v9",
                            "Geometry.v10",
                        ]
                    }
                },
                "geometry": "Array.geos[query.variant]",
                "materials": [{"*": "Material.default"}],
                "textures": ["Texture.default"],
            }
        },
    }
    write_json(os.path.join(RP_RCS, "fcx_firework_feria.render_controllers.json"), rc)

    # Client Entity
    client_ent = {
        "format_version": "1.10.0",
        "minecraft:client_entity": {
            "description": {
                "identifier": "fcx:firework_feria_prop",
                "materials": {"default": "entity_alphatest"},
                "textures": {"default": "textures/entity/fcx/firework_feria"},
                "geometry": {
                    "v0": "geometry.fcx_feria_volcan",
                    "v1": "geometry.fcx_feria_rehilete",
                    "v2": "geometry.fcx_feria_metralleta",
                    "v3": "geometry.fcx_feria_mortero",
                    "v4": "geometry.fcx_feria_torito",
                    "v5": "geometry.fcx_feria_huevo",
                    "v6": "geometry.fcx_feria_humo",
                    "v7": "geometry.fcx_feria_buscapies",
                    "v8": "geometry.fcx_feria_r15",
                    "v9": "geometry.fcx_feria_abejita",
                    "v10": "geometry.fcx_feria_strobe",
                },
                "animations": {
                    "wheel_spin": "animation.fcx_feria.wheel_spin",
                    "bee_spin": "animation.fcx_feria.bee_spin",
                    "torito_charge": "animation.fcx_feria.torito_charge",
                    "fuse_shake": "animation.fcx_feria.fuse_shake",
                },
                "scripts": {
                    "animate": [
                        {"wheel_spin": "query.variant == 1 && query.mark_variant == 1"},
                        {"torito_charge": "query.variant == 4 && query.mark_variant == 1"},
                        {"bee_spin": "query.variant == 9 && query.mark_variant == 1"},
                        {"fuse_shake": "query.mark_variant == 1 && query.variant != 1 && query.variant != 4 && query.variant != 9"},
                    ]
                },
                "render_controllers": ["controller.render.fcx_firework_feria"],
            }
        },
    }
    write_json(os.path.join(RP_ENTITIES, "fcx_firework_feria_prop.entity.json"), client_ent)

    # Behavior Entity (1.21.0)
    comp_groups = {
        "fcx:active": {"minecraft:mark_variant": {"value": 1}},
        "fcx:idle": {"minecraft:mark_variant": {"value": 0}},
    }
    events = {
        "fcx:set_active": {"add": {"component_groups": ["fcx:active"]}, "remove": {"component_groups": ["fcx:idle"]}},
        "fcx:set_idle": {"add": {"component_groups": ["fcx:idle"]}, "remove": {"component_groups": ["fcx:active"]}},
    }
    for v in range(11):
        comp_groups[f"fcx:v{v}"] = {"minecraft:variant": {"value": v}}
        events[f"fcx:set_v{v}"] = {
            "add": {"component_groups": [f"fcx:v{v}"]},
            "remove": {"component_groups": [f"fcx:v{o}" for o in range(11) if o != v]},
        }

    bp_ent = {
        "format_version": "1.21.0",
        "minecraft:entity": {
            "description": {
                "identifier": "fcx:firework_feria_prop",
                "is_spawnable": False,
                "is_summonable": True,
                "is_experimental": False,
            },
            "component_groups": comp_groups,
            "components": {
                "minecraft:type_family": {"family": ["inanimate", "fcx_feria_prop"]},
                "minecraft:collision_box": {"width": 0.45, "height": 0.55},
                "minecraft:health": {"value": 9999, "max": 9999},
                "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": "no"}]},
                "minecraft:fire_immune": {},
                "minecraft:knockback_resistance": {"value": 1.0},
                "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
                "minecraft:physics": {"has_gravity": False, "has_collision": False},
                "minecraft:variant": {"value": 0},
                "minecraft:mark_variant": {"value": 0},
                "minecraft:nameable": {"allow_name_tag_renaming": False, "always_show": True},
            },
            "events": events,
        },
    }
    write_json(os.path.join(BP_ENTITIES, "fcx_firework_feria_prop.json"), bp_ent)


# =========================================================================
# 3. 3 NUEVAS PARTICULAS DINAMICAS CON MolangVariableMap (1.10.0)
# =========================================================================

def generate_feria_particles() -> None:
    # 1) fcx:fw_color_smoke — nube densa de humo RGB dinamico
    p_smoke = {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:fw_color_smoke",
                "basic_render_parameters": {
                    "material": "particles_blend",
                    "texture": "textures/particle/fcx_spark",
                },
            },
            "components": {
                "minecraft:emitter_initialization": {
                    "creation_expression": "variable.r = variable.r ? variable.r : 0.9; variable.g = variable.g ? variable.g : 0.9; variable.b = variable.b ? variable.b : 0.9;"
                },
                "minecraft:emitter_rate_instant": {"num_particles": 5},
                "minecraft:emitter_lifetime_once": {"active_time": 0.1},
                "minecraft:emitter_shape_sphere": {
                    "radius": 0.35,
                    "direction": "outwards",
                },
                "minecraft:particle_initialization": {
                    "per_render_expression": "variable.size_grow = 0.24 + (variable.particle_age / variable.particle_lifetime) * 0.58;"
                },
                "minecraft:particle_lifetime_expression": {"max_lifetime": "Math.random(1.8, 2.8)"},
                "minecraft:particle_initial_speed": "Math.random(0.5, 1.4)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": [0, 0.55, 0],
                    "linear_drag_coefficient": 1.6,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": ["variable.size_grow", "variable.size_grow"],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "variable.r",
                        "variable.g",
                        "variable.b",
                        "Math.clamp((1.0 - (variable.particle_age / variable.particle_lifetime)) * 0.72, 0.0, 0.72)",
                    ]
                },
            },
        },
    }

    # 2) fcx:fw_fountain_spark — chorro direccional rapido de chispas con gravedad
    p_fountain = {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:fw_fountain_spark",
                "basic_render_parameters": {
                    "material": "particles_add",
                    "texture": "textures/particle/fcx_spark",
                },
            },
            "components": {
                "minecraft:emitter_initialization": {
                    "creation_expression": "variable.r = variable.r ? variable.r : 1.0; variable.g = variable.g ? variable.g : 0.85; variable.b = variable.b ? variable.b : 0.25; variable.vx = variable.vx ? variable.vx : 0.0; variable.vy = variable.vy ? variable.vy : 4.5; variable.vz = variable.vz ? variable.vz : 0.0;"
                },
                "minecraft:emitter_rate_instant": {"num_particles": 4},
                "minecraft:emitter_lifetime_once": {"active_time": 0.05},
                "minecraft:emitter_shape_point": {
                    "offset": [0, 0, 0],
                    "direction": [
                        "variable.vx + Math.random(-0.85, 0.85)",
                        "variable.vy + Math.random(-0.4, 0.9)",
                        "variable.vz + Math.random(-0.85, 0.85)",
                    ],
                },
                "minecraft:particle_lifetime_expression": {"max_lifetime": "Math.random(0.45, 0.95)"},
                "minecraft:particle_initial_speed": "Math.random(2.4, 4.8)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": [0, -6.5, 0],
                    "linear_drag_coefficient": 0.9,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.14 * (1.0 - (variable.particle_age / variable.particle_lifetime) * 0.65)",
                        "0.14 * (1.0 - (variable.particle_age / variable.particle_lifetime) * 0.65)",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "variable.r",
                        "variable.g",
                        "variable.b",
                        "Math.clamp(1.0 - (variable.particle_age / variable.particle_lifetime), 0.0, 1.0)",
                    ]
                },
            },
        },
    }

    # 3) fcx:fw_shock_ring — anillo expansivo blanco/dorado de onda de choque
    p_shock = {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:fw_shock_ring",
                "basic_render_parameters": {
                    "material": "particles_add",
                    "texture": "textures/particle/fcx_spark",
                },
            },
            "components": {
                "minecraft:emitter_initialization": {
                    "creation_expression": "variable.r = variable.r ? variable.r : 1.0; variable.g = variable.g ? variable.g : 0.94; variable.b = variable.b ? variable.b : 0.72;"
                },
                "minecraft:emitter_rate_instant": {"num_particles": 26},
                "minecraft:emitter_lifetime_once": {"active_time": 0.05},
                "minecraft:emitter_shape_disc": {
                    "radius": 0.4,
                    "plane_normal": "y",
                    "surface_only": True,
                    "direction": "outwards",
                },
                "minecraft:particle_lifetime_expression": {"max_lifetime": "Math.random(0.42, 0.62)"},
                "minecraft:particle_initial_speed": "Math.random(7.5, 9.2)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": [0, 0.2, 0],
                    "linear_drag_coefficient": 2.4,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.22 + (variable.particle_age / variable.particle_lifetime) * 0.24",
                        "0.22 + (variable.particle_age / variable.particle_lifetime) * 0.24",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "variable.r",
                        "variable.g",
                        "variable.b",
                        "Math.clamp(1.0 - (variable.particle_age / variable.particle_lifetime), 0.0, 1.0)",
                    ]
                },
            },
        },
    }

    write_json(os.path.join(RP_PARTICLES, "fcx_fw_color_smoke.particle.json"), p_smoke)
    write_json(os.path.join(RP_PARTICLES, "fcx_fw_fountain_spark.particle.json"), p_fountain)
    write_json(os.path.join(RP_PARTICLES, "fcx_fw_shock_ring.particle.json"), p_shock)


# =========================================================================
# 4. 16 ICONOS 16x16 PIXEL-ART + ITEMS BP + RECETAS + TRADUCCIONES
# =========================================================================

ITEMS_9B = [
    # (id_suffix, tex_key, stack, glint, es_name, en_name)
    ("brujita", "fcx_brujita", 32, False, "Brujitas / Tronadores", "Snap Poppers"),
    ("huevo_codorniz", "fcx_huevo_codorniz", 16, False, "Huevo de Codorniz", "Quail Egg Crackle"),
    ("bomba_humo", "fcx_bomba_humo", 16, False, "Bomba de Humo de Colores", "Color Smoke Bomb"),
    ("buscapies", "fcx_buscapies", 16, False, "Buscapiés / Ratón Loco", "Ground Chaser"),
    ("paloma_r15", "fcx_paloma_r15", 8, False, "R-15 Cañón Trueno", "R-15 Thunder Cannon"),
    ("abejita", "fcx_abejita", 16, False, "Abejita Giratoria", "Spinning Bee Firework"),
    ("flash_strobe", "fcx_flash_strobe", 12, False, "Bomba Estroboscópica", "Strobe Flash Bomb"),
    ("vela_romana", "fcx_vela_romana", 4, False, "Vela Romana (8 Tiros)", "Roman Candle (8 Shots)"),
    ("luz_bengala", "fcx_luz_bengala", 16, False, "Luz de Bengala", "Sparkler"),
    ("chiflador", "fcx_chiflador", 16, False, "Chiflador de Varita", "Whistling Bottle Rocket"),
    ("mortero_mano", "fcx_mortero_mano", 1, True, "Mortero de Mano Festivo", "Festive Hand Mortar"),
    ("volcan_dorado", "fcx_volcan_dorado", 8, False, "Volcán Pirotécnico 3D", "3D Golden Volcano"),
    ("rehilete", "fcx_rehilete", 8, False, "Rehilete de Santa Catarina 3D", "3D Catherine Wheel"),
    ("metralleta", "fcx_metralleta", 8, False, "Metralleta / Ristra 24 Tiros 3D", "3D 24-Shot Firecracker String"),
    ("tubo_mortero", "fcx_tubo_mortero", 8, False, "Mortero Calibre Grueso 3D", "3D Heavy Mortar Tube"),
    ("torito_feria", "fcx_torito_feria", 2, True, "Torito de Feria 3D", "3D Mexican Fireworks Bull"),
]


def draw_icon_16(kind: str) -> Image.Image:
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    if kind == "brujita":
        # 3 bolsitas de papel blanco torcidas con chispita
        for cx, cy, col in [(5, 11, (242, 240, 234)), (11, 10, (236, 232, 224)), (8, 6, (250, 248, 242))]:
            d.rectangle([cx - 2, cy - 1, cx + 2, cy + 2], fill=(*col, 255), outline=(140, 134, 128, 255))
            d.point((cx, cy - 2), fill=(210, 198, 174, 255))
            d.point((cx + 1, cy - 3), fill=(255, 224, 72, 255))
        d.point((13, 3), fill=(255, 240, 120, 255))
        d.point((12, 4), fill=(255, 140, 32, 255))

    elif kind == "huevo_codorniz":
        d.ellipse([4, 4, 12, 14], fill=(234, 224, 198, 255), outline=(120, 96, 68, 255))
        for pt in [(6, 7), (9, 6), (7, 10), (10, 9), (8, 12), (6, 12)]:
            d.point(pt, fill=(98, 74, 48, 255))
        d.line([(8, 4), (9, 2)], fill=(176, 152, 104, 255))
        d.point((10, 1), fill=(255, 212, 54, 255))

    elif kind == "bomba_humo":
        d.rectangle([5, 5, 11, 14], fill=(214, 34, 42, 255), outline=(58, 62, 70, 255))
        d.rectangle([6, 6, 10, 8], fill=(32, 178, 86, 255))
        d.rectangle([6, 9, 10, 11], fill=(244, 246, 250, 255))
        d.rectangle([6, 3, 10, 5], fill=(168, 176, 186, 255))
        d.ellipse([10, 2, 13, 5], outline=(210, 216, 224, 255))
        d.point((4, 2), fill=(116, 238, 255, 220))
        d.point((3, 3), fill=(192, 248, 255, 200))

    elif kind == "buscapies":
        d.line([(3, 12), (12, 4)], fill=(226, 36, 32, 255), width=3)
        d.line([(5, 10), (10, 6)], fill=(252, 210, 44, 255), width=1)
        d.point((2, 13), fill=(255, 140, 24, 255))
        d.point((1, 14), fill=(255, 236, 92, 255))
        d.point((3, 14), fill=(255, 186, 48, 255))

    elif kind == "paloma_r15":
        # Gran triangulo rojo/negro/amarillo R-15
        d.polygon([(8, 2), (14, 14), (2, 14)], fill=(212, 28, 32, 255), outline=(44, 24, 24, 255))
        d.polygon([(8, 5), (11, 12), (5, 12)], fill=(248, 202, 42, 255))
        d.rectangle([7, 8, 9, 11], fill=(34, 34, 40, 255))
        d.line([(8, 2), (11, 1)], fill=(194, 168, 116, 255))
        d.point((12, 1), fill=(255, 230, 88, 255))

    elif kind == "abejita":
        d.rectangle([6, 6, 10, 14], fill=(250, 206, 36, 255), outline=(36, 34, 38, 255))
        d.line([(6, 8), (10, 8)], fill=(34, 32, 38, 255))
        d.line([(6, 11), (10, 11)], fill=(34, 32, 38, 255))
        d.line([(2, 5), (14, 5)], fill=(120, 240, 255, 255), width=2)
        d.point((8, 4), fill=(48, 202, 92, 255))

    elif kind == "flash_strobe":
        d.rectangle([5, 4, 11, 13], fill=(232, 240, 248, 255), outline=(66, 94, 124, 255))
        d.rectangle([6, 7, 10, 10], fill=(92, 244, 255, 255))
        for pt in [(8, 1), (8, 15), (2, 8), (14, 8), (3, 3), (13, 3)]:
            d.point(pt, fill=(210, 252, 255, 255))

    elif kind == "vela_romana":
        d.line([(3, 14), (11, 5)], fill=(208, 34, 38, 255), width=3)
        d.line([(4, 13), (10, 6)], fill=(248, 204, 54, 255), width=1)
        d.point((12, 4), fill=(255, 244, 130, 255))
        d.point((13, 3), fill=(64, 240, 112, 255))
        d.point((14, 2), fill=(92, 212, 255, 255))
        d.point((11, 2), fill=(255, 72, 180, 255))

    elif kind == "luz_bengala":
        d.line([(3, 14), (10, 7)], fill=(142, 148, 158, 255), width=1)
        d.line([(7, 10), (11, 6)], fill=(198, 174, 122, 255), width=2)
        for pt, c in [
            ((11, 5), (255, 252, 210, 255)),
            ((11, 2), (255, 214, 54, 255)),
            ((14, 5), (255, 214, 54, 255)),
            ((8, 4), (255, 168, 36, 255)),
            ((13, 8), (255, 168, 36, 255)),
            ((13, 3), (255, 242, 140, 255)),
            ((9, 2), (255, 242, 140, 255)),
        ]:
            d.point(pt, fill=c)

    elif kind == "chiflador":
        d.line([(3, 14), (10, 7)], fill=(164, 122, 72, 255), width=1)
        d.line([(8, 8), (12, 4)], fill=(42, 178, 88, 255), width=3)
        d.point((13, 3), fill=(224, 34, 40, 255))
        d.point((14, 2), fill=(255, 224, 68, 255))
        d.point((6, 10), fill=(232, 242, 255, 220))

    elif kind == "mortero_mano":
        d.line([(3, 12), (12, 4)], fill=(48, 54, 66, 255), width=4)
        d.line([(6, 9), (9, 6)], fill=(244, 198, 52, 255), width=2)
        d.rectangle([2, 11, 5, 14], fill=(138, 88, 46, 255))
        d.point((13, 3), fill=(255, 232, 82, 255))
        d.point((14, 2), fill=(255, 84, 84, 255))
        d.point((12, 2), fill=(72, 228, 255, 255))

    elif kind == "volcan_dorado":
        d.polygon([(8, 4), (13, 14), (3, 14)], fill=(198, 30, 34, 255), outline=(88, 20, 22, 255))
        d.polygon([(8, 7), (11, 13), (5, 13)], fill=(248, 196, 48, 255))
        d.rectangle([2, 13, 14, 15], fill=(132, 86, 46, 255))
        for pt in [(8, 2), (6, 3), (10, 3), (7, 1), (9, 1)]:
            d.point(pt, fill=(255, 236, 96, 255))

    elif kind == "rehilete":
        d.rectangle([7, 9, 9, 15], fill=(132, 86, 46, 255))
        d.ellipse([3, 2, 13, 12], fill=(245, 206, 54, 255), outline=(188, 34, 36, 255))
        d.pieslice([4, 3, 12, 11], 0, 90, fill=(34, 168, 72, 255))
        d.pieslice([4, 3, 12, 11], 180, 270, fill=(42, 142, 232, 255))
        d.rectangle([7, 6, 9, 8], fill=(48, 44, 48, 255))

    elif kind == "metralleta":
        d.line([(2, 13), (14, 3)], fill=(192, 166, 118, 255), width=1)
        for i in range(5):
            x = 3 + i * 2
            y = 12 - i * 2
            d.rectangle([x - 1, y - 1, x + 1, y], fill=(214, 28, 32, 255))
            d.rectangle([x, y + 1, x + 2, y + 2], fill=(244, 198, 52, 255))
        d.point((14, 2), fill=(255, 230, 84, 255))

    elif kind == "tubo_mortero":
        d.rectangle([2, 13, 14, 15], fill=(132, 86, 46, 255))
        d.rectangle([5, 3, 11, 13], fill=(48, 54, 66, 255), outline=(28, 32, 40, 255))
        d.rectangle([5, 7, 11, 9], fill=(214, 34, 36, 255))
        d.line([(5, 4), (11, 4)], fill=(244, 198, 52, 255))
        d.line([(5, 12), (11, 12)], fill=(244, 198, 52, 255))
        d.point((8, 1), fill=(255, 232, 92, 255))

    elif kind == "torito_feria":
        # Silueta artesanal del Torito con cuernos y arco de chispas
        d.rectangle([4, 7, 13, 12], fill=(196, 28, 34, 255), outline=(44, 32, 34, 255))
        d.rectangle([4, 7, 13, 9], fill=(46, 36, 38, 255))
        d.rectangle([2, 7, 5, 11], fill=(54, 42, 44, 255))
        d.line([(2, 6), (1, 4)], fill=(246, 238, 218, 255))
        d.line([(4, 6), (5, 4)], fill=(246, 238, 218, 255))
        d.rectangle([5, 12, 6, 15], fill=(132, 86, 46, 255))
        d.rectangle([11, 12, 12, 15], fill=(132, 86, 46, 255))
        d.arc([5, 2, 13, 8], 180, 360, fill=(246, 202, 52, 255))
        for pt in [(7, 2), (9, 1), (11, 2)]:
            d.point(pt, fill=(255, 238, 102, 255))

    return im


def generate_items_recipes_and_langs() -> dict[str, Image.Image]:
    item_tex_path = os.path.join(RP_DIR, "textures", "item_texture.json")
    with open(item_tex_path, "r", encoding="utf-8") as f:
        item_tex = json.load(f)
    tex_data = item_tex.setdefault("texture_data", {})

    icons: dict[str, Image.Image] = {}
    for suffix, tex_key, stack, glint, es_name, en_name in ITEMS_9B:
        im = draw_icon_16(suffix)
        icons[suffix] = im
        im.save(os.path.join(RP_ITEMS_TEX, f"{tex_key}.png"), optimize=True)
        tex_data[tex_key] = {"textures": [f"textures/items/{tex_key}"]}

        # Item BP 1.21.50
        comps = {
            "minecraft:icon": tex_key,
            "minecraft:max_stack_size": stack,
            "minecraft:display_name": {"value": es_name},
        }
        if glint:
            comps["minecraft:glint"] = True
        bp_item = {
            "format_version": "1.21.50",
            "minecraft:item": {
                "description": {
                    "identifier": f"fcx:{suffix}",
                    "menu_category": {"category": "items"},
                },
                "components": comps,
            },
        }
        write_json(os.path.join(BP_ITEMS, f"fcx_{suffix}.json"), bp_item)

    write_json(item_tex_path, item_tex)

    # 12 recetas crafteables (1.20.10 con unlock)
    recipes = [
        ("fcx_brujita", ["PPP", "PSP", "PPP"], {"P": "minecraft:paper", "S": "minecraft:sand"}, "fcx:brujita", 8, "minecraft:paper"),
        ("fcx_huevo_codorniz", [" P ", "PGP", " S "], {"P": "minecraft:paper", "G": "minecraft:gunpowder", "S": "minecraft:sand"}, "fcx:huevo_codorniz", 4, "minecraft:gunpowder"),
        ("fcx_bomba_humo", [" D ", "PGP", " P "], {"D": "minecraft:red_dye", "P": "minecraft:paper", "G": "minecraft:gunpowder"}, "fcx:bomba_humo", 4, "minecraft:gunpowder"),
        ("fcx_buscapies", ["  P", " G ", "P  "], {"P": "minecraft:paper", "G": "minecraft:gunpowder"}, "fcx:buscapies", 4, "minecraft:gunpowder"),
        ("fcx_paloma_r15", ["PGP", "GDG", "PGP"], {"P": "minecraft:paper", "G": "minecraft:gunpowder", "D": "minecraft:red_dye"}, "fcx:paloma_r15", 2, "minecraft:gunpowder"),
        ("fcx_abejita", ["P P", " G ", " Y "], {"P": "minecraft:paper", "G": "minecraft:gunpowder", "Y": "minecraft:yellow_dye"}, "fcx:abejita", 4, "minecraft:gunpowder"),
        ("fcx_luz_bengala", ["  L", " G ", "S  "], {"L": "minecraft:glowstone_dust", "G": "minecraft:gunpowder", "S": "minecraft:stick"}, "fcx:luz_bengala", 4, "minecraft:gunpowder"),
        ("fcx_chiflador", [" P ", " G ", " S "], {"P": "minecraft:paper", "G": "minecraft:gunpowder", "S": "minecraft:stick"}, "fcx:chiflador", 4, "minecraft:gunpowder"),
        ("fcx_vela_romana", ["LGL", "PGP", " S "], {"L": "minecraft:glowstone_dust", "G": "minecraft:gunpowder", "P": "minecraft:paper", "S": "minecraft:stick"}, "fcx:vela_romana", 2, "minecraft:gunpowder"),
        ("fcx_volcan_dorado", [" L ", "PGP", "GGG"], {"L": "minecraft:glowstone_dust", "P": "minecraft:paper", "G": "minecraft:gunpowder"}, "fcx:volcan_dorado", 2, "minecraft:gunpowder"),
        ("fcx_rehilete", ["GPG", "PSP", " S "], {"G": "minecraft:gunpowder", "P": "minecraft:paper", "S": "minecraft:stick"}, "fcx:rehilete", 2, "minecraft:gunpowder"),
        ("fcx_metralleta", ["GPG", "DDD", "GPG"], {"G": "minecraft:gunpowder", "P": "minecraft:paper", "D": "minecraft:red_dye"}, "fcx:metralleta", 2, "minecraft:gunpowder"),
    ]
    for rname, pattern, key_map, res_id, count, unlock_item in recipes:
        rec = {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": f"fcx:{rname}_recipe"},
                "tags": ["crafting_table"],
                "pattern": pattern,
                "key": {k: {"item": v} for k, v in key_map.items()},
                "unlock": [{"item": unlock_item}],
                "result": {"item": res_id, "count": count},
            },
        }
        write_json(os.path.join(BP_RECIPES, f"{rname}.json"), rec)

    # Traducciones duales (RP y BP, UTF-8 sin BOM)
    es_entries = {
        "entity.fcx:firework_feria_prop.name": "Pirotecnia de Feria 3D",
    }
    en_entries = {
        "entity.fcx:firework_feria_prop.name": "3D Fairground Firework",
    }
    for suffix, _, _, _, es_name, en_name in ITEMS_9B:
        es_entries[f"item.fcx:{suffix}"] = es_name
        es_entries[f"item.fcx:{suffix}.name"] = es_name
        en_entries[f"item.fcx:{suffix}"] = en_name
        en_entries[f"item.fcx:{suffix}.name"] = en_name

    for base_dir in (RP_DIR, BP_DIR):
        texts_dir = os.path.join(base_dir, "texts")
        for lang_file, mapping in (
            ("es_MX.lang", es_entries),
            ("es_ES.lang", es_entries),
            ("en_US.lang", en_entries),
        ):
            p = os.path.join(texts_dir, lang_file)
            lines = []
            existing = {}
            if os.path.exists(p):
                with open(p, "r", encoding="utf-8") as f:
                    for raw in f:
                        line = raw.rstrip("\r\n")
                        lines.append(line)
                        if "=" in line and not line.startswith("#"):
                            k = line.split("=", 1)[0].strip()
                            existing[k] = len(lines) - 1
            for k, v in mapping.items():
                entry = f"{k}={v}"
                if k in existing:
                    lines[existing[k]] = entry
                else:
                    lines.append(entry)
            with open(p, "w", encoding="utf-8", newline="\n") as f:
                f.write("\n".join(lines) + "\n")

    return icons


# =========================================================================
# 5. RENDER QA 3D PER-TEXEL (docs/qa_audit/phase9b_feria_pirotecnia.png)
# =========================================================================

def render_geo_panel(geo: dict, atlas: Image.Image, w: int, h: int, yaw_deg: float, pitch_deg: float, scale: float) -> Image.Image:
    im = Image.new("RGBA", (w, h), (22, 26, 36, 255))
    zbuf = [[-1e9] * w for _ in range(h)]
    apx = atlas.load()
    aw, ah = atlas.size

    yaw = math.radians(yaw_deg)
    pitch = math.radians(pitch_deg)
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)

    light = (0.45, 0.80, -0.40)
    ll = math.sqrt(sum(c * c for c in light))
    light = tuple(c / ll for c in light)

    def rot_pt(pt, rot, piv):
        if not rot:
            return pt
        x, y, z = pt[0] - piv[0], pt[1] - piv[1], pt[2] - piv[2]
        rx, ry, rz = [math.radians(a) for a in rot]
        # Z -> Y -> X
        if rz:
            c, s = math.cos(rz), math.sin(rz)
            x, y = x * c - y * s, x * s + y * c
        if ry:
            c, s = math.cos(ry), math.sin(ry)
            x, z = x * c + z * s, -x * s + z * c
        if rx:
            c, s = math.cos(rx), math.sin(rx)
            y, z = y * c - z * s, y * s + z * c
        return (x + piv[0], y + piv[1], z + piv[2])

    def proj(p):
        x, y, z = p
        # Bedrock Y up; cam rotation
        x1 = x * cy + z * sy
        z1 = -x * sy + z * cy
        y2 = y * cp - z1 * sp
        z2 = y * sp + z1 * cp
        return (w * 0.5 + x1 * scale, h * 0.74 - y2 * scale, z2)

    faces_def = [
        ("north", (0, 0, -1), [(0, 1, 0), (1, 1, 0), (1, 0, 0), (0, 0, 0)]),
        ("south", (0, 0, 1), [(1, 1, 1), (0, 1, 1), (0, 0, 1), (1, 0, 1)]),
        ("east", (1, 0, 0), [(1, 1, 0), (1, 1, 1), (1, 0, 1), (1, 0, 0)]),
        ("west", (-1, 0, 0), [(0, 1, 1), (0, 1, 0), (0, 0, 0), (0, 0, 1)]),
        ("up", (0, 1, 0), [(0, 1, 1), (1, 1, 1), (1, 1, 0), (0, 1, 0)]),
        ("down", (0, -1, 0), [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)]),
    ]

    px = im.load()
    for bone in geo.get("bones", []):
        for c in bone.get("cubes", []):
            ox, oy, oz = c["origin"]
            sx, sy_, sz = c["size"]
            rot = c.get("rotation")
            piv = c.get("pivot", [ox + sx * 0.5, oy + sy_ * 0.5, oz + sz * 0.5])
            uv_map = c["uv"]
            for fname, norm, corners in faces_def:
                fuv = uv_map.get(fname)
                if not fuv:
                    continue
                u0, v0 = fuv["uv"]
                us, vs = fuv["uv_size"]
                pts3 = [rot_pt((ox + cx * sx, oy + cy_ * sy_, oz + cz * sz), rot, piv) for cx, cy_, cz in corners]
                # Face normal in world
                e1 = tuple(pts3[1][i] - pts3[0][i] for i in range(3))
                e2 = tuple(pts3[3][i] - pts3[0][i] for i in range(3))
                nx = e1[1] * e2[2] - e1[2] * e2[1]
                ny = e1[2] * e2[0] - e1[0] * e2[2]
                nz = e1[0] * e2[1] - e1[1] * e2[0]
                nl = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
                nx, ny, nz = nx / nl, ny / nl, nz / nl
                # Shade
                ndotl = max(0.0, nx * light[0] + ny * light[1] + nz * light[2])
                lit = 0.56 + 0.44 * ndotl
                p2 = [proj(p) for p in pts3]
                # Rasterize 2 triangles
                for tri in ((0, 1, 2), (0, 2, 3)):
                    uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
                    a, b, d_ = p2[tri[0]], p2[tri[1]], p2[tri[2]]
                    ua, ub, ud = uvs[tri[0]], uvs[tri[1]], uvs[tri[2]]
                    minx = max(0, int(min(a[0], b[0], d_[0])))
                    maxx = min(w - 1, int(math.ceil(max(a[0], b[0], d_[0]))))
                    miny = max(0, int(min(a[1], b[1], d_[1])))
                    maxy = min(h - 1, int(math.ceil(max(a[1], b[1], d_[1]))))
                    denom = (b[1] - d_[1]) * (a[0] - d_[0]) + (d_[0] - b[0]) * (a[1] - d_[1])
                    if abs(denom) < 1e-5:
                        continue
                    invd = 1.0 / denom
                    for py_ in range(miny, maxy + 1):
                        for px_ in range(minx, maxx + 1):
                            w0 = ((b[1] - d_[1]) * (px_ - d_[0]) + (d_[0] - b[0]) * (py_ - d_[1])) * invd
                            w1 = ((d_[1] - a[1]) * (px_ - d_[0]) + (a[0] - d_[0]) * (py_ - d_[1])) * invd
                            w2 = 1.0 - w0 - w1
                            if w0 >= -0.002 and w1 >= -0.002 and w2 >= -0.002:
                                zv = w0 * a[2] + w1 * b[2] + w2 * d_[2]
                                if zv > zbuf[py_][px_]:
                                    tu = u0 + (w0 * ua[0] + w1 * ub[0] + w2 * ud[0]) * us
                                    tv = v0 + (w0 * ua[1] + w1 * ub[1] + w2 * ud[1]) * vs
                                    tx = max(0, min(aw - 1, int(tu)))
                                    ty = max(0, min(ah - 1, int(tv)))
                                    col = apx[tx, ty]
                                    if col[3] > 20:
                                        zbuf[py_][px_] = zv
                                        px[px_, py_] = (
                                            clamp(col[0] * lit),
                                            clamp(col[1] * lit),
                                            clamp(col[2] * lit),
                                            255,
                                        )
    return im


def generate_qa_sheet(atlas_path: str, icons: dict[str, Image.Image]) -> str:
    atlas = Image.open(atlas_path).convert("RGBA")
    with open(os.path.join(RP_MODELS, "fcx_firework_feria.geo.json"), "r", encoding="utf-8") as f:
        geos = json.load(f)["minecraft:geometry"]

    # Panel 1200 x 860
    sheet = Image.new("RGBA", (1200, 860), (14, 17, 24, 255))
    dr = ImageDraw.Draw(sheet)
    dr.text((18, 10), "FASE 9B (v1.9.0) — GRAN FERIA PIROTECNICA MEXICANA — QA 3D PER-TEXEL + ATLAS + 16 ICONOS", fill=(255, 224, 96, 255))

    # Row 1: 5 piezas principales (Frente 3/4)
    main_specs = [
        (0, "Volcan Dorado", 7.2),
        (1, "Rehilete 3D", 6.2),
        (2, "Metralleta 3D", 5.8),
        (3, "Mortero 3D", 6.8),
        (4, "Torito de Feria 3D", 5.0),
    ]
    for i, (idx, label, sc) in enumerate(main_specs):
        x = 18 + i * 234
        tile = render_geo_panel(geos[idx], atlas, 224, 190, 215, 22, sc)
        sheet.paste(tile, (x, 36))
        dr.rectangle([x, 36, x + 224, 226], outline=(76, 86, 108, 255))
        dr.text((x + 6, 40), f"{label} (Frente)", fill=(235, 240, 250, 255))

    # Row 2: 5 piezas principales (Espalda 3/4)
    for i, (idx, label, sc) in enumerate(main_specs):
        x = 18 + i * 234
        tile = render_geo_panel(geos[idx], atlas, 224, 190, 35, 22, sc)
        sheet.paste(tile, (x, 236))
        dr.rectangle([x, 236, x + 224, 426], outline=(76, 86, 108, 255))
        dr.text((x + 6, 240), f"{label} (Espalda)", fill=(185, 200, 224, 255))

    # Row 3: 6 arrojadizos 3D compactos
    throw_specs = [
        (5, "Huevo Codorniz", 13.0),
        (6, "Bomba Humo", 12.0),
        (7, "Buscapies", 11.0),
        (8, "R-15 Canon", 11.5),
        (9, "Abejita", 11.0),
        (10, "Estroboscopica", 12.5),
    ]
    for i, (idx, label, sc) in enumerate(throw_specs):
        x = 18 + i * 195
        tile = render_geo_panel(geos[idx], atlas, 185, 160, 38, 24, sc)
        sheet.paste(tile, (x, 442))
        dr.rectangle([x, 442, x + 185, 602], outline=(76, 86, 108, 255))
        dr.text((x + 6, 446), label, fill=(235, 240, 250, 255))

    # Row 4 Left: Atlas 128x128 escalado x1.75 (224x224)
    atlas_big = atlas.resize((224, 224), Image.NEAREST)
    sheet.paste(atlas_big, (18, 620))
    dr.rectangle([18, 620, 242, 844], outline=(245, 202, 54, 255))
    dr.text((22, 606), "Atlas 128x128 (firework_feria.png)", fill=(245, 202, 54, 255))

    # Row 4 Right: 16 iconos 16x16 escalados x4 (64x64) en grilla 8x2
    dr.text((270, 606), "16 Iconos Pixel-Art 16x16 (Fase 9B)", fill=(120, 232, 255, 255))
    for i, (suffix, _, _, _, es_name, _) in enumerate(ITEMS_9B):
        col = i % 8
        row = i // 8
        ix = 270 + col * 114
        iy = 626 + row * 110
        dr.rectangle([ix, iy, ix + 104, iy + 100], fill=(24, 28, 38, 255), outline=(66, 76, 98, 255))
        ic_big = icons[suffix].resize((64, 64), Image.NEAREST)
        sheet.paste(ic_big, (ix + 20, iy + 8), ic_big)
        dr.text((ix + 4, iy + 78), suffix[:14], fill=(224, 230, 242, 255))

    out_path = os.path.join(QA_DIR, "phase9b_feria_pirotecnia.png")
    sheet.save(out_path, optimize=True)
    return out_path


def main() -> None:
    atlas_path = generate_feria_atlas()
    generate_feria_models_and_entity()
    generate_feria_particles()
    icons = generate_items_recipes_and_langs()
    qa_path = generate_qa_sheet(atlas_path, icons)
    print(f"OK Atlas: {atlas_path} ({os.path.getsize(atlas_path)} bytes)")
    print(f"OK Models + Entity + 3 Particles + 16 Items + 12 Recipes + Langs")
    print(f"OK QA Sheet: {qa_path}")


if __name__ == "__main__":
    main()
