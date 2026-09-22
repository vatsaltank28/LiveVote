import React, { useState } from 'react';
import { X, Database, Copy, Check, ExternalLink, ShieldCheck, Terminal, Save, Trash2 } from 'lucide-react';
import { getStoredSupabaseConfig, saveStoredSupabaseConfig, clearStoredSupabaseConfig } from '../../lib/storage.ts';
import type { BackendStatus } from '../../types.ts';

interface SupabaseSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  status: BackendStatus;
  onConfigUpdated: () => void;
}

const SQL_SCHEMA_SNIPPET = `-- LiveVote Schema Setup
-- 1. Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Room status enum
DO $$ BEGIN
  CREATE TYPE room_status AS ENUM ('active', 'ended');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- 3. Rooms table
CREATE TABLE IF NOT EXISTS public.rooms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code VARCHAR(6) NOT NULL UNIQUE,
  host_participant_id UUID NOT NULL,
  status room_status NOT NULL DEFAULT 'active',
  current_presenter_id UUID,
  voting_open BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  ended_at TIMESTAMPTZ
);

-- 4. Participants table
CREATE TABLE IF NOT EXISTS public.participants (
  id UUID PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  is_host BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 5. Presenters table
CREATE TABLE IF NOT EXISTS public.presenters (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type VARCHAR(20) NOT NULL DEFAULT 'individual' CHECK (type IN ('individual', 'group')),
  breakdown_visible BOOLEAN NOT NULL DEFAULT false,
  order_index INT NOT NULL DEFAULT 0,
  revealed_at TIMESTAMPTZ,
  voting_opened_at TIMESTAMPTZ,
  locked_at TIMESTAMPTZ,
  total_score NUMERIC(10,2),
  average_score NUMERIC(4,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.presenters ADD COLUMN IF NOT EXISTS type VARCHAR(20) NOT NULL DEFAULT 'individual';
ALTER TABLE public.presenters ADD COLUMN IF NOT EXISTS breakdown_visible BOOLEAN NOT NULL DEFAULT false;

-- 5b. Presenter Members table (for group presentations)
CREATE TABLE IF NOT EXISTS public.presenter_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  presenter_id UUID NOT NULL REFERENCES public.presenters(id) ON DELETE CASCADE,
  member_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
CREATE INDEX IF NOT EXISTS idx_presenter_members_presenter ON public.presenter_members(presenter_id);

-- 6. Votes table with unique constraint
CREATE TABLE IF NOT EXISTS public.votes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  presenter_id UUID NOT NULL REFERENCES public.presenters(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  score INT NOT NULL CHECK (score >= 1 AND score <= 10),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_presenter_participant_vote UNIQUE (presenter_id, participant_id)
);

-- 7. Server-trusted tally trigger
CREATE OR REPLACE FUNCTION public.compute_presenter_tally()
RETURNS TRIGGER AS $$
DECLARE
  v_total NUMERIC(10,2);
  v_avg NUMERIC(4,2);
BEGIN
  IF (OLD.locked_at IS NULL AND NEW.locked_at IS NOT NULL) THEN
    SELECT COALESCE(SUM(score), 0), COALESCE(ROUND(AVG(score), 2), 0)
    INTO v_total, v_avg
    FROM public.votes WHERE presenter_id = NEW.id;
    NEW.total_score := v_total;
    NEW.average_score := v_avg;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_compute_presenter_tally ON public.presenters;
CREATE TRIGGER trg_compute_presenter_tally
  BEFORE UPDATE ON public.presenters
  FOR EACH ROW EXECUTE FUNCTION public.compute_presenter_tally();

-- 8. Safe Vote Progress RPC & Vote Breakdown RPC
CREATE OR REPLACE FUNCTION public.get_vote_count(p_presenter_id UUID)
RETURNS INT AS $$
  SELECT COUNT(*)::INT FROM public.votes WHERE presenter_id = p_presenter_id;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.get_vote_breakdown(p_presenter_id UUID)
RETURNS TABLE (score INT, count BIGINT) AS $$
  SELECT score, COUNT(*)::BIGINT AS count
  FROM public.votes
  WHERE presenter_id = p_presenter_id
  GROUP BY score
  ORDER BY score DESC;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- 9. Table Grants for Anonymous & Authenticated Roles
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON ROUTINES TO anon, authenticated;

-- 10. Row Level Security Policies
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presenters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presenter_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read rooms" ON public.rooms;
DROP POLICY IF EXISTS "Public create rooms" ON public.rooms;
DROP POLICY IF EXISTS "Public update rooms" ON public.rooms;
CREATE POLICY "Public read rooms" ON public.rooms FOR SELECT USING (true);
CREATE POLICY "Public create rooms" ON public.rooms FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update rooms" ON public.rooms FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Public read participants" ON public.participants;
DROP POLICY IF EXISTS "Participant can join" ON public.participants;
DROP POLICY IF EXISTS "Public update participants" ON public.participants;
DROP POLICY IF EXISTS "Host or participant can remove/leave" ON public.participants;
CREATE POLICY "Public read participants" ON public.participants FOR SELECT USING (true);
CREATE POLICY "Participant can join" ON public.participants FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update participants" ON public.participants FOR UPDATE USING (true);
CREATE POLICY "Host or participant can remove/leave" ON public.participants FOR DELETE USING (true);

DROP POLICY IF EXISTS "Public read presenters" ON public.presenters;
DROP POLICY IF EXISTS "Host insert presenters" ON public.presenters;
DROP POLICY IF EXISTS "Host update presenters" ON public.presenters;
DROP POLICY IF EXISTS "Host delete presenters" ON public.presenters;
CREATE POLICY "Public read presenters" ON public.presenters FOR SELECT USING (true);
CREATE POLICY "Host insert presenters" ON public.presenters FOR INSERT WITH CHECK (true);
CREATE POLICY "Host update presenters" ON public.presenters FOR UPDATE USING (true);
CREATE POLICY "Host delete presenters" ON public.presenters FOR DELETE USING (true);

DROP POLICY IF EXISTS "Public read presenter_members" ON public.presenter_members;
DROP POLICY IF EXISTS "Host insert presenter_members" ON public.presenter_members;
DROP POLICY IF EXISTS "Host update presenter_members" ON public.presenter_members;
DROP POLICY IF EXISTS "Host delete presenter_members" ON public.presenter_members;
CREATE POLICY "Public read presenter_members" ON public.presenter_members FOR SELECT USING (true);
CREATE POLICY "Host insert presenter_members" ON public.presenter_members FOR INSERT WITH CHECK (true);
CREATE POLICY "Host update presenter_members" ON public.presenter_members FOR UPDATE USING (true);
CREATE POLICY "Host delete presenter_members" ON public.presenter_members FOR DELETE USING (true);

DROP POLICY IF EXISTS "Public read votes" ON public.votes;
DROP POLICY IF EXISTS "Public insert votes" ON public.votes;
DROP POLICY IF EXISTS "Public update votes" ON public.votes;
DROP POLICY IF EXISTS "Public delete votes" ON public.votes;
CREATE POLICY "Public read votes" ON public.votes FOR SELECT USING (true);
CREATE POLICY "Public insert votes" ON public.votes FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update votes" ON public.votes FOR UPDATE USING (true);
CREATE POLICY "Public delete votes" ON public.votes FOR DELETE USING (true);

-- 11. Enable Realtime Publications
ALTER TABLE public.rooms REPLICA IDENTITY FULL;
ALTER TABLE public.participants REPLICA IDENTITY FULL;
ALTER TABLE public.presenters REPLICA IDENTITY FULL;
ALTER TABLE public.presenter_members REPLICA IDENTITY FULL;
ALTER TABLE public.votes REPLICA IDENTITY FULL;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.participants;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.presenters;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.presenter_members;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.votes;
EXCEPTION WHEN undefined_object THEN null;
END $$;`;

