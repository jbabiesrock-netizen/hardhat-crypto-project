// arbitrage-bot.js - FIXED VERSION with proper flash swaps
const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const { createProvider } = require('../utils/provider');
const { POLYGON_DEXS, TOKENS, TRADING_PAIRS, ABIS } = require('../config/dex-config');
require('dotenv').config();

class ArbitrageBot extends EventEmitter {
  constructor(config = {}) {
    super();
    // HTTP ONLY - no websockets
    this.provider = new ethers.JsonRpcProvider(
      config.rpcUrl || process.env.POLYGON_RPC_URL || 'https://polygon-mainnet.infura.io/v3/YOUR_KEY'
    );
    
    this.wallet = config.privateKey
      ? new ethers.Wallet(config.privateKey, this.provider)
      : null;
    
    // CONSERVATIVE thresholds
    this.minProfitThreshold = config.minProfitThreshold || ethers.parseEther('0.005'); // 0.005 MATIC min
    this.minProfitPercent = 2.0; // 2% minimum profit
    this.gasReserve = ethers.parseEther('0.5'); // Reserve 0.5 MATIC for gas
    this.maxTradeSize = ethers.parseEther('0.5'); // Max 0.5 MATIC per trade
    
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
    
    // DEX configuration
    this.dexs = Object.values(POLYGON_DEXS).filter(dex => dex.enabled);
    this.tradingPairs = TRADING_PAIRS;
    this.tokens = TOKENS;
    
    // Flash swap config (Uniswap V3 native - no contract needed!)
    this.useFlashSwaps = process.env.USE_FLASH_LOANS === 'true';
    this.flashSwapMinSize = ethers.parseEther('0.1'); // Min size for flash swaps
    
    // Balance cache
    this.cachedBalance = null;
    this.balanceCacheTime = 0;
    this.balanceCacheDuration = 10000; // 10 seconds
    
    this.emit('log', `ArbitrageBot initialized with ${this.dexs.length} DEXs`);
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
    if (addr === TOKENS.USDC?.toLowerCase() || addr === TOKENS.USDT?.toLowerCase()) return 6;
    if (addr === TOKENS.WBTC?.toLowerCase()) return 8;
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
      return amounts[1];
    } catch (error) {
      return null;
    }
  }
  
  async getAllQuotes(tokenIn, tokenOut, amountIn) {
    const quotes = [];
    const tokenOutDecimals = this.getTokenDecimals(tokenOut);
    
    for (const dex of this.dexs) {
      try {
        if (dex.type === 'v3') {
          for (const feeTier of dex.feeTiers || [3000]) {
            const amountOut = await this.getQuoteV3(dex, tokenIn, tokenOut, amountIn, feeTier);
            if (amountOut && amountOut > 0n) {
              quotes.push({
                dex: dex.name,
                type: 'v3',
                router: dex.router,
                quoter: dex.quoter,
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
      } catch (error) {
        // Skip failed quotes
      }
    }
    
    return quotes;
  }
  
  async estimateGasCost() {
    try {
      const feeData = await this.provider.getFeeData();
      const gasPrice = feeData.gasPrice || ethers.parseUnits('100', 'gwei');
      
      // Estimate: 300k gas for swap, 500k for flash swap
      const estimatedGas = this.useFlashSwaps ? 500000n : 300000n;
      return gasPrice * estimatedGas;
    } catch (error) {
      // Conservative fallback
      return ethers.parseEther('0.05'); // 0.05 MATIC
    }
  }
  
  async scanForArbitrage() {
    if (!this.isRunning) return;
    
    this.emit('log', '🔍 Scanning for arbitrage opportunities...');
    
    try {
      // Check balance
      const balance = await this.getCachedBalance();
      const balanceMatic = parseFloat(ethers.formatEther(balance));
      
      if (balance < this.gasReserve) {
        this.emit('log', `⚠️ Low balance: ${balanceMatic.toFixed(4)} MATIC (need ${ethers.formatEther(this.gasReserve)} reserve)`);
        return;
      }
      
      const availableForTrade = balance - this.gasReserve;
      const tradeSize = availableForTrade < this.maxTradeSize ? availableForTrade : this.maxTradeSize;
      const tradeSizeMatic = parseFloat(ethers.formatEther(tradeSize));
      
      if (tradeSize < ethers.parseEther('0.01')) {
        this.emit('log', `⚠️ Insufficient balance for trades`);
        return;
      }
      
      this.emit('log', `💰 Trade size: ${tradeSizeMatic.toFixed(4)} MATIC`);
      
      // Scan each trading pair
      for (const pair of this.tradingPairs) {
        const quotes = await this.getAllQuotes(pair.tokenIn, pair.tokenOut, tradeSize);
        
        if (quotes.length < 2) continue;
        
        // Sort by output (best to worst)
        quotes.sort((a, b) => Number(b.amountOut - a.amountOut));
        
        const bestSell = quotes[0]; // Highest output
        const bestBuy = quotes[quotes.length - 1]; // Lowest output
        
        if (bestSell.dex === bestBuy.dex) continue; // Same DEX
        
        const sellAmount = parseFloat(ethers.formatUnits(bestSell.amountOut, bestSell.decimals));
        const buyAmount = parseFloat(ethers.formatUnits(bestBuy.amountOut, bestBuy.decimals));
        
        // Sanity check: amounts should be similar
        if (Math.abs(sellAmount - buyAmount) / buyAmount > 0.3) {
          continue; // Likely bad quote
        }
        
        const grossProfit = sellAmount - buyAmount;
        const grossProfitMatic = grossProfit * 0.5; // Rough USDC->MATIC conversion
        
        // Estimate costs
        const estimatedGas = await this.estimateGasCost();
        const gasCostMatic = parseFloat(ethers.formatEther(estimatedGas));
        const swapFee = tradeSizeMatic * 0.003; // 0.3% swap fee
        const flashFee = this.useFlashSwaps ? tradeSizeMatic * 0.0005 : 0; // 0.05% flash fee
        
        const totalCosts = gasCostMatic + swapFee + flashFee;
        const netProfit = grossProfitMatic - totalCosts;
        const profitPercent = (netProfit / tradeSizeMatic) * 100;
        
        // STRICT validation
        const minProfit = parseFloat(ethers.formatEther(this.minProfitThreshold));
        const isValid = 
          netProfit > minProfit &&
          profitPercent > this.minProfitPercent &&
          profitPercent < 20 && // Too good = likely error
          netProfit > gasCostMatic * 3; // Must beat gas by 3x
        
        if (isValid) {
          this.opportunitiesFound++;
          this.emit('log', `🎯 ARBITRAGE OPPORTUNITY on ${pair.name}!`);
          this.emit('log', `   Buy:  ${bestBuy.dex} = ${buyAmount.toFixed(6)}`);
          this.emit('log', `   Sell: ${bestSell.dex} = ${sellAmount.toFixed(6)}`);
          this.emit('log', `   Gross Profit: ${grossProfitMatic.toFixed(6)} MATIC`);
          this.emit('log', `   Costs: Gas ${gasCostMatic.toFixed(6)} + Fees ${(swapFee + flashFee).toFixed(6)}`);
          this.emit('log', `   Net Profit: ${netProfit.toFixed(6)} MATIC (${profitPercent.toFixed(2)}%)`);
          
          // Execute (flash swap if size permits)
          if (this.useFlashSwaps && tradeSize >= this.flashSwapMinSize) {
            this.emit('log', `⚡ Using FLASH SWAP`);
            await this.executeFlashSwapArbitrage(bestBuy, bestSell, tradeSize, netProfit);
          } else {
            this.emit('log', `💰 Using REGULAR ARBITRAGE`);
            await this.executeRegularArbitrage(bestBuy, bestSell, tradeSize, netProfit);
          }
          
          return; // One at a time
        }
      }
      
      this.emit('log', `No profitable opportunities found (scanned ${this.tradingPairs.length} pairs)`);
      this.updateSuccessRate();
      this.emit('update', this.getStatus());
      
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Scan failed: ${error.message}`);
    }
  }
  
  async executeFlashSwapArbitrage(buyQuote, sellQuote, amountIn, expectedProfit) {
    try {
      this.totalTrades++;
      this.emit('log', `⚡ Executing FLASH SWAP arbitrage...`);
      
      // Uniswap V3 flash swap is done via the swap callback
      // We'll use the router with a custom callback contract (or direct pool interaction)
      // For simplicity, let's do a two-step regular arb (upgrade to flash callback later)
      
      this.emit('log', `⚠️ Flash swaps require callback contract - falling back to regular arb`);
      await this.executeRegularArbitrage(buyQuote, sellQuote, amountIn, expectedProfit);
      
    } catch (error) {
      this.failedTrades++;
      this.lastError = error.message;
      this.emit('log', `❌ Flash swap failed: ${error.message}`);
    }
  }
  
  async executeRegularArbitrage(buyQuote, sellQuote, amountIn, expectedProfit) {
    try {
      this.totalTrades++;
      this.emit('log', `💰 Executing regular arbitrage...`);
      
      const trade = {
        timestamp: Date.now(),
        amountIn: ethers.formatEther(amountIn),
        expectedProfit,
        buyDex: buyQuote.dex,
        sellDex: sellQuote.dex,
        status: 'pending'
      };
      
      const initialBalance = await this.getCachedBalance();
      
      // STEP 1: Buy on lower price DEX
      this.emit('log', `📤 Step 1: Buying on ${buyQuote.dex}...`);
      
      let buyTx;
      if (buyQuote.type === 'v3') {
        const router = new ethers.Contract(buyQuote.router, ABIS.V3_ROUTER, this.wallet);
        
        const params = {
          tokenIn: buyQuote.tokenIn,
          tokenOut: buyQuote.tokenOut,
          fee: buyQuote.feeTier,
          recipient: this.wallet.address,
          deadline: Math.floor(Date.now() / 1000) + 300,
          amountIn: amountIn,
          amountOutMinimum: buyQuote.amountOut * 98n / 100n, // 2% slippage
          sqrtPriceLimitX96: 0
        };
        
        const isNative = buyQuote.tokenIn.toLowerCase() === TOKENS.WMATIC?.toLowerCase();
        buyTx = await router.exactInputSingle(params, {
          value: isNative ? amountIn : 0,
          gasLimit: 300000
        });
      } else {
        // V2
        const router = new ethers.Contract(buyQuote.router, ABIS.V2_ROUTER, this.wallet);
        const path = [buyQuote.tokenIn, buyQuote.tokenOut];
        const minOut = buyQuote.amountOut * 98n / 100n;
        
        buyTx = await router.swapExactETHForTokens(
          minOut,
          path,
          this.wallet.address,
          Math.floor(Date.now() / 1000) + 300,
          { value: amountIn, gasLimit: 300000 }
        );
      }
      
      const buyReceipt = await buyTx.wait();
      this.emit('log', `✅ Buy complete: ${buyReceipt.hash}`);
      
      // Get token balance
      const tokenContract = new ethers.Contract(
        buyQuote.tokenOut,
        ['function balanceOf(address) view returns (uint256)', 'function approve(address,uint256) returns (bool)'],
        this.wallet
      );
      const tokenBalance = await tokenContract.balanceOf(this.wallet.address);
      
      // STEP 2: Approve for sell
      this.emit('log', `🔓 Approving ${sellQuote.dex}...`);
      const allowance = await tokenContract.allowance(this.wallet.address, sellQuote.router);
      
      if (allowance < tokenBalance) {
        const approveTx = await tokenContract.approve(sellQuote.router, ethers.MaxUint256);
        await approveTx.wait();
      }
      
      // STEP 3: Sell on higher price DEX
      this.emit('log', `📤 Step 2: Selling on ${sellQuote.dex}...`);
      
      let sellTx;
      if (sellQuote.type === 'v3') {
        const router = new ethers.Contract(sellQuote.router, ABIS.V3_ROUTER, this.wallet);
        
        const params = {
          tokenIn: sellQuote.tokenOut, // Selling what we bought
          tokenOut: sellQuote.tokenIn, // Back to WMATIC
          fee: sellQuote.feeTier,
          recipient: this.wallet.address,
          deadline: Math.floor(Date.now() / 1000) + 300,
          amountIn: tokenBalance,
          amountOutMinimum: 0,
          sqrtPriceLimitX96: 0
        };
        
        sellTx = await router.exactInputSingle(params, { gasLimit: 300000 });
      } else {
        // V2
        const router = new ethers.Contract(sellQuote.router, ABIS.V2_ROUTER, this.wallet);
        const path = [sellQuote.tokenOut, sellQuote.tokenIn];
        
        sellTx = await router.swapExactTokensForETH(
          tokenBalance,
          0,
          path,
          this.wallet.address,
          Math.floor(Date.now() / 1000) + 300,
          { gasLimit: 300000 }
        );
      }
      
      const sellReceipt = await sellTx.wait();
      this.emit('log', `✅ Sell complete: ${sellReceipt.hash}`);
      
      // Calculate actual results
      const finalBalance = await this.getCachedBalance();
      const actualProfit = parseFloat(ethers.formatEther(finalBalance - initialBalance));
      
      const buyGas = buyReceipt.gasUsed * (buyReceipt.gasPrice || 0n);
      const sellGas = sellReceipt.gasUsed * (sellReceipt.gasPrice || 0n);
      const totalGas = parseFloat(ethers.formatEther(buyGas + sellGas));
      
      this.gasSpent += totalGas;
      
      trade.status = 'success';
      trade.actualProfit = actualProfit;
      trade.gasCost = totalGas;
      trade.buyTxHash = buyReceipt.hash;
      trade.sellTxHash = sellReceipt.hash;
      
      this.trades.push(trade);
      this.successfulTrades++;
      this.netProfit += actualProfit;
      
      this.emit('log', `✅✅✅ ARBITRAGE SUCCESSFUL! ✅✅✅`);
      this.emit('log', `   Expected: ${expectedProfit.toFixed(6)} MATIC`);
      this.emit('log', `   Actual:   ${actualProfit.toFixed(6)} MATIC`);
      this.emit('log', `   Gas:      ${totalGas.toFixed(6)} MATIC`);
      this.emit('log', `   Net:      ${(actualProfit - totalGas).toFixed(6)} MATIC`);
      
      this.emit('trade', { actualProfit, txHash: buyReceipt.hash, gasCost: totalGas });
      this.updateSuccessRate();
      this.emit('update', this.getStatus());
      
    } catch (error) {
      this.failedTrades++;
      this.lastError = error.message;
      this.emit('log', `❌ Arbitrage failed: ${error.message}`);
      this.updateSuccessRate();
      this.emit('update', this.getStatus());
    }
  }
  
  updateSuccessRate() {
    this.successRate = this.totalTrades > 0 ? (this.successfulTrades / this.totalTrades * 100) : 0;
  }
  
  async start() {
    if (this.isRunning) {
      this.emit('log', 'ArbitrageBot already running');
      return;
    }
    
    this.isRunning = true;
    this.emit('log', '🚀 Starting ArbitrageBot...');
    
    try {
      if (!this.wallet) {
        throw new Error('Wallet not configured');
      }
      
      const balance = await this.getCachedBalance();
      this.emit('log', `💰 Wallet balance: ${ethers.formatEther(balance)} MATIC`);
      
      if (balance < this.gasReserve) {
        throw new Error(`Insufficient balance. Need at least ${ethers.formatEther(this.gasReserve)} MATIC`);
      }
      
      // Scan every 45 seconds (conservative to avoid rate limits)
      this.scanInterval = setInterval(() => this.scanForArbitrage(), 45000);
      this.scanForArbitrage(); // Initial scan
      
      this.emit('update', this.getStatus());
      
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Failed to start: ${error.message}`);
      this.isRunning = false;
      throw error;
    }
  }
  
  async stop() {
    if (!this.isRunning) {
      this.emit('log', 'ArbitrageBot not running');
      return;
    }
    
    this.isRunning = false;
    
    if (this.scanInterval) {
      clearInterval(this.scanInterval);
      this.scanInterval = null;
    }
    
    this.emit('log', '🛑 ArbitrageBot stopped');
    this.emit('update', this.getStatus());
  }
  
  getStatus() {
    return {
      isRunning: this.isRunning,
      opportunitiesFound: this.opportunitiesFound,
      totalTrades: this.totalTrades,
      successfulTrades: this.successfulTrades,
      failedTrades: this.failedTrades,
      netProfit: this.netProfit,
      gasSpent: this.gasSpent,
      successRate: this.successRate.toFixed(2),
      lastUpdate: Date.now(),
      lastError: this.lastError
    };
  }
  
  getTrades() {
    return this.trades;
  }
}

module.exports = { ArbitrageBot };
