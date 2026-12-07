import Phaser from 'phaser';
import { FRAME_H, FRAME_W } from '../config/gameConfig';
import { LOOKS, npcSheet, playerSheet, portrait, sleepSheet, type Mood } from './characters';
import { HUD_ICONS } from './hudIcons';
import { JOB_ART } from './jobArt';
import { MINIGAME_ART } from './minigameArt';
import { TITLE_ART } from './titleArt';
import { ROOMS as ROOM_DATA } from '../data/rooms';
import { CHARACTERS, animKeyFor, portraitKeyFor, sheetKeyFor, sleepKeyFor } from '../data/characters';
import { decorCanvas, decorSeed } from './decor';
import { addBloom, buildLighting } from './lighting';
import { paintRoom, type ThemeName } from './paintRoom';
import { box, makeCanvas } from './pixel';
import { refine } from './refine';
import { BRASS, WOOD_DARK, WOOD_WARM, dither, fill, grain, px, rng, slab } from './shade';

const ROOMS: Array<{ key: string; room: 'dorm' | 'classroom' | 'cafe' | 'library'; theme: ThemeName }> = [
  { key: 'bg-dorm', room: 'dorm', theme: 'morning' },
  { key: 'bg-dorm-night', room: 'dorm', theme: 'night' },
  { key: 'bg-class', room: 'classroom', theme: 'day' },
  { key: 'bg-cafe', room: 'cafe', theme: 'cafe' },
  { key: 'bg-library', room: 'library', theme: 'night' },
];

export function generateArt(scene: Phaser.Scene): void {
  if (scene.textures.exists('player-ok')) return;
  for (const room of ROOMS) {
    const canvas = makeCanvas(512, 384);
    paintRoom(canvas.getContext('2d')!, room.room, room.theme);
    addCanvas(scene, room.key, canvas);
    const light = buildLighting(room.room, room.theme);
    addBloom(canvas, light);
    ROOM_DATA[room.room].decor.forEach((d, i) => {
      addCanvas(scene, `${room.key}-decor-${i}`, decorCanvas(d, decorSeed(room.room, i), room.theme === 'night'));
    });
    addCanvas(scene, `${room.key}-mul`, light.mul);
    addCanvas(scene, `${room.key}-add`, light.add);
  }
  // Every playable student gets the full set: three moods of walk/idle sheets, portraits, and a sleep sheet.
  const playable = new Set(Object.values(CHARACTERS).map((c) => c.look));
  for (const student of Object.values(CHARACTERS)) {
    for (const mood of ['ok', 'tired', 'spent'] as Mood[]) {
      registerSheet(scene, sheetKeyFor(student.id, mood), playerSheet(mood, student.look), FRAME_W, FRAME_H);
      addCanvas(scene, portraitKeyFor(student.id, mood), portrait(student.look, mood, true));
    }
    registerSheet(scene, sleepKeyFor(student.id), sleepSheet(student.look), 48, 32);
  }
  for (const id of Object.keys(LOOKS)) {
    if (playable.has(id)) continue;
    registerSheet(scene, id, npcSheet(id), FRAME_W, FRAME_H);
  }
  addCanvas(scene, 'portrait-professor', portrait('professor'));
  addCanvas(scene, 'portrait-friend', portrait('friend'));
  addCanvas(scene, 'portrait-coworker', portrait('coworker'));
  addCanvas(scene, 'portrait-student', portrait('student-a'));
  addCanvas(scene, 'portrait-phone', phonePortrait());
  for (const [key, draw] of Object.entries(HUD_ICONS)) addCanvas(scene, key, draw());
  addCanvas(scene, 'glow', glow());
  for (const [key, draw] of Object.entries(MINIGAME_ART)) {
    // Cropped and particle textures stay as drawn; everything else is refined to native density.
    const webgl = scene.sys.game.renderer.type === Phaser.WEBGL;
    if (!webgl || key === 'mg-fry' || key.startsWith('fx-')) addCanvas(scene, key, draw());
    else addHiRes(scene, key, refine(draw()), 3);
  }
  for (const [key, draw] of Object.entries(TITLE_ART)) addCanvas(scene, key, draw());
  for (const [key, draw] of Object.entries(JOB_ART)) addCanvas(scene, key, draw());
  addCanvas(scene, 'ui-mgframe', minigameFrame());
  createAnimations(scene);
}

