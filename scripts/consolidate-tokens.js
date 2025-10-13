// Consolidate scattered tokens into useful ones for bots
require('dotenv').config();
const { ethers } = require('ethers');

const QUICKSWAP_ROUTER = '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff';
const WMATIC = '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270';
const WETH = '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';
const USDT = '0xc2132D05D31c914a87C6611C10748AEb04B58e8F';
const USDC = '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174';

async function consolidateTokens() {
  console.log('🔄 Token Consolidation Plan\n');
  console.log('='.repeat(50));
  
  const provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  
  console.log('📍 Wallet:', wallet.address);
  console.log('');
  
  // Check current balances
  const tokenAbi = ['function balanceOf(address) view returns (uint256)'];
  
  const polBalance = await provider.getBalance(wallet.address);
  const pol = parseFloat(ethers.formatEther(polBalance));
  
  const usdtContract = new ethers.Contract(USDT, tokenAbi, provider);
  const usdtBal = await usdtContract.balanceOf(wallet.address);
  const usdt = parseFloat(ethers.formatUnits(usdtBal, 6));
  
  const usdcContract = new ethers.Contract(USDC, tokenAbi, provider);
  const usdcBal = await usdcContract.balanceOf(wallet.address);
  const usdc = parseFloat(ethers.formatUnits(usdcBal, 6));
  
  const wethContract = new ethers.Contract(WETH, tokenAbi, provider);
  const wethBal = await wethContract.balanceOf(wallet.address);
  const weth = parseFloat(ethers.formatEther(wethBal));
  
  console.log('💰 CURRENT HOLDINGS:');
  console.log('   POL:', pol.toFixed(4), '(~$' + (pol * 0.18).toFixed(2) + ')');
  console.log('   USDT:', usdt.toFixed(2), '(~$' + usdt.toFixed(2) + ')');
  console.log('   USDC:', usdc.toFixed(4), '(~$' + usdc.toFixed(2) + ')');
  console.log('   WETH:', weth.toFixed(6), '(~$' + (weth * 3700).toFixed(2) + ')');
  console.log('');
  
  console.log('🎯 RECOMMENDED ACTIONS:\n');
  
  // Action 1: Swap POL to WETH for scalper bot
  if (pol > 2) {
    const swapAmount = 1; // Swap 1 POL to WETH
    const expectedWeth = swapAmount * 0.18 / 3700; // Rough estimate
    console.log('1️⃣  SWAP 1 POL → WETH');
    console.log('   Why: Scalper bot needs WETH to trade');
    console.log('   Expected: ~' + expectedWeth.toFixed(6) + ' WETH');
    console.log('   Command: node scripts/swap-matic-to-weth.js 1');
    console.log('');
  }
  
  // Action 2: Keep USDT for trading
  if (usdt > 1) {
    console.log('2️⃣  KEEP USDT (' + usdt.toFixed(2) + ')');
    console.log('   Why: Perfect for arbitrage and flash loans');
    console.log('   Action: None needed ✅');
    console.log('');
  }
  
  // Action 3: Swap small USDC to USDT (optional)
  if (usdc > 0.01 && usdc < 1) {
    console.log('3️⃣  SWAP USDC → USDT (Optional)');
    console.log('   Why: Consolidate stablecoins');
    console.log('   Amount: ' + usdc.toFixed(4) + ' USDC');
    console.log('   Note: Gas cost might not be worth it');
    console.log('');
  }
  
  // Action 4: Keep POL for gas
  const reservePol = pol - 1; // After swapping 1 POL
  console.log('4️⃣  KEEP POL FOR GAS');
  console.log('   Current: ' + pol.toFixed(2) + ' POL');
  console.log('   After swap: ~' + reservePol.toFixed(2) + ' POL');
  console.log('   Why: Need for transaction fees');
  console.log('   Status: ' + (reservePol > 5 ? '✅ Good' : '⚠️  Low'));
  console.log('');
  
  console.log('='.repeat(50));
  console.log('\n📊 OPTIMAL PORTFOLIO FOR YOUR BOTS:\n');
  console.log('   🟣 POL: 8-9 (for gas fees)');
  console.log('   💎 WETH: 0.0003+ (for scalper trading)');
  console.log('   💵 USDT: 5+ (for arbitrage/flash loans)');
  console.log('   💵 USDC: Any amount (backup stablecoin)');
  console.log('');
  
  console.log('🎯 YOUR PORTFOLIO AFTER CONSOLIDATION:\n');
  console.log('   🟣 POL: ~' + reservePol.toFixed(2) + ' ✅');
  console.log('   💎 WETH: ~0.0003 ✅');
  console.log('   💵 USDT: ' + usdt.toFixed(2) + ' ✅');
  console.log('   💵 USDC: ' + usdc.toFixed(4) + ' ✅');
  console.log('');
  console.log('✨ This is a GREAT portfolio for your bots!');
  console.log('');
  
  console.log('🚀 NEXT STEPS:\n');
  console.log('1. Run: node scripts/swap-matic-to-weth.js 1');
  console.log('2. Your bots will automatically start trading!');
  console.log('3. Monitor: tail -f server.log');
  console.log('');
}

consolidateTokens()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('❌ Error:', error.message);
    process.exit(1);
  });
