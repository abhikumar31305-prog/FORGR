import os
import re
import uuid
from urllib.parse import parse_qs, urlparse
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import crud
import models
from database import Base, SessionLocal
from main import app
from notifications import NotificationDeliveryError

client = TestClient(app)
TEST_PASSWORD = os.getenv("FORGR_TEST_PASSWORD", "forgr-test-password")


def _token_from_message(message: str) -> str:
    action_url = re.search(r"https?://\S+", message)
    assert action_url is not None
    token = parse_qs(urlparse(action_url.group(0)).query)["token"][0]
    assert token
    return token


def test_password_reset_link_changes_password_and_revokes_sessions():
    email = f"reset-{uuid.uuid4().hex}@example.test"
    db = SessionLocal()
    user = models.User(
        email=email,
        password_hash=crud.hash_password("OldSecurePass123!"),
        role="student",
        institution_id=1,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    user_id = user.id
    db.close()

    try:
        old_session = client.post(
            "/auth/login",
            json={"email": email, "password": "OldSecurePass123!"},
        )
        assert old_session.status_code == 200

        sent_messages = []
        with patch("main.send_notification", side_effect=lambda *args: sent_messages.append(args)), patch.dict(
            os.environ,
            {"FORGR_FRONTEND_URL": "https://app.example.test", "FORGR_ENV": "development"},
        ):
            requested = client.post("/auth/password-reset/request", json={"email": email})
        assert requested.status_code == 202
        assert len(sent_messages) == 1
        token = _token_from_message(sent_messages[0][2])
        assert "https://app.example.test/password-reset?token=" in sent_messages[0][2]

        confirmed = client.post(
            "/auth/password-reset/confirm",
            json={"token": token, "password": "NewSecurePass123!"},
        )
        assert confirmed.status_code == 200
        assert client.get(
            "/auth/me",
            headers={"Authorization": f"Bearer {old_session.json()['access_token']}"},
        ).status_code == 401
        assert client.post(
            "/auth/login",
            json={"email": email, "password": "NewSecurePass123!"},
        ).status_code == 200
    finally:
        cleanup = SessionLocal()
        cleanup.query(models.AuthToken).filter(models.AuthToken.user_id == user_id).delete()
        cleanup.query(models.LoginAuditLog).filter(models.LoginAuditLog.email == email).delete()
        cleanup.query(models.User).filter(models.User.id == user_id).delete()
        cleanup.commit()
        cleanup.close()


def test_student_invitation_activation_links_imported_student_profile():
    email = f"invite-{uuid.uuid4().hex}@example.test"
    student_id = f"INV{uuid.uuid4().hex[:12]}"
    db = SessionLocal()
    student = models.Student(
        student_id=student_id,
        name="Invited Student",
        email=email,
        department="CSE",
        year=1,
        institution_id=1,
    )
    db.add(student)
    db.commit()
    db.refresh(student)
    student_pk = student.id
    db.close()

    try:
        admin_login = client.post(
            "/auth/login",
            json={"email": "admin@forgr.app", "password": TEST_PASSWORD},
        )
        assert admin_login.status_code == 200
        sent_messages = []
        with patch("main.send_notification", side_effect=lambda *args: sent_messages.append(args)), patch.dict(
            os.environ,
            {"FORGR_FRONTEND_URL": "https://app.example.test", "FORGR_ENV": "development"},
        ):
            invitation = client.post(
                "/api/institutions/1/invitations",
                json={"email": email, "role": "student"},
                headers={"Authorization": f"Bearer {admin_login.json()['access_token']}"},
            )
        assert invitation.status_code == 201
        assert len(sent_messages) == 1

        accepted = client.post(
            "/auth/invitations/accept",
            json={
                "token": _token_from_message(sent_messages[0][2]),
                "password": "StudentSecure123!",
            },
        )
        assert accepted.status_code == 200
        assert accepted.json()["user"]["role"] == "student"

        db = SessionLocal()
        created_user = crud.get_user_by_email(db, email)
        assert created_user is not None
        assert created_user.linked_profile_id == student_pk
        assert client.post(
            "/auth/login",
            json={"email": email, "password": "StudentSecure123!"},
        ).status_code == 200
        db.close()
    finally:
        cleanup = SessionLocal()
        existing_user = crud.get_user_by_email(cleanup, email)
        if existing_user:
            cleanup.query(models.AuthToken).filter(models.AuthToken.user_id == existing_user.id).delete()
            cleanup.query(models.User).filter(models.User.id == existing_user.id).delete()
        cleanup.query(models.InstitutionInvitation).filter(
            models.InstitutionInvitation.email == email
        ).delete()
        cleanup.query(models.LoginAuditLog).filter(models.LoginAuditLog.email == email).delete()
        cleanup.query(models.Student).filter(models.Student.id == student_pk).delete()
        cleanup.commit()
        cleanup.close()


def test_admin_student_creation_returns_activation_not_a_temporary_password():
    email = f"manual-{uuid.uuid4().hex}@example.test"
    admin_login = client.post(
        "/auth/login",
        json={"email": "admin@forgr.app", "password": TEST_PASSWORD},
    )
    assert admin_login.status_code == 200
    sent_messages = []
    with patch("main.send_notification", side_effect=lambda *args: sent_messages.append(args)), patch.dict(
        os.environ,
        {"FORGR_FRONTEND_URL": "https://app.example.test", "FORGR_ENV": "development"},
    ):
        created = client.post(
            "/admin/students",
            json={
                "name": "Manual Invite Student",
                "email": email,
                "department": "CSE",
                "year": 1,
            },
            headers={"Authorization": f"Bearer {admin_login.json()['access_token']}"},
        )

    assert created.status_code == 201
    assert created.json()["temporary_password"] is None
    assert created.json()["activation_sent"] is True
    assert "https://app.example.test/invite/accept?token=" in sent_messages[0][2]

    db = SessionLocal()
    student_id = created.json()["student"]["id"]
    db.close()
    cleanup = SessionLocal()
    cleanup.query(models.InstitutionInvitation).filter_by(email=email).delete()
    cleanup.query(models.Student).filter_by(id=student_id).delete()
    cleanup.commit()
    cleanup.close()


def test_unified_student_import_requires_per_student_activation(monkeypatch):
    from API import bulk_import

    email = f"import-{uuid.uuid4().hex}@example.test"
    student_id = f"CSV{uuid.uuid4().hex[:12]}"
    db = SessionLocal()
    admin = crud.get_user_by_email(db, "admin@forgr.app")
    assert admin is not None
    admin_id = admin.id
    db.close()

    sent_messages = []
    monkeypatch.setenv("FORGR_FRONTEND_URL", "https://app.example.test")
    monkeypatch.setenv("FORGR_ENV", "development")
    with patch.object(
        bulk_import,
        "send_notification",
        side_effect=lambda *args: sent_messages.append(args),
    ):
        import_db = SessionLocal()
        try:
            result = bulk_import._process_unified_dataset_rows(
                db=import_db,
                rows=[{
                    "student_id": student_id,
                    "name": "CSV Student",
                    "email": email,
                    "department": "CSE",
                    "year": "1",
                    "semester": "1",
                    "cgpa": "8.2",
                }],
                current_user_email="admin@forgr.app",
                invited_by_user_id=admin_id,
                replace_existing=False,
                institution_id=1,
            )
        finally:
            import_db.close()

    assert result["imported"] == 1
    assert len(sent_messages) == 1
    assert "https://app.example.test/invite/accept?token=" in sent_messages[0][2]

    cleanup = SessionLocal()
    imported_student = cleanup.query(models.Student).filter_by(student_id=student_id).first()
    assert imported_student is not None
    assert crud.get_user_by_email(cleanup, email) is None
    assert cleanup.query(models.InstitutionInvitation).filter_by(email=email).count() == 1
    student_pk = imported_student.id
    cleanup.close()

    cleanup = SessionLocal()
    cleanup.query(models.InstitutionInvitation).filter_by(email=email).delete()
    cleanup.query(models.Academic).filter_by(student_id=student_id, institution_id=1).delete()
    cleanup.query(models.Attendance).filter_by(student_id=student_id, institution_id=1).delete()
    cleanup.query(models.Skill).filter_by(student_id=student_id, institution_id=1).delete()
    cleanup.query(models.Portfolio).filter_by(student_id=student_id, institution_id=1).delete()
    cleanup.query(models.Placement).filter_by(student_id=student_id, institution_id=1).delete()
    cleanup.query(models.RiskPrediction).filter_by(student_id=student_id, institution_id=1).delete()
    cleanup.query(models.StudentProfile).filter_by(student_id=student_id, institution_id=1).delete()
    cleanup.query(models.Student).filter_by(id=student_pk).delete()
    cleanup.commit()
    cleanup.close()


def test_institution_admin_cannot_invite_another_admin():
    response = client.post(
        "/auth/login",
        json={"email": "admin@forgr.app", "password": TEST_PASSWORD},
    )
    assert response.status_code == 200
    result = client.post(
        "/api/institutions/1/invitations",
        json={"email": f"admin-{uuid.uuid4().hex}@example.test", "role": "admin"},
        headers={"Authorization": f"Bearer {response.json()['access_token']}"},
    )
    assert result.status_code == 403


def test_password_reset_delivery_failure_has_generic_response_and_invalidates_token():
    email = f"failed-reset-{uuid.uuid4().hex}@example.test"
    db = SessionLocal()
    user = models.User(
        email=email,
        password_hash=crud.hash_password("OldSecurePass123!"),
        role="student",
        institution_id=1,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    user_id = user.id
    db.close()

    try:
        with patch(
            "main.send_notification",
            side_effect=NotificationDeliveryError("SMTP unavailable"),
        ), patch.dict(os.environ, {"FORGR_ENV": "development"}):
            response = client.post("/auth/password-reset/request", json={"email": email})
        assert response.status_code == 202
        assert response.json()["message"] == (
            "If an account exists for that email, password reset instructions will be sent."
        )
        db = SessionLocal()
        assert db.query(models.AuthToken).filter(
            models.AuthToken.user_id == user_id,
            models.AuthToken.purpose == "password_reset",
            models.AuthToken.used_at.is_not(None),
        ).count() == 1
        db.close()
    finally:
        cleanup = SessionLocal()
        cleanup.query(models.AuthToken).filter(models.AuthToken.user_id == user_id).delete()
        cleanup.query(models.LoginAuditLog).filter(models.LoginAuditLog.email == email).delete()
        cleanup.query(models.User).filter(models.User.id == user_id).delete()
        cleanup.commit()
        cleanup.close()


def test_direct_registration_is_disabled_for_institution_admin():
    response = client.post(
        "/auth/login",
        json={"email": "admin@forgr.app", "password": TEST_PASSWORD},
    )
    assert response.status_code == 200
    result = client.post(
        "/auth/register",
        json={
            "email": f"direct-{uuid.uuid4().hex}@example.test",
            "role": "faculty",
            "password": "SecurePassword123!",
        },
        headers={"Authorization": f"Bearer {response.json()['access_token']}"},
    )
    assert result.status_code == 410
    assert "must invite users" in result.json()["detail"]


def test_production_seed_creates_only_platform_bootstrap_user(monkeypatch):
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    isolated_session = sessionmaker(bind=engine)()
    try:
        isolated_session.add(models.Institution(name="Default", code="DEFAULT"))
        isolated_session.commit()
        monkeypatch.setenv("FORGR_ENV", "production")
        monkeypatch.setenv("FORGR_SEED_PASSWORD", "private-bootstrap-password")
        crud.seed_default_auth_users(isolated_session)
        users = isolated_session.query(models.User).all()
        assert [(user.email, user.role.value) for user in users] == [
            ("superadmin@forgr.app", "super_admin")
        ]
    finally:
        isolated_session.close()
        Base.metadata.drop_all(engine)
        engine.dispose()
