"""Vehicle around a plate: class and body colour, for the photo vs registry check (PLAN.md "Photo vs registry check").

YOLOX-nano (Apache-2.0, 3.6 MB ONNX, COCO) finds cars / trucks / buses / motorcycles; the one that contains a plate is
that plate's vehicle. The painted body is sampled in a band above the plate (past the bumper). Only the raw median sRGB goes back:
turning it into a registry colour bucket (and every threshold on it) lives in `packages/shared/src/photoVehicle.ts`,
the single place the web and the API share. Kept apart from app.py so it imports without loading the ALPR models.

Best-effort by design: the caller treats any failure here as "no vehicle", never as a failed recognition.
"""

import threading
from pathlib import Path
from typing import Any, NamedTuple

import cv2
import numpy as np

MODEL_PATH = Path(__file__).parent / "models" / "yolox_nano.onnx"
# The nano export is fixed at 416x416 (BGR, 0-255, letterboxed with grey 114), strides 8 / 16 / 32.
INPUT_SIZE = 416
STRIDES = (8, 16, 32)
PAD_VALUE = 114
# COCO ids (0-based) -> the names of `PHOTO_VEHICLE_CLASSES` in packages/shared.
COCO_VEHICLES = {2: "car", 3: "motorcycle", 5: "bus", 7: "truck"}
SCORE_THRESHOLD = 0.35
NMS_THRESHOLD = 0.45

# Body sample: a band above the plate, skipping the bumper / shadow right over it, up the bonnet / boot lid.
# Half width of the band (in plate widths, centred on the plate).
BAND_HALF_WIDTH = 1.5
# Gap above the plate top and band height (both in vehicle heights); the band stops short of the glass.
BAND_GAP = 0.04
BAND_HEIGHT = 0.40
# ...and, for a car only, never taller than this many plate widths: a vehicle box inflated by background (an angled car)
# would otherwise put the band on the ground beside the boot. A bus / truck keeps the full height (its glass is low).
BAND_MAX_PLATE_WIDTHS = 1.0
# Pixels that are not paint: shadow / tyre (L* below), glare (L* above AND almost grey).
MIN_LIGHTNESS = 12.0
GLARE_LIGHTNESS = 96.0
GLARE_MAX_CHROMA = 8.0
# Dark and almost grey = bumper plastic / shadow, dropped while enough other pixels remain (black cars fall back).
DARK_LIGHTNESS = 38.0
DARK_MAX_CHROMA = 14.0
# Fewer usable pixels than this and the colour is not reported.
MIN_PIXELS = 150
# Colour-cast reference: the brightest share of the plate's own pixels is its white background, a neutral lit by the same
# light as the paint. Its offset from grey (CIELAB a / b) is subtracted from the paint. Skipped when that "white" is not
# bright / neutral enough to be trusted (a yellow plate, a dark crop), and the correction is capped.
PLATE_WHITE_SHARE = 0.25
PLATE_MIN_LIGHTNESS = 55.0
PLATE_MAX_CAST = 30.0
CAST_STRENGTH = 1.0
# A cast stronger than this (blue emergency lights, sodium lamps at night) cannot be corrected reliably: no colour reported.
MAX_USABLE_CAST = 16.0

_session: Any = None
_session_lock = threading.Lock()


class Vehicle(NamedTuple):
    """One detected vehicle: pixel box, class name (car / motorcycle / bus / truck) and detection score."""

    box: tuple[float, float, float, float]  # x1, y1, x2, y2 in frame pixels
    cls: str
    score: float


def _get_session() -> Any:
    """The shared YOLOX ONNX session, created on first use (thread-safe, so the model loads once)."""
    global _session
    with _session_lock:
        if _session is None:
            import onnxruntime as ort

            # One thread, no spin-waiting: this tiny model must not fight the plate detector / OCR sessions for cores
            # (each ORT session brings its own spinning pool, which slowed the plate reads by ~150 ms when shared).
            options = ort.SessionOptions()
            options.intra_op_num_threads = 1
            options.inter_op_num_threads = 1
            options.add_session_config_entry("session.intra_op.allow_spinning", "0")
            _session = ort.InferenceSession(str(MODEL_PATH), options, providers=["CPUExecutionProvider"])
        return _session


def _grid() -> tuple[np.ndarray, np.ndarray]:
    """Cell coordinates and stride of every prediction across the three feature maps, to turn raw offsets into pixels."""
    grids, strides = [], []
    for stride in STRIDES:
        cells = INPUT_SIZE // stride
        xs, ys = np.meshgrid(np.arange(cells), np.arange(cells))
        grid = np.stack((xs, ys), axis=2).reshape(-1, 2)
        grids.append(grid)
        strides.append(np.full((grid.shape[0], 1), stride))
    return np.concatenate(grids, axis=0), np.concatenate(strides, axis=0)


