"""Car make/model guess for a photo without a readable plate (docs/photo-model-guess-plan.md, S2: zero-shot).

Each large car / truck / bus found by YOLOX (`vehicle.detect_vehicles`) is cropped, embedded by a vision tower (SigLIP 2 base or
CLIP B/32, int8 ONNX, fetched at image build) and compared by cosine against the committed text embeddings of every catalog model
with UA registrations (`models/car_labels.json`, `car_text_emb_<name>.npy`). Kept apart from app.py so it imports without the plate
models. Best-effort by design: the caller treats any failure as "no guess".

Without a probe, scores are a softmax over the cosines (`SOFTMAX_SCALE`). With `models/car_probe_<name>.npz` (`build_gallery.py`, S3) the
logits are SCALE * x . (T + D)^T: T = mean text embedding of a model, D = learned delta of the classes that had photos (zero-shot
for every other class), and the softmax temperature is the one calibrated on held-out photos.
"""

import json
import threading
import time
from pathlib import Path
from typing import Any, NamedTuple

import numpy as np
from PIL import Image

from vehicle import Vehicle, detect_vehicles

MODELS_DIR = Path(__file__).parent / "models"
# "auto" runs every tower on a crop and keeps the guess with the higher top-1 score: the SigLIP 2 probe knows the common UA
# models, zero-shot CLIP is confidently right on many cars the probe never saw (local trial on 15 stock photos).
DEFAULT_MODEL = "auto"
AUTO_TOWERS = ("siglip2", "clip")
# name -> (vision file, output name, resize, mean, std). Preprocessing is the HF preprocessor config of each model.
SPECS: dict[str, dict[str, Any]] = {
    "siglip2": {
        "file": "siglip2_vision_int8.onnx",
        "output": "pooler_output",
        # 224x224 straight resize (no crop), bilinear, mean/std 0.5
        "resize": "stretch",
        "resample": Image.BILINEAR,
        "mean": (0.5, 0.5, 0.5),
        "std": (0.5, 0.5, 0.5),
    },
    "clip": {
        "file": "clip_vision_int8.onnx",
        "output": "image_embeds",
        # shortest edge 224 (bicubic), centre crop 224
        "resize": "short-edge",
        "resample": Image.BICUBIC,
        "mean": (0.48145466, 0.4578275, 0.40821073),
        "std": (0.26862954, 0.26130258, 0.27577711),
    },
}
INPUT_SIZE = 224
# How many vehicles get a guess, and the smallest one worth guessing (share of the frame's area, and shorter side in pixels).
MAX_VEHICLES = 3
MIN_AREA_SHARE = 0.02
MIN_SIDE_PX = 96
# A little context around the YOLOX box (share of its side) so a tight box does not cut mirrors / bumpers.
CROP_PAD = 0.04
GUESS_COUNT = 3
# Cosines of one crop are all within ~0.1 of each other, so the softmax needs a large scale (SigLIP's learned scale is ~100+).
SOFTMAX_SCALE = 100.0
GUESS_KINDS = ("car", "truck", "bus")

_lock = threading.Lock()
_sessions: dict[str, Any] = {}
_text: dict[str, np.ndarray] = {}
_labels: list[dict[str, Any]] | None = None
_probes: dict[str, "Probe | None"] = {}


class Guess(NamedTuple):
    """One candidate: the catalog model key (e.g. "toyota/camry") and its softmax probability."""

    key: str
    score: float


class Probe(NamedTuple):
    """Trained linear head of one tower: zero-shot base + learned deltas for the classes that had photos."""

    base: np.ndarray  # (labels, dim) L2-normalised mean text embedding
    classes: np.ndarray  # label rows that have a delta
    delta: np.ndarray  # (classes, dim)
    temperature: float


def _probe(name: str) -> "Probe | None":
    """The trained probe of a tower, or None (zero-shot only) when `car_probe_<name>.npz` is not shipped."""
    with _lock:
        if name not in _probes:
            path = MODELS_DIR / f"car_probe_{name}.npz"
            if not path.exists():
                _probes[name] = None
            else:
                data = np.load(path)
                text = np.load(MODELS_DIR / f"car_text_emb_{name}.npy").astype(np.float32).mean(axis=1)
                _probes[name] = Probe(
                    text / np.linalg.norm(text, axis=1, keepdims=True),
                    data["classes"],
                    data["delta"].astype(np.float32),
                    float(data["temperature"]),
                )
        return _probes[name]


def _session(name: str) -> Any:
    """The ONNX vision session of a tower, created on first use and cached."""
    with _lock:
        if name not in _sessions:
            import onnxruntime as ort

            # One thread, no spin-waiting, like the YOLOX session: it must not fight the plate models for cores.
            options = ort.SessionOptions()
            options.intra_op_num_threads = 1
            options.inter_op_num_threads = 1
            options.add_session_config_entry("session.intra_op.allow_spinning", "0")
            _sessions[name] = ort.InferenceSession(
                str(MODELS_DIR / SPECS[name]["file"]), options, providers=["CPUExecutionProvider"]
            )
        return _sessions[name]


def _labels_and_text(name: str) -> tuple[list[dict[str, Any]], np.ndarray]:
    """The catalog labels and the tower's text embeddings (labels, prompts, dim), both loaded once and cached."""
    global _labels
    with _lock:
        if _labels is None:
            _labels = json.loads((MODELS_DIR / "car_labels.json").read_text(encoding="utf-8"))["labels"]
        if name not in _text:
            _text[name] = np.load(MODELS_DIR / f"car_text_emb_{name}.npy").astype(np.float32)  # (labels, prompts, dim)
        return _labels, _text[name]


