import Phaser from 'phaser';
import { blurFor, moodFor } from '../config/balanceConfig';
import { blend, shuffle } from './blend';
import { gameStore } from './GameState';
import { audio } from './AudioSystem';
import { prefersReducedMotion } from './motion';
import { INK, labelStyle } from '../ui/theme';
import { effectChips } from '../ui/chips';
import { portraitKey } from '../data/characters';

export interface SpokenLine {
  speaker: string;
  text: string;
}

export interface SpokenChoice {
  id: string;
  label: string;
  preview: string;
  /** Replies to a person. When exhausted, kind and harsh blur together and swap places. */
  tone?: 'kind' | 'harsh';
}

const CHARS_PER_TICK = 1;
const TICK_MS = 22;
/** A choice that follows a line within this long shows that line again as its question. */
const RECAP_MS = 1500;
const MAX_CHOICES = 4;

/*
 * Layout, in game pixels. One panel serves every case: a line, a line with choices, choices on
 * their own, with or without a portrait. The panel is as tall as what it holds, never taller.
 *
 *   ┌─[Name]──────────────────────────────────────┐   name plate rides the top edge
 *   │ ┌────────┐  The line, wrapped to the column. │
 *   │ │portrait│  ┌─────────────────────────────┐  │
 *   │ │  80px  │  │ 1  First option              │  │   options sit in the text column, so
 *   │ └────────┘  └─────────────────────────────┘  │   they fill the space beside the portrait
 *   └──────────────────────────────────────────────┘
 */
const PANEL_X = 8;
const PANEL_W = 496;
const PANEL_BOTTOM = 6; // gap under the panel
const FRAME = 6; // outline + wood border, outside the cream
const INSET = 12; // panel edge to content
const PORTRAIT = 86; // 80px portrait (2x) in a 3px frame
const GAP = 8; // portrait to text column
const BODY_TOP = 15; // panel top to first line: clears the name plate
const LINE_GAP = 3;
const OPTION_GAP = 8; // line to first option
const ROW_GAP = 4; // between options
const ROW_PAD_X = 6;
const ROW_PAD_Y = 5;
const KEY_W = 12; // number hint
const ROW_TEXT_X = ROW_PAD_X + KEY_W + 7;
const CHIP_H = 12;
const MORE_LANE = 14; // room right of a line for the ▼ "more" mark

/** Body and option text share one cut; the name plate is the only larger type. */
const BODY_SIZE = 13; // Jersey 15
const NAME_SIZE = 16; // Jersey 20
const MUTED = '#6e472b';
const TEXT_SHADOW = '#ead7b4';

const COLORS = {
  outline: 0x2b1b10,
  wood: 0x8f5834,
  woodLight: 0xb8743a,
  cream: 0xfff6e5,
  stud: 0xd99b4e,
  plate: 0x7a4424,
  plateLight: 0xa0623a,
  row: 0xf8ebd2,
  rowEdge: 0xc9a77a,
  rowShade: 0xe3cba5,
  rowOn: 0xffd27a,
  rowOnEdge: 0x7a4424,
  rowOnShade: 0xe0a94e,
  key: 0x9c7149,
};

interface OptionRow {
  id: string;
  bg: Phaser.GameObjects.Graphics;
  key: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
}

export class DialogueController {
  mode: 'hidden' | 'text' | 'choice' = 'hidden';
  private root?: Phaser.GameObjects.Container;
  private wait: ((value: string) => void) | null = null;
  private openedAt = 0;
  private revealedAt = 0;
  private picked = false;
  private choiceIds: string[] = [];
  private rows: OptionRow[] = [];
  private selected = 0;
  private typer: Phaser.Time.TimerEvent | null = null;
  private body?: Phaser.GameObjects.Text;
  private fullText = '';
  private shown = 0;
  private afterTyped: Array<Phaser.GameObjects.GameObject> = [];
  private flicker: Phaser.Time.TimerEvent | null = null;
  /** The line on screen, remembered when it closes so a choice right after can ask it again. */
  private pending: SpokenLine | null = null;
  private last: { line: SpokenLine; at: number } | null = null;

