# Animation sheets

Every hero class (warrior, mage, rogue) and every enemy (slime, bat, goblin, skeleton, orc, dragon) has one sheet with four animations, used by the game as-is and meant as input for Retro Diffusion. The Giant Slime and Goblin Shaman reuse the slime and goblin sheets with a colour shift.

| Row | Animation | Plays |
|---|---|---|
| 1 | idle | loops 1-2-3-4-3-2 (ping-pong) |
| 2 | attack | once, when the hero strikes or the enemy attacks |
| 3 | block | once, when the hero gains or uses block, or a guarding enemy is hit |
| 4 | damage | once, when the hero loses gold to a hit or the enemy is hit |

- **Grid:** 4 × 4 frames, 128 × 128 px each, 512 × 512 in total, transparent background.
- **The figure** stands bottom-centred in each frame. Heroes face right, enemies face left, towards each other. The empty space around it is room for effects (slashes, spells, shields).
- `*_sheet_512.png`: the whole sheet. `*_<animation>_512x128.png`: one row, if you would rather generate one animation at a time. `*_guide.png`: the same sheet with labels, for you, not for the AI.

## Swapping in new art

Keep the same layout (4 rows in the order above, 4 frames per row, same frame size in every cell, transparent background), then put the result in this folder, for example `warrior_rd.png`. The game reads one sheet per sprite from `SHEETS` in `index.html`; detailed art gets `smooth: true` so it is scaled smoothly instead of as hard pixels.

`make_templates.py` regenerates these templates from the game's 16 × 16 sprites: `python3 make_templates.py ../../index.html .`
