-- Buraqq Drive - Non-destructive v2 Business Model Migration (PostgreSQL 17)
-- Preserves all existing users, driver_profiles, bookings, and history rows.

BEGIN;

-- 1. Pricing configuration (admin-configurable, versioned history)
CREATE TABLE IF NOT EXISTS pricing_config (
    id                      BIGSERIAL PRIMARY KEY,
    minimum_hours           INTEGER        NOT NULL DEFAULT 2
                            CHECK (minimum_hours >= 1 AND minimum_hours <= 24),
    minimum_charge          NUMERIC(10, 2) NOT NULL DEFAULT 300.00
                            CHECK (minimum_charge >= 0),
    additional_hourly_rate  NUMERIC(10, 2) NOT NULL DEFAULT 100.00
                            CHECK (additional_hourly_rate >= 0),
    upi_id                  VARCHAR(120)   NOT NULL DEFAULT 'buraqqdrive@upi',
    is_active               BOOLEAN        NOT NULL DEFAULT TRUE,
    effective_from          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_by              BIGINT         NULL REFERENCES users(id) ON DELETE SET NULL,
    updated_at              TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pricing_config_active ON pricing_config (is_active);

-- Seed default pricing only if table is empty
INSERT INTO pricing_config (minimum_hours, minimum_charge, additional_hourly_rate, upi_id, is_active)
SELECT 2, 300.00, 100.00, 'buraqqdrive@upi', TRUE
WHERE NOT EXISTS (SELECT 1 FROM pricing_config);

-- 2. Customer vehicles
CREATE TABLE IF NOT EXISTS vehicles (
    id                  BIGSERIAL PRIMARY KEY,
    customer_id         BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    manufacturer        VARCHAR(80)  NOT NULL,
    model               VARCHAR(80)  NOT NULL,
    category            VARCHAR(40)  NOT NULL,
    registration_number VARCHAR(30)  NOT NULL,
    colour              VARCHAR(40)  NOT NULL,
    transmission_type   VARCHAR(20)  NOT NULL
                        CHECK (transmission_type IN ('manual', 'automatic')),
    notes               TEXT         NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_vehicles_customer_reg UNIQUE (customer_id, registration_number)
);

CREATE INDEX IF NOT EXISTS idx_vehicles_customer_id ON vehicles (customer_id);

DROP TRIGGER IF EXISTS trg_vehicles_updated_at ON vehicles;
CREATE TRIGGER trg_vehicles_updated_at
    BEFORE UPDATE ON vehicles
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Additive columns on bookings (keeps all existing bookings intact)
ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS vehicle_id                  BIGINT         NULL REFERENCES vehicles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS contact_name                VARCHAR(120)   NULL,
    ADD COLUMN IF NOT EXISTS contact_phone               VARCHAR(30)    NULL,
    ADD COLUMN IF NOT EXISTS pickup_instructions         TEXT           NULL,
    ADD COLUMN IF NOT EXISTS estimated_duration_hours    INTEGER        NOT NULL DEFAULT 2,
    ADD COLUMN IF NOT EXISTS pricing_config_id           BIGINT         NULL REFERENCES pricing_config(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS snapshot_min_hours          INTEGER        NOT NULL DEFAULT 2,
    ADD COLUMN IF NOT EXISTS snapshot_min_charge         NUMERIC(10, 2) NOT NULL DEFAULT 300.00,
    ADD COLUMN IF NOT EXISTS snapshot_extra_hourly_rate  NUMERIC(10, 2) NOT NULL DEFAULT 100.00,
    ADD COLUMN IF NOT EXISTS estimated_fare              NUMERIC(10, 2) NOT NULL DEFAULT 300.00,
    ADD COLUMN IF NOT EXISTS billable_extra_hours        INTEGER        NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS final_fare                  NUMERIC(10, 2) NULL;

-- Backfill estimated_fare & pricing_config_id on existing bookings safely
UPDATE bookings
SET pricing_config_id = (SELECT id FROM pricing_config WHERE is_active = TRUE ORDER BY id DESC LIMIT 1)
WHERE pricing_config_id IS NULL;

-- Extend booking & history status checks to support 'arrived'
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_status_check
    CHECK (status IN (
        'pending', 'assigned', 'accepted', 'arrived',
        'rejected', 'in_progress', 'completed', 'cancelled'
    ));

ALTER TABLE booking_status_history DROP CONSTRAINT IF EXISTS booking_status_history_previous_status_check;
ALTER TABLE booking_status_history ADD CONSTRAINT booking_status_history_previous_status_check
    CHECK (previous_status IS NULL OR previous_status IN (
        'pending', 'assigned', 'accepted', 'arrived',
        'rejected', 'in_progress', 'completed', 'cancelled'
    ));

ALTER TABLE booking_status_history DROP CONSTRAINT IF EXISTS booking_status_history_new_status_check;
ALTER TABLE booking_status_history ADD CONSTRAINT booking_status_history_new_status_check
    CHECK (new_status IN (
        'pending', 'assigned', 'accepted', 'arrived',
        'rejected', 'in_progress', 'completed', 'cancelled'
    ));

CREATE INDEX IF NOT EXISTS idx_bookings_vehicle_id ON bookings (vehicle_id);

-- 4. Trip details (server-side timestamps & manual odometer tracking)
CREATE TABLE IF NOT EXISTS trip_details (
    id                              BIGSERIAL PRIMARY KEY,
    booking_id                      BIGINT       NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
    driver_arrival_at               TIMESTAMPTZ  NULL,
    vehicle_verified_at             TIMESTAMPTZ  NULL,
    trip_started_at                 TIMESTAMPTZ  NULL,
    trip_completed_at               TIMESTAMPTZ  NULL,
    starting_odometer               INTEGER      NULL CHECK (starting_odometer IS NULL OR starting_odometer >= 0),
    ending_odometer                 INTEGER      NULL CHECK (ending_odometer IS NULL OR ending_odometer >= 0),
    distance_km                     INTEGER      NULL CHECK (distance_km IS NULL OR distance_km >= 0),
    estimated_duration_minutes      INTEGER      NOT NULL DEFAULT 120 CHECK (estimated_duration_minutes >= 60),
    actual_duration_minutes         INTEGER      NULL CHECK (actual_duration_minutes IS NULL OR actual_duration_minutes >= 0),
    customer_odometer_confirmed_at  TIMESTAMPTZ  NULL,
    driver_odometer_confirmed_at    TIMESTAMPTZ  NULL,
    created_at                      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at                      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_odometer_order CHECK (
        starting_odometer IS NULL OR ending_odometer IS NULL OR ending_odometer >= starting_odometer
    )
);

CREATE INDEX IF NOT EXISTS idx_trip_details_booking_id ON trip_details (booking_id);

DROP TRIGGER IF EXISTS trg_trip_details_updated_at ON trip_details;
CREATE TRIGGER trg_trip_details_updated_at
    BEFORE UPDATE ON trip_details
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 5. Payments (UPI / Cash with independent dual confirmation & dispute override)
CREATE TABLE IF NOT EXISTS payments (
    id                     BIGSERIAL PRIMARY KEY,
    booking_id             BIGINT         NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
    customer_id            BIGINT         NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    driver_id              BIGINT         NULL REFERENCES users(id) ON DELETE SET NULL,
    payment_method         VARCHAR(20)    NULL CHECK (payment_method IS NULL OR payment_method IN ('upi', 'cash')),
    amount                 NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
    upi_id_snapshot        VARCHAR(120)   NULL,
    transaction_reference  VARCHAR(120)   NULL,
    customer_confirmed_at  TIMESTAMPTZ    NULL,
    driver_confirmed_at    TIMESTAMPTZ    NULL,
    payment_status         VARCHAR(25)    NOT NULL DEFAULT 'unpaid'
                           CHECK (payment_status IN ('unpaid', 'customer_confirmed', 'driver_confirmed', 'paid', 'disputed')),
    dispute_reason         TEXT           NULL,
    resolution_notes       TEXT           NULL,
    resolved_by            BIGINT         NULL REFERENCES users(id) ON DELETE SET NULL,
    resolved_at            TIMESTAMPTZ    NULL,
    created_at             TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (payment_status);
CREATE INDEX IF NOT EXISTS idx_payments_customer_id ON payments (customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_driver_id ON payments (driver_id);

DROP TRIGGER IF EXISTS trg_payments_updated_at ON payments;
CREATE TRIGGER trg_payments_updated_at
    BEFORE UPDATE ON payments
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 6. Two-way ratings (one rating per user per completed booking)
CREATE TABLE IF NOT EXISTS ratings (
    id              BIGSERIAL PRIMARY KEY,
    booking_id      BIGINT      NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    reviewer_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reviewee_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reviewer_role   VARCHAR(20) NOT NULL CHECK (reviewer_role IN ('customer', 'driver')),
    overall_rating  INTEGER     NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
    punctuality     INTEGER     NULL CHECK (punctuality IS NULL OR punctuality BETWEEN 1 AND 5),
    driving_quality INTEGER     NULL CHECK (driving_quality IS NULL OR driving_quality BETWEEN 1 AND 5),
    professionalism INTEGER     NULL CHECK (professionalism IS NULL OR professionalism BETWEEN 1 AND 5),
    behaviour       INTEGER     NULL CHECK (behaviour IS NULL OR behaviour BETWEEN 1 AND 5),
    communication   INTEGER     NULL CHECK (communication IS NULL OR communication BETWEEN 1 AND 5),
    cooperation     INTEGER     NULL CHECK (cooperation IS NULL OR cooperation BETWEEN 1 AND 5),
    review          TEXT        NULL,
    reported        BOOLEAN     NOT NULL DEFAULT FALSE,
    report_reason   TEXT        NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ratings_booking_reviewer UNIQUE (booking_id, reviewer_id),
    CONSTRAINT chk_ratings_not_self CHECK (reviewer_id <> reviewee_id)
);

CREATE INDEX IF NOT EXISTS idx_ratings_booking_id ON ratings (booking_id);
CREATE INDEX IF NOT EXISTS idx_ratings_reviewee_id ON ratings (reviewee_id);
CREATE INDEX IF NOT EXISTS idx_ratings_reported ON ratings (reported);

-- 7. In-app notifications
CREATE TABLE IF NOT EXISTS notifications (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    booking_id  BIGINT       NULL REFERENCES bookings(id) ON DELETE CASCADE,
    title       VARCHAR(140) NOT NULL,
    message     TEXT         NOT NULL,
    is_read     BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications (user_id, is_read);

-- 8. Admin audit log for pricing overrides, dispute resolutions, and admin actions
CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id          BIGSERIAL PRIMARY KEY,
    admin_id    BIGINT       NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    action      VARCHAR(80)  NOT NULL,
    entity_type VARCHAR(40)  NOT NULL,
    entity_id   BIGINT       NULL,
    details     TEXT         NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON admin_audit_logs (created_at DESC);

COMMIT;
