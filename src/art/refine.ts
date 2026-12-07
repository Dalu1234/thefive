import { makeCanvas } from './pixel';
import { bayer } from './shade';

/**
 * Takes low-resolution art (drawn at 1/3 size) up to the game's native pixel density:
 * a Scale3x pass rounds the stair-steps into clean curves, then a finishing pass adds
 * rim light, soft shading, grain and (for backdrops) a light gradient, vignette and bloom.
 */

function scale3x(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const sdata = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const s = new Uint32Array(sdata.buffer.slice(0));
  const out = makeCanvas(w * 3, h * 3);
  const octx = out.getContext('2d')!;
  const oimg = octx.createImageData(w * 3, h * 3);
  const o = new Uint32Array(oimg.data.buffer);
  const at = (x: number, y: number) => s[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const A = at(x - 1, y - 1);
      const B = at(x, y - 1);
      const C = at(x + 1, y - 1);
      const D = at(x - 1, y);
      const E = at(x, y);
      const F = at(x + 1, y);
      const G = at(x - 1, y + 1);
      const H = at(x, y + 1);
      const I = at(x + 1, y + 1);
      let p = [E, E, E, E, E, E, E, E, E];
      if (B !== H && D !== F) {
        p = [
          D === B ? D : E,
          (D === B && E !== C) || (B === F && E !== A) ? B : E,
          B === F ? F : E,
          (D === B && E !== G) || (D === H && E !== A) ? D : E,
          E,
          (B === F && E !== I) || (H === F && E !== C) ? F : E,
          D === H ? D : E,
          (D === H && E !== I) || (H === F && E !== G) ? H : E,
          H === F ? F : E,
        ];
      }
      for (let k = 0; k < 9; k += 1) o[(y * 3 + Math.floor(k / 3)) * w * 3 + x * 3 + (k % 3)] = p[k];
    }
  }
  octx.putImageData(oimg, 0, 0);
  return out;
}

function hash(x: number, y: number): number {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function refine(src: HTMLCanvasElement): HTMLCanvasElement {
  const big = scale3x(scale1(src));
  const w = big.width;
  const h = big.height;
  const ctx = big.getContext('2d')!;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const srcA = new Uint8ClampedArray(d);
  const alpha = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : srcA[(y * w + x) * 4 + 3]);
  const lum = (i: number) => srcA[i] * 0.3 + srcA[i + 1] * 0.59 + srcA[i + 2] * 0.11;
  const backdrop = srcA[3] !== 0 && srcA[(w - 1) * 4 + 3] !== 0 && srcA[(h - 1) * w * 4 + 3] !== 0 && w > 200;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      if (srcA[i + 3] === 0) continue;
      let k = 1;
      let warm = 0;
      // Bevel where two colours meet: the pixel just under/right of a darker neighbour catches
      // light, the one above/left of a darker neighbour falls into shade.
      const me = lum(i);
      if (y > 0 && x > 0) {
        const up = lum(i - w * 4);
        const left = lum(i - 4);
        if (srcA[i - w * 4 + 3] !== 0 && up < me - 26 && up < 90) {
          k *= 1.1;
          warm += 4;
        }
        if (srcA[i - 4 + 3] !== 0 && left < me - 26 && left < 90) k *= 1.06;
      }
      if (y < h - 1 && x < w - 1) {
        const dn = lum(i + w * 4);
        const rt = lum(i + 4);
        if (srcA[i + w * 4 + 3] !== 0 && dn < me - 26 && dn < 90) k *= 0.88;
        if (srcA[i + 4 + 3] !== 0 && rt < me - 26 && rt < 90) k *= 0.92;
      }
      if (!backdrop) {
        // Sprites: rim light on the upper-left silhouette, shade on the lower-right
        if (alpha(x - 1, y) === 0 || alpha(x, y - 1) === 0) k *= 1.12;
        else if (alpha(x + 1, y) === 0 || alpha(x, y + 1) === 0) k *= 0.82;
        else if (alpha(x + 2, y) === 0 || alpha(x, y + 2) === 0) k *= 0.93;
      }
      // Grain: fine, deterministic, stronger on mid-tones
      const n = hash(x, y);
      if (me > 40 && me < 235) {
        if (n > 0.93) k *= 1.07;
        else if (n < 0.07) k *= 0.93;
        else if (bayer(x, y) > 0.9 && n > 0.5) k *= 0.97;
      }
      if (backdrop) {
        // Light falls from the upper left; corners sink into a cool vignette
        const lx = x / w;
        const ly = y / h;
        const light = 1.1 - (lx * 0.5 + ly * 0.7) * 0.22;
        const dx = lx - 0.5;
        const dy = ly - 0.5;
        const v = Math.max(0, dx * dx + dy * dy - 0.12) * 1.5;
        const steps = 6;
        const q = Math.floor((light - v) * steps + bayer(x, y)) / steps;
        k *= Math.max(0.55, Math.min(1.15, q));
        if (v > 0.05) warm -= 5;
      }
      d[i] = Math.max(0, Math.min(255, srcA[i] * k + warm));
      d[i + 1] = Math.max(0, Math.min(255, srcA[i + 1] * k + warm * 0.5));
      d[i + 2] = Math.max(0, Math.min(255, srcA[i + 2] * (k < 1 ? k + (1 - k) * 0.25 : k) - warm * 0.5));
    }
  }
  ctx.putImageData(img, 0, 0);

  if (backdrop && typeof ctx.filter === 'string') {
    const glow = makeCanvas(w, h);
    const g = glow.getContext('2d')!;
    g.drawImage(big, 0, 0);
    const gi = g.getImageData(0, 0, w, h);
    for (let i = 0; i < gi.data.length; i += 4) {
      const l = (gi.data[i] * 0.3 + gi.data[i + 1] * 0.59 + gi.data[i + 2] * 0.11) / 255;
      const k = Math.max(0, (l - 0.78) / 0.22);
      gi.data[i] *= k;
      gi.data[i + 1] *= k * 0.92;
      gi.data[i + 2] *= k * 0.75;
    }
    g.putImageData(gi, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.4;
    ctx.filter = 'blur(6px)';
    ctx.drawImage(glow, 0, 0);
    ctx.restore();
  }
  return big;
}

/** Copies the source so the original canvas is never mutated. */
function scale1(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height);
  c.getContext('2d')!.drawImage(src, 0, 0);
  return c;
}
