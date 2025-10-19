const { ArbitrageBot } = require('./bots/arbitrage');
const networks = require('./config/networks');
require('dotenv').config();

const arbitrumConfig = networks.arbitrum;

const bot = new ArbitrageBot({
  network: 'arbitrum',
  rpcUrl: arbitrumConfig.rpcUrl,
  privateKey: process.env.PRIVATE_KEY,
  minProfitPercent: 0.5,
  tradeAmount: '0.01', // 0.01 ETH on Arbitrum
  gasMultiplier: 1.2,
  scanInterval: 45000,
  dexes: [
    {
      name: 'Uniswap V3',
      router: arbitrumConfig.contracts.uniswapV3Router,
      factory: arbitrumConfig.contracts.uniswapV3Factory,
      type: 'v3'
    },
    {
      name: 'Camelot',
      router: arbitrumConfig.contracts.camelotRouter,
      type: 'v2'
    }
  ],
  tokens: {
    WETH: arbitrumConfig.contracts.weth,
    USDC: arbitrumConfig.contracts.usdc,
    USDT: arbitrumConfig.contracts.usdt,
    WBTC: arbitrumConfig.contracts.wbtc,
    ARB: arbitrumConfig.contracts.arb
  }
});

// Event handlers
bot.on('log', (message) => {
  console.log(`[${new Date().toLocaleTimeString()}] [ARB] ${message}`);
});

bot.on('opportunity', (data) => {
  console.log(`[${new Date().toLocaleTimeString()}] [ARB] 💰 Opportunity:`, data);
});

bot.on('trade', (data) => {
  console.log(`[${new Date().toLocaleTimeString()}] [ARB] ✅ Trade executed:`, data);
});

bot.on('error', (error) => {
  console.error(`[${new Date().toLocaleTimeString()}] [ARB] ❌ Error:`, error.message);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n[ARB] Shutting down Arbitrum arbitrage bot...');
  await bot.stop();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n[ARB] Shutting down Arbitrum arbitrage bot...');
  await bot.stop();
  process.exit(0);
});

// Start bot
bot.start().catch(error => {
  console.error('[ARB] Failed to start:', error);
  process.exit(1);
});
