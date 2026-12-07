import { NPCS, type NpcId, type TableStats } from './table';
import { STRAIN, WELLBEING } from '../config/balanceConfig';
import { SAVE_KEY, SCENE } from '../config/gameConfig';
import { parseClock } from './clock';
import type { JobId } from '../data/jobs';
import { activeStudent, setActiveStudent } from '../data/characters';
import type { Bond, DayRun, Mark, OutcomeEvent, SaveData, SessionMeta, SimState, Step } from '../types';
import { applyChoice, applyScripted, createSim, decisionOptions } from './DecisionSystem';
import { applyMishap, type MishapDraft } from './ResourceSystem';

export function emptyDay(): DayRun {
  return { work: [], stumbles: 0, aiWatched: 0, quiz: [], bedtime: '', maya: null, bonds: [], late: false, woke: '', done: false };
}

function emptyMeta(): SessionMeta {
  return {
    started: false,
    objective: '',
    scene: SCENE.title,
    hintShown: false,
    day: 1,
    step: 'morning',
    seed: 1,
    days: [emptyDay(), emptyDay()],
  };
}

export class GameStore {
  sim: SimState = createSim('traditional');
  meta: SessionMeta = emptyMeta();
  private persistEnabled: boolean;

  constructor(options?: { persist?: boolean }) {
    this.persistEnabled = options?.persist !== false;
  }

  reset(): void {
    this.sim = createSim('traditional');
    this.meta = emptyMeta();
    this.clearSave();
  }

  begin(job: JobId = 'cafe'): void {
    this.reset();
    this.sim = createSim('traditional', job);
    this.meta.started = true;
    this.meta.student = activeStudent().id;
    this.meta.seed = Math.floor(Math.random() * 1e9) + 1;
    this.meta.scene = SCENE.dorm;
    this.meta.objective = 'Wake up.';
    this.sim.time = '8:00 AM';
    this.sim.resources.energy = STRAIN.start;
    this.save();
  }

  /** After a breakdown: same Monday, from the alarm. Choices and homework are cleared; the count of breakdowns stays. */
  restartDay(): void {
    const job = this.sim.job as JobId;
    this.meta.day = 1;
    this.meta.step = 'morning';
    this.meta.days = [emptyDay(), emptyDay()];
    this.meta.scene = SCENE.dorm;
    this.meta.objective = 'Wake up.';
    this.meta.next = null;
    this.meta.strainAt = undefined;
    this.meta.strainCarry = 0;
    this.sim = createSim('traditional', job);
    this.sim.time = '8:00 AM';
    this.sim.resources.energy = STRAIN.start;
    this.save();
  }

  breakdown(): void {
    this.meta.breakdowns = (this.meta.breakdowns ?? 0) + 1;
    this.save();
  }

  /** Day 1, while the day is running (not asleep, not the Tuesday quiz). */
  get straining(): boolean {
    return this.meta.started && this.meta.day === 1 && ['morning', 'class', 'lunch', 'shift', 'desk'].includes(this.meta.step);
  }

  /** Takes energy, carrying fractions so the meter moves in whole points. */
  strain(amount: number): number {
    if (!this.straining || amount <= 0) return 0;
    const owed = (this.meta.strainCarry ?? 0) + amount;
    const whole = Math.floor(owed);
    this.meta.strainCarry = owed - whole;
    const before = this.sim.resources.energy;
    if (whole > 0) this.sim.resources.energy = Math.max(0, before - whole);
    this.save();
    return before - this.sim.resources.energy;
  }

  /** Day 1 lunch ended without food: costs now, and the shift will cost more. Returns energy lost. */
  skipLunch(): number {
    if (this.meta.day !== 1 || this.run.hungry || this.run.fed) return 0;
    this.run.hungry = true;
    return this.strain(STRAIN.skippedLunch);
  }

  /** Day 1 lunch eaten (with Maya or alone). Once per day, even across a reload. */
  eatLunch(amount: number): void {
    if (this.meta.day !== 1 || this.run.fed) return;
    this.run.fed = true;
    this.refresh(amount);
  }

  /** Lunch happened today (any day), so a reload mid-lunch doesn't serve it again. */
  markLunch(): void {
    this.run.fed = true;
    this.save();
  }

  /** Day 1: walked into the shift late. Costs wellbeing once. */
  lateForShift(): void {
    if (this.meta.day !== 1 || this.run.lateShift) return;
    this.run.lateShift = true;
    this.sim.resources.wellbeing = Math.max(0, this.sim.resources.wellbeing - STRAIN.lateShiftWellbeing);
    this.save();
  }

