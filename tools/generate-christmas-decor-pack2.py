#!/usr/bin/env python3
"""
Generador reproducible (Fase 8C - v1.7.0) de:
- 6 Nuevos Bloques Decorativos 3D (format_version 1.21.50, 64x64 per-face UV pixel-art, Y <= 23):
    fcx:christmas_fireplace (Chimenea Navideña 3D)
    fcx:christmas_sleigh (Trineo de Santa 3D)
    fcx:santa_mailbox (Buzón de Santa 3D - Interactivo)
    fcx:posada_table (Mesa de Posada 3D)
    fcx:snow_globe (Esfera de Nieve 3D)
    fcx:star_of_bethlehem (Estrella de Belén 3D)
- 5 Ítems Interactivos Festivos (íconos 16x16 pixel-art + definiciones BP 1.21.50):
    fcx:christmas_bell, fcx:frost_snowball, fcx:confetti_cannon,
    fcx:snow_wand (con glint), fcx:christmas_music_box
- 1 Partícula ligera custom: fcx:confetti_burst.particle.json (reusa textures/particle/fcx_spark)
- 9 Recetas de crafteo (1.20.10 con unlock) + Traducciones duales RP+BP (UTF-8 sin BOM)
- Panel QA 3D per-texel multi-ángulo en docs/qa_audit/phase8c_decor_toys.png (fuera de Git)
"""

import json
import math
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RP_DIR = os.path.join(ROOT, "resource_packs", "christmas_event_rp")
BP_DIR = os.path.join(ROOT, "behavior_packs", "christmas_event_addon")
DOCS_QA = os.path.join(ROOT, "docs", "qa_audit")

RP_ITEMS_TEX = os.path.join(RP_DIR, "textures", "items")
RP_BLOCKS_TEX = os.path.join(RP_DIR, "textures", "blocks", "fcx")
RP_MODELS_BLK = os.path.join(RP_DIR, "models", "blocks")
RP_PARTICLES = os.path.join(RP_DIR, "particles")
RP_TEXTS = os.path.join(RP_DIR, "texts")

BP_ITEMS = os.path.join(BP_DIR, "items")
BP_BLOCKS = os.path.join(BP_DIR, "blocks")
BP_RECIPES = os.path.join(BP_DIR, "recipes")
BP_TEXTS = os.path.join(BP_DIR, "texts")

for d in (
    DOCS_QA, RP_ITEMS_TEX, RP_BLOCKS_TEX, RP_MODELS_BLK, RP_PARTICLES, RP_TEXTS,
    BP_ITEMS, BP_BLOCKS, BP_RECIPES, BP_TEXTS,
):
    os.makedirs(d, exist_ok=True)


# =========================================================================
# UTILIDADES PIXEL-ART 6A-POLISH Y GEOMETRÍA COMPACTA
# =========================================================================

def clamp(v):
    return max(0, min(255, int(round(v))))


def shade(rgb, f, a=255):
    return (clamp(rgb[0] * f), clamp(rgb[1] * f), clamp(rgb[2] * f), a)


def blend(c1, c2, t):
    return (
        clamp(c1[0] + (c2[0] - c1[0]) * t),
        clamp(c1[1] + (c2[1] - c1[1]) * t),
        clamp(c1[2] + (c2[2] - c1[2]) * t),
        255,
    )


def hnoise(x, y, seed=0):
    n = (x * 73856093) ^ (y * 19349663) ^ (seed * 83492791)
    n = ((n >> 13) ^ n) * 1274126177
    return ((n >> 16) ^ n) & 255


def save_json(path, data, compact=False):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        if compact:
            json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
        else:
            json.dump(data, f, indent=2, ensure_ascii=False)
            f.write("\n")


def uv_box(u, v, uw, vh):
    return {"uv": [u, v], "uv_size": [uw, vh]}


def uniform_uv(u, v, uw, vh):
    f = uv_box(u, v, uw, vh)
    return {k: dict(f) for k in ("north", "south", "east", "west", "up", "down")}


def face_uv(north, south=None, east=None, west=None, up=None, down=None):
    return {
        "north": uv_box(*north),
        "south": uv_box(*(south or north)),
        "east": uv_box(*(east or north)),
        "west": uv_box(*(west or east or north)),
        "up": uv_box(*(up or north)),
        "down": uv_box(*(down or up or north)),
    }


def make_cube(origin, size, uv, rotation=None, pivot=None):
    c = {
        "origin": [round(float(x), 3) for x in origin],
        "size": [round(float(x), 3) for x in size],
        "uv": uv,
    }
    if rotation is not None:
        c["rotation"] = [round(float(x), 3) for x in rotation]
    if pivot is not None:
        c["pivot"] = [round(float(x), 3) for x in pivot]
    return c


def paint_tile(px, ox, oy, w, h, fn):
    for y in range(h):
        for x in range(w):
            px[ox + x, oy + y] = fn(x, y, w, h)


def paint_wood(px, ox, oy, w, h, base=(104, 62, 34), seed=11, vertical=False):
    def fn(x, y, ww, hh):
        n = hnoise(x, y, seed) / 255.0
        grain = math.sin((x if vertical else y) * 1.45 + n * 1.6) * 0.10
        ao = 0.80 if y == hh - 1 else (1.08 if y == 0 else 1.0)
        if x == 0 or x == ww - 1:
            ao *= 0.90
        return shade(base, (0.94 + grain + (n - 0.5) * 0.14) * ao)
    paint_tile(px, ox, oy, w, h, fn)


def paint_gold(px, ox, oy, w, h, seed=21):
    def fn(x, y, ww, hh):
        n = hnoise(x, y, seed) / 255.0
        spec = 1.24 if (x + y) % 7 == 1 else 1.0
        edge = 0.78 if (x == 0 or y == hh - 1 or x == ww - 1) else (1.12 if y == 0 else 1.0)
        return shade((234, 184, 52), (0.92 + n * 0.16) * spec * edge)
    paint_tile(px, ox, oy, w, h, fn)


def paint_pine(px, ox, oy, w, h, seed=31, berries=True):
    def fn(x, y, ww, hh):
        n = hnoise(x, y, seed)
        if berries and n > 236 and 1 <= x <= ww - 2 and 1 <= y <= hh - 2:
            return (220, 32, 42, 255)
        if berries and n > 226 and 1 <= x <= ww - 2 and 1 <= y <= hh - 2:
            return (248, 206, 68, 255)
        tone = 0.72 + (n / 255.0) * 0.42
        if y == hh - 1:
            tone *= 0.78
        elif y == 0:
            tone *= 1.10
        return shade((30, 108, 48), tone)
    paint_tile(px, ox, oy, w, h, fn)


def paint_snow(px, ox, oy, w, h, seed=41):
    def fn(x, y, ww, hh):
        n = hnoise(x, y, seed) / 255.0
        base = blend((220, 236, 250), (252, 254, 255), n)
        ao = 0.84 if y == hh - 1 else (1.03 if y == 0 else 0.98)
        return shade(base, ao)
    paint_tile(px, ox, oy, w, h, fn)


def paint_red_metal(px, ox, oy, w, h, seed=51):
    def fn(x, y, ww, hh):
        n = hnoise(x, y, seed) / 255.0
        grad = 1.12 - (y / max(1, hh - 1)) * 0.28
        edge = 0.78 if (x == 0 or x == ww - 1 or y == hh - 1) else 1.0
        spec = 1.16 if y in (1, 2) and (x % 4 != 0) else 1.0
        return shade((196, 28, 36), grad * edge * spec * (0.94 + n * 0.12))
    paint_tile(px, ox, oy, w, h, fn)


def make_block_bp(identifier, display_name, geo_id, tex_key, light_emission, collision_box, selection_box, map_color, sound="wood", custom_components=None):
    comps = {
        "minecraft:display_name": display_name,
        "minecraft:geometry": {"identifier": geo_id},
        "minecraft:material_instances": {
            "*": {
                "texture": tex_key,
                "render_method": "alpha_test",
                "face_dimming": True,
                "ambient_occlusion": True,
            }
        },
        "minecraft:collision_box": collision_box,
        "minecraft:selection_box": selection_box,
        "minecraft:destructible_by_mining": {"seconds_to_destroy": 0.4},
        "minecraft:destructible_by_explosion": {"explosion_resistance": 2.0},
        "minecraft:light_emission": light_emission,
        "minecraft:light_dampening": 0,
        "minecraft:map_color": map_color,
    }
    if custom_components:
        comps["minecraft:custom_components"] = list(custom_components)
    return {
        "format_version": "1.21.50",
        "minecraft:block": {
            "description": {
                "identifier": identifier,
                "menu_category": {"category": "construction"},
                "traits": {
                    "minecraft:placement_direction": {
                        "enabled_states": ["minecraft:cardinal_direction"],
                        "y_rotation_offset": 180,
                    }
                },
            },
            "components": comps,
            "permutations": [
                {"condition": "q.block_state('minecraft:cardinal_direction') == 'north'", "components": {"minecraft:transformation": {"rotation": [0, 0, 0]}}},
                {"condition": "q.block_state('minecraft:cardinal_direction') == 'east'", "components": {"minecraft:transformation": {"rotation": [0, 270, 0]}}},
                {"condition": "q.block_state('minecraft:cardinal_direction') == 'south'", "components": {"minecraft:transformation": {"rotation": [0, 180, 0]}}},
                {"condition": "q.block_state('minecraft:cardinal_direction') == 'west'", "components": {"minecraft:transformation": {"rotation": [0, 90, 0]}}},
            ],
        },
    }


