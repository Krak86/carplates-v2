---
paths:
  - 'services/alpr/**'
  - 'services/asr/**'
  - 'packages/ai/**'
  - 'apps/api/src/{chat,semantic-search,speech,recognize,mcp}/**'
  - 'apps/web/public/models/**'
  - 'apps/web/src/lib/{local-translate,hero-depth.worker,plate-detector.worker,face-detector.worker,speech}*'
  - 'apps/web/src/components/{chat,voice,hero-fx}/**'
  - 'apps/web/src/routes/ai/**'
  - 'scripts/src/{*translate*,wiki-paint*,wiki-candidates*}'
  - 'infra/docker-compose*.yml'
---

# AI models: the `/ai` page stays in sync

`apps/web/src/routes/ai/models.ts` is the public list of every AI / neural model and AI service, and the features that use it.
Update it **in the same change** when you:

- add, swap, upgrade or remove a model or an AI service (including browser AI APIs);
- add or remove a feature that uses one, or point an existing feature at another model;
- change where a model runs, its licence, or what leaves the device (check `/privacy` and About sources too).

Each change also needs the `ai.*` strings in ua / ru / en. A new model gets `pins` (the repo id, file name or model id as
the repo writes it). `models.test.ts` catches unlisted and stale pins in the places it scans; a model pinned somewhere new
needs a new source in that test. It cannot catch a feature change: that is on this rule.

## Pins

- A Hugging Face model is always loaded at a `revision`, and never through `pipeline()` (`docs/features-reference.md`
  "AI and models page": offline loads break).
- `pnpm ai:check` must see every pin: a new place needs a reader in `scripts/src/ai-check-pins.ts`, a new committed `.onnx`
  a source in `ai-check-upstream.ts`. It reports only; a bump is its own change with its own check (e5: re-embed if the files changed).
