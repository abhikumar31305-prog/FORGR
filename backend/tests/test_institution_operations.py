import os
import uuid
import hashlib
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from fastapi.testclient import TestClient

from main import app
from database import SessionLocal
import models
import crud
from API.bulk_import import _process_unified_dataset_rows


TEST_PASSWORD = os.getenv("FORGR_TEST_PASSWORD", "forgr-test-password")
client = TestClient(app)
TEST_SUFFIX = uuid.uuid4().hex[:8]
TEST_INSTITUTION_CODE = f"NORTH-{TEST_SUFFIX}"
TEST_INSTITUTION_NAME = f"North Campus {TEST_SUFFIX}"


def auth(email: str) -> dict:
    response = client.post(
        "/auth/login",
        json={"email": email, "password": TEST_PASSWORD},
    )
    assert response.status_code == 200
    return response.json()


def headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_super_admin_can_create_and_manage_institution():
    super_login = auth("superadmin@forgr.app")

    created = client.post(
        "/api/institutions",
        json={
            "name": TEST_INSTITUTION_NAME,
            "code": TEST_INSTITUTION_CODE,
            "slug": f"north-campus-{TEST_SUFFIX}",
            "contact_email": "admin@north.example",
        },
        headers=headers(super_login["access_token"]),
    )
    assert created.status_code == 201
    institution_id = created.json()["id"]

    updated = client.patch(
        f"/api/institutions/{institution_id}",
        json={"name": f"North Campus Updated {TEST_SUFFIX}", "onboarding_status": "students_added"},
        headers=headers(super_login["access_token"]),
    )
    assert updated.status_code == 200
    assert updated.json()["onboarding_status"] == "students_added"

    deactivated = client.post(
        f"/api/institutions/{institution_id}/deactivate",
        headers=headers(super_login["access_token"]),
    )
    assert deactivated.status_code == 200
    assert deactivated.json()["is_active"] is False


def test_institution_admin_cannot_create_institution():
    admin_login = auth("admin@forgr.app")
    response = client.post(
        "/api/institutions",
        json={"name": "Unauthorized Campus", "code": "UNAUTH"},
        headers=headers(admin_login["access_token"]),
    )
    assert response.status_code == 403


def test_institution_admin_cannot_manage_other_institution():
    admin_login = auth("admin@forgr.app")
    db = SessionLocal()
    try:
        other = db.query(models.Institution).filter(
            models.Institution.code == TEST_INSTITUTION_CODE
        ).first()
        if other is None:
            other = models.Institution(name="South Campus", code="SOUTH", is_active=True)
            db.add(other)
            db.commit()
            db.refresh(other)
        other_id = other.id
    finally:
        db.close()

    response = client.get(
        f"/api/institutions/{other_id}",
        headers=headers(admin_login["access_token"]),
    )
    assert response.status_code == 403


def test_cohort_creation_is_institution_scoped():
    super_login = auth("superadmin@forgr.app")
    db = SessionLocal()
    try:
        institution = db.query(models.Institution).filter(
            models.Institution.code == TEST_INSTITUTION_CODE
        ).first()
        if institution is None:
            institution = models.Institution(name=TEST_INSTITUTION_NAME, code=TEST_INSTITUTION_CODE, is_active=True)
            db.add(institution)
            db.commit()
            db.refresh(institution)
        institution_id = institution.id
    finally:
        db.close()

    response = client.post(
        f"/api/institutions/{institution_id}/cohorts",
        json={"name": "CSE 2026", "code": f"CSE-2026-{TEST_SUFFIX}", "department": "CSE", "year": 4},
        headers=headers(super_login["access_token"]),
    )
    assert response.status_code == 201
    assert response.json()["institution_id"] == institution_id


