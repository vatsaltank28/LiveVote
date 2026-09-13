/**
 * LiveVote Database and Realtime Synchronization Layer
 *
 * Implements real-time synchronization using Supabase (when credentials are provided)
 * or local multi-tab BroadcastChannel & cross-window sync for instant sandbox testing.
 */

import { getSupabaseClient, isSupabaseAvailable } from './supabase.ts';
import { generateRoomCode, generateUUID, sanitizeRoomCode } from './constants.ts';
import { recordLocalVote, getLocalVote } from './storage.ts';
import type {
  Room,
  Participant,
  Presenter,
  Vote,
  VoteProgress,
  LeaderboardItem,
  BackendStatus,
} from '../types.ts';

// -----------------------------------------------------------------------------
// In-Memory / LocalStorage State Fallback Store (for offline & multi-tab preview)
// -----------------------------------------------------------------------------
interface LocalStoreData {
  rooms: Record<string, Room>;
  participants: Record<string, Participant[]>;
  presenters: Record<string, Presenter[]>;
  votes: Record<string, Vote[]>; // keyed by presenter_id
}

const LOCAL_STORE_KEY = 'livevote_local_db_v1';

function loadLocalStore(): LocalStoreData {
  try {
    const raw = localStorage.getItem(LOCAL_STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Ignore error
  }
  return { rooms: {}, participants: {}, presenters: {}, votes: {} };
}

function saveLocalStore(data: LocalStoreData): void {
  try {
    localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('Failed to save to local store', err);
  }
}

// Global broadcast dispatcher for multi-window / multi-tab live sync
type ChannelMessage =
  | { type: 'ROOM_UPDATE'; room: Room }
  | { type: 'PARTICIPANTS_UPDATE'; participants: Participant[] }
  | { type: 'PRESENTERS_UPDATE'; presenters: Presenter[] }
  | { type: 'VOTE_SUBMITTED'; presenterId: string; participantId: string; totalVotes: number }
  | { type: 'PARTICIPANT_KICKED'; participantId: string }
  | { type: 'PARTICIPANT_LEFT'; participantId: string; displayName?: string }
  | { type: 'COUNTDOWN_START'; count: number };

const localChannels: Record<string, BroadcastChannel> = {};

function getLocalChannel(roomId: string): BroadcastChannel | null {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return null;
  if (!localChannels[roomId]) {
    localChannels[roomId] = new BroadcastChannel(`livevote_bc_${roomId}`);
  }
  return localChannels[roomId];
}

function broadcastLocal(roomId: string, message: ChannelMessage) {
  const channel = getLocalChannel(roomId);
  if (channel) {
    try {
      channel.postMessage(message);
    } catch {
      // Ignore broadcast errors
    }
  }
}

// -----------------------------------------------------------------------------
// Core Database APIs
// -----------------------------------------------------------------------------

export async function checkBackendStatus(): Promise<BackendStatus> {
  const hasSupabase = isSupabaseAvailable();
  if (hasSupabase) {
    const client = getSupabaseClient();
    if (client) {
      try {
        const { error } = await client.from('rooms').select('id').limit(1);
        if (!error) {
          return {
            mode: 'supabase',
            connected: true,
            supabaseConfigured: true,
          };
        } else {
          const isPermError = error.code === '42501';
          return {
            mode: 'supabase',
            connected: false,
            error: isPermError
              ? 'Database permission denied (42501): Please run the GRANT statements in Supabase SQL Editor (Click Database Settings for 1-click script)'
              : error.message,
            supabaseConfigured: true,
          };
        }
      } catch (err: any) {
        return {
          mode: 'supabase',
          connected: false,
          error: err?.message || 'Connection failed',
          supabaseConfigured: true,
        };
      }
    }
  }

  return {
    mode: 'local_channel',
    connected: true,
    supabaseConfigured: false,
  };
}

/**
 * Host creates a room: generates a unique code, saves host participant
 * Enforces real Supabase database insertion when Supabase is configured.
 */
export async function createRoom(hostName: string): Promise<{ room: Room; participant: Participant }> {
  const hostParticipantId = generateUUID();
  const roomId = generateUUID();
  const code = generateRoomCode();
  const now = new Date().toISOString();

  const client = getSupabaseClient(hostParticipantId);

  if (client) {
    // 1. Insert room into Supabase rooms table
    const { data: roomData, error: roomError } = await client
      .from('rooms')
      .insert({
        id: roomId,
        code,
        host_participant_id: hostParticipantId,
        status: 'active',
        voting_open: false,
        created_at: now,
      })
      .select()
      .single();

    if (roomError) {
      console.error('Supabase room insert failed:', roomError);
      if (roomError.code === '42501') {
        throw new Error(
          'Database permission denied (42501): Table privileges missing for anonymous role in Supabase. Please open Database Settings below and copy the 1-click GRANT script into Supabase SQL Editor.'
        );
      }
      throw new Error(`Failed to create room in database: ${roomError.message}`);
    }

    // 2. Insert host participant into Supabase participants table
    const { data: partData, error: partError } = await client
      .from('participants')
      .insert({
        id: hostParticipantId,
        room_id: roomId,
        display_name: hostName.trim() || 'Professor',
        is_host: true,
        joined_at: now,
      })
      .select()
      .single();

    if (partError) {
      console.error('Supabase participant insert failed:', partError);
      throw new Error(`Room created (${code}) but host registration failed: ${partError.message}`);
    }

    return { room: roomData, participant: partData };
  }

  // Local fallback (Only used when Supabase credentials are not provided)
  const store = loadLocalStore();
  const newRoom: Room = {
    id: roomId,
    code,
    host_participant_id: hostParticipantId,
    status: 'active',
    current_presenter_id: null,
    voting_open: false,
    created_at: now,
    ended_at: null,
  };

  const newParticipant: Participant = {
    id: hostParticipantId,
    room_id: roomId,
    display_name: hostName.trim() || 'Professor',
    is_host: true,
    joined_at: now,
  };

  store.rooms[roomId] = newRoom;
  store.participants[roomId] = [newParticipant];
  store.presenters[roomId] = [];
  store.votes = store.votes || {};
  saveLocalStore(store);

  broadcastLocal(roomId, { type: 'ROOM_UPDATE', room: newRoom });
  broadcastLocal(roomId, { type: 'PARTICIPANTS_UPDATE', participants: [newParticipant] });

  return { room: newRoom, participant: newParticipant };
}

/**
 * Find active room by 6-character code
 * Hits the actual Supabase database table every time, from any device.
 */
export async function findRoomByCode(code: string): Promise<Room | null> {
  const cleanCode = sanitizeRoomCode(code);
  if (cleanCode.length !== 6) return null;

  const client = getSupabaseClient();
  if (client) {
    const { data, error } = await client
      .from('rooms')
      .select('*')
      .eq('code', cleanCode)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('Supabase findRoomByCode query error:', error);
      if (error.code === '42501') {
        throw new Error(
          'Database permission denied (42501): Please grant SELECT access to anon in Supabase SQL Editor.'
        );
      }
      throw new Error(`Database error finding room: ${error.message}`);
    }
    return data || null;
  }

  // Local fallback ONLY when Supabase is completely unconfigured
  const store = loadLocalStore();
  const room = Object.values(store.rooms).find((r) => r.code === cleanCode);
  return room || null;
}

