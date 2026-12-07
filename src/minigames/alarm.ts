import { audio } from '../systems/AudioSystem';
import { AREA, Kit, type Rank } from './kit';

const SNOOZE_LINES = ['SNOOZE!', 'Five more min...', 'OKAY, OKAY!'];

/** Smack the bouncing alarm clock three times. It speeds up after each hit while the student's eyes open. */
export function playAlarm(k: Kit): void {
  k.bg('mgbg-alarm');
  const eyes = k.gfx(2);
  const clock = k.img('mg-clock', 300, 150, 3, 6);
  const ringA = k.txt(0, 0, 'RING!', 11, '#d94b43', undefined, 7).setStroke('#fff8eb', 3);
  const ringB = k.txt(0, 0, 'RING!', 11, '#d94b43', undefined, 7).setStroke('#fff8eb', 3);
  ringA.setPosition(clock.x - 44, clock.y - 30);
  ringB.setPosition(clock.x + 44, clock.y - 30);

  const needed = 3;
  let hits = 0;
  let misses = 0;
  let vx = 150;
  let vy = 115;
  let dizzy = 0;
  let ringing = true;
  let time = 0;
  let ringClock = 0;

  const drawEyes = (state: number) => {
    eyes.clear();
    const eye = (bx: number) => {
      const p = k.at(bx, 62);
      eyes.fillStyle(0xf6c8a2, 1);
      eyes.fillRect(p.x, p.y, 9, 6);
      if (state === 1) {
        eyes.fillStyle(0x8c6249, 1);
        eyes.fillRect(p.x, p.y + 1, 9, 3);
        eyes.fillStyle(0x2b1b10, 1);
        eyes.fillRect(p.x, p.y + 3, 9, 3);
      } else if (state >= 2) {
        eyes.fillStyle(0x2b1b10, 1);
        eyes.fillRect(p.x + 1, p.y - 2, 6, 8);
        eyes.fillStyle(0xffffff, 1);
        eyes.fillRect(p.x + 1, p.y - 2, 3, 3);
      }
    };
    if (state > 0) {
      eye(15);
      eye(20);
    }
  };

  const bounds = { left: AREA.x + 36, right: AREA.x + AREA.w - 36, top: AREA.y + 36, bottom: AREA.y + 170 };

  k.onTick((dt) => {
    time += dt;
    if (!ringing) return;
    if (dizzy > 0) {
      dizzy -= dt;
      clock.angle += dt * 720;
      return;
    }
    clock.x += vx * dt;
    clock.y += vy * dt;
    if (clock.x < bounds.left || clock.x > bounds.right) {
      vx = -vx;
      clock.x = Math.max(bounds.left, Math.min(bounds.right, clock.x));
    }
    if (clock.y < bounds.top || clock.y > bounds.bottom) {
      vy = -vy;
      clock.y = Math.max(bounds.top, Math.min(bounds.bottom, clock.y));
    }
    clock.angle = k.reduced ? 0 : Math.sin(time * 42) * 12;
    const wob = Math.sin(time * 30) * 3;
    const ringX = Math.max(AREA.x + 70, Math.min(AREA.x + AREA.w - 70, clock.x));
    ringA.setPosition(ringX - 44, clock.y - 30 + wob);
    ringB.setPosition(ringX + 44, clock.y - 30 - wob);
    ringClock -= dt;
    if (ringClock <= 0) {
      ringClock = 0.42;
      audio.play('ring');
    }
  });

  const smack = () => {
    if (!ringing || dizzy > 0) return;
    hits += 1;
    audio.play('bonk');
    k.shake(0.008, 120);
    k.burst(clock.x, clock.y, 'fx-spark', 10, 50);
    k.pop(clock.x, clock.y - 48, SNOOZE_LINES[hits - 1], '#ffd152', 14);
    k.setCount(`${hits} / ${needed}`);
    drawEyes(hits >= needed ? 2 : hits);
    if (!k.reduced) k.tween({ targets: clock, scaleX: 3.8, scaleY: 2.3, duration: 70, yoyo: true });
    if (hits >= needed) {
      ringing = false;
      ringA.setVisible(false);
      ringB.setVisible(false);
      clock.angle = 0;
      audio.play('wake');
      k.tween({ targets: clock, y: AREA.y + 150, angle: 0, duration: 380, ease: 'Bounce.Out' });
      k.after(300, () => k.pop(256, AREA.y + 110, 'Good morning!', '#fff3b0', 16));
      const rank: Rank = misses <= 1 ? 3 : misses <= 4 ? 2 : 1;
      k.after(700, () => k.finish(rank, 'Awake!', misses ? `${misses} sleepy swat${misses === 1 ? '' : 's'} missed` : 'Not a single miss'));
      return;
    }
    dizzy = 0.45;
    const speed = 1.4;
    vx *= speed;
    vy *= speed;
    ringA.setVisible(false);
    ringB.setVisible(false);
    k.after(450, () => {
      if (ringing) {
        ringA.setVisible(true);
        ringB.setVisible(true);
      }
    });
  };

  k.onDown((x, y) => {
    if (!ringing) return;
    if (Math.hypot(x - clock.x, y - clock.y) < 50) smack();
    else {
      misses += 1;
      audio.play('flip');
      k.pop(x, y, 'zzz...', '#bcd3ea', 10);
      k.slip(x, y, 'swat-miss');
    }
  });
  k.onKey((code) => {
    if (Kit.isAction(code)) smack();
  });

  k.setGoal('Tap the clock!');
  k.setCount(`0 / ${needed}`);
  void k.intro('SMACK IT!', 'Tap the clock or press Space.');
}
