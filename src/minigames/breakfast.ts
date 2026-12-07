import Phaser from 'phaser';
import { audio } from '../systems/AudioSystem';
import { Kit, type Rank } from './kit';
import { ICON_PAD } from '../art/minigameArt';

/** Eat breakfast: time the egg flip on a sweeping meter, then hold to pour coffee up to the line. */
export function playBreakfast(k: Kit): void {
  k.bg('mgbg-kitchen');
  const pan = k.img('mg-pan', 170, 268, 3, 3);
  const egg = k.img('mg-egg-raw', 158, 266, 3, 5);
  const pot = k.img('mg-pot', 418, 150, 3, 6);
  const mugG = k.gfx(4);
  const meter = k.gfx(7);
  const needle = k.add(k.scene.add.rectangle(170, 320, 5, 22, 0xfff8eb).setStrokeStyle(2, 0x2b1b10), 8);
  const meterLabels = [
    k.txt(84, 302, 'runny', 9, '#fff8eb').setStroke('#2b1b10', 3),
    k.txt(256, 302, 'crispy', 9, '#fff8eb').setStroke('#2b1b10', 3),
  ];
  const stream = k.add(k.scene.add.rectangle(362, 170, 6, 10, 0x5a3420).setOrigin(0.5, 0).setVisible(false), 5);
  void pan;

  const M = { x: 70, w: 200, y: 320 };
  meter.fillStyle(0x2b1b10, 1);
  meter.fillRect(M.x - 3, M.y - 10, M.w + 6, 20);
  meter.fillStyle(0xc96a5a, 1);
  meter.fillRect(M.x, M.y - 7, M.w, 14);
  meter.fillStyle(0xe8b13c, 1);
  meter.fillRect(M.x + M.w * 0.28, M.y - 7, M.w * 0.44, 14);
  meter.fillStyle(0x6ec277, 1);
  meter.fillRect(M.x + M.w * 0.42, M.y - 7, M.w * 0.16, 14);
  meter.fillStyle(0xffffff, 0.35);
  meter.fillRect(M.x, M.y - 7, M.w, 3);

  const MUG = { x: 324, y: 200, w: 60, h: 98 };
  const LINE = 0.8;
  let level = 0;
  let pouring = false;
  let phase: 'egg' | 'flipping' | 'coffee' | 'done' = 'egg';
  let t = 0;
  let sizzle = 0;
  let pourTick = 0;
  let eggRank: Rank = 2;
  let spilled = false;

  const drawMug = () => {
    mugG.clear();
    const { x, y, w, h } = MUG;
    mugG.fillStyle(0x2b1b10, 1);
    mugG.fillRect(x - 3, y, w + 6, h + 3);
    mugG.fillRect(x + w + 3, y + 22, 18, 48);
    mugG.fillStyle(0xe6f3f8, 1);
    mugG.fillRect(x, y, w, h);
    mugG.fillRect(x + w + 3, y + 25, 12, 42);
    mugG.fillStyle(0x2b1b10, 1);
    mugG.fillRect(x + w + 3, y + 31, 6, 30);
    const fillH = Math.round((h - 6) * Math.min(1, level));
    if (fillH > 0) {
      mugG.fillStyle(0x5a3420, 1);
      mugG.fillRect(x + 3, y + h - 3 - fillH, w - 6, fillH);
      mugG.fillStyle(0xc79a6b, 1);
      mugG.fillRect(x + 3, y + h - 3 - fillH, w - 6, Math.min(4, fillH));
    }
    mugG.fillStyle(0xffffff, 0.55);
    mugG.fillRect(x + 6, y + 6, 4, h - 18);
    const ly = y + h - 3 - Math.round((h - 6) * LINE);
    mugG.fillStyle(0xd94b43, 1);
    for (let dx = -10; dx < w + 4; dx += 8) mugG.fillRect(x + dx, ly, 5, 2);
  };
  drawMug();
  const lineLabel = k.txt(MUG.x - 40, MUG.y + MUG.h - 3 - Math.round((MUG.h - 6) * LINE), 'fill line ▸', 9, '#d94b43').setStroke('#fff8eb', 3);
  lineLabel.setAlpha(0.35);

  const flip = () => {
    if (phase !== 'egg') return;
    phase = 'flipping';
    const pos = (needle.x - M.x) / M.w;
    const off = Math.abs(pos - 0.5);
    let verdict: string;
    if (off < 0.08) {
      eggRank = 3;
      verdict = 'PERFECT FLIP!';
    } else if (off < 0.22) {
      eggRank = 2;
      verdict = 'Nice flip!';
    } else {
      eggRank = 1;
      verdict = pos < 0.5 ? 'A little runny...' : 'Extra crispy!';
    }
    audio.play('whoosh');
    if (eggRank === 3) k.burst(egg.x, egg.y - 20, 'fx-spark', 10, 46);
    k.pop(egg.x, egg.y - 70, verdict, eggRank === 3 ? '#ffd152' : '#fff8eb', 14);
    if (eggRank === 1) k.after(300, () => k.slip(egg.x, egg.y - 40, 'sad-egg'));
    const startY = egg.y;
    k.tween({
      targets: egg,
      y: startY - 80,
      angle: 180,
      duration: 260,
      ease: 'Quad.Out',
      onComplete: () => {
        egg.setTexture('mg-egg-cooked');
        if (eggRank === 1 && pos > 0.5) egg.setTint(0xd9b48a);
        k.tween({
          targets: egg,
          y: startY,
          angle: 360,
          duration: 260,
          ease: 'Quad.In',
          onComplete: () => {
            audio.play('sizzle');
            k.shake(0.004, 80);
            k.after(500, startCoffee);
          },
        });
      },
    });
  };

  const startCoffee = () => {
    phase = 'coffee';
    meter.setVisible(false);
    needle.setVisible(false);
    meterLabels.forEach((label) => label.setVisible(false));
    lineLabel.setAlpha(1);
    k.setGoal('Hold to pour. Let go at the red line.');
    k.setCount('2 / 2');
    k.pop(MUG.x + 30, MUG.y - 22, 'Hold to pour!', '#ffd152', 13);
  };

  const finishCoffee = () => {
    if (phase !== 'coffee' || level < 0.5) return;
    phase = 'done';
    pouring = false;
    stream.setVisible(false);
    k.tween({ targets: pot, angle: 0, duration: 200 });
    let coffeeRank: Rank;
    let verdict: string;
    const off = Math.abs(level - LINE);
    if (spilled) {
      coffeeRank = 1;
      verdict = 'Oops, spilled a little!';
    } else if (off < 0.05) {
      coffeeRank = 3;
      verdict = 'PERFECT POUR!';
      k.burst(MUG.x + MUG.w / 2, MUG.y, 'fx-spark', 10, 46);
    } else if (off < 0.12) {
      coffeeRank = 2;
      verdict = 'Good pour!';
    } else {
      coffeeRank = 1;
      verdict = level < LINE ? 'A bit light.' : 'Almost overflowing!';
    }
    audio.play(coffeeRank === 3 ? 'star' : 'pop');
    k.pop(MUG.x + 30, MUG.y - 24, verdict, coffeeRank === 3 ? '#ffd152' : '#fff8eb', 14);
    if (spilled) k.slip(MUG.x + 30, MUG.y + 40, 'spilled-coffee');
    else if (coffeeRank === 1 && level < LINE) k.slip(MUG.x + 30, MUG.y + 40, 'weak-coffee');
    const toastPiece = k.img('mg-toast', 250, 360, 3, 6);
    k.after(450, () => {
      audio.play('pop');
      k.tween({ targets: toastPiece, y: 252, duration: 380, ease: 'Back.Out' });
      k.pop(250, 210, "Toast's up!", '#fff8eb', 12);
    });
    const total = eggRank + coffeeRank;
    const rank: Rank = total >= 6 ? 3 : total >= 4 ? 2 : 1;
    k.after(1250, () => k.finish(rank, 'Breakfast served!', 'A real meal before class'));
  };

  k.onTick((dt) => {
    t += dt;
    if (phase === 'egg') {
      const pos = 0.5 + 0.5 * Math.sin(t * 3.1);
      needle.x = M.x + pos * M.w;
      sizzle -= dt;
      if (sizzle <= 0) {
        sizzle = 0.4;
        audio.play('sizzle');
        if (!k.reduced) k.tween({ targets: egg, scaleY: 3.15, duration: 80, yoyo: true });
      }
    }
    if (phase === 'coffee' && pouring) {
      level += dt * 0.36;
      pourTick -= dt;
      if (pourTick <= 0) {
        pourTick = 0.09;
        audio.play('pour');
      }
      const surface = MUG.y + MUG.h - 3 - (MUG.h - 6) * Math.min(1, level);
      stream.setPosition(362, 168);
      stream.height = Math.max(4, surface - 168);
      stream.setVisible(true);
      if (level >= 1.02) {
        spilled = true;
        level = 1;
        k.shake(0.005, 120);
        for (let i = 0; i < 4; i += 1) {
          const drip = k.add(k.scene.add.rectangle(MUG.x + 6 + i * 16, MUG.y + 4, 5, 8, 0x5a3420), 6);
          k.tween({ targets: drip, y: MUG.y + MUG.h + 6, duration: 300 + i * 60 });
        }
        finishCoffee();
      }
      drawMug();
    }
  });

  const press = () => {
    if (phase === 'egg') flip();
    else if (phase === 'coffee') {
      pouring = true;
      k.tween({ targets: pot, angle: -38, duration: 140 });
    }
  };
  const release = () => {
    if (phase !== 'coffee' || !pouring) return;
    pouring = false;
    stream.setVisible(false);
    k.tween({ targets: pot, angle: -12, duration: 140 });
    if (level >= 0.5) finishCoffee();
    else k.pop(MUG.x + 30, MUG.y - 22, 'Keep pouring...', '#fff8eb', 11);
  };
  k.onDown(() => press());
  k.onUp(() => release());
  k.onKey((code) => {
    if (Kit.isAction(code)) press();
  });
  k.onKeyUp((code) => {
    if (Kit.isAction(code)) release();
  });

  k.setGoal('Tap when the needle is in the green.');
  k.setCount('1 / 2');
  void k.intro('FLIP!', 'Tap when the needle hits green.');
}