/**
 * Get room by ID
 */
export async function getRoom(roomId: string): Promise<Room | null> {
  const client = getSupabaseClient();
  if (client) {
    const { data, error } = await client.from('rooms').select('*').eq('id', roomId).maybeSingle();
    if (error) {
      console.error('Supabase getRoom error:', error);
      return null;
    }
    return data || null;
  }

  const store = loadLocalStore();
  return store.rooms[roomId] || null;
}

/**
 * Join an existing room with display name and client participant ID (reconnect-safe)
 */
export async function joinRoom(
  roomId: string,
  displayName: string,
  existingParticipantId?: string
): Promise<Participant> {
  const participantId = existingParticipantId || generateUUID();
  const now = new Date().toISOString();
  const cleanName = displayName.trim() || 'Student';
  const client = getSupabaseClient(participantId);

  if (client) {
    // Check if participant already exists in room
    const { data: existing } = await client
      .from('participants')
      .select('*')
      .eq('room_id', roomId)
      .eq('id', participantId)
      .maybeSingle();

    if (existing) {
      // Update display name if changed
      if (existing.display_name !== cleanName && cleanName) {
        const { data: updated } = await client
          .from('participants')
          .update({ display_name: cleanName })
          .eq('id', participantId)
          .select()
          .single();
        return updated || existing;
      }
      return existing;
    }

    // Check if room's host_participant_id matches
    const { data: roomData } = await client.from('rooms').select('host_participant_id').eq('id', roomId).maybeSingle();
    const isHost = roomData?.host_participant_id === participantId;

    const { data, error } = await client
      .from('participants')
      .insert({
        id: participantId,
        room_id: roomId,
        display_name: cleanName,
        is_host: isHost,
        joined_at: now,
      })
      .select()
      .single();

    if (error) {
      console.error('Supabase joinRoom error:', error);
      if (error.code === '42501') {
        throw new Error(
          'Database permission denied (42501): Participants table needs INSERT permission in Supabase.'
        );
      }
      throw new Error(`Failed to join room: ${error.message}`);
    }
    return data;
  }

  // Local fallback ONLY when Supabase not configured
  const store = loadLocalStore();
  const list = store.participants[roomId] || [];
  const existing = list.find((p) => p.id === participantId);

  if (existing) {
    if (cleanName) {
      existing.display_name = cleanName;
      saveLocalStore(store);
      broadcastLocal(roomId, { type: 'PARTICIPANTS_UPDATE', participants: list });
    }
    return existing;
  }

  const room = store.rooms[roomId];
  const isHost = room ? room.host_participant_id === participantId : false;

  const newPart: Participant = {
    id: participantId,
    room_id: roomId,
    display_name: cleanName,
    is_host: isHost,
    joined_at: now,
  };

  list.push(newPart);
  store.participants[roomId] = list;
  saveLocalStore(store);

  broadcastLocal(roomId, { type: 'PARTICIPANTS_UPDATE', participants: list });
  return newPart;
}

