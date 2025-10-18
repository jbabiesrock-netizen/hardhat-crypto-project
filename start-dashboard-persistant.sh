#!/bin/bash

echo "🚀 Starting Persistent Dashboard Server..."
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# Check if PM2 is installed
if ! command -v pm2 &> /dev/null; then
    echo "📦 Installing PM2 globally..."
    npm install -g pm2
fi

# Stop existing instance if running
pm2 delete dashboard-server 2>/dev/null || true

# Create logs directory if it doesn't exist
mkdir -p logs

# Start the server with PM2
pm2 start ecosystem.config.js

# Save PM2 process list
pm2 save

# Show status
pm2 status

# Display logs
echo ""
echo "✅ Dashboard server started successfully!"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "�� Access your dashboard at:"
echo "   http://localhost:3000"
echo ""
echo "🔧 Useful commands:"
echo "   pm2 status          - Check server status"
echo "   pm2 logs            - View real-time logs"
echo "   pm2 restart all     - Restart server"
echo "   pm2 stop all        - Stop server"
echo "   pm2 delete all      - Remove server from PM2"
echo "   pm2 monit           - Monitor resources"
echo ""
echo "💡 The server will:"
echo "   ✓ Auto-restart on crashes"
echo "   ✓ Keep running after you disconnect"
echo "   ✓ Survive terminal closes"
echo "   ✓ Restart on file changes (optional)"
echo ""

# Follow logs
echo "Following logs (Ctrl+C to exit, server keeps running)..."
sleep 2
pm2 logs dashboard-server
