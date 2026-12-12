"""Download the pinned photo-model-guess files listed in car_models.lock.json into models/, verifying sha256.

  python fetch_car_models.py          # image build: the two int8 vision towers (models/<name>_vision_int8.onnx)
  python fetch_car_models.py --text   # dev (`pnpm alpr:labels`): also text towers + tokenizers into models/text/

Files already present with the right hash are kept. Never imported by the service. Network is needed only here, at build time.
"""

import hashlib
import json
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).parent
MODELS = HERE / "models"
CHUNK = 1 << 20


def sha256_of(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while block := f.read(CHUNK):
            h.update(block)
    return h.hexdigest()


def fetch(repo: str, revision: str, entry: dict, dest: Path) -> None:
    if dest.exists() and sha256_of(dest) == entry["sha256"]:
        print(f"ok      {dest.name}")
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    url = f"https://huggingface.co/{repo}/resolve/{revision}/{entry['file']}"
    part = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(url, timeout=60) as r, part.open("wb") as out:
        while block := r.read(CHUNK):
            out.write(block)
    got = sha256_of(part)
    if got != entry["sha256"]:
        part.unlink()
        sys.exit(f"sha256 mismatch for {dest.name}: expected {entry['sha256']}, got {got}")
    part.replace(dest)
    print(f"fetched {dest.name}")


def main() -> None:
    lock = json.loads((HERE / "car_models.lock.json").read_text())["models"]
    with_text = "--text" in sys.argv
    for name, m in lock.items():
        fetch(m["repo"], m["revision"], m["vision"], MODELS / f"{name}_vision_int8.onnx")
        if with_text:
            fetch(m["repo"], m["revision"], m["text"], MODELS / "text" / f"{name}_text.onnx")
            fetch(m["repo"], m["revision"], m["tokenizer"], MODELS / "text" / f"{name}_tokenizer.json")


if __name__ == "__main__":
    main()