/**
 * Fetch all participants in a room
 */
export async function getParticipants(roomId: string): Promise<Participant[]> {
  const client = getSupabaseClient();
  if (client) {
    const { data, error } = await client
      .from('participants')
      .select('*')
      .eq('room_id', roomId)
      .order('joined_at', { ascending: true });
    if (!error && data) return data;
    if (error) console.error('Supabase getParticipants error:', error);
    return [];
  }

  const store = loadLocalStore();
  return store.participants[roomId] || [];
}

/**
 * Fetch all presenters for a room
 */
export async function getPresenters(roomId: string): Promise<Presenter[]> {
  const client = getSupabaseClient();
  if (client) {
    const { data, error } = await client
      .from('presenters')
      .select('*')
      .eq('room_id', roomId)
      .order('order_index', { ascending: true });
    if (!error && data) return data;
    if (error) console.error('Supabase getPresenters error:', error);
    return [];
  }

  const store = loadLocalStore();
  return store.presenters[roomId] || [];
}

/**
 * Host adds a presenter to the room's roster
 */
export async function addPresenter(roomId: string, name: string): Promise<Presenter> {
  const presenterId = generateUUID();
  const presenters = await getPresenters(roomId);
  const nextOrder = presenters.length;
  const now = new Date().toISOString();
  const cleanName = name.trim();

  const client = getSupabaseClient();
  if (client) {
    const { data, error } = await client
      .from('presenters')
      .insert({
        id: presenterId,
        room_id: roomId,
        name: cleanName,
        order_index: nextOrder,
        created_at: now,
      })
      .select()
      .single();

    if (error) {
      console.error('Supabase addPresenter error:', error);
      throw new Error(`Failed to add presenter: ${error.message}`);
    }
    return data;
  }

  // Local fallback
  const store = loadLocalStore();
  const list = store.presenters[roomId] || [];
  const newPres: Presenter = {
    id: presenterId,
    room_id: roomId,
    name: cleanName,
    order_index: list.length,
    revealed_at: null,
    voting_opened_at: null,
    locked_at: null,
    total_score: null,
    average_score: null,
    created_at: now,
  };

  list.push(newPres);
  store.presenters[roomId] = list;
  saveLocalStore(store);

  broadcastLocal(roomId, { type: 'PRESENTERS_UPDATE', presenters: list });
  return newPres;
}

/**
 * Host manually enters presenter name in real-time and reveals them on stage immediately
 */
export async function createAndRevealPresenter(roomId: string, name: string): Promise<Presenter> {
  const presenter = await addPresenter(roomId, name);
  await revealPresenter(roomId, presenter.id);
  return presenter;
}

/**
 * Host reveals a presenter: broadcasts name immediately, voting remains false
 */
export async function revealPresenter(roomId: string, presenterId: string): Promise<void> {
  const now = new Date().toISOString();
  const client = getSupabaseClient();

  if (client) {
    try {
      // 1. Update presenter revealed_at
      await client
        .from('presenters')
        .update({ revealed_at: now })
        .eq('id', presenterId)
        .is('revealed_at', null);

      // 2. Update room current_presenter_id, set voting_open = false
      await client
        .from('rooms')
        .update({
          current_presenter_id: presenterId,
          voting_open: false,
        })
        .eq('id', roomId);

      return;
    } catch (err) {
      console.warn('Supabase revealPresenter error:', err);
    }
  }

  // Local fallback
  const store = loadLocalStore();
  const room = store.rooms[roomId];
  const list = store.presenters[roomId] || [];
  const target = list.find((p) => p.id === presenterId);

  if (room && target) {
    if (!target.revealed_at) {
      target.revealed_at = now;
    }
    room.current_presenter_id = presenterId;
    room.voting_open = false;

    saveLocalStore(store);
    broadcastLocal(roomId, { type: 'ROOM_UPDATE', room });
    broadcastLocal(roomId, { type: 'PRESENTERS_UPDATE', presenters: list });
  }
}

