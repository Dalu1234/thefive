import { addOutline, makeCanvas } from './pixel';

/** Small UI icons (HUD, chips, buttons) and the objective marker, drawn at 1x. */

function iconHeart(): HTMLCanvasElement {
  const canvas = makeCanvas(16, 16);
  const ctx = canvas.getContext('2d')!;
  const rows = [
    '..###..###..',
    '.##########.',
    '############',
    '############',
    '.##########.',
    '..########..',
    '...######...',
    '....####....',
    '.....##.....',
  ];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      if (row[x] === '#') {
        ctx.fillStyle = y < 3 && x < 5 ? '#ff9999' : '#e05353';
        ctx.fillRect(x + 2, y + 3, 1, 1);
      }
    }
  });
  addOutline(ctx, 16, 16, [36, 22, 12, 255]);
  return canvas;
}

function iconBolt(): HTMLCanvasElement {
  const canvas = makeCanvas(16, 16);
  const ctx = canvas.getContext('2d')!;
  // A hard zigzag: a slanted top, a crossbar jutting right, a thin tail to a sharp point.
  const rows = [
    '......######',
    '.....######.',
    '...######...',
    '..######....',
    '.###########',
    '.##########.',
    '.....#####..',
    '....#####...',
    '...####.....',
    '..###.......',
    '..##........',
    '.#..........',
  ];
  // 12 rows drawn at y 2..13, so the outline at 1 and 14 still leaves a transparent border.
  rows.forEach((row, y) => {
    const first = row.indexOf('#');
    const last = row.lastIndexOf('#');
    for (let x = 0; x < row.length; x += 1) {
      if (row[x] !== '#') continue;
      // lit from the top left, shaded down the right edge and under the crossbar
      let color = '#ffd152';
      if (x === first || y === 0) color = '#fff5b8';
      else if (x === last || y === 5) color = '#e8a03a';
      ctx.fillStyle = color;
      ctx.fillRect(x + 2, y + 2, 1, 1);
    }
  });
  addOutline(ctx, 16, 16, [36, 22, 12, 255]);
  return canvas;
}

function iconClock(): HTMLCanvasElement {
  const canvas = makeCanvas(16, 16);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6ec277';
  ctx.fillRect(4, 2, 8, 12);
  ctx.fillRect(2, 4, 12, 8);
  ctx.fillStyle = '#f8f2e4';
  ctx.fillRect(4, 4, 8, 8);
  ctx.fillStyle = '#2b1b10';
  ctx.fillRect(7, 5, 2, 4);
  ctx.fillRect(7, 8, 4, 2);
  addOutline(ctx, 16, 16, [36, 22, 12, 255]);
  return canvas;
}

/** Lightbulb: understanding. */
function iconLearn(): HTMLCanvasElement {
  const canvas = makeCanvas(16, 16);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8fc2ff';
  ctx.fillRect(5, 2, 6, 1);
  ctx.fillRect(4, 3, 8, 5);
  ctx.fillRect(5, 8, 6, 2);
  ctx.fillStyle = '#e8f3ff';
  ctx.fillRect(5, 4, 2, 2);
  ctx.fillStyle = '#4f7fc4';
  ctx.fillRect(10, 5, 2, 3);
  ctx.fillRect(9, 8, 2, 2);
  ctx.fillStyle = '#c9c2b4';
  ctx.fillRect(6, 10, 4, 1);
  ctx.fillRect(6, 12, 4, 1);
  ctx.fillStyle = '#8f8778';
  ctx.fillRect(6, 11, 4, 1);
  ctx.fillRect(7, 13, 2, 1);
  addOutline(ctx, 16, 16, [36, 22, 12, 255]);
  return canvas;
}

function iconBook(): HTMLCanvasElement {
  const canvas = makeCanvas(16, 16);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#b8683c';
  ctx.fillRect(2, 2, 12, 12);
  ctx.fillStyle = '#fff7e8';
  ctx.fillRect(4, 3, 9, 10);
  ctx.fillStyle = '#d94b43';
  ctx.fillRect(3, 2, 2, 12);
  ctx.fillStyle = '#8c6b4f';
  ctx.fillRect(6, 5, 5, 1);
  ctx.fillRect(6, 8, 5, 1);
  addOutline(ctx, 16, 16, [36, 22, 12, 255]);
  return canvas;
}

function iconSpeaker(on: boolean): HTMLCanvasElement {
  const canvas = makeCanvas(16, 16);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f6efe2';
  ctx.fillRect(2, 6, 3, 4);
  ctx.fillRect(5, 5, 2, 6);
  ctx.fillRect(7, 3, 2, 10);
  if (on) {
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(11, 5, 1, 6);
    ctx.fillRect(13, 4, 1, 8);
  } else {
    ctx.fillStyle = '#e05a47';
    ctx.fillRect(10, 5, 2, 2);
    ctx.fillRect(12, 7, 2, 2);
    ctx.fillRect(10, 9, 2, 2);
  }
  addOutline(ctx, 16, 16, [36, 22, 12, 255]);
  return canvas;
}

function iconFull(): HTMLCanvasElement {
  const canvas = makeCanvas(16, 16);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f6efe2';
  ctx.fillRect(2, 2, 4, 2);
  ctx.fillRect(2, 2, 2, 4);
  ctx.fillRect(10, 2, 4, 2);
  ctx.fillRect(12, 2, 2, 4);
  ctx.fillRect(2, 12, 4, 2);
  ctx.fillRect(2, 10, 2, 4);
  ctx.fillRect(10, 12, 4, 2);
  ctx.fillRect(12, 10, 2, 4);
  addOutline(ctx, 16, 16, [36, 22, 12, 255]);
  return canvas;
}

function marker(): HTMLCanvasElement {
  // One row taller and drawn a pixel lower than the art needs, so the outline never meets the canvas edge.
  const canvas = makeCanvas(14, 16);
  const ctx = canvas.getContext('2d')!;
  ctx.translate(0, 1);
  ctx.fillStyle = '#ffd152';
  ctx.fillRect(5, 1, 4, 4);
  ctx.fillRect(3, 5, 8, 3);
  ctx.fillRect(5, 8, 4, 2);
  ctx.fillRect(6, 10, 2, 2);
  ctx.fillStyle = '#fff8cf';
  ctx.fillRect(6, 2, 2, 3);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  addOutline(ctx, 14, 16, [36, 22, 12, 255]);
  return canvas;
}

function leaf(): HTMLCanvasElement {
  const canvas = makeCanvas(10, 8);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#74c67a';
  ctx.fillRect(2, 3, 6, 2);
  ctx.fillRect(3, 2, 4, 4);
  ctx.fillStyle = '#4c9557';
  ctx.fillRect(4, 3, 1, 3);
  return canvas;
}

export const HUD_ICONS: Record<string, () => HTMLCanvasElement> = {
  'icon-heart': iconHeart,
  'icon-bolt': iconBolt,
  'icon-clock': iconClock,
  'icon-book': iconBook,
  'icon-learn': iconLearn,
  'icon-on': () => iconSpeaker(true),
  'icon-off': () => iconSpeaker(false),
  'icon-full': iconFull,
  marker,
  leaf,
};
