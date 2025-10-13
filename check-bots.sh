#!/bin/bash

# Quick health check for bot system
echo "🤖 Bot System Health Check"
echo "=========================="

# Check if server is running
if pgrep -f "node.*server-integrated.js" > /dev/null; then
    echo "✅ Server is running (PID: $(pgrep -f "node.*server-integrated.js"))"
else
    echo "❌ Server is NOT running"
fi

# Check if port 3000 is listening
if lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo "✅ Port 3000 is open"
else
    echo "❌ Port 3000 is not listening"
fi

# Check log files
if [ -d "logs" ]; then
    LOG_COUNT=$(ls -1 logs/*.log 2>/dev/null | wc -l)
    echo "📁 Found $LOG_COUNT log files"
    
    # Show most recent log entries
    if [ $LOG_COUNT -gt 0 ]; then
        echo ""
        echo "📝 Recent log entries:"
        tail -n 5 logs/all-bots-*.log 2>/dev/null | head -20
    fi
else
    echo "❌ Logs directory not found"
fi

# Check stats file
if [ -f "logs/stats.json" ]; then
    echo ""
    echo "📊 Current stats:"
    cat logs/stats.json | grep -E '"(netProfit|successfulTrades|totalScans)"' | head -20
else
    echo "⚠️  Stats file not found yet"
fi

# Test dashboard accessibility
echo ""
if curl -s http://localhost:3000 > /dev/null; then
    echo "✅ Dashboard is accessible at http://localhost:3000"
else
    echo "❌ Dashboard is not accessible"
fi
