import Phaser from 'phaser';
import { moodFor } from '../config/balanceConfig';
import { SCENE } from '../config/gameConfig';
import { V3 } from '../data/dialogue';
import { portraitKey } from '../data/characters';
import { gameStore } from '../systems/GameState';
import { audio } from '../systems/AudioSystem';
import { prefersReducedMotion } from '../systems/motion';
import { hitButton } from '../ui/buttons';
import { drawSlip, slipRows } from '../ui/slip';
import { labelStyle } from '../ui/theme';
import { playCloseup } from '../ui/closeup';

/** End of a day: the slip. No verdict, just what happened. */
export class EndingScene extends Phaser.Scene {
  private stepped = false;

  constructor() {
    super(SCENE.ending);
  }

  create(): void {
    this.stepped = false;
    const { day, days } = gameStore.meta;
    const run = days[day - 1];
    if (!run.done) {
      this.scene.start(SCENE.classroom);
      return;
    }
    // Day 1's wrecked close-up already played at bedtime (LibraryScene). Day 2 closes on the face here.
    const shot =
      day === 1
        ? Promise.resolve()
        : playCloseup(this, 'good', ['Same Monday. Same shift.', run.bedtime ? `I did the practice in class. Asleep by ${run.bedtime}.` : 'I did the practice in class.']);
    void shot.then(() => {
      if (this.scene.isActive()) this.build();
    });
  }

  private build(): void {
    const { day, days } = gameStore.meta;
    const run = days[day - 1];
    this.add.image(0, 0, 'bg-dorm').setOrigin(0);
    this.add.rectangle(256, 192, 512, 384, 0x120c07, 0.62);

    const mood = moodFor(gameStore.sim.resources.energy);
    this.add.image(64, 112, portraitKey(mood)).setOrigin(0.5).setScale(1.5);
    this.add.text(64, 150, day === 1 ? 'Monday' : 'Monday, again', labelStyle(11, '#ffd97d')).setOrigin(0.5, 0).setBackgroundColor('#1a120bcc').setPadding(4, 1, 4, 1);
    this.add.text(64, 166, day === 1 ? 'Homework at 11:59' : 'Practice in class', labelStyle(9, '#e3d0b6', 110)).setOrigin(0.5, 0).setAlign('center').setBackgroundColor('#1a120bcc').setPadding(4, 2, 4, 2);

    const rows = slipRows(day, run);
    const { done } = drawSlip(this, 136, 40, 300, day === 1 ? 'MONDAY · DAY 1' : 'MONDAY · DAY 2', rows, {
      animate: true,
      rowH: rows.length > 5 ? 27 : 30,
    });

    const ai = run.work.filter((m) => m === 'ai').length;
    const quiz = run.quiz.filter(Boolean).length;
    const note = day === 1 && ai > 0 && run.aiWatched >= ai && quiz >= 3 ? V3.aiStudied : '';
    const noteText = this.add.text(286, 258, note, labelStyle(10, '#cfe3ff', 290)).setOrigin(0.5, 0).setAlign('center').setAlpha(0);
    noteText.setBackgroundColor('#1a120bdd').setPadding(8, 5, 8, 5);

    const next = day === 1 ? () => this.go(SCENE.replay) : () => this.go(SCENE.comparison);
    void done.then(() => {
      if (note) this.tweens.add({ targets: noteText, alpha: 1, duration: 300 });
      hitButton(this, 32, 334, 224, 38, day === 1 ? 'Play the same day again ▸' : 'Compare the days ▸', '', next, 8);
      hitButton(
        this,
        268,
        334,
        212,
        38,
        'Start over',
        '',
        () => {
          if (this.stepped) return;
          this.stepped = true;
          gameStore.reset();
          this.scene.start(SCENE.title);
        },
        8,
      );
    });
    this.cameras.main.fadeIn(prefersReducedMotion() ? 60 : 380, 18, 14, 24);
  }

  private go(key: string): void {
    if (this.stepped) return;
    this.stepped = true;
    audio.play('transition');
    this.cameras.main.fadeOut(prefersReducedMotion() ? 60 : 380, 18, 12, 7);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(key));
  }
}
