import Phaser from 'phaser';
import { ICON_PAD } from '../art/minigameArt';
import { SURVEY } from '../config/balanceConfig';
import { SCENE } from '../config/gameConfig';
import { activeStudent, portraitKey } from '../data/characters';
import { JOB_ORDER, JOBS, surveyLine, type JobId } from '../data/jobs';
import { audio } from '../systems/AudioSystem';
import { gameStore } from '../systems/GameState';
import { prefersReducedMotion } from '../systems/motion';
import { panel, plankButton } from '../ui/buttons';
import { labelStyle } from '../ui/theme';

const ROW_X = 230;
const ROW_W = 258;
const ROW_Y = 78;
const ROW_H = 32;

/** Scales an icon so its art (outline included, clear margin excluded) spans `size` pixels. */
function fit(image: Phaser.GameObjects.Image, size: number): void {
  const margin = 2 * (ICON_PAD - 1);
  image.setScale(size / (Math.max(image.width, image.height) - margin));
}

/** Who you are before Monday starts: one student, her job, her hours, and why that matters. */
export class IntroScene extends Phaser.Scene {
  private selected: JobId = 'cafe';
  private rows!: Phaser.GameObjects.Graphics;
  private jobTitle!: Phaser.GameObjects.Text;
  private jobPlace!: Phaser.GameObjects.Text;
  private jobBlurb!: Phaser.GameObjects.Text;
  private jobIcon!: Phaser.GameObjects.Image;
  private leaving = false;

  constructor() {
    super(SCENE.intro);
  }

