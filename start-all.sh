#!/bin/bash

echo "🚀 Starting all bots with PM2 ecosystem..."

# Stop any existing processes
pm2 delete all 2>/dev/null

# Start all bots using ecosystem config
pm2 start ecosystem.config.js

# Save PM2 process list
pm2 save --force

# Start keepalive service
./start-keepalive.sh

echo ""
echo "✅ All systems started!"
echo ""
echo "📊 Dashboard: http://localhost:3000"
echo ""
echo "To view logs:"
echo "  pm2 logs"
echo ""
echo "To check status:"
echo "  pm2 list"
echo ""
echo "To stop all:"
echo "  pm2 stop all"
