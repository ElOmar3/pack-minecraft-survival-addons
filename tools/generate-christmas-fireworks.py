#!/usr/bin/env python3
"""
Generador reproducible (Fase 7A) de Pirotecnia Mexicana + Cohetes Navideños
para Minecraft Bedrock Edition (BDS 1.26.x, cero toggles experimentales).

Genera:
  - 5 íconos pixel-art 16x16 (textures/items/fcx_*.png) + actualiza item_texture.json
  - 1 textura de chispa 16x16 (textures/particle/fcx_spark.png)
  - 6 partículas custom (.particle.json 1.10.0) en particles/
  - 1 entidad 3D multipropósito fcx:firework_prop (BP + RP) con 4 variantes:
      0 = Cebollita Pirotécnica
      1 = Paloma / Cohetón
      2 = Cohete Navideño
      3 = Castillo Pirotécnico (con 2 ruedas giratorias)
  - 5 ítems BP (1.21.50 con minecraft:display_name)
  - 5 recetas de crafteo BP (1.20.10 con unlock)
  - Actualización idempotente de traducciones .lang (RP y BP, UTF-8 sin BOM)
  - Preview 3D isométrico + íconos en docs/qa_audit/phase7a_fireworks.png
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


def write_json(path, data):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def tile_uv_64(col, row):
    """Grilla 4x4 de tiles 16x16 dentro de 64x64."""
    f = {"uv": [col * 16 + 1, row * 16 + 1], "uv_size": [14, 14]}
    return {k: dict(f) for k in ("north", "south", "east", "west", "up", "down")}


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
# 1. ÍCONOS PIXEL-ART 16x16 + TEXTURA DE CHISPA 16x16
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

    # 5. Castillo Pirotécnico (torre de bambú con ruedas tricolores y corona dorada)
    castillo_grid = [
        ".......Y........",
        "......YWy.......",
        ".......Y........",
        ".....kBBBk......",
        "....kRWGWRk.....",
        ".....kBBBk......",
        "...kRBBBBBRk....",
        "..kGWYBBBYWGk...",
        "...kRBBBBBRk....",
        ".....kBBBk......",
        "....kBBBBBk.....",
        "....kB...Bk.....",
        "...kBB...BBk....",
        "...kB.....Bk....",
        "..kkkkkkkkkkk...",
        "................",
    ]
    castillo_pal = {
        "k": (46, 30, 18, 255),
        "B": (166, 118, 62, 255),
        "R": (222, 34, 42, 255),
        "W": (250, 252, 255, 255),
        "G": (28, 158, 62, 255),
        "Y": (250, 206, 52, 255),
        "y": (255, 244, 152, 255),
    }
    icons["fcx_castillo_pirotecnico"] = draw_pixel_art(
        castillo_grid, castillo_pal, os.path.join(RP_ITEMS_TEX, "fcx_castillo_pirotecnico.png")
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
    ):
        td[key] = {"textures": [f"textures/items/{key}"]}
    write_json(item_tex_path, item_tex)

    return icons


# =========================================================================
# 2. PARTÍCULAS CUSTOM (.particle.json 1.10.0)
# =========================================================================

def generate_particles():
    def make_particle(ident, max_parts, amount, lifetime, speed, gravity, drag, size_base, gradient, shape="sphere", radius=0.15, direction="outwards"):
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
            "fcx:cebollita_spark", 32, 16, "math.random(0.35, 0.70)", "math.random(2.5, 4.8)",
            -4.5, 2.2, 0.16,
            {
                "0.0": "#FFFFFFFF",
                "0.25": "#FFFFD43B",
                "0.6": "#FFFF3344",
                "0.85": "#FF22E655",
                "1.0": "#0022E655",
            },
            shape="disc", radius=0.2, direction="outwards",
        ),
        "fcx_bengala_spark.particle.json": make_particle(
            "fcx:bengala_spark", 18, 9, "math.random(0.22, 0.45)", "math.random(1.2, 2.8)",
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
            "fcx:coheton_blast", 56, 42, "math.random(0.55, 1.05)", "math.random(4.5, 9.5)",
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
            "fcx:christmas_rocket_trail", 20, 8, "math.random(0.25, 0.50)", "math.random(0.4, 1.4)",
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
            "fcx:christmas_rocket_burst", 90, 64, "math.random(0.95, 1.55)", "math.random(5.5, 11.0)",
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
            "fcx:castillo_wheel", 40, 22, "math.random(0.45, 0.85)", "math.random(3.2, 6.2)",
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
    }

    for fname, data in particles.items():
        write_json(os.path.join(RP_PARTICLES, fname), data)
    return list(particles.keys())


# =========================================================================
# 3. TEXTURAS 64x64 PIXEL-ART 6A-POLISH PARA LOS 4 MODELOS 3D
# =========================================================================

def fill_tile(px, col, row, fn):
    ox, oy = col * 16, row * 16
    for y in range(16):
        for x in range(16):
            px[ox + x, oy + y] = fn(x, y)


def generate_prop_textures():
    tex_paths = {}

    # Atlas compartido de alta calidad 64x64 por variante (grilla 4x4 tiles de 16x16)
    def build_common_tiles(px, seed_off=0):
        # (0,0) Papel rojo brillante con pliegues y AO
        fill_tile(px, 0, 0, lambda x, y: shade((216, 28, 38), (1.0 + math.sin(x * 0.6 + y * 0.25) * 0.12) * (0.72 if y >= 14 else 1.04) * (0.96 + (hnoise(x, y, 1 + seed_off) % 5) * 0.015)))
        # (1,0) Papel blanco metálico / crema festivo
        fill_tile(px, 1, 0, lambda x, y: shade((246, 248, 254), (0.80 if y >= 14 else 1.0) * (0.95 + (hnoise(x, y, 2 + seed_off) % 6) * 0.015)))
        # (2,0) Papel verde bandera / esmeralda
        fill_tile(px, 2, 0, lambda x, y: shade((24, 146, 56), (1.0 + math.sin(y * 0.5) * 0.10) * (0.74 if y >= 14 else 1.04) * (0.96 + (hnoise(x, y, 3 + seed_off) % 5) * 0.015)))
        # (3,0) Dorado metálico brillante
        fill_tile(px, 3, 0, lambda x, y: (255, 246, 166, 255) if abs(x - 7.5) < 2.2 else shade((244, 194, 42), 1.12 - abs(x - 7.5) / 16.0 * 0.45))
        # (0,1) Mecha oscura trenzada
        fill_tile(px, 0, 1, lambda x, y: shade((68, 56, 46), 0.85 + ((x + y) % 2) * 0.25))
        # (1,1) Chispa encendida brillante
        fill_tile(px, 1, 1, lambda x, y: (255, 252, 210, 255) if (x - 7.5) ** 2 + (y - 7.5) ** 2 < 20 else (255, 186, 42, 255))
        # (2,1) Madera / bambú para estructura de castillo y varilla
        fill_tile(px, 2, 1, lambda x, y: shade((166, 118, 62), (0.88 if x % 4 == 0 else 1.04) * (0.80 if y in (0, 15) else 1.0) * (0.96 + (hnoise(x, y, 4 + seed_off) % 5) * 0.015)))
        # (3,1) Papel periódico / kraft para paloma mexicana
        fill_tile(px, 3, 1, lambda x, y: shade((224, 212, 186), (0.76 if (y in (4, 8, 12) and 2 <= x <= 13 and x % 2 == 0) else 1.0) * (0.94 + (hnoise(x, y, 5 + seed_off) % 6) * 0.018)))
        # (0,2) Franja tricolor (rojo-blanco-verde)
        fill_tile(px, 0, 2, lambda x, y: shade((216, 28, 38) if y < 5 else ((246, 248, 254) if y < 11 else (24, 148, 56)), 0.94 + (hnoise(x, y, 6 + seed_off) % 5) * 0.02))
        # (1,2) Rayas diagonales navideñas rojo/dorado
        fill_tile(px, 1, 2, lambda x, y: shade((246, 198, 46) if ((x + y) % 6 < 2) else (208, 26, 36), 0.95 + (hnoise(x, y, 7 + seed_off) % 4) * 0.02))
        # (2,2) Rueda pirotécnica (borde rojo/verde + centro dorado)
        fill_tile(px, 2, 2, lambda x, y: (255, 224, 88, 255) if (x - 7.5) ** 2 + (y - 7.5) ** 2 < 12 else (shade((218, 30, 38) if ((x + y) % 4 < 2) else (28, 154, 60), 1.0)))
        # (3,2) Base de piedra / soporte oscuro
        fill_tile(px, 3, 2, lambda x, y: shade((96, 86, 78), 0.92 + (hnoise(x, y, 8 + seed_off) % 6) * 0.025))

    for idx, name in enumerate((
        "firework_cebollita",
        "firework_coheton",
        "firework_rocket",
        "firework_castillo",
    )):
        img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
        build_common_tiles(img.load(), seed_off=idx * 17)
        out = os.path.join(RP_FCX_TEX, f"{name}.png")
        img.save(out, optimize=True)
        tex_paths[name] = out
    return tex_paths


# =========================================================================
# 4. GEOMETRÍAS 3D, ANIMACIONES, RENDER CONTROLLER Y ENTIDAD (RP + BP)
# =========================================================================

def generate_firework_prop_models_and_entity():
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
    uv_wheel = tile_uv_64(2, 2)
    uv_base = tile_uv_64(3, 2)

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

    # Variante 2: Cohete Navideño (cuerpo rayado rojo/dorado, aletas verdes, cono dorado, varilla)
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
                    # Aletas
                    cube([-3.2, 5.0, -0.5], [1.2, 3.0, 1.0], uv_red),
                    cube([2.0, 5.0, -0.5], [1.2, 3.0, 1.0], uv_red),
                    cube([-0.5, 5.0, -3.2], [1.0, 3.0, 1.2], uv_green),
                    cube([-0.5, 5.0, 2.0], [1.0, 3.0, 1.2], uv_green),
                ],
            }
        ],
    }

    # Variante 3: Castillo Pirotécnico (torre de bambú 2.2 bloques con 2 ruedas giratorias + corona)
    geo_castillo = {
        "description": {
            "identifier": "geometry.fcx_firework_castillo",
            "texture_width": 64,
            "texture_height": 64,
            "visible_bounds_width": 3.0,
            "visible_bounds_height": 4.0,
            "visible_bounds_offset": [0, 1.8, 0],
        },
        "bones": [
            {
                "name": "body",
                "pivot": [0, 0, 0],
                "cubes": [
                    # Base de soporte
                    cube([-6.0, 0.0, -6.0], [12.0, 1.5, 12.0], uv_base),
                    # 4 postes de bambú
                    cube([-4.5, 1.5, -4.5], [1.6, 26.0, 1.6], uv_wood),
                    cube([2.9, 1.5, -4.5], [1.6, 26.0, 1.6], uv_wood),
                    cube([-4.5, 1.5, 2.9], [1.6, 26.0, 1.6], uv_wood),
                    cube([2.9, 1.5, 2.9], [1.6, 26.0, 1.6], uv_wood),
                    # Travesaños horizontales
                    cube([-5.0, 8.0, -5.0], [10.0, 1.4, 10.0], uv_wood),
                    cube([-5.0, 17.0, -5.0], [10.0, 1.4, 10.0], uv_wood),
                    cube([-4.8, 26.5, -4.8], [9.6, 1.6, 9.6], uv_tri),
                    # Tubos lanza-cohetes en la cima
                    cube([-3.2, 28.1, -1.0], [2.0, 4.2, 2.0], uv_red),
                    cube([-1.0, 28.1, -1.0], [2.0, 5.0, 2.0], uv_gold),
                    cube([1.2, 28.1, -1.0], [2.0, 4.2, 2.0], uv_green),
                    # Estrella navideña en la punta
                    cube([-1.4, 33.1, -1.4], [2.8, 2.8, 2.8], uv_spark, rot=[0, 0, 45], piv=[0, 34.5, 0]),
                ],
            },
            {
                "name": "wheel_low",
                "parent": "body",
                "pivot": [0, 12.5, -5.6],
                "cubes": [
                    cube([-4.5, 11.7, -6.3], [9.0, 1.6, 1.4], uv_wheel),
                    cube([-0.8, 8.0, -6.3], [1.6, 9.0, 1.4], uv_wheel),
                    cube([-1.4, 11.1, -6.7], [2.8, 2.8, 1.8], uv_gold),
                ],
            },
            {
                "name": "wheel_high",
                "parent": "body",
                "pivot": [0, 22.0, -5.6],
                "cubes": [
                    cube([-3.8, 21.3, -6.3], [7.6, 1.4, 1.4], uv_stripe),
                    cube([-0.7, 18.2, -6.3], [1.4, 7.6, 1.4], uv_stripe),
                    cube([-1.2, 20.8, -6.7], [2.4, 2.4, 1.8], uv_spark),
                ],
            },
        ],
    }

    write_json(
        os.path.join(RP_MODELS, "fcx_firework_prop.geo.json"),
        {
            "format_version": "1.12.0",
            "minecraft:geometry": [geo_cebollita, geo_coheton, geo_rocket, geo_castillo],
        },
    )

    # Animaciones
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
                        "rotation": [0, 0, "query.life_time * 420.0"],
                    },
                    "wheel_high": {
                        "rotation": [0, 0, "query.life_time * -540.0"],
                    },
                },
            },
        },
    }
    write_json(os.path.join(RP_ANIMS, "fcx_firework_prop.animation.json"), anims)

    # Render Controller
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
                        ]
                    },
                    "textures": {
                        "Array.skins": [
                            "Texture.cebollita",
                            "Texture.coheton",
                            "Texture.rocket",
                            "Texture.castillo",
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
                },
                "geometry": {
                    "cebollita": "geometry.fcx_firework_cebollita",
                    "coheton": "geometry.fcx_firework_coheton",
                    "rocket": "geometry.fcx_firework_rocket",
                    "castillo": "geometry.fcx_firework_castillo",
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
                        {"wheel_spin": "query.variant == 3"},
                    ]
                },
                "render_controllers": ["controller.render.fcx_firework_prop"],
            }
        },
    }
    write_json(os.path.join(RP_ENTITIES, "fcx_firework_prop.entity.json"), rp_ent)

    # Behavior Entity (BP, 1.21.0 sin experimentales)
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
            },
            "components": {
                "minecraft:variant": {"value": 0},
                "minecraft:collision_box": {"width": 0.4, "height": 0.4},
                "minecraft:physics": {"has_gravity": False, "has_collision": False},
                "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
                "minecraft:knockback_resistance": {"value": 1.0},
                "minecraft:fire_immune": True,
                "minecraft:damage_sensor": {
                    "triggers": [{"cause": "all", "deals_damage": "no"}]
                },
            },
            "events": {
                "fcx:set_cebollita": {"add": {"component_groups": ["fcx:var_0"]}},
                "fcx:set_coheton": {"add": {"component_groups": ["fcx:var_1"]}},
                "fcx:set_rocket": {"add": {"component_groups": ["fcx:var_2"]}},
                "fcx:set_castillo": {"add": {"component_groups": ["fcx:var_3"]}},
            },
        },
    }
    write_json(os.path.join(BP_ENTITIES, "fcx_firework_prop.json"), bp_ent)

    return [geo_cebollita, geo_coheton, geo_rocket, geo_castillo]


# =========================================================================
# 5. 5 ÍTEMS BP (1.21.50) + 5 RECETAS DE CRAFTEO (1.20.10) + TRADUCCIONES
# =========================================================================

FIREWORK_ITEMS = [
    ("fcx:cebollita", "fcx_cebollita", 64, "Cebollita Pirotécnica", "Spinning Firecracker"),
    ("fcx:luz_bengala", "fcx_luz_bengala", 16, "Luz de Bengala (Chispita)", "Holiday Sparkler"),
    ("fcx:coheton_mexicano", "fcx_coheton_mexicano", 32, "Paloma / Cohetón", "Mexican Firecracker"),
    ("fcx:christmas_firework", "fcx_christmas_firework", 64, "Cohete Navideño", "Christmas Rocket"),
    ("fcx:castillo_pirotecnico", "fcx_castillo_pirotecnico", 8, "Castillo Pirotécnico", "Firework Castle Tower"),
]


def generate_bp_items_and_recipes():
    for ident, icon, stack, name_es, _ in FIREWORK_ITEMS:
        short = ident.split(":")[1]
        item_json = {
            "format_version": "1.21.50",
            "minecraft:item": {
                "description": {
                    "identifier": ident,
                    "menu_category": {"category": "items"},
                },
                "components": {
                    "minecraft:icon": icon,
                    "minecraft:display_name": {"value": name_es},
                    "minecraft:max_stack_size": stack,
                    "minecraft:hand_equipped": ident == "fcx:luz_bengala",
                },
            },
        }
        write_json(os.path.join(BP_ITEMS, f"fcx_{short}.json"), item_json)

    # 5 Recetas de crafteo temáticas (1.20.10 con unlock)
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
                "pattern": ["RGY", "PGP", " T "],
                "key": {
                    "R": {"item": "minecraft:red_dye"},
                    "G": {"item": "minecraft:green_dye"},
                    "Y": {"item": "minecraft:yellow_dye"},
                    "P": {"item": "minecraft:paper"},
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
    }
    # Ajuste en receta de cohete navideño para incluir pólvora real en el centro
    recipes["fcx_christmas_firework_recipe.json"]["minecraft:recipe_shaped"]["pattern"] = ["RYD", "PGP", " T "]
    recipes["fcx_christmas_firework_recipe.json"]["minecraft:recipe_shaped"]["key"] = {
        "R": {"item": "minecraft:red_dye"},
        "Y": {"item": "minecraft:yellow_dye"},
        "D": {"item": "minecraft:green_dye"},
        "P": {"item": "minecraft:paper"},
        "G": {"item": "minecraft:gunpowder"},
        "T": {"item": "minecraft:stick"},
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
            for ident, _, _, name_es, name_en in FIREWORK_ITEMS:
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
# 6. MINI-RENDERIZADOR 3D ISOMÉTRICO PARA QA VISUAL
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


def render_geo_tile(geo, tex_img, w=230, h=250):
    tw, th = tex_img.size
    tex_px = tex_img.load()
    face_defs = [
        ("north", (0, 1, 2, 3), 0.96),
        ("south", (5, 4, 7, 6), 0.72),
        ("west",  (4, 0, 3, 7), 0.80),
        ("east",  (1, 5, 6, 2), 0.88),
        ("up",    (4, 5, 1, 0), 1.06),
        ("down",  (3, 2, 6, 7), 0.58),
    ]
    yaw, pitch = math.radians(34.0), math.radians(22.0)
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
                # Backface cull
                ux, uy = pts3[1][0] - pts3[0][0], pts3[1][1] - pts3[0][1]
                vx, vy = pts3[2][0] - pts3[0][0], pts3[2][1] - pts3[0][1]
                if ux * vy - uy * vx > 0:
                    continue
                depth = sum(p[2] for p in pts3) * 0.25
                uvs = [(u0, v0), (u0 + uw, v0), (u0 + uw, v0 + vh), (u0, v0 + vh)]
                quads.append((depth, pts3, uvs, light))

    tile = Image.new("RGBA", (w, h), (20, 26, 38, 255))
    if not quads:
        return tile
    xs = [p[0] for q in quads for p in q[1]]
    ys = [p[1] for q in quads for p in q[1]]
    span_x = max(1.0, max(xs) - min(xs))
    span_y = max(1.0, max(ys) - min(ys))
    scale = min((w - 36) / span_x, (h - 56) / span_y)
    cx = (min(xs) + max(xs)) * 0.5
    cy_mid = (min(ys) + max(ys)) * 0.5

    quads.sort(key=lambda q: q[0], reverse=True)
    dst_px = tile.load()
    for _, pts3, uvs, light in quads:
        spts = [
            (w * 0.5 + (p[0] - cx) * scale, (h - 24) * 0.5 - (p[1] - cy_mid) * scale, uvs[i][0], uvs[i][1])
            for i, p in enumerate(pts3)
        ]
        _raster_tri(dst_px, w, h, spts[0], spts[1], spts[2], tex_px, tw, th, light)
        _raster_tri(dst_px, w, h, spts[0], spts[2], spts[3], tex_px, tw, th, light)
    return tile


def generate_qa_sheet(geos, tex_paths, icons):
    pad = 14
    w = 4 * 230 + 5 * pad
    h = 36 + 250 + pad + 170 + 2 * pad
    sheet = Image.new("RGBA", (w, h), (14, 18, 28, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 10), "FCX Navidad Fase 7A - Pirotecnia Mexicana + Cohetes Navidenos (4 Modelos 3D + 5 Iconos 16x16)", fill=(248, 224, 132, 255))

    labels = [
        ("Var 0: Cebollita", "firework_cebollita"),
        ("Var 1: Paloma / Coheton", "firework_coheton"),
        ("Var 2: Cohete Navideno", "firework_rocket"),
        ("Var 3: Castillo Pirotecnico", "firework_castillo"),
    ]
    for i, (geo, (lbl, tkey)) in enumerate(zip(geos, labels)):
        tex_img = Image.open(tex_paths[tkey]).convert("RGBA")
        tile = render_geo_tile(geo, tex_img, 230, 250)
        td = ImageDraw.Draw(tile)
        td.rectangle([0, 224, 230, 250], fill=(12, 16, 26, 255))
        td.text((8, 230), lbl, fill=(236, 244, 255, 255))
        sheet.paste(tile, (pad + i * (230 + pad), 36 + pad))

    # Fila inferior: 5 íconos 16x16 escalados 8x (128x128)
    y_icons = 36 + pad + 250 + pad
    icon_keys = [
        ("fcx_cebollita", "Cebollita"),
        ("fcx_luz_bengala", "Luz Bengala"),
        ("fcx_coheton_mexicano", "Coheton"),
        ("fcx_christmas_firework", "Cohete Xmas"),
        ("fcx_castillo_pirotecnico", "Castillo"),
    ]
    slot_w = (w - 6 * pad) // 5
    for i, (ikey, lbl) in enumerate(icon_keys):
        x0 = pad + i * (slot_w + pad)
        draw.rectangle([x0, y_icons, x0 + slot_w, y_icons + 164], fill=(22, 28, 42, 255))
        scaled = icons[ikey].resize((128, 128), Image.NEAREST)
        sheet.paste(scaled, (x0 + (slot_w - 128) // 2, y_icons + 8), scaled)
        draw.text((x0 + 10, y_icons + 142), lbl, fill=(242, 246, 255, 255))

    out = os.path.join(QA_DIR, "phase7a_fireworks.png")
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
    print(f"[OK] Pirotecnia Mexicana generada: {len(icons)} iconos, {len(parts)} particulas, {len(geos)} modelos 3D, 5 items + 5 recetas.")
    print(f"[OK] Preview QA generado: {qa_png}")


if __name__ == "__main__":
    main()
