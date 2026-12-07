import type { Decor } from '../data/rooms';
import { bookRow, foliage } from './paintRoom';
import { makeCanvas } from './pixel';
import {
  BRASS,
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
  SAGE,
  STEEL,
  TEAL,
  TERRACOTTA,
  WOOD_DARK,
  WOOD_PALE,
  WOOD_RED,
  WOOD_WARM,
  dither,
  fill,
  inset,
  oval,
  px,
  rng,
  slab,
  solid,
  type Ramp,
} from './shade';

/**
 * Free-standing props. Each is painted on its own canvas (footprint plus the height it rises
 * above the floor) so it can be baked into the room and also layered over characters who
 * walk behind it.
 */

type Ctx = CanvasRenderingContext2D;
type Rand = () => number;
type Painter = (ctx: Ctx, d: Decor, rand: Rand, night: boolean) => void;

const CARD: Ramp = ['#3a2614', '#8f6a3e', '#b08a56', '#c9a56e', '#e0c08c'];
const SACK: Ramp = ['#3a2c1a', '#9a7c4e', '#b8996a', '#d0b382', '#e6cf9e'];
const PLASTIC: Ramp = ['#2e2a26', '#a89e8c', '#c8beaa', '#ddd4c2', '#f0e9da'];

const PAINTERS: Record<string, Painter> = {
  dresser(ctx, _d, rand) {
    // canvas 60 x 44; top surface starts at y=16
    solid(ctx, 0, 16, 60, 26, 9, WOOD_WARM);
    fill(ctx, 2, 42, 4, 2, WOOD_WARM[0]);
    fill(ctx, 54, 42, 4, 2, WOOD_WARM[0]);
    for (let r = 0; r < 2; r += 1) {
      for (let i = 0; i < 3; i += 1) {
        inset(ctx, 3 + i * 19, 27 + r * 7, 16, 6, WOOD_WARM);
        fill(ctx, 9 + i * 19, 29 + r * 7, 4, 1, BRASS[3]);
        px(ctx, 9 + i * 19, 30 + r * 7, BRASS[1]);
      }
    }
    // record player
    slab(ctx, 3, 11, 22, 10, WOOD_DARK);
    oval(ctx, 12, 15, 6, 3, '#17161a');
    oval(ctx, 12, 15, 4, 2, '#2c2a30');
    oval(ctx, 12, 15, 1, 1, CORAL[3]);
    fill(ctx, 19, 12, 1, 5, STEEL[3]);
    px(ctx, 18, 16, STEEL[4]);
    px(ctx, 22, 18, MUSTARD[3]);
    // leaning records
    slab(ctx, 26, 8, 3, 13, CHERRY);
    slab(ctx, 29, 9, 3, 12, TEAL);
    slab(ctx, 32, 8, 2, 13, MUSTARD);
    // photo frame
    slab(ctx, 36, 6, 9, 12, BRASS);
    fill(ctx, 38, 8, 5, 8, '#9cc7dc');
    fill(ctx, 38, 13, 5, 3, '#5e9a62');
    px(ctx, 40, 10, '#fff2c0');
    // potted trailing plant
    slab(ctx, 48, 10, 9, 9, TERRACOTTA);
    foliage(ctx, 52, 6, 6, 4, rand, 12);
    foliage(ctx, 57, 14, 2, 4, rand, 4);
  },

  floorlamp(ctx, _d, _rand, night) {
    // canvas 14 x 54
    oval(ctx, 7, 50, 6, 3, BRASS[0]);
    oval(ctx, 7, 49, 5, 2, BRASS[2]);
    fill(ctx, 4, 48, 4, 1, BRASS[4]);
    fill(ctx, 6, 13, 3, 36, BRASS[0]);
    fill(ctx, 7, 13, 1, 36, BRASS[3]);
    px(ctx, 7, 30, BRASS[4]);
    const lit = night ? '#ffe7a8' : '#f6e2b4';
    for (let i = 0; i < 13; i += 1) {
      const half = 3 + Math.floor(i / 3);
      fill(ctx, 7 - half, i, half * 2 + 1, 1, i === 0 || i === 12 ? '#6a4a22' : lit);
      px(ctx, 7 - half, i, '#6a4a22');
      px(ctx, 7 + half, i, '#6a4a22');
      if (i > 0 && i < 12) {
        px(ctx, 7 + half - 1, i, '#dcb878');
        if (i % 3 === 0) fill(ctx, 7 - half + 1, i, half * 2 - 2, 1, '#eccf96');
      }
    }
    fill(ctx, 5, 2, 2, 6, '#fff8dc');
    px(ctx, 9, 14, '#3a2a10');
    px(ctx, 9, 15, BRASS[3]);
  },

  boxes(ctx) {
    // canvas 40 x 50
    solid(ctx, 26, 30, 14, 20, 5, CARD);
    fill(ctx, 32, 30, 2, 20, '#dccba0');
    solid(ctx, 0, 22, 27, 28, 7, CARD);
    fill(ctx, 11, 22, 4, 28, '#dccba0');
    fill(ctx, 11, 29, 4, 1, '#b8a67c');
    fill(ctx, 3, 36, 6, 1, CARD[0]);
    fill(ctx, 3, 38, 4, 1, CARD[0]);
    fill(ctx, 18, 40, 6, 5, PAPER[3]);
    fill(ctx, 19, 41, 4, 1, CHERRY[2]);
    fill(ctx, 19, 43, 3, 1, CARD[1]);
    solid(ctx, 4, 5, 20, 19, 6, CARD);
    fill(ctx, 12, 5, 3, 19, '#dccba0');
    // open flap and something poking out
    fill(ctx, 3, 3, 8, 3, CARD[3]);
    fill(ctx, 3, 3, 8, 1, CARD[0]);
    fill(ctx, 16, 2, 2, 5, STEEL[2]);
    oval(ctx, 20, 3, 3, 3, CORAL[0]);
    oval(ctx, 20, 3, 2, 2, CORAL[3]);
    px(ctx, 19, 2, CORAL[4]);
    dither(ctx, 1, 44, 25, 5, 'rgba(40,24,10,0.5)', 0.4);
  },

  tv(ctx, _d, _rand, night) {
    // canvas 56 x 48: low table with a CRT and a console
    solid(ctx, 0, 26, 56, 22, 8, WOOD_PALE);
    fill(ctx, 3, 36, 50, 9, WOOD_PALE[0]);
    fill(ctx, 4, 37, 23, 7, '#2a1c14');
    fill(ctx, 29, 37, 23, 7, '#2a1c14');
    // tapes on the shelf
    for (let i = 0; i < 6; i += 1) slab(ctx, 5 + i * 3, 39, 3, 5, [CHERRY, NAVY, MUSTARD, FOREST, PLUM, TEAL][i]);
    slab(ctx, 31, 40, 12, 4, STEEL);
    px(ctx, 40, 42, '#7ad88a');
    // CRT
    fill(ctx, 6, 2, 36, 28, PLASTIC[0]);
    fill(ctx, 7, 3, 34, 26, PLASTIC[2]);
    fill(ctx, 7, 3, 34, 1, PLASTIC[4]);
    fill(ctx, 7, 4, 1, 24, PLASTIC[3]);
    fill(ctx, 39, 4, 2, 25, PLASTIC[1]);
    fill(ctx, 7, 27, 34, 2, PLASTIC[1]);
    fill(ctx, 9, 5, 25, 20, '#14121a');
    const sky = night ? '#3b4f9a' : '#6fc0e8';
    fill(ctx, 10, 6, 23, 18, sky);
    fill(ctx, 10, 6, 23, 6, night ? '#2b3a7c' : '#9bd8f2');
    fill(ctx, 10, 18, 23, 6, '#5fae5a');
    fill(ctx, 10, 18, 23, 1, '#8ad070');
    fill(ctx, 14, 14, 5, 4, '#c85a48');
    fill(ctx, 13, 13, 7, 1, '#7a2e26');
    px(ctx, 16, 16, '#ffe9a8');
    fill(ctx, 24, 11, 4, 7, '#3f7a4e');
    fill(ctx, 25, 9, 2, 2, '#5f9e66');
    oval(ctx, 28, 9, 2, 1, '#ffffff');
    for (let y = 7; y < 24; y += 2) fill(ctx, 10, y, 23, 1, 'rgba(10,10,30,0.18)');
    fill(ctx, 10, 6, 6, 1, 'rgba(255,255,255,0.55)');
    fill(ctx, 10, 7, 1, 4, 'rgba(255,255,255,0.45)');
    px(ctx, 10, 6, '#14121a');
    px(ctx, 32, 6, '#14121a');
    px(ctx, 10, 23, '#14121a');
    px(ctx, 32, 23, '#14121a');
    // knobs and speaker grille
    oval(ctx, 37, 8, 1, 1, PLASTIC[0]);
    oval(ctx, 37, 13, 1, 1, PLASTIC[0]);
    for (let y = 17; y < 25; y += 2) fill(ctx, 36, y, 3, 1, PLASTIC[0]);
    px(ctx, 37, 26, '#e85a4a');
    // antenna
    for (let i = 0; i < 8; i += 1) {
      px(ctx, 22 - i, 2 - Math.floor(i / 2), STEEL[0]);
      px(ctx, 26 + i, 2 - Math.floor(i / 2), STEEL[0]);
    }
    px(ctx, 14, -2, STEEL[4]);
    px(ctx, 34, -2, STEEL[4]);
    // console and controller
    slab(ctx, 43, 22, 12, 6, LINEN);
    fill(ctx, 45, 24, 5, 1, CHERRY[2]);
    px(ctx, 52, 24, '#7ad88a');
    fill(ctx, 43, 28, 1, 3, '#2a2420');
  },

  beanbag(ctx) {
    // canvas 34 x 30
    oval(ctx, 17, 18, 16, 11, CORAL[0]);
    oval(ctx, 17, 17, 15, 10, CORAL[2]);
    oval(ctx, 19, 21, 12, 6, CORAL[1]);
    oval(ctx, 12, 12, 8, 4, CORAL[3]);
    oval(ctx, 10, 10, 4, 2, CORAL[4]);
    oval(ctx, 18, 12, 7, 3, CORAL[1]);
    oval(ctx, 18, 11, 6, 2, CORAL[2]);
    for (let i = 0; i < 9; i += 1) px(ctx, 6 + i * 3, 22 - Math.round(Math.sin(i / 2.6) * 2), CORAL[0]);
    // a handheld left on it
    slab(ctx, 20, 8, 9, 6, TEAL);
    fill(ctx, 22, 10, 4, 2, '#bfe8c0');
    px(ctx, 27, 11, CORAL[3]);
  },

  guitar(ctx) {
    // canvas 16 x 48
    fill(ctx, 3, 44, 1, 4, STEEL[1]);
    fill(ctx, 12, 44, 1, 4, STEEL[1]);
    fill(ctx, 3, 43, 10, 1, STEEL[2]);
    oval(ctx, 8, 37, 7, 7, WOOD_RED[0]);
    oval(ctx, 8, 37, 6, 6, MUSTARD[2]);
    oval(ctx, 8, 27, 5, 5, WOOD_RED[0]);
    oval(ctx, 8, 27, 4, 4, MUSTARD[2]);
    fill(ctx, 4, 29, 9, 4, MUSTARD[2]);
    oval(ctx, 6, 35, 3, 3, MUSTARD[3]);
    oval(ctx, 5, 26, 1, 2, MUSTARD[4]);
    oval(ctx, 11, 39, 3, 3, MUSTARD[1]);
    oval(ctx, 8, 32, 2, 2, '#2a1810');
    fill(ctx, 6, 40, 5, 1, WOOD_DARK[1]);
    fill(ctx, 7, 5, 3, 22, WOOD_DARK[0]);
    fill(ctx, 8, 5, 1, 22, WOOD_DARK[3]);
    for (let y = 8; y < 26; y += 3) px(ctx, 8, y, BRASS[3]);
    fill(ctx, 6, 0, 5, 6, WOOD_DARK[0]);
    fill(ctx, 7, 1, 3, 4, WOOD_DARK[2]);
    px(ctx, 5, 2, BRASS[3]);
    px(ctx, 11, 2, BRASS[3]);
    px(ctx, 5, 4, BRASS[3]);
    px(ctx, 11, 4, BRASS[3]);
    fill(ctx, 8, 6, 1, 34, 'rgba(240,232,208,0.7)');
  },

  bookpile(ctx, d) {
    // canvas 16 x 18
    const sets: Ramp[][] = [
      [CHERRY, NAVY, MUSTARD, FOREST],
      [TEAL, PLUM, CORAL, SAGE],
      [NAVY, WOOD_RED, PAPER, CHERRY],
    ];
    const set = sets[(d.v ?? 0) % sets.length];
    let y = 14;
    set.forEach((r, i) => {
      const w = 13 - (i % 2) * 2;
      const x = 1 + ((i * 3) % 3);
      slab(ctx, x, y, w, 4, r);
      fill(ctx, x + w - 2, y + 1, 1, 2, PAPER[3]);
      y -= 4;
    });
    slab(ctx, 4, y + 1, 7, 3, PAPER);
  },

  teacherdesk(ctx, _d, rand) {
    // canvas 66 x 32
    solid(ctx, 0, 6, 66, 26, 10, WOOD_RED);
    for (let i = 0; i < 3; i += 1) inset(ctx, 3 + i * 21, 19, 18, 10, WOOD_RED);
    fill(ctx, 28, 23, 10, 3, BRASS[2]);
    fill(ctx, 28, 23, 10, 1, BRASS[4]);
    // papers, books, apple, mug, globe
    slab(ctx, 4, 6, 14, 8, PAPER);
    fill(ctx, 6, 8, 9, 1, '#9aa0a8');
    fill(ctx, 6, 10, 7, 1, '#9aa0a8');
    fill(ctx, 6, 12, 8, 1, CHERRY[2]);
    slab(ctx, 20, 8, 12, 4, NAVY);
    slab(ctx, 21, 5, 10, 4, FOREST);
    oval(ctx, 38, 9, 3, 3, CHERRY[0]);
    oval(ctx, 38, 9, 2, 2, CHERRY[3]);
    px(ctx, 37, 8, '#ffb0a0');
    px(ctx, 38, 5, LEAF[3]);
    slab(ctx, 44, 6, 6, 7, CREAM);
    fill(ctx, 45, 7, 4, 1, '#5a3a22');
    px(ctx, 50, 9, CREAM[1]);
    fill(ctx, 57, 8, 2, 6, WOOD_DARK[1]);
    oval(ctx, 58, 4, 5, 5, '#1e3a52');
    oval(ctx, 58, 4, 4, 4, '#3f7aa0');
    oval(ctx, 56, 3, 2, 2, '#7fae6a');
    oval(ctx, 60, 6, 1, 2, '#c9a86a');
    px(ctx, 56, 2, '#bfe0f0');
    void rand;
  },

  cabinet(ctx, _d, rand) {
    // canvas 44 x 38
    solid(ctx, 0, 10, 44, 28, 7, WOOD_PALE);
    inset(ctx, 3, 20, 18, 15, WOOD_PALE);
    inset(ctx, 23, 20, 18, 15, WOOD_PALE);
    px(ctx, 19, 27, BRASS[3]);
    px(ctx, 24, 27, BRASS[3]);
    // trophy, books, plant
    fill(ctx, 6, 12, 6, 2, WOOD_DARK[2]);
    fill(ctx, 8, 9, 2, 3, BRASS[2]);
    fill(ctx, 6, 3, 6, 6, BRASS[0]);
    fill(ctx, 7, 4, 4, 4, BRASS[3]);
    px(ctx, 7, 4, BRASS[4]);
    px(ctx, 5, 5, BRASS[2]);
    px(ctx, 12, 5, BRASS[2]);
    bookRow(ctx, 15, 16, 16, 9, rand);
    slab(ctx, 33, 9, 8, 7, TERRACOTTA);
    foliage(ctx, 37, 5, 5, 4, rand, 10);
  },

  trashbin(ctx) {
    // canvas 12 x 20
    fill(ctx, 1, 4, 10, 16, STEEL[0]);
    fill(ctx, 2, 5, 8, 14, STEEL[2]);
    fill(ctx, 2, 5, 2, 14, STEEL[3]);
    fill(ctx, 8, 5, 2, 14, STEEL[1]);
    for (let y = 8; y < 18; y += 3) fill(ctx, 2, y, 8, 1, STEEL[1]);
    // two crumpled paper balls poking out of the bin, each with its own dark edge
    const ball = (cx: number, cy: number) => {
      oval(ctx, cx, cy, 3, 3, PAPER[0]);
      oval(ctx, cx, cy, 2, 2, PAPER[2]);
      px(ctx, cx - 1, cy - 1, PAPER[4]);
      px(ctx, cx + 1, cy, PAPER[1]);
      px(ctx, cx, cy + 1, PAPER[1]);
    };
    ball(8, 1);
    ball(4, 1);
    fill(ctx, 0, 3, 12, 2, STEEL[0]);
    fill(ctx, 1, 3, 10, 1, STEEL[4]);
  },

  tallplant(ctx, d, rand) {
    // canvas 20 x 48
    const pot = d.v ? CREAM : TERRACOTTA;
    fill(ctx, 5, 37, 10, 11, pot[0]);
    fill(ctx, 6, 38, 8, 9, pot[2]);
    fill(ctx, 6, 38, 2, 9, pot[3]);
    fill(ctx, 12, 38, 2, 9, pot[1]);
    slab(ctx, 3, 34, 14, 5, pot);
    fill(ctx, 5, 35, 10, 1, '#2e2016');
    if (d.v) fill(ctx, 6, 42, 8, 1, TEAL[2]);
    fill(ctx, 9, 12, 2, 23, WOOD_DARK[2]);
    px(ctx, 9, 20, WOOD_DARK[3]);
    fill(ctx, 6, 22, 3, 1, WOOD_DARK[2]);
    fill(ctx, 11, 17, 4, 1, WOOD_DARK[2]);
    foliage(ctx, 10, 15, 9, 12, rand, 30);
    foliage(ctx, 8, 9, 6, 7, rand, 14);
  },

  chair(ctx, d) {
    // canvas 16 x 20: seen from behind, tucked under a desk
    const r = (d.v ?? 0) % 3 === 0 ? TEAL : (d.v ?? 0) % 3 === 1 ? WOOD_PALE : CORAL;
    fill(ctx, 2, 14, 2, 6, STEEL[0]);
    fill(ctx, 12, 14, 2, 6, STEEL[0]);
    fill(ctx, 3, 14, 1, 5, STEEL[3]);
    fill(ctx, 13, 14, 1, 5, STEEL[2]);
    solid(ctx, 1, 8, 14, 8, 4, r);
    fill(ctx, 3, 4, 2, 5, STEEL[1]);
    fill(ctx, 11, 4, 2, 5, STEEL[1]);
    slab(ctx, 1, 0, 14, 7, r);
    fill(ctx, 4, 3, 8, 1, r[1]);
  },

  bag(ctx, d) {
    // canvas 12 x 14
    const r = [CORAL, NAVY, FOREST, MUSTARD][(d.v ?? 0) % 4];
    fill(ctx, 4, 0, 4, 2, r[0]);
    px(ctx, 5, 1, 'rgba(0,0,0,0)');
    fill(ctx, 1, 2, 10, 12, r[0]);
    fill(ctx, 2, 3, 8, 10, r[2]);
    fill(ctx, 2, 3, 8, 3, r[3]);
    fill(ctx, 2, 3, 1, 9, r[3]);
    fill(ctx, 8, 6, 2, 7, r[1]);
    fill(ctx, 3, 8, 6, 4, r[1]);
    fill(ctx, 3, 8, 6, 1, r[0]);
    px(ctx, 6, 9, BRASS[4]);
    px(ctx, 5, 4, r[4]);
  },

  bench(ctx, d) {
    // canvas w x 28: a booth seat under the window
    const w = d.w;
    slab(ctx, 0, 0, w, 12, FOREST);
    for (let x = 8; x < w - 4; x += 12) {
      px(ctx, x, 4, FOREST[0]);
      px(ctx, x + 6, 8, FOREST[0]);
      px(ctx, x + 1, 5, FOREST[3]);
    }
    solid(ctx, 0, 10, w, 18, 9, WOOD_DARK);
    const n = 3;
    const cw = Math.floor((w - 8) / n);
    for (let i = 0; i < n; i += 1) {
      const r = i === 1 ? MUSTARD : CORAL;
      slab(ctx, 4 + i * cw, 9, cw - 2, 9, r);
      fill(ctx, 6 + i * cw, 11, cw - 8, 1, r[4]);
      for (let x = 8 + i * cw; x < 4 + i * cw + cw - 6; x += 5) px(ctx, x, 14, r[1]);
    }
    // a tote left on the seat
    slab(ctx, w - 26, 3, 12, 10, LINEN);
    fill(ctx, w - 23, 0, 1, 4, LINEN[1]);
    fill(ctx, w - 18, 0, 1, 4, LINEN[1]);
    fill(ctx, w - 23, 7, 6, 3, TEAL[2]);
    // kick-plate panels; the last one is pulled in so it stays on the bench
    for (let x = 4; x < w - 2; x += 30) fill(ctx, Math.min(x, w - 18), 22, 14, 4, WOOD_DARK[1]);
  },

  cafechair(ctx, d) {
    // canvas 16 x 24: bentwood chair
    const r = WOOD_RED;
    fill(ctx, 3, 15, 2, 9, r[0]);
    fill(ctx, 11, 15, 2, 9, r[0]);
    px(ctx, 3, 16, r[3]);
    px(ctx, 11, 16, r[3]);
    fill(ctx, 4, 20, 8, 1, r[1]);
    fill(ctx, 2, 0, 12, 2, r[0]);
    fill(ctx, 3, 0, 10, 1, r[3]);
    fill(ctx, 2, 0, 2, 13, r[0]);
    fill(ctx, 12, 0, 2, 13, r[0]);
    px(ctx, 2, 1, r[3]);
    fill(ctx, 6, 2, 1, 10, r[1]);
    fill(ctx, 9, 2, 1, 10, r[1]);
    oval(ctx, 8, 14, 7, 3, r[0]);
    oval(ctx, 8, 13, 6, 2, d.v ? MUSTARD[2] : TEAL[2]);
    oval(ctx, 6, 12, 3, 1, d.v ? MUSTARD[4] : TEAL[4]);
  },

  sacks(ctx) {
    // canvas 32 x 38: coffee sacks against a crate
    solid(ctx, 12, 4, 20, 26, 6, WOOD_PALE);
    for (let y = 13; y < 28; y += 5) fill(ctx, 13, y, 18, 1, WOOD_PALE[0]);
    fill(ctx, 18, 16, 8, 6, WOOD_PALE[1]);
    oval(ctx, 22, 19, 2, 2, WOOD_DARK[1]);
    const sack = (cx: number, cy: number, rx: number, ry: number) => {
      oval(ctx, cx, cy, rx, ry, SACK[0]);
      oval(ctx, cx, cy, rx - 1, ry - 1, SACK[2]);
      oval(ctx, cx - 2, cy - 2, rx - 4, ry - 4, SACK[3]);
      oval(ctx, cx + 2, cy + 3, rx - 3, ry - 5, SACK[1]);
      for (let i = -rx + 3; i < rx - 2; i += 2) px(ctx, cx + i, cy + ((i + 20) % 4 === 0 ? 1 : 0), SACK[1]);
      fill(ctx, cx - 2, cy - ry - 1, 4, 2, SACK[0]);
      fill(ctx, cx - 1, cy - ry - 1, 2, 1, SACK[3]);
      oval(ctx, cx, cy, 2, 2, '#5a3a22');
      px(ctx, cx, cy, '#2e1a10');
    };
    sack(22, 28, 9, 9);
    sack(10, 26, 10, 11);
    for (const [bx, by] of [[3, 36], [18, 37], [27, 36]]) px(ctx, bx, by, '#3a2214');
  },

  menuboard(ctx) {
    // canvas 20 x 38: A-frame chalk sign
    fill(ctx, 1, 32, 2, 6, WOOD_WARM[0]);
    fill(ctx, 17, 32, 2, 6, WOOD_WARM[0]);
    slab(ctx, 0, 0, 20, 33, WOOD_WARM);
    fill(ctx, 2, 2, 16, 28, CHALK[0]);
    fill(ctx, 3, 3, 14, 26, CHALK[2]);
    dither(ctx, 3, 3, 14, 26, CHALK[3], 0.2);
    const c = '#ece6d2';
    fill(ctx, 5, 5, 10, 1, c);
    fill(ctx, 6, 7, 8, 1, MUSTARD[3]);
    // cup doodle
    fill(ctx, 7, 12, 6, 1, c);
    fill(ctx, 7, 13, 1, 4, c);
    fill(ctx, 12, 13, 1, 4, c);
    fill(ctx, 8, 17, 4, 1, c);
    px(ctx, 13, 14, c);
    px(ctx, 14, 15, c);
    px(ctx, 13, 16, c);
    px(ctx, 9, 10, c);
    px(ctx, 10, 9, c);
    fill(ctx, 5, 21, 6, 1, c);
    fill(ctx, 13, 21, 2, 1, CORAL[3]);
    fill(ctx, 5, 24, 5, 1, c);
    fill(ctx, 13, 24, 2, 1, CORAL[3]);
    fill(ctx, 5, 27, 7, 1, c);
  },

  cart(ctx, _d, rand) {
    // canvas 34 x 32: library book cart
    fill(ctx, 0, 2, 2, 28, STEEL[0]);
    fill(ctx, 32, 2, 2, 28, STEEL[0]);
    fill(ctx, 0, 2, 1, 26, STEEL[3]);
    fill(ctx, 2, 4, 30, 24, '#241812');
    slab(ctx, 0, 14, 34, 3, WOOD_WARM);
    slab(ctx, 0, 26, 34, 3, WOOD_WARM);
    slab(ctx, 0, 2, 34, 3, WOOD_WARM);
    bookRow(ctx, 3, 14, 28, 9, rand);
    bookRow(ctx, 3, 26, 28, 9, rand);
    slab(ctx, 6, 0, 12, 3, PAPER);
    oval(ctx, 4, 30, 2, 1, '#17130f');
    oval(ctx, 29, 30, 2, 1, '#17130f');
    fill(ctx, 33, 0, 1, 6, STEEL[3]);
  },

  armchair(ctx) {
    // canvas 36 x 36: tufted leather wingback
    const r = FOREST;
    slab(ctx, 3, 0, 30, 20, r);
    fill(ctx, 5, 2, 26, 1, r[4]);
    for (let y = 5; y < 16; y += 5) for (let x = 9 + (y % 2) * 3; x < 30; x += 6) {
      px(ctx, x, y, r[0]);
      px(ctx, x - 1, y - 1, r[3]);
    }
    solid(ctx, 7, 14, 22, 20, 9, r);
    fill(ctx, 9, 16, 14, 2, r[3]);
    solid(ctx, 0, 10, 8, 24, 6, r);
    solid(ctx, 28, 10, 8, 24, 6, r);
    fill(ctx, 1, 11, 6, 1, r[4]);
    fill(ctx, 29, 11, 6, 1, r[4]);
    for (let y = 18; y < 32; y += 4) {
      px(ctx, 3, y, BRASS[3]);
      px(ctx, 32, y, BRASS[3]);
    }
    fill(ctx, 1, 34, 3, 2, WOOD_DARK[0]);
    fill(ctx, 32, 34, 3, 2, WOOD_DARK[0]);
    // throw pillow and an open book
    oval(ctx, 13, 14, 5, 4, MUSTARD[0]);
    oval(ctx, 13, 14, 4, 3, MUSTARD[2]);
    oval(ctx, 12, 13, 2, 1, MUSTARD[4]);
    slab(ctx, 19, 17, 8, 5, PAPER);
    fill(ctx, 23, 18, 1, 3, PAPER[1]);
  },
};

