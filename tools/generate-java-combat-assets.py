#!/usr/bin/env python3
"""
Generador procedural pixel-art (PNG RGBA) para resource_packs/java_combat_rp/:
  - pack_icon.png (128x128)
  - textures/particle/fcx_sweep.png (256x32, flipbook 8 frames de 32x32)
  - textures/ui/fcx_combat/:
      * crosshair_bg.png (18x5)
      * crosshair_step_0..15.png (18x5)
      * crosshair_ready_icon.png (11x11)
      * crosshair_crit_icon.png (11x11)
      * crosshair_shield_broken_icon.png (13x13)
      * hotbar_bg.png (18x18)
      * hotbar_step_0..15.png (18x18)
      * hotbar_crit_icon.png (18x18)
      * hotbar_shield_broken_icon.png (18x18)
"""

from __future__ import annotations

import math
import sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RP = ROOT / "resource_packs" / "java_combat_rp"
UI_DIR = RP / "textures" / "ui" / "fcx_combat"
PARTICLE_DIR = RP / "textures" / "particle"


def lerp(a: int, b: int, t: float) -> int:
    return int(round(a + (b - a) * max(0.0, min(1.0, t))))


def lerp_rgba(c1: tuple[int, int, int, int], c2: tuple[int, int, int, int], t: float) -> tuple[int, int, int, int]:
    return (
        lerp(c1[0], c2[0], t),
        lerp(c1[1], c2[1], t),
        lerp(c1[2], c2[2], t),
        lerp(c1[3], c2[3], t),
    )


def save_png(img: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, format="PNG", optimize=True)


def build_pack_icon() -> None:
    """Icono 128x128 nitido pixel-art: escudo de hierro/roble + espada diamantina + arco de barrido."""
    # Dibujar en 32x32 y escalar nearest-neighbor a 128x128 para pixel art perfecto
    img = Image.new("RGBA", (32, 32), (18, 22, 32, 255))
    px = img.load()

    # Fondo degradado sutil con viñeta azul acero
    for y in range(32):
        for x in range(32):
            dist = math.hypot(x - 15.5, y - 15.5) / 22.0
            c = lerp_rgba((32, 46, 68, 255), (14, 18, 26, 255), min(1.0, dist))
            px[x, y] = c

    # Borde metalico con esquinas doradas
    for i in range(32):
        px[i, 0] = px[i, 31] = (72, 88, 114, 255)
        px[0, i] = px[31, i] = (72, 88, 114, 255)
        if 1 <= i <= 30:
            px[i, 1] = px[i, 30] = (40, 50, 68, 255)
            px[1, i] = px[30, i] = (40, 50, 68, 255)
    for cx, cy in [(1, 1), (2, 1), (1, 2), (30, 1), (29, 1), (30, 2), (1, 30), (2, 30), (1, 29), (30, 30), (29, 30), (30, 29)]:
        px[cx, cy] = (242, 198, 72, 255)

    # Arco luminoso de barrido atras
    for deg in range(-55, 70, 3):
        rad = math.radians(deg)
        for r in (10.5, 11.4, 12.2):
            sx = int(round(16 + math.cos(rad) * r))
            sy = int(round(16 + math.sin(rad) * r * 0.78))
            if 2 <= sx < 30 and 2 <= sy < 30:
                if abs(r - 11.4) < 0.5:
                    px[sx, sy] = (230, 248, 255, 255)
                else:
                    px[sx, sy] = (120, 200, 240, 255)

    # Espada diagonal (abajo-izq -> arriba-der)
    for i in range(14):
        bx = 7 + i
        by = 24 - i
        if 0 <= bx < 32 and 0 <= by < 32:
            # Sombra exterior oscura
            for ox, oy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
                nx, ny = bx + ox, by + oy
                if 2 <= nx < 30 and 2 <= ny < 30 and i >= 4:
                    px[nx, ny] = (28, 62, 74, 255)
    for i in range(4, 18):
        bx = 6 + i
        by = 25 - i
        if 2 <= bx < 30 and 2 <= by < 30:
            px[bx, by] = (110, 245, 255, 255)
            if bx + 1 < 30 and by - 1 >= 2 and i < 17:
                px[bx + 1, by - 1] = (225, 255, 255, 255)
            if bx - 1 >= 2 and by + 1 < 30 and i < 17:
                px[bx - 1, by + 1] = (46, 175, 204, 255)
    # Empuñadura y guarda dorada
    for dx, dy in [(-2, -2), (-1, -1), (0, 0), (1, 1), (2, 2)]:
        px[9 + dx, 22 + dy] = (242, 194, 62, 255)
    for k in range(3):
        px[6 + k, 25 - k] = (146, 92, 42, 255)
    px[5, 26] = (242, 194, 62, 255)

    # Pequeño escudo roble/hierro abajo a la derecha
    shield_x0, shield_y0 = 19, 15
    for sy in range(11):
        half_w = 4 if sy < 6 else max(1, 4 - (sy - 5))
        for sx in range(-half_w, half_w + 1):
            gx, gy = shield_x0 + 4 + sx, shield_y0 + sy
            if 2 <= gx < 30 and 2 <= gy < 30:
                is_border = abs(sx) == half_w or sy == 0 or sy == 10
                if is_border:
                    px[gx, gy] = (186, 198, 214, 255)
                else:
                    px[gx, gy] = (142, 92, 50, 255) if (sx + sy) % 2 == 0 else (122, 76, 38, 255)

    # Mini barra Java abajo centrada
    for x in range(8, 24):
        px[x, 28] = (20, 24, 30, 255)
        px[x, 29] = (95, 242, 255, 255) if x < 20 else (50, 62, 78, 255)
        px[x, 30] = (20, 24, 30, 255)

    final_icon = img.resize((128, 128), Image.Resampling.NEAREST)
    save_png(final_icon, RP / "pack_icon.png")


