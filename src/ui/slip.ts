import Phaser from 'phaser';
import { audio } from '../systems/AudioSystem';
import { prefersReducedMotion } from '../systems/motion';
import { friendNames, friendsOf, GOALS, goalsOf } from '../systems/GameState';
import { NPCS } from '../systems/table';
import { wellbeingWord } from '../config/balanceConfig';
import type { DayRun } from '../types';
import { labelStyle } from './theme';

/** One typed line on the slip: label, value, and an optional quiet note. */
export interface SlipRow {
  label: string;
  value: string;
  note?: string;
  /** The row the whole game builds to. */
  key?: boolean;
  /** One of the three goals: true met, false missed. */
  goal?: boolean;
}

/** Who, short enough for the slip's note column: names up to three, then who's missing. */
function friendsNote(run: DayRun): string {
  const friends = friendsOf(run);
  if (!friends.length) return 'every X stayed on';
  if (friends.length === NPCS.length) return 'the whole table';
  if (friends.length === NPCS.length - 1) {
    const left = NPCS.find((id) => !friends.includes(id))!;
    return `all but ${left[0].toUpperCase()}${left.slice(1)}`;
  }
  return friendNames(run);
}

export function slipRows(day: 1 | 2, run: DayRun): SlipRow[] {
  const g = goalsOf(run, day);
  const total = run.quiz.length || GOALS.quiz;
  const ai = run.work.filter((m) => m === 'ai').length;
  const maya = g.friend.ok ? 'friends' : g.friend.bonds ? 'almost' : 'strangers';
  const met = [day === 2 || g.homework.ok, g.quiz.ok, g.friend.ok].filter(Boolean).length;
  const homework: SlipRow =
    day === 1
      ? { label: 'HOMEWORK', value: `${g.homework.done}/${GOALS.homework} in`, note: ai ? `AI did ${ai}` : 'all by hand', goal: g.homework.ok }
      : { label: 'HOMEWORK', value: `${GOALS.homework}/${GOALS.homework} in class`, note: run.stumbles ? `help on ${run.stumbles}` : 'no help needed', goal: true };
  const snapped = run.hurt?.length ?? 0;
  // How she felt when the day ended. A word, not a number: the hearts are not a score.
  const spirits: SlipRow[] =
    run.wellbeing === undefined
      ? []
      : [{ label: 'SPIRITS', value: wellbeingWord(run.wellbeing), note: snapped ? `landed wrong ×${snapped}` : undefined }];
  return [
    homework,
    { label: 'QUIZ', value: `${g.quiz.score ?? 0}/${total}`, note: 'no AI', key: true, goal: g.quiz.ok },
    day === 2
      ? { label: 'FRIENDS', value: `${g.friend.bonds}`, note: friendsNote(run), goal: g.friend.ok }
      : { label: 'MAYA', value: maya, note: `${g.friend.bonds} moment${g.friend.bonds === 1 ? '' : 's'}`, goal: g.friend.ok },
    ...spirits,
    { label: 'ASLEEP', value: run.bedtime || '—', note: run.late ? 'late to class' : undefined },
    { label: 'GOALS', value: `${met} of 3`, note: day === 2 ? 'lunch cut short' : undefined },
  ];
}

/**
 * Draws a receipt-style slip. Returns the objects so a scene can animate them.
 * The quiz score is stamped, not typed: it is the player's own result.
 */
