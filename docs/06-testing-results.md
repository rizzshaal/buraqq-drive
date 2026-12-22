# Testing Results & Verification Evidence

All tests were executed against the real **PostgreSQL 17** database and running services. Temporary test records were cleaned up after every run (`Users remaining in DB: 0`).

## 1. Database Schema & Constraint Check

- **Tables verified (5):** `users`, `driver_profiles`, `bookings`, `booking_status_history`, `password_reset_tokens`.
- **Indexes verified:** `20`.
- **Invalid role test (`superadmin`):** rejected by PostgreSQL with:
  `ERROR: new row for relation "users" violates check constraint "users_role_check"`.

## 2. Backend Integration Test Suite (`backend/tests/test_api_e2e.py`)

Command:
```powershell
cd c:\Users\rizzs\Downloads\buraqq\backend
.\venv\Scripts\python.exe -m unittest tests/test_api_e2e.py -v
```

Output:
```text
test_01_health_endpoints ... ok
test_02_auth_registration_login_and_security ... ok
test_03_forgot_and_reset_password_single_use ... ok
test_04_complete_booking_workflow_and_rbac ... ok
test_05_database_constraint_and_rollback ... ok

Ran 5 tests in 2.472s — OK
```

Coverage includes:
- Customer & driver registration, duplicate email (`409`), duplicate licence (`409`), admin self-register block (`400`).
- Invalid login (`401`), missing/expired JWT (`401`), role-escalation attempt on `PUT /api/auth/me` (`403`).
- Single-use forgot/reset password flow (`200` then reuse `400`).
- RBAC isolation across customer/driver/admin endpoints (`403`).
- Admin self-deactivation block (`400`), unverified/offline driver assignment block (`400`).
- Full lifecycle: `pending → assigned → rejected → assigned → accepted → in_progress → completed`.
- Deactivated user login block (`403`).
- SQLAlchemy `IntegrityError` constraint rollback leaving zero orphan rows.

## 3. Frontend Production Build & Vite Proxy Test

```text
npm.cmd run build
✓ 1698 modules transformed.
dist/index.html                   0.98 kB │ gzip:   0.52 kB
dist/assets/index-C40zMS-0.css   16.30 kB │ gzip:   3.82 kB
dist/assets/index-jzkUosoO.js   405.34 kB │ gzip: 122.66 kB
✓ built in 4.53s

Vite / -> HTTP 200
Vite proxy /api/health -> {"service":"buraqq-drive-api","status":"ok","version":"1.0.0"}
Vite proxy /api/db-health -> {"database":"buraqq_drive","status":"ok","user":"buraqq_user"}
```

## 4. Docker Compose Full-Stack & Live End-to-End Test

Containers verified healthy:
```text
NAME                    IMAGE                STATUS                    PORTS
buraqq-drive-backend    buraqq-backend       Up (healthy)              0.0.0.0:5000->5000/tcp
buraqq-drive-db         postgres:17-alpine   Up (healthy)              0.0.0.0:5433->5432/tcp
buraqq-drive-frontend   buraqq-frontend      Up (healthy)              0.0.0.0:3000->80/tcp
```

Live HTTP test through **Nginx → Gunicorn/Flask → PostgreSQL 17** (`http://127.0.0.1:3000/api/...`):
```text
Frontend /: HTTP 200
Frontend SPA /login: HTTP 200
PASS 1: health=ok, db=buraqq_drive
PASS 2: registered customer (#23) and driver (#24)
PASS 3: driver approved and set to available
PASS 4: live Docker lifecycle -> pending -> assigned -> accepted -> in_progress -> completed
PASS 5: live Docker dashboard -> completed=1, verified_drivers=1
Cleanup complete. Users remaining in DB: 0
```

## 5. v2 Business Model Upgrade Verification (Additive Migration)

Applied `database/migrate_v2.sql` without destroying existing data (`users=3`, `bookings=2`, `pricing_config=1`). Live test output via `http://127.0.0.1:3000/api/...`:

```text
PASS 1: pricing formula verified (1h=300, 2h=300, 3h=400, 4h=500, 5h=600, 6h=700, 8h=900)
PASS 2: ceiling billing minutes verified (2h15=400, 2h45=400, 3h=400, 3h10=500, 4h20=600)
PASS 3: booking #9 created with vehicle KL 11 XX 1234, est fare=₹500.0
PASS 4: driver suggestions returned 2 ranked driver(s)
PASS 5: arrived, unverified-vehicle blocked (400), started at 25,000 km
PASS 6: end odo<start blocked (400); completed at 25,035 km -> distance=35 km, final_fare=₹300.0, pay_status=unpaid
PASS 7: dual-confirmation payment -> customer_confirmed -> driver verified -> paid
PASS 8: two-way ratings saved & duplicate blocked (409)
PASS 9: invoice snapshot immutable across pricing change (₹300.0)
PASS 10: analytics (km=35, rev=₹300.0), notifications=7, audit_logs=3
Cleanup complete. Preserved real DB state: users=3 bookings=2 pricing=1
```