/**
 * Host opens voting: sets room.voting_open = true, presenter.voting_opened_at = now
 */
export async function openVoting(roomId: string, presenterId: string): Promise<void> {
  const now = new Date().toISOString();
  const client = getSupabaseClient();

  if (client) {
    try {
      await client
        .from('presenters')
        .update({ voting_opened_at: now })
        .eq('id', presenterId);

      await client
        .from('rooms')
        .update({ voting_open: true })
        .eq('id', roomId);

      return;
    } catch (err) {
      console.warn('Supabase openVoting error:', err);
    }
  }

  // Local fallback
  const store = loadLocalStore();
  const room = store.rooms[roomId];
  const list = store.presenters[roomId] || [];
  const target = list.find((p) => p.id === presenterId);

  if (room && target) {
    target.voting_opened_at = target.voting_opened_at || now;
    room.voting_open = true;

    saveLocalStore(store);
    broadcastLocal(roomId, { type: 'ROOM_UPDATE', room });
    broadcastLocal(roomId, { type: 'PRESENTERS_UPDATE', presenters: list });
  }
}

/**
 * Host locks voting: sets room.voting_open = false, presenter.locked_at = now
 * Computes tally (handled by Postgres trigger in Supabase, or calculated here locally)
 */
export async function lockVoting(roomId: string, presenterId: string): Promise<void> {
  const now = new Date().toISOString();
  const client = getSupabaseClient();

  if (client) {
    try {
      // 1. Close voting on room
      await client.from('rooms').update({ voting_open: false }).eq('id', roomId);

      // 2. Set locked_at on presenter (which fires server-side Postgres trigger)
      await client
        .from('presenters')
        .update({ locked_at: now })
        .eq('id', presenterId);

      return;
    } catch (err) {
      console.warn('Supabase lockVoting error:', err);
    }
  }

  // Local fallback
  const store = loadLocalStore();
  const room = store.rooms[roomId];
  const list = store.presenters[roomId] || [];
  const target = list.find((p) => p.id === presenterId);

  if (room && target) {
    room.voting_open = false;
    target.locked_at = now;

    // Compute tally
    const votesForPres = (store.votes && store.votes[presenterId]) || [];
    const count = votesForPres.length;
    if (count > 0) {
      const sum = votesForPres.reduce((acc, v) => acc + v.score, 0);
      target.total_score = sum;
      target.average_score = Math.round((sum / count) * 100) / 100;
    } else {
      target.total_score = 0;
      target.average_score = 0;
    }

    saveLocalStore(store);
    broadcastLocal(roomId, { type: 'ROOM_UPDATE', room });
    broadcastLocal(roomId, { type: 'PRESENTERS_UPDATE', presenters: list });
  }
}

/**
 * One-tap undo last action (e.g. accidentally locked too early or opened voting)
 */
export async function undoLastAction(roomId: string, presenterId: string): Promise<void> {
  const client = getSupabaseClient();

  if (client) {
    try {
      // Check presenter lock status
      const { data: pres } = await client.from('presenters').select('*').eq('id', presenterId).single();
      if (pres?.locked_at) {
        // Re-open voting
        await client
          .from('presenters')
          .update({ locked_at: null })
          .eq('id', presenterId);
        await client
          .from('rooms')
          .update({ voting_open: true })
          .eq('id', roomId);
      } else {
        // If voting was opened accidentally, close it back to reveal-only
        await client
          .from('rooms')
          .update({ voting_open: false })
          .eq('id', roomId);
      }
      return;
    } catch (err) {
      console.warn('Supabase undo error:', err);
    }
  }

  // Local fallback
  const store = loadLocalStore();
  const room = store.rooms[roomId];
  const list = store.presenters[roomId] || [];
  const target = list.find((p) => p.id === presenterId);

  if (room && target) {
    if (target.locked_at) {
      target.locked_at = null;
      room.voting_open = true;
    } else {
      room.voting_open = false;
    }
    saveLocalStore(store);
    broadcastLocal(roomId, { type: 'ROOM_UPDATE', room });
    broadcastLocal(roomId, { type: 'PRESENTERS_UPDATE', presenters: list });
  }
}

/**
 * Student submits score (1-10) for current presenter
 * One vote per participant per presenter is enforced
 */
