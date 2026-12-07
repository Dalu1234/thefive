import { describe, expect, it } from 'vitest';
import { ACTIONS, feltEnergy, STRAIN, STRESS, stressLook, stressOf, stressTier, WELLBEING, type MishapId } from '../src/config/balanceConfig';
import { dueNotice, NOTICE_GAP_MS, NOTICES, noticeText, type NoticeContext } from '../src/data/notifications';
import { pings } from '../src/data/breakdown';
import { clock, parseClock } from '../src/systems/clock';
import { GameStore } from '../src/systems/GameState';

describe('stress: one number from energy and the hearts', () => {
  it('energy 0 is always 100%, whatever the hearts', () => {
    for (const w of [0, 30, 75, 100]) expect(stressOf(0, w)).toBe(100);
    expect(stressOf(-5, 75)).toBe(100);
  });

  it('starts Monday at a quarter, and a rested day near zero', () => {
    expect(stressOf(STRAIN.start, 75)).toBe(25);
    expect(stressOf(80, 75)).toBe(0);
    expect(stressOf(100, 100)).toBe(0);
  });

  it('rises as either energy or hearts fall, and only falls when they come back', () => {
    for (let e = 1; e < 80; e += 1) expect(stressOf(e, 75)).toBeGreaterThanOrEqual(stressOf(e + 1, 75));
    for (let w = 0; w < 100; w += 1) expect(stressOf(40, w)).toBeGreaterThanOrEqual(stressOf(40, w + 1));
    expect(stressOf(40, 60)).toBeGreaterThan(stressOf(40, 75));
    expect(stressOf(30, 75)).toBeGreaterThan(stressOf(40, 75));
  });

  it('low hearts bring 100% a few points of energy early', () => {
    expect(stressOf(5, 75)).toBeLessThan(100);
    expect(stressOf(8, WELLBEING.low)).toBeLessThan(100);
    expect(stressOf(7, WELLBEING.low)).toBe(100);
    expect(stressOf(13, WELLBEING.bad)).toBe(100);
    expect(stressOf(14, WELLBEING.bad)).toBeLessThan(100);
  });

  it('is a whole percent between 0 and 100', () => {
    for (let e = 0; e <= 100; e += 7) for (let w = 0; w <= 100; w += 9) {
      const s = stressOf(e, w);
      expect(Number.isInteger(s)).toBe(true);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(100);
    }
  });

  it('has three looks: corner, off-centre, whole screen', () => {
    expect(stressTier(STRESS.strained - 1)).toBe('calm');
    expect(stressTier(STRESS.strained)).toBe('strained');
    expect(stressTier(STRESS.overload - 1)).toBe('strained');
    expect(stressTier(STRESS.overload)).toBe('overload');
    expect(stressTier(100)).toBe('overload');
  });

  it('the look follows the jump as well as the level: small rises stay small', () => {
    expect(stressLook(40, 44)).toBe('calm');
    expect(stressLook(48, 51)).toBe('strained');
    expect(stressLook(60, 61)).toBe('calm');
    expect(stressLook(60, 64)).toBe('strained');
    expect(stressLook(78, 81)).toBe('overload');
    expect(stressLook(88, 89)).toBe('calm');
    expect(stressLook(88, 92)).toBe('strained');
    expect(stressLook(85, 93)).toBe('overload');
  });

  it('the world feels stress the way it felt energy: same thresholds on healthy hearts', () => {
    for (const e of [5, 15, 30, 60, 80]) expect(Math.abs(feltEnergy(stressOf(e, 75)) - e)).toBeLessThanOrEqual(1);
    // Low hearts make the world as heavy as a lower tank.
    expect(feltEnergy(stressOf(40, 20))).toBeLessThan(30);
    expect(feltEnergy(100)).toBe(0);
  });
});

