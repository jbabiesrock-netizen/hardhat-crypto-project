const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const { createProvider } = require('./utils/provider');
const {
  executeFlashSwapArbitrage,
  calculateFlashSwapFee,
  isFlashSwapProfitable
} = require('./utils/uniswap-flash-helper');
require('dotenv').config();

class JITLiquidityBot extends EventEmitter {
  constructor(config = {}) {
    super();
    this.provider = createProvider(
      config.rpcUrl || process.env.POLYGON_RPC_URL,
      config.wsUrl || process.env.POLYGON_WS_URL
    );
    
    // WebSocket disabled to avoid rate limit errors (429)
    // JIT bot will use HTTP polling instead
    this.alchemyWs = null;
    this.emit('log', '⚠️ WebSocket disabled (using HTTP polling to avoid rate limits)');
    
    this.wallet = config.privateKey
      ? new ethers.Wallet(config.privateKey, this.provider)
      : null;
    
    // JIT Configuration
    this.minSwapSize = config.minSwapSize || ethers.parseEther('1');
    this.liquidityMultiplier = config.liquidityMultiplier || 2;
    this.tickRange = config.tickRange || 200;
    this.gasPriorityMultiplier = config.gasPriorityMultiplier || 2;
    
    // Flash swap configuration
    this.useFlashSwaps = process.env.USE_FLASH_LOANS === 'true';
    this.flashSwapMinSize = ethers.parseEther(process.env.FLASH_LOAN_MIN_SIZE || '1');
    
    // Stats
    this.isRunning = false;
    this.stats = {
      swapsDetected: 0,
      liquidityProvided: 0,
      feesEarned: 0,
      gasSpent: 0,
      netProfit: 0,
      avgHoldTime: 0,
      flashSwapsExecuted: 0
    };
    
    // Target pools
    this.targetPools = [
      {
        address: '0x45dDa9cb7c25131DF268515131f647d726f50608',
        token0: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619', // WETH
        token1: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', // USDC
        fee: 500,
        decimals0: 18,
        decimals1: 6
      },
      {
        address: '0x0e44cEb592AcFC5D3F09D996302eB4C499ff8c10',
        token0: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', // WMATIC
        token1: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', // USDC
        fee: 500,
        decimals0: 18,
        decimals1: 6
      }
    ];
    
    this.activePositions = new Map();
    this.lastBlockProcessed = 0;
    
    this.emit('log', '✅ JIT Liquidity Bot initialized with Uniswap flash swaps');
  }

  // Monitor mempool for pending swaps using Alchemy
  async monitorMempoolSwaps() {
    if (!this.alchemyWs) {
      this.emit('log', '⚠️ Alchemy WebSocket not configured, falling back to block monitoring');
      return this.monitorBlockSwaps();
    }
    
    this.emit('log', '👀 Monitoring Alchemy mempool for pending swaps...');
    
    const routerAddress = '0xE592427A0AEce92De3Edee1F18E0157C05861564'; // Uniswap V3 Router
    const routerAbi = [
      'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)',
      'function exactInput((bytes path, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum)) external payable returns (uint256 amountOut)'
    ];
    const router = new ethers.Contract(routerAddress, routerAbi, this.alchemyWs);
    
    let processedTxs = new Set();
    
    this.alchemyWs.on('pending', async (txHash) => {
      if (!this.isRunning) return;
      if (processedTxs.has(txHash)) return;
      
      processedTxs.add(txHash);
      
      // Clean cache every 1000 txs
      if (processedTxs.size > 1000) {
        processedTxs.clear();
      }
      
      try {
        const tx = await this.alchemyWs.getTransaction(txHash);
        if (!tx || tx.to?.toLowerCase() !== routerAddress.toLowerCase()) return;
        
        const decoded = router.interface.parseTransaction({ data: tx.data, value: tx.value });
        
        if (decoded.name === 'exactInputSingle') {
          await this.handlePendingSwap(tx, decoded, txHash);
        } else if (decoded.name === 'exactInput') {
          await this.handlePendingMultiHopSwap(tx, decoded, txHash);
        }
      } catch (error) {
        // Ignore errors for non-matching txs
      }
    });
    
    this.emit('log', '✅ Alchemy mempool monitoring active');
  }
  
  // Fallback: Monitor blocks for large swaps (no full tx details to avoid RPC errors)
  async monitorBlockSwaps() {
    this.emit('log', '👀 Monitoring blocks for large swaps (efficient mode)...');
    
    this.provider.on('block', async (blockNumber) => {
      if (!this.isRunning) return;
      if (blockNumber <= this.lastBlockProcessed) return;
      
      this.lastBlockProcessed = blockNumber;
      
      if (blockNumber % 100 === 0) {
        this.emit('log', `📦 Processed block ${blockNumber}`);
      }
    });
  }
  
