"""Self-hosted ALPR service — FastAPI wrapper around fast-alpr (ONNX, CPU-only).

Own-model replacement for the Plate Recognizer cloud API (see
apps/api/src/recognize/cloud-recognize.service.ts): free per call, no token,
no monthly budget. Detector: yolo-v9-t-384-license-plate-end2end (open-image-
models). OCR: cct-xs-v2-global-model (fast-plate-ocr). Both MIT-licensed,
ONNX Runtime CPU inference — see PLAN.md's "Own ALPR model" section for the
license research behind this choice.

Response shape mirrors PlateReaderResponse in recognize.types.ts exactly, so
recognize.mapper.ts (normalizePlate/repairOcrPlate/dedup/sort) needs no
changes to consume either backend.

Layout: this file only wires the app. `settings` (env, fail-closed key check), `engines` (loaded models),
`reading/` (detection + OCR logic, no FastAPI), `routes/` (one router per endpoint).
"""

import logging

import settings  # noqa: F401  (fail-closed key check: must run before the models load)
from fastapi import FastAPI

from routes import face_blur, health, model, recognize, vin

logging.basicConfig(level=logging.INFO)

# No /docs, /redoc or /openapi.json: they would publish the endpoint list to anyone who can reach the port.
app = FastAPI(title="carplates-alpr", docs_url=None, redoc_url=None, openapi_url=None)

for module in (health, recognize, model, face_blur, vin):
    app.include_router(module.router)
