require('dotenv').config();
const { YieldFarmingBot } = require('./bots/yield-farming-bot');

console.log('🌾 Starting Yield Farming Bot on Polygon Mainnet...\n');

const bot = new YieldFarmingBot({
  privateKey: process.env.PRIVATE_KEY,
  rpcUrl: process.env.POLYGON_RPC_URL,
  scanInterval: parseInt(process.env.SCAN_INTERVAL_YIELD) || 300000 // 5 minutes (much slower)
});

// Log events
bot.on('log', (message) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${message}`);
});

bot.on('deposit', (data) => {
  console.log(`💰 Deposited: ${JSON.stringify(data)}`);
});

bot.on('compound', (data) => {
  console.log(`🔄 Compounded: ${JSON.stringify(data)}`);
});

bot.on('rebalance', (data) => {
  console.log(`⚖️  Rebalanced: ${JSON.stringify(data)}`);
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
