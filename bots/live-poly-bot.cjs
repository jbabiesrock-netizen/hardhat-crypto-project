const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const { createProvider } = require('./utils/provider.js');
require('dotenv').config();

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

class PolygonScalperBot extends EventEmitter {
  constructor(config = {}) {
    super();
    this.provider = createProvider(
      config.rpcUrl || process.env.POLYGON_RPC_URL,
      config.wsUrl || process.env.POLYGON_WS_URL
    );
    this.wallet = process.env.PRIVATE_KEY
      ? new ethers.Wallet(process.env.PRIVATE_KEY, this.provider)
      : null;
    
    // Core state
    this.isRunning = false;
    this.lastError = null;
    this.currentPrice = 0;
    this.totalTrades = 0;
    this.netProfit = 0;
    this.successfulTrades = 0;
    this.failedTrades = 0;
    
    // ✨ QUIRKY INDICATORS STATE ✨
    this.moonPhase = null;
    this.coffeeSentiment = null;
    this.priceHistory = [];
    
    // Contract addresses
    this.routerAddress = '0xE592427A0AEce92De3Edee1F18E0157C05861564'; // Uniswap V3 Router
    this.quoterAddress = '0x61fFE014bA17989E743c5F6cB21bF9697530B21e'; // Uniswap V3 Quoter V2
    this.poolAddress = null;
  }

  // ========== QUIRKY INDICATORS (Restored!) ==========
  
  async fetchMoonPhase() {
    try {
      const now = new Date();
      const synodic = 29.53058867;
      const newMoon = new Date("2024-01-11");
      const days = (now - newMoon) / (1000 * 3600 * 24);
      const phase = (days % synodic) / synodic;
      
      this.moonPhase = { 
        phase, 
        name: this.getMoonPhaseName(phase), 
        strength: Math.abs(phase - 0.5) * 2 
      };
      
      this.emit('log', `🌙 Moon Phase: ${this.moonPhase.name} (${(phase * 100).toFixed(1)}%)`);
    } catch (e) {
      this.moonPhase = { phase: 0.5, name: "unknown", strength: 0 };
    }
  }

  getMoonPhaseName(phase) {
    if (phase < 0.03 || phase > 0.97) return "New Moon";
    if (phase < 0.22) return "Waxing Crescent";
    if (phase < 0.28) return "First Quarter";
    if (phase < 0.47) return "Waxing Gibbous";
    if (phase < 0.53) return "Full Moon";
    if (phase < 0.72) return "Waning Gibbous";
    if (phase < 0.78) return "Last Quarter";
    return "Waning Crescent";
  }

  async fetchCoffeeSentiment() {
    // Placeholder for coffee sentiment - replace with actual API if desired
    const trends = ["bullish", "bearish", "neutral"];
    const idx = Math.floor(Math.random() * 3);
    const trend = trends[idx];
    const strength = Math.random();
    
    this.coffeeSentiment = { 
      trend, 
      strength, 
      impact: trend === "bullish" ? 0.3 : trend === "bearish" ? -0.3 : 0 
    };
    
    this.emit('log', `☕ Coffee Sentiment: ${trend} (${(strength * 100).toFixed(0)}% confidence)`);
  }

  getMoonSignal() {
    if (!this.moonPhase) return 0;
    const moonStrength = 1 - this.moonPhase.strength;
    return (moonStrength - 0.5) * 2; // -1 to 1
  }

  getCoffeeSignal() {
    if (!this.coffeeSentiment) return 0;
    return this.coffeeSentiment.impact * this.coffeeSentiment.strength;
  }

  calculateQuirkyScore(priceImpact) {
    const moonSignal = this.getMoonSignal();
    const coffeeSignal = this.getCoffeeSignal();
    const trendSignal = this.getTrendSignal();
    const volatilitySignal = this.getVolatilitySignal();
    
    // Enhanced weighted combination
    const score = (priceImpact * 0.3) + 
                  (moonSignal * 0.2) + 
                  (coffeeSignal * 0.15) +
                  (trendSignal * 0.25) +
                  (volatilitySignal * 0.1);
    
    return score;
  }

