import Phaser from 'phaser';
import { CREAM, INK, labelStyle } from './theme';

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, depth = 5): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(depth);
  // Drop shadow
  g.fillStyle(0x140c06, 0.38);
  g.fillRect(x, y + 3, w + 4, h + 4);
  // Outer dark wood border
  g.fillStyle(0x2b1b10, 1);
  g.fillRect(x - 3, y - 3, w + 6, h + 6);
  // Warm amber wood bevel
  g.fillStyle(0x8f5834, 1);
  g.fillRect(x - 1, y - 1, w + 2, h + 2);
  // Inner parchment body
  g.fillStyle(0xfff6e5, 1);
  g.fillRect(x + 1, y + 1, w - 2, h - 2);
  // Top highlight strip
  g.fillStyle(0xffffff, 0.65);
  g.fillRect(x + 2, y + 2, w - 4, 2);
  // Corner brass rivets
  g.fillStyle(0xd99b4e, 1);
  g.fillRect(x + 2, y + 2, 2, 2);
  g.fillRect(x + w - 4, y + 2, 2, 2);
  g.fillRect(x + 2, y + h - 4, 2, 2);
  g.fillRect(x + w - 4, y + h - 4, 2, 2);
  return g;
}

export function hitButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  detail: string,
  onClick: () => void,
  depth = 20,
): Phaser.GameObjects.Container {
  const shadow = scene.add.rectangle(x + w / 2 + 1, y + h / 2 + 2, w, h, 0x1a1008, 0.45);
  const button = scene.add
    .rectangle(x + w / 2, y + h / 2, w, h, 0xfcecd2)
    .setStrokeStyle(2, 0x3b2313)
    .setInteractive({ useHandCursor: true });
  button.setData('ui', true);
  const highlight = scene.add.rectangle(x + w / 2, y + 3, w - 4, 2, 0xffffff, 0.7);
  button.on('pointerover', () => {
    button.setFillStyle(0xffe7ab);
    button.setStrokeStyle(2, 0x8f4722);
  });
  button.on('pointerout', () => {
    button.setFillStyle(0xfcecd2);
    button.setStrokeStyle(2, 0x3b2313);
  });
  button.on('pointerdown', () => onClick());
  const titleText = scene.add.text(
    x + 12,
    y + (detail ? 6 : Math.max(6, Math.floor((h - 15) / 2))),
    title,
    labelStyle(detail ? 12 : 13, INK, w - 24),
  );
  const parts: Phaser.GameObjects.GameObject[] = [shadow, button, highlight, titleText];
  if (detail) {
    parts.push(scene.add.text(x + 12, y + 23, detail, labelStyle(9, '#6e472b', w - 24)));
  }
  return scene.add.container(0, 0, parts).setDepth(depth);
}

export interface PlankButton {
  container: Phaser.GameObjects.Container;
  setFocus(focused: boolean): void;
  press(): void;
}

/** Chunky wooden plank button with a hover lift and a bouncing pointer arrow. */
export function plankButton(
  scene: Phaser.Scene,
  cx: number,
  cy: number,
  w: number,
  label: string,
  onClick: () => void,
  depth = 20,
): PlankButton {
  const h = 30;
  const g = scene.add.graphics();
  const draw = (lit: boolean) => {
    g.clear();
    g.fillStyle(0x140c06, 0.4);
    g.fillRect(-w / 2 + 2, -h / 2 + 4, w, h);
    g.fillStyle(0x2b1b10, 1);
    g.fillRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4);
    g.fillStyle(lit ? 0xd08a45 : 0xb8743a, 1);
    g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle(lit ? 0xf0bc78 : 0xd9a066, 1);
    g.fillRect(-w / 2, -h / 2, w, 3);
    g.fillStyle(0x8f5834, 1);
    g.fillRect(-w / 2, h / 2 - 3, w, 3);
    g.fillStyle(lit ? 0xb8743a : 0x9e5f2c, 1);
    for (const [gx, gy, gw] of [
      [-w / 2 + 14, -4, 26],
      [w / 2 - 52, 5, 34],
      [-12, -7, 18],
    ]) {
      g.fillRect(gx, gy, gw, 1);
    }
    g.fillStyle(0xe8d4b4, 1);
    g.fillRect(-w / 2 + 5, -2, 3, 3);
    g.fillRect(w / 2 - 8, -2, 3, 3);
  };
  draw(false);
  const text = scene.add.text(0, -1, label, labelStyle(15, '#fff3d6')).setOrigin(0.5).setStroke('#3b2313', 4);
  const arrow = scene.add.text(-w / 2 - 14, -1, '▶', labelStyle(14, '#ffd152')).setOrigin(0.5).setStroke('#2b1b10', 4).setVisible(false);
  const hit = scene.add.rectangle(0, 0, w + 4, h + 4, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
  hit.setData('ui', true);
  const container = scene.add.container(cx, cy, [g, text, arrow, hit]).setDepth(depth);
  let arrowTween: Phaser.Tweens.Tween | null = null;

  const setFocus = (focused: boolean) => {
    draw(focused);
    arrow.setVisible(focused);
    container.y = focused ? cy - 2 : cy;
    arrowTween?.stop();
    arrowTween = null;
    arrow.x = -w / 2 - 14;
    if (focused) arrowTween = scene.tweens.add({ targets: arrow, x: arrow.x + 4, duration: 320, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  };
  const press = () => {
    scene.tweens.add({ targets: container, scaleX: 0.96, scaleY: 0.9, duration: 60, yoyo: true, onComplete: () => onClick() });
  };
  hit.on('pointerover', () => container.emit('focus'));
  hit.on('pointerout', () => setFocus(false));
  hit.on('pointerdown', press);
  return { container, setFocus, press };
}

export function creamColor(): string {
  return CREAM;
}
