# Buraqq Drive — Phase 1

A full-stack personal driver booking platform built with **React + Vite**, **Python Flask REST API**, **PostgreSQL 17**, and **Docker Compose**.

> **Scope:** Phase 1 implements personal driver booking only (Customer, Driver, and Administrator roles). Vehicle rental, valet parking, and AWS cloud deployment belong to Phase 2.

## Quick Start (Docker Compose)

```powershell
# 1. Copy environment template and set strong SECRET_KEY / JWT_SECRET_KEY
Copy-Item .env.example .env

# 2. Build and start PostgreSQL 17, Flask (Gunicorn), and React (Nginx)
docker compose up -d --build

# 3. Check container health
docker compose ps
```

- **Frontend:** http://localhost:3000
- **Backend API:** http://localhost:5000/api/health
- **Database:** `127.0.0.1:5433` (`buraqq_drive`, persistent volume `buraqq_postgres_data`)

### Create Initial Admin Account

```powershell
docker exec `
  -e ADMIN_EMAIL="admin@buraqqdrive.com" `
  -e ADMIN_PASSWORD="ChangeMeStrong123" `
  -e ADMIN_NAME="Buraqq Admin" `
  buraqq-drive-backend python -m app.utils.seed_admin
```

### Stop Services (Data Preserved)

```powershell
docker compose down
```

## Documentation

1. [Project Overview & Architecture](docs/01-overview-and-architecture.md)
2. [Database Architecture & Schema](docs/02-database-schema.md)
3. [REST API Documentation](docs/03-api-documentation.md)
4. [Application Workflows](docs/04-workflows.md)
5. [Installation, Local Dev & Docker Guide](docs/05-setup-and-docker.md)
6. [Testing Results & Verification Evidence](docs/06-testing-results.md)