/** The carved wooden frame every minigame plays inside (drawn at 28,50; the play area is cut out). */
function minigameFrame(): HTMLCanvasElement {
  const W = 460;
  const H = 308;
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d')!;
  const rand = rng(4242);
  const r = WOOD_WARM;
  dither(ctx, 4, 6, 456, 302, 'rgba(12,6,2,0.75)', 0.5);
  fill(ctx, 0, 0, 456, 304, r[0]);
  fill(ctx, 2, 2, 452, 300, r[2]);
  // planks around the frame with grain
  for (let y = 2; y < 302; y += 12) {
    fill(ctx, 2, y, 452, 1, r[1]);
    grain(ctx, 4, y + 2, 448, 9, r[1], 14, rand);
    grain(ctx, 4, y + 2, 448, 9, r[3], 5, rand);
  }
  fill(ctx, 2, 2, 452, 2, r[4]);
  fill(ctx, 2, 4, 2, 296, r[3]);
  fill(ctx, 452, 4, 2, 298, r[1]);
  fill(ctx, 2, 299, 452, 3, r[1]);
  // title bar: darker inset strip
  fill(ctx, 7, 4, 442, 22, WOOD_DARK[0]);
  fill(ctx, 8, 5, 440, 20, WOOD_DARK[2]);
  fill(ctx, 8, 5, 440, 1, WOOD_DARK[1]);
  fill(ctx, 8, 24, 440, 1, WOOD_DARK[4]);
  grain(ctx, 10, 7, 436, 16, WOOD_DARK[1], 30, rand);
  // play area recess (transparent) with a bevelled lip
  fill(ctx, 9, 25, 438, 270, r[0]);
  fill(ctx, 10, 26, 436, 1, '#120a06');
  fill(ctx, 10, 293, 436, 1, r[4]);
  fill(ctx, 445, 27, 1, 266, r[3]);
  ctx.clearRect(12, 28, 432, 264);
  // brass corner plates and rivets
  for (const [cx, cy] of [[1, 1], [445, 1], [1, 293], [445, 293]]) {
    slab(ctx, cx, cy, 10, 10, BRASS);
    px(ctx, cx + 4, cy + 4, BRASS[0]);
    px(ctx, cx + 5, cy + 5, BRASS[4]);
  }
  for (let y = 40; y < 290; y += 28) {
    px(ctx, 5, y, BRASS[3]);
    px(ctx, 5, y + 1, r[0]);
    px(ctx, 450, y + 12, BRASS[3]);
    px(ctx, 450, y + 13, r[0]);
  }
  return canvas;
}

function addCanvas(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const texture = scene.textures.addCanvas(key, canvas);
  texture?.setFilter(Phaser.Textures.FilterMode.NEAREST);
}

/**
 * Registers a canvas drawn at `factor` times its logical size. The frame keeps the logical
 * size, so every existing position and scale still works, but the texture carries the extra detail.
 */
