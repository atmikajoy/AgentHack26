"""Google-managed BigQuery MCP connector for ADK (Streamable HTTP + OAuth)."""

from __future__ import annotations

import logging
from typing import Any

import google.auth
from google.auth.transport.requests import Request

from agent.config import AgentConfig, DEFAULT_CONFIG

logger = logging.getLogger(__name__)

_SCOPES = ['https://www.googleapis.com/auth/cloud-platform']
_credentials = None  # cached; refreshed only when the token expires


def _auth_headers(_context: Any = None) -> dict[str, str]:
    """Return a fresh OAuth bearer token for every MCP request (keyless auth)."""
    global _credentials
    if _credentials is None:
        _credentials, _ = google.auth.default(scopes=_SCOPES)
    if not _credentials.valid:
        _credentials.refresh(Request())
    headers = {"Authorization": f"Bearer {_credentials.token}"}
    if DEFAULT_CONFIG.gcp_project:
        headers["x-goog-user-project"] = DEFAULT_CONFIG.gcp_project
    return headers


def build_mcp_toolset(config: AgentConfig = DEFAULT_CONFIG) -> Any | None:
    """Create an ADK MCPToolset for Google's managed BigQuery MCP server or MCP Toolbox."""
    from google.adk.tools.mcp_tool.mcp_session_manager import (
        SseConnectionParams,
        StreamableHTTPConnectionParams,
    )
    from google.adk.tools.mcp_tool.mcp_toolset import MCPToolset

    if config.mcp_toolbox_url:
        url = config.mcp_toolbox_url
        params = (SseConnectionParams(url=url) if url.rstrip("/").endswith("/sse")
                  else StreamableHTTPConnectionParams(url=url, timeout=30))
        return MCPToolset(connection_params=params)

    if not config.mcp_server_url:
        logger.warning("MCP_SERVER_URL not set; skipping Google-managed MCP toolset.")
        return None

    return MCPToolset(
        connection_params=StreamableHTTPConnectionParams(
            url=config.mcp_server_url, timeout=30
        ),
        header_provider=_auth_headers,
        tool_filter=[
            "list_dataset_ids",
            "list_table_ids",
            "get_dataset_info",
            "get_table_info",
            "execute_sql_readonly",
            "get_job",
            "get_query_results",
        ],
    )
