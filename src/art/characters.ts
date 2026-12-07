import { FRAME_H, FRAME_W } from '../config/gameConfig';
import { paintBust, paintPerson } from './person';
import { bayer } from './shade';
import { addOutline, makeCanvas } from './pixel';

export type Dir = 'down' | 'up' | 'side';
export type Kind = 'idle' | 'walk' | 'react' | 'study';
export type Mood = 'ok' | 'tired' | 'spent';

export interface Look {
  hair: string;
  hairLight: string;
  /** Line between hair locks, one step darker than the hair, never the outline colour. */
  hairDark?: string;
  hairStyle?: 'swoop' | 'bun' | 'short' | 'curly' | 'long';
  shirt: string;
  shirtDark: string;
  shirtLight?: string;
  collar?: string;
  /** Light mark on the front of the shirt, like Elaine's swirl. */
  flourish?: boolean;
  earrings?: boolean;
  shoeLight?: string;
  pants: string;
  shoes: string;
  skin: string;
  skinShadow: string;
  pack?: string;
  packDark?: string;
  glasses?: boolean;
  /** Sunglasses, indoors. */
  shades?: boolean;
  apron?: boolean;
  wave?: boolean;
  /** Extra rows of hair down the back, past the default long cut. */
  hairLength?: number;
  /** Long hair tucked behind the ears, so the ears show. */
  tucked?: boolean;
  /** V-neck: skin shows in a V under the chin. */
  vneck?: boolean;
  /** A thin chain in the neckline, in this colour. */
  necklace?: string;
  /** A tiny mark on the left chest, in this colour. */
  chestMark?: string;
  /** 'puff': short gathered sleeves that balloon off the shoulder, bare arms below. */
  sleeves?: 'long' | 'short' | 'puff';
  /** Wide-leg trousers that flare over the shoes with a frayed hem. */
  /** 'sweats': wide-leg sweatpants, the wide cut with a clean hem that bunches over the shoes. */
  pantsCut?: 'straight' | 'wide' | 'sweats';
  pantsDark?: string;
  pantsLight?: string;
  shoeDark?: string;
  blush?: string;
  brows?: string;
  /** Flick of lashes at the outer corner of each eye. */
  lashes?: boolean;
  /**
   * Babydoll mini dress in the shirt colours: square neckline, empire seam under the
   * bust, a flared skirt to mid-thigh and bare legs below (no pants are drawn).
   */
  dress?: boolean;
  /** Choker band at the base of the neck, in this colour. */
  choker?: string;
  /** Two thin bangle stripes on each wrist, in this colour. */
  bangles?: string;
  /** Strappy sandals over bare feet (the shoe colours become the straps and sole). */
  sandals?: boolean;
  /** Loose waves: rippled edges and wavy locks on long hair, with side-swept bangs. */
  wavy?: boolean;
  /** Close crop for short hair: a straight hairline, a little volume on top, ears that stand out. */
  crop?: boolean;
  /** Oversized hoodie: boxy dropped shoulders, the hood bunched round the neck, a kangaroo pocket. */
  hoodie?: boolean;
  /** Tiny chest logo, one or two light pixels on the sprite. */
  logo?: string;
  /** No cheek blush on any face. */
  noBlush?: boolean;
  /** No winged lash flick at the eyes' outer corners in the close-ups. */
  plainEyes?: boolean;
}

