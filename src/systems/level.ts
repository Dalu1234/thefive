/**
 * The one puzzle in the game: "Level", equations as a balance scale.
 *
 * A box is x. A weight is +1. A balloon is −1 (it pulls up). An answer is right
 * when you put it in every box and the scale sits level. The scale never says
 * who is right; it just tips.
 *
 * Day 1, "level": one box, one step (x + 2 = 5, x − 3 = 1, x + 3 = 1).
 * Day 2, "both" (next week's topic): boxes on both sides (x + 5 = 2x + 1).
 *
 * Each problem has three cards: the answer and two real misconceptions,
 * the kind people actually argue for (see `Kind`).
 */

export type Rule = 'level' | 'both';
export type Tier = 'intro' | 'develop' | 'twist';

export interface Side {
  /** Boxes (x). */
  x: number;
  /** Weights (+) or balloons (−). */
  c: number;
}

export interface Equation {
  left: Side;
  right: Side;
}

/**
 * answer: it levels.
 * copy: "x is whatever's on the other side" (x + 2 = 5 → 5).
 * sign: moved a number across without flipping it, or dropped a minus.
 * join: added terms across the equals sign (x + 5 = 2x + 1 → 3x = 6 → 2).
 * off: an arithmetic slip, one away.
 */
export type Kind = 'answer' | 'copy' | 'sign' | 'join' | 'off';

export interface Problem {
  rule: Rule;
  tier: Tier;
  eq: Equation;
  /** Three candidate values for x. */
  options: number[];
  answer: number;
  kinds: Kind[];
}

/** Small deterministic RNG so a seed always gives the same problems (tests, replays). */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

const int = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

/** Left minus right with x filled in. 0 means level; positive means the left pan sinks. */
export function weigh(eq: Equation, x: number): number {
  return eq.left.x * x + eq.left.c - (eq.right.x * x + eq.right.c);
}

/** The value that levels the scale. Every equation in the game has exactly one. */
export function solveFor(eq: Equation): number {
  return (eq.right.c - eq.left.c) / (eq.left.x - eq.right.x);
}

export const signed = (v: number): string => (v < 0 ? `−${-v}` : String(v));

export function sideText(s: Side): string {
  const xs = s.x === 0 ? '' : s.x === 1 ? 'x' : `${s.x}x`;
  if (!xs) return signed(s.c);
  if (s.c === 0) return xs;
  return `${xs} ${s.c > 0 ? '+' : '−'} ${Math.abs(s.c)}`;
}

export function eqText(eq: Equation): string {
  return `${sideText(eq.left)} = ${sideText(eq.right)}`;
}

/**
 * The worked answer, as moves on the scale. Each move does the same thing to both
 * pans, so the scale stays level the whole way down to "x = answer".
 */
export function workSteps(eq: Equation): Array<{ eq: Equation; note: string }> {
  const out: Array<{ eq: Equation; note: string }> = [{ eq, note: '' }];
  let cur = eq;
  const both = Math.min(cur.left.x, cur.right.x);
  if (both > 0) {
    cur = { left: { x: cur.left.x - both, c: cur.left.c }, right: { x: cur.right.x - both, c: cur.right.c } };
    out.push({ eq: cur, note: both === 1 ? 'Take a box off both sides' : `Take ${both} boxes off both sides` });
  }
  // Keep the box on the left.
  if (cur.left.x === 0) {
    cur = { left: cur.right, right: cur.left };
    out.push({ eq: cur, note: 'Same scale, turned around' });
  }
  if (cur.left.c !== 0) {
    const c = cur.left.c;
    cur = { left: { x: cur.left.x, c: 0 }, right: { x: 0, c: cur.right.c - c } };
    out.push({
      eq: cur,
      note: c > 0 ? `Take ${c} off both sides` : `Pop ${-c} balloon${c === -1 ? '' : 's'} on both sides`,
    });
  }
  return out;
}

