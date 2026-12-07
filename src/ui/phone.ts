import Phaser from 'phaser';
import type { NoticeApp } from '../data/notifications';
import { prefersReducedMotion } from '../systems/motion';
import { filmStyle } from './theme';

/** Same card as the breakdown's phone (BreakdownScene.card), sized for play. */
const W = 196;
const ICON = 16;

/**
 * A small app icon, drawn: the breakdown's three (Messages green, the course
 * portal red, work grey) plus financial aid, the bank and campus mail.
 */
export function drawAppIcon(g: Phaser.GameObjects.Graphics, app: NoticeApp, x: number, y: number): void {
  const s = ICON;
  const fill: Record<NoticeApp, number> = {
    messages: 0x30c254,
    elms: 0xd0202e,
    work: 0x6b6f78,
    fafsa: 0x1f5fbf,
    bank: 0x0f7a66,
    mail: 0xe2a31b,
  };
  g.fillStyle(fill[app], 1);
  g.fillRoundedRect(x, y, s, s, 4);
  g.fillStyle(0xffffff, 1);
  if (app === 'messages') {
    g.fillEllipse(x + s / 2, y + s / 2 - 0.5, 10, 8);
    g.fillTriangle(x + 4, y + 11, x + 6.5, y + 9.5, x + 3, y + 13);
  } else if (app === 'elms') {
    // A stylised portal mark: a ring of dots.
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      g.fillCircle(x + s / 2 + Math.cos(a) * 4.6, y + s / 2 + Math.sin(a) * 4.6, 1.1);
    }
  } else if (app === 'work') {
    // A briefcase.
    g.fillRoundedRect(x + 3.5, y + 6, 9, 6.5, 1.2);
    g.lineStyle(1.2, 0xffffff, 1);
    g.strokeRect(x + 6, y + 4, 4, 2.2);
  } else if (app === 'fafsa') {
    // A form with a folded corner and a seal: paperwork.
    g.fillRect(x + 4, y + 3, 7, 10);
    g.fillTriangle(x + 11, y + 3, x + 11, y + 6, x + 14, y + 6);
    g.fillRect(x + 11, y + 6, 1.5, 7);
    g.fillStyle(fill.fafsa, 1);
    for (const ly of [6, 8, 10]) g.fillRect(x + 5.5, y + ly, 4.5, 0.9);
    g.fillStyle(0xffd34d, 1);
    g.fillCircle(x + 11, y + 12, 2);
  } else if (app === 'bank') {
    // Columns under a pediment.
    g.fillTriangle(x + 2.5, y + 6.5, x + 8, y + 2.5, x + 13.5, y + 6.5);
    for (const cx of [4, 7, 10]) g.fillRect(x + cx, y + 7.5, 2, 5);
    g.fillRect(x + 2.5, y + 12.5, 11, 1.5);
  } else {
    // An envelope.
    g.fillRect(x + 2.5, y + 4.5, 11, 7.5);
    g.lineStyle(1, fill.mail, 1);
    g.lineBetween(x + 2.5, y + 4.5, x + 8, y + 9);
    g.lineBetween(x + 13.5, y + 4.5, x + 8, y + 9);
  }
}

/**
 * One phone notification sliding down under the HUD, left side (the right is
 * where the game's own toasts go). It stays long enough to read, then slides
 * away. Returns how long it is on screen, in ms.
 */
export function showNoticeCard(scene: Phaser.Scene, app: NoticeApp, from: string, text: string): number {
  const reduced = prefersReducedMotion();
  const x = 8;
  const top = 54;
  const body = scene.add.text(28, 18, text, filmStyle(8, '#ececee', 400, W - 38)).setOrigin(0, 0);
  const h = Math.max(36, 18 + body.height + 8);
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.25);
  g.fillRoundedRect(1, 2, W, h, 9);
  g.fillStyle(0x1b1b1e, 0.9);
  g.fillRoundedRect(0, 0, W, h, 9);
  g.lineStyle(0.6, 0xffffff, 0.12);
  g.strokeRoundedRect(0.3, 0.3, W - 0.6, h - 0.6, 9);
  drawAppIcon(g, app, 7, 7);
  const who = scene.add.text(28, 6.5, from, filmStyle(8.5, '#ffffff', 600)).setOrigin(0, 0);
  const when = scene.add.text(W - 9, 7, 'now', filmStyle(6.5, '#8e8e93')).setOrigin(1, 0);
  const card = scene.add.container(x, top - 10, [g, who, when, body]).setDepth(246).setScrollFactor(0).setAlpha(0);
  // Long enough to read: a beat, plus time per character.
  const hold = Math.min(6000, 2600 + text.length * 32);
  scene.tweens.add({ targets: card, y: top, alpha: 1, duration: reduced ? 1 : 300, ease: 'Back.Out' });
  scene.tweens.add({
    targets: card,
    alpha: 0,
    x: reduced ? x : x - 24,
    delay: hold,
    duration: reduced ? 200 : 320,
    ease: 'Sine.In',
    onComplete: () => card.destroy(),
  });
  return hold + 320;
}
