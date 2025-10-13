const { ethers } = require('ethers');

const UNISWAP_V3_FACTORY = '0x1F98431c8aD98523631AE4a59f267346ea31F984';
const UNISWAP_V3_QUOTER = '0x61fFE014bA17989E743c5F6cB21bF9697530B21e'; // Updated Polygon V3 Quoter V2
const UNISWAP_V3_ROUTER = '0xE592427A0AEce92De3Edee1F18E0157C05861564';

const QUICKSWAP_V3_FACTORY = '0x4C82e45B7b7bF2D2C0C9eD3a0b0b0b0b0b0b0b0b'; // QuickSwap V3 Factory (if needed; fallback to Uniswap)
const QUICKSWAP_ROUTER = '0xf5b509bB0909a69B1c207E495f687a596C168E12'; // QuickSwap Router

const FACTORY_ABI = [
  'function getPool(address tokenA, address tokenB, uint24 fee) view returns (address pool)'
];

const QUOTER_ABI = [
  'function quoteExactInputSingle(address tokenIn, address tokenOut, uint24 fee, uint256 amountIn, uint160 sqrtPriceLimitX96) view returns (uint256 amountOut)',
  'function quoteExactOutputSingle(address tokenIn, address tokenOut, uint24 fee, uint256 amountOut, uint160 sqrtPriceLimitX96) view returns (uint256 amountIn)'
];

const ROUTER_ABI = [
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)',
  'function exactOutputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountOut, uint256 amountInMaximum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountIn)'
];

const POOL_ABI = [
  'function token0() view returns (address)',
  'function token1() view returns (address)',
  'function fee() view returns (uint24)',
  'function liquidity() view returns (uint128)',
  'function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)'
];

const ERC20_ABI = [
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function balanceOf(address) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)'
];

const FEE_TIERS = [500, 3000, 10000]; // 0.05%, 0.3%, 1%

class UniswapHelper {
  constructor(provider, wallet = null) {
    this.provider = provider;
    this.wallet = wallet; // Optional for executions
    this.factory = new ethers.Contract(UNISWAP_V3_FACTORY, FACTORY_ABI, provider);
    this.quoter = new ethers.Contract(UNISWAP_V3_QUOTER, QUOTER_ABI, provider);
    this.router = new ethers.Contract(UNISWAP_V3_ROUTER, ROUTER_ABI, wallet || provider);
    this.poolCache = new Map();
    this.decimalsCache = new Map();
    this.priceCache = new Map(); // For USD conversions
    this.maticPrice = 0.5; // Default; fetch dynamically if needed
    this.wethPrice = 3800;
  }

  // Fetch prices (Coingecko fallback)
  async fetchPrices() {
    try {
      const response = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=matic-network,ethereum&vs_currencies=usd');
      const data = await response.json();
      this.maticPrice = data['matic-network'].usd;
      this.wethPrice = data['ethereum'].usd;
    } catch (error) {
      console.warn('Price fetch failed, using defaults');
    }
  }

  async getTokenDecimals(tokenAddress) {
    const cacheKey = tokenAddress.toLowerCase();
    if (this.decimalsCache.has(cacheKey)) return this.decimalsCache.get(cacheKey);
    try {
      const token = new ethers.Contract(tokenAddress, ERC20_ABI, this.provider);
      const decimals = await token.decimals();
      this.decimalsCache.set(cacheKey, decimals);
      return decimals;
    } catch (error) {
      console.error(`Decimals error for ${tokenAddress}:`, error.message);
      return 18; // Default
    }
  }

