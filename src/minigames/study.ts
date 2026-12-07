import Phaser from 'phaser';
import { audio } from '../systems/AudioSystem';
import { AREA, Kit, type Rank } from './kit';

export interface StudyOptions {
  setting: 'day' | 'cafe' | 'night';
  /** Problem-set numbers worked in this sitting, e.g. [1] or [3, 4]. */
  sets: number[];
  perSet: number;
  /** Base drowsiness 0..1; low energy adds more. */
  drowsy: number;
  /** Optional in-game clock: start minutes after midnight and minutes per solved problem. */
  clock?: { start: number; step: number };
  friendLeaves?: boolean;
  headline: string;
  sub: string;
}

interface Problem {
  q: string;
  answer: number;
  options: number[];
}

const rand = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));

function makeProblem(index: number): Problem {
  const kind = index % 4;
  let q: string;
  let answer: number;
  let near: number[];
  if (kind === 0) {
    const a = rand(3, 9);
    const b = rand(4, 9);
    q = `${a} × ${b} = ?`;
    answer = a * b;
    near = [a * (b + 1), (a - 1) * b, answer + 2];
  } else if (kind === 1) {
    const a = rand(14, 48);
    const b = rand(11, 39);
    q = `${a} + ${b} = ?`;
    answer = a + b;
    near = [answer + 10, answer - 1, answer + 1];
  } else if (kind === 2) {
    const x = rand(2, 9);
    const a = rand(2, 5);
    const c = rand(1, 9);
    q = `${a}x + ${c} = ${a * x + c}\nx = ?`;
    answer = x;
    near = [x + 1, x - 1, x + 2];
  } else {
    const n = rand(4, 12);
    q = `${n}² = ?`;
    answer = n * n;
    near = [n * 2, answer + n, answer - 1];
  }
  const options = new Set<number>([answer]);
  for (const value of near) {
    if (options.size >= 3) break;
    if (value > 0 && value !== answer) options.add(value);
  }
  while (options.size < 3) options.add(answer + options.size * 3);
  return { q, answer, options: Phaser.Utils.Array.Shuffle([...options]) };
}