  /** Moves the hearts. Returns the change actually applied. */
  feel(amount: number): number {
    const before = this.sim.resources.wellbeing;
    this.sim.resources.wellbeing = Math.max(0, Math.min(100, before + amount));
    this.save();
    return this.sim.resources.wellbeing - before;
  }

  /**
   * A phone notification landed: it costs a little energy, once a day per id
   * (a reload cannot deliver it twice). Returns the energy actually lost.
   */
  notify(id: string, energy: number): number {
    const run = this.run;
    if ((run.notified ?? []).includes(id)) return 0;
    run.notified = [...(run.notified ?? []), id];
    const before = this.sim.resources.energy;
    this.sim.resources.energy = Math.max(0, before - Math.max(0, energy));
    this.save();
    return before - this.sim.resources.energy;
  }

  refresh(amount: number): void {
    this.sim.resources.energy = Math.min(100, this.sim.resources.energy + amount);
    this.save();
  }

  /** Said the thing that landed badly with Maya. Costs wellbeing; returns how much. */
  hurt(bond: Bond): number {
    const run = this.run;
    run.hurt = [...(run.hurt ?? []), bond];
    return -this.feel(-WELLBEING.snap);
  }

  setObjective(objective: string): void {
    this.meta.objective = objective;
    this.save();
  }

  /** Moving the clock forward on Day 1 costs energy: every minute of the day is paid for. */
  setTime(time: string): void {
    this.sim.time = time;
    const at = parseClock(time);
    if (at !== null) {
      const from = this.meta.strainAt;
      this.meta.strainAt = at;
      if (from !== undefined && at > from && at - from < 16 * 60) this.strain((at - from) * STRAIN.perMinute);
    }
    this.save();
  }

  setScene(scene: string): void {
    this.meta.scene = scene;
    this.save();
  }

  markHintShown(): void {
    this.meta.hintShown = true;
    this.save();
  }

  hasDecision(decisionId: string): boolean {
    return this.sim.decisions.some((d) => d.decisionId === decisionId);
  }

  hasEvent(id: string): boolean {
    return this.sim.events.some((e) => e.id === id);
  }

  choiceOf(decisionId: string): string | null {
    return this.sim.decisions.find((d) => d.decisionId === decisionId)?.choiceId ?? null;
  }

  options(decisionId: string) {
    return decisionOptions(decisionId, this.sim);
  }

  applyChoice(decisionId: string, choiceId: string): OutcomeEvent | null {
    const next = applyChoice(this.sim, decisionId, choiceId);
    if (!next) return null;
    this.sim = next.state;
    this.save();
    return next.outcome;
  }

  applyScripted(key: 'class' | 'extra-set' | 'work'): OutcomeEvent | null {
    const next = applyScripted(this.sim, key);
    if (!next) return null;
    this.sim = next.state;
    this.save();
    return next.outcome;
  }

  /** Records a mini-game slip-up and returns what it actually cost after caps and clamping. */
  mishap(draft: MishapDraft): { energy: number; wellbeing: number } {
    const next = applyMishap(this.sim, { ...draft, day1: this.meta.day === 1 });
    this.sim = next.state;
    this.save();
    return next.applied;
  }

  /* ------------------------------------------------------------ v3 run */

  get run(): DayRun {
    return this.meta.days[this.meta.day - 1];
  }

  get onDay2(): boolean {
    return this.meta.day === 2;
  }

  setStep(step: Step): void {
    this.meta.step = step;
    this.save();
  }

  /** Records how one homework (Day 1) or practice (Day 2) problem ended. */
  markWork(index: number, mark: Mark, stumbled = false, watched = false): void {
    const run = this.run;
    run.work[index] = mark;
    if (stumbled) run.stumbles += 1;
    if (mark === 'hand' && this.meta.day === 1) this.strain(STRAIN.handProblem);
    if (mark === 'ai' && watched) run.aiWatched += 1;
    if (mark === 'ai' && this.meta.day === 1) this.feel(-WELLBEING.aiProblem);
    this.save();
  }

  setTable(stats: TableStats): void {
    this.run.table = stats;
    this.save();
  }

  setQuiz(results: boolean[]): void {
    this.run.quiz = results;
    this.save();
  }

  setMaya(answer: 'called' | 'later'): void {
    this.run.maya = answer;
    this.save();
  }

  sleep(bedtime: string): void {
    this.run.bedtime = bedtime;
    this.sim.time = bedtime;
    this.save();
  }