def make_block_geo(geo_id, cubes, tex_w=64, tex_h=64):
    return {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": geo_id,
                    "texture_width": tex_w,
                    "texture_height": tex_h,
                    "visible_bounds_width": 2,
                    "visible_bounds_height": 2.5,
                    "visible_bounds_offset": [0, 0.75, 0],
                },
                "bones": [{"name": "root", "pivot": [0, 0, 0], "cubes": cubes}],
            }
        ],
    }


# =========================================================================
# 1. CHIMENEA NAVIDEÑA 3D (fcx:christmas_fireplace)
# =========================================================================

def build_fireplace():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # [0,0,24,24] Ladrillo / piedra roja-terracota con mortero
    def brick_fn(x, y, w, h):
        row = y // 4
        mortar_y = (y % 4 == 3)
        offset = 4 if (row % 2 == 1) else 0
        mortar_x = ((x + offset) % 8 == 7)
        if mortar_y or mortar_x:
            n = hnoise(x, y, 101) / 255.0
            return shade((146, 138, 130), 0.86 + n * 0.16)
        n = hnoise(x // 2, row, 102) / 255.0
        n2 = hnoise(x, y, 103) / 255.0
        base = blend((138, 56, 44), (172, 74, 52), n)
        ao = 0.82 if y == h - 1 else (1.06 if (y % 4 == 0) else 0.96)
        return shade(base, ao * (0.92 + n2 * 0.16))
    paint_tile(px, 0, 0, 24, 24, brick_fn)

    # [24,0,24,16] Piedra gris oscura para base y fondo con hollín
    def stone_fn(x, y, w, h):
        n = hnoise(x, y, 104) / 255.0
        soot = 0.55 + 0.45 * (y / max(1, h - 1))
        crack = 0.74 if (x % 6 == 0 and y % 5 == 2) else 1.0
        return shade((88, 86, 92), (0.82 + n * 0.28) * soot * crack)
    paint_tile(px, 24, 0, 24, 16, stone_fn)

    # [48,0,16,16] Repisa madera oscura rica
    paint_wood(px, 48, 0, 16, 16, base=(86, 48, 26), seed=105)

    # [0,24,16,16] Fuego incandescente (gradiente blanco -> amarillo -> naranja -> rojo)
    def fire_fn(x, y, w, h):
        n = hnoise(x, y, 106) / 255.0
        t = y / max(1, h - 1)
        if t > 0.72:
            c = blend((255, 250, 200), (255, 214, 72), n)
        elif t > 0.40:
            c = blend((255, 196, 42), (248, 108, 22), n)
        else:
            c = blend((236, 78, 18), (192, 34, 12), n)
        return c
    paint_tile(px, 0, 24, 16, 16, fire_fn)

    # [16,24,16,16] Troncos carbonizados con brasas naranjas
    def log_fn(x, y, w, h):
        n = hnoise(x, y, 107)
        if n > 228:
            return (255, 134, 28, 255)
        if n > 212:
            return (214, 62, 16, 255)
        bark = 0.78 + (n / 255.0) * 0.34
        return shade((74, 44, 26), bark)
    paint_tile(px, 16, 24, 16, 16, log_fn)

    # [32,24,16,16] Guirnalda de pino con bayas y luces
    paint_pine(px, 32, 24, 16, 16, seed=108, berries=True)

    # [48,24,16,16] Mini bota navideña (puño blanco arriba + lana roja tejida)
    def sock_fn(x, y, w, h):
        n = hnoise(x, y, 109) / 255.0
        if y < 4:
            return shade((246, 248, 252), 0.90 + n * 0.12)
        if y == 4:
            return shade((140, 20, 26), 0.90)
        if y in (8, 9) and (x % 3 == 1):
            return (248, 214, 86, 255)
        return shade((196, 28, 36), 0.88 + n * 0.18)
    paint_tile(px, 48, 24, 16, 16, sock_fn)

    # [0,40,16,16] Dorado decorativo para placa/adorno
    paint_gold(px, 0, 40, 16, 16, seed=110)

    # [16,40,16,16] Nieve sutil en la cima de la chimenea
    paint_snow(px, 16, 40, 16, 16, seed=111)

    uv_brick = uniform_uv(0, 0, 24, 24)
    uv_stone = uniform_uv(24, 0, 24, 16)
    uv_wood = uniform_uv(48, 0, 16, 16)
    uv_fire = uniform_uv(0, 24, 16, 16)
    uv_log = uniform_uv(16, 24, 16, 16)
    uv_pine = uniform_uv(32, 24, 16, 16)
    uv_sock = uniform_uv(48, 24, 16, 16)
    uv_gold = uniform_uv(0, 40, 16, 16)

    cubes = [
        # Base de piedra sobresaliendo al frente
        make_cube([-8, 0, -7], [16, 2, 14], uv_stone),
        # Pilares laterales de ladrillo
        make_cube([-7.5, 2, -5.5], [3.5, 11.5, 11.5], uv_brick),
        make_cube([4, 2, -5.5], [3.5, 11.5, 11.5], uv_brick),
        # Pared trasera con hollín
        make_cube([-4, 2, 3], [8, 11.5, 3], uv_stone),
        # Dintel superior sobre el hogar
        make_cube([-7.5, 11, -5.5], [15, 2.5, 11.5], uv_brick),
        # Repisa de madera oscura (mantel)
        make_cube([-8.5, 13.5, -6.8], [17, 2, 13.2], uv_wood),
        # Tiro superior de chimenea (Y hasta 21.8 <= 23)
        make_cube([-5.5, 15.5, -3.5], [11, 5.8, 9.5], uv_brick),
        make_cube([-6.2, 21.0, -4.2], [12.4, 1.2, 10.6], uv_stone),
        # Troncos cruzados dentro del hogar
        make_cube([-3.2, 2.0, -2.0], [6.4, 1.8, 2.0], uv_log, rotation=[0, 18, 0], pivot=[0, 2.9, -1.0]),
        make_cube([-3.0, 2.2, -0.5], [6.0, 1.6, 1.8], uv_log, rotation=[0, -22, 0], pivot=[0, 3.0, 0.4]),
        # Llamas 3D en capas dentro del hogar
        make_cube([-2.4, 3.4, -1.6], [4.8, 4.6, 2.8], uv_fire),
        make_cube([-1.4, 5.8, -1.0], [2.8, 3.4, 1.8], uv_fire, rotation=[0, 35, 0], pivot=[0, 7.5, -0.1]),
        make_cube([0.6, 4.2, -2.0], [1.8, 3.0, 1.4], uv_fire, rotation=[0, -25, 10], pivot=[1.5, 5.7, -1.3]),
        # Guirnalda de pino con bayas a lo largo de la repisa
        make_cube([-7.8, 14.8, -7.2], [15.6, 1.8, 1.4], uv_pine),
        make_cube([-7.8, 13.4, -7.1], [2.0, 1.6, 1.2], uv_pine),
        make_cube([5.8, 13.4, -7.1], [2.0, 1.6, 1.2], uv_pine),
        # Medallón / corona dorada en el tiro
        make_cube([-1.8, 16.8, -4.2], [3.6, 3.6, 0.9], uv_pine),
        make_cube([-0.8, 17.8, -4.5], [1.6, 1.6, 0.6], uv_gold),
        # Mini bota navideña colgando de la repisa derecha
        make_cube([4.4, 9.6, -6.9], [2.0, 3.8, 1.1], uv_sock, rotation=[0, 0, -6], pivot=[5.4, 13.4, -6.3]),
        make_cube([3.8, 9.2, -6.9], [2.6, 1.4, 1.2], uv_sock),
    ]

    img.save(os.path.join(RP_BLOCKS_TEX, "christmas_fireplace.png"), optimize=True)
    save_json(os.path.join(RP_MODELS_BLK, "fcx_christmas_fireplace.geo.json"), make_block_geo("geometry.fcx_christmas_fireplace", cubes), compact=True)
    save_json(
        os.path.join(BP_BLOCKS, "fcx_christmas_fireplace.json"),
        make_block_bp(
            "fcx:christmas_fireplace", "Chimenea Navideña 3D", "geometry.fcx_christmas_fireplace",
            "fcx_christmas_fireplace", 14,
            {"origin": [-8, 0, -7], "size": [16, 16, 14]},
            {"origin": [-8, 0, -7], "size": [16, 16, 14]},
            "#8E3B2E", sound="stone",
        ),
    )


# =========================================================================
# 2. TRINEO DE SANTA 3D (fcx:christmas_sleigh)
# =========================================================================

def build_sleigh():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # [0,0,24,24] Cabina roja brillante con moldura dorada en borde superior/inferior
    def sleigh_body_fn(x, y, w, h):
        n = hnoise(x, y, 201) / 255.0
        if y in (0, 1, h - 2, h - 1):
            return shade((238, 190, 56), 0.92 + n * 0.16)
        if y == 2 or y == h - 3:
            return shade((112, 16, 20), 0.92)
        if y in (10, 11) and (x % 6 in (2, 3)):
            return shade((246, 206, 78), 0.96 + n * 0.10)
        grad = 1.08 - (y / max(1, h - 1)) * 0.24
        return shade((192, 24, 34), grad * (0.92 + n * 0.14))
    paint_tile(px, 0, 0, 24, 24, sleigh_body_fn)

    # [24,0,16,16] Patines dorados metálicos
    paint_gold(px, 24, 0, 16, 16, seed=202)

    # [40,0,24,16] Asiento acolchado verde pino con ribete dorado
    def seat_fn(x, y, w, h):
        n = hnoise(x, y, 203) / 255.0
        tuft = 0.78 if (x % 6 == 3 and y % 5 == 2) else 1.0
        border = 1.0
        if x == 0 or x == w - 1 or y == 0 or y == h - 1:
            return shade((224, 176, 48), 0.95)
        return shade((26, 98, 52), (0.88 + n * 0.20) * tuft * border)
    paint_tile(px, 40, 0, 24, 16, seat_fn)

    # [0,24,20,20] Saco de juguetes de yute con costura y lazo rojo
    def sack_fn(x, y, w, h):
        n = hnoise(x, y, 204) / 255.0
        weave = 0.92 if ((x + y) % 2 == 0) else 1.04
        if y in (3, 4):
            return shade((196, 30, 38), 0.95 + n * 0.10)
        ao = 0.80 if y == h - 1 else 1.0
        return shade((166, 128, 78), weave * ao * (0.90 + n * 0.18))
    paint_tile(px, 0, 24, 20, 20, sack_fn)

    # [20,24,16,16] Mini regalo azul hielo con cinta dorada
    def gift_fn(x, y, w, h):
        n = hnoise(x, y, 205) / 255.0
        if x in (7, 8) or y in (7, 8):
            return shade((242, 196, 56), 0.95 + n * 0.12)
        return shade((46, 142, 204), 0.88 + n * 0.20)
    paint_tile(px, 20, 24, 16, 16, gift_fn)

    # [36,24,16,16] Madera interior oscura
    paint_wood(px, 36, 24, 16, 16, base=(92, 52, 28), seed=206)

    uv_body = uniform_uv(0, 0, 24, 24)
    uv_gold = uniform_uv(24, 0, 16, 16)
    uv_seat = uniform_uv(40, 0, 24, 16)
    uv_sack = uniform_uv(0, 24, 20, 20)
    uv_gift = uniform_uv(20, 24, 16, 16)
    uv_wood = uniform_uv(36, 24, 16, 16)

    cubes = [
        # Patines dorados izquierdo y derecho (eje Z frente=-10, atrás=+10; X ancho -10..+10)
        make_cube([-8.5, 0.2, -10.5], [1.4, 1.4, 21.0], uv_gold),
        make_cube([7.1, 0.2, -10.5], [1.4, 1.4, 21.0], uv_gold),
        # Curvas delanteras hacia arriba de los patines
        make_cube([-8.5, 1.2, -12.8], [1.4, 4.2, 1.4], uv_gold, rotation=[-38, 0, 0], pivot=[-7.8, 1.2, -11.5]),
        make_cube([7.1, 1.2, -12.8], [1.4, 4.2, 1.4], uv_gold, rotation=[-38, 0, 0], pivot=[7.8, 1.2, -11.5]),
        make_cube([-8.5, 4.2, -13.4], [1.4, 1.6, 2.2], uv_gold),
        make_cube([7.1, 4.2, -13.4], [1.4, 1.6, 2.2], uv_gold),
        # Soportes verticales de los patines
        make_cube([-8.3, 1.6, -6.5], [1.0, 2.4, 1.2], uv_gold),
        make_cube([7.3, 1.6, -6.5], [1.0, 2.4, 1.2], uv_gold),
        make_cube([-8.3, 1.6, 5.5], [1.0, 2.4, 1.2], uv_gold),
        make_cube([7.3, 1.6, 5.5], [1.0, 2.4, 1.2], uv_gold),
        # Piso del trineo
        make_cube([-8.2, 3.6, -8.5], [16.4, 1.6, 17.5], uv_wood),
        # Paredes laterales rojas con moldura dorada
        make_cube([-9.0, 4.4, -8.8], [1.6, 6.2, 18.2], uv_body),
        make_cube([7.4, 4.4, -8.8], [1.6, 6.2, 18.2], uv_body),
        # Frente curvo (tablero delantero)
        make_cube([-9.0, 4.4, -10.2], [18.0, 6.8, 1.8], uv_body, rotation=[-16, 0, 0], pivot=[0, 4.4, -9.2]),
        make_cube([-9.4, 10.6, -11.2], [18.8, 1.2, 1.4], uv_gold),
        # Respaldo alto trasero ornamentado
        make_cube([-9.0, 4.6, 8.2], [18.0, 10.6, 1.8], uv_body, rotation=[12, 0, 0], pivot=[0, 4.6, 9.0]),
        make_cube([-9.4, 14.8, 9.8], [18.8, 1.4, 1.6], uv_gold),
        # Asiento acolchado verde
        make_cube([-7.2, 5.2, -2.5], [14.4, 2.6, 5.8], uv_seat),
        # Saco de Santa y regalo en la parte trasera
        make_cube([-5.8, 5.2, 3.4], [6.2, 6.6, 5.2], uv_sack, rotation=[0, 10, -5], pivot=[-2.7, 5.2, 6.0]),
        make_cube([-4.2, 11.4, 4.6], [3.2, 2.2, 2.8], uv_sack),
        make_cube([1.2, 5.2, 3.8], [4.4, 4.2, 4.4], uv_gift, rotation=[0, -14, 0], pivot=[3.4, 7.3, 6.0]),
    ]

    img.save(os.path.join(RP_BLOCKS_TEX, "christmas_sleigh.png"), optimize=True)
    save_json(os.path.join(RP_MODELS_BLK, "fcx_christmas_sleigh.geo.json"), make_block_geo("geometry.fcx_christmas_sleigh", cubes), compact=True)
    save_json(
        os.path.join(BP_BLOCKS, "fcx_christmas_sleigh.json"),
        make_block_bp(
            "fcx:christmas_sleigh", "Trineo de Santa 3D", "geometry.fcx_christmas_sleigh",
            "fcx_christmas_sleigh", 2,
            {"origin": [-8, 0, -8], "size": [16, 10, 16]},
            {"origin": [-8, 0, -8], "size": [16, 12, 16]},
            "#C01B24", sound="wood",
        ),
    )


# =========================================================================
# 3. BUZÓN DE SANTA 3D - INTERACTIVO (fcx:santa_mailbox)
# =========================================================================

def build_mailbox():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # [0,0,20,16] Costado rojo metálico con copo de nieve blanco al centro
    paint_red_metal(px, 0, 0, 20, 16, seed=301)
    cx, cy = 10, 8
    for dx, dy in [
        (0, 0), (-1, 0), (1, 0), (0, -1), (0, 1),
        (-2, 0), (2, 0), (0, -2), (0, 2), (-3, 0), (3, 0), (0, -3), (0, 3),
        (-2, -2), (2, -2), (-2, 2), (2, 2),
    ]:
        px[cx + dx, cy + dy] = (248, 252, 255, 255)
    for dx, dy in [(-1, -1), (1, -1), (-1, 1), (1, 1)]:
        px[cx + dx, cy + dy] = (186, 228, 252, 255)

    # [20,0,16,16] Frente del buzón con ranura oscura y ribete dorado
    paint_red_metal(px, 20, 0, 16, 16, seed=302)
    for x in range(22, 34):
        px[x, 2] = (242, 196, 60, 255)
        px[x, 13] = (242, 196, 60, 255)
    for y in range(5, 8):
        for x in range(23, 33):
            px[x, y] = (34, 16, 18, 255)

    # [36,0,16,16] Poste de madera con nieve abajo
    paint_wood(px, 36, 0, 16, 16, base=(108, 66, 36), seed=303, vertical=True)
    for y in range(13, 16):
        for x in range(36, 52):
            if hnoise(x, y, 304) > 70:
                px[x, y] = (240, 248, 255, 255)

    # [52,0,12,16] Banderín dorado
    paint_gold(px, 52, 0, 12, 16, seed=305)

    # [0,16,20,16] Nieve esponjosa para el techo del buzón
    paint_snow(px, 0, 16, 20, 16, seed=306)

    # [20,16,16,12] Carta blanca con sello de lacre rojo
    def letter_fn(x, y, w, h):
        n = hnoise(x, y, 307) / 255.0
        if x == 0 or x == w - 1 or y == 0 or y == h - 1:
            return (198, 192, 180, 255)
        if abs(x - 8) <= 1 and abs(y - 6) <= 1:
            return (212, 28, 36, 255)
        if abs(y - abs(x - 8) * 0.7) < 0.8 and y <= 6:
            return (176, 170, 160, 255)
        return shade((250, 246, 236), 0.96 + n * 0.06)
    paint_tile(px, 20, 16, 16, 12, letter_fn)

    # [36,16,16,16] Techo rojo metálico liso (con sombreado)
    paint_red_metal(px, 36, 16, 16, 16, seed=308)

    uv_box_face = face_uv(
        north=(20, 0, 16, 16), south=(36, 16, 16, 16),
        east=(0, 0, 20, 16), west=(0, 0, 20, 16),
        up=(36, 16, 16, 16), down=(36, 16, 16, 16),
    )
    uv_post = uniform_uv(36, 0, 16, 16)
    uv_gold = uniform_uv(52, 0, 12, 16)
    uv_snow = uniform_uv(0, 16, 20, 16)
    uv_letter = uniform_uv(20, 16, 16, 12)
    uv_red = uniform_uv(36, 16, 16, 16)

    cubes = [
        # Base nevada + poste de madera
        make_cube([-4.0, 0.0, -4.0], [8.0, 1.5, 8.0], uv_snow),
        make_cube([-2.0, 1.0, -2.0], [4.0, 12.0, 4.0], uv_post),
        # Soporte horizontal y ménsula diagonal firmemente acoplada al poste
        make_cube([-3.2, 12.5, -5.0], [6.4, 1.2, 10.0], uv_post),
        make_cube([-1.2, 9.6, -2.8], [2.4, 3.8, 1.4], uv_post, rotation=[32, 0, 0], pivot=[0, 9.6, -2.0]),
        # Caja metálica roja principal + techo redondeado escalonado
        make_cube([-4.2, 13.7, -5.8], [8.4, 5.2, 11.6], uv_box_face),
        make_cube([-3.5, 18.9, -5.6], [7.0, 1.4, 11.2], uv_red),
        # Capita de nieve encima del techo
        make_cube([-3.8, 20.1, -5.8], [7.6, 1.4, 11.6], uv_snow),
        make_cube([-4.4, 18.8, -4.2], [0.8, 1.6, 4.0], uv_snow),
        # Banderín dorado levantado a la derecha
        make_cube([4.2, 15.2, -1.0], [0.9, 5.4, 1.0], uv_gold),
        make_cube([4.2, 18.8, -3.4], [0.9, 2.2, 3.0], uv_gold),
        # Carta blanca con sello de lacre sobresaliendo de la ranura frontal
        make_cube([-2.4, 15.8, -8.2], [4.8, 0.6, 3.4], uv_letter, rotation=[8, 6, 0], pivot=[0, 16.0, -5.8]),
    ]

    img.save(os.path.join(RP_BLOCKS_TEX, "santa_mailbox.png"), optimize=True)
    save_json(os.path.join(RP_MODELS_BLK, "fcx_santa_mailbox.geo.json"), make_block_geo("geometry.fcx_santa_mailbox", cubes), compact=True)
    save_json(
        os.path.join(BP_BLOCKS, "fcx_santa_mailbox.json"),
        make_block_bp(
            "fcx:santa_mailbox", "Buzón de Santa 3D", "geometry.fcx_santa_mailbox",
            "fcx_santa_mailbox", 3,
            {"origin": [-5, 0, -5], "size": [10, 16, 10]},
            {"origin": [-7, 0, -7], "size": [14, 16, 14]},
            "#C82028", sound="metal",
            custom_components=["fcx:santa_mailbox_interact"],
        ),
    )


# =========================================================================
# 4. MESA DE POSADA 3D (fcx:posada_table)
# =========================================================================

def build_posada_table():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # [0,0,24,24] Mantel a cuadros rojo/blanco navideño con fleco dorado abajo
    def cloth_fn(x, y, w, h):
        n = hnoise(x, y, 401) / 255.0
        if y == h - 1:
            return shade((242, 196, 62), 0.90 + n * 0.16)
        cx, cy = (x // 4) % 2, (y // 4) % 2
        if cx == cy:
            c = (198, 28, 36)
        elif cx == 0:
            c = (244, 240, 232)
        else:
            c = (224, 134, 134)
        ao = 0.86 if y >= h - 3 else 1.0
        return shade(c, ao * (0.94 + n * 0.12))
    paint_tile(px, 0, 0, 24, 24, cloth_fn)

    # [24,0,16,16] Madera oscura para patas y charola
    paint_wood(px, 24, 0, 16, 16, base=(96, 56, 30), seed=402, vertical=True)

    # [40,0,12,12] Jarra/taza de barro mexicano con franja pintada
    def clay_fn(x, y, w, h):
        n = hnoise(x, y, 403) / 255.0
        if y in (4, 5):
            return (240, 204, 88, 255) if (x % 2 == 0) else (44, 132, 68, 255)
        return shade((178, 86, 46), 0.88 + n * 0.22)
    paint_tile(px, 40, 0, 12, 12, clay_fn)

    # [52,0,12,12] Buñuelos dorados con miel/canela
    def bunuelo_fn(x, y, w, h):
        n = hnoise(x, y, 404) / 255.0
        sugar = 1.18 if n > 0.78 else 1.0
        return shade((212, 146, 56), (0.86 + n * 0.24) * sugar)
    paint_tile(px, 52, 0, 12, 12, bunuelo_fn)

    # [24,16,12,12] Tamal en hoja de maíz verde-crema
    def tamal_fn(x, y, w, h):
        n = hnoise(x, y, 405) / 255.0
        rib = 0.90 if (y % 2 == 0) else 1.06
        return shade((196, 198, 124), rib * (0.90 + n * 0.16))
    paint_tile(px, 24, 16, 12, 12, tamal_fn)

    # [36,16,12,12] Vela crema + flama cálida [48,16,8,8]
    def wax_fn(x, y, w, h):
        n = hnoise(x, y, 406) / 255.0
        warm = 1.12 if y < 3 else 0.96
        return shade((246, 236, 206), warm * (0.94 + n * 0.10))
    paint_tile(px, 36, 16, 12, 12, wax_fn)
    paint_tile(px, 48, 16, 8, 8, lambda x, y, w, h: (255, 250, 210, 255) if (2 <= x <= 5 and 2 <= y <= 5) else (255, 166, 36, 255))

    # [0,24,16,16] Ponche rojo-ámbar dentro de la taza
    paint_tile(px, 0, 24, 16, 16, lambda x, y, w, h: shade((184, 42, 28), 0.88 + (hnoise(x, y, 407) / 255.0) * 0.24))

    uv_cloth = uniform_uv(0, 0, 24, 24)
    uv_wood = uniform_uv(24, 0, 16, 16)
    uv_clay = uniform_uv(40, 0, 12, 12)
    uv_bunuelo = uniform_uv(52, 0, 12, 12)
    uv_tamal = uniform_uv(24, 16, 12, 12)
    uv_wax = uniform_uv(36, 16, 12, 12)
    uv_flame = uniform_uv(48, 16, 8, 8)
    uv_ponche = uniform_uv(0, 24, 16, 16)

    cubes = [
        # 4 patas de madera oscura
        make_cube([-7.0, 0, -7.0], [2.2, 11.2, 2.2], uv_wood),
        make_cube([4.8, 0, -7.0], [2.2, 11.2, 2.2], uv_wood),
        make_cube([-7.0, 0, 4.8], [2.2, 11.2, 2.2], uv_wood),
        make_cube([4.8, 0, 4.8], [2.2, 11.2, 2.2], uv_wood),
        # Travesaños
        make_cube([-5.0, 2.6, -6.4], [10.0, 1.2, 1.0], uv_wood),
        make_cube([-5.0, 2.6, 5.4], [10.0, 1.2, 1.0], uv_wood),
        # Tablero con mantel navideño + faldones colgantes
        make_cube([-8.0, 11.0, -8.0], [16.0, 1.6, 16.0], uv_cloth),
        make_cube([-8.2, 8.0, -8.2], [16.4, 3.4, 0.8], uv_cloth),
        make_cube([-8.2, 8.0, 7.4], [16.4, 3.4, 0.8], uv_cloth),
        make_cube([-8.2, 8.0, -7.4], [0.8, 3.4, 14.8], uv_cloth),
        make_cube([7.4, 8.0, -7.4], [0.8, 3.4, 14.8], uv_cloth),
        # Charola de madera con buñuelos y tamales (izquierda)
        make_cube([-6.4, 12.6, -5.2], [7.2, 0.7, 8.8], uv_wood),
        make_cube([-5.6, 13.3, -4.4], [2.8, 1.0, 2.8], uv_bunuelo),
        make_cube([-5.2, 14.3, -4.0], [2.4, 0.9, 2.4], uv_bunuelo),
        make_cube([-2.2, 13.3, -4.0], [2.4, 1.2, 3.6], uv_tamal, rotation=[0, 12, 0], pivot=[-1.0, 13.9, -2.2]),
        make_cube([-5.2, 13.3, -0.4], [3.6, 1.2, 2.2], uv_tamal, rotation=[0, -10, 0], pivot=[-3.4, 13.9, 0.7]),
        # Jarra de barro con ponche + jarrito (derecha)
        make_cube([2.4, 12.6, 1.2], [3.6, 4.2, 3.6], uv_clay),
        make_cube([3.0, 16.6, 1.8], [2.4, 1.0, 2.4], uv_clay),
        make_cube([3.2, 17.2, 2.0], [2.0, 0.4, 2.0], uv_ponche),
        make_cube([3.2, 12.6, -4.4], [2.4, 2.4, 2.4], uv_clay),
        make_cube([3.5, 14.8, -4.1], [1.8, 0.4, 1.8], uv_ponche),
        # Velita central
        make_cube([-0.8, 12.6, 2.8], [1.6, 3.4, 1.6], uv_wax),
        make_cube([-0.4, 16.0, 3.2], [0.8, 1.4, 0.8], uv_flame),
    ]

    img.save(os.path.join(RP_BLOCKS_TEX, "posada_table.png"), optimize=True)
    save_json(os.path.join(RP_MODELS_BLK, "fcx_posada_table.geo.json"), make_block_geo("geometry.fcx_posada_table", cubes), compact=True)
    save_json(
        os.path.join(BP_BLOCKS, "fcx_posada_table.json"),
        make_block_bp(
            "fcx:posada_table", "Mesa de Posada 3D", "geometry.fcx_posada_table",
            "fcx_posada_table", 5,
            {"origin": [-8, 0, -8], "size": [16, 14, 16]},
            {"origin": [-8, 0, -8], "size": [16, 14, 16]},
            "#B8242C", sound="wood",
        ),
    )


# =========================================================================
# 5. ESFERA DE NIEVE 3D (fcx:snow_globe)
# =========================================================================

def build_snow_globe():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # [0,0,16,16] Base de madera oscura pulida
    paint_wood(px, 0, 0, 16, 16, base=(72, 40, 22), seed=501)

    # [16,0,16,12] Placa dorada frontal
    paint_gold(px, 16, 0, 16, 12, seed=502)

    # [32,0,16,16] Suelo de nieve dentro de la esfera
    paint_snow(px, 32, 0, 16, 16, seed=503)

    # [48,0,16,16] Mini pino nevado con esferitas
    paint_pine(px, 48, 0, 16, 16, seed=504, berries=True)
    for x in range(48, 64):
        if hnoise(x, 0, 505) > 90:
            px[x, 0] = (246, 250, 255, 255)
            px[x, 1] = (232, 244, 255, 255)

    # [0,16,24,24] Cúpula de vidrio celeste (alpha_test limpio: marco + brillos + copos flotando + interior transparente!)
    for y in range(24):
        for x in range(24):
            border = (x == 0 or y == 0 or x == 23 or y == 23)
            inner_rim = (x == 1 or y == 1 or x == 22 or y == 22)
            diag_shine = (2 <= x <= 8 and 2 <= y <= 8 and abs(x - y) <= 1 and (x + y) % 3 != 0)
            flake = (hnoise(x, y, 506) > 236 and 3 <= x <= 20 and 3 <= y <= 20)
            if border:
                px[x, 16 + y] = (146, 214, 248, 255)
            elif inner_rim and ((x + y) % 2 == 0):
                px[x, 16 + y] = (196, 236, 255, 255)
            elif diag_shine:
                px[x, 16 + y] = (236, 250, 255, 255)
            elif flake:
                px[x, 16 + y] = (250, 254, 255, 255)
            else:
                px[x, 16 + y] = (0, 0, 0, 0)

    # [24,16,12,12] Mini casita festiva (pared crema + ventanita amarilla cálida)
    def house_fn(x, y, w, h):
        if 4 <= x <= 7 and 4 <= y <= 7:
            return (255, 224, 96, 255)
        n = hnoise(x, y, 507) / 255.0
        return shade((224, 206, 182), 0.90 + n * 0.16)
    paint_tile(px, 24, 16, 12, 12, house_fn)

    # [36,16,12,12] Techo rojo nevado de la mini casita
    paint_red_metal(px, 36, 16, 12, 12, seed=508)
    for x in range(36, 48):
        px[x, 16] = (248, 252, 255, 255)
        px[x, 17] = (232, 244, 255, 255)

    uv_base = uniform_uv(0, 0, 16, 16)
    uv_gold = uniform_uv(16, 0, 16, 12)
    uv_snow = uniform_uv(32, 0, 16, 16)
    uv_pine = uniform_uv(48, 0, 16, 16)
    uv_glass = uniform_uv(0, 16, 24, 24)
    uv_house = uniform_uv(24, 16, 12, 12)
    uv_roof = uniform_uv(36, 16, 12, 12)

    cubes = [
        # Base elegante escalonada de madera oscura
        make_cube([-5.5, 0.0, -5.5], [11.0, 2.2, 11.0], uv_base),
        make_cube([-4.8, 2.2, -4.8], [9.6, 1.8, 9.6], uv_base),
        # Placa dorada frontal
        make_cube([-2.6, 0.7, -5.8], [5.2, 1.6, 0.6], uv_gold),
        # Disco de nieve dentro del globo
        make_cube([-4.4, 4.0, -4.4], [8.8, 1.2, 8.8], uv_snow),
        # Mini árbol de Navidad nevado en el interior
        make_cube([-2.4, 5.2, -1.6], [1.2, 1.4, 1.2], uv_base),
        make_cube([-3.8, 6.4, -3.0], [4.0, 2.2, 4.0], uv_pine),
        make_cube([-3.2, 8.4, -2.4], [2.8, 2.0, 2.8], uv_pine, rotation=[0, 45, 0], pivot=[-1.8, 9.4, -1.0]),
        make_cube([-2.5, 10.2, -1.7], [1.4, 1.8, 1.4], uv_pine),
        make_cube([-2.2, 11.9, -1.4], [0.8, 0.8, 0.8], uv_gold),
        # Mini casita con ventana cálida junto al árbol
        make_cube([0.8, 5.2, -0.6], [2.8, 2.6, 2.8], uv_house),
        make_cube([0.5, 7.6, -0.9], [3.4, 1.2, 3.4], uv_roof),
        # Cúpula de vidrio facetada (transparente con marco, brillos y copos)
        make_cube([-5.2, 4.8, -5.2], [10.4, 9.8, 10.4], uv_glass),
        make_cube([-4.2, 14.6, -4.2], [8.4, 1.8, 8.4], uv_glass),
    ]

    img.save(os.path.join(RP_BLOCKS_TEX, "snow_globe.png"), optimize=True)
    save_json(os.path.join(RP_MODELS_BLK, "fcx_snow_globe.geo.json"), make_block_geo("geometry.fcx_snow_globe", cubes), compact=True)
    save_json(
        os.path.join(BP_BLOCKS, "fcx_snow_globe.json"),
        make_block_bp(
            "fcx:snow_globe", "Esfera de Nieve 3D", "geometry.fcx_snow_globe",
            "fcx_snow_globe", 8,
            {"origin": [-5, 0, -5], "size": [10, 12, 10]},
            {"origin": [-6, 0, -6], "size": [12, 14, 12]},
            "#8CD8F8", sound="glass",
        ),
    )


# =========================================================================
# 6. ESTRELLA DE BELÉN 3D (fcx:star_of_bethlehem)
# =========================================================================

def build_star_of_bethlehem():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # [0,0,24,24] Rayos dorados brillantes con sombreado biselado
    def ray_fn(x, y, w, h):
        n = hnoise(x, y, 601) / 255.0
        dist = abs(x - w / 2.0) / (w / 2.0)
        core = blend((255, 242, 152), (224, 162, 28), dist)
        edge = 0.80 if (x == 0 or x == w - 1 or y == 0 or y == h - 1) else 1.06
        return shade(core, edge * (0.94 + n * 0.12))
    paint_tile(px, 0, 0, 24, 24, ray_fn)

    # [24,0,16,16] Núcleo blanco-dorado incandescente
    def core_fn(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5) / 10.5
        return blend((255, 255, 244), (255, 218, 92), min(1.0, d))
    paint_tile(px, 24, 0, 16, 16, core_fn)

    # [40,0,16,24] Estela de cometa dorada-blanca descendente
    def tail_fn(x, y, w, h):
        n = hnoise(x, y, 602) / 255.0
        t = y / max(1, h - 1)
        c = blend((255, 236, 126), (228, 156, 36), t)
        sparkle = 1.18 if n > 0.82 else (0.86 if x in (0, w - 1) else 1.0)
        return shade(c, sparkle)
    paint_tile(px, 40, 0, 16, 24, tail_fn)

    uv_ray = uniform_uv(0, 0, 24, 24)
    uv_core = uniform_uv(24, 0, 16, 16)
    uv_tail = uniform_uv(40, 0, 16, 24)

    # Centro de la estrella en (0, 13.5, 0), todos los cubos dentro de Y[1..22.8], X/Z[-12..12]
    cy = 13.5
    cubes = [
        # Núcleo central incandescente en relieve 3D
        make_cube([-2.6, cy - 2.6, -2.2], [5.2, 5.2, 4.4], uv_core),
        make_cube([-1.8, cy - 1.8, -2.8], [3.6, 3.6, 5.6], uv_core, rotation=[0, 0, 45], pivot=[0, cy, 0]),
        # Puntas principales (vertical + horizontal)
        make_cube([-1.6, cy - 8.2, -1.4], [3.2, 16.4, 2.8], uv_ray),
        make_cube([-8.2, cy - 1.6, -1.4], [16.4, 3.2, 2.8], uv_ray),
        # Puntas finas extremas
        make_cube([-0.9, cy - 9.0, -0.9], [1.8, 18.0, 1.8], uv_ray),
        make_cube([-9.2, cy - 0.9, -0.9], [18.4, 1.8, 1.8], uv_ray),
        # 4 puntas diagonales rotadas 45 grados (estrella de 8 puntas)
        make_cube([-1.3, cy - 6.6, -1.1], [2.6, 13.2, 2.2], uv_ray, rotation=[0, 0, 45], pivot=[0, cy, 0]),
        make_cube([-1.3, cy - 6.6, -1.1], [2.6, 13.2, 2.2], uv_ray, rotation=[0, 0, -45], pivot=[0, cy, 0]),
        # Estela dorada descendiendo desde la base de la estrella
        make_cube([-2.0, 1.4, -0.8], [4.0, 4.4, 1.6], uv_tail),
        make_cube([-1.1, 0.4, -0.6], [2.2, 2.0, 1.2], uv_tail),
        make_cube([-3.6, 2.2, -0.6], [1.2, 3.2, 1.2], uv_tail, rotation=[0, 0, -14], pivot=[-3.0, 5.4, 0]),
        make_cube([2.4, 2.2, -0.6], [1.2, 3.2, 1.2], uv_tail, rotation=[0, 0, 14], pivot=[3.0, 5.4, 0]),
    ]

    img.save(os.path.join(RP_BLOCKS_TEX, "star_of_bethlehem.png"), optimize=True)
    save_json(os.path.join(RP_MODELS_BLK, "fcx_star_of_bethlehem.geo.json"), make_block_geo("geometry.fcx_star_of_bethlehem", cubes), compact=True)
    save_json(
        os.path.join(BP_BLOCKS, "fcx_star_of_bethlehem.json"),
        make_block_bp(
            "fcx:star_of_bethlehem", "Estrella de Belén 3D", "geometry.fcx_star_of_bethlehem",
            "fcx_star_of_bethlehem", 15,
            False,
            {"origin": [-6, 2, -6], "size": [12, 14, 12]},
            "#F6D448", sound="amethyst_block",
        ),
    )


# =========================================================================
# 7. 5 ÍTEMS INTERACTIVOS (ÍCONOS 16x16 PIXEL-ART + BP 1.21.50)
# =========================================================================

def draw_icon_from_grid(grid, palette, out_name):
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = img.load()
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            if ch in palette:
                px[x, y] = palette[ch]
    img.save(os.path.join(RP_ITEMS_TEX, f"{out_name}.png"), optimize=True)


def build_interactive_items():
    # 1. fcx:christmas_bell — Campana Navideña dorada con moño rojo y hojas de acebo
    bell_grid = [
        "................",
        "......rrrr......",
        ".....rRRRRr.....",
        "....ggrRRrgg....",
        "...gGGgddgGGg...",
        ".....gddddg.....",
        "....ddGYYGdd....",
        "....dGGYYGGd....",
        "...ddGYYYYGdd...",
        "...dGGYYYYGGd...",
        "..ddGGGYYGGGdd..",
        "..dGGGGGGGGGGd..",
        ".ddGGGGGGGGGGdd.",
        ".ddddddddddddd..",
        "......dYYd......",
        ".......dd.......",
    ]
    bell_pal = {
        "r": (132, 18, 26, 255), "R": (222, 34, 44, 255),
        "g": (20, 82, 34, 255),  "G": (226, 172, 40, 255),
        "Y": (255, 232, 118, 255), "d": (118, 78, 16, 255),
    }
    # Fix green leaves vs gold G conflict: use 'l'/'L' for holly leaves
    bell_grid = [
        "................",
        "......rrrr......",
        ".....rRRRRr.....",
        "....llrRRrll....",
        "...lLLlddlLLl...",
        ".....lddddl.....",
        "....ddGYYGdd....",
        "....dGGYYGGd....",
        "...ddGYYYYGdd...",
        "...dGGYYYYGGd...",
        "..ddGGGYYGGGdd..",
        "..dGGGGGGGGGGd..",
        ".ddGGGGGGGGGGdd.",
        "..dddddddddddd..",
        "......dYYd......",
        ".......dd.......",
    ]
    bell_pal.update({"l": (20, 82, 34, 255), "L": (46, 152, 66, 255)})
    draw_icon_from_grid(bell_grid, bell_pal, "fcx_christmas_bell")

    # 2. fcx:frost_snowball — Bola de Nieve Escarchada brillante cian/blanca
    snowball_grid = [
        "................",
        "........s.......",
        ".....bbbbb......",
        "...bbCCWWCbb....",
        "..bCCWWWWWWCb...",
        "..bCWWWWWWWbb...",
        ".bCWWWWWWCCCbb..",
        ".bCWWWWWCCCCbb..",
        ".bCCWWWCCCCCbb..",
        ".bCCCCCCCCCCbb..",
        "..bCCBBBBCCbb...",
        "..bCBBBBBBBb....",
        "...bbBBBBbb..s..",
        ".....bbbbb......",
        "..s.............",
        "................",
    ]
    snowball_pal = {
        "b": (42, 108, 164, 255), "B": (88, 168, 224, 255),
        "C": (156, 226, 252, 255), "W": (244, 252, 255, 255),
        "s": (184, 244, 255, 255),
    }
    draw_icon_from_grid(snowball_grid, snowball_pal, "fcx_frost_snowball")

    # 3. fcx:confetti_cannon — Cañón de Confeti tricolor estallando chispas
    confetti_grid = [
        "..........Y..R..",
        ".......G....W...",
        ".....Y...R...G..",
        "........W..Y....",
        "......ddGGdd....",
        ".....dGGYYGGd...",
        "....dGGRRRRGGd..",
        "...dGGRRWWWRd...",
        "..dGGRRWWWd.....",
        "..dGGRRWWd......",
        ".dGGRRRRd.......",
        ".dGGYYGd........",
        "..dGGdd.........",
        "...dd...........",
        "................",
        "................",
    ]
    confetti_pal = {
        "d": (86, 48, 22, 255), "G": (36, 158, 66, 255),
        "R": (222, 38, 46, 255), "Y": (252, 214, 62, 255),
        "W": (250, 250, 255, 255),
    }
    draw_icon_from_grid(confetti_grid, confetti_pal, "fcx_confetti_cannon")

    # 4. fcx:snow_wand — Varita de Nieve mágica con copo cristalino
    wand_grid = [
        "...........W....",
        ".........C.W.C..",
        "..........CWC...",
        "........WWCWW...",
        "..........CWC...",
        ".........C.W.C..",
        "........dG.W....",
        ".......dGGd.....",
        "......dBBd......",
        ".....dBBd.......",
        "....dBBd........",
        "...dBBd.........",
        "..dGGd..........",
        ".dGGd...........",
        "..dd............",
        "................",
    ]
    wand_pal = {
        "W": (248, 254, 255, 255), "C": (112, 226, 255, 255),
        "G": (244, 198, 62, 255), "B": (62, 134, 206, 255),
        "d": (34, 58, 96, 255),
    }
    draw_icon_from_grid(wand_grid, wand_pal, "fcx_snow_wand")

    # 5. fcx:christmas_music_box — Cajita Musical de madera roja/dorada con nota musical
    mbox_grid = [
        ".........nn.....",
        "........nNNn....",
        "........n..n....",
        ".......nn.......",
        "..dddddddddddd..",
        ".dGGGGGGGGGGGGd.",
        ".dGrrrrrrrrrrGd.",
        ".dGrRRRRRRRRrGd.",
        ".dGrRRGGGGGRrGd.",
        ".dGGGGGGGGGGGGd.",
        ".dGrrRRRRRRrrGd.",
        ".dGrrRRYYRRrrGd.",
        ".dGrrRRRRRRrrGd.",
        ".dGGGGGGGGGGGGd.",
        "..dddddddddddd..",
        "................",
    ]
    mbox_pal = {
        "d": (74, 34, 18, 255), "G": (236, 184, 48, 255),
        "Y": (255, 236, 132, 255), "r": (146, 24, 30, 255),
        "R": (204, 36, 44, 255), "n": (62, 166, 228, 255),
        "N": (152, 234, 255, 255),
    }
    draw_icon_from_grid(mbox_grid, mbox_pal, "fcx_christmas_music_box")

    items_spec = [
        ("fcx:christmas_bell", "fcx_christmas_bell", "Campana Navideña", 1, True, False),
        ("fcx:frost_snowball", "fcx_frost_snowball", "Bola de Nieve Escarchada", 16, False, False),
        ("fcx:confetti_cannon", "fcx_confetti_cannon", "Cañón de Confeti Navideño", 16, True, False),
        ("fcx:snow_wand", "fcx_snow_wand", "Varita de Nieve", 1, True, True),
        ("fcx:christmas_music_box", "fcx_christmas_music_box", "Cajita Musical Navideña", 1, False, False),
    ]
    for item_id, icon_key, disp_name, max_stack, hand_eq, glint in items_spec:
        comps = {
            "minecraft:icon": icon_key,
            "minecraft:display_name": {"value": disp_name},
            "minecraft:max_stack_size": max_stack,
        }
        if hand_eq:
            comps["minecraft:hand_equipped"] = True
        if glint:
            comps["minecraft:glint"] = True
        save_json(
            os.path.join(BP_ITEMS, f"{icon_key}.json"),
            {
                "format_version": "1.21.50",
                "minecraft:item": {
                    "description": {"identifier": item_id, "menu_category": {"category": "items"}},
                    "components": comps,
                },
            },
        )


# =========================================================================
# 8. PARTÍCULA CUSTOM: fcx:confetti_burst.particle.json
# =========================================================================

def build_confetti_particle():
    particle = {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:confetti_burst",
                "basic_render_parameters": {
                    "material": "particles_alpha",
                    "texture": "textures/particle/fcx_spark",
                },
            },
            "components": {
                "minecraft:emitter_rate_instant": {"num_particles": 26},
                "minecraft:emitter_lifetime_once": {"active_time": 0.1},
                "minecraft:emitter_shape_sphere": {
                    "radius": 0.35,
                    "direction": "outwards",
                },
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(1.1, 1.85)"},
                "minecraft:particle_initial_speed": "math.random(2.4, 5.2)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": [0, -3.2, 0],
                    "linear_drag_coefficient": 2.4,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": ["0.16", "0.16"],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": {
                        "interpolant": "v.particle_random_1",
                        "gradient": {
                            "0.0": "#FFFF2E3A",
                            "0.28": "#FF24D654",
                            "0.56": "#FFFFD43B",
                            "0.82": "#FFFFFFFF",
                            "1.0": "#FF4CC9FF",
                        },
                    }
                },
            },
        },
    }
    save_json(os.path.join(RP_PARTICLES, "fcx_confetti_burst.particle.json"), particle)


