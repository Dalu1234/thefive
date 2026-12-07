import Phaser from 'phaser';
import { DESK, clock } from '../systems/clock';
import { TABLE_PROBLEMS } from '../data/table';
import { makeSet, problemFor, rng, SETS, signed, workSteps, type Problem, type Rule } from '../systems/level';
import { audio } from '../systems/AudioSystem';
import { gameStore } from '../systems/GameState';
import { Kit } from './kit';
import { drawValue, Scale } from './scale';

/*
 * One puzzle, four uses: the class lesson, homework at the desk (Day 1),
 * practice in class (Day 2, after the round table) and the next-morning quiz.
 * The prompt is a balance scale; each card is a value for x.
 */

const INKC = 0x2b1b10;
const CARD = 0xfff6e5;

const PROMPT = { x: 256, top: 86, h: 116 };
const CARD_W = 124;
const CARD_H = 96;
const CARD_Y = 222;
const CARD_X = [118, 256, 394];

export interface BoardOptions {
  /** Called when a card is picked; return false to ignore the tap. */
  onPick: (index: number) => void;
}

const wait = (k: Kit, ms: number) => new Promise<void>((r) => k.after(ms, () => r()));

/** A problem on screen: the scale, three answer cards, and the worked answer. */
class Board {
  readonly parts: Phaser.GameObjects.GameObject[] = [];
  private scale: Scale;
  private note: Phaser.GameObjects.Text;
  private cardG: Phaser.GameObjects.Graphics[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private values: Phaser.GameObjects.Text[] = [];
  locked = false;

  constructor(
    private k: Kit,
    readonly p: Problem,
  ) {
    const back = k.gfx(4);
    back.fillStyle(0x1c120c, 0.55);
    back.fillRect(PROMPT.x - 112, PROMPT.top - 4, 224, PROMPT.h + 8);
    back.fillStyle(0xf3e7cf, 1);
    back.fillRect(PROMPT.x - 108, PROMPT.top, 216, PROMPT.h);
    back.fillStyle(0xe6d6b8, 1);
    for (let y = PROMPT.top + 12; y < PROMPT.top + PROMPT.h; y += 12) back.fillRect(PROMPT.x - 108, y, 216, 1);
    this.parts.push(back);
    this.scale = new Scale(k, PROMPT.x, PROMPT.top + 2, { look: 'paper', depth: 5, arm: 66, labelSize: 14 });
    this.scale.set(p.eq);
    this.note = k.txt(PROMPT.x, PROMPT.top + PROMPT.h + 9, '', 10, '#ffe7b0', undefined, 9).setStroke('#2b1b10', 4);
    this.parts.push(this.note);
    p.options.forEach((v, i) => {
      const g = k.gfx(5);
      this.cardG.push(g);
      this.parts.push(g);
      const label = k.txt(CARD_X[i] - CARD_W / 2 + 12, CARD_Y + 11, String(i + 1), 11, '#fff8eb', undefined, 7);
      label.setBackgroundColor('#7a4424').setPadding(3, 0, 3, 0);
      this.labels.push(label);
      this.parts.push(label);
      const value = k.txt(CARD_X[i], CARD_Y + 40, `x = ${signed(v)}`, 20, '#2b1b10', undefined, 7);
      this.values.push(value);
      this.parts.push(value);
      this.drawCard(i, 'idle');
    });
  }

  drawCard(i: number, state: 'idle' | 'right' | 'wrong' | 'dim' | 'picked'): void {
    const g = this.cardG[i];
    g.clear();
    const x = CARD_X[i] - CARD_W / 2;
    g.fillStyle(0x1c120c, 0.5);
    g.fillRect(x + 3, CARD_Y + 4, CARD_W, CARD_H);
    g.fillStyle(state === 'right' ? 0x2f7a3a : state === 'wrong' ? 0xa3402f : state === 'picked' ? 0x7a4424 : INKC, 1);
    g.fillRect(x - 2, CARD_Y - 2, CARD_W + 4, CARD_H + 4);
    g.fillStyle(state === 'dim' ? 0xd9ccb5 : state === 'right' ? 0xe9f6df : state === 'wrong' ? 0xf6e0d8 : CARD, 1);
    g.fillRect(x, CARD_Y, CARD_W, CARD_H);
    drawValue(g, CARD_X[i], CARD_Y + 72, this.p.options[i], state === 'dim');
    this.labels[i]?.setAlpha(state === 'dim' ? 0.5 : 1);
    this.values[i]?.setColor(state === 'dim' ? '#9a8a78' : state === 'right' ? '#2f7a3a' : state === 'wrong' ? '#a3402f' : '#2b1b10');
  }

  /** Index of the card under a tap, or -1. */
  hit(x: number, y: number): number {
    if (y < CARD_Y - 6 || y > CARD_Y + CARD_H + 6) return -1;
    return CARD_X.findIndex((cx) => Math.abs(x - cx) <= CARD_W / 2 + 4);
  }

  pulse(i: number): void {
    if (this.k.reduced) return;
    const g = this.cardG[i];
    g.setPosition(0, 0);
    this.k.tween({ targets: g, y: -6, duration: 70, yoyo: true, ease: 'Quad.Out' });
  }

  /** Puts a card's value in the boxes and lets the scale show what it does. */
  async tryValue(i: number, holdMs = 650): Promise<boolean> {
    const diff = await this.scale.test(this.p.options[i], this.k.reduced ? 0 : 520);
    this.note.setText(diff === 0 ? 'Level.' : diff > 0 ? 'Left side sinks.' : 'Right side sinks.');
    audio.play(diff === 0 ? 'stamp' : 'thud');
    await wait(this.k, holdMs);
    this.scale.reset();
    this.note.setText('');
    return diff === 0;
  }

  /**
   * The worked answer, as moves on the scale: the same thing comes off both pans
   * until one box is alone. Then the answer goes back in and the scale sits level.
   */
  async solve(stepMs: number, speed?: { fast: boolean }): Promise<void> {
    const p = this.p;
    const ms = () => (speed?.fast ? 90 : stepMs);
    this.cardG.forEach((_, i) => i !== p.answer && this.drawCard(i, 'dim'));
    const steps = workSteps(p.eq);
    for (const step of steps.slice(1)) {
      await wait(this.k, ms());
      this.scale.set(step.eq);
      this.note.setText(step.note);
      audio.note(5, 0.035);
    }
    await wait(this.k, ms());
    this.scale.set(p.eq);
    this.note.setText('Check: put it in every box.');
    await wait(this.k, ms() * 0.6);
    await this.scale.test(p.options[p.answer], speed?.fast || this.k.reduced ? 0 : 420);
    this.note.setText('Level.');
    this.drawCard(p.answer, 'right');
    audio.note(8, 0.05);
    await wait(this.k, ms() * 0.6);
  }

  destroy(): void {
    this.scale.destroy();
    this.parts.forEach((part) => part.destroy());
  }
}

/* ================================================================ helpers */

function seedFor(tag: string): number {
  // New problems each run, same within a run so a reload is stable.
  const base = gameStore.meta.seed || 1;
  let h = base;
  for (const c of tag) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

function waitTap(k: Kit, text = 'Tap to continue'): Promise<void> {
  const hint = k.txt(256, 336, text, 10, '#ffd97d', undefined, 20);
  return new Promise((resolve) => {
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      hint.destroy();
      resolve();
    };
    // The press that answered the last card can't skip this one unread (first 150 ms), but a
    // press after that is never lost: it waits out the short guard and then continues.
    let armed = false;
    let ready = false;
    let queued = false;
    const press = () => (ready ? go() : armed ? (queued = true) : undefined);
    k.after(150, () => (armed = true));
    k.after(350, () => {
      ready = true;
      if (queued) go();
    });
    k.onDown(press);
    k.onKey((code) => {
      if (Kit.isAction(code) || Kit.digit(code) >= 0) press();
    });
  });
}

/** Wires taps and number keys to a board; resolves with the picked card. */
function pickOn(k: Kit, board: Board, idleMs = 0, onIdle?: () => void): Promise<number> {
  return new Promise((resolve) => {
    let done = false;
    const idle = idleMs && onIdle ? k.after(idleMs, () => !done && onIdle()) : null;
    const choose = (i: number) => {
      if (done || board.locked || i < 0 || i > 2) return;
      done = true;
      idle?.remove(false);
      resolve(i);
    };
    k.onDown((x, y) => choose(board.hit(x, y)));
    k.onKey((code) => choose(Kit.digit(code)));
  });
}

function feedbackRight(k: Kit, board: Board, i: number, streak: number): void {
  board.drawCard(i, 'right');
  board.pulse(i);
  audio.note(4 + Math.min(streak, 6), 0.06);
  k.burst(CARD_X[i], CARD_Y + CARD_H / 2, 'fx-spark', 6, 34);
}

/** Wrong card: put it on the scale and let the scale disagree. */
async function feedbackWrong(k: Kit, board: Board, i: number): Promise<void> {
  board.drawCard(i, 'wrong');
  k.shake(0.004, 140);
  await board.tryValue(i, 550);
}

/* ================================================================ lesson */

/** Class: the professor works one example, then you try one. Teaches with the animation, not text. */
export function playLesson(k: Kit, rule: Rule): void {
  k.bg('mgbg-desk-day');
  const [demo, attempt] = makeSet(rule, SETS.lesson, seedFor(`lesson-${rule}`));
  const word = rule === 'level' ? 'LEVEL' : 'BOTH SIDES';
  const sub =
    rule === 'level'
      ? 'A box is x. Weights push down, balloons pull up. Which x makes the scale sit level?'
      : 'Boxes on both sides now. Which x makes the scale sit level?';
  // Walked in late: the worked example already happened.
  const late = gameStore.run.late;
  void (async () => {
    await k.intro(word, late ? 'You walked in late. The example is already erased. Try one cold.' : sub, true);
    let board: Board | null = null;
    if (!late) {
      k.setGoal('Watch the professor work one.');
      k.setCount('Example');
      board = new Board(k, demo);
      board.locked = true;
      await new Promise((r) => k.after(500, () => r(null)));
      await board.solve(k.reduced ? 250 : 750);
      await waitTap(k, 'Your turn ▸');
      board.destroy();
    }
    board = new Board(k, attempt);
    k.setGoal('Your turn. Tap the card that fits.');
    k.setCount('Try one');
    const picked = await pickOn(k, board);
    board.locked = true;
    if (picked === attempt.answer) {
      feedbackRight(k, board, picked, 1);
      k.after(700, () => k.finish(3, 'Got it!', 'Same thing on the quiz tomorrow.'));
    } else {
      void feedbackWrong(k, board, picked).then(async () => {
        await board!.solve(k.reduced ? 200 : 750);
        await waitTap(k);
        k.finish(1, 'Not yet', 'That is what the practice is for.');
      });
    }
  })();
}

/* ============================================================== homework */

/**
 * Day 1, 10:00 PM. Six problems due at 11:59. By hand costs real clock time;
 * the AI button is free, instant, correct, and shows its work. Maya texts at
 * 10:30. Whatever is unsolved at 11:59 is missing.
 */
export interface HomeworkOptions {
  /** Clock at the start, in minutes since midnight. */
  start: number;
  /** No new problem starts at or after this time. */
  stopAt: number;
  /** 'desk': 10 PM, the 11:59 deadline and Maya's text. 'lunch': a café table before the shift. */
  mode: 'desk' | 'lunch';
}

/**
 * Homework time runs while you think, not when you answer: one game minute every this many
 * real milliseconds, about 25 minutes for eight seconds of staring. Locking in costs nothing
 * extra, so working it out by hand is a race against the clock, and the AI button (2 min, shown
 * on the clock as a flat cost while it types) is always the fast way out.
 */
export const HOMEWORK_MS_PER_MIN = 300;

export function playHomework(k: Kit, onClock: (minutes: number) => void, opts: HomeworkOptions = { start: DESK.start, stopAt: DESK.deadline + 1, mode: 'desk' }): void {
  const desk = opts.mode === 'desk';
  k.bg(desk ? 'mgbg-desk-night' : 'mgbg-desk-day');
  const problems = makeSet('level', SETS.homework, seedFor('homework'));
  let minutes = opts.start;
  // Picks up where the player left off (problems done at lunch count).
  let index = Math.min(problems.length, gameStore.run.work.length);
  let streak = 0;
  // LibraryScene asks about Maya's text when you sit down; the old in-game modal never fires now.
  let mayaAsked = true;
  const marks: Array<'hand' | 'ai' | 'missing'> = [...gameStore.run.work];

  const clockText = k.txt(96, 100, clock(minutes), 14, '#ffe7b0', undefined, 12);
  clockText.setBackgroundColor('#2b1b10').setPadding(6, 3, 6, 3);
  const dueText = k.txt(96, 122, desk ? 'Due 11:59 PM' : `Shift at ${clock(opts.stopAt + 15)}`, 9, '#ffb3a8', undefined, 12);
  dueText.setBackgroundColor('#2b1b10').setPadding(4, 1, 4, 1);
  // Walking away is always allowed: it is the player's time.
  const stopLabel = k.txt(96, 150, desk ? 'Go to bed' : 'Stop for now', 10, '#2b1b10', undefined, 12);
  stopLabel.setBackgroundColor('#f3e7cf').setPadding(6, 3, 6, 3);
  const stopHit = (x: number, y: number) => x > 44 && x < 150 && y > 138 && y < 162;
  // The live clock. Runs only while a problem is up and waiting on you.
  let thinking = false;
  let carry = 0;
  let expire: (() => void) | null = null;
  const urgentAt = opts.stopAt - 15;
  const paint = () => {
    clockText.setText(clock(minutes));
    clockText.setColor(minutes >= urgentAt ? '#ff8a7a' : '#ffe7b0');
  };
  k.onTick((dt) => {
    if (!thinking) return;
    carry += dt * 1000;
    let moved = false;
    while (carry >= HOMEWORK_MS_PER_MIN) {
      carry -= HOMEWORK_MS_PER_MIN;
      minutes += 1;
      moved = true;
    }
    if (!moved) return;
    onClock(minutes);
    paint();
    if (minutes % 5 === 0) audio.note(minutes >= urgentAt ? 7 : 1, minutes >= urgentAt ? 0.04 : 0.02);
    if (minutes >= opts.stopAt) {
      thinking = false;
      expire?.();
    }
  });

  const tick = (add: number) => {
    const from = minutes;
    minutes += add;
    onClock(minutes);
    if (k.reduced) {
      clockText.setText(clock(minutes));
      return;
    }
    const counter = { m: from };
    k.tween({ targets: counter, m: minutes, duration: Math.min(700, 30 * add), onUpdate: () => clockText.setText(clock(counter.m)) });
    audio.play(add > 5 ? 'whoosh' : 'ui');
  };

  // The AI button: big, friendly, always there.
  const aiG = k.gfx(11);
  const aiLabel = k.txt(419, 108, 'AI: Solve', 12, '#ffffff', undefined, 12);
  const aiSub = k.txt(419, 124, '2 min · correct', 8, '#d7e6ff', undefined, 12);
  const drawAI = (on: boolean) => {
    aiG.clear();
    if (!on) return;
    aiG.fillStyle(0x0d0f14, 0.6);
    aiG.fillRect(374, 96, 98, 40);
    aiG.fillStyle(0x3f6fae, 1);
    aiG.fillRect(370, 92, 98, 40);
    aiG.fillStyle(0x5b9ae6, 1);
    aiG.fillRect(370, 92, 98, 4);
  };
  drawAI(true);
  if (!k.reduced) k.tween({ targets: [aiLabel], scale: 1.06, duration: 600, yoyo: true, repeat: -1 });
  const aiHit = (x: number, y: number) => x > 364 && x < 472 && y > 86 && y < 138;

  const stamp = (text: string, color: string) => {
    const s = k.txt(256, PROMPT.top + PROMPT.h / 2, text, 24, color, undefined, 14).setStroke('#0d0f14', 4).setAngle(-8);
    if (!k.reduced) {
      s.setScale(1.6);
      k.tween({ targets: s, scale: 1, duration: 160, ease: 'Back.Out' });
    }
    audio.play('stamp');
    k.after(700, () => s.destroy());
  };

  const maya = (): Promise<void> =>
    new Promise((resolve) => {
      mayaAsked = true;
      audio.play('notify');
      const g = k.gfx(40);
      g.fillStyle(0x0d0f14, 0.55);
      g.fillRect(40, 78, 432, 264);
      g.fillStyle(0x1f2430, 1);
      g.fillRect(156, 110, 200, 200);
      g.fillStyle(0x2d3545, 1);
      g.fillRect(156, 110, 200, 22);
      const head = k.txt(256, 121, 'Maya', 12, '#ffffff', undefined, 41);
      const bubble = k.txt(256, 168, 'can you talk? audition stuff. kind of freaking out', 11, '#1f2430', 170, 41);
      bubble.setBackgroundColor('#e7eefc').setPadding(8, 6, 8, 6);
      const call = k.txt(256, 232, `Call her (30 min)`, 12, '#ffffff', undefined, 41).setBackgroundColor('#4fae5b').setPadding(10, 5, 10, 5);
      const later = k.txt(256, 272, 'Text: "later, sorry"', 12, '#2b1b10', undefined, 41).setBackgroundColor('#f3e7cf').setPadding(10, 5, 10, 5);
      const parts = [g, head, bubble, call, later];
      let done = false;
      const answer = (yes: boolean) => {
        if (done) return;
        done = true;
        parts.forEach((p) => p.destroy());
        gameStore.setMaya(yes ? 'called' : 'later');
        if (yes) gameStore.addBond('call');
        if (yes) {
          audio.play('heart');
          tick(DESK.call);
          k.pop(256, 200, 'You talk it through. She laughs once.', '#ffd97d', 12);
        } else {
          audio.play('bleep');
          k.pop(256, 200, 'Maya: ok', '#c9d4e8', 12);
        }
        k.after(900, resolve);
      };
      k.after(300, () => {
        k.onDown((_x, y) => {
          if (done) return;
          if (y > 216 && y < 250) answer(true);
          else if (y > 256 && y < 290) answer(false);
        });
        k.onKey((code) => {
          if (Kit.digit(code) === 0) answer(true);
          if (Kit.digit(code) === 1) answer(false);
        });
      });
    });

  const closeOut = () => {
    drawAI(false);
    aiLabel.setVisible(false);
    aiSub.setVisible(false);
    stopLabel.setVisible(false);
    if (!desk) {
      const done = marks.filter((m) => m && m !== 'missing').length;
      k.finish(done >= 4 ? 3 : done >= 2 ? 2 : 1, `${done} of ${problems.length} done`, `${problems.length - done} left for tonight.`);
      return;
    }
    for (let i = index; i < problems.length; i += 1) {
      marks[i] = 'missing';
      gameStore.markWork(i, 'missing');
    }
    const done = marks.filter((m) => m !== 'missing').length;
    const ai = marks.filter((m) => m === 'ai').length;
    const head = done === problems.length ? 'All submitted' : `Submitted ${done} of ${problems.length}`;
    const sub = !done ? 'Nothing went in. Quiz tomorrow.' : ai ? `AI did ${ai}. Quiz tomorrow, no AI.` : 'All by hand. Quiz tomorrow.';
    k.finish(done === problems.length ? 3 : done >= 4 ? 2 : 1, head, sub);
  };

  const next = async (): Promise<void> => {
    if (minutes >= DESK.mayaAt && !mayaAsked) await maya();
    if (index >= problems.length) return closeOut();
    if (minutes >= opts.stopAt) {
      stamp(desk ? '11:59 PM' : 'GO TO WORK', '#ffb3a8');
      k.setGoal(desk ? 'Submissions closed.' : 'Your shift is about to start.');
      k.after(900, closeOut);
      return;
    }
    const p = problems[index];
    const board = new Board(k, p);
    k.setCount(`${index + 1} / ${problems.length}`);
    k.setGoal('Tap the card that fits, or let AI solve it.');
    const result = await new Promise<{ ai: boolean; pick: number; stop?: boolean; late?: boolean }>((resolve) => {
      let done = false;
      const finishWith = (v: { ai: boolean; pick: number; stop?: boolean; late?: boolean }) => {
        if (done || board.locked) return;
        done = true;
        thinking = false;
        expire = null;
        board.locked = true;
        resolve(v);
      };
      expire = () => finishWith({ ai: false, pick: -1, late: true });
      thinking = true;
      k.onDown((x, y) => {
        if (aiHit(x, y)) finishWith({ ai: true, pick: -1 });
        else if (stopHit(x, y)) finishWith({ ai: false, pick: -1, stop: true });
        else {
          const i = board.hit(x, y);
          if (i >= 0) finishWith({ ai: false, pick: i });
        }
      });
      k.onKey((code) => {
        if (code === 'KeyA') finishWith({ ai: true, pick: -1 });
        if (code === 'KeyS') finishWith({ ai: false, pick: -1, stop: true });
        const d = Kit.digit(code);
        if (d >= 0 && d <= 2) finishWith({ ai: false, pick: d });
      });
    });
    if (result.stop) {
      board.destroy();
      closeOut();
      return;
    }
    if (result.late) {
      // Ran out mid-problem: next() stamps the deadline.
      board.destroy();
      void next();
      return;
    }
    if (result.ai) {
      audio.play('pop');
      tick(DESK.byAI);
      // The AI shows its work at a readable pace. Tap to hurry it; watching is the player's call.
      const speed = { fast: false };
      let solving = true;
      k.onDown(() => {
        if (solving) speed.fast = true;
      });
      k.onKey((code) => {
        if (solving && Kit.isAction(code)) speed.fast = true;
      });
      k.setGoal('AI shows its work. Tap to skip.');
      await board.solve(k.reduced ? 200 : 520, speed);
      solving = false;
      const skipped = speed.fast;
      // Past 11:59 the portal is closed, even for the AI.
      const lateAI = desk && minutes > DESK.deadline;
      stamp(lateAI ? 'TOO LATE' : 'SUBMITTED', lateAI ? '#ffb3a8' : '#5b9ae6');
      marks[index] = lateAI ? 'missing' : 'ai';
      gameStore.markWork(index, marks[index], false, !skipped);
      streak = 0;
      await new Promise((r) => k.after(650, () => r(null)));
    } else if (result.pick === p.answer) {
      streak += 1;
      feedbackRight(k, board, result.pick, streak);
      marks[index] = 'hand';
      gameStore.markWork(index, minutes > DESK.deadline ? 'missing' : 'hand');
      if (minutes > DESK.deadline) marks[index] = 'missing';
      await new Promise((r) => k.after(750, () => r(null)));
    } else {
      streak = 0;
      tick(DESK.wrongExtra);
      await feedbackWrong(k, board, result.pick);
      await board.solve(k.reduced ? 200 : 520);
      const late = minutes > DESK.deadline;
      marks[index] = late ? 'missing' : 'hand';
      gameStore.markWork(index, marks[index], true);
      await waitTap(k, 'Got it ▸');
    }
    board.destroy();
    index += 1;
    void next();
  };

  void (async () => {
    onClock(minutes);
    const left = problems.length - index;
    await k.intro(
      `${left} LEFT`,
      desk ? 'Due 11:59 PM. The clock runs while you think. S: go to bed.' : `Shift at ${clock(opts.stopAt + 15)}. The clock runs while you think. S: stop.`,
      true,
    );
    void dueText;
    void next();
  })();
}

/* ============================================================== practice */

/**
 * Day 2, in class, after the round table: three more, alone. The table's three
 * count as problems 1 to 3; these are 4 to 6. Stall or slip and the professor
 * works it with you.
 */
export function playPractice(k: Kit): void {
  k.bg('mgbg-desk-day');
  const problems = makeSet('both', SETS.practice, seedFor('practice'));
  const offset = 3;
  let index = 0;
  let streak = 0;
  const prof = k.txt(420, 104, 'Professor', 10, '#fff8eb', undefined, 12).setBackgroundColor('#7a4424').setPadding(5, 2, 5, 2).setVisible(false);

  const next = async (): Promise<void> => {
    if (index >= problems.length) {
      k.finish(3, 'Six of six, in class', 'Three as a table, three alone. Nothing to take home.');
      return;
    }
    const p = problems[index];
    const board = new Board(k, p);
    k.setCount(`${offset + index + 1} / ${offset + problems.length}`);
    k.setGoal('Which x makes it level? Same moves as the table.');
    let helped = false;
    const help = async () => {
      if (helped || board.locked) return;
      helped = true;
      board.locked = true;
      prof.setVisible(true);
      audio.play('notify');
      await board.solve(k.reduced ? 200 : 560);
      prof.setVisible(false);
      board.locked = false;
      // redraw so the player can now pick it themselves
      p.options.forEach((_, i) => board.drawCard(i, 'idle'));
    };
    let pick = await pickOn(k, board, 7000, () => void help());
    let stumbled = false;
    while (pick !== p.answer) {
      stumbled = true;
      board.locked = true;
      await feedbackWrong(k, board, pick);
      board.locked = false;
      board.drawCard(pick, 'idle');
      await help();
      board.locked = false;
      pick = await pickOn(k, board);
    }
    board.locked = true;
    streak = stumbled ? 0 : streak + 1;
    feedbackRight(k, board, pick, streak);
    gameStore.markWork(offset + index, 'hand', stumbled || helped);
    await new Promise((r) => k.after(700, () => r(null)));
    board.destroy();
    index += 1;
    void next();
  };

  void (async () => {
    await k.intro('YOUR TURN', 'Three more, alone. Stuck? The professor comes over.', true);
    void next();
  })();
}

/* ================================================================== quiz */

/**
 * The whole quiz on one clock. Day 1 ('level', the morning after the homework): all twists and
 * five seconds a problem, so only what you actually learned gets you through. Day 2 ('both',
 * after working it out at the table and practising in class): it ramps up, and there's room to think.
 */
export const QUIZ = {
  level: { seconds: 20, tiers: SETS.quizHard },
  both: { seconds: 60, tiers: SETS.quizEasy },
} as const;

/**
 * Day 2's quiz is the session itself: the three problems the table worked out together, in order,
 * then the first one you practised alone after. (Fresh answer order, same equations.)
 */
function day2Quiz(): Problem[] {
  const r = rng(seedFor('quiz-both'));
  const practice = makeSet('both', SETS.practice, seedFor('practice'))[0];
  return [...TABLE_PROBLEMS.map((p) => problemFor(p.eq, 'both', 'develop', r)), problemFor(practice.eq, 'both', practice.tier, r)];
}

/** Next morning. Four problems against one clock, no AI, no hints, no feedback until the end. */
export function playQuiz(k: Kit, rule: Rule): void {
  k.bg('mgbg-desk-day');
  const QUIZ_SECONDS: number = QUIZ[rule].seconds;
  const problems = rule === 'both' ? day2Quiz() : makeSet(rule, [...QUIZ[rule].tiers], seedFor(`quiz-${rule}`));
  const results: boolean[] = [];
  let index = 0;
  const marks = k.txt(256, 344, '', 12, '#ffd97d', undefined, 12);

  // One clock for the whole quiz. Out of time: everything unanswered is wrong.
  let left = QUIZ_SECONDS;
  let running = false;
  let over = false;
  let lastWhole = QUIZ_SECONDS;
  let board: Board | null = null;
  let timeUp: (() => void) | null = null;
  const bar = k.gfx(12);
  const secs = k.txt(468, 329, '', 10, '#fff8eb', undefined, 12).setOrigin(1, 0.5);
  const drawBar = () => {
    const f = Math.max(0, left / QUIZ_SECONDS);
    bar.clear();
    bar.fillStyle(0x2b1b10, 1);
    bar.fillRect(54, 326, 384, 7);
    bar.fillStyle(f > 0.25 ? 0xd9a441 : 0xc0392b, 1);
    bar.fillRect(56, 328, Math.round(380 * f), 3);
    secs.setText(`${Math.ceil(left)}s`).setColor(f > 0.25 ? '#fff8eb' : '#ff8a7a');
  };
  drawBar();
  k.onTick((dt) => {
    if (!running || over) return;
    left -= dt;
    const whole = Math.ceil(left);
    if (whole < lastWhole) {
      lastWhole = whole;
      if (whole <= 5 && whole > 0) audio.note(1, 0.05);
    }
    if (left <= 0) {
      left = 0;
      over = true;
      timeUp?.();
    }
    drawBar();
  });

  const next = async (): Promise<void> => {
    if (index >= problems.length || over) return reveal();
    const p = problems[index];
    board = new Board(k, p);
    k.setCount(`${index + 1} / ${problems.length}`);
    k.setGoal('Which x makes it level?');
    const pick = await Promise.race([pickOn(k, board), new Promise<number>((r) => (timeUp = () => r(-1)))]);
    timeUp = null;
    board.locked = true;
    if (pick < 0) {
      board.destroy();
      return reveal();
    }
    board.drawCard(pick, 'picked');
    audio.play('scribble');
    results.push(pick === p.answer);
    await new Promise((r) => k.after(300, () => r(null)));
    board.destroy();
    index += 1;
    void next();
  };

  const reveal = () => {
    running = false;
    const unanswered = problems.length - results.length;
    while (results.length < problems.length) results.push(false);
    gameStore.setQuiz(results);
    const score = results.filter(Boolean).length;
    marks.setText(results.map((r) => (r ? '✓' : '✗')).join('  '));
    const sub = unanswered ? `Time. ${unanswered} left blank.` : 'Handed back at the end of class.';
    k.finish(score >= 3 ? 3 : score === 2 ? 2 : 1, `Quiz ${score}/${problems.length}`, sub);
  };

  void (async () => {
    await k.intro('QUIZ', rule === 'both' ? `The table's three problems, then yours. ${QUIZ_SECONDS} seconds.` : `Phones away. No AI. ${QUIZ_SECONDS} seconds, four problems.`, true);
    running = true;
    void next();
  })();
}
