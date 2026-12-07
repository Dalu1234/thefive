import { friendChatMinutes } from '../minigames/cafe';
import Phaser from 'phaser';
import { ACTIONS, STRAIN } from '../config/balanceConfig';
import { SCENE } from '../config/gameConfig';
import { LINES, mayaLine, V3 } from '../data/dialogue';
import { jobOf, type JobDef } from '../data/jobs';
import { audio } from '../systems/AudioSystem';
import { gameStore, resumeTarget } from '../systems/GameState';
import { prefersReducedMotion } from '../systems/motion';
import { sceneCue } from '../systems/music';
import { Kit } from '../minigames/kit';
import { clock } from '../systems/clock';
import { BasePlayScene } from './BasePlayScene';

const SHIFT_AT = 14 * 60;
/** Day 1: what leaving lunch unfed costs, against eating with Maya. */
const LATE_SHIFT_LINE = "Two o'clock means two o'clock. I'm writing this down. I don't know where yet, but it's going somewhere.";
const SKIP_PREVIEW = `Skipping lunch: about −${STRAIN.mayaLunch + STRAIN.skippedLunch + STRAIN.hungryShift} energy vs. eating`;

/**
 * Lunch (both days): the hour or two between class and the 2:00 shift.
 * Maya is at her table, the homework is in your bag, and the clock is running.
 * Both days play the shift. Day 1 then has homework due; Day 2 has a free evening.
 */
export class CafeScene extends BasePlayScene {
  readonly roomId = 'cafe' as const;
  readonly backgroundKey = 'bg-cafe';

  constructor() {
    super(SCENE.cafe);
  }

  /** The exit names where you're going: the lab, the dish room, wherever the shift is. */
  protected labelFor(id: string, label: string): string {
    // The counter is only "Head to work" while the shift is ahead. Before or after it, it's a coworker.
    if (id === 'coworker') return this.goals.includes('coworker') ? label : 'Coworker';
    if (id !== 'exit') return label;
    const where: Record<string, string> = { lab: 'Head to the lab', dish: 'Head to the dish room', desk: 'Head to the front desk', tutor: 'Head to tutoring' };
    return where[gameStore.sim.job] ?? 'Head to work';
  }

  protected async onReady(): Promise<void> {
    const step = gameStore.meta.step;
    if (step === 'lunch') return this.lunch();
    if (step === 'shift') return this.shift();
    if (step === 'evening') return this.evening();
    this.go(resumeTarget(gameStore.meta) ?? SCENE.title);
  }

