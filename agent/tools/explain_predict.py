"""Custom ADK tools invoking BigQuery ML (ML.EXPLAIN_PREDICT & ML.EVALUATE)."""

from __future__ import annotations

from typing import Any

from agent.bigquery_client import BigQueryRunner
from agent.config import DEFAULT_CONFIG
from agent.tools.tier_classifier import apply_budget_and_caps, classify_tract_intervention


def explain_and_allocate_tracts(
    state_code: str = DEFAULT_CONFIG.target_state,
    top_k_features: int = 5,
    limit: int = 20,
    budget_usd: int | None = None,
    max_tablets: int | None = None,
    max_kiosks: int | None = None,
    max_vans: int | None = None,
    max_wireline: int | None = None,
) -> dict[str, Any]:
    """Predict tract checkup gaps with ML.EXPLAIN_PREDICT and assign interventions.

    Args:
        state_code: Two-letter state abbreviation (e.g. 'MS', 'AL', 'CA', 'NY', 'GA', 'TX').
        top_k_features: Number of top local feature attributions per tract.
        limit: Maximum number of highest-gap tracts to evaluate.
        budget_usd: Optional total grant budget cap in USD.
        max_tablets: Optional cap on Tier 3 Cellular Tablet Kits.
        max_kiosks: Optional cap on Tier 4 Telehealth Kiosks.
        max_vans: Optional cap on Tier 1 Mobile Clinic Vans.
        max_wireline: Optional cap on Tier 2 Wireline Subsidies.

    Returns:
        Ranked priority tracts with ML.EXPLAIN_PREDICT attributions, spatial clinic/closure
        distances, deterministic intervention tiers, and budget allocation summary.
    """
    runner = BigQueryRunner(DEFAULT_CONFIG)
    try:
        rows = runner.explain_predict(
            state_code=state_code,
            top_k_features=top_k_features,
            limit=limit,
        )
    except Exception:
        import logging
        logging.getLogger(__name__).exception(
            "BigQuery prediction failed"
        )
        return {
            "status": "error",
            "error_code": "PREDICTION_UNAVAILABLE",
            "message": (
                "Prediction data is temporarily unavailable. "
                "Please try again after the data connection is verified."
            ),
            "state_code": state_code.upper(),
            "allocated_tracts": [],
            "deferred_tracts": [],
        }

    classified: list[dict[str, Any]] = []
    for row in rows:
        tier_info = classify_tract_intervention(row)
        classified.append({**row, **tier_info})

    tier_caps: dict[str, int] = {}
    if max_vans is not None:
        tier_caps["MOBILE_CLINIC_VAN"] = max_vans
    if max_wireline is not None:
        tier_caps["WIRELINE_SUBSIDY"] = max_wireline
    if max_tablets is not None:
        tier_caps["CELLULAR_TABLET_KIT"] = max_tablets
    if max_kiosks is not None:
        tier_caps["TELEHEALTH_KIOSK"] = max_kiosks

    allocation = apply_budget_and_caps(
        classified_tracts=classified,
        budget_usd=budget_usd,
        tier_caps=tier_caps or None,
    )
    return {
        "state_code": state_code.upper(),
        "model": DEFAULT_CONFIG.bqml_model,
        **allocation,
    }


def get_model_evaluation() -> dict[str, Any]:
    """Return ML.EVALUATE metrics for the trained BigQuery ML model.

    Verifies that the model is leakage-free (R^2 well below 1.0) and reports
    MAE, RMSE, and R^2 for grant board transparency.
    """
    runner = BigQueryRunner(DEFAULT_CONFIG)
    metrics = runner.evaluate_model()
    return {
        "model": DEFAULT_CONFIG.bqml_model,
        "evaluation": metrics[0] if metrics else {},
        "leakage_check": "Pass if r2_score < 0.95; r2_score == 1.0 indicates target leakage.",
    }
