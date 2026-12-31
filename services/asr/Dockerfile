# syntax=docker/dockerfile:1

# Model files, pinned by Hugging Face revision and sha256 (the build fails on a mismatch).
FROM debian:trixie-20261218-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979 AS models
ARG HF=https://huggingface.co/TelegramMessenger/TinyASR/resolve/0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239/models
ADD --chmod=644 --checksum=sha256:5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53 ${HF}/en-ru-uk.tzf.gz /models/
ADD --chmod=644 --checksum=sha256:4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13 ${HF}/silero_vad.onnx.gz /models/
RUN gunzip /models/*.gz

FROM rust:1.101.0-slim-trixie@sha256:80ef3a39857119e38e07dec5b547e64e0834a0454a94786fd3b4addf82d18f97 AS build
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY vendor ./vendor
COPY src ./src
RUN cargo test --release --locked && cargo build --release --locked

FROM debian:trixie-20261218-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979
COPY --from=models /models /models
COPY --from=build /app/target/release/carsua-asr /usr/local/bin/
# Apache-2.0 asks for the licence to travel with the binary and the weights.
COPY vendor/tinyasr/LICENSE /usr/share/doc/tinyasr/LICENSE
ENV ASR_MODEL_DIR=/models
USER 10001:10001
EXPOSE 8089
HEALTHCHECK --interval=10s --timeout=5s --retries=10 CMD ["carsua-asr", "healthcheck"]
CMD ["carsua-asr"]
