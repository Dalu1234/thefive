import { addOutline, makeCanvas, pad } from './pixel';

export type Ctx = CanvasRenderingContext2D;

const OUTLINE: [number, number, number, number] = [36, 22, 12, 255];

export function sheet(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const canvas = makeCanvas(w, h);
  return [canvas, canvas.getContext('2d')!];
}

export function R(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

export function oval(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color: string | null): void {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y += 1) {
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x += 1) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      if (color === null) ctx.clearRect(x, y, 1, 1);
      else {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}

export function disc(ctx: Ctx, cx: number, cy: number, r: number, color: string | null): void {
  oval(ctx, cx, cy, r, r, color);
}

export function ring(ctx: Ctx, cx: number, cy: number, inner: number, outer: number, color: string, onlyTop = false): void {
  ctx.fillStyle = color;
  for (let y = Math.floor(cy - outer); y <= Math.ceil(cy + outer); y += 1) {
    if (onlyTop && y > cy) continue;
    for (let x = Math.floor(cx - outer); x <= Math.ceil(cx + outer); x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d >= inner && d <= outer) ctx.fillRect(x, y, 1, 1);
    }
  }
}

export function rows(ctx: Ctx, ox: number, oy: number, data: string[], pal: Record<string, string>): void {
  data.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const color = pal[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  });
}

/**
 * Transparent border (in source pixels) every icon carries: one ring for the outline and one
 * clear ring around it, so nothing touches the canvas edge (scale-ups and filtering stay clean).
 * Icons are drawn as if the canvas started at 0,0; padding is added afterwards.
 */
export const ICON_PAD = 2;

/** Pads the art by ICON_PAD and outlines it, so the outline wraps the full silhouette. */
export function outlined(canvas: HTMLCanvasElement, _ctx?: Ctx): HTMLCanvasElement {
  const out = pad(canvas, ICON_PAD);
  addOutline(out.getContext('2d')!, out.width, out.height, OUTLINE);
  return out;
}

/** For un-outlined sprites (particles, stars): just keep one clear pixel around the art. */
export function margined(canvas: HTMLCanvasElement): HTMLCanvasElement {
  return pad(canvas, 1);
}

/* ------------------------------------------------------------------ props */

function clock(): HTMLCanvasElement {
  const [c, x] = sheet(22, 22);
  disc(x, 5, 5, 3.4, '#e8b13c');
  disc(x, 17, 5, 3.4, '#e8b13c');
  R(x, 4, 4, 2, 1, '#fff1b0');
  R(x, 16, 4, 2, 1, '#fff1b0');
  R(x, 10, 1, 2, 3, '#8a8f98');
  R(x, 5, 18, 2, 3, '#6b4226');
  R(x, 15, 18, 2, 3, '#6b4226');
  disc(x, 11, 12, 8, '#d94b43');
  disc(x, 11, 12, 6.2, '#fff8eb');
  R(x, 6, 7, 2, 1, '#ff8a80');
  R(x, 11, 7, 1, 1, '#d94b43');
  R(x, 11, 17, 1, 1, '#d94b43');
  R(x, 6, 12, 1, 1, '#d94b43');
  R(x, 16, 12, 1, 1, '#d94b43');
  R(x, 11, 8, 1, 5, '#2b1b10');
  R(x, 11, 12, 4, 1, '#2b1b10');
  return outlined(c, x);
}

function pan(): HTMLCanvasElement {
  const [c, x] = sheet(34, 18);
  oval(x, 13, 9, 12.5, 7.5, '#30343b');
  oval(x, 13, 9, 10.5, 5.8, '#4a505b');
  R(x, 7, 5, 6, 1, '#6b7280');
  R(x, 25, 7, 9, 4, '#6b4226');
  R(x, 25, 7, 9, 1, '#8f5834');
  return outlined(c, x);
}

function eggRaw(): HTMLCanvasElement {
  const [c, x] = sheet(16, 13);
  oval(x, 8, 6.5, 7.2, 5.6, '#fffdf7');
  oval(x, 9, 7.5, 6.5, 4.6, '#f2ece0');
  oval(x, 7.5, 6, 5.8, 4.4, '#fffdf7');
  disc(x, 8, 6.5, 2.9, '#ffb52e');
  R(x, 7, 5, 1, 1, '#ffe39a');
  return outlined(c, x);
}

function eggCooked(): HTMLCanvasElement {
  const [c, x] = sheet(16, 13);
  oval(x, 8, 6.5, 7.2, 5.6, '#e2b77d');
  oval(x, 8, 6.3, 6.2, 4.6, '#fffaf0');
  disc(x, 8, 6.5, 2.9, '#ff9f1c');
  R(x, 7, 5, 1, 1, '#ffd38a');
  return outlined(c, x);
}

function toast(): HTMLCanvasElement {
  const [c, x] = sheet(15, 15);
  disc(x, 4, 4, 3.4, '#b8743a');
  disc(x, 11, 4, 3.4, '#b8743a');
  R(x, 1, 4, 13, 10, '#b8743a');
  disc(x, 4, 4.6, 2.4, '#f0c27a');
  disc(x, 11, 4.6, 2.4, '#f0c27a');
  R(x, 2, 5, 11, 8, '#f0c27a');
  R(x, 5, 7, 5, 3, '#ffe680');
  R(x, 5, 7, 2, 1, '#fff6c2');
  return outlined(c, x);
}

function coffeePot(): HTMLCanvasElement {
  const [c, x] = sheet(22, 24);
  R(x, 5, 2, 11, 4, '#2b2b33');
  R(x, 5, 2, 11, 1, '#565b66');
  R(x, 6, 6, 9, 4, '#d9eef5');
  R(x, 2, 7, 4, 2, '#d9eef5');
  oval(x, 10.5, 15.5, 8.5, 7.5, '#d9eef5');
  oval(x, 10.5, 16.5, 7, 5.6, '#5a3420');
  R(x, 6, 13, 3, 1, '#8a5a3a');
  R(x, 4, 12, 1, 4, '#ffffff');
  R(x, 18, 8, 3, 11, '#2b2b33');
  return outlined(c, x);
}

