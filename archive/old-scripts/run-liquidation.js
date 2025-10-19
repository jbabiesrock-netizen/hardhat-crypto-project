require('dotenv').config();
const { LiquidationBot } = require('./bots/live-liquidation-bot.cjs');

console.log('💰 Starting Liquidation Bot on Polygon Mainnet...\n');

const bot = new LiquidationBot();

// Log events
bot.on('log', (message) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${message}`);
});

bot.on('liquidation', (data) => {
  console.log(`✅ Liquidation executed: ${JSON.stringify(data)}`);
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
