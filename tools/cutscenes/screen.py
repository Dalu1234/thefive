# Draws the phone's screen (lock-screen style thread) as a texture.
import sys, json
from PIL import Image, ImageDraw, ImageFont, ImageFilter
thread = json.loads(sys.argv[1]); out = sys.argv[2]
W, H = 540, 1170
im = Image.new('RGB', (W, H), (6, 10, 14))
d = ImageDraw.Draw(im)
def font(sz, bold=False):
    for f in (('segoeuib.ttf' if bold else 'segoeui.ttf'), 'arial.ttf'):
        try: return ImageFont.truetype('C:/Windows/Fonts/' + f, sz)
        except Exception: pass
    return ImageFont.load_default()
# soft wallpaper glow
g = Image.new('RGB', (W, H), (0, 0, 0)); gd = ImageDraw.Draw(g)
gd.ellipse((-200, 500, 700, 1400), fill=(10, 40, 48)); g = g.filter(ImageFilter.GaussianBlur(120))
im = Image.blend(im, g, 0.8); d = ImageDraw.Draw(im)
d.text((W // 2, 120), 'Monday', font=font(44, True), fill=(200, 215, 218), anchor='mm')
d.text((W // 2, 172), 'Notification Center', font=font(28), fill=(130, 150, 155), anchor='mm')
y = 250
for m in thread['messages']:
    if m['from'] == 'system':
        d.text((W // 2, y + 18), m['text'], font=font(26), fill=(140, 160, 165), anchor='mm'); y += 56; continue
    # notification card
    words = m['text'].split(); lines = []; cur = ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if d.textlength(t, font=font(40)) > W - 140: lines.append(cur); cur = w
        else: cur = t
    lines.append(cur)
    h = 78 + 52 * len(lines)
    d.rounded_rectangle((30, y, W - 30, y + h), 28, fill=(36, 44, 50) if m['from'] == 'them' else (24, 60, 70))
    d.text((60, y + 22), thread['title'] if m['from'] == 'them' else 'You', font=font(28, True), fill=(235, 240, 240))
    d.text((W - 60, y + 22), 'now', font=font(24), fill=(150, 165, 170), anchor='ra')
    for i, ln in enumerate(lines):
        d.text((60, y + 66 + i * 52), ln, font=font(40), fill=(215, 222, 224))
    y += h + 20
im.save(out)