# =========================================================================
# 9. REGISTROS RP (terrain_texture.json, blocks.json, item_texture.json)
# =========================================================================

def merge_rp_registries():
    # terrain_texture.json (arrays estrictos)
    tt_path = os.path.join(RP_DIR, "textures", "terrain_texture.json")
    tt = json.load(open(tt_path, encoding="utf-8"))
    for key, rel in [
        ("fcx_christmas_fireplace", "textures/blocks/fcx/christmas_fireplace"),
        ("fcx_christmas_sleigh", "textures/blocks/fcx/christmas_sleigh"),
        ("fcx_santa_mailbox", "textures/blocks/fcx/santa_mailbox"),
        ("fcx_posada_table", "textures/blocks/fcx/posada_table"),
        ("fcx_snow_globe", "textures/blocks/fcx/snow_globe"),
        ("fcx_star_of_bethlehem", "textures/blocks/fcx/star_of_bethlehem"),
    ]:
        tt["texture_data"][key] = {"textures": [rel]}
    save_json(tt_path, tt)

    # blocks.json (solo sound, sin textures legacy)
    bj_path = os.path.join(RP_DIR, "blocks.json")
    bj = json.load(open(bj_path, encoding="utf-8"))
    for bid, snd in [
        ("fcx:christmas_fireplace", "stone"),
        ("fcx:christmas_sleigh", "wood"),
        ("fcx:santa_mailbox", "metal"),
        ("fcx:posada_table", "wood"),
        ("fcx:snow_globe", "glass"),
        ("fcx:star_of_bethlehem", "amethyst_block"),
    ]:
        bj[bid] = {"sound": snd}
    save_json(bj_path, bj)

    # item_texture.json (arrays estrictos)
    it_path = os.path.join(RP_DIR, "textures", "item_texture.json")
    it = json.load(open(it_path, encoding="utf-8"))
    for key in [
        "fcx_christmas_bell",
        "fcx_frost_snowball",
        "fcx_confetti_cannon",
        "fcx_snow_wand",
        "fcx_christmas_music_box",
    ]:
        it["texture_data"][key] = {"textures": [f"textures/items/{key}"]}
    save_json(it_path, it)


