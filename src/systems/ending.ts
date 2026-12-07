import { energyBand } from '../config/balanceConfig';
import type { EnergyBand, ScenarioResult, SimState } from '../types';

export function describeEnding(state: SimState): { text: string; energyBand: EnergyBand } {
  const band = energyBand(state.resources.energy);
  const choice = (id: string) => state.decisions.find((d) => d.decisionId === id)?.choiceId;

  if (state.academicSystem === 'redesigned') {
    const energyLine =
      band === 'low'
        ? 'Class and the shift still left you tired.'
        : band === 'moderate'
          ? 'Class and work took energy, and you had some left.'
          : 'You still worked, and you still had energy left.';
    const cost =
      choice('conflict') === 'swap' ? 'Swapping shifts cost you a favor.' : 'The recap cost you an evening hour.';
    return {
      energyBand: band,
      text: `${energyLine} You practiced in class and nothing was due at midnight. ${cost} Lighter, not perfect.`,
    };
  }

  const energyLine =
    band === 'low'
      ? "You got through the day, but you're exhausted."
      : band === 'moderate'
        ? 'It was a long day. You managed what you could.'
        : 'You protected your energy today.';

  const { remaining, byAI } = state.assignments;
  let workLine = 'Everything got turned in, the hard way.';
  if (byAI > 0) workLine = `Everything got turned in, but you couldn't explain ${byAI === 1 ? 'one of them' : `${byAI} of them`}.`;
  else if (remaining > 0) workLine = `${remaining} ${remaining === 1 ? 'assignment got a zero' : 'assignments got zeros'}.`;

  let social = '';
  if (choice('cafe') === 'friend') social = 'Time with your friend helped.';
  if (choice('cafe') === 'study') social = 'You studied instead of catching up with your friend.';

  return {
    energyBand: band,
    text: [energyLine, workLine, social].filter(Boolean).join(' '),
  };
}

/** One line on where the homework went: by you, by AI, or zeros. */
export function homeworkLine(result: ScenarioResult): string {
  if (result.academicSystem === 'redesigned') return 'Practice done in class · nothing due';
  const { completed, byAI, remaining } = result.assignments;
  const own = completed - byAI;
  const parts = [own ? `${own} by you` : '', byAI ? `${byAI} by AI` : '', remaining ? `${remaining} zero${remaining === 1 ? '' : 's'}` : ''];
  return `Homework: ${parts.filter(Boolean).join(', ') || 'none'}`;
}

export function toResult(state: SimState): ScenarioResult {
  const ending = describeEnding(state);
  return {
    academicSystem: state.academicSystem,
    job: state.job,
    resources: { ...state.resources },
    assignments: { ...state.assignments },
    decisions: state.decisions.map((d) => ({ ...d })),
    events: state.events.map((e) => ({
      ...e,
      deltas: { ...e.deltas },
      intended: { ...e.intended },
    })),
    endingText: ending.text,
    energyBand: ending.energyBand,
    time: state.time,
  };
}
