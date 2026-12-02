# ARCLATCH — High-Voltage Foundry Arcade

[![Competition](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![Rank](https://make.fun/badge/best-arcade-game-20261201-2000/jnesarimas-create/arclatch-arcade-game/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![Reward](https://make.fun/badge/best-arcade-game-20261201-2000/jnesarimas-create/arclatch-arcade-game/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

An original arcade game: pilot the hover-clamp rig LATCH-01 across a high-voltage foundry deck, plant Brass Anchor Pins, lock a taut Arc-Wire between them, and snap it into a Plasma Shear that slices every enemy in the corridor. Five enemy types, escalating waves, a Voltage Multiplier that pays for risk, graze bonuses, and multi-shear payouts.

## Play

- **WASD / Arrow Keys** — move LATCH-01 (same-frame response).
- **Mouse Aim + Left-Click** — plant a Brass Anchor Pin (max 2; a 3rd recycles the oldest). Pin #1 tethers to your rig; Pin #2 locks the Arc-Wire.
- **Right-Click / Space** — snap the Arc-Wire into a Plasma Shear.
- **Shift** — Fuse Dash, a 110 px invulnerable sidestep (1.4 s cooldown).
- **R** — instant restart. **P / Esc** — pause.

Score at the top, lives (◆◆◆) and credits in the top-right corner, wave number at the top-center. Game over shows the final score and the cause of death.

## Build

- `node serve.ts` serves game/ at http://localhost:8080.
- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` writes the dossier.
- `node scripts/check-gates.mjs` verifies all 5 harness gates.