# =========================================================================
# 10. 9 RECETAS DE CRAFTEO (1.20.10 con unlock)
# =========================================================================

def build_recipes():
    recipes = [
        (
            "fcx_christmas_fireplace",
            ["BBB", "BCB", "SSS"],
            {"B": {"item": "minecraft:brick"}, "C": {"item": "minecraft:campfire"}, "S": {"item": "minecraft:stone_bricks"}},
            {"item": "fcx:christmas_fireplace", "count": 1},
            [{"item": "minecraft:brick"}],
        ),
        (
            "fcx_christmas_sleigh",
            ["R R", "RWR", "G G"],
            {"R": {"item": "minecraft:red_wool"}, "W": {"item": "minecraft:spruce_planks"}, "G": {"item": "minecraft:gold_ingot"}},
            {"item": "fcx:christmas_sleigh", "count": 1},
            [{"item": "minecraft:gold_ingot"}],
        ),
        (
            "fcx_santa_mailbox",
            ["RRR", "RPG", " S "],
            {"R": {"item": "minecraft:red_dye"}, "P": {"item": "minecraft:paper"}, "G": {"item": "minecraft:gold_nugget"}, "S": {"item": "minecraft:spruce_fence"}},
            {"item": "fcx:santa_mailbox", "count": 1},
            [{"item": "minecraft:paper"}],
        ),
        (
            "fcx_posada_table",
            ["RWR", "PPP", "S S"],
            {"R": {"item": "minecraft:red_carpet"}, "W": {"item": "minecraft:white_carpet"}, "P": {"item": "minecraft:spruce_planks"}, "S": {"item": "minecraft:stick"}},
            {"item": "fcx:posada_table", "count": 1},
            [{"item": "minecraft:red_carpet"}],
        ),
        (
            "fcx_snow_globe",
            [" G ", "GSG", " P "],
            {"G": {"item": "minecraft:glass"}, "S": {"item": "minecraft:snowball"}, "P": {"item": "minecraft:dark_oak_slab"}},
            {"item": "fcx:snow_globe", "count": 1},
            [{"item": "minecraft:glass"}],
        ),
        (
            "fcx_star_of_bethlehem",
            [" G ", "GDG", " G "],
            {"G": {"item": "minecraft:gold_ingot"}, "D": {"item": "minecraft:glowstone_dust"}},
            {"item": "fcx:star_of_bethlehem", "count": 1},
            [{"item": "minecraft:glowstone_dust"}],
        ),
        (
            "fcx_christmas_bell",
            [" R ", "GGG", " G "],
            {"R": {"item": "minecraft:red_dye"}, "G": {"item": "minecraft:gold_ingot"}},
            {"item": "fcx:christmas_bell", "count": 1},
            [{"item": "minecraft:gold_ingot"}],
        ),
        (
            "fcx_frost_snowball",
            [" S ", "SIS", " S "],
            {"S": {"item": "minecraft:snowball"}, "I": {"item": "minecraft:packed_ice"}},
            {"item": "fcx:frost_snowball", "count": 4},
            [{"item": "minecraft:snowball"}],
        ),
        (
            "fcx_confetti_cannon",
            ["RGY", " P ", " G "],
            {"R": {"item": "minecraft:red_dye"}, "G": {"item": "minecraft:gunpowder"}, "Y": {"item": "minecraft:yellow_dye"}, "P": {"item": "minecraft:paper"}},
            {"item": "fcx:confetti_cannon", "count": 2},
            [{"item": "minecraft:paper"}],
        ),
    ]
    for rname, pattern, key, result, unlock in recipes:
        save_json(
            os.path.join(BP_RECIPES, f"{rname}.json"),
            {
                "format_version": "1.20.10",
                "minecraft:recipe_shaped": {
                    "description": {"identifier": f"fcx:{rname}_recipe"},
                    "tags": ["crafting_table"],
                    "pattern": pattern,
                    "key": key,
                    "unlock": unlock,
                    "result": result,
                },
            },
        )


