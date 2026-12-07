import Phaser from 'phaser';
import { DECOR_PAD } from '../art/decor';
import { ICON_PAD } from '../art/minigameArt';
import { animFrameRate, clockTickMs, feltEnergy, fumbleChance, moodFor, moveSpeed, STRESS, stressOf, WELLBEING } from '../config/balanceConfig';
import { dueNotice, NOTICE_GAP_MS, noticeText } from '../data/notifications';
import { FLAVOR, mayaLine } from '../data/dialogue';
import { ROOMS, distanceTo, markerAnchors, type InteractionDef, type Point, type RoomId } from '../data/rooms';
import { audio } from '../systems/AudioSystem';
import { DialogueController, type SpokenChoice, type SpokenLine } from '../systems/DialogueSystem';
import { friendsOf, GOALS, gameStore } from '../systems/GameState';
import { clock, parseClock } from '../systems/clock';
import { nearestInRange, tappedInteraction } from '../systems/InteractionSystem';
import { MinigameController, type MinigameId } from '../systems/MinigameSystem';
import { Movement } from '../systems/MovementSystem';
import { announce, prefersReducedMotion } from '../systems/motion';
import { deltaParts } from '../systems/ResourceSystem';
import type { Bond, OutcomeEvent } from '../types';
import { HUD } from '../ui/HUD';
import { showNoticeCard } from '../ui/phone';
import { StressReadout } from '../ui/StressReadout';
import { CREAM, labelStyle } from '../ui/theme';
import { RoomLighting } from '../art/lighting';
import { SCENE } from '../config/gameConfig';
import { animKey, spriteKey } from '../data/characters';

function worldDepth(y: number): number {
  return 8 + Math.min(150, y * 0.4);
}

/** Day 1 energy warnings: [at or below, toast]. Ordered high to low. */
const ENERGY_WARNINGS: Array<[number, string]> = [
  [30, 'Energy 30: tired. The clock moves faster now.'],
  [15, 'Energy 15: running on fumes.'],
  [5, 'Energy 5: one more push and you break.'],
];

const PLACES: Record<RoomId, string> = {
  dorm: 'Ellicott Hall · Your Room',
  classroom: 'Kirwan Hall · Math 141',
  cafe: 'Stamp Union Café',
  library: 'McKeldin Library',
};

/** Ambient NPC emotes per room: [npc id, emote] pairs picked at random. */
const NPC_CHATTER: Record<RoomId, Array<[string, string]>> = {
  dorm: [],
  classroom: [
    ['student-a', 'dots'],
    ['student-b', 'note'],
    ['student-c', 'zzz'],
    ['student-a', 'sweat'],
    ['professor', 'exclaim'],
  ],
  cafe: [
    ['coworker', 'note'],
    ['friend', 'heart'],
    ['coworker', 'sparkle'],
    ['friend', 'exclaim'],
  ],
  library: [
    ['librarian', 'dots'],
    ['librarian', 'zzz'],
  ],
};

/** Maya's sprite ids across rooms. */
const MAYA_IDS = new Set(['student-a', 'friend']);

export abstract class BasePlayScene extends Phaser.Scene {
  abstract readonly roomId: RoomId;
  abstract readonly backgroundKey: string;

  protected mover!: Movement;
  protected player!: Phaser.GameObjects.Sprite;
  protected dialogue!: DialogueController;
  protected minigame!: MinigameController;
  protected hud!: HUD;
  protected asleep = false;
  /** Where the "Wake up" marker goes while the student is asleep: arrow over her in bed, glow on the bed. */
  protected wakeMarkerAt?: { marker: Point; glow: Point };
  protected scripted = false;
  protected pose: 'none' | 'study' | 'react' = 'none';

  private shadow!: Phaser.GameObjects.Ellipse;
  private wash!: Phaser.GameObjects.Rectangle;
  private nearPrompt!: Phaser.GameObjects.Text;
  protected alive = true;
  private leaving = false;
  protected goals: string[] = [];
  private goalWait: { ids: string[]; resolve: (id: string | null) => void } | null = null;
  private markers: Phaser.GameObjects.GameObject[] = [];
  private markerKey = '';
  private hint?: Phaser.GameObjects.Text;
  private skipResolver: (() => void) | null = null;
  private stepMs = 0;
  private wasd?: { W: Phaser.Input.Keyboard.Key; A: Phaser.Input.Keyboard.Key; S: Phaser.Input.Keyboard.Key; D: Phaser.Input.Keyboard.Key };
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  protected npcSprites = new Map<string, Phaser.GameObjects.Sprite>();
  private dustMs = 0;
  private tiredMs = 0;
  private toasts: Phaser.GameObjects.Container[] = [];
  /** STRESS: the readout, and the value it last showed (jumps are measured from here). */
  private stress!: StressReadout;
  private stressShown = 0;
  /**
   * Holds the STRESS readout while a scene settles several changes that belong together (lunch:
   * the chat's cost, then the meal), so it shows one net change instead of a spike and a dip.
   */
  protected holdStress = false;
  /** Phone notifications: real time free to walk, and when the last one landed. */
  private freeMs = 0;
  private sceneMs = 0;
  private lastNoticeAt = -Infinity;

