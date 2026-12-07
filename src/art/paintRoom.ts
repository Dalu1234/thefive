import { ROOMS, type Furniture, type RoomId } from '../data/rooms';
import { DECOR_PAD, decorCanvas, decorSeed, decorShadow } from './decor';
import {
  BRASS,
  BRICK,
  CHALK,
  CHERRY,
  CORAL,
  CREAM,
  FOREST,
  LEAF,
  LINEN,
  MUSTARD,
  NAVY,
  PAPER,
  PLUM,
  bayer,
  SAGE,
  SKYBLUE,
  STEEL,
  TEAL,
  TERRACOTTA,
  WOOD_DARK,
  WOOD_PALE,
  WOOD_RED,
  WOOD_WARM,
  dither,
  ditherV,
  fill,
  grain,
  hexToRgb,
  inset,
  oval,
  px,
  rng,
  slab,
  solid,
  speckle,
  type Ramp,
} from './shade';

export type ThemeName = 'morning' | 'day' | 'cafe' | 'night';

type Ctx = CanvasRenderingContext2D;
type Rand = () => number;

/* ------------------------------------------------------------------ styles */

interface RoomStyle {
  wall: Ramp;
  wallPattern: 'stripe' | 'plaster' | 'brick' | 'damask';
  wainscot: Ramp;
  trim: Ramp;
  floor: Ramp;
  floorKind: 'planks' | 'checker' | 'parquet';
  tileA?: Ramp;
  tileB?: Ramp;
}

const STYLE: Record<RoomId, RoomStyle> = {
  dorm: {
    wall: ['#4a3a2c', '#bda57f', '#d3bd96', '#e2cfaa', '#efe0c0'],
    wallPattern: 'stripe',
    wainscot: TEAL,
    trim: WOOD_DARK,
    floor: WOOD_WARM,
    floorKind: 'planks',
  },
  classroom: {
    wall: ['#3a4440', '#a9b6aa', '#c2cdbf', '#d4ddcf', '#e4ebde'],
    wallPattern: 'plaster',
    wainscot: WOOD_PALE,
    trim: WOOD_WARM,
    floor: WOOD_PALE,
    floorKind: 'planks',
  },
  cafe: {
    wall: BRICK,
    wallPattern: 'brick',
    wainscot: FOREST,
    trim: WOOD_DARK,
    floor: WOOD_RED,
    floorKind: 'checker',
    tileA: ['#3d3226', '#cdb995', '#e3d2b1', '#efe2c6', '#faf1dc'],
    tileB: ['#132322', '#2b4a46', '#3a615b', '#4c7a71', '#6a988a'],
  },
  library: {
    wall: ['#0e1a14', '#1d3428', '#284634', '#345a42', '#46735a'],
    wallPattern: 'damask',
    wainscot: WOOD_RED,
    trim: WOOD_DARK,
    floor: WOOD_DARK,
    floorKind: 'planks',
  },
};

interface Sky {
  top: string;
  bottom: string;
  far: string;
  near: string;
  night: boolean;
}

const SKIES: Record<ThemeName, Sky> = {
  morning: { top: '#7fc2e6', bottom: '#ffdca0', far: '#9aa9b8', near: '#4f8a5a', night: false },
  day: { top: '#5fb0e4', bottom: '#c8ecfa', far: '#8fa4b4', near: '#4a8a52', night: false },
  cafe: { top: '#e9a86a', bottom: '#ffe0a3', far: '#b98a7a', near: '#5c7a48', night: false },
  night: { top: '#0a1128', bottom: '#28305a', far: '#1c2340', near: '#121a24', night: true },
};

/* ------------------------------------------------------------------ entry */

export function paintRoom(ctx: Ctx, roomId: RoomId, themeName: ThemeName): void {
  const room = ROOMS[roomId];
  const style = STYLE[roomId];
  const sky = SKIES[themeName];
  const night = themeName === 'night';
  const rand = rng(roomId.length * 7919 + room.wallH * 31);
  const wallH = room.wallH;

  paintFloor(ctx, wallH, style, rand);
  paintWall(ctx, wallH, style, roomId, rand);

  for (const item of room.furniture) {
    if (item.kind === 'window') drawWindow(ctx, item, sky, roomId, rand);
    if (item.kind === 'chalkboard') drawBoard(ctx, item, rand);
    if (item.kind === 'poster') drawPoster(ctx, item, rand);
    if (item.kind === 'door') drawDoor(ctx, item);
  }
  paintWallDecor(ctx, roomId, wallH, night, rand);

  for (const item of room.furniture) if (item.kind === 'rug') drawRug(ctx, item, roomId);
  paintFloorDecor(ctx, roomId, wallH, rand);

  // Contact shadows: every solid sits in a dark pool so nothing floats on the floor.
  for (const item of room.furniture) {
    if (!item.solid) continue;
    const footY = item.y + item.h;
    ctx.fillStyle = 'rgba(18, 10, 6, 0.32)';
    ctx.fillRect(item.x - 2, footY - 2, item.w + 6, 4);
    dither(ctx, item.x - 3, footY + 2, item.w + 8, 3, 'rgba(18, 10, 6, 0.38)', 0.5);
  }

  const order = ['bed', 'desk', 'shelf', 'table', 'counter', 'stool'];
  for (const kind of order) {
    for (const item of room.furniture) {
      if (item.kind !== kind) continue;
      if (kind === 'bed') drawBed(ctx, item, rand);
      if (kind === 'desk') drawDesk(ctx, item, roomId, rand);
      if (kind === 'shelf') drawShelf(ctx, item, roomId, rand);
      if (kind === 'table') drawTable(ctx, item, roomId, rand);
      if (kind === 'counter') drawCounter(ctx, item, rand);
      if (kind === 'stool') drawStool(ctx, item);
    }
  }
  paintFurnitureExtras(ctx, roomId, rand);

  for (const item of room.furniture) {
    if (item.kind === 'plant') drawPlant(ctx, item, rand);
    if (item.kind === 'lamp') drawLamp(ctx, item, roomId, night);
    if (item.kind === 'backpack') drawPack(ctx, item);
    if (item.kind === 'laptop') drawLaptop(ctx, item);
    if (item.kind === 'clock') drawAlarm(ctx, item);
    if (item.kind === 'books') drawBookStack(ctx, item, rand);
  }

  // Free-standing props, back to front, each with a contact shadow
  const decor = room.decor.map((d, i) => ({ d, i })).sort((a, b) => a.d.y + a.d.h - (b.d.y + b.d.h));
  for (const { d } of decor) decorShadow(ctx, d);
  for (const { d, i } of decor) ctx.drawImage(decorCanvas(d, decorSeed(roomId, i), night), d.x - DECOR_PAD, d.y - d.rise - DECOR_PAD);

  paintFrame(ctx);
}

/* ------------------------------------------------------------------ helpers */

function mix(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function leaf(ctx: Ctx, x: number, y: number, s: number, r: Ramp, tone: number): void {
  oval(ctx, x, y, s + 1, Math.max(1, s), r[0]);
  oval(ctx, x, y, s, Math.max(1, s - 1), r[tone]);
  if (s >= 2) {
    px(ctx, x - Math.floor(s / 2), y - Math.max(0, s - 2), r[Math.min(4, tone + 1)]);
    px(ctx, x + 1, y + 1, r[Math.max(1, tone - 1)]);
  }
}

/** A clump of foliage: dark leaves behind, lit leaves on top-left, so it reads round. */
export function foliage(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, rand: Rand, count: number, r: Ramp = LEAF): void {
  const leaves: Array<[number, number, number, number]> = [];
  for (let i = 0; i < count; i += 1) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand());
    const lx = cx + Math.cos(a) * rx * d;
    const ly = cy + Math.sin(a) * ry * d;
    const lit = (cx - lx) / rx + (cy - ly) / ry;
    const tone = lit > 0.5 ? 4 : lit > -0.1 ? 3 : lit > -0.7 ? 2 : 1;
    leaves.push([lx, ly, 2 + Math.floor(rand() * 2), tone]);
  }
  leaves.sort((a, b) => a[3] - b[3]);
  for (const [lx, ly, s, tone] of leaves) leaf(ctx, Math.round(lx), Math.round(ly), s, r, Math.min(4, tone));
}

export function bookRow(ctx: Ctx, x: number, baseY: number, w: number, maxH: number, rand: Rand, dark = false): void {
  const ramps: Ramp[] = [CHERRY, NAVY, MUSTARD, FOREST, TEAL, PLUM, CORAL, WOOD_RED, SAGE, PAPER];
  let bx = x;
  while (bx < x + w - 3) {
    const roll = rand();
    if (roll < 0.06 && bx < x + w - 14) {
      // gap with a small object: a box, a mug or a tiny plant
      const kind = rand();
      if (kind < 0.4) {
        slab(ctx, bx + 1, baseY - 7, 9, 7, CREAM);
      } else if (kind < 0.7) {
        slab(ctx, bx + 2, baseY - 8, 6, 8, TERRACOTTA);
        foliage(ctx, bx + 5, baseY - 11, 4, 3, rand, 5);
      } else {
        slab(ctx, bx + 2, baseY - 6, 6, 6, LINEN);
      }
      bx += 11;
      continue;
    }
    const bw = 3 + Math.floor(rand() * 3);
    const bh = Math.max(6, Math.min(maxH, maxH - Math.floor(rand() * 6)));
    const r = ramps[Math.floor(rand() * ramps.length)];
    const leanEnd = roll > 0.93 && bx > x + 6;
    if (leanEnd) {
      // a leaning book, stepped diagonal
      for (let i = 0; i < bh; i += 1) {
        const off = Math.floor((i / bh) * 4);
        fill(ctx, bx + off, baseY - i - 1, bw, 1, i === bh - 1 ? r[0] : r[dark ? 1 : 2]);
        px(ctx, bx + off, baseY - i - 1, r[0]);
        px(ctx, bx + off + bw - 1, baseY - i - 1, r[0]);
      }
      bx += bw + 5;
      continue;
    }
    fill(ctx, bx, baseY - bh, bw + 1, bh, r[0]);
    fill(ctx, bx + 1, baseY - bh + 1, bw - 1, bh - 1, r[dark ? 1 : 2]);
    fill(ctx, bx + 1, baseY - bh + 1, 1, bh - 1, r[dark ? 2 : 3]);
    if (bh > 8) {
      fill(ctx, bx + 1, baseY - bh + 3, bw - 1, 1, rand() > 0.5 ? BRASS[3] : r[4]);
      fill(ctx, bx + 1, baseY - 4, bw - 1, 1, r[1]);
    }
    bx += bw + 1;
  }
}

/* ------------------------------------------------------------------ floor */

