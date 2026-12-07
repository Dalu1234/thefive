import type { PlayerResources } from '../types';

/**
 * Editable balance for Student Life: One More Assignment.
 *
 * Change these numbers after survey analysis. Every resource change in the
 * game reads from this file. Do not copy values into scene code.
 *
 * These are illustrative game values, not psychological measurements.
 *
 * Shared obligations (identical in both academic systems):
 * - class: the lecture itself
 * - work: the part-time job shift (the player picks the job; the cost is the same for every job)
 *
 * Learning is how well Elaine understands this week's Math 141 material.
 * Doing practice yourself raises it. Handing the work to AI to beat a
 * deadline lowers it: the work is turned in but not understood.
 *
 * Day 2 (the redesigned course) is played, not simulated:
 * 1. Same baseline meters, same job, same breakfast choice.
 * 2. Slip-ups from the shared parts of Day 1 (alarm, breakfast, lecture,
 *    job shift) repeat at the same cost.
 * 3. Class runs the practice in the room with the professor ("class-practice").
 *    Nothing is assigned to take home.
 * 4. The trade-off: practice now happens at a fixed time, so a shift that
 *    lands on discussion section costs free time or a favor.
 * 5. The friend meal happens; the evening is the visitor's to spend.
 * 6. No other bonus is applied.
 */

/**
 * Survey results from UMD students who work.
 *
 * Source: "Student Employment, AI Use & Course Structure" (12 responses).
 * Averages use the midpoint of each answer range, among the 11 students who
 * said they currently work. "Less than 5" counts as 2.5 hours and "More than
 * 20" as 22.5. Those means were 16.4 job hours and 10.8 coursework hours,
 * rounded here to whole hours. respondents stays 0 so the game does not
 * show how many people were surveyed.
 */
export const SURVEY = {
  workHoursPerWeek: 16,
  homeworkHoursPerWeek: 11,
  respondents: 0,
  final: true,
};

/**
 * The weekly hours the base costs below were tuned for. Shift costs scale with
 * SURVEY.workHoursPerWeek / work, and homework costs (study blocks, late-night
 * study, review) scale with SURVEY.homeworkHoursPerWeek / homework, so the bars
 * drain faster when students report more hours.
 */
export const SURVEY_REFERENCE = { workHoursPerWeek: 15, homeworkHoursPerWeek: 15 };

const HOMEWORK_ACTIONS = ['study-break', 'study-cafe', 'late-study', 'review'];

/** Kept between half and double speed so a typo cannot break the demo. */
export function surveyScale(hours: number, reference: number): number {
  if (!Number.isFinite(hours) || hours <= 0) return 1;
  return Math.min(2, Math.max(0.5, hours / reference));
}

export const BASELINE: PlayerResources = {
  energy: 75,
  wellbeing: 75,
  freeTime: 100,
  learning: 40,
};

/**
 * Survey findings shown on the comparison screen, phrased as ratios so the
 * game does not show how many people answered. Edit freely.
 */
export const SURVEY_FACTS = [
  '5 in 6 said in-class assignment time would cut their need for AI.',
  '4 in 5 who work said their job often leaves too little time for coursework.',
  '2 in 3 said they would use AI less if they had more time.',
];

export const STARTING_ASSIGNMENTS = 3;

/** Coursework completed during class in the redesigned day. */
export const IN_CLASS_LEARNING = 4;

export interface ActionDef {
  id: string;
  label: string;
  energy: number;
  wellbeing: number;
  freeTime: number;
  /** Change to understanding. Not scaled by survey hours. */
  learning: number;
  /** Assignments finished by this action were done by AI. */
  ai?: boolean;
  /** Complete exactly this many, limited by what remains. */
  complete: number;
  /** Complete up to this many, limited by what remains. */
  completeUpTo: number;
  /** Add this many take-home assignments. */
  add: number;
}