export function drawSlip(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  title: string,
  rows: SlipRow[],
  options: { animate?: boolean; depth?: number; rowH?: number } = {},
): { height: number; done: Promise<void> } {
  const depth = options.depth ?? 5;
  const rowH = options.rowH ?? 22;
  const h = 34 + rows.length * rowH + 10;
  const g = scene.add.graphics().setDepth(depth);
  g.fillStyle(0x140b05, 0.45);
  g.fillRect(x + 4, y + 5, w, h);
  g.fillStyle(0xfbf6ea, 1);
  g.fillRect(x, y, w, h);
  // torn edge
  g.fillStyle(0xe8dcc4, 1);
  for (let i = 0; i < w; i += 8) g.fillTriangle(x + i, y + h, x + i + 4, y + h + 4, x + i + 8, y + h);
  g.fillStyle(0xd9c7a5, 1);
  g.fillRect(x + 10, y + 28, w - 20, 1);
  scene.add.text(x + 12, y + 8, title, labelStyle(13, '#5a3620')).setDepth(depth + 1);

  const animate = options.animate && !prefersReducedMotion();
  const lines: Phaser.GameObjects.GameObject[][] = [];
  let stamp: Phaser.GameObjects.Text | null = null;
  rows.forEach((row, i) => {
    const ry = y + 36 + i * rowH;
    const parts: Phaser.GameObjects.GameObject[] = [];
    const labelX = row.goal === undefined ? x + 12 : x + 24;
    if (row.goal !== undefined) {
      const box = scene.add.graphics().setDepth(depth + 1);
      box.lineStyle(2, row.goal ? 0x3f8a4a : 0xb59c7c, 1);
      box.strokeRect(x + 11, ry + 1, 9, 9);
      if (row.goal) {
        box.fillStyle(0x3f8a4a, 1);
        box.fillRect(x + 13, ry + 3, 5, 5);
      }
      parts.push(box);
    }
    parts.push(scene.add.text(labelX, ry, row.label, labelStyle(10, '#8f5834')).setDepth(depth + 1));
    if (row.key) {
      stamp = scene.add
        .text(x + w - 46, ry + 7, row.value, labelStyle(18, '#a3402f'))
        .setOrigin(0.5)
        .setDepth(depth + 3)
        .setAngle(-6)
        .setPadding(6, 0, 6, 0);
      stamp.setStroke('#a3402f', 1);
      const ring = scene.add.graphics().setDepth(depth + 2);
      ring.lineStyle(2, 0xa3402f, 0.9);
      ring.strokeRoundedRect(x + w - 78, ry - 6, 64, 26, 5);
      parts.push(ring, stamp);
      if (row.note) parts.push(scene.add.text(x + 96, ry + 1, row.note, labelStyle(9, '#9b7b5b')).setDepth(depth + 1));
    } else {
      const value = scene.add.text(x + 96, ry - 1, row.value, labelStyle(11, '#2b1b10', w - 108)).setDepth(depth + 1);
      parts.push(value);
      if (row.note) {
        const note = scene.add.text(x + w - 12, ry + 1, row.note, labelStyle(9, '#9b7b5b')).setOrigin(1, 0).setDepth(depth + 1);
        parts.push(note);
        // Narrow slips (the comparison screen): value and note can collide. Shrink, then stack.
        const clash = () => value.x + value.width + 6 > note.x - note.width;
        if (clash()) note.setFontSize(8);
        if (clash()) value.setFontSize(10);
        if (clash()) note.setPosition(x + w - 12, ry + 10);
      }
    }
    lines.push(parts);
  });

  if (!animate) return { height: h, done: Promise.resolve() };
  lines.forEach((parts) => parts.forEach((p) => (p as unknown as { setAlpha: (a: number) => void }).setAlpha(0)));
  const done = new Promise<void>((resolve) => {
    lines.forEach((parts, i) => {
      scene.time.delayedCall(300 + i * 320, () => {
        const isStamp = stamp && parts.includes(stamp);
        parts.forEach((p) => (p as unknown as { setAlpha: (a: number) => void }).setAlpha(1));
        if (isStamp && stamp) {
          stamp.setScale(1.8);
          scene.tweens.add({ targets: stamp, scale: 1, duration: 170, ease: 'Back.Out' });
          audio.play('stamp');
          scene.cameras.main.shake(120, 0.004);
        } else audio.play('scribble');
        if (i === lines.length - 1) scene.time.delayedCall(300, resolve);
      });
    });
  });
  return { height: h, done };
}
