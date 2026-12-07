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
    blush: look.noBlush ? look.skin : look.blush ?? '#f2a49b',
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

/** A strappy sandal over a bare foot: toe strap, skin, sole. `w` px wide from x, top row sy. */
function sandal({ rect, p }: Art, x: number, sy: number, w: number, far = false): void {
  rect(x, sy, w, 3, far ? p.skinS : p.skin);
  rect(x + w - 1, sy, 1, 1, far ? tone(p.skinS, 0.9) : p.skinS);
  rect(x, sy + 1, w, 1, far ? p.shoeD : p.shoeL); // strap over the toes
  rect(x, sy + 2, w, 1, far ? tone(p.shoeD, 0.85) : p.shoeD); // thin sole
}

/** Bare legs under a dress, front or back view. Legs are 3 px wide, feet 4. */
function legsBare(A: Art, liftL: number, liftR: number, flip: boolean): void {
  const { rect, p } = A;
  const leg = (x: number, lift: number, out: number) => {
    const sy = 33 - lift;
    rect(x, 27, 3, sy - 27, p.skin);
    rect(x + 2, 27, 1, sy - 27, p.skinS);
    if (!flip) rect(x, 30 - lift, 1, 1, tone(p.skin, 1.06)); // knee catching the light
    // ankle strap
    rect(x, sy - 1, 3, 1, out < 0 ? p.shoeL : p.shoes);
    sandal(A, out < 0 ? x - 1 : x, sy, 4);
  };
  leg(8, liftL, -1);
  leg(13, liftR, 1);
}

function legsFront({ rect, p, look }: Art, step: number, flip = false): void {
  const liftL = step === (flip ? 3 : 1) ? 2 : 0;
  const liftR = step === (flip ? 1 : 3) ? 2 : 0;
  if (look.dress) {
    legsBare({ rect, p, look }, liftL, liftR, flip);
    return;
  }
  rect(7, 26, 10, 2, p.pants);
  rect(7, 26, 10, 1, p.pantsD);
  rect(11, 27, 2, 1, p.pantsD);
  if (look.pantsCut === 'wide' || look.pantsCut === 'sweats') {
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
      if (look.pantsCut === 'sweats') {
        // sweatpants: the hem bunches over the shoe in a soft fold
        rect(fx, sy - 2, 6, 1, p.pantsD);
        rect(fx + (out < 0 ? 1 : 0), sy - 1, 5, 1, p.pantsL);
        rect(fx, sy, 6, 1, p.pantsD);
        return;
      }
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
    if (look.wavy) wavesFront(A, t);
  }

  legsFront(A, step);

  if (look.dress) dressFront(A, top, step);
  else if (look.hoodie) hoodieFront(A, top);
  else torsoFront(A, top);

  // Arms
  const waving = (look.wave && frame % 2 === 1) || kind === 'react';
  const swingL = step === 1 ? 1 : step === 3 ? -1 : 0;
  const short = look.sleeves === 'short';
  const puff = look.sleeves === 'puff';
  const arm = (x: number, dy: number, lit: boolean) => {
    const y = top + 1 + dy;
    if (puff) {
      puffArm(A, x, y, lit, lit ? -1 : 1);
      return;
    }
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
    if (look.hoodie) rect(x, y + 6, 2, 1, lit ? p.shirtL : p.shirt); // ribbed cuff bunched at the wrist
    rect(x, y + 7, 2, 2, p.skin);
    rect(x, y + 8, 2, 1, p.skinS);
  };
  // an oversized hoodie hangs the arms a pixel further out
  const wide = look.hoodie ? 1 : 0;
  arm(5 - wide, swingL, true);
  if (waving) {
    const up = kind === 'react' && frame === 1 ? 2 : 0;
    const bare = short || puff;
    const w = wide;
    rect(17 + w, top - 1 - up, 2, 3 + up, puff ? p.skinS : p.shirtD);
    rect(18 + w, top - 5 - up, 2, 5, bare ? p.skin : p.shirt);
    rect(19 + w, top - 4 - up, 1, 4, bare ? p.skinS : p.shirtD);
    if (look.hoodie) rect(18 + w, top - 5 - up, 2, 1, p.shirtL);
    rect(18 + w, top - 8 - up, 3, 3, p.skin);
    rect(18 + w, top - 6 - up, 3, 1, p.skinS);
    rect(20 + w, top - 9 - up, 1, 1, p.skin);
    if (look.bangles) rect(19, top - 5 - up, 1, 1, look.bangles);
    if (puff) {
      // the sleeve stays puffed at the shoulder while the arm goes up
      rect(16, top - 1, 4, 3, p.shirt);
      rect(17, top - 2, 2, 1, p.shirt);
      rect(16, top - 1, 2, 1, p.shirtL);
      rect(18, top + 1, 2, 1, p.shirtD);
    }
  } else {
    arm(17 + wide, -swingL, false);
  }

  headFront(A, 4, t, face);
}

