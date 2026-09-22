/**
 * LocalStorage persistence for LiveVote participant sessions & reconnect handling
 */
import { generateUUID, LOCAL_STORAGE_KEYS } from './constants.ts';
import type { UserSession } from '../types.ts';

export function getOrCreateParticipantId(roomId: string): string {
  const key = `${LOCAL_STORAGE_KEYS.SESSION_PREFIX}${roomId}_pid`;
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const newId = generateUUID();
    localStorage.setItem(key, newId);
    return newId;
  } catch {
    return generateUUID();
  }
}

export function saveUserSession(session: UserSession): void {
  try {
    const key = `${LOCAL_STORAGE_KEYS.SESSION_PREFIX}${session.roomId}`;
    localStorage.setItem(key, JSON.stringify(session));

    // Also track in recent rooms list
    const recentKey = LOCAL_STORAGE_KEYS.RECENT_ROOMS;
    const recentsRaw = localStorage.getItem(recentKey);
    const recents: UserSession[] = recentsRaw ? JSON.parse(recentsRaw) : [];
    const filtered = recents.filter((r) => r.roomId !== session.roomId);
    filtered.unshift(session);
    localStorage.setItem(recentKey, JSON.stringify(filtered.slice(0, 5)));
  } catch (err) {
    console.warn('Failed to save session to localStorage', err);
  }
}

export function loadUserSession(roomId?: string): UserSession | null {
  try {
    if (roomId) {
      const key = `${LOCAL_STORAGE_KEYS.SESSION_PREFIX}${roomId}`;
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw) as UserSession;
    }
    const recents = getRecentSessions();
    if (recents && recents.length > 0) {
      return recents[0];
    }
    return null;
  } catch {
    return null;
  }
}

export function getRecentSessions(): UserSession[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEYS.RECENT_ROOMS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function clearUserSession(roomId: string): void {
  try {
    localStorage.removeItem(`${LOCAL_STORAGE_KEYS.SESSION_PREFIX}${roomId}`);
    localStorage.removeItem(`${LOCAL_STORAGE_KEYS.SESSION_PREFIX}${roomId}_pid`);
  } catch (err) {
    console.warn('Failed to clear session', err);
  }
}

export function recordLocalVote(presenterId: string, score: number): void {
  try {
    localStorage.setItem(`livevote_v_${presenterId}`, score.toString());
  } catch {
    // Ignore storage issues
  }
}

export function getLocalVote(presenterId: string): number | null {
  try {
    const raw = localStorage.getItem(`livevote_v_${presenterId}`);
    return raw ? parseInt(raw, 10) : null;
  } catch {
    return null;
  }
}

export function getStoredSupabaseConfig(): { url: string; anonKey: string } | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEYS.SUPABASE_CONFIG);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveStoredSupabaseConfig(url: string, anonKey: string): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEYS.SUPABASE_CONFIG, JSON.stringify({ url, anonKey }));
  } catch (err) {
    console.warn('Failed to save Supabase config', err);
  }
}

export function clearStoredSupabaseConfig(): void {
  try {
    localStorage.removeItem(LOCAL_STORAGE_KEYS.SUPABASE_CONFIG);
  } catch (err) {
    console.warn('Failed to clear Supabase config', err);
  }
}
