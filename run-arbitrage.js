require('dotenv').config();
const { ArbitrageBot } = require('./bots/arbitrage');

console.log('🚀 Starting Arbitrage Bot on Polygon Mainnet...\n');

const bot = new ArbitrageBot({
  privateKey: process.env.PRIVATE_KEY,
  rpcUrl: process.env.POLYGON_RPC_URL,
  scanInterval: parseInt(process.env.SCAN_INTERVAL_ARBITRAGE) || 60000 // 60 seconds (slower)
});

// Log events
bot.on('log', (message) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${message}`);
});

bot.on('opportunity', (data) => {
  console.log(`💰 Opportunity found: ${JSON.stringify(data)}`);
});

bot.on('trade', (data) => {
  console.log(`✅ Trade executed: Profit ${data.profit} MATIC`);
});

bot.on('error', (error) => {
  console.error(`❌ Error: ${error.message}`);
});

// Start the bot
bot.start().catch(error => {
  console.error('Failed to start bot:', error);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down...');
  await bot.stop();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n🛑 Shutting down...');
  await bot.stop();
  process.exit(0);
});
