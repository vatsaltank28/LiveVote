import React, { useState } from 'react';
import {
  Mic,
  Flame,
  Lock,
  RotateCcw,
  Plus,
  Trash2,
  Users,
  UserX,
  Share2,
  Download,
  CheckCircle2,
  Sparkles,
  Play,
  Maximize2,
  ChevronRight,
  BarChart3,
  Award,
  FileSpreadsheet,
} from 'lucide-react';
import {
  addPresenter,
  createAndRevealPresenter,
  revealPresenter,
  openVoting,
  lockVoting,
  undoLastAction,
  kickParticipant,
  endSession,
} from '../../lib/db.ts';
import { triggerHaptic } from '../../lib/haptics.ts';
import { LeaderboardView } from '../leaderboard/LeaderboardView.tsx';
import { ExportModal } from './ExportModal.tsx';
import type { Room, Presenter, Participant, VoteProgress, LeaderboardItem } from '../../types.ts';

interface HostDashboardProps {
  room: Room;
  presenters: Presenter[];
  currentPresenter: Presenter | null;
  participants: Participant[];
  voteProgress: VoteProgress;
  leaderboardItems: LeaderboardItem[];
  onOpenQR: () => void;
  projectorMode: boolean;
  onToggleProjector: () => void;
}

export const HostDashboard: React.FC<HostDashboardProps> = ({
  room,
  presenters,
  currentPresenter,
  participants,
  voteProgress,
  leaderboardItems,
  onOpenQR,
  projectorMode,
  onToggleProjector,
}) => {
  const [newPresenterName, setNewPresenterName] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [hostTab, setHostTab] = useState<'control' | 'roster' | 'leaderboard'>('control');

  const allStudents = participants.filter((p) => !p.is_host);
  const activeStudents = allStudents.filter((s) => s.online !== false);
  const isLocked = Boolean(currentPresenter?.locked_at);
  const isVotingOpen = room.voting_open && !isLocked;
  const isRevealedWaiting = Boolean(currentPresenter && !room.voting_open && !isLocked);

  const remainingToVote = Math.max(0, voteProgress.totalEligible - voteProgress.votedCount);
  const allVoted = voteProgress.totalEligible > 0 && voteProgress.votedCount >= voteProgress.totalEligible;

  // Quick Action Handlers
  const handleAddPresenter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresenterName.trim() || isProcessing) return;

    setIsProcessing(true);
    try {
      await addPresenter(room.id, newPresenterName.trim());
      setNewPresenterName('');
      triggerHaptic('light');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCreateAndReveal = async (nameToReveal?: string) => {
    const targetName = (nameToReveal || newPresenterName).trim();
    if (!targetName || isProcessing) return;

    setIsProcessing(true);
    try {
      await createAndRevealPresenter(room.id, targetName);
      setNewPresenterName('');
      triggerHaptic('medium');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReveal = async (presenterId: string) => {
    setIsProcessing(true);
    try {
      await revealPresenter(room.id, presenterId);
      triggerHaptic('medium');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleOpenVoting = async () => {
    if (!currentPresenter || isProcessing) return;
    setIsProcessing(true);
    try {
      await openVoting(room.id, currentPresenter.id);
      triggerHaptic('medium');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLockVoting = async () => {
    if (!currentPresenter || isProcessing) return;
    setIsProcessing(true);
    try {
      await lockVoting(room.id, currentPresenter.id);
      triggerHaptic('success');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUndo = async () => {
    if (!currentPresenter || isProcessing) return;
    setIsProcessing(true);
    try {
      await undoLastAction(room.id, currentPresenter.id);
      triggerHaptic('warning');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleNextPresenter = async () => {
    if (isProcessing) return;
    // Find next un-locked presenter
    const next = presenters.find((p) => p.locked_at === null && p.id !== currentPresenter?.id);
    if (next) {
      await handleReveal(next.id);
    }
  };

  const handleKick = async (participantId: string, name: string) => {
    if (confirm(`Remove ${name} from the room?`)) {
      await kickParticipant(room.id, participantId);
      triggerHaptic('light');
    }
  };

  const handleEndSession = async () => {
    setIsProcessing(true);
    try {
      await endSession(room.id);
      setShowEndConfirm(false);
      triggerHaptic('heavy');
    } finally {
      setIsProcessing(false);
    }
  };

  // Find next presenter in line
  const nextInQueue = presenters.find((p) => p.locked_at === null && p.id !== currentPresenter?.id);

  // ---------------------------------------------------------------------------
  // PROJECTOR MODE (Special classroom display view)
  // ---------------------------------------------------------------------------
  if (projectorMode) {
    return (
      <div className="min-h-[85vh] flex flex-col justify-between p-6 sm:p-10 bg-zinc-950 text-white rounded-3xl border border-zinc-800 shadow-2xl relative">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 bg-indigo-600 rounded-full text-xs font-bold uppercase tracking-wider">
              Projector Display
            </span>
            <span className="font-mono text-xl font-extrabold text-indigo-300">
              ROOM: {room.code}
            </span>
          </div>

          <button
            onClick={onToggleProjector}
            className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold transition-colors"
          >
            Exit Projector
          </button>
        </div>

        {/* Centerpiece */}
        <div className="my-auto py-10 text-center space-y-6">
          {currentPresenter ? (
            <div className="space-y-4">
              <span className="text-sm uppercase font-extrabold tracking-widest text-indigo-400 bg-indigo-950/80 px-4 py-1.5 rounded-full border border-indigo-800">
                Presenter #{currentPresenter.order_index + 1}
              </span>
              <h1 className="text-5xl sm:text-7xl font-black text-white tracking-tight">
                {currentPresenter.name}
              </h1>

              {/* Status */}
              <div className="pt-4">
                {isVotingOpen ? (
                  <div className="inline-flex items-center gap-3 px-6 py-3 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xl font-black animate-pulse">
                    <Flame className="w-6 h-6" />
                    <span>VOTING OPEN — Submit 1 to 10 on your phone</span>
                  </div>
                ) : isLocked ? (
                  <div className="inline-flex items-center gap-3 px-6 py-3 rounded-2xl bg-zinc-800 text-zinc-300 text-xl font-bold">
                    <Lock className="w-5 h-5" />
                    <span>Voting Locked — Score: {currentPresenter.average_score?.toFixed(2) || '—'}/10</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-3 px-6 py-3 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-lg font-bold">
                    <span>Presentation in progress — voting opens shortly</span>
                  </div>
                )}
              </div>

              {/* Participation */}
              <div className="text-zinc-400 text-sm font-medium">
                {voteProgress.votedCount} of {voteProgress.totalEligible} participants scored
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <h2 className="text-4xl font-extrabold text-zinc-400">Classroom Presentations</h2>
              <p className="text-zinc-500">Scan QR or enter room code <span className="font-mono text-white">{room.code}</span></p>
            </div>
          )}
        </div>

        {/* Quick controls at bottom of projector */}
        <div className="pt-6 border-t border-zinc-800 flex items-center justify-between">
          <div className="text-xs text-zinc-500">
            {activeStudents.length} connected students
          </div>
          <div className="flex items-center gap-3">
            {isRevealedWaiting && (
              <button
                onClick={handleOpenVoting}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-bold shadow-lg"
              >
                Open Voting
              </button>
            )}
            {isVotingOpen && (
              <button
                onClick={handleLockVoting}
                className="px-6 py-2.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-sm font-bold shadow-lg"
              >
                Lock Voting
              </button>
            )}
            {isLocked && nextInQueue && (
              <button
                onClick={handleNextPresenter}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-bold shadow-lg"
              >
                Next Presenter
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // STANDARD HOST DASHBOARD
  // ---------------------------------------------------------------------------
  return (
    <div className="max-w-4xl mx-auto px-4 py-4 space-y-5">
      {/* Top Banner / Quick Session Bar */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-zinc-200/90 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
            Host Control Panel
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-zinc-900 mt-1">
            Room {room.code}
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            {activeStudents.length} student{activeStudents.length === 1 ? '' : 's'} connected •{' '}
            {presenters.filter((p) => p.locked_at !== null).length} of {presenters.length} presenters completed
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={onOpenQR}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-xl text-xs font-semibold transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share Room</span>
          </button>

          <button
            onClick={onToggleProjector}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Projector</span>
          </button>

          <button
            onClick={() => setShowEndConfirm(true)}
            className="flex items-center justify-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold transition-colors"
          >
            <span>End Session</span>
          </button>
        </div>
      </div>

      {/* Tabs on Mobile/Tablet */}
      <div className="flex p-1 bg-zinc-100 rounded-2xl border border-zinc-200 text-xs font-semibold">
        <button
          onClick={() => setHostTab('control')}
          className={`flex-1 py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
            hostTab === 'control'
              ? 'bg-white text-zinc-900 shadow-xs'
              : 'text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <Mic className="w-3.5 h-3.5" />
          <span>Stage & Control</span>
        </button>

        <button
          onClick={() => setHostTab('roster')}
          className={`flex-1 py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
            hostTab === 'roster'
              ? 'bg-white text-zinc-900 shadow-xs'
              : 'text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Roster & Students ({activeStudents.length})</span>
        </button>

        <button
          onClick={() => setHostTab('leaderboard')}
          className={`flex-1 py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
            hostTab === 'leaderboard'
              ? 'bg-white text-zinc-900 shadow-xs'
              : 'text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Leaderboard</span>
        </button>
      </div>

      {/* MAIN CONTENT AREA */}
      {hostTab === 'control' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left 2 Cols: Active Presenter & Big Action Buttons */}
          <div className="lg:col-span-2 space-y-4">
            {/* Active Stage Card */}
            <div className="bg-white rounded-3xl p-6 border border-zinc-200/90 shadow-sm space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Current Stage
                </span>
                {currentPresenter && (
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                      isVotingOpen
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : isLocked
                        ? 'bg-zinc-100 text-zinc-700 border-zinc-200'
                        : 'bg-amber-100 text-amber-800 border-amber-200'
                    }`}
                  >
                    {isVotingOpen ? 'Voting Open' : isLocked ? 'Voting Locked' : 'Revealed / Speaking'}
                  </span>
                )}
              </div>

              {currentPresenter ? (
                <div className="space-y-4">
                  <div>
                    <span className="text-xs text-indigo-600 font-bold">
                      Presenter #{currentPresenter.order_index + 1}
                    </span>
                    <h1 className="text-3xl sm:text-4xl font-black text-zinc-900 tracking-tight mt-0.5">
                      {currentPresenter.name}
                    </h1>
                  </div>

                  {/* Live Vote Counter / Voting Progress UI */}
                  <div className="p-4 bg-zinc-50 rounded-2xl border border-zinc-200/80 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-zinc-400" />
                        VOTING PROGRESS
                      </span>
                      <span className="text-sm font-black text-zinc-900 font-mono">
                        {voteProgress.votedCount} of {voteProgress.totalEligible}{' '}
                        {voteProgress.totalEligible === 1 ? 'student' : 'students'} voted
                      </span>
                    </div>

                    <div className="w-full h-2.5 bg-zinc-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          allVoted ? 'bg-emerald-500' : 'bg-indigo-600'
                        }`}
                        style={{
                          width: `${
                            voteProgress.totalEligible > 0
                              ? Math.min(100, (voteProgress.votedCount / voteProgress.totalEligible) * 100)
                              : 0
                          }%`,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between pt-0.5 text-xs">
                      {allVoted ? (
                        <span className="text-emerald-700 font-bold flex items-center gap-1">
                          ✓ Everyone has voted
                        </span>
                      ) : (
                        <span className="text-zinc-500 font-medium">
                          {remainingToVote} {remainingToVote === 1 ? 'student' : 'students'} still voting
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Calculated Score & Locked Banner if Locked */}
                  {isLocked && (
                    <div className="p-4 bg-zinc-100/90 border border-zinc-300/80 rounded-2xl space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 font-black text-zinc-800 text-sm">
                          <Lock className="w-4 h-4 text-zinc-600" />
                          <span>🔒 Voting Locked</span>
                        </div>
                        {currentPresenter.average_score !== null && (
                          <div className="text-right">
                            <span className="text-[10px] uppercase font-bold text-zinc-500 block">
                              Final Score
                            </span>
                            <div className="text-2xl font-black text-zinc-950 font-mono">
                              {currentPresenter.average_score.toFixed(2)} / 10
                            </div>
                          </div>
                        )}
                      </div>
                      {currentPresenter.total_score !== null && (
                        <div className="text-xs text-zinc-500 font-medium pt-1 border-t border-zinc-200 flex items-center justify-between">
                          <span>Total Points: {currentPresenter.total_score}</span>
                          <span>Votes Received: {voteProgress.votedCount}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* BIG HARD-TO-MIS-TAP ACTION BUTTONS */}
                  <div className="pt-2 space-y-2.5">
                    {/* State 1: Presenter Revealed, voting NOT open yet */}
                    {isRevealedWaiting && (
                      <button
                        onClick={handleOpenVoting}
                        disabled={isProcessing}
                        className="w-full py-4 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-black text-base shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        <Flame className="w-5 h-5" />
                        <span>Open Voting (Start 1–10 Scoring)</span>
                      </button>
                    )}

                    {/* State 2: Voting Open, ready to lock */}
                    {isVotingOpen && (
                      <button
                        onClick={handleLockVoting}
                        disabled={isProcessing}
                        className="w-full py-4 px-6 rounded-2xl bg-amber-600 hover:bg-amber-700 active:scale-98 text-white font-black text-base shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        <Lock className="w-5 h-5" />
                        <span>Lock Voting & Compute Tally</span>
                      </button>
                    )}

                    {/* State 3: Voting locked, ready for next */}
                    {isLocked && (
                      <div className="space-y-2">
                        {nextInQueue ? (
                          <button
                            onClick={handleNextPresenter}
                            disabled={isProcessing}
                            className="w-full py-4 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-700 active:scale-98 text-white font-black text-base shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
                          >
                            <span>Reveal Next Presenter ({nextInQueue.name})</span>
                            <ChevronRight className="w-5 h-5" />
                          </button>
                        ) : (
                          <div className="p-4 bg-zinc-100 rounded-2xl text-center text-xs font-semibold text-zinc-600">
                            All queued presenters have been scored! Add more below or end session.
                          </div>
                        )}
                      </div>
                    )}

                    {/* Secondary Action: Undo Last Action */}
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={handleUndo}
                        disabled={isProcessing}
                        className="text-xs text-zinc-500 hover:text-zinc-800 flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-zinc-100 transition-colors"
                        title="Re-open voting or undo accidental lock"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Undo Last Action</span>
                      </button>

                      {currentPresenter && (
                        <span className="text-[11px] text-zinc-400">
                          {isVotingOpen ? 'Voting actively in progress' : 'Voting locked'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                // No current presenter selected
                <div className="py-8 text-center space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                    <Mic className="w-7 h-7" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-zinc-900">No Active Presenter</h3>
                    <p className="text-xs text-zinc-500 mt-1 max-w-xs mx-auto">
                      Enter the presenter’s name below to reveal them on student screens in real time.
                    </p>
                  </div>

                  {presenters.length > 0 && (
                    <button
                      onClick={() => handleReveal(presenters[0].id)}
                      disabled={isProcessing}
                      className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold text-sm shadow-sm transition-all"
                    >
                      Reveal First Presenter ({presenters[0].name})
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Live Presenter Entry Form */}
            <div className="bg-white rounded-3xl p-5 border border-zinc-200/90 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-700 block">
                  Presenter Real-Time Entry
                </span>
                <span className="text-[11px] text-zinc-400">Type name as student presents</span>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCreateAndReveal();
                }}
                className="space-y-2.5"
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Enter student or presentation name..."
                    value={newPresenterName}
                    onChange={(e) => setNewPresenterName(e.target.value)}
                    className="flex-1 px-3.5 py-2.5 text-sm bg-zinc-50 border border-zinc-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={!newPresenterName.trim() || isProcessing}
                    className="flex-1 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors shadow-xs"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Reveal on Stage Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAddPresenter}
                    disabled={!newPresenterName.trim() || isProcessing}
                    className="px-3.5 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Queue Only</span>
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Right Col: Presenter Queue / Roster */}
          <div className="space-y-4">
            <div className="bg-white rounded-3xl p-5 border border-zinc-200/90 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-zinc-900 text-sm">Presentation Queue ({presenters.length})</h3>
              </div>

              {presenters.length === 0 ? (
                <p className="text-xs text-zinc-400 py-4 text-center">
                  No presenters in queue. Add one to begin.
                </p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {presenters.map((p) => {
                    const isCurrent = p.id === currentPresenter?.id;
                    const isCompleted = p.locked_at !== null;

                    return (
                      <div
                        key={p.id}
                        className={`p-3 rounded-2xl border transition-all ${
                          isCurrent
                            ? 'bg-indigo-50/70 border-indigo-300 ring-2 ring-indigo-200'
                            : isCompleted
                            ? 'bg-zinc-50 border-zinc-200/70 opacity-80'
                            : 'bg-white border-zinc-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold text-zinc-400 uppercase">
                              #{p.order_index + 1}
                            </span>
                            <div className="font-bold text-zinc-900 text-xs sm:text-sm truncate">
                              {p.name}
                            </div>
                            {isCompleted && p.average_score !== null && (
                              <div className="text-xs text-indigo-600 font-bold font-mono">
                                Avg: {p.average_score.toFixed(2)}/10
                              </div>
                            )}
                          </div>

                          <div>
                            {!isCurrent && (
                              <button
                                onClick={() => handleReveal(p.id)}
                                className="px-2.5 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-lg text-xs font-semibold transition-colors"
                              >
                                {isCompleted ? 'Revisit' : 'Reveal'}
                              </button>
                            )}
                            {isCurrent && (
                              <span className="px-2 py-0.5 bg-indigo-600 text-white rounded-md text-[10px] font-bold">
                                Current
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ROSTER TAB */}
      {hostTab === 'roster' && (
        <div className="bg-white rounded-3xl p-6 border border-zinc-200/90 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-500">
                  PARTICIPANTS {activeStudents.length}
                </span>
                {allStudents.length > activeStudents.length && (
                  <span className="text-[11px] font-semibold text-zinc-400">
                    ({allStudents.length - activeStudents.length} disconnected)
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 mt-0.5">
                Active students connected to this live room
              </p>
            </div>
            <button
              onClick={onOpenQR}
              className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Invite More</span>
            </button>
          </div>

          {allStudents.length === 0 ? (
            <div className="py-12 text-center text-zinc-400 text-sm">
              No students have joined yet. Share room code{' '}
              <span className="font-mono font-bold text-indigo-600">{room.code}</span> or scan QR code.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {allStudents.map((student) => {
                const isOnline = student.online !== false;
                const hasVoted = Boolean(voteProgress.votedParticipantIds?.includes(student.id));

                return (
                  <div
                    key={student.id}
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 transition-all ${
                      !isOnline
                        ? 'bg-zinc-50/60 border-zinc-200/60 opacity-75'
                        : 'bg-zinc-50 border-zinc-200/90 shadow-xs'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-base select-none shrink-0" aria-label={isOnline ? 'Online' : 'Disconnected'}>
                        {isOnline ? '🟢' : '🔴'}
                      </span>
                      <span className="text-xs font-bold text-zinc-900 truncate">
                        {student.display_name}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!isOnline ? (
                        <span className="text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-lg">
                          Disconnected
                        </span>
                      ) : hasVoted ? (
                        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg flex items-center gap-1">
                          ✓ Voted
                        </span>
                      ) : isVotingOpen ? (
                        <span className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg flex items-center gap-1">
                          ⏳ Voting
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-lg">
                          Ready
                        </span>
                      )}

                      <button
                        onClick={() => handleKick(student.id, student.display_name)}
                        className="p-1 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        title={`Kick ${student.display_name}`}
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* LEADERBOARD TAB */}
      {hostTab === 'leaderboard' && (
        <div className="bg-white rounded-3xl p-6 border border-zinc-200/90 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-zinc-900">Class Leaderboard</h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Live rankings calculated server-side
              </p>
            </div>
            <button
              onClick={() => setIsExportModalOpen(true)}
              className="px-3.5 py-1.5 bg-zinc-900 hover:bg-black text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>Export Results</span>
            </button>
          </div>

          <LeaderboardView
            items={leaderboardItems}
            currentPresenterId={currentPresenter?.id}
            title="Classroom Standings"
          />
        </div>
      )}

      {/* Excel Export Modal */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        room={room}
        presenters={presenters}
        participants={participants}
        leaderboardItems={leaderboardItems}
      />

      {/* End Session Confirmation Modal */}
      {showEndConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-zinc-200 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-zinc-900">Finalize & End Session?</h3>
              <p className="text-xs text-zinc-500 mt-1">
                This will lock all remaining votes, freeze the leaderboard as final, and show the podium to all connected students.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                onClick={() => setShowEndConfirm(false)}
                className="py-2.5 px-3 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleEndSession}
                className="py-2.5 px-3 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors"
              >
                End Session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
