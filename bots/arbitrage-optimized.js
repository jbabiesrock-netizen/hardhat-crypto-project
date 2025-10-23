// arbitrage-bot-optimized.js - PRODUCTION-READY MULTI-CHAIN VERSION
const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const StatsManager = require('../shared/stats-manager');
const { VolatilityMonitor } = require('../utils/volatility-monitor');
require('dotenv').config();

// ============================================================================
// NETWORK CONFIGURATIONS
// ============================================================================
const NETWORK_CONFIGS = {
  polygon: {
    name: 'Polygon',
    chainId: 137,
    nativeCurrency: 'MATIC',
    rpcUrls: [
      process.env.POLYGON_RPC_URL,
      'https://polygon-rpc.com',
      'https://rpc-mainnet.matic.network',
      'https://polygon-mainnet.infura.io/v3/' + process.env.INFURA_KEY
    ],
    privateRpc: process.env.POLYGON_PRIVATE_RPC, // For MEV protection
    tokens: {
      WMATIC: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
      USDC: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
      USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
      WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
      WBTC: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6',
      DAI: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063'
    },
    dexs: [
      {
        name: 'Uniswap V3',
        type: 'v3',
        router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
        factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984',
        feeTiers: [500, 3000, 10000],
        enabled: true
      },
      {
        name: 'QuickSwap V3',
        type: 'v3',
        router: '0xf5b509bB0909a69B1c207E495f687a596C168E12',
        quoter: '0xa15F0D7377B2A0C0c10db057f641beD21028FC89',
        factory: '0x411b0fAcC3489691f28ad58c47006AF5E3Ab3A28',
        feeTiers: [500, 3000, 10000],
        enabled: true
      },
      {
        name: 'SushiSwap V2',
        type: 'v2',
        router: '0x1b02dA8Cb0d097eB8D57A175b88c7D8b47997506',
        factory: '0xc35DADB65012eC5796536bD9864eD8773aBc74C4',
        enabled: true
      },
      {
        name: 'QuickSwap V2',
        type: 'v2',
        router: '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff',
        factory: '0x5757371414417b8C6CAad45bAeF941aBc7d3Ab32',
        enabled: true
      },
      {
        name: 'Balancer V2',
        type: 'balancer',
        vault: '0xBA12222222228d8Ba445958a75a0704d566BF2C8',
        enabled: true
      }
    ],
    gasSettings: {
      maxGasPrice: ethers.utils.parseUnits('500', 'gwei'),
      priorityFee: ethers.utils.parseUnits('30', 'gwei'),
      gasMultiplier: 1.2
    }
  },
  arbitrum: {
    name: 'Arbitrum',
    chainId: 42161,
    nativeCurrency: 'ETH',
    rpcUrls: [
      process.env.ARBITRUM_RPC_URL,
      'https://arb1.arbitrum.io/rpc',
      'https://arbitrum-mainnet.infura.io/v3/' + process.env.INFURA_KEY
    ],
    tokens: {
      WETH: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
      USDC: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
      USDT: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
      WBTC: '0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f',
      ARB: '0x912CE59144191C1204E64559FE8253a0e49E6548'
    },
    dexs: [
      {
        name: 'Uniswap V3',
        type: 'v3',
        router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
        factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984',
        feeTiers: [500, 3000, 10000],
        enabled: true
      },
      {
        name: 'SushiSwap V2',
        type: 'v2',
        router: '0x1b02dA8Cb0d097eB8D57A175b88c7D8b47997506',
        factory: '0xc35DADB65012eC5796536bD9864eD8773aBc74C4',
        enabled: true
      },
      {
        name: 'Camelot V2',
        type: 'v2',
        router: '0xc873fEcbd354f5A56E00E710B90EF4201db2448d',
        factory: '0x6EcCab422D763aC031210895C81787E87B43A652',
        enabled: true
      },
      {
        name: 'Balancer V2',
        type: 'balancer',
        vault: '0xBA12222222228d8Ba445958a75a0704d566BF2C8',
        enabled: true
      }
    ],
    gasSettings: {
      maxGasPrice: ethers.utils.parseUnits('0.1', 'gwei'),
      priorityFee: ethers.utils.parseUnits('0.01', 'gwei'),
      gasMultiplier: 1.1
    }
  },
  base: {
    name: 'Base',
    chainId: 8453,
    nativeCurrency: 'ETH',
    rpcUrls: [
      process.env.BASE_RPC_URL,
      'https://mainnet.base.org',
      'https://base-mainnet.infura.io/v3/' + process.env.INFURA_KEY
    ],
    tokens: {
      WETH: '0x4200000000000000000000000000000000000006',
      USDC: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      DAI: '0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb'
    },
    dexs: [
      {
        name: 'Uniswap V3',
        type: 'v3',
        router: '0x2626664c2603336E57B271c5C0b26F421741e481',
        quoter: '0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a',
        factory: '0x33128a8fC17869897dcE68Ed026d694621f6FDfD',
        feeTiers: [500, 3000, 10000],
        enabled: true
      },
      {
        name: 'BaseSwap',
        type: 'v2',
        router: '0x327Df1E6de05895d2ab08513aaDD9313Fe505d86',
        factory: '0xFDa619b6d20975be80A10332cD39b9a4b0FAa8BB',
        enabled: true
      }
    ],
    gasSettings: {
      maxGasPrice: ethers.utils.parseUnits('0.05', 'gwei'),
      priorityFee: ethers.utils.parseUnits('0.01', 'gwei'),
      gasMultiplier: 1.1
    }
  }
};