const SQL_GRANTS_ONLY = `-- 1-Click Fix for Permission Denied (42501)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON ROUTINES TO anon, authenticated;

-- Ensure RLS allows anonymous access
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presenters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presenter_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms REPLICA IDENTITY FULL;
ALTER TABLE public.participants REPLICA IDENTITY FULL;
ALTER TABLE public.presenters REPLICA IDENTITY FULL;
ALTER TABLE public.presenter_members REPLICA IDENTITY FULL;
ALTER TABLE public.votes REPLICA IDENTITY FULL;
DROP POLICY IF EXISTS "Public read rooms" ON public.rooms;
DROP POLICY IF EXISTS "Public create rooms" ON public.rooms;
DROP POLICY IF EXISTS "Public update rooms" ON public.rooms;
CREATE POLICY "Public read rooms" ON public.rooms FOR SELECT USING (true);
CREATE POLICY "Public create rooms" ON public.rooms FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update rooms" ON public.rooms FOR UPDATE USING (true);
DROP POLICY IF EXISTS "Public read participants" ON public.participants;
DROP POLICY IF EXISTS "Participant can join" ON public.participants;
DROP POLICY IF EXISTS "Public update participants" ON public.participants;
DROP POLICY IF EXISTS "Host or participant can remove/leave" ON public.participants;
CREATE POLICY "Public read participants" ON public.participants FOR SELECT USING (true);
CREATE POLICY "Participant can join" ON public.participants FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update participants" ON public.participants FOR UPDATE USING (true);
CREATE POLICY "Host or participant can remove/leave" ON public.participants FOR DELETE USING (true);
DROP POLICY IF EXISTS "Public read presenters" ON public.presenters;
DROP POLICY IF EXISTS "Host insert presenters" ON public.presenters;
DROP POLICY IF EXISTS "Host update presenters" ON public.presenters;
DROP POLICY IF EXISTS "Host delete presenters" ON public.presenters;
CREATE POLICY "Public read presenters" ON public.presenters FOR SELECT USING (true);
CREATE POLICY "Host insert presenters" ON public.presenters FOR INSERT WITH CHECK (true);
CREATE POLICY "Host update presenters" ON public.presenters FOR UPDATE USING (true);
CREATE POLICY "Host delete presenters" ON public.presenters FOR DELETE USING (true);
DROP POLICY IF EXISTS "Public read presenter_members" ON public.presenter_members;
DROP POLICY IF EXISTS "Host insert presenter_members" ON public.presenter_members;
DROP POLICY IF EXISTS "Host update presenter_members" ON public.presenter_members;
DROP POLICY IF EXISTS "Host delete presenter_members" ON public.presenter_members;
CREATE POLICY "Public read presenter_members" ON public.presenter_members FOR SELECT USING (true);
CREATE POLICY "Host insert presenter_members" ON public.presenter_members FOR INSERT WITH CHECK (true);
CREATE POLICY "Host update presenter_members" ON public.presenter_members FOR UPDATE USING (true);
CREATE POLICY "Host delete presenter_members" ON public.presenter_members FOR DELETE USING (true);
DROP POLICY IF EXISTS "Public read votes" ON public.votes;
DROP POLICY IF EXISTS "Public insert votes" ON public.votes;
DROP POLICY IF EXISTS "Public update votes" ON public.votes;
DROP POLICY IF EXISTS "Public delete votes" ON public.votes;
CREATE POLICY "Public read votes" ON public.votes FOR SELECT USING (true);
CREATE POLICY "Public insert votes" ON public.votes FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update votes" ON public.votes FOR UPDATE USING (true);
CREATE POLICY "Public delete votes" ON public.votes FOR DELETE USING (true);

-- Enable Realtime
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.participants;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.presenters;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.presenter_members;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.votes;
EXCEPTION WHEN undefined_object THEN null;
END $$;`;

