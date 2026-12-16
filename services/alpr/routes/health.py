from fastapi import APIRouter

router = APIRouter()


@router.get("/healthz")
def healthz() -> dict[str, str]:
    """Liveness probe for the container healthcheck (no auth, no inference)."""
    return {"status": "ok"}