function laptop(): HTMLCanvasElement {
  const [c, x] = sheet(24, 18);
  R(x, 3, 0, 18, 13, '#565b66');
  R(x, 4, 1, 16, 11, '#7fc4f0');
  R(x, 6, 3, 7, 1, '#ffffff');
  R(x, 6, 5, 10, 1, '#d6efff');
  R(x, 6, 7, 5, 1, '#d6efff');
  R(x, 15, 8, 3, 2, '#ffd152');
  R(x, 0, 13, 24, 5, '#9aa1ab');
  R(x, 0, 13, 24, 1, '#c7ccd3');
  R(x, 10, 15, 5, 1, '#7d838d');
  return outlined(c, x);
}

function studentId(): HTMLCanvasElement {
  const [c, x] = sheet(20, 14);
  R(x, 0, 0, 20, 14, '#fff8eb');
  R(x, 0, 0, 20, 3, '#d94b43');
  R(x, 0, 3, 20, 1, '#ffd152');
  R(x, 2, 5, 6, 7, '#bfe3f7');
  disc(x, 5, 8, 1.8, '#f6c8a2');
  R(x, 3, 5, 4, 2, '#4a2e20');
  R(x, 3, 10, 4, 2, '#4f8bc9');
  R(x, 10, 6, 8, 1, '#8a8f98');
  R(x, 10, 8, 6, 1, '#8a8f98');
  R(x, 10, 10, 7, 1, '#8a8f98');
  return outlined(c, x);
}

function keys(): HTMLCanvasElement {
  const [c, x] = sheet(18, 18);
  ring(x, 6, 6, 2.6, 4.4, '#c7ccd3');
  disc(x, 9, 10, 2.8, '#e8b13c');
  R(x, 9, 10, 1, 1, '#8a6a20');
  R(x, 10, 11, 2, 6, '#e8b13c');
  R(x, 12, 13, 1, 1, '#e8b13c');
  R(x, 12, 15, 2, 1, '#e8b13c');
  disc(x, 13, 6, 2.4, '#c7ccd3');
  R(x, 14, 7, 4, 2, '#c7ccd3');
  R(x, 16, 9, 1, 1, '#c7ccd3');
  disc(x, 3, 13, 2.6, '#6ec277');
  R(x, 2, 12, 1, 1, '#2b1b10');
  return outlined(c, x);
}

function charger(): HTMLCanvasElement {
  const [c, x] = sheet(18, 18);
  R(x, 3, 0, 1, 3, '#8a8f98');
  R(x, 7, 0, 1, 3, '#8a8f98');
  R(x, 1, 3, 9, 9, '#f4f4f4');
  R(x, 1, 10, 9, 2, '#d5d8de');
  R(x, 4, 6, 3, 1, '#c7ccd3');
  R(x, 5, 12, 1, 3, '#f4f4f4');
  R(x, 5, 15, 8, 1, '#f4f4f4');
  R(x, 12, 9, 1, 6, '#f4f4f4');
  R(x, 11, 7, 3, 2, '#8a8f98');
  return outlined(c, x);
}

function sock(): HTMLCanvasElement {
  const [c, x] = sheet(14, 17);
  R(x, 3, 0, 6, 11, '#ece6da');
  R(x, 3, 2, 6, 1, '#d94b43');
  R(x, 3, 4, 6, 1, '#4f8bc9');
  R(x, 3, 11, 10, 5, '#ece6da');
  R(x, 10, 12, 3, 4, '#c9c2b6');
  R(x, 3, 13, 2, 3, '#c9c2b6');
  return outlined(c, x);
}

function pizzaBox(): HTMLCanvasElement {
  const [c, x] = sheet(22, 22);
  R(x, 0, 0, 22, 22, '#d6b07c');
  R(x, 0, 0, 22, 1, '#ead0a4');
  R(x, 0, 21, 22, 1, '#b88f5c');
  disc(x, 11, 11, 4.5, '#d94b43');
  R(x, 9, 10, 5, 2, '#fff8eb');
  disc(x, 17, 17, 1.8, '#b8935e');
  disc(x, 4, 5, 1.2, '#c4a06a');
  return outlined(c, x);
}

function banana(): HTMLCanvasElement {
  const [c, x] = sheet(18, 11);
  oval(x, 9, 4, 8.5, 5, '#ffd152');
  oval(x, 9, 1, 7, 4, null);
  R(x, 4, 6, 10, 1, '#e8b13c');
  R(x, 0, 2, 2, 2, '#6b4226');
  R(x, 17, 2, 1, 2, '#6b4226');
  return outlined(c, x);
}

function book(): HTMLCanvasElement {
  const [c, x] = sheet(18, 13);
  R(x, 0, 0, 18, 10, '#4f8bc9');
  R(x, 0, 0, 2, 10, '#2f5f94');
  R(x, 2, 10, 16, 3, '#fff8eb');
  R(x, 2, 11, 16, 1, '#e0d6c4');
  R(x, 6, 3, 9, 1, '#ffd152');
  R(x, 6, 5, 6, 1, '#cfe2f5');
  return outlined(c, x);
}

function hoodie(): HTMLCanvasElement {
  const [c, x] = sheet(26, 20);
  oval(x, 13, 11, 12.5, 8.5, '#8e6cc9');
  oval(x, 7, 6, 5, 4, '#6d4fa3');
  R(x, 6, 9, 9, 1, '#6d4fa3');
  R(x, 13, 13, 9, 1, '#6d4fa3');
  R(x, 4, 14, 6, 1, '#6d4fa3');
  R(x, 15, 4, 1, 6, '#fff8eb');
  R(x, 17, 5, 1, 5, '#fff8eb');
  R(x, 10, 7, 4, 1, '#a78be0');
  return outlined(c, x);
}

function paperBall(): HTMLCanvasElement {
  // A crumpled sheet: lumpy silhouette, creases, shade toward the lower right.
  const [c, x] = sheet(13, 13);
  rows(
    x,
    0,
    0,
    [
      '...bbbb......',
      '..bhhbbbbb...',
      '.bhhbbbcbbb..',
      '.bhbbbcbbbbb.',
      'bbbbccbbbsbb.',
      'bbbcbbbbcsbbb',
      '.bbcbbbcbbsbb',
      'bbbbcccbbssbb',
      '.bbbbbbcbssb.',
      '.bbsbbbbcsbb.',
      '..bssbbbssb..',
      '...bbssssb...',
      '.....bbb.....',
    ],
    { b: '#f4f1ea', h: '#ffffff', c: '#bdb5a5', s: '#dcd5c7' },
  );
  return outlined(c, x);
}

