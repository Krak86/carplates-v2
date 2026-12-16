"""Download every pinned model file listed in car_models.lock.json, verifying sha256. The image build runs this once (Dockerfile).

  python -m tools.fetch_car_models          # image build: the two int8 vision towers (models/<name>_vision_int8.onnx) + the fast-alpr
                                      #   plate detector / OCR weights (under $HOME/.cache), then a smoke load of the service's ALPR
  python -m tools.fetch_car_models --text   # dev (`pnpm alpr:labels`): also text towers + tokenizers into models/text/ (no fast-alpr step)

Files already present with the right hash are kept; a mismatch fails the run (and so the build). Never imported by the service.
Network is needed only here, at build time. YuNet and YOLOX-nano are committed in models/ and not handled here.
"""

import hashlib
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).parent.parent
MODELS = ROOT / "models"
CHUNK = 1 << 20


def sha256_of(path: Path) -> str:
    """Hex sha256 of a file, read in CHUNK-sized blocks so big models never sit in memory whole."""
    h = hashlib.sha256()
    with path.open("rb") as f:
        while block := f.read(CHUNK):
            h.update(block)
    return h.hexdigest()


def download(url: str, sha256: str, dest: Path) -> None:
    """Fetch `url` to `dest` unless it is already there with the right hash; exits on a mismatch.

    Writes to a `.part` file and renames only after the hash checks out, so a failed run never leaves a bad model in place.
    """
    if dest.exists() and sha256_of(dest) == sha256:
        print(f"ok      {dest.name}")
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(url, timeout=60) as r, part.open("wb") as out:
        while block := r.read(CHUNK):
            out.write(block)
    got = sha256_of(part)
    if got != sha256:
        part.unlink()
        sys.exit(f"sha256 mismatch for {dest.name}: expected {sha256}, got {got}")
    part.replace(dest)
    print(f"fetched {dest.name}")


def fetch(repo: str, revision: str, entry: dict, dest: Path) -> None:
    """Download one lock-file entry from a Hugging Face repo at its pinned revision."""
    download(f"https://huggingface.co/{repo}/resolve/{revision}/{entry['file']}", entry["sha256"], dest)


def fetch_towers(with_text: bool) -> None:
    """Fetch every vision tower from the lock file; with `with_text` also the text tower and tokenizer (dev only)."""
    lock = json.loads((ROOT / "car_models.lock.json").read_text())["models"]
    for name, m in lock.items():
        fetch(m["repo"], m["revision"], m["vision"], MODELS / f"{name}_vision_int8.onnx")
        if with_text:
            fetch(m["repo"], m["revision"], m["text"], MODELS / "text" / f"{name}_text.onnx")
            fetch(m["repo"], m["revision"], m["tokenizer"], MODELS / "text" / f"{name}_tokenizer.json")


def fetch_alpr() -> None:
    """fast-alpr's detector + OCR: the pinned files are fetched from the lock's URLs, then checked against what the packages expect."""
    # Imported here so `--text` (dev, no fast-alpr needed) never loads them.
    from fast_plate_ocr.inference import hub as ocr_hub
    from open_image_models.detection.core import hub as det_hub

    import alpr_weights as w

    det_spec = det_hub.DETECTION_MODELS[w.DETECTOR_MODEL]
    ocr_onnx_url, ocr_config_url = ocr_hub.AVAILABLE_ONNX_MODELS[w.OCR["model"]]
    # The packages must still look where the lock says: a pip bump that moves a URL or the cache layout would otherwise make the
    # service re-download unverified weights at runtime. Fail now and update the lock (and re-pin the hashes) on purpose.
    expected = [
        (w.DETECTOR["url"], det_spec.url, w.DETECTOR_PATH, det_hub.MODEL_CACHE_DIR / w.DETECTOR_MODEL / det_spec.url.split("/")[-1]),
        (w.OCR["onnx"]["url"], ocr_onnx_url, w.OCR_MODEL_PATH, ocr_hub.MODEL_CACHE_DIR / w.OCR["model"] / ocr_onnx_url.split("/")[-1]),
        (w.OCR["config"]["url"], ocr_config_url, w.OCR_CONFIG_PATH, ocr_hub.MODEL_CACHE_DIR / w.OCR["model"] / ocr_config_url.split("/")[-1]),
    ]
    for lock_url, pkg_url, lock_path, pkg_path in expected:
        if lock_url != pkg_url or lock_path != pkg_path:
            sys.exit(f"car_models.lock.json[alpr] is out of step with {w.DETECTOR['package']} / {w.OCR['package']} for {lock_path.name}: "
                     f"lock {lock_url} -> {lock_path}, package {pkg_url} -> {pkg_path}")

    download(w.DETECTOR["url"], w.DETECTOR["sha256"], w.DETECTOR_PATH)
    download(w.OCR["onnx"]["url"], w.OCR["onnx"]["sha256"], w.OCR_MODEL_PATH)
    download(w.OCR["config"]["url"], w.OCR["config"]["sha256"], w.OCR_CONFIG_PATH)

    # Same construction as the service: proves the pinned files load, and that nothing else is fetched (the detector finds its
    # cached file by name). The hash is re-checked after, in case a package silently replaced the file.
    w.make_alpr()
    for path, sha in [(w.DETECTOR_PATH, w.DETECTOR["sha256"]), (w.OCR_MODEL_PATH, w.OCR["onnx"]["sha256"]), (w.OCR_CONFIG_PATH, w.OCR["config"]["sha256"])]:
        if sha256_of(path) != sha:
            sys.exit(f"{path.name} changed while loading ALPR")
    print("ALPR smoke load ok")


def main() -> None:
    """Entry point: towers always; the fast-alpr weights only for the image build (no `--text`)."""
    with_text = "--text" in sys.argv
    fetch_towers(with_text)
    if not with_text:
        fetch_alpr()


if __name__ == "__main__":
    main()