interface Clutter {
  sprite: Phaser.GameObjects.Image;
  need?: string;
  found?: boolean;
  covers?: string;
  moved?: boolean;
}

const NEEDS: Array<{ id: string; key: string; label: string; x: number; y: number }> = [
  { id: 'laptop', key: 'mg-laptop', label: 'Laptop', x: 120, y: 150 },
  { id: 'id', key: 'mg-id', label: 'Student ID', x: 296, y: 120 },
  { id: 'keys', key: 'mg-keys', label: 'Keys', x: 212, y: 282 },
  { id: 'charger', key: 'mg-charger', label: 'Charger', x: 330, y: 272 },
];

const JUNK: Array<{ key: string; x: number; y: number; angle: number; covers?: string; quip: string }> = [
  { key: 'mg-hoodie', x: 142, y: 170, angle: -12, covers: 'laptop', quip: 'Just a hoodie.' },
  { key: 'mg-pizza', x: 318, y: 140, angle: 8, covers: 'id', quip: "Last night's pizza..." },
  { key: 'mg-sock', x: 188, y: 266, angle: 22, covers: 'keys', quip: 'A sock?!' },
  { key: 'mg-book', x: 228, y: 298, angle: -6, covers: 'keys', quip: 'Not now, textbook.' },
  { key: 'mg-headphones', x: 344, y: 286, angle: 10, covers: 'charger', quip: 'Headphones. Close!' },
  { key: 'mg-paper', x: 312, y: 250, angle: 0, covers: 'charger', quip: 'Old notes.' },
  { key: 'mg-banana', x: 236, y: 180, angle: 30, quip: 'A banana. Hmm.' },
  { key: 'mg-can', x: 84, y: 288, angle: -18, quip: 'Empty can.' },
  { key: 'mg-paper', x: 96, y: 222, angle: 0, quip: 'Crumpled draft.' },
  { key: 'mg-sock', x: 360, y: 196, angle: -30, quip: 'The other sock!' },
];

