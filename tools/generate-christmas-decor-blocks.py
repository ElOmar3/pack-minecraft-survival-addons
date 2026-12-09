#!/usr/bin/env python3
"""
Generador reproducible de los 5 bloques decorativos 3D navideños (Fase 6A)
para resource_packs/christmas_event_rp y behavior_packs/christmas_event_addon.

- Cero toggles experimentales (format_version 1.21.50 en BP, 1.12.0 en geo).
- Todos los cubos dentro de [-15..15] (X/Z) y [0..30] (Y) (límite 30x30x30).
- Todos los collision_box / selection_box dentro de [-8..8, 0..16, -8..8].
- Texturas pixel-art 64x64 con UVs por cara estrictamente dentro de [0..64].
"""

import json
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RP_DIR = os.path.join(ROOT, "resource_packs", "christmas_event_rp")
BP_DIR = os.path.join(ROOT, "behavior_packs", "christmas_event_addon")

RP_MODELS_BLOCKS = os.path.join(RP_DIR, "models", "blocks")
RP_TEX_BLOCKS = os.path.join(RP_DIR, "textures", "blocks", "fcx")
BP_BLOCKS_DIR = os.path.join(BP_DIR, "blocks")

for d in (RP_MODELS_BLOCKS, RP_TEX_BLOCKS, BP_BLOCKS_DIR):
    os.makedirs(d, exist_ok=True)


# =========================================================================
# HELPERS DE TEXTURA PIXEL-ART (64x64, GRILLA 4x4 DE TILES 16x16)
# =========================================================================

def tile_uv(col, row, inset=0):
    """Devuelve dict per-face UV apuntando al tile (col, row) de 16x16 en atlas 64x64."""
    u = col * 16 + inset
    v = row * 16 + inset
    s = 16 - inset * 2
    face = {"uv": [u, v], "uv_size": [s, s]}
    return {
        "north": dict(face),
        "south": dict(face),
        "east": dict(face),
        "west": dict(face),
        "up": dict(face),
        "down": dict(face),
    }


def make_cube(origin, size, col, row, rotation=None, pivot=None, custom_uv=None):
    cube = {
        "origin": [round(float(v), 3) for v in origin],
        "size": [round(float(v), 3) for v in size],
        "uv": custom_uv if custom_uv is not None else tile_uv(col, row),
    }
    if rotation is not None:
        cube["rotation"] = [round(float(v), 3) for v in rotation]
    if pivot is not None:
        cube["pivot"] = [round(float(v), 3) for v in pivot]
    return cube


