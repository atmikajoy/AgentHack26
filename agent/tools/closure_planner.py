"""Closure planning: tracts near a closure, with planning evidence joined after prediction."""

from __future__ import annotations

import logging
from functools import lru_cache
from typing import Any

from google.cloud import bigquery

from agent.config import DEFAULT_CONFIG

logger = logging.getLogger(__name__)

SUPPORTED_CLOSURES = {
    "CLS-NY-01": "Eastern Niagara Hospital Lockport Acute Closure (2023)",
}
MAX_RADIUS_KM = 25.0
PLANNER_VIEW = "v_lockport_25km_planner_preview"


@lru_cache(maxsize=1)
def _client() -> bigquery.Client:
    """Create one BigQuery client and reuse it across tool calls."""
    return bigquery.Client(project=DEFAULT_CONFIG.gcp_project or None)


def _json_safe(value: Any) -> Any:
    """Convert dates and repeated fields into JSON-friendly values."""
    if hasattr(value, "isoformat"):
        return value.isoformat()
    if isinstance(value, (list, tuple)):
        return [_json_safe(v) for v in value]
    return value


def plan_after_closure(closure_id: str, radius_km: float) -> dict[str, Any]:
    """Find census tracts within a radius of a facility closure and return planning evidence.

    Use this when a planner asks which tracts near a closure (for example, the
    Lockport closure, CLS-NY-01) to review, or changes the radius. Call it again
    whenever the radius changes.

    Args:
        closure_id: Closure identifier. Lockport is CLS-NY-01.
        radius_km: Search radius in kilometers, greater than 0 and at most 25.

    Returns:
        For each tract: observed and predicted checkup gap, top ML.EXPLAIN_PREDICT
        drivers, and planning evidence (nearest HRSA clinic, library candidate,
        transit lead, mobile coverage, language and disability estimates, and
        food access). Evidence is joined after prediction and is not a model input.
    """
    if closure_id not in SUPPORTED_CLOSURES:
        return {
            "status": "error",
            "error": f"Unsupported closure_id. Supported: {sorted(SUPPORTED_CLOSURES)}",
        }
    if isinstance(radius_km, bool) or not isinstance(radius_km, (int, float)):
        return {"status": "error", "error": "radius_km must be a number."}
    if not 0 < radius_km <= MAX_RADIUS_KM:
        return {"status": "error", "error": f"radius_km must be > 0 and <= {MAX_RADIUS_KM}."}

    view = DEFAULT_CONFIG.table_ref(PLANNER_VIEW).strip("`")
    sql = f"""
    SELECT *
    FROM `{view}`
    WHERE closure_distance_km <= @radius_km
    ORDER BY closure_distance_km, census_tract_geoid
    """
    job_config = bigquery.QueryJobConfig(
        query_parameters=[
            bigquery.ScalarQueryParameter("radius_km", "FLOAT64", float(radius_km)),
        ],
        maximum_bytes_billed=DEFAULT_CONFIG.max_query_bytes_billed,
    )

    try:
        rows = list(_client().query(sql, job_config=job_config).result())
    except Exception:
        logger.exception("Closure planner query failed")
        return {
            "status": "error",
            "error_code": "PLANNER_DATA_UNAVAILABLE",
            "message": "Closure planning data is temporarily unavailable.",
        }

    tracts = []
    for row in rows:
        r = {k: _json_safe(v) for k, v in row.items()}
        tracts.append({
            "census_tract_geoid": r.get("census_tract_geoid"),
            "closure_distance_km": r.get("closure_distance_km"),
            "observed_gap_pts": r.get("observed_gap_pts"),
            "predicted_gap_pts": r.get("predicted_gap_pts"),
            "top_feature_attributions": [
                {"feature": a.get("feature"), "attribution": a.get("attribution")}
                for a in (r.get("top_feature_attributions") or [])
            ],
            "planning_evidence": {
                "starter_nearest_safety_net_km": r.get("nearest_safety_net_km"),
                "hrsa_clinic": {
                    "name": r.get("hrsa_site_name"),
                    "address": r.get("hrsa_site_address"),
                    "city": r.get("hrsa_site_city"),
                    "distance_km": r.get("nearest_hrsa_site_km"),
                    "status": r.get("hrsa_site_status"),
                },
                "library": {
                    "name": r.get("library_name"),
                    "address": r.get("library_address"),
                    "distance_km": r.get("centroid_to_library_km"),
                    "state_directory_status": r.get("state_directory_status"),
                    "use_status": r.get("library_use_status"),
                },
                "transit": {
                    "route": r.get("transit_route"),
                    "evidence": r.get("transit_evidence"),
                    "status": r.get("transit_status"),
                    "source_url": r.get("transit_source_url"),
                },
                "mobile_coverage": {
                    "location": r.get("fcc_location_address"),
                    "checked_on": r.get("fcc_checked_on"),
                    "providers": r.get("providers_reporting_coverage"),
                    "environment": r.get("coverage_environment"),
                    "reported_coverage": r.get("reported_coverage"),
                    "status": r.get("fcc_mobile_status"),
                    "indoor_video_status": r.get("indoor_video_status"),
                    "source_url": r.get("fcc_source_url"),
                },
                "accessibility": {
                    "limited_english_pct": r.get("limited_english_pct"),
                    "disability_pct": r.get("disability_pct"),
                    "svi_status": r.get("svi_status"),
                },
                "food_access": {
                    "usda_low_income_low_access": r.get("usda_food_access_flag"),
                    "status": r.get("usda_food_access_status"),
                },
            },
        })

    return {
        "status": "ok",
        "closure_id": closure_id,
        "closure_name": SUPPORTED_CLOSURES[closure_id],
        "radius_km": float(radius_km),
        "tract_count": len(tracts),
        "tracts": tracts,
        "limitations": [
            "Distances are straight-line, not travel times.",
            "Planning evidence was joined after prediction; it did not change model inputs or rankings.",
            "A listed clinic or library does not confirm appointments or private telehealth space.",
            "Transit leads are not verified round trips; mobile coverage is provider-reported outdoor coverage.",
            "Predictions do not show the causal effect of the closure.",
        ],
    }
