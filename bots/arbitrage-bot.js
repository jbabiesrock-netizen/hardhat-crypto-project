const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const { createProvider } = require('../utils/provider');
const {
  executeFlashSwapArbitrage,
  calculateFlashSwapFee,
  isFlashSwapProfitable,
  estimateFlashSwapProfit
} = require('../utils/uniswap-flash-helper');
const { POLYGON_DEXS, TOKENS, TRADING_PAIRS, ABIS } = require('../config/dex-config');
require('dotenv').config();

class ArbitrageBot extends EventEmitter {
  constructor(config = {}) {
    super();
    this.provider = createProvider(
      config.rpcUrl || process.env.POLYGON_RPC_URL,
      config.wsUrl || process.env.POLYGON_WS_URL,
      { logger: console, enableWS: process.env.ENABLE_WS === 'true' }
    );
    this.wallet = config.privateKey
      ? new ethers.Wallet(config.privateKey, this.provider)
      : null;
    
    // UPGRADE: Low thresholds for small capital
    this.minProfitThreshold = config.minProfitThreshold || ethers.parseEther(process.env.MIN_PROFIT_THRESHOLD || '0.001');
    this.minProfitPercent = 0.5; // 0.5% min
    this.gasMarginMultiplier = 3; // 3x gas
    this.maxTradePercent = 0.1; // 10% balance/trade
    
    this.isRunning = false;
    this.lastError = null;
    this.opportunitiesFound = 0;
    this.totalTrades = 0;
    this.successfulTrades = 0;
    this.failedTrades = 0;
    this.netProfit = 0;
    this.gasSpent = 0;
    this.successRate = 0;
    this.trades = [];
    
    // Config
    this.dexs = Object.values(POLYGON_DEXS).filter(dex => dex.enabled);
    this.tradingPairs = TRADING_PAIRS;
    this.tokens = TOKENS;
    
    // Flash
    this.useFlashSwaps = process.env.USE_FLASH_LOANS === 'true';
    this.flashSwapMinSize = ethers.parseEther(process.env.FLASH_LOAN_MIN_SIZE || '0.01');
    this.flashSwapsOnly = process.env.ARBITRAGE_FLASH_SWAPS_ONLY === 'false';
    this.flashContract = process.env.FLASH_ARBITRAGE_CONTRACT; // Deployed address
    
    // Balance cache
    this.cachedBalance = null;
    this.balanceCacheTime = 0;
    this.balanceCacheDuration = 5000;
    
    this.emit('log', `ArbitrageBot initialized with ${this.dexs.length} DEXs (Flash min: ${ethers.formatEther(this.flashSwapMinSize)})`);
  }
  
  async getCachedBalance() {
    const now = Date.now();
    if (this.cachedBalance && (now - this.balanceCacheTime) < this.balanceCacheDuration) {
      return this.cachedBalance;
    }
    
    try {
      this.cachedBalance = await this.provider.getBalance(this.wallet.address);
      this.balanceCacheTime = now;
      return this.cachedBalance;
    } catch (error) {
      if (this.cachedBalance) {
        this.emit('log', '⚠️ RPC error, using cached balance');
        return this.cachedBalance;
      }
      throw error;
    }
  }

  getTokenDecimals(tokenAddress) {
    const addr = tokenAddress.toLowerCase();
    if (addr === TOKENS.USDC.toLowerCase() || addr === TOKENS.USDT.toLowerCase()) return 6;
    if (addr === TOKENS.WBTC.toLowerCase()) return 8;
    return 18;
  }

  async getQuoteV3(dex, tokenIn, tokenOut, amountIn, feeTier) {
    try {
      const quoter = new ethers.Contract(dex.quoter, ABIS.V3_QUOTER, this.provider);
      const params = {
        tokenIn,
        tokenOut,
        amountIn,
        fee: feeTier,
        sqrtPriceLimitX96: 0
      };
      const result = await quoter.quoteExactInputSingle.staticCall(params);
      const amountOut = result[0];
      
      if (amountOut === 0n) return null;
      
      // UPGRADE: Liquidity check
      const inputVal = parseFloat(ethers.formatUnits(amountIn, this.getTokenDecimals(tokenIn)));
      const outputVal = parseFloat(ethers.formatUnits(amountOut, this.getTokenDecimals(tokenOut)));
      if (outputVal < inputVal * 0.99) return null;
      
      return amountOut;
    } catch (error) {
      return null;
    }
  }