# =========================================================================
# 11. TRADUCCIONES DUALES RP + BP (UTF-8 SIN BOM)
# =========================================================================

def merge_lang_files():
    es_entries = [
        ("tile.fcx:christmas_fireplace.name", "Chimenea Navideña 3D"),
        ("tile.fcx:christmas_sleigh.name", "Trineo de Santa 3D"),
        ("tile.fcx:santa_mailbox.name", "Buzón de Santa 3D"),
        ("tile.fcx:posada_table.name", "Mesa de Posada 3D"),
        ("tile.fcx:snow_globe.name", "Esfera de Nieve 3D"),
        ("tile.fcx:star_of_bethlehem.name", "Estrella de Belén 3D"),
        ("item.fcx:christmas_bell", "Campana Navideña"),
        ("item.fcx:christmas_bell.name", "Campana Navideña"),
        ("item.fcx:frost_snowball", "Bola de Nieve Escarchada"),
        ("item.fcx:frost_snowball.name", "Bola de Nieve Escarchada"),
        ("item.fcx:confetti_cannon", "Cañón de Confeti Navideño"),
        ("item.fcx:confetti_cannon.name", "Cañón de Confeti Navideño"),
        ("item.fcx:snow_wand", "Varita de Nieve"),
        ("item.fcx:snow_wand.name", "Varita de Nieve"),
        ("item.fcx:christmas_music_box", "Cajita Musical Navideña"),
        ("item.fcx:christmas_music_box.name", "Cajita Musical Navideña"),
    ]
    en_entries = [
        ("tile.fcx:christmas_fireplace.name", "3D Christmas Fireplace"),
        ("tile.fcx:christmas_sleigh.name", "3D Santa Sleigh"),
        ("tile.fcx:santa_mailbox.name", "3D Santa Mailbox"),
        ("tile.fcx:posada_table.name", "3D Posada Table"),
        ("tile.fcx:snow_globe.name", "3D Snow Globe"),
        ("tile.fcx:star_of_bethlehem.name", "3D Star of Bethlehem"),
        ("item.fcx:christmas_bell", "Christmas Bell"),
        ("item.fcx:christmas_bell.name", "Christmas Bell"),
        ("item.fcx:frost_snowball", "Frosted Snowball"),
        ("item.fcx:frost_snowball.name", "Frosted Snowball"),
        ("item.fcx:confetti_cannon", "Christmas Confetti Cannon"),
        ("item.fcx:confetti_cannon.name", "Christmas Confetti Cannon"),
        ("item.fcx:snow_wand", "Snow Wand"),
        ("item.fcx:snow_wand.name", "Snow Wand"),
        ("item.fcx:christmas_music_box", "Christmas Music Box"),
        ("item.fcx:christmas_music_box.name", "Christmas Music Box"),
    ]
    for base in (RP_TEXTS, BP_TEXTS):
        for fname, entries in [("es_MX.lang", es_entries), ("es_ES.lang", es_entries), ("en_US.lang", en_entries)]:
            lp = os.path.join(base, fname)
            existing = {}
            if os.path.exists(lp):
                for raw in open(lp, encoding="utf-8").read().splitlines():
                    if "=" in raw:
                        k, v = raw.split("=", 1)
                        existing[k] = v
            for k, v in entries:
                existing[k] = v
            with open(lp, "w", encoding="utf-8", newline="\n") as f:
                f.write("\n".join(f"{k}={v}" for k, v in existing.items()) + "\n")


