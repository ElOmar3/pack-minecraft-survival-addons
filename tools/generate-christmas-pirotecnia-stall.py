#!/usr/bin/env python3
"""
Generador reproducible — Fase 9C (v1.10.0):
Puesto 3D de Pirotecnia Mexicana ("El Puesto de Don Cohete")
- Entidad compuesta unica: fcx:pirotecnia_stall (Puesto + Mercancia 3D + NPC Don Cohete)
- Atlas 128x128 pixel-art per-face UV con sombreado direccional, AO y recortes alphatest
- Geometria compacta geometry.fcx_pirotecnia_stall (~2.6b ancho x 2.5b alto x 1.7b fondo)
- Animaciones idle_ambient, head_look, wave_greet + Animation Controller + Render Controller
- Definicion BP (1.21.0) invulnerable, persistente, interactiva + look_at_player
- Traducciones duales (RP y BP UTF-8 sin BOM)
- Panel QA 3D per-texel en docs/qa_audit/phase9c_pirotecnia_stall.png (fuera de Git)
"""

import json
import math
import os
import random
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RP_DIR = os.path.join(ROOT, "resource_packs", "christmas_event_rp")
BP_DIR = os.path.join(ROOT, "behavior_packs", "christmas_event_addon")
QA_DIR = os.path.join(ROOT, "docs", "qa_audit")

RP_TEX_ENT = os.path.join(RP_DIR, "textures", "entity", "fcx")
RP_MODELS = os.path.join(RP_DIR, "models", "entity")
RP_ANIMS = os.path.join(RP_DIR, "animations")
RP_ANIM_CTRL = os.path.join(RP_DIR, "animation_controllers")
RP_RCS = os.path.join(RP_DIR, "render_controllers")
RP_ENTITIES = os.path.join(RP_DIR, "entity")
BP_ENTITIES = os.path.join(BP_DIR, "entities")

for d in (RP_TEX_ENT, RP_MODELS, RP_ANIMS, RP_ANIM_CTRL, RP_RCS, RP_ENTITIES, BP_ENTITIES, QA_DIR):
    os.makedirs(d, exist_ok=True)


def clamp(v: float, lo: int = 0, hi: int = 255) -> int:
    return max(lo, min(hi, int(round(v))))


def shade(rgb: tuple[int, int, int], factor: float, alpha: int = 255) -> tuple[int, int, int, int]:
    return (clamp(rgb[0] * factor), clamp(rgb[1] * factor), clamp(rgb[2] * factor), alpha)


def write_json(path: str, data: dict, compact: bool = False) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        if compact:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        else:
            json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


# =========================================================================
# 1. ATLAS 128x128 PIXEL-ART CON SOMBREADO DIRECCIONAL Y AO
# =========================================================================

def fill_tile(img: Image.Image, col: int, row: int, fn, w: int = 16, h: int = 16) -> None:
    px = img.load()
    x0, y0 = col * 16, row * 16
    for ly in range(h):
        for lx in range(w):
            px[x0 + lx, y0 + ly] = fn(lx, ly)