  async getQuoteV2(dex, tokenIn, tokenOut, amountIn) {
    try {
      const router = new ethers.Contract(dex.router, ABIS.V2_ROUTER, this.provider);
      const path = [tokenIn, tokenOut];
      const amounts = await router.getAmountsOut(amountIn, path);
      const amountOut = amounts[1];
      
      if (amountOut === 0n) return null;
      
      return amountOut;
    } catch (error) {
      return null;
    }
  }

  async getAllQuotes(tokenIn, tokenOut, amountIn) {
    const quotes = [];
    const tokenOutDecimals = this.getTokenDecimals(tokenOut);
    
    for (const dex of this.dexs) {
      if (dex.type === 'v3') {
        for (const feeTier of dex.feeTiers) {
          const amountOut = await this.getQuoteV3(dex, tokenIn, tokenOut, amountIn, feeTier);
          if (amountOut && amountOut > 0n) {
            quotes.push({
              dex: dex.name,
              type: 'v3',
              router: dex.router,
              feeTier,
              amountOut,
              tokenIn,
              tokenOut,
              decimals: tokenOutDecimals
            });
          }
        }
      } else if (dex.type === 'v2') {
        const amountOut = await this.getQuoteV2(dex, tokenIn, tokenOut, amountIn);
        if (amountOut && amountOut > 0n) {
          quotes.push({
            dex: dex.name,
            type: 'v2',
            router: dex.router,
            amountOut,
            tokenIn,
            tokenOut,
            decimals: tokenOutDecimals
          });
        }
      }
      // UPGRADE: Add Balancer/Curve quoting (simple for stables)
      else if (dex.type === 'balancer' && tokenIn === TOKENS.USDC && tokenOut === TOKENS.USDT) {
        // Placeholder: Implement queryBatchSwap
        // quotes.push({ dex: dex.name, amountOut: estimated, ... });
      } else if (dex.type === 'curve') {
        // Placeholder: Implement get_dy for pools
      }
    }
    
    return quotes;
  }

  // UPGRADE: Triangular arb check
  async checkTriangularArb(amountIn) {
    const leg1 = await this.getAllQuotes(TOKENS.WMATIC, TOKENS.USDC, amountIn);
    if (leg1.length < 2) return;
    const leg2 = await this.getAllQuotes(TOKENS.USDC, TOKENS.WETH, leg1[0].amountOut);
    if (leg2.length < 2) return;
    const leg3 = await this.getAllQuotes(TOKENS.WETH, TOKENS.WMATIC, leg2[0].amountOut);
    if (leg3.length < 2) return;
    
    const finalOut = leg3[0].amountOut;
    const profit = parseFloat(ethers.formatEther(finalOut - amountIn));
    if (profit > parseFloat(ethers.formatEther(this.minProfitThreshold))) {
      this.emit('log', `🎯 Triangular arb found! Profit: ${profit.toFixed(6)} MATIC`);
      await this.executeTriangular(leg1[0], leg2[0], leg3[0], amountIn);
    }
  }

  async executeTriangular(leg1, leg2, leg3, amountIn) {
    // UPGRADE: Use multicall or flash for atomic 3-leg
    // Placeholder: Sequential for now (upgrade to flash)
    this.emit('log', 'Executing triangular arb (sequential fallback)');
    // Implement multi-swap logic similar to executeMultiDexArbitrage
  }

