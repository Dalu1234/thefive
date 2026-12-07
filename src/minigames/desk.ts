import Phaser from 'phaser';
import { audio } from '../systems/AudioSystem';
import { AREA, Kit, type Rank } from './kit';

const STATIONS = [
  { id: 'phone', key: 'job-phone', label: 'Phone', x: 132, done: 'Front desk, how can I help?', miss: '*missed call*', work: 1.2 },
  { id: 'lockout', key: 'job-key', label: 'Lockout', x: 256, done: 'Here is your spare key!', miss: "Ugh. I'll wait outside.", work: 0.95 },
  { id: 'package', key: 'job-box', label: 'Package', x: 380, done: 'Package logged.', miss: 'Package sent back.', work: 0.6 },
] as const;
/**
 * Arrivals in order: r = a real request, d = a distraction (a spam call on the phone, or a
 * resident who just wants to chat at the window). Real ones count toward the shift.
 */
const SEQ = 'rrrrdrrrrdrrrdrrrdrrr';
const TOTAL = [...SEQ].filter((c) => c === 'r').length;
const DRILL_AT = 7;
const ICON_Y = 296;
const RING_Y = 176;
const RESIDENTS = ['student-a', 'student-b', 'student-c'];
const CALLERS = ['Room 214', 'Maintenance', 'Room 108', 'Housing office', 'Room 330', 'Campus police'];
/** Each request's clock, and the gap before the next one: both shrink through the shift. */
const TIMER = { from: 7.2, to: 4.1 };
const GAP = { from: 1.8, to: 0.7 };

interface Task {
  station: number;
  left: number;
  max: number;
  decoy: boolean;
  icon: Phaser.GameObjects.Image;
  tag?: Phaser.GameObjects.Text;
  person?: Phaser.GameObjects.Sprite;
}