// ============================================================================
// ABIs
// ============================================================================
const ABIS = {
  ERC20: [
    'function balanceOf(address) view returns (uint256)',
    'function approve(address, uint256) returns (bool)',
    'function allowance(address, address) view returns (uint256)',
    'function decimals() view returns (uint8)'
  ],
  V2_ROUTER: [
    'function getAmountsOut(uint256, address[]) view returns (uint256[])',
    'function swapExactETHForTokens(uint256, address[], address, uint256) payable returns (uint256[])',
    'function swapExactTokensForETH(uint256, uint256, address[], address, uint256) returns (uint256[])',
    'function swapExactTokensForTokens(uint256, uint256, address[], address, uint256) returns (uint256[])'
  ],
  V3_QUOTER: [
    'function quoteExactInputSingle((address,address,uint256,uint24,uint160)) external returns (uint256,uint160,uint32,uint256)'
  ],
  V3_ROUTER: [
    'function exactInputSingle((address,address,uint24,address,uint256,uint256,uint256,uint160)) payable returns (uint256)'
  ],
  BALANCER_VAULT: [
    'function queryBatchSwap(uint8,tuple(bytes32,uint256,uint256,uint256,bytes)[],address[],tuple(address,bool,address,bool)) returns (int256[])'
  ]
};

// ============================================================================
// TRADING PAIRS - Multi-hop capable
// ============================================================================
const generateTradingPairs = (tokens) => {
  const pairs = [];
  const tokenList = Object.entries(tokens);
  
  // Direct pairs (2-hop)
  for (let i = 0; i < tokenList.length; i++) {
    for (let j = i + 1; j < tokenList.length; j++) {
      pairs.push({
        name: `${tokenList[i][0]}-${tokenList[j][0]}`,
        path: [tokenList[i][1], tokenList[j][1]],
        symbols: [tokenList[i][0], tokenList[j][0]],
        hops: 2
      });
    }
  }
  
  // Multi-hop pairs (3-hop) - High value routes
  const multiHopRoutes = [
    ['WMATIC', 'USDC', 'WETH'], // MATIC->USDC->ETH->MATIC
    ['WMATIC', 'USDT', 'WETH'],
    ['WETH', 'USDC', 'WBTC'],
    ['WMATIC', 'DAI', 'USDC']
  ];
  
  multiHopRoutes.forEach(route => {
    if (route.every(sym => tokens[sym])) {
      pairs.push({
        name: route.join('-'),
        path: route.map(sym => tokens[sym]),
        symbols: route,
        hops: route.length
      });
    }
  });
  
  return pairs;
};

// ============================================================================
// OPTIMIZED ARBITRAGE BOT
// ============================================================================
class OptimizedArbitrageBot extends EventEmitter {
  constructor(config = {}) {
    super();
    
    this.network = config.network || 'polygon';
    this.networkConfig = NETWORK_CONFIGS[this.network];
    
    if (!this.networkConfig) {
      throw new Error(`Unsupported network: ${this.network}`);
    }
    
    // Retry configuration
    this.retryConfig = {
      maxRetries: 3,
      baseDelay: 2000, // 2 seconds
      gasMultiplier: 1.2 // Increase gas by 20% per retry
    };
    
    // Multi-provider setup with fallbacks
    this.providers = this.networkConfig.rpcUrls
      .filter(url => url)
      .map(url => new ethers.providers.JsonRpcProvider(url));
    
    this.provider = this.providers[0];
    this.currentProviderIndex = 0;
    
    // Private RPC for MEV protection (optional)
    this.privateProvider = this.networkConfig.privateRpc 
      ? new ethers.providers.JsonRpcProvider(this.networkConfig.privateRpc)
      : null;
    
    this.wallet = config.privateKey
      ? new ethers.Wallet(config.privateKey, this.provider)
      : null;
    
    // OPTIMIZED profit thresholds
    this.minProfitThreshold = config.minProfitThreshold || ethers.utils.parseEther('0.002'); // 0.002 native token
    this.minProfitPercent = config.minProfitPercent || 1.2; // 1.2%
    this.maxProfitPercent = 15; // Sanity check - anything above likely bad data
    this.gasReserve = ethers.utils.parseEther('0.05');
    this.maxTradeSize = ethers.utils.parseEther(config.tradeAmount || '1.0');
    
    // State
    this.isRunning = false;
    this.lastError = null;
    this.opportunitiesFound = 0;
    this.totalTrades = 0;
    this.successfulTrades = 0;
    this.failedTrades = 0;
    this.netProfit = 0;
    this.gasSpent = 0;
    this.trades = [];
    
    // DEX Performance tracking
    this.dexPerformance = new Map();
    
    // Stats manager
    const statsName = `arbitrage-${this.network}`;
    this.stats = new StatsManager(statsName);
    
    // Volatility monitoring
    this.volatilityMonitor = new VolatilityMonitor(this.provider, {
      normalScanInterval: 30000,      // 30s normal
      highVolatilityScanInterval: 10000, // 10s high volatility
      highVolatilityThreshold: 1.5
    });
    
    // Configuration
    this.dexs = this.networkConfig.dexs.filter(dex => dex.enabled);
    this.tradingPairs = generateTradingPairs(this.networkConfig.tokens);
    
    // Cache
    this.cachedBalance = null;
    this.balanceCacheTime = 0;
    this.balanceCacheDuration = 10000; // 10s
    this.quoteCache = new Map();
    this.quoteCacheDuration = 5000; // 5s for quotes
    
    // Gas estimation cache
    this.gasEstimateCache = {
      price: null,
      timestamp: 0,
      duration: 15000 // 15s
    };
    
    this.emit('log', `🚀 ${this.networkConfig.name} ArbitrageBot initialized`);
    this.emit('log', `📊 DEXs: ${this.dexs.length} | Pairs: ${this.tradingPairs.length}`);
  }
  
  // ============================================================================
  // PROVIDER MANAGEMENT
  // ============================================================================
  async switchProvider() {
    this.currentProviderIndex = (this.currentProviderIndex + 1) % this.providers.length;
    this.provider = this.providers[this.currentProviderIndex];
    
    if (this.wallet) {
      this.wallet = this.wallet.connect(this.provider);
    }
    
    this.emit('log', `🔄 Switched to backup RPC provider ${this.currentProviderIndex + 1}`);
  }
  
