#!/bin/bash

echo "🚀 Starting Dashboard Server (Simple Mode)..."
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# Create logs directory
mkdir -p logs

# Kill any existing dashboard processes
pkill -f "persistent-dashboard-server.js" 2>/dev/null || true
sleep 1

# Start server in background with nohup
nohup node persistent-dashboard-server.js > logs/dashboard-simple.log 2>&1 &

# Get the process ID
PID=$!

# Save PID to file
echo $PID > logs/dashboard.pid

# Wait a moment for startup
sleep 2

# Check if process is running
if ps -p $PID > /dev/null; then
    echo "✅ Dashboard server started successfully!"
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo ""
    echo "📊 Access your dashboard at:"
    echo "   http://localhost:3000"
    echo ""
    echo "🔍 Process Info:"
    echo "   PID: $PID"
    echo "   Log: logs/dashboard-simple.log"
    echo ""
    echo "🛑 To stop:"
    echo "   kill $PID"
    echo "   OR run: ./stop-dashboard.sh"
    echo ""
    echo "📋 To view logs:"
    echo "   tail -f logs/dashboard-simple.log"
    echo ""
else
    echo "❌ Failed to start server. Check logs/dashboard-simple.log"
    exit 1
fi
