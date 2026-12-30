from datetime import datetime, timedelta, timezone
import unittest

from flask_jwt_extended import create_access_token
from sqlalchemy.exc import IntegrityError

from app import create_app
from app.extensions import db
from app.models import (
    AdminAuditLog,
    Booking,
    BookingStatusHistory,
    User,
)


class BuraqqDriveIntegrationTests(unittest.TestCase):
    TEST_PREFIX = "inttest_"
    TEST_PASSWORD = "Password123"
    DRIVER_PASSWORD = "DriverPass123"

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

            users = User.query.filter(
                User.email.like(f"{self.TEST_PREFIX}%")
            ).all()

            user_ids = [user.id for user in users]

            if not user_ids:
                return

            booking_ids = [
                booking.id
                for booking in Booking.query.filter(
                    (Booking.customer_id.in_(user_ids))
                    | (Booking.driver_id.in_(user_ids))
                ).all()
            ]

            if booking_ids:
                BookingStatusHistory.query.filter(
                    BookingStatusHistory.booking_id.in_(booking_ids)
                ).delete(synchronize_session=False)

            BookingStatusHistory.query.filter(
                BookingStatusHistory.changed_by.in_(user_ids)
            ).delete(synchronize_session=False)

            if booking_ids:
                Booking.query.filter(
                    Booking.id.in_(booking_ids)
                ).delete(synchronize_session=False)

            AdminAuditLog.query.filter(
                AdminAuditLog.admin_id.in_(user_ids)
            ).delete(synchronize_session=False)

            User.query.filter(
                User.id.in_(user_ids)
            ).delete(synchronize_session=False)

            db.session.commit()

    def _register_user(self, role, suffix):
        """Public registration is only for customers."""
        self.assertEqual(role, "customer")

        payload = {
            "full_name": f"Test Customer {suffix}",
            "email": f"{self.TEST_PREFIX}customer_{suffix}@example.com",
            "phone": f"+91 98765{int(suffix[-1]) if suffix[-1].isdigit() else 0:05d}",
            "password": self.TEST_PASSWORD,
            "role": "customer",
        }

        response = self.client.post("/api/auth/register", json=payload)
        self.assertEqual(response.status_code, 201, response.get_json())
        return response.get_json()

    def _create_admin(self, suffix="1"):
        """Create an admin directly in the test database."""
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
            "/api/auth/login",
            json={"email": email, "password": "AdminPass123"},
        )
        self.assertEqual(login.status_code, 200, login.get_json())

        return admin_id, login.get_json()["access_token"]

    def _create_driver_as_admin(
        self,
        admin_token,
        suffix,
        license_number,
        phone,
        experience_years=3,
    ):
        """Admin creates the driver; driver then logs in."""
        email = f"{self.TEST_PREFIX}driver_{suffix}@example.com"

        create = self.client.post(
            "/api/admin/drivers",
            headers=self._auth_header(admin_token),
            json={
                "full_name": f"Test Driver {suffix}",
                "email": email,
                "phone": phone,
                "temporary_password": self.DRIVER_PASSWORD,
                "license_number": license_number,
                "experience_years": experience_years,
                "languages_spoken": "English, Malayalam",
                "service_areas": "Kozhikode",
                "bio": "Integration test driver",
            },
        )
        self.assertEqual(create.status_code, 201, create.get_json())

        login = self.client.post(
            "/api/auth/login",
            json={"email": email, "password": self.DRIVER_PASSWORD},
        )
        self.assertEqual(login.status_code, 200, login.get_json())

        return login.get_json()

    def _auth_header(self, token):
        return {"Authorization": f"Bearer {token}"}

    def test_01_health_endpoints(self):
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["status"], "ok")

        with self.app.app_context():
            expected_database = db.engine.url.database

        response = self.client.get("/api/db-health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.get_json()["database"],
            expected_database,
        )

    def test_02_auth_registration_login_and_security(self):
        customer = self._register_user("customer", "a1")

        self.assertNotIn("password_hash", customer["user"])

        duplicate = self.client.post(
            "/api/auth/register",
            json={
                "full_name": "Duplicate Customer",
                "email": customer["user"]["email"],
                "phone": "+91 9876543211",
                "password": self.TEST_PASSWORD,
                "role": "customer",
            },
        )
        self.assertEqual(duplicate.status_code, 409)

        admin_registration = self.client.post(
            "/api/auth/register",
            json={
                "full_name": "Fake Admin",
                "email": f"{self.TEST_PREFIX}fake_admin@example.com",
                "phone": "+91 9876543212",
                "password": self.TEST_PASSWORD,
                "role": "admin",
            },
        )
        self.assertEqual(admin_registration.status_code, 403)

        invalid_role = self.client.post(
            "/api/auth/register",
            json={
                "full_name": "Invalid User",
                "email": f"{self.TEST_PREFIX}invalid_role@example.com",
                "phone": "+91 9876543213",
                "password": self.TEST_PASSWORD,
                "role": "superadmin",
            },
        )
        self.assertEqual(invalid_role.status_code, 400)

        _, admin_token = self._create_admin("security")

        self._create_driver_as_admin(
            admin_token=admin_token,
            suffix="d1",
            license_number="DL-INT-DUP-99",
            phone="+91 9123456701",
        )

        duplicate_license = self.client.post(
            "/api/admin/drivers",
            headers=self._auth_header(admin_token),
            json={
                "full_name": "Second Driver",
                "email": f"{self.TEST_PREFIX}driver_d2@example.com",
                "phone": "+91 9123456702",
                "temporary_password": self.DRIVER_PASSWORD,
                "license_number": "DL-INT-DUP-99",
                "experience_years": 2,
                "languages_spoken": "English",
                "service_areas": "Kozhikode",
                "bio": "Duplicate license test",
            },
        )
        self.assertEqual(duplicate_license.status_code, 409)

        bad_login = self.client.post(
            "/api/auth/login",
            json={
                "email": customer["user"]["email"],
                "password": "WrongPassword1",
            },
        )
        self.assertEqual(bad_login.status_code, 401)

        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

        with self.app.app_context():
            expired_token = create_access_token(
                identity=str(customer["user"]["id"]),
                expires_delta=timedelta(seconds=-10),
            )

        self.assertEqual(
            self.client.get(
                "/api/auth/me",
                headers=self._auth_header(expired_token),
            ).status_code,
            401,
        )

        escalation = self.client.put(
            "/api/auth/me",
            headers=self._auth_header(customer["access_token"]),
            json={"role": "admin"},
        )
        self.assertEqual(escalation.status_code, 403)

    def test_03_forgot_and_reset_password_single_use(self):
        customer = self._register_user("customer", "pw1")
        email = customer["user"]["email"]

        forgot = self.client.post(
            "/api/auth/forgot-password",
            json={"email": email},
        )
        self.assertEqual(forgot.status_code, 200)
        token = forgot.get_json()["dev_reset_token"]

        reset = self.client.post(
            "/api/auth/reset-password",
            json={
                "token": token,
                "new_password": "BrandNewPassword9",
            },
        )
        self.assertEqual(reset.status_code, 200)

        reuse = self.client.post(
            "/api/auth/reset-password",
            json={
                "token": token,
                "new_password": "AnotherPassword9",
            },
        )
        self.assertEqual(reuse.status_code, 400)

        old_login = self.client.post(
            "/api/auth/login",
            json={"email": email, "password": self.TEST_PASSWORD},
        )
        self.assertEqual(old_login.status_code, 401)

        new_login = self.client.post(
            "/api/auth/login",
            json={"email": email, "password": "BrandNewPassword9"},
        )
        self.assertEqual(new_login.status_code, 200)

    def test_04_complete_booking_workflow_and_rbac(self):
        admin_id, admin_token = self._create_admin()

        customer1 = self._register_user("customer", "c1")
        customer2 = self._register_user("customer", "c2")

        driver1 = self._create_driver_as_admin(
            admin_token=admin_token,
            suffix="wf1",
            license_number="DL-INT-WF-1",
            phone="+91 9123456711",
            experience_years=4,
        )

        driver2 = self._create_driver_as_admin(
            admin_token=admin_token,
            suffix="wf2",
            license_number="DL-INT-WF-2",
            phone="+91 9123456712",
            experience_years=7,
        )

        admin_header = self._auth_header(admin_token)
        customer1_header = self._auth_header(customer1["access_token"])
        customer2_header = self._auth_header(customer2["access_token"])
        driver1_header = self._auth_header(driver1["access_token"])
        driver2_header = self._auth_header(driver2["access_token"])

        self.assertEqual(
            self.client.get(
                "/api/admin/dashboard",
                headers=customer1_header,
            ).status_code,
            403,
        )

        self.assertEqual(
            self.client.get(
                "/api/admin/dashboard",
                headers=driver1_header,
            ).status_code,
            403,
        )

        self.assertEqual(
            self.client.get(
                "/api/driver/bookings",
                headers=customer1_header,
            ).status_code,
            403,
        )

        self.assertEqual(
            self.client.get(
                "/api/bookings/",
                headers=driver1_header,
            ).status_code,
            403,
        )

        self.assertEqual(
            self.client.put(
                f"/api/admin/users/{admin_id}/status",
                headers=admin_header,
                json={"account_status": "inactive"},
            ).status_code,
            400,
        )

        scheduled_at = (
            datetime.now(timezone.utc) + timedelta(days=2)
        ).isoformat()

        create = self.client.post(
            "/api/bookings/",
            headers=customer1_header,
            json={
                "pickup_location": "Central Station",
                "destination": "International Airport",
                "scheduled_at": scheduled_at,
                "instructions": "Call 10 minutes before arrival",
            },
        )
        self.assertEqual(create.status_code, 201, create.get_json())
        booking_id = create.get_json()["booking"]["id"]

        self.assertEqual(
            self.client.get(
                f"/api/bookings/{booking_id}",
                headers=customer2_header,
            ).status_code,
            403,
        )

        self.assertEqual(
            self.client.put(
                f"/api/bookings/{booking_id}/cancel",
                headers=customer2_header,
            ).status_code,
            403,
        )

        self.assertEqual(
            self.client.put(
                f"/api/admin/bookings/{booking_id}/assign",
                headers=admin_header,
                json={"driver_id": driver1["user"]["id"]},
            ).status_code,
            400,
        )

        verify1 = self.client.put(
            f"/api/admin/drivers/{driver1['user']['driver_profile']['id']}/verification",
            headers=admin_header,
            json={"verification_status": "approved"},
        )
        self.assertEqual(verify1.status_code, 200, verify1.get_json())

        verify2 = self.client.put(
            f"/api/admin/drivers/{driver2['user']['driver_profile']['id']}/verification",
            headers=admin_header,
            json={"verification_status": "approved"},
        )
        self.assertEqual(verify2.status_code, 200, verify2.get_json())

        self.assertEqual(
            self.client.put(
                f"/api/admin/bookings/{booking_id}/assign",
                headers=admin_header,
                json={"driver_id": driver1["user"]["id"]},
            ).status_code,
            400,
        )

        self.assertEqual(
            self.client.put(
                "/api/driver/availability",
                headers=driver1_header,
                json={"availability_status": "available"},
            ).status_code,
            200,
        )

        self.assertEqual(
            self.client.put(
                "/api/driver/availability",
                headers=driver2_header,
                json={"availability_status": "available"},
            ).status_code,
            200,
        )

        self.assertEqual(
            self.client.put(
                f"/api/admin/bookings/{booking_id}/assign",
                headers=admin_header,
                json={"driver_id": driver1["user"]["id"]},
            ).status_code,
            200,
        )

        self.assertEqual(
            self.client.put(
                f"/api/driver/bookings/{booking_id}/status",
                headers=driver2_header,
                json={"status": "accepted"},
            ).status_code,
            403,
        )

        self.assertEqual(
            self.client.put(
                f"/api/driver/bookings/{booking_id}/status",
                headers=driver1_header,
                json={"status": "completed"},
            ).status_code,
            400,
        )

        self.assertEqual(
            self.client.put(
                f"/api/driver/bookings/{booking_id}/status",
                headers=driver1_header,
                json={"status": "rejected"},
            ).status_code,
            200,
        )

        self.assertEqual(
            self.client.put(
                f"/api/admin/bookings/{booking_id}/assign",
                headers=admin_header,
                json={"driver_id": driver2["user"]["id"]},
            ).status_code,
            200,
        )

        # Step 1: Driver accepts the assigned booking.
        accept = self.client.put(
            f"/api/driver/bookings/{booking_id}/status",
            headers=driver2_header,
            json={"status": "accepted"},
        )
        self.assertEqual(accept.status_code, 200, accept.get_json())

        # Step 2: Driver starts the trip using the dedicated endpoint.
        start = self.client.post(
            f"/api/driver/bookings/{booking_id}/start",
            headers=driver2_header,
            json={
                "vehicle_verified": True,
                "starting_odometer": 12000,
            },
        )
        self.assertEqual(start.status_code, 200, start.get_json())

        # Step 3: Driver completes the trip with the ending odometer.
        complete = self.client.post(
            f"/api/driver/bookings/{booking_id}/complete",
            headers=driver2_header,
            json={"ending_odometer": 12025},
        )
        self.assertEqual(complete.status_code, 200, complete.get_json())

        completed_booking = complete.get_json()["booking"]
        self.assertEqual(completed_booking["status"], "completed")

        detail_response = self.client.get(
            f"/api/bookings/{booking_id}",
            headers=customer1_header,
        )
        self.assertEqual(detail_response.status_code, 200)

        detail = detail_response.get_json()["booking"]
        self.assertEqual(
            [item["new_status"] for item in detail["history"]],
            [
                "pending",
                "assigned",
                "rejected",
                "assigned",
                "accepted",
                "in_progress",
                "completed",
            ],
        )

        deactivate = self.client.put(
            f"/api/admin/users/{customer2['user']['id']}/status",
            headers=admin_header,
            json={"account_status": "inactive"},
        )
        self.assertEqual(deactivate.status_code, 200, deactivate.get_json())

        blocked = self.client.post(
            "/api/auth/login",
            json={
                "email": customer2["user"]["email"],
                "password": self.TEST_PASSWORD,
            },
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
            bad_user.set_password(self.TEST_PASSWORD)
            db.session.add(bad_user)

            with self.assertRaises(IntegrityError):
                db.session.commit()

            db.session.rollback()

            self.assertIsNone(
                User.query.filter_by(
                    email=f"{self.TEST_PREFIX}badrole@example.com"
                ).first()
            )


if __name__ == "__main__":
    unittest.main()
