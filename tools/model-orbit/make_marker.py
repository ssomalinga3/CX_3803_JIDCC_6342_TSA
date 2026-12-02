"""Make a model's round map badge (@1x, @2x, @3x PNGs) from its poster.

    python3 tools/model-orbit/make_marker.py POSTER.webp OUT_BASENAME ZOOM CENTRE_X CENTRE_Y

ZOOM is the crop width as a share of the poster's (smaller zooms in), and
CENTRE_X and CENTRE_Y place the crop centre as shares of the poster's width
and height. Needs Pillow. Example:

    python3 tools/model-orbit/make_marker.py mobile/assets/models/boilerhouse-poster.webp \\
        mobile/assets/models/boilerhouse-marker 0.8 0.5 0.52
"""

import sys

from PIL import Image, ImageDraw, ImageFilter

BASE = 40  # badge diameter in points
RING = (0, 122, 255, 255)  # the map's landmark blue


def main():
    poster, out, zoom, fx, fy = sys.argv[1], sys.argv[2], *map(float, sys.argv[3:6])
    im = Image.open(poster).convert("RGBA")
    im = im.crop(im.getchannel("A").getbbox())
    w, h = im.size
    side = int(min(w, h * 1.15) * zoom)
    cx, cy = int(w * fx), int(h * fy)
    square = im.crop((cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2))
    for scale in (1, 2, 3):
        s, pad = BASE * scale, 3 * scale  # padding leaves room for the shadow
        size = s + 2 * pad
        canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        ImageDraw.Draw(shadow).ellipse((pad, pad + scale, pad + s, pad + s + scale), fill=(0, 0, 0, 90))
        canvas.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(1.5 * scale)))
        ring = 2.5 * scale
        draw = ImageDraw.Draw(canvas)
        draw.ellipse((pad, pad, pad + s, pad + s), fill=RING)
        draw.ellipse((pad + ring, pad + ring, pad + s - ring, pad + s - ring), fill=(255, 255, 255, 255))
        inner = int(s - 2 * ring)
        crop = square.resize((inner, inner), Image.LANCZOS)
        # Antialiased circular mask, drawn large and scaled down.
        mask = Image.new("L", (inner * 4, inner * 4), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, inner * 4 - 1, inner * 4 - 1), fill=255)
        mask = mask.resize((inner, inner), Image.LANCZOS)
        crop.putalpha(Image.composite(crop.getchannel("A"), Image.new("L", crop.size, 0), mask))
        offset = (size - inner) // 2
        canvas.alpha_composite(crop, (offset, offset))
        name = out + ("" if scale == 1 else f"@{scale}x") + ".png"
        canvas.save(name, optimize=True)
        print(name, canvas.size)


main()
