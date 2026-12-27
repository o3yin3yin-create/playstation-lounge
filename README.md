# Clash — PlayStation Lounge & Cafe

Operations app for a PlayStation lounge: consoles, timed sessions, cafe orders, tournaments, loyalty customers, shifts and the cash drawer. It is offline-first (the cashier can keep working when the network drops) and every write is stored in Supabase, so nothing is lost when a server instance is recycled.

## Stack

- Next.js 14 (App Router) + React + Tailwind
- Supabase (Postgres) as the durable store
- No client-side database: the browser talks to the app's own API routes

## Running it locally

```bash
npm install
npm run dev                  # http://localhost:3000
npm test                     # vitest: billing, drawer, patch merge
npm run build                # production build
```

Without Supabase variables the app still runs: state lives in `data/lounge-db.json` on the machine plus the browser's localStorage. That mode is for development only.

## Environment variables

| Variable | Required | What it does |
| --- | --- | --- |
| `SUPABASE_URL` | production | Supabase project URL, e.g. `https://<ref>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | production | Server-side key used by the API routes. Never exposed to the browser. |
| `ADMIN_PASSWORD` | production | Pins the admin passcode (stored as a salted scrypt hash). |
| `IT_PASSWORD` | production | Pins the IT / super-admin passcode. |
| `AUTH_SIGNING_SECRET` | production | Signing key for the session cookie. Without it sessions do not survive a restart. |

## Data model in Supabase

| Table | Shape | Purpose |
| --- | --- | --- |
| `lounge_store` | one row, `key='main_state'`, `data` jsonb, `version` bigint | The live state. `version` is the compare-and-set guard. |
| `lounge_backups` | `day`, `data`, `created_at` | One snapshot per day, plus any "backup now" snapshot. |
| `lounge_archives` | `month` (`YYYY-MM`), `data` jsonb, `updated_at` | Closed sessions and expenses older than the retention window. |

### How writes work

1. The browser diffs its state against the last state the server acknowledged and posts only the difference: `{ patch, baseVersion }`.
2. The server re-reads the newest row, merges the patch by `id` (arrays) or by field (`settings`, `currentShift`), applies explicit `deleted` ids, and writes with `version = cloud.version + 1` only if the row is still older (compare-and-set).
3. If the version moved, the server re-reads and re-applies the patch once. A concurrent write from another device is merged, not overwritten.
4. A failed write returns HTTP 503 and is logged; the client shows the app as offline instead of pretending the save worked.

Deletions are explicit: an item missing from a patch is untouched, and only an id listed in `patch.deleted` is removed. There is no permanent tombstone, so re-adding a deleted item has to come as an explicit change from a client.

### Retention and archives

Records older than three full months plus the current month move into `lounge_archives` (one row per month) and only then leave the live state. If the archive write fails, nothing is pruned. Read them back with:

```bash
GET /api/admin/archive                # -> { months: ["2026-09", ...] }
GET /api/admin/archive?month=2026-09  # -> { month, sessions, expenses }
```

## Endpoints

| Endpoint | Method | Who | What |
| --- | --- | --- | --- |
| `/api/lounge` | GET | anyone (guests get a scrubbed view) | current state |
| `/api/lounge` | POST | admin / IT | patch or full-state write |
| `/api/admin/backup` | POST | admin / IT | immediate snapshot into `lounge_backups` |
| `/api/admin/archive` | GET | admin / IT | list archived months / read one month |

## Deploying

Deploys to Vercel from `main`. Set the five variables above in the project settings, then push. Tables and RLS come from `supabase-setup.sql` and `supabase-rls.sql` in the repository root; RLS is on with no public policies, so only the service-role key used by the server can read or write.

Health check after a deploy: `/`, `/admin` and `/admin/finance` must return 200, and `POST /api/admin/backup` must answer 401 without a session (that proves the route is deployed).
