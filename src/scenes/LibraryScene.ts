import { SCENE } from '../config/gameConfig';
import { audio } from '../systems/AudioSystem';
import { mayaLine, V3 } from '../data/dialogue';
import { clock, DESK, parseClock } from '../systems/clock';
import { gameStore, resumeTarget } from '../systems/GameState';
import { BasePlayScene } from './BasePlayScene';
import { restFor } from './CafeScene';
import { playCloseup } from '../ui/closeup';

/** Day 1, 10:00 PM: whatever is left is due at 11:59, there's an AI button, and Maya texts. */
export class LibraryScene extends BasePlayScene {
  readonly roomId = 'library' as const;
  readonly backgroundKey = 'bg-library';

  constructor() {
    super(SCENE.library);
  }

  protected async onReady(): Promise<void> {
    if (gameStore.meta.step !== 'desk') {
      this.go(resumeTarget(gameStore.meta) ?? SCENE.title);
      return;
    }
    // A reload here keeps the clock where it was; only an early arrival is moved up to 10 PM.
    if (this.minutesNow < DESK.start) gameStore.setTime(clock(DESK.start));
    gameStore.setNext('Due', DESK.deadline + 1);
    // Every problem has a mark once the night's homework is closed out (missing ones included).
    const left = 6 - gameStore.run.work.length;
    const done = gameStore.run.work.filter((m) => m !== 'missing').length;
    gameStore.setObjective(left ? 'Sit at the desk.' : done === 6 ? 'All six are in. Go to bed?' : 'Submissions closed. Go to bed.');
    this.locationCard();
    this.time.delayedCall(900, () => this.toast(left ? `Due 11:59 PM: ${left} problem${left === 1 ? '' : 's'}` : `Submitted ${done}/6`, left ? 'due' : 'done'));
    // Reloaded after the homework closed: straight to bed, nothing replays.
    if (!left && gameStore.run.maya) return this.toBed();
    // The clock runs while you stand around: every minute here is a minute the homework doesn't get.
    const sat = await this.roam(['desk'], DESK.deadline + 1, 'Due');
    if (!this.alive) return;
    if (sat === null) return this.toBed();
    // Maya texts the moment you sit down, homework or not. Calling costs the half hour you don't have.
    // Once per night: a reload after you answered doesn't ask (or charge) again.
    if (!gameStore.run.maya) await this.mayaText(left);
    if (!this.alive) return;
    if (left) {
      await this.say({ speaker: '', text: V3.desk });
      if (!this.alive) return;
      this.pose = 'study';
      await this.playMinigame('homework');
      this.pose = 'none';
    }
    if (!this.alive) return;
    await this.toBed();
  }

  /** Maya's text, and whether you call. */
  private async mayaText(left: number): Promise<void> {
    audio.play('notify');
    await this.say({ speaker: 'Maya', text: mayaLine('mayaText', gameStore.sim.resources.wellbeing) });
    if (!this.alive) return;
    const call = await this.reply('call', left ? `${left} problem${left === 1 ? '' : 's'} left. Your phone is still buzzing. A call is half an hour.` : 'Your homework is done. A call is half an hour.', V3.callKind, V3.callHarsh, V3.callHurt);
    if (!this.alive) return;
    gameStore.setMaya(call ? 'called' : 'later');
    if (call) {
      this.spend(30);
      await this.say({ speaker: 'Maya', text: mayaLine('callTalk', gameStore.sim.resources.wellbeing) });
      if (!this.alive) return;
      await this.bond('call');
    }
  }

  /** Lights out, then Tuesday. Also where 11:59 lands you if you never sat down. */
  private async toBed(): Promise<void> {
    gameStore.clearNext();
    await this.playMinigame('sleep');
    if (!this.alive) return;
    const bedtime = clock((parseClock(gameStore.sim.time) ?? 23 * 60) + 20);
    restFor(bedtime);
    // Lying down at last: the close-up of what Monday did to her, before the night skips ahead.
    // Scripted, so the Space that moves its captions isn't read by the room underneath.
    this.scripted = true;
    await playCloseup(this, 'sick', ['Monday took everything I had.', 'My head is pounding. My throat is raw. And my alarm goes off again at 8.']);
    this.scripted = false;
    if (!this.alive) return;
    await this.skippable(1500, `${V3.lightsOut} · ${bedtime}   →   Tuesday morning`);
    if (!this.alive) return;
    gameStore.setStep('quiz');
    this.go(SCENE.classroom);
  }
}
