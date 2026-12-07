# Day 2: The Round Table (council synthesis)

Four council seats each worked on this independently: debate mechanic, NPC systems, learning domain, and feel/humor. They agreed on more than they disagreed. This document merges their proposals into one design.

**Built (2026-12-06):**
- `src/systems/level.ts`: the scale domain, used by Day 1 and the quizzes.
- `src/systems/table.ts`: the conversation engine.
- `src/data/table.ts`: the cast and lines.
- `src/minigames/roundtable.ts`: the table screen.
- `src/minigames/scale.ts`: the scale drawing.

**Not built yet:**
- The BUILD verb.
- Picking a reason when you BACK an idea.

## The one-line pitch
Five students sit at a round table with a hologram over it. Ideas come round the table on cards. The hologram tests whatever the table agrees on, and it never says who's right. The quietest person had the answer the whole time.

## Learning domain: "Level" (replaces hills/steps)
Equations shown as a **balance scale**: a box is x, a weight is +1, a balloon is −1 (it lifts). To test an idea, the guess goes in the box and the scale either levels or tips. Every algebra teacher recognises this in two seconds. It builds on the user's `x + 2 = 1` sketch.

| # | Problem | Wrong ideas (real misconceptions) | Teaches |
|---|---|---|---|
| P1 | x + 2 = 1 → −1 | "x = 1, it's what's on the other side"; "x = 3, move it over" (sign not flipped) | negatives pull up; check by plugging in |
| P2 | x + 5 = 2x + 1 → 4 | "3x = 6" (joining terms across the =); "take 5 off the left" (one side only) | do the same to both sides (contrasting cases) |
| P3 | 2x + 3 = x → −3 | **majority**: "no answer, twice something is always bigger"; "x = 3" | P1 + P2 combined. The quiet one is the minority again |

Day 1's lesson and homework move to the same domain (one-step equations), so Day 2 is "next week's topic".

## Core loop (about 60–90 s per problem)
1. **Private vote.** Hands under the table, then revealed (Peer Instruction).
2. **The belt turns.** NPC idea cards (24 characters or fewer, one underlined hot word, at most 3 on screen) slide around the rim like a lazy susan. NPCs show thumbs up or down as each card passes them.
3. **Player verbs** on a card:
   - **WHY?** The speaker explains and the hologram previews their idea live. This is the cheapest and best move, by design.
   - **BACK IT.** Pick a *reason*: "it levels when you plug it in" / "Dev's usually right" / "looks right". Doubters ignore weak reasons.
   - **NAH** on the hot word. Hit the flawed word and the idea collapses. A wrong word gets "...ok?". It costs rapport and lowers the speaker's voice.
   - **BUILD.** "So then..." completes a half-right idea.
   - **PICK UP.** Brings back a faded card from the **dropped tray**.
   - *(say nothing).* Your own Day 1 X flickers on for one frame.
4. **Lock.** When 3 of 5 hands land on one answer, the plate locks and the hologram runs it. There are **2 charges per problem**, so you can't brute-force it and you have to argue first.
5. **Red:** the scale tips, the plate cracks, there's a silent beat, then a deadpan excuse. Recovery is in the dropped tray, where the quiet card always is. **Green:** hit-stop, gold pulse, and every head turns to the hologram on the same frame.

There's no game over. A wrong majority costs **clock minutes**, which ties into time as the resource.

## NPC model (no LLM)
A Valve-style response-rules engine. Each NPC has a trait, a misconception, confidence, voice (0–1), mood, rapport with the player, and alliances. Each turn, a salience score picks the speaker. Systemic behaviours:
- **Interrupts** (broken-off bubbles).
- **Pile-ons** by allies.
- **Defect to majority** when confidence is low.
- **Going quiet** when shut down: voice under 0.15. A silenced NPC's correct idea stops counting.

The most specific rule wins. About 120 generic lines with `{idea}/{speaker}` slots, plus about 20 per problem, for about 180 total. A new domain means rewriting only the ~60 problem lines.

