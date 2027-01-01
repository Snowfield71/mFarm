FROM rust:1.94-bookworm AS builder
WORKDIR /build
COPY Cargo.toml Cargo.lock ./
COPY src ./src
COPY migrations ./migrations
RUN cargo build --release --locked --bin moefarm-server

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libssl3 curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /srv/farm
ENV FARM_ENV=production STATIC_DIR=/srv/farm/assets SERVER_HOST=0.0.0.0 SERVER_PORT=3000
COPY --from=builder /build/target/release/moefarm-server ./moefarm-server
COPY assets/textures ./assets/textures
USER 10001:10001
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=4s --start-period=30s --retries=3 \
    CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1
ENTRYPOINT ["/srv/farm/moefarm-server"]
