-- Event comments table
CREATE TABLE IF NOT EXISTS event_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS event_comments_event_id_idx ON event_comments(event_id);
CREATE INDEX IF NOT EXISTS event_comments_created_at_idx ON event_comments(created_at);

ALTER TABLE event_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Participants read comments" ON event_comments;
CREATE POLICY "Participants read comments"
  ON event_comments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM events e
      WHERE e.id = event_id
        AND (
          e.creator_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM event_participants ep
            WHERE ep.event_id = event_comments.event_id
              AND ep.user_id = auth.uid()
          )
        )
    )
  );

DROP POLICY IF EXISTS "Participants insert comments" ON event_comments;
CREATE POLICY "Participants insert comments"
  ON event_comments FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM events e
      WHERE e.id = event_id
        AND (
          e.creator_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM event_participants ep
            WHERE ep.event_id = event_comments.event_id
              AND ep.user_id = auth.uid()
          )
        )
    )
  );

DROP POLICY IF EXISTS "Users delete own comments" ON event_comments;
CREATE POLICY "Users delete own comments"
  ON event_comments FOR DELETE
  USING (user_id = auth.uid());