  constructor(private scene: Phaser.Scene) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.forceClose());
    const keyboard = scene.input.keyboard;
    if (keyboard) {
      const onKey = (event: KeyboardEvent) => this.onKey(event);
      keyboard.on('keydown', onKey);
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => keyboard.off('keydown', onKey));
    }
  }

  get isOpen(): boolean {
    return this.mode !== 'hidden';
  }

  get typing(): boolean {
    return this.typer !== null;
  }

  say(line: SpokenLine): Promise<void> {
    this.show(line, null);
    return new Promise((resolve) => {
      this.wait = () => resolve();
    });
  }

  /**
   * Asks the player to pick. `line` is the question; leave its text empty to ask right after
   * someone has spoken, and their line stays on screen as the question.
   */
  choose(line: SpokenLine, choices: SpokenChoice[]): Promise<string> {
    this.show(line, choices);
    return new Promise((resolve) => {
      this.wait = resolve;
    });
  }

  advance(): void {
    if (this.mode !== 'text' || this.scene.time.now - this.openedAt < 160) return;
    if (this.typing) {
      this.completeTyping();
      return;
    }
    audio.play('ui');
    this.finish('');
  }

  pick(id: string): void {
    if (this.mode !== 'choice' || this.picked) return;
    // The options appear once the question has finished typing; a press before that only finishes it.
    if (this.typing) {
      this.completeTyping();
      return;
    }
    if (this.scene.time.now - this.revealedAt < 150) return;
    this.picked = true;
    audio.play('ui');
    this.finish(id);
  }

  handleDigit(index: number): void {
    const id = this.choiceIds[index];
    if (id) this.pick(id);
  }

  /** Arrows move the highlight, Enter/Space/E take it, 1–4 pick directly. */
  private onKey(event: KeyboardEvent): void {
    if (this.mode !== 'choice' || this.picked || event.repeat) return;
    const code = event.code;
    if (code === 'ArrowUp' || code === 'KeyW') this.moveSelection(-1);
    else if (code === 'ArrowDown' || code === 'KeyS') this.moveSelection(1);
    else if (code === 'Enter' || code === 'Space' || code === 'KeyE' || code === 'NumpadEnter') {
      if (this.typing) {
        this.completeTyping();
        return;
      }
      const id = this.choiceIds[this.selected];
      if (!id || this.scene.time.now - this.revealedAt < 150) return;
      // Settle on the next frame: the scene's own key handler sees this same press after us, and
      // with the box already closed it would read it as "interact".
      this.picked = true;
      this.scene.time.delayedCall(0, () => {
        if (this.mode !== 'choice') return;
        audio.play('ui');
        this.finish(id);
      });
    } else if (code === 'Digit4' || code === 'Numpad4') this.handleDigit(3); // 1–3 come from the scene
  }

  private moveSelection(step: number): void {
    if (!this.rows.length || this.typing) return;
    const n = this.rows.length;
    this.select(this.selected < 0 ? (step > 0 ? 0 : n - 1) : (this.selected + step + n) % n);
    audio.play('ui');
  }

  private select(index: number): void {
    this.selected = index;
    this.rows.forEach((row, i) => paintRow(row, i === index));
  }

  private show(line: SpokenLine, rawChoices: SpokenChoice[] | null): void {
    this.stopTyping();
    this.stopFlicker();
    this.root?.destroy();
    const scene = this.scene;
    // Replies to a person never sit in a fixed order, so the side gives nothing away. Exhausted
    // or low (wellbeing), their words also bleed into each other.
    const toned = Boolean(rawChoices?.some((c) => c.tone));
    const { energy, wellbeing } = gameStore.sim.resources;
    const blur = toned ? blurFor(energy, wellbeing) : 0;
    const shuffled = rawChoices && toned ? shuffle([...rawChoices]) : rawChoices;
    const choices = shuffled ? shuffled.slice(0, MAX_CHOICES) : null;
    this.picked = false;
    this.choiceIds = choices?.map((choice) => choice.id) ?? [];
    this.rows = [];
    // Nothing is highlighted until the player points or arrows at it, so mashing through the
    // lines before a choice can't take an option by accident.
    this.selected = -1;
    this.mode = choices ? 'choice' : 'text';
    this.openedAt = scene.time.now;
    this.afterTyped = [];

    // A choice with no question of its own asks the line that was just said.
    let shown = line;
    let recap = false;
    if (choices && !line.text && this.last && scene.time.now - this.last.at < RECAP_MS) {
      shown = this.last.line;
      recap = true;
    }
    this.last = null;

    const portrait = portraitFor(shown.speaker);
    const colX = PANEL_X + INSET + (portrait ? PORTRAIT + GAP : 0);
    const colW = PANEL_X + PANEL_W - INSET - colX;

    // Measure first, then build bottom-up from the screen edge.
    const body = shown.text
      ? scene.add.text(0, 0, '', labelStyle(BODY_SIZE, INK, choices ? colW : colW - MORE_LANE)).setLineSpacing(LINE_GAP).setShadow(1, 1, TEXT_SHADOW, 0, false, true)
      : null;
    this.fullText = body ? body.getWrappedText(shown.text).join('\n') : '';
    body?.setText(this.fullText);
    const bodyH = body ? Math.round(body.height) : 0;
    body?.setText('');

    const rowW = colW;
    const labelW = rowW - ROW_TEXT_X - ROW_PAD_X;
    const showChips = blur < 0.35; // too tired to read what it will cost
    const labels: Phaser.GameObjects.Text[] = [];
    const rowHeights: number[] = [];
    choices?.forEach((choice, index) => {
      const partner = choices[1 - index]?.label ?? '';
      const label = scene.add
        .text(0, 0, '', labelStyle(BODY_SIZE, INK, labelW))
        .setLineSpacing(LINE_GAP)
        .setShadow(1, 1, TEXT_SHADOW, 0, false, true);
      // Blurred labels change every flicker: reserve room for the longer of the two replies.
      label.setText(blur > 0 ? widest(choice.label, partner) : choice.label);
      const textH = Math.round(label.height);
      label.setText(blur > 0 ? blend(choice.label, partner, blur) : choice.label);
      labels.push(label);
      const chips = showChips && choice.preview ? CHIP_H + 3 : 0;
      rowHeights.push(ROW_PAD_Y + textH + chips + ROW_PAD_Y);
    });
    const rowsH = rowHeights.reduce((sum, h) => sum + h, 0) + Math.max(0, rowHeights.length - 1) * ROW_GAP;

    const textTop = shown.speaker ? BODY_TOP : INSET;
    const columnH = textTop + bodyH + (body && choices ? OPTION_GAP : 0) + rowsH + INSET;
    const height = Math.max(portrait ? INSET + PORTRAIT + INSET : 0, columnH, 40);
    const y = 384 - PANEL_BOTTOM - height;

    const graphics = scene.add.graphics();
    if (choices) {
      graphics.fillStyle(0x140c06, 0.3);
      graphics.fillRect(0, 48, 512, 336);
    }
    drawPanel(graphics, PANEL_X, y, PANEL_W, height);
    const parts: Phaser.GameObjects.GameObject[] = [graphics];

    // Clicks on the panel are the dialogue's: they must not reach the scene's tap-to-walk/interact
    // handler (which would see the box already closed and act on the same click).
    const catcher = scene.add
      .rectangle(PANEL_X + PANEL_W / 2, y + height / 2, PANEL_W, height, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: !choices });
    catcher.setData('ui', true);
    catcher.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      if (choices) {
        if (this.typing) this.completeTyping();
      } else this.advance();
    });
    parts.push(catcher);

    if (portrait) {
      const px = PANEL_X + INSET;
      const py = y + INSET;
      graphics.fillStyle(COLORS.outline, 1);
      graphics.fillRect(px, py, PORTRAIT, PORTRAIT);
      graphics.fillStyle(COLORS.woodLight, 1);
      graphics.fillRect(px + 1, py + 1, PORTRAIT - 2, PORTRAIT - 2);
      graphics.fillStyle(0x6b4226, 1);
      graphics.fillRect(px + 2, py + 2, PORTRAIT - 4, PORTRAIT - 4);
      parts.push(scene.add.image(px + 3, py + 3, portrait).setOrigin(0, 0).setScale(2));
    }

    if (shown.speaker) {
      // Name plate straddles the panel's top edge, over the text it belongs to.
      const name = scene.add.text(0, 0, shown.speaker, labelStyle(NAME_SIZE, '#fff3d6')).setShadow(0, 1, '#3b2313', 0, false, true);
      const plateW = Math.round(name.width) + 14;
      const plateH = 18;
      const plateX = colX;
      const plateY = y - 8;
      graphics.fillStyle(COLORS.outline, 1);
      graphics.fillRect(plateX - 1, plateY - 1, plateW + 2, plateH + 2);
      graphics.fillStyle(COLORS.plate, 1);
      graphics.fillRect(plateX, plateY, plateW, plateH);
      graphics.fillStyle(COLORS.plateLight, 1);
      graphics.fillRect(plateX, plateY, plateW, 1);
      name.setPosition(plateX + 7, plateY + 1);
      parts.push(name);
    }

    if (body) {
      body.setPosition(colX, y + textTop);
      parts.push(body);
      this.body = body;
    } else {
      this.body = undefined;
    }

    if (!choices) {
      const more = scene.add
        .text(PANEL_X + PANEL_W - INSET, y + height - INSET - 9, '▼', labelStyle(BODY_SIZE, '#a65a2a'))
        .setOrigin(1, 0)
        .setVisible(false);
      if (!prefersReducedMotion()) {
        scene.tweens.add({ targets: more, y: more.y + 2, duration: 380, yoyo: true, repeat: -1 });
      }
      parts.push(more);
      this.afterTyped.push(more);
    } else {
      let rowY = y + textTop + bodyH + (body ? OPTION_GAP : 0);
      choices.forEach((choice, index) => {
        const h = rowHeights[index];
        const rowGfx = scene.add.graphics();
        const key = scene.add.text(colX + ROW_PAD_X + KEY_W / 2, rowY + ROW_PAD_Y, String(index + 1), labelStyle(BODY_SIZE, MUTED)).setOrigin(0.5, 0);
        const row: OptionRow = { id: choice.id, bg: rowGfx, key, x: colX, y: rowY, w: rowW, h };
        const label = labels[index].setPosition(colX + ROW_TEXT_X, rowY + ROW_PAD_Y);
        const hit = scene.add.rectangle(colX + rowW / 2, rowY + h / 2, rowW, h, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
        hit.setData('ui', true);
        hit.on('pointerover', () => {
          if (!this.typing && this.selected !== index) this.select(index);
        });
        hit.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
          event.stopPropagation();
          this.pick(choice.id);
        });
        const group: Phaser.GameObjects.GameObject[] = [rowGfx, key, label];
        if (showChips && choice.preview) {
          group.push(...effectChips(scene, choice.preview, colX + ROW_TEXT_X, rowY + h - ROW_PAD_Y - CHIP_H));
        }
        parts.push(...group, hit);
        this.afterTyped.push(...group);
        group.forEach((obj) => (obj as Phaser.GameObjects.Text).setVisible(false));
        this.rows.push(row);
        rowY += h + ROW_GAP;
      });
      this.select(-1);
      if (blur > 0 && choices.length >= 2) {
        this.flicker = scene.time.addEvent({
          delay: prefersReducedMotion() ? 900 : Math.round(420 - blur * 220),
          loop: true,
          callback: () => {
            labels.forEach((label, i) => label.setText(blend(choices[i].label, choices[1 - i]?.label ?? '', blur)));
          },
        });
      }
    }
    this.root = scene.add.container(0, 0, parts).setDepth(240);
    if (recap) this.completeTyping(); // already read once; don't make them watch it type again
    else this.startTyping(blipPitch(shown.speaker));
    this.pending = choices ? null : shown;
  }

  private startTyping(pitch: number): void {
    if (prefersReducedMotion() || !this.body) {
      this.completeTyping();
      return;
    }
    this.shown = 0;
    this.typer = this.scene.time.addEvent({
      delay: TICK_MS,
      loop: true,
      callback: () => {
        if (!this.body) return;
        this.shown = Math.min(this.fullText.length, this.shown + CHARS_PER_TICK);
        this.body.setText(this.fullText.slice(0, this.shown));
        const ch = this.fullText[this.shown - 1];
        if (this.shown % 3 === 1 && ch && /[a-z0-9]/i.test(ch)) audio.blip(pitch);
        if (this.shown >= this.fullText.length) this.completeTyping();
      },
    });
  }

  private completeTyping(): void {
    const wasTyping = this.typing || this.afterTyped.some((obj) => !(obj as Phaser.GameObjects.Text).visible);
    this.stopTyping();
    this.body?.setText(this.fullText);
    this.afterTyped.forEach((obj) => (obj as Phaser.GameObjects.Text).setVisible(true));
    if (wasTyping) this.revealedAt = this.scene.time.now;
  }

  private stopTyping(): void {
    this.typer?.remove(false);
    this.typer = null;
  }

  private stopFlicker(): void {
    this.flicker?.remove(false);
    this.flicker = null;
  }

  private finish(value: string): void {
    const resolve = this.wait;
    this.wait = null;
    if (this.mode === 'text' && this.pending) this.last = { line: this.pending, at: this.scene.time.now };
    this.pending = null;
    this.stopTyping();
    this.stopFlicker();
    this.mode = 'hidden';
    this.choiceIds = [];
    this.rows = [];
    this.root?.destroy();
    this.root = undefined;
    this.body = undefined;
    resolve?.(value);
  }

  private forceClose(): void {
    this.wait = null;
    this.pending = null;
    this.last = null;
    this.stopTyping();
    this.stopFlicker();
    this.mode = 'hidden';
    this.choiceIds = [];
    this.rows = [];
    this.root?.destroy();
    this.root = undefined;
    this.body = undefined;
  }
}

