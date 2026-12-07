import { describe, expect, it } from 'vitest';
import { SCENE } from '../src/config/gameConfig';
import { clock, parseClock } from '../src/systems/clock';
import { eqText, makeProblem, makeSet, rng, SETS, solveFor, weigh, workSteps, type Rule, type Tier } from '../src/systems/level';
import { NPCS, Table, X_NEED, type NpcId, type TableOptions, type Verb, type XStage } from '../src/systems/table';
import { mayaTable, TABLE_LINES, TABLE_PROBLEMS, xNote } from '../src/data/table';
import { emptyDay, GameStore, goalsOf, resumeTarget } from '../src/systems/GameState';
import { slipRows } from '../src/ui/slip';
import { ACTIONS, blurFor, clockTickMs, FAILURE_SLIPS, fumbleChance, MINIGAME_COST_CAP, minigameEnergyCap, slipEnergy, STRAIN, stressOf, WELLBEING, type MishapId } from '../src/config/balanceConfig';
import { MAYA_COLD, mayaLine, V3 } from '../src/data/dialogue';
import { repeatMishaps } from '../src/systems/ResourceSystem';
import { pings, whereLine } from '../src/data/breakdown';
import { NOTICES } from '../src/data/notifications';
import { blend } from '../src/systems/blend';


describe('the one puzzle: the balance scale', () => {
  const rules: Rule[] = ['level', 'both'];
  const tiers: Tier[] = ['intro', 'develop', 'twist'];

  it('always has exactly one value that levels the scale, and it is the answer', () => {
    for (const rule of rules) {
      for (const tier of tiers) {
        const r = rng(rule === 'level' ? 7 : 99);
        for (let i = 0; i < 300; i += 1) {
          const p = makeProblem(rule, tier, r);
          expect(p.options).toHaveLength(3);
          expect(new Set(p.options).size).toBe(3);
          expect(p.kinds.filter((k) => k === 'answer')).toHaveLength(1);
          expect(p.kinds[p.answer]).toBe('answer');
          expect(weigh(p.eq, p.options[p.answer])).toBe(0);
          p.options.forEach((v, j) => j !== p.answer && expect(weigh(p.eq, v)).not.toBe(0));
          expect(Number.isInteger(solveFor(p.eq))).toBe(true);
        }
      }
    }
  });

  it('keeps every scale drawable', () => {
    for (const rule of rules) {
      const r = rng(3);
      for (let i = 0; i < 300; i += 1) {
        const { eq } = makeProblem(rule, 'twist', r);
        for (const side of [eq.left, eq.right]) {
          expect(side.x).toBeLessThanOrEqual(3);
          expect(Math.abs(side.c)).toBeLessThanOrEqual(9);
        }
      }
    }
  });

  it('puts a zero or negative answer (the balloon) in every one-step twist', () => {
    const r = rng(11);
    for (let i = 0; i < 100; i += 1) {
      const p = makeProblem('level', 'twist', r);
      expect(p.options[p.answer]).toBeLessThanOrEqual(0);
    }
  });

  it('includes the "it is whatever is on the other side" trap', () => {
    const p = makeProblem('level', 'develop', rng(5));
    expect(p.options[p.kinds.indexOf('copy')]).toBe(p.eq.right.c);
  });

  it('works every answer as moves that keep the scale level', () => {
    const r = rng(21);
    for (const rule of rules) {
      for (let i = 0; i < 200; i += 1) {
        const p = makeProblem(rule, pickTier(i), r);
        const ans = solveFor(p.eq);
        const steps = workSteps(p.eq);
        for (const step of steps) expect(weigh(step.eq, ans)).toBe(0);
        const last = steps[steps.length - 1].eq;
        expect(last.left).toEqual({ x: 1, c: 0 });
        expect(last.right).toEqual({ x: 0, c: ans });
      }
    }
  });

  it('reads like an equation', () => {
    expect(eqText({ left: { x: 1, c: 2 }, right: { x: 0, c: 1 } })).toBe('x + 2 = 1');
    expect(eqText({ left: { x: 2, c: 3 }, right: { x: 1, c: 0 } })).toBe('2x + 3 = x');
    expect(eqText({ left: { x: 1, c: -2 }, right: { x: 0, c: -3 } })).toBe('x − 2 = −3');
  });

  it('gives the same problems for the same seed', () => {
    expect(makeSet('level', SETS.homework, 42)).toEqual(makeSet('level', SETS.homework, 42));
    expect(makeSet('level', SETS.quiz, 42)).not.toEqual(makeSet('level', SETS.quiz, 43));
  });
});

const pickTier = (i: number): Tier => (['intro', 'develop', 'twist'] as Tier[])[i % 3];

