// uniswap-helper.js
const { ethers } = require('ethers');

const UNISWAP_V3_FACTORY = '0x1F98431c8aD98523631AE4a59f267346ea31F984';
const UNISWAP_V3_QUOTER = '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6';
const UNISWAP_V3_ROUTER = '0xE592427A0AEce92De3Edee1F18E0157C05861564';

const FACTORY_ABI = [
  'function getPool(address tokenA, address tokenB, uint24 fee) view returns (address pool)'
];

const QUOTER_ABI = [
  'function quoteExactInputSingle(address tokenIn, address tokenOut, uint24 fee, uint256 amountIn, uint160 sqrtPriceLimitX96) view returns (uint256 amountOut)',
  'function quoteExactOutputSingle(address tokenIn, address tokenOut, uint24 fee, uint256 amountOut, uint160 sqrtPriceLimitX96) view returns (uint256 amountIn)'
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
  'function balanceOf(address) view returns (uint256)'
];

const FEE_TIERS = [500, 3000, 10000]; // 0.05%, 0.3%, 1%

class UniswapHelper {
  constructor(provider) {
    this.provider = provider;
    this.factory = new ethers.Contract(UNISWAP_V3_FACTORY, FACTORY_ABI, provider);
    this.quoter = new ethers.Contract(UNISWAP_V3_QUOTER, QUOTER_ABI, provider);
    this.poolCache = new Map();
    this.decimalsCache = new Map();
  }

  async getTokenDecimals(tokenAddress) {
    const cacheKey = tokenAddress.toLowerCase();
    if (this.decimalsCache.has(cacheKey)) {
      return this.decimalsCache.get(cacheKey);
    }
    try {
      const token = new ethers.Contract(tokenAddress, ERC20_ABI, this.provider);
      const decimals = await token.decimals();
      this.decimalsCache.set(cacheKey, decimals);
      return decimals;
    } catch (error) {
      console.error(`Error fetching decimals for ${tokenAddress}: ${error.message}`);
      return 18;
    }
  }

  async findBestPool(tokenA, tokenB) {
    const cacheKey = `${tokenA.toLowerCase()}-${tokenB.toLowerCase()}`;
    if (this.poolCache.has(cacheKey)) {
      return this.poolCache.get(cacheKey);
    }
    let bestPool = null;
    let bestLiquidity = 0n;

    for (const fee of FEE_TIERS) {
      try {
        const poolAddress = await this.factory.getPool(tokenA, tokenB, fee);
        if (poolAddress === ethers.ZeroAddress) continue;
        const pool = new ethers.Contract(poolAddress, POOL_ABI, this.provider);
        const liquidity = await pool.liquidity();
        if (liquidity > bestLiquidity) {
          bestLiquidity = liquidity;
          bestPool = { address: poolAddress, fee, liquidity };
        }
      } catch (error) {}
    }
    if (bestPool) {
      this.poolCache.set(cacheKey, bestPool);
    }
    return bestPool;
  }

  async hasLiquidity(tokenA, tokenB, minLiquidityUSD = 10000) {
    const pool = await this.findBestPool(tokenA, tokenB);
    if (!pool) return false;
    return pool.liquidity > 0n;
  }

  async getQuote(tokenIn, tokenOut, amountIn) {
    try {
      const pool = await this.findBestPool(tokenIn, tokenOut);
      if (!pool) {
        console.warn(`No Uniswap pool found for ${tokenIn} -> ${tokenOut}`);
        return null;
      }
      const amountOut = await this.quoter.quoteExactInputSingle.staticCall(
        tokenIn,
        tokenOut,
        pool.fee,
        amountIn,
        0
      );
      return {
        amountOut,
        pool: pool.address,
        fee: pool.fee
      };
    } catch (error) {
      console.error(`Quote error for ${tokenIn} -> ${tokenOut}: ${error.message}`);
      return null;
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
      paths.push({
        type: 'direct',
        path: [collateralAsset, debtAsset],
        pools: [directPool],
        hops: 1
      });
    }
    for (const intermediateToken of commonTokens) {
      if (intermediateToken === collateralAsset || intermediateToken === debtAsset) continue;
      const pool1 = await this.findBestPool(collateralAsset, intermediateToken);
      const pool2 = await this.findBestPool(intermediateToken, debtAsset);
      if (pool1 && pool2) {
        paths.push({
          type: 'two-hop',
          path: [collateralAsset, intermediateToken, debtAsset],
          pools: [pool1, pool2],
          hops: 2
        });
      }
    }
    return paths;
  }

  async estimateLiquidationProfit(collateralAmount, collateralAsset, debtAsset, debtToCover) {
    try {
      const quote = await this.getQuote(collateralAsset, debtAsset, collateralAmount);
      if (!quote) return null;
      const collateralValueInDebt = quote.amountOut;
      const profit = collateralValueInDebt - debtToCover;
      return {
        profit,
        collateralValueInDebt,
        profitable: profit > 0n,
        pool: quote.pool,
        fee: quote.fee
      };
    } catch (error) {
      console.error(`Liquidation profit estimate error: ${error.message}`);
      return null;
    }
  }
}

function getCommonTokens() {
  return {
    USDC: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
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
  console.log('🔍 Scanning Uniswap pools for valid trading pairs...');
  for (let i = 0; i < commonTokens.length; i++) {
    for (let j = 0; j < commonTokens.length; j++) {
      if (i === j) continue;
      const collateral = commonTokens[i];
      const debt = commonTokens[j];
      const hasPool = await uniswap.hasLiquidity(collateral, debt);
      if (hasPool) {
        validPairs.push({
          borrower: userAddress,
          collateralAsset: collateral,
          debtAsset: debt
        });
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  console.log(`✅ Found ${validPairs.length} valid trading pairs`);
  return validPairs;
}

async function getBestLiquidationPath(provider, collateralAsset, debtAsset) {
  const uniswap = new UniswapHelper(provider);
  const commonTokens = getCommonTokensArray();
  const paths = await uniswap.buildLiquidationPaths(collateralAsset, debtAsset, commonTokens);
  if (paths.length === 0) return null;
  paths.sort((a, b) => a.hops - b.hops);
  return paths[0];
}

module.exports = {
  UniswapHelper,
  getCommonTokens,
  getCommonTokensArray,
  generateAssetPairs,
  getBestLiquidationPath,
  UNISWAP_V3_ROUTER,
  UNISWAP_V3_QUOTER,
  UNISWAP_V3_FACTORY
};
