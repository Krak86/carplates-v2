"""Whole-frame plate prediction: detect per tile, read each box, merge duplicates, attach vehicles and alternatives."""

import logging
import os
from types import SimpleNamespace
from typing import Any

import cv2
import numpy as np

from engines import alpr
from reading.plate import PLATE_LENGTH, alternatives, read_plate, read_stacked
from reading.rows import ROWS_ACCEPT_BELOW, read_rows
from reading.text import compact
from reading.tiles import DUPLICATE_OVERLAP, MIN_TILED_SIDE, frame_tiles, overlap, touches_inner_edge
from vehicle import describe_vehicle, detect_vehicles

logger = logging.getLogger("alpr")

UPSCALE_TARGET_SIDE = 1600  # a ~50px plate in a 540px frame is only found from ~3x (2x: nothing)
UPSCALE_MAX = 3  # a tiny thumbnail gains nothing past this


def predict_tiled(frame: np.ndarray) -> list[dict[str, Any]]:
    """Plates in a frame; a small frame that reads nothing is retried once, upscaled."""
    results = predict_frame(frame)
    longest = max(frame.shape[:2])
    if results or longest >= MIN_TILED_SIDE:
        return results
    # Nothing found in a small frame (a screenshot of a video, a thumbnail): the detector saw a ~40px
    # plate at its 384px letterbox and missed it. Scale up so the tiles show it at a usable size. Only a
    # retry: on frames that already read, upscaling adds junk reads and can unsettle a tight plate crop.
    # Boxes are fractions of the frame, so the scale doesn't leak into the response.
    scale = min(UPSCALE_MAX, UPSCALE_TARGET_SIDE / longest)
    return predict_frame(cv2.resize(frame, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC))


def _vehicles(frame: np.ndarray) -> list[Any]:
    """Vehicles in the frame for the photo vs registry check. Best-effort: a failure is logged, never fails a read.

    `ALPR_VEHICLE=0` skips it (the API sends the result on only with `PHOTO_VEHICLE_CHECK`, so a deployment with that off can save the work).
    """
    if os.environ.get("ALPR_VEHICLE") == "0":
        return []
    try:
        return detect_vehicles(frame)
    except Exception:
        logger.exception("Vehicle detection failed")
        return []


def predict_frame(frame: np.ndarray) -> list[dict[str, Any]]:
    """Detect and read every plate in one frame (full frame + tiles).

    Steps: detect per tile -> read each box (stacked, else single-row) -> drop duplicates seen by several tiles
    -> per plate, let the moped row reader override a weak read -> attach the vehicle and the alternatives.
    Returns the response `results`: one primary per plate, each followed by its alternatives (same box).
    """
    height, width = frame.shape[:2]
    # (box in full-frame coords, detection confidence, plate, score, every read tried for it)
    found: list[tuple[tuple[float, float, float, float], float, str, float, list[tuple[str, float]]]] = []

    for x0, y0, x1, y1 in frame_tiles(width, height):
        tile = frame[y0:y1, x0:x1]
        for detection in alpr.detector.predict(tile):
            box = detection.bounding_box
            # A box touching an inner tile edge is a plate cut by the seam — the
            # neighbouring tile (or the full frame) sees it whole.
            if touches_inner_edge(box, (x0, y0, x1, y1), width, height):
                continue
            read = read_stacked(tile, box)
            reads = [read] if read is not None else []
            if read is None and (plate_read := read_plate(tile, box)) is not None:
                read, reads = plate_read
            if read is None:
                continue
            full_box = (box.x1 + x0, box.y1 + y0, box.x2 + x0, box.y2 + y0)
            found.append((full_box, float(detection.confidence), read[0], read[1], reads))

    # The same plate is seen by several tiles: keep a full-length read over a
    # truncated one, then the most confident detection.
    found.sort(key=lambda f: (len(compact(f[2])) == PLATE_LENGTH, f[1]), reverse=True)
    kept: list[tuple[tuple[float, float, float, float], float, str, float, list[tuple[str, float]]]] = []
    for candidate in found:
        if all(overlap(candidate[0], k[0]) < DUPLICATE_OVERLAP for k in kept):
            kept.append(candidate)

    def _box(b: tuple[float, float, float, float]) -> dict[str, float]:
        x1, y1 = max(0.0, b[0]), max(0.0, b[1])
        x2, y2 = min(float(width), b[2]), min(float(height), b[3])
        return {"x": x1 / width, "y": y1 / height, "w": (x2 - x1) / width, "h": (y2 - y1) / height}

    vehicles = _vehicles(frame) if kept else []

    results: list[dict[str, Any]] = []
    for box, _, plate, score, _ in kept:
        same_plate = [r for f in found if overlap(f[0], box) >= DUPLICATE_OVERLAP for r in f[4]]
        # The row-wise text OCR is the more accurate reader for a moped layout (the plate OCR
        # misreads one glyph, e.g. AH4018AC -> AH4078AC), so a confident row read wins. It is the
        # slow reader, so it runs once per plate here, not once per tile that saw it.
        rows = read_rows(frame, SimpleNamespace(x1=box[0], y1=box[1], x2=box[2], y2=box[3]))
        if rows is not None:
            same_plate.append(rows)
            weak = len(compact(plate)) != PLATE_LENGTH or score < ROWS_ACCEPT_BELOW
            # Same text from both readers: keep the plate OCR's score so it doesn't drift.
            if compact(plate) != rows[0] and (weak or rows[1] > score):
                plate, score = rows
        # The car around the plate rides on the primary read only; the API keys it by the shared plate box.
        vehicle = describe_vehicle(frame, box, vehicles) if vehicles else None
        results.append({"plate": plate, "score": score, "box": _box(box), **({"vehicle": vehicle} if vehicle else {})})
        # An alternative ranks just below its plate's own read, whatever it scored: the API sorts by
        # score and opens the top one, so an alternative must never take the primary's place.
        results.extend(
            {"plate": alt, "score": min(alt_score, score - 0.001), "box": _box(box)}
            for alt, alt_score in alternatives(compact(plate), score, same_plate)
        )
    return results
