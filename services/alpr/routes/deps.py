"""Shared request plumbing: auth, capped upload read, image decode."""

import hmac
import io

import numpy as np
from fastapi import Header, HTTPException, UploadFile
from PIL import Image, ImageOps

from settings import API_KEY, MAX_UPLOAD_BYTES


def require_key(x_alpr_key: str = Header(default="")) -> None:
    """Dependency: 401 unless the `X-ALPR-Key` header equals API_KEY (constant-time compare)."""
    if API_KEY and not hmac.compare_digest(x_alpr_key, API_KEY):
        raise HTTPException(status_code=401, detail="Unauthorized")


def read_upload(image: UploadFile) -> bytes:
    """Upload bytes; 413 if over MAX_UPLOAD_BYTES (reads one byte past the cap, never the whole oversized body), 400 if empty."""
    raw = image.file.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image too large")
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded image is empty")
    return raw


def decode_frame(raw: bytes) -> np.ndarray:
    """Upload bytes -> upright BGR frame (EXIF rotation applied); 400 if it is not a decodable image."""
    try:
        # Phones store portrait shots sideways + an EXIF rotation flag; without
        # applying it the detector sees plates rotated 90°.
        pil_image = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Could not decode image") from exc
    # fast-alpr (via OpenCV-based open-image-models) expects BGR, PIL gives RGB.
    return np.ascontiguousarray(np.array(pil_image)[:, :, ::-1])
