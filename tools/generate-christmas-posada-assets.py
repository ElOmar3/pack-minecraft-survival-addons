#!/usr/bin/env python3
"""
Generador reproducible (Fase 7B) de:
- Piñata Mexicana de 7 Picos Interactiva (fcx:pinata_estrella: ítem + entidad 3D + animaciones)
- 4 Nuevos Bloques Decorativos 3D (format_version 1.21.50, rotación 4 direcciones, Y <= 23):
    fcx:nutcracker_decor, fcx:snowman_decor, fcx:candy_cane_lamp, fcx:candle_centerpiece
- 6 Comidas Navideñas y de Posada Mexicana (íconos 16x16 + ítems 1.21.50):
    fcx:ponche_navideno, fcx:chocolate_caliente, fcx:bunuelo,
    fcx:tamal_navideno, fcx:pavo_horneado, fcx:rosca_reyes
- 11 Recetas de crafteo (1.20.10 con unlock) + Traducciones duales RP+BP (UTF-8 sin BOM)
- Preview 3D isométrico multi-ángulo en docs/qa_audit/phase7b_posada.png (fuera de Git)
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
RP_ENTITY_TEX = os.path.join(RP_DIR, "textures", "entity", "fcx")
RP_MODELS_BLK = os.path.join(RP_DIR, "models", "blocks")
RP_MODELS_ENT = os.path.join(RP_DIR, "models", "entity")
RP_ANIM = os.path.join(RP_DIR, "animations")
RP_RCS = os.path.join(RP_DIR, "render_controllers")
RP_ENT = os.path.join(RP_DIR, "entity")
RP_TEXTS = os.path.join(RP_DIR, "texts")

BP_ITEMS = os.path.join(BP_DIR, "items")
BP_BLOCKS = os.path.join(BP_DIR, "blocks")
BP_ENT = os.path.join(BP_DIR, "entities")
BP_RECIPES = os.path.join(BP_DIR, "recipes")
BP_TEXTS = os.path.join(BP_DIR, "texts")

for d in (
    DOCS_QA, RP_ITEMS_TEX, RP_BLOCKS_TEX, RP_ENTITY_TEX, RP_MODELS_BLK,
    RP_MODELS_ENT, RP_ANIM, RP_RCS, RP_ENT, RP_TEXTS,
    BP_ITEMS, BP_BLOCKS, BP_ENT, BP_RECIPES, BP_TEXTS,
):
    os.makedirs(d, exist_ok=True)


# =========================================================================
# UTILIDADES PIXEL-ART 6A-POLISH Y GEOMETRÍA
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


def save_json(path, data):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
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
        "origin": [round(float(x), 4) for x in origin],
        "size": [round(float(x), 4) for x in size],
        "uv": uv,
    }
    if rotation is not None:
        c["rotation"] = [round(float(x), 4) for x in rotation]
    if pivot is not None:
        c["pivot"] = [round(float(x), 4) for x in pivot]
    return c


def paint_tile(px, ox, oy, w, h, fn):
    for y in range(h):
        for x in range(w):
            px[ox + x, oy + y] = fn(x, y, w, h)


def paint_crepe(px, ox, oy, w, h, rgb, seed, accent_rgb=None):
    """Textura de papel crepé mexicano con flecos horizontales nítidos, brillos en puntas y AO."""
    def fn(x, y, ww, hh):
        n = hnoise(x, y, seed)
        row = y % 3
        # Línea oscura entre tiras de papel crepé + borde brillante superior
        if row == 0:
            ruffle = 1.18
        elif row == 1:
            ruffle = 0.96
        else:
            ruffle = 0.68
        # Flecos cortados verticalmente en la fila inferior de cada tira
        if row == 2 and (x % 2 == 0):
            ruffle = 0.58
        if accent_rgb and y in (hh // 2 - 1, hh // 2):
            return shade(accent_rgb, (1.12 if y == hh // 2 - 1 else 0.88) * (0.95 + (n % 5) * 0.02))
        if y <= 1:
            return shade(blend(rgb, (255, 250, 225), 0.35), 1.05)
        ao = 0.70 if y >= hh - 2 else (0.86 if x in (0, ww - 1) else 1.0)
        return shade(rgb, ruffle * ao * (0.94 + (n % 7) * 0.02))
    paint_tile(px, ox, oy, w, h, fn)


def paint_wood(px, ox, oy, w, h, base=(122, 74, 42), seed=10):
    def fn(x, y, ww, hh):
        n = hnoise(x, y, seed)
        grain = 0.90 + 0.18 * math.sin(x * 0.8 + (n % 3) * 0.5)
        ao = 0.68 if (y == 0 or y == hh - 1 or x == 0 or x == ww - 1) else 1.0
        return shade(base, grain * ao * (0.95 + (n % 5) * 0.02))
    paint_tile(px, ox, oy, w, h, fn)


def paint_gold(px, ox, oy, w, h, seed=20):
    def fn(x, y, ww, hh):
        n = hnoise(x, y, seed)
        dx = abs((x + 0.5) / ww - 0.35)
        dy = abs((y + 0.5) / hh - 0.30)
        spec = max(0.0, 1.0 - (dx + dy) * 1.2)
        c = blend((218, 162, 28), (255, 245, 168), spec)
        if x in (0, ww - 1) or y in (0, hh - 1):
            c = shade(c, 0.72)
        return shade(c, 0.97 + (n % 4) * 0.015)
    paint_tile(px, ox, oy, w, h, fn)


def paint_snow(px, ox, oy, w, h, seed=30):
    def fn(x, y, ww, hh):
        n = hnoise(x, y, seed)
        sparkle = (n % 17 == 0)
        if sparkle:
            return (255, 255, 255, 255)
        t = (y / max(1, hh - 1)) * 0.55
        c = blend((248, 252, 255), (196, 218, 240), t)
        if y >= hh - 2:
            c = shade(c, 0.88)
        return shade(c, 0.96 + (n % 5) * 0.015)
    paint_tile(px, ox, oy, w, h, fn)


# =========================================================================
# 1. PIÑATA MEXICANA DE 7 PICOS (fcx:pinata_estrella)
# =========================================================================

def build_pinata():
    # Atlas 64x64:
    # (0,0)  16x16: Cuerpo central rayado multicolor festivo
    # (16,0) 16x16: Pico 1 Rojo + dorado
    # (32,0) 16x16: Pico 2 Verde bandera
    # (48,0) 16x16: Pico 3 Dorado
    # (0,16) 16x16: Pico 4 Azul rey
    # (16,16) 16x16: Pico 5 Rosa mexicano
    # (32,16) 16x16: Pico 6 Morado
    # (48,16) 16x16: Pico 7 Naranja cempasúchil
    # (0,32) 16x16: Flecos multicolor (puntas de papel crepé)
    # (16,32) 16x16: Cuerda trenzada de mecate
    # (32,32) 16x16: Banda dorada de estrella / centro brillante
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # Cuerpo central rayado mexicano (16x16)
    stripes = [
        (228, 32, 82),   # Rosa mexicano
        (246, 198, 36),  # Dorado
        (22, 158, 72),   # Verde
        (36, 122, 224),  # Azul
        (224, 38, 38),   # Rojo
        (158, 52, 206),  # Morado
    ]
    def body_fn(x, y, ww, hh):
        n = hnoise(x, y, 71)
        idx = (y // 2) % len(stripes)
        c = stripes[idx]
        ruffle = 1.08 if (y % 2 == 0) else 0.84
        if (x + y) % 7 == 0:
            c = blend(c, (255, 240, 150), 0.35)
        ao = 0.78 if (x in (0, ww - 1) or y in (0, hh - 1)) else 1.0
        return shade(c, ruffle * ao * (0.95 + (n % 5) * 0.02))
    paint_tile(px, 0, 0, 16, 16, body_fn)

    paint_crepe(px, 16, 0, 16, 16, (218, 30, 42), 101, (250, 210, 62))   # Rojo
    paint_crepe(px, 32, 0, 16, 16, (26, 154, 66), 102, (248, 244, 220))  # Verde
    paint_crepe(px, 48, 0, 16, 16, (240, 186, 26), 103, (255, 244, 175)) # Dorado
    paint_crepe(px, 0, 16, 16, 16, (34, 114, 222), 104, (140, 222, 255)) # Azul
    paint_crepe(px, 16, 16, 16, 16, (232, 34, 126), 105, (255, 186, 220))# Rosa mexicano
    paint_crepe(px, 32, 16, 16, 16, (144, 46, 202), 106, (246, 204, 72)) # Morado
    paint_crepe(px, 48, 16, 16, 16, (242, 114, 24), 107, (255, 226, 98)) # Naranja

    # Flecos colgantes (0,32)
    def fringe_fn(x, y, ww, hh):
        n = hnoise(x, y, 108)
        col = stripes[(x // 2) % len(stripes)]
        if y >= hh - 3 and (x % 2 == 1):
            return (0, 0, 0, 0)
        return shade(col, 0.88 + (y / hh) * 0.22 + (n % 3) * 0.03)
    paint_tile(px, 0, 32, 16, 16, fringe_fn)

    # Cuerda trenzada (16,32)
    def rope_fn(x, y, ww, hh):
        n = hnoise(x, y, 109)
        twist = ((x + y) % 4)
        base = (198, 158, 96) if twist < 2 else (142, 106, 56)
        return shade(base, 0.94 + (n % 5) * 0.025)
    paint_tile(px, 16, 32, 16, 16, rope_fn)

    paint_gold(px, 32, 32, 16, 16, 110)

    tex_path = os.path.join(RP_ENTITY_TEX, "pinata_estrella.png")
    img.save(tex_path, optimize=True)

    # Geometría 3D: centro en Y = 11.0, pivote de colgado en Y = 25.0
    cy = 11.0
    body_uv = uniform_uv(0, 0, 16, 16)
    gold_uv = uniform_uv(32, 32, 16, 16)
    rope_uv = uniform_uv(16, 32, 16, 16)
    fringe_uv = uniform_uv(0, 32, 16, 16)

    cubes = [
        # Cuerda superior de colgado
        make_cube([-0.45, 16.5, -0.45], [0.9, 8.5, 0.9], rope_uv),
        make_cube([-1.1, 15.8, -1.1], [2.2, 1.3, 2.2], gold_uv),
        # Cuerpo central esférico/octogonal
        make_cube([-4.5, cy - 4.5, -4.5], [9.0, 9.0, 9.0], body_uv),
        make_cube([-3.6, cy - 5.2, -3.6], [7.2, 10.4, 7.2], body_uv),
        make_cube([-5.2, cy - 3.6, -3.6], [10.4, 7.2, 7.2], body_uv),
        make_cube([-3.6, cy - 3.6, -5.2], [7.2, 7.2, 10.4], body_uv),
    ]

    def add_spike(rot_xyz, uv_xy):
        """Agrega un pico cónico de 3 niveles + fleco colgante rotado desde el centro (0, cy, 0)."""
        su = uniform_uv(uv_xy[0], uv_xy[1], 16, 16)
        piv = [0.0, cy, 0.0]
        # Se construye apuntando hacia +Y desde el centro y se rota hacia su dirección
        cubes.append(make_cube([-2.4, cy + 4.0, -2.4], [4.8, 3.0, 4.8], su, rot_xyz, piv))
        cubes.append(make_cube([-1.6, cy + 6.7, -1.6], [3.2, 2.8, 3.2], su, rot_xyz, piv))
        cubes.append(make_cube([-0.85, cy + 9.2, -0.85], [1.7, 2.3, 1.7], gold_uv, rot_xyz, piv))
        # Flecos crepé en la punta
        cubes.append(make_cube([-0.9, cy + 11.3, -0.9], [1.8, 2.4, 1.8], fringe_uv, rot_xyz, piv))

    # 7 Picos bien distribuidos en 3D (estrella tradicional de 7 pecados)
    spike_specs = [
        ([38, 35, 0], (16, 0)),     # 1. Rojo (arriba-frente-der)
        ([38, -35, 0], (32, 0)),    # 2. Verde (arriba-frente-izq)
        ([-42, 0, 0], (48, 0)),     # 3. Dorado (arriba-atrás)
        ([0, 0, -90], (0, 16)),     # 4. Azul (costado derecho)
        ([0, 0, 90], (16, 16)),     # 5. Rosa mexicano (costado izquierdo)
        ([135, 25, 0], (32, 16)),   # 6. Morado (abajo-frente)
        ([-135, -25, 0], (48, 16)), # 7. Naranja (abajo-atrás)
    ]
    for rot, uxy in spike_specs:
        add_spike(rot, uxy)

    geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.fcx_pinata_estrella",
                    "texture_width": 64,
                    "texture_height": 64,
                    "visible_bounds_width": 3.0,
                    "visible_bounds_height": 3.0,
                    "visible_bounds_offset": [0, 1.0, 0],
                },
                "bones": [
                    {"name": "root", "pivot": [0, 25, 0]},
                    {
                        "name": "pinata",
                        "parent": "root",
                        "pivot": [0, 25, 0],
                        "cubes": cubes,
                    },
                ],
            }
        ],
    }
    save_json(os.path.join(RP_MODELS_ENT, "fcx_pinata_estrella.geo.json"), geo)

    # Animaciones: balanceo suave idle + sacudida energética al golpear (variant == 1)
    anim = {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_pinata_estrella.idle": {
                "loop": True,
                "bones": {
                    "pinata": {
                        "rotation": [
                            "math.sin(query.life_time * 130) * 5.5",
                            "query.life_time * 24",
                            "math.cos(query.life_time * 110) * 5.5",
                        ]
                    }
                },
            },
            "animation.fcx_pinata_estrella.hit": {
                "loop": True,
                "bones": {
                    "pinata": {
                        "rotation": [
                            "math.sin(query.life_time * 1600) * 22.0",
                            "query.life_time * 180",
                            "math.cos(query.life_time * 1450) * 24.0",
                        ]
                    }
                },
            },
        },
    }
    save_json(os.path.join(RP_ANIM, "fcx_pinata_estrella.animation.json"), anim)

    rc = {
        "format_version": "1.8.0",
        "render_controllers": {
            "controller.render.fcx_pinata_estrella": {
                "geometry": "Geometry.default",
                "materials": [{"*": "Material.default"}],
                "textures": ["Texture.default"],
            }
        },
    }
    save_json(os.path.join(RP_RCS, "fcx_pinata_estrella.render_controllers.json"), rc)

    client_ent = {
        "format_version": "1.10.0",
        "minecraft:client_entity": {
            "description": {
                "identifier": "fcx:pinata_estrella",
                "materials": {"default": "entity_alphatest"},
                "textures": {"default": "textures/entity/fcx/pinata_estrella"},
                "geometry": {"default": "geometry.fcx_pinata_estrella"},
                "animations": {
                    "idle": "animation.fcx_pinata_estrella.idle",
                    "hit": "animation.fcx_pinata_estrella.hit",
                },
                "scripts": {
                    "animate": [
                        {"idle": "query.variant == 0"},
                        {"hit": "query.variant == 1"},
                    ]
                },
                "render_controllers": ["controller.render.fcx_pinata_estrella"],
            }
        },
    }
    save_json(os.path.join(RP_ENT, "fcx_pinata_estrella.entity.json"), client_ent)

    # BP Entity
    bp_ent = {
        "format_version": "1.21.0",
        "minecraft:entity": {
            "description": {
                "identifier": "fcx:pinata_estrella",
                "is_spawnable": False,
                "is_summonable": True,
                "is_experimental": False,
            },
            "component_groups": {
                "fcx:calm": {"minecraft:variant": {"value": 0}},
                "fcx:shaking": {"minecraft:variant": {"value": 1}},
            },
            "components": {
                "minecraft:variant": {"value": 0},
                "minecraft:collision_box": {"width": 1.1, "height": 1.5},
                "minecraft:physics": {"has_gravity": False, "has_collision": False},
                "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
                "minecraft:knockback_resistance": {"value": 1.0},
                "minecraft:fire_immune": True,
                "minecraft:health": {"value": 20, "max": 20},
                "minecraft:nameable": {"always_show": True, "allow_name_tag_renaming": False},
                "minecraft:damage_sensor": {
                    "triggers": [{"cause": "all", "deals_damage": "no"}]
                },
            },
            "events": {
                "fcx:shake_on": {"add": {"component_groups": ["fcx:shaking"]}},
                "fcx:shake_off": {"add": {"component_groups": ["fcx:calm"]}},
            },
        },
    }
    save_json(os.path.join(BP_ENT, "fcx_pinata_estrella.json"), bp_ent)

    # BP Item
    bp_item = {
        "format_version": "1.21.50",
        "minecraft:item": {
            "description": {
                "identifier": "fcx:pinata_estrella",
                "menu_category": {"category": "items"},
            },
            "components": {
                "minecraft:display_name": {"value": "Piñata de Posada (7 Picos)"},
                "minecraft:max_stack_size": 8,
                "minecraft:icon": "fcx_pinata_estrella",
            },
        },
    }
    save_json(os.path.join(BP_ITEMS, "fcx_pinata_estrella.json"), bp_item)


# =========================================================================
# 2. LOS 4 NUEVOS BLOQUES DECORATIVOS 3D (1.21.50, Y <= 23)
# =========================================================================

def make_block_bp(identifier, display_name, geo_id, tex_key, light_emission, collision_box, selection_box, map_color):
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


def build_nutcracker():
    """fcx:nutcracker_decor — Cascanueces 3D (Y <= 22.0)."""
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # (0,0) 16x16: Base de madera nogal con vetas marcadas y filo dorado
    paint_wood(px, 0, 0, 16, 16, (108, 60, 32), 201)
    for x in range(16):
        px[x, 0] = (146, 92, 52, 255)
        px[x, 2] = (252, 212, 64, 255)
        px[x, 3] = (182, 128, 20, 255)
        px[x, 15] = (64, 34, 16, 255)

    # (16,0) 16x16: Botas negras brillantes con reflejo y suela
    def boot_fn(x, y, ww, hh):
        n = hnoise(x, y, 202)
        if y in (0, 1):
            return (248, 204, 56, 255) if y == 1 else (188, 138, 22, 255)
        if y >= 14:
            return (18, 18, 22, 255)
        hi = 1.55 if (x in (4, 5) and 3 <= y <= 11) else (0.82 if x in (0, 15) else 1.0)
        return shade((36, 38, 46), hi * (0.94 + (n % 5) * 0.02))
    paint_tile(px, 16, 0, 16, 16, boot_fn)

    # (32,0) 16x16: Pantalón blanco crema con costura dorada
    def pants_fn(x, y, ww, hh):
        n = hnoise(x, y, 203)
        if x in (7, 8):
            return (244, 198, 48, 255) if y % 2 == 0 else (196, 146, 24, 255)
        ao = 0.76 if y >= hh - 2 else (0.88 if x in (0, 15) else 1.0)
        return shade((238, 232, 220), ao * (0.96 + (n % 4) * 0.015))
    paint_tile(px, 32, 0, 16, 16, pants_fn)

    # (48,0) 16x16: Uniforme rojo frente (alamares dorados, botones, cinturón negro y hebilla)
    def coat_front(x, y, ww, hh):
        n = hnoise(x, y, 204)
        # Cinturón negro con hebilla dorada brillante
        if y in (11, 12, 13):
            if 5 <= x <= 10:
                if x in (5, 10) or y in (11, 13):
                    return (255, 224, 86, 255) if y == 11 else (228, 174, 34, 255)
                return (38, 38, 46, 255)
            return (22, 22, 28, 255) if y != 12 else (40, 40, 48, 255)
        # Alamares y botones dorados militares
        if y in (2, 5, 8) and (2 <= x <= 13):
            if x in (3, 4, 11, 12):
                return (255, 234, 112, 255)
            return (224, 172, 32, 255)
        if y in (3, 6, 9) and x in (3, 4, 11, 12):
            return (168, 114, 16, 255)
        # Solapa central vertical
        if x in (7, 8) and y < 11:
            return (148, 16, 24, 255)
        ao = 0.74 if (x in (0, 15) or y in (0, 15)) else 1.0
        return shade((204, 24, 34), ao * (0.94 + (n % 5) * 0.02))
    paint_tile(px, 48, 0, 16, 16, coat_front)

    # (0,16) 16x16: Uniforme rojo espalda/lados con cinturón y galón dorado
    def coat_side(x, y, ww, hh):
        n = hnoise(x, y, 205)
        if y in (11, 12, 13):
            return (24, 24, 30, 255)
        if y in (14, 15):
            return (246, 202, 52, 255) if y == 14 else (186, 134, 20, 255)
        ao = 0.76 if (x in (0, 15) or y == 0) else 1.0
        return shade((190, 22, 32), ao * (0.94 + (n % 5) * 0.02))
    paint_tile(px, 0, 16, 16, 16, coat_side)

    # (16,16) 16x16: Rostro del cascanueces (ojos expresivos, cejas, mejillas rosadas, dientes)
    def face_fn(x, y, ww, hh):
        n = hnoise(x, y, 206)
        ao = 0.86 if (x in (0, 15) or y in (0, 15)) else 1.0
        c = shade((242, 202, 164), ao * (0.96 + (n % 4) * 0.015))
        # Cejas oscuras marcadas
        if y in (2, 3) and (2 <= x <= 5 or 10 <= x <= 13):
            return (34, 28, 28, 255)
        # Ojos expresivos (esclerótica blanca + pupila azul oscuro + brillo)
        if y in (5, 6, 7) and (2 <= x <= 5 or 10 <= x <= 13):
            if y == 5 and x in (2, 10):
                return (255, 255, 255, 255)
            if x in (3, 4, 11, 12) and y in (5, 6):
                return (18, 28, 52, 255)
            return (242, 246, 252, 255)
        # Nariz sombreada
        if y in (7, 8, 9) and x in (7, 8):
            return (214, 158, 120, 255)
        # Mejillas rosadas festivas
        if y in (8, 9, 10) and (1 <= x <= 3 or 12 <= x <= 14):
            return (240, 108, 118, 255)
        # Boca cascanueces con dientes blancos nítidos
        if y in (12, 13, 14) and (4 <= x <= 11):
            if y == 13 and (x % 2 == 0):
                return (252, 252, 255, 255)
            return (42, 20, 22, 255)
        return c
    paint_tile(px, 16, 16, 16, 16, face_fn)

    # (32,16) 16x16: Piel lateral/nuca + cabello blanco
    def head_side(x, y, ww, hh):
        n = hnoise(x, y, 207)
        if y >= 6:
            return shade((244, 246, 252), 0.92 + (n % 5) * 0.02)
        return shade((230, 188, 150), 0.94 + (n % 4) * 0.02)
    paint_tile(px, 32, 16, 16, 16, head_side)

    # (48,16) 16x16: Barba/bigote blanco esponjoso
    paint_snow(px, 48, 16, 16, 16, 208)

    # (0,32) 16x16: Sombrero alto negro con cinta dorada y emblema estrella
    def hat_front(x, y, ww, hh):
        n = hnoise(x, y, 209)
        if y in (12, 13):
            return (255, 216, 68, 255) if y == 12 else (206, 152, 24, 255)
        if y in (3, 4, 5, 6, 7) and (5 <= x <= 10):
            if (x in (7, 8) and 4 <= y <= 6) or (y == 5 and 6 <= x <= 9):
                return (255, 238, 116, 255)
            if x in (6, 9) and y in (4, 6):
                return (226, 168, 30, 255)
        ao = 0.78 if x in (0, 15) else 1.0
        return shade((32, 34, 44), ao * (0.92 + (n % 6) * 0.025))
    paint_tile(px, 0, 32, 16, 16, hat_front)

    # (16,32) 16x16: Sombrero negro lados
    def hat_side(x, y, ww, hh):
        n = hnoise(x, y, 210)
        if y in (12, 13):
            return (238, 192, 44, 255)
        return shade((28, 30, 38), 0.92 + (n % 6) * 0.025)
    paint_tile(px, 16, 32, 16, 16, hat_side)

    # (32,32) 16x16: Oro charreteras
    paint_gold(px, 32, 32, 16, 16, 211)

    img.save(os.path.join(RP_BLOCKS_TEX, "nutcracker_decor.png"), optimize=True)

    cubes = [
        # Pedestal de madera (Y=0..2.0)
        make_cube([-4.5, 0.0, -4.5], [9.0, 1.4, 9.0], uniform_uv(0, 0, 16, 16)),
        make_cube([-3.8, 1.4, -3.8], [7.6, 0.8, 7.6], uniform_uv(32, 32, 16, 16)),
        # Botas negras (Y=2.2..5.5)
        make_cube([-2.7, 2.2, -1.6], [2.2, 3.4, 3.0], uniform_uv(16, 0, 16, 16)),
        make_cube([0.5, 2.2, -1.6], [2.2, 3.4, 3.0], uniform_uv(16, 0, 16, 16)),
        # Piernas blancas (Y=5.5..7.8)
        make_cube([-2.5, 5.5, -1.2], [2.0, 2.5, 2.4], uniform_uv(32, 0, 16, 16)),
        make_cube([0.5, 5.5, -1.2], [2.0, 2.5, 2.4], uniform_uv(32, 0, 16, 16)),
        # Torso rojo militar (Y=7.8..13.6)
        make_cube([-3.2, 7.8, -2.0], [6.4, 5.8, 4.0], face_uv((48, 0, 16, 16), (0, 16, 16, 16), (0, 16, 16, 16), (0, 16, 16, 16), (0, 16, 16, 16), (0, 16, 16, 16))),
        # Charreteras doradas
        make_cube([-4.9, 12.6, -1.4], [2.0, 1.1, 2.8], uniform_uv(32, 32, 16, 16)),
        make_cube([2.9, 12.6, -1.4], [2.0, 1.1, 2.8], uniform_uv(32, 32, 16, 16)),
        # Brazos
        make_cube([-4.7, 8.2, -1.1], [1.6, 4.5, 2.2], uniform_uv(0, 16, 16, 16)),
        make_cube([3.1, 8.2, -1.1], [1.6, 4.5, 2.2], uniform_uv(0, 16, 16, 16)),
        # Manos
        make_cube([-4.6, 7.2, -0.9], [1.4, 1.1, 1.8], uniform_uv(32, 16, 16, 16)),
        make_cube([3.2, 7.2, -0.9], [1.4, 1.1, 1.8], uniform_uv(32, 16, 16, 16)),
        # Cabeza (Y=13.6..17.8)
        make_cube([-2.3, 13.6, -2.2], [4.6, 4.2, 4.4], face_uv((16, 16, 16, 16), (32, 16, 16, 16), (32, 16, 16, 16), (32, 16, 16, 16), (32, 16, 16, 16), (32, 16, 16, 16))),
        # Barba 3D y bigote sobresaliendo al frente (-Z)
        make_cube([-1.7, 11.9, -2.75], [3.4, 2.1, 0.9], uniform_uv(48, 16, 16, 16)),
        make_cube([-2.4, 14.3, -2.85], [4.8, 0.85, 0.8], uniform_uv(48, 16, 16, 16)),
        # Sombrero alto negro con visera (Y=17.6..22.0)
        make_cube([-2.8, 17.6, -3.2], [5.6, 0.7, 5.6], uniform_uv(16, 32, 16, 16)),
        make_cube([-2.6, 18.2, -2.5], [5.2, 3.8, 5.0], face_uv((0, 32, 16, 16), (16, 32, 16, 16), (16, 32, 16, 16), (16, 32, 16, 16), (16, 32, 16, 16), (16, 32, 16, 16))),
    ]
    geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [{
            "description": {
                "identifier": "geometry.fcx_nutcracker_decor",
                "texture_width": 64, "texture_height": 64,
                "visible_bounds_width": 2, "visible_bounds_height": 2, "visible_bounds_offset": [0, 1, 0],
            },
            "bones": [{"name": "root", "pivot": [0, 0, 0], "cubes": cubes}],
        }],
    }
    save_json(os.path.join(RP_MODELS_BLK, "fcx_nutcracker_decor.geo.json"), geo)
    save_json(
        os.path.join(BP_BLOCKS, "fcx_nutcracker_decor.json"),
        make_block_bp(
            "fcx:nutcracker_decor", "Cascanueces 3D", "geometry.fcx_nutcracker_decor",
            "fcx_nutcracker_decor", 0,
            {"origin": [-5, 0, -5], "size": [10, 16, 10]},
            {"origin": [-5, 0, -5], "size": [10, 16, 10]},
            "#B81E24",
        ),
    )


def build_snowman():
    """fcx:snowman_decor — Muñeco de Nieve Mini 3D (Y <= 21.0)."""
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # (0,0) 16x16: Nieve cuerpo base con sombreado azulado/escarchado
    paint_snow(px, 0, 0, 16, 16, 301)

    # (16,0) 16x16: Nieve frente cuerpo con 3 botones de carbón bien marcados + sombra
    paint_snow(px, 16, 0, 16, 16, 302)
    for by in (2, 7, 12):
        for dy in (0, 1, 2):
            for dx in (-1, 0, 1):
                if abs(dx) == 1 and dy in (0, 2):
                    continue
                px[16 + 8 + dx, by + dy] = (24, 26, 32, 255)
        px[16 + 7, by + 1] = (86, 94, 110, 255)

    # (32,0) 16x16: Cara del muñeco de nieve (ojos carbón nítidos, mejillas, sonrisa de piedritas)
    paint_snow(px, 32, 0, 16, 16, 303)
    for ox in (3, 4, 5, 10, 11, 12):
        for oy in (3, 4, 5):
            if (ox in (3, 12) and oy == 3):
                continue
            px[32 + ox, oy] = (20, 22, 28, 255)
    px[32 + 4, 4] = (232, 244, 255, 255)
    px[32 + 11, 4] = (232, 244, 255, 255)
    # Sonrisa amplia de carbón
    for sx, sy in ((3, 10), (4, 11), (5, 12), (7, 12), (8, 12), (10, 12), (11, 11), (12, 10)):
        px[32 + sx, sy] = (26, 28, 34, 255)
        if sy + 1 < 16:
            px[32 + sx, sy + 1] = (154, 178, 204, 255)

    # (48,0) 16x16: Zanahoria naranja con anillos
    def carrot_fn(x, y, ww, hh):
        n = hnoise(x, y, 304)
        ring = 0.78 if (x % 4 == 0) else 1.06
        return shade((246, 120, 22), ring * (0.95 + (n % 5) * 0.02))
    paint_tile(px, 48, 0, 16, 16, carrot_fn)

    # (0,16) 16x16: Bufanda roja/verde tejida con textura de punto y flecos dorados
    def scarf_fn(x, y, ww, hh):
        n = hnoise(x, y, 305)
        knit = 1.08 if ((x + y) % 2 == 0) else 0.88
        if (x // 4) % 2 == 0:
            c = (214, 24, 34)
        else:
            c = (24, 148, 56)
        if y in (0, 1, hh - 2, hh - 1):
            c = (252, 210, 56) if (x % 2 == 0) else (204, 152, 24)
        return shade(c, knit * (0.95 + (n % 5) * 0.02))
    paint_tile(px, 0, 16, 16, 16, scarf_fn)

    # (16,16) 16x16: Sombrero de copa negro con cinta roja brillante y hoja de acebo + bayas
    def tophat_fn(x, y, ww, hh):
        n = hnoise(x, y, 306)
        if y in (11, 12, 13):
            if 10 <= x <= 14 and y in (11, 12):
                return (32, 166, 58, 255)
            if x in (11, 12) and y == 12:
                return (255, 52, 62, 255)
            return (218, 26, 38, 255) if y != 13 else (154, 16, 24, 255)
        if y in (9, 10) and 10 <= x <= 13:
            return (26, 142, 48, 255)
        hi = 1.25 if x in (3, 4) else (0.78 if x in (0, 15) else 1.0)
        return shade((32, 34, 42), hi * (0.92 + (n % 6) * 0.025))
    paint_tile(px, 16, 16, 16, 16, tophat_fn)

    # (32,16) 16x16: Ramitas de madera
    paint_wood(px, 32, 16, 16, 16, (104, 66, 38), 307)

    img.save(os.path.join(RP_BLOCKS_TEX, "snowman_decor.png"), optimize=True)

    snow_uv = uniform_uv(0, 0, 16, 16)
    body_uv = face_uv((16, 0, 16, 16), (0, 0, 16, 16), (0, 0, 16, 16), (0, 0, 16, 16), (0, 0, 16, 16), (0, 0, 16, 16))
    head_uv = face_uv((32, 0, 16, 16), (0, 0, 16, 16), (0, 0, 16, 16), (0, 0, 16, 16), (0, 0, 16, 16), (0, 0, 16, 16))
    carrot_uv = uniform_uv(48, 0, 16, 16)
    scarf_uv = uniform_uv(0, 16, 16, 16)
    hat_uv = uniform_uv(16, 16, 16, 16)
    twig_uv = uniform_uv(32, 16, 16, 16)

    cubes = [
        # Bola inferior escarchada (Y=0..8.5)
        make_cube([-4.8, 0.0, -4.8], [9.6, 8.2, 9.6], body_uv),
        make_cube([-5.3, 1.0, -4.0], [10.6, 6.2, 8.0], snow_uv),
        # Bufanda 3D + punta colgante (Y=7.8..9.6)
        make_cube([-4.1, 7.8, -4.1], [8.2, 1.8, 8.2], scarf_uv),
        make_cube([1.6, 4.4, -4.7], [1.9, 4.0, 1.0], scarf_uv, [0, 0, -8], [2.5, 8.0, -4.2]),
        # Cabeza de nieve (Y=9.4..15.8)
        make_cube([-3.5, 9.4, -3.5], [7.0, 6.4, 7.0], head_uv),
        # Nariz de zanahoria 3D sobresaliendo hacia -Z
        make_cube([-0.7, 11.7, -5.7], [1.4, 1.3, 2.4], carrot_uv),
        make_cube([-0.45, 11.95, -6.9], [0.9, 0.8, 1.3], carrot_uv),
        # Bracitos de rama inclinados
        make_cube([-8.8, 6.2, -0.5], [4.2, 1.0, 1.0], twig_uv, [0, 0, -24], [-4.8, 6.5, 0]),
        make_cube([4.6, 6.2, -0.5], [4.2, 1.0, 1.0], twig_uv, [0, 0, 24], [4.8, 6.5, 0]),
        # Sombrero de copa negro (Y=15.6..20.6)
        make_cube([-4.6, 15.6, -4.6], [9.2, 0.9, 9.2], hat_uv),
        make_cube([-3.2, 16.4, -3.2], [6.4, 4.2, 6.4], hat_uv),
    ]
    geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [{
            "description": {
                "identifier": "geometry.fcx_snowman_decor",
                "texture_width": 64, "texture_height": 64,
                "visible_bounds_width": 2, "visible_bounds_height": 2, "visible_bounds_offset": [0, 1, 0],
            },
            "bones": [{"name": "root", "pivot": [0, 0, 0], "cubes": cubes}],
        }],
    }
    save_json(os.path.join(RP_MODELS_BLK, "fcx_snowman_decor.geo.json"), geo)
    save_json(
        os.path.join(BP_BLOCKS, "fcx_snowman_decor.json"),
        make_block_bp(
            "fcx:snowman_decor", "Muñeco de Nieve Mini 3D", "geometry.fcx_snowman_decor",
            "fcx_snowman_decor", 2,
            {"origin": [-5, 0, -5], "size": [10, 16, 10]},
            {"origin": [-6, 0, -6], "size": [12, 16, 12]},
            "#EDF6FF",
        ),
    )


def build_candy_cane_lamp():
    """fcx:candy_cane_lamp — Poste de Bastón Luminoso (Y <= 22.8, light 14)."""
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # (0,0) 32x32: Bastón de caramelo franjas diagonales rojo brillante + blanco nieve nítidas con sombreado cilíndrico
    def cane_fn(x, y, ww, hh):
        n = hnoise(x, y, 401)
        band = (x + y) % 10
        if band < 5:
            c = (228, 22, 34) if band in (1, 2, 3) else (178, 14, 24)
        else:
            c = (254, 254, 255) if band in (6, 7, 8) else (216, 228, 244)
        # Sombreado cilíndrico con brillo especular lateral
        dx = abs((x + 0.5) / ww - 0.30)
        cyl = 1.12 - dx * 0.45
        return shade(c, cyl * (0.97 + (n % 3) * 0.015))
    paint_tile(px, 0, 0, 32, 32, cane_fn)

    # (32,0) 16x16: Base metálica oscura con nieve escarchada
    def base_fn(x, y, ww, hh):
        n = hnoise(x, y, 402)
        if y <= 3 + (n % 2):
            return shade((242, 248, 255), 0.96 + (n % 4) * 0.015)
        ao = 0.78 if (x in (0, 15) or y == 15) else 1.0
        return shade((44, 48, 58), ao * (0.90 + (n % 6) * 0.025))
    paint_tile(px, 32, 0, 16, 16, base_fn)

    # (48,0) 16x16: Farol dorado con vidrio brillante incandescente
    def lantern_fn(x, y, ww, hh):
        if x in (0, 1, 14, 15) or y in (0, 1, 14, 15) or x in (7, 8):
            return (224, 166, 34, 255) if (x in (1, 7) or y == 1) else (152, 102, 16, 255)
        dx = abs((x + 0.5) / ww - 0.5) * 2.0
        dy = abs((y + 0.5) / hh - 0.5) * 2.0
        d = min(1.0, math.sqrt(dx * dx + dy * dy))
        return blend((255, 255, 236), (255, 168, 28), d)
    paint_tile(px, 48, 0, 16, 16, lantern_fn)

    # (32,16) 16x16: Oro metálico
    paint_gold(px, 32, 16, 16, 16, 403)

    # (48,16) 16x16: Hojas verdes con bayas rojas en el soporte
    def bow_fn(x, y, ww, hh):
        n = hnoise(x, y, 404)
        if (x in (3, 4) and y in (5, 6)) or (x in (11, 12) and y in (8, 9)) or (x in (7, 8) and y in (3, 4)):
            return (255, 58, 66, 255) if (x % 2 == 1) else (196, 18, 28, 255)
        tones = [(18, 102, 42), (28, 138, 56), (44, 168, 72), (14, 78, 32)]
        ao = 0.78 if (y in (0, 15) or x in (0, 15)) else 1.0
        return shade(tones[n % len(tones)], ao)
    paint_tile(px, 48, 16, 16, 16, bow_fn)

    img.save(os.path.join(RP_BLOCKS_TEX, "candy_cane_lamp.png"), optimize=True)

    cane_uv = uniform_uv(0, 0, 32, 32)
    base_uv = uniform_uv(32, 0, 16, 16)
    lant_uv = uniform_uv(48, 0, 16, 16)
    gold_uv = uniform_uv(32, 16, 16, 16)
    bow_uv = uniform_uv(48, 16, 16, 16)

    cubes = [
        # Base con nieve (Y=0..2.2)
        make_cube([-3.8, 0.0, -3.8], [7.6, 1.4, 7.6], base_uv),
        make_cube([-2.6, 1.4, -2.6], [5.2, 1.0, 5.2], gold_uv),
        # Poste vertical de bastón (Y=2.4..19.4, desplazado +Z para centrar el conjunto)
        make_cube([-1.4, 2.4, 0.8], [2.8, 17.0, 2.8], cane_uv),
        # Curva superior del bastón (Y=19.2..22.6)
        make_cube([-1.4, 19.2, -1.6], [2.8, 2.8, 4.8], cane_uv),
        make_cube([-1.4, 19.8, -3.6], [2.8, 2.8, 2.8], cane_uv),
        make_cube([-1.4, 17.6, -4.6], [2.8, 3.2, 2.4], cane_uv),
        # Moño festivo en el poste
        make_cube([-2.8, 13.8, 0.3], [5.6, 1.6, 3.8], bow_uv),
        # Cadena dorada + Farolito luminoso colgando del gancho (Z=-3.4)
        make_cube([-0.4, 16.0, -3.8], [0.8, 2.0, 0.8], gold_uv),
        make_cube([-2.3, 15.2, -5.7], [4.6, 1.0, 4.6], gold_uv),
        make_cube([-2.0, 11.4, -5.4], [4.0, 3.8, 4.0], lant_uv),
        make_cube([-2.4, 10.6, -5.8], [4.8, 0.9, 4.8], gold_uv),
    ]
    geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [{
            "description": {
                "identifier": "geometry.fcx_candy_cane_lamp",
                "texture_width": 64, "texture_height": 64,
                "visible_bounds_width": 2, "visible_bounds_height": 2, "visible_bounds_offset": [0, 1, 0],
            },
            "bones": [{"name": "root", "pivot": [0, 0, 0], "cubes": cubes}],
        }],
    }
    save_json(os.path.join(RP_MODELS_BLK, "fcx_candy_cane_lamp.geo.json"), geo)
    save_json(
        os.path.join(BP_BLOCKS, "fcx_candy_cane_lamp.json"),
        make_block_bp(
            "fcx:candy_cane_lamp", "Poste de Bastón Luminoso", "geometry.fcx_candy_cane_lamp",
            "fcx_candy_cane_lamp", 14,
            {"origin": [-4, 0, -4], "size": [8, 16, 8]},
            {"origin": [-5, 0, -6], "size": [10, 16, 10]},
            "#E0323C",
        ),
    )


def build_candle_centerpiece():
    """fcx:candle_centerpiece — Centro de Mesa con Velas (Y <= 13.8, light 10)."""
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    # (0,0) 16x16: Follaje de pino en 4 tonos de verde con bayas rojas brillantes
    def pine_fn(x, y, ww, hh):
        n = hnoise(x, y, 501)
        if (x in (2, 3, 4) and y in (3, 4, 5)) or (x in (10, 11, 12) and y in (9, 10, 11)):
            if (x == 3 and y == 3) or (x == 11 and y == 9):
                return (255, 178, 178, 255)
            return (242, 26, 36, 255) if ((x + y) % 2 == 0) else (174, 14, 22, 255)
        tones = [(14, 72, 32), (24, 108, 46), (38, 142, 62), (56, 168, 76)]
        c = tones[n % len(tones)]
        ao = 0.74 if (y >= hh - 2 or x in (0, 15)) else 1.0
        return shade(c, ao)
    paint_tile(px, 0, 0, 16, 16, pine_fn)

    # (16,0) 16x16: Bandeja dorada
    paint_gold(px, 16, 0, 16, 16, 502)

    # (32,0), (48,0), (0,16): Velas con cera derritiéndose + gradiente cálido cerca de la mecha
    def wax_fn(base_rgb, drip_rgb, warm_rgb, seed):
        def fn(x, y, ww, hh):
            n = hnoise(x, y, seed)
            drip_h = 3 + ((x * 7 + seed) % 6)
            if y <= 2:
                return shade(warm_rgb, 1.04 - y * 0.05)
            if y < drip_h:
                if y == drip_h - 1:
                    return shade(drip_rgb, 0.78)  # borde sombreado de gota
                return shade(drip_rgb, 1.02 + (n % 4) * 0.015)
            cyl = 0.82 + 0.24 * (1.0 - abs((x + 0.5) / ww - 0.32) * 1.4)
            ao = 0.72 if y >= hh - 2 else 1.0
            return shade(base_rgb, cyl * ao)
        return fn
    paint_tile(px, 32, 0, 16, 16, wax_fn((208, 24, 36), (248, 118, 122), (255, 210, 142), 503))
    paint_tile(px, 48, 0, 16, 16, wax_fn((244, 234, 212), (255, 252, 244), (255, 240, 186), 504))
    paint_tile(px, 0, 16, 16, 16, wax_fn((232, 174, 38), (255, 232, 126), (255, 248, 188), 505))

    # (16,16) 16x16: Flama con núcleo blanco incandescente
    def flame_fn(x, y, ww, hh):
        dx = abs((x + 0.5) / ww - 0.5) * 2.0
        dy = abs((y + 0.5) / hh - 0.58) * 2.0
        d = min(1.0, math.sqrt(dx * dx + dy * dy))
        if d < 0.35:
            return (255, 255, 248, 255)
        return blend((255, 232, 108), (255, 118, 12), (d - 0.35) / 0.65)
    paint_tile(px, 16, 16, 16, 16, flame_fn)

    img.save(os.path.join(RP_BLOCKS_TEX, "candle_centerpiece.png"), optimize=True)

    pine_uv = uniform_uv(0, 0, 16, 16)
    gold_uv = uniform_uv(16, 0, 16, 16)
    c_red = uniform_uv(32, 0, 16, 16)
    c_wht = uniform_uv(48, 0, 16, 16)
    c_gld = uniform_uv(0, 16, 16, 16)
    flm = uniform_uv(16, 16, 16, 16)

    cubes = [
        # Bandeja dorada central (Y=0..1.2)
        make_cube([-5.5, 0.0, -5.5], [11.0, 1.1, 11.0], gold_uv),
        # Corona baja de pino y bayas alrededor (Y=0.6..3.2)
        make_cube([-6.6, 0.6, -6.6], [13.2, 2.4, 2.4], pine_uv),
        make_cube([-6.6, 0.6, 4.2], [13.2, 2.4, 2.4], pine_uv),
        make_cube([-6.6, 0.6, -4.2], [2.4, 2.4, 8.4], pine_uv),
        make_cube([4.2, 0.6, -4.2], [2.4, 2.4, 8.4], pine_uv),
        make_cube([-5.6, 0.8, -5.6], [11.2, 2.2, 11.2], pine_uv, [0, 45, 0], [0, 1.9, 0]),
        # Vela Blanca Alta (centro-atrás, Y=1.1..11.4 + flama 13.4)
        make_cube([-1.4, 1.1, 0.2], [2.8, 10.3, 2.8], c_wht),
        make_cube([-0.6, 11.4, 1.0], [1.2, 2.2, 1.2], flm),
        # Vela Roja Media (izquierda-frente, Y=1.1..9.2 + flama 11.1)
        make_cube([-4.2, 1.1, -3.4], [2.6, 8.1, 2.6], c_red),
        make_cube([-3.5, 9.2, -2.7], [1.2, 2.0, 1.2], flm),
        # Vela Dorada Baja (derecha-frente, Y=1.1..7.5 + flama 9.4)
        make_cube([1.6, 1.1, -3.0], [2.5, 6.4, 2.5], c_gld),
        make_cube([2.25, 7.5, -2.35], [1.2, 1.9, 1.2], flm),
    ]
    geo = {
        "format_version": "1.12.0",
        "minecraft:geometry": [{
            "description": {
                "identifier": "geometry.fcx_candle_centerpiece",
                "texture_width": 64, "texture_height": 64,
                "visible_bounds_width": 2, "visible_bounds_height": 2, "visible_bounds_offset": [0, 1, 0],
            },
            "bones": [{"name": "root", "pivot": [0, 0, 0], "cubes": cubes}],
        }],
    }
    save_json(os.path.join(RP_MODELS_BLK, "fcx_candle_centerpiece.geo.json"), geo)
    save_json(
        os.path.join(BP_BLOCKS, "fcx_candle_centerpiece.json"),
        make_block_bp(
            "fcx:candle_centerpiece", "Centro de Mesa con Velas", "geometry.fcx_candle_centerpiece",
            "fcx_candle_centerpiece", 10,
            {"origin": [-7, 0, -7], "size": [14, 12, 14]},
            {"origin": [-7, 0, -7], "size": [14, 14, 14]},
            "#D8A428",
        ),
    )


# =========================================================================
# 3. 7 ÍCONOS PIXEL-ART 16x16 (Piñata + 6 Comidas de Posada) + BP ITEMS
# =========================================================================

def draw_pixel_icon(rows, palette, out_path):
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = img.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != "." and ch in palette:
                px[x, y] = palette[ch]
    img.save(out_path, optimize=True)


def build_icons_and_food_items():
    # 1) Piñata de 7 picos (16x16)
    draw_pixel_icon([
        ".......KK.......",
        ".......TT.......",
        "..RR..KGGK..BB..",
        "..rRRKGGGGKBBb..",
        "...RRKYYYYKBB...",
        "....KPPYYPPK....",
        ".OOOKPRGGBPKMMM.",
        ".oOOKPGYYRPKMMm.",
        "..OOKPBBGRPKMM..",
        "....KYYYYYYK....",
        "...PPKRRRRKGG...",
        "..pPP.KRRK.GGg..",
        "..PP...KK...GG..",
        ".y......o......c",
        "................",
        "................",
    ], {
        "K": (42, 28, 22, 255), "T": (204, 164, 96, 255),
        "R": (228, 34, 46, 255), "r": (176, 20, 32, 255),
        "G": (30, 164, 68, 255), "g": (20, 118, 48, 255),
        "B": (38, 122, 232, 255), "b": (24, 84, 178, 255),
        "Y": (248, 206, 46, 255), "y": (255, 232, 112, 255),
        "P": (236, 42, 134, 255), "p": (184, 24, 98, 255),
        "O": (244, 124, 28, 255), "o": (196, 86, 16, 255),
        "M": (154, 52, 212, 255), "m": (108, 32, 158, 255),
        "c": (88, 218, 252, 255),
    }, os.path.join(RP_ITEMS_TEX, "fcx_pinata_estrella.png"))

    # 2) Ponche Navideño (jarrito de barro con vapor, tejocote y caña)
    draw_pixel_icon([
        "......S...S.....",
        ".....S...S......",
        "..........C.....",
        "....KKKKKKCK....",
        "...KRRYYRRCWK...",
        "...KRRRRRRRWK...",
        "...KBBBBBBBBKK..",
        "...KBbGGGGbB.BK.",
        "...KBbBBBBbB.BK.",
        "...KBBWWWWBBKK..",
        "...KBBBBBBBBK...",
        "...KBBbBBbBBK...",
        "....KBBBBBBK....",
        ".....KKKKKK.....",
        "................",
        "................",
    ], {
        "K": (58, 28, 18, 255), "S": (235, 242, 252, 210),
        "C": (182, 116, 54, 255), "R": (198, 36, 42, 255),
        "Y": (244, 186, 42, 255), "W": (248, 238, 212, 255),
        "B": (176, 86, 42, 255), "b": (136, 62, 28, 255),
        "G": (36, 138, 62, 255),
    }, os.path.join(RP_ITEMS_TEX, "fcx_ponche_navideno.png"))

    # 3) Chocolate Caliente (taza roja con crema y malvaviscos)
    draw_pixel_icon([
        "......S..S......",
        ".....S..S.......",
        "....WWWWWW......",
        "...KWWmmWWK.....",
        "...KCCCCCCK.....",
        "...KRRRRRRRKK...",
        "...KRrWWWWrR.RK.",
        "...KRrRGGrrR.RK.",
        "...KRRWWWWWRKK..",
        "...KRRRRRRRK....",
        "...KRrRRRRrK....",
        "....KRRRRRK.....",
        ".....KKKKK......",
        "................",
        "................",
        "................",
    ], {
        "K": (52, 22, 22, 255), "S": (240, 246, 255, 200),
        "W": (252, 248, 244, 255), "m": (242, 224, 228, 255),
        "C": (106, 56, 28, 255), "R": (208, 28, 38, 255),
        "r": (158, 18, 28, 255), "G": (32, 152, 58, 255),
    }, os.path.join(RP_ITEMS_TEX, "fcx_chocolate_caliente.png"))

    # 4) Buñuelo con Miel (disco crujiente dorado con miel brillante y azúcar)
    draw_pixel_icon([
        "................",
        ".....KKKKKK.....",
        "...KKGGGGGGKK...",
        "..KGGHHGGHHGGK..",
        ".KGGHWWWWWHGGGK.",
        ".KGHHGHHGGHHGGK.",
        ".KGGHGGHHGHHGGK.",
        ".KGHHGWWWWGHGGK.",
        ".KGGHHGGHHGGHGK.",
        ".KGGGHGGHHGGGGK.",
        "..KGGGGHHGGGGK..",
        "..KgggGGGGgggK..",
        "...KKggggggKK...",
        ".....KKKKKK.....",
        "................",
        "................",
    ], {
        "K": (98, 52, 18, 255), "G": (218, 152, 58, 255),
        "g": (176, 112, 34, 255), "H": (246, 186, 36, 255),
        "W": (255, 244, 212, 255),
    }, os.path.join(RP_ITEMS_TEX, "fcx_bunuelo.png"))

    # 5) Tamal Navideño (hoja de maíz con listón y salsa roja)
    draw_pixel_icon([
        "................",
        "..........KKK...",
        ".........KLLLK..",
        ".......KKLMMMK..",
        "......KLMRRRMK..",
        ".....KLMRRRMLK..",
        "....KLLMRRMLK...",
        "...KLLKKKLLK....",
        "..KLLKTTKLLK....",
        "..KLKTTKLLK.....",
        ".KLLKKKLLK......",
        ".KLLLLLLK.......",
        "..KllllK........",
        "..KKKKK.........",
        "................",
        "................",
    ], {
        "K": (84, 62, 24, 255), "L": (222, 198, 114, 255),
        "l": (178, 152, 76, 255), "M": (246, 232, 178, 255),
        "R": (208, 42, 32, 255), "T": (196, 146, 56, 255),
    }, os.path.join(RP_ITEMS_TEX, "fcx_tamal_navideno.png"))

    # 6) Pavo Horneado (pavo dorado en plato festivo con hierbas)
    draw_pixel_icon([
        "................",
        "................",
        ".....KKKKK......",
        "...KKBBBBBK.....",
        "..KBBHHBBBbK....",
        ".KBBHBBBBBBbKWK.",
        ".KBBBBBBBBbbKWWK",
        ".KBBBBBBBBbbKK..",
        ".KGGbBBBBbGGK...",
        "KWWGGGGGGGGWWK..",
        "KWWWWWWWWWWWWK..",
        ".KwwwwwwwwwwK...",
        "..KKKKKKKKKK....",
        "................",
        "................",
        "................",
    ], {
        "K": (68, 34, 18, 255), "B": (188, 102, 34, 255),
        "b": (142, 68, 20, 255), "H": (236, 162, 72, 255),
        "W": (248, 246, 240, 255), "w": (198, 204, 214, 255),
        "G": (38, 148, 56, 255),
    }, os.path.join(RP_ITEMS_TEX, "fcx_pavo_horneado.png"))

    # 7) Rosca de Reyes (rebanada con fruta cristalizada roja/verde y azúcar)
    draw_pixel_icon([
        "................",
        "................",
        "....KKKKKKKK....",
        "..KKBWWWWWWBKK..",
        ".KBBGGRRWWGGBBK.",
        ".KBBGGRRWWGGBBK.",
        "KBBBBBWWBBBBBBBK",
        "KBBBYYYYYYYYBBBK",
        "KBBYYYYYYYYYYBBK",
        ".KbbYYYYYYYYbbK.",
        ".KbbYYYYYYYYbbK.",
        "..KKbbbbbbbbKK..",
        "....KKKKKKKK....",
        "................",
        "................",
        "................",
    ], {
        "K": (92, 48, 20, 255), "B": (208, 134, 52, 255),
        "b": (162, 96, 32, 255), "Y": (248, 224, 152, 255),
        "W": (254, 250, 242, 255), "G": (36, 166, 62, 255),
        "R": (222, 34, 46, 255),
    }, os.path.join(RP_ITEMS_TEX, "fcx_rosca_reyes.png"))

    food_specs = [
        ("fcx:ponche_navideno", "Ponche Navideño", "fcx_ponche_navideno", "drink", 4, 0.6, 16),
        ("fcx:chocolate_caliente", "Chocolate Caliente", "fcx_chocolate_caliente", "drink", 4, 0.6, 16),
        ("fcx:bunuelo", "Buñuelo con Miel", "fcx_bunuelo", "eat", 5, 0.6, 64),
        ("fcx:tamal_navideno", "Tamal Navideño", "fcx_tamal_navideno", "eat", 8, 0.8, 32),
        ("fcx:pavo_horneado", "Pavo Horneado", "fcx_pavo_horneado", "eat", 10, 1.0, 16),
        ("fcx:rosca_reyes", "Rosca de Reyes", "fcx_rosca_reyes", "eat", 6, 0.7, 32),
    ]
    for item_id, display_name, icon_key, anim, nut, sat, stack in food_specs:
        fname = item_id.replace(":", "_") + ".json"
        save_json(os.path.join(BP_ITEMS, fname), {
            "format_version": "1.21.50",
            "minecraft:item": {
                "description": {
                    "identifier": item_id,
                    "menu_category": {"category": "items"},
                },
                "components": {
                    "minecraft:display_name": {"value": display_name},
                    "minecraft:max_stack_size": stack,
                    "minecraft:icon": icon_key,
                    "minecraft:use_modifiers": {
                        "use_duration": 1.3,
                        "movement_modifier": 0.35,
                    },
                    "minecraft:use_animation": anim,
                    "minecraft:food": {
                        "nutrition": nut,
                        "saturation_modifier": sat,
                        "can_always_eat": True,
                    },
                },
            },
        })


# =========================================================================
# 4. REGISTRAR TEXTURAS, BLOQUES, RECETAS Y TRADUCCIONES
# =========================================================================

def merge_rp_registries():
    # terrain_texture.json
    tt_path = os.path.join(RP_DIR, "textures", "terrain_texture.json")
    tt = json.load(open(tt_path, encoding="utf-8"))
    for k, rel in [
        ("fcx_nutcracker_decor", "textures/blocks/fcx/nutcracker_decor"),
        ("fcx_snowman_decor", "textures/blocks/fcx/snowman_decor"),
        ("fcx_candy_cane_lamp", "textures/blocks/fcx/candy_cane_lamp"),
        ("fcx_candle_centerpiece", "textures/blocks/fcx/candle_centerpiece"),
    ]:
        tt["texture_data"][k] = {"textures": [rel]}
    save_json(tt_path, tt)

    # blocks.json
    bj_path = os.path.join(RP_DIR, "blocks.json")
    bj = json.load(open(bj_path, encoding="utf-8"))
    bj["fcx:nutcracker_decor"] = {"sound": "wood"}
    bj["fcx:snowman_decor"] = {"sound": "snow"}
    bj["fcx:candy_cane_lamp"] = {"sound": "glass"}
    bj["fcx:candle_centerpiece"] = {"sound": "wood"}
    save_json(bj_path, bj)

    # item_texture.json
    it_path = os.path.join(RP_DIR, "textures", "item_texture.json")
    it = json.load(open(it_path, encoding="utf-8"))
    for k in [
        "fcx_pinata_estrella",
        "fcx_ponche_navideno",
        "fcx_chocolate_caliente",
        "fcx_bunuelo",
        "fcx_tamal_navideno",
        "fcx_pavo_horneado",
        "fcx_rosca_reyes",
    ]:
        it["texture_data"][k] = {"textures": [f"textures/items/{k}"]}
    save_json(it_path, it)


def build_recipes():
    shaped = [
        ("fcx:pinata_estrella", [" S ", "RPY", " B "], {
            "S": {"item": "minecraft:string"},
            "R": {"item": "minecraft:red_dye"},
            "P": {"item": "minecraft:paper"},
            "Y": {"item": "minecraft:yellow_dye"},
            "B": {"item": "minecraft:sugar"},
        }, "minecraft:paper", 1),
        ("fcx:nutcracker_decor", [" B ", "GRG", " W "], {
            "B": {"item": "minecraft:black_wool"},
            "G": {"item": "minecraft:gold_nugget"},
            "R": {"item": "minecraft:red_wool"},
            "W": {"item": "minecraft:oak_planks"},
        }, "minecraft:red_wool", 1),
        ("fcx:snowman_decor", [" B ", "CSC", " S "], {
            "B": {"item": "minecraft:black_wool"},
            "C": {"item": "minecraft:carrot"},
            "S": {"item": "minecraft:snow"},
        }, "minecraft:snow", 1),
        ("fcx:candy_cane_lamp", [" CL", " C ", " G "], {
            "C": {"item": "fcx:candy_cane"},
            "L": {"item": "minecraft:lantern"},
            "G": {"item": "minecraft:gold_nugget"},
        }, "minecraft:lantern", 1),
        ("fcx:candle_centerpiece", ["CCC", "LGL"], {
            "C": {"item": "minecraft:candle"},
            "L": {"item": "minecraft:spruce_leaves"},
            "G": {"item": "minecraft:gold_nugget"},
        }, "minecraft:candle", 1),
        ("fcx:ponche_navideno", [" A ", "SGC", " B "], {
            "A": {"item": "minecraft:apple"},
            "S": {"item": "minecraft:sugar"},
            "G": {"item": "minecraft:sweet_berries"},
            "C": {"item": "minecraft:sugar_cane"},
            "B": {"item": "minecraft:glass_bottle"},
        }, "minecraft:apple", 2),
        ("fcx:chocolate_caliente", [" C ", "SMS", " B "], {
            "C": {"item": "minecraft:cocoa_beans"},
            "S": {"item": "minecraft:sugar"},
            "M": {"item": "minecraft:milk_bucket"},
            "B": {"item": "minecraft:glass_bottle"},
        }, "minecraft:cocoa_beans", 2),
        ("fcx:bunuelo", [" S ", "WEW", " S "], {
            "S": {"item": "minecraft:sugar"},
            "W": {"item": "minecraft:wheat"},
            "E": {"item": "minecraft:egg"},
        }, "minecraft:wheat", 3),
        ("fcx:tamal_navideno", [" P ", "WMW", " R "], {
            "P": {"item": "minecraft:paper"},
            "W": {"item": "minecraft:wheat"},
            "M": {"item": "minecraft:cooked_porkchop"},
            "R": {"item": "minecraft:beetroot"},
        }, "minecraft:cooked_porkchop", 2),
        ("fcx:pavo_horneado", [" A ", "CCC", " B "], {
            "A": {"item": "minecraft:apple"},
            "C": {"item": "minecraft:cooked_chicken"},
            "B": {"item": "minecraft:bread"},
        }, "minecraft:cooked_chicken", 1),
        ("fcx:rosca_reyes", ["SWS", "WEW", "GBG"], {
            "S": {"item": "minecraft:sugar"},
            "W": {"item": "minecraft:wheat"},
            "E": {"item": "minecraft:egg"},
            "G": {"item": "minecraft:sweet_berries"},
            "B": {"item": "minecraft:apple"},
        }, "minecraft:wheat", 2),
    ]
    for res_id, pattern, key, unlock_item, count in shaped:
        fname = res_id.replace(":", "_") + ".json"
        save_json(os.path.join(BP_RECIPES, fname), {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": res_id},
                "tags": ["crafting_table"],
                "pattern": pattern,
                "key": key,
                "unlock": [{"item": unlock_item}],
                "result": {"item": res_id, "count": count},
            },
        })


def merge_lang_files():
    es_entries = [
        ("item.fcx:pinata_estrella", "Piñata de Posada (7 Picos)"),
        ("item.fcx:pinata_estrella.name", "Piñata de Posada (7 Picos)"),
        ("entity.fcx:pinata_estrella.name", "Piñata de Posada"),
        ("tile.fcx:nutcracker_decor.name", "Cascanueces 3D"),
        ("tile.fcx:snowman_decor.name", "Muñeco de Nieve Mini 3D"),
        ("tile.fcx:candy_cane_lamp.name", "Poste de Bastón Luminoso"),
        ("tile.fcx:candle_centerpiece.name", "Centro de Mesa con Velas"),
        ("item.fcx:ponche_navideno", "Ponche Navideño"),
        ("item.fcx:ponche_navideno.name", "Ponche Navideño"),
        ("item.fcx:chocolate_caliente", "Chocolate Caliente"),
        ("item.fcx:chocolate_caliente.name", "Chocolate Caliente"),
        ("item.fcx:bunuelo", "Buñuelo con Miel"),
        ("item.fcx:bunuelo.name", "Buñuelo con Miel"),
        ("item.fcx:tamal_navideno", "Tamal Navideño"),
        ("item.fcx:tamal_navideno.name", "Tamal Navideño"),
        ("item.fcx:pavo_horneado", "Pavo Horneado"),
        ("item.fcx:pavo_horneado.name", "Pavo Horneado"),
        ("item.fcx:rosca_reyes", "Rosca de Reyes"),
        ("item.fcx:rosca_reyes.name", "Rosca de Reyes"),
    ]
    en_entries = [
        ("item.fcx:pinata_estrella", "Posada Star Piñata"),
        ("item.fcx:pinata_estrella.name", "Posada Star Piñata"),
        ("entity.fcx:pinata_estrella.name", "Posada Piñata"),
        ("tile.fcx:nutcracker_decor.name", "3D Nutcracker"),
        ("tile.fcx:snowman_decor.name", "Mini 3D Snowman"),
        ("tile.fcx:candy_cane_lamp.name", "Candy Cane Lamp Post"),
        ("tile.fcx:candle_centerpiece.name", "Candle Centerpiece"),
        ("item.fcx:ponche_navideno", "Christmas Fruit Punch"),
        ("item.fcx:ponche_navideno.name", "Christmas Fruit Punch"),
        ("item.fcx:chocolate_caliente", "Hot Chocolate"),
        ("item.fcx:chocolate_caliente.name", "Hot Chocolate"),
        ("item.fcx:bunuelo", "Honey Buñuelo"),
        ("item.fcx:bunuelo.name", "Honey Buñuelo"),
        ("item.fcx:tamal_navideno", "Christmas Tamale"),
        ("item.fcx:tamal_navideno.name", "Christmas Tamale"),
        ("item.fcx:pavo_horneado", "Roasted Turkey"),
        ("item.fcx:pavo_horneado.name", "Roasted Turkey"),
        ("item.fcx:rosca_reyes", "Three Kings Bread"),
        ("item.fcx:rosca_reyes.name", "Three Kings Bread"),
    ]

    for base in (RP_TEXTS, BP_TEXTS):
        for fname, entries in [("es_MX.lang", es_entries), ("es_ES.lang", es_entries), ("en_US.lang", en_entries)]:
            lp = os.path.join(base, fname)
            lines = []
            existing = {}
            if os.path.exists(lp):
                for raw in open(lp, encoding="utf-8").read().splitlines():
                    if "=" in raw:
                        k, v = raw.split("=", 1)
                        existing[k] = v
                    elif raw.strip():
                        lines.append(raw)
            for k, v in entries:
                existing[k] = v
            out = [f"{k}={v}" for k, v in existing.items()]
            with open(lp, "w", encoding="utf-8", newline="\n") as f:
                f.write("\n".join(out) + "\n")


# =========================================================================
# 5. MINI-RENDERIZADOR ISOMÉTRICO 3D QA (docs/qa_audit/phase7b_posada.png)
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


def sample_face_color(img, uv_entry, tex_w, tex_h):
    if not uv_entry:
        return (200, 200, 200)
    u, v = uv_entry["uv"]
    uw, vh = uv_entry["uv_size"]
    x0 = max(0, min(img.width - 1, int(u * img.width / tex_w)))
    y0 = max(0, min(img.height - 1, int(v * img.height / tex_h)))
    x1 = max(x0 + 1, min(img.width, int((u + uw) * img.width / tex_w)))
    y1 = max(y0 + 1, min(img.height, int((v + vh) * img.height / tex_h)))
    crop = img.crop((x0, y0, x1, y1))
    rs, gs, bs, cnt = 0, 0, 0, 0
    for r, g, b, a in crop.getdata():
        if a > 30:
            rs += r; gs += g; bs += b; cnt += 1
    if cnt == 0:
        return None
    return (rs // cnt, gs // cnt, bs // cnt)


def render_model_tile(models_and_textures, width=240, height=240, yaw_deg=35, pitch_deg=18):
    """Renderizador 3D isométrico con mapeo de textura per-texel (sin promediado plano)."""
    canvas = Image.new("RGBA", (width, height), (18, 22, 32, 255))
    draw = ImageDraw.Draw(canvas)

    yaw = math.radians(yaw_deg)
    pitch = math.radians(pitch_deg)
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)

    def cam_xform(pt):
        x, y, z = pt
        x1 = x * cy - z * sy
        z1 = x * sy + z * cy
        y2 = y * cp - z1 * sp
        z2 = y * sp + z1 * cp
        return (x1, y2, z2)

    # Orden de vértices para que (u0,v0) sea esquina superior izquierda de cada cara
    FACE_VERTS = {
        "north": (3, 2, 1, 0),
        "south": (6, 7, 4, 5),
        "west":  (7, 3, 0, 4),
        "east":  (2, 6, 5, 1),
        "up":    (7, 6, 2, 3),
        "down":  (0, 1, 5, 4),
    }
    FACE_SHADE = {"up": 1.06, "north": 0.98, "east": 0.90, "west": 0.82, "south": 0.76, "down": 0.64}

    all_quads = []
    min_x = min_y = 1e9
    max_x = max_y = -1e9

    for geo_dict, img, bone_offsets in models_and_textures:
        g = geo_dict["minecraft:geometry"][0] if "minecraft:geometry" in geo_dict else list(geo_dict.values())[1]
        tw = g.get("description", {}).get("texture_width", g.get("texturewidth", 64))
        th = g.get("description", {}).get("texture_height", g.get("textureheight", 64))
        for b in g.get("bones", []):
            bname = b.get("name", "")
            dy_off = (bone_offsets or {}).get(bname, 0.0)
            for c in b.get("cubes", []):
                ox, oy, oz = c["origin"]
                sx, sy_, sz = c["size"]
                inf = float(c.get("inflate", 0.0) or 0.0)
                ox -= inf; oy -= inf; oz -= inf
                sx += 2 * inf; sy_ += 2 * inf; sz += 2 * inf
                verts = [
                    (ox, oy, oz), (ox + sx, oy, oz), (ox + sx, oy + sy_, oz), (ox, oy + sy_, oz),
                    (ox, oy, oz + sz), (ox + sx, oy, oz + sz), (ox + sx, oy + sy_, oz + sz), (ox, oy + sy_, oz + sz),
                ]
                rot = c.get("rotation")
                piv = c.get("pivot", [ox + sx / 2, oy + sy_ / 2, oz + sz / 2])
                verts = [rot_pt(v, rot, piv) for v in verts]
                if dy_off:
                    verts = [(v[0], v[1] + dy_off, v[2]) for v in verts]
                cv = [cam_xform(v) for v in verts]
                for v in cv:
                    min_x = min(min_x, v[0]); max_x = max(max_x, v[0])
                    min_y = min(min_y, v[1]); max_y = max(max_y, v[1])
                uv = c.get("uv")
                for fname, idxs in FACE_VERTS.items():
                    pts = [cv[i] for i in idxs]
                    depth = sum(p[2] for p in pts) / 4.0
                    if isinstance(uv, dict) and fname in uv:
                        u0, v0 = uv[fname]["uv"]
                        us, vs = uv[fname]["uv_size"]
                    elif isinstance(uv, list):
                        # Box UV aproximado para mobs vanilla (ej. Enderman)
                        u_base, v_base = uv
                        isx, isy, isz = max(1, int(round(sx))), max(1, int(round(sy_))), max(1, int(round(sz)))
                        if fname == "north":
                            u0, v0, us, vs = u_base + isz, v_base + isz, isx, isy
                        elif fname == "south":
                            u0, v0, us, vs = u_base + isz + isx + isz, v_base + isz, isx, isy
                        elif fname == "east":
                            u0, v0, us, vs = u_base + isz + isx, v_base + isz, isz, isy
                        elif fname == "west":
                            u0, v0, us, vs = u_base, v_base + isz, isz, isy
                        elif fname == "up":
                            u0, v0, us, vs = u_base + isz, v_base, isx, isz
                        else:
                            u0, v0, us, vs = u_base + isz + isx, v_base, isx, isz
                    else:
                        continue
                    all_quads.append((depth, pts, img, (u0, v0, us, vs), tw, th, FACE_SHADE[fname]))

    if not all_quads:
        return canvas

    span_x = max(1.0, max_x - min_x)
    span_y = max(1.0, max_y - min_y)
    scale = min((width - 24) / span_x, (height - 28) / span_y)
    cx = (min_x + max_x) * 0.5
    cy_m = (min_y + max_y) * 0.5

    all_quads.sort(key=lambda t: t[0])
    for _, pts, img, (u0, v0, us, vs), tw, th, sh in all_quads:
        p2 = [(width * 0.5 + (p[0] - cx) * scale, height * 0.5 - (p[1] - cy_m) * scale) for p in pts]
        steps_u = max(4, min(16, abs(int(round(us)))))
        steps_v = max(4, min(16, abs(int(round(vs)))))
        sx_scale = img.width / tw
        sy_scale = img.height / th
        for iv in range(steps_v):
            tv0 = iv / steps_v
            tv1 = (iv + 1) / steps_v
            for iu in range(steps_u):
                tu0 = iu / steps_u
                tu1 = (iu + 1) / steps_u

                def bilerp(tu, tv):
                    tx0 = p2[0][0] * (1 - tu) + p2[1][0] * tu
                    ty0 = p2[0][1] * (1 - tu) + p2[1][1] * tu
                    tx1 = p2[3][0] * (1 - tu) + p2[2][0] * tu
                    ty1 = p2[3][1] * (1 - tu) + p2[2][1] * tu
                    return (tx0 * (1 - tv) + tx1 * tv, ty0 * (1 - tv) + ty1 * tv)

                su = max(0, min(img.width - 1, int((u0 + (tu0 + tu1) * 0.5 * us) * sx_scale)))
                sv = max(0, min(img.height - 1, int((v0 + (tv0 + tv1) * 0.5 * vs) * sy_scale)))
                r, g, b, a = img.getpixel((su, sv))
                if a < 24:
                    continue
                poly = [bilerp(tu0, tv0), bilerp(tu1, tv0), bilerp(tu1, tv1), bilerp(tu0, tv1)]
                draw.polygon(poly, fill=(clamp(r * sh), clamp(g * sh), clamp(b * sh), 255))
    return canvas


def build_qa_sheet():
    # 5 modelos pulidos (frontal + trasera + atlas 64x64) + Enderman verificado (frontal + trasera)
    models = [
        ("Piñata 7 Picos", os.path.join(RP_MODELS_ENT, "fcx_pinata_estrella.geo.json"), os.path.join(RP_ENTITY_TEX, "pinata_estrella.png")),
        ("Cascanueces 3D", os.path.join(RP_MODELS_BLK, "fcx_nutcracker_decor.geo.json"), os.path.join(RP_BLOCKS_TEX, "nutcracker_decor.png")),
        ("Muñeco Nieve 3D", os.path.join(RP_MODELS_BLK, "fcx_snowman_decor.geo.json"), os.path.join(RP_BLOCKS_TEX, "snowman_decor.png")),
        ("Poste Bastón", os.path.join(RP_MODELS_BLK, "fcx_candy_cane_lamp.geo.json"), os.path.join(RP_BLOCKS_TEX, "candy_cane_lamp.png")),
        ("Centro Velas", os.path.join(RP_MODELS_BLK, "fcx_candle_centerpiece.geo.json"), os.path.join(RP_BLOCKS_TEX, "candle_centerpiece.png")),
    ]

    cols = 6
    tw, th = 240, 260
    sheet = Image.new("RGBA", (cols * tw + 20, 2 * th + 200), (14, 17, 25, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((14, 10), "FCX Navidad Fase 7C - QA 3D Texturizado (4 Bloques Pulidos + Pinata + Enderman Base Pose)", fill=(246, 206, 78, 255))

    for idx, (label, geo_p, tex_p) in enumerate(models):
        g = json.load(open(geo_p, encoding="utf-8"))
        im = Image.open(tex_p).convert("RGBA")
        front = render_model_tile([(g, im, {})], tw - 12, th - 36, yaw_deg=215, pitch_deg=18)
        back = render_model_tile([(g, im, {})], tw - 12, th - 36, yaw_deg=35, pitch_deg=18)
        sheet.paste(front, (10 + idx * tw, 36))
        draw.text((16 + idx * tw, 36 + th - 30), f"{label} (F)", fill=(230, 236, 246, 255))
        sheet.paste(back, (10 + idx * tw, 36 + th))
        draw.text((16 + idx * tw, 36 + 2 * th - 30), f"{label} (T)", fill=(180, 196, 220, 255))
        # Atlas 64x64 escalado 2x (128x128)
        at = im.resize((128, 128), Image.NEAREST)
        ax = 10 + idx * tw + (tw - 140) // 2
        ay = 36 + 2 * th + 12
        draw.rectangle([ax - 4, ay - 4, ax + 132, ay + 132], fill=(24, 28, 40, 255), outline=(66, 76, 102, 255))
        sheet.paste(at, (ax, ay), at)
        draw.text((ax, ay + 136), f"Atlas {label}", fill=(196, 208, 226, 255))

    # Columna 5: Enderman con pose real (head +14 Y en vanilla y overlay; hat ya en 38..45 -> offset 0)
    em_geo_p = os.path.join(ROOT, ".tmp", "bedrock-samples", "resource_pack", "models", "entity", "enderman.geo.json")
    em_tex_p = os.path.join(ROOT, ".tmp", "bedrock-samples", "resource_pack", "textures", "entity", "enderman", "enderman.tga")
    all_mobs_geo = json.load(open(os.path.join(RP_MODELS_ENT, "fcx_mobs_christmas_3d.geo.json"), encoding="utf-8"))
    em_hat_geo = {"minecraft:geometry": [g for g in all_mobs_geo["minecraft:geometry"] if g["description"]["identifier"] == "geometry.fcx_xmas_3d_enderman"]}
    atlas_im = Image.open(os.path.join(RP_ENTITY_TEX, "mob_christmas_accessories.png")).convert("RGBA")

    if os.path.exists(em_geo_p) and os.path.exists(em_tex_p):
        em_van = json.load(open(em_geo_p, encoding="utf-8"))
        em_im = Image.open(em_tex_p).convert("RGBA")
        em_f = render_model_tile([(em_van, em_im, {"head": 14.0}), (em_hat_geo, atlas_im, {"head": 14.0})], tw - 12, th - 36, yaw_deg=215, pitch_deg=14)
        em_b = render_model_tile([(em_van, em_im, {"head": 14.0}), (em_hat_geo, atlas_im, {"head": 14.0})], tw - 12, th - 36, yaw_deg=35, pitch_deg=14)
        sheet.paste(em_f, (10 + 5 * tw, 36))
        draw.text((16 + 5 * tw, 36 + th - 30), "Enderman BasePose (F)", fill=(116, 232, 168, 255))
        sheet.paste(em_b, (10 + 5 * tw, 36 + th))
        draw.text((16 + 5 * tw, 36 + 2 * th - 30), "Enderman BasePose (T)", fill=(116, 232, 168, 255))

    out_qa = os.path.join(DOCS_QA, "phase7c_posada_polish.png")
    sheet.save(out_qa, optimize=True)
    print(f"[OK] Preview QA Fase 7C Posada Polish generado: {out_qa}")


def main():
    build_pinata()
    build_nutcracker()
    build_snowman()
    build_candy_cane_lamp()
    build_candle_centerpiece()
    build_icons_and_food_items()
    merge_rp_registries()
    build_recipes()
    merge_lang_files()
    build_qa_sheet()
    print("[OK] Fase 7B assets generados (Pinata 7 picos + 4 bloques 3D + 6 comidas + 11 recetas + langs).")


if __name__ == "__main__":
    main()