/** Costs at the reference hours. The game reads ACTIONS, which applies the survey scaling. */
export const BASE_ACTIONS: Record<string, ActionDef> = {
  eat: {
    id: 'eat',
    label: 'Eat breakfast',
    energy: 10,
    wellbeing: 5,
    freeTime: -10,
    learning: 0,
    complete: 0,
    completeUpTo: 0,
    add: 0,
  },
  rush: {
    id: 'rush',
    label: 'Rush to class',
    // A granola bar on the way out: a little fuel, better than nothing (nothing is 0).
    energy: 3,
    wellbeing: -5,
    freeTime: 0,
    learning: 0,
    complete: 0,
    completeUpTo: 0,
    add: 0,
  },
  class: {
    id: 'class',
    label: 'Attend class',
    energy: -10,
    wellbeing: 0,
    freeTime: 0,
    learning: 10,
    complete: 0,
    completeUpTo: 0,
    add: 0,
  },
  'study-break': {
    id: 'study-break',
    label: 'Study during your break',
    energy: -15,
    wellbeing: -10,
    freeTime: -20,
    learning: 8,
    complete: 1,
    completeUpTo: 0,
    add: 0,
  },
  relax: {
    id: 'relax',
    label: 'Take a break',
    energy: 5,
    wellbeing: 15,
    freeTime: -20,
    learning: 0,
    complete: 0,
    completeUpTo: 0,
    add: 0,
  },
  work: {
    id: 'work',
    label: 'Job shift',
    energy: -15,
    wellbeing: -5,
    freeTime: 0,
    learning: 0,
    complete: 0,
    completeUpTo: 0,
    add: 0,
  },
  friend: {
    id: 'friend',
    label: 'Eat with your friend',
    energy: 10,
    wellbeing: 20,
    freeTime: -20,
    learning: 0,
    complete: 0,
    completeUpTo: 0,
    add: 0,
  },
  'study-cafe': {
    id: 'study-cafe',
    label: 'Study instead',
    energy: -15,
    wellbeing: -10,
    freeTime: -20,
    learning: 8,
    complete: 1,
    completeUpTo: 0,
    add: 0,
  },
  'late-study': {
    id: 'late-study',
    label: 'Pull an all-nighter',
    energy: -30,
    wellbeing: -20,
    freeTime: -25,
    learning: 6,
    complete: 0,
    completeUpTo: 4,
    add: 0,
  },
  sleep: {
    id: 'sleep',
    label: 'Go home and sleep',
    energy: 15,
    wellbeing: 10,
    freeTime: 0,
    learning: 0,
    complete: 0,
    completeUpTo: 0,
    add: 0,
  },
  review: {
    id: 'review',
    label: "Review tomorrow's coursework",
    energy: -10,
    wellbeing: -5,
    freeTime: -10,
    learning: 5,
    complete: 0,
    completeUpTo: 0,
    add: 0,
  },
  'ai-submit': {
    id: 'ai-submit',
    label: "Have AI finish it",
    energy: -5,
    wellbeing: -10,
    freeTime: -5,
    learning: -15,
    ai: true,
    complete: 0,
    completeUpTo: 4,
    add: 0,
  },
  'sleep-zero': {
    id: 'sleep-zero',
    label: "Sleep and take the zero",
    energy: 15,
    wellbeing: -5,
    freeTime: 0,
    learning: 0,
    complete: 0,
    completeUpTo: 0,
    add: 0,
  },
  'class-practice': {
    id: 'class-practice',
    label: "Practice in class",
    energy: -10,
    wellbeing: 0,
    freeTime: 0,
    learning: 30,
    complete: 0,
    completeUpTo: 0,
    add: 0,
  },
  recap: {
    id: 'recap',
    label: "Watch the recorded recap",
    energy: -5,
    wellbeing: 0,
    freeTime: -15,
    learning: 5,
    complete: 0,
    completeUpTo: 0,
    add: 0,
  },
  swap: {
    id: 'swap',
    label: "Ask to swap shifts",
    energy: 0,
    wellbeing: -5,
    freeTime: 0,
    learning: 5,
    complete: 0,
    completeUpTo: 0,
    add: 0,
  },
  explore: {
    id: 'explore',
    label: "Explore today's topic with AI",
    energy: -5,
    wellbeing: 5,
    freeTime: -10,
    learning: 10,
    complete: 0,
    completeUpTo: 0,
    add: 0,
  },
  'extra-set': {
    id: 'extra-set',
    label: 'New problem set',
    energy: 0,
    wellbeing: 0,
    freeTime: 0,
    learning: 0,
    complete: 0,
    completeUpTo: 0,
    add: 1,
  },
};

