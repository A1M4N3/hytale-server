#!/bin/bash
# NOTE: Deliberately NOT using 'set -e' - we handle errors explicitly
# to prevent the container from exiting on transient failures

# =============================================================================
# Hytale Dedicated Server - Enhanced Entrypoint
# Features: Auto-update, Backups, Discord Webhooks, Auto-restart, Init Scripts
#           Web Admin Panel
# =============================================================================

DATA_DIR="/data"
WORK_DIR="/server"
CONFIG_FILE="$DATA_DIR/server.conf"
RESTART_COUNT_FILE="/tmp/restart_count"
RESTART_HOUR_FILE="/tmp/restart_hour"
CLEAN_SHUTDOWN=false

# Web Admin & IPC
WEB_ADMIN_DIR="/web-admin"
WEB_ADMIN_PORT="${WEB_ADMIN_PORT:-9000}"
CONTROL_PIPE="/tmp/hytale-control"
SERVER_INPUT_PIPE="/tmp/hytale-server-input"
PID_FILE="/tmp/hytale-server.pid"
START_TIME_FILE="/tmp/hytale-server.starttime"
WEB_ADMIN_PID=""
CONTROL_HANDLER_PID=""
SERVER_INPUT_FD=""

# OAuth Authentication
AUTH_FILE="$DATA_DIR/config/auth.json"
OAUTH_BASE="https://oauth.accounts.hytale.com"
SESSIONS_BASE="https://sessions.hytale.com"
ACCOUNT_DATA_BASE="https://account-data.hytale.com"
CLIENT_ID="hytale-server"

# =============================================================================
# Configuration Setup
# =============================================================================

echo "=========================================="
echo "  Hytale Dedicated Server"
echo "=========================================="
echo ""

# Create directory structure first
mkdir -p "$DATA_DIR/universe"
mkdir -p "$DATA_DIR/backups"
mkdir -p "$DATA_DIR/server-files"
mkdir -p "$DATA_DIR/config"
mkdir -p "$DATA_DIR/mods"
mkdir -p "$DATA_DIR/logs"
mkdir -p "$DATA_DIR/cache"
mkdir -p "$DATA_DIR/scripts"

# Check if config file exists, create from template if not
if [ ! -f "$CONFIG_FILE" ]; then
    echo "[!] No configuration file found."
    echo "[*] Creating default configuration at: $CONFIG_FILE"
    echo ""
    cp /server.conf.template "$CONFIG_FILE"

    echo "=========================================="
    echo "  FIRST-TIME SETUP"
    echo "=========================================="
    echo ""
    echo "A configuration file has been created at:"
    echo "  $CONFIG_FILE"
    echo ""
    echo "Please edit this file to configure your server:"
    echo "  1. Set your desired memory, port, and options"
    echo "  2. Add your Discord webhook URL (optional)"
    echo "  3. Set READY=true at the top of the file"
    echo "  4. Restart the container"
    echo ""
    echo "The container will now exit."
    echo "=========================================="
    exit 0
fi

# Load configuration
echo "[*] Loading configuration from $CONFIG_FILE"
source "$CONFIG_FILE"

# Check if user has marked config as ready
if [ "$READY" != "true" ]; then
    echo ""
    echo "=========================================="
    echo "  CONFIGURATION NOT COMPLETE"
    echo "=========================================="
    echo ""
    echo "Please edit your configuration file:"
    echo "  $CONFIG_FILE"
    echo ""
    echo "When you're done, set READY=true at the top"
    echo "of the file, then restart the container."
    echo ""
    echo "=========================================="
    exit 0
fi

echo "[+] Configuration loaded successfully."
echo ""

# =============================================================================
# Discord Webhook Functions
# =============================================================================

send_discord() {
    local title="$1"
    local description="$2"
    local color="$3"

    if [ -z "$DISCORD_WEBHOOK_URL" ]; then
        return 0
    fi

    local timestamp=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    local payload=$(jq -n \
        --arg title "$title" \
        --arg desc "$description" \
        --argjson color "$color" \
        --arg ts "$timestamp" \
        --arg name "$DISCORD_SERVER_NAME" \
        '{
            embeds: [{
                title: $title,
                description: $desc,
                color: $color,
                timestamp: $ts,
                footer: { text: $name }
            }]
        }')

    curl -s -X POST "$DISCORD_WEBHOOK_URL" \
        -H "Content-Type: application/json" \
        -d "$payload" > /dev/null 2>&1 || true
}

