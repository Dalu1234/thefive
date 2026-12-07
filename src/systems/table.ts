import { rng, solveFor, type Equation } from './level';

/*
 * The round table: a scripted conversation that behaves like a group.
 *
 * No LLM. Each classmate has a voice (how likely they are to speak), a
 * confidence (how easily they switch to the majority), an idea per problem and
 * a hand they can raise for a value. Each turn the loudest relevant classmate
 * speaks (salience), the echo agrees with whoever spoke last, the unsure move
 * to the majority, and three hands on one value lock it in: the hologram tests
 * it. The hologram never says who's right. It just tips, or sits level.
 *
 * The player's moves are social and they cost something: asking "why?" makes
 * the speaker explain (and sometimes catch their own mistake); backing an idea
 * adds a hand; shutting someone down silences them, right or wrong.
 */

export type NpcId = 'dex' | 'tobi' | 'maya' | 'theo' | 'wren';
export type Speaker = NpcId | 'prof' | 'you' | '';
export type Verb = 'why' | 'back' | 'nah' | 'pass' | 'invite' | 'pickup' | 'wait';

export const NPCS: NpcId[] = ['dex', 'tobi', 'maya', 'theo', 'wren'];

/**
 * The Day 1 X on each face comes off in stages, one working moment at a time:
 * 0 on, 1 cracked, 2 hanging by a corner, 3 gone. Moments with you:
 *   asking them why       2 (they explain, and the hologram tries their idea)
 *   backing their idea    1 (and Tobi, if his hand was already on it)
 *   bringing it back      1 (picked up from the skipped pile)
 *   inviting them in      1 (asking someone unheard for their take)
 *   coming over to you    1 (Theo switches onto your hand; Tobi echoing it, 2)
 *   a red test, your hand with theirs   1
 *   a level test, your hand with theirs 2 (tested together, solved together)
 *   the table solves it   1 for everyone else who talked this problem, if you
 *                         have ever worked with them directly
 * At most X_PER_PROBLEM count per person per problem, and an X needs X_NEED, so
 * nobody's comes off before the last problem: work with someone in all three and
 * it falls there. (Tobi needs 4, so his can go in the second.) Someone you never work with directly keeps it, whatever
 * the table does.
 * Shutting someone down takes X_STING moments back, so the next stage takes longer, but
 * an X never goes back on once it has started to come off.
 */
export type XStage = 0 | 1 | 2 | 3;
/** Moments for the X to fall, unless the table is told otherwise. */
export const X_NEED = 5;
/** What shutting someone down costs, in moments. */
export const X_STING = 2;
/** The most moments with one person that count in one problem. */
export const X_PER_PROBLEM = 2;
export const xStageOf = (points: number, need = X_NEED): XStage =>
  points >= need ? 3 : points >= Math.ceil(need * 0.6) ? 2 : points >= 1 ? 1 : 0;

export interface Idea {
  value: number;
  claim: string;
  why: string;
  /** Explaining it out loud, they catch their own mistake and switch to this value. */
  fixTo?: number;
  fixLine?: string;
  /** Their next idea, after this one fails on the hologram. */
  next?: Idea;
}

export interface TableProblem {
  eq: Equation;
  open: Array<[Speaker, string]>;
  ideas: Partial<Record<NpcId, Idea>>;
  solved: Array<[Speaker, string]>;
}

export interface Lines {
  names: Record<NpcId, string>;
  echo: string[];
  echoYou: string[];
  defect: string[];
  agree: string[];
  push: string[];
  red: Record<NpcId, string[]>;
  nah: Record<NpcId, string[]>;
  quip: Record<NpcId, string[]>;
  previewWrong: string[];
  invite: string[];
  whyYou: string[];
  backYou: string[];
  nahYou: string[];
  pickupYou: string[];
  inviteYou: string[];
  /** Asking anyone else at the table for their idea. {name} is who. */
  askYou: string[];
  /** Their answer, before the idea itself. */
  asked: Partial<Record<NpcId, string[]>>;
  socrates: string;
  bail: string[];
  /** The table talked in circles too long. */
  stall: string;
  bailDone: string;
}

export interface Card {
  id: number;
  by: NpcId;
  value: number;
  /** Someone explained this value out loud. */
  explained: boolean;
}

