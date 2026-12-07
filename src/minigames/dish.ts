import Phaser from 'phaser';
import { audio } from '../systems/AudioSystem';
import { AREA, Kit, type Rank } from './kit';

type Kind = 'plate' | 'cup' | 'fork';
type Lane = Kind | 'rewash';
const RACKS: Array<{ kind: Lane; key: string; label: string; x: number }> = [
  { kind: 'plate', key: 'job-plate', label: 'Plates', x: 94 },
  { kind: 'cup', key: 'job-cup', label: 'Cups', x: 202 },
  { kind: 'fork', key: 'job-fork', label: 'Cutlery', x: 310 },
  { kind: 'rewash', key: '', label: 'Rewash', x: 418 },
];
const REWASH = 3;
const KEY: Record<Kind, string> = { plate: 'job-plate', cup: 'job-cup', fork: 'job-fork' };
/** What comes down the belt. A trailing "*" means it came back still crusty: that goes to Rewash. */
const ORDER = [
  'plate', 'cup', 'plate', 'fork', 'cup', 'plate*', 'fork', 'cup', 'plate', 'fork*',
  'cup', 'plate', 'cup*', 'fork', 'plate', 'plate*', 'cup', 'fork', 'cup', 'fork*',
  'plate', 'cup*', 'fork', 'plate',
];
const BELT_Y = 219;
const ZONE = { left: 300, right: 392 };
const CAPACITY = 4;
const LIFT_SECONDS = 0.6;
const RUSH_AT = 10;
/** Grimy olive: reads as dirty on plates, cups and cutlery alike (clean cutlery already has brown handles). */
const DIRTY_TINT = 0x9aa45a;
/** Belt speed and spawn gap ease from a stroll to a sprint over the shift. */
const SPEED = { from: 56, to: 130 };
const GAP = { from: 1.6, to: 0.72 };

interface Dish {
  kind: Kind;
  dirty: boolean;
  sprite: Phaser.GameObjects.Image;
  crud?: Phaser.GameObjects.Graphics;
}

interface Rack {
  count: number;
  icons: Phaser.GameObjects.Image[];
  lift: number;
  lifting: boolean;
}

