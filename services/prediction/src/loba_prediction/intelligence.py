from statistics import median
from typing import Sequence

from pydantic import BaseModel, Field

DEFAULT_WALKING_SPEED_MPS = 1.25
DEFAULT_BUILDING_EXIT_SECONDS = 90
MIN_PLAUSIBLE_WALK_MPS = 0.4
MAX_PLAUSIBLE_WALK_MPS = 2.8


class TransferRiskRequest(BaseModel):
    slack_seconds: int
    walk_distance_meters: float = Field(..., ge=0.0, le=5000.0)
    walking_speed_mps: float = Field(default=DEFAULT_WALKING_SPEED_MPS, gt=0.2, le=3.5)
    station_complexity_seconds: int = Field(default=30, ge=0, le=300)
    uncertainty_seconds: int = Field(default=60, ge=0, le=600)


class TransferRiskResponse(BaseModel):
    effective_slack_seconds: int
    risk_band: str  # comfortable | tight | uncertain | missed
    catch_probability: float = Field(..., ge=0.0, le=1.0)


class WalkingSpeedRequest(BaseModel):
    consent_enabled: bool = False
    observed_speeds_mps: list[float] = Field(default_factory=list, max_length=500)


class WalkingSpeedResponse(BaseModel):
    estimated_speed_mps: float
    sample_count: int
    used_default: bool
    confidence: float = Field(..., ge=0.0, le=1.0)


def assess_transfer_risk(req: TransferRiskRequest) -> TransferRiskResponse:
    walk_seconds = int(round(req.walk_distance_meters / req.walking_speed_mps))
    effective = req.slack_seconds - walk_seconds - req.station_complexity_seconds

    if effective < 0:
        return TransferRiskResponse(effective_slack_seconds=effective, risk_band="missed", catch_probability=0.05)
    if effective < req.uncertainty_seconds:
        return TransferRiskResponse(effective_slack_seconds=effective, risk_band="uncertain", catch_probability=0.45)
    if effective < 120:
        return TransferRiskResponse(effective_slack_seconds=effective, risk_band="tight", catch_probability=0.75)
    return TransferRiskResponse(effective_slack_seconds=effective, risk_band="comfortable", catch_probability=0.95)


def estimate_walking_speed(consent_enabled: bool, samples: Sequence[float]) -> WalkingSpeedResponse:
    """Robust median estimator filtering stationary/GPS/vehicle outliers. Off by default without consent."""
    if not consent_enabled:
        return WalkingSpeedResponse(
            estimated_speed_mps=DEFAULT_WALKING_SPEED_MPS,
            sample_count=0,
            used_default=True,
            confidence=0.0,
        )

    valid = [s for s in samples if MIN_PLAUSIBLE_WALK_MPS <= s <= MAX_PLAUSIBLE_WALK_MPS]
    if len(valid) < 5:
        return WalkingSpeedResponse(
            estimated_speed_mps=DEFAULT_WALKING_SPEED_MPS,
            sample_count=len(valid),
            used_default=True,
            confidence=0.2 if valid else 0.0,
        )

    est = round(float(median(valid)), 2)
    confidence = min(0.95, 0.4 + 0.05 * len(valid))
    return WalkingSpeedResponse(
        estimated_speed_mps=est,
        sample_count=len(valid),
        used_default=False,
        confidence=round(confidence, 2),
    )
