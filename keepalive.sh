#!/bin/bash

# Keepalive script for Gitpod environment
# This script keeps the workspace active and ensures bots stay running

echo "🔄 Starting keepalive service..."

# Function to check if bots are running
check_bots() {
    local running=$(pm2 list | grep -c "online")
    echo "$running"
}

# Function to restart bots if needed
restart_bots_if_needed() {
    local running=$(check_bots)
    
    if [ "$running" -lt 5 ]; then
        echo "⚠️  Only $running bots running, restarting..."
        pm2 resurrect || pm2 restart all
        sleep 5
        local new_running=$(check_bots)
        echo "✅ Now $new_running bots running"
    fi
}

# Main keepalive loop
while true; do
    # Current timestamp
    TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
    
    # Check bot status
    RUNNING_BOTS=$(check_bots)
    
    # Log activity
    echo "[$TIMESTAMP] Keepalive ping - $RUNNING_BOTS bots running"
    
    # Restart bots if needed
    restart_bots_if_needed
    
    # Create activity to prevent timeout
    # This simulates user activity
    touch /tmp/keepalive-$(date +%s)
    
    # Clean up old keepalive files (keep last 10)
    ls -t /tmp/keepalive-* 2>/dev/null | tail -n +11 | xargs rm -f 2>/dev/null
    
    # Wait 5 minutes before next check
    sleep 300
done
