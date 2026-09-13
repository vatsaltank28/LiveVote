/**
 * Supabase Client initialization and helpers
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getStoredSupabaseConfig } from './storage.ts';

// Check environment variables first, then localStorage config
export function getSupabaseCredentials(): { url: string; anonKey: string } | null {
  // Direct static references so Vite / Vercel bundler reliably inlines them at build time
  const envUrl =
    import.meta.env.VITE_SUPABASE_URL ||
    (typeof process !== 'undefined' ? process.env?.VITE_SUPABASE_URL : undefined);

  // VITE_SUPABASE_PUBLISHABLE_KEY is primary; VITE_SUPABASE_ANON_KEY is the immediate fallback
  const envKey =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    (typeof process !== 'undefined'
      ? process.env?.VITE_SUPABASE_PUBLISHABLE_KEY || process.env?.VITE_SUPABASE_ANON_KEY
      : undefined);

  if (
    envUrl &&
    envKey &&
    !envUrl.includes('your-project') &&
    !envKey.includes('your-publishable-key') &&
    !envKey.includes('your-anon-key')
  ) {
    return { url: envUrl, anonKey: envKey };
  }

  const stored = getStoredSupabaseConfig();
  if (stored && stored.url && stored.anonKey) {
    return stored;
  }

  return null;
}

export function isSupabaseAvailable(): boolean {
  return getSupabaseCredentials() !== null;
}

let cachedClient: SupabaseClient | null = null;
let currentParticipantHeader: string | null = null;

export function getSupabaseClient(participantId?: string): SupabaseClient | null {
  const creds = getSupabaseCredentials();
  if (!creds) return null;

  if (cachedClient && currentParticipantHeader === (participantId || null)) {
    return cachedClient;
  }

  try {
    const headers: Record<string, string> = {};
    if (participantId) {
      headers['x-participant-id'] = participantId;
    }

    cachedClient = createClient(creds.url, creds.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        headers,
      },
    });
    currentParticipantHeader = participantId || null;
    return cachedClient;
  } catch (err) {
    console.error('Error creating Supabase client:', err);
    return null;
  }
}
