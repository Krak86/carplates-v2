"""Service settings read once at import. Importing this module is the fail-closed startup check.

`app.py` imports it first (before any model loads); `routes/deps.py` reads `API_KEY` / `MAX_UPLOAD_BYTES` from here.
"""

import os

# Shared secret with the API (`ALPR_API_KEY` on both sides; /healthz stays open for the container healthcheck).
# Fail closed: no key means every caller on the internal network could run inference, so refuse to start.
# `ALPR_ALLOW_NO_KEY=1` is the explicit opt-out for the local dev compose file only; production never sets it.
API_KEY = os.environ.get("ALPR_API_KEY", "")
if not API_KEY and os.environ.get("ALPR_ALLOW_NO_KEY") != "1":
    raise SystemExit("ALPR_API_KEY is not set; refusing to start an unauthenticated ALPR service")

# The API already caps recognize uploads (UPLOAD_LIMITS.recognizePhoto.maxBytes in packages/shared/src/uploadLimits.ts); this is the same guard
# one hop later, with headroom. Keep it >= that max: apps/api/src/csp/upload-walls.test.ts reads this line (keep the `N * 1024 * 1024` form).
MAX_UPLOAD_BYTES = 6 * 1024 * 1024
