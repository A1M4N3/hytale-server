# =============================================================================
# Stage 1: Build Next.js Admin Panel
# =============================================================================
FROM node:20-alpine AS web-builder

WORKDIR /app

# Copy package files first for layer caching
COPY web-admin/package.json web-admin/package-lock.json* ./

# Install dependencies
RUN npm install

# Copy source code
COPY web-admin/ ./

# Build production app with standalone output
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# =============================================================================
# Stage 2: Final Image
# =============================================================================
FROM eclipse-temurin:25-jre

LABEL maintainer="aima"
LABEL description="Hytale Dedicated Server with auto-updater, backups, Discord webhooks, and web admin panel"

# Install dependencies (adding nodejs for Next.js runtime)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    unzip \
    ca-certificates \
    jq \
    procps \
    && rm -rf /var/lib/apt/lists/*

# Install Node.js 20 LTS
RUN curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y nodejs \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN groupadd -r hytale && useradd -r -g hytale hytale

WORKDIR /server

# Copy hytale-downloader (extract from hytale-downloader.zip first)
COPY hytale-downloader /usr/local/bin/hytale-downloader
RUN chmod +x /usr/local/bin/hytale-downloader

# Copy config template
COPY server.conf.template /server.conf.template

# Copy Next.js standalone build from builder stage
COPY --from=web-builder /app/.next/standalone /web-admin
COPY --from=web-builder /app/.next/static /web-admin/.next/static
COPY --from=web-builder /app/public /web-admin/public

# Create data directory
RUN mkdir -p /data && chown -R hytale:hytale /data /server /web-admin

# Single volume mount point
VOLUME ["/data"]

# Expose ports: UDP for game server, TCP for web admin
EXPOSE 5520/udp
EXPOSE 9000/tcp

# Entrypoint
COPY --chown=hytale:hytale entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

USER hytale

# Ensure graceful shutdown signal
STOPSIGNAL SIGTERM

# Health check for container orchestrators (k8s, TrueNAS, etc.)
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -sf http://localhost:9000/api/status || exit 1

ENTRYPOINT ["/entrypoint.sh"]
