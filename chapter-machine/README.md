# The Chapter Machine (Phase 3A)

Interactive Chapters discovery prototype for **chapters.littleollielabs.com** — simulated scans only in development.

## Local dev

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:5202/](http://127.0.0.1:5202/).

Or start the full ecosystem from the Labs repo: `node scripts/ecosystem-dev.mjs`.

## Simulated scenarios

In development, use the developer panel or wallet address tails:

- `…0000` — no matches
- `…0001`–`…0004` — 1–4 collections
- `…dead` — provider error
- `…eeee` — invalid (after format check path)

Production builds disable fixtures unless `VITE_CHAPTER_MACHINE_PREVIEW=true` (still labelled simulated).

## Custom artwork

See [docs/ARTWORK.md](./docs/ARTWORK.md).