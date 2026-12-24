from datetime import datetime, timedelta, timezone
from enum import Enum
from typing import Optional

from fastapi import FastAPI
from pydantic import BaseModel, Field

from loba_prediction import __version__
from loba_prediction.intelligence import (
    TransferRiskRequest,
    TransferRiskResponse,
    WalkingSpeedRequest,
    WalkingSpeedResponse,
    assess_transfer_risk,
    estimate_walking_speed,
)


class PredictionSource(str, Enum):
    OFFICIAL_REALTIME = "official_realtime"
    LOBA_ADJUSTED = "loba_adjusted"
    HISTORICAL = "historical"
    SCHEDULE = "schedule"
    UNKNOWN = "unknown"


class BaselineETARequest(BaseModel):
    trip_id: str = Field(..., min_length=1, max_length=128)
    stop_id: str = Field(..., min_length=1, max_length=128)
    scheduled_at: datetime
    official_realtime_at: Optional[datetime] = None
    observed_delay_seconds: Optional[int] = Field(default=None, ge=-1800, le=7200)
    observation_age_seconds: Optional[int] = Field(default=None, ge=0)
    max_freshness_seconds: int = Field(default=180, ge=15, le=1800)


class BaselineETAResponse(BaseModel):
    trip_id: str
    stop_id: str
    estimated_at: Optional[datetime]
    source: PredictionSource
    fresh: bool
    confidence: float = Field(..., ge=0.0, le=1.0)
    model_version: str


def compute_baseline_eta(req: BaselineETARequest) -> BaselineETAResponse:
    """Deterministic ETA fallback hierarchy: official_realtime -> loba_adjusted -> schedule."""
    is_fresh = (
        req.observation_age_seconds is not None
        and req.observation_age_seconds <= req.max_freshness_seconds
    )

    if req.official_realtime_at is not None and is_fresh:
        return BaselineETAResponse(
            trip_id=req.trip_id,
            stop_id=req.stop_id,
            estimated_at=req.official_realtime_at,
            source=PredictionSource.OFFICIAL_REALTIME,
            fresh=True,
            confidence=0.9,
            model_version="baseline-v1",
        )

    if req.observed_delay_seconds is not None and is_fresh:
        adjusted = req.scheduled_at + timedelta(seconds=req.observed_delay_seconds)
        return BaselineETAResponse(
            trip_id=req.trip_id,
            stop_id=req.stop_id,
            estimated_at=adjusted,
            source=PredictionSource.LOBA_ADJUSTED,
            fresh=True,
            confidence=0.75,
            model_version="baseline-v1",
        )

    return BaselineETAResponse(
        trip_id=req.trip_id,
        stop_id=req.stop_id,
        estimated_at=req.scheduled_at,
        source=PredictionSource.SCHEDULE,
        fresh=False,
        confidence=0.5,
        model_version="baseline-v1",
    )


def create_app() -> FastAPI:
    app = FastAPI(
        title="Loba Prediction Service",
        version=__version__,
        docs_url=None,
        redoc_url=None,
    )

    @app.get("/health")
    def health() -> dict[str, str]:
        return {
            "status": "ok",
            "service": "loba-prediction",
            "version": __version__,
            "time": datetime.now(timezone.utc).isoformat(),
        }

    @app.get("/ready")
    def ready() -> dict[str, str]:
        return {"status": "ready", "model_version": "baseline-v1"}

    @app.post("/v1/eta/baseline", response_model=BaselineETAResponse)
    def eta_baseline(payload: BaselineETARequest) -> BaselineETAResponse:
        return compute_baseline_eta(payload)

    @app.post("/v1/transfer/risk", response_model=TransferRiskResponse)
    def transfer_risk(payload: TransferRiskRequest) -> TransferRiskResponse:
        return assess_transfer_risk(payload)

    @app.post("/v1/personalization/walking-speed", response_model=WalkingSpeedResponse)
    def walking_speed(payload: WalkingSpeedRequest) -> WalkingSpeedResponse:
        return estimate_walking_speed(payload.consent_enabled, payload.observed_speeds_mps)

    return app


app = create_app()
