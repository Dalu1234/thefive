import Phaser from 'phaser';
import { audio } from '../systems/AudioSystem';
import { ICON_PAD } from '../art/minigameArt';
import { blurFor } from '../config/balanceConfig';
import { blend } from '../systems/blend';
import { clock, parseClock } from '../systems/clock';
import { gameStore } from '../systems/GameState';
import { Kit } from './kit';

export { playBarista } from './barista';

interface Exchange {
  line: string;
  /** [lands, lands wrong]. Shown in random order: the side gives nothing away. */
  replies: [string, string];
  responses: [string, string];
  emote: string;
}

/**
 * Maya says weird, sincere things with a straight face. Both replies are things a tired person
 * would actually say; one of them lands wrong, and you find out which from her face.
 */
const CHAT: Exchange[] = [
  {
    line: "I've decided I'm a morning person now. I haven't slept. That's how it starts.",
    replies: ["Bold. What's day two look like?", "That's not how any of it works."],
    responses: ['Coffee. Denial. Possibly a hat. You can join.', '...It was a joke. Mostly. Okay.'],
    emote: 'note',
  },
  {
    line: "Waffles ate a hair tie. The vet says she's \"fine.\" The vet did air quotes.",
    replies: ["Vets don't do air quotes. Get a second vet.", 'Did you at least get a receipt for the hair tie?'],
    responses: ["RIGHT? I'm getting a cat specialist. A cat lawyer, if they have those.", '...It was a hair tie. It was free. She is fine, I guess.'],
    emote: 'sparkle',
  },
  {
    line: 'How are you doing, though? Actually. One to raccoon.',
    replies: ['Raccoon in a dumpster. But a nice dumpster.', "I'm fine. The raccoon scale isn't real."],
    responses: ['Nice dumpster. Okay. We can work with nice dumpster.', "...It's real to me. Okay. Fine is fine."],
    emote: 'heart',
  },
  {
    line: "...There's one fry left. I need you to know I'm thinking about it.",
    replies: ['Split it. Witnesses present.', "Take it. I'm not hungry anyway."],
    responses: ['Witnessed. This is legally binding friendship now.', "...You haven't eaten all day. I'm eating it. But I'm worried about you."],
    emote: 'heart',
  },
];

/** Seconds to answer before the silence answers for you. Less when you're running on fumes. */
const ANSWER_S = 7;
/** Game minutes that pass per real second while you sit there. Lunch is not free. */
const MIN_PER_S = 1;
/** Sitting down, ordering, the first bite: minutes gone before she says anything. */
const SIT_DOWN_MIN = 10;

/** How many game minutes the last lunch took. The game clock is advanced live as it runs. */
export let friendChatMinutes = 45;

