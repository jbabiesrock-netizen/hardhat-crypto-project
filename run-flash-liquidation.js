require('dotenv').config();
const { FlashLiquidationBot } = require('./bots/flash-liquidation-bot');

console.log('🚀 Starting Flash Liquidation Bot on Polygon Mainnet...\n');

const bot = new FlashLiquidationBot({
  privateKey: process.env.PRIVATE_KEY,
  rpcUrl: process.env.POLYGON_RPC_URL,
  scanInterval: parseInt(process.env.SCAN_INTERVAL_LIQUIDATION) || 120000 // 2 minutes (slower)
});

// Log events
bot.on('log', (message) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${message}`);
});

bot.on('opportunity', (data) => {
  console.log(`💰 Liquidation opportunity: ${JSON.stringify(data)}`);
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
