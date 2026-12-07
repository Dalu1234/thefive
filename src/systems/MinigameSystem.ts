import Phaser from 'phaser';
import { playAISubmit } from '../minigames/ai';
import { playAlarm } from '../minigames/alarm';
import { playBreakfast, playRush } from '../minigames/breakfast';
import { playBarista, playFriendChat } from '../minigames/cafe';
import { playDesk } from '../minigames/desk';
import { playDish } from '../minigames/dish';
import { playHomework, playLesson, playPractice, playQuiz } from '../minigames/level';
import { playRoundTable } from '../minigames/roundtable';
import { Kit } from '../minigames/kit';
import { clock, DESK, parseClock } from './clock';
import { playLab } from '../minigames/lab';
import { playLecture } from '../minigames/lecture';
import { playTutor } from '../minigames/tutor';
import { playLeaves, playSheep } from '../minigames/rest';
import { EXPLORE_CARDS, playReview, playStudy } from '../minigames/study';
import { audio } from './AudioSystem';
import { gameStore } from './GameState';
import { MINIGAME_MUSIC } from './music';

export type MinigameId =
  | 'alarm'
  | 'breakfast-eat'
  | 'breakfast-rush'
  | 'lecture'
  | 'study-break'
  | 'relax-break'
  | 'cafe-work'
  | 'lab-work'
  | 'dish-work'
  | 'desk-work'
  | 'tutor-work'
  | 'cafe-friend'
  | 'cafe-study'
  | 'late-study'
  | 'ai-submit'
  | 'class-practice'
  | 'explore'
  | 'review'
  | 'sleep'
  | 'lesson-level'
  | 'homework'
  | 'homework-lunch'
  | 'roundtable'
  | 'practice'
  | 'quiz-level'
  | 'quiz-both';

const TITLES: Record<MinigameId, string> = {
  alarm: 'Monday, 8:00 AM',
  'breakfast-eat': 'Breakfast',
  'breakfast-rush': 'Out the door',
  lecture: 'Lecture',
  'study-break': 'Study break',
  'relax-break': 'A real break',
  'cafe-work': 'Café shift',
  'lab-work': 'Lab shift',
  'dish-work': 'Dish room shift',
  'desk-work': 'Front desk shift',
  'tutor-work': 'Tutoring shift',
  'cafe-friend': 'Lunch with a friend',
  'cafe-study': 'Studying at the café',
  'late-study': 'All-nighter',
  'ai-submit': 'Library, 11:46 PM',
  'class-practice': 'Practice, in class',
  explore: 'Free evening',
  review: 'Quick review',
  sleep: 'Lights out',
  'lesson-level': 'Math 141 · Level',
  homework: 'Desk, 10:00 PM',
  'homework-lunch': 'Café table',
  roundtable: 'Math 141 · The table',
  practice: 'Practice, in class',
  'quiz-level': 'Quiz · Level',
  'quiz-both': 'Quiz · Both sides',
};

/**
 * Runs one interactive mini-game over the current room. Slip-ups cost energy or
 * wellbeing (see MISHAPS in balanceConfig); stars are feedback only. Day 2
 * repeats slip-ups from the shared parts of the day, so the comparison stays fair.
 */
export class MinigameController {
  active = false;
  private kit: Kit | null = null;

  constructor(private scene: Phaser.Scene) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  play(id: MinigameId): Promise<void> {
    this.cleanup();
    Kit.lastRank = 0;
    this.active = true;
    // A mini-game with its own music crossfades to it, and back to the scene's cue after.
    // The rest duck the scene's cue under their sounds.
    const own = MINIGAME_MUSIC[id];
    if (own) audio.pushCue(own);
    else audio.duckMusic(true);
    this.endMusic = () => {
      this.endMusic = null;
      if (own) audio.popCue();
      else audio.duckMusic(false);
    };
    return new Promise((resolve) => {
      this.kit = new Kit(
        this.scene,
        TITLES[id],
        () => {
          this.kit = null;
          this.active = false;
          this.endMusic?.();
          resolve();
        },
        (mishap) => gameStore.mishap({ minigame: id, title: TITLES[id], scene: this.scene.scene.key, mishap }),
      );
      run(id, this.kit);
    });
  }

