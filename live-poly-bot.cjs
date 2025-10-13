const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const { createProvider } = require('./utils/provider.js');
const TI = require('technicalindicators'); // UPGRADE: npm install technicalindicators for RSI
require('dotenv').config();

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

class PolygonScalperBot extends EventEmitter {
  constructor(config = {}) {
    super();
    this.provider = createProvider(
      config.rpcUrl || process.env.POLYGON_RPC_URL,
      config.wsUrl || process.env.POLYGON_WS_URL  // UPGRADE: Ensure WS for low latency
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
    
    // Trading parameters - UPGRADE: Tighter controls
    this.slippageTolerance = config.slippageTolerance || 0.005; // 0.5% slippage (tighter for scalping)
    this.scoreThreshold = config.scoreThreshold || 0.7; // Renamed from quirky
    this.minProfitThreshold = config.minProfitThreshold || 0.002; // Min 0.002 MATIC net profit (~$1)
    this.maxTradePercent = 0.2; // UPGRADE: Max 20% of balance per trade
    
    // UPGRADE: Real indicators state
    this.priceHistory = []; // For RSI (keep last 20 for 14-period)
    this.swapVolumes = []; // Track volume for spikes (last 20 swaps)
    this.rsi = null;
    
    // Contract addresses (confirmed for Polygon)
    this.routerAddress = '0xE592427A0AEce92De3Edee1F18E0157C05861564'; // Uniswap V3 SwapRouter02
    this.quoterAddress = '0x61fFE014bA17989E743c5F6cB21bF9697530B21e'; // QuoterV2
    this.poolAddress = null;
    this.wethAddress = process.env.WETH_ADDRESS || '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';
    this.usdtAddress = process.env.USDT_ADDRESS || '0xc2132D05D31c914a87C6611C10748AEb04B58e8F';
  }

  // ========== REAL INDICATORS (Replaces Quirky) ==========
  // UPGRADE: RSI + Volume Spike for signals
  updateIndicators() {
    if (this.priceHistory.length < 14) return 0; // Need min data for RSI

    // RSI: 14-period on closes (use prices as proxy)
    const rsiInput = { period: 14, values: this.priceHistory };
    this.rsi = TI.RSI.calculate(rsiInput)[rsiInput.values.length - 1]; // Latest RSI

    // Volume spike: Avg last 10 swaps vs current
    const avgVolume = this.swapVolumes.slice(-10).reduce((a, b) => a + b, 0) / 10 || 1;
    const volumeSpike = this.swapVolumes[this.swapVolumes.length - 1] / avgVolume;

    return { rsi: this.rsi, volumeSpike };
  }

  getRSISignal() {
    if (this.rsi === null) return 0;
    if (this.rsi < 30) return 1; // Oversold: Buy signal
    if (this.rsi > 70) return -1; // Overbought: Sell signal
    return 0;
  }

  getVolumeSignal() {
    const indicators = this.updateIndicators();
    if (!indicators) return 0;
    return indicators.volumeSpike > 1.5 ? 0.4 : 0; // Spike >1.5x avg: +0.4 to score
  }

  calculateScore(priceImpact, swapDirection) { // UPGRADE: Direction-aware (1 for buy swap, -1 for sell)
    const indicators = this.updateIndicators();
    if (!indicators) return 0;

    const rsiSignal = this.getRSISignal();
    const volumeSignal = this.getVolumeSignal();
    const impactSignal = Math.min(priceImpact * 10, 1); // Normalize impact (e.g., 0.1 -> 1)

    // Weighted: 40% RSI (momentum), 30% Impact, 20% Volume, 10% Direction alignment
    let score = (Math.abs(rsiSignal) * 0.4) + (impactSignal * 0.3) + (volumeSignal * 0.2);
    
    // Align with direction: If buy swap (positive direction) and RSI low (buy signal), boost
    if (swapDirection > 0 && rsiSignal > 0) score += 0.1;
    else if (swapDirection < 0 && rsiSignal < 0) score += 0.1;

    return Math.min(score, 1); // Cap at 1
  }

  // ========== PRICE FETCHING (Minor Tweaks) ==========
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
      
      const [amountOut] = await quoter.quoteExactInputSingle.staticCall(params);
      this.currentPrice = parseFloat(ethers.formatUnits(amountOut, 6));
      this.priceHistory.push(this.currentPrice);
      if (this.priceHistory.length > 20) this.priceHistory.shift(); // UPGRADE: Shorter history for faster RSI
      
      this.emit('log', `💰 Price: 1 WETH = ${this.currentPrice.toFixed(2)} USDT`);
      return this.currentPrice;
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `⚠️ Price fetch error: ${error.shortMessage || error.message}`);
      
