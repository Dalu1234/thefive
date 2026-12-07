import Phaser from 'phaser';
import { ROOMS, type RoomId } from '../data/rooms';
import type { ThemeName } from './paintRoom';
import { makeCanvas } from './pixel';
import { bayer, hexToRgb } from './shade';

/**
 * Baked, banded lighting. Each room gets two full-screen layers drawn above the
 * characters: a MULTIPLY layer (ambient colour, vignette, occlusion, light pools)
 * and an ADD layer (glow). Both are quantised into a few bands with ordered
 * dithering, so the light reads as pixel art instead of a smooth gradient, and
 * characters walk through the same light as the room.
 */

type RGB = [number, number, number];

interface PointLight {
  kind: 'point';
  x: number;
  y: number;
  r: number;
  color: string;
  strength: number;
  glow?: number;
}

interface ShaftLight {
  kind: 'shaft';
  x0: number;
  x1: number;
  top: number;
  length: number;
  slant: number;
  color: string;
  strength: number;
  glow?: number;
}

type Light = PointLight | ShaftLight;

interface Mood {
  ambient: string;
  shadow: string;
  vignette: number;
  occlusion: number;
}

const MOODS: Record<ThemeName, Mood> = {
  // Ambient is a cool, slightly dim wash; sunlight and lamps then punch warm pools through it.
  morning: { ambient: '#d6c0c2', shadow: '#5a4470', vignette: 0.8, occlusion: 0.6 },
  day: { ambient: '#d2d3da', shadow: '#55577c', vignette: 0.7, occlusion: 0.55 },
  cafe: { ambient: '#dcb8a2', shadow: '#523650', vignette: 0.85, occlusion: 0.6 },
  night: { ambient: '#56649c', shadow: '#191c3c', vignette: 0.75, occlusion: 0.6 },
};

const WARM = '#ffd9a0';
const SUN = '#fff0c8';
const MOON = '#9fb6ff';

function lightsFor(roomId: RoomId, theme: ThemeName): Light[] {
  const room = ROOMS[roomId];
  const wallH = room.wallH;
  const night = theme === 'night';
  const lights: Light[] = [];

  for (const item of room.furniture) {
    if (item.kind === 'window') {
      lights.push({
        kind: 'shaft',
        x0: item.x + 2,
        x1: item.x + item.w - 2,
        top: wallH,
        length: night ? 100 : 210,
        slant: night ? 70 : 100,
        color: night ? MOON : SUN,
        strength: night ? 0.34 : 1,
        glow: night ? 0.14 : 0.18,
      });
      // the window itself glows
      lights.push({
        kind: 'point',
        x: item.x + item.w / 2,
        y: Math.max(58, item.y + 22) + 26,
        r: item.w * 0.75,
        color: night ? MOON : SUN,
        strength: night ? 0.25 : 0.6,
        glow: night ? 0.12 : 0.3,
      });
      // sunlight bouncing off the floor where the shaft lands
      if (!night) {
        lights.push({ kind: 'point', x: item.x + item.w / 2 + 40, y: wallH + 70, r: 130, color: '#ffe2b0', strength: 0.45 });
      }
    }
    if (item.kind === 'lamp') {
      lights.push({ kind: 'point', x: item.x + 8, y: item.y + 8, r: night ? 96 : 54, color: WARM, strength: night ? 0.95 : 0.45, glow: night ? 0.4 : 0.15 });
    }
    if (item.kind === 'laptop' && night) {
      lights.push({ kind: 'point', x: item.x + 13, y: item.y + 6, r: 62, color: '#8fd0ff', strength: 0.6, glow: 0.25 });
    }
  }

  for (const d of room.decor) {
    if (d.kind === 'floorlamp') {
      lights.push({ kind: 'point', x: d.x + 7, y: d.y - d.rise + 16, r: night ? 110 : 60, color: WARM, strength: night ? 1 : 0.5, glow: night ? 0.45 : 0.2 });
    }
    if (d.kind === 'tv') {
      lights.push({ kind: 'point', x: d.x + 22, y: d.y - 8, r: night ? 70 : 34, color: '#9fd8ff', strength: night ? 0.7 : 0.3, glow: night ? 0.3 : 0.12 });
    }
  }

  if (roomId === 'dorm') {
    for (let x = 14; x < 500; x += 14) {
      const sag = Math.round(Math.sin(((x - 12) / 56) * Math.PI) ** 2 * 6);
      const c = ['#ffd36b', '#ff8f7a', '#9fe3c4', '#ffb8d0', '#a8c8ff'][(x / 14) % 5];
      lights.push({ kind: 'point', x, y: 60 + sag, r: night ? 22 : 9, color: c, strength: night ? 0.55 : 0.2, glow: night ? 0.35 : 0.12 });
    }
    if (night) lights.push({ kind: 'point', x: 471, y: 214, r: 34, color: WARM, strength: 0.4, glow: 0.15 });
  }
  if (roomId === 'classroom') {
    lights.push({ kind: 'point', x: 256, y: 210, r: 300, color: '#fffbea', strength: 0.3 });
  }
  if (roomId === 'cafe') {
    for (const lx of [184, 228, 288]) {
      lights.push({ kind: 'point', x: lx, y: 80, r: 86, color: WARM, strength: 0.7, glow: 0.35 });
      lights.push({ kind: 'point', x: lx, y: 150, r: 80, color: WARM, strength: 0.6 });
    }
    lights.push({ kind: 'point', x: 110, y: 140, r: 110, color: WARM, strength: 0.5 });
  }
  if (roomId === 'library') {
    for (const sx of [96, 256, 420]) lights.push({ kind: 'point', x: sx, y: 64, r: 74, color: WARM, strength: 0.7, glow: 0.35 });
  }
  return lights;
}