_GRID, _STRIDE = _grid()


def _letterbox(frame: np.ndarray) -> tuple[np.ndarray, float]:
    """Fit the frame into the model's square input (aspect kept, grey padding); returns it with the scale used."""
    height, width = frame.shape[:2]
    ratio = min(INPUT_SIZE / height, INPUT_SIZE / width)
    resized = cv2.resize(frame, (max(1, int(width * ratio)), max(1, int(height * ratio))), interpolation=cv2.INTER_LINEAR)
    canvas = np.full((INPUT_SIZE, INPUT_SIZE, 3), PAD_VALUE, dtype=np.uint8)
    canvas[: resized.shape[0], : resized.shape[1]] = resized
    return canvas, ratio


def decode(raw: np.ndarray, ratio: float, frame_size: tuple[int, int]) -> list[Vehicle]:
    """Raw YOLOX output (N, 85) -> vehicles in frame pixels, NMS applied. Pure numpy/cv2, testable without the model."""
    out = raw.astype(np.float32).copy()
    # Box centre = (cell + offset) * stride; size = exp(raw) * stride (YOLOX head encoding).
    out[:, :2] = (out[:, :2] + _GRID) * _STRIDE
    out[:, 2:4] = np.exp(out[:, 2:4]) * _STRIDE
    class_ids = list(COCO_VEHICLES)
    # Score = objectness x class probability, only over the vehicle classes we care about.
    scores = out[:, 4:5] * out[:, [5 + c for c in class_ids]]
    best = scores.argmax(axis=1)
    best_score = scores[np.arange(len(best)), best]
    keep = best_score >= SCORE_THRESHOLD
    if not keep.any():
        return []
    out, best, best_score = out[keep], best[keep], best_score[keep]
    height, width = frame_size
    # Centre/size -> corners, undo the letterbox scale, clamp to the frame.
    x1 = np.clip((out[:, 0] - out[:, 2] / 2) / ratio, 0, width)
    y1 = np.clip((out[:, 1] - out[:, 3] / 2) / ratio, 0, height)
    x2 = np.clip((out[:, 0] + out[:, 2] / 2) / ratio, 0, width)
    y2 = np.clip((out[:, 1] + out[:, 3] / 2) / ratio, 0, height)
    # NMS wants (x, y, w, h); it drops overlapping duplicates of the same vehicle.
    boxes = [[float(a), float(b), float(c - a), float(d - b)] for a, b, c, d in zip(x1, y1, x2, y2)]
    picked = cv2.dnn.NMSBoxes(boxes, best_score.astype(float).tolist(), SCORE_THRESHOLD, NMS_THRESHOLD)
    return [
        Vehicle((float(x1[i]), float(y1[i]), float(x2[i]), float(y2[i])), COCO_VEHICLES[class_ids[best[i]]], float(best_score[i]))
        for i in np.array(picked).reshape(-1)
    ]


def detect_vehicles(frame: np.ndarray) -> list[Vehicle]:
    """Cars, trucks, buses and motorcycles in a BGR frame."""
    canvas, ratio = _letterbox(frame)
    blob = canvas.transpose(2, 0, 1)[None].astype(np.float32)
    session = _get_session()
    raw = session.run(None, {session.get_inputs()[0].name: blob})[0][0]
    return decode(raw, ratio, frame.shape[:2])


def vehicle_for_plate(plate: tuple[float, float, float, float], vehicles: list[Vehicle]) -> Vehicle | None:
    """The smallest vehicle whose box contains the plate's centre (a car in front of a bigger truck wins)."""
    cx, cy = (plate[0] + plate[2]) / 2, (plate[1] + plate[3]) / 2
    holding = [v for v in vehicles if v.box[0] <= cx <= v.box[2] and v.box[1] <= cy <= v.box[3]]
    return min(holding, key=lambda v: (v.box[2] - v.box[0]) * (v.box[3] - v.box[1]), default=None)