function equationFor(rule: Rule, tier: Tier, r: () => number): Equation {
  if (rule === 'level') {
    if (tier === 'intro') {
      const a = int(r, 1, 4);
      const x = int(r, 1, 4);
      return { left: { x: 1, c: a }, right: { x: 0, c: x + a } };
    }
    if (tier === 'develop') {
      if (r() < 0.5) {
        const a = int(r, 2, 4);
        const x = int(r, 1, 4);
        return { left: { x: 1, c: a }, right: { x: 0, c: x + a } };
      }
      const a = int(r, 1, 3);
      const x = int(r, a + 1, a + 4);
      return { left: { x: 1, c: -a }, right: { x: 0, c: x - a } };
    }
    // twist: the answer is zero or below. The balloon is the "aha".
    const x = int(r, -4, 0);
    if (r() < 0.65) {
      const a = int(r, Math.max(1, 1 - x), 5);
      return { left: { x: 1, c: a }, right: { x: 0, c: x + a } };
    }
    const a = int(r, 1, 3);
    return { left: { x: 1, c: -a }, right: { x: 0, c: x - a } };
  }
  // both sides: the box counts differ by one.
  const small = int(r, 1, 2);
  const big = small + 1;
  const x = tier === 'twist' ? int(r, -4, -1) : int(r, 1, 5);
  for (;;) {
    const cSmall = int(r, tier === 'intro' ? 1 : 0, 6);
    const cBig = cSmall - x; // big·x + cBig = small·x + cSmall
    if (Math.abs(cBig) > 6) continue;
    const boxesLeft = tier === 'develop' ? r() < 0.3 : r() < 0.7;
    const bigSide = { x: big, c: cBig };
    const smallSide = { x: small, c: cSmall };
    return boxesLeft ? { left: bigSide, right: smallSide } : { left: smallSide, right: bigSide };
  }
}

/** The mistakes people make on this equation, most common first. */
export function misconceptions(eq: Equation): Array<[Kind, number]> {
  const ans = solveFor(eq);
  const out: Array<[Kind, number]> = [];
  if (eq.left.x === 0 || eq.right.x === 0) {
    const box = eq.left.x ? eq.left : eq.right;
    const other = eq.left.x ? eq.right : eq.left;
    out.push(['copy', other.c]);
    out.push(['sign', other.c + box.c]); // moved across without flipping
    out.push(['sign', Math.abs(ans)]);
  } else {
    const xs = eq.left.x + eq.right.x;
    const cs = eq.left.c + eq.right.c;
    out.push(['join', cs % xs === 0 ? cs / xs : cs]);
    out.push(['sign', -ans]);
    out.push(['copy', eq.right.c]);
    out.push(['copy', eq.left.c]);
  }
  out.push(['off', ans + 1], ['off', ans - 1], ['off', ans + 2]);
  return out;
}

/** Builds one problem: the answer plus the two most likely distinct mistakes. */
export function makeProblem(rule: Rule, tier: Tier, r: () => number): Problem {
  return problemFor(equationFor(rule, tier, r), rule, tier, r);
}

/** A multiple-choice problem for a given equation: the answer plus its two likeliest mistakes. */
export function problemFor(eq: Equation, rule: Rule, tier: Tier, r: () => number): Problem {
  const ans = solveFor(eq);
  const values = [ans];
  const kinds: Kind[] = ['answer'];
  for (const [kind, v] of misconceptions(eq)) {
    if (values.length === 3) break;
    if (!Number.isInteger(v) || values.includes(v) || Math.abs(v) > 12) continue;
    values.push(v);
    kinds.push(kind);
  }
  const order = [0, 1, 2].sort(() => r() - 0.5);
  return {
    rule,
    tier,
    eq,
    options: order.map((i) => values[i]),
    kinds: order.map((i) => kinds[i]),
    answer: order.indexOf(0),
  };
}

export function makeSet(rule: Rule, tiers: Tier[], seed: number): Problem[] {
  const r = rng(seed);
  return tiers.map((tier) => makeProblem(rule, tier, r));
}

/** The sets each part of the day uses. */
export const SETS = {
  lesson: ['intro', 'develop'] as Tier[],
  homework: ['develop', 'develop', 'twist', 'develop', 'twist', 'twist'] as Tier[],
  /** Day 2: the three problems you do alone after the table. */
  practice: ['develop', 'twist', 'twist'] as Tier[],
  quiz: ['develop', 'twist', 'twist', 'twist'] as Tier[],
  /** Day 1's Tuesday quiz, after homework the AI may have done: every problem is a twist. */
  quizHard: ['twist', 'twist', 'twist', 'twist'] as Tier[],
  /** Day 2's quiz, after the table and the in-class practice: it ramps up. */
  quizEasy: ['intro', 'develop', 'develop', 'twist'] as Tier[],
};
