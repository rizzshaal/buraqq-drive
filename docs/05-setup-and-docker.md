# Installation, Local Development & Docker Guide

All commands below are for **Windows PowerShell**.

## Prerequisites

- Docker Desktop (running) with Docker Compose
- Node.js & npm (`npm.cmd` if PowerShell blocks `npm.ps1`)
- Python 3.12+ (local Python 3.15.3 verified working with `psycopg[binary] 3.3.10`)
- Git

## Option 1: Docker Compose (Recommended)

```powershell
cd c:\Users\rizzs\Downloads\buraqq

# First time only: copy template and set strong SECRET_KEY / JWT_SECRET_KEY in .env
Copy-Item .env.example .env

# Build and launch PostgreSQL 17, Flask (Gunicorn), and React (Nginx)
docker compose up -d --build

# Verify all 3 services are healthy
docker compose ps
```

Open:
- Frontend: `http://localhost:3000`
- Backend health: `http://localhost:5000/api/health`
- Database health (via Nginx proxy): `http://localhost:3000/api/db-health`

Seed an administrator account:

```powershell
docker exec `
  -e ADMIN_EMAIL="admin@buraqqdrive.com" `
  -e ADMIN_PASSWORD="YourStrongPassword123" `
  -e ADMIN_NAME="Buraqq Admin" `
  buraqq-drive-backend python -m app.utils.seed_admin
```

Stop containers without deleting database data:

```powershell
docker compose down
```

*(Never run `docker compose down -v` unless you intentionally want to erase the `buraqq_postgres_data` volume.)*

## Option 2: Local Development (DB in Docker, App Native)

### 1. Start PostgreSQL 17 container
```powershell
docker compose up -d --wait db
```

### 2. Run Flask Backend
```powershell
cd c:\Users\rizzs\Downloads\buraqq\backend
python -m venv venv
.\venv\Scripts\pip.exe install -r requirements.txt
Copy-Item .env.example .env   # then set strong SECRET_KEY / JWT_SECRET_KEY
.\venv\Scripts\python.exe run.py
```

### 3. Run React Frontend (new PowerShell window)
```powershell
cd c:\Users\rizzs\Downloads\buraqq\frontend
npm.cmd install
npm.cmd run dev
```

Frontend runs on `http://127.0.0.1:5173` and automatically proxies `/api` to `http://127.0.0.1:5000`.

### Note on Port Isolation
This workspace intentionally maps PostgreSQL to host port **`5433`** (`5433:5432`) and container name **`buraqq-drive-db`** so it does not collide with any other PostgreSQL container using port `5432`.
