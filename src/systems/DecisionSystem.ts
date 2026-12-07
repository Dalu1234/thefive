import { ACTIONS, BASELINE, STARTING_ASSIGNMENTS } from '../config/balanceConfig';
import { CONSEQUENCES, deadlineNarrative } from '../data/dialogue';
import { jobOf, type JobId } from '../data/jobs';
import { SCRIPTED } from '../data/schedule';
import type { AcademicSystem, DecisionRecord, OutcomeEvent, SimState } from '../types';
import { applyAction, type EventDraft } from './ResourceSystem';

export interface ChoiceOption {
  id: string;
  actionId: string;
  label: string;
  preview: string;
}

export function createSim(system: AcademicSystem = 'traditional', job: JobId = 'cafe'): SimState {
  return {
    resources: { ...BASELINE },
    assignments: {
      remaining: system === 'traditional' ? STARTING_ASSIGNMENTS : 0,
      completed: 0,
      learningCompleted: 0,
      byAI: 0,
    },
    decisions: [],
    events: [],
    academicSystem: system,
    job,
    time: '8:00 AM',
  };
}

function hasDecision(state: SimState, decisionId: string): boolean {
  return state.decisions.some((d) => d.decisionId === decisionId);
}

/** 11:45 PM on Day 1: work is still due at 11:59. */
export function eveningOptions(state: SimState): ChoiceOption[] {
  const due = state.assignments.remaining;
  if (due > 0) {
    const all = due === 1 ? 'it' : `all ${due}`;
    return [
      option('allnighter', 'late-study', `Pull an all-nighter: finish ${all}`),
      option('ai', 'ai-submit', `Have AI do ${all} in seconds`),
      option('zero', 'sleep-zero', `Sleep and take ${due === 1 ? 'the zero' : `${due} zeros`}`),
    ];
  }
  return [option('review', 'review', "Review tomorrow's coursework"), option('sleep', 'sleep', 'Go home and sleep')];
}

export function decisionOptions(decisionId: string, state: SimState): ChoiceOption[] {
  switch (decisionId) {
    case 'breakfast':
      return [option('eat', 'eat', 'Eat breakfast'), option('rush', 'rush', 'Rush to class')];
    case 'break':
      return [option('study', 'study-break', 'Study during your break: finish 1'), option('relax', 'relax', 'Take a break')];
    case 'cafe':
      return state.academicSystem === 'redesigned'
        ? [option('friend', 'friend', 'Eat with your friend')]
        : [option('friend', 'friend', 'Eat with your friend'), option('study', 'study-cafe', 'Study instead: finish 1')];
    case 'evening':
      return eveningOptions(state);
    case 'conflict':
      return [option('recap', 'recap', 'Watch the recorded recap'), option('swap', 'swap', 'Ask to swap shifts')];
    case 'night':
      return [option('explore', 'explore', "Explore today's topic with AI"), option('sleep', 'sleep', 'Go home and sleep')];
    default:
      return [];
  }
}

function option(id: string, actionId: string, label: string): ChoiceOption {
  return { id, actionId, label, preview: preview(actionId) };
}

function preview(actionId: string): string {
  const action = ACTIONS[actionId];
  const bits: string[] = [];
  const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
  if (action.learning) bits.push(`${sign(action.learning)} Learning`);
  if (action.energy) bits.push(`${sign(action.energy)} Energy`);
  if (action.wellbeing) bits.push(`${sign(action.wellbeing)} Wellbeing`);
  if (action.freeTime) bits.push(`${sign(action.freeTime)} Free Time`);
  if (!bits.length) bits.push('No meter change');
  return bits.join(' · ');
}

/** Where and when each decision happens. */
const WHERE: Record<string, { scene: string; time: string }> = {
  breakfast: { scene: 'dorm', time: '8:00 AM' },
  break: { scene: 'classroom', time: '10:00 AM' },
  cafe: { scene: 'cafe', time: '4:00 PM' },
  evening: { scene: 'library', time: '11:45 PM' },
  conflict: { scene: 'classroom', time: '10:30 AM' },
  night: { scene: 'cafe', time: '9:00 PM' },
};

const BEDTIME: Record<string, string> = {
  allnighter: '3:00 AM',
  ai: '12:10 AM',
  zero: '11:50 PM',
  review: '11:30 PM',
  sleep: '10:00 PM',
  explore: '11:00 PM',
};

function choiceNarrative(state: SimState, decisionId: string, choiceId: string, finished: number, stillDue: number): string {
  if (decisionId === 'evening') return deadlineNarrative(choiceId, finished, stillDue);
  if (decisionId === 'cafe' && choiceId === 'study') return CONSEQUENCES['cafe-study'];
  if (decisionId === 'cafe' && state.academicSystem === 'redesigned') return CONSEQUENCES['friend-free'];
  if (decisionId === 'night') return CONSEQUENCES[`night-${choiceId}`];
  return CONSEQUENCES[choiceId] ?? 'You make the choice and live with it.';
}

export function applyChoice(state: SimState, decisionId: string, choiceId: string): { state: SimState; outcome: OutcomeEvent } | null {
  if (hasDecision(state, decisionId)) return null;
  const picked = decisionOptions(decisionId, state).find((o) => o.id === choiceId);
  if (!picked) return null;
  const { scene, time } = WHERE[decisionId] ?? { scene: 'dorm', time: state.time };

  const action = ACTIONS[picked.actionId];
  const willFinish = Math.min(action.completeUpTo > 0 ? action.completeUpTo : action.complete, state.assignments.remaining);
  const stillDue = state.assignments.remaining - willFinish + action.add;
  const evening = decisionId === 'evening' || decisionId === 'night';

  const draft: EventDraft & { decision: DecisionRecord } = {
    id: `choice-${decisionId}`,
    actionId: picked.actionId,
    time,
    scene,
    title: picked.label,
    narrative: choiceNarrative(state, decisionId, choiceId, willFinish, stillDue),
    timeSet: evening ? BEDTIME[choiceId] : undefined,
    decision: { decisionId, choiceId, label: picked.label, actionId: picked.actionId, time, scene },
  };
  return applyAction(state, draft);
}

export function applyScripted(state: SimState, key: 'class' | 'extra-set' | 'work'): { state: SimState; outcome: OutcomeEvent } | null {
  const beat = SCRIPTED[key];
  const narrative = key === 'work' ? jobOf(state.job).doneLine : beat.narrative;
  return applyAction(state, { ...beat, narrative });
}

export function applyResolved(
  state: SimState,
  draft: EventDraft & { decision?: DecisionRecord },
): { state: SimState; outcome: OutcomeEvent } | null {
  return applyAction(state, draft);
}