function sodaCan(): HTMLCanvasElement {
  const [c, x] = sheet(9, 15);
  R(x, 1, 0, 7, 1, '#c7ccd3');
  R(x, 0, 1, 9, 13, '#d94b43');
  R(x, 0, 1, 9, 1, '#c7ccd3');
  R(x, 0, 6, 9, 3, '#fff8eb');
  R(x, 2, 2, 1, 11, '#ff8a80');
  R(x, 1, 14, 7, 1, '#c7ccd3');
  return outlined(c, x);
}

function headphones(): HTMLCanvasElement {
  const [c, x] = sheet(20, 17);
  ring(x, 10, 10, 6.6, 8.4, '#565b66', true);
  R(x, 0, 9, 5, 8, '#2b2b33');
  R(x, 15, 9, 5, 8, '#2b2b33');
  R(x, 3, 10, 2, 6, '#d94b43');
  R(x, 15, 10, 2, 6, '#d94b43');
  return outlined(c, x);
}

function leaf(color: string, vein: string): HTMLCanvasElement {
  const [c, x] = sheet(11, 12);
  rows(
    x,
    0,
    0,
    [
      '.....a.....',
      '..a..a..a..',
      '..aa.v.aa..',
      '...avvva...',
      '.aaaavaaaa.',
      'aaaaavaaaaa',
      '.aaaavaaaa.',
      '..aaavaaa..',
      '...aavaa...',
      '.....s.....',
      '.....s.....',
      '......s....',
    ],
    { a: color, v: vein, s: '#6b4226' },
  );
  return outlined(c, x);
}

function latte(): HTMLCanvasElement {
  const [c, x] = sheet(18, 17);
  R(x, 0, 14, 17, 2, '#e8e2d6');
  R(x, 2, 5, 11, 9, '#fff8eb');
  R(x, 2, 12, 11, 2, '#e8e2d6');
  ring(x, 14, 9, 1.4, 3, '#fff8eb');
  oval(x, 7.5, 5, 5.5, 1.8, '#c79a6b');
  R(x, 6, 4, 1, 1, '#fff8eb');
  R(x, 8, 4, 1, 1, '#fff8eb');
  R(x, 7, 5, 1, 1, '#fff8eb');
  R(x, 5, 0, 1, 2, '#ffffff');
  R(x, 9, 1, 1, 2, '#ffffff');
  return outlined(c, x);
}

function tea(): HTMLCanvasElement {
  const [c, x] = sheet(18, 17);
  R(x, 0, 14, 17, 2, '#e8e2d6');
  R(x, 2, 5, 11, 9, '#7dbf87');
  R(x, 2, 5, 11, 2, '#a7dbae');
  R(x, 2, 12, 11, 2, '#5ea06a');
  ring(x, 14, 9, 1.4, 3, '#7dbf87');
  // tea-bag string over the rim, tag hanging down the outside
  R(x, 4, 3, 1, 2, '#e8e2d6');
  R(x, 2, 2, 2, 1, '#e8e2d6');
  R(x, 1, 3, 1, 1, '#e8e2d6');
  R(x, 0, 4, 2, 3, '#ffd152');
  R(x, 0, 6, 2, 1, '#e8b13c');
  return outlined(c, x);
}

function croissant(): HTMLCanvasElement {
  const [c, x] = sheet(20, 13);
  oval(x, 10, 7, 9.5, 5.5, '#d98f3e');
  oval(x, 10, 11.5, 6, 3, null);
  R(x, 5, 3, 1, 6, '#b8612a');
  R(x, 10, 2, 1, 7, '#b8612a');
  R(x, 15, 3, 1, 6, '#b8612a');
  R(x, 6, 3, 3, 1, '#f2b866');
  R(x, 11, 2, 3, 1, '#f2b866');
  return outlined(c, x);
}

function coin(): HTMLCanvasElement {
  const [c, x] = sheet(10, 10);
  disc(x, 5, 5, 4.8, '#ffd152');
  disc(x, 5, 5, 3.2, '#e8b13c');
  R(x, 4, 3, 2, 4, '#fff3b0');
  return outlined(c, x);
}

function sheep(frame: number): HTMLCanvasElement {
  const [c, x] = sheet(24, 19);
  if (frame === 0) {
    R(x, 6, 13, 2, 5, '#2b2b33');
    R(x, 15, 13, 2, 5, '#2b2b33');
  } else {
    R(x, 4, 13, 4, 2, '#2b2b33');
    R(x, 15, 13, 4, 2, '#2b2b33');
  }
  disc(x, 8, 7, 4.6, '#f6f4ee');
  disc(x, 13, 6, 4.6, '#f6f4ee');
  disc(x, 16, 10, 4, '#f6f4ee');
  disc(x, 10, 10.5, 4.6, '#f6f4ee');
  disc(x, 5, 10, 3.6, '#f6f4ee');
  R(x, 6, 13, 10, 1, '#d9d5ca');
  R(x, 9, 3, 3, 1, '#ffffff');
  oval(x, 20, 9, 3.2, 3.4, '#2b2b33');
  R(x, 17, 6, 2, 2, '#2b2b33');
  R(x, 21, 8, 1, 1, '#ffffff');
  R(x, 18, 4, 3, 2, '#f6f4ee');
  return outlined(c, x);
}

function fence(): HTMLCanvasElement {
  const [c, x] = sheet(42, 24);
  for (const px of [3, 19, 35]) {
    R(x, px, 3, 4, 21, '#8f5834');
    R(x, px, 3, 1, 21, '#b8743a');
    R(x, px + 1, 2, 2, 1, '#8f5834');
  }
  R(x, 0, 7, 42, 3, '#b8743a');
  R(x, 0, 7, 42, 1, '#d9a066');
  R(x, 0, 15, 42, 3, '#b8743a');
  R(x, 0, 15, 42, 1, '#d9a066');
  return outlined(c, x);
}