/** Puff sleeve ballooning off the shoulder, a bare arm, a bangle at the wrist. `out` is -1 for the left arm. */
function puffArm({ rect, p, look }: Art, x: number, y: number, lit: boolean, out: number): void {
  // bare arm first so the sleeve's gathered hem overlaps it
  rect(x, y + 2, 2, 7, lit ? p.skin : p.skinS);
  rect(lit ? x + 1 : x, y + 3, 1, 5, lit ? p.skinS : tone(p.skinS, 0.92));
  rect(x, y + 8, 2, 1, lit ? p.skinS : tone(p.skinS, 0.9));
  // the bangle is a single bright pixel on the outer wrist so the arm still reads as one piece
  if (look.bangles) rect(out < 0 ? x : x + 1, y + 6, 1, 1, lit ? look.bangles : tone(look.bangles, 0.84));
  // the puff: 3 wide, bulging one pixel past the arm on the outside
  const px = out < 0 ? x - 1 : x;
  rect(px, y - 1, 3, 4, lit ? p.shirt : p.shirtD);
  rect(px + (out < 0 ? 1 : 0), y - 2, 2, 1, lit ? p.shirt : p.shirtD);
  if (lit) {
    rect(px, y - 1, 1, 2, p.shirtL);
    rect(px + 1, y - 2, 1, 1, p.shirtL);
    rect(px + 1, y + 2, 2, 1, p.shirtD); // gathered hem in shadow
  } else {
    rect(px + 2, y, 1, 3, tone(p.shirtD, 0.9));
    rect(px, y + 2, 3, 1, tone(p.shirtD, 0.9));
  }
}

/** Babydoll dress, front view: square neckline, empire seam, a flared skirt with a ruffled hem. */
function dressFront({ rect, p, look }: Art, top: number, step: number): void {
  // bodice
  rect(7, top, 10, 5, p.shirt);
  rect(7, top + 1, 1, 3, p.shirtL);
  rect(15, top + 1, 2, 4, p.shirtD);
  // square neckline: bare skin from strap to strap
  rect(9, top, 6, 2, p.skin);
  rect(14, top, 1, 2, p.skinS);
  rect(9, top + 1, 1, 1, p.skinS);
  if (look.choker) {
    rect(10, top, 4, 1, look.choker);
    rect(13, top, 1, 1, tone(look.choker, 0.84));
  }
  rect(10, top + 2, 4, 1, p.shirtL); // gathered edge of the neckline
  // armholes: a crease where each puff sleeve is gathered into the bodice
  rect(7, top + 1, 1, 3, p.shirtD);
  rect(16, top + 1, 1, 3, tone(p.shirtD, 0.9));
  // empire seam under the bust
  rect(7, top + 4, 10, 1, p.shirtD);
  rect(8, top + 3, 3, 1, p.shirtL);
  skirt(rect, p, top + 5, top + 12, 7, 10, step, 0);
}

/**
 * A flared skirt from row y0 to the hem at y1. The waist spans x..x+w-1 and widens a pixel on
 * each side every two rows. `kick` pushes the lower skirt sideways (side view, mid-stride).
 */
function skirt(rect: Art['rect'], p: Pal, y0: number, y1: number, x: number, w: number, step: number, kick: number): void {
  const sway = step === 1 ? 1 : step === 3 ? -1 : 0;
  for (let y = y0; y <= y1; y += 1) {
    const i = y - y0;
    const f = Math.floor(i / 2);
    const k = i >= 4 ? kick : 0;
    const x0 = x - f + k;
    const ww = w + 2 * f;
    rect(x0, y, ww, 1, p.shirt);
    rect(x0, y, 1, 1, p.shirtL); // lit flank
    rect(x0 + ww - 2, y, 2, 1, p.shirtD); // far flank in shade
    if (i >= 2) {
      // soft folds fanning out from the waist
      rect(x0 + Math.floor(ww * 0.36) + (i > 5 ? sway : 0), y, 1, 1, p.shirtD);
      rect(x0 + Math.floor(ww * 0.66), y, 1, 1, tone(p.shirt, 0.95));
    }
    if (y === y1) {
      // ruffled hem: alternating light and shadow
      for (let j = 0; j < ww; j += 1) rect(x0 + j, y, 1, 1, (j + x0) % 2 ? p.shirtD : p.shirt);
    }
  }
}

