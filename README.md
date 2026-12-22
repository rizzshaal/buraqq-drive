# Buraqq Drive 🚘
### Personal Driver Booking & Management Platform

Buraqq Drive is a full-stack personal driver booking platform that connects customers with verified professional drivers. Customers can hire a driver to drive their own vehicles, either instantly or by scheduling a booking for a future date.

The platform provides dedicated portals for customers, drivers, and administrators, covering the complete booking lifecycle — from driver assignment to trip completion, payment verification, and ratings.

---

## ✨ Key Features

### 👤 Customer Portal
- Customer registration and secure login.
- Instant driver booking and scheduled bookings.
- Smart driver assignment based on proximity and availability.
- Manage personal vehicles with photo uploads.
- Favourite drivers and preferred-driver booking.
- Track active and previous bookings.
- View trip details and printable invoices.
- UPI and cash payment confirmation.
- Rate and review drivers.
- Manage profile, notifications, and settings.

### 🚗 Driver Portal
- Secure login with admin-created accounts.
- Driver profile and verification management.
- Availability management (Available, Busy, Offline).
- Receive and manage booking requests.
- Accept or reject booking requests.
- Complete trip workflow with odometer readings.
- Track trip distance and duration.
- View earnings and payment history.
- View customer history and reviews.

### 🛡️ Admin Portal
- Dashboard with operational statistics.
- Customer and driver management.
- Admin-only driver account creation.
- Driver document verification.
- Booking assignment and reassignment.
- Automatic driver suggestions.
- Payment and dispute management.
- Pricing configuration.
- Business analytics and reports.
- Administrative audit logs.

---

## ⚙️ Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 6 |
| Routing | React Router DOM |
| API Communication | Axios |
| Icons | Lucide React |
| Backend | Python 3.12, Flask 3 |
| ORM | Flask-SQLAlchemy |
| Authentication | Flask-JWT-Extended |
| Database | PostgreSQL 17 |
| Web Server | Nginx |
| Production Server | Gunicorn |
| Containerization | Docker, Docker Compose |
| Version Control | Git, GitHub |

---

## 🏗️ Architecture

```text
                CUSTOMER / DRIVER / ADMIN
                           |
                           v
                   React Frontend
                       (Nginx)
                           |
                           v
                    Flask REST API
                           |
              +------------+------------+
              |            |            |
              v            v            v
          Booking       Auth &       Payment
          Service       RBAC         Service
              |            |            |
              +------------+------------+
                           |
                           v
                     PostgreSQL 17
                           |
                           v
                  Persistent Storage
```

---

## 🐳 Docker Deployment

The application runs using Docker Compose with three main services:

| Service | Container | Port |
|---|---|---|
| Frontend | buraqq-drive-frontend | 3000 |
| Backend | buraqq-drive-backend | 5000 |
| Database | buraqq-drive-db | 5433 |

### Prerequisites
- Docker Desktop
- Git
- GitHub account

### 1. Clone the Repository

```bash
git clone https://github.com/rizzshaal/buraqq-drive.git
cd buraqq-drive
```

### 2. Configure Environment Variables

```powershell
Copy-Item .env.example .env
```

Configure the required environment variables in `.env`.

Use strong, unique secrets for production.

### 3. Build and Start Services

```bash
docker compose up -d --build
```

### 4. Check Running Containers

```bash
docker compose ps
```

### 5. Access the Application

| Component | URL |
|---|---|
| Web Application | http://localhost:3000 |
| Backend Health | http://localhost:5000/api/health |
| Database Health | http://localhost:5000/api/db-health |

### 6. Stop the Application

```bash
docker compose down
```

This stops the containers without deleting persistent database volumes.

---

## 💰 Pricing & Billing

The backend handles fare calculations using configurable pricing rules.

Default pricing:

| Booking Duration | Fare |
|---|---:|
| Up to 2 hours | ₹300 |
| 2 hours 15 minutes | ₹400 |
| 3 hours | ₹400 |
| 4 hours 20 minutes | ₹600 |
| 8 hours | ₹900 |

- Minimum booking duration: 2 hours.
- Minimum charge: ₹300.
- Additional started hour: ₹100.
- Pricing snapshots are stored with bookings.
- Final fare is calculated using actual server-side trip duration.

---

## 🔐 Security

- JWT-based authentication.
- Role-based access control.
- Secure password hashing.
- Admin-only driver account creation.
- Protected driver verification documents.
- Validated media uploads.
- Backend-side booking validation.
- Atomic driver booking assignment.
- Environment-based secret management.
- Non-root backend container execution.

---

## 🗄️ Database

The platform uses PostgreSQL 17 with persistent Docker volumes.

The database contains 15 tables covering:

- Users and driver profiles.
- Bookings and booking history.
- Vehicles and trip details.
- Payments and ratings.
- Notifications.
- Driver favourites and booking requests.
- Media metadata.
- Pricing configuration.
- Admin audit logs.

Database schema and migrations are maintained in the `database/` directory.

---

## 🚀 Future Enhancements

Planned future development:

- AWS cloud deployment.
- Kubernetes-based application orchestration.
- CI/CD automation with GitHub Actions.
- Amazon ECR image management.
- Infrastructure as Code using Terraform.
- Application monitoring with Prometheus and Grafana.
- Valet parking services.
- Vehicle rental services.
- Online payment gateway integration.
- Live GPS tracking.

---

## 👨‍💻 Developer

**Muhammed Rishal K**

Cloud Computing | AWS | Azure | GCP | DevOps

GitHub: [@rizzshaal](https://github.com/rizzshaal)

Project Repository: [Buraqq Drive](https://github.com/rizzshaal/buraqq-drive)

---

## 📄 License

This project is developed for educational and portfolio purposes. All rights reserved unless otherwise specified.