function addHiRes(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement, factor: number): void {
  addCanvas(scene, key, canvas);
  const frame = scene.textures.get(key).get();
  const w = canvas.width / factor;
  const h = canvas.height / factor;
  frame.cutWidth = w;
  frame.cutHeight = h;
  frame.width = w;
  frame.height = h;
  frame.halfWidth = Math.floor(w / 2);
  frame.halfHeight = Math.floor(h / 2);
  frame.centerX = Math.floor(w / 2);
  frame.centerY = Math.floor(h / 2);
  type Box = { w: number; h: number; r: number; b: number };
  const data = (frame as unknown as { data: { cut: Box; sourceSize: Box; spriteSourceSize: Box; radius: number } }).data;
  data.cut.w = w;
  data.cut.h = h;
  data.cut.r = w;
  data.cut.b = h;
  data.sourceSize.w = w;
  data.sourceSize.h = h;
  data.spriteSourceSize.w = w;
  data.spriteSourceSize.h = h;
  data.spriteSourceSize.r = w;
  data.spriteSourceSize.b = h;
  data.radius = 0.5 * Math.sqrt(w * w + h * h);
}

function registerSheet(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement, frameW: number, frameH: number): void {
  addCanvas(scene, key, canvas);
  const texture = scene.textures.get(key);
  const cols = Math.floor(canvas.width / frameW);
  const rows = Math.floor(canvas.height / frameH);
  let index = 0;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      texture.add(index, 0, x * frameW, y * frameH, frameW, frameH);
      index += 1;
    }
  }
}

function createAnimations(scene: Phaser.Scene): void {
  const specs = [
    { name: 'idle-down', row: 0, count: 2, rate: 2 },
    { name: 'idle-up', row: 1, count: 2, rate: 2 },
    { name: 'idle-side', row: 2, count: 2, rate: 2 },
    { name: 'walk-down', row: 3, count: 4, rate: 8 },
    { name: 'walk-up', row: 4, count: 4, rate: 8 },
    { name: 'walk-side', row: 5, count: 4, rate: 8 },
    { name: 'react', row: 6, count: 2, rate: 4 },
    { name: 'study', row: 7, count: 2, rate: 2 },
  ];
  for (const student of Object.keys(CHARACTERS)) {
    for (const mood of ['ok', 'tired', 'spent'] as Mood[]) {
      for (const spec of specs) {
        const key = animKeyFor(student, mood, spec.name);
        if (scene.anims.exists(key)) continue;
        const start = spec.row * 4;
        scene.anims.create({
          key,
          frames: scene.anims.generateFrameNumbers(sheetKeyFor(student, mood), { start, end: start + spec.count - 1 }),
          frameRate: spec.rate,
          repeat: -1,
        });
      }
    }
  }
  for (const id of ['professor', 'friend', 'coworker', 'student-a', 'student-b', 'student-c', 'grump']) {
    if (scene.anims.exists(`${id}-idle`)) continue;
    scene.anims.create({
      key: `${id}-idle`,
      frames: scene.anims.generateFrameNumbers(id, { start: 0, end: 1 }),
      frameRate: 2,
      repeat: -1,
    });
  }
  for (const student of Object.keys(CHARACTERS)) {
    const key = sleepKeyFor(student);
    if (scene.anims.exists(key)) continue;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(key, { start: 0, end: 1 }),
      frameRate: 1,
      repeat: -1,
    });
  }
}

function phonePortrait(): HTMLCanvasElement {
  const canvas = makeCanvas(40, 40);
  const ctx = canvas.getContext('2d')!;
  box(ctx, 1, 1, 38, 38, '#f7dfb9', '#2b1b10');
  box(ctx, 11, 5, 18, 30, '#2e3846', '#18110c');
  ctx.fillStyle = '#bfe3f7';
  ctx.fillRect(13, 8, 14, 21);
  // Notification badge
  box(ctx, 21, 9, 6, 6, '#e04f4f', '#24150b');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(23, 10, 2, 3);
  // Message lines
  ctx.fillStyle = '#3b5875';
  ctx.fillRect(15, 17, 10, 2);
  ctx.fillRect(15, 21, 8, 2);
  return canvas;
}

function glow(): HTMLCanvasElement {
  const canvas = makeCanvas(20, 20);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(255, 220, 140, 0.75)';
  ctx.beginPath();
  ctx.arc(10, 10, 7, 0, Math.PI * 2);
  ctx.fill();
  return canvas;
}