def generate_stall_atlas() -> str:
    rng = random.Random(90903)
    img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))

    # --- ROW 0: Madera, Mostrador, Faldon y Cajas ---
    # (0,0) Oak planks horizontal
    def oak_plank(lx, ly):
        seam = (ly in (0, 5, 10, 15)) or (ly < 5 and lx == 11) or (5 <= ly < 10 and lx == 4) or (ly >= 10 and lx == 13)
        grain = math.sin(lx * 0.7 + ly * 0.35) * 0.05 + rng.uniform(-0.04, 0.04)
        base = (158, 114, 68)
        f = (0.68 if seam else 1.0 + grain)
        if ly in (1, 6, 11):
            f += 0.08
        if lx in (0, 15):
            f *= 0.90
        return shade(base, f)

    fill_tile(img, 0, 0, oak_plank)

    # (1,0) Dark spruce timber (vertical posts & trim)
    def dark_timber(lx, ly):
        grain = math.sin(ly * 0.55 + lx * 1.1) * 0.06 + rng.uniform(-0.03, 0.03)
        base = (86, 54, 34)
        f = 1.0 + grain
        if lx in (0, 15):
            f *= 0.76
        elif lx == 1:
            f *= 1.14
        if ly in (0, 15):
            f *= 0.84
        return shade(base, f)

    fill_tile(img, 1, 0, dark_timber)

    # (2,0) Polished countertop oak
    def counter_top(lx, ly):
        seam = ly in (0, 8, 15)
        grain = math.sin(lx * 0.5 + ly * 0.25) * 0.04 + rng.uniform(-0.03, 0.03)
        base = (182, 132, 78)
        f = 0.74 if seam else 1.02 + grain
        if ly in (1, 9):
            f += 0.09
        if lx in (0, 15):
            f *= 0.85
        return shade(base, f)

    fill_tile(img, 2, 0, counter_top)

    # (3,0) Platform deck planks
    def deck_plank(lx, ly):
        seam = (lx in (0, 4, 8, 12)) or (ly in (0, 15))
        base = (122, 86, 52)
        f = 0.72 if seam else 0.98 + rng.uniform(-0.04, 0.04)
        return shade(base, f)

    fill_tile(img, 3, 0, deck_plank)

    # (4,0) Festive crimson & gold counter drape (front)
    def drape_front(lx, ly):
        # Gold top border & bottom tassels + center diamond emblem
        fold = math.sin(lx * 0.85) * 0.08
        if ly in (0, 1):
            return shade((238, 192, 46), 1.05 - ly * 0.1 + fold * 0.5)
        if ly == 13:
            return shade((238, 192, 46), 1.02 + fold * 0.4)
        if ly in (14, 15):
            # Gold fringe tassels
            if lx % 2 == 0:
                return shade((246, 206, 62), 0.95 if ly == 14 else 0.82)
            return shade((148, 22, 26), 0.80)
        # Center gold diamond star motif
        dist = abs(lx - 7.5) + abs(ly - 7.0)
        if 3.2 <= dist <= 4.3:
            return shade((244, 204, 58), 1.08)
        if dist < 1.8:
            return shade((255, 226, 98), 1.12)
        # Deep festive crimson cloth with vertical drape pleats
        base = (192, 28, 34)
        return shade(base, 0.96 + fold + rng.uniform(-0.02, 0.02))

    fill_tile(img, 4, 0, drape_front)

    # (5,0) Drape side
    def drape_side(lx, ly):
        fold = math.sin(lx * 1.1) * 0.09
        if ly in (0, 1, 13, 14):
            return shade((236, 190, 44), 0.95 + fold * 0.5)
        return shade((176, 24, 30), 0.94 + fold)

    fill_tile(img, 5, 0, drape_side)

    # (6,0) Gunpowder wooden crate side
    def crate_side(lx, ly):
        border = lx <= 1 or lx >= 14 or ly <= 1 or ly >= 14
        if border:
            return shade((108, 70, 38), 0.92 + rng.uniform(-0.04, 0.04))
        # Red hazard diamond in center
        d = abs(lx - 7.5) + abs(ly - 7.5)
        if d <= 3.6:
            if d <= 1.5:
                return shade((248, 212, 66), 1.05)
            return shade((204, 34, 34), 1.0)
        seam = ly in (5, 10)
        return shade((154, 108, 62), 0.78 if seam else 1.0 + rng.uniform(-0.04, 0.04))

    fill_tile(img, 6, 0, crate_side)

    # (7,0) Crate top
    def crate_top(lx, ly):
        border = lx <= 1 or lx >= 14 or ly <= 1 or ly >= 14
        diag = abs(lx - ly) <= 1
        if border or diag:
            return shade((112, 74, 42), 0.94 + rng.uniform(-0.03, 0.03))
        return shade((152, 106, 60), 1.0 + rng.uniform(-0.04, 0.04))

    fill_tile(img, 7, 0, crate_top)

    # --- ROW 1: Toldo, Cenefa, Linterna y Letrero Frontal ---
    # (0,1)..(1,1) 32x16 Striped festive awning (Red / Cream / Festive Green)
    def awning_stripes(lx, ly):
        stripe = (lx // 4) % 4
        if stripe == 0:
            base = (198, 28, 34)   # Festive red
        elif stripe == 1:
            base = (244, 236, 214) # Warm cream
        elif stripe == 2:
            base = (28, 128, 56)   # Festive pine green
        else:
            base = (244, 236, 214) # Warm cream
        # Subtle woven canvas texture + shadow near edges
        weave = ((lx + ly) % 2) * 0.03 - 0.015
        edge_ao = 0.86 if (ly == 0 or ly == 15) else 1.0
        seam_line = 0.88 if (lx % 4 == 0) else 1.0
        return shade(base, (1.0 + weave + rng.uniform(-0.02, 0.02)) * edge_ao * seam_line)

    fill_tile(img, 0, 1, awning_stripes, w=32, h=16)

    # (2,1) Scalloped awning cenefa / valence (alphatest cutout bottom)
    def awning_cenefa(lx, ly):
        # Bottom scalloped cutouts (2 arches across 16px)
        local_x = (lx % 8) - 3.5
        arch_y = 11.5 + math.sqrt(max(0.0, 16.0 - local_x * local_x))
        if ly > arch_y:
            return (0, 0, 0, 0)
        if ly >= arch_y - 1.4:
            return shade((246, 204, 56), 1.05)  # Gold scalloped trim
        if ly <= 1:
            return shade((238, 192, 46), 0.92)
        stripe = (lx // 4) % 2
        base = (198, 28, 34) if stripe == 0 else (28, 128, 56)
        return shade(base, 0.96 + rng.uniform(-0.03, 0.03))

    fill_tile(img, 2, 1, awning_cenefa)

    # (3,1) Warm glowing lantern glass
    def lantern_glass(lx, ly):
        if lx in (0, 15) or ly in (0, 15) or lx in (7, 8):
            return shade((46, 42, 48), 0.95)  # Iron cage
        dist = math.hypot((lx - 7.5) / 6.5, (ly - 7.5) / 6.5)
        if dist < 0.45:
            return shade((255, 248, 196), 1.05)  # Hot candle core
        elif dist < 0.85:
            return shade((255, 206, 78), 1.0)    # Warm amber glow
        return shade((228, 146, 36), 0.94)

    fill_tile(img, 3, 1, lantern_glass)

    # (4,1) Dark iron lantern cap / hardware
    def dark_iron(lx, ly):
        f = 0.85 if (lx in (0, 15) or ly in (0, 15)) else 1.05 + rng.uniform(-0.05, 0.05)
        return shade((58, 58, 66), f)

    fill_tile(img, 4, 1, dark_iron)

    # (5,1)..(7,1) 48x16 Signboard plaque ("DON COHETE" + rocket + gold star)
    sign_img = Image.new("RGBA", (48, 16), (0, 0, 0, 0))
    spx = sign_img.load()
    for sy in range(16):
        for sx in range(48):
            if sx in (0, 47) or sy in (0, 15):
                spx[sx, sy] = shade((74, 44, 24), 0.90)
            elif sx in (1, 46) or sy in (1, 14):
                spx[sx, sy] = shade((238, 194, 52), 1.02)
            else:
                # Deep crimson lacquer background with subtle vignette
                vign = 1.0 - 0.14 * abs(sy - 7.5) / 7.5
                spx[sx, sy] = shade((146, 20, 26), vign + rng.uniform(-0.02, 0.02))

    # Draw pixel-art mini rocket emblem on left (x=3..9, y=3..12)
    rocket_px = [
        (6, 3, (255, 220, 68)),
        (5, 4, (240, 56, 48)), (6, 4, (255, 232, 92)), (7, 4, (240, 56, 48)),
        (5, 5, (248, 244, 236)), (6, 5, (240, 56, 48)), (7, 5, (248, 244, 236)),
        (5, 6, (44, 168, 72)), (6, 6, (248, 244, 236)), (7, 6, (44, 168, 72)),
        (5, 7, (240, 56, 48)), (6, 7, (248, 244, 236)), (7, 7, (240, 56, 48)),
        (4, 8, (232, 182, 46)), (5, 8, (240, 56, 48)), (6, 8, (240, 56, 48)), (7, 8, (240, 56, 48)), (8, 8, (232, 182, 46)),
        (6, 9, (182, 134, 78)), (6, 10, (182, 134, 78)),
        (5, 11, (255, 168, 36)), (6, 11, (255, 242, 128)), (7, 11, (255, 168, 36)),
        (6, 12, (255, 122, 24)),
    ]
    for rx, ry, rc in rocket_px:
        spx[rx, ry] = (*rc, 255)

    # Draw pixel-art golden star on right (x=38..44, y=4..11)
    star_px = [
        (41, 4), (41, 5), (39, 6), (40, 6), (41, 6), (42, 6), (43, 6),
        (40, 7), (41, 7), (42, 7), (40, 8), (41, 8), (42, 8),
        (39, 9), (41, 9), (43, 9), (38, 10), (44, 10),
    ]
    for rx, ry in star_px:
        spx[rx, ry] = (255, 224, 72, 255) if (rx == 41 or ry == 7) else (232, 178, 36, 255)

    # Crisp 3x5 pixel font for "PIROTECNIA" / "COHETES" -> "COHETES" centered cleanly!
    FONT_3X5 = {
        "C": ["111", "100", "100", "100", "111"],
        "O": ["111", "101", "101", "101", "111"],
        "H": ["101", "101", "111", "101", "101"],
        "E": ["111", "100", "110", "100", "111"],
        "T": ["111", "010", "010", "010", "010"],
        "S": ["111", "100", "111", "001", "111"],
    }
    word = "COHETES"
    wx = 11
    for ch in word:
        glyph = FONT_3X5[ch]
        for gy in range(5):
            for gx in range(3):
                if glyph[gy][gx] == "1":
                    # Drop shadow + bright gold pixel
                    spx[wx + gx, 6 + gy] = (86, 12, 16, 255)
                    spx[wx + gx, 5 + gy] = (255, 232, 108, 255) if gy <= 1 else (244, 198, 52, 255)
        wx += 4
    # Festive little dots beneath word
    for dx in range(11, 37, 3):
        spx[dx, 12] = (52, 188, 84, 255) if (dx % 6 == 2) else (248, 240, 220, 255)
    img.paste(sign_img, (80, 16))

    # --- ROW 2: Papel Picado (6 colores con recortes alphatest!) + Rehilete ---
    papel_colors = [
        (216, 36, 44),   # Red
        (36, 156, 68),   # Green
        (246, 198, 42),  # Gold
        (218, 48, 152),  # Magenta
        (42, 186, 228),  # Cyan
        (242, 118, 32),  # Orange
    ]
    for ci, base_c in enumerate(papel_colors):
        def make_papel(bc=base_c, idx=ci):
            def fn(lx, ly):
                # Top string
                if ly == 0:
                    return shade((230, 218, 190), 0.95)
                # Bottom triangular scalloped cutout
                if ly >= 13:
                    tooth = abs((lx % 4) - 1.5)
                    if ly == 15 and tooth > 0.6:
                        return (0, 0, 0, 0)
                    if ly == 14 and tooth > 1.2:
                        return (0, 0, 0, 0)
                # Side margin cutout notches
                if lx in (0, 15) and ly in (3, 7, 11):
                    return (0, 0, 0, 0)
                # Center diamond / star cutout lattice (authentic papel picado!)
                d = abs(lx - 7.5) + abs(ly - 6.8)
                if 1.8 < d < 3.2:
                    return (0, 0, 0, 0)
                if (lx in (3, 12) and ly in (3, 10)):
                    return (0, 0, 0, 0)
                # Crisp paper shading
                f = 1.06 if ly <= 2 else (0.94 if ly >= 12 else 1.0)
                if d <= 1.8:
                    f *= 1.12
                return shade(bc, f + rng.uniform(-0.02, 0.02))
            return fn
        fill_tile(img, ci, 2, make_papel())

    # (6,2) Mini Rehilete wheel face
    def rehilete_face(lx, ly):
        dx, dy = lx - 7.5, ly - 7.5
        r = math.hypot(dx, dy)
        if r > 7.6:
            return (0, 0, 0, 0)
        if r < 2.2:
            return shade((246, 202, 52), 1.08)
        ang = math.atan2(dy, dx)
        seg = int(((ang + math.pi) / (2 * math.pi)) * 8) % 4
        cols = [(214, 38, 44), (38, 162, 74), (246, 196, 44), (48, 152, 228)]
        return shade(cols[seg], 0.96 + (0.08 if r > 5.8 else 0.0))

    fill_tile(img, 6, 2, rehilete_face)

    # (7,2) Mini Rehilete cartridge tube
    def tube_stripe(lx, ly):
        stripe = ((lx + ly) // 3) % 2
        base = (204, 38, 42) if stripe == 0 else (244, 232, 204)
        return shade(base, 0.95 + rng.uniform(-0.03, 0.03))

    fill_tile(img, 7, 2, tube_stripe)

    # --- ROW 3: Mercancia 3D sobre el mostrador ---
    # (0,3) Mini Bateria side (red/gold festive wrap + star)
    def bateria_side(lx, ly):
        if ly in (0, 1, 14, 15):
            return shade((242, 196, 46), 1.02)
        if ly in (2, 13):
            return shade((32, 136, 58), 0.98)
        d = abs(lx - 7.5) + abs(ly - 7.5)
        if d <= 2.6:
            return shade((255, 224, 72), 1.10)
        return shade((202, 30, 36), 0.95 + (0.06 if (lx % 4 == 0) else 0.0))

    fill_tile(img, 0, 3, bateria_side)

    # (1,3) Mini Bateria top (3x3 dark mortar tubes with foil rims!)
    def bateria_top(lx, ly):
        if lx in (0, 15) or ly in (0, 15):
            return shade((212, 174, 52), 0.95)
        for cx in (3.5, 7.5, 11.5):
            for cy in (3.5, 7.5, 11.5):
                r = math.hypot(lx - cx, ly - cy)
                if r <= 1.25:
                    return shade((36, 30, 34), 0.92)  # Dark mortar bore
                if r <= 1.85:
                    return shade((224, 212, 192), 1.04)  # Foil paper lip
        return shade((184, 32, 36), 0.92)

    fill_tile(img, 1, 3, bateria_top)

    # (2,3) Mini Volcan Dorado cone
    def volcan_cone(lx, ly):
        if ly <= 2:
            return shade((54, 46, 48), 0.95)
        if ly >= 13:
            return shade((242, 196, 46), 1.02)
        wave = math.sin(lx * 1.2) * 1.5
        if ly < 8 + wave:
            return shade((248, 172, 36), 1.04)
        return shade((202, 34, 34), 0.98)

    fill_tile(img, 2, 3, volcan_cone)

    # (3,3) Charred nozzle / fuse
    def charred_fuse(lx, ly):
        if (lx + ly) % 3 == 0:
            return shade((214, 186, 128), 0.95)
        return shade((52, 46, 44), 0.95 + rng.uniform(-0.05, 0.05))

    fill_tile(img, 3, 3, charred_fuse)

    # (4,3) Open box interior packed with colorful brujitas/palomas
    def open_box_fill(lx, ly):
        if lx <= 1 or lx >= 14 or ly <= 1 or ly >= 14:
            return shade((126, 86, 48), 0.92)
        cell = ((lx - 2) // 3 + (ly - 2) // 3 * 2) % 4
        cols = [(214, 38, 42), (242, 236, 218), (246, 196, 46), (44, 154, 68)]
        if (lx - 2) % 3 == 0 or (ly - 2) % 3 == 0:
            return shade((96, 68, 40), 0.85)
        return shade(cols[cell], 1.02)

    fill_tile(img, 4, 3, open_box_fill)

    # (5,3) Rocket tricolor body
    def rocket_body(lx, ly):
        band = (ly // 4) % 3
        cols = [(36, 152, 66), (246, 242, 234), (212, 34, 38)]
        return shade(cols[band], 0.96 + (0.08 if lx in (4, 5, 10, 11) else 0.0))

    fill_tile(img, 5, 3, rocket_body)

    # (6,3) Rocket gold nose cone
    def rocket_gold(lx, ly):
        f = 1.12 - (ly / 16.0) * 0.24
        return shade((246, 202, 54), f)

    fill_tile(img, 6, 3, rocket_gold)

    # (7,3) Shelf festive box (green/gold/red)
    def shelf_box(lx, ly):
        if lx in (7, 8) or ly in (7, 8):
            return shade((246, 202, 54), 1.05)
        if lx in (0, 15) or ly in (0, 15):
            return shade((20, 96, 44), 0.86)
        return shade((34, 138, 62), 0.98 + rng.uniform(-0.03, 0.03))

    fill_tile(img, 7, 3, shelf_box)

    # --- ROW 4: NPC Don Cohete Cabeza y Sombrero ---
    # (0,4) Don Cohete Face (-Z front)
    def npc_face(lx, ly):
        skin = (224, 174, 132)
        # Hairline / sideburns at top & edges
        if ly <= 2:
            return shade((88, 62, 46), 0.92 + (0.12 if (lx % 3 == 0) else 0.0))
        if lx in (0, 15) and ly <= 9:
            return shade((96, 70, 54), 0.95)
        # Thick bushy eyebrows (ly=5)
        if ly == 5 and (lx in (3, 4, 5) or lx in (10, 11, 12)):
            return shade((76, 54, 42), 0.95)
        # Eyes (ly=6..7)
        if ly in (6, 7) and lx in (4, 5, 10, 11):
            if ly == 6 and lx in (4, 10):
                return (248, 248, 252, 255)  # Eye sparkle
            if lx in (5, 11):
                return (38, 30, 26, 255)     # Warm dark pupil
            return (236, 236, 242, 255)
        # Rosy warm cheeks (ly=8..9)
        if ly in (8, 9) and (lx in (2, 3) or lx in (12, 13)):
            return shade((224, 132, 114), 0.98)
        # Salt-and-pepper mustache base behind 3D mustache (ly=10..11)
        if ly in (10, 11) and 3 <= lx <= 12:
            return shade((112, 96, 86), 1.05 if (lx + ly) % 2 == 0 else 0.82)
        # Friendly smile & chin beard shadow (ly=12..14)
        if ly == 12 and 6 <= lx <= 9:
            return shade((146, 76, 66), 0.95)
        if ly >= 14 and 3 <= lx <= 12:
            return shade((126, 104, 92), 0.92)
        # Warm skin shading
        edge = 0.90 if (lx in (0, 15) or ly == 15) else 1.0
        return shade(skin, edge + rng.uniform(-0.02, 0.02))

    fill_tile(img, 0, 4, npc_face)

    # (1,4) Don Cohete head side/back (salt-and-pepper hair)
    def npc_hair(lx, ly):
        if ly >= 12:
            return shade((216, 166, 124), 0.94)
        salt = (lx * 3 + ly * 5) % 7 == 0
        base = (168, 162, 156) if salt else (78, 56, 42)
        return shade(base, 0.95 + rng.uniform(-0.04, 0.04))

    fill_tile(img, 1, 4, npc_hair)

    # (2,4) 3D Mustache & Nose texture
    def npc_mustache(lx, ly):
        salt = (lx + ly * 2) % 4 == 0
        base = (196, 190, 184) if salt else (94, 72, 58)
        return shade(base, 1.05 if ly <= 5 else 0.86)

    fill_tile(img, 2, 4, npc_mustache)

    # (3,4) Festive Hat Crown (velvet red + gold band)
    def hat_crown(lx, ly):
        if ly in (12, 13, 14):
            return shade((246, 202, 52), 1.04 if (lx % 2 == 0) else 0.88)
        if ly == 15:
            return shade((34, 138, 60), 0.96)
        return shade((204, 28, 34), 1.06 - (ly / 16.0) * 0.16 + rng.uniform(-0.03, 0.03))

    fill_tile(img, 3, 4, hat_crown)

    # (4,4) Festive Hat Brim (green/gold embroidered trim + white fur edge)
    def hat_brim(lx, ly):
        if ly in (0, 15) or lx in (0, 15):
            return shade((244, 244, 248), 1.02)
        if (lx + ly) % 4 == 0:
            return shade((246, 204, 56), 1.06)
        return shade((34, 134, 58), 0.96 + rng.uniform(-0.03, 0.03))

    fill_tile(img, 4, 4, hat_brim)

    # (5,4) Fluffy white fur / pom-pom
    def white_fur(lx, ly):
        f = 0.92 if (lx in (0, 15) or ly in (0, 15)) else 1.02 + rng.uniform(-0.04, 0.04)
        return shade((244, 242, 248), f)

    fill_tile(img, 5, 4, white_fur)

    # (6,4) Cream artisan shirt sleeve
    def shirt_sleeve(lx, ly):
        if ly >= 13:
            return shade((196, 174, 142), 0.92)  # Rolled cuff
        fold = math.sin(ly * 0.9) * 0.04
        return shade((240, 232, 212), 0.98 + fold + rng.uniform(-0.02, 0.02))

    fill_tile(img, 6, 4, shirt_sleeve)

    # (7,4) Warm artisan hand skin
    def npc_skin(lx, ly):
        edge = 0.90 if (lx in (0, 15) or ly in (0, 15)) else 1.0
        return shade((224, 174, 132), edge + rng.uniform(-0.02, 0.02))

    fill_tile(img, 7, 4, npc_skin)

    # --- ROW 5: NPC Cuerpo, Mandil de Cuero, Botas y Stock ---
    # (0,5) Don Cohete Torso Front (cream shirt + red bandana + leather apron + pockets)
    def npc_torso_front(lx, ly):
        # Top cream shirt collar & red festive kerchief (ly=0..3)
        if ly <= 2:
            if 5 <= lx <= 10 and ly >= 1:
                return shade((204, 30, 36), 1.02)  # Red bandana
            return shade((240, 232, 212), 0.98)
        if ly == 3 and 6 <= lx <= 9:
            return shade((204, 30, 36), 0.94)
        # Apron straps (lx=3..4 and lx=11..12)
        if ly <= 4:
            if lx in (3, 4, 11, 12):
                return shade((120, 72, 40), 1.0)
            return shade((240, 232, 212), 0.96)
        # Brass apron buckles (ly=5)
        if ly == 5 and lx in (3, 4, 11, 12):
            return shade((246, 202, 56), 1.08)
        # Side shirt peek (lx=0..1, 14..15)
        if lx in (0, 1, 14, 15):
            return shade((234, 224, 202), 0.92)
        # Leather apron body (rich saddle brown)
        if ly == 9:
            return shade((88, 50, 28), 0.90)  # Waist belt
        if ly == 9 and lx in (7, 8):
            return shade((246, 202, 56), 1.10)  # Belt buckle
        # Pockets with red/gold fireworks peeking out (ly=10..13)
        if 10 <= ly <= 13 and (lx in (3, 4, 5) or lx in (10, 11, 12)):
            if ly == 10 and lx in (4, 11):
                return shade((220, 38, 42), 1.08)  # Red firework peeking
            if ly == 10 and lx in (5, 12):
                return shade((246, 204, 56), 1.08) # Gold firework peeking
            return shade((96, 56, 32), 0.92)       # Leather pocket
        return shade((124, 74, 42), 0.98 + rng.uniform(-0.04, 0.04))

    fill_tile(img, 0, 5, npc_torso_front)

    # (1,5) Don Cohete Torso Back (cream shirt + crossed apron straps)
    def npc_torso_back(lx, ly):
        if ly == 9:
            return shade((114, 68, 38), 0.95)
        if abs(lx - ly) <= 1 or abs((15 - lx) - ly) <= 1:
            if 2 <= ly <= 9:
                return shade((118, 70, 38), 0.96)
        return shade((236, 228, 208), 0.95 + rng.uniform(-0.02, 0.02))

    fill_tile(img, 1, 5, npc_torso_back)

    # (2,5) Torso Side
    def npc_torso_side(lx, ly):
        if ly == 9:
            return shade((114, 68, 38), 0.95)
        if lx <= 7:
            return shade((120, 72, 40), 0.94)
        return shade((236, 228, 208), 0.95)

    fill_tile(img, 2, 5, npc_torso_side)

    # (3,5) Dark artisan trousers
    def npc_pants(lx, ly):
        seam = lx in (0, 15)
        return shade((56, 62, 82), 0.84 if seam else 0.98 + rng.uniform(-0.03, 0.03))

    fill_tile(img, 3, 5, npc_pants)

    # (4,5) Dark leather boots
    def npc_boots(lx, ly):
        if ly >= 13:
            return shade((38, 26, 20), 0.90)
        return shade((68, 44, 30), 0.98 + rng.uniform(-0.04, 0.04))

    fill_tile(img, 4, 5, npc_boots)

    # (5,5) Red/gold stock box (shelf)
    def red_stock_box(lx, ly):
        if lx in (0, 15) or ly in (0, 15):
            return shade((142, 22, 26), 0.88)
        if ly in (6, 7, 8):
            return shade((244, 198, 52), 1.04)
        return shade((196, 32, 36), 0.98 + rng.uniform(-0.03, 0.03))

    fill_tile(img, 5, 5, red_stock_box)

    # (6,5) Gold firework tube bundle (shelf)
    def gold_tubes(lx, ly):
        if lx % 4 == 0:
            return shade((146, 108, 30), 0.85)
        if ly in (4, 11):
            return shade((196, 32, 36), 1.0)
        return shade((242, 198, 56), 1.02 + rng.uniform(-0.03, 0.03))

    fill_tile(img, 6, 5, gold_tubes)

    # (7,5) Wooden bucket slats (for rocket bundle on counter)
    def bucket_wood(lx, ly):
        if ly in (3, 12):
            return shade((68, 68, 76), 1.02)  # Iron hoop
        if lx % 4 == 0:
            return shade((88, 56, 32), 0.82)
        return shade((138, 94, 54), 0.98 + rng.uniform(-0.03, 0.03))

    fill_tile(img, 7, 5, bucket_wood)

    out_path = os.path.join(RP_TEX_ENT, "pirotecnia_stall.png")
    img.save(out_path, optimize=True)
    return out_path


# =========================================================================
# 2. GEOMETRIA 3D COMPUESTA (geometry.fcx_pirotecnia_stall)
# =========================================================================

def uv_rect(u: int, v: int, uw: int = 16, vh: int = 16) -> dict:
    return {"uv": [u, v], "uv_size": [uw, vh]}


def tile_uv(col: int, row: int, top=None, bottom=None, north=None, south=None, east=None, west=None) -> dict:
    def f(spec):
        if spec is None:
            return uv_rect(col * 16, row * 16, 16, 16)
        if len(spec) == 2:
            return uv_rect(spec[0] * 16, spec[1] * 16, 16, 16)
        return uv_rect(spec[0], spec[1], spec[2], spec[3])

    return {
        "north": f(north),
        "south": f(south),
        "east": f(east),
        "west": f(west),
        "up": f(top),
        "down": f(bottom),
    }


def cube(origin, size, uv, rot=None, piv=None) -> dict:
    c = {
        "origin": [round(float(x), 3) for x in origin],
        "size": [round(float(x), 3) for x in size],
        "uv": uv,
    }
    if rot:
        c["rotation"] = [round(float(x), 2) for x in rot]
        if piv:
            c["pivot"] = [round(float(x), 3) for x in piv]
        else:
            c["pivot"] = [round(float(origin[i] + size[i] * 0.5), 3) for i in range(3)]
    return c


def build_stall_geometry() -> dict:
    # UV presets
    uv_oak = tile_uv(0, 0)
    uv_dark = tile_uv(1, 0)
    uv_ctop = tile_uv(2, 0, north=(1, 0), south=(1, 0), east=(1, 0), west=(1, 0))
    uv_deck = tile_uv(3, 0, north=(1, 0), south=(1, 0), east=(1, 0), west=(1, 0))
    uv_drape = tile_uv(4, 0, east=(5, 0), west=(5, 0), top=(5, 0), bottom=(5, 0))
    uv_crate = tile_uv(6, 0, top=(7, 0), bottom=(7, 0))
    uv_awning = tile_uv(
        0, 1,
        top=(0, 16, 32, 16),
        bottom=(0, 16, 32, 16),
        north=(0, 16, 32, 16),
        south=(0, 16, 32, 16),
        east=(0, 16, 16, 16),
        west=(0, 16, 16, 16),
    )
    uv_cenefa = tile_uv(2, 1, top=(2, 1), bottom=(2, 1), east=(5, 0), west=(5, 0))
    uv_lantern = tile_uv(3, 1, top=(4, 1), bottom=(4, 1))
    uv_iron = tile_uv(4, 1)
    uv_sign_plaque = tile_uv(
        1, 0,
        north=(80, 16, 48, 16),
        south=(1, 0),
        east=(1, 0),
        west=(1, 0),
        top=(1, 0),
        bottom=(1, 0),
    )

    # Counter merchandise UVs
    uv_bat = tile_uv(0, 3, top=(1, 3), bottom=(1, 0))
    uv_volcan = tile_uv(2, 3, top=(3, 3), bottom=(1, 0))
    uv_fuse = tile_uv(3, 3)
    uv_open_box = tile_uv(0, 0, top=(4, 3), bottom=(1, 0))
    uv_rocket = tile_uv(5, 3, top=(6, 3), bottom=(3, 3))
    uv_rocket_tip = tile_uv(6, 3)
    uv_shelf_box = tile_uv(7, 3)
    uv_red_box = tile_uv(5, 5)
    uv_gold_tubes = tile_uv(6, 5, top=(1, 3))
    uv_bucket = tile_uv(7, 5, top=(3, 3), bottom=(1, 0))
    uv_rehilete = tile_uv(6, 2, east=(7, 2), west=(7, 2), top=(7, 2), bottom=(7, 2))
    uv_tube = tile_uv(7, 2, top=(3, 3), bottom=(3, 3))

    # Don Cohete NPC UVs
    uv_npc_head = tile_uv(1, 4, north=(0, 4), south=(1, 4), east=(1, 4), west=(1, 4), top=(1, 4), bottom=(7, 4))
    uv_npc_nose = tile_uv(7, 4)
    uv_npc_must = tile_uv(2, 4)
    uv_hat_crown = tile_uv(3, 4, top=(3, 4), bottom=(4, 4))
    uv_hat_brim = tile_uv(4, 4)
    uv_fur = tile_uv(5, 4)
    uv_torso = tile_uv(2, 5, north=(0, 5), south=(1, 5), top=(6, 4), bottom=(3, 5))
    uv_sleeve = tile_uv(6, 4, bottom=(7, 4))
    uv_hand = tile_uv(7, 4)
    uv_pants = tile_uv(3, 5)
    uv_boots = tile_uv(4, 5)

    root_cubes = [
        # --- 1. TARIMA / PLATAFORMA BASE (Y = 0..2) ---
        cube([-20.0, 0.0, -12.0], [40.0, 2.0, 24.0], uv_deck),
        cube([-20.6, 0.0, -13.0], [41.2, 1.4, 1.2], uv_dark),  # Escalón frontal
        cube([-20.6, 0.0, 11.8], [41.2, 1.4, 1.0], uv_dark),   # Zoclo trasero

        # --- 2. MOSTRADOR FRONTAL (Y = 2..15.6, Z = -11.8..-1.8) ---
        cube([-18.2, 2.0, -10.4], [36.4, 12.0, 8.2], uv_oak),
        # Moldura inferior y columnas decorativas del mostrador
        cube([-18.6, 2.0, -10.8], [37.2, 1.4, 0.8], uv_dark),
        cube([-18.6, 2.0, -10.8], [1.4, 12.0, 8.8], uv_dark),
        cube([17.2, 2.0, -10.8], [1.4, 12.0, 8.8], uv_dark),
        # Faldón festivo rojo/dorado al frente (3 paneles para textura nítida)
        cube([-16.8, 3.4, -10.95], [11.0, 10.2, 0.6], uv_drape),
        cube([-5.5, 3.4, -10.95], [11.0, 10.2, 0.6], uv_drape),
        cube([5.8, 3.4, -10.95], [11.0, 10.2, 0.6], uv_drape),
        # Cubierta / barra del mostrador (top exacto = Y 15.6)
        cube([-19.4, 14.0, -11.8], [38.8, 1.6, 10.0], uv_ctop),

        # --- 3. ESTANTE TRASERO + CAJAS DE POLVORA (Z = +8.2..+12.0) ---
        # Panel trasero bajo de madera
        cube([-18.0, 2.0, 10.6], [36.0, 14.2, 1.4], uv_oak),
        # Largueros laterales traseros + viga media
        cube([-18.0, 16.2, 10.8], [4.5, 16.0, 1.2], uv_oak),
        cube([13.5, 16.2, 10.8], [4.5, 16.0, 1.2], uv_oak),
        cube([-13.5, 22.8, 10.9], [27.0, 1.6, 1.0], uv_dark),
        # Repisa 1 (Y = 16.0..17.2) y Repisa 2 (Y = 23.0..24.2)
        cube([-17.6, 16.0, 8.2], [35.2, 1.2, 2.8], uv_ctop),
        cube([-17.6, 23.0, 8.6], [35.2, 1.2, 2.4], uv_ctop),
        # Cajas de pólvora y mercancía de respaldo en repisa 1 (Y = 17.2, fuera del área de Don Cohete)
        cube([-16.6, 17.2, 8.3], [5.2, 4.4, 2.5], uv_crate),
        cube([-10.8, 17.2, 8.5], [3.6, 3.8, 2.3], uv_red_box),
        cube([7.4, 17.2, 8.5], [3.4, 4.6, 2.2], uv_gold_tubes),
        cube([11.4, 17.2, 8.3], [5.2, 4.4, 2.5], uv_crate),
        # Stock en repisa 2 (Y = 24.2)
        cube([-16.4, 24.2, 8.7], [4.8, 4.0, 2.2], uv_crate),
        cube([-10.8, 24.2, 8.7], [4.4, 3.6, 2.2], uv_shelf_box),
        cube([6.4, 24.2, 8.7], [4.4, 3.6, 2.2], uv_shelf_box),
        cube([11.6, 24.2, 8.7], [4.8, 4.0, 2.2], uv_crate),

        # --- 4. 4 POSTES ESQUINEROS + VIGAS DEL TECHO ---
        # Postes frontales (Y = 2..36.2)
        cube([-19.5, 2.0, -11.0], [2.2, 34.2, 2.2], uv_dark),
        cube([17.3, 2.0, -11.0], [2.2, 34.2, 2.2], uv_dark),
        # Postes traseros (más altos para toldo inclinado: Y = 2..39.2)
        cube([-19.5, 2.0, 9.6], [2.2, 37.2, 2.2], uv_dark),
        cube([17.3, 2.0, 9.6], [2.2, 37.2, 2.2], uv_dark),
        # Vigas horizontales frontales y traseras
        cube([-19.5, 34.6, -10.8], [39.0, 1.8, 1.8], uv_dark),
        cube([-19.5, 37.6, 9.8], [39.0, 1.8, 1.8], uv_dark),
        # Vigas laterales inclinadas (rot X negativo baja -Z frente y sube +Z atrás)
        cube([-19.2, 36.8, -11.6], [1.6, 1.6, 23.8], uv_dark, rot=[-7.5, 0, 0], piv=[-18.4, 37.6, 0.0]),
        cube([17.6, 36.8, -11.6], [1.6, 1.6, 23.8], uv_dark, rot=[-7.5, 0, 0], piv=[18.4, 37.6, 0.0]),

        # --- 5. TOLDO INCLINADO A RAYAS FESTIVAS + CENEFA ---
        # Techo inclinado: más alto atrás (Z=+13.5, Y≈40.5), baja al frente (Z=-14.5, Y≈36.8)
        cube([-21.0, 38.2, -14.2], [42.0, 1.4, 27.6], uv_awning, rot=[-7.5, 0, 0], piv=[0.0, 38.9, 0.0]),
        # Cenefa festoneada frontal (alphatest) en 3 tramos para nitidez
        cube([-20.4, 34.0, -14.1], [13.6, 2.9, 0.5], uv_cenefa),
        cube([-6.8, 34.0, -14.1], [13.6, 2.9, 0.5], uv_cenefa),
        cube([6.8, 34.0, -14.1], [13.6, 2.9, 0.5], uv_cenefa),
        # Cenefas laterales cortas siguiendo el ángulo del toldo
        cube([-20.8, 35.6, -13.6], [0.5, 2.6, 26.4], uv_cenefa, rot=[-7.5, 0, 0], piv=[-20.5, 38.2, 0.0]),
        cube([20.3, 35.6, -13.6], [0.5, 2.6, 26.4], uv_cenefa, rot=[-7.5, 0, 0], piv=[20.5, 38.2, 0.0]),

        # --- 6. LETRERO FRONTAL DE MADERA ("COHETES" + COHETE + ESTRELLA) ---
        cube([-11.6, 36.8, -14.4], [23.2, 6.2, 1.2], uv_dark),
        cube([-10.8, 37.4, -14.85], [21.6, 5.0, 0.5], uv_sign_plaque),
        # Soportes del letrero hacia el marco del toldo
        cube([-8.5, 35.8, -13.4], [1.2, 2.0, 2.4], uv_dark),
        cube([7.3, 35.8, -13.4], [1.2, 2.0, 2.4], uv_dark),

        # --- 7. MERCANCIA 3D REAL SOBRE EL MOSTRADOR (Y exacto = 15.6) ---
        # A) Mini Batería Pirotécnica (frente-izquierda, X=-16.4..-10.6)
        cube([-16.2, 15.6, -9.8], [5.6, 3.8, 5.2], uv_bat),
        cube([-15.8, 19.4, -9.4], [4.8, 0.7, 4.4], uv_bat),  # Labio de tubos mortero
        cube([-13.7, 20.1, -7.5], [0.6, 1.4, 0.6], uv_fuse, rot=[14, 0, -10], piv=[-13.4, 20.1, -7.2]),

        # B) Mini Volcán Dorado (izquierda-centro, X=-9.2..-5.2)
        cube([-9.0, 15.6, -9.4], [3.8, 1.5, 3.8], uv_volcan),
        cube([-8.5, 17.1, -8.9], [2.8, 1.5, 2.8], uv_volcan),
        cube([-8.0, 18.6, -8.4], [1.8, 1.4, 1.8], uv_volcan),
        cube([-7.6, 20.0, -8.0], [1.0, 0.5, 1.0], uv_fuse),

        # C) Caja Abierta de Brujitas / Palomas (centro-derecha, X=+3.2..+9.2)
        cube([3.2, 15.6, -9.8], [6.0, 2.3, 4.6], uv_open_box),
        # Tapa trasera abierta inclinada hacia atrás
        cube([3.2, 17.8, -5.4], [6.0, 3.2, 0.5], uv_oak, rot=[-28, 0, 0], piv=[6.2, 17.9, -5.2]),
        # Cohetitos asomando ligeramente sobre la caja abierta
        cube([4.0, 17.8, -8.8], [1.2, 1.0, 2.4], uv_red_box, rot=[8, 15, 0], piv=[4.6, 18.3, -7.6]),
        cube([6.4, 17.8, -8.6], [1.4, 1.0, 2.2], uv_gold_tubes, rot=[10, -18, 0], piv=[7.1, 18.3, -7.5]),

        # D) Manojo de Cohetes Navideños en cubeta de madera (extremo derecho, X=+11.0..+15.6)
        cube([11.2, 15.6, -9.2], [4.2, 3.6, 4.2], uv_bucket),
        # 3 Cohetes saliendo en abanico con punta dorada
        cube([12.4, 18.4, -7.6], [1.2, 4.2, 1.2], uv_rocket, rot=[-8, 0, -12], piv=[13.0, 18.4, -7.0]),
        cube([12.2, 22.3, -7.8], [1.6, 1.4, 1.6], uv_rocket_tip, rot=[-8, 0, -12], piv=[13.0, 18.4, -7.0]),
        cube([13.2, 18.6, -7.2], [1.2, 4.6, 1.2], uv_rocket, rot=[6, 0, 10], piv=[13.8, 18.6, -6.6]),
        cube([13.0, 22.9, -7.4], [1.6, 1.4, 1.6], uv_rocket_tip, rot=[6, 0, 10], piv=[13.8, 18.6, -6.6]),
        cube([12.7, 18.4, -6.8], [1.1, 3.8, 1.1], uv_rocket, rot=[12, 0, -4], piv=[13.2, 18.4, -6.2]),
        cube([12.5, 22.0, -7.0], [1.5, 1.2, 1.5], uv_rocket_tip, rot=[12, 0, -4], piv=[13.2, 18.4, -6.2]),

        # E) Soporte de madera en el poste derecho para el Rehilete (bien arriba de los cohetes)
        cube([17.9, 25.0, -12.4], [1.0, 1.0, 1.8], uv_dark),
    ]

    # --- 8. PAPEL PICADO (bone independiente con balanceo suave, despejado de la cara de Don Cohete) ---
    papel_cubes = []
    # Cuerda superior bajo la viga frontal (Y=34.0)
    papel_cubes.append(cube([-17.2, 33.8, -12.45], [34.4, 0.4, 0.4], uv_fuse))
    # 7 banderines alternando los 6 colores del atlas (Row 2) — despejados sobre Y=30.4
    for i in range(7):
        px_left = -16.4 + i * 4.8
        uv_p = tile_uv(i % 6, 2, top=(i % 6, 2), bottom=(i % 6, 2), east=(i % 6, 2), west=(i % 6, 2))
        papel_cubes.append(cube([px_left, 30.4, -12.5], [4.0, 3.5, 0.25], uv_p))

    # --- 9. LINTERNAS COLGANTES CALIDAS (bone: lanterns) ---
    lantern_cubes = [
        # Linterna izquierda (colgando del poste frontal izquierdo)
        cube([-17.4, 33.0, -11.8], [0.6, 1.8, 0.6], uv_iron),
        cube([-18.5, 32.0, -12.9], [2.8, 1.0, 2.8], uv_iron),
        cube([-18.2, 28.8, -12.6], [2.2, 3.2, 2.2], uv_lantern),
        cube([-18.5, 28.0, -12.9], [2.8, 0.8, 2.8], uv_iron),
        # Linterna derecha (colgando del poste frontal derecho)
        cube([16.8, 33.0, -11.8], [0.6, 1.8, 0.6], uv_iron),
        cube([15.7, 32.0, -12.9], [2.8, 1.0, 2.8], uv_iron),
        cube([16.0, 28.8, -12.6], [2.2, 3.2, 2.2], uv_lantern),
        cube([15.7, 28.0, -12.9], [2.8, 0.8, 2.8], uv_iron),
    ]

    # --- 10. REHILETE DECORATIVO EN POSTE DERECHO (bone: display_wheel) ---
    wheel_cubes = [
        cube([16.0, 23.1, -12.8], [4.8, 4.8, 0.6], uv_rehilete),
        # 4 cartuchos tangenciales de pólvora en las puntas del rehilete
        cube([15.7, 27.8, -12.9], [2.6, 0.9, 0.8], uv_tube),
        cube([18.5, 22.3, -12.9], [2.6, 0.9, 0.8], uv_tube),
        cube([15.2, 23.0, -12.9], [0.9, 2.6, 0.8], uv_tube),
        cube([20.7, 25.4, -12.9], [0.9, 2.6, 0.8], uv_tube),
    ]

    # --- 11. NPC "DON COHETE" DETRAS DEL MOSTRADOR (X=0, Z=+3.2, pies en Y=2.0) ---
    # Separación real: mostrador termina en Z=-1.8, cuerpo NPC empieza en Z=+1.0 (2.8u holgura!)
    npc_body_cubes = [
        # Botas y piernas descansando en Y=2.0
        cube([-3.6, 2.0, 1.4], [3.2, 2.6, 3.6], uv_boots),
        cube([0.4, 2.0, 1.4], [3.2, 2.6, 3.6], uv_boots),
        cube([-3.4, 4.6, 1.7], [3.0, 7.6, 3.0], uv_pants),
        cube([0.4, 4.6, 1.7], [3.0, 7.6, 3.0], uv_pants),
        # Torso con camisa clara + mandil de cuero y bolsillos de pólvora (Y=12.2..22.4)
        cube([-4.2, 12.2, 1.1], [8.4, 10.2, 4.2], uv_torso),
        # Faldón del mandil cayendo ligeramente sobre las piernas
        cube([-3.8, 9.2, 0.95], [7.6, 3.2, 0.6], tile_uv(2, 5)),
    ]

    npc_head_cubes = [
        # Cabeza pixel-art (Y=22.4..30.0)
        cube([-3.8, 22.4, -0.5], [7.6, 7.6, 7.4], uv_npc_head),
        # Nariz artesanal 3D
        cube([-0.9, 24.4, -1.5], [1.8, 2.2, 1.1], uv_npc_nose),
        # Bigote mexicano tupido 3D (dos alas simétricas con ligera caída)
        cube([-3.2, 23.6, -1.25], [3.2, 1.4, 0.9], uv_npc_must, rot=[0, 0, 8], piv=[0.0, 24.3, -0.8]),
        cube([0.0, 23.6, -1.25], [3.2, 1.4, 0.9], uv_npc_must, rot=[0, 0, -8], piv=[0.0, 24.3, -0.8]),
        # Sombrero festivo / gorro navideño de Don Cohete (Y=29.2..34.0, libre del toldo!)
        cube([-5.6, 29.3, -2.2], [11.2, 1.2, 10.8], uv_hat_brim),
        cube([-3.6, 30.5, -0.2], [7.2, 2.2, 6.8], uv_hat_crown),
        cube([-2.3, 32.7, 1.1], [4.6, 1.6, 4.4], uv_hat_crown, rot=[6, 0, -8], piv=[0.0, 32.7, 3.2]),
        cube([-1.1, 34.0, 2.2], [2.2, 2.0, 2.2], uv_fur),
    ]

    npc_right_arm_cubes = [
        # Brazo derecho (lado -X en modelo mirando a -Z; saluda en wave_greet!)
        cube([-7.2, 16.4, 1.7], [3.0, 5.8, 3.0], uv_sleeve),
        cube([-7.0, 13.0, 1.9], [2.6, 3.5, 2.6], uv_hand),
    ]

    npc_left_arm_cubes = [
        # Brazo izquierdo (lado +X, inclinado ligeramente hacia el mostrador)
        cube([4.2, 16.4, 1.7], [3.0, 5.8, 3.0], uv_sleeve),
        cube([4.4, 13.0, 1.9], [2.6, 3.5, 2.6], uv_hand),
    ]

    return {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.fcx_pirotecnia_stall",
                    "texture_width": 128,
                    "texture_height": 128,
                    "visible_bounds_width": 4.2,
                    "visible_bounds_height": 3.8,
                    "visible_bounds_offset": [0, 1.6, 0],
                },
                "bones": [
                    {
                        "name": "root",
                        "pivot": [0, 0, 0],
                        "cubes": root_cubes,
                    },
                    {
                        "name": "papel_picado",
                        "parent": "root",
                        "pivot": [0, 34.0, -12.45],
                        "cubes": papel_cubes,
                    },
                    {
                        "name": "lanterns",
                        "parent": "root",
                        "pivot": [0, 33.8, -11.8],
                        "cubes": lantern_cubes,
                    },
                    {
                        "name": "display_wheel",
                        "parent": "root",
                        "pivot": [18.4, 25.5, -12.5],
                        "cubes": wheel_cubes,
                    },
                    {
                        "name": "npc_body",
                        "parent": "root",
                        "pivot": [0, 12.2, 3.2],
                        "cubes": npc_body_cubes,
                    },
                    {
                        "name": "npc_head",
                        "parent": "npc_body",
                        "pivot": [0, 22.4, 3.2],
                        "cubes": npc_head_cubes,
                    },
                    {
                        "name": "npc_right_arm",
                        "parent": "npc_body",
                        "pivot": [-5.7, 21.4, 3.2],
                        "cubes": npc_right_arm_cubes,
                    },
                    {
                        "name": "npc_left_arm",
                        "parent": "npc_body",
                        "pivot": [5.7, 21.4, 3.2],
                        "cubes": npc_left_arm_cubes,
                    },
                ],
            }
        ],
    }


# =========================================================================
# 3. ANIMACIONES, ANIMATION CONTROLLER, RENDER CONTROLLER, ENTIDADES Y LANG
# =========================================================================

def generate_entity_files() -> dict:
    geo = build_stall_geometry()
    write_json(os.path.join(RP_MODELS, "fcx_pirotecnia_stall.geo.json"), geo, compact=True)

    # Animaciones (format_version 1.8.0)
    anims = {
        "format_version": "1.8.0",
        "animations": {
            "animation.fcx_pirotecnia_stall.idle_ambient": {
                "loop": True,
                "bones": {
                    "npc_body": {
                        "position": [0, "math.sin(query.life_time * 110.0) * 0.22", 0],
                    },
                    "npc_left_arm": {
                        "rotation": [
                            "-12.0 + math.sin(query.life_time * 95.0) * 3.0",
                            0,
                            "-3.0 - math.cos(query.life_time * 95.0) * 1.5",
                        ],
                    },
                    "npc_right_arm": {
                        "rotation": [
                            "-8.0 - math.sin(query.life_time * 95.0) * 2.5",
                            0,
                            "3.0 + math.cos(query.life_time * 95.0) * 1.5",
                        ],
                    },
                    "papel_picado": {
                        "rotation": [
                            "math.sin(query.life_time * 85.0) * 5.5",
                            0,
                            "math.cos(query.life_time * 60.0) * 1.2",
                        ],
                    },
                    "lanterns": {
                        "rotation": [
                            "math.sin(query.life_time * 70.0) * 2.5",
                            0,
                            "math.cos(query.life_time * 55.0) * 1.8",
                        ],
                        "scale": [
                            "1.0 + math.sin(query.life_time * 160.0) * 0.015",
                            "1.0 + math.sin(query.life_time * 160.0) * 0.015",
                            "1.0 + math.sin(query.life_time * 160.0) * 0.015",
                        ],
                    },
                    "display_wheel": {
                        "rotation": [0, 0, "math.sin(query.life_time * 45.0) * 12.0"],
                    },
                },
            },
            "animation.fcx_pirotecnia_stall.head_look": {
                "loop": True,
                "bones": {
                    "npc_head": {
                        "rotation": [
                            "math.clamp(query.target_x_rotation, -20.0, 20.0)",
                            "math.clamp(query.target_y_rotation, -38.0, 38.0)",
                            0,
                        ],
                    },
                },
            },
            "animation.fcx_pirotecnia_stall.wave_greet": {
                "loop": False,
                "animation_length": 1.6,
                "bones": {
                    "npc_right_arm": {
                        "rotation": {
                            "0.0": [-10.0, 0.0, 4.0],
                            "0.25": [-142.0, 0.0, -14.0],
                            "0.55": [-148.0, 0.0, 14.0],
                            "0.85": [-142.0, 0.0, -14.0],
                            "1.15": [-146.0, 0.0, 10.0],
                            "1.6": [-10.0, 0.0, 4.0],
                        },
                    },
                    "npc_head": {
                        "rotation": {
                            "0.0": [0.0, 0.0, 0.0],
                            "0.35": [10.0, 0.0, -4.0],
                            "0.75": [-3.0, 0.0, 4.0],
                            "1.2": [6.0, 0.0, 0.0],
                            "1.6": [0.0, 0.0, 0.0],
                        },
                    },
                },
            },
        },
    }
    write_json(os.path.join(RP_ANIMS, "fcx_pirotecnia_stall.animation.json"), anims)

    # Animation Controller (1.10.0)
    anim_ctrl = {
        "format_version": "1.10.0",
        "animation_controllers": {
            "controller.animation.fcx_pirotecnia_stall": {
                "initial_state": "idle",
                "states": {
                    "idle": {
                        "animations": ["idle_ambient", "head_look"],
                        "transitions": [
                            {"greeting": "query.mark_variant == 1"},
                        ],
                    },
                    "greeting": {
                        "animations": ["idle_ambient", "head_look", "wave_greet"],
                        "transitions": [
                            {"idle": "query.mark_variant == 0 || query.all_animations_finished"},
                        ],
                    },
                },
            }
        },
    }
    write_json(os.path.join(RP_ANIM_CTRL, "fcx_pirotecnia_stall.animation_controllers.json"), anim_ctrl)

    # Render Controller (1.8.0)
    rc = {
        "format_version": "1.8.0",
        "render_controllers": {
            "controller.render.fcx_pirotecnia_stall": {
                "geometry": "Geometry.default",
                "materials": [{"*": "Material.default"}],
                "textures": ["Texture.default"],
            }
        },
    }
    write_json(os.path.join(RP_RCS, "fcx_pirotecnia_stall.render_controllers.json"), rc)

    # Client Entity (1.10.0)
    client_ent = {
        "format_version": "1.10.0",
        "minecraft:client_entity": {
            "description": {
                "identifier": "fcx:pirotecnia_stall",
                "materials": {"default": "entity_alphatest"},
                "textures": {"default": "textures/entity/fcx/pirotecnia_stall"},
                "geometry": {"default": "geometry.fcx_pirotecnia_stall"},
                "animations": {
                    "idle_ambient": "animation.fcx_pirotecnia_stall.idle_ambient",
                    "head_look": "animation.fcx_pirotecnia_stall.head_look",
                    "wave_greet": "animation.fcx_pirotecnia_stall.wave_greet",
                    "stall_ctrl": "controller.animation.fcx_pirotecnia_stall",
                },
                "scripts": {
                    "animate": ["stall_ctrl"],
                },
                "render_controllers": ["controller.render.fcx_pirotecnia_stall"],
                "spawn_egg": {
                    "base_color": "#B82026",
                    "overlay_color": "#F4C636",
                },
            }
        },
    }
    write_json(os.path.join(RP_ENTITIES, "fcx_pirotecnia_stall.entity.json"), client_ent)

    # Behavior Entity (1.21.0 — coincide con fcx_santa_npc / fcx_firework_feria_prop)
    bp_ent = {
        "format_version": "1.21.0",
        "minecraft:entity": {
            "description": {
                "identifier": "fcx:pirotecnia_stall",
                "is_spawnable": True,
                "is_summonable": True,
                "is_experimental": False,
            },
            "component_groups": {
                "fcx:greet_on": {
                    "minecraft:mark_variant": {"value": 1},
                },
                "fcx:greet_off": {
                    "minecraft:mark_variant": {"value": 0},
                },
            },
            "components": {
                "minecraft:type_family": {
                    "family": ["npc", "inanimate", "fcx_pirotecnia_stall"],
                },
                "minecraft:collision_box": {
                    "width": 2.2,
                    "height": 2.3,
                },
                "minecraft:health": {
                    "value": 9999,
                    "max": 9999,
                },
                "minecraft:damage_sensor": {
                    "triggers": [
                        {
                            "cause": "all",
                            "deals_damage": "no",
                        }
                    ]
                },
                "minecraft:fire_immune": {},
                "minecraft:breathable": {
                    "breathes_air": True,
                    "breathes_water": True,
                    "generates_bubbles": False,
                },
                "minecraft:knockback_resistance": {
                    "value": 1.0,
                },
                "minecraft:pushable": {
                    "is_pushable": False,
                    "is_pushable_by_piston": False,
                },
                "minecraft:physics": {
                    "has_gravity": False,
                    "has_collision": True,
                },
                "minecraft:persistent": {},
                "minecraft:mark_variant": {
                    "value": 0,
                },
                "minecraft:nameable": {
                    "always_show": True,
                    "allow_name_tag_renaming": False,
                },
                "minecraft:interact": {
                    "interactions": [
                        {
                            "interact_text": "Ver Pirotecnia",
                            "swing": True,
                        }
                    ]
                },
                "minecraft:behavior.look_at_player": {
                    "priority": 1,
                    "look_distance": 6.0,
                    "probability": 0.08,
                },
            },
            "events": {
                "fcx:start_greet": {
                    "add": {"component_groups": ["fcx:greet_on"]},
                    "remove": {"component_groups": ["fcx:greet_off"]},
                },
                "fcx:stop_greet": {
                    "add": {"component_groups": ["fcx:greet_off"]},
                    "remove": {"component_groups": ["fcx:greet_on"]},
                },
            },
        },
    }
    write_json(os.path.join(BP_ENTITIES, "fcx_pirotecnia_stall.json"), bp_ent)

    # Traducciones duales (RP y BP, UTF-8 sin BOM)
    es_entries = {
        "entity.fcx:pirotecnia_stall.name": "Puesto de Pirotecnia",
    }
    en_entries = {
        "entity.fcx:pirotecnia_stall.name": "Fireworks Stall",
    }
    for base_dir in (RP_DIR, BP_DIR):
        texts_dir = os.path.join(base_dir, "texts")
        for lang_file, mapping in (
            ("es_MX.lang", es_entries),
            ("es_ES.lang", es_entries),
            ("en_US.lang", en_entries),
        ):
            p = os.path.join(texts_dir, lang_file)
            lines = []
            existing = {}
            if os.path.exists(p):
                with open(p, "r", encoding="utf-8") as f:
                    for raw in f:
                        line = raw.rstrip("\r\n")
                        lines.append(line)
                        if "=" in line and not line.startswith("#"):
                            k = line.split("=", 1)[0].strip()
                            existing[k] = len(lines) - 1
            for k, v in mapping.items():
                entry = f"{k}={v}"
                if k in existing:
                    lines[existing[k]] = entry
                else:
                    lines.append(entry)
            with open(p, "w", encoding="utf-8", newline="\n") as f:
                f.write("\n".join(lines) + "\n")

    return geo


# =========================================================================
# 4. RENDER QA 3D PER-TEXEL (docs/qa_audit/phase9c_pirotecnia_stall.png)
# =========================================================================

def render_geo_panel(
    geo: dict,
    atlas: Image.Image,
    w: int,
    h: int,
    yaw_deg: float,
    pitch_deg: float,
    scale: float,
    focus_offset=(0.0, 18.0, 0.0),
) -> Image.Image:
    im = Image.new("RGBA", (w, h), (20, 24, 34, 255))
    zbuf = [[-1e9] * w for _ in range(h)]
    apx = atlas.load()
    aw, ah = atlas.size

    yaw = math.radians(yaw_deg)
    pitch = math.radians(pitch_deg)
    cy, sy = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)

    light = (0.42, 0.82, -0.38)
    ll = math.sqrt(sum(c * c for c in light))
    light = tuple(c / ll for c in light)

    def rot_pt(pt, rot, piv):
        if not rot:
            return pt
        x, y, z = pt[0] - piv[0], pt[1] - piv[1], pt[2] - piv[2]
        rx, ry, rz = [math.radians(a) for a in rot]
        if rz:
            c, s = math.cos(rz), math.sin(rz)
            x, y = x * c - y * s, x * s + y * c
        if ry:
            c, s = math.cos(ry), math.sin(ry)
            x, z = x * c + z * s, -x * s + z * c
        if rx:
            c, s = math.cos(rx), math.sin(rx)
            y, z = y * c - z * s, y * s + z * c
        return (x + piv[0], y + piv[1], z + piv[2])

    fx, fy, fz = focus_offset

    def proj(p):
        x, y, z = p[0] - fx, p[1] - fy, p[2] - fz
        x1 = x * cy + z * sy
        z1 = -x * sy + z * cy
        y2 = y * cp - z1 * sp
        z2 = y * sp + z1 * cp
        return (w * 0.5 + x1 * scale, h * 0.54 - y2 * scale, z2)

    # Orientación exacta de UV Bedrock (mirando de frente cada cara: u0 arriba-izq -> u1 arriba-der)
    faces_def = [
        ("north", [(1, 1, 0), (0, 1, 0), (0, 0, 0), (1, 0, 0)]),
        ("south", [(0, 1, 1), (1, 1, 1), (1, 0, 1), (0, 0, 1)]),
        ("east",  [(1, 1, 1), (1, 1, 0), (1, 0, 0), (1, 0, 1)]),
        ("west",  [(0, 1, 0), (0, 1, 1), (0, 0, 1), (0, 0, 0)]),
        ("up",    [(0, 1, 1), (1, 1, 1), (1, 1, 0), (0, 1, 0)]),
        ("down",  [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)]),
    ]

    px = im.load()
    for bone in geo.get("bones", []):
        for c in bone.get("cubes", []):
            ox, oy, oz = c["origin"]
            sx, sy_, sz = c["size"]
            rot = c.get("rotation")
            piv = c.get("pivot", [ox + sx * 0.5, oy + sy_ * 0.5, oz + sz * 0.5])
            uv_map = c["uv"]
            for fname, corners in faces_def:
                fuv = uv_map.get(fname)
                if not fuv:
                    continue
                u0, v0 = fuv["uv"]
                us, vs = fuv["uv_size"]
                pts3 = [rot_pt((ox + cx * sx, oy + cy_ * sy_, oz + cz * sz), rot, piv) for cx, cy_, cz in corners]
                e1 = tuple(pts3[1][i] - pts3[0][i] for i in range(3))
                e2 = tuple(pts3[3][i] - pts3[0][i] for i in range(3))
                nx = e1[1] * e2[2] - e1[2] * e2[1]
                ny = e1[2] * e2[0] - e1[0] * e2[2]
                nz = e1[0] * e2[1] - e1[1] * e2[0]
                nl = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
                nx, ny, nz = nx / nl, ny / nl, nz / nl
                ndotl = max(0.0, nx * light[0] + ny * light[1] + nz * light[2])
                lit = 0.58 + 0.42 * ndotl
                p2 = [proj(p) for p in pts3]
                for tri in ((0, 1, 2), (0, 2, 3)):
                    uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
                    a, b, d_ = p2[tri[0]], p2[tri[1]], p2[tri[2]]
                    ua, ub, ud = uvs[tri[0]], uvs[tri[1]], uvs[tri[2]]
                    minx = max(0, int(min(a[0], b[0], d_[0])))
                    maxx = min(w - 1, int(math.ceil(max(a[0], b[0], d_[0]))))
                    miny = max(0, int(min(a[1], b[1], d_[1])))
                    maxy = min(h - 1, int(math.ceil(max(a[1], b[1], d_[1]))))
                    denom = (b[1] - d_[1]) * (a[0] - d_[0]) + (d_[0] - b[0]) * (a[1] - d_[1])
                    if abs(denom) < 1e-5:
                        continue
                    invd = 1.0 / denom
                    for py_ in range(miny, maxy + 1):
                        for px_ in range(minx, maxx + 1):
                            w0 = ((b[1] - d_[1]) * (px_ - d_[0]) + (d_[0] - b[0]) * (py_ - d_[1])) * invd
                            w1 = ((d_[1] - a[1]) * (px_ - d_[0]) + (a[0] - d_[0]) * (py_ - d_[1])) * invd
                            w2 = 1.0 - w0 - w1
                            if w0 >= -0.002 and w1 >= -0.002 and w2 >= -0.002:
                                zv = w0 * a[2] + w1 * b[2] + w2 * d_[2]
                                if zv > zbuf[py_][px_]:
                                    tu = u0 + (w0 * ua[0] + w1 * ub[0] + w2 * ud[0]) * us
                                    tv = v0 + (w0 * ua[1] + w1 * ub[1] + w2 * ud[1]) * vs
                                    tx = max(0, min(aw - 1, int(tu)))
                                    ty = max(0, min(ah - 1, int(tv)))
                                    col = apx[tx, ty]
                                    if col[3] > 20:
                                        zbuf[py_][px_] = zv
                                        px[px_, py_] = (
                                            clamp(col[0] * lit),
                                            clamp(col[1] * lit),
                                            clamp(col[2] * lit),
                                            255,
                                        )
    return im


