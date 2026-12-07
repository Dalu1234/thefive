import { STUDENT } from './jobs';

/**
 * Playable students. Every story scene reads the active one through
 * `activeStudent()`, so adding a character is: add an entry here, give it a
 * look in art/characters.ts LOOKS, and generate its sheets under the keys
 * `spriteKey` / `portraitKey` return.
 */
export interface StudentDef {
  id: string;
  name: string;
  year: string;
  course: string;
  /** Key into LOOKS in art/characters.ts. */
  look: string;
  pronoun: { they: string; them: string; their: string };
}

export const CHARACTERS: Record<string, StudentDef> = {
  elaine: {
    id: 'elaine',
    name: STUDENT.name,
    year: STUDENT.year,
    course: STUDENT.course,
    look: 'player',
    pronoun: { they: 'she', them: 'her', their: 'her' },
  },
  cindy: {
    id: 'cindy',
    name: 'Cindy',
    // Same week, same class, same six problems: a first-year in the same Math 141.
    year: 'UMD freshman',
    course: STUDENT.course,
    look: 'cindy',
    pronoun: { they: 'she', them: 'her', their: 'her' },
  },
  ava: {
    id: 'ava',
    name: 'Ava',
    // Same week, same class: a junior who switched majors and owes Math 141.
    year: 'UMD junior',
    course: STUDENT.course,
    look: 'ava',
    pronoun: { they: 'she', them: 'her', their: 'her' },
  },
  // Dalu is on hold: his look ('dalu' in art/characters.ts) is finished, but he isn't playable yet.
  // To bring him back, restore this entry and add 'dalu' to CHARACTER_ORDER.
  // dalu: { id: 'dalu', name: 'Dalu', year: 'UMD sophomore', course: STUDENT.course, look: 'dalu',
  //   pronoun: { they: 'he', them: 'him', their: 'his' } },
};

/** Picker order. */
export const CHARACTER_ORDER = ['elaine', 'cindy', 'ava'] as const;

export const DEFAULT_CHARACTER = 'elaine';

type Mood = 'ok' | 'tired' | 'spent';

let activeId = DEFAULT_CHARACTER;

export function setActiveStudent(id: string | undefined): void {
  activeId = id && CHARACTERS[id] ? id : DEFAULT_CHARACTER;
}

export function activeStudent(): StudentDef {
  return CHARACTERS[activeId] ?? CHARACTERS[DEFAULT_CHARACTER];
}

/** Walk/idle sheet for a given student. Elaine keeps the original keys. */
export function sheetKeyFor(id: string, mood: Mood = 'ok'): string {
  return id === DEFAULT_CHARACTER ? `player-${mood}` : `player-${id}-${mood}`;
}

export function animKeyFor(id: string, mood: Mood, name: string): string {
  return id === DEFAULT_CHARACTER ? `${mood}-${name}` : `${id}-${mood}-${name}`;
}

export function portraitKeyFor(id: string, mood: Mood = 'ok'): string {
  return id === DEFAULT_CHARACTER ? `portrait-you-${mood}` : `portrait-${id}-${mood}`;
}

/** Asleep-in-bed sheet (and its animation, same key). */
export function sleepKeyFor(id: string): string {
  return id === DEFAULT_CHARACTER ? 'sleep' : `sleep-${id}`;
}

/** Walk/idle sheet for the active student. */
export function spriteKey(mood: Mood = 'ok'): string {
  return sheetKeyFor(activeId, mood);
}

/** Animation key for the active student, e.g. anim('tired', 'walk-side'). */
export function animKey(mood: Mood, name: string): string {
  return animKeyFor(activeId, mood, name);
}

export function portraitKey(mood: Mood = 'ok'): string {
  return portraitKeyFor(activeId, mood);
}

export function sleepKey(): string {
  return sleepKeyFor(activeId);
}
