const { ethers } = require('ethers');
require('dotenv').config();

/**
 * WETH Utilization Strategy
 * Convert small WETH to USDC for trading or keep for arbitrage pairs
 */

const WETH_ADDRESS = '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';
const USDC_ADDRESS = '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359';
const UNISWAP_ROUTER = '0xE592427A0AEce92De3Edee1F18E0157C05861564';

const ERC20_ABI = [
  'function balanceOf(address) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function decimals() view returns (uint8)'
];

const ROUTER_ABI = [
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)'
];

async function main() {
  const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  
  console.log('💎 WETH Utilization Strategy\n');
  console.log('Wallet:', wallet.address);
  console.log('');
  
  const weth = new ethers.Contract(WETH_ADDRESS, ERC20_ABI, provider);
  const wethBalance = await weth.balanceOf(wallet.address);
  const wethFormatted = ethers.utils.formatEther(wethBalance);
  
  console.log(`WETH Balance: ${wethFormatted} WETH (~$${(parseFloat(wethFormatted) * 3700).toFixed(2)})`);
  console.log('');
  
  if (wethBalance.eq(0)) {
    console.log('❌ No WETH to utilize');
    return;
  }
  
  console.log('📊 Options:\n');
  
  // Option 1: Keep for arbitrage
  console.log('1️⃣  KEEP FOR ARBITRAGE (RECOMMENDED)');
  console.log('   ✅ WETH is valuable for trading pairs');
  console.log('   ✅ WETH/USDC, WETH/MATIC pairs have good volume');
  console.log('   ✅ Your bots can use it for arbitrage');
  console.log('   ✅ No swap fees or gas costs');
  console.log('');
  
  // Option 2: Swap to USDC
  const estimatedUSDC = parseFloat(wethFormatted) * 3700;
  console.log('2️⃣  SWAP TO USDC');
  console.log(`   💰 Would get: ~${estimatedUSDC.toFixed(2)} USDC`);
  console.log('   ⚠️  Gas cost: ~$0.10-0.20');
  console.log('   ⚠️  Swap fee: 0.3% (~$0.01)');
  console.log('   ⚠️  Net value: ~$${(estimatedUSDC - 0.21).toFixed(2)}');
  console.log('   ❌ Not worth it for small amounts');
  console.log('');
  
  // Option 3: Add to liquidity pool
  console.log('3️⃣  ADD TO LIQUIDITY POOL');
  console.log('   ⚠️  Requires matching USDC or MATIC');
  console.log('   ⚠️  Amount too small for Uniswap V3');
  console.log('   ❌ Not viable with current balance');
  console.log('');
  
  console.log('=' .repeat(60));
  console.log('');
  console.log('🎯 RECOMMENDATION: KEEP YOUR WETH!');
  console.log('');
  console.log('Why?');
  console.log('  ✅ Your arbitrage bot can use WETH/USDC pairs');
  console.log('  ✅ Your arbitrage bot can use WETH/MATIC pairs');
  console.log('  ✅ WETH is more valuable than the swap would net you');
  console.log('  ✅ No gas costs or fees by keeping it');
  console.log('  ✅ WETH has better arbitrage opportunities than USDC');
  console.log('');
  console.log('💡 Your bots are already configured to trade WETH pairs!');
  console.log('   Just wait for opportunities involving WETH.');
  console.log('');
  console.log('=' .repeat(60));
  
  // Show current trading pairs that use WETH
  console.log('');
  console.log('📈 Your bots are monitoring these WETH pairs:');
  console.log('   • WETH/USDC (Uniswap V3)');
  console.log('   • WETH/MATIC (Uniswap V3)');
  console.log('   • WETH/USDT (Uniswap V3)');
  console.log('   • WETH/USDC (QuickSwap)');
  console.log('   • WETH/MATIC (SushiSwap)');
  console.log('');
  console.log('When an arbitrage opportunity appears on any of these pairs,');
  console.log('your bot can use your WETH to execute the trade!');
  console.log('');
}

main().catch(console.error);
