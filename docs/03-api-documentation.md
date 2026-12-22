# REST API Documentation

Base URL:
- **Docker Compose (via Nginx):** `http://localhost:3000/api`
- **Direct Flask API:** `http://localhost:5000/api`

Protected routes require header: `Authorization: Bearer <access_token>`.

## Health Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | API liveness check (`200`) |
| `GET` | `/db-health` | Public | PostgreSQL connectivity check (`200` / `503`) |

## Authentication & Profile (`/api/auth`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | Register `customer` or `driver` (`admin` blocked). Returns JWT + user (`201`). |
| `POST` | `/auth/login` | Public | Authenticate email/password. Returns JWT + user (`200`, `401`, `403`). |
| `POST` | `/auth/forgot-password` | Public | Generates SHA-256 hashed reset token (`dev_reset_token` returned only when `EXPOSE_RESET_TOKEN_IN_DEV=true`). |
| `POST` | `/auth/reset-password` | Public | Resets password using unexpired, unused token (`200` / `400`). |
| `GET` | `/auth/me` | Any active role | Returns current authenticated user (+ driver profile for drivers). |
| `PUT` | `/auth/me` | Any active role | Updates `full_name` and `phone` only. Modifying restricted fields returns `403`. |
| `POST` | `/auth/logout` | Any active role | Confirms logout (`200`; client clears JWT). |

## Customer & Shared Bookings (`/api/bookings`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/bookings/` | `customer` | Create booking (`pickup_location`, `destination`, `scheduled_at` ISO or `booking_date` + `booking_time`, optional `instructions`). Logs initial `pending` history. |
| `GET` | `/bookings/` | `customer` | List own bookings (`?status=` filter) + dashboard summary counts. |
| `GET` | `/bookings/<booking_id>` | Owner customer, assigned driver, or `admin` | Booking details with full `history` array (`403` otherwise). |
| `PUT` | `/bookings/<booking_id>/cancel` | Owning `customer` | Cancel `pending`, `assigned`, or `accepted` booking and record history. |

## Driver Endpoints (`/api/driver`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/driver/profile` | `driver` | Returns driver user + `driver_profile`. |
| `PUT` | `/driver/profile` | `driver` | Update `full_name`, `phone`, `license_number` (resets `verification_status` to `pending` if changed after approval), and `experience_years`. |
| `PUT` | `/driver/availability` | `driver` | Set `availability_status`: `available`, `busy`, or `offline`. |
| `GET` | `/driver/bookings` | `driver` | List assigned bookings (`?status=` filter) + summary counts. |
| `PUT` | `/driver/bookings/<booking_id>/status` | Assigned `driver` | Allowed transitions: `assigned → accepted \| rejected`, `accepted → in_progress`, `in_progress → completed`. |

## Administrator Endpoints (`/api/admin`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/admin/dashboard` | `admin` | Platform KPI counts + 8 most recent bookings. |
| `GET` | `/admin/users` | `admin` | List users (`?search=`, `?role=`, `?account_status=`, `?page=`, `?per_page=`). |
| `PUT` | `/admin/users/<user_id>/status` | `admin` | Set `account_status` (`active`/`inactive`). Self-deactivation blocked (`400`). |
| `GET` | `/admin/drivers` | `admin` | List driver profiles (`?search=`, `?verification_status=`, `?availability_status=`, pagination). |
| `PUT` | `/admin/drivers/<driver_id>/verification` | `admin` | Set `verification_status` (`pending`/`approved`/`rejected`). |
| `GET` | `/admin/bookings` | `admin` | List all bookings (`?search=`, `?status=`, `?include_history=true`, pagination). |
| `PUT` | `/admin/bookings/<booking_id>/assign` | `admin` | Assign or reassign an active, `approved`, `available` driver (`driver_id` = driver's `users.id`). |
| `PUT` | `/admin/bookings/<booking_id>/cancel` | `admin` | Cancel `pending`/`assigned`/`accepted`/`rejected` booking with history. |
| `GET` | `/admin/bookings/history` | `admin` | Paginated platform audit log (`?booking_id=` optional filter). |

## Standard HTTP Status Codes

- `200 OK` / `201 Created`: successful request / resource created.
- `400 Bad Request`: validation error or invalid booking status transition.
- `401 Unauthorized`: missing, invalid, or expired JWT / wrong credentials.
- `403 Forbidden`: insufficient role, deactivated account, or unauthorized resource access.
- `404 Not Found`: booking, user, or driver profile not found.
- `409 Conflict`: duplicate email or driving licence number.
- `500 Internal Server Error` / `503 Service Unavailable`: safe generic error (no stack traces leaked).
