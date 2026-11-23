"""Generate the Ripe logo (SVG) and every app icon / splash PNG from one geometry.

Mark: a lowercase "r" whose arm is a leaf. Edit the GEOMETRY block and re-run:

    python scripts/generate-brand-assets.py

Needs Pillow (`pip install pillow`). Writes into assets/images and assets/svg.
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / "assets" / "images"
SVG = ROOT / "assets" / "svg"

# ---- GEOMETRY (unit = mark size k) ---------------------------------------------------------
STEM_W = 0.25          # stem thickness
STEM_X = -0.17         # stem centre x
STEM_TOP = -0.14       # stem top (centre of the round cap)
STEM_BOTTOM = 0.40     # stem bottom (centre of the round cap)
LEAF_DX = 0.27         # leaf centre, relative to the stem top
LEAF_DY = -0.10
LEAF_LEN = 0.62        # tip to tip
LEAF_WIDTH = 0.42      # half-width / half-length
LEAF_ANGLE = -32       # degrees, negative = pointing up-right

# ---- COLORS (match lib/ui tokens) ----------------------------------------------------------
INK = (14, 14, 16, 255)        # inverse / text (light)
PAPER = (255, 255, 255, 255)
BG_LIGHT = "#F4F4F2"           # bg token, light
BG_DARK = "#000000"            # bg token, dark
ICON_BG = INK

SS = 4  # supersampling factor


def leaf_geometry():
    """Return (tip1, tip2, arc radius) of the leaf in mark units."""
    cx = STEM_X + LEAF_DX
    cy = STEM_TOP + LEAF_DY
    half = LEAF_LEN / 2
    h = half * LEAF_WIDTH
    radius = (half * half + h * h) / (2 * h)
    a = math.radians(LEAF_ANGLE)
    t1 = (cx - half * math.cos(a), cy - half * math.sin(a))
    t2 = (cx + half * math.cos(a), cy + half * math.sin(a))
    return t1, t2, radius, (cx, cy, half, h, a)


def leaf_polygon(n=400):
    _, _, radius, (cx, cy, half, h, a) = leaf_geometry()
    off = radius - h
    xs = [-half + 2 * half * i / n for i in range(n + 1)]
    upper = [(x, off - math.sqrt(max(radius * radius - x * x, 0.0))) for x in xs]
    lower = [(x, -y) for x, y in reversed(upper)]
    ca, sa = math.cos(a), math.sin(a)
    return [(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in upper + lower]


def bbox():
    r = STEM_W / 2
    xs = [STEM_X - r, STEM_X + r]
    ys = [STEM_TOP - r, STEM_BOTTOM + r]
    for x, y in leaf_polygon():
        xs.append(x)
        ys.append(y)
    return min(xs), min(ys), max(xs), max(ys)


def draw_mark(size, scale, color, bg=None):
    """Render the mark centred (by its bounding box) on a size x size canvas.

    scale = the mark's largest bounding-box side as a fraction of the canvas.
    """
    n = size * SS
    img = Image.new("RGBA", (n, n), bg if bg else (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x0, y0, x1, y1 = bbox()
    k = scale * n / max(x1 - x0, y1 - y0)
    ox = n / 2 - (x0 + x1) / 2 * k
    oy = n / 2 - (y0 + y1) / 2 * k

    def p(x, y):
        return (ox + x * k, oy + y * k)

    r = STEM_W / 2
    sx0, sy0 = p(STEM_X - r, STEM_TOP - r)
    sx1, sy1 = p(STEM_X + r, STEM_BOTTOM + r)
    d.rounded_rectangle((sx0, sy0, sx1, sy1), radius=r * k, fill=color)
    d.polygon([p(x, y) for x, y in leaf_polygon()], fill=color)
    return img.resize((size, size), Image.LANCZOS)


def write_svg(path):
    x0, y0, x1, y1 = bbox()
    side = max(x1 - x0, y1 - y0)
    pad = side * 0.02
    vx = (x0 + x1) / 2 - side / 2 - pad
    vy = (y0 + y1) / 2 - side / 2 - pad
    vs = side + 2 * pad
    s = 1000 / vs  # scale into a 0..1000 viewBox

    def f(v):
        return f"{v:.1f}"

    def p(x, y):
        return f((x - vx) * s), f((y - vy) * s)

    (t1, t2, radius, _) = leaf_geometry()
    r = STEM_W / 2
    sx, sy = p(STEM_X - r, STEM_TOP - r)
    leaf = (
        f"M{','.join(p(*t1))} A{f(radius * s)} {f(radius * s)} 0 0 1 {','.join(p(*t2))} "
        f"A{f(radius * s)} {f(radius * s)} 0 0 1 {','.join(p(*t1))}Z"
    )
    svg = (
        '<svg width="100%" height="100%" viewBox="0 0 1000 1000" fill="none" '
        'xmlns="http://www.w3.org/2000/svg">\n'
        f'  <rect x="{sx}" y="{sy}" width="{f(STEM_W * s)}" '
        f'height="{f((STEM_BOTTOM - STEM_TOP + STEM_W) * s)}" rx="{f(r * s)}" fill="currentColor"/>\n'
        f'  <path d="{leaf}" fill="currentColor"/>\n'
        "</svg>\n"
    )
    path.write_text(svg, encoding="utf-8")


def main():
    # iOS / legacy icon: opaque, full bleed (the OS applies the mask).
    draw_mark(1024, 0.56, PAPER, ICON_BG).convert("RGB").save(IMAGES / "icon.png")

    # Android adaptive icon: 108dp canvas, 72dp visible, 66dp safe circle.
    # 0.56 of the visible area = 0.373 of the canvas; the bbox diagonal stays inside the safe zone.
    adaptive = draw_mark(1024, 0.56 * 72 / 108, PAPER)
    adaptive.save(IMAGES / "adaptive-icon.png")
    adaptive.save(IMAGES / "adaptive-icon-monochrome.png")  # Android 13 themed icons tint this

    # Splash: just the mark, sized by app.config `imageWidth`.
    draw_mark(1024, 0.96, INK).save(IMAGES / "splash-icon.png")
    draw_mark(1024, 0.96, PAPER).save(IMAGES / "splash-icon-dark.png")

    write_svg(SVG / "ripe-logo.svg")
    print("wrote icon.png, adaptive-icon(-monochrome).png, splash-icon(-dark).png, ripe-logo.svg")


if __name__ == "__main__":
    main()
