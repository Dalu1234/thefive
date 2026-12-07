import { WELLBEING } from '../config/balanceConfig';
import type { Bond } from '../types';
import type { Ping } from './breakdown';

/**
 * Her phone, while the day runs. Everyone wants a little piece of her: Mom, the
 * course portal, the bank, financial aid, the job, parking. Each one lands
 * while she is free to walk around (never over a mini-game, a conversation or
 * a cutscene), costs a little energy, and so pushes her stress up.
 *
 * The breakdown's end-of-day pings (src/data/breakdown.ts) are its own: Mom's
 * "did you manage to pass the class?", the cousin who "passed his", the
 * missing-assignment notice and the firing are not used here.
 */

/** The phone apps a notification can come from: the breakdown's three, plus aid, bank and campus mail. */
export type NoticeApp = Ping['app'] | 'fafsa' | 'bank' | 'mail';

/** What a notification can read when it lands. */
export interface NoticeContext {
  /** Game clock, minutes since midnight. */
  now: number;
  wellbeing: number;
  bonds: Bond[];
  hurt: Bond[];
  /** Ate lunch already. */
  fed: boolean;
}

export interface Notice {
  id: string;
  day: 1 | 2;
  /** Earliest game minute it can land. */
  at: number;
  /** Latest game minute it can still land; after that the moment has passed and it is dropped. */
  until: number;
  app: NoticeApp;
  from: string;
  text: string | ((c: NoticeContext) => string);
  /** Energy it costs when it lands (Day 1: 1–2, about 11 in all; Day 2: 1). */
  energy: number;
  /** Only lands if this holds. */
  when?: (c: NoticeContext) => boolean;
}

const t = (h: number, m = 0) => h * 60 + m;

/** Problem Set 4 closes at 11:59 PM. */
const PS4_DUE = t(23, 59);

function dueIn(now: number): string {
  const left = Math.max(0, PS4_DUE - now);
  const h = Math.floor(left / 60);
  const m = left % 60;
  return h ? `${h} hr ${m} min` : `${m} min`;
}

const COUSIN = 'Good morning!! Did you eat. Your cousin Tobi got up at 5 to study. Not comparing. Just sharing.';
const FAFSA = 'Your 2026–27 FAFSA has been selected for verification. This does not mean you did anything wrong. Required documents: see portal.';
const EARLY = 'can you come in at 1:30. no pressure. i told everyone you said yes';

export const NOTICES: Notice[] = [
  /* ------------------------------------------------------------ Day 1, Monday */
  { id: 'd1-mom-cousin', day: 1, at: t(8, 5), until: t(9, 40), app: 'messages', from: 'Mom', energy: 2, text: COUSIN },
  {
    id: 'd1-elms-ps4',
    day: 1,
    at: t(8, 35),
    until: t(9, 40),
    app: 'elms',
    from: 'ELMS · Math 141',
    energy: 1,
    text: (c) => `Reminder: Problem Set 4 is due in ${dueIn(c.now)}. Plan ahead!`,
  },
  {
    id: 'd1-bank',
    day: 1,
    at: t(9, 5),
    until: t(10, 0),
    app: 'bank',
    from: 'Bank · Checking ••4417',
    energy: 1,
    text: 'Your available balance is below $25.00. Available: $4.12. Tip: skipping one coffee a day saves $1,460 a year!',
  },
  // Lands at the classroom door, or at lunch if she walked in late.
  { id: 'd1-fafsa', day: 1, at: t(10, 0), until: t(12, 30), app: 'fafsa', from: 'Federal Student Aid', energy: 1, text: FAFSA },
  { id: 'd1-manager', day: 1, at: t(12, 0), until: t(13, 55), app: 'work', from: 'Manager', energy: 1, text: EARLY },
  {
    // Maya, before lunch, only if Elaine hasn't come over (or been short with her) yet. Cools with the hearts, like her lines.
    id: 'd1-maya',
    day: 1,
    at: t(12, 20),
    until: t(13, 30),
    app: 'messages',
    from: 'Maya',
    energy: 1,
    when: (c) => !c.fed && !c.bonds.includes('lunch') && !c.hurt.includes('lunch'),
    text: (c) =>
      c.wellbeing < WELLBEING.bad
        ? "fridge is still humming. chair's still here. you don't have to talk."
        : c.wellbeing < WELLBEING.low
          ? "i'm by the fridge. there's a chair. it's not a big deal, it's a chair."
          : "i can see you. i'm by the fridge that hums. it's humming. that's how you'll know.",
  },
  {
    id: 'd1-parking',
    day: 1,
    at: t(12, 45),
    until: t(13, 59),
    app: 'mail',
    from: 'UMD Transportation Services',
    energy: 1,
    text: 'Citation #22-118306: parked in Lot 11 without a valid permit. Amount due: $65.00. Vehicle on file: none.',
  },
  // These two can wait for the library if lunch was too busy to look.
  { id: 'd1-mom-grandma', day: 1, at: t(13, 15), until: t(22, 0), app: 'messages', from: 'Mom', energy: 1, text: 'call your grandmother. she thinks you are mad at her. are you mad at her' },
  {
    id: 'd1-aid-hold',
    day: 1,
    at: t(13, 40),
    until: t(23, 0),
    app: 'mail',
    from: 'Office of Student Financial Aid',
    energy: 1,
    text: 'Your aid is on hold. Reason: verification incomplete. Walk-in hours: Mon–Fri, 10:00–11:00 AM.',
  },
  {
    id: 'd1-elms-close',
    day: 1,
    at: t(22, 0),
    until: t(23, 30),
    app: 'elms',
    from: 'ELMS · Math 141',
    energy: 1,
    text: (c) => `Reminder: Problem Set 4 is due in ${dueIn(c.now)}. Plan ahead!`,
  },

  /* ------------------------------------------------------------ Day 2, the redesigned Monday */
  // Same Monday, same phone. The course changed; nobody told the bank.
  { id: 'd2-mom-cousin', day: 2, at: t(8, 10), until: t(9, 40), app: 'messages', from: 'Mom', energy: 1, text: COUSIN },
  { id: 'd2-elms', day: 2, at: t(8, 40), until: t(10, 0), app: 'elms', from: 'ELMS · Math 141', energy: 1, text: 'Problem Set 4 has been replaced by in-class practice. No action required.' },
  { id: 'd2-fafsa', day: 2, at: t(12, 30), until: t(13, 55), app: 'fafsa', from: 'Federal Student Aid', energy: 1, text: FAFSA },
  { id: 'd2-manager', day: 2, at: t(13, 0), until: t(13, 55), app: 'work', from: 'Manager', energy: 1, text: EARLY },
];

/** Real milliseconds between two notifications, at least: one card is gone before the next arrives. */
export const NOTICE_GAP_MS = 8000;

/** The notification due now, if any: the earliest one in its window, not yet delivered, whose condition holds. */
export function dueNotice(day: 1 | 2, now: number, delivered: readonly string[], ctx: NoticeContext): Notice | null {
  for (const n of NOTICES) {
    if (n.day !== day || delivered.includes(n.id)) continue;
    if (now < n.at || now > n.until) continue;
    if (n.when && !n.when(ctx)) continue;
    return n;
  }
  return null;
}

export function noticeText(n: Notice, ctx: NoticeContext): string {
  return typeof n.text === 'function' ? n.text(ctx) : n.text;
}