export const SupabaseSetupModal: React.FC<SupabaseSetupModalProps> = ({
  isOpen,
  onClose,
  status,
  onConfigUpdated,
}) => {
  const existingConfig = getStoredSupabaseConfig();
  const [url, setUrl] = useState(existingConfig?.url || '');
  const [anonKey, setAnonKey] = useState(existingConfig?.anonKey || '');
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedFixSql, setCopiedFixSql] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (!isOpen) return null;

  const handleCopySql = () => {
    navigator.clipboard.writeText(SQL_SCHEMA_SNIPPET);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const handleCopyFixSql = () => {
    navigator.clipboard.writeText(SQL_GRANTS_ONLY);
    setCopiedFixSql(true);
    setTimeout(() => setCopiedFixSql(false), 2500);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (url.trim() && anonKey.trim()) {
      saveStoredSupabaseConfig(url.trim(), anonKey.trim());
      setSavedSuccess(true);
      setTimeout(() => {
        setSavedSuccess(false);
        onConfigUpdated();
      }, 1000);
    }
  };

  const handleClear = () => {
    clearStoredSupabaseConfig();
    setUrl('');
    setAnonKey('');
    onConfigUpdated();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-zinc-200 overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-zinc-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-zinc-900">Supabase Connection & Schema</h3>
              <p className="text-xs text-zinc-500">
                Postgres tables, Realtime changes, RLS, and server-trusted triggers
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-sm">
          {/* Current Status Badge */}
          <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200/80 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 w-3 h-3 rounded-full shrink-0 ${
                  status.connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                }`}
              />
              <div>
                <div className="font-semibold text-zinc-900 flex items-center gap-2">
                  <span>
                    {status.mode === 'supabase' && status.connected
                      ? 'Connected to Supabase Project'
                      : 'Live Multi-Client Sync Active'}
                  </span>
                  <span className="text-xs font-mono font-normal px-2 py-0.5 rounded-full bg-zinc-200/70 text-zinc-700">
                    {status.mode}
                  </span>
                </div>
                <p className="text-xs text-zinc-600 mt-1 leading-relaxed">
                  {status.mode === 'supabase' && status.connected
                    ? 'All database writes, realtime channels, and triggers are running on your Supabase Postgres database.'
                    : 'LiveVote is currently running in zero-setup live mode with cross-window/tab broadcast sync. You can connect your own Supabase project below at any time.'}
                </p>
                {status.error && (
                  <p className="text-xs text-rose-600 mt-1 font-mono">Notice: {status.error}</p>
                )}
              </div>
            </div>
          </div>

          {/* Quick Setup Inputs */}
          <form onSubmit={handleSave} className="space-y-3 bg-zinc-50/50 p-4 rounded-2xl border border-zinc-200">
            <h4 className="font-semibold text-zinc-900 text-xs uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>Connect Supabase Project</span>
            </h4>
            <div className="space-y-2">
              <div>
                <label className="text-xs font-medium text-zinc-700 block mb-1">
                  Supabase Project URL (e.g. https://xyz.supabase.co)
                </label>
                <input
                  type="url"
                  placeholder="https://your-project.supabase.co"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-zinc-700 block mb-1">
                  Supabase Publishable Key (or Anon Key)
                </label>
                <input
                  type="text"
                  placeholder="sb_publishable_... or eyJhbGciOi..."
                  value={anonKey}
                  onChange={(e) => setAnonKey(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savedSuccess ? 'Saved & Connected!' : 'Save & Connect'}</span>
                </button>
                {existingConfig && (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="flex items-center gap-1 px-3 py-2 text-xs text-zinc-600 hover:text-rose-600 hover:bg-zinc-100 rounded-xl transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Disconnect</span>
                  </button>
                )}
              </div>
              <span className="text-[11px] text-zinc-500">
                Or set in <code className="font-mono bg-zinc-200/60 px-1 py-0.5 rounded">.env</code>
              </span>
            </div>
          </form>

          {/* Permission Fix Quick-Action (if experiencing 42501 error) */}
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200/90 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-600" />
                Cross-Device & Permission Fix (42501)
              </span>
              <button
                type="button"
                onClick={handleCopyFixSql}
                className="flex items-center gap-1 px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold transition-colors"
              >
                {copiedFixSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedFixSql ? 'Copied Grant SQL!' : 'Copy Grant SQL'}</span>
              </button>
            </div>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              If other devices get <em>&ldquo;Room not found&rdquo;</em> or Supabase returns <em>&ldquo;permission denied for table rooms&rdquo;</em>, your database is missing anonymous table grants. Click above, open the Supabase SQL Editor, paste and click <strong>Run</strong>.
            </p>
          </div>

          {/* SQL Migration Script Box */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-zinc-900 text-xs">
                <Terminal className="w-4 h-4 text-zinc-500" />
                <span>Postgres Schema & Triggers (SQL)</span>
              </div>
              <button
                onClick={handleCopySql}
                className="flex items-center gap-1.5 px-3 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-lg text-xs font-medium transition-colors"
              >
                {copiedSql ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSql ? 'Copied SQL!' : 'Copy SQL Script'}</span>
              </button>
            </div>
            <div className="relative">
              <pre className="bg-zinc-900 text-zinc-300 p-3.5 rounded-2xl text-xs font-mono overflow-x-auto max-h-48 border border-zinc-800">
                {SQL_SCHEMA_SNIPPET}
              </pre>
            </div>
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              Paste this in the Supabase Dashboard &gt; <strong>SQL Editor</strong> &gt; Click <strong>Run</strong>.
              A full standalone file is also saved at <code className="font-mono bg-zinc-100 px-1 py-0.5 rounded">supabase/schema.sql</code>.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-zinc-100 bg-zinc-50 flex items-center justify-between">
          <a
            href="https://supabase.com/dashboard"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 text-xs text-indigo-600 hover:text-indigo-700 font-medium"
          >
            <span>Open Supabase Dashboard</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-zinc-200 hover:bg-zinc-300 text-zinc-800 rounded-xl text-xs font-semibold transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
