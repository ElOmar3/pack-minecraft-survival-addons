#!/usr/bin/env python3
"""
Generador reproducible (Fase 8A — Pirotecnia Mexicana 2.0) de Pirotecnia Arrojadiza,
Cohetes Navideños y Castillos Pirotécnicos 3D por Niveles (Chico / Mediano / Grande)
para Minecraft Bedrock Edition (BDS 1.26.x, cero toggles experimentales).

Genera:
  - 7 íconos pixel-art 16x16 (textures/items/fcx_*.png) + actualiza item_texture.json
  - 1 textura de chispa 16x16 (textures/particle/fcx_spark.png)
  - 10 partículas custom (.particle.json 1.10.0) en particles/
  - 1 entidad 3D multipropósito fcx:firework_prop (BP + RP) con 6 variantes y 3 modos físicos:
      0 = Cebollita Pirotécnica (arrojadiza, mode_thrown)
      1 = Paloma / Cohetón (arrojadiza, mode_thrown)
      2 = Cohete Navideño (mode_rocket)
      3 = Castillo Pirotécnico Chico (128x128, ~2.4 bloques, 1 rueda giratoria, mode_castle)
      4 = Castillo Pirotécnico Mediano (128x128, ~3.6 bloques, 2 ruedas contra-rotatorias, mode_castle)
      5 = Castillo Pirotécnico Grande (128x128, ~5.0 bloques, 3 ruedas + corona 3D, mode_castle)
  - 7 ítems BP (1.21.50 con minecraft:display_name)
  - 7 recetas de crafteo BP (1.20.10 con unlock)
  - Actualización idempotente de traducciones .lang (RP y BP, UTF-8 sin BOM)
  - Preview 3D comparativo a escala + íconos en docs/qa_audit/phase8a_castles.png
"""

import json
import math
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RP_DIR = os.path.join(ROOT, "resource_packs", "christmas_event_rp")
BP_DIR = os.path.join(ROOT, "behavior_packs", "christmas_event_addon")

RP_ITEMS_TEX = os.path.join(RP_DIR, "textures", "items")
RP_PARTICLE_TEX = os.path.join(RP_DIR, "textures", "particle")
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
    RP_ITEMS_TEX, RP_PARTICLE_TEX, RP_FCX_TEX, RP_PARTICLES,
    RP_MODELS, RP_ANIMS, RP_RCS, RP_ENTITIES,
    BP_ITEMS, BP_ENTITIES, BP_RECIPES, QA_DIR,
):
    os.makedirs(d, exist_ok=True)


def clamp(v):
    return max(0, min(255, int(round(v))))


def shade(rgb, f):
    return (clamp(rgb[0] * f), clamp(rgb[1] * f), clamp(rgb[2] * f), 255)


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


def write_json(path, data, compact=False):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        if compact:
            json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
        else:
            json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def tile_uv_64(col, row):
    """Grilla 4x4 de tiles 16x16 dentro de 64x64."""
    f = {"uv": [col * 16 + 1, row * 16 + 1], "uv_size": [14, 14]}
    return {k: dict(f) for k in ("north", "south", "east", "west", "up", "down")}