  private async lunch(): Promise<void> {
    const day2 = gameStore.onDay2;
    // Lunch starts at noon (Day 2: 12:30, or later if class ran long). The clock only moves forward,
    // so a long class or a reload mid-lunch never hands time back.
    const lunchAt = day2 ? 12 * 60 + 30 : 12 * 60;
    if (this.minutesNow < lunchAt) gameStore.setTime(clock(lunchAt));
    gameStore.setObjective(day2 ? 'Lunch. Shift at 2:00.' : 'Eat with Maya, or skip lunch?');
    this.locationCard();
    this.time.delayedCall(900, () => this.toast(day2 ? 'Nothing due tonight' : 'Due 11:59 PM: 6 problems', day2 ? 'done' : 'due'));
    const run = gameStore.run;
    // Saved, so a reload can't serve lunch twice.
    let fed = Boolean(run.fed);
    let ate = fed || (!day2 && (run.hurt ?? []).includes('lunch'));
    let warned = false;
    let reviewed = false;
    for (;;) {
      const left = 6 - gameStore.run.work.length;
      // Once lunch is settled (eaten, or Maya has turned back to her tray), the objective moves on.
      if (ate) {
        const work = this.worksHere() ? 'the counter' : 'work';
        gameStore.setObjective(!day2 && left > 0 ? `Study at a table, or head to ${work}.` : `Head to ${work}.`);
      }
      // Café staff head to the counter; every other job leaves through the door you came in by.
      const workId = this.worksHere() ? 'coworker' : 'exit';
      const ids = [workId, ...(ate ? [] : ['friend']), ...(!day2 && left > 0 ? ['table'] : []), ...(day2 && !reviewed ? ['table'] : [])];
      const id = await this.roam(ids, SHIFT_AT, 'Shift');
      if (!this.alive) return;
      if (id === workId && !day2 && !fed) {
        // Heading in early skips lunch too: say so before it happens.
        const go = await this.choose({ speaker: 'You', text: 'Head to work without eating?' }, [
          { id: 'go', label: 'Go in early', preview: SKIP_PREVIEW },
          { id: 'stay', label: 'Not yet', preview: ate ? '' : 'Maya is still eating' },
        ]);
        if (!this.alive) return;
        if (go !== 'go') continue;
      }
      if (id === 'friend') {
        ate = true;
        await this.say({ speaker: 'Maya', text: day2 ? V3.mayaAtLunch : mayaLine('mayaAtLunch', gameStore.sim.resources.wellbeing) });
        if (!this.alive) return;
        const kind = day2 || (await this.reply('lunch', 'Maya is pulling out a chair.', V3.lunchKind, V3.lunchHarsh, V3.lunchHurt));
        if (!this.alive) return;
        if (!kind) {
          if (day2 || fed) continue;
          // A harsh word doesn't take lunch off the table: you can still eat, alone, for less.
          const solo = await this.choose({ speaker: '', text: 'Maya turns back to her tray. You are still hungry.' }, [
            { id: 'eat', label: 'Grab a sandwich, eat alone', preview: `20 min · +${STRAIN.soloLunch} energy` },
            { id: 'skip', label: 'Skip it', preview: '' },
          ]);
          if (!this.alive) return;
          if (solo === 'eat') {
            this.spend(20);
            fed = true;
            gameStore.eatLunch(STRAIN.soloLunch);
            this.toast(`Sandwich, alone: +${STRAIN.soloLunch} energy`, 'done');
          }
          continue;
        }
        // The chat's cost and the meal are one lunch: STRESS shows them as one change, after.
        this.holdStress = true;
        await this.playMinigame('cafe-friend');
        if (!this.alive) return;
        // The clock already ran during the chat (live, minute by minute); just say what lunch took.
        this.toast(`Lunch took ${friendChatMinutes} min`, 'info');
        fed = true;
        if (day2) gameStore.markLunch();
        else {
          gameStore.eatLunch(STRAIN.mayaLunch);
          this.toast(`Lunch with Maya: +${STRAIN.mayaLunch} energy`, 'done');
        }
        this.holdStress = false;
        // Only a lunch that went well (2+ of the 4 replies landed) is a moment with her: it peels
        // her X (Day 1) or takes it off (Day 2). An awkward one is just lunch.
        if (Kit.lastRank >= 2) await this.bond('lunch');
        else this.toast('Awkward lunch. Not a moment.', 'info');
        if (!this.alive) return;
        continue;
      }
      if (id === 'table') {
        this.pose = 'study';
        if (day2) {
          reviewed = true;
          await this.playMinigame('review');
          this.spend(20);
        } else {
          if (!fed && !warned) {
            warned = true;
            const go = await this.choose({ speaker: 'You', text: 'Work through lunch?' }, [
              { id: 'work', label: 'Start the homework', preview: SKIP_PREVIEW },
              { id: 'back', label: 'Not yet', preview: ate ? '' : 'Maya is still eating' },
            ]);
            if (!this.alive) return;
            if (go !== 'work') {
              this.pose = 'none';
              continue;
            }
          }
          await this.playMinigame('homework-lunch');
        }
        this.pose = 'none';
        if (!this.alive) return;
        continue;
      }
      break; // headed to work, or the clock ran out
    }
    if (!ate) await this.say({ speaker: '', text: V3.mayaSkipped });
    if (!this.alive) return;
    if (!day2 && !fed) {
      const lost = gameStore.skipLunch();
      this.emote('player', 'sweat');
      await this.say({ speaker: '', text: `No lunch. −${lost} energy now, and working hungry will cost ${STRAIN.hungryShift} more.` });
      if (!this.alive) return;
    }
    gameStore.setStep('shift');
    void this.shift();
  }

