#!/usr/bin/env python3
"""
Generador reproducible de Pirotecnia Clandestina (pyro_combat_addon + pyro_combat_rp):
  - Atlas pixel-art 128x256 con sombreado direccional, metalizado, vetas, AO y auto-check std >= 6.0
  - Entidad compartida fcx:pyro_combat_prop (44 variantes 3D: variant 0..43)
  - 27 animaciones (incl. drone_rotors, portal_pulse, turret_aim, pinata_swing, sawblade_spin, blizzard_spin, armageddon_charge)
  - Render controller + entity BP (1.21.0) + entity RP (1.10.0)
  - 50 iconos 16x16 pixel-art nitidos + item_texture.json + 50 items BP (1.21.50) + 50 recetas (1.20.10)
  - 20 particulas emisivas/combate (1.10.0) + texturas spark & smoke
  - Traducciones duales UTF-8 sin BOM (es_MX, es_ES, en_US) en BP y RP
  - Paneles QA 3D per-texel en docs/qa_audit/pyro_combat_{3d,phase2,phase3,phase4a,phase4b}_qa.png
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
    img = Image.new("RGBA", (128, 256), (0, 0, 0, 0))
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

    # --- FASE 3 TILES (Filas 6..8 en atlas 128x256) ---

    # (0,6) Obsidiana Pulida Oscura con Reflejos Violeta (Singularidad v16)
    def tile_void_obsidian(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (16, 10, 28, 255)
        vein = 1.38 if (x * 2 + y * 3) % 7 == 0 else (1.18 if (x - y) % 5 == 0 else 0.88)
        return shade_color((42, 22, 68), vein * _noise_jitter(rng, 0.08))

    fill_tile("void_obsidian", 0, 6, tile_void_obsidian)

    # (1,6) Nucleo Horizonte de Sucesos (negro abisal + halo magenta/violeta v16)
    def tile_void_core(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 3.2:
            return (8, 4, 14, 255)
        if d < 4.6:
            return (248, 74, 255, 255)
        if d < 6.2:
            return (142, 28, 212, 255)
        return tile_void_obsidian(x, y, w, h)

    fill_tile("void_core", 1, 6, tile_void_core)

    # (2,6) Anillo Giroscopico Morado/Magenta Neon con Remaches (v16)
    def tile_gyro_neon_purple(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (24, 14, 42, 255)
        if y in (6, 7, 8, 9) and x % 4 != 0:
            return (236, 62, 248, 255) if y in (7, 8) else (152, 34, 198, 255)
        if x in (2, 13) and y in (2, 13):
            return (220, 196, 255, 255)
        return shade_color((54, 40, 78), _noise_jitter(rng, 0.07))

    fill_tile("gyro_neon_purple", 2, 6, tile_gyro_neon_purple)

    # (3,6) Bobina de Cobre Enrollada (Cohete Tormenta v17)
    def tile_tesla_copper(x, y, w, h):
        edge = min(x, w - 1 - x)
        ao = 0.68 if edge == 0 else (1.18 if x in (4, 5) else 1.0)
        coil = 1.18 if y % 2 == 0 else 0.80
        return shade_color((194, 108, 48), ao * coil * _noise_jitter(rng, 0.06))

    fill_tile("tesla_copper", 3, 6, tile_tesla_copper)

    # (4,6) Carcasa Acero + Aros Azul Electrico Tesla (v17)
    def tile_tesla_ring_blue(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (20, 28, 44, 255)
        if y in (3, 4, 11, 12):
            return (210, 252, 255, 255) if (x + y) % 5 == 0 else (38, 196, 255, 255)
        return shade_color((72, 84, 104), _noise_jitter(rng, 0.07))

    fill_tile("tesla_ring_blue", 4, 6, tile_tesla_ring_blue)

    # (5,6) Punta Pararrayos Plateada con Descarga Cian (v17)
    def tile_lightning_rod_tip(x, y, w, h):
        if abs(x - 7.5) <= 1.5 and y <= 6:
            return (220, 252, 255, 255) if y <= 3 else (74, 212, 255, 255)
        sheen = 1.22 if (x + y) % 4 == 0 else 0.90
        return shade_color((168, 184, 206), sheen * _noise_jitter(rng, 0.06))

    fill_tile("lightning_rod_tip", 5, 6, tile_lightning_rod_tip)

    # (6,6) Basalto Blindado con Grietas Naranja Incandescentes (Bomba Sismica v18)
    def tile_basalt_cracked(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (20, 18, 22, 255)
        crack = (abs(x - y) <= 0 or (x + y * 2) in (14, 15, 24) or (x in (7, 8) and 4 <= y <= 11))
        if crack and 2 <= x <= 13 and 2 <= y <= 13:
            return (255, 210, 62, 255) if (x + y) % 3 == 0 else (246, 102, 22, 255)
        return shade_color((54, 52, 60), _noise_jitter(rng, 0.10))

    fill_tile("basalt_cracked", 6, 6, tile_basalt_cracked)

    # (7,6) Piston Sismico Hidraulico Acero + Collar Peligro (v18)
    def tile_seismic_piston(x, y, w, h):
        edge = min(x, w - 1 - x)
        ao = 0.70 if edge == 0 else (1.16 if x in (5, 6) else 1.0)
        if y <= 3:
            return (236, 174, 28, 255) if (x // 3) % 2 == 0 else (28, 28, 32, 255)
        if y >= 12:
            return shade_color((92, 96, 108), ao * _noise_jitter(rng, 0.06))
        return shade_color((162, 170, 182), ao * _noise_jitter(rng, 0.06))

    fill_tile("seismic_piston", 7, 6, tile_seismic_piston)

    # (0,7) Turbina Cilindrica Negra/Carmesi con Rejillas en Espiral (Tornado de Fuego v19)
    def tile_turbine_spiral(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (18, 12, 16, 255)
        if (x + y) % 5 in (0, 1):
            return (255, 164, 34, 255) if (x + y) % 5 == 0 else (228, 46, 24, 255)
        base = (146, 24, 28) if y in (2, 3, 12, 13) else (34, 28, 36)
        return shade_color(base, _noise_jitter(rng, 0.08))

    fill_tile("turbine_spiral", 0, 7, tile_turbine_spiral)

    # (1,7) Nucleo Igneo Voragine (Tornado de Fuego v19)
    def tile_fire_core_blaze(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 2.8:
            return (255, 252, 206, 255)
        if d < 5.2:
            return (255, 168, 34, 255)
        return shade_color((216, 48, 18), _noise_jitter(rng, 0.09))

    fill_tile("fire_core_blaze", 1, 7, tile_fire_core_blaze)

    # (2,7) Chasis Titanio Blanco/Dorado Futurista (Rayo Orbital v20)
    def tile_titanium_hull(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (48, 56, 74, 255)
        if edge == 1 or y == 7:
            return (232, 182, 48, 255)
        if x in (11, 12) and y in (3, 4):
            return (54, 232, 255, 255)
        sheen = 1.08 if (x - y) % 6 == 0 else 0.94
        return shade_color((208, 216, 228), sheen * _noise_jitter(rng, 0.05))

    fill_tile("titanium_hull", 2, 7, tile_titanium_hull)

    # (3,7) Lente Orbital Dorado / Cian (v20)
    def tile_orbital_lens(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 2.6:
            return (238, 255, 255, 255)
        if d < 4.8:
            return (46, 224, 255, 255)
        if d < 6.4:
            return (242, 192, 46, 255)
        return shade_color((42, 48, 64), _noise_jitter(rng, 0.07))

    fill_tile("orbital_lens", 3, 7, tile_orbital_lens)

    # (4,7) Cristal Esmeralda/Turquesa Facetado (Antigravedad v21)
    def tile_antigrav_crystal(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (16, 92, 78, 255)
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 2.8:
            return (214, 255, 242, 255)
        facet = 1.24 if (x - y) % 5 in (0, 1) else 0.88
        return shade_color((38, 218, 168), facet * _noise_jitter(rng, 0.07))

    fill_tile("antigrav_crystal", 4, 7, tile_antigrav_crystal)

    # (5,7) Jaula Aleacion Oscura con Nodos Turquesa (v21)
    def tile_cage_alloy(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (24, 28, 36, 255)
        if x in (7, 8) and y in (3, 12):
            return (46, 242, 196, 255)
        return shade_color((88, 98, 112), _noise_jitter(rng, 0.07))

    fill_tile("cage_alloy", 5, 7, tile_cage_alloy)

    # (6,7) Roca Volcanica Acorazada con Poros de Brasa (Geiser Magma v22)
    def tile_volcanic_rock(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.68 if edge == 0 else 1.0
        if (x * 5 + y * 7) % 13 == 0 and 2 <= x <= 13 and 2 <= y <= 13:
            return (255, 122, 24, 255)
        return shade_color((56, 42, 40), ao * _noise_jitter(rng, 0.11))

    fill_tile("volcanic_rock", 6, 7, tile_volcanic_rock)

    # (7,7) Boca de Lava Brillante Burbujeante (Geiser Magma v22)
    def tile_lava_chimney(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 3.0:
            return (255, 242, 134, 255)
        if d < 5.2:
            return (255, 134, 24, 255)
        if d < 6.6:
            return (196, 36, 16, 255)
        return tile_volcanic_rock(x, y, w, h)

    fill_tile("lava_chimney", 7, 7, tile_lava_chimney)

    # (0,8) Orbe Facetado Verde Acido + Circuitos Neon (Esfera de Plasma v23)
    def tile_plasma_acid_facet(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (24, 58, 18, 255)
        if (x + y) % 6 == 0 or (x in (7, 8) and 3 <= y <= 12):
            return (176, 255, 64, 255)
        if (x - y) % 7 == 0:
            return (255, 64, 224, 255)
        return shade_color((64, 198, 42), _noise_jitter(rng, 0.08))

    fill_tile("plasma_acid_facet", 0, 8, tile_plasma_acid_facet)

    # (1,8) Aro Energetico Magenta Neon Brillante (Esfera de Plasma v23)
    def tile_plasma_magenta_ring(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 3.0:
            return (255, 228, 255, 255)
        if d < 5.8:
            return (246, 56, 224, 255)
        return shade_color((96, 18, 118), _noise_jitter(rng, 0.08))

    fill_tile("plasma_magenta_ring", 1, 8, tile_plasma_magenta_ring)

    # (2,8) Capsula Ojival Amarilla/Negra Remachada (Enjambre Cohetes v24)
    def tile_swarm_pod_yellow(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (22, 22, 26, 255)
        if y in (3, 4, 11, 12):
            return (30, 30, 36, 255) if (x // 3) % 2 == 0 else (246, 196, 28, 255)
        if x in (2, 13) and y in (7, 8):
            return (54, 58, 66, 255)
        return shade_color((238, 184, 26), _noise_jitter(rng, 0.06))

    fill_tile("swarm_pod_yellow", 2, 8, tile_swarm_pod_yellow)

    # (3,8) Placa con 6 Bocas de Micro-Misiles Visibles (Enjambre v24)
    def tile_swarm_muzzle_6(x, y, w, h):
        centers = [(4.0, 4.5), (11.0, 4.5), (4.0, 8.0), (11.0, 8.0), (4.0, 11.5), (11.0, 11.5)]
        for cx, cy in centers:
            d = math.hypot(x - cx, y - cy)
            if d < 1.1:
                return (255, 78, 32, 255)
            if d < 2.1:
                return (22, 22, 26, 255)
        return shade_color((82, 88, 98), _noise_jitter(rng, 0.07))

    fill_tile("swarm_muzzle_6", 3, 8, tile_swarm_muzzle_6)

    # (4,8) Placa Frontal "300" en Titanio/Obsidiana/Cian-Oro (Bateria Supernova v25)
    def tile_supernova_plate_300(x, y, w, h):
        if x in (0, 15) or y in (0, 15):
            return (74, 236, 255, 255)
        if x in (1, 14) or y in (1, 14):
            return (236, 58, 228, 255)
        digits = [
            "................",
            "................",
            "................",
            "................",
            "..333.000..000..",
            "....3.0.0..0.0..",
            "..333.0.0..0.0..",
            "....3.0.0..0.0..",
            "....3.0.0..0.0..",
            "..333.000..000..",
            "................",
            "................",
            "................",
            "................",
            "................",
            "................",
        ]
        if digits[y][x] != ".":
            return (240, 255, 255, 255) if y < 7 else (96, 238, 255, 255)
        return shade_color((24, 16, 44), _noise_jitter(rng, 0.08))

    fill_tile("supernova_plate_300", 4, 8, tile_supernova_plate_300)

    # (5,8) Bobinas Neon Cian/Magenta en Esquinas (Supernova v25)
    def tile_supernova_neon_coil(x, y, w, h):
        edge = min(x, w - 1 - x)
        if edge == 0:
            return (24, 26, 38, 255)
        if y in (3, 4, 11, 12):
            return (54, 242, 255, 255)
        if y in (7, 8):
            return (255, 62, 232, 255)
        return shade_color((176, 186, 206), _noise_jitter(rng, 0.06))

    fill_tile("supernova_neon_coil", 5, 8, tile_supernova_neon_coil)

    # (6,8) Nucleo Central Brillante Supernova (v25)
    def tile_supernova_core(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 2.6:
            return (255, 255, 255, 255)
        if d < 4.8:
            return (78, 244, 255, 255)
        if d < 6.4:
            return (244, 58, 224, 255)
        return shade_color((32, 20, 56), _noise_jitter(rng, 0.08))

    fill_tile("supernova_core", 6, 8, tile_supernova_core)

    # (7,8) Tubo Mortero Titanio/Neon Supernova (v25)
    def tile_supernova_mortar_tube(x, y, w, h):
        edge = min(x, w - 1 - x)
        ao = 0.70 if edge == 0 else 1.0
        if y in (2, 3):
            return shade_color((242, 196, 56), ao * _noise_jitter(rng, 0.05))
        if y in (8, 9):
            return (64, 238, 255, 255)
        if y in (12, 13):
            return (248, 62, 228, 255)
        return shade_color((178, 188, 204), ao * _noise_jitter(rng, 0.06))

    fill_tile("supernova_mortar_tube", 7, 8, tile_supernova_mortar_tube)

    # --- FASE 4A TILES (Filas 9..11 en atlas 128x256) ---

    # (0,9) Madera Reforzada con Remaches de Hierro (Poste Rueda Catalina v26)
    def tile_catalina_wood(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.72 if edge == 0 else 1.0
        if (x in (2, 13) and y in (2, 13)):
            return (172, 182, 196, 255)
        plank = 1.12 if x % 4 == 1 else (0.78 if x % 4 == 0 else 0.96)
        return shade_color((128, 76, 38), ao * plank * _noise_jitter(rng, 0.06))

    fill_tile("catalina_wood", 0, 9, tile_catalina_wood)

    # (1,9) Aro / Rayos Carmesi y Oro de Rueda Catalina (v26)
    def tile_catalina_wheel_red(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (72, 14, 18, 255)
        if x in (7, 8) or y in (7, 8) or x == y:
            return (248, 202, 52, 255)
        return shade_color((202, 34, 34), _noise_jitter(rng, 0.07))

    fill_tile("catalina_wheel_red", 1, 9, tile_catalina_wheel_red)

    # (2,9) Escamas de Dragon Chino Carmesi y Oro (v27)
    def tile_dragon_scales(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        ao = 0.70 if edge == 0 else 1.0
        scale = ((x + (y // 3) * 2) % 4 == 0) and (y % 3 != 0)
        if y in (0, 15) or (x % 4 == 0 and y % 4 == 2):
            return shade_color((242, 192, 46), ao * _noise_jitter(rng, 0.06))
        base = (224, 42, 28) if scale else (158, 20, 24)
        return shade_color(base, ao * _noise_jitter(rng, 0.07))

    fill_tile("dragon_scales", 2, 9, tile_dragon_scales)

    # (3,9) Rostro Dragon Chino con Ojos Dorados y Colmillos (v27)
    def tile_dragon_face(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (242, 192, 46, 255)
        # Cejas doradas y ojos brillantes
        if y == 4 and x in (3, 4, 5, 10, 11, 12):
            return (252, 208, 54, 255)
        if y in (5, 6) and x in (3, 4, 5, 10, 11, 12):
            return (255, 252, 210, 255) if (x in (4, 11) and y == 5) else (255, 118, 22, 255)
        # Bigotes cian/oro
        if y == 9 and x in (2, 3, 12, 13):
            return (64, 242, 255, 255)
        # Fauces y colmillos
        if y in (11, 12, 13) and 3 <= x <= 12:
            if y == 11 and x in (4, 11):
                return (248, 246, 236, 255)
            if y == 13 and x in (6, 9):
                return (248, 246, 236, 255)
            return (28, 10, 14, 255)
        return shade_color((196, 28, 26), _noise_jitter(rng, 0.07))

    fill_tile("dragon_face", 3, 9, tile_dragon_face)

    # (4,9) Cuernos / Aletas Neon Oro-Cian Dragon (v27)
    def tile_dragon_neon_horn(x, y, w, h):
        t = 1.0 - y / max(1, h - 1)
        if t > 0.62:
            return (92, 252, 255, 255) if x % 2 == 0 else (255, 246, 160, 255)
        if t > 0.28:
            return shade_color((248, 188, 36), _noise_jitter(rng, 0.06))
        return shade_color((176, 36, 24), _noise_jitter(rng, 0.07))

    fill_tile("dragon_neon_horn", 4, 9, tile_dragon_neon_horn)

    # (5,9) Cristal Octaedro Prismatico Cian/Magenta/Blanco (v28)
    def tile_prism_crystal(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (42, 212, 248, 255)
        diag = (x - y)
        if abs(diag) <= 2:
            return (236, 255, 255, 255)
        if diag > 2:
            return shade_color((244, 62, 224), _noise_jitter(rng, 0.08))
        return shade_color((46, 228, 255), _noise_jitter(rng, 0.08))

    fill_tile("prism_crystal", 5, 9, tile_prism_crystal)

    # (6,9) Lente Emisor Oscuro con Apertura Laser Neon (v28)
    def tile_prism_emitter(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 2.2:
            return (248, 255, 255, 255)
        if d < 4.2:
            return (64, 242, 255, 255) if y < 8 else (252, 68, 232, 255)
        if d < 5.6:
            return (228, 178, 44, 255)
        return shade_color((30, 32, 46), _noise_jitter(rng, 0.07))

    fill_tile("prism_emitter", 6, 9, tile_prism_emitter)

    # (7,9) Tubo Espiral Cian Neon Doble Helice (v29)
    def tile_helix_cyan(x, y, w, h):
        edge = min(x, w - 1 - x)
        if edge == 0:
            return (18, 92, 118, 255)
        if (x + y * 2) % 6 in (0, 1):
            return (224, 255, 255, 255)
        return shade_color((36, 226, 255), _noise_jitter(rng, 0.07))

    fill_tile("helix_cyan", 7, 9, tile_helix_cyan)

    # (0,10) Tubo Espiral Magenta Neon Doble Helice (v29)
    def tile_helix_magenta(x, y, w, h):
        edge = min(x, w - 1 - x)
        if edge == 0:
            return (104, 18, 112, 255)
        if (x + y * 2) % 6 in (0, 1):
            return (255, 224, 255, 255)
        return shade_color((248, 48, 224), _noise_jitter(rng, 0.07))

    fill_tile("helix_magenta", 0, 10, tile_helix_magenta)

    # (1,10) Simbolo Bio-Peligro Verde Acido / Negro (Bomba Toxica v30)
    def tile_biohazard_sign(x, y, w, h):
        if x in (0, 15) or y in (0, 15):
            return (20, 22, 24, 255)
        if x in (1, 14) or y in (1, 14):
            return (164, 255, 42, 255)
        d = math.hypot(x - 7.5, y - 7.5)
        if 2.2 <= d <= 5.6 and (y < 7 or abs(x - 7.5) > 2.2):
            return (148, 255, 48, 255)
        if d < 1.6:
            return (226, 255, 110, 255)
        return shade_color((24, 28, 24), _noise_jitter(rng, 0.08))

    fill_tile("biohazard_sign", 1, 10, tile_biohazard_sign)

    # (2,10) Nucleo Liquido Verde Acido Burbujeante (v30)
    def tile_toxic_acid_core(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (24, 78, 16, 255)
        b1 = math.hypot(x - 4.5, y - 5.0)
        b2 = math.hypot(x - 11.0, y - 10.5)
        if b1 < 2.2 or b2 < 2.4:
            return (224, 255, 118, 255)
        return shade_color((92, 236, 36), _noise_jitter(rng, 0.09))

    fill_tile("toxic_acid_core", 2, 10, tile_toxic_acid_core)

    # (3,10) Orbe Meteorico Obsidiana con Grietas Lava (v31)
    def tile_meteor_magma_rock(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (118, 42, 24, 255)
        vein = ((x * 3 + y * 2) % 7 == 0) or (abs(x - (15 - y)) <= 1 and 2 <= x <= 13) or (abs(x - y) <= 1 and 4 <= x <= 11)
        if vein:
            return (255, 232, 96, 255) if (x + y) % 2 == 0 else (255, 108, 22, 255)
        return shade_color((68, 44, 52), _noise_jitter(rng, 0.11))

    fill_tile("meteor_magma_rock", 3, 10, tile_meteor_magma_rock)

    # (4,10) Resorte Metalico Espiral Amarillo/Negro/Acero (Mina Catapulta v32)
    def tile_catapult_spring(x, y, w, h):
        edge = min(x, w - 1 - x)
        if edge == 0:
            return (24, 24, 28, 255)
        coil = (x + y * 2) % 6
        if coil in (0, 1):
            return (248, 206, 34, 255)
        if coil == 2:
            return (176, 186, 198, 255)
        return (28, 28, 34, 255)

    fill_tile("catapult_spring", 4, 10, tile_catapult_spring)

    # (5,10) Placa Superior Mina Catapulta con Flecha Peligro (v32)
    def tile_catapult_pad(x, y, w, h):
        if x in (0, 15) or y in (0, 15):
            return (186, 28, 28, 255)
        # Flecha / chevron central amarillo brillante
        cx = abs(x - 7.5)
        if (y >= 3 and y <= 11) and (abs(cx - (y - 3) * 0.75) < 1.8):
            return (252, 212, 42, 255)
        if y in (12, 13) and (x // 3) % 2 == 0:
            return (252, 212, 42, 255)
        return shade_color((48, 54, 66), _noise_jitter(rng, 0.07))

    fill_tile("catapult_pad", 5, 10, tile_catapult_pad)

    # (6,10) Esfera Facetada Naranja/Negra Bomba Domino (v33)
    def tile_domino_shell(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (24, 18, 20, 255)
        if x in (7, 8) or y in (7, 8):
            return (255, 224, 52, 255) if (abs(x - 7.5) < 2.5 and abs(y - 7.5) < 2.5) else (28, 24, 28, 255)
        return shade_color((248, 118, 22), _noise_jitter(rng, 0.07))

    fill_tile("domino_shell", 6, 10, tile_domino_shell)

    # (7,10) Carcasa Cristal Oro/Obsidiana Reloj Crono (v34)
    def tile_chrono_hourglass(x, y, w, h):
        if x in (0, 15) or y in (0, 15):
            return (236, 186, 46, 255)
        if x in (1, 14):
            return (36, 24, 54, 255)
        # Silueta luminosa de arena cian filtrandose
        cx = abs(x - 7.5)
        waist = max(1.0, abs(y - 7.5) * 0.75)
        if cx <= waist:
            return (176, 255, 255, 255) if cx < waist * 0.45 else (42, 228, 255, 255)
        return shade_color((24, 34, 58), _noise_jitter(rng, 0.07))

    fill_tile("chrono_hourglass", 7, 10, tile_chrono_hourglass)

    # (0,11) Arena Temporal Cian-Oro Luminosa (v34)
    def tile_chrono_sand_cyan(x, y, w, h):
        sparkle = (x * 5 + y * 7) % 11 == 0
        if sparkle:
            return (255, 246, 162, 255)
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 3.4:
            return (218, 255, 255, 255)
        return shade_color((42, 224, 252), _noise_jitter(rng, 0.08))

    fill_tile("chrono_sand_cyan", 0, 11, tile_chrono_sand_cyan)

    # (1,11) Aro Elastico Amarillo/Naranja Bomba Domino (v33)
    def tile_domino_hoop(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (34, 22, 16, 255)
        band = (x + y) % 4 == 0
        return (255, 232, 64, 255) if band else shade_color((242, 146, 24), _noise_jitter(rng, 0.06))

    fill_tile("domino_hoop", 1, 11, tile_domino_hoop)

    # --- FASE 4B TILES (Autonomos, Caos Festivo y Armagedon 500) ---

    # (2,11) Chasis Tactico Negro/Carmesi Dron Kamikaze (v35)
    def tile_drone_chassis(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (18, 20, 26, 255)
        if (x + y) % 8 in (0, 1) and 2 <= x <= 13 and 2 <= y <= 13:
            return (214, 34, 42, 255)
        if x in (3, 12) and y in (3, 12):
            return (156, 168, 182, 255)
        return shade_color((42, 46, 56), _noise_jitter(rng, 0.08))

    fill_tile("drone_chassis", 2, 11, tile_drone_chassis)

    # (3,11) Rotores Acero/Grafito Punta Roja Dron (v35)
    def tile_drone_rotor(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (24, 24, 30, 255)
        if x >= 12 or x <= 3:
            return (226, 42, 42, 255) if y % 2 == 0 else (246, 202, 54, 255)
        sheen = 1.18 if (x + y) % 5 == 0 else 0.92
        return shade_color((92, 98, 112), sheen * _noise_jitter(rng, 0.06))

    fill_tile("drone_rotor", 3, 11, tile_drone_rotor)

    # (4,11) Lente Optica Neon Cian Dron Kamikaze (v35)
    def tile_drone_optic(x, y, w, h):
        if x in (0, 15) or y in (0, 15):
            return (28, 32, 40, 255)
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 2.3:
            return (220, 255, 255, 255)
        if d < 4.5:
            return (36, 232, 255, 255)
        if d < 6.0:
            return (18, 112, 156, 255)
        return shade_color((44, 48, 60), _noise_jitter(rng, 0.06))

    fill_tile("drone_optic", 4, 11, tile_drone_optic)

    # (5,11) Marco de Obsidiana con Runas Purpura Portal (v36)
    def tile_portal_runes(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (22, 14, 34, 255)
        rune = ((x in (4, 11) and 3 <= y <= 12) or (y in (5, 10) and 4 <= x <= 11) or (x + y == 15 and 5 <= x <= 10))
        if rune:
            return (236, 98, 255, 255) if (x + y) % 2 == 0 else (164, 52, 242, 255)
        return shade_color((48, 34, 72), _noise_jitter(rng, 0.10))

    fill_tile("portal_runes", 5, 11, tile_portal_runes)

    # (6,11) Nucleo Grieta Dimensional Magenta/Violeta/Blanco (v36)
    def tile_portal_vortex_core(x, y, w, h):
        dx = x - 7.5
        dy = y - 7.5
        d = math.hypot(dx, dy)
        ang = math.atan2(dy, dx)
        swirl = math.sin(ang * 3.0 + d * 0.9)
        if d < 2.6:
            return (255, 236, 255, 255)
        if swirl > 0.15:
            return (238, 64, 248, 255)
        return shade_color((118, 28, 178), _noise_jitter(rng, 0.08))

    fill_tile("portal_vortex_core", 6, 11, tile_portal_vortex_core)

    # (7,11) Blindaje Acero Oscuro + Pernos Oro Torreta (v37)
    def tile_turret_armored(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (26, 28, 36, 255)
        if x in (2, 13) and y in (2, 13):
            return (242, 194, 52, 255)
        if y in (7, 8) and 3 <= x <= 12:
            return (198, 42, 42, 255)
        return shade_color((74, 82, 96), _noise_jitter(rng, 0.07))

    fill_tile("turret_armored", 7, 11, tile_turret_armored)

    # (0,12) Canon Estriado Dorado/Rojo Torreta (v37)
    def tile_turret_barrel_gold(x, y, w, h):
        edge = min(x, w - 1 - x)
        if edge == 0:
            return (82, 54, 16, 255)
        if y in (2, 3, 12, 13):
            return (206, 36, 36, 255)
        if y % 3 == 0:
            return (162, 118, 28, 255)
        return shade_color((242, 198, 62), _noise_jitter(rng, 0.06))

    fill_tile("turret_barrel_gold", 0, 12, tile_turret_barrel_gold)

    # (1,12) Papel Picado Colorido Pinata Mexicana (v38)
    def tile_pinata_mexican(x, y, w, h):
        band = (y // 4) % 4
        colors = [
            (242, 42, 148),
            (42, 214, 242),
            (252, 212, 42),
            (248, 118, 24),
        ]
        c = colors[band]
        frill = 0.80 if (y % 4 == 3 and (x + y) % 2 == 0) else 1.08
        return shade_color(c, frill * _noise_jitter(rng, 0.05))

    fill_tile("pinata_mexican", 1, 12, tile_pinata_mexican)

    # (2,12) Picos de Pinata Multicolor con Punta Blanca (v38)
    def tile_pinata_cone(x, y, w, h):
        if y <= 2:
            return (248, 248, 244, 255)
        stripe = ((x + y) // 3) % 4
        colors = [(242, 42, 148), (42, 214, 242), (252, 212, 42), (118, 224, 48)]
        return shade_color(colors[stripe], _noise_jitter(rng, 0.06))

    fill_tile("pinata_cone", 2, 12, tile_pinata_cone)

    # (3,12) Bobina Cobre Cadena Tesla (v39)
    def tile_chain_tesla_copper(x, y, w, h):
        edge = min(x, w - 1 - x)
        if edge == 0:
            return (68, 34, 18, 255)
        if y % 3 == 0:
            return (42, 48, 64, 255)
        hl = 1.18 if 4 <= x <= 10 else 0.92
        return shade_color((216, 118, 52), hl * _noise_jitter(rng, 0.06))

    fill_tile("chain_tesla_copper", 3, 12, tile_chain_tesla_copper)

    # (4,12) Nucleo Electrico Cadena Tesla Azul/Blanco (v39)
    def tile_chain_tesla_core(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        arc = (abs(x - y) <= 1 or abs(x + y - 15) <= 1) and d > 2.5
        if d < 2.8 or arc:
            return (232, 252, 255, 255)
        if d < 5.6:
            return (48, 198, 255, 255)
        return shade_color((24, 86, 188), _noise_jitter(rng, 0.08))

    fill_tile("chain_tesla_core", 4, 12, tile_chain_tesla_core)

    # (5,12) Acero Templado Radial Disco Sierra (v40)
    def tile_sawblade_steel(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d > 6.4:
            return (255, 138, 28, 255) if (x + y) % 2 == 0 else (255, 212, 86, 255)
        if d < 2.2:
            return (248, 184, 48, 255)
        ring = 1.15 if int(d) % 2 == 0 else 0.88
        return shade_color((148, 158, 174), ring * _noise_jitter(rng, 0.07))

    fill_tile("sawblade_steel", 5, 12, tile_sawblade_steel)

    # (6,12) Dientes Incandescentes Disco Sierra (v40)
    def tile_sawblade_blaze(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (124, 28, 14, 255)
        if (x + y) % 3 == 0:
            return (255, 244, 168, 255)
        return shade_color((252, 118, 24), _noise_jitter(rng, 0.08))

    fill_tile("sawblade_blaze", 6, 12, tile_sawblade_blaze)

    # (7,12) Cristal Glacial Azul/Blanco Facetado (v41)
    def tile_blizzard_crystal(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (54, 146, 212, 255)
        facet = ((x * 2 + y) % 5 == 0) or (abs(x - 7.5) + abs(y - 7.5) < 4.5)
        if facet:
            return (234, 252, 255, 255)
        return shade_color((118, 224, 255), _noise_jitter(rng, 0.08))

    fill_tile("blizzard_crystal", 7, 12, tile_blizzard_crystal)

    # (0,13) Anillo Hexagonal Escarcha Ventisca (v41)
    def tile_blizzard_frost_ring(x, y, w, h):
        if x in (0, 15) or y in (0, 15):
            return (28, 88, 158, 255)
        snowflake = (x in (7, 8) or y in (7, 8) or abs(x - y) <= 1 or abs(x + y - 15) <= 1)
        if snowflake:
            return (222, 250, 255, 255)
        return shade_color((64, 168, 236), _noise_jitter(rng, 0.08))

    fill_tile("blizzard_frost_ring", 0, 13, tile_blizzard_frost_ring)

    # (1,13) Franjas Festivas Dorado/Arcoiris Confeti (v42)
    def tile_party_confetti_stripe(x, y, w, h):
        band = ((x + y) // 3) % 5
        colors = [
            (252, 208, 48),
            (244, 52, 146),
            (46, 226, 252),
            (132, 242, 48),
            (252, 126, 28),
        ]
        return shade_color(colors[band], _noise_jitter(rng, 0.06))

    fill_tile("party_confetti_stripe", 1, 13, tile_party_confetti_stripe)

    # (2,13) Boca Dorada Festiva con Estrellas (v42)
    def tile_party_gold_bell(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (116, 76, 18, 255)
        if (x in (4, 11) and y in (4, 11)) or (x in (7, 8) and y in (7, 8)):
            return (255, 248, 198, 255)
        return shade_color((242, 192, 46), _noise_jitter(rng, 0.07))

    fill_tile("party_gold_bell", 2, 13, tile_party_gold_bell)

    # (3,13) Placa Frontal '500' Armagedon Legible (v43)
    def tile_armageddon_plate_500(x, y, w, h):
        if x in (0, 15) or y in (0, 15):
            return (236, 178, 42, 255)
        if x in (1, 14) or y in (1, 14):
            return (156, 22, 28, 255)
        digits = {
            "5": [
                "####",
                "#...",
                "#...",
                "###.",
                "...#",
                "...#",
                "####",
            ],
            "0a": [
                ".##.",
                "#..#",
                "#..#",
                "#..#",
                "#..#",
                "#..#",
                ".##.",
            ],
            "0b": [
                ".##.",
                "#..#",
                "#..#",
                "#..#",
                "#..#",
                "#..#",
                ".##.",
            ],
        }
        if 4 <= y <= 10:
            ry = y - 4
            for gx, pat in ((2, digits["5"]), (7, digits["0a"]), (11, digits["0b"])):
                rx = x - gx
                if 0 <= rx < 4 and pat[ry][rx] == "#":
                    return (255, 248, 178, 255) if ry < 3 else (255, 208, 48, 255)
        return shade_color((28, 22, 34), _noise_jitter(rng, 0.08))

    fill_tile("armageddon_plate_500", 3, 13, tile_armageddon_plate_500)

    # (4,13) Reactor Central Plasma Cian/Magenta Armagedon (v43)
    def tile_armageddon_reactor(x, y, w, h):
        d = math.hypot(x - 7.5, y - 7.5)
        if d < 2.6:
            return (255, 252, 255, 255)
        if d < 5.0:
            return (54, 242, 255, 255) if (x + y) % 2 == 0 else (255, 64, 236, 255)
        if x in (0, 15) or y in (0, 15):
            return (242, 186, 48, 255)
        return shade_color((62, 24, 96), _noise_jitter(rng, 0.08))

    fill_tile("armageddon_reactor", 4, 13, tile_armageddon_reactor)

    # (5,13) Blindaje Fortaleza Obsidiana/Carmesi/Oro Armagedon (v43)
    def tile_armageddon_fortress(x, y, w, h):
        edge = min(x, y, w - 1 - x, h - 1 - y)
        if edge == 0:
            return (24, 16, 24, 255)
        if y in (1, 14):
            return (226, 172, 42, 255)
        if (x + y) % 6 in (0, 1):
            return (164, 24, 34, 255)
        return shade_color((48, 34, 52), _noise_jitter(rng, 0.09))

    fill_tile("armageddon_fortress", 5, 13, tile_armageddon_fortress)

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
            "texture_height": 256,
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

    # --- FASE 3 VARIANTES 3D (variant 16..25) ---

    # Variant 16: Bomba de Singularidad (esfera obsidiana + anillos giroscopicos morado/magenta abiertos + nucleo oscuro)
    geos.append(make_geo("geometry.fcx_pc_bomba_singularidad", [
        {"name": "root", "pivot": [0, 5.5, 0], "cubes": []},
        {"name": "core", "parent": "root", "pivot": [0, 5.5, 0], "cubes": [
            make_cube([-3.2, 2.3, -3.2], [6.4, 6.4, 6.4], "void_core"),
            make_cube([-3.7, 3.1, -2.5], [7.4, 4.8, 5.0], "void_obsidian"),
            make_cube([-2.5, 3.1, -3.7], [5.0, 4.8, 7.4], "void_obsidian"),
            make_cube([-2.5, 1.8, -2.5], [5.0, 7.4, 5.0], "void_obsidian"),
        ]},
        {"name": "ring_a", "parent": "root", "pivot": [0, 5.5, 0], "cubes": [
            make_cube([-5.4, 4.9, -5.4], [1.1, 1.2, 10.8], "gyro_neon_purple", rotation=[24, 0, 0], pivot=[0, 5.5, 0]),
            make_cube([4.3, 4.9, -5.4], [1.1, 1.2, 10.8], "gyro_neon_purple", rotation=[24, 0, 0], pivot=[0, 5.5, 0]),
            make_cube([-5.4, 4.9, -5.4], [10.8, 1.2, 1.1], "gyro_neon_purple", rotation=[24, 0, 0], pivot=[0, 5.5, 0]),
            make_cube([-5.4, 4.9, 4.3], [10.8, 1.2, 1.1], "gyro_neon_purple", rotation=[24, 0, 0], pivot=[0, 5.5, 0]),
        ]},
        {"name": "ring_b", "parent": "root", "pivot": [0, 5.5, 0], "cubes": [
            make_cube([-5.0, 9.4, -0.6], [10.0, 1.1, 1.2], "gyro_neon_purple", rotation=[0, 32, -26], pivot=[0, 5.5, 0]),
            make_cube([-5.0, 0.5, -0.6], [10.0, 1.1, 1.2], "gyro_neon_purple", rotation=[0, 32, -26], pivot=[0, 5.5, 0]),
            make_cube([-5.0, 1.6, -0.6], [1.1, 7.8, 1.2], "gyro_neon_purple", rotation=[0, 32, -26], pivot=[0, 5.5, 0]),
            make_cube([3.9, 1.6, -0.6], [1.1, 7.8, 1.2], "gyro_neon_purple", rotation=[0, 32, -26], pivot=[0, 5.5, 0]),
        ]},
    ]))

    # Variant 17: Cohete Tormenta Tesla (cilindro metalico + bobinas de cobre + aros azul electrico + punta pararrayos)
    geos.append(make_geo("geometry.fcx_pc_cohete_tormenta", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-3.2, 0.0, -3.2], [6.4, 1.5, 6.4], "dark_steel"),
            make_cube([-2.6, 1.5, -2.6], [5.2, 7.6, 5.2], {"side": "tesla_ring_blue", "up": "dark_steel", "down": "dark_steel"}),
            make_cube([-4.2, 0.4, -0.7], [1.6, 3.6, 1.4], "tesla_ring_blue", rotation=[0, 0, -18], pivot=[-2.6, 0.8, 0]),
            make_cube([2.6, 0.4, -0.7], [1.6, 3.6, 1.4], "tesla_ring_blue", rotation=[0, 0, 18], pivot=[2.6, 0.8, 0]),
            make_cube([-0.7, 0.4, -4.2], [1.4, 3.6, 1.6], "tesla_ring_blue", rotation=[-18, 0, 0], pivot=[0, 0.8, -2.6]),
            make_cube([-0.7, 0.4, 2.6], [1.4, 3.6, 1.6], "tesla_ring_blue", rotation=[18, 0, 0], pivot=[0, 0.8, 2.6]),
        ]},
        {"name": "coils", "parent": "root", "pivot": [0, 6.0, 0], "cubes": [
            make_cube([-3.1, 2.4, -3.1], [6.2, 2.2, 6.2], "tesla_copper"),
            make_cube([-3.1, 5.8, -3.1], [6.2, 2.2, 6.2], "tesla_copper"),
            make_cube([-3.4, 4.7, -3.4], [6.8, 1.0, 6.8], "tesla_ring_blue"),
            make_cube([-3.4, 8.1, -3.4], [6.8, 1.0, 6.8], "tesla_ring_blue"),
        ]},
        {"name": "spark", "parent": "root", "pivot": [0, 11.2, 0], "cubes": [
            make_cube([-1.6, 9.1, -1.6], [3.2, 1.8, 3.2], "lightning_rod_tip"),
            make_cube([-0.7, 10.9, -0.7], [1.4, 3.6, 1.4], "lightning_rod_tip"),
        ]},
    ]))

    # Variant 18: Bomba Sismica (carga octogonal pesada de basalto/acero + grietas naranja + piston inferior)
    geos.append(make_geo("geometry.fcx_pc_bomba_sismica", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-4.8, 2.4, -3.4], [9.6, 6.8, 6.8], "basalt_cracked"),
            make_cube([-3.4, 2.4, -4.8], [6.8, 6.8, 9.6], "basalt_cracked"),
            make_cube([-5.2, 4.8, -5.2], [10.4, 1.4, 10.4], "iron_band"),
            make_cube([-4.0, 9.2, -4.0], [8.0, 1.6, 8.0], {"side": "hazard_stripe", "up": "basalt_cracked", "down": "dark_steel"}),
        ]},
        {"name": "piston", "parent": "root", "pivot": [0, 1.2, 0], "cubes": [
            make_cube([-3.6, 0.0, -3.6], [7.2, 1.4, 7.2], "seismic_piston"),
            make_cube([-2.0, 1.4, -2.0], [4.0, 1.4, 4.0], "seismic_piston"),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 10.8, 0], "cubes": [
            make_cube([-0.7, 10.8, -0.7], [1.4, 2.2, 1.4], "fuse_braid"),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0, 13.0, 0], "cubes": [
            make_cube([-1.0, 12.6, -1.0], [2.0, 1.8, 2.0], "spark_glow"),
        ]},
    ]))

    # Variant 19: Tornado de Fuego (turbina cilindrica negra/carmesi + rejillas espiral + nucleo igneo)
    geos.append(make_geo("geometry.fcx_pc_tornado_fuego", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-4.6, 0.0, -4.6], [9.2, 1.8, 9.2], {"side": "hazard_stripe", "up": "dark_steel", "down": "dark_steel"}),
            make_cube([-4.2, 10.6, -4.2], [8.4, 1.8, 8.4], {"side": "crimson_wrap", "up": "fire_core_blaze", "down": "dark_steel"}),
        ]},
        {"name": "turbine", "parent": "root", "pivot": [0, 6.2, 0], "cubes": [
            make_cube([-3.8, 1.8, -3.8], [7.6, 8.8, 7.6], {"side": "turbine_spiral", "up": "fire_core_blaze", "down": "dark_steel"}),
            make_cube([-4.8, 3.0, -1.4], [1.4, 6.2, 2.8], "crimson_wrap", rotation=[0, 0, -14], pivot=[-3.8, 6.0, 0]),
            make_cube([3.4, 3.0, -1.4], [1.4, 6.2, 2.8], "crimson_wrap", rotation=[0, 0, 14], pivot=[3.8, 6.0, 0]),
            make_cube([-1.4, 3.0, -4.8], [2.8, 6.2, 1.4], "crimson_wrap", rotation=[-14, 0, 0], pivot=[0, 6.0, -3.8]),
            make_cube([-1.4, 3.0, 3.4], [2.8, 6.2, 1.4], "crimson_wrap", rotation=[14, 0, 0], pivot=[0, 6.0, 3.8]),
        ]},
        {"name": "spark", "parent": "root", "pivot": [0, 12.8, 0], "cubes": [
            make_cube([-1.8, 12.4, -1.8], [3.6, 2.2, 3.6], "fire_core_blaze"),
        ]},
    ]))

    # Variant 20: Rayo Orbital (tripode tactico futurista con patas ancladas al chasis + lente dorado/cian)
    geos.append(make_geo("geometry.fcx_pc_rayo_orbital", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-6.4, 0.0, -5.6], [2.0, 7.6, 2.0], "dark_steel", rotation=[24, 0, -24], pivot=[-5.4, 0.0, -4.6]),
            make_cube([4.4, 0.0, -5.6], [2.0, 7.6, 2.0], "dark_steel", rotation=[24, 0, 24], pivot=[5.4, 0.0, -4.6]),
            make_cube([-1.0, 0.0, 4.6], [2.0, 7.6, 2.0], "dark_steel", rotation=[-26, 0, 0], pivot=[0.0, 0.0, 5.6]),
            # Zapatas metalicas del tripode en el suelo
            make_cube([-6.8, 0.0, -6.0], [2.8, 1.0, 2.8], "iron_band"),
            make_cube([4.0, 0.0, -6.0], [2.8, 1.0, 2.8], "iron_band"),
            make_cube([-1.4, 0.0, 4.2], [2.8, 1.0, 2.8], "iron_band"),
            make_cube([-4.2, 5.4, -4.2], [8.4, 3.0, 8.4], "titanium_hull"),
            make_cube([-4.6, 6.2, -4.6], [9.2, 1.2, 9.2], "gold_trim"),
        ]},
        {"name": "lens", "parent": "root", "pivot": [0, 9.6, 0], "cubes": [
            make_cube([-3.2, 8.4, -3.2], [6.4, 2.0, 6.4], {"side": "gold_trim", "up": "orbital_lens", "down": "dark_steel"}),
            make_cube([-1.6, 7.2, -4.4], [3.2, 2.2, 1.0], "c4_panel"),
        ]},
        {"name": "beam_emitter", "parent": "lens", "pivot": [0, 10.4, 0], "cubes": [
            make_cube([-1.8, 10.4, -1.8], [3.6, 1.8, 3.6], "orbital_lens"),
        ]},
    ]))

    # Variant 21: Bomba Antigravedad (octaedro cristalino esmeralda/turquesa dentro de jaula metalica)
    geos.append(make_geo("geometry.fcx_pc_bomba_antigravedad", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": []},
        {"name": "cage", "parent": "root", "pivot": [0, 6.0, 0], "cubes": [
            make_cube([-4.2, 0.0, -4.2], [8.4, 1.2, 8.4], "cage_alloy"),
            make_cube([-4.2, 10.8, -4.2], [8.4, 1.2, 8.4], "cage_alloy"),
            make_cube([-4.2, 1.2, -4.2], [1.2, 9.6, 1.2], "cage_alloy"),
            make_cube([3.0, 1.2, -4.2], [1.2, 9.6, 1.2], "cage_alloy"),
            make_cube([-4.2, 1.2, 3.0], [1.2, 9.6, 1.2], "cage_alloy"),
            make_cube([3.0, 1.2, 3.0], [1.2, 9.6, 1.2], "cage_alloy"),
        ]},
        {"name": "crystal", "parent": "root", "pivot": [0, 6.0, 0], "cubes": [
            make_cube([-2.4, 3.6, -2.4], [4.8, 4.8, 4.8], "antigrav_crystal", rotation=[45, 0, 45], pivot=[0, 6.0, 0]),
            make_cube([-1.8, 2.4, -1.8], [3.6, 7.2, 3.6], "antigrav_crystal"),
        ]},
    ]))

    # Variant 22: Geiser de Magma (cono volcanico acorazado de piedra oscura + chimenea de lava brillante)
    geos.append(make_geo("geometry.fcx_pc_geiser_magma", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-6.0, 0.0, -6.0], [12.0, 2.8, 12.0], {"side": "volcanic_rock", "up": "iron_band", "down": "dark_steel"}),
            make_cube([-4.8, 2.8, -4.8], [9.6, 3.4, 9.6], {"side": "volcanic_rock", "up": "iron_band", "down": "volcanic_rock"}),
            make_cube([-3.6, 6.2, -3.6], [7.2, 3.4, 7.2], {"side": "basalt_cracked", "up": "lava_chimney", "down": "volcanic_rock"}),
            # Contrafuertes metalicos blindando el cono
            make_cube([-5.8, 1.0, -1.2], [1.8, 6.4, 2.4], "iron_band", rotation=[0, 0, 20], pivot=[-4.8, 1.0, 0]),
            make_cube([4.0, 1.0, -1.2], [1.8, 6.4, 2.4], "iron_band", rotation=[0, 0, -20], pivot=[4.8, 1.0, 0]),
            make_cube([-1.2, 1.0, -5.8], [2.4, 6.4, 1.8], "iron_band", rotation=[20, 0, 0], pivot=[0, 1.0, -4.8]),
            make_cube([-1.2, 1.0, 4.0], [2.4, 6.4, 1.8], "iron_band", rotation=[-20, 0, 0], pivot=[0, 1.0, 4.8]),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 9.6, 0], "cubes": [
            make_cube([-2.4, 9.4, -2.4], [4.8, 1.4, 4.8], {"side": "volcanic_rock", "up": "lava_chimney", "down": "lava_chimney"}),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0, 11.2, 0], "cubes": [
            make_cube([-1.4, 10.8, -1.4], [2.8, 2.0, 2.8], "lava_chimney"),
        ]},
    ]))

    # Variant 23: Esfera de Plasma (orbe facetado verde acido / magenta neon + aros energeticos)
    geos.append(make_geo("geometry.fcx_pc_esfera_plasma", [
        {"name": "root", "pivot": [0, 5.2, 0], "cubes": []},
        {"name": "orb", "parent": "root", "pivot": [0, 5.2, 0], "cubes": [
            make_cube([-3.0, 2.2, -3.0], [6.0, 6.0, 6.0], "plasma_acid_facet"),
            make_cube([-3.6, 3.0, -2.2], [7.2, 4.4, 4.4], "plasma_acid_facet"),
            make_cube([-2.2, 3.0, -3.6], [4.4, 4.4, 7.2], "plasma_acid_facet"),
        ]},
        {"name": "rings", "parent": "root", "pivot": [0, 5.2, 0], "cubes": [
            make_cube([-4.6, 4.6, -4.6], [9.2, 1.2, 9.2], "plasma_magenta_ring", rotation=[20, 0, -20], pivot=[0, 5.2, 0]),
            make_cube([-4.4, 4.6, -4.4], [8.8, 1.2, 8.8], "plasma_magenta_ring", rotation=[-20, 45, 20], pivot=[0, 5.2, 0]),
        ]},
    ]))

    # Variant 24: Enjambre de Cohetes (capsula ojival amarilla/negra con 6 bocas de micro-misiles visibles)
    geos.append(make_geo("geometry.fcx_pc_enjambre_cohetes", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-4.0, 0.0, -4.0], [8.0, 1.8, 8.0], "dark_steel"),
            # 4 aletas estabilizadoras amarillas/negras
            make_cube([-5.4, 0.4, -0.8], [1.8, 3.8, 1.6], "hazard_stripe", rotation=[0, 0, 16], pivot=[-3.6, 0.8, 0]),
            make_cube([3.6, 0.4, -0.8], [1.8, 3.8, 1.6], "hazard_stripe", rotation=[0, 0, -16], pivot=[3.6, 0.8, 0]),
        ]},
        {"name": "body", "parent": "root", "pivot": [0, 6.0, 0], "cubes": [
            # Capsula ojival amarilla/negra escalonada
            make_cube([-3.6, 1.8, -3.6], [7.2, 5.6, 7.2], {
                "north": "swarm_pod_yellow", "south": "swarm_pod_yellow",
                "east": "hazard_stripe", "west": "hazard_stripe",
                "up": "dark_steel", "down": "dark_steel",
            }),
            make_cube([-3.1, 7.4, -3.1], [6.2, 2.4, 6.2], {
                "north": "swarm_pod_yellow", "south": "swarm_pod_yellow",
                "east": "swarm_pod_yellow", "west": "swarm_pod_yellow",
                "up": "swarm_muzzle_6", "down": "dark_steel",
            }),
            # Cabeza ojival estrechada con placa de 6 bocas separadas
            make_cube([-2.7, 9.8, -2.7], [5.4, 1.4, 5.4], {
                "north": "swarm_muzzle_6", "south": "swarm_muzzle_6",
                "east": "dark_steel", "west": "dark_steel",
                "up": "swarm_muzzle_6", "down": "dark_steel",
            }),
            # 6 micro-ojivas bien separadas sobresaliendo arriba
            make_cube([-2.2, 11.2, -2.2], [0.9, 1.7, 0.9], "crimson_wrap"),
            make_cube([1.3, 11.2, -2.2], [0.9, 1.7, 0.9], "crimson_wrap"),
            make_cube([-2.2, 11.2, -0.45], [0.9, 1.7, 0.9], "crimson_wrap"),
            make_cube([1.3, 11.2, -0.45], [0.9, 1.7, 0.9], "crimson_wrap"),
            make_cube([-2.2, 11.2, 1.3], [0.9, 1.7, 0.9], "crimson_wrap"),
            make_cube([1.3, 11.2, 1.3], [0.9, 1.7, 0.9], "crimson_wrap"),
        ]},
        {"name": "spark", "parent": "body", "pivot": [0, 13.4, 0], "cubes": [
            make_cube([-1.0, 13.2, -1.0], [2.0, 1.4, 2.0], "spark_glow"),
        ]},
    ]))

    # Variant 25: Bateria Supernova · 300 Tiros Exoticos (~2.0 x 1.35 bloques: ancho 32 [-16..16], alto 21.6)
    super_cubes = [
        # Plataforma monumental obsidiana/titanio con borde peligro neon
        make_cube([-16.0, 0.0, -11.0], [32.0, 2.8, 22.0], {"side": "hazard_stripe", "up": "obsidian_armor", "down": "dark_steel"}),
        # Bunker central de obsidiana y titanio
        make_cube([-14.6, 2.8, -9.8], [29.2, 10.6, 19.6], {
            "north": "obsidian_armor", "south": "obsidian_armor",
            "east": "titanium_hull", "west": "titanium_hull",
            "up": "titanium_hull", "down": "dark_steel",
        }),
        # Marcos superior de titanio dorado
        make_cube([-15.2, 12.6, -10.4], [30.4, 1.4, 20.8], "titanium_hull"),
        # Placa frontal pixel-art "300" (y trasera consola C4/calavera para evitar espejo en back-face)
        make_cube([-4.2, 4.2, -10.8], [8.4, 7.6, 1.1], "supernova_plate_300"),
        make_cube([-4.2, 4.2, 9.7], [8.4, 7.6, 1.1], "c4_panel"),
        make_cube([-11.6, 4.6, -10.4], [5.8, 6.4, 0.9], "apoc_flame_skull"),
        make_cube([5.8, 4.6, -10.4], [5.8, 6.4, 0.9], "apoc_flame_skull"),
        make_cube([-11.6, 4.6, 9.5], [5.8, 6.4, 0.9], "apoc_flame_skull"),
        make_cube([5.8, 4.6, 9.5], [5.8, 6.4, 0.9], "apoc_flame_skull"),
        # Pedestal del nucleo central despejado
        make_cube([-3.0, 14.0, -3.0], [6.0, 1.4, 6.0], "titanium_hull"),
    ]
    # 3 racks de morteros en abanico (bancos laterales 2x3 + banco central 4 tubos alrededor del nucleo = 16 bocas sin solapar core)
    for bank_idx, (bx, tilt_z) in enumerate([(-9.8, -15.0), (0.0, 0.0), (9.8, 15.0)]):
        lx_list = (-2.4, 0.2) if bank_idx != 1 else (-3.6, 1.2)
        lz_list = (-5.2, -1.4, 2.4) if bank_idx != 1 else (-5.2, 2.8)
        for lx in lx_list:
            for lz in lz_list:
                tilt_x = lz * 2.0
                super_cubes.append(
                    make_cube(
                        [bx + lx, 14.0, lz],
                        [2.4, 6.4, 2.4],
                        {"side": "supernova_mortar_tube" if bank_idx != 1 else "apoc_tube_gold", "up": "tube_mouth", "down": "dark_steel"},
                        rotation=[tilt_x, 0, tilt_z],
                        pivot=[bx + lx + 1.2, 14.0, lz + 1.2],
                    )
                )
    geos.append(make_geo("geometry.fcx_pc_bateria_supernova_300", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": super_cubes},
        {"name": "coils", "parent": "root", "pivot": [0, 8.0, 0], "cubes": [
            # 4 bobinas neon cian/magenta en esquinas
            make_cube([-16.2, 2.4, -11.2], [3.0, 12.2, 3.0], "supernova_neon_coil"),
            make_cube([13.2, 2.4, -11.2], [3.0, 12.2, 3.0], "supernova_neon_coil"),
            make_cube([-16.2, 2.4, 8.2], [3.0, 12.2, 3.0], "supernova_neon_coil"),
            make_cube([13.2, 2.4, 8.2], [3.0, 12.2, 3.0], "supernova_neon_coil"),
        ]},
        {"name": "core", "parent": "root", "pivot": [0, 17.5, 0], "cubes": [
            # Nucleo central brillante flotando entre los racks
            make_cube([-2.4, 15.2, -2.4], [4.8, 4.8, 4.8], "supernova_core"),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 14.6, -9.2], "cubes": [
            make_cube([-0.8, 14.0, -9.8], [1.6, 2.4, 1.6], "fuse_braid"),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0, 16.6, -9.2], "cubes": [
            make_cube([-1.2, 16.2, -10.2], [2.4, 2.2, 2.4], "supernova_core"),
        ]},
    ], bounds=(36.0, 26.0)))

    # --- FASE 4A VARIANTES 3D (variant 26..34) ---

    # Variant 26: Rueda Catalina Pirotecnica 3D (poste madera reforzado + rueda octogonal giratoria hueso 'wheel' + 8 cartuchos)
    catalina_wheel_cubes = [
        # Cubo central dorado de eje
        make_cube([-1.6, 10.0, -3.2], [3.2, 3.2, 2.0], "gold_trim"),
        # 4 rayos cruzados en X y +
        make_cube([-5.8, 10.9, -2.8], [11.6, 1.4, 1.2], "catalina_wheel_red"),
        make_cube([-0.7, 5.8, -2.8], [1.4, 11.6, 1.2], "catalina_wheel_red"),
        make_cube([-5.4, 10.9, -2.7], [10.8, 1.2, 1.0], "gold_trim", rotation=[0, 0, 45], pivot=[0.0, 11.6, -2.2]),
        make_cube([-5.4, 10.9, -2.7], [10.8, 1.2, 1.0], "gold_trim", rotation=[0, 0, -45], pivot=[0.0, 11.6, -2.2]),
    ]
    for si in range(8):
        ang_deg = si * 45.0
        ang_rad = math.radians(ang_deg)
        rx = math.cos(ang_rad) * 5.6
        ry = 11.6 + math.sin(ang_rad) * 5.6
        # Segmento del aro octogonal
        catalina_wheel_cubes.append(
            make_cube([rx - 1.5, ry - 0.7, -3.0], [3.0, 1.4, 1.6], "catalina_wheel_red", rotation=[0, 0, ang_deg + 90.0], pivot=[rx, ry, -2.2])
        )
        # Cartucho pirotecnico tangencial rojo/oro con punta chispeante
        tx = math.cos(ang_rad) * 6.8
        ty = 11.6 + math.sin(ang_rad) * 6.8
        catalina_wheel_cubes.append(
            make_cube([tx - 1.6, ty - 0.85, -3.1], [3.2, 1.7, 1.8], "crimson_wrap" if si % 2 == 0 else "gold_trim", rotation=[0, 0, ang_deg + 90.0], pivot=[tx, ty, -2.2])
        )
        if si % 2 == 0:
            sx = math.cos(ang_rad + 0.28) * 7.2
            sy = 11.6 + math.sin(ang_rad + 0.28) * 7.2
            catalina_wheel_cubes.append(
                make_cube([sx - 0.7, sy - 0.7, -2.9], [1.4, 1.4, 1.4], "spark_glow")
            )
    geos.append(make_geo("geometry.fcx_pc_rueda_catalina", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            # Base pesada de madera reforzada
            make_cube([-4.8, 0.0, -2.6], [9.6, 1.6, 5.2], {"side": "iron_band", "up": "catalina_wood", "down": "dark_steel"}),
            make_cube([-1.6, 1.6, -0.4], [3.2, 12.2, 2.2], "catalina_wood"),
            make_cube([-2.0, 10.2, -1.6], [4.0, 2.8, 3.6], "iron_band"),
            make_cube([-1.0, 1.4, -1.6], [2.0, 4.4, 1.4], "catalina_wood", rotation=[-24, 0, 0], pivot=[0.0, 1.4, -1.2]),
        ]},
        {"name": "wheel", "parent": "root", "pivot": [0.0, 11.6, -2.2], "cubes": catalina_wheel_cubes},
    ], bounds=(22.0, 22.0)))

    # Variant 27: Dragon de Fuego Chino 3D (huesos articulados head, body, tail en rojo carmesi + oro + cuernos neon)
    geos.append(make_geo("geometry.fcx_pc_dragon_fuego", [
        {"name": "root", "pivot": [0, 6.2, 0], "cubes": []},
        {"name": "body", "parent": "root", "pivot": [0, 6.2, 0], "cubes": [
            make_cube([-2.6, 4.2, -3.6], [5.2, 4.2, 7.6], {"side": "dragon_scales", "up": "gold_trim", "down": "crimson_wrap"}),
            # Cresta dorsal dorada/neon
            make_cube([-0.6, 8.4, -2.8], [1.2, 2.0, 5.8], "dragon_neon_horn"),
            # Aletas laterales
            make_cube([-4.8, 5.4, -2.2], [2.4, 1.0, 3.8], "dragon_neon_horn", rotation=[0, -24, 12], pivot=[-2.6, 5.9, -0.4]),
            make_cube([2.4, 5.4, -2.2], [2.4, 1.0, 3.8], "dragon_neon_horn", rotation=[0, 24, -12], pivot=[2.6, 5.9, -0.4]),
        ]},
        {"name": "head", "parent": "root", "pivot": [0, 6.4, -3.6], "cubes": [
            make_cube([-3.2, 4.0, -9.4], [6.4, 5.4, 5.8], {
                "north": "dragon_face", "south": "dragon_scales",
                "east": "dragon_scales", "west": "dragon_scales",
                "up": "gold_trim", "down": "crimson_wrap",
            }),
            # Hocico y mandibula dorada
            make_cube([-2.4, 3.5, -11.4], [4.8, 2.2, 2.2], {"north": "dragon_face", "side": "crimson_wrap", "up": "gold_trim", "down": "gold_trim"}),
            # Cuernos neon curvados hacia atras/arriba
            make_cube([-3.4, 9.0, -6.6], [1.4, 3.8, 1.4], "dragon_neon_horn", rotation=[26, 0, -22], pivot=[-2.7, 9.0, -5.9]),
            make_cube([2.0, 9.0, -6.6], [1.4, 3.8, 1.4], "dragon_neon_horn", rotation=[26, 0, 22], pivot=[2.7, 9.0, -5.9]),
            # Bigotes/orejas laterales
            make_cube([-4.6, 6.0, -8.2], [1.6, 1.2, 2.6], "dragon_neon_horn"),
            make_cube([3.0, 6.0, -8.2], [1.6, 1.2, 2.6], "dragon_neon_horn"),
        ]},
        {"name": "tail", "parent": "body", "pivot": [0, 6.2, 4.0], "cubes": [
            make_cube([-2.0, 4.6, 4.0], [4.0, 3.4, 3.8], "dragon_scales"),
            make_cube([-1.4, 5.0, 7.8], [2.8, 2.6, 2.4], "dark_steel"),
            make_cube([-1.0, 5.2, 10.2], [2.0, 2.2, 2.2], "fire_core_blaze"),
        ]},
    ], bounds=(24.0, 18.0)))

    # Variant 28: Prisma Laser Mortal 3D (base oscura flotante + 4 lentes emisores + hueso 'crystal' octaedro)
    geos.append(make_geo("geometry.fcx_pc_prisma_laser", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            # Base flotante oscura con borde dorado
            make_cube([-4.6, 0.0, -4.6], [9.2, 1.8, 9.2], {"side": "gold_trim", "up": "obsidian_armor", "down": "dark_steel"}),
            make_cube([-3.6, 1.8, -3.6], [7.2, 1.2, 7.2], "obsidian_armor"),
            # 4 lentes emisores laterales montados en brazos cardinales
            make_cube([-6.0, 4.2, -1.3], [2.2, 2.6, 2.6], {"west": "prism_emitter", "side": "dark_steel", "up": "gold_trim"}),
            make_cube([3.8, 4.2, -1.3], [2.2, 2.6, 2.6], {"east": "prism_emitter", "side": "dark_steel", "up": "gold_trim"}),
            make_cube([-1.3, 4.2, -6.0], [2.6, 2.6, 2.2], {"north": "prism_emitter", "side": "dark_steel", "up": "gold_trim"}),
            make_cube([-1.3, 4.2, 3.8], [2.6, 2.6, 2.2], {"south": "prism_emitter", "side": "dark_steel", "up": "gold_trim"}),
            # Brazos de soporte
            make_cube([-4.8, 1.8, -0.8], [1.4, 3.0, 1.6], "iron_band", rotation=[0, 0, -14], pivot=[-4.0, 1.8, 0]),
            make_cube([3.4, 1.8, -0.8], [1.4, 3.0, 1.6], "iron_band", rotation=[0, 0, 14], pivot=[4.0, 1.8, 0]),
            make_cube([-0.8, 1.8, -4.8], [1.6, 3.0, 1.4], "iron_band", rotation=[14, 0, 0], pivot=[0, 1.8, -4.0]),
            make_cube([-0.8, 1.8, 3.4], [1.6, 3.0, 1.4], "iron_band", rotation=[-14, 0, 0], pivot=[0, 1.8, 4.0]),
        ]},
        {"name": "crystal", "parent": "root", "pivot": [0, 7.2, 0], "cubes": [
            # Octaedro prismatico cian-magenta
            make_cube([-2.4, 4.8, -2.4], [4.8, 4.8, 4.8], "prism_crystal", rotation=[45, 0, 45], pivot=[0, 7.2, 0]),
            make_cube([-1.8, 3.2, -1.8], [3.6, 8.0, 3.6], "prism_crystal"),
        ]},
    ]))

    # Variant 29: Cohete Doble Helice 3D (dos tubos espiralados cian y magenta unidos por abrazaderas de titanio)
    geos.append(make_geo("geometry.fcx_pc_cohete_helice", [
        {"name": "root", "pivot": [0, 4.5, 0], "cubes": []},
        {"name": "body", "parent": "root", "pivot": [0, 4.5, 0], "cubes": [
            # Nucleo central de titanio hacia -Z
            make_cube([-0.9, 3.6, -6.2], [1.8, 1.8, 12.0], "titanium_hull"),
            # Ojiva afilada adelante
            make_cube([-1.6, 2.9, -8.4], [3.2, 3.2, 2.4], "titanium_hull"),
            make_cube([-0.9, 3.6, -9.8], [1.8, 1.8, 1.4], "gold_trim"),
            # 3 abrazaderas de titanio
            make_cube([-3.0, 1.8, -4.4], [6.0, 5.4, 1.0], "iron_band"),
            make_cube([-3.0, 1.8, -0.5], [6.0, 5.4, 1.0], "iron_band"),
            make_cube([-3.0, 1.8, 3.4], [6.0, 5.4, 1.0], "iron_band"),
            # Aletas delta cian y magenta en cola
            make_cube([-5.0, 4.0, 2.8], [2.2, 1.0, 3.0], "helix_magenta", rotation=[0, -20, 0], pivot=[-2.8, 4.5, 4.3]),
            make_cube([2.8, 4.0, 2.8], [2.2, 1.0, 3.0], "helix_cyan", rotation=[0, 20, 0], pivot=[2.8, 4.5, 4.3]),
            # Tubo cian espiralado (4 tramos girando 90 grados por segmento)
            make_cube([1.2, 4.8, -5.8], [1.9, 1.9, 3.2], "helix_cyan", rotation=[0, 0, 18], pivot=[0, 4.5, -4.2]),
            make_cube([1.2, 2.3, -2.6], [1.9, 1.9, 3.2], "helix_cyan", rotation=[0, 0, 108], pivot=[0, 4.5, -1.0]),
            make_cube([-3.1, 2.3, 0.6], [1.9, 1.9, 3.2], "helix_cyan", rotation=[0, 0, 198], pivot=[0, 4.5, 2.2]),
            make_cube([-3.1, 4.8, 3.8], [1.9, 1.9, 2.6], "helix_cyan"),
            # Tubo magenta espiralado en fase opuesta (180 deg)
            make_cube([-3.1, 2.3, -5.8], [1.9, 1.9, 3.2], "helix_magenta", rotation=[0, 0, 18], pivot=[0, 4.5, -4.2]),
            make_cube([-3.1, 4.8, -2.6], [1.9, 1.9, 3.2], "helix_magenta", rotation=[0, 0, 108], pivot=[0, 4.5, -1.0]),
            make_cube([1.2, 4.8, 0.6], [1.9, 1.9, 3.2], "helix_magenta", rotation=[0, 0, 198], pivot=[0, 4.5, 2.2]),
            make_cube([1.2, 2.3, 3.8], [1.9, 1.9, 2.6], "helix_magenta"),
            # Toberas traseras
            make_cube([1.1, 2.6, 6.2], [1.5, 1.5, 1.4], "spark_glow"),
            make_cube([-2.6, 4.7, 6.2], [1.5, 1.5, 1.4], "spark_glow"),
        ]},
    ]))

    # Variant 30: Bomba de Esporas Toxicas 3D (jaula negra + nucleo verde acido + simbolo bio-peligro)
    geos.append(make_geo("geometry.fcx_pc_bomba_toxica", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-3.8, 0.0, -3.8], [7.6, 1.5, 7.6], "dark_steel"),
            # Nucleo verde acido luminoso
            make_cube([-3.0, 1.5, -3.0], [6.0, 7.4, 6.0], "toxic_acid_core"),
            # 4 barras negras de jaula protectora
            make_cube([-3.8, 1.5, -3.8], [1.2, 7.4, 1.2], "iron_band"),
            make_cube([2.6, 1.5, -3.8], [1.2, 7.4, 1.2], "iron_band"),
            make_cube([-3.8, 1.5, 2.6], [1.2, 7.4, 1.2], "iron_band"),
            make_cube([2.6, 1.5, 2.6], [1.2, 7.4, 1.2], "iron_band"),
            # Placas frontales y laterales bio-peligro
            make_cube([-2.5, 2.7, -3.9], [5.0, 5.0, 0.9], "biohazard_sign"),
            make_cube([-2.5, 2.7, 3.0], [5.0, 5.0, 0.9], "biohazard_sign"),
            make_cube([-3.8, 8.9, -3.8], [7.6, 1.5, 7.6], {"side": "hazard_stripe", "up": "biohazard_sign", "down": "dark_steel"}),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 10.4, 0], "cubes": [
            make_cube([-0.8, 10.4, -0.8], [1.6, 1.8, 1.6], "fuse_braid"),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0, 12.4, 0], "cubes": [
            make_cube([-1.1, 12.0, -1.1], [2.2, 1.8, 2.2], "toxic_acid_core"),
        ]},
    ]))

    # Variant 31: Orbe Lluvia de Meteoritos 3D (obsidiana agrietada + lava interior + anillo de brasas)
    geos.append(make_geo("geometry.fcx_pc_lluvia_meteoros", [
        {"name": "root", "pivot": [0, 5.8, 0], "cubes": [
            # Nucleo interno de lava brillante visible en grietas
            make_cube([-3.1, 2.6, -3.1], [6.2, 6.2, 6.2], "lava_chimney"),
            # Cascaron facetado de roca meteorica agrietada
            make_cube([-3.7, 3.3, -2.4], [7.4, 4.8, 4.8], "meteor_magma_rock"),
            make_cube([-2.4, 3.3, -3.7], [4.8, 4.8, 7.4], "meteor_magma_rock"),
            make_cube([-2.4, 2.0, -2.4], [4.8, 7.4, 4.8], "meteor_magma_rock"),
        ]},
        {"name": "ring", "parent": "root", "pivot": [0, 5.8, 0], "cubes": [
            # Anillo de brasas flotante inclinado
            make_cube([-5.4, 5.2, -5.4], [1.3, 1.2, 10.8], "fire_core_blaze", rotation=[22, 0, -18], pivot=[0, 5.8, 0]),
            make_cube([4.1, 5.2, -5.4], [1.3, 1.2, 10.8], "fire_core_blaze", rotation=[22, 0, -18], pivot=[0, 5.8, 0]),
            make_cube([-5.4, 5.2, -5.4], [10.8, 1.2, 1.3], "meteor_magma_rock", rotation=[22, 0, -18], pivot=[0, 5.8, 0]),
            make_cube([-5.4, 5.2, 4.1], [10.8, 1.2, 1.3], "meteor_magma_rock", rotation=[22, 0, -18], pivot=[0, 5.8, 0]),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 9.4, 0], "cubes": [
            make_cube([-0.6, 9.4, -0.6], [1.2, 2.0, 1.2], "fuse_braid"),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0, 11.4, 0], "cubes": [
            make_cube([-1.0, 11.0, -1.0], [2.0, 1.8, 2.0], "fire_core_blaze"),
        ]},
    ]))

    # Variant 32: Mina Catapulta Aerea 3D (placa acorazada + resorte 'spring' + plataforma 'plate' animados)
    geos.append(make_geo("geometry.fcx_pc_mina_catapulta", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-5.6, 0.0, -5.6], [11.2, 1.6, 11.2], {"side": "hazard_stripe", "up": "dark_steel", "down": "dark_steel"}),
            make_cube([-6.4, 0.0, -1.5], [1.2, 1.4, 3.0], "iron_band"),
            make_cube([5.2, 0.0, -1.5], [1.2, 1.4, 3.0], "iron_band"),
            make_cube([-1.5, 0.0, -6.4], [3.0, 1.4, 1.2], "iron_band"),
            make_cube([-1.5, 0.0, 5.2], [3.0, 1.4, 1.2], "iron_band"),
        ]},
        {"name": "spring", "parent": "root", "pivot": [0, 1.6, 0], "cubes": [
            make_cube([-2.8, 1.6, -2.8], [5.6, 3.0, 5.6], "catapult_spring"),
            make_cube([-1.4, 1.6, -1.4], [2.8, 3.0, 2.8], "iron_band"),
        ]},
        {"name": "plate", "parent": "spring", "pivot": [0, 4.6, 0], "cubes": [
            make_cube([-5.0, 4.6, -5.0], [10.0, 1.6, 10.0], {"side": "crimson_wrap", "up": "catapult_pad", "down": "dark_steel"}),
            make_cube([-2.0, 6.2, -2.0], [4.0, 0.6, 4.0], "gold_trim"),
        ]},
    ]))

    # Variant 33: Bomba Domino Rebotante 3D (esfera facetada naranja/negra + aros elasticos + nucleo amarillo)
    geos.append(make_geo("geometry.fcx_pc_bomba_domino", [
        {"name": "root", "pivot": [0, 5.0, 0], "cubes": [
            # Nucleo amarillo ardiente interior
            make_cube([-2.6, 2.4, -2.6], [5.2, 5.2, 5.2], "fire_core_blaze"),
            # Esfera facetada naranja/negra
            make_cube([-3.4, 2.8, -2.2], [6.8, 4.4, 4.4], "domino_shell"),
            make_cube([-2.2, 2.8, -3.4], [4.4, 4.4, 6.8], "domino_shell"),
            make_cube([-2.2, 1.6, -2.2], [4.4, 6.8, 4.4], "domino_shell"),
            # Aros de rebote elasticos cruzados
            make_cube([-4.3, 4.3, -4.3], [8.6, 1.4, 1.2], "domino_hoop", rotation=[18, 0, -18], pivot=[0, 5.0, 0]),
            make_cube([-4.3, 4.3, 3.1], [8.6, 1.4, 1.2], "domino_hoop", rotation=[18, 0, -18], pivot=[0, 5.0, 0]),
            make_cube([-4.3, 4.3, -4.3], [1.2, 1.4, 8.6], "domino_hoop", rotation=[-18, 0, 18], pivot=[0, 5.0, 0]),
            make_cube([3.1, 4.3, -4.3], [1.2, 1.4, 8.6], "domino_hoop", rotation=[-18, 0, 18], pivot=[0, 5.0, 0]),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 8.4, 0], "cubes": [
            make_cube([-0.6, 8.4, -0.6], [1.2, 2.0, 1.2], "fuse_braid"),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0, 10.4, 0], "cubes": [
            make_cube([-1.0, 10.0, -1.0], [2.0, 1.8, 2.0], "spark_glow"),
        ]},
    ]))

    # Variant 34: Bomba Crono Temporal 3D (marco base oro/obsidiana + hueso 'hourglass' giratorio con arena cian)
    geos.append(make_geo("geometry.fcx_pc_bomba_crono", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-4.4, 0.0, -4.4], [8.8, 1.4, 8.8], {"side": "gold_trim", "up": "obsidian_armor", "down": "dark_steel"}),
            make_cube([-4.6, 1.4, -0.7], [1.2, 11.4, 1.4], "obsidian_armor"),
            make_cube([3.4, 1.4, -0.7], [1.2, 11.4, 1.4], "obsidian_armor"),
            make_cube([-4.6, 12.6, -1.2], [9.2, 1.2, 2.4], "gold_trim"),
        ]},
        {"name": "hourglass", "parent": "root", "pivot": [0, 7.0, 0], "cubes": [
            # Tapas del reloj de arena
            make_cube([-2.8, 2.4, -2.8], [5.6, 1.2, 5.6], "gold_trim"),
            make_cube([-2.8, 10.4, -2.8], [5.6, 1.2, 5.6], "gold_trim"),
            # Ampollas cian con arena luminosa interior
            make_cube([-2.4, 3.6, -2.4], [4.8, 2.6, 4.8], "chrono_hourglass"),
            make_cube([-2.4, 7.8, -2.4], [4.8, 2.6, 4.8], "chrono_hourglass"),
            # Cintura estrecha + hilo luminoso de arena cian
            make_cube([-1.2, 6.2, -1.2], [2.4, 1.6, 2.4], "chrono_sand_cyan"),
            make_cube([-1.8, 3.8, -1.8], [3.6, 1.2, 3.6], "chrono_sand_cyan"),
            make_cube([-1.8, 8.2, -1.8], [3.6, 1.2, 3.6], "chrono_sand_cyan"),
            # 4 varillas doradas del reloj
            make_cube([-2.6, 3.6, -2.6], [0.7, 6.8, 0.7], "gold_trim"),
            make_cube([1.9, 3.6, -2.6], [0.7, 6.8, 0.7], "gold_trim"),
            make_cube([-2.6, 3.6, 1.9], [0.7, 6.8, 0.7], "gold_trim"),
            make_cube([1.9, 3.6, 1.9], [0.7, 6.8, 0.7], "gold_trim"),
        ]},
    ]))

    # --- FASE 4B VARIANTES 3D (variant 35..43 · Hito 50 Explosivos) ---

    # Variant 35: Dron Kamikaze Tactico 3D (chasis negro/rojo, lente cian prominente, carga explosiva roja, 4 rotores animados)
    geos.append(make_geo("geometry.fcx_pc_dron_kamikaze", [
        {"name": "root", "pivot": [0, 5.5, 0], "cubes": [
            make_cube([-2.8, 4.4, -3.2], [5.6, 2.6, 6.4], {"north": "drone_optic", "south": "drone_chassis", "side": "drone_chassis", "up": "drone_chassis", "down": "dark_steel"}),
            make_cube([-2.0, 4.6, -4.4], [4.0, 2.2, 1.4], {"north": "drone_optic", "side": "dark_steel", "up": "drone_chassis", "down": "dark_steel"}),
            make_cube([-2.2, 1.4, -2.2], [4.4, 3.0, 4.4], {"side": "crimson_wrap", "up": "iron_band", "down": "barrel_skull"}),
            make_cube([-0.7, 0.5, -0.7], [1.4, 0.9, 1.4], "spark_glow"),
            make_cube([-6.0, 5.4, -5.8], [3.6, 1.0, 1.2], "drone_chassis", rotation=[0, -45, 0], pivot=[-2.8, 5.9, -2.8]),
            make_cube([2.4, 5.4, -5.8], [3.6, 1.0, 1.2], "drone_chassis", rotation=[0, 45, 0], pivot=[2.8, 5.9, -2.8]),
            make_cube([-6.0, 5.4, 4.6], [3.6, 1.0, 1.2], "drone_chassis", rotation=[0, 45, 0], pivot=[-2.8, 5.9, 2.8]),
            make_cube([2.4, 5.4, 4.6], [3.6, 1.0, 1.2], "drone_chassis", rotation=[0, -45, 0], pivot=[2.8, 5.9, 2.8]),
            make_cube([-6.2, 5.2, -6.2], [2.0, 2.0, 2.0], "iron_band"),
            make_cube([4.2, 5.2, -6.2], [2.0, 2.0, 2.0], "iron_band"),
            make_cube([-6.2, 5.2, 4.2], [2.0, 2.0, 2.0], "iron_band"),
            make_cube([4.2, 5.2, 4.2], [2.0, 2.0, 2.0], "iron_band"),
        ]},
        {"name": "rotors", "parent": "root", "pivot": [0.0, 7.6, 0.0], "cubes": []},
        {"name": "rotor_fl", "parent": "rotors", "pivot": [-5.2, 7.5, -5.2], "cubes": [
            make_cube([-8.0, 7.2, -5.8], [5.6, 0.5, 1.2], "drone_rotor"),
            make_cube([-5.8, 7.2, -8.0], [1.2, 0.5, 5.6], "drone_rotor"),
        ]},
        {"name": "rotor_fr", "parent": "rotors", "pivot": [5.2, 7.5, -5.2], "cubes": [
            make_cube([2.4, 7.2, -5.8], [5.6, 0.5, 1.2], "drone_rotor"),
            make_cube([4.6, 7.2, -8.0], [1.2, 0.5, 5.6], "drone_rotor"),
        ]},
        {"name": "rotor_bl", "parent": "rotors", "pivot": [-5.2, 7.5, 5.2], "cubes": [
            make_cube([-8.0, 7.2, 4.6], [5.6, 0.5, 1.2], "drone_rotor"),
            make_cube([-5.8, 7.2, 2.4], [1.2, 0.5, 5.6], "drone_rotor"),
        ]},
        {"name": "rotor_br", "parent": "rotors", "pivot": [5.2, 7.5, 5.2], "cubes": [
            make_cube([2.4, 7.2, 4.6], [5.6, 0.5, 1.2], "drone_rotor"),
            make_cube([4.6, 7.2, 2.4], [1.2, 0.5, 5.6], "drone_rotor"),
        ]},
    ], bounds=(24.0, 16.0)))

    # Variant 36: Bomba Portal de Caos 3D (marco obsidiana con runas + hueso 'core' giratorio purpura/magenta)
    geos.append(make_geo("geometry.fcx_pc_bomba_portal", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-5.2, 0.0, -3.2], [10.4, 1.6, 6.4], "portal_runes"),
            make_cube([-5.8, 1.6, -1.4], [2.0, 10.6, 2.8], "portal_runes"),
            make_cube([3.8, 1.6, -1.4], [2.0, 10.6, 2.8], "portal_runes"),
            make_cube([-4.8, 12.2, -1.4], [9.6, 2.0, 2.8], "portal_runes"),
            make_cube([-6.6, 5.0, -1.0], [1.4, 3.6, 2.0], "gyro_neon_purple"),
            make_cube([5.2, 5.0, -1.0], [1.4, 3.6, 2.0], "gyro_neon_purple"),
        ]},
        {"name": "core", "parent": "root", "pivot": [0, 7.0, 0], "cubes": [
            make_cube([-2.8, 4.2, -1.2], [5.6, 5.6, 2.4], "portal_vortex_core"),
            make_cube([-2.0, 5.0, -2.0], [4.0, 4.0, 4.0], "portal_vortex_core", rotation=[0, 45, 45], pivot=[0, 7.0, 0]),
        ]},
    ], bounds=(22.0, 22.0)))

    # Variant 37: Torreta Pirotecnica 3D (tripode metalico fijo + cabezal giratorio 'turret_head' con 4 canones oro/rojo + mira laser)
    geos.append(make_geo("geometry.fcx_pc_torreta_pirotecnica", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-1.2, 0.0, -6.2], [2.4, 7.0, 1.8], "iron_band", rotation=[-24, 0, 0], pivot=[0.0, 6.8, -1.0]),
            make_cube([-5.8, 0.0, 3.2], [2.2, 7.0, 1.8], "iron_band", rotation=[20, 45, 0], pivot=[-1.0, 6.8, 1.0]),
            make_cube([3.6, 0.0, 3.2], [2.2, 7.0, 1.8], "iron_band", rotation=[20, -45, 0], pivot=[1.0, 6.8, 1.0]),
            make_cube([-2.8, 5.2, -2.8], [5.6, 3.0, 5.6], "turret_armored"),
            make_cube([-3.2, 8.0, -3.2], [6.4, 1.0, 6.4], "gold_trim"),
        ]},
        {"name": "turret_head", "parent": "root", "pivot": [0, 11.2, 0], "cubes": [
            make_cube([-3.6, 9.0, -3.8], [7.2, 4.6, 7.6], "turret_armored"),
            make_cube([-4.2, 9.6, 2.4], [8.4, 3.8, 3.4], "crimson_wrap"),
            make_cube([-1.2, 13.6, -2.6], [2.4, 1.8, 4.2], "dark_steel"),
            make_cube([-0.6, 14.0, -3.4], [1.2, 1.0, 1.0], "led_crimson"),
            make_cube([-2.8, 11.8, -9.2], [1.5, 1.5, 5.6], {"side": "turret_barrel_gold", "north": "tube_mouth", "south": "dark_steel"}),
            make_cube([1.3, 11.8, -9.2], [1.5, 1.5, 5.6], {"side": "turret_barrel_gold", "north": "tube_mouth", "south": "dark_steel"}),
            make_cube([-2.8, 9.5, -9.2], [1.5, 1.5, 5.6], {"side": "turret_barrel_gold", "north": "tube_mouth", "south": "dark_steel"}),
            make_cube([1.3, 9.5, -9.2], [1.5, 1.5, 5.6], {"side": "turret_barrel_gold", "north": "tube_mouth", "south": "dark_steel"}),
        ]},
    ], bounds=(24.0, 22.0)))

    # Variant 38: Pinata Explosiva Mexicana 3D (7 picos coloridos, hueso 'pinata_body' oscilante)
    geos.append(make_geo("geometry.fcx_pc_pinata_explosiva", [
        {"name": "root", "pivot": [0, 15.0, 0], "cubes": [
            make_cube([-0.6, 13.0, -0.6], [1.2, 3.6, 1.2], "fuse_braid"),
        ]},
        {"name": "pinata_body", "parent": "root", "pivot": [0, 13.0, 0], "cubes": [
            make_cube([-3.6, 4.6, -3.6], [7.2, 7.2, 7.2], "pinata_mexican"),
            make_cube([-5.8, 10.6, -1.6], [3.0, 4.2, 3.0], "pinata_cone", rotation=[0, 0, -28], pivot=[-4.3, 10.8, 0]),
            make_cube([2.8, 10.6, -1.6], [3.0, 4.2, 3.0], "pinata_cone", rotation=[0, 0, 28], pivot=[4.3, 10.8, 0]),
            make_cube([-7.8, 6.6, -1.5], [4.2, 3.0, 3.0], "pinata_cone"),
            make_cube([3.6, 6.6, -1.5], [4.2, 3.0, 3.0], "pinata_cone"),
            make_cube([-1.5, 6.6, -7.8], [3.0, 3.0, 4.2], "pinata_cone"),
            make_cube([-1.5, 6.6, 3.6], [3.0, 3.0, 4.2], "pinata_cone"),
            make_cube([-1.5, 0.4, -1.5], [3.0, 4.2, 3.0], "pinata_cone"),
        ]},
    ], bounds=(24.0, 24.0)))

    # Variant 39: Granada Cadena Tesla 3D (esfera cobre + 3 bobinas laterales + nucleo azul electrico brillante)
    geos.append(make_geo("geometry.fcx_pc_cadena_tesla", [
        {"name": "root", "pivot": [0, 4.5, 0], "cubes": [
            make_cube([-3.0, 1.4, -3.0], [6.0, 6.0, 6.0], "chain_tesla_core"),
            make_cube([-2.2, 7.4, -2.2], [4.4, 1.4, 4.4], "gold_trim"),
            make_cube([-0.6, 8.8, -0.6], [1.2, 1.6, 1.2], "fuse_braid"),
        ]},
        {"name": "coils", "parent": "root", "pivot": [0, 4.5, 0], "cubes": [
            make_cube([-1.4, 2.2, -5.2], [2.8, 4.4, 2.2], "chain_tesla_copper"),
            make_cube([-4.6, 2.2, 1.8], [2.6, 4.4, 2.4], "chain_tesla_copper", rotation=[0, 30, 0]),
            make_cube([2.0, 2.2, 1.8], [2.6, 4.4, 2.4], "chain_tesla_copper", rotation=[0, -30, 0]),
            make_cube([-3.5, 3.8, -3.5], [7.0, 1.2, 7.0], "chain_tesla_copper"),
        ]},
        {"name": "spark", "parent": "root", "pivot": [0, 10.6, 0], "cubes": [
            make_cube([-1.0, 10.2, -1.0], [2.0, 1.6, 2.0], "lightning_rod_tip"),
        ]},
    ]))

    # Variant 40: Disco Sierra Llameante 3D (hueso 'blade' plano rotatorio con dientes incandescentes + eje protector)
    blade_cubes = [
        make_cube([-4.6, 4.2, -4.6], [9.2, 1.2, 9.2], "sawblade_steel"),
        make_cube([-2.6, 3.8, -2.6], [5.2, 2.0, 5.2], "sawblade_blaze"),
    ]
    for di in range(8):
        ang = di * 45.0
        rad = math.radians(ang)
        tx = math.cos(rad) * 5.2
        tz = math.sin(rad) * 5.2
        blade_cubes.append(
            make_cube([tx - 1.3, 4.3, tz - 1.3], [2.6, 1.0, 2.6], "sawblade_blaze", rotation=[0, -ang + 25.0, 0], pivot=[tx, 4.8, tz])
        )
    geos.append(make_geo("geometry.fcx_pc_disco_sierra", [
        {"name": "root", "pivot": [0, 4.8, 0], "cubes": [
            make_cube([-1.6, 2.8, -1.6], [3.2, 4.0, 3.2], "dark_steel"),
            make_cube([-1.0, 6.8, -1.0], [2.0, 0.8, 2.0], "gold_trim"),
        ]},
        {"name": "blade", "parent": "root", "pivot": [0, 4.8, 0], "cubes": blade_cubes},
    ], bounds=(22.0, 14.0)))

    # Variant 41: Nucleo Ventisca Glacial 3D (cristal central + hueso 'cryo_ring' hexagonal giratorio con 6 picos helados)
    cryo_ring_cubes = [
        make_cube([-5.4, 6.4, -5.4], [10.8, 1.1, 1.5], "blizzard_frost_ring"),
        make_cube([-5.4, 6.4, 3.9], [10.8, 1.1, 1.5], "blizzard_frost_ring"),
    ]
    for ci in range(6):
        ang = ci * 60.0
        rad = math.radians(ang)
        cx = math.cos(rad) * 6.4
        cz = math.sin(rad) * 6.4
        cryo_ring_cubes.append(
            make_cube([cx - 1.0, 4.4, cz - 1.0], [2.0, 5.4, 2.0], "blizzard_crystal", rotation=[20, -ang, 0], pivot=[cx, 7.0, cz])
        )
    geos.append(make_geo("geometry.fcx_pc_ventisca_glacial", [
        {"name": "root", "pivot": [0, 7.0, 0], "cubes": [
            make_cube([-2.6, 3.2, -2.6], [5.2, 7.6, 5.2], "blizzard_crystal"),
            make_cube([-1.6, 1.6, -1.6], [3.2, 11.2, 3.2], "blizzard_frost_ring"),
        ]},
        {"name": "cryo_ring", "parent": "root", "pivot": [0, 7.0, 0], "cubes": cryo_ring_cubes},
    ], bounds=(24.0, 22.0)))

    # Variant 42: Canon Fiesta Confeti 3D (cilindro festivo dorado y multicolor + serpentinas + mecha dorada)
    geos.append(make_geo("geometry.fcx_pc_fiesta_confeti", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": [
            make_cube([-3.6, 0.0, -3.6], [7.2, 1.6, 7.2], {"side": "party_gold_bell", "up": "dark_steel", "down": "dark_steel"}),
            make_cube([-2.6, 1.8, -5.2], [5.2, 5.2, 9.6], {"north": "party_gold_bell", "south": "party_gold_bell", "side": "party_confetti_stripe"}, rotation=[28, 0, 0], pivot=[0, 4.4, -0.4]),
            make_cube([-3.2, 3.6, -6.4], [6.4, 6.0, 1.6], "party_gold_bell", rotation=[28, 0, 0], pivot=[0, 4.4, -0.4]),
            make_cube([-2.2, 6.2, -7.8], [1.4, 2.0, 2.0], "pinata_cone", rotation=[15, -20, 0]),
            make_cube([0.8, 6.6, -7.6], [1.4, 2.0, 2.0], "pinata_mexican", rotation=[22, 18, 0]),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 3.2, 4.6], "cubes": [
            make_cube([-0.6, 2.2, 4.2], [1.2, 2.2, 1.2], "fuse_braid"),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0, 4.6, 4.8], "cubes": [
            make_cube([-1.0, 4.2, 4.2], [2.0, 1.8, 2.0], "party_gold_bell"),
        ]},
    ], bounds=(20.0, 18.0)))

    # Variant 43: Bateria Armagedon 500 Tiros 3D (plataforma fortaleza ~2.2x1.45 bloques, 4 bancos canones, reactor central, placa '500')
    arma_cubes = [
        make_cube([-17.6, 0.0, -13.0], [35.2, 3.4, 26.0], {"side": "armageddon_fortress", "up": "titanium_hull", "down": "dark_steel"}),
        make_cube([-15.6, 3.4, -11.4], [31.2, 10.6, 22.8], {"side": "armageddon_fortress", "up": "obsidian_armor", "down": "dark_steel"}),
        make_cube([-16.2, 13.6, -12.0], [32.4, 1.6, 24.0], {"side": "gold_trim", "up": "obsidian_armor", "down": "dark_steel"}),
        make_cube([-5.8, 4.6, -12.4], [11.6, 8.2, 1.2], "armageddon_plate_500"),
        make_cube([-5.8, 4.6, 11.2], [11.6, 8.2, 1.2], "armageddon_plate_500"),
        make_cube([-16.6, 4.8, -4.4], [1.2, 7.6, 8.8], "apoc_flame_skull"),
        make_cube([15.4, 4.8, -4.4], [1.2, 7.6, 8.8], "apoc_flame_skull"),
        make_cube([-17.8, 3.2, -9.8], [2.0, 9.8, 4.8], "crimson_wrap", rotation=[0, 0, -12], pivot=[-16.8, 3.2, -7.4]),
        make_cube([-17.8, 3.2, 5.0], [2.0, 9.8, 4.8], "crimson_wrap", rotation=[0, 0, -12], pivot=[-16.8, 3.2, 7.4]),
        make_cube([15.8, 3.2, -9.8], [2.0, 9.8, 4.8], "crimson_wrap", rotation=[0, 0, 12], pivot=[16.8, 3.2, -7.4]),
        make_cube([15.8, 3.2, 5.0], [2.0, 9.8, 4.8], "crimson_wrap", rotation=[0, 0, 12], pivot=[16.8, 3.2, 7.4]),
        make_cube([-4.2, 15.2, -4.2], [8.4, 2.4, 8.4], "titanium_hull"),
        make_cube([-3.2, 17.6, -3.2], [6.4, 1.2, 6.4], "gold_trim"),
    ]
    bank_specs = [
        (-11.2, -7.2, 14.0, -14.0, "apoc_tube_gold"),
        (7.2, -7.2, 14.0, 14.0, "supernova_mortar_tube"),
        (-11.2, 3.2, -14.0, -14.0, "supernova_mortar_tube"),
        (7.2, 3.2, -14.0, 14.0, "apoc_tube_gold"),
    ]
    for bx, bz, rx_tilt, rz_tilt, tube_tile in bank_specs:
        for ix in (0.0, 2.8, 5.6):
            for iz in (0.0, 3.2):
                arma_cubes.append(
                    make_cube(
                        [bx + ix, 15.2, bz + iz],
                        [2.2, 6.8, 2.2],
                        {"side": tube_tile, "up": "tube_mouth", "down": "dark_steel"},
                        rotation=[rx_tilt, 0, rz_tilt],
                        pivot=[bx + ix + 1.1, 15.2, bz + iz + 1.1],
                    )
                )
    geos.append(make_geo("geometry.fcx_pc_bateria_armagedon_500", [
        {"name": "root", "pivot": [0, 0, 0], "cubes": arma_cubes},
        {"name": "core", "parent": "root", "pivot": [0, 22.8, 0], "cubes": [
            make_cube([-3.2, 19.6, -3.2], [6.4, 6.4, 6.4], "armageddon_reactor"),
            make_cube([-2.4, 20.4, -2.4], [4.8, 4.8, 4.8], "gold_trim", rotation=[0, 45, 0], pivot=[0, 22.8, 0]),
        ]},
        {"name": "fuse", "parent": "root", "pivot": [0, 15.6, -10.8], "cubes": [
            make_cube([-4.2, 15.0, -11.4], [1.4, 2.6, 1.4], "fuse_braid"),
            make_cube([2.8, 15.0, -11.4], [1.4, 2.6, 1.4], "fuse_braid"),
        ]},
        {"name": "spark", "parent": "fuse", "pivot": [0, 17.8, -10.8], "cubes": [
            make_cube([-4.6, 17.4, -11.8], [2.2, 2.0, 2.2], "armageddon_reactor"),
            make_cube([2.4, 17.4, -11.8], [2.2, 2.0, 2.2], "armageddon_reactor"),
        ]},
    ], bounds=(42.0, 28.0)))

    # Validar UVs estrictos contra 128x256
    for g in geos:
        gid = g["description"]["identifier"]
        for b in g["bones"]:
            for c in b.get("cubes", []):
                for fname, fv in c["uv"].items():
                    u, v = fv["uv"]
                    uw, vh = fv["uv_size"]
                    if u < 0 or v < 0 or u + uw > 128 or v + vh > 256:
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
            "animation.fcx_pyro_combat.singularity_spin": {
                "loop": True,
                "bones": {
                    "core": {
                        "position": [0.0, "math.sin(query.life_time * 360.0) * 0.6", 0.0],
                        "scale": "0.90 + math.sin(query.life_time * 1080.0) * 0.16",
                    },
                    "ring_a": {
                        "rotation": ["query.life_time * 360.0", "query.life_time * 540.0", 0.0],
                    },
                    "ring_b": {
                        "rotation": ["-query.life_time * 420.0", 0.0, "query.life_time * 480.0"],
                    },
                },
            },
            "animation.fcx_pyro_combat.tesla_buzz": {
                "loop": True,
                "bones": {
                    "coils": {
                        "scale": [
                            "1.0 + math.sin(query.life_time * 2520.0) * 0.04",
                            1.0,
                            "1.0 + math.cos(query.life_time * 2520.0) * 0.04",
                        ],
                    },
                    "spark": {
                        "rotation": [0.0, "query.life_time * 1440.0", 0.0],
                        "scale": "0.95 + math.abs(math.sin(query.life_time * 2880.0)) * 0.55",
                    },
                },
            },
            "animation.fcx_pyro_combat.orbital_beacon_pulse": {
                "loop": True,
                "bones": {
                    "lens": {
                        "rotation": [0.0, "query.life_time * 240.0", 0.0],
                    },
                    "beam_emitter": {
                        "position": [0.0, "math.sin(query.life_time * 720.0) * 0.5", 0.0],
                        "scale": [
                            "1.0 + math.sin(query.life_time * 1440.0) * 0.25",
                            "1.0 + math.abs(math.sin(query.life_time * 1440.0)) * 0.85",
                            "1.0 + math.sin(query.life_time * 1440.0) * 0.25",
                        ],
                    },
                },
            },
            "animation.fcx_pyro_combat.antigrav_hover": {
                "loop": True,
                "bones": {
                    "cage": {
                        "rotation": [0.0, "query.life_time * 120.0", 0.0],
                        "position": [0.0, "math.sin(query.life_time * 360.0) * 0.8", 0.0],
                    },
                    "crystal": {
                        "rotation": ["query.life_time * 180.0", "-query.life_time * 360.0", "query.life_time * 120.0"],
                        "position": [0.0, "1.0 + math.sin(query.life_time * 540.0) * 1.1", 0.0],
                        "scale": "0.95 + math.sin(query.life_time * 1080.0) * 0.14",
                    },
                },
            },
            "animation.fcx_pyro_combat.plasma_pulse": {
                "loop": True,
                "bones": {
                    "orb": {
                        "rotation": ["query.life_time * 300.0", "query.life_time * 420.0", 0.0],
                        "scale": "0.92 + math.sin(query.life_time * 1440.0) * 0.18",
                    },
                    "rings": {
                        "rotation": ["-query.life_time * 540.0", "query.life_time * 720.0", "query.life_time * 360.0"],
                    },
                },
            },
            "animation.fcx_pyro_combat.supernova_charge": {
                "loop": True,
                "bones": {
                    "core": {
                        "rotation": ["query.life_time * 240.0", "query.life_time * 360.0", 0.0],
                        "position": [0.0, "math.sin(query.life_time * 720.0) * 0.85", 0.0],
                        "scale": "query.mark_variant == 3 ? (1.15 + math.sin(query.life_time * 1800.0) * 0.35) : (0.95 + math.sin(query.life_time * 720.0) * 0.20)",
                    },
                    "coils": {
                        "scale": [
                            "1.0 + math.sin(query.life_time * 1440.0) * 0.04",
                            "1.0 + math.abs(math.sin(query.life_time * 900.0)) * 0.05",
                            "1.0 + math.sin(query.life_time * 1440.0) * 0.04",
                        ],
                    },
                    "spark": {
                        "rotation": [0.0, "query.life_time * 1080.0", 0.0],
                        "scale": "1.0 + math.sin(query.life_time * 2160.0) * 0.45",
                    },
                },
            },
            # --- FASE 4A ANIMACIONES ---
            "animation.fcx_pyro_combat.catalina_spin": {
                "loop": True,
                "bones": {
                    "wheel": {
                        "rotation": [0.0, 0.0, "-query.life_time * 720.0"],
                    },
                    "root": {
                        "rotation": [0.0, 0.0, "math.sin(query.life_time * 1260.0) * 1.8"],
                    },
                },
            },
            "animation.fcx_pyro_combat.dragon_undulate": {
                "loop": True,
                "bones": {
                    "head": {
                        "rotation": ["math.sin(query.life_time * 720.0) * 14.0", "math.cos(query.life_time * 540.0) * 12.0", 0.0],
                        "position": [0.0, "math.sin(query.life_time * 720.0) * 0.7", 0.0],
                    },
                    "body": {
                        "rotation": ["math.cos(query.life_time * 720.0) * 8.0", 0.0, "math.sin(query.life_time * 540.0) * 10.0"],
                    },
                    "tail": {
                        "rotation": ["-math.sin(query.life_time * 720.0) * 16.0", "math.sin(query.life_time * 660.0) * 22.0", 0.0],
                    },
                },
            },
            "animation.fcx_pyro_combat.prism_rotate": {
                "loop": True,
                "bones": {
                    "crystal": {
                        "rotation": [0.0, "query.life_time * 260.0", "math.sin(query.life_time * 360.0) * 10.0"],
                        "position": [0.0, "math.sin(query.life_time * 420.0) * 0.9", 0.0],
                        "scale": "0.94 + math.sin(query.life_time * 900.0) * 0.10",
                    },
                },
            },
            "animation.fcx_pyro_combat.helix_spin": {
                "loop": True,
                "bones": {
                    "body": {
                        "rotation": [0.0, 0.0, "query.life_time * 1080.0"],
                    },
                },
            },
            "animation.fcx_pyro_combat.catapult_boing": {
                "loop": True,
                "bones": {
                    "spring": {
                        "scale": [
                            1.0,
                            "query.mark_variant == 3 ? (1.0 + math.abs(math.sin(query.life_time * 1080.0)) * 2.5) : (1.0 + math.max(0.0, math.sin(query.life_time * 360.0)) * 0.10)",
                            1.0,
                        ],
                    },
                    "plate": {
                        "position": [
                            0.0,
                            "query.mark_variant == 3 ? (math.abs(math.sin(query.life_time * 1080.0)) * 6.5) : (math.max(0.0, math.sin(query.life_time * 360.0)) * 0.25)",
                            0.0,
                        ],
                    },
                },
            },
            "animation.fcx_pyro_combat.chrono_float": {
                "loop": True,
                "bones": {
                    "hourglass": {
                        "rotation": [0.0, "query.life_time * 190.0", "math.sin(query.life_time * 240.0) * 8.0"],
                        "position": [0.0, "math.sin(query.life_time * 360.0) * 0.85", 0.0],
                    },
                },
            },
            # --- FASE 4B ANIMACIONES ---
            "animation.fcx_pyro_combat.drone_rotors": {
                "loop": True,
                "bones": {
                    "rotors": {
                        "position": [0.0, "math.sin(query.life_time * 900.0) * 0.35", 0.0],
                        "rotation": ["math.sin(query.life_time * 540.0) * 4.0", 0.0, "math.cos(query.life_time * 540.0) * 4.0"],
                    },
                    "rotor_fl": {"rotation": [0.0, "query.life_time * 2160.0", 0.0]},
                    "rotor_fr": {"rotation": [0.0, "-query.life_time * 2160.0", 0.0]},
                    "rotor_bl": {"rotation": [0.0, "-query.life_time * 2160.0", 0.0]},
                    "rotor_br": {"rotation": [0.0, "query.life_time * 2160.0", 0.0]},
                },
            },
            "animation.fcx_pyro_combat.portal_pulse": {
                "loop": True,
                "bones": {
                    "core": {
                        "rotation": ["query.life_time * 160.0", "query.life_time * 320.0", "query.life_time * 200.0"],
                        "scale": "0.92 + math.sin(query.life_time * 1260.0) * 0.22",
                    },
                },
            },
            "animation.fcx_pyro_combat.turret_aim": {
                "loop": True,
                "bones": {
                    "turret_head": {
                        "position": [0.0, 0.0, "query.mark_variant == 3 ? (math.abs(math.sin(query.life_time * 1440.0)) * 0.9) : 0.0"],
                        "rotation": ["query.mark_variant == 3 ? (-math.abs(math.sin(query.life_time * 1440.0)) * 6.0) : (math.sin(query.life_time * 220.0) * 4.0)", "query.mark_variant == 3 ? 0.0 : (math.sin(query.life_time * 140.0) * 18.0)", 0.0],
                    },
                },
            },
            "animation.fcx_pyro_combat.pinata_swing": {
                "loop": True,
                "bones": {
                    "pinata_body": {
                        "rotation": ["math.sin(query.life_time * 320.0) * 10.0", "query.life_time * 110.0", "math.cos(query.life_time * 260.0) * 14.0"],
                    },
                },
            },
            "animation.fcx_pyro_combat.sawblade_spin": {
                "loop": True,
                "bones": {
                    "blade": {
                        "rotation": [0.0, "query.life_time * 2160.0", 0.0],
                    },
                },
            },
            "animation.fcx_pyro_combat.blizzard_spin": {
                "loop": True,
                "bones": {
                    "cryo_ring": {
                        "rotation": ["math.sin(query.life_time * 360.0) * 12.0", "-query.life_time * 420.0", "math.cos(query.life_time * 360.0) * 12.0"],
                        "position": [0.0, "math.sin(query.life_time * 480.0) * 0.7", 0.0],
                    },
                },
            },
            "animation.fcx_pyro_combat.armageddon_charge": {
                "loop": True,
                "bones": {
                    "core": {
                        "rotation": ["query.life_time * 260.0", "query.life_time * 420.0", 0.0],
                        "position": [0.0, "math.sin(query.life_time * 780.0) * 0.9", 0.0],
                        "scale": "query.mark_variant == 3 ? (1.12 + math.sin(query.life_time * 1980.0) * 0.34) : (0.96 + math.sin(query.life_time * 720.0) * 0.18)",
                    },
                    "spark": {
                        "rotation": [0.0, "query.life_time * 1260.0", 0.0],
                        "scale": "1.0 + math.sin(query.life_time * 2160.0) * 0.45",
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
                            "Geometry.bomba_singularidad",
                            "Geometry.cohete_tormenta",
                            "Geometry.bomba_sismica",
                            "Geometry.tornado_fuego",
                            "Geometry.rayo_orbital",
                            "Geometry.bomba_antigravedad",
                            "Geometry.geiser_magma",
                            "Geometry.esfera_plasma",
                            "Geometry.enjambre_cohetes",
                            "Geometry.bateria_supernova",
                            "Geometry.rueda_catalina",
                            "Geometry.dragon_fuego",
                            "Geometry.prisma_laser",
                            "Geometry.cohete_helice",
                            "Geometry.bomba_toxica",
                            "Geometry.lluvia_meteoros",
                            "Geometry.mina_catapulta",
                            "Geometry.bomba_domino",
                            "Geometry.bomba_crono",
                            "Geometry.dron_kamikaze",
                            "Geometry.bomba_portal",
                            "Geometry.torreta_pirotecnica",
                            "Geometry.pinata_explosiva",
                            "Geometry.cadena_tesla",
                            "Geometry.disco_sierra",
                            "Geometry.ventisca_glacial",
                            "Geometry.fiesta_confeti",
                            "Geometry.bateria_armagedon",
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
                    "bomba_singularidad": "geometry.fcx_pc_bomba_singularidad",
                    "cohete_tormenta": "geometry.fcx_pc_cohete_tormenta",
                    "bomba_sismica": "geometry.fcx_pc_bomba_sismica",
                    "tornado_fuego": "geometry.fcx_pc_tornado_fuego",
                    "rayo_orbital": "geometry.fcx_pc_rayo_orbital",
                    "bomba_antigravedad": "geometry.fcx_pc_bomba_antigravedad",
                    "geiser_magma": "geometry.fcx_pc_geiser_magma",
                    "esfera_plasma": "geometry.fcx_pc_esfera_plasma",
                    "enjambre_cohetes": "geometry.fcx_pc_enjambre_cohetes",
                    "bateria_supernova": "geometry.fcx_pc_bateria_supernova_300",
                    "rueda_catalina": "geometry.fcx_pc_rueda_catalina",
                    "dragon_fuego": "geometry.fcx_pc_dragon_fuego",
                    "prisma_laser": "geometry.fcx_pc_prisma_laser",
                    "cohete_helice": "geometry.fcx_pc_cohete_helice",
                    "bomba_toxica": "geometry.fcx_pc_bomba_toxica",
                    "lluvia_meteoros": "geometry.fcx_pc_lluvia_meteoros",
                    "mina_catapulta": "geometry.fcx_pc_mina_catapulta",
                    "bomba_domino": "geometry.fcx_pc_bomba_domino",
                    "bomba_crono": "geometry.fcx_pc_bomba_crono",
                    "dron_kamikaze": "geometry.fcx_pc_dron_kamikaze",
                    "bomba_portal": "geometry.fcx_pc_bomba_portal",
                    "torreta_pirotecnica": "geometry.fcx_pc_torreta_pirotecnica",
                    "pinata_explosiva": "geometry.fcx_pc_pinata_explosiva",
                    "cadena_tesla": "geometry.fcx_pc_cadena_tesla",
                    "disco_sierra": "geometry.fcx_pc_disco_sierra",
                    "ventisca_glacial": "geometry.fcx_pc_ventisca_glacial",
                    "fiesta_confeti": "geometry.fcx_pc_fiesta_confeti",
                    "bateria_armagedon": "geometry.fcx_pc_bateria_armagedon_500",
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
                    "singularity_spin": "animation.fcx_pyro_combat.singularity_spin",
                    "tesla_buzz": "animation.fcx_pyro_combat.tesla_buzz",
                    "orbital_beacon_pulse": "animation.fcx_pyro_combat.orbital_beacon_pulse",
                    "antigrav_hover": "animation.fcx_pyro_combat.antigrav_hover",
                    "plasma_pulse": "animation.fcx_pyro_combat.plasma_pulse",
                    "supernova_charge": "animation.fcx_pyro_combat.supernova_charge",
                    "catalina_spin": "animation.fcx_pyro_combat.catalina_spin",
                    "dragon_undulate": "animation.fcx_pyro_combat.dragon_undulate",
                    "prism_rotate": "animation.fcx_pyro_combat.prism_rotate",
                    "helix_spin": "animation.fcx_pyro_combat.helix_spin",
                    "catapult_boing": "animation.fcx_pyro_combat.catapult_boing",
                    "chrono_float": "animation.fcx_pyro_combat.chrono_float",
                    "drone_rotors": "animation.fcx_pyro_combat.drone_rotors",
                    "portal_pulse": "animation.fcx_pyro_combat.portal_pulse",
                    "turret_aim": "animation.fcx_pyro_combat.turret_aim",
                    "pinata_swing": "animation.fcx_pyro_combat.pinata_swing",
                    "sawblade_spin": "animation.fcx_pyro_combat.sawblade_spin",
                    "blizzard_spin": "animation.fcx_pyro_combat.blizzard_spin",
                    "armageddon_charge": "animation.fcx_pyro_combat.armageddon_charge",
                },
                "scripts": {
                    "animate": [
                        {"fuse_pulse": "query.mark_variant == 1 && (query.variant == 0 || query.variant == 1 || query.variant == 3 || query.variant == 5 || query.variant == 6 || query.variant == 8 || query.variant == 9 || query.variant == 10 || query.variant == 15 || query.variant == 18 || query.variant == 19 || query.variant == 22 || query.variant == 30 || query.variant == 31 || query.variant == 33 || query.variant == 42 || query.variant == 43)"},
                        {"mine_blink": "query.variant == 2"},
                        {"mortar_recoil": "query.mark_variant == 3 && (query.variant == 7 || query.variant == 8 || query.variant == 15)"},
                        {"homing_wiggle": "query.variant == 4"},
                        {"torpedo_propeller": "query.variant == 11"},
                        {"c4_blink": "query.variant == 12"},
                        {"flare_vibrate": "query.variant == 13 || query.variant == 24"},
                        {"torito_infernal_charge": "query.variant == 14 && query.mark_variant == 3"},
                        {"singularity_spin": "query.variant == 16"},
                        {"tesla_buzz": "query.variant == 17 || query.variant == 39"},
                        {"orbital_beacon_pulse": "query.variant == 20"},
                        {"antigrav_hover": "query.variant == 21"},
                        {"plasma_pulse": "query.variant == 23"},
                        {"supernova_charge": "query.variant == 25"},
                        {"catalina_spin": "query.variant == 26"},
                        {"dragon_undulate": "query.variant == 27"},
                        {"prism_rotate": "query.variant == 28"},
                        {"helix_spin": "query.variant == 29"},
                        {"catapult_boing": "query.variant == 32"},
                        {"chrono_float": "query.variant == 34"},
                        {"drone_rotors": "query.variant == 35"},
                        {"portal_pulse": "query.variant == 36"},
                        {"turret_aim": "query.variant == 37"},
                        {"pinata_swing": "query.variant == 38"},
                        {"sawblade_spin": "query.variant == 40"},
                        {"blizzard_spin": "query.variant == 41"},
                        {"armageddon_charge": "query.variant == 43"},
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
        (0.60, 0.72),  # 16 bomba_singularidad
        (0.48, 0.88),  # 17 cohete_tormenta
        (0.65, 0.72),  # 18 bomba_sismica
        (0.62, 0.85),  # 19 tornado_fuego
        (0.75, 0.78),  # 20 rayo_orbital
        (0.56, 0.76),  # 21 bomba_antigravedad
        (0.75, 0.75),  # 22 geiser_magma
        (0.55, 0.58),  # 23 esfera_plasma
        (0.52, 0.85),  # 24 enjambre_cohetes
        (2.00, 1.35),  # 25 bateria_supernova_300
        (0.85, 1.05),  # 26 rueda_catalina
        (0.75, 0.72),  # 27 dragon_fuego
        (0.72, 0.90),  # 28 prisma_laser
        (0.52, 0.52),  # 29 cohete_helice
        (0.55, 0.80),  # 30 bomba_toxica
        (0.65, 0.78),  # 31 lluvia_meteoros
        (0.72, 0.42),  # 32 mina_catapulta
        (0.58, 0.65),  # 33 bomba_domino
        (0.62, 0.88),  # 34 bomba_crono
        (0.95, 0.60),  # 35 dron_kamikaze
        (0.85, 0.95),  # 36 bomba_portal
        (0.95, 1.05),  # 37 torreta_pirotecnica
        (0.95, 1.05),  # 38 pinata_explosiva
        (0.62, 0.68),  # 39 cadena_tesla
        (0.80, 0.45),  # 40 disco_sierra
        (0.80, 0.80),  # 41 ventisca_glacial
        (0.65, 0.72),  # 42 fiesta_confeti
        (2.20, 1.45),  # 43 bateria_armagedon_500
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
    var_names = [f"fcx:var_{i}" for i in range(44)]
    for i, (cw, ch) in enumerate(collision_sizes):
        vn = f"fcx:var_{i}"
        comp_groups[vn] = {
            "minecraft:variant": {"value": i},
            "minecraft:collision_box": {"width": cw, "height": ch},
        }
        others = [x for x in var_names if x != vn]
        add_list = [vn] + (["fcx:persistent_on"] if i in (2, 5, 12, 32, 37) else [])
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
    # --- FASE 3 (10 nuevos items Arsenal Prohibido) ---
    ("bomba_singularidad", "Bomba de Singularidad 3D", "Bomba de Singularidad 3D", "Singularity Vortex Bomb 3D", 4, False, True),
    ("cohete_tormenta", "Cohete Tormenta Tesla 3D", "Cohete Tormenta Tesla 3D", "Tesla Storm Rocket 3D", 4, False, False),
    ("bomba_sismica", "Bomba Sísmica Tectónica 3D", "Bomba Sísmica Tectónica 3D", "Tectonic Seismic Bomb 3D", 8, False, False),
    ("tornado_fuego", "Tornado de Fuego 3D", "Tornado de Fuego 3D", "Inferno Fire Tornado 3D", 2, False, True),
    ("rayo_orbital", "Baliza de Rayo Orbital 3D", "Baliza de Rayo Orbital 3D", "Orbital Solar Beam Beacon 3D", 2, False, True),
    ("bomba_antigravedad", "Bomba Antigravedad 3D", "Bomba Antigravedad 3D", "Anti-Gravity Levitation Bomb 3D", 8, False, False),
    ("geiser_magma", "Géiser de Magma Volcánico 3D", "Géiser de Magma Volcánico 3D", "Volcanic Magma Geyser 3D", 8, False, False),
    ("esfera_plasma", "Esfera de Plasma Rebotante 3D", "Esfera de Plasma Rebotante 3D", "Bouncing Plasma Orb 3D", 8, False, False),
    ("enjambre_cohetes", "Cápsula Enjambre de Cohetes 3D", "Cápsula Enjambre de Cohetes 3D", "Rocket Swarm Pod 3D", 4, False, False),
    ("bateria_supernova_300", "Batería Supernova · 300 Tiros 3D", "Batería Supernova · 300 Tiros 3D", "Supernova Battery · 300 Shots 3D", 1, False, True),
    # --- FASE 4A (9 nuevos items Furia Cinetica) ---
    ("rueda_catalina", "Rueda Catalina Pirotécnica 3D", "Rueda Catalina Pirotécnica 3D", "Pinwheel Catherine Firework 3D", 4, False, False),
    ("dragon_fuego", "Dragón de Fuego Chino 3D", "Dragón de Fuego Chino 3D", "Chinese Fire Dragon 3D", 2, False, True),
    ("prisma_laser", "Prisma Láser Mortal 3D", "Prisma Láser Mortal 3D", "Deadly Laser Prism 3D", 2, False, True),
    ("cohete_helice", "Cohete Doble Hélice 3D", "Cohete Doble Hélice 3D", "Twin Helix Rocket 3D", 8, False, False),
    ("bomba_toxica", "Bomba de Esporas Tóxicas 3D", "Bomba de Esporas Tóxicas 3D", "Toxic Spore Bio-Bomb 3D", 8, False, False),
    ("lluvia_meteoros", "Orbe Lluvia de Meteoritos 3D", "Orbe Lluvia de Meteoritos 3D", "Meteor Shower Orb 3D", 2, False, True),
    ("mina_catapulta", "Mina Catapulta Aérea 3D", "Mina Catapulta Aérea 3D", "Air Catapult Spring Mine 3D", 8, False, False),
    ("bomba_domino", "Bomba Dominó Rebotante 3D", "Bomba Dominó Rebotante 3D", "Bouncing Domino Bomb 3D", 8, False, False),
    ("bomba_crono", "Bomba Crono Temporal 3D", "Bomba Crono Temporal 3D", "Chrono Stasis Hourglass Bomb 3D", 2, False, True),
    # --- FASE 4B (9 nuevos items Hito 50 Explosivos) ---
    ("dron_kamikaze", "Dron Kamikaze 3D", "Dron Kamikaze 3D", "Kamikaze Drone 3D", 4, False, True),
    ("bomba_portal", "Bomba Portal de Caos 3D", "Bomba Portal de Caos 3D", "Chaos Portal Rift Bomb 3D", 4, False, True),
    ("torreta_pirotecnica", "Torreta Pirotécnica 3D", "Torreta Pirotécnica 3D", "Auto Pyro Turret 3D", 2, False, True),
    ("pinata_explosiva", "Piñata Explosiva 3D", "Piñata Explosiva 3D", "Explosive Party Piñata 3D", 4, False, False),
    ("cadena_tesla", "Granada Cadena Tesla 3D", "Granada Cadena Tesla 3D", "Tesla Chain Grenade 3D", 8, False, False),
    ("disco_sierra", "Disco Sierra Llameante 3D", "Disco Sierra Llameante 3D", "Blazing Sawblade Disc 3D", 8, False, False),
    ("ventisca_glacial", "Núcleo Ventisca Glacial 3D", "Núcleo Ventisca Glacial 3D", "Glacial Blizzard Core 3D", 4, False, False),
    ("fiesta_confeti", "Cañón Fiesta Confeti 3D", "Cañón Fiesta Confeti 3D", "Confetti Party Cannon 3D", 8, False, False),
    ("bateria_armagedon_500", "Batería Armagedón · 500 Tiros 3D", "Batería Armagedón · 500 Tiros 3D", "Armageddon Battery · 500 Shots 3D", 1, False, True),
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

    # --- FASE 3 ICONOS 16x16 ---
    elif name == "bomba_singularidad":
        # Esfera de obsidiana con borde brillante morado, nucleo abisal y anillos giroscopicos
        P1 = (232, 72, 255, 255)
        P2 = (142, 38, 212, 255)
        OB = (68, 28, 108, 255)
        box(3, 3, 12, 12, O)
        box(4, 4, 11, 11, P2)
        box(5, 5, 10, 10, OB)
        box(6, 6, 9, 9, (12, 6, 20, 255))
        d.line([(1, 11), (14, 4)], fill=P1)
        d.line([(2, 3), (13, 12)], fill=P2)
        px[5, 5] = P1; px[10, 10] = P1; px[8, 4] = SP; px[7, 4] = W1

    elif name == "cohete_tormenta":
        # Cilindro metalico con bobinas de cobre, aros azul electrico y pararrayos
        CU = (204, 114, 46, 255)
        EL = (54, 218, 255, 255)
        box(5, 4, 10, 14, O)
        box(6, 5, 9, 13, S1)
        box(6, 7, 9, 8, CU); box(6, 10, 9, 11, CU)
        box(5, 6, 10, 6, EL); box(5, 9, 10, 9, EL)
        d.line([(7, 4), (7, 0)], fill=S1); d.line([(8, 4), (8, 0)], fill=EL)
        px[5, 2] = EL; px[10, 2] = EL; px[7, 0] = W1

    elif name == "bomba_sismica":
        # Bloque octogonal de basalto con grietas naranja y piston inferior
        BS = (58, 54, 64, 255)
        OR = (255, 118, 22, 255)
        box(2, 3, 13, 11, O)
        box(3, 4, 12, 10, BS)
        box(3, 6, 12, 7, S2)
        px[5, 5] = OR; px[6, 6] = Y1; px[8, 8] = OR; px[9, 9] = Y1; px[10, 5] = OR
        box(5, 11, 10, 14, O); box(6, 12, 9, 13, S1)
        px[8, 1] = SP; px[7, 2] = Y1

    elif name == "tornado_fuego":
        # Turbina cilindrica negra/carmesi con rejillas en espiral y torbellino igneo
        FL1 = (255, 136, 24, 255)
        box(3, 6, 12, 14, O)
        box(4, 7, 11, 13, S3)
        box(4, 13, 11, 13, Y2)
        d.line([(4, 8), (11, 10)], fill=R1)
        d.line([(4, 11), (11, 12)], fill=FL1)
        box(5, 2, 10, 5, FL1); box(6, 1, 9, 4, Y1); px[7, 0] = SP; px[8, 2] = R1

    elif name == "rayo_orbital":
        # Tripode titanio/oro futurista con lente cian apuntando al cielo
        CY = (58, 236, 255, 255)
        TI = (212, 220, 234, 255)
        box(4, 5, 11, 10, O)
        box(5, 6, 10, 9, TI)
        box(5, 6, 10, 6, Y1)
        box(6, 3, 9, 5, O); box(7, 4, 8, 5, CY)
        d.line([(4, 10), (2, 14)], fill=S2); d.line([(11, 10), (13, 14)], fill=S2); d.line([(7, 10), (7, 14)], fill=S2)
        d.line([(7, 3), (7, 0)], fill=CY); px[8, 1] = SP; px[6, 1] = Y1

    elif name == "bomba_antigravedad":
        # Octaedro cristalino esmeralda/turquesa dentro de jaula metalica
        EM = (42, 232, 176, 255)
        EM2 = (18, 138, 108, 255)
        box(2, 2, 13, 13, O)
        box(3, 3, 12, 12, S2)
        box(4, 4, 11, 11, (20, 24, 34, 255))
        # Octaedro diamante en centro
        px[7, 4] = EM; px[8, 4] = EM
        box(6, 5, 9, 10, EM2)
        box(5, 6, 10, 9, EM)
        px[7, 11] = EM2; px[8, 11] = EM2
        box(7, 6, 8, 9, W1)
        px[2, 2] = EM; px[13, 2] = EM; px[2, 13] = EM; px[13, 13] = EM

    elif name == "geiser_magma":
        # Cono volcanico acorazado oscuro con chimenea de lava brillante
        LV1 = (255, 122, 22, 255)
        box(2, 7, 13, 14, O)
        box(3, 8, 12, 13, S3)
        box(4, 6, 11, 8, S2)
        box(5, 8, 6, 13, S1); box(9, 8, 10, 13, S1)
        box(6, 4, 9, 7, LV1); box(7, 2, 8, 6, Y1); px[6, 1] = R1; px[9, 2] = SP

    elif name == "esfera_plasma":
        # Orbe facetado verde acido con aros magenta neon
        AC = (146, 255, 54, 255)
        MG = (248, 58, 228, 255)
        box(3, 3, 12, 12, O)
        box(4, 4, 11, 11, G2)
        box(5, 5, 10, 10, AC)
        box(7, 7, 8, 8, W1)
        d.line([(1, 10), (14, 5)], fill=MG)
        d.line([(4, 2), (11, 13)], fill=MG)
        px[13, 2] = MG; px[2, 13] = AC

    elif name == "enjambre_cohetes":
        # Capsula ojival amarilla/negra con micro-misiles visibles arriba
        box(4, 4, 11, 14, O)
        box(5, 5, 10, 13, Y1)
        box(5, 9, 10, 10, S3)
        box(3, 11, 4, 14, S2); box(11, 11, 12, 14, S2)
        px[5, 3] = R1; px[7, 2] = R1; px[9, 3] = R1
        px[6, 1] = SP; px[8, 1] = Y1

    elif name == "bateria_supernova_300":
        # Plataforma monumental obsidiana/titanio con bobinas cian/magenta y racks
        CY = (58, 242, 255, 255)
        MG = (248, 62, 228, 255)
        OB = (36, 22, 62, 255)
        box(0, 6, 15, 15, O)
        box(1, 7, 14, 14, OB)
        box(1, 7, 14, 7, S1)
        box(1, 7, 2, 14, CY); box(13, 7, 14, 14, MG)
        px[1, 10] = MG; px[14, 10] = CY
        for bx in (3, 7, 11):
            box(bx, 2, bx + 1, 6, O)
            px[bx, 3] = S1; px[bx + 1, 3] = CY; px[bx, 2] = SP
        box(6, 9, 9, 12, CY); px[7, 10] = W1; px[8, 10] = MG

    # --- FASE 4A ICONOS 16x16 ---
    elif name == "rueda_catalina":
        # Poste madera + rueda octogonal carmesi/oro + chispas girando
        box(7, 8, 8, 15, O)
        box(7, 9, 8, 14, B1)
        box(3, 1, 12, 10, O)
        box(4, 2, 11, 9, R1)
        box(5, 3, 10, 8, Y1)
        box(6, 4, 9, 7, R2)
        box(7, 5, 8, 6, W1)
        px[3, 1] = SP; px[12, 1] = SP; px[13, 6] = Y1; px[2, 5] = Y1

    elif name == "dragon_fuego":
        # Dragon chino carmesi y oro sinuoso con cuerno cian y llama
        CY = (64, 242, 255, 255)
        box(2, 4, 7, 9, O)
        box(3, 5, 6, 8, R1)
        px[4, 5] = Y1; px[3, 6] = SP; px[4, 3] = CY; px[5, 2] = CY
        box(7, 6, 13, 10, O)
        box(8, 7, 12, 9, Y1)
        box(8, 8, 11, 9, R1)
        px[1, 6] = Y2; px[0, 5] = SP; px[14, 8] = SP; px[13, 7] = R1

    elif name == "prisma_laser":
        # Prisma octaedro cian/magenta con 4 haces horizontales y base oscura
        CY = (58, 242, 255, 255)
        MG = (248, 62, 228, 255)
        box(4, 11, 11, 14, O); box(5, 12, 10, 13, S2)
        px[7, 2] = W1; px[8, 2] = W1
        box(6, 3, 9, 10, O)
        box(5, 4, 10, 9, CY)
        box(7, 4, 9, 9, MG)
        box(7, 5, 8, 8, W1)
        d.line([(0, 6), (4, 6)], fill=CY)
        d.line([(11, 6), (15, 6)], fill=MG)
        px[1, 5] = Y1; px[14, 7] = G1

    elif name == "cohete_helice":
        # Cohete doble helice cian y magenta entrelazado
        CY = (52, 232, 255, 255)
        MG = (248, 56, 224, 255)
        box(5, 1, 10, 14, O)
        box(6, 2, 9, 4, S1); px[7, 1] = W1
        d.line([(6, 5), (9, 8)], fill=CY)
        d.line([(9, 5), (6, 8)], fill=MG)
        d.line([(6, 9), (9, 12)], fill=CY)
        d.line([(9, 9), (6, 12)], fill=MG)
        box(5, 7, 10, 7, S2); box(5, 11, 10, 11, S2)
        px[6, 14] = CY; px[9, 14] = MG; px[7, 15] = SP

    elif name == "bomba_toxica":
        # Cilindro bio-peligro verde acido en jaula negra
        AC = (142, 255, 46, 255)
        box(3, 2, 12, 14, O)
        box(4, 3, 11, 13, S3)
        box(5, 4, 10, 12, G2)
        box(6, 5, 9, 11, AC)
        px[7, 7] = O; px[8, 7] = O; px[7, 9] = W1
        box(4, 3, 11, 4, S2); box(4, 12, 11, 13, S2)
        px[8, 1] = AC; px[9, 0] = Y1

    elif name == "lluvia_meteoros":
        # Orbe meteorico de obsidiana agrietada con lava y anillo de fuego
        OB = (68, 42, 60, 255)
        LV = (255, 118, 22, 255)
        box(3, 3, 12, 12, O)
        box(4, 4, 11, 11, OB)
        d.line([(5, 4), (10, 11)], fill=LV)
        px[5, 5] = Y1; px[6, 6] = SP; px[9, 6] = LV; px[10, 8] = Y1; px[6, 10] = LV; px[4, 9] = Y1
        d.line([(1, 11), (14, 5)], fill=LV)
        px[2, 10] = Y1; px[13, 5] = Y1; px[12, 2] = SP

    elif name == "mina_catapulta":
        # Placa mecanica amarillo/rojo con resorte espiral visible
        box(2, 11, 13, 14, O); box(3, 12, 12, 13, S2)
        box(5, 6, 10, 11, O); box(6, 7, 9, 10, S3)
        px[6, 7] = Y1; px[8, 8] = Y1; px[6, 9] = Y1; px[8, 10] = Y1
        box(3, 3, 12, 6, O); box(4, 4, 11, 5, R1)
        box(6, 3, 9, 4, Y1); px[7, 2] = W1; px[8, 2] = W1

    elif name == "bomba_domino":
        # Esfera facetada naranja/negra con aros elasticos y nucleo ardiente
        OR1 = (252, 124, 22, 255)
        box(3, 3, 12, 12, O)
        box(4, 4, 11, 11, OR1)
        box(7, 4, 8, 11, S3); box(4, 7, 11, 8, S3)
        box(7, 7, 8, 8, SP)
        d.line([(1, 10), (14, 5)], fill=Y1)
        px[9, 1] = B1; px[10, 0] = SP

    elif name == "bomba_crono":
        # Reloj de arena futurista oro/obsidiana con arena cian brillante
        CY = (54, 236, 255, 255)
        box(3, 1, 12, 14, O)
        box(4, 2, 11, 3, Y1); box(4, 12, 11, 13, Y1)
        box(4, 4, 4, 11, S3); box(11, 4, 11, 11, S3)
        box(5, 4, 10, 6, CY); box(6, 6, 9, 7, W1)
        box(6, 8, 9, 9, W1); box(5, 9, 10, 11, CY)
        px[7, 7] = SP; px[8, 7] = CY

    elif name == "dron_kamikaze":
        # Cuadricoptero tactico negro/rojo con lente cian y 4 rotores
        CY = (46, 234, 255, 255)
        box(1, 2, 5, 4, O); box(10, 2, 14, 4, O)
        box(1, 10, 5, 12, O); box(10, 10, 14, 12, O)
        box(2, 3, 4, 3, S1); box(11, 3, 13, 3, S1)
        box(2, 11, 4, 11, S1); box(11, 11, 13, 11, S1)
        box(4, 4, 11, 11, O); box(5, 5, 10, 10, S3)
        box(6, 6, 9, 7, CY); box(6, 9, 9, 12, R1); px[7, 13] = SP

    elif name == "bomba_portal":
        # Arco de obsidiana con vortex magenta/purpura brillante
        MG = (238, 68, 252, 255)
        PU = (128, 34, 188, 255)
        box(3, 2, 12, 14, O)
        box(4, 3, 11, 13, S3)
        box(5, 4, 10, 12, PU)
        box(6, 5, 9, 10, MG)
        box(7, 6, 8, 9, W1)
        px[4, 4] = MG; px[11, 4] = MG; px[4, 12] = MG; px[11, 12] = MG

    elif name == "torreta_pirotecnica":
        # Tripode oscuro + cabezal con canones dorados/rojos y mira laser
        box(2, 11, 5, 14, O); box(10, 11, 13, 14, O)
        box(3, 11, 4, 13, S2); box(11, 11, 12, 13, S2)
        box(4, 5, 11, 11, O); box(5, 6, 10, 10, S2)
        box(9, 6, 14, 9, O); box(10, 7, 13, 8, Y1); px[14, 7] = R1
        box(6, 3, 9, 5, O); px[7, 4] = R1; px[8, 4] = SP

    elif name == "pinata_explosiva":
        # Pinata mexicana de 7 picos super colorida (rosa mexicano, cian, oro, lima)
        PK = (244, 42, 148, 255)
        CY = (46, 224, 248, 255)
        box(4, 4, 11, 11, O)
        box(5, 5, 10, 6, PK); box(5, 7, 10, 8, CY); box(5, 9, 10, 10, Y1)
        box(7, 1, 8, 4, PK); px[7, 1] = W1
        box(7, 12, 8, 14, CY); px[8, 14] = W1
        box(1, 7, 4, 8, Y1); px[1, 7] = W1
        box(11, 7, 14, 8, G1); px[14, 8] = W1
        px[3, 3] = CY; px[12, 3] = PK; px[3, 12] = G1; px[12, 12] = Y1

    elif name == "cadena_tesla":
        # Esfera Tesla de cobre con bobinas y nucleo azul electrico
        CY = (58, 212, 255, 255)
        CP = (214, 116, 48, 255)
        box(4, 4, 11, 13, O)
        box(5, 5, 10, 12, CY); box(6, 7, 9, 10, W1)
        box(2, 6, 4, 11, O); box(3, 7, 3, 10, CP)
        box(11, 6, 13, 11, O); box(12, 7, 12, 10, CP)
        box(6, 2, 9, 4, O); box(7, 2, 8, 3, Y1); px[10, 1] = CY; px[5, 1] = CY

    elif name == "disco_sierra":
        # Disco sierra circular con dientes incandescentes naranja/oro
        OR1 = (255, 126, 24, 255)
        box(3, 3, 12, 12, O)
        box(4, 4, 11, 11, OR1)
        box(5, 5, 10, 10, S1)
        box(7, 7, 8, 8, Y1)
        px[2, 5] = Y1; px[13, 5] = Y1; px[2, 10] = Y1; px[13, 10] = Y1
        px[5, 2] = SP; px[10, 13] = SP; px[5, 13] = OR1; px[10, 2] = OR1

    elif name == "ventisca_glacial":
        # Nucleo hexagonal cristalino azul hielo y blanco con copo
        IC1 = (138, 232, 255, 255)
        IC2 = (46, 146, 224, 255)
        box(3, 3, 12, 12, O)
        box(4, 4, 11, 11, IC2)
        box(7, 2, 8, 13, W1); box(2, 7, 13, 8, W1)
        px[5, 5] = IC1; px[10, 5] = IC1; px[5, 10] = IC1; px[10, 10] = IC1
        box(6, 6, 9, 9, IC1); box(7, 7, 8, 8, W1)

    elif name == "fiesta_confeti":
        # Canon dorado con franjas arcoiris y confeti multicolor saliendo
        PK = (244, 48, 148, 255)
        CY = (48, 228, 252, 255)
        box(2, 5, 10, 14, O)
        box(3, 6, 9, 13, Y1)
        d.line([(4, 7), (8, 12)], fill=PK)
        d.line([(6, 6), (9, 10)], fill=CY)
        box(8, 3, 12, 8, O); box(9, 4, 11, 7, Y2)
        px[12, 2] = PK; px[14, 3] = CY; px[13, 5] = G1; px[14, 1] = SP; px[10, 1] = Y1

    elif name == "bateria_armagedon_500":
        # Plataforma fortaleza carmesi/obsidiana/oro con 4 bancos y nucleo cian-magenta
        MG = (255, 58, 236, 255)
        CY = (54, 242, 255, 255)
        box(1, 5, 14, 14, O)
        box(2, 6, 13, 13, S3)
        box(2, 6, 13, 6, Y1); box(2, 13, 13, 13, R1)
        for tx in (2, 5, 10, 12):
            box(tx, 2, tx + 1, 5, O)
            px[tx, 3] = Y1 if tx in (2, 12) else CY
            px[tx, 2] = MG
        box(6, 2, 9, 5, O); px[7, 3] = CY; px[8, 3] = MG; px[7, 4] = W1
        box(4, 8, 11, 11, R2); box(5, 9, 10, 10, Y1); px[14, 1] = SP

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
        # --- FASE 3 RECETAS ARSENAL PROHIBIDO ---
        ("fcx_bomba_singularidad", ["OAO", "AEA", "OGO"], {"O": "minecraft:obsidian", "A": "minecraft:amethyst_shard", "E": "minecraft:ender_pearl", "G": "minecraft:gunpowder"}, "minecraft:ender_pearl", 2),
        ("fcx_cohete_tormenta", [" C ", "CRC", "ITI"], {"C": "minecraft:copper_ingot", "R": "minecraft:redstone", "I": "minecraft:iron_ingot", "T": "minecraft:tnt"}, "minecraft:copper_ingot", 2),
        ("fcx_bomba_sismica", ["BIB", "GTG", "PIP"], {"B": "minecraft:basalt", "I": "minecraft:iron_ingot", "G": "minecraft:gunpowder", "T": "minecraft:tnt", "P": "minecraft:piston"}, "minecraft:piston", 2),
        ("fcx_tornado_fuego", ["CBC", "FTF", "GBG"], {"C": "minecraft:fire_charge", "B": "minecraft:blaze_rod", "F": "minecraft:feather", "T": "minecraft:tnt", "G": "minecraft:gunpowder"}, "minecraft:blaze_rod", 1),
        ("fcx_rayo_orbital", ["GSG", "DND", "ITI"], {"G": "minecraft:gold_block", "S": "minecraft:spyglass", "D": "minecraft:diamond", "N": "minecraft:nether_star", "I": "minecraft:iron_block", "T": "minecraft:tnt"}, "minecraft:nether_star", 1),
        ("fcx_bomba_antigravedad", ["IEI", "FBF", "IGI"], {"I": "minecraft:iron_ingot", "E": "minecraft:ender_pearl", "F": "minecraft:feather", "B": "minecraft:shulker_shell", "G": "minecraft:gunpowder"}, "minecraft:shulker_shell", 2),
        ("fcx_geiser_magma", ["OMO", "GTG", "MBM"], {"O": "minecraft:obsidian", "M": "minecraft:magma_cream", "G": "minecraft:gunpowder", "T": "minecraft:tnt", "B": "minecraft:blaze_powder"}, "minecraft:magma_cream", 2),
        ("fcx_esfera_plasma", ["SRS", "LGL", "SRS"], {"S": "minecraft:slime_ball", "R": "minecraft:redstone", "L": "minecraft:glowstone_dust", "G": "minecraft:gunpowder"}, "minecraft:slime_ball", 2),
        ("fcx_enjambre_cohetes", ["CCC", "GTG", "IRI"], {"C": "minecraft:fire_charge", "G": "minecraft:gunpowder", "T": "minecraft:tnt", "I": "minecraft:iron_ingot", "R": "minecraft:redstone"}, "minecraft:tnt", 2),
        ("fcx_bateria_supernova_300", ["DND", "ETE", "ONO"], {"D": "minecraft:diamond_block", "N": "minecraft:nether_star", "E": "minecraft:ender_eye", "T": "minecraft:tnt", "O": "minecraft:crying_obsidian"}, "minecraft:nether_star", 1),
        # --- FASE 4A RECETAS FURIA CINETICA ---
        ("fcx_rueda_catalina", ["SGS", "CTC", "SGS"], {"S": "minecraft:stick", "G": "minecraft:gunpowder", "C": "minecraft:fire_charge", "T": "minecraft:tnt"}, "minecraft:tnt", 2),
        ("fcx_dragon_fuego", ["CGC", "BTB", "RGR"], {"C": "minecraft:fire_charge", "G": "minecraft:gold_ingot", "B": "minecraft:blaze_rod", "T": "minecraft:tnt", "R": "minecraft:redstone"}, "minecraft:blaze_rod", 1),
        ("fcx_prisma_laser", ["AGA", "ITI", "AOA"], {"A": "minecraft:amethyst_shard", "G": "minecraft:glowstone_dust", "I": "minecraft:iron_ingot", "T": "minecraft:tnt", "O": "minecraft:obsidian"}, "minecraft:amethyst_shard", 1),
        ("fcx_cohete_helice", ["PRP", "GTG", "IRI"], {"P": "minecraft:paper", "R": "minecraft:redstone", "G": "minecraft:gunpowder", "T": "minecraft:tnt", "I": "minecraft:iron_ingot"}, "minecraft:gunpowder", 2),
        ("fcx_bomba_toxica", ["FSF", "GTG", "IRI"], {"F": "minecraft:fermented_spider_eye", "S": "minecraft:slime_ball", "G": "minecraft:gunpowder", "T": "minecraft:tnt", "I": "minecraft:iron_ingot", "R": "minecraft:redstone"}, "minecraft:fermented_spider_eye", 2),
        ("fcx_lluvia_meteoros", ["CQC", "OTO", "GBG"], {"C": "minecraft:fire_charge", "Q": "minecraft:magma_cream", "O": "minecraft:obsidian", "T": "minecraft:tnt", "G": "minecraft:gunpowder", "B": "minecraft:blaze_powder"}, "minecraft:magma_cream", 1),
        ("fcx_mina_catapulta", ["IPI", "STS", "GRG"], {"I": "minecraft:iron_ingot", "P": "minecraft:heavy_weighted_pressure_plate", "S": "minecraft:slime_ball", "T": "minecraft:tnt", "G": "minecraft:gunpowder", "R": "minecraft:redstone"}, "minecraft:slime_ball", 2),
        ("fcx_bomba_domino", ["SGS", "FTF", "SGS"], {"S": "minecraft:slime_ball", "G": "minecraft:gunpowder", "F": "minecraft:fire_charge", "T": "minecraft:tnt"}, "minecraft:slime_ball", 2),
        ("fcx_bomba_crono", ["GDG", "ATA", "ERE"], {"G": "minecraft:gold_ingot", "D": "minecraft:diamond", "A": "minecraft:amethyst_shard", "T": "minecraft:tnt", "E": "minecraft:ender_pearl", "R": "minecraft:clock"}, "minecraft:clock", 1),
        # --- FASE 4B RECETAS HITO 50 EXPLOSIVOS ---
        ("fcx_dron_kamikaze", ["IRI", "GTG", "C C"], {"I": "minecraft:iron_ingot", "R": "minecraft:redstone", "G": "minecraft:gunpowder", "T": "minecraft:tnt", "C": "minecraft:copper_ingot"}, "minecraft:redstone", 1),
        ("fcx_bomba_portal", ["OAO", "ETE", "OGO"], {"O": "minecraft:obsidian", "A": "minecraft:amethyst_shard", "E": "minecraft:ender_pearl", "T": "minecraft:tnt", "G": "minecraft:gunpowder"}, "minecraft:ender_pearl", 2),
        ("fcx_torreta_pirotecnica", ["CGC", "ITI", "RDR"], {"C": "minecraft:fire_charge", "G": "minecraft:gold_ingot", "I": "minecraft:iron_block", "T": "minecraft:tnt", "R": "minecraft:redstone", "D": "minecraft:dispenser"}, "minecraft:dispenser", 1),
        ("fcx_pinata_explosiva", ["PMP", "GTG", "SBS"], {"P": "minecraft:paper", "M": "minecraft:magenta_dye", "G": "minecraft:gunpowder", "T": "minecraft:tnt", "S": "minecraft:sugar", "B": "minecraft:string"}, "minecraft:sugar", 2),
        ("fcx_cadena_tesla", ["C C", "RTR", "IGI"], {"C": "minecraft:copper_ingot", "R": "minecraft:redstone", "T": "minecraft:tnt", "I": "minecraft:iron_ingot", "G": "minecraft:gunpowder"}, "minecraft:copper_ingot", 2),
        ("fcx_disco_sierra", [" I ", "ITI", "FGF"], {"I": "minecraft:iron_ingot", "T": "minecraft:tnt", "F": "minecraft:fire_charge", "G": "minecraft:gunpowder"}, "minecraft:fire_charge", 2),
        ("fcx_ventisca_glacial", ["BGB", "PTP", "BGB"], {"B": "minecraft:blue_ice", "G": "minecraft:gunpowder", "P": "minecraft:packed_ice", "T": "minecraft:tnt"}, "minecraft:blue_ice", 2),
        ("fcx_fiesta_confeti", ["YMP", "GTG", "ICI"], {"Y": "minecraft:yellow_dye", "M": "minecraft:magenta_dye", "P": "minecraft:paper", "G": "minecraft:gunpowder", "T": "minecraft:tnt", "I": "minecraft:gold_ingot", "C": "minecraft:fire_charge"}, "minecraft:gunpowder", 2),
        ("fcx_bateria_armagedon_500", ["NDN", "ETE", "OBO"], {"N": "minecraft:nether_star", "D": "minecraft:diamond_block", "E": "minecraft:ender_eye", "T": "minecraft:tnt", "O": "minecraft:crying_obsidian", "B": "minecraft:gold_block"}, "minecraft:nether_star", 1),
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

    # --- FASE 3 PARTICULAS EMISIVAS (particles_add, 1.10.0) ---

    # 8. fcx:pc_void_vortex (remolino oscuro/violeta/magenta hacia adentro)
    write_json(RP / "particles" / "fcx_pc_void_vortex.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_void_vortex",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.72", dg="0.14", db="0.96")},
                "minecraft:emitter_rate_instant": {"num_particles": 24},
                "minecraft:emitter_lifetime_once": {"active_time": 0.08},
                "minecraft:emitter_shape_sphere": {"radius": 4.2, "surface_only": True, "direction": "inwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.50, 0.75)"},
                "minecraft:particle_initial_speed": "math.random(5.2, 7.8)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, 0.4, 0], "linear_drag_coefficient": 0.45},
                "minecraft:particle_appearance_billboard": {
                    "size": ["0.38 * (1.0 - 0.55 * (v.particle_age / v.particle_lifetime))", "0.38 * (1.0 - 0.55 * (v.particle_age / v.particle_lifetime))"],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "variable.cr * (0.65 + 0.35 * (v.particle_age / v.particle_lifetime))",
                        "variable.cg",
                        "variable.cb",
                        "math.sin((v.particle_age / v.particle_lifetime) * 3.14159)",
                    ]
                },
            },
        },
    })

    # 9. fcx:pc_tesla_arc (chispas electricas quebradas cian/blanco)
    write_json(RP / "particles" / "fcx_pc_tesla_arc.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_tesla_arc",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.38", dg="0.94", db="1.0")},
                "minecraft:emitter_rate_instant": {"num_particles": 16},
                "minecraft:emitter_lifetime_once": {"active_time": 0.06},
                "minecraft:emitter_shape_sphere": {"radius": 0.5, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.20, 0.42)"},
                "minecraft:particle_initial_speed": "math.random(6.5, 13.0)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, -2.5, 0], "linear_drag_coefficient": 2.4},
                "minecraft:particle_appearance_billboard": {
                    "size": ["0.30 * (1.0 - 0.3 * (v.particle_age / v.particle_lifetime))", "0.48 * (1.0 - 0.3 * (v.particle_age / v.particle_lifetime))"],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "math.min(1.0, variable.cr + 0.55 * (1.0 - v.particle_age / v.particle_lifetime))",
                        "math.min(1.0, variable.cg + 0.25 * (1.0 - v.particle_age / v.particle_lifetime))",
                        "variable.cb",
                        "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.4)",
                    ]
                },
            },
        },
    })

    # 10. fcx:pc_orbital_beam (columna luminosa vertical densa oro/cian)
    write_json(RP / "particles" / "fcx_pc_orbital_beam.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_orbital_beam",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.65", dg="0.96", db="1.0")},
                "minecraft:emitter_rate_instant": {"num_particles": 18},
                "minecraft:emitter_lifetime_once": {"active_time": 0.08},
                "minecraft:emitter_shape_disc": {"radius": 0.75, "plane_normal": "y", "surface_only": False, "direction": [0, 1, 0]},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.85, 1.35)"},
                "minecraft:particle_initial_speed": "math.random(10.0, 16.0)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, 8.0, 0], "linear_drag_coefficient": 0.2},
                "minecraft:particle_appearance_billboard": {
                    "size": ["0.72 + (v.particle_age / v.particle_lifetime) * 0.45", "1.35 + (v.particle_age / v.particle_lifetime) * 0.65"],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "math.min(1.0, variable.cr + 0.35 * (1.0 - v.particle_age / v.particle_lifetime))",
                        "variable.cg",
                        "variable.cb",
                        "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.6)",
                    ]
                },
            },
        },
    })

    # 11. fcx:pc_plasma_orb (orbe neon pulsante con estela brillante)
    write_json(RP / "particles" / "fcx_pc_plasma_orb.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_plasma_orb",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.52", dg="1.0", db="0.32")},
                "minecraft:emitter_rate_instant": {"num_particles": 10},
                "minecraft:emitter_lifetime_once": {"active_time": 0.08},
                "minecraft:emitter_shape_sphere": {"radius": 0.32, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.45, 0.85)"},
                "minecraft:particle_initial_speed": "math.random(1.2, 3.6)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, 0.6, 0], "linear_drag_coefficient": 1.6},
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "(0.42 + 0.14 * math.sin(v.particle_age * 18.0)) * (1.0 - 0.45 * (v.particle_age / v.particle_lifetime))",
                        "(0.42 + 0.14 * math.sin(v.particle_age * 18.0)) * (1.0 - 0.45 * (v.particle_age / v.particle_lifetime))",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": ["variable.cr", "variable.cg", "variable.cb", "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.4)"]
                },
            },
        },
    })

    # --- FASE 4B PARTICULAS EMISIVAS (particles_add, 1.10.0) ---

    # 17. fcx:pc_confetti_burst (papelillos brillantes cayendo lento y revoloteando)
    write_json(RP / "particles" / "fcx_pc_confetti_burst.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_confetti_burst",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.98", dg="0.34", db="0.88")},
                "minecraft:emitter_rate_instant": {"num_particles": 24},
                "minecraft:emitter_lifetime_once": {"active_time": 0.10},
                "minecraft:emitter_shape_sphere": {"radius": 0.45, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(1.1, 1.9)"},
                "minecraft:particle_initial_speed": "math.random(2.4, 6.8)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": ["math.sin(v.particle_age * 720.0) * 2.2", -1.35, "math.cos(v.particle_age * 680.0) * 2.2"],
                    "linear_drag_coefficient": 2.4,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.22 + math.abs(math.sin(v.particle_age * 540.0)) * 0.10",
                        "0.14 + math.abs(math.cos(v.particle_age * 540.0)) * 0.08",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "math.clamp(variable.cr * (0.7 + 0.3 * math.sin(v.particle_random_1 * 6.28)), 0.1, 1.0)",
                        "math.clamp(variable.cg * (0.7 + 0.3 * math.cos(v.particle_random_2 * 6.28)), 0.1, 1.0)",
                        "math.clamp(variable.cb * (0.7 + 0.3 * math.sin(v.particle_random_3 * 6.28)), 0.1, 1.0)",
                        "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.8)",
                    ]
                },
            },
        },
    })

    # 18. fcx:pc_blizzard_gust (rafagas densas de nieve y escarcha girando rapido)
    write_json(RP / "particles" / "fcx_pc_blizzard_gust.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_blizzard_gust",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.62", dg="0.94", db="1.0")},
                "minecraft:emitter_rate_instant": {"num_particles": 18},
                "minecraft:emitter_lifetime_once": {"active_time": 0.08},
                "minecraft:emitter_shape_sphere": {"radius": 0.45, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.45, 0.85)"},
                "minecraft:particle_initial_speed": "math.random(3.6, 7.8)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": ["math.cos(v.particle_age * 540.0) * 3.0", "0.45", "math.sin(v.particle_age * 540.0) * 3.0"],
                    "linear_drag_coefficient": 1.6,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.30 * (1.0 - 0.35 * (v.particle_age / v.particle_lifetime))",
                        "0.30 * (1.0 - 0.35 * (v.particle_age / v.particle_lifetime))",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": ["variable.cr", "variable.cg", "variable.cb", "0.95 - 0.85 * (v.particle_age / v.particle_lifetime)"]
                },
            },
        },
    })

    # 19. fcx:pc_portal_rift (chispas dimensionales purpura/magenta/blanco contrayendose y expandiendose)
    write_json(RP / "particles" / "fcx_pc_portal_rift.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_portal_rift",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.88", dg="0.28", db="1.0")},
                "minecraft:emitter_rate_instant": {"num_particles": 20},
                "minecraft:emitter_lifetime_once": {"active_time": 0.08},
                "minecraft:emitter_shape_sphere": {"radius": 1.8, "direction": "inwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.40, 0.72)"},
                "minecraft:particle_initial_speed": "math.random(2.0, 5.2)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, 0.35, 0], "linear_drag_coefficient": 1.2},
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.28 + 0.16 * math.sin((v.particle_age / v.particle_lifetime) * 3.14159)",
                        "0.28 + 0.16 * math.sin((v.particle_age / v.particle_lifetime) * 3.14159)",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": ["variable.cr", "variable.cg", "variable.cb", "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.5)"]
                },
            },
        },
    })

    # 20. fcx:pc_saw_sparks (chispas metalicas incandescentes naranja/blanco proyectadas por el disco sierra)
    write_json(RP / "particles" / "fcx_pc_saw_sparks.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_saw_sparks",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="1.0", dg="0.62", db="0.16")},
                "minecraft:emitter_rate_instant": {"num_particles": 10},
                "minecraft:emitter_lifetime_once": {"active_time": 0.06},
                "minecraft:emitter_shape_sphere": {"radius": 0.22, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.22, 0.44)"},
                "minecraft:particle_initial_speed": "math.random(3.4, 7.6)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, -6.5, 0], "linear_drag_coefficient": 1.1},
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.22 * (1.0 - 0.50 * (v.particle_age / v.particle_lifetime))",
                        "0.22 * (1.0 - 0.50 * (v.particle_age / v.particle_lifetime))",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": ["variable.cr", "variable.cg", "variable.cb", "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.6)"]
                },
            },
        },
    })

    # --- FASE 4A PARTICULAS EMISIVAS (particles_add, 1.10.0) ---

    # 12. fcx:pc_laser_beam (haz laser ultra-brillante de vida corta 0.12s)
    write_json(RP / "particles" / "fcx_pc_laser_beam.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_laser_beam",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.28", dg="0.96", db="1.0")},
                "minecraft:emitter_rate_instant": {"num_particles": 2},
                "minecraft:emitter_lifetime_once": {"active_time": 0.05},
                "minecraft:emitter_shape_point": {"offset": [0, 0, 0]},
                "minecraft:particle_lifetime_expression": {"max_lifetime": 0.12},
                "minecraft:particle_initial_speed": 0.05,
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.34 * (1.0 - 0.35 * (v.particle_age / v.particle_lifetime))",
                        "0.34 * (1.0 - 0.35 * (v.particle_age / v.particle_lifetime))",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "math.min(1.0, variable.cr + 0.35 * (1.0 - v.particle_age / v.particle_lifetime))",
                        "math.min(1.0, variable.cg + 0.35 * (1.0 - v.particle_age / v.particle_lifetime))",
                        "math.min(1.0, variable.cb + 0.35 * (1.0 - v.particle_age / v.particle_lifetime))",
                        "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.3)",
                    ]
                },
            },
        },
    })

    # 13. fcx:pc_toxic_cloud (humo denso verde acido/lima burbujeante ~1.4s)
    write_json(RP / "particles" / "fcx_pc_toxic_cloud.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_toxic_cloud",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_smoke"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.38", dg="0.98", db="0.16")},
                "minecraft:emitter_rate_instant": {"num_particles": 6},
                "minecraft:emitter_lifetime_once": {"active_time": 0.10},
                "minecraft:emitter_shape_sphere": {"radius": 0.95, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(1.2, 1.6)"},
                "minecraft:particle_initial_speed": "math.random(0.25, 0.95)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, 0.35, 0], "linear_drag_coefficient": 1.9},
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.85 + 0.25 * math.sin(v.particle_age * 9.0) + (v.particle_age / v.particle_lifetime) * 0.55",
                        "0.85 + 0.25 * math.sin(v.particle_age * 9.0) + (v.particle_age / v.particle_lifetime) * 0.55",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "variable.cr",
                        "variable.cg",
                        "variable.cb",
                        "math.clamp(math.sin((v.particle_age / v.particle_lifetime) * 3.14159) * 0.85, 0.0, 0.85)",
                    ]
                },
            },
        },
    })

    # 14. fcx:pc_meteor_trail (estela gruesa de fuego naranja/rojo y ceniza cayendo)
    write_json(RP / "particles" / "fcx_pc_meteor_trail.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_meteor_trail",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="1.0", dg="0.46", db="0.08")},
                "minecraft:emitter_rate_instant": {"num_particles": 12},
                "minecraft:emitter_lifetime_once": {"active_time": 0.08},
                "minecraft:emitter_shape_sphere": {"radius": 0.52, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.65, 1.25)"},
                "minecraft:particle_initial_speed": "math.random(0.8, 2.8)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, -3.2, 0], "linear_drag_coefficient": 1.1},
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.54 * (1.0 - 0.45 * (v.particle_age / v.particle_lifetime))",
                        "0.54 * (1.0 - 0.45 * (v.particle_age / v.particle_lifetime))",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "variable.cr",
                        "variable.cg * (1.0 - 0.55 * (v.particle_age / v.particle_lifetime))",
                        "variable.cb",
                        "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.4)",
                    ]
                },
            },
        },
    })

    # 15. fcx:pc_chrono_spark (chispas doradas/cian casi inmoviles flotando en domo crono)
    write_json(RP / "particles" / "fcx_pc_chrono_spark.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_chrono_spark",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.38", dg="0.94", db="1.0")},
                "minecraft:emitter_rate_instant": {"num_particles": 5},
                "minecraft:emitter_lifetime_once": {"active_time": 0.08},
                "minecraft:emitter_shape_sphere": {"radius": 0.42, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(1.0, 1.55)"},
                "minecraft:particle_initial_speed": "math.random(0.05, 0.22)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, 0.08, 0], "linear_drag_coefficient": 3.5},
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "(0.28 + 0.10 * math.sin(v.particle_age * 10.0)) * (1.0 - 0.25 * (v.particle_age / v.particle_lifetime))",
                        "(0.28 + 0.10 * math.sin(v.particle_age * 10.0)) * (1.0 - 0.25 * (v.particle_age / v.particle_lifetime))",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "variable.cr",
                        "variable.cg",
                        "variable.cb",
                        "math.sin((v.particle_age / v.particle_lifetime) * 3.14159)",
                    ]
                },
            },
        },
    })

    # 16. fcx:pc_helix_spark (chispas veloces finas de alta saturacion para doble helice y catalina)
    write_json(RP / "particles" / "fcx_pc_helix_spark.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_helix_spark",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.24", dg="0.96", db="1.0")},
                "minecraft:emitter_rate_instant": {"num_particles": 6},
                "minecraft:emitter_lifetime_once": {"active_time": 0.06},
                "minecraft:emitter_shape_sphere": {"radius": 0.16, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.28, 0.50)"},
                "minecraft:particle_initial_speed": "math.random(1.8, 4.2)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, -1.2, 0], "linear_drag_coefficient": 1.4},
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.24 * (1.0 - 0.55 * (v.particle_age / v.particle_lifetime))",
                        "0.24 * (1.0 - 0.55 * (v.particle_age / v.particle_lifetime))",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": ["variable.cr", "variable.cg", "variable.cb", "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.4)"]
                },
            },
        },
    })

    # --- FASE 4B PARTICULAS EMISIVAS (particles_add, 1.10.0) ---

    # 17. fcx:pc_confetti_burst (papelillos brillantes cayendo lento y revoloteando)
    write_json(RP / "particles" / "fcx_pc_confetti_burst.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_confetti_burst",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.98", dg="0.34", db="0.88")},
                "minecraft:emitter_rate_instant": {"num_particles": 24},
                "minecraft:emitter_lifetime_once": {"active_time": 0.10},
                "minecraft:emitter_shape_sphere": {"radius": 0.45, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(1.1, 1.9)"},
                "minecraft:particle_initial_speed": "math.random(2.4, 6.8)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": ["math.sin(v.particle_age * 720.0) * 2.2", -1.35, "math.cos(v.particle_age * 680.0) * 2.2"],
                    "linear_drag_coefficient": 2.4,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.22 + math.abs(math.sin(v.particle_age * 540.0)) * 0.10",
                        "0.14 + math.abs(math.cos(v.particle_age * 540.0)) * 0.08",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [
                        "math.clamp(variable.cr * (0.7 + 0.3 * math.sin(v.particle_random_1 * 6.28)), 0.1, 1.0)",
                        "math.clamp(variable.cg * (0.7 + 0.3 * math.cos(v.particle_random_2 * 6.28)), 0.1, 1.0)",
                        "math.clamp(variable.cb * (0.7 + 0.3 * math.sin(v.particle_random_3 * 6.28)), 0.1, 1.0)",
                        "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.8)",
                    ]
                },
            },
        },
    })

    # 18. fcx:pc_blizzard_gust (rafagas densas de nieve y escarcha girando rapido)
    write_json(RP / "particles" / "fcx_pc_blizzard_gust.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_blizzard_gust",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.62", dg="0.94", db="1.0")},
                "minecraft:emitter_rate_instant": {"num_particles": 18},
                "minecraft:emitter_lifetime_once": {"active_time": 0.08},
                "minecraft:emitter_shape_sphere": {"radius": 0.45, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.45, 0.85)"},
                "minecraft:particle_initial_speed": "math.random(3.6, 7.8)",
                "minecraft:particle_motion_dynamic": {
                    "linear_acceleration": ["math.cos(v.particle_age * 540.0) * 3.0", "0.45", "math.sin(v.particle_age * 540.0) * 3.0"],
                    "linear_drag_coefficient": 1.6,
                },
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.30 * (1.0 - 0.35 * (v.particle_age / v.particle_lifetime))",
                        "0.30 * (1.0 - 0.35 * (v.particle_age / v.particle_lifetime))",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": ["variable.cr", "variable.cg", "variable.cb", "0.95 - 0.85 * (v.particle_age / v.particle_lifetime)"]
                },
            },
        },
    })

    # 19. fcx:pc_portal_rift (chispas dimensionales purpura/magenta/blanco contrayendose y expandiendose)
    write_json(RP / "particles" / "fcx_pc_portal_rift.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_portal_rift",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="0.88", dg="0.28", db="1.0")},
                "minecraft:emitter_rate_instant": {"num_particles": 20},
                "minecraft:emitter_lifetime_once": {"active_time": 0.08},
                "minecraft:emitter_shape_sphere": {"radius": 1.8, "direction": "inwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.40, 0.72)"},
                "minecraft:particle_initial_speed": "math.random(2.0, 5.2)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, 0.35, 0], "linear_drag_coefficient": 1.2},
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.28 + 0.16 * math.sin((v.particle_age / v.particle_lifetime) * 3.14159)",
                        "0.28 + 0.16 * math.sin((v.particle_age / v.particle_lifetime) * 3.14159)",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": ["variable.cr", "variable.cg", "variable.cb", "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.5)"]
                },
            },
        },
    })

    # 20. fcx:pc_saw_sparks (chispas metalicas incandescentes naranja/blanco proyectadas por el disco sierra)
    write_json(RP / "particles" / "fcx_pc_saw_sparks.particle.json", {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "fcx:pc_saw_sparks",
                "basic_render_parameters": {"material": "particles_add", "texture": "textures/particle/fcx_pc_spark"},
            },
            "components": {
                "minecraft:emitter_initialization": {"creation_expression": init_rgb.format(dr="1.0", dg="0.62", db="0.16")},
                "minecraft:emitter_rate_instant": {"num_particles": 10},
                "minecraft:emitter_lifetime_once": {"active_time": 0.06},
                "minecraft:emitter_shape_sphere": {"radius": 0.22, "direction": "outwards"},
                "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.22, 0.44)"},
                "minecraft:particle_initial_speed": "math.random(3.4, 7.6)",
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, -6.5, 0], "linear_drag_coefficient": 1.1},
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.22 * (1.0 - 0.50 * (v.particle_age / v.particle_lifetime))",
                        "0.22 * (1.0 - 0.50 * (v.particle_age / v.particle_lifetime))",
                    ],
                    "facing_camera_mode": "rotate_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {
                    "color": ["variable.cr", "variable.cg", "variable.cb", "1.0 - math.pow(v.particle_age / v.particle_lifetime, 1.6)"]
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


def generate_phase3_qa_sheet(geos: list[dict], atlas_img: Image.Image, icons: dict[str, Image.Image]) -> Path:
    pad = 10
    tile_w = 136
    tile_h = 154
    pair_w = tile_w * 2 + 4
    p3_specs = [
        (16, "v16: Singularidad"),
        (17, "v17: Cohete Tormenta"),
        (18, "v18: Bomba Sismica"),
        (19, "v19: Tornado de Fuego"),
        (20, "v20: Rayo Orbital"),
        (21, "v21: Antigravedad"),
        (22, "v22: Geiser Magma"),
        (23, "v23: Esfera Plasma"),
        (24, "v24: Enjambre Cohetes"),
        (25, "v25: Bateria Supernova 300"),
    ]
    # Grid 3 columnas x 4 filas (10 variantes nuevas) + panel inferior para Atlas 128x256 + 10 iconos
    cols = 3
    w = cols * pair_w + (cols + 1) * pad
    row_h = tile_h + 24
    h = 40 + 4 * (row_h + pad) + 276 + pad

    sheet = Image.new("RGBA", (w, h), (11, 14, 22, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 12), "FCX Pirotecnia Clandestina FASE 3 - 10 Variantes 3D (v16..v25) + Atlas 128x256 + 10 Iconos 16x16", fill=(236, 132, 255, 255))

    for idx, (var_idx, lbl) in enumerate(p3_specs):
        col = idx % cols
        row = idx // cols
        x0 = pad + col * (pair_w + pad)
        y0 = 40 + row * (row_h + pad)
        f_scale = 2.9 if var_idx == 25 else 4.2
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

    # Panel inferior: Atlas 128x256 + 10 nuevos iconos Fase 3 en 2 filas de 5
    y_bot = 40 + 4 * (row_h + pad)
    draw.rectangle([pad, y_bot, pad + 168, y_bot + 266], fill=(20, 25, 38, 255))
    atlas_scaled = atlas_img.resize((120, 240), Image.NEAREST)
    sheet.paste(atlas_scaled, (pad + 24, y_bot + 6), atlas_scaled)
    draw.text((pad + 12, y_bot + 250), f"Atlas 128x256 ({len(TILES)}t)", fill=(242, 246, 255, 255))

    ix_start = pad + 180
    rem_w = w - ix_start - pad
    slot_w = (rem_w - 4 * 8) // 5
    for idx, (key, _, _, _, _, _, _) in enumerate(ITEM_SPECS[22:]):
        c = idx % 5
        r = idx // 5
        sx = ix_start + c * (slot_w + 8)
        sy = y_bot + r * 124
        draw.rectangle([sx, sy, sx + slot_w, sy + 112], fill=(22, 28, 42, 255))
        ic = icons[f"fcx_{key}"].resize((72, 72), Image.NEAREST)
        sheet.paste(ic, (sx + (slot_w - 72) // 2, sy + 10), ic)
        draw.text((sx + 6, sy + 90), key[:17], fill=(224, 232, 248, 255))

    out = QA_DIR / "pyro_combat_phase3_qa.png"
    sheet.save(out, optimize=True)
    return out


def generate_phase4a_qa_sheet(geos: list[dict], atlas_img: Image.Image, icons: dict[str, Image.Image]) -> Path:
    pad = 10
    tile_w = 136
    tile_h = 154
    pair_w = tile_w * 2 + 4
    p4_specs = [
        (26, "v26: Rueda Catalina"),
        (27, "v27: Dragon de Fuego"),
        (28, "v28: Prisma Laser"),
        (29, "v29: Cohete Doble Helice"),
        (30, "v30: Bomba Toxica"),
        (31, "v31: Lluvia Meteoritos"),
        (32, "v32: Mina Catapulta"),
        (33, "v33: Bomba Domino"),
        (34, "v34: Bomba Crono"),
    ]
    # Grid 3 columnas x 3 filas (9 variantes nuevas) + panel inferior para Atlas 128x256 + 9 iconos
    cols = 3
    w = cols * pair_w + (cols + 1) * pad
    row_h = tile_h + 24
    h = 40 + 3 * (row_h + pad) + 276 + pad

    sheet = Image.new("RGBA", (w, h), (11, 14, 22, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 12), "FCX Pirotecnia Clandestina FASE 4A - 9 Variantes 3D (v26..v34) + Atlas 128x256 + 9 Iconos 16x16", fill=(112, 255, 198, 255))

    for idx, (var_idx, lbl) in enumerate(p4_specs):
        col = idx % cols
        row = idx // cols
        x0 = pad + col * (pair_w + pad)
        y0 = 40 + row * (row_h + pad)
        f_scale = 3.9 if var_idx in (26, 27) else 4.2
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

    # Panel inferior: Atlas 128x256 + 9 nuevos iconos Fase 4A en 2 filas de 5
    y_bot = 40 + 3 * (row_h + pad)
    draw.rectangle([pad, y_bot, pad + 168, y_bot + 266], fill=(20, 25, 38, 255))
    atlas_scaled = atlas_img.resize((120, 240), Image.NEAREST)
    sheet.paste(atlas_scaled, (pad + 24, y_bot + 6), atlas_scaled)
    draw.text((pad + 12, y_bot + 250), f"Atlas 128x256 ({len(TILES)}t)", fill=(242, 246, 255, 255))

    ix_start = pad + 180
    rem_w = w - ix_start - pad
    slot_w = (rem_w - 4 * 8) // 5
    for idx, (key, _, _, _, _, _, _) in enumerate(ITEM_SPECS[32:]):
        c = idx % 5
        r = idx // 5
        sx = ix_start + c * (slot_w + 8)
        sy = y_bot + r * 124
        draw.rectangle([sx, sy, sx + slot_w, sy + 112], fill=(22, 28, 42, 255))
        ic = icons[f"fcx_{key}"].resize((72, 72), Image.NEAREST)
        sheet.paste(ic, (sx + (slot_w - 72) // 2, sy + 10), ic)
        draw.text((sx + 6, sy + 90), key[:17], fill=(224, 232, 248, 255))

    out = QA_DIR / "pyro_combat_phase4a_qa.png"
    sheet.save(out, optimize=True)
    return out


def generate_phase4b_qa_sheet(geos: list[dict], atlas_img: Image.Image, icons: dict[str, Image.Image]) -> Path:
    pad = 10
    tile_w = 136
    tile_h = 154
    pair_w = tile_w * 2 + 4
    p4b_specs = [
        (35, "v35: Dron Kamikaze"),
        (36, "v36: Bomba Portal"),
        (37, "v37: Torreta Pirotecnica"),
        (38, "v38: Pinata Explosiva"),
        (39, "v39: Cadena Tesla"),
        (40, "v40: Disco Sierra"),
        (41, "v41: Ventisca Glacial"),
        (42, "v42: Fiesta Confeti"),
        (43, "v43: Armagedon 500"),
    ]
    cols = 3
    w = cols * pair_w + (cols + 1) * pad
    row_h = tile_h + 24
    h = 40 + 3 * (row_h + pad) + 276 + pad

    sheet = Image.new("RGBA", (w, h), (11, 14, 22, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 12), "FCX Pirotecnia Clandestina FASE 4B - Hito 50 (v35..v43) + Atlas 128x256 + 9 Iconos 16x16", fill=(255, 198, 92, 255))

    for idx, (var_idx, lbl) in enumerate(p4b_specs):
        col = idx % cols
        row = idx // cols
        x0 = pad + col * (pair_w + pad)
        y0 = 40 + row * (row_h + pad)
        f_scale = 2.6 if var_idx == 43 else (4.0 if var_idx in (35, 37, 38) else 4.2)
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

    y_bot = 40 + 3 * (row_h + pad)
    draw.rectangle([pad, y_bot, pad + 168, y_bot + 266], fill=(20, 25, 38, 255))
    atlas_scaled = atlas_img.resize((120, 240), Image.NEAREST)
    sheet.paste(atlas_scaled, (pad + 24, y_bot + 6), atlas_scaled)
    draw.text((pad + 12, y_bot + 250), f"Atlas 128x256 ({len(TILES)}t)", fill=(242, 246, 255, 255))

    ix_start = pad + 180
    rem_w = w - ix_start - pad
    slot_w = (rem_w - 4 * 8) // 5
    for idx, (key, _, _, _, _, _, _) in enumerate(ITEM_SPECS[41:]):
        c = idx % 5
        r = idx // 5
        sx = ix_start + c * (slot_w + 8)
        sy = y_bot + r * 124
        draw.rectangle([sx, sy, sx + slot_w, sy + 112], fill=(22, 28, 42, 255))
        ic = icons[f"fcx_{key}"].resize((72, 72), Image.NEAREST)
        sheet.paste(ic, (sx + (slot_w - 72) // 2, sy + 10), ic)
        draw.text((sx + 6, sy + 90), key[:17], fill=(224, 232, 248, 255))

    out = QA_DIR / "pyro_combat_phase4b_qa.png"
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
    qa_p3_png = generate_phase3_qa_sheet(geos, atlas_img, icons)
    qa_p4_png = generate_phase4a_qa_sheet(geos, atlas_img, icons)
    qa_p4b_png = generate_phase4b_qa_sheet(geos, atlas_img, icons)
    print(f"[OK] Atlas: {atlas_path.name} ({len(TILES)} tiles verificados std>=6.0)")
    print(f"[OK] Modelos 3D: {len(geos)} variantes | Iconos: {len(icons)} | Particulas: 20 | Recetas: {len(ITEM_SPECS)}")
    print(f"[OK] Render QA 3D Fase 1: {qa_png}")
    print(f"[OK] Render QA 3D Fase 2: {qa_p2_png}")
    print(f"[OK] Render QA 3D Fase 3: {qa_p3_png}")
    print(f"[OK] Render QA 3D Fase 4A: {qa_p4_png}")
    print(f"[OK] Render QA 3D Fase 4B: {qa_p4b_png}")


if __name__ == "__main__":
    main()
