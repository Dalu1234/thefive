import { BG_H, BG_W, disc, oval, outlined, R, rows, sheet, stripes } from './minigameArt';

/* ------------------------------------------------------------------ props */

function flask(): HTMLCanvasElement {
  const [c, x] = sheet(16, 18);
  R(x, 6, 0, 4, 2, '#c7ccd3');
  R(x, 6, 2, 4, 5, '#e8f4f8');
  rows(x, 1, 7, ['....######....', '...########...', '..##########..', '.############.', '##############', '##############', '##############', '.############.'], {
    '#': '#e8f4f8',
  });
  rows(x, 1, 10, ['..##########..', '.############.', '##############', '##############', '##############', '.############.'], {
    '#': '#7fd17a',
  });
  R(x, 4, 11, 2, 1, '#c3f0bd');
  R(x, 9, 13, 1, 1, '#c3f0bd');
  R(x, 7, 3, 1, 3, '#ffffff');
  return outlined(c, x);
}

function pipette(): HTMLCanvasElement {
  const [c, x] = sheet(12, 34);
  R(x, 2, 0, 8, 9, '#d94b43');
  R(x, 3, 1, 2, 6, '#f07a70');
  R(x, 1, 9, 10, 3, '#565b66');
  R(x, 3, 12, 6, 12, '#e8e2d6');
  R(x, 4, 13, 1, 10, '#ffffff');
  R(x, 4, 24, 4, 6, '#c7ccd3');
  R(x, 5, 30, 2, 4, '#c7ccd3');
  return outlined(c, x);
}

function plate(): HTMLCanvasElement {
  const [c, x] = sheet(22, 12);
  oval(x, 11, 6, 10.5, 5.5, '#f6f1e6');
  oval(x, 11, 6, 7, 3.5, '#e6dccb');
  R(x, 6, 4, 3, 1, '#ffffff');
  R(x, 13, 7, 2, 1, '#c79a6b');
  return outlined(c, x);
}

function cup(): HTMLCanvasElement {
  const [c, x] = sheet(16, 14);
  R(x, 1, 2, 10, 11, '#9fc6e8');
  R(x, 1, 2, 10, 2, '#c8e1f5');
  R(x, 2, 4, 2, 7, '#c8e1f5');
  R(x, 11, 4, 4, 1, '#9fc6e8');
  R(x, 14, 4, 1, 6, '#9fc6e8');
  R(x, 11, 9, 4, 1, '#9fc6e8');
  return outlined(c, x);
}

function cutlery(): HTMLCanvasElement {
  const [c, x] = sheet(14, 18);
  R(x, 2, 0, 1, 5, '#c7ccd3');
  R(x, 4, 0, 1, 5, '#c7ccd3');
  R(x, 6, 0, 1, 5, '#c7ccd3');
  R(x, 2, 5, 5, 2, '#c7ccd3');
  R(x, 3, 7, 3, 11, '#a3a9b3');
  R(x, 9, 0, 3, 9, '#e3e7ec');
  R(x, 9, 0, 1, 9, '#ffffff');
  R(x, 9, 9, 3, 9, '#8f5834');
  return outlined(c, x);
}

function shard(): HTMLCanvasElement {
  // One closed, angular piece of broken plate: lit facet, shadow facet, glint.
  const [c, x] = sheet(10, 8);
  rows(x, 0, 0, ['....hh....', '...h##s...', '..hh###s..', '..h####ss.', '.hh#####s.', '.h######ss', 'hh###sssss', '..ssss....'], {
    h: '#ffffff',
    '#': '#f6f1e6',
    s: '#cfc6b4',
  });
  return outlined(c, x);
}

function bell(): HTMLCanvasElement {
  const [c, x] = sheet(18, 14);
  R(x, 8, 0, 2, 2, '#e8b13c');
  oval(x, 9, 8, 7, 6, '#ffd152');
  x.clearRect(0, 8, 18, 6);
  R(x, 1, 8, 16, 2, '#e8b13c');
  R(x, 0, 10, 18, 3, '#6b4226');
  R(x, 5, 4, 2, 2, '#fff3b0');
  return outlined(c, x);
}

function key(): HTMLCanvasElement {
  const [c, x] = sheet(18, 10);
  disc(x, 4, 5, 3.6, '#ffd152');
  disc(x, 4, 5, 1.4, null);
  R(x, 7, 4, 10, 2, '#ffd152');
  R(x, 13, 6, 2, 2, '#ffd152');
  R(x, 16, 6, 1, 2, '#ffd152');
  R(x, 2, 2, 2, 1, '#fff3b0');
  return outlined(c, x);
}

