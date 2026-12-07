import { ACTIONS } from '../config/balanceConfig';
import { SCENE } from '../config/gameConfig';
import { sleepKey } from '../data/characters';
import { V3 } from '../data/dialogue';
import { Kit } from '../minigames/kit';
import { clock } from '../systems/clock';
import { gameStore, resumeTarget } from '../systems/GameState';
import { BasePlayScene } from './BasePlayScene';
import { playCloseup } from '../ui/closeup';

const CLASS_AT = 10 * 60;
const WALK = 20;

/**
 * 8:00 AM. The first thing the day takes is time. Snooze, eat, review, or go:
 * the clock runs while you stand around, and class starts at 10:00 either way.
 */
export class DormScene extends BasePlayScene {
  readonly roomId = 'dorm' as const;
  readonly backgroundKey = 'bg-dorm';

  constructor() {
    super(SCENE.dorm);
  }

  protected async onReady(): Promise<void> {
    if (gameStore.meta.step !== 'morning') {
      this.go(resumeTarget(gameStore.meta) ?? SCENE.title);
      return;
    }
    gameStore.setTime('8:00 AM');
    gameStore.setObjective('Wake up.');
    gameStore.setNext('Leave', CLASS_AT - WALK);
    this.asleep = true;
    this.player.setVisible(false);
    const sleeper = this.add.sprite(84, 214, sleepKey(), 0).setOrigin(0.5, 1).setScale(1.35).setDepth(40);
    if (this.anims.exists(sleepKey())) sleeper.play(sleepKey());
    // The sleep frame's art starts 3px below its top edge and her head is left of centre: the arrow
    // points at her face, the glow sits on the floor at the foot of the bed (on the quilt it washes out).
    const top = sleeper.getTopCenter().y + 3 * sleeper.scaleY;
    this.wakeMarkerAt = { marker: { x: sleeper.x - 16, y: Math.round(top) - 1 }, glow: { x: sleeper.x, y: 240 } };
    this.locationCard();
    await this.waitFor(['alarm']);
    if (!this.alive) return;
    await this.playMinigame('alarm');
    if (!this.alive) return;
    // A clumsy wake-up is a snooze: it costs real minutes.
    const snooze = Kit.lastRank === 3 ? 0 : Kit.lastRank === 2 ? 9 : 18;
    if (snooze) {
      this.spend(snooze);
      await this.say({ speaker: '', text: `${V3.alarmLate} ${clock(this.minutesNow)}.` });
    }
    if (!this.alive) return;
    // Scripted while the close-up is up, so the Space/Enter that moves its captions
    // isn't also read by the room (interacting with whatever is near, under the overlay).
    this.scripted = true;
    await this.wakeCloseup();
    this.scripted = false;
    if (!this.alive) return;
    gameStore.setWoke(gameStore.sim.time);
    this.asleep = false;
    sleeper.destroy();
    this.player.setVisible(true);
    this.mover.x = 168;
    this.mover.y = 248;
    this.mover.facing = 'down';
    if (!this.alive) return;
    await this.say({ speaker: '', text: V3.morningGoal });
    if (!this.alive) return;
    gameStore.setObjective('Get ready. Leave by 9:40.');
    if (!gameStore.meta.hintShown) {
      this.showHint('The clock runs while you walk around.');
      gameStore.markHintShown();
    }

    let ate = false;
    let reviewed = false;
    for (;;) {
      const ids = [...(ate ? [] : ['backpack']), ...(reviewed || !gameStore.onDay2 ? [] : ['shelf']), 'door'];
      // Out the door by 9:40 is on time. Spend past it and you walk in late.
      const id = await this.roam(ids, CLASS_AT - WALK, 'Leave');
      if (!this.alive) return;
      if (id === 'backpack') {
        ate = true;
        const choice = await this.choose({ speaker: 'You', text: 'Breakfast?' }, [
          { id: 'eat', label: 'Make real breakfast', preview: `30 min · +${ACTIONS.eat.energy} energy` },
          { id: 'rush', label: 'Grab a granola bar', preview: `5 min · +${ACTIONS.rush.energy} energy` },
        ]);
        if (!this.alive || !choice) return;
        await this.playMinigame(choice === 'eat' ? 'breakfast-eat' : 'breakfast-rush');
        if (!this.alive) return;
        const before = gameStore.sim.time;
        const outcome = gameStore.applyChoice('breakfast', choice); // energy only; the clock is ours
        gameStore.setTime(before);
        if (outcome && outcome.deltas.energy > 0) this.toast(`${choice === 'eat' ? 'Breakfast' : 'Granola bar'}: +${outcome.deltas.energy} energy`, 'done');
        this.spend(choice === 'eat' ? 30 : 5);
        continue;
      }
      if (id === 'shelf') {
        reviewed = true;
        await this.playMinigame('review');
        if (!this.alive) return;
        this.spend(20);
        continue;
      }
      break;
    }
    // Door, or the clock ran out while standing around.
    const arrive = this.minutesNow + WALK;
    const late = arrive > CLASS_AT;
    gameStore.setLate(late);
    gameStore.setTime(clock(Math.max(arrive, CLASS_AT)));
    if (late) this.toast(`Late: ${clock(arrive)}`, 'due');
    gameStore.setStep('class');
    this.go(SCENE.classroom);
  }

  /** Extreme close-up as the student comes to: wrecked on Day 1, better on Day 2. */
  private wakeCloseup(): Promise<void> {
    return gameStore.onDay2
      ? playCloseup(this, 'rested', ['Same Monday. Same alarm.', 'But tonight, no problem set is waiting for me after my shift.'])
      : playCloseup(this, 'woke', ['Four hours of sleep.', 'I still have class, a shift, and a problem set due at 11:59.']);
  }
}