export type Beat =
  | { kind: 'line'; who: Speaker; text: string; card?: Card }
  /** The X moved to a new stage. `from` is where it was. */
  | { kind: 'x'; who: NpcId; stage: XStage; from: XStage }
  | { kind: 'sting'; who: NpcId; stage: XStage }
  | { kind: 'votes' }
  | { kind: 'drop'; card: Card }
  | { kind: 'preview'; value: number }
  | { kind: 'test'; value: number; ok: boolean }
  | { kind: 'bail' }
  | { kind: 'solved' };

export interface Option {
  verb: Verb;
  label: string;
  card?: Card;
  /** Who an invite asks. */
  who?: NpcId;
}

export interface TableStats {
  solved: number;
  bailed: number;
  reds: number;
  whys: number;
  nahs: number;
  invites: number;
  pickups: number;
  /** Who said anything at all. */
  heard: NpcId[];
  wrenLines: number;
  gutRight: number;
  /** Locked on a value nobody at the table had explained. */
  blind: number;
  /** Who still had some of their X on at the end (stage below 3). */
  xOn?: NpcId[];
  /** Working moments with each classmate. */
  moments?: Partial<Record<NpcId, number>>;
}

export interface TableOptions {
  /** Moments each classmate needs before the X falls (default X_NEED). */
  need?: Partial<Record<NpcId, number>>;
  /** Moments someone already has when the table opens (Maya, after a good Day 1). */
  start?: Partial<Record<NpcId, number>>;
  /** An extra line at the top of the first problem (Maya, after Day 1). */
  hello?: [Speaker, string];
}

interface Npc {
  id: NpcId;
  base: number;
  voice: number;
  confidence: number;
  backing: number | null;
  rapport: number;
  /** Has spoken this problem (their hand counts once they have). */
  inPlay: boolean;
  proposed: boolean;
  idea: Idea | null;
  stung: boolean;
  /** Working moments with the player, across the whole table. */
  points: number;
  /** Moments counted this problem (capped at X_PER_PROBLEM). */
  gained: number;
  /** The player has worked with them directly at least once. */
  met: boolean;
  /** Asked for their take this problem. */
  asked: boolean;
  /** Moments for this X to fall. */
  need: number;
  xStage: XStage;
  lastTurn: number;
}

const BASE: Record<NpcId, { voice: number; confidence: number }> = {
  dex: { voice: 1, confidence: 0.95 },
  tobi: { voice: 0.9, confidence: 0.2 },
  theo: { voice: 0.75, confidence: 0.3 },
  maya: { voice: 0.7, confidence: 0.6 },
  wren: { voice: 0.12, confidence: 0.5 },
};

/** Tobi is a soft touch: anyone who talks to him directly gets him faster. */
const NEED: Record<NpcId, number> = { dex: X_NEED, tobi: 4, maya: X_NEED, theo: X_NEED, wren: X_NEED };

export const LOCK = 3;
export const TESTS = 2;
const MAX_TURNS = 14;

export class Table {
  readonly stats: TableStats = { solved: 0, bailed: 0, reds: 0, whys: 0, nahs: 0, invites: 0, pickups: 0, heard: [], wrenLines: 0, gutRight: 0, blind: 0 };
  readonly npcs: Record<NpcId, Npc>;
  index = -1;
  tests = TESTS;
  turn = 0;
  current: Card | null = null;
  /** The last idea anyone said out loud, even if it has left the table since. */
  lastCard: Card | null = null;
  tray: Card[] = [];
  tested = new Set<number>();
  /** Values everyone watched tip on a preview. Only Dex still believes in them. */
  tipped = new Set<number>();
  playerBack: number | null = null;
  status: 'talk' | 'solved' | 'bailed' = 'talk';
  private explained = new Set<number>();
  private lastSpeaker: Speaker = '';
  private nextId = 1;
  private used = new Map<string[], number>();
  private socratesSaid = false;
  private r: () => number;

  constructor(
    readonly problems: TableProblem[],
    readonly lines: Lines,
    seed = 1,
    readonly opts: TableOptions = {},
  ) {
    this.r = rng(seed);
    this.npcs = Object.fromEntries(
      NPCS.map((id) => [
        id,
        {
          id,
          base: BASE[id].voice,
          voice: BASE[id].voice,
          confidence: BASE[id].confidence,
          backing: null,
          rapport: 0,
          inPlay: false,
          proposed: false,
          idea: null,
          stung: false,
          points: opts.start?.[id] ?? 0,
          gained: 0,
          met: false,
          asked: false,
          need: Math.max(2, opts.need?.[id] ?? NEED[id]),
          xStage: Math.min(2, xStageOf(opts.start?.[id] ?? 0, Math.max(2, opts.need?.[id] ?? NEED[id]))) as XStage,
          lastTurn: -9,
        },
      ]),
    ) as Record<NpcId, Npc>;
  }