export async function submitVote(
  presenterId: string,
  participantId: string,
  score: number,
  roomId: string
): Promise<{ success: boolean; error?: string }> {
  if (score < 1 || score > 10) {
    return { success: false, error: 'Score must be between 1 and 10' };
  }

  // Save to client local storage for instant tab-revisit recovery
  recordLocalVote(presenterId, score);

  const client = getSupabaseClient(participantId);
  if (client) {
    try {
      const { error } = await client.from('votes').insert({
        presenter_id: presenterId,
        participant_id: participantId,
        score,
        created_at: new Date().toISOString(),
      });

      if (error) {
        // Check if duplicate
        if (error.code === '23505' || error.message.includes('unique')) {
          return { success: true }; // already submitted
        }
        throw error;
      }
      return { success: true };
    } catch (err: any) {
      console.warn('Supabase submitVote error:', err);
      // If error occurs, fall through to local fallback
    }
  }

  // Local fallback
  const store = loadLocalStore();
  store.votes = store.votes || {};
  const list = store.votes[presenterId] || [];

  const existing = list.find((v) => v.participant_id === participantId);
  if (existing) {
    return { success: true };
  }

  list.push({
    id: generateUUID(),
    presenter_id: presenterId,
    participant_id: participantId,
    score,
    created_at: new Date().toISOString(),
  });

  store.votes[presenterId] = list;
  saveLocalStore(store);

  broadcastLocal(roomId, {
    type: 'VOTE_SUBMITTED',
    presenterId,
    participantId,
    totalVotes: list.length,
  });

  return { success: true };
}

/**
 * Get live vote progress ("X of Y voted") without revealing individual scores
 */
export async function getVoteProgress(
  roomId: string,
  presenterId: string,
  participantId: string,
  onlineParticipantIds?: Set<string>
): Promise<VoteProgress> {
  const client = getSupabaseClient(participantId);

  // Check if participant has locally stored vote
  const myLocalScore = getLocalVote(presenterId);

  if (client) {
    try {
      // 1. Get eligible student count (excluding host)
      const { data: participants } = await client
        .from('participants')
        .select('id, is_host')
        .eq('room_id', roomId);

      let eligibleList = (participants || []).filter((p) => !p.is_host);
      if (onlineParticipantIds && onlineParticipantIds.size > 0) {
        eligibleList = eligibleList.filter(
          (p) => p.id === participantId || onlineParticipantIds.has(p.id)
        );
      }
      const totalEligible = eligibleList.length || 1;

      // 2. Get vote count using RPC or count query
      let votedCount = 0;
      const { data: rpcCount, error: rpcError } = await client
        .rpc('get_vote_count', { p_presenter_id: presenterId });

      if (!rpcError && typeof rpcCount === 'number') {
        votedCount = rpcCount;
      } else {
        const { count } = await client
          .from('votes')
          .select('*', { count: 'exact', head: true })
          .eq('presenter_id', presenterId);

        votedCount = count || 0;
      }

      // 3. Check if current user voted
      let hasVoted = myLocalScore !== null;
      let myScore = myLocalScore ?? undefined;

      if (!hasVoted) {
        const { data: myVote } = await client
          .from('votes')
          .select('score')
          .eq('presenter_id', presenterId)
          .eq('participant_id', participantId)
          .maybeSingle();

        if (myVote) {
          hasVoted = true;
          myScore = myVote.score;
          recordLocalVote(presenterId, myScore);
        }
      }

      // 4. Get list of participant IDs who have voted for this presenter
      let votedParticipantIds: string[] = [];
      const { data: votedRows } = await client
        .from('votes')
        .select('participant_id')
        .eq('presenter_id', presenterId);
      if (votedRows && votedRows.length > 0) {
        votedParticipantIds = votedRows.map((v) => v.participant_id);
      }

      return {
        votedCount,
        totalEligible: Math.max(totalEligible, votedCount),
        hasVoted,
        myScore,
        votedParticipantIds,
      };
    } catch (err) {
      console.warn('Supabase getVoteProgress error:', err);
    }
  }

  // Local fallback
  const store = loadLocalStore();
  const participants = store.participants[roomId] || [];
  let eligibleList = participants.filter((p) => !p.is_host);
  if (onlineParticipantIds && onlineParticipantIds.size > 0) {
    eligibleList = eligibleList.filter(
      (p) => p.id === participantId || onlineParticipantIds.has(p.id)
    );
  }
  const studentCount = eligibleList.length;
  const votes = (store.votes && store.votes[presenterId]) || [];

  const myVote = votes.find((v) => v.participant_id === participantId);
  const hasVoted = Boolean(myVote) || myLocalScore !== null;
  const myScore = myVote ? myVote.score : (myLocalScore ?? undefined);
  const votedParticipantIds = votes.map((v) => v.participant_id);

  return {
    votedCount: votes.length,
    totalEligible: Math.max(studentCount, votes.length || 1),
    hasVoted,
    myScore,
    votedParticipantIds,
  };
}

