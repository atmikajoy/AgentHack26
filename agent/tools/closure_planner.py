"""Live Lockport planning tool. The UI backend may request GeoJSON explicitly."""

from __future__ import annotations

import json
import logging
import math
from decimal import Decimal
from typing import Any

from google.cloud import bigquery

from agent.bigquery_client import BigQueryRunner
from agent.config import DEFAULT_CONFIG

logger = logging.getLogger(__name__)
SUPPORTED_CLOSURES = {
    "CLS-NY-01": "Eastern Niagara Hospital Lockport Acute Closure (2023)",
}
MAX_RADIUS_KM = 25.0
PROVIDER_LINKS = {
    "BPS-H80-041797": (
        "https://nhcwny.org/about/news/"
        "article%3Aneighborhood-health-center-expands-at-former-urgent-care-site/"
    ),
    "BPS-H80-033807": "https://chcb.net/locations/",
}


def _json_safe(value: Any) -> Any:
    if hasattr(value, "items"):
        return {str(k): _json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(v) for v in value]
    if isinstance(value, Decimal):
        value = float(value)
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return value


def _predictions(runner: BigQueryRunner, closure_id: str, radius_km: float):
    ref = DEFAULT_CONFIG.table_ref
    features = ref("v_tract_training_features")
    closures = ref("historical_facility_closures_10yr")
    acs = ref("acs_income_and_device_ownership")
    spatial = ref("v_tract_spatial_access")
    context = ref("v_lockport_planner_context")
    model = ref(DEFAULT_CONFIG.bqml_model)
    sql = f"""
    WITH scope AS (
      SELECT CAST(a.census_tract_geoid AS STRING) AS tract_id,
             MIN(ST_DISTANCE(ST_CENTROID(a.tract_geom), c.closure_geom)) / 1000.0
               AS exact_distance_km
      FROM {acs} AS a
      JOIN {closures} AS c ON c.state_code = a.state_code
      WHERE c.closure_event_id = @closure_id AND a.state_code = 'NY'
        AND ST_DWITHIN(ST_CENTROID(a.tract_geom), c.closure_geom, @radius_km * 1000)
      GROUP BY 1
    ), scored AS (
      SELECT CAST(census_tract_geoid AS STRING) AS census_tract_geoid,
             ROUND(checkup_gap_pct_pts, 2) AS observed_gap_pts,
             ROUND(predicted_checkup_gap_pct_pts, 2) AS predicted_gap_pts,
             no_vehicle_share, top_feature_attributions
      FROM ML.EXPLAIN_PREDICT(
        MODEL {model},
        (
          SELECT f.*
          FROM {features} AS f
          JOIN scope AS g ON CAST(f.census_tract_geoid AS STRING) = g.tract_id
          WHERE f.state_code = 'NY'
        ),
        STRUCT(3 AS top_k_features)
      )
    )
    SELECT e.*, ROUND(g.exact_distance_km, 2) AS closure_distance_km,
           s.nearest_safety_net_km AS starter_nearest_safety_net_km,
           c.* EXCEPT (census_tract_geoid)
    FROM scored AS e
    JOIN scope AS g ON e.census_tract_geoid = g.tract_id
    LEFT JOIN {spatial} AS s ON e.census_tract_geoid = CAST(s.census_tract_geoid AS STRING)
    LEFT JOIN {context} AS c ON e.census_tract_geoid = CAST(c.census_tract_geoid AS STRING)
    ORDER BY g.exact_distance_km, e.census_tract_geoid
    """
    return runner.query(sql, [
        bigquery.ScalarQueryParameter("closure_id", "STRING", closure_id),
        bigquery.ScalarQueryParameter("radius_km", "FLOAT64", radius_km),
    ])


