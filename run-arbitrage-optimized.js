#!/usr/bin/env node
// run-arbitrage-optimized.js - Optimized multi-chain arbitrage

require('dotenv').config();
const { OptimizedArbitrageBot } = require('./bots/arbitrage-optimized');

console.log('🚀 Starting OPTIMIZED Arbitrage Bot...\n');

const bot = new OptimizedArbitrageBot({
  network: process.env.DEFAULT_NETWORK || 'polygon',
  privateKey: process.env.PRIVATE_KEY,
  rpcUrl: process.env.POLYGON_RPC_URL,
  minProfitPercent: parseFloat(process.env.POLYGON_MIN_PROFIT || '1.5'),
  tradeAmount: process.env.POLYGON_TRADE_AMOUNT || '1.0'
});

// Match your exact logging pattern
bot.on('log', (message) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${message}`);
});

bot.on('opportunity', (data) => {
  console.log(`💰 Opportunity found: ${JSON.stringify(data)}`);
});

bot.on('trade', (data) => {
  if (data.success) {
    console.log(`✅ Trade executed: Profit ${data.netGain?.toFixed(6) || data.actualProfit?.toFixed(6)} MATIC`);
  } else {
    console.log(`❌ Trade failed: ${data.error}`);
  }
});

bot.on('error', (error) => {
  console.error(`❌ Error: ${error.message}`);
});

bot.on('update', (status) => {
  if (status.opportunitiesFound % 10 === 0 && status.opportunitiesFound > 0) {
    console.log(`📊 Stats: ${status.opportunitiesFound} opportunities | ${status.successfulTrades}/${status.totalTrades} trades`);
  }
});

// Start the bot
bot.start().catch(error => {
  console.error('Failed to start bot:', error);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n�� Shutting down...');
  await bot.stop();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n🛑 Shutting down...');
  await bot.stop();
  process.exit(0);
});

process.on('uncaughtException', async (error) => {
  console.error('❌ Uncaught Exception:', error);
  await bot.stop();
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('❌ Unhandled Rejection:', reason);
});
