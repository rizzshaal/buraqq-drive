
-- Buraqq Drive - Phase 1 Database Schema (PostgreSQL 17)
-- Core tables: users, driver_profiles, bookings, booking_status_history
-- Supporting table: password_reset_tokens (for secure password reset workflow)

BEGIN;

-- Automatically keep updated_at current on row updates
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Users table (customers, drivers, administrators)
CREATE TABLE IF NOT EXISTS users (
    id              BIGSERIAL PRIMARY KEY,
    full_name       VARCHAR(120) NOT NULL,
    email           VARCHAR(255) NOT NULL UNIQUE,
    phone           VARCHAR(30)  NOT NULL,
    address         TEXT         NULL,
    password_hash   VARCHAR(255) NOT NULL,
    role            VARCHAR(20)  NOT NULL
                    CHECK (role IN ('customer', 'driver', 'admin')),
    account_status  VARCHAR(20)  NOT NULL DEFAULT 'active'
                    CHECK (account_status IN ('active', 'inactive')),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_account_status ON users (account_status);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. Driver profiles (one-to-one with users where role = 'driver')
CREATE TABLE IF NOT EXISTS driver_profiles (
    id                  BIGSERIAL PRIMARY KEY,
    user_id             BIGINT      NOT NULL UNIQUE
                        REFERENCES users(id) ON DELETE CASCADE,
    license_number      VARCHAR(80) NOT NULL UNIQUE,
    experience_years    INTEGER     NOT NULL DEFAULT 0
                        CHECK (experience_years >= 0 AND experience_years <= 80),
    availability_status VARCHAR(20) NOT NULL DEFAULT 'offline'
                        CHECK (availability_status IN ('available', 'busy', 'offline')),
    verification_status VARCHAR(20) NOT NULL DEFAULT 'pending'
                        CHECK (verification_status IN ('pending', 'approved', 'rejected')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_driver_profiles_availability ON driver_profiles (availability_status);
CREATE INDEX IF NOT EXISTS idx_driver_profiles_verification ON driver_profiles (verification_status);

DROP TRIGGER IF EXISTS trg_driver_profiles_updated_at ON driver_profiles;
CREATE TRIGGER trg_driver_profiles_updated_at
    BEFORE UPDATE ON driver_profiles
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Bookings table
CREATE TABLE IF NOT EXISTS bookings (
    id              BIGSERIAL PRIMARY KEY,
    customer_id     BIGINT       NOT NULL
                    REFERENCES users(id) ON DELETE RESTRICT,
    driver_id       BIGINT       NULL
                    REFERENCES users(id) ON DELETE SET NULL,
    pickup_location VARCHAR(255) NOT NULL,
    destination     VARCHAR(255) NOT NULL,
    scheduled_at    TIMESTAMPTZ  NOT NULL,
    instructions    TEXT         NULL,
    status          VARCHAR(20)  NOT NULL DEFAULT 'pending'
                    CHECK (status IN (
                        'pending',
                        'assigned',
                        'accepted',
                        'rejected',
                        'in_progress',
                        'completed',
                        'cancelled'
                    )),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bookings_customer_id ON bookings (customer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_driver_id ON bookings (driver_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings (status);
CREATE INDEX IF NOT EXISTS idx_bookings_scheduled_at ON bookings (scheduled_at);

DROP TRIGGER IF EXISTS trg_bookings_updated_at ON bookings;
CREATE TRIGGER trg_bookings_updated_at
    BEFORE UPDATE ON bookings
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4. Booking status history (audit trail of every status transition)
CREATE TABLE IF NOT EXISTS booking_status_history (
    id              BIGSERIAL PRIMARY KEY,
    booking_id      BIGINT      NOT NULL
                    REFERENCES bookings(id) ON DELETE CASCADE,
    previous_status VARCHAR(20) NULL
                    CHECK (previous_status IS NULL OR previous_status IN (
                        'pending',
                        'assigned',
                        'accepted',
                        'rejected',
                        'in_progress',
                        'completed',
                        'cancelled'
                    )),
    new_status      VARCHAR(20) NOT NULL
                    CHECK (new_status IN (
                        'pending',
                        'assigned',
                        'accepted',
                        'rejected',
                        'in_progress',
                        'completed',
                        'cancelled'
                    )),
    changed_by      BIGINT      NOT NULL
                    REFERENCES users(id) ON DELETE RESTRICT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_booking_history_booking_id ON booking_status_history (booking_id);
CREATE INDEX IF NOT EXISTS idx_booking_history_changed_by ON booking_status_history (changed_by);

-- 5. Password reset tokens (stores SHA-256 hash only, never raw tokens)
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT      NOT NULL
                REFERENCES users(id) ON DELETE CASCADE,
    token_hash  VARCHAR(64) NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reset_tokens_user_id ON password_reset_tokens (user_id);

-- Private media file metadata
CREATE TABLE IF NOT EXISTS media_files (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    owner_user_id BIGINT NOT NULL,
    entity_type VARCHAR(25) NOT NULL,
    entity_id BIGINT NOT NULL,
    category VARCHAR(40) NOT NULL,
    stored_filename VARCHAR(120) NOT NULL UNIQUE,
    original_filename VARCHAR(255) NOT NULL,
    mime_type VARCHAR(80) NOT NULL,
    file_size INTEGER NOT NULL,
    uploaded_by BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_media_files_owner
        FOREIGN KEY (owner_user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_media_files_uploader
        FOREIGN KEY (uploaded_by)
        REFERENCES users(id)
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_media_files_owner_user_id
    ON media_files(owner_user_id);

COMMIT;
