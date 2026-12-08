"""Read-only Lockport closure planning using verified BigQuery data."""

from __future__ import annotations

from typing import Any

from google.cloud import bigquery

from agent.config import DEFAULT_CONFIG


def plan_after_closure(
    closure_id: str,
    radius_km: float,
) -> dict[str, Any]:
    """Find census tracts near a closure and explain their healthcare access gaps.

    Args:
        closure_id: Closure identifier, currently CLS-NY-01.
        radius_km: Search radius in kilometers, from 0 to 25.

    Returns:
        Tract-level predictions, explanations, clinic access, and planning context.
    """

    if closure_id != "CLS-NY-01":
        return {
            "error": "Only the verified Lockport closure CLS-NY-01 is supported."
        }

    if not isinstance(radius_km, (int, float)) or isinstance(radius_km, bool):
        return {"error": "radius_km must be numeric."}

    if not 0 < radius_km <= 25:
        return {"error": "radius_km must be greater than 0 and at most 25."}

    project = DEFAULT_CONFIG.gcp_project
    if not project:
        return {"error": "GCP_PROJECT is not configured."}

    client = bigquery.Client(project=project)

    table = (
        f"{project}.{DEFAULT_CONFIG.bq_dataset}."
        "lockport_25km_hrsa_demo"
    )

    sql = f"""
    SELECT
      census_tract_geoid,
      closure_distance_km,
      observed_gap_pts,
      predicted_gap_pts,
      nearest_safety_net_km,
      nearest_hrsa_site_km,
      hrsa_site_name,
      hrsa_site_status,
      top_feature_attributions
    FROM `{table}`
    WHERE closure_distance_km <= @radius_km
    ORDER BY closure_distance_km ASC, census_tract_geoid ASC
    """

    job_config = bigquery.QueryJobConfig(
        query_parameters=[
            bigquery.ScalarQueryParameter(
                "radius_km", "FLOAT64", float(radius_km)
            )
        ],
        maximum_bytes_billed=DEFAULT_CONFIG.max_query_bytes_billed,
    )

    rows = client.query(sql, job_config=job_config).result()

    tracts = []

    for row in rows:
        tracts.append({
            "census_tract_geoid": row.census_tract_geoid,
            "closure_distance_km": row.closure_distance_km,
            "observed_gap_pts": row.observed_gap_pts,
            "predicted_gap_pts": row.predicted_gap_pts,
            "nearest_safety_net_km": row.nearest_safety_net_km,
            "nearest_hrsa_site_km": row.nearest_hrsa_site_km,
            "hrsa_site_name": row.hrsa_site_name,
            "hrsa_site_status": row.hrsa_site_status,
            "top_feature_attributions": [
                {
                    "feature": item["feature"],
                    "attribution": item["attribution"],
                }
                for item in row.top_feature_attributions or []
            ],
        })

    return {
        "closure_id": closure_id,
        "radius_km": float(radius_km),
        "tract_count": len(tracts),
        "tracts": tracts,
        "limitations": [
            "Distances are straight-line, not driving distances.",
            "Predictions do not establish causal effects of a closure.",
            "Nearby clinic availability does not guarantee appointments.",
            "This demo uses precomputed BigQuery ML explanations.",
        ],
    }
