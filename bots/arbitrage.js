// arbitrage-bot.js - FIXED VERSION with proper flash swaps
const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const { createProvider } = require('../utils/provider');
const { POLYGON_DEXS, TOKENS, TRADING_PAIRS, ABIS } = require('../config/dex-config');
const StatsManager = require('../shared/stats-manager');
const { VolatilityMonitor } = require('../utils/volatility-monitor');
require('dotenv').config();

class ArbitrageBot extends EventEmitter {
  constructor(config = {}) {
    super();
    // Network configuration
    this.network = config.network || 'polygon';
    
    // HTTP ONLY - no websockets
    this.provider = new ethers.providers.JsonRpcProvider(
      config.rpcUrl || process.env.POLYGON_RPC_URL || 'https://polygon-mainnet.infura.io/v3/YOUR_KEY'
    );
    
    this.wallet = config.privateKey
      ? new ethers.Wallet(config.privateKey, this.provider)
      : null;
    
    // OPTIMIZED thresholds for more opportunities
    this.minProfitThreshold = config.minProfitThreshold || ethers.utils.parseEther('0.003'); // 0.003 MATIC min
    this.minProfitPercent = config.minProfitPercent || 1.5; // 1.5% minimum profit (lowered for more opportunities)
    this.gasReserve = ethers.utils.parseEther('0.05'); // Reserve 0.05 MATIC for gas (reduced from 0.1)
    this.maxTradeSize = ethers.utils.parseEther(config.tradeAmount || '2.0'); // Max 2 MATIC per trade
    
    this.isRunning = false;
    this.lastError = null;
    this.opportunitiesFound = 0;
    this.totalTrades = 0;
    this.successfulTrades = 0;
    
    // Stats manager for dashboard communication (use network-specific name if not polygon)
    const statsName = this.network === 'polygon' ? 'arbitrage' : `arbitrage-${this.network}`;
    this.stats = new StatsManager(statsName);
    this.failedTrades = 0;
    this.netProfit = 0;
    this.gasSpent = 0;
    this.successRate = 0;
    this.trades = [];
    
    // Volatility monitoring
    this.volatilityMonitor = new VolatilityMonitor(this.provider, {
      normalScanInterval: 45000,      // 45 seconds during normal conditions
      highVolatilityScanInterval: 15000, // 15 seconds during high volatility
      highVolatilityThreshold: 2.0    // 2% average price change = high volatility
    });
    
    // DEX configuration
    this.dexs = Object.values(POLYGON_DEXS).filter(dex => dex.enabled);
    this.tradingPairs = TRADING_PAIRS;
    this.tokens = TOKENS;
    
    // Flash swap config (Uniswap V3 native flash loans)
    this.useFlashSwaps = process.env.USE_FLASH_LOANS !== 'false'; // Enabled by default
    this.flashSwapMinSize = ethers.utils.parseEther('0.1'); // Min size for flash swaps
    this.flashArbitrageContract = process.env.FLASH_ARBITRAGE_CONTRACT_ADDRESS;
    
    // Flash arbitrage contract ABI
    this.flashArbitrageAbi = [
      'function executeArbitrage(address flashPool, address buyDex, address sellDex, address tokenIn, address tokenOut, uint256 amount, uint24 buyFee, uint24 sellFee) external',
      'function owner() view returns (address)',
      'function withdrawToken(address token, uint256 amount) external'
    ];
    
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
      const gasPrice = feeData.gasPrice || ethers.utils.parseUnits('100', 'gwei');
      
      // Estimate: 300k gas for swap, 500k for flash swap
      const estimatedGas = this.useFlashSwaps ? 500000n : 300000n;
      return gasPrice * estimatedGas;
    } catch (error) {
      // Conservative fallback
      return ethers.utils.parseEther('0.05'); // 0.05 MATIC
    }
  }
  
  async scanForArbitrage() {
    if (!this.isRunning) return;
    
    this.emit('log', '🔍 Scanning for arbitrage opportunities...');
    
    try {
      // Check MATIC balance for gas
      const balance = await this.getCachedBalance();
      const balanceMatic = parseFloat(ethers.utils.formatEther(balance));
      
      if (balance.lt(this.gasReserve)) {
        this.emit('log', `⚠️ Low MATIC: ${balanceMatic.toFixed(4)} (need ${ethers.utils.formatEther(this.gasReserve)} for gas)`);
        return;
      }
      
      // Check USDC balance for trading
      let usdcBalance = 0n;
      let usdcFormatted = 0;
      try {
        const usdcContract = new ethers.Contract(
          this.tokens.USDC,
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
        // Fall back to MATIC
        const availableForTrade = balance.sub(this.gasReserve);
        tradeSize = availableForTrade.lt(this.maxTradeSize) ? availableForTrade : this.maxTradeSize;
        tradeSizeFormatted = parseFloat(ethers.utils.formatEther(tradeSize));
        baseToken = 'MATIC';
        
        if (tradeSize < ethers.utils.parseEther('0.01')) {
          this.emit('log', `⚠️ Insufficient balance for trades`);
          return;
        }
        
        this.emit('log', `💰 Trading with MATIC: ${tradeSizeFormatted.toFixed(4)} MATIC`);
      }
      
      // Filter trading pairs based on base token
      const relevantPairs = this.tradingPairs.filter(pair => {
        if (baseToken === 'USDC') {
          // For USDC, look for pairs where USDC is tokenIn or tokenOut
          return pair.tokenIn === this.tokens.USDC || pair.tokenOut === this.tokens.USDC;
        } else {
          // For MATIC, look for WMATIC pairs
          return pair.tokenIn === this.tokens.WMATIC || pair.tokenOut === this.tokens.WMATIC;
        }
      });
      
      this.emit('log', `📊 Scanning ${relevantPairs.length} ${baseToken} pairs...`);
      
      // Scan each relevant trading pair
      for (const pair of relevantPairs) {
        const quotes = await this.getAllQuotes(pair.tokenIn, pair.tokenOut, tradeSize);
        
        if (quotes.length < 2) continue;
        
        // Add pair info to quotes for flash loan
        quotes.forEach(q => {
          q.pool = pair.pool;
          q.pairFee = pair.fee;
          q.path = [pair.tokenIn, pair.tokenOut];
        });
        
        // Sort by output (best to worst)
        quotes.sort((a, b) => Number(b.amountOut - a.amountOut));
        
        const bestSell = quotes[0]; // Highest output
        const bestBuy = quotes[quotes.length - 1]; // Lowest output
        
        if (bestSell.dex === bestBuy.dex) continue; // Same DEX
        
        const sellAmount = parseFloat(ethers.utils.formatUnits(bestSell.amountOut, bestSell.decimals));
        const buyAmount = parseFloat(ethers.utils.formatUnits(bestBuy.amountOut, bestBuy.decimals));
        
        // Track prices for volatility monitoring
        const avgPrice = (sellAmount + buyAmount) / 2;
        this.volatilityMonitor.addPrice(pair.name, avgPrice);
        
        // Sanity check: amounts should be similar
        if (Math.abs(sellAmount - buyAmount) / buyAmount > 0.3) {
          continue; // Likely bad quote
        }
        
        const grossProfit = sellAmount - buyAmount;
        const grossProfitMatic = grossProfit * 0.5; // Rough USDC->MATIC conversion
        
        // Estimate costs
        const estimatedGas = await this.estimateGasCost();
        const gasCostMatic = parseFloat(ethers.utils.formatEther(estimatedGas));
        const swapFee = tradeSizeMatic * 0.003; // 0.3% swap fee
        const flashFee = this.useFlashSwaps ? tradeSizeMatic * 0.0005 : 0; // 0.05% flash fee
        
        const totalCosts = gasCostMatic + swapFee + flashFee;
        const netProfit = grossProfitMatic - totalCosts;
        const profitPercent = (netProfit / tradeSizeMatic) * 100;
        
        // STRICT validation
        const minProfit = parseFloat(ethers.utils.formatEther(this.minProfitThreshold));
        const isValid = 
          netProfit > minProfit &&
          profitPercent > this.minProfitPercent &&
          profitPercent < 20 && // Too good = likely error
          netProfit > gasCostMatic * 3; // Must beat gas by 3x
        
        if (isValid) {
          this.opportunitiesFound++;
          const oppMsg = `🎯 ARBITRAGE OPPORTUNITY on ${pair.name}! Net: ${netProfit.toFixed(6)} MATIC (${profitPercent.toFixed(2)}%)`;
          this.emit('log', oppMsg);
          this.emit('log', `   Buy:  ${bestBuy.dex} = ${buyAmount.toFixed(6)}`);
          this.emit('log', `   Sell: ${bestSell.dex} = ${sellAmount.toFixed(6)}`);
          this.emit('log', `   Gross Profit: ${grossProfitMatic.toFixed(6)} MATIC`);
          this.emit('log', `   Costs: Gas ${gasCostMatic.toFixed(6)} + Fees ${(swapFee + flashFee).toFixed(6)}`);
          this.emit('log', `   Net Profit: ${netProfit.toFixed(6)} MATIC (${profitPercent.toFixed(2)}%)`);
          this.stats.addLog(oppMsg);
          this.stats.incrementCounter('opportunities');
          
          // Execute (flash swap if size permits)
          if (this.useFlashSwaps && tradeSize >= this.flashSwapMinSize) {
            this.emit('log', `⚡ Using FLASH SWAP`);
            this.stats.addLog(`⚡ Executing flash swap arbitrage`);
            await this.executeFlashSwapArbitrage(bestBuy, bestSell, tradeSize, netProfit);
          } else {
            this.emit('log', `💰 Using REGULAR ARBITRAGE`);
            this.stats.addLog(`💰 Executing regular arbitrage`);
            await this.executeRegularArbitrage(bestBuy, bestSell, tradeSize, netProfit);
          }
          
          return; // One at a time
        }
      }
      
      this.emit('log', `No profitable opportunities found (scanned ${this.tradingPairs.length} pairs)`);
      this.updateSuccessRate();
      this.emit('update', this.getStatus());
      
      // Update stats
      this.stats.updateBotStats({
        opportunities: this.opportunitiesFound,
        trades: this.totalTrades,
        successful: this.successfulTrades,
        failed: this.failedTrades,
        netProfit: this.netProfit || 0,
        gasSpent: this.gasSpent || 0,
        lastScan: new Date().toISOString()
      });
      
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Scan failed: ${error.message}`);
      this.stats.addLog(`❌ Scan failed: ${error.message}`, 'error');
    }
  }
  
  async executeFlashSwapArbitrage(buyQuote, sellQuote, amountIn, expectedProfit) {
    try {
      this.totalTrades++;
      this.emit('log', `⚡ Executing FLASH SWAP arbitrage...`);
      
      if (!this.flashArbitrageContract) {
        this.emit('log', `⚠️ Flash arbitrage contract not configured - falling back to regular arb`);
        await this.executeRegularArbitrage(buyQuote, sellQuote, amountIn, expectedProfit);
        return;
      }
      
      // Get the flash pool (use the buy DEX pool as flash source)
      const flashPool = buyQuote.pool;
      const tokenIn = buyQuote.path[0];
      const tokenOut = buyQuote.path[buyQuote.path.length - 1];
      
      // Get fee tiers (use feeTier from quote, fallback to pair fee)
      const buyFee = buyQuote.feeTier || buyQuote.pairFee || 3000;
      const sellFee = sellQuote.feeTier || sellQuote.pairFee || 3000;
      
      this.emit('log', `📋 Flash Arbitrage Parameters:`);
      this.emit('log', `   Flash Pool: ${flashPool}`);
      this.emit('log', `   Buy DEX: ${buyQuote.dex}`);
      this.emit('log', `   Sell DEX: ${sellQuote.dex}`);
      this.emit('log', `   Token In: ${tokenIn}`);
      this.emit('log', `   Token Out: ${tokenOut}`);
      this.emit('log', `   Amount: ${ethers.utils.formatEther(amountIn)} MATIC`);
      this.emit('log', `   Expected Profit: ${expectedProfit.toFixed(6)} MATIC`);
      
      // Create contract instance
      const flashContract = new ethers.Contract(
        this.flashArbitrageContract,
        this.flashArbitrageAbi,
        this.wallet
      );
      
      // Check ownership
      const owner = await flashContract.owner();
      if (owner.toLowerCase() !== this.wallet.address.toLowerCase()) {
        throw new Error(`Contract owner mismatch. Owner: ${owner}, Wallet: ${this.wallet.address}`);
      }
      
      // Get gas price
      const feeData = await this.provider.getFeeData();
      const minPriorityFee = ethers.utils.parseUnits('30', 'gwei');
      const maxPriorityFee = feeData.maxPriorityFeePerGas.gt(minPriorityFee) ? feeData.maxPriorityFeePerGas : minPriorityFee;
      
      // Execute flash arbitrage
      this.emit('log', `📤 Sending flash arbitrage transaction...`);
      const tx = await flashContract.executeArbitrage(
        flashPool,
        buyQuote.router,
        sellQuote.router,
        tokenIn,
        tokenOut,
        amountIn,
        buyFee,
        sellFee,
        {
          gasLimit: 800000,
          maxFeePerGas: feeData.maxFeePerGas.add(maxPriorityFee),
          maxPriorityFeePerGas: maxPriorityFee
        }
      );
      
      this.emit('log', `⏳ Waiting for confirmation... Tx: ${tx.hash}`);
      const receipt = await tx.wait();
      
      if (receipt.status === 1) {
        this.successfulTrades++;
        const gasCost = receipt.gasUsed.mul(receipt.effectiveGasPrice);
        const gasCostMatic = parseFloat(ethers.utils.formatEther(gasCost));
        const actualProfit = expectedProfit - gasCostMatic;
        
        this.netProfit += actualProfit;
        this.gasSpent += gasCostMatic;
        
        this.emit('log', `✅ Flash arbitrage successful!`);
        this.emit('log', `   Gas used: ${receipt.gasUsed.toString()}`);
        this.emit('log', `   Gas cost: ${gasCostMatic.toFixed(6)} MATIC`);
        this.emit('log', `   Net profit: ${actualProfit.toFixed(6)} MATIC`);
        
        this.stats.addLog(`✅ Flash arbitrage: +${actualProfit.toFixed(6)} MATIC`);
        this.stats.incrementCounter('successful');
        
        const trade = {
          timestamp: Date.now(),
          type: 'flash',
          amountIn: ethers.utils.formatEther(amountIn),
          expectedProfit,
          actualProfit,
          gasCost: gasCostMatic,
          txHash: tx.hash,
          success: true
        };
        this.trades.push(trade);
        
      } else {
        throw new Error('Transaction failed');
      }
      
    } catch (error) {
      this.failedTrades++;
      this.lastError = error.message;
      this.emit('log', `❌ Flash swap failed: ${error.message}`);
      this.stats.addLog(`❌ Flash arbitrage failed: ${error.message}`, 'error');
      this.stats.incrementCounter('failed');
    }
  }
  
  async executeRegularArbitrage(buyQuote, sellQuote, amountIn, expectedProfit) {
    try {
      this.totalTrades++;
      this.emit('log', `💰 Executing regular arbitrage...`);
      
      const trade = {
        timestamp: Date.now(),
        amountIn: ethers.utils.formatEther(amountIn),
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
      const actualProfit = parseFloat(ethers.utils.formatEther(finalBalance - initialBalance));
      
      const buyGas = buyReceipt.gasUsed * (buyReceipt.gasPrice || 0n);
      const sellGas = sellReceipt.gasUsed * (sellReceipt.gasPrice || 0n);
      const totalGas = parseFloat(ethers.utils.formatEther(buyGas + sellGas));
      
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
  
  startDynamicScanning() {
    // Clear existing interval if any
    if (this.scanInterval) {
      clearInterval(this.scanInterval);
    }
    
    // Set up dynamic interval that adjusts based on volatility
    const scan = async () => {
      await this.scanForArbitrage();
      
      // Check volatility and adjust interval
      const isHighVol = this.volatilityMonitor.checkVolatility();
      const newInterval = this.volatilityMonitor.getScanInterval();
      
      // Restart interval if volatility changed
      if (this.currentScanInterval !== newInterval) {
        this.currentScanInterval = newInterval;
        clearInterval(this.scanInterval);
        this.scanInterval = setInterval(scan, newInterval);
        
        const mode = isHighVol ? 'HIGH VOLATILITY' : 'NORMAL';
        this.emit('log', `📊 Scan interval adjusted: ${newInterval/1000}s (${mode})`);
        this.stats.addLog(`📊 Scan mode: ${mode} (${newInterval/1000}s)`);
      }
    };
    
    this.currentScanInterval = this.volatilityMonitor.getScanInterval();
    this.scanInterval = setInterval(scan, this.currentScanInterval);
  }
  
  async start() {
    if (this.isRunning) {
      this.emit('log', 'ArbitrageBot already running');
      return;
    }
    
    this.isRunning = true;
    this.emit('log', '🚀 Starting ArbitrageBot...');
    this.emit('log', `⚡ Flash loans: ${this.useFlashSwaps ? 'ENABLED' : 'DISABLED'}`);
    if (this.useFlashSwaps && this.flashArbitrageContract) {
      this.emit('log', `📋 Flash contract: ${this.flashArbitrageContract}`);
    }
    this.stats.setStatus('running');
    this.stats.addLog('🚀 ArbitrageBot started');
    
    try {
      if (!this.wallet) {
        throw new Error('Wallet not configured');
      }
      
      const balance = await this.getCachedBalance();
      this.emit('log', `💰 Wallet balance: ${ethers.utils.formatEther(balance)} MATIC`);
      this.stats.addLog(`💰 Wallet balance: ${ethers.utils.formatEther(balance)} MATIC`);
      
      if (balance.lt(this.gasReserve)) {
        this.emit('log', `⚠️ Low balance warning: ${ethers.utils.formatEther(balance)} MATIC (recommended: ${ethers.utils.formatEther(this.gasReserve)} MATIC)`);
        this.stats.addLog(`⚠️ Low balance warning: ${ethers.utils.formatEther(balance)} MATIC`);
        // Don't throw error, just warn - allow bot to run with low balance
      }
      
      // Dynamic scanning based on volatility
      this.emit('log', `📊 Volatility monitoring: ENABLED`);
      this.emit('log', `   Normal: 45s interval | High volatility: 15s interval`);
      
      // Start with normal interval
      this.startDynamicScanning();
      this.scanForArbitrage(); // Initial scan
      
      this.emit('update', this.getStatus());
      
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Failed to start: ${error.message}`);
      this.stats.setStatus('error');
      this.stats.addLog(`❌ Failed to start: ${error.message}`, 'error');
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
    this.stats.setStatus('stopped');
    this.stats.addLog('🛑 ArbitrageBot stopped');
    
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
