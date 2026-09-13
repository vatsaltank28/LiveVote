import React, { useState, useEffect, useCallback, useRef } from 'react';
import confetti from 'canvas-confetti';
import { Header } from './components/common/Header.tsx';
import { QRCodeModal } from './components/common/QRCodeModal.tsx';
import { SupabaseSetupModal } from './components/common/SupabaseSetupModal.tsx';
import { JoinScreen } from './components/join/JoinScreen.tsx';
import { StudentView } from './components/student/StudentView.tsx';
import { HostDashboard } from './components/host/HostDashboard.tsx';
import {
  createRoom,
  findRoomByCode,
  joinRoom,
  getRoom,
  getParticipants,
  getPresenters,
  getVoteProgress,
  buildLeaderboard,
  subscribeToRoom,
  checkBackendStatus,
} from './lib/db.ts';
import {
  saveUserSession,
  loadUserSession,
  clearUserSession,
  getOrCreateParticipantId,
} from './lib/storage.ts';
import type {
  Room,
  Presenter,
  Participant,
  UserSession,
  VoteProgress,
  LeaderboardItem,
  BackendStatus,
} from './types.ts';

export default function App() {
  const [session, setSession] = useState<UserSession | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [presenters, setPresenters] = useState<Presenter[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [voteProgress, setVoteProgress] = useState<VoteProgress>({
    votedCount: 0,
    totalEligible: 0,
    hasVoted: false,
  });
  const [backendStatus, setBackendStatus] = useState<BackendStatus>({
    mode: 'local_channel',
    connected: false,
    supabaseConfigured: false,
  });

  const [showQR, setShowQR] = useState(false);
  const [showSupabase, setShowSupabase] = useState(false);
  const [projectorMode, setProjectorMode] = useState(false);
  const [kickedNotice, setKickedNotice] = useState<string | null>(null);
  const [hostNotice, setHostNotice] = useState<string | null>(null);
  const [urlCode, setUrlCode] = useState<string>('');

  const prevRoomStatusRef = useRef<string | null>(null);
  const hostNoticeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Check URL params on load for ?code=ABCDEF
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      if (code) {
        setUrlCode(code);
      }
    }
    // Check initial backend status
    checkBackendStatus().then(setBackendStatus);
  }, []);

  // Check celebration confetti when session ends
  useEffect(() => {
    if (room?.status === 'ended' && prevRoomStatusRef.current === 'active') {
      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
        });
      } catch {
        // Ignore confetti issue
      }
    }
    prevRoomStatusRef.current = room?.status || null;
  }, [room?.status]);

  // Real-time synchronization subscription
  useEffect(() => {
    if (!session || !room) return;

    const unsubscribe = subscribeToRoom(session.roomId, session.participantId, {
      displayName: session.displayName,
      isHost: session.isHost,
      onRoomUpdate: (updatedRoom) => {
        setRoom(updatedRoom);
      },
      onParticipantsUpdate: (updatedParts) => {
        setParticipants(updatedParts);
        // Check if current user was kicked
        const stillInRoom = updatedParts.some((p) => p.id === session.participantId);
        if (!stillInRoom && !session.isHost) {
          setKickedNotice('You were removed from this room by the host.');
          handleLeave();
        }
      },
      onPresentersUpdate: (updatedPres) => {
        setPresenters(updatedPres);
      },
      onVoteProgressUpdate: (progress) => {
        setVoteProgress(progress);
      },
      onParticipantKicked: (kickedId) => {
        if (kickedId === session.participantId && !session.isHost) {
          setKickedNotice('You were removed from this room by the host.');
          handleLeave();
        }
      },
      onParticipantLeft: (info) => {
        if (session.isHost) {
          setHostNotice(`${info.displayName} left the room`);
          if (hostNoticeTimeoutRef.current) {
            clearTimeout(hostNoticeTimeoutRef.current);
          }
          hostNoticeTimeoutRef.current = setTimeout(() => {
            setHostNotice(null);
          }, 4000);
        }
      },
      onStatusChange: (status) => {
        setBackendStatus(status);
      },
    });

    return () => {
      unsubscribe();
    };
  }, [session?.roomId, session?.participantId]);

  // Refresh progress helper
  const handleRefreshProgress = useCallback(async () => {
    if (!session || !room?.current_presenter_id) return;
    const prog = await getVoteProgress(session.roomId, room.current_presenter_id, session.participantId);
    setVoteProgress(prog);
  }, [session, room?.current_presenter_id]);

  // Create Room handler (Host)
  const handleCreateRoom = async (hostName: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const { room: newRoom, participant } = await createRoom(hostName);
      const newSession: UserSession = {
        participantId: participant.id,
        displayName: participant.display_name,
        roomId: newRoom.id,
        roomCode: newRoom.code,
        isHost: true,
      };

      saveUserSession(newSession);
      setSession(newSession);
      setRoom(newRoom);
      setParticipants([participant]);
      setPresenters([]);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to create room' };
    }
  };

  // Join Room handler (Student)
  const handleJoinRoom = async (
    code: string,
    displayName: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const foundRoom = await findRoomByCode(code);
      if (!foundRoom) {
        return { success: false, error: `Room "${code}" not found. Please check the code.` };
      }
      if (foundRoom.status === 'ended') {
        return { success: false, error: 'This presentation session has already ended.' };
      }

      const participantId = getOrCreateParticipantId(foundRoom.id);
      const participant = await joinRoom(foundRoom.id, displayName, participantId);

      const newSession: UserSession = {
        participantId: participant.id,
        displayName: participant.display_name,
        roomId: foundRoom.id,
        roomCode: foundRoom.code,
        isHost: participant.is_host,
      };

      saveUserSession(newSession);
      setSession(newSession);
      setRoom(foundRoom);

      // Load initial presenters and participants
      const parts = await getParticipants(foundRoom.id);
      setParticipants(parts);
      const pres = await getPresenters(foundRoom.id);
      setPresenters(pres);

      if (foundRoom.current_presenter_id) {
        const prog = await getVoteProgress(foundRoom.id, foundRoom.current_presenter_id, participant.id);
        setVoteProgress(prog);
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to join room' };
    }
  };

  // Rejoin handler from stored session
  const handleRejoin = async (storedSession: UserSession) => {
    const currentRoom = await getRoom(storedSession.roomId);
    if (!currentRoom) {
      clearUserSession(storedSession.roomId);
      alert('This room is no longer active.');
      return;
    }

    const participant = await joinRoom(
      storedSession.roomId,
      storedSession.displayName,
      storedSession.participantId
    );

    const activeSession: UserSession = {
      ...storedSession,
      isHost: participant.is_host,
    };

    saveUserSession(activeSession);
    setSession(activeSession);
    setRoom(currentRoom);

    const parts = await getParticipants(currentRoom.id);
    setParticipants(parts);
    const pres = await getPresenters(currentRoom.id);
    setPresenters(pres);

    if (currentRoom.current_presenter_id) {
      const prog = await getVoteProgress(currentRoom.id, currentRoom.current_presenter_id, participant.id);
      setVoteProgress(prog);
    }
  };

  const handleLeave = () => {
    setSession(null);
    setRoom(null);
    setPresenters([]);
    setParticipants([]);
    setProjectorMode(false);
  };

  const currentPresenter =
    presenters.find((p) => p.id === room?.current_presenter_id) || null;

  const leaderboardItems = buildLeaderboard(
    presenters,
    room?.current_presenter_id || null
  );

  return (
    <div className="min-h-screen bg-zinc-100/60 text-zinc-900 flex flex-col font-sans selection:bg-indigo-500 selection:text-white antialiased">
      {/* Host participant leave/disconnect notification */}
      {hostNotice && (
        <div className="bg-zinc-900 text-zinc-100 text-xs font-medium py-2.5 px-4 text-center flex items-center justify-center gap-2 border-b border-zinc-800 shadow-md transition-all">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          <span>{hostNotice}</span>
          <button
            onClick={() => setHostNotice(null)}
            className="text-zinc-400 hover:text-white text-xs ml-3 underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Kicked or Room Ended notice */}
      {kickedNotice && (
        <div className="bg-rose-600 text-white text-xs font-semibold py-2.5 px-4 text-center flex items-center justify-center gap-2">
          <span>{kickedNotice}</span>
          <button
            onClick={() => setKickedNotice(null)}
            className="underline ml-2 hover:opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header if session is active */}
      {session && room && (
        <Header
          roomCode={room.code}
          isHost={session.isHost}
          displayName={session.displayName}
          participantCount={participants.filter((p) => p.online !== false).length}
          backendStatus={backendStatus}
          onOpenQR={() => setShowQR(true)}
          onOpenSupabase={() => setShowSupabase(true)}
          onLeave={handleLeave}
          projectorMode={projectorMode}
          onToggleProjector={() => setProjectorMode((prev) => !prev)}
        />
      )}

      {/* Main Content View */}
      <main className="flex-1 flex flex-col">
        {!session || !room ? (
          <JoinScreen
            onJoin={handleJoinRoom}
            onCreate={handleCreateRoom}
            onRejoin={handleRejoin}
            onOpenSupabase={() => setShowSupabase(true)}
            initialCode={urlCode}
          />
        ) : session.isHost ? (
          <HostDashboard
            room={room}
            presenters={presenters}
            currentPresenter={currentPresenter}
            participants={participants}
            voteProgress={voteProgress}
            leaderboardItems={leaderboardItems}
            onOpenQR={() => setShowQR(true)}
            projectorMode={projectorMode}
            onToggleProjector={() => setProjectorMode((prev) => !prev)}
          />
        ) : (
          <StudentView
            room={room}
            currentPresenter={currentPresenter}
            participants={participants}
            voteProgress={voteProgress}
            leaderboardItems={leaderboardItems}
            participantId={session.participantId}
            displayName={session.displayName}
            onRefreshProgress={handleRefreshProgress}
          />
        )}
      </main>

      {/* QR Code / Share Modal */}
      {room && (
        <QRCodeModal
          isOpen={showQR}
          onClose={() => setShowQR(false)}
          roomCode={room.code}
        />
      )}

      {/* Supabase Setup / SQL Schema Modal */}
      <SupabaseSetupModal
        isOpen={showSupabase}
        onClose={() => setShowSupabase(false)}
        status={backendStatus}
        onConfigUpdated={() => {
          checkBackendStatus().then(setBackendStatus);
        }}
      />
    </div>
  );
}