/** Oversized hoodie, front view: boxy, hood bunched round the neck, kangaroo pocket, ribbed hem. */
function hoodieFront({ rect, p, look }: Art, top: number): void {
  rect(6, top, 12, 26 - top, p.shirt);
  rect(6, top, 4, 1, p.shirtL);
  rect(6, top + 1, 1, 5, p.shirtL);
  rect(16, top + 2, 2, 24 - top, p.shirtD);
  // hood bunched round the neck: a thick roll that rises beside the jaw
  rect(6, top - 1, 3, 1, p.shirtL);
  rect(15, top - 1, 3, 1, p.shirt);
  rect(7, top, 10, 2, p.shirt);
  rect(7, top, 6, 1, p.shirtL);
  rect(14, top, 3, 2, p.shirtD);
  rect(9, top + 2, 6, 1, p.shirtD); // shadow under the roll
  // kangaroo pocket
  rect(8, top + 5, 8, 1, p.shirtD);
  rect(8, top + 6, 1, 2, p.shirtD);
  rect(15, top + 6, 1, 2, tone(p.shirtD, 0.9));
  rect(9, top + 6, 6, 1, p.shirtL);
  // ribbed hem
  rect(6, 24, 12, 2, p.shirtD);
  rect(6, 24, 12, 1, tone(p.shirt, 0.92));
  if (look.logo) {
    rect(9, top + 3, 1, 1, look.logo);
    rect(10, top + 3, 1, 1, tone(look.logo, 0.62));
  }
}

/** Shirt torso, front view (everyone but the dress looks). */
function torsoFront(A: Art, top: number): void {
  const { rect, p, look } = A;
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
}

