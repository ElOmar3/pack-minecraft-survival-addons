#!/usr/bin/env python3
"""
Generador reproducible de texturas de atmósfera navideña del mundo (Fase 6A)
para resource_packs/christmas_event_rp a partir de .tmp/bedrock-samples.

- Preserva dimensiones, frames verticales de animación y canales alfa exactos.
- Respeta biome tint en hojas de abeto (solo escarcha blanca sutil, cero color rojo).
- Genera preview local en docs/christmas_decor_world_preview.png (fuera de Git).
"""

import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAMPLES_TEX = os.path.join(ROOT, ".tmp", "bedrock-samples", "resource_pack", "textures")
RP_TEX = os.path.join(ROOT, "resource_packs", "christmas_event_rp", "textures")
DOCS_DIR = os.path.join(ROOT, "docs")

os.makedirs(os.path.join(RP_TEX, "blocks"), exist_ok=True)
os.makedirs(os.path.join(RP_TEX, "items"), exist_ok=True)
os.makedirs(os.path.join(RP_TEX, "environment"), exist_ok=True)
os.makedirs(DOCS_DIR, exist_ok=True)


def clamp(v):
    return max(0, min(255, int(round(v))))


def save_preserving_format(img, out_path):
    ext = os.path.splitext(out_path)[1].lower()
    if ext == ".tga":
        img.save(out_path, format="TGA", compression="tga_rle")
    else:
        img.save(out_path, format="PNG", optimize=True)


# =========================================================================
# 1. FAROLES FESTIVOS (lantern.png & soul_lantern.png — 16x48, 3 frames)
# =========================================================================