/** Eat with a friend. Pick what to say, fast; the clock to your shift keeps running. */
export function playFriendChat(k: Kit): void {
  const { energy, wellbeing } = gameStore.sim.resources;
  const blur = blurFor(energy, wellbeing);
  const answerS = ANSWER_S * (energy > 30 ? 1 : energy > 15 ? 0.8 : 0.65);
  const startMin = parseClock(gameStore.sim.time) ?? 12 * 60;
  let elapsedS = 0;
  friendChatMinutes = SIT_DOWN_MIN;

  k.bg('mgbg-friend');
  const friend = k.add(k.scene.add.sprite(256, 300, 'friend', 0).setOrigin(0.5, 1).setScale(3), 3);
  friend.play('friend-idle');
  k.bg('mgbg-table', 5);
  k.img('mg-sandwich', 160, 290, 2, 6);
  k.img('mg-fries', 352, 286, 2, 6);

  const hearts: Phaser.GameObjects.Image[] = [];
  k.txt(128, 96, 'Friendship', 10, '#7a4424', undefined, 8);
  // One heart per exchange: each reply that lands fills one.
  for (let i = 0; i < CHAT.length; i += 1) hearts.push(k.img('mg-heart-empty', 256 + (i - (CHAT.length - 1) / 2) * 30, 96, 2.5, 8));
  let filled = 0;
  const fillHeart = () => {
    if (filled >= hearts.length) return;
    const h = hearts[filled];
    filled += 1;
    h.setTexture('mg-heart');
    audio.play('heart');
    k.burst(h.x, h.y, 'fx-spark', 6, 26);
    if (!k.reduced) k.tween({ targets: h, scale: 3.6, duration: 120, yoyo: true });
  };

  // The clock to the shift, ticking the whole time.
  const clockText = k.txt(404, 96, '', 10, '#7a4424', undefined, 8);
  const shiftAt = 14 * 60;
  const drawClock = () => {
    const now = startMin + friendChatMinutes;
    // The real game clock moves with it, so the HUD time and "Shift in" count down live.
    gameStore.setTime(clock(now));
    const left = shiftAt - now;
    clockText.setText(left > 0 ? `${clock(now)} · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left` : `${clock(now)} · LATE`);
    clockText.setColor(left <= 15 ? '#c0392b' : '#7a4424');
  };
  drawClock();

  const bubbleG = k.gfx(9);
  const said = k.txt(256, 142, '', 12, '#2b1b10', 290, 10);
  const mine = k.txt(256, 238, '', 11, '#fff8eb', 300, 10).setBackgroundColor('#4f6fb8').setPadding(8, 4, 8, 4).setVisible(false);
  const replyG = k.gfx(11);
  const replyTexts = [0, 1].map((i) => k.txt(150 + i * 212, 318, '', 11, '#2b1b10', 180, 12));
  const timerG = k.gfx(12);

  let step = 0;
  let good = 0;
  let typing: Phaser.Time.TimerEvent | null = null;
  let typedFull = '';
  let onTyped: (() => void) | null = null;
  let choosing = false;
  let waitS = 0;
  /** Which shown side holds the reply that lands: re-rolled every exchange. */
  let order: [number, number] = [0, 1];
  let flicker: Phaser.Time.TimerEvent | null = null;

  const drawBubble = () => {
    bubbleG.clear();
    bubbleG.fillStyle(0x2b1b10, 1);
    bubbleG.fillRect(98, 118, 316, 50);
    bubbleG.fillRect(250, 166, 12, 8);
    bubbleG.fillStyle(0xfffdf7, 1);
    bubbleG.fillRect(100, 120, 312, 46);
    bubbleG.fillRect(252, 166, 8, 6);
  };

  const type = (text: string, done: () => void) => {
    typedFull = text;
    onTyped = done;
    let i = 0;
    said.setText('');
    typing?.remove(false);
    typing = k.every(28, () => {
      i += 1;
      said.setText(text.slice(0, i));
      if (i % 2 === 0 && text[i - 1] !== ' ') audio.blip(560);
      if (i >= text.length) finishTyping();
    });
  };

  const finishTyping = () => {
    if (!onTyped) return;
    typing?.remove(false);
    typing = null;
    said.setText(typedFull);
    const cb = onTyped;
    onTyped = null;
    cb();
  };

  /** Tired, or low, the two replies bleed into each other. */
  const paintReplies = (ex: Exchange) => {
    order.forEach((which, i) => {
      const own = ex.replies[which];
      const other = ex.replies[1 - which];
      replyTexts[i].setText(`${i + 1}  ${blend(own, other, blur)}`);
    });
  };

  const showReplies = (ex: Exchange) => {
    choosing = true;
    waitS = 0;
    order = Math.random() < 0.5 ? [0, 1] : [1, 0];
    replyG.clear();
    [0, 1].forEach((i) => {
      const x = 150 + i * 212;
      replyG.fillStyle(0x2b1b10, 1);
      replyG.fillRect(x - 100, 298, 200, 40);
      replyG.fillStyle(0xfff3d6, 1);
      replyG.fillRect(x - 98, 300, 196, 36);
      replyG.fillStyle(0xffffff, 0.7);
      replyG.fillRect(x - 97, 301, 194, 3);
      replyTexts[i].setVisible(true);
    });
    paintReplies(ex);
    if (blur > 0) flicker = k.every(blur > 0.4 ? 260 : 420, () => paintReplies(ex));
    replyG.setVisible(true);
  };

  const hideReplies = () => {
    choosing = false;
    flicker?.remove(false);
    flicker = null;
    replyG.setVisible(false);
    timerG.clear();
    replyTexts.forEach((t) => t.setVisible(false));
  };

  const ask = () => {
    const ex = CHAT[step];
    drawBubble();
    mine.setVisible(false);
    type(ex.line, () => showReplies(ex));
  };

  /** She lets her reply sit for a beat; a tap moves on once it's been read (after 400 ms). */
  let skipLinger: (() => void) | null = null;
  const lingerThen = (ms: number, fn: () => void) => {
    let fired = false;
    const go = () => {
      if (fired) return;
      fired = true;
      skipLinger = null;
      fn();
    };
    k.after(ms, go);
    k.after(Math.min(400, ms), () => {
      if (!fired) skipLinger = go;
    });
  };

  const next = (response: string) => {
    k.after(600, () => {
      mine.setVisible(false);
      type(response, () => {
        step += 1;
        const linger = response.length * 40;
        if (step < CHAT.length) lingerThen(Math.max(1000, linger), ask);
        else {
          const rank = good >= 4 ? 3 : good >= 2 ? 2 : 1;
          // Lunch is over: the clock stops here, not when the result card is tapped away.
          chatOver = true;
          const sub =
            rank === 3 ? 'She leaves smiling. You almost do.' : rank === 2 ? 'Some of it landed. Some of it was a raccoon.' : 'She says "see you in class." Like a receptionist.';
          lingerThen(Math.max(900, linger), () => k.finish(rank, rank === 3 ? 'Quality time' : rank === 2 ? 'Lunch, mostly' : 'Awkward lunch', sub));
        }
      });
    });
  };

  const answer = (i: number) => {
    if (!choosing || i < 0 || i > 1) return;
    const ex = CHAT[step];
    const which = order[i];
    hideReplies();
    audio.play('ui');
    mine.setText(`You: ${ex.replies[which]}`).setVisible(true);
    const lands = which === 0;
    const emote = k.img(`emote-${lands ? ex.emote : 'dots'}`, friend.x + 44, friend.y - 128, 2.5, 12);
    k.tween({ targets: emote, y: emote.y - 12, alpha: 0, delay: 900, duration: 400, onComplete: () => emote.destroy() });
    if (lands) {
      good += 1;
      if (!k.reduced) k.tween({ targets: friend, y: 288, duration: 120, yoyo: true, repeat: 1 });
      fillHeart();
    } else {
      k.slip(256, 200, 'landed-wrong');
    }
    if (step === CHAT.length - 1 && lands) splitFry();
    next(ex.responses[which]);
  };

  let chatOver = false;

  /** Too slow: she fills the silence herself. */
  const silence = () => {
    hideReplies();
    k.slip(256, 200, 'zoned-out');
    const emote = k.img('emote-dots', friend.x + 44, friend.y - 128, 2.5, 12);
    k.tween({ targets: emote, y: emote.y - 12, alpha: 0, delay: 900, duration: 400, onComplete: () => emote.destroy() });
    next(Phaser.Utils.Array.GetRandom(['...You went somewhere just now. Okay.', 'Hello? Earth to you. Okay, I will talk.', "You're doing the stare. I'll just keep going."]));
  };

  k.onTick((dt) => {
    if (chatOver) return;
    // Time runs while she talks, while you think, while you read. Tapping through is faster.
    elapsedS += dt;
    const minutes = SIT_DOWN_MIN + Math.floor(elapsedS * MIN_PER_S);
    if (minutes !== friendChatMinutes) {
      friendChatMinutes = minutes;
      drawClock();
    }
    if (!choosing) return;
    waitS += dt;
    const left = Math.max(0, 1 - waitS / answerS);
    timerG.clear();
    timerG.fillStyle(0x2b1b10, 1);
    timerG.fillRect(54, 287, 404, 6);
    timerG.fillStyle(left > 0.35 ? 0xd9a441 : 0xc0392b, 1);
    timerG.fillRect(56, 289, Math.round(400 * left), 2);
    if (waitS >= answerS) silence();
  });

  const splitFry = () => {
    const fry = k.img('mg-fry', 256, 250, 3, 13);
    audio.play('pop');
    k.tween({ targets: fry, y: 230, duration: 200, yoyo: true, onComplete: () => {
      fry.destroy();
      // The fry is 4x13 inside an ICON_PAD margin: split it after its 6th row, margins included.
      const P = ICON_PAD;
      const a = k.img('mg-fry', 256, 250, 3, 13).setCrop(0, 0, 4 + P * 2, 6 + P);
      const b = k.img('mg-fry', 256, 250, 3, 13).setCrop(0, 6 + P, 4 + P * 2, 7 + P);
      k.tween({ targets: a, x: 200, y: 276, angle: -40, duration: 360 });
      k.tween({ targets: b, x: 312, y: 276, angle: 40, duration: 360 });
      k.burst(256, 250, 'fx-spark', 8, 30);
    } });
  };

  k.onDown((x, y) => {
    if (onTyped) {
      finishTyping();
      return;
    }
    if (skipLinger) return skipLinger();
    if (!choosing || y < 290) return;
    answer(x < 256 ? 0 : 1);
  });
  k.onKey((code) => {
    if (onTyped && Kit.isAction(code)) {
      finishTyping();
      return;
    }
    if (skipLinger && Kit.isAction(code)) return skipLinger();
    const d = Kit.digit(code);
    if (d >= 0) answer(d);
  });

  k.setGoal('Pick what to say. The clock is running.');
  k.setCount('');
  k.intro('CATCH UP', 'Say the right thing, fast. Shift at 2:00.').then(ask);
}
