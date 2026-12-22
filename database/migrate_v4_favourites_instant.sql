-- Buraqq Drive - Non-destructive v4 Migration: Favourite Drivers + Instant Booking
-- Preserves all existing users, driver_profiles, bookings, vehicles, payments, ratings, and media.

BEGIN;

-- 1. Customer favourite drivers (many-to-many between customers and drivers)
CREATE TABLE IF NOT EXISTS customer_favourites (
    id          BIGSERIAL PRIMARY KEY,
    customer_id BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    driver_id   BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_customer_favourite_driver UNIQUE (customer_id, driver_id),
    CONSTRAINT chk_favourite_not_self CHECK (customer_id <> driver_id)
);

CREATE INDEX IF NOT EXISTS idx_customer_fav_customer ON customer_favourites (customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_fav_driver ON customer_favourites (driver_id);

-- 2. Extend bookings for instant vs scheduled + preferred favourite driver + expiry
ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS booking_type         VARCHAR(20) NOT NULL DEFAULT 'scheduled',
    ADD COLUMN IF NOT EXISTS preferred_driver_id  BIGINT      NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS request_expires_at   TIMESTAMPTZ NULL;

ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_booking_type_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_booking_type_check
    CHECK (booking_type IN ('instant', 'scheduled'));

CREATE INDEX IF NOT EXISTS idx_bookings_type ON bookings (booking_type);
CREATE INDEX IF NOT EXISTS idx_bookings_preferred_driver ON bookings (preferred_driver_id);

-- 3. Per-driver booking request tracking (offers, rejections, expirations, acceptance rate)
CREATE TABLE IF NOT EXISTS driver_booking_requests (
    id            BIGSERIAL PRIMARY KEY,
    booking_id    BIGINT      NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    driver_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    is_preferred  BOOLEAN     NOT NULL DEFAULT FALSE,
    status        VARCHAR(20) NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'accepted', 'rejected', 'expired')),
    expires_at    TIMESTAMPTZ NULL,
    responded_at  TIMESTAMPTZ NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_driver_booking_request UNIQUE (booking_id, driver_id)
);

CREATE INDEX IF NOT EXISTS idx_dbr_driver_status ON driver_booking_requests (driver_id, status);
CREATE INDEX IF NOT EXISTS idx_dbr_booking_id ON driver_booking_requests (booking_id);

COMMIT;
