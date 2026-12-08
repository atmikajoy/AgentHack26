"""Runtime configuration for the Telehealth Access Equity ADK agent."""

from __future__ import annotations

import os
from dataclasses import dataclass, field


STATE_FIPS_MAP: dict[str, str] = {
    "AL": "01",
    "CA": "06",
    "GA": "13",
    "MS": "28",
    "NY": "36",
    "TX": "48",
}


@dataclass(frozen=True)
class AgentConfig:
    """Immutable settings loaded from environment variables."""

    gcp_project: str = field(
        default_factory=lambda: os.getenv("GCP_PROJECT", os.getenv("GOOGLE_CLOUD_PROJECT", ""))
    )
    gcp_location: str = field(
        default_factory=lambda: os.getenv("GOOGLE_CLOUD_LOCATION", "global")
    )
    bq_dataset: str = field(
        default_factory=lambda: os.getenv("BQ_DATASET", "a4i_telehealth")
    )
    bqml_model: str = field(
        default_factory=lambda: os.getenv("BQML_MODEL", "checkup_gap_model")
    )
    target_state: str = field(
        default_factory=lambda: os.getenv("TARGET_STATE", "MS").upper()
    )
    gemini_model: str = field(
        default_factory=lambda: os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
    )
    gemini_reasoning_model: str = field(
        default_factory=lambda: os.getenv("GEMINI_REASONING_MODEL", "gemini-3.8-flash")
    )
    mcp_server_url: str = field(
        default_factory=lambda: os.getenv("MCP_SERVER_URL", "")
    )
    mcp_toolbox_url: str = field(
        default_factory=lambda: os.getenv("MCP_TOOLBOX_URL", "")
    )
    max_query_bytes_billed: int = field(
        default_factory=lambda: int(os.getenv("MAX_QUERY_BYTES_BILLED", str(500 * 1024 * 1024)))
    )

    @property
    def state_fips(self) -> str:
        """Return 2-character STRING FIPS with leading zero preserved."""
        env_fips = os.getenv("STATE_FIPS", "").strip()
        if env_fips:
            return env_fips.zfill(2)
        return STATE_FIPS_MAP.get(self.target_state, "28")

    def table_ref(self, table_or_view: str) -> str:
        """Return a fully-qualified BigQuery identifier if project is set."""
        if self.gcp_project:
            return f"`{self.gcp_project}.{self.bq_dataset}.{table_or_view}`"
        return f"`{self.bq_dataset}.{table_or_view}`"


DEFAULT_CONFIG = AgentConfig()