describe('phone notifications', () => {
  const ctx = (over: Partial<NoticeContext> = {}): NoticeContext => ({ now: 0, wellbeing: 75, bonds: [], hurt: [], fed: false, ...over });

  it('Day 1 has 6–10, Day 2 fewer and gentler', () => {
    const d1 = NOTICES.filter((n) => n.day === 1);
    const d2 = NOTICES.filter((n) => n.day === 2);
    expect(d1.length).toBeGreaterThanOrEqual(6);
    expect(d1.length).toBeLessThanOrEqual(10);
    expect(d2.length).toBeLessThan(d1.length);
    for (const n of d1) expect(n.energy, n.id).toBeGreaterThanOrEqual(1);
    for (const n of d1) expect(n.energy, n.id).toBeLessThanOrEqual(3);
    for (const n of d2) expect(n.energy, n.id).toBeLessThanOrEqual(1);
    const sum = (list: typeof NOTICES) => list.reduce((a, n) => a + n.energy, 0);
    expect(sum(d2)).toBeLessThan(sum(d1) / 2);
  });

  it('ids are unique, windows are sane, and they arrive in order', () => {
    expect(new Set(NOTICES.map((n) => n.id)).size).toBe(NOTICES.length);
    for (const n of NOTICES) expect(n.until, n.id).toBeGreaterThanOrEqual(n.at);
    for (const day of [1, 2] as const) {
      const ats = NOTICES.filter((n) => n.day === day).map((n) => n.at);
      expect(ats).toEqual([...ats].sort((a, b) => a - b));
      // Scheduled at least 10 game minutes apart: never two at once.
      for (let i = 1; i < ats.length; i += 1) expect(ats[i] - ats[i - 1]).toBeGreaterThanOrEqual(10);
    }
    expect(NOTICE_GAP_MS).toBeGreaterThanOrEqual(6000);
  });

  it('covers Mom, ELMS, aid, the bank, the job, the university and Maya', () => {
    const apps = new Set(NOTICES.filter((n) => n.day === 1).map((n) => n.app));
    for (const app of ['messages', 'elms', 'fafsa', 'bank', 'work', 'mail']) expect(apps.has(app as never), app).toBe(true);
    const from = NOTICES.map((n) => n.from).join(' ');
    for (const who of ['Mom', 'Maya', 'Manager', 'Federal Student Aid', 'Bank', 'Transportation']) expect(from).toContain(who);
  });

  it('leaves the breakdown its own texts', () => {
    const snap = { time: '2:10 PM', where: 'x', step: 'desk', left: 2, hurt: [] as string[], bonds: 0, count: 1, place: 'p', wellbeing: 75 };
    const reserved = pings(snap).map((p) => p.text);
    for (const n of NOTICES) {
      const text = noticeText(n, ctx({ now: n.at }));
      expect(reserved).not.toContain(text);
      expect(text).not.toMatch(/pass the class|passed his|fired|missing/i);
    }
  });

  it('counts down to the problem set from the clock', () => {
    const ps4 = NOTICES.find((n) => n.id === 'd1-elms-ps4')!;
    expect(noticeText(ps4, ctx({ now: 8 * 60 + 35 }))).toContain('15 hr 24 min');
    const close = NOTICES.find((n) => n.id === 'd1-elms-close')!;
    expect(noticeText(close, ctx({ now: 22 * 60 }))).toContain('1 hr 59 min');
  });

  it('Maya only texts before lunch, and cools with the hearts like her lines do', () => {
    const maya = NOTICES.find((n) => n.from === 'Maya' && n.day === 1)!;
    const now = maya.at;
    expect(dueNotice(1, now, NOTICES.filter((n) => n.at < now).map((n) => n.id), ctx({ now }))?.id).toBe(maya.id);
    expect(maya.when!(ctx({ fed: true }))).toBe(false);
    expect(maya.when!(ctx({ hurt: ['lunch'] }))).toBe(false);
    const warm = noticeText(maya, ctx());
    const low = noticeText(maya, ctx({ wellbeing: WELLBEING.low - 1 }));
    const bad = noticeText(maya, ctx({ wellbeing: WELLBEING.bad - 1 }));
    expect(new Set([warm, low, bad]).size).toBe(3);
    for (const line of [warm, low, bad]) expect(line).toMatch(/fridge/);
  });

  it('due: earliest first, inside its window, once', () => {
    expect(dueNotice(1, 8 * 60, [], ctx())).toBeNull();
    expect(dueNotice(1, 8 * 60 + 5, [], ctx())?.id).toBe('d1-mom-cousin');
    expect(dueNotice(1, 9 * 60 + 10, [], ctx())?.id).toBe('d1-mom-cousin');
    expect(dueNotice(1, 9 * 60 + 10, ['d1-mom-cousin'], ctx())?.id).toBe('d1-elms-ps4');
    // Past its window it is dropped.
    expect(dueNotice(1, 10 * 60, ['d1-mom-cousin'], ctx())?.id).toBe('d1-bank');
    expect(dueNotice(1, 12 * 60 + 40, ['d1-mom-cousin', 'd1-elms-ps4', 'd1-bank'], ctx())?.id).toBe('d1-manager');
    expect(dueNotice(2, 8 * 60 + 10, [], ctx())?.id).toBe('d2-mom-cousin');
  });

  it('a delivered notification costs its energy once, even across a reload', () => {
    const store = new GameStore({ persist: false });
    store.begin('cafe');
    const e = store.sim.resources.energy;
    expect(store.notify('d1-bank', 1)).toBe(1);
    expect(store.notify('d1-bank', 1)).toBe(0);
    expect(store.sim.resources.energy).toBe(e - 1);
    expect(store.run.notified).toEqual(['d1-bank']);
  });
});