export function clockLabel(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m % 60).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/** Solve a short worksheet. Fatigue closes the student's eyelids over the page. */
export function playStudy(k: Kit, opts: StudyOptions): void {
  k.bg(`mgbg-desk-${opts.setting}`);
  const total = opts.sets.length * opts.perSet;
  const drowsyRate = Math.min(1, opts.drowsy + (k.energy <= 30 ? 0.35 : k.energy <= 60 ? 0.15 : 0));

  const header = k.txt(266, 104, '', 11, '#7a4424');
  const question = k.txt(266, 166, '', 26, '#2b1b10', 260).setAlign('center').setLineSpacing(6);
  const check = k.img('mg-check', 380, 166, 3, 9).setVisible(false);
  const dots = k.gfx(6);
  const buttonsG = k.gfx(5);
  const optionTexts = [0, 1, 2].map((i) => k.txt(180 + i * 86, 252, '', 20, '#2b1b10'));
  const keyTags = [0, 1, 2].map((i) => k.txt(152 + i * 86, 236, String(i + 1), 9, '#9b7b5b'));
  const stamp = k.txt(266, 190, 'SUBMITTED', 28, '#d94b43').setStroke('#fffdf5', 4).setAngle(-12).setVisible(false);
  const lids = k.gfx(20);
  const wakeHint = k.txt(256, AREA.y + AREA.h / 2, 'Zzz... tap to wake up!', 14, '#fff3b0', undefined, 21).setStroke('#2b1b10', 4).setVisible(false);

  let clockText: Phaser.GameObjects.Text | null = null;
  let minutes = opts.clock?.start ?? 0;
  if (opts.clock) {
    clockText = k.txt(72, 100, clockLabel(minutes), 12, '#ffe7b0', undefined, 9);
    clockText.setBackgroundColor('#2b1b10').setPadding(5, 2, 5, 2);
  }

  let friend: Phaser.GameObjects.Sprite | null = null;
  let friendNote: Phaser.GameObjects.Text | null = null;
  if (opts.friendLeaves) {
    const frame = k.gfx(8);
    frame.fillStyle(0x2b1b10, 1);
    frame.fillRect(408, 88, 60, 82);
    frame.fillStyle(0xecc996, 1);
    frame.fillRect(410, 90, 56, 78);
    frame.fillStyle(0xb8743a, 1);
    frame.fillRect(410, 150, 56, 18);
    friend = k.add(k.scene.add.sprite(438, 156, 'friend', 0).setOrigin(0.5, 1).setScale(1.5), 9);
    friend.play('friend-idle');
    friendNote = k.txt(438, 182, 'Your friend', 8, '#fff8eb', 70, 9);
  }

  let solved = 0;
  let mistakes = 0;
  let current: Problem = makeProblem(0);
  let locked = false;
  let disabled = new Set<number>();
  let close = 0;
  let t = 0;
  let yawnIn = 3;
  let dozing = false;

  const drawButtons = () => {
    buttonsG.clear();
    current.options.forEach((_, i) => {
      const x = 144 + i * 86;
      const y = 232;
      const off = disabled.has(i);
      buttonsG.fillStyle(0x2b1b10, off ? 0.25 : 0.9);
      buttonsG.fillRect(x - 1, y - 1, 74, 42);
      buttonsG.fillStyle(off ? 0xe8e0d0 : 0xfff3d6, 1);
      buttonsG.fillRect(x + 1, y + 1, 70, 38);
      buttonsG.fillStyle(0xffffff, off ? 0.2 : 0.7);
      buttonsG.fillRect(x + 2, y + 2, 68, 3);
    });
  };

  const drawDots = () => {
    dots.clear();
    const startX = 266 - (total - 1) * 9;
    for (let i = 0; i < total; i += 1) {
      dots.fillStyle(0x2b1b10, 1);
      dots.fillRect(startX + i * 18 - 5, 305, 10, 10);
      dots.fillStyle(i < solved ? 0x6ec277 : 0xe8e0d0, 1);
      dots.fillRect(startX + i * 18 - 4, 306, 8, 8);
    }
  };

  const setIndex = () => Math.min(opts.sets.length - 1, Math.floor(solved / opts.perSet));

  const showProblem = () => {
    current = makeProblem(solved + Math.floor(Math.random() * 4));
    disabled = new Set();
    const within = (solved % opts.perSet) + 1;
    header.setText(`Problem Set ${opts.sets[setIndex()]}  ·  Q${within} of ${opts.perSet}`);
    question.setText(current.q);
    question.setColor('#2b1b10');
    check.setVisible(false);
    current.options.forEach((value, i) => {
      optionTexts[i].setText(String(value)).setAlpha(1);
      keyTags[i].setAlpha(1);
    });
    drawButtons();
    drawDots();
    locked = false;
  };

  const advanceFriend = () => {
    if (!friend || !friendNote) return;
    if (solved === 1) {
      const dotsEmote = k.img('emote-dots', friend.x, friend.y - 70, 2, 10);
      k.after(1400, () => dotsEmote.destroy());
    }
    if (solved === 2) {
      friendNote.setText('...checks their phone');
    }
    if (solved === 3) {
      const wave = k.img('emote-sad', friend.x, friend.y - 70, 2, 10);
      friendNote.setText('Your friend left.');
      friendNote.setColor('#ffd0c8');
      audio.play('notify');
      k.tween({
        targets: [friend, wave],
        x: '+=40',
        alpha: 0,
        delay: 500,
        duration: 900,
      });
    }
  };

  const pick = (i: number) => {
    if (locked || disabled.has(i) || i < 0 || i > 2) return;
    if (close > 0.55) {
      k.pop(180 + i * 86, 220, 'too sleepy...', '#bcd3ea', 10);
      return;
    }
    if (current.options[i] !== current.answer) {
      mistakes += 1;
      disabled.add(i);
      optionTexts[i].setAlpha(0.3);
      keyTags[i].setAlpha(0.3);
      drawButtons();
      audio.play('buzz');
      k.pop(180 + i * 86, 218, '✗', '#d94b43', 22);
      k.slip(180 + i * 86, 196, 'wrong-answer');
      if (!k.reduced) k.tween({ targets: question, x: question.x + 6, duration: 50, yoyo: true, repeat: 2 });
      return;
    }
    locked = true;
    solved += 1;
    audio.play('scribble');
    question.setText(current.q.replace('?', String(current.answer)));
    question.setColor('#2b4a8a');
    check.setVisible(true).setScale(1);
    if (!k.reduced) k.tween({ targets: check, scale: 4, duration: 100, yoyo: true });
    k.burst(380, 166, 'fx-spark', 6, 30);
    drawDots();
    k.setCount(`${solved} / ${total}`);
    if (clockText && opts.clock) {
      minutes += opts.clock.step;
      clockText.setText(clockLabel(minutes));
    }
    advanceFriend();
    if (solved >= total) {
      k.after(350, () => submitSet(true));
    } else if (solved % opts.perSet === 0) {
      k.after(350, () => submitSet(false));
    } else {
      k.after(420, showProblem);
    }
  };

  const submitSet = (last: boolean) => {
    audio.play('stamp');
    k.shake(0.005, 100);
    stamp.setVisible(true).setScale(2.4).setAlpha(0);
    k.tween({ targets: stamp, scale: 1, alpha: 1, duration: 180, ease: 'Back.Out' });
    if (last) {
      const rank: Rank = mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
      k.after(800, () => k.finish(rank, opts.headline, opts.sub));
      return;
    }
    k.after(900, () => {
      audio.play('flip');
      stamp.setVisible(false);
      k.pop(266, 140, 'Next problem set...', '#7a4424', 13);
      k.after(400, showProblem);
    });
  };

  const wake = () => {
    if (close < 0.12) return;
    close = Math.max(0, close - 0.55);
    audio.play('wake');
    k.shake(0.004, 90);
    k.pop(256, 130, '*shakes head*', '#fff3b0', 12);
  };

  k.onTick((dt) => {
    t += dt;
    if (drowsyRate > 0 && !locked) {
      close = Math.min(0.85, close + dt * drowsyRate * 0.17);
      yawnIn -= dt;
      if (yawnIn <= 0) {
        yawnIn = 5 + Math.random() * 3;
        if (close > 0.2) k.pop(130, 300, '*yawn*', '#bcd3ea', 10);
      }
    }
    const lidH = Math.round((AREA.h / 2) * close);
    lids.clear();
    if (lidH > 0) {
      lids.fillStyle(0x0c0806, 0.92);
      lids.fillRect(AREA.x, AREA.y, AREA.w, lidH);
      lids.fillRect(AREA.x, AREA.y + AREA.h - lidH, AREA.w, lidH);
      lids.fillStyle(0x0c0806, 0.45);
      lids.fillRect(AREA.x, AREA.y + lidH, AREA.w, 8);
      lids.fillRect(AREA.x, AREA.y + AREA.h - lidH - 8, AREA.w, 8);
    }
    wakeHint.setVisible(close > 0.55);
    if (close > 0.55 && !dozing) {
      dozing = true;
      k.slip(256, AREA.y + AREA.h / 2 + 20, 'nodded-off');
    } else if (close <= 0.35) {
      dozing = false;
    }
    const blur = k.reduced ? 0 : close;
    question.setPosition(266 + Math.sin(t * 2.3) * blur * 10, 166 + Math.cos(t * 1.7) * blur * 4);
    question.setAlpha(1 - blur * 0.55);
  });

  const buttonAt = (x: number, y: number): number => {
    if (y < 228 || y > 278) return -1;
    for (let i = 0; i < 3; i += 1) {
      const bx = 144 + i * 86;
      if (x >= bx - 6 && x <= bx + 78) return i;
    }
    return -1;
  };

  k.onDown((x, y) => {
    const i = buttonAt(x, y);
    if (i >= 0 && close <= 0.55) pick(i);
    else if (close > 0.12) wake();
    else if (i >= 0) pick(i);
  });
  k.onKey((code) => {
    const d = Kit.digit(code);
    if (d >= 0) pick(d);
    else if (Kit.isAction(code)) wake();
  });

  showProblem();
  k.setCount(`0 / ${total}`);
  k.setGoal(drowsyRate > 0 ? 'Pick the answer. Drowsy? Tap to wake.' : 'Pick the right answer  ·  keys 1 2 3');
  void k.intro('SOLVE!', drowsyRate > 0.3 ? 'Tap the right answers. Stay awake.' : 'Tap the right answer.');
}