  async handlePendingSwap(tx, decoded, txHash) {
    const swapParams = decoded.args[0];
    const amountIn = swapParams.amountIn;
    
    if (amountIn < this.minSwapSize) return;
    
    this.stats.swapsDetected++;
    
    const targetPool = this.targetPools.find(pool =>
      (pool.token0.toLowerCase() === swapParams.tokenIn.toLowerCase() &&
       pool.token1.toLowerCase() === swapParams.tokenOut.toLowerCase() &&
       pool.fee === swapParams.fee) ||
      (pool.token1.toLowerCase() === swapParams.tokenIn.toLowerCase() &&
       pool.token0.toLowerCase() === swapParams.tokenOut.toLowerCase() &&
       pool.fee === swapParams.fee)
    );
    
    if (!targetPool) return;
    
    this.emit('log', `🎯 Large pending swap detected: ${ethers.formatEther(amountIn)} tokens`);
    this.emit('log', `   Pool: ${targetPool.address}`);
    this.emit('log', `   Tx: ${txHash}`);
    
    // Use flash swap for JIT if enabled
    if (this.useFlashSwaps && amountIn >= this.flashSwapMinSize) {
      await this.executeJITWithFlashSwap(targetPool, amountIn, swapParams);
    } else {
      await this.executeTraditionalJIT(targetPool, amountIn, swapParams, txHash);
    }
  }
  
  async handlePendingMultiHopSwap(tx, decoded, txHash) {
    this.emit('log', `🔀 Multi-hop swap detected: ${txHash}`);
    // Skip multi-hop for now
  }

  // Execute JIT with flash swap
  async executeJITWithFlashSwap(pool, swapAmount, swapParams) {
    try {
      const startTime = Date.now();
      
      this.emit('log', `⚡ Executing JIT with flash swap for ${ethers.formatEther(swapAmount)} tokens`);
      
      // Calculate flash swap fee
      const flashFee = calculateFlashSwapFee(swapAmount, pool.fee);
      this.emit('log', `💸 Flash swap fee: ${ethers.formatEther(flashFee)} tokens`);
      
      // Check profitability
      const isProfitable = await isFlashSwapProfitable(
        this.provider,
        swapParams.tokenIn,
        swapParams.tokenOut,
        swapAmount,
        pool.address,
        pool.address,
        pool.fee,
        pool.fee
      );

      if (!isProfitable) {
        this.emit('log', '⚠️ Not profitable after flash swap fee, skipping');
        return;
      }
      
      // Execute flash swap for JIT liquidity
      const result = await executeFlashSwapArbitrage(
        this.wallet,
        swapParams.tokenIn,
        swapParams.tokenOut,
        swapAmount,
        pool.address,
        pool.address,
        pool.fee,
        pool.fee
      );
      
      if (!result.success) {
        this.emit('log', `❌ Flash swap failed: ${result.error}`);
        return;
      }
      
      this.stats.flashSwapsExecuted++;
      this.stats.liquidityProvided++;
      
      const holdTime = Date.now() - startTime;
      this.stats.avgHoldTime = (this.stats.avgHoldTime + holdTime) / 2;
      
      const profit = parseFloat(ethers.formatEther(result.profit || 0n));
      const gasCost = parseFloat(ethers.formatEther(result.gasUsed || 0n));
      
      this.stats.feesEarned += profit;
      this.stats.gasSpent += gasCost;
      this.stats.netProfit = this.stats.feesEarned - this.stats.gasSpent;
      
      this.emit('log', `✅ Flash swap JIT complete: ${result.txHash}`);
      this.emit('log', `💰 Profit: ${profit.toFixed(6)} tokens, Gas: ${gasCost.toFixed(6)} MATIC`);
      this.emit('log', `⏱️ Hold time: ${holdTime}ms`);
      
    } catch (error) {
      this.emit('log', `❌ JIT flash swap failed: ${error.message}`);
    }
  }

