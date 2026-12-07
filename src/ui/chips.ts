import Phaser from 'phaser';
import { labelStyle } from './theme';

const ICONS: Record<string, string> = { energy: 'icon-bolt', wellbeing: 'icon-heart', 'free time': 'icon-clock', learning: 'icon-learn' };

/**
 * Turns "+10 Energy · -5 Wellbeing" into icon + coloured number chips: gains green,
 * costs red, so an effect can be read at a glance.
 */
export function effectChips(scene: Phaser.Scene, preview: string, x: number, y: number): Phaser.GameObjects.GameObject[] {
  const out: Phaser.GameObjects.GameObject[] = [];
  let cx = x;
  preview.split(' · ').forEach((raw, i) => {
    const part = raw.trim();
    if (!part) return;
    if (i > 0) {
      // A quiet dot between effects, so "1 hr 30 · home by 10:30" doesn't read as one phrase.
      const dot = scene.add.text(cx + 1, y, '·', labelStyle(11, '#b39373'));
      out.push(dot);
      cx = dot.x + dot.width + 6;
    }
    const match = /^([+\-−]\d+)\s+(.+)$/.exec(part);
    const icon = match ? ICONS[match[2].toLowerCase()] : undefined;
    if (!match || !icon) {
      const plain = scene.add.text(cx, y, part, labelStyle(11, '#6e472b'));
      out.push(plain);
      cx += plain.width + 6;
      return;
    }
    const gain = match[1].startsWith('+');
    const image = scene.add.image(cx, y + 6, icon).setOrigin(0, 0.5);
    const amount = scene.add.text(cx + image.width + 3, y, match[1], labelStyle(11, gain ? '#2f7d3a' : '#b5352e'));
    const label = scene.add.text(amount.x + amount.width + 4, y, match[2], labelStyle(11, '#6e472b'));
    out.push(image, amount, label);
    cx = label.x + label.width + 6;
  });
  return out;
}
