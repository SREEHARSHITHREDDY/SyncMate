-- Notification preferences per user
CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id       uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  email_enabled boolean NOT NULL DEFAULT true,
  remind_1_hour boolean NOT NULL DEFAULT true,
  remind_1_day  boolean NOT NULL DEFAULT true,
  notify_invites    boolean NOT NULL DEFAULT true,
  notify_rsvp_updates boolean NOT NULL DEFAULT true,
  notify_reactions  boolean NOT NULL DEFAULT false,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own prefs" ON notification_preferences;
CREATE POLICY "Users manage own prefs" ON notification_preferences
  FOR ALL USING (user_id = auth.uid());

-- Auto-create prefs row when a profile is created
CREATE OR REPLACE FUNCTION create_default_notification_prefs()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_profile_created_prefs ON profiles;
CREATE TRIGGER on_profile_created_prefs
  AFTER INSERT ON profiles
  FOR EACH ROW EXECUTE FUNCTION create_default_notification_prefs();

-- Schedule the reminder function to run every hour using pg_cron
-- NOTE: pg_cron must be enabled in Supabase dashboard (Extensions → pg_cron)
-- and pg_net must be enabled too. Run this block manually after enabling both.
-- DO $$
-- BEGIN
--   PERFORM cron.schedule(
--     'send-event-reminders',
--     '0 * * * *',
--     format(
--       $cron$SELECT net.http_post(url := '%s/functions/v1/send-event-reminders',
--         headers := '{"Content-Type":"application/json","Authorization":"Bearer YOUR_CRON_SECRET"}'::jsonb,
--         body := '{}'::jsonb);$cron$,
--       current_setting('app.supabase_url', true)
--     )
--   );
-- END $$;