function moon(): HTMLCanvasElement {
  // Hand-placed crescent so both horns taper to a point instead of ending in a flat cut.
  const [c, x] = sheet(16, 16);
  rows(
    x,
    0,
    0,
    [
      '.....aaa........',
      '...aaaa.........',
      '..aaaa..........',
      '.aaaa...........',
      '.aaaa...........',
      'aaaa............',
      'aaac............',
      'aaca............',
      'aaaa............',
      'aaaaa..........a',
      '.aaaaa........aa',
      '.aaaaaa......aa.',
      '..aaacaaa..aaaa.',
      '...aaaaaaaaaaa..',
      '.....aaaaaaa....',
    ],
    { a: '#fff3c4', c: '#ecdba0' },
  );
  return outlined(c, x);
}

function star(): HTMLCanvasElement {
  const [c, x] = sheet(5, 5);
  R(x, 2, 0, 1, 5, '#fff8cf');
  R(x, 0, 2, 5, 1, '#fff8cf');
  R(x, 2, 2, 1, 1, '#ffffff');
  return margined(c);
}

function heart(full: boolean): HTMLCanvasElement {
  const [c, x] = sheet(9, 8);
  rows(
    x,
    1,
    1,
    ['.hh.hh.', 'hhhhhhh', 'hhhhhhh', '.hhhhh.', '..hhh..', '...h...'],
    { h: full ? '#e05353' : '#c9b8a6' },
  );
  if (full) R(x, 2, 2, 1, 1, '#ffb3b3');
  return outlined(c, x);
}

function fries(): HTMLCanvasElement {
  const [c, x] = sheet(14, 18);
  for (const [fx, fy] of [
    [3, 3],
    [5, 1],
    [7, 0],
    [9, 2],
    [11, 4],
  ]) {
    R(x, fx, fy, 1, 9, '#ffd152');
  }
  R(x, 2, 8, 11, 10, '#d94b43');
  R(x, 2, 10, 11, 1, '#ffd152');
  R(x, 3, 8, 1, 10, '#ff8a80');
  return outlined(c, x);
}

function fry(): HTMLCanvasElement {
  const [c, x] = sheet(4, 13);
  R(x, 0, 0, 4, 13, '#ffd152');
  R(x, 3, 0, 1, 13, '#e8b13c');
  R(x, 0, 0, 4, 1, '#e8b13c');
  return outlined(c, x);
}

function sandwich(): HTMLCanvasElement {
  const [c, x] = sheet(22, 12);
  R(x, 1, 0, 20, 3, '#e8b06a');
  R(x, 0, 3, 22, 2, '#6ec277');
  R(x, 1, 5, 20, 1, '#d94b43');
  R(x, 0, 6, 22, 1, '#ffd152');
  R(x, 1, 7, 20, 4, '#f0c27a');
  R(x, 1, 11, 20, 1, '#b8743a');
  R(x, 3, 1, 5, 1, '#f6cf94');
  return outlined(c, x);
}

function check(): HTMLCanvasElement {
  const [c, x] = sheet(12, 10);
  rows(
    x,
    0,
    0,
    ['..........gg', '.........ggg', '........ggg.', 'gg.....ggg..', 'ggg...ggg...', '.ggg.ggg....', '..ggggg.....', '...ggg......', '....g.......'],
    { g: '#4fae5b' },
  );
  return outlined(c, x);
}

function pencil(): HTMLCanvasElement {
  const [c, x] = sheet(24, 6);
  R(x, 0, 1, 3, 4, '#f29bb5');
  R(x, 3, 1, 2, 4, '#c7ccd3');
  R(x, 5, 1, 12, 4, '#ffd152');
  R(x, 5, 1, 12, 1, '#ffe68a');
  R(x, 17, 1, 3, 4, '#f0c27a');
  R(x, 20, 2, 2, 2, '#f0c27a');
  R(x, 22, 2, 2, 2, '#2b1b10');
  return outlined(c, x);
}

function squirrel(): HTMLCanvasElement {
  // Facing right: bushy tail curling up behind, ear tuft, eye, light belly.
  const [c, x] = sheet(18, 14);
  oval(x, 4, 5.5, 3.6, 4.6, '#b86f3e');
  oval(x, 3.5, 4.5, 1.7, 2.4, '#d99a64');
  oval(x, 9, 9.5, 4.4, 3.3, '#a0643a');
  oval(x, 10.5, 10.6, 2.2, 1.6, '#e0b48a');
  disc(x, 13, 6, 3.2, '#a0643a');
  R(x, 12, 2, 2, 2, '#a0643a');
  R(x, 12, 2, 1, 1, '#7a4a2a');
  R(x, 15, 6, 2, 2, '#c07a48');
  R(x, 16, 6, 1, 1, '#2b1b10');
  R(x, 14, 5, 1, 1, '#2b1b10');
  R(x, 7, 12, 2, 2, '#7a4a2a');
  R(x, 11, 12, 2, 2, '#7a4a2a');
  return outlined(c, x);
}

function phone(): HTMLCanvasElement {
  const [c, x] = sheet(10, 16);
  R(x, 0, 0, 10, 16, '#2e3846');
  R(x, 1, 2, 8, 11, '#bfe3f7');
  R(x, 2, 4, 6, 2, '#d94b43');
  R(x, 2, 7, 5, 1, '#3b5875');
  R(x, 2, 9, 4, 1, '#3b5875');
  R(x, 4, 14, 2, 1, '#8a8f98');
  return outlined(c, x);
}

function mugEmpty(): HTMLCanvasElement {
  const [c, x] = sheet(12, 12);
  R(x, 1, 2, 8, 9, '#e7eef5');
  R(x, 1, 2, 8, 1, '#ffffff');
  R(x, 2, 3, 6, 1, '#7a5236');
  ring(x, 9.5, 6.5, 1.2, 2.6, '#e7eef5');
  R(x, 3, 6, 4, 2, '#d94b43');
  return outlined(c, x);
}

/* ---------------------------------------------------------------- emotes */

function bubble(symbol: (ctx: Ctx) => void): HTMLCanvasElement {
  const [c, x] = sheet(16, 17);
  R(x, 1, 0, 14, 12, '#fffdf7');
  R(x, 0, 1, 16, 10, '#fffdf7');
  R(x, 5, 12, 4, 2, '#fffdf7');
  R(x, 5, 14, 2, 1, '#fffdf7');
  R(x, 1, 10, 14, 1, '#ead9bf');
  symbol(x);
  return outlined(c, x);
}

