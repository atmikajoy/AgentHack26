"""Google-managed BigQuery MCP / MCP Toolbox connector for ADK."""

from __future__ import annotations

import logging
from typing import Any

from AgentHack26.agent.config import AgentConfig, DEFAULT_CONFIG

logger = logging.getLogger(__name__)


def build_mcp_toolset(config: AgentConfig = DEFAULT_CONFIG) -> Any | None:
    """Create an ADK MCPToolset connected to BigQuery MCP or MCP Toolbox.

    Returns None if neither MCP_SERVER_URL nor MCP_TOOLBOX_URL is configured,
    allowing local unit tests to import the package without an active MCP server.
    """
    endpoint = config.mcp_toolbox_url or config.mcp_server_url
    if not endpoint:
        logger.warning(
            "Neither MCP_TOOLBOX_URL nor MCP_SERVER_URL is set; "
            "skipping Google-managed MCPToolset initialization."
        )
        return None

    from google.adk.tools.mcp_tool.mcp_session_manager import SseConnectionParams
    from google.adk.tools.mcp_tool.mcp_toolset import MCPToolset

    return MCPToolset(
        connection_params=SseConnectionParams(url=endpoint),
    )