export const LOOKS: Record<string, Look> = {
  player: {
    hair: '#46322b',
    hairLight: '#77574a',
    hairDark: '#34241f',
    hairStyle: 'long',
    shirt: '#8d8f93',
    shirtDark: '#6a6c70',
    shirtLight: '#c4c2bc',
    collar: '#e6c2a2',
    flourish: true,
    earrings: true,
    pants: '#1c1a1a',
    shoes: '#d4cfc8',
    shoeLight: '#f4f1ec',
    skin: '#e6c2a2',
    skinShadow: '#d4a784',
  },
  // Cindy: very long near-black brown hair, purple v-neck tee with a little
  // teal "s.d." on the chest, a silver chain, light wide-leg jeans, white sneakers.
  cindy: {
    hair: '#38130a',
    hairLight: '#4c2419',
    hairDark: '#280b05',
    hairStyle: 'long',
    hairLength: 5,
    tucked: true,
    shirt: '#6357bd',
    shirtDark: '#463c96',
    shirtLight: '#8479d8',
    vneck: true,
    necklace: '#dfdfdf',
    chestMark: '#69a7bc',
    sleeves: 'short',
    pants: '#8ea4cb',
    pantsDark: '#6a7fa8',
    pantsLight: '#b4c6e2',
    pantsCut: 'wide',
    shoes: '#ecebef',
    shoeLight: '#ffffff',
    shoeDark: '#b6b3c0',
    skin: '#e8c3b6',
    skinShadow: '#cf9e93',
    blush: '#e3a5ba',
    brows: '#1b170c',
    lashes: true,
  },
  // Ava: wavy warm-brown hair just past the shoulders with side-swept bangs, a cream
  // babydoll mini dress with puff sleeves, white choker and bangles, strappy sandals.
  ava: {
    hair: '#7b5c4a',
    hairLight: '#9c7a63',
    hairDark: '#5f4436',
    hairStyle: 'long',
    wavy: true,
    shirt: '#fbf5e8',
    shirtDark: '#e2d5bf',
    shirtLight: '#ffffff',
    dress: true,
    sleeves: 'puff',
    choker: '#ffffff',
    bangles: '#ffffff',
    pants: '#eeb580',
    shoes: '#f6f2ec',
    shoeLight: '#ffffff',
    shoeDark: '#c7b9ab',
    sandals: true,
    skin: '#eeb580',
    skinShadow: '#d6955f',
    blush: '#f58a76',
    brows: '#4e3429',
    lashes: true,
  },
  // Dalu: close-cropped dark-brown hair, an oversized charcoal hoodie with a tiny white
  // "lb" on the chest, matching wide-leg sweatpants, white sneakers.
  dalu: {
    hair: '#463428',
    hairLight: '#5f4636',
    hairDark: '#33251c',
    hairStyle: 'short',
    crop: true,
    shirt: '#423d39',
    shirtDark: '#302c29',
    shirtLight: '#58524c',
    hoodie: true,
    logo: '#e9e4e1',
    pants: '#423d39',
    pantsDark: '#302c29',
    pantsLight: '#524c47',
    pantsCut: 'sweats',
    shoes: '#e9e4e1',
    shoeLight: '#ffffff',
    shoeDark: '#aaa19c',
    skin: '#b26b59',
    skinShadow: '#955341',
    brows: '#2a1a12',
    noBlush: true,
    plainEyes: true,
  },
  professor: {
    hair: '#cfc9bc',
    hairLight: '#ece7dc',
    hairStyle: 'short',
    shirt: '#8f5838',
    shirtDark: '#693d23',
    collar: '#f4ead8',
    pants: '#3a4a3f',
    shoes: '#2b2018',
    skin: '#ebbca0',
    skinShadow: '#cf9b7c',
    glasses: true,
  },
  friend: {
    hair: '#8f3548',
    hairLight: '#c45b70',
    hairStyle: 'bun',
    shirt: '#63ab6a',
    shirtDark: '#44824b',
    collar: '#fff5e4',
    pants: '#3d4c66',
    shoes: '#523426',
    skin: '#f3c3a0',
    skinShadow: '#d9a17c',
    wave: true,
  },
  coworker: {
    hair: '#2a201b',
    hairLight: '#4f3d33',
    hairStyle: 'curly',
    shirt: '#d6a86e',
    shirtDark: '#b0824a',
    pants: '#4a413a',
    shoes: '#2a201b',
    skin: '#e6b491',
    skinShadow: '#c7936f',
    apron: true,
  },
  'student-a': {
    hair: '#1e1926',
    hairLight: '#3c334d',
    hairStyle: 'short',
    shirt: '#e3964b',
    shirtDark: '#bd742c',
    pants: '#3b4a63',
    shoes: '#2b211a',
    skin: '#f4c7a5',
    skinShadow: '#dca882',
  },
  'student-b': {
    hair: '#693c22',
    hairLight: '#965936',
    hairStyle: 'bun',
    shirt: '#cf6879',
    shirtDark: '#a64959',
    pants: '#4d443d',
    shoes: '#2b211a',
    skin: '#eab999',
    skinShadow: '#cf9b7a',
  },
  grump: {
    hair: '#c9a25a',
    hairLight: '#e8c97f',
    hairStyle: 'swoop',
    shirt: '#2f3b55',
    shirtDark: '#1f2840',
    collar: '#d94b43',
    pants: '#262f45',
    shoes: '#1a1410',
    skin: '#efb59a',
    skinShadow: '#d08f74',
    glasses: true,
  },
  // The round table (Day 2).
  dex: {
    hair: '#1f1a18',
    hairLight: '#3a302b',
    hairStyle: 'short',
    shirt: '#2c2c34',
    shirtDark: '#1c1c22',
    collar: '#d9a43c',
    pants: '#3b3440',
    shoes: '#f0ece4',
    skin: '#9a6444',
    skinShadow: '#7a4c32',
    shades: true,
  },
  tobi: {
    hair: '#5a3a22',
    hairLight: '#8a5a36',
    hairStyle: 'curly',
    shirt: '#e0a63c',
    shirtDark: '#b07e24',
    pants: '#3d4c66',
    shoes: '#2b211a',
    skin: '#d39a6e',
    skinShadow: '#b07a52',
  },
  theo: {
    hair: '#2a2a2a',
    hairLight: '#4a4a4a',
    hairStyle: 'swoop',
    shirt: '#3f6fae',
    shirtDark: '#2c5288',
    collar: '#e8eef8',
    pants: '#2e2a26',
    shoes: '#d4cfc8',
    skin: '#f0c9a8',
    skinShadow: '#d6a886',
  },
  wren: {
    hair: '#2d2236',
    hairLight: '#4a3a58',
    hairStyle: 'long',
    shirt: '#6b5a7a',
    shirtDark: '#4e4060',
    shirtLight: '#8a789a',
    pants: '#2b2a33',
    shoes: '#3a3038',
    skin: '#e9bc98',
    skinShadow: '#cf9f7c',
  },
  'student-c': {
    hair: '#3b284d',
    hairLight: '#634680',
    hairStyle: 'curly',
    shirt: '#5e88b0',
    shirtDark: '#41668a',
    pants: '#453c35',
    shoes: '#2b211a',
    skin: '#f6cfb4',
    skinShadow: '#deb192',
  },
};

