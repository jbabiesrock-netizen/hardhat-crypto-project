const { ethers } = require('ethers');
const { EventEmitter } = require('events');
require('dotenv').config();

// Install: npm install technicalindicators
let TI;
try {
  TI = require('technicalindicators');
} catch (e) {
  console.warn('⚠️ technicalindicators not installed. Run: npm install technicalindicators');
  TI = null;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

class PolygonScalperBot extends EventEmitter {
  constructor(config = {}) {
    super();
    
    // HTTP ONLY - no websockets
    this.provider = new ethers.JsonRpcProvider(
      config.rpcUrl || process.env.POLYGON_RPC_URL || 'https://polygon-mainnet.infura.io/v3/YOUR_KEY'
    );
    
    this.wallet = process.env.PRIVATE_KEY
      ? new ethers.Wallet(process.env.PRIVATE_KEY, this.provider)
      : null;
    
    // State
    this.isRunning = false;
    this.lastError = null;
    this.currentPrice = 0;
    this.totalTrades = 0;
    this.netProfit = 0;
    this.successfulTrades = 0;
    this.failedTrades = 0;
    
    // Trading parameters - CONSERVATIVE
    this.slippageTolerance = config.slippageTolerance || 0.01; // 1% slippage
    this.scoreThreshold = config.scoreThreshold || 0.75; // 75% confidence min
    this.minProfitThreshold = 0.005; // 0.005 MATIC min profit
    this.maxTradePercent = 0.1; // Max 10% of balance per trade
    this.gasReserve = ethers.parseEther('0.5'); // Reserve 0.5 MATIC for gas
    
    // Technical indicators
    this.priceHistory = [];
    this.swapVolumes = [];
    this.rsi = null;
    
    // Contract addresses (Polygon)
    this.routerAddress = '0xE592427A0AEce92De3Edee1F18E0157C05861564'; // Uniswap V3 Router
    this.quoterAddress = '0x61fFE014bA17989E743c5F6cB21bF9697530B21e'; // QuoterV2
    this.wethAddress = process.env.WETH_ADDRESS || '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';
    this.usdtAddress = process.env.USDT_ADDRESS || '0xc2132D05D31c914a87C6611C10748AEb04B58e8F';
    
    this.emit('log', 'PolygonScalperBot initialized (HTTP mode)');
  }
  
  // ========== TECHNICAL INDICATORS ==========
  updateIndicators() {
    if (!TI || this.priceHistory.length < 14) return null;
    
    try {
      // RSI
      const rsiInput = { period: 14, values: this.priceHistory };
      const rsiResult = TI.RSI.calculate(rsiInput);
      this.rsi = rsiResult[rsiResult.length - 1];
      
      // Volume spike
      const avgVolume = this.swapVolumes.slice(-10).reduce((a, b) => a + b, 0) / 10 || 1;
      const volumeSpike = this.swapVolumes[this.swapVolumes.length - 1] / avgVolume;
      
      return { rsi: this.rsi, volumeSpike };
    } catch (error) {
      this.emit('log', `⚠️ Indicator error: ${error.message}`);
      return null;
    }
  }
  
  getRSISignal() {
    if (this.rsi === null || this.rsi === undefined) return 0;
    if (this.rsi < 30) return 1; // Oversold: Buy
    if (this.rsi > 70) return -1; // Overbought: Sell
    return 0;
  }
  
  getVolumeSignal() {
    const indicators = this.updateIndicators();
    if (!indicators) return 0;
    return indicators.volumeSpike > 1.5 ? 0.3 : 0;
  }
  
  calculateScore(priceImpact, swapDirection) {
    const indicators = this.updateIndicators();
    if (!indicators) return 0;
    
    const rsiSignal = this.getRSISignal();
    const volumeSignal = this.getVolumeSignal();
    const impactSignal = Math.min(priceImpact * 10, 1);
    
    // Weighted score
    let score = (Math.abs(rsiSignal) * 0.4) + (impactSignal * 0.3) + (volumeSignal * 0.2);
    
    // Direction alignment
    if (swapDirection > 0 && rsiSignal > 0) score += 0.1;
    else if (swapDirection < 0 && rsiSignal < 0) score += 0.1;
    
    return Math.min(score, 1);
  }
  
  // ========== PRICE FETCHING ==========
  async getCurrentPrice() {
    const quoterAbi = [
      'function quoteExactInputSingle((address tokenIn, address tokenOut, uint256 amountIn, uint24 fee, uint160 sqrtPriceLimitX96)) external returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)'
    ];
    const quoter = new ethers.Contract(this.quoterAddress, quoterAbi, this.provider);
    
    try {
      const params = {
        tokenIn: this.wethAddress,
        tokenOut: this.usdtAddress,
        amountIn: ethers.parseUnits('1', 18),
        fee: 3000,
        sqrtPriceLimitX96: 0
      };
      
      const result = await quoter.quoteExactInputSingle.staticCall(params);
      this.currentPrice = parseFloat(ethers.formatUnits(result[0], 6));
      
      this.priceHistory.push(this.currentPrice);
      if (this.priceHistory.length > 20) this.priceHistory.shift();
      
      this.emit('log', `💰 Price: 1 WETH = ${this.currentPrice.toFixed(2)} USDT`);
      return this.currentPrice;
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `⚠️ Price fetch error: ${error.message}`);
      throw error;
    }
  }
  
  // ========== TRADE EXECUTION ==========
  async executeTrade(txHash, amount0, amount1, swapDirection) {
    try {
      if (!this.wallet) {
        this.emit('log', '⚠️ No wallet - skipping trade');
        return;
      }
      
      const amount0Abs = amount0 < 0n ? -amount0 : amount0;
      const amount1Abs = amount1 < 0n ? -amount1 : amount1;
      const amount0Formatted = parseFloat(ethers.formatEther(amount0Abs));
      const amount1Formatted = parseFloat(ethers.formatUnits(amount1Abs, 6));
      const priceImpact = Math.abs(amount1Formatted / (amount0Formatted * this.currentPrice));
      
      // Update indicators
      this.swapVolumes.push(amount0Formatted);
      if (this.swapVolumes.length > 20) this.swapVolumes.shift();
      
      this.updateIndicators();
      const score = this.calculateScore(priceImpact, swapDirection);
      
      this.emit('log', `✨ Score: ${score.toFixed(4)} (RSI: ${this.rsi?.toFixed(2) || 'N/A'})`);
      
      if (score < this.scoreThreshold) {
        this.emit('log', `⏭️ Score ${score.toFixed(4)} below threshold ${this.scoreThreshold}`);
        return;
      }
      
      // Check balance
      const balanceAbi = ['function balanceOf(address) view returns (uint256)', 'function approve(address,uint256) returns (bool)', 'function allowance(address,address) view returns (uint256)'];
      const wethContract = new ethers.Contract(this.wethAddress, balanceAbi, this.provider);
      const wethBalance = await wethContract.balanceOf(this.wallet.address);
      const balanceEth = parseFloat(ethers.formatEther(wethBalance));
      
      if (balanceEth < 0.0001) {
        this.emit('log', `⚠️ Insufficient WETH: ${balanceEth.toFixed(6)}`);
        return;
      }
      
      // Check MATIC for gas
      const maticBalance = await this.provider.getBalance(this.wallet.address);
      if (maticBalance < this.gasReserve) {
        this.emit('log', `⚠️ Insufficient MATIC for gas: ${ethers.formatEther(maticBalance)}`);
        return;
      }
      
      // Trade sizing
      const tradeAmountEth = Math.min(balanceEth * this.maxTradePercent, 0.01);
      const tradeAmount = ethers.parseEther(tradeAmountEth.toFixed(6));
      
      // Determine direction
      const isBuySignal = this.getRSISignal() > 0; // Buy WETH if oversold
      const [tokenIn, tokenOut, decimalsOut] = isBuySignal
        ? [this.usdtAddress, this.wethAddress, 18]
        : [this.wethAddress, this.usdtAddress, 6];
      
      // Check input token balance
      if (isBuySignal) {
        const usdtContract = new ethers.Contract(this.usdtAddress, balanceAbi, this.provider);
        const usdtBal = parseFloat(ethers.formatUnits(await usdtContract.balanceOf(this.wallet.address), 6));
        const neededUsdt = tradeAmountEth * this.currentPrice;
        
        if (usdtBal < neededUsdt) {
          this.emit('log', `⚠️ Insufficient USDT: have ${usdtBal.toFixed(2)}, need ${neededUsdt.toFixed(2)}`);
          return;
        }
      }
      
      // Quote the trade
      const quoterAbi = [
        'function quoteExactInputSingle((address tokenIn, address tokenOut, uint256 amountIn, uint24 fee, uint160 sqrtPriceLimitX96)) external returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)'
      ];
      const quoter = new ethers.Contract(this.quoterAddress, quoterAbi, this.provider);
      
      const inputAmount = isBuySignal
        ? ethers.parseUnits((tradeAmountEth * this.currentPrice).toFixed(6), 6)
        : tradeAmount;
      
      const params = {
        tokenIn,
        tokenOut,
        amountIn: inputAmount,
        fee: 3000,
        sqrtPriceLimitX96: 0
      };
      
      const quoteResult = await quoter.quoteExactInputSingle.staticCall(params);
      const expectedOut = quoteResult[0];
      const expectedOutFormatted = parseFloat(ethers.formatUnits(expectedOut, decimalsOut));
      
      // Min out with slippage
      const slippageBps = BigInt(Math.floor(this.slippageTolerance * 10000));
      const minOut = expectedOut * (10000n - slippageBps) / 10000n;
      
      // Gas estimate
      const gasEstimate = quoteResult[3] || 300000n;
      const feeData = await this.provider.getFeeData();
      const gasPrice = feeData.gasPrice || ethers.parseUnits('100', 'gwei');
      const gasCostMatic = parseFloat(ethers.formatEther(gasEstimate * gasPrice));
      
      // Profit calculation
      const inputValueUSD = isBuySignal
        ? parseFloat(ethers.formatUnits(inputAmount, 6))
        : tradeAmountEth * this.currentPrice;
      const outputValueUSD = isBuySignal
        ? expectedOutFormatted * this.currentPrice
        : expectedOutFormatted;
      
      const grossProfitUSD = outputValueUSD - inputValueUSD;
      const netProfitMatic = (grossProfitUSD / this.currentPrice) - gasCostMatic;
      
      if (netProfitMatic < this.minProfitThreshold) {
        this.emit('log', `⏭️ Not profitable: ${netProfitMatic.toFixed(6)} MATIC (need ${this.minProfitThreshold})`);
        return;
      }
      
      this.emit('log', `💰 Est net profit: ${netProfitMatic.toFixed(6)} MATIC ✅`);
      
      // Approve token
      const tokenContract = new ethers.Contract(tokenIn, balanceAbi, this.wallet);
      const allowance = await tokenContract.allowance(this.wallet.address, this.routerAddress);
      
      if (allowance < inputAmount) {
        this.emit('log', '🔓 Approving router...');
        const approveTx = await tokenContract.approve(this.routerAddress, ethers.MaxUint256);
        await approveTx.wait();
        this.emit('log', '✅ Approval confirmed');
      }
      
      // Execute trade
      const routerAbi = [
        'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)'
      ];
      const router = new ethers.Contract(this.routerAddress, routerAbi, this.wallet);
      
      const deadline = Math.floor(Date.now() / 1000) + 180; // 3 min
      const tradeParams = {
        tokenIn,
        tokenOut,
        fee: 3000,
        recipient: this.wallet.address,
        deadline,
        amountIn: inputAmount,
        amountOutMinimum: minOut,
        sqrtPriceLimitX96: 0
      };
      
      let retry = 0;
      while (retry < 2) {
        try {
          const tx = await router.exactInputSingle(tradeParams, {
            gasLimit: gasEstimate * 120n / 100n,
            gasPrice: gasPrice * 110n / 100n // 10% buffer
          });
          
          this.emit('log', `⏳ Trade submitted: ${tx.hash}`);
          const receipt = await tx.wait();
          
          const actualGas = parseFloat(ethers.formatEther(receipt.gasUsed * (receipt.gasPrice || gasPrice)));
          const actualProfit = netProfitMatic - (actualGas - gasCostMatic);
          
          this.successfulTrades++;
          this.netProfit += actualProfit;
          this.totalTrades++;
          
          this.emit('log', `✅✅✅ TRADE SUCCESSFUL! ✅✅✅`);
          this.emit('log', `   TxHash: ${receipt.hash}`);
          this.emit('log', `   Direction: ${isBuySignal ? 'BUY WETH' : 'SELL WETH'}`);
          this.emit('log', `   Profit: ${actualProfit.toFixed(6)} MATIC`);
          this.emit('log', `   Gas: ${actualGas.toFixed(6)} MATIC`);
          
          this.emit('trade', {
            txHash: receipt.hash,
            profit: actualProfit,
            score,
            direction: isBuySignal ? 'BUY' : 'SELL'
          });
          
          this.emit('update', this.getStatus());
          return;
          
        } catch (error) {
          retry++;
          this.emit('log', `⚠️ Retry ${retry}/2: ${error.message}`);
          
          if (retry < 2) {
            await sleep(2000 * retry);
          }
        }
      }
      
      this.failedTrades++;
      this.totalTrades++;
      this.emit('log', `❌ Trade failed after retries`);
      this.emit('update', this.getStatus());
      
    } catch (error) {
      this.failedTrades++;
      this.totalTrades++;
      this.lastError = error.message;
      this.emit('log', `❌ Trade execution error: ${error.message}`);
      this.emit('update', this.getStatus());
    }
  }
  
  // ========== MONITORING ==========
  async monitorSwaps() {
    if (!this.isRunning) return;
    
    try {
      // Fetch current price to update indicators
      await this.getCurrentPrice();
      
      // In a real implementation, you'd listen to pool events
      // For now, we'll simulate a swap detection
      const mockSwapDirection = Math.random() > 0.5 ? 1 : -1;
      const mockAmount0 = ethers.parseEther((Math.random() * 0.1).toFixed(6));
      const mockAmount1 = ethers.parseUnits((parseFloat(ethers.formatEther(mockAmount0)) * this.currentPrice).toFixed(6), 6);
      
      // Execute trade if conditions are met
      await this.executeTrade('0x...', mockAmount0, mockAmount1, mockSwapDirection);
      
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `⚠️ Monitor error: ${error.message}`);
    }
  }
  
  // ========== LIFECYCLE ==========
  async start() {
    if (this.isRunning) {
      this.emit('log', 'PolygonScalperBot already running');
      return;
    }
    
    this.isRunning = true;
    this.emit('log', '🚀 Starting PolygonScalperBot...');
    
    try {
      if (!this.wallet) {
        throw new Error('Wallet not configured');
      }
      
      const balance = await this.provider.getBalance(this.wallet.address);
      this.emit('log', `💰 MATIC balance: ${ethers.formatEther(balance)}`);
      
      if (balance < this.gasReserve) {
        throw new Error(`Insufficient MATIC. Need at least ${ethers.formatEther(this.gasReserve)}`);
      }
      
      // Get initial price
      await this.getCurrentPrice();
      
      // Monitor every 60 seconds (conservative)
      this.monitorInterval = setInterval(() => this.monitorSwaps(), 60000);
      this.monitorSwaps(); // Initial check
      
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
      this.emit('log', 'PolygonScalperBot not running');
      return;
    }
    
    this.isRunning = false;
    
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval);
      this.monitorInterval = null;
    }
    
    this.emit('log', '🛑 PolygonScalperBot stopped');
    this.emit('update', this.getStatus());
  }
  
  getStatus() {
    return {
      isRunning: this.isRunning,
      totalTrades: this.totalTrades,
      successfulTrades: this.successfulTrades,
      failedTrades: this.failedTrades,
      netProfit: this.netProfit,
      currentPrice: this.currentPrice,
      rsi: this.rsi,
      lastUpdate: Date.now(),
      lastError: this.lastError
    };
  }
}

module.exports = { PolygonScalperBot };