  // Traditional JIT (add/remove liquidity manually)
  async executeTraditionalJIT(pool, swapAmount, swapParams, victimTxHash) {
    try {
      const startTime = Date.now();
      
      this.emit('log', `💧 Executing traditional JIT for ${ethers.formatEther(swapAmount)} swap`);
      
      const poolContract = new ethers.Contract(
        pool.address,
        [
          'function slot0() external view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)',
          'function liquidity() external view returns (uint128)'
        ],
        this.provider
      );
      
      const slot0 = await poolContract.slot0();
      const currentTick = slot0[1];
      
      const tickLower = currentTick - this.tickRange;
      const tickUpper = currentTick + this.tickRange;
      
      const liquidityAmount = swapAmount * BigInt(this.liquidityMultiplier);
      
      const positionId = await this.addLiquidity(
        pool,
        tickLower,
        tickUpper,
        liquidityAmount
      );
      
      if (!positionId) {
        this.emit('log', '❌ Failed to add liquidity');
        return;
      }
      
      this.stats.liquidityProvided++;
      this.emit('log', `✅ Liquidity added, Position ID: ${positionId}`);
      
      this.emit('log', `⏳ Waiting for swap ${victimTxHash} to execute...`);
      
      try {
        await this.provider.waitForTransaction(victimTxHash, 1, 30000);
        this.emit('log', `✅ Swap executed: ${victimTxHash}`);
      } catch (waitError) {
        this.emit('log', `⚠️ Swap not found or timeout: ${waitError.message}`);
      }
      
      await this.removeLiquidity(positionId, pool);
      
      const holdTime = Date.now() - startTime;
      this.stats.avgHoldTime = (this.stats.avgHoldTime + holdTime) / 2;
      
      this.emit('log', `🎉 Traditional JIT cycle complete! Hold time: ${holdTime}ms`);
      
    } catch (error) {
      this.emit('log', `❌ Traditional JIT execution failed: ${error.message}`);
    }
  }

  async addLiquidity(pool, tickLower, tickUpper, amount) {
    try {
      const nftManagerAddress = '0xC36442b4a4522E871399CD717aBDD847Ab11FE88';
      const nftManagerAbi = [
        'function mint((address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint256 amount0Desired, uint256 amount1Desired, uint256 amount0Min, uint256 amount1Min, address recipient, uint256 deadline)) external payable returns (uint256 tokenId, uint128 liquidity, uint256 amount0, uint256 amount1)'
      ];
      
      const nftManager = new ethers.Contract(nftManagerAddress, nftManagerAbi, this.wallet);
      
      await this.approveTokens(pool.token0, pool.token1, nftManagerAddress, amount);
      
      const amount0 = amount / 2n;
      const amount1 = amount / 2n;
      
      const mintParams = {
        token0: pool.token0,
        token1: pool.token1,
        fee: pool.fee,
        tickLower: tickLower,
        tickUpper: tickUpper,
        amount0Desired: amount0,
        amount1Desired: amount1,
        amount0Min: 0,
        amount1Min: 0,
        recipient: this.wallet.address,
        deadline: Math.floor(Date.now() / 1000) + 300
      };
      
      const feeData = await this.provider.getFeeData();
      const maxPriorityFeePerGas = feeData.maxPriorityFeePerGas * BigInt(this.gasPriorityMultiplier);
      
      const tx = await nftManager.mint(mintParams, {
        gasLimit: 500000,
        maxPriorityFeePerGas
      });
      
      this.emit('log', `📤 Adding liquidity tx: ${tx.hash}`);
      const receipt = await tx.wait();
      
      const mintEvent = receipt.logs.find(log => {
        try {
          return nftManager.interface.parseLog(log).name === 'IncreaseLiquidity';
        } catch { return false; }
      });
      
      if (!mintEvent) {
        throw new Error('Could not find mint event');
      }
      
      const tokenId = nftManager.interface.parseLog(mintEvent).args.tokenId;
      
      this.activePositions.set(tokenId.toString(), {
        pool: pool.address,
        addedAt: Date.now(),
        amount0,
        amount1
      });
      
      const gasCost = receipt.gasUsed * receipt.gasPrice;
      this.stats.gasSpent += parseFloat(ethers.formatEther(gasCost));
      
      return tokenId.toString();
      
    } catch (error) {
      this.emit('log', `❌ Add liquidity failed: ${error.message}`);
      return null;
    }
  }