  /** Who still has some of their X on. */
  xOn(): NpcId[] {
    return NPCS.filter((id) => this.npcs[id].xStage < 3);
  }

  /** A working moment with someone: their X moves on if it reaches a new stage. */
  private credit(id: NpcId, n = 1, direct = true): Beat[] {
    const m = this.npcs[id];
    if (direct) m.met = true;
    const add = Math.min(n, X_PER_PROBLEM - m.gained);
    if (add <= 0) return [];
    m.gained += add;
    m.points += add;
    const stats = this.stats;
    stats.moments = { ...stats.moments, [id]: m.points };
    const from = m.xStage;
    const stage = xStageOf(m.points, m.need);
    if (stage <= from) return [];
    m.xStage = stage;
    stats.xOn = this.xOn();
    return [{ kind: 'x', who: id, stage, from }];
  }

  get problem(): TableProblem {
    return this.problems[this.index];
  }

  get answer(): number {
    return solveFor(this.problem.eq);
  }

  get done(): boolean {
    return this.status !== 'talk';
  }

  /** Values on the table for a private gut vote: the answer and the loud wrong ones. */
  gutChoices(): number[] {
    const p = this.problem;
    const vals = [this.answer];
    for (const v of [p.ideas.dex?.value, p.ideas.dex?.next?.value, p.ideas.wren?.value, this.answer + 1]) {
      if (v !== undefined && !vals.includes(v) && vals.length < 3) vals.push(v);
    }
    return vals.sort((a, b) => a - b);
  }

  /** Who has a hand up for what. Stung classmates keep their hands down. */
  votes(): Map<number, Speaker[]> {
    const out = new Map<number, Speaker[]>();
    const add = (v: number | null, who: Speaker) => {
      if (v === null) return;
      out.set(v, [...(out.get(v) ?? []), who]);
    };
    for (const id of NPCS) {
      const n = this.npcs[id];
      if (n.inPlay && !n.stung) add(n.backing, id);
    }
    add(this.playerBack, 'you');
    return out;
  }

  begin(index: number): Beat[] {
    this.index = index;
    this.tests = TESTS;
    this.turn = 0;
    this.current = null;
    this.lastCard = null;
    this.tray = [];
    this.tested.clear();
    this.tipped.clear();
    this.explained.clear();
    this.playerBack = null;
    this.status = 'talk';
    this.lastSpeaker = '';
    for (const id of NPCS) {
      const n = this.npcs[id];
      n.voice = n.base;
      n.confidence = BASE[id].confidence;
      n.backing = null;
      n.inPlay = false;
      n.proposed = false;
      n.idea = this.problem.ideas[id] ?? null;
      n.stung = false;
      n.gained = 0;
      n.asked = false;
      n.lastTurn = -9;
    }
    const out: Beat[] = [];
    const open = [...this.problem.open];
    // After Dex has answered the professor, so his line still lands on the prof.
    if (index === 0 && this.opts.hello) open.splice(2, 0, this.opts.hello);
    for (const [who, text] of open) out.push(...this.say(who, text));
    out.push({ kind: 'votes' });
    this.stats.xOn = this.xOn();
    return out;
  }

  recordGut(value: number): void {
    if (value === this.answer) this.stats.gutRight += 1;
  }

  /* ---------------------------------------------------------------- NPCs */

  /** One classmate talks: whoever has the most reason to, right now. */
  npcTurn(): Beat[] {
    if (this.done) return [];
    this.turn += 1;
    const out: Beat[] = [];
    if (this.turn > MAX_TURNS) return this.bail(this.lines.stall);
    // Wren gets a little louder every turn nobody hears her.
    const wren = this.npcs.wren;
    if (!wren.proposed && !wren.stung && this.turn > 3) wren.voice = Math.min(1, wren.voice + 0.05);

    // The unsure fold first, so the player always gets a beat to answer an idea
    // before its owner gives up on it.
    const fold = this.defects();
    if (fold.length) return [...fold, ...this.checkLock()];

    let best: NpcId | null = null;
    let bestScore = 0.22;
    for (const id of NPCS) {
      const s = this.salience(id);
      if (s > bestScore) {
        bestScore = s;
        best = id;
      }
    }
    if (!best) {
      // Nobody has anything new: somebody fills the silence.
      const pool = NPCS.filter((n) => n !== this.lastSpeaker);
      const id = pool[Math.floor(this.r() * pool.length)];
      out.push(...this.say(id, this.pick(this.lines.quip[id])));
      return out;
    }
    out.push(...this.act(best));
    out.push(...this.checkLock());
    return out;
  }