  private async shift(): Promise<void> {
    audio.setCue(sceneCue(this.scene.key, gameStore.meta));
    const late = this.minutesNow > SHIFT_AT;
    if (!late) gameStore.setTime('2:00 PM');
    gameStore.clearNext();
    gameStore.setObjective('Work your shift.');
    const job = jobOf(gameStore.sim.job);
    const atCafe = job.id === 'cafe';
    const cover = atCafe ? null : this.workplace(job);
    if (cover) this.locationCard(capitalize(job.place));
    if (late) {
      this.emote('player', 'sweat');
      await this.say({ speaker: '', text: V3.shiftLate });
      if (!this.alive) return;
      if (!gameStore.onDay2 && !gameStore.run.lateShift) {
        // Late costs standing, not pay: the supervisor makes sure you feel it.
        gameStore.lateForShift();
        await this.say({ speaker: 'Supervisor', text: LATE_SHIFT_LINE });
        if (!this.alive) return;
        this.toast(`Late to your shift: −${STRAIN.lateShiftWellbeing} wellbeing`, 'due');
      }
    } else if (cover) {
      await this.say({ speaker: '', text: `Your shift at ${job.place}. Two to nine.` });
    } else {
      await this.say({ speaker: '', text: LINES.shift });
      if (!this.alive) return;
      await this.walkTo(96, 198);
      if (!this.alive) return;
      this.mover.facing = 'up';
    }
    if (!this.alive) return;
    await this.playMinigame(job.minigame);
    if (!this.alive) return;
    if (!gameStore.onDay2) {
      // Day 1 charges the whole shift at once when it ends. Say what it costs first,
      // so a breakdown here has a reason on screen.
      const hungry = Boolean(gameStore.run.hungry);
      const hours = Math.max(0, 21 * 60 - this.minutesNow);
      const cost = Math.round(-ACTIONS.work.energy + hours * STRAIN.perMinute + (hungry ? STRAIN.hungryShift : 0));
      const body = hungry ? 'on your feet, on an empty stomach' : 'on your feet';
      await this.say({ speaker: '', text: `Seven hours ${body}: about −${cost} energy.` });
      if (!this.alive) return;
    }
    gameStore.applyScripted('work');
    gameStore.setTime('9:00 PM');
    if (!gameStore.onDay2 && gameStore.run.hungry) gameStore.strain(STRAIN.hungryShift);
    if (cover) await this.leaveWorkplace(cover);
    if (!this.alive) return;
    if (gameStore.onDay2) {
      await this.say({ speaker: 'You', text: "Shift's over. Nothing due tonight. That's a new feeling." });
      if (!this.alive) return;
      gameStore.setStep('evening');
      void this.evening();
      return;
    }
    await this.say({ speaker: 'You', text: V3.shiftDone });
    if (!this.alive) return;
    gameStore.setStep('desk');
    this.go(SCENE.library);
  }

