import { audio } from '../systems/AudioSystem';
import { AREA, Kit, type Rank } from './kit';

const SLOTS = 8;
const FIRST_BATCH = 5;
const SPACING = 46;
const X0 = 256 - ((SLOTS - 1) / 2) * SPACING;
const TOP = 170;
const BOTTOM = 290;
const HEIGHT = BOTTOM - TOP;
const TUBE_W = 22;
const RERUN_AFTER = 4;
/** One pipette load. Tubes with a line above this need a refill and a precise top-up. */
const TIP = 0.46;
const RELOAD_SECONDS = 0.55;
/** The longer you hold, the faster it pours (rate multiplies by 1 + ACCEL * seconds held). */
const ACCEL = 1.6;
const MAX_RATE = 1.05;
/** After you let go, the tip keeps dripping: this many seconds' worth of the flow you let go at. */
const DRIP = 0.1;
const DRIP_SECONDS = 0.38;
/** Extra squeezes allowed beyond the loads a tube strictly needs. */
const SPARE_SQUEEZES = 2;

type Status = 'todo' | 'good' | 'perfect' | 'bad';

interface Tube {
  x: number;
  level: number;
  target: number;
  tol: number;
  squeezes: number;
  status: Status;
  shown: boolean;
}

/** Research shift: pipette each tube to its line. The flow speeds up, the tip drips, and the PI always wants one more run. */
export function playLab(k: Kit): void {
  k.bg('mgbg-lab');
  const g = k.gfx(5);
  const pipette = k.img('job-pipette', X0, TOP - 40, 2, 7);
  const tipG = k.gfx(8);
  const bubbleG = k.gfx(14);
  const bubbleText = k.txt(300, 112, '', 11, '#2b1b10', 250, 15).setVisible(false);
  const pipsText = k.txt(X0, BOTTOM + 24, '', 9, '#fff8eb', undefined, 8).setStroke('#2b1b10', 3);

  // Lines wander up and down; tall ones (over one tip load) need a refill and a top-up.
  const targets = [0.38, 0.62, 0.34, 0.72, 0.56, 0.8, 0.4, 0.86];
  const tubes: Tube[] = Array.from({ length: SLOTS }, (_, i) => ({
    x: X0 + i * SPACING,
    level: 0,
    target: targets[i],
    // The green band narrows tube by tube: about 6 px either side at first, under 4 px by the end.
    tol: 0.052 - i * 0.003,
    squeezes: Math.ceil(targets[i] / TIP) + SPARE_SQUEEZES,
    status: 'todo',
    shown: i < FIRST_BATCH,
  }));
  let total = FIRST_BATCH;
  let current = 0;
  let holding = false;
  let held = 0;
  let flow = 0;
  let tip = TIP;
  let reload = 0;
  let drip = 0;
  let dripLeft = 0;
  let locked = false;
  let busy = false;
  let rerun = false;
  let pourIn = 0;
  let bad = 0;
  let perfect = 0;
  let dryWarned = false;

  const base = () => 0.2 + current * 0.028;
  const perfectBand = (t: Tube) => t.tol * 0.45;

  const draw = () => {
    g.clear();
    g.fillStyle(0x3b3b42, 1);
    g.fillRect(X0 - 30, BOTTOM + 2, (SLOTS - 1) * SPACING + 60, 10);
    g.fillStyle(0x565b66, 1);
    g.fillRect(X0 - 30, BOTTOM + 2, (SLOTS - 1) * SPACING + 60, 3);
    tubes.forEach((t, i) => {
      if (!t.shown) return;
      const left = t.x - TUBE_W / 2;
      g.fillStyle(0x24160c, 1);
      g.fillRect(left - 2, TOP - 2, TUBE_W + 4, HEIGHT + 4);
      g.fillStyle(0xeef7fa, 1);
      g.fillRect(left, TOP, TUBE_W, HEIGHT);
      if (t.status === 'todo') {
        const ty = BOTTOM - t.target * HEIGHT;
        const band = Math.max(2, t.tol * HEIGHT);
        g.fillStyle(0x4fae5b, i === current ? 0.7 : 0.2);
        g.fillRect(left, ty - band, TUBE_W, band * 2);
        g.fillStyle(0x2b1b10, 1);
        g.fillRect(left - 5, ty - 1, TUBE_W + 10, 2);
        // A dashed mark where one full tip load would reach: the refill hint.
        if (i === current && t.target > TIP && t.level < TIP) {
          g.fillStyle(0x9fb8c8, 1);
          const ry = BOTTOM - TIP * HEIGHT;
          for (let dx = 0; dx < TUBE_W; dx += 6) g.fillRect(left + dx, ry, 3, 1);
        }
      }
      const color = t.status === 'bad' ? 0xd94b43 : t.status === 'todo' ? 0x7fd17a : 0x4fae5b;
      const h = Math.round(t.level * HEIGHT);
      g.fillStyle(color, 1);
      g.fillRect(left, BOTTOM - h, TUBE_W, h);
      g.fillStyle(0xffffff, 0.6);
      g.fillRect(left + 3, TOP + 3, 2, HEIGHT - 6);
      if (i === current && t.status === 'todo') {
        if (holding && tip > 0) {
          g.fillStyle(0x7fd17a, 1);
          g.fillRect(t.x - 1, TOP - 8, 2, HEIGHT - h + 8);
        } else if (dripLeft > 0) {
          // Drops still falling from the tip after you let go.
          const span = HEIGHT - h + 8;
          g.fillStyle(0x7fd17a, 1);
          for (let d = 0; d < 3; d += 1) {
            const p = ((dripLeft * 4 + d / 3) % 1) * span;
            g.fillRect(t.x - 1, TOP - 8 + Math.round(p), 3, 4);
          }
        }
      }
    });
  };

  const drawTip = () => {
    tipG.clear();
    if (current >= total) return;
    const x = pipette.x + 16;
    const y0 = TOP - 64;
    const h = 40;
    tipG.fillStyle(0x2b1b10, 1);
    tipG.fillRect(x - 2, y0 - 2, 8, h + 4);
    tipG.fillStyle(0xe2d6c2, 1);
    tipG.fillRect(x, y0, 4, h);
    const ratio = reload > 0 ? 1 - reload / RELOAD_SECONDS : tip / TIP;
    tipG.fillStyle(reload > 0 ? 0x9fb8c8 : ratio > 0.25 ? 0x7fd17a : 0xe8b13c, 1);
    const fh = Math.round(h * ratio);
    tipG.fillRect(x, y0 + h - fh, 4, fh);
  };

  const drawPips = () => {
    const t = tubes[current];
    if (!t || current >= total || t.status !== 'todo') {
      pipsText.setVisible(false);
      return;
    }
    pipsText.setVisible(true).setX(t.x);
    pipsText.setText('●'.repeat(t.squeezes) || '0 left');
    pipsText.setColor(t.squeezes <= 1 ? '#ffb0a0' : '#fff8eb');
  };

  const say = (text: string, x: number) => {
    bubbleG.clear();
    bubbleText.setText(text).setPosition(x - 20, 112).setVisible(true);
    const w = bubbleText.width + 24;
    const h = bubbleText.height + 16;
    const left = Math.round(x - 20 - w / 2);
    bubbleG.fillStyle(0x2b1b10, 1);
    bubbleG.fillRect(left - 2, 112 - h / 2 - 2, w + 4, h + 4);
    bubbleG.fillTriangle(x + 20, 112 + h / 2, x + 34, 112 + h / 2, x + 40, 112 + h / 2 + 14);
    bubbleG.fillStyle(0xfffdf7, 1);
    bubbleG.fillRect(left, 112 - h / 2, w, h);
  };
  const unsay = () => {
    bubbleG.clear();
    bubbleText.setVisible(false);
  };

  const finish = () => {
    const rank: Rank = bad <= 1 ? 3 : bad <= 3 ? 2 : 1;
    k.after(500, () => k.finish(rank, 'Samples logged!', `${total - bad} clean · ${perfect} perfect · 1 surprise rerun`));
  };

  const askRerun = () => {
    busy = true;
    rerun = true;
    const pi = k.add(k.scene.add.sprite(AREA.x + AREA.w + 40, 300, 'professor', 0).setOrigin(0.5, 1).setScale(3), 6);
    pi.play('professor-idle');
    audio.play('step');
    k.tween({
      targets: pi,
      x: 430,
      duration: k.reduced ? 1 : 600,
      ease: 'Sine.Out',
      onComplete: () => {
        say('Nice work! Can you rerun three more before you go? Tighter tolerances this time.', 300);
        audio.play('notify');
        k.slip(300, 150, 'rerun-request');
        const sweat = k.img('emote-sweat', tubes[current].x + 34, TOP - 24, 2, 12);
        k.tween({ targets: sweat, alpha: 0, delay: 1400, duration: 300, onComplete: () => sweat.destroy() });
        k.after(2800, () => {
          unsay();
          pi.setFlipX(true);
          k.tween({ targets: pi, x: AREA.x + AREA.w + 60, duration: k.reduced ? 1 : 600, onComplete: () => pi.destroy() });
          total = SLOTS;
          for (let i = FIRST_BATCH; i < SLOTS; i += 1) tubes[i].shown = true;
          audio.play('pop');
          k.pop(tubes[6].x, TOP - 20, '+3 tubes', '#ffd152', 14);
          k.setCount(`${current} / ${total}`);
          busy = false;
        });
      },
    });
  };

  const advance = () => {
    current += 1;
    // Fresh tip for every tube.
    tip = TIP;
    reload = 0;
    dryWarned = false;
    k.setCount(`${current} / ${total}`);
    if (current >= total) {
      pipette.setVisible(false);
      finish();
      return;
    }
    k.tween({ targets: pipette, x: tubes[current].x, duration: 180, ease: 'Sine.InOut' });
    if (!rerun && current === RERUN_AFTER) askRerun();
  };

  const ruin = (t: Tube, text: string) => {
    t.status = 'bad';
    bad += 1;
    // Only swallow the release of a press that is still down (a ruin while pouring).
    locked = holding;
    holding = false;
    dripLeft = 0;
    audio.play('buzz');
    k.shake(0.004, 100);
    k.pop(t.x, TOP - 24, text, '#ff8a80', 13);
    k.slip(t.x, TOP + 10, 'bad-sample');
    k.after(380, advance);
  };

  /** Runs once the last drip has landed: judge the tube. */
  const settle = () => {
    const t = tubes[current];
    if (!t || t.status !== 'todo') return;
    if (t.level > t.target + t.tol) {
      ruin(t, 'Dripped over!');
      return;
    }
    if (t.level < t.target - t.tol) {
      if (t.squeezes <= 0) {
        ruin(t, 'Too little!');
        return;
      }
      if (t.level > 0.05) {
        const left = t.squeezes === 1 ? 'Last squeeze!' : 'A bit more...';
        k.pop(t.x, TOP - 24, left, t.squeezes === 1 ? '#ffb0a0' : '#fff3b0', 10);
      }
      return;
    }
    const exact = Math.abs(t.level - t.target) <= perfectBand(t);
    t.status = exact ? 'perfect' : 'good';
    if (exact) perfect += 1;
    audio.play(exact ? 'star' : 'bell');
    k.pop(t.x, TOP - 24, exact ? 'Perfect!' : 'Good', exact ? '#ffd152' : '#bdf0b5', exact ? 14 : 12);
    if (exact) k.burst(t.x, BOTTOM - t.level * HEIGHT, 'fx-spark', 6, 26);
    advance();
  };

  const release = () => {
    if (!holding) {
      locked = false;
      return;
    }
    holding = false;
    locked = false;
    const t = tubes[current];
    if (!t || t.status !== 'todo') return;
    // The tip keeps dripping a little after you let go, more if you let go at full flow.
    // A quick tap barely drips, so a careful top-up can always land.
    drip = Math.min(tip, flow * DRIP * Math.min(1, held / 0.35));
    tip -= drip;
    dripLeft = drip > 0.002 ? DRIP_SECONDS : 0;
    if (tip <= 0.001) reload = RELOAD_SECONDS;
    if (dripLeft <= 0) settle();
  };

  const press = () => {
    if (holding || busy || locked || current >= total) return;
    const t = tubes[current];
    if (dripLeft > 0) {
      if (t) k.pop(t.x, TOP - 54, 'Still dripping...', '#bcd3ea', 10);
      return;
    }
    if (!t || t.status !== 'todo') return;
    if (reload > 0) {
      audio.play('bonk');
      k.pop(t.x, TOP - 54, 'Reloading...', '#bcd3ea', 10);
      return;
    }
    if (t.squeezes <= 0) return;
    t.squeezes -= 1;
    holding = true;
    held = 0;
    flow = 0;
  };

  k.onTick((dt) => {
    const t = tubes[current];
    if (reload > 0) {
      reload -= dt;
      if (reload <= 0) {
        reload = 0;
        tip = TIP;
        if (t?.status === 'todo') audio.play('pop');
      }
    }
    if (dripLeft > 0 && t && t.status === 'todo') {
      const step = Math.min(dripLeft, dt);
      t.level = Math.min(1, t.level + drip * (step / DRIP_SECONDS));
      dripLeft -= dt;
      if (dripLeft <= 0) {
        dripLeft = 0;
        settle();
      }
    }
    if (holding && t && !busy && t.status === 'todo') {
      held += dt;
      flow = Math.min(MAX_RATE, base() * (1 + ACCEL * held));
      const pour = Math.min(tip, flow * dt);
      t.level = Math.min(1, t.level + pour);
      tip -= pour;
      if (pour > 0) {
        pourIn -= dt;
        if (pourIn <= 0) {
          pourIn = 0.12;
          audio.play('pour');
        }
      } else if (!dryWarned) {
        // Tip ran dry mid-squeeze: nothing more comes out until you let go and it reloads.
        dryWarned = true;
        flow = 0;
        k.pop(t.x, TOP - 54, 'Tip empty! Let go to refill', '#bcd3ea', 10);
      }
      if (tip <= 0.001) flow = 0;
      if (t.level > t.target + t.tol) ruin(t, 'Overfilled!');
    }
    draw();
    drawTip();
    drawPips();
  });

  k.onDown(() => press());
  k.onUp(() => release());
  k.onKey((code) => {
    if (Kit.isAction(code)) press();
  });
  k.onKeyUp((code) => {
    if (Kit.isAction(code)) release();
  });

  draw();
  drawTip();
  drawPips();
  k.setGoal('Hold to fill · it speeds up, drips after · ● = squeezes left');
  k.setCount(`0 / ${total}`);
  void k.intro(
    'PIPETTE!',
    'Hold to fill, let go in the green. Flow speeds up the longer you hold, and the tip drips after you let go. Each tube allows a few squeezes; tall ones need a refill.',
    true,
  );
}