  private salience(id: NpcId): number {
    const n = this.npcs[id];
    const last = this.lastCard;
    let s = 0;
    if (id === 'tobi') {
      const claim = this.lastClaim();
      if (claim && claim.value !== n.backing && !this.tested.has(claim.value) && !this.tipped.has(claim.value)) s = 0.95;
    } else if (!n.proposed && n.idea) {
      s = id === 'dex' ? 1.3 : id === 'wren' ? 1.0 : id === 'maya' ? (this.turn <= 1 ? 0.25 : 0.9) : this.turn <= 1 ? 0.3 : 0.8;
    } else if (id === 'theo' && last && last.by !== 'theo' && n.idea && last.value === n.idea.value && n.backing !== last.value) {
      s = 0.9;
    } else if (id === 'dex' && n.backing !== null && last && last.by !== 'dex' && last.value !== n.backing) {
      s = 0.5;
    }
    if (n.stung) s *= 0.3;
    s *= n.voice;
    if (this.lastSpeaker === id) s -= 0.7;
    return s + this.r() * 0.2;
  }

  /** The last value somebody said out loud (the player's hand counts as saying it). */
  private lastClaim(): { value: number; who: Speaker } | null {
    if (this.lastSpeaker === 'you' && this.playerBack !== null) return { value: this.playerBack, who: 'you' };
    if (this.lastCard) return { value: this.lastCard.value, who: this.lastCard.by };
    return null;
  }

  private act(id: NpcId): Beat[] {
    const n = this.npcs[id];
    if (id === 'tobi') {
      const last = this.lastClaim()!;
      n.backing = last.value;
      const text = last.who === 'you' ? this.fill(this.pick(this.lines.echoYou), { v: last.value }) : this.fill(this.pick(this.lines.echo), { v: last.value, name: this.name(last.who) });
      // Tobi answering you is Tobi's version of working together.
      return [...this.say(id, text), ...this.joinYou(id, last.value), { kind: 'votes' }];
    }
    if (!n.proposed && n.idea) {
      n.proposed = true;
      n.backing = n.idea.value;
      return [...this.propose(id, n.idea.claim, n.idea.value), { kind: 'votes' }];
    }
    if (id === 'theo' && this.lastCard && n.idea) {
      const last = this.lastCard;
      n.backing = last.value;
      n.confidence = Math.max(n.confidence, 0.6);
      return [...this.say(id, this.fill(this.pick(this.lines.agree), { v: last.value, name: this.name(last.by) })), ...this.joinYou(id, last.value), { kind: 'votes' }];
    }
    // Dex, again, louder.
    return [...this.propose(id, this.fill(this.pick(this.lines.push), { v: n.backing! }), n.backing!), { kind: 'votes' }];
  }

  /** The unsure switch to whatever has two hands, so a majority snowballs. */
  private defects(): Beat[] {
    const votes = this.votes();
    let top: number | null = null;
    let topCount = 1;
    for (const [v, who] of votes) {
      if (!this.tested.has(v) && !this.tipped.has(v) && who.length > topCount) {
        top = v;
        topCount = who.length;
      }
    }
    if (top === null || topCount >= LOCK) return [];
    for (const id of ['theo'] as NpcId[]) {
      const n = this.npcs[id];
      if (!n.inPlay || n.stung || n.backing === top || n.confidence >= 0.45) continue;
      const old = n.backing;
      n.backing = top;
      const text = this.fill(this.pick(this.lines.defect), { v: top, old: old ?? 'nothing', n: topCount });
      return [...this.say(id, text), ...this.joinYou(id, top), { kind: 'votes' }];
    }
    return [];
  }

  /** Someone put their hand where yours is: a reply, of a kind. */
  private joinYou(id: NpcId, value: number): Beat[] {
    return this.playerBack === value ? this.credit(id, id === 'tobi' ? 2 : 1) : [];
  }