/**
 * Host kicks a participant from the room
 */
export async function kickParticipant(roomId: string, participantId: string): Promise<void> {
  const client = getSupabaseClient();
  if (client) {
    try {
      await client.from('participants').delete().eq('id', participantId);
    } catch (err) {
      console.warn('Supabase kickParticipant error:', err);
    }
  }

  const store = loadLocalStore();
  if (store.participants[roomId]) {
    store.participants[roomId] = store.participants[roomId].filter((p) => p.id !== participantId);
    saveLocalStore(store);
    broadcastLocal(roomId, { type: 'PARTICIPANTS_UPDATE', participants: store.participants[roomId] });
    broadcastLocal(roomId, { type: 'PARTICIPANT_KICKED', participantId });
  }
}

/**
 * Host ends the session: freezes room and finalizes leaderboard
 */
export async function endSession(roomId: string): Promise<void> {
  const now = new Date().toISOString();
  const client = getSupabaseClient();

  if (client) {
    try {
      await client
        .from('rooms')
        .update({
          status: 'ended',
          voting_open: false,
          ended_at: now,
        })
        .eq('id', roomId);
      return;
    } catch (err) {
      console.warn('Supabase endSession error:', err);
    }
  }

  const store = loadLocalStore();
  const room = store.rooms[roomId];
  if (room) {
    room.status = 'ended';
    room.voting_open = false;
    room.ended_at = now;
    saveLocalStore(store);
    broadcastLocal(roomId, { type: 'ROOM_UPDATE', room });
  }
}

/**
 * Retrieve exact vote counts for an array of presenters (used for leaderboard & Excel export)
 */
export async function getVoteCountsForRoom(
  roomId: string,
  presenterIds: string[]
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  const client = getSupabaseClient();

  if (client && presenterIds.length > 0) {
    try {
      await Promise.all(
        presenterIds.map(async (pId) => {
          const { data, error } = await client.rpc('get_vote_count', { p_presenter_id: pId });
          if (!error && typeof data === 'number') {
            counts[pId] = data;
          }
        })
      );
      return counts;
    } catch (err) {
      console.warn('getVoteCountsForRoom error:', err);
    }
  }

  // Local fallback
  const store = loadLocalStore();
  const votes = store.votes || {};
  for (const pId of presenterIds) {
    counts[pId] = (votes[pId] || []).length;
  }
  return counts;
}

/**
 * Build clean sorted leaderboard items from presenters list
 */
export function buildLeaderboard(
  presenters: Presenter[],
  currentPresenterId: string | null,
  voteCounts?: Record<string, number>
): LeaderboardItem[] {
  // Sort locked presenters first by highest average score (or total score), then uncompleted ones
  const locked = presenters
    .filter((p) => p.locked_at !== null)
    .sort((a, b) => {
      const avgA = a.average_score ?? 0;
      const avgB = b.average_score ?? 0;
      if (avgB !== avgA) return avgB - avgA;
      const totA = a.total_score ?? 0;
      const totB = b.total_score ?? 0;
      if (totB !== totA) return totB - totA;
      return a.order_index - b.order_index;
    });

  const pending = presenters
    .filter((p) => p.locked_at === null)
    .sort((a, b) => a.order_index - b.order_index);

  const items: LeaderboardItem[] = [];

  let currentRank = 1;
  locked.forEach((p, idx) => {
    if (idx > 0) {
      const prev = locked[idx - 1];
      const prevAvg = prev.average_score ?? 0;
      const curAvg = p.average_score ?? 0;
      const prevTot = prev.total_score ?? 0;
      const curTot = p.total_score ?? 0;
      if (curAvg !== prevAvg || curTot !== prevTot) {
        currentRank = idx + 1;
      }
    }

    const voteCount =
      voteCounts && voteCounts[p.id] !== undefined
        ? voteCounts[p.id]
        : p.average_score && p.average_score > 0 && p.total_score
        ? Math.max(1, Math.round(p.total_score / p.average_score))
        : 0;

    items.push({
      id: p.id,
      name: p.name,
      orderIndex: p.order_index,
      averageScore: p.average_score,
      totalScore: p.total_score,
      voteCount,
      isLocked: true,
      isCurrent: p.id === currentPresenterId,
      rank: currentRank,
      revealedAt: p.revealed_at,
    });
  });

  pending.forEach((p) => {
    const voteCount =
      voteCounts && voteCounts[p.id] !== undefined ? voteCounts[p.id] : 0;

    items.push({
      id: p.id,
      name: p.name,
      orderIndex: p.order_index,
      averageScore: null,
      totalScore: null,
      voteCount,
      isLocked: false,
      isCurrent: p.id === currentPresenterId,
      rank: 0,
      revealedAt: p.revealed_at,
    });
  });

  return items;
}

