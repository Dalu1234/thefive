import type { Look } from './characters';
import { bayer } from './shade';
import { makeCanvas } from './pixel';

/**
 * Extreme close-ups of the student's face for story beats: brows to lips, the
 * face filling the frame edge to edge. Painted per pixel at 256x162 and shown
 * at 2x between the letterbox bars. Built from the character's Look, so any
 * playable student gets their own.
 */
export type CloseupState = 'woke' | 'sick' | 'rested' | 'good' | 'breaking';

export const CLOSEUP_W = 256;
export const CLOSEUP_H = 162;

/** Eye openness per animation frame: closed, half, then the state's "open". */
export const CLOSEUP_EYES: Record<CloseupState, number[]> = {
  woke: [0, 0.22, 0.42],
  sick: [0, 0.2, 0.38],
  rested: [0, 0.55, 0.85],
  good: [0, 0.65, 1],
  breaking: [0, 0.3, 0.56],
};

type RGB = [number, number, number];

interface Mood {
  socket: number; // 0..1 how sunken and dark the eye sockets are
  socketColor: RGB;
  bags: number;
  brow: number; // +: inner ends pulled up (worried, ill); -: lifted, open
  mouth: number; // +: smile, -: frown
  mouthOpen: number;
  teeth: boolean;
  mess: number; // strands across the face
  greasy: boolean;
  pallor: number; // pull toward sick grey-green
  flush: number; // feverish blotches on cheeks and nose
  blush: number; // healthy pink
  sparkle: boolean;
  redEyes: boolean;
  sweat: boolean;
  crease: boolean;
  tears: boolean; // red-rimmed, wet eyes and a tear track
  grimace: boolean; // gritted teeth, creases from the nose to the mouth
  furrow: boolean; // brows knotted together, creases between them
  sheen: number; // 0..1 sweaty shine on forehead, nose and cheeks
  tint: [number, number, number];
  glow: { color: RGB; from: 'below' | 'left'; amount: number };
  vignette: number;
}

const MOODS: Record<CloseupState, Mood> = {
  woke: {
    socket: 0.45,
    socketColor: [150, 120, 138],
    bags: 5,
    brow: 2,
    mouth: -1.5,
    mouthOpen: 0,
    teeth: false,
    mess: 9,
    greasy: false,
    pallor: 0.12,
    flush: 0,
    blush: 0,
    sparkle: false,
    redEyes: false,
    sweat: false,
    crease: true,
    tears: false,
    grimace: false,
    furrow: false,
    sheen: 0,
    tint: [0.78, 0.82, 0.96],
    glow: { color: [170, 190, 240], from: 'left', amount: 0.35 },
    vignette: 1,
  },
  sick: {
    socket: 0.95,
    socketColor: [104, 86, 120],
    bags: 8,
    brow: 6,
    mouth: -4,
    mouthOpen: 2,
    teeth: false,
    mess: 11,
    greasy: true,
    pallor: 0.55,
    flush: 0.6,
    blush: 0,
    sparkle: false,
    redEyes: true,
    sweat: true,
    crease: false,
    tears: false,
    grimace: false,
    furrow: false,
    sheen: 0,
    tint: [0.62, 0.68, 0.86],
    glow: { color: [100, 160, 255], from: 'below', amount: 0.6 },
    vignette: 1.8,
  },
  rested: {
    socket: 0.12,
    socketColor: [190, 150, 140],
    bags: 1,
    brow: 0,
    mouth: 2,
    mouthOpen: 0,
    teeth: false,
    mess: 2,
    greasy: false,
    pallor: 0,
    flush: 0,
    blush: 0.3,
    sparkle: true,
    redEyes: false,
    sweat: false,
    crease: false,
    tears: false,
    grimace: false,
    furrow: false,
    sheen: 0,
    tint: [1, 0.95, 0.86],
    glow: { color: [255, 214, 150], from: 'left', amount: 0.4 },
    vignette: 0.7,
  },
  good: {
    socket: 0.05,
    socketColor: [200, 160, 145],
    bags: 0,
    brow: -2,
    mouth: 5,
    mouthOpen: 2,
    teeth: true,
    mess: 0,
    greasy: false,
    pallor: 0,
    flush: 0,
    blush: 0.5,
    sparkle: true,
    redEyes: false,
    sweat: false,
    crease: false,
    tears: false,
    grimace: false,
    furrow: false,
    sheen: 0,
    tint: [1, 0.97, 0.9],
    glow: { color: [255, 226, 170], from: 'left', amount: 0.45 },
    vignette: 0.6,
  },
  // The overload: past tired. Bruised, bloodshot and wet-eyed, jaw locked,
  // brows knotted, drained of colour, lit by the screens' magenta.
  breaking: {
    socket: 1,
    socketColor: [86, 58, 92],
    bags: 11,
    brow: 9,
    mouth: -4,
    mouthOpen: 7,
    teeth: true,
    mess: 13,
    greasy: true,
    pallor: 0.42,
    flush: 0.25,
    blush: 0,
    sparkle: false,
    redEyes: true,
    sweat: true,
    crease: false,
    tears: true,
    grimace: true,
    furrow: true,
    sheen: 1,
    tint: [0.74, 0.74, 0.9],
    glow: { color: [255, 70, 130], from: 'left', amount: 0.42 },
    vignette: 2.1,
  },
};

