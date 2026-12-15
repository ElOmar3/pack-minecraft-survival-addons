#!/usr/bin/env python3
"""
Generador procedural pixel-art (PNG RGBA + metadata nineslice JSON) para resource_packs/quick_craft_rp/:
  - pack_icon.png (128x128)
  - textures/ui/fcx_quick_craft/
      * stack_btn_default.png + stack_btn_default.json (24x24, nineslice 3)
      * stack_btn_hover.png + stack_btn_hover.json (24x24, nineslice 3)
      * stack_btn_pressed.png + stack_btn_pressed.json (24x24, nineslice 3)
      * stack_badge_64.png (16x8, icono pixel-art nitido "x64" con sombra)
"""

from __future__ import annotations

import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RP = ROOT / "resource_packs" / "quick_craft_rp"
UI_DIR = RP / "textures" / "ui" / "fcx_quick_craft"


def save_png(img: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, format="PNG")


def save_nineslice_meta(path: Path, size: int = 24, border: int = 3) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    meta = {
        "nineslice_size": border,
        "base_size": [size, size],
    }
    path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")


def draw_pixel_glyph(
    img: Image.Image,
    x0: int,
    y0: int,
    rows: list[str],
    fg: tuple[int, int, int, int],
    shadow: tuple[int, int, int, int] | None = None,
) -> None:
    if shadow is not None:
        for dy, row in enumerate(rows):
            for dx, ch in enumerate(row):
                if ch == "#":
                    px, py = x0 + dx + 1, y0 + dy + 1
                    if 0 <= px < img.width and 0 <= py < img.height:
                        img.putpixel((px, py), shadow)
    for dy, row in enumerate(rows):
        for dx, ch in enumerate(row):
            if ch == "#":
                px, py = x0 + dx, y0 + dy
                if 0 <= px < img.width and 0 <= py < img.height:
                    img.putpixel((px, py), fg)


GLYPH_X = [
    "....",
    "#.#.",
    ".#..",
    "#.#.",
    "....",
]

GLYPH_6 = [
    ".###",
    "#...",
    "###.",
    "#..#",
    ".##.",
]

GLYPH_4 = [
    "#.#.",
    "#.#.",
    "####",
    "..#.",
    "..#.",
]


def build_pack_icon() -> None:
    """Genera un icono 128x128 (rejilla base 32x32 escalada x4) temático Crafteo Rápido x64."""
    grid = Image.new("RGBA", (32, 32), (17, 24, 34, 255))
    d = ImageDraw.Draw(grid)

    # Marco metálico-teca exterior
    d.rectangle([0, 0, 31, 31], outline=(8, 12, 18, 255))
    d.rectangle([1, 1, 30, 30], outline=(52, 82, 108, 255))
    d.rectangle([2, 2, 29, 29], fill=(22, 34, 48, 255))

    # Tapa estilo mesa de trabajo cálida arriba a la izquierda (cuadrícula 3x3 estilizada)
    d.rectangle([4, 4, 18, 18], fill=(122, 74, 38, 255), outline=(74, 42, 20, 255))
    d.rectangle([5, 5, 17, 17], fill=(166, 108, 56, 255))
    for gx in range(3):
        for gy in range(3):
            cx = 6 + gx * 4
            cy = 6 + gy * 4
            d.rectangle([cx, cy, cx + 2, cy + 2], fill=(224, 172, 108, 255))
            d.point((cx, cy), fill=(246, 212, 152, 255))

    # Destello / rayo de velocidad cian-dorado en diagonal
    bolt = [
        (22, 4), (23, 4), (24, 4),
        (21, 5), (22, 5), (23, 5),
        (20, 6), (21, 6), (22, 6),
        (19, 7), (20, 7), (21, 7), (22, 7), (23, 7), (24, 7),
        (21, 8), (22, 8), (23, 8),
        (20, 9), (21, 9), (22, 9),
        (19, 10), (20, 10),
        (18, 11),
    ]
    for bx, by in bolt:
        grid.putpixel((bx + 1, by + 1), (10, 46, 56, 255))
    for bx, by in bolt:
        col = (120, 248, 255, 255) if by < 8 else (56, 214, 232, 255)
        grid.putpixel((bx, by), col)

    # Tarjeta inferior "x64" dorada/esmeralda
    d.rectangle([9, 17, 28, 28], fill=(15, 26, 36, 255), outline=(245, 198, 66, 255))
    d.rectangle([10, 18, 27, 27], fill=(24, 54, 74, 255))
    # Brillo superior de la placa
    d.line([(10, 18), (27, 18)], fill=(76, 158, 196, 255))

    shadow = (10, 18, 28, 255)
    fg_x = (145, 240, 255, 255)
    fg_num = (255, 224, 102, 255)
    draw_pixel_glyph(grid, 11, 20, GLYPH_X, fg_x, shadow)
    draw_pixel_glyph(grid, 16, 20, GLYPH_6, fg_num, shadow)
    draw_pixel_glyph(grid, 21, 20, GLYPH_4, fg_num, shadow)

    icon = grid.resize((128, 128), resample=Image.NEAREST)
    save_png(icon, RP / "pack_icon.png")


