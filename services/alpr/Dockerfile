# Self-hosted ALPR (own model, no token, no per-lookup billing) — see PLAN.md's
# "Own ALPR model" section. CPU-only ONNX Runtime, sized for the Phase 4 VPS
# (no GPU there — see PLAN.md's VPS sizing table).
FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016

WORKDIR /app

# libgl1/libglib2.0-0: OpenCV (pulled in by open-image-models) needs these at
# import time on a slim base image, even for headless CPU inference.
# `upgrade` also pulls Debian security fixes the pinned base lacks (libzstd1); drop it once the base digest carries them.
RUN apt-get update \
  && apt-get upgrade -y --no-install-recommends \
  && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
  && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
# requirements.txt is hash-pinned (pip-compile --generate-hashes from requirements.in); regenerate, never hand-edit.
RUN pip install --no-cache-dir --require-hashes -r requirements.txt

# models/: YuNet face detector (MIT, ~230 KB) and YOLOX-nano vehicle detector (Apache-2.0, 3.6 MB) are committed rather
# than downloaded, so the build needs no network beyond pip and the weights are pinned to the exact files the eval ran against.
COPY app.py settings.py engines.py alpr_weights.py anonymize.py vehicle.py model_guess.py car_models.lock.json ./
COPY reading ./reading
COPY routes ./routes
COPY tools ./tools
COPY models ./models

# Every downloaded model, one step: the two int8 vision towers for the photo model guess (SigLIP 2 base, CLIP B/32; ~95 + ~89 MB, into
# models/) and fast-alpr's plate detector + OCR (~11 MB, into the ~/.cache of the two packages). All are pinned by URL/revision + sha256 in
# car_models.lock.json and the build fails on a mismatch; the step ends with a load of the service's own ALPR, so the container has no
# runtime network dependency once built. The text towers are never in this image (`pnpm alpr:labels`).
# HOME is the packages' cache root (~/.cache): it must be the same path at build and run time and readable by the
# unprivileged user. Building as root under /root and running with HOME=/tmp (a tmpfs) made the service re-download
# the weights at startup, fail on the internal alpr_net ("Temporary failure in name resolution") and restart-loop.
ENV HOME=/opt/alpr-home
RUN mkdir -p "$HOME" && python -m tools.fetch_car_models && chmod -R a+rX "$HOME"

# Untrusted images are parsed here: run unprivileged (compose also sets read_only + cap_drop). The model weights
# baked in above stay readable (HOME, read-only); /tmp is the only writable place (compose mounts a tmpfs on it).
RUN useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin alpr
USER 10001

EXPOSE 8088
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=3 \
  CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8088/healthz')"
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8088"]
