# Flat images the room needs: laptop page, phone wallpaper, taped photos, sticky-note scribbles,
# textbook cover, name tag. Nothing readable on any of them.
# Usage: python images.py <out dir>
import os, sys, random, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
R = random.Random(7)


def page():
    # Generic course-portal page: red banner, sidebar, grey text lines, a few rows of tasks.
    W, H = 1600, 1000
    im = Image.new('RGB', (W, H), (246, 246, 244)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 70], fill=(198, 28, 36))
    d.rectangle([0, 70, W, 118], fill=(236, 236, 234))
    d.rectangle([0, 118, 250, H], fill=(52, 54, 58))
    for i in range(8):
        d.rounded_rectangle([30, 160 + i * 56, 200, 180 + i * 56], 6, fill=(110, 112, 118))
    d.rectangle([300, 150, 1300, 190], fill=(60, 60, 64))
    y = 230
    for row in range(7):
        d.rectangle([300, y, 1540, y + 92], outline=(214, 214, 214), width=2, fill=(255, 255, 255))
        d.rectangle([300, y, 308, y + 92], fill=(198, 28, 36) if row < 4 else (180, 180, 180))
        d.rectangle([330, y + 22, 330 + R.randint(380, 700), y + 38], fill=(70, 70, 74))
        d.rectangle([330, y + 56, 330 + R.randint(200, 420), y + 68], fill=(150, 150, 154))
        if row < 4:
            d.rounded_rectangle([1380, y + 30, 1510, y + 62], 8, fill=(198, 28, 36))
        y += 108
    im.save(os.path.join(OUT, 'laptop_page.png'))


def wallpaper():
    # Dark lockscreen: deep blue-violet with soft blooms. No clock, no text.
    W, H = 600, 1300
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    base = np.zeros((H, W, 3), np.float32)
    base += np.array([0.03, 0.035, 0.09])
    for cx, cy, r, col in [(150, 350, 420, (0.25, 0.18, 0.55)), (480, 900, 520, (0.06, 0.22, 0.48)),
                           (300, 1250, 380, (0.35, 0.10, 0.30))]:
        g = np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * r * r))[..., None]
        base += g * np.array(col)
    base += (np.random.default_rng(3).random((H, W, 1)) - 0.5) * 0.01
    Image.fromarray((np.clip(base, 0, 1) ** (1 / 1.2) * 255).astype(np.uint8)).save(os.path.join(OUT, 'wallpaper.png'))


def photos():
    # Blurry "photos" for polaroids: friends at night, a beach, a mom-and-kid shot, as color fields.
    palettes = [[(40, 30, 60), (220, 160, 110), (250, 210, 170), (90, 60, 120)],
                [(120, 170, 210), (230, 220, 190), (40, 90, 130), (250, 240, 220)],
                [(70, 110, 60), (220, 190, 160), (40, 40, 40), (180, 150, 120)],
                [(200, 120, 80), (60, 40, 40), (240, 200, 150), (30, 30, 50)]]
    for k, pal in enumerate(palettes):
        im = Image.new('RGB', (300, 300), pal[0]); d = ImageDraw.Draw(im)
        d.rectangle([0, 180, 300, 300], fill=pal[2])
        for _ in range(4):
            cx, cy = R.randint(40, 260), R.randint(80, 220)
            d.ellipse([cx - 28, cy - 34, cx + 28, cy + 30], fill=pal[1])
            d.rectangle([cx - 40, cy + 30, cx + 40, cy + 150], fill=pal[3])
        im = im.filter(ImageFilter.GaussianBlur(7))
        frame = Image.new('RGB', (340, 410), (236, 232, 222)); frame.paste(im, (20, 20))
        frame.save(os.path.join(OUT, f'polaroid{k}.png'))


def scribble(name, col, seed):
    # Sticky note with pen strokes that read as handwriting at a distance but never as words.
    rr = random.Random(seed)
    im = Image.new('RGB', (400, 400), col); d = ImageDraw.Draw(im)
    for line in range(rr.randint(3, 5)):
        x, y = 40, 70 + line * 62
        pts = []
        while x < rr.randint(220, 350):
            pts.append((x, y + rr.uniform(-9, 9))); x += rr.uniform(5, 11)
        d.line(pts, fill=(20, 30, 70), width=4, joint='curve')
    if rr.random() < 0.6:
        d.ellipse([250, 40, 370, 110], outline=(180, 20, 30), width=4)
    im.filter(ImageFilter.GaussianBlur(0.6)).save(os.path.join(OUT, name))


def cover():
    # Textbook cover: two-tone block design, no title.
    im = Image.new('RGB', (800, 1000), (24, 54, 92)); d = ImageDraw.Draw(im)
    d.rectangle([0, 620, 800, 1000], fill=(232, 228, 216))
    for i in range(14):
        a = i / 14 * math.pi
        d.line([(400, 640), (400 + 900 * math.cos(a), 640 - 900 * math.sin(a))], fill=(34, 70, 116), width=18)
    d.rectangle([60, 700, 560, 740], fill=(24, 54, 92)); d.rectangle([60, 770, 380, 790], fill=(120, 120, 120))
    d.rectangle([0, 600, 800, 620], fill=(230, 160, 30))
    im.save(os.path.join(OUT, 'cover.png'))


def tag():
    # Plastic name tag: store-color stripe, blank white field with a smudged marker name.
    im = Image.new('RGB', (600, 200), (250, 250, 248)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 600, 56], fill=(18, 96, 62)); d.rectangle([40, 18, 260, 38], fill=(236, 236, 230))
    pts = [(120 + i * 7, 130 + 14 * math.sin(i * 0.9)) for i in range(48)]
    d.line(pts, fill=(15, 15, 18), width=9, joint='curve')
    im.filter(ImageFilter.GaussianBlur(0.8)).save(os.path.join(OUT, 'nametag.png'))


def can_print(name, a, b):
    # Energy-drink wrap: dark can, one hard color slash, no text.
    W, H = 1024, 512
    im = Image.new('RGB', (W, H), a); d = ImageDraw.Draw(im)
    for k in range(2):
        off = k * W // 2
        d.polygon([(off + 120, H), (off + 260, H), (off + 420, 0), (off + 280, 0)], fill=b)
        d.polygon([(off + 300, H), (off + 330, H), (off + 490, 0), (off + 460, 0)], fill=b)
    im.save(os.path.join(OUT, name))


def cup_print():
    W, H = 1024, 256
    im = Image.new('RGB', (W, H), (240, 238, 232)); d = ImageDraw.Draw(im)
    d.rectangle([0, 70, W, 170], fill=(196, 40, 34))
    d.rectangle([0, 176, W, 184], fill=(230, 170, 40))
    for k in range(3):
        x = 80 + k * 340
        d.ellipse([x, 90, x + 120, 150], fill=(250, 200, 70))
    im.save(os.path.join(OUT, 'cup.png'))


page(); wallpaper(); photos(); cover(); tag(); cup_print()
scribble('note_y.png', (246, 226, 92), 1); scribble('note_p.png', (246, 150, 180), 2); scribble('note_b.png', (130, 200, 236), 3)
can_print('can_a.png', (18, 18, 20), (120, 220, 40)); can_print('can_b.png', (230, 232, 236), (20, 90, 200))
print('ok')
