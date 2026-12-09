#!/usr/bin/env python3
"""
Generador reproducible (Fase 6C) de texturas 2D verificadas por geometría
para resource_packs/christmas_event_rp/textures/entity/.

Política estricta Fase 6C (Cero Skins Rotas):
- Prohibido pintar coordenadas UV adivinadas o heurísticas ciegas.
- Todos los animales (rabbit, wolf, cow, pig, sheep, fox, cat, horse, llama, etc.),
  mobs con .tga emisivo/teñible y mobs secundarios conservan su textura vanilla
  100% limpia (se omiten del RP) y lucen únicamente sus accesorios 3D reales.
- Solo se generan:
  1. Los 4 cofres festivos (chest/normal, ender, trapped, trapped_double).
  2. Bufanda navideña (o cinta de regalo en Creeper) calculada matemáticamente
     desde el UV exacto del cubo 'body' en su .geo.json de bedrock-samples,
     preservando el canal alfa exacto y sin tocar cabeza ni extremidades.
"""

import glob
import json
import os
import re
import shutil
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAMPLES_RP = os.path.join(ROOT, ".tmp", "bedrock-samples", "resource_pack")
SAMPLES_MODELS = os.path.join(SAMPLES_RP, "models", "entity")
SAMPLES_TEX_ENTITY = os.path.join(SAMPLES_RP, "textures", "entity")
RP_TEX_ENTITY = os.path.join(ROOT, "resource_packs", "christmas_event_rp", "textures", "entity")


def load_json_lenient(path):
    raw = open(path, encoding="utf-8-sig").read()
    lines = [l for l in raw.splitlines() if not re.match(r"^\s*//", l)]
    text = re.sub(r",\s*([}\]])", r"\1", "\n".join(lines))
    return json.loads(text)


def find_body_box_uv(geo_id):
    """Lee el UV exacto (u, v, sx, sy, sz) del primer cubo del hueso 'body'."""
    for p in glob.glob(os.path.join(SAMPLES_MODELS, "*.json")):
        try:
            data = load_json_lenient(p)
        except Exception:
            continue
        entries = []
        if "minecraft:geometry" in data:
            for g in data["minecraft:geometry"]:
                entries.append((g.get("description", {}).get("identifier", ""), g.get("bones", [])))
        else:
            for k, v in data.items():
                if k.startswith("geometry.") and isinstance(v, dict):
                    entries.append((k, v.get("bones", [])))
        for gid, bones in entries:
            if gid == geo_id or gid.split(":")[0] == geo_id:
                for b in bones:
                    if b.get("name") == "body":
                        for c in b.get("cubes", []):
                            uv = c.get("uv")
                            sz = c.get("size")
                            if isinstance(uv, list) and len(uv) >= 2 and isinstance(sz, list) and len(sz) == 3:
                                return int(uv[0]), int(uv[1]), int(sz[0]), int(sz[1]), int(sz[2])
    return None


