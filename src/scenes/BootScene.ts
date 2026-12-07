import Phaser from 'phaser';
import { generateArt } from '../art/generateArt';
import { SCENE } from '../config/gameConfig';
import { FONT_CUTS } from '../ui/theme';

export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENE.boot);
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#241c17');
    this.add.text(24, 24, 'Setting up the day...', {
      fontFamily: 'Courier New, Courier, monospace',
      fontSize: '14px',
      color: '#f6efe2',
    });
    void this.boot();
  }

  private async boot(): Promise<void> {
    try {
      await Promise.race([
        Promise.all(FONT_CUTS.map((cut) => document.fonts.load(`${cut.px}px "${cut.family}"`, 'Aa 0123456789'))),
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);
    } catch {
      /* fall back to system fonts */
    }
    try {
      generateArt(this);
      this.scene.start(SCENE.title);
    } catch (error) {
      const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
      this.add.text(16, 60, message, {
        fontFamily: 'Courier New, Courier, monospace',
        fontSize: '11px',
        color: '#f6efe2',
        wordWrap: { width: 480 },
      });
    }
  }
}
