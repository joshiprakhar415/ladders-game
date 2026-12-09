# Phase 2: Playable board (one device)

**Goal:** a complete game of Snakes, Ladders & Logs that 2–4 people can play on one device, live on Vercel. No accounts, no online play, nothing saved yet.

## Game engine (pure TypeScript, no UI)

* Put it in `src/game/`. Plain functions and data only: no React and no Firebase, so it can move to the API later for online play.
* **Board config:** a file listing every snake (head → tail), ladder (bottom → top), tree and log by square number. One default board to start.
* **State and moves:** a game state (players, positions, whose turn, winner) and a `roll(state, dice)` function that returns the next state plus a list of events (moved, climbed ladder, bitten by snake, …) for the UI to animate.
* **Rules:**
  * Players take turns in order. Everyone starts off the board, before square 1.
  * Roll one die (1–6) and move that many squares.
  * Ladder bottom → climb to the top. Snake head → slide to the tail.
  * You must land exactly on 100. A roll that goes past 100 bounces back by the extra.
  * Rolling a 6 gives another turn, with a maximum of 3 in a row.
  * First to 100 wins.
* **Tree and log:** proposed rules below. Replace them if you have something else in mind.
  * **Tree (shelter):** landing on a tree gives a one-use shield. The next snake you hit doesn't bite, and the shield is used up.
  * **Log (river crossing):** landing on a log floats you along the row to the log's far end, forward or backward like a small ladder or snake, but it never changes your row.
* **Tests:** Vitest unit tests for every rule (bounce-back, chained 6s, shield used up, log in both directions, win). `npm test` runs them, and the Vercel build fails if they fail.

## Board and pieces (SVG)

* 10 × 10 board in the zig-zag order and meadow palette from `docs/ART_DIRECTION.md`.
* Snakes, ladders, trees and logs are drawn from the board config, not hand-placed, so a new board needs only a new config.
* Player tokens: up to 4 colours (Sky, Berry, Sun, Plum). Tokens on the same square sit side by side.
* Scales from phone (360px wide) to desktop with no sideways scrolling.

## Play flow

* **Setup screen:** choose 2–4 players, with a name and colour for each.
* **Game screen:** board, a big **Roll** button (Space bar works too), whose turn it is, and the last roll.
* **Animation:** the token hops one square at a time, then climbs, slides, floats on a log, or uses a shield, with a short message such as "Asha climbed a ladder to 38!".
* **Win screen:** the winner's name, plus **Play again** (same players) and **New game** (back to setup).
* A refresh mid-game starts over; saving comes in a later phase.

## Quality

* Keyboard playable. The Roll button and messages are readable by screen readers (an `aria-live` region for the game messages).
* Respects "reduce motion" by moving tokens without animation.
* Load the Firebase SDK only when it's needed, which also fixes the large-bundle build warning from Phase 1.

## Out of scope (later phases)

Sign-in, online multiplayer, saved games, leaderboards, sound, multiple boards.

## Decisions needed before starting

1. Are the tree and log rules above right?
2. Are the house rules right: exact landing on 100 with bounce-back, and extra turns on a 6?
3. Keep the name "Snakes, Ladders & Logs" and the meadow palette?

**Done when:** on the live URL, 2–4 players on one device can play a full game from setup to the win screen, every rule (including tree and log) behaves as written, and `npm test` passes in the Vercel build.
