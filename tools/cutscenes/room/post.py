# Film finish for rendered frames: halation on practicals, slight lens CA, vignette, cool shadow lift, grain.
# Usage: python post.py <in dir> <out dir> [grain=0.018] [poster frame number]
import os, sys, glob
import numpy as np
from PIL import Image, ImageFilter

src, dst = sys.argv[1], sys.argv[2]
GRAIN = float(sys.argv[3]) if len(sys.argv) > 3 else 0.018
os.makedirs(dst, exist_ok=True)
files = sorted(glob.glob(os.path.join(src, '*.png')))
files = [f for f in files if os.path.getsize(f) > 0]
# Shots rendered on every 2nd frame (slow, static moves): rebuild the in-between frames as 50/50 blends.
nums = {int(os.path.basename(f)[:4]): f for f in files}
last = max(nums)
if len(nums) < last:
    tmp = os.path.join(dst, '_fill'); os.makedirs(tmp, exist_ok=True)
    for n in range(1, last + 1):
        if n in nums:
            continue
        a_, b_ = nums.get(n - 1), nums.get(n + 1)
        if a_ and b_:
            im = Image.blend(Image.open(a_).convert('RGB'), Image.open(b_).convert('RGB'), 0.5)
        else:
            im = Image.open(a_ or b_).convert('RGB')
        pth = os.path.join(tmp, f'{n:04d}.png'); im.save(pth, compress_level=1); nums[n] = pth
    files = [nums[n] for n in sorted(nums)]
H, W = 768, 1024
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
r = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2) / np.sqrt(2)
vig = (1 - 0.32 * r ** 2.2)[..., None]


def ca(im, k):
    """Scale a channel about the centre by k (lateral chromatic aberration)."""
    w, h = im.size
    big = im.resize((round(w * k), round(h * k)), Image.BICUBIC)
    bw, bh = big.size
    return big.crop(((bw - w) // 2, (bh - h) // 2, (bw - w) // 2 + w, (bh - h) // 2 + h))


for i, f in enumerate(files):
    im = Image.open(f).convert('RGB')
    rch, gch, bch = im.split()
    im = Image.merge('RGB', (ca(rch, 1.0010), gch, ca(bch, 0.9990)))
    a = np.asarray(im).astype(np.float32) / 255.0
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    # halation: bright cores bleed a warm-red glow, like light scattering back through film
    hi = np.clip((lum - 0.70) / 0.30, 0, 1)[..., None] * a
    hi_im = Image.fromarray((hi * 255).astype(np.uint8))
    g1 = np.asarray(hi_im.filter(ImageFilter.GaussianBlur(6))).astype(np.float32) / 255
    g2 = np.asarray(hi_im.filter(ImageFilter.GaussianBlur(22))).astype(np.float32) / 255
    a = a + g1 * np.array([0.12, 0.05, 0.03]) + g2 * np.array([0.09, 0.045, 0.035])
    # cool lift in the deepest shadows so blacks are never dead flat
    a = a + np.array([0.010, 0.012, 0.018]) * (1 - np.clip(a / 0.25, 0, 1)) ** 3
    a = a * vig
    # grain: luma-weighted, slightly soft, new every frame
    rng = np.random.default_rng(1000 + i)
    n = rng.normal(0, 1, (H, W)).astype(np.float32)
    n = np.asarray(Image.fromarray(((n * 0.25 + 0.5).clip(0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.55))).astype(np.float32) / 255
    n = (n - 0.5) / 0.25 * 0.7
    lum2 = a.mean(axis=2, keepdims=True)
    a = a + n[..., None] * GRAIN * (0.55 + 0.6 * np.sqrt(np.clip(lum2, 0, 1)))
    out = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(out).save(os.path.join(dst, os.path.basename(f)), compress_level=1)
import shutil
shutil.rmtree(os.path.join(dst, '_fill'), ignore_errors=True)
print('post', len(files), 'frames ->', dst)
