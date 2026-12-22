"""Centralized server-side hourly pricing and invoice calculation service."""
from decimal import Decimal
import math
from typing import Dict

from app.extensions import db
from app.models.pricing_config import PricingConfig


def get_active_pricing_config() -> PricingConfig:
    """Return the active pricing config, creating defaults if none exist."""
    cfg = (
        PricingConfig.query.filter_by(is_active=True)
        .order_by(PricingConfig.id.desc())
        .first()
    )
    if not cfg:
        cfg = PricingConfig(
            minimum_hours=2,
            minimum_charge=Decimal("300.00"),
            additional_hourly_rate=Decimal("100.00"),
            upi_id="buraqqdrive@upi",
            is_active=True,
        )
        db.session.add(cfg)
        db.session.commit()
    return cfg


def calculate_fare_from_minutes(
    duration_minutes: int,
    minimum_hours: int,
    minimum_charge: float,
    additional_hourly_rate: float,
) -> Dict:
    """Calculate fare using the ceiling rule: every started extra hour counts as 1 hour.

    Example (min 2h, ₹300, +₹100/h):
      - 60 min (1h)   -> 0 extra -> ₹300
      - 120 min (2h)  -> 0 extra -> ₹300
      - 135 min (2h15)-> 1 extra -> ₹400
      - 260 min (4h20)-> 3 extra -> ₹600
    """
    safe_minutes = max(0, int(duration_minutes))
    included_minutes = int(minimum_hours) * 60
    min_charge = Decimal(str(minimum_charge))
    extra_rate = Decimal(str(additional_hourly_rate))

    if safe_minutes <= included_minutes:
        extra_hours = 0
    else:
        extra_minutes = safe_minutes - included_minutes
        extra_hours = math.ceil(extra_minutes / 60)

    extra_charge = extra_rate * extra_hours
    total = (min_charge + extra_charge).quantize(Decimal("0.01"))

    return {
        "duration_minutes": safe_minutes,
        "included_hours": int(minimum_hours),
        "minimum_charge": float(min_charge),
        "additional_hourly_rate": float(extra_rate),
        "additional_billable_hours": int(extra_hours),
        "additional_charge": float(extra_charge),
        "total_charge": float(total),
    }


def calculate_estimate(duration_hours: int, config: PricingConfig) -> Dict:
    minutes = max(int(duration_hours), 1) * 60
    return calculate_fare_from_minutes(
        duration_minutes=minutes,
        minimum_hours=config.minimum_hours,
        minimum_charge=float(config.minimum_charge),
        additional_hourly_rate=float(config.additional_hourly_rate),
    )
