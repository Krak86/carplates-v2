---
paths:
  - 'services/asr/**'
---

# Speech service (`services/asr`, Rust)

- **No Rust on the dev machine**: build and test through Docker (`pnpm asr:build` runs `cargo test`). Lock file:
  `docker run --rm -v <services/asr>:/app -w /app rust:<tag from the Dockerfile> cargo generate-lockfile`.
- `vendor/tinyasr` is upstream `dkaraush/tinyasr` at commit `c2e03f26442ab2e4b9e14c3919a85eede2f86d84` (`src/`,
  `Cargo.toml`, `LICENSE`). **Never hand-edit.** Read only `lib.rs` and `file.rs`.
- Exact crate versions (`=x.y.z`), committed `Cargo.lock`, `--locked` builds. Base images by dated or full tag.
- Model files are pinned by Hugging Face revision + sha256 in the Dockerfile.
- **Never log or store audio or recognised text.**