const CARDS: Array<[string, string]> = [
  ['Chain Rule', "d/dx f(g(x)) = f′(g(x)) · g′(x)"],
  ['Integral', 'Area under a curve between two points'],
  ['Tomorrow', 'Read Chapter 5 before class. That is it.'],
];

/** Day 2 evening: AI as a curiosity tool, not a deadline tool. */
export const EXPLORE_CARDS: Array<[string, string]> = [
  ['Why derivatives?', 'Ask: "Where does the chain rule show up in real life?"'],
  ['Rabbit hole', 'Speedometers, climate models, how a game camera eases. You check two sources.'],
  ['Tomorrow', 'You bring one question to class. Nobody grades it.'],
];

export interface ReviewOptions {
  cards: Array<[string, string]>;
  word: string;
  sub: string;
  headline: string;
  done: string;
}

const REVIEW: ReviewOptions = {
  cards: CARDS,
  word: 'REVIEW',
  sub: 'Three quick flashcards.',
  headline: 'Ready for tomorrow',
  done: 'A light review. Nothing else is due.',
};

/** Light review: flip three flashcards. */
export function playReview(k: Kit, opts: ReviewOptions = REVIEW): void {
  const CARDS = opts.cards;
  k.bg('mgbg-desk-night');
  const card = k.gfx(6);
  const front = k.txt(266, 170, '', 22, '#2b1b10', 240).setAlign('center');
  const hint = k.txt(266, 236, 'tap to flip', 10, '#9b7b5b');
  const gotIt = k.txt(266, 296, 'Got it ✓', 14, '#fff8eb').setBackgroundColor('#4fae5b').setPadding(10, 4, 10, 4).setVisible(false);
  let index = 0;
  let flipped = false;
  let busy = false;

  const drawCard = (back: boolean) => {
    card.clear();
    card.fillStyle(0x2b1b10, 1);
    card.fillRect(-142, -75, 284, 150);
    card.fillStyle(back ? 0xfff3d6 : 0xfffdf7, 1);
    card.fillRect(-140, -73, 280, 146);
    card.fillStyle(0xee9b9b, 1);
    card.fillRect(-140, -53, 280, 2);
    card.fillStyle(0xcfe0ef, 1);
    for (let y = -37; y < 71; y += 16) card.fillRect(-138, y, 276, 1);
  };

  const show = () => {
    flipped = false;
    drawCard(false);
    front.setText(CARDS[index][0]).setFontSize(22);
    hint.setVisible(true);
    gotIt.setVisible(false);
    k.setCount(`${index + 1} / ${CARDS.length}`);
  };

  const flip = () => {
    if (busy || flipped) return;
    busy = true;
    audio.play('flip');
    k.tween({
      targets: [card, front],
      scaleX: 0,
      duration: k.reduced ? 1 : 120,
      onComplete: () => {
        drawCard(true);
        front.setText(CARDS[index][1]).setFontSize(14);
        hint.setVisible(false);
        k.tween({
          targets: [card, front],
          scaleX: 1,
          duration: k.reduced ? 1 : 120,
          onComplete: () => {
            flipped = true;
            busy = false;
            gotIt.setVisible(true);
          },
        });
      },
    });
  };

  const next = () => {
    if (!flipped || busy) return;
    audio.note(index * 2);
    index += 1;
    if (index >= CARDS.length) {
      gotIt.setVisible(false);
      k.finish(3, opts.headline, opts.done);
      return;
    }
    show();
  };

  card.setPosition(266, 187);
  k.onDown(() => (flipped ? next() : flip()));
  k.onKey((code) => {
    if (Kit.isAction(code)) {
      if (flipped) next();
      else flip();
    }
  });
  show();
  k.setGoal('Tap to flip. Tap again for the next.');
  void k.intro(opts.word, opts.sub);
}
