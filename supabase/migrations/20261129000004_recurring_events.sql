-- Add recurrence support to events
ALTER TABLE events
  ADD COLUMN IF NOT EXISTS recurrence_rule text CHECK (recurrence_rule IN ('none', 'daily', 'weekly', 'monthly')) NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS recurrence_end_date date;
