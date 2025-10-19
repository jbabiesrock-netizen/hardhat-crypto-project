#!/bin/bash

# Keep-Alive Script
# Monitors bots and restarts them if they crash
# Run this in the background: ./keep-alive.sh &

set -e

LOG_FILE="logs/keep-alive.log"
CHECK_INTERVAL=60  # Check every 60 seconds

# Ensure log directory exists
mkdir -p logs

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

log "🚀 Keep-Alive script started"
log "Checking bots every ${CHECK_INTERVAL} seconds"

while true; do
    # Get list of bots that should be running
    EXPECTED_BOTS=("jit" "arbitrage" "yield" "flash-liquidation" "dashboard")
    
    for bot in "${EXPECTED_BOTS[@]}"; do
        # Check if bot is running
        if pm2 list | grep -q "$bot.*online"; then
            # Bot is running
            continue
        else
            # Bot is not running, restart it
            log "⚠️  Bot '$bot' is not running, restarting..."
            
            case $bot in
                jit)
                    pm2 start run-jit.js --name jit
                    ;;
                arbitrage)
                    pm2 start run-arbitrage.js --name arbitrage
                    ;;
                yield)
                    pm2 start run-yield.js --name yield
                    ;;
                flash-liquidation)
                    pm2 start run-flash-liquidation.js --name flash-liquidation
                    ;;
                dashboard)
                    pm2 start dashboard-server.js --name dashboard
                    ;;
            esac
            
            log "✅ Bot '$bot' restarted"
        fi
    done
    
    # Save PM2 state
    pm2 save > /dev/null 2>&1
    
    # Sleep before next check
    sleep $CHECK_INTERVAL
done