function paintFloor(ctx: Ctx, wallH: number, s: RoomStyle, rand: Rand): void {
  if (s.floorKind === 'checker') paintChecker(ctx, wallH, s, rand);
  else if (s.floorKind === 'parquet') paintParquet(ctx, wallH, s.floor, rand);
  else paintPlanks(ctx, wallH, s.floor, rand);

  // Large-scale wear: sun-bleached and scuffed patches so the floor is not one flat tone
  for (let i = 0; i < 9; i += 1) {
    const cx = 30 + rand() * 452;
    const cy = wallH + 30 + rand() * (330 - wallH);
    const rx = 34 + rand() * 60;
    const ry = 12 + rand() * 22;
    const color = i % 3 === 0 ? 'rgba(20, 10, 4, 0.16)' : 'rgba(255, 236, 200, 0.13)';
    ctx.fillStyle = color;
    for (let yy = Math.floor(cy - ry); yy <= cy + ry; yy += 1) {
      if (yy < wallH || yy >= 376) continue;
      for (let xx = Math.floor(cx - rx); xx <= cx + rx; xx += 1) {
        const dd = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2;
        if (dd < 1 && bayer(xx, yy) < (1 - dd) * 0.7) ctx.fillRect(xx, yy, 1, 1);
      }
    }
  }
  // Scuffs and scratches
  for (let i = 0; i < 26; i += 1) {
    const sx = 16 + Math.floor(rand() * 470);
    const sy = wallH + 14 + Math.floor(rand() * (350 - wallH));
    const len = 3 + Math.floor(rand() * 7);
    for (let k = 0; k < len; k += 1) px(ctx, sx + k, sy + Math.floor(k / 3), i % 2 ? 'rgba(255,240,210,0.22)' : 'rgba(20,10,4,0.25)');
  }

  // Ambient occlusion where floor meets wall
  fill(ctx, 0, wallH, 512, 2, 'rgba(14, 8, 4, 0.55)');
  ditherV(ctx, 0, wallH + 2, 512, 8, 'rgba(14, 8, 4, 0.45)', 0.75, 0.05);
}

function paintPlanks(ctx: Ctx, wallH: number, r: Ramp, rand: Rand): void {
  const tones = [r[2], mix(r[2], r[3], 0.3), mix(r[2], r[1], 0.22), r[2], mix(r[2], r[3], 0.15)];
  const rowH = 10;
  for (let y = wallH; y < 384; y += rowH) {
    let x = -Math.floor(rand() * 70);
    while (x < 512) {
      const len = 34 + Math.floor(rand() * 64);
      const tone = tones[Math.floor(rand() * tones.length)];
      fill(ctx, x, y, len, rowH, tone);
      fill(ctx, x, y, len, 1, mix(tone, r[4], 0.3));
      fill(ctx, x, y + rowH - 1, len, 1, r[1]);
      grain(ctx, x + 2, y + 2, len - 4, rowH - 4, mix(tone, r[1], 0.35), 2, rand);
      if (rand() < 0.08) grain(ctx, x + 2, y + 2, len - 4, rowH - 4, mix(tone, r[4], 0.25), 1, rand);
      if (rand() < 0.1) {
        const kx = x + 6 + Math.floor(rand() * Math.max(1, len - 14));
        fill(ctx, kx - 1, y + 4, 4, 2, r[1]);
        px(ctx, kx, y + 4, r[0]);
        px(ctx, kx + 1, y + 5, r[0]);
      }
      fill(ctx, x, y, 1, rowH, r[0]);
      px(ctx, x + 2, y + 2, r[1]);
      px(ctx, x + len - 3, y + rowH - 3, r[1]);
      x += len;
    }
  }
  speckle(ctx, 0, wallH, 512, 384 - wallH, [mix(r[2], r[1], 0.5)], 0.004, rand);
}

function paintParquet(ctx: Ctx, wallH: number, r: Ramp, rand: Rand): void {
  const size = 16;
  for (let y = wallH; y < 384; y += size) {
    for (let x = 0; x < 512; x += size) {
      const horizontal = ((x + y) / size) % 2 === 0;
      for (let i = 0; i < 4; i += 1) {
        const tone = [r[2], r[3], mix(r[2], r[3], 0.5), mix(r[1], r[2], 0.7)][Math.floor(rand() * 4)];
        if (horizontal) {
          fill(ctx, x, y + i * 4, size, 4, tone);
          fill(ctx, x, y + i * 4, size, 1, mix(tone, r[4], 0.4));
          fill(ctx, x, y + i * 4 + 3, size, 1, r[1]);
        } else {
          fill(ctx, x + i * 4, y, 4, size, tone);
          fill(ctx, x + i * 4, y, 1, size, mix(tone, r[4], 0.4));
          fill(ctx, x + i * 4 + 3, y, 1, size, r[1]);
        }
      }
      fill(ctx, x, y, size, 1, r[0]);
      fill(ctx, x, y, 1, size, r[0]);
    }
  }
  speckle(ctx, 0, wallH, 512, 384 - wallH, [r[1], r[4]], 0.01, rand);
}

function paintChecker(ctx: Ctx, wallH: number, s: RoomStyle, rand: Rand): void {
  const a = s.tileA!;
  const b = s.tileB!;
  const size = 16;
  for (let y = wallH, row = 0; y < 384; y += size, row += 1) {
    for (let x = 0, col = 0; x < 512; x += size, col += 1) {
      const t = (row + col) % 2 === 0 ? a : b;
      fill(ctx, x, y, size, size, t[2]);
      fill(ctx, x + 1, y + 1, size - 2, 1, t[4]);
      fill(ctx, x + 1, y + 2, 1, size - 3, t[3]);
      fill(ctx, x + 1, y + size - 2, size - 2, 1, t[1]);
      fill(ctx, x + size - 2, y + 2, 1, size - 4, t[1]);
      if (rand() < 0.18) {
        // a hairline crack or chip
        const cx = x + 3 + Math.floor(rand() * 9);
        const cy = y + 3 + Math.floor(rand() * 9);
        px(ctx, cx, cy, t[1]);
        px(ctx, cx + 1, cy + 1, t[1]);
        px(ctx, cx + 1, cy + 2, t[1]);
      }
      fill(ctx, x, y, size, 1, '#2a1d14');
      fill(ctx, x, y, 1, size, '#2a1d14');
    }
  }
  speckle(ctx, 0, wallH, 512, 384 - wallH, ['#8c7a62'], 0.002, rand);
}

/* ------------------------------------------------------------------ wall */

function paintWall(ctx: Ctx, wallH: number, s: RoomStyle, roomId: RoomId, rand: Rand): void {
  const top = 48;
  const w = s.wall;
  const wainTop = wallH - 30;
  fill(ctx, 0, top, 512, wallH - top, w[2]);

  if (s.wallPattern === 'stripe') {
    for (let x = 0; x < 512; x += 14) {
      fill(ctx, x + 2, top, 4, wainTop - top, w[3]);
      fill(ctx, x + 6, top, 1, wainTop - top, w[1]);
      for (let y = top + 6 + ((x / 14) % 2) * 6; y < wainTop - 2; y += 12) {
        px(ctx, x + 10, y, w[1]);
        px(ctx, x + 9, y + 1, w[1]);
        px(ctx, x + 11, y + 1, w[1]);
        px(ctx, x + 10, y + 2, w[1]);
      }
    }
    speckle(ctx, 0, top, 512, wainTop - top, [w[1], w[4]], 0.02, rand);
  } else if (s.wallPattern === 'plaster') {
    speckle(ctx, 0, top, 512, wainTop - top, [w[1], w[3], w[4]], 0.05, rand);
    for (let i = 0; i < 26; i += 1) {
      const sx = Math.floor(rand() * 500);
      const sy = top + Math.floor(rand() * (wainTop - top - 6));
      dither(ctx, sx, sy, 10 + Math.floor(rand() * 12), 4 + Math.floor(rand() * 5), w[3], 0.35);
    }
  } else if (s.wallPattern === 'brick') {
    const bh = 7;
    for (let y = top, row = 0; y < wainTop; y += bh, row += 1) {
      const offset = row % 2 === 0 ? 0 : 8;
      for (let x = -offset; x < 512; x += 16) {
        const tone = [w[2], w[3], mix(w[2], w[1], 0.4), w[2], mix(w[2], '#6b5a4e', 0.3)][Math.floor(rand() * 5)];
        fill(ctx, x + 1, y + 1, 15, bh - 1, tone);
        fill(ctx, x + 1, y + 1, 15, 1, mix(tone, w[4], 0.5));
        fill(ctx, x + 1, y + bh - 1, 15, 1, w[1]);
        if (rand() < 0.25) px(ctx, x + 3 + Math.floor(rand() * 10), y + 3, w[1]);
      }
      fill(ctx, 0, y, 512, 1, '#5e4a3c');
    }
    speckle(ctx, 0, top, 512, wainTop - top, ['#c9b29a', w[1]], 0.015, rand);
  } else {
    // damask: repeating lozenge motif
    for (let y = top; y < wainTop; y += 16) {
      for (let x = ((y - top) / 16) % 2 === 0 ? 0 : 8; x < 512; x += 16) {
        const cx = x + 8;
        const cy = y + 8;
        for (let i = 0; i < 4; i += 1) {
          px(ctx, cx - i, cy - 3 + i, w[3]);
          px(ctx, cx + i, cy - 3 + i, w[3]);
          px(ctx, cx - i, cy + 3 - i, w[3]);
          px(ctx, cx + i, cy + 3 - i, w[3]);
        }
        px(ctx, cx, cy, BRASS[2]);
      }
    }
    speckle(ctx, 0, top, 512, wainTop - top, [w[1], w[3]], 0.03, rand);
  }

  // Crown molding and its cast shadow
  const t = s.trim;
  fill(ctx, 0, top, 512, 1, t[0]);
  fill(ctx, 0, top + 1, 512, 2, t[3]);
  fill(ctx, 0, top + 3, 512, 1, t[4]);
  fill(ctx, 0, top + 4, 512, 2, t[2]);
  fill(ctx, 0, top + 6, 512, 1, t[1]);
  fill(ctx, 0, top + 7, 512, 1, t[0]);
  ditherV(ctx, 0, top + 8, 512, 6, 'rgba(20, 12, 8, 0.4)', 0.7, 0.05);

  // Wainscot: chair rail, recessed panels, baseboard
  const r = s.wainscot;
  fill(ctx, 0, wainTop, 512, wallH - wainTop, r[2]);
  fill(ctx, 0, wainTop - 4, 512, 1, t[0]);
  fill(ctx, 0, wainTop - 3, 512, 1, t[4]);
  fill(ctx, 0, wainTop - 2, 512, 1, t[3]);
  fill(ctx, 0, wainTop - 1, 512, 1, t[1]);
  fill(ctx, 0, wainTop, 512, 1, t[0]);
  ditherV(ctx, 0, wainTop + 1, 512, 3, r[1], 0.8, 0.1);
  for (let x = 8; x < 504; x += 30) {
    inset(ctx, x, wainTop + 5, 24, wallH - wainTop - 14, r);
    fill(ctx, x + 3, wainTop + 8, 18, 1, r[3]);
    fill(ctx, x + 3, wainTop + 8, 1, wallH - wainTop - 19, r[3]);
  }
  speckle(ctx, 0, wainTop, 512, wallH - wainTop - 6, [r[1], r[3]], 0.02, rand);
  fill(ctx, 0, wallH - 7, 512, 1, t[0]);
  fill(ctx, 0, wallH - 6, 512, 1, t[4]);
  fill(ctx, 0, wallH - 5, 512, 3, t[2]);
  fill(ctx, 0, wallH - 2, 512, 1, t[1]);
  fill(ctx, 0, wallH - 1, 512, 1, t[0]);

  if (roomId === 'cafe') {
    // exposed beam under the ceiling
    solid(ctx, 0, 48, 512, 9, 3, WOOD_DARK);
    for (let x = 30; x < 512; x += 96) {
      px(ctx, x, 52, BRASS[3]);
      px(ctx, x + 1, 52, BRASS[2]);
    }
  }
}