# =========================================================================
# 12. PANEL QA 3D PER-TEXEL (docs/qa_audit/phase8c_decor_toys.png)
# =========================================================================

def rot_pt(pt, rot, piv):
    if not rot or (rot[0] == 0 and rot[1] == 0 and rot[2] == 0):
        return pt
    px, py, pz = piv or [0, 0, 0]
    x, y, z = pt[0] - px, pt[1] - py, pt[2] - pz
    rx, ry, rz = [math.radians(a) for a in rot]
    c, s = math.cos(rx), math.sin(rx)
    y, z = y * c + z * s, -y * s + z * c
    c, s = math.cos(ry), math.sin(ry)
    x, z = x * c + z * s, -x * s + z * c
    c, s = math.cos(rz), math.sin(rz)
    x, y = x * c - y * s, x * s + y * c
    return (x + px, y + py, z + pz)


def render_model_tile(geo_dict, img, width=220, height=220, yaw_deg=215, pitch_deg=18):
    canvas = Image.new("RGBA", (width, height), (18, 22, 32, 255))
    draw = ImageDraw.Draw(canvas)
    yaw, pitch = math.radians(yaw_deg), math.radians(pitch_deg)
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)

    def cam(pt):
        x, y, z = pt
        x1 = x * cy - z * sy
        z1 = x * sy + z * cy
        return (x1, y * cp - z1 * sp, y * sp + z1 * cp)

    FACE_VERTS = {
        "north": (3, 2, 1, 0), "south": (6, 7, 4, 5),
        "west": (7, 3, 0, 4), "east": (2, 6, 5, 1),
        "up": (7, 6, 2, 3), "down": (0, 1, 5, 4),
    }
    FACE_SHADE = {"up": 1.06, "north": 0.98, "east": 0.90, "west": 0.82, "south": 0.76, "down": 0.64}

    g = geo_dict["minecraft:geometry"][0]
    tw = g["description"].get("texture_width", 64)
    th = g["description"].get("texture_height", 64)

    all_quads = []
    min_x = min_y = 1e9
    max_x = max_y = -1e9
    for b in g.get("bones", []):
        for c in b.get("cubes", []):
            ox, oy, oz = c["origin"]
            sx, sy_, sz = c["size"]
            verts = [
                (ox, oy, oz), (ox + sx, oy, oz), (ox + sx, oy + sy_, oz), (ox, oy + sy_, oz),
                (ox, oy, oz + sz), (ox + sx, oy, oz + sz), (ox + sx, oy + sy_, oz + sz), (ox, oy + sy_, oz + sz),
            ]
            rot = c.get("rotation")
            piv = c.get("pivot", [ox + sx / 2, oy + sy_ / 2, oz + sz / 2])
            cv = [cam(rot_pt(v, rot, piv)) for v in verts]
            for v in cv:
                min_x = min(min_x, v[0]); max_x = max(max_x, v[0])
                min_y = min(min_y, v[1]); max_y = max(max_y, v[1])
            uv = c.get("uv", {})
            for fname, idxs in FACE_VERTS.items():
                if fname not in uv:
                    continue
                pts = [cv[i] for i in idxs]
                depth = sum(p[2] for p in pts) / 4.0
                u0, v0 = uv[fname]["uv"]
                us, vs = uv[fname]["uv_size"]
                all_quads.append((depth, pts, (u0, v0, us, vs), FACE_SHADE[fname]))

    span_x = max(1.0, max_x - min_x)
    span_y = max(1.0, max_y - min_y)
    scale = min((width - 20) / span_x, (height - 24) / span_y)
    cx = (min_x + max_x) * 0.5
    cy_m = (min_y + max_y) * 0.5

    all_quads.sort(key=lambda t: t[0])
    for _, pts, (u0, v0, us, vs), sh in all_quads:
        p2 = [(width * 0.5 + (p[0] - cx) * scale, height * 0.5 - (p[1] - cy_m) * scale) for p in pts]
        steps_u = max(4, min(14, abs(int(round(us)))))
        steps_v = max(4, min(14, abs(int(round(vs)))))
        for iv in range(steps_v):
            tv0, tv1 = iv / steps_v, (iv + 1) / steps_v
            for iu in range(steps_u):
                tu0, tu1 = iu / steps_u, (iu + 1) / steps_u

                def bilerp(tu, tv):
                    tx0 = p2[0][0] * (1 - tu) + p2[1][0] * tu
                    ty0 = p2[0][1] * (1 - tu) + p2[1][1] * tu
                    tx1 = p2[3][0] * (1 - tu) + p2[2][0] * tu
                    ty1 = p2[3][1] * (1 - tu) + p2[2][1] * tu
                    return (tx0 * (1 - tv) + tx1 * tv, ty0 * (1 - tv) + ty1 * tv)

                su = max(0, min(img.width - 1, int((u0 + (tu0 + tu1) * 0.5 * us) * img.width / tw)))
                sv = max(0, min(img.height - 1, int((v0 + (tv0 + tv1) * 0.5 * vs) * img.height / th)))
                r, g_, b_, a = img.getpixel((su, sv))
                if a < 24:
                    continue
                poly = [bilerp(tu0, tv0), bilerp(tu1, tv0), bilerp(tu1, tv1), bilerp(tu0, tv1)]
                draw.polygon(poly, fill=(clamp(r * sh), clamp(g_ * sh), clamp(b_ * sh), 255))
    return canvas


