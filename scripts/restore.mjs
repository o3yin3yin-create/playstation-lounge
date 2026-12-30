#!/usr/bin/env node
/**
 * Put a backup back.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *     node scripts/restore.mjs --file backups/2026-12-30.json --target scratch
 *
 * `scratch` writes the document to lounge_restore_test and touches nothing the
 * shop uses: that is how a backup is rehearsed. `live` writes it to the state
 * row itself, and only with --confirm, because it replaces the shop's books.
 * Either way the current state is snapshotted into the backup bucket first.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (name, fallback = null) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
};

const file = arg('file');
const target = arg('target', 'scratch');
const confirm = args.includes('--confirm');

if (!file) {
  console.error('usage: node scripts/restore.mjs --file <backup.json> [--target scratch|live] [--confirm]');
  process.exit(2);
}

const url = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
if (!url || !key) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
  process.exit(2);
}

const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

const doc = JSON.parse(fs.readFileSync(file, 'utf-8'));
if (doc.format !== 'clash-backup/1' || !doc.state || !Array.isArray(doc.state.sessions)) {
  console.error('not a clash-backup/1 file');
  process.exit(2);
}

const state = doc.state;
const sessions = state.sessions || [];
const completed = sessions.filter((s) => s.status === 'completed');
const money = completed.reduce((sum, s) => sum + (Number(s.grandTotal) || 0), 0);

console.log(`backup ${path.basename(file)} taken ${doc.takenAt}`);
console.log(
  `  ${completed.length} invoices (${money} EGP), ${sessions.length - completed.length} running, ` +
    `${(state.expenses || []).length} expenses, ${(state.customers || []).length} customers, ` +
    `${(state.devices || []).length} devices, ${(state.menuItems || []).length} menu items, ` +
    `shift ${state.currentShift?.status || '?'}`
);

// Whatever this is about to replace, keep a copy of it first.
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const current = await fetch(`${url}/rest/v1/lounge_store?key=eq.main_state&select=key,version,data`, { headers });
const currentRows = current.ok ? await current.json() : [];
if (currentRows[0]?.data) {
  const safety = {
    format: 'clash-backup/1',
    takenAt: new Date().toISOString(),
    source: { key: 'main_state', version: currentRows[0].version, updatedAt: null },
    counts: null,
    state: currentRows[0].data,
    audit: [],
    recoveryLog: [],
    note: `automatic copy taken before restoring ${path.basename(file)}`,
  };
  const upload = await fetch(`${url}/storage/v1/object/clash-backups/backups/pre-restore-${stamp}.json`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'x-upsert': 'true' },
    body: JSON.stringify(safety, null, 2),
  });
  console.log(`  pre-restore copy: ${upload.ok ? 'saved' : `failed (${upload.status})`}`);
}

if (target === 'scratch') {
  const res = await fetch(`${url}/rest/v1/lounge_restore_test`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=representation' },
    body: JSON.stringify({
      label: `restore-${stamp}`,
      version: doc.source?.version ?? null,
      data: state,
      audit: doc.audit || [],
    }),
  });
  if (!res.ok) {
    console.error('scratch restore failed:', res.status, await res.text());
    process.exit(1);
  }
  const [row] = await res.json();
  console.log(`restored into lounge_restore_test row ${row.id} — nothing the shop uses was touched`);
  process.exit(0);
}

if (target !== 'live') {
  console.error('target must be scratch or live');
  process.exit(2);
}
if (!confirm) {
  console.error('refusing: --target live replaces the shop’s books. Pass --confirm.');
  process.exit(3);
}

const nextVersion = (Number(currentRows[0]?.version) || 0) + 1;
const res = await fetch(`${url}/rest/v1/lounge_store?key=eq.main_state`, {
  method: 'PATCH',
  headers: { ...headers, Prefer: 'return=representation' },
  body: JSON.stringify({
    data: {
      ...state,
      version: nextVersion,
      resetEpoch: (Number(state.resetEpoch) || 0) + 1,
      resetAt: new Date().toISOString(),
    },
    version: nextVersion,
    updated_at: new Date().toISOString(),
  }),
});
if (!res.ok) {
  console.error('live restore failed:', res.status, await res.text());
  process.exit(1);
}
console.log(`live state replaced from the backup; version is now ${nextVersion}`);
