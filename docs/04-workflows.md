# Application Workflows

## 1. Booking Status Lifecycle

```mermaid
stateDiagram-v2
    [*] --> pending : Customer creates booking
    pending --> assigned : Admin assigns eligible driver
    pending --> cancelled : Customer or Admin cancels
    assigned --> accepted : Driver accepts
    assigned --> rejected : Driver rejects
    assigned --> assigned : Admin reassigns
    assigned --> cancelled : Customer or Admin cancels
    rejected --> assigned : Admin reassigns driver
    rejected --> cancelled : Admin cancels
    accepted --> in_progress : Driver starts trip
    accepted --> assigned : Admin reassigns
    accepted --> cancelled : Customer or Admin cancels
    in_progress --> completed : Driver completes trip
    completed --> [*]
    cancelled --> [*]
```

Every transition creates a new row in `booking_status_history` within the same database transaction.

## 2. Authentication & Password Reset Workflow

1. Users register via `/register` as either **Customer** or **Driver** (`admin` self-registration is blocked).
2. Passwords are hashed with Werkzeug (`scrypt`/`pbkdf2`) — plain-text passwords are never stored.
3. On login, the backend issues a signed JWT access token (`role` claim + string `sub` user ID).
4. Frontend `AuthContext` persists the token and redirects by role:
   - `customer` → `/customer`
   - `driver` → `/driver`
   - `admin` → `/admin`
5. **Forgot/Reset Password:** generates a random URL-safe token, stores **only its SHA-256 hash** with a 30-minute expiry in `password_reset_tokens`, and marks `used_at` upon reset so tokens cannot be reused.

## 3. Customer Booking Workflow

1. Customer opens `/book` and enters pickup location, destination, date, time, and optional instructions.
2. Frontend converts local date/time to UTC ISO string and calls `POST /api/bookings/`.
3. Backend validates inputs (non-past time, distinct pickup/destination), saves the booking with status `pending`, and writes the initial history entry.
4. Customer tracks driver assignment and status updates on `/customer` and `/bookings/:id`, and can cancel while `pending`, `assigned`, or `accepted`.

## 4. Driver Workflow

1. Driver registers with driving licence number and experience years (`verification_status = pending`, `availability_status = offline`).
2. Once approved by an admin, driver sets availability to **Available** on `/driver`.
3. Driver sees only assigned bookings and acts strictly via valid buttons:
   - `assigned` → **Accept** or **Reject**
   - `accepted` → **Start Trip** (`in_progress`)
   - `in_progress` → **Complete Trip** (`completed`)

## 5. Administrator Workflow

1. Admin logs in and lands on `/admin` (5 sidebar sections: **Overview**, **Bookings**, **Drivers**, **Users**, **Audit History**).
2. Reviews pending drivers under **Drivers** and approves or rejects their licence.
3. Under **Bookings**, assigns/reassigns only active, verified (`approved`), and `available` drivers.
4. Monitors KPIs, manages account activation/deactivation under **Users**, and inspects platform-wide status logs under **Audit History**.
