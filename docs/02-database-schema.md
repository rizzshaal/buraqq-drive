# Database Architecture & Schema

Database engine: **PostgreSQL 17** (`database/schema.sql`).
Automatically applied on first container start via `/docker-entrypoint-initdb.d/01_schema.sql`.

## Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o| driver_profiles : "has driver profile"
    users ||--o{ bookings : "creates (customer_id)"
    users ||--o{ bookings : "assigned to (driver_id)"
    bookings ||--o{ booking_status_history : "logs transitions"
    users ||--o{ booking_status_history : "changed_by"
    users ||--o{ password_reset_tokens : "requests reset"

    users {
        bigserial id PK
        varchar full_name
        varchar email UK
        varchar phone
        varchar password_hash
        varchar role "customer | driver | admin"
        varchar account_status "active | inactive"
        timestamptz created_at
        timestamptz updated_at
    }

    driver_profiles {
        bigserial id PK
        bigint user_id FK, UK
        varchar license_number UK
        int experience_years "0..80"
        varchar availability_status "available | busy | offline"
        varchar verification_status "pending | approved | rejected"
        timestamptz created_at
        timestamptz updated_at
    }

    bookings {
        bigserial id PK
        bigint customer_id FK
        bigint driver_id FK "nullable"
        varchar pickup_location
        varchar destination
        timestamptz scheduled_at
        text instructions "nullable"
        varchar status "pending|assigned|accepted|rejected|in_progress|completed|cancelled"
        timestamptz created_at
        timestamptz updated_at
    }

    booking_status_history {
        bigserial id PK
        bigint booking_id FK
        varchar previous_status "nullable on creation"
        varchar new_status
        bigint changed_by FK
        timestamptz created_at
    }

    password_reset_tokens {
        bigserial id PK
        bigint user_id FK
        varchar token_hash UK "SHA-256 hex digest"
        timestamptz expires_at
        timestamptz used_at "nullable"
        timestamptz created_at
    }
```

## Constraints, Indexes & Triggers

- **Unique constraints:** `users.email`, `driver_profiles.user_id`, `driver_profiles.license_number`, `password_reset_tokens.token_hash`.
- **Check constraints:** enforce valid values for `role`, `account_status`, `experience_years` (`0..80`), `availability_status`, `verification_status`, `bookings.status`, `previous_status`, and `new_status`.
- **Foreign keys:** `ON DELETE CASCADE` on `driver_profiles.user_id`, `booking_status_history.booking_id`, and `password_reset_tokens.user_id`; `ON DELETE RESTRICT` on `bookings.customer_id` and `booking_status_history.changed_by`; `ON DELETE SET NULL` on `bookings.driver_id`.
- **Indexes (20 total):** cover primary keys, unique constraints, `users.role`, `users.account_status`, `driver_profiles.availability_status`, `driver_profiles.verification_status`, `bookings.customer_id`, `bookings.driver_id`, `bookings.status`, `bookings.scheduled_at`, `booking_status_history.booking_id`, `booking_status_history.changed_by`, and `password_reset_tokens.user_id`.
- **Trigger:** `set_updated_at()` automatically refreshes `updated_at` on updates to `users`, `driver_profiles`, and `bookings`.
