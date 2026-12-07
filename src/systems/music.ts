import { SCENE } from '../config/gameConfig';
import type { SessionMeta } from '../types';
import type { MinigameId } from './MinigameSystem';

/**
 * The soundtrack: which recorded track plays where. Files live in
 * public/audio/music (credits and licenses in CREDITS.md there).
 *
 * `volume` evens the tracks out: each one is set so its body sits at about
 * -20 dBFS before the music bus (0.2) and the master. Raise or lower a cue
 * here, not in the file.
 */
export const MUSIC_CUES = {
  /** Title, job pick, prologue, and the Day 2 bridge. Holizna, "First Snow" (CC0). */
  title: { url: 'audio/music/first-snow.m4a', volume: 0.62 },
  /** 8:00 AM in the dorm. Holizna, "Morning Coffee" (CC0). */
  dorm: { url: 'audio/music/morning-coffee.m4a', volume: 0.45 },
  /** Math 141 on Day 1, and the Tuesday quiz after either day. Holizna, "Boredom" (CC0). */
  class: { url: 'audio/music/boredom.m4a', volume: 0.51 },
  /** Day 2's class, where the practice happens in the room: lighter. Holizna, "Blue Skies" (CC0). */
  classDay2: { url: 'audio/music/blue-skies.m4a', volume: 0.42 },
  /** Lunch at the café, both days. Holizna, "Ramen" (CC0). */
  lunch: { url: 'audio/music/ramen.m4a', volume: 0.31 },
  /** The Day 1 shift. Holizna, "So Broke" (CC0, trimmed to 2:30). */
  shift: { url: 'audio/music/so-broke.m4a', volume: 0.41 },
  /** The Day 2 shift: same job, lighter day. Holizna, "Poor, But Happy" (CC0). */
  shiftDay2: { url: 'audio/music/poor-but-happy.m4a', volume: 0.35 },
  /** Day 1, 10:00 PM in the library. Holizna, "Foggy Headed" (CC0, trimmed to 2:30). */
  night: { url: 'audio/music/foggy-headed.m4a', volume: 0.32 },
  /** The Day 1 slip. Holizna, "Yesterday" (CC0). */
  slip: { url: 'audio/music/yesterday.m4a', volume: 0.45 },
  /** Day 2's free evening, its slip, and the comparison. Holizna, "Letting Go Of The Past" (CC0). */
  dayTwo: { url: 'audio/music/letting-go-of-the-past.m4a', volume: 0.64 },
  /**
   * The lecture note-taking mini-game: fast, ticking electric piano. Kevin
   * MacLeod, "Mining by Moonlight" (CC BY 4.0, first 1:36). It speeds up a
   * little as the notes do.
   */
  lecture: { url: 'audio/music/mining-by-moonlight.m4a', volume: 0.6, rate: { from: 1, to: 1.12, secs: 24 } },
} as const satisfies Record<string, MusicCueDef>;

export interface MusicCueDef {
  url: string;
  /** Level on the music bus, 0 to 1. */
  volume: number;
  /** Playback speed ramp (pitch is kept), for cues that should get more frantic. */
  rate?: { from: number; to: number; secs: number };
}

export type MusicCue = keyof typeof MUSIC_CUES;

/** Mini-games with their own music. The scene's cue comes back when they end; every other mini-game ducks the scene's cue instead. */
export const MINIGAME_MUSIC: Partial<Record<MinigameId, MusicCue>> = {
  lecture: 'lecture',
};

/**
 * The cue for a scene at a point in the day. null is silence (the breakdown
 * brings its own score); undefined keeps whatever is playing.
 */
export function sceneCue(sceneKey: string, meta: Pick<SessionMeta, 'day' | 'step'>): MusicCue | null | undefined {
  const day2 = meta.day === 2;
  switch (sceneKey) {
    case SCENE.boot:
    case SCENE.title:
    case SCENE.pick:
    case SCENE.intro:
    case SCENE.prologue:
    case SCENE.replay:
      return 'title';
    case SCENE.dorm:
      return 'dorm';
    case SCENE.classroom:
      // The Tuesday quiz is the morning after either day: back to the plain classroom.
      return day2 && meta.step === 'class' ? 'classDay2' : 'class';
    case SCENE.cafe:
      if (meta.step === 'shift') return day2 ? 'shiftDay2' : 'shift';
      if (meta.step === 'evening') return 'dayTwo';
      return 'lunch';
    case SCENE.library:
      return 'night';
    case SCENE.ending:
      return day2 ? 'dayTwo' : 'slip';
    case SCENE.comparison:
      return 'dayTwo';
    case SCENE.breakdown:
      return null;
    default:
      // The how-to-play page (reached from the comparison) keeps the music that was playing.
      return undefined;
  }
}
