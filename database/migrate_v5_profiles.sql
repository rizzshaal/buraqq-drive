-- Buraqq Drive - Non-destructive v5 Profile System Enhancement (PostgreSQL 17)
-- Preserves all existing users, bookings, driver_profiles, vehicles, ratings, and media.

BEGIN;

-- 1. Customer/user address field
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS address TEXT NULL;

-- 2. Professional public driver profile fields
ALTER TABLE driver_profiles
    ADD COLUMN IF NOT EXISTS bio                 TEXT         NULL,
    ADD COLUMN IF NOT EXISTS previous_experience TEXT         NULL,
    ADD COLUMN IF NOT EXISTS languages_spoken    VARCHAR(255) NULL,
    ADD COLUMN IF NOT EXISTS service_areas       VARCHAR(255) NULL;

-- 3. Default vehicle support
ALTER TABLE vehicles
    ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT FALSE;

-- 4. Allow 'user_avatar' in private media_files for both customers & drivers
ALTER TABLE media_files DROP CONSTRAINT IF EXISTS media_files_entity_type_check;
ALTER TABLE media_files ADD CONSTRAINT media_files_entity_type_check
    CHECK (entity_type IN ('driver_doc', 'vehicle', 'trip', 'user_avatar'));

COMMIT;
