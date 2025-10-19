#!/bin/bash

# Quick Start Script - Run this when Gitpod restarts
# Usage: ./quick-start.sh

echo "🚀 Starting all bots..."
echo ""

# Try to resurrect saved PM2 processes
pm2 resurrect 2>/dev/null

# If that didn't work, start fresh
if [ $(pm2 list | grep -c "online") -eq 0 ]; then
    echo "No saved processes found, starting fresh..."
    ./bot-manager.sh start
fi

echo ""
echo "✅ Done! Checking status..."
echo ""

./bot-manager.sh status
