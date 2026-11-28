# The Book of Chapters

## Art
Runtime WebP: `public/chapters/art/storybook/` (served via Labs `:5199`).

## Recovery tags
- `marble-run-checkpoint` — marble run
- `community-portal-checkpoint` — CSS portal (commit `dd4fe395`)

Portal/marble components remain in repo but are not mounted.

## State machine
`StorybookExperience` — `storybookState.ts` defines stages and timings.

## QA
`?discovery=two` + wallet → **LET'S EXPLORE** → **OPEN MY STORY**

`npm run capture:storybook` (when added) or manual browser QA.