import Phaser from 'phaser';
import { fumbleChance, type MishapId } from '../config/balanceConfig';
import { audio } from '../systems/AudioSystem';
import { gameStore } from '../systems/GameState';
import { prefersReducedMotion } from '../systems/motion';
import { CREAM, labelStyle } from '../ui/theme';

/** Play field inside the wooden frame. Backgrounds are 144x88 canvases drawn at 3x. */
export const AREA = { x: 40, y: 78, w: 432, h: 264 };
export const PX = 3;
const DEPTH = 262;

export type Rank = 1 | 2 | 3;
type Obj = Phaser.GameObjects.GameObject;
type PointerFn = (x: number, y: number) => void;
type KeyFn = (code: string) => void;
export type SlipFn = (mishap: MishapId) => { energy: number; wellbeing: number };

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class Kit {
  readonly reduced = prefersReducedMotion();
  readonly energy = gameStore.sim.resources.energy;
  readonly scene: Phaser.Scene;
  private objects: Obj[] = [];
  private timers: Phaser.Time.TimerEvent[] = [];
  private tweenList: Phaser.Tweens.Tween[] = [];
  private downFns: PointerFn[] = [];
  private upFns: PointerFn[] = [];
  private keyDownFns: KeyFn[] = [];
  private keyUpFns: KeyFn[] = [];
  private updateFns: Array<(dt: number) => void> = [];
  private goal!: Phaser.GameObjects.Text;
  private count!: Phaser.GameObjects.Text;
  private tally!: { heart: Phaser.GameObjects.Image; wb: Phaser.GameObjects.Text; bolt: Phaser.GameObjects.Image; en: Phaser.GameObjects.Text };
  private readonly spent = { energy: 0, wellbeing: 0 };
  private ended = false;
  private finishing = false;
  private introLock = false;
  private resultTap: (() => void) | null = null;
  private introSkip: (() => void) | null = null;

  private readonly onPointerDown = (p: Phaser.Input.Pointer) => {
    if (this.ended) return;
    if (this.resultTap) {
      if (p.worldY >= AREA.y - 4) this.resultTap();
      return;
    }
    if (this.introLock || this.finishing || p.worldY < AREA.y - 2) return;
    audio.unlock();
    if (this.fumble(p.worldX, p.worldY)) return;
    this.downFns.forEach((fn) => fn(p.worldX, p.worldY));
  };
  private readonly onPointerUp = (p: Phaser.Input.Pointer) => {
    if (this.ended || this.finishing || this.introLock) return;
    this.upFns.forEach((fn) => fn(p.worldX, p.worldY));
  };
  /** Intro read guard: presses after the opening one are remembered (introQueued) once armed. */
  private introArmed = false;
  private introQueued = false;
  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (this.ended || e.repeat) return;
    if (this.resultTap && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE')) {
      this.resultTap();
      return;
    }
    if (this.introLock) {
      // A press during the short read guard isn't lost: it starts the game as soon as the guard ends.
      if (Kit.isAction(e.code)) {
        if (this.introSkip) this.introSkip();
        else if (this.introArmed) this.introQueued = true;
      }
      return;
    }
    if (this.finishing) return;
    if (this.fumble(AREA.x + AREA.w / 2, AREA.y + AREA.h - 30)) return;
    this.keyDownFns.forEach((fn) => fn(e.code));
  };
  private readonly handleKeyUp = (e: KeyboardEvent) => {
    // The release of the press that opened the game or skipped its intro isn't a game input.
    if (this.ended || this.finishing || this.introLock) return;
    this.keyUpFns.forEach((fn) => fn(e.code));
  };
  private readonly onUpdate = (_t: number, delta: number) => {
    if (this.ended || this.introLock) return;
    const dt = Math.min(delta, 50) / 1000;
    this.updateFns.forEach((fn) => fn(dt));
  };

  constructor(
    scene: Phaser.Scene,
    title: string,
    private readonly onEnd: () => void,
    private readonly onSlip: SlipFn = () => ({ energy: 0, wellbeing: 0 }),
  ) {
    this.scene = scene;
    this.drawFrame(title);
    scene.input.on('pointerdown', this.onPointerDown);
    scene.input.on('pointerup', this.onPointerUp);
    scene.input.on('pointerupoutside', this.onPointerUp);
    scene.input.keyboard?.on('keydown', this.onKeyDown);
    scene.input.keyboard?.on('keyup', this.handleKeyUp);
    scene.events.on('update', this.onUpdate);
  }

  /** Exhausted hands: below 30 energy some presses don't land. Shown, never silent. */
  private fumble(x: number, y: number): boolean {
    if (Math.random() >= fumbleChance(gameStore.sim.resources.energy)) return false;
    audio.play('bonk');
    this.scene.cameras.main.shake(90, 0.003);
    const miss = this.txt(x, y - 10, Math.random() < 0.5 ? 'missed' : '...', 10, '#ffb0a0', undefined, 30).setStroke('#24150b', 3);
    this.tween({ targets: miss, y: miss.y - 14, alpha: 0, duration: 600 });
    return true;
  }

  /* ------------------------------------------------------------ building */

  add<T extends Obj>(obj: T, depth = 1): T {
    const withDepth = obj as unknown as { setDepth?: (d: number) => unknown };
    withDepth.setDepth?.(DEPTH + depth);
    this.objects.push(obj);
    return obj;
  }

  /** Converts background pixel coordinates (144x88 grid) into screen space. */
  at(px: number, py: number): { x: number; y: number } {
    return { x: AREA.x + px * PX, y: AREA.y + py * PX };
  }

  bg(key: string, depth = 0): Phaser.GameObjects.Image {
    return this.add(this.scene.add.image(AREA.x, AREA.y, key).setOrigin(0).setScale(PX), depth);
  }

  img(key: string, x: number, y: number, scale = PX, depth = 4): Phaser.GameObjects.Image {
    return this.add(this.scene.add.image(Math.round(x), Math.round(y), key).setScale(scale), depth);
  }

  txt(x: number, y: number, text: string, size = 11, color = CREAM, wrap?: number, depth = 8): Phaser.GameObjects.Text {
    return this.add(this.scene.add.text(Math.round(x), Math.round(y), text, labelStyle(size, color, wrap)).setOrigin(0.5), depth);
  }

  gfx(depth = 3): Phaser.GameObjects.Graphics {
    return this.add(this.scene.add.graphics(), depth);
  }

  /* ------------------------------------------------------------- input */

  onDown(fn: PointerFn): void {
    this.downFns.push(fn);
  }

  onUp(fn: PointerFn): void {
    this.upFns.push(fn);
  }

  onKey(fn: KeyFn): void {
    this.keyDownFns.push(fn);
  }

  onKeyUp(fn: KeyFn): void {
    this.keyUpFns.push(fn);
  }

  onTick(fn: (dt: number) => void): void {
    this.updateFns.push(fn);
  }

  static isAction(code: string): boolean {
    return code === 'Space' || code === 'Enter' || code === 'KeyE';
  }

  static digit(code: string): number {
    const match = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    return match ? Number(match[1]) - 1 : -1;
  }

  hits(obj: { getBounds: () => Phaser.Geom.Rectangle }, x: number, y: number, pad = 10): boolean {
    const b = obj.getBounds();
    return x >= b.x - pad && x <= b.right + pad && y >= b.y - pad && y <= b.bottom + pad;
  }

  /* ------------------------------------------------------------- timing */

  after(ms: number, fn: () => void): Phaser.Time.TimerEvent {
    const timer = this.scene.time.delayedCall(ms, () => {
      if (!this.ended) fn();
    });
    this.timers.push(timer);
    return timer;
  }

  every(ms: number, fn: () => void): Phaser.Time.TimerEvent {
    const timer = this.scene.time.addEvent({
      delay: ms,
      loop: true,
      callback: () => {
        if (!this.ended && !this.introLock) fn();
      },
    });
    this.timers.push(timer);
    return timer;
  }

  tween(config: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween {
    const tw = this.scene.tweens.add(config);
    this.tweenList.push(tw);
    return tw;
  }

  /* --------------------------------------------------------------- juice */

  pop(x: number, y: number, text: string, color = CREAM, size = 12): void {
    const half = Math.min(AREA.w / 2 - 8, text.length * size * 0.32 + 8);
    x = Phaser.Math.Clamp(x, AREA.x + half, AREA.x + AREA.w - half);
    y = Phaser.Math.Clamp(y, AREA.y + size, AREA.y + AREA.h - size);
    const label = this.txt(x, y, text, size, color, undefined, 30).setStroke('#24150b', 5);
    label.setShadow(0, 2, '#24150b', 0, true, true);
    if (this.reduced) {
      this.after(900, () => label.destroy());
      return;
    }
    label.setScale(0.6);
    this.tween({ targets: label, scale: 1, duration: 140, ease: 'Back.Out' });
    this.tween({ targets: label, y: y - 14, duration: 760, ease: 'Sine.Out' });
    this.tween({ targets: label, alpha: 0, delay: 620, duration: 220, onComplete: () => label.destroy() });
  }

  burst(x: number, y: number, key = 'fx-spark', count = 8, spread = 42): void {
    if (this.reduced) count = Math.min(count, 3);
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const dist = spread * (0.6 + Math.random() * 0.5);
      const bit = this.img(key, x, y, 2 + Math.round(Math.random()), 28);
      this.tween({
        targets: bit,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        alpha: 0,
        angle: Math.random() * 180,
        duration: 420 + Math.random() * 200,
        ease: 'Cubic.Out',
        onComplete: () => bit.destroy(),
      });
    }
  }

  shake(intensity = 0.006, ms = 140): void {
    if (this.reduced) return;
    this.scene.cameras.main.shake(ms, intensity);
  }

  /** A mistake that costs real meters: charges the store, pops the cost where it happened, and bumps the tally. */
  slip(x: number, y: number, mishap: MishapId): void {
    if (this.ended) return;
    const cost = this.onSlip(mishap);
    if (!cost.energy && !cost.wellbeing) return;
    this.spent.energy += cost.energy;
    this.spent.wellbeing += cost.wellbeing;
    this.scene.time.delayedCall(90, () => audio.play('drain'));
    const drops: Array<[string, number, string]> = [];
    if (cost.wellbeing) drops.push(['icon-heart', cost.wellbeing, '#ff8585']);
    if (cost.energy) drops.push(['icon-bolt', cost.energy, '#ffd152']);
    const cx = Phaser.Math.Clamp(x, AREA.x + 30, AREA.x + AREA.w - 30);
    const cy = Phaser.Math.Clamp(y + 20, AREA.y + 12, AREA.y + AREA.h - 26);
    drops.forEach(([icon, value, color], i) => {
      const left = cx - (drops.length - 1) * 23 + i * 46;
      const img = this.img(icon, left - 9, cy, 1, 31);
      const num = this.add(this.scene.add.text(left - 1, cy, String(value), labelStyle(12, color)).setOrigin(0, 0.5), 31);
      num.setStroke('#24150b', 4);
      const parts = [img, num];
      if (this.reduced) {
        this.after(900, () => parts.forEach((p) => p.destroy()));
        return;
      }
      this.tween({ targets: parts, y: cy + 16, duration: 900, ease: 'Sine.In' });
      this.tween({ targets: parts, alpha: 0, delay: 650, duration: 250, onComplete: () => parts.forEach((p) => p.destroy()) });
    });
    this.refreshTally(true);
  }

  setGoal(text: string): void {
    this.goal.setText(text);
  }

  setCount(text: string): void {
    this.count.setText(text);
  }

  /**
   * Big instant instruction card ("TAP!", "HOLD!") before play starts. Tap, Space,
   * Enter or E skips it. It stays up long enough to read `sub`; with `hold` (puzzles
   * whose card carries real instructions) it waits for the player instead.
   */
  intro(word: string, sub: string, hold = false): Promise<void> {
    this.introLock = true;
    const shade = this.add(this.scene.add.rectangle(256, AREA.y + AREA.h / 2, AREA.w, AREA.h, 0x1a1008, 0.45), 40);
    const big = this.txt(256, AREA.y + AREA.h / 2 - 14, word, 34, '#ffd152', undefined, 41).setStroke('#2b1b10', 6);
    const small = this.txt(256, AREA.y + AREA.h / 2 + 22, sub, 12, CREAM, 360, 41).setStroke('#2b1b10', 4);
    small.setAlign('center');
    // Long rules wrap to several lines: stack the word above them and centre the pair, so they never overlap.
    if (small.height > 30) {
      const block = big.height + 6 + small.height;
      const top = AREA.y + (AREA.h - block) / 2 - 8;
      big.setY(Math.round(top + big.height / 2));
      small.setY(Math.round(top + big.height + 6 + small.height / 2));
    }
    audio.play('pop');
    if (!this.reduced) {
      big.setScale(0.2);
      this.tween({ targets: big, scale: 1, duration: 260, ease: 'Back.Out' });
    }
    const prompt = hold ? this.txt(256, AREA.y + AREA.h - 22, 'Tap to start ▸', 10, '#ffd97d', undefined, 41).setVisible(false) : null;
    this.introArmed = false;
    this.introQueued = false;
    return new Promise((resolve) => {
      let done = false;
      // The opening press (and its key repeat) lands in the first moment: only later presses queue.
      this.after(250, () => (this.introArmed = true));
      const go = () => {
        if (done || this.ended) return;
        done = true;
        this.introSkip = null;
        this.scene.input.off('pointerdown', go);
        shade.destroy();
        big.destroy();
        small.destroy();
        prompt?.destroy();
        this.introLock = false;
        resolve();
      };
      // Long enough to read the instructions (about 20 characters a second).
      if (!hold) this.after(Math.max(this.reduced ? 500 : 1150, sub.length * 50), go);
      // A short guard so the press that opened the mini-game (or a mashed one) can't skip it unread.
      this.after(hold ? 700 : 450, () => {
        prompt?.setVisible(true);
        this.introSkip = go;
        if (this.introQueued) return go();
        this.scene.input.once('pointerdown', go);
      });
    });
  }

  /** Result stamp with stars, then closes. Stars are feedback; slip-ups were already charged by slip(). */
  /** The rank the last finished mini-game earned (scenes read it to charge time). */
  static lastRank: Rank | 0 = 0;

  finish(rank: Rank, headline: string, sub = ''): void {
    if (this.finishing || this.ended) return;
    this.finishing = true;
    Kit.lastRank = rank;
    this.after(this.reduced ? 120 : 420, () => this.showResult(rank, headline, sub));
  }

  /** Immediate exit (Skip button or scene teardown). */
  end(): void {
    if (this.ended) return;
    this.destroy();
    this.onEnd();
  }

  destroy(): void {
    if (this.ended) return;
    this.ended = true;
    if (this.introSkip) this.scene.input.off('pointerdown', this.introSkip);
    this.introSkip = null;
    this.resultTap = null;
    this.scene.input.off('pointerdown', this.onPointerDown);
    this.scene.input.off('pointerup', this.onPointerUp);
    this.scene.input.off('pointerupoutside', this.onPointerUp);
    this.scene.input.keyboard?.off('keydown', this.onKeyDown);
    this.scene.input.keyboard?.off('keyup', this.handleKeyUp);
    this.scene.events.off('update', this.onUpdate);
    this.timers.forEach((t) => t.remove(false));
    this.tweenList.forEach((t) => t.stop());
    this.objects.forEach((o) => o.destroy());
    this.timers = [];
    this.tweenList = [];
    this.objects = [];
  }

  /* ------------------------------------------------------------- private */

  private showResult(rank: Rank, headline: string, sub: string): void {
    const cy = AREA.y + AREA.h / 2;
    const costly = this.spent.energy !== 0 || this.spent.wellbeing !== 0;
    const shade = this.add(this.scene.add.rectangle(256, cy, AREA.w, AREA.h, 0x1a1008, 0), 44);
    this.tween({ targets: shade, fillAlpha: 0.5, duration: 200 });

    // Measure first, then stack: title, stars, summary, slip-ups. The card grows to fit
    // (a long summary used to run into the stars and off the edges).
    const W = 300;
    const WRAP = W - 36;
    const title = this.txt(256, 0, headline, 20, '#7a4424', WRAP, 46);
    const subText = sub ? this.txt(256, 0, sub, 11, '#6e472b', WRAP, 46).setLineSpacing(2) : null;
    let slipText: Phaser.GameObjects.Text | null = null;
    if (costly) {
      const bits: string[] = [];
      if (this.spent.wellbeing) bits.push(`${this.spent.wellbeing} Wellbeing`);
      if (this.spent.energy) bits.push(`${this.spent.energy} Energy`);
      slipText = this.txt(256, 0, `Slip-ups: ${bits.join('  ·  ')}`, 10, '#a3402f', WRAP, 46);
    }
    const PAD = 14;
    const STARS = 30;
    const GAP = 8;
    const subH = subText ? Math.ceil(subText.height) : 0;
    const slipH = slipText ? 18 : 0;
    const H = PAD + Math.ceil(title.height) + GAP + STARS + (subText ? GAP + subH : 0) + (slipText ? GAP + slipH : 0) + PAD;
    const top = Math.round(cy - H / 2 - 8);
    const left = 256 - W / 2;
    let y = top + PAD;
    title.setY(Math.round(y + title.height / 2));
    y += title.height + GAP;
    const starY = Math.round(y + STARS / 2);
    y += STARS;
    if (subText) {
      y += GAP;
      subText.setY(Math.round(y + subH / 2));
      y += subH;
    }

    const plate = this.gfx(45);
    plate.fillStyle(0x2b1b10, 1);
    plate.fillRect(left, top, W, H);
    plate.fillStyle(0x8f5834, 1);
    plate.fillRect(left + 3, top + 3, W - 6, H - 6);
    plate.fillStyle(0xfff6e5, 1);
    plate.fillRect(left + 7, top + 7, W - 14, H - 14);
    plate.fillStyle(0xd99b4e, 1);
    for (const [rx, ry] of [
      [left + 9, top + 9],
      [left + W - 12, top + 9],
      [left + 9, top + H - 12],
      [left + W - 12, top + H - 12],
    ]) {
      plate.fillRect(rx, ry, 3, 3);
    }
    if (slipText) {
      y += GAP;
      plate.fillStyle(0xf1d9c4, 1);
      plate.fillRect(left + 14, y, W - 28, slipH);
      slipText.setY(Math.round(y + slipH / 2));
    }

    // Everything on the card moves as one, so it slides in (and out) together.
    type CardPart = Phaser.GameObjects.Components.Transform & { setAlpha(value: number): unknown };
    const card: CardPart[] = [plate, title];
    const fades: CardPart[] = [plate];
    for (const t of [subText, slipText]) {
      if (!t) continue;
      card.push(t);
      fades.push(t);
    }
    const cardIn = this.reduced ? 0 : 200;
    if (!this.reduced) {
      title.setScale(1.8);
      title.setAlpha(0);
      this.tween({ targets: title, scale: 1, alpha: 1, delay: cardIn - 40, duration: 220, ease: 'Back.Out' });
    }
    this.scene.time.delayedCall(cardIn, () => {
      if (!this.ended) audio.play('stamp');
    });
    for (let i = 0; i < 3; i += 1) {
      const sx = 256 + (i - 1) * 34;
      const star = this.add(this.scene.add.text(sx, starY, '★', labelStyle(26, i < rank ? '#ffc93c' : '#d9c7ad')).setOrigin(0.5), 47);
      star.setStroke('#5a3620', 4);
      card.push(star);
      if (!this.reduced) {
        star.setScale(0);
        this.tween({
          targets: star,
          scale: 1,
          delay: cardIn + 160 + i * 150,
          duration: 220,
          ease: 'Back.Out',
          onStart: () => {
            if (i < rank) audio.note(4 + i * 2, 0.045);
          },
        });
      }
    }
    if (!this.reduced) {
      // Slide up into place and fade in, so the card arrives instead of popping into existence.
      const rest = card.map((part) => part.y);
      card.forEach((part) => (part.y += 28));
      fades.forEach((part) => part.setAlpha(0));
      this.tween({ targets: fades, alpha: 1, duration: 180, ease: 'Sine.Out' });
      card.forEach((part, i) => this.tween({ targets: part, y: rest[i], duration: 260, ease: 'Back.Out' }));
    }
    this.after(cardIn + 260, () => audio.play('complete'));
    let closing = false;
    const close = () => {
      if (closing) return;
      closing = true;
      this.resultTap = null;
      if (this.reduced) {
        this.end();
        return;
      }
      this.tween({ targets: shade, fillAlpha: 0, duration: 180 });
      this.tween({ targets: card, alpha: 0, y: `+=20`, duration: 180, ease: 'Sine.In', onComplete: () => this.end() });
    };
    // The card waits for the player (it used to close itself after ~2 s, before the
    // sub line could be read). Taps count once the stars have landed, so a press
    // still mashing the game can't dismiss it unseen.
    const more = this.txt(256, top + H + 14, 'Tap to continue ▸', 10, '#ffd97d', undefined, 46).setStroke('#2b1b10', 4).setVisible(false);
    card.push(more);
    this.after(this.reduced ? 700 : cardIn + 900, () => {
      more.setVisible(true);
      this.resultTap = close;
    });
  }

  private drawFrame(title: string): void {
    const s = this.scene;
    const dim = this.add(s.add.rectangle(256, 216, 512, 336, 0x140c06, 0.55).setInteractive(), -2);
    dim.setData('ui', true);
    const g = this.gfx(-1);
    g.fillStyle(0x1c120c, 1);
    g.fillRect(AREA.x, AREA.y, AREA.w, AREA.h);
    // carved frame sits above the playfield so its lip overlaps the art's edge
    this.add(s.add.image(28, 50, 'ui-mgframe').setOrigin(0), 1.5);
    // footer ribbon under the frame
    g.fillStyle(0x2b1b10, 0.92);
    g.fillRect(28, 356, 456, 24);
    g.fillStyle(0xc89252, 1);
    g.fillRect(28, 356, 456, 1);

    this.add(s.add.text(44, 58, title.toUpperCase(), labelStyle(12, '#ffe7b0')), 2);
    const skip = this.add(
      s.add
        .text(470, 58, 'Skip ▸', labelStyle(10, '#ffd97d'))
        .setOrigin(1, 0)
        .setPadding(6, 1, 6, 1)
        .setBackgroundColor('#3b2414')
        .setInteractive({ useHandCursor: true }),
      3,
    );
    skip.setData('ui', true);
    skip.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
      // end() frees the room synchronously; don't let the same click walk or interact there.
      event.stopPropagation();
      audio.play('ui');
      this.end();
    });
    this.goal = this.add(s.add.text(40, 368, '', labelStyle(11, CREAM, 360)).setOrigin(0, 0.5), 2);
    this.count = this.add(s.add.text(472, 368, '', labelStyle(12, '#ffd152')).setOrigin(1, 0.5), 2);
    this.tally = {
      heart: this.add(s.add.image(354, 65, 'icon-heart'), 3),
      wb: this.add(s.add.text(363, 65, '', labelStyle(10, '#ff9a8f')).setOrigin(0, 0.5), 3),
      bolt: this.add(s.add.image(392, 65, 'icon-bolt'), 3),
      en: this.add(s.add.text(401, 65, '', labelStyle(10, '#ffd152')).setOrigin(0, 0.5), 3),
    };
    this.refreshTally(false);
  }

  private refreshTally(bump: boolean): void {
    const { heart, wb, bolt, en } = this.tally;
    heart.setVisible(this.spent.wellbeing !== 0);
    wb.setVisible(this.spent.wellbeing !== 0).setText(String(this.spent.wellbeing));
    bolt.setVisible(this.spent.energy !== 0);
    en.setVisible(this.spent.energy !== 0).setText(String(this.spent.energy));
    if (!bump || this.reduced) return;
    for (const part of [heart, wb, bolt, en]) {
      part.setScale(1.5);
      this.tween({ targets: part, scale: 1, duration: 220, ease: 'Back.Out' });
    }
  }
}