describe('the round table', () => {
  const run = (choose: (t: Table) => Verb, seed = 1, opts: TableOptions = {}, after?: (t: Table, i: number) => void) => {
    const t = new Table(TABLE_PROBLEMS, TABLE_LINES, seed, opts);
    for (let i = 0; i < TABLE_PROBLEMS.length; i += 1) {
      t.begin(i);
      t.recordGut(t.gutChoices()[0]);
      let guard = 0;
      while (!t.done) {
        t.npcTurn();
        while (!t.done) {
          const opts = t.options();
          if (opts.length === 1 && opts[0].verb === 'wait') break;
          const verb = choose(t);
          const ok = opts.find((o) => o.verb === verb) ? verb : opts[0].verb;
          if (!t.choose(ok).again) break;
        }
        guard += 1;
        expect(guard).toBeLessThan(40);
      }
      after?.(t, i);
    }
    return t;
  };
  /** Works with everyone it can: asks why, asks the unheard, backs what levels. Leaves `skip` alone. */
  const engage = (skip?: NpcId) => (t: Table): Verb => {
    const cur = t.current;
    const opts = t.options();
    const ask = opts.find((o) => o.verb === 'invite' && o.who !== skip);
    if (!cur) return ask ? 'invite' : 'wait';
    if (cur.by === skip) return 'pass';
    if (!cur.explained) return 'why';
    if (ask) return 'invite';
    if (cur.value === t.answer && opts.some((o) => o.verb === 'back')) return 'back';
    return 'pass';
  };
  const stages = (t: Table) => NPCS.map((id) => t.npcs[id].xStage);

  it('has the right answers in its script', () => {
    expect(TABLE_PROBLEMS.map((p) => solveFor(p.eq))).toEqual([-1, 4, -3]);
    for (const p of TABLE_PROBLEMS) {
      expect(p.ideas.wren).toBeDefined();
      expect(p.ideas.theo?.value).toBe(solveFor(p.eq));
    }
  });

  it('always finishes, even if you never say a word', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const t = run(() => 'pass', seed);
      expect(t.stats.solved + t.stats.bailed).toBe(3);
    }
  });

  it('lets a loud wrong majority lock in when nobody pushes back', () => {
    const t = run(() => 'pass', 1);
    expect(t.stats.reds).toBeGreaterThan(0);
  });

  it('asking why, then backing what levels, solves all three without a wrong lock', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const t = run((table) => {
        const cur = table.current;
        const has = (v: Verb) => table.options().some((o) => o.verb === v);
        if (!cur) return has('invite') ? 'invite' : has('pickup') ? 'pickup' : 'wait';
        if (!cur.explained) return 'why';
        if (cur.value === table.answer) return 'back';
        const opts = table.options().map((o) => o.verb);
        return opts.includes('invite') ? 'invite' : 'pass';
      }, seed);
      expect(t.stats.solved).toBe(3);
      expect(t.stats.blind).toBe(0);
      expect(t.stats.heard).toContain('wren');
    }
  });

  it('Wren catches her own mistake on the last one when someone asks her why', () => {
    const t = new Table(TABLE_PROBLEMS, TABLE_LINES, 1);
    t.begin(2);
    t.npcTurn();
    t.npcTurn();
    t.choose('invite');
    expect(t.current?.by).toBe('wren');
    expect(t.current?.value).toBe(3);
    t.choose('why');
    expect(t.current?.value).toBe(-3);
    expect(t.npcs.wren.backing).toBe(-3);
  });

  it('seats five, and hears all five when you work with the table', () => {
    expect(NPCS).toHaveLength(5);
    for (const p of TABLE_PROBLEMS) expect(p.ideas.maya).toBeDefined();
    const t = run(engage(), 1);
    expect([...t.stats.heard].sort()).toEqual([...NPCS].sort());
  });

  it('everyone wears their X when the table opens', () => {
    const t = new Table(TABLE_PROBLEMS, TABLE_LINES, 1);
    t.begin(0);
    expect(stages(t)).toEqual([0, 0, 0, 0, 0]);
    expect(t.xOn()).toEqual(NPCS);
  });

  it('the Xs come off in stages: none in the first two problems, nearly all by the last', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const seen: XStage[][] = [];
      const t = run(engage(), seed, {}, (table) => seen.push(stages(table)));
      // Cracked after one problem, some hanging after two, never gone early.
      expect(seen[0].every((s) => s < 2)).toBe(true);
      expect(seen[1].every((s) => s < 3)).toBe(true);
      expect(seen[1].some((s) => s === 2)).toBe(true);
      // By the end: at most two still on (Tobi, who only moves if you ask him), and nobody untouched.
      expect(t.xOn().length).toBeLessThanOrEqual(2);
      expect(stages(t).every((s) => s >= 1)).toBe(true);
      expect(t.npcs.dex.xStage).toBe(3);
    }
  });

  it('someone you never work with keeps their X on', () => {
    for (const skip of ['dex', 'maya', 'theo', 'wren'] as NpcId[]) {
      const t = run(engage(skip), 1);
      expect(t.npcs[skip].xStage).toBe(0);
      expect(t.xOn()).toContain(skip);
    }
    // Saying nothing all class: every X stays on.
    const quiet = run(() => 'pass', 1);
    expect(quiet.xOn()).toEqual(NPCS);
    expect(xNote(quiet.xOn())).toBe('Every X is still on.');
  });

  it('shutting someone down never puts a cracked X back on, but costs the moments', () => {
    const t = new Table(TABLE_PROBLEMS, TABLE_LINES, 1);
    t.begin(0);
    t.npcTurn();
    expect(t.current?.by).toBe('dex');
    t.choose('why');
    expect(t.npcs.dex.xStage).toBe(1);
    const points = t.npcs.dex.points;
    t.choose('nah');
    expect(t.npcs.dex.xStage).toBe(1);
    expect(t.npcs.dex.points).toBeLessThan(points);
  });

  it('Day 2 is a restart: Maya meets you fresh, whatever happened on Day 1', () => {
    const kind = mayaTable({ bonds: ['seat', 'lunch'] });
    const hurt = mayaTable({ bonds: ['seat', 'lunch'], hurt: ['call'] });
    expect(kind).toEqual(hurt);
    const t = new Table(TABLE_PROBLEMS, TABLE_LINES, 1, kind);
    const beats = t.begin(0);
    expect(t.npcs.maya.xStage).toBe(0);
    expect(t.npcs.maya.need).toBe(t.npcs.dex.need);
    expect(beats.find((b) => b.kind === 'line' && b.who === 'maya')).toBeDefined();
  });

  it('names who still has an X on at the end', () => {
    expect(xNote([])).toBe('Every X came off.');
    expect(xNote(['tobi'])).toBe('Tobi still has an X on.');
    expect(xNote(['dex', 'maya', 'wren'])).toBe('Dex, Maya and Wren still have their X on.');
  });

  it('shutting someone down silences them, right or wrong', () => {
    const t = new Table(TABLE_PROBLEMS, TABLE_LINES, 1);
    t.begin(0);
    t.npcTurn();
    t.npcTurn();
    t.choose('invite');
    expect(t.current?.by).toBe('wren');
    const voice = t.npcs.wren.voice;
    t.choose('nah');
    expect(t.npcs.wren.stung).toBe(true);
    expect(t.npcs.wren.voice).toBeLessThan(voice);
    expect([...t.votes().values()].flat()).not.toContain('wren');
    expect(t.tray.some((c) => c.by === 'wren')).toBe(true);
  });
});