def build_sweep_particle_strip() -> None:
    """
    Strip 256x32 (8 frames de 32x32) dibujando la media luna blanca/gris de Sweep Attack.
    """
    strip = Image.new("RGBA", (256, 32), (0, 0, 0, 0))
    px = strip.load()

    for frame in range(8):
        fx0 = frame * 32
        u = frame / 7.0
        # Arco barre de angulo -135 deg a +105 deg
        head_deg = -125.0 + 245.0 * min(1.0, (u * 1.15))
        tail_deg = max(-135.0, head_deg - (70.0 + 85.0 * math.sin(u * math.pi)))
        alpha_fade = 1.0 if u < 0.55 else max(0.0, 1.0 - (u - 0.55) / 0.45)

        for y in range(32):
            for x in range(32):
                dx = x - 15.5
                dy = (y - 16.5) * 1.25  # elipse horizontal de barrido
                r = math.hypot(dx, dy)
                if r < 6.5 or r > 15.0:
                    continue
                ang = math.degrees(math.atan2(dy, dx))
                # Envolver angulo relativo al barrido
                if ang < tail_deg or ang > head_deg:
                    continue
                span = max(1.0, head_deg - tail_deg)
                pos_in_arc = (ang - tail_deg) / span  # 0=cola, 1=punta

                # Grosor mas fino en punta y cola, ancho en el frente
                half_thick = 1.0 + 2.6 * math.sin(pos_in_arc * math.pi) * (1.0 - 0.35 * u)
                target_r = 11.4 + 0.6 * pos_in_arc
                radial_err = abs(r - target_r)
                if radial_err > half_thick:
                    continue

                edge_soft = 1.0 - (radial_err / half_thick) ** 1.6
                arc_soft = min(1.0, pos_in_arc * 2.2)
                alpha = int(round(255 * alpha_fade * edge_soft * arc_soft))
                if alpha <= 8:
                    continue

                if pos_in_arc > 0.62 and radial_err < half_thick * 0.55:
                    col = (255, 255, 255, alpha)
                elif pos_in_arc > 0.30:
                    col = (224, 232, 242, alpha)
                else:
                    col = (168, 180, 198, alpha)
                px[fx0 + x, y] = col

    save_png(strip, PARTICLE_DIR / "fcx_sweep.png")


