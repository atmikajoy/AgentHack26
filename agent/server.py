"""FastAPI + ADK Streamable HTTP server for HERO (serves /dev-ui + /api/*)."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import uuid
from typing import Any, AsyncGenerator

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types
from pydantic import BaseModel, Field

from agent.agent import root_agent
from agent.bigquery_client import BigQueryRunner
from agent.config import DEFAULT_CONFIG
from agent.chat_format import build_chat_response, friendly_status
from agent.tools.explain_predict import explain_and_allocate_tracts

logger = logging.getLogger(__name__)

APP_NAME = "agent"
_session_service = InMemorySessionService()
_runner = Runner(
    agent=root_agent,
    app_name=APP_NAME,
    session_service=_session_service,
)


def _create_app() -> FastAPI:
    """Create FastAPI app with ADK /dev-ui enabled when available."""
    try:
        from google.adk.cli.fast_api import get_fast_api_app

        agents_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        return get_fast_api_app(agents_dir=agents_dir, web=True, allow_origins=os.getenv("ALLOWED_ORIGINS", "https://hero16.web.app,https://hero16.firebaseapp.com,http://localhost:5173,regex:https://.*\\.cloudshell\\.dev").split(","))
    except Exception:
        logger.warning("Falling back to standalone FastAPI without ADK dev-ui", exc_info=True)
        return FastAPI(title="HERO Telehealth Equity Agent API")


app = _create_app()

# TODO: Narrow allow_origins or use Firebase Hosting rewrites (/api/** -> Cloud Run)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    session_id: str | None = None
    user_id: str = "web-coordinator"
    context: dict[str, Any] | None = None


class HospitalLookupRequest(BaseModel):
    query: str = Field(..., min_length=1)
    state: str = DEFAULT_CONFIG.target_state


def _sse_event(payload: dict[str, Any]) -> str:
    return f"data: {json.dumps(payload)}\n\n"


def _map_tier_to_ui(tier_name: str, is_virtual: bool | None = None) -> tuple[str, bool]:
    """Map backend tier name to UI modality key ('van' | 'kiosk' | 'tablet') and virtualOk."""
    tn = str(tier_name).strip().lower()
    if "van" in tn:
        return "van", False if is_virtual is None else bool(is_virtual)
    if "wireline" in tn:
        return "wireline", False if is_virtual is None else bool(is_virtual)
    if "tablet" in tn:
        return "tablet", True if is_virtual is None else bool(is_virtual)
    return "kiosk", False if is_virtual is None else bool(is_virtual)


def _ny_lat_lng_to_svg(lat: float, lng: float) -> tuple[int, int]:
    """Approximate projection of NY lat/lng into the 800x600 SVG fallback canvas."""
    x = int(max(60, min(760, 120 + (lng + 79.8) * (620 / 7.8))))
    y = int(max(60, min(560, 520 - (lat - 40.5) * (440 / 4.6))))
    return x, y


def _format_driver_label(feature: str, row: dict[str, Any]) -> str:
    labels = {
        "no_vehicle_share": f"No car access ({round(float(row.get('no_vehicle_share') or 0) * 100)}%)",
        "no_internet_share": f"Offline homes ({round(float(row.get('no_internet_share') or 0) * 100)}%)",
        "unserved_bsl_share": f"Unserved broadband ({round(float(row.get('unserved_bsl_share') or 0) * 100)}%)",
        "no_device_share": f"No computer/tablet ({round(float(row.get('no_device_share') or 0) * 100)}%)",
        "cellular_only_share": f"Cellular-only homes ({round(float(row.get('cellular_only_share') or 0) * 100)}%)",
        "poverty_rate": f"Poverty rate ({round(float(row.get('poverty_rate') or 0) * 100)}%)",
        "uninsured_adults_pct": f"Uninsured adults ({round(float(row.get('uninsured_adults_pct') or 0) * 100)}%)",
        "log_hrsa_km": "Distance to HRSA clinic",
        "log_closure_km": "Distance to closed facility",
        "closures_within_25km": f"Closures in 25km ({row.get('closures_within_25km', 0)})",
        "age65_pct": f"Seniors 65+ ({round(float(row.get('age65_pct') or 0) * 100)}%)",
        "diabetes_pct": f"Diabetes rate ({round(float(row.get('diabetes_pct') or 0) * 100)}%)",
        "limited_english_pct": f"Limited English ({round(float(row.get('limited_english_pct') or 0) * 100)}%)",
        "disability_pct": f"Disability ({round(float(row.get('disability_pct') or 0) * 100)}%)",
        "usda_food_access_flag": "USDA food desert",
    }
    return labels.get(feature, feature.replace("_", " ").title())


def _enrich_tracts_from_bq(geoids: list[str]) -> dict[str, dict[str, Any]]:
    """Fetch county, centroid lat/lng, diabetes, and population for UI cards."""
    if not geoids:
        return {}
    try:
        from google.cloud import bigquery

        runner = BigQueryRunner(DEFAULT_CONFIG)
        acs_ref = DEFAULT_CONFIG.table_ref("acs_income_and_device_ownership")
        cdc_ref = DEFAULT_CONFIG.table_ref("cdc_tract_health_utilization")
        sql = f"""
        SELECT
          a.census_tract_geoid,
          a.county_name,
          ST_Y(ST_CENTROID(a.tract_geom)) AS lat,
          ST_X(ST_CENTROID(a.tract_geom)) AS lng,
          a.total_population,
          c.diabetes_pct
        FROM {acs_ref} AS a
        LEFT JOIN {cdc_ref} AS c
          USING (census_tract_geoid)
        WHERE a.census_tract_geoid IN UNNEST(@geoids)
        """
        rows = runner.query(
            sql,
            [bigquery.ArrayQueryParameter("geoids", "STRING", geoids)],
        )
        return {str(r["census_tract_geoid"]): r for r in rows}
    except Exception:
        logger.warning("Optional tract enrichment query failed; using defaults", exc_info=True)
        return {}


def _to_ui_tract(row: dict[str, Any], extra: dict[str, Any] | None = None) -> dict[str, Any]:
    """Convert backend explain_predict + tier row into Atmik's UI tract schema."""
    extra = extra or {}
    geoid = str(row.get("census_tract_geoid", ""))
    county = str(extra.get("county_name") or row.get("county_name") or "New York").replace(" County", "")
    lat = float(extra.get("lat") or row.get("tract_lat") or 42.9)
    lng = float(extra.get("lng") or row.get("tract_lng") or -75.5)
    map_x, map_y = _ny_lat_lng_to_svg(lat, lng)

    tier_source = row.get("recommended_tier") or row.get("intervention_type", "")
    tier_key, virtual_ok = _map_tier_to_ui(str(tier_source), row.get("is_virtual_feasible"))
    gap_pts = float(row.get("predicted_gap_pts") or 0.0)
    closure_km = round(float(row.get("nearest_closure_km") or 0.0), 1)
    safety_km = round(float(row.get("nearest_safety_net_km") or 0.0), 1)
    no_internet = int(round(float(row.get("no_internet_share") or 0.0) * 100))
    no_vehicle = int(round(float(row.get("no_vehicle_share") or 0.0) * 100))
    diabetes = int(round(float(extra.get("diabetes_pct") or row.get("diabetes_pct") or 0.0) * 100))
    pop = int(extra.get("total_population") or 3000)

    attrs = row.get("top_feature_attributions") or []
    drivers = [
        {
            "pts": f"{float(a.get('attribution') or 0.0):+.1f}",
            "label": _format_driver_label(str(a.get("feature", "")), row),
        }
        for a in attrs[:3]
    ]

    hrsa_name = row.get("hrsa_site_name") or f"{county} Community Anchor"
    return {
        "id": geoid,
        "hospitalName": f"{county} Service Area · Tract {geoid[-4:]}",
        "name": f"{county} Tract {geoid[-4:]}",
        "county": county,
        "lat": lat,
        "lng": lng,
        "mapX": map_x,
        "mapY": map_y,
        "closureKm": closure_km,
        "safetyKm": safety_km,
        "noInternet": no_internet,
        "noVehicle": no_vehicle,
        "diabetes": diabetes,
        "mlScore": f"{gap_pts:+.1f} pts",
        "pop": pop,
        "virtualOk": virtual_ok,
        "tier": tier_key,
        "approved": False,
        "library": row.get("library_name") or "Not yet verified",
        "plainWhy": str(row.get("rationale") or ""),
        "drivers": drivers,
    }


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "target_state": DEFAULT_CONFIG.target_state}


