# Security setup - what changed and what only you can do

The repository is public, so anything committed to it is public too. This branch
moves every credential out of the code and makes the server the authority for
money. A few steps need your own accounts (Vercel, Supabase) and cannot be done
from the code.

## 1. What this branch changed

| Before | Now |
| --- | --- |
| `.env` committed with the Supabase URL and keys | `.env` is untracked and git-ignored, `.env.example` documents every variable |
| `data/.security-secret` (the cookie signing key) committed | Deleted. The key comes from `AUTH_SIGNING_SECRET`; the hard-coded fallback string is gone |
| `data/lounge-db.json` (real business data) committed | Untracked and git-ignored |
| `admin123` / `3Yin-3Yin` written in `src/lib/calculations.ts` and returned to the browser for the IT panel | Passcodes come from `ADMIN_PASSWORD` / `IT_PASSWORD`, are stored only as salted scrypt hashes, and are never sent to any screen |
| Session cookie signed with a key that is in the repo (anyone could mint an admin token) | Signed with a secret from the environment |
| Closed invoice totals taken from the browser as-is | Recomputed on the server from the session's own start/end time, hourly rate and orders; the order prices are re-read from the menu |
| Supabase tables open to the anon key (`using (true)`) | `supabase-rls.sql` locks them so only the service role can read or write |
| Guest/customer screens received the full state (customer phone numbers, expenses, cashier name) | Guests get a scrubbed copy: no customer contact details, no expenses, no shift cash |

## 2. Steps only you can do

Do them in this order. The site keeps working between steps.

1. **Vercel -> Settings -> Environment Variables.** Add:
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (Supabase -> Project Settings -> API).
   - `ADMIN_PASSWORD` and `IT_PASSWORD`: new passcodes you choose. Do not reuse
     `admin123` or `3Yin-3Yin`; both are in the public git history forever.
   - `AUTH_SIGNING_SECRET`: `openssl rand -hex 32`.
2. **Redeploy** so the new variables are picked up.
3. **Run `supabase-rls.sql`** in the Supabase SQL Editor. Only do this after step
   2: with RLS locked and no service role key, the app cannot reach the database
   and would fall back to the local file store.
4. **Rotate the Supabase API keys** (Supabase -> Settings -> API -> rotate).
   The old anon key is in the git history.
5. **Log in once as IT** and confirm the Admin passcode still works, then log out.

## 3. What is still exposed in git history

Removing a file from tracking does not remove it from history. Treat all of this
as compromised and rotated, not just deleted:

- `data/.security-secret` -> rotating `AUTH_SIGNING_SECRET` invalidates every
  token signed with the old key. Old admin cookies stop working.
- `data/lounge-db.json` -> contains sessions, customer names and phone numbers.
  Anyone who can read the repository history can read that data.
- `.env` -> the publishable/anon key. Rotating it in step 4 is what closes it.

If you need the history itself cleaned (not just the secrets rotated), that is a
separate rewrite of the repository (`git filter-repo`) plus a force push, and it
should be a deliberate decision.

## 4. How the app behaves now

- **Offline first.** Every action (open a session, add an order, close a bill)
  is computed and saved on the cashier's device immediately. Nothing waits for
  the network. The session cookie is not needed to keep operating.
- **One calculation, two places.** `finalizeSessionTotals()` in
  `src/lib/calculations.ts` is the only place a bill is calculated. The cashier's
  device runs it to print and charge; the server runs the same function on the
  same inputs when the sync arrives.
- **If the two disagree** by more than 2 EGP, the server keeps its own figures,
  returns `TOTAL_MISMATCH_CORRECTED`, and the till adopts the server's numbers
  and shows a warning. The invoice is not lost, and the money on the books is the
  server's number, not the browser's.
- **Backups.** The server keeps a daily snapshot plus monthly archives. The
  cashier also has "Download full backup (JSON)" in Finance -> Export Reports,
  which saves the whole state on that device with no cloud involved.
