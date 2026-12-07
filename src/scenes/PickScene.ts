import Phaser from 'phaser';
import { SCENE } from '../config/gameConfig';
import { CHARACTER_ORDER, CHARACTERS, activeStudent, animKeyFor, setActiveStudent, sheetKeyFor } from '../data/characters';
import { audio } from '../systems/AudioSystem';
import { prefersReducedMotion } from '../systems/motion';
import { panel, plankButton, type PlankButton } from '../ui/buttons';
import { labelStyle } from '../ui/theme';

const CARD_H = 228;
const CARD_Y = 56;
/** Two cards sit wide apart; three or four share the width, 14 px in from each edge. */
const MARGIN = 14;

interface Layout {
  w: number;
  /** Left edge of each card, in CHARACTER_ORDER. */
  xs: number[];
  /** Thickness of the selection ring around a card (it must fit in the gap). */
  ring: number;
  nameSize: number;
}

function layoutFor(n: number): Layout {
  const gap = n <= 2 ? 28 : 12;
  const w = n <= 2 ? 196 : Math.floor((512 - MARGIN * 2 - gap * (n - 1)) / n);
  const total = w * n + gap * (n - 1);
  const x0 = Math.round((512 - total) / 2);
  return { w, xs: Array.from({ length: n }, (_, i) => x0 + i * (w + gap)), ring: n <= 2 ? 8 : 6, nameSize: n >= 4 ? 18 : n === 3 ? 20 : 22 };
}

interface Card {
  id: string;
  sprite: Phaser.GameObjects.Sprite;
  name: Phaser.GameObjects.Text;
  frame: Phaser.GameObjects.Graphics;
}

/**
 * Who you play: the students side by side, idling. Click or tap one, or
 * Left/Right (A/D, or the card's number key), then Space/Enter. The choice goes to
 * setActiveStudent, and the run's save remembers it.
 */
