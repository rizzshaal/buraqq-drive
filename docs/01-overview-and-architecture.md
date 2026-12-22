# Project Overview & Application Architecture

## 1. Project Overview

**Buraqq Drive** is a personal driver booking web application with three role-based portals:

- **Customer:** register, log in, reset password, create driver bookings, track status history, cancel eligible bookings, and update profile.
- **Driver:** register with driving licence details, set availability (`available`, `busy`, `offline`), accept/reject assigned requests, start and complete trips, and update profile.
- **Administrator:** view KPIs, verify/reject drivers, activate/deactivate accounts, assign/reassign eligible drivers, cancel bookings when necessary, and monitor platform-wide booking history.

### Phase Boundary
- **Phase 1 (completed):** complete locally running & Dockerized web application.
- **Phase 2 (out of scope here):** vehicle rental, valet parking, AWS infrastructure (EKS/ECR/ALB/Terraform).

## 2. System Architecture

```mermaid
flowchart LR
    Browser["Browser (Desktop / Tablet / Mobile)"]
    Frontend["Frontend Container<br/>Nginx 1.27 + React/Vite SPA<br/>Port 3000 -> 80"]
    Backend["Backend Container<br/>Gunicorn + Flask REST API<br/>Port 5000 -> 5000"]
    DB["Database Container<br/>PostgreSQL 17<br/>Port 5433 -> 5432"]
    Volume[("Persistent Volume<br/>buraqq_postgres_data")]

    Browser -->|"HTTP :3000"| Frontend
    Frontend -->|"/api/* reverse proxy"| Backend
    Backend -->|"SQLAlchemy + psycopg v3"| DB
    DB --> Volume
```

## 3. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 6, JavaScript, HTML5, CSS3 (dark premium theme), Axios, React Router DOM 7, Lucide React |
| **Backend** | Python 3.12 (Docker) / 3.15 (local), Flask 3.1, Flask-SQLAlchemy, Flask-JWT-Extended, Flask-CORS, python-dotenv, Gunicorn |
| **Database** | PostgreSQL 17 (`postgres:17-alpine`), SQLAlchemy ORM, `psycopg` v3 binary driver |
| **Tooling** | Git, Docker, Docker Compose, PowerShell, Nginx |

## 4. Repository Structure

```text
buraqq/
├── backend/
│   ├── app/
│   │   ├── models/          # user.py, driver.py, booking.py, booking_history.py, password_reset.py
│   │   ├── routes/          # health.py, auth.py, bookings.py, driver.py, admin.py
│   │   ├── services/        # booking_service.py (centralized lifecycle & assignment rules)
│   │   ├── utils/           # validators.py, auth_decorators.py, seed_admin.py
│   │   ├── config.py        # environment-based Flask/JWT/DB configuration
│   │   ├── extensions.py    # shared db, jwt, cors instances
│   │   └── __init__.py      # create_app() factory & error handlers
│   ├── tests/
│   │   └── test_api_e2e.py  # unittest end-to-end integration tests
│   ├── Dockerfile
│   ├── requirements.txt
│   └── run.py
├── frontend/
│   ├── public/              # favicon.svg
│   ├── src/
│   │   ├── components/      # Navbar, Sidebar, Footer, ProtectedRoute, BookingCard, StatusBadge, Loading, ScrollToTop
│   │   ├── context/         # AuthContext.jsx
│   │   ├── pages/           # Home, Login, Register, ForgotPassword, ResetPassword, Customer/Driver/Admin dashboards, Booking, BookingDetails, Profile, NotFound
│   │   ├── services/        # api.js, authService.js, bookingService.js, driverService.js, adminService.js
│   │   ├── utils/           # format.js
│   │   ├── App.css
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── vite.config.js
├── database/
│   └── schema.sql           # PostgreSQL 17 DDL, constraints, indexes, triggers
├── docs/                    # Phase 1 technical documentation
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```