def generate_lantern(filename, mode="festive"):
    src = os.path.join(SAMPLES_TEX, "blocks", filename)
    im = Image.open(src).convert("RGBA")
    w, h = im.size
    px = im.load()

    frames = max(1, h // 16)
    for f in range(frames):
        y0 = f * 16
        for y in range(16):
            for x in range(w):
                r, g, b, a = px[x, y0 + y]
                if a == 0:
                    continue
                lum = (r + g + b) / 3.0

                # Cadena colgante derecha (x >= 10)
                if x >= 10:
                    if mode == "festive":
                        # Cadena dorada cálida
                        px[x, y0 + y] = (
                            clamp(lum * 1.45 + 70),
                            clamp(lum * 1.18 + 45),
                            clamp(lum * 0.45 + 10),
                            a,
                        )
                    else:
                        # Cadena plateada escarchada
                        px[x, y0 + y] = (
                            clamp(lum * 1.15 + 75),
                            clamp(lum * 1.28 + 92),
                            clamp(lum * 1.38 + 110),
                            a,
                        )
                    continue

                # Proteger la llama interior (x in 1..4, y in 3..7)
                is_flame_zone = (1 <= x <= 4 and 3 <= y <= 7)
                if mode == "festive":
                    if is_flame_zone and (r > 150 or (r > 120 and g > 95)):
                        continue
                    # Borde dorado en aros superior/inferior
                    if y in (1, 8, 10, 14) or (x in (1, 4) and y == 2):
                        px[x, y0 + y] = (
                            clamp(lum * 1.45 + 78),
                            clamp(lum * 1.15 + 52),
                            clamp(lum * 0.35 + 12),
                            a,
                        )
                    else:
                        # Marco rojo festivo
                        px[x, y0 + y] = (
                            clamp(lum * 1.40 + 82),
                            clamp(lum * 0.38 + 8),
                            clamp(lum * 0.42 + 12),
                            a,
                        )
                else:
                    # Soul lantern: proteger llama cian interior
                    if is_flame_zone and (b > 125 and g > 110):
                        continue
                    if y in (1, 8, 10, 14) or (x in (1, 4) and y == 2):
                        # Escarcha cian brillante
                        px[x, y0 + y] = (
                            clamp(lum * 0.95 + 95),
                            clamp(lum * 1.25 + 125),
                            clamp(lum * 1.35 + 145),
                            a,
                        )
                    else:
                        # Marco azul acero invernal
                        px[x, y0 + y] = (
                            clamp(lum * 0.85 + 55),
                            clamp(lum * 1.05 + 72),
                            clamp(lum * 1.25 + 95),
                            a,
                        )

    out_path = os.path.join(RP_TEX, "blocks", filename)
    save_preserving_format(im, out_path)
    return im


# =========================================================================
# 2. PASTEL NAVIDEÑO (cake_top, cake_side, cake_inner, cake_bottom)
# =========================================================================

def generate_cake_textures():
    results = {}

    # cake_top.png: glaseado blanco nevado + acebo verde y bayas rojas al centro
    top = Image.open(os.path.join(SAMPLES_TEX, "blocks", "cake_top.png")).convert("RGBA")
    px = top.load()
    for y in range(16):
        for x in range(16):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Convertir manchas rojas vanilla en chispas festivas o nieve
            if r > g + 35 and r > b + 35:
                if (x + y) % 2 == 0:
                    px[x, y] = (224, 34, 42, a)
                else:
                    px[x, y] = (34, 148, 58, a)
            else:
                # Glaseado nevado luminoso
                px[x, y] = (clamp(r + 12), clamp(g + 14), clamp(b + 18), a)

    # Acebo en el centro (hojas verdes + 3 bayas rojas)
    holly_leaves = [
        (5, 6), (6, 6), (5, 7), (6, 7),
        (9, 6), (10, 6), (9, 7), (10, 7),
        (6, 9), (7, 9), (8, 9), (9, 9),
        (7, 10), (8, 10),
    ]
    holly_berries = [(7, 7), (8, 7), (7, 8)]
    for x, y in holly_leaves:
        if px[x, y][3] > 0:
            shade = (26, 118, 44, px[x, y][3]) if (x + y) % 2 == 0 else (40, 148, 58, px[x, y][3])
            px[x, y] = shade
    for x, y in holly_berries:
        if px[x, y][3] > 0:
            px[x, y] = (232, 28, 38, px[x, y][3])

    save_preserving_format(top, os.path.join(RP_TEX, "blocks", "cake_top.png"))
    results["cake_top"] = top

    # cake_side.png & cake_inner.png: glaseado más nevado + sutil chispa festiva
    for name in ("cake_side.png", "cake_inner.png"):
        im = Image.open(os.path.join(SAMPLES_TEX, "blocks", name)).convert("RGBA")
        p = im.load()
        for y in range(16):
            for x in range(16):
                r, g, b, a = p[x, y]
                if a == 0:
                    continue
                if r > 200 and g > 195 and b > 190:
                    p[x, y] = (clamp(r + 10), clamp(g + 12), clamp(b + 16), a)
        if name == "cake_side.png":
            for bx, by, col in [(4, 9, (226, 36, 44)), (11, 9, (34, 148, 58)), (8, 10, (226, 36, 44))]:
                if p[bx, by][3] > 0:
                    p[bx, by] = (*col, p[bx, by][3])
        save_preserving_format(im, os.path.join(RP_TEX, "blocks", name))
        results[name.replace(".png", "")] = im

    # cake_bottom.png: bizcocho ligeramente más cálido (jengibre)
    bot = Image.open(os.path.join(SAMPLES_TEX, "blocks", "cake_bottom.png")).convert("RGBA")
    pb = bot.load()
    for y in range(16):
        for x in range(16):
            r, g, b, a = pb[x, y]
            if a == 0:
                continue
            pb[x, y] = (clamp(r + 8), clamp(g - 4), clamp(b - 10), a)
    save_preserving_format(bot, os.path.join(RP_TEX, "blocks", "cake_bottom.png"))
    results["cake_bottom"] = bot

    return results


# =========================================================================
# 3. GALLETA VANILLA FESTIVA (items/cookie.png)
# =========================================================================

def generate_cookie():
    im = Image.open(os.path.join(SAMPLES_TEX, "items", "cookie.png")).convert("RGBA")
    px = im.load()
    chip_idx = 0
    for y in range(16):
        for x in range(16):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Detectar chispas oscuras de chocolate en el interior
            if r < 115 and g < 75 and b < 45 and 3 <= x <= 12 and 3 <= y <= 12:
                if chip_idx % 3 == 0:
                    px[x, y] = (224, 34, 42, a)   # Chispa roja
                elif chip_idx % 3 == 1:
                    px[x, y] = (36, 156, 62, a)   # Chispa verde
                chip_idx += 1
    save_preserving_format(im, os.path.join(RP_TEX, "items", "cookie.png"))
    return im


# =========================================================================
# 4. BOSQUES DE ABETO ESCARCHADOS (biome-tint safe: solo brillo blanco)
# =========================================================================

def generate_frosted_spruce_leaves():
    targets = [
        "leaves_spruce.tga",
        "leaves_spruce_carried.tga",
        "leaves_spruce_opaque.png",
    ]
    sample_img = None
    for fname in targets:
        src = os.path.join(SAMPLES_TEX, "blocks", fname)
        if not os.path.exists(src):
            continue
        im = Image.open(src).convert("RGBA")
        px = im.load()
        for y in range(16):
            for x in range(16):
                r, g, b, a = px[x, y]
                if a <= 128:
                    continue
                lum = (r + g + b) / 3.0
                # Solo aclarar sutilmente puntas superiores y zonas claras -> efecto escarcha
                # NUNCA pintar rojo/colores sobre hojas tintadas por bioma.
                frost_top = (y <= 3 and ((x + y) % 2 == 0))
                frost_tip = (lum >= 122 and ((x * 5 + y * 3) % 7 == 0))
                if frost_top:
                    lift = 0.58
                elif frost_tip:
                    lift = 0.42
                else:
                    lift = 0.0
                if lift > 0.0:
                    nr = clamp(r + (248 - r) * lift)
                    ng = clamp(g + (252 - g) * lift)
                    nb = clamp(b + (255 - b) * lift)
                    px[x, y] = (nr, ng, nb, a)  # Preserva alfa exacto

        out_path = os.path.join(RP_TEX, "blocks", fname)
        save_preserving_format(im, out_path)
        if fname == "leaves_spruce.tga":
            sample_img = im
    return sample_img


# =========================================================================
# 5. NIEVE Y CIELO INVERNAL (environment/weather.png & moon_phases.png)
# =========================================================================

def generate_weather_snow():
    src = os.path.join(SAMPLES_TEX, "environment", "weather.png")
    im = Image.open(src).convert("RGBA")
    px = im.load()
    # Filas 0..2 contienen los copos de nieve en Bedrock; mejorar definición con blanco/hielo nítido
    for y in range(3):
        for x in range(32):
            r, g, b, a = px[x, y]
            if a > 0:
                # Centro más blanco-brillante, borde con tinte hielo muy sutil
                if y == 1:
                    px[x, y] = (248, 252, 255, min(255, a + 20))
                else:
                    px[x, y] = (224, 244, 255, min(255, a + 10))
    save_preserving_format(im, os.path.join(RP_TEX, "environment", "weather.png"))
    return im


def generate_winter_moon():
    src = os.path.join(SAMPLES_TEX, "environment", "moon_phases.png")
    orig = Image.open(src)
    orig_mode = orig.mode
    im = orig.convert("RGB")
    px = im.load()

    # Celda (0, 0) de 32x32 es la luna llena; añadir halo/destello de estrella invernal sutil
    # sin alterar la superficie del disco lunar ni las otras 7 fases.
    cx, cy = 15.5, 15.5
    for y in range(32):
        for x in range(32):
            r, g, b = px[x, y]
            # No tocar el disco lunar ya iluminado
            if r > 35 or g > 35 or b > 35:
                continue
            dx = x - cx
            dy = y - cy
            dist = (dx * dx + dy * dy) ** 0.5
            # Halo circular suave alrededor del disco (radio 5.5..11.5)
            halo = 0.0
            if 5.2 <= dist <= 11.5:
                halo = max(0.0, 1.0 - (dist - 5.2) / 6.3) * 0.24
            # Destello de estrella invernal (ejes cardinales)
            if (abs(dx) <= 0.6 and 5.5 <= abs(dy) <= 13.5) or (abs(dy) <= 0.6 and 5.5 <= abs(dx) <= 13.5):
                arm = 1.0 - (max(abs(dx), abs(dy)) - 5.5) / 8.5
                halo = max(halo, max(0.0, arm) * 0.55)
            if halo > 0.01:
                px[x, y] = (
                    clamp(r + 175 * halo),
                    clamp(g + 215 * halo),
                    clamp(b + 255 * halo),
                )

    out_path = os.path.join(RP_TEX, "environment", "moon_phases.png")
    im.save(out_path, format="PNG", optimize=True)
    return im


# =========================================================================
# 6. PREVIEW VISUAL LOCAL (docs/christmas_decor_world_preview.png)
# =========================================================================

def generate_preview(world_samples):
    w, h = 920, 420
    canvas = Image.new("RGBA", (w, h), (22, 26, 36, 255))
    draw = ImageDraw.Draw(canvas)

    draw.text((20, 14), "FCX Navidad - Fase 6A: 5 Bloques Decorativos 3D + Atmosfera Invernal", fill=(245, 248, 255, 255))

    # Fila 1: Texturas de los 5 bloques 3D (64x64 escaladas 2x -> 128x128)
    block_files = [
        ("christmas_tree.png", "fcx:christmas_tree"),
        ("christmas_lights.png", "fcx:christmas_lights"),
        ("christmas_wreath.png", "fcx:christmas_wreath"),
        ("christmas_stocking.png", "fcx:christmas_stocking"),
        ("gift_decor_block.png", "fcx:gift_decor_block"),
    ]
    for i, (fname, label) in enumerate(block_files):
        p = os.path.join(RP_TEX, "blocks", "fcx", fname)
        if not os.path.exists(p):
            continue
        tile = Image.open(p).convert("RGBA").resize((128, 128), Image.Resampling.NEAREST)
        x = 20 + i * 176
        y = 48
        draw.rectangle([x - 2, y - 2, x + 130, y + 130], outline=(80, 96, 120, 255), fill=(36, 42, 56, 255))
        canvas.paste(tile, (x, y), tile)
        draw.text((x, y + 136), label, fill=(225, 232, 244, 255))

    # Fila 2: Texturas de mundo (escaladas a 64x64 nearest-neighbor)
    world_items = [
        ("lantern (f0)", world_samples["lantern"].crop((0, 0, 16, 16))),
        ("soul_lantern", world_samples["soul_lantern"].crop((0, 0, 16, 16))),
        ("cake_top", world_samples["cake_top"]),
        ("cake_side", world_samples["cake_side"]),
        ("cookie", world_samples["cookie"]),
        ("leaves_spruce", world_samples["leaves_spruce"]),
        ("weather (snow)", world_samples["weather"]),
        ("moon (full)", world_samples["moon"].crop((0, 0, 32, 32)).convert("RGBA")),
    ]
    draw.text((20, 214), "Texturas de Atmosfera de Mundo (escaladas con nearest-neighbor):", fill=(195, 215, 240, 255))
    for i, (label, img) in enumerate(world_items):
        scaled = img.convert("RGBA").resize((80, 80), Image.Resampling.NEAREST)
        x = 20 + i * 110
        y = 244
        draw.rectangle([x - 2, y - 2, x + 82, y + 82], outline=(80, 96, 120, 255), fill=(36, 42, 56, 255))
        canvas.paste(scaled, (x, y), scaled)
        draw.text((x, y + 88), label, fill=(215, 224, 238, 255))

    out = os.path.join(DOCS_DIR, "christmas_decor_world_preview.png")
    canvas.save(out, format="PNG", optimize=True)
    return out


def main():
    lantern = generate_lantern("lantern.png", mode="festive")
    soul_lantern = generate_lantern("soul_lantern.png", mode="frost")
    cakes = generate_cake_textures()
    cookie = generate_cookie()
    spruce = generate_frosted_spruce_leaves()
    weather = generate_weather_snow()
    moon = generate_winter_moon()

    preview_path = generate_preview(
        {
            "lantern": lantern,
            "soul_lantern": soul_lantern,
            "cake_top": cakes["cake_top"],
            "cake_side": cakes["cake_side"],
            "cookie": cookie,
            "leaves_spruce": spruce,
            "weather": weather,
            "moon": moon,
        }
    )
    print("[OK] Texturas de atmósfera invernal generadas:")
    print("  - blocks/lantern.png, blocks/soul_lantern.png (16x48, 3 frames)")
    print("  - blocks/cake_{top,side,inner,bottom}.png")
    print("  - items/cookie.png")
    print("  - blocks/leaves_spruce{.tga,_carried.tga,_opaque.png} (biome-tint safe)")
    print("  - environment/weather.png, environment/moon_phases.png")
    print(f"  - preview local: {os.path.relpath(preview_path, ROOT)}")


if __name__ == "__main__":
    main()