  create(): void {
    this.leaving = false;
    this.selected = 'cafe';
    this.cameras.main.fadeIn(prefersReducedMotion() ? 60 : 400, 36, 24, 16);
    this.add.image(0, 0, 'title-bg').setOrigin(0);
    this.add.rectangle(256, 192, 512, 384, 0x1a1008, 0.6);

    this.add.text(256, 20, `Meet ${activeStudent().name}`, labelStyle(20, '#fff3d6')).setOrigin(0.5).setStroke('#4a2a14', 6);

    this.buildStudentCard();
    this.buildJobList();
    this.buildWhy();

    const start = plankButton(this, 256, 358, 200, 'Start Monday', () => this.start(), 20);
    start.setFocus(true);
    const back = this.add
      .text(12, 12, '◂ Back', labelStyle(10, '#ffd97d'))
      .setPadding(6, 2, 6, 2)
      .setBackgroundColor('#3b2414')
      .setInteractive({ useHandCursor: true });
    back.on('pointerdown', () => this.leave(SCENE.pick));

    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      // Auto-repeat from the title's Space/Enter would start Monday before a job is picked.
      if (this.leaving || event.repeat) return;
      const i = JOB_ORDER.indexOf(this.selected);
      if (['ArrowUp', 'KeyW'].includes(event.code)) this.pick(JOB_ORDER[(i + JOB_ORDER.length - 1) % JOB_ORDER.length]);
      else if (['ArrowDown', 'KeyS'].includes(event.code)) this.pick(JOB_ORDER[(i + 1) % JOB_ORDER.length]);
      else if (/^(Digit|Numpad)[1-5]$/.test(event.code)) this.pick(JOB_ORDER[Number(event.code.slice(-1)) - 1]);
      else if (['Enter', 'Space', 'KeyE'].includes(event.code)) {
        audio.unlock();
        start.press();
      } else if (event.code === 'Escape') this.leave(SCENE.pick);
    });
    this.pick('cafe', true);
  }

  private buildStudentCard(): void {
    panel(this, 18, 44, 200, 196, 5);
    const student = activeStudent();
    this.add.image(30, 56, portraitKey('ok')).setOrigin(0).setScale(2).setDepth(6);
    this.add.text(122, 60, student.name, labelStyle(20, '#7a4424')).setDepth(6);
    this.add.text(122, 88, `${student.year}\n${student.course}`, labelStyle(10, '#6e472b', 92)).setDepth(6).setLineSpacing(2);
    // Same work the professor assigns and ELMS counts down: six practice problems, due 11:59 PM.
    this.add.text(122, 118, '6 problems due\ntonight, 11:59', labelStyle(11, '#a3402f', 110)).setDepth(6).setLineSpacing(1);

    this.jobIcon = this.add.image(40, 162, 'mg-latte').setScale(2).setDepth(6);
    this.jobTitle = this.add.text(58, 150, '', labelStyle(13, '#2b1b10', 150)).setDepth(6);
    this.jobPlace = this.add.text(58, 168, '', labelStyle(10, '#6e472b', 150)).setDepth(6);
    this.add.image(38, 208, 'icon-clock').setDepth(6);
    this.add
      .text(52, 200, `${SURVEY.workHoursPerWeek} hrs/week\nShift today: 2–9 PM`, labelStyle(11, '#2b1b10', 160))
      .setDepth(6)
      .setLineSpacing(2);
  }

  private buildJobList(): void {
    panel(this, 224, 44, 270, 196, 5);
    this.add.text(236, 52, 'Pick her job', labelStyle(13, '#7a4424')).setDepth(6);
    this.rows = this.add.graphics().setDepth(6);
    JOB_ORDER.forEach((id, i) => {
      const job = JOBS[id];
      const y = ROW_Y + i * ROW_H;
      fit(this.add.image(ROW_X + 16, y + ROW_H / 2, job.icon).setDepth(7), 24);
      this.add.text(ROW_X + 34, y + 3, job.kind, labelStyle(12, '#2b1b10')).setDepth(7);
      this.add.text(ROW_X + 34, y + 17, job.title, labelStyle(10, '#6e472b', ROW_W - 44)).setDepth(7);
      const hit = this.add.rectangle(ROW_X + ROW_W / 2, y + ROW_H / 2, ROW_W, ROW_H - 2, 0xffffff, 0.001).setDepth(8);
      hit.setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => {
        audio.unlock();
        this.pick(id);
      });
    });
  }

  private buildWhy(): void {
    panel(this, 18, 250, 476, 86, 5);
    this.add.text(30, 257, 'Why it matters', labelStyle(12, '#7a4424')).setDepth(6);
    this.jobBlurb = this.add.text(30, 275, '', labelStyle(11, '#2b1b10', 452)).setDepth(6);
    this.add.text(30, 305, surveyLine(), labelStyle(10, '#6e472b', 452)).setDepth(6);
    if (!SURVEY.final) {
      this.add
        .text(482, 258, 'PLACEHOLDER NUMBERS', labelStyle(8, '#fff8eb'))
        .setOrigin(1, 0)
        .setBackgroundColor('#d94b43')
        .setPadding(4, 1, 4, 1)
        .setDepth(7);
    }
  }

  private pick(id: JobId, silent = false): void {
    if (!silent && id !== this.selected) audio.play('step');
    this.selected = id;
    const job = JOBS[id];
    const i = JOB_ORDER.indexOf(id);
    this.rows.clear();
    JOB_ORDER.forEach((_, r) => {
      const y = ROW_Y + r * ROW_H;
      if (r === i) {
        this.rows.fillStyle(0x2b1b10, 1);
        this.rows.fillRect(ROW_X - 2, y - 1, ROW_W + 4, ROW_H);
        this.rows.fillStyle(0xffe7ab, 1);
        this.rows.fillRect(ROW_X, y + 1, ROW_W, ROW_H - 4);
      } else if (r % 2 === 0) {
        this.rows.fillStyle(0xf3e3c6, 1);
        this.rows.fillRect(ROW_X, y + 1, ROW_W, ROW_H - 4);
      }
    });
    this.jobIcon.setTexture(job.icon);
    fit(this.jobIcon, 30);
    this.jobTitle.setText(job.title);
    this.jobPlace.setText(`at ${job.place}`);
    this.jobBlurb.setText(
      `${job.blurb} Every shift hour is time away from homework, sleep, and friends.`,
    );
    if (!silent && !prefersReducedMotion()) {
      this.jobIcon.setScale(this.jobIcon.scale * 1.3);
      this.tweens.add({ targets: this.jobIcon, scale: this.jobIcon.scale / 1.3, duration: 180, ease: 'Back.Out' });
    }
  }

  private start(): void {
    if (this.leaving) return;
    audio.unlock();
    gameStore.begin(this.selected);
    this.leave(SCENE.prologue);
  }

  private leave(target: string): void {
    if (this.leaving) return;
    this.leaving = true;
    audio.play('ui');
    const camera = this.cameras.main;
    camera.fadeOut(prefersReducedMotion() ? 80 : 420, 36, 24, 16);
    camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(target));
  }
}
