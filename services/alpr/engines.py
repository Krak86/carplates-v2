"""The loaded models, one instance per process. Import `settings` first: the key check must run before the models load."""

from rapidocr_onnxruntime import RapidOCR

import settings  # noqa: F401  (fail-closed startup check, see settings.py)
from alpr_weights import make_alpr

# Plate detector + OCR from the files pinned (sha256) in car_models.lock.json, fetched at image build (alpr_weights.py).
alpr = make_alpr()

# General text OCR (PP-OCR models bundled in the wheel, ONNX CPU) for VIN labels / windshield
# stickers — fast-alpr's plate OCR can't emit a 17-char line. VIN extraction and validation
# live in the API (packages/shared extractVins); this only returns the text lines.
text_ocr = RapidOCR()