discord_starting() {
    send_discord "🚀 Server Starting" "Hytale server is starting up..." 3447003
}

discord_online() {
    send_discord "✅ Server Online" "Server is ready for connections!\nPort: \`$SERVER_PORT/udp\`\nAdmin: \`http://localhost:$WEB_ADMIN_PORT\`" 5763719
}

discord_stopping() {
    send_discord "🛑 Server Stopping" "Server is shutting down gracefully..." 16776960
}

discord_crashed() {
    local restart_msg=""
    if [ "$AUTO_RESTART" = "true" ]; then
        restart_msg="\nRestarting in $RESTART_DELAY seconds..."
    fi
    send_discord "💥 Server Crashed" "Server exited unexpectedly.$restart_msg" 15548997
}

discord_restart_limit() {
    send_discord "⚠️ Restart Limit Reached" "Server crashed $MAX_RESTARTS times in the last hour.\nManual intervention required." 15105570
}

discord_auth_warning() {
    send_discord "⚠️ Authentication Required" "Server started but is NOT authenticated.\nUse \`/auth login device\` in the console to authenticate.\nPlayers cannot connect until authenticated." 16776960
}

# =============================================================================
# Authentication Status Functions
# =============================================================================

AUTH_STATUS_FILE="/tmp/hytale-auth-status"