const EMOTES: Record<string, (ctx: Ctx) => void> = {
  exclaim: (x) => {
    R(x, 7, 2, 2, 4, '#d94b43');
    R(x, 7, 7, 2, 2, '#d94b43');
  },
  question: (x) =>
    rows(x, 5, 2, ['.###.', '#...#', '...#.', '..#..', '.....', '..#..'], { '#': '#4f8bc9' }),
  heart: (x) => rows(x, 4, 3, ['.##.##.', '#######', '.#####.', '..###..', '...#...'], { '#': '#e05353' }),
  note: (x) => rows(x, 5, 2, ['..###', '..#.#', '..#.#', '..#..', '###..', '###..', '.#...'], { '#': '#2b1b10' }),
  dots: (x) => {
    R(x, 3, 5, 2, 2, '#6b5a4c');
    R(x, 7, 5, 2, 2, '#6b5a4c');
    R(x, 11, 5, 2, 2, '#6b5a4c');
  },
  sweat: (x) => rows(x, 6, 2, ['..#.', '.##.', '####', '####', '.##.'], { '#': '#6fb3e8' }),
  zzz: (x) => rows(x, 3, 2, ['####.....', '..#..###.', '.#.....#.', '####..#..', '.....###.'], { '#': '#4f6fb8' }),
  sparkle: (x) =>
    rows(x, 3, 1, ['....#....', '....#....', '..#.#.#..', '...###...', '#########', '...###...', '..#.#.#..', '....#....'], {
      '#': '#e8b13c',
    }),
  sad: (x) => rows(x, 4, 3, ['#.....#', '.#...#.', '.......', '..###..', '.#...#.'], { '#': '#4f6fb8' }),
  angry: (x) =>
    // the classic anger vein: four corner brackets around an empty centre
    rows(x, 3, 1, ['..#...#..', '..#...#..', '##.....##', '.........', '##.....##', '..#...#..', '..#...#..'], {
      '#': '#d93b30',
    }),
};

/* ----------------------------------------------------------------- effects */

function dust(): HTMLCanvasElement {
  const [c, x] = sheet(6, 6);
  disc(x, 3, 3, 2.8, '#f3e6cf');
  R(x, 2, 2, 1, 1, '#ffffff');
  return margined(c);
}

function spark(): HTMLCanvasElement {
  const [c, x] = sheet(7, 7);
  R(x, 3, 0, 1, 7, '#fff3b0');
  R(x, 0, 3, 7, 1, '#fff3b0');
  R(x, 2, 2, 3, 3, '#ffe066');
  R(x, 3, 3, 1, 1, '#ffffff');
  return margined(c);
}

function steam(): HTMLCanvasElement {
  const [c, x] = sheet(5, 9);
  R(x, 2, 0, 1, 2, 'rgba(255,255,255,0.9)');
  R(x, 1, 2, 1, 2, 'rgba(255,255,255,0.9)');
  R(x, 2, 4, 1, 2, 'rgba(255,255,255,0.9)');
  R(x, 3, 6, 1, 2, 'rgba(255,255,255,0.9)');
  return margined(c);
}

/* ------------------------------------------------------------- backgrounds */

export const BG_W = 144;
export const BG_H = 88;

export function stripes(x: Ctx, y0: number, h: number, base: string, line: string, gap: number): void {
  R(x, 0, y0, BG_W, h, base);
  for (let px = 2; px < BG_W; px += gap) R(x, px, y0, 1, h, line);
}

function bgAlarm(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  stripes(x, 0, 60, '#e9d6b6', '#dec79f', 6);
  // window with sunrise
  R(x, 94, 6, 40, 40, '#8f5834');
  const bands = ['#a8c8ef', '#c4d6f0', '#f7c1a6', '#ffcf94', '#ffe3a8'];
  bands.forEach((color, i) => R(x, 96, 8 + i * 7, 36, 7, color));
  R(x, 96, 43, 36, 1, '#ffe3a8');
  disc(x, 114, 44, 6, '#fff1b0');
  R(x, 96, 42, 36, 4, '#6fa86a');
  R(x, 113, 8, 2, 36, '#8f5834');
  R(x, 96, 25, 36, 2, '#8f5834');
  R(x, 88, 4, 6, 46, '#e88a9a');
  R(x, 134, 4, 6, 46, '#e88a9a');
  R(x, 88, 4, 52, 3, '#c96a7a');
  // sunbeam
  x.globalAlpha = 0.18;
  for (let i = 0; i < 40; i += 1) R(x, 60 - i, 46 + i, 34, 1, '#fff3c4');
  x.globalAlpha = 1;
  // headboard
  R(x, 0, 48, 76, 14, '#8f5834');
  R(x, 0, 48, 76, 2, '#b8743a');
  for (let px = 6; px < 76; px += 10) R(x, px, 51, 1, 10, '#6b4226');
  // pillow + head
  R(x, 4, 56, 32, 13, '#fffdf7');
  R(x, 4, 66, 32, 3, '#e6dccb');
  R(x, 11, 55, 15, 7, '#4a2e20');
  R(x, 13, 59, 11, 8, '#f6c8a2');
  R(x, 11, 58, 5, 4, '#4a2e20');
  R(x, 21, 58, 4, 2, '#4a2e20');
  R(x, 15, 63, 3, 1, '#2b1b10');
  R(x, 20, 63, 3, 1, '#2b1b10');
  R(x, 14, 65, 2, 1, '#f29b94');
  R(x, 22, 65, 2, 1, '#f29b94');
  // quilt
  R(x, 0, 67, BG_W, 21, '#5e90bd');
  for (let py = 70; py < BG_H; py += 6) {
    for (let px = (py / 6) % 2 === 0 ? 0 : 6; px < BG_W; px += 12) R(x, px, py, 6, 6, '#6f9fcb');
  }
  R(x, 0, 67, BG_W, 3, '#f6efe2');
  return c;
}

