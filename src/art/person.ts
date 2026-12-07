import type { Dir, Kind, Look, Mood } from './characters';

/**
 * Character painter. Chibi proportions: a big rounded head over a small body, three tones
 * per material, hair that casts a shadow on the face, and limbs that separate from the torso.
 * Frames are 24x40 with the feet on row 35.
 */

type Ctx = CanvasRenderingContext2D;
type Face = Mood | 'happy';

/** Scales a hex colour (k<1 darkens, shadows lean blue; k>1 lightens, lights lean warm). */
export function tone(hex: string, k: number): string {
  const v = parseInt(hex.slice(1), 16);
  const cl = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const r = cl(((v >> 16) & 255) * k + (k > 1 ? 6 : 0));
  const g = cl(((v >> 8) & 255) * k);
  const b = cl((v & 255) * (k < 1 ? k + (1 - k) * 0.3 : k) + (k < 1 ? 4 : 0));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

interface Pal {
  hair: string;
  hairL: string;
  hairD: string;
  skin: string;
  skinS: string;
  skinL: string;
  shirt: string;
  shirtD: string;
  shirtL: string;
  pants: string;
  pantsD: string;
  pantsL: string;
  shoes: string;
  shoeD: string;
  shoeL: string;
  eye: string;
  blush: string;
}

function palette(look: Look): Pal {
  return {
    hair: look.hair,
    hairL: look.hairLight,
    hairD: look.hairDark ?? tone(look.hair, 0.7),
    skin: look.skin,
    skinS: look.skinShadow,
    skinL: tone(look.skin, 1.06),
    shirt: look.shirt,
    shirtD: look.shirtDark,
    shirtL: look.shirtLight ?? tone(look.shirt, 1.2),
    pants: look.pants,
    pantsD: look.pantsDark ?? tone(look.pants, 0.7),
    pantsL: look.pantsLight ?? tone(look.pants, 1.3),
    shoes: look.shoes,
    shoeD: look.shoeDark ?? tone(look.shoes, 0.6),
    shoeL: look.shoeLight ?? tone(look.shoes, 1.5),
    eye: '#2a1a1c',
    blush: look.blush ?? '#f2a49b',
  };
}

export function paintPerson(ctx: Ctx, look: Look, dir: Dir, kind: Kind, frame: number, mood: Mood): void {
  const p = palette(look);
  const walk = kind === 'walk';
  const bob = walk && (frame === 1 || frame === 3) ? -1 : 0;
  const breath = kind === 'idle' && frame === 1 ? 1 : 0;
  const slouch = mood === 'spent' ? 2 : mood === 'tired' ? 1 : 0;
  const u = bob + breath + slouch; // upper-body offset; the feet stay planted
  const face: Face = kind === 'react' ? (mood === 'spent' ? 'tired' : 'happy') : mood;

  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    if (w <= 0 || h <= 0) return;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const A: Art = { rect, p, look };

  if (kind === 'study') {
    study(A, frame, face, slouch);
    return;
  }
  if (dir === 'side') {
    side(A, u, walk ? frame : -1, face);
    return;
  }
  if (dir === 'up') {
    back(A, u, walk ? frame : -1);
    return;
  }
  front(A, u, walk ? frame : -1, face, kind, frame);
}

interface Art {
  rect: (x: number, y: number, w: number, h: number, color: string) => void;
  p: Pal;
  look: Look;
}

/* ------------------------------------------------------------------ legs */

function legsFront({ rect, p, look }: Art, step: number, flip = false): void {
  const liftL = step === (flip ? 3 : 1) ? 2 : 0;
  const liftR = step === (flip ? 1 : 3) ? 2 : 0;
  rect(7, 26, 10, 2, p.pants);
  rect(7, 26, 10, 1, p.pantsD);
  rect(11, 27, 2, 1, p.pantsD);
  if (look.pantsCut === 'wide') {
    // Wide legs: roomy from the hip, flaring out over the shoes, frayed at the hem
    rect(6, 26, 12, 2, p.pants);
    rect(6, 26, 12, 1, p.pantsD);
    rect(11, 27, 2, 1, p.pantsD);
    const wide = (x: number, lift: number, out: number) => {
      // x: the leg's inner-left column; legs are 5 wide, 6 at the hem
      const fx = out < 0 ? x - 1 : x;
      const sy = 33 - lift;
      // sneaker peeking out under the hem: white toe cap, pale sole
      rect(x, sy + 1, 5, 2, p.shoes);
      rect(x + 1, sy + 1, 3, 1, p.shoeL);
      rect(x, sy + 2, 5, 1, p.shoeD);
      rect(x, 28, 5, 2, p.pants);
      rect(fx, 30, 6, sy - 29, p.pants);
      rect(out < 0 ? x + 1 : x + 1, 28, 1, sy - 28, p.pantsL); // crease catching the light
      rect(out < 0 ? x + 4 : x + 5, out < 0 ? 28 : 30, 1, out < 0 ? sy - 27 : sy - 29, p.pantsD); // far edge in shadow
      if (out > 0) rect(x + 4, 28, 1, 2, p.pantsD);
      // frayed hem: light threads hanging over the shoe
      for (let i = 0; i < 6; i += 1) if ((i + fx) % 2 === 1) rect(fx + i, sy, 1, 1, p.pantsL);
    };
    wide(6, liftL, -1);
    wide(13, liftR, 1);
    return;
  }
  const leg = (x: number, lift: number, out: number) => {
    rect(x, 28, 4, 5 - lift, p.pants);
    rect(x + 3, 28, 1, 5 - lift, p.pantsD);
    rect(x + 1, 28, 1, 3 - lift, p.pantsL);
    const sx = out < 0 ? x - 1 : x;
    const sy = 33 - lift;
    rect(sx, sy, 5, 3, p.shoes);
    rect(sx + 1, sy, 3, 1, p.shoeL);
    rect(sx, sy + 2, 5, 1, p.shoeD);
  };
  leg(7, liftL, -1);
  leg(13, liftR, 1);
}

/* ----------------------------------------------------------------- front */

function front(A: Art, u: number, step: number, face: Face, kind: Kind, frame: number): void {
  const { rect, p, look } = A;
  const top = 16 + u;
  const long = look.hairStyle === 'long';
  const t = 2 + u;

  // Long hair falls behind the shoulders (from the front, the shoulders hide most of the extra length)
  if (long) {
    const L = Math.ceil((look.hairLength ?? 0) * 0.6);
    rect(2, t + 4, 3, 15 + L, p.hair);
    rect(19, t + 4, 3, 15 + L, p.hair);
    rect(3, t + 19 + L, 2, 1, p.hair);
    rect(19, t + 19 + L, 2, 1, p.hair);
    rect(2, t + 6, 1, 10 + L, p.hairL);
    rect(21, t + 5, 1, 13 + L, p.hairD);
    rect(4, t + 12, 1, 7 + L, p.hairD);
  }

  legsFront(A, step);

  // Torso with rounded shoulders
  rect(6, top, 12, 1, p.shirt);
  rect(7, top + 1, 10, 25 - top, p.shirt);
  rect(6, top, 4, 1, p.shirtL);
  rect(7, top + 1, 2, 2, p.shirtL);
  rect(9, top, 6, 1, p.shirtD); // shadow under the chin
  rect(15, top + 2, 2, 24 - top, p.shirtD);
  rect(7, 24, 10, 2, p.shirtD);
  rect(10, top + 5, 1, 3, p.shirtD);
  rect(13, top + 4, 1, 2, p.shirtD);

  if (look.collar) {
    rect(10, top, 4, 1, look.collar);
    rect(11, top + 1, 2, 1, look.collar);
    rect(10, top + 1, 1, 1, tone(look.collar, 0.8));
    rect(13, top + 1, 1, 1, tone(look.collar, 0.8));
  }
  if (look.pack) {
    rect(7, top, 2, 8, look.pack);
    rect(15, top, 2, 8, look.packDark ?? look.pack);
  }
  if (look.apron) {
    rect(8, top + 3, 8, 24 - top, '#fbf4e4');
    rect(8, top + 3, 8, 1, '#ffffff');
    rect(14, top + 4, 2, 23 - top, '#d9cdb6');
    rect(8, 26, 8, 1, '#d9cdb6');
    rect(9, top, 1, 3, '#fbf4e4');
    rect(14, top, 1, 3, '#d9cdb6');
    rect(10, top + 6, 4, 1, '#c9b998');
    rect(10, top + 7, 4, 2, '#efe5d0');
  }
  if (look.flourish) {
    const c = p.shirtL;
    rect(11, top + 3, 1, 1, c);
    rect(12, top + 4, 1, 1, c);
    rect(11, top + 5, 1, 1, c);
    rect(10, top + 6, 1, 1, c);
  }
  neckline(A, top);

  // Arms
  const waving = (look.wave && frame % 2 === 1) || kind === 'react';
  const swingL = step === 1 ? 1 : step === 3 ? -1 : 0;
  const short = look.sleeves === 'short';
  const arm = (x: number, dy: number, lit: boolean) => {
    const y = top + 1 + dy;
    if (short) {
      // Short sleeve over a bare forearm
      rect(x, y, 2, 3, lit ? p.shirt : p.shirtD);
      if (lit) rect(x, y, 1, 2, p.shirtL);
      else rect(x, y + 1, 1, 2, tone(p.shirtD, 0.82));
      rect(x, y + 3, 2, 6, lit ? p.skin : p.skinS);
      rect(lit ? x + 1 : x, y + 3, 1, 5, lit ? p.skinS : tone(p.skinS, 0.92));
      rect(x, y + 3, 2, 1, lit ? p.skinS : tone(p.skinS, 0.88)); // sleeve shadow
      rect(x, y + 8, 2, 1, p.skinS);
      return;
    }
    rect(x, y, 2, 7, lit ? p.shirt : p.shirtD);
    rect(lit ? x + 1 : x, y + 1, 1, 6, lit ? p.shirtD : tone(p.shirtD, 0.82));
    if (lit) rect(x, y, 1, 2, p.shirtL);
    rect(x, y + 7, 2, 2, p.skin);
    rect(x, y + 8, 2, 1, p.skinS);
  };
  arm(5, swingL, true);
  if (waving) {
    const up = kind === 'react' && frame === 1 ? 2 : 0;
    rect(17, top - 1 - up, 2, 3 + up, p.shirtD);
    rect(18, top - 5 - up, 2, 5, short ? p.skin : p.shirt);
    rect(19, top - 4 - up, 1, 4, short ? p.skinS : p.shirtD);
    rect(18, top - 8 - up, 3, 3, p.skin);
    rect(18, top - 6 - up, 3, 1, p.skinS);
    rect(20, top - 9 - up, 1, 1, p.skin);
  } else {
    arm(17, -swingL, false);
  }

  headFront(A, 4, t, face);
}

/** V-neck, chain and chest mark on the front of the shirt (no-ops for plain looks). */
function neckline({ rect, p, look }: Art, top: number): void {
  if (look.vneck) {
    rect(9, top, 6, 1, p.skin);
    rect(10, top + 1, 4, 1, p.skin);
    rect(11, top + 2, 2, 1, p.skin);
    rect(13, top + 1, 1, 1, p.skinS);
    rect(14, top, 1, 1, p.skinS);
    rect(12, top + 2, 1, 1, p.skinS);
    rect(11, top + 3, 2, 1, p.shirtD); // fold at the point of the V
  }
  if (look.necklace) {
    // the chain dips into the V and catches the light at the pendant
    rect(10, top, 1, 1, tone(look.necklace, 0.82));
    rect(11, top + 1, 1, 1, tone(look.necklace, 0.9));
    rect(12, top + 2, 1, 1, look.necklace);
  }
  if (look.chestMark) {
    rect(8, top + 3, 1, 1, look.chestMark);
    rect(9, top + 4, 1, 1, tone(look.chestMark, 0.8));
  }
}

function hairCap({ rect, p, look }: Art, x: number, t: number, w: number): void {
  // Rounded skull
  rect(x + 3, t, w - 6, 1, p.hair);
  rect(x + 1, t + 1, w - 2, 1, p.hair);
  rect(x, t + 2, w, 7, p.hair);
  if (look.hairStyle === 'bun') {
    const bx = x + Math.floor(w / 2) - 3;
    rect(bx + 1, t - 2, 4, 1, p.hair);
    rect(bx, t - 1, 6, 2, p.hair);
    rect(bx + 1, t - 2, 2, 1, p.hairL);
    rect(bx + 4, t - 1, 2, 1, p.hairD);
    rect(bx, t + 1, 6, 1, p.hairD);
  }
  if (look.hairStyle === 'curly') {
    rect(x + 1, t, w - 2, 1, p.hair);
    rect(x + 3, t - 1, 3, 1, p.hair);
    rect(x + w - 7, t - 1, 4, 1, p.hair);
    rect(x - 1, t + 3, 1, 2, p.hair);
    rect(x - 1, t + 6, 1, 2, p.hair);
    rect(x + w, t + 2, 1, 2, p.hair);
    rect(x + w, t + 5, 1, 3, p.hair);
  }
}

function hairShine({ rect, p, look }: Art, x: number, t: number, w: number): void {
  // Highlight arc on the lit side, dark mass on the far side
  rect(x + 3, t + 1, Math.floor(w / 2) - 1, 1, p.hairL);
  rect(x + 2, t + 2, 2, 1, p.hairL);
  rect(x + 1, t + 3, 1, 2, p.hairL);
  rect(x + 4, t, 3, 1, tone(p.hairL, 1.12));
  rect(x + w - 2, t + 2, 2, 6, p.hairD);
  rect(x + w - 3, t + 1, 2, 1, p.hairD);
  if (look.hairStyle === 'curly') {
    for (let i = 0; i < 9; i += 1) {
      const cx = x + 1 + ((i * 5) % (w - 3));
      const cy = t + 1 + ((i * 3) % 4);
      rect(cx, cy, 1, 1, i % 2 ? p.hairL : p.hairD);
      rect(cx + 1, cy + 1, 1, 1, i % 2 ? p.hairD : p.hairL);
    }
  }
}

function headFront(A: Art, x: number, t: number, face: Face): void {
  const { rect, p, look } = A;
  const style = look.hairStyle ?? 'short';
  const long = style === 'long';
  hairCap(A, x, t, 16);

  // Face: round cheeks tapering to the chin
  rect(x + 2, t + 5, 12, 4, p.skin);
  rect(x + 1, t + 9, 14, 3, p.skin);
  rect(x + 2, t + 12, 12, 1, p.skin);
  rect(x + 4, t + 13, 8, 1, p.skinS);
  rect(x + 13, t + 9, 2, 3, p.skinS);
  rect(x + 12, t + 12, 2, 1, p.skinS);
  rect(x + 2, t + 9, 1, 2, p.skinL);
  // Ears peek out for short styles
  if (!long) {
    rect(x, t + 9, 1, 2, p.skinS);
    rect(x + 15, t + 9, 1, 2, p.skinS);
  }

  // Fringe per style, then its cast shadow on the forehead
  const fr = (dx: number, dy: number, w: number, h = 1) => rect(x + dx, t + dy, w, h, p.hair);
  if (style === 'swoop') {
    fr(2, 5, 9);
    fr(2, 6, 6);
    fr(2, 7, 3);
    rect(x + 11, t + 5, 3, 1, p.skinS);
    rect(x + 8, t + 6, 3, 1, p.skinS);
    rect(x + 5, t + 7, 2, 1, p.skinS);
    rect(x + 3, t + 5, 6, 1, p.hairL);
  } else if (long && look.tucked) {
    // Side part: a short fall on the left, a longer sweep across to the right
    fr(2, 5, 3);
    fr(8, 5, 6);
    fr(2, 6, 1);
    fr(10, 6, 4);
    fr(12, 7, 1);
    rect(x, t + 9, 2, 5, p.hair);
    rect(x + 14, t + 9, 2, 5, p.hair);
    rect(x + 2, t + 7, 1, 6, p.hair);
    rect(x + 13, t + 7, 1, 6, p.hair);
    rect(x + 5, t + 5, 3, 1, p.skinS);
    rect(x + 3, t + 6, 2, 1, p.skinS);
    rect(x + 8, t + 6, 2, 1, p.skinS);
    rect(x + 11, t + 8, 1, 1, p.skinS);
    rect(x + 6, t, 1, 3, p.hairD); // parting
    rect(x + 9, t + 5, 4, 1, p.hairL); // sheen along the sweep
    rect(x + 14, t + 9, 2, 5, p.hairD);
    // Tucked behind the ears: the ears show against the hair
    rect(x + 1, t + 9, 1, 2, p.skin);
    rect(x + 1, t + 10, 1, 1, p.skinS);
    rect(x + 14, t + 9, 1, 2, p.skinS);
  } else if (long) {
    fr(2, 5, 4);
    fr(10, 5, 4);
    fr(2, 6, 2);
    fr(12, 6, 2);
    rect(x, t + 9, 2, 5, p.hair);
    rect(x + 14, t + 9, 2, 5, p.hair);
    rect(x + 2, t + 7, 1, 6, p.hair);
    rect(x + 13, t + 7, 1, 6, p.hair);
    rect(x + 6, t + 5, 4, 1, p.skinS);
    rect(x + 4, t + 6, 2, 1, p.skinS);
    rect(x + 10, t + 6, 2, 1, p.skinS);
    rect(x + 7, t, 2, 3, p.hairD); // parting
    rect(x + 14, t + 9, 2, 5, p.hairD);
  } else if (style === 'bun') {
    fr(2, 5, 3);
    fr(11, 5, 3);
    fr(2, 6, 1);
    fr(13, 6, 1);
    rect(x + 5, t + 5, 6, 1, p.skinS);
    rect(x + 7, t + 1, 2, 3, p.hairD);
  } else if (style === 'curly') {
    fr(2, 5, 12);
    fr(2, 6, 2);
    fr(6, 6, 2);
    fr(10, 6, 2);
    fr(13, 6, 1);
    rect(x + 4, t + 6, 2, 1, p.skinS);
    rect(x + 8, t + 6, 2, 1, p.skinS);
    rect(x + 12, t + 6, 1, 1, p.skinS);
  } else {
    fr(2, 5, 12);
    fr(2, 6, 3);
    fr(8, 6, 2);
    fr(12, 6, 2);
    rect(x + 5, t + 6, 3, 1, p.skinS);
    rect(x + 10, t + 6, 2, 1, p.skinS);
    rect(x + 6, t + 4, 1, 2, p.hairD);
    rect(x + 11, t + 4, 1, 2, p.hairD);
  }
  hairShine(A, x, t, 16);

  const eyes = [x + 4, x + 10];
  const ey = t + 8;
  if (face === 'spent') {
    for (const ex of eyes) {
      rect(ex, ey + 1, 2, 1, p.eye);
      rect(ex - 1, ey + 2, 3, 1, tone(p.skinS, 0.86));
    }
    rect(x + 7, t + 12, 2, 1, '#9e5854');
  } else if (face === 'tired') {
    for (const ex of eyes) {
      rect(ex, ey, 2, 1, p.skinS);
      rect(ex, ey + 1, 2, 2, p.eye);
      rect(ex, ey + 1, 1, 1, '#ffffff');
      rect(ex, ey + 3, 2, 1, tone(p.skinS, 0.9));
    }
    rect(x + 7, t + 12, 2, 1, '#b56560');
  } else if (face === 'happy') {
    for (const ex of eyes) {
      rect(ex - 1, ey + 1, 1, 1, p.eye);
      rect(ex, ey, 2, 1, p.eye);
      rect(ex + 2, ey + 1, 1, 1, p.eye);
    }
    rect(x + 6, t + 11, 4, 1, '#8a3838');
    rect(x + 7, t + 12, 2, 1, '#e87a70');
    rect(x + 2, t + 10, 2, 1, look.blush ?? '#f29b94');
    rect(x + 12, t + 10, 2, 1, look.blush ?? '#f29b94');
  } else {
    for (const ex of eyes) {
      rect(ex, ey, 2, 3, p.eye);
      rect(ex, ey, 1, 1, '#ffffff');
      rect(ex + 1, ey + 2, 1, 1, '#6a4638');
    }
    rect(x + 7, t + 12, 2, 1, '#c8645a');
    rect(x + 2, t + 11, 2, 1, p.blush);
    rect(x + 12, t + 11, 2, 1, p.blush);
  }
  if (look.lashes && face !== 'spent') {
    // a flick at each outer corner
    const ly = face === 'happy' ? ey : face === 'tired' ? ey + 1 : ey;
    rect(eyes[0] - 1, ly - (face === 'happy' ? 0 : 1), 1, 1, p.eye);
    rect(eyes[1] + 2, ly - (face === 'happy' ? 0 : 1), 1, 1, p.eye);
  }

  if (look.glasses) {
    const g = '#3a2a2a';
    eyes.forEach((ex, i) => {
      rect(ex - 1, ey - 1, 4, 5, g);
      rect(ex, ey, 2, 3, '#e4eeea');
      if (face === 'spent') rect(ex, ey + 1, 2, 1, p.eye);
      else rect(ex + (i === 0 ? 1 : 0), ey + (face === 'tired' ? 1 : 0), 1, face === 'tired' ? 2 : 3, p.eye);
      rect(ex + (i === 0 ? 0 : 1), ey, 1, 1, '#ffffff');
    });
    rect(x + 7, ey, 2, 1, g);
  }
  if (look.shades) {
    eyes.forEach((ex) => {
      rect(ex - 1, ey - 1, 4, 3, '#141018');
      rect(ex, ey, 2, 1, '#2c2638');
    });
    rect(x + 7, ey - 1, 2, 1, '#141018');
    rect(eyes[0], ey - 1, 1, 1, '#ffffff');
  }
  if (look.earrings) {
    rect(x + 1, t + 12, 1, 2, '#e8e2d2');
    rect(x + 14, t + 12, 1, 2, '#e8e2d2');
  }
}

/* ------------------------------------------------------------------ back */

function back(A: Art, u: number, step: number): void {
  const { rect, p, look } = A;
  const top = 16 + u;
  const t = 2 + u;
  const long = look.hairStyle === 'long';

  legsFront(A, step, true);
  rect(6, top, 12, 1, p.shirt);
  rect(7, top + 1, 10, 25 - top, p.shirt);
  rect(6, top, 5, 1, p.shirtL);
  rect(15, top + 2, 2, 24 - top, p.shirtD);
  rect(7, 24, 10, 2, p.shirtD);
  rect(11, top + 3, 1, 6, p.shirtD);
  if (look.apron) {
    rect(7, top + 5, 10, 1, '#fbf4e4');
    rect(11, top + 5, 2, 3, '#fbf4e4');
  }
  const swing = step === 1 ? 1 : step === 3 ? -1 : 0;
  if (look.sleeves === 'short') {
    rect(5, top + 1 - swing, 2, 3, p.shirt);
    rect(6, top + 2 - swing, 1, 2, p.shirtD);
    rect(5, top + 4 - swing, 2, 6, p.skinS);
    rect(5, top + 4 - swing, 1, 5, p.skin);
    rect(17, top + 1 + swing, 2, 3, p.shirtD);
    rect(17, top + 4 + swing, 2, 6, p.skinS);
    rect(18, top + 4 + swing, 1, 6, tone(p.skinS, 0.9));
  } else {
    rect(5, top + 1 - swing, 2, 7, p.shirt);
    rect(6, top + 2 - swing, 1, 6, p.shirtD);
    rect(5, top + 8 - swing, 2, 2, p.skinS);
    rect(17, top + 1 + swing, 2, 7, p.shirtD);
    rect(17, top + 8 + swing, 2, 2, p.skinS);
  }
  if (look.pack) {
    rect(7, top + 1, 10, 9, look.pack);
    rect(8, top + 1, 8, 1, tone(look.pack, 1.25));
    rect(7, top + 6, 10, 4, look.packDark ?? look.pack);
    rect(9, top + 5, 6, 3, tone(look.pack, 1.15));
    rect(11, top + 6, 2, 1, '#ffd166');
  }

  // Head from behind: all hair, neck showing under short cuts
  hairCap(A, 4, t, 16);
  rect(5, t + 9, 14, 3, p.hair);
  rect(6, t + 12, 12, 1, p.hair);
  const L = look.hairLength ?? 0;
  if (long && L > 0) {
    // Very long and straight: tapers in past the neck so the sleeves show, ends at the waist
    rect(4, t + 9, 16, 4, p.hair);
    rect(5, t + 13, 14, 1, p.hair);
    rect(7, t + 14, 10, 3 + L, p.hair);
    rect(7, t + 17 + L, 3, 1, p.hair);
    rect(11, t + 17 + L, 2, 1, p.hair);
    rect(14, t + 17 + L, 3, 1, p.hair);
    rect(9, t + 5, 1, 12 + L, p.hairD);
    rect(13, t + 4, 1, 13 + L, p.hairD);
    rect(18, t + 8, 2, 5, p.hairD);
    rect(16, t + 13, 1, 4 + L, p.hairD);
    rect(5, t + 8, 1, 5, p.hairL);
    rect(7, t + 14, 1, 2 + L, p.hairL);
  } else if (long) {
    rect(4, t + 9, 16, 8, p.hair);
    rect(5, t + 17, 14, 1, p.hair);
    rect(6, t + 18, 4, 1, p.hair);
    rect(11, t + 18, 3, 1, p.hair);
    rect(15, t + 18, 3, 1, p.hair);
    rect(8, t + 5, 1, 13, p.hairD);
    rect(13, t + 4, 1, 14, p.hairD);
    rect(18, t + 8, 2, 9, p.hairD);
    rect(5, t + 8, 1, 8, p.hairL);
  } else {
    rect(8, t + 13, 8, 1, p.skinS);
    rect(7, t + 4, 1, 8, p.hairD);
    rect(12, t + 3, 1, 9, p.hairD);
    rect(6, t + 11, 12, 1, p.hairD);
    rect(17, t + 8, 2, 4, p.hairD);
  }
  hairShine(A, 4, t, 16);
}

/* ------------------------------------------------------------------ side */

function side(A: Art, u: number, step: number, face: Face): void {
  const { rect, p, look } = A;
  const top = 16 + u;
  const t = 2 + u;
  const x = 5;
  const long = look.hairStyle === 'long';

  if (long) {
    const L = look.hairLength ?? 0;
    rect(x - 2, t + 4, 6, 14 + L, p.hair);
    rect(x - 1, t + 18 + L, 4, 1, p.hair);
    rect(x - 2, t + 6, 1, 9 + L, p.hairL);
    rect(x + 2, t + 10, 1, 8 + L, p.hairD);
  }
  if (look.pack) {
    rect(4, top + 1, 5, 9, look.pack);
    rect(4, top + 1, 5, 1, tone(look.pack, 1.25));
    rect(4, top + 6, 4, 4, look.packDark ?? look.pack);
  }

  // Legs: near leg in full colour, far leg darker so the stride reads
  const leg = (lx: number, lift: number, far: boolean) => {
    const c = far ? p.pantsD : p.pants;
    if (look.pantsCut === 'wide') {
      const sy = 33 - lift;
      rect(lx, sy + 1, 6, 2, far ? p.shoeD : p.shoes);
      if (!far) rect(lx + 2, sy + 1, 3, 1, p.shoeL);
      rect(lx, sy + 2, 6, 1, p.shoeD);
      rect(lx, 28, 4, 2, c);
      rect(lx - 1, 30, 6, sy - 29, c);
      if (!far) rect(lx + 1, 28, 1, sy - 28, p.pantsL);
      rect(lx + 4, 30, 1, sy - 30, far ? tone(p.pantsD, 0.9) : p.pantsD);
      for (let i = 0; i < 6; i += 1) if (i % 2 === 1) rect(lx - 1 + i, sy, 1, 1, far ? p.pants : p.pantsL);
      return;
    }
    rect(lx, 28, 4, 5 - lift, c);
    if (!far) rect(lx + 1, 28, 1, 3 - lift, p.pantsL);
    rect(lx, 33 - lift, 6, 3, far ? p.shoeD : p.shoes);
    if (!far) rect(lx + 2, 33 - lift, 3, 1, p.shoeL);
    rect(lx, 35 - lift, 6, 1, p.shoeD);
  };
  rect(8, 26, 8, 2, p.pants);
  rect(8, 26, 8, 1, p.pantsD);
  if (step === 1) {
    leg(7, 1, true);
    leg(12, 0, false);
  } else if (step === 3) {
    leg(12, 0, true);
    leg(7, 1, false);
  } else {
    leg(10, 0, true);
    leg(9, 0, false);
  }

  // Torso
  rect(8, top, 8, 26 - top, p.shirt);
  rect(8, top, 3, 1, p.shirtL);
  rect(8, top + 1, 1, 6, p.shirtL);
  rect(8, 24, 8, 2, p.shirtD);
  rect(14, top + 1, 2, 3, p.shirtD);
  if (look.collar) rect(12, top, 3, 1, look.collar);
  if (look.vneck) {
    rect(12, top, 3, 1, p.skin);
    rect(14, top + 1, 1, 1, p.skinS);
    if (look.necklace) rect(13, top + 1, 1, 1, look.necklace);
  }
  if (look.apron) {
    rect(12, top + 3, 4, 24 - top, '#fbf4e4');
    rect(12, 26, 4, 1, '#d9cdb6');
    rect(12, top, 1, 3, '#fbf4e4');
  }
  // Swinging arm
  const s = step === 1 ? -2 : step === 3 ? 2 : 0;
  if (look.sleeves === 'short') {
    rect(11, top + 1, 2, 3, p.shirt);
    rect(12, top + 1, 1, 3, p.shirtD);
    rect(11, top + 4, 2, 1, p.skinS);
    rect(11 + s / 2, top + 5, 2, 3, p.skin);
    rect(12 + s / 2, top + 5, 1, 3, p.skinS);
  } else {
    rect(11, top + 1, 2, 4, p.shirtD);
    rect(11 + s / 2, top + 5, 2, 3, p.shirtD);
    rect(11 + s / 2, top + 5, 1, 3, tone(p.shirtD, 0.84));
  }
  rect(11 + s, top + 8, 2, 2, p.skin);
  rect(11 + s, top + 9, 2, 1, p.skinS);

  // Head in profile, facing right
  const w = 14;
  hairCap(A, x, t, w);
  rect(x + 1, t + 9, 6, 2, p.hair);
  // face
  rect(x + 6, t + 5, 8, 4, p.skin);
  rect(x + 6, t + 9, 7, 3, p.skin);
  rect(x + 13, t + 9, 1, 2, p.skin); // nose
  rect(x + 6, t + 12, 7, 1, p.skin);
  rect(x + 7, t + 13, 5, 1, p.skinS);
  rect(x + 3, t + 11, 3, 2, p.skinS); // neck under the hairline
  rect(x + 6, t + 9, 1, 2, p.skinS); // ear
  rect(x + 6, t + 12, 3, 1, p.skinS);
  if (long) {
    rect(x, t + 9, 6, 5, p.hair);
    rect(x + 6, t + 5, 1, 8, p.hair);
    rect(x + 4, t + 9, 2, 5, p.hairD);
  }
  // fringe
  rect(x + 6, t + 5, 6, 1, p.hair);
  rect(x + 6, t + 6, 3, 1, p.hair);
  rect(x + 6, t + 7, 1, 2, p.hair);
  rect(x + 9, t + 6, 4, 1, p.skinS);
  hairShine(A, x, t, w);
  rect(x + w - 2, t + 2, 2, 3, p.hair);

  const ex = x + 10;
  const ey = t + 8;
  if (face === 'spent') {
    rect(ex, ey + 1, 2, 1, p.eye);
    rect(ex - 1, ey + 2, 3, 1, tone(p.skinS, 0.86));
    rect(x + 11, t + 12, 2, 1, '#9e5854');
  } else if (face === 'tired') {
    rect(ex, ey, 2, 1, p.skinS);
    rect(ex, ey + 1, 2, 2, p.eye);
    rect(ex + 1, ey + 1, 1, 1, '#ffffff');
    rect(x + 11, t + 12, 2, 1, '#b56560');
  } else if (face === 'happy') {
    rect(ex - 1, ey + 1, 1, 1, p.eye);
    rect(ex, ey, 2, 1, p.eye);
    rect(ex + 2, ey + 1, 1, 1, p.eye);
    rect(x + 10, t + 12, 3, 1, '#c85a53');
    rect(x + 8, t + 10, 2, 1, look.blush ?? '#f29b94');
  } else {
    rect(ex, ey, 2, 3, p.eye);
    rect(ex + 1, ey, 1, 1, '#ffffff');
    if (look.lashes) rect(ex + 2, ey - 1, 1, 1, p.eye);
    rect(x + 11, t + 12, 2, 1, '#c8645a');
    rect(x + 8, t + 11, 2, 1, p.blush);
  }
  if (look.glasses) {
    const g = '#3a2a2a';
    rect(ex - 1, ey - 1, 4, 5, g);
    rect(ex, ey, 2, 3, '#e4eeea');
    rect(ex + 1, ey, 1, 3, p.eye);
    rect(x + 6, ey, 3, 1, g);
  }
  if (look.earrings) rect(x + 6, t + 11, 1, 2, '#e8e2d2');
}

/* ----------------------------------------------------------------- study */

function study(A: Art, frame: number, face: Face, slouch: number): void {
  const { rect, p, look } = A;
  const t = 3 + slouch;
  const top = 17 + slouch;
  if (look.hairStyle === 'long') {
    const L = look.hairLength ?? 0;
    rect(2, t + 4, 3, 14 + L, p.hair);
    rect(19, t + 4, 3, 14 + L, p.hair);
    rect(21, t + 5, 1, 12 + L, p.hairD);
  }
  // seated legs and shoes
  rect(6, 28, 12, 4, p.pants);
  rect(6, 28, 12, 1, p.pantsD);
  rect(11, 29, 2, 3, p.pantsD);
  rect(5, 32, 5, 3, p.shoes);
  rect(14, 32, 5, 3, p.shoes);
  rect(6, 32, 3, 1, p.shoeL);
  rect(15, 32, 3, 1, p.shoeL);
  rect(5, 34, 5, 1, p.shoeD);
  rect(14, 34, 5, 1, p.shoeD);
  // torso leaning in
  rect(6, top, 12, 1, p.shirt);
  rect(7, top + 1, 10, 9, p.shirt);
  rect(6, top, 4, 1, p.shirtL);
  rect(9, top, 6, 1, p.shirtD);
  rect(15, top + 2, 2, 8, p.shirtD);
  neckline(A, top);
  // arms reaching to the book
  if (look.sleeves === 'short') {
    rect(5, top + 1, 2, 3, p.shirt);
    rect(6, top + 2, 1, 2, p.shirtD);
    rect(5, top + 4, 2, 3, p.skin);
    rect(6, top + 4, 1, 3, p.skinS);
    rect(17, top + 1, 2, 3, p.shirtD);
    rect(17, top + 4, 2, 3, p.skinS);
  } else {
    rect(5, top + 1, 2, 6, p.shirt);
    rect(6, top + 2, 1, 5, p.shirtD);
    rect(17, top + 1, 2, 6, p.shirtD);
  }
  // open book
  rect(4, 23, 16, 6, '#3a2a1e');
  rect(5, 23, 7, 5, '#fff9eb');
  rect(12, 23, 7, 5, '#f3ead6');
  rect(11, 23, 2, 5, '#cbbda2');
  rect(6, 25, 4, 1, '#b9ab94');
  rect(6, 26, 3, 1, '#b9ab94');
  rect(14, 25, 4, 1, '#b9ab94');
  // hands and a moving pen
  const penX = frame % 2 === 0 ? 7 : 14;
  rect(5, 24, 2, 2, p.skin);
  rect(penX, 22, 2, 2, p.skin);
  rect(penX, 23, 2, 1, p.skinS);
  rect(penX + 1, 19, 1, 3, '#f2c14e');
  rect(penX + 1, 22, 1, 1, '#3a2a1e');
  headFront(A, 4, t, face);
}

/* ------------------------------------------------------------------ bust */

/** Head-and-shoulders portrait drawn at native size on a 34x34 area (not an upscaled sprite). */
export function paintBust(ctx: Ctx, look: Look, mood: Mood): void {
  const p = palette(look);
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    if (w <= 0 || h <= 0) return;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const style = look.hairStyle ?? 'short';
  const long = style === 'long';
  const d = mood === 'spent' ? 2 : mood === 'tired' ? 1 : 0;
  const y0 = 4 + d;

  // hair behind the shoulders
  if (long) {
    rect(2, y0 + 5, 5, 34, p.hair);
    rect(27, y0 + 5, 5, 34, p.hair);
    rect(2, y0 + 8, 1, 20, p.hairL);
    rect(30, y0 + 6, 2, 30, p.hairD);
    rect(5, y0 + 18, 2, 14, p.hairD);
  }

  // shoulders
  const sy = 27 + d;
  rect(9, sy, 16, 1, p.shirt);
  rect(6, sy + 1, 22, 1, p.shirt);
  rect(4, sy + 2, 26, 12, p.shirt);
  rect(6, sy + 1, 6, 1, p.shirtL);
  rect(4, sy + 2, 4, 2, p.shirtL);
  rect(24, sy + 3, 6, 11, p.shirtD);
  rect(8, sy + 6, 1, 6, p.shirtD);
  rect(25, sy + 6, 1, 6, tone(p.shirtD, 0.84));
  // neck
  rect(13, sy - 2, 8, 3, p.skinS);
  rect(13, sy, 8, 1, tone(p.skinS, 0.88));
  if (look.collar) {
    rect(11, sy, 12, 2, look.collar);
    rect(13, sy + 2, 8, 1, look.collar);
    rect(15, sy + 1, 4, 2, p.skinS);
    rect(11, sy + 1, 2, 1, tone(look.collar, 0.8));
    rect(21, sy + 1, 2, 1, tone(look.collar, 0.8));
  } else if (look.vneck) {
    // V-neck: skin narrowing to a point mid-chest, shaded on the far side
    for (let i = 0; i < 6; i += 1) rect(12 + i, sy + i, 10 - 2 * i, 1, i === 0 ? tone(p.skinS, 0.94) : p.skin);
    for (let i = 1; i < 6; i += 1) rect(21 - i, sy + i, 1, 1, p.skinS);
    for (let i = 0; i < 6; i += 1) {
      rect(11 + i, sy + i, 1, 1, p.shirtD);
      rect(22 - i, sy + i, 1, 1, tone(p.shirtD, 0.84));
    }
    rect(16, sy + 6, 2, 1, p.shirtD);
    if (look.necklace) {
      const n = look.necklace;
      const nd = tone(n, 0.8);
      rect(13, sy + 1, 1, 1, n);
      rect(14, sy + 2, 1, 1, n);
      rect(15, sy + 3, 1, 1, n);
      rect(20, sy + 1, 1, 1, nd);
      rect(19, sy + 2, 1, 1, nd);
      rect(18, sy + 3, 1, 1, nd);
      rect(16, sy + 4, 2, 1, n);
      // little cross pendant
      rect(16, sy + 5, 1, 3, n);
      rect(15, sy + 6, 3, 1, n);
      rect(16, sy + 5, 1, 1, '#ffffff');
    }
  } else {
    rect(12, sy, 10, 1, p.shirtD);
    rect(14, sy + 1, 6, 1, p.shirtD);
  }
  if (look.chestMark) {
    // tiny "s.d." scribble
    rect(8, sy + 6, 1, 1, look.chestMark);
    rect(9, sy + 7, 1, 1, tone(look.chestMark, 0.8));
    rect(11, sy + 5, 1, 2, look.chestMark);
    rect(10, sy + 6, 1, 1, tone(look.chestMark, 0.8));
  }
  if (look.apron) {
    rect(10, sy + 4, 14, 10, '#fbf4e4');
    rect(10, sy + 4, 14, 1, '#ffffff');
    rect(21, sy + 5, 3, 9, '#d9cdb6');
    rect(11, sy, 2, 4, '#fbf4e4');
    rect(21, sy, 2, 4, '#d9cdb6');
  }
  if (look.flourish) {
    rect(17, sy + 4, 1, 1, p.shirtL);
    rect(18, sy + 5, 1, 1, p.shirtL);
    rect(17, sy + 6, 1, 1, p.shirtL);
  }

  // skull + hair cap
  rect(9, y0, 16, 1, p.hair);
  rect(7, y0 + 1, 20, 1, p.hair);
  rect(6, y0 + 2, 22, 1, p.hair);
  rect(5, y0 + 3, 24, 11, p.hair);
  if (style === 'bun') {
    rect(13, y0 - 3, 8, 1, p.hair);
    rect(12, y0 - 2, 10, 3, p.hair);
    rect(13, y0 - 3, 4, 1, p.hairL);
    rect(13, y0 - 2, 2, 1, p.hairL);
    rect(19, y0 - 2, 3, 2, p.hairD);
    rect(12, y0, 10, 1, p.hairD);
  }
  if (style === 'curly') {
    rect(7, y0, 20, 1, p.hair);
    rect(10, y0 - 1, 5, 1, p.hair);
    rect(18, y0 - 1, 6, 1, p.hair);
    for (const [bx, by] of [[4, 5], [4, 9], [29, 4], [29, 8], [4, 12], [29, 12]]) rect(bx, y0 + by, 1, 3, p.hair);
  }

  // face
  rect(7, y0 + 8, 20, 6, p.skin);
  rect(6, y0 + 14, 22, 4, p.skin);
  rect(7, y0 + 18, 20, 1, p.skin);
  rect(8, y0 + 19, 18, 1, p.skin);
  rect(10, y0 + 20, 14, 1, p.skin);
  rect(12, y0 + 21, 10, 1, p.skinS);
  rect(24, y0 + 12, 3, 6, p.skinS);
  rect(22, y0 + 18, 4, 2, p.skinS);
  rect(20, y0 + 20, 4, 1, p.skinS);
  rect(7, y0 + 13, 2, 4, p.skinL);
  if (!long) {
    rect(4, y0 + 13, 2, 4, p.skin);
    rect(4, y0 + 15, 1, 2, p.skinS);
    rect(28, y0 + 13, 2, 4, p.skinS);
    rect(5, y0 + 14, 1, 2, p.skinS);
  }

  // fringe and its shadow
  const fr = (x: number, y: number, w: number, h = 1, c = p.hair) => rect(x, y0 + y, w, h, c);
  if (style === 'swoop') {
    fr(7, 8, 15, 1);
    fr(7, 9, 11, 1);
    fr(7, 10, 7, 1);
    fr(7, 11, 3, 1);
    fr(22, 8, 5, 1, p.skinS);
    fr(18, 9, 4, 1, p.skinS);
    fr(14, 10, 4, 1, p.skinS);
    fr(10, 11, 3, 1, p.skinS);
    fr(9, 7, 10, 1, p.hairL);
    fr(8, 9, 5, 1, p.hairL);
  } else if (long && look.tucked) {
    // side part, the longer side sweeping across the forehead; tucked behind the ears
    fr(7, 8, 5, 1);
    fr(14, 8, 13, 1);
    fr(7, 9, 3, 1);
    fr(18, 9, 9, 1);
    fr(24, 10, 3, 1);
    fr(7, 10, 2, 11);
    fr(25, 10, 2, 11);
    fr(5, 13, 2, 9);
    fr(27, 13, 2, 9);
    fr(12, 8, 2, 1, p.skinS);
    fr(10, 9, 2, 1, p.skinS);
    fr(15, 9, 3, 1, p.skinS);
    fr(9, 10, 2, 1, p.skinS);
    fr(19, 10, 5, 1, p.skinS);
    fr(13, 0, 1, 6, p.hairD);
    fr(16, 8, 6, 1, p.hairL);
    fr(25, 12, 2, 9, p.hairD);
    fr(8, 11, 1, 8, p.hairL);
    fr(7, 14, 2, 3, p.skin);
    fr(7, 16, 1, 1, p.skinS);
    fr(8, 14, 1, 1, p.skinS);
    fr(25, 14, 2, 3, p.skinS);
    fr(25, 14, 1, 3, tone(p.skinS, 0.9));
  } else if (long) {
    fr(7, 8, 8, 1);
    fr(19, 8, 8, 1);
    fr(7, 9, 5, 1);
    fr(22, 9, 5, 1);
    fr(7, 10, 2, 11);
    fr(25, 10, 2, 11);
    fr(5, 13, 2, 9);
    fr(27, 13, 2, 9);
    fr(15, 8, 4, 1, p.skinS);
    fr(12, 9, 3, 1, p.skinS);
    fr(19, 9, 3, 1, p.skinS);
    fr(9, 10, 2, 1, p.skinS);
    fr(16, 0, 2, 6, p.hairD);
    fr(25, 12, 2, 9, p.hairD);
    fr(8, 11, 1, 8, p.hairL);
  } else if (style === 'bun') {
    fr(7, 8, 6, 1);
    fr(21, 8, 6, 1);
    fr(7, 9, 3, 1);
    fr(24, 9, 3, 1);
    fr(7, 10, 1, 2);
    fr(26, 10, 1, 2);
    fr(13, 8, 8, 1, p.skinS);
    fr(10, 9, 3, 1, p.skinS);
    fr(16, 2, 2, 5, p.hairD);
  } else if (style === 'curly') {
    fr(7, 8, 20, 1);
    for (const cx of [7, 11, 15, 19, 23]) fr(cx, 9, 3, 1);
    for (const cx of [8, 16, 24]) fr(cx, 10, 2, 1);
    for (const cx of [10, 14, 18, 22]) fr(cx, 9, 1, 1, p.skinS);
    for (let i = 0; i < 16; i += 1) {
      const cx = 6 + ((i * 7) % 21);
      const cy = 1 + ((i * 3) % 7);
      fr(cx, cy, 2, 1, i % 2 ? p.hairL : p.hairD);
      fr(cx + 1, cy + 1, 1, 1, i % 2 ? p.hairD : p.hairL);
    }
  } else {
    fr(7, 8, 20, 1);
    fr(7, 9, 6, 1);
    fr(15, 9, 4, 1);
    fr(22, 9, 5, 1);
    fr(7, 10, 2, 1);
    fr(25, 10, 2, 1);
    fr(13, 9, 2, 1, p.skinS);
    fr(19, 9, 3, 1, p.skinS);
    fr(9, 10, 4, 1, p.skinS);
    fr(13, 5, 1, 4, p.hairD);
    fr(20, 4, 1, 5, p.hairD);
  }
  // shine + far-side mass
  fr(10, 2, 9, 1, p.hairL);
  fr(8, 3, 4, 1, p.hairL);
  fr(7, 4, 2, 2, p.hairL);
  fr(11, 1, 5, 1, tone(p.hairL, 1.14));
  fr(25, 3, 4, 8, p.hairD);
  fr(23, 2, 4, 1, p.hairD);

  // eyes
  const ey = y0 + 13;
  for (const ex of [10, 20]) {
    const brow = look.brows ?? tone(p.hair, 0.8);
    if (mood === 'spent') {
      rect(ex - 1, ey - 3, 5, 1, brow);
      rect(ex, ey + 2, 4, 1, p.eye);
      rect(ex - 1, ey + 1, 1, 1, p.eye);
      rect(ex, ey + 4, 4, 1, tone(p.skinS, 0.84));
    } else {
      rect(ex, ey - 3 + (mood === 'tired' ? 1 : 0), 4, 1, brow);
      rect(ex - 1, ey - 1, 5, 1, p.eye); // lash line
      rect(ex, ey, 4, 4, '#fdf8f0');
      rect(ex + 1, ey, 3, 4, p.eye);
      rect(ex + 1, ey + 2, 3, 2, '#6a4234');
      rect(ex + 2, ey + 1, 1, 2, p.eye);
      rect(ex + 1, ey, 1, 1, '#ffffff');
      rect(ex + 3, ey + 3, 1, 1, '#b98a6a');
      if (mood === 'tired') {
        rect(ex - 1, ey - 1, 5, 2, p.skinS);
        rect(ex - 1, ey + 1, 5, 1, p.eye);
        rect(ex, ey + 5, 4, 1, tone(p.skinS, 0.88));
      }
    }
  }
  // nose, mouth, blush
  rect(16, y0 + 17, 2, 1, p.skinS);
  if (mood === 'spent') rect(15, y0 + 19, 4, 1, '#9e5854');
  else if (mood === 'tired') rect(15, y0 + 19, 3, 1, '#b56560');
  else {
    rect(14, y0 + 19, 6, 1, '#b85850');
    rect(13, y0 + 18, 1, 1, '#b85850');
    rect(20, y0 + 18, 1, 1, '#b85850');
    rect(15, y0 + 20, 4, 1, tone(p.skinS, 0.92));
    rect(8, y0 + 17, 3, 2, p.blush);
    rect(23, y0 + 17, 3, 2, look.blush ? tone(look.blush, 0.94) : '#e8958c');
  }
  if (look.glasses) {
    const g = '#4a3838';
    for (const ex of [9, 19]) {
      rect(ex, ey - 2, 6, 1, g);
      rect(ex, ey + 4, 6, 1, g);
      rect(ex - 1, ey - 1, 1, 5, g);
      rect(ex + 6, ey - 1, 1, 5, g);
      rect(ex + 4, ey - 1, 1, 1, '#ffffff');
    }
    rect(16, ey, 2, 1, g);
  }
  if (look.earrings) {
    rect(6, y0 + 19, 1, 3, '#f0ead8');
    rect(27, y0 + 19, 1, 3, '#d8d0bc');
  }
}