export class PickScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private button!: PlankButton;
  private leaving = false;
  private layout: Layout = layoutFor(2);

  constructor() {
    super(SCENE.pick);
  }

  create(): void {
    this.leaving = false;
    this.cards = [];
    const ids = CHARACTER_ORDER.filter((id) => CHARACTERS[id]);
    this.selected = Math.max(0, ids.indexOf(activeStudent().id as (typeof ids)[number]));
    this.cameras.main.fadeIn(prefersReducedMotion() ? 60 : 400, 36, 24, 16);
    this.add.image(0, 0, 'title-bg').setOrigin(0);
    this.add.rectangle(256, 192, 512, 384, 0x1a1008, 0.6);

    this.add.text(256, 24, 'Whose Monday is it?', labelStyle(20, '#fff3d6')).setOrigin(0.5).setStroke('#4a2a14', 6);

    this.layout = layoutFor(ids.length);
    ids.forEach((id, i) => this.buildCard(id, this.layout.xs[i], i));

    this.button = plankButton(this, 256, 330, 200, '', () => this.choose(), 20);
    this.button.setFocus(true);
    this.add
      .text(256, 362, `◂ ▸ or 1–${ids.length} to switch   ·   Space to choose`, labelStyle(10, '#fff3d6'))
      .setOrigin(0.5)
      .setStroke('#2b1b10', 3);

    const back = this.add
      .text(12, 12, '◂ Back', labelStyle(10, '#ffd97d'))
      .setPadding(6, 2, 6, 2)
      .setBackgroundColor('#3b2414')
      .setInteractive({ useHandCursor: true });
    back.on('pointerdown', () => this.leave(SCENE.title));

    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      // Auto-repeat from the title's Space/Enter would skip the pick.
      if (this.leaving || event.repeat) return;
      const n = this.cards.length;
      if (['ArrowLeft', 'KeyA', 'ArrowUp', 'KeyW'].includes(event.code)) this.select((this.selected + n - 1) % n);
      else if (['ArrowRight', 'KeyD', 'ArrowDown', 'KeyS'].includes(event.code)) this.select((this.selected + 1) % n);
      else if (/^(Digit|Numpad)[1-9]$/.test(event.code)) {
        const i = Number(event.code.slice(-1)) - 1;
        if (i < n) this.select(i);
      } else if (['Enter', 'Space', 'KeyE'].includes(event.code)) {
        audio.unlock();
        this.button.press();
      } else if (event.code === 'Escape') this.leave(SCENE.title);
    });
    this.select(this.selected, true);
  }

  private buildCard(id: string, x: number, index: number): void {
    const student = CHARACTERS[id];
    const CARD_W = this.layout.w;
    // Selection frame sits behind the panel and shows around its edge.
    const frame = this.add.graphics().setDepth(4);
    panel(this, x, CARD_Y, CARD_W, CARD_H, 5);
    const cx = x + CARD_W / 2;

    // A little stage: warm floor strip and a soft shadow under the feet
    const stage = this.add.graphics().setDepth(6);
    stage.fillStyle(0xf3e3c6, 1);
    stage.fillRect(x + 8, CARD_Y + 30, CARD_W - 16, 132);
    stage.fillStyle(0xe8d4b4, 1);
    stage.fillRect(x + 8, CARD_Y + 134, CARD_W - 16, 28);
    stage.fillStyle(0xd9bf98, 1);
    stage.fillRect(x + 8, CARD_Y + 134, CARD_W - 16, 1);
    this.add.ellipse(cx, CARD_Y + 152, 44, 10, 0x1a1008, 0.25).setDepth(6);

    const sprite = this.add.sprite(cx, CARD_Y + 154, sheetKeyFor(id, 'ok'), 0).setOrigin(0.5, 1).setScale(3).setDepth(7);
    const idle = animKeyFor(id, 'ok', 'idle-down');
    if (this.anims.exists(idle)) sprite.play({ key: idle, startFrame: index % 2 });

    this.add.text(x + 12, CARD_Y + 8, `${index + 1}`, labelStyle(12, '#a3772f')).setDepth(7);
    const name = this.add.text(cx, CARD_Y + 176, student.name, labelStyle(this.layout.nameSize, '#7a4424')).setOrigin(0.5).setDepth(7);
    // Narrow cards put the year and the course on their own lines
    const info = CARD_W < 180 ? `${student.year}\n${student.course}` : `${student.year} · ${student.course}`;
    this.add
      .text(cx, CARD_Y + 204, info, labelStyle(10, '#6e472b', CARD_W - 20))
      .setOrigin(0.5)
      .setAlign('center')
      .setDepth(7);

    const hit = this.add.rectangle(cx, CARD_Y + CARD_H / 2, CARD_W, CARD_H, 0xffffff, 0.001).setDepth(8);
    hit.setInteractive({ useHandCursor: true }).setData('ui', true);
    hit.on('pointerdown', () => {
      audio.unlock();
      if (this.selected === index) this.button.press();
      else this.select(index);
    });
    this.cards.push({ id, sprite, name, frame });
  }

  private select(index: number, silent = false): void {
    if (!silent && index !== this.selected) audio.play('step');
    this.selected = index;
    const reduced = prefersReducedMotion();
    this.cards.forEach((card, i) => {
      const on = i === index;
      const x = this.layout.xs[i];
      const { w, ring: r } = this.layout;
      card.frame.clear();
      if (on) {
        // Gold ring around the chosen card, like the job picker's highlighted row
        card.frame.fillStyle(0x2b1b10, 1);
        card.frame.fillRect(x - r, CARD_Y - r, w + r * 2, CARD_H + r * 2);
        // the panel's own border covers the inner 3 px, so a thin ring keeps a 1 px dark edge
        const d = r >= 8 ? 2 : 1;
        card.frame.fillStyle(0xffd97d, 1);
        card.frame.fillRect(x - r + d, CARD_Y - r + d, w + (r - d) * 2, CARD_H + (r - d) * 2);
      }
      card.sprite.setAlpha(on ? 1 : 0.55);
      card.name.setColor(on ? '#7a4424' : '#a88a6c');
      const idle = animKeyFor(card.id, 'ok', 'idle-down');
      const happy = animKeyFor(card.id, 'ok', 'react');
      const key = on && !silent ? happy : idle;
      if (this.anims.exists(key) && card.sprite.anims.currentAnim?.key !== key) card.sprite.play(key);
      if (on && !silent) {
        // A short wave, then back to idling
        this.time.delayedCall(900, () => {
          if (this.selected === i && card.sprite.active && this.anims.exists(idle)) card.sprite.play(idle);
        });
        if (!reduced) this.tweens.add({ targets: card.sprite, y: CARD_Y + 148, duration: 110, yoyo: true, ease: 'Quad.Out' });
      }
    });
    const name = CHARACTERS[this.cards[index].id].name;
    const label = this.button.container.list[1] as Phaser.GameObjects.Text;
    label.setText(`Play as ${name}`);
  }

  private choose(): void {
    if (this.leaving) return;
    audio.unlock();
    setActiveStudent(this.cards[this.selected].id);
    this.leave(SCENE.intro);
  }

  private leave(target: string): void {
    if (this.leaving) return;
    this.leaving = true;
    audio.play('ui');
    const camera = this.cameras.main;
    camera.fadeOut(prefersReducedMotion() ? 80 : 420, 36, 24, 16);
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(target));
  }
}