def build_crosshair_assets() -> None:
    """Genera fondo 18x5, 16 pasos (0..15) e iconos de estado para la mira."""
    # Fondo 18x5
    bg = Image.new("RGBA", (18, 5), (0, 0, 0, 0))
    bpx = bg.load()
    for y in range(5):
        for x in range(18):
            if x == 0 or x == 17 or y == 0 or y == 4:
                bpx[x, y] = (10, 12, 16, 195)
            else:
                bpx[x, y] = (24, 28, 36, 155)
    save_png(bg, UI_DIR / "crosshair_bg.png")

    # 16 pasos 0..15 (x=1..16 ancho max 16px, y=1..3 alto 3px)
    for step in range(16):
        img = Image.new("RGBA", (18, 5), (0, 0, 0, 0))
        px = img.load()
        fill_w = 0 if step == 0 else max(1, round((step / 15.0) * 16))
        t = step / 15.0
        if step >= 15:
            top_col = (255, 255, 255, 255)
            mid_col = (212, 246, 255, 255)
            bot_col = (132, 212, 242, 255)
        elif step >= 13:  # >84.8% (13/15 = 86.7%)
            top_col = (195, 255, 224, 255)
            mid_col = (94, 238, 165, 255)
            bot_col = (42, 178, 112, 255)
        else:
            c_top = lerp_rgba((255, 130, 105, 255), (255, 238, 120, 255), t / 0.85)
            c_mid = lerp_rgba((235, 74, 58, 255), (242, 188, 48, 255), t / 0.85)
            c_bot = lerp_rgba((165, 38, 32, 255), (176, 122, 24, 255), t / 0.85)
            top_col, mid_col, bot_col = c_top, c_mid, c_bot

        for x in range(1, 1 + fill_w):
            px[x, 1] = top_col
            px[x, 2] = mid_col
            px[x, 3] = bot_col
        save_png(img, UI_DIR / f"crosshair_step_{step}.png")

    # Icono READY 11x11 (sutil brillo blanco-cian "+" de ataque listo)
    ready = Image.new("RGBA", (11, 11), (0, 0, 0, 0))
    rpx = ready.load()
    for d in range(-3, 4):
        rpx[5 + d, 5] = (190, 248, 255, 230)
        rpx[5, 5 + d] = (190, 248, 255, 230)
    rpx[5, 5] = (255, 255, 255, 255)
    save_png(ready, UI_DIR / "crosshair_ready_icon.png")

    # Icono CRIT READY 11x11 (destello dorado de 4 puntas)
    crit = Image.new("RGBA", (11, 11), (0, 0, 0, 0))
    cpx = crit.load()
    for dx in range(-4, 5):
        a = 255 if abs(dx) <= 2 else 210
        cpx[5 + dx, 5] = (255, 224, 88, a)
        cpx[5, 5 + dx] = (255, 224, 88, a)
    for dx, dy in [(-2, -1), (2, -1), (-2, 1), (2, 1), (-1, -2), (1, -2), (-1, 2), (1, 2)]:
        cpx[5 + dx, 5 + dy] = (242, 158, 34, 220)
    for dx, dy in [(-1, -1), (1, -1), (-1, 1), (1, 1)]:
        cpx[5 + dx, 5 + dy] = (255, 242, 150, 255)
    cpx[5, 5] = (255, 255, 255, 255)
    save_png(crit, UI_DIR / "crosshair_crit_icon.png")

    # Icono SHIELD BROKEN 13x13 (escudo rojo agrietado con X)
    sb = Image.new("RGBA", (13, 13), (0, 0, 0, 0))
    spx = sb.load()
    for y in range(1, 12):
        hw = 4 if y < 7 else max(1, 4 - (y - 6))
        for dx in range(-hw, hw + 1):
            x = 6 + dx
            if abs(dx) == hw or y == 1 or y == 11:
                spx[x, y] = (255, 88, 88, 255)
            else:
                spx[x, y] = (140, 24, 24, 225)
    # Grieta / X brillante en blanco-amarillo/rojo
    for k in range(-3, 4):
        spx[6 + k, 6 + k] = (255, 232, 232, 255)
        spx[6 + k, 6 - k] = (255, 232, 232, 255)
    save_png(sb, UI_DIR / "crosshair_shield_broken_icon.png")