check_auth_status() {
    local log_dir="$DATA_DIR/logs"
    local latest_log=""

    if [ -d "$log_dir" ]; then
        latest_log=$(ls -t "$log_dir"/*_server.log 2>/dev/null | head -n1)
    fi

    if [ -n "$latest_log" ] && [ -f "$latest_log" ]; then
        # Check for unauthenticated message
        if grep -q "No server tokens configured" "$latest_log" 2>/dev/null; then
            echo "unauthenticated" > "$AUTH_STATUS_FILE"
            return 1
        fi

        # Check for session token unavailable (client connection failure)
        if grep -q "Server session token not available" "$latest_log" 2>/dev/null; then
            echo "unauthenticated" > "$AUTH_STATUS_FILE"
            return 1
        fi

        # Check for successful auth
        if grep -qi "authentication complete\|successfully authenticated" "$latest_log" 2>/dev/null; then
            echo "authenticated" > "$AUTH_STATUS_FILE"
            return 0
        fi
    fi

    echo "unknown" > "$AUTH_STATUS_FILE"
    return 2
}

print_auth_banner() {
    local status="$1"

    echo ""
    if [ "$status" = "unauthenticated" ]; then
        echo "=========================================="
        echo "  ⚠️  AUTHENTICATION REQUIRED"
        echo "=========================================="
        echo ""
        echo "  Your server is NOT authenticated."
        echo "  Players cannot connect until you authenticate."
        echo ""
        echo "  To authenticate, run this command in the console:"
        echo ""
        echo "    /auth login device"
        echo ""
        echo "  Then follow the URL and enter the code shown."
        echo ""
        echo "  Documentation:"
        echo "    https://support.hytale.com/hc/en-us/articles/32926920987283"
        echo ""
        echo "=========================================="
        echo ""
    elif [ "$status" = "authenticated" ]; then
        echo "[+] Server authentication: OK"
        echo ""
    fi
}

# =============================================================================
# Utility Functions
# =============================================================================

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1"
}

check_restart_limit() {
    local current_hour=$(date +%H)
    local stored_hour=""
    local count=0

    if [ -f "$RESTART_HOUR_FILE" ]; then
        stored_hour=$(cat "$RESTART_HOUR_FILE")
    fi

    if [ -f "$RESTART_COUNT_FILE" ]; then
        count=$(cat "$RESTART_COUNT_FILE")
    fi

    if [ "$current_hour" != "$stored_hour" ]; then
        count=0
        echo "$current_hour" > "$RESTART_HOUR_FILE"
    fi

    count=$((count + 1))
    echo "$count" > "$RESTART_COUNT_FILE"

    if [ "$count" -gt "$MAX_RESTARTS" ]; then
        return 1
    fi
    return 0
}

update_pid_file() {
    echo "$SERVER_PID" > "$PID_FILE"
    date +%s > "$START_TIME_FILE"
}

clear_pid_file() {
    rm -f "$PID_FILE" "$START_TIME_FILE"
}

# =============================================================================
# Web Admin Panel
# =============================================================================

start_web_admin() {
    if [ -d "$WEB_ADMIN_DIR" ] && [ -f "$WEB_ADMIN_DIR/server.js" ]; then
        log "Starting web admin panel on port $WEB_ADMIN_PORT..."

        cd "$WEB_ADMIN_DIR"

        export PORT="$WEB_ADMIN_PORT"
        export HOSTNAME="0.0.0.0"
        export DATA_DIR="$DATA_DIR"
        export NODE_ENV="production"

        node server.js > "$DATA_DIR/logs/web-admin.log" 2>&1 &
        WEB_ADMIN_PID=$!

        log "Web admin panel started (PID: $WEB_ADMIN_PID)"
        log "Access at: http://localhost:$WEB_ADMIN_PORT"

        cd "$WORK_DIR"
    else
        log "Web admin panel not found at $WEB_ADMIN_DIR - skipping"
    fi
}

stop_web_admin() {
    if [ -n "$WEB_ADMIN_PID" ] && kill -0 "$WEB_ADMIN_PID" 2>/dev/null; then
        log "Stopping web admin panel..."
        kill -TERM "$WEB_ADMIN_PID" 2>/dev/null || true
        wait "$WEB_ADMIN_PID" 2>/dev/null || true
        WEB_ADMIN_PID=""
    fi
}

# =============================================================================
# OAuth Token Refresh (Auto-authentication)
# =============================================================================

# Device Code Flow - runs when no stored auth is found
perform_device_auth() {
    log "=========================================="
    log "  AUTHENTICATION REQUIRED"
    log "=========================================="
    log ""
    log "Starting device code authentication..."

    # Step 1: Request device code
    local device_response=$(curl -s -X POST "$OAUTH_BASE/oauth2/device/auth" \
        -H "Content-Type: application/x-www-form-urlencoded" \
        -d "client_id=$CLIENT_ID" \
        -d "scope=openid offline auth:server")

    local device_code=$(echo "$device_response" | jq -r '.device_code // empty')
    local user_code=$(echo "$device_response" | jq -r '.user_code // empty')
    local verification_url=$(echo "$device_response" | jq -r '.verification_uri_complete // empty')
    local base_url=$(echo "$device_response" | jq -r '.verification_uri // empty')
    local expires_in=$(echo "$device_response" | jq -r '.expires_in // 600')
    local interval=$(echo "$device_response" | jq -r '.interval // 5')

    if [ -z "$device_code" ] || [ -z "$user_code" ]; then
        log "ERROR: Failed to start device code flow"
        log "Response: $device_response"
        return 1
    fi

    echo ""
    echo "Please visit the following URL to authenticate:"
    echo "$verification_url"
    echo "Or visit the following URL and enter the code:"
    echo "$base_url"
    echo "Authorization code: $user_code"
    echo ""

    # Also write to a file for the web admin to read
    echo "$user_code" > /tmp/hytale-auth-code
    echo "$verification_url" > /tmp/hytale-auth-url

    # Step 2: Poll for token
    local start_time=$(date +%s)
    local end_time=$((start_time + expires_in))

    log "Waiting for authentication (expires in ${expires_in}s)..."

    while [ $(date +%s) -lt $end_time ]; do
        sleep "$interval"

        local token_response=$(curl -s -X POST "$OAUTH_BASE/oauth2/token" \
            -H "Content-Type: application/x-www-form-urlencoded" \
            -d "client_id=$CLIENT_ID" \
            -d "grant_type=urn:ietf:params:oauth:grant-type:device_code" \
            -d "device_code=$device_code")

        local access_token=$(echo "$token_response" | jq -r '.access_token // empty')
        local refresh_token=$(echo "$token_response" | jq -r '.refresh_token // empty')
        local error=$(echo "$token_response" | jq -r '.error // empty')

        if [ -n "$access_token" ] && [ -n "$refresh_token" ]; then
            log "Authentication successful!"

            # Clean up temp files
            rm -f /tmp/hytale-auth-code /tmp/hytale-auth-url

            # Step 3: Get profile
            log "Getting game profiles..."
            local profiles_response=$(curl -s -X GET "$ACCOUNT_DATA_BASE/my-account/get-profiles" \
                -H "Authorization: Bearer $access_token")

            local profile_uuid=$(echo "$profiles_response" | jq -r '.profiles[0].uuid // empty')
            local profile_username=$(echo "$profiles_response" | jq -r '.profiles[0].username // empty')

            if [ -z "$profile_uuid" ]; then
                log "ERROR: No game profiles found"
                return 1
            fi

            log "Using profile: $profile_username"

            # Save auth for future use
            jq -n \
                --arg rt "$refresh_token" \
                --arg pu "$profile_uuid" \
                --arg pn "$profile_username" \
                --arg lr "$(date -Iseconds)" \
                '{refreshToken: $rt, profileUuid: $pu, profileUsername: $pn, lastRefresh: $lr}' > "$AUTH_FILE"

            # Step 4: Create game session
            log "Creating game session..."
            local session_response=$(curl -s -X POST "$SESSIONS_BASE/game-session/new" \
                -H "Authorization: Bearer $access_token" \
                -H "Content-Type: application/json" \
                -d "{\"uuid\": \"$profile_uuid\"}")

            local session_token=$(echo "$session_response" | jq -r '.sessionToken // empty')
            local identity_token=$(echo "$session_response" | jq -r '.identityToken // empty')

            if [ -z "$session_token" ] || [ -z "$identity_token" ]; then
                log "ERROR: Failed to create game session"
                log "Response: $session_response"
                return 1
            fi

            # Export tokens for the server
            export HYTALE_SERVER_SESSION_TOKEN="$session_token"
            export HYTALE_SERVER_IDENTITY_TOKEN="$identity_token"

            log "=========================================="
            log "  AUTHENTICATION COMPLETE"
            log "=========================================="
            log "Profile: $profile_username"
            log "Tokens saved - will auto-refresh for 30 days"
            log "=========================================="

            return 0
        fi

        if [ "$error" = "expired_token" ] || [ "$error" = "access_denied" ]; then
            log "Authentication failed or expired: $error"
            rm -f /tmp/hytale-auth-code /tmp/hytale-auth-url
            return 1
        fi

        # authorization_pending is expected, continue polling
        if [ "$error" != "authorization_pending" ] && [ "$error" != "slow_down" ]; then
            if [ -n "$error" ]; then
                log "Unexpected error: $error"
            fi
        fi
    done

    log "Authentication timed out"
    rm -f /tmp/hytale-auth-code /tmp/hytale-auth-url
    return 1
}

refresh_oauth_tokens() {
    log "Checking for stored authentication..."

    if [ ! -f "$AUTH_FILE" ]; then
        log "No stored auth found - starting device code authentication"
        perform_device_auth
        return $?
    fi

    local refresh_token=$(jq -r '.refreshToken // empty' "$AUTH_FILE" 2>/dev/null)
    if [ -z "$refresh_token" ]; then
        log "No refresh token found - starting device code authentication"
        perform_device_auth
        return $?
    fi

    log "Found stored refresh token, attempting to refresh..."

    # Step 1: Refresh the access token
    local token_response=$(curl -s -X POST "$OAUTH_BASE/oauth2/token" \
        -H "Content-Type: application/x-www-form-urlencoded" \
        -d "client_id=$CLIENT_ID" \
        -d "grant_type=refresh_token" \
        -d "refresh_token=$refresh_token")

    local access_token=$(echo "$token_response" | jq -r '.access_token // empty')
    local new_refresh_token=$(echo "$token_response" | jq -r '.refresh_token // empty')

    if [ -z "$access_token" ]; then
        log "Failed to refresh access token - token may be expired"
        log "Response: $token_response"
        # Clear invalid auth
        echo '{}' > "$AUTH_FILE"
        return 1
    fi

    log "Access token refreshed successfully"

    # Update stored refresh token (may have been rotated)
    if [ -n "$new_refresh_token" ]; then
        local profile_uuid=$(jq -r '.profileUuid // empty' "$AUTH_FILE")
        local profile_username=$(jq -r '.profileUsername // empty' "$AUTH_FILE")
        jq -n \
            --arg rt "$new_refresh_token" \
            --arg pu "$profile_uuid" \
            --arg pn "$profile_username" \
            --arg lr "$(date -Iseconds)" \
            '{refreshToken: $rt, profileUuid: $pu, profileUsername: $pn, lastRefresh: $lr}' > "$AUTH_FILE"
    fi

    # Step 2: Get profile UUID if not stored
    local profile_uuid=$(jq -r '.profileUuid // empty' "$AUTH_FILE")
    if [ -z "$profile_uuid" ]; then
        log "Getting game profiles..."
        local profiles_response=$(curl -s -X GET "$ACCOUNT_DATA_BASE/my-account/get-profiles" \
            -H "Authorization: Bearer $access_token")

        profile_uuid=$(echo "$profiles_response" | jq -r '.profiles[0].uuid // empty')
        local profile_username=$(echo "$profiles_response" | jq -r '.profiles[0].username // empty')

        if [ -z "$profile_uuid" ]; then
            log "No game profiles found"
            return 1
        fi

        # Update stored auth with profile
        jq --arg pu "$profile_uuid" --arg pn "$profile_username" \
            '. + {profileUuid: $pu, profileUsername: $pn}' "$AUTH_FILE" > "$AUTH_FILE.tmp" \
            && mv "$AUTH_FILE.tmp" "$AUTH_FILE"

        log "Using profile: $profile_username ($profile_uuid)"
    fi

    # Step 3: Create game session
    log "Creating game session..."
    local session_response=$(curl -s -X POST "$SESSIONS_BASE/game-session/new" \
        -H "Authorization: Bearer $access_token" \
        -H "Content-Type: application/json" \
        -d "{\"uuid\": \"$profile_uuid\"}")

    local session_token=$(echo "$session_response" | jq -r '.sessionToken // empty')
    local identity_token=$(echo "$session_response" | jq -r '.identityToken // empty')

    if [ -z "$session_token" ] || [ -z "$identity_token" ]; then
        log "Failed to create game session"
        log "Response: $session_response"
        return 1
    fi

    # Export tokens for the server
    export HYTALE_SERVER_SESSION_TOKEN="$session_token"
    export HYTALE_SERVER_IDENTITY_TOKEN="$identity_token"

    log "=========================================="
    log "  AUTO-AUTHENTICATION SUCCESSFUL"
    log "=========================================="
    log "Profile: $(jq -r '.profileUsername // "unknown"' "$AUTH_FILE")"
    log "Server will start with valid session tokens"
    log "=========================================="

    return 0
}

# =============================================================================
# Control Command Handler (IPC via Named Pipe)
# =============================================================================

setup_control_pipe() {
    rm -f "$CONTROL_PIPE"
    mkfifo "$CONTROL_PIPE" 2>/dev/null || true
    chmod 666 "$CONTROL_PIPE" 2>/dev/null || true
}

setup_server_input() {
    # Create FIFO for server stdin
    rm -f "$SERVER_INPUT_PIPE"
    mkfifo "$SERVER_INPUT_PIPE" 2>/dev/null || true
    chmod 666 "$SERVER_INPUT_PIPE" 2>/dev/null || true

    # Open write end and keep it open (prevents EOF)
    exec 3>"$SERVER_INPUT_PIPE"
    SERVER_INPUT_FD=3
    log "Server input pipe ready at $SERVER_INPUT_PIPE"
}

send_server_command() {
    local cmd="$1"
    if [ -n "$SERVER_INPUT_FD" ] && [ -p "$SERVER_INPUT_PIPE" ]; then
        echo "$cmd" >&3
        log "Sent command to server: $cmd"
        return 0
    else
        log "Server input pipe not available"
        return 1
    fi
}

cleanup_server_input() {
    # Close the file descriptor
    exec 3>&- 2>/dev/null || true
    SERVER_INPUT_FD=""
    rm -f "$SERVER_INPUT_PIPE"
}

handle_control_commands() {
    while true; do
        if [ ! -p "$CONTROL_PIPE" ]; then
            sleep 1
            continue
        fi

        # Read with timeout to prevent blocking forever
        # This also prevents busy-waiting when pipe has no writers
        if read -t 2 -r cmd < "$CONTROL_PIPE" 2>/dev/null; then
            if [ -n "$cmd" ]; then
                log "Control command received: $cmd"
                case "$cmd" in
                    START)
                        log "Start requested via web admin"
                        touch /tmp/hytale-start-requested
                        ;;
                    RESTART)
                        log "Restart requested via web admin"
                        touch /tmp/hytale-restart-requested
                        if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
                            kill -TERM "$SERVER_PID" 2>/dev/null || true
                        fi
                        ;;
                    SHUTDOWN)
                        log "Shutdown requested via web admin"
                        CLEAN_SHUTDOWN=true
                        rm -f /tmp/hytale-restart-requested
                        if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
                            kill -TERM "$SERVER_PID" 2>/dev/null || true
                        fi
                        ;;
                    BACKUP)
                        log "Manual backup triggered via web admin"
                        touch /tmp/trigger-backup
                        ;;
                    SERVERCMD:*)
                        # Forward command to server console via input pipe
                        local server_cmd="${cmd#SERVERCMD:}"
                        send_server_command "$server_cmd"
                        ;;
                    *)
                        log "Unknown control command: $cmd"
                        ;;
                esac
            fi
        fi
        # Small sleep to prevent busy-waiting on pipe EOF
        sleep 0.1
    done
}

start_control_handler() {
    setup_control_pipe
    handle_control_commands &
    CONTROL_HANDLER_PID=$!
    log "Control handler started (PID: $CONTROL_HANDLER_PID)"
}

stop_control_handler() {
    if [ -n "$CONTROL_HANDLER_PID" ] && kill -0 "$CONTROL_HANDLER_PID" 2>/dev/null; then
        kill -TERM "$CONTROL_HANDLER_PID" 2>/dev/null || true
        wait "$CONTROL_HANDLER_PID" 2>/dev/null || true
        CONTROL_HANDLER_PID=""
    fi
    rm -f "$CONTROL_PIPE"
    cleanup_server_input
}

# =============================================================================
# Signal Handlers
# =============================================================================

handle_shutdown() {
    log "Received shutdown signal..."
    CLEAN_SHUTDOWN=true
    discord_stopping

    # Stop control handler first (quick)
    stop_control_handler

    # Stop game server with timeout (most important - save world data)
    if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
        log "Stopping server (graceful shutdown, max 25s timeout)..."
        kill -TERM "$SERVER_PID" 2>/dev/null || true

        # Wait for graceful shutdown with timeout
        # Using 25s to stay under Docker's default 30s stop timeout
        local count=0
        while kill -0 "$SERVER_PID" 2>/dev/null && [ $count -lt 25 ]; do
            sleep 1
            count=$((count + 1))
        done

        # Force kill if still running
        if kill -0 "$SERVER_PID" 2>/dev/null; then
            log "Server didn't stop gracefully, force killing..."
            kill -9 "$SERVER_PID" 2>/dev/null || true
        fi

        wait "$SERVER_PID" 2>/dev/null || true
    fi

    # Stop web admin last (less critical)
    stop_web_admin

    clear_pid_file
    log "Shutdown complete."
    exit 0
}

trap handle_shutdown SIGTERM SIGINT

# =============================================================================
# Run Init Scripts
# =============================================================================

if [ -d "$DATA_DIR/scripts" ] && [ "$(ls -A $DATA_DIR/scripts/*.sh 2>/dev/null)" ]; then
    log "Running init scripts..."
    for script in "$DATA_DIR/scripts"/*.sh; do
        if [ -f "$script" ]; then
            log "  Executing: $(basename $script)"
            bash "$script" || log "  Warning: $(basename $script) exited with error"
        fi
    done
    log "Init scripts complete."
fi

# =============================================================================
# Start Web Admin Panel Early (so it's available during setup)
# =============================================================================

start_web_admin
start_control_handler

# =============================================================================
# Download/Update Server Files
# =============================================================================

# Check if server files already exist
if [ -f "$DATA_DIR/server-files/HytaleServer.jar" ] && [ -f "$DATA_DIR/server-files/Assets.zip" ]; then
    log "Server files already exist - skipping download."
    log "To force update, delete HytaleServer.jar and restart."
elif [ "$AUTO_UPDATE" = "true" ]; then
    log "Checking for server updates..."
    cd "$DATA_DIR/server-files"

    if hytale-downloader; then
        log "Download complete."

        # Only extract the LATEST server zip (most recently modified, excluding Assets.zip)
        latest_zip=$(ls -t *.zip 2>/dev/null | grep -v "Assets.zip" | head -n1)

        if [ -n "$latest_zip" ] && [ -f "$latest_zip" ]; then
            log "Extracting $latest_zip..."
            unzip -o "$latest_zip" -d "$DATA_DIR/server-files/"

            # Move files from Server/ subdirectory if present
            if [ -d "$DATA_DIR/server-files/Server" ]; then
                mv "$DATA_DIR/server-files/Server"/* "$DATA_DIR/server-files/" 2>/dev/null || true
                rmdir "$DATA_DIR/server-files/Server" 2>/dev/null || true
            fi

            log "Extraction complete."

            # Clean up old server zip files (keep only the latest)
            for old_zip in *.zip; do
                if [ -f "$old_zip" ] && [ "$old_zip" != "Assets.zip" ] && [ "$old_zip" != "$latest_zip" ]; then
                    log "Removing old version: $old_zip"
                    rm -f "$old_zip"
                fi
            done
        fi

        log "Server files are up to date."
    else
        log "Download failed or authentication required."

        if [ ! -f "$DATA_DIR/server-files/HytaleServer.jar" ]; then
            echo ""
            echo "=========================================="
            echo "  AUTHENTICATION REQUIRED"
            echo "=========================================="
            echo "Complete the device authentication above,"
            echo "then restart the container."
            echo ""
            echo "Web Admin available at: http://localhost:$WEB_ADMIN_PORT"
            echo "=========================================="
            # Keep container running for web admin access
            log "Waiting for server files... (Web admin is running)"
            while [ ! -f "$DATA_DIR/server-files/HytaleServer.jar" ]; do
                sleep 10
            done
            log "Server files found! Continuing..."
        fi
    fi

    cd "$WORK_DIR"
fi

# Verify required files
if [ ! -f "$DATA_DIR/server-files/HytaleServer.jar" ]; then
    log "WARNING: HytaleServer.jar not found!"
    log "Set AUTO_UPDATE=true in server.conf and complete device auth."
    log "Web Admin available at: http://localhost:$WEB_ADMIN_PORT"
    log "Waiting for server files..."
    while [ ! -f "$DATA_DIR/server-files/HytaleServer.jar" ]; do
        sleep 10
    done
    log "Server files found! Continuing..."
fi

if [ ! -f "$DATA_DIR/server-files/Assets.zip" ]; then
    log "WARNING: Assets.zip not found - server may fail to start."
fi

# =============================================================================
# Setup Symlinks
# =============================================================================

log "Setting up configuration files..."
for cfg in config.json permissions.json bans.json whitelist.json; do
    if [ ! -f "$DATA_DIR/config/$cfg" ]; then
        log "  Creating default $cfg"
        echo "{}" > "$DATA_DIR/config/$cfg"
    fi
    rm -f "$WORK_DIR/$cfg"
    ln -sf "$DATA_DIR/config/$cfg" "$WORK_DIR/$cfg"
done

log "Linking server files..."
rm -f "$WORK_DIR/HytaleServer.jar"
ln -sf "$DATA_DIR/server-files/HytaleServer.jar" "$WORK_DIR/HytaleServer.jar"

if [ -f "$DATA_DIR/server-files/Assets.zip" ]; then
    rm -f "$WORK_DIR/Assets.zip"
    ln -sf "$DATA_DIR/server-files/Assets.zip" "$WORK_DIR/Assets.zip"
fi

rm -rf "$WORK_DIR/universe" "$WORK_DIR/mods" "$WORK_DIR/logs" "$WORK_DIR/.cache"
ln -sf "$DATA_DIR/universe" "$WORK_DIR/universe"
ln -sf "$DATA_DIR/mods" "$WORK_DIR/mods"
ln -sf "$DATA_DIR/logs" "$WORK_DIR/logs"
ln -sf "$DATA_DIR/cache" "$WORK_DIR/.cache"

# =============================================================================
# Build Server Command
# =============================================================================

JAVA_CMD="java $JAVA_OPTS"

if [ "$AOT_CACHE" = "true" ] && [ -f "$DATA_DIR/server-files/HytaleServer.aot" ]; then
    log "AOT cache enabled."
    rm -f "$WORK_DIR/HytaleServer.aot"
    ln -sf "$DATA_DIR/server-files/HytaleServer.aot" "$WORK_DIR/HytaleServer.aot"
    JAVA_CMD="$JAVA_CMD -XX:AOTCache=HytaleServer.aot"
fi

JAVA_CMD="$JAVA_CMD -jar HytaleServer.jar --assets Assets.zip --bind 0.0.0.0:$SERVER_PORT"

if [ "$ENABLE_BACKUP" = "true" ]; then
    log "Backups enabled (every $BACKUP_FREQUENCY minutes)."
    JAVA_CMD="$JAVA_CMD --backup --backup-dir $DATA_DIR/backups --backup-frequency $BACKUP_FREQUENCY"
fi

if [ "$DISABLE_SENTRY" = "true" ]; then
    log "Sentry crash reporting disabled."
    JAVA_CMD="$JAVA_CMD --disable-sentry"
fi

# Allow operator commands
if [ "$ALLOW_OP" = "true" ]; then
    log "Operator commands enabled."
    JAVA_CMD="$JAVA_CMD --allow-op"
fi

# Early plugins (experimental)
if [ "$ACCEPT_EARLY_PLUGINS" = "true" ]; then
    log "WARNING: Early plugins enabled (unsupported)."
    JAVA_CMD="$JAVA_CMD --accept-early-plugins"
fi

# =============================================================================
# Server Management Functions
# =============================================================================

start_game_server() {
    if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
        log "Server already running (PID: $SERVER_PID)"
        return 1
    fi

    log "Starting Hytale server..."

    # Try to auto-authenticate using stored tokens
    refresh_oauth_tokens || true

    log "Command: $JAVA_CMD"

    discord_starting

    # Run server as background process
    cd "$WORK_DIR"
    $JAVA_CMD &
    SERVER_PID=$!
    update_pid_file

    log "Server started (PID: $SERVER_PID)"
    discord_online
}

stop_game_server() {
    if [ -z "$SERVER_PID" ] || ! kill -0 "$SERVER_PID" 2>/dev/null; then
        log "Server not running"
        SERVER_PID=""
        clear_pid_file
        return 0
    fi

    log "Stopping server (PID: $SERVER_PID)..."
    discord_stopping

    kill -TERM "$SERVER_PID" 2>/dev/null || true

    # Wait for graceful shutdown (max 30 seconds)
    local count=0
    while kill -0 "$SERVER_PID" 2>/dev/null && [ $count -lt 30 ]; do
        sleep 1
        count=$((count + 1))
    done

    # Force kill if still running
    if kill -0 "$SERVER_PID" 2>/dev/null; then
        log "Force killing server..."
        kill -9 "$SERVER_PID" 2>/dev/null || true
    fi

    wait "$SERVER_PID" 2>/dev/null || true
    SERVER_PID=""
    clear_pid_file

    log "Server stopped"
}

# =============================================================================
# Main Server Loop
# =============================================================================

echo ""
echo "=========================================="
echo "  Hytale Server Ready"
echo "=========================================="
echo "Port:        $SERVER_PORT/udp"
echo "Memory:      $JAVA_OPTS"
echo "Backups:     $ENABLE_BACKUP (every ${BACKUP_FREQUENCY}m)"
echo "Web Admin:   http://localhost:$WEB_ADMIN_PORT"
echo ""
log "Command: $JAVA_CMD"
echo ""

# Auto-start server on first run
AUTO_START="${AUTO_START:-true}"
if [ "$AUTO_START" = "true" ]; then
    start_game_server
fi

# Main loop - monitor server and handle commands
while true; do
    # Check for start request
    if [ -f /tmp/hytale-start-requested ]; then
        rm -f /tmp/hytale-start-requested
        if [ -z "$SERVER_PID" ] || ! kill -0 "$SERVER_PID" 2>/dev/null; then
            start_game_server
        else
            log "Server already running, ignoring start request"
        fi
    fi

    # Check for restart request
    if [ -f /tmp/hytale-restart-requested ]; then
        rm -f /tmp/hytale-restart-requested
        stop_game_server
        sleep 2
        start_game_server
    fi

    # Check if server crashed (and we didn't request shutdown)
    if [ -n "$SERVER_PID" ]; then
        if ! kill -0 "$SERVER_PID" 2>/dev/null; then
            wait "$SERVER_PID" 2>/dev/null
            EXIT_CODE=$?
            log "Server exited with code: $EXIT_CODE"
            SERVER_PID=""
            clear_pid_file

            if [ "$CLEAN_SHUTDOWN" = "true" ]; then
                log "Clean shutdown completed"
                CLEAN_SHUTDOWN=false
            else
                discord_crashed
                log "Server crashed. Use web admin to restart."
                # Don't auto-restart - let user decide
            fi
        fi
    fi

    sleep 2
done