/* -------------------------------------------------------------- wall items */

function drawWindow(ctx: Ctx, item: Furniture, sky: Sky, roomId: RoomId, rand: Rand): void {
  const x = item.x;
  const w = item.w;
  const wy = Math.max(58, item.y + 22);
  const wh = Math.min(item.h - 4, 56);
  const frame: Ramp = roomId === 'cafe' ? WOOD_DARK : roomId === 'library' ? WOOD_RED : CREAM;

  // Outer casing
  slab(ctx, x - 4, wy - 4, w + 8, wh + 8, frame);
  const gx = x + 2;
  const gy = wy + 2;
  const gw = w - 4;
  const gh = wh - 4;

  // Sky gradient
  fill(ctx, gx, gy, gw, gh, sky.top);
  ditherV(ctx, gx, gy + Math.floor(gh * 0.25), gw, Math.ceil(gh * 0.75), sky.bottom, 0.0, 1.0);

  if (sky.night) {
    for (let i = 0; i < Math.floor(gw * gh * 0.012); i += 1) {
      px(ctx, gx + Math.floor(rand() * gw), gy + Math.floor(rand() * gh * 0.6), rand() > 0.7 ? '#ffffff' : '#9fb0e0');
    }
    oval(ctx, gx + gw - 12, gy + 9, 4, 4, '#fff4c8');
    oval(ctx, gx + gw - 10, gy + 8, 3, 3, sky.top);
  } else {
    // sun haze and clouds
    oval(ctx, gx + gw - 14, gy + 10, 5, 5, mix(sky.bottom, '#ffffff', 0.6));
    dither(ctx, gx + gw - 24, gy + 2, 20, 18, mix(sky.bottom, '#ffffff', 0.5), 0.25);
    for (let i = 0; i < 2; i += 1) {
      const cx = gx + 6 + Math.floor(rand() * Math.max(4, gw - 26));
      const cy = gy + 5 + i * 8;
      fill(ctx, cx, cy, 14, 3, '#ffffff');
      fill(ctx, cx + 3, cy - 2, 8, 2, '#ffffff');
      fill(ctx, cx + 1, cy + 3, 12, 1, mix(sky.top, '#ffffff', 0.5));
    }
  }

  // Skyline: far buildings, then trees
  const horizon = gy + gh - 16;
  for (let bx = gx; bx < gx + gw; ) {
    const bw = 6 + Math.floor(rand() * 10);
    const bh = 6 + Math.floor(rand() * 10);
    fill(ctx, bx, horizon - bh, bw, bh + 16, sky.far);
    fill(ctx, bx, horizon - bh, bw, 1, mix(sky.far, '#ffffff', sky.night ? 0.1 : 0.3));
    for (let wy2 = horizon - bh + 3; wy2 < horizon + 4; wy2 += 4) {
      for (let wx = bx + 2; wx < bx + bw - 1; wx += 3) {
        if (rand() < (sky.night ? 0.35 : 0.5)) px(ctx, wx, wy2, sky.night ? '#ffd47a' : mix(sky.far, '#ffffff', 0.45));
      }
    }
    bx += bw + 1;
  }
  for (let tx = gx - 2; tx < gx + gw + 2; tx += 7) {
    const th = 5 + Math.floor(rand() * 5);
    oval(ctx, tx, horizon + 6 - th / 2, 5, th, sky.near);
    oval(ctx, tx - 1, horizon + 4 - th / 2, 3, Math.max(1, th - 3), mix(sky.near, '#ffffff', sky.night ? 0.05 : 0.2));
  }
  fill(ctx, gx, horizon + 8, gw, gh - (horizon + 8 - gy), mix(sky.near, '#000000', 0.25));

  // Glass sheen
  for (let i = 0; i < Math.min(gw, gh); i += 1) {
    if (i % 9 < 2) continue;
    px(ctx, gx + 4 + i, gy + gh - 4 - i, 'rgba(255,255,255,0.18)');
  }

  // Mullions
  const mx = x + Math.floor(w / 2) - 1;
  const my = wy + Math.floor(wh / 2) - 1;
  fill(ctx, mx, gy, 3, gh, frame[0]);
  fill(ctx, mx + 1, gy, 1, gh, frame[3]);
  fill(ctx, gx, my, gw, 3, frame[0]);
  fill(ctx, gx, my + 1, gw, 1, frame[3]);

  if (roomId === 'classroom') {
    // blinds pulled a third of the way down
    const bh = Math.floor(gh * 0.34);
    for (let y = gy; y < gy + bh; y += 3) {
      fill(ctx, gx, y, gw, 2, LINEN[3]);
      fill(ctx, gx, y + 2, gw, 1, LINEN[1]);
    }
    fill(ctx, gx, gy + bh, gw, 2, LINEN[0]);
    fill(ctx, gx + gw - 6, gy + bh + 2, 1, 10, LINEN[1]);
    px(ctx, gx + gw - 6, gy + bh + 12, BRASS[3]);
  } else {
    // curtains with folds and tie-backs
    const curtain: Ramp = roomId === 'cafe' ? MUSTARD : roomId === 'library' ? CHERRY : CORAL;
    for (const side of [0, 1]) {
      const cw = Math.max(10, Math.floor(w * 0.18));
      const cx = side === 0 ? x - 6 : x + w + 6 - cw;
      fill(ctx, cx, wy - 8, cw, wh + 14, curtain[0]);
      for (let i = 0; i < cw - 2; i += 1) {
        const tone = [curtain[2], curtain[3], curtain[2], curtain[1]][i % 4];
        fill(ctx, cx + 1 + i, wy - 7, 1, wh + 12, tone);
      }
      // gathered at the tie-back
      const tieY = wy + Math.floor(wh * 0.62);
      fill(ctx, cx, tieY, cw, 3, BRASS[0]);
      fill(ctx, cx + 1, tieY + 1, cw - 2, 1, BRASS[3]);
    }
    // curtain rod
    fill(ctx, x - 10, wy - 10, w + 20, 3, BRASS[0]);
    fill(ctx, x - 9, wy - 9, w + 18, 1, BRASS[3]);
    oval(ctx, x - 11, wy - 9, 2, 2, BRASS[2]);
    oval(ctx, x + w + 10, wy - 9, 2, 2, BRASS[2]);
  }

  // Sill with a small potted succulent
  solid(ctx, x - 6, wy + wh + 2, w + 12, 6, 3, frame);
  if (roomId !== 'classroom') {
    const pxs = x + w - 18;
    slab(ctx, pxs, wy + wh - 5, 8, 7, TERRACOTTA);
    foliage(ctx, pxs + 4, wy + wh - 8, 4, 3, rand, 6, SAGE);
  }
}

function drawBoard(ctx: Ctx, item: Furniture, rand: Rand): void {
  const x = item.x;
  const w = item.w;
  const by = Math.max(58, item.y + 34);
  const bh = Math.min(item.h - 18, 50);
  slab(ctx, x - 3, by - 3, w + 6, bh + 6, WOOD_PALE);
  fill(ctx, x, by, w, bh, CHALK[2]);
  // erased smudges
  for (let i = 0; i < 9; i += 1) {
    dither(ctx, x + Math.floor(rand() * (w - 30)), by + Math.floor(rand() * (bh - 10)), 18 + Math.floor(rand() * 20), 5 + Math.floor(rand() * 6), CHALK[3], 0.3);
  }
  dither(ctx, x, by, w, 4, CHALK[1], 0.5);

  // Handwriting: wobbly chalk "words"
  const chalk = '#e8efe6';
  for (let line = 0; line < 4; line += 1) {
    let cx = x + 8;
    const cy = by + 7 + line * 9;
    const end = x + Math.floor(w * 0.52) - Math.floor(rand() * 20);
    while (cx < end) {
      const wl = 4 + Math.floor(rand() * 10);
      for (let i = 0; i < wl; i += 1) {
        const hgt = rand() < 0.25 ? 3 : rand() < 0.5 ? 2 : 1;
        fill(ctx, cx + i, cy + 3 - hgt, 1, hgt, chalk);
        if (rand() < 0.3) px(ctx, cx + i, cy + 4, chalk);
      }
      cx += wl + 3;
    }
  }
  // underline + equals sign
  fill(ctx, x + 8, by + 43, 40, 1, '#f2d27a');

  // Graph: axes and a parabola
  const ox = x + Math.floor(w * 0.62);
  const oy = by + bh - 8;
  fill(ctx, ox, by + 6, 1, bh - 13, chalk);
  fill(ctx, ox, oy, Math.floor(w * 0.32), 1, chalk);
  for (let i = 0; i < Math.floor(w * 0.3); i += 1) {
    const t = i / (w * 0.3) - 0.5;
    const yy = Math.round(oy - 4 - (1 - t * t * 4) * (bh - 20));
    px(ctx, ox + 1 + i, yy, '#9ad4ea');
  }
  for (let i = 0; i < 5; i += 1) px(ctx, ox - 1, by + 10 + i * 6, chalk);

  // Boxed formula with a star
  fill(ctx, x + w - 38, by + 6, 30, 1, '#f2a7a0');
  fill(ctx, x + w - 38, by + 15, 30, 1, '#f2a7a0');
  fill(ctx, x + w - 38, by + 6, 1, 10, '#f2a7a0');
  fill(ctx, x + w - 9, by + 6, 1, 10, '#f2a7a0');
  for (let i = 0; i < 22; i += 3) fill(ctx, x + w - 34 + i, by + 10, 2, 2, chalk);

  // Tray with chalk and an eraser
  solid(ctx, x - 2, by + bh + 1, w + 4, 5, 2, WOOD_PALE);
  fill(ctx, x + 30, by + bh, 6, 2, '#ffffff');
  fill(ctx, x + 40, by + bh, 4, 2, '#f2d07a');
  fill(ctx, x + 47, by + bh, 4, 2, '#f2a7a0');
  slab(ctx, x + w - 34, by + bh - 3, 14, 5, NAVY);
  fill(ctx, x + w - 33, by + bh, 12, 1, LINEN[3]);
}