      try {
        await this.getPriceFromPool(this.wethAddress, this.usdtAddress);
      } catch (fallbackError) {
        this.emit('log', `⚠️ Fallback price fetch failed: ${fallbackError.message}`);
        throw error;
      }
    }
  }

  async getPriceFromPool(token0, token1) {
    // ... (unchanged, but add this.poolAddress check)
    if (this.poolAddress === ethers.ZeroAddress) {
      throw new Error('Pool does not exist');
    }
    // Rest unchanged
  }

  // ========== TRADE EXECUTION (Major Overhaul) ==========
  async executeTrade(txHash, amount0, amount1, swapDirection) { // UPGRADE: Add swapDirection (1 buy WETH, -1 sell)
    try {
      if (!this.wallet) {
        this.emit('log', '⚠️ No wallet configured - skipping trade execution');
        return;
      }

      const amount0Abs = amount0 < 0n ? -amount0 : amount0;
      const amount1Abs = amount1 < 0n ? -amount1 : amount1;
      const amount0Formatted = parseFloat(ethers.formatEther(amount0Abs));
      const amount1Formatted = parseFloat(ethers.formatUnits(amount1Abs, 6));
      const priceImpact = Math.abs(amount1Formatted / (amount0Formatted * this.currentPrice)); // Normalized impact

      // UPGRADE: Update indicators and calculate real score
      this.updateIndicators();
      const score = this.calculateScore(priceImpact, swapDirection);
      this.emit('log', `✨ Score: ${score.toFixed(4)} (RSI: ${this.rsi?.toFixed(2)}, Vol Spike: ${(this.getVolumeSignal() * 100).toFixed(0)}%)`);

      if (score < this.scoreThreshold) {
        this.emit('log', `⏭️ Score ${score.toFixed(4)} below ${this.scoreThreshold}. Skipping trade.`);
        return;
      }

      // UPGRADE: Real balance check and sizing
      const balanceAbi = ['function balanceOf(address) view returns (uint256)'];
      const wethContract = new ethers.Contract(this.wethAddress, balanceAbi, this.provider);
      const wethBalance = await wethContract.balanceOf(this.wallet.address);
      const balanceEth = parseFloat(ethers.formatEther(wethBalance));
      
      if (balanceEth < 0.00005) { // Lower threshold for your small balance
        this.emit('log', `⚠️ Insufficient WETH: ${balanceEth.toFixed(6)} - skipping`);
        return;
      }
      
      const tradeAmountEth = Math.min(balanceEth * this.maxTradePercent, 0.05); // Max 20% or 0.05 WETH
      const tradeAmount = ethers.parseEther(tradeAmountEth.toFixed(6));

      // UPGRADE: Simulate profit with quoter (bidirectional)
      const isBuySignal = this.getRSISignal() > 0; // Buy WETH with USDT if oversold
      const [tokenIn, tokenOut, decimalsOut] = isBuySignal 
        ? [this.usdtAddress, this.wethAddress, 18] 
        : [this.wethAddress, this.usdtAddress, 6];
      
      // But check if we have input token balance (for buy, need USDT - assume bridged or skip if low)
      if (isBuySignal) {
        const usdtBalance = await wethContract.balanceOf(this.wallet.address); // Reuse ABI, but swap address
        const usdtContract = new ethers.Contract(this.usdtAddress, balanceAbi, this.provider);
        const usdtBal = parseFloat(ethers.formatUnits(await usdtContract.balanceOf(this.wallet.address), 6));
        if (usdtBal < tradeAmountEth * this.currentPrice) {
          this.emit('log', `⚠️ Insufficient USDT for buy: ${usdtBal.toFixed(2)}`);
          return;
        }
      }

      // Quote output
      const quoter = new ethers.Contract(this.quoterAddress, /* quoterAbi as before */, this.provider);
      const params = {
        tokenIn,
        tokenOut,
        amountIn: tradeAmount, // For buy, convert USDT amount: ethers.parseUnits((tradeAmountEth * this.currentPrice).toFixed(6), 6)
        fee: 3000,
        sqrtPriceLimitX96: 0
      };
      if (isBuySignal) params.amountIn = ethers.parseUnits((tradeAmountEth * this.currentPrice).toFixed(6), 6); // Adjust for USDT input

      const [expectedOut] = await quoter.quoteExactInputSingle.staticCall(params);
      const expectedOutFormatted = parseFloat(ethers.formatUnits(expectedOut, decimalsOut));
      
      // Min out with slippage
      const minOut = expectedOut * (1n - BigInt(Math.floor(this.slippageTolerance * 10000))) / 10000n;
      
      // UPGRADE: Real gas + profit estimate (in MATIC equiv)
      const gasEstimate = await this.estimateGasForTrade(params, isBuySignal);
      const gasCostMatic = parseFloat(ethers.formatEther(gasEstimate));
      const inputValueUSD = isBuySignal ? (Number(params.amountIn) / 1e6) : (tradeAmountEth * this.currentPrice); // Approx USD
      const outputValueUSD = isBuySignal ? (expectedOutFormatted * this.currentPrice) : expectedOutFormatted;
      const grossProfitUSD = outputValueUSD - inputValueUSD;
      const netProfitMatic = (grossProfitUSD / this.currentPrice) - gasCostMatic; // Rough MATIC equiv

      if (netProfitMatic < this.minProfitThreshold) {
        this.emit('log', `⏭️ Not profitable: Est net ${netProfitMatic.toFixed(6)} MATIC (gross ${grossProfitUSD.toFixed(2)} USD, gas ${gasCostMatic.toFixed(6)})`);
        return;
      }

      this.emit('log', `💰 Est net profit: ${netProfitMatic.toFixed(6)} MATIC ✅`);

      // Approval (unchanged, but for tokenIn)
      const tokenContract = new ethers.Contract(tokenIn, /* tokenAbi */, this.wallet);
      const allowance = await tokenContract.allowance(this.wallet.address, this.routerAddress);
      if (BigInt(allowance) < BigInt(params.amountIn)) {
        const approveTx = await tokenContract.approve(this.routerAddress, ethers.MaxUint256);
        await approveTx.wait();
        this.emit('log', '✅ Approval confirmed');
      }

      // Execute (use exactInputSingle)
      const router = new ethers.Contract(this.routerAddress, /* routerAbi */, this.wallet);
      const deadline = Math.floor(Date.now() / 1000) + 60; // UPGRADE: Shorter deadline
      const tradeParams = { ...params, recipient: this.wallet.address, deadline, amountOutMinimum: minOut };

      let retry = 0;
      while (retry < 3) {
        try {
          const tx = await router.exactInputSingle(tradeParams, { gasLimit: gasEstimate * 120n / 100n });
          const receipt = await tx.wait();
          
          const actualGas = parseFloat(ethers.formatEther(receipt.gasUsed * receipt.gasPrice || 0n));
          const actualProfit = netProfitMatic - (actualGas - gasCostMatic); // Adjust for actual gas
          
          this.successfulTrades++;
          this.netProfit += actualProfit;
          this.emit('log', `✅ Trade executed: ${receipt.hash} (Direction: ${isBuySignal ? 'BUY' : 'SELL'})`);
          this.emit('log', `💎 Actual profit: ${actualProfit.toFixed(6)} MATIC (Gas: ${actualGas.toFixed(6)})`);
          this.emit('trade', { txHash: receipt.hash, profit: actualProfit, score });
          return;
        } catch (error) {
          retry++;
          this.emit('log', `⚠️ Retry ${retry}: ${error.shortMessage || error.message}`);
          await sleep(2000 * retry);
        }
      }
      
      this.failedTrades++;
      this.emit('log', `❌ Trade failed after retries`);
      
    } catch (error) {
      this.failedTrades++;
      this.lastError = error.message;
      this.emit('log',
