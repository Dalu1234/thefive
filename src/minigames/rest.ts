import Phaser from 'phaser';
import { moodFor } from '../config/balanceConfig';
import { audio } from '../systems/AudioSystem';
import { ICON_PAD } from '../art/minigameArt';
import { AREA, Kit, type Rank } from './kit';
import { animKey, spriteKey } from '../data/characters';

interface Leaf {
  img: Phaser.GameObjects.Image;
  baseX: number;
  vy: number;
  phase: number;
  state: 'fall' | 'caught' | 'settled';
}

/** Take a break on the Mall: catch drifting autumn leaves. Each catch plays the next note of a melody. */
export function playLeaves(k: Kit): void {
  k.bg('mgbg-mall');
  const mood = moodFor(k.energy);
  const student = k.add(k.scene.add.sprite(382, 304, spriteKey(mood), 0).setOrigin(0.5, 1).setScale(2), 6);
  student.play(animKey(mood, 'idle-down'));
  const breath = k.add(k.scene.add.circle(436, 116, 12, 0xffffff, 0.35).setStrokeStyle(2, 0xffffff, 0.8), 7);
  const breathLabel = k.txt(436, 146, 'breathe', 10, '#ffffff').setStroke('#3b6b8f', 3);
  if (!k.reduced) k.tween({ targets: breath, radius: 22, duration: 3000, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

  const needed = 8;
  const leaves: Leaf[] = [];
  let caught = 0;
  let t = 0;
  let spawnIn = 0.1;
  let elapsed = 0;
  let breathIn = true;
  let squirrel: Phaser.GameObjects.Image | null = null;
  let squirrelPetted = false;
  let finished = false;

  k.every(3000, () => {
    breathIn = !breathIn;
    breathLabel.setText(breathIn ? 'breathe in' : 'breathe out');
    k.setGoal(breathIn ? 'Breathe in... tap a falling leaf.' : '...and breathe out. Catch another.');
  });

  const spawn = () => {
    const img = k.img(`mg-leaf-${Math.floor(Math.random() * 3)}`, 0, AREA.y + 8, 3, 8).setAlpha(0);
    k.tween({ targets: img, alpha: 1, duration: 300 });
    const leaf: Leaf = {
      img,
      baseX: AREA.x + 40 + Math.random() * (AREA.w - 80),
      vy: 30 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2,
      state: 'fall',
    };
    leaves.push(leaf);
  };

  const spawnSquirrel = () => {
    squirrel = k.img('mg-squirrel', AREA.x - 20, 318, 3, 7);
    k.tween({
      targets: squirrel,
      x: 250,
      duration: 1600,
      ease: 'Sine.Out',
      onUpdate: () => {
        if (squirrel) squirrel.y = 318 - Math.abs(Math.sin(squirrel.x / 14)) * 8;
      },
      onComplete: () => {
        k.after(1600, () => {
          if (!squirrel) return;
          squirrel.setFlipX(false);
          k.tween({ targets: squirrel, x: AREA.x + AREA.w + 30, duration: 1400, ease: 'Sine.In' });
        });
      },
    });
    squirrel.setFlipX(true);
  };

  const catchLeaf = (leaf: Leaf) => {
    if (leaf.state !== 'fall') return;
    leaf.state = 'caught';
    audio.note(caught);
    caught += 1;
    k.setCount(`${caught} / ${needed}`);
    k.burst(leaf.img.x, leaf.img.y, 'fx-spark', 6, 30);
    k.pop(leaf.img.x, leaf.img.y - 24, '♪', '#fff8eb', 16);
    k.tween({
      targets: leaf.img,
      scale: 4.2,
      angle: leaf.img.angle + 360,
      y: leaf.img.y - 30,
      alpha: 0,
      duration: 650,
      ease: 'Sine.Out',
      onComplete: () => leaf.img.destroy(),
    });
    const heart = k.img('mg-heart', student.x + (Math.random() * 20 - 10), student.y - 80, 2, 9);
    k.tween({ targets: heart, y: heart.y - 40, alpha: 0, duration: 900, onComplete: () => heart.destroy() });
    if (caught === 3) spawnSquirrel();
    if (caught >= needed) complete();
  };

  const complete = () => {
    if (finished) return;
    finished = true;
    student.play(animKey(mood, 'react'));
    k.after(400, () => audio.play('heart'));
    k.after(900, () => k.finish(3, 'Recharged', squirrelPetted ? 'You even made a squirrel friend.' : 'You actually rested.'));
  };

  k.onTick((dt) => {
    t += dt;
    elapsed += dt;
    if (!finished) {
      spawnIn -= dt;
      if (spawnIn <= 0) {
        spawnIn = 0.75 + Math.random() * 0.3;
        if (leaves.filter((l) => l.state === 'fall').length < 7) spawn();
      }
    }
    for (const leaf of leaves) {
      if (leaf.state !== 'fall') continue;
      leaf.img.y += leaf.vy * dt;
      leaf.img.x = leaf.baseX + Math.sin(t * 1.5 + leaf.phase) * 24;
      leaf.img.angle = k.reduced ? 0 : Math.sin(t * 2 + leaf.phase) * 35;
      if (leaf.img.y > AREA.y + AREA.h - 16) {
        leaf.state = 'settled';
        leaf.img.setAlpha(0.85);
      }
    }
    if (elapsed > 32 && !finished) {
      while (caught < needed) {
        audio.note(caught);
        caught += 1;
      }
      complete();
    }
  });

  k.onDown((x, y) => {
    if (squirrel && !squirrelPetted && k.hits(squirrel, x, y, 14)) {
      squirrelPetted = true;
      audio.play('heart');
      const h = k.img('emote-heart', squirrel.x, squirrel.y - 44, 2, 12);
      k.tween({ targets: h, y: h.y - 16, alpha: 0, delay: 600, duration: 500 });
      k.pop(squirrel.x, squirrel.y - 70, 'a tiny friend!', '#fff8eb', 11);
      return;
    }
    let best: Leaf | null = null;
    let bestD = 40;
    for (const leaf of leaves) {
      if (leaf.state !== 'fall') continue;
      const d = Math.hypot(leaf.img.x - x, leaf.img.y - y);
      if (d < bestD) {
        best = leaf;
        bestD = d;
      }
    }
    if (best) catchLeaf(best);
  });
  k.onKey((code) => {
    if (!Kit.isAction(code)) return;
    const falling = leaves.filter((l) => l.state === 'fall').sort((a, b) => b.img.y - a.img.y);
    if (falling[0]) catchLeaf(falling[0]);
  });

  k.setGoal('Breathe in... tap a falling leaf.');
  k.setCount(`0 / ${needed}`);
  void k.intro('CATCH!', 'Tap the falling leaves.');
}

interface Sheep {
  img: Phaser.GameObjects.Image;
  counted: boolean;
  label?: Phaser.GameObjects.Text;
}

/** Go home and sleep: count sheep as they hop the fence. */
export function playSheep(k: Kit): void {
  k.bg('mgbg-night');
  k.img('mg-moon', 420, 116, 3, 2);
  for (let i = 0; i < 7; i += 1) {
    const star = k.img('mg-star', AREA.x + 30 + Math.random() * (AREA.w - 60), AREA.y + 14 + Math.random() * 110, 2, 1);
    if (!k.reduced) k.tween({ targets: star, alpha: 0.2, duration: 600 + Math.random() * 900, yoyo: true, repeat: -1, delay: Math.random() * 800 });
  }
  const fence = k.img('mg-fence', 256, 286, 3, 5);
  void fence;
  const shape = k.add(k.scene.make.graphics({}, false), 0);
  shape.fillStyle(0xffffff, 1);
  shape.fillRect(AREA.x, AREA.y, AREA.w, AREA.h);
  const mask = shape.createGeometryMask();
  const dark = k.add(k.scene.add.rectangle(256, AREA.y + AREA.h / 2, AREA.w, AREA.h, 0x05040c, 0), 18);
  const lids = k.gfx(19);

  const needed = 5;
  const GROUND = 322;
  const FENCE_X = 256;
  const sheep: Sheep[] = [];
  let counted = 0;
  let perfect = 0;
  let speed = 92;
  let spawnIn = 0.2;
  let done = false;

  const spawn = () => {
    const img = k.add(k.scene.add.image(AREA.x - 30, GROUND, 'mg-sheep-0').setScale(3), 10);
    // Hooves (not the icon margin below them) stand on GROUND.
    img.setOrigin(0.5, 1 - ICON_PAD / img.height);
    img.setMask(mask);
    sheep.push({ img, counted: false });
  };

  const count = (s: Sheep) => {
    if (s.counted || done) return;
    s.counted = true;
    counted += 1;
    const p = (s.img.x - (FENCE_X - 90)) / 180;
    const airborne = p > 0.2 && p < 0.8;
    if (airborne) perfect += 1;
    audio.play('baa');
    k.after(120, () => audio.note(9 - counted * 2, 0.04));
    k.burst(s.img.x, s.img.y - 30, 'fx-spark', airborne ? 8 : 4, 34);
    s.label = k.txt(s.img.x, s.img.y - 76, String(counted), 18, '#fff3b0', undefined, 12).setStroke('#1c2240', 4);
    if (airborne) k.pop(s.img.x, s.img.y - 100, 'Perfect hop!', '#fff3b0', 11);
    k.setCount(`${counted} / ${needed}`);
    speed = Math.max(64, speed - 6);
    k.tween({ targets: dark, fillAlpha: Math.min(0.45, counted * 0.08), duration: 600 });
    if (counted >= needed) fallAsleep();
  };

  const fallAsleep = () => {
    done = true;
    const rank: Rank = perfect >= 4 ? 3 : perfect >= 2 ? 2 : 1;
    const zzz = k.txt(256, 160, 'Z z z . . .', 22, '#bcd3ea', undefined, 22).setAlpha(0);
    let close = 0;
    k.onTick((dt) => {
      close = Math.min(1, close + dt * 0.8);
      const h = Math.round((AREA.h / 2) * close);
      lids.clear();
      lids.fillStyle(0x05040c, 1);
      lids.fillRect(AREA.x, AREA.y, AREA.w, h);
      lids.fillRect(AREA.x, AREA.y + AREA.h - h, AREA.w, h);
    });
    k.after(900, () => k.tween({ targets: zzz, alpha: 1, y: 150, duration: 500 }));
    k.after(1700, () => k.finish(rank, 'Sweet dreams', `${perfect} perfect hop${perfect === 1 ? '' : 's'}`));
  };

  k.onTick((dt) => {
    if (done) return;
    spawnIn -= dt;
    const last = sheep[sheep.length - 1];
    if (spawnIn <= 0 && (!last || last.img.x > AREA.x + 140)) {
      spawnIn = 1.4;
      spawn();
    }
    for (const s of sheep) {
      if (!s.img.active) continue;
      s.img.x += speed * dt;
      const p = (s.img.x - (FENCE_X - 90)) / 180;
      if (p > 0 && p < 1) {
        s.img.y = GROUND - Math.sin(Math.PI * p) * 84;
        s.img.setTexture('mg-sheep-1');
      } else {
        s.img.y = GROUND - (Math.floor(s.img.x / 14) % 2 === 0 ? 0 : 3);
        s.img.setTexture('mg-sheep-0');
      }
      if (s.label) s.label.setPosition(s.img.x, s.img.y - 76);
      if (s.img.x > AREA.x + AREA.w + 40) {
        s.img.destroy();
        s.label?.destroy();
      }
    }
  });

  k.onDown((x, y) => {
    const target = sheep.find((s) => s.img.active && !s.counted && k.hits(s.img, x, y, 16));
    if (target) count(target);
  });
  k.onKey((code) => {
    if (!Kit.isAction(code)) return;
    const live = sheep.filter((s) => s.img.active && !s.counted && s.img.x > AREA.x);
    live.sort((a, b) => Math.abs(a.img.x - FENCE_X) - Math.abs(b.img.x - FENCE_X));
    if (live[0]) count(live[0]);
  });

  k.setGoal('Tap each sheep mid-jump.');
  k.setCount(`0 / ${needed}`);
  void k.intro('COUNT SHEEP', 'Tap sheep as they hop the fence.');
}
