/**
 * Research shown in the opening cutscene. Edit numbers and wording here.
 * Keep `source` short enough to fit on one line under the stat.
 *
 * National sources:
 * - Georgetown CEW, "Learning While Earning: The New Normal" (2015)
 *   https://cew.georgetown.edu/cew-reports/workinglearners/
 * - Lumina Foundation–Gallup, "State of Higher Education 2025"
 *   https://news.gallup.com/poll/659897/one-three-college-students-consider-leaving-program.aspx
 *
 * Local source: The Five's survey "Student Employment, AI Use & Course
 * Structure" of UMD students. Shown as ratios, not counts, so the game does
 * not reveal the sample size (see SURVEY.respondents in balanceConfig.ts).
 * - 9 of 12 said work or other duties often or always leave too little time for coursework
 * - 10 of 12 said 15 minutes of in-class assignment time would reduce their need for AI
 */

export interface Stat {
  /** The big number. "40%" or "12" counts up; "7 in 10" pops in. */
  figure: string;
  text: string;
  source: string;
}

export const NATIONAL_STATS: Stat[] = [
  {
    figure: '7 in 10',
    text: 'college students work while they are enrolled.',
    source: 'Georgetown Center on Education and the Workforce',
  },
  {
    figure: '40%',
    text: 'of undergraduates work 30 or more hours a week.',
    source: 'Georgetown Center on Education and the Workforce',
  },
  {
    figure: '1 in 3',
    text: 'students considered leaving school in the past six months. Emotional stress was the top reason.',
    source: 'Lumina Foundation–Gallup, 2025',
  },
];

export const LOCAL_STATS: Stat[] = [
  {
    figure: '3 in 4',
    text: 'often run out of time for coursework because of work and other duties.',
    source: 'The Five survey of UMD students',
  },
  {
    figure: '5 in 6',
    text: 'said in-class time for assignments would cut their need to use AI.',
    source: 'The Five survey of UMD students',
  },
];

/** A fact said over the breakdown's empty-room shots. One per shot, in order. */
export interface Fact {
  text: string;
  source: string;
}

/*
 * Each one was checked against its source (December 2026):
 * - ACHA-NCHA III Undergraduate Reference Group, Spring 2025 (47,194 undergraduates):
 *   https://www.acha.org/wp-content/uploads/NCHA-IIIb_SPRING_2025_UNDERGRADUATE_REFERENCE_GROUP_INSTITUTIONAL_EXECUTIVE_SUMMARY.pdf
 *   "Got enough sleep so that they felt rested", 6-7 of the last 7 days: 9.0%.
 *   Stress negatively impacted performance in a class or delayed their degree, past 12 months: 38.3%.
 * - Wladis et al., AERA Open 2024, doi:10.1177/23328584241237971 (CUNY students):
 *   https://par.nsf.gov/servlets/purl/10535872
 *   Work, housework, childcare and college time: mean 63.3 hours/week, about 1.9 full-time jobs.
 * - Hope Center Student Basic Needs Survey 2023-24 (74,350 students, 91 colleges):
 *   https://hope.temple.edu/sites/hope/files/media/document/Hope%20Student%20Basic%20Needs%20Survey%20Report%202023-24.pdf
 *   p. 44: 68% of students working more than 20 hours/week still faced food and/or housing insecurity.
 *   p. 8: 48% of students with basic needs insecurity used none of the campus supports asked about.
 * - Healthy Minds Study 2024-2025, via UCLA's release:
 *   https://newsroom.ucla.edu/releases/college-students-mental-health-report-ucla
 *   Top barriers to treatment: lack of time, finances, preferring to handle it alone.
 */
export const STRESS_FACTS: Fact[] = [
  { text: 'Only 9% of undergrads feel rested 6+ nights a week.', source: 'ACHA-NCHA III, Spring 2025' },
  { text: 'Work, chores, childcare, school: 63 hours a week.', source: 'Wladis et al., AERA Open, 2024' },
  { text: '68% working 20+ hrs/week still faced food or housing insecurity.', source: 'Hope Center Basic Needs Survey, 2023–24' },
  { text: 'For 38%, stress hurt a class or delayed a degree.', source: 'ACHA-NCHA III, Spring 2025' },
  { text: '48% of students in need used no campus support.', source: 'Hope Center Basic Needs Survey, 2023–24' },
];

/** The design question the game asks the visitor to try out. */
export const THESIS = 'What if practice happened in class, not after every shift?';
