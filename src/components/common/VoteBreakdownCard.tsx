import React, { useEffect, useState } from 'react';
import { BarChart2, Eye, EyeOff, Users, Loader2 } from 'lucide-react';
import type { Presenter, VoteBreakdown } from '../../types.ts';
import { getVoteBreakdown, togglePresenterBreakdown } from '../../lib/db.ts';

interface VoteBreakdownCardProps {
  presenter: Presenter;
  roomId?: string;
  isHost?: boolean;
  title?: string;
  onToggleBreakdown?: (presenterId: string, nextState: boolean) => Promise<void>;
  onError?: (errorMessage: string) => void;
}

export const VoteBreakdownCard: React.FC<VoteBreakdownCardProps> = ({
  presenter,
  roomId,
  isHost = false,
  title = 'Vote Breakdown (Score Distribution)',
  onToggleBreakdown,
  onError,
}) => {
  const [breakdown, setBreakdown] = useState<VoteBreakdown | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isToggling, setIsToggling] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Derive visibility: on by default unless explicitly disabled by host (false)
  const isBreakdownVisible = presenter.breakdown_visible !== false;

  useEffect(() => {
    let isMounted = true;
    setBreakdown(null); // Clear previous presenter's breakdown immediately to prevent state bleed
    setIsLoading(true);
    setLocalError(null);

    const fetchBreakdown = async () => {
      try {
        const data = await getVoteBreakdown(presenter.id);
        if (isMounted) {
          setBreakdown(data);
        }
      } catch (err: any) {
        console.warn('Failed to load vote breakdown:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchBreakdown();
    return () => {
      isMounted = false;
    };
  }, [presenter.id, presenter.locked_at]);

  const handleToggleBreakdown = async () => {
    if (!roomId || !isHost || isToggling) return;
    setIsToggling(true);
    setLocalError(null);
    const nextState = !isBreakdownVisible;
    try {
      if (onToggleBreakdown) {
        await onToggleBreakdown(presenter.id, nextState);
      } else {
        await togglePresenterBreakdown(roomId, presenter.id, nextState);
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to toggle vote breakdown';
      console.error('Failed to toggle vote breakdown:', err);
      setLocalError(msg);
      onError?.(msg);
    } finally {
      setIsToggling(false);
    }
  };

  const scoresDesc = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

  return (
    <div className="bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-zinc-200/90 shadow-xs space-y-3.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <BarChart2 className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-bold text-zinc-900 text-xs sm:text-sm">{title}</h4>
            <span className="text-[10px] text-zinc-400 font-medium">
              {breakdown ? `${breakdown.totalVotes} total ${breakdown.totalVotes === 1 ? 'vote' : 'votes'}` : 'Locked results'}
            </span>
          </div>
        </div>

        {/* Host Toggle: Show to class */}
        {isHost && roomId && (
          <button
            type="button"
            onClick={handleToggleBreakdown}
            disabled={isToggling}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              isBreakdownVisible
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100'
                : 'bg-zinc-100 text-zinc-600 border border-zinc-200 hover:bg-zinc-200'
            } ${isToggling ? 'opacity-60 cursor-wait' : ''}`}
            title="Toggle class visibility"
          >
            {isToggling ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-500" />
                <span>Updating...</span>
              </>
            ) : isBreakdownVisible ? (
              <>
                <Eye className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline">Visible to class</span>
                <span className="sm:hidden">Visible</span>
                <span className="text-[10px] text-emerald-700/80 font-normal hidden md:inline ml-0.5">• Click to hide</span>
              </>
            ) : (
              <>
                <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
                <span className="hidden sm:inline">Hidden from class</span>
                <span className="sm:hidden">Hidden</span>
                <span className="text-[10px] text-zinc-500 font-normal hidden md:inline ml-0.5">• Click to show</span>
              </>
            )}
          </button>
        )}
      </div>

      {localError && (
        <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
          {localError}
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        <div className="py-6 flex items-center justify-center text-xs text-zinc-400 gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-500" />
          <span>Computing score distribution...</span>
        </div>
      ) : !breakdown || breakdown.totalVotes === 0 ? (
        <div className="py-4 text-center text-xs text-zinc-400">
          No votes were recorded for this presenter.
        </div>
      ) : (
        <div className="space-y-1.5 pt-1">
          {scoresDesc.map((score) => {
            const count = breakdown.counts[score] || 0;
            const pct = breakdown.totalVotes > 0 ? Math.round((count / breakdown.totalVotes) * 100) : 0;
            const barWidth = breakdown.maxCount > 0 ? (count / breakdown.maxCount) * 100 : 0;
            const hasVotes = count > 0;

            return (
              <div key={score} className="flex items-center gap-2 text-xs">
                {/* Score label */}
                <div className="w-10 font-bold text-zinc-700 font-mono text-right shrink-0 flex items-center justify-end gap-0.5">
                  <span>{score}</span>
                  <span className="text-[10px] text-zinc-400 font-sans">/10</span>
                </div>

                {/* Horizontal Bar */}
                <div className="flex-1 h-5 bg-zinc-100 rounded-md overflow-hidden p-0.5 flex items-center relative">
                  <div
                    className={`h-full rounded-sm transition-all duration-300 ${
                      hasVotes
                        ? score >= 8
                          ? 'bg-emerald-500'
                          : score >= 5
                          ? 'bg-indigo-500'
                          : 'bg-amber-500'
                        : 'bg-transparent'
                    }`}
                    style={{ width: `${barWidth}%` }}
                  />
                  {hasVotes && (
                    <span
                      className={`text-[10px] font-bold px-1.5 absolute right-1.5 ${
                        barWidth > 35 ? 'text-zinc-600' : 'text-zinc-500'
                      }`}
                    >
                      {pct}%
                    </span>
                  )}
                </div>

                {/* Count Badge */}
                <div className="w-12 text-right shrink-0">
                  <span
                    className={`inline-block font-mono text-xs font-bold px-1.5 py-0.5 rounded-md ${
                      hasVotes
                        ? 'bg-zinc-100 text-zinc-900 border border-zinc-200'
                        : 'text-zinc-300'
                    }`}
                  >
                    {count} {count === 1 ? 'vote' : 'votes'}
                  </span>
                </div>
              </div>
            );
          })}

          {/* Quick Summary Footnote */}
          <div className="pt-2 border-t border-zinc-100 flex items-center justify-between text-[11px] text-zinc-500">
            <span className="flex items-center gap-1 font-medium">
              <Users className="w-3 h-3 text-zinc-400" />
              <span>{breakdown.totalVotes} voters participated</span>
            </span>
            {isHost && (
              <span className="text-zinc-500 text-[10px]">
                {isBreakdownVisible
                  ? '✓ Visible to students by default (click toggle above to hide)'
                  : 'Hidden from students (click toggle above to reveal)'}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
