import Phaser from 'phaser';
import { SCENE } from '../config/gameConfig';
import { BREAKDOWN_SCORE, CAPTION_TOP, CLIP_SCALE, CLIPS, FOCUS, paintGrain, paintShade, PLATES, ROOM_SHOTS, TEMP_SCREAM, type PlateKey } from '../art/aftermath';
import { CLOSEUP_EYES, CLOSEUP_H, CLOSEUP_W, paintCloseup } from '../art/closeup';
import { LOOKS } from '../art/characters';
import { activeStudent } from '../data/characters';
import { KID_LINES, pings, whereLine, type Ping, type Snapshot } from '../data/breakdown';
import { jobOf } from '../data/jobs';
import { STRESS_FACTS, type Fact } from '../data/research';
import { audio } from '../systems/AudioSystem';
import { gameStore } from '../systems/GameState';
import { prefersReducedMotion } from '../systems/motion';
import { filmStyle, handStyle, labelStyle } from '../ui/theme';

/*
 * Monday, energy zero. The breakdown, in five movements:
 *
 * 1. OVERLOAD. Every obligation of the day arrives at once, as notifications
 *    with their colour channels coming apart. Pings and a heartbeat speed up
 *    until the screen stops.
 * 2. PHONE. Black. Then her phone on the floor, buzzing, and the music comes
 *    in. The notifications stack up: the portal, Maya, Mom, the manager
 *    firing her, and the portal again, because nothing stops.
 * 3. ROOM. Her room at night, empty, in photoreal clips that dissolve into
 *    each other. The first says where she actually is; the rest carry one
 *    fact about student stress each.
 * 4. KID. Her as a little kid, in ink on white, staring out. "i'm just..."
 *    fades in top left; "...a failure." bottom right. The music goes.
 * 5. PAGE. The manga page: her, tiny, in the corner. Day over.
 *
 * Reduced motion keeps the story and drops the shaking, slicing, flicker and push-ins.
 */

/** Letterbox bar height, on the film shots. The drawings have none: they're paper. */
const BAR = 34;
const INK = '#141414';
/** Notification cards: width and right margin, in game pixels. */
const CARD_W = 206;
const CARD_GAP = 6;

/** How long one room clip takes to dissolve into the next. */
const DISSOLVE = 700;
/** Captions: how fast people read (characters a second), plus a second to find the line. */
const READ_CPS = 18;
const READ_PAD = 700;
/** No room shot is shorter than this, caption or not. */
const MIN_SHOT = 3200;
const CAPTION_IN = 450;
const CAPTION_OUT = 400;

type Phase = 'overload' | 'after';

/** A shot the camera is creeping into. */
interface Stage {
  c: Phaser.GameObjects.Container;
  focus: { x: number; y: number };
  /** Seconds to reach full push. */
  secs: number;
  /** How far it pushes in, as extra scale. */
  amount: number;
  t: number;
  film: boolean;
  /** Ms of buzz left: the footage shivers, the overlay doesn't. */
  jolt: number;
  /** Ms of dissolve still to start once the clip has its first frame. */
  fadeIn: number;
  /** The shot being cut away from, kept up until this one has a frame, so a cut never flashes black. */
  prev?: Phaser.GameObjects.Container;
  /** On the drip shot: where in the clip the drop was last frame, in seconds. */
  drip?: { v: Phaser.GameObjects.Video; last: number };
}

/** How far the footage shivers when the phone buzzes, in game pixels. */
const JOLT = 1.1;
/** Footage is drawn this much larger than the frame, so the shiver never shows an edge. */
const OVERSCAN = 1.012;

/** How long a caption stays up, by length. */
export function readMs(text: string): number {
  return Math.round((text.length / READ_CPS) * 1000 + READ_PAD);
}

export class BreakdownScene extends Phaser.Scene {
  private phase: Phase = 'overload';
  private reduced = false;
  private snap!: Snapshot;
  private rnd = mulberry(7);

  // overload
  private chips: Phaser.GameObjects.Container[] = [];
  private bands?: Phaser.GameObjects.Graphics;
  private bandMs = 0;

  // after
  private stage?: Stage;
  /** Shots dissolving away under the current one; they keep moving until they're gone. */
  private leaving: Stage[] = [];
  /** Clips started ahead of their cut, so they already have frames when they're shown. */
  private primed = new Map<string, Phaser.GameObjects.Container>();
  private bars: Phaser.GameObjects.Rectangle[] = [];
  private grain?: Phaser.GameObjects.TileSprite;
  private shade?: Phaser.GameObjects.Image;
  private cards: Phaser.GameObjects.Container[] = [];

  constructor() {
    super(SCENE.breakdown);
  }

