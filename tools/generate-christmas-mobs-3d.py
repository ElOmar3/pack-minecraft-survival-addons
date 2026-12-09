#!/usr/bin/env python3
"""
Generador reproducible de Accesorios 3D Reales para los mobs principales de Minecraft Bedrock
(Fase 5D — resource_packs/christmas_event_rp).

Arquitectura:
- Patrón de Overlay 3D por segundo Render Controller (`controller.render.fcx_xmas_3d`) con
  material aislado (`Material.fcx_xmas_3d = "entity_alphatest"`), preservando 100% de las
  geometrías, texturas, variantes y animaciones vanilla sin toggles experimentales.
- Lee automáticamente los `.entity.json` y `.geo.json` reales desde `.tmp/bedrock-samples`
  (soportando `format_version` 1.8.0 y 1.12.0+), replicando la cadena exacta de huesos padre
  y apoyando cada accesorio al ras superior del cráneo (y la nariz roja al frente del hocico).
- Genera:
  1. `resource_packs/christmas_event_rp/render_controllers/fcx_mob_christmas_3d.render_controllers.json`
  2. `resource_packs/christmas_event_rp/textures/entity/fcx/mob_christmas_accessories.png` (64x64)
  3. `resource_packs/christmas_event_rp/models/entity/fcx_mobs_christmas_3d.geo.json`
  4. `resource_packs/christmas_event_rp/entity/<mob>.entity.json` (parcheo limpio sobre vanilla)

Uso:
  python tools/generate-christmas-mobs-3d.py
"""

from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    from PIL import Image
except ImportError:
    print("ERROR: Se requiere Pillow (PIL). Instala con: pip install Pillow", file=sys.stderr)
    sys.exit(1)

REPO_ROOT = Path(__file__).resolve().parent.parent
SAMPLES_RP = REPO_ROOT / ".tmp" / "bedrock-samples" / "resource_pack"
TARGET_RP = REPO_ROOT / "resource_packs" / "christmas_event_rp"

ATLAS_REL_PATH = "textures/entity/fcx/mob_christmas_accessories"
ATLAS_FILE = TARGET_RP / f"{ATLAS_REL_PATH}.png"
RC_FILE = TARGET_RP / "render_controllers" / "fcx_mob_christmas_3d.render_controllers.json"
GEO_FILE = TARGET_RP / "models" / "entity" / "fcx_mobs_christmas_3d.geo.json"
ENT_OUT_DIR = TARGET_RP / "entity"

# ==============================================================================
# Catálogo de 34 mobs objetivo (Grupo 1: Gorro, Grupo 2: Moño, Grupo 3: Reno)
# (mob_key, entity_filename, accessory_type, preferred_bone)
# ==============================================================================
TARGET_MOBS: List[Tuple[str, str, str, Optional[str]]] = [
    # Grupo 1 — Gorro de Santa 3D (20 mobs)
    ("zombie", "zombie.entity.json", "santa_hat", "head"),
    ("husk", "husk.entity.json", "santa_hat", "head"),
    ("drowned", "drowned.entity.json", "santa_hat", "head"),
    ("zombie_villager_v2", "zombie_villager_v2.entity.json", "santa_hat", "head"),
    ("skeleton", "skeleton.entity.json", "santa_hat", "head"),
    ("stray", "stray.entity.json", "santa_hat", "head"),
    ("wither_skeleton", "wither_skeleton.entity.json", "santa_hat", "head"),
    ("bogged", "bogged.entity.json", "santa_hat", "head"),
    ("villager_v2", "villager_v2.entity.json", "santa_hat", "head"),
    ("pillager", "pillager.entity.json", "santa_hat", "head"),
    ("vindicator", "vindicator.entity.json", "santa_hat", "head"),
    ("evoker", "evocation_illager.entity.json", "santa_hat", "head"),
    ("piglin", "piglin.entity.json", "santa_hat", "head"),
    ("piglin_brute", "piglin_brute.entity.json", "santa_hat", "head"),
    ("zombie_pigman", "zombie_pigman.entity.json", "santa_hat", "head"),
    ("enderman", "enderman.entity.json", "santa_hat", "head"),
    ("iron_golem", "iron_golem.entity.json", "santa_hat", "head"),
    ("snow_golem", "snow_golem.entity.json", "santa_hat", "head"),
    ("chicken", "chicken.entity.json", "santa_hat", "head"),
    ("bee", "bee.entity.json", "santa_hat", "body"),
    # Grupo 2 — Moño de Regalo 3D (3 mobs)
    ("creeper", "creeper.entity.json", "gift_bow", "head"),
    ("ghast", "ghast.entity.json", "gift_bow", "body"),
    ("slime", "slime.entity.json", "gift_bow", "cube"),
    # Grupo 3 — Cuernos de Reno + Nariz Roja 3D (11 mobs)
    ("wolf", "wolf.entity.json", "reindeer", "head"),
    ("cow", "cow.entity.json", "reindeer", "head"),
    ("mooshroom", "mooshroom.entity.json", "reindeer", "head"),
    ("pig", "pig.entity.json", "reindeer", "head"),
    ("sheep", "sheep.entity.json", "reindeer", "head"),
    ("fox", "fox.entity.json", "reindeer", "head"),
    ("cat", "cat.entity.json", "reindeer", "head"),
    ("panda", "panda.entity.json", "reindeer", "head"),
    ("polar_bear", "polar_bear.entity.json", "reindeer", "head"),
    ("horse", "horse_v3.entity.json", "reindeer", "Head"),
    ("llama", "llama.entity.json", "reindeer", "head"),
]

