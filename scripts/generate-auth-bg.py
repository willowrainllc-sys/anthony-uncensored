"""Render a seamless black-and-white 'all-seeing eye in a pyramid' background loop.

Outputs:
  public/auth-bg.mp4   (H.264, 8s, seamless loop)
  public/auth-bg.jpg   (poster frame)

Run: python3 scripts/generate-auth-bg.py
Requires: Pillow, ffmpeg on PATH.
"""

import math
import os
import shutil
import subprocess

from PIL import Image, ImageChops, ImageDraw, ImageFilter

W, H = 1280, 720
BW, BH = 1600, 900  # base canvas, larger than output so we can drift/zoom
FPS = 24
DUR = 8
FRAMES = FPS * DUR

EYE = (800, 250)
CAP_APEX = (800, 158)
CAP_BASE_Y = 296
CAP_HALF = 152
PYR_APEX = (800, 330)
PYR_BASE_Y = 872
PYR_HALF = 500

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, "public")
FRAME_DIR = "/tmp/auth-bg-frames"


def radial_sprite(size, inner_alpha, power=2.2, color=(255, 255, 255)):
    """Soft radial falloff sprite on transparent background."""
    small = 256
    grad = Image.new("L", (small, small), 0)
    px = grad.load()
    c = (small - 1) / 2
    for y in range(small):
        for x in range(small):
            d = math.hypot(x - c, y - c) / c
            a = max(0.0, 1.0 - d)
            px[x, y] = int(255 * (a ** power) * inner_alpha)
    grad = grad.resize((size, size), Image.LANCZOS)
    sprite = Image.new("RGBA", (size, size), color + (0,))
    sprite.putalpha(grad)
    return sprite


def stone_texture(size, sigma=26, contrast=1.0):
    tex = Image.effect_noise(size, sigma).convert("L")
    tex = tex.filter(ImageFilter.GaussianBlur(1.2))
    return tex