  async findBestPool(tokenA, tokenB, factory = UNISWAP_V3_FACTORY) {
    const sorted = tokenA.toLowerCase() < tokenB.toLowerCase() ? [tokenA, tokenB] : [tokenB, tokenA];
    const cacheKey = `${sorted[0]}-${sorted[1]}-${factory}`;
    if (this.poolCache.has(cacheKey)) return this.poolCache.get(cacheKey);

    let bestPool = null;
    let bestLiquidity = 0n;

    const factContract = new ethers.Contract(factory, FACTORY_ABI, this.provider);
    for (const fee of FEE_TIERS) {
      try {
        const poolAddress = await factContract.getPool(tokenA, tokenB, fee);
        if (poolAddress === ethers.ZeroAddress) continue;
        const pool = new ethers.Contract(poolAddress, POOL_ABI, this.provider);
        const liquidity = await pool.liquidity();
        if (liquidity > bestLiquidity) {
          bestLiquidity = liquidity;
          bestPool = { address: poolAddress, fee, liquidity };
        }
      } catch (error) {
        console.warn(`Pool check failed for fee ${fee}:`, error.message);
      }
    }

    if (bestPool) this.poolCache.set(cacheKey, bestPool);
    return bestPool;
  }

  async hasLiquidity(tokenA, tokenB, minLiquidityUSD = 10000) {
    const pool = await this.findBestPool(tokenA, tokenB);
    if (!pool || pool.liquidity === 0n) return false;

    // Rough USD estimate (liquidity * price adjustment)
    const liquidityUSD = Number(ethers.formatEther(pool.liquidity)) * this.maticPrice * 2; // Approx
    return liquidityUSD >= minLiquidityUSD;
  }

  async getQuote(tokenIn, tokenOut, amountIn, slippage = 1) { // % slippage tolerance
    try {
      const pool = await this.findBestPool(tokenIn, tokenOut);
      if (!pool) {
        console.warn(`No pool for ${tokenIn} -> ${tokenOut}`);
        return null;
      }

      const { amountOut } = await this.quoter.callStatic.quoteExactInputSingle( // Ethers v6: callStatic
        tokenIn,
        tokenOut,
        pool.fee,
        amountIn,
        0 // No limit
      );

      const minOut = amountOut * BigInt(100 - slippage) / 100n;
      return {
        amountOut,
        minOut,
        pool: pool.address,
        fee: pool.fee,
        router: UNISWAP_V3_ROUTER
      };
    } catch (error) {
      console.error(`Quote error ${tokenIn} -> ${tokenOut}:`, error.message);
      return null;
    }
  }

  // Execution: Swap with approval, slippage, nonce
  async executeSwap(tokenIn, tokenOut, amountIn, minOut, options = {}) {
    if (!this.wallet) throw new Error('Wallet required for execution');

    const { slippage = 1, deadlineMinutes = 20, gasLimitMultiplier = 1.2 } = options;
    const deadline = Math.floor(Date.now() / 1000) + (deadlineMinutes * 60);

    try {
      // Approval if needed
      const tokenContract = new ethers.Contract(tokenIn, ERC20_ABI, this.wallet);
      const allowance = await tokenContract.allowance(this.wallet.address, UNISWAP_V3_ROUTER);
      if (allowance < amountIn) {
        const approveTx = await tokenContract.approve(UNISWAP_V3_ROUTER, ethers.MaxUint256);
        await approveTx.wait();
        console.log('✅ Approved tokens for swap');
      }

      // Nonce and gas
      const nonce = await this.wallet.getNonce('pending');
      const feeData = await this.provider.getFeeData();
      const gasPrice = feeData.maxFeePerGas || ethers.parseUnits('30', 'gwei');

      const params = {
        tokenIn,
        tokenOut,
        fee: (await this.findBestPool(tokenIn, tokenOut)).fee,
        recipient: this.wallet.address,
        deadline,
        amountIn,
        amountOutMinimum: minOut,
        sqrtPriceLimitX96: 0
      };

      const gasEstimate = await this.router.estimateGas.exactInputSingle(params);
      const tx = await this.router.exactInputSingle(params, {
        value: tokenIn === ethers.ZeroAddress ? amountIn : 0, // Native if MATIC
        nonce,
        gasLimit: gasEstimate * BigInt(Math.floor(gasLimitMultiplier * 100)) / 100n,
        gasPrice,
        ...options
      });

      const receipt = await tx.wait();
      console.log(`✅ Swap executed: ${receipt.hash}`);
      return { success: true, txHash: receipt.hash, gasUsed: receipt.gasUsed };
    } catch (error) {
      console.error('Swap execution failed:', error.message);
      return { success: false, error: error.message };
    }
  }

