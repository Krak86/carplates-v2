import logging

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile

from anonymize import UndecodableImage, anonymize
from routes.deps import read_upload, require_key

logger = logging.getLogger("alpr")
router = APIRouter(dependencies=[Depends(require_key)])


# Face blur for a shared photo (the API stores the returned JPEG). Server-side so a client cannot skip it. The face
# count lets the API log/guard; recall is not 100%, the web dialog shows the blurred preview before confirming.
@router.post("/anonymize")
def anonymize_photo(image: UploadFile = File(...)) -> Response:
    """POST /anonymize: the photo as a JPEG with faces blurred; the count goes back in the `X-Faces-Blurred` header."""
    raw = read_upload(image)
    try:
        jpeg, faces = anonymize(raw)
    except UndecodableImage as exc:
        raise HTTPException(status_code=400, detail="Could not decode image") from exc
    except Exception:
        logger.exception("Face blur failed")
        raise HTTPException(status_code=502, detail="Face blur failed")
    return Response(content=jpeg, media_type="image/jpeg", headers={"X-Faces-Blurred": str(faces)})