# ==============================================================================
# Utilidades JSONC (comentarios // /* */ y comas finales en bedrock-samples)
# ==============================================================================
def load_jsonc(path: Path) -> Any:
    txt = path.read_text(encoding="utf-8-sig")
    out: List[str] = []
    in_str = False
    esc = False
    i = 0
    n = len(txt)
    while i < n:
        c = txt[i]
        if in_str:
            out.append(c)
            if esc:
                esc = False
            elif c == "\\":
                esc = True
            elif c == '"':
                in_str = False
            i += 1
        else:
            if c == '"':
                in_str = True
                out.append(c)
                i += 1
            elif c == "/" and i + 1 < n and txt[i + 1] == "/":
                while i < n and txt[i] != "\n":
                    i += 1
            elif c == "/" and i + 1 < n and txt[i + 1] == "*":
                i += 2
                while i + 1 < n and not (txt[i] == "*" and txt[i + 1] == "/"):
                    i += 1
                i += 2
            else:
                out.append(c)
                i += 1
    cleaned = re.sub(r",\s*([}\]])", r"\1", "".join(out))
    return json.loads(cleaned)


def r2(val: float) -> float:
    return round(float(val), 3)


def face_uv(tile_col: int, tile_row: int, inset: int = 1) -> Dict[str, Any]:
    """Per-face UV mapping into a 16x16 tile of the 64x64 atlas (strictly inside [0..64])."""
    u = tile_col * 16 + inset
    v = tile_row * 16 + inset
    s = 16 - 2 * inset
    face = {"uv": [u, v], "uv_size": [s, s]}
    return {
        "north": dict(face),
        "south": dict(face),
        "east": dict(face),
        "west": dict(face),
        "up": dict(face),
        "down": dict(face),
    }


# Atlas tile coordinates (col, row)
UV_WHITE_FUR = (0, 0)
UV_RED_HAT = (1, 0)
UV_RED_DARK = (2, 0)
UV_POMPOM = (3, 0)

UV_RIBBON = (0, 1)
UV_BOW_LOOP = (1, 1)
UV_GOLD_KNOT = (2, 1)

UV_ANTLER_BASE = (0, 2)
UV_ANTLER_TIP = (1, 2)
UV_RUDOLPH_NOSE = (2, 2)
UV_GOLD_BELL = (3, 2)


