import Phaser from 'phaser';
import { USE_FREE_SCORE } from '../art/aftermath';
import { SURVEY } from '../config/balanceConfig';
import { SCENE } from '../config/gameConfig';
import { activeStudent } from '../data/characters';
import { surveyLine } from '../data/jobs';
import { audio } from '../systems/AudioSystem';
import { gameStore } from '../systems/GameState';
import { hitButton, panel } from '../ui/buttons';
import { INK, labelStyle } from '../ui/theme';

const PAGES = [
  {
    title: 'Time is the resource',
    body: [
      `You play one Monday as ${activeStudent().name}. Three goals: submit all six problems, ace the quiz, and become friends with Maya.`,
      'The clock runs while you walk around. Breakfast, lunch, a call, each problem by hand: all of it costs minutes.',
      'Class at 10. Shift from 2 to 9. Homework due at 11:59 PM. An honest AI button solves a problem in 2 minutes and shows its work.',
      'Tuesday morning there is a quiz with no AI. Maya needs two moments with you: a saved seat, lunch, or a late call.',
    ],
  },
  {
    title: 'Day 2: practice in class',
    body: [
      'A model, not a prediction. Same alarm, same job, same Maya, same goals.',
      'The practice happens in class with the professor walking the room, and it counts as the homework.',
      'It has a cost: class runs 30 minutes long, and it comes out of lunch.',
      'Bedtime changes how you feel, not your quiz score. The quiz only counts what you can do.',
    ],
  },
  {
    title: 'The research',
    body: [
      'The kind of job does not change the squeeze. The hours do.',
      surveyLine(),
      'The survey numbers are what students told us, not measured results.',
      'Research on flipped classes shows modest gains, and AI tutors built to teach can help. The game does not claim AI hurts learning.',
      ...(SURVEY.final ? [] : ['Survey numbers are placeholders for now.']),
    ],
  },
  {
    // Attribution the CC BY tracks require. Full list: public/audio/music/CREDITS.md.
    title: 'Music',
    body: [
      'Soundtrack by Holizna (HoliznaCC0), from the Lo-Fi and Chill, Happy Lo-Fi, Sad Lo-Fi and Relaxing Instrumentals collections on OpenGameArt.org. Public domain (CC0).',
      `${USE_FREE_SCORE ? '"Mining by Moonlight" and "Bittersweet"' : '"Mining by Moonlight"'} by Kevin MacLeod (incompetech.com). Licensed under Creative Commons: By Attribution 4.0. https://creativecommons.org/licenses/by/4.0/ — re-encoded for the game; "Mining by Moonlight" is cut to its first 1:36 and sped up slightly during play.`,
    ],
  },
];

export class HowScene extends Phaser.Scene {
  private page = 0;

  constructor() {
    super(SCENE.how);
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#2b221c');
    this.draw();
  }

  private draw(): void {
    this.children.removeAll(true);
    panel(this, 24, 12, 464, 296, 1);
    const page = PAGES[this.page];
    this.add.text(40, 24, 'How this works', labelStyle(11, '#8d5a3c')).setDepth(2);
    this.add.text(472, 24, `${this.page + 1} / ${PAGES.length}`, labelStyle(11, '#6b5344')).setOrigin(1, 0).setDepth(2);
    this.add.text(40, 44, page.title, labelStyle(18, INK)).setDepth(2);
    let y = 82;
    for (const line of page.body) {
      this.add.text(44, y, '•', labelStyle(12, '#b8743a')).setDepth(2);
      const text = this.add.text(60, y, line, labelStyle(12, INK, 410)).setDepth(2).setLineSpacing(2);
      y += text.height + 12;
    }
    if (this.page === 0) {
      hitButton(this, 250, 322, 238, 40, 'Next ▸', '', () => this.turn(1), 3);
      hitButton(this, 24, 322, 214, 40, 'Play Again', '', () => this.playAgain(), 3);
    } else if (this.page < PAGES.length - 1) {
      hitButton(this, 24, 322, 150, 40, '◂ Back', '', () => this.turn(this.page - 1), 3);
      hitButton(this, 186, 322, 150, 40, 'Next ▸', '', () => this.turn(this.page + 1), 3);
      hitButton(this, 348, 322, 140, 40, 'Play Again', '', () => this.playAgain(), 3);
    } else {
      hitButton(this, 24, 322, 150, 40, '◂ Back', '', () => this.turn(this.page - 1), 3);
      hitButton(this, 186, 322, 150, 40, 'Results', '', () => {
        audio.play('ui');
        this.scene.start(SCENE.comparison);
      }, 3);
      hitButton(this, 348, 322, 140, 40, 'Play Again', '', () => this.playAgain(), 3);
    }
  }

  private turn(page: number): void {
    audio.play('ui');
    this.page = page;
    this.time.delayedCall(0, () => this.draw());
  }

  private playAgain(): void {
    audio.play('ui');
    gameStore.reset();
    this.scene.start(SCENE.title);
  }
}
