#!/usr/bin/env python3
"""
Empaquetador oficial de Releases para pack-minecraft-survival-addons (BDS 1.26.x).
Usa únicamente biblioteca estándar de Python 3 (compatible con Linux ubuntu-latest y Windows).

Genera en dist/v<version>/:
  - pack-minecraft-survival-addons-v<version>-bds-complete.zip
  - pack-minecraft-survival-addons-v<version>-all-addons.mcaddon
  - christmas-event-pirotecnia-v<version>.mcaddon
  - SHA256SUMS.txt

Excluye estrictamente secretos y artefactos temporales/runtime:
  OwnerProvisioning.js, .env, .env.*, .sqlite, .sqlite3, .db, .db-wal, .db-shm,
  node_modules/, .git/, .tmp/, dist/, mcpacks/, docs/qa_audit/
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import stat
import sys
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_ADDONS = ROOT / "manifest_addons.json"
RP_MANIFEST = ROOT / "resource_packs" / "christmas_event_rp" / "manifest.json"

EXCLUDED_DIR_NAMES = {
    ".git",
    ".tmp",
    "__pycache__",
    "backups",
    "data",
    "dist",
    "mcpacks",
    "node_modules",
    "test_sandbox",
    "worlds",
}

EXCLUDED_BASENAMES = {
    "OwnerProvisioning.js",
    ".DS_Store",
    "Thumbs.db",
}

EXCLUDED_SUFFIXES = (
    ".sqlite",
    ".sqlite3",
    ".db",
    ".db-wal",
    ".db-shm",
    ".log",
    ".tmp",
    ".bak",
    ".pyc",
)

BDS_COMPLETE_ROOT_DIRS = (
    "behavior_packs",
    "resource_packs",
    "world_config",
    "bridge",
    "tools",
    "docs",
)

BDS_COMPLETE_ROOT_FILES = (
    "README.md",
    "LICENSE",
    "GUIA_DETALLADA_ADDONS.md",
    "GUIA_JUGADORES.md",
    "install.sh",
    "start-server.sh",
    "start-server.bat",
    "manifest_addons.json",
    "commands_list.json",
)


def read_version(manifest_path: Path = MANIFEST_ADDONS) -> str:
    if MANIFEST_ADDONS.is_file():
        with MANIFEST_ADDONS.open("r", encoding="utf-8") as fh:
            meta = json.load(fh)
        rel_ver = meta.get("release_version")
        if isinstance(rel_ver, str) and rel_ver.strip():
            return rel_ver.strip().lstrip("v")
    if not manifest_path.is_file():
        raise FileNotFoundError(f"No se encontró el manifest: {manifest_path}")
    with manifest_path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    version = data.get("header", {}).get("version")
    if not isinstance(version, list) or len(version) != 3 or not all(isinstance(v, int) for v in version):
        raise ValueError(f"Versión inválida en {manifest_path}: {version!r}")
    return ".".join(str(v) for v in version)


def is_excluded(rel_posix: str) -> bool:
    norm = rel_posix.strip("/")
    if not norm:
        return False
    parts = norm.split("/")

    if any(part in EXCLUDED_DIR_NAMES for part in parts):
        return True

    # Excluir explícitamente docs/qa_audit/ (y cualquier qa_audit bajo docs)
    if len(parts) >= 2 and parts[0] == "docs" and parts[1] == "qa_audit":
        return True

    base = parts[-1]
    if base in EXCLUDED_BASENAMES:
        return True
    if base == ".env" or base.startswith(".env."):
        return True
    if any(base.endswith(suffix) for suffix in EXCLUDED_SUFFIXES):
        return True

    return False


def collect_directory_entries(base_dir: Path, archive_prefix: str) -> list[tuple[Path, str]]:
    entries: list[tuple[Path, str]] = []
    if not base_dir.is_dir():
        return entries

    for root, dirs, files in os.walk(base_dir):
        root_path = Path(root)
        rel_root = root_path.relative_to(base_dir).as_posix()
        rel_root = "" if rel_root == "." else rel_root

        # Prune excluded directories in-place so os.walk never enters them
        kept_dirs: list[str] = []
        for d in sorted(dirs):
            rel_dir = f"{rel_root}/{d}" if rel_root else d
            full_archive_rel = f"{archive_prefix}/{rel_dir}" if archive_prefix else rel_dir
            if not is_excluded(full_archive_rel) and not is_excluded(rel_dir):
                kept_dirs.append(d)
        dirs[:] = kept_dirs

        for fname in sorted(files):
            rel_file = f"{rel_root}/{fname}" if rel_root else fname
            full_archive_rel = f"{archive_prefix}/{rel_file}" if archive_prefix else rel_file
            if is_excluded(full_archive_rel) or is_excluded(rel_file):
                continue
            entries.append((root_path / fname, full_archive_rel))

    return entries


def make_zip_info(src_path: Path, arcname: str) -> zipfile.ZipInfo:
    st = src_path.stat()
    mtime = time.localtime(st.st_mtime)
    date_time = (
        max(1980, mtime.tm_year),
        mtime.tm_mon,
        mtime.tm_mday,
        mtime.tm_hour,
        mtime.tm_min,
        mtime.tm_sec,
    )
    info = zipfile.ZipInfo(filename=arcname, date_time=date_time)
    info.compress_type = zipfile.ZIP_DEFLATED
    is_exec = src_path.suffix in {".sh", ".py"} or bool(st.st_mode & stat.S_IXUSR)
    mode = 0o755 if is_exec else 0o644
    info.external_attr = (0o100000 | mode) << 16
    return info


def write_archive(target_path: Path, entries: list[tuple[Path, str]]) -> None:
    seen: set[str] = set()
    sorted_entries = sorted(entries, key=lambda item: item[1])
    with zipfile.ZipFile(target_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for src_path, arcname in sorted_entries:
            if "\\" in arcname:
                raise ValueError(f"Ruta no POSIX detectada: {arcname}")
            if arcname in seen:
                raise ValueError(f"Entrada duplicada en archivo: {arcname}")
            if is_excluded(arcname):
                raise ValueError(f"Intento de empaquetar ruta excluida: {arcname}")
            seen.add(arcname)
            zinfo = make_zip_info(src_path, arcname)
            with src_path.open("rb") as fh:
                zf.writestr(zinfo, fh.read())


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def audit_archives(archives: list[Path], checksum_file: Path) -> None:
    if not checksum_file.is_file():
        raise AssertionError(f"Falta archivo de checksums: {checksum_file}")

    recorded_hashes: dict[str, str] = {}
    for line in checksum_file.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        parts = line.split("  ", 1)
        if len(parts) != 2:
            raise AssertionError(f"Formato inválido en SHA256SUMS.txt: {line!r}")
        recorded_hashes[parts[1]] = parts[0]

    for archive in archives:
        if not archive.is_file() or archive.stat().st_size == 0:
            raise AssertionError(f"Artefacto faltante o vacío: {archive}")

        expected_hash = recorded_hashes.get(archive.name)
        actual_hash = sha256_file(archive)
        if expected_hash != actual_hash:
            raise AssertionError(f"SHA256 no coincide para {archive.name}: {expected_hash} != {actual_hash}")

        with zipfile.ZipFile(archive, "r") as zf:
            bad_member = zf.testzip()
            if bad_member is not None:
                raise AssertionError(f"CRC corrupto en {archive.name}: {bad_member}")

            for name in zf.namelist():
                if "\\" in name:
                    raise AssertionError(f"Separador no POSIX en {archive.name}: {name}")
                if is_excluded(name):
                    raise AssertionError(f"Archivo prohibido encontrado en {archive.name}: {name}")
                base = name.rstrip("/").split("/")[-1]
                if base == "OwnerProvisioning.js":
                    raise AssertionError(f"FALLO CRÍTICO: OwnerProvisioning.js presente en {archive.name}: {name}")


def build_release(version: str) -> Path:
    dist_dir = ROOT / "dist" / f"v{version}"
    if dist_dir.exists():
        shutil.rmtree(dist_dir)
    dist_dir.mkdir(parents=True, exist_ok=True)

    bds_zip = dist_dir / f"pack-minecraft-survival-addons-v{version}-bds-complete.zip"
    all_mcaddon = dist_dir / f"pack-minecraft-survival-addons-v{version}-all-addons.mcaddon"
    xmas_mcaddon = dist_dir / f"christmas-event-pirotecnia-v{version}.mcaddon"
    sums_file = dist_dir / "SHA256SUMS.txt"

    # 1. BDS Complete ZIP
    bds_entries: list[tuple[Path, str]] = []
    for dname in BDS_COMPLETE_ROOT_DIRS:
        bds_entries.extend(collect_directory_entries(ROOT / dname, dname))
    for fname in BDS_COMPLETE_ROOT_FILES:
        fpath = ROOT / fname
        if fpath.is_file() and not is_excluded(fname):
            bds_entries.append((fpath, fname))
    write_archive(bds_zip, bds_entries)

    # 2. All Addons (.mcaddon: 29 BP + 3 RP como carpetas de primer nivel)
    all_entries: list[tuple[Path, str]] = []
    bp_root = ROOT / "behavior_packs"
    rp_root = ROOT / "resource_packs"
    for pack_dir in sorted(p for p in bp_root.iterdir() if p.is_dir()):
        all_entries.extend(collect_directory_entries(pack_dir, pack_dir.name))
    for pack_dir in sorted(p for p in rp_root.iterdir() if p.is_dir()):
        all_entries.extend(collect_directory_entries(pack_dir, pack_dir.name))
    write_archive(all_mcaddon, all_entries)

    # 3. Christmas Event + Pirotecnia (.mcaddon standalone)
    xmas_entries: list[tuple[Path, str]] = []
    xmas_bp = bp_root / "christmas_event_addon"
    xmas_rp = rp_root / "christmas_event_rp"
    if not xmas_bp.is_dir() or not xmas_rp.is_dir():
        raise FileNotFoundError("Faltan christmas_event_addon o christmas_event_rp")
    xmas_entries.extend(collect_directory_entries(xmas_bp, "christmas_event_addon"))
    xmas_entries.extend(collect_directory_entries(xmas_rp, "christmas_event_rp"))
    write_archive(xmas_mcaddon, xmas_entries)

    # 4. SHA256SUMS.txt
    archives = [xmas_mcaddon, all_mcaddon, bds_zip]
    lines = [f"{sha256_file(p)}  {p.name}" for p in sorted(archives, key=lambda x: x.name)]
    sums_file.write_text("\n".join(lines) + "\n", encoding="utf-8")

    # 5. Auditoría automática de seguridad e integridad
    audit_archives(archives, sums_file)

    for p in sorted([*archives, sums_file], key=lambda x: x.name):
        size_mb = p.stat().st_size / (1024 * 1024)
        print(f"OK: {p.relative_to(ROOT).as_posix()} ({size_mb:.2f} MB)")
    print("SECURITY_AUDIT_OK")
    return dist_dir


def main() -> int:
    parser = argparse.ArgumentParser(description="Construye artefactos de release BDS y .mcaddon")
    parser.add_argument("--version", help="Versión explícita (ej. 1.12.0). Por defecto lee release_version de manifest_addons.json")
    args = parser.parse_args()

    version = args.version.lstrip("v") if args.version else read_version(RP_MANIFEST)
    print(f"Construyendo release v{version}...")
    build_release(version)
    return 0


if __name__ == "__main__":
    sys.exit(main())
