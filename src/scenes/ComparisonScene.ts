import Phaser from 'phaser';
import { SCENE } from '../config/gameConfig';
import { V3 } from '../data/dialogue';
import { LOCAL_STATS } from '../data/research';
import { audio } from '../systems/AudioSystem';
import { gameStore } from '../systems/GameState';
import { prefersReducedMotion } from '../systems/motion';
import { hitButton } from '../ui/buttons';
import { drawSlip, slipRows } from '../ui/slip';
import { labelStyle } from '../ui/theme';

/**
 * Two slips, side by side. The game does not say which day was better:
 * the player's own quiz scores and the students' own words do the talking.
 */
export class ComparisonScene extends Phaser.Scene {
  constructor() {
    super(SCENE.comparison);
  }

  create(): void {
    const [day1, day2] = gameStore.meta.days;
    if (!day1.done || !day2.done) {
      this.scene.start(SCENE.title);
      return;
    }
    this.cameras.main.setBackgroundColor('#24160c');

    this.add.text(256, 8, 'Same Monday. Same you.', labelStyle(18, '#fff5d6')).setOrigin(0.5, 0);
    this.add.text(256, 30, 'Only the schedule changed.', labelStyle(11, '#ffd97d')).setOrigin(0.5, 0);

    const left = slipRows(1, day1);
    const right = slipRows(2, day2);
    const rowH = Math.max(left.length, right.length) > 5 ? 20 : 24;
    drawSlip(this, 14, 52, 234, 'DAY 1 · DUE 11:59', left, { rowH });
    drawSlip(this, 264, 52, 234, 'DAY 2 · IN CLASS', right, { rowH });

    this.drawSurvey(14, 226);

    this.add.text(256, 300, V3.verdictless, labelStyle(13, '#fff5d6', 480)).setOrigin(0.5, 0).setAlign('center');
    this.add
      .text(256, 318, 'Not shown: AI tutors built to teach can help. Survey answers are self-reported.', labelStyle(8, '#bba58a', 480))
      .setOrigin(0.5, 0)
      .setAlign('center');

    hitButton(this, 20, 338, 224, 36, 'Play Again', '', () => {
      audio.play('ui');
      gameStore.reset();
      this.scene.start(SCENE.title);
    }, 5);
    hitButton(this, 268, 338, 224, 36, 'How This Works', '', () => {
      audio.play('ui');
      this.scene.start(SCENE.how);
    }, 5);
    this.cameras.main.fadeIn(prefersReducedMotion() ? 60 : 380, 18, 12, 7);
  }

  private drawSurvey(x: number, y: number): void {
    const g = this.add.graphics();
    g.fillStyle(0x120c07, 1);
    g.fillRect(x, y, 484, 66);
    g.lineStyle(1, 0x6e472b, 1);
    g.strokeRect(x + 0.5, y + 0.5, 483, 65);
    this.add.text(x + 10, y + 5, 'WHAT UMD STUDENTS TOLD US', labelStyle(10, '#ffd97d'));
    LOCAL_STATS.forEach((stat, i) => {
      const yy = y + 22 + i * 20;
      this.add.text(x + 12, yy, stat.figure, labelStyle(13, '#9fc6ff'));
      this.add.text(x + 70, yy + 2, stat.text, labelStyle(10, '#f3e6cf', 404));
    });
  }
}
