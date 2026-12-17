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

Layout (root = Python modules loaded by the container + pinned config; only this file is the entry point):
  app.py            wires the app, nothing else (uvicorn target `app:app`)
  settings.py       env + fail-closed key check, runs on import
  engines.py        the loaded plate models, one per process
  alpr_weights.py   builds the plate detector/OCR from car_models.lock.json
  vehicle.py, model_guess.py, anonymize.py   vehicle crop/colour, make/model guess, face blur (no FastAPI)
  reading/          plate / VIN text logic, no FastAPI;  routes/  one router per endpoint
  models/           committed ONNX + label files;  tools/  image-build and gallery helpers (python -m tools.x)
  tests/            pytest (run in the image: `pnpm alpr:test`)
  scripts/          Node dev scripts (accuracy evals, photo fetch); never shipped, see scripts/*.mjs headers
  eval/             gitignored local photos and results
Pins: requirements.in -> requirements.txt (pip-compile, hashes), car_models.lock.json (model sha256).
"""

import logging

import settings  # noqa: F401  # pyright: ignore[reportUnusedImport]  (fail-closed key check: must run before the models load)
from fastapi import FastAPI

from routes import face_blur, health, model, recognize, vin

logging.basicConfig(level=logging.INFO)

# No /docs, /redoc or /openapi.json: they would publish the endpoint list to anyone who can reach the port.
app = FastAPI(title="carplates-alpr", docs_url=None, redoc_url=None, openapi_url=None)

for module in (health, recognize, model, face_blur, vin):
    app.include_router(module.router)