  async scanForArbitrage() {
    if (!this.isRunning) return;
    this.emit('log', '🔍 Scanning for arbitrage opportunities across multiple DEXs...');
    try {
      const balance = await this.getCachedBalance();
      const balanceMatic = parseFloat(ethers.formatEther(balance));
      
      const reserveForGas = 0.05;
      const available = balanceMatic - reserveForGas;
      
      if (available <= 0.05) {
        this.emit('log', `⚠️ Low balance: ${balanceMatic.toFixed(4)} MATIC`);
        return;
      }
      
      const tradeSize = Math.max(available * this.maxTradePercent, 0.01);
      const amountIn = ethers.parseEther(tradeSize.toFixed(6));
      
      for (const pair of this.tradingPairs) {
        const quotes = await this.getAllQuotes(pair.tokenIn, pair.tokenOut, amountIn);
        
        if (quotes.length < 2) continue;
        
        quotes.sort((a, b) => Number(b.amountOut) - Number(a.amountOut));
        
        const bestSell = quotes[0];
        const bestBuy = quotes[quotes.length - 1];
        
        const sellOut = parseFloat(ethers.formatUnits(bestSell.amountOut, bestSell.decimals));
        const buyOut = parseFloat(ethers.formatUnits(bestBuy.amountOut, bestBuy.decimals));
        
        if (Math.abs(sellOut - buyOut) / buyOut > 0.2) continue;
        
        const grossProfit = sellOut - buyOut;
        const profitMatic = grossProfit * 0.5; // Approx (add price oracle)
        
        const estimatedGas = 0.015;
        const feePercent = 0.006;
        const netProfit = profitMatic * (1 - feePercent) - estimatedGas;
        const profitPct = (netProfit / tradeSize) * 100;
        
        const isValid = netProfit > parseFloat(ethers.formatEther(this.minProfitThreshold)) &&
                        profitPct > this.minProfitPercent &&
                        netProfit > estimatedGas * this.gasMarginMultiplier &&
                        profitPct < 5;
        
        if (isValid) {
          this.opportunitiesFound++;
          this.emit('log', `🎯 Arb on ${pair.name}: Buy ${bestBuy.dex} (${buyOut.toFixed(6)}), Sell ${bestSell.dex} (${sellOut.toFixed(6)}), Net: ${netProfit.toFixed(6)} MATIC (${profitPct.toFixed(2)}%)`);
          
          const useFlash = this.useFlashSwaps && amountIn >= this.flashSwapMinSize && !this.flashSwapsOnly;
          if (useFlash && this.flashContract) {
            await this.executeFlashSwapArbitrage(bestBuy, bestSell, amountIn, netProfit);
          } else {
            await this.executeMultiDexArbitrage(bestBuy, bestSell, amountIn, netProfit);
          }
          return;
        }
      }
      
      if (this.opportunitiesFound % 3 === 0) await this.checkTriangularArb(amountIn);
      
      this.updateSuccessRate();
      this.emit('update', this.getStatus());
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Scan failed: ${error.message}`);
    }
  }

  // UPGRADE: Atomic flash via contract
  async executeFlashSwapArbitrage(buyQuote, sellQuote, amountIn, expectedProfit) {
    try {
      this.totalTrades++;
      this.emit('log', `⚡ Executing atomic flash arb via contract...`);
      
      const flashContract = new ethers.Contract(this.flashContract, ['function initiateFlashArbitrage(address pool, address tokenBorrow, uint256 amountBorrow, address arbRouter, uint24 arbFee, address tokenArbOut) external'], this.wallet);
      
      // Params for callback (customize path)
      const pool = UNISWAP_V3_FACTORY; // From helper
      const tokenBorrow = buyQuote.tokenIn;
      const arbRouter = sellQuote.router;
      const arbFee = sellQuote.feeTier || 3000;
      const tokenArbOut = sellQuote.tokenOut;
      
      const tx = await flashContract.initiateFlashArbitrage(
        pool,
        tokenBorrow,
        amountIn,
        arbRouter,
        arbFee,
        tokenArbOut,
        { gasLimit: 500000 } // Higher for callback
      );
      
      const receipt = await tx.wait();
      const gasCost = parseFloat(ethers.formatEther(receipt.gasUsed * receipt.gasPrice));
      this.gasSpent += gasCost;
      
      this.successfulTrades++;
      this.netProfit += expectedProfit;
      this.emit('log', `✅ Flash arb success: ${receipt.hash} (Gas: ${gasCost.toFixed(6)})`);
      this.emit('trade', { txHash: receipt.hash, profit: expectedProfit, gasCost });
    } catch (error) {
      this.failedTrades++;
      this.emit('log', `❌ Flash arb failed: ${error.message}`);
    }
  }

  async executeMultiDexArbitrage(buyQuote, sellQuote, amountIn, profit) {
    // UPGRADE: Use Multicall for atomic (non-flash fallback)
    // Placeholder: Sequential with approvals
    try {
      this.totalTrades++;
      const balance = await this.getCachedBalance();
      const estimatedGasCost = ethers.parseEther('0.02');
      
      if (balance < amountIn + estimatedGasCost) {
        this.emit('log', `⚠️ Insufficient balance`);
        return;
      }
      
      const slippageTolerance = 995n; // 0.5%
      
      // Buy
      const router = new ethers.Contract(buyQuote.router, buyQuote.type === 'v3' ? ABIS.V3_ROUTER : ABIS.V2_ROUTER, this.wallet);
      let buyTx;
      if (buyQuote.type === 'v3') {
        const params
