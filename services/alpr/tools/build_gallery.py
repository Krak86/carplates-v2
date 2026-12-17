"""Gallery + probe for the photo car-model guess (docs/photo-model-guess-plan.md, S3). Dev tool, run in the ALPR image:

    pnpm alpr:gallery embed            # crops -> eval/gallery.npz (embeddings of both towers)
    pnpm alpr:gallery eval             # grouped cross-validation of zero-shot / probe / kNN, prints the gate numbers
    pnpm alpr:gallery train <tower>    # fits on everything -> models/car_probe_<tower>.npz

Sources: `eval/model-truth.json` (plate-labelled vehicles of `eval/images`, crop = the YOLOX vehicle box, grouped by plate) and the
Wikimedia photos listed in `wikimedia-manifest.json` (downloaded to `eval/wikimedia` by `scripts/fetch-wikimedia.mjs`, never shipped; they are
always training data). Crop and embedding go through `model_guess` so the gallery and the runtime preprocessing match.

The probe is a zero-shot-initialised linear head: logits = SCALE * x . (T + D)^T with T the mean text embedding of each model and D a
learned per-class delta (L2-penalised towards 0), so a class without photos keeps its zero-shot score and no class is favoured by
having photos. Only D of classes with samples is stored.
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

import model_guess as mg
from vehicle import detect_vehicles

HERE = Path(__file__).parent.parent
EVAL = HERE / "eval"
GALLERY = EVAL / "gallery.npz"
MANIFEST = HERE / "wikimedia-manifest.json"
TOWERS = list(mg.SPECS)
FOLDS = 5
LAMBDAS = (0.3, 1.0, 3.0, 10.0, 30.0)
STEPS = 150


def crop_of(rgb: np.ndarray, box: tuple[float, float, float, float]) -> np.ndarray:
    """Vehicle crop with the same CROP_PAD context as runtime (model_guess.guess_models), so training matches inference."""
    height, width = rgb.shape[:2]
    x1, y1, x2, y2 = box
    pad_x, pad_y = mg.CROP_PAD * (x2 - x1), mg.CROP_PAD * (y2 - y1)
    cx1, cy1 = int(max(x1 - pad_x, 0)), int(max(y1 - pad_y, 0))
    cx2, cy2 = int(min(x2 + pad_x, width)), int(min(y2 + pad_y, height))
    return np.ascontiguousarray(rgb[cy1:cy2, cx1:cx2])


def load_rgb(path: Path) -> np.ndarray:
    """Image file -> RGB uint8 array."""
    return np.asarray(Image.open(path).convert("RGB"))


def embed_all() -> None:
    """Crop every labelled vehicle (eval photos, then Wikimedia ones), embed with each tower, save eval/gallery.npz.

    `covered` marks eval crops big enough for the runtime to guess at all (see model_guess.pick_vehicles).
    """
    rows: list[dict] = []
    crops: list[np.ndarray] = []
    for t in json.loads((EVAL / "model-truth.json").read_text(encoding="utf-8")):
        rgb = load_rgb(EVAL / "images" / t["file"])
        h, w = rgb.shape[:2]
        b = t["box"]
        box = (b["x"] * w, b["y"] * h, (b["x"] + b["w"]) * w, (b["y"] + b["h"]) * h)
        bw, bh = box[2] - box[0], box[3] - box[1]
        covered = min(bw, bh) >= mg.MIN_SIDE_PX and bw * bh >= mg.MIN_AREA_SHARE * w * h
        rows.append({"key": t["key"], "group": t["plate"], "src": "eval", "covered": covered})
        crops.append(crop_of(rgb, box))
    if MANIFEST.exists():
        for m in json.loads(MANIFEST.read_text(encoding="utf-8"))["items"]:
            path = EVAL / "wikimedia" / m["file"]
            if not path.exists():
                continue
            rgb = load_rgb(path)
            h, w = rgb.shape[:2]
            # Wikimedia photos carry no box: take the largest detected car / truck / bus as the subject.
            vehicles = [v for v in detect_vehicles(np.ascontiguousarray(rgb[:, :, ::-1])) if v.cls in mg.GUESS_KINDS]
            if not vehicles:
                continue
            v = max(vehicles, key=lambda v: (v.box[2] - v.box[0]) * (v.box[3] - v.box[1]))
            if min(v.box[2] - v.box[0], v.box[3] - v.box[1]) < mg.MIN_SIDE_PX:
                continue
            rows.append({"key": m["key"], "group": "wm:" + m["file"], "src": "wm", "covered": True})
            crops.append(crop_of(rgb, v.box))
    out: dict[str, np.ndarray] = {
        "keys": np.array([r["key"] for r in rows]),
        "groups": np.array([r["group"] for r in rows]),
        "src": np.array([r["src"] for r in rows]),
        "covered": np.array([r["covered"] for r in rows]),
    }
    for name in TOWERS:
        out[f"emb_{name}"] = np.stack([mg.embed(c, name) for c in crops]).astype(np.float32)
    np.savez_compressed(GALLERY, **out)
    print(f"{len(rows)} crops ({sum(r['src'] == 'eval' for r in rows)} eval, {sum(r['src'] == 'wm' for r in rows)} wikimedia)")


def load_gallery(name: str) -> dict:
    """The saved gallery: labels / groups / source / covered flags plus the embeddings of one tower under `emb`."""
    g = np.load(GALLERY)
    return {k: g[k] for k in ("keys", "groups", "src", "covered")} | {"emb": g[f"emb_{name}"]}


def text_mean(name: str) -> tuple[list[str], np.ndarray, np.ndarray]:
    """Label keys, all prompt embeddings, and the L2-normalised mean prompt embedding per label (the probe's base T)."""
    labels, text = mg._labels_and_text(name)
    mean = text.mean(axis=1)
    return [l["key"] for l in labels], text, mean / np.linalg.norm(mean, axis=1, keepdims=True)


def fit(x: np.ndarray, y: np.ndarray, base: np.ndarray, lam: float, scale: float = mg.SOFTMAX_SCALE) -> tuple[np.ndarray, np.ndarray]:
    """Adam on the cross-entropy of softmax(scale * x @ (T + D)^T) + lam * |D|^2 / n, D only for classes in y. Returns (classes, D)."""
    classes = np.unique(y)
    n = len(y)
    index = np.searchsorted(classes, y)
    d = np.zeros((len(classes), x.shape[1]), dtype=np.float32)
    fixed = scale * x @ base.T  # (n, labels)
    m, v = np.zeros_like(d), np.zeros_like(d)
    for step in range(1, STEPS + 1):
        logits = fixed.copy()
        logits[:, classes] += scale * x @ d.T
        logits -= logits.max(axis=1, keepdims=True)
        p = np.exp(logits)
        p /= p.sum(axis=1, keepdims=True)
        p[np.arange(n), y] -= 1.0  # y here indexes the label rows
        grad = scale * p[:, classes].T @ x / n + 2.0 * lam * d / n
        m = 0.9 * m + 0.1 * grad
        v = 0.999 * v + 0.001 * grad**2
        d -= 0.02 * (m / (1 - 0.9**step)) / (np.sqrt(v / (1 - 0.999**step)) + 1e-8)
    return classes, d


def logits_of(x: np.ndarray, base: np.ndarray, classes: np.ndarray | None, d: np.ndarray | None, scale: float = mg.SOFTMAX_SCALE) -> np.ndarray:
    """Logits of every label: zero-shot cosine, plus the learned delta where there is one (same maths as model_guess.probe_logits)."""
    out = scale * x @ base.T
    if classes is not None and d is not None:
        out[:, classes] += scale * x @ d.T
    return out


def grouped_folds(groups: np.ndarray, folds: int) -> list[np.ndarray]:
    """Fold id per sample, whole groups together (largest groups first, to the lightest fold)."""
    ids = np.zeros(len(groups), dtype=int)
    load = [0] * folds
    names, counts = np.unique(groups, return_counts=True)
    rng = np.random.default_rng(7)
    order = rng.permutation(len(names))
    order = sorted(order, key=lambda i: -counts[i])
    for i in order:
        f = int(np.argmin(load))
        ids[groups == names[i]] = f
        load[f] += counts[i]
    return ids


def score_rows(logits: np.ndarray, truth: np.ndarray, keys: list[str]) -> dict:
    """Top-1 make, top-1 model and top-3 model accuracy (fractions); a label key is "make/model"."""
    top = np.argsort(-logits, axis=1)[:, :3]
    keys_arr = np.array(keys)
    make = lambda k: str(k).split("/")[0]
    guess_keys = keys_arr[top]
    make1 = np.mean([make(g[0]) == make(t) for g, t in zip(guess_keys, truth)])
    model1 = np.mean([g[0] == t for g, t in zip(guess_keys, truth)])
    model3 = np.mean([t in g for g, t in zip(guess_keys, truth)])
    return {"make1": make1, "model1": model1, "model3": model3}


def pick_lambda(x: np.ndarray, y: np.ndarray, groups: np.ndarray, base: np.ndarray, truth_rows: np.ndarray) -> float:
    """The L2 strength (from LAMBDAS) with the most top-1 hits on a 3-fold grouped split; only `truth_rows` samples are scored."""
    ids = grouped_folds(groups, 3)
    best, best_score = LAMBDAS[0], -1.0
    for lam in LAMBDAS:
        hit = 0
        for f in range(3):
            tr, te = ids != f, ids == f
            te = te & truth_rows
            if not te.any():
                continue
            classes, d = fit(x[tr], y[tr], base, lam)
            top = np.argmax(logits_of(x[te], base, classes, d), axis=1)
            hit += int((top == y[te]).sum())
        if hit > best_score:
            best, best_score = lam, hit
    return best


def evaluate() -> None:
    """Cross-validate zero-shot (max / mean prompt), probe and kNN per tower and print the numbers.

    Folds hold out whole plates (the same car is never in train and test). Wikimedia crops are always training data.
    Then the probe's softmax temperature is calibrated on the out-of-fold logits, with precision per score threshold.
    """
    summary = {}
    for name in TOWERS:
        g = load_gallery(name)
        keys, text, base = text_mean(name)
        index = {k: i for i, k in enumerate(keys)}
        ok = np.array([k in index for k in g["keys"]])
        x, y = g["emb"][ok], np.array([index[k] for k in g["keys"][ok]])
        groups, src, covered = g["groups"][ok], g["src"][ok], g["covered"][ok]
        is_eval = src == "eval"
        folds = grouped_folds(groups[is_eval], FOLDS)
        fold_of = np.full(len(y), -1)
        fold_of[is_eval] = folds
        names = ("zeroshot_max", "zeroshot_mean", "probe", "knn")
        oof = {n: np.zeros((len(y), len(keys)), dtype=np.float32) for n in names}
        chosen = []
        for f in range(FOLDS):
            te = fold_of == f
            tr = ~te
            lam = pick_lambda(x[tr], y[tr], groups[tr], base, is_eval[tr])
            chosen.append(lam)
            classes, d = fit(x[tr], y[tr], base, lam)
            oof["probe"][te] = logits_of(x[te], base, classes, d)
            oof["zeroshot_mean"][te] = logits_of(x[te], base, None, None)
            oof["zeroshot_max"][te] = mg.SOFTMAX_SCALE * np.einsum("nd,lpd->nlp", x[te], text).max(axis=2)
            knn = logits_of(x[te], base, None, None)
            sims = x[te] @ x[tr].T  # (te, tr)
            for c in np.unique(y[tr]):
                knn[:, c] += 100.0 * 0.7 * sims[:, y[tr] == c].max(axis=1)
            oof["knn"][te] = knn
        for subset, mask in (("covered", is_eval & covered), ("all", is_eval)):
            print(f"\n== {name} held-out by plate ({FOLDS} folds, lambda per fold {chosen}), {subset}: {int(mask.sum())} vehicles")
            for n in names:
                s = score_rows(oof[n][mask], np.array(keys)[y[mask]], keys)
                print(f"  {n:14} make top-1 {s['make1'] * 100:5.1f}%  model top-1 {s['model1'] * 100:5.1f}%  model top-3 {s['model3'] * 100:5.1f}%")
                summary[(name, subset, n)] = s
        # calibration of the probe: temperature on the out-of-fold logits
        mask = is_eval & covered
        z = oof["probe"][mask]
        best_t, best_nll = 1.0, 1e9
        for t in (0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.7, 1.0, 1.5, 2.0):
            lz = z * t
            lz = lz - lz.max(axis=1, keepdims=True)
            lp = lz - np.log(np.exp(lz).sum(axis=1, keepdims=True))
            nll = -lp[np.arange(len(lz)), y[mask]].mean()
            if nll < best_nll:
                best_t, best_nll = t, nll
        lz = z * best_t
        lz = lz - lz.max(axis=1, keepdims=True)
        p = np.exp(lz)
        p /= p.sum(axis=1, keepdims=True)
        order = np.argsort(-p, axis=1)
        top1, top2 = p[np.arange(len(p)), order[:, 0]], p[np.arange(len(p)), order[:, 1]]
        make = lambda k: str(k).split("/")[0]
        right = np.array([make(keys[o]) == make(keys[t]) for o, t in zip(order[:, 0], y[mask])])
        print(f"  probe temperature {best_t} (nll {best_nll:.2f}); precision of make top-1 by top-1 score:")
        for thr in (0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6):
            keep = top1 >= thr
            print(f"    score >= {thr:.1f}: keeps {keep.mean() * 100:5.1f}%  make precision {right[keep].mean() * 100 if keep.any() else 0:5.1f}%")
        print(f"  mean top-1 score {top1.mean():.2f}, mean margin {np.mean(top1 - top2):.2f}")


def train(name: str) -> None:
    """Fit the probe on the whole gallery and write models/car_probe_<name>.npz.

    Optional argv: lambda (default 3.0) and temperature (default 1.0, take it from `eval`). Deltas are stored as float16.
    """
    g = load_gallery(name)
    keys, _, base = text_mean(name)
    index = {k: i for i, k in enumerate(keys)}
    ok = np.array([k in index for k in g["keys"]])
    x, y = g["emb"][ok], np.array([index[k] for k in g["keys"][ok]])
    lam = float(sys.argv[3]) if len(sys.argv) > 3 else 3.0
    temperature = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
    classes, d = fit(x, y, base, lam)
    np.savez_compressed(
        mg.MODELS_DIR / f"car_probe_{name}.npz",
        classes=classes.astype(np.int32),
        delta=d.astype(np.float16),
        temperature=np.float32(temperature),
        counts=np.bincount(y, minlength=len(keys))[classes].astype(np.int32),
    )
    print(f"{name}: probe for {len(classes)} classes from {len(y)} crops (lambda {lam}, temperature {temperature})")


if __name__ == "__main__":
    {"embed": embed_all, "eval": evaluate, "train": lambda: train(sys.argv[2])}[sys.argv[1]]()
