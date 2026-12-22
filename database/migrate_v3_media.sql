-- Buraqq Drive - Non-destructive v3 Media & Driver Verification Migration (PostgreSQL 17)
-- Keeps all existing users, driver_profiles, bookings, vehicles, payments, and history intact.

BEGIN;

-- 1. Extend driver_profiles for full verification workflow
ALTER TABLE driver_profiles
    ADD COLUMN IF NOT EXISTS address               TEXT         NULL,
    ADD COLUMN IF NOT EXISTS license_expiry_date   DATE         NULL,
    ADD COLUMN IF NOT EXISTS rejection_reason      TEXT         NULL,
    ADD COLUMN IF NOT EXISTS verification_notes    TEXT         NULL,
    ADD COLUMN IF NOT EXISTS submitted_at          TIMESTAMPTZ  NULL;

ALTER TABLE driver_profiles
    ALTER COLUMN verification_status TYPE VARCHAR(30);

ALTER TABLE driver_profiles DROP CONSTRAINT IF EXISTS driver_profiles_verification_status_check;
ALTER TABLE driver_profiles ADD CONSTRAINT driver_profiles_verification_status_check
    CHECK (verification_status IN (
        'not_submitted',
        'pending',
        'approved',
        'rejected',
        'resubmission_required'
    ));

-- 2. Private media metadata table (files stored on disk volume, NEVER blobs in Postgres)
CREATE TABLE IF NOT EXISTS media_files (
    id                 BIGSERIAL PRIMARY KEY,
    owner_user_id      BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    entity_type        VARCHAR(25)  NOT NULL
                       CHECK (entity_type IN ('driver_doc', 'vehicle', 'trip')),
    entity_id          BIGINT       NOT NULL,
    category           VARCHAR(40)  NOT NULL,
    stored_filename    VARCHAR(120) NOT NULL UNIQUE,
    original_filename  VARCHAR(255) NOT NULL,
    mime_type          VARCHAR(80)  NOT NULL,
    file_size          INTEGER      NOT NULL CHECK (file_size > 0),
    uploaded_by        BIGINT       NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_media_entity ON media_files (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_media_owner ON media_files (owner_user_id);

COMMIT;
