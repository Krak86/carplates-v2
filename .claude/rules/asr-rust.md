---
paths:
  - 'services/asr/**'
---

# Speech service (`services/asr`, Rust)

- **No Rust on the dev machine**: build and test through Docker (`pnpm asr:build` runs `cargo test`). Lock file:
  `docker run --rm -v <services/asr>:/app -w /app rust:<tag from the Dockerfile> cargo generate-lockfile`.
- `vendor/tinyasr` is upstream `dkaraush/tinyasr` at commit `c2e03f26442ab2e4b9e14c3919a85eede2f86d84` (`src/`,
  `Cargo.toml`, `LICENSE`; `pnpm ai:check` reads the commit from this line). **Never hand-edit.** Read only `lib.rs` and `file.rs`.
- Exact crate versions (`=x.y.z`), committed `Cargo.lock`, `--locked` builds. Base images by dated or full tag **and digest**
  (`docker buildx imagetools inspect <image:tag>`); runs as user 10001, healthcheck in the Dockerfile.
- Model files are pinned by Hugging Face revision + sha256 in the Dockerfile.
- **Never log or store audio or recognised text.** A panic hook prints the place only, never the message.
- Limits (`src/main.rs`, `src/wav.rs`): strict 16 kHz mono 16-bit WAV header, 30 s (413), body just above 1 MiB (413),
  two jobs at once, then 2 s wait and 503 `busy`; silence = empty text. Errors are `{ "error" }`.
- `pnpm asr:test` (after `asr:build`) checks these rules and one synthetic clip per language (`test/*.wav`).
