#!/bin/bash
# Start all bots individually (no WebSocket issues)

echo "🚀 Starting all bots with Alchemy RPC..."

# Start each bot in background
nohup node bots/jit-liquidity-bot.js > logs/jit-$(date +%Y-%m-%d).log 2>&1 &
echo "✅ JIT Bot started (PID: $!)"

nohup node bots/live-poly-bot.cjs > logs/poly-$(date +%Y-%m-%d).log 2>&1 &
echo "✅ Poly Scalper started (PID: $!)"

nohup node bots/live-liquidation-bot.cjs > logs/liquidation-$(date +%Y-%m-%d).log 2>&1 &
echo "✅ Liquidation Bot started (PID: $!)"

nohup node bots/flashLoan-bot.js > logs/flashLoan-$(date +%Y-%m-%d).log 2>&1 &
echo "✅ Flash Loan Bot started (PID: $!)"

nohup node bots/mev-bot.js > logs/mev-$(date +%Y-%m-%d).log 2>&1 &
echo "✅ MEV Bot started (PID: $!)"

nohup node bots/yield-farming-bot.js > logs/yield-$(date +%Y-%m-%d).log 2>&1 &
echo "✅ Yield Farming Bot started (PID: $!)"

nohup node bots/arbitrage-bot.js > logs/arbitrage-$(date +%Y-%m-%d).log 2>&1 &
echo "✅ Arbitrage Bot started (PID: $!)"

sleep 3
echo ""
echo "🎯 All bots started! Check status:"
echo "   ps aux | grep 'node bots' | grep -v grep"
echo ""
echo "📊 Monitor logs:"
echo "   tail -f logs/all-bots-$(date +%Y-%m-%d).log"