function drawPoster(ctx: Ctx, item: Furniture, rand: Rand): void {
  const x = item.x;
  const w = item.w;
  const py = Math.max(62, item.y + 24);
  // keep the frame clear of the chair rail
  const h = Math.min(item.h + 4, 20);
  slab(ctx, x - 2, py - 2, w + 4, h + 4, WOOD_DARK);
  // Illustration: sunset over mountains and a lake
  const ix = x + 1;
  const iy = py + 1;
  const iw = w - 2;
  const ih = h - 2;
  fill(ctx, ix, iy, iw, ih, '#f6c27a');
  ditherV(ctx, ix, iy, iw, Math.floor(ih * 0.55), '#e8735a', 1, 0);
  oval(ctx, ix + Math.floor(iw * 0.65), iy + Math.floor(ih * 0.45), 4, 4, '#fff1c2');
  for (let i = 0; i < iw; i += 1) {
    const peak = Math.abs(((i * 7) % 23) - 11);
    fill(ctx, ix + i, iy + Math.floor(ih * 0.42) + peak / 2, 1, ih, '#6a4e7a');
  }
  for (let i = 0; i < iw; i += 1) {
    const peak = Math.abs(((i * 5 + 9) % 17) - 8);
    fill(ctx, ix + i, iy + Math.floor(ih * 0.58) + peak / 2, 1, ih, '#3d5a5c');
  }
  fill(ctx, ix, iy + ih - 6, iw, 6, '#2b4048');
  for (let i = 0; i < iw; i += 3) px(ctx, ix + i + (rand() > 0.5 ? 1 : 0), iy + ih - 4, '#f6c27a');
  // pins
  px(ctx, x, py - 1, CHERRY[3]);
  px(ctx, x + w - 1, py - 1, CHERRY[3]);
}

function drawDoor(ctx: Ctx, item: Furniture): void {
  const x = item.x;
  const w = item.w;
  const dy = Math.max(58, item.y - 2);
  const dh = item.y + item.h - dy;
  // casing
  slab(ctx, x - 4, dy - 4, w + 8, dh + 4, WOOD_DARK);
  fill(ctx, x, dy, w, dh, TEAL[0]);
  fill(ctx, x + 1, dy + 1, w - 2, dh - 1, TEAL[2]);
  fill(ctx, x + 1, dy + 1, 2, dh - 1, TEAL[3]);
  fill(ctx, x + w - 3, dy + 1, 2, dh - 1, TEAL[1]);
  // panels
  const ph = Math.floor((dh - 16) / 2);
  inset(ctx, x + 6, dy + 6, w - 12, ph, TEAL);
  inset(ctx, x + 6, dy + 10 + ph, w - 12, ph, TEAL);
  // peephole & number plate
  slab(ctx, x + Math.floor(w / 2) - 5, dy + 12, 10, 6, BRASS);
  px(ctx, x + Math.floor(w / 2) - 1, dy + 14, BRASS[0]);
  px(ctx, x + Math.floor(w / 2) + 1, dy + 14, BRASS[0]);
  // knob
  const ky = dy + Math.floor(dh * 0.54);
  oval(ctx, x + w - 8, ky, 3, 3, BRASS[0]);
  oval(ctx, x + w - 8, ky, 2, 2, BRASS[2]);
  px(ctx, x + w - 9, ky - 1, BRASS[4]);
  fill(ctx, x + w - 10, ky + 4, 5, 6, BRASS[1]);
  // threshold light leak
  fill(ctx, x + 2, item.y + item.h - 1, w - 4, 1, '#ffe8b0');
  // A doorway in the wall stands on the floor: a sill across the baseboard and a worn mat in front.
  const base = item.y + item.h;
  slab(ctx, x - 5, base, w + 10, 3, WOOD_DARK);
  fill(ctx, x + 1, base + 4, w - 2, 9, '#5a3b2a');
  fill(ctx, x + 2, base + 5, w - 4, 7, '#7a523a');
  for (let i = x + 3; i < x + w - 3; i += 2) px(ctx, i, base + 8, '#694530');
  fill(ctx, x + 1, base + 13, w - 2, 1, 'rgba(14, 8, 4, 0.45)');
}

/* ------------------------------------------------------------ wall decor */

function paintWallDecor(ctx: Ctx, roomId: RoomId, _wallH: number, night: boolean, rand: Rand): void {
  if (roomId === 'dorm') {
    // Fairy lights sagging along the crown molding
    let prev = 0;
    // The string ends on a hook (where a swag meets the molding) short of the door.
    const lightsEnd = 404;
    fill(ctx, lightsEnd - 1, 56, 3, 2, BRASS[1]);
    for (let x = 12; x <= lightsEnd; x += 1) {
      const sag = Math.round(Math.sin(((x - 12) / 56) * Math.PI) ** 2 * 6);
      px(ctx, x, 58 + sag, '#3a2a1e');
      if (x % 14 === 0) {
        const c = ['#ffd36b', '#ff8f7a', '#9fe3c4', '#ffb8d0', '#a8c8ff'][(x / 14) % 5];
        fill(ctx, x - 1, 59 + sag, 3, 3, mix(c, '#000000', 0.25));
        px(ctx, x, 60 + sag, night ? '#ffffff' : c);
        prev = sag;
      }
    }
    void prev;

    // UMD pennant
    const p = { x: 210, y: 72 };
    fill(ctx, p.x, p.y, 2, 20, WOOD_DARK[1]);
    for (let i = 0; i < 46; i += 1) {
      const half = Math.max(1, Math.round(8 * (1 - i / 46)));
      fill(ctx, p.x + 2 + i, p.y + 9 - half, 1, half * 2, i % 2 ? CHERRY[2] : CHERRY[3]);
      px(ctx, p.x + 2 + i, p.y + 9 - half, CHERRY[0]);
      px(ctx, p.x + 2 + i, p.y + 8 + half, CHERRY[0]);
    }
    fill(ctx, p.x + 6, p.y + 6, 12, 2, MUSTARD[4]);
    fill(ctx, p.x + 6, p.y + 10, 8, 2, MUSTARD[4]);

    // Corkboard with polaroids, notes and string
    const cb = { x: 292, y: 62, w: 62, h: 34 };
    slab(ctx, cb.x, cb.y, cb.w, cb.h, WOOD_WARM);
    fill(ctx, cb.x + 3, cb.y + 3, cb.w - 6, cb.h - 6, '#b88653');
    speckle(ctx, cb.x + 3, cb.y + 3, cb.w - 6, cb.h - 6, ['#9c6c3e', '#d1a273', '#8a5c34'], 0.35, rand);
    const notes: Array<[number, number, number, number, string, string]> = [
      [5, 5, 12, 12, '#fff2a8', '#e7d47a'],
      [20, 7, 13, 15, PAPER[3], PAPER[1]],
      [37, 4, 12, 11, '#ffc4c4', '#e59a9a'],
      [50, 9, 9, 13, PAPER[3], PAPER[1]],
      [8, 19, 11, 10, '#cdeac0', '#a7c99a'],
    ];
    for (const [nx, ny, nw, nh, c, d] of notes) {
      fill(ctx, cb.x + nx + 1, cb.y + ny + 1, nw, nh, 'rgba(30,16,8,0.35)');
      fill(ctx, cb.x + nx, cb.y + ny, nw, nh, c);
      fill(ctx, cb.x + nx, cb.y + ny + nh - 1, nw, 1, d);
      if (c === PAPER[3]) fill(ctx, cb.x + nx + 1, cb.y + ny + 1, nw - 2, nh - 5, ['#7fb6d6', '#e3a06a', '#8ac08a'][nx % 3]);
      else for (let ly = 3; ly < nh - 2; ly += 3) fill(ctx, cb.x + nx + 2, cb.y + ny + ly, nw - 4, 1, d);
      px(ctx, cb.x + nx + Math.floor(nw / 2), cb.y + ny, CHERRY[3]);
    }
    for (let i = 0; i < 28; i += 1) px(ctx, cb.x + 11 + i, cb.y + 13 + Math.round(Math.sin(i / 4) * 2), CHERRY[2]);

  }

  if (roomId === 'classroom') {
    // Wall clock
    oval(ctx, 124, 72, 10, 10, WOOD_DARK[0]);
    oval(ctx, 124, 72, 9, 9, BRASS[2]);
    oval(ctx, 124, 72, 7, 7, PAPER[4]);
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      px(ctx, 124 + Math.round(Math.cos(a) * 6), 72 + Math.round(Math.sin(a) * 6), PAPER[0]);
    }
    fill(ctx, 124, 67, 1, 6, PAPER[0]);
    fill(ctx, 124, 72, 4, 1, PAPER[0]);
    px(ctx, 124, 72, CHERRY[3]);

    // Pull-down world map
    fill(ctx, 360, 58, 50, 3, WOOD_DARK[1]);
    fill(ctx, 362, 61, 46, 32, PAPER[2]);
    fill(ctx, 364, 63, 42, 28, '#8cc0d4');
    const land = ['#9cc47e', '#d4c27a', '#c99a6a'];
    for (const [lx, ly, lw, lh, c] of [
      [366, 66, 10, 8, 0],
      [369, 74, 6, 10, 0],
      [381, 65, 8, 6, 1],
      [383, 71, 7, 11, 2],
      [392, 64, 12, 9, 1],
      [398, 80, 6, 5, 0],
    ] as Array<[number, number, number, number, number]>) {
      oval(ctx, lx + lw / 2, ly + lh / 2, lw / 2, lh / 2, land[c]);
    }
    fill(ctx, 362, 93, 46, 2, WOOD_DARK[1]);
    px(ctx, 385, 96, BRASS[3]);

  }

  if (roomId === 'cafe') {
    // Chalk menu with doodles
    const m = { x: 34, y: 62, w: 120, h: 40 };
    slab(ctx, m.x, m.y, m.w, m.h, WOOD_DARK);
    fill(ctx, m.x + 3, m.y + 3, m.w - 6, m.h - 6, '#24332d');
    dither(ctx, m.x + 3, m.y + 3, m.w - 6, m.h - 6, '#2f433b', 0.3);
    fill(ctx, m.x + 40, m.y + 7, 40, 2, '#f2d48a');
    for (let row = 0; row < 3; row += 1) {
      const ry = m.y + 14 + row * 7;
      fill(ctx, m.x + 8, ry, 24 + ((row * 7) % 10), 1, '#e9f2ec');
      for (let d = m.x + 40; d < m.x + 50; d += 2) px(ctx, d, ry, '#7c8f86');
      fill(ctx, m.x + 52, ry, 6, 1, '#f2b880');
      fill(ctx, m.x + 66, ry, 22 + ((row * 5) % 8), 1, '#e9f2ec');
      for (let d = m.x + 92; d < m.x + 102; d += 2) px(ctx, d, ry, '#7c8f86');
      fill(ctx, m.x + 104, ry, 7, 1, '#f2b880');
    }
    // doodled cup with steam
    fill(ctx, m.x + 10, m.y + 6, 8, 5, '#e9f2ec');
    px(ctx, m.x + 18, m.y + 7, '#e9f2ec');
    px(ctx, m.x + 12, m.y + 4, '#e9f2ec');
    px(ctx, m.x + 15, m.y + 3, '#e9f2ec');

    // Wall shelf with jars and plants over the counter's right side
    solid(ctx, 166, 96, 82, 6, 3, WOOD_DARK);
    const jars: Ramp[] = [MUSTARD, CORAL, SAGE, CREAM];
    for (let i = 0; i < 4; i += 1) {
      const jx = 170 + i * 15;
      slab(ctx, jx, 84, 11, 12, LINEN);
      fill(ctx, jx + 2, 88, 7, 7, jars[i][2]);
      fill(ctx, jx + 2, 88, 7, 1, jars[i][3]);
      fill(ctx, jx + 1, 82, 9, 3, WOOD_RED[2]);
    }
    slab(ctx, 232, 86, 10, 10, TERRACOTTA);
    foliage(ctx, 237, 83, 7, 4, rand, 12);
    for (let i = 0; i < 14; i += 1) leaf(ctx, 240 + Math.floor(i / 5), 98 + i * 2, 1 + (i % 2), LEAF, 2 + (i % 3));

    // Pendant lamps hanging from the beam
    for (const lx of [184, 228, 288]) {
      fill(ctx, lx, 57, 1, 12, '#1d140e');
      for (let i = 0; i < 9; i += 1) {
        const half = 3 + Math.floor(i * 0.7);
        fill(ctx, lx - half, 69 + i, half * 2 + 1, 1, i === 8 ? BRASS[1] : i < 2 ? BRASS[3] : BRASS[2]);
        px(ctx, lx - half, 69 + i, BRASS[0]);
        px(ctx, lx + half, 69 + i, BRASS[0]);
      }
      fill(ctx, lx - 3, 78, 7, 2, '#fff1c0');
    }

    // Framed latte-art print next to the window
    slab(ctx, 302, 64, 24, 30, WOOD_RED);
    fill(ctx, 305, 67, 18, 24, PAPER[3]);
    oval(ctx, 314, 80, 6, 6, '#7a4a2c');
    oval(ctx, 314, 80, 4, 4, '#d9b48a');
    fill(ctx, 314, 76, 1, 8, '#7a4a2c');
  }

  if (roomId === 'library') {
    // Brass wall sconces
    for (const sx of [96, 256, 420]) {
      slab(ctx, sx - 3, 70, 7, 8, BRASS);
      fill(ctx, sx, 66, 1, 4, BRASS[1]);
      for (let i = 0; i < 6; i += 1) fill(ctx, sx - 2 - Math.floor(i / 2), 60 + i, 5 + Math.floor(i / 2) * 2, 1, i < 2 ? '#fff4c8' : '#f2c46a');
    }
    // Framed portrait and clock between them
    slab(ctx, 160, 62, 30, 36, WOOD_RED);
    fill(ctx, 163, 65, 24, 30, '#2a2a24');
    oval(ctx, 175, 76, 6, 7, '#c49a76');
    fill(ctx, 167, 84, 16, 11, '#3a2c4a');
    fill(ctx, 163, 65, 24, 3, BRASS[2]);
    oval(ctx, 334, 76, 9, 9, WOOD_DARK[0]);
    oval(ctx, 334, 76, 8, 8, BRASS[2]);
    oval(ctx, 334, 76, 6, 6, PAPER[3]);
    fill(ctx, 334, 72, 1, 5, PAPER[0]);
    fill(ctx, 330, 76, 4, 1, PAPER[0]);
  }
}

