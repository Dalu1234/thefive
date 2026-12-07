import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Every sprite we draw in code must keep a transparent border: anything that touches the
 * canvas edge loses its outline on that side and reads as "cut off" once it is scaled up.
 *
 * Tests run in plain Node (no DOM, no node-canvas), so this file brings a tiny software
 * canvas that implements just the 2D-context calls the art modules use: integer fillRect /
 * clearRect with source-over blending, translate / setTransform, get/putImageData and a 1:1
 * drawImage. Anything else throws, so an unsupported call shows up as a failure, not a pass.
 */

type RGBA = [number, number, number, number];

function parseColor(style: string): RGBA {
  const s = style.trim();
  if (s.startsWith('#')) {
    const hex = s.length === 4 ? [...s.slice(1)].map((c) => c + c).join('') : s.slice(1);
    const n = parseInt(hex.slice(0, 6), 16);
    const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
  }
  const m = /^rgba?\(([^)]+)\)$/.exec(s);
  if (m) {
    const [r, g, b, a = '1'] = m[1].split(',').map((p) => p.trim());
    return [Number(r), Number(g), Number(b), Number(a)];
  }
  throw new Error(`fake canvas: unsupported colour "${style}"`);
}

class FakeImageData {
  constructor(
    public width: number,
    public height: number,
    public data = new Uint8ClampedArray(width * height * 4),
  ) {}
}

class FakeContext {
  fillStyle = '#000000';
  globalAlpha = 1;
  imageSmoothingEnabled = true;
  globalCompositeOperation = 'source-over';
  private tx = 0;
  private ty = 0;
  private stack: Array<[number, number, number, string]> = [];

  constructor(readonly canvas: FakeCanvas) {}

  translate(x: number, y: number): void {
    this.tx += x;
    this.ty += y;
  }

  setTransform(_a: number, _b: number, _c: number, _d: number, e: number, f: number): void {
    this.tx = e;
    this.ty = f;
  }

  save(): void {
    this.stack.push([this.tx, this.ty, this.globalAlpha, this.fillStyle]);
  }

  restore(): void {
    const top = this.stack.pop();
    if (top) [this.tx, this.ty, this.globalAlpha, this.fillStyle] = top;
  }

  private blend(i: number, [r, g, b, a]: RGBA): void {
    const d = this.canvas.data;
    const sa = a * this.globalAlpha;
    if (sa <= 0) return;
    const da = d[i + 3] / 255;
    const oa = sa + da * (1 - sa);
    d[i] = (r * sa + d[i] * da * (1 - sa)) / oa;
    d[i + 1] = (g * sa + d[i + 1] * da * (1 - sa)) / oa;
    d[i + 2] = (b * sa + d[i + 2] * da * (1 - sa)) / oa;
    d[i + 3] = oa * 255;
  }

  private rect(x: number, y: number, w: number, h: number, each: (i: number) => void): void {
    const { width, height } = this.canvas;
    const x0 = Math.max(0, Math.round(x + this.tx));
    const y0 = Math.max(0, Math.round(y + this.ty));
    const x1 = Math.min(width, Math.round(x + this.tx + w));
    const y1 = Math.min(height, Math.round(y + this.ty + h));
    for (let yy = y0; yy < y1; yy += 1) for (let xx = x0; xx < x1; xx += 1) each((yy * width + xx) * 4);
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    const color = parseColor(this.fillStyle);
    this.rect(x, y, w, h, (i) => this.blend(i, color));
  }

  clearRect(x: number, y: number, w: number, h: number): void {
    this.rect(x, y, w, h, (i) => this.canvas.data.fill(0, i, i + 4));
  }

  createImageData(w: number, h: number): FakeImageData {
    return new FakeImageData(w, h);
  }

  getImageData(x: number, y: number, w: number, h: number): FakeImageData {
    const out = new FakeImageData(w, h);
    for (let yy = 0; yy < h; yy += 1) {
      const from = ((y + yy) * this.canvas.width + x) * 4;
      out.data.set(this.canvas.data.subarray(from, from + w * 4), yy * w * 4);
    }
    return out;
  }

  putImageData(img: FakeImageData, x: number, y: number): void {
    for (let yy = 0; yy < img.height; yy += 1) {
      const to = ((y + yy) * this.canvas.width + x) * 4;
      this.canvas.data.set(img.data.subarray(yy * img.width * 4, (yy + 1) * img.width * 4), to);
    }
  }

  drawImage(src: FakeCanvas, dx: number, dy: number, ...rest: number[]): void {
    if (rest.length) throw new Error('fake canvas: only 1:1 drawImage is supported');
    for (let y = 0; y < src.height; y += 1) {
      for (let x = 0; x < src.width; x += 1) {
        const tx = Math.round(dx + this.tx) + x;
        const ty = Math.round(dy + this.ty) + y;
        if (tx < 0 || ty < 0 || tx >= this.canvas.width || ty >= this.canvas.height) continue;
        const s = (y * src.width + x) * 4;
        const d = src.data;
        this.blend((ty * this.canvas.width + tx) * 4, [d[s], d[s + 1], d[s + 2], d[s + 3] / 255]);
      }
    }
  }
}