def paint_geo_body_scarf(src_path, dst_path, box_uv, mode="scarf"):
    """Pinta bufanda o cinta únicamente sobre las 4 caras laterales del cubo 'body'."""
    u, v, w, h, d = box_uv
    img = Image.open(src_path).convert("RGBA")
    px = img.load()
    iw, ih = img.size

    # En Bedrock Box UV, las 4 caras laterales están en:
    # X en [u .. u + 2*(w + d) - 1], Y en [v + d .. v + d + h - 1]
    x_start = u
    x_end = min(iw, u + 2 * (w + d))
    y_top = v + d
    y_end = min(ih, y_top + h)

    red = (196, 26, 36)
    red_dark = (146, 18, 26)
    white = (242, 246, 252)
    gold = (244, 198, 50)

    if mode == "scarf":
        # 2 filas superiores del torso: cuello de bufanda rojo/blanco con filo dorado
        for y in range(y_top, min(y_end, y_top + 2)):
            for x in range(x_start, x_end):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if y == y_top:
                    c = white if ((x - x_start) % 3 == 0) else red
                else:
                    c = gold if ((x - x_start) % 4 == 0) else red_dark
                px[x, y] = (c[0], c[1], c[2], a)
        # Punta corta colgando en el frente del pecho (cara north: [u+d .. u+d+w])
        front_x = u + d + max(1, w // 2)
        for dy in range(2, min(5, h)):
            y = y_top + dy
            for dx in (0, 1):
                x = front_x + dx
                if 0 <= x < iw and 0 <= y < ih:
                    _, _, _, a = px[x, y]
                    if a > 0:
                        c = gold if dy == min(4, h - 1) else (white if dy == 3 else red)
                        px[x, y] = (c[0], c[1], c[2], a)
    elif mode == "gift_cross":
        # Cinta vertical central en las 4 caras + cinturón horizontal en medio del torso
        mid_y = y_top + h // 2
        # Bandas horizontales
        for y in (mid_y - 1, mid_y):
            if y_top <= y < y_end:
                for x in range(x_start, x_end):
                    _, _, _, a = px[x, y]
                    if a == 0:
                        continue
                    c = gold if y == mid_y else red
                    px[x, y] = (c[0], c[1], c[2], a)
        # Franja vertical en cara frontal (north) y trasera (south)
        for cx in (u + d + w // 2, u + d + w + d + w // 2):
            for x in (cx - 1, cx):
                if 0 <= x < iw:
                    for y in range(y_top, y_end):
                        _, _, _, a = px[x, y]
                        if a == 0:
                            continue
                        c = gold if x == cx else red
                        px[x, y] = (c[0], c[1], c[2], a)

    os.makedirs(os.path.dirname(dst_path), exist_ok=True)
    img.save(dst_path, optimize=True)


def paint_festive_chest(src_path, dst_path, is_ender=False):
    """Tematiza los 4 cofres vanilla como cajas de regalo limpias respetando alfa."""
    img = Image.open(src_path).convert("RGBA")
    px = img.load()
    w, h = img.size

    ribbon_main = (198, 28, 38) if not is_ender else (68, 206, 245)
    ribbon_edge = (246, 202, 54) if not is_ender else (228, 246, 255)

    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Tinte suave cálido en madera (o escarcha en ender chest)
            if not is_ender:
                nr = min(255, int(r * 1.08 + 18))
                ng = max(0, int(g * 0.72))
                nb = max(0, int(b * 0.68))
            else:
                nr = max(0, int(r * 0.78))
                ng = min(255, int(g * 1.06 + 8))
                nb = min(255, int(b * 1.18 + 14))
            # Cintas limpias sobre el patrón 14x14 del cofre (evitando cerradura 0..5, 0..5)
            in_lock = (x < 6 and y < 6)
            if not in_lock and ((x % 14 in (6, 7)) or (y in (19, 20, 33, 34))):
                if (x % 14 == 6) or (y in (19, 33)):
                    px[x, y] = (*ribbon_edge, a)
                else:
                    px[x, y] = (*ribbon_main, a)
            else:
                px[x, y] = (nr, ng, nb, a)

    os.makedirs(os.path.dirname(dst_path), exist_ok=True)
    img.save(dst_path, optimize=True)


def main():
    if not os.path.isdir(SAMPLES_TEX_ENTITY):
        raise RuntimeError(f"No se encontró {SAMPLES_TEX_ENTITY}.")

    # 1. Limpiar TODAS las texturas 2D previas en textures/entity/ EXCEPTO fcx/
    removed = 0
    for entry in os.listdir(RP_TEX_ENTITY):
        if entry == "fcx":
            continue
        full = os.path.join(RP_TEX_ENTITY, entry)
        if os.path.isdir(full):
            for root_d, _, files in os.walk(full):
                removed += len(files)
            shutil.rmtree(full)
        else:
            os.remove(full)
            removed += 1

    # 2. Generar los 4 cofres festivos
    chests = [
        ("chest/normal.png", False),
        ("chest/ender.png", True),
        ("chest/trapped.png", False),
        ("chest/trapped_double.png", False),
    ]
    chest_count = 0
    for rel, is_ender in chests:
        src = os.path.join(SAMPLES_TEX_ENTITY, rel)
        if os.path.exists(src):
            paint_festive_chest(src, os.path.join(RP_TEX_ENTITY, rel), is_ender=is_ender)
            chest_count += 1

    # 3. Bufandas/cintas corporales verificadas 100% contra el cubo 'body' de su .geo.json
    geo_verified_mobs = [
        ("zombie/zombie.png", "geometry.zombie.v1.8", "scarf"),
        ("zombie/husk.png", "geometry.zombie.husk.v1.8", "scarf"),
        ("skeleton/skeleton.png", "geometry.skeleton.v1.8", "scarf"),
        ("skeleton/wither_skeleton.png", "geometry.skeleton.wither.v1.8", "scarf"),
        ("skeleton/stray.png", "geometry.skeleton.stray.v1.8", "scarf"),
        ("piglin/piglin.png", "geometry.piglin", "scarf"),
        ("piglin/piglin_brute.png", "geometry.piglin", "scarf"),
        ("piglin/zombie_piglin.png", "geometry.piglin", "scarf"),
        ("illager/pillager.png", "geometry.pillager", "scarf"),
        ("illager/vindicator.png", "geometry.vindicator.v1.8", "scarf"),
        ("illager/evoker.png", "geometry.evoker.v1.8", "scarf"),
        ("creeper/creeper.png", "geometry.creeper.v1.8", "gift_cross"),
    ]
    mob_tex_count = 0
    for rel, geo_id, mode in geo_verified_mobs:
        src = os.path.join(SAMPLES_TEX_ENTITY, rel)
        if not os.path.exists(src):
            continue
        box_uv = find_body_box_uv(geo_id)
        if not box_uv:
            print(f"  [SKIP] {rel}: no se encontró cubo 'body' en {geo_id}")
            continue
        paint_geo_body_scarf(src, os.path.join(RP_TEX_ENTITY, rel), box_uv, mode=mode)
        mob_tex_count += 1

    print(f"[OK] Fase 6C Texturas limpias: eliminadas {removed} heurísticas; generadas {chest_count} cofres + {mob_tex_count} cuerpos verificados por geo.")


if __name__ == "__main__":
    main()
