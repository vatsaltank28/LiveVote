import React, { useState, useEffect, useCallback, useRef } from 'react';
import confetti from 'canvas-confetti';
import { Header } from './components/common/Header.tsx';
import { QRCodeModal } from './components/common/QRCodeModal.tsx';
import { SupabaseSetupModal } from './components/common/SupabaseSetupModal.tsx';
import { ToastFeed, ToastMessage } from './components/common/ToastFeed.tsx';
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
  getLocalVote,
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
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [urlCode, setUrlCode] = useState<string>('');

  const prevRoomStatusRef = useRef<string | null>(null);
  const prevPresenterIdRef = useRef<string | null>(null);
  const prevLockedRef = useRef<boolean>(false);
  const allVotedNotifiedRef = useRef<string | null>(null);

  const addToast = useCallback((message: string, type?: ToastMessage['type']) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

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

    // Auto-resume active session on page refresh/reload
    const saved = loadUserSession();
    if (saved) {
      handleRejoin(saved).catch((err) => {
        console.warn('Auto-rejoin on mount failed:', err);
      });
    }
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
        setRoom((prev) => {
          if (prev?.current_presenter_id !== updatedRoom.current_presenter_id) {
            const newId = updatedRoom.current_presenter_id;
            const localVote = newId ? getLocalVote(newId) : null;
            setVoteProgress({
              votedCount: 0,
              totalEligible: 1,
              hasVoted: localVote !== null,
              myScore: localVote ?? undefined,
              votedParticipantIds: [],
            });
          }
          return updatedRoom;
        });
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
      onParticipantJoined: (info) => {
        if (session.isHost) {
          addToast(`🟢 ${info.displayName} joined the room`, 'join');
        }
      },
      onParticipantLeft: (info) => {
        if (session.isHost) {
          addToast(`🔴 ${info.displayName} left the room`, 'leave');
        }
      },
      onStatusChange: (status) => {
        setBackendStatus(status);
      },
    });

    return () => {
      unsubscribe();
    };
  }, [session?.roomId, session?.participantId, session?.isHost, addToast]);

  const currentPresenter =
    presenters.find((p) => p.id === room?.current_presenter_id) || null;

  // Activity toast listeners for Presenter & Lock events
  useEffect(() => {
    if (!session?.isHost) return;

    if (currentPresenter) {
      if (prevPresenterIdRef.current && prevPresenterIdRef.current !== currentPresenter.id) {
        addToast(`🎤 ${currentPresenter.name} is now presenting`, 'presenting');
        allVotedNotifiedRef.current = null;
        prevLockedRef.current = Boolean(currentPresenter.locked_at);
      } else if (!prevPresenterIdRef.current && currentPresenter.id) {
        prevPresenterIdRef.current = currentPresenter.id;
        prevLockedRef.current = Boolean(currentPresenter.locked_at);
      }

      const isNowLocked = Boolean(currentPresenter.locked_at);
      if (!prevLockedRef.current && isNowLocked) {
        addToast('🔒 Voting locked', 'locked');
      }
      prevLockedRef.current = isNowLocked;
      prevPresenterIdRef.current = currentPresenter.id;
    } else {
      prevPresenterIdRef.current = null;
      prevLockedRef.current = false;
    }
  }, [currentPresenter, session?.isHost, addToast]);

  // Activity toast for Everyone has voted
  useEffect(() => {
    if (!session?.isHost || !currentPresenter || currentPresenter.locked_at || !room?.voting_open) return;

    if (
      voteProgress.totalEligible > 0 &&
      voteProgress.votedCount >= voteProgress.totalEligible &&
      allVotedNotifiedRef.current !== currentPresenter.id
    ) {
      allVotedNotifiedRef.current = currentPresenter.id;
      addToast('✓ Everyone has voted', 'all_voted');
    }
  }, [
    voteProgress.votedCount,
    voteProgress.totalEligible,
    session?.isHost,
    currentPresenter,
    room?.voting_open,
    addToast,
  ]);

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
    try {
      const currentRoom = await getRoom(storedSession.roomId);
      if (!currentRoom) {
        clearUserSession(storedSession.roomId);
        setKickedNotice('This room is no longer active.');
        return;
      }
      if (currentRoom.status === 'ended') {
        clearUserSession(storedSession.roomId);
        setKickedNotice('This presentation session has already ended.');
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
    } catch (err: any) {
      console.warn('Rejoin failed:', err);
    }
  };

  const handleLeave = () => {
    setSession(null);
    setRoom(null);
    setPresenters([]);
    setParticipants([]);
    setProjectorMode(false);
  };

  const leaderboardItems = buildLeaderboard(
    presenters,
    room?.current_presenter_id || null
  );

  return (
    <div className="min-h-screen bg-zinc-100/60 text-zinc-900 flex flex-col font-sans selection:bg-indigo-500 selection:text-white antialiased">
      {/* Non-blocking Host Activity Toasts */}
      {session?.isHost && (
        <ToastFeed toasts={toasts} onDismiss={dismissToast} />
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
