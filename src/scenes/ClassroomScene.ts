import { STRAIN } from '../config/balanceConfig';
import { SCENE } from '../config/gameConfig';
import { mayaLine, V3 } from '../data/dialogue';
import { audio } from '../systems/AudioSystem';
import { clock } from '../systems/clock';
import { gameStore, resumeTarget } from '../systems/GameState';
import { BasePlayScene } from './BasePlayScene';

const LATE_INTRO = "For those of you who just got here: a box is x, level means equal. That was the example. It's gone now.";

/** Math 141. Class on both days, and the next-morning quiz. */
export class ClassroomScene extends BasePlayScene {
  readonly roomId = 'classroom' as const;
  readonly backgroundKey = 'bg-class';

  constructor() {
    super(SCENE.classroom);
  }

  protected async onReady(): Promise<void> {
    const { step, day } = gameStore.meta;
    if (step === 'quiz') return this.quiz();
    if (step !== 'class') {
      this.go(resumeTarget(gameStore.meta) ?? SCENE.title);
      return;
    }
    return day === 1 ? this.day1() : this.day2();
  }

  /** On time: Maya saved you a seat (a moment). Day 2 is the same Monday again, so she meets you for the first time again. Late: someone else took it, and the example is gone. */
  private async arrive(): Promise<boolean> {
    const late = gameStore.run.late;
    if (!late) gameStore.setTime('10:00 AM');
    gameStore.clearNext();
    gameStore.setObjective(late ? 'Find a seat. Quietly.' : 'Maya is waving you over.');
    this.locationCard();
    audio.play('bell');
    if (late) {
      await this.say({ speaker: '', text: V3.lateClass });
      if (!this.alive) return false;
      await this.say({ speaker: '', text: V3.mayaMissed });
      return this.alive;
    }
    await this.waitFor(['classmate']);
    if (!this.alive) return false;
    await this.say({ speaker: 'Maya', text: mayaLine('mayaSeat', gameStore.sim.resources.wellbeing) });
    if (!this.alive) return false;
    const kind = gameStore.onDay2 || (await this.reply('seat', '', V3.seatKind, V3.seatHarsh, V3.seatHurt));
    if (!this.alive) return false;
    if (kind) await this.bond('seat');
    if (!this.alive) return false;
    gameStore.setObjective('Talk to your professor.');
    await this.waitFor(['professor']);
    return this.alive;
  }

  private async day1(): Promise<void> {
    if (!(await this.arrive())) return;
    // Late: the intro and the worked example already happened. You get the tail end.
    const late = gameStore.run.late;
    await this.say({ speaker: 'Professor', text: late ? LATE_INTRO : V3.levelIntro });
    if (!this.alive) return;
    // Taking notes on four hours of sleep: the focus itself costs, slip-ups cost more.
    gameStore.setObjective('Take notes. Catch the ideas.');
    await this.playMinigame('lecture');
    if (!this.alive) return;
    const focus = gameStore.strain(STRAIN.lecture);
    if (focus) await this.say({ speaker: '', text: `Paying attention on four hours of sleep: −${focus} energy.` });
    if (!this.alive) return;
    await this.playMinigame('lesson-level');
    if (!this.alive) return;
    gameStore.setTime('11:45 AM');
    await this.say({ speaker: 'Professor', text: V3.announce });
    if (!this.alive) return;
    this.toast('ELMS: 6 due tonight, 11:59 PM');
    this.emote('player', 'sweat');
    await this.say({ speaker: 'Maya', text: mayaLine('mayaLunch', gameStore.sim.resources.wellbeing) });
    if (!this.alive) return;
    await this.say({ speaker: 'You', text: V3.squeeze });
    if (!this.alive) return;
    gameStore.setTime('12:00 PM');
    gameStore.setStep('lunch');
    this.go(SCENE.cafe);
  }

  private async day2(): Promise<void> {
    if (!(await this.arrive())) return;
    await this.say({ speaker: 'Professor', text: V3.tableIntro });
    if (!this.alive) return;
    this.pose = 'study';
    gameStore.setObjective('Work it out at the table.');
    await this.playMinigame('roundtable');
    if (!this.alive) return;
    // The Xs that came off at the table are off in the room too.
    this.markFaces();
    await this.playMinigame('practice');
    this.pose = 'none';
    if (!this.alive) return;
    // Talking takes time. Every wrong answer the table locked in, and every problem
    // the professor had to rescue, came out of lunch.
    const t = gameStore.run.table;
    const over = Math.min(45, 15 + 5 * (t?.reds ?? 0) + 5 * (t?.bailed ?? 0));
    gameStore.setTime(clock(12 * 60 + over));
    await this.say({ speaker: 'Professor', text: V3.nothingDue });
    if (!this.alive) return;
    await this.say({ speaker: '', text: `Class ran ${over} minutes long. That came out of lunch.` });
    if (!this.alive) return;
    await this.say({ speaker: 'Maya', text: V3.mayaLunchDay2 });
    if (!this.alive) return;
    gameStore.setStep('lunch');
    this.go(SCENE.cafe);
  }

  private async quiz(): Promise<void> {
    const day = gameStore.meta.day;
    gameStore.setTime('Tue 10:00 AM');
    gameStore.clearNext();
    gameStore.setObjective('Quiz. No AI.');
    this.locationCard();
    audio.play('bell');
    if (gameStore.sim.resources.energy <= 30) this.emote('player', 'sweat');
    await this.say({ speaker: 'Professor', text: V3.quizIntro });
    if (!this.alive) return;
    await this.playMinigame(day === 1 ? 'quiz-level' : 'quiz-both');
    if (!this.alive) return;
    await this.say({ speaker: 'Professor', text: V3.quizOut });
    if (!this.alive) return;
    gameStore.finishDay();
    this.go(SCENE.ending);
  }
}