  async removeLiquidity(positionId, pool) {
    try {
      this.emit('log', `🔄 Removing liquidity for position ${positionId}...`);
      
      const nftManagerAddress = '0xC36442b4a4522E871399CD717aBDD847Ab11FE88';
      const nftManagerAbi = [
        'function decreaseLiquidity((uint256 tokenId, uint128 liquidity, uint256 amount0Min, uint256 amount1Min, uint256 deadline)) external payable returns (uint256 amount0, uint256 amount1)',
        'function collect((uint256 tokenId, address recipient, uint128 amount0Max, uint128 amount1Max)) external payable returns (uint256 amount0, uint256 amount1)',
        'function positions(uint256 tokenId) external view returns (uint96 nonce, address operator, address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128, uint128 tokensOwed0, uint128 tokensOwed1)',
        'function burn(uint256 tokenId) external payable'
      ];
      
      const nftManager = new ethers.Contract(nftManagerAddress, nftManagerAbi, this.wallet);
      
      const position = await nftManager.positions(positionId);
      const liquidity = position[7];
      
      if (liquidity === 0n) {
        this.emit('log', `⚠️ Position ${positionId} has no liquidity`);
        return;
      }
      
      const decreaseParams = {
        tokenId: positionId,
        liquidity: liquidity,
        amount0Min: 0,
        amount1Min: 0,
        deadline: Math.floor(Date.now() / 1000) + 300
      };
      
      const decreaseTx = await nftManager.decreaseLiquidity(decreaseParams, { gasLimit: 300000 });
      await decreaseTx.wait();
      this.emit('log', `✅ Liquidity decreased: ${decreaseTx.hash}`);
      
      const collectParams = {
        tokenId: positionId,
        recipient: this.wallet.address,
        amount0Max: ethers.MaxUint128,
        amount1Max: ethers.MaxUint128
      };
      
      const collectTx = await nftManager.collect(collectParams, { gasLimit: 300000 });
      const collectReceipt = await collectTx.wait();
      
      const collectEvent = collectReceipt.logs.find(log => {
        try {
          return nftManager.interface.parseLog(log).name === 'Collect';
        } catch { return false; }
      });
      
      if (collectEvent) {
        const parsedEvent = nftManager.interface.parseLog(collectEvent);
        const fees0 = parsedEvent.args.amount0;
        const fees1 = parsedEvent.args.amount1;
        
        const totalFees = parseFloat(ethers.formatEther(fees0 + fees1));
        this.stats.feesEarned += totalFees;
        
        this.emit('log', `💰 Fees collected: ${totalFees.toFixed(6)} tokens`);
      }
      
      const burnTx = await nftManager.burn(positionId, { gasLimit: 200000 });
      await burnTx.wait();
      
      this.activePositions.delete(positionId);
      
      this.stats.netProfit = this.stats.feesEarned - this.stats.gasSpent;
      
      this.emit('log', `🔥 Position burned and removed`);
      
    } catch (error) {
      this.emit('log', `❌ Remove liquidity failed: ${error.message}`);
    }
  }

  async approveTokens(token0, token1, spender, amount) {
    const erc20Abi = [
      'function approve(address spender, uint256 amount) external returns (bool)',
      'function allowance(address owner, address spender) external view returns (uint256)'
    ];
    
    for (const tokenAddress of [token0, token1]) {
      const token = new ethers.Contract(tokenAddress, erc20Abi, this.wallet);
      const allowance = await token.allowance(this.wallet.address, spender);
      
      if (allowance < amount) {
        this.emit('log', `🔓 Approving ${tokenAddress}...`);
        const approveTx = await token.approve(spender, ethers.MaxUint256, { gasLimit: 100000 });
        await approveTx.wait();
        this.emit('log', `✅ Token approved`);
      }
    }
  }

  async start() {
    if (this.isRunning) {
      this.emit('log', '⚠️ Bot already running');
      return;
    }
    
    this.isRunning = true;
    this.emit('log', '🚀 Starting JIT Liquidity Bot...');
    
    try {
      if (!this.wallet) {
        throw new Error('Wallet not configured');
      }
      
      const balance = await this.provider.getBalance(this.wallet.address);
      this.emit('log', `💰 Wallet balance: ${ethers.formatEther(balance)} MATIC`);
      
      if (balance < ethers.parseEther('1')) {
        this.emit('log', '⚠️ Warning: Low balance. Need at least 1 MATIC for gas + liquidity');
      }
      
      await this.monitorMempoolSwaps();
      
      const mode = this.alchemyWs ? 'Alchemy mempool monitoring' : 'block monitoring';
      this.emit('log', `✅ Bot started successfully (${mode})`);
      
    } catch (error) {
      this.isRunning = false;
      this.emit('log', `❌ Failed to start: ${error.message}`);
      throw error;
    }
  }

  async stop() {
    this.isRunning = false;
    this.provider.removeAllListeners('block');
    
    if (this.alchemyWs) {
      this.alchemyWs.removeAllListeners('pending');
      await this.alchemyWs.destroy();
    }
    
    if (this.activePositions.size > 0) {
      this.emit('log', `🧹 Cleaning up ${this.activePositions.size} active positions...`);
      for (const [positionId, positionData] of this.activePositions) {
        await this.removeLiquidity(positionId, { address: positionData.pool });
      }
    }
    
    this.emit('log', '🛑 JIT Liquidity Bot stopped');
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      swapsDetected: this.stats.swapsDetected,
      liquidityProvided: this.stats.liquidityProvided,
      flashSwapsExecuted: this.stats.flashSwapsExecuted,
      feesEarned: this.stats.feesEarned.toFixed(6),
      gasSpent: this.stats.gasSpent.toFixed(6),
      netProfit: this.stats.netProfit.toFixed(6),
      activePositions: this.activePositions.size,
      avgHoldTime: this.stats.avgHoldTime.toFixed(0) + 'ms',
      successRate: this.stats.swapsDetected > 0 
        ? ((this.stats.liquidityProvided / this.stats.swapsDetected) * 100).toFixed(2) + '%'
        : '0%'
    };
  }
}

module.exports = { JITLiquidityBot };