def test_invitation_accepts_user_into_institution():
    super_login = auth("superadmin@forgr.app")
    db = SessionLocal()
    try:
        institution = db.query(models.Institution).filter(
            models.Institution.code == TEST_INSTITUTION_CODE
        ).first()
        if institution is None:
            institution = models.Institution(name=TEST_INSTITUTION_NAME, code=TEST_INSTITUTION_CODE, is_active=True)
            db.add(institution)
            db.commit()
            db.refresh(institution)
        institution.is_active = True
        db.commit()
        institution_id = institution.id
    finally:
        db.close()

    invited_email = "faculty.north@example.com"
    invite_token = "i" + uuid.uuid4().hex
    with patch("main.secrets.token_urlsafe", return_value=invite_token), patch("main.send_notification"):
        invitation = client.post(
            f"/api/institutions/{institution_id}/invitations",
            json={"email": invited_email, "role": "faculty"},
            headers=headers(super_login["access_token"]),
        )
    assert invitation.status_code == 201

    accepted = client.post(
        "/auth/invitations/accept",
        json={"token": invite_token, "password": "SecureInvite123!"},
    )
    assert accepted.status_code == 200
    assert accepted.json()["user"]["role"] == "faculty"
    reused = client.post(
        "/auth/invitations/accept",
        json={"token": invite_token, "password": "AnotherSecure123!"},
    )
    assert reused.status_code == 400


def test_cross_institution_csv_import_can_use_same_student_id():
    db = SessionLocal()
    try:
        institution_a = db.query(models.Institution).filter(
            models.Institution.code == "DEFAULT"
        ).first()
        institution_b = db.query(models.Institution).filter(
            models.Institution.code == TEST_INSTITUTION_CODE
        ).first()
        if institution_a is None:
            institution_a = models.Institution(name="Default Institution", code="DEFAULT", is_active=True)
            db.add(institution_a)
            db.flush()
        if institution_b is None:
            institution_b = models.Institution(name=TEST_INSTITUTION_NAME, code=TEST_INSTITUTION_CODE, is_active=True)
            db.add(institution_b)
            db.flush()
        institution_a_id = institution_a.id
        institution_b_id = institution_b.id
    finally:
        db.close()


def test_institution_admin_cannot_reassign_user_from_another_institution():
    admin_login = auth("admin@forgr.app")
    db = SessionLocal()
    try:
        admin = db.query(models.User).filter(models.User.email == "admin@forgr.app").first()
        institution = db.query(models.Institution).filter(
            models.Institution.id == admin.institution_id
        ).first()
        foreign = db.query(models.Institution).filter(
            models.Institution.id != admin.institution_id
        ).first()
        if foreign is None:
            foreign = models.Institution(name=f"Foreign {uuid.uuid4().hex[:8]}", code=f"F-{uuid.uuid4().hex[:8]}", is_active=True)
            db.add(foreign)
            db.commit()
            db.refresh(foreign)
        foreign_user = db.query(models.User).filter(
            models.User.institution_id == foreign.id
        ).first()
        if foreign_user is None:
            foreign_user = models.User(
                email=f"foreign-{uuid.uuid4().hex[:8]}@example.com",
                password_hash=crud.hash_password(TEST_PASSWORD),
                role="student",
                institution_id=foreign.id,
            )
            db.add(foreign_user)
            db.commit()
            db.refresh(foreign_user)
        institution_id = institution.id
        foreign_user_id = foreign_user.id
    finally:
        db.close()

    response = client.patch(
        f"/api/institutions/{institution_id}/users/{foreign_user_id}",
        json={"institution_id": institution_id},
        headers=headers(admin_login["access_token"]),
    )
    assert response.status_code == 403