export function renderFrame(look: Look, dir: Dir, kind: Kind, frame: number, mood: Mood): HTMLCanvasElement {
  const canvas = makeCanvas(FRAME_W, FRAME_H);
  const ctx = canvas.getContext('2d')!;
  paintPerson(ctx, look, dir, kind, frame, mood);
  addOutline(ctx, FRAME_W, FRAME_H, [36, 22, 12, 255]);
  return canvas;
}

/** Full walk/idle/react/study sheet for a playable look (Elaine is 'player'). */
export function playerSheet(mood: Mood, lookId = 'player'): HTMLCanvasElement {
  const look = LOOKS[lookId] ?? LOOKS.player;
  const canvas = makeCanvas(FRAME_W * 4, FRAME_H * 8);
  const ctx = canvas.getContext('2d')!;
  const rows: Array<{ dir: Dir; kind: Kind; count: number }> = [
    { dir: 'down', kind: 'idle', count: 2 },
    { dir: 'up', kind: 'idle', count: 2 },
    { dir: 'side', kind: 'idle', count: 2 },
    { dir: 'down', kind: 'walk', count: 4 },
    { dir: 'up', kind: 'walk', count: 4 },
    { dir: 'side', kind: 'walk', count: 4 },
    { dir: 'down', kind: 'react', count: 2 },
    { dir: 'down', kind: 'study', count: 2 },
  ];
  rows.forEach((row, y) => {
    for (let frame = 0; frame < row.count; frame += 1) {
      ctx.drawImage(renderFrame(look, row.dir, row.kind, frame, mood), frame * FRAME_W, y * FRAME_H);
    }
  });
  return canvas;
}

export function npcSheet(id: string): HTMLCanvasElement {
  const canvas = makeCanvas(FRAME_W * 2, FRAME_H);
  const ctx = canvas.getContext('2d')!;
  const look = LOOKS[id];
  ctx.drawImage(renderFrame(look, 'down', 'idle', 0, 'ok'), 0, 0);
  ctx.drawImage(renderFrame(look, 'down', 'idle', 1, 'ok'), FRAME_W, 0);
  return canvas;
}

/** `playable` portraits change with mood; NPC portraits always look 'ok'. */
export function portrait(id: string, mood: Mood = 'ok', playable = id === 'player'): HTMLCanvasElement {
  const canvas = makeCanvas(40, 40);
  const ctx = canvas.getContext('2d')!;
  const look = LOOKS[id] ?? LOOKS.player;
  const m = playable ? mood : 'ok';

  // Backdrop: a soft dithered wash in a colour that flatters the character
  const top = m === 'spent' ? '#8e9bb4' : m === 'tired' ? '#c9a98c' : '#f2c98a';
  const low = m === 'spent' ? '#5d6884' : m === 'tired' ? '#a07c68' : '#e09a6a';
  ctx.fillStyle = '#2b1b10';
  ctx.fillRect(0, 0, 40, 40);
  ctx.fillStyle = top;
  ctx.fillRect(2, 2, 36, 36);
  ctx.fillStyle = low;
  for (let y = 2; y < 38; y += 1) {
    const level = (y - 8) / 30;
    for (let x = 2; x < 38; x += 1) if (bayer(x, y) < level) ctx.fillRect(x, y, 1, 1);
  }

  const bust = makeCanvas(34, 44);
  const b = bust.getContext('2d')!;
  paintBust(b, look, m);
  addOutline(b, 34, 44, [36, 22, 12, 255]);
  ctx.save();
  ctx.beginPath();
  ctx.rect(2, 2, 36, 36);
  ctx.clip();
  ctx.drawImage(bust, 3, 3);
  ctx.restore();

  // Frame: dark line, brass inner edge, corner pins
  ctx.fillStyle = '#c9a15a';
  ctx.fillRect(1, 1, 38, 1);
  ctx.fillRect(1, 38, 38, 1);
  ctx.fillRect(1, 1, 1, 38);
  ctx.fillRect(38, 1, 1, 38);
  ctx.fillStyle = '#f2d98a';
  ctx.fillRect(1, 1, 38, 1);
  ctx.fillStyle = '#2b1b10';
  for (const [cx, cy] of [[1, 1], [38, 1], [1, 38], [38, 38]]) ctx.fillRect(cx, cy, 1, 1);
  return canvas;
}