describe('the desk clock', () => {
  it('reads and writes times across midnight', () => {
    expect(parseClock('10:00 PM')).toBe(22 * 60);
    expect(parseClock('11:59 PM')).toBe(23 * 60 + 59);
    expect(parseClock('12:20 AM')).toBe(24 * 60 + 20);
    expect(parseClock('1:05 AM')).toBe(25 * 60 + 5);
    expect(parseClock('10:00 AM')).toBe(10 * 60);
    expect(parseClock('noon')).toBeNull();
    expect(clock(22 * 60)).toBe('10:00 PM');
    expect(clock(24 * 60 + 20)).toBe('12:20 AM');
    expect(clock(12 * 60 + 30)).toBe('12:30 PM');
    for (const t of ['9:45 PM', '11:59 PM', '12:20 AM', '2:00 AM']) expect(clock(parseClock(t)!)).toBe(t);
  });
});

describe('two Mondays', () => {
  it('runs Day 1 into Day 2 and on to the comparison', () => {
    const store = new GameStore({ persist: false });
    store.begin('tutor');
    expect(store.meta.day).toBe(1);
    expect(store.sim.time).toBe('8:00 AM');
    expect(resumeTarget(store.meta)).toBe(SCENE.dorm);
    store.setStep('class');
    expect(resumeTarget(store.meta)).toBe(SCENE.classroom);
    store.setStep('lunch');
    expect(resumeTarget(store.meta)).toBe(SCENE.cafe);

    store.setStep('shift');
    expect(resumeTarget(store.meta)).toBe(SCENE.cafe);
    store.setStep('desk');
    expect(resumeTarget(store.meta)).toBe(SCENE.library);
    store.markWork(0, 'hand');
    store.markWork(1, 'ai', false, true);
    store.markWork(2, 'ai');
    store.markWork(3, 'missing');
    expect(store.run.aiWatched).toBe(1);
    store.setMaya('later');
    store.sleep('12:20 AM');
    store.setStep('quiz');
    expect(resumeTarget(store.meta)).toBe(SCENE.classroom);
    store.setQuiz([true, false, false, true]);
    store.finishDay();
    expect(store.meta.step).toBe('slip');
    expect(resumeTarget(store.meta)).toBe(SCENE.ending);

    store.beginDay2();
    expect(store.meta.day).toBe(2);
    expect(store.onDay2).toBe(true);
    expect(store.run.work).toEqual([]);
    expect(store.meta.days[0].quiz).toEqual([true, false, false, true]);
    expect(store.sim.job).toBe('tutor');
    expect(store.run.bonds).toEqual([]);
    expect(resumeTarget(store.meta)).toBe(SCENE.dorm);

    store.setStep('evening');
    expect(resumeTarget(store.meta)).toBe(SCENE.cafe);
    store.setQuiz([true, true, true, false]);
    store.finishDay();
    expect(resumeTarget(store.meta)).toBe(SCENE.comparison);
  });

  it('will not start Day 2 before Day 1 is over', () => {
    const store = new GameStore({ persist: false });
    store.begin();
    expect(() => store.beginDay2()).toThrow();
    expect(store.meta.day).toBe(1);
  });

  it('resets to a fresh Monday', () => {
    const store = new GameStore({ persist: false });
    store.begin('tutor');
    store.markWork(0, 'ai');
    store.reset();
    expect(store.sim.job).toBe('cafe');
    expect(store.meta.days[0]).toEqual(emptyDay());
  });
});

