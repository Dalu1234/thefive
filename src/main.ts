import '@fontsource/jersey-15/latin-400.css';
import '@fontsource/jersey-20/latin-400.css';
import '@fontsource/jersey-25/latin-400.css';
// The cutscene's phone and film captions: these sit over photographs, not pixel art.
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
// Hand lettering, for what she says over the ink drawing of herself as a kid.
import '@fontsource/patrick-hand/latin-400.css';
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, RENDER_ZOOM } from './config/gameConfig';
import { BootScene } from './scenes/BootScene';
import { CafeScene } from './scenes/CafeScene';
import { ClassroomScene } from './scenes/ClassroomScene';
import { ComparisonScene } from './scenes/ComparisonScene';
import { DormScene } from './scenes/DormScene';
import { EndingScene } from './scenes/EndingScene';
import { BreakdownScene } from './scenes/BreakdownScene';
import { HowScene } from './scenes/HowScene';
import { IntroScene } from './scenes/IntroScene';
import { PickScene } from './scenes/PickScene';
import { PrologueScene } from './scenes/PrologueScene';
import { LibraryScene } from './scenes/LibraryScene';
import { ReplayScene } from './scenes/ReplayScene';
import { TitleScene } from './scenes/TitleScene';
import { audio } from './systems/AudioSystem';
import { gameStore } from './systems/GameState';
import { sceneCue } from './systems/music';

// Browsers only allow sound after a user gesture. Any click, tap or key unlocks it,
// not only the title screen's buttons (a scene started directly would stay silent).
// pointerup and click too: on touch screens the browser only counts the lift as a gesture.
for (const type of ['pointerdown', 'pointerup', 'click', 'keydown'] as const) {
  window.addEventListener(type, () => audio.unlock(), { capture: true });
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_WIDTH * RENDER_ZOOM,
  height: GAME_HEIGHT * RENDER_ZOOM,
  backgroundColor: '#241c17',
  pixelArt: true,
  roundPixels: true,
  banner: false,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_WIDTH * RENDER_ZOOM,
    height: GAME_HEIGHT * RENDER_ZOOM,
  },
  scene: [BootScene, TitleScene, PickScene, IntroScene, PrologueScene, DormScene, ClassroomScene, CafeScene, LibraryScene, EndingScene, ReplayScene, ComparisonScene, HowScene, BreakdownScene],
});

game.events.once(Phaser.Core.Events.READY, () => {
  for (const scene of game.scene.scenes) {
    scene.sys.events.on(Phaser.Scenes.Events.START, () => {
      scene.cameras.main.setZoom(RENDER_ZOOM).setOrigin(0, 0);
      // Each scene crossfades to its music (src/systems/music.ts). Scenes that change
      // part of the day without changing scene (the café's shift) call it themselves.
      audio.setCue(sceneCue(scene.sys.settings.key, gameStore.meta));
    });
  }
});

if (import.meta.env.DEV) {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const active = () => game.scene.getScenes(true)[0] as Phaser.Scene & { minigame?: { play(id: string): Promise<void> } };
  Object.assign(window, {
    __game: game,
    __store: gameStore,
    __dev: {
      wait,
      async go(sceneKey: string, minigame?: string) {
        game.loop.wake();
        active().scene.start(sceneKey);
        await wait(1500);
        if (minigame) void active().minigame?.play(minigame);
      },
      async key(code: string, hold = 40) {
        const key = code === 'Space' ? ' ' : code;
        window.dispatchEvent(new KeyboardEvent('keydown', { code, key }));
        await wait(hold);
        window.dispatchEvent(new KeyboardEvent('keyup', { code, key }));
      },
      async run(ms: number) {
        game.loop.wake();
        await wait(ms);
        game.loop.sleep();
      },
      snap(name: string) {
        return new Promise<string>((resolve) => {
          game.renderer.snapshot((image) => {
            const src = (image as HTMLImageElement).src;
            void fetch(`http://127.0.0.1:5199/?name=${name}`, { method: 'POST', body: src })
              .then((r) => r.text())
              .then(resolve, () => resolve('snap server offline'));
          });
        });
      },
    },
  });

  // Saves no longer reload the page by themselves (vite.config.ts, manualReload). A small badge
  // says the code changed; click it, or press F5, when you're ready.
  let changed = 0;
  let badge: HTMLButtonElement | null = null;
  import.meta.hot?.on('thefive:changed', () => {
    changed += 1;
    if (!badge) {
      badge = document.createElement('button');
      badge.style.cssText =
        'position:fixed;right:8px;bottom:8px;z-index:9999;padding:6px 10px;border:1px solid #ffd97d;border-radius:6px;' +
        'background:#2b1b10e6;color:#ffd97d;font:12px system-ui,sans-serif;cursor:pointer;opacity:.85';
      badge.title = 'The game code changed. Click to reload.';
      badge.addEventListener('click', () => location.reload());
      document.body.appendChild(badge);
    }
    badge.textContent = `Code updated (${changed}) · reload`;
  });
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
