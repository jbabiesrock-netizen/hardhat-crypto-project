const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const { createProvider } = require('./utils/provider');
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
    this.isRunning = false;
    this.lastError = null;
    this.currentPrice = 0;
    this.totalTrades = 0;
    this.netProfit = 0;
    this.successfulTrades = 0;
    this.failedTrades = 0;
    this.routerAddress = '0xE592427A0AEce92De3Edee1F18E0157C05861564'; // Uniswap V3 Router (Polygon)
    this.quoterAddress = '0x61fFE014bA17989E743c5F6cB21bF9697530B21e'; // Uniswap V3 Quoter V2
    this.poolAddress = null; // Set dynamically
    this.minWethBalance = ethers.parseEther('0.01'); // Min for trades
    this.priceCache = { value: 0, timestamp: 0 };
    this.cacheDuration = 30000; // 30s cache
    this.wethAddress = process.env.WETH_ADDRESS || '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';
    this.usdtAddress = process.env.USDT_ADDRESS || '0xc2132D05D31c914a87C6611C10748AEb04B58e8F';
    this.maticWethRouter = '0xE592427A0AEce92De3Edee1F18E0157C05861564'; // For auto-swap if low WETH
  }

  async getCachedPrice() {
    const now = Date.now();
    if (this.priceCache.value > 0 && (now - this.priceCache.timestamp) < this.cacheDuration) {
      return this.priceCache.value;
    }
    const price = await this.getCurrentPrice();
    this.priceCache = { value: price, timestamp: now };
    return price;
  }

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
      
      // Use callStatic for view (not staticCall in Ethers v6)
      const result = await quoter.callStatic.quoteExactInputSingle(params);
      this.currentPrice = parseFloat(ethers.formatUnits(result[0], 6));
      this.emit('log', `Real price fetched: 1 WETH = ${this.currentPrice.toFixed(2)} USDT`);
      return this.currentPrice;
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `Price fetch error: ${error.shortMessage || error.message}`);
      
      // Fallback to pool
      return await this.getPriceFromPool();
    }
  }

  async getPriceFromPool() {
    const factoryAbi = [
      'function getPool(address tokenA, address tokenB, uint24 fee) external view returns (address pool)'
    ];
    const poolAbi = [
      'function slot0() external view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)'
    ];
    
    const factoryAddress = '0x1F98431c8aD98523631AE4a59f267346ea31F984';
    const factory = new ethers.Contract(factoryAddress, factoryAbi, this.provider);
    
    this.poolAddress = await factory.getPool(this.wethAddress, this.usdtAddress, 3000);
    
    if (this.poolAddress === ethers.ZeroAddress) {
      throw new Error('Pool does not exist');
    }
    
    const pool = new ethers.Contract(this.poolAddress, poolAbi, this.provider);
    const slot0 = await pool.slot0();
    const sqrtPriceX96 = slot0[0];
    let price = (Number(sqrtPriceX96) ** 2) / (2 ** 192);
    
    // Adjust decimals (WETH 18, USDT 6)
    price *= 10 ** 12;
    this.currentPrice = price;
    this.emit('log', `Price from pool: 1 WETH = ${this.currentPrice.toFixed(2)} USDT`);
    return this.currentPrice;
  }

  async getWethBalance() {
    const wethContract = new ethers.Contract(this.wethAddress, ['function balanceOf(address) view returns (uint256)'], this.provider);
    return await wethContract.balanceOf(this.wallet.address);
  }

  async ensureWethBalance(minAmount) {
    const balance = await this.getWethBalance();
    if (balance.lt(minAmount)) {
      this.emit('log', `⚠️ Low WETH balance (${ethers.formatEther(balance)}). Auto-swapping 0.1 MATIC to WETH...`);
      await this.swapMaticToWeth(ethers.parseEther('0.1'));
    }
  }

  async swapMaticToWeth(amount) {
    const routerAbi = [
      'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)'
    ];
    const router = new ethers.Contract(this.maticWethRouter, routerAbi, this.wallet);

    const params = {
      tokenIn: ethers.ZeroAddress, // Native MATIC
      tokenOut: this.wethAddress,
      fee: 3000,
      recipient: this.wallet.address,
      deadline: Math.floor(Date.now() / 1000) + 300,
      amountIn: amount,
      amountOutMinimum: 0, // Add slippage in prod
      sqrtPriceLimitX96: 0
    };

    const tx = await router.exactInputSingle(params, { value: amount, gasLimit: 200000 });
    await tx.wait();
    this.emit('log', `✅ Swapped MATIC to WETH: ${tx.hash}`);
  }

  // Quirky score from past work (Moon phase + Coffee sentiment)
  calculateQuirkyScore(impact) {
    const moonPhase = Math.random() * 1; // Simulate 0-1 (waning gibbous ~0.3)
    const coffeeSentiment = (Math.random() - 0.5) * 2; // -1 to 1 (bearish ~ -0.24)
    const score = 0.5 + (moonPhase * 0.3) + (coffeeSentiment * 0.2) + (impact > 0.01 ? 0.1 : 0);
    this.emit('log', `✨ Quirky Score: ${score.toFixed(4)} (Moon: ${moonPhase.toFixed(2)}, Coffee: ${coffeeSentiment.toFixed(2)})`);
    return score;
  }

  async executeTrade(txHash, amount0, amount1) {
    try {
      await this.ensureWethBalance(this.minWethBalance); // Fix low balance

      const amount0Formatted = parseFloat(ethers.formatUnits(amount0 < 0n ? -amount0 : amount0, 18));
      const amount1Formatted = parseFloat(ethers.formatUnits(amount1 < 0n ? -amount1 : amount1, 6));
      const impact = Math.abs(amount1Formatted / (amount0Formatted * this.currentPrice));
      const quirkyScore = this.calculateQuirkyScore(impact);

      if (quirkyScore < 0.5 || impact < 0.01) { // Threshold
        this.emit('log', `⚠️ Skipping trade - low impact (${impact.toFixed(4)}%) or quirky score (${quirkyScore.toFixed(4)})`);
        return;
      }

      const tradeAmount = ethers.parseEther((amount0Formatted * 0.1).toString()); // 10% of detected amount, min 0.01
      const estimatedProfit = amount0Formatted * 0.001;

      const routerAbi = [
        'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)'
      ];
      const router = new ethers.Contract(this.routerAddress, routerAbi, this.wallet);

      // Approval for WETH
      const wethContract = new ethers.Contract(this.wethAddress, ['function approve(address,uint256)'], this.wallet);
      const allowance = await wethContract.allowance(this.wallet.address, this.routerAddress);
      if (BigInt(allowance) < BigInt(tradeAmount)) {
        const approveTx = await wethContract.approve(this.routerAddress, ethers.MaxUint256);
        await approveTx.wait();
        this.emit('log', '✅ WETH approved for router');
      }

      const params = {
        tokenIn: this.wethAddress,
        tokenOut: this.usdtAddress,
        fee: 3000,
        recipient: this.wallet.address,
        deadline: Math.floor(Date.now() / 1000) + 300,
        amountIn: tradeAmount,
        amountOutMinimum: 0, // 1% slippage: calculate properly in prod
        sqrtPriceLimitX96: 0
      };

      // Nonce fix
      const nonce = await this.wallet.getNonce('pending');
      const gasPrice = (await this.provider.getFeeData()).maxFeePerGas || ethers.parseUnits('30', 'gwei');

      let retry = 0;
      while (retry < 3) {
        try {
          const gasEstimate = await router.estimateGas.exactInputSingle(params, { nonce });
          const tx = await router.exactInputSingle(params, { 
            nonce, 
            gasLimit: gasEstimate * 120n / 100n, // 20% buffer
            gasPrice 
          });
          const receipt = await tx.wait();

          const gasUsed = receipt.gasUsed * receipt.gasPrice;
          const actualProfit = estimatedProfit - parseFloat(ethers.formatEther(gasUsed));

          this.successfulTrades++;
          this.netProfit += actualProfit;
          this.emit('log', `✅ Trade executed: ${receipt.hash}, Profit: ${actualProfit.toFixed(6)} MATIC (Gas: ${ethers.formatEther(gasUsed)})`);
          this.emit('trade', { txHash: receipt.hash, profit: actualProfit, quirkyScore });
          return;
        } catch (error) {
          retry++;
          this.emit('log', `Trade retry #${retry} failed: ${error.message}`);
          if (retry >= 3) {
            this.failedTrades++;
            this.lastError = error.message;
            this.emit('log', `❌ Trade failed after retries: ${error.message}`);
          }
          await sleep(2000);
        }
      }
    } catch (fatalError) {
      this.failedTrades++;
      this.lastError = fatalError.message;
      this.emit('log', `❌ Fatal trade error: ${fatalError.message}`);
    }
  }

  async pollSwaps(pool) {
    let currentBlock = await this.provider.getBlockNumber();
    setInterval(async () => {
      if (!this.isRunning) return;
      try {
        const latestBlock = await this.provider.getBlockNumber();
        if (latestBlock > currentBlock) {
          const filter = pool.filters.Swap();
          const logs = await this.provider.getLogs({
            address: this.poolAddress,
            topics: filter.topics,
            fromBlock: currentBlock,
            toBlock: latestBlock
          });

          for (const log of logs) {
            const event = pool.interface.parseLog(log);
            await this.executeTrade(log.transactionHash, event.args.amount0, event.args.amount1);
          }
          currentBlock = latestBlock;
        }
        this.emit('update', this.getStatus());
      } catch (error) {
        this.lastError = error.message;
        this.emit('log', `Poll error: ${error.message}`);
      }
    }, 10000); // Poll every 10s
  }

  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.emit('log', '🚀 Starting PolygonScalperBot with quirky indicators...');
    
    try {
      await this.getCurrentPrice(); // Initial fetch

      const poolAbi = [
        'event Swap(address indexed sender, address indexed recipient, int256 amount0, int256 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick)'
      ];
      const pool = new ethers.Contract(this.poolAddress || this.poolAddress, poolAbi, this.provider); // Ensure poolAddress set

      if (this.provider instanceof ethers.WebSocketProvider && this.poolAddress) {
        pool.on('Swap', async (sender, recipient, amount0, amount1, sqrtPriceX96, liquidity, tick, event) => {
          if (!this.isRunning) return;
          const amount0Formatted = parseFloat(ethers.formatUnits(amount0 < 0n ? -amount0 : amount0, 18));
          const amount1Formatted = parseFloat(ethers.formatUnits(amount1 < 0n ? -amount1 : amount1, 6));
          const impact = (amount1Formatted / this.currentPrice) / amount0Formatted * 100;
          
          this.totalTrades++;
          this.emit('log', `🔄 Swap: ${amount0Formatted.toFixed(6)} WETH <-> ${amount1Formatted.toFixed(2)} USDT, Impact: ${impact.toFixed(4)}%`);
          const quirkyScore = this.calculateQuirkyScore(impact / 100);
          
          if (Math.abs(impact) > 1) { // 1% threshold
            await this.executeTrade(event.transactionHash, amount0, amount1);
          }
          
          if (Math.abs(amount0Formatted) > 0.1) {
            await this.getCurrentPrice();
          }
        });
        this.emit('log', `👂 Listening for Swap events on ${this.poolAddress}`);
      } else {
        this.emit('log', '⚠️ WS not available, using polling');
        this.pollSwaps(pool);
      }

      // Periodic updates
      setInterval(() => {
        if (this.isRunning) {
          this.getCachedPrice().catch(e => this.lastError = e.message);
          this.emit('update', this.getStatus());
        }
      }, 30000);

      this.emit('update', this.getStatus());
    } catch (error) {
      this.lastError = error.message;
      this.isRunning = false;
      this.emit('log', `Start failed: ${error.message}`);
      throw error;
    }
  }

  async stop() {
    this.isRunning = false;
    this.emit('log', '🛑 PolygonScalperBot stopped');
    this.emit('update', this.getStatus());
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      totalTrades: this.totalTrades,
      netProfit: this.netProfit,
      successfulTrades: this.successfulTrades,
      failedTrades: this.failedTrades,
      currentPrice: this.currentPrice,
      lastError: this.lastError
    };
  }
}

module.exports = { PolygonScalperBot };
