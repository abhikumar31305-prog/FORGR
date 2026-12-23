import pytest


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", "/api/billing/plans"),
        ("get", "/api/billing/status"),
        ("post", "/api/billing/create-order"),
        ("post", "/api/billing/verify-payment"),
        ("post", "/api/billing/simulate-test-subscription"),
        ("get", "/api/billing/transactions"),
        ("post", "/api/billing/webhook"),
    ],
)
def test_payment_endpoints_are_not_exposed(client, method, path):
    response = getattr(client, method)(path)

    assert response.status_code == 404