@app.get("/api/tracts")
def get_tracts(
    state: str = Query(default=DEFAULT_CONFIG.target_state),
    limit: int = Query(default=90, ge=1, le=200),
) -> dict[str, Any]:
    """Return ML.EXPLAIN_PREDICT prioritized tracts mapped to Atmik's UI schema."""
    result = explain_and_allocate_tracts(state_code=state, limit=limit)
    if result.get("status") == "error":
        raise HTTPException(status_code=503, detail=result.get("message", "BigQuery unavailable"))

    raw_tracts = result.get("allocated_tracts", []) + result.get("deferred_tracts", [])
    geoids = [str(t.get("census_tract_geoid", "")) for t in raw_tracts if t.get("census_tract_geoid")]
    extras = _enrich_tracts_from_bq(geoids)

    ui_tracts = [_to_ui_tract(t, extras.get(str(t.get("census_tract_geoid", "")))) for t in raw_tracts]
    return {
        "state": state.upper(),
        "model": result.get("model"),
        "tracts": ui_tracts,
    }


@app.get("/api/facilities")
def get_facilities(
    state: str = Query(default=DEFAULT_CONFIG.target_state),
) -> dict[str, Any]:
    """Return real Hospitals (active + closed) and HRSA sites from BigQuery for the map."""
    from google.cloud import bigquery

    state_code = state.upper().strip()
    runner = BigQueryRunner(DEFAULT_CONFIG)
    params = [bigquery.ScalarQueryParameter("state_code", "STRING", state_code)]

    active_ref = DEFAULT_CONFIG.table_ref("active_health_facilities_registry")
    closures_ref = DEFAULT_CONFIG.table_ref("historical_facility_closures_10yr")
    hrsa_ref = DEFAULT_CONFIG.table_ref("ny_tract_nearest_hrsa_site")

    active_sql = f"""
    SELECT
      facility_npi,
      facility_name,
      facility_type,
      county_name,
      city,
      zip_code,
      hpsa_primary_care_score,
      is_statutory_safety_net_clinic,
      latitude,
      longitude,
      data_provenance
    FROM {active_ref}
    WHERE state_code = @state_code
      AND latitude IS NOT NULL
      AND longitude IS NOT NULL
    ORDER BY county_name, facility_name
    """

    closures_sql = f"""
    SELECT
      closure_event_id,
      facility_name,
      prior_facility_type,
      closure_year,
      closure_reason_or_status,
      county_name,
      city,
      latitude,
      longitude,
      data_provenance
    FROM {closures_ref}
    WHERE state_code = @state_code
      AND latitude IS NOT NULL
      AND longitude IS NOT NULL
    ORDER BY closure_year DESC, facility_name
    """

    try:
        active_rows = runner.query(active_sql, params)
        closure_rows = runner.query(closures_sql, params)
    except Exception as exc:
        logger.exception("BigQuery facilities query failed")
        raise HTTPException(status_code=503, detail=f"BigQuery unavailable: {exc}") from exc

    hospitals: list[dict[str, Any]] = []
    for r in active_rows:
        lat = float(r["latitude"])
        lng = float(r["longitude"])
        map_x, map_y = _ny_lat_lng_to_svg(lat, lng)
        hospitals.append({
            "id": str(r.get("facility_npi") or ""),
            "kind": "hospital",
            "status": "active",
            "name": str(r.get("facility_name") or "Health Facility"),
            "facilityType": str(r.get("facility_type") or "Hospital"),
            "county": str(r.get("county_name") or ""),
            "city": str(r.get("city") or ""),
            "zipCode": str(r.get("zip_code") or ""),
            "hpsaScore": int(r["hpsa_primary_care_score"]) if r.get("hpsa_primary_care_score") is not None else None,
            "isSafetyNet": bool(r.get("is_statutory_safety_net_clinic")),
            "lat": lat,
            "lng": lng,
            "mapX": map_x,
            "mapY": map_y,
            "provenance": str(r.get("data_provenance") or "CMS NPPES / HRSA"),
        })

    for r in closure_rows:
        lat = float(r["latitude"])
        lng = float(r["longitude"])
        map_x, map_y = _ny_lat_lng_to_svg(lat, lng)
        hospitals.append({
            "id": str(r.get("closure_event_id") or ""),
            "kind": "hospital",
            "status": "closed",
            "name": str(r.get("facility_name") or "Closed Hospital"),
            "facilityType": str(r.get("prior_facility_type") or "Hospital"),
            "closureYear": int(r["closure_year"]) if r.get("closure_year") is not None else None,
            "closureReason": str(r.get("closure_reason_or_status") or "Closed"),
            "county": str(r.get("county_name") or ""),
            "city": str(r.get("city") or ""),
            "lat": lat,
            "lng": lng,
            "mapX": map_x,
            "mapY": map_y,
            "provenance": str(r.get("data_provenance") or "UNC Sheps / CMS NPPES"),
        })

    hrsa_sites: list[dict[str, Any]] = []
    if state_code == "NY":
        hrsa_sql = f"""
        SELECT
          hrsa_site_id,
          ANY_VALUE(hrsa_site_name) AS hrsa_site_name,
          ANY_VALUE(hrsa_organization) AS hrsa_organization,
          ANY_VALUE(site_address) AS site_address,
          ANY_VALUE(site_city) AS site_city,
          ANY_VALUE(site_state) AS site_state,
          ANY_VALUE(site_status) AS site_status,
          ANY_VALUE(location_type) AS location_type,
          ANY_VALUE(location_setting) AS location_setting,
          ANY_VALUE(site_type) AS site_type,
          ANY_VALUE(weekly_hours_reported) AS weekly_hours_reported,
          ANY_VALUE(latitude) AS latitude,
          ANY_VALUE(longitude) AS longitude
        FROM {hrsa_ref}
        WHERE latitude IS NOT NULL
          AND longitude IS NOT NULL
        GROUP BY hrsa_site_id
        ORDER BY hrsa_site_name
        """
        try:
            hrsa_rows = runner.query(hrsa_sql)
            for r in hrsa_rows:
                lat = float(r["latitude"])
                lng = float(r["longitude"])
                map_x, map_y = _ny_lat_lng_to_svg(lat, lng)
                hrsa_sites.append({
                    "id": str(r.get("hrsa_site_id") or ""),
                    "kind": "hrsa",
                    "name": str(r.get("hrsa_site_name") or "HRSA Site"),
                    "organization": str(r.get("hrsa_organization") or ""),
                    "address": str(r.get("site_address") or ""),
                    "city": str(r.get("site_city") or ""),
                    "state": str(r.get("site_state") or state_code),
                    "status": str(r.get("site_status") or "Active"),
                    "locationType": str(r.get("location_type") or ""),
                    "locationSetting": str(r.get("location_setting") or ""),
                    "siteType": str(r.get("site_type") or "HRSA Health Center"),
                    "weeklyHours": float(r["weekly_hours_reported"]) if r.get("weekly_hours_reported") is not None else None,
                    "lat": lat,
                    "lng": lng,
                    "mapX": map_x,
                    "mapY": map_y,
                    "provenance": "HRSA Data Warehouse (ny_tract_nearest_hrsa_site)",
                })
        except Exception:
            logger.warning("Optional HRSA sites query failed", exc_info=True)

    return {
        "state": state_code,
        "source": "bigquery",
        "hospitals": hospitals,
        "hrsa_sites": hrsa_sites,
        "counts": {
            "hospitals_active": len(active_rows),
            "hospitals_closed": len(closure_rows),
            "hrsa_sites": len(hrsa_sites),
        },
    }


