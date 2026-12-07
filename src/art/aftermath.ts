/*
 * The breakdown's aftermath, after the glitch:
 *   PHONE  her phone on the floor, buzzing, while the notifications stack up
 *          (a Blender clip; the cards are drawn in-game so the text is sharp).
 *   ROOM   her room, empty, at night: photoreal Blender clips under facts about
 *          student stress. Rendered by tools/cutscenes/room.
 *   KID    her, as a little kid, in ink on white: standing, staring straight
 *          out. "i'm just..." in one corner, "...a failure." in the other.
 *          (Supplied art, padded to 4:3.)
 *   PAGE   the black-and-white manga page: white paper, the corner of a room,
 *          her slumped in a chair, tiny. Then DAY OVER.
 */

/** Still images, relative to the page. */
export const PLATES = {
  page: 'cutscenes/page.jpg',
  kid: 'cutscenes/kid.jpg',
} as const;

export type PlateKey = keyof typeof PLATES;

/** The room, in cutting order. The first shot plays in silence; each one after it carries a fact. */
export const ROOM_SHOTS = ['wide', 'drip', 'desk', 'clock', 'floor', 'bed'] as const;
export type RoomShot = (typeof ROOM_SHOTS)[number];

/**
 * TEMP MUSIC. A licensed commercial track used as a temp score only, to judge
 * how the scene feels with music. It must be replaced before release, and it
 * stays in public/audio/temp so it's easy to find and drop.
 * Its loudness: quiet to 135 s, builds from 140 s, peaks 175-195 s, holds to
 * ~238 s. Starting at 138 s puts the swell on the room shots.
 */
export const TEMP_SCORE = { url: 'audio/temp/breakdown-temp.mp3', at: 138, fadeIn: 1.5, level: 0.32 } as const;

/**
 * A royalty-free alternative to the temp score: Kevin MacLeod, "Bittersweet"
 * (synth pad, cello, piano, choir; 73 BPM; 3:22; CC BY 4.0, credited in
 * public/audio/music/CREDITS.md). Steady and quiet (about 6 dB under the
 * temp), so its level is higher to match. It has no big build, so it starts
 * from the top. To hear it, set USE_FREE_SCORE to true; the temp stays wired
 * until then.
 */
export const FREE_SCORE = { url: 'audio/music/bittersweet.m4a', at: 0, fadeIn: 2.5, level: 0.6 } as const;
export const USE_FREE_SCORE: boolean = false;

/** The score the breakdown plays: the temp, or the free one if flipped above. */
export const BREAKDOWN_SCORE: { url: string; at: number; fadeIn: number; level: number } = USE_FREE_SCORE ? FREE_SCORE : TEMP_SCORE;

/**
 * TEMP SOUND. A recorded scream (~6.8 s) for the peak of the glitch, also
 * temp. The voice comes in at 0.5 s, is loudest 0.75-1.25 s, and tails off
 * to 4.5 s. Starting from `offset` lands its loudest moment ~0.4 s into the
 * chaos, with ENERGY 0.
 */
export const TEMP_SCREAM = { key: 'scream', url: 'audio/temp/scream.mp3', offset: 0.45, gain: 0.85, grit: 0.25 } as const;

/** Shots whose subject sits in the lower third (the clock's digits), so their caption goes at the top of the frame instead. */
export const CAPTION_TOP: readonly RoomShot[] = ['clock'];

/** Clips loop when the shot is a cycle (a drip, a buzz); the rest play once and hold their last frame. */
export const CLIPS: Record<RoomShot | 'phone', { url: string; loop: boolean }> = {
  phone: { url: 'cutscenes/room/phone.mp4', loop: true },
  wide: { url: 'cutscenes/room/wide.mp4', loop: false },
  drip: { url: 'cutscenes/room/drip.mp4', loop: true },
  desk: { url: 'cutscenes/room/desk.mp4', loop: false },
  clock: { url: 'cutscenes/room/clock.mp4', loop: false },
  floor: { url: 'cutscenes/room/floor.mp4', loop: false },
  bed: { url: 'cutscenes/room/bed.mp4', loop: false },
};

/** The clips are rendered at twice the game's size. */
export const CLIP_SCALE = 0.5;

/** Points of interest on each shot, in game pixels (512x384). The camera creeps toward them. */
export const FOCUS = {
  /** Her, in the corner, head down. The bubble points at her. */
  page: { x: 410, y: 300 },
  /** Between the kid's eyes. */
  kid: { x: 252, y: 156 },
  clip: { x: 256, y: 192 },
};

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Film grain: a noise tile the scene jitters every frame. */
export function paintGrain(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(256, 256);
  const r = mulberry(97);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = r() * 255;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** A soft dark falloff behind captions on the film shots, so white text reads on any frame. */
export function paintShade(h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, h);
  return c;
}
