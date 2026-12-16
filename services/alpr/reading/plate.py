"""Single-row plate reading: padded / sharpened crops, UA shape snapping, one-character alternatives, stacked (4 + 4) plates."""

from typing import Any

import cv2
import numpy as np
from fast_plate_ocr.core.process import preprocess_image
from fast_plate_ocr.inference.plate_recognizer import _load_image_from_source

from engines import alpr
from reading.text import compact, confidence

# The detector box can be tight or cut short on angled plates (the OCR then sees
# "BC15" instead of "BC1554ZA"). Read crops at several paddings, as-is and then
# (if still unsure) upscaled 2x + sharpened (small, soft plates — e.g. a motorcycle plate ~110px wide —
# read "AL1930JA" raw but "AI1920JA" sharpened), and keep the best full-length
# read. Tight padding comes first: extra context can *hurt* on small plates.
PLATE_LENGTH = 8
PAD_VARIANTS = [(0.08, 0.15), (0.25, 0.25), (0.45, 0.3)]  # (fraction of box width, of box height)
SHARPEN_PAD_VARIANTS = [(0.0, 0.0), *PAD_VARIANTS]  # tight first: padding can hurt a small, sharpened plate
SHARPEN_SCALE = 2
SHARPEN_KERNEL = np.array([[0, -1, 0], [-1, 5, -1], [0, -1, 0]], dtype=np.float32)
GOOD_ENOUGH = 0.97  # a full-length read at least this confident stops the search


def sharpened(crop: np.ndarray) -> np.ndarray:
    """Crop upscaled SHARPEN_SCALE x (bicubic) and run through an unsharp-style kernel, for small / soft plates."""
    big = cv2.resize(crop, None, fx=SHARPEN_SCALE, fy=SHARPEN_SCALE, interpolation=cv2.INTER_CUBIC)
    return cv2.filter2D(big, -1, SHARPEN_KERNEL)



# The OCR picks the likeliest of 36 characters per slot, so it can emit a letter no UA plate uses
# (BO read as BU at 0.88 vs 0.12) or a letter where a digit belongs. A UA plate has a known shape
# and its letters come from a small set, so re-pick each slot within its class. Same shapes as
# PLATE_SHAPES in packages/shared (plate.ts). Letters = the 12 Cyrillic look-alikes plus the Latin
# ones that really occur in the registry (all 24.2M 8-char plates, 2026-10-26: Y 389k, J 303k, F 240k,
# D 133k, G 80k, Z 62k); L/U/N/S/R/V/Q are 0.5k-10.5k each (L is 0.04% of plates), so a read of one of
# those is a misread. Re-measured on the full table: the earlier 2% sample picked the same set.
PLATE_LETTERS = "ABCEHIKMOPTXYJFDGZ"
PLATE_SHAPES = ["LLDDDDLL", "LLLLDDDD", "DDLLDDDD"]
MIN_SHAPE_FIT = 6  # slots (of 8) that must already fit a shape, else the read is left as it is


def plate_ocr(crop: np.ndarray) -> tuple[str, float] | None:
    """Run the plate OCR on one crop and return (text, weakest-slot confidence), or None for a blank read.

    Works on the raw per-slot probabilities instead of fast-alpr's finished text, so a read of the usual
    8-char length can be snapped to a known UA plate shape (letters only from PLATE_LETTERS).
    """
    model = alpr.ocr.ocr_model
    cfg = model.config
    # Same preprocessing as fast-alpr's DefaultOCR.predict, but keeping the per-slot probabilities.
    color = cv2.COLOR_BGR2RGB if cfg.image_color_mode == "rgb" else cv2.COLOR_BGR2GRAY
    batch = preprocess_image(_load_image_from_source(cv2.cvtColor(crop, color), cfg))
    probs = model.model.run([model.plate_output_name], {"input": batch})[0].reshape(
        cfg.max_plate_slots, len(cfg.alphabet)
    )
    alphabet = cfg.alphabet
    picked = probs.argmax(axis=1)
    text = "".join(alphabet[i] for i in picked).rstrip(cfg.pad_char)
    if not text:
        return None
    scores = [float(probs[slot, i]) for slot, i in enumerate(picked[: len(text)])]
    if len(text) == PLATE_LENGTH:
        letters = [i for i, c in enumerate(alphabet) if c in PLATE_LETTERS]
        digits = [i for i, c in enumerate(alphabet) if c.isdigit()]

        def fit(shape: str) -> int:
            # How many slots of the raw read already match the shape's letter / digit pattern.
            return sum((c.isalpha() if kind == "L" else c.isdigit()) for c, kind in zip(text, shape))

        shape = max(PLATE_SHAPES, key=fit)  # a tie keeps the earlier (more common) shape
        if fit(shape) >= MIN_SHAPE_FIT:
            fixed = ""
            for slot, kind in enumerate(shape):
                allowed = letters if kind == "L" else digits
                best = max(allowed, key=lambda i: probs[slot, i])
                fixed += alphabet[best]
                if best != picked[slot]:
                    # An overridden character's confidence is its share among the allowed ones.
                    scores[slot] = float(probs[slot, best] / probs[slot, allowed].sum())
            text = fixed
    return text, min(scores)