  async executeWithRetry(fn, retries = 2) {
    for (let i = 0; i < retries; i++) {
      try {
        return await fn();
      } catch (error) {
        if (i === retries - 1) throw error;
        
        if (error.code === 'TIMEOUT' || error.code === 'SERVER_ERROR') {
          await this.switchProvider();
          await new Promise(resolve => setTimeout(resolve, 1000));
        } else {
          throw error;
        }
      }
    }
  }
  
  // ============================================================================
  // BALANCE & TOKEN UTILITIES
  // ============================================================================
  async getCachedBalance() {
    const now = Date.now();
    if (this.cachedBalance && (now - this.balanceCacheTime) < this.balanceCacheDuration) {
      return this.cachedBalance;
    }
    
    try {
      this.cachedBalance = await this.executeWithRetry(() => 
        this.provider.getBalance(this.wallet.address)
      );
      this.balanceCacheTime = now;
      return this.cachedBalance;
    } catch (error) {
      if (this.cachedBalance) {
        this.emit('log', '⚠️ Using cached balance due to RPC error');
        return this.cachedBalance;
      }
      throw error;
    }
  }
  
  getTokenDecimals(tokenAddress) {
    const addr = tokenAddress.toLowerCase();
    // Check network-specific tokens
    for (const [symbol, address] of Object.entries(this.networkConfig.tokens)) {
      if (address.toLowerCase() === addr) {
        if (symbol.includes('USDC') || symbol.includes('USDT')) return 6;
        if (symbol.includes('WBTC')) return 8;
        return 18;
      }
    }
    return 18; // Default
  }
  