/** Dish room: sort what comes down the belt, send the crusty ones back, and lift full racks with your legs. */
export function playDish(k: Kit): void {
  k.bg('mgbg-dish');
  const shape = k.add(k.scene.make.graphics({}, false), 0);
  shape.fillStyle(0xffffff, 1);
  shape.fillRect(AREA.x, AREA.y, AREA.w, AREA.h);
  const mask = shape.createGeometryMask();

  const beltG = k.gfx(2);
  const zoneG = k.gfx(3);
  const rackG = k.gfx(6);
  const liftG = k.gfx(9);
  const fullTags = RACKS.map((r) =>
    k.txt(r.x, 262, 'FULL! Hold to lift', 9, '#fff8eb', undefined, 10).setBackgroundColor('#d94b43').setPadding(4, 1, 4, 1).setVisible(false),
  );
  RACKS.forEach((r, i) => {
    k.txt(r.x, 330, `${r.label} [${i + 1}]`, 10, i === REWASH ? '#ffe2b0' : '#fff8eb', undefined, 8).setStroke('#2b1b10', 3);
  });

  const dishes: Dish[] = [];
  const racks: Rack[] = RACKS.map(() => ({ count: 0, icons: [], lift: 0, lifting: false }));
  let spawned = 0;
  let resolved = 0;
  let sorted = 0;
  let rewashed = 0;
  let dropped = 0;
  let wrong = 0;
  let strains = 0;
  let lifted = 0;
  let speed = SPEED.from;
  let gap = GAP.from;
  let spawnIn = 0.2;
  let beltShift = 0;
  let suds = 0;
  let rush = false;
  let keyLift = -1;
  let ended = false;

  const drawRacks = () => {
    rackG.clear();
    RACKS.forEach((r, i) => {
      if (i === REWASH) {
        // A deep sink of grey water.
        rackG.fillStyle(0x2b1b10, 1);
        rackG.fillRect(r.x - 49, 270, 98, 52);
        rackG.fillStyle(0x8a96a0, 1);
        rackG.fillRect(r.x - 47, 272, 94, 48);
        rackG.fillStyle(0x6f8fa6, 1);
        rackG.fillRect(r.x - 43, 282, 86, 34);
        rackG.fillStyle(0xdfeaf2, 0.8);
        for (let b = 0; b < 6; b += 1) rackG.fillCircle(r.x - 34 + b * 14, 284 + ((b * 7 + Math.round(suds)) % 5), 3);
        return;
      }
      const full = racks[i].count >= CAPACITY;
      rackG.fillStyle(0x2b1b10, 1);
      rackG.fillRect(r.x - 49, 270, 98, 52);
      rackG.fillStyle(full ? 0x8a5050 : 0x56606a, 1);
      rackG.fillRect(r.x - 47, 272, 94, 48);
      rackG.fillStyle(0x3b434b, 1);
      for (let px = r.x - 43; px < r.x + 45; px += 10) rackG.fillRect(px, 274, 2, 44);
      fullTags[i].setVisible(full && !racks[i].lifting);
    });
  };

  const slotX = (i: number, slot: number) => RACKS[i].x - 33 + slot * 22;

  const resolve = () => {
    resolved += 1;
    k.setCount(`${resolved} / ${ORDER.length}`);
    if (resolved >= ORDER.length && !ended) {
      ended = true;
      const slips = dropped + wrong + strains;
      const rank: Rank = slips <= 1 ? 3 : slips <= 6 ? 2 : 1;
      k.after(500, () => k.finish(rank, 'Belt cleared!', `${sorted} racked · ${rewashed} sent back · ${dropped} broken · ${lifted} racks lifted`));
    }
  };

  const crash = (x: number, y: number) => {
    audio.play('crash');
    k.shake(0.006, 140);
    k.burst(x, y, 'job-shard', 7, 34);
  };

  const removeDish = (dish: Dish) => {
    dishes.splice(dishes.indexOf(dish), 1);
    dish.crud?.destroy();
  };

  const sort = (i: number) => {
    if (racks.some((r) => r.lifting)) {
      // Both hands are on a rack: time your lifts between dishes.
      audio.play('bonk');
      k.pop(ZONE.left + 46, BELT_Y - 40, 'Hands full!', '#fff3b0', 10);
      return;
    }
    const inZone = dishes.filter((d) => d.sprite.x >= ZONE.left && d.sprite.x <= ZONE.right);
    if (!inZone.length) {
      audio.play('bonk');
      k.pop(ZONE.left + 46, BELT_Y - 40, 'Nothing in reach', '#fff3b0', 10);
      return;
    }
    const dish = inZone.reduce((a, b) => (b.sprite.x > a.sprite.x ? b : a));
    removeDish(dish);
    const r = RACKS[i];
    if (i === REWASH) {
      if (!dish.dirty) {
        wrong += 1;
        audio.play('buzz');
        k.pop(r.x, 240, 'That one was clean!', '#ff8a80', 11);
        k.slip(r.x, 230, 'wrong-rack');
      } else {
        rewashed += 1;
        audio.play('pour');
      }
      k.tween({ targets: dish.sprite, x: r.x, y: 296, alpha: 0, duration: 240, onComplete: () => dish.sprite.destroy() });
      resolve();
      return;
    }
    const rack = racks[i];
    if (rack.count >= CAPACITY || rack.lifting) {
      dropped += 1;
      k.tween({
        targets: dish.sprite,
        x: r.x,
        y: 262,
        duration: 200,
        onComplete: () => {
          dish.sprite.destroy();
          crash(r.x, 262);
        },
      });
      k.pop(r.x, 240, 'Rack is full!', '#ff8a80', 12);
      k.slip(r.x, 230, 'dropped-dish');
      resolve();
      return;
    }
    if (dish.kind !== r.kind || dish.dirty) {
      wrong += 1;
      audio.play('buzz');
      k.tween({ targets: dish.sprite, x: r.x, y: 280, alpha: 0, duration: 260, onComplete: () => dish.sprite.destroy() });
      const text = dish.dirty ? 'Still grimy! Rewash it.' : r.kind === 'fork' ? "That's not cutlery!" : `That's not a ${r.kind}!`;
      k.pop(r.x, 240, text, '#ff8a80', 11);
      k.slip(r.x, 230, 'wrong-rack');
      resolve();
      return;
    }
    sorted += 1;
    const slot = rack.count;
    rack.count += 1;
    audio.play('pop');
    k.tween({
      targets: dish.sprite,
      x: slotX(i, slot),
      y: 296,
      scale: 1.5,
      duration: 200,
      ease: 'Cubic.Out',
      onComplete: () => {
        dish.sprite.destroy();
        rack.icons.push(k.img(r.key, slotX(i, slot), 296, 1.5, 7));
        drawRacks();
        audio.play('bell');
      },
    });
    resolve();
  };

  const startLift = (i: number) => {
    const rack = racks[i];
    if (i === REWASH || rack.count < CAPACITY || rack.lifting) return false;
    if (rack.icons.length < rack.count) {
      // The last dish is still landing.
      audio.play('bonk');
      return false;
    }
    rack.lifting = true;
    rack.lift = 0;
    drawRacks();
    return true;
  };

  const stopLift = (i: number) => {
    const rack = racks[i];
    if (!rack?.lifting) return;
    rack.lifting = false;
    if (rack.lift >= LIFT_SECONDS) return;
    rack.lift = 0;
    rack.icons.forEach((ic) => ic.setY(296));
    drawRacks();
    strains += 1;
    audio.play('thud');
    k.shake(0.008, 160);
    k.pop(RACKS[i].x, 250, 'Ow! Lift with your legs.', '#ff8a80', 11);
    k.slip(RACKS[i].x, 240, 'strained-back');
  };

  const finishLift = (i: number) => {
    const rack = racks[i];
    rack.lifting = false;
    rack.lift = 0;
    lifted += 1;
    audio.play('whoosh');
    const icons = rack.icons;
    rack.icons = [];
    rack.count = 0;
    k.tween({ targets: icons, y: '-=70', alpha: 0, duration: 380, onComplete: () => icons.forEach((ic) => ic.destroy()) });
    k.pop(RACKS[i].x, 250, 'Rack in!', '#bdf0b5', 12);
    drawRacks();
  };

  const startRush = () => {
    rush = true;
    audio.play('ring');
    k.shake(0.01, 240);
    const banner = k.txt(256, 140, 'DINNER RUSH!', 26, '#ffd152', undefined, 20).setStroke('#2b1b10', 6);
    const sub = k.txt(256, 168, 'Supervisor: "Trays incoming, keep up!"', 11, '#fff8eb', undefined, 20).setStroke('#2b1b10', 4);
    k.tween({ targets: [banner, sub], alpha: 0, delay: 1400, duration: 300, onComplete: () => [banner, sub].forEach((t) => t.destroy()) });
    k.slip(256, 120, 'dinner-rush');
  };

  k.onTick((dt) => {
    spawnIn -= dt;
    if (spawnIn <= 0 && spawned < ORDER.length) {
      const entry = ORDER[spawned];
      const kind = entry.replace('*', '') as Kind;
      const dirty = entry.endsWith('*');
      // Ramp: each dish comes a little faster and a little sooner than the last; the rush adds a jolt.
      const p = spawned / (ORDER.length - 1);
      speed = SPEED.from + (SPEED.to - SPEED.from) * p + (rush ? 8 : 0);
      gap = GAP.from + (GAP.to - GAP.from) * p;
      spawnIn = gap;
      spawned += 1;
      const sprite = k.img(KEY[kind], AREA.x - 20, BELT_Y, 2, 5);
      sprite.setMask(mask);
      const dish: Dish = { kind, dirty, sprite };
      if (dirty) {
        sprite.setTint(DIRTY_TINT);
        const crud = k.gfx(6);
        crud.fillStyle(0x5a5a1e, 1);
        crud.fillRect(-4, -4, 4, 4);
        crud.fillRect(1, 1, 4, 4);
        crud.fillRect(-2, 6, 3, 3);
        // Stink lines.
        crud.fillStyle(0x7a8a3a, 1);
        crud.fillRect(-6, -18, 2, 6);
        crud.fillRect(4, -20, 2, 6);
        crud.setVisible(false);
        dish.crud = crud;
      }
      dishes.push(dish);
      if (!rush && spawned === RUSH_AT) startRush();
    }
    for (const d of [...dishes]) {
      d.sprite.x += speed * dt;
      // (Graphics don't take the geometry mask, so the crud just stays hidden until it is inside the frame.)
      d.crud?.setPosition(Math.round(d.sprite.x), BELT_Y).setVisible(d.sprite.x > AREA.x + 8);
      if (d.sprite.x > AREA.x + AREA.w - 12) {
        removeDish(d);
        dropped += 1;
        const x = d.sprite.x;
        k.tween({ targets: d.sprite, y: 262, angle: 60, duration: 180, onComplete: () => {
          d.sprite.destroy();
          crash(x, 262);
        } });
        k.pop(440, 180, 'Crash!', '#ff8a80', 13);
        k.slip(430, 230, 'dropped-dish');
        resolve();
      }
    }
    beltShift = (beltShift + speed * dt) % 18;
    suds = (suds + dt * 3) % 5;
    beltG.clear();
    beltG.fillStyle(0x2b2b30, 1);
    for (let x = AREA.x - 18 + beltShift; x < AREA.x + AREA.w; x += 18) beltG.fillRect(Math.round(x), 203, 3, 33);
    const reach = dishes.some((d) => d.sprite.x >= ZONE.left && d.sprite.x <= ZONE.right);
    zoneG.clear();
    zoneG.lineStyle(2, reach ? 0xffd152 : 0xfff8eb, reach ? 1 : 0.5);
    zoneG.strokeRect(ZONE.left, 196, ZONE.right - ZONE.left, 46);
    liftG.clear();
    racks.forEach((rack, i) => {
      if (!rack.lifting) return;
      rack.lift += dt;
      const ratio = Math.min(1, rack.lift / LIFT_SECONDS);
      liftG.fillStyle(0x2b1b10, 1);
      liftG.fillRect(RACKS[i].x - 40, 252, 80, 8);
      liftG.fillStyle(0x6ec277, 1);
      liftG.fillRect(RACKS[i].x - 39, 253, Math.round(78 * ratio), 6);
      rack.icons.forEach((ic) => ic.setY(296 - Math.round(ratio * 10)));
      if (rack.lift >= LIFT_SECONDS) finishLift(i);
    });
    drawRacks();
  });

  const rackAt = (x: number, y: number) => {
    if (y < 256 || y > 342) return -1;
    return RACKS.findIndex((r) => Math.abs(x - r.x) <= 52);
  };
  let pointerLift = -1;
  k.onDown((x, y) => {
    const i = rackAt(x, y);
    if (i < 0) return;
    if (i !== REWASH && racks[i].count >= CAPACITY) {
      if (startLift(i)) pointerLift = i;
    } else sort(i);
  });
  k.onUp(() => {
    if (pointerLift >= 0) stopLift(pointerLift);
    pointerLift = -1;
  });
  k.onKey((code) => {
    const d = Kit.digit(code);
    if (d >= 0 && d < RACKS.length) sort(d);
    else if (Kit.isAction(code)) {
      const full = racks.findIndex((r, i) => i !== REWASH && r.count >= CAPACITY && !r.lifting);
      if (full >= 0 && startLift(full)) keyLift = full;
    }
  });
  k.onKeyUp((code) => {
    if (Kit.isAction(code) && keyLift >= 0) {
      stopLift(keyLift);
      keyLift = -1;
    }
  });

  drawRacks();
  k.setGoal('Sort 1-3 · grimy = Rewash 4 · hold Space or rack to lift');
  k.setCount(`0 / ${ORDER.length}`);
  void k.intro(
    'SORT!',
    'Sort what is in the yellow box: 1 plates, 2 cups, 3 cutlery. Grimy green ones: Rewash (4). Hold to lift a full rack; you cannot sort mid-lift. The belt speeds up.',
    true,
  );
}
