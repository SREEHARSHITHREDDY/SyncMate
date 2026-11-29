CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('event_invite','rsvp_update','poll_vote','event_reminder','reaction')),
  title text NOT NULL,
  body text NOT NULL,
  event_id uuid REFERENCES events(id) ON DELETE CASCADE,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_select" ON notifications;
CREATE POLICY "notifications_select" ON notifications
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_insert" ON notifications;
CREATE POLICY "notifications_insert" ON notifications
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "notifications_update" ON notifications;
CREATE POLICY "notifications_update" ON notifications
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "notifications_delete" ON notifications;
CREATE POLICY "notifications_delete" ON notifications
  FOR DELETE USING (auth.uid() = user_id);

-- Trigger: notify invited users when added to event_responses
CREATE OR REPLACE FUNCTION notify_event_invite()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  ev RECORD;
  inviter_name text;
BEGIN
  SELECT e.title, p.name INTO ev
  FROM events e
  JOIN profiles p ON p.id = e.creator_id
  WHERE e.id = NEW.event_id;

  INSERT INTO notifications(user_id, type, title, body, event_id)
  VALUES (
    NEW.user_id,
    'event_invite',
    'You''ve been invited!',
    ev.name || ' invited you to "' || ev.title || '"',
    NEW.event_id
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_event_invite ON event_responses;
CREATE TRIGGER trg_notify_event_invite
  AFTER INSERT ON event_responses
  FOR EACH ROW
  EXECUTE FUNCTION notify_event_invite();

-- Trigger: notify event creator when someone updates their RSVP
CREATE OR REPLACE FUNCTION notify_rsvp_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  ev RECORD;
  responder_name text;
BEGIN
  IF OLD.commitment_status IS NOT DISTINCT FROM NEW.commitment_status THEN
    RETURN NEW;
  END IF;

  SELECT e.title, e.creator_id, p.name INTO ev
  FROM events e
  JOIN profiles p ON p.id = NEW.user_id
  WHERE e.id = NEW.event_id;

  IF ev.creator_id = NEW.user_id THEN
    RETURN NEW;
  END IF;

  INSERT INTO notifications(user_id, type, title, body, event_id)
  VALUES (
    ev.creator_id,
    'rsvp_update',
    'RSVP update',
    ev.name || ' is ' || NEW.commitment_status || ' for "' || ev.title || '"',
    NEW.event_id
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_rsvp_update ON event_responses;
CREATE TRIGGER trg_notify_rsvp_update
  AFTER UPDATE ON event_responses
  FOR EACH ROW
  EXECUTE FUNCTION notify_rsvp_update();
