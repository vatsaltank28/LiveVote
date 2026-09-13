/**
 * LiveVote System Constants & Utility Helpers
 */

// Characters excluding ambiguous characters: 0, O, 1, I, l
export const ROOM_CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generate a clean 6-character room code excluding 0, O, 1, I, l
 */
export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    const randomIndex = Math.floor(Math.random() * ROOM_CODE_CHARS.length);
    code += ROOM_CODE_CHARS[randomIndex];
  }
  return code;
}

/**
 * Sanitize user entered code: uppercase, trim, remove non-allowed chars
 */
export function sanitizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

/**
 * Generate a reliable UUID for client-side participant ID
 */
export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export const SCORE_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Below Avg',
  4: 'Passing',
  5: 'Average',
  6: 'Competent',
  7: 'Good',
  8: 'Very Good',
  9: 'Excellent',
  10: 'Masterful',
};

export const LOCAL_STORAGE_KEYS = {
  SESSION_PREFIX: 'livevote_session_',
  SUPABASE_CONFIG: 'livevote_supabase_config',
  RECENT_ROOMS: 'livevote_recent_rooms',
};