function intensity(light: Light, x: number, y: number): number {
  if (light.kind === 'point') {
    const dx = x - light.x;
    const dy = (y - light.y) * 1.25;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= light.r) return 0;
    const t = 1 - d / light.r;
    return t * t;
  }
  if (y < light.top || y > light.top + light.length) return 0;
  const t = (y - light.top) / light.length;
  const left = light.x0 + t * light.slant;
  const right = light.x1 + t * light.slant;
  if (x < left - 3 || x > right + 3) return 0;
  const edge = Math.min(x - (left - 3), right + 3 - x) / 6;
  return Math.min(1, edge) * (1 - t) * (1 - t * 0.3);
}

function band(value: number, steps: number, x: number, y: number): number {
  const v = Math.max(0, Math.min(1, value)) * steps;
  return Math.min(steps, Math.floor(v + bayer(x, y) * 0.999)) / steps;
}

export function buildLighting(roomId: RoomId, theme: ThemeName): { mul: HTMLCanvasElement; add: HTMLCanvasElement } {
  const room = ROOMS[roomId];
  const mood = MOODS[theme];
  const lights = lightsFor(roomId, theme);
  const ambient = hexToRgb(mood.ambient);
  const shadow = hexToRgb(mood.shadow);
  const colors = lights.map((l) => hexToRgb(l.color));
  const solids = [...room.furniture.filter((f) => f.solid), ...room.decor.filter((d) => d.solid)];

  const mul = makeCanvas(512, 384);
  const add = makeCanvas(512, 384);
  const mctx = mul.getContext('2d')!;
  const actx = add.getContext('2d')!;
  const mdata = mctx.createImageData(512, 384);
  const adata = actx.createImageData(512, 384);

  for (let y = 0; y < 384; y += 1) {
    for (let x = 0; x < 512; x += 1) {
      const i = (y * 512 + x) * 4;
      if (y < 48 || x < 8 || x >= 504 || y >= 376) {
        mdata.data[i] = 255;
        mdata.data[i + 1] = 255;
        mdata.data[i + 2] = 255;
        mdata.data[i + 3] = 255;
        continue;
      }

      // Darkness: vignette + occlusion along walls, ceiling and under furniture
      const dx = (x - 256) / 256;
      const dy = (y - 214) / 170;
      let dark = Math.max(0, dx * dx * 0.8 + dy * dy - 0.3) * mood.vignette;
      if (y >= room.wallH && y < room.wallH + 14) dark += mood.occlusion * (1 - (y - room.wallH) / 14);
      if (y < 64) dark += 0.4 * (1 - (y - 48) / 16);
      if (x < 22) dark += 0.35 * (1 - (x - 8) / 14);
      if (x > 490) dark += 0.35 * (1 - (504 - x) / 14);
      for (const f of solids) {
        const fy = f.y + f.h;
        if (y >= fy - 1 && y < fy + 9 && x >= f.x - 5 && x <= f.x + f.w + 6) dark += mood.occlusion * 0.75 * (1 - (y - fy + 1) / 10);
        // cast shadow thrown down and to the right, away from the windows
        const sx = x - (f.x + f.w);
        if (sx >= 0 && sx < 12 && y >= f.y + 4 + sx && y < fy + sx * 0.6 + 2) dark += mood.occlusion * 0.55 * (1 - sx / 12);
      }

      // Light: sum of sources, tinted by a weighted colour
      let lit = 0;
      let glow = 0;
      let cr = 0;
      let cg = 0;
      let cb = 0;
      lights.forEach((light, li) => {
        const k = intensity(light, x, y);
        if (k <= 0) return;
        const amount = k * light.strength;
        lit += amount;
        glow += k * k * (light.glow ?? 0);
        cr += colors[li][0] * amount;
        cg += colors[li][1] * amount;
        cb += colors[li][2] * amount;
      });
      const tint: RGB = lit > 0 ? [cr / lit, cg / lit, cb / lit] : [255, 255, 255];

      const d = band(dark, 4, x, y) * 0.9;
      const l = band(lit, 5, x, y);
      let r = ambient[0] + (shadow[0] - ambient[0]) * d;
      let g = ambient[1] + (shadow[1] - ambient[1]) * d;
      let b = ambient[2] + (shadow[2] - ambient[2]) * d;
      const target: RGB = theme === 'night' ? tint : [Math.min(255, tint[0] + 30), Math.min(255, tint[1] + 30), Math.min(255, tint[2] + 30)];
      const mixL = Math.min(1, l * (theme === 'night' ? 1.1 : 0.9));
      r += (target[0] - r) * mixL;
      g += (target[1] - g) * mixL;
      b += (target[2] - b) * mixL;
      mdata.data[i] = Math.min(255, r);
      mdata.data[i + 1] = Math.min(255, g);
      mdata.data[i + 2] = Math.min(255, b);
      mdata.data[i + 3] = 255;

      const gl = band(glow, 4, x, y);
      if (gl > 0) {
        adata.data[i] = tint[0];
        adata.data[i + 1] = tint[1];
        adata.data[i + 2] = tint[2];
        adata.data[i + 3] = Math.round(gl * 150);
      }
    }
  }
  mctx.putImageData(mdata, 0, 0);
  actx.putImageData(adata, 0, 0);
  return { mul, add };
}

