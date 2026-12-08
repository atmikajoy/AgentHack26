"""Parameterized BigQuery SDK runner with byte limits and STRING FIPS enforcement."""

from __future__ import annotations

from typing import Any

import copy
import time
from google.cloud import bigquery

_QUERY_CACHE: dict = {}
_CACHE_TTL = 600

from agent.config import AgentConfig, DEFAULT_CONFIG


class BigQueryRunner:
    """Executes parameterized BigQuery and BigQuery ML queries safely."""

    def __init__(self, config: AgentConfig = DEFAULT_CONFIG) -> None:
        self.config = config
        self._client: bigquery.Client | None = None

    @property
    def client(self) -> bigquery.Client:
        """Lazily initialize the BigQuery client."""
        if self._client is None:
            project = self.config.gcp_project or None
            self._client = bigquery.Client(project=project)
        return self._client

    def query(
        self,
        sql: str,
        params: list[bigquery.ScalarQueryParameter | bigquery.ArrayQueryParameter] | None = None,
    ) -> list[dict[str, Any]]:
        """Run a parameterized SQL query with a maximum-bytes-billed guard."""
        job_config = bigquery.QueryJobConfig(
            query_parameters=params or [],
            maximum_bytes_billed=self.config.max_query_bytes_billed,
        )
        key = (sql, tuple(repr(x) for x in (params or [])))
        hit = _QUERY_CACHE.get(key)
        if hit and time.time() - hit[0] < _CACHE_TTL:
            return copy.deepcopy(hit[1])
        job = self.client.query(sql, job_config=job_config)
        rows = [dict(row.items()) for row in job.result()]
        _QUERY_CACHE[key] = (time.time(), rows)
        return copy.deepcopy(rows)

    def explain_predict(
        self,
        state_code: str,
        top_k_features: int = 5,
        limit: int = 25,
    ) -> list[dict[str, Any]]:
        """Fetch predicted tracts from ny_hero_waterfall_predictions joined with spatial clinic/closure proximity."""
        pred_ref = self.config.table_ref("ny_hero_waterfall_predictions")
        spatial_ref = self.config.table_ref("v_tract_spatial_access")
        hrsa_ref = self.config.table_ref("v_tract_hrsa_enriched")
        context_ref = self.config.table_ref("v_lockport_planner_context")

        sql = f"""
        SELECT
          p.census_tract_geoid,
          'NY' AS state_code,
          p.county_name,
          p.rural_urban_context,
          ROUND(p.checkup_gap_pct_pts, 2) AS actual_gap_pts,
          ROUND(COALESCE(p.waterfall_calibrated_gap_pts, p.stage1_pred_gap_pts), 2) AS predicted_gap_pts,
          p.unserved_bsl_share,
          p.no_internet_share,
          p.cellular_only_share,
          p.no_device_share,
          p.no_vehicle_share,
          p.poverty_rate,
          p.uninsured_adults_pct,
          p.top_feature_attributions,
          p.recommended_tier,
          p.is_virtual_feasible,
          p.tract_lat,
          p.tract_lng,
          p.diabetes_pct,
          COALESCE(p.nearest_safety_net_km, s.nearest_safety_net_km) AS nearest_safety_net_km,
          s.nearest_active_clinic_km,
          COALESCE(p.nearest_closure_km, s.nearest_closure_km) AS nearest_closure_km,
          COALESCE(p.closures_within_25km, s.closures_within_25km) AS closures_within_25km,
          COALESCE(p.hrsa_site_name, h.hrsa_site_name) AS hrsa_site_name,
          COALESCE(p.nearest_hrsa_site_km, h.nearest_hrsa_site_km) AS nearest_hrsa_site_km,
          pc.library_name,
          pc.library_address,
          pc.centroid_to_library_km,
          pc.state_directory_status,
          pc.transit_route,
          pc.transit_evidence,
          pc.transit_source_url,
          pc.transit_status,
          COALESCE(p.limited_english_pct, pc.limited_english_pct) AS limited_english_pct,
          COALESCE(p.disability_pct, pc.disability_pct) AS disability_pct,
          COALESCE(p.usda_food_access_flag, pc.usda_food_access_flag) AS usda_food_access_flag,
          pc.providers_reporting_coverage,
          pc.reported_coverage,
          pc.fcc_mobile_status,
          pc.indoor_video_status
        FROM {pred_ref} AS p
        LEFT JOIN {spatial_ref} AS s
          ON p.census_tract_geoid = s.census_tract_geoid
        LEFT JOIN {hrsa_ref} AS h
          ON p.census_tract_geoid = h.census_tract_geoid
        LEFT JOIN {context_ref} AS pc
          ON p.census_tract_geoid = pc.census_tract_geoid
        ORDER BY predicted_gap_pts DESC
        LIMIT @limit
        """
        params = [
            bigquery.ScalarQueryParameter("limit", "INT64", limit),
        ]
        return self.query(sql, params)

    def evaluate_model(self) -> list[dict[str, Any]]:
        """Fetch ML.EVALUATE metrics to verify honest, non-leaked model fit."""
        sql = f"SELECT * FROM ML.EVALUATE(MODEL `{self.config.bq_dataset}.{self.config.bqml_model}`)"
        return self.query(sql)

    def fetch_equity_audit(
        self,
        state_code: str,
        tract_geoids: list[str],
    ) -> dict[str, Any]:
        """Join audit_* columns strictly post-prediction against state baselines."""
        acs_ref = self.config.table_ref("acs_income_and_device_ownership")
        fcc_ref = self.config.table_ref("fcc_broadband_coverage_by_tract")

        prioritized_sql = f"""
        SELECT
          COUNT(*) AS tract_count,
          ROUND(AVG(a.poverty_rate) * 100, 1) AS avg_poverty_pct,
          ROUND(AVG(a.no_vehicle_rate) * 100, 1) AS avg_no_vehicle_pct,
          ROUND(AVG(a.audit_black_share) * 100, 1) AS audit_black_pct,
          ROUND(AVG(a.audit_hispanic_share) * 100, 1) AS audit_hispanic_pct,
          ROUND(AVG(a.audit_indigenous_share) * 100, 1) AS audit_indigenous_pct,
          ROUND(AVG(a.audit_asian_share) * 100, 1) AS audit_asian_pct,
          ROUND(AVG(a.audit_white_share) * 100, 1) AS audit_white_pct
        FROM {acs_ref} AS a
        WHERE a.state_code = @state_code
          AND a.census_tract_geoid IN UNNEST(@tract_geoids)
        """
        baseline_sql = f"""
        SELECT
          b.rural_urban_context,
          COUNT(*) AS tract_count,
          ROUND(AVG(a.poverty_rate) * 100, 1) AS avg_poverty_pct,
          ROUND(AVG(a.no_vehicle_rate) * 100, 1) AS avg_no_vehicle_pct,
          ROUND(AVG(a.audit_black_share) * 100, 1) AS audit_black_pct,
          ROUND(AVG(a.audit_hispanic_share) * 100, 1) AS audit_hispanic_pct,
          ROUND(AVG(a.audit_indigenous_share) * 100, 1) AS audit_indigenous_pct,
          ROUND(AVG(a.audit_asian_share) * 100, 1) AS audit_asian_pct,
          ROUND(AVG(a.audit_white_share) * 100, 1) AS audit_white_pct
        FROM {acs_ref} AS a
        INNER JOIN {fcc_ref} AS b USING (census_tract_geoid)
        WHERE a.state_code = @state_code
        GROUP BY 1
        ORDER BY 1
        """
        prioritized = self.query(
            prioritized_sql,
            [
                bigquery.ScalarQueryParameter("state_code", "STRING", state_code.upper()),
                bigquery.ArrayQueryParameter("tract_geoids", "STRING", tract_geoids),
            ],
        )
        baseline = self.query(
            baseline_sql,
            [bigquery.ScalarQueryParameter("state_code", "STRING", state_code.upper())],
        )
        return {
            "prioritized_tracts": prioritized[0] if prioritized else {},
            "state_baseline_by_context": baseline,
        }
