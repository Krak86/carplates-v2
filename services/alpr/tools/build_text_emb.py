"""One-off (dev machine, `pnpm alpr:labels`): embed the prompt text of models/car_labels.json with each model's text tower.

Writes models/car_text_emb_<name>.npy, float16, shape (labels, prompts, dim), rows L2-normalised, same order as car_labels.json.
Prompt 0 = English, prompt 1 = Cyrillic (siglip2 only: CLIP's text side is English-only, so it has 1 prompt).
Needs the text towers (`python -m tools.fetch_car_models --text`) and the `tokenizers` package, neither is in the runtime image.
"""

import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

MODELS = Path(__file__).parent.parent / "models"
BATCH = 32
# name -> (prompt languages, sequence length, lowercase first, pooled output, pad token)
SPECS = {
    "siglip2": (("en", "ua"), 64, True, "pooler_output", "<pad>"),
    "clip": (("en",), 77, False, "text_embeds", "<|endoftext|>"),
}


def embed(name: str, labels: list[dict]) -> np.ndarray:
    """Text embeddings of every label's prompts for one tower, shape (labels, prompts, dim), L2-normalised, float16."""
    langs, length, lower, out_name, pad_token = SPECS[name]
    tok = Tokenizer.from_file(str(MODELS / "text" / f"{name}_tokenizer.json"))
    tok.enable_padding(length=length, pad_token=pad_token, pad_id=tok.token_to_id(pad_token))
    tok.enable_truncation(max_length=length)
    so = ort.SessionOptions()
    so.intra_op_num_threads = 4
    sess = ort.InferenceSession(str(MODELS / "text" / f"{name}_text.onnx"), so, providers=["CPUExecutionProvider"])
    per_lang = []
    for lang in langs:
        texts = [(l["prompts"][lang].lower() if lower else l["prompts"][lang]) for l in labels]
        rows = []
        for i in range(0, len(texts), BATCH):
            ids = np.array([e.ids for e in tok.encode_batch(texts[i : i + BATCH])], dtype=np.int64)
            rows.append(sess.run([out_name], {"input_ids": ids})[0])
        e = np.concatenate(rows).astype(np.float32)
        per_lang.append(e / np.linalg.norm(e, axis=1, keepdims=True))
    return np.stack(per_lang, axis=1).astype(np.float16)


def main() -> None:
    """Rebuild `car_text_emb_<name>.npy` for every tower from car_labels.json."""
    labels = json.loads((MODELS / "car_labels.json").read_text())["labels"]
    for name in SPECS:
        emb = embed(name, labels)
        path = MODELS / f"car_text_emb_{name}.npy"
        np.save(path, emb)
        print(f"{path.name}: {emb.shape} {path.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
