"""Comprehensive Phase 1 integration tests for Buraqq Drive API & PostgreSQL 17.

Run from backend/ using:
    .\\venv\\Scripts\\python.exe -m unittest tests/test_api_e2e.py -v
"""
from datetime import datetime, timedelta, timezone
import unittest

from flask_jwt_extended import create_access_token
from sqlalchemy.exc import IntegrityError

from app import create_app
from app.extensions import db
from app.models import Booking, BookingStatusHistory, DriverProfile, User


class BuraqqDriveIntegrationTests(unittest.TestCase):
    TEST_PREFIX = "inttest_"

    @classmethod
    def setUpClass(cls):
        cls.app = create_app()
        cls.app.config["TESTING"] = True
        cls.app.config["EXPOSE_RESET_TOKEN_IN_DEV"] = True
        cls.client = cls.app.test_client()

    def setUp(self):
        self._cleanup_test_rows()

    def tearDown(self):
        self._cleanup_test_rows()

    def _cleanup_test_rows(self):
        with self.app.app_context():
            db.session.rollback()
            users = User.query.filter(User.email.like(f"{self.TEST_PREFIX}%")).all()
            user_ids = [u.id for u in users]
            if user_ids:
                Booking.query.filter(
                    (Booking.customer_id.in_(user_ids)) | (Booking.driver_id.in_(user_ids))
                ).delete(synchronize_session=False)
                BookingStatusHistory.query.filter(
                    BookingStatusHistory.changed_by.in_(user_ids)
                ).delete(synchronize_session=False)
                User.query.filter(User.id.in_(user_ids)).delete(synchronize_session=False)
                db.session.commit()

    def _register_user(self, role, suffix, license_number=None, experience_years=3):
        payload = {
            "full_name": f"Test {role.title()} {suffix}",
            "email": f"{self.TEST_PREFIX}{role}_{suffix}@example.com",
            "phone": "+91 9876543210",
            "password": "Password123",
            "role": role,
        }
        if role == "driver":
            payload["license_number"] = license_number or f"DL-INT-{suffix.upper()}"
            payload["experience_years"] = experience_years
        res = self.client.post("/api/auth/register", json=payload)
        self.assertEqual(res.status_code, 201, res.get_json())
        return res.get_json()

    def _create_admin(self, suffix="1"):
        email = f"{self.TEST_PREFIX}admin_{suffix}@example.com"
        with self.app.app_context():
            admin = User(
                full_name="Test Admin",
                email=email,
                phone="+91 9000000000",
                role="admin",
                account_status="active",
            )
            admin.set_password("AdminPass123")
            db.session.add(admin)
            db.session.commit()
            admin_id = admin.id
        login = self.client.post(
            "/api/auth/login", json={"email": email, "password": "AdminPass123"}
        )
        self.assertEqual(login.status_code, 200, login.get_json())
        return admin_id, login.get_json()["access_token"]

    def _auth_header(self, token):
        return {"Authorization": f"Bearer {token}"}

    def test_01_health_endpoints(self):
        r1 = self.client.get("/api/health")
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.get_json()["status"], "ok")

        r2 = self.client.get("/api/db-health")
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.get_json()["database"], "buraqq_drive")

    def test_02_auth_registration_login_and_security(self):
        cust = self._register_user("customer", "a1")
        self.assertNotIn("password_hash", cust["user"])

        # Duplicate email blocked
        dup = self.client.post(
            "/api/auth/register",
            json={
                "full_name": "Dup",
                "email": cust["user"]["email"],
                "phone": "+91 9876543210",
                "password": "Password123",
                "role": "customer",
            },
        )
        self.assertEqual(dup.status_code, 409)

        # Admin self-registration blocked
        bad_role = self.client.post(
            "/api/auth/register",
            json={
                "full_name": "Fake Admin",
                "email": f"{self.TEST_PREFIX}fake_admin@example.com",
                "phone": "+91 9876543210",
                "password": "Password123",
                "role": "admin",
            },
        )
        self.assertEqual(bad_role.status_code, 400)

        # Duplicate driver licence blocked
        self._register_user("driver", "d1", license_number="DL-INT-DUP-99")
        dup_lic = self.client.post(
            "/api/auth/register",
            json={
                "full_name": "Second Driver",
                "email": f"{self.TEST_PREFIX}driver_d2@example.com",
                "phone": "+91 9123456789",
                "password": "Password123",
                "role": "driver",
                "license_number": "DL-INT-DUP-99",
                "experience_years": 2,
            },
        )
        self.assertEqual(dup_lic.status_code, 409)

        # Wrong password & missing token & expired token
        bad_login = self.client.post(
            "/api/auth/login",
            json={"email": cust["user"]["email"], "password": "WrongPassword1"},
        )
        self.assertEqual(bad_login.status_code, 401)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

        with self.app.app_context():
            expired = create_access_token(
                identity=str(cust["user"]["id"]), expires_delta=timedelta(seconds=-10)
            )
        self.assertEqual(
            self.client.get("/api/auth/me", headers=self._auth_header(expired)).status_code,
            401,
        )

        # Role escalation on PUT /api/auth/me blocked
        esc = self.client.put(
            "/api/auth/me",
            headers=self._auth_header(cust["access_token"]),
            json={"role": "admin"},
        )
        self.assertEqual(esc.status_code, 403)

    def test_03_forgot_and_reset_password_single_use(self):
        cust = self._register_user("customer", "pw1")
        email = cust["user"]["email"]

        fp = self.client.post("/api/auth/forgot-password", json={"email": email})
        self.assertEqual(fp.status_code, 200)
        token = fp.get_json()["dev_reset_token"]

        rp = self.client.post(
            "/api/auth/reset-password",
            json={"token": token, "new_password": "BrandNewPassword9"},
        )
        self.assertEqual(rp.status_code, 200)

        # Reuse blocked
        reuse = self.client.post(
            "/api/auth/reset-password",
            json={"token": token, "new_password": "AnotherPassword9"},
        )
        self.assertEqual(reuse.status_code, 400)

        # Old password rejected, new accepted
        self.assertEqual(
            self.client.post(
                "/api/auth/login", json={"email": email, "password": "Password123"}
            ).status_code,
            401,
        )
        self.assertEqual(
            self.client.post(
                "/api/auth/login", json={"email": email, "password": "BrandNewPassword9"}
            ).status_code,
            200,
        )

    def test_04_complete_booking_workflow_and_rbac(self):
        admin_id, admin_tok = self._create_admin()
        cust1 = self._register_user("customer", "c1")
        cust2 = self._register_user("customer", "c2")
        drv1 = self._register_user("driver", "d1", license_number="DL-INT-WF-1", experience_years=4)
        drv2 = self._register_user("driver", "d2", license_number="DL-INT-WF-2", experience_years=7)

        ha = self._auth_header(admin_tok)
        hc1 = self._auth_header(cust1["access_token"])
        hc2 = self._auth_header(cust2["access_token"])
        hd1 = self._auth_header(drv1["access_token"])
        hd2 = self._auth_header(drv2["access_token"])

        # RBAC checks
        self.assertEqual(self.client.get("/api/admin/dashboard", headers=hc1).status_code, 403)
        self.assertEqual(self.client.get("/api/admin/dashboard", headers=hd1).status_code, 403)
        self.assertEqual(self.client.get("/api/driver/bookings", headers=hc1).status_code, 403)
        self.assertEqual(self.client.get("/api/bookings/", headers=hd1).status_code, 403)

        # Admin cannot deactivate self
        self.assertEqual(
            self.client.put(
                f"/api/admin/users/{admin_id}/status",
                headers=ha,
                json={"account_status": "inactive"},
            ).status_code,
            400,
        )

        # Customer creates booking
        future = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
        create = self.client.post(
            "/api/bookings/",
            headers=hc1,
            json={
                "pickup_location": "Central Station",
                "destination": "International Airport",
                "scheduled_at": future,
                "instructions": "Call 10 minutes before arrival",
            },
        )
        self.assertEqual(create.status_code, 201)
        booking_id = create.get_json()["booking"]["id"]

        # Cross-customer access blocked
        self.assertEqual(
            self.client.get(f"/api/bookings/{booking_id}", headers=hc2).status_code, 403
        )
        self.assertEqual(
            self.client.put(f"/api/bookings/{booking_id}/cancel", headers=hc2).status_code, 403
        )

        # Cannot assign unverified or offline driver
        self.assertEqual(
            self.client.put(
                f"/api/admin/bookings/{booking_id}/assign",
                headers=ha,
                json={"driver_id": drv1["user"]["id"]},
            ).status_code,
            400,
        )
        self.client.put(
            f"/api/admin/drivers/{drv1['user']['driver_profile']['id']}/verification",
            headers=ha,
            json={"verification_status": "approved"},
        )
        self.client.put(
            f"/api/admin/drivers/{drv2['user']['driver_profile']['id']}/verification",
            headers=ha,
            json={"verification_status": "approved"},
        )
        # Still offline
        self.assertEqual(
            self.client.put(
                f"/api/admin/bookings/{booking_id}/assign",
                headers=ha,
                json={"driver_id": drv1["user"]["id"]},
            ).status_code,
            400,
        )

        # Drivers go available
        self.assertEqual(
            self.client.put(
                "/api/driver/availability",
                headers=hd1,
                json={"availability_status": "available"},
            ).status_code,
            200,
        )
        self.assertEqual(
            self.client.put(
                "/api/driver/availability",
                headers=hd2,
                json={"availability_status": "available"},
            ).status_code,
            200,
        )

        # Assign d1 -> d2 cannot touch -> d1 rejects -> reassign d2 -> accept -> start -> complete
        self.assertEqual(
            self.client.put(
                f"/api/admin/bookings/{booking_id}/assign",
                headers=ha,
                json={"driver_id": drv1["user"]["id"]},
            ).status_code,
            200,
        )
        self.assertEqual(
            self.client.put(
                f"/api/driver/bookings/{booking_id}/status",
                headers=hd2,
                json={"status": "accepted"},
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.put(
                f"/api/driver/bookings/{booking_id}/status",
                headers=hd1,
                json={"status": "completed"},
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.put(
                f"/api/driver/bookings/{booking_id}/status",
                headers=hd1,
                json={"status": "rejected"},
            ).status_code,
            200,
        )
        self.assertEqual(
            self.client.put(
                f"/api/admin/bookings/{booking_id}/assign",
                headers=ha,
                json={"driver_id": drv2["user"]["id"]},
            ).status_code,
            200,
        )
        for next_status in ("accepted", "in_progress", "completed"):
            res = self.client.put(
                f"/api/driver/bookings/{booking_id}/status",
                headers=hd2,
                json={"status": next_status},
            )
            self.assertEqual(res.status_code, 200, res.get_json())

        # Audit trail matches full lifecycle
        detail = self.client.get(f"/api/bookings/{booking_id}", headers=hc1).get_json()["booking"]
        self.assertEqual(
            [h["new_status"] for h in detail["history"]],
            ["pending", "assigned", "rejected", "assigned", "accepted", "in_progress", "completed"],
        )

        # Deactivating user blocks login
        self.client.put(
            f"/api/admin/users/{cust2['user']['id']}/status",
            headers=ha,
            json={"account_status": "inactive"},
        )
        blocked = self.client.post(
            "/api/auth/login",
            json={"email": cust2["user"]["email"], "password": "Password123"},
        )
        self.assertEqual(blocked.status_code, 403)

    def test_05_database_constraint_and_rollback(self):
        with self.app.app_context():
            bad_user = User(
                full_name="Bad Role",
                email=f"{self.TEST_PREFIX}badrole@example.com",
                phone="+91 9000000000",
                role="invalid_role",
                account_status="active",
            )
            bad_user.set_password("Password123")
            db.session.add(bad_user)
            with self.assertRaises(IntegrityError):
                db.session.commit()
            db.session.rollback()
            self.assertIsNone(
                User.query.filter_by(email=f"{self.TEST_PREFIX}badrole@example.com").first()
            )


if __name__ == "__main__":
    unittest.main()
