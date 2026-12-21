# Art direction (Phase 1 draft)

Status: **proposal — needs your sign-off.** Change anything here before Phase 2 builds on it.

> **Since 21 December 2026** the palette, thick outlines and pawn below still apply, but the 1–100 board and the drawn
> snakes, ladders, trees and logs do not: see the note at the top of [ROADMAP.md](ROADMAP.md). Status colours are the
> `--s-*` variables in `src/index.css`.

## Mood

Warm, outdoorsy, storybook. A sunny meadow board game: rounded shapes, thick outlines,
flat colours with one shade of depth. Friendly for kids, not babyish. No gradients, no realism.

## Palette

![palette](art/palette.svg)

| Name   | Hex       | Use                                   |
|--------|-----------|---------------------------------------|
| Meadow | `#7fb069` | Board tiles (dark), snake body accent |
| Leaf   | `#4a7c3a` | Snake body, tree canopy, headings     |
| Bark   | `#8b5a2b` | Ladders, logs, tree trunks            |
| Sand   | `#f4e9d0` | Page background, light UI surfaces    |
| Sky    | `#6cc3d5` | Player 1 token, links, highlights     |
| Berry  | `#d1495b` | Danger, snake tongue, errors          |
| Ink    | `#2b2d42` | Text, outlines                        |

Light board tile: `#a8d08d`. Extra player colours (players 2–4) to pick later: Berry, Sun `#f2c14e`, Plum `#7b5ea7`.

## Board style

- 10 × 10 grid, numbered 1–100 in the classic zig-zag (boustrophedon) order, 1 at bottom-left.
- Checker of two meadow greens, tiles with 10px rounded corners and a 2px gap so the sand shows through.
- Tile numbers in Ink, bold, top-left of each tile.
- Snakes, ladders, trees and logs drawn as an SVG layer **above** the tiles; tokens above that.
- Everything is SVG so it scales cleanly from phone to desktop.

## Rough sketches

![sketches](art/sketches.svg)

- **Snake** — fat, curvy S-shape, dark leaf body with light dotted stripe, big round head, red forked tongue.
- **Ladder** — two bark rails, lighter rungs; slightly tilted, never perfectly vertical.
- **Tree** — round cloud-shaped canopy with berries on a short trunk. *Game role TBD.*
- **Log** — rounded brown log with visible end rings. *Game role TBD.*
- **Player token** — classic pawn shape in the player's colour with an Ink outline and a soft ground shadow.

## Open questions for you

1. What do the **tree** and **log** do in the rules? (e.g. tree = rest / skip a turn, log = bridge that slides you sideways?)
2. Is the working title "Snakes, Ladders & Logs" OK, or what is the game called?
3. Happy with the meadow palette, or do you want a different theme (jungle, night, desert…)?