/**
 * Re-simulates Monday the way the scenes move it, with every Day 1 notification
 * delivered at its time. That is pessimistic: in play the phone waits for free
 * roaming and keeps NOTICE_GAP_MS between cards, so a brisk player sees 6–8 of
 * the 10 and ends a careful day 2–4 energy higher than this
 * and the breakdown at stress 100.
 */
describe('Monday with stress and the phone', () => {
  const SLIP: Record<string, MishapId> = {
    alarm: 'swat-miss',
    'breakfast-eat': 'sad-egg',
    'breakfast-rush': 'panic-grab',
    lecture: 'missed-idea',
    'cafe-work': 'wrong-order',
  };
  type Slips = Partial<Record<'alarm' | 'breakfast' | 'lecture' | 'shift', number>>;

  function monday(opts: { eat: boolean; maya: boolean; hand: number; slips?: Slips; snaps?: number; phone?: boolean }) {
    const store = new GameStore({ persist: false });
    store.begin('cafe');
    let brokeAt: string | null = null;
    let peak = 0;
    const check = (t: string) => {
      const s = stressOf(store.sim.resources.energy, store.sim.resources.wellbeing);
      peak = Math.max(peak, s);
      if (!brokeAt && s >= 100) brokeAt = t;
    };
    const phone = (upTo: number) => {
      if (opts.phone === false) return;
      for (;;) {
        const run = store.run;
        const c: NoticeContext = { now: upTo, wellbeing: store.sim.resources.wellbeing, bonds: run.bonds, hurt: run.hurt ?? [], fed: Boolean(run.fed) };
        const n = dueNotice(1, upTo, run.notified ?? [], c);
        if (!n) break;
        store.notify(n.id, n.energy);
        check(clock(upTo));
      }
    };
    // Every notice gets its chance at its own minute, then the clock moves on.
    const at = (time: string) => {
      const target = parseClock(time)!;
      for (const n of NOTICES.filter((x) => x.day === 1 && x.at <= target)) {
        if (store.run.notified?.includes(n.id)) continue;
        const from = parseClock(store.sim.time)!;
        if (n.at > from) store.setTime(clock(n.at));
        phone(Math.max(n.at, from));
      }
      store.setTime(time);
      check(time);
    };
    const play = (minigame: string, n: number, t: string) => {
      for (let i = 0; i < n; i += 1) store.mishap({ minigame, title: minigame, scene: 'test', mishap: SLIP[minigame] });
      check(t);
    };
    const slips = opts.slips ?? {};
    let snaps = opts.snaps ?? 0;
    at('8:00 AM');
    play('alarm', slips.alarm ?? 0, '8:00 AM');
    at('8:40 AM');
    play(opts.eat ? 'breakfast-eat' : 'breakfast-rush', slips.breakfast ?? 0, '8:40 AM');
    store.refresh(opts.eat ? ACTIONS.eat.energy : ACTIONS.rush.energy);
    store.setStep('class');
    at('10:00 AM');
    if (snaps > 0) {
      snaps -= 1;
      store.hurt('seat');
    } else store.addBond('seat');
    store.strain(STRAIN.lecture);
    play('lecture', slips.lecture ?? 0, '10:30 AM');
    at('12:00 PM');
    store.setStep('lunch');
    if (opts.maya) {
      at('12:45 PM');
      store.eatLunch(STRAIN.mayaLunch);
      store.addBond('lunch');
    }
    for (let i = 0; i < Math.min(3, opts.hand); i += 1) store.markWork(i, 'hand');
    at('2:00 PM');
    if (!opts.maya) store.skipLunch();
    check('2:00 PM');
    store.setStep('shift');
    store.mishap({ minigame: 'cafe-work', title: 'shift', scene: 'test', mishap: 'yelled-at' });
    play('cafe-work', slips.shift ?? 0, '5:00 PM');
    store.sim.resources.energy = Math.max(0, store.sim.resources.energy + ACTIONS.work.energy);
    store.sim.resources.wellbeing = Math.max(0, store.sim.resources.wellbeing + ACTIONS.work.wellbeing);
    store.setTime('9:00 PM');
    if (store.run.hungry) store.strain(STRAIN.hungryShift);
    check('9:00 PM');
    store.setStep('desk');
    at('10:00 PM');
    if (snaps > 0) {
      snaps -= 1;
      store.hurt('call');
    }
    for (let i = 3; i < opts.hand; i += 1) store.markWork(i, 'hand');
    at('11:30 PM');
    const { energy, wellbeing } = store.sim.resources;
    return { store, brokeAt, energy, wellbeing, stress: stressOf(energy, wellbeing), peak, notified: store.run.notified ?? [] };
  }

  const CAREFUL: Slips = { alarm: 1, lecture: 2, shift: 3 };
  const TYPICAL: Slips = { alarm: 4, breakfast: 1, lecture: 5, shift: 4 };

  it('prints the day (balance report)', () => {
    const rows = {
      careful: monday({ eat: true, maya: true, hand: 6, slips: CAREFUL }),
      'careful, no phone': monday({ eat: true, maya: true, hand: 6, slips: CAREFUL, phone: false }),
      'careful, one snap': monday({ eat: true, maya: true, hand: 6, slips: CAREFUL, snaps: 1 }),
      'careful, two snaps': monday({ eat: true, maya: true, hand: 6, slips: CAREFUL, snaps: 2 }),
      'careful, no lunch': monday({ eat: true, maya: false, hand: 6, slips: CAREFUL }),
      typical: monday({ eat: true, maya: true, hand: 6, slips: TYPICAL }),
      careless: monday({ eat: false, maya: false, hand: 6, slips: TYPICAL }),
    };
    for (const [k, r] of Object.entries(rows)) {
      console.log(`${k.padEnd(20)} energy ${String(r.energy).padStart(3)}  hearts ${String(r.wellbeing).padStart(3)}  stress ${String(r.stress).padStart(3)}%  peak ${r.peak}%  broke ${r.brokeAt ?? '-'}  phone ${r.notified.length}`);
    }
  });

  it('a careful day survives, under 100% but well into the red', () => {
    const r = monday({ eat: true, maya: true, hand: 6, slips: CAREFUL });
    expect(r.brokeAt).toBeNull();
    expect(r.stress).toBeGreaterThanOrEqual(STRESS.overload);
    expect(r.stress).toBeLessThan(100);
    expect(r.notified.length).toBeGreaterThanOrEqual(8);
  });

  it('a careful day with one bad reply to Maya still survives', () => {
    expect(monday({ eat: true, maya: true, hand: 6, slips: CAREFUL, snaps: 1 }).brokeAt).toBeNull();
  });

  it('skipping lunch on a careful day still breaks you at the desk', () => {
    const { brokeAt } = monday({ eat: true, maya: false, hand: 6, slips: CAREFUL });
    expect(brokeAt).not.toBeNull();
    expect(parseClock(brokeAt!)).toBeGreaterThanOrEqual(21 * 60);
  });

  it('a careless day breaks by the end of the shift; a typical first try before midnight', () => {
    const careless = monday({ eat: false, maya: false, hand: 6, slips: TYPICAL });
    expect(careless.brokeAt).not.toBeNull();
    expect(parseClock(careless.brokeAt!)).toBeLessThanOrEqual(21 * 60);
    expect(monday({ eat: true, maya: true, hand: 6, slips: TYPICAL }).brokeAt).not.toBeNull();
  });
});