def build_base():
    img = Image.new("RGB", (BW, BH), (0, 0, 0))
    d = ImageDraw.Draw(img)

    for y in range(BH):
        t = y / BH
        v = int(6 + 34 * (1 - t) ** 2.0)
        d.line([(0, y), (BW, y)], fill=(v, v, v))

    haze = radial_sprite(1500, 0.22, 2.6, (255, 255, 255))
    img.paste(haze, (800 - 750, 430 - 750), haze)

    tex = stone_texture((BW, BH), sigma=17)
    tex = tex.filter(ImageFilter.GaussianBlur(2.0))

    def face_mask(points):
        m = Image.new("L", (BW, BH), 0)
        ImageDraw.Draw(m).polygon(points, fill=255)
        return m

    left = [(PYR_APEX[0], PYR_APEX[1]), (800 - PYR_HALF, PYR_BASE_Y), (800, PYR_BASE_Y)]
    right = [(PYR_APEX[0], PYR_APEX[1]), (800, PYR_BASE_Y), (800 + PYR_HALF, PYR_BASE_Y)]

    def paint_face(points, top_v, bottom_v):
        mask = face_mask(points)
        grad = Image.new("L", (BW, BH))
        gd = ImageDraw.Draw(grad)
        for y in range(PYR_APEX[1], PYR_BASE_Y + 1):
            t = (y - PYR_APEX[1]) / (PYR_BASE_Y - PYR_APEX[1])
            v = int(top_v - (top_v - bottom_v) * t)
            gd.line([(0, y), (BW, y)], fill=v)
        graded = Image.merge("RGB", (grad, grad, grad))
        tex_rgb = Image.merge("RGB", (tex, tex, tex))
        mixed = ImageChops.multiply(graded, tex_rgb.point(lambda p: 150 + p // 2))
        img.paste(mixed, (0, 0), mask)
        return mask

    paint_face(left, 186, 104)
    paint_face(right, 88, 38)

    # stone courses + block seams
    seam = Image.new("RGBA", (BW, BH), (0, 0, 0, 0))
    sd = ImageDraw.Draw(seam)
    y = PYR_APEX[1] + 26
    row = 0
    while y < PYR_BASE_Y:
        t = (y - PYR_APEX[1]) / (PYR_BASE_Y - PYR_APEX[1])
        half = PYR_HALF * t
        sd.line([(800 - half, y), (800 + half, y)], fill=(0, 0, 0, 60), width=2)
        blocks = max(2, int(half / 46))
        for b in range(1, blocks):
            bx = 800 - half + (2 * half) * (b / blocks)
            sd.line([(bx, y), (bx, y + 34)], fill=(0, 0, 0, 34), width=1)
        y += 34
        row += 1
    img = Image.alpha_composite(img.convert("RGBA"), seam).convert("RGB")

    # shadow gap beneath the floating capstone
    gap = Image.new("RGBA", (BW, BH), (0, 0, 0, 0))
    ImageDraw.Draw(gap).polygon(
        [
            (CAP_APEX[0], CAP_BASE_Y - 6),
            (800 - CAP_HALF - 26, CAP_BASE_Y + 22),
            (800 + CAP_HALF + 26, CAP_BASE_Y + 22),
        ],
        fill=(0, 0, 0, 170),
    )
    gap = gap.filter(ImageFilter.GaussianBlur(7))
    img = Image.alpha_composite(img.convert("RGBA"), gap).convert("RGB")

    # ground haze where the pyramid meets the dark
    ground = radial_sprite(1300, 0.30, 2.0)
    ground = ground.resize((1300, 340), Image.LANCZOS)
    ground = ground.filter(ImageFilter.GaussianBlur(30))
    ground.putalpha(ground.getchannel("A").point(lambda p: int(p * 0.5)))
    canvas = img.convert("RGBA")
    canvas.alpha_composite(ground, (BW // 2 - 650, PYR_BASE_Y - 190))
    img = canvas.convert("RGB")

    # capstone
    cap_mask = Image.new("L", (BW, BH), 0)
    ImageDraw.Draw(cap_mask).polygon(
        [(CAP_APEX[0], CAP_APEX[1]), (800 - CAP_HALF, CAP_BASE_Y), (800 + CAP_HALF, CAP_BASE_Y)],
        fill=255,
    )
    cap_grad = Image.new("L", (BW, BH))
    cgd = ImageDraw.Draw(cap_grad)
    for yy in range(CAP_APEX[1], CAP_BASE_Y + 1):
        t = (yy - CAP_APEX[1]) / (CAP_BASE_Y - CAP_APEX[1])
        cgd.line([(0, yy), (BW, yy)], fill=int(206 - 66 * t))
    cap = Image.merge("RGB", (cap_grad, cap_grad, cap_grad))
    cap = ImageChops.multiply(cap, Image.merge("RGB", (tex, tex, tex)).point(lambda p: 150 + p // 2))
    img.paste(cap, (0, 0), cap_mask)

    # bright top facet of the capstone
    facet = Image.new("L", (BW, BH), 0)
    ImageDraw.Draw(facet).polygon(
        [
            (CAP_APEX[0], CAP_APEX[1] + 4),
            (800 - 74, CAP_APEX[1] + 46),
            (800 + 74, CAP_APEX[1] + 46),
        ],
        fill=255,
    )
    facet = facet.filter(ImageFilter.GaussianBlur(9))
    facet_rgb = Image.merge("RGB", (facet.point(lambda p: int(p * 0.55)),) * 3)
    img = ImageChops.add(img, facet_rgb)

    # capstone rim light
    rim = Image.new("RGBA", (BW, BH), (0, 0, 0, 0))
    ImageDraw.Draw(rim).line(
        [(CAP_APEX[0], CAP_APEX[1]), (800 - CAP_HALF, CAP_BASE_Y)], fill=(255, 255, 255, 220), width=3
    )
    ImageDraw.Draw(rim).line(
        [(CAP_APEX[0], CAP_APEX[1]), (800 + CAP_HALF, CAP_BASE_Y)], fill=(255, 255, 255, 110), width=3
    )
    ImageDraw.Draw(rim).line(
        [(800 - CAP_HALF, CAP_BASE_Y), (800 + CAP_HALF, CAP_BASE_Y)], fill=(255, 255, 255, 90), width=2
    )
    rim = rim.filter(ImageFilter.GaussianBlur(1.8))
    img = Image.alpha_composite(img.convert("RGBA"), rim).convert("RGB")

    # silhouette rim light down the lit (left) slope of the pyramid
    edge = Image.new("RGBA", (BW, BH), (0, 0, 0, 0))
    ImageDraw.Draw(edge).line(
        [(PYR_APEX[0], PYR_APEX[1]), (800 - PYR_HALF, PYR_BASE_Y)],
        fill=(255, 255, 255, 120),
        width=4,
    )
    ImageDraw.Draw(edge).line(
        [(800, PYR_BASE_Y), (800 + PYR_HALF, PYR_BASE_Y)],
        fill=(255, 255, 255, 55),
        width=3,
    )
    edge = edge.filter(ImageFilter.GaussianBlur(3.4))
    img = Image.alpha_composite(img.convert("RGBA"), edge).convert("RGB")

    img = draw_eye(img)
    return img


def draw_eye(img):
    ex, ey = EYE
    half_w, up_h, down_h = 92, 52, 39

    pts = []
    for i in range(0, 101):
        t = i / 100
        pts.append((ex - half_w + 2 * half_w * t, ey - up_h * math.sin(math.pi * t)))
    for i in range(100, -1, -1):
        t = i / 100
        pts.append((ex - half_w + 2 * half_w * t, ey + down_h * math.sin(math.pi * t)))

    eye_mask = Image.new("L", (BW, BH), 0)
    ImageDraw.Draw(eye_mask).polygon(pts, fill=255)

    sclera = Image.new("L", (BW, BH))
    sd = ImageDraw.Draw(sclera)
    for yy in range(ey - up_h, ey + down_h + 1):
        t = (yy - (ey - up_h)) / (up_h + down_h)
        sd.line([(0, yy), (BW, yy)], fill=int(228 - 66 * t))
    sclera_rgb = Image.merge("RGB", (sclera, sclera, sclera))
    img.paste(sclera_rgb, (0, 0), eye_mask)

    iris = Image.new("RGBA", (BW, BH), (0, 0, 0, 0))
    idr = ImageDraw.Draw(iris)
    r = 37
    idr.ellipse([ex - r, ey - r, ex + r, ey + r], fill=(24, 24, 24, 255))
    for a in range(0, 360, 5):
        rad = math.radians(a)
        x1 = ex + 12 * math.cos(rad)
        y1 = ey + 12 * math.sin(rad)
        x2 = ex + (r - 2) * math.cos(rad)
        y2 = ey + (r - 2) * math.sin(rad)
        shade = 70 + int(40 * ((a % 40) / 40))
        idr.line([(x1, y1), (x2, y2)], fill=(shade, shade, shade, 190), width=1)
    idr.ellipse([ex - 13, ey - 13, ex + 13, ey + 13], fill=(0, 0, 0, 255))
    img = Image.alpha_composite(img.convert("RGBA"), iris)

    hl = Image.new("RGBA", (BW, BH), (0, 0, 0, 0))
    ImageDraw.Draw(hl).ellipse([ex - 19, ey - 20, ex - 6, ey - 7], fill=(255, 255, 255, 230))
    hl = hl.filter(ImageFilter.GaussianBlur(1.4))
    img = Image.alpha_composite(img, hl)

    lid = Image.new("RGBA", (BW, BH), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lid)
    ld.line(pts[:101], fill=(0, 0, 0, 210), width=3)
    ld.line(pts[101:], fill=(0, 0, 0, 150), width=2)
    for i in range(8, 96, 7):
        t = i / 100
        bx = ex - half_w + 2 * half_w * t
        by = ey - up_h * math.sin(math.pi * t)
        ld.line([(bx, by), (bx - 5, by - 7)], fill=(0, 0, 0, 150), width=2)
    lid = lid.filter(ImageFilter.GaussianBlur(0.7))
    img = Image.alpha_composite(img, lid)

    return img.convert("RGB")


def build_rays():
    size = 1000
    rays = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rays)
    cx, cy = size // 2, size // 2
    for i in range(16):
        a = -math.pi / 2 + (i / 16) * 2 * math.pi
        spread = 0.055 + 0.02 * (i % 3)
        length = 420 + 90 * (i % 4)
        p1 = (cx, cy)
        p2 = (cx + length * math.cos(a - spread), cy + length * math.sin(a - spread))
        p3 = (cx + length * math.cos(a + spread), cy + length * math.sin(a + spread))
        rd.polygon([p1, p2, p3], fill=(255, 255, 255, 15))
    rays = rays.filter(ImageFilter.GaussianBlur(26))
    return rays


def build_vignette():
    v = Image.new("L", (W, H), 0)
    px = v.load()
    cx, cy = W / 2, H / 2
    maxd = math.hypot(cx, cy)
    for y in range(H):
        for x in range(W):
            d = math.hypot(x - cx, y - cy) / maxd
            px[x, y] = int(255 * max(0.0, 1.0 - 0.55 * d ** 2.4))
    return v


def main():
    os.makedirs(PUBLIC, exist_ok=True)
    if os.path.isdir(FRAME_DIR):
        shutil.rmtree(FRAME_DIR)
    os.makedirs(FRAME_DIR)

    print("building base…")
    base = build_base()
    glow = radial_sprite(520, 0.55, 2.4)
    glow_soft = radial_sprite(900, 0.30, 2.8)
    rays = build_rays()
    vignette = build_vignette()
    vig_rgb = Image.merge("RGB", (vignette, vignette, vignette))

    for i in range(FRAMES):
        t = i / FRAMES
        tau = 2 * math.pi

        z = 1.0 + 0.022 * math.sin(tau * t)
        cx = BW / 2 + 16 * math.sin(tau * t)
        cy = BH / 2 + 10 * math.sin(tau * t + math.pi / 3)

        crop_w = BW / z
        crop_h = crop_w * H / W
        left = cx - crop_w / 2
        top = cy - crop_h / 2
        left = max(0, min(BW - crop_w, left))
        top = max(0, min(BH - crop_h, top))

        frame = base.crop(
            (int(left), int(top), int(left + crop_w), int(top + crop_h))
        ).resize((W, H), Image.LANCZOS).convert("RGBA")

        k = W / crop_w
        sx = (EYE[0] - left) * k
        sy = (EYE[1] - top) * k

        pulse = 0.55 + 0.45 * (0.5 + 0.5 * math.sin(tau * t))

        soft = glow_soft.resize((int(900 * k), int(900 * k)), Image.LANCZOS)
        soft.putalpha(soft.getchannel("A").point(lambda p: int(p * (0.55 + 0.30 * pulse))))
        frame.alpha_composite(soft, (int(sx - soft.width / 2), int(sy - soft.height / 2)))

        r = rays.rotate(math.degrees(0.6 * math.sin(tau * t)), resample=Image.BICUBIC, center=(500, 500))
        r = r.resize((int(1000 * k), int(1000 * k)), Image.LANCZOS)
        r.putalpha(r.getchannel("A").point(lambda p: int(p * (0.35 + 0.35 * pulse))))
        frame.alpha_composite(r, (int(sx - r.width / 2), int(sy - r.height / 2)))

        core = glow.resize((int(520 * k), int(520 * k)), Image.LANCZOS)
        core.putalpha(core.getchannel("A").point(lambda p: int(p * (0.45 + 0.55 * pulse))))
        frame.alpha_composite(core, (int(sx - core.width / 2), int(sy - core.height / 2)))

        rgb = frame.convert("RGB")
        rgb = ImageChops.multiply(rgb, vig_rgb)
        rgb = rgb.point(lambda p: min(255, int(p * 0.92 + 2)))

        noise = Image.effect_noise((W, H), 9).convert("RGB")
        rgb = ImageChops.add(rgb, noise, scale=1.0, offset=-128)

        rgb.save(os.path.join(FRAME_DIR, f"f_{i:04d}.png"))

        if i % 24 == 0:
            print(f"  frame {i}/{FRAMES}")

    print("encoding…")
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error",
            "-framerate", str(FPS),
            "-i", os.path.join(FRAME_DIR, "f_%04d.png"),
            "-c:v", "libx264", "-preset", "slow", "-crf", "27",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            "-an", os.path.join(PUBLIC, "auth-bg.mp4"),
        ],
        check=True,
    )

    Image.open(os.path.join(FRAME_DIR, "f_0000.png")).save(
        os.path.join(PUBLIC, "auth-bg.jpg"), quality=82, optimize=True
    )
    shutil.rmtree(FRAME_DIR)
    size = os.path.getsize(os.path.join(PUBLIC, "auth-bg.mp4"))
    print(f"done: public/auth-bg.mp4 ({size / 1_048_576:.1f} MB)")


if __name__ == "__main__":
    main()
