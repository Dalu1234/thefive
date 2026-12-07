import Phaser from 'phaser';
import { eqText, signed, weigh, type Equation, type Side } from '../systems/level';
import type { Kit } from './kit';

/*
 * The balance scale. A box is x, a weight is +1, a balloon is −1 (it lifts).
 * Drawn with Graphics so it can tip, hold values in its boxes and rebuild as a
 * worked answer moves things off both pans. Two looks: ink on paper (homework,
 * quiz) and cyan light (the hologram over the round table).
 */

export type ScaleLook = 'paper' | 'holo';

interface Palette {
  beam: number;
  edge: number;
  pan: number;
  box: number;
  boxText: string;
  weight: number;
  balloon: number;
  string: number;
  text: string;
  textStroke: string;
}

const PALETTES: Record<ScaleLook, Palette> = {
  paper: {
    beam: 0x5a3a22,
    edge: 0x2b1b10,
    pan: 0x8f5834,
    box: 0xd99b4e,
    boxText: '#2b1b10',
    weight: 0x3b3440,
    balloon: 0xd65a4a,
    string: 0x6e5a48,
    text: '#2b1b10',
    textStroke: '#f3e7cf',
  },
  holo: {
    beam: 0x7ff3ff,
    edge: 0x0d3440,
    pan: 0x4fd2e8,
    box: 0x1d6a7a,
    boxText: '#d8fbff',
    weight: 0xbff8ff,
    balloon: 0xff8aa8,
    string: 0x4fb8c8,
    text: '#d8fbff',
    textStroke: '#06222a',
  },
};

export interface ScaleOptions {
  look: ScaleLook;
  depth: number;
  /** Half the beam, in pixels. */
  arm?: number;
  /** Draw the equation as text above the beam. */
  label?: boolean;
  labelSize?: number;
}

export class Scale {
  private g: Phaser.GameObjects.Graphics;
  private texts: Phaser.GameObjects.Text[] = [];
  private label: Phaser.GameObjects.Text | null = null;
  private pal: Palette;
  private arm: number;
  private eq: Equation | null = null;
  private sub: number | null = null;
  private tilt = 0;
  private alive = true;

  constructor(
    private k: Kit,
    private cx: number,
    private top: number,
    private opts: ScaleOptions,
  ) {
    this.pal = PALETTES[opts.look];
    this.arm = opts.arm ?? 72;
    this.g = k.gfx(opts.depth);
    if (opts.label !== false) {
      this.label = k.txt(cx, top + 8, '', opts.labelSize ?? 14, this.pal.text, undefined, opts.depth + 1).setStroke(this.pal.textStroke, 3);
    }
  }

  get pivotY(): number {
    return this.top + (this.label ? 34 : 14);
  }

  /** Redraws everything. `sub` fills every box with a value; `tilt` > 0 sinks the left pan. */
  set(eq: Equation, sub: number | null = null, tilt = 0): void {
    if (!this.alive) return;
    this.eq = eq;
    this.sub = sub;
    this.tilt = tilt;
    this.draw();
  }

  setLabel(text: string, color?: string): void {
    this.label?.setText(text).setColor(color ?? this.pal.text);
  }

