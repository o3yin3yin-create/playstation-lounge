import { getSupabase } from './supabaseClient';

/**
 * The shop, in one file, once a day.
 *
 * The state row is the only place the invoices, expenses, customers, devices,
 * the menu and the shift live, and a single bad write to it is what emptied a
 * day's bills on 29 December. The nightly snapshot is the answer to that: the
 * whole document plus the append-only audit log, in a private repository, with
 * thirty days kept.
 *
 * Nothing here holds a credential: the token and the repository come from the
 * environment, and the file only ever goes to that one private repository.
 */

export const KEEP_DAYS = 30;

export interface SnapshotCounts {
  sessions: number;
  invoices: number;
  expenses: number;
  customers: number;
  devices: number;
  menuItems: number;
  games: number;
  tournaments: number;
  shiftStatus: string | null;
  shiftOpenedAt: string | null;
}

export interface BackupSnapshot {
  format: 'clash-backup/1';
  takenAt: string;
  source: { key: string; version: number | null; updatedAt: string | null };
  counts: SnapshotCounts;
  state: Record<string, unknown>;
  audit: unknown[];
  recoveryLog: unknown[];
}

/** What a reader of the backup should see at a glance, without opening it all. */
export function summarize(state: any, audit: unknown[] = [], recoveryLog: unknown[] = []): SnapshotCounts {
  const sessions = Array.isArray(state?.sessions) ? state.sessions : [];
  const shift = state?.currentShift || {};
  return {
    sessions: sessions.length,
    invoices: sessions.filter((s: any) => s && s.status === 'completed').length,
    expenses: Array.isArray(state?.expenses) ? state.expenses.length : 0,
    customers: Array.isArray(state?.customers) ? state.customers.length : 0,
    devices: Array.isArray(state?.devices) ? state.devices.length : 0,
    menuItems: Array.isArray(state?.menuItems) ? state.menuItems.length : 0,
    games: Array.isArray(state?.games) ? state.games.length : 0,
    tournaments: Array.isArray(state?.tournaments) ? state.tournaments.length : 0,
    shiftStatus: typeof shift.status === 'string' ? shift.status : null,
    shiftOpenedAt: typeof shift.openedAt === 'string' ? shift.openedAt : null,
  };
}

/** `2026-12-30` in Cairo, whatever the server's own clock is set to. */
export function cairoDay(at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
  return parts;
}

/** The days that fall outside the window and should be deleted. */
export function expiredBackups(fileNames: string[], today: string, keep = KEEP_DAYS): string[] {
  const cutoff = new Date(`${today}T00:00:00Z`).getTime() - (keep - 1) * 86_400_000;
  return fileNames.filter((name) => {
    // Daily files, and the safety copies taken before a restore.
    const match = /^(?:pre-restore-)?(\d{4}-\d{2}-\d{2})[T.]/.exec(name) || /^(\d{4}-\d{2}-\d{2})\.json$/.exec(name);
    if (!match) return false;
    return new Date(`${match[1]}T00:00:00Z`).getTime() < cutoff;
  });
}

/** Read the live row and the two logs that sit beside it. */
export async function buildSnapshot(): Promise<{ ok: true; snapshot: BackupSnapshot } | { ok: false; error: string }> {
  const sb = getSupabase();
  if (!sb) return { ok: false, error: 'SUPABASE_NOT_CONFIGURED' };

  const { data: row, error } = await sb
    .from('lounge_store')
    .select('key,version,updated_at,data')
    .eq('key', 'main_state')
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!row || !row.data) return { ok: false, error: 'no main_state row' };

  const audit = await sb.from('lounge_audit').select('id,created_at,action,entity,entity_id,label,amount,user_name,user_role').order('id');
  const recovery = await sb.from('lounge_recovery_log').select('*').order('id');

  const snapshot: BackupSnapshot = {
    format: 'clash-backup/1',
    takenAt: new Date().toISOString(),
    source: { key: row.key, version: row.version ?? null, updatedAt: row.updated_at ?? null },
    counts: summarize(row.data, audit.data || [], recovery.data || []),
    state: row.data,
    audit: audit.data || [],
    recoveryLog: recovery.error ? [] : recovery.data || [],
  };
  return { ok: true, snapshot };
}