def generate_qa_sheet(atlas_path: str, geo_bundle: dict) -> str:
    atlas = Image.open(atlas_path).convert("RGBA")
    geo = geo_bundle["minecraft:geometry"][0]

    sheet = Image.new("RGBA", (1160, 820), (14, 17, 24, 255))
    dr = ImageDraw.Draw(sheet)
    dr.text((18, 10), "FASE 9C (v1.10.0) — EL PUESTO DE DON COHETE (fcx:pirotecnia_stall) — QA 3D PER-TEXEL", fill=(255, 224, 96, 255))

    # Top Left: Vista Frontal 3/4 (yaw=212 faces -Z front from front-left)
    p_front = render_geo_panel(geo, atlas, 550, 380, yaw_deg=208, pitch_deg=16, scale=6.2, focus_offset=(0.0, 21.0, 0.0))
    sheet.paste(p_front, (18, 36))
    dr.rectangle([18, 36, 568, 416], outline=(86, 102, 132, 255))
    dr.text((26, 42), "Vista Frontal 3/4 (-Z frente, toldo, papel picado, mercancia y Don Cohete)", fill=(240, 244, 255, 255))

    # Top Right: Vista Trasera 3/4 (yaw=32 shows back shelves & Don Cohete back)
    p_back = render_geo_panel(geo, atlas, 550, 380, yaw_deg=32, pitch_deg=16, scale=6.2, focus_offset=(0.0, 21.0, 0.0))
    sheet.paste(p_back, (588, 36))
    dr.rectangle([588, 36, 1138, 416], outline=(86, 102, 132, 255))
    dr.text((596, 42), "Vista Trasera 3/4 (+Z estantes, cajas de polvora y espalda de Don Cohete)", fill=(195, 212, 236, 255))

    # Bottom Left: Acercamiento al Mostrador (Don Cohete + Mercancia 3D)
    p_close = render_geo_panel(geo, atlas, 660, 366, yaw_deg=166, pitch_deg=8, scale=10.6, focus_offset=(0.0, 23.0, -3.0))
    sheet.paste(p_close, (18, 434))
    dr.rectangle([18, 434, 678, 800], outline=(245, 202, 54, 255))
    dr.text((26, 440), "Acercamiento: Mostrador (Bateria, Volcan, Brujitas, Cohetes, Rehilete) + Don Cohete", fill=(255, 224, 96, 255))

    # Bottom Right: Atlas 128x128 escalado x2.75 (352x352)
    atlas_big = atlas.resize((352, 352), Image.NEAREST)
    sheet.paste(atlas_big, (740, 448), atlas_big)
    dr.rectangle([740, 448, 1092, 800], outline=(120, 232, 255, 255))
    dr.text((740, 430), "Atlas 128x128 (pirotecnia_stall.png)", fill=(120, 232, 255, 255))

    out_path = os.path.join(QA_DIR, "phase9c_pirotecnia_stall.png")
    sheet.save(out_path, optimize=True)
    return out_path


def main() -> None:
    atlas_path = generate_stall_atlas()
    geo_bundle = generate_entity_files()
    qa_path = generate_qa_sheet(atlas_path, geo_bundle)
    print(f"OK Atlas: {atlas_path} ({os.path.getsize(atlas_path)} bytes)")
    print(f"OK Geo + Anims + AnimCtrl + RC + Client/BP Entity + Dual Langs")
    print(f"OK QA Sheet: {qa_path}")


if __name__ == "__main__":
    main()
