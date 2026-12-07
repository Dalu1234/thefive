import { WELLBEING } from '../config/balanceConfig';
import { activeStudent } from './characters';

/** What Monday looked like when it stopped. */
export interface Snapshot {
  time: string;
  where: string;
  step: string;
  left: number;
  hurt: string[];
  bonds: number;
  count: number;
  /** What happened with Maya's text at the desk, if it came. */
  maya?: 'called' | 'later' | null;
  place: string;
  /** The hearts when she went down. Low, and the people around her had noticed. */
  wellbeing: number;
}

/** One notification on her phone. */
export interface Ping {
  /** Which app it comes from; sets the icon colour. */
  app: 'messages' | 'elms' | 'work';
  from: string;
  text: string;
}

/**
 * The phone, while she can't pick it up. Everyone texts like it's a normal
 * day, because for them it is. The portal gets the last word.
 */
export function pings(s: Snapshot): Ping[] {
  const elms = (text: string): Ping => ({ app: 'elms', from: 'ELMS · Math 141', text });
  const maya = (text: string): Ping => ({ app: 'messages', from: 'Maya', text });
  const mom = (text: string): Ping => ({ app: 'messages', from: 'Mom', text });
  const missing = s.left > 0;
  const out: Ping[] = [
    elms(missing ? `Problem Set 4 is missing. ${s.left} of 6 problems were not submitted.` : 'Quiz 2 closes in 1 hour.'),
    s.hurt.includes('call')
      ? maya('ok.')
      : s.hurt.length
        ? maya('saved you a seat. then i stopped.')
        : s.wellbeing < WELLBEING.bad
          ? maya('you looked really far away today. like a screensaver. you alive?')
          : maya("you weren't in section. you alive?"),
    elms(missing ? 'Quiz 2 closes in 1 hour.' : 'Exam 1 has been moved up to Thursday.'),
    mom('did you manage to pass the class?'),
  ];
  if (missing) out.push(elms('Grade posted: Problem Set 4. Score: 0 / 20.'));
  out.push(mom('your cousin passed his.'));
  if (!s.hurt.includes('call')) out.push(maya(`${activeStudent().name.toLowerCase()}.`));
  // Low enough that the university's own systems flagged it, in the only voice they have.
  if (s.wellbeing < WELLBEING.low) out.push(elms('Reminder: Wellness Module 3, "Prioritizing Rest," is due tonight at 11:59 PM.'));
  out.push({
    app: 'work',
    from: 'Manager',
    text:
      s.step === 'shift'
        ? "hey. you can't just lie down in the back room. you're fired."
        : "hey. you're fired. you can't just not show up to work.",
  });
  // Nothing stops.
  out.push(elms('Reminder: Problem Set 5 is due Friday at 11:59 PM.'));
  return out;
}

/** Over the empty room: when, and where she actually is. */
/**
 * The first caption over the empty-room footage. The room shots are her dorm, late at night, with
 * nobody in it, whenever and wherever she actually broke down, so the time is fixed.
 */
export const ROOM_TIME = '3:47 AM';

export function whereLine(_s: Snapshot): string {
  return `${ROOM_TIME}.`;
}

/** What she says over the drawing of herself as a kid. The first goes top left, the second bottom right. */
export const KID_LINES = ["i'm just...", '...a failure.'] as const;
