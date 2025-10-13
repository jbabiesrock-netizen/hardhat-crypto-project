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
    this.poolAddress = null; // Will be set dynamically
  }
     async getCurrentPrice() {
    // Quoter V2 ABI - uses struct parameters
    const quoterAbi = [
      'function quoteExactInputSingle((address tokenIn, address tokenOut, uint256 amountIn, uint24 fee, uint160 sqrtPriceLimitX96)) external returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)'
    ];
    const quoter = new ethers.Contract(this.quoterAddress, quoterAbi, this.provider);
    const weth = process.env.WETH_ADDRESS || '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';
    const usdt = process.env.USDT_ADDRESS || '0xc2132D05D31c914a87C6611C10748AEb04B58e8F';

    try {
      // Use staticCall for view functions in Quoter V2
      const params = {
        tokenIn: weth,
        tokenOut: usdt,
        amountIn: ethers.parseUnits('1', 18),
        fee: 3000,
        sqrtPriceLimitX96: 0
      };
      
      const result = await quoter.quoteExactInputSingle.staticCall(params);
      this.currentPrice = parseFloat(ethers.formatUnits(result[0], 6)); // amountOut is first element
      this.emit('log', `Real price fetched: 1 WETH = ${this.currentPrice.toFixed(2)} USDT`);
      return this.currentPrice;
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `Price fetch error: ${error.shortMessage || error.message}`);
      
      // Fallback: Try to get price from pool directly
      try {
        await this.getPriceFromPool(weth, usdt);
      } catch (fallbackError) {
        this.emit('log', `Fallback price fetch also failed: ${fallbackError.message}`);
        throw error;
      }
    }
  }

  async getPriceFromPool(token0, token1) {
    // Fallback: Get price directly from Uniswap V3 Pool
    const factoryAbi = [
      'function getPool(address tokenA, address tokenB, uint24 fee) external view returns (address pool)'
    ];
    const poolAbi = [
      'function slot0() external view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)'
    ];
    
    const factoryAddress = '0x1F98431c8aD98523631AE4a59f267346ea31F984'; // Uniswap V3 Factory
    const factory = new ethers.Contract(factoryAddress, factoryAbi, this.provider);
    
    // Get pool address
    this.poolAddress = await factory.getPool(token0, token1, 3000);
    
    if (this.poolAddress === ethers.ZeroAddress) {
      throw new Error('Pool does not exist for this token pair');
    }
    
    const pool = new ethers.Contract(this.poolAddress, poolAbi, this.provider);
    const slot0 = await pool.slot0(); // <-- await important
    const sqrtPriceX96 = slot0[0]; // or slot0.sqrtPriceX96
    const price = (Number(sqrtPriceX96) ** 2) / (2 ** 192);
    
    // Adjust for decimals (WETH 18, USDT 6)
    this.currentPrice = price * (10 ** 12);
    this.emit('log', `Price from pool: 1 WETH = ${this.currentPrice.toFixed(2)} USDT`);
    return this.currentPrice;
  }


  async executeTrade(txHash, amount0, amount1) {
    try {
      const amount0Formatted = parseFloat(ethers.formatUnits(amount0 < 0n ? -amount0 : amount0, 18));
      const estimatedProfit = amount0Formatted * 0.001;

      const routerAbi = [
        'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)'
      ];
      const router = new ethers.Contract(this.routerAddress, routerAbi, this.wallet);

      const weth = process.env.WETH_ADDRESS || '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';
      const usdt = process.env.USDT_ADDRESS || '0xc2132D05D31c914a87C6611C10748AEb04B58e8F';
      const tradeAmount = ethers.parseEther('0.1');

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

      // Check approval and balance before trade
      const tokenContract = new ethers.Contract(weth, ['function allowance(address owner, address spender) view returns (uint256)', 'function approve(address spender, uint256 amount)'], this.wallet);
      const allowance = await tokenContract.allowance(this.wallet.address, this.routerAddress);
      if (BigInt(allowance) < BigInt(tradeAmount)) {
        const approveTx = await tokenContract.approve(this.routerAddress, ethers.MaxUint256);
        await approveTx.wait();
        this.emit('log', `Approval tx confirmed for router to spend WETH`);
      }

      // Dynamic gas handling and retry logic
      let retry = 0;
      let lastError = null;
      while (retry < 3) {
        try {
          const gasEstimate = await router.estimateGas.exactInputSingle(params);
          const gasLimit = Math.ceil(Number(gasEstimate) * (1 + 0.25 * (retry + 1))); // 25% buffer, increases each retry

          const feeData = await this.provider.getFeeData();
          const gasPrice = feeData.fast ?? feeData.maxFeePerGas ?? ethers.parseUnits('75', 'gwei');

          const tx = await router.exactInputSingle(params, { gasLimit, gasPrice });
          const receipt = await tx.wait();

          const gasUsed = receipt.gasUsed * receipt.gasPrice;
          const actualProfit = estimatedProfit - parseFloat(ethers.formatEther(gasUsed));

          this.successfulTrades++;
          this.netProfit += actualProfit;
          this.emit('log', `✅ Trade executed: ${receipt.hash}, profit: ${actualProfit.toFixed(6)} MATIC`);
          this.emit('trade', { txHash: receipt.hash, profit: actualProfit });
          return;
        } catch (error) {
          lastError = error;
          this.emit('log', `Trade retry #${retry + 1} failed: ${error.message || error.shortMessage}`);
          if (
            /UNPREDICTABLE_GAS_LIMIT|CALL_EXCEPTION|REPLACEMENT_UNDERPRICED|execution reverted/.test(error.message)
          ) {
            retry++;
            await sleep(3000); // wait before retry
            continue;
          } else {
            break; // Permanent error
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

async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.emit('log', 'Starting PolygonScalperBot with real event listening...');
      
      // Initial price fetch
      await this.getCurrentPrice();

      // Listen to the actual pool events instead of router
      const weth = process.env.WETH_ADDRESS || '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';
      const usdt = process.env.USDT_ADDRESS || '0xc2132D05D31c914a87C6611C10748AEb04B58e8F';
      
      // Get the pool address if not already set
      if (!this.poolAddress) {
        const factoryAbi = [
          'function getPool(address tokenA, address tokenB, uint24 fee) external view returns (address pool)'
        ];
        const factoryAddress = '0x1F98431c8aD98523631AE4a59f267346ea31F984';
        const factory = new ethers.Contract(factoryAddress, factoryAbi, this.provider);
        this.poolAddress = await factory.getPool(weth, usdt, 3000);
      }

      const poolAbi = [
        'event Swap(address indexed sender, address indexed recipient, int256 amount0, int256 amount1, uint160 sqrtPriceX96, uint128 liquidity, int24 tick)'
      ];
      const pool = new ethers.Contract(this.poolAddress, poolAbi, this.provider);

      if (this.provider instanceof ethers.WebSocketProvider) {
        pool.on('Swap', async (sender, recipient, amount0, amount1, sqrtPriceX96, liquidity, tick, event) => {
          if (!this.isRunning) return;
          
          const amount0Formatted = parseFloat(ethers.formatUnits(amount0 < 0n ? -amount0 : amount0, 18));
          const amount1Formatted = parseFloat(ethers.formatUnits(amount1 < 0n ? -amount1 : amount1, 6));
          const priceImpact = (amount1Formatted / this.currentPrice) / amount0Formatted;
          
          this.totalTrades++;
          this.emit('log', `Real Swap detected: ${amount0Formatted.toFixed(6)} WETH <-> ${amount1Formatted.toFixed(2)} USDT, Impact: ${(priceImpact * 100).toFixed(4)}%`);

          // Real trade logic: If impact > threshold, execute mirror trade
          if (Math.abs(priceImpact) > 0.01) { // 1% threshold
            await this.executeTrade(event.log.transactionHash, amount0, amount1);
          }
          
          // Update price after large swaps
          if (Math.abs(amount0Formatted) > 1) {
            await this.getCurrentPrice().catch(e => this.lastError = e.message);
          }
          
          this.emit('update', this.getStatus());
        });
        this.emit('log', `Listening for real Swap events on pool ${this.poolAddress}`);
      } else {
        this.emit('log', 'Using polling for Swap events');
        this.pollSwaps(pool);
      }

      // Periodic real price updates
      setInterval(() => this.isRunning && this.getCurrentPrice().catch(e => this.lastError = e.message), 30000);
      this.emit('update', this.getStatus());
    } catch (error) {
      this.lastError = error.message;
      this.isRunning = false;
      this.emit('log', `Start failed: ${error.shortMessage || error.message}`);
      this.emit('update', this.getStatus());
      throw error;
    }
  }

        const filter = pool.filters.Swap();

        // ✅ Explicitly pass the required properties
        const logs = await this.provider.getLogs({
          address: pool.address, // The contract address for the logs
          topics: filter.topics, // The event signature and indexed parameters
          fromBlock: currentBlock - 1,
          toBlock: currentBlock
        });

        for (const log of logs) {
          const event = pool.interface.parseLog(log);
          const amount0Formatted = parseFloat(ethers.formatUnits(event.args.amount0 < 0n ? -event.args.amount0 : event.args.amount0, 18));
          const amount1Formatted = parseFloat(ethers.formatUnits(event.args.amount1 < 0n ? -event.args.amount1 : event.args.amount1, 6));
          const priceImpact = (amount1Formatted / this.currentPrice) / amount0Formatted;
          
          this.totalTrades++;
          this.emit('log', `Polled Swap: ${amount0Formatted.toFixed(6)} WETH <-> ${amount1Formatted.toFixed(2)} USDT, Impact: ${(priceImpact * 100).toFixed(4)}%`);
          
          if (Math.abs(priceImpact) > 0.01) {
            await this.executeTrade(log.transactionHash, event.args.amount0, event.args.amount1);
          }
        }
        this.emit('update', this.getStatus());
      } catch (error) {
        this.lastError = error.message;
        this.emit('log', `Poll error: ${error.message}`);
      }
    }, 10000);
  }

  async executeTrade(txHash, amount0, amount1) {
    try {
      const amount0Formatted = parseFloat(ethers.formatUnits(amount0 < 0n ? -amount0 : amount0, 18));
      const estimatedProfit = amount0Formatted * 0.001; // 0.1% profit estimate
      
      // Real trade execution
      const routerAbi = [
        'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)'
      ];
      const router = new ethers.Contract(this.routerAddress, routerAbi, this.wallet);
      
      const weth = process.env.WETH_ADDRESS || '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';
      const usdt = process.env.USDT_ADDRESS || '0xc2132D05D31c914a87C6611C10748AEb04B58e8F';
      const tradeAmount = ethers.parseEther('0.1'); // Trade 0.1 WETH
      
      const params = {
        tokenIn: weth,
        tokenOut: usdt,
        fee: 3000,
        recipient: this.wallet.address,
        deadline: Math.floor(Date.now() / 1000) + 300, // 5 min deadline
        amountIn: tradeAmount,
        amountOutMinimum: 0, // Set proper slippage in production
        sqrtPriceLimitX96: 0
      };
      
      const tx = await router.exactInputSingle(params, { gasLimit: 300000 });
      const receipt = await tx.wait();
      
      const gasUsed = receipt.gasUsed * receipt.gasPrice;
      const actualProfit = estimatedProfit - parseFloat(ethers.formatEther(gasUsed));
      
      this.successfulTrades++;
      this.netProfit += actualProfit;
      this.emit('log', `✅ Trade executed: ${receipt.hash}, profit: ${actualProfit.toFixed(6)} MATIC`);
      this.emit('trade', { txHash: receipt.hash, profit: actualProfit });
    } catch (error) {
      this.failedTrades++;
      this.lastError = error.message;
      this.emit('log', `❌ Trade failed: ${error.shortMessage || error.message}`);
    }
  }

  async stop() {
    this.isRunning = false;
    this.emit('log', 'PolygonScalperBot stopped');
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
      lastError: this.lastError || null
    };
  }
}



module.exports = { PolygonScalperBot };