  /** Three hands on one value: the hologram runs it. */
  private checkLock(): Beat[] {
    for (const [value, who] of this.votes()) {
      if (who.length < LOCK || this.tested.has(value)) continue;
      return this.runTest(value, who);
    }
    return [];
  }

  private runTest(value: number, who: Speaker[]): Beat[] {
    const ok = value === this.answer;
    const out: Beat[] = [{ kind: 'test', value, ok }];
    this.tested.add(value);
    // Your hand was in it: everyone whose hand was up with yours tested it with you.
    const withYou = who.includes('you') ? who.filter((w): w is NpcId => w !== 'you') : [];
    if (ok) {
      this.status = 'solved';
      this.stats.solved += 1;
      if (!this.explained.has(value)) this.stats.blind += 1;
      // Tested together and solved together: two moments. Everyone else at the
      // table who talked and has worked with you before: one.
      for (const id of NPCS) {
        const n = this.npcs[id];
        if (withYou.includes(id)) out.push(...this.credit(id, 2));
        else if (n.met && n.inPlay && !n.stung) out.push(...this.credit(id, 1, false));
      }
      for (const [s, text] of this.problem.solved) out.push(...this.say(s, text));
      out.push({ kind: 'solved' });
      return out;
    }
    for (const id of withYou) out.push(...this.credit(id));
    this.stats.reds += 1;
    this.tests -= 1;
    // Everyone who raised a hand for it, in their own way.
    const backers = who.filter((w): w is NpcId => w !== 'you');
    const voices = backers.slice(0, 2);
    for (const id of voices) out.push(...this.say(id, this.pick(this.lines.red[id])));
    for (const id of backers) {
      const n = this.npcs[id];
      n.backing = null;
      n.confidence = Math.max(0.1, n.confidence - 0.35);
      if (n.idea && n.idea.value === value && n.idea.next) {
        n.idea = n.idea.next;
        n.proposed = false;
      }
    }
    if (who.includes('you')) this.playerBack = null;
    if (this.current?.value === value) this.current = null;
    // Somebody quiet had a thought. They get one more push to say it.
    const wren = this.npcs.wren;
    if (!wren.stung) wren.voice = Math.max(wren.voice, 0.9);
    out.push({ kind: 'votes' });
    if (this.tests <= 0) out.push(...this.bail());
    return out;
  }

  private bail(opening?: string): Beat[] {
    this.status = 'bailed';
    this.stats.bailed += 1;
    return [...this.say('prof', opening ?? this.pick(this.lines.bail)), { kind: 'bail' }, ...this.say('prof', this.lines.bailDone), { kind: 'solved' }];
  }

  /* -------------------------------------------------------------- player */

  options(): Option[] {
    if (this.done) return [];
    const out: Option[] = [];
    const cur = this.current;
    if (cur) {
      if (!cur.explained) out.push({ verb: 'why', label: 'Why?', card: cur });
      if (this.playerBack !== cur.value && !this.tested.has(cur.value)) out.push({ verb: 'back', label: 'Back it', card: cur });
      out.push({ verb: 'nah', label: 'Nah', card: cur });
      out.push({ verb: 'pass', label: 'Let it go', card: cur });
    } else {
      out.push({ verb: 'wait', label: 'Listen' });
    }
    const ask = this.invitee();
    if (ask) out.push({ verb: 'invite', label: `Ask ${this.lines.names[ask]}`, who: ask });
    const back = [...this.tray].reverse().find((c) => !this.tested.has(c.value) && !this.tipped.has(c.value) && c.value !== cur?.value);
    if (back) out.push({ verb: 'pickup', label: `Back to ${this.lines.names[back.by]}'s ${fmt(back.value)}`, card: back });
    return out;
  }

  /**
   * Who an invite would ask: Wren first, she will not volunteer. Otherwise whoever
   * at the table has not been heard yet, the most-X'd first. Tobi has no idea of
   * his own: he can be asked once a problem, once there is something to agree with.
   */
  private invitee(): NpcId | null {
    if (this.turn < 2) return null;
    const target = this.playerBack ?? this.current?.value ?? null;
    const free = NPCS.filter((id) => {
      const n = this.npcs[id];
      if (n.stung || id === this.current?.by) return false;
      if (id === 'tobi') return !n.asked && target !== null && !this.tested.has(target);
      return !n.proposed && !!n.idea;
    });
    if (free.includes('wren')) return 'wren';
    // Most X'd first; between equals, people with an idea before Tobi.
    const rank = (id: NpcId) => this.npcs[id].xStage * 2 + (id === 'tobi' ? 1 : 0);
    free.sort((a, b) => rank(a) - rank(b) || NPCS.indexOf(a) - NPCS.indexOf(b));
    return free[0] ?? null;
  }