/** The wood-framed cream panel, with its drop shadow and corner studs. */
function drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
  g.fillStyle(0x140b05, 0.45);
  g.fillRect(x + 3, y + 4, w, h);
  g.fillStyle(COLORS.outline, 1);
  g.fillRect(x, y, w, h);
  g.fillStyle(COLORS.wood, 1);
  g.fillRect(x + 2, y + 2, w - 4, h - 4);
  g.fillStyle(COLORS.woodLight, 1);
  g.fillRect(x + 2, y + 2, w - 4, 1);
  g.fillStyle(COLORS.cream, 1);
  g.fillRect(x + FRAME, y + FRAME, w - FRAME * 2, h - FRAME * 2);
  g.fillStyle(0xffffff, 0.65);
  g.fillRect(x + FRAME + 2, y + FRAME + 1, w - FRAME * 2 - 4, 2);
  g.fillStyle(COLORS.stud, 1);
  for (const [sx, sy] of [
    [x + 3, y + 3],
    [x + w - 6, y + 3],
    [x + 3, y + h - 6],
    [x + w - 6, y + h - 6],
  ]) {
    g.fillRect(sx, sy, 3, 3);
  }
}

/** One option: a quiet tile, or, when selected, a warm one with its number key lit. */
function paintRow(row: OptionRow, on: boolean): void {
  const g = row.bg;
  g.clear();
  g.fillStyle(on ? COLORS.rowOnEdge : COLORS.rowEdge, 1);
  g.fillRect(row.x, row.y, row.w, row.h);
  g.fillStyle(on ? COLORS.rowOn : COLORS.row, 1);
  g.fillRect(row.x + 1, row.y + 1, row.w - 2, row.h - 2);
  // A 1px lip along the bottom so a tile reads as something to press.
  g.fillStyle(on ? COLORS.rowOnShade : COLORS.rowShade, 1);
  g.fillRect(row.x + 1, row.y + row.h - 2, row.w - 2, 1);
  // Number key, sitting on the first line of text.
  const kx = row.x + ROW_PAD_X;
  const ky = row.y + ROW_PAD_Y - 1;
  if (on) {
    g.fillStyle(COLORS.plate, 1);
    g.fillRect(kx, ky, KEY_W, 13);
  } else {
    g.fillStyle(COLORS.key, 1);
    g.fillRect(kx, ky, KEY_W, 13);
    g.fillStyle(COLORS.row, 1);
    g.fillRect(kx + 1, ky + 1, KEY_W - 2, 11);
  }
  row.key.setColor(on ? '#fff3d6' : MUTED);
}

