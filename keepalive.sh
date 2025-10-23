#!/bin/bash

# Keepalive script for Gitpod environment
# This script keeps the workspace active and ensures bots stay running

echo "🔄 Starting keepalive service..."

# Expected bots (update this list as needed)
EXPECTED_BOTS=("dashboard" "yield" "arbitrage" "jit" "flash-liquidation" "arbitrage-arbitrum" "liquidation-arbitrum")

# Function to check if bots are running (excluding keepalive itself)
check_bots() {
    local running=$(pm2 jlist | jq '[.[] | select(.pm2_env.status == "online" and .name != "keepalive")] | length')
    echo "$running"
}

# Function to restart specific bot
restart_bot() {
    local bot_name=$1
    echo "🔄 Restarting $bot_name..."
    pm2 restart "$bot_name" 2>/dev/null || ./bot-manager.sh start "$bot_name"
}

# Function to restart bots if needed
restart_bots_if_needed() {
    local running=$(check_bots)
    local expected=${#EXPECTED_BOTS[@]}
    
    if [ "$running" -lt "$expected" ]; then
        echo "⚠️  Only $running/$expected bots running, checking each bot..."
        
        # Check each expected bot
        for bot in "${EXPECTED_BOTS[@]}"; do
            local bot_status=$(pm2 jlist | jq -r ".[] | select(.name == \"$bot\") | .pm2_env.status")
            if [ "$bot_status" != "online" ]; then
                echo "❌ $bot is $bot_status - restarting..."
                restart_bot "$bot"
                sleep 3
            fi
        done
        
        local new_running=$(check_bots)
        echo "✅ Now $new_running/$expected bots running"
    fi
}

# Main keepalive loop
while true; do
    # Current timestamp
    TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
    
    # Check bot status
    RUNNING_BOTS=$(check_bots)
    EXPECTED_COUNT=${#EXPECTED_BOTS[@]}
    
    # Log activity
    echo "[$TIMESTAMP] Keepalive ping - $RUNNING_BOTS/$EXPECTED_COUNT bots running"
    
    # Restart bots if needed
    restart_bots_if_needed
    
    # Create activity to prevent timeout
    touch /tmp/keepalive-$(date +%s)
    
    # Clean up old keepalive files (keep last 10)
    ls -t /tmp/keepalive-* 2>/dev/null | tail -n +11 | xargs rm -f 2>/dev/null
    
    # Wait 2 minutes before next check (more frequent monitoring)
    sleep 120
done