export function scaleActions(
  base: Record<string, ActionDef>,
  survey: { workHoursPerWeek: number; homeworkHoursPerWeek: number },
): Record<string, ActionDef> {
  const work = surveyScale(survey.workHoursPerWeek, SURVEY_REFERENCE.workHoursPerWeek);
  const homework = surveyScale(survey.homeworkHoursPerWeek, SURVEY_REFERENCE.homeworkHoursPerWeek);
  const scaled: Record<string, ActionDef> = {};
  for (const [id, action] of Object.entries(base)) {
    const k = id === 'work' ? work : HOMEWORK_ACTIONS.includes(id) ? homework : 1;
    scaled[id] = {
      ...action,
      energy: Math.round(action.energy * k),
      wellbeing: Math.round(action.wellbeing * k),
      freeTime: Math.round(action.freeTime * k),
      learning: action.learning,
    };
  }
  return scaled;
}

export const ACTIONS: Record<string, ActionDef> = scaleActions(BASE_ACTIONS, SURVEY);

/**
 * What a mistake inside a mini-game costs. Rest mini-games (break, lunch with a
 * friend, review, sleep) have no mishaps: rest is not graded.
 *
 * `energy` and `wellbeing` are the gentle costs: Day 2 (and the simulated replay)
 * charges exactly these, capped by MINIGAME_COST_CAP. On Day 1 the energy side of
 * a slip follows the mini-game's failure curve instead (see slipEnergy), so a
 * total failure costs half of Monday's energy.
 *
 * `scripted` marks the job's hard moment (the grump, the fire drill...). It
 * happens to everyone, so it is charged at its flat cost on both days and does
 * not count toward the failure curve.
 */
export interface MishapDef {
  label: string;
  energy: number;
  wellbeing: number;
  scripted?: boolean;
}

export const MISHAPS = {
  'swat-miss': { label: 'Flailed at the alarm', energy: -1, wellbeing: 0 },
  'sad-egg': { label: 'Sad egg', energy: -1, wellbeing: -2 },
  'weak-coffee': { label: 'Weak coffee', energy: -2, wellbeing: 0 },
  'spilled-coffee': { label: 'Coffee on your shirt', energy: -1, wellbeing: -2 },
  'missed-bus': { label: 'Sprinted for the bus', energy: -4, wellbeing: -2 },
  'panic-grab': { label: 'Grabbed it in a panic', energy: -1, wellbeing: -1 },
  'wrong-note': { label: 'Wrote down filler', energy: -2, wellbeing: 0 },
  'missed-idea': { label: 'Missed a key idea', energy: -1, wellbeing: -1 },
  'wrong-answer': { label: 'Wrong answer', energy: -1, wellbeing: -1 },
  'nodded-off': { label: 'Nodded off', energy: -1, wellbeing: 0 },
  'wrong-order': { label: 'Wrong order', energy: -1, wellbeing: -2 },
  'slow-service': { label: 'Kept someone waiting', energy: -1, wellbeing: -1 },
  'yelled-at': { label: 'Yelled at by a customer', energy: 0, wellbeing: -3, scripted: true },
  'bad-sample': { label: 'Ruined a sample', energy: -1, wellbeing: -2 },
  'rerun-request': { label: 'Asked to rerun everything', energy: 0, wellbeing: -3, scripted: true },
  'dropped-dish': { label: 'Dropped a dish', energy: -1, wellbeing: -1 },
  'wrong-rack': { label: 'Racked a dish wrong', energy: -1, wellbeing: 0 },
  'strained-back': { label: 'Lifted with your back', energy: -2, wellbeing: 0 },
  'dinner-rush': { label: 'Hit by the dinner rush', energy: -2, wellbeing: -1, scripted: true },
  'missed-task': { label: 'Missed a desk task', energy: -1, wellbeing: -1 },
  'fire-drill': { label: 'Fire drill chaos', energy: -1, wellbeing: -2, scripted: true },
  'confused-tutee': { label: 'Gave a confusing hint', energy: -1, wellbeing: -1 },
  'gave-answer': { label: 'Just gave the answer away', energy: -1, wellbeing: 0 },
  'landed-wrong': { label: 'Said the wrong thing to Maya', energy: -3, wellbeing: -5 },
  'zoned-out': { label: 'Zoned out mid-conversation', energy: -2, wellbeing: -3 },
  'own-homework': { label: 'Remembered your own unfinished homework', energy: 0, wellbeing: -3, scripted: true },
} satisfies Record<string, MishapDef>;

