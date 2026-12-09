#!/usr/bin/env python3
"""
Generador reproducible (Fase 6C) de accesorios 3D reales sobre ~58 mobs vanilla
de Minecraft Bedrock Edition (BDS 1.26.x, cero toggles experimentales).

- Atlas 128x128 con calidad pixel-art Fase 6A-Polish:
    textures/entity/fcx/mob_christmas_accessories.png
- Render controllers compatibles con 1.8.0, 1.10.0 y 1.26.0 (string plano en
  entity.json + part_visibility Molang dentro del render controller):
    render_controllers/fcx_mob_christmas_3d.render_controllers.json
- Geometrías 1.12.0 acopladas a la cadena exacta de huesos vanilla con holgura
  real (+0.40 unidades) para evitar clipping/z-fighting:
    models/entity/fcx_mobs_christmas_3d.geo.json
- Renderizador 3D isométrico (Pillow puro) que combina la geometría y textura
  vanilla del mob + nuestro accesorio 3D en docs/christmas_mobs_3d_render.png.
"""

import glob
import json
import math
import os
import re
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAMPLES_RP = os.path.join(ROOT, ".tmp", "bedrock-samples", "resource_pack")
SAMPLES_ENTITIES = os.path.join(SAMPLES_RP, "entity")
SAMPLES_MODELS = os.path.join(SAMPLES_RP, "models", "entity")
SAMPLES_TEXTURES = os.path.join(SAMPLES_RP, "textures")

RP_DIR = os.path.join(ROOT, "resource_packs", "christmas_event_rp")
RP_ENTITIES = os.path.join(RP_DIR, "entity")
RP_MODELS = os.path.join(RP_DIR, "models", "entity")
RP_RCS = os.path.join(RP_DIR, "render_controllers")
RP_FCX_TEX = os.path.join(RP_DIR, "textures", "entity", "fcx")
DOCS_DIR = os.path.join(ROOT, "docs")

for d in (RP_ENTITIES, RP_MODELS, RP_RCS, RP_FCX_TEX, DOCS_DIR):
    os.makedirs(d, exist_ok=True)

CUSTOM_ENTITY_FILES = {
    "fcx_christmas_gift.entity.json",
    "fcx_santa_npc.entity.json",
    "fcx_frost_golem_boss.entity.json",
    "fcx_krampus_boss.entity.json",
    "fcx_snow_colossus_boss.entity.json",
    "fcx_firework_prop.entity.json",
    "fcx_pinata_estrella.entity.json",
}


# =========================================================================
# CONFIGURACIÓN DE MOBS (~58 MOBS CON 3D REAL VERIFICADO)
# (mob_key, entity_filename, accessory_type, target_bone_override, hide_if_baby)
# =========================================================================

MOB_SPECS = [
    # --- Grupo 1: Gorro de Santa 3D (Humanoides, Jefes, Aves, Artrópodos, Acuáticos) ---
    ("zombie", "zombie.entity.json", "santa_hat", "head", True),
    ("husk", "husk.entity.json", "santa_hat", "head", True),
    ("drowned", "drowned.entity.json", "santa_hat", "head", True),
    ("zombie_villager_v2", "zombie_villager_v2.entity.json", "santa_hat", "head", True),
    ("skeleton", "skeleton.entity.json", "santa_hat", "head", False),
    ("stray", "stray.entity.json", "santa_hat", "head", False),
    ("wither_skeleton", "wither_skeleton.entity.json", "santa_hat", "head", False),
    ("bogged", "bogged.entity.json", "santa_hat", "head", False),
    ("villager_v2", "villager_v2.entity.json", "santa_hat", "head", True),
    ("pillager", "pillager.entity.json", "santa_hat", "head", False),
    ("vindicator", "vindicator.entity.json", "santa_hat", "head", False),
    ("evocation_illager", "evocation_illager.entity.json", "santa_hat", "head", False),
    ("witch", "witch.entity.json", "witch_festive", "hat", False),
    ("piglin", "piglin.entity.json", "santa_hat", "head", True),
    ("piglin_brute", "piglin_brute.entity.json", "santa_hat", "head", False),
    ("zombie_pigman", "zombie_pigman.entity.json", "santa_hat", "head", True),
    ("enderman", "enderman.entity.json", "santa_hat", "head", False),
    ("iron_golem", "iron_golem.entity.json", "santa_hat", "head", False),
    ("snow_golem", "snow_golem.entity.json", "santa_hat", "head", False),
    ("chicken", "chicken.entity.json", "santa_hat", "head", True),
    ("bee", "bee.entity.json", "santa_hat", "body", True),
    ("warden", "warden.entity.json", "santa_hat", "head", False),
    ("wither", "wither.entity.json", "santa_hat", "head1", False),
    ("allay", "allay.entity.json", "santa_hat", "look_at", False),
    ("breeze", "breeze.entity.json", "santa_hat", "head", False),
    ("vex", "vex.entity.json", "santa_hat", "head", False),
    ("parrot", "parrot.entity.json", "santa_hat", "head", False),
    ("axolotl", "axolotl.entity.json", "santa_hat", "head", True),
    ("frog", "frog.entity.json", "santa_hat", "head", False),
    ("turtle", "turtle.entity.json", "santa_hat", "head", True),
    ("dolphin", "dolphin.entity.json", "santa_hat", "head", True),
    ("spider", "spider.entity.json", "santa_hat", "head", False),
    ("cave_spider", "cave_spider.entity.json", "santa_hat", "head", False),
    ("phantom", "phantom.entity.json", "santa_hat", "head", False),
    ("ravager", "ravager.entity.json", "santa_hat", "head", False),
    ("strider", "strider.entity.json", "santa_hat", "body", True),

    # --- Grupo 2: Moño de Regalo 3D Volumétrico ---
    ("creeper", "creeper.entity.json", "gift_bow", "head", False),
    ("ghast", "ghast.entity.json", "gift_bow", "body", False),
    ("slime", "slime.entity.json", "gift_bow", "cube", False),
    ("magma_cube", "magma_cube.entity.json", "gift_bow", "bodyCube_0", False),
    ("shulker", "shulker.entity.json", "gift_bow", "lid", False),

    # --- Grupo 3: Cuernos de Reno 3D + Nariz Roja de Rodolfo ---
    ("rabbit", "rabbit.entity.json", "reindeer", "head", True),
    ("wolf", "wolf.entity.json", "reindeer", "head", True),
    ("cow", "cow.entity.json", "reindeer", "head", True),
    ("mooshroom", "mooshroom.entity.json", "reindeer", "head", True),
    ("pig", "pig.entity.json", "reindeer", "head", True),
    ("sheep", "sheep.entity.json", "reindeer", "head", True),
    ("fox", "fox.entity.json", "reindeer", "head", True),
    ("cat", "cat.entity.json", "reindeer", "head", True),
    ("ocelot", "ocelot.entity.json", "reindeer", "head", True),
    ("panda", "panda.entity.json", "reindeer", "head", True),
    ("polar_bear", "polar_bear.entity.json", "reindeer", "head", True),
    ("horse_v3", "horse_v3.entity.json", "reindeer", "Head", True),
    ("donkey_v3", "donkey_v3.entity.json", "reindeer", "Head", True),
    ("mule_v3", "mule_v3.entity.json", "reindeer", "Head", True),
    ("llama", "llama.entity.json", "reindeer", "head", True),
    ("camel", "camel.entity.json", "reindeer", "head", True),
    ("goat", "goat.entity.json", "reindeer", "head", True),
    ("sniffer", "sniffer.entity.json", "reindeer", "head", True),
    ("armadillo", "armadillo.entity.json", "reindeer", "head", True),
    ("hoglin", "hoglin.entity.json", "reindeer", "head", True),
    ("zoglin", "zoglin.entity.json", "reindeer", "head", True),
]