describe('the three goals', () => {
  it('needs all six in, a perfect quiz, and two moments with Maya', () => {
    const store = new GameStore({ persist: false });
    store.begin();
    expect(goalsOf(store.run)).toEqual({
      homework: { done: 0, ok: false },
      quiz: { score: null, ok: false },
      friend: { bonds: 0, ok: false },
    });
    for (let i = 0; i < 6; i += 1) store.markWork(i, i === 5 ? 'ai' : 'hand');
    store.setQuiz([true, true, true, true]);
    store.addBond('seat');
    store.addBond('seat');
    expect(goalsOf(store.run).friend).toEqual({ bonds: 1, ok: false });
    store.addBond('lunch');
    const g = goalsOf(store.run);
    expect(g.homework.ok && g.quiz.ok && g.friend.ok).toBe(true);
  });

  it('does not count a missing problem as submitted', () => {
    const run = { ...emptyDay(), work: ['hand', 'hand', 'hand', 'hand', 'hand', 'missing'] as Array<'hand' | 'missing'> };
    expect(goalsOf(run).homework).toEqual({ done: 5, ok: false });
  });

  it('tracks lateness and the deadline the HUD counts down to', () => {
    const store = new GameStore({ persist: false });
    store.begin();
    store.setLate(true);
    store.setNext('Class', 600);
    expect(store.run.late).toBe(true);
    expect(store.meta.next).toEqual({ label: 'Class', at: 600 });
    store.clearNext();
    expect(store.meta.next).toBeNull();
  });
});

describe('the slip', () => {
  it('reports Day 1 as it happened, with the quiz as the key row', () => {
    const run = { ...emptyDay(), work: ['hand', 'ai', 'ai', 'missing', 'missing', 'missing'] as const, quiz: [true, false, false, false], bedtime: '12:20 AM', maya: 'later' as const, done: true };
    const rows = slipRows(1, { ...run, work: [...run.work] });
    expect(rows[0].value).toBe('3/6 in');
    expect(rows[0].goal).toBe(false);
    expect(rows[0].note).toBe('AI did 2');
    expect(rows.find((r) => r.key)?.value).toBe('1/4');
    expect(rows.find((r) => r.label === 'ASLEEP')?.value).toBe('12:20 AM');
  });

  it('counts the goals met, and names the Day 2 cost', () => {
    const rows = slipRows(2, { ...emptyDay(), work: ['hand', 'hand', 'hand', 'hand', 'hand', 'hand'], stumbles: 2, quiz: [true, true, true, true], bonds: ['seat'], done: true });
    expect(rows[0].note).toBe('help on 2');
    const goals = rows.find((r) => r.label === 'GOALS');
    expect(goals?.value).toBe('2 of 3');
    expect(goals?.note).toBe('lunch cut short');
    expect(rows.find((r) => r.label === 'FRIENDS')?.goal).toBe(false);
  });

  it('Day 2: every X that came off at the table is a friend at the end of the day', () => {
    const table = { solved: 3, bailed: 0, reds: 0, whys: 0, nahs: 0, invites: 0, pickups: 0, heard: [], wrenLines: 0, gutRight: 0, blind: 0, xOn: ['dex', 'tobi'] as const };
    const rows = slipRows(2, { ...emptyDay(), table: { ...table, xOn: [...table.xOn] } });
    const friends = rows.find((r) => r.label === 'FRIENDS');
    expect(friends?.value).toBe('3');
    expect(friends?.note).toBe('Maya, Theo, Wren');
    expect(friends?.goal).toBe(true);
  });

  it('never prints a verdict word', () => {
    const all = [...slipRows(1, emptyDay()), ...slipRows(2, emptyDay())].map((r) => `${r.label} ${r.value} ${r.note ?? ''}`).join(' ');
    expect(all).not.toMatch(/better|worse|win|lose|fail|grade/i);
  });
});

