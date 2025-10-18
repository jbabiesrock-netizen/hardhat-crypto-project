#!/bin/bash

echo "🔍 Dashboard Server Status Check"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Check PM2 status
if command -v pm2 &> /dev/null; then
    echo "📊 PM2 Status:"
    pm2 list | grep dashboard-server || echo "   No PM2 process found"
    echo ""
fi

# Check processes
echo "🔄 Running Processes:"
ps aux | grep -E "persistent-dashboard-server|node.*3000" | grep -v grep || echo "   No processes found"
echo ""

# Check port 3000
echo "🔌 Port 3000 Status:"
lsof -i:3000 || echo "   Port 3000 is free"
echo ""

# Check PID file
if [ -f logs/dashboard.pid ]; then
    PID=$(cat logs/dashboard.pid)
    echo "📝 PID File: $PID"
    if ps -p $PID > /dev/null 2>&1; then
        echo "   ✅ Process is running"
    else
        echo "   ❌ Process not found (stale PID file)"
    fi
    echo ""
fi

# Test HTTP endpoint
echo "🌐 HTTP Health Check:"
curl -s http://localhost:3000/health | jq . || echo "   ❌ Server not responding"
echo ""

# Check logs
echo "📋 Recent Logs (last 10 lines):"
if [ -f logs/dashboard-simple.log ]; then
    tail -10 logs/dashboard-simple.log
elif [ -f logs/dashboard-out.log ]; then
    tail -10 logs/dashboard-out.log
else
    echo "   No log files found"
fi
