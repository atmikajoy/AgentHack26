-- 03_spatial_view.sql
-- Spatial proximity view joining active safety-net clinics and 10-year facility closures.

CREATE OR REPLACE VIEW `a4i_telehealth.v_tract_spatial_access` AS
WITH active_dist AS (
  SELECT
    a.census_tract_geoid,
    a.state_code,
    ROUND(MIN(ST_DISTANCE(ST_CENTROID(a.tract_geom), f.facility_geom)) / 1000.0, 2)
      AS nearest_active_clinic_km,
    ROUND(MIN(IF(f.is_statutory_safety_net_clinic,
                 ST_DISTANCE(ST_CENTROID(a.tract_geom), f.facility_geom), NULL)) / 1000.0, 2)
      AS nearest_safety_net_km
  FROM `a4i_telehealth.acs_income_and_device_ownership` AS a
  INNER JOIN `a4i_telehealth.active_health_facilities_registry` AS f
    ON a.state_code = f.state_code
  GROUP BY 1, 2
),
closure_dist AS (
  SELECT
    a.census_tract_geoid,
    ROUND(MIN(ST_DISTANCE(ST_CENTROID(a.tract_geom), c.closure_geom)) / 1000.0, 2)
      AS nearest_closure_km,
    COUNTIF(ST_DISTANCE(ST_CENTROID(a.tract_geom), c.closure_geom) <= 25000)
      AS closures_within_25km
  FROM `a4i_telehealth.acs_income_and_device_ownership` AS a
  LEFT JOIN `a4i_telehealth.historical_facility_closures_10yr` AS c
    ON a.state_code = c.state_code
  GROUP BY 1
)
SELECT
  ad.census_tract_geoid,
  ad.state_code,
  ad.nearest_active_clinic_km,
  ad.nearest_safety_net_km,
  cd.nearest_closure_km,
  COALESCE(cd.closures_within_25km, 0) AS closures_within_25km
FROM active_dist AS ad
LEFT JOIN closure_dist AS cd USING (census_tract_geoid);
