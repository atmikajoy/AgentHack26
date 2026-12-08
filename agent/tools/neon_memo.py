"""Grant-board memo drafting with Gemini 3.8 Flash, falling back to Gemini 3.8 Flash."""
from __future__ import annotations

import logging
from functools import lru_cache
from typing import Any

from google import genai
from google.genai import types

from agent.config import DEFAULT_CONFIG

logger = logging.getLogger(__name__)

_PROMPT = (
    "You are a rural-health grant analyst. Using ONLY the facts below, write a concise "
    "grant-board memo with: 1) executive summary and budget mix, 2) ranked priority tracts "
    "with top drivers, 3) why different tracts get different interventions, 4) equity audit "
    "findings, 5) limitations (R2 about 0.39, straight-line distances, planning-estimate costs). "
    "Do not invent numbers.\n\nFACTS:\n"
)


@lru_cache(maxsize=1)
def _client() -> genai.Client:
    return genai.Client(
        vertexai=True,
        project=DEFAULT_CONFIG.gcp_project or None,
        location=DEFAULT_CONFIG.gcp_location or "global",
    )


def draft_grant_memo(plan_facts: str) -> dict[str, Any]:
    """Draft a grant-board justification memo from allocation and equity-audit results.

    Use after explain_and_allocate_tracts and run_equity_audit, when the planner asks
    for a memo, board packet, or written justification.

    Args:
        plan_facts: The allocation, ML drivers, and equity-audit numbers to write from.

    Returns:
        The memo text and which Gemini model produced it.
    """
    if not plan_facts or not plan_facts.strip():
        return {"status": "error", "message": "No plan facts provided."}
    config = types.GenerateContentConfig(temperature=0.2, max_output_tokens=2048)
    for model in dict.fromkeys((DEFAULT_CONFIG.gemini_reasoning_model, DEFAULT_CONFIG.gemini_model)):
        try:
            resp = _client().models.generate_content(
                model=model, contents=_PROMPT + plan_facts[:20000], config=config
            )
            if resp.text:
                return {"status": "ok", "model_used": model, "memo": resp.text}
        except Exception as exc:  # e.g. 429 quota on Neon
            logger.warning("Memo model %s failed: %s", model, str(exc)[:200])
    return {"status": "error", "message": "Memo models are temporarily unavailable."}