  create(): void {
    this.reduced = prefersReducedMotion();
    this.phase = 'overload';
    this.chips = [];
    this.cards = [];
    this.stage = undefined;
    this.leaving = [];
    this.primed = new Map();
    this.peaking = false;
    this.tearMs = 0;
    this.fx = undefined;
    this.flash = undefined;
    this.face = undefined;
    this.overMs = 0;
    this.runId += 1;
    this.paintFace();
    this.rnd = mulberry(7 + (gameStore.meta.breakdowns ?? 0));
    this.snap = snapshot();
    this.cameras.main.setBackgroundColor('#07050b');
    audio.duckMusic(true);
    // TEMP MUSIC: buffered during the glitch, parked at the build.
    audio.loadScore(BREAKDOWN_SCORE.url, BREAKDOWN_SCORE.at, BREAKDOWN_SCORE.level);
    // TEMP SOUND: the scream, decoded before the glitch peaks.
    void audio.loadSample(TEMP_SCREAM.key, TEMP_SCREAM.url);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.screamStop?.();
      this.screamStop = undefined;
      this.peaking = false;
      this.clearGlitchFx();
      audio.stopScore(0.4);
      audio.ambience(null);
      audio.duckMusic(false);
    });
    this.loadAssets();
    void this.run();
  }

  /** The plates and clips load while the overload plays. */
  private ready!: Promise<void>;
  private loadAssets(): void {
    const plates = (Object.keys(PLATES) as PlateKey[]).filter((k) => !this.textures.exists(`plate-${k}`));
    const clips = (Object.keys(CLIPS) as (keyof typeof CLIPS)[]).filter((k) => !this.cache.video.exists(`clip-${k}`));
    const files = new Promise<void>((resolve) => {
      if (!plates.length && !clips.length) return resolve();
      for (const k of plates) this.load.image(`plate-${k}`, PLATES[k]);
      for (const k of clips) this.load.video(`clip-${k}`, CLIPS[k].url, true);
      this.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
      this.load.start();
    });
    // Patrick Hand too: nothing before the kid shot uses it, so without this the
    // first line of lettering rasterises in the fallback sans.
    const fonts = document.fonts
      ? Promise.all([document.fonts.load('400 8px Inter'), document.fonts.load('600 8px Inter'), document.fonts.load('400 27px "Patrick Hand"')]).then(() => undefined)
      : Promise.resolve();
    this.ready = Promise.all([files, fonts.catch(() => undefined)]).then(() => undefined);
  }

  /** Bumped every create: a run from before a restart sees it change and stops. */
  private runId = 0;

  private async run(): Promise<void> {
    const id = this.runId;
    const live = () => id === this.runId && this.sys.isActive();
    await this.overload(live);
    if (!live()) return;
    await this.ready;
    if (!live()) return;
    this.buildFilm();
    await this.phone();
    if (!live()) return;
    await this.room();
    if (!live()) return;
    await this.kid();
    if (!live()) return;
    await this.page();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    if (this.phase === 'overload') {
      // The glitch runs on frames, capped, so a stall or a hidden tab pauses it instead of skipping it.
      if (this.peaking) this.overMs += Math.min(delta, 100);
      this.drawBands(delta);
      this.drawGlitch(delta);
      for (const chip of this.chips) {
        if (!this.reduced && Math.random() < 0.12) chip.x = (chip.getData('x') as number) + (Math.random() * 6 - 3);
      }
    }
    if (this.phase === 'after') this.drawStage(dt);
  }

  /* ============================================================ 1. overload */

  private async overload(live: () => boolean): Promise<void> {
    // The scream starts with the glitch, so it has to be there first: wait for it
    // (black, a beat at most), and wake the audio if the browser put it to sleep.
    audio.resume();
    await Promise.race([audio.loadSample(TEMP_SCREAM.key, TEMP_SCREAM.url), new Promise((r) => window.setTimeout(r, 1500))]);
    if (!live()) return;
    this.bands = this.add.graphics().setDepth(40);
    this.scanlines(0.12, 60);
    const s = this.snap;
    const pingWords = [
      `DUE 11:59 PM`,
      `${s.left || 6} problems`,
      'QUIZ  TUE 10:00 AM',
      `SHIFT  2:00 – 9:00`,
      'ELMS: MISSING',
      'Maya: can you talk?',
      'STRESS 100%',
      "you're behind",
      s.time,
      '−18 min',
      'LATE',
      'Seen',
      'u good?',
      'one more assignment',
      'reply?',
      'are you okay',
      'why are you like this',
      `manager: need you saturday`,
      '!!!',
      'Due in 0:00',
    ];
    // No build-up: the glitch and the scream hit together. A beat of pings over
    // black, then a hard cut into her face, which the glitch tears apart while
    // the camera pushes in, until it all stops.
    const total = this.reduced ? 3000 : 3600;
    const faceAt = 280;
    let gap = this.reduced ? 220 : 80;
    let elapsed = 0;
    let beat = 0;
    let i = 0;
    let big: Phaser.GameObjects.Container | undefined;
    // TEMP SOUND: the real scream, from just before its loudest moment, which lands on the
    // cut to her face. Longer than the shot on purpose: the hard cut stops it dead.
    this.screamStop = audio.playSample(TEMP_SCREAM.key, { offset: TEMP_SCREAM.offset, secs: total / 1000 + 1.5, fadeIn: 0.03, gain: TEMP_SCREAM.gain, grit: TEMP_SCREAM.grit });
    this.overMs = 0;
    this.peaking = true;
    audio.duckMusic(true, 0);
    while (elapsed < total) {
      if (!this.face && elapsed >= faceAt) this.showFace(total - elapsed);
      if (!big && elapsed >= total * 0.3) big = this.split(256, 326, 'STRESS 100%', labelStyle(40, '#ffffff'), 60);
      this.chip(pingWords[i % pingWords.length], i);
      i += 1;
      if (i % 2 === 0) audio.play('notify');
      if (!this.reduced && i % 3 === 0) audio.play('static');
      beat += gap;
      if (beat > Math.max(260, 700 - elapsed / 6)) {
        beat = 0;
        audio.play('heartbeat');
      }
      if (!this.reduced) this.cameras.main.shake(gap, 0.008 + (elapsed / total) * 0.008);
      await this.wait(gap);
      // Time actually shown, not the sum of the gaps: short waits round up to whole frames.
      elapsed = this.overMs;
      gap = Math.max(this.reduced ? 160 : 45, gap * 0.92);
    }
    // Everything stops: a hard cut to black, and silence, for long enough to notice.
    this.screamStop?.();
    this.screamStop = undefined;
    this.peaking = false;
    this.phase = 'after';
    this.cameras.main.shakeEffect.reset();
    this.clearGlitchFx();
    this.tweens.killAll();
    this.children.list.slice().forEach((o) => o.destroy());
    this.chips = [];
    this.bands = undefined;
    this.face = undefined;
    this.time.removeAllEvents(); // nothing from the glitch (the eye script) fires after the cut
    this.cameras.main.setBackgroundColor('#000000');
    await this.wait(this.reduced ? 300 : 700);
  }

  /* --- the peak's glitch: tears, channel split, flicker --- */

  private peaking = false;
  private screamStop?: () => void;
  private tearMs = 0;
  /** Ms of the glitch shown so far. */
  private overMs = 0;
  private flash?: Phaser.GameObjects.Rectangle;
  private fx?: { pixel: Phaser.FX.Pixelate; color: Phaser.FX.ColorMatrix };

  /* --- the close-up: her face at breaking point, under the glitch --- */

  /** The face and its glitch copies: red and cyan channels, and slices that tear sideways. */
  private face?: { base: Phaser.GameObjects.Image; copies: Phaser.GameObjects.Image[]; slices: Phaser.GameObjects.Image[]; shut: boolean };

  private faceKey(frame: number): string {
    return `closeup-${activeStudent().id}-breaking-${frame}`;
  }

  /** Painted up front: the cut to her face can't wait on a paint. */
  private paintFace(): void {
    const look = LOOKS[activeStudent().look] ?? LOOKS.player;
    CLOSEUP_EYES.breaking.forEach((open, i) => {
      if (!this.textures.exists(this.faceKey(i))) this.textures.addCanvas(this.faceKey(i), paintCloseup(look, 'breaking', open));
    });
  }

  /** Hard cut into her face: a punch in on the loudest of the scream, then a creep closer until the cut to black. */
  private showFace(ms: number): void {
    // the pings over black go; a few keep landing over her face
    this.chips.forEach((c) => c.destroy());
    this.chips = [];
    const open = CLOSEUP_EYES.breaking.length - 1;
    const fit = 512 / CLOSEUP_W;
    const base = this.add.image(256, 192, this.faceKey(open)).setScale(fit * 1.1).setDepth(5);
    const copies: Phaser.GameObjects.Image[] = [];
    const slices: Phaser.GameObjects.Image[] = [];
    if (!this.reduced) {
      for (const tint of [0xff2a6d, 0x05d9e8])
        copies.push(this.add.image(256, 192, this.faceKey(open)).setScale(base.scale).setDepth(6).setTint(tint).setAlpha(0.24).setBlendMode(Phaser.BlendModes.ADD));
      for (let k = 0; k < 4; k += 1) slices.push(this.add.image(256, 192, this.faceKey(open)).setScale(base.scale).setDepth(7).setVisible(false));
    }
    this.face = { base, copies, slices, shut: false };
    const all = [base, ...copies, ...slices];
    if (this.reduced) {
      this.tweens.add({ targets: all, scale: fit * 1.2, duration: ms, ease: 'Sine.InOut' });
    } else {
      this.tweens.chain({
        targets: all,
        tweens: [
          { scale: fit * 1.34, duration: 260, ease: 'Cubic.Out' },
          { scale: fit * 1.62, duration: Math.max(400, ms - 260), ease: 'Sine.In' },
        ],
      });
    }
    // Eyes: a wide stare, squeezed shut on the loudest of the scream, then forced open again.
    const eyes = (f: number, shut: boolean) => () => {
      if (!this.face) return;
      this.face.shut = shut;
      this.setFaceFrame(f);
    };
    this.time.delayedCall(380, eyes(0, true));
    this.time.delayedCall(900, eyes(1, true));
    this.time.delayedCall(1000, eyes(open, false));
  }

  private setFaceFrame(f: number): void {
    const face = this.face;
    if (!face) return;
    for (const img of [face.base, ...face.copies, ...face.slices]) img.setTexture(this.faceKey(f));
  }

  /** One tick of the glitch on her face: it shudders, its channels split, bands of it tear sideways, the eyes flicker. */
  private glitchFace(y0: number, h: number, dx: number): void {
    const face = this.face;
    if (!face) return;
    const { base } = face;
    base.setPosition(256 + (Math.random() - 0.5) * 8, 192 + (Math.random() - 0.5) * 5);
    const split = 3 + Math.random() * 12;
    face.copies.forEach((c, k) => c.setPosition(base.x + (k === 0 ? -split : split), base.y + (Math.random() - 0.5) * 3));
    // Slices: the torn band, plus a few thinner ones; positions in the texture, from the screen band.
    const top = base.y - (CLOSEUP_H * base.scale) / 2;
    face.slices.forEach((sl, k) => {
      const show = k === 0 || Math.random() < 0.45;
      sl.setVisible(show);
      if (!show) return;
      const sy = k === 0 ? y0 : Math.random() * 384;
      const sh = k === 0 ? h : 3 + Math.random() * 18;
      const sdx = k === 0 ? dx : (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 40);
      sl.setCrop(0, (sy - top) / base.scale, CLOSEUP_W, sh / base.scale);
      sl.setPosition(base.x + sdx, base.y);
    });
    // Eye flicker: the lids twitch half shut, now and then all the way.
    if (!face.shut) {
      const r = Math.random();
      this.setFaceFrame(r < 0.06 ? 0 : r < 0.2 ? 1 : CLOSEUP_EYES.breaking.length - 1);
    }
  }

  /**
   * One frame of the peak. Frame tears: a horizontal band of the picture
   * jumps sideways. Channel split: every chip's red and cyan copies pull far
   * apart. Flicker: the frame inverts or blows out for a frame or two, and
   * pixelates in pulses. Reduced motion gets none of the flicker or tearing.
   */
  private drawGlitch(delta: number): void {
    if (!this.peaking || this.reduced) return;
    this.tearMs += delta;
    if (this.tearMs < 60) return;
    this.tearMs = 0;
    // Tears: chips inside a random band shift hard; the rest snap back.
    const y0 = Math.random() * 384;
    const h = 20 + Math.random() * 70;
    const dx = (Math.random() < 0.5 ? -1 : 1) * (18 + Math.random() * 60);
    for (const chip of this.chips) {
      const home = chip.getData('x') as number;
      chip.x = chip.y > y0 && chip.y < y0 + h ? home + dx : home;
      // [plate, red copy, cyan copy, text]
      const [, r, c] = chip.list;
      if (chip.list.length === 4 && r instanceof Phaser.GameObjects.Text && c instanceof Phaser.GameObjects.Text) {
        r.x = -2 - Math.random() * 9;
        c.x = 2 + Math.random() * 9;
      }
    }
    // Torn edges: hard slabs of colour and black where the picture slipped.
    const g = this.bands;
    if (g) {
      g.fillStyle(Math.random() < 0.5 ? 0x000000 : 0xff2a6d, 0.55 + Math.random() * 0.4);
      g.fillRect(dx < 0 ? 512 + dx : 0, y0, Math.abs(dx), h);
      g.fillStyle(0x05d9e8, 0.35);
      g.fillRect(0, y0 + h - 2, 512, 2);
    }
    this.glitchFace(y0, h, dx);
    // Flicker: now and then the frame inverts or flashes red. Kept rare (a handful
    // across the peak) so it stays a jolt, not a strobe, and never a blank white frame.
    if (!this.flash) this.flash = this.add.rectangle(256, 192, 512, 384, 0xff2a6d, 0).setDepth(70);
    const roll = Math.random();
    this.flash.setFillStyle(0xff2a6d, roll < 0.06 ? 0.45 : roll < 0.12 ? 0.22 : 0);
    if (!this.fx && this.renderer.type === Phaser.WEBGL) {
      const cam = this.cameras.main;
      this.fx = { pixel: cam.postFX.addPixelate(-1), color: cam.postFX.addColorMatrix() };
    }
    if (this.fx) {
      // Pixelate pulses: lighter once her face is up, so it still reads.
      this.fx.pixel.amount = Math.random() < (this.face ? 0.18 : 0.25) ? 2 + Math.floor(Math.random() * (this.face ? 3 : 5)) : -1;
      this.fx.color.reset();
      const r = Math.random();
      if (r < 0.04) this.fx.color.negative();
      else if (r < 0.16) this.fx.color.hue(Math.random() * 120 - 60);
    }
  }

  private clearGlitchFx(): void {
    // On shutdown the camera may already be gone.
    if (this.fx) this.cameras?.main?.postFX.clear();
    this.fx = undefined;
    this.flash = undefined;
  }

  private chip(text: string, i: number): void {
    const x = 40 + this.rnd() * 432;
    const y = 30 + this.rnd() * 320;
    const urgent = /DUE|STRESS|MISSING|LATE|0:00|!!!/.test(text);
    const bg = this.add.rectangle(0, 0, text.length * 6.2 + 18, 18, urgent ? 0x3a0710 : 0x10141f, 0.92).setStrokeStyle(1, urgent ? 0xff2a6d : 0x05d9e8, 0.9);
    const parts: Phaser.GameObjects.GameObject[] = [bg];
    const style = labelStyle(11, '#ffffff');
    if (!this.reduced) {
      parts.push(this.add.text(-2, 0, text, { ...style, color: '#ff2a6d' }).setOrigin(0.5).setAlpha(0.8).setBlendMode(Phaser.BlendModes.ADD));
      parts.push(this.add.text(2, 1, text, { ...style, color: '#05d9e8' }).setOrigin(0.5).setAlpha(0.8).setBlendMode(Phaser.BlendModes.ADD));
    }
    parts.push(this.add.text(0, 0, text, style).setOrigin(0.5));
    const c = this.add.container(x, y, parts).setDepth(10 + i * 0.01).setData('x', x);
    c.setScale(0.6);
    this.tweens.add({ targets: c, scale: 1, duration: 120, ease: 'Back.Out' });
    this.chips.push(c);
    // Past a screenful, the oldest go: the frame has to keep up with the scream.
    if (this.chips.length > (this.face ? 14 : 56)) this.chips.shift()?.destroy();
  }

  /** Text with its red and cyan channels pulled apart. */
  private split(x: number, y: number, text: string, style: Phaser.Types.GameObjects.Text.TextStyle, depth: number): Phaser.GameObjects.Container {
    const parts: Phaser.GameObjects.Text[] = [];
    if (!this.reduced) {
      parts.push(this.add.text(-3, 0, text, { ...style, color: '#ff2a6d' }).setOrigin(0.5).setBlendMode(Phaser.BlendModes.ADD));
      parts.push(this.add.text(3, 1, text, { ...style, color: '#05d9e8' }).setOrigin(0.5).setBlendMode(Phaser.BlendModes.ADD));
    }
    parts.push(this.add.text(0, 0, text, style).setOrigin(0.5));
    const c = this.add.container(x, y, parts).setDepth(depth);
    if (!this.reduced) {
      this.tweens.add({ targets: parts[0], x: -6, duration: 90, yoyo: true, repeat: -1, ease: 'Stepped' });
      this.tweens.add({ targets: parts[1], x: 6, duration: 120, yoyo: true, repeat: -1, ease: 'Stepped' });
    }
    return c;
  }

  /** Horizontal slices of colour that jump around. Redrawn every 70 ms, never full-screen. */
  private drawBands(delta: number): void {
    if (!this.bands || this.reduced) return;
    this.bandMs += delta;
    if (this.bandMs < 70) return;
    this.bandMs = 0;
    const g = this.bands;
    g.clear();
    for (let i = 0; i < 6; i += 1) {
      if (Math.random() < 0.35) continue;
      const y = Math.random() * 384;
      const h = 1 + Math.random() * 7;
      const colors = [0xff2a6d, 0x05d9e8, 0xffffff];
      g.fillStyle(colors[Math.floor(Math.random() * colors.length)], 0.12 + Math.random() * 0.28);
      g.fillRect(Math.random() * 120 - 60, y, 512 + Math.random() * 60, h);
    }
  }

  private scanlines(alpha: number, depth: number): Phaser.GameObjects.Graphics {
    const g = this.add.graphics().setDepth(depth);
    g.fillStyle(0x000000, alpha);
    for (let y = 0; y < 384; y += 3) g.fillRect(0, y, 512, 1);
    return g;
  }

  /* ============================================================ film and paper */

  /** The letterbox, grain and caption shade the film shots share. Hidden until a film shot. */
  private buildFilm(): void {
    this.cameras.main.setRoundPixels(false);
    this.bars = [this.add.rectangle(256, BAR / 2, 512, BAR, 0x000000).setDepth(25), this.add.rectangle(256, 384 - BAR / 2, 512, BAR, 0x000000).setDepth(25)];
    if (!this.textures.exists('after-grain')) this.textures.addCanvas('after-grain', paintGrain());
    this.grain = this.add.tileSprite(256, 192, 512, 384, 'after-grain').setDepth(24).setAlpha(0.045).setBlendMode(Phaser.BlendModes.SCREEN);
    if (!this.textures.exists('after-shade')) this.textures.addCanvas('after-shade', paintShade(120));
    this.shade = this.add.image(0, 384 - BAR - 120, 'after-shade').setOrigin(0).setDisplaySize(512, 120).setDepth(22).setAlpha(0);
    this.look(true);
  }

  private look(film: boolean): void {
    for (const b of this.bars) b.setVisible(film);
    this.grain?.setVisible(film);
    this.shade?.setVisible(film);
  }

  /** A clip, playing, in its own container. If it hasn't been rendered yet, a dark frame stands in so the cut still lands. */
  private clip(k: keyof typeof CLIPS, holdMs = 0): Phaser.GameObjects.Container {
    const ready = this.primed.get(k);
    if (ready) {
      this.primed.delete(k);
      return ready.setDepth(1);
    }
    const c = this.add.container(0, 0).setDepth(1);
    const key = `clip-${k}`;
    if (this.cache.video.exists(key)) {
      const v = this.add.video(0, 0, key).setOrigin(0).setScale(CLIP_SCALE);
      // The game samples pixel art with nearest-neighbour; footage needs smooth sampling.
      const smooth = () => v.texture?.setFilter(Phaser.Textures.FilterMode.LINEAR);
      v.once(Phaser.GameObjects.Events.VIDEO_CREATED, smooth);
      v.play(CLIPS[k].loop);
      smooth();
      // A clip that plays once is slowed just enough to last the shot, so it
      // never freezes on its last frame while the caption is still up.
      if (!CLIPS[k].loop && holdMs > 0 && !this.reduced) {
        const fit = () => {
          const d = v.getDuration();
          // A little margin: the clip starts a few frames after the cut.
          if (d > 0 && Number.isFinite(d)) v.setPlaybackRate(Phaser.Math.Clamp((d * 1000) / (holdMs * 1.06), 0.7, 1));
        };
        fit();
        v.video?.addEventListener('loadedmetadata', fit, { once: true });
        v.once(Phaser.GameObjects.Events.VIDEO_PLAY, fit);
      }
      c.add(v);
    } else {
      c.add(this.add.rectangle(256, 192, 512, 384, 0x07080b));
    }
    return c;
  }

  /**
   * Starts a clip a moment before it's needed, invisible, so by its cut the
   * decoder has frames and the dissolve doesn't hitch or open on black.
   */
  private prime(k: keyof typeof CLIPS, holdMs: number): void {
    if (this.primed.has(k)) return;
    const c = this.clip(k, holdMs).setAlpha(0).setDepth(0);
    this.primed.set(k, c);
  }

  /**
   * Cuts to c, or dissolves to it over `dissolve` ms, and starts the camera
   * creeping in. A dissolve waits for the clip's first frame, so it never
   * fades up from nothing.
   */
  private cutTo(c: Phaser.GameObjects.Container, focus: { x: number; y: number }, secs: number, amount: number, film: boolean, dissolve = 0): void {
    const old = this.stage && this.stage.c !== c ? this.stage : undefined;
    this.stage?.prev?.destroy();
    this.stage = { c, focus, secs, amount, t: 0, film, jolt: 0, fadeIn: 0 };
    c.setDepth(1);
    const v = videoOf(c);
    if (old && dissolve > 0) {
      // The old shot stays underneath, still moving, while this one comes up over it.
      old.c.setDepth(0);
      old.jolt = 0;
      old.drip = undefined;
      this.leaving.push(old);
      c.setAlpha(0);
      this.stage.fadeIn = dissolve;
    } else {
      if (old && v && !v.frameReady && old.c.alpha > 0.01) {
        // A clip takes a few frames to start. Until it has one, the old shot stays up underneath.
        old.c.setDepth(0);
        this.stage.prev = old.c;
      } else {
        old?.c.destroy();
      }
      if (dissolve > 0) {
        c.setAlpha(0);
        this.stage.fadeIn = dissolve;
      } else if (c.alpha === 0) {
        // A primed clip waits invisible.
        c.setAlpha(1);
      }
    }
    this.look(film);
    this.drawStage(0);
  }

  /** Slow camera creep, the buzz, dissolves, grain on the film shots, and the drop landing in time with the drip clip. */
  private drawStage(dt: number): void {
    const s = this.stage;
    if (!s) return;
    const v = videoOf(s.c);
    if (s.prev && (!v || v.frameReady)) {
      s.prev.destroy();
      s.prev = undefined;
    }
    if (s.fadeIn > 0 && (!v || v.frameReady)) {
      const ms = this.reduced ? Math.min(s.fadeIn, 300) : s.fadeIn;
      s.fadeIn = 0;
      const going = this.leaving.slice();
      this.tweens.add({
        targets: s.c,
        alpha: 1,
        duration: ms,
        ease: 'Sine.InOut',
        onComplete: () => {
          for (const g of going) {
            g.c.destroy();
            this.leaving = this.leaving.filter((x) => x !== g);
          }
        },
      });
    }
    for (const st of [...this.leaving, s]) this.push(st, dt, st === s);
    if (s.film && this.grain && !this.reduced) this.grain.setTilePosition(Math.random() * 256, Math.random() * 256);
    // The drop sound follows the clip's own clock, not a timer: the clip starts
    // a beat after the cut and the loop is only noticed a frame late.
    if (s.drip) {
      const now = s.drip.v.getCurrentTime();
      const land = DRIP_LANDS_MS / 1000;
      const last = s.drip.last;
      const crossed = now >= last ? last < land && now >= land : last < land || now >= land;
      if (crossed && s.drip.v.isPlaying()) audio.play('drip');
      s.drip.last = now;
    }
  }

  /** One shot's push-in: eased at both ends, so it drifts in and out of each dissolve. */
  private push(s: Stage, dt: number, current: boolean): void {
    const base = s.film ? OVERSCAN : 1;
    if (this.reduced) {
      if (s.c.scale !== base) s.c.setScale(base).setPosition(s.focus.x * (1 - base), s.focus.y * (1 - base));
      return;
    }
    s.t = Math.min(1, s.t + dt / s.secs);
    const e = 0.5 - 0.5 * Math.cos(Math.PI * s.t);
    const k = base + s.amount * e;
    let jx = 0;
    let jy = 0;
    if (current && s.jolt > 0) {
      s.jolt -= dt * 1000;
      jx = (Math.random() * 2 - 1) * JOLT;
      jy = (Math.random() * 2 - 1) * JOLT * 0.6;
    }
    s.c.setScale(k).setPosition(s.focus.x * (1 - k) + jx, s.focus.y * (1 - k) + jy);
  }

  /* ============================================================ 2. the phone */

  private async phone(): Promise<void> {
    const c = this.clip('phone');
    this.cutTo(c, FOCUS.clip, 12, 0.05, true);
    c.setAlpha(0);
    // TEMP MUSIC comes in with the picture.
    audio.playScore(BREAKDOWN_SCORE.fadeIn);
    await this.tweenTo(c, { alpha: 1 }, this.reduced ? 200 : 600);
    const list = pings(this.snap);
    // They come faster and faster, the way they do.
    const gaps = [1000, 900, 800, 750, 650, 600, 550];
    // Mom's question gets room to land before the portal talks over it.
    const momAsks = list.findIndex((p) => p.from === 'Mom');
    for (let i = 0; i < list.length; i += 1) {
      const p = list[i];
      const last = i === list.length - 1;
      // A breath before the manager. Then the portal, as if nothing happened.
      if (p.app === 'work') await this.wait(this.reduced ? 400 : 500);
      this.card(p);
      this.buzz();
      await this.wait(p.app === 'work' ? 1400 : last ? 1200 : i === momAsks ? 1500 : gaps[Math.min(i, gaps.length - 1)]);
    }
    // The cards clear off the glass; the room comes up through the phone.
    this.tweens.add({ targets: this.cards, alpha: 0, duration: 350, ease: 'Sine.In' });
    this.time.delayedCall(400, () => {
      for (const card of this.cards) card.destroy();
      this.cards = [];
    });
  }

  /** One notification, at the top of the stack. The older ones slide down and, past five, go. */
  private card(p: Ping): void {
    const x = 512 - 16 - CARD_W;
    const top = BAR + 12;
    const body = this.add.text(32, 19, p.text, filmStyle(7.5, '#ececee', 400, CARD_W - 44)).setOrigin(0, 0);
    const h = Math.max(38, 19 + body.height + 9);
    const g = this.add.graphics();
    g.fillStyle(0x1b1b1e, 0.84);
    g.fillRoundedRect(0, 0, CARD_W, h, 9);
    g.lineStyle(0.6, 0xffffff, 0.1);
    g.strokeRoundedRect(0.3, 0.3, CARD_W - 0.6, h - 0.6, 9);
    this.appIcon(g, p.app, 9, 9);
    const from = this.add.text(32, 8, p.from, filmStyle(7.5, '#ffffff', 600)).setOrigin(0, 0);
    const when = this.add.text(CARD_W - 10, 8.5, 'now', filmStyle(6.5, '#8e8e93')).setOrigin(1, 0);
    const c = this.add
      .container(x + CARD_W / 2, top - 8, [g, from, when, body])
      .setDepth(30)
      .setAlpha(0)
      .setScale(0.94);
    // Children are laid out from the card's corner; the container sits at its top centre so it grows from there.
    for (const o of [g, from, when, body]) o.x -= CARD_W / 2;
    c.setData('h', h);
    const shift = h + CARD_GAP;
    this.cards.forEach((old, i) => {
      const y = (old.getData('y') as number) + shift;
      old.setData('y', y);
      const gone = i >= 4;
      this.tweens.add({
        targets: old,
        y,
        alpha: gone ? 0 : 1 - i * 0.06,
        duration: this.reduced ? 1 : 280,
        ease: 'Cubic.Out',
        onComplete: () => {
          if (gone) old.destroy();
        },
      });
    });
    this.cards = this.cards.filter((_, i) => i < 5);
    c.setData('y', top);
    this.cards.unshift(c);
    // The stack makes room first, then the new one drops into the gap: no overlap mid-move.
    this.tweens.add({ targets: c, y: top, alpha: 1, scale: 1, delay: this.reduced || !this.cards[1] ? 0 : 110, duration: this.reduced ? 1 : 320, ease: 'Back.Out' });
  }

  /** A small app icon, drawn: Messages green, the course portal red, work grey. */
  private appIcon(g: Phaser.GameObjects.Graphics, app: Ping['app'], x: number, y: number): void {
    const s = 16;
    const fill = app === 'messages' ? 0x30c254 : app === 'elms' ? 0xd0202e : 0x6b6f78;
    g.fillStyle(fill, 1);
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
    } else {
      // A briefcase.
      g.fillRoundedRect(x + 3.5, y + 6, 9, 6.5, 1.2);
      g.lineStyle(1.2, 0xffffff, 1);
      g.strokeRect(x + 6, y + 4, 4, 2.2);
    }
  }

  /** The phone buzzes against the floor. The frame shivers with it. */
  private buzz(): void {
    audio.play('vibrate');
    const s = this.stage;
    if (!s || this.reduced) return;
    // In time with the two buzzes of the sound. Only the footage moves: the
    // notifications sit on the glass, the way they would.
    for (const t of [0, 500]) {
      this.time.delayedCall(t, () => {
        if (this.stage === s) s.jolt = 340;
      });
    }
  }

  /* ============================================================ 3. the room */

  private async room(): Promise<void> {
    audio.ambience('rain');
    // The rain sits under the music.
    audio.ambienceLevel(0.4);
    // Her room, empty, and where she actually is. Then one fact per shot.
    const facts: Fact[] = ROOM_SHOTS.map((_, i) => (i === 0 ? { text: whereLine(this.snap), source: '' } : STRESS_FACTS[i - 1] ?? { text: '', source: '' }));
    // The caption's fade-in is inside the reading time: the second of padding covers it.
    const holds = facts.map((f) => Math.max(MIN_SHOT, f.text ? readMs(f.text) : 0));
    this.prime(ROOM_SHOTS[0], holds[0] + DISSOLVE);
    // Give the first clip a moment to decode while the cards clear.
    await this.wait(this.reduced ? 100 : 400);
    this.shade?.setAlpha(0);
    let shadeUp = false;
    let shadeOn = false;
    for (let i = 0; i < ROOM_SHOTS.length; i += 1) {
      const k = ROOM_SHOTS[i];
      const fact = facts[i];
      const hold = holds[i];
      const c = this.clip(k, hold + DISSOLVE);
      this.cutTo(c, FOCUS.clip, (hold + DISSOLVE) / 1000, 0.03, true, i === 0 ? 900 : DISSOLVE);
      if (k === 'drip') this.dripSounds(c);
      // The next clip starts a second early, unseen.
      const next = ROOM_SHOTS[i + 1];
      if (next) this.time.delayedCall(Math.max(0, hold - 1000), () => this.prime(next, holds[i + 1] + DISSOLVE));
      if (!fact.text) {
        await this.waitOrTap(this.reduced ? 1500 : hold);
        continue;
      }
      const text = this.add.text(256, 384 - BAR - 26, fact.text, { ...filmStyle(10, '#ffffff'), align: 'center', lineSpacing: 2 }).setOrigin(0.5, 1).setDepth(30);
      balance(text, 420);
      // The citation: small, but big enough to actually read on a laptop.
      const src = this.add
        .text(256, 384 - BAR - 11, fact.source.toUpperCase(), { ...filmStyle(6.5, '#ffffff', 600), letterSpacing: 0.9 })
        .setOrigin(0.5, 1)
        .setDepth(30);
      // Off the subject: where it fills the lower third, the words go up top, under the bar.
      const up = CAPTION_TOP.includes(k);
      if (up) {
        text.setOrigin(0.5, 0).setY(BAR + 14);
        src.setOrigin(0.5, 0).setY(BAR + 14 + text.height + 5);
      }
      // The shade stays up across shots, and only moves when the caption does.
      if (!shadeOn || up !== shadeUp) {
        shadeUp = up;
        shadeOn = true;
        this.shade?.setFlipY(up).setY(up ? BAR : 384 - BAR - 120);
        this.tweens.add({ targets: this.shade, alpha: 1, duration: CAPTION_IN + 200 });
      }
      text.setAlpha(0);
      src.setAlpha(0);
      // The words come up with the picture, and go just before the next one.
      this.tweens.add({ targets: text, alpha: 1, duration: this.reduced ? 150 : CAPTION_IN, delay: this.reduced ? 0 : 200, ease: 'Sine.Out' });
      if (fact.source) this.tweens.add({ targets: src, alpha: 0.72, duration: CAPTION_IN, delay: 350 });
      await this.waitOrTap(hold - CAPTION_OUT);
      const out: object[] = [text, src];
      if (this.shade && (!next || CAPTION_TOP.includes(next) !== up)) {
        out.push(this.shade);
        shadeOn = false;
      }
      this.tweens.killTweensOf([text, src]);
      await this.tweenTo(out, { alpha: 0 }, CAPTION_OUT);
      text.destroy();
      src.destroy();
    }
  }

  /** A drop lands each time the drip clip comes round. */
  private dripSounds(c: Phaser.GameObjects.Container): void {
    const v = videoOf(c);
    if (v && this.stage?.c === c) this.stage.drip = { v, last: 0 };
  }

  /* ============================================================ 4. the kid */

  /**
   * Out of the dark, onto white: her as a little kid, staring straight out.
   * The words come in the empty corners, a beat apart, like she can't get
   * the sentence out in one go.
   */
  private async kid(): Promise<void> {
    this.textures.get('plate-kid').setFilter(Phaser.Textures.FilterMode.LINEAR);
    const c = this.add.container(0, 0, [this.add.image(0, 0, 'plate-kid').setOrigin(0).setDisplaySize(512, 384)]).setDepth(1);
    // The room dissolves to paper; the letterbox and grain go with it.
    const film = [...this.bars, this.grain, this.shade].filter((o): o is NonNullable<typeof o> => Boolean(o));
    this.tweens.add({ targets: film, alpha: 0, duration: 900, ease: 'Sine.InOut' });
    this.cutTo(c, FOCUS.kid, 14, 0.045, false, 1000);
    // Paper has no letterbox, but the bars fade rather than vanish.
    this.look(true);
    audio.ambience(null);
    await this.wait(1000);
    this.look(false);
    for (const b of this.bars) b.setAlpha(1);
    this.grain?.setAlpha(0.045);
    this.cameras.main.setBackgroundColor('#fefefe');
    // Let her look at us first.
    await this.wait(this.reduced ? 200 : 600);
    const [first, second] = KID_LINES;
    // Heavier than the font alone, to sit with the ink of the drawing.
    const lettering = { ...handStyle(27, INK), stroke: INK, strokeThickness: 0.7 };
    const a = this.add.text(30, 24, first, lettering).setOrigin(0, 0).setDepth(30).setAlpha(0);
    await this.tweenTo(a, { alpha: 1 }, this.reduced ? 150 : 800);
    await this.waitOrTap(Math.max(1400, readMs(first) - 400));
    const b = this.add.text(512 - 30, 384 - 22, second, lettering).setOrigin(1, 1).setDepth(30).setAlpha(0);
    await this.tweenTo(b, { alpha: 1 }, this.reduced ? 150 : 800);
    await this.waitOrTap(Math.max(2000, readMs(second)));
    this.tweens.add({ targets: [a, b], alpha: 0, duration: 700, onComplete: () => (a.destroy(), b.destroy()) });
  }

  /* ============================================================ 5. the page */

  private async page(): Promise<void> {
    const s = this.snap;
    this.textures.get('plate-page').setFilter(Phaser.Textures.FilterMode.LINEAR);
    const c = this.add.container(0, 0, [this.add.image(0, 0, 'plate-page').setOrigin(0).setDisplaySize(512, 384)]).setDepth(1);
    this.cutTo(c, FOCUS.page, 30, 0.08, false, 900);
    await this.wait(this.reduced ? 300 : 1200);

    // The title card goes in the white, far from her.
    const x = 170;
    const over = this.add.text(x, 120, 'DAY OVER', labelStyle(34, '#b3241b')).setOrigin(0.5).setDepth(30).setAlpha(0);
    const sub = this.add.text(x, 150, 'Monday wins this one.', labelStyle(12, INK)).setOrigin(0.5).setDepth(30).setAlpha(0);
    const hint = this.add
      .text(x, 168, s.count >= 2 ? 'Food and Maya give energy back. The clock never does.' : 'Every minute costs energy. Every one.', { ...labelStyle(10, '#5a5a5a', 220), align: 'center' })
      .setOrigin(0.5, 0)
      .setDepth(30)
      .setAlpha(0);
    audio.play('thud');
    await this.tweenTo([over, sub, hint], { alpha: 1 }, 800);
    this.buttons(x, 222);
  }

  private buttons(x: number, top: number): void {
    // Ink on the paper, like the page they sit on: a solid black block, and a plain line of text under it.
    const make = (y: number, label: string, primary: boolean, fn: () => void) => {
      const t = this.add
        .text(x, y, label, labelStyle(primary ? 14 : 11, primary ? '#fefefe' : '#5a5a5a'))
        .setOrigin(0.5)
        .setDepth(20)
        .setAlpha(0)
        .setInteractive({ useHandCursor: true });
      if (primary) t.setPadding(16, 6, 16, 7).setBackgroundColor(INK);
      else t.setPadding(10, 4, 10, 5);
      t.on('pointerover', () => (primary ? t.setBackgroundColor('#b3241b') : t.setColor(INK)));
      t.on('pointerout', () => (primary ? t.setBackgroundColor(INK) : t.setColor('#5a5a5a')));
      t.on('pointerdown', fn);
      this.tweens.add({ targets: t, alpha: 1, duration: this.reduced ? 1 : 500, delay: primary ? 0 : 120 });
      return t;
    };
    let gone = false;
    const again = () => {
      if (gone) return;
      gone = true;
      // TEMP MUSIC plays on under the page until she leaves it.
      audio.stopScore(0.5);
      audio.play('wake');
      gameStore.restartDay();
      this.cameras.main.fadeOut(this.reduced ? 80 : 500, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(SCENE.dorm));
    };
    const title = () => {
      if (gone) return;
      gone = true;
      audio.stopScore(0.3);
      gameStore.reset();
      this.scene.start(SCENE.title);
    };
    make(top, 'Try Monday again', true, again);
    make(top + 30, 'Title screen', false, title);
    // Not straight away: Space was skipping the lines a second ago.
    this.time.delayedCall(1000, () =>
      this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
        if (!e.repeat && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE')) again();
      }),
    );
  }

  /* ============================================================ helpers */

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(ms, () => resolve()));
  }

  /** Waits, or less if the player taps or presses a key. */
  private waitOrTap(ms: number): Promise<void> {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        this.input.off('pointerdown', finish);
        this.input.keyboard?.off('keydown', finish);
        resolve();
      };
      this.time.delayedCall(ms, finish);
      // Not the press that landed the last line.
      this.time.delayedCall(350, () => {
        if (done) return;
        this.input.on('pointerdown', finish);
        this.input.keyboard?.on('keydown', finish);
      });
    });
  }

  private tweenTo(targets: object | object[], props: Record<string, number>, ms: number): Promise<void> {
    return new Promise((resolve) => this.tweens.add({ targets, ...props, duration: ms, onComplete: () => resolve() }));
  }
}

