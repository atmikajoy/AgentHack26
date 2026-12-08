"""Read-only BigQuery ML prediction and explanation queries."""

import os
from google.cloud import bigquery

PROJECT_ID = os.environ.get(
    "GOOGLE_CLOUD_PROJECT",
    "qwiklabs-gcp-00-ccdff7b2d4b4"
)

DATASET_ID = "a4i_telehealth"

MODEL_ID = f"{PROJECT_ID}.{DATASET_ID}.checkup_gap_model"
FEATURE_VIEW = f"{PROJECT_ID}.{DATASET_ID}.v_tract_training_features"


def get_priority_tracts(limit: int = 10) -> dict:
    """Return New York tracts ranked by predicted checkup gap."""

    if not isinstance(limit, int) or not 1 <= limit <= 90:
        return {"error": "limit must be between 1 and 90"}

    client = bigquery.Client(project=PROJECT_ID)

    query = f"""
    SELECT
      census_tract_geoid,
      state_code,
      predicted_checkup_gap_pct_pts,
      top_feature_attributions
    FROM ML.EXPLAIN_PREDICT(
      MODEL `{MODEL_ID}`,
      (
        SELECT * EXCEPT(checkup_gap_pct_pts)
        FROM `{FEATURE_VIEW}`
        WHERE state_code = 'NY'
      ),
      STRUCT(3 AS top_k_features)
    )
    ORDER BY predicted_checkup_gap_pct_pts DESC
    LIMIT @limit
    """

    job_config = bigquery.QueryJobConfig(
        query_parameters=[
            bigquery.ScalarQueryParameter("limit", "INT64", limit)
        ],
        maximum_bytes_billed=1000000000,
    )

    rows = client.query(
        query,
        job_config=job_config,
    ).result()

    results = []

    for row in rows:
        results.append({
            "census_tract_geoid": row.census_tract_geoid,
            "state": row.state_code,
            "predicted_checkup_gap_pct_pts": (
                row.predicted_checkup_gap_pct_pts
            ),
            "top_feature_attributions": [
                {
                    "feature": item["feature"],
                    "attribution": item["attribution"],
                }
                for item in row.top_feature_attributions
            ],
        })

    return {
        "state": "NY",
        "count": len(results),
        "tracts": results,
    }
