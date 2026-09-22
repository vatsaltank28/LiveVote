import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle2,
  Lock,
  Flame,
  Award,
  Users,
  Mic,
  BarChart3,
  Clock,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { submitVote } from '../../lib/db.ts';
import { triggerHaptic } from '../../lib/haptics.ts';
import { SCORE_LABELS } from '../../lib/constants.ts';
import { getLocalVote } from '../../lib/storage.ts';
import { LeaderboardView } from '../leaderboard/LeaderboardView.tsx';
import { VoteBreakdownCard } from '../common/VoteBreakdownCard.tsx';
import type { Room, Presenter, Participant, VoteProgress, LeaderboardItem } from '../../types.ts';

interface StudentViewProps {
  room: Room;
  currentPresenter: Presenter | null;
  participants: Participant[];
  voteProgress: VoteProgress;
  leaderboardItems: LeaderboardItem[];
  participantId: string;
  displayName: string;
  onRefreshProgress: () => void;
}

export const StudentView: React.FC<StudentViewProps> = ({
  room,
  currentPresenter,
  participants,
  voteProgress,
  leaderboardItems,
  participantId,
  displayName,
  onRefreshProgress,
}) => {
  const [selectedScore, setSelectedScore] = useState<number | null>(voteProgress.myScore || null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'vote' | 'leaderboard'>('vote');
  const [showRevealAnimation, setShowRevealAnimation] = useState(false);
  const [showCountdown, setShowCountdown] = useState(false);
  const [countdownNum, setCountdownNum] = useState<number | null>(null);

  const prevPresenterIdRef = useRef<string | null>(null);
  const prevVotingOpenRef = useRef<boolean>(room.voting_open);

  // Sync selected score if voteProgress updates with a recorded score
  useEffect(() => {
    if (voteProgress.myScore) {
      setSelectedScore(voteProgress.myScore);
    }
  }, [voteProgress.myScore]);

  // Trigger full-screen reveal animation when presenter changes
  useEffect(() => {
    if (currentPresenter && currentPresenter.id !== prevPresenterIdRef.current) {
      prevPresenterIdRef.current = currentPresenter.id;
      setShowRevealAnimation(true);
      setSubmitError(null);
      triggerHaptic('medium');
      const localVote = getLocalVote(currentPresenter.id);
      setSelectedScore(localVote);

      const timer = setTimeout(() => {
        setShowRevealAnimation(false);
      }, 2800);
      return () => clearTimeout(timer);
    }
  }, [currentPresenter?.id]);

  // Trigger quick countdown animation when voting is opened
  useEffect(() => {
    if (room.voting_open && !prevVotingOpenRef.current && currentPresenter) {
      prevVotingOpenRef.current = true;
      triggerHaptic('light');
      setShowCountdown(true);
      setCountdownNum(3);

      const c2 = setTimeout(() => setCountdownNum(2), 700);
      const c1 = setTimeout(() => setCountdownNum(1), 1400);
      const cDone = setTimeout(() => {
        setShowCountdown(false);
        setCountdownNum(null);
        triggerHaptic('success');
      }, 2100);

      return () => {
        clearTimeout(c2);
        clearTimeout(c1);
        clearTimeout(cDone);
      };
    }
    prevVotingOpenRef.current = room.voting_open;
  }, [room.voting_open, currentPresenter?.id]);

  const handleScoreSelect = (score: number) => {
    if (voteProgress.hasVoted || !room.voting_open || currentPresenter?.locked_at) return;
    setSubmitError(null);
    setSelectedScore(score);
    triggerHaptic('light');
  };

  const handleSubmit = async () => {
    if (!currentPresenter || selectedScore === null || isSubmitting || voteProgress.hasVoted || isLocked || !isVotingOpen) return;

    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const res = await submitVote(currentPresenter.id, participantId, selectedScore, room.id);
      if (res.success) {
        triggerHaptic('success');
        onRefreshProgress();
      } else {
        setSubmitError(res.error || 'Failed to submit vote. Please try again.');
        triggerHaptic('warning');
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'Network error submitting vote.');
      triggerHaptic('warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLocked = Boolean(currentPresenter?.locked_at);
  const isVotingOpen = room.voting_open && !isLocked;
  const isWaitingForVoting = Boolean(currentPresenter && !room.voting_open && !isLocked);

  // 1. SESSION ENDED STATE
  if (room.status === 'ended') {
    return (
      <div className="max-w-md mx-auto px-4 py-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto shadow-sm">
            <Award className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black text-zinc-900 tracking-tight">Session Concluded</h2>
          <p className="text-sm text-zinc-500">
            The presentation session has ended. Check out the final classroom rankings!
          </p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-zinc-200/90 shadow-sm">
          <LeaderboardView
            items={leaderboardItems}
            isSessionEnded={true}
            title="Final Leaderboard"
            myVotedPresenterId={currentPresenter?.id}
          />
        </div>
      </div>
    );
  }

  // 2. WAITING ROOM (No presenter revealed yet)
  if (!currentPresenter) {
    return (
      <div className="max-w-md mx-auto px-4 py-8 space-y-6">
        <div className="bg-white rounded-3xl p-6 border border-zinc-200/90 shadow-sm text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto relative">
            <Clock className="w-8 h-8" />
            <span className="absolute -top-1 -right-1 flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-4 w-4 bg-indigo-600" />
            </span>
          </div>

          <div>
            <h2 className="text-xl font-bold text-zinc-900">Waiting for Host to Begin</h2>
            <p className="text-xs text-zinc-500 mt-1">
              Welcome, <span className="font-semibold text-zinc-800">{displayName}</span>! The professor will introduce the first presenter shortly.
            </p>
          </div>

          {/* Room Code Badge */}
          <div className="p-3 bg-zinc-50 rounded-2xl border border-zinc-200 font-mono">
            <span className="text-[11px] text-zinc-400 block uppercase font-bold tracking-widest">
              Connected to Room
            </span>
            <span className="text-2xl font-extrabold text-indigo-700 tracking-wider">
              {room.code}
            </span>
          </div>

          {/* Joined Peers */}
          <div className="pt-2 border-t border-zinc-100 text-left">
            <div className="flex items-center justify-between text-xs font-semibold text-zinc-600 mb-2">
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-zinc-400" />
                Classmates in Room ({participants.filter((p) => p.online !== false).length})
              </span>
              <span className="text-[11px] text-emerald-600 font-bold">● Active</span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {participants.filter((p) => p.online !== false).map((p) => (
                <span
                  key={p.id}
                  className={`text-xs px-2.5 py-1 rounded-full border ${
                    p.id === participantId
                      ? 'bg-indigo-600 text-white border-indigo-600 font-semibold'
                      : p.is_host
                      ? 'bg-amber-50 text-amber-900 border-amber-200 font-medium'
                      : 'bg-zinc-100 text-zinc-700 border-zinc-200'
                  }`}
                >
                  {p.display_name} {p.id === participantId && '(You)'} {p.is_host && '★'}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. FULL SCREEN PRESENTER REVEAL OVERLAY (Motion Animated)
  const renderRevealOverlay = () => {
    if (!showRevealAnimation) return null;
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.05 }}
        transition={{ duration: 0.3 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-indigo-950/85 backdrop-blur-md text-white text-center"
      >
        <div className="space-y-4 max-w-sm">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', delay: 0.1 }}
            className="w-16 h-16 rounded-3xl bg-indigo-500/30 text-indigo-300 border border-indigo-400/40 flex items-center justify-center mx-auto"
          >
            <Mic className="w-8 h-8 text-white" />
          </motion.div>

          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2 }}
          >
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-widest text-indigo-300 bg-indigo-900/60 px-3 py-1 rounded-full border border-indigo-700">
                Now Presenting
              </span>
              {currentPresenter.type === 'group' && (
                <span className="text-xs font-bold uppercase tracking-widest text-purple-300 bg-purple-900/60 px-3 py-1 rounded-full border border-purple-700 flex items-center gap-1">
                  <Users className="w-3 h-3 text-purple-300" />
                  Group
                </span>
              )}
            </div>
            <h1 className="text-3xl sm:text-4xl font-black mt-3 text-white tracking-tight leading-tight">
              {currentPresenter.name}
            </h1>
            {currentPresenter.type === 'group' && currentPresenter.members && currentPresenter.members.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5 mt-3 max-w-xs mx-auto">
                {currentPresenter.members.map((m, idx) => (
                  <span
                    key={idx}
                    className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-indigo-900/80 text-indigo-100 border border-indigo-700"
                  >
                    {m}
                  </span>
                ))}
              </div>
            )}
            <p className="text-xs text-indigo-200 mt-2">
              Pay attention to the presentation! Voting will open when they wrap up.
            </p>
          </motion.div>
        </div>
      </motion.div>
    );
  };

  // 4. MAIN VOTING & LEADERBOARD VIEW
  return (
    <div className="max-w-md mx-auto px-4 py-4 space-y-4">
      {/* Reveal splash if active */}
      <AnimatePresence>{renderRevealOverlay()}</AnimatePresence>

      {/* Countdown modal if voting just opened */}
      <AnimatePresence>
        {showCountdown && countdownNum && (
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.5 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 backdrop-blur-xs pointer-events-none"
          >
            <div className="text-center text-white">
              <span className="text-xs uppercase font-extrabold tracking-widest text-indigo-300 block mb-2">
                Voting Commencing
              </span>
              <div className="text-8xl font-black font-mono text-white animate-pulse">
                {countdownNum}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* View Switcher Tabs (Voting vs Leaderboard) */}
      <div className="flex p-1 bg-zinc-100 rounded-2xl border border-zinc-200 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('vote')}
          className={`flex-1 py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
            activeTab === 'vote'
              ? 'bg-white text-zinc-900 shadow-xs'
              : 'text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <Mic className="w-3.5 h-3.5" />
          <span>Active Presenter</span>
          {isVotingOpen && !voteProgress.hasVoted && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('leaderboard')}
          className={`flex-1 py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
            activeTab === 'leaderboard'
              ? 'bg-white text-zinc-900 shadow-xs'
              : 'text-zinc-500 hover:text-zinc-800'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Leaderboard</span>
          {leaderboardItems.some((l) => l.isLocked) && (
            <span className="text-[10px] bg-zinc-200 text-zinc-700 px-1.5 py-0.2 rounded-full">
              {leaderboardItems.filter((l) => l.isLocked).length}
            </span>
          )}
        </button>
      </div>

      {/* Tab: Leaderboard */}
      {activeTab === 'leaderboard' && (
        <div className="bg-white rounded-3xl p-5 border border-zinc-200/90 shadow-sm">
          <LeaderboardView
            items={leaderboardItems}
            currentPresenterId={currentPresenter.id}
            myVotedPresenterId={currentPresenter.id}
          />
        </div>
      )}

      {/* Tab: Vote */}
      {activeTab === 'vote' && (
        <div className="space-y-4">
          {/* Presenter Banner */}
          <div className="bg-white rounded-3xl p-5 border border-zinc-200/90 shadow-sm relative overflow-hidden">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-100">
                    <Mic className="w-3 h-3" />
                    <span>Presenter #{currentPresenter.order_index + 1}</span>
                  </span>
                  {currentPresenter.type === 'group' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200">
                      <Users className="w-3 h-3 text-purple-600" />
                      <span>Group Presentation</span>
                    </span>
                  )}
                </div>
                <h2 className="text-2xl font-black text-zinc-900 mt-2 tracking-tight">
                  {currentPresenter.name}
                </h2>
                {currentPresenter.type === 'group' && currentPresenter.members && currentPresenter.members.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {currentPresenter.members.map((m, idx) => (
                      <span
                        key={idx}
                        className="text-xs font-semibold px-2.5 py-0.5 bg-zinc-100 text-zinc-800 rounded-lg border border-zinc-200"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Status Pill */}
              <div className="shrink-0">
                {isLocked ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-zinc-800 text-white shadow-xs">
                    <Lock className="w-3 h-3 text-zinc-300" />
                    <span>Voting has ended</span>
                  </span>
                ) : isVotingOpen ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 animate-pulse">
                    <Flame className="w-3 h-3 text-emerald-600" />
                    <span>Voting Open</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                    <Clock className="w-3 h-3 text-amber-600" />
                    <span>Presenting</span>
                  </span>
                )}
              </div>
            </div>

            {/* Voting Progress Count */}
            <div className="mt-4 pt-3 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-500">
              <span className="flex items-center gap-1 font-medium">
                <Users className="w-3.5 h-3.5 text-zinc-400" />
                Live Participation
              </span>
              <span className="font-bold text-zinc-800">
                {voteProgress.votedCount} of {voteProgress.totalEligible} submitted
              </span>
            </div>
            {/* Progress Bar */}
            <div className="w-full h-1.5 bg-zinc-100 rounded-full mt-1.5 overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                style={{
                  width: `${
                    voteProgress.totalEligible > 0
                      ? Math.min(100, (voteProgress.votedCount / voteProgress.totalEligible) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>

          {/* Voting Action Container */}
          {isLocked ? (
            // State: Locked
            <div className="bg-zinc-50 rounded-3xl p-6 border border-zinc-200 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-zinc-200/80 text-zinc-700 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-zinc-900 tracking-tight">Voting has ended</h3>
                <p className="text-xs text-zinc-500 mt-1">
                  The host has locked scoring for this presenter.
                </p>
              </div>

              {currentPresenter.average_score !== null && (
                <div className="p-4 bg-white rounded-2xl border border-zinc-200/80 max-w-xs mx-auto shadow-xs space-y-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 block">
                    Final Presenter Score
                  </span>
                  <div className="text-3xl font-black text-indigo-700 font-mono">
                    {currentPresenter.average_score.toFixed(2)}
                    <span className="text-sm font-semibold text-zinc-400"> / 10</span>
                  </div>
                  {voteProgress.myScore && (
                    <div className="text-xs text-zinc-600 font-medium pt-2 border-t border-zinc-100 flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>
                        Your score was <strong className="text-zinc-900">{voteProgress.myScore}/10</strong>
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Vote Breakdown automatically visible to participants by default unless host disabled it */}
              {currentPresenter.breakdown_visible !== false && (
                <div className="mt-4 pt-2 text-left">
                  <VoteBreakdownCard
                    key={`student-breakdown-${currentPresenter.id}`}
                    presenter={currentPresenter}
                    roomId={room.id}
                    isHost={false}
                  />
                </div>
              )}
            </div>
          ) : isWaitingForVoting ? (
            // State: Waiting for voting to open
            <div className="bg-amber-50/60 rounded-3xl p-6 border border-amber-200/80 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                <Clock className="w-6 h-6 animate-pulse" />
              </div>
              <div className="max-w-xs mx-auto">
                <h3 className="text-base font-bold text-amber-950">Presentation in Progress</h3>
                <p className="text-xs text-amber-800/80 mt-1 leading-relaxed">
                  Focus on the presenter. The professor will open the 1–10 scoring buttons once the presentation concludes.
                </p>
              </div>

              {/* Disabled Preview of Buttons */}
              <div className="pt-2 opacity-40 pointer-events-none">
                <div className="grid grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <div
                      key={num}
                      className="py-3 bg-zinc-200 text-zinc-600 rounded-xl font-bold text-sm"
                    >
                      {num}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            // State: Voting Open!
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200/90 shadow-sm space-y-4">
              {voteProgress.hasVoted ? (
                // Already Voted Confirmation
                <div className="text-center py-4 space-y-3">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-zinc-900">Vote Locked In!</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      You rated {currentPresenter.name}{' '}
                      <span className="font-bold text-indigo-600">
                        {voteProgress.myScore || selectedScore}/10
                      </span>
                    </p>
                  </div>
                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-2xl text-xs text-emerald-800 font-medium">
                    Waiting for professor to lock and reveal rankings.
                  </div>
                </div>
              ) : (
                // Interactive 1-10 Buttons
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-700">
                      Score this Presentation
                    </span>
                    {selectedScore && (
                      <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">
                        {SCORE_LABELS[selectedScore]}
                      </span>
                    )}
                  </div>

                  {/* 1-10 Big Touch Buttons */}
                  <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
                      const isSelected = selectedScore === score;
                      return (
                        <button
                          key={score}
                          type="button"
                          onClick={() => handleScoreSelect(score)}
                          className={`h-14 sm:h-16 rounded-2xl font-black text-lg sm:text-xl transition-all flex flex-col items-center justify-center ${
                            isSelected
                              ? 'bg-indigo-600 text-white shadow-md scale-105 ring-4 ring-indigo-200'
                              : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-800 active:scale-95'
                          }`}
                        >
                          <span>{score}</span>
                          <span className="text-[9px] font-semibold opacity-70 tracking-tight leading-none">
                            {score === 1 ? 'Min' : score === 10 ? 'Max' : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Submit Button */}
                  <button
                    type="button"
                    disabled={selectedScore === null || isSubmitting}
                    onClick={handleSubmit}
                    className={`w-full py-3.5 rounded-2xl font-bold text-sm tracking-wide shadow-sm flex items-center justify-center gap-2 transition-all ${
                      selectedScore !== null && !isSubmitting
                        ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer active:scale-98'
                        : 'bg-zinc-100 text-zinc-400 cursor-not-allowed border border-zinc-200'
                    }`}
                  >
                    {isSubmitting ? (
                      <span>Recording Vote...</span>
                    ) : selectedScore !== null ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Submit {selectedScore} / 10</span>
                      </>
                    ) : (
                      <span>Select a Score (1–10)</span>
                    )}
                  </button>

                  {submitError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  <p className="text-[11px] text-zinc-400 text-center font-medium">
                    Scores are anonymous to peers. One vote per student.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
