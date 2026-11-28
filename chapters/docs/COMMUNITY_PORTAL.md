# Community Portal — discovery experience

## Marble run checkpoint

Marble run remains in git at commit/tag **`marble-run-checkpoint`** (`76a9c186`). Source under `src/components/marble/` is unused in the live visitor path but preserved for recovery.

## Live flow

Wallet validation → carousel pause → full-screen **Community Portal** (~4s) → **LOOK WHO CAME THROUGH!** results.

- Fixtures: `?discovery=two` (or legacy `?marble=two`), dev-only select bottom-left.
- Production without preview: all outcomes `unresolved` — honest messaging, no fake scan.

## Components

| Component | Role |
|-----------|------|
| `CommunityPortalExperience` | Stage machine + timers |
| `CommunityPortal` | Vortex visuals |
| `PortalEnergyRings` | Rotating rings + sparkles |
| `PortalParticles` | Canvas accents |
| `PortalFlyingBalls` | Carousel → orbit → absorb → reveal |
| `DiscoveryResults` | Results + claim stub |

## Captures

`npm run capture:portal` → `docs/screenshots/portal/`