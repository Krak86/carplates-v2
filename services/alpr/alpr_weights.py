"""The fast-alpr plate detector + OCR, built from the files pinned in car_models.lock.json["alpr"].

Shared by app.py (runtime) and fetch_car_models.py (image build, which downloads and sha256-verifies the files first).

The OCR loads from the pinned local paths (`ocr_model_path` / `ocr_config_path`; no hub call). The detector cannot:
fast-alpr 0.4.0 -> open-image-models 0.6.0 `LicensePlateDetector` only takes a registered model name (a local file also needs
`backend` + `class_labels`, which it never forwards), so it resolves that name to the same cached file, which the build verified.
"""

import json
from pathlib import Path

from fast_alpr import ALPR

LOCK = json.loads((Path(__file__).parent / "car_models.lock.json").read_text())["alpr"]
DETECTOR = LOCK["detector"]
OCR = LOCK["ocr"]

DETECTOR_MODEL = DETECTOR["model"]
DETECTOR_PATH = Path.home() / DETECTOR["path"]
OCR_MODEL_PATH = Path.home() / OCR["onnx"]["path"]
OCR_CONFIG_PATH = Path.home() / OCR["config"]["path"]


def make_alpr() -> ALPR:
    """A fast-alpr pipeline using the pinned detector (by name, cached file) and the pinned local OCR files."""
    return ALPR(
        detector_model=DETECTOR_MODEL,
        ocr_model=None,
        ocr_model_path=OCR_MODEL_PATH,
        ocr_config_path=OCR_CONFIG_PATH,
    )