  getTrendSignal() {
    if (this.priceHistory.length < 10) return 0;
    
    // Simple Moving Average (SMA) trend
    const recent = this.priceHistory.slice(-10);
    const older = this.priceHistory.slice(-20, -10);
    
    if (older.length === 0) return 0;
    
    const recentAvg = recent.reduce((a, b) => a + b, 0) / recent.length;
    const olderAvg = older.reduce((a, b) => a + b, 0) / older.length;
    
    const trend = (recentAvg - olderAvg) / olderAvg;
    
    // Normalize to -1 to 1
    return Math.max(-1, Math.min(1, trend * 100));
  }

  getVolatilitySignal() {
    if (this.priceHistory.length < 20) return 0;
    
    const recent = this.priceHistory.slice(-20);
    const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
    
    // Calculate standard deviation
    const variance = recent.reduce((sum, price) => sum + Math.pow(price - avg, 2), 0) / recent.length;
    const stdDev = Math.sqrt(variance);
    
    // Volatility as percentage of price
    const volatility = (stdDev / avg) * 100;
    
    // Higher volatility = higher signal (more opportunity)
    // Normalize: 0-5% volatility maps to 0-1
    return Math.min(1, volatility / 5);
  }

  shouldTrade() {
    if (this.priceHistory.length < 20) {
      this.emit('log', '⏳ Collecting price data...');
      return false;
    }
    
    const trend = this.getTrendSignal();
    const volatility = this.getVolatilitySignal();
    const quirkyScore = this.calculateQuirkyScore(0);
    
    // Trade conditions:
    // 1. Strong trend (abs > 0.3)
    // 2. Sufficient volatility (> 0.2)
    // 3. Positive quirky score (> 0)
    
    const shouldTrade = Math.abs(trend) > 0.3 && volatility > 0.2 && quirkyScore > 0;
    
    if (shouldTrade) {
      this.emit('log', `🎯 Trade signal: Trend=${trend.toFixed(2)}, Vol=${volatility.toFixed(2)}, Quirky=${quirkyScore.toFixed(2)}`);
    }
    
    return shouldTrade;
  }

  // ========== PRICE FETCHING ==========

