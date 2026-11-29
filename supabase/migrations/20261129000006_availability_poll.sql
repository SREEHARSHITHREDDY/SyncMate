-- Availability polls: one poll per event
CREATE TABLE IF NOT EXISTS polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  question text NOT NULL DEFAULT 'When works best for you?',
  slots jsonb NOT NULL DEFAULT '[]',  -- [{ label: "Sat 3pm", iso: "2026-01-01T15:00:00Z" }, ...]
  closes_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(event_id)
);

-- Votes: one row per user per slot index
CREATE TABLE IF NOT EXISTS poll_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  slot_index integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(poll_id, user_id, slot_index)
);

-- RLS
ALTER TABLE polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE poll_votes ENABLE ROW LEVEL SECURITY;

-- Polls: visible to event attendees (anyone with an event_response for that event)
DROP POLICY IF EXISTS "polls_select" ON polls;
CREATE POLICY "polls_select" ON polls
  FOR SELECT USING (
    auth.uid() IS NOT NULL AND (
      created_by = auth.uid()
      OR EXISTS (
        SELECT 1 FROM event_responses er
        WHERE er.event_id = polls.event_id AND er.user_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM events e
        WHERE e.id = polls.event_id AND e.creator_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "polls_insert" ON polls;
CREATE POLICY "polls_insert" ON polls
  FOR INSERT WITH CHECK (
    auth.uid() = created_by AND
    EXISTS (
      SELECT 1 FROM events e WHERE e.id = event_id AND e.creator_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "polls_delete" ON polls;
CREATE POLICY "polls_delete" ON polls
  FOR DELETE USING (created_by = auth.uid());

-- Poll votes: users can vote / see votes on polls they can see
DROP POLICY IF EXISTS "poll_votes_select" ON poll_votes;
CREATE POLICY "poll_votes_select" ON poll_votes
  FOR SELECT USING (
    auth.uid() IS NOT NULL AND
    EXISTS (
      SELECT 1 FROM polls p WHERE p.id = poll_id
    )
  );

DROP POLICY IF EXISTS "poll_votes_insert" ON poll_votes;
CREATE POLICY "poll_votes_insert" ON poll_votes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "poll_votes_delete" ON poll_votes;
CREATE POLICY "poll_votes_delete" ON poll_votes
  FOR DELETE USING (auth.uid() = user_id);
