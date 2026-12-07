# v3 design: "Homework 6/6. Quiz 1/4."

The design came out of a five-voice council. Each voice argued from one designer's published philosophy:
- **Pope:** mechanics are the message.
- **Sakurai:** risk and reward, game feel.
- **Barone:** the day as the unit of play, people over stats.
- **Miyamoto:** the verb comes first; teach without text.
- **Bogost:** procedural rhetoric, honesty, evidence.

These are persona pitches, not the designers' own words.

## What everyone agreed on
1. **The player's own brain is the Learning meter.** Learning is not a number we assign. It is the player's own score on a no-AI quiz the next morning.
2. **One core verb.** Thirteen shallow minigames become one puzzle, plus the player's own job shift.
3. **The AI button is honest.** It is free and instant, the answer is correct, and it shows its work. Under deadline pressure it really is the smart move. Nothing is punished by fiat.
4. **Hide the meters and kill the effect chips.** The only numbers on screen are the clock, the grades and bedtime.
5. **The punchline is one image:** `HOMEWORK 6/6 (AI: 4)` printed above `QUIZ 1/4`.

## The core verb: "Climb" (Miyamoto)
- **Day 1, the derivative without symbols.** A pixel hill of 5 columns is shown. Three cards each offer a row of 4 step bars. The player picks the row that shows how much each step rises (+) or falls (−).
- **The cold trap.** The natural cold move is to pick the card that *looks like the hill*: heights copied, not differences. That is the most readable mistake possible.
- **The other wrong card.** It drops the signs, so every step is drawn as going up. This catches people who half-learned the rule.
- **Day 2, the inverse ("Totals", next week's topic).** Given a row of step bars, pick the hill they build, starting from 0. The trap is copying the steps as heights. Bogost asked for a fresh rule so that Day 1 practice doesn't hand Day 2 a head start. This is a sibling rule, not the same rule.
- **The worked example, with no words.** A climber hops along the hill. On each hop, the rise lights up and its blocks drop into the matching step slot (green up, red down, a "0" spark when flat). The same animation is used for:
  - the class demo;
  - a wrong answer in practice;
  - the AI's "show your work";
  - the professor's hint on Day 2.
- **Difficulty tiers (kishōtenketsu):**
  - Intro: a constant climb.
  - Develop: rises of 1–3.
  - Twist: at least one 0 and one negative step, including the flat summit.

## Day 1 (about 4 min)
1. **Prologue** (narrative session) → class at 10:00 AM.
2. **Class.**
   - The professor demos one Climb with the climber, then you try one yourself and see the answer either way.
   - The professor says: *"Quiz tomorrow, same thing. Six practice problems due tonight at 11:59."*
   - The quiz is announced (Sakurai): without that warning, choosing AI isn't a fair gamble.
3. **Shift (4–9 PM).** The player's job minigame, the only other minigame.
4. **Desk, 10:00 PM.**
   - Six homework problems, with the clock always visible and a wall clock in the room.
   - **By hand:** +25 minutes per problem, +10 more after a wrong pick. A wrong pick still shows the worked answer, which is how hand-solvers learn.
   - **AI "Solve":** +2 minutes, stamps SUBMITTED, and plays the worked answer quickly. Bogost: it really can teach you if you watch.
   - **11:59:** anything unsolved is marked missing.
   - All by hand, a player finishes about 4 on time. That is the real squeeze: the grade or the learning. Most people will hand-solve a few, then tap AI at 11:40.
   - **Maya at 10:30 PM** (Barone): *"can you talk? audition stuff."* Choices: *Call her* (+30 min) or *"later"*. AI buys the time to call. A person, not a meter.
   - **Bed:** whenever you tap it. Bedtime is logged.
5. **Next morning, pop quiz.**
   - Four problems (Develop, Twist, Twist, Twist). No AI, no timer.
   - Bedtime changes only the feel (a tired portrait, a vignette), never the score. Bogost: one night's sleep is not proven to change a test score.
6. **Day 1 slip** (Pope's ledger):
   ```
   HOMEWORK  5/6 on time  (AI: 3)
   QUIZ      2/4
   ASLEEP    11:20 PM
   MAYA      "night."
   ```

## Day 2 (about 3 min), the same Monday with the practice moved into class
1. **Intro card:** what's the same, what changed, what's still true.
2. **Class.**
   - The professor demos "Totals", then six practice problems in the room.
   - The wall clock does not move.
   - If you stall for 7 seconds, or after a wrong pick, the professor walks over and plays the worked answer on *your* problem.
3. **The cost is honest and on screen** (Pope, Barone): "Class ran 30 minutes long. You start your shift late: −$15." Same shift.
4. **Evening, 9:00 PM.** Nothing is due. Maya calls: *Call her* or *Sleep*. Bed around 10:45 PM.
5. **Quiz.** Four Totals problems.
6. **Day 2 slip.**

## Comparison
- Two ledger slips side by side.
- The survey ratios from `src/data/research.ts`.
- A small honest note: "What this game can't show". An AI tutor built to teach can help; flipped classrooms show modest gains in research; our survey is students' own testimony.
- The last line, aimed at faculty: *"Which of these did the syllabus decide?"*
- The ending gives no verdict.
- If a player read every AI worked answer and aced the quiz anyway, the slip says so honestly: *"You studied the AI's work. That's the use that helps."*

## Cut
- All four meters and every effect chip in the flow.
- The alarm, breakfast, lecture, break and café-study minigames.
- The flashcards, the arithmetic quiz and the 11:45 three-way menu.
- The recap/swap branch.
- The "explore with AI" evening.
- The dorm morning.

The old sim code stays where the job minigame still uses it, but nothing in the flow shows meters.

## Risks
- **The puzzle has to be learnable from one demo by a non-gamer.** Target: cold quiz 1–2 out of 4, practiced 3–4.
- **Players acting like good citizens at a booth may never press AI.** Fine: the honest path still shows "4/6 on time". The squeeze is visible either way.
