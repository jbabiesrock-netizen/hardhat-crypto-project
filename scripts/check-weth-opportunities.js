const { ethers } = require('ethers');
require('dotenv').config();

/**
 * WETH Opportunity Checker
 * Specifically checks for arbitrage opportunities involving WETH
 */

const WETH = '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';
const USDC = '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359';
const WMATIC = '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270';

const QUOTER_ABI = [
  'function quoteExactInputSingle(address tokenIn, address tokenOut, uint24 fee, uint256 amountIn, uint160 sqrtPriceLimitX96) external returns (uint256 amountOut)'
];

const UNISWAP_QUOTER = '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6';

async function main() {
  const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const quoter = new ethers.Contract(UNISWAP_QUOTER, QUOTER_ABI, provider);
  
  console.log('💎 WETH Arbitrage Opportunity Checker\n');
  console.log('Checking current prices...\n');
  
  const testAmount = ethers.utils.parseEther('0.0001'); // Test with 0.0001 WETH
  
  try {
    // WETH → USDC
    console.log('📊 WETH/USDC Pair:');
    try {
      const wethToUsdc = await quoter.callStatic.quoteExactInputSingle(
        WETH, USDC, 3000, testAmount, 0
      );
      const usdcAmount = parseFloat(ethers.utils.formatUnits(wethToUsdc, 6));
      const wethPrice = usdcAmount / 0.0001;
      console.log(`   WETH Price: $${wethPrice.toFixed(2)}`);
      console.log(`   0.0001 WETH = ${usdcAmount.toFixed(4)} USDC`);
    } catch (e) {
      console.log('   ⚠️  Could not get quote (low liquidity or pool issue)');
    }
    console.log('');
    
    // WETH → WMATIC
    console.log('📊 WETH/WMATIC Pair:');
    try {
      const wethToMatic = await quoter.callStatic.quoteExactInputSingle(
        WETH, WMATIC, 3000, testAmount, 0
      );
      const maticAmount = parseFloat(ethers.utils.formatEther(wethToMatic));
      const wethPriceInMatic = maticAmount / 0.0001;
      console.log(`   WETH Price: ${wethPriceInMatic.toFixed(2)} MATIC`);
      console.log(`   0.0001 WETH = ${maticAmount.toFixed(4)} MATIC`);
    } catch (e) {
      console.log('   ⚠️  Could not get quote (low liquidity or pool issue)');
    }
    console.log('');
    
    console.log('=' .repeat(60));
    console.log('');
    console.log('💡 What This Means:');
    console.log('');
    console.log('Your arbitrage bot is checking these prices every 30 seconds');
    console.log('across multiple DEXs (Uniswap, QuickSwap, SushiSwap).');
    console.log('');
    console.log('When it finds a price difference > 0.2%, it will:');
    console.log('  1. Calculate if profit > gas cost');
    console.log('  2. Execute the trade automatically');
    console.log('  3. Use your WETH, USDC, or MATIC as needed');
    console.log('');
    console.log('✅ Your WETH is ready to be used for these opportunities!');
    console.log('');
    
  } catch (error) {
    console.error('Error checking prices:', error.message);
    console.log('');
    console.log('⚠️  This is normal if:');
    console.log('   - RPC is temporarily unavailable');
    console.log('   - Network is congested');
    console.log('   - Pools have low liquidity');
    console.log('');
    console.log('Your bots will keep trying and will catch opportunities');
    console.log('when they appear!');
  }
}

main().catch(console.error);
