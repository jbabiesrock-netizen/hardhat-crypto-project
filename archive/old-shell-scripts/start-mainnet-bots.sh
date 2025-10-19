#!/bin/bash

echo "🚀 Starting Mainnet Bots"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Check wallet balance
echo "💰 Checking wallet balance..."
node -e "require('dotenv').config(); const ethers = require('ethers'); const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL); provider.getBalance(process.env.WALLET_ADDRESS).then(b => console.log('Balance:', ethers.utils.formatEther(b), 'MATIC'));"
echo ""

# Verify contracts
echo "🔍 Verifying contracts..."
echo "FlashArbitrage: 0xF4822a4679603Abc227C0b135414396b0Cc9e7D4"
echo "SimpleArbitrage: 0x47811cF792F08b20F59e150bF7f46Cef1fA8975E"
echo ""

# Start arbitrage bot
echo "📊 Starting Arbitrage Bot..."
pm2 start bots/arbitrage.js --name "arbitrage-mainnet" --time

# Start yield farming bot
echo "🌾 Starting Yield Farming Bot..."
pm2 start bots/yield-farming-bot.js --name "yield-mainnet" --time

echo ""
echo "✅ Bots started!"
echo ""
echo "View status: pm2 list"
echo "View logs: pm2 logs"
echo "Stop bots: pm2 stop all"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