# ==============================================================================
# 1. Generación del Atlas Pixel-Art 64x64 (`mob_christmas_accessories.png`)
# ==============================================================================
def generate_atlas(path: Path) -> None:
    img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    px = img.load()

    def fill_tile(col: int, row: int, fn) -> None:
        ox, oy = col * 16, row * 16
        for y in range(16):
            for x in range(16):
                px[ox + x, oy + y] = fn(x, y)

    # (0,0) Banda blanca esponjosa
    def white_fur(x: int, y: int):
        h = (x * 7 + y * 13 + (x ^ y) * 3) % 11
        if y == 0 or y == 15:
            return (222, 230, 240, 255)
        if h in (0, 1):
            return (255, 255, 255, 255)
        if h in (2, 3):
            return (232, 238, 246, 255)
        return (246, 248, 252, 255)

    # (1,0) Copa roja terciopelo
    def red_hat(x: int, y: int):
        stripe = (x + y // 4) % 4
        if y in (0, 1):
            return (238, 56, 62, 255)
        if y in (14, 15):
            return (168, 20, 28, 255)
        if stripe == 0:
            return (226, 38, 46, 255)
        if stripe == 2:
            return (196, 26, 34, 255)
        return (214, 32, 40, 255)

    # (2,0) Copa roja sombreada
    def red_dark(x: int, y: int):
        h = (x * 5 + y * 9) % 7
        if h == 0:
            return (204, 30, 38, 255)
        if h == 1:
            return (156, 18, 26, 255)
        return (180, 22, 30, 255)

    # (3,0) Pompón blanco brillante
    def pompom(x: int, y: int):
        d = abs(x - 7.5) + abs(y - 7.5)
        if d > 11:
            return (216, 226, 238, 255)
        if d < 5:
            return (255, 255, 255, 255)
        return (242, 246, 252, 255)

    # (0,1) Cinta roja con bordes dorados
    def ribbon(x: int, y: int):
        if x in (1, 2, 13, 14) or y in (1, 2, 13, 14):
            return (248, 204, 52, 255)
        if (x + y) % 5 == 0:
            return (238, 54, 60, 255)
        return (210, 28, 36, 255)

    # (1,1) Lazo de moño rojo/dorado
    def bow_loop(x: int, y: int):
        if y in (1, 2, 13, 14):
            return (252, 212, 64, 255)
        if y in (3, 12):
            return (186, 22, 30, 255)
        if x in (6, 7, 8, 9) and y in (6, 7, 8):
            return (244, 72, 76, 255)
        return (220, 32, 40, 255)

    # (2,1) Nudo dorado brillante
    def gold_knot(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (188, 134, 18, 255)
        if x in (4, 5, 6) and y in (4, 5, 6):
            return (255, 246, 168, 255)
        if (x + y) % 3 == 0:
            return (252, 214, 66, 255)
        return (232, 180, 36, 255)

    # (0,2) Asta de reno marrón base
    def antler_base(x: int, y: int):
        grain = (x * 3 + y * 7) % 9
        if x in (0, 15):
            return (86, 52, 28, 255)
        if grain in (0, 1):
            return (138, 92, 54, 255)
        if grain == 2:
            return (98, 60, 34, 255)
        return (118, 76, 44, 255)

    # (1,2) Punta de asta marrón clara
    def antler_tip(x: int, y: int):
        grain = (x * 5 + y * 3) % 7
        if grain == 0:
            return (176, 132, 88, 255)
        if grain == 1:
            return (132, 90, 54, 255)
        return (156, 112, 70, 255)

    # (2,2) Nariz roja brillante de Rodolfo
    def rudolph_nose(x: int, y: int):
        if x in (0, 15) or y in (0, 15):
            return (168, 14, 20, 255)
        if x in (4, 5, 6) and y in (4, 5, 6):
            return (255, 196, 196, 255)
        if x in (3, 4, 5, 6, 7) and y in (3, 4, 5, 6, 7):
            return (252, 82, 86, 255)
        return (234, 24, 30, 255)

    # (3,2) Cascabel dorado
    def gold_bell(x: int, y: int):
        if y in (8, 9) and 4 <= x <= 11:
            return (96, 62, 10, 255)
        if x in (4, 5) and y in (4, 5):
            return (255, 248, 180, 255)
        return (244, 196, 44, 255)

    fill_tile(*UV_WHITE_FUR, white_fur)
    fill_tile(*UV_RED_HAT, red_hat)
    fill_tile(*UV_RED_DARK, red_dark)
    fill_tile(*UV_POMPOM, pompom)
    fill_tile(*UV_RIBBON, ribbon)
    fill_tile(*UV_BOW_LOOP, bow_loop)
    fill_tile(*UV_GOLD_KNOT, gold_knot)
    fill_tile(*UV_ANTLER_BASE, antler_base)
    fill_tile(*UV_ANTLER_TIP, antler_tip)
    fill_tile(*UV_RUDOLPH_NOSE, rudolph_nose)
    fill_tile(*UV_GOLD_BELL, gold_bell)

    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, format="PNG", optimize=True)


# ==============================================================================
# 2. Indexación de geometrías vanilla en bedrock-samples (1.8.0 y 1.12.0+)
# ==============================================================================
def build_geometry_index() -> Dict[str, Dict[str, Any]]:
    geo_index: Dict[str, Dict[str, Any]] = {}
    mod_dir = SAMPLES_RP / "models" / "entity"
    for gp in sorted(mod_dir.glob("*.json")):
        try:
            data = load_jsonc(gp)
        except Exception:
            continue
        if "minecraft:geometry" in data:
            for g in data["minecraft:geometry"]:
                ident = g.get("description", {}).get("identifier")
                if ident:
                    geo_index[ident] = g
        else:
            for k, v in data.items():
                if k.startswith("geometry.") and isinstance(v, dict):
                    geo_index[k.split(":")[0]] = v

    mobs_json = SAMPLES_RP / "models" / "mobs.json"
    if mobs_json.exists():
        mdata = load_jsonc(mobs_json)
        for k, v in mdata.items():
            if k.startswith("geometry.") and isinstance(v, dict):
                base = k.split(":")[0]
                if base not in geo_index:
                    geo_index[base] = v
    return geo_index


def get_primary_cranium_and_snout(
    mob_key: str, bone: Dict[str, Any], all_bones: Dict[str, Dict[str, Any]]
) -> Tuple[Tuple[float, float, float, float, float, float], Tuple[float, float, float]]:
    """
    Devuelve:
      cranium_bbox = (minx, miny, minz, maxx, maxy, maxz) del cubo principal del cráneo
      snout_tip = (sx, sy, sz) centro frontal del hocico/cara para la nariz roja
    """
    cubes = bone.get("cubes", [])
    if not cubes:
        raise ValueError(f"{mob_key}: el hueso '{bone.get('name')}' no tiene cubos")

    # Cubo principal = mayor volumen (evita orejas, antenas, cuernos o narices)
    def cube_vol(c: Dict[str, Any]) -> float:
        sz = c["size"]
        return abs(sz[0] * sz[1] * sz[2])

    main_cube = max(cubes, key=cube_vol)
    inf = float(main_cube.get("inflate", 0.0) or 0.0)
    ox, oy, oz = [float(v) for v in main_cube["origin"]]
    sx, sy, sz = [float(v) for v in main_cube["size"]]
    minx, maxx = ox - inf, ox + sx + inf
    miny, maxy = oy - inf, oy + sy + inf
    minz, maxz = oz - inf, oz + sz + inf

    # Ajuste especial de Slime: la capa exterior gelatinosa sobresale 1 unidad sobre `cube`
    if mob_key == "slime":
        minx, maxx = -4.0, 4.0
        miny, maxy = 0.0, 8.0
        minz, maxz = -4.0, 4.0

    # Ajuste especial de Bee: el gorro va sobre la mitad frontal del cuerpo (evitando aguijón)
    if mob_key == "bee":
        maxz = minz + 6.5

    # Calcular punta del hocico (cubo más adelantado en -Z dentro de head o Muzzle en horse)
    snout_candidates = list(cubes)
    if mob_key == "horse" and "Muzzle" in all_bones:
        snout_candidates.extend(all_bones["Muzzle"].get("cubes", []))

    front_cube = min(
        snout_candidates,
        key=lambda c: float(c["origin"][2]) - float(c.get("inflate", 0.0) or 0.0),
    )
    finf = float(front_cube.get("inflate", 0.0) or 0.0)
    fox, foy, foz = [float(v) for v in front_cube["origin"]]
    fsx, fsy, fsz = [float(v) for v in front_cube["size"]]
    snout_x = fox + fsx * 0.5
    snout_y = foy + fsy * 0.55
    snout_z = foz - finf

    # En ovejas sin cubo de hocico separado, la nariz va en la parte inferior frontal de la cara
    if front_cube is main_cube:
        snout_y = miny + (maxy - miny) * 0.38

    return (minx, miny, minz, maxx, maxy, maxz), (snout_x, snout_y, snout_z)


# ==============================================================================
# 3. Constructores geométricos 3D proporcionales al cráneo real
# ==============================================================================
def build_santa_hat_cubes(bbox: Tuple[float, float, float, float, float, float]) -> List[Dict[str, Any]]:
    minx, miny, minz, maxx, maxy, maxz = bbox
    w = maxx - minx
    d = maxz - minz
    cx = (minx + maxx) * 0.5
    cz = (minz + maxz) * 0.5
    top_y = maxy

    # Escala proporcional basada en cabeza estándar de 8x8
    s = max(0.45, min(1.35, min(w, d) / 8.0))

    brim_w = w + 1.4 * s
    brim_d = d + 1.4 * s
    brim_h = 2.0 * s
    # Banda blanca ligeramente abrazando el borde superior (-0.35*s) para cero huecos
    y0 = top_y - 0.35 * s

    lvl1_w = w * 0.88
    lvl1_d = d * 0.88
    lvl1_h = 2.4 * s
    y1 = y0 + brim_h

    lvl2_w = w * 0.64
    lvl2_d = d * 0.64
    lvl2_h = 2.2 * s
    y2 = y1 + lvl1_h - 0.2 * s

    lvl3_w = w * 0.40
    lvl3_d = d * 0.40
    lvl3_h = 1.9 * s
    y3 = y2 + lvl2_h - 0.2 * s

    tip_w = w * 0.28
    tip_d = d * 0.28
    tip_h = 1.6 * s
    y4 = y3 + lvl3_h - 0.4 * s

    pom_s = max(1.3, 2.2 * s)

    return [
        # 1. Banda blanca esponjosa sobresaliente
        {
            "origin": [r2(cx - brim_w / 2), r2(y0), r2(cz - brim_d / 2)],
            "size": [r2(brim_w), r2(brim_h), r2(brim_d)],
            "uv": face_uv(*UV_WHITE_FUR),
        },
        # 2. Nivel 1 de copa roja
        {
            "origin": [r2(cx - lvl1_w / 2), r2(y1), r2(cz - lvl1_d / 2 + 0.2 * s)],
            "size": [r2(lvl1_w), r2(lvl1_h), r2(lvl1_d)],
            "uv": face_uv(*UV_RED_HAT),
        },
        # 3. Nivel 2 de copa roja inclinada hacia atrás/lado
        {
            "origin": [r2(cx - lvl2_w / 2 + 0.5 * s), r2(y2), r2(cz - lvl2_d / 2 + 0.8 * s)],
            "size": [r2(lvl2_w), r2(lvl2_h), r2(lvl2_d)],
            "pivot": [r2(cx), r2(y2), r2(cz)],
            "rotation": [-10, 0, 8],
            "uv": face_uv(*UV_RED_HAT),
        },
        # 4. Nivel 3 de copa roja más inclinada
        {
            "origin": [r2(cx - lvl3_w / 2 + 1.2 * s), r2(y3), r2(cz - lvl3_d / 2 + 1.6 * s)],
            "size": [r2(lvl3_w), r2(lvl3_h), r2(lvl3_d)],
            "pivot": [r2(cx + 0.8 * s), r2(y3), r2(cz + 1.2 * s)],
            "rotation": [-22, 0, 16],
            "uv": face_uv(*UV_RED_DARK),
        },
        # 5. Punta caída hacia atrás-derecha
        {
            "origin": [r2(cx + 1.3 * s), r2(y4 - 0.3 * s), r2(cz + 1.8 * s)],
            "size": [r2(tip_w), r2(tip_h), r2(tip_d)],
            "pivot": [r2(cx + 1.6 * s), r2(y4), r2(cz + 2.0 * s)],
            "rotation": [-34, 0, 24],
            "uv": face_uv(*UV_RED_DARK),
        },
        # 6. Pompón blanco 3D colgando
        {
            "origin": [
                r2(cx + 1.8 * s),
                r2(y4 - 0.6 * s),
                r2(cz + 2.4 * s),
            ],
            "size": [r2(pom_s), r2(pom_s), r2(pom_s)],
            "uv": face_uv(*UV_POMPOM),
        },
    ]


def build_gift_bow_cubes(bbox: Tuple[float, float, float, float, float, float]) -> List[Dict[str, Any]]:
    minx, miny, minz, maxx, maxy, maxz = bbox
    w = maxx - minx
    d = maxz - minz
    cx = (minx + maxx) * 0.5
    cz = (minz + maxz) * 0.5
    top_y = maxy

    # Escala proporcional (funciona desde Slime/Creeper 8x8 hasta Ghast 72x72)
    s = w / 8.0
    band_w = 2.0 * s
    band_h = 0.7 * s
    knot_s = 2.4 * s
    loop_w = 4.2 * s
    loop_h = 2.6 * s
    loop_d = 2.2 * s
    tail_w = 1.6 * s
    tail_h = 0.6 * s
    tail_d = 3.2 * s

    y0 = top_y - 0.1 * s

    return [
        # Banda superior en cruz (eje X)
        {
            "origin": [r2(minx - 0.2 * s), r2(y0), r2(cz - band_w / 2)],
            "size": [r2(w + 0.4 * s), r2(band_h), r2(band_w)],
            "uv": face_uv(*UV_RIBBON),
        },
        # Banda superior en cruz (eje Z)
        {
            "origin": [r2(cx - band_w / 2), r2(y0), r2(minz - 0.2 * s)],
            "size": [r2(band_w), r2(band_h), r2(d + 0.4 * s)],
            "uv": face_uv(*UV_RIBBON),
        },
        # Nudo central dorado
        {
            "origin": [r2(cx - knot_s / 2), r2(y0 + band_h * 0.5), r2(cz - knot_s / 2)],
            "size": [r2(knot_s), r2(knot_s), r2(knot_s)],
            "uv": face_uv(*UV_GOLD_KNOT),
        },
        # Lazo izquierdo inclinado en V
        {
            "origin": [r2(cx - loop_w - 0.4 * s), r2(y0 + band_h), r2(cz - loop_d / 2)],
            "size": [r2(loop_w), r2(loop_h), r2(loop_d)],
            "pivot": [r2(cx - 0.5 * s), r2(y0 + band_h), r2(cz)],
            "rotation": [0, 0, -24],
            "uv": face_uv(*UV_BOW_LOOP),
        },
        # Lazo derecho inclinado en V
        {
            "origin": [r2(cx + 0.4 * s), r2(y0 + band_h), r2(cz - loop_d / 2)],
            "size": [r2(loop_w), r2(loop_h), r2(loop_d)],
            "pivot": [r2(cx + 0.5 * s), r2(y0 + band_h), r2(cz)],
            "rotation": [0, 0, 24],
            "uv": face_uv(*UV_BOW_LOOP),
        },
        # Cola frontal-izquierda de cinta
        {
            "origin": [r2(cx - 2.6 * s), r2(y0 + band_h * 0.7), r2(cz - tail_d - 0.2 * s)],
            "size": [r2(tail_w), r2(tail_h), r2(tail_d)],
            "pivot": [r2(cx), r2(y0 + band_h), r2(cz)],
            "rotation": [8, 20, 0],
            "uv": face_uv(*UV_RIBBON),
        },
        # Cola frontal-derecha de cinta
        {
            "origin": [r2(cx + 1.0 * s), r2(y0 + band_h * 0.7), r2(cz - tail_d - 0.2 * s)],
            "size": [r2(tail_w), r2(tail_h), r2(tail_d)],
            "pivot": [r2(cx), r2(y0 + band_h), r2(cz)],
            "rotation": [8, -20, 0],
            "uv": face_uv(*UV_RIBBON),
        },
    ]


def build_reindeer_cubes(
    bbox: Tuple[float, float, float, float, float, float],
    snout_tip: Tuple[float, float, float],
) -> List[Dict[str, Any]]:
    minx, miny, minz, maxx, maxy, maxz = bbox
    w = maxx - minx
    d = maxz - minz
    cx = (minx + maxx) * 0.5
    cz = (minz + maxz) * 0.5
    top_y = maxy

    # Escala proporcional al ancho del cráneo
    s = max(0.55, min(1.35, w / 8.0))
    antler_x_off = max(1.2, w * 0.28)
    antler_z = cz - d * 0.05
    base_y = top_y - 0.4 * s

    t = max(0.75, 1.15 * s)  # grosor de asta
    main_h = 4.6 * s
    tine1_h = 2.4 * s
    tine2_h = 2.0 * s

    cubes: List[Dict[str, Any]] = []
    # Asta izquierda (-1) y derecha (+1)
    for side in (-1, 1):
        ax = cx + side * antler_x_off
        # Tronco principal inclinado hacia afuera
        cubes.append(
            {
                "origin": [r2(ax - t / 2), r2(base_y), r2(antler_z - t / 2)],
                "size": [r2(t), r2(main_h), r2(t)],
                "pivot": [r2(ax), r2(base_y), r2(antler_z)],
                "rotation": [-12, 0, side * 22],
                "uv": face_uv(*UV_ANTLER_BASE),
            }
        )
        # Ramificación superior exterior
        bx = ax + side * (1.25 * s)
        by = base_y + 2.4 * s
        cubes.append(
            {
                "origin": [r2(bx - t * 0.42), r2(by), r2(antler_z - t * 0.42)],
                "size": [r2(t * 0.85), r2(tine1_h), r2(t * 0.85)],
                "pivot": [r2(bx), r2(by), r2(antler_z)],
                "rotation": [-18, 0, side * 46],
                "uv": face_uv(*UV_ANTLER_TIP),
            }
        )
        # Ramificación frontal interior
        fx = ax + side * (0.7 * s)
        fy = base_y + 2.0 * s
        cubes.append(
            {
                "origin": [r2(fx - t * 0.4), r2(fy), r2(antler_z - t * 0.4 - 0.6 * s)],
                "size": [r2(t * 0.8), r2(tine2_h), r2(t * 0.8)],
                "pivot": [r2(fx), r2(fy), r2(antler_z)],
                "rotation": [32, 0, side * 12],
                "uv": face_uv(*UV_ANTLER_TIP),
            }
        )

    # Nariz roja brillante de Rodolfo sobresaliendo del hocico (-Z)
    sx, sy, sz = snout_tip
    nose_s = max(1.1, min(2.4, 1.8 * s))
    cubes.append(
        {
            "origin": [
                r2(sx - nose_s / 2),
                r2(sy - nose_s / 2),
                r2(sz - nose_s * 0.72),
            ],
            "size": [r2(nose_s), r2(nose_s), r2(nose_s)],
            "uv": face_uv(*UV_RUDOLPH_NOSE),
        }
    )

    # Pequeño cascabel dorado bajo el cuello/mentón frontal
    bell_s = max(1.0, 1.45 * s)
    cubes.append(
        {
            "origin": [
                r2(cx - bell_s / 2),
                r2(miny - bell_s * 0.65),
                r2(minz + 0.3 * s),
            ],
            "size": [r2(bell_s), r2(bell_s), r2(bell_s)],
            "uv": face_uv(*UV_GOLD_BELL),
        }
    )

    return cubes


# ==============================================================================
# 4. Construcción de huesos (replicando cadena de padres vanilla)
# ==============================================================================
def build_overlay_bones(
    all_bones: Dict[str, Dict[str, Any]], target_bone_name: str, cubes: List[Dict[str, Any]]
) -> List[Dict[str, Any]]:
    chain: List[Dict[str, Any]] = []
    cur = target_bone_name
    seen = set()
    while cur and cur in all_bones and cur not in seen:
        seen.add(cur)
        chain.append(all_bones[cur])
        cur = all_bones[cur].get("parent")
    chain.reverse()

    out_bones: List[Dict[str, Any]] = []
    for b in chain:
        entry: Dict[str, Any] = {"name": b["name"]}
        if "parent" in b and b["parent"] in seen:
            entry["parent"] = b["parent"]
        if "pivot" in b and b["pivot"] is not None:
            entry["pivot"] = [r2(v) for v in b["pivot"]]
        else:
            entry["pivot"] = [0, 0, 0]
        if "rotation" in b and b["rotation"] is not None:
            entry["rotation"] = [r2(v) for v in b["rotation"]]
        if b["name"] == target_bone_name:
            entry["cubes"] = cubes
        out_bones.append(entry)
    return out_bones


# ==============================================================================
# 5. Render Controller compartido + Parcheo de .entity.json
# ==============================================================================
def write_render_controller(path: Path) -> None:
    rc = {
        "format_version": "1.8.0",
        "render_controllers": {
            "controller.render.fcx_xmas_3d": {
                "geometry": "Geometry.fcx_xmas_3d",
                "materials": [{"*": "Material.fcx_xmas_3d"}],
                "textures": ["Texture.fcx_xmas_3d"],
            }
        },
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(rc, indent=2) + "\n", encoding="utf-8")


def patch_entity_json(
    src_path: Path, dst_path: Path, geo_id: str, has_baby: bool
) -> None:
    data = load_jsonc(src_path)
    desc = data.get("minecraft:client_entity", {}).get("description")
    if not isinstance(desc, dict):
        raise ValueError(f"{src_path.name}: estructura minecraft:client_entity.description inválida")

    desc.setdefault("materials", {})["fcx_xmas_3d"] = "entity_alphatest"
    desc.setdefault("textures", {})["fcx_xmas_3d"] = ATLAS_REL_PATH
    desc.setdefault("geometry", {})["fcx_xmas_3d"] = geo_id

    rcs = desc.setdefault("render_controllers", [])
    cond = "!query.is_invisible && !query.is_baby" if has_baby else "!query.is_invisible"
    # Evitar duplicados si se re-ejecuta
    rcs = [
        item
        for item in rcs
        if not (isinstance(item, dict) and "controller.render.fcx_xmas_3d" in item)
        and item != "controller.render.fcx_xmas_3d"
    ]
    rcs.append({"controller.render.fcx_xmas_3d": cond})
    desc["render_controllers"] = rcs

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    dst_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


# ==============================================================================
# Main
# ==============================================================================
def main() -> int:
    if not SAMPLES_RP.exists():
        print(
            f"ERROR: No existe {SAMPLES_RP}. Clona Mojang/bedrock-samples en .tmp/bedrock-samples primero.",
            file=sys.stderr,
        )
        return 1

    generate_atlas(ATLAS_FILE)
    write_render_controller(RC_FILE)
    geo_index = build_geometry_index()

    geometries_out: List[Dict[str, Any]] = []
    processed: List[Tuple[str, str, str, str, int]] = []
    skipped: List[Tuple[str, str]] = []

    for mob_key, entity_filename, accessory_type, preferred_bone in TARGET_MOBS:
        src_entity = SAMPLES_RP / "entity" / entity_filename
        if not src_entity.exists():
            skipped.append((mob_key, f"Falta {entity_filename} en bedrock-samples"))
            continue

        ent_data = load_jsonc(src_entity)
        desc = ent_data.get("minecraft:client_entity", {}).get("description", {})
        geos = desc.get("geometry", {})
        has_baby = "baby" in geos

        gid = geos.get("default")
        if gid not in geo_index and "sheared" in geos and geos["sheared"] in geo_index:
            gid = geos["sheared"]
        if not gid or gid not in geo_index:
            skipped.append((mob_key, f"Geometría base '{gid}' no encontrada"))
            continue

        gobj = geo_index[gid]
        all_bones = {b["name"]: b for b in gobj.get("bones", []) if "name" in b}

        target_bone_name = None
        for cand in [preferred_bone, "head", "Head", "body", "cube"]:
            if cand and cand in all_bones and all_bones[cand].get("cubes"):
                target_bone_name = cand
                break
        if not target_bone_name:
            skipped.append((mob_key, f"Sin hueso de cabeza válido en {gid}"))
            continue

        cranium_bbox, snout_tip = get_primary_cranium_and_snout(
            mob_key, all_bones[target_bone_name], all_bones
        )

        if accessory_type == "santa_hat":
            cubes = build_santa_hat_cubes(cranium_bbox)
        elif accessory_type == "gift_bow":
            cubes = build_gift_bow_cubes(cranium_bbox)
        elif accessory_type == "reindeer":
            cubes = build_reindeer_cubes(cranium_bbox, snout_tip)
        else:
            skipped.append((mob_key, f"Tipo desconocido: {accessory_type}"))
            continue

        overlay_bones = build_overlay_bones(all_bones, target_bone_name, cubes)
        overlay_geo_id = f"geometry.fcx_xmas_3d_{mob_key}"

        vis_w = max(32, int(math.ceil((cranium_bbox[3] - cranium_bbox[0]) * 2.5)))
        vis_h = max(48, int(math.ceil((cranium_bbox[4] + 16) * 1.4)))

        geometries_out.append(
            {
                "description": {
                    "identifier": overlay_geo_id,
                    "texture_width": 64,
                    "texture_height": 64,
                    "visible_bounds_width": round(vis_w / 16.0, 2),
                    "visible_bounds_height": round(vis_h / 16.0, 2),
                    "visible_bounds_offset": [0, round(vis_h / 32.0, 2), 0],
                },
                "bones": overlay_bones,
            }
        )

        patch_entity_json(
            src_entity,
            ENT_OUT_DIR / entity_filename,
            overlay_geo_id,
            has_baby,
        )
        processed.append((mob_key, entity_filename, accessory_type, target_bone_name, len(cubes)))

    geo_bundle = {
        "format_version": "1.12.0",
        "minecraft:geometry": geometries_out,
    }
    GEO_FILE.parent.mkdir(parents=True, exist_ok=True)
    GEO_FILE.write_text(json.dumps(geo_bundle, indent=2) + "\n", encoding="utf-8")

    print(f"Atlas generado: {ATLAS_FILE.relative_to(REPO_ROOT)}")
    print(f"Render controller generado: {RC_FILE.relative_to(REPO_ROOT)}")
    print(f"Geometría 3D generada: {GEO_FILE.relative_to(REPO_ROOT)} ({len(geometries_out)} modelos)")
    print(f"Entidades parcheadas: {len(processed)} / {len(TARGET_MOBS)}")
    for mob_key, ef, acc, bname, n_cubes in processed:
        print(f"  + {mob_key:18s} | {ef:30s} | {acc:9s} | bone={bname:4s} | cubes={n_cubes}")
    if skipped:
        print(f"Omitidos ({len(skipped)}):")
        for mob_key, reason in skipped:
            print(f"  - {mob_key}: {reason}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
