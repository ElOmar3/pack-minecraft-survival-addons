#!/usr/bin/env python3
"""
Generador reproducible de Pirotecnia Clandestina (pyro_combat_addon + pyro_combat_rp):
  - Atlas pixel-art 128x128 con sombreado direccional, metalizado, vetas, AO y auto-check std >= 6.0
  - Entidad compartida fcx:pyro_combat_prop (9 variantes 3D: variant 0..8)
  - 4 animaciones (fuse_pulse, mine_blink, mortar_recoil, homing_wiggle)
  - Render controller + entity BP (1.21.0) + entity RP (1.10.0)
  - 12 iconos 16x16 pixel-art nitidos + item_texture.json + 12 items BP (1.21.50) + 12 recetas (1.20.10)
  - 4 particulas emisivas/combate (1.10.0) + 2 texturas de particula (spark, smoke)
  - Traducciones duales UTF-8 sin BOM (es_MX, es_ES, en_US) en BP y RP
  - Panel QA 3D per-texel en docs/qa_audit/pyro_combat_3d_qa.png
"""

from __future__ import annotations

import json
import math
import os
import random
import statistics
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BP = ROOT / "behavior_packs" / "pyro_combat_addon"
RP = ROOT / "resource_packs" / "pyro_combat_rp"
QA_DIR = ROOT / "docs" / "qa_audit"


def ensure_dirs() -> None:
    for d in (
        BP / "entities",
        BP / "items",
        BP / "recipes",
        BP / "texts",
        RP / "animations",
        RP / "entity",
        RP / "models" / "entity",
        RP / "particles",
        RP / "render_controllers",
        RP / "sounds" / "fcx" / "pc",
        RP / "texts",
        RP / "textures" / "entity" / "fcx",
        RP / "textures" / "items",
        RP / "textures" / "particle",
        QA_DIR,
    ):
        d.mkdir(parents=True, exist_ok=True)


def clamp(v: float, lo: int = 0, hi: int = 255) -> int:
    return max(lo, min(hi, int(round(v))))


def shade_color(rgb: tuple[int, int, int], factor: float) -> tuple[int, int, int, int]:
    return (clamp(rgb[0] * factor), clamp(rgb[1] * factor), clamp(rgb[2] * factor), 255)


def write_json(path: Path, data: object) -> None:
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


# =============================================================================
# 1. Atlas 128x128 Pixel-Art con Tiles Verificados (std >= 6.0)
# =============================================================================
# Particionamos el atlas 128x128 en bloques claros de 16x16 (8x8 = 64 tiles posibles)
# para garantizar UVs limpios, cero solapamientos y detalle pixel-art por cada material.

TILES: dict[str, tuple[int, int, int, int]] = {}


def _reg_tile(name: str, col: int, row: int, w: int = 16, h: int = 16) -> tuple[int, int, int, int]:
    rect = (col * 16, row * 16, w, h)
    TILES[name] = rect
    return rect


def _noise_jitter(rng: random.Random, amp: float = 0.08) -> float:
    return 1.0 + rng.uniform(-amp, amp)


