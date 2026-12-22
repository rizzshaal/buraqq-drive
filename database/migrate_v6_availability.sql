-- Buraqq Drive v6: Non-destructive migration for automatic driver availability tracking
-- Preserves all existing tables, accounts, credentials, bookings, ratings, and driver statuses.

ALTER TABLE driver_profiles
  ADD COLUMN IF NOT EXISTS manual_offline BOOLEAN NOT NULL DEFAULT FALSE;
