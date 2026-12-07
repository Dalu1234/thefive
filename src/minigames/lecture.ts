import Phaser from 'phaser';
import { audio } from '../systems/AudioSystem';
import { gameStore } from '../systems/GameState';
import { labelStyle } from '../ui/theme';
import { AREA, Kit, type Rank } from './kit';

// Day 1's lesson is the balance scale (see level.ts), so the notes are about that.
const KEY_TERMS = ['Box = x', 'Weight: down', 'Balloon: up', 'Level = equal', 'Undo both', 'Check your x', 'Quiz Tuesday'];
const FILLER = ['um...', 'so basically', 'as you know', 'moving on', 'right?', 'anyway', 'trivially', 'and so on', 'uh, where was I'];
const LANES = [116, 156, 196, 236];
const BOARD = { x: AREA.x + 9, y: AREA.y + 9, w: 414, h: 180 };
const SLOTS = [
  { x: 118, y: 298 },
  { x: 214, y: 298 },
  { x: 310, y: 298 },
  { x: 118, y: 324 },
  { x: 214, y: 324 },
];

interface Word {
  text: Phaser.GameObjects.Text;
  key: boolean;
  speed: number;
  done: boolean;
  /** Gold ideas weave: they bob across lanes and surge, so you have to track them. */
  baseY: number;
  phase: number;
  amp: number;
  freq: number;
}