def plate_cast(frame: np.ndarray, plate: tuple[float, float, float, float]) -> tuple[float, float]:
    """CIELAB (a, b) offset from grey of the plate's bright background, (0, 0) when it cannot be trusted."""
    height, width = frame.shape[:2]
    x1, y1 = int(max(plate[0], 0)), int(max(plate[1], 0))
    x2, y2 = int(min(plate[2], width)), int(min(plate[3], height))
    if x2 - x1 < 4 or y2 - y1 < 4:
        return 0.0, 0.0
    lab = cv2.cvtColor(frame[y1:y2, x1:x2], cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
    lightness = lab[:, 0] * 100.0 / 255.0
    cut = np.quantile(lightness, 1.0 - PLATE_WHITE_SHARE)
    if cut < PLATE_MIN_LIGHTNESS:
        return 0.0, 0.0
    white = lab[lightness >= cut]
    a, b = float(np.median(white[:, 1]) - 128.0), float(np.median(white[:, 2]) - 128.0)
    if np.hypot(a, b) > PLATE_MAX_CAST:
        return 0.0, 0.0
    return a, b


def body_rgb(
    frame: np.ndarray,
    vehicle: tuple[float, float, float, float],
    plate: tuple[float, float, float, float],
    cls: str = "car",
) -> tuple[tuple[int, int, int], float] | None:
    """Median sRGB of the paint just above the plate and the share of that band that was usable paint, else None."""
    height, width = frame.shape[:2]
    plate_w = plate[2] - plate[0]
    cx = (plate[0] + plate[2]) / 2
    x1 = int(max(vehicle[0], cx - BAND_HALF_WIDTH * plate_w, 0))
    x2 = int(min(vehicle[2], cx + BAND_HALF_WIDTH * plate_w, width))
    vehicle_h = vehicle[3] - vehicle[1]
    y2 = int(min(plate[1] - BAND_GAP * vehicle_h, height))
    band_h = BAND_HEIGHT * vehicle_h
    if cls == "car":
        band_h = min(band_h, BAND_MAX_PLATE_WIDTHS * plate_w)
    y1 = int(max(vehicle[1], y2 - band_h, 0))
    if x2 - x1 < 4 or y2 - y1 < 4:
        return None
    band = frame[y1:y2, x1:x2]
    # Work in CIELAB (OpenCV 8-bit: L 0-255, a/b offset by 128) so lightness and colourfulness can be filtered apart.
    lab = cv2.cvtColor(band, cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
    lightness = lab[:, 0] * 100.0 / 255.0
    chroma = np.hypot(lab[:, 1] - 128.0, lab[:, 2] - 128.0)
    # Drop shadow and glare first; then also drop dark-grey bumper plastic if enough paint pixels remain.
    usable = (lightness >= MIN_LIGHTNESS) & ~((lightness >= GLARE_LIGHTNESS) & (chroma <= GLARE_MAX_CHROMA))
    paint = usable & ~((lightness < DARK_LIGHTNESS) & (chroma <= DARK_MAX_CHROMA))
    if paint.sum() >= MIN_PIXELS:
        usable = paint
    pixels = band.reshape(-1, 3)[usable]
    if len(pixels) < MIN_PIXELS:
        return None
    b, g, r = np.median(pixels, axis=0)
    cast_a, cast_b = plate_cast(frame, plate)
    if np.hypot(cast_a, cast_b) > MAX_USABLE_CAST:
        return None
    if cast_a or cast_b:
        # Subtract the lighting cast measured on the plate's white from the paint colour, then back to RGB.
        lab = cv2.cvtColor(np.array([[[b, g, r]]], dtype=np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
        lab[0, 0, 1] = np.clip(lab[0, 0, 1] - CAST_STRENGTH * cast_a, 0, 255)
        lab[0, 0, 2] = np.clip(lab[0, 0, 2] - CAST_STRENGTH * cast_b, 0, 255)
        b, g, r = cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2BGR)[0, 0]
    return (int(round(r)), int(round(g)), int(round(b))), float(usable.mean())


def describe_vehicle(
    frame: np.ndarray, plate: tuple[float, float, float, float], vehicles: list[Vehicle]
) -> dict[str, Any] | None:
    """The `vehicle` object of a /recognize result (box as 0-1 fractions), or None when no vehicle holds the plate."""
    found = vehicle_for_plate(plate, vehicles)
    if found is None:
        return None
    height, width = frame.shape[:2]
    x1, y1, x2, y2 = found.box
    described: dict[str, Any] = {
        "box": {"x": x1 / width, "y": y1 / height, "w": (x2 - x1) / width, "h": (y2 - y1) / height},
        "cls": found.cls,
        "clsScore": round(found.score, 3),
    }
    # A motorcycle has no body above its plate (wheel / ground / rider), so its sample is not paint: no colour.
    if found.cls != "motorcycle" and (paint := body_rgb(frame, found.box, plate, found.cls)) is not None:
        described["rgb"] = list(paint[0])
        described["colorScore"] = round(paint[1], 3)
    return described