describe('Monday strain: every minute costs energy', () => {
  /** One slip of the usual kind for each mini-game the simulated day plays. */
  const SLIP: Record<string, MishapId> = {
    alarm: 'swat-miss',
    'breakfast-eat': 'sad-egg',
    'breakfast-rush': 'panic-grab',
    lecture: 'missed-idea',
    'cafe-work': 'wrong-order',
  };
  type Slips = Partial<Record<'alarm' | 'breakfast' | 'lecture' | 'shift', number>>;

  /**
   * Plays Day 1's clock the way the scenes move it, with real mini-game slips
   * through GameStore.mishap (so the failure curve and the per-game cap apply).
   * `slips` counts the slip-ups in each mini-game.
   */
  function monday(opts: { eat: boolean; maya: boolean; hand: number; slips?: Slips }): { store: GameStore; brokeAt: string | null } {
    const store = new GameStore({ persist: false });
    store.begin('cafe');
    let brokeAt: string | null = null;
    // The breakdown comes at stress 100 (energy 0, or a little before it on low hearts).
    const check = (t: string) => {
      if (!brokeAt && stressOf(store.sim.resources.energy, store.sim.resources.wellbeing) >= 100) brokeAt = t;
    };
    // Every phone notification lands at its own minute on the way (the worst case: all of them).
    const at = (t: string) => {
      const target = parseClock(t)!;
      for (const n of NOTICES.filter((x) => x.day === 1 && x.at <= target && x.until >= (parseClock(store.sim.time) ?? 0))) {
        if (store.run.notified?.includes(n.id) || (n.when && !n.when({ now: n.at, wellbeing: store.sim.resources.wellbeing, bonds: store.run.bonds, hurt: store.run.hurt ?? [], fed: Boolean(store.run.fed) }))) continue;
        if (n.at > (parseClock(store.sim.time) ?? 0)) store.setTime(clock(n.at));
        store.notify(n.id, n.energy);
        check(clock(n.at));
      }
      store.setTime(t);
      check(t);
    };
    const play = (minigame: string, n: number, t: string) => {
      for (let i = 0; i < n; i += 1) store.mishap({ minigame, title: minigame, scene: 'test', mishap: SLIP[minigame] });
      check(t);
    };
    const slips = opts.slips ?? {};
    at('8:00 AM');
    play('alarm', slips.alarm ?? 0, '8:00 AM');
    at('8:40 AM');
    play(opts.eat ? 'breakfast-eat' : 'breakfast-rush', slips.breakfast ?? 0, '8:40 AM');
    store.refresh(opts.eat ? ACTIONS.eat.energy : ACTIONS.rush.energy); // real breakfast, or a granola bar
    store.setStep('class');
    at('10:00 AM');
    store.strain(STRAIN.lecture); // taking notes
    play('lecture', slips.lecture ?? 0, '10:30 AM');
    at('12:00 PM');
    store.setStep('lunch');
    if (opts.maya) {
      at('12:45 PM');
      store.refresh(STRAIN.mayaLunch);
    }
    for (let i = 0; i < Math.min(3, opts.hand); i += 1) store.markWork(i, 'hand');
    at('2:00 PM');
    if (!opts.maya) store.skipLunch();
    store.setStep('shift');
    store.mishap({ minigame: 'cafe-work', title: 'shift', scene: 'test', mishap: 'yelled-at' }); // the grump, every time
    play('cafe-work', slips.shift ?? 0, '5:00 PM');
    store.sim.resources.energy = Math.max(0, store.sim.resources.energy - 16); // the shift itself
    at('9:00 PM');
    if (store.run.hungry) store.strain(STRAIN.hungryShift);
    check('9:00 PM');
    store.setStep('desk');
    at('10:00 PM');
    for (let i = 3; i < opts.hand; i += 1) store.markWork(i, 'hand');
    at('11:30 PM');
    return { store, brokeAt };
  }

  const CAREFUL: Slips = { alarm: 1, lecture: 2, shift: 3 };
  const TYPICAL: Slips = { alarm: 4, breakfast: 1, lecture: 5, shift: 4 };

  it('starts Monday on four hours of sleep', () => {
    const store = new GameStore({ persist: false });
    store.begin('cafe');
    expect(store.sim.resources.energy).toBe(60);
  });

  // Retuned when Day 1 got harder: the lecture costs focus, slip-ups cost more,
  // lunch matters, and rushing breakfast or skipping lunch can end the day.
  it('a careful day survives, barely', () => {
    const { store, brokeAt } = monday({ eat: true, maya: true, hand: 6, slips: CAREFUL });
    expect(brokeAt).toBeNull();
    expect(store.sim.resources.energy).toBeGreaterThanOrEqual(5);
    expect(store.sim.resources.energy).toBeLessThanOrEqual(10);
  });

  it('skipping lunch leaves you well below eating with Maya', () => {
    const fed = monday({ eat: true, maya: true, hand: 0 });
    const hungry = monday({ eat: true, maya: false, hand: 0 });
    expect(hungry.store.run.hungry).toBe(true);
    expect(fed.store.sim.resources.energy - hungry.store.sim.resources.energy).toBeGreaterThanOrEqual(
      STRAIN.mayaLunch + STRAIN.skippedLunch + STRAIN.hungryShift - 2,
    );
  });

  it('skipping lunch on an otherwise careful day breaks you at the desk', () => {
    const { brokeAt } = monday({ eat: true, maya: false, hand: 6, slips: CAREFUL });
    expect(brokeAt).not.toBeNull();
    expect(parseClock(brokeAt!)).toBeGreaterThanOrEqual(21 * 60);
  });

  it('a careless day breaks down by the end of the shift', () => {
    const { brokeAt } = monday({ eat: false, maya: false, hand: 6, slips: TYPICAL });
    expect(brokeAt).not.toBeNull();
    expect(parseClock(brokeAt!)).toBeLessThanOrEqual(21 * 60);
  });

  it('a typical first try (average mini-games, even with breakfast and Maya) breaks before midnight', () => {
    expect(monday({ eat: true, maya: true, hand: 6, slips: TYPICAL }).brokeAt).not.toBeNull();
    expect(monday({ eat: false, maya: true, hand: 6, slips: TYPICAL }).brokeAt).not.toBeNull();
  });

  it('caps one Day 1 mini-game at half of Monday\'s starting energy', () => {
    expect(minigameEnergyCap(true)).toBe(Math.round(STRAIN.start * STRAIN.minigameCapShare));
    expect(minigameEnergyCap(true)).toBe(30);
    const store = new GameStore({ persist: false });
    store.begin('cafe');
    const before = store.sim.resources.energy;
    let shown = 0;
    for (let i = 0; i < 25; i += 1) shown += store.mishap({ minigame: 'lecture', title: 'Lecture', scene: 'test', mishap: 'missed-idea' }).energy;
    expect(before - store.sim.resources.energy).toBe(30);
    // The counter adds up what each slip returned: it shows the real cost.
    expect(shown).toBe(-30);
    expect(store.sim.events.find((e) => e.id === 'mg-lecture')?.deltas.energy).toBe(-30);
  });

  it('every Day 1 mini-game: clean costs 0–3, average 5–10, a total failure exactly the cap', () => {
    for (const [minigame, N] of Object.entries(FAILURE_SLIPS)) {
      const after = (n: number) => -Array.from({ length: n }, (_, i) => slipEnergy(minigame, i + 1)).reduce((a, b) => a + b, 0);
      const cap = minigameEnergyCap(true, minigame);
      expect(after(N), minigame).toBe(cap);
      expect(after(N + 5), minigame).toBe(cap);
      expect(after(1), minigame).toBeLessThanOrEqual(3);
      expect(after(Math.max(0, Math.floor(N * 0.2))), minigame).toBeLessThanOrEqual(3);
      if (cap < 30) continue; // a small-cap game (breakfast) tops out under 30 on purpose
      expect(cap).toBe(30);
      const mid = after(Math.floor(N / 2));
      expect(mid, minigame).toBeGreaterThanOrEqual(5);
      expect(mid, minigame).toBeLessThanOrEqual(10);
    }
  });

  it('two utterly failed mini-games break her on their own', () => {
    const { brokeAt } = monday({ eat: true, maya: true, hand: 0, slips: { lecture: 12, shift: 10 } });
    expect(brokeAt).not.toBeNull();
    const store = new GameStore({ persist: false });
    store.begin('cafe');
    for (let i = 0; i < 12; i += 1) store.mishap({ minigame: 'alarm', title: 'a', scene: 'test', mishap: 'swat-miss' });
    for (let i = 0; i < 12; i += 1) store.mishap({ minigame: 'lecture', title: 'l', scene: 'test', mishap: 'missed-idea' });
    expect(store.sim.resources.energy).toBe(0);
  });

  it('the job\'s scripted hard moment stays a flat cost, off the curve', () => {
    const store = new GameStore({ persist: false });
    store.begin('cafe');
    const e = store.sim.resources.energy;
    store.mishap({ minigame: 'cafe-work', title: 'c', scene: 'test', mishap: 'yelled-at' });
    expect(store.sim.resources.energy).toBe(e);
    store.mishap({ minigame: 'cafe-work', title: 'c', scene: 'test', mishap: 'wrong-order' });
    expect(store.sim.resources.energy).toBe(e - Math.abs(slipEnergy('cafe-work', 1)));
  });

  it('Day 2 keeps the gentle costs: same slips, the old cap', () => {
    const store = new GameStore({ persist: false });
    store.begin('cafe');
    store.setStep('slip');
    store.finishDay();
    store.beginDay2();
    const e = store.sim.resources.energy;
    store.mishap({ minigame: 'lecture', title: 'l', scene: 'test', mishap: 'wrong-note' });
    expect(store.sim.resources.energy).toBe(e - 2);
    for (let i = 0; i < 20; i += 1) store.mishap({ minigame: 'lecture', title: 'l', scene: 'test', mishap: 'wrong-note' });
    expect(e - store.sim.resources.energy).toBe(MINIGAME_COST_CAP.energy);
  });

  it('the replay repeats Day 1 slips at the gentle Day 2 cost', () => {
    const day1 = new GameStore({ persist: false });
    day1.begin('cafe');
    for (let i = 0; i < 12; i += 1) day1.mishap({ minigame: 'lecture', title: 'l', scene: 'test', mishap: 'missed-idea' });
    const source = day1.sim.events.find((e) => e.id === 'mg-lecture')!;
    expect(source.intended.energy).toBe(-30);
    const day2 = new GameStore({ persist: false });
    day2.begin('cafe');
    const e = day2.sim.resources.energy;
    const { outcome } = repeatMishaps(day2.sim, source, '10:00 AM');
    expect(outcome.deltas.energy).toBe(-MINIGAME_COST_CAP.energy);
    expect(e + outcome.deltas.energy).toBeGreaterThan(0);
  });

  it('the granola bar beats skipping breakfast', () => {
    expect(ACTIONS.rush.energy).toBeGreaterThan(0);
  });

  it('lunch is eaten, or skipped, once: a reload cannot double it', () => {
    const store = new GameStore({ persist: false });
    store.begin('cafe');
    store.setStep('lunch');
    const e = store.sim.resources.energy;
    store.eatLunch(STRAIN.mayaLunch);
    store.eatLunch(STRAIN.mayaLunch);
    expect(store.sim.resources.energy).toBe(e + STRAIN.mayaLunch);
    expect(store.skipLunch()).toBe(0);
    const hungry = new GameStore({ persist: false });
    hungry.begin('cafe');
    hungry.setStep('lunch');
    const h = hungry.sim.resources.energy;
    hungry.skipLunch();
    hungry.skipLunch();
    expect(hungry.sim.resources.energy).toBe(h - STRAIN.skippedLunch);
  });

  it('the clock does not drain Day 2 or the Tuesday quiz', () => {
    const store = new GameStore({ persist: false });
    store.begin('cafe');
    store.setTime('8:00 AM');
    store.setStep('quiz');
    const e = store.sim.resources.energy;
    store.setTime('11:00 AM');
    expect(store.sim.resources.energy).toBe(e);
  });

  it('restarting the day keeps the breakdown count and nothing else', () => {
    const store = new GameStore({ persist: false });
    store.begin('tutor');
    store.setTime('8:00 AM');
    store.markWork(0, 'hand');
    store.hurt('seat');
    store.breakdown();
    store.restartDay();
    expect(store.meta.breakdowns).toBe(1);
    expect(store.run.work).toEqual([]);
    expect(store.run.hurt).toBeUndefined();
    expect(store.sim.job).toBe('tutor');
    expect(store.sim.resources.energy).toBe(60);
    expect(store.meta.step).toBe('morning');
    expect(resumeTarget(store.meta)).toBe(SCENE.dorm);
  });

  it('exhaustion blurs kind and harsh replies into each other', () => {
    const kind = 'Yes. Sit. Talk about anything that is not math.';
    const harsh = "I can't. Some of us have actual problems.";
    expect(blend(kind, harsh, 0)).toBe(kind);
    let swapped = 0;
    for (let i = 0; i < 50; i += 1) if (blend(kind, harsh, 1) !== kind) swapped += 1;
    expect(swapped).toBeGreaterThan(40);
    expect(blurFor(80)).toBe(0);
    expect(blurFor(5)).toBeGreaterThan(0.9);
    // A low mood scrambles them too, and stacks with exhaustion.
    expect(blurFor(80, 75)).toBe(0);
    expect(blurFor(80, 25)).toBeGreaterThan(0.2);
    expect(blurFor(80, 0)).toBeLessThanOrEqual(WELLBEING.maxBlur);
    expect(blurFor(30, 20)).toBeGreaterThan(blurFor(30, 75));
    expect(blurFor(0, 0)).toBe(1);
    expect(fumbleChance(50)).toBe(0);
    expect(fumbleChance(10)).toBeGreaterThan(0.3);
    expect(clockTickMs(10, true)).toBeLessThan(clockTickMs(80, true));
  });

  it('opens the empty room at 3:47 AM, wherever she broke', () => {
    const line = whereLine({ time: '11:12 PM', where: 'The library floor', step: 'desk', left: 2, hurt: ['call'], bonds: 1, count: 3, place: 'the café', wellbeing: 40 });
    expect(line).toBe('3:47 AM.');
  });

  it('fills her phone from what actually happened', () => {
    const base = { time: '2:10 PM', where: 'x', step: 'desk', left: 2, hurt: [] as string[], bonds: 0, count: 1, place: 'p', wellbeing: 75 };
    const texts = (s: typeof base) => pings(s).map((p) => `${p.from}: ${p.text}`);
    expect(texts(base).join(' ')).toContain('2 of 6 problems were not submitted');
    expect(texts({ ...base, hurt: ['call'] })).toContain('Maya: ok.');
    expect(texts({ ...base, left: 0 }).join(' ')).not.toContain('missing');
    expect(texts({ ...base, step: 'shift' }).join(' ')).toContain('back room');
    // The manager fires her, and the portal still gets the last word.
    const all = pings(base);
    expect(all[all.length - 2].app).toBe('work');
    expect(all[all.length - 1].app).toBe('elms');
  });

  it('low wellbeing shows on her phone, and the core texts stay', () => {
    const base = { time: '2:10 PM', where: 'x', step: 'desk', left: 2, hurt: [] as string[], bonds: 0, count: 1, place: 'p', wellbeing: 75 };
    const texts = (w: number) => pings({ ...base, wellbeing: w }).map((p) => `${p.from}: ${p.text}`);
    expect(texts(75).join(' ')).not.toContain('Wellness');
    expect(texts(40).join(' ')).toContain('Wellness Module');
    expect(texts(20).join(' ')).toContain('screensaver');
    for (const w of [75, 40, 20]) {
      expect(texts(w)).toContain('Mom: did you manage to pass the class?');
      expect(texts(w).join(' ')).toContain("you're fired");
      const all = pings({ ...base, wellbeing: w });
      expect(all[all.length - 2].app).toBe('work');
    }
  });
});

