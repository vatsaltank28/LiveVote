/**
 * Supabase Client initialization and helpers
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getStoredSupabaseConfig } from './storage.ts';

// Check environment variables first, then localStorage config
export function getSupabaseCredentials(): { url: string; anonKey: string } | null {
  const env = (import.meta as any).env || {};
  const envUrl = env.VITE_SUPABASE_URL;
  const envKey = env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (envUrl && envKey && !envUrl.includes('your-project') && !envKey.includes('your-anon-key')) {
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
