const { FlashLiquidationBot } = require('./bots/flash-liquidation-bot');
const networks = require('./config/networks');
require('dotenv').config();

const arbitrumConfig = networks.arbitrum;

const bot = new FlashLiquidationBot({
  network: 'arbitrum',
  rpcUrl: arbitrumConfig.rpcUrl,
  privateKey: process.env.PRIVATE_KEY,
  aavePool: arbitrumConfig.contracts.aaveV3Pool,
  aaveOracle: arbitrumConfig.contracts.aaveV3Oracle,
  flashLoanProvider: arbitrumConfig.contracts.aaveV3Pool,
  flashLiquidator: arbitrumConfig.contracts.flashLiquidator, // Use Arbitrum contract
  minProfit: 10, // $10 minimum on Arbitrum
  healthFactorThreshold: 1.0,
  scanInterval: 60000, // 1 minute
  maxGasPrice: arbitrumConfig.gasSettings.maxFeePerGas
});

// Event handlers
bot.on('log', (message) => {
  console.log(`[${new Date().toLocaleTimeString()}] [ARB-LIQ] ${message}`);
});

bot.on('target', (data) => {
  console.log(`[${new Date().toLocaleTimeString()}] [ARB-LIQ] 🎯 Target found:`, data);
});

bot.on('liquidation', (data) => {
  console.log(`[${new Date().toLocaleTimeString()}] [ARB-LIQ] ⚡ Liquidation executed:`, data);
});

bot.on('error', (error) => {
  console.error(`[${new Date().toLocaleTimeString()}] [ARB-LIQ] ❌ Error:`, error.message);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n[ARB-LIQ] Shutting down Arbitrum liquidation bot...');
  await bot.stop();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n[ARB-LIQ] Shutting down Arbitrum liquidation bot...');
  await bot.stop();
  process.exit(0);
});

// Start bot
bot.start().catch(error => {
  console.error('[ARB-LIQ] Failed to start:', error);
  process.exit(1);
});
