import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, Medal, Star, Flame, Clock } from 'lucide-react';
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
  compact = false,
  title = 'Live Leaderboard',
  myVotedPresenterId,
}) => {
  const lockedItems = items.filter((item) => item.isLocked);
  const pendingItems = items.filter((item) => !item.isLocked);

  const getRankBadge = (rank: number) => {
    if (rank === 1) {
      return (
        <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 border border-amber-300 flex items-center justify-center font-black text-sm shadow-xs">
          🥇
        </div>
      );
    }
    if (rank === 2) {
      return (
        <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 border border-slate-300 flex items-center justify-center font-black text-sm shadow-xs">
          🥈
        </div>
      );
    }
    if (rank === 3) {
      return (
        <div className="w-8 h-8 rounded-xl bg-amber-900/10 text-amber-900 border border-amber-700/30 flex items-center justify-center font-black text-sm shadow-xs">
          🥉
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded-xl bg-zinc-100 text-zinc-600 border border-zinc-200 flex items-center justify-center font-bold text-xs">
        #{rank}
      </div>
    );
  };

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
            {isSessionEnded ? <Trophy className="w-4 h-4 text-amber-500" /> : <Flame className="w-4 h-4" />}
          </div>
          <h3 className="font-bold text-zinc-900 text-sm tracking-tight">{title}</h3>
        </div>
        <span className="text-xs text-zinc-500 font-medium">
          {lockedItems.length} of {items.length} scored
        </span>
      </div>

      {/* Podium for top 3 if session has ended */}
      {isSessionEnded && lockedItems.length >= 2 && (
        <div className="mb-6 p-4 rounded-3xl bg-linear-to-b from-amber-500/10 via-indigo-500/5 to-transparent border border-amber-200/60">
          <div className="text-center mb-3">
            <span className="text-xs uppercase font-extrabold tracking-wider text-amber-800 bg-amber-100/80 px-3 py-1 rounded-full border border-amber-200">
              Final Session Podium
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 items-end pt-2">
            {/* 2nd place */}
            <div className="flex flex-col items-center">
              <div className="text-xl mb-1">🥈</div>
              <div className="text-xs font-bold text-zinc-900 truncate max-w-full">
                {lockedItems[1]?.name || '—'}
              </div>
              <div className="text-[11px] text-zinc-500 font-semibold mb-1">
                {lockedItems[1]?.averageScore?.toFixed(2) || '0.00'}
              </div>
              <div className="w-full h-16 bg-slate-200 border-t-2 border-slate-400 rounded-t-xl flex items-center justify-center text-xs font-extrabold text-slate-700">
                2nd
              </div>
            </div>

            {/* 1st place */}
            <div className="flex flex-col items-center">
              <div className="text-2xl mb-1">👑</div>
              <div className="text-xs font-black text-amber-950 truncate max-w-full">
                {lockedItems[0]?.name || '—'}
              </div>
              <div className="text-xs text-amber-700 font-extrabold mb-1">
                {lockedItems[0]?.averageScore?.toFixed(2) || '0.00'}
              </div>
              <div className="w-full h-24 bg-amber-300 border-t-2 border-amber-500 rounded-t-xl flex items-center justify-center text-sm font-black text-amber-900 shadow-sm">
                1st
              </div>
            </div>

            {/* 3rd place */}
            <div className="flex flex-col items-center">
              <div className="text-xl mb-1">🥉</div>
              <div className="text-xs font-bold text-zinc-900 truncate max-w-full">
                {lockedItems[2]?.name || '—'}
              </div>
              <div className="text-[11px] text-zinc-500 font-semibold mb-1">
                {lockedItems[2]?.averageScore?.toFixed(2) || '0.00'}
              </div>
              <div className="w-full h-12 bg-amber-700/20 border-t-2 border-amber-700/40 rounded-t-xl flex items-center justify-center text-xs font-extrabold text-amber-900">
                3rd
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main List */}
      {items.length === 0 ? (
        <div className="p-8 text-center rounded-2xl bg-zinc-50 border border-zinc-200/60">
          <Clock className="w-8 h-8 text-zinc-400 mx-auto mb-2 opacity-50" />
          <p className="text-sm font-medium text-zinc-600">No presenters added yet</p>
          <p className="text-xs text-zinc-400 mt-0.5">Rankings will appear here as presentations are scored.</p>
        </div>
      ) : (
        <div className="space-y-2">
          <AnimatePresence mode="popLayout">
            {lockedItems.map((item) => {
              const isHighlight = item.id === myVotedPresenterId;
              const isTop3 = item.rank <= 3;

              return (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 350, damping: 28 }}
                  className={`flex items-center justify-between p-3 sm:p-3.5 rounded-2xl border transition-all ${
                    isHighlight
                      ? 'bg-indigo-50/80 border-indigo-300 ring-2 ring-indigo-200 shadow-xs'
                      : isTop3
                      ? 'bg-white border-zinc-200/90 shadow-xs'
                      : 'bg-zinc-50/70 border-zinc-200/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {getRankBadge(item.rank)}

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-zinc-900 text-sm truncate">
                          {item.name}
                        </span>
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
                      <span className="text-[11px] text-zinc-400">
                        Completed presentation
                      </span>
                    </div>
                  </div>

                  {/* Score Tally */}
                  <div className="flex items-baseline gap-1.5 text-right shrink-0 pl-2">
                    <div className="flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                      <span className="text-base sm:text-lg font-black text-zinc-900 font-mono">
                        {item.averageScore !== null ? item.averageScore.toFixed(2) : '—'}
                      </span>
                    </div>
                    <span className="text-xs text-zinc-400 font-medium">/10</span>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {/* Pending Presenters Section */}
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
      )}
    </div>
  );
};
