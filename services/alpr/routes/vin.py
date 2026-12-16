import logging
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from reading.vin import read_vin_lines
from routes.deps import decode_frame, read_upload, require_key

logger = logging.getLogger("alpr")
router = APIRouter(dependencies=[Depends(require_key)])


@router.post("/recognize/vin")
def recognize_vin(image: UploadFile = File(...)) -> dict[str, list[dict[str, Any]]]:
    """POST /recognize/vin: every text line in the photo as `{lines: [{text, score, box}]}`; the API extracts the VIN."""
    frame = decode_frame(read_upload(image))
    try:
        lines = read_vin_lines(frame)
    except Exception:
        logger.exception("VIN OCR failed")
        raise HTTPException(status_code=502, detail="VIN OCR failed")
    return {"lines": lines}
