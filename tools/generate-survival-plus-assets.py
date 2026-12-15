#!/usr/bin/env python3
"""
Generador reproducible de assets visuales, items BP, recetas, particula y traducciones
para Survival+ Paso 1 (resource_packs/survival_plus_rp y behavior_packs/survival_utility_addon):

- 5 iconos 16x16 RGBA pixel-art de alta nitidez (auto-verificacion std >= 6.0):
    1. fcx:mochila_cuero     (Mochila Tactica de Cuero)
    2. fcx:mochila_hierro    (Mochila Tactica de Hierro)
    3. fcx:mochila_diamante  (Mochila Tactica de Diamante)
    4. fcx:mochila_netherita (Mochila Tactica de Netherita, glint)
    5. fcx:silbato_mascotas  (Silbato de Mascotas, glint)
- 1 textura de particula 16x16 (textures/particle/fcx_sp_spark.png) + particula emisiva
  1.10.0 (particles/fcx_sp_pet_sparkle.particle.json) compatible con MolangVariableMap.
- pack_icon.png (128x128) para BP y RP.
- Items BP (1.21.50), Recetas (1.20.10 con unlock), item_texture.json y textos UTF-8 sin BOM.
- Panel QA visual en docs/qa_audit/survival_plus_phase1_qa.png (fuera de Git).
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RP = ROOT / "resource_packs" / "survival_plus_rp"
BP = ROOT / "behavior_packs" / "survival_utility_addon"
QA_DIR = ROOT / "docs" / "qa_audit"

MIN_STD_THRESHOLD = 6.0


def ensure_dirs() -> None:
    for d in (
        RP / "textures" / "items",
        RP / "textures" / "particle",
        RP / "particles",
        RP / "texts",
        BP / "items",
        BP / "recipes",
        BP / "texts",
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


def main() -> None:
    ensure_dirs()
    icons = build_all_icons()
    spark_img = build_particle_texture()
    build_pack_icon()
    write_particle_json()
    write_item_textures_and_bp_defs()
    qa_path = render_qa_sheet(icons, spark_img)
    for key, _, _, std in icons:
        print(f"OK icon {key}: 16x16 RGBA std={std:.2f}")
    print(f"OK particle fcx_sp_spark: 16x16 RGBA std={compute_rgba_std(spark_img):.2f}")
    print(f"OK QA render: {qa_path.relative_to(ROOT).as_posix()}")


if __name__ == "__main__":
    main()
