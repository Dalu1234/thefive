import Phaser from 'phaser';
import { SURVEY } from '../config/balanceConfig';
import { SCENE } from '../config/gameConfig';
import { animKey, spriteKey } from '../data/characters';
import { jobOf } from '../data/jobs';
import { LOCAL_STATS, NATIONAL_STATS, THESIS, type Stat } from '../data/research';
import { RoomLighting } from '../art/lighting';
import { audio } from '../systems/AudioSystem';
import { gameStore } from '../systems/GameState';
import { prefersReducedMotion } from '../systems/motion';
import { labelStyle } from '../ui/theme';

/** Weekly class hours for a full course load, shown in the montage. */
const CLASS_HOURS = 15;
const BAR = 30;

/**
 * Opening, played once between picking the job and Monday morning. It frames
 * the artifact: national data on working students, one night in the life,
 * what UMD students told us, the week's hours, then the design question.
 * Skippable at any point. Numbers live in data/research.ts.
 * Everything about the student comes from activeStudent(), so it works for
 * any playable character.
 */
export class PrologueScene extends Phaser.Scene {
  private leaving = false;
  private run = 0;
  private caption!: Phaser.GameObjects.Text;
  private layer!: Phaser.GameObjects.Container;
  private skip!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENE.prologue);
  }

  create(): void {
    this.leaving = false;
    this.run += 1;
    this.cameras.main.setBackgroundColor('#0c0806');
    this.layer = this.add.container(0, 0).setDepth(1);

    // Letterbox bars, caption and skip live above everything else
    this.add.rectangle(256, BAR / 2, 512, BAR, 0x050302).setDepth(50);
    this.add.rectangle(256, 384 - BAR / 2, 512, BAR, 0x050302).setDepth(50);
    this.caption = this.add
      .text(256, 384 - BAR / 2, '', labelStyle(13, '#fff3d6', 470))
      .setOrigin(0.5)
      .setAlign('center')
      .setDepth(51);
    const skip = (this.skip = this.add
      .text(500, BAR / 2, 'Skip ▸', labelStyle(11, '#ffd97d'))
      .setOrigin(1, 0.5)
      .setPadding(6, 2, 6, 2)
      .setDepth(52)
      .setInteractive({ useHandCursor: true }));
    skip.on('pointerover', () => skip.setColor('#fff3d6'));
    skip.on('pointerout', () => skip.setColor('#ffd97d'));
    skip.on('pointerdown', () => this.finish());
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      // Ignore auto-repeat: Space/Enter held from the job screen would skip the whole prologue.
      if (!event.repeat && ['Escape', 'Enter', 'Space'].includes(event.code)) this.finish();
    });

    void this.play(this.run);
  }

  private async play(run: number): Promise<void> {
    const alive = () => !this.leaving && this.run === run && this.scene.isActive();
    const fast = prefersReducedMotion();
    await this.hook(alive, fast);
    if (!alive()) return;
    await this.statDeck(NATIONAL_STATS, null, alive, fast);
    if (!alive()) return;
    await this.nightBefore(alive, fast);
    if (!alive()) return;
    await this.statDeck(LOCAL_STATS, 'We asked working UMD students.', alive, fast);
    if (!alive()) return;
    await this.montage(alive, fast);
    if (!alive()) return;
    await this.titleCard(alive, fast);
    if (alive()) this.finish();
  }

  /** Dim campus backdrop shared by the hook and the stat cards. */
  private backdrop(): void {
    const bg = this.add.image(256, 192, 'title-bg').setDepth(0).setScale(1.04);
    this.add.rectangle(256, 192, 512, 384, 0x120b07, 0.8).setDepth(1);
    if (!prefersReducedMotion()) this.tweens.add({ targets: bg, scale: 1.12, duration: 16000, ease: 'Sine.InOut' });
  }

  /** Opening question over the campus. */
  private async hook(alive: () => boolean, fast: boolean): Promise<void> {
    this.backdrop();
    this.cameras.main.fadeIn(fast ? 60 : 700, 12, 8, 6);
    const kicker = this.add.text(256, 150, 'THE FIVE · UMD', labelStyle(11, '#c9a77a')).setOrigin(0.5).setAlpha(0).setDepth(5);
    const q = this.add
      .text(256, 182, 'Who is college built for?', labelStyle(25, '#fff3d6'))
      .setOrigin(0.5)
      .setStroke('#140b05', 5)
      .setAlpha(0)
      .setDepth(5);
    await this.tween({ targets: kicker, alpha: 1, duration: fast ? 1 : 400 });
    await this.tween({ targets: q, alpha: 1, duration: fast ? 1 : 600 });
    if (!alive()) return;
    await this.wait(fast ? 1000 : 1700);
    if (!alive()) return;
    await this.tween({ targets: [kicker, q], alpha: 0, duration: fast ? 1 : 350 });
  }

  /**
   * One stat at a time: a big figure (counted up when it is a plain number),
   * one line of context, and the source underneath.
   */
  private async statDeck(stats: Stat[], heading: string | null, alive: () => boolean, fast: boolean): Promise<void> {
    if (!alive()) return;
    if (heading) {
      this.clearStage();
      this.backdrop();
      this.cameras.main.fadeIn(fast ? 60 : 400, 12, 8, 6);
    }
    this.say('');
    const head = heading
      ? this.add.text(256, BAR + 26, heading, labelStyle(13, '#c9a77a')).setOrigin(0.5).setDepth(5).setAlpha(0)
      : null;
    if (head) await this.tween({ targets: head, alpha: 1, duration: fast ? 1 : 400 });
    for (const stat of stats) {
      if (!alive()) return;
      const figure = this.add
        .text(256, 140, stat.figure, labelStyle(40, '#ffd97d'))
        .setOrigin(0.5)
        .setStroke('#140b05', 6)
        .setDepth(5)
        .setAlpha(0);
      const text = this.add
        .text(256, 176, stat.text, labelStyle(14, '#fff3d6', 400))
        .setOrigin(0.5, 0)
        .setAlign('center')
        .setLineSpacing(3)
        .setDepth(5)
        .setAlpha(0);
      const source = this.add
        .text(256, 176 + text.height + 14, `Source: ${stat.source}`, labelStyle(10, '#a8957c'))
        .setOrigin(0.5, 0)
        .setDepth(5)
        .setAlpha(0);
      audio.play('pop');
      const count = /^(\d+)(%?)$/.exec(stat.figure);
      if (count && !fast) {
        const n = { v: 0 };
        figure.setText(`0${count[2]}`);
        this.tweens.add({ targets: figure, alpha: 1, duration: 200 });
        await this.tween({
          targets: n,
          v: Number(count[1]),
          duration: 900,
          ease: 'Cubic.Out',
          onUpdate: () => figure.setText(`${Math.round(n.v)}${count[2]}`),
        });
        figure.setText(stat.figure);
      } else {
        figure.setScale(fast ? 1 : 1.4);
        await this.tween({ targets: figure, alpha: 1, scale: 1, duration: fast ? 1 : 320, ease: 'Back.Out' });
      }
      if (!alive()) return;
      await this.tween({ targets: [text, source], alpha: 1, duration: fast ? 1 : 300 });
      if (!alive()) return;
      await this.wait(fast ? 1800 : 2300);
      if (!alive()) return;
      await this.tween({ targets: [figure, text, source], alpha: 0, duration: fast ? 1 : 300 });
      [figure, text, source].forEach((o) => o.destroy());
    }
    if (head) await this.tween({ targets: head, alpha: 0, duration: fast ? 1 : 300 });
    await this.fadeTo(fast ? 80 : 400);
  }

  /** 11:48 PM, home from the shift, one more deadline. */
  private async nightBefore(alive: () => boolean, fast: boolean): Promise<void> {
    const job = jobOf(gameStore.sim.job);
    this.clearStage();
    this.layer = this.add.container(0, 0).setDepth(1);
    const camera = this.cameras.main;
    camera.fadeIn(fast ? 60 : 700, 12, 8, 6);

    const room = this.add.image(0, 0, 'bg-dorm-night').setOrigin(0);
    this.layer.add(room);
    new RoomLighting(this, 'bg-dorm-night', 20);
    this.add.rectangle(256, 192, 512, 384, 0x0b1020, 0.25).setDepth(21);

    const clock = this.add.text(12, BAR / 2, '11:48 PM', labelStyle(14, '#ffd97d')).setOrigin(0, 0.5).setDepth(52);
    const glow = this.add.image(312, 166, softGlow(this)).setTint(0x8fc0ff).setAlpha(0).setScale(1.1, 0.8).setDepth(22).setBlendMode(Phaser.BlendModes.ADD);

    const actor = this.add.sprite(452, 252, spriteKey('tired'), 0).setOrigin(0.5, 1).setDepth(15);
    const shadow = this.add.ellipse(452, 251, 18, 6, 0x000000, 0.35).setDepth(14);
    const follow = () => shadow.setPosition(actor.x, actor.y - 1);
    this.events.on(Phaser.Scenes.Events.UPDATE, follow);
    this.events.once('prologue-clear', () => this.events.off(Phaser.Scenes.Events.UPDATE, follow));

    this.say(`Home from my ${job.shiftName}.`);
    if (fast) {
      actor.setPosition(330, 234);
    } else {
      actor.setFlipX(true);
      if (this.anims.exists(animKey('tired', 'walk-side'))) actor.play(animKey('tired', 'walk-side'));
      await this.tween({ targets: actor, x: 330, y: 234, duration: 1800, ease: 'Sine.InOut' });
      if (!alive()) return;
    }
    // Sits down facing the laptop, back to the camera
    actor.setFlipX(false);
    actor.stop();
    if (this.anims.exists(animKey('tired', 'idle-up'))) actor.play(animKey('tired', 'idle-up'));
    else actor.setFrame(4);
    this.tweens.add({ targets: glow, alpha: 0.55, duration: 500 });
    await this.wait(fast ? 300 : 700);
    if (!alive()) return;

    this.phoneToast('ELMS · Problem Set 2 due 11:59 PM');
    clock.setText('11:49 PM');
    await this.wait(fast ? 1400 : 2200);
    if (!alive()) return;
    this.say('Every night ends like this.');
    await this.wait(fast ? 1000 : 1600);
    if (!alive()) return;
    this.phoneToast('AI · Want me to just write it for you?', 1, 0x9b7bd8);
    clock.setText('11:51 PM');
    this.say('And when the hours run out, there is always a shortcut.');
    await this.wait(fast ? 1600 : 2600);
    if (!alive()) return;
    await this.fadeTo(fast ? 80 : 500);
  }

  /** Beat 2: where the week goes, in three cards and one sum. */
  private async montage(alive: () => boolean, fast: boolean): Promise<void> {
    if (!alive()) return;
    const job = jobOf(gameStore.sim.job);
    this.clearStage();
    this.layer = this.add.container(0, 0).setDepth(1);
    this.add.rectangle(256, 192, 512, 384, 0x1a1008).setDepth(0);
    this.cameras.main.fadeIn(fast ? 60 : 300, 12, 8, 6);
    this.say('');

    const cards = [
      { time: '10:00 AM', title: 'Class', hours: CLASS_HOURS, art: 'bg-class' },
      { time: '2:00 PM', title: job.title, hours: SURVEY.workHoursPerWeek, art: job.workplaceArt ?? 'bg-cafe' },
      { time: '11:00 PM', title: 'Homework', hours: SURVEY.homeworkHoursPerWeek, art: 'bg-dorm-night' },
    ];
    const W = 148;
    const H = 98;
    const top = 92;
    for (const [i, card] of cards.entries()) {
      const x = 20 + i * 164;
      const group = this.add.container(0, fast ? 0 : 16).setDepth(5).setAlpha(0);
      const frame = this.add.graphics();
      frame.fillStyle(0x000000, 0.4);
      frame.fillRect(x + 2, top + 4, W + 8, H + 46);
      frame.fillStyle(0xfff6e5, 1);
      frame.fillRect(x - 4, top - 4, W + 8, H + 46);
      const shot = this.add.image(x, top, card.art).setOrigin(0);
      cover(shot, x, top, W, H);
      const time = this.add.text(x + W / 2, top - 22, card.time, labelStyle(12, '#ffd97d')).setOrigin(0.5, 0);
      const title = this.add.text(x, top + H + 6, card.title, labelStyle(13, '#2b1b10', W));
      const hours = this.add.text(x, top + H + 24, `${card.hours} hrs a week`, labelStyle(11, '#a3402f'));
      group.add([frame, shot, time, title, hours]);
      audio.play('whoosh');
      await this.tween({ targets: group, alpha: 1, y: 0, duration: fast ? 1 : 360, ease: 'Back.Out' });
      if (!alive()) return;
      await this.wait(fast ? 400 : 650);
      if (!alive()) return;
    }

    const total = CLASS_HOURS + SURVEY.workHoursPerWeek + SURVEY.homeworkHoursPerWeek;
    const sum = this.add
      .text(256, 268, '', labelStyle(25, '#fff3d6'))
      .setOrigin(0.5, 0)
      .setStroke('#140b05', 5)
      .setDepth(6);
    const counter = { n: 0 };
    audio.play('drain');
    await this.tween({
      targets: counter,
      n: total,
      duration: fast ? 1 : 1100,
      ease: 'Cubic.Out',
      onUpdate: () => sum.setText(`${Math.round(counter.n)} hours a week`),
    });
    sum.setText(`${total} hours a week`);
    if (!alive()) return;
    this.say('before sleep, meals, or friends.');
    await this.wait(fast ? 1400 : 2200);
    if (!alive()) return;
    await this.fadeTo(fast ? 80 : 500);
  }

  /** Last beat: the morning the player actually plays. */
  private async titleCard(alive: () => boolean, fast: boolean): Promise<void> {
    if (!alive()) return;
    this.clearStage();
    this.say('');
    this.cameras.main.fadeIn(fast ? 60 : 400, 12, 8, 6);
    const question = this.add
      .text(256, 120, THESIS, labelStyle(20, '#fff3d6', 420))
      .setOrigin(0.5)
      .setAlign('center')
      .setLineSpacing(4)
      .setAlpha(0);
    const day = this.add.text(256, 214, 'Monday, 8:00 AM', labelStyle(13, '#ffd97d')).setOrigin(0.5).setAlpha(0);
    const line = this.add
      .text(256, 246, 'One day. Two ways to live it.', labelStyle(25, '#fff3d6'))
      .setOrigin(0.5)
      .setStroke('#4a2a14', 5)
      .setAlpha(0);
    await this.tween({ targets: question, alpha: 1, duration: fast ? 1 : 600 });
    if (!alive()) return;
    await this.wait(fast ? 1400 : 2200);
    if (!alive()) return;
    audio.play('wake');
    this.tweens.add({ targets: question, alpha: 0.45, duration: 400 });
    await this.tween({ targets: day, alpha: 1, duration: fast ? 1 : 400 });
    await this.tween({ targets: line, alpha: 1, duration: fast ? 1 : 600 });
    if (!alive()) return;
    await this.wait(fast ? 1200 : 2000);
  }

  /** Removes everything except the letterbox, caption, clock slot and skip. */
  private clearStage(): void {
    this.events.emit('prologue-clear');
    this.children.list
      .filter((o) => (o as unknown as { depth: number }).depth < 50 || (o as unknown as { depth: number }).depth === 52 && o !== this.skip)
      .forEach((o) => o.destroy());
  }

  private say(text: string): void {
    this.caption.setText(text);
    if (text && !prefersReducedMotion()) {
      this.caption.setAlpha(0);
      this.tweens.add({ targets: this.caption, alpha: 1, duration: 250 });
    }
  }

  private phoneToast(text: string, slot = 0, edge = 0xd94b43): void {
    audio.play('notify');
    const box = this.add.container(520, BAR + 10 + slot * 34).setDepth(40);
    const g = this.add.graphics();
    g.fillStyle(0x140b05, 0.4);
    g.fillRect(2, 2, 232, 28);
    g.fillStyle(0x2e3846, 1);
    g.fillRect(0, 0, 232, 28);
    g.fillStyle(edge, 1);
    g.fillRect(0, 0, 4, 28);
    const icon = this.add.image(17, 14, 'mg-phone').setScale(1.2);
    const label = this.add.text(32, 14, text, labelStyle(10, '#f2f6ff', 196)).setOrigin(0, 0.5);
    box.add([g, icon, label]);
    this.tweens.add({ targets: box, x: 268, duration: prefersReducedMotion() ? 1 : 280, ease: 'Cubic.Out' });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(ms, resolve));
  }

  private tween(config: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return new Promise((resolve) => {
      this.tweens.add({ ...config, onComplete: () => resolve() });
    });
  }

  private fadeTo(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const camera = this.cameras.main;
      camera.fadeOut(ms, 12, 8, 6);
      camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => resolve());
    });
  }

  private finish(): void {
    if (this.leaving) return;
    this.leaving = true;
    audio.unlock();
    const camera = this.cameras.main;
    camera.resetFX();
    camera.fadeOut(prefersReducedMotion() ? 80 : 420, 12, 8, 6);
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(SCENE.dorm));
  }
}

/** Scale and crop an image so it fills a w×h box, like CSS object-fit: cover. */
function cover(image: Phaser.GameObjects.Image, x: number, y: number, w: number, h: number): void {
  const scale = Math.max(w / image.width, h / image.height);
  const cw = w / scale;
  const ch = h / scale;
  const cx = (image.width - cw) / 2;
  const cy = (image.height - ch) / 2;
  image.setScale(scale).setCrop(cx, cy, cw, ch).setPosition(x - cx * scale, y - cy * scale);
}

/** A soft round light, made once and shared. */
function softGlow(scene: Phaser.Scene): string {
  const key = 'fx-prologue-glow';
  if (scene.textures.exists(key)) return key;
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  scene.textures.addCanvas(key, canvas);
  return key;
}