export type MishapId = keyof typeof MISHAPS;

/** Day 2 (the calmer replay): the most a single mini-game can cost. */
export const MINIGAME_COST_CAP = { energy: 8, wellbeing: 10 };

/**
 * Day 1: the most a single mini-game can cost in energy, a share of Monday's
 * starting energy (STRAIN.minigameCapShare of STRAIN.start, so 30 of 60). Two
 * utterly failed mini-games are a breakdown on their own; on an otherwise
 * careful day (which ends near 9) one is enough.
 */
export function minigameEnergyCap(day1: boolean, minigame?: string): number {
  if (!day1) return MINIGAME_COST_CAP.energy;
  const full = Math.round(STRAIN.start * STRAIN.minigameCapShare);
  return Math.min(full, (minigame && SMALL_CAP[minigame]) || full);
}

/**
 * Mini-games that stay under the full cap. Breakfast is the healthy choice
 * (+10 energy) with only two judgments in it; at the full cap one sloppy
 * breakfast would cost more than rushing out, so it tops out lower.
 */
export const SMALL_CAP: Record<string, number> = { 'breakfast-eat': 12 };

/**
 * Day 1 failure curve: how many (unscripted) slips in each mini-game count as
 * utterly failing it: missing nearly everything, or mashing. The energy taken
 * after n slips is cap × (n / N)², so the first slip is nearly free and they
 * snowball: a clean run costs 0–3, an average one 5–10, a total failure the cap.
 * N comes from each game's realistic worst run (see src/minigames).
 */
export const FAILURE_SLIPS: Record<string, number> = {
  // Misses are unbounded (mashing). 0–1 is three stars, 2–4 two stars.
  alarm: 10,
  // Two judgments: the egg flip and the pour (capped lower, see SMALL_CAP).
  'breakfast-eat': 2,
  // Time runs out (the bus) plus each item still not found (grabbed in a panic).
  'breakfast-rush': 5,
  // About 20 key ideas fly past in 24 s; doing nothing misses all of them.
  lecture: 12,
  // Jobs are set a little looser: their mechanics keep getting harder, so an
  // average shift has more slips than an average lecture.
  // Seven-plus customers; wrong orders are unbounded, one wait per customer.
  'cafe-work': 10,
  // Eight samples; each overfill ruins one.
  'lab-work': 7,
  // Eighteen dishes; drops, wrong racks, strained lifts.
  'dish-work': 12,
  // Fourteen desk tasks; each can be missed.
  'desk-work': 12,
  // Six problems; each can go wrong once.
  'tutor-work': 6,
};

/**
 * Day 1 energy for the nth unscripted slip in a mini-game (n from 1), as a
 * negative number. The running total after n slips is round(cap × (n/N)²).
 */
export function slipEnergy(minigame: string, n: number): number {
  const N = FAILURE_SLIPS[minigame];
  if (!N || n < 1) return 0;
  const cap = minigameEnergyCap(true, minigame);
  const total = (k: number) => Math.round(cap * Math.min(1, k / N) ** 2);
  return -(total(n) - total(n - 1));
}

/**
 * Mini-games whose slip-ups repeat on Day 2 in the simulated replay (ReplaySystem),
 * because that part of the day is unchanged. The played Day 2 has no lecture; its
 * class is the round table.
 */
export const SHARED_MINIGAMES = [
  'alarm',
  'breakfast-eat',
  'breakfast-rush',
  'lecture',
  'cafe-work',
  'lab-work',
  'dish-work',
  'desk-work',
  'tutor-work',
];