  async getCurrentPrice() {
    const quoterAbi = [
      'function quoteExactInputSingle((address tokenIn, address tokenOut, uint256 amountIn, uint24 fee, uint160 sqrtPriceLimitX96)) external returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)'
    ];
    const quoter = new ethers.Contract(this.quoterAddress, quoterAbi, this.provider);
    const weth = process.env.WETH_ADDRESS || '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';
    const usdt = process.env.USDT_ADDRESS || '0xc2132D05D31c914a87C6611C10748AEb04B58e8F';

    try {
      const params = {
        tokenIn: weth,
        tokenOut: usdt,
        amountIn: ethers.parseUnits('1', 18),
        fee: 3000,
        sqrtPriceLimitX96: 0
      };
      
      const result = await quoter.quoteExactInputSingle.staticCall(params);
      this.currentPrice = parseFloat(ethers.formatUnits(result[0], 6));
      this.priceHistory.push(this.currentPrice);
      if (this.priceHistory.length > 100) this.priceHistory.shift();
      
      this.emit('log', `💰 Price: 1 WETH = ${this.currentPrice.toFixed(2)} USDT`);
      return this.currentPrice;
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `⚠️ Price fetch error: ${error.shortMessage || error.message}`);
      
      try {
        await this.getPriceFromPool(weth, usdt);
      } catch (fallbackError) {
        this.emit('log', `⚠️ Fallback price fetch failed: ${fallbackError.message}`);
        throw error;
      }
    }
  }

  async getPriceFromPool(token0, token1) {
    const factoryAbi = [
      'function getPool(address tokenA, address tokenB, uint24 fee) external view returns (address pool)'
    ];
    const poolAbi = [
      'function slot0() external view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)'
    ];
    
    const factoryAddress = '0x1F98431c8aD98523631AE4a59f267346ea31F984';
    const factory = new ethers.Contract(factoryAddress, factoryAbi, this.provider);
    
    this.poolAddress = await factory.getPool(token0, token1, 3000);
    
    if (this.poolAddress === ethers.ZeroAddress) {
      throw new Error('Pool does not exist for this token pair');
    }
    
    const pool = new ethers.Contract(this.poolAddress, poolAbi, this.provider);
    const slot0 = await pool.slot0();
    const sqrtPriceX96 = slot0[0];
    const price = (Number(sqrtPriceX96) ** 2) / (2 ** 192);
    
    this.currentPrice = price * (10 ** 12);
    this.priceHistory.push(this.currentPrice);
    if (this.priceHistory.length > 100) this.priceHistory.shift();
    
    this.emit('log', `💰 Price from pool: 1 WETH = ${this.currentPrice.toFixed(2)} USDT`);
    return this.currentPrice;
  }

  // ========== TRADE EXECUTION ==========

  async executeTrade(txHash, amount0, amount1) {
    try {
      if (!this.wallet) {
        this.emit('log', '⚠️ No wallet configured - skipping trade execution');
        return;
      }

      const amount0Formatted = parseFloat(ethers.formatUnits(amount0 < 0n ? -amount0 : amount0, 18));
      const amount1Formatted = parseFloat(ethers.formatUnits(amount1 < 0n ? -amount1 : amount1, 6));
      const priceImpact = (amount1Formatted / this.currentPrice) / amount0Formatted;
      
      // ✨ Calculate quirky score
      const quirkyScore = this.calculateQuirkyScore(Math.abs(priceImpact));
      this.emit('log', `✨ Quirky Score: ${quirkyScore.toFixed(4)} (Moon: ${this.getMoonSignal().toFixed(2)}, Coffee: ${this.getCoffeeSignal().toFixed(2)})`);

      const routerAbi = [
        'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)'
      ];
      const router = new ethers.Contract(this.routerAddress, routerAbi, this.wallet);

      const weth = process.env.WETH_ADDRESS || '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';
      const usdt = process.env.USDT_ADDRESS || '0xc2132D05D31c914a87C6611C10748AEb04B58e8F';
      
      // Dynamic trade sizing based on quirky score and price impact
      let baseTradeSize = 0.5; // Increased from 0.1 to 0.5 WETH
      
      // Adjust based on quirky score
      if (quirkyScore > 0.5) {
        baseTradeSize *= 1.5; // Increase by 50% for strong signals
      } else if (quirkyScore < -0.5) {
        baseTradeSize *= 0.5; // Decrease by 50% for weak signals
      }
      
      // Cap at available balance
      const wethContract = new ethers.Contract(weth, ['function balanceOf(address) view returns (uint256)'], this.provider);
      const wethBalance = await wethContract.balanceOf(this.wallet.address);
      const maxTrade = parseFloat(ethers.formatEther(wethBalance)) * 0.8; // Use max 80% of balance
      
      const finalTradeSize = Math.min(baseTradeSize, maxTrade);
      const tradeAmount = ethers.parseEther(finalTradeSize.toString());
      
      this.emit('log', `📊 Trade size: ${finalTradeSize.toFixed(4)} WETH (Base: ${baseTradeSize.toFixed(4)}, Max: ${maxTrade.toFixed(4)})`);

      const params = {
        tokenIn: weth,
        tokenOut: usdt,
        fee: 3000,
        recipient: this.wallet.address,
        deadline: Math.floor(Date.now() / 1000) + 300,
        amountIn: tradeAmount,
        amountOutMinimum: 0,
        sqrtPriceLimitX96: 0
      };

      // Check approval
      const tokenAbi = [
        'function allowance(address owner, address spender) view returns (uint256)',
        'function approve(address spender, uint256 amount)'
      ];
      const tokenContract = new ethers.Contract(weth, tokenAbi, this.wallet);
      const allowance = await tokenContract.allowance(this.wallet.address, this.routerAddress);
      
      if (BigInt(allowance) < BigInt(tradeAmount)) {
        this.emit('log', '🔐 Approving router to spend WETH...');
        const approveTx = await tokenContract.approve(this.routerAddress, ethers.MaxUint256);
        await approveTx.wait();
        this.emit('log', '✅ Approval confirmed');
      }

      // Execute trade with retry logic
      let retry = 0;
      let lastError = null;
      
      while (retry < 3) {
        try {
          const gasEstimate = await router.exactInputSingle.estimateGas(params);
          const gasLimit = Math.ceil(Number(gasEstimate) * (1 + 0.25 * (retry + 1)));

          const feeData = await this.provider.getFeeData();
          const gasPrice = feeData.maxFeePerGas ?? ethers.parseUnits('75', 'gwei');

          const tx = await router.exactInputSingle(params, { gasLimit, gasPrice });
          const receipt = await tx.wait();

          const gasUsed = receipt.gasUsed * receipt.gasPrice;
          const gasCost = parseFloat(ethers.formatEther(gasUsed));
          const estimatedProfit = amount0Formatted * 0.001;
          const actualProfit = estimatedProfit - gasCost;

          this.successfulTrades++;
          this.netProfit += actualProfit;
          
          this.emit('log', `✅ Trade executed: ${receipt.hash}`);
          this.emit('log', `💎 Profit: ${actualProfit.toFixed(6)} MATIC (Gas: ${gasCost.toFixed(6)})`);
          this.emit('trade', { txHash: receipt.hash, profit: actualProfit, quirkyScore });
          return;
          
        } catch (error) {
          lastError = error;
          this.emit('log', `⚠️ Trade retry #${retry + 1} failed: ${error.shortMessage || error.message}`);
          
          if (/UNPREDICTABLE_GAS_LIMIT|CALL_EXCEPTION|REPLACEMENT_UNDERPRICED|execution reverted/.test(error.message)) {
            retry++;
            await sleep(3000);
            continue;
          } else {
            break;
          }
        }
      }
      
      this.failedTrades++;
      this.lastError = lastError?.message || 'Trade failed after retries';
      this.emit('log', `❌ Trade failed: ${this.lastError}`);
      
    } catch (fatalError) {
      this.failedTrades++;
      this.lastError = fatalError.message;
      this.emit('log', `❌ Trade (fatal) failed: ${fatalError.message}`);
    }
  }

  // ========== EVENT LISTENING ==========

  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    
    try {
      this.emit('log', '🚀 Starting PolygonScalperBot with quirky indicators...');
      
      // Initialize quirky indicators
      await this.fetchMoonPhase();
      await this.fetchCoffeeSentiment();
      await this.getCurrentPrice();

      const weth = process.env.WETH_ADDRESS || '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';
      const usdt = process.env.USDT_ADDRESS || '0xc2132D05D31c914a87C6611C10748AEb04B58e8F';
      
      // Get pool address
      if (!this.poolAddress) {
        const factoryAbi = [
          'function getPool(address tokenA, address tokenB, uint24 fee) external view returns (address pool)'
        ];
        const factoryAddress = '0x1F98431c8aD98523631AE4a59f267346ea31F984';
        const factory = new ethers.Contract(factoryAddress, factoryAbi, this.provider);
        this.poolAddress = await factory.getPool(weth, usdt, 3000);
        this.emit('log', `📍 Pool address: ${this.poolAddress}`);
      }

      const poolAbi = [
        'event Swap(address indexed sender, address indexed recipient, int256 amount0, int256 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick)'
      ];
      const pool = new ethers.Contract(this.poolAddress, poolAbi, this.provider);

      // WebSocket event listening
      if (this.provider instanceof ethers.WebSocketProvider) {
        pool.on('Swap', async (sender, recipient, amount0, amount1, sqrtPriceX96, liquidity, tick, event) => {
          if (!this.isRunning) return;
          
          const amount0Formatted = parseFloat(ethers.formatUnits(amount0 < 0n ? -amount0 : amount0, 18));
          const amount1Formatted = parseFloat(ethers.formatUnits(amount1 < 0n ? -amount1 : amount1, 6));
          const priceImpact = Math.abs((amount1Formatted / this.currentPrice) / amount0Formatted);
          
          this.totalTrades++;
          this.emit('log', `🔄 Swap: ${amount0Formatted.toFixed(6)} WETH <-> ${amount1Formatted.toFixed(2)} USDT, Impact: ${(priceImpact * 100).toFixed(4)}%`);

          // Enhanced trade decision logic
          const shouldExecute = this.shouldTrade() && priceImpact > 0.005; // Lower threshold from 0.01 to 0.005
          
          if (shouldExecute) {
            this.emit('log', '🎯 Trade conditions met - executing...');
            await this.executeTrade(event.log.transactionHash, amount0, amount1);
          } else if (priceImpact > 0.005) {
            this.emit('log', '⏸️ Trade conditions not met - waiting for better signal');
          }
          
          // Update price after large swaps
          if (Math.abs(amount0Formatted) > 1) {
            await this.getCurrentPrice().catch(e => this.lastError = e.message);
          }
          
          this.emit('update', this.getStatus());
        });
        
        this.emit('log', `👂 Listening for Swap events on ${this.poolAddress}`);
      } else {
        this.emit('log', '📊 Using polling for Swap events');
        this.pollSwaps(pool);
      }

      // Periodic updates
      setInterval(async () => {
        if (this.isRunning) {
          await this.getCurrentPrice().catch(e => this.lastError = e.message);
        }
      }, 30000);

      // Update quirky indicators hourly
      setInterval(async () => {
        if (this.isRunning) {
          await this.fetchMoonPhase();
          await this.fetchCoffeeSentiment();
        }
      }, 60 * 60 * 1000);

      this.emit('update', this.getStatus());
      
    } catch (error) {
      this.lastError = error.message;
      this.isRunning = false;
      this.emit('log', `❌ Start failed: ${error.shortMessage || error.message}`);
      this.emit('update', this.getStatus());
      throw error;
    }
  }

  async pollSwaps(pool) {
    const pollInterval = setInterval(async () => {
      if (!this.isRunning) {
        clearInterval(pollInterval);
        return;
      }

      try {
        const currentBlock = await this.provider.getBlockNumber();
        const filter = pool.filters.Swap();

        const logs = await this.provider.getLogs({
          address: pool.target,
          topics: filter.topics,
          fromBlock: currentBlock - 1,
          toBlock: currentBlock
        });

        for (const log of logs) {
          const event = pool.interface.parseLog(log);
          const amount0Formatted = parseFloat(ethers.formatUnits(event.args.amount0 < 0n ? -event.args.amount0 : event.args.amount0, 18));
          const amount1Formatted = parseFloat(ethers.formatUnits(event.args.amount1 < 0n ? -event.args.amount1 : event.args.amount1, 6));
          const priceImpact = Math.abs((amount1Formatted / this.currentPrice) / amount0Formatted);
          
          this.totalTrades++;
          this.emit('log', `🔄 Polled Swap: ${amount0Formatted.toFixed(6)} WETH <-> ${amount1Formatted.toFixed(2)} USDT, Impact: ${(priceImpact * 100).toFixed(4)}%`);
          
          if (priceImpact > 0.01) {
            await this.executeTrade(log.transactionHash, event.args.amount0, event.args.amount1);
          }
        }
        
        this.emit('update', this.getStatus());
      } catch (error) {
        this.lastError = error.message;
        this.emit('log', `⚠️ Poll error: ${error.message}`);
      }
    }, 10000);
  }

  async stop() {
    this.isRunning = false;
    this.emit('log', '🛑 PolygonScalperBot stopped');
    this.emit('update', this.getStatus());
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      totalScans: this.totalTrades,
      netProfit: this.netProfit,
      successfulTrades: this.successfulTrades,
      failedTrades: this.failedTrades,
      price: this.currentPrice,
      moonPhase: this.moonPhase?.name || 'unknown',
      coffeeSentiment: this.coffeeSentiment?.trend || 'unknown',
      lastError: this.lastError || null
    };
  }
}

module.exports = { PolygonScalperBot };