def build_qa_sheet():
    blocks = [
        ("Chimenea 3D", "fcx_christmas_fireplace.geo.json", "christmas_fireplace.png"),
        ("Trineo Santa", "fcx_christmas_sleigh.geo.json", "christmas_sleigh.png"),
        ("Buzon Santa", "fcx_santa_mailbox.geo.json", "santa_mailbox.png"),
        ("Mesa Posada", "fcx_posada_table.geo.json", "posada_table.png"),
        ("Esfera Nieve", "fcx_snow_globe.geo.json", "snow_globe.png"),
        ("Estrella Belen", "fcx_star_of_bethlehem.geo.json", "star_of_bethlehem.png"),
    ]
    icons = [
        ("Campana", "fcx_christmas_bell.png"),
        ("Bola Escarcha", "fcx_frost_snowball.png"),
        ("Canon Confeti", "fcx_confetti_cannon.png"),
        ("Varita Nieve", "fcx_snow_wand.png"),
        ("Cajita Musical", "fcx_christmas_music_box.png"),
    ]
    tw, th = 220, 240
    sheet = Image.new("RGBA", (6 * tw + 20, 2 * th + 310), (14, 17, 25, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((14, 10), "FCX Navidad Fase 8C (v1.7.0) - QA 3D Per-Texel: 6 Bloques Decorativos + Atlas + 5 Iconos Interactivos", fill=(246, 206, 78, 255))

    for idx, (label, geo_f, tex_f) in enumerate(blocks):
        g = json.load(open(os.path.join(RP_MODELS_BLK, geo_f), encoding="utf-8"))
        im = Image.open(os.path.join(RP_BLOCKS_TEX, tex_f)).convert("RGBA")
        front = render_model_tile(g, im, tw - 10, th - 32, yaw_deg=215, pitch_deg=18)
        back = render_model_tile(g, im, tw - 10, th - 32, yaw_deg=35, pitch_deg=18)
        x0 = 10 + idx * tw
        sheet.paste(front, (x0, 34))
        draw.text((x0 + 6, 34 + th - 26), f"{label} (F)", fill=(230, 236, 246, 255))
        sheet.paste(back, (x0, 34 + th))
        draw.text((x0 + 6, 34 + 2 * th - 26), f"{label} (T)", fill=(180, 196, 220, 255))
        at = im.resize((128, 128), Image.NEAREST)
        ax = x0 + (tw - 138) // 2
        ay = 34 + 2 * th + 8
        draw.rectangle([ax - 3, ay - 3, ax + 131, ay + 131], fill=(24, 28, 40, 255), outline=(66, 76, 102, 255))
        sheet.paste(at, (ax, ay), at)
        draw.text((ax, ay + 132), f"Atlas {label}", fill=(196, 208, 226, 255))

    # Fila inferior: 5 íconos 16x16 escalados 4x (64x64)
    iy = 34 + 2 * th + 178
    draw.text((14, iy - 16), "5 Iconos Interactivos 16x16 (4x):", fill=(120, 226, 168, 255))
    for i, (label, fname) in enumerate(icons):
        ic = Image.open(os.path.join(RP_ITEMS_TEX, fname)).convert("RGBA").resize((64, 64), Image.NEAREST)
        ix = 28 + i * 250
        draw.rectangle([ix - 4, iy, ix + 68, iy + 72], fill=(24, 28, 40, 255), outline=(72, 86, 118, 255))
        sheet.paste(ic, (ix, iy + 4), ic)
        draw.text((ix + 76, iy + 26), label, fill=(236, 242, 250, 255))

    out_qa = os.path.join(DOCS_QA, "phase8c_decor_toys.png")
    sheet.save(out_qa, optimize=True)
    print(f"[OK] Panel QA Fase 8C generado: {out_qa}")


def main():
    build_fireplace()
    build_sleigh()
    build_mailbox()
    build_posada_table()
    build_snow_globe()
    build_star_of_bethlehem()
    build_interactive_items()
    build_confetti_particle()
    merge_rp_registries()
    build_recipes()
    merge_lang_files()
    build_qa_sheet()
    print("[OK] Fase 8C assets generados (6 bloques 3D + 5 items + particula + 9 recetas + langs).")


if __name__ == "__main__":
    main()
