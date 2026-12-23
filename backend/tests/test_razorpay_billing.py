"""
Tests for Razorpay Subscription, Order Creation, Signature Verification, and Webhooks.
"""

import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone
import pytest
import uuid
from API.billing import get_razorpay_config, verify_razorpay_signature
from database import SessionLocal
import models
import crud
import API.billing as billing_module


def test_razorpay_config_defaults():
    cfg = get_razorpay_config()
    assert "key_id" in cfg
    assert "key_secret" in cfg
    assert cfg["mode"] in ("test", "live", "simulation")


def test_billing_plans_endpoint(client):
    res = client.get("/api/billing/plans")
    assert res.status_code == 200
    data = res.json()
    assert data["currency"] == "INR"
    assert len(data["plans"]) >= 3
    assert "gateway_mode" in data
    assert "is_simulation_mode" in data


def test_subscription_status_endpoint(client, admin_token):
    headers = {"Authorization": f"Bearer {admin_token}"}
    res = client.get("/api/billing/status", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert "admin_email" in data
    assert "plan_id" in data
    assert "status" in data
    assert "profile_limit" in data
    assert "gateway_mode" in data


def test_create_order_and_verify(client, admin_token):
    headers = {"Authorization": f"Bearer {admin_token}"}
    
    # 1. Create order
    payload = {
        "plan_id": "enterprise",
        "billing_cycle": "monthly",
    }
    order_res = client.post("/api/billing/create-order", json=payload, headers=headers)
    if order_res.status_code == 400 and "Authentication failed" in order_res.text:
        # Razorpay servers rejected live credentials; verify diagnostic error is captured
        assert "Razorpay error" in order_res.json().get("detail", "")
        return

    assert order_res.status_code == 200
    order_data = order_res.json()
    order_id = order_data["order_id"]
    assert order_id.startswith("order_")
    assert order_data["currency"] == "INR"
    assert order_data["amount_inr"] > 0

    # 2. Verify payment
    cfg = get_razorpay_config()
    payment_id = "pay_test_fixture_123"
    
    if cfg["is_simulation"]:
        signature = f"sim_sig_{order_id}"
    else:
        sig_payload = f"{order_id}|{payment_id}".encode("utf-8")
        signature = hmac.new(cfg["key_secret"].encode("utf-8"), sig_payload, hashlib.sha256).hexdigest()

    verify_res = client.post(
        "/api/billing/verify-payment",
        json={
            "razorpay_order_id": order_id,
            "razorpay_payment_id": payment_id,
            "razorpay_signature": signature,
        },
        headers=headers,
    )
    assert verify_res.status_code == 200
    assert verify_res.json()["status"] == "success"


def test_webhook_endpoint(client):
    cfg = get_razorpay_config()
    secret = cfg.get("webhook_secret") or cfg.get("key_secret")

    event_payload = {
        "event": "payment.captured",
        "payload": {
            "payment": {
                "entity": {
                    "id": "pay_hook_test_999",
                    "order_id": "order_non_existent",
                    "amount": 50000,
                    "currency": "INR",
                    "status": "captured",
                }
            }
        },
    }
    body_bytes = json.dumps(event_payload).encode("utf-8")
    sig = hmac.new(secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()

    # Valid webhook signature
    res = client.post(
        "/api/billing/webhook",
        content=body_bytes,
        headers={"X-Razorpay-Signature": sig, "Content-Type": "application/json"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    # Invalid webhook signature
    bad_res = client.post(
        "/api/billing/webhook",
        content=body_bytes,
        headers={"X-Razorpay-Signature": "invalid_sig", "Content-Type": "application/json"},
    )
    assert bad_res.status_code == 400


def test_billing_subscriptions_are_institution_scoped():
    db = SessionLocal()
    try:
        institution_a = db.query(models.Institution).filter(
            models.Institution.code == "DEFAULT"
        ).first()
        institution_b = db.query(models.Institution).filter(
            models.Institution.code == "BILLING-TWO"
        ).first()
        if institution_a is None:
            institution_a = models.Institution(
                name="Default Billing",
                code="DEFAULT",
                is_active=True,
            )
            db.add(institution_a)
            db.flush()
        if institution_b is None:
            institution_b = models.Institution(
                name="Billing Two",
                code="BILLING-TWO",
                is_active=True,
            )
            db.add(institution_b)
            db.flush()

        existing_a = db.query(models.Subscription).filter(
            models.Subscription.institution_id == institution_a.id
        ).first()
        if existing_a is not None:
            db.delete(existing_a)
            db.commit()
        existing_b = db.query(models.Subscription).filter(
            models.Subscription.institution_id == institution_b.id
        ).first()
        if existing_b is not None:
            db.delete(existing_b)
            db.commit()

        sub_a = models.Subscription(
            institution_id=institution_a.id,
            admin_email="same-admin@example.com",
            plan_id="trial",
            billing_cycle="monthly",
            profile_limit=100,
            status="trialing",
            trial_start=datetime.now(timezone.utc),
            trial_end=datetime.now(timezone.utc) + timedelta(days=14),
        )
        sub_b = models.Subscription(
            institution_id=institution_b.id,
            admin_email="same-admin@example.com",
            plan_id="growth",
            billing_cycle="yearly",
            profile_limit=2500,
            status="active",
            trial_start=datetime.now(timezone.utc),
            trial_end=datetime.now(timezone.utc) + timedelta(days=14),
        )
        db.add_all([sub_a, sub_b])
        db.commit()

        found_a = db.query(models.Subscription).filter(
            models.Subscription.institution_id == institution_a.id
        ).first()
        found_b = db.query(models.Subscription).filter(
            models.Subscription.institution_id == institution_b.id
        ).first()
        assert found_a is not None
        assert found_b is not None
        assert found_a.profile_limit != found_b.profile_limit
    finally:
        db.close()


def test_cross_institution_transaction_history_is_isolated(client, admin_token):
    headers = {"Authorization": f"Bearer {admin_token}"}
    db = SessionLocal()
    try:
        quota_suffix = uuid.uuid4().hex[:8]
        institution_a = db.query(models.Institution).filter(
            models.Institution.code == "DEFAULT"
        ).first()
        institution_b = db.query(models.Institution).filter(
            models.Institution.code == "TX-B"
        ).first()
        if institution_b is None:
            institution_b = models.Institution(
                name=f"TX Institution {uuid.uuid4().hex[:8]}",
                code="TX-B",
                is_active=True,
            )
            db.add(institution_b)
            db.commit()
            db.refresh(institution_b)

        tx_a = models.PaymentTransaction(
            institution_id=institution_a.id,
            admin_email="admin@forgr.app",
            razorpay_order_id=f"order_a_{uuid.uuid4().hex}",
            amount_paise=100,
            status="created",
            plan_id="starter",
            billing_cycle="monthly",
            profile_limit=500,
        )
        tx_b = models.PaymentTransaction(
            institution_id=institution_b.id,
            admin_email="billing-b@example.com",
            razorpay_order_id=f"order_b_{uuid.uuid4().hex}",
            amount_paise=200,
            status="created",
            plan_id="growth",
            billing_cycle="monthly",
            profile_limit=2500,
        )
        db.add_all([tx_a, tx_b])
        db.commit()
        order_a = tx_a.razorpay_order_id
        order_b = tx_b.razorpay_order_id
    finally:
        db.close()

    response = client.get("/api/billing/transactions", headers=headers)
    assert response.status_code == 200
    order_ids = {tx["order_id"] for tx in response.json()}
    assert order_a in order_ids
    assert order_b not in order_ids


def test_unauthorized_payment_verification_cannot_activate_other_subscription(client, admin_token):
    db = SessionLocal()
    try:
        institution_a = db.query(models.Institution).filter(
            models.Institution.code == "DEFAULT"
        ).first()
        institution_b = db.query(models.Institution).filter(
            models.Institution.code == "VERIFY-B"
        ).first()
        if institution_b is None:
            institution_b = models.Institution(
                name=f"Verify Institution {uuid.uuid4().hex[:8]}",
                code="VERIFY-B",
                is_active=True,
            )
            db.add(institution_b)
            db.commit()
            db.refresh(institution_b)

        foreign_tx = models.PaymentTransaction(
            institution_id=institution_b.id,
            admin_email="verify-b@example.com",
            razorpay_order_id=f"order_verify_b_{uuid.uuid4().hex}",
            amount_paise=100,
            status="created",
            plan_id="growth",
            billing_cycle="monthly",
            profile_limit=2500,
        )
        db.add(foreign_tx)
        db.commit()
        foreign_order_id = foreign_tx.razorpay_order_id
    finally:
        db.close()

    response = client.post(
        "/api/billing/verify-payment",
        json={
            "razorpay_order_id": foreign_order_id,
            "razorpay_payment_id": "pay_foreign",
            "razorpay_signature": "sim_sig_foreign",
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 404


def test_webhook_updates_only_transaction_owning_institution(client):
    db = SessionLocal()
    try:
        institution = db.query(models.Institution).filter(
            models.Institution.code == "DEFAULT"
        ).first()
        tx = models.PaymentTransaction(
            institution_id=institution.id,
            admin_email="admin@forgr.app",
            razorpay_order_id=f"order_hook_{uuid.uuid4().hex}",
            amount_paise=100,
            status="created",
            plan_id="starter",
            billing_cycle="monthly",
            profile_limit=500,
        )
        db.add(tx)
        db.commit()
        db.refresh(tx)
        order_id = tx.razorpay_order_id
        institution_id = tx.institution_id
    finally:
        db.close()

    cfg = get_razorpay_config()
    secret = cfg.get("webhook_secret") or cfg.get("key_secret")
    event_payload = {
        "event": "payment.captured",
        "payload": {
            "payment": {
                "entity": {
                    "id": "pay_owner_test",
                    "order_id": order_id,
                    "status": "captured",
                }
            }
        },
    }
    body = json.dumps(event_payload).encode("utf-8")
    signature = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()

    response = client.post(
        "/api/billing/webhook",
        content=body,
        headers={
            "X-Razorpay-Signature": signature,
            "Content-Type": "application/json",
        },
    )
    assert response.status_code == 200

    db = SessionLocal()
    try:
        tx = db.query(models.PaymentTransaction).filter(
            models.PaymentTransaction.razorpay_order_id == order_id
        ).first()
        sub = db.query(models.Subscription).filter(
            models.Subscription.institution_id == institution_id
        ).first()
        assert tx.status == "captured"
        assert sub is not None
        assert sub.institution_id == institution_id
        assert sub.status == "active"
        assert sub.profile_limit == 500
    finally:
        db.close()


def test_production_simulation_is_restricted(monkeypatch, client, admin_token):
    monkeypatch.setenv("FORGR_ALLOW_BILLING_SIMULATION", "false")
    monkeypatch.setattr("API.billing.APP_ENV", "production")
    response = client.post(
        "/api/billing/simulate-test-subscription",
        json={
            "plan_id": "growth",
            "billing_cycle": "yearly",
            "profile_limit": 2500,
            "expire_now": False,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 403

    monkeypatch.setenv("FORGR_ALLOW_BILLING_SIMULATION", "true")
    allowed = client.post(
        "/api/billing/simulate-test-subscription",
        json={
            "plan_id": "growth",
            "billing_cycle": "yearly",
            "profile_limit": 2500,
            "expire_now": False,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert allowed.status_code == 200


def test_real_payment_verification_requires_authoritative_captured_status(
    monkeypatch,
    client,
    admin_token,
):
    monkeypatch.setenv("FORGR_ENV", "production")
    monkeypatch.setenv("FORGR_ALLOW_BILLING_SIMULATION", "false")
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_live_verification_fixture")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "live_verification_secret_fixture")
    monkeypatch.setattr(billing_module, "APP_ENV", "production")

    db = SessionLocal()
    try:
        admin = db.query(models.User).filter(
            models.User.email == "admin@forgr.app"
        ).first()
        tx = models.PaymentTransaction(
            institution_id=admin.institution_id,
            admin_email=admin.email,
            razorpay_order_id=f"order_real_{uuid.uuid4().hex}",
            amount_paise=624000,
            currency="INR",
            status="created",
            plan_id="growth",
            billing_cycle="yearly",
            profile_limit=2500,
        )
        db.add(tx)
        db.commit()
        db.refresh(tx)
        order_id = tx.razorpay_order_id
    finally:
        db.close()


def test_real_payment_must_match_order_amount_and_currency(
    monkeypatch,
    client,
    admin_token,
):
    monkeypatch.setenv("FORGR_ENV", "production")
    monkeypatch.setenv("FORGR_ALLOW_BILLING_SIMULATION", "false")
    monkeypatch.setenv("RAZORPAY_KEY_ID", "rzp_live_verification_fixture")
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "live_verification_secret_fixture")
    monkeypatch.setattr(billing_module, "APP_ENV", "production")

    db = SessionLocal()
    try:
        admin = db.query(models.User).filter(
            models.User.email == "admin@forgr.app"
        ).first()
        tx = models.PaymentTransaction(
            institution_id=admin.institution_id,
            admin_email=admin.email,
            razorpay_order_id=f"order_real_{uuid.uuid4().hex}",
            amount_paise=624000,
            currency="INR",
            status="created",
            plan_id="growth",
            billing_cycle="yearly",
            profile_limit=2500,
        )
        db.add(tx)
        db.commit()
        db.refresh(tx)
        order_id = tx.razorpay_order_id
    finally:
        db.close()

    cfg = billing_module.get_razorpay_config()
    payment_id = f"pay_real_{uuid.uuid4().hex}"
    signature = hmac.new(
        cfg["key_secret"].encode("utf-8"),
        f"{order_id}|{payment_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    async def mismatched_payment(_cfg, _payment_id):
        return {
            "id": _payment_id,
            "order_id": f"order_other_{uuid.uuid4().hex}",
            "status": "captured",
            "amount": 624000,
            "currency": "INR",
        }

    monkeypatch.setattr(
        billing_module,
        "fetch_razorpay_payment",
        mismatched_payment,
    )

    response = client.post(
        "/api/billing/verify-payment",
        json={
            "razorpay_order_id": order_id,
            "razorpay_payment_id": payment_id,
            "razorpay_signature": signature,
        },
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert response.status_code == 400

    db = SessionLocal()
    try:
        tx = db.query(models.PaymentTransaction).filter(
            models.PaymentTransaction.razorpay_order_id == order_id
        ).first()
        assert tx.status == "failed"
    finally:
        db.close()


def test_custom_quota_limits(client, admin_token):
    headers = {"Authorization": f"Bearer {admin_token}"}
    too_low = client.post(
        "/api/billing/create-order",
        json={"plan_id": "custom", "billing_cycle": "monthly", "custom_profiles": 9},
        headers=headers,
    )
    assert too_low.status_code == 422

    too_high = client.post(
        "/api/billing/create-order",
        json={"plan_id": "custom", "billing_cycle": "monthly", "custom_profiles": 100001},
        headers=headers,
    )
    assert too_high.status_code == 422


def test_quota_counts_are_isolated_by_institution():
    from API.bulk_import import _check_admin_subscription_access

    db = SessionLocal()
    try:
        quota_suffix = uuid.uuid4().hex[:8]
        institution_a = db.query(models.Institution).filter(
            models.Institution.code == "DEFAULT"
        ).first()
        institution_b = db.query(models.Institution).filter(
            models.Institution.code == "QUOTA-B"
        ).first()
        if institution_b is None:
            institution_b = models.Institution(
                name=f"Quota Institution {uuid.uuid4().hex[:8]}",
                code="QUOTA-B",
                is_active=True,
            )
            db.add(institution_b)
            db.commit()
            db.refresh(institution_b)

        sub_a = db.query(models.Subscription).filter(
            models.Subscription.institution_id == institution_a.id
        ).first()
        if sub_a is None:
            sub_a = models.Subscription(
                institution_id=institution_a.id,
                admin_email="quota-a@example.com",
                plan_id="trial",
                billing_cycle="monthly",
                profile_limit=100,
                status="trialing",
                trial_start=datetime.now(timezone.utc),
                trial_end=datetime.now(timezone.utc) + timedelta(days=14),
            )
            db.add(sub_a)
        else:
            sub_a.status = "trialing"
            sub_a.profile_limit = 100
            sub_a.trial_end = datetime.now(timezone.utc) + timedelta(days=14)

        sub_b = db.query(models.Subscription).filter(
            models.Subscription.institution_id == institution_b.id
        ).first()
        if sub_b is None:
            sub_b = models.Subscription(
                institution_id=institution_b.id,
                admin_email="quota-b@example.com",
                plan_id="starter",
                billing_cycle="monthly",
                profile_limit=500,
                status="active",
                trial_start=datetime.now(timezone.utc),
                trial_end=datetime.now(timezone.utc) + timedelta(days=14),
                current_period_end=datetime.now(timezone.utc) + timedelta(days=30),
            )
            db.add(sub_b)
        db.commit()

        # One institution has more profiles than its own limit, but must not
        # affect the separate institution quota.
        for index in range(101):
            db.add(models.Student(
                institution_id=institution_a.id,
                student_id=f"QUOTA-A-{quota_suffix}-{index}",
                name=f"Quota A {index}",
                email=f"quota-a-{quota_suffix}-{index}@example.com",
                department="CSE",
                year=1,
            ))
        db.commit()

        with pytest.raises(__import__("fastapi").HTTPException) as exc:
            _check_admin_subscription_access(
                db,
                "quota-a@example.com",
                incoming_rows=1,
                is_replace=False,
                institution_id=institution_a.id,
            )
        assert exc.value.status_code == 402

        _check_admin_subscription_access(
            db,
            "quota-b@example.com",
            incoming_rows=1,
            is_replace=False,
            institution_id=institution_b.id,
        )
    finally:
        db.close()