  /** The player's move. `again` means the player moves again before anyone else talks. */
  choose(verb: Verb): { beats: Beat[]; again: boolean } {
    const out: Beat[] = [];
    const cur = this.current;
    switch (verb) {
      case 'why': {
        if (!cur) break;
        const n = this.npcs[cur.by];
        this.stats.whys += 1;
        n.rapport += 1;
        out.push(...this.say('you', this.fill(this.pick(this.lines.whyYou), { v: cur.value })));
        const idea = this.ideaFor(cur);
        out.push(...this.say(cur.by, idea?.why ?? this.lines.previewWrong[0]));
        out.push(...this.credit(cur.by, 2));
        if (idea?.fixTo !== undefined) {
          // Explaining it, they catch their own mistake.
          n.backing = idea.fixTo;
          n.idea = { ...idea, value: idea.fixTo, fixTo: undefined };
          out.push(...this.propose(cur.by, idea.fixLine ?? '', idea.fixTo));
          this.current!.explained = true;
          this.explained.add(idea.fixTo);
        } else {
          cur.explained = true;
          this.explained.add(cur.value);
          out.push({ kind: 'preview', value: cur.value });
          if (cur.value !== this.answer) {
            // Everyone saw it tip. The unsure let go of it.
            this.tipped.add(cur.value);
            for (const id of NPCS) {
              const m = this.npcs[id];
              if (m.backing === cur.value && m.confidence < 0.6) m.backing = null;
            }
            if (cur.by === 'dex') out.push(...this.say('dex', this.pick(this.lines.previewWrong)));
            else this.npcs[cur.by].confidence = Math.max(0.1, n.confidence - 0.3);
          } else {
            n.confidence = 1;
          }
        }
        if (this.stats.whys >= 3 && !this.socratesSaid) {
          this.socratesSaid = true;
          out.push(...this.say('theo', this.lines.socrates));
        }
        out.push({ kind: 'votes' });
        return { beats: out, again: true };
      }
      case 'back': {
        if (!cur) break;
        this.playerBack = cur.value;
        this.npcs[cur.by].rapport += 1;
        out.push(...this.say('you', this.fill(this.pick(this.lines.backYou), { v: cur.value, name: this.name(cur.by) })));
        out.push(...this.credit(cur.by));
        // Tobi was already there. You joined him, which is new for Tobi.
        const tobi = this.npcs.tobi;
        if (cur.by !== 'tobi' && tobi.inPlay && !tobi.stung && tobi.backing === cur.value) out.push(...this.credit('tobi'));
        out.push({ kind: 'votes' });
        out.push(...this.checkLock());
        return { beats: out, again: false };
      }
      case 'nah': {
        if (!cur) break;
        const n = this.npcs[cur.by];
        this.stats.nahs += 1;
        out.push(...this.say('you', this.fill(this.pick(this.lines.nahYou), { v: cur.value })));
        n.stung = true;
        n.voice *= 0.3;
        n.rapport -= 2;
        n.backing = null;
        // It costs the moments you spent, so the next stage takes longer. But an X that has
        // started to come off never goes back on: the crack stays, whatever you say now.
        n.points = Math.max(0, n.points - X_STING);
        // Bringing them back this problem can still count for something.
        n.gained = Math.max(0, n.gained - X_STING);
        this.stats.moments = { ...this.stats.moments, [cur.by]: n.points };
        // Still fully on: it lands hard. Cracked or loose: no slap, it stays where it was.
        if (n.xStage === 0) out.push({ kind: 'sting', who: cur.by, stage: 0 });
        out.push(...this.say(cur.by, this.pick(this.lines.nah[cur.by])));
        if (this.npcs.tobi.backing === cur.value) this.npcs.tobi.backing = null;
        out.push(...this.dropCurrent());
        out.push({ kind: 'votes' });
        return { beats: out, again: false };
      }
      case 'pass':
        out.push(...this.dropCurrent());
        return { beats: out, again: false };
      case 'invite': {
        const id = this.invitee();
        if (!id) break;
        const w = this.npcs[id];
        this.stats.invites += 1;
        w.rapport += 1;
        w.asked = true;
        if (id === 'wren') {
          w.base = Math.min(0.7, w.base + 0.2);
          w.voice = 1;
          out.push(...this.say('you', this.pick(this.lines.inviteYou)));
          out.push(...this.say('wren', this.pick(this.lines.invite)));
        } else {
          out.push(...this.say('you', this.fill(this.pick(this.lines.askYou), { name: this.name(id) })));
          const answer = this.lines.asked[id];
          if (answer?.length) out.push(...this.say(id, this.pick(answer)));
        }
        out.push(...this.credit(id));
        if (id === 'tobi') {
          // Tobi's take is your take, or the one on the table.
          w.backing = this.playerBack ?? this.current?.value ?? null;
        } else if (w.idea && !w.proposed) {
          w.proposed = true;
          w.backing = w.idea.value;
          out.push(...this.propose(id, w.idea.claim, w.idea.value));
        }
        out.push({ kind: 'votes' });
        out.push(...this.defects());
        out.push(...this.checkLock());
        return { beats: out, again: !this.done };
      }
      case 'pickup': {
        const back = this.options().find((o) => o.verb === 'pickup')?.card;
        if (!back) break;
        this.stats.pickups += 1;
        this.tray = this.tray.filter((c) => c !== back);
        if (cur) out.push(...this.dropCurrent());
        const n = this.npcs[back.by];
        // You brought their idea back: they're in it again.
        n.stung = false;
        n.backing = back.value;
        n.rapport += 1;
        n.voice = Math.min(1, n.voice + 0.3);
        out.push(...this.say('you', this.fill(this.pick(this.lines.pickupYou), { v: back.value, name: this.name(back.by) })));
        this.current = back;
        out.push(...this.say(back.by, '...yeah. That.', back));
        out.push(...this.credit(back.by));
        return { beats: out, again: true };
      }
      case 'wait':
        return { beats: out, again: false };
    }
    return { beats: out, again: false };
  }

