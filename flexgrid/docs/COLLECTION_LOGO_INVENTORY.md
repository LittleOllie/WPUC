# Featured collection logo inventory

Total registered collections: **15** (see `site/src/js/collections/knownCollections.js`).

| id | name | chain | local file | status |
| --- | --- | --- | --- | --- |
| ddg | Drop Ded Gorgez | eth | `ddg.webp` | fetched (OpenSea) |
| quirkies | Quirkies | eth | `quirkies.webp` | repo + OpenSea |
| quirklings | Quirklings | eth | `quirklings.webp` | repo + OpenSea |
| ogenies | OGenies | eth | `ogenies.webp` | fetched (OpenSea) |
| longlost | The Long Lost | eth | `long-lost.webp` | repo |
| spaceriders | Space Riders | eth | `spaceriders.webp` / `space-riders.webp` | repo + fetch |
| killabears | Killabears | eth | `killabears.webp` | fetched (OpenSea) |
| akcb | A Kid Called Beast | eth | `akcb.webp` | fetched (OpenSea) |
| cots | Call of the Stars | eth | `cots.webp` | fetched (OpenSea) |
| ghostlabs | Ghost Labs | eth | `ghostlabs.webp` | fetched (Worker `contract-metadata`) |
| ltt | Less Than Three | eth | `ltt.webp` | fetched (Worker `contract-metadata`) |
| bearish | BEARISH | eth | `bearish.webp` | contract `0xbea215…3510` (bears; not RugDollz) |
| rugdollz | RugDollz | eth | `rugdollz.webp` | contract `0x291ac379…9e36` |
| squigz | Squigz | eth | `squigz.webp` | fetched (Worker `contract-metadata`) |
| inx | INX | eth | `inx.webp` | fetched (Worker `contract-metadata`) |

Assets live under `site/src/assets/collections/`. Registry resolves via `knownCollectionLogos.js` + `logoForKnownCollection()`.

Re-fetch: `node scripts/fetch-collection-logos.mjs` (OpenSea v2; use Worker fallback when OpenSea returns 401).