def build_atlas() -> tuple[Path, Image.Image]:
    img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    px = img.load()
    rng = random.Random(202612)

    def fill_tile(name: str, col: int, row: int, fn) -> None:
        u0, v0, tw, th = _reg_tile(name, col, row)
        for y in range(th):
            for x in range(tw):
                c = fn(x, y, tw, th)
                px[u0 + x, v0 + y] = c

    # (0,0) Toxic Green Body con vetas y AO bordes (Cara de Diablo)
    def tile_toxic_green(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.72 if edge == 0 else (0.88 if edge == 1 else 1.0)
        stripe = 1.12 if (x + y) % 5 == 0 else 0.94
        base = (48, 168, 56) if (y % 4 != 0) else (32, 128, 42)
        return shade_color(base, ao * stripe * _noise_jitter(rng, 0.07))

    fill_tile("toxic_green", 0, 0, tile_toxic_green)

    # (1,0) Cara de Diablo Frente (verde toxico + ojos rojos/amarillos + colmillos)
    def tile_devil_face(x, y, w, h):
        c = tile_toxic_green(x, y, w, h)
        # Borde oscuro alrededor del rostro
        if x in (1, 14) and 2 <= y <= 13:
            return (18, 52, 22, 255)
        # Cejas furiosas diagonales
        if (y == 3 and x in (3, 4, 11, 12)) or (y == 4 and x in (4, 5, 10, 11)):
            return (22, 18, 22, 255)
        # Ojos brillantes rojo-amarillo
        if y in (5, 6) and x in (3, 4, 5, 10, 11, 12):
            return (255, 220, 48, 255) if (x in (4, 11) and y == 5) else (225, 32, 32, 255)
        # Boca con sonrisa maligna y colmillos blancos
        if y in (10, 11, 12) and 3 <= x <= 12:
            if y == 10 and x in (4, 11):
                return (245, 245, 232, 255)
            if y == 12 and x in (6, 9):
                return (245, 245, 232, 255)
            return (36, 10, 14, 255)
        return c

    fill_tile("devil_face", 1, 0, tile_devil_face)

    # (2,0) Rojo Carmesi Capuchon / Cuerno / Dinamita
    def tile_crimson_wrap(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.68 if edge == 0 else (0.88 if edge == 1 else 1.0)
        highlight = 1.15 if (x < 5 and y < 5) else 1.0
        rib = 0.86 if y % 4 == 0 else 1.04
        return shade_color((196, 36, 34), ao * highlight * rib * _noise_jitter(rng, 0.06))

    fill_tile("crimson_wrap", 2, 0, tile_crimson_wrap)

    # (3,0) Cuerno Oscuro Punta Marfil/Rojo
    def tile_devil_horn(x, y, w, h):
        grad = 0.55 + 0.65 * (1.0 - y / max(1, h - 1))
        ring = 0.80 if y % 3 == 0 else 1.0
        base = (224, 198, 152) if y < 5 else (112, 24, 26)
        return shade_color(base, grad * ring * _noise_jitter(rng, 0.05))

    fill_tile("devil_horn", 3, 0, tile_devil_horn)

    # (4,0) Banda de Hierro Oscuro con Remaches
    def tile_iron_band(x, y, w, h):
        edge = min(y, h - 1 - y)
        ao = 0.68 if edge == 0 else 1.0
        rivet = (x in (2, 7, 12) and y in (3, 12))
        if rivet:
            return (176, 186, 198, 255)
        sheen = 1.18 if (x + y) % 7 == 0 else 0.92
        return shade_color((58, 64, 74), ao * sheen * _noise_jitter(rng, 0.06))

    fill_tile("iron_band", 4, 0, tile_iron_band)

    # (5,0) Mecha Trenzada + Polvora
    def tile_fuse_braid(x, y, w, h):
        twist = ((x + y * 2) % 4)
        base = (198, 168, 116) if twist < 2 else (138, 108, 68)
        edge = 0.72 if min(x, w - 1 - x) == 0 else 1.05
        return shade_color(base, edge * _noise_jitter(rng, 0.06))

    fill_tile("fuse_braid", 5, 0, tile_fuse_braid)

    # (6,0) Chispa / LED Encendido Amarillo-Naranja-Blanco
    def tile_spark_glow(x, y, w, h):
        dx = abs(x - 7.5) / 7.5
        dy = abs(y - 7.5) / 7.5
        d = math.hypot(dx, dy)
        if d < 0.35:
            return (255, 252, 210, 255)
        if d < 0.65:
            return (255, 172, 32, 255)
        return shade_color((216, 52, 18), _noise_jitter(rng, 0.08))

    fill_tile("spark_glow", 6, 0, tile_spark_glow)

    # (7,0) Tigre Atigrado Naranja/Negro (Garra de Tigre)
    def tile_tiger_stripe(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.70 if edge == 0 else 1.0
        # Rayas diagonales negras atigradas
        diag = (x * 2 + y) % 7
        if diag in (0, 1) or (y % 6 == 0 and x % 3 != 0):
            return shade_color((28, 24, 24), ao * _noise_jitter(rng, 0.08))
        return shade_color((236, 128, 22), ao * _noise_jitter(rng, 0.07))

    fill_tile("tiger_stripe", 7, 0, tile_tiger_stripe)

    # (0,1) Acero Oscuro Blindado (Mina, Mortero, Bateria)
    def tile_dark_steel(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.64 if edge == 0 else (0.86 if edge == 1 else 1.0)
        brushed = 1.12 if (x == y or x + 1 == y) else 0.94
        if (x in (2, 13) and y in (2, 13)):
            return (152, 162, 174, 255)
        return shade_color((64, 70, 82), ao * brushed * _noise_jitter(rng, 0.06))

    fill_tile("dark_steel", 0, 1, tile_dark_steel)

    # (1,1) Rojo Oscuro Mina + LED Rojo Central
    def tile_mine_led_top(x, y, w, h):
        dx = abs(x - 7.5)
        dy = abs(y - 7.5)
        d = math.hypot(dx, dy)
        if d < 2.2:
            return (255, 220, 210, 255)
        if d < 4.5:
            return (240, 28, 28, 255)
        if d < 6.2:
            return (110, 20, 24, 255)
        return tile_dark_steel(x, y, w, h)

    fill_tile("mine_led_top", 1, 1, tile_mine_led_top)

    # (2,1) LED Rojo Puro Emisivo (para cubo LED de la mina)
    def tile_led_crimson(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 3.2:
            return (255, 196, 160, 255)
        if d < 6.0:
            return (236, 24, 24, 255)
        return (120, 14, 18, 255)

    fill_tile("led_crimson", 2, 1, tile_led_crimson)

    # (3,1) Franjas de Peligro Negro/Amarillo
    def tile_hazard_stripe(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.72 if edge == 0 else 1.0
        stripe = ((x + y) // 4) % 2 == 0
        base = (242, 186, 24) if stripe else (26, 26, 30)
        return shade_color(base, ao * _noise_jitter(rng, 0.06))

    fill_tile("hazard_stripe", 3, 1, tile_hazard_stripe)

    # (4,1) Napalm Emblem (cilindro rojo con simbolo de llama ambar)
    def tile_napalm_flame(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.68 if edge == 0 else 1.0
        # Llama estilizada centrada
        cx = abs(x - 7.5)
        if 3 <= y <= 13:
            flame_w = 4.2 - max(0, (9 - y)) * 0.45 if y < 9 else 4.2 - (y - 9) * 0.75
            if cx <= flame_w:
                if cx <= flame_w * 0.48 and 6 <= y <= 11:
                    return (255, 242, 130, 255)
                return (255, 142, 20, 255)
        return shade_color((156, 32, 24), ao * _noise_jitter(rng, 0.07))

    fill_tile("napalm_flame", 4, 1, tile_napalm_flame)

    # (5,1) Tanque Ambar Napalm (vidrio con liquido inflamable)
    def tile_amber_tank(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (78, 42, 16, 255)
        wave = 1.15 if (x in (3, 4) or (x + y) % 6 == 0) else 0.92
        return shade_color((238, 128, 22), wave * _noise_jitter(rng, 0.06))

    fill_tile("amber_tank", 5, 1, tile_amber_tank)

    # (6,1) Madera Oscura de Barril Clandestino (duelas verticales)
    def tile_barrel_wood(x, y, w, h):
        stave = 0.72 if x % 4 == 0 else (1.08 if x % 4 == 1 else 0.96)
        grain = 0.90 if (y + x * 3) % 7 == 0 else 1.04
        edge = 0.76 if min(y, h - 1 - y) == 0 else 1.0
        return shade_color((108, 66, 36), stave * grain * edge * _noise_jitter(rng, 0.06))

    fill_tile("barrel_wood", 6, 1, tile_barrel_wood)

    # (7,1) Etiqueta Calavera / TNT del Barril
    def tile_barrel_skull(x, y, w, h):
        if x in (0, 15) or y in (0, 15):
            return (42, 22, 18, 255)
        if y in (1, 14) or x in (1, 14):
            return (192, 34, 30, 255)
        # Calavera blanca en centro sobre fondo negro
        in_head = (4 <= x <= 11 and 3 <= y <= 9) or (5 <= x <= 10 and 10 <= y <= 12)
        if in_head:
            if y in (5, 6) and x in (5, 6, 9, 10):
                return (22, 16, 18, 255)  # ojos
            if y == 8 and x in (7, 8):
                return (22, 16, 18, 255)  # nariz
            if y == 11 and x in (6, 8, 10):
                return (22, 16, 18, 255)  # dientes
            return (236, 232, 218, 255)
        return shade_color((30, 24, 26), _noise_jitter(rng, 0.08))

    fill_tile("barrel_skull", 7, 1, tile_barrel_skull)

    # (0,2) Polvora Granulada Oscura (tapa superior barril / tubos)
    def tile_gunpowder(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.65 if edge == 0 else 1.0
        speck = 1.25 if (x * 7 + y * 13) % 5 == 0 else 0.85
        return shade_color((42, 44, 48), ao * speck * _noise_jitter(rng, 0.10))

    fill_tile("gunpowder", 0, 2, tile_gunpowder)

    # (1,2) Dinamita Roja con Tapon Blanco y Letra D/Banda
    def tile_dynamite_stick(x, y, w, h):
        edge = min(x, w - 1 - x)
        ao = 0.72 if edge == 0 else (1.14 if x == 4 else 1.0)
        if y <= 2 or y >= 13:
            return shade_color((224, 218, 206), ao * _noise_jitter(rng, 0.05))
        if 6 <= y <= 9:
            return shade_color((28, 28, 34), ao * _noise_jitter(rng, 0.06))
        return shade_color((206, 36, 32), ao * _noise_jitter(rng, 0.06))

    fill_tile("dynamite_stick", 1, 2, tile_dynamite_stick)

    # (2,2) Oro Forjado / Bronce Artilleria y Bateria del Caos
    def tile_gold_trim(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.70 if edge == 0 else 1.0
        sheen = 1.20 if (x + y) % 6 in (0, 1) else 0.90
        return shade_color((228, 178, 44), ao * sheen * _noise_jitter(rng, 0.06))

    fill_tile("gold_trim", 2, 2, tile_gold_trim)

    # (3,2) Placa Frontal Calavera Dorada/Carmesi (Bateria del Caos)
    def tile_chaos_skull(x, y, w, h):
        if x in (0, 15) or y in (0, 15):
            return (212, 162, 36, 255)
        if x in (1, 14) or y in (1, 14):
            return (132, 18, 22, 255)
        # Calavera dorada con ojos rojos brillantes
        in_skull = (4 <= x <= 11 and 3 <= y <= 8) or (5 <= x <= 10 and 9 <= y <= 12)
        if in_skull:
            if y in (5, 6) and x in (5, 6, 9, 10):
                return (255, 42, 24, 255)
            if y == 8 and x in (7, 8):
                return (42, 18, 18, 255)
            if y == 11 and x in (6, 8, 10):
                return (42, 18, 18, 255)
            return shade_color((244, 212, 118), _noise_jitter(rng, 0.05))
        return shade_color((28, 16, 22), _noise_jitter(rng, 0.08))

    fill_tile("chaos_skull", 3, 2, tile_chaos_skull)

    # (4,2) Blindaje Negro/Carmesi Bateria del Caos
    def tile_chaos_armor(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (18, 16, 22, 255)
        if edge == 1:
            return (142, 22, 28, 255)
        rivet = (x in (3, 12) and y in (3, 12))
        if rivet:
            return (230, 184, 52, 255)
        diag = 1.12 if (x - y) % 5 == 0 else 0.92
        return shade_color((36, 32, 42), diag * _noise_jitter(rng, 0.07))

    fill_tile("chaos_armor", 4, 2, tile_chaos_armor)

    # (5,2) Tubo Mortero / Boca del Canon (borde acero + interior polvora)
    def tile_tube_mouth(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 4.5:
            return shade_color((18, 18, 22), _noise_jitter(rng, 0.12))
        if d < 6.3:
            return shade_color((216, 168, 44), _noise_jitter(rng, 0.06))
        return shade_color((48, 52, 62), _noise_jitter(rng, 0.06))

    fill_tile("tube_mouth", 5, 2, tile_tube_mouth)

    # (6,2) Obus / Municion de Mortero (cuerpo rojo/bronce con ojiva dorada)
    def tile_mortar_shell(x, y, w, h):
        edge = min(x, w - 1 - x)
        ao = 0.72 if edge == 0 else 1.0
        if y < 5:
            return shade_color((232, 184, 52), ao * _noise_jitter(rng, 0.05))
        if 5 <= y <= 7:
            return shade_color((196, 34, 30), ao * _noise_jitter(rng, 0.05))
        return shade_color((84, 92, 102), ao * _noise_jitter(rng, 0.06))

    fill_tile("mortar_shell", 6, 2, tile_mortar_shell)

    # (7,2) Aleta / Cohete Buscapies (amarillo brillante + borde rojo)
    def tile_rocket_fin(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (168, 24, 24, 255)
        stripe = 1.14 if (x + y) % 4 == 0 else 0.92
        return shade_color((248, 198, 36), stripe * _noise_jitter(rng, 0.06))

    fill_tile("rocket_fin", 7, 2, tile_rocket_fin)

    # --- FASE 2 TILES (Filas 3..5) ---

    # (0,3) Cilindro Plateado con Rejillas y Ranuras Azul Electrico (Flashbang v9)
    def tile_silver_vent(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.68 if edge == 0 else 1.0
        if y in (4, 5, 10, 11) and 3 <= x <= 12:
            return (36, 178, 255, 255) if (x % 3 != 0) else (16, 28, 48, 255)
        brushed = 1.12 if (x + y) % 5 == 0 else 0.94
        return shade_color((178, 188, 202), ao * brushed * _noise_jitter(rng, 0.06))

    fill_tile("silver_vent", 0, 3, tile_silver_vent)

    # (1,3) Anillo / Nucleo Azul Electrico Luminoso (Flashbang v9)
    def tile_electric_blue(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 3.0:
            return (220, 252, 255, 255)
        if d < 5.8:
            return (46, 186, 255, 255)
        return shade_color((22, 72, 152), _noise_jitter(rng, 0.08))

    fill_tile("electric_blue", 1, 3, tile_electric_blue)

    # (2,3) Cristal de Hielo Criogenico (Bomba Criogenica v10)
    def tile_cryo_crystal(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.72 if edge == 0 else 1.0
        facet = 1.20 if (x - y) % 5 in (0, 1) else (0.85 if (x + y) % 6 == 0 else 1.0)
        return shade_color((92, 198, 242), ao * facet * _noise_jitter(rng, 0.07))

    fill_tile("cryo_crystal", 2, 3, tile_cryo_crystal)

    # (3,3) Nucleo Cian Brillante Helado (v10)
    def tile_cryo_core(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (34, 82, 118, 255)
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 3.2:
            return (236, 255, 255, 255)
        if d < 6.0:
            return (64, 242, 255, 255)
        return shade_color((38, 138, 196), _noise_jitter(rng, 0.07))

    fill_tile("cryo_core", 3, 3, tile_cryo_core)

    # (4,3) Casco Amarillo Hidrodinamico con Remaches (Torpedo v11)
    def tile_torpedo_yellow(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.72 if edge == 0 else 1.0
        if y == 7:
            return (96, 76, 24, 255)
        if x in (2, 13) and y in (3, 12):
            return (64, 52, 28, 255)
        return shade_color((242, 196, 34), ao * _noise_jitter(rng, 0.06))

    fill_tile("torpedo_yellow", 4, 3, tile_torpedo_yellow)

    # (5,3) Helice de Bronce Oscuro (Torpedo v11)
    def tile_torpedo_prop(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.65 if edge == 0 else 1.0
        diag = 1.18 if (x + y) % 4 == 0 else 0.88
        return shade_color((178, 126, 44), ao * diag * _noise_jitter(rng, 0.06))

    fill_tile("torpedo_prop", 5, 3, tile_torpedo_prop)

    # (6,3) Paquete C4 Compacto Atado con Cintas (Carga C4 v12)
    def tile_c4_pack(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.66 if edge == 0 else 1.0
        if x in (4, 5, 10, 11) or y in (7, 8):
            return shade_color((30, 32, 36), ao * _noise_jitter(rng, 0.08))
        return shade_color((82, 88, 72), ao * _noise_jitter(rng, 0.08))

    fill_tile("c4_pack", 6, 3, tile_c4_pack)

    # (7,3) Panel Tactico + Cables + LED del C4 (v12)
    def tile_c4_panel(x, y, w, h):
        if x in (0, 15) or y in (0, 15):
            return (26, 28, 34, 255)
        if 2 <= x <= 8 and 3 <= y <= 12:
            # Teclado numerico con botones
            if x % 2 == 1 and y % 2 == 0:
                return (186, 196, 206, 255)
            return (46, 52, 62, 255)
        # Cables rojo, amarillo y cian a la derecha
        if x in (10, 11):
            return (218, 38, 34, 255)
        if x in (12, 13):
            return (242, 198, 36, 255)
        if y in (3, 4) and x >= 11:
            return (46, 232, 112, 255)
        return shade_color((42, 46, 54), _noise_jitter(rng, 0.07))

    fill_tile("c4_panel", 7, 3, tile_c4_panel)

    # (0,4) Cuerpo Tactico Carmesi de Bengala (v13)
    def tile_flare_crimson(x, y, w, h):
        edge = min(x, w - 1 - x)
        ao = 0.70 if edge == 0 else 1.0
        if y in (4, 5, 11):
            return shade_color((240, 236, 224), ao * _noise_jitter(rng, 0.05))
        rib = 0.86 if y % 3 == 0 else 1.04
        return shade_color((184, 24, 48), ao * rib * _noise_jitter(rng, 0.06))

    fill_tile("flare_crimson", 0, 4, tile_flare_crimson)

    # (1,4) Boquilla Laton + Nucleo Magenta de Bengala (v13)
    def tile_flare_nozzle(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 3.4:
            return (255, 86, 210, 255)
        if d < 5.6:
            return (172, 28, 96, 255)
        return shade_color((92, 82, 66), _noise_jitter(rng, 0.08))

    fill_tile("flare_nozzle", 1, 4, tile_flare_nozzle)

    # (2,4) Armazon Hierro Forjado + Vetas de Lava (Torito Infernal v14)
    def tile_infernal_frame(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (20, 14, 18, 255)
        if (x + y * 2) % 7 == 0 and 2 <= x <= 13 and 2 <= y <= 13:
            return (255, 112, 22, 255)
        if edge == 1:
            return (148, 22, 26, 255)
        return shade_color((40, 32, 38), _noise_jitter(rng, 0.08))

    fill_tile("infernal_frame", 2, 4, tile_infernal_frame)

    # (3,4) Cabeza de Toro Infernal con Ojos Ardientes (v14)
    def tile_infernal_face(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (18, 12, 16, 255)
        # Ojos ardientes naranja/blanco
        if y in (5, 6) and x in (3, 4, 5, 10, 11, 12):
            return (255, 238, 120, 255) if (x in (4, 11) and y == 5) else (255, 92, 16, 255)
        # Franja frontal dorada
        if x in (7, 8) and 2 <= y <= 9:
            return (226, 164, 42, 255)
        # Fosas nasales oscuras + argolla dorada abajo
        if y == 11 and x in (5, 10):
            return (18, 10, 12, 255)
        if (y == 13 and 5 <= x <= 10) or (y == 12 and x in (5, 10)):
            return (248, 198, 46, 255)
        return shade_color((118, 22, 24), _noise_jitter(rng, 0.08))

    fill_tile("infernal_face", 3, 4, tile_infernal_face)

    # (4,4) Cuernos Ardientes Naranja/Oro (Torito Infernal v14)
    def tile_infernal_horn(x, y, w, h):
        t = 1.0 - y / max(1, h - 1)
        if t > 0.65:
            return shade_color((255, 226, 86), _noise_jitter(rng, 0.06))
        if t > 0.30:
            return shade_color((255, 118, 22), _noise_jitter(rng, 0.07))
        return shade_color((92, 24, 20), _noise_jitter(rng, 0.07))

    fill_tile("infernal_horn", 4, 4, tile_infernal_horn)

    # (5,4) Blindaje de Obsidiana + Remaches de Oro (Bateria Apocalipsis v15)
    def tile_obsidian_armor(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (14, 10, 22, 255)
        if x in (2, 13) and y in (2, 13):
            return (242, 192, 48, 255)
        vein = 1.28 if (x * 3 + y * 5) % 9 == 0 else 0.92
        return shade_color((42, 28, 66), vein * _noise_jitter(rng, 0.08))

    fill_tile("obsidian_armor", 5, 4, tile_obsidian_armor)

    # (6,4) Placa Frontal "150" en Oro/Carmesi (Bateria Apocalipsis v15)
    def tile_apoc_plate_150(x, y, w, h):
        if x in (0, 15) or y in (0, 15):
            return (242, 192, 48, 255)
        if x in (1, 14) or y in (1, 14):
            return (146, 20, 28, 255)
        # Digitos pixel-art "1 5 0" centrados (y: 4..11)
        digits = [
            "................",
            "................",
            "................",
            "................",
            "..11..5555..000.",
            "...1..5.....0.0.",
            "...1..5555..0.0.",
            "...1.....5..0.0.",
            "...1.....5..0.0.",
            "..111.5555..000.",
            "................",
            "................",
            "................",
            "................",
            "................",
            "................",
        ]
        ch = digits[y][x]
        if ch != ".":
            return (255, 228, 86, 255) if y < 7 else (246, 178, 34, 255)
        return shade_color((28, 18, 42), _noise_jitter(rng, 0.08))

    fill_tile("apoc_plate_150", 6, 4, tile_apoc_plate_150)

    # (7,4) Emblema Calavera Flamigera (Bateria Apocalipsis v15)
    def tile_apoc_flame_skull(x, y, w, h):
        if x in (0, 15) or y in (0, 15):
            return (228, 178, 44, 255)
        # Llamas superiores
        if y <= 4 and ((x + y) % 2 == 0 or 4 <= x <= 11):
            return (255, 118, 22, 255) if y >= 2 else (255, 220, 62, 255)
        in_skull = (4 <= x <= 11 and 5 <= y <= 10) or (5 <= x <= 10 and 11 <= y <= 13)
        if in_skull:
            if y in (7, 8) and x in (5, 6, 9, 10):
                return (255, 42, 20, 255)
            if y == 10 and x in (7, 8):
                return (28, 16, 24, 255)
            if y == 12 and x in (6, 8, 10):
                return (28, 16, 24, 255)
            return (248, 236, 206, 255)
        return shade_color((72, 16, 26), _noise_jitter(rng, 0.08))

    fill_tile("apoc_flame_skull", 7, 4, tile_apoc_flame_skull)

    # (0,5) Tubo Mortero Dorado/Obsidiana (v15)
    def tile_apoc_tube_gold(x, y, w, h):
        edge = min(x, w - 1 - x)
        ao = 0.72 if edge == 0 else 1.0
        if y in (2, 3, 12, 13):
            return shade_color((238, 184, 42), ao * _noise_jitter(rng, 0.06))
        return shade_color((148, 24, 34), ao * _noise_jitter(rng, 0.07))

    fill_tile("apoc_tube_gold", 0, 5, tile_apoc_tube_gold)

    # (1,5) Rueda con Radios de Madera/Acero (Torito Infernal v14)
    def tile_wooden_wheel(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d > 6.8:
            return (36, 38, 44, 255)
        if d > 5.0:
            return shade_color((118, 72, 38), _noise_jitter(rng, 0.06))
        if abs(x - 7.5) < 1.2 or abs(y - 7.5) < 1.2:
            return (164, 174, 186, 255)
        return (44, 32, 26, 255)

    fill_tile("wooden_wheel", 1, 5, tile_wooden_wheel)

    # Auto-verificacion obligatoria: std de luminancia >= 6.0 en cada tile registrado
    for name, (u0, v0, tw, th) in TILES.items():
        lums = []
        for y in range(v0, v0 + th):
            for x in range(u0, u0 + tw):
                r, g, b, _ = px[x, y]
                lums.append(0.299 * r + 0.587 * g + 0.114 * b)
        std = statistics.pstdev(lums)
        if std < 6.0:
            raise ValueError(f"Tile '{name}' tiene textura plana (std={std:.2f} < 6.0)")

    out_path = RP / "textures" / "entity" / "fcx" / "pyro_combat_atlas.png"
    img.save(out_path, optimize=True)
    return out_path, img


# =============================================================================
# 2. Constructor de Cubos con Per-Face UV
# =============================================================================

def uv_rect(tile_name: str, inset: float = 0.0) -> dict[str, list[float]]:
    u0, v0, tw, th = TILES[tile_name]
    return {
        "uv": [round(u0 + inset, 3), round(v0 + inset, 3)],
        "uv_size": [round(tw - 2 * inset, 3), round(th - 2 * inset, 3)],
    }


def make_cube(
    origin: list[float],
    size: list[float],
    faces: str | dict[str, str],
    rotation: list[float] | None = None,
    pivot: list[float] | None = None,
) -> dict:
    if isinstance(faces, str):
        face_map = {k: faces for k in ("north", "south", "east", "west", "up", "down")}
    else:
        default = faces.get("side") or faces.get("north") or next(iter(faces.values()))
        face_map = {
            "north": faces.get("north", default),
            "south": faces.get("south", default),
            "east": faces.get("east", default),
            "west": faces.get("west", default),
            "up": faces.get("up", default),
            "down": faces.get("down", default),
        }
    cube: dict = {
        "origin": [round(float(v), 3) for v in origin],
        "size": [round(float(v), 3) for v in size],
        "uv": {f: uv_rect(t, 0.25) for f, t in face_map.items()},
    }
    if rotation is not None:
        cube["rotation"] = [round(float(v), 3) for v in rotation]
        if pivot is not None:
            cube["pivot"] = [round(float(v), 3) for v in pivot]
        else:
            cube["pivot"] = [
                round(origin[0] + size[0] * 0.5, 3),
                round(origin[1] + size[1] * 0.5, 3),
                round(origin[2] + size[2] * 0.5, 3),
            ]
    return cube


def make_geo(identifier: str, bones: list[dict], bounds: tuple[float, float] = (24.0, 24.0)) -> dict:
    return {
        "description": {
            "identifier": identifier,
            "texture_width": 128,
            "texture_height": 128,
            "visible_bounds_width": bounds[0] / 16.0 + 1.0,
            "visible_bounds_height": bounds[1] / 16.0 + 1.0,
            "visible_bounds_offset": [0.0, 0.5, 0.0],
        },
        "bones": bones,
    }


def build_geometries() -> list[dict]:
    geos: list[dict] = []

    # Variant 0: Cara de Diablo / Hulk
    geos.append(make_geo("geometry.fcx_pc_cara_diablo", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            # Base roja inferior
            make_cube([-3.5, 0.0, -3.5], [7.0, 1.8, 7.0], {"side": "crimson_wrap", "up": "iron_band", "down": "crimson_wrap"}),
            # Cuerpo principal verde toxico con cara de diablo en norte y sur
            make_cube([-3.2, 1.8, -3.2], [6.4, 6.2, 6.4], {
                "north": "devil_face", "south": "devil_face",
                "east": "toxic_green", "west": "toxic_green",
                "up": "crimson_wrap", "down": "crimson_wrap",
            }),
            # Banda central metalica con remaches
            make_cube([-3.45, 2.2, -3.45], [6.9, 1.2, 6.9], "iron_band"),
            # Tapa roja superior
            make_cube([-3.6, 8.0, -3.6], [7.2, 1.6, 7.2], {"side": "crimson_wrap", "up": "gunpowder", "down": "iron_band"}),
            # Cuernos de diablo inclinados
            make_cube([-4.2, 9.2, -1.0], [1.8, 3.2, 1.8], "devil_horn", rotation=[0, 0, -24], pivot=[-3.3, 9.2, 0]),
            make_cube([2.4, 9.2, -1.0], [1.8, 3.2, 1.8], "devil_horn", rotation=[0, 0, 24], pivot=[3.3, 9.2, 0]),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 9.6, 0], "cubes": [
            make_cube([-0.6, 9.5, -0.6], [1.2, 2.6, 1.2], "fuse_braid", rotation=[10, 0, -8], pivot=[0, 9.5, 0]),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0.3, 12.1, -0.4], "cubes": [
            make_cube([-0.8, 11.6, -1.1], [1.6, 1.6, 1.6], "spark_glow"),
        ]},
    ]))

    # Variant 1: Garra de Tigre (Racimo)
    geos.append(make_geo("geometry.fcx_pc_garra_tigre", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            # Capsula central atigrada
            make_cube([-2.6, 0.5, -2.6], [5.2, 8.0, 5.2], {"side": "tiger_stripe", "up": "iron_band", "down": "iron_band"}),
            # Anillos de acero
            make_cube([-2.9, 0.0, -2.9], [5.8, 1.2, 5.8], "iron_band"),
            make_cube([-2.9, 7.6, -2.9], [5.8, 1.2, 5.8], "iron_band"),
            # 4 sub-cargas laterales inclinadas (garras de racimo)
            make_cube([-1.2, 1.8, -4.6], [2.4, 5.2, 2.2], "tiger_stripe", rotation=[-16, 0, 0], pivot=[0, 2.0, -2.6]),
            make_cube([-1.2, 1.8, 2.4], [2.4, 5.2, 2.2], "tiger_stripe", rotation=[16, 0, 0], pivot=[0, 2.0, 2.6]),
            make_cube([-4.6, 1.8, -1.2], [2.2, 5.2, 2.4], "tiger_stripe", rotation=[0, 0, -16], pivot=[-2.6, 2.0, 0]),
            make_cube([2.4, 1.8, -1.2], [2.2, 5.2, 2.4], "tiger_stripe", rotation=[0, 0, 16], pivot=[2.6, 2.0, 0]),
            # Cintas de sujecion sobre las subcargas
            make_cube([-3.6, 3.6, -3.6], [7.2, 1.0, 7.2], "hazard_stripe"),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 8.8, 0], "cubes": [
            make_cube([-0.6, 8.8, -0.6], [1.2, 2.4, 1.2], "fuse_braid", rotation=[-8, 0, 10], pivot=[0, 8.8, 0]),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [-0.3, 11.2, 0.3], "cubes": [
            make_cube([-1.0, 10.7, -0.4], [1.6, 1.6, 1.6], "spark_glow"),
        ]},
    ]))

    # Variant 2: Cebollon Mina de Proximidad
    geos.append(make_geo("geometry.fcx_pc_mina_cebollon", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            # Disco blindado base
            make_cube([-5.5, 0.0, -5.5], [11.0, 2.0, 11.0], {"side": "dark_steel", "up": "hazard_stripe", "down": "dark_steel"}),
            # 4 aletas estabilizadoras radiales
            make_cube([-6.8, 0.0, -1.5], [1.8, 1.4, 3.0], "crimson_wrap"),
            make_cube([5.0, 0.0, -1.5], [1.8, 1.4, 3.0], "crimson_wrap"),
            make_cube([-1.5, 0.0, -6.8], [3.0, 1.4, 1.8], "crimson_wrap"),
            make_cube([-1.5, 0.0, 5.0], [3.0, 1.4, 1.8], "crimson_wrap"),
            # Domo biselado rojo/acero
            make_cube([-4.0, 2.0, -4.0], [8.0, 1.6, 8.0], {"side": "crimson_wrap", "up": "mine_led_top", "down": "dark_steel"}),
            # Collar sensor
            make_cube([-2.0, 3.6, -2.0], [4.0, 0.8, 4.0], "iron_band"),
        ]},
        {"name": "led", "parent": "root", "pivot": [0, 4.4, 0], "cubes": [
            make_cube([-1.2, 4.4, -1.2], [2.4, 1.4, 2.4], "led_crimson"),
        ]},
    ]))

    # Variant 3: Bomba Incendiaria (Napalm)
    geos.append(make_geo("geometry.fcx_pc_bomba_napalm", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            # Base de acero remachada
            make_cube([-3.6, 0.0, -3.6], [7.2, 1.5, 7.2], "dark_steel"),
            # Cilindro incendiario rojo con emblema de llama
            make_cube([-3.3, 1.5, -3.3], [6.6, 7.2, 6.6], {
                "north": "napalm_flame", "south": "napalm_flame",
                "east": "crimson_wrap", "west": "crimson_wrap",
                "up": "dark_steel", "down": "dark_steel",
            }),
            # Tanques laterales de combustible ambar
            make_cube([-4.5, 2.2, -1.4], [1.4, 5.4, 2.8], "amber_tank"),
            make_cube([3.1, 2.2, -1.4], [1.4, 5.4, 2.8], "amber_tank"),
            # Tapa superior blindada + valvula
            make_cube([-3.6, 8.7, -3.6], [7.2, 1.5, 7.2], "dark_steel"),
            make_cube([-1.5, 10.2, -1.5], [3.0, 1.0, 3.0], "gold_trim"),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 11.2, 0], "cubes": [
            # Anilla / mecha superior
            make_cube([-0.6, 11.2, -0.6], [1.2, 2.2, 1.2], "fuse_braid"),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0, 13.4, 0], "cubes": [
            make_cube([-0.9, 13.0, -0.9], [1.8, 1.6, 1.8], "spark_glow"),
        ]},
    ]))

    # Variant 4: Buscapies Perseguidor (cohete horizontal con aletas y cola)
    geos.append(make_geo("geometry.fcx_pc_buscapies", [
        {"name": "root", "pivot": [0, 2.5, 0], "cubes": []},
        {"name": "body", "parent": "root", "pivot": [0, 2.5, 0], "cubes": [
            # Fuselaje peligro amarillo/negro orientado hacia -Z (norte/frente)
            make_cube([-1.8, 1.4, -4.0], [3.6, 3.2, 7.6], {
                "north": "crimson_wrap", "south": "gunpowder",
                "east": "hazard_stripe", "west": "hazard_stripe",
                "up": "crimson_wrap", "down": "dark_steel",
            }),
            # Ojiva roja afilada adelante
            make_cube([-1.2, 1.9, -6.4], [2.4, 2.2, 2.4], "crimson_wrap"),
            make_cube([-0.7, 2.3, -7.8], [1.4, 1.4, 1.4], "gold_trim"),
            # 4 aletas agresivas en delta
            make_cube([-4.2, 2.4, 0.2], [2.6, 0.8, 3.6], "rocket_fin", rotation=[0, -22, 0], pivot=[-1.8, 2.8, 2.0]),
            make_cube([1.6, 2.4, 0.2], [2.6, 0.8, 3.6], "rocket_fin", rotation=[0, 22, 0], pivot=[1.8, 2.8, 2.0]),
            make_cube([-0.4, 4.4, 0.5], [0.8, 2.4, 3.2], "rocket_fin", rotation=[-20, 0, 0], pivot=[0, 4.4, 2.0]),
            # Tobera trasera
            make_cube([-1.4, 1.8, 3.6], [2.8, 2.4, 1.4], "dark_steel"),
        ]},
        {"name": "spark", "parent": "body", "pivot": [0, 3.0, 5.2], "cubes": [
            make_cube([-1.0, 2.0, 4.9], [2.0, 2.0, 2.6], "spark_glow"),
        ]},
    ]))

    # Variant 5: Barril Clandestino de Polvora 3D
    geos.append(make_geo("geometry.fcx_pc_barril_polvora", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            # Cuerpo de duelas de madera oscura
            make_cube([-5.5, 0.0, -5.5], [11.0, 14.0, 11.0], {
                "north": "barrel_wood", "south": "barrel_wood",
                "east": "barrel_wood", "west": "barrel_wood",
                "up": "gunpowder", "down": "barrel_wood",
            }),
            # Panza intermedia ligeramente mas ancha
            make_cube([-6.0, 3.0, -6.0], [12.0, 8.0, 12.0], {
                "north": "barrel_wood", "south": "barrel_wood",
                "east": "barrel_wood", "west": "barrel_wood",
                "up": "barrel_wood", "down": "barrel_wood",
            }),
            # 3 aros de hierro forjado con remaches
            make_cube([-6.2, 1.0, -6.2], [12.4, 1.4, 12.4], "iron_band"),
            make_cube([-6.3, 6.3, -6.3], [12.6, 1.4, 12.6], "iron_band"),
            make_cube([-6.2, 11.6, -6.2], [12.4, 1.4, 12.4], "iron_band"),
            # Etiquetas frontales y traseras con calavera/TNT
            make_cube([-3.5, 3.8, -6.4], [7.0, 6.4, 0.6], "barrel_skull"),
            make_cube([-3.5, 3.8, 5.8], [7.0, 6.4, 0.6], "barrel_skull"),
            # Monticulo de polvora sobresaliendo arriba
            make_cube([-4.2, 13.6, -4.2], [8.4, 1.2, 8.4], "gunpowder"),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 14.8, 0], "cubes": [
            make_cube([-0.8, 14.6, -0.8], [1.6, 3.2, 1.6], "fuse_braid", rotation=[14, 0, -10], pivot=[0, 14.6, 0]),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0.5, 17.8, -0.7], "cubes": [
            make_cube([-0.8, 17.2, -1.6], [2.0, 2.0, 2.0], "spark_glow"),
        ]},
    ]))

    # Variant 6: Manojo de Dinamita Pirotecnica 3D (3 cartuchos atados)
    geos.append(make_geo("geometry.fcx_pc_manojo_dinamita", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            # 3 cartuchos en racimo triangular
            make_cube([-3.2, 0.0, -2.6], [2.8, 10.5, 2.8], "dynamite_stick"),
            make_cube([0.4, 0.0, -2.6], [2.8, 10.5, 2.8], "dynamite_stick"),
            make_cube([-1.4, 0.2, 0.4], [2.8, 10.5, 2.8], "dynamite_stick"),
            # 2 cintas negras reforzadas que atan el manojo
            make_cube([-3.5, 2.2, -2.9], [7.0, 1.4, 6.4], "iron_band"),
            make_cube([-3.5, 7.2, -2.9], [7.0, 1.4, 6.4], "iron_band"),
            # Hebillas de peligro frontales
            make_cube([-1.5, 4.4, -3.1], [3.0, 1.8, 0.6], "hazard_stripe"),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 10.6, -0.4], "cubes": [
            make_cube([-2.0, 10.2, -1.5], [0.8, 2.2, 0.8], "fuse_braid", rotation=[0, 0, 26], pivot=[-1.6, 10.2, -1.1]),
            make_cube([1.2, 10.2, -1.5], [0.8, 2.2, 0.8], "fuse_braid", rotation=[0, 0, -26], pivot=[1.6, 10.2, -1.1]),
            make_cube([-0.4, 10.4, 1.4], [0.8, 2.2, 0.8], "fuse_braid", rotation=[-24, 0, 0], pivot=[0.0, 10.4, 1.8]),
            make_cube([-0.6, 11.8, -0.6], [1.2, 1.8, 1.2], "fuse_braid"),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0, 13.6, 0], "cubes": [
            make_cube([-1.0, 13.2, -1.0], [2.0, 2.0, 2.0], "spark_glow"),
        ]},
    ]))

    # Variant 7: Mortero de Artilleria 3D (tripode reforzado + canon inclinado + municion al costado)
    geos.append(make_geo("geometry.fcx_pc_mortero_artilleria", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            # Placa base pesada de acero
            make_cube([-6.0, 0.0, -5.0], [12.0, 1.6, 10.5], {"side": "dark_steel", "up": "iron_band", "down": "dark_steel"}),
            # 3 patas del tripode reforzado conectando base al yugo
            make_cube([-4.8, 1.4, -4.2], [1.8, 6.2, 1.8], "iron_band", rotation=[-22, 0, 24], pivot=[-3.9, 1.4, -3.3]),
            make_cube([3.0, 1.4, -4.2], [1.8, 6.2, 1.8], "iron_band", rotation=[-22, 0, -24], pivot=[3.9, 1.4, -3.3]),
            make_cube([-0.9, 1.4, 3.2], [1.8, 6.2, 1.8], "iron_band", rotation=[24, 0, 0], pivot=[0.0, 1.4, 4.1]),
            # Yugo de elevacion
            make_cube([-3.2, 5.4, -1.2], [6.4, 2.0, 2.6], "gold_trim"),
            # 2 obuses de repuesto en rack lateral
            make_cube([4.4, 1.6, -2.2], [2.0, 4.8, 2.0], "mortar_shell"),
            make_cube([4.4, 1.6, 0.6], [2.0, 4.8, 2.0], "mortar_shell"),
        ]},
        {"name": "barrel", "parent": "root", "pivot": [0, 6.4, 0.4], "cubes": [
            # Tubo principal inclinado ~30 grados hacia adelante (-Z)
            make_cube([-2.3, 4.0, -1.9], [4.6, 10.4, 4.6], {
                "side": "dark_steel", "up": "tube_mouth", "down": "iron_band",
            }, rotation=[-30, 0, 0], pivot=[0, 6.4, 0.4]),
            # Aro reforzado de boca del canon (con boca hueca arriba)
            make_cube([-2.7, 14.2, -2.3], [5.4, 1.6, 5.4], {
                "side": "gold_trim", "up": "tube_mouth", "down": "dark_steel",
            }, rotation=[-30, 0, 0], pivot=[0, 6.4, 0.4]),
            # Culata reforzada trasera
            make_cube([-2.7, 3.2, -2.3], [5.4, 1.8, 5.4], "crimson_wrap", rotation=[-30, 0, 0], pivot=[0, 6.4, 0.4]),
        ]},
    ]))

    # Variant 8: Bateria del Caos · 50 Bombas 3D (~1.4 x 1.0 bloques: ancho 22 [-11..11], alto 16)
    chaos_cubes = [
        # Tarima blindada inferior con franjas de peligro
        make_cube([-11.0, 0.0, -8.0], [22.0, 2.2, 16.0], {"side": "hazard_stripe", "up": "dark_steel", "down": "dark_steel"}),
        # Caja blindada principal negra/carmesi
        make_cube([-10.4, 2.2, -7.4], [20.8, 9.2, 14.8], {
            "north": "chaos_armor", "south": "chaos_armor",
            "east": "hazard_stripe", "west": "hazard_stripe",
            "up": "dark_steel", "down": "dark_steel",
        }),
        # Marcos dorados laterales y superiores
        make_cube([-10.8, 10.8, -7.8], [21.6, 1.4, 15.6], "gold_trim"),
        # Placa frontal (y trasera) de calavera carmesi/oro pixel-art
        make_cube([-5.0, 3.0, -8.0], [10.0, 7.6, 0.8], "chaos_skull"),
        make_cube([-5.0, 3.0, 7.2], [10.0, 7.6, 0.8], "chaos_skull"),
        # Asas blindadas laterales
        make_cube([-11.6, 5.2, -3.0], [1.2, 2.6, 6.0], "gold_trim"),
        make_cube([10.4, 5.2, -3.0], [1.2, 2.6, 6.0], "gold_trim"),
    ]
    # Tubos de gran calibre inclinados en abanico (5 columnas x 3 filas = 15 bocas visibles)
    for ci, cx in enumerate([-7.2, -3.6, 0.0, 3.6, 7.2]):
        tilt_z = (ci - 2) * 7.0
        for ri, cz in enumerate([-4.0, 0.0, 4.0]):
            tilt_x = (ri - 1) * 6.0
            chaos_cubes.append(
                make_cube(
                    [cx - 1.3, 11.4, cz - 1.3],
                    [2.6, 4.4, 2.6],
                    {"side": "crimson_wrap" if (ci + ri) % 2 == 0 else "dark_steel", "up": "tube_mouth", "down": "dark_steel"},
                    rotation=[tilt_x, 0, tilt_z],
                    pivot=[cx, 11.4, cz],
                )
            )
    geos.append(make_geo("geometry.fcx_pc_bateria_caos", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": chaos_cubes},
        {"name": "fuse", "parent": "root", "pivot": [-9.2, 11.6, -6.2], "cubes": [
            make_cube([-10.2, 11.4, -7.2], [2.0, 1.8, 2.0], "crimson_wrap"),
            make_cube([-9.7, 13.0, -6.7], [1.0, 2.2, 1.0], "fuse_braid"),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [-9.2, 15.2, -6.2], "cubes": [
            make_cube([-10.1, 14.8, -7.1], [1.8, 1.8, 1.8], "spark_glow"),
        ]},
    ], bounds=(24.0, 20.0)))

    # --- FASE 2 VARIANTES 3D (variant 9..15) ---

    # Variant 9: Flashbang Pirotecnica (cilindro plateado + ranuras azul electrico + anilla)
    geos.append(make_geo("geometry.fcx_pc_flashbang", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-3.0, 0.0, -3.0], [6.0, 1.4, 6.0], "dark_steel"),
            make_cube([-2.7, 1.4, -2.7], [5.4, 6.8, 5.4], {"side": "silver_vent", "up": "electric_blue", "down": "dark_steel"}),
            make_cube([-3.1, 2.2, -3.1], [6.2, 1.1, 6.2], "electric_blue"),
            make_cube([-3.1, 6.2, -3.1], [6.2, 1.1, 6.2], "electric_blue"),
            make_cube([-3.0, 8.2, -3.0], [6.0, 1.4, 6.0], "dark_steel"),
            # Palanca lateral tactica (spoon) + anilla
            make_cube([2.7, 2.0, -1.0], [1.1, 6.6, 2.0], "iron_band", rotation=[0, 0, 8], pivot=[3.0, 8.2, 0]),
            make_cube([-1.4, 9.6, -1.4], [2.8, 1.0, 2.8], "gold_trim"),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 10.6, 0], "cubes": [
            make_cube([-0.6, 10.6, -0.6], [1.2, 1.8, 1.2], "fuse_braid"),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0, 12.4, 0], "cubes": [
            make_cube([-0.9, 12.1, -0.9], [1.8, 1.6, 1.8], "electric_blue"),
        ]},
    ]))

    # Variant 10: Bomba Criogenica (capsula cristal hielo + nucleo cian + aletas)
    geos.append(make_geo("geometry.fcx_pc_bomba_criogenica", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-3.6, 0.0, -3.6], [7.2, 1.5, 7.2], "dark_steel"),
            make_cube([-3.0, 1.5, -3.0], [6.0, 7.2, 6.0], {
                "north": "cryo_core", "south": "cryo_core",
                "east": "cryo_crystal", "west": "cryo_crystal",
                "up": "cryo_core", "down": "dark_steel",
            }),
            # Aros metalicos criogenicos
            make_cube([-3.5, 2.2, -3.5], [7.0, 1.1, 7.0], "iron_band"),
            make_cube([-3.5, 6.8, -3.5], [7.0, 1.1, 7.0], "iron_band"),
            # 4 cristales laterales helados inclinados
            make_cube([-4.8, 2.8, -1.2], [1.8, 4.8, 2.4], "cryo_crystal", rotation=[0, 0, -14], pivot=[-3.0, 3.0, 0]),
            make_cube([3.0, 2.8, -1.2], [1.8, 4.8, 2.4], "cryo_crystal", rotation=[0, 0, 14], pivot=[3.0, 3.0, 0]),
            make_cube([-1.2, 2.8, -4.8], [2.4, 4.8, 1.8], "cryo_crystal", rotation=[-14, 0, 0], pivot=[0, 3.0, -3.0]),
            make_cube([-1.2, 2.8, 3.0], [2.4, 4.8, 1.8], "cryo_crystal", rotation=[14, 0, 0], pivot=[0, 3.0, 3.0]),
            # Cupula superior cristalina
            make_cube([-2.4, 8.7, -2.4], [4.8, 1.6, 4.8], "cryo_core"),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 10.3, 0], "cubes": [
            make_cube([-0.6, 10.3, -0.6], [1.2, 2.0, 1.2], "iron_band"),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0, 12.3, 0], "cubes": [
            make_cube([-1.0, 12.0, -1.0], [2.0, 1.8, 2.0], "cryo_core"),
        ]},
    ]))

    # Variant 11: Torpedo Submarino (horizontal hacia -Z, amarillo/rojo/negro + helice trasera)
    geos.append(make_geo("geometry.fcx_pc_torpedo_agua", [
        {"name": "root", "pivot": [0, 3.0, 0], "cubes": []},
        {"name": "body", "parent": "root", "pivot": [0, 3.0, 0], "cubes": [
            # Casco cilindrico principal amarillo
            make_cube([-2.2, 1.0, -4.4], [4.4, 4.0, 8.4], {
                "north": "crimson_wrap", "south": "dark_steel",
                "east": "torpedo_yellow", "west": "torpedo_yellow",
                "up": "torpedo_yellow", "down": "dark_steel",
            }),
            # Banda roja y franja peligro
            make_cube([-2.35, 0.9, -4.4], [4.7, 4.2, 2.0], "crimson_wrap"),
            make_cube([-2.35, 0.9, 1.6], [4.7, 4.2, 1.8], "hazard_stripe"),
            # Ojiva frontal roja + punta acero
            make_cube([-1.6, 1.5, -6.6], [3.2, 3.0, 2.2], "crimson_wrap"),
            make_cube([-1.0, 2.0, -7.8], [2.0, 2.0, 1.2], "dark_steel"),
            # Aletas estabilizadoras cruciformes
            make_cube([-4.6, 2.6, 1.2], [2.4, 0.8, 3.2], "dark_steel"),
            make_cube([2.2, 2.6, 1.2], [2.4, 0.8, 3.2], "dark_steel"),
            make_cube([-0.4, 5.0, 1.4], [0.8, 2.0, 3.0], "crimson_wrap"),
            # Cono de cola
            make_cube([-1.4, 1.6, 4.0], [2.8, 2.8, 1.6], "dark_steel"),
        ]},
        {"name": "propeller", "parent": "body", "pivot": [0, 3.0, 6.2], "cubes": [
            make_cube([-0.6, 2.4, 5.6], [1.2, 1.2, 1.4], "torpedo_prop"),
            make_cube([-2.6, 2.5, 6.1], [5.2, 1.0, 0.7], "torpedo_prop"),
            make_cube([-0.5, 0.4, 6.1], [1.0, 5.2, 0.7], "torpedo_prop"),
        ]},
    ]))

    # Variant 12: Carga C4 de Polvora 3D (paquetes atados + panel teclado/cables + LED parpadeante)
    geos.append(make_geo("geometry.fcx_pc_carga_c4", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            # Base y bloque doble de C4 atado
            make_cube([-4.5, 0.0, -3.5], [9.0, 3.8, 7.0], "c4_pack"),
            # Refuerzos laterales acero
            make_cube([-4.8, 0.2, -3.7], [1.4, 3.6, 7.4], "dark_steel"),
            make_cube([3.4, 0.2, -3.7], [1.4, 3.6, 7.4], "dark_steel"),
            # Cintas negras de sujecion
            make_cube([-2.2, -0.05, -3.7], [1.2, 4.0, 7.4], "iron_band"),
            make_cube([1.0, -0.05, -3.7], [1.2, 4.0, 7.4], "iron_band"),
            # Modulo receptor / teclado + cables encima
            make_cube([-3.0, 3.8, -2.6], [6.0, 1.4, 5.2], {"up": "c4_panel", "side": "dark_steel", "down": "dark_steel"}),
            # Antena receptora corta
            make_cube([2.0, 5.2, 1.4], [0.8, 2.8, 0.8], "iron_band"),
        ]},
        {"name": "led", "parent": "root", "pivot": [1.6, 5.4, -1.6], "cubes": [
            make_cube([1.0, 5.2, -2.2], [1.4, 1.0, 1.4], "led_crimson"),
        ]},
    ]))

    # Variant 13: Bengala de Bombardeo 3D (tubo carmesi con aletas + boquilla humo magenta)
    geos.append(make_geo("geometry.fcx_pc_bengala_bombardeo", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            # Base pesada con franja peligro
            make_cube([-3.5, 0.0, -3.5], [7.0, 1.4, 7.0], {"side": "hazard_stripe", "up": "dark_steel", "down": "dark_steel"}),
            # 4 aletas estabilizadoras inferiores
            make_cube([-4.8, 0.0, -0.7], [1.8, 4.0, 1.4], "dark_steel", rotation=[0, 0, -18], pivot=[-3.0, 0.5, 0]),
            make_cube([3.0, 0.0, -0.7], [1.8, 4.0, 1.4], "dark_steel", rotation=[0, 0, 18], pivot=[3.0, 0.5, 0]),
            make_cube([-0.7, 0.0, -4.8], [1.4, 4.0, 1.8], "dark_steel", rotation=[-18, 0, 0], pivot=[0, 0.5, -3.0]),
            make_cube([-0.7, 0.0, 3.0], [1.4, 4.0, 1.8], "dark_steel", rotation=[18, 0, 0], pivot=[0, 0.5, 3.0]),
            # Tubo carmesi tactico
            make_cube([-2.0, 1.4, -2.0], [4.0, 8.8, 4.0], {"side": "flare_crimson", "up": "flare_nozzle", "down": "dark_steel"}),
            # Clip visor lateral
            make_cube([-2.6, 4.5, -1.0], [0.8, 3.4, 2.0], "gold_trim"),
            # Boquilla superior ensanchada
            make_cube([-2.4, 10.0, -2.4], [4.8, 1.6, 4.8], {"side": "dark_steel", "up": "flare_nozzle", "down": "dark_steel"}),
        ]},
        {"name": "flare_head", "parent": "root", "pivot": [0, 11.6, 0], "cubes": [
            make_cube([-1.2, 11.6, -1.2], [2.4, 1.8, 2.4], "flare_nozzle"),
        ]},
        {"name": "spark", "parent": "flare_head", "pivot": [0, 13.6, 0], "cubes": [
            make_cube([-1.4, 13.2, -1.4], [2.8, 2.4, 2.8], "flare_nozzle"),
        ]},
    ]))

    # Variant 14: Torito Infernal 3D (armazon negro/carmesi, cabeza de toro + cuernos fuego, 2 barriles laterales, ruedas)
    geos.append(make_geo("geometry.fcx_pc_torito_infernal", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": []},
        {"name": "body", "parent": "root", "pivot": [0, 4.0, 0], "cubes": [
            # Chasis blindado oscuro con vetas de lava
            make_cube([-4.8, 3.2, -6.5], [9.6, 5.8, 13.0], {"side": "infernal_frame", "up": "infernal_frame", "down": "dark_steel"}),
            # Lomo carmesi con remates dorados
            make_cube([-4.0, 9.0, -5.5], [8.0, 2.2, 11.0], {"side": "crimson_wrap", "up": "hazard_stripe", "down": "infernal_frame"}),
            # 4 ruedas con radios
            make_cube([-6.4, 0.0, -5.5], [1.6, 4.2, 4.2], "wooden_wheel"),
            make_cube([4.8, 0.0, -5.5], [1.6, 4.2, 4.2], "wooden_wheel"),
            make_cube([-6.4, 0.0, 1.8], [1.6, 4.2, 4.2], "wooden_wheel"),
            make_cube([4.8, 0.0, 1.8], [1.6, 4.2, 4.2], "wooden_wheel"),
            # Ejes de hierro
            make_cube([-5.8, 1.5, -4.0], [11.6, 1.2, 1.2], "iron_band"),
            make_cube([-5.8, 1.5, 3.3], [11.6, 1.2, 1.2], "iron_band"),
            # 2 Barriles laterales de polvora atados con calavera
            make_cube([-9.2, 4.2, -3.5], [4.4, 5.2, 7.6], {"side": "barrel_wood", "east": "barrel_skull", "west": "barrel_skull", "north": "gunpowder", "south": "gunpowder"}),
            make_cube([4.8, 4.2, -3.5], [4.4, 5.2, 7.6], {"side": "barrel_wood", "east": "barrel_skull", "west": "barrel_skull", "north": "gunpowder", "south": "gunpowder"}),
            make_cube([-9.5, 6.2, -3.7], [5.0, 1.0, 8.0], "iron_band"),
            make_cube([4.5, 6.2, -3.7], [5.0, 1.0, 8.0], "iron_band"),
            # Arco pirotecnico trasero en el lomo
            make_cube([-3.8, 11.2, 1.2], [7.6, 3.0, 2.0], "crimson_wrap", rotation=[18, 0, 0], pivot=[0, 11.2, 2.2]),
            make_cube([-0.8, 11.0, 5.8], [1.6, 2.2, 2.6], "fuse_braid", rotation=[24, 0, 0], pivot=[0, 11.0, 6.0]),
        ]},
        {"name": "head", "parent": "body", "pivot": [0, 7.2, -6.2], "cubes": [
            # Cabeza de toro infernal mirando hacia -Z
            make_cube([-3.8, 4.6, -11.0], [7.6, 6.2, 4.8], {
                "north": "infernal_face", "south": "infernal_frame",
                "east": "crimson_wrap", "west": "crimson_wrap",
                "up": "infernal_frame", "down": "dark_steel",
            }),
            # Hocico fino + argolla dorada frontal sin tapar ojos
            make_cube([-2.2, 4.3, -12.0], [4.4, 1.8, 1.2], "gold_trim"),
            # Cuernos ardientes curvados agresivamente hacia adelante (-Z) y arriba
            make_cube([-6.2, 9.4, -10.2], [2.6, 2.2, 2.2], "infernal_horn", rotation=[0, 0, -18], pivot=[-3.8, 9.8, -9.0]),
            make_cube([3.6, 9.4, -10.2], [2.6, 2.2, 2.2], "infernal_horn", rotation=[0, 0, 18], pivot=[3.8, 9.8, -9.0]),
            make_cube([-7.4, 10.6, -10.8], [1.8, 4.4, 1.8], "infernal_horn", rotation=[42, 0, -18], pivot=[-6.5, 10.6, -9.9]),
            make_cube([5.6, 10.6, -10.8], [1.8, 4.4, 1.8], "infernal_horn", rotation=[42, 0, 18], pivot=[6.5, 10.6, -9.9]),
        ]},
        {"name": "spark", "parent": "body", "pivot": [0, 13.4, 8.2], "cubes": [
            make_cube([-1.2, 12.2, 7.2], [2.4, 2.4, 2.4], "spark_glow"),
        ]},
    ], bounds=(24.0, 22.0)))

    # Variant 15: Bateria Apocalipsis · 150 Bombas 3D (~1.85 x 1.25 bloques: ancho 29.6 [-14.8..14.8], alto ~20)
    apoc_cubes = [
        # Tarima blindada inferior de obsidiana y oro
        make_cube([-14.8, 0.0, -10.4], [29.6, 2.6, 20.8], {"side": "hazard_stripe", "up": "obsidian_armor", "down": "dark_steel"}),
        # Bunker principal obsidiana/oro
        make_cube([-13.8, 2.6, -9.4], [27.6, 10.2, 18.8], {
            "north": "obsidian_armor", "south": "obsidian_armor",
            "east": "chaos_armor", "west": "chaos_armor",
            "up": "obsidian_armor", "down": "dark_steel",
        }),
        # Pilares esquineros dorados
        make_cube([-14.4, 2.2, -10.0], [2.4, 11.4, 2.4], "gold_trim"),
        make_cube([12.0, 2.2, -10.0], [2.4, 11.4, 2.4], "gold_trim"),
        make_cube([-14.4, 2.2, 7.6], [2.4, 11.4, 2.4], "gold_trim"),
        make_cube([12.0, 2.2, 7.6], [2.4, 11.4, 2.4], "gold_trim"),
        # Corona perimetral dorada
        make_cube([-14.4, 12.4, -10.0], [28.8, 1.4, 20.0], "gold_trim"),
        # Placa frontal "150" + dos calaveras flamigeras; trasera con consola y calaveras (sin texto invertido)
        make_cube([-3.8, 4.0, -10.2], [7.6, 7.2, 1.0], "apoc_plate_150"),
        make_cube([-10.6, 4.4, -10.0], [5.8, 6.4, 0.9], "apoc_flame_skull"),
        make_cube([4.8, 4.4, -10.0], [5.8, 6.4, 0.9], "apoc_flame_skull"),
        make_cube([-3.8, 4.0, 9.2], [7.6, 7.2, 1.0], "c4_panel"),
        make_cube([-10.6, 4.4, 9.1], [5.8, 6.4, 0.9], "apoc_flame_skull"),
        make_cube([4.8, 4.4, 9.1], [5.8, 6.4, 0.9], "apoc_flame_skull"),
    ]
    # 3 bloques de morteros inclinados en abanico (Izquierdo, Central, Derecho = 18 tubos de gran calibre)
    for bank_idx, (bx, tilt_z) in enumerate([(-8.8, -14.0), (0.0, 0.0), (8.8, 14.0)]):
        for lx in (-2.4, 0.4):
            for lz in (-4.8, -1.2, 2.4):
                tilt_x = lz * 2.2
                apoc_cubes.append(
                    make_cube(
                        [bx + lx - 0.1, 13.6, lz - 0.1],
                        [2.4, 6.2, 2.4],
                        {"side": "apoc_tube_gold" if (bank_idx == 1 or abs(lx) < 1.0) else "obsidian_armor", "up": "tube_mouth", "down": "dark_steel"},
                        rotation=[tilt_x, 0, tilt_z],
                        pivot=[bx + 0.1, 13.6, 0.0],
                    )
                )
    geos.append(make_geo("geometry.fcx_pc_bateria_apocalipsis_150", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": apoc_cubes},
        # Doble mecha izquierda y derecha
        {"name": "fuse", "parent": "root", "pivot": [0, 13.6, -8.4], "cubes": [
            make_cube([-12.6, 13.6, -9.2], [1.6, 1.8, 1.6], "crimson_wrap"),
            make_cube([-12.2, 15.2, -8.8], [0.9, 2.4, 0.9], "fuse_braid", rotation=[0, 0, -10], pivot=[-11.8, 15.2, -8.4]),
            make_cube([11.0, 13.6, -9.2], [1.6, 1.8, 1.6], "crimson_wrap"),
            make_cube([11.3, 15.2, -8.8], [0.9, 2.4, 0.9], "fuse_braid", rotation=[0, 0, 10], pivot=[11.8, 15.2, -8.4]),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0, 17.6, -8.4], "cubes": [
            make_cube([-12.8, 17.0, -9.4], [2.0, 2.0, 2.0], "spark_glow"),
            make_cube([10.8, 17.0, -9.4], [2.0, 2.0, 2.0], "spark_glow"),
        ]},
    ], bounds=(32.0, 24.0)))

    # Validar UVs estrictos contra 128x128
    for g in geos:
        gid = g["description"]["identifier"]
        for b in g["bones"]:
            for c in b.get("cubes", []):
                for fname, fv in c["uv"].items():
                    u, v = fv["uv"]
                    uw, vh = fv["uv_size"]
                    if u < 0 or v < 0 or u + uw > 128 or v + vh > 128:
                        raise ValueError(f"UV fuera de rango en {gid}.{fname}: [{u},{v}]+({uw},{vh})")

    write_json(RP / "models" / "entity" / "fcx_pyro_combat_prop.geo.json", {
        "format_version": "1.12.0",
        "minecraft:geometry": geos,
    })
    return geos


