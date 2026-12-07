import Phaser from 'phaser';
import { SCENE } from '../config/gameConfig';
import { V3 } from '../data/dialogue';
import { jobOf } from '../data/jobs';
import { audio } from '../systems/AudioSystem';
import { gameStore } from '../systems/GameState';
import { prefersReducedMotion } from '../systems/motion';
import { hitButton, panel } from '../ui/buttons';
import { CREAM, labelStyle } from '../ui/theme';

/** The bridge into Day 2: what stays the same, the one thing that changes, and what it costs. */
export class ReplayScene extends Phaser.Scene {
  private started = false;

  constructor() {
    super(SCENE.replay);
  }

  create(): void {
    this.started = false;
    const { days, day } = gameStore.meta;
    if (!days[0].done) {
      this.scene.start(SCENE.title);
      return;
    }
    if (day === 2) {
      // Already playing Day 2 (a reload mid-day): carry on where it was.
      this.scene.start(days[1].done ? SCENE.comparison : SCENE.classroom);
      return;
    }

    this.add.image(0, 0, 'bg-dorm').setOrigin(0);
    this.add.rectangle(256, 192, 512, 384, 0x120c07, 0.72);

    this.add.text(256, 34, 'DAY 2', labelStyle(12, '#ffd97d')).setOrigin(0.5);
    this.add.text(256, 58, V3.replayTitle, labelStyle(20, CREAM, 460)).setOrigin(0.5).setAlign('center');
    this.add.text(256, 84, V3.replaySubtitle, labelStyle(11, '#e3d0b6', 440)).setOrigin(0.5).setAlign('center');

    panel(this, 40, 106, 432, 196, 2);
    const job = jobOf(gameStore.sim.job);
    const rows: Array<[string, string, string]> = [
      ['=', 'Same', `Same alarm, same shift at ${job.place}, same Maya. Same three goals.`],
      ['+', 'Changed', 'The practice happens in class and counts as the homework.'],
      ['+', 'Changed', 'Nothing is due at 11:59 PM. The evening is yours.'],
      ['!', 'Still true', 'Class runs 30 minutes long. It comes out of lunch.'],
    ];
    rows.forEach(([mark, tag, text], i) => {
      const y = 122 + i * 42;
      const color = mark === '=' ? '#6e472b' : mark === '+' ? '#3f6e4a' : '#a4452b';
      const badge = this.add.graphics().setDepth(3);
      badge.fillStyle(mark === '=' ? 0xd8c3a5 : mark === '+' ? 0xb9dfb6 : 0xf2c3a8, 1);
      badge.fillRect(56, y, 70, 18);
      this.add.text(91, y + 9, tag, labelStyle(10, color)).setOrigin(0.5).setDepth(4);
      this.add.text(138, y + 1, text, labelStyle(11, '#2b1b10', 318)).setDepth(4).setLineSpacing(1);
    });

    hitButton(this, 144, 318, 224, 40, 'Start Day 2 ▸', '', () => this.start(), 8);
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.code === 'Space' || event.code === 'Enter' || event.code === 'KeyE') this.start();
    });
    this.cameras.main.fadeIn(prefersReducedMotion() ? 60 : 420, 18, 12, 7);
  }

  private start(): void {
    if (this.started) return;
    this.started = true;
    audio.play('transition');
    gameStore.beginDay2();
    this.cameras.main.fadeOut(prefersReducedMotion() ? 60 : 320, 18, 12, 7);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(SCENE.classroom));
  }
}