/** Rush to class: dig the four essentials out of a messy room before the bus leaves. */
export function playRush(k: Kit): void {
  k.bg('mgbg-floor');
  const items: Clutter[] = [];
  for (const need of NEEDS) {
    items.push({ sprite: k.img(need.key, need.x, need.y, 3, 5), need: need.id });
  }
  JUNK.forEach((junk, i) => {
    const sprite = k.img(junk.key, junk.x, junk.y, 3, 8 + i * 0.1).setAngle(junk.angle);
    sprite.setData('quip', junk.quip);
    items.push({ sprite, covers: junk.covers });
  });

  // checklist
  const list = k.gfx(9);
  list.fillStyle(0x2b1b10, 1);
  list.fillRect(386, 82, 84, 256);
  list.fillStyle(0xfff6e5, 1);
  list.fillRect(388, 84, 80, 252);
  list.fillStyle(0xcfe0ef, 1);
  for (let y = 110; y < 330; y += 14) list.fillRect(390, y, 76, 1);
  k.txt(428, 96, 'GRAB:', 12, '#7a4424', undefined, 10);
  const rows = NEEDS.map((need, i) => {
    const y = 128 + i * 44;
    // The list is narrow: fit each icon (outline in, clear margin out) to 28x28 so it never runs into its label.
    const icon = k.img(need.key, 405, y, 1.5, 10).setAlpha(0.85);
    const margin = 2 * (ICON_PAD - 1);
    icon.setScale(Math.min(1.5, 28 / (Math.max(icon.width, icon.height) - margin)));
    const label = k.txt(444, y, need.label, 9, '#2b1b10', 46, 10).setAlign('center');
    const tick = k.img('mg-check', 405, y, 2, 11).setVisible(false);
    return { icon, label, tick, y };
  });

  const timeLimit = 18;
  let left = timeLimit;
  let found = 0;
  let late = false;
  const bar = k.gfx(10);
  const barLabel = k.txt(428, 318, 'Bus leaves in', 8, '#6e472b', undefined, 10);
  const drawBar = () => {
    bar.clear();
    bar.fillStyle(0x2b1b10, 1);
    bar.fillRect(394, 326, 68, 8);
    const ratio = Math.max(0, left / timeLimit);
    bar.fillStyle(ratio > 0.5 ? 0x6ec277 : ratio > 0.2 ? 0xe8b13c : 0xd94b43, 1);
    bar.fillRect(395, 327, Math.round(66 * ratio), 6);
  };
  drawBar();

  const collect = (item: Clutter) => {
    if (item.found || !item.need) return;
    item.found = true;
    found += 1;
    const idx = NEEDS.findIndex((n) => n.id === item.need);
    const row = rows[idx];
    audio.play('coin');
    k.burst(item.sprite.x, item.sprite.y, 'fx-spark', 8, 40);
    k.pop(item.sprite.x, item.sprite.y - 36, `${NEEDS[idx].label}!`, '#ffd152', 13);
    item.sprite.setDepth(item.sprite.depth + 30);
    k.tween({
      targets: item.sprite,
      x: row.icon.x,
      y: row.icon.y,
      scale: row.icon.scale,
      angle: 360,
      duration: 420,
      ease: 'Cubic.InOut',
      onComplete: () => {
        item.sprite.setVisible(false);
        row.tick.setVisible(true);
        row.label.setColor('#4fae5b');
        audio.play('pop');
        if (!k.reduced) k.tween({ targets: row.tick, scale: 2.6, duration: 90, yoyo: true });
      },
    });
    k.setCount(`${found} / ${NEEDS.length}`);
    if (found >= NEEDS.length) {
      const ratio = left / timeLimit;
      const rank: Rank = late ? 1 : ratio > 0.45 ? 3 : ratio > 0.15 ? 2 : 1;
      k.after(650, () =>
        k.finish(rank, late ? 'Made it... barely' : 'Out the door!', late ? 'Sprinting for the bus' : `${Math.ceil(left)}s to spare`),
      );
    }
  };

  const shove = (item: Clutter) => {
    const dir = item.sprite.x < 220 ? -1 : 1;
    item.moved = true;
    audio.play('whoosh');
    k.pop(item.sprite.x, item.sprite.y - 30, String(item.sprite.getData('quip')), '#fff8eb', 10);
    item.sprite.setDepth(item.sprite.depth - 6);
    k.tween({
      targets: item.sprite,
      x: Phaser.Math.Clamp(item.sprite.x + dir * (50 + Math.random() * 20), 60, 340),
      y: Phaser.Math.Clamp(item.sprite.y + (Math.random() * 50 - 25), 100, 330),
      angle: item.sprite.angle + dir * 40,
      duration: 260,
      ease: 'Cubic.Out',
    });
  };

  const topAt = (x: number, y: number): Clutter | null => {
    const sorted = items.filter((it) => it.sprite.visible && !it.found).sort((a, b) => b.sprite.depth - a.sprite.depth);
    for (const it of sorted) {
      const b = it.sprite.getBounds();
      const pad = it.need ? 6 : -8;
      if (x >= b.x - pad && x <= b.right + pad && y >= b.y - pad && y <= b.bottom + pad) return it;
    }
    return null;
  };

  k.onDown((x, y) => {
    if (x > 384) return;
    const it = topAt(x, y);
    if (!it) return;
    if (it.need) collect(it);
    else if (!it.moved) shove(it);
    else {
      audio.play('flip');
      k.tween({ targets: it.sprite, angle: it.sprite.angle + 12, duration: 70, yoyo: true });
    }
  });
  k.onKey((code) => {
    if (!Kit.isAction(code)) return;
    const next = items.find((it) => it.need && !it.found);
    if (!next) return;
    items.filter((it) => it.covers === next.need && !it.moved).forEach(shove);
    k.after(200, () => collect(next));
  });

  k.onTick((dt) => {
    if (found >= NEEDS.length) return;
    left -= dt;
    drawBar();
    if (left <= 0 && !late) {
      late = true;
      barLabel.setText('LEAVING NOW!');
      barLabel.setColor('#d94b43');
      k.pop(214, 200, 'Running late!', '#ff8a80', 16);
      k.slip(214, 220, 'missed-bus');
      // Whatever is still missing gets grabbed on the way out, and each one costs.
      items.filter((it) => it.need && !it.found).forEach((it, i) =>
        k.after(250 + i * 220, () => {
          k.slip(it.sprite.x, it.sprite.y, 'panic-grab');
          collect(it);
        }),
      );
    }
  });

  k.setGoal('Tap the clutter to find your stuff.');
  k.setCount(`0 / ${NEEDS.length}`);
  void k.intro('FIND IT!', 'Laptop, ID, keys, charger.');
}
