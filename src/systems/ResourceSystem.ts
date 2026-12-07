import { ACTIONS, BASELINE, FAILURE_SLIPS, MINIGAME_COST_CAP, MISHAPS, clampStat, minigameEnergyCap, slipEnergy, type MishapDef, type MishapId } from '../config/balanceConfig';
import type { AssignmentState, DecisionRecord, OutcomeEvent, PlayerResources, SimState } from '../types';

export interface EventDraft {
  id: string;
  actionId: string;
  time: string;
  scene: string;
  title: string;
  narrative: string;
  /** In-class learning tasks finished by this event (Day 2 class). */
  inClassTasks?: number;
  substituted?: boolean;
  decision?: DecisionRecord;
  /** If set, overwrite the clock after the action. */
  timeSet?: string;
}

const METERS = ['energy', 'wellbeing', 'freeTime', 'learning'] as const;

export function initialResources(): PlayerResources {
  return { ...BASELINE };
}

function zero(): PlayerResources {
  return { energy: 0, wellbeing: 0, freeTime: 0, learning: 0 };
}

export function applyAction(state: SimState, draft: EventDraft): { state: SimState; outcome: OutcomeEvent } | null {
  if (state.events.some((event) => event.id === draft.id)) return null;
  const action = ACTIONS[draft.actionId];
  if (!action) throw new Error(`Unknown action: ${draft.actionId}`);

  const intended: PlayerResources = {
    energy: action.energy,
    wellbeing: action.wellbeing,
    freeTime: action.freeTime,
    learning: action.learning,
  };
  const resources = zero();
  const deltas = zero();
  for (const key of METERS) {
    resources[key] = clampStat(state.resources[key] + intended[key]);
    deltas[key] = resources[key] - state.resources[key];
  }

  const requested = action.completeUpTo > 0 ? action.completeUpTo : action.complete;
  const assignmentsCompleted = Math.min(Math.max(0, requested), state.assignments.remaining);
  const remaining = state.assignments.remaining - assignmentsCompleted + action.add;
  if (remaining < 0 || state.assignments.completed + assignmentsCompleted < 0) {
    throw new Error('Assignment count became negative');
  }
  const tasks = draft.inClassTasks ?? 0;
  const byAI = action.ai ? assignmentsCompleted : 0;
  const assignments: AssignmentState = {
    remaining,
    completed: state.assignments.completed + assignmentsCompleted,
    learningCompleted: state.assignments.learningCompleted + tasks,
    byAI: (state.assignments.byAI ?? 0) + byAI,
  };

  const outcome: OutcomeEvent = {
    id: draft.id,
    actionId: draft.actionId,
    time: draft.time,
    scene: draft.scene,
    title: draft.title,
    narrative: draft.narrative,
    deltas,
    intended,
    assignmentsCompleted,
    assignmentsAdded: action.add,
    learningCompleted: tasks,
    byAI,
    substituted: Boolean(draft.substituted),
    capped: METERS.some((key) => deltas[key] !== intended[key]),
  };

  return {
    outcome,
    state: {
      ...state,
      resources,
      assignments,
      events: [...state.events, outcome],
      decisions: draft.decision ? [...state.decisions, draft.decision] : state.decisions,
      time: draft.timeSet ?? draft.time,
    },
  };
}

export interface MishapDraft {
  minigame: string;
  title: string;
  scene: string;
  mishap: MishapId;
  /** Day 1 charges energy on the mini-game's failure curve, capped at half of Monday's energy. */
  day1?: boolean;
}

/** What one slip asks for before caps: Day 1 energy on the failure curve, Day 2 the flat gentle cost. */
export function mishapCost(draft: MishapDraft, earlier: string[]): { energy: number; wellbeing: number } {
  const def: MishapDef = MISHAPS[draft.mishap];
  if (!draft.day1 || def.scripted) return { energy: def.energy, wellbeing: def.wellbeing };
  const n = earlier.filter((id) => !(MISHAPS[id as MishapId] as MishapDef | undefined)?.scripted).length + 1;
  const energy = FAILURE_SLIPS[draft.minigame] ? slipEnergy(draft.minigame, n) : def.energy;
  return { energy, wellbeing: def.wellbeing };
}

/** "Wrong order ×2 · Yelled at by a customer" */
export function mishapSummary(mishaps: string[]): string {
  const counts = new Map<string, number>();
  for (const id of mishaps) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts]
    .map(([id, n]) => {
      const label = MISHAPS[id as MishapId]?.label ?? id;
      return n > 1 ? `${label} ×${n}` : label;
    })
    .join(' · ');
}

/**
 * Adds one mini-game slip-up. All slip-ups from the same mini-game share one
 * event (`mg-<minigame>`). Energy is capped per mini-game by minigameEnergyCap
 * (Day 1: half of Monday's starting energy; Day 2: MINIGAME_COST_CAP), wellbeing
 * by MINIGAME_COST_CAP.
 */
