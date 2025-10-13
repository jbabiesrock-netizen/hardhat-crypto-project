#!/bin/bash

echo "🛑 Stopping Bot System..."

# Find and kill server process
SERVER_PID=$(pgrep -f "node.*server-integrated.js")

if [ -z "$SERVER_PID" ]; then
    echo "⚠️  No server process found"
else
    echo "Stopping server (PID: $SERVER_PID)..."
    kill $SERVER_PID
    
    # Wait for graceful shutdown
    sleep 3
    
    # Force kill if still running
    if pgrep -f "node.*server-integrated.js" > /dev/null; then
        echo "Force killing server..."
        pkill -9 -f "node.*server-integrated.js"
    fi
    
    echo "✅ Server stopped"
fi

# Kill any processes on port 3000
if lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo "Cleaning up port 3000..."
    lsof -ti:3000 | xargs kill -9 2>/dev/null
fi

echo "✅ Bot system stopped"
