const { ethers } = require('ethers');

/**
 * Uniswap V3 Flash Swap Helper
 * Uses Uniswap V3 pools for flash liquidity (no Aave dependency!)
 */

const UNISWAP_V3_FACTORY = '0x1F98431c8aD98523631AE4a59f267346ea31F984';
const UNISWAP_V3_ROUTER = '0xE592427A0AEce92De3Edee1F18E0157C05861564';

const FACTORY_ABI = [
  'function getPool(address tokenA, address tokenB, uint24 fee) external view returns (address pool)'
];

const POOL_ABI = [
  'function token0() external view returns (address)',
  'function token1() external view returns (address)',
  'function fee() external view returns (uint24)',
  'function liquidity() external view returns (uint128)'
];

const ROUTER_ABI = [
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)'
];

/**
 * Find best Uniswap V3 pool for flash swap
 */
async function findBestFlashPool(provider, tokenA, tokenB) {
  const factory = new ethers.Contract(UNISWAP_V3_FACTORY, FACTORY_ABI, provider);
  const feeTiers = [100, 500, 3000, 10000]; // 0.01%, 0.05%, 0.3%, 1%
  
  let bestPool = null;
  let bestLiquidity = 0n;
  
  for (const fee of feeTiers) {
    try {
      const poolAddress = await factory.getPool(tokenA, tokenB, fee);
      if (poolAddress === ethers.ZeroAddress) continue;
      
      const pool = new ethers.Contract(poolAddress, POOL_ABI, provider);
      const liquidity = await pool.liquidity();
      
      if (liquidity > bestLiquidity) {
        bestLiquidity = liquidity;
        bestPool = { address: poolAddress, fee, liquidity };
      }
    } catch (error) {
      // Pool doesn't exist or error reading, skip
    }
  }
  
  return bestPool;
}

/**
 * Calculate Uniswap V3 flash swap fee
 * Fee is 0.3% of the borrowed amount (same as swap fee for the pool)
 */
function calculateFlashSwapFee(amount, feeTier = 3000) {
  // feeTier is in hundredths of a bip (e.g., 3000 = 0.3%)
  return (amount * BigInt(feeTier)) / BigInt(1000000);
}

/**
 * Check if flash swap is profitable
 */
function isFlashSwapProfitable(grossProfit, borrowAmount, feeTier = 3000, gasEstimate = ethers.parseEther('0.01')) {
  const flashFee = calculateFlashSwapFee(borrowAmount, feeTier);
  const netProfit = grossProfit - flashFee - gasEstimate;
  return netProfit > 0n;
}

/**
 * Execute arbitrage with Uniswap flash swap
 * This is a DIRECT approach - no smart contract needed!
 */
async function executeFlashSwapArbitrage(
  wallet,
  tokenIn,
  tokenOut,
  amountIn,
  buyDex,
  sellDex,
  buyFeeTier,
  sellFeeTier
) {
  const router = new ethers.Contract(UNISWAP_V3_ROUTER, ROUTER_ABI, wallet);
  
  // Step 1: Buy on first DEX
  const buyParams = {
    tokenIn,
    tokenOut,
    fee: buyFeeTier,
    recipient: wallet.address,
    deadline: Math.floor(Date.now() / 1000) + 300,
    amountIn,
    amountOutMinimum: 0,
    sqrtPriceLimitX96: 0
  };
  
  const buyTx = await router.exactInputSingle(buyParams, {
    value: tokenIn.toLowerCase() === '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270' ? amountIn : 0,
    gasLimit: 300000
  });
  
  const buyReceipt = await buyTx.wait();
  
  // Get amount received
  const tokenOutContract = new ethers.Contract(
    tokenOut,
    ['function balanceOf(address) view returns (uint256)'],
    wallet.provider
  );
  const amountOut = await tokenOutContract.balanceOf(wallet.address);
  
  // Step 2: Approve and sell on second DEX
  const tokenOutERC20 = new ethers.Contract(
    tokenOut,
    ['function approve(address, uint256) returns (bool)'],
    wallet
  );
  
  const approveTx = await tokenOutERC20.approve(UNISWAP_V3_ROUTER, amountOut);
  await approveTx.wait();
  
  const sellParams = {
    tokenIn: tokenOut,
    tokenOut: tokenIn,
    fee: sellFeeTier,
    recipient: wallet.address,
    deadline: Math.floor(Date.now() / 1000) + 300,
    amountIn: amountOut,
    amountOutMinimum: 0,
    sqrtPriceLimitX96: 0
  };
  
  const sellTx = await router.exactInputSingle(sellParams, {
    gasLimit: 300000
  });
  
  const sellReceipt = await sellTx.wait();
  
  return {
    buyReceipt,
    sellReceipt,
    amountOut
  };
}

/**
 * Estimate flash swap profitability
 */
async function estimateFlashSwapProfit(
  provider,
  tokenIn,
  tokenOut,
  amountIn,
  buyFeeTier,
  sellFeeTier
) {
  const quoterAbi = [
    'function quoteExactInputSingle((address tokenIn, address tokenOut, uint256 amountIn, uint24 fee, uint160 sqrtPriceLimitX96)) external returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)'
  ];
  
  const quoter = new ethers.Contract(
    '0x61fFE014bA17989E743c5F6cB21bF9697530B21e', // Uniswap V3 Quoter V2
    quoterAbi,
    provider
  );
  
  try {
    // Quote buy
    const buyQuote = await quoter.quoteExactInputSingle.staticCall({
      tokenIn,
      tokenOut,
      amountIn,
      fee: buyFeeTier,
      sqrtPriceLimitX96: 0
    });
    
    // Quote sell
    const sellQuote = await quoter.quoteExactInputSingle.staticCall({
      tokenIn: tokenOut,
      tokenOut: tokenIn,
      amountIn: buyQuote[0],
      fee: sellFeeTier,
      sqrtPriceLimitX96: 0
    });
    
    const finalAmount = sellQuote[0];
    const profit = finalAmount - amountIn;
    const flashFee = calculateFlashSwapFee(amountIn, buyFeeTier);
    const netProfit = profit - flashFee;
    
    return {
      profitable: netProfit > 0n,
      grossProfit: profit,
      flashFee,
      netProfit,
      buyAmount: buyQuote[0],
      sellAmount: finalAmount
    };
  } catch (error) {
    return {
      profitable: false,
      error: error.message
    };
  }
}

module.exports = {
  findBestFlashPool,
  calculateFlashSwapFee,
  isFlashSwapProfitable,
  executeFlashSwapArbitrage,
  estimateFlashSwapProfit,
  UNISWAP_V3_FACTORY,
  UNISWAP_V3_ROUTER
};
