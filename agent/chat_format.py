"""Turns a long agent answer into a short, structured chat reply."""
from __future__ import annotations

import logging
import re
from functools import lru_cache

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from agent.config import DEFAULT_CONFIG

logger = logging.getLogger(__name__)

SOURCES = {
    "cdc_places": ("CDC PLACES checkup data", "https://data.cdc.gov/d/cwsq-ngmh"),
    "acs": ("U.S. Census ACS", "https://data.census.gov/"),
    "fcc": ("FCC National Broadband Map", "https://broadbandmap.fcc.gov/"),
    "hrsa": ("HRSA health center sites", "https://catalog.data.gov/dataset/health-center-service-delivery-and-lookalike-sites"),
    "imls": ("IMLS Public Libraries Survey", "https://www.imls.gov/research-evaluation/surveys/public-libraries-survey-pls"),
    "nfta": ("NFTA bus routes", "https://metro.nfta.com/schedules/routes"),
    "svi": ("CDC/ATSDR Social Vulnerability Index", "https://www.atsdr.cdc.gov/place-health/php/svi/svi-data-documentation-download.html"),
    "usda": ("USDA Food Access Research Atlas", "https://www.ers.usda.gov/data-products/food-access-research-atlas/download-the-data"),
    "bqml": ("BigQuery ML.EXPLAIN_PREDICT", "https://cloud.google.com/bigquery/docs/reference/standard-sql/bigqueryml-syntax-explain-predict"),
}

STATUS = {
    "explain_and_allocate_tracts": "Ranking tracts with BigQuery ML…",
    "get_model_evaluation": "Checking model accuracy…",
    "run_equity_audit": "Running the equity audit…",
    "plan_after_closure": "Finding tracts near the closure…",
    "draft_grant_memo": "Drafting the grant memo…",
}


def friendly_status(tool_name: str) -> str:
    return STATUS.get(tool_name, "Querying BigQuery…")


class ChatLink(BaseModel):
    label: str
    url: str


class ChatResponse(BaseModel):
    """What the chat panel shows: summary, key points, and details with links."""
    summary: str
    key_points: list[str] = Field(default_factory=list)
    details: str = ""
    links: list[ChatLink] = Field(default_factory=list)


class _Summary(BaseModel):
    summary: str
    key_points: list[str] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)


_PROMPT = (
    "Summarize this rural-health planning answer for a busy coordinator.\n"
    "Rules: summary = 1-2 plain sentences that directly answer the question, no markdown. "
    "key_points = at most 4 bullets, each under 20 words; copy exact numbers and tract IDs; "
    "never invent numbers. sources = keys from this list that the answer relied on: "
    f"{', '.join(SOURCES)}.\n\nANSWER:\n"
)


@lru_cache(maxsize=1)
def _client() -> genai.Client:
    return genai.Client(
        vertexai=True,
        project=DEFAULT_CONFIG.gcp_project or None,
        location=DEFAULT_CONFIG.gcp_location or "global",
    )


def _first_sentences(text: str, limit: int = 300) -> str:
    head = re.split(r"\n\s*[|#]", text, maxsplit=1)[0]
    plain = re.sub(r"[#*`>|]+", " ", head)
    plain = re.sub(r"\s+", " ", plain).strip()
    parts = re.split(r"(?<=[.!?])\s+", plain)
    out = " ".join(parts[:2])
    return out[:limit]


def build_chat_response(full_text: str) -> dict:
    text = (full_text or "").strip()
    if not text:
        return ChatResponse(summary="No response received.").model_dump()
    if len(text) < 350:
        return ChatResponse(summary=text).model_dump()
    try:
        resp = _client().models.generate_content(
            model=DEFAULT_CONFIG.gemini_model,
            contents=_PROMPT + text[:15000],
            config=types.GenerateContentConfig(
                temperature=0,
                max_output_tokens=8192,
                response_mime_type="application/json",
                response_schema=_Summary,
            ),
        )
        parsed = resp.parsed if isinstance(resp.parsed, _Summary) else _Summary.model_validate_json(resp.text)
        links = [ChatLink(label=SOURCES[k][0], url=SOURCES[k][1])
                 for k in dict.fromkeys(parsed.sources) if k in SOURCES]
        points = [p.strip() for p in parsed.key_points if p.strip()][:4]
        return ChatResponse(summary=parsed.summary.strip(), key_points=points,
                            details=text, links=links).model_dump()
    except Exception as exc:
        logger.warning("Chat summary failed, using fallback: %s", str(exc)[:200])
        return ChatResponse(summary=_first_sentences(text), details=text).model_dump()
