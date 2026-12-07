import type { TableStats } from './systems/table';
export interface PlayerResources {
  energy: number;
  wellbeing: number;
  freeTime: number;
  /** How well Elaine actually understands this week's material. */
  learning: number;
}

export interface AssignmentState {
  remaining: number;
  completed: number;
  learningCompleted: number;
  /** Assignments turned in with AI doing the work. */
  byAI: number;
}

export type AcademicSystem = 'traditional' | 'redesigned';

export type EnergyBand = 'low' | 'moderate' | 'high';

export interface DecisionRecord {
  decisionId: string;
  choiceId: string;
  label: string;
  actionId: string;
  time: string;
  scene: string;
  substitutedFrom?: string;
}

export interface OutcomeEvent {
  id: string;
  actionId: string;
  time: string;
  scene: string;
  title: string;
  narrative: string;
  deltas: PlayerResources;
  intended: PlayerResources;
  assignmentsCompleted: number;
  assignmentsAdded: number;
  learningCompleted: number;
  byAI: number;
  substituted: boolean;
  capped: boolean;
  /** Set on slip-up events from a mini-game; lists each mishap in order. */
  minigame?: string;
  mishaps?: string[];
}

export interface ScenarioResult {
  academicSystem: AcademicSystem;
  job: string;
  resources: PlayerResources;
  assignments: AssignmentState;
  decisions: DecisionRecord[];
  events: OutcomeEvent[];
  endingText: string;
  energyBand: EnergyBand;
  time: string;
}

export interface SimState {
  resources: PlayerResources;
  assignments: AssignmentState;
  decisions: DecisionRecord[];
  events: OutcomeEvent[];
  academicSystem: AcademicSystem;
  /** JobId from data/jobs.ts. */
  job: string;
  time: string;
}

/** How one homework or practice problem ended. */
export type Mark = 'hand' | 'ai' | 'missing';

/** Where the visitor is in a day. */
export type Step = 'morning' | 'class' | 'lunch' | 'shift' | 'desk' | 'evening' | 'quiz' | 'slip';

/** Moments spent with Maya. Two make a friend. */
export type Bond = 'seat' | 'lunch' | 'call' | 'evening';

/** Everything the end-of-day slip and the comparison read. */
export interface DayRun {
  /** Day 1: homework at the desk. Day 2: practice in class (always 'hand'). */
  work: Mark[];
  /** Problems answered wrong at least once while practicing. */
  stumbles: number;
  /** AI solutions the visitor let play out to the end (watched the worked answer). */
  aiWatched: number;
  quiz: boolean[];
  bedtime: string;
  maya: 'called' | 'later' | null;
  /** Moments with Maya this day. */
  bonds: Bond[];
  /** Day 2: how the round table went. */
  table?: TableStats;
  /** Moments where you were harsh to Maya. */
  hurt?: Bond[];
  /** Walked into class after 10:00 and missed the worked example. */
  late: boolean;
  /** Woke up at (after any snoozing). */
  woke: string;
  /** Day 1: left lunch without eating. The shift costs more. */
  hungry?: boolean;
  /** Day 1: ate lunch (with Maya or alone). Survives a reload mid-lunch. */
  fed?: boolean;
  /** Day 1: energy warnings already shown (30, 15, 5). */
  energyWarned?: number[];
  /** Day 1: walked into the shift late. */
  lateShift?: boolean;
  /** Wellbeing when the day ended (the slip reads it; the sim resets for Day 2). */
  wellbeing?: number;
  /** The one-time "wellbeing low" warning has been shown. */
  lowWarned?: boolean;
  /** Phone notifications already delivered today (ids from src/data/notifications.ts). */
  notified?: string[];
  done: boolean;
}

export interface SessionMeta {
  started: boolean;
  objective: string;
  scene: string;
  hintShown: boolean;
  day: 1 | 2;
  step: Step;
  /** Seeds the puzzle sets: new problems each run, stable across a reload. */
  seed: number;
  days: [DayRun, DayRun];
  /** The next hard deadline the HUD counts down to. */
  next?: { label: string; at: number } | null;
  /** Last clock the Day 1 strain charged up to, in minutes. */
  strainAt?: number;
  /** Fractional energy the strain owes but has not charged yet. */
  strainCarry?: number;
  /** Times Monday ended in a breakdown. */
  breakdowns?: number;
  /** Which playable student this run is (data/characters.ts). Missing in older saves: Elaine. */
  student?: string;
}

export interface SaveData {
  sim: SimState;
  meta: SessionMeta;
}

export interface Day1Choices {
  breakfast: 'eat' | 'rush';
  break: 'study' | 'relax';
  cafe: 'friend' | 'study';
  evening: 'allnighter' | 'ai' | 'zero' | 'review' | 'sleep';
}

/** The two choices a visitor makes on the redesigned day. */
export interface Day2Choices {
  conflict: 'recap' | 'swap';
  night: 'explore' | 'sleep';
}
