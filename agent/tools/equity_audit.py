"""Post-output Equity Audit tool joining audit_* columns strictly after prediction."""

from __future__ import annotations

from typing import Any

from AgentHack26.agent.bigquery_client import BigQueryRunner
from AgentHack26.agent.config import DEFAULT_CONFIG


def run_equity_audit(
    tract_geoids: list[str],
    state_code: str = DEFAULT_CONFIG.target_state,
) -> dict[str, Any]:
    """Compare demographics of prioritized tracts against state rural/urban baselines.

    Args:
        tract_geoids: List of 11-character STRING census_tract_geoid values from the plan.
        state_code: Two-letter state abbreviation (e.g. 'MS', 'AL', 'CA').

    Returns:
        Post-output Equity Audit comparing prioritized tracts vs. state rural/urban baselines
        across audit_black_share, audit_hispanic_share, audit_indigenous_share,
        poverty_rate, and no_vehicle_rate.
    """
    if not tract_geoids:
        return {"error": "No census_tract_geoid values provided for Equity Audit."}

    clean_geoids = [str(g).zfill(11) for g in tract_geoids]
    runner = BigQueryRunner(DEFAULT_CONFIG)
    audit_result = runner.fetch_equity_audit(
        state_code=state_code,
        tract_geoids=clean_geoids,
    )
    return {
        "state_code": state_code.upper(),
        "audit_note": "audit_* columns were excluded from model training and joined strictly post-prediction.",
        **audit_result,
    }
