import Phaser from 'phaser';
import { CAST, mayaTable, TABLE_LINES, TABLE_PROBLEMS, xNote } from '../data/table';
import { audio } from '../systems/AudioSystem';
import { gameStore } from '../systems/GameState';
import { solveFor, workSteps } from '../systems/level';
import { fmt, NPCS, Table, type Beat, type Card, type NpcId, type Option, type Speaker, type XStage } from '../systems/table';
import { AREA, Kit } from './kit';
import { Scale } from './scale';

/*
 * Day 2, in class: the round table. Five classmates and you around a table, a
 * hologram of the problem over the middle. Ideas come round to you as cards.
 * Three hands on one value and the hologram tests it. It never says who is
 * right; the scale tips or sits level. Centre is math, edge is people.
 *
 * Everyone arrives wearing their Day 1 X. It comes off in stages as you work
 * with them (src/systems/table.ts, credit()): cracked, hanging by a corner, gone.
 */

// Two on the left, three on the right, the gap in the middle is the projector
// beam (and you, across the table). Inner seats sit a little further back.
const SEATS: Record<NpcId, { x: number; y: number }> = {
  dex: { x: 96, y: 292 },
  tobi: { x: 166, y: 286 },
  maya: { x: 316, y: 286 },
  theo: { x: 380, y: 289 },
  wren: { x: 440, y: 293 },
};
const SPRITE = 1.5;
/**
 * Where the face is in each look's 24x40 frame: the row through the eyes and
 * nose, measured from the art (skin runs rows 8 to 15, eyes at 10 to 12).
 */
const FACE_ROW: Record<string, number> = { dex: 11, tobi: 11, theo: 11, wren: 11, friend: 11 };
/** Half the X, in screen pixels. The face is about 18 wide and 12 tall. */
const XR = 6;
const HOLO = { x: 256, top: 82, w: 288, h: 126 };
const CAPTION = { x: 46, y: 296, w: 420, h: 44 };
const SLOT = { x: 256, y: 282 };
// Skipped ideas pile up off to the left of Dex, clear of everyone's feet. (Nearer the
// middle they crowd the card slot; lower, the caption covers them.)
const TRAY = { x: 46, y: 262 };
/** The vote row, in seat order with you in the gap. */
const TILE_ORDER: Speaker[] = ['dex', 'tobi', 'you', 'maya', 'theo', 'wren'];
const TILE_GAP = 46;

const colorOf = (who: Speaker): string => (who === 'you' ? '#ffe7b0' : who === 'prof' ? '#f3c08a' : who === '' ? '#d9c7ad' : CAST[who].color);
const nameOf = (who: Speaker): string => (who === 'you' ? 'You' : who === 'prof' ? 'Professor' : who === '' ? '' : CAST[who].name);
const hex = (c: string) => Phaser.Display.Color.HexStringToColor(c).color;