function box(): HTMLCanvasElement {
  const [c, x] = sheet(18, 16);
  R(x, 0, 3, 18, 13, '#c9965a');
  R(x, 0, 3, 18, 3, '#ddb07a');
  R(x, 7, 3, 4, 13, '#e8d4b4');
  R(x, 2, 9, 4, 3, '#fffdf7');
  R(x, 2, 0, 14, 3, '#b07c44');
  return outlined(c, x);
}

function deskPhone(): HTMLCanvasElement {
  // Handset resting in its cradle above a body with a 3x2 keypad.
  const [c, x] = sheet(20, 14);
  R(x, 3, 1, 14, 2, '#d94b43');
  R(x, 0, 2, 5, 3, '#d94b43');
  R(x, 15, 2, 5, 3, '#d94b43');
  R(x, 4, 1, 12, 1, '#f07a70');
  R(x, 1, 2, 2, 1, '#f07a70');
  R(x, 0, 4, 5, 1, '#a83a33');
  R(x, 15, 4, 5, 1, '#a83a33');
  R(x, 2, 7, 16, 7, '#3b3b42');
  R(x, 3, 7, 14, 1, '#565b66');
  for (let r = 0; r < 2; r += 1) for (let i = 0; i < 3; i += 1) R(x, 5 + i * 4, 9 + r * 2, 2, 1, '#c7ccd3');
  return outlined(c, x);
}

function bulb(): HTMLCanvasElement {
  const [c, x] = sheet(12, 16);
  disc(x, 6, 5.5, 5, '#ffe066');
  R(x, 4, 10, 4, 2, '#ffe066');
  R(x, 4, 12, 4, 3, '#a3a9b3');
  R(x, 3, 3, 2, 2, '#fff8cf');
  return outlined(c, x);
}

function tube(): HTMLCanvasElement {
  const [c, x] = sheet(10, 16);
  R(x, 2, 0, 6, 13, '#e8f4f8');
  R(x, 3, 13, 4, 2, '#e8f4f8');
  R(x, 2, 7, 6, 6, '#7fd17a');
  R(x, 3, 13, 4, 2, '#7fd17a');
  R(x, 3, 1, 1, 10, '#ffffff');
  return outlined(c, x);
}

/* ------------------------------------------------------------- backgrounds */

function bgLab(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  R(x, 0, 0, BG_W, BG_H, '#dfe8ea');
  for (let py = 0; py < 56; py += 8) R(x, 0, py, BG_W, 1, '#cfdadd');
  // window
  R(x, 98, 6, 38, 26, '#8a98a3');
  R(x, 100, 8, 34, 22, '#bfe3f7');
  R(x, 116, 8, 2, 22, '#8a98a3');
  R(x, 100, 24, 34, 6, '#9bd09a');
  // shelves of bottles
  for (const sy of [14, 30]) {
    R(x, 6, sy, 80, 2, '#8a98a3');
    for (let px = 10; px < 82; px += 9) {
      const color = ['#7fd17a', '#f29bb5', '#9fd0f0', '#ffd152', '#c7a3e8'][(px + sy) % 5];
      R(x, px, sy - 7, 5, 7, color);
      R(x, px + 1, sy - 9, 3, 2, '#c7ccd3');
    }
  }
  // poster
  R(x, 60, 36, 22, 14, '#fffdf7');
  disc(x, 66, 43, 3, '#9fd0f0');
  disc(x, 75, 43, 3, '#f29bb5');
  // bench
  R(x, 0, 56, BG_W, 32, '#5c6670');
  R(x, 0, 56, BG_W, 4, '#7a8590');
  R(x, 0, 56, BG_W, 1, '#a3adb7');
  for (let px = 8; px < BG_W; px += 24) R(x, px, 62, 1, 26, '#4a535c');
  // microscope
  R(x, 8, 44, 10, 12, '#3b3b42');
  R(x, 10, 38, 4, 8, '#565b66');
  R(x, 6, 54, 14, 2, '#2b2b30');
  return c;
}

function bgDish(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  R(x, 0, 0, BG_W, BG_H, '#c9d6d9');
  for (let py = 0; py < 48; py += 6) {
    for (let px = (py / 6) % 2 === 0 ? 0 : 6; px < BG_W; px += 12) R(x, px, py, 1, 6, '#b5c4c8');
    R(x, 0, py, BG_W, 1, '#b5c4c8');
  }
  // steam vents and pipes
  R(x, 0, 6, BG_W, 3, '#8a98a3');
  R(x, 30, 9, 3, 16, '#8a98a3');
  R(x, 104, 9, 3, 16, '#8a98a3');
  R(x, 24, 24, 16, 6, '#a3adb7');
  R(x, 98, 24, 16, 6, '#a3adb7');
  // sign
  R(x, 52, 14, 40, 12, '#2f3b36');
  R(x, 55, 18, 34, 1, '#ffd152');
  R(x, 55, 21, 24, 1, '#e8e2d6');
  // belt rails
  R(x, 0, 38, BG_W, 3, '#565b66');
  R(x, 0, 41, BG_W, 12, '#3b3b42');
  R(x, 0, 53, BG_W, 3, '#565b66');
  // floor + bins zone
  R(x, 0, 56, BG_W, 32, '#8f9ba3');
  for (let px = 0; px < BG_W; px += 8) R(x, px, 56, 1, 32, '#7a868e');
  R(x, 0, 56, BG_W, 2, '#a3adb7');
  return c;
}