def build_hotbar_assets() -> None:
    """Genera indicador compacto 18x18 estilo espada Java junto a la hotbar."""
    # Máscara fija de espada pixel-art diagonal sobre 18x18 (de abajo-izq hacia arriba-der)
    sword_pixels: list[tuple[int, int, str]] = []
    # Pomo & mango (progreso 0..3)
    for px_x, px_y in [(2, 15), (3, 14), (4, 13)]:
        sword_pixels.append((px_x, px_y, "hilt"))
    # Guarda (progreso 4)
    for gx, gy in [(3, 11), (4, 12), (5, 13), (6, 14)]:
        sword_pixels.append((gx, gy, "guard"))
    # Hoja (progreso 5..15)
    for idx in range(5, 16):
        cx = 1 + idx
        cy = 16 - idx
        sword_pixels.append((cx, cy, "blade"))
        if cx + 1 <= 15 and cy - 1 >= 2 and idx < 15:
            sword_pixels.append((cx + 1, cy - 1, "edge"))
        if cx - 1 >= 2 and cy + 1 <= 15 and idx < 15:
            sword_pixels.append((cx - 1, cy + 1, "shadow"))

    sword_set = {(x, y) for x, y, _ in sword_pixels}

    bg = Image.new("RGBA", (18, 18), (0, 0, 0, 0))
    bpx = bg.load()
    for y in range(18):
        for x in range(18):
            if x == 0 or x == 17 or y == 0 or y == 17:
                bpx[x, y] = (14, 17, 24, 200)
            else:
                bpx[x, y] = (24, 28, 36, 165)
    for x, y, _ in sword_pixels:
        bpx[x, y] = (46, 52, 66, 220)
    save_png(bg, UI_DIR / "hotbar_bg.png")

    for step in range(16):
        img = Image.new("RGBA", (18, 18), (0, 0, 0, 0))
        px = img.load()
        if step > 0:
            # Llenado vertical-diagonal basado en coordenada (x + (17 - y)) / 2
            max_prog = round((step / 15.0) * 15) + 2
            for x, y, role in sword_pixels:
                prog = (x + (17 - y)) / 2.0
                if prog > max_prog:
                    continue
                if role == "hilt":
                    px[x, y] = (165, 108, 48, 255)
                elif role == "guard":
                    px[x, y] = (232, 186, 62, 255)
                else:
                    if step >= 15:
                        col_map = {
                            "edge": (255, 255, 255, 255),
                            "blade": (118, 245, 255, 255),
                            "shadow": (52, 175, 212, 255),
                        }
                    elif step >= 13:
                        col_map = {
                            "edge": (210, 255, 224, 255),
                            "blade": (94, 232, 152, 255),
                            "shadow": (44, 162, 98, 255),
                        }
                    else:
                        col_map = {
                            "edge": (255, 228, 148, 255),
                            "blade": (240, 152, 58, 255),
                            "shadow": (172, 76, 36, 255),
                        }
                    px[x, y] = col_map[role]
        save_png(img, UI_DIR / f"hotbar_step_{step}.png")

    # Overlay CRIT READY 18x18 (destellos dorados en esquinas)
    hcrit = Image.new("RGBA", (18, 18), (0, 0, 0, 0))
    hcpx = hcrit.load()
    for sx, sy in [(3, 3), (14, 14), (4, 7), (12, 11)]:
        hcpx[sx, sy] = (255, 246, 175, 255)
        hcpx[sx - 1, sy] = hcpx[sx + 1, sy] = hcpx[sx, sy - 1] = hcpx[sx, sy + 1] = (248, 186, 48, 235)
    save_png(hcrit, UI_DIR / "hotbar_crit_icon.png")

    # Overlay SHIELD BROKEN 18x18 (borde rojo + X roja central)
    hsb = Image.new("RGBA", (18, 18), (0, 0, 0, 0))
    hspx = hsb.load()
    for i in range(18):
        hspx[i, 1] = hspx[i, 16] = hspx[1, i] = hspx[16, i] = (235, 58, 58, 230)
    for k in range(5, 13):
        hspx[k, k] = (255, 76, 76, 255)
        hspx[k, 17 - k] = (255, 76, 76, 255)
    save_png(hsb, UI_DIR / "hotbar_shield_broken_icon.png")


def main() -> int:
    build_pack_icon()
    build_sweep_particle_strip()
    build_crosshair_assets()
    build_hotbar_assets()
    print(f"[OK] Assets PNG generados en {RP.relative_to(ROOT)} (pack_icon, fcx_sweep 256x32, 39 texturas UI)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
