CREATE TABLE IF NOT EXISTS event_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  emoji text NOT NULL CHECK (emoji IN ('👍','🎉','❤️','😂','😮')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(event_id, user_id, emoji)
);

ALTER TABLE event_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reactions_select" ON event_reactions;
CREATE POLICY "reactions_select" ON event_reactions
  FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "reactions_insert" ON event_reactions;
CREATE POLICY "reactions_insert" ON event_reactions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "reactions_delete" ON event_reactions;
CREATE POLICY "reactions_delete" ON event_reactions
  FOR DELETE USING (auth.uid() = user_id);
