#!/usr/bin/env python3
"""
AKIDS — Otimizador de Fotografias da Galeria (Issue #1 - Sprint 1)
------------------------------------------------------------------
- Redimensiona fotografias de álbuns em `images/<album>/` para max 1400px (< 180 KB) em WebP.
- Gera miniaturas rápidas em `images/<album>/thumbs/` (480x400px, < 45 KB) para grelha e carrossel.
- Script idempotente: só re-comprime imagens grandes se excederem as dimensões ou peso alvo.

Uso:
    .venv\\Scripts\\python.exe scripts\\optimize_gallery.py
"""

from pathlib import Path
from PIL import Image, ImageOps

IMAGES_ROOT = Path(__file__).resolve().parent.parent / "images"

FULL_MAX_DIM = 1400
FULL_TARGET_KB = 180

THUMB_SIZE = (480, 400)
THUMB_TARGET_KB = 45

SUPPORTED_EXTS = {".webp", ".jpg", ".jpeg", ".png"}


def save_webp_under_limit(img: Image.Image, dest: Path, max_kb: int, start_q: int = 80, min_q: int = 52) -> int:
    """Guarda a imagem em WebP ajustando a qualidade até respeitar `max_kb` (quando possível)."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGB")

    quality = start_q
    while True:
        img.save(dest, format="WEBP", quality=quality, method=6)
        size_kb = dest.stat().st_size / 1024.0
        if size_kb <= max_kb or quality <= min_q:
            return dest.stat().st_size
        quality -= 6


def process_album(album_dir: Path) -> dict:
    thumbs_dir = album_dir / "thumbs"
    thumbs_dir.mkdir(exist_ok=True)

    stats = {
        "album": album_dir.name,
        "count": 0,
        "before_bytes": 0,
        "after_full_bytes": 0,
        "thumbs_bytes": 0,
        "recompressed": 0,
    }

    files = sorted(
        f for f in album_dir.iterdir()
        if f.is_file() and f.suffix.lower() in SUPPORTED_EXTS
    )

    for src_file in files:
        stats["count"] += 1
        orig_size = src_file.stat().st_size
        stats["before_bytes"] += orig_size

        dest_full = src_file.with_suffix(".webp")
        dest_thumb = thumbs_dir / f"{src_file.stem}.webp"

        with Image.open(src_file) as raw_im:
            im = ImageOps.exif_transpose(raw_im)
            if im.mode not in ("RGB", "RGBA"):
                im = im.convert("RGB")

            w, h = im.size
            needs_full_opt = (
                src_file.suffix.lower() != ".webp"
                or max(w, h) > FULL_MAX_DIM
                or (orig_size / 1024.0) > FULL_TARGET_KB
            )

            # 1. Gerar / otimizar imagem completa (usada no Lightbox)
            full_im = im.copy()
            if max(w, h) > FULL_MAX_DIM:
                full_im.thumbnail((FULL_MAX_DIM, FULL_MAX_DIM), Image.Resampling.LANCZOS)

            if needs_full_opt:
                full_bytes = save_webp_under_limit(full_im, dest_full, FULL_TARGET_KB, start_q=80, min_q=54)
                stats["recompressed"] += 1
                if src_file != dest_full and src_file.exists():
                    src_file.unlink()
            else:
                full_bytes = dest_full.stat().st_size

            stats["after_full_bytes"] += full_bytes

            # 2. Gerar miniatura centrada (ligeiramente acima do centro p/ preservar rostos)
            needs_thumb = (not dest_thumb.exists()) or ((dest_thumb.stat().st_size / 1024.0) > THUMB_TARGET_KB)
            if needs_thumb:
                thumb_im = ImageOps.fit(
                    full_im,
                    THUMB_SIZE,
                    method=Image.Resampling.LANCZOS,
                    centering=(0.5, 0.42),
                )
                thumb_bytes = save_webp_under_limit(thumb_im, dest_thumb, THUMB_TARGET_KB, start_q=76, min_q=50)
            else:
                thumb_bytes = dest_thumb.stat().st_size

            stats["thumbs_bytes"] += thumb_bytes

    return stats


def main() -> None:
    if not IMAGES_ROOT.exists():
        raise SystemExit(f"Pasta de imagens não encontrada: {IMAGES_ROOT}")

    album_dirs = sorted(
        d for d in IMAGES_ROOT.iterdir()
        if d.is_dir() and d.name.lower() != "thumbs"
    )

    total_before = 0
    total_after_full = 0
    total_thumbs = 0
    total_photos = 0

    print(f"{'Álbum':<14} | {'Fotos':>5} | {'Antes (MB)':>10} | {'Full (MB)':>10} | {'Thumbs (MB)':>11}")
    print("-" * 62)

    for album in album_dirs:
        s = process_album(album)
        total_photos += s["count"]
        total_before += s["before_bytes"]
        total_after_full += s["after_full_bytes"]
        total_thumbs += s["thumbs_bytes"]
        print(
            f"{s['album']:<14} | {s['count']:>5} | "
            f"{s['before_bytes'] / (1024 * 1024):>10.2f} | "
            f"{s['after_full_bytes'] / (1024 * 1024):>10.2f} | "
            f"{s['thumbs_bytes'] / (1024 * 1024):>11.2f}"
        )

    print("-" * 62)
    print(
        f"{'TOTAL':<14} | {total_photos:>5} | "
        f"{total_before / (1024 * 1024):>10.2f} | "
        f"{total_after_full / (1024 * 1024):>10.2f} | "
        f"{total_thumbs / (1024 * 1024):>11.2f}"
    )


if __name__ == "__main__":
    main()
