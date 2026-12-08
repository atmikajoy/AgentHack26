"""Parameterized BigQuery SDK runner with byte limits and STRING FIPS enforcement."""

from __future__ import annotations

from typing import Any

from google.cloud import bigquery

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
        job = self.client.query(sql, job_config=job_config)
        return [dict(row.items()) for row in job.result()]

    def explain_predict(
        self,
        state_code: str,
        top_k_features: int = 5,
        limit: int = 25,
        closure_id: str | None = None,
        radius_km: float | None = None,
    ) -> list[dict[str, Any]]:
        """Run ML.EXPLAIN_PREDICT joined with spatial clinic/closure proximity."""
        if type(top_k_features) is not int or not 1 <= top_k_features <= 20:
            raise ValueError("top_k_features must be an integer from 1 to 20.")
        model_ref = self.config.table_ref(self.config.bqml_model)
        features_ref = self.config.table_ref("v_tract_training_features")
        spatial_ref = self.config.table_ref("v_tract_spatial_access")
        context_ref = self.config.table_ref("v_lockport_planner_context")
        acs_ref = self.config.table_ref("acs_income_and_device_ownership")
        closures_ref = self.config.table_ref("historical_facility_closures_10yr")

        sql = f"""
        WITH closure_scope AS (
          SELECT a.census_tract_geoid,
                 MIN(ST_DISTANCE(ST_CENTROID(a.tract_geom), c.closure_geom)) / 1000.0
                   AS selected_closure_km
          FROM {acs_ref} AS a
          JOIN {closures_ref} AS c ON a.state_code = c.state_code
          WHERE a.state_code = @state_code
            AND c.closure_event_id = @closure_id
            AND ST_DWITHIN(ST_CENTROID(a.tract_geom), c.closure_geom, @radius_km * 1000)
          GROUP BY a.census_tract_geoid
        ), explained AS (
          SELECT
            census_tract_geoid,
            state_code,
            rural_urban_context,
            ROUND(checkup_gap_pct_pts, 2) AS actual_gap_pts,
            ROUND(predicted_checkup_gap_pct_pts, 2) AS predicted_gap_pts,
            unserved_bsl_share,
            no_internet_share,
            cellular_only_share,
            no_device_share,
            no_vehicle_share,
            poverty_rate,
            uninsured_adults_pct,
            top_feature_attributions
          FROM ML.EXPLAIN_PREDICT(
            MODEL {model_ref},
            (
              SELECT *
              FROM {features_ref}
              WHERE state_code = @state_code
                AND (@closure_id IS NULL OR census_tract_geoid IN (
                  SELECT census_tract_geoid FROM closure_scope
                ))
            ),
            STRUCT({top_k_features} AS top_k_features)
          )
        )
        SELECT
          e.*,
          s.nearest_active_clinic_km,
          s.nearest_safety_net_km,
          s.nearest_closure_km,
          s.closures_within_25km,
          ROUND(cs.selected_closure_km, 2) AS selected_closure_km,
          h.hrsa_site_name,
          h.nearest_hrsa_site_km,
          h.library_name,
          h.library_address,
          h.centroid_to_library_km,
          h.state_directory_status,
          h.transit_route,
          h.transit_evidence,
          h.transit_source_url,
          h.transit_status,
          h.limited_english_pct,
          h.disability_pct,
          h.usda_food_access_flag,
          h.providers_reporting_coverage,
          h.reported_coverage,
          h.fcc_mobile_status,
          h.indoor_video_status,
          COUNT(*) OVER () AS eligible_tract_count
        FROM explained AS e
        LEFT JOIN {spatial_ref} AS s
          USING (census_tract_geoid)
        LEFT JOIN closure_scope AS cs USING (census_tract_geoid)
        LEFT JOIN {context_ref} AS h
          ON CAST(e.census_tract_geoid AS STRING) = CAST(h.census_tract_geoid AS STRING)
        ORDER BY e.predicted_gap_pts DESC, e.census_tract_geoid
        LIMIT @limit
        """
        params = [
            bigquery.ScalarQueryParameter("state_code", "STRING", state_code.upper()),
            bigquery.ScalarQueryParameter("limit", "INT64", limit),
            bigquery.ScalarQueryParameter("closure_id", "STRING", closure_id),
            bigquery.ScalarQueryParameter("radius_km", "FLOAT64", radius_km),
        ]
        return self.query(sql, params)

    def evaluate_model(self) -> list[dict[str, Any]]:
        """Fetch ML.EVALUATE metrics to verify honest, non-leaked model fit."""
        model_ref = self.config.table_ref(self.config.bqml_model)
        sql = f"SELECT * FROM ML.EVALUATE(MODEL {model_ref})"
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
