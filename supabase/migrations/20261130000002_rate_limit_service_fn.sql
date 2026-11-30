-- ============================================================
-- Service-role rate limit helper for Edge Functions
-- Phase 3 — Rate Limiting
-- ============================================================
-- Edge Functions run with the service role key; auth.uid() is NULL
-- in that context, so we need a variant that accepts user_id explicitly.
-- This function is SECURITY DEFINER, executable only by service_role.
-- ============================================================

CREATE OR REPLACE FUNCTION check_rate_limit_for_user(
  p_user_id    uuid,
  p_action     text,
  p_limit      integer,
  p_window     text    DEFAULT '1 hour',
  p_window_start timestamptz DEFAULT date_trunc('hour', now())
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  INSERT INTO rate_limits (user_id, action, window_start, count)
  VALUES (p_user_id, p_action, p_window_start, 1)
  ON CONFLICT (user_id, action, window_start)
  DO UPDATE SET count = rate_limits.count + 1
  RETURNING count INTO v_count;

  RETURN v_count <= p_limit;
END;
$$;

-- Only service_role should call this (not regular authenticated users)
REVOKE ALL ON FUNCTION check_rate_limit_for_user(uuid, text, integer, text, timestamptz)
  FROM PUBLIC, authenticated;

GRANT EXECUTE ON FUNCTION check_rate_limit_for_user(uuid, text, integer, text, timestamptz)
  TO service_role;
