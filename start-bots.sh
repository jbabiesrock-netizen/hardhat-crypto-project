#!/bin/bash

echo "🚀 Starting Bot System..."

# Check if already running
if pgrep -f "node.*server-integrated.js" > /dev/null; then
    echo "⚠️  Bot system is already running"
    echo "   Use ./stop-bots.sh first if you want to restart"
    exit 1
fi

# Start server
echo "Starting server..."
nohup node server-integrated.js > server.log 2>&1 &
SERVER_PID=$!

echo "✅ Server started (PID: $SERVER_PID)"
echo "📊 Dashboard: http://localhost:3000"
echo "📁 Logs: ./logs/"
echo "📝 Server log: ./server.log"
echo ""
echo "To check status: ./check-bots.sh"
echo "To stop: ./stop-bots.sh"
