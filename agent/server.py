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


def _map_tier_to_ui(tier_name: str) -> tuple[str, bool]:
    """Map backend tier name to UI modality key ('van' | 'kiosk' | 'tablet') and virtualOk."""
    if tier_name == "MOBILE_CLINIC_VAN":
        return "van", False
    if tier_name == "WIRELINE_SUBSIDY":
        return "wireline", False
    if tier_name == "CELLULAR_TABLET_KIT":
        return "tablet", True
    return "kiosk", True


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
    lat = float(extra.get("lat") or 42.9)
    lng = float(extra.get("lng") or -75.5)
    map_x, map_y = _ny_lat_lng_to_svg(lat, lng)

    tier_key, virtual_ok = _map_tier_to_ui(str(row.get("intervention_type", "")))
    gap_pts = float(row.get("predicted_gap_pts") or 0.0)
    closure_km = round(float(row.get("nearest_closure_km") or 0.0), 1)
    safety_km = round(float(row.get("nearest_safety_net_km") or 0.0), 1)
    no_internet = int(round(float(row.get("no_internet_share") or 0.0) * 100))
    no_vehicle = int(round(float(row.get("no_vehicle_share") or 0.0) * 100))
    diabetes = int(round(float(extra.get("diabetes_pct") or 0.0) * 100))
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
        "library": f"{county} Public Library / {hrsa_name}",
        "plainWhy": str(row.get("rationale") or ""),
        "drivers": drivers,
    }


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "target_state": DEFAULT_CONFIG.target_state}


@app.get("/api/tracts")
def get_tracts(
    state: str = Query(default=DEFAULT_CONFIG.target_state),
    limit: int = Query(default=12, ge=1, le=50),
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
