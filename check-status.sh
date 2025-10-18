#!/bin/bash

# ===========================================
# POLYGON BOT DASHBOARD - STATUS CHECK
# ===========================================

echo "🔍 Polygon Bot Dashboard - Status Check"
echo "========================================"
echo ""

# Check if server is running
if pgrep -f "node.*server-integrated" > /dev/null; then
    echo "✅ Server is RUNNING"
    PID=$(pgrep -f "node.*server-integrated")
    echo "   PID: $PID"
    echo ""
else
    echo "❌ Server is NOT running"
    echo "   Start with: npm start or ./quick-start.sh"
    echo ""
    exit 1
fi

# Check if .env exists
if [ -f .env ]; then
    echo "✅ .env file exists"
    
    # Check for private key (without revealing it)
    if grep -q "^PRIVATE_KEY=.\+$" .env && ! grep -q "PRIVATE_KEY=your_private_key_here" .env; then
        echo "✅ Private key configured"
    else
        echo "❌ No valid private key found"
        echo "   Add PRIVATE_KEY to .env (REQUIRED)"
    fi
    echo ""
else
    echo "⚠️  .env file missing"
    echo "   Run: cp .env.example .env"
    echo ""
fi

# Check port 3000
if lsof -i :3000 > /dev/null 2>&1; then
    echo "✅ Port 3000 is open"
    echo ""
else
    echo "⚠️  Port 3000 not accessible"
    echo ""
fi

# Show dashboard URL
echo "🌐 Dashboard URLs:"
echo "   Local: http://localhost:3000"

# Try to detect Gitpod URL
if [ -n "$GITPOD_WORKSPACE_URL" ]; then
    GITPOD_URL=$(echo $GITPOD_WORKSPACE_URL | sed 's/https:\/\//https:\/\/3000-/')
    echo "   Gitpod: $GITPOD_URL"
fi
echo ""

# Show recent logs
if [ -f "logs/server-$(date +%Y-%m-%d).log" ]; then
    echo "📋 Recent server logs:"
    echo "---"
    tail -5 "logs/server-$(date +%Y-%m-%d).log"
    echo ""
fi

echo "💡 Useful commands:"
echo "   View logs: tail -f logs/all-bots-$(date +%Y-%m-%d).log"
echo "   Stop server: pkill -f 'node.*server-integrated'"
echo "   Restart: ./quick-start.sh"