## Cast (original, deadpan)
- **Dex**, confident and wrong. Sunglasses indoors. "Wrong, but in a leadership way."
- **Wren**, quiet and right. Hood up, one eye. Speaks only if invited, and her card is tiny and fades fastest. "I had it at minute one. Nobody asked the hoodie." *She's wrong on one step in P3, so "always back the quiet one" stops working.*
- **Tobi**, the echo. Agrees with whoever spoke last, including both sides of an interrupt, so the engine makes that joke for free.
- **Theo**, the AI guy. His phone glows on his face. "My chatbot says x equals 'great question.'" The AI answer is instant and correct but comes with no reason, so the table won't spend a charge on it. That's honest, and the AI isn't framed as wrong.
- **Priya**, the grinder. Energy cans. "I don't have time to understand it. I have time to finish it." Later: "Wait. Understanding it is *faster*?"

Maya sits beside you. She's the friend bond, not a puzzle role.

## Staging (512×384)
- 3/4 view; the table ellipse is about 300×90, low on screen; the player is at bottom-centre with their back to us.
- The hologram is a cyan scanline box above the centre, the only big thing on screen. **Centre = math, edge = people.**
- One full bubble at a time; others show "wants to talk" emote chips.
- **X marks peel off when someone first speaks, right or wrong.** Engagement, not correctness, is what peels. That's the thesis, shown as a sprite. A shut-down NPC's X fades back in.
- Vote tiles flip like a departures board.

## Beat sheet (about 5 min)
Sit (five X'd faces; the hologram boots into a Terms of Service everyone skips) → Dex's x = 1 teaches the verbs → it fails red, first laugh, first X peels → wrong majority forms and the board flips → Wren's first line (ambience ducks, one bell, slow peel) → green, synced head-turn, the aha → P3 victory lap → X marks lie on the table like confetti → recap card: "You heard 4/5 voices. Wren spoke 1 time."

## The teacher "oh dang" moment
**The dropped tray after a red lock.** Three confident kids agreed, the hologram tested them publicly, and the right answer was sitting there, said by the quietest kid and skipped *because* it was quiet. The takeaway: test the consensus out loud, then ask who got talked over. No moralising; the crack in the hologram makes the point.

## Research (honest framing: "some studies found")
- **Peer Instruction (Smith et al. 2009; Crouch & Mazur 2001):** discussion helped even when no one in the group started out right. The gains are largest when roughly 30–70% start correct, and discussion can also spread confident wrong answers.
- **Webb:** giving an elaborated explanation is associated with higher achievement for the person explaining. The evidence is mostly correlational.
- **Hidden profiles (Stasser & Titus) / "truth wins" (Laughlin):** groups discuss shared info and miss unique info, but on *demonstrable* problems a correct minority with one supporter can win. The hologram is the demonstration, and the player is the supporter.
- **Johnson & Johnson:** cooperative learning comes out about 0.5 SD ahead, with wide variance, when there is positive interdependence (shared charges, split info) *and* individual accountability (the solo quiz).

## Individual quiz (Tuesday)
- Same structures with new numbers (rules out "I just remembered it").
- One item on the misconception the player let through or shut down.
- One item asking which classmate's *reason* is right.
- No group grade. A quiet record next to each item shows whether you championed it, stayed silent, or used the AI. The player connects the dots.

## Risks and mitigations
1. **A dialogue-shaped multiple choice.** If the player already knows the answer, the table adds nothing. Fix: next-week problems, WHY? is the only preview, rapport is never shown as numbers, and Wren is partly wrong in P3.
2. **Readability.** If cause and effect isn't visible, the adaptivity reads as random. Fix: 3 cards max, vote tiles, X re-fade on a stung NPC, and one attribution line ("Wren put the napkin away.").
3. **Fake choice.** Every verb must change who speaks, whose X peels, and how many minutes it costs.
4. **Mean humor.** Wrong ideas get a dignified fail. The laugh comes from the excuse, never from the error.

## Build notes
- New `src/systems/TableSystem.ts` (pure, seeded, testable), `src/data/table.ts` (rules and lines), and a `roundtable` minigame on Kit.
- It replaces `playMinigame('practice')` in `ClassroomScene.day2()`.
- `src/systems/climb.ts` and the `Board` become the balance-scale domain.
- The X marks already exist (`markFaces`/`drawStroke` in BasePlayScene) and get reused for the peel.