  // ============================================================================
  // QUOTE FETCHING - PARALLEL & CACHED
  // ============================================================================
  // TRANSACTION RETRY LOGIC
  // ============================================================================
  async executeWithRetry(txFunction, description = 'Transaction') {
    let lastError;
    
    for (let attempt = 0; attempt < this.retryConfig.maxRetries; attempt++) {
      try {
        const gasMultiplier = 1 + (attempt * (this.retryConfig.gasMultiplier - 1));
        this.emit('log', `🔄 ${description} - Attempt ${attempt + 1}/${this.retryConfig.maxRetries} (gas: ${(gasMultiplier * 100).toFixed(0)}%)`);
        
        const result = await txFunction(gasMultiplier);
        
        if (attempt > 0) {
          this.emit('log', `✅ ${description} succeeded on retry ${attempt + 1}`);
        }
        
        return result;
      } catch (error) {
        lastError = error;
        const errorMsg = error.message || error.toString();
        
        // Don't retry on certain errors
        if (errorMsg.includes('insufficient funds') ||
            errorMsg.includes('nonce') ||
            errorMsg.includes('already known') ||
            errorMsg.includes('replacement transaction underpriced')) {
          this.emit('log', `❌ ${description} failed (non-retryable): ${errorMsg.substring(0, 100)}`);
          throw error;
        }
        
        if (attempt < this.retryConfig.maxRetries - 1) {
          const delay = this.retryConfig.baseDelay * (attempt + 1);
          this.emit('log', `⚠️ ${description} failed, retrying in ${delay}ms: ${errorMsg.substring(0, 100)}`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    
    this.emit('log', `❌ ${description} failed after ${this.retryConfig.maxRetries} attempts`);
    throw lastError;
  }
  
  // ============================================================================
  getCacheKey(dex, tokenIn, tokenOut, amountIn, feeTier = null) {
    return `${dex}-${tokenIn}-${tokenOut}-${amountIn.toString()}-${feeTier}`;
  }
  
  getCachedQuote(key) {
    const cached = this.quoteCache.get(key);
    if (cached && (Date.now() - cached.timestamp) < this.quoteCacheDuration) {
      return cached.quote;
    }
    return null;
  }
  
  setCachedQuote(key, quote) {
    this.quoteCache.set(key, { quote, timestamp: Date.now() });
    
    // Cleanup old cache entries (keep last 100)
    if (this.quoteCache.size > 100) {
      const firstKey = this.quoteCache.keys().next().value;
      this.quoteCache.delete(firstKey);
    }
  }
  
  async getQuoteV3(dex, tokenIn, tokenOut, amountIn, feeTier) {
    const cacheKey = this.getCacheKey(dex.name, tokenIn, tokenOut, amountIn, feeTier);
    const cached = this.getCachedQuote(cacheKey);
    if (cached) return cached;
    
    try {
      const quoter = new ethers.Contract(dex.quoter, ABIS.V3_QUOTER, this.provider);
      const params = {
        tokenIn,
        tokenOut,
        amountIn,
        fee: feeTier,
        sqrtPriceLimitX96: 0
      };
      
      const result = await quoter.callStatic.quoteExactInputSingle(params);
      const amountOut = result[0] || result;
      
      if (!amountOut || amountOut === 0n) return null;
      
      const quote = {
        dex: dex.name,
        type: 'v3',
        router: dex.router,
        quoter: dex.quoter,
        feeTier,
        amountOut,
        tokenIn,
        tokenOut
      };
      
      this.setCachedQuote(cacheKey, quote);
      return quote;
    } catch (error) {
      return null;
    }
  }
  
  async getQuoteV2(dex, tokenIn, tokenOut, amountIn) {
    const cacheKey = this.getCacheKey(dex.name, tokenIn, tokenOut, amountIn);
    const cached = this.getCachedQuote(cacheKey);
    if (cached) return cached;
    
    try {
      const router = new ethers.Contract(dex.router, ABIS.V2_ROUTER, this.provider);
      const path = [tokenIn, tokenOut];
      const amounts = await router.getAmountsOut(amountIn, path);
      const amountOut = amounts[amounts.length - 1];
      
      if (!amountOut || amountOut === 0n) return null;
      
      const quote = {
        dex: dex.name,
        type: 'v2',
        router: dex.router,
        amountOut,
        tokenIn,
        tokenOut,
        path
      };
      
      this.setCachedQuote(cacheKey, quote);
      return quote;
    } catch (error) {
      return null;
    }
  }
  
  async getAllQuotes(tokenIn, tokenOut, amountIn) {
    const quotePromises = [];
    
    for (const dex of this.dexs) {
      if (dex.type === 'v3') {
        for (const feeTier of dex.feeTiers || [3000]) {
          quotePromises.push(
            this.getQuoteV3(dex, tokenIn, tokenOut, amountIn, feeTier)
              .catch(() => null)
          );
        }
      } else if (dex.type === 'v2') {
        quotePromises.push(
          this.getQuoteV2(dex, tokenIn, tokenOut, amountIn)
            .catch(() => null)
        );
      }
      // Add Balancer support here if needed
    }
    
    // Parallel execution - MUCH faster!
    const results = await Promise.all(quotePromises);
    return results.filter(quote => quote !== null);
  }
  
  // ============================================================================
  // GAS ESTIMATION - OPTIMIZED
  // ============================================================================
  async getGasPrice() {
    const now = Date.now();
    if (this.gasEstimateCache.price && 
        (now - this.gasEstimateCache.timestamp) < this.gasEstimateCache.duration) {
      return this.gasEstimateCache.price;
    }
    
    try {
      const feeData = await this.provider.getFeeData();
      const gasPrice = feeData.maxFeePerGas || feeData.gasPrice || 
                      this.networkConfig.gasSettings.maxGasPrice;
      
      this.gasEstimateCache.price = gasPrice;
      this.gasEstimateCache.timestamp = now;
      
      return gasPrice;
    } catch (error) {
      return this.networkConfig.gasSettings.maxGasPrice;
    }
  }
  
  async estimateGasCost(type = 'v2') {
    try {
      const gasPrice = await this.getGasPrice();
      
      // Realistic gas estimates based on transaction type
      const gasEstimates = {
        'v2': 150000n,      // V2 swap
        'v3': 180000n,      // V3 swap
        'flash': 280000n,   // Flash loan arb
        'multihop': 250000n // Multi-hop route
      };
      
      const estimatedGas = gasEstimates[type] || gasEstimates['v2'];
      const multiplier = BigInt(Math.floor(this.networkConfig.gasSettings.gasMultiplier * 100));
      
      return (gasPrice * estimatedGas * multiplier) / 100n;
    } catch (error) {
      // Conservative fallback
      return ethers.utils.parseEther('0.05');
    }
  }
  
  // ============================================================================
  // ARBITRAGE SCANNING - OPTIMIZED
  // ============================================================================
  async scanForArbitrage() {
    if (!this.isRunning) return;
    
    this.emit('log', `🔍 Scanning ${this.networkConfig.name}...`);
    
    try {
      const balance = await this.getCachedBalance();
      const balanceFormatted = parseFloat(ethers.utils.formatEther(balance));
      
      if (balance < this.gasReserve) {
        this.emit('log', `⚠️ Low balance: ${balanceFormatted.toFixed(4)} ${this.networkConfig.nativeCurrency}`);
        return;
      }
      
      // Check USDC balance for trading
      let usdcBalance = 0n;
      let usdcFormatted = 0;
      try {
        const usdcContract = new ethers.Contract(
          this.networkConfig.tokens.USDC,
          ['function balanceOf(address) view returns (uint256)'],
          this.provider
        );
        usdcBalance = await usdcContract.balanceOf(this.wallet.address);
        usdcFormatted = parseFloat(ethers.utils.formatUnits(usdcBalance, 6));
        this.emit('log', `💵 USDC balance: ${usdcFormatted.toFixed(2)} USDC`);
      } catch (e) {
        this.emit('log', `⚠️ Could not check USDC balance: ${e.message}`);
      }
      
      // Prefer USDC trading if available
      let tradeSize, tradeSizeFormatted, baseToken;
      if (usdcBalance > ethers.utils.parseUnits('1', 6)) {
        // Trade with USDC
        tradeSize = usdcBalance.mul(80).div(100); // Use 80% of USDC
        tradeSizeFormatted = parseFloat(ethers.utils.formatUnits(tradeSize, 6));
        baseToken = 'USDC';
        this.emit('log', `💰 Trading with USDC: ${tradeSizeFormatted.toFixed(2)} USDC`);
      } else {
        // Fall back to native token
        const availableForTrade = balance.sub(this.gasReserve);
        tradeSize = availableForTrade.lt(this.maxTradeSize) ? availableForTrade : this.maxTradeSize;
        tradeSizeFormatted = parseFloat(ethers.utils.formatEther(tradeSize));
        baseToken = this.networkConfig.nativeCurrency;
        
        if (tradeSize.lt(ethers.utils.parseEther('0.01'))) {
          this.emit('log', `⚠️ Insufficient balance for trades`);
          return;
        }
        
        this.emit('log', `💰 Trading with ${baseToken}: ${tradeSizeFormatted.toFixed(4)}`);
      }
      
      // Scan pairs in parallel batches
      const batchSize = 5;
      for (let i = 0; i < this.tradingPairs.length; i += batchSize) {
        const batch = this.tradingPairs.slice(i, i + batchSize);
        const opportunities = await Promise.all(
          batch.map(pair => this.evaluatePair(pair, tradeSize))
        );
        
        // Find best opportunity in this batch
        const validOpps = opportunities.filter(opp => opp !== null);
        if (validOpps.length > 0) {
          // Sort by profit
          validOpps.sort((a, b) => b.netProfit - a.netProfit);
          const best = validOpps[0];
          
          // Execute best opportunity
          await this.executeArbitrage(best);
          return; // One trade at a time
        }
      }
      
      this.emit('log', `No profitable opportunities found`);
      this.updateStats();
      
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Scan failed: ${error.message}`);
      this.stats.addLog(`❌ Scan error: ${error.message}`, 'error');
    }
  }
  
  async evaluatePair(pair, tradeSize) {
    try {
      const quotes = await this.getAllQuotes(pair.path[0], pair.path[pair.path.length - 1], tradeSize);
      
      if (quotes.length < 2) return null;
      
      // Sort by output
      quotes.sort((a, b) => Number(b.amountOut - a.amountOut));
      
      const bestSell = quotes[0];
      const bestBuy = quotes[quotes.length - 1];
      
      if (bestSell.dex === bestBuy.dex) return null;
      
      const decimals = this.getTokenDecimals(pair.path[pair.path.length - 1]);
      const sellAmount = parseFloat(ethers.utils.formatUnits(bestSell.amountOut, decimals));
      const buyAmount = parseFloat(ethers.utils.formatUnits(bestBuy.amountOut, decimals));
      
      // Track price for volatility
      const avgPrice = (sellAmount + buyAmount) / 2;
      this.volatilityMonitor.addPrice(pair.name, avgPrice);
      
      // Sanity check
      if (Math.abs(sellAmount - buyAmount) / buyAmount > 0.25) {
        return null; // Likely bad quote
      }
      
      const grossProfit = sellAmount - buyAmount;
      const tradeSizeFloat = parseFloat(ethers.utils.formatEther(tradeSize));
      
      // Estimate costs
      const gasType = pair.hops > 2 ? 'multihop' : bestBuy.type;
      const gasCost = await this.estimateGasCost(gasType);
      const gasCostFloat = parseFloat(ethers.utils.formatEther(gasCost));
      
      const swapFeePercent = 0.003; // 0.3% typical
      const swapFee = tradeSizeFloat * swapFeePercent * pair.hops;
      
      const totalCosts = gasCostFloat + swapFee;
      const netProfit = (grossProfit * tradeSizeFloat) - totalCosts;
      const profitPercent = (netProfit / tradeSizeFloat) * 100;
      
      // Validation with stricter bounds
      const minProfit = parseFloat(ethers.utils.formatEther(this.minProfitThreshold));
      
      const isValid = 
        netProfit > minProfit &&
        profitPercent > this.minProfitPercent &&
        profitPercent < this.maxProfitPercent &&
        netProfit > gasCostFloat * 2.5;
      
      if (isValid) {
        return {
          pair,
          buyQuote: bestBuy,
          sellQuote: bestSell,
          tradeSize,
          grossProfit,
          netProfit,
          profitPercent,
          gasCost: gasCostFloat,
          swapFee,
          totalCosts
        };
      }
      
      return null;
      
    } catch (error) {
      return null;
    }
  }
  
  // ============================================================================
  // EXECUTION
  // ============================================================================
  async executeArbitrage(opportunity) {
    this.totalTrades++;
    this.opportunitiesFound++;
    
    const { pair, buyQuote, sellQuote, tradeSize, netProfit, profitPercent } = opportunity;
    
    this.emit('log', `🎯 OPPORTUNITY: ${pair.name}`);
    this.emit('log', `   Buy: ${buyQuote.dex} | Sell: ${sellQuote.dex}`);
    this.emit('log', `   Expected: ${netProfit.toFixed(6)} ${this.networkConfig.nativeCurrency} (${profitPercent.toFixed(2)}%)`);
    
    this.stats.addLog(`🎯 Opportunity: ${pair.name} on ${buyQuote.dex}/${sellQuote.dex}`);
    this.stats.incrementCounter('opportunities');
    
    try {
      // Use private RPC for execution if available (MEV protection)
      const execProvider = this.privateProvider || this.provider;
      const execWallet = this.wallet.connect(execProvider);
      
      const initialBalance = await this.getCachedBalance();
      
      // STEP 1: Buy on cheaper DEX (with retry logic)
      this.emit('log', `📤 Step 1: Buying on ${buyQuote.dex}...`);
      
      const buyTx = await this.executeWithRetry(async (gasMultiplier) => {
        const gasPrice = await this.getGasPrice();
        const adjustedGasPrice = (gasPrice * BigInt(Math.floor(gasMultiplier * 100))) / 100n;
        const gasSettings = {
          maxFeePerGas: adjustedGasPrice,
          maxPriorityFeePerGas: this.networkConfig.gasSettings.priorityFee,
          gasLimit: 300000
        };
        
        if (buyQuote.type === 'v3') {
          const router = new ethers.Contract(buyQuote.router, ABIS.V3_ROUTER, execWallet);
          const params = {
            tokenIn: buyQuote.tokenIn,
            tokenOut: buyQuote.tokenOut,
            fee: buyQuote.feeTier,
            recipient: execWallet.address,
            deadline: Math.floor(Date.now() / 1000) + 300,
            amountIn: tradeSize,
            amountOutMinimum: (buyQuote.amountOut * 99n) / 100n, // 1% slippage
            sqrtPriceLimitX96: 0
          };
          
          const isNative = this.isNativeToken(buyQuote.tokenIn);
          return await router.exactInputSingle(params, {
            ...gasSettings,
            value: isNative ? tradeSize : 0
          });
        } else if (buyQuote.type === 'v2') {
          const router = new ethers.Contract(buyQuote.router, ABIS.V2_ROUTER, execWallet);
          const minOut = (buyQuote.amountOut * 99n) / 100n;
          
          if (this.isNativeToken(buyQuote.tokenIn)) {
            return await router.swapExactETHForTokens(
              minOut,
              buyQuote.path || [buyQuote.tokenIn, buyQuote.tokenOut],
              execWallet.address,
              Math.floor(Date.now() / 1000) + 300,
              { ...gasSettings, value: tradeSize }
            );
          } else {
            return await router.swapExactTokensForTokens(
              tradeSize,
              minOut,
              buyQuote.path || [buyQuote.tokenIn, buyQuote.tokenOut],
              execWallet.address,
              Math.floor(Date.now() / 1000) + 300,
              gasSettings
            );
          }
        }
      }, `Buy on ${buyQuote.dex}`);
      
      const buyReceipt = await buyTx.wait();
      this.emit('log', `✅ Buy complete: ${buyReceipt.transactionHash}`);
      
      // Get received tokens
      const tokenOut = buyQuote.tokenOut;
      const tokenContract = new ethers.Contract(tokenOut, ABIS.ERC20, execWallet);
      const tokenBalance = await tokenContract.balanceOf(execWallet.address);
      
      this.emit('log', `📊 Received: ${ethers.utils.formatUnits(tokenBalance, this.getTokenDecimals(tokenOut))} tokens`);
      
      // STEP 2: Approve if needed
      const allowance = await tokenContract.allowance(execWallet.address, sellQuote.router);
      if (allowance < tokenBalance) {
        this.emit('log', `🔓 Approving ${sellQuote.dex}...`);
        const approveTx = await tokenContract.approve(sellQuote.router, ethers.constants.MaxUint256, {
          gasLimit: 100000
        });
        await approveTx.wait();
      }
      
      // STEP 3: Sell on expensive DEX (with retry logic)
      this.emit('log', `📤 Step 2: Selling on ${sellQuote.dex}...`);
      
      const sellTx = await this.executeWithRetry(async (gasMultiplier) => {
        const gasPrice = await this.getGasPrice();
        const adjustedGasPrice = (gasPrice * BigInt(Math.floor(gasMultiplier * 100))) / 100n;
        const gasSettings = {
          maxFeePerGas: adjustedGasPrice,
          maxPriorityFeePerGas: this.networkConfig.gasSettings.priorityFee,
          gasLimit: 300000
        };
        
        if (sellQuote.type === 'v3') {
          const router = new ethers.Contract(sellQuote.router, ABIS.V3_ROUTER, execWallet);
          const params = {
            tokenIn: tokenOut,
            tokenOut: sellQuote.tokenIn, // Back to native
            fee: sellQuote.feeTier,
            recipient: execWallet.address,
            deadline: Math.floor(Date.now() / 1000) + 300,
            amountIn: tokenBalance,
            amountOutMinimum: 0, // Already committed
            sqrtPriceLimitX96: 0
          };
          
          return await router.exactInputSingle(params, gasSettings);
        } else if (sellQuote.type === 'v2') {
          const router = new ethers.Contract(sellQuote.router, ABIS.V2_ROUTER, execWallet);
          const path = [tokenOut, sellQuote.tokenIn];
          
          if (this.isNativeToken(sellQuote.tokenIn)) {
            return await router.swapExactTokensForETH(
              tokenBalance,
              0,
              path,
              execWallet.address,
              Math.floor(Date.now() / 1000) + 300,
              gasSettings
            );
          } else {
            return await router.swapExactTokensForTokens(
              tokenBalance,
              0,
              path,
              execWallet.address,
              Math.floor(Date.now() / 1000) + 300,
              gasSettings
            );
          }
        }
      }, `Sell on ${sellQuote.dex}`);
      
      const sellReceipt = await sellTx.wait();
      this.emit('log', `✅ Sell complete: ${sellReceipt.transactionHash}`);
      
      // Calculate actual results
      const finalBalance = await this.provider.getBalance(execWallet.address);
      const actualProfit = parseFloat(ethers.utils.formatEther(finalBalance - initialBalance));
      
      const buyGas = buyReceipt.gasUsed * (buyReceipt.effectiveGasPrice || gasPrice);
      const sellGas = sellReceipt.gasUsed * (sellReceipt.effectiveGasPrice || gasPrice);
      const totalGas = parseFloat(ethers.utils.formatEther(buyGas + sellGas));
      
      // Update stats
      this.successfulTrades++;
      this.netProfit += actualProfit;
      this.gasSpent += totalGas;
      
      const trade = {
        timestamp: Date.now(),
        network: this.network,
        pair: pair.name,
        buyDex: buyQuote.dex,
        sellDex: sellQuote.dex,
        amountIn: ethers.utils.formatEther(tradeSize),
        expectedProfit: netProfit,
        actualProfit,
        gasCost: totalGas,
        netGain: actualProfit - totalGas,
        buyTxHash: buyReceipt.transactionHash,
        sellTxHash: sellReceipt.transactionHash,
        success: true
      };
      
      this.trades.push(trade);
      
      // Track DEX pair performance
      const pairKey = `${buyQuote.dex}-${sellQuote.dex}`;
      if (!this.dexPerformance.has(pairKey)) {
        this.dexPerformance.set(pairKey, { trades: 0, profit: 0, success: 0 });
      }
      const perf = this.dexPerformance.get(pairKey);
      perf.trades++;
      perf.profit += actualProfit;
      perf.success++;
      
      this.emit('log', `✅✅✅ ARBITRAGE SUCCESSFUL! ✅✅✅`);
      this.emit('log', `   Expected: ${netProfit.toFixed(6)} ${this.networkConfig.nativeCurrency}`);
      this.emit('log', `   Actual:   ${actualProfit.toFixed(6)} ${this.networkConfig.nativeCurrency}`);
      this.emit('log', `   Gas:      ${totalGas.toFixed(6)} ${this.networkConfig.nativeCurrency}`);
      this.emit('log', `   Net:      ${(actualProfit - totalGas).toFixed(6)} ${this.networkConfig.nativeCurrency}`);
      
      this.stats.addLog(`✅ Trade successful: +${(actualProfit - totalGas).toFixed(6)} ${this.networkConfig.nativeCurrency}`);
      this.stats.incrementCounter('successful');
      
      this.emit('trade', trade);
      this.updateStats();
      
      // Clear balance cache after trade
      this.cachedBalance = null;
      
    } catch (error) {
      this.failedTrades++;
      this.lastError = error.message;
      
      const pairKey = `${buyQuote.dex}-${sellQuote.dex}`;
      if (this.dexPerformance.has(pairKey)) {
        this.dexPerformance.get(pairKey).trades++;
      }
      
      this.emit('log', `❌ Arbitrage failed: ${error.message}`);
      this.stats.addLog(`❌ Trade failed: ${error.message}`, 'error');
      this.stats.incrementCounter('failed');
      
      this.trades.push({
        timestamp: Date.now(),
        network: this.network,
        pair: pair.name,
        buyDex: buyQuote.dex,
        sellDex: sellQuote.dex,
        expectedProfit: netProfit,
        error: error.message,
        success: false
      });
      
      this.updateStats();
    }
  }
  
  isNativeToken(tokenAddress) {
    const native = this.networkConfig.tokens.WMATIC || 
                   this.networkConfig.tokens.WETH;
    return tokenAddress.toLowerCase() === native?.toLowerCase();
  }
  
  // ============================================================================
  // STATS & MONITORING
  // ============================================================================
  updateStats() {
    const successRate = this.totalTrades > 0 
      ? (this.successfulTrades / this.totalTrades * 100) 
      : 0;
    
    // Format stats to match your dashboard's expected structure
    const statsUpdate = {
      status: 'running',
      network: this.network,
      opportunities: this.opportunitiesFound,
      trades: this.totalTrades,
      successful: this.successfulTrades,
      failed: this.failedTrades,
      netProfit: parseFloat(this.netProfit.toFixed(6)),
      gasSpent: parseFloat(this.gasSpent.toFixed(6)),
      successRate: parseFloat(successRate.toFixed(2)),
      avgProfitPerTrade: this.successfulTrades > 0 ? parseFloat((this.netProfit / this.successfulTrades).toFixed(6)) : 0,
      lastScan: new Date().toISOString(),
      lastTrade: this.trades.length > 0 ? this.trades[this.trades.length - 1].timestamp : null,
      dexPerformance: this.getDexPerformance().slice(0, 5) // Top 5 DEX pairs
    };
    
    this.stats.updateBotStats(statsUpdate);
    this.emit('update', this.getStatus());
  }
  
  getStatus() {
    return {
      network: this.network,
      isRunning: this.isRunning,
      opportunitiesFound: this.opportunitiesFound,
      totalTrades: this.totalTrades,
      successfulTrades: this.successfulTrades,
      failedTrades: this.failedTrades,
      netProfit: this.netProfit.toFixed(6),
      gasSpent: this.gasSpent.toFixed(6),
      successRate: this.totalTrades > 0 ? ((this.successfulTrades / this.totalTrades) * 100).toFixed(2) : '0.00',
      avgProfitPerTrade: this.successfulTrades > 0 ? (this.netProfit / this.successfulTrades).toFixed(4) : '0.0000',
      lastUpdate: Date.now(),
      lastError: this.lastError,
      dexPerformance: Array.from(this.dexPerformance.entries()).map(([pair, stats]) => ({
        pair,
        ...stats,
        successRate: stats.trades > 0 ? ((stats.success / stats.trades) * 100).toFixed(2) : '0.00'
      }))
    };
  }
  
  getTrades() {
    return this.trades.slice(-50); // Last 50 trades
  }
  
  getDexPerformance() {
    return Array.from(this.dexPerformance.entries())
      .map(([pair, stats]) => ({
        pair,
        trades: stats.trades,
        profit: stats.profit.toFixed(6),
        successRate: stats.trades > 0 ? ((stats.success / stats.trades) * 100).toFixed(2) : '0.00',
        avgProfit: stats.success > 0 ? (stats.profit / stats.success).toFixed(6) : '0.000000'
      }))
      .sort((a, b) => parseFloat(b.profit) - parseFloat(a.profit));
  }
  
  // ============================================================================
  // DYNAMIC SCANNING
  // ============================================================================
  startDynamicScanning() {
    if (this.scanInterval) {
      clearInterval(this.scanInterval);
    }
    
    const scan = async () => {
      await this.scanForArbitrage();
      
      const isHighVol = this.volatilityMonitor.checkVolatility();
      const newInterval = this.volatilityMonitor.getScanInterval();
      
      if (this.currentScanInterval !== newInterval) {
        this.currentScanInterval = newInterval;
        clearInterval(this.scanInterval);
        this.scanInterval = setInterval(scan, newInterval);
        
        const mode = isHighVol ? 'HIGH VOLATILITY' : 'NORMAL';
        this.emit('log', `📊 Scan interval: ${newInterval/1000}s (${mode})`);
        this.stats.addLog(`📊 Mode: ${mode} (${newInterval/1000}s)`);
      }
    };
    
    this.currentScanInterval = this.volatilityMonitor.getScanInterval();
    this.scanInterval = setInterval(scan, this.currentScanInterval);
  }
  
  // ============================================================================
  // START/STOP
  // ============================================================================
  async start() {
    if (this.isRunning) {
      this.emit('log', 'Bot already running');
      return;
    }
    
    this.isRunning = true;
    this.emit('log', `🚀 Starting ${this.networkConfig.name} ArbitrageBot...`);
    this.stats.setStatus('running');
    this.stats.addLog(`🚀 ${this.networkConfig.name} bot started`);
    
    try {
      if (!this.wallet) {
        throw new Error('Wallet not configured');
      }
      
      const balance = await this.getCachedBalance();
      this.emit('log', `💰 Balance: ${ethers.utils.formatEther(balance)} ${this.networkConfig.nativeCurrency}`);
      this.stats.addLog(`💰 Balance: ${ethers.utils.formatEther(balance)} ${this.networkConfig.nativeCurrency}`);
      
      if (balance < this.gasReserve) {
        this.emit('log', `⚠️ Low balance warning`);
      }
      
      this.emit('log', `📊 DEXs enabled: ${this.dexs.map(d => d.name).join(', ')}`);
      this.emit('log', `📊 Trading pairs: ${this.tradingPairs.length}`);
      this.emit('log', `📊 Volatility monitoring: ENABLED`);
      
      // Start dynamic scanning
      this.startDynamicScanning();
      await this.scanForArbitrage(); // Initial scan
      
      this.emit('update', this.getStatus());
      
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Failed to start: ${error.message}`);
      this.stats.setStatus('error');
      this.stats.addLog(`❌ Start failed: ${error.message}`, 'error');
      this.isRunning = false;
      throw error;
    }
  }
  
  async stop() {
    if (!this.isRunning) {
      this.emit('log', 'Bot not running');
      return;
    }
    
    this.isRunning = false;
    this.stats.setStatus('stopped');
    this.stats.addLog(`🛑 ${this.networkConfig.name} bot stopped`);
    
    if (this.scanInterval) {
      clearInterval(this.scanInterval);
      this.scanInterval = null;
    }
    
    // Final stats
    const finalStats = this.getStatus();
    this.emit('log', `🛑 ${this.networkConfig.name} Bot stopped`);
    this.emit('log', `📊 Final Stats:`);
    this.emit('log', `   Opportunities: ${finalStats.opportunitiesFound}`);
    this.emit('log', `   Trades: ${finalStats.totalTrades} (${finalStats.successRate}% success)`);
    this.emit('log', `   Net Profit: ${finalStats.netProfit} ${this.networkConfig.nativeCurrency}`);
    this.emit('log', `   Gas Spent: ${finalStats.gasSpent} ${this.networkConfig.nativeCurrency}`);
    
    this.emit('update', finalStats);
  }
}

// ============================================================================
// MULTI-NETWORK MANAGER
// ============================================================================
class MultiNetworkArbitrageManager extends EventEmitter {
  constructor() {
    super();
    this.bots = new Map();
    this.globalStats = {
      totalOpportunities: 0,
      totalTrades: 0,
      totalProfit: 0,
      totalGasSpent: 0
    };
  }
  
  addNetwork(network, config = {}) {
    if (this.bots.has(network)) {
      throw new Error(`${network} bot already exists`);
    }
    
    const bot = new OptimizedArbitrageBot({
      ...config,
      network
    });
    
    // Forward bot events
    bot.on('log', (msg) => this.emit('log', `[${network.toUpperCase()}] ${msg}`));
    bot.on('trade', (trade) => {
      this.emit('trade', { network, ...trade });
      this.updateGlobalStats();
    });
    bot.on('update', (status) => this.emit('networkUpdate', { network, ...status }));
    
    this.bots.set(network, bot);
    this.emit('log', `✅ Added ${network} network`);
    
    return bot;
  }
  
  async startAll() {
    this.emit('log', `🚀 Starting all networks...`);
    
    for (const [network, bot] of this.bots) {
      try {
        await bot.start();
        this.emit('log', `✅ ${network} started`);
      } catch (error) {
        this.emit('log', `❌ Failed to start ${network}: ${error.message}`);
      }
    }
  }
  
  async stopAll() {
    this.emit('log', `🛑 Stopping all networks...`);
    
    for (const [network, bot] of this.bots) {
      await bot.stop();
      this.emit('log', `✅ ${network} stopped`);
    }
    
    this.printGlobalStats();
  }
  
  updateGlobalStats() {
    this.globalStats = {
      totalOpportunities: 0,
      totalTrades: 0,
      totalProfit: 0,
      totalGasSpent: 0
    };
    
    for (const bot of this.bots.values()) {
      const status = bot.getStatus();
      this.globalStats.totalOpportunities += status.opportunitiesFound;
      this.globalStats.totalTrades += status.totalTrades;
      this.globalStats.totalProfit += parseFloat(status.netProfit);
      this.globalStats.totalGasSpent += parseFloat(status.gasSpent);
    }
    
    this.emit('globalUpdate', this.globalStats);
  }
  
  printGlobalStats() {
    this.emit('log', `\n📊 ===== GLOBAL STATISTICS =====`);
    this.emit('log', `Total Opportunities: ${this.globalStats.totalOpportunities}`);
    this.emit('log', `Total Trades: ${this.globalStats.totalTrades}`);
    this.emit('log', `Total Profit: ${this.globalStats.totalProfit.toFixed(6)}`);
    this.emit('log', `Total Gas: ${this.globalStats.totalGasSpent.toFixed(6)}`);
    this.emit('log', `Net Gain: ${(this.globalStats.totalProfit - this.globalStats.totalGasSpent).toFixed(6)}`);
    this.emit('log', `================================\n`);
  }
  
  getBot(network) {
    return this.bots.get(network);
  }
  
  getAllStatus() {
    const statuses = {};
    for (const [network, bot] of this.bots) {
      statuses[network] = bot.getStatus();
    }
    return statuses;
  }
}

// ============================================================================
// EXPORTS
// ============================================================================
module.exports = {
  OptimizedArbitrageBot,
  MultiNetworkArbitrageManager,
  NETWORK_CONFIGS,
  ABIS
};

// ============================================================================
// USAGE EXAMPLE
// ============================================================================
/*
const { OptimizedArbitrageBot, MultiNetworkArbitrageManager } = require('./arbitrage-bot-optimized');

// Single network
const polygonBot = new OptimizedArbitrageBot({
  network: 'polygon',
  privateKey: process.env.PRIVATE_KEY,
  minProfitPercent: 1.5,
  tradeAmount: '1.0'
});

polygonBot.on('log', console.log);
polygonBot.on('trade', (trade) => console.log('TRADE:', trade));

await polygonBot.start();

// Multi-network
const manager = new MultiNetworkArbitrageManager();

manager.on('log', console.log);
manager.on('trade', (trade) => console.log('GLOBAL TRADE:', trade));

manager.addNetwork('polygon', {
  privateKey: process.env.PRIVATE_KEY,
  minProfitPercent: 1.5
});

manager.addNetwork('arbitrum', {
  privateKey: process.env.PRIVATE_KEY,
  minProfitPercent: 1.2
});

await manager.startAll();

// Stop after 1 hour
setTimeout(async () => {
  await manager.stopAll();
}, 3600000);
*/
