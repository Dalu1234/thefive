import Phaser from 'phaser';
import { moodFor } from '../config/balanceConfig';
import { audio } from '../systems/AudioSystem';
import { Kit, type Rank } from './kit';
import { animKey, spriteKey } from '../data/characters';

interface Step {
  /** What's on the worksheet at this step. */
  q: string;
  good: string;
  /** Two hints that sound right and send the tutee the wrong way. Check them. */
  bad: [string, string];
}

interface Problem {
  steps: Step[];
  answer: string;
}

/** Ramps from one-line warm-ups to two-step problems where each step needs its own hint. */
const PROBLEMS: Problem[] = [
  {
    steps: [{ q: '3x + 4 = 19', good: 'Subtract 4 from both sides first.', bad: ['Divide just the 3x by 3: x + 4 = 19.', 'Divide just the 19 by 3.'] }],
    answer: 'x = 5',
  },
  {
    steps: [{ q: '15% of 80', good: '10% is 8. Add half of that.', bad: ['10% is 8. Add 5 more for the 5%.', 'Divide 80 by 15.'] }],
    answer: '12',
  },
  {
    steps: [
      {
        q: 'Slope through\n(1, 2) and (3, 6)',
        good: 'Rise is 6 − 2. Run is 3 − 1.',
        bad: ['Rise is 3 − 1. Run is 6 − 2.', 'Rise is 6 − 1. Run is 3 − 2.'],
      },
    ],
    answer: '2',
  },
  {
    steps: [{ q: 'Area of a circle\nwith r = 3', good: 'Use πr²: square the 3 first.', bad: ['Use 2πr: double the 3.', 'Use πr²: so π times 6.'] }],
    answer: '9π',
  },
  {
    steps: [
      {
        q: 'd/dx of x³',
        good: 'Bring the 3 down front, then drop the power by one.',
        bad: ['Bring the 3 down front and keep the power at 3.', 'Just drop the power by one.'],
      },
    ],
    answer: '3x²',
  },
  {
    steps: [
      { q: '2(x − 1) = 10', good: 'Divide both sides by 2.', bad: ['Subtract 1 from just the 10.', 'Multiply the 2 into just the x.'] },
      { q: 'x − 1 = 5', good: 'Now add 1 to both sides.', bad: ['Now subtract 1 from both sides.', 'So x is 5.'] },
    ],
    answer: 'x = 6',
  },
  {
    steps: [{ q: 'Mean of\n4, 8 and 9', good: 'They add to 21. Divide by 3.', bad: ['They add to 21. Divide by 2.', 'The middle number, 8, is the mean.'] }],
    answer: '7',
  },
  {
    steps: [
      {
        q: '2/3 ÷ 4/9',
        good: 'Keep 2/3, flip 4/9 to 9/4, then multiply.',
        bad: ['Flip 2/3 to 3/2, then multiply.', 'Find a common denominator, then subtract.'],
      },
      { q: '2/3 × 9/4', good: 'Multiply across: 18/12. Then simplify.', bad: ['Multiply across: 18/7.', 'Add across: 11/7.'] },
    ],
    answer: '3/2',
  },
];
const HOMEWORK_AFTER = 4;
const CARD_Y = 298;
const CARD_XS = [94, 202, 310, 418];
const CARD_W = 102;
/** Seconds to pick a hint: generous at first, tight by the end. Each point of confusion costs 0.75 s (never under 6). */
const timeFor = (index: number, confusion: number) => Math.max(6, Math.max(7.5, 14 - index * 0.9) - confusion * 0.75);

type Pick = 'good' | 'bad' | 'answer';

