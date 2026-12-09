#!/usr/bin/env python3
"""
Generador reproducible (Fase 6A-Polish) de los 5 bloques decorativos 3D navideños
para resource_packs/christmas_event_rp y behavior_packs/christmas_event_addon.

- Texturas pixel-art 64x64 detalladas por cara/pieza (sombreado direccional, AO,
  patrón Fair-Isle, guirnaldas doradas, núcleos luminosos, etiqueta de regalo).
- Geometrías 1.12.0 mejoradas dentro de X[-15..15], Y[0..30], Z[-15..15].
- Bloques BP 1.21.50 sin toggles experimentales, boxes dentro de [-8..8, 0..16, -8..8].
- Incluye mini-renderizador 3D isométrico (Pillow puro) -> docs/christmas_decor_3d_render.png.
"""

import json
import math
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RP_DIR = os.path.join(ROOT, "resource_packs", "christmas_event_rp")
BP_DIR = os.path.join(ROOT, "behavior_packs", "christmas_event_addon")
DOCS_DIR = os.path.join(ROOT, "docs")

RP_MODELS_BLOCKS = os.path.join(RP_DIR, "models", "blocks")
RP_TEX_BLOCKS = os.path.join(RP_DIR, "textures", "blocks", "fcx")
BP_BLOCKS_DIR = os.path.join(BP_DIR, "blocks")

for d in (RP_MODELS_BLOCKS, RP_TEX_BLOCKS, BP_BLOCKS_DIR, DOCS_DIR):
    os.makedirs(d, exist_ok=True)


# =========================================================================
# UTILIDADES PIXEL-ART Y GEOMETRÍA
# =========================================================================

def clamp(v):
    return max(0, min(255, int(round(v))))


def shade_rgb(rgb, factor):
    return (clamp(rgb[0] * factor), clamp(rgb[1] * factor), clamp(rgb[2] * factor), 255)


def blend_rgb(c1, c2, t):
    return (
        clamp(c1[0] + (c2[0] - c1[0]) * t),
        clamp(c1[1] + (c2[1] - c1[1]) * t),
        clamp(c1[2] + (c2[2] - c1[2]) * t),
        255,
    )


def hash_noise(x, y, seed=0):
    n = (x * 73856093) ^ (y * 19349663) ^ (seed * 83492791)
    n = ((n >> 13) ^ n) * 1274126177
    return ((n >> 16) ^ n) & 255


def face_uv(col, row):
    return {"uv": [col * 16, row * 16], "uv_size": [16, 16]}


def tile_uv_all(col, row):
    f = face_uv(col, row)
    return {k: dict(f) for k in ("north", "south", "east", "west", "up", "down")}


def tile_uv_sides(side_tile, up_tile, down_tile=None):
    if down_tile is None:
        down_tile = up_tile
    s = face_uv(*side_tile)
    return {
        "north": dict(s),
        "south": dict(s),
        "east": dict(s),
        "west": dict(s),
        "up": face_uv(*up_tile),
        "down": face_uv(*down_tile),
    }


def make_cube(origin, size, uv_dict, rotation=None, pivot=None):
    cube = {
        "origin": [round(float(v), 3) for v in origin],
        "size": [round(float(v), 3) for v in size],
        "uv": uv_dict,
    }
    if rotation is not None:
        cube["rotation"] = [round(float(v), 3) for v in rotation]
    if pivot is not None:
        cube["pivot"] = [round(float(v), 3) for v in pivot]
    return cube


def write_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def build_geo(identifier, cubes):
    return {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": identifier,
                    "texture_width": 64,
                    "texture_height": 64,
                    "visible_bounds_width": 2,
                    "visible_bounds_height": 3,
                    "visible_bounds_offset": [0, 1.0, 0],
                },
                "bones": [
                    {
                        "name": "root",
                        "pivot": [0, 0, 0],
                        "cubes": cubes,
                    }
                ],
            }
        ],
    }


def build_bp_block(
    identifier,
    display_name,
    geometry_id,
    texture_key,
    light_emission,
    collision_box,
    selection_box,
    seconds_to_destroy=0.4,
    map_color="#C42828",
):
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
            "components": {
                "minecraft:display_name": {"value": display_name},
                "minecraft:geometry": {"identifier": geometry_id},
                "minecraft:material_instances": {
                    "*": {
                        "texture": texture_key,
                        "render_method": "alpha_test",
                        "face_dimming": True,
                        "ambient_occlusion": True,
                    }
                },
                "minecraft:collision_box": collision_box,
                "minecraft:selection_box": selection_box,
                "minecraft:destructible_by_mining": {
                    "seconds_to_destroy": seconds_to_destroy,
                },
                "minecraft:destructible_by_explosion": {
                    "explosion_resistance": 2.0,
                },
                "minecraft:light_emission": light_emission,
                "minecraft:light_dampening": 0,
                "minecraft:map_color": map_color,
            },
            "permutations": [
                {
                    "condition": "q.block_state('minecraft:cardinal_direction') == 'north'",
                    "components": {"minecraft:transformation": {"rotation": [0, 0, 0]}},
                },
                {
                    "condition": "q.block_state('minecraft:cardinal_direction') == 'east'",
                    "components": {"minecraft:transformation": {"rotation": [0, 270, 0]}},
                },
                {
                    "condition": "q.block_state('minecraft:cardinal_direction') == 'south'",
                    "components": {"minecraft:transformation": {"rotation": [0, 180, 0]}},
                },
                {
                    "condition": "q.block_state('minecraft:cardinal_direction') == 'west'",
                    "components": {"minecraft:transformation": {"rotation": [0, 90, 0]}},
                },
            ],
        },
    }


def paint_bauble_tile(px, col, row, base_rgb, dark_rgb, bright_rgb):
    """Esfera navideña con sombreado esférico + brillo especular blanco arriba-izq."""
    ox, oy = col * 16, row * 16
    for y in range(16):
        for x in range(16):
            nx = (x - 5.5) / 10.5
            ny = (y - 5.5) / 10.5
            d = math.sqrt(nx * nx + ny * ny)
            if d < 0.35:
                c = bright_rgb
            elif d < 0.85:
                c = blend_rgb(bright_rgb, base_rgb, (d - 0.35) / 0.50)
            else:
                c = blend_rgb(base_rgb, dark_rgb, min(1.0, (d - 0.85) / 0.75))
            # Borde inferior AO
            if y >= 13 or x >= 14:
                c = shade_rgb(c, 0.78)
            px[ox + x, oy + y] = c
    # Píxel especular blanco nítido
    for sx, sy in [(3, 3), (4, 3), (3, 4), (4, 4)]:
        px[ox + sx, oy + sy] = (255, 255, 255, 255)
    px[ox + 5, oy + 3] = blend_rgb(bright_rgb, (255, 255, 255), 0.7)
    # Casquillo dorado en la parte superior
    for sx in range(6, 10):
        px[ox + sx, oy + 0] = (224, 178, 46, 255)
        px[ox + sx, oy + 1] = (252, 224, 102, 255)


