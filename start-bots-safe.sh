#!/bin/bash
# Safe bot startup - handles WebSocket rate limit errors

echo "🚀 Starting Bot System (Safe Mode - HTTP Only)"
echo ""

# Kill any existing processes
pkill -9 -f "node server-integrated" 2>/dev/null
sleep 2

# Temporarily disable WebSocket URLs to avoid rate limits
export POLYGON_WS_URL=""
export WSS_PROVIDER_URL=""
export ALCHEMY_WS_URL=""
export INFURA_WS_URL=""
export QUICKNODE_WS_URL=""

echo "✅ WebSocket connections disabled (using HTTP polling)"
echo "✅ Using Alchemy RPC: $POLYGON_RPC_URL"
echo ""

# Start server with error handling
node server-integrated.js 2>&1 | tee logs/server-safe-$(date +%Y-%m-%d).log &
SERVER_PID=$!

echo "🤖 Server started (PID: $SERVER_PID)"
echo ""

# Wait and check if it's running
sleep 8

if ps -p $SERVER_PID > /dev/null; then
   echo "✅ Server is running successfully!"
   echo ""
   echo "📊 Monitor activity:"
   echo "   tail -f logs/server-safe-$(date +%Y-%m-%d).log"
   echo ""
   echo "💰 Check balances:"
   echo "   npm run balance"
   echo ""
   echo "📈 View stats:"
   echo "   cat logs/stats.json | jq"
else
   echo "❌ Server failed to start. Check logs:"
   echo "   tail -50 logs/server-safe-$(date +%Y-%m-%d).log"
fi
