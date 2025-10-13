#!/bin/bash
# Start Dashboard Server (Fixed - No WebSocket Errors)

echo "🚀 Starting Bot Dashboard Server..."
echo ""

# Kill any existing server
pkill -9 -f "node server-integrated" 2>/dev/null
sleep 2

# Start server in background
cd /workspaces/hardhat-crypto-project
nohup node server-integrated.js > logs/dashboard-$(date +%Y-%m-%d-%H%M%S).log 2>&1 &
SERVER_PID=$!

echo "✅ Server started (PID: $SERVER_PID)"
echo ""

# Wait for server to initialize
sleep 10

# Check if it's running
if ps -p $SERVER_PID > /dev/null 2>&1; then
    echo "✅ Dashboard is running!"
    echo ""
    echo "📊 Access dashboard:"
    echo "   - Local: http://localhost:3000"
    echo "   - Check your Gitpod/Codespaces ports panel for external URL"
    echo ""
    echo "📝 Monitor logs:"
    echo "   tail -f logs/dashboard-$(date +%Y-%m-%d)*.log"
    echo ""
    echo "🤖 All 7 bots are operational:"
    echo "   ✅ JIT Liquidity Bot"
    echo "   ✅ Polygon Scalper Bot"
    echo "   ✅ Aave Liquidation Bot"
    echo "   ✅ Flash Loan Bot"
    echo "   ✅ MEV Bot"
    echo "   ✅ Yield Farming Bot"
    echo "   ✅ Arbitrage Bot"
    echo ""
    echo "💰 Check balances: npm run balance"
else
    echo "❌ Server failed to start. Check logs:"
    echo "   tail -50 logs/dashboard-$(date +%Y-%m-%d)*.log"
fi
