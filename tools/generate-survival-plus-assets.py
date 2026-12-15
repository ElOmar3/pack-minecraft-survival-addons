#!/usr/bin/env python3
"""
Generador reproducible de assets visuales, entidad 3D, items BP, recetas, particulas y traducciones
para Survival+ Paso 1 y Paso 2 (resource_packs/survival_plus_rp, behavior_packs/survival_utility_addon
y behavior_packs/survival_world_addon):

Paso 1:
- 5 iconos 16x16 RGBA pixel-art (mochila_cuero/hierro/diamante/netherita, silbato_mascotas)
- Particula fcx:sp_pet_sparkle + textura fcx_sp_spark.png
- Panel QA Paso 1 en docs/qa_audit/survival_plus_phase1_qa.png

Paso 2:
- Atlas 3D survival_plus_atlas.png (128x128, optimize=True, tiles libres reservados para Paso 3)
- Entidad 3D compartida fcx:survival_prop (4 variantes: 0 Mostrador Clasico, 1 Mostrador Dorado,
  2 Waystone Piedra Runica, 3 Waystone Obsidiana Dorada) + animaciones waystone_crystal_float/shop_awning_idle
- 2 iconos 16x16 (fcx:tienda_jugador, fcx:obelisco_waystone) + items BP + 2 recetas + textos UTF-8 sin BOM
- 2 particulas 1.10.0 (fcx:sp_waystone_warp, fcx:sp_shop_coin)
- Panel QA 3D en docs/qa_audit/survival_plus_phase2_qa.png (fuera de Git)
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RP = ROOT / "resource_packs" / "survival_plus_rp"
BP_UTIL = ROOT / "behavior_packs" / "survival_utility_addon"
BP = BP_UTIL
BP_WORLD = ROOT / "behavior_packs" / "survival_world_addon"
BP_RPG = ROOT / "behavior_packs" / "survival_rpg_addon"
QA_DIR = ROOT / "docs" / "qa_audit"

MIN_STD_THRESHOLD = 6.0


def ensure_dirs() -> None:
    for d in (
        RP / "textures" / "items",
        RP / "textures" / "entity",
        RP / "textures" / "particle",
        RP / "particles",
        RP / "models" / "entity",
        RP / "animations",
        RP / "render_controllers",
        RP / "entity",
        RP / "texts",
        BP / "items",
        BP / "recipes",
        BP / "texts",
        BP_WORLD / "items",
        BP_WORLD / "recipes",
        BP_WORLD / "entities",
        BP_WORLD / "texts",
        BP_RPG / "items",
        BP_RPG / "recipes",
        BP_RPG / "texts",
        QA_DIR,
    ):
        d.mkdir(parents=True, exist_ok=True)


def compute_rgba_std(img: Image.Image) -> float:
    """Desviacion estandar sobre canales RGB de pixeles opacos + alfa global."""
    px = list(img.get_flattened_data() if hasattr(img, "get_flattened_data") else img.getdata())
    opaque = [p[:3] for p in px if len(p) >= 4 and p[3] > 20]
    if len(opaque) < 8:
        return 0.0
    lums = [0.299 * r + 0.587 * g + 0.114 * b for r, g, b in opaque]
    mean = sum(lums) / len(lums)
    var = sum((v - mean) ** 2 for v in lums) / len(lums)
    # Incluir contraste cromatico entre canales para evitar false-negatives en azules/verdes
    rs = [p[0] for p in opaque]
    gs = [p[1] for p in opaque]
    bs = [p[2] for p in opaque]
    c_var = sum(
        sum((ch - sum(ch_list) / len(ch_list)) ** 2 for ch in ch_list) / len(ch_list)
        for ch_list in (rs, gs, bs)
    ) / 3.0
    return math.sqrt(max(var, c_var))


def save_icon_from_grid(
    grid: list[str],
    palette: dict[str, tuple[int, int, int, int]],
    out_path: Path,
    label: str,
) -> Image.Image:
    assert len(grid) == 16, f"{label}: altura debe ser 16, es {len(grid)}"
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for y, row in enumerate(grid):
        assert len(row) == 16, f"{label}: fila {y} ancho {len(row)} != 16"
        for x, ch in enumerate(row):
            if ch == ".":
                continue
            assert ch in palette, f"{label}: caracter desconocido '{ch}' en ({x},{y})"
            img.putpixel((x, y), palette[ch])
    std = compute_rgba_std(img)
    assert std >= MIN_STD_THRESHOLD, f"{label}: contraste insuficiente std={std:.2f} < {MIN_STD_THRESHOLD}"
    img.save(out_path, "PNG")
    return img


# Plantilla tactica de mochila 16x16 (contorno oscuro, asa superior, solapa, correas, hebilla y bolsillos laterales)
BACKPACK_GRID = [
    ".....oooooo.....",
    "....oHHHHHHo....",
    "...oHbbbbbbHo...",
    "...obLLLLLLbo...",
    "..oobLLssLLboo..",
    ".oSSbBBBBBBbSSo.",
    ".oSsbDDDDDDbsSo.",
    ".oSsbDDggDDbsSo.",
    ".oSsbDBccBDbsSo.",
    ".oPpbBBBBBBbpPo.",
    ".oPpbBbBBbBbpPo.",
    ".oPpbDdBBdDbpPo.",
    ".ooobDDDDDDbooo.",
    "..oDDDDddddDDo..",
    "..ooDDDDDDDDoo..",
    "...oooooooooo...",
]

# Plantilla mejorada para tier superior (Diamante / Netherita): ribetes, gema/nucleo central, hombreras marcadas
ELITE_BACKPACK_GRID = [
    ".....oooooo.....",
    "....oGGGGGGo....",
    "...oGbLLLLbGo...",
    "...obLGGGGGLbo..",
    "..oobLsGGsLboo..",
    ".oTTbBBBBBBbTTo.",
    ".oTsbDGggGDbSTo.",
    ".oTsbDgCCgDbSTo.",
    ".oTsbDGccGDbSTo.",
    ".oPpbBBBBBBbpPo.",
    ".oPpbBbBBbBbpPo.",
    ".oPpbDdGGdDbpPo.",
    ".ooobDDDDDDbooo.",
    "..oGGDDddDDGGo..",
    "..ooDDDDDDDDoo..",
    "...oooooooooo...",
]


def build_all_icons() -> list[tuple[str, str, Image.Image, float]]:
    results: list[tuple[str, str, Image.Image, float]] = []

    # 1. Mochila Tactica de Cuero
    leather_pal = {
        "o": (34, 19, 10, 255),      # contorno oscuro
        "H": (122, 74, 38, 255),     # asa / costura clara
        "b": (92, 50, 24, 255),      # borde de solapa
        "L": (189, 121, 63, 255),    # cuero iluminado superior
        "B": (152, 91, 44, 255),     # cuero base medio
        "D": (108, 60, 27, 255),     # cuero sombra
        "d": (74, 39, 16, 255),      # sombra profunda
        "S": (126, 76, 39, 255),     # bolsillo lateral luz
        "s": (72, 42, 20, 255),      # correa oscura
        "P": (104, 59, 28, 255),     # bolsillo lateral base
        "p": (64, 34, 15, 255),      # sombra bolsillo
        "g": (224, 174, 72, 255),    # hebilla bronce brillante
        "c": (166, 114, 34, 255),    # hebilla bronce sombra
    }
    img = save_icon_from_grid(BACKPACK_GRID, leather_pal, RP / "textures/items/fcx_mochila_cuero.png", "mochila_cuero")
    results.append(("fcx_mochila_cuero", "Mochila Cuero", img, compute_rgba_std(img)))

    # 2. Mochila Tactica de Hierro (gris metalico reforzado, remaches brillantes y correas azul-gris oscuro)
    iron_pal = {
        "o": (26, 30, 38, 255),
        "H": (214, 222, 232, 255),
        "b": (82, 90, 104, 255),
        "L": (228, 234, 242, 255),
        "B": (172, 182, 196, 255),
        "D": (118, 127, 142, 255),
        "d": (68, 76, 90, 255),
        "S": (192, 202, 214, 255),
        "s": (58, 65, 78, 255),
        "P": (140, 150, 164, 255),
        "p": (88, 96, 110, 255),
        "g": (250, 210, 92, 255),    # cierre/remache dorado contraste
        "c": (182, 138, 44, 255),
    }
    img = save_icon_from_grid(BACKPACK_GRID, iron_pal, RP / "textures/items/fcx_mochila_hierro.png", "mochila_hierro")
    results.append(("fcx_mochila_hierro", "Mochila Hierro", img, compute_rgba_std(img)))

    # 3. Mochila Tactica de Diamante (cian vibrante, marco acero oscuro, broche dorado)
    diamond_pal = {
        "o": (12, 30, 44, 255),
        "G": (244, 198, 72, 255),    # marco/broche dorado
        "b": (26, 92, 118, 255),     # acero oscuro azulado
        "L": (146, 252, 246, 255),   # diamante highlight specular
        "B": (56, 216, 212, 255),    # diamante turquesa medio
        "D": (26, 148, 162, 255),    # diamante sombra
        "d": (16, 98, 116, 255),     # sombra profunda
        "T": (74, 112, 138, 255),    # marco lateral acero
        "S": (112, 238, 232, 255),   # detalle cian
        "s": (22, 62, 82, 255),      # correa oscura
        "P": (44, 166, 178, 255),    # bolsillo cian
        "p": (20, 84, 98, 255),
        "g": (255, 234, 128, 255),   # centro dorado brillante
        "C": (255, 255, 235, 255),   # destello blanco en broche
        "c": (208, 152, 38, 255),
    }
    img = save_icon_from_grid(ELITE_BACKPACK_GRID, diamond_pal, RP / "textures/items/fcx_mochila_diamante.png", "mochila_diamante")
    results.append(("fcx_mochila_diamante", "Mochila Diamante", img, compute_rgba_std(img)))

    # 4. Mochila Tactica de Netherita (obsidiana/carbon, ribetes dorados, nucleo purpura)
    netherite_pal = {
        "o": (14, 10, 18, 255),
        "G": (245, 192, 66, 255),    # ribete oro antiguo
        "b": (46, 38, 48, 255),
        "L": (96, 82, 98, 255),      # placa superior iluminada
        "B": (64, 54, 68, 255),      # placa netherita base
        "D": (42, 34, 46, 255),      # placa sombra
        "d": (26, 20, 30, 255),
        "T": (196, 142, 42, 255),    # refuerzo oro
        "S": (126, 104, 132, 255),
        "s": (24, 18, 28, 255),
        "P": (54, 46, 58, 255),
        "p": (30, 24, 34, 255),
        "g": (192, 94, 255, 255),    # gema/nucleo purpura brillante
        "C": (244, 188, 255, 255),   # centro brillante de gema
        "c": (132, 44, 198, 255),    # purpura oscuro
    }
    img = save_icon_from_grid(ELITE_BACKPACK_GRID, netherite_pal, RP / "textures/items/fcx_mochila_netherita.png", "mochila_netherita")
    results.append(("fcx_mochila_netherita", "Mochila Netherita", img, compute_rgba_std(img)))

    # 5. Silbato de Mascotas (silbato dorado con boquilla, gema turquesa y cordon rojo)
    whistle_grid = [
        "........oooo....",
        ".......oRRRRo...",
        "......oRr..rRo..",
        ".....oRro..orRo.",
        ".....oRo.oooRRoo",
        "....ooo.oYYYo...",
        "..ooYYYoYLLLYo..",
        ".oYYLLLYYGGGYo..",
        "oYYBGGGGYGCCGYo.",
        "oYYBGGGGYGTTGYo.",
        "oYDBDDDDYGGGGYo.",
        ".ooDDDDDYBBBBYo.",
        "...oDDDDDDDDDo..",
        "....oDDDDDDDo...",
        ".....ooooooo....",
        "................",
    ]
    whistle_pal = {
        "o": (30, 18, 10, 255),      # contorno oscuro
        "R": (222, 48, 56, 255),     # cordon rojo brillante
        "r": (154, 24, 32, 255),     # cordon rojo sombra
        "L": (255, 242, 138, 255),   # oro brillo maximo
        "Y": (246, 196, 58, 255),    # oro medio
        "B": (208, 146, 28, 255),    # oro sombreado
        "D": (146, 92, 16, 255),     # oro sombra profunda
        "G": (36, 224, 212, 255),    # gema turquesa
        "C": (182, 255, 252, 255),   # destello gema
        "T": (18, 146, 148, 255),    # gema sombra
    }
    img = save_icon_from_grid(whistle_grid, whistle_pal, RP / "textures/items/fcx_silbato_mascotas.png", "silbato_mascotas")
    results.append(("fcx_silbato_mascotas", "Silbato Mascotas", img, compute_rgba_std(img)))

    return results


def build_particle_texture() -> Image.Image:
    """Genera textura 16x16 de destello radial estrella suave para fcx:sp_pet_sparkle."""
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    cx, cy = 7.5, 7.5
    for y in range(16):
        for x in range(16):
            dx = abs(x - cx)
            dy = abs(y - cy)
            dist = math.hypot(dx, dy)
            cross = max(0.0, 1.0 - (min(dx, dy) * 0.72 + max(dx, dy) * 0.14))
            core = max(0.0, 1.0 - dist / 6.8)
            val = max(core ** 1.6, cross * max(0.0, 1.0 - dist / 8.0))
            alpha = int(max(0, min(255, round(val * 255))))
            if alpha <= 4:
                continue
            rgb = int(max(185, min(255, round(190 + 65 * val))))
            img.putpixel((x, y), (rgb, rgb, 255, alpha))
    std = compute_rgba_std(img)
    assert std >= MIN_STD_THRESHOLD, f"fcx_sp_spark: std={std:.2f} < {MIN_STD_THRESHOLD}"
    img.save(RP / "textures/particle/fcx_sp_spark.png", "PNG")
    return img


def build_pack_icon() -> None:
    """Icono 128x128 limpio del ecosistema Survival+ para BP y RP."""
    img = Image.new("RGBA", (128, 128), (18, 24, 34, 255))
    draw = ImageDraw.Draw(img)
    # Fondo degradado sutil + marco diamante/oro
    for y in range(128):
        r = int(16 + 18 * (y / 127))
        g = int(28 + 26 * (y / 127))
        b = int(44 + 34 * (y / 127))
        draw.line([(0, y), (127, y)], fill=(r, g, b, 255))
    draw.rectangle([4, 4, 123, 123], outline=(48, 212, 200, 255), width=4)
    draw.rectangle([10, 10, 117, 117], outline=(238, 186, 62, 255), width=2)

    # Escalar mochila de diamante 4x en el centro-izq y silbato 3x arriba-der
    d_img = Image.open(RP / "textures/items/fcx_mochila_diamante.png").resize((64, 64), Image.NEAREST)
    w_img = Image.open(RP / "textures/items/fcx_silbato_mascotas.png").resize((48, 48), Image.NEAREST)
    img.paste(d_img, (18, 42), d_img)
    img.paste(w_img, (66, 20), w_img)
    # Simbolo '+' dorado grande
    draw.rectangle([90, 82, 98, 112], fill=(246, 202, 74, 255), outline=(30, 18, 10, 255))
    draw.rectangle([79, 93, 109, 101], fill=(246, 202, 74, 255), outline=(30, 18, 10, 255))

    img.save(RP / "pack_icon.png", "PNG")
    img.save(BP / "pack_icon.png", "PNG")


def write_particle_json() -> None:
    particle = {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:sp_pet_sparkle",
                "basic_render_parameters": {
                    "material": "particles_add",
                    "texture": "textures/particle/fcx_sp_spark",
                },
            },
            "components": {
                "minecraft:emitter_initialization": {
                    "creation_expression": (
                        "variable.has_rgb = (variable.r + variable.g + variable.b) > 0.001;"
                        "variable.cr = variable.has_rgb ? variable.r : 0.25;"
                        "variable.cg = variable.has_rgb ? variable.g : 0.92;"
                        "variable.cb = variable.has_rgb ? variable.b : 0.78;"
                    )
                },
                "minecraft:emitter_rate_instant": {
                    "num_particles": 26
                },
                "minecraft:emitter_lifetime_once": {
                    "active_time": 0.1
                },
                "minecraft:emitter_shape_sphere": {
                    "radius": 0.55,
                    "direction": "outwards"
                },
                "minecraft:particle_lifetime_expression": {
                    "max_lifetime": "math.random(0.85, 1.45)"
                },
                "minecraft:particle_initial_speed": "math.random(1.4, 3.8)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": [0, 1.6, 0],
                    "linear_drag_coefficient": 2.2
                },
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.16 + math.abs(math.sin(v.particle_age * 520.0)) * 0.08",
                        "0.16 + math.abs(math.sin(v.particle_age * 520.0)) * 0.08"
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {
                        "texture_width": 16,
                        "texture_height": 16,
                        "uv": [0, 0],
                        "uv_size": [16, 16]
                    }
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "math.clamp(variable.cr * (0.78 + 0.22 * math.sin(v.particle_random_1 * 6.28)), 0.05, 1.0)",
                        "math.clamp(variable.cg * (0.78 + 0.22 * math.cos(v.particle_random_2 * 6.28)), 0.05, 1.0)",
                        "math.clamp(variable.cb * (0.78 + 0.22 * math.sin(v.particle_random_3 * 6.28)), 0.05, 1.0)",
                        "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.7)"
                    ]
                },
            },
        },
    }
    (RP / "particles" / "fcx_sp_pet_sparkle.particle.json").write_text(
        json.dumps(particle, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )


def write_item_textures_and_bp_defs() -> None:
    specs = [
        {
            "key": "mochila_cuero",
            "category": "equipment",
            "name_es": "Mochila Táctica de Cuero",
            "name_en": "Leather Tactical Backpack",
            "glint": False,
        },
        {
            "key": "mochila_hierro",
            "category": "equipment",
            "name_es": "Mochila Táctica de Hierro",
            "name_en": "Iron Tactical Backpack",
            "glint": False,
        },
        {
            "key": "mochila_diamante",
            "category": "equipment",
            "name_es": "Mochila Táctica de Diamante",
            "name_en": "Diamond Tactical Backpack",
            "glint": False,
        },
        {
            "key": "mochila_netherita",
            "category": "equipment",
            "name_es": "Mochila Táctica de Netherita",
            "name_en": "Netherite Tactical Backpack",
            "glint": True,
        },
        {
            "key": "silbato_mascotas",
            "category": "equipment",
            "name_es": "Silbato de Mascotas",
            "name_en": "Pet Whistle",
            "glint": True,
        },
    ]

    tex_data = {}
    for s in specs:
        tex_key = f"fcx_{s['key']}"
        tex_data[tex_key] = {"textures": [f"textures/items/{tex_key}"]}

        components = {
            "minecraft:icon": tex_key,
            "minecraft:display_name": {"value": s["name_es"]},
            "minecraft:max_stack_size": 1,
            "minecraft:hand_equipped": s["key"] == "silbato_mascotas",
        }
        if s["glint"]:
            components["minecraft:glint"] = True

        item_doc = {
            "format_version": "1.21.50",
            "minecraft:item": {
                "description": {
                    "identifier": f"fcx:{s['key']}",
                    "menu_category": {"category": s["category"]},
                },
                "components": components,
            },
        }
        (BP / "items" / f"{tex_key}.json").write_text(
            json.dumps(item_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )

    item_tex_doc = {
        "resource_pack_name": "survival_plus_rp",
        "texture_name": "atlas.items",
        "texture_data": tex_data,
    }
    (RP / "textures" / "item_texture.json").write_text(
        json.dumps(item_tex_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    # 5 Recetas (format_version 1.20.10 con unlock)
    recipes = [
        {
            "file": "fcx_mochila_cuero.json",
            "id": "fcx:mochila_cuero_recipe",
            "pattern": ["LSL", "LCL", "LLL"],
            "key": {
                "L": {"item": "minecraft:leather"},
                "S": {"item": "minecraft:string"},
                "C": {"item": "minecraft:chest"},
            },
            "unlock": [{"item": "minecraft:leather"}],
            "result": {"item": "fcx:mochila_cuero", "count": 1},
        },
        {
            "file": "fcx_mochila_hierro.json",
            "id": "fcx:mochila_hierro_recipe",
            "pattern": ["III", "IMI", "ICI"],
            "key": {
                "I": {"item": "minecraft:iron_ingot"},
                "M": {"item": "fcx:mochila_cuero"},
                "C": {"item": "minecraft:chest"},
            },
            "unlock": [{"item": "fcx:mochila_cuero"}, {"item": "minecraft:iron_ingot"}],
            "result": {"item": "fcx:mochila_hierro", "count": 1},
        },
        {
            "file": "fcx_mochila_diamante.json",
            "id": "fcx:mochila_diamante_recipe",
            "pattern": ["DDD", "DMD", "DDD"],
            "key": {
                "D": {"item": "minecraft:diamond"},
                "M": {"item": "fcx:mochila_hierro"},
            },
            "unlock": [{"item": "fcx:mochila_hierro"}, {"item": "minecraft:diamond"}],
            "result": {"item": "fcx:mochila_diamante", "count": 1},
        },
        {
            "file": "fcx_mochila_netherita.json",
            "id": "fcx:mochila_netherita_recipe",
            "pattern": [" G ", "NMN", " N "],
            "key": {
                "N": {"item": "minecraft:netherite_ingot"},
                "G": {"item": "minecraft:gold_ingot"},
                "M": {"item": "fcx:mochila_diamante"},
            },
            "unlock": [{"item": "fcx:mochila_diamante"}, {"item": "minecraft:netherite_ingot"}],
            "result": {"item": "fcx:mochila_netherita", "count": 1},
        },
        {
            "file": "fcx_silbato_mascotas.json",
            "id": "fcx:silbato_mascotas_recipe",
            "pattern": [" S ", "GDG", " B "],
            "key": {
                "S": {"item": "minecraft:string"},
                "G": {"item": "minecraft:gold_ingot"},
                "D": {"item": "minecraft:diamond"},
                "B": {"item": "minecraft:bone"},
            },
            "unlock": [{"item": "minecraft:bone"}, {"item": "minecraft:gold_ingot"}],
            "result": {"item": "fcx:silbato_mascotas", "count": 1},
        },
    ]

    for r in recipes:
        doc = {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": r["id"]},
                "tags": ["crafting_table"],
                "pattern": r["pattern"],
                "key": r["key"],
                "unlock": r["unlock"],
                "result": r["result"],
            },
        }
        (BP / "recipes" / r["file"]).write_text(
            json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )

    # Traducciones duales (UTF-8 sin BOM en RP y BP)
    langs_json = json.dumps(["es_MX", "es_ES", "en_US"], indent=2) + "\n"
    es_lines = []
    en_lines = []
    for s in specs:
        full = f"fcx:{s['key']}"
        es_lines.append(f"item.{full}={s['name_es']}")
        es_lines.append(f"item.{full}.name={s['name_es']}")
        en_lines.append(f"item.{full}={s['name_en']}")
        en_lines.append(f"item.{full}.name={s['name_en']}")

    for base in (RP, BP):
        tdir = base / "texts"
        (tdir / "languages.json").write_text(langs_json, encoding="utf-8")
        (tdir / "es_MX.lang").write_text("\n".join(es_lines) + "\n", encoding="utf-8")
        (tdir / "es_ES.lang").write_text("\n".join(es_lines) + "\n", encoding="utf-8")
        (tdir / "en_US.lang").write_text("\n".join(en_lines) + "\n", encoding="utf-8")

    return tex_data, es_lines, en_lines


def render_qa_sheet(
    icons: list[tuple[str, str, Image.Image, float]], spark_img: Image.Image
) -> Path:
    items = icons + [("fcx_sp_spark", "Particula Sparkle", spark_img, compute_rgba_std(spark_img))]
    col_w = 240
    row_h = 330
    cols = 3
    rows = math.ceil(len(items) / cols)
    w = cols * col_w + 40
    h = rows * row_h + 70
    canvas = Image.new("RGBA", (w, h), (22, 26, 36, 255))
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.load_default()
    draw.text((20, 18), "Survival+ Paso 1 QA Sheet - Icons 16x16 (Clean + Pixel Grid) & Particle", fill=(235, 242, 255, 255), font=font)

    for idx, (key, title, img, std) in enumerate(items):
        col = idx % cols
        row = idx // cols
        x0 = 20 + col * col_w
        y0 = 56 + row * row_h

        # Tarjeta
        draw.rectangle([x0, y0, x0 + col_w - 14, y0 + row_h - 14], fill=(32, 38, 52, 255), outline=(64, 78, 102, 255), width=2)
        draw.text((x0 + 12, y0 + 10), f"{title}", fill=(246, 214, 110, 255), font=font)
        draw.text((x0 + 12, y0 + 26), f"{key} | std={std:.2f}", fill=(176, 204, 226, 255), font=font)

        # Vista limpia 7x (112x112)
        clean_x, clean_y = x0 + 12, y0 + 48
        draw.rectangle([clean_x - 2, clean_y - 2, clean_x + 98, clean_y + 98], fill=(44, 52, 68, 255), outline=(92, 108, 134, 255))
        scaled_clean = img.resize((96, 96), Image.NEAREST)
        canvas.paste(scaled_clean, (clean_x, clean_y), scaled_clean)
        draw.text((clean_x + 24, clean_y + 102), "Clean 6x", fill=(160, 178, 200, 255), font=font)

        # Vista con rejilla 16x16 (112x112)
        grid_x, grid_y = x0 + 120, y0 + 48
        draw.rectangle([grid_x - 2, grid_y - 2, grid_x + 98, grid_y + 98], fill=(18, 22, 30, 255), outline=(92, 108, 134, 255))
        canvas.paste(scaled_clean, (grid_x, grid_y), scaled_clean)
        for g in range(1, 16):
            gx = grid_x + g * 6
            gy = grid_y + g * 6
            draw.line([(gx, grid_y), (gx, grid_y + 95)], fill=(255, 255, 255, 42))
            draw.line([(grid_x, gy), (grid_x + 95, gy)], fill=(255, 255, 255, 42))
        draw.text((grid_x + 18, grid_y + 102), "Grid 16x16", fill=(160, 178, 200, 255), font=font)

        # Vista 1:1 escala real sobre tablero ajedrez
        real_x, real_y = x0 + 12, y0 + 180
        draw.rectangle([real_x - 2, real_y - 2, real_x + 18, real_y + 18], fill=(60, 68, 86, 255), outline=(120, 136, 160, 255))
        canvas.paste(img, (real_x, real_y), img)
        draw.text((real_x + 26, real_y + 2), "1:1 (16px)", fill=(160, 178, 200, 255), font=font)

    out_path = QA_DIR / "survival_plus_phase1_qa.png"
    canvas.save(out_path, "PNG")
    return out_path


def clamp_u8(val: float) -> int:
    return max(0, min(255, int(round(val))))


# =============================================================================
# PASO 2: ATLAS 128x128, ENTIDAD 3D fcx:survival_prop, 2 ICONOS, 2 PARTICULAS
# =============================================================================

ATLAS_TILES = {
    "oak_plank": (0, 0),
    "oak_beam": (16, 0),
    "awning_red": (32, 0),
    "counter_drawers": (48, 0),
    "brass_register": (64, 0),
    "spruce_plank": (80, 0),
    "awning_navy": (96, 0),
    "vitrine_lantern": (112, 0),
    "gold_register": (0, 16),
    "emerald_velvet": (16, 16),
    "stone_pedestal": (32, 16),
    "stone_rune": (48, 16),
    "cyan_crystal": (64, 16),
    "obsidian_gold": (80, 16),
    "obsidian_rune": (96, 16),
    "prism_crystal": (112, 16),
    # Paso 3: Mesa Arcana & Desencantador 3D (fila y=32, conservando filas y=0..31 intactas)
    "arcane_obsidian": (0, 32),
    "arcane_gold_trim": (16, 32),
    "arcane_cloth": (32, 32),
    "arcane_amethyst": (48, 32),
    "arcane_book_cover": (64, 32),
    "arcane_book_page": (80, 32),
    # Paso 4: Estacion de Cocina Gourmet 3D (fila y=48, conservando filas y=0..47 intactas)
    "kitchen_brick": (0, 48),
    "kitchen_wood": (16, 48),
    "kitchen_hearth": (32, 48),
    "kitchen_board": (48, 48),
    "kitchen_copper_pot": (64, 48),
    "kitchen_stew_top": (80, 48),
}


def _fill_tile(atlas: Image.Image, tile_name: str, fn) -> None:
    tx, ty = ATLAS_TILES[tile_name]
    tile = Image.new("RGBA", (16, 16), (0, 0, 0, 255))
    for y in range(16):
        for x in range(16):
            tile.putpixel((x, y), fn(x, y))
    std = compute_rgba_std(tile)
    assert std >= MIN_STD_THRESHOLD, f"Atlas tile {tile_name}: std={std:.2f} < {MIN_STD_THRESHOLD}"
    atlas.paste(tile, (tx, ty))


def build_survival_plus_atlas() -> Image.Image:
    """Genera textures/entity/survival_plus_atlas.png (128x128) dejando filas y=32..127 libres para Paso 3."""
    atlas = Image.new("RGBA", (128, 128), (0, 0, 0, 0))

    def oak_plank(x: int, y: int):
        if y in (0, 8, 15) or x in (0, 15):
            return (112, 72, 36, 255)
        grain = ((x * 5 + y * 3) % 7) - 3
        return (clamp_u8(178 + grain * 4), clamp_u8(124 + grain * 3), clamp_u8(70 + grain * 2), 255)

    def oak_beam(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (74, 44, 20, 255)
        if x in (1, 14) or y in (1, 14):
            return (142, 92, 46, 255)
        stripe = 1 if (y % 4 == 0) else 0
        return (116 + stripe * 14, 72 + stripe * 10, 34 + stripe * 6, 255)

    def awning_red(x: int, y: int):
        if y >= 13:
            return (245, 224, 170, 255) if (x % 2 == 0) else (164, 28, 30, 255)
        stripe = ((x // 4) % 2) == 0
        shade = -18 if y in (0, 12) else (10 if y in (3, 4) else 0)
        if stripe:
            return (clamp_u8(212 + shade), clamp_u8(42 + shade // 2), clamp_u8(44 + shade // 2), 255)
        return (clamp_u8(244 + shade // 2), clamp_u8(232 + shade // 2), clamp_u8(212 + shade // 2), 255)

    def counter_drawers(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (82, 48, 22, 255)
        if y in (7, 8):
            return (96, 58, 28, 255)
        # Dos cajones apilados con manijas de bronce
        in_top = 2 <= y <= 5 and 2 <= x <= 13
        in_bot = 10 <= y <= 13 and 2 <= x <= 13
        if in_top or in_bot:
            if (y in (3, 11)) and (x in (7, 8)):
                return (236, 186, 68, 255)
            if x in (2, 13) or y in (2, 5, 10, 13):
                return (118, 72, 34, 255)
            return (162, 108, 58, 255)
        return (146, 94, 48, 255)

    def brass_register(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (94, 62, 18, 255)
        if 2 <= y <= 5 and 3 <= x <= 12:
            # Pantalla / visor de precio crema con digitos
            return (36, 96, 54, 255) if (y in (3, 4) and x in (5, 7, 9, 10)) else (238, 234, 206, 255)
        if 8 <= y <= 13 and 2 <= x <= 13 and (x + y) % 2 == 0:
            return (248, 214, 112, 255)
        return (196, 142, 46, 255)

    def spruce_plank(x: int, y: int):
        if y in (0, 15) or x in (0, 15):
            return (42, 26, 18, 255)
        if y in (1, 14):
            return (226, 178, 60, 255)  # filete dorado elegante
        grain = ((x * 3 + y * 5) % 5) - 2
        return (clamp_u8(84 + grain * 4), clamp_u8(54 + grain * 3), clamp_u8(38 + grain * 2), 255)

    def awning_navy(x: int, y: int):
        if y >= 13:
            return (250, 204, 72, 255) if (x % 2 == 0) else (22, 44, 84, 255)
        stripe = ((x // 4) % 2) == 0
        shade = -14 if y in (0, 12) else (12 if y in (3, 4) else 0)
        if stripe:
            return (clamp_u8(28 + shade // 2), clamp_u8(58 + shade // 2), clamp_u8(116 + shade), 255)
        return (clamp_u8(240 + shade // 2), clamp_u8(192 + shade // 2), clamp_u8(58 + shade // 2), 255)

    def vitrine_lantern(x: int, y: int):
        if x in (0, 1, 14, 15) or y in (0, 1, 14, 15):
            return (198, 150, 44, 255) if ((x + y) % 2 == 0) else (58, 42, 26, 255)
        dist = math.hypot(x - 7.5, y - 7.5)
        if dist < 2.8:
            return (255, 246, 172, 255)
        if dist < 5.0:
            return (252, 188, 66, 255)
        return (126, 198, 214, 255)

    def gold_register(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (124, 84, 14, 255)
        if 2 <= y <= 5 and 3 <= x <= 12:
            return (44, 232, 178, 255) if (y in (3, 4) and x in (4, 6, 8, 11)) else (22, 62, 58, 255)
        if 8 <= y <= 13 and 2 <= x <= 13 and (x % 3 != 0 and y % 2 == 0):
            return (255, 244, 158, 255)
        return (236, 184, 48, 255)

    def emerald_velvet(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (232, 182, 52, 255)
        if x in (1, 14) or y in (1, 14):
            return (14, 82, 52, 255)
        dx, dy = abs(x - 7.5), abs(y - 7.5)
        if abs(dx + dy - 4.0) < 0.8:
            return (248, 210, 88, 255)
        return (24, 134, 84, 255)

    def stone_pedestal(x: int, y: int):
        if x in (0, 15) or y in (0, 15) or y == 8 or (x == 8 and y < 8) or (x == 4 and y > 8):
            return (64, 70, 78, 255)
        if x in (1, 9) or y in (1, 9):
            return (156, 166, 178, 255)
        noise = ((x * 7 + y * 11) % 5) - 2
        return (clamp_u8(118 + noise * 5), clamp_u8(126 + noise * 5), clamp_u8(136 + noise * 5), 255)

    def stone_rune(x: int, y: int):
        dx = abs(x - 7.5)
        dy = abs(y - 7.5)
        if (abs(dx + dy - 4.5) <= 0.8) or (abs(dx) <= 0.6 and 2 <= y <= 13) or (dx <= 1.2 and dy <= 1.2):
            if dx <= 1.2 and dy <= 1.2:
                return (206, 255, 252, 255)
            return (36, 232, 224, 255)
        if (abs(dx + dy - 5.5) <= 1.0) or (abs(dx) <= 1.6 and 1 <= y <= 14):
            return (34, 62, 74, 255)
        return stone_pedestal(x, y)

    def cyan_crystal(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (18, 114, 128, 255)
        if x + y < 10:
            return (212, 255, 252, 255)
        if x + y < 20:
            return (46, 236, 232, 255)
        return (20, 158, 174, 255)

    def obsidian_gold(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (242, 186, 52, 255)
        if x in (1, 14) or y in (1, 14):
            return (148, 98, 22, 255)
        fleck = ((x * 13 + y * 7) % 11) == 0
        if fleck:
            return (78, 48, 112, 255)
        return (28, 20, 42, 255)

    def obsidian_rune(x: int, y: int):
        dx = abs(x - 7.5)
        dy = abs(y - 7.5)
        if x in (0, 15) or y in (0, 15):
            return (218, 166, 44, 255)
        if abs(dx - dy) <= 0.8 and 2 <= x <= 13 and 2 <= y <= 13:
            return (236, 134, 255, 255)
        if (abs(dx) <= 1.2 and dy <= 1.2) or (abs(dy) <= 0.6 and 3 <= x <= 12):
            return (255, 224, 132, 255)
        return (30, 22, 46, 255)

    def prism_crystal(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (242, 190, 62, 255)
        if x + y < 9:
            return (255, 236, 255, 255)
        if x + y < 19:
            return (206, 86, 255, 255)
        return (116, 36, 184, 255)

    def arcane_obsidian(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (14, 10, 24, 255)
        if (x in (1, 14) or y in (1, 14)) and (x + y) % 3 != 0:
            return (72, 42, 114, 255)
        fleck = ((x * 11 + y * 5) % 9) == 0
        if fleck:
            return (108, 62, 156, 255)
        return (26, 18, 40, 255)

    def arcane_gold_trim(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (94, 60, 14, 255)
        if (x in (3, 12) and y in (3, 12)) or (x in (7, 8) and y in (7, 8)):
            return (192, 86, 255, 255)
        if x in (1, 14) or y in (1, 14):
            return (254, 224, 114, 255)
        return (224, 168, 42, 255)

    def arcane_cloth(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (244, 194, 64, 255)
        if x in (1, 14) or y in (1, 14):
            return (64, 16, 88, 255)
        dx, dy = abs(x - 7.5), abs(y - 7.5)
        if abs(dx + dy - 4.2) < 0.85:
            return (52, 228, 244, 255)
        if dx <= 1.2 and dy <= 1.2:
            return (255, 232, 136, 255)
        shade = 10 if (x + y) % 4 == 0 else 0
        return (clamp_u8(116 + shade), clamp_u8(32 + shade // 2), clamp_u8(152 + shade), 255)

    def arcane_amethyst(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (82, 22, 126, 255)
        if x + y < 10:
            return (255, 228, 255, 255)
        if x + y < 19:
            return (210, 98, 255, 255)
        return (138, 44, 198, 255)

    def arcane_book_cover(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (236, 184, 56, 255)
        if (x < 3 or x > 12) and (y < 3 or y > 12):
            return (252, 214, 96, 255)
        grain = ((x * 3 + y * 7) % 5) - 2
        return (clamp_u8(136 + grain * 4), clamp_u8(28 + grain * 2), clamp_u8(54 + grain * 3), 255)

    def arcane_book_page(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (168, 138, 96, 255)
        if y in (3, 6, 9, 12) and 2 <= x <= 13:
            return (46, 214, 234, 255) if (x + y) % 3 == 0 else (98, 72, 54, 255)
        return (246, 234, 206, 255)

    def kitchen_brick(x: int, y: int):
        # Ladrillo refractario calido con juntas de mortero
        if y in (0, 7, 15):
            return (196, 184, 166, 255)
        row_off = 4 if (y // 8) % 2 == 1 else 0
        if (x + row_off) % 8 == 0:
            return (196, 184, 166, 255)
        grain = ((x * 5 + y * 7) % 5) - 2
        if y in (1, 8):
            return (clamp_u8(192 + grain * 4), clamp_u8(94 + grain * 3), clamp_u8(62 + grain * 2), 255)
        return (clamp_u8(162 + grain * 5), clamp_u8(74 + grain * 4), clamp_u8(50 + grain * 3), 255)

    def kitchen_wood(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (68, 38, 18, 255)
        if y in (1, 14):
            return (162, 102, 52, 255)
        grain = ((x * 3 + y * 5) % 6) - 2
        return (clamp_u8(136 + grain * 5), clamp_u8(84 + grain * 4), clamp_u8(42 + grain * 3), 255)

    def kitchen_hearth(x: int, y: int):
        # Brasero oscuro de hierro con brasas naranja/amarillas
        if x in (0, 1, 14, 15) or y in (0, 1, 14, 15):
            return (44, 42, 48, 255)
        if x in (5, 10) and 2 <= y <= 13:
            return (54, 52, 60, 255)  # barrotes de hierro
        dist = math.hypot(x - 7.5, y - 9.0)
        if dist < 2.8:
            return (255, 232, 102, 255)
        if dist < 4.8:
            return (252, 134, 32, 255)
        if (x + y) % 2 == 0:
            return (176, 46, 20, 255)
        return (62, 34, 28, 255)

    def kitchen_board(x: int, y: int):
        # Tabla de cortar madera clara con tomate rojo, zanahoria y hierbas
        if x in (0, 15) or y in (0, 15):
            return (118, 78, 38, 255)
        if 3 <= x <= 6 and 4 <= y <= 7:
            return (232, 54, 44, 255) if (x + y) % 2 == 0 else (255, 118, 86, 255)  # tomate
        if 9 <= x <= 13 and 5 <= y <= 8:
            return (248, 138, 28, 255)  # zanahoria
        if 5 <= x <= 11 and 10 <= y <= 12:
            return (54, 174, 62, 255) if x % 2 == 0 else (92, 212, 86, 255)  # cilantro/cebollin
        grain = (x + y * 2) % 3
        return (222 - grain * 6, 184 - grain * 5, 128 - grain * 4, 255)

    def kitchen_copper_pot(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (78, 36, 18, 255)
        if y in (2, 3):
            return (242, 184, 92, 255) if x % 2 == 0 else (188, 118, 48, 255)
        if 3 <= x <= 5:
            return (238, 154, 92, 255)  # brillo especular izquierdo
        if x >= 11:
            return (142, 66, 32, 255)  # sombra derecha
        return (196, 102, 52, 255)

    def kitchen_stew_top(x: int, y: int):
        # Tapa cobriza calida con reflejos y perilla dorada central
        if x in (0, 15) or y in (0, 15):
            return (112, 54, 24, 255)
        dist = math.hypot(x - 7.5, y - 7.5)
        if dist < 2.4:
            return (255, 224, 96, 255)
        if dist < 4.8:
            return (224, 138, 66, 255)
        return (176, 86, 40, 255)

    fillers = {
        "oak_plank": oak_plank,
        "oak_beam": oak_beam,
        "awning_red": awning_red,
        "counter_drawers": counter_drawers,
        "brass_register": brass_register,
        "spruce_plank": spruce_plank,
        "awning_navy": awning_navy,
        "vitrine_lantern": vitrine_lantern,
        "gold_register": gold_register,
        "emerald_velvet": emerald_velvet,
        "stone_pedestal": stone_pedestal,
        "stone_rune": stone_rune,
        "cyan_crystal": cyan_crystal,
        "obsidian_gold": obsidian_gold,
        "obsidian_rune": obsidian_rune,
        "prism_crystal": prism_crystal,
        "arcane_obsidian": arcane_obsidian,
        "arcane_gold_trim": arcane_gold_trim,
        "arcane_cloth": arcane_cloth,
        "arcane_amethyst": arcane_amethyst,
        "arcane_book_cover": arcane_book_cover,
        "arcane_book_page": arcane_book_page,
        "kitchen_brick": kitchen_brick,
        "kitchen_wood": kitchen_wood,
        "kitchen_hearth": kitchen_hearth,
        "kitchen_board": kitchen_board,
        "kitchen_copper_pot": kitchen_copper_pot,
        "kitchen_stew_top": kitchen_stew_top,
    }
    for name, fn in fillers.items():
        _fill_tile(atlas, name, fn)

    out_path = RP / "textures" / "entity" / "survival_plus_atlas.png"
    atlas.save(out_path, "PNG", optimize=True)
    return atlas


def _uv_box(faces_tiles: dict[str, str] | str) -> dict:
    """Genera mapa de UVs por cara con margen anti-sangrado (0.25..15.75)."""
    face_names = ("north", "south", "east", "west", "up", "down")
    uv_obj = {}
    for fname in face_names:
        tname = faces_tiles if isinstance(faces_tiles, str) else faces_tiles.get(fname, faces_tiles.get("default", "oak_plank"))
        tx, ty = ATLAS_TILES[tname]
        uv_obj[fname] = {
            "uv": [tx + 0.25, ty + 0.25],
            "uv_size": [15.5, 15.5],
        }
    return uv_obj


def _cube(origin, size, tiles, rotation=None, pivot=None) -> dict:
    c = {
        "origin": [float(v) for v in origin],
        "size": [float(v) for v in size],
        "uv": _uv_box(tiles),
    }
    if rotation is not None:
        c["rotation"] = [float(v) for v in rotation]
    if pivot is not None:
        c["pivot"] = [float(v) for v in pivot]
    return c


def build_survival_prop_geometries() -> list[dict]:
    """Construye los 4 modelos 3D (v0..v3) de fcx:survival_prop en 1.12.0."""
    # v0: Mostrador de Tienda Clasico 3D (Madera Roble + Toldo Rojo/Crema + Caja Bronce)
    shop_classic = {
        "description": {
            "identifier": "geometry.fcx_sp_shop_classic",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 2.4,
            "visible_bounds_height": 2.8,
            "visible_bounds_offset": [0.0, 1.0, 0.0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0.0, 0.0, 0.0],
                "cubes": [
                    # Cuerpo mostrador + cajones frontales
                    _cube([-11, 0, -7], [22, 11, 14], {"north": "counter_drawers", "default": "oak_plank"}),
                    # Patas esquineras de viga oscura
                    _cube([-11.5, 0, -7.5], [2, 11, 2], "oak_beam"),
                    _cube([9.5, 0, -7.5], [2, 11, 2], "oak_beam"),
                    _cube([-11.5, 0, 5.5], [2, 11, 2], "oak_beam"),
                    _cube([9.5, 0, 5.5], [2, 11, 2], "oak_beam"),
                    # Tablero superior
                    _cube([-12, 11, -8], [24, 2, 16], {"up": "oak_plank", "default": "oak_beam"}),
                    # Tarima exhibicion izquierda + mercancia 3D
                    _cube([-9.8, 13, -5.8], [9.5, 1.5, 7.5], "oak_beam"),
                    _cube([-8.8, 14.5, -4.4], [3.6, 2.8, 3.6], "oak_plank"),
                    _cube([-4.2, 14.5, -3.5], [3.2, 3.2, 3.2], "awning_red"),
                    # Caja registradora bronce a la derecha
                    _cube([2.2, 13, -4.6], [6.2, 2.8, 5.2], "brass_register"),
                    _cube([2.8, 15.8, -2.5], [5.0, 3.2, 3.0], "brass_register"),
                    # Postes de toldo (traseros mas altos, delanteros mas bajos)
                    _cube([-11, 13, 5.2], [2, 15, 2], "oak_beam"),
                    _cube([9, 13, 5.2], [2, 15, 2], "oak_beam"),
                    _cube([-11, 13, -7.2], [2, 12.2, 2], "oak_beam"),
                    _cube([9, 13, -7.2], [2, 12.2, 2], "oak_beam"),
                ],
            },
            {
                "name": "awning",
                "parent": "root",
                "pivot": [0.0, 26.0, 0.0],
                "cubes": [
                    _cube([-13, 25.0, -9.2], [26, 2.0, 18.0], "awning_red", rotation=[9.0, 0.0, 0.0], pivot=[0.0, 26.0, 0.0]),
                    _cube([-13, 23.0, -9.5], [26, 2.2, 1.5], "awning_red", rotation=[9.0, 0.0, 0.0], pivot=[0.0, 26.0, 0.0]),
                ],
            },
        ],
    }

    # v1: Mostrador de Tienda Premium Dorado 3D (Abeto Oscuro + Toldo Azul/Oro + Farol + Vitrina)
    shop_gold = {
        "description": {
            "identifier": "geometry.fcx_sp_shop_gold",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 2.6,
            "visible_bounds_height": 2.9,
            "visible_bounds_offset": [0.0, 1.0, 0.0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0.0, 0.0, 0.0],
                "cubes": [
                    _cube([-11, 0, -7], [22, 11, 14], {"north": "spruce_plank", "default": "spruce_plank"}),
                    _cube([-11.5, 0, -7.5], [2.2, 11.2, 2.2], "obsidian_gold"),
                    _cube([9.3, 0, -7.5], [2.2, 11.2, 2.2], "obsidian_gold"),
                    _cube([-11.5, 0, 5.3], [2.2, 11.2, 2.2], "obsidian_gold"),
                    _cube([9.3, 0, 5.3], [2.2, 11.2, 2.2], "obsidian_gold"),
                    _cube([-12, 11, -8], [24, 2, 16], {"up": "emerald_velvet", "default": "spruce_plank"}),
                    # Vitrina luminosa izquierda + bandeja dorada
                    _cube([-9.8, 13, -5.8], [9.4, 5.6, 7.6], {"up": "gold_register", "default": "vitrine_lantern"}),
                    # Caja registradora dorada
                    _cube([2.2, 13, -4.6], [6.4, 2.8, 5.2], "gold_register"),
                    _cube([2.8, 15.8, -2.5], [5.2, 3.4, 3.0], "gold_register"),
                    # Postes + brazo con farolito lateral derecho
                    _cube([-11, 13, 5.2], [2, 15.5, 2], "spruce_plank"),
                    _cube([9, 13, 5.2], [2, 15.5, 2], "spruce_plank"),
                    _cube([-11, 13, -7.2], [2, 12.6, 2], "spruce_plank"),
                    _cube([9, 13, -7.2], [2, 12.6, 2], "spruce_plank"),
                    _cube([10.5, 22.0, -7.0], [3.6, 1.2, 1.4], "obsidian_gold"),
                    _cube([12.0, 17.5, -7.8], [3.0, 4.5, 3.0], "vitrine_lantern"),
                ],
            },
            {
                "name": "awning",
                "parent": "root",
                "pivot": [0.0, 26.5, 0.0],
                "cubes": [
                    _cube([-13, 25.5, -9.2], [26, 2.0, 18.0], "awning_navy", rotation=[9.0, 0.0, 0.0], pivot=[0.0, 26.5, 0.0]),
                    _cube([-13, 23.5, -9.5], [26, 2.2, 1.5], "awning_navy", rotation=[9.0, 0.0, 0.0], pivot=[0.0, 26.5, 0.0]),
                    _cube([-5.0, 27.6, -2.2], [10.0, 2.8, 2.0], {"north": "emerald_velvet", "south": "emerald_velvet", "default": "obsidian_gold"}, rotation=[9.0, 0.0, 0.0], pivot=[0.0, 26.5, 0.0]),
                ],
            },
        ],
    }

    # v2: Obelisco Waystone de Piedra Runica 3D (Pedestal escalonado + Pilar runas cian + Cristal flotante)
    waystone_stone = {
        "description": {
            "identifier": "geometry.fcx_sp_waystone_stone",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 2.0,
            "visible_bounds_height": 3.4,
            "visible_bounds_offset": [0.0, 1.4, 0.0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0.0, 0.0, 0.0],
                "cubes": [
                    _cube([-10, 0, -10], [20, 4, 20], "stone_pedestal"),
                    _cube([-8, 4, -8], [16, 4, 16], "stone_pedestal"),
                    _cube([-5, 8, -5], [10, 17, 10], {"up": "stone_pedestal", "down": "stone_pedestal", "default": "stone_rune"}),
                    _cube([-6.2, 8, -6.2], [2.2, 15, 2.2], "stone_pedestal"),
                    _cube([4.0, 8, -6.2], [2.2, 15, 2.2], "stone_pedestal"),
                    _cube([-6.2, 8, 4.0], [2.2, 15, 2.2], "stone_pedestal"),
                    _cube([4.0, 8, 4.0], [2.2, 15, 2.2], "stone_pedestal"),
                    _cube([-7, 24, -7], [14, 2, 14], "stone_pedestal"),
                    _cube([-5.5, 26, -5.5], [11, 2, 11], "stone_rune"),
                ],
            },
            {
                "name": "crystal",
                "parent": "root",
                "pivot": [0.0, 35.0, 0.0],
                "cubes": [
                    _cube([-3.0, 31.5, -3.0], [6.0, 7.0, 6.0], "cyan_crystal", rotation=[0.0, 45.0, 0.0], pivot=[0.0, 35.0, 0.0]),
                    _cube([-2.0, 38.5, -2.0], [4.0, 2.5, 4.0], "cyan_crystal", rotation=[0.0, 45.0, 0.0], pivot=[0.0, 35.0, 0.0]),
                    _cube([-2.0, 29.0, -2.0], [4.0, 2.5, 4.0], "cyan_crystal", rotation=[0.0, 45.0, 0.0], pivot=[0.0, 35.0, 0.0]),
                ],
            },
        ],
    }

    # v3: Obelisco Waystone de Obsidiana Dorada 3D (Pedestal obsidiana/oro + Aletas + Cristal prismatico)
    waystone_obsidian = {
        "description": {
            "identifier": "geometry.fcx_sp_waystone_obsidian",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 2.2,
            "visible_bounds_height": 3.6,
            "visible_bounds_offset": [0.0, 1.5, 0.0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0.0, 0.0, 0.0],
                "cubes": [
                    _cube([-10.5, 0, -10.5], [21, 4, 21], "obsidian_gold"),
                    _cube([-8, 4, -8], [16, 4.5, 16], "obsidian_gold"),
                    _cube([-5, 8.5, -5], [10, 18.5, 10], {"up": "obsidian_gold", "down": "obsidian_gold", "default": "obsidian_rune"}),
                    # 4 Aletas doradas laterales
                    _cube([-7.5, 10, -1.5], [2.5, 13, 3.0], "obsidian_gold"),
                    _cube([5.0, 10, -1.5], [2.5, 13, 3.0], "obsidian_gold"),
                    _cube([-1.5, 10, -7.5], [3.0, 13, 2.5], "obsidian_gold"),
                    _cube([-1.5, 10, 5.0], [3.0, 13, 2.5], "obsidian_gold"),
                    _cube([-7, 26.5, -7], [14, 2.5, 14], "obsidian_gold"),
                ],
            },
            {
                "name": "crystal",
                "parent": "root",
                "pivot": [0.0, 36.5, 0.0],
                "cubes": [
                    _cube([-3.2, 32.5, -3.2], [6.4, 8.0, 6.4], "prism_crystal", rotation=[0.0, 45.0, 0.0], pivot=[0.0, 36.5, 0.0]),
                    _cube([-4.8, 35.8, -4.8], [9.6, 1.6, 9.6], "obsidian_gold", rotation=[10.0, 22.0, -10.0], pivot=[0.0, 36.5, 0.0]),
                    _cube([-2.0, 40.5, -2.0], [4.0, 2.5, 4.0], "prism_crystal", rotation=[0.0, 45.0, 0.0], pivot=[0.0, 36.5, 0.0]),
                    _cube([-2.0, 30.0, -2.0], [4.0, 2.5, 4.0], "prism_crystal", rotation=[0.0, 45.0, 0.0], pivot=[0.0, 36.5, 0.0]),
                ],
            },
        ],
    }

    # v4: Mesa Arcana & Desencantador 3D (Obsidiana + Oro + Pano purpura + 4 Cristales + Libro flotante)
    arcane_table = {
        "description": {
            "identifier": "geometry.fcx_sp_arcane_table",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 2.2,
            "visible_bounds_height": 2.8,
            "visible_bounds_offset": [0.0, 1.1, 0.0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0.0, 0.0, 0.0],
                "cubes": [
                    # Base escalonada obsidiana + moldura dorada
                    _cube([-11, 0, -11], [22, 3, 22], {"up": "arcane_gold_trim", "default": "arcane_obsidian"}),
                    # Pedestal central
                    _cube([-7.5, 3, -7.5], [15, 7, 15], "arcane_obsidian"),
                    # Contrafuertes esquineros dorados
                    _cube([-9.5, 3, -9.5], [3, 7, 3], "arcane_gold_trim"),
                    _cube([6.5, 3, -9.5], [3, 7, 3], "arcane_gold_trim"),
                    _cube([-9.5, 3, 6.5], [3, 7, 3], "arcane_gold_trim"),
                    _cube([6.5, 3, 6.5], [3, 7, 3], "arcane_gold_trim"),
                    # Tablero superior
                    _cube([-10.5, 10, -10.5], [21, 3, 21], {"up": "arcane_gold_trim", "default": "arcane_obsidian"}),
                    # Pano ritual purpura encima y colgando en los 4 costados
                    _cube([-8.5, 13.05, -8.5], [17, 0.5, 17], "arcane_cloth"),
                    _cube([-6.5, 6.5, -10.9], [13, 6.5, 0.5], "arcane_cloth"),
                    _cube([-6.5, 6.5, 10.4], [13, 6.5, 0.5], "arcane_cloth"),
                    _cube([-10.9, 6.5, -6.5], [0.5, 6.5, 13], "arcane_cloth"),
                    _cube([10.4, 6.5, -6.5], [0.5, 6.5, 13], "arcane_cloth"),
                    # 4 soportes dorados + cristales amatista en esquinas
                    _cube([-9.8, 13, -9.8], [2.6, 1.8, 2.6], "arcane_gold_trim"),
                    _cube([7.2, 13, -9.8], [2.6, 1.8, 2.6], "arcane_gold_trim"),
                    _cube([-9.8, 13, 7.2], [2.6, 1.8, 2.6], "arcane_gold_trim"),
                    _cube([7.2, 13, 7.2], [2.6, 1.8, 2.6], "arcane_gold_trim"),
                    _cube([-9.4, 14.8, -9.4], [1.8, 3.8, 1.8], "arcane_amethyst"),
                    _cube([7.6, 14.8, -9.4], [1.8, 3.8, 1.8], "arcane_amethyst"),
                    _cube([-9.4, 14.8, 7.6], [1.8, 3.8, 1.8], "arcane_amethyst"),
                    _cube([7.6, 14.8, 7.6], [1.8, 3.8, 1.8], "arcane_amethyst"),
                ],
            },
            {
                "name": "arcane_book",
                "parent": "root",
                "pivot": [0.0, 18.8, 0.0],
                "cubes": [
                    # Lomo central
                    _cube([-1.0, 17.6, -4.3], [2.0, 0.9, 8.6], "arcane_gold_trim"),
                    # Tapa y pagina izquierda
                    _cube([-6.4, 18.0, -4.5], [5.6, 0.7, 9.0], "arcane_book_cover", rotation=[0.0, 0.0, -18.0], pivot=[-0.8, 18.0, 0.0]),
                    _cube([-6.0, 18.7, -4.1], [5.1, 0.5, 8.2], "arcane_book_page", rotation=[0.0, 0.0, -18.0], pivot=[-0.8, 18.0, 0.0]),
                    # Tapa y pagina derecha
                    _cube([0.8, 18.0, -4.5], [5.6, 0.7, 9.0], "arcane_book_cover", rotation=[0.0, 0.0, 18.0], pivot=[0.8, 18.0, 0.0]),
                    _cube([0.9, 18.7, -4.1], [5.1, 0.5, 8.2], "arcane_book_page", rotation=[0.0, 0.0, 18.0], pivot=[0.8, 18.0, 0.0]),
                    # Nucleo runico flotante encima del libro
                    _cube([-0.9, 21.0, -0.9], [1.8, 1.8, 1.8], "arcane_amethyst", rotation=[0.0, 45.0, 0.0], pivot=[0.0, 21.9, 0.0]),
                ],
            },
        ],
    }

    # v5: Estacion de Cocina Gourmet 3D (Ladrillo + Madera + Brasero + Tabla verduras + Olla cobre con tapa vibrando)
    kitchen_station = {
        "description": {
            "identifier": "geometry.fcx_sp_kitchen_station",
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": 2.4,
            "visible_bounds_height": 2.6,
            "visible_bounds_offset": [0.0, 0.9, 0.0],
        },
        "bones": [
            {
                "name": "root",
                "pivot": [0.0, 0.0, 0.0],
                "cubes": [
                    # Cuerpo inferior de ladrillo refractario + brasero frontal
                    _cube([-11, 0, -7], [22, 11, 14], {"north": "kitchen_hearth", "default": "kitchen_brick"}),
                    # Pilares de madera en esquinas
                    _cube([-11.5, 0, -7.5], [2.2, 11, 2.2], "kitchen_wood"),
                    _cube([9.3, 0, -7.5], [2.2, 11, 2.2], "kitchen_wood"),
                    _cube([-11.5, 0, 5.3], [2.2, 11, 2.2], "kitchen_wood"),
                    _cube([9.3, 0, 5.3], [2.2, 11, 2.2], "kitchen_wood"),
                    # Cubierta rustica de cocina
                    _cube([-12, 11, -8], [24, 2, 16], {"up": "kitchen_wood", "default": "kitchen_brick"}),
                    # Tabla de cortar con verduras frescas en el lado izquierdo
                    _cube([-10.2, 13, -5.6], [8.0, 1.3, 7.6], {"up": "kitchen_board", "default": "kitchen_wood"}),
                    _cube([-9.2, 14.3, -4.4], [2.2, 1.6, 2.2], "kitchen_copper_pot"),
                    _cube([-5.8, 14.3, -3.0], [2.0, 1.5, 2.4], "kitchen_hearth"),
                    # Especiero trasero
                    _cube([-10.2, 13, 3.6], [19.4, 3.6, 3.4], "kitchen_wood"),
                    _cube([-8.8, 16.6, 4.0], [2.4, 2.6, 2.4], "kitchen_copper_pot"),
                    _cube([-4.8, 16.6, 4.0], [2.4, 2.8, 2.4], "kitchen_stew_top"),
                    # Hornilla derecha + olla de cobre humeante
                    _cube([0.6, 13, -5.2], [9.6, 0.9, 9.6], "kitchen_hearth"),
                    _cube([1.3, 13.9, -4.5], [8.2, 5.2, 8.2], {"up": "kitchen_stew_top", "default": "kitchen_copper_pot"}),
                    # Asas de olla cobre
                    _cube([0.1, 16.6, -1.4], [1.2, 1.4, 2.8], "kitchen_stew_top"),
                    _cube([9.5, 16.6, -1.4], [1.2, 1.4, 2.8], "kitchen_stew_top"),
                ],
            },
            {
                "name": "pot_lid",
                "parent": "root",
                "pivot": [5.4, 19.1, -0.4],
                "cubes": [
                    _cube([1.6, 19.1, -4.2], [7.6, 1.2, 7.6], {"up": "kitchen_stew_top", "default": "kitchen_copper_pot"}),
                    _cube([4.4, 20.3, -1.4], [2.0, 1.4, 2.0], "kitchen_stew_top"),
                ],
            },
        ],
    }

    geos = [shop_classic, shop_gold, waystone_stone, waystone_obsidian, arcane_table, kitchen_station]
    geo_doc = {
        "format_version": "1.12.0",
        "minecraft:geometry": geos,
    }
    (RP / "models" / "entity" / "fcx_survival_prop.geo.json").write_text(
        json.dumps(geo_doc, indent=2) + "\n", encoding="utf-8"
    )
    return geos


def write_survival_prop_defs() -> None:
    """Genera client_entity, render_controller, animations y BP entity de fcx:survival_prop."""
    client_entity = {
        "format_version": "1.10.0",
        "minecraft:client_entity": {
            "description": {
                "identifier": "fcx:survival_prop",
                "materials": {"default": "entity_alphatest"},
                "textures": {"default": "textures/entity/survival_plus_atlas"},
                "geometry": {
                    "shop_classic": "geometry.fcx_sp_shop_classic",
                    "shop_gold": "geometry.fcx_sp_shop_gold",
                    "waystone_stone": "geometry.fcx_sp_waystone_stone",
                    "waystone_obsidian": "geometry.fcx_sp_waystone_obsidian",
                    "arcane_table": "geometry.fcx_sp_arcane_table",
                    "kitchen_station": "geometry.fcx_sp_kitchen_station",
                },
                "animations": {
                    "shop_awning_idle": "animation.fcx_survival_prop.shop_awning_idle",
                    "waystone_crystal_float": "animation.fcx_survival_prop.waystone_crystal_float",
                    "arcane_book_float": "animation.fcx_survival_prop.arcane_book_float",
                    "kitchen_pot_simmer": "animation.fcx_survival_prop.kitchen_pot_simmer",
                },
                "scripts": {
                    "animate": [
                        {"shop_awning_idle": "query.variant == 0 || query.variant == 1"},
                        {"waystone_crystal_float": "query.variant == 2 || query.variant == 3"},
                        {"arcane_book_float": "query.variant == 4"},
                        {"kitchen_pot_simmer": "query.variant == 5"},
                    ]
                },
                "render_controllers": ["controller.render.fcx_survival_prop"],
            }
        },
    }
    (RP / "entity" / "fcx_survival_prop.entity.json").write_text(
        json.dumps(client_entity, indent=2) + "\n", encoding="utf-8"
    )

    render_ctrl = {
        "format_version": "1.8.0",
        "render_controllers": {
            "controller.render.fcx_survival_prop": {
                "arrays": {
                    "geometries": {
                        "Array.geos": [
                            "Geometry.shop_classic",
                            "Geometry.shop_gold",
                            "Geometry.waystone_stone",
                            "Geometry.waystone_obsidian",
                            "Geometry.arcane_table",
                            "Geometry.kitchen_station",
                        ]
                    }
                },
                "geometry": "Array.geos[query.variant]",
                "materials": [{"*": "Material.default"}],
                "textures": ["Texture.default"],
            }
        },
    }
    (RP / "render_controllers" / "fcx_survival_prop.render_controllers.json").write_text(
        json.dumps(render_ctrl, indent=2) + "\n", encoding="utf-8"
    )

    anims = {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_survival_prop.waystone_crystal_float": {
                "loop": True,
                "bones": {
                    "crystal": {
                        "position": [0.0, "math.sin(query.life_time * 150.0) * 1.4", 0.0],
                        "rotation": [0.0, "query.life_time * 55.0", "math.sin(query.life_time * 90.0) * 4.0"],
                    }
                },
            },
            "animation.fcx_survival_prop.shop_awning_idle": {
                "loop": True,
                "bones": {
                    "awning": {
                        "position": [0.0, "math.sin(query.life_time * 90.0) * 0.14", 0.0],
                        "rotation": ["math.sin(query.life_time * 75.0) * 0.65", 0.0, 0.0],
                    }
                },
            },
            "animation.fcx_survival_prop.arcane_book_float": {
                "loop": True,
                "bones": {
                    "arcane_book": {
                        "position": [0.0, "math.sin(query.life_time * 165.0) * 1.1", 0.0],
                        "rotation": ["math.sin(query.life_time * 110.0) * 4.5", "query.life_time * 42.0", 0.0],
                    }
                },
            },
            "animation.fcx_survival_prop.kitchen_pot_simmer": {
                "loop": True,
                "bones": {
                    "pot_lid": {
                        "position": [0.0, "math.max(0.0, math.sin(query.life_time * 420.0)) * 0.45", 0.0],
                        "rotation": ["math.sin(query.life_time * 360.0) * 2.5", 0.0, "math.cos(query.life_time * 310.0) * 2.5"],
                    }
                },
            },
        },
    }
    (RP / "animations" / "fcx_survival_prop.animation.json").write_text(
        json.dumps(anims, indent=2) + "\n", encoding="utf-8"
    )

    # Behavior Pack Entity (1.21.0): persistente, invulnerable, no empujable, 6 variantes (v0..v5)
    var_cboxes = [
        (1.35, 1.70),
        (1.40, 1.75),
        (0.95, 2.25),
        (1.00, 2.35),
        (1.15, 1.25),
        (1.40, 1.45),
    ]
    comp_groups = {}
    events = {}
    all_var_names = [f"fcx:var_{i}" for i in range(len(var_cboxes))]
    for i, (cw, ch) in enumerate(var_cboxes):
        gname = f"fcx:var_{i}"
        comp_groups[gname] = {
            "minecraft:variant": {"value": i},
            "minecraft:collision_box": {"width": cw, "height": ch},
        }
        events[f"fcx:set_var_{i}"] = {
            "remove": {"component_groups": [g for g in all_var_names if g != gname]},
            "add": {"component_groups": [gname]},
        }

    bp_entity = {
        "format_version": "1.21.0",
        "minecraft:entity": {
            "description": {
                "identifier": "fcx:survival_prop",
                "is_spawnable": False,
                "is_summonable": True,
                "is_experimental": False,
            },
            "component_groups": comp_groups,
            "components": {
                "minecraft:type_family": {"family": ["inanimate", "fcx_survival_prop"]},
                "minecraft:variant": {"value": 0},
                "minecraft:collision_box": {"width": 1.35, "height": 1.70},
                "minecraft:health": {"value": 9999, "max": 9999},
                "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": "no"}]},
                "minecraft:fire_immune": {},
                "minecraft:breathable": {
                    "breathes_air": True,
                    "breathes_water": True,
                    "generates_bubbles": False,
                },
                "minecraft:knockback_resistance": {"value": 1.0},
                "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
                "minecraft:physics": {"has_gravity": False, "has_collision": True},
                "minecraft:persistent": {},
                "minecraft:nameable": {"always_show": True, "allow_name_tag_renaming": False},
                "minecraft:interact": {
                    "interactions": [{"interact_text": "Interactuar", "swing": True}]
                },
            },
            "events": events,
        },
    }
    (BP_WORLD / "entities" / "fcx_survival_prop.json").write_text(
        json.dumps(bp_entity, indent=2) + "\n", encoding="utf-8"
    )


def build_phase2_icons() -> list[tuple[str, str, Image.Image, float]]:
    results: list[tuple[str, str, Image.Image, float]] = []

    # 6. fcx:tienda_jugador (mini mostrador roble + toldo rojo/blanco + moneda dorada abajo-der)
    shop_grid = [
        "................",
        "..oooooooooooo..",
        ".oRRWWRRWWRRWwo.",
        ".orRwwrRwwrRwwO.",
        "oooooooooooooooo",
        ".oBo........oBo.",
        ".oBo.oooooo.oBo.",
        ".oBo.oLLLLo.oBo.",
        "ooBoooBBBBoooBoo",
        ".oLLLLLLLLLLLLo.",
        ".oBBBBBBBBooYYo.",
        ".oBDDDDDDoYLLLYo",
        ".oBDDdDDDoYLGYLo",
        ".oBDDDDDDoYBBBYo",
        ".oooooooo.oYYYo.",
        "...........oooo.",
    ]
    shop_pal = {
        "o": (30, 18, 10, 255),
        "R": (218, 42, 46, 255),
        "r": (162, 26, 30, 255),
        "W": (246, 238, 224, 255),
        "w": (208, 194, 174, 255),
        "O": (44, 24, 14, 255),
        "L": (196, 134, 72, 255),
        "B": (156, 98, 48, 255),
        "D": (116, 68, 30, 255),
        "d": (80, 44, 18, 255),
        "Y": (242, 186, 46, 255),
        "G": (255, 246, 162, 255),
    }
    img = save_icon_from_grid(shop_grid, shop_pal, RP / "textures/items/fcx_tienda_jugador.png", "tienda_jugador")
    results.append(("fcx_tienda_jugador", "Tienda Jugador 3D", img, compute_rgba_std(img)))

    # 7. fcx:obelisco_waystone (obelisco de piedra con runas cian + cristal cian flotando)
    waystone_grid = [
        "......oooo......",
        ".....oCCCCo.....",
        "....oCCWWCCo....",
        "....oCTBBTCo....",
        ".....oCTTo......",
        "......oooo......",
        "....oooooooo....",
        "....oSSCCSSo....",
        "....oSSCCSSo....",
        "....oSCWWCSo....",
        "....oSSCCSSo....",
        "....oSSCCSSo....",
        "...ooSDDDDSoo...",
        "..oSSDDDDDDSSo..",
        ".oSDDDDDDDDDDSo.",
        ".oooooooooooooo.",
    ]
    waystone_pal = {
        "o": (16, 24, 34, 255),
        "C": (42, 236, 230, 255),
        "W": (218, 255, 252, 255),
        "T": (20, 152, 168, 255),
        "B": (88, 248, 242, 255),
        "S": (146, 156, 170, 255),
        "D": (88, 96, 110, 255),
    }
    img = save_icon_from_grid(waystone_grid, waystone_pal, RP / "textures/items/fcx_obelisco_waystone.png", "obelisco_waystone")
    results.append(("fcx_obelisco_waystone", "Obelisco Waystone", img, compute_rgba_std(img)))
    return results


def write_phase2_particles() -> None:
    """Genera 2 particulas 1.10.0 con MolangVariableMap seguro (fcx:sp_waystone_warp y fcx:sp_shop_coin)."""
    warp = {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:sp_waystone_warp",
                "basic_render_parameters": {
                    "material": "particles_add",
                    "texture": "textures/particle/fcx_sp_spark",
                },
            },
            "components": {
                "minecraft:emitter_initialization": {
                    "creation_expression": (
                        "variable.has_rgb = (variable.r + variable.g + variable.b) > 0.001;"
                        "variable.cr = variable.has_rgb ? variable.r : 0.22;"
                        "variable.cg = variable.has_rgb ? variable.g : 0.92;"
                        "variable.cb = variable.has_rgb ? variable.b : 0.96;"
                    )
                },
                "minecraft:emitter_rate_instant": {"num_particles": 36},
                "minecraft:emitter_lifetime_once": {"active_time": 0.15},
                "minecraft:emitter_shape_disc": {
                    "offset": [0.0, 0.2, 0.0],
                    "radius": 0.85,
                    "plane_normal": "y",
                    "surface_only": True,
                    "direction": [
                        "math.cos(v.particle_random_1 * 6.283) * 0.45",
                        2.6,
                        "math.sin(v.particle_random_1 * 6.283) * 0.45",
                    ],
                },
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.85, 1.55)"},
                "minecraft:particle_initial_speed": "math.random(1.8, 3.6)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": [
                        "math.sin(v.particle_age * 480.0 + v.particle_random_2 * 6.28) * 1.4",
                        1.8,
                        "math.cos(v.particle_age * 480.0 + v.particle_random_2 * 6.28) * 1.4",
                    ],
                    "linear_drag_coefficient": 1.6,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.17 + math.abs(math.sin(v.particle_age * 420.0)) * 0.08",
                        "0.17 + math.abs(math.sin(v.particle_age * 420.0)) * 0.08",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "math.clamp(variable.cr * (0.75 + 0.25 * math.sin(v.particle_random_3 * 6.28)), 0.05, 1.0)",
                        "math.clamp(variable.cg * (0.78 + 0.22 * math.cos(v.particle_random_1 * 6.28)), 0.05, 1.0)",
                        "math.clamp(variable.cb * (0.80 + 0.20 * math.sin(v.particle_random_2 * 6.28)), 0.05, 1.0)",
                        "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.5)",
                    ]
                },
            },
        },
    }
    (RP / "particles" / "fcx_sp_waystone_warp.particle.json").write_text(
        json.dumps(warp, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    coin = {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:sp_shop_coin",
                "basic_render_parameters": {
                    "material": "particles_add",
                    "texture": "textures/particle/fcx_sp_spark",
                },
            },
            "components": {
                "minecraft:emitter_initialization": {
                    "creation_expression": (
                        "variable.has_rgb = (variable.r + variable.g + variable.b) > 0.001;"
                        "variable.cr = variable.has_rgb ? variable.r : 1.0;"
                        "variable.cg = variable.has_rgb ? variable.g : 0.84;"
                        "variable.cb = variable.has_rgb ? variable.b : 0.22;"
                    )
                },
                "minecraft:emitter_rate_instant": {"num_particles": 22},
                "minecraft:emitter_lifetime_once": {"active_time": 0.1},
                "minecraft:emitter_shape_sphere": {"radius": 0.45, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.65, 1.15)"},
                "minecraft:particle_initial_speed": "math.random(1.5, 3.2)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": [0.0, 2.4, 0.0],
                    "linear_drag_coefficient": 2.4,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.14 + math.abs(math.cos(v.particle_age * 540.0)) * 0.07",
                        "0.14 + math.abs(math.cos(v.particle_age * 540.0)) * 0.07",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "math.clamp(variable.cr, 0.1, 1.0)",
                        "math.clamp(variable.cg * (0.82 + 0.18 * math.sin(v.particle_random_1 * 6.28)), 0.1, 1.0)",
                        "math.clamp(variable.cb * (0.75 + 0.25 * math.cos(v.particle_random_2 * 6.28)), 0.05, 1.0)",
                        "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.6)",
                    ]
                },
            },
        },
    }
    (RP / "particles" / "fcx_sp_shop_coin.particle.json").write_text(
        json.dumps(coin, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )


def write_phase2_items_recipes_and_langs(p1_tex_data: dict, p1_es: list[str], p1_en: list[str]) -> None:
    p2_specs = [
        {
            "key": "tienda_jugador",
            "category": "items",
            "name_es": "Puesto de Tienda 3D",
            "name_en": "3D Player Shop Stall",
            "max_stack": 8,
            "glint": False,
        },
        {
            "key": "obelisco_waystone",
            "category": "items",
            "name_es": "Obelisco Waystone 3D",
            "name_en": "3D Waystone Obelisk",
            "max_stack": 4,
            "glint": True,
        },
    ]

    merged_tex = dict(p1_tex_data)
    p2_es = []
    p2_en = []
    for s in p2_specs:
        tex_key = f"fcx_{s['key']}"
        merged_tex[tex_key] = {"textures": [f"textures/items/{tex_key}"]}

        comps = {
            "minecraft:icon": tex_key,
            "minecraft:display_name": {"value": s["name_es"]},
            "minecraft:max_stack_size": s["max_stack"],
            "minecraft:hand_equipped": False,
        }
        if s["glint"]:
            comps["minecraft:glint"] = True

        item_doc = {
            "format_version": "1.21.50",
            "minecraft:item": {
                "description": {
                    "identifier": f"fcx:{s['key']}",
                    "menu_category": {"category": s["category"]},
                },
                "components": comps,
            },
        }
        (BP_WORLD / "items" / f"{tex_key}.json").write_text(
            json.dumps(item_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )
        full = f"fcx:{s['key']}"
        p2_es.append(f"item.{full}={s['name_es']}")
        p2_es.append(f"item.{full}.name={s['name_es']}")
        p2_en.append(f"item.{full}={s['name_en']}")
        p2_en.append(f"item.{full}.name={s['name_en']}")

    p2_es.append("entity.fcx:survival_prop.name=Estructura Survival+")
    p2_en.append("entity.fcx:survival_prop.name=Survival+ Structure")

    # Actualizar item_texture.json unificado en RP (Paso 1 + Paso 2 = 7 items)
    item_tex_doc = {
        "resource_pack_name": "survival_plus_rp",
        "texture_name": "atlas.items",
        "texture_data": merged_tex,
    }
    (RP / "textures" / "item_texture.json").write_text(
        json.dumps(item_tex_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    # Recetas Paso 2 (1.20.10 con unlock)
    p2_recipes = [
        {
            "file": "fcx_tienda_jugador.json",
            "id": "fcx:tienda_jugador_recipe",
            "pattern": ["RWR", "GCG", "PPP"],
            "key": {
                "R": {"item": "minecraft:red_wool"},
                "W": {"item": "minecraft:white_wool"},
                "G": {"item": "minecraft:gold_ingot"},
                "C": {"item": "minecraft:chest"},
                "P": {"item": "minecraft:oak_planks"},
            },
            "unlock": [{"item": "minecraft:chest"}, {"item": "minecraft:gold_ingot"}],
            "result": {"item": "fcx:tienda_jugador", "count": 1},
        },
        {
            "file": "fcx_obelisco_waystone.json",
            "id": "fcx:obelisco_waystone_recipe",
            "pattern": [" E ", "SDS", "OSO"],
            "key": {
                "E": {"item": "minecraft:ender_pearl"},
                "D": {"item": "minecraft:diamond"},
                "S": {"item": "minecraft:stone_bricks"},
                "O": {"item": "minecraft:obsidian"},
            },
            "unlock": [{"item": "minecraft:ender_pearl"}, {"item": "minecraft:obsidian"}],
            "result": {"item": "fcx:obelisco_waystone", "count": 1},
        },
    ]
    for r in p2_recipes:
        doc = {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": r["id"]},
                "tags": ["crafting_table"],
                "pattern": r["pattern"],
                "key": r["key"],
                "unlock": r["unlock"],
                "result": r["result"],
            },
        }
        (BP_WORLD / "recipes" / r["file"]).write_text(
            json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )

    langs_json = json.dumps(["es_MX", "es_ES", "en_US"], indent=2) + "\n"
    # RP tiene ambos Paso 1 + Paso 2
    rp_es = p1_es + p2_es
    rp_en = p1_en + p2_en
    (RP / "texts" / "languages.json").write_text(langs_json, encoding="utf-8")
    (RP / "texts" / "es_MX.lang").write_text("\n".join(rp_es) + "\n", encoding="utf-8")
    (RP / "texts" / "es_ES.lang").write_text("\n".join(rp_es) + "\n", encoding="utf-8")
    (RP / "texts" / "en_US.lang").write_text("\n".join(rp_en) + "\n", encoding="utf-8")

    # BP_WORLD tiene los textos propios de Paso 2
    (BP_WORLD / "texts" / "languages.json").write_text(langs_json, encoding="utf-8")
    (BP_WORLD / "texts" / "es_MX.lang").write_text("\n".join(p2_es) + "\n", encoding="utf-8")
    (BP_WORLD / "texts" / "es_ES.lang").write_text("\n".join(p2_es) + "\n", encoding="utf-8")
    (BP_WORLD / "texts" / "en_US.lang").write_text("\n".join(p2_en) + "\n", encoding="utf-8")
    return merged_tex, rp_es, rp_en


# =============================================================================
# PASO 3: MESA ARCANA 3D (v4), 3 ICONOS 16x16, 2 PARTICULAS Y TEXTOS/RECETAS
# =============================================================================

def build_phase3_icons() -> list[tuple[str, str, Image.Image, float]]:
    results: list[tuple[str, str, Image.Image, float]] = []

    # 8. fcx:mesa_arcana (pedestal obsidiana, pano purpura, 4 cristales, libro dorado/cian flotante)
    mesa_grid = [
        "....oooooooo....",
        "...oGGGGGGGGoo..",
        "..oGYWWWWWWYYGo.",
        "..oGYWCCCCWYYGo.",
        "...oGGGGGGGGGo..",
        ".oo...oooo...oo.",
        "oAAo.oPPPPo.oAAo",
        "oAaooPPPPPPooaAo",
        "oooooooooooooooo",
        ".oOOGGGGGGGGOOo.",
        ".oOOpPPPPPPpOOo.",
        ".oOOpPPggPPpOOo.",
        ".oOOoPPPPPPoOOo.",
        "..oOOooooooOOo..",
        "..oOOOOOOOOOOo..",
        "..oooooooooooo..",
    ]
    mesa_pal = {
        "o": (14, 10, 22, 255),
        "G": (244, 192, 60, 255),
        "Y": (206, 146, 32, 255),
        "W": (248, 240, 214, 255),
        "C": (54, 232, 246, 255),
        "A": (212, 104, 255, 255),
        "a": (132, 42, 196, 255),
        "P": (132, 38, 174, 255),
        "p": (86, 22, 118, 255),
        "O": (46, 32, 68, 255),
        "g": (255, 224, 112, 255),
    }
    img = save_icon_from_grid(mesa_grid, mesa_pal, RP / "textures/items/fcx_mesa_arcana.png", "mesa_arcana")
    results.append(("fcx_mesa_arcana", "Mesa Arcana 3D", img, compute_rgba_std(img)))

    # 9. fcx:pergamino_arcano (pergamino crema enrollado con sello purpura y runas cian)
    scroll_grid = [
        "......oooooooo..",
        ".....oLLLLLLSSo.",
        "....oLCCCCCCCCo.",
        "....oLPPPPPPPPLo",
        "...oLPPppppPPLo.",
        "...oLPPpCCpPPLo.",
        "..oLLPPppppPPLo.",
        "..oLLPPPPPPPPLo.",
        "..oLLCCCCCCLPLo.",
        ".oLLLPPPPPPoLLo.",
        ".oLLSLLLLLLoSo..",
        ".oSSSSSSSSoo....",
        "ooLLLLLLSSo.....",
        "oSSssssSSo......",
        ".oooooooo.......",
        "................",
    ]
    scroll_pal = {
        "o": (32, 22, 34, 255),
        "L": (248, 234, 196, 255),
        "S": (208, 178, 128, 255),
        "s": (152, 122, 82, 255),
        "P": (154, 48, 198, 255),
        "p": (98, 24, 138, 255),
        "C": (62, 240, 248, 255),
    }
    img = save_icon_from_grid(scroll_grid, scroll_pal, RP / "textures/items/fcx_pergamino_arcano.png", "pergamino_arcano")
    results.append(("fcx_pergamino_arcano", "Pergamino Arcano", img, compute_rgba_std(img)))

    # 10. fcx:esencia_arcana (frasco cristalino con tapon dorado y esencia violeta/cian luminosa)
    essence_grid = [
        "......oooo......",
        ".....oGGGGoo....",
        ".....oYGGGYo....",
        "......oCCo......",
        ".....oCCCCo.....",
        "....oCCWWCCo....",
        "...oCWWWWWWCo...",
        "..oCCPVVVVPCCo..",
        "..oCPVMMMMVPCPo.",
        "..oCPVMCCMVPCPo.",
        "..oCPVMMMMVPCPo.",
        "..oCCPVVVVPCCo..",
        "...oCCPPPPCCo...",
        "....oCCCCCCo....",
        ".....oooooo.....",
        "................",
    ]
    essence_pal = {
        "o": (18, 20, 34, 255),
        "G": (244, 194, 64, 255),
        "Y": (182, 128, 28, 255),
        "C": (118, 214, 246, 255),
        "W": (228, 250, 255, 255),
        "P": (128, 36, 186, 255),
        "V": (186, 74, 246, 255),
        "M": (236, 146, 255, 255),
    }
    img = save_icon_from_grid(essence_grid, essence_pal, RP / "textures/items/fcx_esencia_arcana.png", "esencia_arcana")
    results.append(("fcx_esencia_arcana", "Esencia Arcana", img, compute_rgba_std(img)))
    return results


def write_phase3_particles() -> None:
    """Genera 2 particulas 1.10.0 con MolangVariableMap seguro (fcx:sp_arcane_runes y fcx:sp_rpg_levelup)."""
    arcane = {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:sp_arcane_runes",
                "basic_render_parameters": {
                    "material": "particles_add",
                    "texture": "textures/particle/fcx_sp_spark",
                },
            },
            "components": {
                "minecraft:emitter_initialization": {
                    "creation_expression": (
                        "variable.has_rgb = (variable.r + variable.g + variable.b) > 0.001;"
                        "variable.cr = variable.has_rgb ? variable.r : 0.78;"
                        "variable.cg = variable.has_rgb ? variable.g : 0.34;"
                        "variable.cb = variable.has_rgb ? variable.b : 1.0;"
                    )
                },
                "minecraft:emitter_rate_instant": {"num_particles": 32},
                "minecraft:emitter_lifetime_once": {"active_time": 0.12},
                "minecraft:emitter_shape_disc": {
                    "offset": [0.0, 0.9, 0.0],
                    "radius": 0.95,
                    "plane_normal": "y",
                    "surface_only": True,
                    "direction": [
                        "math.cos(v.particle_random_1 * 6.283) * -0.55",
                        1.45,
                        "math.sin(v.particle_random_1 * 6.283) * -0.55",
                    ],
                },
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.80, 1.35)"},
                "minecraft:particle_initial_speed": "math.random(1.2, 2.6)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": [
                        "math.sin(v.particle_age * 420.0 + v.particle_random_2 * 6.28) * 1.1",
                        1.2,
                        "math.cos(v.particle_age * 420.0 + v.particle_random_2 * 6.28) * 1.1",
                    ],
                    "linear_drag_coefficient": 1.8,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.16 + math.abs(math.sin(v.particle_age * 460.0)) * 0.08",
                        "0.16 + math.abs(math.sin(v.particle_age * 460.0)) * 0.08",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "math.clamp(variable.cr * (0.78 + 0.22 * math.sin(v.particle_random_3 * 6.28)), 0.05, 1.0)",
                        "math.clamp(variable.cg * (0.78 + 0.22 * math.cos(v.particle_random_1 * 6.28)), 0.05, 1.0)",
                        "math.clamp(variable.cb * (0.82 + 0.18 * math.sin(v.particle_random_2 * 6.28)), 0.05, 1.0)",
                        "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.6)",
                    ]
                },
            },
        },
    }
    (RP / "particles" / "fcx_sp_arcane_runes.particle.json").write_text(
        json.dumps(arcane, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    levelup = {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:sp_rpg_levelup",
                "basic_render_parameters": {
                    "material": "particles_add",
                    "texture": "textures/particle/fcx_sp_spark",
                },
            },
            "components": {
                "minecraft:emitter_initialization": {
                    "creation_expression": (
                        "variable.has_rgb = (variable.r + variable.g + variable.b) > 0.001;"
                        "variable.cr = variable.has_rgb ? variable.r : 0.98;"
                        "variable.cg = variable.has_rgb ? variable.g : 0.88;"
                        "variable.cb = variable.has_rgb ? variable.b : 0.28;"
                    )
                },
                "minecraft:emitter_rate_instant": {"num_particles": 40},
                "minecraft:emitter_lifetime_once": {"active_time": 0.15},
                "minecraft:emitter_shape_disc": {
                    "offset": [0.0, 0.25, 0.0],
                    "radius": 0.80,
                    "plane_normal": "y",
                    "surface_only": True,
                    "direction": [0.0, 3.2, 0.0],
                },
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.95, 1.55)"},
                "minecraft:particle_initial_speed": "math.random(1.9, 3.4)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": [
                        "math.cos(v.particle_age * 360.0 + v.particle_random_1 * 6.28) * 0.9",
                        2.1,
                        "math.sin(v.particle_age * 360.0 + v.particle_random_1 * 6.28) * 0.9",
                    ],
                    "linear_drag_coefficient": 1.4,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.18 + math.abs(math.sin(v.particle_age * 500.0)) * 0.09",
                        "0.18 + math.abs(math.sin(v.particle_age * 500.0)) * 0.09",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "math.clamp(variable.cr * (0.82 + 0.18 * math.sin(v.particle_random_2 * 6.28)), 0.05, 1.0)",
                        "math.clamp(variable.cg * (0.82 + 0.18 * math.cos(v.particle_random_3 * 6.28)), 0.05, 1.0)",
                        "math.clamp(variable.cb * (0.76 + 0.24 * math.sin(v.particle_random_1 * 6.28)), 0.05, 1.0)",
                        "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.5)",
                    ]
                },
            },
        },
    }
    (RP / "particles" / "fcx_sp_rpg_levelup.particle.json").write_text(
        json.dumps(levelup, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )


def write_phase3_items_recipes_and_langs(p12_tex_data: dict, p12_es: list[str], p12_en: list[str]) -> None:
    p3_specs = [
        {
            "key": "mesa_arcana",
            "category": "items",
            "name_es": "Mesa Arcana 3D",
            "name_en": "3D Arcane Disenchanter Table",
            "max_stack": 4,
            "glint": True,
        },
        {
            "key": "pergamino_arcano",
            "category": "items",
            "name_es": "Pergamino Arcano",
            "name_en": "Arcane Scroll",
            "max_stack": 16,
            "glint": True,
        },
        {
            "key": "esencia_arcana",
            "category": "items",
            "name_es": "Esencia Arcana",
            "name_en": "Arcane Essence",
            "max_stack": 64,
            "glint": False,
        },
    ]

    merged_tex = dict(p12_tex_data)
    p3_es = []
    p3_en = []
    for s in p3_specs:
        tex_key = f"fcx_{s['key']}"
        merged_tex[tex_key] = {"textures": [f"textures/items/{tex_key}"]}

        comps = {
            "minecraft:icon": tex_key,
            "minecraft:display_name": {"value": s["name_es"]},
            "minecraft:max_stack_size": s["max_stack"],
            "minecraft:hand_equipped": False,
        }
        if s["glint"]:
            comps["minecraft:glint"] = True

        item_doc = {
            "format_version": "1.21.50",
            "minecraft:item": {
                "description": {
                    "identifier": f"fcx:{s['key']}",
                    "menu_category": {"category": s["category"]},
                },
                "components": comps,
            },
        }
        (BP_RPG / "items" / f"{tex_key}.json").write_text(
            json.dumps(item_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )
        full = f"fcx:{s['key']}"
        p3_es.append(f"item.{full}={s['name_es']}")
        p3_es.append(f"item.{full}.name={s['name_es']}")
        p3_en.append(f"item.{full}={s['name_en']}")
        p3_en.append(f"item.{full}.name={s['name_en']}")

    # Actualizar item_texture.json unificado en RP (10 items)
    item_tex_doc = {
        "resource_pack_name": "survival_plus_rp",
        "texture_name": "atlas.items",
        "texture_data": merged_tex,
    }
    (RP / "textures" / "item_texture.json").write_text(
        json.dumps(item_tex_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    # 3 Recetas Paso 3 (1.20.10 con unlock)
    p3_recipes = [
        {
            "file": "fcx_mesa_arcana.json",
            "id": "fcx:mesa_arcana_recipe",
            "pattern": [" A ", "GLG", "OEO"],
            "key": {
                "A": {"item": "minecraft:amethyst_shard"},
                "G": {"item": "minecraft:gold_ingot"},
                "L": {"item": "minecraft:enchanting_table"},
                "O": {"item": "minecraft:obsidian"},
                "E": {"item": "minecraft:lapis_block"},
            },
            "unlock": [{"item": "minecraft:enchanting_table"}, {"item": "minecraft:obsidian"}],
            "result": {"item": "fcx:mesa_arcana", "count": 1},
        },
        {
            "file": "fcx_pergamino_arcano.json",
            "id": "fcx:pergamino_arcano_recipe",
            "pattern": [" A ", "LPL", " G "],
            "key": {
                "A": {"item": "minecraft:amethyst_shard"},
                "L": {"item": "minecraft:lapis_lazuli"},
                "P": {"item": "minecraft:paper"},
                "G": {"item": "minecraft:glowstone_dust"},
            },
            "unlock": [{"item": "minecraft:amethyst_shard"}, {"item": "minecraft:lapis_lazuli"}],
            "result": {"item": "fcx:pergamino_arcano", "count": 1},
        },
        {
            "file": "fcx_esencia_arcana.json",
            "id": "fcx:esencia_arcana_recipe",
            "pattern": [" A ", "LBL", " G "],
            "key": {
                "A": {"item": "minecraft:amethyst_shard"},
                "L": {"item": "minecraft:lapis_lazuli"},
                "B": {"item": "minecraft:blaze_powder"},
                "G": {"item": "minecraft:glass_bottle"},
            },
            "unlock": [{"item": "minecraft:amethyst_shard"}, {"item": "minecraft:blaze_powder"}],
            "result": {"item": "fcx:esencia_arcana", "count": 1},
        },
    ]
    for r in p3_recipes:
        doc = {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": r["id"]},
                "tags": ["crafting_table"],
                "pattern": r["pattern"],
                "key": r["key"],
                "unlock": r["unlock"],
                "result": r["result"],
            },
        }
        (BP_RPG / "recipes" / r["file"]).write_text(
            json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )

    langs_json = json.dumps(["es_MX", "es_ES", "en_US"], indent=2) + "\n"
    rp_es = p12_es + p3_es
    rp_en = p12_en + p3_en
    (RP / "texts" / "languages.json").write_text(langs_json, encoding="utf-8")
    (RP / "texts" / "es_MX.lang").write_text("\n".join(rp_es) + "\n", encoding="utf-8")
    (RP / "texts" / "es_ES.lang").write_text("\n".join(rp_es) + "\n", encoding="utf-8")
    (RP / "texts" / "en_US.lang").write_text("\n".join(rp_en) + "\n", encoding="utf-8")

    (BP_RPG / "texts" / "languages.json").write_text(langs_json, encoding="utf-8")
    (BP_RPG / "texts" / "es_MX.lang").write_text("\n".join(p3_es) + "\n", encoding="utf-8")
    (BP_RPG / "texts" / "es_ES.lang").write_text("\n".join(p3_es) + "\n", encoding="utf-8")
    (BP_RPG / "texts" / "en_US.lang").write_text("\n".join(p3_en) + "\n", encoding="utf-8")
    return merged_tex, rp_es, rp_en


# =============================================================================
# PASO 4: COCINA GOURMET 3D (v5), 13 ICONOS 16x16, 1 PARTICULA Y RECETAS
# =============================================================================

def build_phase4_icons() -> list[tuple[str, str, Image.Image, float]]:
    results: list[tuple[str, str, Image.Image, float]] = []

    # 11. fcx:estacion_cocina (barra ladrillo/madera con brasero naranja y olla cobre con vapor)
    station_grid = [
        "........oo..oo..",
        ".......oWWooWwo.",
        "........oo..oo..",
        ".....oooooooo...",
        "....oGGGGGGGGoo.",
        "....oCCCCCCCcCo.",
        "....oCCLLLLCcCo.",
        ".ooooCCCCCCcCoo.",
        "oBBBBWWWWWWWWBBo",
        "oBRRRBBBBBBBBRRo",
        "oBRRROOOOOOOORRo",
        "oBRROOFFYYFFOORo",
        "oBRROOFYYYYFOORo",
        "oBRROOOOOOOOOORo",
        ".oooooooooooooo.",
        "................",
    ]
    station_pal = {
        "o": (26, 16, 14, 255),
        "W": (236, 242, 248, 255),
        "w": (182, 198, 212, 255),
        "G": (244, 196, 68, 255),
        "C": (214, 114, 54, 255),
        "L": (246, 174, 102, 255),
        "c": (146, 64, 28, 255),
        "B": (162, 100, 52, 255),
        "R": (176, 76, 52, 255),
        "O": (52, 44, 48, 255),
        "F": (248, 126, 28, 255),
        "Y": (255, 228, 86, 255),
    }
    img = save_icon_from_grid(station_grid, station_pal, RP / "textures/items/fcx_estacion_cocina.png", "estacion_cocina")
    results.append(("fcx_estacion_cocina", "Estacion Cocina 3D", img, compute_rgba_std(img)))

    # 12. fcx:cafe_espresso (taza ceramica oscura sobre plato con crema y vapor)
    coffee_grid = [
        ".....o....oo....",
        "....oW...oWwo...",
        ".....W....oo....",
        "....ooooooo.....",
        "...oCCMMMMCo....",
        "..oCLLLLLLCCooo.",
        "..oDDDDDDDDDoDDo",
        "..oDDDDLDDDDoDo.",
        "..oDDDddDDDDoDo.",
        "..oDDDDDDDDDooo.",
        "...oDDDDDDDo....",
        ".ooDDDDDDDDDoo..",
        "oPPPPPPPPPPPPPo.",
        ".ooooooooooooo..",
        "................",
        "................",
    ]
    coffee_pal = {
        "o": (22, 14, 12, 255),
        "W": (244, 244, 248, 255),
        "w": (196, 206, 218, 255),
        "L": (226, 172, 104, 255),
        "M": (174, 106, 52, 255),
        "C": (92, 46, 22, 255),
        "D": (68, 56, 66, 255),
        "d": (44, 34, 44, 255),
        "P": (212, 204, 194, 255),
    }
    img = save_icon_from_grid(coffee_grid, coffee_pal, RP / "textures/items/fcx_cafe_espresso.png", "cafe_espresso")
    results.append(("fcx_cafe_espresso", "Cafe Espresso", img, compute_rgba_std(img)))

    # 13. fcx:estofado_minero (tazon piedra con caldo dorado, hongo y carne)
    stew_grid = [
        "................",
        "................",
        "....oooooooo....",
        "..ooGGGGGGGGoo..",
        ".oGGMMBBBBBBGGo.",
        ".oGMMRRKKCCBGGo.",
        ".oGGKBBCCKKBGGo.",
        ".oGGGGGGGGGGGGo.",
        ".ooSSSSSSSSSSoo.",
        "..oSSSSSSSSSSo..",
        "..oSSDDDDDDSSo..",
        "...oSDDDDDDSo...",
        "....oDDDDDDo....",
        ".....oooooo.....",
        "................",
        "................",
    ]
    stew_pal = {
        "o": (22, 22, 28, 255),
        "G": (242, 184, 58, 255),
        "M": (166, 98, 52, 255),
        "B": (208, 134, 42, 255),
        "R": (172, 48, 36, 255),
        "K": (244, 228, 184, 255),
        "C": (118, 62, 30, 255),
        "S": (146, 154, 166, 255),
        "D": (88, 96, 108, 255),
    }
    img = save_icon_from_grid(stew_grid, stew_pal, RP / "textures/items/fcx_estofado_minero.png", "estofado_minero")
    results.append(("fcx_estofado_minero", "Estofado Minero", img, compute_rgba_std(img)))

    # 14. fcx:ceviche_buzo (plato turquesa con pescado fresco naranja y limon)
    ceviche_grid = [
        "................",
        "....oooooooo....",
        "..ooTTTTTTTToo..",
        ".oTTCCCCCCCCTo..",
        ".oTCSSSOOSSLLTo.",
        ".oTCSOSSSSLLGTo.",
        ".oTCSSSSLLLLGTo.",
        ".oTCGGGGGGGGGTo.",
        ".oTCCCCCCCCCCCTo",
        "..oTTTTTTTTTTTo.",
        "...oTTTTTTTTTo..",
        "....oTTTTTTTo...",
        ".....ooooooo....",
        "................",
        "................",
        "................",
    ]
    ceviche_pal = {
        "o": (14, 34, 44, 255),
        "T": (58, 206, 202, 255),
        "C": (214, 250, 248, 255),
        "S": (250, 126, 76, 255),
        "O": (255, 198, 164, 255),
        "L": (142, 232, 62, 255),
        "G": (52, 168, 68, 255),
    }
    img = save_icon_from_grid(ceviche_grid, ceviche_pal, RP / "textures/items/fcx_ceviche_buzo.png", "ceviche_buzo")
    results.append(("fcx_ceviche_buzo", "Ceviche del Buzo", img, compute_rgba_std(img)))

    # 15. fcx:tacos_pastor (orden de 2 tacos dorados con carne pastor, pina y cilantro)
    tacos_grid = [
        "................",
        "......oooo......",
        "....ooGGRRoo....",
        "...oGGRRRRYYo...",
        "..oTTRRYYGGRTo..",
        "..oTTTRRRRTTTo..",
        ".oTTTTToooTTTTo.",
        ".oTTTToGGGRTTTo.",
        "oTTTTToRRYYTTTTo",
        "oTTTDDToTTTTDTTo",
        "oTTDDDDooTTDDDTo",
        ".oDDDDDo.oDDDDo.",
        "..ooooo...oooo..",
        "................",
        "................",
        "................",
    ]
    tacos_pal = {
        "o": (34, 18, 10, 255),
        "T": (244, 206, 98, 255),
        "D": (196, 146, 46, 255),
        "R": (208, 48, 34, 255),
        "G": (62, 188, 64, 255),
        "Y": (255, 224, 68, 255),
    }
    img = save_icon_from_grid(tacos_grid, tacos_pal, RP / "textures/items/fcx_tacos_pastor.png", "tacos_pastor")
    results.append(("fcx_tacos_pastor", "Tacos al Pastor", img, compute_rgba_std(img)))

    # 16. fcx:pozole_volcanico (cazuela roja intensa con maiz blanco y vapor)
    pozole_grid = [
        ".....o....oo....",
        "....oW...oWwo...",
        ".....o....oo....",
        "...oooooooooo...",
        "..oRRRRRRRRRRo..",
        ".oRRWWRRWWRRRRo.",
        ".oRWRRRRRWWRGRo.",
        ".oRRRRWWRRRRRRo.",
        ".ooCCCCCCCCCCoo.",
        "..oCCCCCCCCCCo..",
        "..oCCddddddCCo..",
        "...oCddddddCo...",
        "....oCCCCCCo....",
        ".....oooooo.....",
        "................",
        "................",
    ]
    pozole_pal = {
        "o": (30, 12, 10, 255),
        "W": (250, 246, 232, 255),
        "w": (206, 212, 222, 255),
        "R": (212, 36, 28, 255),
        "G": (62, 184, 66, 255),
        "C": (164, 78, 38, 255),
        "d": (108, 44, 20, 255),
    }
    img = save_icon_from_grid(pozole_grid, pozole_pal, RP / "textures/items/fcx_pozole_volcanico.png", "pozole_volcanico")
    results.append(("fcx_pozole_volcanico", "Pozole Volcanico", img, compute_rgba_std(img)))

    # 17. fcx:carne_asada (corte jugoso sellado con lineas de parrilla y chile verde)
    steak_grid = [
        "................",
        "......ooooooo...",
        "....ooRRRRRRRo..",
        "...oRRDLLDRRRRo.",
        "..oRRDLLDRRDLRo.",
        ".oRRDLLDRRDLDRRo",
        ".oRDDDDDDDDDDRRo",
        ".oMMMMMMMMMMMMo.",
        "..oMMooooMMMMo..",
        "...ooGGGGGoMo...",
        "...oGGGGGGoo....",
        "..oGGggggo......",
        "..ooo..oo.......",
        "................",
        "................",
        "................",
    ]
    steak_pal = {
        "o": (26, 12, 10, 255),
        "R": (174, 52, 44, 255),
        "L": (236, 134, 118, 255),
        "D": (66, 28, 22, 255),
        "M": (124, 38, 32, 255),
        "G": (56, 186, 62, 255),
        "g": (32, 118, 38, 255),
    }
    img = save_icon_from_grid(steak_grid, steak_pal, RP / "textures/items/fcx_carne_asada.png", "carne_asada")
    results.append(("fcx_carne_asada", "Carne Asada Nortena", img, compute_rgba_std(img)))

    # 18. fcx:elixir_demoledor (frasco ambar/carmesi brillante con tapa cobre, glint)
    elixir_grid = [
        "......oooo......",
        ".....oCCCCo.....",
        ".....oYCCYo.....",
        "......oooo......",
        ".....oWWWWo.....",
        "....oWCCCCWo....",
        "...oWCAAAAACo...",
        "..oWCAKKKKACWo..",
        "..oWCAYYYYACWo..",
        "..oWCARRRRRCWo..",
        "..oWCARRRRRCWo..",
        "...oWCRRRRCWo...",
        "....oCCCCCCo....",
        ".....oooooo.....",
        "................",
        "................",
    ]
    elixir_pal = {
        "o": (24, 14, 14, 255),
        "C": (204, 110, 48, 255),
        "Y": (255, 222, 92, 255),
        "W": (236, 248, 255, 255),
        "A": (250, 144, 32, 255),
        "K": (255, 246, 178, 255),
        "R": (202, 34, 46, 255),
    }
    img = save_icon_from_grid(elixir_grid, elixir_pal, RP / "textures/items/fcx_elixir_demoledor.png", "elixir_demoledor")
    results.append(("fcx_elixir_demoledor", "Elixir Demoledor", img, compute_rgba_std(img)))

    # 19. fcx:caldo_pollo (plato hondo calido amarillo con pollo, zanahoria y hierbas)
    caldo_grid = [
        "................",
        "......oo...o....",
        ".....oWwo..W....",
        "....oooooooo....",
        "..ooYYYYYYYYoo..",
        ".oYYKKKKKKKKYYo.",
        ".oYKOOYYYYGGKYo.",
        ".oYYKKOOYYYYYYo.",
        ".ooPPPPPPPPPPoo.",
        "..oPPPPPPPPPPo..",
        "..oPPDDDDDDPPo..",
        "...oPDDDDDDPo...",
        "....oPPPPPPo....",
        ".....oooooo.....",
        "................",
        "................",
    ]
    caldo_pal = {
        "o": (26, 20, 14, 255),
        "W": (248, 248, 252, 255),
        "w": (198, 210, 222, 255),
        "Y": (248, 206, 68, 255),
        "K": (246, 228, 178, 255),
        "O": (244, 128, 32, 255),
        "G": (62, 178, 62, 255),
        "P": (236, 234, 226, 255),
        "D": (166, 168, 176, 255),
    }
    img = save_icon_from_grid(caldo_grid, caldo_pal, RP / "textures/items/fcx_caldo_pollo.png", "caldo_pollo")
    results.append(("fcx_caldo_pollo", "Caldo de Pollo", img, compute_rgba_std(img)))

    # 20. fcx:pan_dulce (concha dorada glaseada con patron de azucar)
    pan_grid = [
        "................",
        "................",
        "....oooooooo....",
        "..ooSSSSSSSSoo..",
        ".oSSWWWWWWWWSSo.",
        ".oSWSSSSSSSSWSo.",
        "oSSWSWWSSWWSSWSo",
        "oSSSWSSSSSSWSSSo",
        "oBBBBWWWWWWBBBBo",
        "oBBBBBBBBBBBBBBo",
        ".oBDDDDDDDDDDBo.",
        "..oDDDDDDDDDDo..",
        "...oooooooooo...",
        "................",
        "................",
        "................",
    ]
    pan_pal = {
        "o": (36, 20, 10, 255),
        "W": (254, 244, 222, 255),
        "S": (244, 204, 142, 255),
        "B": (212, 134, 56, 255),
        "D": (152, 82, 28, 255),
    }
    img = save_icon_from_grid(pan_grid, pan_pal, RP / "textures/items/fcx_pan_dulce.png", "pan_dulce")
    results.append(("fcx_pan_dulce", "Pan Dulce Canela", img, compute_rgba_std(img)))

    # 21. fcx:chocolate_caliente (taza barro con cacao espumoso, crema/canela y vapor)
    choco_grid = [
        ".....o....oo....",
        "....oW...oWwo...",
        ".....o....oo....",
        "...ooooooooo....",
        "..oCCWWWWCCCo...",
        "..oCWWCCWWCCooo.",
        "..oTTTTTTTTToTTo",
        "..oTTLLTTTTToTo.",
        "..oTTLLTTTTToTo.",
        "..oTTTTDDTTTooo.",
        "..oTTTDDDDTTo...",
        "...oTTTTTTTo....",
        "....ooooooo.....",
        "................",
        "................",
        "................",
    ]
    choco_pal = {
        "o": (28, 14, 10, 255),
        "W": (252, 238, 214, 255),
        "w": (204, 214, 226, 255),
        "C": (112, 54, 26, 255),
        "T": (196, 98, 48, 255),
        "L": (236, 142, 84, 255),
        "D": (132, 56, 24, 255),
    }
    img = save_icon_from_grid(choco_grid, choco_pal, RP / "textures/items/fcx_chocolate_caliente.png", "chocolate_caliente")
    results.append(("fcx_chocolate_caliente", "Chocolate Caliente", img, compute_rgba_std(img)))

    # 22. fcx:jugo_energetico (vaso tropical verde-lima/naranja brillante con popote)
    juice_grid = [
        ".........ooo....",
        "........oPPPo...",
        ".......oPo......",
        "...oooooPo......",
        "..oWWWWPWWooo...",
        "..oWGGLPGGGYo...",
        "..oWGGLPGGYYo...",
        "..oWGGGGGGYYo...",
        "..oWGGGGGOOOo...",
        "..oWGGGGGOOOo...",
        "..oWOOOGOOOOo...",
        "...oOOOOOOOOo...",
        "...oWWWWWWWWo...",
        "....oooooooo....",
        "................",
        "................",
    ]
    juice_pal = {
        "o": (16, 28, 20, 255),
        "P": (244, 66, 94, 255),
        "W": (218, 248, 255, 255),
        "G": (92, 236, 54, 255),
        "L": (198, 255, 134, 255),
        "Y": (255, 216, 52, 255),
        "O": (250, 138, 26, 255),
    }
    img = save_icon_from_grid(juice_grid, juice_pal, RP / "textures/items/fcx_jugo_energetico.png", "jugo_energetico")
    results.append(("fcx_jugo_energetico", "Jugo Energetico", img, compute_rgba_std(img)))

    # 23. fcx:banquete_real (bandeja dorada festiva con asado, manzana dorada y uvas, glint)
    banquet_grid = [
        "................",
        "......oooo......",
        ".....oGGGGoo....",
        "...ooGRRRRGPo...",
        "..oYYRLLLLPPPo..",
        ".oYYGRRRRRYGYYo.",
        ".oYGGGGGGGGGGYo.",
        "oYYYYYYYYYYYYYYo",
        "oYYDDDDDDDDDDYYo",
        ".ooDDDDDDDDDDoo.",
        "...oooooooooo...",
        "................",
        "................",
        "................",
        "................",
        "................",
    ]
    banquet_pal = {
        "o": (30, 18, 8, 255),
        "G": (255, 224, 72, 255),
        "Y": (224, 166, 32, 255),
        "D": (154, 102, 16, 255),
        "R": (182, 52, 42, 255),
        "L": (242, 152, 128, 255),
        "P": (182, 72, 224, 255),
    }
    img = save_icon_from_grid(banquet_grid, banquet_pal, RP / "textures/items/fcx_banquete_real.png", "banquete_real")
    results.append(("fcx_banquete_real", "Banquete Real", img, compute_rgba_std(img)))

    return results


def write_phase4_particle() -> None:
    """Genera 1 particula 1.10.0 segura (fcx:sp_kitchen_steam) — 6 particulas acumuladas en survival_plus_rp."""
    steam = {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:sp_kitchen_steam",
                "basic_render_parameters": {
                    "material": "particles_add",
                    "texture": "textures/particle/fcx_sp_spark",
                },
            },
            "components": {
                "minecraft:emitter_initialization": {
                    "creation_expression": (
                        "variable.has_rgb = (variable.r + variable.g + variable.b) > 0.001;"
                        "variable.cr = variable.has_rgb ? variable.r : 1.0;"
                        "variable.cg = variable.has_rgb ? variable.g : 0.90;"
                        "variable.cb = variable.has_rgb ? variable.b : 0.68;"
                    )
                },
                "minecraft:emitter_rate_instant": {"num_particles": 24},
                "minecraft:emitter_lifetime_once": {"active_time": 0.12},
                "minecraft:emitter_shape_disc": {
                    "offset": [0.0, 0.95, 0.0],
                    "radius": 0.45,
                    "plane_normal": "y",
                    "surface_only": False,
                    "direction": [
                        "math.cos(v.particle_random_1 * 6.283) * 0.25",
                        1.8,
                        "math.sin(v.particle_random_1 * 6.283) * 0.25",
                    ],
                },
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.85, 1.45)"},
                "minecraft:particle_initial_speed": "math.random(0.9, 2.0)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": [
                        "math.sin(v.particle_age * 320.0 + v.particle_random_2 * 6.28) * 0.6",
                        1.4,
                        "math.cos(v.particle_age * 320.0 + v.particle_random_2 * 6.28) * 0.6",
                    ],
                    "linear_drag_coefficient": 1.6,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.16 + math.abs(math.sin(v.particle_age * 280.0)) * 0.08",
                        "0.16 + math.abs(math.sin(v.particle_age * 280.0)) * 0.08",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "math.clamp(variable.cr * (0.88 + 0.12 * math.sin(v.particle_random_1 * 6.28)), 0.05, 1.0)",
                        "math.clamp(variable.cg * (0.84 + 0.16 * math.cos(v.particle_random_2 * 6.28)), 0.05, 1.0)",
                        "math.clamp(variable.cb * (0.76 + 0.24 * math.sin(v.particle_random_3 * 6.28)), 0.05, 1.0)",
                        "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.4)",
                    ]
                },
            },
        },
    }
    (RP / "particles" / "fcx_sp_kitchen_steam.particle.json").write_text(
        json.dumps(steam, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )


def write_phase4_items_recipes_and_langs(p123_tex_data: dict, p123_es: list[str], p123_en: list[str]) -> None:
    p4_specs = [
        {
            "key": "estacion_cocina",
            "name_es": "Estación de Cocina 3D",
            "name_en": "3D Gourmet Kitchen Station",
            "max_stack": 4,
            "glint": False,
            "food": None,
        },
        {
            "key": "cafe_espresso",
            "name_es": "Café Espresso",
            "name_en": "Espresso Coffee",
            "max_stack": 16,
            "glint": False,
            "food": {"nutrition": 3, "saturation": 0.5, "dur": 1.2, "anim": "drink"},
        },
        {
            "key": "estofado_minero",
            "name_es": "Estofado Minero",
            "name_en": "Miner's Stew",
            "max_stack": 16,
            "glint": False,
            "food": {"nutrition": 8, "saturation": 0.85, "dur": 1.5, "anim": "eat"},
        },
        {
            "key": "ceviche_buzo",
            "name_es": "Ceviche del Buzo",
            "name_en": "Diver's Ceviche",
            "max_stack": 16,
            "glint": False,
            "food": {"nutrition": 7, "saturation": 0.8, "dur": 1.4, "anim": "eat"},
        },
        {
            "key": "tacos_pastor",
            "name_es": "Tacos al Pastor",
            "name_en": "Al Pastor Tacos",
            "max_stack": 16,
            "glint": False,
            "food": {"nutrition": 8, "saturation": 0.85, "dur": 1.4, "anim": "eat"},
        },
        {
            "key": "pozole_volcanico",
            "name_es": "Pozole Volcánico",
            "name_en": "Volcanic Pozole",
            "max_stack": 16,
            "glint": False,
            "food": {"nutrition": 9, "saturation": 0.9, "dur": 1.6, "anim": "eat"},
        },
        {
            "key": "carne_asada",
            "name_es": "Carne Asada Norteña",
            "name_en": "Grilled Northern Steak",
            "max_stack": 16,
            "glint": False,
            "food": {"nutrition": 9, "saturation": 0.95, "dur": 1.5, "anim": "eat"},
        },
        {
            "key": "elixir_demoledor",
            "name_es": "Elixir del Demoledor",
            "name_en": "Demolisher Elixir",
            "max_stack": 8,
            "glint": True,
            "food": {"nutrition": 4, "saturation": 0.6, "dur": 1.3, "anim": "drink"},
        },
        {
            "key": "caldo_pollo",
            "name_es": "Caldo de Pollo Casero",
            "name_en": "Homemade Chicken Broth",
            "max_stack": 16,
            "glint": False,
            "food": {"nutrition": 7, "saturation": 0.8, "dur": 1.4, "anim": "eat"},
        },
        {
            "key": "pan_dulce",
            "name_es": "Pan Dulce de Canela",
            "name_en": "Cinnamon Sweet Roll",
            "max_stack": 32,
            "glint": False,
            "food": {"nutrition": 5, "saturation": 0.7, "dur": 1.2, "anim": "eat"},
        },
        {
            "key": "chocolate_caliente",
            "name_es": "Chocolate Caliente",
            "name_en": "Hot Chocolate",
            "max_stack": 16,
            "glint": False,
            "food": {"nutrition": 4, "saturation": 0.6, "dur": 1.3, "anim": "drink"},
        },
        {
            "key": "jugo_energetico",
            "name_es": "Jugo Tropical Energético",
            "name_en": "Tropical Energy Juice",
            "max_stack": 16,
            "glint": False,
            "food": {"nutrition": 4, "saturation": 0.65, "dur": 1.2, "anim": "drink"},
        },
        {
            "key": "banquete_real",
            "name_es": "Banquete Real Survival",
            "name_en": "Royal Survival Banquet",
            "max_stack": 8,
            "glint": True,
            "food": {"nutrition": 12, "saturation": 1.2, "dur": 1.6, "anim": "eat"},
        },
    ]

    merged_tex = dict(p123_tex_data)
    p4_es = []
    p4_en = []
    for s in p4_specs:
        tex_key = f"fcx_{s['key']}"
        merged_tex[tex_key] = {"textures": [f"textures/items/{tex_key}"]}

        comps = {
            "minecraft:icon": tex_key,
            "minecraft:display_name": {"value": s["name_es"]},
            "minecraft:max_stack_size": s["max_stack"],
            "minecraft:hand_equipped": False,
        }
        if s["glint"]:
            comps["minecraft:glint"] = True
        if s["food"]:
            f = s["food"]
            comps["minecraft:use_modifiers"] = {
                "use_duration": f["dur"],
                "movement_modifier": 0.35,
            }
            comps["minecraft:use_animation"] = f["anim"]
            comps["minecraft:food"] = {
                "nutrition": f["nutrition"],
                "saturation_modifier": f["saturation"],
                "can_always_eat": True,
            }

        item_doc = {
            "format_version": "1.21.50",
            "minecraft:item": {
                "description": {
                    "identifier": f"fcx:{s['key']}",
                    "menu_category": {"category": "items"},
                },
                "components": comps,
            },
        }
        (BP_WORLD / "items" / f"{tex_key}.json").write_text(
            json.dumps(item_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )
        full = f"fcx:{s['key']}"
        p4_es.append(f"item.{full}={s['name_es']}")
        p4_es.append(f"item.{full}.name={s['name_es']}")
        p4_en.append(f"item.{full}={s['name_en']}")
        p4_en.append(f"item.{full}.name={s['name_en']}")

    item_tex_doc = {
        "resource_pack_name": "survival_plus_rp",
        "texture_name": "atlas.items",
        "texture_data": merged_tex,
    }
    (RP / "textures" / "item_texture.json").write_text(
        json.dumps(item_tex_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    # Recetas crafting table: Estacion de Cocina 3D + 3 platillos simples (cafe_espresso, pan_dulce, jugo_energetico)
    p4_recipes = [
        {
            "file": "fcx_estacion_cocina.json",
            "id": "fcx:estacion_cocina_recipe",
            "pattern": [" S ", "BFB", "PCP"],
            "key": {
                "S": {"item": "minecraft:smoker"},
                "B": {"item": "minecraft:brick_block"},
                "F": {"item": "minecraft:furnace"},
                "P": {"item": "minecraft:oak_planks"},
                "C": {"item": "minecraft:campfire"},
            },
            "unlock": [{"item": "minecraft:furnace"}, {"item": "minecraft:smoker"}],
            "result": {"item": "fcx:estacion_cocina", "count": 1},
        },
        {
            "file": "fcx_cafe_espresso.json",
            "id": "fcx:cafe_espresso_recipe",
            "pattern": [" C ", "CSC", " G "],
            "key": {
                "C": {"item": "minecraft:cocoa_beans"},
                "S": {"item": "minecraft:sugar"},
                "G": {"item": "minecraft:glass_bottle"},
            },
            "unlock": [{"item": "minecraft:cocoa_beans"}],
            "result": {"item": "fcx:cafe_espresso", "count": 2},
        },
        {
            "file": "fcx_pan_dulce.json",
            "id": "fcx:pan_dulce_recipe",
            "pattern": [" S ", "WEW", " S "],
            "key": {
                "W": {"item": "minecraft:wheat"},
                "S": {"item": "minecraft:sugar"},
                "E": {"item": "minecraft:egg"},
            },
            "unlock": [{"item": "minecraft:wheat"}],
            "result": {"item": "fcx:pan_dulce", "count": 3},
        },
        {
            "file": "fcx_jugo_energetico.json",
            "id": "fcx:jugo_energetico_recipe",
            "pattern": [" M ", "SAS", " G "],
            "key": {
                "M": {"item": "minecraft:melon_slice"},
                "A": {"item": "minecraft:apple"},
                "S": {"item": "minecraft:sugar"},
                "G": {"item": "minecraft:glass_bottle"},
            },
            "unlock": [{"item": "minecraft:melon_slice"}],
            "result": {"item": "fcx:jugo_energetico", "count": 2},
        },
    ]
    for r in p4_recipes:
        doc = {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": r["id"]},
                "tags": ["crafting_table"],
                "pattern": r["pattern"],
                "key": r["key"],
                "unlock": r["unlock"],
                "result": r["result"],
            },
        }
        (BP_WORLD / "recipes" / r["file"]).write_text(
            json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )

    langs_json = json.dumps(["es_MX", "es_ES", "en_US"], indent=2) + "\n"
    rp_es = p123_es + p4_es
    rp_en = p123_en + p4_en
    (RP / "texts" / "languages.json").write_text(langs_json, encoding="utf-8")
    (RP / "texts" / "es_MX.lang").write_text("\n".join(rp_es) + "\n", encoding="utf-8")
    (RP / "texts" / "es_ES.lang").write_text("\n".join(rp_es) + "\n", encoding="utf-8")
    (RP / "texts" / "en_US.lang").write_text("\n".join(rp_en) + "\n", encoding="utf-8")

    # BP_WORLD combina textos de Paso 2 + Paso 4
    bp_world_es_prev = [line for line in (BP_WORLD / "texts" / "es_MX.lang").read_text(encoding="utf-8").splitlines() if line.strip() and not any(f"fcx:{s['key']}" in line for s in p4_specs)]
    bp_world_en_prev = [line for line in (BP_WORLD / "texts" / "en_US.lang").read_text(encoding="utf-8").splitlines() if line.strip() and not any(f"fcx:{s['key']}" in line for s in p4_specs)]
    (BP_WORLD / "texts" / "languages.json").write_text(langs_json, encoding="utf-8")
    (BP_WORLD / "texts" / "es_MX.lang").write_text("\n".join(bp_world_es_prev + p4_es) + "\n", encoding="utf-8")
    (BP_WORLD / "texts" / "es_ES.lang").write_text("\n".join(bp_world_es_prev + p4_es) + "\n", encoding="utf-8")
    (BP_WORLD / "texts" / "en_US.lang").write_text("\n".join(bp_world_en_prev + p4_en) + "\n", encoding="utf-8")


# =============================================================================
# RENDER QA 3D PER-TEXEL (docs/qa_audit/survival_plus_phase2_qa.png)
# =============================================================================

def _rot_xyz(pt, rot, piv=None):
    if not rot or (rot[0] == 0 and rot[1] == 0 and rot[2] == 0):
        return pt
    px, py, pz = piv or (0.0, 0.0, 0.0)
    x, y, z = pt[0] - px, pt[1] - py, pt[2] - pz
    rx, ry, rz = [math.radians(a) for a in rot]
    c, s = math.cos(rx), math.sin(rx)
    y, z = y * c + z * s, -y * s + z * c
    c, s = math.cos(ry), math.sin(ry)
    x, z = x * c + z * s, -x * s + z * c
    c, s = math.cos(rz), math.sin(rz)
    x, y = x * c - y * s, x * s + y * c
    return (x + px, y + py, z + pz)


def _raster_tri(dst_px, w, h, p0, p1, p2, tex_px, tw, th, light):
    x0, y0, u0, v0 = p0
    x1, y1, u1, v1 = p1
    x2, y2, u2, v2 = p2
    area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
    if abs(area) < 1e-6:
        return
    minx = max(0, int(math.floor(min(x0, x1, x2))))
    maxx = min(w - 1, int(math.ceil(max(x0, x1, x2))))
    miny = max(0, int(math.floor(min(y0, y1, y2))))
    maxy = min(h - 1, int(math.ceil(max(y0, y1, y2))))
    inv = 1.0 / area
    for py in range(miny, maxy + 1):
        cy = py + 0.5
        for px_i in range(minx, maxx + 1):
            cx = px_i + 0.5
            w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) * inv
            w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) * inv
            w2 = 1.0 - w0 - w1
            if w0 >= -1e-4 and w1 >= -1e-4 and w2 >= -1e-4:
                u = w0 * u0 + w1 * u1 + w2 * u2
                v = w0 * v0 + w1 * v1 + w2 * v2
                tx = max(0, min(tw - 1, int(u)))
                ty = max(0, min(th - 1, int(v)))
                r, g, b, a = tex_px[tx, ty]
                if a < 20:
                    continue
                dst_px[px_i, py] = (clamp_u8(r * light), clamp_u8(g * light), clamp_u8(b * light), 255)


def render_geo_tile(geo, tex_img, w=185, h=205, yaw_deg=26.0, pitch_deg=-22.0, fixed_scale=4.0, ground_y_px=172):
    tw, th = tex_img.size
    tex_px = tex_img.load()
    face_defs = [
        ("north", (0, 1, 2, 3), 1.00),
        ("south", (5, 4, 7, 6), 0.80),
        ("west",  (4, 0, 3, 7), 0.86),
        ("east",  (1, 5, 6, 2), 0.94),
        ("up",    (4, 5, 1, 0), 1.10),
        ("down",  (3, 2, 6, 7), 0.60),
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

    tile = Image.new("RGBA", (w, h), (18, 22, 34, 255))
    if not quads:
        return tile
    xs = [p[0] for q in quads for p in q[1]]
    ys = [p[1] for q in quads for p in q[1]]
    span_x = max(1.0, max(xs) - min(xs))
    span_y = max(1.0, max(ys) - min(ys))
    scale = min(fixed_scale, (w - 22) / span_x, (h - 32) / span_y)
    cx = (min(xs) + max(xs)) * 0.5
    base_y = proj((0.0, 0.0, 0.0))[1]

    def to_sy(py_val):
        return ground_y_px - (py_val - base_y) * scale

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


def render_phase2_qa_sheet(
    geos: list[dict],
    atlas_img: Image.Image,
    p2_icons: list[tuple[str, str, Image.Image, float]],
) -> Path:
    pad = 12
    tile_w = 185
    tile_h = 205
    pair_w = tile_w * 2 + 4
    labels = [
        "v0: Mostrador Tienda Clasico 3D",
        "v1: Mostrador Tienda Premium Dorado 3D",
        "v2: Obelisco Waystone Piedra Runica 3D",
        "v3: Obelisco Waystone Obsidiana Dorada 3D",
    ]
    cols = 2
    rows = 2
    w = cols * pair_w + (cols + 1) * pad
    row_h = tile_h + 26
    h = 44 + rows * (row_h + pad) + 220 + pad

    sheet = Image.new("RGBA", (w, h), (11, 14, 22, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 14), "Survival+ Paso 2 QA - 4 Variantes 3D (Frontal/Trasera 3/4) + Atlas 128x128 + 2 Iconos 16x16", fill=(102, 232, 240, 255))

    for i, lbl in enumerate(labels):
        col = i % cols
        row = i // cols
        x0 = pad + col * (pair_w + pad)
        y0 = 44 + row * (row_h + pad)
        front = render_geo_tile(geos[i], atlas_img, tile_w, tile_h, yaw_deg=26.0, pitch_deg=-22.0, fixed_scale=4.0, ground_y_px=172)
        back = render_geo_tile(geos[i], atlas_img, tile_w, tile_h, yaw_deg=206.0, pitch_deg=-22.0, fixed_scale=4.0, ground_y_px=172)
        ImageDraw.Draw(front).line([(6, 172), (tile_w - 6, 172)], fill=(68, 86, 118, 255), width=1)
        ImageDraw.Draw(back).line([(6, 172), (tile_w - 6, 172)], fill=(68, 86, 118, 255), width=1)
        ImageDraw.Draw(front).text((6, 6), "Frontal 3/4", fill=(180, 212, 250, 255))
        ImageDraw.Draw(back).text((6, 6), "Trasera 3/4", fill=(180, 212, 250, 255))
        sheet.paste(front, (x0, y0))
        sheet.paste(back, (x0 + tile_w + 4, y0))
        draw.rectangle([x0, y0 + tile_h, x0 + pair_w, y0 + row_h], fill=(24, 30, 44, 255))
        draw.text((x0 + 8, y0 + tile_h + 7), lbl, fill=(246, 248, 255, 255))

    # Panel inferior: Atlas 128x128 + 2 nuevos iconos 16x16 ampliados con y sin grilla
    y_bot = 44 + rows * (row_h + pad)
    draw.rectangle([pad, y_bot, pad + 216, y_bot + 206], fill=(20, 25, 38, 255), outline=(60, 76, 102, 255))
    atlas_scaled = atlas_img.resize((168, 168), Image.NEAREST)
    sheet.paste(atlas_scaled, (pad + 24, y_bot + 10), atlas_scaled)
    draw.text((pad + 18, y_bot + 184), f"Atlas 128x128 ({len(ATLAS_TILES)} tiles)", fill=(242, 246, 255, 255))

    ix = pad + 230
    for idx, (key, title, ic_img, std) in enumerate(p2_icons):
        cx = ix + idx * 268
        draw.rectangle([cx, y_bot, cx + 256, y_bot + 206], fill=(22, 28, 42, 255), outline=(60, 76, 102, 255))
        draw.text((cx + 12, y_bot + 10), f"{title} ({key})", fill=(246, 214, 110, 255))
        draw.text((cx + 12, y_bot + 26), f"16x16 RGBA | std={std:.2f}", fill=(176, 204, 226, 255))
        clean_x, clean_y = cx + 14, y_bot + 52
        draw.rectangle([clean_x - 2, clean_y - 2, clean_x + 98, clean_y + 98], fill=(44, 52, 68, 255))
        sc = ic_img.resize((96, 96), Image.NEAREST)
        sheet.paste(sc, (clean_x, clean_y), sc)
        draw.text((clean_x + 22, clean_y + 104), "Clean 6x", fill=(160, 178, 200, 255))

        grid_x, grid_y = cx + 134, y_bot + 52
        draw.rectangle([grid_x - 2, grid_y - 2, grid_x + 98, grid_y + 98], fill=(18, 22, 30, 255))
        sheet.paste(sc, (grid_x, grid_y), sc)
        for g in range(1, 16):
            draw.line([(grid_x + g * 6, grid_y), (grid_x + g * 6, grid_y + 95)], fill=(255, 255, 255, 42))
            draw.line([(grid_x, grid_y + g * 6), (grid_x + 95, grid_y + g * 6)], fill=(255, 255, 255, 42))
        draw.text((grid_x + 14, grid_y + 104), "Grid 16x16", fill=(160, 178, 200, 255))

    out_path = QA_DIR / "survival_plus_phase2_qa.png"
    sheet.save(out_path, "PNG")
    return out_path


def render_phase3_qa_sheet(
    arcane_geo: dict,
    atlas_img: Image.Image,
    p3_icons: list[tuple[str, str, Image.Image, float]],
) -> Path:
    pad = 12
    tile_w = 240
    tile_h = 235
    w = max(tile_w * 2 + pad * 4 + 216, pad + len(p3_icons) * 282 + pad)
    h = 46 + (tile_h + 28) + 225 + pad * 2

    sheet = Image.new("RGBA", (w, h), (11, 14, 22, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 14), "Survival+ Paso 3 QA - v4 Mesa Arcana 3D (Frontal/Trasera 3/4) + Atlas 128x128 + 3 Iconos 16x16", fill=(196, 134, 255, 255))

    y0 = 44
    front = render_geo_tile(arcane_geo, atlas_img, tile_w, tile_h, yaw_deg=26.0, pitch_deg=-22.0, fixed_scale=4.5, ground_y_px=196)
    back = render_geo_tile(arcane_geo, atlas_img, tile_w, tile_h, yaw_deg=206.0, pitch_deg=-22.0, fixed_scale=4.5, ground_y_px=196)
    ImageDraw.Draw(front).line([(6, 196), (tile_w - 6, 196)], fill=(68, 86, 118, 255), width=1)
    ImageDraw.Draw(back).line([(6, 196), (tile_w - 6, 196)], fill=(68, 86, 118, 255), width=1)
    ImageDraw.Draw(front).text((6, 6), "Frontal 3/4", fill=(210, 178, 255, 255))
    ImageDraw.Draw(back).text((6, 6), "Trasera 3/4", fill=(210, 178, 255, 255))
    sheet.paste(front, (pad, y0))
    sheet.paste(back, (pad + tile_w + 6, y0))
    draw.rectangle([pad, y0 + tile_h, pad + tile_w * 2 + 6, y0 + tile_h + 26], fill=(24, 30, 44, 255))
    draw.text((pad + 8, y0 + tile_h + 7), "v4: Mesa Arcana & Desencantador 3D (fcx:survival_prop)", fill=(246, 248, 255, 255))

    ax = pad + tile_w * 2 + 18
    draw.rectangle([ax, y0, ax + 320, y0 + tile_h + 26], fill=(20, 25, 38, 255), outline=(60, 76, 102, 255))
    atlas_scaled = atlas_img.resize((216, 216), Image.NEAREST)
    sheet.paste(atlas_scaled, (ax + 52, y0 + 12), atlas_scaled)
    draw.text((ax + 34, y0 + 236), f"Atlas 128x128 ({len(ATLAS_TILES)} tiles, filas y=0..47)", fill=(242, 246, 255, 255))

    y_bot = y0 + tile_h + 38
    for idx, (key, title, ic_img, std) in enumerate(p3_icons):
        cx = pad + idx * 282
        draw.rectangle([cx, y_bot, cx + 270, y_bot + 218], fill=(22, 28, 42, 255), outline=(60, 76, 102, 255))
        draw.text((cx + 12, y_bot + 10), f"{title} ({key})", fill=(246, 214, 110, 255))
        draw.text((cx + 12, y_bot + 26), f"16x16 RGBA | std={std:.2f}", fill=(176, 204, 226, 255))
        clean_x, clean_y = cx + 14, y_bot + 50
        draw.rectangle([clean_x - 2, clean_y - 2, clean_x + 98, clean_y + 98], fill=(44, 52, 68, 255))
        sc = ic_img.resize((96, 96), Image.NEAREST)
        sheet.paste(sc, (clean_x, clean_y), sc)
        draw.text((clean_x + 22, clean_y + 104), "Clean 6x", fill=(160, 178, 200, 255))

        grid_x, grid_y = cx + 132, y_bot + 50
        draw.rectangle([grid_x - 2, grid_y - 2, grid_x + 98, grid_y + 98], fill=(18, 22, 30, 255))
        sheet.paste(sc, (grid_x, grid_y), sc)
        for g in range(1, 16):
            draw.line([(grid_x + g * 6, grid_y), (grid_x + g * 6, grid_y + 95)], fill=(255, 255, 255, 42))
            draw.line([(grid_x, grid_y + g * 6), (grid_x + 95, grid_y + g * 6)], fill=(255, 255, 255, 42))
        draw.text((grid_x + 14, grid_y + 104), "Grid 16x16", fill=(160, 178, 200, 255))

        real_x, real_y = cx + 14, y_bot + 178
        draw.rectangle([real_x - 2, real_y - 2, real_x + 18, real_y + 18], fill=(60, 68, 86, 255), outline=(120, 136, 160, 255))
        sheet.paste(ic_img, (real_x, real_y), ic_img)
        draw.text((real_x + 26, real_y + 2), "1:1 (16px)", fill=(160, 178, 200, 255))

    out_path = QA_DIR / "survival_plus_phase3_qa.png"
    sheet.save(out_path, "PNG")
    return out_path


def render_phase4_qa_sheet(
    kitchen_geo: dict,
    atlas_img: Image.Image,
    p4_icons: list[tuple[str, str, Image.Image, float]],
) -> Path:
    pad = 12
    tile_w = 240
    tile_h = 225
    icon_cols = 5
    icon_cell_w = 188
    icon_cell_h = 152
    icon_rows = math.ceil(len(p4_icons) / icon_cols)
    top_w = tile_w * 2 + pad * 4 + 320
    bot_w = pad * 2 + icon_cols * icon_cell_w
    w = max(top_w, bot_w)
    h = 46 + (tile_h + 28) + 18 + icon_rows * icon_cell_h + pad

    sheet = Image.new("RGBA", (w, h), (11, 14, 22, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 14), "Survival+ Paso 4 QA - v5 Estacion de Cocina 3D (Frontal/Trasera 3/4) + Atlas 128x128 + 13 Iconos 16x16", fill=(255, 198, 96, 255))

    y0 = 44
    front = render_geo_tile(kitchen_geo, atlas_img, tile_w, tile_h, yaw_deg=26.0, pitch_deg=-22.0, fixed_scale=4.5, ground_y_px=190)
    back = render_geo_tile(kitchen_geo, atlas_img, tile_w, tile_h, yaw_deg=206.0, pitch_deg=-22.0, fixed_scale=4.5, ground_y_px=190)
    ImageDraw.Draw(front).line([(6, 190), (tile_w - 6, 190)], fill=(68, 86, 118, 255), width=1)
    ImageDraw.Draw(back).line([(6, 190), (tile_w - 6, 190)], fill=(68, 86, 118, 255), width=1)
    ImageDraw.Draw(front).text((6, 6), "Frontal 3/4", fill=(255, 214, 148, 255))
    ImageDraw.Draw(back).text((6, 6), "Trasera 3/4", fill=(255, 214, 148, 255))
    sheet.paste(front, (pad, y0))
    sheet.paste(back, (pad + tile_w + 6, y0))
    draw.rectangle([pad, y0 + tile_h, pad + tile_w * 2 + 6, y0 + tile_h + 26], fill=(24, 30, 44, 255))
    draw.text((pad + 8, y0 + tile_h + 7), "v5: Estacion de Cocina Gourmet 3D (fcx:survival_prop)", fill=(246, 248, 255, 255))

    ax = pad + tile_w * 2 + 18
    draw.rectangle([ax, y0, ax + 320, y0 + tile_h + 26], fill=(20, 25, 38, 255), outline=(60, 76, 102, 255))
    atlas_scaled = atlas_img.resize((216, 216), Image.NEAREST)
    sheet.paste(atlas_scaled, (ax + 52, y0 + 8), atlas_scaled)
    draw.text((ax + 34, y0 + 232), f"Atlas 128x128 ({len(ATLAS_TILES)} tiles, filas y=0..63)", fill=(242, 246, 255, 255))

    y_bot = y0 + tile_h + 38
    for idx, (key, title, ic_img, std) in enumerate(p4_icons):
        col = idx % icon_cols
        row = idx // icon_cols
        cx = pad + col * icon_cell_w
        cy = y_bot + row * icon_cell_h
        draw.rectangle([cx, cy, cx + icon_cell_w - 10, cy + icon_cell_h - 10], fill=(22, 28, 42, 255), outline=(60, 76, 102, 255))
        draw.text((cx + 8, cy + 8), f"{title}", fill=(246, 214, 110, 255))
        draw.text((cx + 8, cy + 22), f"std={std:.1f}", fill=(166, 198, 222, 255))
        clean_x, clean_y = cx + 10, cy + 40
        draw.rectangle([clean_x - 2, clean_y - 2, clean_x + 66, clean_y + 66], fill=(44, 52, 68, 255))
        sc4 = ic_img.resize((64, 64), Image.NEAREST)
        sheet.paste(sc4, (clean_x, clean_y), sc4)
        draw.text((clean_x + 10, clean_y + 70), "Clean 4x", fill=(160, 178, 200, 255))

        real_x, real_y = cx + 96, cy + 56
        draw.rectangle([real_x - 2, real_y - 2, real_x + 18, real_y + 18], fill=(60, 68, 86, 255), outline=(120, 136, 160, 255))
        sheet.paste(ic_img, (real_x, real_y), ic_img)
        draw.text((real_x + 22, real_y + 2), "1:1", fill=(160, 178, 200, 255))

    out_path = QA_DIR / "survival_plus_phase4_qa.png"
    sheet.save(out_path, "PNG")
    return out_path


def main() -> None:
    ensure_dirs()
    icons = build_all_icons()
    spark_img = build_particle_texture()
    build_pack_icon()
    # Copiar pack_icon.png tambien a survival_world_addon y survival_rpg_addon
    Image.open(RP / "pack_icon.png").save(BP_WORLD / "pack_icon.png", "PNG")
    Image.open(RP / "pack_icon.png").save(BP_RPG / "pack_icon.png", "PNG")

    write_particle_json()
    p1_tex_data, p1_es, p1_en = write_item_textures_and_bp_defs()
    qa_path = render_qa_sheet(icons, spark_img)

    # Paso 2
    atlas_img = build_survival_plus_atlas()
    geos = build_survival_prop_geometries()
    write_survival_prop_defs()
    p2_icons = build_phase2_icons()
    write_phase2_particles()
    p12_tex_data, p12_es, p12_en = write_phase2_items_recipes_and_langs(p1_tex_data, p1_es, p1_en)
    qa2_path = render_phase2_qa_sheet(geos, atlas_img, p2_icons)

    # Paso 3
    p3_icons = build_phase3_icons()
    write_phase3_particles()
    p123_tex_data, p123_es, p123_en = write_phase3_items_recipes_and_langs(p12_tex_data, p12_es, p12_en)
    qa3_path = render_phase3_qa_sheet(geos[4], atlas_img, p3_icons)

    # Paso 4
    p4_icons = build_phase4_icons()
    write_phase4_particle()
    write_phase4_items_recipes_and_langs(p123_tex_data, p123_es, p123_en)
    qa4_path = render_phase4_qa_sheet(geos[5], atlas_img, p4_icons)

    for key, _, _, std in icons + p2_icons + p3_icons + p4_icons:
        print(f"OK icon {key}: 16x16 RGBA std={std:.2f}")
    print(f"OK particle fcx_sp_spark: 16x16 RGBA std={compute_rgba_std(spark_img):.2f}")
    print(f"OK atlas survival_plus_atlas.png: {atlas_img.size[0]}x{atlas_img.size[1]} ({len(ATLAS_TILES)} tiles)")
    print(f"OK QA render p1: {qa_path.relative_to(ROOT).as_posix()}")
    print(f"OK QA render p2: {qa2_path.relative_to(ROOT).as_posix()}")
    print(f"OK QA render p3: {qa3_path.relative_to(ROOT).as_posix()}")
    print(f"OK QA render p4: {qa4_path.relative_to(ROOT).as_posix()}")


if __name__ == "__main__":
    main()