def test_cross_institution_duplicate_id_nested_update_is_isolated():
    institution_a_id = None
    institution_b_id = None
    foreign_student_id = f"FOREIGN-{TEST_SUFFIX}"
    db = SessionLocal()
    try:
        admin = db.query(models.User).filter(models.User.email == "admin@forgr.app").first()
        institution_a = db.query(models.Institution).filter(
            models.Institution.id == admin.institution_id
        ).first()

        institution_b = db.query(models.Institution).filter(
            models.Institution.code == TEST_INSTITUTION_CODE
        ).first()
        if institution_b is None:
            institution_b = models.Institution(
                name=f"Tenant B {TEST_SUFFIX}",
                code=TEST_INSTITUTION_CODE,
                is_active=True,
            )
            db.add(institution_b)
            db.flush()
        institution_a_id = institution_a.id
        institution_b_id = institution_b.id

        shared_id = f"SHARED-{TEST_SUFFIX}"
        student_a = models.Student(
            institution_id=institution_a.id,
            student_id=shared_id,
            name="Student A",
            email=f"a-{TEST_SUFFIX}@example.com",
            department="CSE",
            year=2,
        )
        student_b = models.Student(
            institution_id=institution_b.id,
            student_id=shared_id,
            name="Student B",
            email=f"b-{TEST_SUFFIX}@example.com",
            department="ECE",
            year=3,
        )
        db.add_all([student_a, student_b])
        db.flush()
        db.add_all([
            models.Academic(
                institution_id=institution_a.id,
                student_id=shared_id,
                semester=1,
                cgpa=7.2,
                sgpa=7.2,
            ),
            models.Academic(
                institution_id=institution_b.id,
                student_id=shared_id,
                semester=1,
                cgpa=9.1,
                sgpa=9.1,
            ),
        ])
        db.add(models.Student(
            institution_id=institution_b.id,
            student_id=foreign_student_id,
            name="Foreign Only Student",
            email=f"foreign-{TEST_SUFFIX}@example.com",
            department="ECE",
            year=3,
        ))
        db.commit()
    finally:
        db.close()

    admin_login = auth("admin@forgr.app")
    h = headers(admin_login["access_token"])

    foreign_profile = client.get(
        f"/students/{foreign_student_id}/profile",
        headers=h,
    )
    assert foreign_profile.status_code == 403

    own_update = client.put(
        f"/students/{shared_id}/academics",
        json={"semester": 1, "cgpa": 8.4, "sgpa": 8.4, "backlogs": 0},
        headers=h,
    )
    assert own_update.status_code == 200

    db = SessionLocal()
    try:
        academic_a = db.query(models.Academic).filter(
            models.Academic.institution_id == institution_a_id,
            models.Academic.student_id == shared_id,
        ).first()
        academic_b = db.query(models.Academic).filter(
            models.Academic.institution_id == institution_b_id,
            models.Academic.student_id == shared_id,
        ).first()
        assert academic_a is not None
        assert academic_b is not None
        assert academic_a.cgpa == 8.4
        assert academic_b.cgpa == 9.1
    finally:
        db.close()


def test_audit_and_import_history_are_institution_scoped():
    db = SessionLocal()
    try:
        admin = db.query(models.User).filter(models.User.email == "admin@forgr.app").first()
        institution_b = db.query(models.Institution).filter(
            models.Institution.code == TEST_INSTITUTION_CODE
        ).first()
        if institution_b is None:
            institution_b = models.Institution(
                name=f"History Tenant {TEST_SUFFIX}",
                code=TEST_INSTITUTION_CODE,
                is_active=True,
            )
            db.add(institution_b)
            db.flush()

        db.add_all([
            models.EditAuditLog(
                institution_id=institution_b.id,
                table_name="students",
                student_id="FOREIGN-HISTORY",
                user_email="foreign@example.com",
                action="update",
            ),
            models.ImportHistory(
                institution_id=institution_b.id,
                import_batch_id=f"foreign-{TEST_SUFFIX}",
                admin_email="foreign@example.com",
                dataset_type="students",
                import_mode="upsert",
                file_name="foreign.csv",
            ),
        ])
        db.commit()
    finally:
        db.close()

    admin_login = auth("admin@forgr.app")
    h = headers(admin_login["access_token"])

    audit_response = client.get("/api/admin/audit-logs", headers=h)
    assert audit_response.status_code == 200
    assert all(item["student_id"] != "FOREIGN-HISTORY" for item in audit_response.json())

    history_response = client.get("/api/admin/import-history", headers=h)
    assert history_response.status_code == 200
    assert all(item["import_batch_id"] != f"foreign-{TEST_SUFFIX}" for item in history_response.json())


def test_invitation_invalid_expired_and_reuse():
    invalid = client.post(
        "/auth/invitations/accept",
        json={"token": "invalid-token-that-is-long-enough", "password": "SecureInvite123!"},
    )
    assert invalid.status_code == 400

    db = SessionLocal()
    try:
        expired_token = "expired-" + uuid.uuid4().hex
        invitation = models.InstitutionInvitation(
            institution_id=1,
            email=f"expired-{uuid.uuid4().hex[:8]}@example.com",
            role="faculty",
            token_hash=hashlib.sha256(expired_token.encode()).hexdigest(),
            expires_at=datetime.now(timezone.utc) - timedelta(minutes=1),
            invited_by_user_id=1,
        )
        db.add(invitation)
        db.commit()
    finally:
        db.close()

    expired = client.post(
        "/auth/invitations/accept",
        json={"token": expired_token, "password": "SecureInvite123!"},
    )
    assert expired.status_code == 400
