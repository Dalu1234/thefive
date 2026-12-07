import { SURVEY, type MishapId } from '../config/balanceConfig';

/** The one student every visitor plays. Change the name here; every screen reads it. */
export const STUDENT = {
  name: 'Elaine',
  year: 'UMD sophomore',
  course: 'Math 141',
};

export type JobId = 'cafe' | 'lab' | 'dish' | 'desk' | 'tutor';

export interface JobDef {
  id: JobId;
  /** Kind of work, as a visitor would describe their own job. */
  kind: string;
  title: string;
  place: string;
  /** Mini-game played for the shift. */
  minigame: 'cafe-work' | 'lab-work' | 'dish-work' | 'desk-work' | 'tutor-work';
  shiftName: string;
  icon: string;
  blurb: string;
  doneLine: string;
  /** Said after the shift if the job's hard moment happened. */
  hardMoment: { mishap: MishapId; speaker: string; text: string };
  /** Backdrop colour behind the shift when it is not at the café. */
  backdrop: number;
  /** Background drawn over the café while the shift happens elsewhere. */
  workplaceArt?: string;
}

export const JOBS: Record<JobId, JobDef> = {
  cafe: {
    id: 'cafe',
    kind: 'Customer service',
    title: 'Barista',
    place: 'Stamp Union Café',
    minigame: 'cafe-work',
    shiftName: 'café shift',
    icon: 'mg-latte',
    blurb: 'Orders, a line out the door, and the occasional very angry customer.',
    doneLine: 'The shift is over. Your feet hurt a little.',
    hardMoment: {
      mishap: 'yelled-at',
      speaker: 'Coworker',
      text: "Sorry about that guy. He yells at everyone, every Monday. It's not you.",
    },
    backdrop: 0x4a2f1b,
  },
  lab: {
    id: 'lab',
    kind: 'Research',
    title: 'Research assistant',
    place: 'a campus biology lab',
    minigame: 'lab-work',
    shiftName: 'lab shift',
    icon: 'job-flask',
    blurb: 'Careful pipetting for a professor who always needs one more run.',
    doneLine: 'The lab shift is over. Your eyes ache from reading tiny lines.',
    hardMoment: {
      mishap: 'rerun-request',
      speaker: 'You',
      text: 'One more run, due by five. It sounds just like class this morning.',
    },
    backdrop: 0x2f4f5a,
    workplaceArt: 'mgbg-lab',
  },
  dish: {
    id: 'dish',
    kind: 'Labor',
    title: 'Dish room crew',
    place: 'the dining hall dish room',
    minigame: 'dish-work',
    shiftName: 'dish room shift',
    icon: 'job-plate',
    blurb: 'Hot water, heavy racks, and a conveyor belt that never stops.',
    doneLine: 'The shift is over. Your arms are sore and your sleeves are soaked.',
    hardMoment: {
      mishap: 'dinner-rush',
      speaker: 'Supervisor',
      text: 'Good hustle. That rush hits every night around now. Drink some water.',
    },
    backdrop: 0x3b4650,
    workplaceArt: 'mgbg-dish',
  },
  desk: {
    id: 'desk',
    kind: 'Front desk',
    title: 'Dorm desk assistant',
    place: 'the dorm front desk',
    minigame: 'desk-work',
    shiftName: 'desk shift',
    icon: 'job-bell',
    blurb: 'Phones, packages, and lockouts, often all at once.',
    doneLine: 'The desk shift is over. You can still hear the phone ringing.',
    hardMoment: {
      mishap: 'fire-drill',
      speaker: 'Desk Manager',
      text: 'Drills are the worst. You kept it together. Go take your break.',
    },
    backdrop: 0x4a3a5c,
    workplaceArt: 'mgbg-frontdesk',
  },
  tutor: {
    id: 'tutor',
    kind: 'Tutoring',
    title: 'Peer tutor',
    place: 'the campus learning center',
    minigame: 'tutor-work',
    shiftName: 'tutoring shift',
    icon: 'mg-book',
    blurb: 'Helping other students learn. It is meaningful, and it is still work.',
    doneLine: 'The tutoring shift is over. Your voice is tired.',
    hardMoment: {
      mishap: 'own-homework',
      speaker: 'You',
      text: 'Helping them felt good. Remembering my own Problem Set 4 did not.',
    },
    backdrop: 0x2f4a3a,
    workplaceArt: 'mgbg-tutor',
  },
};

export const JOB_ORDER: JobId[] = ['cafe', 'lab', 'dish', 'desk', 'tutor'];

/** The survey sentence shown on the intro and How screens. */
export function surveyLine(): string {
  const who = SURVEY.respondents > 0 ? `UMD students who work (${SURVEY.respondents} surveyed)` : 'UMD students who work';
  return `${who} told us they average ${SURVEY.workHoursPerWeek} hours a week on the job and ${SURVEY.homeworkHoursPerWeek} hours on homework.`;
}

export function jobOf(id: string | undefined): JobDef {
  return JOBS[(id as JobId) ?? 'cafe'] ?? JOBS.cafe;
}
