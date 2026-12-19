---
paths:
  - 'services/alpr/**'
---

# services/alpr (Python FastAPI)

- New pip dependency or model family ⇒ invoke the `new-technology` skill (vendor agent skills / MCP check; Python-only MCP servers are rejected, no Python on the dev machine).
- Layout: `routes/` thin endpoints, `reading/` logic, `tests/`, `tools/`. Full layout: `docs/features-reference.md` "ALPR service layout" - read it before touching the service.
- **No Python on this machine**: don't try to run `python`; for bulk edits use Edit (`replace_all`) or a Node/`tsx` one-off.
- Dependencies pinned (`requirements.in` → `requirements.txt`), never `latest`.