def fill_tile(img, col, row, base_rgba, pattern=None, seed=0):
    """Pinta un tile 16x16 con textura pixel-art determinista."""
    ox, oy = col * 16, row * 16
    px = img.load()
    r0, g0, b0, a0 = base_rgba
    for y in range(16):
        for x in range(16):
            h = ((x * 37 + y * 91 + seed * 17) ^ (x * 13 - y * 7)) & 255
            delta = ((h % 19) - 9)
            r = max(0, min(255, r0 + delta))
            g = max(0, min(255, g0 + delta))
            b = max(0, min(255, b0 + delta))
            px[ox + x, oy + y] = (r, g, b, a0)

    if pattern == "pine_snow":
        # Agujas de pino verde oscuro/medio con puntas nevadas en bordes
        for y in range(16):
            for x in range(16):
                if (x + y * 2) % 5 == 0:
                    px[ox + x, oy + y] = (18, 66, 30, 255)
                elif (x * 3 + y) % 7 == 0:
                    px[ox + x, oy + y] = (46, 118, 56, 255)
                if y <= 2 or (y == 3 and (x % 2 == 0)):
                    c = 238 + ((x * 7 + y * 3) % 17)
                    px[ox + x, oy + y] = (min(255, c), min(255, c + 2), 255, 255)
    elif pattern == "pine_leaf":
        for y in range(16):
            for x in range(16):
                if (x + y * 3) % 4 == 0:
                    px[ox + x, oy + y] = (20, 74, 34, 255)
                elif (x * 2 + y) % 5 == 0:
                    px[ox + x, oy + y] = (48, 126, 58, 255)
    elif pattern == "bark":
        for y in range(16):
            for x in range(16):
                if x % 3 == 0:
                    px[ox + x, oy + y] = (72, 46, 26, 255)
                elif (x + y) % 4 == 0:
                    px[ox + x, oy + y] = (108, 72, 42, 255)
    elif pattern == "pot":
        # Maceta terracota/roja con franja dorada
        for y in range(16):
            for x in range(16):
                if y in (2, 3):
                    px[ox + x, oy + y] = (240, 198, 62, 255)
                elif y in (1, 4):
                    px[ox + x, oy + y] = (124, 32, 24, 255)
    elif pattern == "gold_glow":
        for y in range(16):
            for x in range(16):
                dist = abs(x - 7.5) + abs(y - 7.5)
                if dist < 4:
                    px[ox + x, oy + y] = (255, 248, 170, 255)
                elif dist < 8:
                    px[ox + x, oy + y] = (252, 212, 68, 255)
                else:
                    px[ox + x, oy + y] = (218, 158, 28, 255)
    elif pattern == "bulb":
        # Brillo especular pixel-art para focos y esferas
        for y in range(16):
            for x in range(16):
                if 3 <= x <= 6 and 3 <= y <= 6:
                    px[ox + x, oy + y] = (
                        min(255, r0 + 85),
                        min(255, g0 + 85),
                        min(255, b0 + 85),
                        255,
                    )
                elif x in (0, 15) or y in (0, 15):
                    px[ox + x, oy + y] = (
                        max(0, r0 - 45),
                        max(0, g0 - 45),
                        max(0, b0 - 45),
                        255,
                    )
    elif pattern == "fluffy_white":
        for y in range(16):
            for x in range(16):
                if (x + y) % 3 == 0:
                    px[ox + x, oy + y] = (224, 232, 242, 255)
                elif (x * 5 + y * 3) % 7 == 0:
                    px[ox + x, oy + y] = (255, 255, 255, 255)
    elif pattern == "gift_wrap":
        # Caja roja con cinta dorada en cruz centrada
        for y in range(16):
            for x in range(16):
                if 6 <= x <= 9 or 6 <= y <= 9:
                    if x in (6, 9) or y in (6, 9):
                        px[ox + x, oy + y] = (212, 158, 26, 255)
                    else:
                        px[ox + x, oy + y] = (252, 214, 68, 255)
                elif (x + y) % 6 == 0:
                    px[ox + x, oy + y] = (176, 24, 34, 255)
    elif pattern == "gift_side":
        # Lado de caja roja con cinta vertical dorada
        for y in range(16):
            for x in range(16):
                if 6 <= x <= 9:
                    if x in (6, 9):
                        px[ox + x, oy + y] = (212, 158, 26, 255)
                    else:
                        px[ox + x, oy + y] = (252, 214, 68, 255)
                elif y == 0 or y == 15:
                    px[ox + x, oy + y] = (146, 18, 28, 255)
    elif pattern == "red_fabric":
        for y in range(16):
            for x in range(16):
                if (x + y) % 4 == 0:
                    px[ox + x, oy + y] = (178, 26, 36, 255)
                elif (x * 3 + y * 2) % 7 == 0:
                    px[ox + x, oy + y] = (224, 48, 56, 255)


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
    geometry_id,
    texture_key,
    light_emission,
    collision_box,
    selection_box,
    seconds_to_destroy=0.4,
    map_color="#C42828",
):
    components = {
        "minecraft:geometry": geometry_id,
        "minecraft:material_instances": {
            "*": {
                "texture": texture_key,
                "render_method": "alpha_test",
                "ambient_occlusion": False,
                "face_dimming": True,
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
    }
    return {
        "format_version": "1.21.50",
        "minecraft:block": {
            "description": {
                "identifier": identifier,
                "menu_category": {
                    "category": "construction",
                },
                "traits": {
                    "minecraft:placement_direction": {
                        "enabled_states": ["minecraft:cardinal_direction"],
                        "y_rotation_offset": 180,
                    }
                },
            },
            "components": components,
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


# =========================================================================
# 1. fcx:christmas_tree — Mini Árbol de Navidad 3D Iluminado (alto 26u)
# =========================================================================

def generate_christmas_tree():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    fill_tile(img, 0, 0, (30, 92, 42, 255), "pine_snow", seed=1)   # Pino con nieve
    fill_tile(img, 1, 0, (92, 60, 34, 255), "bark", seed=2)        # Tronco
    fill_tile(img, 2, 0, (164, 48, 36, 255), "pot", seed=3)        # Maceta festiva
    fill_tile(img, 3, 0, (248, 206, 54, 255), "gold_glow", seed=4) # Estrella dorada
    fill_tile(img, 0, 1, (224, 34, 42, 255), "bulb", seed=5)       # Esfera roja
    fill_tile(img, 1, 1, (250, 204, 52, 255), "bulb", seed=6)      # Esfera dorada
    fill_tile(img, 2, 1, (76, 198, 246, 255), "bulb", seed=7)      # Esfera celeste
    fill_tile(img, 3, 1, (244, 248, 255, 255), "fluffy_white", seed=8) # Nieve pura

    img.save(os.path.join(RP_TEX_BLOCKS, "christmas_tree.png"), optimize=True)

    cubes = [
        # Maceta y tronco base
        make_cube([-3, 0, -3], [6, 3, 6], 2, 0),
        make_cube([-1.5, 3, -1.5], [3, 3, 3], 1, 0),
        # Nivel 1 (base frondosa)
        make_cube([-7, 5, -7], [14, 5, 14], 0, 0),
        make_cube([-6, 10, -6], [12, 2, 12], 0, 0),
        # Nivel 2 (medio)
        make_cube([-5, 12, -5], [10, 5, 10], 0, 0),
        make_cube([-4, 17, -4], [8, 1.5, 8], 0, 0),
        # Nivel 3 (copa)
        make_cube([-3, 18.5, -3], [6, 4, 6], 0, 0),
        make_cube([-1.5, 22.5, -1.5], [3, 1.5, 3], 3, 1),
        # Estrella dorada en la punta (Y max = 27.5 <= 30)
        make_cube([-1.5, 24, -1], [3, 3, 2], 3, 0),
        make_cube([-0.75, 23.5, -0.75], [1.5, 4, 1.5], 3, 0),
        make_cube([-2.5, 24.75, -0.75], [5, 1.5, 1.5], 3, 0),
        # Esferas sobresaliendo (roja, dorada, celeste)
        make_cube([-7.8, 6.5, -2.5], [1.6, 1.6, 1.6], 0, 1),
        make_cube([6.2, 7.2, 1.5], [1.6, 1.6, 1.6], 1, 1),
        make_cube([-2.5, 6.8, -7.8], [1.6, 1.6, 1.6], 2, 1),
        make_cube([1.8, 7.0, 6.2], [1.6, 1.6, 1.6], 0, 1),
        make_cube([-5.8, 13.5, 1.2], [1.5, 1.5, 1.5], 1, 1),
        make_cube([4.3, 14.0, -2.2], [1.5, 1.5, 1.5], 2, 1),
        make_cube([0.8, 13.8, -5.8], [1.5, 1.5, 1.5], 0, 1),
        make_cube([-1.8, 14.2, 4.3], [1.5, 1.5, 1.5], 1, 1),
        make_cube([-3.6, 19.6, -0.8], [1.3, 1.3, 1.3], 2, 1),
        make_cube([2.3, 19.8, 0.4], [1.3, 1.3, 1.3], 0, 1),
    ]

    write_json(
        os.path.join(RP_MODELS_BLOCKS, "fcx_christmas_tree.geo.json"),
        build_geo("geometry.fcx_christmas_tree", cubes),
    )
    write_json(
        os.path.join(BP_BLOCKS_DIR, "fcx_christmas_tree.json"),
        build_bp_block(
            identifier="fcx:christmas_tree",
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
# 2. fcx:christmas_lights — Guirnalda de Luces Navideñas 3D (pared)
# =========================================================================

def generate_christmas_lights():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    fill_tile(img, 0, 0, (28, 36, 32, 255), None, seed=11)          # Cable oscuro
    fill_tile(img, 1, 0, (238, 42, 48, 255), "bulb", seed=12)      # Foco rojo
    fill_tile(img, 2, 0, (254, 210, 56, 255), "bulb", seed=13)     # Foco dorado
    fill_tile(img, 3, 0, (44, 214, 108, 255), "bulb", seed=14)     # Foco esmeralda
    fill_tile(img, 0, 1, (76, 212, 255, 255), "bulb", seed=15)     # Foco azul hielo
    fill_tile(img, 1, 1, (255, 246, 214, 255), "bulb", seed=16)    # Foco blanco cálido
    fill_tile(img, 2, 1, (56, 62, 68, 255), None, seed=17)         # Casquillo metálico

    img.save(os.path.join(RP_TEX_BLOCKS, "christmas_lights.png"), optimize=True)

    # Montada en cara Sur (z = +6..+8) mirando hacia Norte (-Z)
    cubes = [
        # Cable principal con ligera caída en guirnalda
        make_cube([-8, 13.5, 6.8], [4, 1.0, 1.0], 0, 0),
        make_cube([-4, 12.6, 6.8], [8, 1.0, 1.0], 0, 0),
        make_cube([4, 13.5, 6.8], [4, 1.0, 1.0], 0, 0),
        # 5 focos colgantes (casquillo + foco brillante)
        # Foco 1 (rojo)
        make_cube([-6.6, 12.3, 6.5], [1.2, 1.2, 1.2], 2, 1),
        make_cube([-7.0, 10.1, 6.1], [2.0, 2.2, 1.8], 1, 0),
        # Foco 2 (dorado)
        make_cube([-3.6, 11.4, 6.5], [1.2, 1.2, 1.2], 2, 1),
        make_cube([-4.0, 9.2, 6.1], [2.0, 2.2, 1.8], 2, 0),
        # Foco 3 (esmeralda, centro)
        make_cube([-0.6, 11.1, 6.5], [1.2, 1.2, 1.2], 2, 1),
        make_cube([-1.0, 8.9, 6.1], [2.0, 2.2, 1.8], 3, 0),
        # Foco 4 (azul hielo)
        make_cube([2.4, 11.4, 6.5], [1.2, 1.2, 1.2], 2, 1),
        make_cube([2.0, 9.2, 6.1], [2.0, 2.2, 1.8], 0, 1),
        # Foco 5 (blanco cálido)
        make_cube([5.4, 12.3, 6.5], [1.2, 1.2, 1.2], 2, 1),
        make_cube([5.0, 10.1, 6.1], [2.0, 2.2, 1.8], 1, 1),
    ]

    write_json(
        os.path.join(RP_MODELS_BLOCKS, "fcx_christmas_lights.geo.json"),
        build_geo("geometry.fcx_christmas_lights", cubes),
    )
    write_json(
        os.path.join(BP_BLOCKS_DIR, "fcx_christmas_lights.json"),
        build_bp_block(
            identifier="fcx:christmas_lights",
            geometry_id="geometry.fcx_christmas_lights",
            texture_key="fcx_christmas_lights",
            light_emission=13,
            collision_box=False,
            selection_box={"origin": [-8, 8, 5], "size": [16, 8, 3]},
            seconds_to_destroy=0.2,
            map_color="#F8D246",
        ),
    )


# =========================================================================
# 3. fcx:christmas_wreath — Corona Navideña 3D para Puertas/Paredes
# =========================================================================

def generate_christmas_wreath():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    fill_tile(img, 0, 0, (30, 98, 44, 255), "pine_leaf", seed=21)  # Hojas de pino
    fill_tile(img, 1, 0, (212, 30, 40, 255), "red_fabric", seed=22) # Moño rojo
    fill_tile(img, 2, 0, (248, 206, 54, 255), "gold_glow", seed=23) # Centro/cinta dorada
    fill_tile(img, 3, 0, (236, 32, 42, 255), "bulb", seed=24)       # Bayas rojas

    img.save(os.path.join(RP_TEX_BLOCKS, "christmas_wreath.png"), optimize=True)

    cubes = [
        # Aro octogonal en relieve pegado a la pared Sur (z = 5.5..8)
        make_cube([-4, 12.5, 5.8], [8, 2.5, 2.2], 0, 0),   # Top
        make_cube([-4, 2.0, 5.8], [8, 2.5, 2.2], 0, 0),    # Bottom
        make_cube([-6.5, 4.5, 5.8], [2.5, 8, 2.2], 0, 0),  # Left
        make_cube([4.0, 4.5, 5.8], [2.5, 8, 2.2], 0, 0),   # Right
        # Esquinas en chaflán para suavizar el aro
        make_cube([-5.5, 11.2, 6.0], [2.2, 2.2, 2.0], 0, 0),
        make_cube([3.3, 11.2, 6.0], [2.2, 2.2, 2.0], 0, 0),
        make_cube([-5.5, 3.3, 6.0], [2.2, 2.2, 2.0], 0, 0),
        make_cube([3.3, 3.3, 6.0], [2.2, 2.2, 2.0], 0, 0),
        # Bayas rojas sobresaliendo
        make_cube([-3.2, 13.2, 5.2], [1.2, 1.2, 1.0], 3, 0),
        make_cube([2.2, 13.0, 5.2], [1.2, 1.2, 1.0], 3, 0),
        make_cube([-5.8, 8.2, 5.2], [1.2, 1.2, 1.0], 3, 0),
        make_cube([4.6, 8.0, 5.2], [1.2, 1.2, 1.0], 3, 0),
        make_cube([-4.8, 4.8, 5.2], [1.2, 1.2, 1.0], 3, 0),
        make_cube([3.8, 4.8, 5.2], [1.2, 1.2, 1.0], 3, 0),
        # Moño rojo y dorado en la base de la corona
        make_cube([-1.2, 2.0, 4.8], [2.4, 2.2, 1.4], 2, 0),
        make_cube([-3.8, 2.2, 5.0], [2.6, 2.0, 1.2], 1, 0, rotation=[0, 0, 12], pivot=[-1.2, 3.0, 5.5]),
        make_cube([1.2, 2.2, 5.0], [2.6, 2.0, 1.2], 1, 0, rotation=[0, 0, -12], pivot=[1.2, 3.0, 5.5]),
        make_cube([-2.4, 0.2, 5.2], [1.4, 2.2, 0.9], 1, 0, rotation=[0, 0, -10], pivot=[-1.7, 2.2, 5.6]),
        make_cube([1.0, 0.2, 5.2], [1.4, 2.2, 0.9], 1, 0, rotation=[0, 0, 10], pivot=[1.7, 2.2, 5.6]),
    ]

    write_json(
        os.path.join(RP_MODELS_BLOCKS, "fcx_christmas_wreath.geo.json"),
        build_geo("geometry.fcx_christmas_wreath", cubes),
    )
    write_json(
        os.path.join(BP_BLOCKS_DIR, "fcx_christmas_wreath.json"),
        build_bp_block(
            identifier="fcx:christmas_wreath",
            geometry_id="geometry.fcx_christmas_wreath",
            texture_key="fcx_christmas_wreath",
            light_emission=4,
            collision_box=False,
            selection_box={"origin": [-7, 1, 4], "size": [14, 14, 4]},
            seconds_to_destroy=0.25,
            map_color="#236E38",
        ),
    )


# =========================================================================
# 4. fcx:christmas_stocking — Bota Navideña 3D para Chimeneas
# =========================================================================

def generate_christmas_stocking():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    fill_tile(img, 0, 0, (206, 30, 38, 255), "red_fabric", seed=31)    # Cuerpo rojo
    fill_tile(img, 1, 0, (244, 248, 255, 255), "fluffy_white", seed=32) # Puño blanco esponjoso
    fill_tile(img, 2, 0, (248, 206, 54, 255), "gold_glow", seed=33)    # Detalle/gancho dorado
    fill_tile(img, 3, 0, (32, 126, 54, 255), "pine_leaf", seed=34)     # Franja verde festiva

    img.save(os.path.join(RP_TEX_BLOCKS, "christmas_stocking.png"), optimize=True)

    cubes = [
        # Gancho dorado superior
        make_cube([-0.6, 13.5, 6.4], [1.2, 2.0, 1.2], 2, 0),
        # Puño blanco esponjoso
        make_cube([-3.2, 10.6, 4.8], [6.4, 3.0, 3.2], 1, 0),
        # Franja verde decorativa bajo el puño
        make_cube([-2.7, 9.6, 5.1], [5.4, 1.0, 2.8], 3, 0),
        # Pierna roja de la bota
        make_cube([-2.5, 4.2, 5.2], [5.0, 5.4, 2.7], 0, 0),
        # Talón blanco/dorado
        make_cube([-2.6, 2.2, 5.1], [3.0, 2.6, 2.8], 1, 0),
        # Pie extendido hacia la derecha (+X)
        make_cube([0.0, 1.8, 5.1], [4.6, 3.2, 2.8], 0, 0),
        # Punta blanca redondeada
        make_cube([3.8, 2.0, 5.2], [1.8, 2.8, 2.6], 1, 0),
        # Borla dorada lateral
        make_cube([-3.6, 9.2, 5.6], [1.2, 1.2, 1.2], 2, 0),
    ]

    write_json(
        os.path.join(RP_MODELS_BLOCKS, "fcx_christmas_stocking.geo.json"),
        build_geo("geometry.fcx_christmas_stocking", cubes),
    )
    write_json(
        os.path.join(BP_BLOCKS_DIR, "fcx_christmas_stocking.json"),
        build_bp_block(
            identifier="fcx:christmas_stocking",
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
# 5. fcx:gift_decor_block — Caja de Regalo Decorativa 3D Colocable
# =========================================================================

def generate_gift_decor_block():
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    fill_tile(img, 0, 0, (204, 28, 38, 255), "gift_wrap", seed=41)  # Tapa con cruz dorada
    fill_tile(img, 1, 0, (204, 28, 38, 255), "gift_side", seed=42)  # Lado con cinta vertical
    fill_tile(img, 2, 0, (250, 206, 56, 255), "gold_glow", seed=43) # Moño dorado 3D
    fill_tile(img, 3, 0, (176, 20, 30, 255), "red_fabric", seed=44) # Base interior

    img.save(os.path.join(RP_TEX_BLOCKS, "gift_decor_block.png"), optimize=True)

    box_uv = {
        "north": {"uv": [16, 0], "uv_size": [16, 16]},
        "south": {"uv": [16, 0], "uv_size": [16, 16]},
        "east": {"uv": [16, 0], "uv_size": [16, 16]},
        "west": {"uv": [16, 0], "uv_size": [16, 16]},
        "up": {"uv": [0, 0], "uv_size": [16, 16]},
        "down": {"uv": [48, 0], "uv_size": [16, 16]},
    }

    cubes = [
        # Base cúbica 12x10x12
        make_cube([-6, 0, -6], [12, 10, 12], 1, 0, custom_uv=box_uv),
        # Tapa 13x3x13
        make_cube([-6.5, 9.5, -6.5], [13, 3, 13], 0, 0, custom_uv=box_uv),
        # Moño 3D dorado encima (Y max = 16.0)
        make_cube([-1.5, 12.5, -1.5], [3, 2.2, 3], 2, 0),
        make_cube([-4.8, 12.8, -1.2], [3.6, 2.4, 2.4], 2, 0, rotation=[0, 0, 18], pivot=[-1.2, 13.4, 0]),
        make_cube([1.2, 12.8, -1.2], [3.6, 2.4, 2.4], 2, 0, rotation=[0, 0, -18], pivot=[1.2, 13.4, 0]),
        make_cube([-1.2, 12.8, -4.8], [2.4, 2.4, 3.6], 2, 0, rotation=[-18, 0, 0], pivot=[0, 13.4, -1.2]),
        make_cube([-1.2, 12.8, 1.2], [2.4, 2.4, 3.6], 2, 0, rotation=[18, 0, 0], pivot=[0, 13.4, 1.2]),
    ]

    write_json(
        os.path.join(RP_MODELS_BLOCKS, "fcx_gift_decor_block.geo.json"),
        build_geo("geometry.fcx_gift_decor_block", cubes),
    )
    write_json(
        os.path.join(BP_BLOCKS_DIR, "fcx_gift_decor_block.json"),
        build_bp_block(
            identifier="fcx:gift_decor_block",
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
            "fcx_christmas_tree": {"textures": "textures/blocks/fcx/christmas_tree"},
            "fcx_christmas_lights": {"textures": "textures/blocks/fcx/christmas_lights"},
            "fcx_christmas_wreath": {"textures": "textures/blocks/fcx/christmas_wreath"},
            "fcx_christmas_stocking": {"textures": "textures/blocks/fcx/christmas_stocking"},
            "fcx_gift_decor_block": {"textures": "textures/blocks/fcx/gift_decor_block"},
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


def main():
    generate_christmas_tree()
    generate_christmas_lights()
    generate_christmas_wreath()
    generate_christmas_stocking()
    generate_gift_decor_block()
    write_rp_registries()
    print("[OK] 5 bloques decorativos 3D generados (BP + RP + terrain_texture.json + blocks.json).")


if __name__ == "__main__":
    main()
