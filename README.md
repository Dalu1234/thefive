# Student Life: One More Assignment

A short browser game for **The Five**, a University of Maryland student group. A visitor plays one homework-heavy Monday, then watches the same day under a model where more coursework happens in class and take-home homework is not assigned. The last screen compares the two outcomes.

It is a playable illustration, not a measurement of any real student.

## Play it

```bash
npm install
npm run dev
```

Open the URL Vite prints. On an iPad, use the network address (not `localhost`) and turn the device sideways.

Other scripts:

- `npm test` runs the scenario and navigation tests
- `npm run build` typechecks and writes a static site to `dist/`
- `npm run preview` serves that build

## iPad demo

1. Build, or run the dev server.
2. Serve `dist/` from any static host, or open the dev URL on the same Wi-Fi.
3. In Safari, rotate to landscape. A portrait phone or tablet shows a rotate hint.
4. Tap **Begin the day**. The first tap also starts the music, which browsers block until a gesture.
5. Optional: tap **Fullscreen**, or use Share → Add to Home Screen. The installed page works offline after the first load.
6. Tap the floor to walk. Tap a glowing person or object to interact. Restart is always in the top bar.

Desktop: WASD or arrow keys to walk, E or Space to interact, 1 and 2 to pick a choice.

## Where to edit the story and the numbers

- `src/systems/climb.ts` — the one puzzle (Climb on Day 1, Totals on Day 2), the problem sets, and the desk clock costs.
- `src/minigames/climb.ts` — the lesson, homework desk, in-class practice, and quiz built on that puzzle.
- `src/data/dialogue.ts` — lines the visitor reads (the v3 lines are in `V3`).
- `src/data/research.ts` — survey and national numbers shown in the game.
- `src/ui/slip.ts` — the end-of-day slip.

The design is in `docs/v3-design.md`. In short: one verb, learned in class (pick the row of steps that matches a hill). On Day 1, six problems are due at 11:59 PM after a 4–9 shift. Each one by hand costs about 25 minutes of the clock; an honest AI button solves one in 2 minutes and shows its work. Maya texts at 10:30. Tuesday morning there is a quiz with no AI, and the quiz is the only score.

Day 2 is the same Monday with one change: the practice happens in class, with the professor stepping in when you stall. Nothing is due at night. The cost is shown, not hidden: class runs long and the shift starts late (−$15). Day 2 uses a new rule (Totals), so Day 1 practice does not carry over.

There are no meters on screen. Bedtime changes how the student looks and walks, not the quiz. The comparison screen shows both slips side by side with the survey numbers and does not say which day was better.

## Deploy

`npm run build` outputs `dist/`. Upload that folder to any static host. Paths are relative. The production build registers `public/sw.js`, which caches visited files so a later reload can work offline. Bump the cache name in that file when you ship a new version.

There is no server, account, or install requirement beyond a browser.

## Tests

`npm test` checks:

- every puzzle has exactly one correct card, three distinct cards, and drawable hills
- twist problems include a flat step and a fall, and seeds are deterministic
- the desk clock reads and writes times across midnight
- Day 1 runs into Day 2 and on to the comparison, and resume points at the right scene at every step
- Day 2 cannot start before Day 1 ends, and restart clears the day
- the slip reports what happened and never prints a verdict
- every interaction in each room can be reached from the spawn point

## Art and audio

Sprites, rooms, and the soundtrack are generated in the game when it boots. They are original to this project. No Stardew Valley assets, or any other third-party sprites or music, are included.

- Phaser 3, Vite, and TypeScript are MIT licensed.
- The interface uses Courier New, which is a system font.

## Stack

TypeScript, Phaser 3, and Vite. Game state lives in memory and in `sessionStorage`, so an accidental reload can be continued from the title screen. Resource changes go through `src/systems/ResourceSystem.ts` and `src/systems/DecisionSystem.ts`.