/** Loose waves on the hair that falls behind the shoulders (front and study views). */
function wavesFront({ rect, p }: Art, t: number): void {
  // the outer edges ripple in and out
  rect(1, t + 14, 1, 3, p.hair);
  rect(2, t + 11, 1, 2, p.hairD);
  rect(22, t + 16, 1, 2, p.hairD);
  rect(21, t + 13, 1, 2, p.hair);
  // S-curved lock lines catching the light
  rect(3, t + 8, 1, 2, p.hairL);
  rect(2, t + 13, 1, 3, p.hairL);
  rect(20, t + 7, 1, 3, p.hairD);
  rect(19, t + 12, 1, 3, p.hairD);
  // the ends flip out in little curls
  rect(1, t + 18, 2, 1, p.hair);
  rect(21, t + 18, 2, 1, p.hairD);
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
  if (look.crop) {
    // a little volume on top
    rect(x + 4, t - 1, w - 8, 1, p.hair);
    rect(x + 2, t, w - 4, 1, p.hair);
  }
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
  } else if (long && look.wavy) {
    // Side part over her right eye; the bangs sweep across and curl down at the far temple
    fr(2, 5, 2);
    fr(6, 5, 8);
    fr(9, 6, 5);
    fr(12, 7, 2);
    fr(2, 6, 1);
    rect(x, t + 9, 2, 5, p.hair);
    rect(x + 14, t + 9, 2, 5, p.hair);
    rect(x + 2, t + 7, 1, 6, p.hair);
    rect(x + 13, t + 8, 1, 5, p.hair);
    // curtains ripple outward as they fall
    rect(x - 1, t + 11, 1, 3, p.hair);
    rect(x + 16, t + 10, 1, 3, p.hairD);
    rect(x + 4, t + 5, 2, 1, p.skinS);
    rect(x + 3, t + 6, 1, 1, p.skinS);
    rect(x + 6, t + 6, 3, 1, p.skinS);
    rect(x + 9, t + 7, 3, 1, p.skinS);
    rect(x + 5, t, 1, 3, p.hairD); // parting
    rect(x + 7, t + 5, 4, 1, p.hairL); // sheen along the sweep
    rect(x + 10, t + 6, 2, 1, p.hairL);
    rect(x + 14, t + 9, 2, 5, p.hairD);
    rect(x + 1, t + 10, 1, 2, p.hairL);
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
  } else if (look.crop) {
    // close crop: a straight hairline, squared temples, ears standing out
    fr(2, 5, 12);
    fr(2, 6, 1);
    fr(13, 6, 1);
    rect(x + 3, t + 6, 3, 1, p.skinS);
    rect(x + 9, t + 6, 4, 1, p.skinS);
    rect(x - 1, t + 9, 1, 2, p.skin);
    rect(x - 1, t + 10, 1, 1, p.skinS);
    rect(x + 16, t + 9, 1, 2, p.skinS);
    // the crop's texture
    for (const [dx, dy, c] of [[3, 2, p.hairL], [7, 1, p.hairL], [10, 3, p.hairD], [5, 4, p.hairD], [12, 2, p.hairD], [8, 3, p.hairL]] as const)
      rect(x + dx, t + dy, 1, 1, c);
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
    rect(x + 2, t + 10, 2, 1, (look.noBlush ? p.skin : look.blush ?? '#f29b94'));
    rect(x + 12, t + 10, 2, 1, (look.noBlush ? p.skin : look.blush ?? '#f29b94'));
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
  if (look.dress) {
    // Back of the dress: bodice, the empire seam all the way round, the same flared skirt
    rect(7, top, 10, 5, p.shirt);
    rect(7, top, 4, 1, p.shirtL);
    rect(15, top + 1, 2, 4, p.shirtD);
    rect(11, top + 1, 2, 3, p.shirtD); // zip seam
    rect(7, top + 4, 10, 1, p.shirtD);
    skirt(rect, p, top + 5, top + 12, 7, 10, step, 0);
  } else if (look.hoodie) {
    // boxy back, the hood lying flat between the shoulders, ribbed hem
    rect(6, top, 12, 26 - top, p.shirt);
    rect(6, top, 5, 1, p.shirtL);
    rect(16, top + 2, 2, 24 - top, p.shirtD);
    rect(8, top - 1, 8, 1, p.shirt);
    rect(8, top, 8, 4, p.shirtD);
    rect(9, top + 4, 6, 1, p.shirtD);
    rect(8, top, 8, 1, p.shirtL);
    rect(9, top + 1, 6, 2, tone(p.shirtD, 0.86));
    rect(6, 24, 12, 2, p.shirtD);
    rect(6, 24, 12, 1, tone(p.shirt, 0.92));
  } else {
    rect(6, top, 12, 1, p.shirt);
    rect(7, top + 1, 10, 25 - top, p.shirt);
    rect(6, top, 5, 1, p.shirtL);
    rect(15, top + 2, 2, 24 - top, p.shirtD);
    rect(7, 24, 10, 2, p.shirtD);
    rect(11, top + 3, 1, 6, p.shirtD);
  }
  if (look.apron) {
    rect(7, top + 5, 10, 1, '#fbf4e4');
    rect(11, top + 5, 2, 3, '#fbf4e4');
  }
  const swing = step === 1 ? 1 : step === 3 ? -1 : 0;
  if (look.sleeves === 'puff') {
    puffArm(A, 5, top + 1 - swing, true, -1);
    puffArm(A, 17, top + 1 + swing, false, 1);
  } else if (look.sleeves === 'short') {
    rect(5, top + 1 - swing, 2, 3, p.shirt);
    rect(6, top + 2 - swing, 1, 2, p.shirtD);
    rect(5, top + 4 - swing, 2, 6, p.skinS);
    rect(5, top + 4 - swing, 1, 5, p.skin);
    rect(17, top + 1 + swing, 2, 3, p.shirtD);
    rect(17, top + 4 + swing, 2, 6, p.skinS);
    rect(18, top + 4 + swing, 1, 6, tone(p.skinS, 0.9));
  } else {
    const w = look.hoodie ? 1 : 0;
    rect(5 - w, top + 1 - swing, 2, 7, p.shirt);
    rect(6 - w, top + 2 - swing, 1, 6, p.shirtD);
    if (w) rect(5 - w, top + 7 - swing, 2, 1, p.shirtL);
    rect(5 - w, top + 8 - swing, 2, 2, p.skinS);
    rect(17 + w, top + 1 + swing, 2, 7, p.shirtD);
    if (w) rect(17 + w, top + 7 + swing, 2, 1, p.shirt);
    rect(17 + w, top + 8 + swing, 2, 2, p.skinS);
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
  } else if (long && look.wavy) {
    // Loose waves just past the shoulders: rippled sides, S-curved locks, flipped-up ends
    rect(4, t + 9, 16, 8, p.hair);
    rect(5, t + 17, 14, 1, p.hair);
    rect(3, t + 10, 1, 3, p.hair);
    rect(3, t + 15, 1, 2, p.hair);
    rect(20, t + 12, 1, 3, p.hairD);
    rect(5, t + 18, 3, 1, p.hair);
    rect(10, t + 18, 4, 1, p.hair);
    rect(16, t + 18, 3, 1, p.hair);
    rect(4, t + 18, 1, 1, p.hair);
    rect(19, t + 17, 1, 1, p.hair);
    for (const [lx, c] of [[7, p.hairD], [11, p.hairD], [15, p.hairD], [9, p.hairL], [13, p.hairL]] as const) {
      // the locks swing through one S-curve on their way down, all in step
      for (let y = t + 6; y < t + 18; y += 1) {
        const off = [0, 1, 1, 0, -1, -1][Math.floor((y - t - 6) / 2) % 6];
        if (c === p.hairL && (y < t + 8 || y > t + 15)) continue;
        rect(lx + off, y, 1, 1, c);
      }
    }
    rect(18, t + 8, 2, 9, p.hairD);
    rect(5, t + 8, 1, 5, p.hairL);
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
    if (look.wavy) {
      // waves ripple down the back and flip out at the ends
      rect(x - 3, t + 7, 1, 3, p.hair);
      rect(x - 3, t + 13, 1, 3, p.hair);
      rect(x - 2, t + 11, 1, 1, p.hair);
      rect(x - 1, t + 8, 1, 2, p.hairL);
      rect(x - 2, t + 14, 1, 2, p.hairL);
      rect(x + 1, t + 12, 1, 3, p.hairD);
      rect(x - 3, t + 18, 2, 1, p.hair);
      rect(x + 3, t + 18, 1, 1, p.hairD);
    }
  }
  if (look.pack) {
    rect(4, top + 1, 5, 9, look.pack);
    rect(4, top + 1, 5, 1, tone(look.pack, 1.25));
    rect(4, top + 6, 4, 4, look.packDark ?? look.pack);
  }

  // Legs: near leg in full colour, far leg darker so the stride reads
  const leg = (lx: number, lift: number, far: boolean) => {
    const c = far ? p.pantsD : p.pants;
    if (look.pantsCut === 'wide' || look.pantsCut === 'sweats') {
      const sy = 33 - lift;
      rect(lx, sy + 1, 6, 2, far ? p.shoeD : p.shoes);
      if (!far) rect(lx + 2, sy + 1, 3, 1, p.shoeL);
      rect(lx, sy + 2, 6, 1, p.shoeD);
      rect(lx, 28, 4, 2, c);
      rect(lx - 1, 30, 6, sy - 29, c);
      if (!far) rect(lx + 1, 28, 1, sy - 28, p.pantsL);
      rect(lx + 4, 30, 1, sy - 30, far ? tone(p.pantsD, 0.9) : p.pantsD);
      if (look.pantsCut === 'sweats') {
        rect(lx - 1, sy - 2, 6, 1, far ? tone(p.pantsD, 0.9) : p.pantsD);
        if (!far) rect(lx, sy - 1, 5, 1, p.pantsL);
        rect(lx - 1, sy, 6, 1, far ? tone(p.pantsD, 0.9) : p.pantsD);
        return;
      }
      for (let i = 0; i < 6; i += 1) if (i % 2 === 1) rect(lx - 1 + i, sy, 1, 1, far ? p.pants : p.pantsL);
      return;
    }
    rect(lx, 28, 4, 5 - lift, c);
    if (!far) rect(lx + 1, 28, 1, 3 - lift, p.pantsL);
    rect(lx, 33 - lift, 6, 3, far ? p.shoeD : p.shoes);
    if (!far) rect(lx + 2, 33 - lift, 3, 1, p.shoeL);
    rect(lx, 35 - lift, 6, 1, p.shoeD);
  };
  const bareLeg = (lx: number, lift: number, far: boolean) => {
    // bare leg under the dress, a strappy sandal pointing the way she walks
    const sy = 33 - lift;
    rect(lx, 27, 3, sy - 27, far ? p.skinS : p.skin);
    rect(lx + 2, 27, 1, sy - 27, far ? tone(p.skinS, 0.9) : p.skinS);
    rect(lx, sy - 1, 3, 1, far ? p.shoeD : p.shoes); // ankle strap
    sandal(A, lx, sy, 5, far);
  };
  if (look.dress) {
    if (step === 1) {
      bareLeg(7, 1, true);
      bareLeg(12, 0, false);
    } else if (step === 3) {
      bareLeg(12, 0, true);
      bareLeg(7, 1, false);
    } else {
      bareLeg(11, 0, true);
      bareLeg(9, 0, false);
    }
  } else {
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
  }

  if (look.dress) {
    // Bodice, square neckline open at the front, empire seam, skirt trailing mid-stride
    rect(8, top, 8, 5, p.shirt);
    rect(8, top, 3, 1, p.shirtL);
    rect(8, top + 1, 1, 3, p.shirtL);
    rect(14, top + 2, 2, 2, p.shirtD);
    rect(12, top, 4, 1, p.skin);
    rect(14, top + 1, 2, 1, p.skinS);
    if (look.choker) rect(10, top, 3, 1, look.choker);
    rect(8, top + 4, 8, 1, p.shirtD);
    skirt(rect, p, top + 5, top + 12, 8, 8, step, step === 1 || step === 3 ? -1 : 0);
  } else if (look.hoodie) {
    // Boxy hoodie in profile: the hood bunched behind the neck, pocket in front, ribbed hem
    rect(7, top, 10, 26 - top, p.shirt);
    rect(7, top, 3, 1, p.shirtL);
    rect(7, top + 1, 1, 6, p.shirtL);
    rect(15, top + 1, 2, 3, p.shirtD);
    rect(7, top - 1, 4, 2, p.shirt);
    rect(7, top - 1, 2, 1, p.shirtL);
    rect(9, top + 1, 3, 1, p.shirtD); // the hood's fold
    rect(12, top, 3, 1, p.shirtD);
    rect(13, top + 5, 4, 1, p.shirtD); // pocket
    rect(16, top + 6, 1, 2, p.shirtD);
    rect(7, 24, 10, 2, p.shirtD);
    rect(7, 24, 10, 1, tone(p.shirt, 0.92));
    if (look.logo) rect(15, top + 3, 1, 1, tone(look.logo, 0.8));
  } else {
  // Torso
  rect(8, top, 8, 26 - top, p.shirt);
  rect(8, top, 3, 1, p.shirtL);
  rect(8, top + 1, 1, 6, p.shirtL);
  rect(8, 24, 8, 2, p.shirtD);
  rect(14, top + 1, 2, 3, p.shirtD);
  }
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
  if (look.sleeves === 'puff') {
    rect(11, top + 3, 2, 2, p.skinS);
    rect(11 + s / 2, top + 5, 2, 3, p.skin);
    rect(12 + s / 2, top + 5, 1, 3, p.skinS);
    if (look.bangles) rect(11 + s / 2, top + 7, 1, 1, look.bangles);
    // the puff stands off the shoulder
    rect(10, top, 4, 3, p.shirt);
    rect(11, top - 1, 2, 1, p.shirt);
    rect(10, top, 1, 2, p.shirtL);
    rect(13, top, 1, 3, p.shirtD);
    rect(11, top + 2, 3, 1, p.shirtD);
  } else if (look.sleeves === 'short') {
    rect(11, top + 1, 2, 3, p.shirt);
    rect(12, top + 1, 1, 3, p.shirtD);
    rect(11, top + 4, 2, 1, p.skinS);
    rect(11 + s / 2, top + 5, 2, 3, p.skin);
    rect(12 + s / 2, top + 5, 1, 3, p.skinS);
  } else {
    rect(11, top + 1, 2, 4, p.shirtD);
    rect(11 + s / 2, top + 5, 2, 3, p.shirtD);
    rect(11 + s / 2, top + 5, 1, 3, tone(p.shirtD, 0.84));
    if (look.hoodie) {
      // baggy sleeve: a pixel wider, a bunched cuff
      rect(13, top + 1, 1, 4, tone(p.shirtD, 0.9));
      rect(11 + s, top + 7, 2, 1, p.shirt);
    }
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
  if (look.wavy) {
    // side-swept bangs falling forward to the brow
    rect(x + 6, t + 5, 7, 1, p.hair);
    rect(x + 6, t + 6, 5, 1, p.hair);
    rect(x + 6, t + 7, 2, 2, p.hair);
    rect(x + 8, t + 7, 1, 1, p.hair);
    rect(x + 8, t + 5, 4, 1, p.hairL);
    rect(x + 11, t + 6, 2, 1, p.skinS);
    rect(x + 9, t + 7, 2, 1, p.skinS);
    if (long) rect(x + 1, t + 13, 2, 2, p.hair); // a wave curling past the jaw
  } else {
    rect(x + 6, t + 5, 6, 1, p.hair);
    rect(x + 6, t + 6, 3, 1, p.hair);
    rect(x + 6, t + 7, 1, 2, p.hair);
    rect(x + 9, t + 6, 4, 1, p.skinS);
  }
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
    rect(x + 8, t + 10, 2, 1, (look.noBlush ? p.skin : look.blush ?? '#f29b94'));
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
  if (look.wavy && look.hairStyle === 'long') wavesFront(A, t - 1);
  if (look.dress) {
    // the skirt drapes over her lap; bare shins and sandals below
    rect(5, 28, 14, 3, p.shirt);
    rect(5, 28, 14, 1, p.shirtD);
    rect(17, 29, 2, 2, p.shirtD);
    for (let j = 0; j < 14; j += 1) rect(5 + j, 30, 1, 1, j % 2 ? p.shirtD : p.shirt);
    rect(7, 31, 3, 1, p.skin);
    rect(15, 31, 3, 1, p.skinS);
    sandal(A, 6, 32, 5);
    sandal(A, 14, 32, 5);
  } else {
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
  }
  // torso leaning in
  rect(6, top, 12, 1, p.shirt);
  rect(7, top + 1, 10, 9, p.shirt);
  rect(6, top, 4, 1, p.shirtL);
  rect(9, top, 6, 1, p.shirtD);
  rect(15, top + 2, 2, 8, p.shirtD);
  neckline(A, top);
  if (look.hoodie) {
    rect(8, top - 1, 2, 1, p.shirtL);
    rect(14, top - 1, 2, 1, p.shirt);
    rect(8, top, 8, 2, p.shirt);
    rect(8, top, 3, 1, p.shirtL);
    rect(13, top, 3, 2, p.shirtD);
    if (look.logo) {
      rect(9, top + 3, 1, 1, look.logo);
      rect(10, top + 3, 1, 1, tone(look.logo, 0.62));
    }
  }
  if (look.dress) {
    rect(9, top, 6, 2, p.skin);
    rect(14, top, 1, 2, p.skinS);
    if (look.choker) {
      rect(10, top, 4, 1, look.choker);
      rect(13, top, 1, 1, tone(look.choker, 0.84));
    }
    rect(10, top + 2, 4, 1, p.shirtL);
    rect(7, top + 4, 10, 1, p.shirtD);
  }
  // arms reaching to the book
  if (look.sleeves === 'puff') {
    rect(5, top + 2, 2, 5, p.skin);
    rect(6, top + 3, 1, 4, p.skinS);
    rect(17, top + 2, 2, 5, p.skinS);
    if (look.bangles) {
      rect(5, top + 5, 1, 1, look.bangles);
      rect(18, top + 5, 1, 1, tone(look.bangles, 0.84));
    }
    rect(4, top - 1, 3, 4, p.shirt);
    rect(4, top - 1, 1, 2, p.shirtL);
    rect(5, top + 2, 2, 1, p.shirtD);
    rect(17, top - 1, 3, 4, p.shirtD);
    rect(17, top + 2, 3, 1, tone(p.shirtD, 0.9));
  } else if (look.sleeves === 'short') {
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
    if (look.wavy) {
      // the waves push the outline in and out and twist the locks
      for (const [bx, by, h, c] of [
        [1, 9, 4, p.hair], [1, 19, 4, p.hair], [2, 15, 2, p.hairD], [32, 12, 4, p.hairD], [32, 22, 3, p.hairD], [31, 18, 2, p.hair],
        [3, 12, 3, p.hairL], [2, 22, 4, p.hairL], [4, 17, 2, p.hairL], [29, 9, 3, p.hairD], [28, 15, 4, p.hair],
      ] as const)
        rect(bx, y0 + by, 1, h, c);
    }
  }

  // shoulders
  const sy = 27 + d;
  if (look.dress) {
    dressBust(rect, p, look, sy);
  } else {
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
  if (look.hoodie) hoodieBust(rect, p, look, sy);
  }

  // skull + hair cap
  rect(9, y0, 16, 1, p.hair);
  rect(7, y0 + 1, 20, 1, p.hair);
  rect(6, y0 + 2, 22, 1, p.hair);
  rect(5, y0 + 3, 24, 11, p.hair);
  if (look.crop) {
    rect(11, y0 - 1, 12, 1, p.hair);
    rect(8, y0, 18, 1, p.hair);
  }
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
  } else if (long && look.wavy) {
    // side part over her right eye, bangs sweeping across to curl at the far temple
    fr(7, 8, 3, 1);
    fr(12, 8, 15, 1);
    fr(15, 9, 12, 1);
    fr(23, 10, 4, 1);
    fr(25, 11, 2, 1);
    fr(7, 9, 2, 1);
    fr(7, 10, 2, 11);
    fr(25, 12, 2, 9);
    fr(5, 13, 2, 9);
    fr(27, 13, 2, 9);
    fr(10, 8, 2, 1, p.skinS);
    fr(9, 9, 6, 1, p.skinS);
    fr(14, 10, 9, 1, p.skinS);
    fr(11, 0, 1, 6, p.hairD);
    fr(14, 8, 8, 1, p.hairL);
    fr(18, 9, 5, 1, p.hairL);
    fr(25, 12, 2, 9, p.hairD);
    fr(8, 11, 1, 8, p.hairL);
    // the curtains ripple as they fall past the cheeks
    fr(6, 18, 1, 3, p.hairL);
    fr(4, 16, 1, 4, p.hair);
    fr(29, 15, 1, 4, p.hairD);
    fr(9, 19, 1, 2, p.hair);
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
  } else if (look.crop) {
    // close crop: straight hairline, squared temples, short texture over the skull
    fr(7, 8, 20, 1);
    fr(7, 9, 2, 1);
    fr(25, 9, 2, 1);
    fr(9, 9, 5, 1, p.skinS);
    fr(20, 9, 5, 1, p.skinS);
    for (let i = 0; i < 14; i += 1) {
      const cx = 7 + ((i * 7) % 19);
      const cy = 1 + ((i * 3) % 6);
      fr(cx, cy, 1, 1, i % 2 ? p.hairL : p.hairD);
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
    rect(23, y0 + 17, 3, 2, look.noBlush ? p.skin : look.blush ? tone(look.blush, 0.94) : '#e8958c');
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

/** Portrait shoulders in a babydoll dress: puff sleeves, square neckline, a choker on the neck. */
function dressBust(rect: Art['rect'], p: Pal, look: Look, sy: number): void {
  // bodice and straps
  rect(8, sy + 2, 18, 12, p.shirt);
  rect(9, sy, 3, 2, p.shirt);
  rect(22, sy, 3, 2, p.shirtD);
  rect(21, sy + 3, 5, 11, p.shirtD);
  rect(9, sy + 7, 1, 7, tone(p.shirt, 0.95));
  // square neckline with a gathered edge
  rect(12, sy, 10, 5, p.skin);
  rect(19, sy, 3, 5, p.skinS);
  rect(12, sy + 4, 7, 1, tone(p.skinS, 1.04));
  rect(13, sy + 2, 2, 1, tone(p.skin, 1.05)); // collarbone catching the light
  rect(12, sy + 5, 10, 1, p.shirtL);
  rect(19, sy + 5, 3, 1, p.shirt);
  rect(11, sy, 1, 6, p.shirtD);
  rect(22, sy, 1, 6, tone(p.shirtD, 0.9));
  // puff sleeves ballooning off each shoulder
  const puff = (x: number, lit: boolean) => {
    const c = lit ? p.shirt : p.shirtD;
    rect(x + 2, sy + 1, 5, 1, c);
    rect(x + 1, sy + 2, 7, 1, c);
    rect(x, sy + 3, 9, 8, c);
    rect(x + 1, sy + 11, 7, 1, c);
    if (lit) {
      rect(x + 1, sy + 3, 2, 3, p.shirtL);
      rect(x + 3, sy + 2, 2, 1, p.shirtL);
      rect(x + 6, sy + 4, 1, 6, p.shirtD); // a gather
      rect(x + 2, sy + 10, 6, 1, p.shirtD);
    } else {
      rect(x + 3, sy + 4, 1, 6, tone(p.shirtD, 0.9));
      rect(x + 1, sy + 10, 7, 1, tone(p.shirtD, 0.9));
    }
  };
  puff(1, true);
  puff(24, false);
  // neck and choker
  rect(13, sy - 2, 8, 3, p.skinS);
  rect(13, sy, 8, 1, tone(p.skinS, 0.88));
  if (look.choker) {
    rect(13, sy - 1, 8, 1, look.choker);
    rect(19, sy - 1, 2, 1, tone(look.choker, 0.84));
    rect(13, sy, 8, 1, tone(p.skinS, 0.86)); // its shadow on the neck
  }
}

/** Portrait shoulders in an oversized hoodie: the hood bunched round the neck, a tiny chest logo. */
function hoodieBust(rect: Art['rect'], p: Pal, look: Look, sy: number): void {
  // broad dropped shoulders
  rect(3, sy + 3, 28, 11, p.shirt);
  rect(3, sy + 3, 4, 3, p.shirtL);
  rect(24, sy + 3, 7, 11, p.shirtD);
  // the hood: a thick roll round the neck, rising at the sides of the jaw
  rect(8, sy - 2, 4, 2, p.shirt);
  rect(22, sy - 2, 4, 2, p.shirtD);
  rect(8, sy, 18, 3, p.shirt);
  rect(8, sy, 7, 1, p.shirtL);
  rect(8, sy - 2, 2, 2, p.shirtL);
  rect(19, sy, 7, 3, p.shirtD);
  rect(10, sy + 3, 14, 1, p.shirtD); // its shadow on the chest
  rect(12, sy + 1, 10, 1, tone(p.shirtD, 0.86)); // the opening of the hood
  if (look.logo) {
    // "lb", kept faint
    const l = tone(look.logo, 0.9);
    rect(11, sy + 6, 1, 2, l);
    rect(13, sy + 6, 1, 2, l);
    rect(14, sy + 7, 1, 1, tone(look.logo, 0.7));
  }
}