export function sleepSheet(lookId = 'player'): HTMLCanvasElement {
  const canvas = makeCanvas(96, 32);
  const ctx = canvas.getContext('2d')!;
  for (let frame = 0; frame < 2; frame += 1) {
    const piece = makeCanvas(48, 32);
    const p = piece.getContext('2d')!;
    paintSleep(p, frame, LOOKS[lookId] ?? LOOKS.player);
    addOutline(p, 48, 32, [36, 22, 12, 255]);
    ctx.drawImage(piece, frame * 48, 0);
  }
  return canvas;
}

function paintSleep(ctx: CanvasRenderingContext2D, frame: number, look: Look): void {
  const bob = frame === 1 ? -1 : 0;
  // Soft pillow
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(4, 9, 14, 13);
  ctx.fillStyle = '#d9ccb8';
  ctx.fillRect(5, 19, 12, 3);
  // Sleeping student head & hair
  ctx.fillStyle = look.hair;
  ctx.fillRect(6, 9 + bob, 11, 10);
  ctx.fillStyle = look.skin;
  ctx.fillRect(9, 11 + bob, 8, 8);
  ctx.fillStyle = look.hair;
  ctx.fillRect(7, 9 + bob, 9, 4);
  // Closed eye
  ctx.fillStyle = '#2b1b10';
  ctx.fillRect(13, 14 + bob, 3, 1);
  // Rosy cheek
  ctx.fillStyle = look.noBlush ? look.skinShadow : look.blush ?? '#f0a699';
  ctx.fillRect(13, 16 + bob, 2, 1);
  // Hair spilling past the pillow (a close crop has none to spill)
  ctx.fillStyle = look.hair;
  if (!look.crop) ctx.fillRect(3, 14 + bob, 4, 8);
  if (look.hairLength) {
    // very long hair fans out over the pillow's edge
    ctx.fillRect(1, 17 + bob, 3, 7);
    ctx.fillRect(4, 21 + bob, 6, 3);
    ctx.fillStyle = look.hairLight;
    ctx.fillRect(2, 18 + bob, 1, 4);
  }
  if (look.wavy) {
    // loose waves curling over the pillow
    ctx.fillStyle = look.hair;
    ctx.fillRect(2, 16 + bob, 1, 4);
    ctx.fillStyle = look.hairLight;
    ctx.fillRect(4, 15 + bob, 1, 2);
    ctx.fillRect(5, 17 + bob, 1, 2);
    ctx.fillRect(4, 19 + bob, 1, 2);
  }
  // Cozy tucked blanket mound, in her shirt colour (Elaine's gray)
  const blanket =
    look === LOOKS.player
      ? ['#8a8680', '#f4f1ec', '#b7b2aa']
      : look.dress
        ? [look.shirtDark, '#f4f1ec', look.shirt] // a pale blanket: keep the bright stripe off it
        : [look.shirtDark, '#f4f1ec', look.shirtLight ?? look.shirt];
  ctx.fillStyle = blanket[0];
  ctx.fillRect(17, 11 + bob, 24, 13);
  ctx.fillStyle = blanket[1];
  ctx.fillRect(17, 11 + bob, 4, 13);
  ctx.fillStyle = blanket[2];
  ctx.fillRect(25, 12 + bob, 8, 11);
  // Floating Zzz
  ctx.fillStyle = '#fff5d6';
  ctx.fillRect(34, 4 + bob, 5, 1);
  ctx.fillRect(36, 5 + bob, 2, 1);
  ctx.fillRect(34, 6 + bob, 5, 1);
  if (frame === 1) {
    ctx.fillRect(40, 1, 4, 1);
    ctx.fillRect(41, 2, 2, 1);
    ctx.fillRect(40, 3, 4, 1);
  }
}