// -----------------------------------------------------------------------------
// Realtime Subscription Engine
// -----------------------------------------------------------------------------
export interface SubscriptionHandlers {
  displayName?: string;
  isHost?: boolean;
  onRoomUpdate?: (room: Room) => void;
  onParticipantsUpdate?: (participants: Participant[]) => void;
  onPresentersUpdate?: (presenters: Presenter[]) => void;
  onVoteProgressUpdate?: (progress: VoteProgress) => void;
  onParticipantKicked?: (kickedId: string) => void;
  onParticipantLeft?: (info: { participantId: string; displayName: string }) => void;
  onParticipantJoined?: (info: { participantId: string; displayName: string }) => void;
  onStatusChange?: (status: BackendStatus) => void;
}

export function subscribeToRoom(
  roomId: string,
  participantId: string,
  handlers: SubscriptionHandlers
): () => void {
  let isCleanedUp = false;
  let supabaseChannel: any = null;
  let onlineParticipantIds = new Set<string>();
  let hasPresenceSynced = false;

  // Poll fallback for resilience across networks/frames
  const refreshState = async () => {
    if (isCleanedUp) return;
    try {
      const room = await getRoom(roomId);
      if (room && handlers.onRoomUpdate) handlers.onRoomUpdate(room);

      const parts = await getParticipants(roomId);
      let partsWithPresence: Participant[];
      if (hasPresenceSynced && onlineParticipantIds.size > 0) {
        partsWithPresence = parts.map((p) => ({
          ...p,
          online: p.id === participantId || onlineParticipantIds.has(p.id),
        }));
      } else {
        partsWithPresence = parts.map((p) => ({ ...p, online: true }));
      }

      if (handlers.onParticipantsUpdate) handlers.onParticipantsUpdate(partsWithPresence);

      const pres = await getPresenters(roomId);
      if (handlers.onPresentersUpdate) handlers.onPresentersUpdate(pres);

      if (room?.current_presenter_id) {
        const activeOnline = hasPresenceSynced && onlineParticipantIds.size > 0 ? onlineParticipantIds : undefined;
        const prog = await getVoteProgress(roomId, room.current_presenter_id, participantId, activeOnline);
        if (handlers.onVoteProgressUpdate) handlers.onVoteProgressUpdate(prog);
      }
    } catch {
      // Ignore polling hiccups
    }
  };

  // Initial fetch
  refreshState();

  // Setup Supabase Realtime channel if available
  const client = getSupabaseClient(participantId);
  if (client) {
    try {
      supabaseChannel = client
        .channel(`room_${roomId}`, {
          config: {
            presence: {
              key: participantId,
            },
          },
        })
        // Presence listeners
        .on('presence', { event: 'sync' }, () => {
          if (isCleanedUp) return;
          hasPresenceSynced = true;
          const state = supabaseChannel.presenceState();
          const newOnline = new Set<string>(Object.keys(state));
          newOnline.add(participantId);
          onlineParticipantIds = newOnline;
          refreshState();
        })
        .on('presence', { event: 'leave' }, ({ key, leftPresences }: { key: string; leftPresences?: Array<{ displayName?: string }> }) => {
          if (isCleanedUp) return;
          onlineParticipantIds.delete(key);
          if (key !== participantId) {
            const leftName = leftPresences?.[0]?.displayName || 'A participant';
            handlers.onParticipantLeft?.({ participantId: key, displayName: leftName });
          }
          refreshState();
        })
        .on('presence', { event: 'join' }, ({ key, newPresences }: { key: string; newPresences?: Array<{ displayName?: string }> }) => {
          if (isCleanedUp) return;
          onlineParticipantIds.add(key);
          if (key !== participantId) {
            const joinName = newPresences?.[0]?.displayName || 'A participant';
            handlers.onParticipantJoined?.({ participantId: key, displayName: joinName });
          }
          refreshState();
        })
        // Listen to room changes
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` },
          (payload) => {
            if (payload.new && handlers.onRoomUpdate) {
              handlers.onRoomUpdate(payload.new as Room);
            }
          }
        )
        // Listen to participant joins/updates
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'participants', filter: `room_id=eq.${roomId}` },
          async () => {
            refreshState();
          }
        )
        // Listen to presenter reveals/locks
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'presenters', filter: `room_id=eq.${roomId}` },
          async () => {
            const pres = await getPresenters(roomId);
            if (handlers.onPresentersUpdate) handlers.onPresentersUpdate(pres);
          }
        )
        // Listen to incoming votes for live count
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'votes' },
          async () => {
            const room = await getRoom(roomId);
            if (room?.current_presenter_id) {
              const activeOnline = hasPresenceSynced && onlineParticipantIds.size > 0 ? onlineParticipantIds : undefined;
              const prog = await getVoteProgress(roomId, room.current_presenter_id, participantId, activeOnline);
              if (handlers.onVoteProgressUpdate) handlers.onVoteProgressUpdate(prog);
            }
          }
        )
        // Also support Supabase Broadcast messages for instant UX triggers
        .on('broadcast', { event: 'kick' }, (payload) => {
          if (payload.payload?.participantId && handlers.onParticipantKicked) {
            handlers.onParticipantKicked(payload.payload.participantId);
          }
        })
        .on('broadcast', { event: 'leave' }, (payload) => {
          const pId = payload.payload?.participantId;
          if (pId && pId !== participantId) {
            onlineParticipantIds.delete(pId);
            handlers.onParticipantLeft?.({
              participantId: pId,
              displayName: payload.payload.displayName || 'A participant',
            });
            refreshState();
          }
        })
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            try {
              await supabaseChannel.track({
                participantId,
                displayName: handlers.displayName || 'Participant',
                isHost: Boolean(handlers.isHost),
                onlineAt: new Date().toISOString(),
              });
            } catch (err) {
              console.warn('Presence track error:', err);
            }
          }
          if (handlers.onStatusChange) {
            handlers.onStatusChange({
              mode: 'supabase',
              connected: status === 'SUBSCRIBED',
              supabaseConfigured: true,
            });
          }
        });
    } catch (err) {
      console.warn('Error subscribing to Supabase realtime channel:', err);
    }
  }

  // Setup Local BroadcastChannel & Storage Listener (for cross-tab, cross-window preview)
  const channel = getLocalChannel(roomId);

  const handleBroadcastMessage = (event: MessageEvent<ChannelMessage>) => {
    if (isCleanedUp) return;
    const msg = event.data;
    if (!msg) return;

    switch (msg.type) {
      case 'ROOM_UPDATE':
        handlers.onRoomUpdate?.(msg.room);
        break;
      case 'PARTICIPANTS_UPDATE':
        handlers.onParticipantsUpdate?.(msg.participants);
        break;
      case 'PRESENTERS_UPDATE':
        handlers.onPresentersUpdate?.(msg.presenters);
        break;
      case 'VOTE_SUBMITTED':
        refreshState();
        break;
      case 'PARTICIPANT_KICKED':
        handlers.onParticipantKicked?.(msg.participantId);
        break;
      case 'PARTICIPANT_LEFT':
        if (msg.participantId !== participantId) {
          onlineParticipantIds.delete(msg.participantId);
          handlers.onParticipantLeft?.({
            participantId: msg.participantId,
            displayName: msg.displayName || 'A participant',
          });
          refreshState();
        }
        break;
    }
  };

  if (channel) {
    channel.addEventListener('message', handleBroadcastMessage);
  }

  // Also listen for storage events in case tabs write to localStorage
  const handleStorageEvent = (event: StorageEvent) => {
    if (isCleanedUp) return;
    if (event.key === LOCAL_STORE_KEY) {
      refreshState();
    }
  };

  window.addEventListener('storage', handleStorageEvent);

  // Background sync interval (every 2.5s) to guarantee no state is ever missed
  const intervalId = setInterval(refreshState, 2500);

  // Window unload / pagehide handler for immediate disconnect broadcasting
  const handlePageUnload = () => {
    if (supabaseChannel) {
      try {
        supabaseChannel.send({
          type: 'broadcast',
          event: 'leave',
          payload: { participantId, displayName: handlers.displayName },
        });
        supabaseChannel.untrack();
      } catch {
        // ignore
      }
    }
    if (channel) {
      try {
        channel.postMessage({
          type: 'PARTICIPANT_LEFT',
          participantId,
          displayName: handlers.displayName,
        });
      } catch {
        // ignore
      }
    }
  };

  window.addEventListener('pagehide', handlePageUnload);
  window.addEventListener('beforeunload', handlePageUnload);

  // Return unsubscribe cleanup function
  return () => {
    isCleanedUp = true;
    clearInterval(intervalId);
    window.removeEventListener('pagehide', handlePageUnload);
    window.removeEventListener('beforeunload', handlePageUnload);
    if (channel) {
      channel.removeEventListener('message', handleBroadcastMessage);
    }
    window.removeEventListener('storage', handleStorageEvent);
    if (supabaseChannel && client) {
      try {
        supabaseChannel.send({
          type: 'broadcast',
          event: 'leave',
          payload: { participantId, displayName: handlers.displayName },
        });
        supabaseChannel.untrack().catch(() => {});
      } catch {
        // ignore
      }
      client.removeChannel(supabaseChannel);
    }
  };
}