@app.post("/api/hospitals/lookup")
def lookup_hospital(req: HospitalLookupRequest) -> dict[str, Any]:
    """Find a matching tract for a closed hospital or county name."""
    result = explain_and_allocate_tracts(state_code=req.state, limit=25)
    raw_tracts = result.get("allocated_tracts", []) + result.get("deferred_tracts", [])
    geoids = [str(t.get("census_tract_geoid", "")) for t in raw_tracts if t.get("census_tract_geoid")]
    extras = _enrich_tracts_from_bq(geoids)

    q = req.query.strip().lower()
    for row in raw_tracts:
        geoid = str(row.get("census_tract_geoid", ""))
        extra = extras.get(geoid, {})
        county = str(extra.get("county_name") or "").lower()
        if q and (q in county or county in q or q in geoid.lower()):
            tract = _to_ui_tract(row, extra)
            tract["hospitalName"] = f"{req.query.strip()} · {tract['county']}"
            return {"tract": tract}

    raise HTTPException(status_code=404, detail=f"No matching tract found for '{req.query}' in {req.state}")


@app.post("/api/agent/chat")
async def chat_stream(req: ChatRequest) -> StreamingResponse:
    """Streamable HTTP (SSE) endpoint talking to the ADK root_agent."""
    session_id = req.session_id or str(uuid.uuid4())
    user_id = req.user_id

    existing = await _session_service.get_session(
        app_name=APP_NAME,
        user_id=user_id,
        session_id=session_id,
    )
    if existing is None:
        await _session_service.create_session(
            app_name=APP_NAME,
            user_id=user_id,
            session_id=session_id,
        )

    prompt_text = req.message
    if req.context:
        prompt_text = (
            f"{req.message}\n\n"
            f"[UI Context: {json.dumps(req.context)}]"
        )

    user_content = types.Content(
        role="user",
        parts=[types.Part.from_text(text=prompt_text)],
    )

    async def event_generator() -> AsyncGenerator[str, None]:
        full_text = ""
        try:
            async for event in _runner.run_async(
                user_id=user_id,
                session_id=session_id,
                new_message=user_content,
            ):
                content = getattr(event, "content", None)
                parts = getattr(content, "parts", None) if content else None
                if not parts:
                    continue
                for part in parts:
                    fn_call = getattr(part, "function_call", None)
                    if fn_call and getattr(fn_call, "name", None):
                        yield _sse_event({
                            "type": "status",
                            "text": friendly_status(fn_call.name),
                        })
                    text = getattr(part, "text", None)
                    if text:
                        if text.startswith(full_text):
                            delta = text[len(full_text):]
                            full_text = text
                        else:
                            delta = text
                            full_text += text
                        if delta:
                            yield _sse_event({"type": "delta", "text": delta})
            yield _sse_event({"type": "status", "text": "Summarizing the answer…"})
            answer = await asyncio.to_thread(build_chat_response, full_text)
            yield _sse_event({
                "type": "done",
                "answer": answer,
                "text": full_text,
                "session_id": session_id,
            })
        except Exception as exc:
            logger.exception("Error during ADK agent streaming")
            yield _sse_event({"type": "error", "error": str(exc)})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
