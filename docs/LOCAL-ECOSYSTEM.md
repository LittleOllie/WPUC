# Little Ollie — local ecosystem

## Quick start (recommended)

From the **Little Ollie Ecosystem** workspace in Cursor:

1. **Terminal → Run Task…** → **START LITTLE OLLIE ECOSYSTEM (one command)**  
   or run:

   ```bash
   cd "/Volumes/Simon's HD/CURSOR PORJECTS/little-ollie-labs"
   node scripts/ecosystem-dev.mjs
   ```

The script starts or skips each service if its port is already in use. It does **not** run migrations, `docker compose down -v`, or backups.

## URLs

| Service | URL |
|--------|-----|
| Little Ollie Labs | http://127.0.0.1:5199/ |
| Founder HQ (Labs Admin) | http://127.0.0.1:5201/ |
| Little Ollie Chapters | http://127.0.0.1:5202/ |
| Little Ollie World | http://127.0.0.1:5173/ |
| Genesis Founder Admin (fallback) | http://127.0.0.1:5173/admin/founders |
| Founder API | http://127.0.0.1:8787/ |

## Individual commands

**PostgreSQL** (holder-app):

```bash
cd "/Users/kirstanearl/LOCC - GENESIS/holder-app"
docker compose up -d
```

**Founder API + World:**

```bash
npm run founder:dev
```

Requires `APP_TRUSTED_ORIGINS=http://127.0.0.1:5201` in `holder-app/.env` for Labs Founder HQ login.

**Labs site:**

```bash
cd "/Volumes/Simon's HD/CURSOR PORJECTS/little-ollie-labs"
npx --yes serve -l 5199 .
```

**Founder HQ:**

```bash
cd "/Volumes/Simon's HD/CURSOR PORJECTS/little-ollie-labs/founder-admin"
npm install
npm run dev
```

**Little Ollie Chapters (public landing):**

```bash
cd "/Volumes/Simon's HD/CURSOR PORJECTS/little-ollie-labs/chapters"
npm install
npm run dev
```

## Cursor compound task

**Run Task → START LITTLE OLLIE ECOSYSTEM** runs PostgreSQL, then World+API, then Labs, then Founder HQ in sequence (see `little-ollie-labs/.vscode/tasks.json`). Skip tasks for services that are already running if you prefer manual control.

## Status checks

```bash
cd "/Users/kirstanearl/LOCC - GENESIS/holder-app"
npm run founder:status
npm run founder:backup
npm run db:backup
```

## Eligible NFT collections

Collections are defined in **holder-app** `server/src/config/eligibleCollections.config.ts` and synced with `npm run collections:sync`. Founder HQ shows a read-only catalogue. See `holder-app/docs/ELIGIBLE-COLLECTIONS.md`.

## Genesis Admin fallback

Little Ollie World still serves **Genesis Founder Admin** at `/admin/founders` against the same API and database. **Founder HQ** (port 5201) is the canonical Admin for new Chapter configuration and collection management. When Simon approves, Genesis Admin can be retired or redirected to Founder HQ; do not remove the fallback until then.