function bgKitchen(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  R(x, 0, 0, BG_W, 54, '#f4ead8');
  for (let py = 0; py < 54; py += 8) R(x, 0, py, BG_W, 1, '#e2d3b8');
  for (let py = 0; py < 54; py += 8) {
    for (let px = (py / 8) % 2 === 0 ? 0 : 4; px < BG_W; px += 8) R(x, px, py, 1, 8, '#e2d3b8');
  }
  // window
  R(x, 8, 4, 44, 34, '#8f5834');
  R(x, 10, 6, 40, 30, '#a8d4f2');
  R(x, 10, 26, 40, 10, '#8ccf7e');
  disc(x, 40, 13, 4, '#fff1b0');
  R(x, 29, 6, 2, 30, '#8f5834');
  R(x, 18, 10, 8, 3, '#ffffff');
  // shelf with jars
  R(x, 96, 20, 44, 3, '#8f5834');
  R(x, 100, 11, 7, 9, '#f2b866');
  R(x, 100, 11, 7, 2, '#d94b43');
  R(x, 110, 13, 6, 7, '#9fd0a8');
  R(x, 110, 13, 6, 2, '#6b4226');
  R(x, 120, 9, 8, 11, '#e7eef5');
  R(x, 122, 12, 4, 4, '#d94b43');
  disc(x, 134, 15, 4, '#6ec277');
  R(x, 132, 17, 5, 3, '#b8743a');
  // hanging utensils
  R(x, 66, 4, 22, 2, '#8a8f98');
  R(x, 70, 6, 1, 10, '#8a8f98');
  disc(x, 70.5, 17, 2.4, '#8a8f98');
  R(x, 78, 6, 1, 12, '#b8743a');
  R(x, 77, 18, 3, 3, '#b8743a');
  // counter
  R(x, 0, 52, BG_W, 4, '#b8743a');
  R(x, 0, 52, BG_W, 1, '#e0a868');
  R(x, 0, 56, BG_W, 32, '#d9a066');
  for (let py = 60; py < BG_H; py += 7) R(x, 0, py, BG_W, 1, '#c98f58');
  return c;
}

function bgFloor(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  R(x, 0, 0, BG_W, BG_H, '#d8a86c');
  for (let py = 0; py < BG_H; py += 8) {
    R(x, 0, py, BG_W, 1, '#b8864f');
    const offset = (py / 8) % 2 === 0 ? 0 : 18;
    for (let px = offset; px < BG_W; px += 36) R(x, px, py, 1, 8, '#b8864f');
    R(x, (offset + 9) % BG_W, py + 4, 1, 1, '#9e6f3e');
  }
  oval(x, 60, 48, 46, 26, '#f1dfc0');
  oval(x, 60, 48, 43, 23, '#c96a6a');
  oval(x, 60, 48, 36, 18, '#d98a7a');
  oval(x, 60, 48, 28, 12, '#c96a6a');
  R(x, 0, 0, 38, 10, '#5e90bd');
  R(x, 0, 9, 38, 2, '#3f6d96');
  R(x, 112, 0, 32, 6, '#8f5834');
  return c;
}

function bgChalkboard(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  R(x, 0, 0, BG_W, 68, '#8f5834');
  R(x, 0, 0, BG_W, 2, '#b8743a');
  R(x, 3, 3, 138, 60, '#2f5444');
  // Half-erased chalk: dithered, ragged smears rather than solid bars.
  for (const [px, py, w] of [
    [12, 10, 20],
    [60, 30, 26],
    [100, 14, 18],
    [30, 46, 22],
    [110, 48, 16],
  ]) {
    for (let dy = 0; dy < 4; dy += 1) {
      const inset = dy === 0 || dy === 3 ? 3 : 0;
      for (let dx = inset; dx < w - inset; dx += 1) {
        if ((dx + dy) % 2 === 0) R(x, px + dx, py + dy, 1, 1, '#3f6a57');
      }
    }
  }
  // Faint ghost of an old equation.
  for (const [gx, gy] of [
    [16, 24],
    [19, 24],
    [22, 23],
    [23, 25],
    [27, 24],
    [30, 24],
    [33, 23],
    [34, 25],
  ]) {
    R(x, gx, gy, 2, 1, '#4c7764');
  }
  R(x, 3, 63, 138, 3, '#b8743a');
  R(x, 18, 62, 5, 1, '#ffffff');
  R(x, 28, 62, 4, 1, '#ffd152');
  R(x, 120, 62, 8, 2, '#4f8bc9');
  // notebook on desk
  R(x, 0, 68, BG_W, 20, '#d9a066');
  R(x, 8, 69, 128, 19, '#fffdf5');
  for (let py = 74; py < BG_H; py += 5) R(x, 8, py, 128, 1, '#bcd3ea');
  R(x, 20, 69, 1, 19, '#e88a8a');
  return c;
}