def preprocess(rgb: np.ndarray, name: str) -> np.ndarray:
    """RGB uint8 crop -> (1, 3, 224, 224) float32 for the named tower."""
    spec = SPECS[name]
    image = Image.fromarray(rgb)
    if spec["resize"] == "stretch":
        image = image.resize((INPUT_SIZE, INPUT_SIZE), spec["resample"])
    else:
        width, height = image.size
        scale = INPUT_SIZE / min(width, height)
        image = image.resize((max(INPUT_SIZE, round(width * scale)), max(INPUT_SIZE, round(height * scale))), spec["resample"])
        left, top = (image.width - INPUT_SIZE) // 2, (image.height - INPUT_SIZE) // 2
        image = image.crop((left, top, left + INPUT_SIZE, top + INPUT_SIZE))
    arr = np.asarray(image, dtype=np.float32) / 255.0
    arr = (arr - np.array(spec["mean"], dtype=np.float32)) / np.array(spec["std"], dtype=np.float32)
    return arr.transpose(2, 0, 1)[None].astype(np.float32)


def embed(rgb: np.ndarray, name: str) -> np.ndarray:
    """L2-normalised image embedding of one crop."""
    session = _session(name)
    out = session.run([SPECS[name]["output"]], {session.get_inputs()[0].name: preprocess(rgb, name)})[0][0]
    out = out.astype(np.float32)
    return out / np.linalg.norm(out)


def probe_logits(embedding: np.ndarray, probe: Probe) -> np.ndarray:
    """Calibrated logits of every label: zero-shot cosine plus the learned delta of the classes that have one."""
    logits = SOFTMAX_SCALE * (probe.base @ embedding)
    logits[probe.classes] += SOFTMAX_SCALE * (probe.delta @ embedding)
    return logits * probe.temperature


def rank(
    embedding: np.ndarray,
    text: np.ndarray,
    labels: list[dict[str, Any]],
    count: int = GUESS_COUNT,
    probe: "Probe | None" = None,
) -> list[Guess]:
    """Top `count` labels, score = softmax over all labels. Zero-shot: cosine of the best prompt; with a probe: its logits."""
    if probe is None:
        cos = (text @ embedding).max(axis=1)
        logits = SOFTMAX_SCALE * (cos - cos.max())
    else:
        cos = logits = probe_logits(embedding, probe)
        logits = logits - logits.max()
    probs = np.exp(logits)
    probs /= probs.sum()
    top = np.argsort(-cos)[:count]
    return [Guess(labels[i]["key"], float(probs[i])) for i in top]


def pick_vehicles(vehicles: list[Vehicle], frame_size: tuple[int, int]) -> list[Vehicle]:
    """Up to MAX_VEHICLES largest car / truck / bus boxes that are big enough to tell a model apart."""
    height, width = frame_size
    big = []
    for v in vehicles:
        w, h = v.box[2] - v.box[0], v.box[3] - v.box[1]
        if v.cls in GUESS_KINDS and min(w, h) >= MIN_SIDE_PX and w * h >= MIN_AREA_SHARE * width * height:
            big.append(v)
    return sorted(big, key=lambda v: -(v.box[2] - v.box[0]) * (v.box[3] - v.box[1]))[:MAX_VEHICLES]


def _guess_crop(crop: np.ndarray, name: str) -> tuple[list[Guess], str]:
    """Guesses for one crop and the tower that produced them; "auto" runs every tower and keeps the most confident top-1."""
    towers = AUTO_TOWERS if name == "auto" else (name,)
    best: tuple[list[Guess], str] | None = None
    for tower in towers:
        labels, text = _labels_and_text(tower)
        guesses = rank(embed(crop, tower), text, labels, probe=_probe(tower))
        if best is None or guesses[0].score > best[0][0].score:
            best = (guesses, tower)
    assert best is not None
    return best


def guess_models(frame: np.ndarray, name: str = DEFAULT_MODEL) -> list[dict[str, Any]]:
    """`[{box (0-1 fractions), kind, guesses [{key, score}], model, ms}]` for a BGR frame, largest vehicle first."""
    height, width = frame.shape[:2]
    results = []
    for v in pick_vehicles(detect_vehicles(frame), (height, width)):
        x1, y1, x2, y2 = v.box
        pad_x, pad_y = CROP_PAD * (x2 - x1), CROP_PAD * (y2 - y1)
        cx1, cy1 = int(max(x1 - pad_x, 0)), int(max(y1 - pad_y, 0))
        cx2, cy2 = int(min(x2 + pad_x, width)), int(min(y2 + pad_y, height))
        crop = np.ascontiguousarray(frame[cy1:cy2, cx1:cx2, ::-1])  # BGR -> RGB
        started = time.perf_counter()
        guesses, tower = _guess_crop(crop, name)
        results.append(
            {
                "box": {"x": x1 / width, "y": y1 / height, "w": (x2 - x1) / width, "h": (y2 - y1) / height},
                "kind": v.cls,
                "guesses": [{"key": g.key, "score": round(g.score, 4)} for g in guesses],
                "model": tower,
                "ms": round((time.perf_counter() - started) * 1000),
            }
        )
    return results
