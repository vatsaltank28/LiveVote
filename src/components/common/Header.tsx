import React from 'react';
import { Radio, Users, QrCode, Database, LogOut, Copy, Check, Maximize2, Minimize2 } from 'lucide-react';
import type { BackendStatus } from '../../types.ts';

interface HeaderProps {
  roomCode: string;
  isHost: boolean;
  displayName: string;
  participantCount: number;
  backendStatus: BackendStatus;
  onOpenQR: () => void;
  onOpenSupabase: () => void;
  onLeave: () => void;
  projectorMode?: boolean;
  onToggleProjector?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  roomCode,
  isHost,
  displayName,
  participantCount,
  backendStatus,
  onOpenQR,
  onOpenSupabase,
  onLeave,
  projectorMode = false,
  onToggleProjector,
}) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(roomCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-zinc-200/80 shadow-xs">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Left: Brand & Room Code */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-bold text-base shadow-sm">
              LV
            </div>
            <span className="font-bold text-zinc-900 tracking-tight hidden sm:inline text-lg">
              LiveVote
            </span>
          </div>

          <div className="h-4 w-px bg-zinc-200 hidden sm:block" />

          {/* Room Code Badge */}
          <button
            onClick={handleCopyCode}
            title="Click to copy room code"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200/80 border border-zinc-200 transition-colors text-xs font-mono font-bold text-zinc-800 tracking-wider"
          >
            <span>ROOM</span>
            <span className="text-indigo-600 text-sm font-extrabold">{roomCode}</span>
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3 h-3 text-zinc-400" />
            )}
          </button>
        </div>

        {/* Right: Status & Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Connection Mode indicator */}
          <button
            onClick={onOpenSupabase}
            className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
              backendStatus.mode === 'supabase' && backendStatus.connected
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
            }`}
            title="Click to view Supabase database settings & SQL schema"
          >
            <Database className="w-3 h-3" />
            <span>
              {backendStatus.mode === 'supabase' && backendStatus.connected
                ? 'Supabase Live'
                : 'Live Sync Active'}
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          </button>

          {/* Participant count */}
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-50 border border-zinc-200/70 text-xs font-medium text-zinc-700">
            <Users className="w-3.5 h-3.5 text-zinc-400" />
            <span>{participantCount}</span>
          </div>

          {/* QR Code button (especially for Host) */}
          <button
            onClick={onOpenQR}
            aria-label="Show QR Code"
            title="Share Room / QR Code"
            className="p-2 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 transition-colors"
          >
            <QrCode className="w-4 h-4" />
          </button>

          {/* Projector Mode toggle (for Host) */}
          {isHost && onToggleProjector && (
            <button
              onClick={onToggleProjector}
              aria-label="Toggle Projector Mode"
              title={projectorMode ? 'Exit Projector View' : 'Switch to Projector View'}
              className={`p-2 rounded-lg transition-colors hidden sm:flex ${
                projectorMode
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700'
              }`}
            >
              {projectorMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}

          {/* Role badge */}
          <div className="hidden sm:flex items-center gap-1.5 pl-1">
            <span
              className={`px-2 py-0.5 rounded-md text-xs font-semibold uppercase tracking-wider ${
                isHost
                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                  : 'bg-indigo-100 text-indigo-800 border border-indigo-200'
              }`}
            >
              {isHost ? 'Host' : 'Student'}
            </span>
            <span className="text-xs font-medium text-zinc-600 truncate max-w-[100px]" title={displayName}>
              {displayName}
            </span>
          </div>

          {/* Exit / Leave */}
          <button
            onClick={onLeave}
            aria-label="Leave Session"
            title="Leave Session"
            className="p-2 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