/** Front desk: three kinds of requests, distractions mixed in, one of you, and a fire drill in the middle. */
export function playDesk(k: Kit): void {
  k.bg('mgbg-frontdesk');
  const ringG = k.gfx(9);
  const workG = k.gfx(9);
  const alarm = k.add(k.scene.add.rectangle(256, AREA.y + AREA.h / 2, AREA.w, AREA.h, 0xd93b30, 0), 18);
  STATIONS.forEach((s, i) => {
    k.img(s.key, s.x, ICON_Y, 3, 6);
    k.txt(s.x, 330, `${s.label} [${i + 1}]`, 10, '#fff8eb', undefined, 8).setStroke('#2b1b10', 3);
  });

  const tasks: Array<Task | null> = [null, null, null];
  let arrivals = 0;
  /** Position in SEQ: only regular arrivals move it, so the drill's re-spawns don't skip a distraction. */
  let seqAt = 0;
  let realSpawned = 0;
  let resolved = 0;
  let missed = 0;
  let wasted = 0;
  let helped = 0;
  let spawnIn = 0.4;
  let working: { station: number; left: number; total: number } | null = null;
  let drill = false;
  let drilled = false;
  let drillDone = false;
  let drillLeft = 0;
  let sirenIn = 0;
  let ended = false;

  const progress = () => Math.min(1, realSpawned / (TOTAL - 1));
  const timerFor = () => TIMER.from + (TIMER.to - TIMER.from) * progress() - (drillDone ? 0.4 : 0);
  const gapFor = () => GAP.from + (GAP.to - GAP.from) * progress();

  const resolve = () => {
    resolved += 1;
    k.setCount(`${resolved} / ${TOTAL}`);
    if (resolved === DRILL_AT && !drilled) {
      drilled = true;
      k.after(700, () => {
        if (!ended) startDrill();
      });
    }
    if (resolved >= TOTAL && !ended) {
      ended = true;
      const slips = missed + wasted;
      const rank: Rank = slips <= 1 ? 3 : slips <= 4 ? 2 : 1;
      const distracted = wasted ? ` · ${wasted} time-wasters` : '';
      k.after(500, () => k.finish(rank, 'Desk shift done!', `${helped} residents helped · ${missed} missed${distracted} · 1 fire drill`));
    }
  };

  const clear = (i: number) => {
    const task = tasks[i];
    if (!task) return null;
    tasks[i] = null;
    task.icon.destroy();
    task.tag?.destroy();
    if (working?.station === i) working = null;
    return task;
  };

  const leave = (person: Phaser.GameObjects.Sprite, emote: string, flip = false) => {
    const face = k.img(emote, person.x + 20, person.y - 110, 2, 11);
    k.tween({ targets: face, y: face.y - 16, alpha: 0, delay: 300, duration: 400, onComplete: () => face.destroy() });
    person.setFlipX(flip);
    k.tween({ targets: person, x: AREA.x + AREA.w + 40, delay: 300, duration: k.reduced ? 1 : 600, onComplete: () => person.destroy() });
  };

  const spawn = (forced?: number, forceReal = false) => {
    if (realSpawned >= TOTAL && !forceReal) return;
    const free = [0, 1, 2].filter((i) => !tasks[i]);
    if (!free.length) return;
    const decoy = !forceReal && SEQ[seqAt] === 'd';
    // Distractions only come by phone or at the window.
    const pool = decoy ? free.filter((i) => i !== 2) : free;
    if (!pool.length) return;
    const i = forced !== undefined && pool.includes(forced) ? forced : pool[(arrivals * 7 + 1) % pool.length];
    arrivals += 1;
    if (!forceReal) seqAt += 1;
    if (!decoy) realSpawned += 1;
    const s = STATIONS[i];
    const icon = k.img(decoy && s.id === 'lockout' ? 'emote-dots' : s.key, s.x, RING_Y, 2, 10);
    const max = decoy ? 3.6 : timerFor();
    const task: Task = { station: i, left: max, max, decoy, icon };
    if (s.id === 'phone') {
      // Caller ID: the one thing that tells a real call from a robocall.
      const caller = decoy ? 'Unknown: "Car warranty"' : CALLERS[realSpawned % CALLERS.length];
      task.tag = k.txt(s.x, RING_Y - 38, caller, 9, decoy ? '#ffb0a0' : '#dff3ff', undefined, 10).setStroke('#2b1b10', 3);
      if (decoy) icon.setTint(0xc9a0a0);
    }
    if (s.id === 'lockout') {
      const look = RESIDENTS[arrivals % RESIDENTS.length];
      const person = k.add(k.scene.add.sprite(s.x - 62, 252, look, 0).setOrigin(0.5, 1).setScale(3), 4);
      person.play(`${look}-idle`);
      task.person = person;
      task.tag = k.txt(s.x, RING_Y - 38, decoy ? 'Just chatting' : 'Locked out!', 9, decoy ? '#ffe2b0' : '#dff3ff', undefined, 10).setStroke('#2b1b10', 3);
    }
    tasks[i] = task;
    audio.play(s.id === 'phone' ? 'ring' : s.id === 'package' ? 'thud' : 'bell');
    if (!k.reduced) {
      icon.setScale(0.5);
      k.tween({ targets: icon, scale: 2, duration: 180, ease: 'Back.Out' });
    }
  };

  const handle = (i: number) => {
    if (drill) return;
    const task = tasks[i];
    if (!task) {
      audio.play('bonk');
      return;
    }
    // Switching drops the work in hand (its progress resets); that request's own clock just resumes.
    if (working?.station === i) return;
    working = { station: i, left: STATIONS[i].work, total: STATIONS[i].work };
    audio.play('ui');
  };

  const complete = (i: number) => {
    const task = clear(i);
    working = null;
    if (!task) return;
    const s = STATIONS[i];
    if (task.decoy) {
      wasted += 1;
      audio.play('buzz');
      k.pop(s.x, RING_Y - 34, s.id === 'phone' ? '...about your extended warranty.' : 'Anyway, so my roommate...', '#ffb0a0', 10);
      k.slip(s.x, RING_Y, 'missed-task');
      if (task.person) leave(task.person, 'emote-heart');
      return;
    }
    helped += 1;
    audio.play('coin');
    k.pop(s.x, RING_Y - 34, s.done, '#bdf0b5', 11);
    if (task.person) leave(task.person, 'emote-heart');
    resolve();
  };

  const miss = (i: number) => {
    const task = clear(i);
    if (!task) return;
    const s = STATIONS[i];
    if (task.decoy) {
      // Ignoring a distraction is the right call.
      k.pop(s.x, RING_Y - 34, s.id === 'phone' ? '*click*' : '...okay, bye!', '#c9b8a0', 10);
      if (task.person) leave(task.person, 'emote-dots', true);
      return;
    }
    missed += 1;
    audio.play('buzz');
    k.pop(s.x, RING_Y - 34, s.miss, '#ff8a80', 11);
    k.slip(s.x, RING_Y, 'missed-task');
    if (task.person) leave(task.person, 'emote-angry', true);
    resolve();
  };

  const startDrill = () => {
    drill = true;
    drillLeft = 3.2;
    working = null;
    for (let i = 0; i < 3; i += 1) {
      const task = clear(i);
      if (!task) continue;
      // Real requests come back after the drill; distractions don't.
      if (!task.decoy) realSpawned -= 1;
      task.person?.destroy();
    }
    k.shake(0.01, 300);
    const banner = k.txt(256, 140, 'FIRE DRILL!', 28, '#fff8eb', undefined, 20).setStroke('#7a1c14', 6);
    const sub = k.txt(256, 170, 'Everybody out. The desk waits.', 11, '#fff8eb', undefined, 20).setStroke('#7a1c14', 4);
    k.after(2600, () => {
      banner.destroy();
      sub.destroy();
    });
    k.slip(256, 196, 'fire-drill');
    for (let n = 0; n < 4; n += 1) {
      const look = RESIDENTS[n % RESIDENTS.length];
      const runner = k.add(k.scene.add.sprite(AREA.x - 30 - n * 40, 252, look, 0).setOrigin(0.5, 1).setScale(3), 5);
      runner.play(`${look}-idle`);
      k.tween({
        targets: runner,
        x: AREA.x + AREA.w + 60,
        delay: 200 + n * 220,
        duration: k.reduced ? 1 : 1500,
        onComplete: () => runner.destroy(),
      });
      if (!k.reduced) k.tween({ targets: runner, y: 246, duration: 100, yoyo: true, repeat: 7, delay: 200 + n * 220 });
    }
  };

  const endDrill = () => {
    drill = false;
    drillDone = true;
    alarm.setFillStyle(0xd93b30, 0);
    k.pop(256, 108, "Everyone's back. All at once.", '#fff3b0', 13);
    // The hardest moment: all three at once, real ones only.
    for (let i = 0; i < 3; i += 1) spawn(i, true);
    spawnIn = gapFor() + 1.2;
  };

  k.onTick((dt) => {
    if (drill) {
      drillLeft -= dt;
      sirenIn -= dt;
      if (sirenIn <= 0) {
        sirenIn = 0.8;
        audio.play('siren');
      }
      alarm.setFillStyle(0xd93b30, k.reduced ? 0.2 : 0.12 + 0.12 * Math.abs(Math.sin(drillLeft * 6)));
      if (drillLeft <= 0) endDrill();
      ringG.clear();
      workG.clear();
      return;
    }
    if (realSpawned < TOTAL) {
      spawnIn -= dt;
      if (spawnIn <= 0) {
        spawnIn = gapFor();
        spawn();
      }
    }
    if (working) {
      working.left -= dt;
      if (working.left <= 0) complete(working.station);
    }
    ringG.clear();
    tasks.forEach((task, i) => {
      if (!task) return;
      if (working?.station !== i) task.left -= dt;
      if (task.left <= 0) {
        miss(i);
        return;
      }
      const ratio = task.left / task.max;
      const x = STATIONS[i].x;
      ringG.lineStyle(5, 0x2b1b10, 0.85);
      ringG.strokeCircle(x, RING_Y, 26);
      ringG.lineStyle(3, task.decoy ? 0x9b8b7b : ratio > 0.5 ? 0x6ec277 : ratio > 0.25 ? 0xe8b13c : 0xd94b43, 1);
      ringG.beginPath();
      ringG.arc(x, RING_Y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio, false);
      ringG.strokePath();
      if (ratio < 0.3 && !k.reduced && !task.decoy) task.icon.setAngle(Math.sin(task.left * 40) * 8);
    });
    workG.clear();
    if (working) {
      const x = STATIONS[working.station].x;
      const ratio = 1 - working.left / working.total;
      workG.fillStyle(0x2b1b10, 1);
      workG.fillRect(x - 32, RING_Y + 34, 64, 8);
      workG.fillStyle(0x9fd0f0, 1);
      workG.fillRect(x - 31, RING_Y + 35, Math.round(62 * ratio), 6);
    }
  });

  const stationAt = (x: number, y: number) => {
    if (y < 140) return -1;
    return STATIONS.findIndex((s) => Math.abs(x - s.x) <= 56);
  };
  k.onDown((x, y) => {
    const i = stationAt(x, y);
    if (i >= 0) handle(i);
  });
  k.onKey((code) => {
    const d = Kit.digit(code);
    if (d >= 0 && d < STATIONS.length) handle(d);
    else if (Kit.isAction(code)) {
      // Space grabs whatever is closest to running out, distractions included.
      const urgent = tasks
        .map((t, i) => ({ t, i }))
        .filter((e): e is { t: Task; i: number } => e.t !== null && e.i !== working?.station)
        .sort((a, b) => a.t.left - b.t.left)[0];
      if (urgent) handle(urgent.i);
    }
  });

  k.setGoal('Keys 1 2 3 · ignore spam calls and chit-chat');
  k.setCount(`0 / ${TOTAL}`);
  void k.intro(
    'HELP!',
    'Requests take a moment to handle, calls longest. Starting another drops the one in hand. Ignore spam calls and residents who just want to chat. Space grabs the most urgent, chit-chat too.',
    true,
  );
}