/* ------------------------------------------------------------ floor items */

function drawRug(ctx: Ctx, item: Furniture, roomId: RoomId): void {
  const { x, y, w, h } = item;
  // fringe
  for (let fy = y + 2; fy < y + h - 2; fy += 2) {
    fill(ctx, x - 4, fy, 4, 1, LINEN[2]);
    fill(ctx, x + w, fy, 4, 1, LINEN[2]);
  }
  const base: Ramp = roomId === 'dorm' ? CORAL : CHERRY;
  fill(ctx, x, y, w, h, base[0]);
  fill(ctx, x + 1, y + 1, w - 2, h - 2, base[2]);
  fill(ctx, x + 4, y + 4, w - 8, h - 8, MUSTARD[3]);
  fill(ctx, x + 6, y + 6, w - 12, h - 12, TEAL[2]);
  fill(ctx, x + 8, y + 8, w - 16, h - 16, base[2]);
  // border zigzag
  for (let i = x + 4; i < x + w - 4; i += 4) {
    px(ctx, i, y + 5, base[3]);
    px(ctx, i + 2, y + 4, base[3]);
    px(ctx, i, y + h - 6, base[3]);
    px(ctx, i + 2, y + h - 5, base[3]);
  }
  // kilim diamonds
  const cy = y + Math.floor(h / 2);
  for (let cx = x + 22; cx < x + w - 14; cx += 26) {
    for (let r = 9; r > 0; r -= 1) {
      const c = r > 6 ? LINEN[3] : r > 3 ? MUSTARD[3] : TEAL[3];
      for (let i = -r; i <= r; i += 1) {
        const span = r - Math.abs(i);
        if (span === r - Math.abs(i)) {
          px(ctx, cx + i, cy - span, c);
          px(ctx, cx + i, cy + span, c);
        }
      }
    }
    px(ctx, cx, cy, base[0]);
  }
  // woven texture
  for (let yy = y + 8; yy < y + h - 8; yy += 2) {
    for (let xx = x + 8 + (yy % 4 === 0 ? 0 : 1); xx < x + w - 8; xx += 4) px(ctx, xx, yy, 'rgba(0,0,0,0.08)');
  }
  fill(ctx, x + 1, y + 1, w - 2, 1, base[3]);
}

function paintFloorDecor(ctx: Ctx, roomId: RoomId, wallH: number, rand: Rand): void {
  if (roomId === 'classroom') {
    // Runner down the aisle
    const x = 224;
    const y = wallH + 56;
    const w = 64;
    const h = 170;
    fill(ctx, x, y, w, h, CHERRY[0]);
    fill(ctx, x + 1, y + 1, w - 2, h - 2, CHERRY[2]);
    fill(ctx, x + 4, y + 4, w - 8, h - 8, MUSTARD[2]);
    fill(ctx, x + 6, y + 6, w - 12, h - 12, CHERRY[2]);
    for (let yy = y + 14; yy < y + h - 10; yy += 18) {
      for (let r = 5; r > 0; r -= 1) {
        fill(ctx, x + w / 2 - r, yy + 5 - r, r * 2, 1, r % 2 ? MUSTARD[3] : CHERRY[3]);
        fill(ctx, x + w / 2 - r, yy + 5 + r, r * 2, 1, r % 2 ? MUSTARD[3] : CHERRY[3]);
      }
    }
  }
  if (roomId === 'cafe') {
    // Welcome mat
    slab(ctx, 92, 334, 58, 26, WOOD_RED);
    fill(ctx, 96, 338, 50, 18, '#a8783e');
    for (let yy = 339; yy < 356; yy += 2) for (let xx = 97 + (yy % 4 === 1 ? 1 : 0); xx < 146; xx += 2) px(ctx, xx, yy, '#8a5f2c');
  }
  if (roomId === 'library') {
    // Big patterned carpet
    const x = 154;
    const y = 196;
    const w = 192;
    const h = 112;
    fill(ctx, x, y, w, h, CHERRY[0]);
    fill(ctx, x + 1, y + 1, w - 2, h - 2, CHERRY[1]);
    fill(ctx, x + 5, y + 5, w - 10, h - 10, BRASS[2]);
    fill(ctx, x + 7, y + 7, w - 14, h - 14, CHERRY[2]);
    for (let yy = y + 12; yy < y + h - 10; yy += 12) {
      for (let xx = x + 14 + (((yy - y) / 12) % 2) * 8; xx < x + w - 12; xx += 16) {
        px(ctx, xx, yy, BRASS[3]);
        px(ctx, xx - 1, yy + 1, CHERRY[3]);
        px(ctx, xx + 1, yy + 1, CHERRY[3]);
        px(ctx, xx, yy + 2, BRASS[3]);
      }
    }
    speckle(ctx, x + 7, y + 7, w - 14, h - 14, [CHERRY[1], CHERRY[3]], 0.05, rand);
  }
  if (roomId === 'dorm') {
    // Sneakers by the door and a laundry pile at the foot of the bed
    for (const [sx, sy] of [
      [440, 224],
      [452, 227],
    ]) {
      fill(ctx, sx, sy, 10, 5, LINEN[0]);
      fill(ctx, sx + 1, sy + 1, 8, 3, LINEN[3]);
      fill(ctx, sx + 1, sy + 3, 8, 1, CORAL[2]);
      px(ctx, sx + 6, sy + 1, NAVY[2]);
    }
    oval(ctx, 132, 240, 9, 4, NAVY[0]);
    oval(ctx, 131, 239, 8, 3, NAVY[2]);
    oval(ctx, 136, 238, 4, 2, MUSTARD[3]);
    oval(ctx, 127, 240, 3, 2, LINEN[3]);
    // Controller on the floor, its cable snaking back to the console
    let cy = 344;
    for (let x = 414; x < 440; x += 1) {
      cy += x % 7 === 0 ? -1 : x % 5 === 0 ? 1 : 0;
      px(ctx, x, cy, '#1f1a18');
    }
    slab(ctx, 404, 344, 11, 6, LINEN);
    px(ctx, 407, 346, CHERRY[2]);
    px(ctx, 411, 347, NAVY[2]);
    // Loose notes, a pizza box and a sock
    for (const [nx, ny, t] of [[300, 262, 0], [286, 330, 1], [330, 300, 0]] as Array<[number, number, number]>) {
      fill(ctx, nx, ny, 9, 7, PAPER[0]);
      fill(ctx, nx + 1, ny + 1, 7, 5, t ? PAPER[2] : PAPER[4]);
      fill(ctx, nx + 2, ny + 2, 4, 1, '#9aa0a8');
      fill(ctx, nx + 2, ny + 4, 5, 1, '#9aa0a8');
    }
    slab(ctx, 68, 300, 22, 18, ['#3a2614', '#8f6a3e', '#b08a56', '#c9a56e', '#e0c08c']);
    oval(ctx, 79, 309, 6, 5, CHERRY[2]);
    oval(ctx, 79, 309, 4, 3, MUSTARD[3]);
    px(ctx, 77, 308, CHERRY[3]);
    px(ctx, 81, 310, CHERRY[3]);
    oval(ctx, 176, 236, 4, 2, LINEN[0]);
    oval(ctx, 176, 235, 3, 1, LINEN[3]);
    fill(ctx, 174, 235, 2, 1, CORAL[2]);
    // Power strip by the desk
    slab(ctx, 392, 226, 5, 12, LINEN);
    px(ctx, 394, 229, '#e85a4a');
    px(ctx, 394, 232, '#2a2420');
    px(ctx, 394, 235, '#2a2420');
  }
  if (roomId === 'classroom') {
    // Chalk dust under the board, dropped worksheets and a paper plane
    dither(ctx, 160, wallH + 2, 180, 6, 'rgba(240,236,220,0.5)', 0.25);
    for (const [nx, ny] of [[206, 262], [296, 330], [92, 222], [404, 350]]) {
      fill(ctx, nx, ny, 9, 7, PAPER[0]);
      fill(ctx, nx + 1, ny + 1, 7, 5, PAPER[4]);
      fill(ctx, nx + 2, ny + 2, 5, 1, '#9aa0a8');
      fill(ctx, nx + 2, ny + 4, 3, 1, CHERRY[2]);
    }
    fill(ctx, 300, 250, 7, 1, PAPER[0]);
    fill(ctx, 301, 249, 5, 1, PAPER[4]);
    fill(ctx, 303, 248, 2, 1, PAPER[4]);
    px(ctx, 303, 251, PAPER[1]);
  }
  if (roomId === 'cafe') {
    // Coffee drips and a dropped receipt
    for (const [sx, sy] of [[150, 190], [282, 252], [416, 280]]) {
      oval(ctx, sx, sy, 3, 1, 'rgba(70,40,20,0.45)');
      px(ctx, sx + 5, sy + 1, 'rgba(70,40,20,0.45)');
    }
    fill(ctx, 262, 310, 5, 9, PAPER[0]);
    fill(ctx, 263, 311, 3, 7, PAPER[4]);
    fill(ctx, 264, 313, 1, 3, '#9aa0a8');
  }
  if (roomId === 'library') {
    // Loose pages and a dropped bookmark
    for (const [nx, ny] of [[150, 330], [356, 310], [90, 210]]) {
      fill(ctx, nx, ny, 9, 7, PAPER[0]);
      fill(ctx, nx + 1, ny + 1, 7, 5, PAPER[2]);
      fill(ctx, nx + 2, ny + 3, 5, 1, '#8a8478');
    }
    fill(ctx, 300, 334, 2, 8, CHERRY[2]);
  }
}

