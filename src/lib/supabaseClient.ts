import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Server-side Supabase client.
 *
 * No project URL or key is hard-coded: the repository is public, so both come
 * from the environment. Only server code imports this module, which is why the
 * service role key can be used here without ever reaching the browser.
 */

const supabaseUrl = (
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  ''
).trim();

const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

const fallbackKey = (
  process.env.SUPABASE_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  ''
).trim();

const supabaseKey = serviceRoleKey || fallbackKey;

export const usingServiceRoleKey = !!serviceRoleKey;

if (supabaseUrl && supabaseKey && !serviceRoleKey) {
  console.warn(
    '[supabase] No SUPABASE_SERVICE_ROLE_KEY set; falling back to a publishable key. The cloud database only works this way while the tables are open to the anon role. Set SUPABASE_SERVICE_ROLE_KEY before locking down RLS.'
  );
}

let client: SupabaseClient | null = null;

if (supabaseUrl && supabaseKey) {
  try {
    client = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
      // The framework caches GET fetches by URL, which froze a table read at the
      // rows it had the first time it was asked: new audit rows existed in the
      // database and never appeared in the app. Every database call here is a
      // live read, so none of them may be served from a cache.
      global: {
        fetch: (input: any, init?: any) =>
          fetch(input, { ...(init || {}), cache: 'no-store' }),
      },
    });
  } catch (err) {
    console.error('Failed to initialize Supabase client:', err);
  }
}

export function getSupabase(): SupabaseClient | null {
  return client;
}

export function isSupabaseConfigured(): boolean {
  return !!client;
}
