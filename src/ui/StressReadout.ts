import Phaser from 'phaser';
import { STRESS, stressLook } from '../config/balanceConfig';
import { audio } from '../systems/AudioSystem';
import { announce, prefersReducedMotion } from '../systems/motion';
import { labelStyle } from './theme';

const DEPTH = 245;

/**
 * STRESS, as a number that is only there when it moves. It slams onto the
 * screen, counts from the old value to the new one, and goes. How loud it is
 * depends on where it lands:
 *
 * - under 50%: a small plate in the bottom-left corner;
 * - 50–79%: a tilted slab off-centre, bigger, with a shake, a heartbeat and the music dipping;
 * - 80% and up: the whole screen, the number torn into bands that won't line up, flickering.
 *
 * A fall (food, Maya) shows small and cool in the corner. At 100% it does not
 * leave: it is the first frame of the breakdown. Reduced motion keeps the
 * shapes and the count, without shake, flicker or tearing jitter.
 */
export class StressReadout {
  private root?: Phaser.GameObjects.Container;
  private jitter?: Phaser.Time.TimerEvent;
  private unduck?: Phaser.Time.TimerEvent;
  private ducked = false;
  private counter?: Phaser.Tweens.Tween;
  private final = false;

  constructor(
    private scene: Phaser.Scene,
    /** Asked before the music comes back up: a mini-game may have ducked it meanwhile. */
    private canUnduck: () => boolean = () => true,
  ) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.clear();
      // Leaving the room mid-readout must not leave the next room's music ducked (the breakdown ducks its own).
      if (this.ducked && !this.final) audio.duckMusic(false);
      this.ducked = false;
    });
  }

  get showing(): boolean {
    return Boolean(this.root);
  }

  /**
   * Shows stress moving from `from` to `to`. `final` holds it on screen (the breakdown takes over).
   * `top` puts the corner plate under the HUD instead of the bottom (a dialogue box is down there).
   */
  show(from: number, to: number, final = false, top = false): void {
    this.clear();
    this.final = final;
    const rising = to >= from;
    announce(`Stress ${to} percent.`);
    if (!rising) return this.calm(from, to, true, top);
    const tier = final ? 'overload' : stressLook(from, to);
    if (tier === 'calm') this.calm(from, to, false, top);
    else if (tier === 'strained') this.strained(from, to);
    else this.overload(from, to, final);
  }

  clear(): void {
    this.jitter?.remove(false);
    this.jitter = undefined;
    this.counter?.remove();
    this.counter = undefined;
    if (this.root?.active) {
      this.scene.tweens.killTweensOf(this.root);
      this.root.destroy();
    }
    this.root = undefined;
  }

  /* ------------------------------------------------------------ the three looks */

  /** Small and clean: the corner. Also how a fall shows, in a cooler colour. */
  private calm(from: number, to: number, falling: boolean, top: boolean): void {
    const s = this.scene;
    const reduced = prefersReducedMotion();
    // Already in the red, a small rise still shows small, but hot.
    const hot = !falling && to >= STRESS.strained;
    const label = s.add.text(7, -9, 'STRESS', labelStyle(10, falling ? '#9fd8cc' : hot ? '#ff9a7a' : '#e8d4b4')).setOrigin(0, 0.5);
    const num = s.add.text(label.width + 12, -9, `${from}%`, labelStyle(15, falling ? '#bff2e6' : hot ? '#ffd2c2' : '#fff8eb')).setOrigin(0, 0.5);
    const w = label.width + 12 + 34;
    const g = s.add.graphics();
    g.fillStyle(0x140b05, 0.82);
    g.fillRect(0, -18, w, 18);
    g.fillStyle(falling ? 0x4fb3a0 : hot ? 0xe0503a : 0xd99b4e, 1);
    g.fillRect(0, -18, 2, 18);
    const y = top ? 74 : 376;
    const root = this.mount(s.add.container(8, y, [g, label, num]));
    root.setAlpha(0);
    if (!reduced) root.y += 6;
    s.tweens.add({ targets: root, alpha: 1, y, duration: reduced ? 1 : 140, ease: 'Cubic.Out' });
    this.count(num, from, to, 280, 60);
    this.leave(root, 280 + 60 + 650, 260);
    if (!falling) audio.stressSting(0, from, to, 0.06, 0.28);
  }

  /** Bigger, off-centre, tilted: the slab. A shake, a thud, the music dips. */
  private strained(from: number, to: number): void {
    const s = this.scene;
    const reduced = prefersReducedMotion();
    const heat = Phaser.Math.Clamp((to - 50) / 30, 0, 1);
    const color = Phaser.Display.Color.Interpolate.ColorWithColor(
      Phaser.Display.Color.ValueToColor(0xffc061),
      Phaser.Display.Color.ValueToColor(0xff5a3c),
      100,
      heat * 100,
    );
    const hex = `#${Phaser.Display.Color.GetColor(color.r, color.g, color.b).toString(16).padStart(6, '0')}`;
    const g = s.add.graphics();
    // A slanted slab with a hazard edge: ticks like a gauge rule that ran out of room.
    g.fillStyle(0x000000, 0.35);
    g.fillPoints([new Phaser.Math.Vector2(-74, -34), new Phaser.Math.Vector2(92, -38), new Phaser.Math.Vector2(80, 40), new Phaser.Math.Vector2(-86, 44)], true);
    g.fillStyle(0x160906, 0.9);
    g.fillPoints([new Phaser.Math.Vector2(-78, -38), new Phaser.Math.Vector2(88, -42), new Phaser.Math.Vector2(76, 36), new Phaser.Math.Vector2(-90, 40)], true);
    g.fillStyle(Phaser.Display.Color.GetColor(color.r, color.g, color.b), 1);
    for (let i = 0; i < 14; i += 1) {
      const x = -84 + i * 12;
      g.fillPoints([new Phaser.Math.Vector2(x, 30), new Phaser.Math.Vector2(x + 6, 30), new Phaser.Math.Vector2(x + 2, 36), new Phaser.Math.Vector2(x - 4, 36)], true);
    }
    const label = s.add.text(-70, -28, 'STRESS', labelStyle(18, hex)).setOrigin(0, 0);
    const num = s.add.text(-70, -8, `${from}%`, labelStyle(40, '#fff3e0')).setOrigin(0, 0).setStroke('#160906', 4);
    num.setShadow(3, 3, hex, 0, false, true);
    const x = 172 + Phaser.Math.Between(-12, 12);
    const root = this.mount(s.add.container(x, 172, [g, label, num]));
    root.setRotation(-0.07);
    if (reduced) {
      root.setAlpha(0);
      s.tweens.add({ targets: root, alpha: 1, duration: 120 });
    } else {
      // The slam: in big, lands hard.
      root.setScale(1.7).setAlpha(0);
      s.tweens.add({
        targets: root,
        scale: 1,
        alpha: 1,
        duration: 150,
        ease: 'Quad.In',
        onComplete: () => s.cameras.main.shake(170, 0.004),
      });
    }
    audio.stressSting(1, from, to, 0.15, 0.36);
    this.duck(0.12, 1300);
    this.count(num, from, to, 360, 150);
    this.leave(root, 150 + 560 + 600, 300);
  }

  /** The whole screen: dark red, the number torn into bands, flicker. */
  private overload(from: number, to: number, final: boolean): void {
    const s = this.scene;
    // The breakdown climbs the whole way, point by point, speeding up into 100: a big last hit
    // (a failed mini-game at 80%) still reads as a climb, not a cut.
    const countMs = StressReadout.countMs(from, to, final);
    const reduced = prefersReducedMotion();
    const veil = s.add.rectangle(256, 192, 512, 384, 0x1d0306, 1).setAlpha(0.6);
    const bands = s.add.graphics();
    const label = s.add.text(256, 112, 'S T R E S S', labelStyle(25, '#ff8f80')).setOrigin(0.5);
    // The number is built once, then shown as horizontal strips of itself that don't line up.
    // Drawn at 80 px (twice the 40 px cut's own size), not scaled up, so it stays sharp.
    const base = labelStyle(40, '#ffffff');
    const style: Phaser.Types.GameObjects.Text.TextStyle = { ...base, fontSize: '80px', metrics: { ascent: 56, descent: 12, fontSize: 68 } };
    const strips = 5;
    const SCALE = 1;
    const ghostR = s.add.text(0, 0, `${from}%`, { ...style, color: '#ff2a4d' }).setOrigin(0.5).setScale(SCALE).setAlpha(0.7).setStroke('#ff2a4d', 3);
    const ghostC = s.add.text(0, 0, `${from}%`, { ...style, color: '#2ad9e8' }).setOrigin(0.5).setScale(SCALE).setAlpha(0.55).setStroke('#2ad9e8', 3);
    if (!reduced) {
      ghostR.setBlendMode(Phaser.BlendModes.ADD);
      ghostC.setBlendMode(Phaser.BlendModes.ADD);
    }
    const slices: Phaser.GameObjects.Text[] = [];
    for (let i = 0; i < strips; i += 1) slices.push(s.add.text(0, 0, `${from}%`, style).setOrigin(0.5).setScale(SCALE).setStroke('#1d0306', 3));
    // Crops are in texture pixels (text renders at TEXT_RES), so they come from the frame itself.
    const crop = () =>
      slices.forEach((t, i) => {
        const fw = t.frame.realWidth;
        const fh = t.frame.realHeight;
        const y0 = Math.floor((fh * i) / strips);
        const y1 = Math.floor((fh * (i + 1)) / strips);
        t.setCrop(0, y0, fw, y1 - y0);
      });
    crop();
    const numberBox = s.add.container(256, 196, [ghostR, ghostC, ...slices]);
    const root = this.mount(s.add.container(0, 0, [veil, bands, label, numberBox]));
    const offsets = [-7, 5, -3, 9, -5];
    const tear = (wild: number) => {
      slices.forEach((t, i) => t.setX(reduced ? offsets[i] * 0.4 : (i % 2 ? 1 : -1) * (3 + Math.random() * wild)));
      ghostR.setX(reduced ? -3 : -3 - Math.random() * wild * 0.5);
      ghostC.setX(reduced ? 3 : 3 + Math.random() * wild * 0.5);
      bands.clear();
      const n = reduced ? 3 : 2 + Math.floor(Math.random() * 4);
      for (let k = 0; k < n; k += 1) {
        const y = reduced ? 70 + k * 110 : Math.random() * 384;
        bands.fillStyle(k % 2 ? 0x2ad9e8 : 0xff2a4d, reduced ? 0.12 : 0.08 + Math.random() * 0.18);
        bands.fillRect(0, y, 512, reduced ? 2 : 1 + Math.random() * 5);
      }
      if (!reduced) {
        veil.setAlpha(0.52 + Math.random() * 0.16);
        numberBox.setAlpha(Math.random() < 0.12 ? 0.55 : 1);
        label.setX(256 + Phaser.Math.Between(-2, 2));
      }
    };
    tear(14);
    // A new number is a new texture: crop it again.
    const setAll = (text: string) => {
      if (slices[0].text === text) return;
      for (const t of [...slices, ghostR, ghostC]) t.setText(text);
      crop();
    };
    if (!reduced) {
      root.setAlpha(0);
      numberBox.setScale(1.5);
      s.tweens.add({ targets: root, alpha: 1, duration: 60 });
      s.tweens.add({ targets: numberBox, scale: 1, duration: 140, ease: 'Quad.In', onComplete: () => s.cameras.main.shake(260, 0.007) });
      // It tears hardest while counting, then settles enough to read the number it landed on.
      let settled = false;
      s.time.delayedCall(140 + countMs, () => (settled = true));
      this.jitter = s.time.addEvent({ delay: 55, loop: true, callback: () => tear(settled ? 3 : final ? 6 : 10) });
    }
    audio.play('static');
    audio.stressSting(2, from, to, 0.14, countMs / 1000);
    this.duck(0.06, final ? 0 : 1500);
    this.count(null, from, to, countMs, 140, setAll, final ? 'Sine.In' : 'Cubic.Out');
    if (!final) this.leave(root, 140 + 440 + 620, 260);
  }

  /* ------------------------------------------------------------ helpers */

  private mount(c: Phaser.GameObjects.Container): Phaser.GameObjects.Container {
    c.setDepth(DEPTH).setScrollFactor(0);
    this.root = c;
    return c;
  }

  /** Counts the number up (or down) from `from` to `to`. */
  /** How long the overload number takes to count. The final climb gets ~75 ms a point. */
  static countMs(from: number, to: number, final: boolean): number {
    return final ? Math.min(2400, Math.max(700, (to - from) * 75)) : 440;
  }

  private count(text: Phaser.GameObjects.Text | null, from: number, to: number, ms: number, delay: number, set?: (t: string) => void, ease = 'Cubic.Out'): void {
    const write = (v: number) => {
      const label = `${Math.round(v)}%`;
      if (set) set(label);
      else text?.setText(label);
    };
    write(from);
    const counter = { v: from };
    this.counter = this.scene.tweens.add({
      targets: counter,
      v: to,
      delay,
      duration: from === to ? 1 : ms,
      ease,
      onUpdate: () => write(counter.v),
      onComplete: () => write(to),
    });
  }

  private leave(root: Phaser.GameObjects.Container, after: number, fade: number): void {
    this.scene.tweens.add({
      targets: root,
      alpha: 0,
      delay: after,
      duration: fade,
      onComplete: () => {
        if (this.root === root) this.clear();
        else root.destroy();
      },
    });
  }

  /** The music dips under it. `ms` 0 keeps it down (the breakdown takes the sound from here). */
  private duck(level: number, ms: number): void {
    audio.duckMusic(true, level);
    this.ducked = true;
    this.unduck?.remove(false);
    if (!ms) return;
    this.unduck = this.scene.time.delayedCall(ms, () => {
      if (this.ducked && this.canUnduck()) audio.duckMusic(false);
      this.ducked = false;
    });
  }
}

