require('dotenv').config();
const { JITLiquidityBot } = require('./bots/jit-liquidity-bot');

console.log('🚀 Starting JIT Liquidity Bot on Polygon Mainnet...\n');
console.log('💚 Ethical MEV - Providing liquidity for large swaps\n');

// Use public RPC for JIT bot to avoid rate limits on main RPC
const JIT_PUBLIC_RPC = process.env.JIT_PUBLIC_RPC || 'https://polygon-rpc.com';
const JIT_PUBLIC_WS = process.env.JIT_PUBLIC_WS || 'wss://polygon-bor-rpc.publicnode.com';

console.log('🌐 Using dedicated public RPC for JIT bot');
console.log(`   HTTP: ${JIT_PUBLIC_RPC}`);
console.log(`   WS: ${JIT_PUBLIC_WS}\n`);

const bot = new JITLiquidityBot({
  privateKey: process.env.PRIVATE_KEY,
  rpcUrl: JIT_PUBLIC_RPC,
  wsUrl: JIT_PUBLIC_WS
});

// Log events
bot.on('log', (message) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${message}`);
});

bot.on('swapDetected', (data) => {
  console.log(`👀 Large swap detected: ${JSON.stringify(data)}`);
});

bot.on('liquidityProvided', (data) => {
  console.log(`💚 Liquidity provided: ${JSON.stringify(data)}`);
});

bot.on('feesEarned', (data) => {
  console.log(`💰 Fees earned: ${data.amount} tokens`);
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
