import logging
import os
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from model_guess import DEFAULT_MODEL, SPECS as MODEL_SPECS, guess_models
from routes.deps import decode_frame, read_upload, require_key

logger = logging.getLogger("alpr")
router = APIRouter(dependencies=[Depends(require_key)])


# Car make/model guess for a photo without a readable plate (docs/photo-model-guess-plan.md). Best-effort: an inference
# failure gives an empty list, never an error. `ALPR_MODEL_GUESS=0` turns it off; `ALPR_MODEL_GUESS_MODEL` picks the tower
# (the `model` query parameter overrides it, for the eval only: the API never sends it).
@router.post("/recognize/model")
def recognize_model(image: UploadFile = File(...), model: str | None = None) -> dict[str, list[dict[str, Any]]]:
    """POST /recognize/model: make/model guesses per large vehicle in the photo (see model_guess.guess_models)."""
    frame = decode_frame(read_upload(image))
    if os.environ.get("ALPR_MODEL_GUESS") == "0":
        return {"results": []}
    requested = model or os.environ.get("ALPR_MODEL_GUESS_MODEL", DEFAULT_MODEL)
    # Take the name from our own table, never the request string (it ends up in a model file path).
    name = next((k for k in ("auto", *MODEL_SPECS) if k == requested), None)
    if name is None:
        raise HTTPException(status_code=400, detail="Unknown model")
    try:
        return {"results": guess_models(frame, name)}
    except Exception:
        logger.exception("Model guess failed")
        return {"results": []}