/** For sizing a blurred reply: each word at the longer of the two replies' words in that place. */
function widest(own: string, other: string): string {
  const a = own.split(' ');
  const b = other.split(' ');
  return a.map((word, i) => (b[Math.min(i, b.length - 1)] ?? '').length > word.length ? b[Math.min(i, b.length - 1)] : word).join(' ');
}

function blipPitch(speaker: string): number {
  const mood = moodFor(gameStore.sim.resources.energy);
  switch (speaker) {
    case 'You':
      return mood === 'ok' ? 470 : mood === 'tired' ? 400 : 330;
    case 'Professor':
      return 230;
    case 'Friend':
      return 600;
    case 'Coworker':
    case 'Barista':
    case 'Supervisor':
    case 'Desk Manager':
      return 380;
    case 'Classmate':
    case 'Student':
      return 520;
    default:
      return 0;
  }
}

function portraitFor(speaker: string): string | null {
  if (speaker === 'You') return portraitKey(moodFor(gameStore.sim.resources.energy));
  if (speaker === 'Professor') return 'portrait-professor';
  if (speaker === 'Friend' || speaker === 'Maya') return 'portrait-friend';
  if (speaker === 'Coworker' || speaker === 'Barista') return 'portrait-coworker';
  if (speaker === 'Classmate' || speaker === 'Student' || speaker === 'Supervisor' || speaker === 'Desk Manager')
    return 'portrait-student';
  if (speaker === 'Phone') return 'portrait-phone';
  return null;
}
