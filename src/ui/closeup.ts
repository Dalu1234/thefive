import Phaser from 'phaser';
import { CLOSEUP_EYES, CLOSEUP_W, paintCloseup, type CloseupState } from '../art/closeup';
import { LOOKS } from '../art/characters';
import { activeStudent } from '../data/characters';
import { audio } from '../systems/AudioSystem';
import { prefersReducedMotion } from '../systems/motion';
import { labelStyle } from './theme';

const DEPTH = 5000;
const BAR = 30;

function frameKey(state: CloseupState, frame: number): string {
  return `closeup-${activeStudent().id}-${state}-${frame}`;
}

function ensureTextures(scene: Phaser.Scene, state: CloseupState): void {
  const look = LOOKS[activeStudent().look] ?? LOOKS.player;
  CLOSEUP_EYES[state].forEach((open, i) => {
    const key = frameKey(state, i);
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, paintCloseup(look, state, open));
  });
}

/**
 * A letterboxed, full-screen close-up of the student's face with a few lines of
 * caption. Click, Space or Enter moves the captions on. Resolves when it has faded out.
 */
export function playCloseup(scene: Phaser.Scene, state: CloseupState, lines: string[]): Promise<void> {
  ensureTextures(scene, state);
  const reduced = prefersReducedMotion();
  const objs: Phaser.GameObjects.GameObject[] = [];
  const fix = <T extends Phaser.GameObjects.GameObject & { setScrollFactor(x: number): T; setDepth(d: number): T }>(o: T, d = 0): T => {
    o.setScrollFactor(0).setDepth(DEPTH + d);
    objs.push(o);
    return o;
  };

  const black = fix(scene.add.rectangle(256, 192, 512, 384, 0x07050a, 1).setAlpha(0));
  const scale = 512 / CLOSEUP_W;
  const face = fix(scene.add.image(256, 192, frameKey(state, 0)).setScale(scale * 1.06).setAlpha(0), 1);
  fix(scene.add.rectangle(256, BAR / 2, 512, BAR, 0x000000), 2);
  fix(scene.add.rectangle(256, 384 - BAR / 2, 512, BAR, 0x000000), 2);
  const caption = fix(scene.add.text(256, 384 - BAR / 2, '', labelStyle(13, '#fff3d6', 480)).setOrigin(0.5).setAlign('center').setAlpha(0), 3);
  const catcher = fix(scene.add.rectangle(256, 192, 512, 384, 0xffffff, 0.001).setInteractive({ useHandCursor: true }), 4);
  catcher.setData('ui', true);

  // Eyes: the wake-up opens heavy eyes; the sick face fights to keep them open.
  const timers: Phaser.Time.TimerEvent[] = [];
  const start = scene.time.now;
  const setEyes = (f: number) => {
    if (face.active) face.setTexture(frameKey(state, f));
  };
  const eyeScript: Array<[number, number]> =
    state === 'woke'
      ? [[0, 0], [700, 1], [950, 0], [1500, 1], [1800, 2], [3600, 1], [3750, 0], [3900, 2], [6000, 1], [6150, 0], [6300, 2]]
      : state === 'sick'
        ? [[0, 2], [1400, 1], [2200, 0], [2700, 1], [2900, 2], [4400, 1], [5300, 0], [5900, 1], [6100, 2]]
        : [[0, 0], [400, 1], [520, 2], [3200, 1], [3300, 0], [3420, 2], [6400, 0], [6520, 2]];
  for (const [at, f] of eyeScript) timers.push(scene.time.delayedCall(at, () => setEyes(f)));
  // Keep blinking if the player lingers on a caption
  timers.push(
    scene.time.addEvent({
      delay: state === 'sick' ? 2600 : 3800,
      startAt: 0,
      loop: true,
      callback: () => {
        const last = CLOSEUP_EYES[state].length - 1;
        if (scene.time.now - start < 7000) return;
        setEyes(state === 'sick' ? 1 : 0);
        scene.time.delayedCall(state === 'sick' ? 420 : 130, () => setEyes(last));
      },
    }),
  );

  const tweens: Phaser.Tweens.Tween[] = [];
  if (!reduced) {
    // slow push-in; the sick shot sways and swims
    tweens.push(scene.tweens.add({ targets: face, scale: scale * (state === 'sick' ? 1.16 : 1.11), duration: 9000, ease: 'Sine.InOut' }));
    if (state === 'sick') {
      tweens.push(scene.tweens.add({ targets: face, x: 250, y: 196, angle: -0.8, duration: 2100, yoyo: true, repeat: -1, ease: 'Sine.InOut' }));
    }
    if (state === 'woke') {
      tweens.push(scene.tweens.add({ targets: face, y: 188, duration: 3000, yoyo: true, repeat: -1, ease: 'Sine.InOut' }));
    }
  }

  if (state === 'woke') audio.play('wake');
  if (state === 'sick') audio.play('drain');
  if (state === 'good' || state === 'rested') audio.play('star');

  return new Promise((resolve) => {
    let index = -1;
    let done = false;
    let shownAt = 0;
    const cleanup = () => {
      timers.forEach((t) => t.remove(false));
      tweens.forEach((t) => t.stop());
      scene.input.keyboard?.off('keydown', onKey);
      objs.forEach((o) => o.destroy());
    };
    const finish = () => {
      if (done) return;
      done = true;
      scene.tweens.add({
        targets: [face, caption],
        alpha: 0,
        duration: reduced ? 60 : 500,
        onComplete: () => {
          scene.tweens.add({
            targets: black,
            alpha: 0,
            duration: reduced ? 60 : 300,
            onComplete: () => {
              cleanup();
              resolve();
            },
          });
        },
      });
    };
    let auto: Phaser.Time.TimerEvent | null = null;
    const next = () => {
      if (done) return;
      if (index >= 0 && scene.time.now - shownAt < 250) return;
      auto?.remove(false);
      index += 1;
      if (index >= lines.length) {
        finish();
        return;
      }
      shownAt = scene.time.now;
      caption.setText(lines[index]).setAlpha(0);
      scene.tweens.add({ targets: caption, alpha: 1, duration: reduced ? 1 : 260 });
      auto = scene.time.delayedCall(Math.max(2600, lines[index].length * 70), next);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return; // a held key would flick through every caption
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') next();
    };
    catcher.on('pointerdown', next);
    scene.input.keyboard?.on('keydown', onKey);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (!done) {
        done = true;
        cleanup();
        resolve();
      }
    });

    scene.tweens.add({
      targets: black,
      alpha: 1,
      duration: reduced ? 60 : 350,
      onComplete: () => {
        scene.tweens.add({ targets: face, alpha: 1, duration: reduced ? 60 : 700 });
        scene.time.delayedCall(reduced ? 60 : 600, next);
      },
    });
  });
}
