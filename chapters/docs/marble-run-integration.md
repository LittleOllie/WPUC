# How the marble run fits together

The art pack is **not** a pre-rigged game. These four layers must agree on **one coordinate system** (`MARBLE_SCENE` = 720×900):

| Layer | File(s) | Role |
|-------|---------|------|
| **Layout** | `marbleSceneLayout.ts` | Where each PNG sits (`x`, `y`, `w`, `back` / `mid` / `front`) |
| **Motion graph** | `marblePathWaypoints.ts` → `marblePathGeometry.ts` | Ramp centreline as waypoints → SVG path per outcome |
| **Render** | `MarbleArtBoard.tsx` | Single SVG: sprites + marbles + paths share `viewBox` |
| **Truth** | `marbleEligibility.ts` | Fixture picks path **before** race — animation never decides |

## Tuning workflow (Dad + Ollie QA)

1. Run Chapters with Labs static (`:5199` sprites, `:5202` app).
2. Open `?marble=two&marbleDebug` — coloured dashed lines show qualifying / divert / stall paths on top of art.
3. If a path misses a ramp: move **waypoints** in `marblePathWaypoints.ts` (or nudge sprite `x/y/w` in `marbleSceneLayout.ts`) until lines follow visible track centres.
4. Gate queue `MARBLE_GATE_QUEUE` must align with `WAYPOINT_TRUNK[0]` so “Ready” marbles match race start.
5. Turn off debug and roll — only qualifying paths should end on `golden-tray`, divert on `side-basket`.

## What we deliberately did not do

- **Phaser/Matter** — scripted paths + easing; physics would not change eligibility.
- **Full reference PNG as board** — reference is layout guide only; runtime = isolated sprites.
- **Procedural SVG ramps** — all visible track art is the supplied PNGs.

## Optional next art

- Separate **gate bar** slice (lift without whole `launch-gate.png` moving).
- **Mask** sprites for “marble behind rail” if a path must disappear under wood without covering the ball.