def tile_uv_128(col, row, top_col=None, top_row=None):
    """Grilla 4x4 de tiles 32x32 dentro de 128x128 con soporte de cara superior distinta."""
    side = {"uv": [col * 32 + 1, row * 32 + 1], "uv_size": [30, 30]}
    if top_col is not None and top_row is not None:
        top = {"uv": [top_col * 32 + 1, top_row * 32 + 1], "uv_size": [30, 30]}
    else:
        top = side
    return {
        "north": dict(side),
        "south": dict(side),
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


# =========================================================================
# 1. 7 ÍCONOS PIXEL-ART 16x16 + TEXTURA DE CHISPA 16x16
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

    # 1. Cebollita Pirotécnica (trompo cónico tricolor con mecha encendida)
    cebollita_grid = [
        "........Y.y.....",
        ".......yW.......",
        "........k.......",
        ".......kk.......",
        "......kRRk......",
        ".....kRrrRk.....",
        "....kWWWWWWk....",
        "...kWwwWWwwWk...",
        "...kGGGGGGGGk...",
        "..kGGgGGGGgGGk..",
        "..kRRRRRRRRRRk..",
        "...kRRrRRrRRk...",
        "....kYYYYYYk....",
        ".....kYyyYk.....",
        "......kkkk......",
        "................",
    ]
    cebollita_pal = {
        "k": (36, 22, 24, 255),
        "R": (218, 30, 38, 255),
        "r": (252, 92, 92, 255),
        "W": (244, 248, 255, 255),
        "w": (198, 212, 232, 255),
        "G": (26, 148, 56, 255),
        "g": (74, 206, 98, 255),
        "Y": (248, 202, 48, 255),
        "y": (255, 242, 138, 255),
    }
    icons["fcx_cebollita"] = draw_pixel_art(
        cebollita_grid, cebollita_pal, os.path.join(RP_ITEMS_TEX, "fcx_cebollita.png")
    )

    # 2. Luz de Bengala (varilla metálica + destello dorado/blanco)
    bengala_grid = [
        "...........y....",
        "........y..W..y.",
        ".........y.Y.y..",
        "......y.YWWWY.y.",
        "........WWyWW...",
        ".....y.YWWwWWY.y",
        "........WWYWW...",
        ".......y.YOY.y..",
        "......y.k..Y..y.",
        ".......k.y..y...",
        "......k.........",
        ".....k..........",
        "....k...........",
        "...k............",
        "..k.............",
        "................",
    ]
    bengala_pal = {
        "k": (132, 142, 158, 255),
        "O": (236, 136, 24, 255),
        "Y": (252, 206, 56, 255),
        "y": (255, 236, 134, 255),
        "W": (255, 255, 244, 255),
        "w": (255, 246, 196, 255),
    }
    icons["fcx_luz_bengala"] = draw_pixel_art(
        bengala_grid, bengala_pal, os.path.join(RP_ITEMS_TEX, "fcx_luz_bengala.png")
    )

    # 3. Paloma / Cohetón (triángulo clásico papel rojo/crema + franja verde + mecha)
    coheton_grid = [
        "............y...",
        "...........YW...",
        "..........k.....",
        ".........k......",
        ".......kk.......",
        "......kRRk......",
        ".....kRrrRk.....",
        "....kRWWWWk.....",
        "...kRRWGGWRk....",
        "..kRRWWGGWRRk...",
        ".kRRRWWWWWRRRk..",
        ".kRrrRRRRRrrRk..",
        ".kRRRRRRRRRRRk..",
        "..kkkkkkkkkkk...",
        "................",
        "................",
    ]
    coheton_pal = {
        "k": (48, 24, 20, 255),
        "R": (212, 36, 36, 255),
        "r": (248, 92, 82, 255),
        "W": (242, 234, 212, 255),
        "G": (24, 144, 58, 255),
        "Y": (252, 204, 48, 255),
        "y": (255, 242, 144, 255),
    }
    icons["fcx_coheton_mexicano"] = draw_pixel_art(
        coheton_grid, coheton_pal, os.path.join(RP_ITEMS_TEX, "fcx_coheton_mexicano.png")
    )

    # 4. Cohete Navideño (cohete festivo rojo/dorado/verde con estrella y varilla)
    rocket_grid = [
        "..........k.....",
        ".........kYk....",
        "........kYYyk...",
        ".......kRRRRk...",
        "......kRRYYRk...",
        ".....kRRWWWRk...",
        "....kRRGGRRk....",
        "...kRRYYRRk.....",
        "..kRRRRRRk......",
        "..kYYRRYYk......",
        "...kBkkBk.......",
        "....kB..........",
        "...kB...........",
        "..kB............",
        ".kB.............",
        "................",
    ]
    rocket_pal = {
        "k": (38, 22, 22, 255),
        "R": (214, 26, 36, 255),
        "Y": (248, 202, 48, 255),
        "y": (255, 244, 150, 255),
        "W": (246, 250, 255, 255),
        "G": (28, 152, 60, 255),
        "B": (152, 102, 54, 255),
    }
    icons["fcx_christmas_firework"] = draw_pixel_art(
        rocket_grid, rocket_pal, os.path.join(RP_ITEMS_TEX, "fcx_christmas_firework.png")
    )

    castillo_pal = {
        "k": (44, 28, 18, 255),
        "B": (166, 118, 62, 255),
        "b": (122, 82, 40, 255),
        "R": (222, 34, 42, 255),
        "W": (250, 252, 255, 255),
        "G": (28, 158, 62, 255),
        "Y": (250, 206, 52, 255),
        "y": (255, 244, 152, 255),
        "C": (86, 214, 246, 255),
    }

    # 5. Castillo Pirotécnico Chico (torre de bambú 1 rueda tricolor + estrella)
    castillo_chico_grid = [
        "................",
        ".......Y........",
        "......YWy.......",
        ".......Y........",
        ".....kRWGk......",
        ".....kBBBk......",
        "....kRBBBGk.....",
        "...kGWYBYWRk....",
        "....kGBBBRk.....",
        ".....kBBBk......",
        "....kBb.bBk.....",
        "....kB...Bk.....",
        "...kBBb.bBBk....",
        "...kB.....Bk....",
        "..kkkkkkkkkkk...",
        "................",
    ]
    icons["fcx_castillo_pirotecnico"] = draw_pixel_art(
        castillo_chico_grid, castillo_pal, os.path.join(RP_ITEMS_TEX, "fcx_castillo_pirotecnico.png")
    )

    # 6. Castillo Pirotécnico Mediano (2 pisos, 2 ruedas tricolor/cian + corona dorada)
    castillo_med_grid = [
        ".......Y........",
        "......YWy.......",
        ".....kYYYk......",
        "....kCWYWCk.....",
        ".....kBBBk......",
        "...kRkRWGkGk....",
        "....kRBBBGk.....",
        "...kGWYBYWRk....",
        "....kGBBBRk.....",
        "...kBBbYbBBk....",
        "...kB.kBk.Bk....",
        "..kBBb...bBBk...",
        "..kB.b...b.Bk...",
        "..kB.......Bk...",
        ".kkkkkkkkkkkkk..",
        "................",
    ]
    icons["fcx_castillo_mediano"] = draw_pixel_art(
        castillo_med_grid, castillo_pal, os.path.join(RP_ITEMS_TEX, "fcx_castillo_mediano.png")
    )

    # 7. Castillo Pirotécnico Grande (monumental 3 pisos, 3 ruedas + corona real radiante)
    castillo_gde_grid = [
        "......yWy.......",
        ".....yYWWy......",
        "....kYYYYYk.....",
        "...kRYCWYGRk....",
        "....kYBBBYk.....",
        "..kRkCWYWCkGk...",
        "...kRBBBBBGk....",
        "..kGWYBBBYWRk...",
        "...kGBBBBBBRk...",
        "..kRkRWGWRkGk...",
        "..kBBbYBYbBBk...",
        ".kBB.b...b.BBk..",
        ".kB.b.....b.Bk..",
        ".kBB.......BBk..",
        "kkkkkkkkkkkkkkkk",
        "................",
    ]
    icons["fcx_castillo_grande"] = draw_pixel_art(
        castillo_gde_grid, castillo_pal, os.path.join(RP_ITEMS_TEX, "fcx_castillo_grande.png")
    )

    # Textura de chispa 16x16 (estrella brillante blanca tintable por .particle.json)
    spark_img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    spx = spark_img.load()
    for y in range(16):
        for x in range(16):
            dx = abs(x - 7.5)
            dy = abs(y - 7.5)
            d = math.sqrt(dx * dx + dy * dy)
            cross = min(dx, dy)
            if d <= 2.2:
                spx[x, y] = (255, 255, 255, 255)
            elif cross <= 1.2 and max(dx, dy) <= 6.8:
                a = clamp(255 * (1.0 - max(dx, dy) / 7.5))
                spx[x, y] = (255, 255, 255, a)
            elif d <= 4.5:
                a = clamp(220 * (1.0 - d / 5.0))
                spx[x, y] = (255, 255, 255, a)
    spark_img.save(os.path.join(RP_PARTICLE_TEX, "fcx_spark.png"), optimize=True)

    # Actualizar textures/item_texture.json (formato array requerido por mct)
    item_tex_path = os.path.join(RP_DIR, "textures", "item_texture.json")
    with open(item_tex_path, "r", encoding="utf-8") as f:
        item_tex = json.load(f)
    td = item_tex.setdefault("texture_data", {})
    for key in (
        "fcx_cebollita",
        "fcx_luz_bengala",
        "fcx_coheton_mexicano",
        "fcx_christmas_firework",
        "fcx_castillo_pirotecnico",
        "fcx_castillo_mediano",
        "fcx_castillo_grande",
    ):
        td[key] = {"textures": [f"textures/items/{key}"]}
    write_json(item_tex_path, item_tex)

    return icons


# =========================================================================
# 2. 10 PARTÍCULAS CUSTOM (.particle.json 1.10.0)
# =========================================================================

def generate_particles():
    def make_particle(
        ident, amount, lifetime, speed, gravity, drag, size_base, gradient,
        shape="sphere", radius=0.15, direction="outwards",
    ):
        if shape == "disc":
            shape_comp = {
                "minecraft:emitter_shape_disc": {
                    "radius": radius,
                    "plane_normal": "y",
                    "surface_only": True,
                    "direction": direction,
                }
            }
        else:
            shape_comp = {
                "minecraft:emitter_shape_sphere": {
                    "radius": radius,
                    "direction": direction,
                }
            }
        comps = {
            "minecraft:emitter_rate_instant": {
                "num_particles": amount,
            },
            "minecraft:emitter_lifetime_once": {
                "active_time": 0.15,
            },
            "minecraft:particle_lifetime_expression": {
                "max_lifetime": lifetime,
            },
            "minecraft:particle_initial_speed": speed,
            "minecraft:particle_motion_dynamic": {
                "linear_acceleration": [0, gravity, 0],
                "linear_drag_coefficient": drag,
            },
            "minecraft:particle_appearance_billboard": {
                "size": [
                    f"{size_base} * (1.0 - v.particle_age / v.particle_lifetime * 0.65)",
                    f"{size_base} * (1.0 - v.particle_age / v.particle_lifetime * 0.65)",
                ],
                "facing_camera_mode": "rotate_xyz",
                "uv": {
                    "texture_width": 16,
                    "texture_height": 16,
                    "uv": [0, 0],
                    "uv_size": [16, 16],
                },
            },
            "minecraft:particle_appearance_tinting": {
                "color": {
                    "interpolant": "v.particle_age / v.particle_lifetime",
                    "gradient": gradient,
                }
            },
        }
        comps.update(shape_comp)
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

    particles = {
        "fcx_cebollita_spark.particle.json": make_particle(
            "fcx:cebollita_spark", 18, "math.random(0.35, 0.72)", "math.random(2.6, 5.0)",
            -4.5, 2.2, 0.16,
            {
                "0.0": "#FFFFFFFF",
                "0.25": "#FFFFD43B",
                "0.6": "#FFFF3344",
                "0.85": "#FF22E655",
                "1.0": "#0022E655",
            },
            shape="disc", radius=0.22, direction="outwards",
        ),
        "fcx_bengala_spark.particle.json": make_particle(
            "fcx:bengala_spark", 9, "math.random(0.22, 0.45)", "math.random(1.2, 2.8)",
            -3.8, 3.0, 0.13,
            {
                "0.0": "#FFFFFFFF",
                "0.35": "#FFFFEC80",
                "0.75": "#FFFFB422",
                "1.0": "#00FF8811",
            },
            shape="sphere", radius=0.08, direction="outwards",
        ),
        "fcx_coheton_blast.particle.json": make_particle(
            "fcx:coheton_blast", 44, "math.random(0.55, 1.05)", "math.random(4.8, 9.8)",
            -5.2, 2.8, 0.24,
            {
                "0.0": "#FFFFFFFF",
                "0.2": "#FFFFE055",
                "0.55": "#FFFF2E3B",
                "0.85": "#FFFF8C22",
                "1.0": "#00881111",
            },
            shape="sphere", radius=0.25, direction="outwards",
        ),
        "fcx_christmas_rocket_trail.particle.json": make_particle(
            "fcx:christmas_rocket_trail", 8, "math.random(0.25, 0.50)", "math.random(0.4, 1.4)",
            -2.0, 2.0, 0.15,
            {
                "0.0": "#FFFFFFFF",
                "0.4": "#FFFFD954",
                "0.8": "#FFFF7733",
                "1.0": "#00FF4422",
            },
            shape="sphere", radius=0.10, direction="outwards",
        ),
        "fcx_christmas_rocket_burst.particle.json": make_particle(
            "fcx:christmas_rocket_burst", 60, "math.random(0.95, 1.55)", "math.random(5.5, 11.0)",
            -3.4, 2.4, 0.28,
            {
                "0.0": "#FFFFFFFF",
                "0.22": "#FFFF3344",
                "0.50": "#FF22DD55",
                "0.78": "#FFFFD744",
                "1.0": "#00FFFFFF",
            },
            shape="sphere", radius=0.30, direction="outwards",
        ),
        "fcx_castillo_wheel.particle.json": make_particle(
            "fcx:castillo_wheel", 22, "math.random(0.45, 0.85)", "math.random(3.2, 6.2)",
            -3.8, 2.2, 0.19,
            {
                "0.0": "#FFFFFFFF",
                "0.25": "#FF22E655",
                "0.55": "#FFFF3344",
                "0.82": "#FFFFD744",
                "1.0": "#00FFD744",
            },
            shape="disc", radius=0.35, direction="outwards",
        ),
        # --- 4 Nuevas Partículas Fase 8A (Castillos por Niveles) ---
        "fcx_castle_cascade_gold.particle.json": make_particle(
            "fcx:castle_cascade_gold", 24, "math.random(0.85, 1.45)", "math.random(1.2, 3.0)",
            -6.4, 1.4, 0.20,
            {
                "0.0": "#FFFFFFFF",
                "0.22": "#FFFFF2A6",
                "0.58": "#FFFFC430",
                "0.85": "#FFFF7A18",
                "1.0": "#00CC4408",
            },
            shape="disc", radius=0.65, direction="outwards",
        ),
        "fcx_castle_wheel_tricolor.particle.json": make_particle(
            "fcx:castle_wheel_tricolor", 26, "math.random(0.50, 0.92)", "math.random(3.8, 7.2)",
            -3.4, 2.0, 0.21,
            {
                "0.0": "#FFFFFFFF",
                "0.28": "#FF1EDB58",
                "0.55": "#FFFFFFFF",
                "0.80": "#FFFF2938",
                "1.0": "#00FFD038",
            },
            shape="disc", radius=0.52, direction="outwards",
        ),
        "fcx_castle_crown_star.particle.json": make_particle(
            "fcx:castle_crown_star", 30, "math.random(0.80, 1.40)", "math.random(3.2, 6.8)",
            -1.9, 2.1, 0.24,
            {
                "0.0": "#FFFFFFFF",
                "0.25": "#FF98F5FF",
                "0.55": "#FFFFE15A",
                "0.85": "#FFFF5A6A",
                "1.0": "#00FFFFFF",
            },
            shape="sphere", radius=0.42, direction="outwards",
        ),
        "fcx_firework_mega_burst.particle.json": make_particle(
            "fcx:firework_mega_burst", 72, "math.random(1.15, 1.85)", "math.random(6.8, 12.8)",
            -3.1, 2.2, 0.30,
            {
                "0.0": "#FFFFFFFF",
                "0.20": "#FFFFE248",
                "0.45": "#FFFF2A42",
                "0.72": "#FF24E86C",
                "0.90": "#FF56E2FF",
                "1.0": "#00FFFFFF",
            },
            shape="sphere", radius=0.40, direction="outwards",
        ),
    }

    for fname, data in particles.items():
        write_json(os.path.join(RP_PARTICLES, fname), data)
    return list(particles.keys())


# =========================================================================
# 3. TEXTURAS PIXEL-ART: 64x64 (Arrojadizos/Cohete) y 128x128 (3 Castillos)
# =========================================================================

def fill_tile(px, col, row, size, fn):
    ox, oy = col * size, row * size
    for y in range(size):
        for x in range(size):
            px[ox + x, oy + y] = fn(x, y)


def generate_prop_textures():
    tex_paths = {}

    # A. 64x64 para Cebollita, Paloma/Cohetón y Cohete Navideño
    def build_small_tiles(px, seed_off=0):
        fill_tile(px, 0, 0, 16, lambda x, y: shade((216, 28, 38), (1.0 + math.sin(x * 0.6 + y * 0.25) * 0.12) * (0.72 if y >= 14 else 1.04) * (0.96 + (hnoise(x, y, 1 + seed_off) % 5) * 0.015)))
        fill_tile(px, 1, 0, 16, lambda x, y: shade((246, 248, 254), (0.80 if y >= 14 else 1.0) * (0.95 + (hnoise(x, y, 2 + seed_off) % 6) * 0.015)))
        fill_tile(px, 2, 0, 16, lambda x, y: shade((24, 146, 56), (1.0 + math.sin(y * 0.5) * 0.10) * (0.74 if y >= 14 else 1.04) * (0.96 + (hnoise(x, y, 3 + seed_off) % 5) * 0.015)))
        fill_tile(px, 3, 0, 16, lambda x, y: (255, 246, 166, 255) if abs(x - 7.5) < 2.2 else shade((244, 194, 42), 1.12 - abs(x - 7.5) / 16.0 * 0.45))
        fill_tile(px, 0, 1, 16, lambda x, y: shade((68, 56, 46), 0.85 + ((x + y) % 2) * 0.25))
        fill_tile(px, 1, 1, 16, lambda x, y: (255, 252, 210, 255) if (x - 7.5) ** 2 + (y - 7.5) ** 2 < 20 else (255, 186, 42, 255))
        fill_tile(px, 2, 1, 16, lambda x, y: shade((166, 118, 62), (0.88 if x % 4 == 0 else 1.04) * (0.80 if y in (0, 15) else 1.0) * (0.96 + (hnoise(x, y, 4 + seed_off) % 5) * 0.015)))
        fill_tile(px, 3, 1, 16, lambda x, y: shade((224, 212, 186), (0.76 if (y in (4, 8, 12) and 2 <= x <= 13 and x % 2 == 0) else 1.0) * (0.94 + (hnoise(x, y, 5 + seed_off) % 6) * 0.018)))
        fill_tile(px, 0, 2, 16, lambda x, y: shade((216, 28, 38) if y < 5 else ((246, 248, 254) if y < 11 else (24, 148, 56)), 0.94 + (hnoise(x, y, 6 + seed_off) % 5) * 0.02))
        fill_tile(px, 1, 2, 16, lambda x, y: shade((246, 198, 46) if ((x + y) % 6 < 2) else (208, 26, 36), 0.95 + (hnoise(x, y, 7 + seed_off) % 4) * 0.02))
        fill_tile(px, 2, 2, 16, lambda x, y: (255, 224, 88, 255) if (x - 7.5) ** 2 + (y - 7.5) ** 2 < 12 else (shade((218, 30, 38) if ((x + y) % 4 < 2) else (28, 154, 60), 1.0)))
        fill_tile(px, 3, 2, 16, lambda x, y: shade((96, 86, 78), 0.92 + (hnoise(x, y, 8 + seed_off) % 6) * 0.025))

    for idx, name in enumerate((
        "firework_cebollita",
        "firework_coheton",
        "firework_rocket",
    )):
        img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
        build_small_tiles(img.load(), seed_off=idx * 17)
        out = os.path.join(RP_FCX_TEX, f"{name}.png")
        img.save(out, optimize=True)
        tex_paths[name] = out

    # B. 128x128 Pixel-Art de Alta Definición (grilla 4x4 de tiles 32x32) para los 3 Castillos
    def build_castle_atlas(px, tier=0):
        # tier 0 = Chico, tier 1 = Mediano, tier 2 = Grande (paleta ligeramente más regia por nivel)
        seed_off = tier * 37 + 101
        wood_base = (176, 128, 68) if tier == 0 else ((162, 112, 58) if tier == 1 else (148, 98, 48))
        timber_base = (106, 68, 38) if tier < 2 else (86, 52, 32)
        gold_base = (244, 194, 42) if tier < 2 else (255, 210, 56)

        # (0,0) Postes de bambú / carrizo con nudos horizontales, veta vertical y amarres dorados
        def tile_bamboo(x, y):
            grain = 0.92 + (hnoise(x // 2, y, seed_off + 1) % 7) * 0.025
            cyl = 0.78 + 0.30 * math.sin((x + 0.5) / 32.0 * math.pi)
            if y in (14, 15, 16) or y in (0, 31):
                # Amarre dorado / cuerda en los nudos
                tw = 0.90 + ((x + y) % 3) * 0.08
                return shade(gold_base, tw * cyl)
            if y in (13, 17):
                return shade(wood_base, 0.62 * cyl)  # AO bajo el amarre
            return shade(wood_base, grain * cyl)

        # (1,0) Plataforma / base de madera reforzada con tablones, remaches metálicos y AO
        def tile_timber(x, y):
            seam = (y % 8 == 0) or (x in (0, 31))
            rivet = (x in (4, 27) and y in (4, 12, 20, 28))
            if rivet:
                return shade((196, 174, 112), 1.05)
            ao = 0.74 if y >= 28 else (1.06 if y <= 3 else 1.0)
            n = 0.92 + (hnoise(x, y // 2, seed_off + 2) % 6) * 0.028
            return shade(timber_base, (0.64 if seam else 1.0) * ao * n)

        # (2,0) Papel picado tricolor mexicano (verde / blanco / rojo con grecas doradas y sombra)
        def tile_papel_picado(x, y):
            if y <= 2 or y >= 29:
                return shade(gold_base, 0.92 + (x % 2) * 0.14)
            band = x // 11
            base = (24, 154, 60) if band == 0 else ((246, 248, 255) if band == 1 else (218, 28, 40))
            # Motivo calado en rombo simulado con tono más oscuro/dorado
            cx_d = abs((x % 11) - 5)
            cy_d = abs(y - 16)
            if cx_d + cy_d == 5:
                return shade(gold_base, 1.08)
            if cx_d + cy_d <= 3:
                return shade((46, 30, 24), 0.95)
            fold = 0.90 + 0.14 * math.sin(x * 0.55)
            ao = 0.78 if y >= 25 else 1.0
            return shade(base, fold * ao)

        # (3,0) Marco dorado metálico con bisel oscuro y brillo especular
        def tile_gold_frame(x, y):
            edge = x in (0, 1, 30, 31) or y in (0, 1, 30, 31)
            if edge:
                return shade((168, 116, 18), 0.95)
            spec = abs((x - y) - 4) <= 2
            if spec:
                return (255, 248, 184, 255)
            grad = 1.12 - abs(x - 15.5) / 28.0 * 0.35
            n = 0.96 + (hnoise(x, y, seed_off + 4) % 4) * 0.02
            return shade(gold_base, grad * n)

        # (0,1) Rueda pirotécnica tricolor (franjas rojo/verde/blanco + centro dorado + ribete)
        def tile_wheel_tri(x, y):
            dx, dy = x - 15.5, y - 15.5
            r = math.hypot(dx, dy)
            if r < 5.5:
                return (255, 236, 118, 255) if r < 2.8 else shade(gold_base, 1.05)
            if y in (0, 31) or x in (0, 31):
                return shade((74, 42, 22), 0.9)
            ang_idx = int((math.atan2(dy, dx) + math.pi) / (math.pi / 6.0)) % 3
            col = (224, 30, 42) if ang_idx == 0 else ((248, 250, 255) if ang_idx == 1 else (24, 158, 62))
            ring = 1.10 if (int(r) % 5 == 0) else 0.95
            return shade(col, ring)

        # (1,1) Rueda secundaria festiva (dorado / cian brillante / carmesí)
        def tile_wheel_royal(x, y):
            dx, dy = x - 15.5, y - 15.5
            r = math.hypot(dx, dy)
            if r < 5.2:
                return (255, 252, 212, 255)
            diag = (x + y) % 9
            if diag < 3:
                col = gold_base
            elif diag < 6:
                col = (58, 204, 244) if tier >= 1 else (246, 248, 255)
            else:
                col = (214, 26, 44)
            ao = 0.80 if (y in (0, 1, 30, 31) or x in (0, 1, 30, 31)) else 1.04
            return shade(col, ao * (0.95 + (hnoise(x, y, seed_off + 6) % 5) * 0.02))

        # (2,1) Tubo mortero carmesí con aros dorados y boca oscura
        def tile_mortar_red(x, y):
            cyl = 0.76 + 0.32 * math.sin((x + 0.5) / 32.0 * math.pi)
            if y <= 3:
                return shade((44, 30, 28), 0.9)
            if y in (4, 5, 6, 25, 26, 27):
                return shade(gold_base, cyl * 1.05)
            stripe = 1.08 if ((x + y) % 8 < 2) else 0.96
            return shade((212, 28, 40), cyl * stripe)

        # (3,1) Tubo mortero esmeralda con aros dorados y estrellas
        def tile_mortar_green(x, y):
            cyl = 0.76 + 0.32 * math.sin((x + 0.5) / 32.0 * math.pi)
            if y <= 3:
                return shade((38, 34, 28), 0.9)
            if y in (4, 5, 6, 25, 26, 27):
                return shade(gold_base, cyl * 1.05)
            star = (x in (15, 16) and 13 <= y <= 18) or (y in (15, 16) and 13 <= x <= 18)
            if star:
                return (255, 242, 138, 255)
            return shade((24, 148, 58), cyl)

        # (0,2) Estrella incandescente de corona
        def tile_crown_star(x, y):
            dx, dy = abs(x - 15.5), abs(y - 15.5)
            d = math.hypot(dx, dy)
            if d < 5.0:
                return (255, 255, 244, 255)
            if min(dx, dy) < 3.5 or d < 10.5:
                return (255, 232, 92, 255)
            return shade((246, 172, 28), 1.05 - d / 32.0 * 0.4)

        # (1,2) Banderines triangulares festivos sobre tela crema/dorada
        def tile_bunting(x, y):
            if y <= 3:
                return shade((74, 52, 34), 0.95)
            seg = (x // 8) % 3
            tri_col = (220, 30, 38) if seg == 0 else ((28, 156, 62) if seg == 1 else gold_base)
            local_x = abs((x % 8) - 3.5)
            if y < 24 - local_x * 4:
                return shade(tri_col, 0.95 + (hnoise(x, y, seed_off + 10) % 4) * 0.025)
            return shade((238, 230, 206), 0.88 if y >= 26 else 0.98)

        # (2,2) Soporte de piedra/hierro oscuro con remaches
        def tile_iron_base(x, y):
            border = x in (0, 1, 30, 31) or y in (0, 1, 30, 31)
            n = 0.90 + (hnoise(x, y, seed_off + 11) % 7) * 0.03
            return shade((72, 68, 76), (0.72 if border else 1.0) * n)

        # (3,2) Mecha y amarre de pólvora encendido
        def tile_fuse(x, y):
            if y <= 6:
                return (255, 212, 72, 255) if (x + y) % 2 == 0 else (255, 118, 32, 255)
            weave = 0.82 + ((x + y) % 3) * 0.12
            return shade((84, 66, 52), weave)

        # (0,3) Panel festivo carmesí-dorado (terciopelo de feria con ribete)
        def tile_velvet(x, y):
            if x <= 2 or x >= 29 or y <= 2 or y >= 29:
                return shade(gold_base, 1.02)
            dia = ((x + y) % 10 == 0) or ((x - y) % 10 == 0)
            if dia:
                return shade((246, 198, 58), 0.92)
            return shade((176, 18, 34), 0.92 + (hnoise(x, y, seed_off + 13) % 5) * 0.025)

        # (1,3) Detalle cristal/escarcha azul-plata
        def tile_frost(x, y):
            diag = abs((x - y) % 12 - 6)
            base = (142, 224, 255) if diag < 2 else (78, 168, 228)
            return shade(base, 0.94 + (hnoise(x, y, seed_off + 14) % 5) * 0.02)

        # (2,3) Núcleo luminoso de rueda / farol
        def tile_hub_glow(x, y):
            d = math.hypot(x - 15.5, y - 15.5)
            if d < 6.0:
                return (255, 255, 232, 255)
            if d < 11.5:
                return (255, 214, 64, 255)
            return shade((196, 62, 24), 0.92)

        # (3,3) Celosía de carrizo cruzado con sombra AO
        def tile_lattice(x, y):
            cross = abs((x + y) % 16 - 8) <= 2 or abs((x - y) % 16 - 8) <= 2
            if cross:
                return shade(wood_base, 1.06 - ((x + y) % 3) * 0.06)
            return shade((58, 38, 24), 0.88)

        tiles = [
            (0, 0, tile_bamboo), (1, 0, tile_timber), (2, 0, tile_papel_picado), (3, 0, tile_gold_frame),
            (0, 1, tile_wheel_tri), (1, 1, tile_wheel_royal), (2, 1, tile_mortar_red), (3, 1, tile_mortar_green),
            (0, 2, tile_crown_star), (1, 2, tile_bunting), (2, 2, tile_iron_base), (3, 2, tile_fuse),
            (0, 3, tile_velvet), (1, 3, tile_frost), (2, 3, tile_hub_glow), (3, 3, tile_lattice),
        ]
        for col, row, fn in tiles:
            fill_tile(px, col, row, 32, fn)

    for tier, name in enumerate((
        "firework_castillo",
        "firework_castillo_mediano",
        "firework_castillo_grande",
    )):
        img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        build_castle_atlas(img.load(), tier=tier)
        out = os.path.join(RP_FCX_TEX, f"{name}.png")
        img.save(out, optimize=True)
        tex_paths[name] = out

    return tex_paths


# =========================================================================
# 4. GEOMETRÍAS 3D (6 VARIANTES), ANIMACIONES, RENDER CONTROLLER Y ENTIDAD
# =========================================================================

def make_wheel_cubes(cy, z_front, radius, uv_bar, uv_rim, uv_hub, thickness=1.4):
    """Construye una rueda pirotécnica detallada (4 aspas + 4 segmentos de aro + centro brillante)."""
    arm_w = max(1.4, round(radius * 0.28, 2))
    hub_s = max(2.2, round(radius * 0.42, 2))
    rim_l = round(radius * 0.85, 2)
    z0 = round(z_front - thickness * 0.5, 3)
    cubes = [
        # Aspa horizontal y vertical
        cube([-radius, cy - arm_w * 0.5, z0], [radius * 2, arm_w, thickness], uv_bar),
        cube([-arm_w * 0.5, cy - radius, z0], [arm_w, radius * 2, thickness], uv_bar),
        # Aspas diagonales a 45°
        cube([-radius * 0.88, cy - arm_w * 0.42, z0 + 0.15], [radius * 1.76, arm_w * 0.84, thickness - 0.3], uv_rim, rot=[0, 0, 45], piv=[0, cy, z_front]),
        cube([-radius * 0.88, cy - arm_w * 0.42, z0 + 0.15], [radius * 1.76, arm_w * 0.84, thickness - 0.3], uv_rim, rot=[0, 0, -45], piv=[0, cy, z_front]),
        # Puntas de aro superior/inferior/izquierda/derecha
        cube([-rim_l * 0.5, cy + radius - 1.1, z0 - 0.1], [rim_l, 1.3, thickness + 0.2], uv_rim),
        cube([-rim_l * 0.5, cy - radius - 0.2, z0 - 0.1], [rim_l, 1.3, thickness + 0.2], uv_rim),
        cube([-radius - 0.2, cy - rim_l * 0.5, z0 - 0.1], [1.3, rim_l, thickness + 0.2], uv_rim),
        cube([radius - 1.1, cy - rim_l * 0.5, z0 - 0.1], [1.3, rim_l, thickness + 0.2], uv_rim),
        # Núcleo brillante sobresaliendo
        cube([-hub_s * 0.5, cy - hub_s * 0.5, z0 - 0.5], [hub_s, hub_s, thickness + 1.0], uv_hub),
    ]
    return cubes


def generate_firework_prop_models_and_entity():
    # UVs 64x64 para variantes 0, 1, 2
    uv_red = tile_uv_64(0, 0)
    uv_white = tile_uv_64(1, 0)
    uv_green = tile_uv_64(2, 0)
    uv_gold = tile_uv_64(3, 0)
    uv_fuse = tile_uv_64(0, 1)
    uv_spark = tile_uv_64(1, 1)
    uv_wood = tile_uv_64(2, 1)
    uv_kraft = tile_uv_64(3, 1)
    uv_tri = tile_uv_64(0, 2)
    uv_stripe = tile_uv_64(1, 2)

    # UVs 128x128 para los 3 Castillos (variantes 3, 4, 5)
    c_bamboo = tile_uv_128(0, 0, 1, 0)
    c_timber = tile_uv_128(1, 0)
    c_papel = tile_uv_128(2, 0, 3, 0)
    c_gold = tile_uv_128(3, 0)
    c_wheel_tri = tile_uv_128(0, 1)
    c_wheel_royal = tile_uv_128(1, 1)
    c_mortar_r = tile_uv_128(2, 1, 3, 2)
    c_mortar_g = tile_uv_128(3, 1, 3, 2)
    c_star = tile_uv_128(0, 2)
    c_bunting = tile_uv_128(1, 2, 3, 0)
    c_iron = tile_uv_128(2, 2)
    c_velvet = tile_uv_128(0, 3, 3, 0)
    c_frost = tile_uv_128(1, 3)
    c_hub = tile_uv_128(2, 3)
    c_lattice = tile_uv_128(3, 3)

    # Variante 0: Cebollita Pirotécnica (trompo cónico tricolor con mecha)
    geo_cebollita = {
        "description": {
            "identifier": "geometry.fcx_firework_cebollita",
            "texture_width": 64,
            "texture_height": 64,
            "visible_bounds_width": 2.0,
            "visible_bounds_height": 2.0,
            "visible_bounds_offset": [0, 0.5, 0],
        },
        "bones": [
            {
                "name": "body",
                "pivot": [0, 0, 0],
                "cubes": [
                    cube([-1.2, 0.0, -1.2], [2.4, 1.0, 2.4], uv_gold),
                    cube([-2.8, 1.0, -2.8], [5.6, 1.8, 5.6], uv_red),
                    cube([-3.2, 2.8, -3.2], [6.4, 1.6, 6.4], uv_tri),
                    cube([-2.2, 4.4, -2.2], [4.4, 1.4, 4.4], uv_green),
                    cube([-1.2, 5.8, -1.2], [2.4, 1.0, 2.4], uv_white),
                    cube([-0.4, 6.8, -0.4], [0.8, 1.6, 0.8], uv_fuse, rot=[18, 0, 12], piv=[0, 6.8, 0]),
                    cube([-0.6, 8.1, -0.2], [1.2, 1.2, 1.2], uv_spark),
                ],
            }
        ],
    }

    # Variante 1: Paloma / Cohetón Mexicano (triángulo clásico papel kraft/rojo + mecha)
    geo_coheton = {
        "description": {
            "identifier": "geometry.fcx_firework_coheton",
            "texture_width": 64,
            "texture_height": 64,
            "visible_bounds_width": 2.0,
            "visible_bounds_height": 2.0,
            "visible_bounds_offset": [0, 0.5, 0],
        },
        "bones": [
            {
                "name": "body",
                "pivot": [0, 0, 0],
                "cubes": [
                    cube([-4.2, 0.0, -1.6], [8.4, 2.0, 3.2], uv_red),
                    cube([-3.2, 2.0, -1.5], [6.4, 2.0, 3.0], uv_kraft),
                    cube([-2.2, 4.0, -1.4], [4.4, 1.8, 2.8], uv_tri),
                    cube([-1.2, 5.8, -1.2], [2.4, 1.5, 2.4], uv_red),
                    cube([-0.4, 7.3, -0.4], [0.8, 2.0, 0.8], uv_fuse, rot=[14, 0, -16], piv=[0, 7.3, 0]),
                    cube([-0.7, 9.0, -0.2], [1.4, 1.4, 1.4], uv_spark),
                ],
            }
        ],
    }

    # Variante 2: Cohete Navideño
    geo_rocket = {
        "description": {
            "identifier": "geometry.fcx_firework_rocket",
            "texture_width": 64,
            "texture_height": 64,
            "visible_bounds_width": 2.0,
            "visible_bounds_height": 3.0,
            "visible_bounds_offset": [0, 1.0, 0],
        },
        "bones": [
            {
                "name": "body",
                "pivot": [0, 0, 0],
                "cubes": [
                    cube([-0.6, 0.0, -0.6], [1.2, 6.0, 1.2], uv_wood),
                    cube([-2.0, 5.0, -2.0], [4.0, 7.5, 4.0], uv_stripe),
                    cube([-2.3, 5.2, -2.3], [4.6, 1.2, 4.6], uv_green),
                    cube([-2.3, 11.4, -2.3], [4.6, 1.1, 4.6], uv_gold),
                    cube([-1.6, 12.5, -1.6], [3.2, 2.0, 3.2], uv_red),
                    cube([-1.0, 14.5, -1.0], [2.0, 1.8, 2.0], uv_gold),
                    cube([-0.6, 16.3, -0.6], [1.2, 1.2, 1.2], uv_spark),
                    cube([-3.2, 5.0, -0.5], [1.2, 3.0, 1.0], uv_red),
                    cube([2.0, 5.0, -0.5], [1.2, 3.0, 1.0], uv_red),
                    cube([-0.5, 5.0, -3.2], [1.0, 3.0, 1.2], uv_green),
                    cube([-0.5, 5.0, 2.0], [1.0, 3.0, 1.2], uv_green),
                ],
            }
        ],
    }

    # =====================================================================
    # Variante 3: CASTILLO PIROTÉCNICO CHICO (~2.4 bloques / 38u, 1 rueda)
    # =====================================================================
    chico_body_cubes = [
        # Base de madera reforzada + esquinas de hierro
        cube([-7.0, 0.0, -7.0], [14.0, 2.0, 14.0], c_timber),
        cube([-7.4, 0.0, -7.4], [2.4, 2.4, 2.4], c_iron),
        cube([5.0, 0.0, -7.4], [2.4, 2.4, 2.4], c_iron),
        cube([-7.4, 0.0, 5.0], [2.4, 2.4, 2.4], c_iron),
        cube([5.0, 0.0, 5.0], [2.4, 2.4, 2.4], c_iron),
        # 4 postes de carrizo con amarres dorados
        cube([-5.2, 2.0, -5.2], [1.8, 27.5, 1.8], c_bamboo),
        cube([3.4, 2.0, -5.2], [1.8, 27.5, 1.8], c_bamboo),
        cube([-5.2, 2.0, 3.4], [1.8, 27.5, 1.8], c_bamboo),
        cube([3.4, 2.0, 3.4], [1.8, 27.5, 1.8], c_bamboo),
        # Soportes diagonales en X en la base
        cube([-5.4, 3.2, -5.0], [1.2, 11.0, 1.2], c_lattice, rot=[0, 0, -34], piv=[-4.8, 3.2, -4.4]),
        cube([4.2, 3.2, -5.0], [1.2, 11.0, 1.2], c_lattice, rot=[0, 0, 34], piv=[4.8, 3.2, -4.4]),
        cube([-5.4, 3.2, 3.8], [1.2, 11.0, 1.2], c_lattice, rot=[0, 0, -34], piv=[-4.8, 3.2, 4.4]),
        cube([4.2, 3.2, 3.8], [1.2, 11.0, 1.2], c_lattice, rot=[0, 0, 34], piv=[4.8, 3.2, 4.4]),
        # Travesaños horizontales + plataforma superior
        cube([-5.8, 10.0, -5.8], [11.6, 1.5, 11.6], c_timber),
        cube([-5.8, 22.5, -5.8], [11.6, 1.5, 11.6], c_timber),
        cube([-5.6, 28.5, -5.6], [11.2, 1.8, 11.2], c_gold),
        # Banderines festivos alrededor del marco superior
        cube([-5.2, 24.4, -5.9], [10.4, 3.4, 0.8], c_bunting),
        cube([-5.2, 24.4, 5.1], [10.4, 3.4, 0.8], c_bunting),
        cube([-5.9, 24.4, -5.2], [0.8, 3.4, 10.4], c_papel),
        cube([5.1, 24.4, -5.2], [0.8, 3.4, 10.4], c_papel),
        # 3 tubos lanzacohetes en la cima
        cube([-3.8, 30.3, -1.1], [2.2, 4.2, 2.2], c_mortar_r),
        cube([-1.1, 30.3, -1.1], [2.2, 4.8, 2.2], c_gold),
        cube([1.6, 30.3, -1.1], [2.2, 4.2, 2.2], c_mortar_g),
    ]
    geo_castillo = {
        "description": {
            "identifier": "geometry.fcx_firework_castillo",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 3.5,
            "visible_bounds_height": 4.5,
            "visible_bounds_offset": [0, 1.8, 0],
        },
        "bones": [
            {"name": "body", "pivot": [0, 0, 0], "cubes": chico_body_cubes},
            {
                "name": "wheel_low",
                "parent": "body",
                "pivot": [0, 16.5, -6.4],
                "cubes": make_wheel_cubes(16.5, -6.4, 5.4, c_wheel_tri, c_gold, c_hub, 1.4),
            },
            {
                "name": "crown_star",
                "parent": "body",
                "pivot": [0, 36.4, 0],
                "cubes": [
                    cube([-1.6, 34.8, -1.6], [3.2, 3.2, 3.2], c_star, rot=[0, 0, 45], piv=[0, 36.4, 0]),
                    cube([-1.6, 34.8, -1.6], [3.2, 3.2, 3.2], c_star, rot=[0, 45, 0], piv=[0, 36.4, 0]),
                ],
            },
        ],
    }

    # =====================================================================
    # Variante 4: CASTILLO PIROTÉCNICO MEDIANO (~3.6 bloques / 58u, 2 ruedas)
    # =====================================================================
    med_body_cubes = [
        # Plataforma base amplia
        cube([-9.0, 0.0, -9.0], [18.0, 2.4, 18.0], c_timber),
        cube([-9.4, 0.0, -9.4], [2.8, 2.8, 2.8], c_iron),
        cube([6.6, 0.0, -9.4], [2.8, 2.8, 2.8], c_iron),
        cube([-9.4, 0.0, 6.6], [2.8, 2.8, 2.8], c_iron),
        cube([6.6, 0.0, 6.6], [2.8, 2.8, 2.8], c_iron),
        # Nivel 1: 4 postes (Y 2.4 .. 28)
        cube([-6.8, 2.4, -6.8], [2.0, 26.0, 2.0], c_bamboo),
        cube([4.8, 2.4, -6.8], [2.0, 26.0, 2.0], c_bamboo),
        cube([-6.8, 2.4, 4.8], [2.0, 26.0, 2.0], c_bamboo),
        cube([4.8, 2.4, 4.8], [2.0, 26.0, 2.0], c_bamboo),
        # Crucetas diagonales Nivel 1
        cube([-6.4, 4.0, -6.4], [1.3, 14.5, 1.3], c_lattice, rot=[0, 0, -35], piv=[-5.8, 4.0, -5.8]),
        cube([5.1, 4.0, -6.4], [1.3, 14.5, 1.3], c_lattice, rot=[0, 0, 35], piv=[5.8, 4.0, -5.8]),
        cube([-6.4, 4.0, 5.1], [1.3, 14.5, 1.3], c_lattice, rot=[0, 0, -35], piv=[-5.8, 4.0, 5.8]),
        cube([5.1, 4.0, 5.1], [1.3, 14.5, 1.3], c_lattice, rot=[0, 0, 35], piv=[5.8, 4.0, 5.8]),
        # Travesaño medio y plataforma piso 2 (Y=27.5)
        cube([-7.4, 12.5, -7.4], [14.8, 1.6, 14.8], c_timber),
        cube([-7.4, 27.0, -7.4], [14.8, 2.0, 14.8], c_gold),
        # Papel picado piso 1
        cube([-6.4, 23.0, -7.5], [12.8, 4.0, 0.8], c_papel),
        cube([-6.4, 23.0, 6.7], [12.8, 4.0, 0.8], c_papel),
        cube([-7.5, 23.0, -6.4], [0.8, 4.0, 12.8], c_bunting),
        cube([6.7, 23.0, -6.4], [0.8, 4.0, 12.8], c_bunting),
        # Nivel 2: 4 postes más esbeltos (Y 29 .. 48)
        cube([-5.2, 29.0, -5.2], [1.8, 19.5, 1.8], c_bamboo),
        cube([3.4, 29.0, -5.2], [1.8, 19.5, 1.8], c_bamboo),
        cube([-5.2, 29.0, 3.4], [1.8, 19.5, 1.8], c_bamboo),
        cube([3.4, 29.0, 3.4], [1.8, 19.5, 1.8], c_bamboo),
        # Papel picado piso 2 + marco dorado
        cube([-5.6, 47.0, -5.6], [11.2, 2.2, 11.2], c_gold),
        cube([-4.8, 43.2, -5.7], [9.6, 3.8, 0.8], c_bunting),
        cube([-4.8, 43.2, 4.9], [9.6, 3.8, 0.8], c_bunting),
        cube([-5.7, 43.2, -4.8], [0.8, 3.8, 9.6], c_papel),
        cube([4.9, 43.2, -4.8], [0.8, 3.8, 9.6], c_papel),
        # 4 tubos lanzacohetes laterales inclinados
        cube([-8.8, 28.0, -1.2], [2.2, 6.5, 2.4], c_mortar_r, rot=[0, 0, 22], piv=[-7.7, 28.0, 0]),
        cube([6.6, 28.0, -1.2], [2.2, 6.5, 2.4], c_mortar_g, rot=[0, 0, -22], piv=[7.7, 28.0, 0]),
        cube([-6.8, 47.0, -1.1], [2.0, 5.5, 2.2], c_mortar_g, rot=[0, 0, 18], piv=[-5.8, 47.0, 0]),
        cube([4.8, 47.0, -1.1], [2.0, 5.5, 2.2], c_mortar_r, rot=[0, 0, -18], piv=[5.8, 47.0, 0]),
        # Corona dorada superior
        cube([-3.6, 49.2, -3.6], [7.2, 2.4, 7.2], c_velvet),
        cube([-1.4, 51.6, -1.4], [2.8, 2.6, 2.8], c_gold),
    ]
    geo_castillo_mediano = {
        "description": {
            "identifier": "geometry.fcx_firework_castillo_mediano",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 4.5,
            "visible_bounds_height": 6.0,
            "visible_bounds_offset": [0, 2.4, 0],
        },
        "bones": [
            {"name": "body", "pivot": [0, 0, 0], "cubes": med_body_cubes},
            {
                "name": "wheel_low",
                "parent": "body",
                "pivot": [0, 17.5, -7.8],
                "cubes": make_wheel_cubes(17.5, -7.8, 6.6, c_wheel_tri, c_gold, c_hub, 1.5),
            },
            {
                "name": "wheel_mid",
                "parent": "body",
                "pivot": [0, 36.8, -6.2],
                "cubes": make_wheel_cubes(36.8, -6.2, 5.2, c_wheel_royal, c_frost, c_hub, 1.4),
            },
            {
                "name": "crown_star",
                "parent": "body",
                "pivot": [0, 55.6, 0],
                "cubes": [
                    cube([-2.2, 53.4, -2.2], [4.4, 4.4, 4.4], c_star, rot=[0, 0, 45], piv=[0, 55.6, 0]),
                    cube([-2.2, 53.4, -2.2], [4.4, 4.4, 4.4], c_star, rot=[0, 45, 0], piv=[0, 55.6, 0]),
                    cube([-3.8, 55.1, -0.7], [7.6, 1.0, 1.4], c_gold),
                    cube([-0.7, 55.1, -3.8], [1.4, 1.0, 7.6], c_gold),
                ],
            },
        ],
    }

    # =====================================================================
    # Variante 5: CASTILLO PIROTÉCNICO GRANDE (~5.0 bloques / 80u, 3 ruedas + corona)
    # =====================================================================
    gde_body_cubes = [
        # Plataforma base monumental + contrafuertes
        cube([-11.0, 0.0, -11.0], [22.0, 2.8, 22.0], c_timber),
        cube([-11.6, 0.0, -11.6], [3.4, 3.4, 3.4], c_iron),
        cube([8.2, 0.0, -11.6], [3.4, 3.4, 3.4], c_iron),
        cube([-11.6, 0.0, 8.2], [3.4, 3.4, 3.4], c_iron),
        cube([8.2, 0.0, 8.2], [3.4, 3.4, 3.4], c_iron),
        # Contrafuertes inclinados en la base
        cube([-10.5, 2.4, -1.4], [2.2, 10.5, 2.8], c_timber, rot=[0, 0, -24], piv=[-9.4, 2.4, 0]),
        cube([8.3, 2.4, -1.4], [2.2, 10.5, 2.8], c_timber, rot=[0, 0, 24], piv=[9.4, 2.4, 0]),
        cube([-1.4, 2.4, -10.5], [2.8, 10.5, 2.2], c_timber, rot=[24, 0, 0], piv=[0, 2.4, -9.4]),
        cube([-1.4, 2.4, 8.3], [2.8, 10.5, 2.2], c_timber, rot=[-24, 0, 0], piv=[0, 2.4, 9.4]),

        # --- NIVEL 1 (Y 2.8 .. 30) ---
        cube([-8.4, 2.8, -8.4], [2.2, 27.5, 2.2], c_bamboo),
        cube([6.2, 2.8, -8.4], [2.2, 27.5, 2.2], c_bamboo),
        cube([-8.4, 2.8, 6.2], [2.2, 27.5, 2.2], c_bamboo),
        cube([6.2, 2.8, 6.2], [2.2, 27.5, 2.2], c_bamboo),
        # Crucetas en X Nivel 1
        cube([-7.8, 4.5, -7.8], [1.4, 17.5, 1.4], c_lattice, rot=[0, 0, -36], piv=[-7.1, 4.5, -7.1]),
        cube([6.4, 4.5, -7.8], [1.4, 17.5, 1.4], c_lattice, rot=[0, 0, 36], piv=[7.1, 4.5, -7.1]),
        cube([-7.8, 4.5, 6.4], [1.4, 17.5, 1.4], c_lattice, rot=[0, 0, -36], piv=[-7.1, 4.5, 7.1]),
        cube([6.4, 4.5, 6.4], [1.4, 17.5, 1.4], c_lattice, rot=[0, 0, 36], piv=[7.1, 4.5, 7.1]),
        # Travesaños + cornisa dorada piso 1
        cube([-9.0, 14.0, -9.0], [18.0, 1.8, 18.0], c_timber),
        cube([-9.2, 29.0, -9.2], [18.4, 2.4, 18.4], c_gold),
        # Cortinas de papel picado piso 1
        cube([-8.0, 24.2, -9.2], [16.0, 4.8, 0.9], c_papel),
        cube([-8.0, 24.2, 8.3], [16.0, 4.8, 0.9], c_papel),
        cube([-9.2, 24.2, -8.0], [0.9, 4.8, 16.0], c_papel),
        cube([8.3, 24.2, -8.0], [0.9, 4.8, 16.0], c_papel),

        # --- NIVEL 2 (Y 31.4 .. 51) ---
        cube([-6.6, 31.4, -6.6], [2.0, 20.0, 2.0], c_bamboo),
        cube([4.6, 31.4, -6.6], [2.0, 20.0, 2.0], c_bamboo),
        cube([-6.6, 31.4, 4.6], [2.0, 20.0, 2.0], c_bamboo),
        cube([4.6, 31.4, 4.6], [2.0, 20.0, 2.0], c_bamboo),
        cube([-6.2, 32.8, -6.2], [1.2, 13.5, 1.2], c_lattice, rot=[0, 0, -34], piv=[-5.6, 32.8, -5.6]),
        cube([5.0, 32.8, -6.2], [1.2, 13.5, 1.2], c_lattice, rot=[0, 0, 34], piv=[5.6, 32.8, -5.6]),
        cube([-7.4, 50.0, -7.4], [14.8, 2.2, 14.8], c_gold),
        cube([-6.2, 45.6, -7.4], [12.4, 4.4, 0.8], c_bunting),
        cube([-6.2, 45.6, 6.6], [12.4, 4.4, 0.8], c_bunting),
        cube([-7.4, 45.6, -6.2], [0.8, 4.4, 12.4], c_velvet),
        cube([6.6, 45.6, -6.2], [0.8, 4.4, 12.4], c_velvet),

        # --- NIVEL 3 (Y 52.2 .. 68) ---
        cube([-5.0, 52.2, -5.0], [1.8, 16.0, 1.8], c_bamboo),
        cube([3.2, 52.2, -5.0], [1.8, 16.0, 1.8], c_bamboo),
        cube([-5.0, 52.2, 3.2], [1.8, 16.0, 1.8], c_bamboo),
        cube([3.2, 52.2, 3.2], [1.8, 16.0, 1.8], c_bamboo),
        cube([-5.8, 66.8, -5.8], [11.6, 2.4, 11.6], c_gold),
        cube([-4.6, 63.0, -5.8], [9.2, 3.8, 0.8], c_papel),
        cube([-4.6, 63.0, 5.0], [9.2, 3.8, 0.8], c_papel),
        cube([-5.8, 63.0, -4.6], [0.8, 3.8, 9.2], c_papel),
        cube([5.0, 63.0, -4.6], [0.8, 3.8, 9.2], c_papel),

        # --- 6 MORTEROS LATERALES (3 por lado) ---
        cube([-11.0, 30.0, -1.3], [2.4, 7.0, 2.6], c_mortar_r, rot=[0, 0, 24], piv=[-9.8, 30.0, 0]),
        cube([8.6, 30.0, -1.3], [2.4, 7.0, 2.6], c_mortar_g, rot=[0, 0, -24], piv=[9.8, 30.0, 0]),
        cube([-9.0, 50.8, -1.2], [2.2, 6.4, 2.4], c_mortar_g, rot=[0, 0, 20], piv=[-7.9, 50.8, 0]),
        cube([6.8, 50.8, -1.2], [2.2, 6.4, 2.4], c_mortar_r, rot=[0, 0, -20], piv=[7.9, 50.8, 0]),
        cube([-7.2, 67.2, -1.1], [2.0, 5.5, 2.2], c_mortar_r, rot=[0, 0, 16], piv=[-6.2, 67.2, 0]),
        cube([5.2, 67.2, -1.1], [2.0, 5.5, 2.2], c_mortar_g, rot=[0, 0, -16], piv=[6.2, 67.2, 0]),

        # Pedestal de Corona Real (Y 69.2 .. 73.2)
        cube([-4.2, 69.2, -4.2], [8.4, 2.4, 8.4], c_velvet),
        cube([-2.4, 71.6, -2.4], [4.8, 1.8, 4.8], c_gold),
    ]
    geo_castillo_grande = {
        "description": {
            "identifier": "geometry.fcx_firework_castillo_grande",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 6.0,
            "visible_bounds_height": 7.5,
            "visible_bounds_offset": [0, 3.2, 0],
        },
        "bones": [
            {"name": "body", "pivot": [0, 0, 0], "cubes": gde_body_cubes},
            {
                "name": "wheel_low",
                "parent": "body",
                "pivot": [0, 19.0, -9.6],
                "cubes": make_wheel_cubes(19.0, -9.6, 8.2, c_wheel_tri, c_gold, c_hub, 1.6),
            },
            {
                "name": "wheel_mid",
                "parent": "body",
                "pivot": [0, 40.5, -7.8],
                "cubes": make_wheel_cubes(40.5, -7.8, 6.6, c_wheel_royal, c_gold, c_hub, 1.5),
            },
            {
                "name": "wheel_top",
                "parent": "body",
                "pivot": [0, 59.0, -6.2],
                "cubes": make_wheel_cubes(59.0, -6.2, 5.0, c_wheel_tri, c_frost, c_hub, 1.4),
            },
            {
                "name": "crown_star",
                "parent": "body",
                "pivot": [0, 76.2, 0],
                "cubes": [
                    # Gran Estrella 3D giratoria + halo dorado real
                    cube([-3.0, 73.2, -3.0], [6.0, 6.0, 6.0], c_star, rot=[0, 0, 45], piv=[0, 76.2, 0]),
                    cube([-3.0, 73.2, -3.0], [6.0, 6.0, 6.0], c_star, rot=[0, 45, 0], piv=[0, 76.2, 0]),
                    cube([-5.4, 75.5, -0.8], [10.8, 1.4, 1.6], c_gold),
                    cube([-0.8, 75.5, -5.4], [1.6, 1.4, 10.8], c_gold),
                    cube([-1.2, 78.4, -1.2], [2.4, 1.6, 2.4], c_frost),
                ],
            },
        ],
    }

    all_geos = [
        geo_cebollita,
        geo_coheton,
        geo_rocket,
        geo_castillo,
        geo_castillo_mediano,
        geo_castillo_grande,
    ]
    write_json(
        os.path.join(RP_MODELS, "fcx_firework_prop.geo.json"),
        {
            "format_version": "1.12.0",
            "minecraft:geometry": all_geos,
        },
        compact=True,
    )

    # Animaciones (ruedas girando en direcciones alternadas + corona 3D)
    anims = {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_firework_prop.spin": {
                "loop": True,
                "bones": {
                    "body": {
                        "rotation": [0, "query.life_time * 720.0", 0],
                    }
                },
            },
            "animation.fcx_firework_prop.rocket_wobble": {
                "loop": True,
                "bones": {
                    "body": {
                        "rotation": [0, "query.life_time * 360.0", "math.sin(query.life_time * 900.0) * 4.0"],
                    }
                },
            },
            "animation.fcx_firework_prop.wheel_spin": {
                "loop": True,
                "bones": {
                    "wheel_low": {
                        "rotation": [0, 0, "query.life_time * 360.0"],
                    },
                    "wheel_mid": {
                        "rotation": [0, 0, "query.life_time * -450.0"],
                    },
                    "wheel_top": {
                        "rotation": [0, 0, "query.life_time * 540.0"],
                    },
                    "crown_star": {
                        "rotation": [0, "query.life_time * 180.0", 0],
                    },
                },
            },
        },
    }
    write_json(os.path.join(RP_ANIMS, "fcx_firework_prop.animation.json"), anims)

    # Render Controller (6 variantes)
    rc = {
        "format_version": "1.8.0",
        "render_controllers": {
            "controller.render.fcx_firework_prop": {
                "arrays": {
                    "geometries": {
                        "Array.geos": [
                            "Geometry.cebollita",
                            "Geometry.coheton",
                            "Geometry.rocket",
                            "Geometry.castillo",
                            "Geometry.castillo_mediano",
                            "Geometry.castillo_grande",
                        ]
                    },
                    "textures": {
                        "Array.skins": [
                            "Texture.cebollita",
                            "Texture.coheton",
                            "Texture.rocket",
                            "Texture.castillo",
                            "Texture.castillo_mediano",
                            "Texture.castillo_grande",
                        ]
                    },
                },
                "geometry": "Array.geos[query.variant]",
                "materials": [{"*": "Material.default"}],
                "textures": ["Array.skins[query.variant]"],
            }
        },
    }
    write_json(os.path.join(RP_RCS, "fcx_firework_prop.render_controllers.json"), rc)

    # Client Entity (RP)
    rp_ent = {
        "format_version": "1.10.0",
        "minecraft:client_entity": {
            "description": {
                "identifier": "fcx:firework_prop",
                "materials": {"default": "entity_alphatest"},
                "textures": {
                    "cebollita": "textures/entity/fcx/firework_cebollita",
                    "coheton": "textures/entity/fcx/firework_coheton",
                    "rocket": "textures/entity/fcx/firework_rocket",
                    "castillo": "textures/entity/fcx/firework_castillo",
                    "castillo_mediano": "textures/entity/fcx/firework_castillo_mediano",
                    "castillo_grande": "textures/entity/fcx/firework_castillo_grande",
                },
                "geometry": {
                    "cebollita": "geometry.fcx_firework_cebollita",
                    "coheton": "geometry.fcx_firework_coheton",
                    "rocket": "geometry.fcx_firework_rocket",
                    "castillo": "geometry.fcx_firework_castillo",
                    "castillo_mediano": "geometry.fcx_firework_castillo_mediano",
                    "castillo_grande": "geometry.fcx_firework_castillo_grande",
                },
                "animations": {
                    "spin": "animation.fcx_firework_prop.spin",
                    "rocket_wobble": "animation.fcx_firework_prop.rocket_wobble",
                    "wheel_spin": "animation.fcx_firework_prop.wheel_spin",
                },
                "scripts": {
                    "animate": [
                        {"spin": "query.variant == 0"},
                        {"rocket_wobble": "query.variant == 2"},
                        {"wheel_spin": "query.variant >= 3"},
                    ]
                },
                "render_controllers": ["controller.render.fcx_firework_prop"],
            }
        },
    }
    write_json(os.path.join(RP_ENTITIES, "fcx_firework_prop.entity.json"), rp_ent)

    # Behavior Entity (BP, 1.21.0 sin experimentales) con grupos de física limpios
    bp_ent = {
        "format_version": "1.21.0",
        "minecraft:entity": {
            "description": {
                "identifier": "fcx:firework_prop",
                "is_spawnable": False,
                "is_summonable": True,
                "is_experimental": False,
            },
            "component_groups": {
                "fcx:var_0": {"minecraft:variant": {"value": 0}},
                "fcx:var_1": {"minecraft:variant": {"value": 1}},
                "fcx:var_2": {"minecraft:variant": {"value": 2}},
                "fcx:var_3": {"minecraft:variant": {"value": 3}},
                "fcx:var_4": {"minecraft:variant": {"value": 4}},
                "fcx:var_5": {"minecraft:variant": {"value": 5}},
                "fcx:mode_thrown": {
                    "minecraft:collision_box": {"width": 0.35, "height": 0.35},
                    "minecraft:physics": {"has_gravity": True, "has_collision": True},
                    "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
                },
                "fcx:mode_rocket": {
                    "minecraft:collision_box": {"width": 0.4, "height": 0.4},
                    "minecraft:physics": {"has_gravity": False, "has_collision": False},
                    "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
                    "minecraft:knockback_resistance": {"value": 1.0},
                },
                "fcx:mode_castle": {
                    "minecraft:collision_box": {"width": 0.9, "height": 1.8},
                    "minecraft:physics": {"has_gravity": True, "has_collision": True},
                    "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
                    "minecraft:knockback_resistance": {"value": 1.0},
                },
            },
            "components": {
                "minecraft:variant": {"value": 0},
                "minecraft:collision_box": {"width": 0.35, "height": 0.35},
                "minecraft:physics": {"has_gravity": True, "has_collision": True},
                "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
                "minecraft:fire_immune": True,
                "minecraft:damage_sensor": {
                    "triggers": [{"cause": "all", "deals_damage": "no"}]
                },
            },
            "events": {
                "fcx:set_thrown": {
                    "remove": {"component_groups": ["fcx:mode_rocket", "fcx:mode_castle"]},
                    "add": {"component_groups": ["fcx:mode_thrown"]},
                },
                "fcx:set_cebollita": {
                    "remove": {"component_groups": ["fcx:mode_rocket", "fcx:mode_castle"]},
                    "add": {"component_groups": ["fcx:var_0", "fcx:mode_thrown"]},
                },
                "fcx:set_coheton": {
                    "remove": {"component_groups": ["fcx:mode_rocket", "fcx:mode_castle"]},
                    "add": {"component_groups": ["fcx:var_1", "fcx:mode_thrown"]},
                },
                "fcx:set_rocket": {
                    "remove": {"component_groups": ["fcx:mode_thrown", "fcx:mode_castle"]},
                    "add": {"component_groups": ["fcx:var_2", "fcx:mode_rocket"]},
                },
                "fcx:set_castillo": {
                    "remove": {"component_groups": ["fcx:mode_thrown", "fcx:mode_rocket"]},
                    "add": {"component_groups": ["fcx:var_3", "fcx:mode_castle"]},
                },
                "fcx:set_castillo_mediano": {
                    "remove": {"component_groups": ["fcx:mode_thrown", "fcx:mode_rocket"]},
                    "add": {"component_groups": ["fcx:var_4", "fcx:mode_castle"]},
                },
                "fcx:set_castillo_grande": {
                    "remove": {"component_groups": ["fcx:mode_thrown", "fcx:mode_rocket"]},
                    "add": {"component_groups": ["fcx:var_5", "fcx:mode_castle"]},
                },
            },
        },
    }
    write_json(os.path.join(BP_ENTITIES, "fcx_firework_prop.json"), bp_ent)

    return all_geos


# =========================================================================
# 5. 7 ÍTEMS BP (1.21.50) + 7 RECETAS DE CRAFTEO (1.20.10) + TRADUCCIONES
# =========================================================================

FIREWORK_ITEMS = [
    ("fcx:cebollita", "fcx_cebollita", 64, "Cebollita Pirotécnica", "Spinning Firecracker", False),
    ("fcx:luz_bengala", "fcx_luz_bengala", 16, "Luz de Bengala (Chispita)", "Holiday Sparkler", False),
    ("fcx:coheton_mexicano", "fcx_coheton_mexicano", 32, "Paloma / Cohetón", "Mexican Firecracker", False),
    ("fcx:christmas_firework", "fcx_christmas_firework", 64, "Cohete Navideño", "Christmas Rocket", False),
    ("fcx:castillo_pirotecnico", "fcx_castillo_pirotecnico", 8, "Castillo Pirotécnico Chico", "Small Firework Castle", False),
    ("fcx:castillo_mediano", "fcx_castillo_mediano", 4, "Castillo Pirotécnico Mediano", "Medium Firework Castle", False),
    ("fcx:castillo_grande", "fcx_castillo_grande", 2, "Castillo Pirotécnico Grande", "Grand Firework Castle", True),
]


def generate_bp_items_and_recipes():
    for ident, icon, stack, name_es, _, has_glint in FIREWORK_ITEMS:
        short = ident.split(":")[1]
        comps = {
            "minecraft:icon": icon,
            "minecraft:display_name": {"value": name_es},
            "minecraft:max_stack_size": stack,
            "minecraft:hand_equipped": ident == "fcx:luz_bengala",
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

    # 7 Recetas de crafteo temáticas (1.20.10 con unlock)
    recipes = {
        "fcx_cebollita_recipe.json": {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": "fcx:cebollita_recipe"},
                "tags": ["crafting_table"],
                "pattern": [" S ", "RGP", " P "],
                "key": {
                    "S": {"item": "minecraft:string"},
                    "R": {"item": "minecraft:red_dye"},
                    "G": {"item": "minecraft:gunpowder"},
                    "P": {"item": "minecraft:paper"},
                },
                "unlock": [{"item": "minecraft:gunpowder"}],
                "result": {"item": "fcx:cebollita", "count": 4},
            },
        },
        "fcx_luz_bengala_recipe.json": {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": "fcx:luz_bengala_recipe"},
                "tags": ["crafting_table"],
                "pattern": [" Y ", " G ", " T "],
                "key": {
                    "Y": {"item": "minecraft:yellow_dye"},
                    "G": {"item": "minecraft:gunpowder"},
                    "T": {"item": "minecraft:stick"},
                },
                "unlock": [{"item": "minecraft:gunpowder"}],
                "result": {"item": "fcx:luz_bengala", "count": 4},
            },
        },
        "fcx_coheton_mexicano_recipe.json": {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": "fcx:coheton_mexicano_recipe"},
                "tags": ["crafting_table"],
                "pattern": [" S ", "PGP", "RGR"],
                "key": {
                    "S": {"item": "minecraft:string"},
                    "P": {"item": "minecraft:paper"},
                    "G": {"item": "minecraft:gunpowder"},
                    "R": {"item": "minecraft:red_dye"},
                },
                "unlock": [{"item": "minecraft:gunpowder"}],
                "result": {"item": "fcx:coheton_mexicano", "count": 2},
            },
        },
        "fcx_christmas_firework_recipe.json": {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": "fcx:christmas_firework_recipe"},
                "tags": ["crafting_table"],
                "pattern": ["RYD", "PGP", " T "],
                "key": {
                    "R": {"item": "minecraft:red_dye"},
                    "Y": {"item": "minecraft:yellow_dye"},
                    "D": {"item": "minecraft:green_dye"},
                    "P": {"item": "minecraft:paper"},
                    "G": {"item": "minecraft:gunpowder"},
                    "T": {"item": "minecraft:stick"},
                },
                "unlock": [{"item": "minecraft:gunpowder"}],
                "result": {"item": "fcx:christmas_firework", "count": 3},
            },
        },
        "fcx_castillo_pirotecnico_recipe.json": {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": "fcx:castillo_pirotecnico_recipe"},
                "tags": ["crafting_table"],
                "pattern": ["TYT", "RGD", "TPT"],
                "key": {
                    "T": {"item": "minecraft:stick"},
                    "Y": {"item": "minecraft:yellow_dye"},
                    "R": {"item": "minecraft:red_dye"},
                    "G": {"item": "minecraft:gunpowder"},
                    "D": {"item": "minecraft:green_dye"},
                    "P": {"item": "minecraft:paper"},
                },
                "unlock": [{"item": "minecraft:gunpowder"}],
                "result": {"item": "fcx:castillo_pirotecnico", "count": 1},
            },
        },
        "fcx_castillo_mediano_recipe.json": {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": "fcx:castillo_mediano_recipe"},
                "tags": ["crafting_table"],
                "pattern": ["FGF", "WCW", "TBT"],
                "key": {
                    "F": {"item": "fcx:christmas_firework"},
                    "G": {"item": "minecraft:gold_ingot"},
                    "W": {"item": "minecraft:gunpowder"},
                    "C": {"item": "fcx:castillo_pirotecnico"},
                    "T": {"item": "minecraft:stick"},
                    "B": {"item": "minecraft:gold_block"},
                },
                "unlock": [{"item": "fcx:castillo_pirotecnico"}],
                "result": {"item": "fcx:castillo_mediano", "count": 1},
            },
        },
        "fcx_castillo_grande_recipe.json": {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": "fcx:castillo_grande_recipe"},
                "tags": ["crafting_table"],
                "pattern": ["FDF", "CMC", "BGB"],
                "key": {
                    "F": {"item": "fcx:christmas_firework"},
                    "D": {"item": "minecraft:diamond"},
                    "C": {"item": "fcx:castillo_pirotecnico"},
                    "M": {"item": "fcx:castillo_mediano"},
                    "B": {"item": "minecraft:gold_block"},
                    "G": {"item": "minecraft:gunpowder"},
                },
                "unlock": [{"item": "fcx:castillo_mediano"}],
                "result": {"item": "fcx:castillo_grande", "count": 1},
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
            for ident, _, _, name_es, name_en, _ in FIREWORK_ITEMS:
                val = name_en if lang == "en_US" else name_es
                for k in (f"item.{ident}", f"item.{ident}.name"):
                    if k not in existing:
                        order.append(k)
                    existing[k] = val
            ent_k = "entity.fcx:firework_prop.name"
            if ent_k not in existing:
                order.append(ent_k)
            existing[ent_k] = "Christmas Firework" if lang == "en_US" else "Pirotecnia Navideña"

            with open(p, "w", encoding="utf-8", newline="\n") as f:
                for k in order:
                    f.write(f"{k}={existing[k]}\n")


# =========================================================================
# 6. RENDERIZADOR 3D PER-TEXEL COMPARATIVO PARA QA VISUAL (phase8a_castles.png)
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


def render_geo_tile(geo, tex_img, w=260, h=360, yaw_deg=32.0, pitch_deg=18.0, fixed_scale=None, ground_y_px=None):
    tw, th = tex_img.size
    tex_px = tex_img.load()
    face_defs = [
        ("north", (0, 1, 2, 3), 0.98),
        ("south", (5, 4, 7, 6), 0.74),
        ("west",  (4, 0, 3, 7), 0.82),
        ("east",  (1, 5, 6, 2), 0.90),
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
    scale = fixed_scale if fixed_scale is not None else min((w - 32) / span_x, (h - 52) / span_y)
    cx = (min(xs) + max(xs)) * 0.5
    if ground_y_px is not None:
        base_y = proj((0.0, 0.0, 0.0))[1]
        y_off = ground_y_px
        def to_sy(py_val):
            return y_off - (py_val - base_y) * scale
    else:
        cy_mid = (min(ys) + max(ys)) * 0.5
        def to_sy(py_val):
            return (h - 24) * 0.5 - (py_val - cy_mid) * scale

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


def generate_qa_sheet(geos, tex_paths, icons):
    pad = 14
    col_w = 270
    row1_h = 370  # Castillos a escala compartida (frontal + trasera)
    row2_h = 220  # Cebollita + Paloma + 3 íconos nuevos
    w = 3 * (col_w * 2 + pad) + 4 * pad
    # Más compacto: 3 columnas para los 3 castillos, cada una con Frontal 3/4 + Trasera 3/4 lado a lado
    tile_w = 210
    pair_w = tile_w * 2 + 6
    w = 3 * pair_w + 4 * pad
    h = 40 + row1_h + pad + row2_h + 2 * pad

    sheet = Image.new("RGBA", (w, h), (12, 16, 26, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text(
        (pad, 12),
        "FCX Navidad Fase 8A - Castillos Pirotecnicos 3D a Escala (Chico 2.4b | Mediano 3.6b | Grande 5.0b) + Arrojadizos e Iconos",
        fill=(252, 224, 128, 255),
    )

    # Fila 1: 3 Castillos a ESCALA COMPARTIDA (fixed_scale=3.45, ground_y_px=322)
    castle_specs = [
        (3, "Castillo Chico (2.4b / 1 Rueda)", "firework_castillo"),
        (4, "Castillo Mediano (3.6b / 2 Ruedas)", "firework_castillo_mediano"),
        (5, "Castillo Grande (5.0b / 3 Ruedas + Corona)", "firework_castillo_grande"),
    ]
    for i, (gidx, lbl, tkey) in enumerate(castle_specs):
        x0 = pad + i * (pair_w + pad)
        y0 = 40
        tex_img = Image.open(tex_paths[tkey]).convert("RGBA")
        front = render_geo_tile(geos[gidx], tex_img, tile_w, row1_h - 26, yaw_deg=28.0, pitch_deg=14.0, fixed_scale=3.45, ground_y_px=316)
        back = render_geo_tile(geos[gidx], tex_img, tile_w, row1_h - 26, yaw_deg=208.0, pitch_deg=14.0, fixed_scale=3.45, ground_y_px=316)
        # Línea de suelo de referencia
        ImageDraw.Draw(front).line([(10, 316), (tile_w - 10, 316)], fill=(64, 82, 112, 255), width=1)
        ImageDraw.Draw(back).line([(10, 316), (tile_w - 10, 316)], fill=(64, 82, 112, 255), width=1)
        ImageDraw.Draw(front).text((8, 6), "Frontal 3/4", fill=(180, 210, 245, 255))
        ImageDraw.Draw(back).text((8, 6), "Trasera 3/4", fill=(180, 210, 245, 255))
        sheet.paste(front, (x0, y0))
        sheet.paste(back, (x0 + tile_w + 6, y0))
        draw.rectangle([x0, y0 + row1_h - 26, x0 + pair_w, y0 + row1_h], fill=(22, 30, 46, 255))
        draw.text((x0 + 10, y0 + row1_h - 20), lbl, fill=(246, 248, 255, 255))

    # Fila 2: Cebollita 3D + Paloma 3D + 5 íconos clave (Cebollita, Paloma, 3 Castillos)
    y2 = 40 + row1_h + pad
    small_3d = [
        (0, "Cebollita 3D", "firework_cebollita"),
        (1, "Paloma / Coheton 3D", "firework_coheton"),
    ]
    cur_x = pad
    for gidx, lbl, tkey in small_3d:
        tex_img = Image.open(tex_paths[tkey]).convert("RGBA")
        tile = render_geo_tile(geos[gidx], tex_img, 190, row2_h, yaw_deg=32.0, pitch_deg=20.0)
        td = ImageDraw.Draw(tile)
        td.rectangle([0, row2_h - 24, 190, row2_h], fill=(22, 30, 46, 255))
        td.text((8, row2_h - 18), lbl, fill=(242, 246, 255, 255))
        sheet.paste(tile, (cur_x, y2))
        cur_x += 190 + pad

    icon_keys = [
        ("fcx_cebollita", "Cebollita"),
        ("fcx_coheton_mexicano", "Paloma"),
        ("fcx_castillo_pirotecnico", "Castillo Chico"),
        ("fcx_castillo_mediano", "Castillo Med."),
        ("fcx_castillo_grande", "Castillo Gde."),
    ]
    rem_w = w - cur_x - pad
    slot_w = (rem_w - (len(icon_keys) - 1) * 10) // len(icon_keys)
    for i, (ikey, lbl) in enumerate(icon_keys):
        ix = cur_x + i * (slot_w + 10)
        draw.rectangle([ix, y2, ix + slot_w, y2 + row2_h], fill=(20, 26, 40, 255))
        scaled = icons[ikey].resize((128, 128), Image.NEAREST)
        sheet.paste(scaled, (ix + (slot_w - 128) // 2, y2 + 28), scaled)
        draw.text((ix + 10, y2 + row2_h - 24), lbl, fill=(242, 246, 255, 255))

    out = os.path.join(QA_DIR, "phase8a_castles.png")
    sheet.save(out, optimize=True)
    return out


def main():
    icons = generate_item_icons()
    parts = generate_particles()
    tex_paths = generate_prop_textures()
    geos = generate_firework_prop_models_and_entity()
    generate_bp_items_and_recipes()
    update_translations()
    qa_png = generate_qa_sheet(geos, tex_paths, icons)
    print(f"[OK] Pirotecnia Mexicana 2.0 generada: {len(icons)} iconos, {len(parts)} particulas, {len(geos)} modelos 3D, 7 items + 7 recetas.")
    print(f"[OK] Preview QA generado: {qa_png}")


if __name__ == "__main__":
    main()