# =========================================================================
# UTILIDADES PIXEL-ART 6A-POLISH (ATLAS 128x128)
# =========================================================================

def clamp(v):
    return max(0, min(255, int(round(v))))


def shade(rgb, f):
    return (clamp(rgb[0] * f), clamp(rgb[1] * f), clamp(rgb[2] * f), 255)


def blend(c1, c2, t):
    return (
        clamp(c1[0] + (c2[0] - c1[0]) * t),
        clamp(c1[1] + (c2[1] - c1[1]) * t),
        clamp(c1[2] + (c2[2] - c1[2]) * t),
        255,
    )


def hnoise(x, y, seed=0):
    n = (x * 73856093) ^ (y * 19349663) ^ (seed * 83492791)
    n = ((n >> 13) ^ n) * 1274126177
    return ((n >> 16) ^ n) & 255


def generate_atlas_128():
    """
    Atlas 128x128 (grilla 4x4 de tiles de 32x32 píxeles) con calidad 6A-Polish:
      (0,0) Banda blanca mullida con textura de peluche y sombra AO inferior
      (1,0) Terciopelo rojo nivel base con pliegues y AO inferior
      (2,0) Terciopelo rojo nivel alto/brillante con costuras suaves
      (3,0) Pompón blanco mullido con gradiente esférico y brillo superior
      (0,1) Cinta roja de regalo con ribete dorado y sombra de pliegue
      (1,1) Cinta dorada metálica brillante con borde bronce oscuro
      (2,1) Lazo de moño rojo terciopelo con profundidad central
      (3,1) Nudo dorado luminoso con brillo especular
      (0,2) Asta de reno orgánica (madera/hueso marrón con vetas y puntas claras)
      (1,2) Nariz roja brillante de Rodolfo con gradiente esférico y reflejo blanco
      (2,2) Cascabel/hebilla dorada metálica
      (3,2) Hojas de acebo verde festivo con bayas rojas (para sombrero de bruja)
    """
    img = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    px = img.load()

    # (0,0) Banda blanca mullida de gorro de Santa (32x32)
    ox, oy = 0, 0
    for y in range(32):
        for x in range(32):
            h = hnoise(x, y, 11)
            tuft = ((x * 2 + y) % 5 == 0) or ((h % 7) == 0)
            if y >= 28:
                base = (182, 198, 222)  # AO fuerte contra la cabeza
            elif y >= 25:
                base = (210, 222, 238)
            elif y <= 2:
                base = (255, 255, 255)
            elif tuft:
                base = (232, 240, 250)
            else:
                base = (248, 251, 255)
            sh = 0.96 + (h % 9) * 0.01
            px[ox + x, oy + y] = shade(base, sh)

    # (1,0) Terciopelo rojo base con pliegues verticales y AO inferior
    ox, oy = 32, 0
    for y in range(32):
        for x in range(32):
            h = hnoise(x, y, 22)
            fold = math.sin(x * 0.45 + y * 0.15) * 0.12
            weave = 1.03 if ((x + y) % 2 == 0) else 0.96
            ao = 0.65 if y >= 29 else (0.82 if y >= 26 else 1.0)
            if y <= 2:
                ao *= 1.08
            sh = (1.0 + fold) * weave * ao * (0.97 + (h % 5) * 0.012)
            px[ox + x, oy + y] = shade((204, 24, 34), sh)

    # (2,0) Terciopelo rojo superior más brillante (copa/punta)
    ox, oy = 64, 0
    for y in range(32):
        for x in range(32):
            h = hnoise(x, y, 33)
            fold = math.sin(x * 0.5 - y * 0.2) * 0.10
            weave = 1.03 if ((x + y) % 2 == 0) else 0.97
            ao = 0.72 if y >= 28 else 1.05
            px[ox + x, oy + y] = shade((222, 34, 44), (1.0 + fold) * weave * ao * (0.98 + (h % 4) * 0.01))

    # (3,0) Pompón blanco esférico
    ox, oy = 96, 0
    for y in range(32):
        for x in range(32):
            h = hnoise(x, y, 44)
            dx = (x - 12.0) / 20.0
            dy = (y - 12.0) / 20.0
            d = math.sqrt(dx * dx + dy * dy)
            c = blend((255, 255, 255), (192, 208, 230), min(1.0, d * 0.85))
            if (h % 6) == 0:
                c = shade(c, 0.94)
            px[ox + x, oy + y] = c

    # (0,1) Cinta roja de regalo con filos dorados
    ox, oy = 0, 32
    for y in range(32):
        for x in range(32):
            if x in (0, 1, 30, 31) or y in (0, 1, 30, 31):
                px[ox + x, oy + y] = (152, 16, 24, 255)
            elif x in (2, 3, 4, 27, 28, 29):
                px[ox + x, oy + y] = (246, 204, 58, 255)
            else:
                fold = math.sin(y * 0.4) * 0.12
                px[ox + x, oy + y] = shade((212, 28, 38), 1.0 + fold)

    # (1,1) Cinta dorada metálica brillante
    ox, oy = 32, 32
    for y in range(32):
        for x in range(32):
            d = abs(x - 15.5) / 15.5
            if x in (0, 1, 30, 31):
                px[ox + x, oy + y] = (164, 112, 16, 255)
            elif d < 0.25:
                px[ox + x, oy + y] = (255, 242, 146, 255)
            else:
                px[ox + x, oy + y] = shade((246, 198, 46), 1.12 - d * 0.34)

    # (2,1) Lazo de moño rojo terciopelo con doblez
    ox, oy = 64, 32
    for y in range(32):
        for x in range(32):
            d = abs(y - 15.5) / 15.5
            fold = math.sin(x * 0.35) * 0.14
            sh = (1.14 - d * 0.38) * (1.0 + fold)
            if y in (2, 3, 28, 29):
                px[ox + x, oy + y] = shade((246, 200, 52), sh)
            else:
                px[ox + x, oy + y] = shade((214, 26, 36), sh)

    # (3,1) Nudo dorado luminoso
    ox, oy = 96, 32
    for y in range(32):
        for x in range(32):
            dx = (x - 13.0) / 18.0
            dy = (y - 13.0) / 18.0
            d = math.sqrt(dx * dx + dy * dy)
            if d < 0.32:
                c = (255, 248, 178, 255)
            elif d < 0.78:
                c = blend((254, 224, 92), (228, 172, 32), (d - 0.32) / 0.46)
            else:
                c = blend((228, 172, 32), (146, 94, 12), min(1.0, (d - 0.78) / 0.45))
            px[ox + x, oy + y] = c

    # (0,2) Asta de reno orgánica (marrón cálido con vetas verticales y puntas crema)
    ox, oy = 0, 64
    for y in range(32):
        for x in range(32):
            h = hnoise(x, y, 55)
            grain = -12 if (x % 4 == 0) else (10 if (x % 5 == 1) else 0)
            cx = abs(x - 15.5) / 15.5
            cyl = 1.12 - cx * 0.35
            # Puntas más claras arriba, base más oscura abajo
            if y <= 5:
                base = (182 + grain // 2, 146 + grain // 2, 108 + grain // 3)
            elif y >= 26:
                base = (92 + grain // 2, 58 + grain // 2, 34 + grain // 3)
            else:
                t = (y - 5) / 21.0
                base = (
                    int(146 - t * 34 + grain),
                    int(98 - t * 28 + grain // 2),
                    int(62 - t * 20 + grain // 3),
                )
            px[ox + x, oy + y] = shade(base, cyl * (0.96 + (h % 7) * 0.01))

    # (1,2) Nariz roja brillante de Rodolfo con especular blanco
    ox, oy = 32, 64
    for y in range(32):
        for x in range(32):
            dx = (x - 11.0) / 20.0
            dy = (y - 11.0) / 20.0
            d = math.sqrt(dx * dx + dy * dy)
            if d < 0.25:
                c = (255, 232, 232, 255)
            elif d < 0.65:
                c = blend((255, 76, 82), (226, 22, 32), (d - 0.25) / 0.40)
            else:
                c = blend((226, 22, 32), (124, 10, 18), min(1.0, (d - 0.65) / 0.55))
            px[ox + x, oy + y] = c
    for sy in range(6, 11):
        for sx in range(7, 12):
            if (sx - 9) ** 2 + (sy - 8) ** 2 <= 4:
                px[ox + sx, oy + sy] = (255, 255, 255, 255)

    # (2,2) Cascabel / hebilla dorada
    ox, oy = 64, 64
    for y in range(32):
        for x in range(32):
            d = math.sqrt(((x - 12.0) / 18.0) ** 2 + ((y - 12.0) / 18.0) ** 2)
            c = blend((255, 244, 152), (192, 134, 20), min(1.0, d))
            if 18 <= y <= 21 and 8 <= x <= 23:
                c = (108, 68, 12, 255)  # Ranura del cascabel
            px[ox + x, oy + y] = c

    # (3,2) Banda de acebo navideño (verde pino + bayas rojas + borde dorado)
    ox, oy = 96, 64
    for y in range(32):
        for x in range(32):
            h = hnoise(x, y, 77)
            if y in (0, 1, 2, 29, 30, 31):
                px[ox + x, oy + y] = (244, 198, 52, 255)
            else:
                g = (22, 84, 34) if ((x + y + (h & 1)) % 2 == 0) else (38, 116, 48)
                px[ox + x, oy + y] = shade(g, 0.94 + (h % 5) * 0.03)
    # Bayas rojas en el centro
    for bx, by in ((8, 15), (16, 13), (24, 16)):
        for dy in range(-3, 4):
            for dx in range(-3, 4):
                if dx * dx + dy * dy <= 7:
                    c = (255, 220, 220, 255) if (dx == -1 and dy == -1) else (228, 26, 36, 255)
                    px[ox + bx + dx, oy + by + dy] = c

    out_path = os.path.join(RP_FCX_TEX, "mob_christmas_accessories.png")
    img.save(out_path, optimize=True)
    return out_path


def tile_uv(col, row):
    f = {"uv": [col * 32 + 1, row * 32 + 1], "uv_size": [30, 30]}
    return {k: dict(f) for k in ("north", "south", "east", "west", "up", "down")}


def cube(origin, size, uv, rot=None, piv=None):
    c = {
        "origin": [round(float(v), 3) for v in origin],
        "size": [round(float(v), 3) for v in size],
        "uv": uv,
    }
    if rot is not None:
        c["rotation"] = [round(float(v), 3) for v in rot]
    if piv is not None:
        c["pivot"] = [round(float(v), 3) for v in piv]
    return c


# =========================================================================
# CARGA Y RESOLUCIÓN DE GEOMETRÍAS VANILLA DE BEDROCK-SAMPLES
# =========================================================================

def load_json_lenient(path):
    raw = open(path, encoding="utf-8-sig").read()
    # Quitar comentarios // de línea completa
    lines = []
    for line in raw.splitlines():
        if re.match(r"^\s*//", line):
            continue
        lines.append(line)
    text = "\n".join(lines)
    # Quitar comas colgantes
    text = re.sub(r",\s*([}\]])", r"\1", text)
    return json.loads(text)


def index_vanilla_geometries():
    """Devuelve dict geo_id -> {'raw_id', 'base_id', 'tex_w', 'tex_h', 'bones'}."""
    index = {}
    for p in glob.glob(os.path.join(SAMPLES_MODELS, "*.json")):
        try:
            data = load_json_lenient(p)
        except Exception:
            continue
        if "minecraft:geometry" in data:
            for g in data["minecraft:geometry"]:
                desc = g.get("description", {})
                gid = desc.get("identifier")
                if not gid:
                    continue
                short_id = gid.split(":")[0]
                base_id = gid.split(":")[1] if ":" in gid else None
                entry = {
                    "raw_id": gid,
                    "base_id": base_id,
                    "tex_w": desc.get("texture_width", 64),
                    "tex_h": desc.get("texture_height", 64),
                    "bones": g.get("bones", []),
                }
                index[gid] = entry
                index.setdefault(short_id, entry)
        else:
            for k, v in data.items():
                if not k.startswith("geometry.") or not isinstance(v, dict):
                    continue
                short_id = k.split(":")[0]
                base_id = k.split(":")[1] if ":" in k else None
                entry = {
                    "raw_id": k,
                    "base_id": base_id,
                    "tex_w": v.get("texturewidth", 64),
                    "tex_h": v.get("textureheight", 64),
                    "bones": v.get("bones", []),
                }
                index[k] = entry
                index.setdefault(short_id, entry)
    return index


def resolve_merged_bones(geo_index, geo_id):
    """Resuelve herencia ':base' y devuelve lista de huesos fusionados + (tex_w, tex_h)."""
    entry = geo_index.get(geo_id)
    if not entry:
        return None, 64, 64

    chain = []
    cur = entry
    visited = set()
    while cur and cur["raw_id"] not in visited:
        visited.add(cur["raw_id"])
        chain.append(cur)
        cur = geo_index.get(cur["base_id"]) if cur.get("base_id") else None
    chain.reverse()

    merged = {}
    order = []
    tex_w, tex_h = 64, 64
    for item in chain:
        tex_w = item.get("tex_w", tex_w)
        tex_h = item.get("tex_h", tex_h)
        for b in item.get("bones", []):
            name = b.get("name")
            if not name:
                continue
            if name not in merged:
                order.append(name)
                merged[name] = dict(b)
            else:
                # Override properties from child
                updated = dict(merged[name])
                for k, v in b.items():
                    updated[k] = v
                merged[name] = updated

    return [merged[n] for n in order], tex_w, tex_h


def get_bone_bounds(bone):
    """Calcula bounding box [minX, maxX, minY, maxY, minZ, maxZ] de los cubos del hueso."""
    cubes = bone.get("cubes", [])
    if not cubes:
        return None
    min_x = min_y = min_z = 1e9
    max_x = max_y = max_z = -1e9
    for c in cubes:
        ox, oy, oz = c["origin"]
        sx, sy, sz = c["size"]
        inf = float(c.get("inflate", 0.0) or 0.0)
        min_x = min(min_x, ox - inf)
        max_x = max(max_x, ox + sx + inf)
        min_y = min(min_y, oy - inf)
        max_y = max(max_y, oy + sy + inf)
        min_z = min(min_z, oz - inf)
        max_z = max(max_z, oz + sz + inf)
    return (min_x, max_x, min_y, max_y, min_z, max_z)


def build_bone_chain(all_bones, target_bone_name):
    """Devuelve lista de huesos ancestros (vacíos, sin cubos) + hueso objetivo."""
    by_name = {b["name"]: b for b in all_bones}
    if target_bone_name not in by_name:
        return None
    chain = []
    cur = by_name[target_bone_name]
    visited = set()
    while cur and cur["name"] not in visited:
        visited.add(cur["name"])
        chain.append(cur)
        parent = cur.get("parent")
        cur = by_name.get(parent) if parent else None
    chain.reverse()
    return chain


def copy_bone_skeleton(b, cubes=None):
    out = {"name": b["name"]}
    if "parent" in b:
        out["parent"] = b["parent"]
    out["pivot"] = [round(float(v), 4) for v in b.get("pivot", [0, 0, 0])]
    if "rotation" in b:
        out["rotation"] = [round(float(v), 4) for v in b["rotation"]]
    if "bind_pose_rotation" in b:
        out["bind_pose_rotation"] = [round(float(v), 4) for v in b["bind_pose_rotation"]]
    if "mirror" in b:
        out["mirror"] = b["mirror"]
    if cubes is not None:
        out["cubes"] = cubes
    return out


# =========================================================================
# CONSTRUCTORES DE ACCESORIOS 3D CON HOLGURA REAL (+0.40)
# =========================================================================

def make_santa_hat_cubes(bounds, mob_key, all_bones=None):
    min_x, max_x, min_y, max_y, min_z, max_z = bounds
    w = max_x - min_x
    d = max_z - min_z
    cx = (min_x + max_x) * 0.5
    cz = (min_z + max_z) * 0.5
    top_y = max_y

    # Bee: gorro mini proporcional sobre la frente del cuerpo (evita tragarse toda la abeja y antenas)
    if mob_key == "bee":
        w = 5.2
        d = 5.2
        cz = min_z + 2.8

    # Chicken cold: ajustar al cubo superior de la cresta ([-3, 13, -6.015], [6, 3, 4] -> top_y=16.0)
    if mob_key == "chicken_cold":
        w = 5.6
        d = 4.0
        cx = 0.0
        cz = -4.0
        top_y = 16.0

    # Detectar capa vanilla "hat" inflada (zombie, husk, drowned, skeleton, stray, wither_skeleton, bogged)
    has_inflated_hat = False
    if all_bones and mob_key != "enderman":
        for b in all_bones:
            if b.get("name") == "hat":
                for c in b.get("cubes", []):
                    if float(c.get("inflate", 0.0) or 0.0) > 0.05:
                        has_inflated_hat = True
                        break

    # Escala proporcional al tamaño de la cabeza/cuerpo
    ref = min(w, d)
    scale = max(0.35, min(2.0, ref / 8.0))
    if mob_key == "bee":
        scale = 0.52
    elif mob_key == "chicken_cold":
        scale = 0.54

    clearance = 0.45 * max(0.7, min(1.3, scale))
    if has_inflated_hat:
        clearance = max(clearance, 0.68)
    if mob_key == "enderman":
        clearance = 0.75

    fur_uv = tile_uv(0, 0)
    red_uv = tile_uv(1, 0)
    red_hi_uv = tile_uv(2, 0)
    pom_uv = tile_uv(3, 0)

    # Banda blanca mullida sobresaliendo claramente fuera de la cabeza
    bw = w + 2.0 * clearance
    bd = d + 2.0 * clearance
    bh = max(1.0, 2.1 * scale)
    if mob_key == "enderman":
        # Enderman: apoyar al ras superior de head (top_y + 0.05 = 32.05, -> 46.05 en base_pose) con holgura lateral +0.75 (0 clipping, 0 flotación)
        by = top_y + 0.05
    elif has_inflated_hat:
        # Humanoides con capa hat inflada (+0.5): apoyar justo sobre la coronilla sin z-fighting
        by = top_y - 0.15
    elif mob_key == "chicken_cold":
        by = top_y - 0.20
    else:
        # Empieza ligeramente por debajo de top_y para abrazar la frente sin z-fighting
        by = top_y - bh * 0.35

    # Nivel 1 de copa roja
    c1w = bw * 0.78
    c1d = bd * 0.78
    c1h = max(1.2, 2.5 * scale)
    c1y = by + bh - 0.15

    # Nivel 2 inclinado hacia atrás (+Z)
    c2w = bw * 0.54
    c2d = bd * 0.54
    c2h = max(1.0, 2.3 * scale)
    c2y = c1y + c1h - 0.25
    c2z_shift = 0.85 * scale

    # Nivel 3 punta colgante hacia atrás/lado
    c3w = bw * 0.32
    c3d = bd * 0.32
    c3h = max(0.9, 2.0 * scale)
    c3y = c2y + c2h - 0.35
    c3z_shift = 2.0 * scale
    c3x_shift = 0.55 * scale

    # Pompón blanco 3D
    ps = max(1.1, 2.1 * scale)
    py = c3y + c3h * 0.45
    pz = cz + c3z_shift + c3d * 0.45
    px_c = cx + c3x_shift + ps * 0.15

    return [
        cube([cx - bw / 2, by, cz - bd / 2], [bw, bh, bd], fur_uv),
        cube([cx - c1w / 2, c1y, cz - c1d / 2], [c1w, c1h, c1d], red_uv, rot=[-6, 0, 2], piv=[cx, c1y, cz]),
        cube([cx - c2w / 2 + c3x_shift * 0.35, c2y, cz - c2d / 2 + c2z_shift], [c2w, c2h, c2d], red_hi_uv, rot=[-18, 0, 7], piv=[cx, c2y, cz + c2z_shift]),
        cube([cx - c3w / 2 + c3x_shift, c3y, cz - c3d / 2 + c3z_shift], [c3w, c3h, c3d], red_hi_uv, rot=[-34, 0, 12], piv=[cx + c3x_shift, c3y, cz + c3z_shift]),
        cube([px_c - ps / 2, py - ps / 2, pz - ps / 2], [ps, ps, ps], pom_uv),
    ]


def make_gift_bow_cubes(bounds, mob_key):
    min_x, max_x, min_y, max_y, min_z, max_z = bounds
    w = max_x - min_x
    d = max_z - min_z
    cx = (min_x + max_x) * 0.5
    cz = (min_z + max_z) * 0.5
    top_y = max_y

    ref = min(w, d)
    scale = max(0.55, min(2.2, ref / 8.0))
    clearance = 0.40

    ribbon_red = tile_uv(0, 1)
    ribbon_gold = tile_uv(1, 1)
    bow_uv = tile_uv(2, 1)
    knot_uv = tile_uv(3, 1)

    # Banda en cruz sobre la cara superior con relieve claro (+0.40)
    band_w = max(1.6, 2.2 * scale)
    band_h = max(0.55, 0.7 * scale)
    knot_s = max(1.8, 2.4 * scale)
    loop_w = max(2.4, 3.3 * scale)
    loop_h = max(1.6, 2.2 * scale)
    loop_d = max(1.5, 2.0 * scale)

    by = top_y + 0.15
    ky = by + band_h - 0.1

    cubes = [
        # Cintas cruzadas superiores
        cube([cx - band_w / 2, by, min_z - clearance], [band_w, band_h, d + 2 * clearance], ribbon_gold),
        cube([min_x - clearance, by, cz - band_w / 2], [w + 2 * clearance, band_h, band_w], ribbon_red),
        # Nudo central dorado
        cube([cx - knot_s / 2, ky, cz - knot_s / 2], [knot_s, knot_s * 0.85, knot_s], knot_uv),
        # 4 lazos 3D inclinados en flor
        cube([cx - knot_s * 0.4 - loop_w, ky + 0.3 * scale, cz - loop_d / 2], [loop_w, loop_h, loop_d], bow_uv, rot=[0, 0, 22], piv=[cx - knot_s * 0.4, ky + 0.6 * scale, cz]),
        cube([cx + knot_s * 0.4, ky + 0.3 * scale, cz - loop_d / 2], [loop_w, loop_h, loop_d], bow_uv, rot=[0, 0, -22], piv=[cx + knot_s * 0.4, ky + 0.6 * scale, cz]),
        cube([cx - loop_d / 2, ky + 0.3 * scale, cz - knot_s * 0.4 - loop_w], [loop_d, loop_h, loop_w], ribbon_gold, rot=[-22, 0, 0], piv=[cx, ky + 0.6 * scale, cz - knot_s * 0.4]),
        cube([cx - loop_d / 2, ky + 0.3 * scale, cz + knot_s * 0.4], [loop_d, loop_h, loop_w], ribbon_gold, rot=[22, 0, 0], piv=[cx, ky + 0.6 * scale, cz + knot_s * 0.4]),
    ]
    # En Creeper añadimos caída corta de cintas laterales (sin tapar cara) para visibilidad desde abajo
    if mob_key == "creeper":
        drop_h = 2.4
        cubes.append(cube([min_x - clearance - 0.1, by - drop_h + 0.2, cz - band_w / 2], [0.55, drop_h, band_w], ribbon_red))
        cubes.append(cube([max_x + clearance - 0.45, by - drop_h + 0.2, cz - band_w / 2], [0.55, drop_h, band_w], ribbon_red))
    return cubes


def make_reindeer_cubes(bounds, mob_key, target_bone=None, all_bones=None):
    min_x, max_x, min_y, max_y, min_z, max_z = bounds
    w = max_x - min_x
    h = max_y - min_y
    d = max_z - min_z
    cx = (min_x + max_x) * 0.5
    cz = (min_z + max_z) * 0.5
    top_y = max_y

    # Recolectar cubos reales (excluyendo planos 2D como barba de cabra) para detectar hocico y cráneo exactos
    valid_cubes = []
    if target_bone:
        for c in target_bone.get("cubes", []):
            sx, sy, sz = c["size"]
            if sx > 0.1 and sy > 0.1 and sz > 0.1:
                valid_cubes.append(c)
    # En equinos v3 (horse_v3, donkey_v3, mule_v3), el hocico vive en el hueso hijo "Muzzle" (mismo pivot)
    if all_bones and mob_key in ("horse_v3", "donkey_v3", "mule_v3"):
        for b in all_bones:
            if b.get("name") == "Muzzle":
                for c in b.get("cubes", []):
                    sx, sy, sz = c["size"]
                    if sx > 0.1 and sy > 0.1 and sz > 0.1:
                        valid_cubes.append(c)

    # Cubo de hocico: el cubo válido más adelantado (menor Z)
    snout_cube = None
    if valid_cubes:
        snout_cube = min(valid_cubes, key=lambda c: c["origin"][2] - float(c.get("inflate", 0.0) or 0.0))

    # Ajustes precisos de cráneo para mobs de cuello largo, cuernos o variantes climáticas 1.26
    if mob_key in ("cow", "cow_warm", "cow_cold"):
        # Cráneo real de vaca (ignorando cuernos vanilla): [-4, 16, -15] size [8, 8, 6]
        min_x, max_x = -4.0, 4.0
        min_y, max_y = 16.0, 24.0
        min_z, max_z = -15.0, -9.0
        cx, cz = 0.0, -12.0
        top_y = 24.0
        w, h, d = 8.0, 8.0, 6.0
    elif mob_key == "pig":
        # Cráneo real de cerdo v3 (ignorando hocico): [-4, 8, -15] size [8, 8, 8]
        min_x, max_x = -4.0, 4.0
        min_y, max_y = 8.0, 16.0
        min_z, max_z = -15.0, -7.0
        cx, cz = 0.0, -11.0
        top_y = 16.0
        w, h, d = 8.0, 8.0, 8.0
    elif mob_key == "llama":
        # Cráneo real: [-4, 15, -12] size [8, 18, 6] -> top_y=33.0, cz=-9.0
        top_y = 33.0
        cz = -10.2
        w = 8.0
        d = 6.0
    elif mob_key == "camel":
        # Cráneo superior: [-3.5, 30, -25] size [7, 14, 7] -> top_y=44.0, cz=-21.5
        top_y = 44.0
        cz = -21.5
        w = 7.0
        d = 7.0
    elif mob_key in ("horse_v3", "donkey_v3", "mule_v3"):
        # Head: [-3, 28, -11] size [6, 5, 7] -> top_y=33.0, delante de orejas cz=-8.2
        top_y = 33.0
        cz = -8.2
        w = 6.0
        d = 7.0
    elif mob_key == "goat":
        # Cráneo principal: [-2, 15, -16] size [5, 7, 10] -> ignora plano de barba en Y=6
        min_y = 15.0
        max_y = 22.0
        top_y = 22.0
        h = 7.0
        cz = -11.0
        w = 5.0
        d = 10.0

    ref = min(w, d)
    scale = max(0.45, min(1.5, ref / 7.0))

    antler_uv = tile_uv(0, 2)
    nose_uv = tile_uv(1, 2)
    bell_uv = tile_uv(2, 2)

    # En rabbit desplazamos los cuernos ligeramente hacia el frente (-Z) para dejar espacio a las orejas
    z_antler = cz - (d * 0.18 if mob_key == "rabbit" else 0.0)
    x_off = max(1.1, w * 0.30)
    if mob_key == "llama":
        x_off = 2.0
    elif mob_key == "cow_cold":
        x_off = 1.75
        z_antler = -11.5
    elif mob_key in ("cow", "cow_warm"):
        x_off = 2.05
        z_antler = -11.5
    t_main = max(0.65, 0.95 * scale)
    h_main = max(2.4, 4.4 * scale)
    t_prong = max(0.55, 0.75 * scale)
    h_prong = max(1.3, 2.3 * scale)

    cubes = []
    # Cuerno izquierdo (-X) y derecho (+X)
    for sign in (-1, 1):
        ax = cx + sign * x_off
        base_y = top_y - 0.15
        # Tallo principal inclinado hacia afuera
        cubes.append(
            cube(
                [ax - t_main / 2, base_y, z_antler - t_main / 2],
                [t_main, h_main, t_main],
                antler_uv,
                rot=[-8, 0, sign * 24],
                piv=[ax, base_y, z_antler],
            )
        )
        # Rama frontal
        p1x = ax + sign * (h_main * 0.25)
        p1y = base_y + h_main * 0.45
        cubes.append(
            cube(
                [p1x - t_prong / 2, p1y, z_antler - t_prong / 2 - 0.3 * scale],
                [t_prong, h_prong, t_prong],
                antler_uv,
                rot=[-38, 0, sign * 10],
                piv=[p1x, p1y, z_antler],
            )
        )
        # Rama superior exterior
        p2x = ax + sign * (h_main * 0.42)
        p2y = base_y + h_main * 0.72
        cubes.append(
            cube(
                [p2x - t_prong / 2, p2y, z_antler - t_prong / 2 + 0.15 * scale],
                [t_prong, h_prong * 0.85, t_prong],
                antler_uv,
                rot=[10, 0, sign * 48],
                piv=[p2x, p2y, z_antler],
            )
        )

    # Nariz roja brillante de Rodolfo acoplada al cubo real del hocico (-Z)
    ns = max(1.15, 1.85 * scale)
    if snout_cube is not None:
        sox, soy, soz = snout_cube["origin"]
        ssx, ssy, ssz = snout_cube["size"]
        sinf = float(snout_cube.get("inflate", 0.0) or 0.0)
        snout_cx = sox + ssx * 0.5
        ny = soy + ssy * 0.52
        if mob_key in ("horse_v3", "donkey_v3", "mule_v3"):
            ny = soy + ssy * 0.60
        nz = (soz - sinf) - ns * 0.72 - 0.15
    else:
        snout_cx = cx
        ny = min_y + h * 0.36
        nz = min_z - ns * 0.72 - 0.20
    cubes.append(
        cube([snout_cx - ns / 2, ny - ns / 2, nz], [ns, ns, ns], nose_uv)
    )

    # Cascabel dorado ajustado bajo el cuello solo en cuadrúpedos compactos (cero cascabeles flotantes)
    if scale >= 0.65 and mob_key in ("cow", "cow_warm", "cow_cold", "mooshroom", "pig", "sheep", "panda", "polar_bear"):
        bs = max(1.0, 1.35 * scale)
        cubes.append(
            cube([cx - bs / 2, min_y - bs * 0.50, min_z + d * 0.48], [bs, bs, bs], bell_uv)
        )

    return cubes


def make_witch_festive_cubes(bounds, mob_key):
    """Decora el sombrero de bruja existente con banda de acebo + moño rojo/dorado sin clipping."""
    min_x, max_x, min_y, max_y, min_z, max_z = bounds
    w = max_x - min_x
    d = max_z - min_z
    cx = (min_x + max_x) * 0.5
    cz = (min_z + max_z) * 0.5

    holly_uv = tile_uv(3, 2)
    bow_uv = tile_uv(2, 1)
    knot_uv = tile_uv(3, 1)
    pom_uv = tile_uv(3, 0)

    return [
        # Cinta de acebo alrededor del ala del sombrero (sobresaliendo +0.45)
        cube([min_x - 0.45, min_y + 0.15, min_z - 0.45], [w + 0.9, 1.7, d + 0.9], holly_uv),
        # Moño navideño al frente del sombrero
        cube([cx - 1.1, max_y + 0.1, min_z - 1.1], [2.2, 2.0, 1.4], knot_uv),
        cube([cx - 3.6, max_y + 0.3, min_z - 0.95], [2.6, 1.9, 1.1], bow_uv, rot=[0, 0, 16], piv=[cx - 1.0, max_y + 1.1, min_z - 0.4]),
        cube([cx + 1.0, max_y + 0.3, min_z - 0.95], [2.6, 1.9, 1.1], bow_uv, rot=[0, 0, -16], piv=[cx + 1.0, max_y + 1.1, min_z - 0.4]),
        # Pompón blanco festivo en la copa
        cube([cx - 1.1, max_y + 8.6, cz - 0.2], [2.2, 2.2, 2.2], pom_uv),
    ]


# =========================================================================
# GENERACIÓN DE RENDER CONTROLLERS, GEO Y ENTITY.JSON
# =========================================================================

def write_json(path, data):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")


def write_render_controllers():
    """
    Usa part_visibility dentro del render controller para que los entity.json
    solo necesiten un STRING plano en render_controllers — 100% compatible con
    format_version 1.8.0, 1.10.0 y 1.26.0.
    Incluye controller.render.fcx_xmas_3d_climate para variantes climáticas 1.21.70+/1.26
    (chicken y cow: temperate/warm/cold usando Array.fcx_geos[v.index]).
    """
    rc = {
        "format_version": "1.8.0",
        "render_controllers": {
            "controller.render.fcx_xmas_3d": {
                "geometry": "Geometry.fcx_xmas_3d",
                "materials": [{"*": "Material.fcx_xmas_3d"}],
                "textures": ["Texture.fcx_xmas_3d"],
                "part_visibility": [{"*": "!query.is_invisible"}],
            },
            "controller.render.fcx_xmas_3d_adult": {
                "geometry": "Geometry.fcx_xmas_3d",
                "materials": [{"*": "Material.fcx_xmas_3d"}],
                "textures": ["Texture.fcx_xmas_3d"],
                "part_visibility": [{"*": "!query.is_invisible && !query.is_baby"}],
            },
            "controller.render.fcx_xmas_3d_climate": {
                "arrays": {
                    "geometries": {
                        "Array.fcx_geos": [
                            "Geometry.fcx_xmas_3d",
                            "Geometry.fcx_xmas_3d_warm",
                            "Geometry.fcx_xmas_3d_cold",
                        ]
                    }
                },
                "geometry": "Array.fcx_geos[v.index]",
                "materials": [{"*": "Material.fcx_xmas_3d"}],
                "textures": ["Texture.fcx_xmas_3d"],
                "part_visibility": [{"*": "!query.is_invisible && !query.is_baby"}],
            },
        },
    }
    write_json(os.path.join(RP_RCS, "fcx_mob_christmas_3d.render_controllers.json"), rc)


# =========================================================================
# RENDERIZADOR 3D ISOMÉTRICO DE MOBS ARMADOS (VANILLA + ACCESORIO 3D)
# =========================================================================

def _rot_xyz(pt, rot, piv):
    if not rot or rot == [0, 0, 0]:
        return pt
    px0, py0, pz0 = piv if piv else (0.0, 0.0, 0.0)
    x, y, z = pt[0] - px0, pt[1] - py0, pt[2] - pz0
    rx, ry, rz = [math.radians(a) for a in rot]
    cx, sx = math.cos(rx), math.sin(rx)
    y, z = y * cx - z * sx, y * sx + z * cx
    cy, sy = math.cos(ry), math.sin(ry)
    x, z = x * cy + z * sy, -x * sy + z * cy
    cz, sz = math.cos(rz), math.sin(rz)
    x, y = x * cz - y * sz, x * sz + y * cz
    return (x + px0, y + py0, z + pz0)


def _apply_bone_chain(pt, bone_name, bones_by_name):
    chain = []
    cur = bones_by_name.get(bone_name)
    seen = set()
    while cur and cur["name"] not in seen:
        seen.add(cur["name"])
        chain.append(cur)
        cur = bones_by_name.get(cur.get("parent"))
    # Aplicar desde el hueso hoja hasta la raíz
    p = pt
    for b in chain:
        rot = b.get("rotation") or b.get("bind_pose_rotation")
        if rot:
            p = _rot_xyz(p, rot, b.get("pivot", [0, 0, 0]))
    return p


def _box_uv_faces(u, v, sx, sy, sz, mirror=False):
    """Convierte Box UV estándar de Bedrock a 6 rects (u0, v0, uw, vh)."""
    w, h, d = sx, sy, sz
    faces = {
        "north": (u + d, v + d, w, h),
        "south": (u + d + w + d, v + d, w, h),
        "east": (u, v + d, d, h),
        "west": (u + d + w, v + d, d, h),
        "up": (u + d, v, w, d),
        "down": (u + d + w, v, w, d),
    }
    if mirror:
        faces["east"], faces["west"] = faces["west"], faces["east"]
    return faces


def _raster_tri(dst_px, w, h, v0, v1, v2, tex_px, tw, th, light):
    x0, y0, u0, vv0 = v0
    x1, y1, u1, vv1 = v1
    x2, y2, u2, vv2 = v2
    min_x = max(0, int(math.floor(min(x0, x1, x2))))
    max_x = min(w - 1, int(math.ceil(max(x0, x1, x2))))
    min_y = max(0, int(math.floor(min(y0, y1, y2))))
    max_y = min(h - 1, int(math.ceil(max(y0, y1, y2))))
    denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
    if abs(denom) < 1e-6:
        return
    inv = 1.0 / denom
    for py in range(min_y, max_y + 1):
        py_c = py + 0.5
        for px_i in range(min_x, max_x + 1):
            px_c = px_i + 0.5
            w0 = ((y1 - y2) * (px_c - x2) + (x2 - x1) * (py_c - y2)) * inv
            w1 = ((y2 - y0) * (px_c - x2) + (x0 - x2) * (py_c - y2)) * inv
            w2 = 1.0 - w0 - w1
            if w0 >= -1e-4 and w1 >= -1e-4 and w2 >= -1e-4:
                u = w0 * u0 + w1 * u1 + w2 * u2
                vv = w0 * vv0 + w1 * vv1 + w2 * vv2
                tu = max(0, min(tw - 1, int(u)))
                tv = max(0, min(th - 1, int(vv)))
                r, g, b, a = tex_px[tu, tv]
                if a < 20:
                    continue
                dst_px[px_i, py] = (clamp(r * light), clamp(g * light), clamp(b * light), 255)


def _find_vanilla_texture(tex_rel):
    for ext in (".png", ".tga"):
        cand = os.path.join(SAMPLES_RP, tex_rel + ext)
        if os.path.exists(cand):
            return Image.open(cand).convert("RGBA")
    return None


def _collect_mesh_quads(bones, tex_img, is_overlay=False):
    if tex_img is None:
        return []
    tw, th = tex_img.size
    tex_px = tex_img.load()
    by_name = {b["name"]: b for b in bones}
    quads = []

    face_defs = [
        ("north", (0, 1, 2, 3), 0.95),
        ("south", (5, 4, 7, 6), 0.72),
        ("west",  (4, 0, 3, 7), 0.80),
        ("east",  (1, 5, 6, 2), 0.86),
        ("up",    (4, 5, 1, 0), 1.05),
        ("down",  (3, 2, 6, 7), 0.58),
    ]

    for b in bones:
        b_mirror = bool(b.get("mirror", False))
        for c in b.get("cubes", []):
            ox, oy, oz = c["origin"]
            sx, sy, sz = c["size"]
            inf = float(c.get("inflate", 0.0) or 0.0)
            x0, y0, z0 = ox - inf, oy - inf, oz - inf
            x1, y1, z1 = ox + sx + inf, oy + sy + inf, oz + sz + inf
            # 8 corners: 0..3 north (z0), 4..7 south (z1)
            pts = [
                (x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0),
                (x0, y1, z1), (x1, y1, z1), (x1, y0, z1), (x0, y0, z1),
            ]
            c_rot = c.get("rotation")
            c_piv = c.get("pivot", [0, 0, 0])
            if c_rot:
                pts = [_rot_xyz(p, c_rot, c_piv) for p in pts]
            pts = [_apply_bone_chain(p, b["name"], by_name) for p in pts]

            uv_raw = c.get("uv")
            if isinstance(uv_raw, dict):
                face_uvs = {}
                for fn, fobj in uv_raw.items():
                    u0, v0 = fobj["uv"]
                    uw, vh = fobj["uv_size"]
                    face_uvs[fn] = (u0, v0, uw, vh)
            elif isinstance(uv_raw, list) and len(uv_raw) >= 2:
                face_uvs = _box_uv_faces(uv_raw[0], uv_raw[1], sx, sy, sz, bool(c.get("mirror", b_mirror)))
            else:
                continue

            for fn, idxs, light in face_defs:
                if fn not in face_uvs:
                    continue
                u0, v0, uw, vh = face_uvs[fn]
                p3 = [pts[i] for i in idxs]
                uvs = [(u0, v0), (u0 + uw, v0), (u0 + uw, v0 + vh), (u0, v0 + vh)]
                quads.append((p3, uvs, tex_px, tw, th, light, is_overlay))
    return quads


def render_mob_tile(vanilla_bones, vanilla_tex, overlay_bones, atlas_img, tile_w=240, tile_h=260):
    img = Image.new("RGBA", (tile_w, tile_h), (24, 30, 44, 255))
    dst_px = img.load()

    quads = _collect_mesh_quads(vanilla_bones, vanilla_tex, False)
    quads += _collect_mesh_quads(overlay_bones, atlas_img, True)
    if not quads:
        return img

    # Compute bounding box
    all_pts = [p for q in quads for p in q[0]]
    min_x = min(p[0] for p in all_pts)
    max_x = max(p[0] for p in all_pts)
    min_y = min(p[1] for p in all_pts)
    max_y = max(p[1] for p in all_pts)
    min_z = min(p[2] for p in all_pts)
    max_z = max(p[2] for p in all_pts)
    center = ((min_x + max_x) * 0.5, (min_y + max_y) * 0.5, (min_z + max_z) * 0.5)
    span = max(max_x - min_x, max_y - min_y, max_z - min_z, 8.0)
    scale = min(tile_w * 0.68, (tile_h - 32) * 0.68) / span

    # Cámara frontal-3/4 mirando hacia la cara (-Z)
    yaw_deg = 212.0
    pitch_deg = 16.0
    yr = math.radians(yaw_deg)
    pr = math.radians(pitch_deg)
    cy_v, sy_v = math.cos(yr), math.sin(yr)
    cp_v, sp_v = math.cos(pr), math.sin(pr)
    cx_s, cy_s = tile_w * 0.5, (tile_h - 24) * 0.52

    def proj(pt):
        x, y, z = pt[0] - center[0], pt[1] - center[1], pt[2] - center[2]
        x1 = x * cy_v + z * sy_v
        z1 = -x * sy_v + z * cy_v
        y2 = y * cp_v + z1 * sp_v
        z2 = -y * sp_v + z1 * cp_v
        return (cx_s + x1 * scale, cy_s - y2 * scale, z2)

    projected = []
    for p3, uvs, tpx, tw, th, light, is_ov in quads:
        pp = [proj(p) for p in p3]
        # Backface culling en pantalla
        ax, ay = pp[1][0] - pp[0][0], pp[1][1] - pp[0][1]
        bx, by = pp[2][0] - pp[0][0], pp[2][1] - pp[0][1]
        if ax * by - ay * bx < 0:
            continue
        avg_z = sum(p[2] for p in pp) * 0.25 + (0.05 if is_ov else 0.0)
        projected.append((avg_z, pp, uvs, tpx, tw, th, light))

    projected.sort(key=lambda item: item[0])
    for _, pp, uvs, tpx, tw, th, light in projected:
        v0 = (pp[0][0], pp[0][1], uvs[0][0], uvs[0][1])
        v1 = (pp[1][0], pp[1][1], uvs[1][0], uvs[1][1])
        v2 = (pp[2][0], pp[2][1], uvs[2][0], uvs[2][1])
        v3 = (pp[3][0], pp[3][1], uvs[3][0], uvs[3][1])
        _raster_tri(dst_px, tile_w, tile_h, v0, v1, v2, tpx, tw, th, light)
        _raster_tri(dst_px, tile_w, tile_h, v0, v2, v3, tpx, tw, th, light)
    return img


def generate_contact_sheet(render_records, atlas_path):
    showcase_order = [
        "zombie", "creeper", "chicken", "chicken_cold",
        "enderman", "cow", "cow_cold", "pig",
        "rabbit", "horse_v3", "wolf", "villager_v2",
        "skeleton", "spider", "bee", "warden",
    ]
    atlas_img = Image.open(atlas_path).convert("RGBA")
    cols, rows = 4, 4
    tw, th = 240, 260
    pad = 12
    sheet = Image.new("RGBA", (cols * tw + (cols + 1) * pad, rows * th + (rows + 1) * pad + 36), (14, 18, 28, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 10), "FCX Navidad Fase 7A - Preview 3D Real (16 Mobs + Variantes Climaticas 1.26)", fill=(245, 224, 132, 255))

    for idx, key in enumerate(showcase_order):
        rec = render_records.get(key)
        if not rec:
            continue
        r = idx // cols
        c = idx % cols
        x0 = pad + c * (tw + pad)
        y0 = 36 + pad + r * (th + pad)
        v_tex = _find_vanilla_texture(rec["tex_rel"])
        tile = render_mob_tile(rec["vanilla_bones"], v_tex, rec["overlay_bones"], atlas_img, tw, th)
        td = ImageDraw.Draw(tile)
        td.rectangle([0, th - 26, tw, th], fill=(12, 16, 26, 255))
        td.text((8, th - 20), f"{key} ({rec['acc_type']})", fill=(235, 242, 255, 255))
        sheet.paste(tile, (x0, y0))

    qa_dir = os.path.join(DOCS_DIR, "qa_audit")
    os.makedirs(qa_dir, exist_ok=True)
    out_png = os.path.join(qa_dir, "phase7a_mobs.png")
    sheet.save(out_png, optimize=True)
    sheet.save(os.path.join(DOCS_DIR, "christmas_mobs_3d_render.png"), optimize=True)
    return out_png


def main():
    if not os.path.isdir(SAMPLES_ENTITIES):
        raise RuntimeError(f"No se encontró {SAMPLES_ENTITIES}. Clona bedrock-samples primero.")

    # Limpiar entity/*.entity.json previos de vanilla (conservar custom entities fcx_*)
    for p in glob.glob(os.path.join(RP_ENTITIES, "*.entity.json")):
        if os.path.basename(p) not in CUSTOM_ENTITY_FILES:
            os.remove(p)

    atlas_path = generate_atlas_128()
    write_render_controllers()
    geo_index = index_vanilla_geometries()

    all_geometries = []
    render_records = {}
    summary = {"santa_hat": [], "gift_bow": [], "reindeer": [], "witch_festive": []}
    skipped = []

    for mob_key, entity_fname, acc_type, target_bone, hide_if_baby in MOB_SPECS:
        src_entity = os.path.join(SAMPLES_ENTITIES, entity_fname)
        if not os.path.exists(src_entity):
            skipped.append((mob_key, f"missing {entity_fname}"))
            continue

        entity_data = load_json_lenient(src_entity)
        desc = entity_data.get("minecraft:client_entity", {}).get("description", {})
        geos = desc.get("geometry", {})
        default_geo = geos.get("default") or (next(iter(geos.values())) if geos else None)
        if not default_geo:
            skipped.append((mob_key, "no default geometry"))
            continue

        vanilla_bones, _, _ = resolve_merged_bones(geo_index, default_geo)
        if not vanilla_bones:
            skipped.append((mob_key, f"geo not found: {default_geo}"))
            continue

        chain = build_bone_chain(vanilla_bones, target_bone)
        if not chain:
            skipped.append((mob_key, f"bone '{target_bone}' not found in {default_geo}"))
            continue

        target_b = chain[-1]
        bounds = get_bone_bounds(target_b)
        if not bounds:
            skipped.append((mob_key, f"bone '{target_bone}' has no cubes"))
            continue

        if acc_type == "santa_hat":
            acc_cubes = make_santa_hat_cubes(bounds, mob_key, all_bones=vanilla_bones)
        elif acc_type == "gift_bow":
            acc_cubes = make_gift_bow_cubes(bounds, mob_key)
        elif acc_type == "reindeer":
            acc_cubes = make_reindeer_cubes(bounds, mob_key, target_bone=target_b, all_bones=vanilla_bones)
        elif acc_type == "witch_festive":
            acc_cubes = make_witch_festive_cubes(bounds, mob_key)
        else:
            skipped.append((mob_key, f"unknown acc_type {acc_type}"))
            continue

        overlay_bones = [copy_bone_skeleton(b) for b in chain[:-1]]
        overlay_bones.append(copy_bone_skeleton(target_b, cubes=acc_cubes))

        geo_id = f"geometry.fcx_xmas_3d_{mob_key}"
        all_geometries.append({
            "description": {
                "identifier": geo_id,
                "texture_width": 128,
                "texture_height": 128,
                "visible_bounds_width": 3.0,
                "visible_bounds_height": 4.5,
                "visible_bounds_offset": [0, 2.0, 0],
            },
            "bones": overlay_bones,
        })

        # Parcheo limpio del entity.json preservando TODO lo vanilla
        desc.setdefault("materials", {})["fcx_xmas_3d"] = "entity_alphatest"
        desc.setdefault("textures", {})["fcx_xmas_3d"] = "textures/entity/fcx/mob_christmas_accessories"
        desc.setdefault("geometry", {})["fcx_xmas_3d"] = geo_id

        # Soporte nativo de variantes climáticas 1.21.70+/1.26 (chicken, cow)
        is_climate = mob_key in ("chicken", "cow") and "cold" in geos and "warm" in geos
        if is_climate:
            for variant_key in ("warm", "cold"):
                v_geo_name = geos.get(variant_key)
                v_bones, _, _ = resolve_merged_bones(geo_index, v_geo_name)
                v_chain = build_bone_chain(v_bones, target_bone) if v_bones else None
                if v_chain and get_bone_bounds(v_chain[-1]):
                    v_tb = v_chain[-1]
                    v_bounds = get_bone_bounds(v_tb)
                    v_mob_key = f"{mob_key}_{variant_key}"
                    if acc_type == "santa_hat":
                        v_cubes = make_santa_hat_cubes(v_bounds, v_mob_key, all_bones=v_bones)
                    else:
                        v_cubes = make_reindeer_cubes(v_bounds, v_mob_key, target_bone=v_tb, all_bones=v_bones)
                    v_overlay = [copy_bone_skeleton(b) for b in v_chain[:-1]]
                    v_overlay.append(copy_bone_skeleton(v_tb, cubes=v_cubes))
                    v_geo_id = f"geometry.fcx_xmas_3d_{v_mob_key}"
                    all_geometries.append({
                        "description": {
                            "identifier": v_geo_id,
                            "texture_width": 128,
                            "texture_height": 128,
                            "visible_bounds_width": 3.0,
                            "visible_bounds_height": 4.5,
                            "visible_bounds_offset": [0, 2.0, 0],
                        },
                        "bones": v_overlay,
                    })
                    desc["geometry"][f"fcx_xmas_3d_{variant_key}"] = v_geo_id
                    v_tex_rel = desc.get("textures", {}).get(variant_key) or desc.get("textures", {}).get("default", "")
                    render_records[v_mob_key] = {
                        "vanilla_bones": v_bones,
                        "overlay_bones": v_overlay,
                        "tex_rel": v_tex_rel,
                        "acc_type": acc_type,
                    }
                else:
                    desc["geometry"][f"fcx_xmas_3d_{variant_key}"] = geo_id

        rcs = desc.setdefault("render_controllers", [])
        if is_climate:
            rc_name = "controller.render.fcx_xmas_3d_climate"
        elif hide_if_baby:
            rc_name = "controller.render.fcx_xmas_3d_adult"
        else:
            rc_name = "controller.render.fcx_xmas_3d"
        if rc_name not in rcs:
            rcs.append(rc_name)

        write_json(os.path.join(RP_ENTITIES, entity_fname), entity_data)
        summary[acc_type].append(mob_key)

        # Guardar datos para render 3D de inspección
        tex_dict = desc.get("textures", {})
        default_tex = tex_dict.get("default") or next((v for k, v in tex_dict.items() if k != "fcx_xmas_3d"), "")
        render_records[mob_key] = {
            "vanilla_bones": vanilla_bones,
            "overlay_bones": overlay_bones,
            "tex_rel": default_tex,
            "acc_type": acc_type,
        }

    geo_bundle = {
        "format_version": "1.12.0",
        "minecraft:geometry": all_geometries,
    }
    write_json(os.path.join(RP_MODELS, "fcx_mobs_christmas_3d.geo.json"), geo_bundle)

    out_png = generate_contact_sheet(render_records, atlas_path)
    total = sum(len(v) for v in summary.values())
    print(f"[OK] Fase 6C Mobs 3D: {total} mobs con accesorio 3D real generados.")
    for k, v in summary.items():
        print(f"  - {k}: {len(v)} ({', '.join(v)})")
    if skipped:
        print(f"  [WARN] Omitidos ({len(skipped)}): {skipped}")
    print(f"[OK] Preview 3D de 16 mobs generado: {out_png}")


if __name__ == "__main__":
    main()