export function playRoundTable(k: Kit): void {
  const table = new Table(TABLE_PROBLEMS, TABLE_LINES, gameStore.meta.seed || 1, mayaTable(gameStore.meta.days[0]));
  const sleep = (ms: number) => new Promise<void>((r) => k.after(ms, () => r()));
  // Dev: lets a playtest script read the table's state.
  if (import.meta.env.DEV) Object.assign(window, { __table: table });

  /* ------------------------------------------------------------ the room */
  const room = k.gfx(0);
  room.fillStyle(0x283048, 1);
  room.fillRect(AREA.x, AREA.y, AREA.w, 170);
  room.fillStyle(0x2f3854, 1);
  for (let x = AREA.x; x < AREA.x + AREA.w; x += 24) room.fillRect(x, AREA.y, 12, 170);
  room.fillStyle(0x1c2236, 1);
  room.fillRect(AREA.x, AREA.y + 170, AREA.w, 4);
  room.fillStyle(0x3b2e2a, 1);
  room.fillRect(AREA.x, AREA.y + 174, AREA.w, AREA.h - 174);
  // windows at the edges, daylight
  for (const wx of [AREA.x + 14, AREA.x + AREA.w - 58]) {
    room.fillStyle(0x1c2236, 1);
    room.fillRect(wx - 2, AREA.y + 18, 48, 64);
    room.fillStyle(0x9fd3ef, 1);
    room.fillRect(wx, AREA.y + 20, 44, 60);
    room.fillStyle(0xc9ecfa, 1);
    room.fillRect(wx, AREA.y + 20, 44, 18);
    room.fillStyle(0x1c2236, 1);
    room.fillRect(wx + 21, AREA.y + 20, 2, 60);
  }

  // projector beam and the hologram frame
  const beam = k.gfx(18);
  beam.fillStyle(0x7ff3ff, 0.1);
  beam.fillTriangle(HOLO.x - 30, HOLO.top + HOLO.h, HOLO.x + 30, HOLO.top + HOLO.h, HOLO.x, 286);
  const holo = k.gfx(19);
  const drawHolo = (edge = 0x7ff3ff, glow = 0) => {
    holo.clear();
    const x = HOLO.x - HOLO.w / 2;
    holo.fillStyle(0x06222a, 0.72);
    holo.fillRect(x, HOLO.top, HOLO.w, HOLO.h);
    holo.fillStyle(0x7ff3ff, 0.06);
    for (let y = HOLO.top + 2; y < HOLO.top + HOLO.h; y += 3) holo.fillRect(x, y, HOLO.w, 1);
    holo.lineStyle(2, edge, 0.85);
    holo.strokeRect(x, HOLO.top, HOLO.w, HOLO.h);
    if (glow) {
      holo.lineStyle(6, edge, glow);
      holo.strokeRect(x - 3, HOLO.top - 3, HOLO.w + 6, HOLO.h + 6);
    }
  };
  drawHolo();
  const scale = new Scale(k, HOLO.x, HOLO.top + 2, { look: 'holo', depth: 22, arm: 70, labelSize: 14 });
  const holoNote = k.txt(HOLO.x, HOLO.top + HOLO.h - 30, '', 9, '#bff8ff', undefined, 24).setStroke('#06222a', 3);
  const testsText = k.txt(HOLO.x + HOLO.w / 2 - 6, HOLO.top + 24, '', 7, '#bff8ff', undefined, 24).setOrigin(1, 0.5);
  const crack = k.gfx(25);
  if (!k.reduced) k.tween({ targets: [holo, beam], alpha: 0.86, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

  // vote tiles, inside the hologram
  const tiles = TILE_ORDER.map((who, i) => {
    const x = HOLO.x + (i - (TILE_ORDER.length - 1) / 2) * TILE_GAP;
    const y = HOLO.top + HOLO.h - 11;
    const t = k.txt(x, y, '', 7, '#06222a', undefined, 24).setPadding(1, 1, 1, 1);
    return { who, t, x, y };
  });
  const refreshTiles = () => {
    const votes = table.votes();
    const byWho = new Map<Speaker, number>();
    for (const [v, who] of votes) for (const w of who) byWho.set(w, v);
    let lead = 0;
    for (const who of votes.values()) lead = Math.max(lead, who.length);
    for (const tile of tiles) {
      const v = byWho.get(tile.who);
      // No vote yet: just the name, dimmed (a placeholder dot read like a typo).
      tile.t.setText(v === undefined ? nameOf(tile.who) : `${nameOf(tile.who)} ${fmt(v)}`);
      const count = v === undefined ? 0 : votes.get(v)!.length;
      tile.t.setBackgroundColor(v === undefined ? '#1d4a56' : count >= 2 && count === lead ? '#ffe28a' : colorOf(tile.who));
      tile.t.setColor(v === undefined ? '#7fb8c4' : '#06222a');
    }
    testsText.setText(`TESTS ${'■'.repeat(table.tests)}${'□'.repeat(2 - table.tests)}`);
  };

  /* ---------------------------------------------------------- classmates */
  const sprites = {} as Record<NpcId, Phaser.GameObjects.Sprite>;
  const tags = {} as Record<NpcId, Phaser.GameObjects.Text>;
  const faceOf = (id: NpcId) => {
    const s = sprites[id];
    return { x: s.x, y: s.y - (s.frame.height - (FACE_ROW[CAST[id].look] ?? 11.5)) * SPRITE };
  };
  for (const id of NPCS) {
    const seat = SEATS[id];
    const s = k.add(k.scene.add.sprite(seat.x, seat.y, CAST[id].look, 0).setOrigin(0.5, 1).setScale(SPRITE), 10);
    sprites[id] = s;
    k.every(520 + NPCS.indexOf(id) * 90, () => s.setFrame(s.frame.name === '0' ? 1 : 0));
    tags[id] = k.txt(seat.x, seat.y - 66, CAST[id].name, 8, CAST[id].color, undefined, 16).setStroke('#140c06', 3);
  }

  /*
   * The Day 1 X, in four stages. 0: on, square across the face. 1: cracked, one
   * arm snapped and the whole thing knocked a little crooked. 2: hanging by one
   * corner, swinging. 3: gone, it drops off. Stages only ever move forward:
   * shutting someone down costs moments (and slams a still-full X), never re-applies one.
   */
  const marks = {} as Record<NpcId, { g: Phaser.GameObjects.Graphics; stage: XStage; falling: boolean; swing?: Phaser.Tweens.Tween }>;
  const drawX = (g: Phaser.GameObjects.Graphics, stage: XStage) => {
    g.clear();
    // Stage 2 hangs from its top-left corner, so it is drawn from that corner.
    const o = stage === 2 ? XR : 0;
    const arm = (x1: number, y1: number, x2: number, y2: number) => {
      g.lineStyle(5, 0x1d2b4a, 1);
      g.lineBetween(x1 + o, y1 + o, x2 + o, y2 + o);
      g.lineStyle(3, 0x5b8fe0, 1);
      g.lineBetween(x1 + o, y1 + o, x2 + o, y2 + o);
    };
    arm(-XR, -XR, XR, XR);
    if (stage === 0) {
      arm(XR, -XR, -XR, XR);
      return;
    }
    // The other arm, snapped in the middle: a gap, and the lower half sagging.
    arm(XR, -XR, 3, -3);
    arm(-3, 5, -XR - 1, XR + 4);
    g.fillStyle(0xe8f2ff, 1);
    g.fillRect(o + 1, o - 3, 2, 2);
    g.fillRect(o - 3, o + 3, 2, 2);
  };
  const placeX = (id: NpcId) => {
    const m = marks[id];
    if (m.falling) return;
    const f = faceOf(id);
    // Hanging: still stuck by its top-left corner at the left cheek, the rest of it
    // has slid off the face and dangles over the chin.
    if (m.stage === 2) m.g.setPosition(f.x - XR + 2, f.y - 1);
    else m.g.setPosition(f.x, f.y);
  };
  const showX = (id: NpcId, stage: XStage, from: XStage, animate: boolean) => {
    const m = marks[id];
    // A fall or a bounce still running would fight the new stage (or hide it).
    k.scene.tweens.killTweensOf(m.g);
    m.swing = undefined;
    m.stage = stage;
    if (stage === 3) {
      if (!animate || k.reduced) {
        m.g.setVisible(false);
        return;
      }
      // It lets go of the last corner.
      m.falling = true;
      if (from !== 2) drawX(m.g, 1);
      k.tween({
        targets: m.g,
        angle: m.g.angle + 70,
        y: m.g.y + 40,
        alpha: 0,
        duration: id === 'wren' ? 1100 : 620,
        ease: 'Quad.In',
        onComplete: () => m.g.setVisible(false),
      });
      return;
    }
    m.falling = false;
    drawX(m.g, stage);
    // Each stage a little fainter, so they read apart at a glance.
    m.g.setVisible(true).setAlpha(stage === 0 ? 1 : stage === 1 ? 0.88 : 0.75);
    placeX(id);
    // Past about 30 degrees a hanging X reads as a plus sign, so it stays under that.
    const rest = stage === 0 ? 0 : stage === 1 ? -10 : 22;
    if (!animate || k.reduced) {
      m.g.setAngle(rest);
      return;
    }
    if (stage === 2) {
      // Drops onto its corner, then keeps swinging a little.
      m.g.setAngle(-10);
      k.tween({ targets: m.g, angle: rest, duration: 420, ease: 'Bounce.Out' });
      m.swing = k.tween({ targets: m.g, angle: rest + 6, duration: 900, delay: 420, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    } else {
      m.g.setAngle(rest + (stage === 1 ? -14 : 0));
      k.tween({ targets: m.g, angle: rest, duration: 260, ease: 'Back.Out' });
    }
  };
  for (const id of NPCS) {
    const g = k.gfx(15);
    marks[id] = { g, stage: 0, falling: false };
    const n = table.npcs[id];
    showX(id, n.xStage, 0, false);
  }
  // The X stays on the face when somebody hops.
  k.onTick(() => NPCS.forEach(placeX));
  // Theo's phone, glowing under the table edge
  const phone = k.gfx(11);
  phone.fillStyle(0x7fc8ff, 1);
  phone.fillRect(SEATS.theo.x + 4, SEATS.theo.y - 30, 5, 7);
  if (!k.reduced) k.tween({ targets: phone, alpha: 0.45, duration: 700, yoyo: true, repeat: -1 });

  // the table, in front of everyone's legs
  const top = k.gfx(12);
  top.fillStyle(0x24150b, 1);
  top.fillEllipse(256, 302, 412, 72);
  top.fillStyle(0x7a4a2a, 1);
  top.fillEllipse(256, 300, 404, 64);
  top.fillStyle(0x9a6238, 1);
  top.fillEllipse(256, 296, 396, 52);
  top.fillStyle(0xb47a48, 0.5);
  top.fillEllipse(256, 290, 300, 22);
  top.fillStyle(0x7ff3ff, 0.35);
  top.fillEllipse(256, 286, 40, 8);
  const trayText = k.txt(TRAY.x, TRAY.y - 16, '', 7, '#e6c79a', undefined, 13).setStroke('#24150b', 3);

  const hop = (id: NpcId, h = 4) => {
    if (k.reduced) return;
    const s = sprites[id];
    k.tween({ targets: s, y: SEATS[id].y - h, duration: 90, yoyo: true, ease: 'Quad.Out' });
  };

  // The first time an X moves, say why, once. After that the word on the face is enough.
  let explainedX = false;
  const loosen = (id: NpcId, stage: XStage, from: XStage) => {
    audio.play(stage === 3 ? (id === 'wren' ? 'bell' : 'flip') : 'pop');
    showX(id, stage, from, true);
    const f = faceOf(id);
    k.pop(f.x, f.y - 36, stage === 3 ? 'X off' : stage === 2 ? 'loose' : 'crack', CAST[id].color, 9);
    if (!explainedX) {
      explainedX = true;
      k.setGoal(`${CAST[id].name}'s X ${stage === 3 ? 'came off' : 'cracked'}. Working with someone does that.`);
    }
  };
  const sting = (id: NpcId, stage: XStage) => {
    const m = marks[id];
    showX(id, stage, m.stage, false);
    audio.play('thud');
    if (k.reduced) {
      // No motion: a blink says it landed.
      m.g.setAlpha(0.3);
      k.after(300, () => m.g.setAlpha(1));
      return;
    }
    // Slapped back on: it lands hard.
    m.g.setScale(1.5);
    k.tween({ targets: m.g, scale: 1, duration: 200, ease: 'Quad.In' });
  };

  /* -------------------------------------------------------------- cards */
  const chips = new Map<number, Phaser.GameObjects.Text>();
  let trayCount = 0;
  const chipFor = (card: Card, x: number, y: number) => {
    const t = k.txt(x, y, `x = ${fmt(card.value)}`, 11, '#1a1008', undefined, 20);
    t.setBackgroundColor(CAST[card.by].color).setPadding(5, 2, 5, 2);
    chips.set(card.id, t);
    return t;
  };
  const landCard = (card: Card) => {
    // A new idea on the table wipes the last failed test off the hologram (tipped scale, crack, note).
    scale.reset();
    holoNote.setText('');
    crack.clear();
    drawHolo();
    const old = chips.get(card.id);
    const seat = SEATS[card.by];
    const t = old ?? chipFor(card, seat.x, seat.y - 74);
    t.setAlpha(1).setScale(1).setDepth(282);
    if (k.reduced) {
      t.setPosition(SLOT.x, SLOT.y);
      return;
    }
    k.tween({ targets: t, x: SLOT.x, y: SLOT.y, duration: 420, ease: 'Cubic.InOut' });
    audio.play('whoosh');
  };
  const dropCard = (card: Card) => {
    const t = chips.get(card.id);
    trayCount += 1;
    trayText.setText(`skipped · ${trayCount}`);
    if (!t) return;
    const ty = TRAY.y - Math.min(trayCount, 4) * 2;
    if (k.reduced) {
      t.setPosition(TRAY.x, ty).setAlpha(0.5).setScale(0.8);
      return;
    }
    k.tween({ targets: t, x: TRAY.x, y: ty, alpha: 0.5, scale: 0.8, duration: 380, ease: 'Sine.InOut' });
  };
  const pickUp = (card: Card) => {
    trayCount = Math.max(0, trayCount - 1);
    trayText.setText(trayCount ? `skipped · ${trayCount}` : '');
    landCard(card);
  };
  const clearChips = () => {
    chips.forEach((t) => t.destroy());
    chips.clear();
    trayCount = 0;
    trayText.setText('');
  };

  /* ------------------------------------------------- caption and choices */
  const panel = k.gfx(29);
  const drawPanel = (accent: string) => {
    panel.clear();
    panel.fillStyle(0x140c06, 0.92);
    panel.fillRect(CAPTION.x, CAPTION.y, CAPTION.w, CAPTION.h);
    panel.fillStyle(hex(accent), 1);
    panel.fillRect(CAPTION.x, CAPTION.y, 3, CAPTION.h);
  };
  const who = k.txt(CAPTION.x + 10, CAPTION.y + 8, '', 9, '#ffe7b0', undefined, 30).setOrigin(0, 0.5);
  const body = k.txt(CAPTION.x + 10, CAPTION.y + 15, '', 10, '#fff6e5', CAPTION.w - 30, 30).setOrigin(0, 0);
  const more = k.txt(CAPTION.x + CAPTION.w - 8, CAPTION.y + CAPTION.h - 7, '▸', 10, '#ffd97d', undefined, 30).setVisible(false);
  if (!k.reduced) k.tween({ targets: more, alpha: 0.3, duration: 400, yoyo: true, repeat: -1 });
  let buttons: Phaser.GameObjects.GameObject[] = [];
  const clearButtons = () => {
    buttons.forEach((b) => b.destroy());
    buttons = [];
  };

  // One input route: whatever is waiting gets the next tap or key.
  let onTap: ((x: number, y: number) => void) | null = null;
  let onKey: ((code: string) => void) | null = null;
  k.onDown((x, y) => onTap?.(x, y));
  k.onKey((code) => onKey?.(code));

  const showLine = (speaker: Speaker, text: string): Promise<void> => {
    clearButtons();
    drawPanel(colorOf(speaker));
    who.setText(nameOf(speaker).toUpperCase()).setColor(colorOf(speaker)).setVisible(speaker !== '').setY(CAPTION.y + 8);
    body.setText(text).setY(speaker === '' ? CAPTION.y + 8 : CAPTION.y + 15);
    body.setFontStyle(speaker === '' || text.startsWith('(') ? 'italic' : 'normal');
    if (speaker !== 'you' && speaker !== 'prof' && speaker !== '') hop(speaker);
    if (speaker === 'you' || speaker === 'prof') audio.play('ui');
    else if (speaker !== '') audio.note(speaker === 'dex' ? 2 : speaker === 'tobi' ? 6 : speaker === 'maya' ? 7 : speaker === 'theo' ? 4 : 9, 0.03);
    return new Promise((resolve) => {
      let ready = false;
      more.setVisible(false);
      const go = () => {
        if (!ready) return;
        onTap = null;
        onKey = null;
        more.setVisible(false);
        resolve();
      };
      k.after(Math.min(900, 260 + text.length * 6), () => {
        ready = true;
        more.setVisible(true);
      });
      onTap = () => go();
      onKey = (code) => Kit.isAction(code) && go();
    });
  };

  const menu = (labels: string[], heading: string): Promise<number> => {
    clearButtons();
    drawPanel('#ffd97d');
    who.setText(heading.toUpperCase()).setColor('#ffd97d').setVisible(true).setY(CAPTION.y + 8);
    body.setText('');
    more.setVisible(false);
    const size = 9;
    // A key cap beside each button, so "1" never reads as part of "x = −1".
    const made = labels.map((label) => {
      const b = k.txt(0, CAPTION.y + 28, label, size, '#2b1b10', undefined, 31);
      b.setBackgroundColor('#f3e7cf').setPadding(5, 2, 5, 2);
      return b;
    });
    const caps = labels.map((_, i) => k.txt(0, CAPTION.y + 28, String(i + 1), 8, '#ffd97d', undefined, 31).setBackgroundColor('#3b2414').setPadding(3, 2, 3, 2));
    const gap = 8;
    const widthOf = (i: number) => made[i].width + caps[i].width + 1;
    // One row if it fits, otherwise two (the first row a little longer).
    const all = made.map((_, i) => i);
    const fits = all.reduce((s, i) => s + widthOf(i), 0) + gap * (made.length - 1) <= CAPTION.w - 20;
    const rows = fits ? [all] : [all.slice(0, Math.ceil(all.length / 2)), all.slice(Math.ceil(all.length / 2))];
    rows.forEach((row, r) => {
      const y = rows.length === 1 ? CAPTION.y + 28 : CAPTION.y + 21 + r * 16;
      const total = row.reduce((s, i) => s + widthOf(i), 0) + gap * (row.length - 1);
      let x = CAPTION.x + Math.max(10, (CAPTION.w - total) / 2);
      for (const i of row) {
        caps[i].setPosition(x + caps[i].width / 2, y);
        x += caps[i].width + 1;
        made[i].setPosition(x + made[i].width / 2, y);
        x += made[i].width + gap;
      }
    });
    if (rows.length > 1) who.setY(CAPTION.y + 7);
    buttons = [...made, ...caps];
    return new Promise((resolve) => {
      let armed = false;
      k.after(220, () => (armed = true));
      const pick = (i: number) => {
        if (!armed || i < 0 || i >= made.length) return;
        onTap = null;
        onKey = null;
        audio.play('pop');
        made[i].setBackgroundColor('#ffd97d');
        k.after(90, () => {
          clearButtons();
          resolve(i);
        });
      };
      onTap = (px, py) => pick(made.findIndex((b) => k.hits(b, px, py, 3)));
      onKey = (code) => pick(Kit.digit(code));
    });
  };

  /* ------------------------------------------------------ the hologram */
  const flash = (text: string, color: string) => {
    const t = k.txt(HOLO.x, HOLO.top + HOLO.h / 2, text, 16, color, undefined, 27).setStroke('#06222a', 4);
    if (!k.reduced) {
      t.setScale(1.5);
      k.tween({ targets: t, scale: 1, duration: 180, ease: 'Back.Out' });
    }
    k.after(800, () => t.destroy());
  };

  const preview = async (value: number) => {
    holoNote.setText(`trying x = ${fmt(value)}...`);
    audio.play('whoosh');
    const diff = await scale.test(value, k.reduced ? 0 : 600);
    holoNote.setText(diff === 0 ? 'level' : 'it tips');
    audio.play(diff === 0 ? 'star' : 'buzz');
    await sleep(900);
    scale.reset();
    holoNote.setText('');
  };

  const runTest = async (value: number, ok: boolean) => {
    flash(`TABLE SAYS x = ${fmt(value)}`, '#ffe28a');
    audio.play('stamp');
    await sleep(700);
    const diff = await scale.test(value, k.reduced ? 0 : 700);
    if (ok && diff === 0) {
      drawHolo(0xffe28a, 0.5);
      audio.play('complete');
      NPCS.forEach((id) => hop(id, 6));
      k.burst(HOLO.x, HOLO.top + 60, 'fx-spark', 10, 70);
      holoNote.setText('level');
      if (!k.reduced) k.after(500, () => drawHolo());
      else drawHolo();
    } else {
      audio.play('buzz');
      k.shake(0.003, 120);
      crack.clear();
      crack.lineStyle(2, 0xff5a6a, 1);
      const x0 = HOLO.x - 40;
      crack.beginPath();
      crack.moveTo(x0, HOLO.top + 4);
      [[12, 22], [-6, 40], [16, 58], [4, 80], [22, 100]].forEach(([dx, dy]) => crack.lineTo(x0 + dx, HOLO.top + dy));
      crack.strokePath();
      drawHolo(0xff5a6a, 0.4);
      holoNote.setText('it tips');
      // The silent beat. The joke is whatever they say next.
      await sleep(600);
    }
    refreshTiles();
  };

  const professorWorks = async () => {
    const p = table.problem;
    crack.clear();
    drawHolo();
    const steps = workSteps(p.eq);
    for (const step of steps.slice(1)) {
      scale.set(step.eq);
      holoNote.setText(step.note);
      audio.note(5, 0.035);
      await sleep(k.reduced ? 500 : 1100);
    }
    scale.set(p.eq);
    holoNote.setText('check it');
    await scale.test(solveFor(p.eq), k.reduced ? 0 : 600);
    holoNote.setText('level');
    audio.play('star');
    await sleep(800);
  };

  /* ---------------------------------------------------------- playback */
  const play = async (beats: Beat[]) => {
    for (const beat of beats) {
      switch (beat.kind) {
        case 'line':
          if (beat.card) landCard(beat.card);
          await showLine(beat.who, beat.text);
          break;
        case 'x':
          loosen(beat.who, beat.stage, beat.from);
          await sleep(beat.stage === 3 ? 520 : 420);
          break;
        case 'sting':
          sting(beat.who, beat.stage);
          break;
        case 'votes':
          refreshTiles();
          break;
        case 'drop':
          dropCard(beat.card);
          break;
        case 'preview':
          await preview(beat.value);
          break;
        case 'test':
          await runTest(beat.value, beat.ok);
          break;
        case 'bail':
          await professorWorks();
          break;
        case 'solved':
          break;
      }
    }
  };

  const goalFor = (opts: Option[]) => {
    const cur = table.current;
    if (cur) return `${CAST[cur.by].name} says x = ${fmt(cur.value)}. Your move.`;
    const ask = opts.find((o) => o.verb === 'invite');
    return ask?.who ? `Nobody is saying anything new. ${CAST[ask.who].name} hasn't been heard.` : 'Listen.';
  };

  /* --------------------------------------------------------------- run */
  void (async () => {
    await k.intro('THE TABLE', 'Ideas come round to you. Three hands locks one in and the hologram tests it. Ask why. Back it. Or shut it down.', true);
    for (let i = 0; i < TABLE_PROBLEMS.length; i += 1) {
      k.setCount(`${i + 1} / ${TABLE_PROBLEMS.length}`);
      clearChips();
      crack.clear();
      drawHolo();
      holoNote.setText('');
      const opening = table.begin(i);
      scale.set(table.problem.eq);
      scale.reset();
      refreshTiles();
      // Peer Instruction: a private vote first, before anyone talks.
      k.setGoal('Gut check. Private. Nobody sees it.');
      const gut = table.gutChoices();
      const g = await menu(gut.map((v) => `x = ${fmt(v)}`), 'Your gut, before anyone talks');
      table.recordGut(gut[g]);
      k.setGoal('Listen.');
      await play(opening);
      while (!table.done) {
        await play(table.npcTurn());
        while (!table.done) {
          const opts = table.options();
          if (opts.length === 1 && opts[0].verb === 'wait') break;
          k.setGoal(goalFor(opts));
          const pick = await menu(
            opts.map((o) => o.label),
            table.current ? `${CAST[table.current.by].name}: x = ${fmt(table.current.value)}` : 'Your move',
          );
          const chosen = opts[pick];
          if (chosen.verb === 'pickup' && chosen.card) pickUp(chosen.card);
          const { beats, again } = table.choose(chosen.verb);
          k.setGoal('Listen.');
          await play(beats);
          if (!again) break;
        }
      }
      const s = table.stats;
      gameStore.markWork(i, 'hand', table.status === 'bailed' || s.reds > 0);
      await sleep(400);
    }
    const s = table.stats;
    const xOn = table.xOn();
    gameStore.setTable({ ...s, heard: [...s.heard], xOn, moments: { ...s.moments } });
    const whyNote = s.whys ? `You asked why ${s.whys} time${s.whys === 1 ? '' : 's'}.` : 'You never asked why.';
    const blind = s.blind ? ` ${s.blind === 1 ? 'One answer' : `${s.blind} answers`} locked in with no reason behind ${s.blind === 1 ? 'it' : 'them'}.` : '';
    k.finish(
      s.solved >= 3 ? 3 : s.solved === 2 ? 2 : 1,
      s.solved === 3 ? 'The table got all three' : `The table got ${s.solved} of 3`,
      `Heard ${s.heard.length} of ${NPCS.length} voices. Wren spoke ${s.wrenLines} time${s.wrenLines === 1 ? '' : 's'}. ${xNote(xOn)} ${whyNote}${blind}`,
    );
  })();
}
