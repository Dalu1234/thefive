import Phaser from 'phaser';
import { audio } from '../systems/AudioSystem';
import { AREA, Kit, type Rank } from './kit';
import { ICON_PAD } from '../art/minigameArt';

type Item = 'latte' | 'mocha' | 'tea' | 'croissant';

/** Menu items show at up to 2x, but never wider than 38 or taller than 38 (outline in, clear margin out). */
function fitItem(icon: Phaser.GameObjects.Image): Phaser.GameObjects.Image {
  const margin = 2 * (ICON_PAD - 1);
  return icon.setScale(Math.min(2, 38 / (icon.width - margin), 38 / (icon.height - margin)));
}
/** A mocha is a latte with chocolate in it: same cup, a shade darker. Read the colour. */
const MOCHA_TINT = 0xc08462;
const STATIONS: Array<{ item: Item; key: string; label: string; x: number; tint?: number }> = [
  { item: 'latte', key: 'mg-latte', label: 'Latte', x: 94 },
  { item: 'mocha', key: 'mg-latte', label: 'Mocha', x: 202, tint: MOCHA_TINT },
  { item: 'tea', key: 'mg-tea', label: 'Tea', x: 310 },
  { item: 'croissant', key: 'mg-croissant', label: 'Croissant', x: 418 },
];
const stationOf = (item: Item) => STATIONS.find((s) => s.item === item)!;

interface Guest {
  look: string;
  order: Item[];
  angry?: boolean;
}

/** Starts gentle (one at a time, short orders) and ends as a two-counter rush of three-item orders. */
const GUESTS: Guest[] = [
  { look: 'student-a', order: ['latte'] },
  { look: 'student-c', order: ['croissant', 'tea'] },
  { look: 'student-b', order: ['mocha', 'latte'] },
  { look: 'professor', order: ['tea', 'tea'] },
  { look: 'grump', order: ['latte', 'mocha', 'croissant'], angry: true },
  { look: 'student-a', order: ['mocha', 'mocha'] },
  { look: 'student-c', order: ['latte', 'croissant', 'mocha'] },
  { look: 'student-b', order: ['tea', 'latte', 'mocha'] },
  { look: 'professor', order: ['mocha', 'latte', 'latte'] },
  { look: 'student-a', order: ['croissant', 'mocha', 'tea'] },
];
/** Seconds after the last arrival before the next guest may take a free spot: the rush closes the gap. */
const ARRIVAL_GAP = [0, 3, 2.5, 1.5, 1, 0.5, 0, 0, 0, 0];

/** [before, censored word, after]. The middle part is drawn as scrambling grawlix on a censor bar. */
const RANTS: Array<[string, string, string]> = [
  ['I have been waiting', '#@$%&!', 'FOREVER!'],
  ['Is this', '%&*#!', 'DECAF?!'],
  ['Get me your', '$#@%!', 'MANAGER!'],
  ['I have a', '&%#@!', 'meeting in FIVE minutes!'],
  ['Do you know who', '#$%!', 'I AM?!'],
  ['Worst', '@#$%&!', 'café in Maryland!'],
];
const GRAWLIX = '#@$%&*!?';

const SPOTS = [160, 340];
const FEET_Y = 296;
const BUBBLE_Y = 118;
const ANGRY_PATIENCE = 6;
/** After the first "Hello...?" a customer gives you this share of their patience back, then walks out. */
const GRACE = 0.4;
/**
 * Patience bars drain this many times faster than real seconds (so a 7 s bar empties in 5),
 * and a little faster again as the rush builds.
 */
const DRAIN = 1.4;
const DRAIN_RAMP = 0.03;
/** Seconds of patience a wrong item costs whoever was waiting longest. */
const WRONG_COST = 1.5;

/** Patience shrinks through the shift; longer orders get a little more. */
const patienceFor = (index: number, items: number) => Math.max(3, 7 - index * 0.5) + (items - 1) * 0.8;

interface Customer {
  sprite: Phaser.GameObjects.Sprite;
  index: number;
  order: Item[];
  done: boolean[];
  spot: number;
  angry: boolean;
  patience: number;
  max: number;
  sighed: boolean;
  ranted: boolean;
  ready: boolean;
  finished: boolean;
  bubbleX: number;
  bubbleW: number;
  bubble?: Phaser.GameObjects.Graphics;
  icons: Phaser.GameObjects.Image[];
}