  /** A moment with Maya. Each kind counts once a day. */
  addBond(bond: Bond): void {
    if (this.run.bonds.includes(bond)) return;
    this.run.bonds.push(bond);
    this.feel(WELLBEING.bond);
  }

  setLate(late: boolean): void {
    this.run.late = late;
    this.save();
  }

  setWoke(time: string): void {
    this.run.woke = time;
    this.save();
  }

  /** The deadline the HUD counts down to, in minutes since midnight. */
  setNext(label: string, at: number): void {
    this.meta.next = { label, at };
    this.save();
  }

  clearNext(): void {
    this.meta.next = null;
    this.save();
  }

  finishDay(): void {
    this.run.done = true;
    this.run.wellbeing = this.sim.resources.wellbeing;
    this.meta.step = 'slip';
    this.save();
  }

  beginDay2(): void {
    if (!this.meta.days[0].done) throw new Error('Day 2 needs a finished Day 1');
    this.meta.day = 2;
    this.meta.step = 'morning';
    this.meta.days[1] = emptyDay();
    this.meta.objective = 'Wake up.';
    this.meta.next = null;
    this.sim = { ...createSim('traditional', this.sim.job as JobId), time: '8:00 AM' };
    this.save();
  }

  save(): void {
    if (!this.persistEnabled || typeof sessionStorage === 'undefined') return;
    const data: SaveData = { sim: this.sim, meta: this.meta };
    try {
      sessionStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* Private mode and full storage should not stop the demo. */
    }
  }

  clearSave(): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
  }

  restore(data: SaveData): void {
    this.sim = data.sim;
    this.meta = data.meta;
    setActiveStudent(data.meta.student);
  }

  static readSave(): SaveData | null {
    if (typeof sessionStorage === 'undefined') return null;
    try {
      const raw = sessionStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw) as SaveData;
      if (!data?.sim?.resources || !data.meta) return null;
      data.sim.job ??= 'cafe';
      if (!Array.isArray(data.meta.days) || !data.meta.step || !Array.isArray(data.meta.days[0].bonds)) return null;
      return data;
    } catch {
      return null;
    }
  }
}

/** The scene a saved run continues in. */
export function resumeTarget(meta: SessionMeta, _sim?: SimState): string | null {
  if (!meta.started) return null;
  if (meta.day === 2 && meta.days[1].done) return SCENE.comparison;
  switch (meta.step) {
    case 'morning':
      return SCENE.dorm;
    case 'class':
    case 'quiz':
      return SCENE.classroom;
    case 'lunch':
    case 'shift':
    case 'evening':
      return SCENE.cafe;
    case 'desk':
      return SCENE.library;
    case 'slip':
      return SCENE.ending;
  }
}

export const gameStore = new GameStore();

/* ------------------------------------------------------------- the three goals */

export const GOALS = { homework: 6, quiz: 4, bonds: 2 };

export interface GoalState {
  homework: { done: number; ok: boolean };
  quiz: { score: number | null; ok: boolean };
  friend: { bonds: number; ok: boolean };
}

/**
 * Day 2: everyone at the table whose X came all the way off is a friend by the end of the day.
 * Before the table there are none yet (the X is still on everyone).
 */
export function friendsOf(run: DayRun): NpcId[] {
  if (!run.table) return [];
  // A table played before the X stages were recorded: nobody's X is known to have come off.
  if (!run.table.xOn) return [];
  const xOn = run.table.xOn;
  // A lunch with Maya that went well takes her X off too (CafeScene only bonds 'lunch' on Day 2 then).
  const lunch = run.bonds.includes('lunch');
  return NPCS.filter((id) => !xOn.includes(id) || (id === 'maya' && lunch));
}

/** "Maya, Wren": the Day 2 friends by name ('' for none). The cast's names are their ids, capitalised. */
export function friendNames(run: DayRun): string {
  return friendsOf(run)
    .map((id) => id[0].toUpperCase() + id.slice(1))
    .join(', ');
}

/** Submit all six, ace the quiz, make a friend. */
export function goalsOf(run: DayRun, day: 1 | 2 = 1): GoalState {
  const done = run.work.filter((m) => m !== 'missing').length;
  const score = run.quiz.length ? run.quiz.filter(Boolean).length : null;
  return {
    homework: { done, ok: done >= GOALS.homework },
    quiz: { score, ok: score === GOALS.quiz },
    friend:
      day === 2
        ? { bonds: friendsOf(run).length, ok: friendsOf(run).length > 0 }
        : { bonds: run.bonds.length, ok: run.bonds.length >= GOALS.bonds },
  };
}