/**
 * Transparent border around every prop canvas. Painters still draw in footprint + rise
 * coordinates, but foliage, antennas and the like may spill a few pixels past that box;
 * the margin keeps them whole instead of slicing them off at the canvas edge.
 * Draw the canvas at (d.x - DECOR_PAD, d.y - d.rise - DECOR_PAD).
 */
export const DECOR_PAD = 4;

/** Paints one prop on a transparent canvas sized footprint + rise, plus DECOR_PAD all round. */
export function decorCanvas(d: Decor, seed: number, night: boolean): HTMLCanvasElement {
  const canvas = makeCanvas(d.w + DECOR_PAD * 2, d.h + d.rise + DECOR_PAD * 2);
  const ctx = canvas.getContext('2d')!;
  ctx.translate(DECOR_PAD, DECOR_PAD);
  const paint = PAINTERS[d.kind];
  if (paint) paint(ctx, d, rng(seed), night);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}

/** Soft contact shadow under a prop, painted on the room floor. */
export function decorShadow(ctx: Ctx, d: Decor): void {
  const y = d.y + d.h;
  ctx.fillStyle = 'rgba(18, 10, 6, 0.34)';
  ctx.fillRect(d.x - 1, y - 2, d.w + 4, 3);
  dither(ctx, d.x - 2, y + 1, d.w + 7, 3, 'rgba(18, 10, 6, 0.4)', 0.5);
  dither(ctx, d.x + d.w, y - Math.min(d.h, 10), 5, Math.min(d.h, 10), 'rgba(18, 10, 6, 0.35)', 0.4);
}

export function decorSeed(roomId: string, index: number): number {
  return roomId.length * 4099 + index * 613 + 17;
}