  /** Undoes what play() did to the music; null once done. */
  private endMusic: (() => void) | null = null;

  cleanup(): void {
    // A mini-game cut short (scene change, restart) still gives its music back.
    // The scene's own cue then takes over on the next scene's start.
    if (this.endMusic && this.kit) this.endMusic();
    this.kit?.destroy();
    this.kit = null;
    this.active = false;
  }
}

function run(id: MinigameId, k: Kit): void {
  const { completed, remaining } = gameStore.sim.assignments;
  const nextSet = completed + 1;
  switch (id) {
    case 'alarm':
      return playAlarm(k);
    case 'breakfast-eat':
      return playBreakfast(k);
    case 'breakfast-rush':
      return playRush(k);
    case 'lecture':
      return playLecture(k);
    case 'study-break':
      return playStudy(k, {
        setting: 'day',
        sets: [nextSet],
        perSet: 4,
        drowsy: 0,
        headline: 'One down!',
        sub: 'And just like that, the break is over.',
      });
    case 'relax-break':
      return playLeaves(k);
    case 'cafe-work':
      return playBarista(k);
    case 'lab-work':
      return playLab(k);
    case 'dish-work':
      return playDish(k);
    case 'desk-work':
      return playDesk(k);
    case 'tutor-work':
      return playTutor(k);
    case 'cafe-friend':
      return playFriendChat(k);
    case 'cafe-study':
      return playStudy(k, {
        setting: 'cafe',
        sets: [nextSet],
        perSet: 4,
        drowsy: 0.1,
        friendLeaves: true,
        headline: 'Assignment done',
        sub: 'Your friend already left.',
      });
    case 'late-study': {
      const count = Math.max(1, Math.min(4, remaining));
      const perSet = count > 2 ? 2 : 3;
      const sets = Array.from({ length: count }, (_, i) => nextSet + i);
      return playStudy(k, {
        setting: 'night',
        sets,
        perSet,
        drowsy: 0.55,
        clock: { start: 23 * 60 + 45, step: Math.round(195 / (count * perSet)) },
        headline: 'Submitted. By you.',
        sub: "It's 3:00 AM. Class is in six hours.",
      });
    }
    case 'ai-submit':
      return playAISubmit(k, remaining, nextSet);
    case 'class-practice':
      return playStudy(k, {
        setting: 'day',
        sets: [1, 2],
        perSet: 3,
        drowsy: 0,
        headline: 'Practice done, in class',
        sub: 'Stuck on one? The professor walked you through it.',
      });
    case 'explore':
      return playReview(k, {
        cards: EXPLORE_CARDS,
        word: 'CURIOUS?',
        sub: 'Nothing is due. Follow a question for once.',
        headline: 'Down a rabbit hole',
        done: 'AI as a tool for exploring, not for surviving.',
      });
    case 'review':
      return playReview(k);
    case 'sleep':
      return playSheep(k);
    case 'lesson-level':
      return playLesson(k, 'level');
    case 'homework':
      return playHomework(k, (m) => gameStore.setTime(clock(m)), {
        start: parseClock(gameStore.sim.time) ?? DESK.start,
        stopAt: DESK.deadline + 1,
        mode: 'desk',
      });
    case 'homework-lunch': {
      const shift = gameStore.meta.next?.at ?? 14 * 60;
      return playHomework(k, (m) => gameStore.setTime(clock(m)), {
        start: parseClock(gameStore.sim.time) ?? 12 * 60,
        stopAt: shift - 15,
        mode: 'lunch',
      });
    }
    case 'roundtable':
      return playRoundTable(k);
    case 'practice':
      return playPractice(k);
    case 'quiz-level':
      return playQuiz(k, 'level');
    case 'quiz-both':
      return playQuiz(k, 'both');
  }
}