# =============================================================================
# 3. Animaciones, Render Controller y Entity BP/RP
# =============================================================================

def build_animations_and_entity() -> None:
    anims = {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_pyro_combat.fuse_pulse": {
                "loop": True,
                "bones": {
                    "root": {
                        "scale": [
                            "1.0 + math.max(0.0, math.sin(query.life_time * 1260.0)) * 0.06",
                            "1.0 - math.max(0.0, math.sin(query.life_time * 1260.0)) * 0.05",
                            "1.0 + math.max(0.0, math.sin(query.life_time * 1260.0)) * 0.06",
                        ]
                    },
                    "fuse": {
                        "rotation": [
                            "math.sin(query.life_time * 1080.0) * 6.0",
                            0.0,
                            "math.cos(query.life_time * 960.0) * 6.0",
                        ]
                    },
                    "spark": {
                        "rotation": [0.0, "query.life_time * 720.0", 0.0],
                        "scale": "0.85 + math.sin(query.life_time * 1800.0) * 0.40",
                    },
                },
            },
            "animation.fcx_pyro_combat.mine_blink": {
                "loop": True,
                "bones": {
                    "led": {
                        "scale": "query.mark_variant == 2 ? (1.05 + math.sin(query.life_time * 2400.0) * 0.45) : (0.85 + math.max(0.0, math.sin(query.life_time * 420.0)) * 0.35)",
                        "position": [0.0, "math.max(0.0, math.sin(query.life_time * 420.0)) * 0.25", 0.0],
                    }
                },
            },
            "animation.fcx_pyro_combat.mortar_recoil": {
                "loop": True,
                "bones": {
                    "barrel": {
                        "position": [0.0, "-math.abs(math.sin(query.life_time * 900.0)) * 1.1", "math.abs(math.sin(query.life_time * 900.0)) * 0.7"],
                        "rotation": ["math.abs(math.sin(query.life_time * 900.0)) * 8.0", 0.0, 0.0],
                    }
                },
            },
            "animation.fcx_pyro_combat.homing_wiggle": {
                "loop": True,
                "bones": {
                    "body": {
                        "rotation": [
                            "math.sin(query.life_time * 1440.0) * 6.0",
                            "math.sin(query.life_time * 1080.0) * 18.0",
                            "math.cos(query.life_time * 1260.0) * 14.0",
                        ],
                        "position": [
                            "math.sin(query.life_time * 1080.0) * 0.45",
                            "math.abs(math.sin(query.life_time * 1440.0)) * 0.35",
                            0.0,
                        ],
                    },
                    "spark": {
                        "scale": "0.95 + math.sin(query.life_time * 1800.0) * 0.35",
                    },
                },
            },
            "animation.fcx_pyro_combat.c4_blink": {
                "loop": True,
                "bones": {
                    "led": {
                        "scale": "query.mark_variant == 2 ? (1.1 + math.sin(query.life_time * 2520.0) * 0.48) : (0.88 + math.max(0.0, math.sin(query.life_time * 540.0)) * 0.35)",
                        "position": [0.0, "math.max(0.0, math.sin(query.life_time * 540.0)) * 0.18", 0.0],
                    }
                },
            },
            "animation.fcx_pyro_combat.torpedo_propeller": {
                "loop": True,
                "bones": {
                    "propeller": {
                        "rotation": [0.0, 0.0, "query.life_time * 1440.0"],
                    },
                    "body": {
                        "rotation": [0.0, 0.0, "math.sin(query.life_time * 720.0) * 4.0"],
                    },
                },
            },
            "animation.fcx_pyro_combat.torito_infernal_charge": {
                "loop": True,
                "bones": {
                    "body": {
                        "position": [
                            "math.sin(query.life_time * 960.0) * 0.35",
                            "math.abs(math.sin(query.life_time * 1260.0)) * 0.85",
                            0.0,
                        ],
                        "rotation": [
                            "-math.abs(math.sin(query.life_time * 1260.0)) * 4.5",
                            "math.sin(query.life_time * 960.0) * 7.0",
                            0.0,
                        ],
                    },
                    "head": {
                        "rotation": [
                            "12.0 + math.sin(query.life_time * 1260.0) * 14.0",
                            "math.sin(query.life_time * 840.0) * 10.0",
                            0.0,
                        ],
                    },
                    "spark": {
                        "rotation": [0.0, "query.life_time * 900.0", 0.0],
                        "scale": "1.0 + math.sin(query.life_time * 2160.0) * 0.42",
                    },
                },
            },
            "animation.fcx_pyro_combat.flare_vibrate": {
                "loop": True,
                "bones": {
                    "root": {
                        "rotation": [
                            "math.sin(query.life_time * 1620.0) * 2.5",
                            0.0,
                            "math.cos(query.life_time * 1440.0) * 2.5",
                        ],
                    },
                    "spark": {
                        "rotation": [0.0, "query.life_time * 1080.0", 0.0],
                        "scale": "0.95 + math.sin(query.life_time * 1980.0) * 0.45",
                    },
                },
            },
        },
    }
    write_json(RP / "animations" / "fcx_pyro_combat.animation.json", anims)

    rc = {
        "format_version": "1.8.0",
        "render_controllers": {
            "controller.render.fcx_pyro_combat_prop": {
                "arrays": {
                    "geometries": {
                        "Array.geos": [
                            "Geometry.cara_diablo",
                            "Geometry.garra_tigre",
                            "Geometry.mina_cebollon",
                            "Geometry.bomba_napalm",
                            "Geometry.buscapies",
                            "Geometry.barril_polvora",
                            "Geometry.manojo_dinamita",
                            "Geometry.mortero_artilleria",
                            "Geometry.bateria_caos",
                            "Geometry.flashbang",
                            "Geometry.bomba_criogenica",
                            "Geometry.torpedo_agua",
                            "Geometry.carga_c4",
                            "Geometry.bengala_bombardeo",
                            "Geometry.torito_infernal",
                            "Geometry.bateria_apocalipsis",
                        ]
                    }
                },
                "geometry": "Array.geos[query.variant]",
                "materials": [{"*": "Material.default"}],
                "textures": ["Texture.default"],
            }
        },
    }
    write_json(RP / "render_controllers" / "fcx_pyro_combat_prop.render_controllers.json", rc)

    client_entity = {
        "format_version": "1.10.0",
        "minecraft:client_entity": {
            "description": {
                "identifier": "fcx:pyro_combat_prop",
                "materials": {"default": "entity_alphatest"},
                "textures": {"default": "textures/entity/fcx/pyro_combat_atlas"},
                "geometry": {
                    "cara_diablo": "geometry.fcx_pc_cara_diablo",
                    "garra_tigre": "geometry.fcx_pc_garra_tigre",
                    "mina_cebollon": "geometry.fcx_pc_mina_cebollon",
                    "bomba_napalm": "geometry.fcx_pc_bomba_napalm",
                    "buscapies": "geometry.fcx_pc_buscapies",
                    "barril_polvora": "geometry.fcx_pc_barril_polvora",
                    "manojo_dinamita": "geometry.fcx_pc_manojo_dinamita",
                    "mortero_artilleria": "geometry.fcx_pc_mortero_artilleria",
                    "bateria_caos": "geometry.fcx_pc_bateria_caos",
                    "flashbang": "geometry.fcx_pc_flashbang",
                    "bomba_criogenica": "geometry.fcx_pc_bomba_criogenica",
                    "torpedo_agua": "geometry.fcx_pc_torpedo_agua",
                    "carga_c4": "geometry.fcx_pc_carga_c4",
                    "bengala_bombardeo": "geometry.fcx_pc_bengala_bombardeo",
                    "torito_infernal": "geometry.fcx_pc_torito_infernal",
                    "bateria_apocalipsis": "geometry.fcx_pc_bateria_apocalipsis_150",
                },
                "animations": {
                    "fuse_pulse": "animation.fcx_pyro_combat.fuse_pulse",
                    "mine_blink": "animation.fcx_pyro_combat.mine_blink",
                    "mortar_recoil": "animation.fcx_pyro_combat.mortar_recoil",
                    "homing_wiggle": "animation.fcx_pyro_combat.homing_wiggle",
                    "c4_blink": "animation.fcx_pyro_combat.c4_blink",
                    "torpedo_propeller": "animation.fcx_pyro_combat.torpedo_propeller",
                    "torito_infernal_charge": "animation.fcx_pyro_combat.torito_infernal_charge",
                    "flare_vibrate": "animation.fcx_pyro_combat.flare_vibrate",
                },
                "scripts": {
                    "animate": [
                        {"fuse_pulse": "query.mark_variant == 1 && query.variant != 2 && query.variant != 4 && query.variant != 7 && query.variant != 11 && query.variant != 12 && query.variant != 13"},
                        {"mine_blink": "query.variant == 2"},
                        {"mortar_recoil": "query.mark_variant == 3 && (query.variant == 7 || query.variant == 8 || query.variant == 15)"},
                        {"homing_wiggle": "query.variant == 4"},
                        {"torpedo_propeller": "query.variant == 11"},
                        {"c4_blink": "query.variant == 12"},
                        {"flare_vibrate": "query.variant == 13"},
                        {"torito_infernal_charge": "query.variant == 14 && query.mark_variant == 3"},
                    ]
                },
                "render_controllers": ["controller.render.fcx_pyro_combat_prop"],
            }
        },
    }
    write_json(RP / "entity" / "fcx_pyro_combat_prop.entity.json", client_entity)

    # Behavior Pack entity (1.21.0)
    collision_sizes = [
        (0.45, 0.72),  # 0 cara_diablo
        (0.45, 0.70),  # 1 garra_tigre
        (0.65, 0.35),  # 2 mina_cebollon
        (0.50, 0.75),  # 3 bomba_napalm
        (0.45, 0.45),  # 4 buscapies
        (0.80, 0.95),  # 5 barril_polvora
        (0.50, 0.75),  # 6 manojo_dinamita
        (0.85, 0.95),  # 7 mortero_artilleria
        (1.35, 1.00),  # 8 bateria_caos
        (0.40, 0.65),  # 9 flashbang
        (0.48, 0.75),  # 10 bomba_criogenica
        (0.55, 0.42),  # 11 torpedo_agua
        (0.55, 0.45),  # 12 carga_c4
        (0.45, 0.78),  # 13 bengala_bombardeo
        (1.15, 1.15),  # 14 torito_infernal
        (1.80, 1.25),  # 15 bateria_apocalipsis
    ]
    comp_groups: dict = {
        "fcx:state_idle": {"minecraft:mark_variant": {"value": 0}},
        "fcx:state_lit": {"minecraft:mark_variant": {"value": 1}},
        "fcx:state_alarm": {"minecraft:mark_variant": {"value": 2}},
        "fcx:state_fire": {"minecraft:mark_variant": {"value": 3}},
        "fcx:mode_thrown": {
            "minecraft:physics": {"has_gravity": true_val(), "has_collision": true_val()},
            "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
        },
        "fcx:mode_static": {
            "minecraft:physics": {"has_gravity": true_val(), "has_collision": true_val()},
            "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
        },
        "fcx:mode_projectile": {
            "minecraft:physics": {"has_gravity": False, "has_collision": False},
            "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
        },
        "fcx:persistent_on": {
            "minecraft:persistent": {}
        },
    }
    events: dict = {
        "fcx:state_idle": {"remove": {"component_groups": ["fcx:state_lit", "fcx:state_alarm", "fcx:state_fire"]}, "add": {"component_groups": ["fcx:state_idle"]}},
        "fcx:state_lit": {"remove": {"component_groups": ["fcx:state_idle", "fcx:state_alarm", "fcx:state_fire"]}, "add": {"component_groups": ["fcx:state_lit"]}},
        "fcx:state_alarm": {"remove": {"component_groups": ["fcx:state_idle", "fcx:state_lit", "fcx:state_fire"]}, "add": {"component_groups": ["fcx:state_alarm"]}},
        "fcx:state_fire": {"remove": {"component_groups": ["fcx:state_idle", "fcx:state_lit", "fcx:state_alarm"]}, "add": {"component_groups": ["fcx:state_fire"]}},
        "fcx:mode_thrown": {"remove": {"component_groups": ["fcx:mode_static", "fcx:mode_projectile"]}, "add": {"component_groups": ["fcx:mode_thrown"]}},
        "fcx:mode_static": {"remove": {"component_groups": ["fcx:mode_thrown", "fcx:mode_projectile"]}, "add": {"component_groups": ["fcx:mode_static"]}},
        "fcx:mode_projectile": {"remove": {"component_groups": ["fcx:mode_thrown", "fcx:mode_static"]}, "add": {"component_groups": ["fcx:mode_projectile"]}},
        "fcx:make_persistent": {"add": {"component_groups": ["fcx:persistent_on"]}},
    }
    var_names = [f"fcx:var_{i}" for i in range(16)]
    for i, (cw, ch) in enumerate(collision_sizes):
        vn = f"fcx:var_{i}"
        comp_groups[vn] = {
            "minecraft:variant": {"value": i},
            "minecraft:collision_box": {"width": cw, "height": ch},
        }
        others = [x for x in var_names if x != vn]
        add_list = [vn] + (["fcx:persistent_on"] if i in (2, 5, 12) else [])
        events[f"fcx:set_var_{i}"] = {
            "remove": {"component_groups": others},
            "add": {"component_groups": add_list},
        }

    bp_entity = {
        "format_version": "1.21.0",
        "minecraft:entity": {
            "description": {
                "identifier": "fcx:pyro_combat_prop",
                "is_spawnable": False,
                "is_summonable": True,
                "is_experimental": False,
            },
            "component_groups": comp_groups,
            "components": {
                "minecraft:type_family": {"family": ["inanimate", "fcx_pyro_prop"]},
                "minecraft:collision_box": {"width": 0.45, "height": 0.70},
                "minecraft:health": {"value": 9999, "max": 9999},
                "minecraft:damage_sensor": {
                    "triggers": [
                        {"cause": "all", "deals_damage": "no"}
                    ]
                },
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
    write_json(BP / "entities" / "fcx_pyro_combat_prop.json", bp_entity)


def true_val() -> bool:
    return True


# =============================================================================
# 4. 12 Iconos 16x16 Pixel-Art Nitidos + Items BP + Recetas
# =============================================================================

ITEM_SPECS = [
    ("cara_diablo", "Cara de Diablo / Hulk", "Cara de Diablo / Hulk", "Devil Face / Hulk Firecracker", 8, False, False),
    ("garra_tigre", "Garra de Tigre · Racimo", "Garra de Tigre · Racimo", "Tiger Claw Cluster Bomb", 8, False, False),
    ("bomba_napalm", "Bomba Incendiaria (Napalm)", "Bomba Incendiaria (Napalm)", "Incendiary Napalm Bomb", 8, False, False),
    ("mina_cebollon", "Cebollón Mina de Proximidad", "Cebollón Mina de Proximidad", "Proximity Landmine", 8, False, False),
    ("bazuca_cohete", "Bazuca Calibre 70", "Bazuca Calibre 70", "70mm Rocket Bazooka", 1, True, True),
    ("trabuco_chispas", "Trabuco de Metralla", "Trabuco de Metralla", "Shrapnel Blunderbuss", 1, True, False),
    ("vela_belica", "Vela Romana Bélica · 6 Tiros", "Vela Romana Bélica · 6 Tiros", "War Roman Candle · 6 Shots", 4, True, False),
    ("buscapies_cazador", "Buscapiés Perseguidor", "Buscapiés Perseguidor", "Homing Chaser Rocket", 8, False, False),
    ("barril_polvora", "Barril Clandestino de Pólvora 3D", "Barril Clandestino de Pólvora 3D", "Clandestine Gunpowder Barrel 3D", 8, False, False),
    ("manojo_dinamita", "Manojo de Dinamita Pirotécnica 3D", "Manojo de Dinamita Pirotécnica 3D", "Pyro Dynamite Bundle 3D", 8, False, False),
    ("mortero_artilleria", "Mortero de Artillería 3D", "Mortero de Artillería 3D", "Artillery Mortar 3D", 4, False, False),
    ("bateria_caos_50", "Batería del Caos · 50 Bombas 3D", "Batería del Caos · 50 Bombas 3D", "Chaos Battery · 50 Bombs 3D", 1, False, True),
    # --- FASE 2 (10 nuevos items) ---
    ("bomba_cegadora", "Flashbang Pirotécnica", "Flashbang Pirotécnica", "Pyro Flashbang", 16, False, False),
    ("granada_criogenica", "Bomba Criogénica", "Bomba Criogénica", "Cryogenic Frost Bomb", 8, False, False),
    ("bomba_impulso", "Bomba de Impulso", "Bomba de Impulso", "Shockwave Impulse Bomb", 16, False, False),
    ("torpedo_agua", "Torpedo Submarino", "Torpedo Submarino", "Submarine Torpedo", 8, False, False),
    ("carga_c4_polvora", "Carga C4 de Pólvora 3D", "Carga C4 de Pólvora 3D", "Gunpowder C4 Charge 3D", 8, False, False),
    ("detonador_remoto", "Detonador Remoto", "Detonador Remoto", "Remote C4 Detonator", 1, True, True),
    ("taladro_tunel", "Cohete Taladro Perforador", "Cohete Taladro Perforador", "Tunnel Piercer Drill Rocket", 8, True, False),
    ("torito_infernal", "Torito Infernal 3D", "Torito Infernal 3D", "Infernal Fire Bull 3D", 2, False, True),
    ("lluvia_cohetes", "Bengala de Bombardeo Aéreo", "Bengala de Bombardeo Aéreo", "Airstrike Signal Flare", 4, True, False),
    ("bateria_apocalipsis_150", "Batería Apocalipsis · 150 Bombas 3D", "Batería Apocalipsis · 150 Bombas 3D", "Apocalypse Battery · 150 Bombs 3D", 1, False, True),
]


def _draw_icon(name: str) -> Image.Image:
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    px = im.load()

    O = (20, 16, 22, 255)      # contorno oscuro
    R1 = (224, 38, 34, 255)    # rojo vivo
    R2 = (148, 20, 24, 255)    # rojo sombra
    G1 = (58, 198, 66, 255)    # verde toxico
    G2 = (32, 128, 42, 255)    # verde sombra
    Y1 = (252, 212, 52, 255)   # amarillo oro
    Y2 = (212, 146, 28, 255)   # ambar
    S1 = (164, 174, 186, 255)  # acero claro
    S2 = (82, 90, 102, 255)    # acero oscuro
    S3 = (42, 46, 56, 255)     # hierro negro
    W1 = (246, 244, 232, 255)  # blanco hueso
    B1 = (142, 86, 46, 255)    # madera clara
    B2 = (92, 52, 26, 255)     # madera oscura
    SP = (255, 246, 170, 255)  # chispa

    def box(x0, y0, x1, y1, fill):
        d.rectangle([x0, y0, x1, y1], fill=fill)

    if name == "cara_diablo":
        # Cuernos + cabeza petardo verde toxico con ojos rojos
        box(3, 1, 5, 3, R1); box(10, 1, 12, 3, R1)
        px[3, 1] = W1; px[12, 1] = W1
        box(3, 3, 12, 14, O)
        box(4, 4, 11, 13, G1)
        box(4, 11, 11, 13, R1)
        box(9, 4, 11, 10, G2)
        px[5, 6] = R1; px[6, 6] = Y1; px[9, 6] = Y1; px[10, 6] = R1
        box(5, 9, 10, 10, O); px[6, 9] = W1; px[9, 9] = W1
        px[8, 2] = B1; px[8, 1] = SP; px[9, 0] = Y1

    elif name == "garra_tigre":
        # Capsula naranja atigrada + 2 garras laterales + chispa
        box(5, 3, 10, 14, O); box(6, 4, 9, 13, Y2)
        px[6, 5] = O; px[7, 6] = O; px[8, 8] = O; px[6, 10] = O
        box(2, 6, 4, 12, O); box(3, 7, 3, 11, Y1)
        box(11, 6, 13, 12, O); box(12, 7, 12, 11, Y1)
        box(5, 4, 10, 4, S2); box(5, 12, 10, 12, S2)
        px[7, 2] = B1; px[8, 1] = SP; px[9, 1] = R1

    elif name == "bomba_napalm":
        # Cilindro incendiario rojo + centro ambar con llama
        box(4, 3, 11, 14, O)
        box(5, 4, 10, 13, R1)
        box(9, 4, 10, 13, R2)
        box(5, 4, 10, 5, S1); box(5, 12, 10, 13, S2)
        box(6, 6, 9, 11, Y2); box(7, 7, 8, 10, SP)
        box(7, 1, 9, 3, Y1); px[8, 2] = O

    elif name == "mina_cebollon":
        # Disco achatado con aletas y LED rojo brillante arriba
        box(2, 8, 13, 13, O)
        box(3, 9, 12, 12, S2)
        box(3, 9, 12, 9, S1)
        box(1, 10, 2, 12, R2); box(13, 10, 14, 12, R2)
        box(5, 6, 10, 8, O); box(6, 7, 9, 8, R2)
        box(7, 4, 8, 6, R1); px[7, 4] = SP

    elif name == "bazuca_cohete":
        # Lanzacohetes diagonal verde/acero con ojiva roja saliendo (2 pasadas)
        for i in range(10):
            x, y = 2 + i, 13 - i
            box(x - 1, y - 1, x + 2, y + 1, O)
        box(5, 10, 8, 14, O)
        box(10, 2, 14, 6, O)
        for i in range(10):
            x, y = 2 + i, 13 - i
            c = G1 if i % 3 == 0 else S1
            box(x, y - 1, x + 1, y, c)
        box(6, 11, 7, 13, S2)
        box(11, 3, 13, 5, R1); px[13, 2] = SP; px[12, 3] = Y1

    elif name == "trabuco_chispas":
        # Trabuco pirata de boca ancha con madera y laton + chispas (2 pasadas)
        box(1, 10, 5, 13, O)
        for i in range(7):
            x, y = 4 + i, 10 - i
            box(x - 1, y - 1, x + 2, y + 1, O)
        box(10, 2, 14, 6, O)
        box(2, 11, 4, 12, B1)
        for i in range(7):
            x, y = 4 + i, 10 - i
            box(x, y, x + 1, y, S1 if i < 5 else Y1)
        box(11, 3, 13, 5, Y1)
        px[14, 1] = SP; px[15, 3] = Y1; px[13, 0] = R1

    elif name == "vela_belica":
        # Tubo diagonal rayado rojo/amarillo/blanco disparando bola (2 pasadas)
        for i in range(9):
            x, y = 2 + i, 13 - i
            box(x - 1, y - 1, x + 1, y + 1, O)
        for i in range(9):
            x, y = 2 + i, 13 - i
            c = R1 if i % 3 == 0 else (Y1 if i % 3 == 1 else W1)
            box(x, y, x + 1, y, c)
        px[12, 3] = R1; px[13, 2] = Y1; px[14, 1] = SP; px[12, 1] = SP

    elif name == "buscapies_cazador":
        # Cohete cazador inclinado con aletas amarillas y estela (2 pasadas)
        for i in range(7):
            x, y = 5 + i, 9 - i
            box(x - 1, y - 1, x + 1, y + 1, O)
        box(4, 8, 7, 11, O); box(8, 4, 11, 7, O)
        for i in range(7):
            x, y = 5 + i, 9 - i
            box(x, y, x + 1, y, R1 if i < 4 else Y1)
        box(5, 9, 6, 10, Y1); box(9, 5, 10, 6, Y1)
        px[12, 2] = SP; px[3, 12] = R1; px[2, 13] = Y1; px[4, 13] = SP

    elif name == "barril_polvora":
        # Barril madera oscura + 2 aros hierro + etiqueta roja/calavera
        box(2, 2, 13, 14, O)
        box(3, 3, 12, 13, B1)
        for x in (5, 8, 11):
            d.line([(x, 3), (x, 13)], fill=B2)
        box(3, 4, 12, 5, S1); box(3, 11, 12, 12, S1)
        box(5, 6, 10, 10, R2); box(6, 7, 9, 9, W1); px[7, 8] = O
        px[8, 1] = B1; px[9, 0] = SP

    elif name == "manojo_dinamita":
        # 3 cartuchos rojos + cintas negras + mecha
        box(2, 4, 13, 14, O)
        box(3, 5, 5, 13, R1); box(6, 4, 9, 14, R1); box(10, 5, 12, 13, R2)
        box(3, 5, 12, 5, W1); box(3, 7, 12, 8, S3); box(3, 11, 12, 12, S3)
        px[7, 3] = B1; px[8, 2] = B1; px[9, 1] = SP; px[10, 1] = Y1

    elif name == "mortero_artilleria":
        # Tripode acero + canon oscuro inclinado + boca dorada (2 pasadas)
        box(2, 12, 13, 14, O)
        box(4, 9, 6, 12, O); box(9, 9, 11, 12, O)
        for i in range(7):
            x, y = 5 + i, 10 - i
            box(x - 1, y - 1, x + 2, y + 1, O)
        box(3, 13, 12, 13, S1)
        box(4, 10, 5, 12, S1); box(10, 10, 11, 12, S1)
        for i in range(7):
            x, y = 5 + i, 10 - i
            box(x, y, x + 1, y, S1 if i < 5 else Y1)
        px[12, 2] = R1; px[13, 1] = SP

    elif name == "bateria_caos_50":
        # Caja blindada negra/carmesi/oro con tubos arriba y calavera al frente
        box(1, 5, 14, 14, O)
        box(2, 6, 13, 13, S3)
        box(2, 6, 13, 6, Y1); box(2, 13, 13, 13, Y2)
        # Tubos dorados y carmesi arriba
        for tx in (3, 6, 9, 12):
            box(tx, 2, tx + 1, 5, O)
            px[tx, 3] = R1 if tx in (3, 9) else S1
            px[tx, 2] = Y1
        # Calavera oro/rojo al centro
        box(6, 8, 9, 11, Y1); px[6, 9] = R1; px[9, 9] = R1
        px[14, 3] = SP; px[13, 1] = SP

    elif name == "bomba_cegadora":
        # Flashbang plateada con anillos azul electrico y destello superior
        C_E1 = (46, 198, 255, 255)
        C_E2 = (22, 92, 188, 255)
        box(4, 3, 11, 14, O)
        box(5, 4, 10, 13, S1)
        box(9, 4, 10, 13, S2)
        box(5, 6, 10, 7, C_E1); box(5, 10, 10, 11, C_E1)
        box(11, 4, 12, 10, S2)
        box(6, 1, 9, 3, O); box(7, 2, 8, 3, C_E2)
        px[3, 1] = SP; px[13, 2] = C_E1; px[2, 5] = C_E1

    elif name == "granada_criogenica":
        # Capsula cristalina azul hielo con nucleo cian brillante y picos
        I1 = (118, 224, 255, 255)
        I2 = (38, 136, 206, 255)
        box(4, 3, 11, 14, O)
        box(5, 4, 10, 13, I2)
        box(2, 6, 4, 11, O); px[3, 7] = I1; px[3, 9] = I1
        box(11, 6, 13, 11, O); px[12, 7] = I1; px[12, 9] = I1
        box(6, 6, 9, 11, I1); box(7, 7, 8, 10, W1)
        box(5, 4, 10, 5, S1); box(5, 12, 10, 13, S2)
        px[7, 1] = I1; px[8, 2] = W1; px[6, 2] = SP

    elif name == "bomba_impulso":
        # Esfera de onda de choque azul/cian con anillos concetricos
        B_CY = (58, 232, 255, 255)
        B_BL = (28, 96, 208, 255)
        box(3, 4, 12, 13, O)
        box(4, 5, 11, 12, B_BL)
        box(4, 8, 11, 9, S1)
        box(6, 6, 9, 10, B_CY); box(7, 7, 8, 9, W1)
        px[1, 8] = B_CY; px[14, 8] = B_CY; px[7, 1] = B_CY; px[8, 14] = B_CY
        px[2, 3] = SP; px[13, 3] = SP

    elif name == "torpedo_agua":
        # Torpedo amarillo/rojo diagonal grueso con aletas y helice de bronce (2 pasadas)
        for i in range(8):
            x, y = 4 + i, 11 - i
            box(x - 2, y - 2, x + 2, y + 2, O)
        box(1, 10, 5, 14, O)
        for i in range(8):
            x, y = 4 + i, 11 - i
            c = R1 if i >= 6 else (Y2 if i <= 1 else Y1)
            box(x - 1, y - 1, x + 1, y + 1, c)
        px[12, 3] = SP; px[11, 4] = R1
        # Helice trasera de bronce + burbujas
        box(2, 11, 4, 13, Y2); px[2, 11] = S1; px[4, 13] = S1; px[1, 14] = (64, 220, 255, 255)

    elif name == "carga_c4_polvora":
        # Bloque C4 verde oliva/gris atado con teclado, antena y LED rojo
        OL = (96, 108, 78, 255)
        box(2, 5, 13, 14, O)
        box(3, 6, 12, 13, OL)
        box(5, 6, 6, 13, S3); box(9, 6, 10, 13, S3)
        box(4, 8, 11, 11, O); box(5, 9, 8, 10, S1)
        px[10, 9] = R1; px[10, 10] = SP
        d.line([(11, 5), (11, 2)], fill=S2)
        px[11, 1] = R1

    elif name == "detonador_remoto":
        # Control remoto tactico negro con antena dorada, botones y boton rojo central
        box(4, 5, 11, 15, O)
        box(5, 6, 10, 14, S2)
        box(6, 7, 9, 10, O); box(7, 8, 8, 9, R1)
        px[6, 12] = G1; px[9, 12] = Y1
        box(5, 2, 6, 5, O); px[5, 2] = Y1; px[5, 3] = S1; px[5, 4] = S1
        px[3, 1] = R1; px[7, 1] = R1; px[5, 0] = SP

    elif name == "taladro_tunel":
        # Cohete perforador con punta taladro espiral gris/oro y propulsor (2 pasadas)
        for i in range(9):
            x, y = 2 + i, 13 - i
            box(x - 1, y - 1, x + 2, y + 1, O)
        for i in range(9):
            x, y = 2 + i, 13 - i
            if i >= 6:
                c = S1 if i % 2 == 0 else Y1
            else:
                c = R1 if i % 2 == 0 else S2
            box(x, y, x + 1, y, c)
        px[12, 2] = W1; px[13, 1] = S1; px[1, 13] = SP; px[2, 14] = Y1

    elif name == "torito_infernal":
        # Silueta de torito carmesi con cuernos dorados/fuego y chispas
        O_FL = (255, 118, 20, 255)
        box(3, 6, 12, 13, O)
        box(4, 7, 11, 12, R2)
        box(4, 9, 11, 11, R1)
        px[5, 8] = O_FL; px[10, 8] = O_FL; px[7, 10] = Y1; px[8, 10] = Y1
        # Cuernos llameantes laterales
        box(1, 3, 4, 6, O_FL); box(11, 3, 14, 6, O_FL)
        px[1, 2] = Y1; px[14, 2] = Y1; px[2, 4] = SP; px[13, 4] = SP
        # Ruedas abajo
        box(4, 13, 6, 15, O); box(9, 13, 11, 15, O)
        px[5, 14] = S1; px[10, 14] = S1

    elif name == "lluvia_cohetes":
        # Bengala tactica carmesi lanzando flecha/columna de senal magenta
        M1 = (255, 68, 212, 255)
        box(5, 7, 10, 14, O); box(6, 8, 9, 13, R1); box(6, 10, 9, 11, W1)
        box(4, 12, 5, 14, S2); box(10, 12, 11, 14, S2)
        d.line([(7, 6), (7, 1)], fill=M1); d.line([(8, 6), (8, 1)], fill=SP)
        px[6, 3] = M1; px[9, 4] = M1; px[7, 0] = W1

    elif name == "bateria_apocalipsis_150":
        # Bunker obsidiana y oro con 3 bancos de morteros y placa dorada
        OB1 = (68, 38, 112, 255)
        OB2 = (36, 22, 62, 255)
        box(0, 6, 15, 15, O)
        box(1, 7, 14, 14, OB2)
        box(2, 8, 13, 13, OB1)
        box(1, 7, 14, 7, Y1); box(1, 14, 14, 14, Y1)
        # 3 bloques de tubos en abanico
        for bx in (2, 7, 12):
            box(bx, 2, bx + 1, 6, O)
            px[bx, 3] = R1; px[bx + 1, 3] = Y1
            px[bx, 2] = SP
        # Placa central oro 150
        box(6, 9, 9, 12, Y1); px[7, 10] = R1; px[8, 10] = R1; px[14, 1] = SP

    out = RP / "textures" / "items" / f"fcx_{name}.png"
    im.save(out, optimize=True)
    return im


def build_items_and_recipes() -> dict[str, Image.Image]:
    icons: dict[str, Image.Image] = {}
    tex_data: dict = {}

    for key, name_mx, name_es, name_en, stack, hand, glint in ITEM_SPECS:
        icons[f"fcx_{key}"] = _draw_icon(key)
        tex_data[f"fcx_{key}"] = {"textures": [f"textures/items/fcx_{key}"]}
        comps: dict = {
            "minecraft:icon": f"fcx_{key}",
            "minecraft:display_name": {"value": name_mx},
            "minecraft:max_stack_size": stack,
            "minecraft:hand_equipped": hand,
        }
        if glint:
            comps["minecraft:glint"] = True
        write_json(BP / "items" / f"fcx_{key}.json", {
            "format_version": "1.21.50",
            "minecraft:item": {
                "description": {
                    "identifier": f"fcx:{key}",
                    "menu_category": {"category": "equipment" if stack == 1 else "items"},
                },
                "components": comps,
            },
        })

    write_json(RP / "textures" / "item_texture.json", {
        "resource_pack_name": "pyro_combat_rp",
        "texture_name": "atlas.items",
        "texture_data": tex_data,
    })

    # 12 recetas crafteables (format_version 1.20.10 con unlock)
    recipes = [
        ("fcx_cara_diablo", ["PGP", "GTG", "PGP"], {"P": "minecraft:paper", "G": "minecraft:gunpowder", "T": "minecraft:tnt"}, "minecraft:gunpowder", 2),
        ("fcx_garra_tigre", [" G ", "GTG", "CGC"], {"G": "minecraft:gunpowder", "T": "minecraft:tnt", "C": "minecraft:fire_charge"}, "minecraft:fire_charge", 2),
        ("fcx_bomba_napalm", ["IGI", "CTC", "BGB"], {"I": "minecraft:iron_ingot", "G": "minecraft:gunpowder", "C": "minecraft:fire_charge", "T": "minecraft:tnt", "B": "minecraft:blaze_powder"}, "minecraft:fire_charge", 2),
        ("fcx_mina_cebollon", ["IRI", "GTG", "III"], {"I": "minecraft:iron_ingot", "R": "minecraft:redstone", "G": "minecraft:gunpowder", "T": "minecraft:tnt"}, "minecraft:redstone", 2),
        ("fcx_bazuca_cohete", ["IIG", "RCI", "I B"], {"I": "minecraft:iron_ingot", "G": "minecraft:gunpowder", "R": "minecraft:redstone", "C": "minecraft:fire_charge", "B": "minecraft:coal_block"}, "minecraft:fire_charge", 1),
        ("fcx_trabuco_chispas", ["II ", "IGC", "  B"], {"I": "minecraft:iron_ingot", "G": "minecraft:gunpowder", "C": "minecraft:fire_charge", "B": "minecraft:coal_block"}, "minecraft:iron_ingot", 1),
        ("fcx_vela_belica", [" C ", "PGP", "RTR"], {"C": "minecraft:fire_charge", "P": "minecraft:paper", "G": "minecraft:gunpowder", "R": "minecraft:redstone", "T": "minecraft:tnt"}, "minecraft:fire_charge", 1),
        ("fcx_buscapies_cazador", [" R ", "PGP", "GCG"], {"R": "minecraft:redstone", "P": "minecraft:paper", "G": "minecraft:gunpowder", "C": "minecraft:fire_charge"}, "minecraft:redstone", 2),
        ("fcx_barril_polvora", ["BTB", "GTG", "BIB"], {"B": "minecraft:coal_block", "T": "minecraft:tnt", "G": "minecraft:gunpowder", "I": "minecraft:iron_ingot"}, "minecraft:tnt", 1),
        ("fcx_manojo_dinamita", ["TTT", "RGR", "TTT"], {"T": "minecraft:tnt", "R": "minecraft:redstone", "G": "minecraft:gunpowder"}, "minecraft:tnt", 2),
        ("fcx_mortero_artilleria", ["I I", "ICI", "BTB"], {"I": "minecraft:iron_ingot", "C": "minecraft:fire_charge", "B": "minecraft:coal_block", "T": "minecraft:tnt"}, "minecraft:tnt", 1),
        ("fcx_bateria_caos_50", ["CTC", "DND", "BTB"], {"C": "minecraft:fire_charge", "T": "minecraft:tnt", "D": "minecraft:diamond", "N": "minecraft:nether_star", "B": "minecraft:coal_block"}, "minecraft:nether_star", 1),
        # --- FASE 2 RECETAS ---
        ("fcx_bomba_cegadora", [" G ", "IQI", " R "], {"G": "minecraft:gunpowder", "I": "minecraft:iron_ingot", "Q": "minecraft:glowstone_dust", "R": "minecraft:redstone"}, "minecraft:glowstone_dust", 2),
        ("fcx_granada_criogenica", ["ICI", "GTG", " S "], {"I": "minecraft:iron_ingot", "C": "minecraft:packed_ice", "G": "minecraft:gunpowder", "T": "minecraft:tnt", "S": "minecraft:snowball"}, "minecraft:packed_ice", 2),
        ("fcx_bomba_impulso", ["IRI", "FGF", " P "], {"I": "minecraft:iron_ingot", "R": "minecraft:redstone", "F": "minecraft:feather", "G": "minecraft:gunpowder", "P": "minecraft:paper"}, "minecraft:gunpowder", 2),
        ("fcx_torpedo_agua", ["IGI", "CTC", " P "], {"I": "minecraft:iron_ingot", "G": "minecraft:gunpowder", "C": "minecraft:copper_ingot", "T": "minecraft:tnt", "P": "minecraft:prismarine_shard"}, "minecraft:tnt", 2),
        ("fcx_carga_c4_polvora", ["RIR", "TTT", "GCG"], {"R": "minecraft:redstone", "I": "minecraft:iron_ingot", "T": "minecraft:tnt", "G": "minecraft:gunpowder", "C": "minecraft:coal_block"}, "minecraft:tnt", 2),
        ("fcx_detonador_remoto", [" T ", "IRI", "IGI"], {"T": "minecraft:redstone_torch", "I": "minecraft:iron_ingot", "R": "minecraft:redstone", "G": "minecraft:gold_ingot"}, "minecraft:redstone", 1),
        ("fcx_taladro_tunel", ["III", "GTG", " C "], {"I": "minecraft:iron_ingot", "G": "minecraft:gunpowder", "T": "minecraft:tnt", "C": "minecraft:fire_charge"}, "minecraft:tnt", 2),
        ("fcx_torito_infernal", ["CGC", "BTB", "IGI"], {"C": "minecraft:fire_charge", "G": "minecraft:gunpowder", "B": "minecraft:blaze_powder", "T": "minecraft:tnt", "I": "minecraft:iron_ingot"}, "minecraft:blaze_powder", 1),
        ("fcx_lluvia_cohetes", ["RCR", "TTT", "IGI"], {"R": "minecraft:redstone", "C": "minecraft:fire_charge", "T": "minecraft:tnt", "I": "minecraft:iron_ingot", "G": "minecraft:gunpowder"}, "minecraft:fire_charge", 1),
        ("fcx_bateria_apocalipsis_150", ["CTC", "DND", "ONO"], {"C": "minecraft:fire_charge", "T": "minecraft:tnt", "D": "minecraft:diamond", "N": "minecraft:nether_star", "O": "minecraft:obsidian"}, "minecraft:nether_star", 1),
    ]
    for rname, pattern, key_map, unlock_item, count in recipes:
        item_id = f"fcx:{rname[4:]}"
        write_json(BP / "recipes" / f"{rname}.json", {
            "format_version": "1.20.10",
            "minecraft:recipe_shaped": {
                "description": {"identifier": f"fcx:{rname}_recipe"},
                "tags": ["crafting_table"],
                "pattern": pattern,
                "key": {k: {"item": v} for k, v in key_map.items()},
                "unlock": [{"item": unlock_item}],
                "result": {"item": item_id, "count": count},
            },
        })

    return icons


# =============================================================================
# 5. 4 Particulas Emisivas (1.10.0) + Texturas Spark & Smoke
# =============================================================================

def build_particles() -> None:
    # Textura fcx_pc_spark.png (16x16 estrella radial blanca pura para tinting RGB)
    spark = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    spx = spark.load()
    for y in range(16):
        for x in range(16):
            dx = abs(x - 7.5)
            dy = abs(y - 7.5)
            d = math.hypot(dx, dy)
            cross = max(0.0, 1.0 - min(dx, dy) / 2.2) * max(0.0, 1.0 - d / 7.8)
            glow = max(0.0, 1.0 - d / 6.8) ** 1.7
            a = clamp(max(glow, cross * 0.9) * 255)
            if a > 0:
                spx[x, y] = (255, 255, 255, a)
    spark.save(RP / "textures" / "particle" / "fcx_pc_spark.png", optimize=True)

    # Textura fcx_pc_smoke.png (16x16 nube suave densa)
    smoke = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    mpx = smoke.load()
    rng = random.Random(991)
    for y in range(16):
        for x in range(16):
            d = math.hypot(x - 7.5, y - 7.5)
            if d < 7.5:
                fade = (1.0 - (d / 7.5) ** 1.6)
                v = clamp(210 + rng.randint(-28, 28))
                mpx[x, y] = (v, v, v, clamp(fade * 235))
    smoke.save(RP / "textures" / "particle" / "fcx_pc_smoke.png", optimize=True)

    init_rgb = (
        "variable.has_rgb = (variable.r + variable.g + variable.b) > 0.001;"
        "variable.cr = variable.has_rgb ? variable.r : {dr};"
        "variable.cg = variable.has_rgb ? variable.g : {dg};"
        "variable.cb = variable.has_rgb ? variable.b : {db};"
    )

    # 1. fcx:pc_blast_flash (2.6 bloques, 0.25s, particles_add)
    write_json(RP / "particles" / "fcx_pc_blast_flash.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_blast_flash",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="1.0", dg="0.58", db="0.16")},
                "minecraft:emitter_rate_instant": {"num_particles": 3},
                "minecraft:emitter_lifetime_once": {"active_time": 0.08},
                "minecraft:emitter_shape_point": {"offset": [0, 0, 0]},
                "minecraft:particle_lifetime_expression": {"max_lifetime": 0.25},
                "minecraft:particle_initial_speed": 0.0,
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "2.6 * (0.45 + 0.70 * (v.particle_age / v.particle_lifetime))",
                        "2.6 * (0.45 + 0.70 * (v.particle_age / v.particle_lifetime))",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "math.min(1.0, variable.cr + 0.65 * (1.0 - v.particle_age / v.particle_lifetime))",
                        "math.min(1.0, variable.cg + 0.65 * (1.0 - v.particle_age / v.particle_lifetime))",
                        "math.min(1.0, variable.cb + 0.65 * (1.0 - v.particle_age / v.particle_lifetime))",
                        "math.pow(1.0 - v.particle_age / v.particle_lifetime, 1.3)",
                    ]
                },
            },
        },
    })

    # 2. fcx:pc_shrapnel_spark (chispas veloces de metralla ardiente)
    write_json(RP / "particles" / "fcx_pc_shrapnel_spark.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_shrapnel_spark",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="1.0", dg="0.72", db="0.22")},
                "minecraft:emitter_rate_instant": {"num_particles": 10},
                "minecraft:emitter_lifetime_once": {"active_time": 0.08},
                "minecraft:emitter_shape_sphere": {"radius": 0.25, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.45, 0.95)"},
                "minecraft:particle_initial_speed": "math.random(5.5, 11.5)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, -14.0, 0], "linear_drag_coefficient": 1.8},
                "minecraft:particle_motion_collision": {"coefficient_of_restitution": 0.45, "collision_drag": 1.5, "collision_radius": 0.08},
                "minecraft:particle_appearance_billboard": {
                    "size": ["0.26 * (1.0 - 0.5 * (v.particle_age / v.particle_lifetime))", "0.26 * (1.0 - 0.5 * (v.particle_age / v.particle_lifetime))"],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": ["variable.cr", "variable.cg * (1.0 - 0.45 * (v.particle_age / v.particle_lifetime))", "variable.cb", "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.5)"]
                },
            },
        },
    })

    # 3. fcx:pc_thick_smoke (columna de humo negro/gris denso que sube)
    write_json(RP / "particles" / "fcx_pc_thick_smoke.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_thick_smoke",
                "basic_render_parameters": {"material": "particles_blend", "texture": "textures/particle/fcx_pc_smoke"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.18", dg="0.18", db="0.20")},
                "minecraft:emitter_rate_instant": {"num_particles": 7},
                "minecraft:emitter_lifetime_once": {"active_time": 0.1},
                "minecraft:emitter_shape_sphere": {"radius": 0.65, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(1.8, 3.0)"},
                "minecraft:particle_initial_speed": "math.random(0.8, 2.2)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, 1.65, 0], "linear_drag_coefficient": 1.7},
                "minecraft:particle_appearance_billboard": {
                    "size": ["0.65 + (v.particle_age / v.particle_lifetime) * 1.45", "0.65 + (v.particle_age / v.particle_lifetime) * 1.45"],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": ["variable.cr", "variable.cg", "variable.cb", "math.clamp((1.0 - (v.particle_age / v.particle_lifetime)) * 0.85, 0.0, 0.85)"]
                },
            },
        },
    })

    # 4. fcx:pc_fire_rain (brasas y gotas incendiarias cayendo lentamente)
    write_json(RP / "particles" / "fcx_pc_fire_rain.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_fire_rain",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="1.0", dg="0.38", db="0.08")},
                "minecraft:emitter_rate_instant": {"num_particles": 8},
                "minecraft:emitter_lifetime_once": {"active_time": 0.1},
                "minecraft:emitter_shape_sphere": {"radius": 0.9, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(1.2, 2.2)"},
                "minecraft:particle_initial_speed": "math.random(0.9, 2.6)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, -2.6, 0], "linear_drag_coefficient": 1.3},
                "minecraft:particle_appearance_billboard": {
                    "size": ["0.34 * (1.0 - 0.35 * (v.particle_age / v.particle_lifetime))", "0.34 * (1.0 - 0.35 * (v.particle_age / v.particle_lifetime))"],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": ["variable.cr", "variable.cg * (0.95 - 0.4 * (v.particle_age / v.particle_lifetime))", "variable.cb", "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.6)"]
                },
            },
        },
    })

    # 5. fcx:pc_cryo_shards (cristales de hielo cian/blanco explosivos con brillo helado)
    write_json(RP / "particles" / "fcx_pc_cryo_shards.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_cryo_shards",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.36", dg="0.92", db="1.0")},
                "minecraft:emitter_rate_instant": {"num_particles": 18},
                "minecraft:emitter_lifetime_once": {"active_time": 0.08},
                "minecraft:emitter_shape_sphere": {"radius": 0.35, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.65, 1.25)"},
                "minecraft:particle_initial_speed": "math.random(4.5, 9.5)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, -10.0, 0], "linear_drag_coefficient": 1.6},
                "minecraft:particle_motion_collision": {"coefficient_of_restitution": 0.52, "collision_drag": 1.2, "collision_radius": 0.08},
                "minecraft:particle_appearance_billboard": {
                    "size": ["0.34 * (1.0 - 0.4 * (v.particle_age / v.particle_lifetime))", "0.34 * (1.0 - 0.4 * (v.particle_age / v.particle_lifetime))"],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "math.min(1.0, variable.cr + 0.35 * (1.0 - v.particle_age / v.particle_lifetime))",
                        "math.min(1.0, variable.cg + 0.15 * (1.0 - v.particle_age / v.particle_lifetime))",
                        "variable.cb",
                        "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.4)",
                    ]
                },
            },
        },
    })

    # 6. fcx:pc_shockwave_ring (anillo expansivo radial veloz para Bomba de Impulso y Flashbang)
    write_json(RP / "particles" / "fcx_pc_shockwave_ring.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_shockwave_ring",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.45", dg="0.92", db="1.0")},
                "minecraft:emitter_rate_instant": {"num_particles": 32},
                "minecraft:emitter_lifetime_once": {"active_time": 0.06},
                "minecraft:emitter_shape_disc": {"radius": 0.45, "plane_normal": "y", "surface_only": True, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.38, 0.55)"},
                "minecraft:particle_initial_speed": "math.random(8.5, 11.5)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, 0.15, 0], "linear_drag_coefficient": 2.4},
                "minecraft:particle_appearance_billboard": {
                    "size": ["0.28 + (v.particle_age / v.particle_lifetime) * 0.28", "0.28 + (v.particle_age / v.particle_lifetime) * 0.28"],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": ["variable.cr", "variable.cg", "variable.cb", "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.3)"]
                },
            },
        },
    })

    # 7. fcx:pc_signal_flare (columna alta y densa de humo carmesi/magenta subiendo 18+ bloques)
    write_json(RP / "particles" / "fcx_pc_signal_flare.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_signal_flare",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="1.0", dg="0.18", db="0.62")},
                "minecraft:emitter_rate_instant": {"num_particles": 10},
                "minecraft:emitter_lifetime_once": {"active_time": 0.10},
                "minecraft:emitter_shape_point": {"offset": [0, 0.4, 0]},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(2.3, 2.9)"},
                "minecraft:particle_initial_speed": "math.random(0.3, 0.8)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, 7.6, 0], "linear_drag_coefficient": 0.35},
                "minecraft:particle_appearance_billboard": {
                    "size": ["0.38 + (v.particle_age / v.particle_lifetime) * 0.72", "0.38 + (v.particle_age / v.particle_lifetime) * 0.72"],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": ["variable.cr", "variable.cg", "variable.cb", "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.5)"]
                },
            },
        },
    })


