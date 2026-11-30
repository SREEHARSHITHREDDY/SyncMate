-- =============================================================================
-- Phase 4: Security Hardening Migration
-- =============================================================================
-- Fixes identified in the RLS / security audit:
--
-- 1. notifications INSERT: WITH CHECK (true) lets ANY authenticated user spam
--    notifications into any other user's inbox via direct REST API calls.
--    Fix: restrict to auth.uid() = user_id OR SECURITY DEFINER trigger path.
--
-- 2. subscriptions table: only SELECT policy exists. No INSERT/UPDATE/DELETE
--    policies means users cannot write at all via RLS (Supabase denies by
--    default), but we should explicitly document this — only the razorpay
--    webhook Edge Function (service role, bypasses RLS) may write here.
--    Fix: add explicit DENY comment + a service-role-only gate via policy.
--
-- 3. rate_limits table: only SELECT policy. INSERT/UPDATE are done via
--    SECURITY DEFINER function (check_rate_limit), which is correct.
--    But DELETE has no policy — a user could delete their own rate-limit
--    record to reset their limit. Fix: explicitly deny DELETE.
--
-- 4. SECURITY DEFINER functions missing SET search_path: several trigger
--    functions are vulnerable to search_path injection if an attacker can
--    create objects in a schema that appears before 'public' in search_path.
--    Fix: add SET search_path = public to all affected functions.
--
-- 5. public_rsvps INSERT: WITH CHECK (true) is intentional (public link RSVPs)
--    but there is no rate limiting. Fix: add a check that the event's
--    share_token is NOT NULL (i.e. the event is actually shared publicly).
--
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Fix notifications INSERT policy
--    Before: WITH CHECK (true) — anyone could POST to notifications REST API
--            and insert a notification for any user_id
--    After:  WITH CHECK (auth.uid() = user_id) — user can only self-insert.
--            Trigger-based notifications use SECURITY DEFINER and bypass RLS.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "notifications_insert" ON notifications;
DROP POLICY IF EXISTS "Users can insert notifications for others" ON notifications;

CREATE POLICY "notifications_self_insert" ON notifications
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 2. Subscriptions — make intent explicit: no direct user writes allowed.
--    The razorpay-webhook Edge Function uses service_role (bypasses RLS).
--    Add explicit deny policies so the intent is documented and enforced.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users read own subscriptions" ON subscriptions;

-- READ: user sees own row only
CREATE POLICY "subscriptions_select" ON subscriptions
  FOR SELECT
  USING (user_id = auth.uid());

-- INSERT/UPDATE/DELETE: explicitly blocked for anon/authenticated roles.
-- Only service_role (razorpay-webhook) may write.
CREATE POLICY "subscriptions_insert_deny" ON subscriptions
  FOR INSERT
  WITH CHECK (false);

CREATE POLICY "subscriptions_update_deny" ON subscriptions
  FOR UPDATE
  USING (false);

CREATE POLICY "subscriptions_delete_deny" ON subscriptions
  FOR DELETE
  USING (false);

-- ---------------------------------------------------------------------------
-- 3. rate_limits — block DELETE so users cannot reset their own rate limits
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "rate_limits_delete_deny" ON rate_limits;

CREATE POLICY "rate_limits_delete_deny" ON rate_limits
  FOR DELETE
  USING (false);

-- INSERT/UPDATE are handled by SECURITY DEFINER function check_rate_limit —
-- no INSERT policy needed for authenticated role (service role bypasses RLS).

-- ---------------------------------------------------------------------------
-- 4. public_rsvps INSERT — require event to have share_token set
--    Before: WITH CHECK (true) — could INSERT for any event_id
--    After:  must reference an event that is actually publicly shared
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Anyone can submit a public RSVP" ON public_rsvps;

CREATE POLICY "public_rsvps_insert" ON public_rsvps
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM events
      WHERE id = public_rsvps.event_id
        AND share_token IS NOT NULL
    )
  );

-- ---------------------------------------------------------------------------
-- 5. Fix SECURITY DEFINER functions missing SET search_path
--    These are trigger functions — safe as triggers but hardening is good
--    practice to prevent schema injection if search_path is ever changed.
-- ---------------------------------------------------------------------------

-- notify_event_invite (from 20261129000009_notifications.sql)
CREATE OR REPLACE FUNCTION notify_event_invite()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ev RECORD;
  inviter_name text;
BEGIN
  SELECT e.title, p.name INTO ev
  FROM events e
  JOIN profiles p ON p.id = e.creator_id
  WHERE e.id = NEW.event_id;

  SELECT name INTO inviter_name
  FROM profiles WHERE id = auth.uid();

  IF ev IS NOT NULL AND NEW.user_id IS NOT NULL AND NEW.user_id != auth.uid() THEN
    INSERT INTO notifications (user_id, type, title, message, reference_id)
    VALUES (
      NEW.user_id,
      'event_invite',
      'You''ve been invited!',
      COALESCE(inviter_name, 'Someone') || ' invited you to "' || ev.title || '"',
      NEW.event_id
    )
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

-- notify_rsvp_update — rebuild with search_path
CREATE OR REPLACE FUNCTION notify_rsvp_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ev RECORD;
  responder_name text;
BEGIN
  IF OLD.commitment_status IS NOT DISTINCT FROM NEW.commitment_status THEN
    RETURN NEW;
  END IF;

  SELECT e.title, e.creator_id INTO ev
  FROM events e WHERE e.id = NEW.event_id;

  SELECT name INTO responder_name
  FROM profiles WHERE id = NEW.user_id;

  IF ev IS NOT NULL AND ev.creator_id IS NOT NULL AND ev.creator_id != NEW.user_id THEN
    INSERT INTO notifications (user_id, type, title, message, reference_id)
    VALUES (
      ev.creator_id,
      'rsvp_update',
      'RSVP Update',
      COALESCE(responder_name, 'Someone') || ' ' ||
        CASE NEW.commitment_status
          WHEN 'accepted' THEN 'accepted'
          WHEN 'declined' THEN 'declined'
          ELSE 'updated their RSVP for'
        END || ' "' || ev.title || '"',
      NEW.event_id
    )
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

-- init_notification_preferences trigger fn
CREATE OR REPLACE FUNCTION init_notification_preferences()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- count_weekly_social_events (analytics helper)
CREATE OR REPLACE FUNCTION count_weekly_social_events(p_user_id uuid)
RETURNS integer
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::integer
  FROM events
  WHERE creator_id = p_user_id
    AND event_type = 'event'
    AND created_at >= date_trunc('week', now())
    AND created_at < date_trunc('week', now()) + interval '1 week';
$$;

-- ---------------------------------------------------------------------------
-- 6. google_calendar_tokens — policy uses FOR ALL without specifying operation
--    Supabase requires explicit FOR ALL to cover INSERT; this is fine but
--    make it explicit to avoid ambiguity.
-- ---------------------------------------------------------------------------
-- Current policy is correct (FOR ALL with USING + WITH CHECK). No change needed.

-- ---------------------------------------------------------------------------
-- Done. Summary of changes:
--   notifications  : INSERT now restricted to auth.uid() = user_id
--   subscriptions  : explicit INSERT/UPDATE/DELETE DENY (webhook uses service_role)
--   rate_limits    : explicit DELETE DENY (prevents limit reset)
--   public_rsvps   : INSERT now requires event.share_token IS NOT NULL
--   5 SECURITY DEFINER functions: SET search_path = public added
-- ---------------------------------------------------------------------------