  create(): void {
    this.alive = true;
    this.leaving = false;
    // Phaser reuses scene instances (a breakdown restarts the day into the same scene, and Day 2
    // revisits Day 1's rooms): anything a previous visit left set must start clean.
    this.collapsed = false;
    this.toasts = [];
    this.holdStress = false;
    this.scripted = false;
    this.vignette = undefined;
    this.grey = undefined;
    this.beatMs = 0;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.alive = false;
    });
    gameStore.setScene(this.scene.key);
    const room = ROOMS[this.roomId];
    this.add.image(0, 0, this.backgroundKey).setOrigin(0).setDepth(0);
    new RoomLighting(this, this.backgroundKey, 160);
    // Props are baked into the background; these copies sit in the depth order so the
    // player is hidden when walking behind one.
    room.decor.forEach((d, i) => {
      this.add
        .image(d.x - DECOR_PAD, d.y - d.rise - DECOR_PAD, `${this.backgroundKey}-decor-${i}`)
        .setOrigin(0)
        .setDepth(worldDepth(d.y + d.h) + 0.01);
    });
    this.wash = this.add.rectangle(256, 192, 512, 384, 0x5c6f8c, 0).setDepth(55);
    for (const item of room.furniture) {
      if (item.kind === 'window' && !prefersReducedMotion()) this.addDustMotes(item.x, item.w, room.wallH);
      if (item.kind === 'lamp' && !prefersReducedMotion()) {
        const glow = this.add.image(item.x + 8, item.y + 4, 'glow').setDepth(4).setAlpha(0.75);
        this.tweens.add({ targets: glow, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });
      }
    }
    for (const npc of room.npcs) {
      this.add.ellipse(npc.x, npc.y, 18, 6, 0x1a1008, 0.28).setDepth(worldDepth(npc.y) - 1);
      const sprite = this.add.sprite(npc.x, npc.y, npc.look, 0).setOrigin(0.5, 1).setDepth(worldDepth(npc.y));
      sprite.setFlipX(Boolean(npc.flip));
      sprite.play(`${npc.look}-idle`);
      this.npcSprites.set(npc.id, sprite);
    }
    this.markFaces();
    this.mover = new Movement(this.roomId, room.spawn.x, room.spawn.y);
    this.shadow = this.add.ellipse(room.spawn.x, room.spawn.y, 18, 6, 0x1a1008, 0.3).setDepth(9);
    this.player = this.add.sprite(room.spawn.x, room.spawn.y, spriteKey('ok'), 0).setOrigin(0.5, 1).setDepth(30);
    this.nearPrompt = this.add
      .text(0, 0, '', labelStyle(10, '#fff8eb'))
      .setOrigin(0.5, 1)
      .setDepth(175)
      .setBackgroundColor('#2b1b10')
      .setPadding(4, 2, 4, 2)
      .setVisible(false);
    this.hud = new HUD(this, () => this.askRestart());
    this.dialogue = new DialogueController(this);
    this.minigame = new MinigameController(this);
    this.stress = new StressReadout(this, () => !this.minigame.active);
    this.stressShown = this.stressNow();
    this.freeMs = 0;
    this.sceneMs = 0;
    this.lastNoticeAt = -Infinity;
    this.bindInput();
    this.startAmbience();
    this.cameras.main.fadeIn(prefersReducedMotion() ? 70 : 320, 36, 24, 16);
    void this.onReady();
  }

  /** Stardew-style plaque announcing where and when we are. */
  protected locationCard(place = PLACES[this.roomId]): void {
    const plate = this.add.container(256, 30).setDepth(186);
    const g = this.add.graphics();
    g.fillStyle(0x140b05, 0.4);
    g.fillRect(-118, 3, 240, 40);
    g.fillStyle(0x2b1b10, 1);
    g.fillRect(-120, 0, 240, 40);
    g.fillStyle(0x8f5834, 1);
    g.fillRect(-118, 2, 236, 36);
    g.fillStyle(0xfff6e5, 1);
    g.fillRect(-114, 6, 228, 28);
    g.fillStyle(0xd99b4e, 1);
    for (const [rx, ry] of [
      [-117, 3],
      [114, 3],
      [-117, 34],
      [114, 34],
    ]) {
      g.fillRect(rx, ry, 3, 3);
    }
    const title = this.add.text(0, 20, place, labelStyle(15, '#7a4424')).setOrigin(0.5);
    plate.add([g, title]);
    if (prefersReducedMotion()) {
      plate.setY(56);
      this.time.delayedCall(1600, () => plate.destroy());
      return;
    }
    plate.setY(10).setAlpha(0);
    this.tweens.add({ targets: plate, y: 56, alpha: 1, duration: 380, ease: 'Back.Out' });
    this.tweens.add({ targets: plate, y: 30, alpha: 0, delay: 2000, duration: 380, onComplete: () => plate.destroy() });
  }

  /** Little speech-bubble emote above a character. */
  protected emote(target: Phaser.GameObjects.Sprite | 'player', kind: string, ms = 1300): void {
    if (!this.alive) return;
    const key = `emote-${kind}`;
    if (!this.textures.exists(key)) return;
    const sprite = target === 'player' ? this.player : target;
    if (!sprite.visible) return;
    // Origin skips the icon margin so the bubble's tail sits where it always has.
    const bubble = this.add.image(sprite.x + 8, sprite.y - 44, key).setDepth(178);
    bubble.setOrigin(0.5, 1 - ICON_PAD / bubble.height);
    if (prefersReducedMotion()) {
      this.time.delayedCall(ms, () => bubble.destroy());
      return;
    }
    bubble.setScale(0.2);
    this.tweens.add({ targets: bubble, scale: 1, duration: 160, ease: 'Back.Out' });
    this.tweens.add({ targets: bubble, y: bubble.y - 3, duration: 400, yoyo: true, repeat: Math.max(0, Math.floor(ms / 800) - 1) });
    this.tweens.add({ targets: bubble, alpha: 0, delay: ms, duration: 220, onComplete: () => bubble.destroy() });
    if (target === 'player') {
      this.time.addEvent({
        delay: 16,
        repeat: Math.ceil(ms / 16),
        callback: () => {
          if (bubble.active) bubble.setX(this.player.x + 8);
        },
      });
    }
  }

  /** Phone notification sliding in under the HUD. Tone 'due' stacks up as burden; 'done' celebrates. */
  /**
   * Day 1 has no meter, so the body says it instead: one warning per threshold per day,
   * held until no mini-game covers the toast.
   */
  private warnEnergy(energy: number): void {
    const run = gameStore.run;
    const warned = run.energyWarned ?? [];
    const due = ENERGY_WARNINGS.filter(([at]) => energy <= at && !warned.includes(at));
    if (!due.length) return;
    // Crossing two thresholds at once only shows the lowest.
    run.energyWarned = [...warned, ...due.map(([at]) => at)];
    gameStore.save();
    this.toast(due[due.length - 1][1], 'due');
    this.emote('player', 'sweat');
  }

  /** The first time the hearts run low on a day: one toast saying who will notice. */
  private warnWellbeing(): void {
    const run = gameStore.run;
    if (run.lowWarned || run.done || gameStore.sim.resources.wellbeing >= WELLBEING.low) return;
    run.lowWarned = true;
    gameStore.save();
    this.toast('Wellbeing low. Words come out wrong.', 'due');
    this.emote('player', 'dots');
  }

  protected toast(text: string, tone: 'due' | 'done' | 'info' = 'due'): void {
    if (!this.alive) return;
    audio.play(tone === 'done' ? 'coin' : 'notify');
    const index = this.toasts.length;
    const y = 58 + index * 30;
    const box = this.add.container(520, y).setDepth(187);
    const g = this.add.graphics();
    const edge = tone === 'done' ? 0x4fae5b : tone === 'due' ? 0xd94b43 : 0x4f8bc9;
    g.fillStyle(0x140b05, 0.4);
    g.fillRect(2, 2, 176, 26);
    g.fillStyle(0x2e3846, 1);
    g.fillRect(0, 0, 176, 26);
    g.fillStyle(edge, 1);
    g.fillRect(0, 0, 4, 26);
    const icon = this.add.image(16, 13, 'mg-phone').setScale(1.2);
    const label = this.add.text(30, 13, text, labelStyle(10, '#f2f6ff', 144)).setOrigin(0, 0.5);
    box.add([g, icon, label]);
    this.toasts.push(box);
    const hold = prefersReducedMotion() ? 2600 : 3200;
    this.tweens.add({ targets: box, x: 330, duration: prefersReducedMotion() ? 1 : 260, ease: 'Cubic.Out' });
    this.time.delayedCall(hold, () => {
      this.tweens.add({
        targets: box,
        x: 520,
        duration: 240,
        onComplete: () => {
          box.destroy();
          this.toasts = this.toasts.filter((t) => t !== box);
        },
      });
    });
  }


  /** Dust drifting through a window's light shaft, drawn over the lighting so it catches the sun. */
  private addDustMotes(x: number, w: number, wallH: number): void {
    const night = this.backgroundKey.includes('night') || this.backgroundKey === 'bg-library';
    for (let i = 0; i < 9; i += 1) {
      const t = Math.random();
      const y = wallH + 6 + t * 100;
      const mx = x + 4 + Math.random() * (w - 8) + t * 50;
      const mote = this.add
        .rectangle(Math.round(mx), Math.round(y), 1, 1, night ? 0xbcd0ff : 0xfff2c8, 0)
        .setDepth(161);
      const drift = () => {
        if (!mote.active) return;
        this.tweens.add({
          targets: mote,
          x: mote.x + Phaser.Math.Between(-6, 8),
          y: mote.y + Phaser.Math.Between(-5, 6),
          alpha: { from: 0, to: night ? 0.45 : 0.85 },
          duration: Phaser.Math.Between(2600, 4200),
          yoyo: true,
          onComplete: drift,
        });
      };
      this.time.delayedCall(Math.random() * 2500, drift);
    }
  }
  private startAmbience(): void {
    if (prefersReducedMotion()) return;
    const chatter = NPC_CHATTER[this.roomId];
    if (chatter.length) {
      this.time.addEvent({
        delay: 3800,
        loop: true,
        callback: () => {
          if (this.dialogue.isOpen || this.minigame.active) return;
          const [id, kind] = Phaser.Utils.Array.GetRandom(chatter);
          const sprite = this.npcSprites.get(id);
          if (sprite) this.emote(sprite, kind, 1500);
        },
      });
    }
    const motes = (area: { x: number; y: number; w: number; h: number }, key: string, tint: number, rise: number) => {
      this.time.addEvent({
        delay: 420,
        loop: true,
        callback: () => {
          const bit = this.add
            .image(area.x + Math.random() * area.w, area.y + Math.random() * area.h, key)
            .setDepth(60)
            .setTint(tint)
            .setAlpha(0)
            .setScale(key === 'fx-steam' ? 1.5 : 0.5);
          this.tweens.add({ targets: bit, alpha: key === 'fx-steam' ? 0.7 : 0.55, duration: 600, yoyo: true, hold: 600 });
          this.tweens.add({
            targets: bit,
            y: bit.y - rise,
            x: bit.x + (Math.random() * 16 - 8),
            duration: 1900,
            onComplete: () => bit.destroy(),
          });
        },
      });
    };
    if (this.roomId === 'dorm') motes({ x: 40, y: 110, w: 110, h: 110 }, 'fx-dust', 0xfff3c4, 18);
    if (this.roomId === 'cafe') motes({ x: 46, y: 104, w: 12, h: 4 }, 'fx-steam', 0xffffff, 26);
    if (this.roomId === 'library') motes({ x: 280, y: 170, w: 50, h: 40 }, 'fx-dust', 0xffd98a, 14);
    if (this.roomId === 'classroom') motes({ x: 160, y: 40, w: 180, h: 50 }, 'fx-dust', 0xffffff, 10);
  }

  update(_time: number, delta: number): void {
    if (!this.alive) return;
    const dt = Math.min(delta, 48) / 1000;
    this.mover.frozen = this.asleep || this.dialogue.isOpen || this.hud.journalOpen || this.minigame.active;
    if (this.mover.frozen || this.scripted || this.dialogue.isOpen || this.minigame.active) this.mover.setInput(0, 0);
    else this.readKeys();
    this.mover.update(dt, this.mover.frozen ? 0 : moveSpeed(gameStore.sim.resources.energy));
    this.syncPlayer();
    this.hud.update();
    const energy = gameStore.sim.resources.energy;
    const stress = this.stressNow();
    // The world reacts to stress: on healthy hearts that is the energy it always was; low hearts make it heavier.
    const felt = feltEnergy(stress);
    this.wash.setAlpha(felt > 60 ? 0 : felt > 30 ? 0.08 : felt > 15 ? 0.16 : 0.24);
    this.exhaustion(felt, delta);
    // Stress 100 is the breakdown (energy 0 always is; low hearts get there a little sooner).
    if (stress >= 100 && gameStore.straining) {
      this.collapse();
      return;
    }
    this.watchStress(stress);
    this.phone(delta);
    if (gameStore.straining && !this.minigame.active) this.warnEnergy(energy);
    if (!this.minigame.active && !this.dialogue.isOpen) this.warnWellbeing();
    if (this.mover.moving && this.hint) {
      this.hint.destroy();
      this.hint = undefined;
    }
    if (this.mover.moving && !this.mover.frozen) {
      this.stepMs += delta;
      this.dustMs += delta;
      if (this.stepMs > 340) {
        this.stepMs = 0;
        audio.play('step');
      }
      if (this.dustMs > 230 && !prefersReducedMotion()) {
        this.dustMs = 0;
        const puff = this.add.image(this.mover.x + (Math.random() * 6 - 3), this.mover.y - 1, 'fx-dust').setDepth(9).setAlpha(0.8);
        this.tweens.add({ targets: puff, alpha: 0, scale: 1.8, y: puff.y - 4, duration: 420, onComplete: () => puff.destroy() });
      }
    } else if (!this.asleep && !this.dialogue.isOpen && !this.minigame.active && energy <= 30) {
      this.tiredMs += delta;
      if (this.tiredMs > 5200) {
        this.tiredMs = 0;
        this.emote('player', 'sweat', 1200);
      }
    }
    this.refreshMarkers();
    this.updateNearPrompt();
  }

  protected stressNow(): number {
    const { energy, wellbeing } = gameStore.sim.resources;
    return stressOf(energy, wellbeing);
  }

  /**
   * Shows STRESS when it jumps. A mini-game's cost waits until the mini-game is
   * over, then shows as one jump from where it was. Falls (food, Maya) show small.
   */
  private watchStress(stress: number): void {
    // One at a time: a jump that lands while one is up waits for it to go.
    if (this.minigame.active || this.collapsed || this.stress.showing || this.holdStress) return;
    const top = this.dialogue.isOpen;
    if (stress < this.stressShown) {
      if (this.stressShown - stress >= STRESS.drop) this.stress.show(this.stressShown, stress, false, top);
      this.stressShown = stress;
      return;
    }
    if (stress - this.stressShown >= STRESS.jump) {
      this.stress.show(this.stressShown, stress, false, top);
      this.stressShown = stress;
    }
  }

  /**
   * Her phone, while she is free to walk around: never over a mini-game, a
   * conversation, a cutscene or the journal, never in the first seconds of a
   * room, and never two at once. Each one costs its energy, and shows it as stress.
   */
  private phone(delta: number): void {
    this.sceneMs += delta;
    const free =
      Boolean(this.goalWait) &&
      !this.asleep &&
      !this.scripted &&
      !this.leaving &&
      !this.dialogue.isOpen &&
      !this.minigame.active &&
      !this.hud.journalOpen &&
      !this.stress.showing &&
      this.toasts.length === 0;
    this.freeMs = free ? this.freeMs + delta : 0;
    if (this.freeMs < 1200 || this.sceneMs < 3200 || this.time.now - this.lastNoticeAt < NOTICE_GAP_MS) return;
    const run = gameStore.run;
    const ctx = {
      now: this.minutesNow,
      wellbeing: gameStore.sim.resources.wellbeing,
      bonds: run.bonds,
      hurt: run.hurt ?? [],
      fed: Boolean(run.fed),
    };
    const notice = dueNotice(gameStore.meta.day, ctx.now, run.notified ?? [], ctx);
    if (!notice) return;
    this.lastNoticeAt = this.time.now;
    const text = noticeText(notice, ctx);
    audio.play('vibrate');
    showNoticeCard(this, notice.app, notice.from, text);
    announce(`${notice.from}: ${text}`);
    if (!prefersReducedMotion()) this.cameras.main.shake(90, 0.0015);
    // The cost lands a beat after the buzz, once it has been read a little.
    this.time.delayedCall(900, () => {
      if (!this.alive) return;
      const from = this.stressShown;
      gameStore.notify(notice.id, notice.energy);
      const to = this.stressNow();
      if (to >= 100 && gameStore.straining) return; // update() takes it from here
      // Under the jump threshold, or something else on screen: watchStress shows it with the next change.
      if (this.minigame.active || this.stress.showing || to - from < STRESS.jump) return;
      this.stress.show(from, to, false, this.dialogue.isOpen);
      this.stressShown = to;
    });
  }

  protected abstract onReady(): Promise<void>;

  protected say(line: SpokenLine): Promise<void> {
    if (!this.alive) return Promise.resolve();
    return this.dialogue.say(line);
  }

  protected choose(line: SpokenLine, choices: SpokenChoice[]): Promise<string> {
    if (!this.alive) return Promise.resolve('');
    return this.dialogue.choose(line, choices);
  }

  protected playMinigame(id: MinigameId): Promise<void> {
    if (!this.alive) return Promise.resolve();
    return this.minigame.play(id);
  }

  protected waitFor(ids: string[]): Promise<string | null> {
    this.goals = ids;
    this.markerKey = '';
    return new Promise((resolve) => {
      this.goalWait = { ids, resolve };
    });
  }

  /** Drops whatever waitFor is pending; it resolves with null. */
  protected cancelWait(): void {
    const wait = this.goalWait;
    this.goalWait = null;
    this.goals = [];
    this.markerKey = '';
    this.clearMarkers();
    wait?.resolve(null);
  }

  /**
   * Time is the resource. While the player is free to walk around, the clock
   * runs (one game minute every half second, faster when exhausted). Dialogue, choices and mini-games
   * pause it; what they cost is charged by the scene. Resolves with the picked
   * interaction, or null when the deadline arrives.
   */
  protected roam(ids: string[], deadline: number, label: string): Promise<string | null> {
    gameStore.setNext(label, deadline);
    const now = () => parseClock(gameStore.sim.time) ?? deadline;
    if (now() >= deadline) return Promise.resolve(null);
    const warned = new Set<number>();
    // The tired clock runs faster: a game minute every 400 ms fresh, every 160 ms near empty.
    let acc = 0;
    const ticker = this.time.addEvent({
      delay: 40,
      loop: true,
      callback: () => {
        if (!this.alive || this.dialogue.isOpen || this.minigame.active || this.hud.journalOpen || this.scripted) return;
        acc += 40;
        const tick = clockTickMs(feltEnergy(this.stressNow()), gameStore.meta.day === 1) * (prefersReducedMotion() ? 1.4 : 1);
        if (acc < tick) return;
        acc -= tick;
        const t = now() + 1;
        const before = this.stressNow();
        gameStore.setTime(clock(t));
        // The clock's slow drain is folded in silently: only jumps get the readout.
        const after = this.stressNow();
        if (after > before && this.stressShown >= before) this.stressShown += after - before;
        const left = deadline - t;
        if (left <= 10 && left > 0) audio.note(left % 2 ? 7 : 6, 0.025);
        for (const mark of [30, 15, 5]) {
          if (left <= mark && !warned.has(mark)) {
            warned.add(mark);
            this.toast(`${label}: ${mark} min`, 'due');
            if (mark <= 15) this.cameras.main.shake(90, 0.002);
          }
        }
        if (t >= deadline) this.cancelWait();
      },
    });
    return this.waitFor(ids).then((id) => {
      ticker.remove(false);
      return id;
    });
  }

  /**
   * Day 1, after A Silent Voice: everyone you have not connected with wears an
   * X over their face. The class is a teacher and a room of strangers. Maya's X
   * loses a stroke for each moment you share.
   *
   * Day 2: everyone walks in still wearing theirs, Maya included, because you
   * have not worked with anybody yet. They only come off at the round table
   * (src/minigames/roundtable.ts). After it, Maya's stays on if hers did there;
   * the rest of the room's stay on only if most of the table's did.
   */
  private faceMarks = new Map<string, Phaser.GameObjects.Graphics[]>();

  protected markFaces(): void {
    this.faceMarks.forEach((marks) => marks.forEach((g) => g.destroy()));
    this.faceMarks.clear();
    const table = gameStore.onDay2 ? gameStore.run.table : undefined;
    for (const [id, sprite] of this.npcSprites) {
      if (id === 'professor') continue;
      let strokes: number;
      if (!gameStore.onDay2) strokes = MAYA_IDS.has(id) ? Math.max(0, GOALS.bonds - gameStore.run.bonds.length) : 2;
      else if (!table) strokes = 2;
      // Maya: off if it came off at the table, or if lunch with her went well (a 'lunch' bond on Day 2).
      else if (MAYA_IDS.has(id)) strokes = (table.xOn ?? []).includes('maya') && !gameStore.run.bonds.includes('lunch') ? 2 : 0;
      // The rest of the room follows the table: if most of it kept its X, so do they.
      else strokes = (table.xOn ?? []).length >= 3 ? 2 : 0;
      const marks: Phaser.GameObjects.Graphics[] = [];
      for (let i = 0; i < strokes; i += 1) marks.push(this.drawStroke(sprite, i === 0 ? 1 : -1));
      this.faceMarks.set(id, marks);
    }
  }

  private drawStroke(sprite: Phaser.GameObjects.Sprite, dir: 1 | -1): Phaser.GameObjects.Graphics {
    const g = this.add.graphics().setDepth(sprite.depth + 0.5);
    // The face: eyes and nose sit 29px above the feet in every 24x40 look.
    g.setPosition(sprite.x, sprite.y - 29);
    const r = 6;
    g.lineStyle(5, 0x1d2b4a, 0.9);
    g.lineBetween(-r * dir, -r, r * dir, r);
    g.lineStyle(3, 0x5b8fe0, 1);
    g.lineBetween(-r * dir, -r, r * dir, r);
    return g;
  }

  /** Peels one stroke off Maya's X. */
  private peelMaya(): void {
    for (const id of MAYA_IDS) {
      const stroke = this.faceMarks.get(id)?.pop();
      if (!stroke) continue;
      if (prefersReducedMotion()) {
        stroke.destroy();
        continue;
      }
      this.tweens.add({
        targets: stroke,
        y: stroke.y + 26,
        angle: 40,
        alpha: 0,
        duration: 650,
        ease: 'Quad.In',
        onComplete: () => stroke.destroy(),
      });
    }
  }

  /** A moment with Maya. The second one makes you friends. */
  protected async bond(kind: Bond): Promise<void> {
    if (gameStore.run.bonds.includes(kind)) return;
    if (gameStore.onDay2) return this.bondDay2(kind);
    gameStore.addBond(kind);
    this.emote('player', 'heart');
    this.peelMaya();
    const n = gameStore.run.bonds.length;
    if (n === GOALS.bonds) {
      audio.play('heart');
      this.toast('Goal: made a friend', 'done');
      await this.say({ speaker: 'Maya', text: mayaLine('friends', gameStore.sim.resources.wellbeing) });
    } else if (n < GOALS.bonds) {
      audio.play('pop');
      this.toast(`Friendship ${n}/${GOALS.bonds}`, 'info');
    }
  }

  /**
   * Day 2 friends are the Xs that came off (friendsOf), not a count of moments. A moment is still
   * saved, but the only thing it can change is Maya: a good lunch takes her X off. Say so only then.
   */
  private async bondDay2(kind: Bond): Promise<void> {
    const before = friendsOf(gameStore.run).includes('maya');
    gameStore.addBond(kind);
    this.emote('player', 'heart');
    if (kind !== 'lunch') return;
    this.peelMaya();
    this.peelMaya();
    if (before || !friendsOf(gameStore.run).includes('maya')) return;
    audio.play('heart');
    this.toast('Maya is a friend now', 'done');
    await this.say({ speaker: 'Maya', text: mayaLine('friends', gameStore.sim.resources.wellbeing) });
  }

  /**
   * Answering Maya. One reply meets her; the other pushes her away, and both
   * sound reasonable. Nothing marks which is which (same preview on both, random
   * order); her answer tells you afterwards. The one that lands badly costs the
   * moment and wellbeing. Exhausted or low, the replies also blur together (see
   * DialogueController). Resolves true for the one that meets her.
   */
  protected async reply(bond: Bond, prompt: string, kind: string, harsh: string, hurtLine: string, preview = ''): Promise<boolean> {
    const id = await this.choose({ speaker: 'You', text: prompt }, [
      { id: 'kind', label: kind, preview, tone: 'kind' },
      { id: 'harsh', label: harsh, preview, tone: 'harsh' },
    ]);
    if (!this.alive) return false;
    if (id === 'kind') return true;
    const lost = gameStore.hurt(bond);
    for (const mid of MAYA_IDS) {
      const sprite = this.npcSprites.get(mid);
      if (sprite) this.emote(sprite, 'dots', 1600);
    }
    audio.play('drain');
    await this.say({ speaker: 'Maya', text: hurtLine });
    if (!this.alive) return false;
    this.emote('player', 'dots');
    if (lost) this.toast(`Landed wrong: −${lost} wellbeing`, 'due');
    return false;
  }

  /** Spends game minutes on something the player chose, and shows it. */
  protected spend(minutes: number): void {
    const t = (parseClock(gameStore.sim.time) ?? 0) + minutes;
    gameStore.setTime(clock(t));
    if (minutes >= 5) this.toast(`−${minutes} min`, 'info');
  }

  protected get minutesNow(): number {
    return parseClock(gameStore.sim.time) ?? 0;
  }

  protected showHint(text: string): void {
    this.hint?.destroy();
    this.hint = this.add.text(256, 56, text, labelStyle(11, CREAM, 380)).setOrigin(0.5, 0).setDepth(180);
    this.hint.setBackgroundColor('#2b1b10');
    this.hint.setPadding(8, 4, 8, 4);
  }

  protected banner(text: string): void {
    const note = this.add.text(256, 64, text, labelStyle(12, '#ffd97d')).setOrigin(0.5).setDepth(180);
    note.setBackgroundColor('#2b1b10');
    note.setPadding(10, 4, 10, 4);
    this.tweens.add({
      targets: note,
      alpha: 0,
      delay: prefersReducedMotion() ? 450 : 1200,
      duration: 320,
      onComplete: () => note.destroy(),
    });
  }

  protected showOutcome(outcome: OutcomeEvent | null): void {
    if (!outcome) return;
    const parts = deltaParts(outcome);
    if (parts.length) announce(parts.join('. '));
    if (outcome.assignmentsCompleted > 0) audio.play('complete');
    else if (parts.length) audio.play('ui');
    if (outcome.assignmentsAdded > 0) this.emote('player', 'exclaim');
    else if (outcome.deltas.wellbeing > 0) this.emote('player', 'heart');
    else if (gameStore.sim.resources.energy <= 30) this.emote('player', 'sweat');
    else if (outcome.deltas.wellbeing < 0) this.emote('player', 'dots');
    let y = Math.max(78, this.mover.y - 46);
    for (const part of parts) {
      const color = part.includes('Energy')
        ? '#ffd152'
        : part.includes('Wellbeing')
          ? '#ff8585'
          : part.includes('Free')
            ? '#88e08f'
            : part.includes('Learning')
              ? '#9cc8ff'
              : CREAM;
      const text = this.add
        .text(this.mover.x, y, part, labelStyle(10, color))
        .setOrigin(0.5)
        .setDepth(190)
        .setStroke('#24150b', 3);
      if (prefersReducedMotion()) this.time.delayedCall(900, () => text.destroy());
      else this.tweens.add({ targets: text, y: y - 18, alpha: 0, duration: 1250, onComplete: () => text.destroy() });
      y -= 13;
    }
  }

  protected reactTo(outcome: OutcomeEvent): void {
    if (outcome.deltas.wellbeing > 0 || (outcome.deltas.energy > 0 && outcome.deltas.wellbeing >= 0)) this.pose = 'react';
    this.time.delayedCall(1000, () => {
      if (this.pose === 'react') this.pose = 'none';
    });
  }

  protected walkTo(x: number, y: number): Promise<void> {
    this.scripted = true;
    return new Promise((resolve) => {
      this.mover.walkTo(x, y, () => {
        this.scripted = false;
        resolve();
      });
    });
  }

  protected skippable(ms: number, text: string): Promise<void> {
    this.scripted = true;
    const label = this.add.text(256, 78, text, labelStyle(10, CREAM, 340)).setOrigin(0.5).setDepth(185);
    label.setBackgroundColor('#2b1b10');
    label.setPadding(8, 4, 8, 4);
    const duration = prefersReducedMotion() ? Math.min(ms, 400) : ms;
    return new Promise((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        label.destroy();
        this.scripted = false;
        this.skipResolver = null;
        resolve();
      };
      this.skipResolver = finish;
      this.time.delayedCall(duration, finish);
    });
  }

  protected go(key: string): void {
    if (this.leaving || !this.alive) return;
    this.leaving = true;
    this.mover.stop();
    audio.play('transition');
    this.cameras.main.fadeOut(prefersReducedMotion() ? 80 : 380, 36, 24, 16);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (this.scene.isActive()) this.scene.start(key);
    });
  }

  /**
   * Exhausted hands. Returns true when the press didn't land, and shows it:
   * a stumble, a "...", a beat lost. Only bites below 30 energy.
   */
  protected fumbled(scale = 1): boolean {
    if (Math.random() >= fumbleChance(gameStore.sim.resources.energy) * scale) return false;
    audio.play('bonk');
    this.cameras.main.shake(110, 0.004);
    const miss = this.add
      .text(this.mover.x + (Math.random() * 20 - 10), this.mover.y - 52, pick(FUMBLES), labelStyle(10, '#ffb0a0'))
      .setOrigin(0.5)
      .setDepth(250)
      .setStroke('#24150b', 3);
    this.tweens.add({ targets: miss, y: miss.y - 12, alpha: 0, duration: 700, onComplete: () => miss.destroy() });
    return true;
  }

  private vignette?: Phaser.FX.Vignette;
  private grey?: Phaser.FX.ColorMatrix;
  private beatMs = 0;
  private collapsed = false;

  /** Edges close in and colour drains out as energy falls. Below 15, a heartbeat. */
  private exhaustion(energy: number, delta: number): void {
    const webgl = this.renderer.type === Phaser.WEBGL;
    const heavy = energy <= 30;
    if (webgl && heavy && !this.vignette) {
      this.vignette = this.cameras.main.postFX.addVignette(0.5, 0.5, 0.9, 0.2);
      this.grey = this.cameras.main.postFX.addColorMatrix();
    }
    if (!this.vignette || !this.grey) return;
    const t = Phaser.Math.Clamp((30 - energy) / 30, 0, 1);
    let pulse = 0;
    if (energy <= 15 && !prefersReducedMotion()) {
      this.beatMs += delta;
      const period = energy <= 6 ? 520 : 760;
      if (this.beatMs > period) {
        this.beatMs = 0;
        audio.play('heartbeat');
      }
      const p = this.beatMs / period;
      pulse = p < 0.12 ? 0.08 : p < 0.24 ? 0.03 : p < 0.32 ? 0.06 : 0;
    }
    this.vignette.radius = 0.92 - t * 0.3 - pulse;
    this.vignette.strength = heavy ? 0.2 + t * 0.42 : 0;
    this.grey.reset();
    if (heavy) this.grey.saturate(-0.15 - t * 0.6);
  }

  /** Energy hit zero on Monday. The body decides the day is over. */
  private collapse(): void {
    if (this.collapsed) return;
    this.collapsed = true;
    this.alive = false;
    this.leaving = true;
    this.minigame.cleanup();
    this.mover.stop();
    gameStore.breakdown();
    // The readout's last appearance is the breakdown's first frame. It climbs from the last
    // number shown, so the hit that ended it is seen, then she goes down as it lands on 100.
    const from = Math.min(this.stressShown, 99);
    const climb = 140 + StressReadout.countMs(from, 100, true);
    this.stress.show(from, 100, true);
    this.time.delayedCall(climb, () => {
      audio.play('thud');
      if (!prefersReducedMotion()) this.cameras.main.shake(400, 0.01);
      this.tweens.add({ targets: this.player, angle: 90, y: this.player.y - 2, duration: 520, ease: 'Bounce.Out' });
    });
    this.time.delayedCall(climb + (prefersReducedMotion() ? 900 : 1300), () => {
      if (this.scene.isActive()) this.scene.start(SCENE.breakdown);
    });
  }

  private askRestart(): void {
    // Not over a scripted beat (lights-out card, close-up, walk): the flow would carry on under the prompt.
    if (!this.alive || this.leaving || this.dialogue.isOpen || this.minigame.active || this.scripted) return;
    this.hud.closeJournal();
    void this.confirmRestart();
  }

  private async confirmRestart(): Promise<void> {
    const answer = await this.choose(
      { speaker: '', text: 'Restart the whole day? Your choices on this visit will be cleared.' },
      [
        { id: 'yes', label: 'Restart', preview: 'Return to the title screen' },
        { id: 'no', label: 'Keep playing', preview: 'Stay in this room' },
      ],
    );
    if (!this.alive || answer !== 'yes') return;
    this.leaving = true;
    gameStore.reset();
    this.scene.start(SCENE.title);
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (keyboard) {
      this.cursors = keyboard.createCursorKeys();
      this.wasd = keyboard.addKeys('W,A,S,D') as {
        W: Phaser.Input.Keyboard.Key;
        A: Phaser.Input.Keyboard.Key;
        S: Phaser.Input.Keyboard.Key;
        D: Phaser.Input.Keyboard.Key;
      };
      const onKey = (event: KeyboardEvent) => {
        if (event.repeat || !this.alive || this.leaving || this.hud.journalOpen || this.minigame.active) return;
        if (this.scripted && this.skipResolver && (event.code === 'Space' || event.code === 'Enter' || event.code === 'KeyE')) {
          this.skipResolver();
          return;
        }
        if (this.dialogue.mode === 'choice' && (event.code === 'Digit1' || event.code === 'Numpad1')) this.dialogue.handleDigit(0);
        if (this.dialogue.mode === 'choice' && (event.code === 'Digit2' || event.code === 'Numpad2')) this.dialogue.handleDigit(1);
        if (this.dialogue.mode === 'choice' && (event.code === 'Digit3' || event.code === 'Numpad3')) this.dialogue.handleDigit(2);
        if (this.dialogue.mode === 'text' && (event.code === 'Space' || event.code === 'Enter' || event.code === 'KeyE')) {
          if (!this.fumbled(0.5)) this.dialogue.advance();
        } else if (!this.dialogue.isOpen && !this.scripted && (event.code === 'KeyE' || event.code === 'Space' || event.code === 'Enter')) {
          if (!this.fumbled()) this.pressInteract();
        }
      };
      keyboard.on('keydown', onKey);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => keyboard.off('keydown', onKey));
    }
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!this.alive || this.leaving) return;
      audio.unlock();
      // A click on a HUD button (sound, restart, journal) is that button's, not a skip.
      if (this.pointerHitsUi(pointer)) return;
      if (this.scripted && this.skipResolver) {
        this.skipResolver();
        return;
      }
      if (this.dialogue.mode === 'text') {
        if (!this.fumbled(0.5)) this.dialogue.advance();
        return;
      }
      if (this.dialogue.isOpen || this.hud.journalOpen || this.scripted || this.minigame.active) return;
      if (!this.asleep && this.fumbled()) return;
      const hit = tappedInteraction(this.roomId, pointer.worldX, pointer.worldY);
      if (this.asleep) {
        // Any tap on the alarm clock or bed wakes the student
        if ((hit && this.goals.includes(hit.id)) || pointer.worldY > 52) {
          this.resolveGoal(this.goals[0] ?? 'alarm');
        }
        return;
      }
      this.spawnTapRing(pointer.worldX, pointer.worldY);
      if (hit && this.goals.includes(hit.id)) {
        this.approach(hit);
        return;
      }
      if (hit && FLAVOR[hit.id]) {
        this.mover.walkTo(hit.stand.x, hit.stand.y, () => {
          void this.sayFlavor(hit.id);
        });
        return;
      }
      this.mover.walkTo(pointer.worldX, pointer.worldY);
    });
    const onBlur = () => this.mover.setInput(0, 0);
    this.game.events.on(Phaser.Core.Events.BLUR, onBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.BLUR, onBlur));
  }

  private spawnTapRing(x: number, y: number): void {
    if (prefersReducedMotion() || y < 52) return;
    const ring = this.add.circle(x, y, 4).setStrokeStyle(2, 0xffe082, 0.85).setDepth(170);
    this.tweens.add({
      targets: ring,
      radius: 14,
      alpha: 0,
      duration: 320,
      onComplete: () => ring.destroy(),
    });
  }

  private updateNearPrompt(): void {
    if (this.asleep || this.dialogue.isOpen || this.hud.journalOpen || this.scripted || this.minigame.active) {
      this.nearPrompt.setVisible(false);
      this.hideLabelUnderPrompt(null);
      return;
    }
    const near = nearestInRange(this.roomId, this.mover.x, this.mover.y, 46);
    if (!near || (!this.goals.includes(near.id) && !FLAVOR[near.id])) {
      this.nearPrompt.setVisible(false);
      this.hideLabelUnderPrompt(null);
      return;
    }
    this.nearPrompt.setText(`[E / Tap] ${this.labelFor(near.id, near.label)}`);
    this.nearPrompt.setPosition(clampLabelX(this.mover.x, this.nearPrompt.width), Math.max(66, this.mover.y - 44));
    this.nearPrompt.setVisible(true);
    this.hideLabelUnderPrompt(near.id);
  }

  /** Standing at a goal, the "[E / Tap]" prompt names it: its marker label would only stack on top. */
  private hideLabelUnderPrompt(id: string | null): void {
    for (const obj of this.markers) {
      if (obj instanceof Phaser.GameObjects.Text) obj.setVisible(obj.getData('goal') !== id);
    }
  }

  private readKeys(): void {
    if (typeof document !== 'undefined' && document.hidden) {
      this.mover.setInput(0, 0);
      return;
    }
    let x = 0;
    let y = 0;
    if (this.cursors?.left.isDown || this.wasd?.A.isDown) x -= 1;
    if (this.cursors?.right.isDown || this.wasd?.D.isDown) x += 1;
    if (this.cursors?.up.isDown || this.wasd?.W.isDown) y -= 1;
    if (this.cursors?.down.isDown || this.wasd?.S.isDown) y += 1;
    this.mover.setInput(x, y);
  }

  private pressInteract(): void {
    if (this.asleep && this.goals.length) {
      this.resolveGoal(this.goals[0]);
      return;
    }
    const near = nearestInRange(this.roomId, this.mover.x, this.mover.y, 56);
    if (near && this.goals.includes(near.id)) {
      this.resolveGoal(near.id);
      return;
    }
    if (near && FLAVOR[near.id]) {
      void this.sayFlavor(near.id);
      return;
    }
    const goal = ROOMS[this.roomId].interactions.find((item) => item.id === this.goals[0]);
    if (goal) this.approach(goal);
  }

  private approach(hit: InteractionDef): void {
    if (distanceTo(this.mover.x, this.mover.y, hit.stand) < 42) {
      this.resolveGoal(hit.id);
      return;
    }
    // Only answer the wait this walk was for: if the roam deadline cancelled it on the way,
    // arriving must not resolve a later waitFor (and skip that beat).
    const wait = this.goalWait;
    this.mover.walkTo(hit.stand.x, hit.stand.y, () => {
      if (this.goalWait === wait) this.resolveGoal(hit.id);
    });
  }

  private resolveGoal(id: string): void {
    if (!this.goalWait || !this.goalWait.ids.includes(id)) return;
    const resolve = this.goalWait.resolve;
    this.goalWait = null;
    this.goals = [];
    this.markerKey = '';
    this.clearMarkers();
    resolve(id);
  }

  private async sayFlavor(id: string): Promise<void> {
    // A walk to a flavor spot can finish after the scene has moved on: don't open a line over a beat.
    if (!this.alive || this.dialogue.isOpen || this.minigame.active || this.scripted || !FLAVOR[id]) return;
    if (id === 'coworker' && !this.worksHere()) {
      await this.say({ speaker: 'Barista', text: 'Your friend saved you a seat. Rough shift?' });
      return;
    }
    await this.say(FLAVOR[id]);
  }

  /** A scene can rename a spot for the moment (the café's exit says where you're headed). */
  protected labelFor(_id: string, label: string): string {
    return label;
  }

  /** True when the player's chosen job is the café, so its staff are her coworkers. */
  protected worksHere(): boolean {
    return this.roomId === 'cafe' && gameStore.sim.job === 'cafe';
  }

  private pointerHitsUi(pointer: Phaser.Input.Pointer): boolean {
    return this.input.hitTestPointer(pointer).some((obj) => Boolean(obj.getData('ui')));
  }

  private syncPlayer(): void {
    const mood = moodFor(gameStore.sim.resources.energy);
    let key = animKey(mood, `${this.mover.moving ? 'walk' : 'idle'}-${this.mover.facing}`);
    if (this.pose === 'study') key = animKey(mood, 'study');
    if (this.pose === 'react') key = animKey(mood, 'react');
    this.player.setPosition(Math.round(this.mover.x), Math.round(this.mover.y));
    this.player.setDepth(worldDepth(this.mover.y));
    this.player.setFlipX(this.mover.facing === 'side' && this.mover.flip);
    this.shadow.setPosition(this.player.x, this.player.y - 1).setVisible(this.player.visible);
    if (!this.player.visible) return;
    if (this.anims.exists(key) && this.player.anims.currentAnim?.key !== key) this.player.play(key);
    const scale = this.mover.moving && this.pose === 'none' ? animFrameRate(gameStore.sim.resources.energy) / 8 : 1;
    if (this.player.anims.timeScale !== scale) this.player.anims.timeScale = scale;
  }

  private refreshMarkers(): void {
    const key = this.goals.join('|');
    if (key === this.markerKey) return;
    this.markerKey = key;
    this.clearMarkers();
    for (const id of this.goals) {
      const spot = ROOMS[this.roomId].interactions.find((item) => item.id === id);
      if (!spot) continue;
      // Asleep, the thing to act on is her, not the clock: any tap or key wakes her.
      const at = id === 'alarm' && this.asleep && this.wakeMarkerAt ? this.wakeMarkerAt : markerAnchors(spot);
      // The arrow always sits over the object; only the label is nudged to stay on screen.
      const mx = at.marker.x;
      const my = at.marker.y - MARKER_TIP;
      const pulse = this.add.ellipse(at.glow.x, at.glow.y, 30, 12, 0xffd152, 0.25).setDepth(168);
      const marker = this.add.image(mx, my, 'marker').setDepth(170);
      const label = id === 'alarm' ? 'Wake up' : this.labelFor(id, spot.label);
      const text = this.add.text(mx, my - 14, label, labelStyle(10, '#2b1b10')).setOrigin(0.5).setDepth(171);
      text.setBackgroundColor('#ffd97d');
      text.setPadding(4, 2, 4, 2);
      text.setX(clampLabelX(at === this.wakeMarkerAt ? mx : (spot.labelX ?? mx), text.width));
      text.setData('goal', id);
      this.markers.push(pulse, marker, text);
      if (!prefersReducedMotion()) {
        this.tweens.add({ targets: marker, y: my - 6, duration: 480, yoyo: true, repeat: -1 });
        this.tweens.add({ targets: pulse, alpha: 0.5, duration: 620, yoyo: true, repeat: -1 });
      }
    }
  }

  private clearMarkers(): void {
    this.markers.forEach((marker) => marker.destroy());
    this.markers = [];
  }
}

/** The marker texture's arrow tip sits this far below the image centre. */
const MARKER_TIP = 6;

/** Keeps a centred label of this width inside the 512-wide screen. */
function clampLabelX(x: number, width: number): number {
  const half = Math.ceil(width / 2);
  return Math.min(512 - 4 - half, Math.max(4 + half, Math.round(x)));
}

const FUMBLES = ['...', 'missed', 'huh?', '(hand slips)', 'wait', '—'];

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}