# =============================================================================
# 6. Traducciones Duales (RP y BP, UTF-8 sin BOM)
# =============================================================================

def build_translations() -> None:
    langs = ["es_MX", "es_ES", "en_US"]
    for base in (RP, BP):
        write_json(base / "texts" / "languages.json", langs)
        for lang in langs:
            lines = [
                f"entity.fcx:pyro_combat_prop.name={'Carga Pirotécnica Clandestina' if lang != 'en_US' else 'Clandestine Pyro Charge'}",
            ]
            for key, n_mx, n_es, n_en, _, _, _ in ITEM_SPECS:
                val = n_en if lang == "en_US" else (n_es if lang == "es_ES" else n_mx)
                lines.append(f"item.fcx:{key}={val}")
                lines.append(f"item.fcx:{key}.name={val}")
            (base / "texts" / f"{lang}.lang").write_text("\n".join(lines) + "\n", encoding="utf-8")


# =============================================================================
# 7. Render QA 3D Per-Texel (docs/qa_audit/pyro_combat_3d_qa.png)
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
                dst_px[px_i, py] = (clamp(r * light), clamp(g * light), clamp(b * light), 255)


def render_geo_tile(geo, tex_img, w=150, h=170, yaw_deg=28.0, pitch_deg=-22.0, fixed_scale=4.2, ground_y_px=138):
    tw, th = tex_img.size
    tex_px = tex_img.load()
    face_defs = [
        ("north", (0, 1, 2, 3), 0.98),
        ("south", (5, 4, 7, 6), 0.80),
        ("west",  (4, 0, 3, 7), 0.85),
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

    tile = Image.new("RGBA", (w, h), (18, 22, 34, 255))
    if not quads:
        return tile
    xs = [p[0] for q in quads for p in q[1]]
    ys = [p[1] for q in quads for p in q[1]]
    span_x = max(1.0, max(xs) - min(xs))
    span_y = max(1.0, max(ys) - min(ys))
    scale = min(fixed_scale, (w - 20) / span_x, (h - 32) / span_y)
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


def generate_qa_sheet(geos: list[dict], atlas_img: Image.Image, icons: dict[str, Image.Image]) -> Path:
    pad = 10
    tile_w = 136
    tile_h = 154
    pair_w = tile_w * 2 + 4
    labels = [
        "v0: Cara de Diablo",
        "v1: Garra de Tigre",
        "v2: Mina Cebollon",
        "v3: Bomba Napalm",
        "v4: Buscapies",
        "v5: Barril Polvora",
        "v6: Manojo Dinamita",
        "v7: Mortero 3D",
        "v8: Bateria Caos 50",
    ]
    # Grid 3 columnas x 3 filas para las 9 variantes + panel inferior para Atlas + 12 iconos
    cols = 3
    w = cols * pair_w + (cols + 1) * pad
    row_h = tile_h + 24
    h = 40 + 3 * (row_h + pad) + 210 + pad

    sheet = Image.new("RGBA", (w, h), (11, 14, 22, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 12), "FCX Pirotecnia Clandestina - 9 Variantes 3D (Frontal/Trasera 3/4) + Atlas 128x128 + 12 Iconos 16x16", fill=(255, 212, 92, 255))

    for i, lbl in enumerate(labels):
        col = i % cols
        row = i // cols
        x0 = pad + col * (pair_w + pad)
        y0 = 40 + row * (row_h + pad)
        front = render_geo_tile(geos[i], atlas_img, tile_w, tile_h, yaw_deg=26.0, pitch_deg=-22.0, fixed_scale=4.3, ground_y_px=126)
        back = render_geo_tile(geos[i], atlas_img, tile_w, tile_h, yaw_deg=206.0, pitch_deg=-22.0, fixed_scale=4.3, ground_y_px=126)
        ImageDraw.Draw(front).line([(6, 126), (tile_w - 6, 126)], fill=(68, 86, 118, 255), width=1)
        ImageDraw.Draw(back).line([(6, 126), (tile_w - 6, 126)], fill=(68, 86, 118, 255), width=1)
        ImageDraw.Draw(front).text((5, 5), "Frontal 3/4", fill=(180, 212, 250, 255))
        ImageDraw.Draw(back).text((5, 5), "Trasera 3/4", fill=(180, 212, 250, 255))
        sheet.paste(front, (x0, y0))
        sheet.paste(back, (x0 + tile_w + 4, y0))
        draw.rectangle([x0, y0 + tile_h, x0 + pair_w, y0 + row_h], fill=(24, 30, 44, 255))
        draw.text((x0 + 8, y0 + tile_h + 6), lbl, fill=(246, 248, 255, 255))

    # Panel inferior: Atlas 128x128 + 12 iconos en 2 filas de 6
    y_bot = 40 + 3 * (row_h + pad)
    draw.rectangle([pad, y_bot, pad + 196, y_bot + 200], fill=(20, 25, 38, 255))
    atlas_scaled = atlas_img.resize((160, 160), Image.NEAREST)
    sheet.paste(atlas_scaled, (pad + 18, y_bot + 10), atlas_scaled)
    draw.text((pad + 28, y_bot + 178), "Atlas 128x128 (std OK)", fill=(242, 246, 255, 255))

    ix_start = pad + 208
    rem_w = w - ix_start - pad
    slot_w = (rem_w - 5 * 8) // 6
    for idx, (key, _, _, _, _, _, _) in enumerate(ITEM_SPECS):
        c = idx % 6
        r = idx // 6
        sx = ix_start + c * (slot_w + 8)
        sy = y_bot + r * 102
        draw.rectangle([sx, sy, sx + slot_w, sy + 94], fill=(22, 28, 42, 255))
        ic = icons[f"fcx_{key}"].resize((64, 64), Image.NEAREST)
        sheet.paste(ic, (sx + (slot_w - 64) // 2, sy + 8), ic)
        draw.text((sx + 4, sy + 76), key[:13], fill=(224, 232, 248, 255))

    out = QA_DIR / "pyro_combat_3d_qa.png"
    sheet.save(out, optimize=True)
    return out


def generate_phase2_qa_sheet(geos: list[dict], atlas_img: Image.Image, icons: dict[str, Image.Image]) -> Path:
    pad = 10
    tile_w = 136
    tile_h = 154
    pair_w = tile_w * 2 + 4
    p2_specs = [
        (9, "v9: Flashbang"),
        (10, "v10: Bomba Criogenica"),
        (11, "v11: Torpedo Submarino"),
        (12, "v12: Carga C4 3D"),
        (13, "v13: Bengala Bombardeo"),
        (14, "v14: Torito Infernal 3D"),
        (15, "v15: Bateria Apocalipsis 150"),
    ]
    # Grid 3 columnas x 3 filas (7 nuevas variantes en filas 1..2 + slots extra, luego atlas + 10 iconos)
    cols = 3
    w = cols * pair_w + (cols + 1) * pad
    row_h = tile_h + 24
    h = 40 + 3 * (row_h + pad) + 210 + pad

    sheet = Image.new("RGBA", (w, h), (11, 14, 22, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 12), "FCX Pirotecnia Clandestina FASE 2 - 7 Nuevas Variantes 3D (v9..v15) + Atlas + 10 Iconos 16x16", fill=(118, 224, 255, 255))

    for idx, (var_idx, lbl) in enumerate(p2_specs):
        col = idx % cols
        row = idx // cols
        x0 = pad + col * (pair_w + pad)
        y0 = 40 + row * (row_h + pad)
        f_scale = 3.2 if var_idx == 15 else (3.6 if var_idx == 14 else 4.3)
        front = render_geo_tile(geos[var_idx], atlas_img, tile_w, tile_h, yaw_deg=26.0, pitch_deg=-22.0, fixed_scale=f_scale, ground_y_px=126)
        back = render_geo_tile(geos[var_idx], atlas_img, tile_w, tile_h, yaw_deg=206.0, pitch_deg=-22.0, fixed_scale=f_scale, ground_y_px=126)
        ImageDraw.Draw(front).line([(6, 126), (tile_w - 6, 126)], fill=(68, 86, 118, 255), width=1)
        ImageDraw.Draw(back).line([(6, 126), (tile_w - 6, 126)], fill=(68, 86, 118, 255), width=1)
        ImageDraw.Draw(front).text((5, 5), "Frontal 3/4", fill=(180, 212, 250, 255))
        ImageDraw.Draw(back).text((5, 5), "Trasera 3/4", fill=(180, 212, 250, 255))
        sheet.paste(front, (x0, y0))
        sheet.paste(back, (x0 + tile_w + 4, y0))
        draw.rectangle([x0, y0 + tile_h, x0 + pair_w, y0 + row_h], fill=(24, 30, 44, 255))
        draw.text((x0 + 8, y0 + tile_h + 6), lbl, fill=(246, 248, 255, 255))

    # Panel inferior: Atlas 128x128 + 10 nuevos iconos en 2 filas de 5
    y_bot = 40 + 3 * (row_h + pad)
    draw.rectangle([pad, y_bot, pad + 196, y_bot + 200], fill=(20, 25, 38, 255))
    atlas_scaled = atlas_img.resize((160, 160), Image.NEAREST)
    sheet.paste(atlas_scaled, (pad + 18, y_bot + 10), atlas_scaled)
    draw.text((pad + 22, y_bot + 178), f"Atlas 128x128 ({len(TILES)}t)", fill=(242, 246, 255, 255))

    ix_start = pad + 208
    rem_w = w - ix_start - pad
    slot_w = (rem_w - 4 * 8) // 5
    for idx, (key, _, _, _, _, _, _) in enumerate(ITEM_SPECS[12:]):
        c = idx % 5
        r = idx // 5
        sx = ix_start + c * (slot_w + 8)
        sy = y_bot + r * 102
        draw.rectangle([sx, sy, sx + slot_w, sy + 94], fill=(22, 28, 42, 255))
        ic = icons[f"fcx_{key}"].resize((64, 64), Image.NEAREST)
        sheet.paste(ic, (sx + (slot_w - 64) // 2, sy + 8), ic)
        draw.text((sx + 6, sy + 76), key[:15], fill=(224, 232, 248, 255))

    out = QA_DIR / "pyro_combat_phase2_qa.png"
    sheet.save(out, optimize=True)
    return out


def build_pack_icons(icons: dict[str, Image.Image]) -> None:
    """Genera pack_icon.png 64x64 para BP y RP (elimina CPACKICON101 en mct)."""
    base = Image.new("RGBA", (64, 64), (24, 14, 18, 255))
    d = ImageDraw.Draw(base)
    # Marco dorado y carmesi con esquinas biseladas
    d.rectangle([0, 0, 63, 63], outline=(228, 178, 44, 255), width=3)
    d.rectangle([4, 4, 59, 59], outline=(168, 28, 28, 255), width=2)
    # Icono central de Bateria del Caos ampliado 3x (48x48)
    emblem = icons["fcx_bateria_caos_50"].resize((48, 48), Image.NEAREST)
    base.paste(emblem, (8, 8), emblem)
    base.save(BP / "pack_icon.png", optimize=True)
    base.save(RP / "pack_icon.png", optimize=True)


def main() -> None:
    ensure_dirs()
    atlas_path, atlas_img = build_atlas()
    geos = build_geometries()
    build_animations_and_entity()
    icons = build_items_and_recipes()
    build_pack_icons(icons)
    build_particles()
    build_translations()
    qa_png = generate_qa_sheet(geos, atlas_img, icons)
    qa_p2_png = generate_phase2_qa_sheet(geos, atlas_img, icons)
    print(f"[OK] Atlas: {atlas_path.name} ({len(TILES)} tiles verificados std>=6.0)")
    print(f"[OK] Modelos 3D: {len(geos)} variantes | Iconos: {len(icons)} | Particulas: 7 | Recetas: {len(ITEM_SPECS)}")
    print(f"[OK] Render QA 3D Fase 1: {qa_png}")
    print(f"[OK] Render QA 3D Fase 2: {qa_p2_png}")


if __name__ == "__main__":
    main()
