-- Rate limit tracking table
CREATE TABLE IF NOT EXISTS rate_limits (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action     text NOT NULL,
  window_start timestamptz NOT NULL DEFAULT date_trunc('hour', now()),
  count      integer NOT NULL DEFAULT 1,
  UNIQUE (user_id, action, window_start)
);

CREATE INDEX IF NOT EXISTS rate_limits_user_action_window
  ON rate_limits (user_id, action, window_start);

-- Only the user themselves (and service role) can read/write their own rows
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own rate limits" ON rate_limits;
CREATE POLICY "Users read own rate limits" ON rate_limits
  FOR SELECT USING (user_id = auth.uid());

-- Core function: check + increment. Returns TRUE if allowed, FALSE if limit exceeded.
CREATE OR REPLACE FUNCTION check_rate_limit(
  p_action  text,
  p_limit   integer,          -- max calls per window
  p_window  interval DEFAULT '1 hour'
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_window_start timestamptz := date_trunc('hour', now());
  v_count        integer;
BEGIN
  -- Use a 1-hour window; adjust start for other windows
  IF p_window = '1 day'::interval THEN
    v_window_start := date_trunc('day', now());
  ELSIF p_window = '1 minute'::interval THEN
    v_window_start := date_trunc('minute', now());
  END IF;

  INSERT INTO rate_limits (user_id, action, window_start, count)
  VALUES (auth.uid(), p_action, v_window_start, 1)
  ON CONFLICT (user_id, action, window_start)
  DO UPDATE SET count = rate_limits.count + 1
  RETURNING count INTO v_count;

  RETURN v_count <= p_limit;
END;
$$;

GRANT EXECUTE ON FUNCTION check_rate_limit(text, integer, interval) TO authenticated;

-- ── Trigger: rate-limit event creation (20/day for free, 100/day for pro) ──
CREATE OR REPLACE FUNCTION enforce_event_rate_limit()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_plan text;
  v_limit integer;
  v_allowed boolean;
BEGIN
  SELECT plan INTO v_plan FROM profiles WHERE id = auth.uid();
  v_limit := CASE WHEN v_plan = 'pro' THEN 100 ELSE 20 END;

  v_allowed := check_rate_limit('create_event', v_limit, '1 day'::interval);

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Rate limit exceeded: you can create at most % events per day.', v_limit
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_event_rate_limit ON events;
CREATE TRIGGER trg_event_rate_limit
  BEFORE INSERT ON events
  FOR EACH ROW EXECUTE FUNCTION enforce_event_rate_limit();

-- ── Trigger: rate-limit RSVP changes (60/hour) ──────────────────────────────
CREATE OR REPLACE FUNCTION enforce_rsvp_rate_limit()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_allowed boolean;
BEGIN
  v_allowed := check_rate_limit('rsvp', 60, '1 hour'::interval);

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Rate limit exceeded: too many RSVP changes. Try again in an hour.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rsvp_rate_limit ON event_responses;
CREATE TRIGGER trg_rsvp_rate_limit
  BEFORE INSERT OR UPDATE ON event_responses
  FOR EACH ROW EXECUTE FUNCTION enforce_rsvp_rate_limit();

-- ── Trigger: rate-limit friend requests (30/day) ─────────────────────────────
CREATE OR REPLACE FUNCTION enforce_friend_request_rate_limit()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_allowed boolean;
BEGIN
  -- Only rate-limit new requests, not status updates
  IF TG_OP = 'INSERT' THEN
    v_allowed := check_rate_limit('friend_request', 30, '1 day'::interval);
    IF NOT v_allowed THEN
      RAISE EXCEPTION 'Rate limit exceeded: too many friend requests today. Try again tomorrow.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_friend_request_rate_limit ON friendships;
CREATE TRIGGER trg_friend_request_rate_limit
  BEFORE INSERT ON friendships
  FOR EACH ROW EXECUTE FUNCTION enforce_friend_request_rate_limit();

-- Clean up old rate limit rows (keep only last 2 days) — run manually or via pg_cron
-- DELETE FROM rate_limits WHERE window_start < now() - interval '2 days';