/** Catch the key ideas drifting across the chalkboard and ignore the filler. */
export function playLecture(k: Kit): void {
  k.bg('mgbg-chalk');
  const shape = k.add(k.scene.make.graphics({}, false), 0);
  shape.fillStyle(0xffffff, 1);
  shape.fillRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
  const mask = shape.createGeometryMask();

  const prof = k.add(k.scene.add.sprite(440, 284, 'professor', 0).setOrigin(0.5, 1).setScale(2), 12);
  prof.play('professor-idle');
  prof.setFlipX(true);
  const pencil = k.img('mg-pencil', 80, 320, 2, 14).setAngle(-30);

  const needed = SLOTS.length;
  const words: Word[] = [];
  let caught = 0;
  let missed = 0;
  let fluff = 0;
  let spawnIn = 0.2;
  let lastLane = -1;
  let elapsed = 0;
  let ended = false;
  let keyQueue = Phaser.Utils.Array.Shuffle([...KEY_TERMS]);
  const noted = new Set<string>();

  const laneTail: Array<Word | null> = LANES.map(() => null);
  const laneFree = (lane: number) => {
    const tail = laneTail[lane];
    return !tail || tail.done || tail.text.x + tail.text.width < BOARD.x + BOARD.w - 24;
  };

  const spawn = () => {
    const open = LANES.map((_, i) => i).filter((i) => i !== lastLane && laneFree(i));
    if (!open.length) return;
    const lane = Phaser.Utils.Array.GetRandom(open);
    lastLane = lane;
    const wantKey = Math.random() < 0.48;
    let label: string;
    if (wantKey) {
      if (!keyQueue.length) {
        const onBoard = new Set(words.filter((w) => !w.done && w.key).map((w) => w.text.text.replace('★ ', '')));
        const fresh = KEY_TERMS.filter((term) => !noted.has(term) && !onBoard.has(term));
        keyQueue = Phaser.Utils.Array.Shuffle(fresh.length ? fresh : [...KEY_TERMS]);
      }
      label = keyQueue.pop()!;
    } else {
      label = Phaser.Utils.Array.GetRandom(FILLER);
    }
    const text = k.add(
      k.scene.add
        .text(BOARD.x + BOARD.w + 10, LANES[lane], wantKey ? `★ ${label}` : label, labelStyle(wantKey ? 14 : 11, wantKey ? '#ffd152' : '#dfe9e3'))
        .setOrigin(0, 0.5),
      wantKey ? 6 : 5,
    );
    text.setMask(mask);
    if (!wantKey) text.setAlpha(0.72);
    else text.setShadow(0, 0, '#ffe7a0', 6, false, true);
    text.setAngle(Math.random() * 4 - 2);
    const ahead = laneTail[lane];
    // The professor speeds up as the lecture goes: about 2x the old pace at the start, ~3x by the end.
    const ramp = 1 + Math.min(elapsed, 24) * 0.025;
    let speed = (wantKey ? 205 + Math.random() * 50 : 130 + Math.random() * 70) * ramp;
    // Filler keeps its lane order; gold ideas weave, so they're allowed to overtake.
    if (!wantKey && ahead && !ahead.done) speed = Math.min(speed, ahead.speed);
    const word: Word = {
      text,
      key: wantKey,
      speed,
      done: false,
      baseY: LANES[lane],
      phase: Math.random() * Math.PI * 2,
      amp: wantKey ? 16 + Math.random() * 12 : 0,
      freq: wantKey ? 3 + Math.random() * 2.5 : 0,
    };
    laneTail[lane] = word;
    words.push(word);
  };

  // Start mid-lecture so the board is already busy when the intro card lifts.
  for (let i = 0; i < 4; i += 1) {
    const before = words.length;
    spawn();
    if (words.length > before) words[before].text.x = BOARD.x + 140 + i * 90;
  }

  const writeNote = (label: string) => {
    const slot = SLOTS[caught];
    caught += 1;
    noted.add(label.replace('★ ', ''));
    const note = k.txt(slot.x, slot.y, label.replace('★ ', ''), 11, '#2b4a8a', undefined, 9);
    note.setScale(0.2);
    k.tween({ targets: note, scale: 1, duration: 200, ease: 'Back.Out' });
    k.tween({ targets: pencil, x: slot.x + 40, y: slot.y + 6, duration: 160, ease: 'Sine.Out' });
    k.after(120, () => audio.play('scribble'));
    k.setCount(`${caught} / ${needed}`);
    if (caught >= needed) wrapUp();
  };

  const catchWord = (word: Word) => {
    if (word.done) return;
    word.done = true;
    if (!word.key) {
      fluff += 1;
      audio.play('buzz');
      const fx = word.text.x + word.text.width / 2;
      k.pop(fx, word.text.y - 16, `Wrong note! "${word.text.text}"`, '#ff8a80', 10);
      k.slip(fx, word.text.y, 'wrong-note');
      k.tween({ targets: pencil, angle: -10, duration: 60, yoyo: true, repeat: 2 });
      k.tween({ targets: word.text, alpha: 0, duration: 200, onComplete: () => word.text.destroy() });
      return;
    }
    audio.play('pop');
    const cx = word.text.x + word.text.width / 2;
    k.burst(cx, word.text.y, 'fx-dust', 8, 36);
    k.pop(cx, word.text.y - 18, 'Noted!', '#ffd152', 12);
    k.tween({ targets: word.text, scale: 1.3, alpha: 0, duration: 180, onComplete: () => word.text.destroy() });
    writeNote(word.text.text);
  };

  const wrapUp = () => {
    if (ended) return;
    ended = true;
    words.forEach((w) => {
      if (!w.done) k.tween({ targets: w.text, alpha: 0, duration: 250 });
      w.done = true;
    });
    const bubble = k.txt(372, 196, gameStore.run.late ? 'Okay. Try one yourself.' : 'Okay. Now an example.', 11, '#2b1b10', 140, 14);
    bubble.setBackgroundColor('#fff8eb').setPadding(6, 4, 6, 4);
    audio.play('notify');
    const misses = missed + fluff;
    const rank: Rank = misses <= 1 ? 3 : misses <= 4 ? 2 : 1;
    const sub = misses ? `${misses} slip${misses === 1 ? '' : 's'}. Focus is expensive on four hours of sleep.` : 'Clean notes. Still tiring.';
    k.after(1100, () => k.finish(rank, 'Notes taken!', sub));
  };

  k.onTick((dt) => {
    if (ended) return;
    elapsed += dt;
    spawnIn -= dt;
    if (spawnIn <= 0) {
      spawnIn = Math.max(0.38, 0.6 - elapsed * 0.009);
      spawn();
    }
    for (const w of words) {
      if (w.done) continue;
      if (w.key) {
        // Surge and swerve: speed pulses, and the word swings up to a lane and a half either way.
        const t = elapsed * w.freq + w.phase;
        w.text.x -= w.speed * (1 + 0.35 * Math.sin(t * 0.7)) * dt;
        w.text.y = Phaser.Math.Clamp(w.baseY + Math.sin(t) * w.amp, BOARD.y + 14, BOARD.y + BOARD.h - 14);
      } else {
        w.text.x -= w.speed * dt;
      }
      if (w.text.x + w.text.width < BOARD.x) {
        w.done = true;
        if (w.key) {
          missed += 1;
          k.pop(BOARD.x + 70, w.text.y, 'Wait, what was that?', '#bcd3ea', 10);
          k.slip(BOARD.x + 70, w.text.y, 'missed-idea');
        }
        w.text.destroy();
      }
    }
    if (elapsed > 24) {
      while (caught < needed) writeNote(KEY_TERMS.find((term) => !noted.has(term)) ?? KEY_TERMS[0]);
    }
  });

  k.onDown((x, y) => {
    if (ended || y > BOARD.y + BOARD.h + 8) return;
    const candidates = words.filter((w) => !w.done && k.hits(w.text, x, y, 12));
    if (!candidates.length) return;
    candidates.sort((a, b) => Number(b.key) - Number(a.key));
    catchWord(candidates[0]);
  });
  k.onKey((code) => {
    if (!Kit.isAction(code) || ended) return;
    // The pen takes whatever is leftmost on the board, filler included, so mashing costs.
    const visible = words.filter((w) => !w.done && w.text.x < BOARD.x + BOARD.w - 20);
    visible.sort((a, b) => a.text.x - b.text.x);
    if (visible[0]) catchWord(visible[0]);
  });

  k.setGoal('Tap the gold ★ ideas.');
  k.setCount(`0 / ${needed}`);
  void k.intro('TAKE NOTES!', 'Tap the gold ★ words. Filler or a missed idea costs energy.');
}
