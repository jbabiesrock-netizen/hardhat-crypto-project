#!/bin/bash

# Start keepalive service in background

echo "🚀 Starting keepalive service..."

# Check if already running
if pm2 list | grep -q "keepalive"; then
    echo "⚠️  Keepalive already running, restarting..."
    pm2 delete keepalive 2>/dev/null
fi

# Start keepalive with PM2
pm2 start keepalive.sh --name keepalive --interpreter bash --no-autorestart

# Save PM2 configuration
pm2 save

echo "✅ Keepalive service started!"
echo ""
echo "To check status:"
echo "  pm2 logs keepalive --lines 20"
echo ""
echo "To stop:"
echo "  pm2 stop keepalive"