def _pack(r: dict[str, Any]) -> dict[str, Any]:
    def select(fields):
        return {out: r.get(src) for out, src in fields.items()}

    return {
        **select({k: k for k in (
            "census_tract_geoid", "closure_distance_km", "observed_gap_pts",
            "predicted_gap_pts", "no_vehicle_share", "top_feature_attributions",
        )}),
        "planning_evidence": {
            "starter_nearest_safety_net_km": r.get("starter_nearest_safety_net_km"),
            "hrsa_clinic": {
                **select({
                    "name": "hrsa_site_name", "address": "hrsa_site_address",
                    "distance_km": "nearest_hrsa_site_km",
                }),
                "status": "candidate_verify_services" if r.get("hrsa_site_name") else "unknown",
                "appointment_status": "not_checked",
            },
            "library": {
                **select({
                    "name": "library_name", "address": "library_address",
                    "distance_km": "centroid_to_library_km",
                    "state_directory_status": "state_directory_status",
                }),
                "use_status": "candidate_only" if r.get("library_name") else "unknown",
            },
            "transit": select({
                "route": "transit_route", "evidence": "transit_evidence",
                "status": "transit_status", "source_url": "transit_source_url",
            }),
            "mobile_coverage": select({
                "location": "fcc_location_address", "checked_on": "fcc_checked_on",
                "providers": "providers_reporting_coverage", "environment": "coverage_environment",
                "reported_coverage": "reported_coverage", "status": "fcc_mobile_status",
                "indoor_video_status": "indoor_video_status", "source_url": "fcc_source_url",
            }),
            "accessibility": select({
                "limited_english_pct": "limited_english_pct", "disability_pct": "disability_pct",
            }),
            "food_access": {
                "usda_low_income_low_access": r.get("usda_food_access_flag"),
                "status": "unknown" if r.get("usda_food_access_flag") is None else "reported",
            },
        },
    }


def _map_rows(runner, closure_id, tract_ids):
    ref = DEFAULT_CONFIG.table_ref
    sql = f"""
    WITH closure_point AS (
      SELECT ST_ASGEOJSON(closure_geom) AS geometry_json
      FROM {ref("historical_facility_closures_10yr")}
      WHERE closure_event_id = @closure_id AND state_code = 'NY'
      LIMIT 1
    ), shapes AS (
      SELECT CAST(a.census_tract_geoid AS STRING) AS tract_id, a.tract_geom,
             ST_SIMPLIFY(a.tract_geom, 20) AS simple_geom
      FROM {ref("acs_income_and_device_ownership")} AS a
      WHERE a.state_code = 'NY' AND CAST(a.census_tract_geoid AS STRING) IN UNNEST(@tract_ids)
    )
    SELECT 'closure' AS kind, @closure_id AS feature_id, geometry_json,
           CAST(NULL AS STRING) AS clinic_id,
           CAST(NULL AS FLOAT64) AS clinic_lon, CAST(NULL AS FLOAT64) AS clinic_lat,
           CAST(NULL AS STRING) AS library_id,
           CAST(NULL AS FLOAT64) AS library_lon, CAST(NULL AS FLOAT64) AS library_lat
    FROM closure_point
    UNION ALL
    SELECT 'tract', g.tract_id,
           ST_ASGEOJSON(IF(ST_DIMENSION(g.simple_geom) = 2, g.simple_geom, g.tract_geom)),
           CAST(h.hrsa_site_id AS STRING),
           SAFE_CAST(h.longitude AS FLOAT64), SAFE_CAST(h.latitude AS FLOAT64),
           CAST(l.library_id AS STRING),
           SAFE_CAST(l.library_longitude AS FLOAT64), SAFE_CAST(l.library_latitude AS FLOAT64)
    FROM shapes AS g
    LEFT JOIN {ref("ny_tract_nearest_hrsa_site")} AS h
      ON g.tract_id = CAST(h.census_tract_geoid AS STRING)
    LEFT JOIN {ref("lockport_library_candidates")} AS l
      ON g.tract_id = CAST(l.census_tract_geoid AS STRING)
    """
    return runner.query(sql, [
        bigquery.ScalarQueryParameter("closure_id", "STRING", closure_id),
        bigquery.ArrayQueryParameter("tract_ids", "STRING", tract_ids),
    ])


def _geometry(value):
    if not value:
        return None
    try:
        shape = json.loads(value)
        return shape if shape.get("type") in ("Point", "Polygon", "MultiPolygon") else None
    except (ValueError, TypeError, AttributeError):
        return None


def _point(lon, lat):
    if (
        not isinstance(lon, bool) and not isinstance(lat, bool)
        and isinstance(lon, (int, float)) and isinstance(lat, (int, float))
        and -180 <= lon <= 180 and -90 <= lat <= 90
    ):
        return {"type": "Point", "coordinates": [lon, lat]}
    return None


def _feature(kind, key, geometry, **props):
    return {
        "type": "Feature",
        "id": f"{kind}:{key}",
        "geometry": geometry,
        "properties": {"kind": kind, **props},
    }


