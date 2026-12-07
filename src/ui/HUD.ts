import Phaser from 'phaser';
import { moodFor, stressOf, stressWord, SURVEY, wellbeingWord } from '../config/balanceConfig';
import { activeStudent } from '../data/characters';
import { jobOf } from '../data/jobs';
import { audio } from '../systems/AudioSystem';
import { GOALS, friendNames, gameStore, goalsOf } from '../systems/GameState';
import { parseClock } from '../systems/clock';
import { hitButton, panel } from './buttons';
import { CREAM, INK, labelStyle, toggleFullscreen } from './theme';

export class HUD {
  journalOpen = false;
  caption: string | null = null;
  private timeOverride: string | null = null;
  private bg: Phaser.GameObjects.Graphics;
  private day: Phaser.GameObjects.Text;
  private objective: Phaser.GameObjects.Text;
  private clock: Phaser.GameObjects.Text;
  private badge: Phaser.GameObjects.Text;
  private chips: Phaser.GameObjects.Text[] = [];
  private countdown: Phaser.GameObjects.Text;
  private soundIcon: Phaser.GameObjects.Image;
  private journalParts: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: Phaser.Scene,
    private onRestart: () => void,
  ) {
    // No meters: the only score in this game is the quiz you take yourself.
    this.bg = scene.add.graphics().setDepth(200).setScrollFactor(0);
    this.day = scene.add.text(10, 4, '', labelStyle(12, '#ffd97d')).setDepth(202).setScrollFactor(0);
    this.clock = scene.add.text(340, 4, '', labelStyle(14, CREAM)).setOrigin(1, 0).setDepth(202).setScrollFactor(0);
    this.objective = scene.add.text(10, 28, '', labelStyle(10, '#fff5d6', 250)).setDepth(202).setScrollFactor(0);
    // The three goals of the day: submit all six, ace the quiz, make a friend.
    for (let i = 0; i < 3; i += 1) {
      this.chips.push(
        scene.add
          .text(108 + i * 54, 6, '', labelStyle(9, '#2b1b10'))
          .setDepth(202)
          .setScrollFactor(0)
          .setPadding(3, 1, 3, 1),
      );
    }
    // Time is the resource: the next deadline, always counting down.
    this.countdown = scene.add.text(338, 28, '', labelStyle(10, CREAM)).setOrigin(1, 0).setDepth(203).setScrollFactor(0).setPadding(4, 1, 4, 1);

    // Journal button with due badge
    this.iconButton(424, 5, 'icon-book', () => this.toggleJournal());
    this.badge = scene.add
      .text(437, 1, '', labelStyle(9, '#fff8eb'))
      .setDepth(204)
      .setScrollFactor(0)
      .setBackgroundColor('#c84339')
      .setPadding(2, 0, 2, 0);

    this.soundIcon = this.iconButton(452, 5, audio.muted ? 'icon-off' : 'icon-on', () => {
      audio.toggleMute();
      this.soundIcon.setTexture(audio.muted ? 'icon-off' : 'icon-on');
      audio.play('ui');
    });
    this.iconButton(476, 5, 'icon-full', () => {
      audio.unlock();
      toggleFullscreen();
    });
    const restart = scene.add.text(448, 27, 'Restart', labelStyle(10, '#2b1b10')).setDepth(203).setScrollFactor(0);
    restart.setBackgroundColor('#f7e2bf');
    restart.setPadding(4, 2, 4, 2);
    restart.setInteractive({ useHandCursor: true });
    restart.setData('ui', true);
    restart.on('pointerdown', () => this.onRestart());
    this.redraw();
  }

  setSnapshot(_resources: unknown, time: string, caption: string): void {
    this.timeOverride = time;
    this.caption = caption;
  }

  update(): void {
    const { day, step } = gameStore.meta;
    const morning = step === 'quiz' || step === 'slip';
    this.day.setText(`DAY ${day} · ${morning ? 'TUE' : 'MON'}`);
    this.clock.setText(this.timeOverride ?? gameStore.sim.time);
    const line = this.caption ?? (gameStore.meta.objective ? `▸ ${gameStore.meta.objective}` : '');
    this.objective.setText(line);
    this.updateGoals();
    this.updateCountdown();
    const due = dueTonight();
    this.badge.setVisible(due > 0 && !this.timeOverride);
    this.badge.setText(String(due));
  }

  private updateGoals(): void {
    const g = goalsOf(gameStore.run, gameStore.onDay2 ? 2 : 1);
    const rows: Array<[string, boolean]> = [
      [`HW ${g.homework.done}/${GOALS.homework}`, g.homework.ok],
      [g.quiz.score === null ? 'QUIZ' : `QUIZ ${g.quiz.score}/${GOALS.quiz}`, g.quiz.ok],
      [gameStore.onDay2 ? `FRIENDS ${g.friend.bonds}` : `MAYA ${Math.min(g.friend.bonds, GOALS.bonds)}/${GOALS.bonds}`, g.friend.ok],
    ];
    rows.forEach(([text, ok], i) => {
      this.chips[i].setText(text).setBackgroundColor(ok ? '#8fd18a' : '#f3e7cf');
    });
  }

  private updateCountdown(): void {
    const next = gameStore.meta.next;
    const now = parseClock(this.timeOverride ?? gameStore.sim.time);
    if (!next || now === null || next.at - now <= 0) {
      this.countdown.setVisible(false);
      return;
    }
    const left = next.at - now;
    const h = Math.floor(left / 60);
    const m = String(left % 60).padStart(2, '0');
    const urgent = left <= 10;
    this.countdown
      .setVisible(true)
      .setText(`${next.label} in ${h}:${m}`)
      .setColor(urgent ? '#fff8eb' : left <= 30 ? '#2b1b10' : CREAM)
      .setBackgroundColor(urgent ? '#c84339' : left <= 30 ? '#ffd97d' : '#3b2516')
      .setAlpha(urgent && Math.floor(this.scene.time.now / 300) % 2 ? 0.55 : 1);
  }

  closeJournal(): void {
    this.journalOpen = false;
    this.journalParts.forEach((part) => part.destroy());
    this.journalParts = [];
  }

  private toggleJournal(): void {
    audio.play('ui');
    if (this.journalOpen) this.closeJournal();
    else this.openJournal();
  }

  private openJournal(): void {
    this.journalOpen = true;
    const { resources, time } = gameStore.sim;
    const job = jobOf(gameStore.sim.job);
    const run = gameStore.run;
    const ai = run.work.filter((m) => m === 'ai').length;
    const done = run.work.filter((m) => m !== 'missing').length;
    const rows: Array<[string, string]> = [
      ['Time', `${time}  ·  ${moodLabel(resources.energy)}${gameStore.straining ? `, energy ${resources.energy}` : ''}`],
      ['Stress', `${stressOf(resources.energy, resources.wellbeing)}%  ·  ${capital(stressWord(stressOf(resources.energy, resources.wellbeing)))}`],
      ['Due 11:59 PM', gameStore.onDay2 ? 'Nothing' : `${dueTonight()} problems`],
      ['Submitted', ai ? `${done}/6 (${ai} by AI)` : `${done}/6`],
      ['Quiz', gameStore.meta.step === 'slip' ? `${run.quiz.filter(Boolean).length}/4` : 'Tuesday, 10 AM. Goal: 4/4'],
      ['Spirits', `${capital(wellbeingWord(resources.wellbeing))}${gameStore.straining ? `, wellbeing ${resources.wellbeing}` : ''}`],
      gameStore.onDay2
        ? ['Friends', friendNames(run) || 'Not yet. Everyone still has their X.']
        : ['Maya', run.bonds.length >= GOALS.bonds ? 'Friends' : `${run.bonds.length}/${GOALS.bonds} moments together`],
      ['Job', `${job.title}, ${SURVEY.workHoursPerWeek} hrs/week`],
    ];
    const dim = this.scene.add.rectangle(256, 192, 512, 384, 0x1a1008, 0.52).setInteractive().setData('ui', true).setDepth(320);
    dim.on('pointerdown', () => this.closeJournal());
    const board = panel(this.scene, 96, 70, 320, 236, 321);
    const title = this.scene.add.text(256, 82, `${activeStudent().name}'s Journal`, labelStyle(16, '#7a4424')).setOrigin(0.5, 0).setDepth(322);
    const parts: Phaser.GameObjects.GameObject[] = [dim, board, title];
    rows.forEach(([label, value], i) => {
      const y = 108 + i * 18;
      parts.push(this.scene.add.text(116, y, label, labelStyle(11, '#8f5834')).setDepth(322));
      parts.push(this.scene.add.text(206, y, value, labelStyle(12, INK, 196)).setDepth(322));
    });
    parts.push(hitButton(this.scene, 186, 262, 140, 32, 'Close', '', () => this.closeJournal(), 322));
    this.journalParts = parts;
  }

  private iconButton(x: number, y: number, key: string, onClick: () => void): Phaser.GameObjects.Image {
    const icon = this.scene.add.image(x, y, key).setOrigin(0, 0).setDepth(203).setScrollFactor(0).setInteractive({ useHandCursor: true });
    icon.setData('ui', true);
    icon.on('pointerdown', onClick);
    return icon;
  }

  private redraw(): void {
    this.bg.clear();
    this.bg.fillStyle(0x28190e, 1);
    this.bg.fillRect(0, 0, 512, 46);
    this.bg.fillStyle(0x3b2516, 1);
    this.bg.fillRect(4, 26, 340, 17);
    this.bg.fillStyle(0xc89252, 1);
    this.bg.fillRect(0, 45, 512, 2);
    this.bg.fillStyle(0x140b05, 1);
    this.bg.fillRect(0, 47, 512, 1);
  }
}

/** Day 1 problems still owed tonight. */
function dueTonight(): number {
  const { day, step } = gameStore.meta;
  if (day !== 1 || (step !== 'lunch' && step !== 'shift' && step !== 'desk')) return 0;
  return Math.max(0, 6 - gameStore.run.work.length);
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

export function moodLabel(energy: number): string {
  const mood = moodFor(energy);
  if (mood === 'ok') return 'Steady';
  if (mood === 'tired') return 'Tired';
  return 'Very tired';
}