def read_plate(tile: np.ndarray, box: Any) -> tuple[tuple[str, float], list[tuple[str, float]]] | None:
    """The best read of the plate in `box`, plus every read tried (the alternatives come from those)."""
    height, width = tile.shape[:2]
    bw, bh = box.x2 - box.x1, box.y2 - box.y1
    best: tuple[str, float] | None = None
    best_full = False
    reads: list[tuple[str, float]] = []
    # Plain crops first. Sharpened ones only run when no plain read is confident:
    # on a confident plate they could only reorder a multi-row plate's characters.
    for sharpen, pads in ((False, PAD_VARIANTS), (True, SHARPEN_PAD_VARIANTS)):
        for pad_x, pad_y in pads:
            x1, x2 = max(0, int(box.x1 - bw * pad_x)), min(width, int(box.x2 + bw * pad_x))
            y1, y2 = max(0, int(box.y1 - bh * pad_y)), min(height, int(box.y2 + bh * pad_y))
            crop = tile[y1:y2, x1:x2]
            if crop.size == 0:
                continue
            candidate = plate_ocr(sharpened(crop) if sharpen else crop)
            if candidate is None:
                continue
            reads.append(candidate)
            full = len(compact(candidate[0])) == PLATE_LENGTH
            if best is None or (full and not best_full) or (full == best_full and candidate[1] > best[1]):
                best, best_full = candidate, full
            if best_full and best is not None and best[1] >= GOOD_ENOUGH:
                return best, reads
    return (best, reads) if best is not None else None



# The same plate can read two ways when one glyph is ambiguous at this size (3/5 on a blurry
# plate): the readers differ by crop, and the more confident one is not always the right one. Besides
# the best read, return up to MAX_ALTERNATIVES other full-length reads that differ from it by exactly
# one character and are at least ALT_MIN_SCORE sure; they share the plate's box, so the UI can show
# them as one group. A primary at or above ALT_CONFIDENT_SCORE is sure enough that an alternative
# more than ALT_CONFIDENT_GAP behind it is only noise (AH4018AC at 0.987 beside AH4078AC at 0.943);
# a near-tie (BT1572BK 0.986 / BT1372BK 0.985) is real ambiguity and stays.
ALT_MIN_SCORE = 0.55
ALT_CONFIDENT_SCORE = 0.97
ALT_CONFIDENT_GAP = 0.03
MAX_ALTERNATIVES = 2


def alternatives(best: str, best_score: float, reads: list[tuple[str, float]]) -> list[tuple[str, float]]:
    """Other plausible readings of the plate: full-length, one character off `best`, best score per text, top MAX_ALTERNATIVES."""
    confident = best_score >= ALT_CONFIDENT_SCORE
    top: dict[str, float] = {}
    for text, score in reads:
        squashed = compact(text)
        differs = sum(a != b for a, b in zip(squashed, best))
        if len(squashed) == PLATE_LENGTH and differs == 1 and score >= ALT_MIN_SCORE:
            if confident and best_score - score > ALT_CONFIDENT_GAP:
                continue
            top[squashed] = max(score, top.get(squashed, 0.0))
    return sorted(top.items(), key=lambda item: item[1], reverse=True)[:MAX_ALTERNATIVES]


# Stacked car plates (4 letters over 4 digits, e.g. KA EO / 3881) have a near-square
# box, and the whole-plate OCR reads them in an unstable order. Split the box into
# two rows, read each, join top then bottom. Single-row plates are ~4-5x wider than
# tall; a row only counts if it reads exactly 4 characters. (Three-row motorcycle
# plates are not handled here: this OCR returns nothing for a lone short row, so
# they go through the whole-plate read, which keeps their order.)
STACKED_MAX_ASPECT = 2.4  # box width / height below this is a candidate for two rows
STACKED_ROW_OVERLAP = 0.06  # of box height, so a row's glyphs aren't clipped at the split
STACKED_ROW_LENGTH = 4


def read_stacked(tile: np.ndarray, box: Any) -> tuple[str, float] | None:
    """Read a two-row (4 + 4) plate row by row, top then bottom. None if the box is not near-square or a row is not 4 chars."""
    height, width = tile.shape[:2]
    bw, bh = box.x2 - box.x1, box.y2 - box.y1
    if bh <= 0 or bw / bh >= STACKED_MAX_ASPECT:
        return None
    x1, x2 = max(0, int(box.x1 - bw * 0.05)), min(width, int(box.x2 + bw * 0.05))
    mid = (box.y1 + box.y2) / 2
    overlap = bh * STACKED_ROW_OVERLAP
    rows = [(box.y1 - bh * 0.05, mid + overlap), (mid - overlap, box.y2 + bh * 0.05)]
    text, score = '', 1.0
    for top, bottom in rows:
        crop = tile[max(0, int(top)) : min(height, int(bottom)), x1:x2]
        ocr = alpr.ocr.predict(crop) if crop.size else None
        part = compact(ocr.text) if ocr is not None and ocr.text else ''
        if len(part) != STACKED_ROW_LENGTH:
            return None
        text += part
        score = min(score, confidence(ocr.confidence))
    return text, score

