"""Make the optimized point-of-interest images bundled with the mobile app.

Reads mobile/src/data/poi-media.json, finds each source file in a local copy of
the Cascade Springs Nature Conservancy website archive, checks its SHA-256,
applies the recorded crop, scales it to at most MAX_WIDTH pixels wide and writes
a metadata-free WebP to mobile/assets/poi/. The archive itself stays outside the
repository.

    uv run --locked --project tools/gis python tools/poi-media/prepare_media.py \
        --archive ~/Downloads/cascadespringsnature.org-archive-2026-12-02 \
        --commons ~/Downloads/poi-commons

Entries whose source collection is "wikimedia-commons" are public-domain files
downloaded from their recorded Wikimedia Commons URL into the --commons folder.

--check verifies the recorded source hashes (when --archive is given) and that
every bundled image exists with the recorded dimensions, without writing.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import sys
from pathlib import Path

import pymupdf
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "mobile/src/data/poi-media.json"
OUTPUT = ROOT / "mobile/assets/poi"
MAX_WIDTH = 1080
# PDF pages are rasterized at this width before cropping, so a crop of about a
# third of the page still has more than MAX_WIDTH source pixels.
PDF_RENDER_WIDTH = 4800
WEBP_QUALITY = 74


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load(path: Path, pdf_page: int | None) -> Image.Image:
    if pdf_page is not None:
        page = pymupdf.open(path)[pdf_page - 1]
        zoom = PDF_RENDER_WIDTH / page.rect.width
        pixmap = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
        return Image.open(io.BytesIO(pixmap.tobytes("png"))).convert("RGB")
    return ImageOps.exif_transpose(Image.open(path)).convert("RGB")


def prepare(entry: dict, source: Path) -> Image.Image:
    image = load(source, entry.get("pdfPage"))
    left, top, right, bottom = entry["crop"]
    width, height = image.size
    image = image.crop(
        (round(left * width), round(top * height), round(right * width), round(bottom * height))
    )
    if image.width > MAX_WIDTH:
        image = image.resize(
            (MAX_WIDTH, round(image.height * MAX_WIDTH / image.width)), Image.Resampling.LANCZOS
        )
    return image


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--archive", type=Path, help="root of the local website archive")
    parser.add_argument("--commons", type=Path, help="folder of downloaded Wikimedia Commons files")
    parser.add_argument("--check", action="store_true", help="verify without writing")
    args = parser.parse_args()
    if not args.check and (args.archive is None or args.commons is None):
        parser.error("--archive and --commons are required unless --check is given")
    roots = {"conservancy-website-archive": args.archive, "wikimedia-commons": args.commons}

    manifest = json.loads(MANIFEST.read_text())
    errors: list[str] = []
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for entry in manifest["media"]:
        out = OUTPUT / entry["file"]
        root = roots[entry["source"].get("collection", "conservancy-website-archive")]
        if root is not None:
            source = root / entry["source"]["archivePath"]
            if not source.is_file():
                errors.append(f"{entry['id']}: missing {source}")
                continue
            if sha256(source) != entry["source"]["sha256"]:
                errors.append(f"{entry['id']}: source hash differs from the manifest")
                continue
            if not args.check:
                image = prepare(entry, source)
                image.save(out, "WEBP", quality=WEBP_QUALITY, method=6)
                entry["width"], entry["height"] = image.size
        if not out.is_file():
            errors.append(f"{entry['id']}: missing {out.relative_to(ROOT)}")
            continue
        with Image.open(out) as bundled:
            if bundled.size != (entry["width"], entry["height"]):
                errors.append(f"{entry['id']}: {bundled.size} differs from the manifest")
            if bundled.info.get("exif") or bundled.info.get("xmp"):
                errors.append(f"{entry['id']}: bundled image carries metadata")
        print(f"{entry['id']}: {entry['width']}x{entry['height']}, {out.stat().st_size} bytes")

    expected = {entry["file"] for entry in manifest["media"]}
    for stray in sorted(p.name for p in OUTPUT.iterdir() if p.name not in expected):
        errors.append(f"unlisted file in {OUTPUT.relative_to(ROOT)}: {stray}")

    if not args.check and not errors:
        MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    for error in errors:
        print(error, file=sys.stderr)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
