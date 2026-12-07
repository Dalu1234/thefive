/** Clock costs at the desk, in game minutes. */
export const DESK = {
  start: 22 * 60, // 10:00 PM
  deadline: 23 * 60 + 59,
  byHand: 25,
  wrongExtra: 10,
  byAI: 2,
  call: 30,
  mayaAt: 22 * 60 + 30,
};

/** "11:40 PM" → minutes since the day's midnight. Times after midnight count past 24:00. */
export function parseClock(text: string): number | null {
  const m = /(\d{1,2}):(\d{2})\s*(AM|PM)/.exec(text);
  if (!m) return null;
  const h = Number(m[1]) % 12;
  return (m[3] === 'PM' ? h + 12 : h < 6 ? h + 24 : h) * 60 + Number(m[2]);
}

export function clock(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mm} ${ampm}`;
}
