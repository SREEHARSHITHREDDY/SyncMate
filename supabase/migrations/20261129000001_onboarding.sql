-- Add onboarding_completed flag to profiles
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false;

-- Add avatar_color (hex string, chosen during onboarding)
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_color text NOT NULL DEFAULT '#16a34a';
