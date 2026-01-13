# Hytale Dedicated Server

[![Docker Pulls](https://img.shields.io/docker/pulls/a1m4n3/hytale-server)](https://hub.docker.com/r/a1m4n3/hytale-server)
[![Docker Image Size](https://img.shields.io/docker/image-size/a1m4n3/hytale-server/latest)](https://hub.docker.com/r/a1m4n3/hytale-server)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Dockerized Hytale dedicated server with web admin panel, auto-authentication, auto-updates, backups, and Discord notifications.

> **Note**: This project is a work in progress and actively being improved. Contributions and feedback welcome!

---

## Quick Start

### 1. Run the container

```bash
docker run -d \
  --name hytale \
  -p 5520:5520/udp \
  -p 9000:9000 \
  -v hytale-data:/data \
  a1m4n3/hytale-server
```

### 2. Configure

The container creates a config file and exits on first run.

```bash
# View the config
docker logs hytale

# The config is at /data/server.conf in the volume
# Edit it and set READY=true, then restart:
docker restart hytale
```

### 3. Authenticate

The server automatically starts OAuth device code flow. Follow the link in the logs:

```bash
docker logs -f hytale
# Visit the URL and enter the code shown
# Tokens are saved and auto-refresh for 30 days
```

### 4. Play

- **Game Server:** `your-ip:5520` (UDP)
- **Web Admin:** http://localhost:9000

---

## Features

| Feature | Description |
|---------|-------------|
| **Web Admin** | Browser-based dashboard for server management |
| **Auto-Auth** | Automatic OAuth device code flow with 30-day token persistence |
| **Auto-Update** | Downloads latest server files on startup |
| **Auto-Backup** | Scheduled world backups with configurable frequency |
| **Discord Webhooks** | Notifications for server events |
| **Auto-Restart** | Crash recovery with rate limiting |
| **Init Scripts** | Run custom scripts before server starts |

---

## Installation

### Docker Run

```bash
docker run -d \
  --name hytale \
  -p 5520:5520/udp \
  -p 9000:9000 \
  -v /path/to/data:/data \
  --restart unless-stopped \
  a1m4n3/hytale-server
```

### Docker Compose

```yaml
services:
  hytale:
    image: a1m4n3/hytale-server:latest
    container_name: hytale-server
    restart: unless-stopped
    ports:
      - "5520:5520/udp"
      - "9000:9000"
    volumes:
      - ./data:/data
```

```bash
docker-compose up -d
```

### TrueNAS Scale

1. **Apps > Discover Apps > Custom App**
2. **Image:** `a1m4n3/hytale-server`
3. **Ports:**
   - `5520` → `5520` UDP
   - `9000` → `9000` TCP
4. **Storage:** Host path `/mnt/pool/hytale` → `/data`
5. **Security:** Run as User/Group `1000`

### Unraid

Use Community Apps or manually configure:
- **Repository:** `a1m4n3/hytale-server`
- **Network:** Bridge
- **Ports:** `5520/udp`, `9000/tcp`
- **Path:** `/mnt/user/appdata/hytale` → `/data`

---

## Configuration

All settings are in `/data/server.conf`:

```bash
# Set to 'true' when done configuring
READY=false

# Server
JAVA_OPTS="-Xms4G -Xmx8G"
SERVER_PORT=5520
AUTO_UPDATE=true
AOT_CACHE=true
ALLOW_OP=true

# Backups
ENABLE_BACKUP=true
BACKUP_FREQUENCY=30

# Discord (optional)
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
DISCORD_SERVER_NAME="My Server"

# Auto-restart
AUTO_RESTART=true
RESTART_DELAY=10
MAX_RESTARTS=5
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `WEB_ADMIN_PORT` | `9000` | Web admin panel port |

---

## Ports

| Port | Protocol | Description |
|------|----------|-------------|
| `5520` | UDP | Game server (QUIC) |
| `9000` | TCP | Web admin panel |

**Important:** Hytale uses UDP, not TCP. Make sure your firewall allows UDP traffic.

```bash
# Linux firewall
sudo ufw allow 5520/udp
sudo ufw allow 9000/tcp
```

---

## Volume Structure

```
/data/
├── server.conf          # Your configuration
├── universe/            # World saves (back this up!)
├── backups/             # Automatic backups
├── server-files/        # HytaleServer.jar, Assets.zip
├── config/              # permissions.json, whitelist.json
├── mods/                # Custom mods
├── logs/                # Server logs
├── cache/               # AOT cache
└── scripts/             # Init scripts (*.sh)
```

---

## Web Admin Panel

Access at `http://your-server:9000`

### Dashboard
- Server status (online/offline)
- CPU, memory, disk usage
- Quick actions (restart, stop, backup)
- Recent logs

### Configuration
- Edit all server.conf settings
- Save and apply changes

### Logs
- Real-time log viewer
- Auto-scroll

---

## Discord Webhooks

Get notified when your server starts, stops, or crashes.

1. **Discord:** Server Settings > Integrations > Webhooks > New Webhook
2. **Copy URL**
3. **Add to config:**
   ```bash
   DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
   DISCORD_SERVER_NAME="My Hytale Server"
   ```

### Events
- Server Starting
- Server Online (with web admin URL)
- Server Stopping
- Server Crashed
- Restart Limit Reached

---

## Init Scripts

Run custom scripts before the server starts.

1. Create scripts in `/data/scripts/`
2. Name with numbers for order: `01-setup.sh`, `02-mods.sh`
3. Scripts run alphabetically

```bash
#!/bin/bash
# /data/scripts/01-example.sh
echo "Running custom init script..."
```

---

## Memory Guidelines

| Players | Recommended |
|---------|-------------|
| 1-20 | `-Xms2G -Xmx4G` |
| 20-50 | `-Xms4G -Xmx8G` |
| 50-100 | `-Xms8G -Xmx16G` |

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Container exits immediately | Set `READY=true` in server.conf |
| "HytaleServer.jar not found" | Complete OAuth authentication |
| Players can't connect | Open UDP port 5520 in firewall |
| Web admin not accessible | Open TCP port 9000 |
| Permission denied | Run `chown -R 1000:1000 /path/to/data` |
| Server keeps crashing | Check logs, reduce memory |

### View Logs

```bash
# Container logs
docker logs -f hytale

# Server logs
cat data/logs/*.log

# Web admin logs
cat data/logs/web-admin.log
```

---

## Building from Source

For development or customization:

```bash
git clone https://github.com/a1m4n3/hytale-server.git
cd hytale-server

# Download hytale-downloader from https://downloader.hytale.com
unzip hytale-downloader.zip
mv hytale-downloader-linux-amd64 hytale-downloader
chmod +x hytale-downloader

# Build and run
docker-compose up --build
```

---

## License

MIT License - See [LICENSE](LICENSE)

---

## Disclaimer

This project is not affiliated with, endorsed by, or sponsored by Hypixel Studios or Hytale. Hytale is a trademark of Hypixel Studios.

---

## Links

- [Docker Hub](https://hub.docker.com/r/a1m4n3/hytale-server)
- [GitHub](https://github.com/a1m4n3/hytale-server)
- [Hytale](https://hytale.com)
