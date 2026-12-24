from datetime import datetime, timezone

from fastapi.testclient import TestClient

from loba_prediction.app import PredictionSource, create_app

client = TestClient(create_app())


def test_health_and_ready() -> None:
    health_res = client.get("/health")
    assert health_res.status_code == 200
    body = health_res.json()
    assert body["status"] == "ok"
    assert body["service"] == "loba-prediction"

    ready_res = client.get("/ready")
    assert ready_res.status_code == 200
    assert ready_res.json()["status"] == "ready"


def test_baseline_eta_prefers_fresh_official_realtime() -> None:
    scheduled = datetime(2026, 12, 24, 10, 0, 0, tzinfo=timezone.utc)
    realtime = datetime(2026, 12, 24, 10, 3, 0, tzinfo=timezone.utc)

    res = client.post(
        "/v1/eta/baseline",
        json={
            "trip_id": "t-51-1",
            "stop_id": "s-1001",
            "scheduled_at": scheduled.isoformat(),
            "official_realtime_at": realtime.isoformat(),
            "observed_delay_seconds": 120,
            "observation_age_seconds": 30,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["source"] == PredictionSource.OFFICIAL_REALTIME
    assert data["fresh"] is True
    assert datetime.fromisoformat(data["estimated_at"]) == realtime


def test_baseline_eta_falls_back_to_loba_adjusted_when_no_official_realtime() -> None:
    scheduled = datetime(2026, 12, 24, 10, 0, 0, tzinfo=timezone.utc)

    res = client.post(
        "/v1/eta/baseline",
        json={
            "trip_id": "t-51-1",
            "stop_id": "s-1001",
            "scheduled_at": scheduled.isoformat(),
            "observed_delay_seconds": 180,
            "observation_age_seconds": 45,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["source"] == PredictionSource.LOBA_ADJUSTED
    assert data["fresh"] is True
    assert datetime.fromisoformat(data["estimated_at"]) == datetime(
        2026, 12, 24, 10, 3, 0, tzinfo=timezone.utc
    )


def test_baseline_eta_falls_back_to_schedule_when_observation_is_stale() -> None:
    scheduled = datetime(2026, 12, 24, 10, 0, 0, tzinfo=timezone.utc)
    realtime = datetime(2026, 12, 24, 10, 5, 0, tzinfo=timezone.utc)

    res = client.post(
        "/v1/eta/baseline",
        json={
            "trip_id": "t-51-1",
            "stop_id": "s-1001",
            "scheduled_at": scheduled.isoformat(),
            "official_realtime_at": realtime.isoformat(),
            "observation_age_seconds": 400,
            "max_freshness_seconds": 180,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["source"] == PredictionSource.SCHEDULE
    assert data["fresh"] is False
    assert datetime.fromisoformat(data["estimated_at"]) == scheduled
