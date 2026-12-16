import logging
from typing import Any

import numpy as np
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from reading.predict import predict_tiled
from routes.deps import decode_frame, read_upload, require_key

logger = logging.getLogger("alpr")
router = APIRouter(dependencies=[Depends(require_key)])


# Plain `def` (not `async def`) on purpose: the inference is CPU-bound, so FastAPI runs the handler in its
# threadpool and a slow photo no longer queues every other upload behind it on the event loop.
@router.post("/recognize")
def recognize(image: UploadFile = File(...)) -> dict[str, list[dict[str, Any]]]:
    """POST /recognize: photo in, `{results: [{plate, score, box, vehicle?}]}` out (see predict_frame)."""
    frame = decode_frame(read_upload(image))
    try:
        results = predict_tiled(np.ascontiguousarray(frame))
    except Exception:
        logger.exception("ALPR inference failed")
        raise HTTPException(status_code=502, detail="ALPR inference failed")
    return {"results": results}
