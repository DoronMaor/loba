from fastapi.testclient import TestClient

from loba_prediction.app import create_app
from loba_prediction.intelligence import DEFAULT_WALKING_SPEED_MPS

client = TestClient(create_app())


def test_transfer_risk_bands() -> None:
    missed = client.post(
        "/v1/transfer/risk",
        json={"slack_seconds": 40, "walk_distance_meters": 100, "walking_speed_mps": 1.25},
    )
    assert missed.status_code == 200
    assert missed.json()["risk_band"] == "missed"

    comfortable = client.post(
        "/v1/transfer/risk",
        json={"slack_seconds": 300, "walk_distance_meters": 80, "walking_speed_mps": 1.25},
    )
    assert comfortable.status_code == 200
    assert comfortable.json()["risk_band"] == "comfortable"


def test_walking_speed_respects_consent_default_and_filters_outliers() -> None:
    # Without consent, always return default.
    no_consent = client.post(
        "/v1/personalization/walking-speed",
        json={"consent_enabled": False, "observed_speeds_mps": [1.5, 1.5, 1.5, 1.5, 1.5]},
    )
    assert no_consent.status_code == 200
    assert no_consent.json()["used_default"] is True
    assert no_consent.json()["estimated_speed_mps"] == DEFAULT_WALKING_SPEED_MPS

    # With consent, filter stationary (0.1) and vehicle (12.0) outliers.
    with_consent = client.post(
        "/v1/personalization/walking-speed",
        json={
            "consent_enabled": True,
            "observed_speeds_mps": [0.1, 1.4, 1.45, 1.5, 1.55, 1.6, 12.0],
        },
    )
    assert with_consent.status_code == 200
    body = with_consent.json()
    assert body["used_default"] is False
    assert body["sample_count"] == 5
    assert body["estimated_speed_mps"] == 1.5
