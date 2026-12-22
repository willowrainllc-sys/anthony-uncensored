"""Generate the brand assets that ImageMagick's SVG renderer can't do well.

Produces, from the same geometry as `src/components/brand.tsx`:
  src/app/favicon.ico        multi-size favicon (16/32/48/64)
  public/icon-192.png        PWA icon
  public/icon-512.png        PWA icon
  public/icon-maskable-512.png  maskable PWA icon (safe-zone padded)
  public/apple-icon.png      180x180 Apple touch icon
  public/opengraph-image.png 1200x630 social card
  public/og-image.png        alias used by older metadata

Run: python3 scripts/generate-brand-assets.py
Requires: Pillow.
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
APP = ROOT / "src" / "app"

NAVY = (5, 8, 15, 255)
BRAND = (53, 163, 255, 255)
CHROME_TOP = (255, 255, 255)
CHROME_MID = (207, 220, 236)
CHROME_LOW = (129, 148, 173)


def chrome_gradient(height):
    """Vertical chrome ramp matching the SVG stops in brand.tsx."""
    stops = [
        (0.00, CHROME_TOP),
        (0.40, CHROME_MID),
        (0.52, (127, 147, 171)),
        (0.60, (234, 244, 255)),
        (1.00, (129, 148, 173)),
    ]
    ramp = []
    for y in range(height):
        t = y / max(height - 1, 1)
        for i in range(len(stops) - 1):
            t0, c0 = stops[i]
            t1, c1 = stops[i + 1]
            if t0 <= t <= t1:
                f = (t - t0) / (t1 - t0) if t1 > t0 else 0
                ramp.append(
                    tuple(round(c0[k] + (c1[k] - c0[k]) * f) for k in range(3))
                )
                break
        else:
            ramp.append(stops[-1][1])
    return ramp


def draw_mark(size, bg=NAVY, safe_ratio=1.0, rounded=True):
    """Draw the chrome 'A' with the blue arc. `safe_ratio` shrinks the mark for
    maskable safe zones."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    radius = int(size * 0.22)
    if rounded:
        d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=bg)
    else:
        d.rectangle([0, 0, size, size], fill=bg)

    # The mark occupies a 64x64 design box, scaled and centred.
    scale = (size / 64.0) * 0.78 * safe_ratio
    ox = size / 2 - 32 * scale
    oy = size / 2 - 32 * scale

    def p(x, y):
        return (ox + x * scale, oy + y * scale)

    # Chrome A body as a polygon (outer triangle with a notch).
    outer = [p(32, 3), p(61, 61), p(48, 61), p(32, 27), p(16, 61), p(3, 61)]
    # Build a gradient-filled mask for the A body.
    body_mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(body_mask).polygon(outer, fill=255)

    ramp = chrome_gradient(size)
    grad = Image.new("RGB", (size, size))
    gd = ImageDraw.Draw(grad)
    for y in range(size):
        gd.line([(0, y), (size, y)], fill=ramp[y])

    img.paste(grad, (0, 0), body_mask)

    # Crossbar
    bar = [p(16, 46), p(48, 46), p(48, 52), p(16, 52)]
    ImageDraw.Draw(img).polygon(bar, fill=(200, 214, 230, 255))

    # Blue sweeping arc (approximated as a smooth quadratic curve with width).
    arc_width = max(2, int(3.2 * scale))
    pts = []
    for i in range(41):
        t = i / 40
        # Quadratic Bezier from (6,56) via (30,44) to (58,8)
        x = (1 - t) ** 2 * 6 + 2 * (1 - t) * t * 30 + t ** 2 * 58
        y = (1 - t) ** 2 * 56 + 2 * (1 - t) * t * 40 + t ** 2 * 8
        pts.append(p(x, y))
    ImageDraw.Draw(img).line(pts, fill=BRAND, width=arc_width, joint="curve")

    return img


def save_png(img, path):
    img.save(path, "PNG", optimize=True)
    print("wrote", path.relative_to(ROOT), img.size)


def build_icons():
    icon512 = draw_mark(512)
    save_png(icon512, PUBLIC / "icon-512.png")
    save_png(icon512.resize((192, 192), Image.LANCZOS), PUBLIC / "icon-192.png")

    mask = draw_mark(512, safe_ratio=0.72)
    save_png(mask, PUBLIC / "icon-maskable-512.png")

    save_png(
        draw_mark(180, rounded=False), PUBLIC / "apple-icon.png"
    )

    # favicon.ico with multiple sizes
    sizes = [(16, 16), (32, 32), (48, 48), (64, 64)]
    frames = [draw_mark(max(s)).resize(s, Image.LANCZOS) for s in sizes]
    frames[0].save(
        APP / "favicon.ico",
        format="ICO",
        sizes=[(f.width, f.height) for f in frames],
        append_images=frames[1:],
    )
    print("wrote", (Path("src/app") / "favicon.ico"))


def _try_font(size, bold=True):
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default()


def build_og():
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), (5, 8, 15))
    d = ImageDraw.Draw(img)

    # Radial-ish glow: vertical brand gradient band behind the mark.
    for y in range(H):
        t = y / H
        r = int(5 + (14 - 5) * (1 - t))
        g = int(8 + (40 - 8) * (1 - t))
        b = int(15 + (80 - 15) * (1 - t))
        d.line([(0, y), (W, y)], fill=(r, g, b))

    # Subtle grid lines
    for x in range(0, W, 60):
        d.line([(x, 0), (x, H)], fill=(10, 18, 30))
    for y in range(0, H, 60):
        d.line([(0, y), (W, y)], fill=(10, 18, 30))

    mark = draw_mark(260, rounded=True)
    img.paste(mark, (90, 185), mark)

    title_font = _try_font(78)
    sub_font = _try_font(30, bold=False)
    tag_font = _try_font(26)

    d.text((400, 200), "ANTHONY", font=title_font, fill=(240, 247, 255))
    d.text((400, 288), "Uncensored", font=title_font, fill=(125, 211, 255))
    d.text(
        (404, 396),
        "Uncensored AI chat, code and image tools.",
        font=sub_font,
        fill=(180, 198, 220),
    )
    d.text(
        (404, 448),
        "anthonyuncensored.com",
        font=tag_font,
        fill=(90, 160, 220),
    )

    # Accent bar
    d.rounded_rectangle([404, 496, 596, 506], radius=5, fill=(53, 163, 255))

    save_png(img, PUBLIC / "opengraph-image.png")
    save_png(img, PUBLIC / "og-image.png")


if __name__ == "__main__":
    build_icons()
    build_og()
    print("done")