describe('wellbeing: the hearts', () => {
  it('snapping at Maya costs wellbeing; a moment with her gives some back', () => {
    const store = new GameStore({ persist: false });
    store.begin('cafe');
    const w = store.sim.resources.wellbeing;
    expect(store.hurt('seat')).toBe(WELLBEING.snap);
    expect(store.sim.resources.wellbeing).toBe(w - WELLBEING.snap);
    store.addBond('lunch');
    store.addBond('lunch');
    expect(store.sim.resources.wellbeing).toBe(w - WELLBEING.snap + WELLBEING.bond);
  });

  it('a sloppy breakfast costs less than half the day: it is the healthy choice', () => {
    const store = new GameStore({ persist: false });
    store.begin('cafe');
    const e = store.sim.resources.energy;
    store.mishap({ minigame: 'breakfast-eat', title: 'b', scene: 'test', mishap: 'sad-egg' });
    store.mishap({ minigame: 'breakfast-eat', title: 'b', scene: 'test', mishap: 'spilled-coffee' });
    expect(e - store.sim.resources.energy).toBe(12);
  });

  it('a typical day frays her; snapping at Maya twice on top of it brings her low', () => {
    const typical = (snaps: number) => {
      const store = new GameStore({ persist: false });
      store.begin('cafe');
      const slip = (minigame: string, mishap: MishapId, n: number) => {
        for (let i = 0; i < n; i += 1) store.mishap({ minigame, title: minigame, scene: 'test', mishap });
      };
      slip('alarm', 'swat-miss', 4);
      store.applyChoice('breakfast', 'eat');
      slip('breakfast-eat', 'sad-egg', 1);
      slip('lecture', 'missed-idea', 5);
      if (snaps > 0) store.hurt('seat');
      else store.addBond('seat');
      store.applyScripted('work');
      slip('cafe-work', 'yelled-at', 1);
      slip('cafe-work', 'wrong-order', 4);
      if (snaps > 1) store.hurt('call');
      return store.sim.resources.wellbeing;
    };
    expect(typical(0)).toBeGreaterThanOrEqual(WELLBEING.low);
    expect(typical(2)).toBeLessThan(WELLBEING.low);
  });

  it('Maya cools off as Elaine runs low, in two steps', () => {
    expect(mayaLine('mayaSeat', 75)).toBe(V3.mayaSeat);
    expect(mayaLine('mayaSeat', WELLBEING.low - 1)).toBe(MAYA_COLD.mayaSeat[0]);
    expect(mayaLine('mayaSeat', WELLBEING.bad - 1)).toBe(MAYA_COLD.mayaSeat[1]);
    for (const [low, bad] of Object.values(MAYA_COLD)) {
      expect(low.length).toBeLessThan(110);
      expect(bad.length).toBeLessThan(110);
    }
    // The cold lines keep what the replies answer: the pen guy, the audition, the banana.
    for (const [key, hook] of [['mayaSeat', /pen/], ['mayaAtLunch', /audition/i], ['mayaText', /banana/]] as const) {
      for (const line of [V3[key], ...MAYA_COLD[key]]) expect(line).toMatch(hook);
    }
  });

  it('the slip names her mood in a word, and the day keeps it for the comparison', () => {
    const store = new GameStore({ persist: false });
    store.begin('cafe');
    store.hurt('seat');
    store.hurt('lunch');
    store.sim.resources.wellbeing = 28;
    store.finishDay();
    const row = slipRows(1, store.run).find((r) => r.label === 'SPIRITS');
    expect(row?.value).toBe('numb');
    expect(row?.note).toBe('landed wrong ×2');
    store.beginDay2();
    expect(store.meta.days[0].wellbeing).toBe(28);
  });
});