def _map_payload(rows, tracts, closure_id):
    by_tract = {t["census_tract_geoid"]: t for t in tracts}
    features = {}
    for raw in sorted(rows, key=lambda r: (r["kind"], str(r["feature_id"]))):
        r = _json_safe(raw)
        kind, key = r["kind"], r["feature_id"]
        geometry = _geometry(r.get("geometry_json"))
        if kind == "closure":
            if geometry:
                f = _feature(kind, key, geometry, name=SUPPORTED_CLOSURES[closure_id])
                features[f["id"]] = f
            continue
        tract = by_tract.get(key)
        if tract is None:
            continue
        if geometry:
            f = _feature(
                "tract", key, geometry, geoid=key,
                predicted_gap_pts=tract["predicted_gap_pts"],
                closure_distance_km=tract["closure_distance_km"],
            )
            features[f["id"]] = f
        evidence = tract["planning_evidence"]
        for marker_kind in ("clinic", "library"):
            site_id = r.get(marker_kind + "_id")
            point = _point(r.get(marker_kind + "_lon"), r.get(marker_kind + "_lat"))
            if not site_id or not point:
                continue
            entry = evidence["hrsa_clinic" if marker_kind == "clinic" else "library"]
            if not entry.get("name"):
                continue
            marker_id = f"{marker_kind}:{site_id}"
            if marker_id not in features:
                props = {
                    "site_id": site_id, "name": entry["name"],
                    "address": entry.get("address"), "tract_geoids": [],
                }
                if marker_kind == "clinic":
                    url = PROVIDER_LINKS.get(site_id)
                    props.update(
                        service_status="provider_lists_primary_care" if url else "directory_only",
                        service_source_url=url,
                        appointment_status="not_checked",
                        round_trip_status="not_verified",
                    )
                else:
                    props.update(
                        use_status="candidate_only",
                        indoor_video_status="not_tested",
                        fcc_mobile_status=evidence["mobile_coverage"]["status"],
                    )
                features[marker_id] = _feature(marker_kind, site_id, point, **props)
            ids = features[marker_id]["properties"]["tract_geoids"]
            if key not in ids:
                ids.append(key)
    return {"type": "FeatureCollection", "features": list(features.values())}


def plan_after_closure(
    closure_id: str, radius_km: float, include_map: bool = False
) -> dict[str, Any]:
    """Run fresh predictions for the selected closure and return planning evidence.

    Use for named closure and radius questions. On a radius follow-up, call again
    with the same closure ID and the new radius. Treat all sites as candidates.
    Args:
        closure_id: Closure ID; this planner supports CLS-NY-01.
        radius_km: Positive straight-line search radius in kilometers, up to 25.
        include_map: Keep false in chat. UI backend may set true to receive GeoJSON.
    """
    closure_id = closure_id.strip().upper() if isinstance(closure_id, str) else ""
    if closure_id not in SUPPORTED_CLOSURES:
        return {"status": "error", "error": "Unsupported closure_id. Use CLS-NY-01."}
    if isinstance(radius_km, bool) or not isinstance(radius_km, (int, float)):
        return {"status": "error", "error": "radius_km must be a number."}
    if not 0 < radius_km <= MAX_RADIUS_KM:
        return {"status": "error", "error": "radius_km must be > 0 and <= 25."}

    runner = BigQueryRunner()
    try:
        rows = _predictions(runner, closure_id, float(radius_km))
        tracts = [_pack(_json_safe(row)) for row in rows]
        tract_ids = [t["census_tract_geoid"] for t in tracts]
        if len(set(tract_ids)) != len(tract_ids):
            raise ValueError("Planner context has duplicate tract IDs.")
    except Exception:
        logger.exception("Live closure planner query failed")
        return {
            "status": "error", "error_code": "PLANNER_DATA_UNAVAILABLE",
            "message": "Live planning data is temporarily unavailable.",
        }

    result = {
        "status": "ok", "closure_id": closure_id,
        "closure_name": SUPPORTED_CLOSURES[closure_id],
        "radius_km": float(radius_km), "tract_count": len(tracts), "tracts": tracts,
        "prediction_source": "live_ml_explain_predict",
        "limitations": [
            "Distances are straight-line, not travel times.",
            "Planning evidence is added after prediction.",
            "Site listings do not guarantee a service, appointment, or usable round trip.",
            "FCC mobile estimates are outdoor only; indoor video is not tested.",
            "Predictions do not measure the causal effect of a closure.",
        ],
    }
    if include_map:
        try:
            result["map"] = _map_payload(_map_rows(runner, closure_id, tract_ids), tracts, closure_id)
            mapped = result["map"]["features"]
            has_closure = any(f["properties"]["kind"] == "closure" for f in mapped)
            mapped_tracts = {f["properties"]["geoid"] for f in mapped
                             if f["properties"]["kind"] == "tract"}
            result["map_status"] = (
                "ok" if has_closure and mapped_tracts == set(tract_ids) else "partial"
            )
        except Exception:
            logger.exception("Closure map geometry query failed")
            result["map_status"] = "unavailable"
    return result
