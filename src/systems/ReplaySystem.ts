import { IN_CLASS_LEARNING, SHARED_MINIGAMES } from '../config/balanceConfig';
import { jobOf, type JobId } from '../data/jobs';
import type { Day1Choices, Day2Choices, OutcomeEvent, ScenarioResult, SimState } from '../types';
import { applyChoice, applyResolved, applyScripted, createSim } from './DecisionSystem';
import { toResult } from './ending';
import { mishapSummary, repeatMishaps } from './ResourceSystem';

/**
 * Day 2 is the same Monday under the redesigned course. The visitor plays it.
 * These step functions are shared by the live scenes (through GameStore) and
 * by simulateDay2, which the tests use:
 *   startDay2    same job, same breakfast, same morning slip-ups
 *   day2Class    practice happens in class; lecture slip-ups repeat
 *   conflict     the trade-off choice (recap or swap)
 *   day2Shift    the same job shift, with the same slip-ups
 *   cafe         the friend meal
 *   night        the visitor's free evening
 */

type Step = { state: SimState; outcome: OutcomeEvent | null; slips: string };

export function runDay1(choices: Day1Choices, job: JobId = 'cafe'): SimState {
  let state = createSim('traditional', job);
  const steps: Array<{ kind: 'choice'; decisionId: string; choiceId: string } | { kind: 'script'; key: 'class' | 'extra-set' | 'work' }> = [
    { kind: 'choice', decisionId: 'breakfast', choiceId: choices.breakfast },
    { kind: 'script', key: 'class' },
    { kind: 'script', key: 'extra-set' },
    { kind: 'choice', decisionId: 'break', choiceId: choices.break },
    { kind: 'script', key: 'work' },
    { kind: 'choice', decisionId: 'cafe', choiceId: choices.cafe },
    { kind: 'choice', decisionId: 'evening', choiceId: choices.evening },
  ];
  for (const step of steps) {
    const next = step.kind === 'choice' ? applyChoice(state, step.decisionId, step.choiceId) : applyScripted(state, step.key);
    if (!next) throw new Error(`Day 1 step failed: ${JSON.stringify(step)}`);
    state = next.state;
  }
  return state;
}

export function simulateDay1(choices: Day1Choices, job: JobId = 'cafe'): ScenarioResult {
  return toResult(runDay1(choices, job));
}

function choiceOf(result: ScenarioResult, decisionId: string): string {
  const found = result.decisions.find((d) => d.decisionId === decisionId);
  if (!found) throw new Error(`Day 2 requires Day 1 decision: ${decisionId}`);
  return found.choiceId;
}

/** Repeats Day 1 slip-ups from the given shared mini-games. Returns a summary for narration. */
export function repeatSlips(state: SimState, day1: ScenarioResult, minigames: string[], time: string): { state: SimState; summary: string } {
  const repeated: OutcomeEvent[] = [];
  let next = state;
  for (const event of day1.events) {
    if (event.actionId !== 'minigame' || !event.minigame) continue;
    if (!minigames.includes(event.minigame) || !SHARED_MINIGAMES.includes(event.minigame)) continue;
    if (next.events.some((e) => e.id === event.id)) continue;
    const step = repeatMishaps(next, event, time);
    next = step.state;
    repeated.push(step.outcome);
  }
  return { state: next, summary: mishapSummary(repeated.flatMap((event) => event.mishaps ?? [])) };
}

export function startDay2(day1: ScenarioResult): Step {
  if (day1.academicSystem !== 'traditional') throw new Error('Day 2 follows a traditional Day 1');
  const breakfast = choiceOf(day1, 'breakfast') === 'rush' ? 'rush' : 'eat';
  const label = breakfast === 'eat' ? 'Eat breakfast' : 'Rush to class';
  const applied = applyResolved(createSim('redesigned', jobOf(day1.job).id), {
    id: 'choice-breakfast',
    actionId: breakfast,
    time: '8:00 AM',
    scene: 'dorm',
    title: label,
    narrative: breakfast === 'eat' ? 'You eat the same breakfast as before.' : 'You rush out again. That part of the morning does not change.',
    decision: { decisionId: 'breakfast', choiceId: breakfast, label, actionId: breakfast, time: '8:00 AM', scene: 'dorm' },
  });
  if (!applied) throw new Error('Day 2 breakfast failed');
  const slips = repeatSlips(applied.state, day1, ['alarm', 'breakfast-eat', 'breakfast-rush'], '8:00 AM');
  return { state: slips.state, outcome: applied.outcome, slips: slips.summary };
}

export function day2Class(state: SimState, day1: ScenarioResult): Step {
  const applied = applyResolved(state, {
    id: 'class',
    actionId: 'class-practice',
    time: '10:00 AM',
    scene: 'classroom',
    title: 'Practice in class',
    narrative: 'The problem set happens in the room, with the professor walking between desks.',
    inClassTasks: IN_CLASS_LEARNING,
  });
  if (!applied) return { state, outcome: null, slips: '' };
  const slips = repeatSlips(applied.state, day1, ['lecture'], '10:00 AM');
  return { state: slips.state, outcome: applied.outcome, slips: slips.summary };
}

export function day2Shift(state: SimState, day1: ScenarioResult): Step {
  const applied = applyScripted(state, 'work');
  if (!applied) return { state, outcome: null, slips: '' };
  const slips = repeatSlips(applied.state, day1, [jobOf(day1.job).minigame], '2:00 PM');
  return { state: slips.state, outcome: applied.outcome, slips: slips.summary };
}

export const DEFAULT_DAY2: Day2Choices = { conflict: 'recap', night: 'sleep' };

/** The whole redesigned day without the scenes. */
export function simulateDay2(day1: ScenarioResult, choices: Day2Choices = DEFAULT_DAY2): ScenarioResult {
  let state = startDay2(day1).state;
  state = day2Class(state, day1).state;
  const steps: Array<[string, string]> = [['conflict', choices.conflict]];
  for (const [id, pick] of steps) state = must(applyChoice(state, id, pick)).state;
  state = day2Shift(state, day1).state;
  state = must(applyChoice(state, 'cafe', 'friend')).state;
  state = must(applyChoice(state, 'night', choices.night)).state;
  return toResult(state);
}

function must<T>(value: T | null): T {
  if (!value) throw new Error('Day 2 step failed');
  return value;
}

export function buildComparison(day1: ScenarioResult, day2: ScenarioResult) {
  return {
    left: { label: 'Homework at 11:59 PM', result: day1 },
    right: { label: 'Practice in class', result: day2 },
  };
}

export function choicesFromResult(result: ScenarioResult): Day1Choices {
  return {
    breakfast: choiceOf(result, 'breakfast') as Day1Choices['breakfast'],
    break: choiceOf(result, 'break') as Day1Choices['break'],
    cafe: choiceOf(result, 'cafe') as Day1Choices['cafe'],
    evening: choiceOf(result, 'evening') as Day1Choices['evening'],
  };
}