function bgDesk(kind: 'day' | 'cafe' | 'night'): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  if (kind === 'day') {
    R(x, 0, 0, BG_W, BG_H, '#d9a066');
    for (let py = 3; py < BG_H; py += 9) R(x, 0, py, BG_W, 1, '#c98f58');
    R(x, 4, 60, 8, 14, '#4f8bc9');
    R(x, 5, 56, 1, 6, '#ffd152');
    R(x, 8, 55, 1, 7, '#d94b43');
    R(x, 124, 8, 16, 20, '#fff8eb');
    R(x, 126, 11, 12, 1, '#8a8f98');
    R(x, 126, 14, 9, 1, '#8a8f98');
  } else if (kind === 'cafe') {
    R(x, 0, 0, BG_W, BG_H, '#efe6d6');
    for (const [px, py, w] of [
      [6, 10, 18],
      [110, 30, 22],
      [14, 70, 16],
      [120, 74, 18],
    ]) {
      R(x, px, py, w, 1, '#d8ccb6');
      R(x, px + w - 2, py + 1, 6, 1, '#d8ccb6');
    }
    disc(x, 132, 70, 8, '#e8e2d6');
    disc(x, 132, 70, 5.5, '#fff8eb');
    disc(x, 132, 70, 4, '#c79a6b');
    R(x, 131, 69, 2, 2, '#fff8eb');
    R(x, 4, 18, 16, 10, '#f0c27a');
    R(x, 4, 18, 16, 2, '#d98f3e');
  } else {
    R(x, 0, 0, BG_W, BG_H, '#5a3824');
    for (let py = 4; py < BG_H; py += 9) R(x, 0, py, BG_W, 1, '#4a2e1d');
    x.globalAlpha = 0.22;
    disc(x, 128, 20, 30, '#ffd98a');
    disc(x, 128, 20, 18, '#ffe7b0');
    x.globalAlpha = 1;
    R(x, 124, 0, 10, 8, '#2f3a33');
    R(x, 120, 8, 18, 4, '#ffe7a0');
    R(x, 4, 60, 10, 10, '#e7eef5');
    R(x, 5, 61, 8, 1, '#7a5236');
    R(x, 6, 72, 10, 10, '#e7eef5');
    R(x, 7, 73, 8, 1, '#7a5236');
    R(x, 126, 62, 12, 18, '#2e3846');
    R(x, 127, 64, 10, 12, '#bfe3f7');
    R(x, 128, 66, 8, 2, '#d94b43');
  }
  // notebook page
  R(x, 22, 2, 100, 84, '#2b1b10');
  R(x, 23, 3, 98, 82, '#fffdf5');
  for (let py = 15; py < 85; py += 7) R(x, 23, py, 98, 1, '#cfe0ef');
  R(x, 35, 3, 1, 82, '#ee9b9b');
  for (let py = 6; py < 84; py += 8) R(x, 25, py, 3, 3, '#c7ccd3');
  if (kind === 'night') {
    x.globalAlpha = 0.12;
    R(x, 23, 3, 98, 82, '#3b4a7a');
    x.globalAlpha = 1;
  }
  return c;
}

function bgMall(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  const sky = ['#86c0ee', '#94c8f0', '#a4d0f2', '#b4d9f4', '#c6e2f6'];
  sky.forEach((color, i) => R(x, 0, i * 8, BG_W, 8, color));
  R(x, 0, 40, BG_W, 8, '#d6eaf7');
  for (const [cx, cy] of [
    [30, 10],
    [100, 16],
  ]) {
    disc(x, cx, cy, 4, '#ffffff');
    disc(x, cx + 5, cy - 1, 5, '#ffffff');
    disc(x, cx + 10, cy, 4, '#ffffff');
    R(x, cx - 2, cy + 2, 16, 2, '#ffffff');
  }
  // distant trees
  for (let px = 0; px < BG_W; px += 9) disc(x, px, 42, 5, '#5c9a5a');
  // library with dome
  R(x, 46, 28, 60, 16, '#b8574a');
  for (let py = 30; py < 44; py += 3) R(x, 46, py, 60, 1, '#a44b3f');
  R(x, 62, 24, 28, 4, '#f6efe2');
  for (let px = 64; px < 90; px += 4) R(x, px, 28, 2, 16, '#f6efe2');
  disc(x, 76, 22, 8, '#e9e4d8');
  R(x, 66, 22, 21, 3, '#e9e4d8');
  R(x, 75, 11, 2, 4, '#e9e4d8');
  R(x, 48, 33, 4, 5, '#3b4a63');
  R(x, 96, 33, 4, 5, '#3b4a63');
  // lawn
  for (let py = 44; py < BG_H; py += 1) {
    R(x, 0, py, BG_W, 1, Math.floor((py - 44) / 6) % 2 === 0 ? '#7cc46e' : '#72b864');
  }
  for (let py = 44; py < BG_H; py += 1) R(x, 70 + (py - 44) * 0.6, py, 8 + (py - 44) * 0.4, 1, '#e8d4b4');
  // big autumn tree
  R(x, 14, 28, 7, 46, '#6b4226');
  R(x, 14, 28, 2, 46, '#8f5834');
  R(x, 8, 70, 18, 4, '#5a3620');
  disc(x, 18, 18, 16, '#e0763a');
  disc(x, 6, 28, 10, '#d9533b');
  disc(x, 31, 28, 11, '#f2a03a');
  disc(x, 20, 8, 9, '#f2a03a');
  R(x, 10, 14, 4, 2, '#ffc46b');
  R(x, 24, 20, 5, 2, '#ffc46b');
  // fallen leaves on grass
  for (const [px, py, col] of [
    [8, 78, '#d9533b'],
    [26, 80, '#f2a03a'],
    [34, 76, '#e0763a'],
    [14, 84, '#f2c14e'],
  ] as Array<[number, number, string]>) {
    R(x, px, py, 3, 2, col);
  }
  // bench
  R(x, 96, 56, 36, 2, '#8f5834');
  R(x, 96, 60, 36, 2, '#8f5834');
  R(x, 96, 66, 36, 3, '#b8743a');
  R(x, 98, 69, 2, 7, '#3b3b42');
  R(x, 128, 69, 2, 7, '#3b3b42');
  R(x, 98, 56, 2, 10, '#3b3b42');
  R(x, 128, 56, 2, 10, '#3b3b42');
  return c;
}

function bgCafeWall(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  R(x, 0, 0, BG_W, BG_H, '#ecc996');
  for (let px = 0; px < BG_W; px += 12) R(x, px, 0, 1, 58, '#e0b980');
  R(x, 0, 52, BG_W, 36, '#8f5834');
  R(x, 0, 52, BG_W, 2, '#b8743a');
  // menu board
  R(x, 6, 5, 54, 34, '#8f5834');
  R(x, 8, 7, 50, 30, '#2f3b36');
  R(x, 12, 10, 18, 2, '#ffd152');
  for (const [py, w] of [
    [16, 30],
    [21, 26],
    [26, 32],
    [31, 22],
  ]) {
    R(x, 12, py, w, 1, '#e8e2d6');
    R(x, 48, py, 6, 1, '#f2b866');
  }
  // shelf with cups
  R(x, 72, 20, 66, 3, '#6b4226');
  for (let px = 76; px < 132; px += 9) {
    R(x, px, 13, 6, 7, ['#fff8eb', '#d94b43', '#4f8bc9', '#7dbf87'][(px / 9) % 4 | 0]);
  }
  R(x, 72, 36, 66, 3, '#6b4226');
  disc(x, 82, 31, 5, '#6ec277');
  R(x, 79, 33, 6, 3, '#b8743a');
  R(x, 96, 28, 12, 8, '#565b66');
  R(x, 98, 30, 8, 2, '#c7ccd3');
  R(x, 114, 30, 18, 6, '#e8d4b4');
  // string lights
  for (let px = 2; px < BG_W; px += 8) {
    R(x, px, 2 + ((px / 8) % 2), 2, 2, ['#ffd152', '#f29bb5', '#9fd0f0'][(px / 8) % 3 | 0]);
  }
  return c;
}

