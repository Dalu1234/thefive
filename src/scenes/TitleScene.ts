import Phaser from 'phaser';
import { SCENE } from '../config/gameConfig';
import { animKey, setActiveStudent, spriteKey } from '../data/characters';
import { audio } from '../systems/AudioSystem';
import { gameStore, resumeTarget, GameStore } from '../systems/GameState';
import { prefersReducedMotion } from '../systems/motion';
import { plankButton, type PlankButton } from '../ui/buttons';
import { labelStyle, toggleFullscreen } from '../ui/theme';

export class TitleScene extends Phaser.Scene {
  private buttons: PlankButton[] = [];
  private focus = 0;
  private leaving = false;

  constructor() {
    super(SCENE.title);
  }

  create(): void {
    const reduced = prefersReducedMotion();
    this.buttons = [];
    this.focus = 0;
    this.leaving = false;
    this.cameras.main.fadeIn(reduced ? 60 : 500, 36, 24, 16);

    this.add.image(0, 0, 'title-bg').setOrigin(0);
    const sun = this.add.image(372, 196, 'glow').setScale(7).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD);
    if (!reduced) this.tweens.add({ targets: sun, alpha: 0.55, scale: 7.6, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    // After a reload, the title shows the student the saved run belongs to.
    if (!gameStore.meta.started) {
      const save = GameStore.readSave();
      if (save?.meta.started) setActiveStudent(save.meta.student);
    }

    this.spawnClouds(reduced);
    this.buildSign(reduced);
    this.buildCast(reduced);
    this.buildMenu();
    this.buildCorners();
    if (!reduced) {
      this.time.addEvent({ delay: 420, loop: true, callback: () => this.dropLeaf() });
      this.time.addEvent({ delay: 9000, startAt: 5000, loop: true, callback: () => this.squirrelRun() });
    }

    const keys = this.input.keyboard;
    keys?.on('keydown', (event: KeyboardEvent) => {
      if (this.leaving || event.repeat) return;
      if (['ArrowUp', 'KeyW'].includes(event.code)) this.moveFocus(-1);
      else if (['ArrowDown', 'KeyS'].includes(event.code)) this.moveFocus(1);
      else if (['Enter', 'Space', 'KeyE'].includes(event.code)) {
        audio.unlock();
        this.buttons[this.focus]?.press();
      }
    });
  }

  private spawnClouds(reduced: boolean): void {
    const specs: Array<[string, number, number, number]> = [
      ['title-cloud-2', 60, 34, 0.55],
      ['title-cloud-0', 300, 66, 0.85],
      ['title-cloud-1', 430, 22, 0.7],
      ['title-cloud-0', 170, 128, 0.75],
    ];
    for (const [key, x, y, alpha] of specs) {
      const cloud = this.add.image(x, y, key).setAlpha(alpha);
      if (reduced) continue;
      const speed = 0.006 + (y % 7) * 0.0012;
      const drift = (_t: number, dt: number) => {
        cloud.x += dt * speed;
        if (cloud.x - cloud.displayWidth / 2 > 512) cloud.x = -cloud.displayWidth / 2;
      };
      // Scene events outlive a restart; drop this one so old clouds don't pile up.
      this.events.on(Phaser.Scenes.Events.UPDATE, drift);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.UPDATE, drift));
    }
  }

  private buildSign(reduced: boolean): void {
    const sign = this.add.container(256, 18).setDepth(10);
    const ropes = this.add.graphics();
    ropes.fillStyle(0x6b4a2a, 1);
    ropes.fillRect(-134, -40, 3, 48);
    ropes.fillRect(131, -40, 3, 48);
    ropes.fillStyle(0x9a7246, 1);
    for (let y = -40; y < 8; y += 4) {
      ropes.fillRect(-134, y, 3, 1);
      ropes.fillRect(131, y, 3, 1);
    }
    const board = this.add.image(0, 0, 'title-sign').setOrigin(0.5, 0);
    const shadowTitle = this.add.text(2, 58, 'Student Life', labelStyle(36, '#3b2313')).setOrigin(0.5).setAlpha(0.6);
    const title = this.add.text(0, 55, 'Student Life', labelStyle(36, '#fff3d6')).setOrigin(0.5).setStroke('#4a2a14', 8);
    const ribbon = this.add.image(0, 116, 'title-ribbon');
    const sub = this.add.text(0, 114, 'One More Assignment', labelStyle(14, '#fff3d6')).setOrigin(0.5).setStroke('#7a2a24', 4);
    sign.add([ropes, board, shadowTitle, title, ribbon, sub]);

    if (reduced) return;
    sign.y = -140;
    this.tweens.add({
      targets: sign,
      y: 18,
      duration: 900,
      ease: 'Bounce.Out',
      delay: 150,
      onComplete: () => this.tweens.add({ targets: sign, angle: 1.2, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.InOut' }),
    });
    sign.angle = -1.2;
    this.tweens.add({ targets: title, scale: 1.04, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  }

  private buildCast(reduced: boolean): void {
    const shadowA = this.add.ellipse(108, 350, 30, 8, 0x1a1008, 0.3).setDepth(4);
    const shadowB = this.add.ellipse(404, 350, 30, 8, 0x1a1008, 0.3).setDepth(4);
    const player = this.add.sprite(108, 352, spriteKey('ok'), 0).setOrigin(0.5, 1).setScale(2).setDepth(5);
    const friend = this.add.sprite(404, 352, 'friend', 0).setOrigin(0.5, 1).setScale(2).setDepth(5);
    if (this.anims.exists(animKey('ok', 'idle-down'))) player.play(animKey('ok', 'idle-down'));
    if (this.anims.exists('friend-idle')) friend.play('friend-idle');
    void shadowA;
    void shadowB;
    if (reduced) return;
    const emotes = ['emote-note', 'emote-heart', 'emote-sparkle', 'emote-sweat'];
    let turn = 0;
    this.time.addEvent({
      delay: 2600,
      loop: true,
      callback: () => {
        const who = turn % 2 === 0 ? player : friend;
        const key = emotes[turn % emotes.length];
        turn += 1;
        if (!this.textures.exists(key)) return;
        const bubble = this.add.image(who.x + 10, who.y - 88, key).setScale(0).setDepth(6);
        this.tweens.add({ targets: bubble, scale: 2, duration: 220, ease: 'Back.Out' });
        this.tweens.add({ targets: who, y: who.y - 6, duration: 110, yoyo: true });
        this.time.delayedCall(1500, () =>
          this.tweens.add({ targets: bubble, alpha: 0, y: bubble.y - 8, duration: 260, onComplete: () => bubble.destroy() }),
        );
      },
    });
  }

  private buildMenu(): void {
    const save = GameStore.readSave();
    const resume = save ? resumeTarget(save.meta, save.sim) : null;
    const items: Array<[string, () => void]> = [
      [
        resume ? 'New Day' : 'Begin Day 1',
        () => this.leave(SCENE.pick),
      ],
    ];
    if (resume && save) {
      items.push([
        'Continue',
        () => {
          gameStore.restore(save);
          this.leave(resume);
        },
      ]);
    }
    const top = items.length > 1 ? 262 : 284;
    items.forEach(([label, action], i) => {
      const button = plankButton(this, 256, top + i * 42, 184, label, () => {
        if (this.leaving) return;
        audio.unlock();
        action();
      }, 20);
      button.container.on('focus', () => this.setFocus(i));
      this.buttons.push(button);
    });
    this.setFocus(0, true);
  }

  private buildCorners(): void {
    this.add
      .text(504, 376, 'Tap, or WASD + Space', labelStyle(10, '#fff3d6'))
      .setOrigin(1, 1)
      .setStroke('#2b1b10', 3)
      .setDepth(20);

    const chip = (x: number, key: string, onClick: (icon: Phaser.GameObjects.Image) => void) => {
      const back = this.add.rectangle(x, 18, 26, 26, 0x2b1b10, 0.85).setStrokeStyle(2, 0xc89252).setDepth(20);
      const icon = this.add.image(x, 18, key).setDepth(21);
      back.setInteractive({ useHandCursor: true }).setData('ui', true);
      back.on('pointerdown', () => onClick(icon));
      back.on('pointerover', () => back.setFillStyle(0x4a2f1b, 0.95));
      back.on('pointerout', () => back.setFillStyle(0x2b1b10, 0.85));
    };
    chip(456, audio.muted ? 'icon-off' : 'icon-on', (icon) => {
      audio.unlock();
      audio.toggleMute();
      icon.setTexture(audio.muted ? 'icon-off' : 'icon-on');
      audio.play('ui');
    });
    chip(488, 'icon-full', () => {
      audio.unlock();
      toggleFullscreen();
    });
  }

  private setFocus(index: number, silent = false): void {
    if (index !== this.focus && !silent) audio.play('step');
    this.focus = index;
    this.buttons.forEach((button, i) => button.setFocus(i === index));
  }

  private moveFocus(delta: number): void {
    if (this.buttons.length < 2) return;
    this.setFocus((this.focus + delta + this.buttons.length) % this.buttons.length);
  }

  private leave(target: string): void {
    this.leaving = true;
    audio.play('ui');
    const camera = this.cameras.main;
    camera.fadeOut(prefersReducedMotion() ? 80 : 420, 36, 24, 16);
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(target));
  }

  private dropLeaf(): void {
    const key = `mg-leaf-${Phaser.Math.Between(0, 2)}`;
    const startX = Phaser.Math.Between(-20, 500);
    const leaf = this.add.image(startX, -10, key).setScale(Phaser.Math.FloatBetween(1.2, 2)).setDepth(8).setAngle(Phaser.Math.Between(0, 360));
    const fall = Phaser.Math.Between(5200, 8200);
    this.tweens.add({ targets: leaf, y: 400, duration: fall, ease: 'Linear', onComplete: () => leaf.destroy() });
    this.tweens.add({ targets: leaf, x: startX + Phaser.Math.Between(40, 90), duration: fall / 3, yoyo: true, repeat: 2, ease: 'Sine.InOut' });
    this.tweens.add({ targets: leaf, angle: leaf.angle + Phaser.Math.Between(-200, 200), duration: fall });
  }

  private squirrelRun(): void {
    if (!this.textures.exists('mg-squirrel')) return;
    const fromLeft = Math.random() > 0.5;
    const squirrel = this.add.image(fromLeft ? -20 : 532, 236, 'mg-squirrel').setScale(1.5).setDepth(3).setFlipX(!fromLeft);
    this.tweens.add({ targets: squirrel, x: fromLeft ? 532 : -20, duration: 4200, onComplete: () => squirrel.destroy() });
    this.tweens.add({ targets: squirrel, y: 228, duration: 150, yoyo: true, repeat: 13, ease: 'Quad.Out' });
  }
}
