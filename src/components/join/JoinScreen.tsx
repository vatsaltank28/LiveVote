import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, ArrowRight, PlusCircle, Users, Shield, History, AlertCircle } from 'lucide-react';
import { sanitizeRoomCode } from '../../lib/constants.ts';
import { getRecentSessions } from '../../lib/storage.ts';
import type { UserSession } from '../../types.ts';

interface JoinScreenProps {
  onJoin: (code: string, displayName: string) => Promise<{ success: boolean; error?: string }>;
  onCreate: (hostName: string) => Promise<{ success: boolean; error?: string }>;
  onRejoin: (session: UserSession) => void;
  onOpenSupabase: () => void;
  initialCode?: string;
}

export const JoinScreen: React.FC<JoinScreenProps> = ({
  onJoin,
  onCreate,
  onRejoin,
  onOpenSupabase,
  initialCode = '',
}) => {
  const [tab, setTab] = useState<'join' | 'create'>('join');
  const [roomCode, setRoomCode] = useState(initialCode);
  const [studentName, setStudentName] = useState('');
  const [hostName, setHostName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [recentSessions, setRecentSessions] = useState<UserSession[]>([]);

  const codeInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setRecentSessions(getRecentSessions());
    if (initialCode) {
      setRoomCode(sanitizeRoomCode(initialCode));
    }
    // Auto focus code input on mobile/desktop
    setTimeout(() => {
      codeInputRef.current?.focus();
    }, 150);
  }, [initialCode]);

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = sanitizeRoomCode(e.target.value);
    setRoomCode(clean);
    if (errorMsg) setErrorMsg(null);
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCode || roomCode.length !== 6) {
      setErrorMsg('Please enter a valid 6-character room code.');
      return;
    }
    if (!studentName.trim()) {
      setErrorMsg('Please enter your name or alias.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await onJoin(roomCode, studentName.trim());
      if (!res.success) {
        setErrorMsg(res.error || 'Could not join room. Check the code and try again.');
      }
    } catch {
      setErrorMsg('Network error while joining. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostName.trim()) {
      setErrorMsg('Please enter a host or professor name.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await onCreate(hostName.trim());
      if (!res.success) {
        setErrorMsg(res.error || 'Failed to create room. Please try again.');
      }
    } catch {
      setErrorMsg('Network error while creating room.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex flex-col items-center justify-center px-4 py-8 max-w-md mx-auto w-full">
      {/* Brand Header */}
      <div className="text-center mb-6 space-y-2">
        <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white font-black text-2xl flex items-center justify-center mx-auto shadow-md">
          LV
        </div>
        <h1 className="text-3xl font-black text-zinc-900 tracking-tight">LiveVote</h1>
        <p className="text-xs text-zinc-500 max-w-xs mx-auto">
          Mobile-first classroom presentation scoring with live leaderboards. No accounts required.
        </p>
      </div>

      {/* Main Join / Create Card */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-zinc-200/90 shadow-sm w-full space-y-5">
        {/* Toggle Mode */}
        <div className="flex p-1 bg-zinc-100 rounded-2xl border border-zinc-200 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setTab('join');
              setErrorMsg(null);
            }}
            className={`flex-1 py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
              tab === 'join'
                ? 'bg-white text-zinc-900 shadow-xs font-bold'
                : 'text-zinc-500 hover:text-zinc-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Join Presentation</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('create');
              setErrorMsg(null);
            }}
            className={`flex-1 py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
              tab === 'create'
                ? 'bg-white text-zinc-900 shadow-xs font-bold'
                : 'text-zinc-500 hover:text-zinc-800'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Host Session</span>
          </button>
        </div>

        {/* Error notification */}
        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2 animate-in fade-in duration-150">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="font-medium leading-relaxed">{errorMsg}</span>
          </div>
        )}

        {/* STUDENT JOIN FORM */}
        {tab === 'join' && (
          <form onSubmit={handleJoinSubmit} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-zinc-700 uppercase tracking-wider block mb-1.5">
                Room Code
              </label>
              <input
                ref={codeInputRef}
                type="text"
                maxLength={6}
                value={roomCode}
                onChange={handleCodeChange}
                placeholder="6-CHAR CODE"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck="false"
                className="w-full text-center text-2xl font-black font-mono tracking-widest py-3 px-4 bg-zinc-50 border border-zinc-300 rounded-2xl focus:ring-2 focus:ring-indigo-600 focus:bg-white focus:outline-hidden uppercase transition-all"
              />
              <span className="text-[11px] text-zinc-400 mt-1 block text-center">
                Ask your professor for the 6-character room code
              </span>
            </div>

            <div>
              <label className="text-xs font-bold text-zinc-700 uppercase tracking-wider block mb-1.5">
                Your Display Name
              </label>
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="e.g. Taylor M."
                maxLength={30}
                className="w-full py-3 px-4 text-sm bg-zinc-50 border border-zinc-300 rounded-2xl focus:ring-2 focus:ring-indigo-600 focus:bg-white focus:outline-hidden transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading || roomCode.length !== 6 || !studentName.trim()}
              className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-50 transition-all cursor-pointer active:scale-98"
            >
              <span>{isLoading ? 'Joining Session...' : 'Join Classroom Session'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* HOST CREATE FORM */}
        {tab === 'create' && (
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-zinc-700 uppercase tracking-wider block mb-1.5">
                Host / Professor Name
              </label>
              <input
                type="text"
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                placeholder="e.g. Prof. Davis"
                maxLength={35}
                className="w-full py-3 px-4 text-sm bg-zinc-50 border border-zinc-300 rounded-2xl focus:ring-2 focus:ring-indigo-600 focus:bg-white focus:outline-hidden transition-all"
              />
              <span className="text-[11px] text-zinc-400 mt-1 block">
                You will receive a 6-character room code to project or share with your students.
              </span>
            </div>

            <button
              type="submit"
              disabled={isLoading || !hostName.trim()}
              className="w-full py-3.5 rounded-2xl bg-zinc-900 hover:bg-black text-white font-bold text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-50 transition-all cursor-pointer active:scale-98"
            >
              <span>{isLoading ? 'Creating Room...' : 'Create Classroom Room'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* Recent sessions for fast reconnect */}
        {recentSessions.length > 0 && (
          <div className="pt-3 border-t border-zinc-100">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1 mb-2">
              <History className="w-3 h-3" />
              <span>Resume Recent Session</span>
            </span>
            <div className="space-y-1.5">
              {recentSessions.slice(0, 2).map((s) => (
                <button
                  key={s.roomId}
                  type="button"
                  onClick={() => onRejoin(s)}
                  className="w-full p-2.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200/80 text-left flex items-center justify-between transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">
                      {s.roomCode}
                    </span>
                    <span className="text-xs font-semibold text-zinc-800 truncate">
                      {s.displayName}
                    </span>
                  </div>
                  <span className="text-[10px] text-zinc-400 uppercase font-bold">
                    {s.isHost ? 'Host' : 'Student'} ➜
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Supabase connection quick link */}
      <div className="mt-4 text-center">
        <button
          onClick={onOpenSupabase}
          className="text-xs text-zinc-400 hover:text-zinc-600 transition-colors"
        >
          Supabase Database & Realtime Settings
        </button>
      </div>
    </div>
  );
};
