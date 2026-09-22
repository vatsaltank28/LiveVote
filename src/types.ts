/**
 * LiveVote TypeScript Data Models and Interfaces
 */

export type RoomStatus = 'active' | 'ended';
export type PresenterType = 'individual' | 'group';

export interface PresenterMember {
  id: string;
  presenter_id: string;
  member_name: string;
  created_at?: string;
}

export interface Room {
  id: string;
  code: string;
  host_participant_id: string;
  status: RoomStatus;
  current_presenter_id: string | null;
  voting_open: boolean;
  created_at: string;
  ended_at: string | null;
}

export interface Participant {
  id: string;
  room_id: string;
  display_name: string;
  is_host: boolean;
  joined_at: string;
  online?: boolean;
}

export interface Presenter {
  id: string;
  room_id: string;
  name: string;
  type?: PresenterType;
  members?: string[];
  breakdown_visible?: boolean;
  order_index: number;
  revealed_at: string | null;
  voting_opened_at: string | null;
  locked_at: string | null;
  total_score: number | null;
  average_score: number | null;
  created_at: string;
}

export interface Vote {
  id: string;
  presenter_id: string;
  participant_id: string;
  score: number;
  created_at: string;
}

export interface VoteBreakdown {
  counts: Record<number, number>; // score 1..10 -> count
  totalVotes: number;
  maxCount: number;
}

export interface UserSession {
  participantId: string;
  displayName: string;
  roomId: string;
  roomCode: string;
  isHost: boolean;
}

export interface LeaderboardItem {
  id: string;
  name: string;
  type?: PresenterType;
  members?: string[];
  orderIndex: number;
  averageScore: number | null;
  totalScore: number | null;
  voteCount: number;
  isLocked: boolean;
  isCurrent: boolean;
  rank: number;
  revealedAt: string | null;
}

export interface VoteProgress {
  votedCount: number;
  totalEligible: number;
  hasVoted: boolean;
  myScore?: number;
  votedParticipantIds?: string[];
}

export type ConnectionMode = 'supabase' | 'local_channel';

export interface BackendStatus {
  mode: ConnectionMode;
  connected: boolean;
  error?: string | null;
  supabaseConfigured: boolean;
}