  private async evening(): Promise<void> {
    audio.setCue(sceneCue(this.scene.key, gameStore.meta));
    gameStore.setTime('9:00 PM');
    gameStore.clearNext();
    gameStore.setObjective('Nothing due. Maya is here.');
    await this.say({ speaker: '', text: V3.mayaNight });
    if (!this.alive) return;
    // The clock runs here too. Stand around long enough and the evening ends without her.
    const met = await this.roam(['friend'], 22 * 60, 'Home');
    if (!this.alive) return;
    let choice = 'home';
    if (met) {
      await this.say({ speaker: 'Maya', text: V3.mayaCafe });
      if (!this.alive) return;
      choice = await this.choose({ speaker: 'You', text: 'Nothing is due. What do you do?' }, [
        { id: 'sit', label: 'Sit with Maya', preview: '1 hr 30 · home by 10:30' },
        { id: 'home', label: 'Head home and sleep', preview: 'Asleep by 9:45' },
      ]);
      if (!this.alive || !choice) return;
    }
    gameStore.clearNext();
    const sat = choice === 'sit';
    gameStore.setMaya(sat ? 'called' : 'later');
    if (sat) {
      // The whole story, at her pace. Nothing to win here: that's the point of a free evening.
      this.pose = 'react';
      await this.say({ speaker: 'Maya', text: 'Okay. So I walk in, and the director is eating cereal. Dry. Out of the box.' });
      if (!this.alive) return;
      await this.say({ speaker: 'Maya', text: "He says 'whenever you're ready.' I was not ready. I said 'okay' like it was a question." });
      if (!this.alive) return;
      const ask = await this.choose({ speaker: 'You', text: 'She is waiting for you to react.' }, [
        { id: 'kind', label: 'What kind of cereal?', preview: '' },
        { id: 'share', label: 'Did he offer you any?', preview: '' },
      ]);
      if (!this.alive) return;
      await this.say({
        speaker: 'Maya',
        text: ask === 'kind' ? 'The kind with a cartoon on the box who looks tired. I respected it.' : 'No. Which, honestly, fair. It was his cereal.',
      });
      if (!this.alive) return;
      if (this.minutesNow < 21 * 60 + 45) gameStore.setTime('9:45 PM');
      await this.say({ speaker: 'Maya', text: 'Then I do the monologue. A crunch lands right on the sad part. I keep going. I cry on cue. He stops chewing.' });
      if (!this.alive) return;
      await this.say({ speaker: 'Maya', text: "They want me back Thursday. You're the first person I told. Second. My mom. She cries at commercials, so it didn't count." });
      this.pose = 'none';
      if (!this.alive) return;
      await this.bond('evening');
      if (!this.alive) return;
      // An hour and a half with her, from whenever you sat down (the clock only moves forward).
      gameStore.setTime(clock(Math.max(this.minutesNow + 45, 22 * 60 + 30)));
      await this.skippable(2200, `You walk home. ${gameStore.sim.time}. Nothing is due.`);
    } else {
      if (met) await this.say({ speaker: 'Maya', text: 'Go sleep. Tell you tomorrow.' });
      if (!this.alive) return;
      await this.skippable(1800, 'You walk home. Nothing is due.');
    }
    if (!this.alive) return;
    await this.playMinigame('sleep');
    if (!this.alive) return;
    // Bedtime from the real clock: 45 minutes after leaving early, 15 after the walk home from talking.
    restFor(clock(this.minutesNow + (sat ? 15 : 45)));
    await this.skippable(1500, `${V3.lightsOut} · ${gameStore.run.bedtime}   →   Tuesday morning`);
    if (!this.alive) return;
    gameStore.setStep('quiz');
    this.go(SCENE.classroom);
  }

  /** Covers the café with the job's workplace until the shift is over. */
  private workplace(job: JobDef): Phaser.GameObjects.Container {
    const cover = this.add.container(0, 0).setDepth(179);
    cover.add(this.add.rectangle(256, 192, 512, 384, job.backdrop));
    if (job.workplaceArt) cover.add(this.add.image(-32, 34, job.workplaceArt).setOrigin(0).setScale(4));
    return cover;
  }

  private leaveWorkplace(cover: Phaser.GameObjects.Container): Promise<void> {
    return new Promise((resolve) => {
      this.tweens.add({
        targets: cover,
        alpha: 0,
        duration: prefersReducedMotion() ? 60 : 420,
        onComplete: () => {
          cover.destroy();
          resolve();
        },
      });
    });
  }
}

/** Logs bedtime. Sleep changes only how the next morning feels (walk speed, portrait), never the quiz. */
export function restFor(bedtime: string): void {
  gameStore.sleep(bedtime);
  const [h, rest] = bedtime.split(':');
  // Hours past the morning the day started: 9 PM → 21, 12:10 AM → 24, 1:30 AM → 25.
  const hour = (Number(h) % 12) + (rest.includes('PM') ? 12 : 24);
  gameStore.sim.resources.energy = hour <= 23 ? 80 : hour <= 24 ? 55 : 25;
  gameStore.save();
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