function bgCafeCounter(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  R(x, 0, 58, BG_W, 30, '#b8743a');
  R(x, 0, 58, BG_W, 4, '#d9a066');
  R(x, 0, 58, BG_W, 1, '#f0c48a');
  for (let px = 6; px < BG_W; px += 16) R(x, px, 64, 1, 24, '#9e6230');
  // register
  R(x, 4, 48, 20, 10, '#565b66');
  R(x, 6, 50, 16, 4, '#9fd0a8');
  // tip jar
  R(x, 116, 46, 12, 12, '#d9eef5');
  R(x, 116, 46, 12, 2, '#ffffff');
  R(x, 118, 41, 8, 2, '#8a8f98');
  return c;
}

function bgFriendWall(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  R(x, 0, 0, BG_W, BG_H, '#ecc996');
  for (let px = 0; px < BG_W; px += 12) R(x, px, 0, 1, BG_H, '#e0b980');
  R(x, 18, 8, 50, 36, '#8f5834');
  R(x, 20, 10, 46, 32, '#bfe0f2');
  R(x, 20, 30, 46, 12, '#8ccf7e');
  disc(x, 34, 30, 7, '#5c9a5a');
  disc(x, 52, 28, 9, '#e0763a');
  R(x, 42, 10, 2, 32, '#8f5834');
  R(x, 96, 10, 28, 20, '#8f5834');
  R(x, 98, 12, 24, 16, '#f29bb5');
  disc(x, 110, 20, 5, '#fff8eb');
  for (let px = 2; px < BG_W; px += 8) {
    R(x, px, 2 + ((px / 8) % 2), 2, 2, ['#ffd152', '#f29bb5', '#9fd0f0'][(px / 8) % 3 | 0]);
  }
  return c;
}

function bgTable(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  R(x, 0, 60, BG_W, 28, '#b8743a');
  R(x, 0, 60, BG_W, 3, '#d9a066');
  R(x, 0, 60, BG_W, 1, '#f0c48a');
  for (let px = 10; px < BG_W; px += 22) R(x, px, 66, 14, 1, '#a46634');
  oval(x, 40, 72, 18, 6, '#fff8eb');
  oval(x, 40, 72, 14, 4, '#f4ede0');
  oval(x, 104, 72, 18, 6, '#fff8eb');
  oval(x, 104, 72, 14, 4, '#f4ede0');
  return c;
}

function bgNight(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  const sky = ['#161a36', '#1c2240', '#232a4c', '#2c3358', '#363d66', '#41477a'];
  sky.forEach((color, i) => R(x, 0, i * 11, BG_W, 11, color));
  let seed = 7;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  for (let i = 0; i < 46; i += 1) {
    R(x, Math.floor(rand() * BG_W), Math.floor(rand() * 50), 1, 1, rand() > 0.7 ? '#fff8cf' : '#9aa6d6');
  }
  oval(x, 72, 112, 120, 46, '#2f5a46');
  oval(x, 72, 114, 116, 42, '#36684f');
  for (let i = 0; i < 26; i += 1) {
    const px = Math.floor(rand() * BG_W);
    const py = 72 + Math.floor(rand() * 16);
    R(x, px, py, 1, 2, '#2a4f3d');
  }
  return c;
}

/* ---------------------------------------------------------------- registry */

export const MINIGAME_ART: Record<string, () => HTMLCanvasElement> = {
  'mg-clock': clock,
  'mg-pan': pan,
  'mg-egg-raw': eggRaw,
  'mg-egg-cooked': eggCooked,
  'mg-toast': toast,
  'mg-pot': coffeePot,
  'mg-laptop': laptop,
  'mg-id': studentId,
  'mg-keys': keys,
  'mg-charger': charger,
  'mg-sock': sock,
  'mg-pizza': pizzaBox,
  'mg-banana': banana,
  'mg-book': book,
  'mg-hoodie': hoodie,
  'mg-paper': paperBall,
  'mg-can': sodaCan,
  'mg-headphones': headphones,
  'mg-leaf-0': () => leaf('#d9533b', '#a93a2a'),
  'mg-leaf-1': () => leaf('#f0913a', '#b8612a'),
  'mg-leaf-2': () => leaf('#f2c14e', '#c99a2e'),
  'mg-latte': latte,
  'mg-tea': tea,
  'mg-croissant': croissant,
  'mg-coin': coin,
  'mg-sheep-0': () => sheep(0),
  'mg-sheep-1': () => sheep(1),
  'mg-fence': fence,
  'mg-moon': moon,
  'mg-star': star,
  'mg-heart': () => heart(true),
  'mg-heart-empty': () => heart(false),
  'mg-fries': fries,
  'mg-fry': fry,
  'mg-sandwich': sandwich,
  'mg-check': check,
  'mg-pencil': pencil,
  'mg-squirrel': squirrel,
  'mg-phone': phone,
  'mg-mug': mugEmpty,
  'fx-dust': dust,
  'fx-spark': spark,
  'fx-steam': steam,
  'mgbg-alarm': bgAlarm,
  'mgbg-kitchen': bgKitchen,
  'mgbg-floor': bgFloor,
  'mgbg-chalk': bgChalkboard,
  'mgbg-desk-day': () => bgDesk('day'),
  'mgbg-desk-cafe': () => bgDesk('cafe'),
  'mgbg-desk-night': () => bgDesk('night'),
  'mgbg-mall': bgMall,
  'mgbg-cafe': bgCafeWall,
  'mgbg-counter': bgCafeCounter,
  'mgbg-friend': bgFriendWall,
  'mgbg-table': bgTable,
  'mgbg-night': bgNight,
};

for (const [name, draw] of Object.entries(EMOTES)) {
  MINIGAME_ART[`emote-${name}`] = () => bubble(draw);
}