/* ------------------------------------------------------------- furniture */

function drawBed(ctx: Ctx, item: Furniture, rand: Rand): void {
  const { x, y, w, h } = item;
  // Headboard
  slab(ctx, x, y - 16, 14, h + 6, WOOD_WARM);
  inset(ctx, x + 3, y - 12, 8, h - 4, WOOD_WARM);
  // Mattress
  slab(ctx, x + 12, y, w - 18, h - 10, LINEN);
  // Pillows
  slab(ctx, x + 15, y + 4, 22, 20, PAPER);
  fill(ctx, x + 18, y + 13, 14, 1, PAPER[1]);
  slab(ctx, x + 17, y + 24, 20, 18, CREAM);
  fill(ctx, x + 20, y + 32, 12, 1, CREAM[1]);
  // Quilt with patchwork
  const qx = x + 40;
  const qw = w - 48;
  const qh = h - 8;
  fill(ctx, qx, y + 2, qw, qh, NAVY[0]);
  const patches: Ramp[] = [CORAL, MUSTARD, TEAL, LINEN, SAGE];
  for (let py = y + 3; py < y + 1 + qh; py += 8) {
    for (let pxx = qx + 1; pxx < qx + qw - 1; pxx += 8) {
      const p = patches[Math.floor(rand() * patches.length)];
      const pw = Math.min(8, qx + qw - 1 - pxx);
      const ph = Math.min(8, y + 1 + qh - py);
      fill(ctx, pxx, py, pw, ph, p[2]);
      fill(ctx, pxx, py, pw, 1, p[3]);
      fill(ctx, pxx, py + ph - 1, pw, 1, p[1]);
      if (pw > 4 && ph > 4) px(ctx, pxx + 3, py + 3, p[4]);
    }
  }
  for (let sx = qx + 1; sx < qx + qw - 1; sx += 2) px(ctx, sx, y + 3 + Math.floor(qh / 2), 'rgba(255,255,255,0.35)');
  // Folded sheet edge
  fill(ctx, qx, y + 2, 6, qh, PAPER[0]);
  fill(ctx, qx + 1, y + 3, 4, qh - 2, PAPER[3]);
  fill(ctx, qx + 4, y + 3, 1, qh - 2, PAPER[1]);
  // Quilt drapes over the front rail
  fill(ctx, qx, y + qh, qw, 4, NAVY[1]);
  fill(ctx, qx, y + qh + 4, qw, 1, NAVY[0]);
  // Front rail
  solid(ctx, x + 10, y + h - 9, w - 14, 9, 3, WOOD_WARM);
  // Footboard post
  slab(ctx, x + w - 8, y - 6, 8, h + 6, WOOD_WARM);
  fill(ctx, x + w - 8, y - 8, 8, 3, WOOD_WARM[3]);
  // A phone and an open book on the bed
  slab(ctx, qx + 18, y + 10, 6, 10, STEEL);
  fill(ctx, qx + 19, y + 11, 4, 7, '#7fc8ff');
  fill(ctx, qx + 40, y + 24, 16, 10, PAPER[0]);
  fill(ctx, qx + 41, y + 25, 7, 8, PAPER[3]);
  fill(ctx, qx + 48, y + 25, 7, 8, PAPER[2]);
  for (let l = 0; l < 3; l += 1) {
    fill(ctx, qx + 42, y + 27 + l * 2, 5, 1, PAPER[1]);
    fill(ctx, qx + 49, y + 27 + l * 2, 5, 1, PAPER[1]);
  }
}

function drawDesk(ctx: Ctx, item: Furniture, roomId: RoomId, rand: Rand): void {
  const { x, y, w, h } = item;
  const top: Ramp = roomId === 'classroom' ? WOOD_PALE : roomId === 'library' ? WOOD_RED : WOOD_WARM;
  const front: Ramp = roomId === 'classroom' ? WOOD_PALE : roomId === 'library' ? WOOD_DARK : WOOD_RED;
  const topH = Math.min(22, Math.max(14, h - 14));
  solid(ctx, x, y, w, h, topH, top, front);
  grain(ctx, x + 3, y + 3, w - 6, topH - 6, top[1], Math.floor(w / 10), rand);
  grain(ctx, x + 3, y + 3, w - 6, topH - 6, top[4], Math.floor(w / 20), rand);

  if (roomId === 'library') {
    // green leather writing inset
    fill(ctx, x + 8, y + 4, w - 16, topH - 8, FOREST[0]);
    fill(ctx, x + 9, y + 5, w - 18, topH - 10, FOREST[2]);
    fill(ctx, x + 9, y + 5, w - 18, 1, FOREST[3]);
    for (let i = x + 10; i < x + w - 10; i += 3) px(ctx, i, y + 6, BRASS[2]);
  }

  // Front: kneehole + drawers
  const fy = y + topH;
  const fh = h - topH - 1;
  if (w >= 90) {
    fill(ctx, x + 10, fy + 2, w - 54, fh - 2, front[0]);
    ditherV(ctx, x + 10, fy + 2, w - 54, fh - 2, front[1], 0.2, 0.7);
    const dx = x + w - 40;
    for (let i = 0; i < 2; i += 1) {
      const dh = Math.floor((fh - 4) / 2);
      inset(ctx, dx, fy + 2 + i * (dh + 1), 34, dh, front);
      fill(ctx, dx + 13, fy + 2 + i * (dh + 1) + Math.floor(dh / 2), 8, 2, BRASS[0]);
      fill(ctx, dx + 14, fy + 2 + i * (dh + 1) + Math.floor(dh / 2), 6, 1, BRASS[3]);
    }
  } else if (roomId === 'classroom') {
    // student desk: modesty panel + steel legs
    fill(ctx, x + 4, fy + 1, w - 8, fh - 1, front[1]);
    fill(ctx, x + 4, fy + 1, w - 8, 1, front[0]);
    fill(ctx, x + 6, fy + 1, 2, fh, STEEL[2]);
    fill(ctx, x + w - 8, fy + 1, 2, fh, STEEL[2]);
  }

  if (roomId === 'classroom') {
    // Each desk gets its own little clutter
    const nx = x + 8 + Math.floor(rand() * 10);
    fill(ctx, nx, y + 4, 20, 12, PAPER[0]);
    fill(ctx, nx + 1, y + 5, 9, 10, PAPER[3]);
    fill(ctx, nx + 10, y + 5, 9, 10, PAPER[2]);
    for (let l = 0; l < 4; l += 1) {
      fill(ctx, nx + 2, y + 7 + l * 2, 6, 1, '#9ab0c8');
      fill(ctx, nx + 11, y + 7 + l * 2, 4 + Math.floor(rand() * 3), 1, '#9ab0c8');
    }
    fill(ctx, nx + 9, y + 5, 1, 10, CHERRY[3]);
    fill(ctx, nx + 24, y + 8, 10, 2, MUSTARD[3]);
    px(ctx, nx + 34, y + 8, '#2b1b10');
    px(ctx, nx + 23, y + 8, CORAL[3]);
    if (rand() < 0.5) {
      slab(ctx, x + w - 16, y + 4, 8, 9, [CORAL, TEAL, MUSTARD][Math.floor(rand() * 3)]);
    }
  }

  if (roomId === 'dorm') {
    // Mug, pencil cup, paper stack, sticky notes, a dangling cable
    slab(ctx, x + 62, y + 4, 8, 9, CREAM);
    fill(ctx, x + 63, y + 5, 6, 2, '#5b3a24');
    fill(ctx, x + 70, y + 6, 2, 4, CREAM[1]);
    slab(ctx, x + 76, y + 2, 7, 9, NAVY);
    fill(ctx, x + 77, y - 3, 1, 5, MUSTARD[3]);
    fill(ctx, x + 79, y - 2, 1, 4, CORAL[3]);
    fill(ctx, x + 81, y - 4, 1, 6, TEAL[3]);
    for (let i = 0; i < 4; i += 1) {
      fill(ctx, x + 88 - i, y + 4 + i * 2, 16, 2, i % 2 ? PAPER[2] : PAPER[3]);
      px(ctx, x + 88 - i, y + 5 + i * 2, PAPER[1]);
    }
    fill(ctx, x + 6, y + 12, 7, 6, '#fff2a8');
    fill(ctx, x + 6, y + 17, 7, 1, '#e7d47a');
    for (let i = 0; i < 16; i += 1) px(ctx, x + 30 + Math.round(Math.sin(i / 3) * 2), y + topH + i, '#1d1a18');
  }
}

