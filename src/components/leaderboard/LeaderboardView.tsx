import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, Star, Users, Clock } from 'lucide-react';
import type { LeaderboardItem } from '../../types.ts';

interface LeaderboardViewProps {
  items: LeaderboardItem[];
  isSessionEnded?: boolean;
  currentPresenterId?: string | null;
  compact?: boolean;
  title?: string;
  myVotedPresenterId?: string | null;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  items,
  isSessionEnded = false,
  currentPresenterId,
  title = 'Live Leaderboard',
  myVotedPresenterId,
}) => {
  const lockedItems = items.filter((item) => item.isLocked);
  const pendingItems = items.filter((item) => !item.isLocked);

  // Top 3 items for podium presentation
  const podiumCount = Math.min(lockedItems.length, 3);
  const podiumItems = lockedItems.slice(0, podiumCount);
  const remainingRanked = lockedItems.slice(podiumCount);

  // Determine positions for the podium: 2nd on left, 1st in center, 3rd on right
  const firstPlace = podiumItems[0] || null;
  const secondPlace = podiumItems[1] || null;
  const thirdPlace = podiumItems[2] || null;

  const getMedalEmoji = (rank: number) => {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return `#${rank}`;
  };

  const getRankSuffix = (rank: number) => {
    if (rank === 1) return '1st';
    if (rank === 2) return '2nd';
    if (rank === 3) return '3rd';
    return `#${rank}`;
  };

  return (
    <div className="w-full space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Trophy className="w-4 h-4 text-amber-500" />
          </div>
          <h3 className="font-bold text-zinc-900 text-sm tracking-tight">{title}</h3>
        </div>
        <span className="text-xs text-zinc-500 font-medium">
          {lockedItems.length} of {items.length} completed
        </span>
      </div>

      {/* PODIUM DISPLAY (Top 1-3) */}
      {podiumCount > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="p-4 sm:p-5 rounded-3xl bg-linear-to-b from-amber-500/10 via-indigo-500/5 to-zinc-50/50 border border-amber-200/70 shadow-xs"
        >
          <div className="text-center mb-3">
            <span className="text-[11px] uppercase font-extrabold tracking-wider text-amber-900 bg-amber-100/90 px-3 py-1 rounded-full border border-amber-300">
              {isSessionEnded ? 'Final Class Podium' : 'Top Classroom Standings'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3 items-end pt-2 max-w-lg mx-auto">
            {/* 2nd Place (Left Column) */}
            <div className="flex flex-col items-center">
              {secondPlace ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.3, delay: 0.1 }}
                  className="w-full flex flex-col items-center text-center"
                >
                  <span className="text-2xl sm:text-3xl mb-1 filter drop-shadow-xs">
                    {getMedalEmoji(secondPlace.rank)}
                  </span>
                  <p className="text-xs font-bold text-zinc-900 truncate max-w-[95%] px-1" title={secondPlace.name}>
                    {secondPlace.name}
                  </p>
                  {secondPlace.type === 'group' && (
                    <span className="text-[9px] font-bold uppercase tracking-wider text-purple-700 bg-purple-50 px-1.5 py-0.2 rounded border border-purple-200 mt-0.5">
                      Group
                    </span>
                  )}
                  <div className="flex items-center gap-1 mt-0.5">
                    <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                    <span className="text-xs sm:text-sm font-black text-zinc-800 font-mono">
                      {secondPlace.averageScore !== null ? secondPlace.averageScore.toFixed(2) : '0.00'}
                    </span>
                  </div>
                  <span className="text-[10px] text-zinc-500 font-medium mb-1.5 flex items-center gap-0.5">
                    <Users className="w-2.5 h-2.5" />
                    {secondPlace.voteCount} {secondPlace.voteCount === 1 ? 'vote' : 'votes'}
                  </span>
                  {/* Pillar */}
                  <div className="w-full h-20 sm:h-24 bg-linear-to-b from-slate-200 to-slate-300 border-t-2 border-slate-400 rounded-t-2xl flex flex-col items-center justify-center text-slate-700 shadow-xs">
                    <span className="text-xs font-black uppercase tracking-wider">
                      {getRankSuffix(secondPlace.rank)}
                    </span>
                  </div>
                </motion.div>
              ) : (
                <div className="w-full h-20 sm:h-24 rounded-t-2xl border-2 border-dashed border-zinc-200/80 flex items-center justify-center text-zinc-300 text-xs font-semibold">
                  —
                </div>
              )}
            </div>

            {/* 1st Place (Center Column - Tallest) */}
            <div className="flex flex-col items-center">
              {firstPlace ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.35 }}
                  className="w-full flex flex-col items-center text-center"
                >
                  <span className="text-3xl sm:text-4xl mb-1 filter drop-shadow-sm animate-bounce-short">
                    {getMedalEmoji(firstPlace.rank)}
                  </span>
                  <p className="text-xs sm:text-sm font-black text-amber-950 truncate max-w-[95%] px-1" title={firstPlace.name}>
                    {firstPlace.name}
                  </p>
                  {firstPlace.type === 'group' && (
                    <span className="text-[9px] font-bold uppercase tracking-wider text-purple-900 bg-amber-200/90 px-1.5 py-0.2 rounded border border-purple-300 mt-0.5">
                      Group
                    </span>
                  )}
                  <div className="flex items-center gap-1 mt-0.5">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                    <span className="text-sm sm:text-base font-black text-amber-900 font-mono">
                      {firstPlace.averageScore !== null ? firstPlace.averageScore.toFixed(2) : '0.00'}
                    </span>
                  </div>
                  <span className="text-[10px] text-amber-700 font-semibold mb-1.5 flex items-center gap-0.5">
                    <Users className="w-2.5 h-2.5" />
                    {firstPlace.voteCount} {firstPlace.voteCount === 1 ? 'vote' : 'votes'}
                  </span>
                  {/* Pillar */}
                  <div className="w-full h-28 sm:h-32 bg-linear-to-b from-amber-300 to-amber-400 border-t-2 border-amber-500 rounded-t-2xl flex flex-col items-center justify-center text-amber-950 shadow-md">
                    <span className="text-sm font-black uppercase tracking-wider">
                      {getRankSuffix(firstPlace.rank)}
                    </span>
                  </div>
                </motion.div>
              ) : (
                <div className="w-full h-28 sm:h-32 rounded-t-2xl border-2 border-dashed border-zinc-200/80 flex items-center justify-center text-zinc-300 text-xs font-semibold">
                  —
                </div>
              )}
            </div>

            {/* 3rd Place (Right Column) */}
            <div className="flex flex-col items-center">
              {thirdPlace ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.3, delay: 0.15 }}
                  className="w-full flex flex-col items-center text-center"
                >
                  <span className="text-2xl sm:text-3xl mb-1 filter drop-shadow-xs">
                    {getMedalEmoji(thirdPlace.rank)}
                  </span>
                  <p className="text-xs font-bold text-zinc-900 truncate max-w-[95%] px-1" title={thirdPlace.name}>
                    {thirdPlace.name}
                  </p>
                  {thirdPlace.type === 'group' && (
                    <span className="text-[9px] font-bold uppercase tracking-wider text-purple-700 bg-purple-50 px-1.5 py-0.2 rounded border border-purple-200 mt-0.5">
                      Group
                    </span>
                  )}
                  <div className="flex items-center gap-1 mt-0.5">
                    <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                    <span className="text-xs sm:text-sm font-black text-zinc-800 font-mono">
                      {thirdPlace.averageScore !== null ? thirdPlace.averageScore.toFixed(2) : '0.00'}
                    </span>
                  </div>
                  <span className="text-[10px] text-zinc-500 font-medium mb-1.5 flex items-center gap-0.5">
                    <Users className="w-2.5 h-2.5" />
                    {thirdPlace.voteCount} {thirdPlace.voteCount === 1 ? 'vote' : 'votes'}
                  </span>
                  {/* Pillar */}
                  <div className="w-full h-16 sm:h-20 bg-linear-to-b from-amber-700/15 to-amber-700/25 border-t-2 border-amber-700/40 rounded-t-2xl flex flex-col items-center justify-center text-amber-900 shadow-xs">
                    <span className="text-xs font-black uppercase tracking-wider">
                      {getRankSuffix(thirdPlace.rank)}
                    </span>
                  </div>
                </motion.div>
              ) : (
                <div className="w-full h-16 sm:h-20 rounded-t-2xl border-2 border-dashed border-zinc-200/80 flex items-center justify-center text-zinc-300 text-xs font-semibold">
                  —
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* Empty State */}
      {items.length === 0 && (
        <div className="p-8 text-center rounded-2xl bg-zinc-50 border border-zinc-200/60">
          <Clock className="w-8 h-8 text-zinc-400 mx-auto mb-2 opacity-50" />
          <p className="text-sm font-medium text-zinc-600">No presenters added yet</p>
          <p className="text-xs text-zinc-400 mt-0.5">Rankings will appear here as presentations are scored.</p>
        </div>
      )}

      {/* Remaining Ranked Cards (Rank 4+) */}
      {remainingRanked.length > 0 && (
        <div className="space-y-2 pt-1">
          <span className="text-xs uppercase tracking-wider font-bold text-zinc-400 block px-1">
            Ranked Participants
          </span>
          <div className="space-y-2">
            <AnimatePresence mode="popLayout">
              {remainingRanked.map((item) => {
                const isHighlight = item.id === myVotedPresenterId;
                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                    className={`flex items-center justify-between p-3 rounded-2xl border transition-all ${
                      isHighlight
                        ? 'bg-indigo-50/80 border-indigo-300 ring-2 ring-indigo-200 shadow-xs'
                        : 'bg-white border-zinc-200/80 shadow-xs'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-zinc-100 text-zinc-600 border border-zinc-200 flex items-center justify-center font-bold text-xs shrink-0">
                        #{item.rank}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-zinc-900 text-sm truncate">
                            {item.name}
                          </span>
                          {item.type === 'group' && (
                            <span className="text-[10px] font-bold uppercase text-purple-700 bg-purple-50 px-1.5 py-0.2 rounded border border-purple-200 flex items-center gap-0.5">
                              <Users className="w-2.5 h-2.5" />
                              Group ({item.members?.length || 2})
                            </span>
                          )}
                          {isHighlight && (
                            <span className="text-[10px] uppercase font-bold bg-indigo-600 text-white px-1.5 py-0.5 rounded-md">
                              Your Vote
                            </span>
                          )}
                          {item.id === currentPresenterId && (
                            <span className="text-[10px] uppercase font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 px-1.5 py-0.5 rounded-md">
                              Live
                            </span>
                          )}
                        </div>
                        {item.type === 'group' && item.members && item.members.length > 0 && (
                          <div className="text-[11px] text-zinc-500 truncate max-w-xs mt-0.5" title={item.members.join(', ')}>
                            {item.members.join(', ')}
                          </div>
                        )}
                        <span className="text-[11px] text-zinc-400 flex items-center gap-1 mt-0.5">
                          <Users className="w-3 h-3" />
                          {item.voteCount} {item.voteCount === 1 ? 'vote' : 'votes'}
                        </span>
                      </div>
                    </div>

                    {/* Score */}
                    <div className="flex items-baseline gap-1.5 text-right shrink-0 pl-2">
                      <div className="flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                        <span className="text-base font-black text-zinc-900 font-mono">
                          {item.averageScore !== null ? item.averageScore.toFixed(2) : '—'}
                        </span>
                      </div>
                      <span className="text-xs text-zinc-400 font-medium">/10</span>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Pending / Upcoming Section */}
      {pendingItems.length > 0 && (
        <div className="pt-2">
          <span className="text-xs uppercase tracking-wider font-semibold text-zinc-400 block mb-2 px-1">
            Upcoming / In Progress
          </span>
          <div className="space-y-1.5">
            {pendingItems.map((item) => (
              <div
                key={item.id}
                className={`flex items-center justify-between p-2.5 rounded-xl border border-dashed text-xs ${
                  item.id === currentPresenterId
                    ? 'bg-emerald-50/50 border-emerald-300 text-emerald-900 font-medium'
                    : 'bg-zinc-50/50 border-zinc-200 text-zinc-500'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="w-5 text-center text-[11px] text-zinc-400 font-mono">
                    #{item.orderIndex + 1}
                  </span>
                  <span className="font-semibold truncate">{item.name}</span>
                  {item.type === 'group' && (
                    <span className="text-[9px] font-bold uppercase text-purple-700 bg-purple-50 px-1 py-0.2 rounded border border-purple-200 shrink-0">
                      Group
                    </span>
                  )}
                </div>
                <div>
                  {item.id === currentPresenterId ? (
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full font-bold text-[10px]">
                      Presenting Now
                    </span>
                  ) : (
                    <span className="text-zinc-400 text-[11px]">Queued</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
