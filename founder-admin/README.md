# Little Ollie Founder HQ (Labs)

Local Founder Admin for the Little Ollie Chapters programme. This Vite app talks to the shared Founder API on port **8787** through a development proxy.

## Source of truth (transitional)

- **UI:** `founder-admin/` in Little Ollie Labs (this package).
- **API & data:** `holder-app/server` in Little Ollie World / Genesis.
- After Simon approves cutover, Genesis may import from or link to this package instead of `holder-app/src/pages/admin/FounderAdminPage.tsx`.

## Run locally

1. Start PostgreSQL and the Founder API (from `holder-app`):

   ```bash
   npm run founder:dev
   ```

   Ensure `holder-app/.env` includes:

   `APP_TRUSTED_ORIGINS=http://127.0.0.1:5201`

2. In this folder:

   ```bash
   npm install
   npm run dev
   ```

3. Open [http://127.0.0.1:5201/](http://127.0.0.1:5201/)

Genesis Admin remains at [http://127.0.0.1:5173/admin/founders](http://127.0.0.1:5173/admin/founders) until cutover.