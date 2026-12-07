import sys, numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1], sys.argv[2]
moon = tuple(float(v) for v in sys.argv[3].split(',')) if len(sys.argv) > 3 and sys.argv[3] != 'none' else None
soft = len(sys.argv) > 5 and sys.argv[5] == 'soft'  # cx,cy,r in px
im = Image.open(src).convert('RGB')
H, W = im.size[1], im.size[0]
a = np.asarray(im).astype(np.float32) / 255
rng = np.random.default_rng(7)

def box(x, r):
    # mean over (2r+1)^2 via integral image, edge-clamped
    p = np.pad(x, ((r + 1, r), (r + 1, r)) + ((0, 0),) * (x.ndim - 2), mode='edge')
    c = p.cumsum(0).cumsum(1)
    k = 2 * r + 1
    return (c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]) / (k * k)

def kuwahara(img, r):
    lum = img @ np.array([0.299, 0.587, 0.114], np.float32)
    m = box(img, r); m2 = box(lum, r); s2 = box(lum * lum, r)
    var = s2 - m2 ** 2
    best = None; bv = None
    for dy in (-r, r):
        for dx in (-r, r):
            def sh(x):
                return np.roll(np.roll(x, dy // 2 + (1 if dy > 0 else -1) * 0, 0), dx // 2, 1)
            mm = np.roll(np.roll(m, dy // 2, 0), dx // 2, 1)
            vv = np.roll(np.roll(var, dy // 2, 0), dx // 2, 1)
            if best is None: best, bv = mm.copy(), vv.copy()
            else:
                sel = vv < bv
                best[sel] = mm[sel]; bv[sel] = vv[sel]
    return best

def blur(x, r):
    return np.asarray(Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255

# 1. Paint: two Kuwahara passes, coarse then fine, mixed.
if soft:
    p = a.copy()
else:
    p = kuwahara(a, 4)
    p = 0.6 * kuwahara(p, 2) + 0.4 * p
    p = blur(p, 0.7)

# 2. Brush strokes that orbit the moon: line-integral convolution of noise along a swirl field.
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
if moon:
    cx, cy, mr = moon
    dx, dy = xx - cx, (yy - cy) * 1.15
    d = np.hypot(dx, dy) + 1e-3
    tx, ty = -dy / d, dx / d          # tangent to circles around the moon
    # twist a little so strokes spiral
    tx, ty = tx * 0.92 + dx / d * 0.25, ty * 0.92 + dy / d * 0.25
else:
    tx, ty = np.ones_like(xx), np.zeros_like(xx)
noise = rng.random((H, W)).astype(np.float32)
noise = blur(np.repeat(noise[..., None], 3, 2), 2.2)[..., 0]
big = blur(np.repeat(rng.random((H, W)).astype(np.float32)[..., None], 3, 2), 40)[..., 0]
big = np.clip((big - big.mean()) / (big.std() + 1e-6) * 0.5 + 0.5, 0, 1)
acc = np.zeros((H, W), np.float32)
for sgn in (1, -1):
    px, py = xx.copy(), yy.copy()
    for i in range(16):
        px += sgn * tx[np.clip(py.astype(int), 0, H - 1), np.clip(px.astype(int), 0, W - 1)] * 1.6
        py += sgn * ty[np.clip(py.astype(int), 0, H - 1), np.clip(px.astype(int), 0, W - 1)] * 1.6
        acc += noise[np.clip(py.astype(int), 0, H - 1), np.clip(px.astype(int), 0, W - 1)]
lic = acc / 32
lic = (lic - lic.mean()) / (lic.std() + 1e-6)
# only in the sky and on the moon, not on her or the water
lum = p @ np.array([0.299, 0.587, 0.114], np.float32)
horizon = int(sys.argv[4]) if len(sys.argv) > 4 else int(H * 0.79)
skymask = (yy < horizon).astype(np.float32) * np.clip((lum - 0.03) * 12, 0, 1) * (0.3 + 0.7 * big)
if moon: skymask *= np.clip((np.hypot(xx - cx, yy - cy) - mr - 3) / 10, 0.45, 1)
skymask = blur(np.repeat(skymask[..., None], 3, 2), 2)[..., 0]
if moon: p = p * (1 + lic[..., None] * 0.09 * skymask[..., None])

# 3. Bloom from the moon and the lit water.
bright = np.clip((p - 0.45) * 2.2, 0, 1)
p = p + blur(bright, 18) * np.array([1.0, 0.35, 0.2]) * 0.55 + blur(bright, 60) * np.array([0.9, 0.25, 0.15]) * 0.35

# 4. Grade: teal in the shadows, warm in the highs, crush a little.
l = (p @ np.array([0.299, 0.587, 0.114], np.float32))[..., None]
p = p + (1 - l) ** 3 * np.array([-0.01, 0.025, 0.03]) + l ** 2 * np.array([0.04, 0.0, -0.03])
p = np.clip((p - 0.015) * 1.06, 0, 1)
# Low fog over the water line.
fog = np.exp(-((yy - horizon) / 11) ** 2)[..., None] * np.array([0.12, 0.3, 0.28])
p = 1 - (1 - p) * (1 - fog * 0.35)
# Vignette.
v = np.clip(1 - (((xx - W * 0.45) / W) ** 2 + ((yy - H * 0.55) / H) ** 2) * 1.5, 0, 1) ** 1.2
p = p * (0.35 + 0.65 * v[..., None])
Image.fromarray((np.clip(p, 0, 1) * 255).astype(np.uint8)).save(out)
print('POST', out)
