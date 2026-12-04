"""
server_base.py — MCPServer factory + bounds suspension decorator.
Port of mcp-server-base.js using the Python MCP SDK (v2) MCPServer
(named FastMCP in mcp 1.x).

Usage in each server module:
    from servers.server_base import create_server, suspended_when_revoked

    mcp = create_server("aml-server")

    @mcp.tool()
    @suspended_when_revoked("screen_client")
    async def screen_client(flow_id: str, request_id: str, ...) -> dict:
        ...

    if __name__ == "__main__":
        import sys
        port = int(sys.argv[1]) if len(sys.argv) > 1 else 8010
        serve(mcp, port)
"""

from __future__ import annotations

import functools
import logging
from typing import Callable

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError

from shared.bounds_monitor_client import is_tool_suspended

logger = logging.getLogger(__name__)


def create_server(name: str, **kwargs) -> MCPServer:
    """
    Create an MCPServer instance.

    The server exposes a POST /mcp endpoint (streamable-http transport)
    compatible with both the Node.js bridge callMcpTool() helper and
    the Python bridge_base.call_mcp_tool() helper.
    """
    return MCPServer(name, **kwargs)


def serve(mcp: MCPServer, port: int, host: str = "0.0.0.0") -> None:
    """
    Run an MCP server over streamable HTTP at POST /mcp.

    Stateless + plain-JSON responses: the oracle bridges make one-shot
    JSON-RPC calls (bridge_base.call_mcp_tool) without an MCP session or
    SSE support, so each request must be answerable on its own.
    """
    mcp.run(
        transport="streamable-http",
        host=host,
        port=port,
        stateless_http=True,
        json_response=True,
    )


def suspended_when_revoked(tool_name: str) -> Callable:
    """
    Decorator that checks bounds-state.json before executing a tool handler.
    If the tool is suspended by the autonomy bounds monitor, raises a
    ToolError, which MCPServer returns to the caller as an isError result
    with the suspension reason intact.

    Usage:
        @mcp.tool()
        @suspended_when_revoked("screen_client")
        async def screen_client(...): ...
    """
    def decorator(func: Callable) -> Callable:
        @functools.wraps(func)
        async def wrapper(*args, **kwargs):
            suspended, reason = is_tool_suspended(tool_name)
            if suspended:
                raise ToolError(f"Tool suspended: {reason}")
            return await func(*args, **kwargs)
        return wrapper
    return decorator