export function clampStat(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function energyBand(energy: number): 'low' | 'moderate' | 'high' {
  if (energy > 60) return 'high';
  if (energy > 30) return 'moderate';
  return 'low';
}

export function moodFor(energy: number): 'ok' | 'tired' | 'spent' {
  if (energy > 60) return 'ok';
  if (energy > 30) return 'tired';
  return 'spent';
}

export function moveSpeed(energy: number): number {
  if (energy > 60) return 120;
  if (energy > 30) return 96;
  if (energy > 15) return 70;
  return 52;
}

/**
 * Day 1 strain. Monday is meant to be hard, not survivable by default:
 * four hours of sleep, and every game minute costs energy. At zero the student
 * breaks down and the day is over. What gives energy back is food and Maya.
 * Tuned (see the Monday strain tests) so a near-perfect day (real breakfast,
 * clean notes, lunch with Maya, every problem by hand) ends near 10 and a
 * normal careful one, with a handful of slip-ups and every phone notification, ends around 5–8 (stress in the 90s). Skipping
 * lunch costs about 16 against eating with Maya and leaves you near empty at
 * the desk, where only cutting corners gets you to bed. A careless day
 * (granola bar, sloppy notes, no lunch) breaks down when the shift ends.
 */
export const STRAIN = {
  /** Energy on Monday morning. */
  start: 60,
  /**
   * Energy per game minute while the day runs (8 AM to midnight is about 27).
   * Was 0.04; lowered when the phone started taking its share (about 11 across
   * Monday, see src/data/notifications.ts), so the day costs what it did.
   */
  perMinute: 0.028,
  /** Taking notes in the Day 1 lecture: paying attention costs, before any slip-ups. */
  lecture: 5,
  /** Each homework problem solved by hand. */
  handProblem: 1.5,
  /** Lunch with Maya. */
  mayaLunch: 10,
  /** A sandwich eaten alone, after snapping at Maya. */
  soloLunch: 5,
  /** Leaving the café at 2:00 without eating. */
  skippedLunch: 3,
  /** Working the shift on an empty stomach (charged when it ends). */
  hungryShift: 3,
  /** Walking into the shift late (wellbeing, once). */
  lateShiftWellbeing: 8,
  /** Day 1: one mini-game can cost at most this share of the starting energy. */
  minigameCapShare: 0.5,
};

/**
 * Wellbeing (the hearts). No meter on screen; it shows in how people treat you,
 * how clearly you can answer them, and what is on your phone at the end.
 */
export const WELLBEING = {
  /** Below this: Maya gets guarded, replies start to scramble, a one-time warning. */
  low: 50,
  /** Below this: Maya's coldest lines. */
  bad: 30,
  /** Saying the thing that lands badly with Maya. */
  snap: 8,
  /** A moment with Maya. */
  bond: 5,
  /** Each Day 1 problem handed to AI: it's in, and it isn't yours. */
  aiProblem: 2,
  /** Most a low mood alone can blur kind and harsh replies (energy adds on top). */
  maxBlur: 0.5,
};

/**
 * Stress: one number, 0–100%, read off energy and the hearts. It is never stored
 * and never shown as a bar: it slams onto the screen when it jumps, then goes.
 * It goes down only when energy or hearts come back (food, Maya, sleep).
 *
 *   stress = 100 × (1 − energy / energyRef)            the body
 *          + heartsMax × (heartsOk − hearts) / heartsOk  the mood, only below heartsOk
 *
 * floored to a whole percent, capped at 100. Energy 0 is always 100%. At 100%
 * Monday breaks down; with low hearts that comes a few points of energy early
 * (hearts 50: at 7 energy; hearts 30: at 13). Monday morning (60 energy, 75 hearts) is 25%.
 */
export const STRESS = {
  /** Energy at or above this adds nothing. Monday's 60 is 25%. */
  energyRef: 80,
  /** Hearts at or above this add nothing (a fresh day's 75). */
  heartsOk: 75,
  /** What empty hearts add on top of the body, in points. */
  heartsMax: 28,
  /** Where the readout changes shape: small in a corner, then off-centre, then the whole screen. */
  strained: 50,
  overload: 80,
  /** A rise of at least this much at once is shown. The clock's slow drain is folded in silently. */
  jump: 2,
  /** A fall of at least this much (food, Maya) is shown, small. */
  drop: 4,
};

export function stressOf(energy: number, wellbeing: number): number {
  if (energy <= 0) return 100;
  const body = 100 * (1 - Math.min(STRESS.energyRef, energy) / STRESS.energyRef);
  const mood = (STRESS.heartsMax * Math.max(0, STRESS.heartsOk - Math.max(0, wellbeing))) / STRESS.heartsOk;
  return Math.min(100, Math.floor(body + mood));
}

export type StressTier = 'calm' | 'strained' | 'overload';

export function stressTier(stress: number): StressTier {
  if (stress >= STRESS.overload) return 'overload';
  if (stress >= STRESS.strained) return 'strained';
  return 'calm';
}

/**
 * Which look a rise gets. The level sets the ceiling; the size of the jump decides
 * whether it reaches it, so a +1% at 90% is not a full-screen event every time.
 * Crossing into a tier always gets that tier's look.
 */
export function stressLook(from: number, to: number): StressTier {
  const tier = stressTier(to);
  const jump = to - from;
  if (tier === 'overload' && from < STRESS.overload) return 'overload';
  if (tier === 'overload') return jump >= 6 ? 'overload' : jump >= 3 ? 'strained' : 'calm';
  if (tier === 'strained' && from < STRESS.strained) return 'strained';
  if (tier === 'strained') return jump >= 3 ? 'strained' : 'calm';
  return 'calm';
}

/**
 * The energy that reads as this much stress on healthy hearts. The world's
 * tiredness (faster clock, closing edges, draining colour, the heartbeat) runs
 * on this, so low hearts are felt the same way an empty tank is.
 */
export function feltEnergy(stress: number): number {
  return Math.max(0, Math.round(STRESS.energyRef * (1 - Math.min(100, stress) / 100)));
}

/** One word for the journal. */
export function stressWord(stress: number): string {
  if (stress >= 100) return 'breaking';
  if (stress >= STRESS.overload) return 'overloaded';
  if (stress >= STRESS.strained) return 'strained';
  if (stress >= 25) return 'wound up';
  return 'level';
}

/** One word for the hearts, for the journal and the slip. Never a verdict. */
export function wellbeingWord(wellbeing: number): string {
  if (wellbeing >= 65) return 'okay';
  if (wellbeing >= WELLBEING.low) return 'frayed';
  if (wellbeing >= WELLBEING.bad) return 'raw';
  return 'numb';
}

/** Milliseconds of real time per game minute while the player roams. Lower energy, faster clock. */
export function clockTickMs(energy: number, day1: boolean): number {
  const base = day1 ? 400 : 500;
  const factor = energy > 60 ? 1 : energy > 30 ? 0.75 : energy > 15 ? 0.55 : 0.4;
  return Math.round(base * factor);
}

/** Chance that a press doesn't land: the hand slips, the tap misses. */
export function fumbleChance(energy: number): number {
  if (energy > 30) return 0;
  if (energy > 15) return 0.22;
  return 0.4;
}

/**
 * How much kind and harsh replies blur together, 0 (clear) to 1 (can't tell them apart).
 * Exhaustion and a low mood each scramble on their own; together they compound
 * (1 − (1 − tired)(1 − low)), so either alone can't max it out but both nearly do.
 */
export function blurFor(energy: number, wellbeing: number = BASELINE.wellbeing): number {
  const tired = energy > 40 ? 0 : Math.min(1, (40 - energy) / 32);
  const low = wellbeing >= WELLBEING.low ? 0 : (WELLBEING.maxBlur * (WELLBEING.low - Math.max(0, wellbeing))) / WELLBEING.low;
  return Math.min(1, 1 - (1 - tired) * (1 - low));
}

export function animFrameRate(energy: number): number {
  if (energy > 60) return 8;
  if (energy > 30) return 5;
  return 3;
}
