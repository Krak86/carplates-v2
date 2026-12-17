---
paths:
  - 'services/alpr/**'
---

# services/alpr (Python FastAPI)

- Layout: `routes/` thin endpoints, `reading/` logic, `tests/`, `tools/`. Full layout: `docs/features-reference.md` "ALPR service layout" - read it before touching the service.
- **No Python on this machine**: don't try to run `python`; for bulk edits use Edit (`replace_all`) or a Node/`tsx` one-off.
- Dependencies pinned (`requirements.in` → `requirements.txt`), never `latest`.
