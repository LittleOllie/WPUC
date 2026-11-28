# FLEXGRID — PRODUCT RECOVERY & REDESIGN

Status: **In progress (local only)** — no deploy, no push, no GitHub release.  
Checkpoint tag: `flexgrid-recovery-checkpoint` (FlexGrid paths only).

---

## Implementation plan (agreed)

| Phase | Focus | Status |
|-------|--------|--------|
| 0 | Checkpoint + architecture audit | Done (this doc) |
| 1 | Image pipeline recovery (gateways, proxy, placeholders) | **Partial — core fixes landed** |
| 2 | Loading UX + honest failure states | **Partial — placeholders + missing tiles** |
| 3 | Visual redesign (Labs cream system, 3-step flow) | **Started — `labs-refresh.css` layer** |
| 4 | Editor simplification + presets + mobile sheet | Planned |
| 5 | QA screenshots + export verification | Blocked on local Worker + API keys |

**Architecture decision:** Keep the existing **esbuild-bundled `app.js`** + **Cloudflare Worker**. No React/Vite migration until image reliability and export are proven (avoids doubling risk).

---

## Existing problems (confirmed)

| Symptom (production) | Confirmed cause |
|----------------------|-----------------|
| `ERR_NAME_NOT_RESOLVED` for `cloudflare-ipfs.com` | **Dead / unreliable DNS** for that gateway hostname; Worker and client both referenced it in fallback lists. |
| CORS errors for `nftstorage.link` | **Browser-direct** fetches to that gateway are often blocked; client candidate list hammered it before/alongside Worker proxy. |
| Hundreds of console errors per session | **Redundant per-NFT gateway attempts** (5+ URLs × many tiles), including deprecated hosts. |
| Grid looks “full” of Little Ollie art | **`GRID_LOADING_PLACEHOLDER_SRC` used `LO.png`** during load; failures looked like branded placeholders instead of neutral loading/unavailable states. |

## Hypotheses (not fully verified in this session)

- Production Worker may be deployed **without** current `ALCHEMY_API_KEY` / Moralis / Helius secrets → 503 on `/api/config/flex-grid`.
- Some NFTs only expose `ar://` metadata; Worker must translate to `arweave.net` / `ar-io.net` (partial support exists).
- SVG or oversized media may fail `MAX_IMAGE_BYTES` (45MB) or content-type checks.

---

## Technical recovery (this checkpoint)

1. **`shared/ipfsGateways.js`** — single ordered gateway list; excludes deprecated hosts from browser paths.
2. **`worker.js`** — imports shared gateways; Solana/metadata helpers no longer emit `cloudflare-ipfs` / `nftstorage` URLs.
3. **`site/src/js/core/imageCandidates.js`** — central candidate builder (proxy-first, capped browser gateways).
4. **`site/src/js/core/constants.js`** — neutral SVG skeleton (loading) and unavailable placeholder (not LO.png).
5. **`site/src/styles/labs-refresh.css`** — cream/ink Labs tokens, Fredoka/Nunito/Caveat, clearer `.isMissing` tiles.
6. **Local dev** — Wrangler **`8790`** (avoids Founder API on `8787`).

---

## Provider and network status

| Integration | Role | Notes |
|-------------|------|--------|
| Alchemy NFT API v3 | ETH, Base, Polygon, ApeChain fallback | Requires `ALCHEMY_API_KEY` in `.dev.vars` |
| Moralis | ApeChain primary | Optional `MORALIS_API_KEY` |
| Helius | Solana (beta) | Optional `HELIUS_API_KEY` |
| Worker `/img` | CORS-safe fetch + IPFS gateway rotation | Rate limited (`worker/rateLimit.js`) |

**Not tested end-to-end in this session** without your local `.dev.vars` (keys not read or logged).

---

## Cloudflare Worker

- **Entry:** `flexgrid/worker.js`
- **Routes:** `/api/nfts`, `/api/nft-metadata`, `/api/contract-metadata`, `/api/solana-nfts`, `/img`
- **Security (existing):** rate limits, image size cap, timeouts, no arbitrary SSRF audit completed in this pass — review `handleImageProxy` before production deploy.
- **Deploy:** `npm run deploy` (not run here).

---

## New visual design (started)

- Labs cream background, ink borders, display/body fonts aligned with Chapters/Labs.
- Full **3-step flow** UI restructure (welcome → discovery → editor poster) remains in `app.js` — next pass maps DOM steps to new copy (“YOUR NFTs. YOUR CREATION.”) without removing features.

---

## Local development

```bash
cd "/Volumes/Simon's HD/CURSOR PORJECTS/little-ollie-labs/flexgrid"
npm install
cp .dev.vars.example .dev.vars   # if missing — add keys locally only
npm run build
npm run dev                      # http://127.0.0.1:8790/
```

Labs static assets (optional): serve repo root on **5199** if collection art from Labs is needed elsewhere.

**Required secrets (names only):** `ALCHEMY_API_KEY`; optional `MORALIS_API_KEY`, `HELIUS_API_KEY`, `ALCHEMY_API_KEY_APECHAIN`.

---

## Screenshots / export verification

Not captured in this checkpoint — run `npm run dev` with valid keys, then exercise `?discovery=` flows and export PNG.

---

## Existing features (audit summary)

| Feature | Status |
|---------|--------|
| Multi-chain wallets | Working code path — verify per chain with keys |
| Collection selection + manual pick | Preserved |
| Trait ordering | Preserved in `app.js` — UI refresh pending |
| Layout templates / shuffle / import logo | Preserved |
| Retry missing / remove unloaded | Preserved |
| Export PNG/GIF | Preserved — re-test after image pipeline |
| Worker image proxy | Repaired gateway list |
| Disclaimer modal | Preserved — copy refresh pending |

---

## Performance

- Concurrent tile loads already capped (`MAX_CONCURRENT_LOADS_*`).
- Removing dead gateway URLs reduces **failed parallel requests** per tile.
- Burst `/img` prefetch remains disabled (intentional).

---

## Costs

- Fewer bogus gateway hits → lower Worker subrequest volume.
- Alchemy/Moralis costs unchanged; still paginate (`limit=100`) — no new paid providers added.

---

## Tests and build

```bash
cd flexgrid && npm run check
```

Includes Vitest + `shared/ipfsGateways` tests.

---

## Remaining blockers

1. Valid **local `.dev.vars`** for live wallet QA.
2. **Phase 2–4 UI** (editor toolbar, presets, mobile sheet) not yet implemented.
3. **Production** still serves pre-recovery `site/dist/app.js` until rebuild + approved deploy.
4. **Tracked env files** elsewhere in monorepo remain a push blocker (unchanged).

---

## Deployment checklist (do not run yet)

1. `npm run check` green.
2. Manual QA: 0 / 1 / 2+ qualifying-style wallets, export PNG dimensions.
3. Compare Worker secrets in Cloudflare dashboard vs `.dev.vars.example`.
4. Build `site/dist/app.js`, deploy Worker to staging worker name first.
5. Update `littleollielabs.com/flexgrid/site/` static bundle only after approval.
6. Rollback: keep previous `site/dist` artifact + prior Worker version.

---

## Unrelated project safety

No changes under `chapters/`, `founder-admin/`, or `holder-app` in this FlexGrid checkpoint.