/** Tutoring: give hints, not answers. Bad hints confuse the tutee, and confusion makes everything harder. */
export function playTutor(k: Kit): void {
  k.bg('mgbg-tutor');
  const mood = moodFor(k.energy);
  const tutee = k.add(k.scene.add.sprite(88, 252, 'student-b', 0).setOrigin(0.5, 1).setScale(3), 4);
  tutee.play('student-b-idle');
  const you = k.add(k.scene.add.sprite(424, 252, spriteKey(mood), 0).setOrigin(0.5, 1).setScale(3), 4);
  you.play(animKey(mood, 'idle-down'));

  const sheetG = k.gfx(5);
  sheetG.fillStyle(0x2b1b10, 1);
  sheetG.fillRect(162, 92, 188, 146);
  sheetG.fillStyle(0xfffdf7, 1);
  sheetG.fillRect(164, 94, 184, 142);
  sheetG.fillStyle(0xcfe0ef, 1);
  for (let y = 118; y < 232; y += 14) sheetG.fillRect(166, y, 180, 1);
  sheetG.fillStyle(0xee9b9b, 1);
  sheetG.fillRect(182, 94, 1, 142);
  const header = k.txt(256, 106, '', 9, '#9b7b5b', undefined, 6);
  const question = k.txt(256, 166, '', 18, '#2b1b10', 170, 6).setAlign('center').setLineSpacing(4);
  // Written on the worksheet, by the clock it shrinks.
  const confusedTag = k.txt(256, 214, '', 9, '#c0392b', undefined, 6);
  const timerG = k.gfx(6);
  const cardG = k.gfx(7);
  const cardTexts = CARD_XS.map((x) => k.txt(x, CARD_Y + 4, '', 9, '#2b1b10', CARD_W - 12, 8).setAlign('center'));
  const cardParts = [...cardTexts, ...CARD_XS.map((x, i) => k.txt(x - CARD_W / 2 + 9, CARD_Y - 22, String(i + 1), 9, '#9b7b5b', undefined, 8))];
  const hideCards = () => {
    cardParts.forEach((t) => t.setVisible(false));
    cardG.clear();
  };
  hideCards();
  const thoughtG = k.gfx(14);
  const thought = k.txt(330, 120, '', 11, '#2b1b10', 220, 15).setVisible(false);

  let index = 0;
  let step = 0;
  let picks: Pick[] = [];
  let left = 0;
  let limit = 1;
  let busy = true;
  let slips = 0;
  let clicked = 0;
  let confusion = 0;
  let remembered = false;
  const decisions = PROBLEMS.reduce((n, p) => n + p.steps.length, 0);

  const drawConfusion = () => {
    confusedTag.setText(confusion ? `Confused ${'?'.repeat(confusion)}  ·  less time` : '');
  };

  const drawCards = (highlight = -1) => {
    cardG.clear();
    CARD_XS.forEach((x, i) => {
      const left0 = x - CARD_W / 2;
      cardG.fillStyle(0x2b1b10, 1);
      cardG.fillRect(left0 - 2, CARD_Y - 32, CARD_W + 4, 70);
      cardG.fillStyle(i === highlight ? 0xfff0b8 : 0xfff6e5, 1);
      cardG.fillRect(left0, CARD_Y - 30, CARD_W, 66);
      cardG.fillStyle(picks[i] === 'answer' ? 0xf1d9c4 : 0xdcebd2, 1);
      cardG.fillRect(left0, CARD_Y - 30, CARD_W, 4);
    });
  };

  const show = () => {
    const p = PROBLEMS[index];
    const s = p.steps[step];
    header.setText(`Problem ${index + 1} of ${PROBLEMS.length}${p.steps.length > 1 ? `  ·  step ${step + 1} of ${p.steps.length}` : ''}`);
    question.setText(s.q);
    const order: Pick[] = Phaser.Utils.Array.Shuffle<Pick>(['good', 'bad', 'bad', 'answer']);
    picks = order;
    const bads = [...s.bad];
    order.forEach((pick, i) => {
      if (pick === 'answer') cardTexts[i].setText(`Just tell them:\n"${p.answer}"`);
      else cardTexts[i].setText(pick === 'good' ? s.good : bads.shift()!);
    });
    drawCards();
    cardParts.forEach((t) => t.setVisible(true));
    limit = timeFor(index, confusion);
    left = limit;
    busy = false;
    const q = k.img('emote-question', tutee.x + 30, tutee.y - 110, 2, 11);
    k.tween({ targets: q, alpha: 0, delay: 900, duration: 300, onComplete: () => q.destroy() });
  };

  const think = (text: string, done: () => void) => {
    thought.setText(text).setVisible(true);
    const w = thought.width + 24;
    const h = thought.height + 16;
    const x0 = Math.round(330 - w / 2);
    const y0 = Math.round(120 - h / 2);
    thoughtG.clear();
    thoughtG.fillStyle(0x2b1b10, 1);
    thoughtG.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
    thoughtG.fillStyle(0xeef3ff, 1);
    thoughtG.fillRect(x0, y0, w, h);
    thoughtG.fillStyle(0x2b1b10, 1);
    thoughtG.fillCircle(400, y0 + h + 10, 5);
    thoughtG.fillCircle(412, y0 + h + 22, 3);
    thoughtG.fillStyle(0xeef3ff, 1);
    thoughtG.fillCircle(400, y0 + h + 10, 3);
    k.after(2600, () => {
      thoughtG.clear();
      thought.setVisible(false);
      done();
    });
  };

  const nextProblem = () => {
    index += 1;
    step = 0;
    k.setCount(`${index} / ${PROBLEMS.length}`);
    if (index >= PROBLEMS.length) {
      const rank: Rank = slips <= 1 ? 3 : slips <= 4 ? 2 : 1;
      k.finish(rank, 'Session done!', `${clicked} of ${decisions} hints landed · ${PROBLEMS.length} problems`);
      return;
    }
    if (!remembered && index === HOMEWORK_AFTER) {
      remembered = true;
      k.pop(tutee.x + 60, tutee.y - 120, 'This is like Problem Set 4!', '#fff8eb', 11);
      k.after(900, () => {
        audio.play('notify');
        const sweat = k.img('emote-sweat', you.x + 24, you.y - 110, 2, 11);
        k.tween({ targets: sweat, alpha: 0, delay: 1600, duration: 300, onComplete: () => sweat.destroy() });
        k.slip(you.x, you.y - 80, 'own-homework');
        think('Problem Set 4... is due tonight. And I have not started mine.', show);
      });
      return;
    }
    k.after(300, show);
  };

  /** After a hint: next step of the same problem, or the next problem. A given answer ends the problem. */
  const advance = (skipRest: boolean) => {
    k.after(1300, () => {
      hideCards();
      if (!skipRest && step + 1 < PROBLEMS[index].steps.length) {
        step += 1;
        k.after(200, show);
      } else nextProblem();
    });
  };

  const choose = (i: number) => {
    if (busy || i < 0 || i >= CARD_XS.length) return;
    busy = true;
    drawCards(i);
    const pick = picks[i];
    const head = { x: tutee.x + 30, y: tutee.y - 110 };
    if (pick === 'good') {
      clicked += 1;
      confusion = Math.max(0, confusion - 1);
      audio.play('star');
      const bulb = k.img('job-bulb', head.x, head.y, 3, 11);
      k.tween({ targets: bulb, y: head.y - 12, duration: 300, yoyo: true });
      k.tween({ targets: bulb, alpha: 0, delay: 900, duration: 300, onComplete: () => bulb.destroy() });
      k.pop(tutee.x + 70, tutee.y - 166, 'Oh! I get it!', '#bdf0b5', 13);
      k.burst(head.x, head.y, 'fx-spark', 6, 28);
    } else if (pick === 'bad') {
      slips += 1;
      confusion = Math.min(3, confusion + 1);
      audio.play('buzz');
      const q = k.img('emote-question', head.x, head.y, 2, 11);
      k.tween({ targets: q, alpha: 0, delay: 900, duration: 300, onComplete: () => q.destroy() });
      k.pop(tutee.x + 70, tutee.y - 166, 'Wait... that gives a weird answer?', '#ff8a80', 11);
      k.slip(tutee.x + 40, tutee.y - 90, 'confused-tutee');
    } else {
      slips += 1;
      // They copy it down without understanding, so the next one goes worse.
      confusion = Math.min(3, confusion + 1);
      audio.play('notify');
      k.pop(tutee.x + 70, tutee.y - 166, 'Thanks... but I still do not get it.', '#fff3b0', 11);
      k.slip(tutee.x + 40, tutee.y - 90, 'gave-answer');
    }
    drawConfusion();
    advance(pick === 'answer');
  };

  k.onTick((dt) => {
    timerG.clear();
    if (busy) return;
    left -= dt;
    const ratio = Math.max(0, left / limit);
    timerG.fillStyle(0xe2d6c2, 1);
    timerG.fillRect(170, 226, 172, 5);
    timerG.fillStyle(ratio > 0.5 ? 0x6ec277 : ratio > 0.25 ? 0xe8b13c : 0xd94b43, 1);
    timerG.fillRect(170, 226, Math.round(172 * ratio), 5);
    if (left <= 0) {
      busy = true;
      slips += 1;
      confusion = Math.min(3, confusion + 1);
      drawConfusion();
      audio.play('buzz');
      k.pop(tutee.x + 70, tutee.y - 166, 'Um... hello?', '#ff8a80', 12);
      k.slip(tutee.x + 40, tutee.y - 90, 'confused-tutee');
      advance(false);
    }
  });

  const cardAt = (x: number, y: number) => {
    if (y < CARD_Y - 34 || y > CARD_Y + 40) return -1;
    return CARD_XS.findIndex((cx) => Math.abs(x - cx) <= CARD_W / 2 + 2);
  };
  k.onDown((x, y) => choose(cardAt(x, y)));
  k.onKey((code) => choose(Kit.digit(code)));

  drawConfusion();
  k.setGoal('Pick the hint that is actually right  ·  keys 1-4');
  k.setCount(`0 / ${PROBLEMS.length}`);
  void k
    .intro(
      'TEACH!',
      'One hint per step is right; the others only sound right. Do the math. Bad hints (or just giving the answer) confuse them, and confusion shortens your clock.',
      true,
    )
    .then(show);
}