/**
 * Bloom: whatever ends up bright once the room is lit (window panes, lamp shades, screens)
 * bleeds a soft halo into the ADD layer, the way a camera blooms on highlights.
 */
export function addBloom(background: HTMLCanvasElement, light: { mul: HTMLCanvasElement; add: HTMLCanvasElement }, strength = 0.7): void {
  const lit = makeCanvas(512, 384);
  const lctx = lit.getContext('2d')!;
  lctx.drawImage(background, 0, 0);
  lctx.globalCompositeOperation = 'multiply';
  lctx.drawImage(light.mul, 0, 0);
  lctx.globalCompositeOperation = 'lighter';
  lctx.drawImage(light.add, 0, 0);
  lctx.globalCompositeOperation = 'source-over';
  const img = lctx.getImageData(0, 0, 512, 384);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const y = Math.floor(i / 4 / 512);
    const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
    const k = y < 48 ? 0 : Math.max(0, (lum - 0.6) / 0.4);
    d[i] *= k;
    d[i + 1] *= k;
    d[i + 2] *= k;
    d[i + 3] = 255;
  }
  lctx.putImageData(img, 0, 0);
  const actx = light.add.getContext('2d')!;
  if (typeof actx.filter !== 'string') return;
  actx.save();
  actx.globalCompositeOperation = 'lighter';
  actx.globalAlpha = strength;
  actx.filter = 'blur(7px)';
  actx.drawImage(lit, 0, 0);
  actx.filter = 'blur(2px)';
  actx.globalAlpha = strength * 0.5;
  actx.drawImage(lit, 0, 0);
  actx.restore();
  // keep the HUD strip and the frame clean
  actx.clearRect(0, 0, 512, 48);
}

/** Lighting overlay for a play scene; swap rooms with setRoom when the background changes. */
export class RoomLighting {
  private mul: Phaser.GameObjects.Image;
  private add: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, backgroundKey: string, depth = 160) {
    this.mul = scene.add.image(0, 0, `${backgroundKey}-mul`).setOrigin(0).setDepth(depth).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.add = scene.add.image(0, 0, `${backgroundKey}-add`).setOrigin(0).setDepth(depth + 0.5).setBlendMode(Phaser.BlendModes.ADD);
    this.setRoom(backgroundKey);
  }

  setRoom(backgroundKey: string): void {
    const ok = this.mul.scene.textures.exists(`${backgroundKey}-mul`);
    this.mul.setVisible(ok);
    this.add.setVisible(ok);
    if (!ok) return;
    this.mul.setTexture(`${backgroundKey}-mul`);
    this.add.setTexture(`${backgroundKey}-add`);
  }

  setVisible(visible: boolean): void {
    this.mul.setVisible(visible);
    this.add.setVisible(visible);
  }
}
