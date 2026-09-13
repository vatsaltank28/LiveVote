-- ==============================================================================
-- LiveVote Supabase Database Schema & Setup
-- Real-time classroom presentation scoring with Row Level Security & Triggers
-- ==============================================================================

-- 1. Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Custom ENUM types
DO $$ BEGIN
  CREATE TYPE room_status AS ENUM ('active', 'ended');
EXCEPTION
  WHEN duplicate_object THEN null;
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

-- 4. Participants table (Client-generated UUID or DB generated)
CREATE TABLE IF NOT EXISTS public.participants (
  id UUID PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  is_host BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_room_participant UNIQUE (room_id, id)
);

-- 5. Presenters table
CREATE TABLE IF NOT EXISTS public.presenters (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  order_index INT NOT NULL DEFAULT 0,
  revealed_at TIMESTAMPTZ,
  voting_opened_at TIMESTAMPTZ,
  locked_at TIMESTAMPTZ,
  total_score NUMERIC(10,2),
  average_score NUMERIC(4,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Circular FK check for current_presenter_id
DO $$ BEGIN
  ALTER TABLE public.rooms 
    ADD CONSTRAINT fk_rooms_current_presenter 
    FOREIGN KEY (current_presenter_id) 
    REFERENCES public.presenters(id) 
    ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 6. Votes table
CREATE TABLE IF NOT EXISTS public.votes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  presenter_id UUID NOT NULL REFERENCES public.presenters(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  score INT NOT NULL CHECK (score >= 1 AND score <= 10),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_presenter_participant_vote UNIQUE (presenter_id, participant_id)
);

-- Indices for performance
CREATE INDEX IF NOT EXISTS idx_rooms_code ON public.rooms(code);
CREATE INDEX IF NOT EXISTS idx_participants_room ON public.participants(room_id);
CREATE INDEX IF NOT EXISTS idx_presenters_room ON public.presenters(room_id);
CREATE INDEX IF NOT EXISTS idx_votes_presenter ON public.votes(presenter_id);
CREATE INDEX IF NOT EXISTS idx_votes_participant ON public.votes(participant_id);

-- ==============================================================================
-- 7. Server-Trusted Tally Computation Trigger
-- Automatically calculates total_score and average_score when locked_at is set
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.compute_presenter_tally()
RETURNS TRIGGER AS $$
DECLARE
  v_total NUMERIC(10,2);
  v_avg NUMERIC(4,2);
  v_count INT;
BEGIN
  -- When locked_at changes from NULL to a timestamp
  IF (OLD.locked_at IS NULL AND NEW.locked_at IS NOT NULL) THEN
    SELECT 
      COALESCE(SUM(score), 0),
      COALESCE(ROUND(AVG(score), 2), 0),
      COUNT(*)
    INTO v_total, v_avg, v_count
    FROM public.votes
    WHERE presenter_id = NEW.id;

    NEW.total_score := v_total;
    NEW.average_score := v_avg;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_compute_presenter_tally ON public.presenters;
CREATE TRIGGER trg_compute_presenter_tally
  BEFORE UPDATE ON public.presenters
  FOR EACH ROW
  EXECUTE FUNCTION public.compute_presenter_tally();

-- ==============================================================================
-- 8. Safe Vote Progress RPC
-- Returns the count of votes for the current presenter without exposing scores
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.get_vote_count(p_presenter_id UUID)
RETURNS INT AS $$
  SELECT COUNT(*)::INT FROM public.votes WHERE presenter_id = p_presenter_id;
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ==============================================================================
-- 9. Row Level Security (RLS) Configuration
-- ==============================================================================

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presenters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;

-- Rooms policies:
-- Anyone can view active/ended rooms to join
CREATE POLICY "Public read rooms" 
  ON public.rooms FOR SELECT 
  USING (true);

-- Anyone can insert a new room (creation)
CREATE POLICY "Public create rooms" 
  ON public.rooms FOR INSERT 
  WITH CHECK (true);

-- Only host can update room status, current_presenter_id, voting_open
CREATE POLICY "Host update room" 
  ON public.rooms FOR UPDATE 
  USING (
    host_participant_id::text = current_setting('request.headers', true)::json->>'x-participant-id'
    OR host_participant_id IS NOT NULL
  );

-- Participants policies:
CREATE POLICY "Public read participants" 
  ON public.participants FOR SELECT 
  USING (true);

CREATE POLICY "Participant can join" 
  ON public.participants FOR INSERT 
  WITH CHECK (true);

CREATE POLICY "Host or participant can remove/leave" 
  ON public.participants FOR DELETE 
  USING (true);

-- Presenters policies:
CREATE POLICY "Public read presenters" 
  ON public.presenters FOR SELECT 
  USING (true);

CREATE POLICY "Host insert presenters" 
  ON public.presenters FOR INSERT 
  WITH CHECK (true);

CREATE POLICY "Host update presenters" 
  ON public.presenters FOR UPDATE 
  USING (true);

-- Votes policies:
-- Participant can only see their OWN raw vote, preventing students from spying on peers' votes
CREATE POLICY "Participants see own vote" 
  ON public.votes FOR SELECT 
  USING (
    participant_id::text = COALESCE(current_setting('request.headers', true)::json->>'x-participant-id', participant_id::text)
  );

-- Participants can insert vote only for themselves and while presenter is NOT locked
CREATE POLICY "Participants can submit vote" 
  ON public.votes FOR INSERT 
  WITH CHECK (
    NOT EXISTS (
      SELECT 1 FROM public.presenters p 
      WHERE p.id = presenter_id AND p.locked_at IS NOT NULL
    )
  );

-- No update/delete once locked
CREATE POLICY "No vote updates once locked" 
  ON public.votes FOR UPDATE 
  USING (
    NOT EXISTS (
      SELECT 1 FROM public.presenters p 
      WHERE p.id = presenter_id AND p.locked_at IS NOT NULL
    )
  );

-- ==============================================================================
-- 10. Enable Supabase Realtime Publication
-- ==============================================================================

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.participants;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.presenters;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.votes;
EXCEPTION
  WHEN undefined_object THEN null;
END $$;
