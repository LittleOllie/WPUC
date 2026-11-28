# Marble run — custom artwork integration

## Assets
Runtime PNGs live at `public/chapters/marble-run/` (served via Labs static origin, typically `:5199`).

Reference boards (`references/workshop-machine.png`, etc.) stay **outside** the production bundle — layout is authored in `src/lib/marbleSceneLayout.ts`.

## Scene system
- **Logical size:** 720×900 (`MARBLE_SCENE`).
- **Sprites:** `MACHINE_SPRITES` — positioned illustrated layers (`back` / `mid` / `front`).
- **Marbles:** `CommunityMarbleArt` — shell PNG + clipped collection logo (data-driven via `PREVIEW_COLLECTIONS` + `marbleShellForCollection`).
- **Motion:** invisible SVG paths in `marblePathGeometry.ts` — outcomes remain fixture-driven (`marbleEligibility.ts`), never random.

## Phaser / Matter
Not added. Eligibility is deterministic; the race is scripted animation. Matter would increase bundle weight and tuning cost without changing business logic. Path following + bounce easing achieves the required “casual game” feel inside the existing React/Vite stack.

## Visual QA checklist
1. Labs static server on `:5199` (collection logos + marble-run sprites).
2. Chapters dev on `:5202`, valid wallet → **LET'S EXPLORE** → **LET'S ROLL!**
3. `?marble=two` (dev fixture dropdown) — two marbles finish in golden tray, others in side basket / stall.
4. Desktop + mobile width — machine fits without horizontal scroll.

## Path tuning
If a marble drifts off a ramp, adjust the matching segment in `marblePathGeometry.ts` and/or sprite `x/y/w` in `marbleSceneLayout.ts` together (same coordinate space).

## Captured QA (local)
- `npm run capture:marble` (Playwright devDependency; needs `:5199` + `:5202`).
- Screenshots: `chapters/docs/screenshots/marble-run-desktop-racing.png`, `marble-run-mobile-racing.png`.
- Screen recordings: `chapters/docs/screenshots/*.webm` from the same run.

## Missing art (none blocking)
All manifest runtime sprites are wired. Optional future layers: dedicated **cabinet backboard** (currently cream CSS frame), separate **launch-gate bar** slice if the gate needs independent motion beyond the whole `launch-gate.png` lift.