function bgFrontDesk(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  stripes(x, 0, 58, '#e3d5ef', '#d6c5e6', 7);
  // mail cubbies
  R(x, 4, 6, 40, 30, '#8f5834');
  for (let cy = 0; cy < 4; cy += 1) {
    for (let cx = 0; cx < 5; cx += 1) {
      R(x, 6 + cx * 8, 8 + cy * 7, 6, 5, '#5a3620');
      if ((cx + cy) % 3 === 0) R(x, 7 + cx * 8, 10 + cy * 7, 4, 3, '#fffdf7');
    }
  }
  // key board
  R(x, 52, 8, 30, 22, '#b8743a');
  for (let ky = 0; ky < 3; ky += 1) {
    for (let kx = 0; kx < 4; kx += 1) {
      R(x, 56 + kx * 7, 12 + ky * 6, 1, 2, '#2b1b10');
      if ((kx + ky) % 2 === 0) R(x, 55 + kx * 7, 14 + ky * 6, 3, 2, '#ffd152');
    }
  }
  // bulletin board with flyers
  R(x, 92, 6, 46, 30, '#c9965a');
  R(x, 95, 9, 12, 10, '#fffdf7');
  R(x, 110, 9, 12, 14, '#9fd0f0');
  R(x, 125, 10, 10, 9, '#f29bb5');
  R(x, 97, 22, 10, 10, '#ffe066');
  R(x, 112, 25, 20, 8, '#fffdf7');
  R(x, 114, 27, 14, 1, '#d94b43');
  // counter
  R(x, 0, 58, BG_W, 30, '#6b4f8a');
  R(x, 0, 58, BG_W, 4, '#8a6db0');
  R(x, 0, 58, BG_W, 1, '#b39ad6');
  for (let px = 10; px < BG_W; px += 20) R(x, px, 64, 1, 24, '#56406f');
  return c;
}

function bgTutor(): HTMLCanvasElement {
  const [c, x] = sheet(BG_W, BG_H);
  R(x, 0, 0, BG_W, BG_H, '#e6efd9');
  for (let px = 0; px < BG_W; px += 10) R(x, px, 0, 1, 56, '#d8e4c7');
  // whiteboard
  R(x, 8, 6, 58, 32, '#a3adb7');
  R(x, 10, 8, 54, 28, '#fbfdff');
  R(x, 14, 12, 20, 1, '#4f6fb8');
  R(x, 14, 16, 30, 1, '#4f6fb8');
  R(x, 14, 20, 16, 1, '#d94b43');
  R(x, 14, 26, 26, 1, '#4fae5b');
  // sign
  R(x, 80, 8, 52, 12, '#2f4a3a');
  R(x, 84, 12, 30, 1, '#ffd152');
  R(x, 84, 15, 40, 1, '#e8e2d6');
  // plant and shelf
  R(x, 82, 32, 50, 3, '#8f5834');
  for (let px = 86; px < 128; px += 7) R(x, px, 24, 5, 8, ['#d94b43', '#4f8bc9', '#e8b13c', '#7dbf87'][(px / 7) % 4 | 0]);
  disc(x, 138, 44, 5, '#6ec277');
  R(x, 135, 48, 6, 6, '#b8743a');
  // table
  R(x, 0, 56, BG_W, 32, '#c9965a');
  R(x, 0, 56, BG_W, 3, '#ddb07a');
  for (let px = 12; px < BG_W; px += 22) R(x, px, 60, 1, 28, '#b07c44');
  return c;
}

export const JOB_ART: Record<string, () => HTMLCanvasElement> = {
  'job-flask': flask,
  'job-pipette': pipette,
  'job-tube': tube,
  'job-plate': plate,
  'job-cup': cup,
  'job-fork': cutlery,
  'job-shard': shard,
  'job-bell': bell,
  'job-key': key,
  'job-box': box,
  'job-phone': deskPhone,
  'job-bulb': bulb,
  'mgbg-lab': bgLab,
  'mgbg-dish': bgDish,
  'mgbg-frontdesk': bgFrontDesk,
  'mgbg-tutor': bgTutor,
};