function drawShelf(ctx: Ctx, item: Furniture, roomId: RoomId, rand: Rand): void {
  const { x, y, w, h } = item;
  const wood: Ramp = roomId === 'library' ? WOOD_RED : WOOD_WARM;
  slab(ctx, x, y, w, h, wood);
  fill(ctx, x + 1, y + 1, w - 2, 4, wood[3]);
  fill(ctx, x + 1, y + 1, w - 2, 1, wood[4]);
  // inner back
  fill(ctx, x + 4, y + 6, w - 8, h - 10, wood[0]);
  fill(ctx, x + 5, y + 6, w - 10, h - 11, mix(wood[1], '#000000', 0.35));
  const tall = h > w;
  const rows = tall ? Math.max(3, Math.floor((h - 10) / 22)) : Math.max(2, Math.floor((h - 8) / 20));
  const rowH = Math.floor((h - 10) / rows);
  for (let r = 0; r < rows; r += 1) {
    const baseY = y + 6 + (r + 1) * rowH;
    const topY = baseY - rowH;
    ditherV(ctx, x + 5, topY, w - 10, 5, 'rgba(0,0,0,0.45)', 0.8, 0.1);
    bookRow(ctx, x + 6, baseY - 2, w - 12, rowH - 5, rand, roomId === 'library');
    fill(ctx, x + 3, baseY - 2, w - 6, 1, wood[4]);
    fill(ctx, x + 3, baseY - 1, w - 6, 2, wood[2]);
    fill(ctx, x + 3, baseY + 1, w - 6, 1, wood[0]);
  }
  // side uprights catch the light
  fill(ctx, x + 1, y + 5, 3, h - 7, wood[2]);
  fill(ctx, x + 1, y + 5, 1, h - 7, wood[3]);
  fill(ctx, x + w - 4, y + 5, 3, h - 7, wood[1]);

  if (roomId === 'library' && tall) {
    // rolling ladder leaning on the tall shelf
    for (const lx of [x + w - 2, x + w + 8]) fill(ctx, lx, y + 10, 2, h - 12, WOOD_PALE[2]);
    for (let ly = y + 16; ly < y + h - 4; ly += 10) fill(ctx, x + w - 2, ly, 12, 2, WOOD_PALE[3]);
  }
}

function drawTable(ctx: Ctx, item: Furniture, roomId: RoomId, rand: Rand): void {
  const { x, y, w, h } = item;
  const wood: Ramp = roomId === 'library' ? WOOD_DARK : WOOD_RED;
  const topH = h - 12;
  // legs first
  slab(ctx, x + 5, y + topH - 2, 6, 14, wood);
  slab(ctx, x + w - 11, y + topH - 2, 6, 14, wood);
  solid(ctx, x, y, w, topH + 3, topH - 2, wood);
  grain(ctx, x + 3, y + 3, w - 6, topH - 6, wood[1], 6, rand);
  grain(ctx, x + 3, y + 3, w - 6, topH - 6, wood[4], 2, rand);

  if (roomId === 'cafe') {
    // linen runner, latte, croissant, sugar jar, bud vase
    fill(ctx, x + Math.floor(w / 2) - 9, y + 2, 18, topH - 4, LINEN[3]);
    fill(ctx, x + Math.floor(w / 2) - 9, y + 2, 1, topH - 4, LINEN[1]);
    for (const [cx, cy] of [
      [x + 14, y + 8],
      [x + w - 22, y + 18],
    ]) {
      oval(ctx, cx + 4, cy + 7, 7, 3, PAPER[1]);
      slab(ctx, cx, cy, 9, 8, PAPER);
      fill(ctx, cx + 1, cy + 1, 7, 3, '#8a5a34');
      px(ctx, cx + 4, cy + 2, '#f2dcc0');
      px(ctx, cx + 3, cy + 1, '#f2dcc0');
      fill(ctx, cx + 9, cy + 2, 2, 4, PAPER[1]);
    }
    oval(ctx, x + w - 26, y + 9, 7, 3, PAPER[3]);
    for (let i = 0; i < 9; i += 1) fill(ctx, x + w - 30 + i, y + 8 - Math.abs(i - 4) / 2, 1, 3, i % 2 ? '#d98a3c' : '#e8a752');
    slab(ctx, x + Math.floor(w / 2) - 3, y + 4, 6, 8, LINEN);
    fill(ctx, x + Math.floor(w / 2) - 2, y + 2, 4, 2, BRASS[2]);
    fill(ctx, x + Math.floor(w / 2) - 1, y + 14, 3, 6, SKYBLUE[3]);
    fill(ctx, x + Math.floor(w / 2), y + 9, 1, 5, LEAF[2]);
    oval(ctx, x + Math.floor(w / 2), y + 8, 2, 2, CORAL[3]);
  }
}

function drawCounter(ctx: Ctx, item: Furniture, rand: Rand): void {
  const { x, y, w, h } = item;
  const marble: Ramp = ['#3d3530', '#c9c1b6', '#e4ddd2', '#f1ece3', '#fdfbf6'];
  // Front panelling
  fill(ctx, x, y + 14, w, h - 14, WOOD_DARK[0]);
  fill(ctx, x + 1, y + 15, w - 2, h - 16, FOREST[2]);
  for (let px2 = x + 6; px2 < x + w - 20; px2 += 26) inset(ctx, px2, y + 20, 20, h - 26, FOREST);
  fill(ctx, x + 1, y + h - 5, w - 2, 4, WOOD_DARK[2]);
  fill(ctx, x + 1, y + h - 5, w - 2, 1, WOOD_DARK[4]);
  // Marble top with veins
  solid(ctx, x - 2, y, w + 4, 16, 12, marble, WOOD_DARK);
  for (let i = 0; i < 9; i += 1) {
    let vx = x + Math.floor(rand() * w);
    let vy = y + 2 + Math.floor(rand() * 8);
    for (let s = 0; s < 10; s += 1) {
      px(ctx, vx, vy, marble[1]);
      vx += 1;
      vy += rand() < 0.3 ? (rand() < 0.5 ? -1 : 1) : 0;
      vy = Math.max(y + 1, Math.min(y + 10, vy));
    }
  }

  // Espresso machine: chrome body, red panels, gauges, portafilters, cups on top
  const ex = x + 10;
  slab(ctx, ex, y - 22, 40, 30, STEEL);
  fill(ctx, ex + 2, y - 20, 36, 3, STEEL[4]);
  slab(ctx, ex + 3, y - 16, 34, 10, CHERRY);
  oval(ctx, ex + 12, y - 11, 3, 3, PAPER[3]);
  oval(ctx, ex + 28, y - 11, 3, 3, PAPER[3]);
  px(ctx, ex + 12, y - 12, '#1d1a18');
  px(ctx, ex + 29, y - 11, '#1d1a18');
  for (const gx of [ex + 8, ex + 26]) {
    fill(ctx, gx, y - 5, 6, 3, STEEL[0]);
    fill(ctx, gx + 2, y - 2, 2, 4, '#1d1a18');
    fill(ctx, gx - 2, y - 4, 4, 2, '#1d1a18');
  }
  for (let i = 0; i < 3; i += 1) slab(ctx, ex + 4 + i * 11, y - 28, 8, 6, PAPER);
  // steam wand
  fill(ctx, ex + 39, y - 12, 2, 12, STEEL[3]);

  // Grinder with bean hopper
  const gx = x + 54;
  slab(ctx, gx, y - 14, 12, 22, STEEL);
  fill(ctx, gx + 1, y - 26, 10, 12, 'rgba(200,220,230,0.55)');
  fill(ctx, gx + 2, y - 20, 8, 6, '#4a2c1a');
  speckle(ctx, gx + 2, y - 20, 8, 6, ['#6b4128', '#2e1a10'], 0.4, rand);
  fill(ctx, gx + 1, y - 27, 10, 1, STEEL[0]);

  // Register
  const rx = x + 72;
  slab(ctx, rx, y - 10, 24, 18, ['#1a1e22', '#3a4148', '#4c555d', '#66707a', '#8a959e']);
  fill(ctx, rx + 3, y - 18, 18, 9, '#1a1e22');
  fill(ctx, rx + 4, y - 17, 16, 7, '#5fd3a6');
  fill(ctx, rx + 6, y - 15, 8, 1, '#1f4a3a');
  fill(ctx, rx + 6, y - 13, 5, 1, '#1f4a3a');
  for (let i = 0; i < 3; i += 1) for (let j = 0; j < 4; j += 1) px(ctx, rx + 5 + j * 4, y - 6 + i * 3, STEEL[4]);

  // Pastry case: glass, shelves, pastries
  const cx = x + 104;
  slab(ctx, cx, y - 16, 56, 26, WOOD_DARK);
  fill(ctx, cx + 2, y - 14, 52, 22, 'rgba(190,225,240,0.45)');
  fill(ctx, cx + 2, y - 4, 52, 1, WOOD_DARK[3]);
  const pastries: Array<[string, string]> = [
    ['#d98a3c', '#f2b866'],
    ['#b8432f', '#e06d53'],
    ['#7a4a2c', '#a8703e'],
    ['#e8c86a', '#f8e49a'],
  ];
  for (let i = 0; i < 4; i += 1) {
    const [a, b] = pastries[i];
    oval(ctx, cx + 9 + i * 12, y - 8, 4, 2, a);
    px(ctx, cx + 8 + i * 12, y - 9, b);
    oval(ctx, cx + 9 + i * 12, y + 3, 4, 2, pastries[(i + 2) % 4][0]);
    px(ctx, cx + 8 + i * 12, y + 2, pastries[(i + 2) % 4][1]);
  }
  for (let i = 0; i < 16; i += 1) px(ctx, cx + 6 + i, y - 13 + Math.floor(i / 2), 'rgba(255,255,255,0.6)');

  // Tip jar, cup stacks, syrup bottles
  slab(ctx, x + 166, y - 10, 10, 12, ['#3a4a50', '#9fc0c8', '#c4dde2', '#dcecef', '#f4fafb']);
  fill(ctx, x + 168, y - 4, 6, 5, '#7fae6a');
  for (let i = 0; i < 3; i += 1) {
    slab(ctx, x + 182 + i * 3, y - 14 + i * 2, 8, 6, PAPER);
  }
  for (let i = 0; i < 4; i += 1) {
    const bx = x + 200 + i * 7;
    slab(ctx, bx, y - 14, 6, 16, [CHERRY, MUSTARD, FOREST, CORAL][i]);
    fill(ctx, bx + 2, y - 18, 2, 4, '#1d1a18');
    fill(ctx, bx + 1, y - 8, 4, 4, PAPER[3]);
  }
}

function drawStool(ctx: Ctx, item: Furniture): void {
  const { x, y } = item;
  fill(ctx, x + 3, y + 6, 2, 10, WOOD_DARK[2]);
  fill(ctx, x + 12, y + 6, 2, 10, WOOD_DARK[2]);
  fill(ctx, x + 4, y + 12, 9, 1, WOOD_DARK[1]);
  oval(ctx, x + 8, y + 4, 8, 4, WOOD_DARK[0]);
  oval(ctx, x + 8, y + 3, 7, 3, CHERRY[2]);
  oval(ctx, x + 7, y + 2, 4, 1, CHERRY[3]);
}

