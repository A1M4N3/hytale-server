# Docker Hub Description

> Copy this to Docker Hub → Repository → Overview

---

## Short Description (100 chars max)

```
Hytale dedicated server with web admin, auto-updates, backups, and Discord notifications
```

---

## Full Description (Markdown)

```markdown
# Hytale Dedicated Server

Feature-rich Docker image for running Hytale dedicated servers.

## Features

- **Web Admin Panel** - Browser-based dashboard on port 9000
- **Auto-Update** - Downloads latest server files on startup
- **Auto-Backup** - Scheduled world backups
- **Discord Webhooks** - Server event notifications
- **Auto-Restart** - Crash recovery with rate limiting
- **Init Scripts** - Custom startup scripts

## Quick Start

```bash
docker run -d \
  --name hytale \
  -p 5520:5520/udp \
  -p 9000:9000 \
  -v hytale-data:/data \
  a1m4n3/hytale-server
```

**First run:** Container creates config and exits. Edit `server.conf`, set `READY=true`, restart.

**Authentication:** Follow the Hytale OAuth link in container logs.

**Web Admin:** Open http://localhost:9000

## Ports

| Port | Protocol | Description |
|------|----------|-------------|
| 5520 | UDP | Game server |
| 9000 | TCP | Web admin |

## Volume

Mount `/data` for persistent storage (config, worlds, backups, logs).

## Links

- [GitHub](https://github.com/a1m4n3/hytale-server)
- [Documentation](https://github.com/a1m4n3/hytale-server#readme)

---

*Not affiliated with Hypixel Studios or Hytale.*
```
