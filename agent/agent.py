"""ADK root_agent wiring Gemini, Google-managed MCP, and custom BQML/Equity tools."""

from __future__ import annotations

from google.adk.agents import LlmAgent

from agent.config import DEFAULT_CONFIG
from agent.tools.closure_planner import plan_after_closure
from agent.tools.neon_memo import draft_grant_memo
from agent.prompts import SYSTEM_INSTRUCTION
from agent.tools import (
    build_mcp_toolset,
    explain_and_allocate_tracts,
    get_model_evaluation,
    run_equity_audit,
)


def create_root_agent() -> LlmAgent:
    """Construct the Telehealth Access Equity LlmAgent."""
    tools: list[object] = [
        explain_and_allocate_tracts,
        get_model_evaluation,
        run_equity_audit,
        plan_after_closure,
        draft_grant_memo,
    ]
    mcp_toolset = build_mcp_toolset(DEFAULT_CONFIG)
    if mcp_toolset is not None:
        tools.append(mcp_toolset)

    return LlmAgent(
        name="telehealth_equity_planner",
        model=DEFAULT_CONFIG.gemini_model,
        description=(
            "Plans telehealth and rural-health grant allocations using BigQuery ML "
            "(ML.EXPLAIN_PREDICT), spatial clinic/closure proximity, and post-output Equity Audits."
        ),
        instruction=SYSTEM_INSTRUCTION,
        tools=tools,
    )


root_agent = create_root_agent()