function paintFurnitureExtras(ctx: Ctx, roomId: RoomId, rand: Rand): void {
  if (roomId === 'dorm') {
    // Rolling desk chair pulled out from the desk
    oval(ctx, 328, 228, 11, 3, 'rgba(18,10,6,0.35)');
    fill(ctx, 327, 214, 2, 12, STEEL[1]);
    fill(ctx, 320, 225, 16, 2, STEEL[1]);
    px(ctx, 319, 227, '#1d1a18');
    px(ctx, 336, 227, '#1d1a18');
    slab(ctx, 316, 196, 24, 12, NAVY);
    fill(ctx, 318, 198, 20, 2, NAVY[3]);
    solid(ctx, 314, 206, 28, 9, 5, NAVY);
    // Mini trash can with crumpled paper
    slab(ctx, 400, 204, 10, 14, STEEL);
    fill(ctx, 401, 205, 8, 2, STEEL[0]);
    oval(ctx, 404, 203, 2, 2, PAPER[3]);
  }
  if (roomId === 'library') {
    // Leather chairs at the study desk
    for (const cx of [210, 270]) {
      solid(ctx, cx, 262, 22, 16, 7, CHERRY);
      slab(ctx, cx, 274, 4, 6, WOOD_DARK);
      slab(ctx, cx + 18, 274, 4, 6, WOOD_DARK);
      for (let i = 2; i < 20; i += 4) px(ctx, cx + i, 264, BRASS[3]);
    }
    // Globe on the side table
    slab(ctx, 448, 246, 4, 10, WOOD_DARK);
    oval(ctx, 450, 238, 7, 7, '#1e3a52');
    oval(ctx, 450, 238, 6, 6, '#3f7aa0');
    oval(ctx, 448, 236, 2, 3, '#7fae6a');
    oval(ctx, 453, 240, 2, 2, '#c9a86a');
    fill(ctx, 443, 238, 14, 1, BRASS[2]);
    void rand;
  }
}

/* ------------------------------------------------------------------ props */

function drawPlant(ctx: Ctx, item: Furniture, rand: Rand): void {
  const { x, y, w, h } = item;
  const potH = 13;
  const potY = y + h - potH;
  // Pot with rim, soil and shading
  fill(ctx, x + 4, potY + 2, w - 8, potH - 2, TERRACOTTA[0]);
  fill(ctx, x + 5, potY + 3, w - 10, potH - 4, TERRACOTTA[2]);
  fill(ctx, x + 5, potY + 3, 2, potH - 4, TERRACOTTA[3]);
  fill(ctx, x + w - 8, potY + 3, 2, potH - 4, TERRACOTTA[1]);
  slab(ctx, x + 2, potY - 2, w - 4, 5, TERRACOTTA);
  fill(ctx, x + 4, potY - 1, w - 8, 1, '#3a2418');
  // Stems
  for (let i = 0; i < 4; i += 1) {
    const sx = x + Math.floor(w / 2) - 3 + i * 2;
    fill(ctx, sx, potY - 10 - i * 2, 1, 10 + i * 2, LEAF[1]);
  }
  // Foliage in two layers: a monstera-ish crown
  const cx = x + Math.floor(w / 2);
  const cy = y + Math.floor((h - potH) / 2) + 2;
  foliage(ctx, cx, cy + 2, w / 2 + 2, (h - potH) / 2, rand, Math.floor(w * 1.1));
  foliage(ctx, cx - 1, cy - 2, w / 2 - 2, (h - potH) / 2 - 3, rand, Math.floor(w * 0.6));
}

function drawLamp(ctx: Ctx, item: Furniture, roomId: RoomId, night: boolean): void {
  const { x, y } = item;
  if (roomId === 'library') {
    // Banker's lamp: brass base, green glass shade
    slab(ctx, x + 1, y + 18, 16, 5, BRASS);
    fill(ctx, x + 8, y + 9, 2, 10, BRASS[2]);
    fill(ctx, x + 8, y + 9, 1, 10, BRASS[4]);
    for (let i = 0; i < 7; i += 1) {
      const half = 3 + i;
      fill(ctx, x + 9 - half, y + 3 + i, half * 2, 1, i < 2 ? FOREST[4] : FOREST[3 - Math.floor(i / 3)]);
      px(ctx, x + 9 - half, y + 3 + i, FOREST[0]);
      px(ctx, x + 8 + half, y + 3 + i, FOREST[0]);
    }
    fill(ctx, x, y + 10, 18, 1, BRASS[2]);
    if (night) fill(ctx, x + 2, y + 11, 14, 1, '#fff1b8');
    return;
  }
  // Table lamp: ceramic base, pleated fabric shade
  slab(ctx, x + 4, y + 18, 9, 5, TEAL);
  oval(ctx, x + 8, y + 15, 3, 4, TEAL[2]);
  px(ctx, x + 7, y + 13, TEAL[4]);
  fill(ctx, x + 8, y + 9, 1, 4, BRASS[2]);
  const shade: Ramp = night ? ['#5a3a12', '#f2c060', '#ffd987', '#ffe9b0', '#fff8dc'] : MUSTARD;
  for (let i = 0; i < 9; i += 1) {
    const half = 4 + Math.floor(i / 2);
    for (let j = -half; j <= half; j += 1) px(ctx, x + 8 + j, y + i, (j + 20) % 3 === 0 ? shade[1] : shade[i < 3 ? 3 : 2]);
    px(ctx, x + 8 - half, y + i, shade[0]);
    px(ctx, x + 8 + half, y + i, shade[0]);
  }
  fill(ctx, x + 4, y, 9, 1, shade[0]);
}

function drawPack(ctx: Ctx, item: Furniture): void {
  const { x, y } = item;
  oval(ctx, x + 10, y + 23, 10, 2, 'rgba(18,10,6,0.35)');
  // body
  fill(ctx, x + 2, y + 4, 18, 19, CORAL[0]);
  fill(ctx, x + 3, y + 3, 16, 1, CORAL[0]);
  fill(ctx, x + 3, y + 4, 16, 18, CORAL[2]);
  fill(ctx, x + 3, y + 4, 16, 3, CORAL[3]);
  fill(ctx, x + 4, y + 4, 2, 17, CORAL[3]);
  fill(ctx, x + 17, y + 6, 2, 16, CORAL[1]);
  // handle loop
  fill(ctx, x + 8, y, 6, 1, CORAL[0]);
  fill(ctx, x + 8, y + 1, 1, 3, CORAL[0]);
  fill(ctx, x + 13, y + 1, 1, 3, CORAL[0]);
  // front pocket with zipper
  fill(ctx, x + 5, y + 12, 12, 9, CORAL[0]);
  fill(ctx, x + 6, y + 13, 10, 7, CORAL[1]);
  fill(ctx, x + 6, y + 13, 10, 1, CORAL[2]);
  for (let i = 6; i < 16; i += 2) px(ctx, i + x, y + 12, STEEL[4]);
  px(ctx, x + 15, y + 14, BRASS[3]);
  // straps and a keychain
  fill(ctx, x + 6, y + 6, 2, 6, NAVY[2]);
  fill(ctx, x + 14, y + 6, 2, 6, NAVY[2]);
  px(ctx, x + 16, y + 16, BRASS[3]);
  fill(ctx, x + 17, y + 17, 2, 2, TEAL[3]);
}

function drawLaptop(ctx: Ctx, item: Furniture): void {
  const { x, y } = item;
  fill(ctx, x, y, 26, 14, STEEL[0]);
  fill(ctx, x + 1, y + 1, 24, 12, STEEL[2]);
  fill(ctx, x + 2, y + 2, 22, 10, '#16202c');
  // glowing editor window
  fill(ctx, x + 3, y + 3, 20, 2, '#2c3e58');
  px(ctx, x + 4, y + 3, CORAL[3]);
  px(ctx, x + 6, y + 3, MUSTARD[3]);
  px(ctx, x + 8, y + 3, '#7fd38a');
  for (let l = 0; l < 3; l += 1) {
    fill(ctx, x + 4 + l, y + 6 + l * 2, 6 + ((l * 5) % 7), 1, ['#7cc6fe', '#c79bff', '#ffd27a'][l]);
    fill(ctx, x + 12 + l, y + 6 + l * 2, 5, 1, '#9fb3c8');
  }
  fill(ctx, x - 2, y + 14, 30, 5, STEEL[0]);
  fill(ctx, x - 1, y + 14, 28, 3, STEEL[3]);
  fill(ctx, x - 1, y + 17, 28, 1, STEEL[1]);
  fill(ctx, x + 9, y + 15, 8, 1, STEEL[2]);
}

function drawAlarm(ctx: Ctx, item: Furniture): void {
  const { x, y } = item;
  oval(ctx, x + 4, y + 2, 3, 2, BRASS[0]);
  oval(ctx, x + 4, y + 2, 2, 1, BRASS[3]);
  oval(ctx, x + 14, y + 2, 3, 2, BRASS[0]);
  oval(ctx, x + 14, y + 2, 2, 1, BRASS[3]);
  oval(ctx, x + 9, y + 9, 7, 6, CHERRY[0]);
  oval(ctx, x + 9, y + 9, 6, 5, CHERRY[2]);
  px(ctx, x + 5, y + 6, CHERRY[4]);
  oval(ctx, x + 9, y + 9, 4, 3, PAPER[4]);
  fill(ctx, x + 9, y + 7, 1, 3, '#1d1a18');
  fill(ctx, x + 9, y + 9, 3, 1, '#1d1a18');
  fill(ctx, x + 4, y + 14, 2, 2, CHERRY[1]);
  fill(ctx, x + 13, y + 14, 2, 2, CHERRY[1]);
}

function drawBookStack(ctx: Ctx, item: Furniture, rand: Rand): void {
  const { x, y, w, h } = item;
  const ramps: Ramp[] = [CHERRY, NAVY, MUSTARD, FOREST, PLUM, TEAL];
  const count = Math.max(2, Math.floor(h / 5));
  for (let i = 0; i < count; i += 1) {
    const r = ramps[Math.floor(rand() * ramps.length)];
    const bw = w - 6 - Math.floor(rand() * 8);
    const bx = x + 2 + Math.floor(rand() * 4);
    const by = y + h - (i + 1) * 5;
    fill(ctx, bx, by, bw, 5, r[0]);
    fill(ctx, bx + 1, by + 1, bw - 2, 3, r[2]);
    fill(ctx, bx + 1, by + 1, bw - 2, 1, r[3]);
    fill(ctx, bx + bw - 4, by + 1, 3, 3, PAPER[3]);
    fill(ctx, bx + bw - 4, by + 2, 3, 1, PAPER[1]);
  }
}

/* ------------------------------------------------------------------ frame */

function paintFrame(ctx: Ctx): void {
  fill(ctx, 0, 0, 512, 48, '#1a110b');
  fill(ctx, 0, 48, 8, 336, '#1a110b');
  fill(ctx, 504, 48, 8, 336, '#1a110b');
  fill(ctx, 0, 376, 512, 8, '#1a110b');
  fill(ctx, 7, 48, 1, 329, '#4a2f1c');
  fill(ctx, 504, 48, 1, 329, '#4a2f1c');
  fill(ctx, 7, 376, 498, 1, '#4a2f1c');
}
