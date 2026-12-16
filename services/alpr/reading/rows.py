"""Three-row moped plates, read with the general text OCR on rotated crops."""

import re
from typing import Any

import cv2
import numpy as np

from engines import text_ocr
from reading.text import compact

# Three-row moped plates (AB / 1918 / AB) photographed at a steep angle: the plate OCR reads one
# line, so they come out as garbage (or blank) however the crop is padded. The general text
# OCR (RapidOCR, same one as the VIN route) finds each row on its own, and survives a wide range
# of tilts, so for near-square / tall boxes read it on a few rotations of the crop and accept a
# read only if it has the moped layout (2 letters, 4 digits, 2 letters), rows joined top to
# bottom. A confident row read beats the plate OCR's; otherwise it only fills in for a weak one.
ROWS_MAX_ASPECT = 1.6  # box width / height below this is a candidate for three rows (a moped plate is ~1.3)
ROWS_ANGLES = [0, -70, 70, -50, 50, -85, 85, -30, 30]  # level first: most plates need no rotation
ROWS_TILTED_ASPECT = 1.0  # a box taller than wide may hold a steeply rotated plate: only then try the other angles
ROWS_TARGET_SIDE = 400  # px: the crop is scaled to this long side (a cost cap: a 800 px false box cost 8 s at 3x)
ROWS_MAX_SCALE = 4
ROWS_PAD = 0.1
ROWS_GOOD_ENOUGH = 0.9
ROWS_ACCEPT_BELOW = 0.9  # a normal full-length read at least this confident is kept
MOPED_PLATE = re.compile(r"^[A-Z]{2}\d{4}[A-Z]{2}$")


def rotated(crop: np.ndarray, angle: int) -> np.ndarray:
    """Rotate the crop by `angle` degrees onto a white square canvas (10% larger than the long side so no corner is cut)."""
    height, width = crop.shape[:2]
    side = int(max(height, width) * 1.1)
    matrix = cv2.getRotationMatrix2D((width / 2, height / 2), angle, 1.0)
    matrix[0, 2] += (side - width) / 2
    matrix[1, 2] += (side - height) / 2
    return cv2.warpAffine(crop, matrix, (side, side), borderValue=(255, 255, 255))


def read_rows(tile: np.ndarray, box: Any) -> tuple[str, float] | None:
    """Read a three-row moped plate with the general text OCR, trying several rotations. None unless it matches MOPED_PLATE."""
    height, width = tile.shape[:2]
    bw, bh = box.x2 - box.x1, box.y2 - box.y1
    if bh <= 0 or bw / bh >= ROWS_MAX_ASPECT:
        return None
    crop = tile[
        max(0, int(box.y1 - bh * ROWS_PAD)) : min(height, int(box.y2 + bh * ROWS_PAD)),
        max(0, int(box.x1 - bw * ROWS_PAD)) : min(width, int(box.x2 + bw * ROWS_PAD)),
    ]
    if crop.size == 0:
        return None
    scale = min(ROWS_MAX_SCALE, ROWS_TARGET_SIDE / max(crop.shape[:2]))
    crop = cv2.resize(crop, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC if scale > 1 else cv2.INTER_AREA)
    best: tuple[str, float] | None = None
    for angle in ROWS_ANGLES if bw / bh < ROWS_TILTED_ASPECT else ROWS_ANGLES[:1]:
        lines, _ = text_ocr(rotated(crop, angle))
        if not lines:
            continue
        # The "UA" flag strip is read as a row of its own.
        lines = [line for line in lines if compact(line[1]) != "UA"]
        lines = sorted(lines, key=lambda line: sum(point[1] for point in line[0]))
        text = "".join(compact(line[1]) for line in lines)
        if not MOPED_PLATE.match(text):
            continue
        score = min(float(line[2]) for line in lines)
        if best is None or score > best[1]:
            best = (text, score)
        if score >= ROWS_GOOD_ENOUGH:
            break
    return best
