# Clash - PlayStation Lounge & Cafe

A single Next.js app that runs a PlayStation lounge: consoles and timed sessions,
cafe orders billed to the same session, one invoice at checkout, plus expenses,
cashier shifts, maintenance, a game library and tournaments. Staff use `/admin`,
players see the read-only screens at `/`.

## Run it locally

```bash
npm install
cp .env.example .env.local   # fill in the values you need
npm run dev                  # http://localhost:3000
npm run build                # production build
```

Without any environment variables the app runs entirely from the local file
store in `data/` and still works; that is the offline fallback.

## Environment variables

All of them are optional for local work and required for production. See
`.env.example` for the full list.

| Variable | What it does |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side key. Required before you lock down RLS |
| `ADMIN_PASSWORD` | Cashier/Admin passcode. Wins over the one stored in the app |
| `IT_PASSWORD` | IT Master passcode. Wins over the one stored in the app |
| `AUTH_SIGNING_SECRET` | Signs the session cookie. 32+ random characters |

## Data and backups

- `data/lounge-db.json` is the local store, with a daily snapshot in
  `data/backups/` and monthly archives in `data/archives/`.
- When Supabase is configured the same state is mirrored there.
- Staff can download a full JSON backup from Finance -> Export Reports. That copy
  lives on the cashier's device and needs no cloud.

## Security

Read [docs/SECURITY-SETUP.md](docs/SECURITY-SETUP.md) before deploying: it lists
the host-side steps (passcodes, signing secret, RLS) and explains what is still
in the git history.

## Branches

`main` is what deploys. Work in progress belongs on a branch and is merged only
after the owner approves the deploy.