  private ideaFor(card: Card): Idea | null {
    const idea = this.npcs[card.by].idea;
    if (idea && idea.value === card.value) return idea;
    // An older idea of theirs (Dex's first one, picked back up from the tray).
    const first = this.problem.ideas[card.by];
    for (let i: Idea | undefined = first; i; i = i.next) if (i.value === card.value) return i;
    return null;
  }

  private dropCurrent(): Beat[] {
    const cur = this.current;
    if (!cur) return [];
    this.current = null;
    if (!this.tray.includes(cur)) this.tray.push(cur);
    return [{ kind: 'drop', card: cur }];
  }

  /* ------------------------------------------------------------- helpers */

  private propose(id: NpcId, text: string, value: number): Beat[] {
    const out: Beat[] = [];
    if (this.current && this.current.by !== id) out.push(...this.dropCurrent());
    const card: Card = { id: this.nextId++, by: id, value, explained: this.explained.has(value) };
    this.current = card;
    this.lastCard = card;
    out.push(...this.say(id, text, card));
    return out;
  }

  private say(who: Speaker, text: string, card?: Card): Beat[] {
    const out: Beat[] = [];
    if (who !== 'you' && who !== 'prof' && who !== '') {
      const n = this.npcs[who];
      if (!n.inPlay) n.inPlay = true;
      if (!this.stats.heard.includes(who)) this.stats.heard.push(who);
      if (who === 'wren') this.stats.wrenLines += 1;
      n.lastTurn = this.turn;
    }
    this.lastSpeaker = who;
    out.push({ kind: 'line', who, text, card });
    return out;
  }

  private name(who: Speaker): string {
    if (who === 'you') return 'you';
    if (who === 'prof' || who === '') return '';
    return this.lines.names[who];
  }

  /** Cycles a pool without repeating until it runs out. */
  private pick(pool: string[]): string {
    const i = this.used.get(pool) ?? Math.floor(this.r() * pool.length);
    this.used.set(pool, i + 1);
    return pool[i % pool.length];
  }

  private fill(text: string, vars: Record<string, string | number>): string {
    return text.replace(/\{(\w+)\}/g, (_, key: string) => {
      const v = vars[key];
      return typeof v === 'number' && key === 'v' ? fmt(v) : typeof v === 'number' && key === 'old' ? fmt(v) : String(v ?? '');
    });
  }
}

export const fmt = (v: number): string => (v < 0 ? `−${-v}` : String(v));