def build_button_texture(
    filename: str,
    outer_border: tuple[int, int, int, int],
    top_bevel: tuple[int, int, int, int],
    bot_bevel: tuple[int, int, int, int],
    fill_top: tuple[int, int, int, int],
    fill_bot: tuple[int, int, int, int],
    accent: tuple[int, int, int, int],
    sunken: bool = False,
) -> None:
    size = 24
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # Borde exterior 1px con esquinas ligeramente suavizadas transparentes
    d.rectangle([1, 0, size - 2, size - 1], fill=outer_border)
    d.rectangle([0, 1, size - 1, size - 2], fill=outer_border)

    # Relleno con gradiente vertical sutil
    for y in range(2, size - 2):
        t = (y - 2) / max(1, (size - 5))
        r = int(round(fill_top[0] + (fill_bot[0] - fill_top[0]) * t))
        g = int(round(fill_top[1] + (fill_bot[1] - fill_top[1]) * t))
        b = int(round(fill_top[2] + (fill_bot[2] - fill_top[2]) * t))
        d.line([(2, y), (size - 3, y)], fill=(r, g, b, 255))

    # Biseles (nineslice=3 protege borde + bisel 2px)
    hi = bot_bevel if sunken else top_bevel
    lo = top_bevel if sunken else bot_bevel
    d.line([(2, 1), (size - 3, 1)], fill=hi)
    d.line([(1, 2), (1, size - 3)], fill=hi)
    d.line([(2, size - 2), (size - 3, size - 2)], fill=lo)
    d.line([(size - 2, 2), (size - 2, size - 3)], fill=lo)

    # Detalle en esquina superior izquierda (1px brillo de acento)
    d.point((2, 2), fill=accent)

    out_png = UI_DIR / filename
    save_png(img, out_png)
    save_nineslice_meta(UI_DIR / (out_png.stem + ".json"), size=size, border=3)


def build_stack_badge() -> None:
    """Insignia pixel-art nitida 16x8 con el texto 'x64' y contorno/sombra oscura."""
    img = Image.new("RGBA", (16, 8), (0, 0, 0, 0))
    shadow = (12, 16, 24, 240)
    fg_x = (170, 245, 255, 255)
    fg_64 = (255, 232, 128, 255)

    draw_pixel_glyph(img, 1, 1, GLYPH_X, fg_x, shadow)
    draw_pixel_glyph(img, 6, 1, GLYPH_6, fg_64, shadow)
    draw_pixel_glyph(img, 11, 1, GLYPH_4, fg_64, shadow)
    save_png(img, UI_DIR / "stack_badge_64.png")


def main() -> None:
    build_pack_icon()
    build_button_texture(
        "stack_btn_default.png",
        outer_border=(22, 30, 40, 255),
        top_bevel=(84, 158, 178, 255),
        bot_bevel=(24, 58, 76, 255),
        fill_top=(42, 98, 120, 255),
        fill_bot=(30, 74, 94, 255),
        accent=(140, 240, 255, 255),
        sunken=False,
    )
    build_button_texture(
        "stack_btn_hover.png",
        outer_border=(255, 224, 110, 255),
        top_bevel=(128, 214, 232, 255),
        bot_bevel=(38, 92, 114, 255),
        fill_top=(58, 134, 158, 255),
        fill_bot=(40, 100, 124, 255),
        accent=(255, 245, 180, 255),
        sunken=False,
    )
    build_button_texture(
        "stack_btn_pressed.png",
        outer_border=(16, 22, 30, 255),
        top_bevel=(72, 144, 164, 255),
        bot_bevel=(18, 46, 62, 255),
        fill_top=(26, 66, 86, 255),
        fill_bot=(34, 86, 108, 255),
        accent=(100, 210, 230, 255),
        sunken=True,
    )
    build_stack_badge()
    print("Generated quick_craft_rp pixel-art assets successfully.")


if __name__ == "__main__":
    main()