export function applyMishap(
  state: SimState,
  draft: MishapDraft,
): { state: SimState; applied: Pick<PlayerResources, 'energy' | 'wellbeing'> } {
  const id = `mg-${draft.minigame}`;
  const existing = state.events.find((event) => event.id === id);
  const cost = mishapCost(draft, existing?.mishaps ?? []);
  const before = existing?.intended ?? zero();
  const intended: PlayerResources = {
    energy: Math.max(-minigameEnergyCap(Boolean(draft.day1), draft.minigame), before.energy + cost.energy),
    wellbeing: Math.max(-MINIGAME_COST_CAP.wellbeing, before.wellbeing + cost.wellbeing),
    freeTime: 0,
    learning: 0,
  };
  const resources: PlayerResources = {
    ...state.resources,
    energy: clampStat(state.resources.energy + intended.energy - before.energy),
    wellbeing: clampStat(state.resources.wellbeing + intended.wellbeing - before.wellbeing),
  };
  const applied = {
    energy: resources.energy - state.resources.energy,
    wellbeing: resources.wellbeing - state.resources.wellbeing,
  };
  const prior = existing?.deltas ?? zero();
  const deltas: PlayerResources = {
    energy: prior.energy + applied.energy,
    wellbeing: prior.wellbeing + applied.wellbeing,
    freeTime: 0,
    learning: 0,
  };
  const mishaps = [...(existing?.mishaps ?? []), draft.mishap];
  const event: OutcomeEvent = {
    id,
    actionId: 'minigame',
    time: existing?.time ?? state.time,
    scene: draft.scene,
    title: draft.title,
    narrative: mishapSummary(mishaps),
    deltas,
    intended,
    assignmentsCompleted: 0,
    assignmentsAdded: 0,
    learningCompleted: 0,
    byAI: 0,
    substituted: false,
    capped: deltas.energy !== intended.energy || deltas.wellbeing !== intended.wellbeing,
    minigame: draft.minigame,
    mishaps,
  };
  const events = existing ? state.events.map((e) => (e.id === id ? event : e)) : [...state.events, event];
  return { state: { ...state, resources, events }, applied };
}

/**
 * Replays a recorded slip-up event into the calmer Day 2: the same slips, at
 * their gentle cost (MISHAPS) under the Day 2 cap. She slept; the same fumble
 * doesn't take half her day.
 */
export function gentleCost(mishaps: string[]): Pick<PlayerResources, 'energy' | 'wellbeing'> {
  let energy = 0;
  let wellbeing = 0;
  for (const id of mishaps) {
    const def = MISHAPS[id as MishapId] as MishapDef | undefined;
    if (!def) continue;
    energy = Math.max(-MINIGAME_COST_CAP.energy, energy + def.energy);
    wellbeing = Math.max(-MINIGAME_COST_CAP.wellbeing, wellbeing + def.wellbeing);
  }
  return { energy, wellbeing };
}

export function repeatMishaps(state: SimState, source: OutcomeEvent, time: string): { state: SimState; outcome: OutcomeEvent } {
  const gentle = source.mishaps ? gentleCost(source.mishaps) : { energy: source.intended.energy, wellbeing: source.intended.wellbeing };
  const resources: PlayerResources = {
    ...state.resources,
    energy: clampStat(state.resources.energy + gentle.energy),
    wellbeing: clampStat(state.resources.wellbeing + gentle.wellbeing),
  };
  const deltas: PlayerResources = {
    energy: resources.energy - state.resources.energy,
    wellbeing: resources.wellbeing - state.resources.wellbeing,
    freeTime: 0,
    learning: 0,
  };
  const outcome: OutcomeEvent = {
    ...source,
    time,
    intended: { ...zero(), ...gentle },
    deltas,
    mishaps: [...(source.mishaps ?? [])],
    capped: deltas.energy !== gentle.energy || deltas.wellbeing !== gentle.wellbeing,
  };
  return { outcome, state: { ...state, resources, events: [...state.events, outcome] } };
}

export function formatSigned(value: number): string {
  if (value > 0) return `+${value}`;
  return `${value}`;
}

/** Delta labels for several events at once, with meter changes summed. */
export function combinedParts(events: OutcomeEvent[]): string[] {
  if (events.length === 0) return [];
  const sum = (key: keyof PlayerResources) => events.reduce((total, e) => total + (e.deltas[key] ?? 0), 0);
  return deltaParts({
    ...events[0],
    deltas: { energy: sum('energy'), wellbeing: sum('wellbeing'), freeTime: sum('freeTime'), learning: sum('learning') },
    assignmentsCompleted: events.reduce((total, e) => total + e.assignmentsCompleted, 0),
    assignmentsAdded: events.reduce((total, e) => total + e.assignmentsAdded, 0),
    learningCompleted: events.reduce((total, e) => total + e.learningCompleted, 0),
    byAI: events.reduce((total, e) => total + (e.byAI ?? 0), 0),
    capped: events.some((e) => e.capped),
  });
}

export function deltaParts(outcome: OutcomeEvent): string[] {
  const parts: string[] = [];
  if (outcome.deltas.energy !== 0) parts.push(`${formatSigned(outcome.deltas.energy)} Energy`);
  if (outcome.deltas.wellbeing !== 0) parts.push(`${formatSigned(outcome.deltas.wellbeing)} Wellbeing`);
  if (outcome.deltas.freeTime !== 0) parts.push(`${formatSigned(outcome.deltas.freeTime)} Free Time`);
  if (outcome.deltas.learning) parts.push(`${formatSigned(outcome.deltas.learning)} Learning`);
  const byAI = outcome.byAI ?? 0;
  const byYou = outcome.assignmentsCompleted - byAI;
  if (byYou > 0) parts.push(byYou === 1 ? '1 assignment finished' : `${byYou} assignments finished`);
  if (byAI > 0) parts.push(byAI === 1 ? '1 turned in by AI' : `${byAI} turned in by AI`);
  if (outcome.assignmentsAdded > 0) {
    parts.push(outcome.assignmentsAdded === 1 ? '+1 assignment' : `+${outcome.assignmentsAdded} assignments`);
  }
  if (outcome.learningCompleted > 0) {
    parts.push(`${outcome.learningCompleted} practice sets done in class`);
  }
  if (outcome.capped) parts.push('A meter is at its limit');
  return parts;
}