class FakeCanvas {
  private w = 300;
  private h = 150;
  data = new Uint8ClampedArray(this.w * this.h * 4);
  private ctx = new FakeContext(this);

  get width(): number {
    return this.w;
  }
  set width(v: number) {
    this.w = v;
    this.data = new Uint8ClampedArray(this.w * this.h * 4);
  }
  get height(): number {
    return this.h;
  }
  set height(v: number) {
    this.h = v;
    this.data = new Uint8ClampedArray(this.w * this.h * 4);
  }

  getContext(): FakeContext {
    return new Proxy(this.ctx, {
      get(target, prop, receiver) {
        if (!(prop in target)) throw new Error(`fake canvas: ${String(prop)} is not implemented`);
        return Reflect.get(target, prop, receiver);
      },
    });
  }
}

/**
 * Art that is meant to run edge to edge. Everything else must leave the canvas border clear.
 */
const FULL_BLEED: Array<[RegExp, string]> = [
  // Minigame backdrops fill the whole play area behind the props, like a painted wall.
  [/^mgbg-/, 'full-screen minigame background'],
  // The title backdrop is the whole 512x384 screen.
  [/^title-bg$/, 'full-screen title background'],
];

const allowed = (key: string) => FULL_BLEED.some(([re]) => re.test(key));

/** Which sides of the canvas have an opaque pixel on them ('' when the border is clear). */
function touchedEdges(canvas: FakeCanvas): string {
  const { width: w, height: h, data } = canvas;
  const a = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 0;
  let top = false;
  let bottom = false;
  let left = false;
  let right = false;
  for (let x = 0; x < w; x += 1) {
    top ||= a(x, 0);
    bottom ||= a(x, h - 1);
  }
  for (let y = 0; y < h; y += 1) {
    left ||= a(0, y);
    right ||= a(w - 1, y);
  }
  return `${top ? 'top ' : ''}${bottom ? 'bottom ' : ''}${left ? 'left ' : ''}${right ? 'right' : ''}`.trim();
}

const sprites = new Map<string, () => HTMLCanvasElement>();

beforeAll(async () => {
  (globalThis as unknown as { document: unknown }).document = { createElement: () => new FakeCanvas() };
  const [{ MINIGAME_ART }, { JOB_ART }, { TITLE_ART }, { HUD_ICONS }, { decorCanvas, decorSeed }, { ROOMS }] = await Promise.all([
    import('../src/art/minigameArt'),
    import('../src/art/jobArt'),
    import('../src/art/titleArt'),
    import('../src/art/hudIcons'),
    import('../src/art/decor'),
    import('../src/data/rooms'),
  ]);
  for (const registry of [MINIGAME_ART, JOB_ART, TITLE_ART, HUD_ICONS]) {
    for (const [key, draw] of Object.entries(registry)) sprites.set(key, draw);
  }
  for (const [roomId, room] of Object.entries(ROOMS)) {
    room.decor.forEach((d, i) => {
      for (const night of [false, true]) {
        sprites.set(`decor:${roomId}-${i}-${d.kind}${night ? '-night' : ''}`, () => decorCanvas(d, decorSeed(roomId, i), night));
      }
    });
  }
});

describe('procedural sprites', () => {
  it('covers every icon family', () => {
    const keys = [...sprites.keys()];
    for (const prefix of ['mg-', 'job-', 'emote-', 'fx-', 'icon-', 'title-cloud-', 'decor:']) {
      expect(keys.some((k) => k.startsWith(prefix)), prefix).toBe(true);
    }
    expect(keys).toContain('marker');
  });

  it('keeps a transparent border so outlines wrap the whole shape', () => {
    const clipped: string[] = [];
    for (const [key, draw] of sprites) {
      if (allowed(key)) continue;
      const canvas = draw() as unknown as FakeCanvas;
      const edges = touchedEdges(canvas);
      if (edges) clipped.push(`${key} (${canvas.width}x${canvas.height}): ${edges}`);
    }
    expect(clipped, `art touching the canvas edge:\n${clipped.join('\n')}`).toEqual([]);
  });

  it('has an outline on every side of the latte (the icon that started this)', () => {
    const canvas = sprites.get('mg-latte')!() as unknown as FakeCanvas;
    const { width: w, height: h, data } = canvas;
    const opaque = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 0;
    // The outermost opaque pixel on each side is the dark outline colour, not art.
    const isOutline = (x: number, y: number) => data[(y * w + x) * 4] < 80 && data[(y * w + x) * 4 + 1] < 80;
    const mid = Math.floor(h * 0.8);
    let x = w - 1;
    while (x > 0 && !opaque(x, mid)) x -= 1;
    expect(isOutline(x, mid)).toBe(true);
    let y = h - 1;
    while (y > 0 && !opaque(Math.floor(w / 2), y)) y -= 1;
    expect(isOutline(Math.floor(w / 2), y)).toBe(true);
  });
});