function hex(c: string): RGB {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function darken(c: RGB, k: number): RGB {
  return [c[0] * k, c[1] * k, c[2] * k];
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

export function paintCloseup(look: Look, state: CloseupState, open: number): HTMLCanvasElement {
  const W = CLOSEUP_W;
  const H = CLOSEUP_H;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const buf: RGB[] = new Array(W * H);
  const m = MOODS[state];

  const cx = 128;
  const eyeY = 74;
  const eyeDX = 58;
  const eyeW = 25;
  const eyeH = 19;
  const noseY = 124;
  const mouthY = 150;

  const sickGreen: RGB = [188, 196, 166];
  const skin = mix(hex(look.skin), sickGreen, m.pallor);
  const skinSh = mix(hex(look.skinShadow), darken(sickGreen, 0.8), m.pallor);
  const skinDeep = mix(darken(skinSh, 0.8), [120, 70, 70], 0.15);
  const skinLight = mix(skin, [255, 246, 236], 0.4);
  const hair = hex(look.hair);
  const hairLight = hex(look.hairLight);
  const hairDark = hex(look.hairDark ?? look.hair);
  const hairDeep = darken(hairDark, 0.62);
  const ink: RGB = [38, 22, 18];
  // Brows default to the hair; a look can give them their own colour.
  const browTop = look.brows ? mix(hex(look.brows), hairDark, 0.35) : hairDark;
  const browDeep = look.brows ? hex(look.brows) : hairDeep;
  const blushColor: RGB = look.blush ? mix(hex(look.blush), [200, 70, 120], 0.45) : [236, 118, 112];

  // Face edge: the cheeks run off the frame; only the jaw corners and the
  // hair at the temples break the edge.
  const longHair = look.hairStyle !== 'short';
  const faceHalf = (y: number): number => {
    if (!longHair) return 118 - Math.max(0, y - 120) ** 2 * 0.01;
    // inner edge of the hair curtains: tight at the temples, falling wider past the cheeks
    const wave = Math.sin(y / 9) * (look.wavy ? 3.5 : 1.5) + (m.mess > 4 ? Math.sin(y / 3.3) * 1.2 : 0);
    return 100 + Math.min(y, 120) * 0.1 + wave;
  };
  const part = cx - 30;
  const hairline = (x: number): number => {
    // a close crop: a near-straight hairline high on the brow, only a little fuzz
    if (look.crop) return 15 + Math.sin(x / 13) * 1.2 + (hash(x) > 0.6 ? 1 : 0) + (m.mess > 4 ? Math.sin(x / 2.3) * 0.8 : 0);
    const d = x - part;
    let h = d > 0 ? 22 + d * 0.1 : 20 + -d * 0.16;
    if (look.wavy) h += Math.max(0, d) * 0.045; // side-swept bangs fall lower toward the far temple
    h += Math.sin(x / 13) * 2.5; // lock tips
    // pointed lock tips every few px
    const tip = ((x + 3) % 14) / 14;
    h += (1 - Math.abs(tip - 0.5) * 2) * 3;
    if (m.mess > 4) h += Math.sin(x / 3.7) * 1.6;
    return h;
  };
  const inHair = (x: number, y: number) => y < hairline(x) || Math.abs(x - cx) >= faceHalf(y);

  // 1) Hair: chunky locks that flow out from the part, with a sheen band
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const side = x < part ? -1 : 1;
      // wavy hair: the locks snake back and forth on their way down
      const flow = (x - part) - side * y * 0.35 + Math.sin(y / 17) * 3 + (look.wavy ? Math.sin(y / 8) * 4 : 0);
      const lockW = 9 + (hash(Math.floor(flow / 10) + 50) * 5);
      const lp = ((flow % lockW) + lockW) % lockW / lockW; // 0..1 across a lock
      let c = hair;
      if (lp < 0.12) c = hairDeep;
      else if (lp < 0.28) c = hairDark;
      else if (lp > 0.55 && lp < 0.8) {
        const band = 9 + Math.abs(x - part) * 0.05;
        if (Math.abs(y - band) < 3 || (Math.abs(y - band) < 5 && bayer(x, y) < 0.5)) c = hairLight;
      }
      if (m.greasy && lp > 0.4 && lp < 0.5) c = mix(c, hairLight, 0.35); // oily shine lines
      if (look.crop) {
        // short tight texture instead of locks, lit along the top of the head
        const n = hash(x * 3.1 + y * 17.3);
        c = n > 0.72 ? hairDark : n < 0.1 ? hairLight : hair;
        if (y < 6 && bayer(x, y) < 0.4) c = hairLight;
      }
      const edge = Math.abs(x - cx) - faceHalf(y);
      if (y > 20 && edge >= 0 && edge < 2) c = hairDeep;
      buf[y * W + x] = c;
    }
  }

  // 2) Skin with soft forms: light from the left, cheekbones, temples
  for (let y = 0; y < H; y += 1) {
    const half = faceHalf(y);
    for (let x = 0; x < W; x += 1) {
      if (inHair(x, y)) continue;
      const u = (x - cx) / half;
      let shade = Math.max(0, u - 0.3) * 1.4; // right flank
      shade += Math.max(0, Math.abs(u) - 0.82) * 2.5; // turning away at the sides
      shade += Math.max(0, (y - 140) / 40) * (Math.abs(u) > 0.5 ? 1 : 0.2); // jaw
      const h = hairline(x);
      shade += Math.max(0, 1 - (y - h) / 7) * 1.2; // fringe casts a shadow
      shade += Math.max(0, 1 - (half - Math.abs(x - cx)) / 8) * 1.1; // curtains cast a shadow
      let c = skin;
      if (bayer(x, y) < shade) c = skinSh;
      if (bayer(x, y) < shade - 0.85) c = skinDeep;
      // cheekbone highlight on the lit side
      const cb = ((x - (cx - 70)) / 22) ** 2 + ((y - 104) / 9) ** 2;
      if (cb < 1 && bayer(x, y) < (1 - cb) * 0.9) c = skinLight;
      buf[y * W + x] = c;
    }
  }

  const put = (x: number, y: number, c: RGB) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < W && y < H) buf[y * W + x] = c;
  };
  const skinAt = (x: number, y: number) => !inHair(Math.round(x), Math.round(y));
  const blend = (x: number, y: number, c: RGB, t: number) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H || !skinAt(x, y)) return;
    buf[y * W + x] = mix(buf[y * W + x], c, t);
  };
  const region = (ex: number, ey: number, rx: number, ry: number, fn: (x: number, y: number, d: number) => void) => {
    for (let y = Math.floor(ey - ry); y <= ey + ry; y += 1)
      for (let x = Math.floor(ex - rx); x <= ex + rx; x += 1) {
        const d = ((x - ex) / rx) ** 2 + ((y - ey) / ry) ** 2;
        if (d <= 1 && skinAt(x, y)) fn(x, y, d);
      }
  };

  // Eye sockets: sunken and bruised when wrecked
  for (const side of [-1, 1]) {
    const ex = cx + side * eyeDX;
    region(ex + side * 2, eyeY + 3, 38, 24, (x, y, d) => {
      const k = (1 - d) * m.socket;
      if (bayer(x, y) < k * 1.3) blend(x, y, m.socketColor, 0.55 * m.socket + 0.15);
    });
    // inner corner shadow beside the nose bridge
    region(cx + side * 26, eyeY + 4, 8, 12, (x, y, d) => {
      if (bayer(x, y) < (1 - d) * 0.9) buf[y * W + x] = skinSh;
    });
  }

  // Cheeks
  for (const side of [-1, 1]) {
    const bx = cx + side * 74;
    if (m.blush > 0 && !look.noBlush)
      region(bx, 118, 22, 10, (x, y, d) => {
        if (bayer(x, y) < (1 - d) * 1.5) blend(x, y, blushColor, m.blush);
      });
    if (m.flush > 0)
      region(bx + side * 4, 114, 28, 14, (x, y, d) => {
        if (bayer(x, y) < (1 - d) * 1.2 && hash(x * 7 + y * 13) > 0.3) blend(x, y, [212, 86, 92], m.flush);
      });
  }

  if (m.crease) {
    for (let t = 0; t < 40; t += 1) {
      const x = cx - 112 + t;
      const y = 112 + t * 0.6 + Math.sin(t / 5) * 1.5;
      put(x, y, skinDeep);
      blend(x, y - 1, skinLight, 0.7);
    }
    for (let t = 0; t < 14; t += 1) put(cx - 98 + t, 128 + t * 0.2, skinSh);
  }

  // 3) Eyes
  for (const side of [-1, 1]) {
    const ex = cx + side * eyeDX;
    for (let x = Math.floor(ex - eyeW - 4); x <= ex + eyeW + 4; x += 1) {
      const u = (x - ex) / eyeW;
      const au = Math.abs(u);
      const arch = Math.sqrt(Math.max(0, 1 - u * u));
      // almond: the outer corner sits a touch higher; tired eyes droop instead
      const tilt = u * side * (state === 'woke' || state === 'sick' || state === 'breaking' ? 2 : -1.5);
      const lower = eyeY + 6 + 2.5 * arch + tilt;
      const upper = lower - eyeH * open * Math.pow(arch, 0.8);
      const lidTop = lower - (eyeH + 6) * Math.pow(arch, 0.7) - 3 + (state === 'sick' || state === 'breaking' ? 3 : state === 'woke' ? 2 : 0);

      if (au <= 1) {
        // upper lid skin
        for (let y = Math.floor(lidTop); y < upper - 1; y += 1) {
          const heavy = state === 'sick' || state === 'breaking' ? 0.8 : state === 'woke' ? 0.6 : 0.25;
          if (bayer(x, y) < heavy) put(x, y, skinSh);
        }
        if (arch > 0.2) put(x, lidTop, skinDeep);
        if (arch > 0.35 && state !== 'sick') put(x, lidTop + 1, mix(skinSh, skinDeep, 0.4));
        // eyeball
        for (let y = Math.ceil(upper); y < lower; y += 1) {
          const ix = ex - side * 2;
          const iy = eyeY + 1;
          const di = Math.hypot(x - ix, (y - iy) * 1.02);
          let c: RGB = [238, 232, 224];
          if (m.redEyes) {
            if (au > 0.6 && bayer(x, y) < (au - 0.6) * 3) c = [226, 150, 150];
            if (hash(Math.floor(x / 2) * 31 + y) > 0.9) c = [206, 96, 96];
          }
          if (au > 0.85) c = darken(c, 0.86);
          if (di < 11) {
            if (di < 4.5) c = [16, 10, 8];
            else if (di > 9.6) c = [36, 20, 14];
            else c = y < iy - 2 ? [70, 40, 26] : y < iy + 3 ? [104, 62, 36] : [140, 88, 48];
          }
          if (y < upper + 3) c = darken(c, 0.68); // the lid shades the top of the eye
          put(x, y, c);
        }
        // lashes
        const lashY = open > 0 ? upper : lower - 1;
        put(x, lashY - 2, ink);
        put(x, lashY - 1, ink);
        if (arch > 0.4) put(x, lashY, open > 0 ? ink : darken(skinSh, 0.8));
        // lower rim and waterline
        if (open > 0) {
          put(x, lower, m.redEyes ? [204, 110, 110] : mix(skin, [230, 170, 160], 0.4));
          if (arch > 0.3) put(x, lower + 1, m.tears ? [196, 104, 112] : skinSh);
          // wet: the waterline brims and catches the light
          if (m.tears && au < 0.8 && hash(x * 3 + 11) > 0.35) put(x, lower - 1, [214, 228, 246]);
        }
        // red-rimmed: raw lids from rubbing and crying
        if (m.tears && arch > 0.15) {
          for (let k = 2; k <= 4; k += 1) blend(x, (open > 0 ? upper : lower) - 2 - k, [208, 92, 104], 0.5 - k * 0.08);
          blend(x, lower + 2, [208, 92, 104], 0.45);
        }
        // bags
        for (let b = 2; b <= m.bags + 1; b += 1) {
          const y = lower + b;
          if (arch > 0.12 && bayer(x, y) < (1 - (b - 2) / (m.bags + 1)) * arch * 1.4) put(x, y, mix(skinSh, m.socketColor, 0.6));
        }
        if (m.bags > 3 && arch > 0.35) put(x, lower + m.bags + 2, mix(skinDeep, m.socketColor, 0.5));
      }
      // outer lash flick
      const o = u * side;
      if (open > 0 && o > 0.92 && o < 1.25 && !look.plainEyes) {
        put(x, upper - 2 - (o - 0.92) * 7, ink);
        put(x, upper - 1 - (o - 0.92) * 7, ink);
      }
    }
    // catch-lights
    if (open > 0.15) {
      const hy = Math.round(eyeY - 3 + (1 - open) * 7);
      const hx = ex - side * 2 - 4;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(hx + dx, hy + dy, [255, 255, 255]);
      if (m.sparkle) {
        put(hx + 2, hy, [255, 255, 255]);
        put(hx + 7, hy + 6, [250, 240, 226]);
        put(hx + 8, hy + 6, [250, 240, 226]);
      }
    }
    // brows
    for (let t = -1; t <= 1; t += 0.015) {
      const bx = ex + t * 27;
      const inner = Math.max(0, -t * side);
      const outer = Math.max(0, t * side);
      let by = eyeY - 34 - Math.sqrt(1 - t * t) * 5;
      if (m.brow > 0) by += -inner * m.brow + outer * m.brow * 0.5;
      else by += m.brow * (1 - t * t);
      const thick = 3 + inner * (m.furrow ? 3.5 : 2.5) - outer * 1.2;
      for (let k = 0; k < thick; k += 1) {
        const y = by + k;
        if (skinAt(bx, y)) put(bx, y, k === 0 && t * side < 0.6 ? browTop : browDeep);
      }
    }
  }

  // Knotted brows: creases between them and over the inner ends
  if (m.furrow) {
    for (const s of [-1, 1]) {
      for (let y = eyeY - 46; y < eyeY - 24; y += 1) {
        const x = cx + s * (9 + (eyeY - 24 - y) * 0.15);
        blend(x, y, skinDeep, 0.9);
        if (bayer(x, y) < 0.5) blend(x + s, y, skinSh, 0.8);
      }
      for (let t = 0; t < 12; t += 1) {
        blend(cx + s * (16 + t), eyeY - 46 - t * 0.5, skinDeep, 0.8);
        blend(cx + s * (18 + t), eyeY - 51 - t * 0.6, skinDeep, 0.6);
      }
    }
  }

  // Tears: one runs from the inner corner down the lit cheek; the other brims
  if (m.tears) {
    const tear = (x0: number, y0: number, len: number, drift: number) => {
      for (let t = 0; t < len; t += 1) {
        const x = x0 + Math.sin(t / 6) * 1.2 + t * drift;
        const y = y0 + t;
        put(x - 1, y, skinSh);
        put(x, y, [226, 238, 252]);
        put(x + 1, y, [168, 188, 214]);
      }
      const ex = x0 + Math.sin(len / 6) * 1.2 + len * drift;
      for (const [dx, dy, c] of [[-1, 0, [196, 214, 238]], [0, 0, [255, 255, 255]], [1, 0, [176, 196, 224]], [-1, 1, [150, 170, 200]], [0, 1, [196, 214, 238]], [1, 1, [120, 140, 172]], [0, 2, [110, 128, 160]]] as const)
        put(ex + dx, y0 + len + dy, c as RGB);
    };
    tear(cx - eyeDX + 20, eyeY + 12, 46, -0.12);
    tear(cx + eyeDX + 22, eyeY + 11, 9, 0.1);
  }

  // 4) Nose: bridge shadow on the far side, ball, wings, nostrils
  for (let y = eyeY - 6; y < noseY - 4; y += 1) {
    const t = (y - (eyeY - 6)) / (noseY - 4 - (eyeY - 6));
    const x = cx + 10 + t * 4;
    if (t > 0.25 || bayer(x, y) < t * 3) put(x, y, skinSh);
    if (t > 0.3 && bayer(x + 1, y) < 0.6) put(x + 1, y, skinSh);
    if (t > 0.6 && bayer(x + 2, y) < 0.4) put(x + 2, y, skinSh);
  }
  region(cx, noseY - 6, 12, 8, (x, y) => {
    if (x - cx > 4 && bayer(x, y) < 0.7) buf[y * W + x] = skinSh;
  });
  for (let x = -16; x <= 16; x += 1) {
    const ax = Math.abs(x);
    const y = noseY + (ax > 9 ? -(ax - 9) * 0.7 : 0);
    put(cx + x, y, ax < 12 ? skinDeep : skinSh);
    put(cx + x, y + 1, skinSh);
  }
  for (const s of [-1, 1]) {
    for (const [dx, dy] of [[5, 0], [6, 0], [7, 0], [8, -1], [6, -1]]) put(cx + s * dx, noseY + dy, darken(skinDeep, 0.72));
    // wing curve
    for (let k = 0; k < 7; k += 1) put(cx + s * (14 + Math.sin(k / 2) * 2), noseY - 9 + k, skinDeep);
  }
  for (const [dx, dy] of [[-4, -11], [-3, -11], [-4, -10], [-2, -12]]) put(cx + dx, noseY + dy, skinLight);
  if (m.flush > 0) region(cx, noseY - 6, 12, 7, (x, y, d) => blend(x, y, [214, 88, 92], m.flush * (1 - d) * 0.85));
  // philtrum
  for (let y = mouthY - 12; y < mouthY - 5; y += 1) {
    if (bayer(cx - 4, y) < 0.6) put(cx - 4, y, mix(skin, skinSh, 0.6));
    put(cx + 4, y, skinSh);
  }

  // 5) Mouth
  const lip = mix(mix(hex(look.skin), [184, 90, 84], 0.55), sickGreen, m.pallor * 0.6);
  const mw = 24;
  for (let x = -mw; x <= mw; x += 1) {
    const u = x / mw;
    const arch = Math.sqrt(1 - u * u);
    const line = mouthY - m.mouth * u * u + (m.mouth > 0 ? 0 : 0);
    // upper lip with a cupid's bow
    const bow = Math.abs(u) < 0.25 ? 1.2 - Math.abs(u) * 3 : 0;
    for (let y = Math.floor(line - 4 * arch - bow); y < line; y += 1) put(cx + x, y, darken(lip, 0.86));
    const gap = m.mouthOpen * arch;
    for (let k = 0; k < gap; k += 1) {
      const teeth = m.teeth && Math.abs(u) < 0.75 && k < gap - 0.5;
      let c: RGB = teeth ? [244, 238, 228] : [72, 30, 32];
      if (teeth && m.grimace) {
        if (Math.abs(k - gap / 2 + 0.5) < 0.6) c = [92, 62, 60]; // top and bottom rows clamped together
        else if ((x + 40) % 6 === 0) c = [176, 160, 150]; // gaps between teeth
        if (Math.abs(u) > 0.6) c = darken(c, 0.7);
      }
      put(cx + x, line + k, c);
    }
    put(cx + x, line - 0.5, darken(lip, 0.45));
    const lowTop = line + Math.max(1, gap);
    for (let y = Math.floor(lowTop); y < lowTop + 6 * arch; y += 1) {
      let c = lip;
      if (y < lowTop + 2 && Math.abs(u) < 0.45) c = mix(lip, [255, 230, 222], 0.4);
      if (m.pallor > 0.3 && hash(x * 5 + y * 3) > 0.72) c = mix(lip, [236, 222, 212], 0.65); // chapped
      put(cx + x, y, c);
    }
    if (arch > 0.3) put(cx + x, lowTop + 6 * arch + 1, skinSh);
  }
  for (const s of [-1, 1]) {
    const y = mouthY - m.mouth;
    put(cx + s * (mw + 1), y, skinDeep);
    put(cx + s * (mw + 2), y + (m.mouth > 0 ? -1 : 1), skinSh);
  }

  // 6) Sweat beads
  if (m.sweat) {
    for (const [sx, sy, len] of [
      [cx - 96, 46, 7],
      [cx + 88, 38, 5],
      [cx + 36, 30, 4],
      [cx - 104, 90, 8],
      [cx - 40, 34, 4],
    ] as const) {
      for (let k = 0; k < len; k += 1) {
        const w = k >= len - 3 ? 3 : k >= len - 5 ? 2 : 1;
        for (let j = 0; j < w; j += 1) put(sx + j - (w > 2 ? 1 : 0), sy + k, k === len - 1 ? [120, 140, 170] : j === 0 ? [255, 255, 255] : [206, 226, 244]);
      }
    }
  }

  // Grimace: deep creases from the nose wings to the corners of the mouth
  if (m.grimace) {
    for (const s of [-1, 1]) {
      for (let t = 0; t <= 1; t += 0.04) {
        const x = cx + s * (17 + t * 14 + Math.sin(t * Math.PI) * 4);
        const y = noseY - 4 + t * (mouthY - noseY + 6);
        put(x, y, skinDeep);
        blend(x - s, y, skinLight, 0.5);
      }
      for (let y = mouthY + 6; y < mouthY + 12; y += 1) put(cx + s * (mw + 4), y, skinSh);
    }
  }

  // Sweat sheen: hard little highlights on the forehead, nose and cheekbones
  if (m.sheen > 0) {
    for (let i = 0; i < 60 * m.sheen; i += 1) {
      const zone = i % 4;
      const x = zone === 0 ? cx - 90 + hash(i + 70) * 180 : zone === 1 ? cx - 6 + hash(i + 71) * 10 : cx + (zone === 2 ? -1 : 1) * (60 + hash(i + 72) * 36);
      const y = zone === 0 ? 26 + hash(i + 73) * 12 : zone === 1 ? noseY - 22 + hash(i + 74) * 16 : 96 + hash(i + 75) * 16;
      if (!skinAt(x, y)) continue;
      blend(x, y, [255, 252, 246], 0.7);
      blend(x + 1, y, [255, 252, 246], 0.45);
    }
    for (const [sx, sy, len] of [
      [cx - 66, 40, 6],
      [cx + 104, 70, 9],
      [cx - 116, 124, 6],
      [cx + 58, 112, 5],
    ] as const) {
      for (let k = 0; k < len; k += 1) {
        const w = k >= len - 2 ? 2 : 1;
        for (let j = 0; j < w; j += 1) put(sx + j, sy + k, k === len - 1 ? [120, 140, 170] : j === 0 ? [255, 255, 255] : [206, 226, 244]);
      }
    }
  }

  // 7) Strands across the face (clumped and lank when greasy)
  for (let i = 0; i < (look.crop ? 0 : m.mess); i += 1) {
    let x0 = cx - 96 + hash(i + 1) * 192;
    if (Math.abs(Math.abs(x0 - cx) - eyeDX) < 10) x0 += 14;
    if (m.furrow && Math.abs(x0 - cx) < 22) x0 += x0 < cx ? -24 : 24; // keep the knot between the brows in view
    const y0 = hairline(x0) - 3;
    const len = 20 + hash(i + 9) * (m.greasy ? 80 : 50);
    const bend = (hash(i + 4) - 0.5) * 2;
    const freq = 7 + hash(i + 7) * 9;
    const width = m.greasy && i % 3 === 0 ? 3 : m.greasy || i % 2 === 0 ? 2 : 1;
    for (let t = 0; t < len; t += 1) {
      const x = x0 + Math.sin(t / freq) * 5 * bend + t * bend * 0.4;
      const y = y0 + t;
      for (let w = 0; w < width; w += 1) put(x + w, y, width === 1 ? hairDark : w === 0 ? hair : w === width - 1 ? hairDeep : hairDark);
      if (t > len - 4 && t % 2) put(x, y, hair);
    }
  }

  // 8) Light pass: tint, coloured key light, vignette
  const [tr, tg, tb] = m.tint;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      let [r, g, b] = buf[y * W + x];
      r *= tr;
      g *= tg;
      b *= tb;
      const k =
        m.glow.from === 'below' ? Math.max(0, (y - 50) / 112) ** 1.3 * m.glow.amount : Math.max(0, 1 - x / 170) * m.glow.amount;
      r = r * (1 - k) + ((r * m.glow.color[0]) / 255) * k + m.glow.color[0] * k * 0.14;
      g = g * (1 - k) + ((g * m.glow.color[1]) / 255) * k + m.glow.color[1] * k * 0.14;
      b = b * (1 - k) + ((b * m.glow.color[2]) / 255) * k + m.glow.color[2] * k * 0.14;
      const vx = (x - W / 2) / (W / 2);
      const vy = (y - H / 2) / (H / 2);
      const v = Math.max(0, Math.hypot(vx * 0.85, vy * 1.05) - 0.62) * m.vignette;
      if (bayer(x, y) < v) {
        r *= 0.7;
        g *= 0.7;
        b *= 0.76;
      }
      if (bayer(x, y) < v - 0.5) {
        r *= 0.7;
        g *= 0.7;
        b *= 0.74;
      }
      const i = (y * W + x) * 4;
      img.data[i] = Math.min(255, r);
      img.data[i + 1] = Math.min(255, g);
      img.data[i + 2] = Math.min(255, b);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