/** Café shift: two counter spots, look-alike drinks, and patience that runs out faster as the rush builds. */
export function playBarista(k: Kit): void {
  k.bg('mgbg-cafe');
  k.bg('mgbg-counter', 6);
  const shape = k.add(k.scene.make.graphics({}, false), 0);
  shape.fillStyle(0xffffff, 1);
  shape.fillRect(AREA.x, AREA.y, AREA.w, AREA.h);
  const mask = shape.createGeometryMask();

  const itemIcon = (item: Item, x: number, y: number, depth: number) => {
    const st = stationOf(item);
    const icon = fitItem(k.img(st.key, x, y, 2, depth));
    if (st.tint) icon.setTint(st.tint);
    return icon;
  };

  const stationG = k.gfx(7);
  STATIONS.forEach((st, i) => {
    stationG.fillStyle(0x2b1b10, 1);
    stationG.fillRect(st.x - 51, 294, 102, 44);
    stationG.fillStyle(0xfff3d6, 1);
    stationG.fillRect(st.x - 49, 296, 98, 40);
    stationG.fillStyle(0xffffff, 0.7);
    stationG.fillRect(st.x - 48, 297, 96, 3);
    itemIcon(st.item, st.x - 25, 316, 8);
    k.txt(st.x + 20, 312, st.label, st.label.length > 6 ? 9 : 11, '#2b1b10', undefined, 8);
    k.txt(st.x + 20, 326, `[${i + 1}]`, 8, '#9b7b5b', undefined, 8);
  });
  const tipsText = k.txt(426, 204, '$0', 12, '#4fae5b', undefined, 8).setStroke('#fff8eb', 3);
  const patienceG = k.gfx(11);

  const rantG = k.gfx(13);
  const rantBefore = k.txt(0, 98, '', 11, '#2b1b10', undefined, 14);
  const rantCurse = k.txt(0, 98, '', 12, '#ffe066', undefined, 15).setBackgroundColor('#1a1008').setPadding(4, 1, 4, 1);
  const rantAfter = k.txt(0, 98, '', 11, '#2b1b10', undefined, 14);
  const rantParts = [rantG, rantBefore, rantCurse, rantAfter];
  rantParts.forEach((part) => part.setVisible(false));
  let rantLeft = 0;
  let scrambleIn = 0;
  let rantIndex = 0;

  const spots: Array<Customer | null> = [null, null];
  let next = 0;
  let sinceArrival = 0;
  let served = 0;
  let lost = 0;
  let resolved = 0;
  let mistakes = 0;
  let waits = 0;
  let tips = 0;
  let lastStation = -1;
  let ended = false;

  const scramble = (length: number) =>
    Array.from({ length }, () => GRAWLIX[Math.floor(Math.random() * GRAWLIX.length)]).join('');

  const hideRant = () => {
    rantLeft = 0;
    rantParts.forEach((part) => part.setVisible(false));
    spots.forEach((c) => {
      if (c?.angry && !c.finished) c.sprite.setTint(0xffd0c4);
    });
  };

  const rant = (c: Customer) => {
    const [before, curse, after] = RANTS[rantIndex % RANTS.length];
    rantIndex += 1;
    rantBefore.setText(before);
    rantCurse.setText(curse);
    rantAfter.setText(after);
    const gap = 6;
    const total = rantBefore.width + rantCurse.width + rantAfter.width + gap * 2;
    let x = 256 - total / 2;
    for (const part of [rantBefore, rantCurse, rantAfter]) {
      part.setX(Math.round(x + part.width / 2));
      x += part.width + gap;
    }
    const left = Math.round(256 - total / 2 - 12);
    const w = Math.round(total + 24);
    rantG.clear();
    rantG.fillStyle(0xd93b30, 1);
    rantG.fillRect(left - 2, 84, w + 4, 30);
    for (let sx = left + 6; sx < left + w - 6; sx += 18) {
      rantG.fillTriangle(sx, 84, sx + 9, 84, sx + 4, 78);
      rantG.fillTriangle(sx + 9, 114, sx + 18, 114, sx + 13, 120);
    }
    rantG.fillTriangle(c.sprite.x - 8, 113, c.sprite.x + 6, 113, c.sprite.x + 12, 124);
    rantG.fillStyle(0xfffdf7, 1);
    rantG.fillRect(left, 86, w, 26);
    rantParts.forEach((part) => part.setVisible(true));
    rantLeft = 1.9;
    scrambleIn = 0;
    audio.play('grumble');
    k.scene.time.delayedCall(140, () => audio.play('bleep'));
    k.shake(0.007, 180);
    c.sprite.setTint(0xff8f80);
    const vein = k.img('emote-angry', c.sprite.x + 36, c.sprite.y - 116, 2.5, 12);
    k.tween({ targets: vein, scale: 3, duration: 90, yoyo: true, repeat: 3 });
    k.tween({ targets: vein, alpha: 0, delay: 1300, duration: 300, onComplete: () => vein.destroy() });
    if (!k.reduced) k.tween({ targets: c.sprite, y: FEET_Y - 10, duration: 70, yoyo: true, repeat: 2 });
    k.slip(c.sprite.x + 96, 196, 'yelled-at');
  };

  const iconX = (c: Customer, i: number) => (c.order.length === 1 ? c.sprite.x : c.bubbleX + 26 + i * 44);

  const drawBubble = (c: Customer) => {
    c.bubble?.destroy();
    c.icons.forEach((icon) => icon.destroy());
    c.icons = [];
    const w = c.order.length === 1 ? 54 : c.order.length * 44 + 8;
    const x = c.sprite.x - w / 2;
    const y = BUBBLE_Y;
    c.bubbleX = x;
    c.bubbleW = w;
    const g = k.gfx(9);
    g.fillStyle(c.angry ? 0xd93b30 : 0x2b1b10, 1);
    g.fillRect(x - 2, y - 2, w + 4, 48);
    g.fillRect(c.sprite.x - 6, y + 44, 12, 8);
    g.fillStyle(0xfffdf7, 1);
    g.fillRect(x, y, w, 44);
    g.fillRect(c.sprite.x - 4, y + 44, 8, 6);
    c.bubble = g;
    c.order.forEach((item, i) => {
      const ix = iconX(c, i);
      c.icons.push(c.done[i] ? fitItem(k.img('mg-check', ix, y + 20, 2, 10)) : itemIcon(item, ix, y + 20, 10));
    });
    if (!k.reduced) {
      g.setAlpha(0);
      k.tween({ targets: g, alpha: 1, duration: 150 });
    }
    if (c.angry && !c.ranted) {
      c.ranted = true;
      k.after(200, () => rant(c));
    }
  };

  const drawPatience = () => {
    patienceG.clear();
    spots.forEach((c) => {
      if (!c?.bubble || !c.ready || c.finished) return;
      const ratio = Math.max(0, c.patience / c.max);
      const bx = c.bubbleX + 5;
      const bw = c.bubbleW - 10;
      patienceG.fillStyle(0xe2d6c2, 1);
      patienceG.fillRect(bx, BUBBLE_Y + 37, bw, 4);
      patienceG.fillStyle(ratio > 0.5 ? 0x6ec277 : ratio > 0.25 ? 0xe8b13c : 0xd94b43, 1);
      patienceG.fillRect(bx, BUBBLE_Y + 37, Math.round(bw * ratio), 4);
    });
  };

  const walk = (c: Customer, x: number, ms: number, done?: () => void) => {
    if (!k.reduced) k.tween({ targets: c.sprite, y: FEET_Y - 4, duration: 110, yoyo: true, repeat: Math.max(0, Math.floor(ms / 220) - 1) });
    k.tween({ targets: c.sprite, x, duration: k.reduced ? 1 : ms, ease: 'Sine.InOut', onComplete: () => done?.() });
  };

  const enter = () => {
    const spot = spots.findIndex((s) => s === null);
    if (next >= GUESTS.length || spot < 0) return;
    const index = next;
    const guest = GUESTS[index];
    next += 1;
    sinceArrival = 0;
    const sprite = k.add(k.scene.add.sprite(AREA.x + AREA.w + 40, FEET_Y, guest.look, 0).setOrigin(0.5, 1).setScale(3), 4);
    sprite.play(`${guest.look}-idle`);
    sprite.setMask(mask);
    const angry = Boolean(guest.angry);
    const max = angry ? ANGRY_PATIENCE : patienceFor(index, guest.order.length);
    const c: Customer = {
      sprite,
      index,
      order: guest.order,
      done: guest.order.map(() => false),
      spot,
      angry,
      patience: max,
      max,
      sighed: false,
      ranted: false,
      ready: false,
      finished: false,
      bubbleX: 0,
      bubbleW: 0,
      icons: [],
    };
    spots[spot] = c;
    if (angry) {
      sprite.setTint(0xffd0c4);
      audio.play('thud');
      k.shake(0.01, 200);
      k.pop(AREA.x + AREA.w - 40, 200, '*SLAM*', '#ff8a80', 14);
    } else {
      audio.play('bell');
    }
    walk(c, SPOTS[spot], angry ? 420 : 700, () => {
      if (spots[spot] !== c) return;
      c.ready = true;
      drawBubble(c);
    });
  };

  const resolve = () => {
    resolved += 1;
    k.setCount(`${resolved} / ${GUESTS.length}`);
    if (resolved >= GUESTS.length && !ended) {
      ended = true;
      const slips = mistakes + waits;
      const rank: Rank = slips <= 1 ? 3 : slips <= 4 ? 2 : 1;
      const walked = lost ? ` · ${lost} walked out` : '';
      k.after(900, () => k.finish(rank, 'Shift survived!', `${served} served${walked} · $${tips} in tips · 1 grump`));
    }
  };

  /** Leaves the counter (happy, or not) and frees the spot. */
  const depart = (c: Customer, mood: string) => {
    if (spots[c.spot] === c) spots[c.spot] = null;
    c.finished = true;
    c.bubble?.destroy();
    c.icons.forEach((i) => i.destroy());
    const face = k.img(mood, c.sprite.x, c.sprite.y - 128, 2, 11);
    k.tween({ targets: face, y: face.y - 20, alpha: 0, delay: 300, duration: 500, onComplete: () => face.destroy() });
    c.sprite.setFlipX(true);
    walk(c, AREA.x - 60, c.angry ? 420 : 800, () => c.sprite.destroy());
    if (c.angry) {
      hideRant();
      k.after(450, () => {
        audio.play('thud');
        k.shake(0.006, 120);
      });
      k.after(900, () => k.pop(SPOTS[0], 210, '*deep breath*', '#bcd3ea', 12));
    }
  };

  const complete = (c: Customer) => {
    c.finished = true;
    served += 1;
    const earned = c.angry ? 0 : Math.max(1, 1 + c.order.length - (c.sighed ? 2 : 0));
    tips += earned;
    k.after(260, () => {
      if (c.angry) {
        hideRant();
        audio.play('grumble');
        k.pop(c.sprite.x + 60, c.sprite.y - 150, '...fine.', '#fff8eb', 13);
        k.after(500, () => k.pop(c.sprite.x + 60, c.sprite.y - 124, '+1¢ tip', '#c9b8a0', 12));
        return;
      }
      audio.play('coin');
      k.pop(c.sprite.x, c.sprite.y - 150, `+$${earned}`, '#ffd152', 14);
      const coin = k.img('mg-coin', c.sprite.x, c.sprite.y - 120, 2, 12);
      k.tween({
        targets: coin,
        x: 426,
        y: 228,
        duration: 420,
        ease: 'Cubic.In',
        onComplete: () => {
          coin.destroy();
          tipsText.setText(`$${tips}`);
        },
      });
      k.tween({ targets: c.sprite, y: FEET_Y - 14, duration: 110, yoyo: true });
    });
    k.after(c.angry ? 1100 : 600, () => {
      depart(c, c.angry ? 'emote-angry' : c.sighed ? 'emote-dots' : 'emote-heart');
      resolve();
    });
  };

  const waiting = () => spots.filter((c): c is Customer => Boolean(c?.ready && !c.finished));

  const serve = (index: number) => {
    const station = STATIONS[index];
    if (!station || ended) return;
    lastStation = index;
    const open = waiting();
    if (!open.length) return;
    // The item goes to whoever needs it and has the least patience left.
    const wants = open
      .filter((c) => c.order.some((item, i) => item === station.item && !c.done[i]))
      .sort((a, b) => a.patience / a.max - b.patience / b.max);
    const c = wants[0];
    if (!c) {
      mistakes += 1;
      audio.play('buzz');
      const grump = open.find((o) => o.angry);
      k.pop(station.x, 280, grump ? 'WRONG!!' : `Nobody ordered a ${station.label.toLowerCase()}!`, '#ff8a80', 11);
      k.shake(0.003, 80);
      k.slip(station.x, 262, 'wrong-order');
      if (grump) {
        // He yells, and the clock keeps running.
        rant(grump);
      } else {
        const victim = [...open].sort((a, b) => a.patience - b.patience)[0];
        victim.patience = Math.max(0.01, victim.patience - WRONG_COST);
        const q = k.img('emote-question', victim.sprite.x + 34, victim.sprite.y - 120, 2, 11);
        k.tween({ targets: q, alpha: 0, delay: 600, duration: 300, onComplete: () => q.destroy() });
      }
      return;
    }
    const slot = c.order.findIndex((item, i) => item === station.item && !c.done[i]);
    c.done[slot] = true;
    audio.play('pop');
    const fly = itemIcon(station.item, station.x - 25, 316, 12);
    const targetIcon = c.icons[slot];
    k.tween({
      targets: fly,
      x: targetIcon.x,
      y: targetIcon.y,
      duration: 200,
      ease: 'Cubic.Out',
      onComplete: () => {
        fly.destroy();
        if (targetIcon.scene) targetIcon.setTexture('mg-check').clearTint();
        audio.play('bell');
      },
    });
    if (c.done.every(Boolean)) complete(c);
  };

  k.onTick((dt) => {
    if (rantLeft > 0) {
      rantLeft -= dt;
      scrambleIn -= dt;
      if (scrambleIn <= 0) {
        scrambleIn = 0.08;
        rantCurse.setText(scramble(rantCurse.text.length));
      }
      if (!k.reduced) {
        const jx = Math.round(Math.random() * 2 - 1);
        rantG.setX(jx);
      }
      if (rantLeft <= 0) hideRant();
    }
    sinceArrival += dt;
    const empty = spots.every((s) => s === null);
    if (next < GUESTS.length && (empty || sinceArrival >= ARRIVAL_GAP[next])) enter();
    for (const c of waiting()) {
      c.patience -= dt * (DRAIN + DRAIN_RAMP * c.index);
      if (c.patience > 0) continue;
      if (c.angry) {
        // Letting the grump boil over counts as slow service, like anyone else.
        waits += 1;
        rant(c);
        c.patience = c.max;
        continue;
      }
      waits += 1;
      k.slip(c.sprite.x + 60, 200, 'slow-service');
      if (!c.sighed) {
        c.sighed = true;
        c.patience = c.max * GRACE;
        audio.play('notify');
        k.pop(c.sprite.x + 40, c.sprite.y - 160, 'Hello...?', '#fff8eb', 12);
        const dots = k.img('emote-dots', c.sprite.x + 34, c.sprite.y - 120, 2, 11);
        k.tween({ targets: dots, alpha: 0, delay: 900, duration: 300, onComplete: () => dots.destroy() });
      } else {
        // Second time the bar empties, they give up on you.
        lost += 1;
        audio.play('grumble');
        k.pop(c.sprite.x + 40, c.sprite.y - 160, 'Forget it.', '#ff8a80', 12);
        depart(c, 'emote-angry');
        resolve();
      }
    }
    drawPatience();
  });

  const stationAt = (x: number, y: number) => {
    if (y < 286 || y > 342) return -1;
    return STATIONS.findIndex((s) => Math.abs(x - s.x) <= 52);
  };

  k.onDown((x, y) => {
    const i = stationAt(x, y);
    if (i >= 0) serve(i);
  });
  k.onKey((code) => {
    const d = Kit.digit(code);
    if (d >= 0 && d < STATIONS.length) serve(d);
    else if (Kit.isAction(code)) {
      // Space repeats the last item: handy for "two mochas", useless for guessing.
      if (lastStation >= 0) serve(lastStation);
      else audio.play('bonk');
    }
  });

  k.setGoal('Keys 1-4 · Space repeats · mocha is the darker cup');
  k.setCount(`0 / ${GUESTS.length}`);
  void k.intro(
    'SERVE!',
    'Two spots at the counter. Each item goes to whoever needs it most. Mocha looks like latte, only darker. Empty patience bar: they ask once, then walk out.',
    true,
  );
}