def paint_glow_bulb_tile(px, col, row, core_rgb, mid_rgb, edge_rgb):
    """Foco encendido: núcleo casi blanco rodeado de halo saturado."""
    ox, oy = col * 16, row * 16
    for y in range(16):
        for x in range(16):
            dx = (x - 7.5) / 7.5
            dy = (y - 7.5) / 7.5
            d = math.sqrt(dx * dx + dy * dy)
            if d < 0.38:
                c = blend_rgb((255, 255, 252), core_rgb, d / 0.38)
            elif d < 0.75:
                c = blend_rgb(core_rgb, mid_rgb, (d - 0.38) / 0.37)
            else:
                c = blend_rgb(mid_rgb, edge_rgb, min(1.0, (d - 0.75) / 0.5))
            px[ox + x, oy + y] = c
    # Núcleo incandescente
    for sy in range(5, 10):
        for sx in range(6, 10):
            px[ox + sx, oy + sy] = (255, 255, 250, 255)


# =========================================================================
# 1. fcx:christmas_tree — Árbol de Navidad 3D (4 niveles + 45° + guirnalda)
# =========================================================================

def generate_christmas_tree():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    pine_tones = [
        (16, 56, 26),
        (24, 78, 36),
        (34, 102, 46),
        (48, 126, 56),
    ]

    # (0,0) Pino lateral nivel inferior/medio: agujas + nieve irregular + guirnalda dorada diagonal + AO inferior
    for col, seed_base, snow_depth in ((0, 10, 3), (1, 20, 4)):
        ox, oy = col * 16, 0
        for y in range(16):
            for x in range(16):
                h = hash_noise(x, y, seed_base)
                # Agujas direccionales
                tone_idx = ((x + y * 2 + (h & 3)) >> 1) & 3
                c = pine_tones[tone_idx]
                # Iluminación vertical sutil + AO fuerte abajo
                if y >= 13:
                    c = shade_rgb(c, 0.62 if y == 15 else 0.76)
                elif y <= 4:
                    c = shade_rgb(c, 1.08)
                else:
                    c = (*c, 255)

                # Guirnalda dorada diagonal cruzando el follaje
                garland_y = (x * 0.55 + (5 if col == 0 else 6)) % 14
                if abs(y - garland_y) <= 0.9 and 4 <= y <= 13:
                    if (x + y) % 2 == 0:
                        c = (254, 224, 92, 255)
                    else:
                        c = (220, 166, 36, 255)

                # Nieve irregular colgando del borde superior
                drip = snow_depth + ((hash_noise(x, 0, seed_base + 5) % 3) - 1)
                if y < drip:
                    if y == drip - 1:
                        c = (196, 218, 240, 255)  # Sombra azulada de la nieve
                    elif (x + y) % 3 == 0:
                        c = (232, 244, 255, 255)
                    else:
                        c = (252, 254, 255, 255)
                elif y == drip:
                    # Sombra de contacto justo debajo de la nieve
                    c = shade_rgb(c, 0.72)

                px[ox + x, oy + y] = c

    # (2,0) Pino superior (copa nevada con bordes verdes)
    ox, oy = 32, 0
    for y in range(16):
        for x in range(16):
            dx, dy = abs(x - 7.5), abs(y - 7.5)
            d = max(dx, dy)
            h = hash_noise(x, y, 30)
            if d > 5.2 + (h % 2) * 0.8:
                c = (*pine_tones[(x + y) % 3], 255)
            elif d > 4.2:
                c = (204, 224, 244, 255)
            else:
                c = (252, 254, 255, 255) if (h & 3) else (236, 246, 255, 255)
            px[ox + x, oy + y] = c

    # (3,0) Pino inferior (muy sombreado para AO realista)
    ox, oy = 48, 0
    for y in range(16):
        for x in range(16):
            c = pine_tones[hash_noise(x, y, 40) % 2]
            px[ox + x, oy + y] = shade_rgb(c, 0.55)

    # (0,1) Maceta festiva roja/terracota con vetas, borde dorado y sombra bajo el labio
    ox, oy = 0, 16
    for y in range(16):
        for x in range(16):
            h = hash_noise(x, y, 50)
            # Sombreado cilíndrico suave en X
            cx = abs(x - 7.5) / 7.5
            edge_shade = 1.06 - cx * 0.28
            if y in (1, 2):
                # Aro dorado metálico
                g_base = (248, 210, 72) if y == 1 else (216, 162, 34)
                c = shade_rgb(g_base, edge_shade)
            elif y == 3:
                # Sombra de contacto bajo el aro
                c = shade_rgb((128, 28, 24), edge_shade * 0.75)
            elif y >= 14:
                c = shade_rgb((120, 26, 24), edge_shade * 0.72)
            else:
                # Cerámica/madera roja con vetas verticales sutiles
                veta = 8 if (x % 3 == 0) else (-6 if (h & 7) == 0 else 0)
                base = (168 + veta, 38 + veta // 2, 34 + veta // 2)
                c = shade_rgb(base, edge_shade)
            px[ox + x, oy + y] = c

    # (1,1) Tierra / tapa superior de maceta
    ox, oy = 16, 16
    for y in range(16):
        for x in range(16):
            h = hash_noise(x, y, 60)
            if x in (0, 15) or y in (0, 15):
                px[ox + x, oy + y] = (232, 184, 48, 255)
            else:
                d = 46 + (h % 26)
                px[ox + x, oy + y] = (d + 16, d, d - 12, 255)

    # (2,1) Tronco de abeto con vetas y AO superior
    ox, oy = 32, 16
    for y in range(16):
        for x in range(16):
            h = hash_noise(x, y, 70)
            stripe = -14 if (x % 3 == 0) else (10 if (x % 4 == 1) else 0)
            base = (88 + stripe + (h % 9) - 4, 56 + stripe // 2, 32 + stripe // 3)
            ao = 0.62 if y <= 2 else (0.82 if y <= 4 else 1.0)
            px[ox + x, oy + y] = shade_rgb(base, ao)

    # (3,1) Estrella dorada radiante
    ox, oy = 48, 16
    for y in range(16):
        for x in range(16):
            d = math.sqrt((x - 7.5) ** 2 + (y - 7.5) ** 2) / 10.5
            if d < 0.35:
                c = (255, 254, 212, 255)
            elif d < 0.72:
                c = blend_rgb((255, 242, 134), (246, 194, 42), (d - 0.35) / 0.37)
            else:
                c = blend_rgb((246, 194, 42), (192, 128, 18), min(1.0, (d - 0.72) / 0.35))
            px[ox + x, oy + y] = c

    # Fila 2: 4 colores de esferas con sombreado esférico + brillo especular
    paint_bauble_tile(px, 0, 2, (216, 30, 40), (118, 12, 20), (252, 92, 96))   # Roja
    paint_bauble_tile(px, 1, 2, (246, 196, 44), (154, 102, 14), (255, 238, 132)) # Dorada
    paint_bauble_tile(px, 2, 2, (62, 188, 242), (24, 92, 146), (168, 236, 255)) # Celeste
    paint_bauble_tile(px, 3, 2, (38, 178, 86), (14, 92, 42), (126, 236, 152))   # Esmeralda

    # (0,3) Nieve pura para corona
    ox, oy = 0, 48
    for y in range(16):
        for x in range(16):
            h = hash_noise(x, y, 80)
            if y >= 13:
                px[ox + x, oy + y] = (196, 218, 240, 255)
            else:
                px[ox + x, oy + y] = (242 + (h % 14), 247 + (h % 9), 255, 255)

    img.save(os.path.join(RP_TEX_BLOCKS, "christmas_tree.png"), optimize=True)

    pine_low_uv = tile_uv_sides((0, 0), (2, 0), (3, 0))
    pine_hi_uv = tile_uv_sides((1, 0), (2, 0), (3, 0))
    pot_uv = tile_uv_sides((0, 1), (1, 1), (0, 1))
    bark_uv = tile_uv_all(2, 1)
    star_uv = tile_uv_all(3, 1)
    snow_uv = tile_uv_all(0, 3)

    cubes = [
        # Maceta octogonal/biselada con aro dorado (Y: 0.0 .. 2.7)
        make_cube([-3.2, 0.0, -3.2], [6.4, 2.6, 6.4], pot_uv),
        make_cube([-2.7, 0.15, -2.7], [5.4, 2.3, 5.4], pot_uv, rotation=[0, 45, 0], pivot=[0, 1.3, 0]),
        make_cube([-3.5, 2.1, -3.5], [7.0, 0.6, 7.0], tile_uv_all(3, 1)),
        # Tronco (Y: 2.6 .. 4.9)
        make_cube([-1.4, 2.6, -1.4], [2.8, 2.3, 2.8], bark_uv),
        # Nivel 1 (base frondosa, Y: 4.5 .. 8.5)
        make_cube([-7.0, 4.5, -7.0], [14.0, 4.0, 14.0], pine_low_uv),
        # Nivel 2 (rotado 45° en Y para silueta orgánica, Y: 8.2 .. 11.9)
        make_cube([-5.4, 8.2, -5.4], [10.8, 3.7, 10.8], pine_low_uv, rotation=[0, 45, 0], pivot=[0, 10.05, 0]),
        # Nivel 3 (Y: 11.6 .. 15.0)
        make_cube([-4.6, 11.6, -4.6], [9.2, 3.4, 9.2], pine_hi_uv),
        # Nivel 4 (rotado 45° en Y, Y: 14.8 .. 17.9)
        make_cube([-3.0, 14.8, -3.0], [6.0, 3.1, 6.0], pine_hi_uv, rotation=[0, 45, 0], pivot=[0, 16.35, 0]),
        # Punta nevada (Y: 17.7 .. 19.3)
        make_cube([-1.6, 17.7, -1.6], [3.2, 1.6, 3.2], snow_uv),
        # Estrella 3D de 2 cubos cruzados a 45° (Y max ~22.6 <= 23.0)
        make_cube([-1.25, 19.6, -0.6], [2.5, 2.5, 1.2], star_uv),
        make_cube([-1.25, 19.6, -0.6], [2.5, 2.5, 1.2], star_uv, rotation=[0, 0, 45], pivot=[0, 20.85, 0]),
        make_cube([-0.6, 19.6, -1.25], [1.2, 2.5, 2.5], star_uv, rotation=[45, 0, 0], pivot=[0, 20.85, 0]),
        # 12 esferas 3D en relieve repartidas por los 4 niveles
        make_cube([-7.5, 5.3, -2.4], [1.4, 1.4, 1.4], tile_uv_all(0, 2)),
        make_cube([6.1, 5.8, 1.8], [1.4, 1.4, 1.4], tile_uv_all(1, 2)),
        make_cube([-2.0, 5.5, -7.5], [1.4, 1.4, 1.4], tile_uv_all(2, 2)),
        make_cube([2.2, 5.6, 6.1], [1.4, 1.4, 1.4], tile_uv_all(3, 2)),
        make_cube([-6.0, 9.1, 2.8], [1.3, 1.3, 1.3], tile_uv_all(1, 2)),
        make_cube([4.6, 9.4, -3.6], [1.3, 1.3, 1.3], tile_uv_all(0, 2)),
        make_cube([3.0, 9.3, 4.6], [1.3, 1.3, 1.3], tile_uv_all(2, 2)),
        make_cube([-4.2, 9.3, -5.0], [1.3, 1.3, 1.3], tile_uv_all(3, 2)),
        make_cube([-5.1, 12.5, -0.8], [1.2, 1.2, 1.2], tile_uv_all(2, 2)),
        make_cube([3.9, 12.7, 1.2], [1.2, 1.2, 1.2], tile_uv_all(0, 2)),
        make_cube([0.6, 12.5, -5.1], [1.2, 1.2, 1.2], tile_uv_all(1, 2)),
        make_cube([-1.4, 15.6, 2.5], [1.1, 1.1, 1.1], tile_uv_all(0, 2)),
    ]

    write_json(
        os.path.join(RP_MODELS_BLOCKS, "fcx_christmas_tree.geo.json"),
        build_geo("geometry.fcx_christmas_tree", cubes),
    )
    write_json(
        os.path.join(BP_BLOCKS_DIR, "fcx_christmas_tree.json"),
        build_bp_block(
            identifier="fcx:christmas_tree",
            display_name="Árbol de Navidad 3D",
            geometry_id="geometry.fcx_christmas_tree",
            texture_key="fcx_christmas_tree",
            light_emission=10,
            collision_box={"origin": [-6, 0, -6], "size": [12, 16, 12]},
            selection_box={"origin": [-7, 0, -7], "size": [14, 16, 14]},
            seconds_to_destroy=0.4,
            map_color="#1E6B35",
        ),
    )


# =========================================================================
# 2. fcx:christmas_lights — Guirnalda de Luces 3D con arco realista y halo
# =========================================================================

def generate_christmas_lights():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # (0,0) Cable trenzado oscuro con brillos sutiles
    for y in range(16):
        for x in range(16):
            twist = (x + y * 2) % 4
            if twist == 0:
                c = (54, 72, 60, 255)
            elif twist == 1:
                c = (34, 48, 40, 255)
            else:
                c = (20, 30, 26, 255)
            px[x, y] = c

    # (1,0) Casquillo metálico verde oscuro con anillo de latón abajo
    ox = 16
    for y in range(16):
        for x in range(16):
            cx = abs(x - 7.5) / 7.5
            sh = 1.15 - cx * 0.40
            if y >= 13:
                c = shade_rgb((196, 164, 68), sh)
            elif y <= 2:
                c = shade_rgb((18, 42, 26), sh)
            else:
                c = shade_rgb((28, 72, 42), sh)
            px[ox + x, y] = c

    # 5 focos luminosos (núcleo casi blanco + halo saturado)
    paint_glow_bulb_tile(px, 0, 1, (255, 168, 172), (242, 42, 48), (176, 16, 24))    # Rojo
    paint_glow_bulb_tile(px, 1, 1, (255, 246, 174), (254, 206, 52), (206, 138, 16))  # Dorado cálido
    paint_glow_bulb_tile(px, 2, 1, (176, 255, 204), (40, 214, 104), (16, 132, 58))   # Esmeralda
    paint_glow_bulb_tile(px, 3, 1, (194, 246, 255), (68, 206, 255), (24, 118, 198))  # Azul hielo
    paint_glow_bulb_tile(px, 0, 2, (255, 224, 164), (252, 148, 38), (192, 84, 14))   # Ámbar

    img.save(os.path.join(RP_TEX_BLOCKS, "christmas_lights.png"), optimize=True)

    wire_uv = tile_uv_all(0, 0)
    socket_uv = tile_uv_all(1, 0)

    # Montada contra pared Sur (Z ~ 6.2..8.0) con arco catenario colgante
    cubes = [
        # Cable en arco realista de 5 segmentos inclinados
        make_cube([-8.0, 14.3, 7.0], [3.6, 0.7, 0.8], wire_uv, rotation=[0, 0, -22], pivot=[-8.0, 14.6, 7.4]),
        make_cube([-4.8, 13.0, 7.0], [3.4, 0.7, 0.8], wire_uv, rotation=[0, 0, -10], pivot=[-4.8, 13.3, 7.4]),
        make_cube([-1.7, 12.3, 7.0], [3.4, 0.7, 0.8], wire_uv),
        make_cube([1.4, 13.0, 7.0], [3.4, 0.7, 0.8], wire_uv, rotation=[0, 0, 10], pivot=[4.8, 13.3, 7.4]),
        make_cube([4.4, 14.3, 7.0], [3.6, 0.7, 0.8], wire_uv, rotation=[0, 0, 22], pivot=[8.0, 14.6, 7.4]),
    ]

    # 5 focos colgantes siguiendo la curva del arco
    bulbs = [
        (-6.2, 13.5, (0, 1), -6),  # Rojo
        (-3.1, 12.4, (1, 1), -3),  # Dorado cálido
        (0.0, 12.0, (2, 1), 0),    # Esmeralda
        (3.1, 12.4, (3, 1), 3),    # Azul hielo
        (6.2, 13.5, (0, 2), 6),    # Ámbar
    ]
    for bx, by, tile, tilt in bulbs:
        # Casquillo verde oscuro
        cubes.append(
            make_cube([bx - 0.55, by - 1.1, 6.5], [1.1, 1.2, 1.1], socket_uv, rotation=[0, 0, tilt], pivot=[bx, by, 7.05])
        )
        # Cuello de bombilla
        cubes.append(
            make_cube([bx - 0.75, by - 2.0, 6.3], [1.5, 1.0, 1.5], tile_uv_all(*tile), rotation=[0, 0, tilt], pivot=[bx, by, 7.05])
        )
        # Cuerpo principal luminoso
        cubes.append(
            make_cube([bx - 1.0, by - 3.6, 6.05], [2.0, 1.8, 1.9], tile_uv_all(*tile), rotation=[0, 0, tilt], pivot=[bx, by, 7.05])
        )
        # Punta redondeada inferior
        cubes.append(
            make_cube([bx - 0.65, by - 4.1, 6.4], [1.3, 0.6, 1.2], tile_uv_all(*tile), rotation=[0, 0, tilt], pivot=[bx, by, 7.05])
        )

    write_json(
        os.path.join(RP_MODELS_BLOCKS, "fcx_christmas_lights.geo.json"),
        build_geo("geometry.fcx_christmas_lights", cubes),
    )
    write_json(
        os.path.join(BP_BLOCKS_DIR, "fcx_christmas_lights.json"),
        build_bp_block(
            identifier="fcx:christmas_lights",
            display_name="Luces Navideñas 3D",
            geometry_id="geometry.fcx_christmas_lights",
            texture_key="fcx_christmas_lights",
            light_emission=13,
            collision_box=False,
            selection_box={"origin": [-8, 7, 5], "size": [16, 9, 3]},
            seconds_to_destroy=0.2,
            map_color="#F8D246",
        ),
    )


# =========================================================================
# 3. fcx:christmas_wreath — Corona Navideña 3D orgánica con esquinas a 45°
# =========================================================================

def generate_christmas_wreath():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    holly_greens = [
        (16, 60, 26),
        (24, 86, 36),
        (36, 114, 48),
        (56, 142, 64),
    ]

    # (0,0) Hojas de pino/acebo frontal con 4 tonos + sombra en bordes internos
    for y in range(16):
        for x in range(16):
            h = hash_noise(x, y, 101)
            idx = ((x * 2 + y + (h & 3)) >> 1) & 3
            c = holly_greens[idx]
            # Sombra interna en bordes superior/inferior para dar volumen cilíndrico
            if y in (0, 15) or x in (0, 15):
                c = shade_rgb(c, 0.64)
            elif y in (1, 14):
                c = shade_rgb(c, 0.82)
            else:
                c = (*c, 255)
            # Pequeño destello de escarcha ocasional
            if (h % 29) == 0 and 3 <= x <= 12 and 3 <= y <= 12:
                c = blend_rgb(c, (236, 248, 255), 0.55)
            px[x, y] = c

    # (1,0) Hojas laterales/interiores más oscuras (profundidad/AO)
    ox = 16
    for y in range(16):
        for x in range(16):
            h = hash_noise(x, y, 102)
            c = holly_greens[h % 3]
            px[ox + x, y] = shade_rgb(c, 0.68)

    # (2,0) Racimo de bayas rojas brillantes
    paint_bauble_tile(px, 2, 0, (224, 24, 34), (118, 10, 18), (255, 86, 92))

    # (3,0) Tela terciopelo roja del moño con pliegues
    ox = 48
    for y in range(16):
        for x in range(16):
            fold = math.sin((x * 0.7 + y * 0.45)) * 0.16
            base = (198, 26, 36)
            sh = 1.0 + fold
            if y <= 1 or y >= 14:
                sh *= 0.72
            px[ox + x, y] = shade_rgb(base, sh)

    # (0,1) Nudo/ribete dorado con relieve
    ox, oy = 0, 16
    for y in range(16):
        for x in range(16):
            d = abs(x - 7.5) / 7.5
            sh = 1.12 - d * 0.32
            if y in (0, 15):
                sh *= 0.72
            px[ox + x, oy + y] = shade_rgb((244, 198, 52), sh)

    # (1,1) Cinta colgante roja con filo dorado
    ox, oy = 16, 16
    for y in range(16):
        for x in range(16):
            if x in (1, 2, 13, 14):
                px[ox + x, oy + y] = (242, 196, 52, 255)
            elif x in (0, 15):
                px[ox + x, oy + y] = (146, 18, 26, 255)
            else:
                sh = 1.05 - (y / 16.0) * 0.25
                px[ox + x, oy + y] = shade_rgb((204, 28, 38), sh)

    img.save(os.path.join(RP_TEX_BLOCKS, "christmas_wreath.png"), optimize=True)

    leaf_uv = {
        "north": face_uv(0, 0),
        "south": face_uv(1, 0),
        "east": face_uv(1, 0),
        "west": face_uv(1, 0),
        "up": face_uv(0, 0),
        "down": face_uv(1, 0),
    }
    berry_uv = tile_uv_all(2, 0)
    bow_uv = tile_uv_all(3, 0)
    gold_uv = tile_uv_all(0, 1)
    ribbon_uv = tile_uv_all(1, 1)

    # Corona orgánica de 8 segmentos (4 cardinales + 4 diagonales rotados 45° en Z)
    cubes = [
        # 4 segmentos cardinales gruesos
        make_cube([-3.4, 12.6, 5.4], [6.8, 2.8, 2.6], leaf_uv),   # Top
        make_cube([-3.4, 2.2, 5.4], [6.8, 2.8, 2.6], leaf_uv),    # Bottom
        make_cube([-6.6, 5.4, 5.4], [2.8, 6.8, 2.6], leaf_uv),    # Left
        make_cube([3.8, 5.4, 5.4], [2.8, 6.8, 2.6], leaf_uv),     # Right
        # 4 segmentos diagonales rotados 45° alrededor de Z (suavizan el aro)
        make_cube([-5.8, 10.6, 5.5], [3.6, 2.6, 2.4], leaf_uv, rotation=[0, 0, 45], pivot=[-4.0, 11.9, 6.7]),
        make_cube([2.2, 10.6, 5.5], [3.6, 2.6, 2.4], leaf_uv, rotation=[0, 0, -45], pivot=[4.0, 11.9, 6.7]),
        make_cube([-5.8, 4.4, 5.5], [3.6, 2.6, 2.4], leaf_uv, rotation=[0, 0, -45], pivot=[-4.0, 5.7, 6.7]),
        make_cube([2.2, 4.4, 5.5], [3.6, 2.6, 2.4], leaf_uv, rotation=[0, 0, 45], pivot=[4.0, 5.7, 6.7]),
        # 8 bayas rojas en relieve
        make_cube([-2.4, 13.6, 4.7], [1.1, 1.1, 1.0], berry_uv),
        make_cube([1.6, 13.4, 4.7], [1.1, 1.1, 1.0], berry_uv),
        make_cube([-5.0, 11.4, 4.7], [1.1, 1.1, 1.0], berry_uv),
        make_cube([4.0, 11.4, 4.7], [1.1, 1.1, 1.0], berry_uv),
        make_cube([-6.0, 7.6, 4.7], [1.1, 1.1, 1.0], berry_uv),
        make_cube([4.9, 7.6, 4.7], [1.1, 1.1, 1.0], berry_uv),
        make_cube([-4.6, 4.6, 4.7], [1.1, 1.1, 1.0], berry_uv),
        make_cube([3.5, 4.6, 4.7], [1.1, 1.1, 1.0], berry_uv),
        # Moño 3D inferior con nudo dorado, 2 lazos inclinados y 2 cintas colgantes
        make_cube([-1.2, 2.3, 4.4], [2.4, 2.2, 1.6], gold_uv),
        make_cube([-4.2, 2.5, 4.6], [3.2, 2.2, 1.4], bow_uv, rotation=[0, 0, 16], pivot=[-1.1, 3.4, 5.3]),
        make_cube([1.0, 2.5, 4.6], [3.2, 2.2, 1.4], bow_uv, rotation=[0, 0, -16], pivot=[1.1, 3.4, 5.3]),
        make_cube([-2.5, 0.2, 4.8], [1.5, 2.6, 1.0], ribbon_uv, rotation=[0, 0, -12], pivot=[-1.7, 2.4, 5.3]),
        make_cube([1.0, 0.2, 4.8], [1.5, 2.6, 1.0], ribbon_uv, rotation=[0, 0, 12], pivot=[1.7, 2.4, 5.3]),
    ]

    write_json(
        os.path.join(RP_MODELS_BLOCKS, "fcx_christmas_wreath.geo.json"),
        build_geo("geometry.fcx_christmas_wreath", cubes),
    )
    write_json(
        os.path.join(BP_BLOCKS_DIR, "fcx_christmas_wreath.json"),
        build_bp_block(
            identifier="fcx:christmas_wreath",
            display_name="Corona Navideña 3D",
            geometry_id="geometry.fcx_christmas_wreath",
            texture_key="fcx_christmas_wreath",
            light_emission=4,
            collision_box=False,
            selection_box={"origin": [-7, 0, 4], "size": [14, 16, 4]},
            seconds_to_destroy=0.25,
            map_color="#236E38",
        ),
    )


# =========================================================================
# 4. fcx:christmas_stocking — Bota Navideña 3D con patrón tejido Fair-Isle
# =========================================================================

def generate_christmas_stocking():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # Patrón nórdico / Fair-Isle 16x16 (copos + rombos blancos y dorados sobre lana roja)
    # 0 = lana roja, 1 = blanco nieve, 2 = dorado, 3 = verde pino
    fair_isle = [
        "0000000000000000",  # y=0 (sombra proyectada del puño)
        "0000000000000000",  # y=1 (sombra proyectada del puño)
        "2222222222222222",  # y=2 borde dorado
        "0100010001000100",  # y=3 zig-zag blanco
        "1010101010101010",  # y=4 rombos blancos
        "0102010201020102",  # y=5 rombos con centro dorado
        "1010101010101010",  # y=6
        "3333333333333333",  # y=7 franja verde
        "0010000100001000",  # y=8 copos de nieve
        "0111001110011100",  # y=9 copos de nieve
        "0010000100001000",  # y=10 copos de nieve
        "3333333333333333",  # y=11 franja verde
        "0000000000000000",  # y=12 lana roja
        "2020202020202020",  # y=13 puntada dorada
        "0000000000000000",  # y=14 lana roja
        "0000000000000000",  # y=15 sombra inferior
    ]

    # (0,0) Frente/dorso tejido Fair-Isle + sombra proyectada del puño arriba
    for y in range(16):
        for x in range(16):
            ch = fair_isle[y][x]
            stitch = 1.06 if ((x + y) % 2 == 0) else 0.93
            cx = abs(x - 7.5) / 7.5
            vol = 1.04 - cx * 0.22
            if ch == "1":
                base = (244, 248, 255)
            elif ch == "2":
                base = (246, 204, 58)
            elif ch == "3":
                base = (28, 118, 48)
            else:
                base = (196, 28, 38)
            sh = stitch * vol
            # Sombra proyectada por el puño mullido en filas 0..2
            if y == 0:
                sh *= 0.50
            elif y == 1:
                sh *= 0.68
            elif y == 2:
                sh *= 0.85
            elif y == 15:
                sh *= 0.78
            px[x, y] = shade_rgb(base, sh)

    # (1,0) Lateral de lana roja con bandas doradas/verdes coordinadas
    ox = 16
    for y in range(16):
        for x in range(16):
            stitch = 1.05 if ((x + y) % 2 == 0) else 0.92
            if y in (2, 13):
                base = (242, 198, 52)
            elif y in (7, 11):
                base = (26, 112, 44)
            else:
                base = (182, 24, 34)
            sh = stitch * (0.58 if y <= 1 else 0.94)
            px[ox + x, y] = shade_rgb(base, sh)

    # (2,0) Puño blanco mullido con pliegues azulados y sombra inferior
    ox = 32
    for y in range(16):
        for x in range(16):
            h = hash_noise(x, y, 201)
            tuft = ((x * 2 + y) % 4 == 0) or ((h % 5) == 0)
            if y >= 14:
                c = (184, 200, 220, 255)
            elif y == 13:
                c = (212, 224, 238, 255)
            elif tuft:
                c = (232, 240, 250, 255)
            else:
                c = (252, 254, 255, 255)
            px[ox + x, y] = c

    # (3,0) Talón y puntera en rojo borgoña oscuro con costura crema
    ox = 48
    for y in range(16):
        for x in range(16):
            stitch = 1.05 if ((x + y) % 2 == 0) else 0.92
            if x == 1 and (y % 2 == 0):
                px[ox + x, y] = (238, 228, 204, 255)  # Costura decorativa
            else:
                px[ox + x, y] = shade_rgb((146, 18, 28), stitch)

    # (0,1) Presilla/cascabel dorado
    ox, oy = 0, 16
    for y in range(16):
        for x in range(16):
            sh = 1.12 - abs(x - 7.5) / 14.0
            px[ox + x, oy + y] = shade_rgb((244, 198, 52), sh)

    img.save(os.path.join(RP_TEX_BLOCKS, "christmas_stocking.png"), optimize=True)

    knit_uv = {
        "north": face_uv(0, 0),
        "south": face_uv(0, 0),
        "east": face_uv(1, 0),
        "west": face_uv(1, 0),
        "up": face_uv(1, 0),
        "down": face_uv(1, 0),
    }
    cuff_uv = tile_uv_all(2, 0)
    patch_uv = tile_uv_all(3, 0)
    gold_uv = tile_uv_all(0, 1)

    cubes = [
        # Presilla pequeña superior para colgar
        make_cube([-0.6, 13.6, 6.4], [1.2, 2.0, 1.2], gold_uv),
        # Puño blanco abultado sobresaliendo alrededor
        make_cube([-3.4, 10.6, 4.4], [6.8, 3.2, 3.6], cuff_uv),
        # Pierna ligeramente inclinada (-7° en Z) con patrón Fair-Isle
        make_cube([-2.5, 4.2, 5.0], [5.0, 6.6, 2.9], knit_uv, rotation=[0, 0, -7], pivot=[0.0, 10.6, 6.45]),
        # Talón redondeado en rojo oscuro con costura
        make_cube([-2.8, 2.1, 4.9], [3.0, 2.7, 3.0], patch_uv),
        # Pie apuntando hacia la derecha (+X)
        make_cube([-0.2, 1.8, 5.0], [4.4, 3.2, 2.9], knit_uv),
        # Punta ligeramente levantada (+12° en Z) en rojo oscuro
        make_cube([3.5, 2.1, 5.0], [2.2, 2.9, 2.8], patch_uv, rotation=[0, 0, 12], pivot=[3.6, 3.2, 6.4]),
        # Pequeño cascabel dorado colgando del puño
        make_cube([-3.9, 9.5, 5.4], [1.2, 1.2, 1.2], gold_uv),
    ]

    write_json(
        os.path.join(RP_MODELS_BLOCKS, "fcx_christmas_stocking.geo.json"),
        build_geo("geometry.fcx_christmas_stocking", cubes),
    )
    write_json(
        os.path.join(BP_BLOCKS_DIR, "fcx_christmas_stocking.json"),
        build_bp_block(
            identifier="fcx:christmas_stocking",
            display_name="Bota Navideña 3D",
            geometry_id="geometry.fcx_christmas_stocking",
            texture_key="fcx_christmas_stocking",
            light_emission=0,
            collision_box=False,
            selection_box={"origin": [-4, 1, 4], "size": [10, 15, 4]},
            seconds_to_destroy=0.25,
            map_color="#CE1E26",
        ),
    )


# =========================================================================
# 5. fcx:gift_decor_block — Caja de Regalo 3D con cintas en relieve y etiqueta
# =========================================================================

def generate_gift_decor_block():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # (0,0) Cuerpo de la caja: papel rojo con trama diagonal + AO fuerte bajo la tapa + sombra base
    for y in range(16):
        for x in range(16):
            diag = 1.06 if ((x + y) % 4 == 0) else (0.94 if ((x + y) % 4 == 2) else 1.0)
            sh = diag
            if y == 0:
                sh *= 0.45   # Fuerte sombra de contacto bajo la tapa
            elif y == 1:
                sh *= 0.65
            elif y == 2:
                sh *= 0.84
            elif y == 15:
                sh *= 0.78
            if x in (0, 15):
                sh *= 0.88
            px[x, y] = shade_rgb((204, 26, 36), sh)

    # (1,0) Tapa superior: papel rojo con brillo diagonal sutil
    ox = 16
    for y in range(16):
        for x in range(16):
            diag = 1.08 if ((x + y) % 4 == 0) else 0.98
            if x in (0, 15) or y in (0, 15):
                diag *= 0.86
            px[ox + x, y] = shade_rgb((216, 32, 42), diag)

    # (2,0) Borde lateral de la tapa: brillo superior + bisel oscuro inferior
    ox = 32
    for y in range(16):
        for x in range(16):
            diag = 1.05 if ((x + y) % 4 == 0) else 0.97
            if y <= 1:
                diag *= 1.12
            elif y >= 14:
                diag *= 0.68
            px[ox + x, y] = shade_rgb((212, 30, 40), diag)

    # (3,0) Cinta dorada en relieve: borde bronce oscuro + centro brillante
    ox = 48
    for y in range(16):
        for x in range(16):
            if x in (0, 1, 14, 15):
                px[ox + x, y] = (176, 122, 18, 255)
            elif 6 <= x <= 9:
                px[ox + x, y] = (255, 236, 126, 255)
            else:
                px[ox + x, y] = (244, 196, 48, 255)

    # (0,1) Lazo dorado del moño (con pliegue sombreado interior)
    ox, oy = 0, 16
    for y in range(16):
        for x in range(16):
            d = abs(y - 7.5) / 7.5
            sh = 1.14 - d * 0.36
            if x in (0, 15):
                sh *= 0.72
            px[ox + x, oy + y] = shade_rgb((248, 202, 54), sh)

    # (1,1) Etiqueta de regalo crema con marco rojo y texto simulado en píxeles
    ox, oy = 16, 16
    for y in range(16):
        for x in range(16):
            if x in (0, 15) or y in (0, 15):
                px[ox + x, oy + y] = (188, 34, 42, 255)
            elif x in (1, 14) or y in (1, 14):
                px[ox + x, oy + y] = (242, 232, 204, 255)
            else:
                px[ox + x, oy + y] = (252, 246, 226, 255)
    # Ojillo dorado de la etiqueta
    px[ox + 3, oy + 3] = (176, 122, 24, 255)
    # Líneas simuladas de texto manuscrito ("De: Santa")
    for lx in range(6, 13):
        if lx % 3 != 0:
            px[ox + lx, oy + 5] = (92, 62, 48, 255)
    for lx in range(3, 13):
        if lx != 8:
            px[ox + lx, oy + 9] = (168, 36, 42, 255)
    for lx in range(4, 11):
        px[ox + lx, oy + 12] = (92, 62, 48, 255)

    img.save(os.path.join(RP_TEX_BLOCKS, "gift_decor_block.png"), optimize=True)

    body_uv = tile_uv_sides((0, 0), (1, 0), (0, 0))
    lid_uv = tile_uv_sides((2, 0), (1, 0), (0, 0))
    ribbon_uv = tile_uv_all(3, 0)
    bow_uv = tile_uv_all(0, 1)
    tag_uv = tile_uv_all(1, 1)

    cubes = [
        # Caja base 11x9x11
        make_cube([-5.5, 0.0, -5.5], [11.0, 9.0, 11.0], body_uv),
        # Tapa sobresaliendo 12.5x3x12.5
        make_cube([-6.25, 8.8, -6.25], [12.5, 3.0, 12.5], lid_uv),
        # Cintas doradas en relieve (+0.3 sobre cuerpo y tapa)
        make_cube([-1.3, 0.0, -5.8], [2.6, 8.9, 11.6], ribbon_uv),
        make_cube([-5.8, 0.0, -1.3], [11.6, 8.9, 2.6], ribbon_uv),
        make_cube([-1.4, 8.8, -6.55], [2.8, 3.25, 13.1], ribbon_uv),
        make_cube([-6.55, 8.8, -1.4], [13.1, 3.25, 2.8], ribbon_uv),
        # Moño 3D de 4 lazos curvados + nudo central (Y max ~15.4)
        make_cube([-1.5, 12.0, -1.5], [3.0, 2.2, 3.0], bow_uv),
        make_cube([-4.9, 12.4, -1.3], [3.7, 2.4, 2.6], bow_uv, rotation=[0, 0, 20], pivot=[-1.2, 13.0, 0.0]),
        make_cube([1.2, 12.4, -1.3], [3.7, 2.4, 2.6], bow_uv, rotation=[0, 0, -20], pivot=[1.2, 13.0, 0.0]),
        make_cube([-1.3, 12.4, -4.9], [2.6, 2.4, 3.7], bow_uv, rotation=[-20, 0, 0], pivot=[0.0, 13.0, -1.2]),
        make_cube([-1.3, 12.4, 1.2], [2.6, 2.4, 3.7], bow_uv, rotation=[20, 0, 0], pivot=[0.0, 13.0, 1.2]),
        # Pequeña etiqueta de regalo inclinada en la esquina frontal-derecha de la tapa
        make_cube([2.0, 11.9, -5.2], [3.4, 0.45, 2.4], tag_uv, rotation=[6, -24, 4], pivot=[3.7, 12.1, -4.0]),
    ]

    write_json(
        os.path.join(RP_MODELS_BLOCKS, "fcx_gift_decor_block.geo.json"),
        build_geo("geometry.fcx_gift_decor_block", cubes),
    )
    write_json(
        os.path.join(BP_BLOCKS_DIR, "fcx_gift_decor_block.json"),
        build_bp_block(
            identifier="fcx:gift_decor_block",
            display_name="Regalo Decorativo 3D",
            geometry_id="geometry.fcx_gift_decor_block",
            texture_key="fcx_gift_decor_block",
            light_emission=2,
            collision_box={"origin": [-6.5, 0, -6.5], "size": [13, 13, 13]},
            selection_box={"origin": [-6.5, 0, -6.5], "size": [13, 15, 13]},
            seconds_to_destroy=0.35,
            map_color="#CC1C26",
        ),
    )


def write_rp_registries():
    terrain_texture = {
        "resource_pack_name": "christmas_event_rp",
        "texture_name": "atlas.terrain",
        "padding": 8,
        "num_mip_levels": 4,
        "texture_data": {
            "fcx_christmas_tree": {"textures": ["textures/blocks/fcx/christmas_tree"]},
            "fcx_christmas_lights": {"textures": ["textures/blocks/fcx/christmas_lights"]},
            "fcx_christmas_wreath": {"textures": ["textures/blocks/fcx/christmas_wreath"]},
            "fcx_christmas_stocking": {"textures": ["textures/blocks/fcx/christmas_stocking"]},
            "fcx_gift_decor_block": {"textures": ["textures/blocks/fcx/gift_decor_block"]},
        },
    }
    write_json(os.path.join(RP_DIR, "textures", "terrain_texture.json"), terrain_texture)

    blocks_json = {
        "format_version": [1, 1, 0],
        "fcx:christmas_tree": {"sound": "wood"},
        "fcx:christmas_lights": {"sound": "glass"},
        "fcx:christmas_wreath": {"sound": "grass"},
        "fcx:christmas_stocking": {"sound": "cloth"},
        "fcx:gift_decor_block": {"sound": "cloth"},
    }
    write_json(os.path.join(RP_DIR, "blocks.json"), blocks_json)


# =========================================================================
# MINI-RENDERIZADOR 3D ISOMÉTRICO (PILLOW PURO, UV REAL + PAINTER'S)
# =========================================================================

def _rotate_xyz(pt, rot, piv):
    if not rot or rot == [0, 0, 0]:
        return pt
    px0, py0, pz0 = piv if piv else (0.0, 0.0, 0.0)
    x, y, z = pt[0] - px0, pt[1] - py0, pt[2] - pz0
    rx, ry, rz = [math.radians(a) for a in rot]
    # Bedrock rotation order: X, then Y, then Z
    cx, sx = math.cos(rx), math.sin(rx)
    y, z = y * cx - z * sx, y * sx + z * cx
    cy, sy = math.cos(ry), math.sin(ry)
    x, z = x * cy + z * sy, -x * sy + z * cy
    cz, sz = math.cos(rz), math.sin(rz)
    x, y = x * cz - y * sz, x * sz + y * cz
    return (x + px0, y + py0, z + pz0)


def _cam_project(pt, yaw_deg, pitch_deg, scale, cx, cy, center):
    x, y, z = pt[0] - center[0], pt[1] - center[1], pt[2] - center[2]
    yr = math.radians(yaw_deg)
    pr = math.radians(pitch_deg)
    # Yaw around Y
    x1 = x * math.cos(yr) + z * math.sin(yr)
    z1 = -x * math.sin(yr) + z * math.cos(yr)
    # Pitch around X (pitch > 0 looks down from above onto the +Y top face)
    y2 = y * math.cos(pr) + z1 * math.sin(pr)
    z2 = -y * math.sin(pr) + z1 * math.cos(pr)
    sx = cx + x1 * scale
    sy = cy - y2 * scale
    return (sx, sy, z2)


def _rasterize_textured_tri(dst_px, w, h, v0, v1, v2, tex_px, tw, th, light_mul):
    """Rasteriza triángulo con mapeo UV nearest-neighbor y sombreado direccional."""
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
    inv_denom = 1.0 / denom

    for py in range(min_y, max_y + 1):
        cy = py + 0.5
        for px in range(min_x, max_x + 1):
            cx = px + 0.5
            w0 = ((y1 - y2) * (cx - x2) + (x2 - x1) * (cy - y2)) * inv_denom
            if w0 < -1e-4:
                continue
            w1 = ((y2 - y0) * (cx - x2) + (x0 - x2) * (cy - y2)) * inv_denom
            if w1 < -1e-4:
                continue
            w2 = 1.0 - w0 - w1
            if w2 < -1e-4:
                continue
            u = w0 * u0 + w1 * u1 + w2 * u2
            v = w0 * vv0 + w1 * vv1 + w2 * vv2
            tu = max(0, min(tw - 1, int(u)))
            tv = max(0, min(th - 1, int(v)))
            r, g, b, a = tex_px[tu, tv]
            if a < 128:
                continue
            dst_px[px, py] = (
                clamp(r * light_mul),
                clamp(g * light_mul),
                clamp(b * light_mul),
                255,
            )


def render_block_iso(geo_path, tex_path, size=240, yaw_deg=-34.0, pitch_deg=24.0):
    geo_data = json.load(open(geo_path, "r", encoding="utf-8"))
    tex = Image.open(tex_path).convert("RGBA")
    tw, th = tex.size
    tex_px = tex.load()

    geo = geo_data["minecraft:geometry"][0]
    cubes = []
    for bone in geo.get("bones", []):
        cubes.extend(bone.get("cubes", []))

    # Calcular centro Y y escala automática para llenar bien el viewport
    all_pts = []
    for c in cubes:
        ox, oy, oz = c["origin"]
        sx, sy, sz = c["size"]
        rot, piv = c.get("rotation"), c.get("pivot")
        for dx in (0, sx):
            for dy in (0, sy):
                for dz in (0, sz):
                    all_pts.append(_rotate_xyz((ox + dx, oy + dy, oz + dz), rot, piv))

    min_x, max_x = min(p[0] for p in all_pts), max(p[0] for p in all_pts)
    min_y, max_y = min(p[1] for p in all_pts), max(p[1] for p in all_pts)
    min_z, max_z = min(p[2] for p in all_pts), max(p[2] for p in all_pts)
    center = ((min_x + max_x) * 0.5, (min_y + max_y) * 0.5, (min_z + max_z) * 0.5)
    span = max(max_x - min_x, max_y - min_y, max_z - min_z, 12.0)
    scale = (size * 0.68) / span

    # Caras de un cubo (ordenadas CCW mirando desde afuera para back-face culling)
    # En sistema Bedrock: +X derecha, +Y arriba, +Z sur, -Z norte (frente)
    face_defs = [
        ("north", (0, 3, 2, 1), 0.96),  # z = oz (-Z frente)
        ("south", (4, 5, 6, 7), 0.78),  # z = oz+sz (+Z atrás)
        ("west",  (4, 7, 3, 0), 0.84),  # x = ox (-X izq)
        ("east",  (1, 2, 6, 5), 0.90),  # x = ox+sx (+X der)
        ("up",    (3, 7, 6, 2), 1.06),  # y = oy+sy (+Y arriba)
        ("down",  (4, 0, 1, 5), 0.62),  # y = oy (-Y abajo)
    ]

    quads = []
    for c in cubes:
        ox, oy, oz = c["origin"]
        sx, sy, sz = c["size"]
        rot, piv = c.get("rotation"), c.get("pivot")
        corners = [
            (ox,      oy,      oz),       # 0
            (ox + sx, oy,      oz),       # 1
            (ox + sx, oy + sy, oz),       # 2
            (ox,      oy + sy, oz),       # 3
            (ox,      oy,      oz + sz),  # 4
            (ox + sx, oy,      oz + sz),  # 5
            (ox + sx, oy + sy, oz + sz),  # 6
            (ox,      oy + sy, oz + sz),  # 7
        ]
        world_c = [_rotate_xyz(p, rot, piv) for p in corners]
        proj_c = [_cam_project(p, yaw_deg, pitch_deg, scale, size * 0.5, size * 0.52, center) for p in world_c]
        uv_map = c.get("uv", {})

        for fname, idxs, light_mul in face_defs:
            p0, p1, p2, p3 = [proj_c[i] for i in idxs]
            # Producto cruzado 2D en pantalla (con Y hacia abajo) para culling de caras traseras
            e1x, e1y = p1[0] - p0[0], p1[1] - p0[1]
            e2x, e2y = p2[0] - p0[0], p2[1] - p0[1]
            cross = e1x * e2y - e1y * e2x
            if cross <= 0:
                continue

            fuv = uv_map.get(fname, {"uv": [0, 0], "uv_size": [16, 16]})
            u0, v0 = fuv["uv"]
            us, vs = fuv["uv_size"]
            # Esquinas UV correspondientes a (bottom-left, top-left, top-right, bottom-right) según orientación
            if fname in ("north", "south", "west", "east"):
                uvs = [(u0, v0 + vs), (u0, v0), (u0 + us, v0), (u0 + us, v0 + vs)]
                if fname == "south":
                    uvs = [(u0 + us, v0 + vs), (u0, v0 + vs), (u0, v0), (u0 + us, v0)]
                elif fname == "east":
                    uvs = [(u0, v0 + vs), (u0, v0), (u0 + us, v0), (u0 + us, v0 + vs)]
            else:
                uvs = [(u0, v0), (u0, v0 + vs), (u0 + us, v0 + vs), (u0 + us, v0)]

            avg_z = (p0[2] + p1[2] + p2[2] + p3[2]) * 0.25
            quads.append((avg_z, p0, p1, p2, p3, uvs, light_mul))

    # Painter's algorithm: más lejano (+Z en cámara) primero, más cercano (-Z) al final
    quads.sort(key=lambda q: q[0], reverse=True)

    out = Image.new("RGBA", (size, size), (28, 34, 48, 255))
    dst_px = out.load()

    for _, p0, p1, p2, p3, uvs, light_mul in quads:
        v0 = (p0[0], p0[1], uvs[0][0], uvs[0][1])
        v1 = (p1[0], p1[1], uvs[1][0], uvs[1][1])
        v2 = (p2[0], p2[1], uvs[2][0], uvs[2][1])
        v3 = (p3[0], p3[1], uvs[3][0], uvs[3][1])
        _rasterize_textured_tri(dst_px, size, size, v0, v1, v2, tex_px, tw, th, light_mul)
        _rasterize_textured_tri(dst_px, size, size, v0, v2, v3, tex_px, tw, th, light_mul)

    return out


def generate_3d_preview_sheet():
    blocks = [
        ("fcx_christmas_tree", "christmas_tree.png", "fcx:christmas_tree", -34.0, 22.0),
        ("fcx_christmas_lights", "christmas_lights.png", "fcx:christmas_lights", -26.0, 14.0),
        ("fcx_christmas_wreath", "christmas_wreath.png", "fcx:christmas_wreath", -24.0, 12.0),
        ("fcx_christmas_stocking", "christmas_stocking.png", "fcx:christmas_stocking", -28.0, 14.0),
        ("fcx_gift_decor_block", "gift_decor_block.png", "fcx:gift_decor_block", -36.0, 24.0),
    ]

    cell_w = 248
    sheet_w = 24 + len(blocks) * cell_w + 16
    sheet_h = 460
    canvas = Image.new("RGBA", (sheet_w, sheet_h), (18, 22, 32, 255))
    draw = ImageDraw.Draw(canvas)
    draw.text(
        (24, 14),
        "FCX Navidad - Fase 6A-Polish: Render 3D Isometrico (Geo + UV real) y Atlas 64x64",
        fill=(244, 248, 255, 255),
    )

    for idx, (geo_stem, tex_file, label, yaw, pitch) in enumerate(blocks):
        geo_path = os.path.join(RP_MODELS_BLOCKS, f"{geo_stem}.geo.json")
        tex_path = os.path.join(RP_TEX_BLOCKS, tex_file)
        iso_img = render_block_iso(geo_path, tex_path, size=232, yaw_deg=yaw, pitch_deg=pitch)
        atlas_img = Image.open(tex_path).convert("RGBA").resize((128, 128), Image.Resampling.NEAREST)

        x = 24 + idx * cell_w
        y_iso = 44
        draw.rectangle([x - 2, y_iso - 2, x + 234, y_iso + 234], outline=(76, 94, 126, 255), fill=(28, 34, 48, 255))
        canvas.paste(iso_img, (x, y_iso), iso_img)
        draw.text((x + 4, y_iso + 240), label, fill=(238, 244, 255, 255))

        # Atlas 64x64 escalado 2x debajo
        y_atlas = y_iso + 266
        ax = x + 52
        draw.rectangle([ax - 2, y_atlas - 2, ax + 130, y_atlas + 130], outline=(68, 82, 108, 255), fill=(24, 28, 40, 255))
        canvas.paste(atlas_img, (ax, y_atlas), atlas_img)
        draw.text((ax + 24, y_atlas + 134), "Atlas 64x64", fill=(168, 184, 210, 255))

    out_path = os.path.join(DOCS_DIR, "christmas_decor_3d_render.png")
    canvas.save(out_path, format="PNG", optimize=True)
    return out_path


def main():
    generate_christmas_tree()
    generate_christmas_lights()
    generate_christmas_wreath()
    generate_christmas_stocking()
    generate_gift_decor_block()
    write_rp_registries()
    preview_path = generate_3d_preview_sheet()
    print("[OK] Fase 6A-Polish: 5 bloques decorativos 3D actualizados (BP + RP).")
    print(f"[OK] Preview 3D isométrico generado: {os.path.relpath(preview_path, ROOT)}")


if __name__ == "__main__":
    main()