  /** Puts a value in every box and lets the scale settle. Resolves with how far off it was (0 = level). */
  test(value: number, ms = 700): Promise<number> {
    if (!this.eq) return Promise.resolve(0);
    const diff = weigh(this.eq, value);
    this.set(this.eq, value, 0);
    this.label?.setText(eqText(this.eq).replace(/x/g, `(${signed(value)})`).replace(/(\d)\(/g, '$1·('));
    const target = Phaser.Math.Clamp(diff / 3, -1, 1);
    return this.tiltTo(target, ms).then(() => diff);
  }

  tiltTo(target: number, ms = 500): Promise<void> {
    if (!this.eq || this.k.reduced || ms <= 0) {
      this.tilt = target;
      this.draw();
      return Promise.resolve();
    }
    const proxy = { t: this.tilt };
    return new Promise((resolve) => {
      this.k.tween({
        targets: proxy,
        t: target,
        duration: ms,
        ease: target === 0 ? 'Sine.InOut' : 'Back.Out',
        onUpdate: () => {
          this.tilt = proxy.t;
          this.draw();
        },
        onComplete: () => resolve(),
      });
    });
  }

  /** Back to the plain equation, level, empty boxes. */
  reset(): void {
    if (!this.eq) return;
    this.set(this.eq, null, 0);
    this.label?.setText(eqText(this.eq)).setColor(this.pal.text);
  }

  destroy(): void {
    this.alive = false;
    this.texts.forEach((t) => t.destroy());
    this.texts = [];
    this.g.destroy();
    this.label?.destroy();
  }

  /* --------------------------------------------------------------- drawing */

  private draw(): void {
    if (!this.alive || !this.eq) return;
    const g = this.g;
    const p = this.pal;
    g.clear();
    this.texts.forEach((t) => t.destroy());
    this.texts = [];
    if (this.label && this.sub === null) this.label.setText(eqText(this.eq));

    const py = this.pivotY;
    const ang = this.tilt * 0.2;
    const dx = Math.cos(ang) * this.arm;
    const dy = Math.sin(ang) * this.arm;
    const L = { x: this.cx - dx, y: py + dy };
    const R = { x: this.cx + dx, y: py - dy };

    // stand
    const base = py + 52;
    g.fillStyle(p.edge, 1);
    g.fillTriangle(this.cx, py - 2, this.cx - 13, base + 1, this.cx + 13, base + 1);
    g.fillStyle(p.beam, 1);
    g.fillTriangle(this.cx, py + 1, this.cx - 10, base, this.cx + 10, base);
    g.fillRect(this.cx - 18, base, 36, 3);

    // beam
    g.lineStyle(5, p.edge, 1);
    g.lineBetween(L.x, L.y, R.x, R.y);
    g.lineStyle(3, p.beam, 1);
    g.lineBetween(L.x, L.y, R.x, R.y);
    g.fillStyle(p.edge, 1);
    g.fillCircle(this.cx, py, 3);

    this.pan(L.x, L.y, this.eq.left);
    this.pan(R.x, R.y, this.eq.right);
  }

  private pan(x: number, y: number, side: Side): void {
    const g = this.g;
    const p = this.pal;
    const panY = y + 30;
    const half = 30;
    // strings
    g.lineStyle(1, p.string, 1);
    g.lineBetween(x, y, x - half + 3, panY);
    g.lineBetween(x, y, x + half - 3, panY);
    // pan
    g.fillStyle(p.edge, 1);
    g.fillRect(x - half - 1, panY - 1, half * 2 + 2, 5);
    g.fillStyle(p.pan, 1);
    g.fillRect(x - half, panY, half * 2, 3);

    // what sits on the pan: boxes, then weights, left to right, stacking up
    const items: Array<'box' | 'w'> = [];
    for (let i = 0; i < side.x; i += 1) items.push('box');
    for (let i = 0; i < Math.max(0, side.c); i += 1) items.push('w');
    let cx = x - half + 3;
    let row = 0;
    const rowH = this.sub === null ? 12 : 13;
    for (const item of items) {
      const w = item === 'box' ? (this.sub === null ? 12 : Math.max(12, signed(this.sub).length * 6 + 4)) : 7;
      if (cx + w > x + half - 2) {
        cx = x - half + 3;
        row += 1;
      }
      const top = panY - (item === 'box' ? 12 : 7) - row * rowH;
      if (item === 'box') {
        g.fillStyle(p.edge, 1);
        g.fillRect(cx - 1, top - 1, w + 2, 13);
        g.fillStyle(p.box, 1);
        g.fillRect(cx, top, w, 11);
        const t = this.k.txt(cx + w / 2, top + 5.5, this.sub === null ? 'x' : signed(this.sub), 9, p.boxText, undefined, this.opts.depth + 1);
        this.texts.push(t);
      } else {
        g.fillStyle(p.edge, 1);
        g.fillRect(cx - 1, top - 1, 9, 9);
        g.fillStyle(p.weight, 1);
        g.fillRect(cx, top, 7, 7);
        g.fillStyle(0xffffff, 0.25);
        g.fillRect(cx, top, 7, 1);
      }
      cx += w + 2;
    }

    // balloons pull up from the pan
    const n = Math.max(0, -side.c);
    for (let i = 0; i < n; i += 1) {
      const bx = x + (i - (n - 1) / 2) * 9;
      const by = panY - 30 - (i % 2) * 5;
      g.lineStyle(1, p.string, 1);
      g.lineBetween(bx, by + 4, x + (i - (n - 1) / 2) * 4, panY);
      g.fillStyle(p.edge, 1);
      g.fillCircle(bx, by, 5);
      g.fillStyle(p.balloon, 1);
      g.fillCircle(bx, by, 4);
      g.fillStyle(0xffffff, 0.5);
      g.fillRect(bx - 2, by - 2, 1, 1);
    }
  }
}

/** Little row of weights or balloons that shows a value, for answer cards. */
export function drawValue(g: Phaser.GameObjects.Graphics, cx: number, y: number, v: number, dim = false): void {
  const n = Math.min(10, Math.abs(v));
  for (let i = 0; i < n; i += 1) {
    const x = cx + (i - (n - 1) / 2) * (n > 8 ? 9 : 10);
    if (v > 0) {
      g.fillStyle(0x2b1b10, 1);
      g.fillRect(x - 4, y - 4, 9, 9);
      g.fillStyle(dim ? 0x9a9088 : 0x3b3440, 1);
      g.fillRect(x - 3, y - 3, 7, 7);
    } else {
      g.fillStyle(0x2b1b10, 1);
      g.fillCircle(x, y, 5);
      g.fillStyle(dim ? 0xc8a8a0 : 0xd65a4a, 1);
      g.fillCircle(x, y, 4);
    }
  }
  if (v === 0) {
    g.lineStyle(2, dim ? 0x9a9088 : 0x6e5a48, 1);
    g.strokeCircle(cx, y, 4);
  }
}