  async getSwapQuote(tokenIn, tokenOut, amountIn) {
    return this.getQuote(tokenIn, tokenOut, amountIn);
  }

  async getTradablePairs(token, commonTokens) {
    const pairs = [];
    for (const otherToken of commonTokens) {
      if (token.toLowerCase() === otherToken.toLowerCase()) continue;
      const pool = await this.findBestPool(token, otherToken);
      if (pool && pool.liquidity > 0n) {
        pairs.push({
          tokenA: token,
          tokenB: otherToken,
          pool: pool.address,
          fee: pool.fee,
          liquidity: pool.liquidity
        });
      }
    }
    return pairs;
  }

  async buildLiquidationPaths(collateralAsset, debtAsset, commonTokens) {
    const paths = [];
    const directPool = await this.findBestPool(collateralAsset, debtAsset);
    if (directPool) {
      paths.push({ type: 'direct', path: [collateralAsset, debtAsset], pools: [directPool], hops: 1 });
    }

    for (const intermediate of commonTokens) {
      if (intermediate === collateralAsset || intermediate === debtAsset) continue;
      const pool1 = await this.findBestPool(collateralAsset, intermediate);
      const pool2 = await this.findBestPool(intermediate, debtAsset);
      if (pool1 && pool2) {
        paths.push({ type: 'two-hop', path: [collateralAsset, intermediate, debtAsset], pools: [pool1, pool2], hops: 2 });
      }
    }
    return paths.sort((a, b) => a.hops - b.hops);
  }

  async estimateLiquidationProfit(collateralAmount, collateralAsset, debtAsset, debtToCover, slippage = 1) {
    try {
      const quote = await this.getQuote(collateralAsset, debtAsset, collateralAmount, slippage);
      if (!quote) return null;

      const collateralValueInDebt = quote.amountOut;
      const profit = collateralValueInDebt - debtToCover;
      const gasEstimate = ethers.parseEther('0.0005'); // ~0.0005 MATIC
      const netProfit = profit - gasEstimate;

      return {
        profit,
        netProfit,
        collateralValueInDebt,
        profitable: netProfit > 0n,
        pool: quote.pool,
        fee: quote.fee,
        minOut: quote.minOut,
        gasEstimate
      };
    } catch (error) {
      console.error('Liquidation estimate error:', error.message);
      return null;
    }
  }
}

function getCommonTokens() {
  return {
    USDC: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', // Polygon native USDC
    USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
    DAI: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063',
    WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
    WBTC: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6',
    WMATIC: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
    LINK: '0x53E0bca35eC356BD5ddDFebbD1Fc0fD03FaBad39',
    AAVE: '0xD6DF932A45C0f255f85145f286eA0b292B21C90B',
    UNI: '0xb33EaAd8d922B1083446DC23f610c2567fB5180f',
    CRV: '0x172370d5Cd63279eFa6d502DAB29171933a610AF'
  };
}

function getCommonTokensArray() {
  return Object.values(getCommonTokens());
}

async function generateAssetPairs(provider, userAddress) {
  const uniswap = new UniswapHelper(provider);
  const commonTokens = getCommonTokensArray();
  const validPairs = [];
  console.log('🔍 Scanning pools for pairs...');
  for (let i = 0; i < commonTokens.length; i++) {
    for (let j = 0; j < commonTokens.length; j++) {
      if (i === j) continue;
      const hasPool = await uniswap.hasLiquidity(commonTokens[i], commonTokens[j]);