/** When, into each loop of the drip clip, the drop hits the sink. Matches tools/cutscenes/room. */
const DRIP_LANDS_MS = 2740; // drop lets go at frame 62 (2542 ms) and hits the basin off-frame ~8 frames later

/**
 * Wraps a caption into lines of about equal length, the way subtitles are set,
 * instead of filling the first line and leaving one or two words alone on the next.
 */
function balance(t: Phaser.GameObjects.Text, max: number): void {
  const one = t.width;
  if (one <= max) return;
  const lines = Math.ceil(one / max);
  for (let w = Math.ceil(one / lines) + 6; w <= max; w += 8) {
    t.setWordWrapWidth(w, true);
    if (t.getWrappedText().length <= lines) return;
  }
  t.setWordWrapWidth(max, true);
}

function videoOf(c: Phaser.GameObjects.Container): Phaser.GameObjects.Video | undefined {
  return c.list.find((o): o is Phaser.GameObjects.Video => o instanceof Phaser.GameObjects.Video);
}

/** What the day looked like when it stopped. Read before anything resets it. */
function snapshot(): Snapshot {
  const run = gameStore.run;
  const step = gameStore.meta.step;
  const place = jobOf(gameStore.sim.job).place;
  const where: Record<string, string> = {
    morning: 'The dorm floor',
    class: 'The hallway outside class',
    lunch: 'Under a café table',
    shift: `The back room at ${place}`,
    desk: 'The library floor',
  };
  return {
    time: gameStore.sim.time,
    where: where[step] ?? 'The floor',
    step,
    left: 6 - run.work.filter((m) => m === 'hand' || m === 'ai').length,
    hurt: [...(run.hurt ?? [])],
    bonds: run.bonds.length,
    count: gameStore.meta.breakdowns ?? 1,
    place,
    maya: run.maya,
    wellbeing: gameStore.sim.resources.wellbeing,
  };
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
