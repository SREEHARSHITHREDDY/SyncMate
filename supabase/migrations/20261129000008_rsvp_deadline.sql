ALTER TABLE events
  ADD COLUMN IF NOT EXISTS rsvp_deadline date;
