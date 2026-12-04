"""Bearer-token authentication for the reference orchestrator API."""
from __future__ import annotations

import secrets
from typing import Annotated

from fastapi import Depends, HTTPException, WebSocket, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import AUTH_DISABLED, OPERATOR_TOKEN, VIEWER_TOKEN

_bearer = HTTPBearer(auto_error=False)
_MIN_TOKEN_LENGTH = 32


def validate_auth_configuration() -> None:
    """Fail startup on missing or weak credentials unless bypass was explicit."""
    if AUTH_DISABLED:
        return
    for name, token in (("EAGO_VIEWER_TOKEN", VIEWER_TOKEN), ("EAGO_OPERATOR_TOKEN", OPERATOR_TOKEN)):
        if token is None or len(token) < _MIN_TOKEN_LENGTH:
            raise RuntimeError(f"{name} must be configured with at least {_MIN_TOKEN_LENGTH} characters")
    if secrets.compare_digest(VIEWER_TOKEN or "", OPERATOR_TOKEN or ""):
        raise RuntimeError("EAGO_VIEWER_TOKEN and EAGO_OPERATOR_TOKEN must be different")


def _role_for_token(token: str | None) -> str | None:
    if AUTH_DISABLED:
        return "operator"
    if not token:
        return None
    if OPERATOR_TOKEN and secrets.compare_digest(token, OPERATOR_TOKEN):
        return "operator"
    if VIEWER_TOKEN and secrets.compare_digest(token, VIEWER_TOKEN):
        return "viewer"
    return None


async def require_viewer(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> str:
    role = _role_for_token(credentials.credentials if credentials else None)
    if role is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="A valid bearer token is required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return role


async def require_operator(role: Annotated[str, Depends(require_viewer)]) -> str:
    if role != "operator":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Operator role required")
    return role


def websocket_role(websocket: WebSocket) -> str | None:
    """Read a token from the WebSocket subprotocol header, never the URL."""
    token = None
    for protocol in websocket.scope.get("subprotocols", []):
        if protocol.startswith("open-eago-auth."):
            token = protocol.removeprefix("open-eago-auth.")
            break
    return _role_for_token(token)