interface GithubConfig {
  token: string;
  repo: string;
  branch: string;
}

function githubConfig(): GithubConfig | null {
  const token = (process.env.BACKUP_GITHUB_TOKEN || '').trim();
  const repo = (process.env.BACKUP_REPO || '').trim();
  if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return null;
  return { token, repo, branch: (process.env.BACKUP_BRANCH || 'main').trim() };
}

export function backupConfigured(): boolean {
  return githubConfig() !== null;
}

async function github(path: string, init: RequestInit = {}, cfg: GithubConfig): Promise<Response> {
  return fetch(`https://api.github.com/repos/${cfg.repo}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.headers || {}),
    },
    cache: 'no-store',
  });
}

/**
 * Write today's file to the private bucket, then drop whatever fell out of the
 * window. The same day is overwritten when the job runs twice, so a manual run
 * never leaves two files for one day.
 */
export async function storeSnapshot(
  snapshot: BackupSnapshot,
  day: string
): Promise<{ ok: boolean; path?: string; pruned?: string[]; error?: string }> {
  const sb = getSupabase();
  if (!sb) return { ok: false, error: 'SUPABASE_NOT_CONFIGURED' };

  const bucket = (process.env.BACKUP_BUCKET || 'clash-backups').trim();
  const path = `backups/${day}.json`;

  const { error } = await sb.storage.from(bucket).upload(path, JSON.stringify(snapshot, null, 2), {
    contentType: 'application/json',
    upsert: true,
  });
  if (error) return { ok: false, error: `storage: ${error.message}` };

  const pruned: string[] = [];
  const { data: files } = await sb.storage.from(bucket).list('backups', { limit: 1000 });
  const names = (files || []).map((f) => f.name);
  const expired = expiredBackups(names, day);
  if (expired.length) {
    const { error: removeError } = await sb.storage.from(bucket).remove(expired.map((name) => `backups/${name}`));
    if (!removeError) pruned.push(...expired);
  }

  return { ok: true, path, pruned };
}

/** Optional second home: the same file in a private repository, when a token exists. */
export async function mirrorToGithub(snapshot: BackupSnapshot, day: string): Promise<string | null> {
  const cfg = githubConfig();
  if (!cfg) return null;

  const path = `backups/${day}.json`;
  const content = Buffer.from(JSON.stringify(snapshot, null, 2), 'utf-8').toString('base64');
  const existing = await github(`/contents/${path}?ref=${encodeURIComponent(cfg.branch)}`, {}, cfg);
  const sha = existing.ok ? ((await existing.json()) as { sha?: string }).sha : undefined;

  const put = await github(
    `/contents/${path}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `backup: ${day} (version ${snapshot.source.version ?? '?'}, ${snapshot.counts.invoices} invoices)`,
        content,
        branch: cfg.branch,
        ...(sha ? { sha } : {}),
      }),
    },
    cfg
  );
  if (!put.ok) return `github ${put.status}`;

  const listing = await github(`/contents/backups?ref=${encodeURIComponent(cfg.branch)}`, {}, cfg);
  if (listing.ok) {
    const files = (await listing.json()) as { name: string; sha: string }[];
    for (const name of expiredBackups(files.map((f) => f.name), day)) {
      const file = files.find((f) => f.name === name);
      if (!file) continue;
      await github(
        `/contents/backups/${name}`,
        {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: `backup: drop ${name} (older than ${KEEP_DAYS} days)`, sha: file.sha, branch: cfg.branch }),
        },
        cfg
      );
    }
  }
  return 'ok';
}

/** One line per run, so a silent failure is visible in the app. */
export async function logBackupRun(day: string, ok: boolean, detail: string, version: number | null) {
  const sb = getSupabase();
  if (!sb) return;
  await sb.from('lounge_backup_runs').insert({ day, ok, detail: detail.slice(0, 500), version });
}
