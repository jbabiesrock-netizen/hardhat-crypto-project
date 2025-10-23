const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const StatsManager = require('../shared/stats-manager');
require('dotenv').config();

class JITLiquidityBot extends EventEmitter {
  constructor(config = {}) {
    super();
    this.stats = new StatsManager('jit');
    const rpcUrl = config.rpcUrl || process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com';
    const wsUrl = config.wsUrl || process.env.POLYGON_WS_URL;
    
    // Use WebSocket if available, otherwise HTTP (ethers v5)
    if (wsUrl && wsUrl !== 'wss://polygon-mainnet.g.alchemy.com/v2/YOUR_API_KEY') {
      this.provider = new ethers.providers.WebSocketProvider(wsUrl);
    } else {
      this.provider = new ethers.providers.JsonRpcProvider(rpcUrl);
      this.emit('log', '⚠️ No WebSocket URL configured - using HTTP polling (less efficient)');
    }
    this.wallet = config.privateKey
      ? new ethers.Wallet(config.privateKey, this.provider)
      : null;
    this.minSwapSize = config.minSwapSize || ethers.utils.parseEther('1'); // Min 1 WMATIC/WETH
    this.liquidityMultiplier = config.liquidityMultiplier || 2;
    this.tickRange = config.tickRange || 200;
    this.gasPriorityMultiplier = config.gasPriorityMultiplier || 2;
    this.isRunning = false;
    this.botStats = {
      swapsDetected: 0,
      liquidityProvided: 0,
      feesEarned: 0,
      gasSpent: 0,
      netProfit: 0,
      avgHoldTime: 0
    };
    this.targetPools = [
      // Top Polygon Uniswap V3 pools by volume
      {
        address: '0x45dDa9cb7c25131DF268515131f647d726f50608', // WETH-USDC 0.3%
        token0: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619', // WETH
        token1: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', // USDC
        fee: 3000,
        decimals0: 18,
        decimals1: 6
      },
      {
        address: '0xa374094527e1673a86de625aa59517c5de346d32', // WMATIC-USDC 0.05%
        token0: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', // WMATIC
        token1: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', // USDC
        fee: 500,
        decimals0: 18,
        decimals1: 6
      },
      {
        address: '0x0e44cEb592AcFC5D3F09D996302eB4C499ff8c10', // WMATIC-USDC 0.3%
        token0: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', // WMATIC
        token1: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', // USDC
        fee: 3000,
        decimals0: 18,
        decimals1: 6
      },
      {
        address: '0x86f1d8390222a3691c28938ec7404a1661e618e0', // WMATIC-WETH 0.3%
        token0: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', // WMATIC
        token1: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619', // WETH
        fee: 3000,
        decimals0: 18,
        decimals1: 18
      },
      {
        address: '0x50eaedb835021e4a108b7290636d62e9765cc6d7', // WBTC-WETH 0.3%
        token0: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6', // WBTC
        token1: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619', // WETH
        fee: 3000,
        decimals0: 8,
        decimals1: 18
      },
      {
        address: '0x9b08288c3be4f62bbf8d1c20ac9c5e6f9467d8b7', // WMATIC-USDT 0.3%
        token0: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', // WMATIC
        token1: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', // USDT
        fee: 3000,
        decimals0: 18,
        decimals1: 6
      }
    ];
    this.activePositions = new Map();
    this.emit('log', '✅ JIT Liquidity Bot initialized (Ethical MEV)');
    this.emit('log', `📊 Monitoring ${this.targetPools.length} pools:`);
    this.targetPools.forEach((pool, i) => {
      const token0Short = pool.token0.substring(0, 10);
      const token1Short = pool.token1.substring(0, 10);
      this.emit('log', `   ${i+1}. ${pool.address.substring(0, 10)}... (${token0Short}.../${token1Short}... ${pool.fee/10000}%)`);
    });
  }

  async monitorPendingSwaps() {
    this.emit('log', '👀 Monitoring for large pending swaps...');
    const routerAddress = '0xE592427A0AEce92De3Edee1F18E0157C05861564'; // Uniswap V3 Router
    const routerAbi = [
      'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)',
      'function exactInput((bytes path, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum)) external payable returns (uint256 amountOut)'
    ];
    const router = new ethers.Contract(routerAddress, routerAbi, this.provider);

    this.provider.on('pending', async (txHash) => {
      if (!this.isRunning) return;
      try {
        const tx = await this.provider.getTransaction(txHash);
        if (!tx || tx.to?.toLowerCase() !== routerAddress.toLowerCase()) return;

        const decoded = router.interface.parseTransaction({ data: tx.data, value: tx.value });
        if (decoded.name === 'exactInputSingle') {
          await this.handleSwapDetected(tx, decoded, txHash);
        } else if (decoded.name === 'exactInput') {
          await this.handleMultiHopSwap(tx, decoded, txHash);
        }
      } catch (error) {
        this.emit('log', `❌ Error processing tx ${txHash}: ${error.message}`);
      }
    });
  }

  async handleSwapDetected(tx, decoded, txHash) {
    const swapParams = decoded.args[0];
    const amountIn = swapParams.amountIn;
    if (amountIn.lt(this.minSwapSize)) return;

    this.botStats.swapsDetected++;
    const targetPool = this.targetPools.find(pool =>
      (pool.token0.toLowerCase() === swapParams.tokenIn.toLowerCase() &&
       pool.token1.toLowerCase() === swapParams.tokenOut.toLowerCase() &&
       pool.fee === swapParams.fee) ||
      (pool.token1.toLowerCase() === swapParams.tokenIn.toLowerCase() &&
       pool.token0.toLowerCase() === swapParams.tokenOut.toLowerCase() &&
       pool.fee === swapParams.fee)
    );

    if (!targetPool) {
      // Log swap details for debugging
      const tokenInShort = swapParams.tokenIn.substring(0, 10);
      const tokenOutShort = swapParams.tokenOut.substring(0, 10);
      this.emit('log', `⚠️ No matching pool: ${tokenInShort}...→${tokenOutShort}... fee:${swapParams.fee} (${txHash.substring(0, 10)}...)`);
      return;
    }

    this.emit('log', `🎯 Large swap detected: ${ethers.utils.formatUnits(amountIn, targetPool.decimals0)} ${targetPool.token0} in pool ${targetPool.address}`);
    await this.executeJIT(targetPool, amountIn, swapParams, txHash);
  }

  async handleMultiHopSwap(tx, decoded, txHash) {
    this.emit('log', `🔀 Multi-hop swap detected: ${txHash} (skipping)`);
  }

  async executeJIT(pool, swapAmount, swapParams, victimTxHash) {
    try {
      const startTime = Date.now();
      this.emit('log', `💧 Executing JIT for ${ethers.utils.formatUnits(swapAmount, pool.decimals0)} swap in pool ${pool.address}`);

      const poolContract = new ethers.Contract(
        pool.address,
        ['function slot0() external view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)'],
        this.provider
      );
      const slot0 = await poolContract.slot0();
      const currentTick = slot0[1];

      const tickLower = Math.floor(currentTick / 10) * 10 - this.tickRange;
      const tickUpper = Math.floor(currentTick / 10) * 10 + this.tickRange;

      // Adjust amount based on token decimals
      const amountInFormatted = parseFloat(ethers.utils.formatUnits(swapAmount, pool.decimals0));
      const liquidityAmount = ethers.utils.parseUnits(
        (amountInFormatted * this.liquidityMultiplier).toString(),
        pool.decimals0
      );

      const positionId = await this.addLiquidity(pool, tickLower, tickUpper, liquidityAmount);
      if (!positionId) {
        this.emit('log', `❌ Failed to add liquidity for pool ${pool.address}`);
        return;
      }

      this.botStats.liquidityProvided++;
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
      this.botStats.avgHoldTime = (this.botStats.avgHoldTime * (this.botStats.liquidityProvided - 1) + holdTime) / this.botStats.liquidityProvided;
      this.emit('log', `🎉 JIT cycle complete! Hold time: ${holdTime}ms`);
    } catch (error) {
      this.emit('log', `❌ JIT execution failed for pool ${pool.address}: ${error.message}`);
    }
  }

  async addLiquidity(pool, tickLower, tickUpper, amount) {
    try {
      const nftManagerAddress = '0xC36442b4a4522E871399CD717aBDD847Ab11FE88';
      const nftManagerAbi = [
        'function mint((address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint256 amount0Desired, uint256 amount1Desired, uint256 amount0Min, uint256 amount1Min, address recipient, uint256 deadline)) external payable returns (uint256 tokenId, uint128 liquidity, uint256 amount0, uint256 amount1)',
        'function positions(uint256 tokenId) external view returns (uint96 nonce, address operator, address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128, uint128 tokensOwed0, uint128 tokensOwed1)'
      ];
      const nftManager = new ethers.Contract(nftManagerAddress, nftManagerAbi, this.wallet);

      // Determine token order (token0 must be lower address)
      const token0IsLower = pool.token0.toLowerCase() < pool.token1.toLowerCase();
      const token0 = token0IsLower ? pool.token0 : pool.token1;
      const token1 = token0IsLower ? pool.token1 : pool.token0;
      const amount0Desired = token0IsLower ? amount : 0;
      const amount1Desired = token0IsLower ? 0 : amount;

      await this.approveTokens(token0, token1, nftManagerAddress, amount);

      const mintParams = {
        token0,
        token1,
        fee: pool.fee,
        tickLower: token0IsLower ? tickLower : -tickUpper,
        tickUpper: token0IsLower ? tickUpper : -tickLower,
        amount0Desired,
        amount1Desired,
        amount0Min: 0,
        amount1Min: 0,
        recipient: this.wallet.address,
        deadline: Math.floor(Date.now() / 1000) + 300
      };

      const feeData = await this.provider.getFeeData();
      const tx = await nftManager.mint(mintParams, {
        gasLimit: ethers.BigNumber.from('500000'),
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas.mul(this.gasPriorityMultiplier),
        maxFeePerGas: feeData.maxFeePerGas ? feeData.maxFeePerGas.mul(this.gasPriorityMultiplier) : undefined
      });

      this.emit('log', `📤 Adding liquidity tx: ${tx.hash}`);
      const receipt = await tx.wait();

      const mintEvent = receipt.logs.find(log => {
        try {
          return nftManager.interface.parseLog(log).name === 'IncreaseLiquidity';
        } catch {
          return false;
        }
      });

      if (!mintEvent) {
        throw new Error('Could not find mint event');
      }

      const tokenId = nftManager.interface.parseLog(mintEvent).args.tokenId;
      this.activePositions.set(tokenId.toString(), {
        pool: pool.address,
        addedAt: Date.now(),
        amount0: amount0Desired,
        amount1: amount1Desired
      });

      const gasCost = receipt.gasUsed.mul(receipt.effectiveGasPrice || receipt.gasPrice);
      this.botStats.gasSpent += parseFloat(ethers.utils.formatEther(gasCost));

      return tokenId.toString();
    } catch (error) {
      this.emit('log', `❌ Add liquidity failed for pool ${pool.address}: ${error.message}`);
      return null;
    }
  }

  async removeLiquidity(positionId, pool) {
    try {
      this.emit('log', `🔄 Removing liquidity for position ${positionId} in pool ${pool.address}`);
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

      if (liquidity.eq(0)) {
        this.emit('log', `⚠️ Position ${positionId} has no liquidity`);
        this.activePositions.delete(positionId);
        return;
      }

      const decreaseParams = {
        tokenId: positionId,
        liquidity,
        amount0Min: 0,
        amount1Min: 0,
        deadline: Math.floor(Date.now() / 1000) + 300
      };

      const decreaseTx = await nftManager.decreaseLiquidity(decreaseParams, { gasLimit: ethers.BigNumber.from('300000') });
      await decreaseTx.wait();
      this.emit('log', `✅ Liquidity decreased: ${decreaseTx.hash}`);

      const collectParams = {
        tokenId: positionId,
        recipient: this.wallet.address,
        amount0Max: ethers.constants.MaxUint128,
        amount1Max: ethers.constants.MaxUint128
      };

      const collectTx = await nftManager.collect(collectParams, { gasLimit: ethers.BigNumber.from('300000') });
      const collectReceipt = await collectTx.wait();

      const collectEvent = collectReceipt.logs.find(log => {
        try {
          return nftManager.interface.parseLog(log).name === 'Collect';
        } catch {
          return false;
        }
      });

      if (collectEvent) {
        const parsedEvent = nftManager.interface.parseLog(collectEvent);
        const fees0 = parsedEvent.args.amount0;
        const fees1 = parsedEvent.args.amount1;
        const totalFees = parseFloat(ethers.utils.formatUnits(fees0, pool.decimals0)) + parseFloat(ethers.utils.formatUnits(fees1, pool.decimals1));
        this.botStats.feesEarned += totalFees;
        this.emit('log', `💰 Fees collected: ${totalFees.toFixed(6)} tokens`);
      }

      const burnTx = await nftManager.burn(positionId, { gasLimit: ethers.BigNumber.from('200000') });
      await burnTx.wait();

      this.activePositions.delete(positionId);
      this.botStats.netProfit = this.botStats.feesEarned - this.botStats.gasSpent;
      this.emit('log', `🔥 Position ${positionId} burned and removed`);
    } catch (error) {
      this.emit('log', `❌ Remove liquidity failed for position ${positionId}: ${error.message}`);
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
      const amountNeeded = ethers.BigNumber.from(amount);

      if (allowance.lt(amountNeeded)) {
        this.emit('log', `🔓 Approving ${tokenAddress} for ${ethers.utils.formatUnits(amountNeeded, 18)}...`);
        const approveTx = await token.approve(spender, amountNeeded, { gasLimit: ethers.BigNumber.from('100000') });
        await approveTx.wait();
        this.emit('log', `✅ Token ${tokenAddress} approved`);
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
    this.stats.setStatus('running');
    this.stats.addLog('🚀 JIT Liquidity Bot started');
    
    try {
      if (!this.wallet) {
        throw new Error('Wallet not configured');
      }
      const balance = await this.provider.getBalance(this.wallet.address);
      this.emit('log', `💰 Wallet balance: ${ethers.utils.formatEther(balance)} MATIC`);
      this.stats.addLog(`💰 Wallet balance: ${ethers.utils.formatEther(balance)} MATIC`);
      
      if (balance.lt(ethers.utils.parseEther('1'))) {
        this.emit('log', '⚠️ Warning: Low balance. Need at least 1 MATIC for gas + liquidity');
        this.stats.addLog('⚠️ Warning: Low balance');
      }
      
      // Log monitored pools
      this.emit('log', `📊 Monitoring ${this.targetPools.length} Uniswap V3 pools`);
      this.targetPools.forEach((pool, i) => {
        const token0Short = pool.token0.substring(2, 8);
        const token1Short = pool.token1.substring(2, 8);
        this.emit('log', `   ${i+1}. Pool ${pool.address.substring(2, 8)}... (0x${token0Short}.../0x${token1Short}... ${pool.fee/10000}%)`);
      });
      
      await this.monitorPendingSwaps();
      this.emit('log', '✅ Bot started successfully');
      this.stats.addLog('✅ Bot started successfully');
      this.emit('update', this.getStatus());
      
      // Update stats periodically
      this.statsInterval = setInterval(() => {
        this.stats.updateBotStats({
          status: 'running',
          swapsDetected: this.botStats.swapsDetected || 0,
          liquidityProvided: this.botStats.liquidityProvided || 0,
          feesEarned: this.botStats.feesEarned || 0,
          gasSpent: this.botStats.gasSpent || 0,
          netProfit: this.botStats.netProfit || 0,
          avgHoldTime: this.botStats.avgHoldTime || 0
        });
      }, 10000); // Update every 10 seconds
      
    } catch (error) {
      this.isRunning = false;
      this.stats.setStatus('stopped');
      this.stats.addLog(`❌ Failed to start: ${error.message}`);
      this.emit('log', `❌ Failed to start: ${error.message}`);
      throw error;
    }
  }

  async stop() {
    this.isRunning = false;
    this.provider.removeAllListeners('pending');
    
    if (this.statsInterval) {
      clearInterval(this.statsInterval);
    }
    
    if (this.activePositions.size > 0) {
      this.emit('log', `🧹 Cleaning up ${this.activePositions.size} active positions...`);
      this.stats.addLog(`🧹 Cleaning up ${this.activePositions.size} active positions`);
      for (const [positionId, positionData] of this.activePositions) {
        await this.removeLiquidity(positionId, { address: positionData.pool });
      }
    }
    
    this.emit('log', '🛑 JIT Liquidity Bot stopped');
    this.stats.setStatus('stopped');
    this.stats.addLog('🛑 JIT Liquidity Bot stopped');
    this.emit('update', this.getStatus());
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      swapsDetected: this.botStats.swapsDetected,
      liquidityProvided: this.botStats.liquidityProvided,
      feesEarned: this.botStats.feesEarned.toFixed(6) + ' tokens',
      gasSpent: this.botStats.gasSpent.toFixed(6) + ' MATIC',
      netProfit: this.botStats.netProfit.toFixed(6) + ' tokens',
      activePositions: this.activePositions.size,
      avgHoldTime: this.botStats.avgHoldTime.toFixed(0) + 'ms',
      successRate: this.botStats.swapsDetected > 0
        ? ((this.botStats.liquidityProvided / this.botStats.swapsDetected) * 100).toFixed(2) + '%'
        : '0%'
    };
  }
}

module.exports = { JITLiquidityBot };

if (require.main === module) {
  const bot = new JITLiquidityBot({
    rpcUrl: process.env.POLYGON_RPC_URL,
    wsUrl: process.env.POLYGON_WS_URL,
    privateKey: process.env.PRIVATE_KEY,
    minSwapSize: ethers.utils.parseEther('1'),
    liquidityMultiplier: 2,
    tickRange: 200,
    gasPriorityMultiplier: 2
  });
  bot.on('log', (msg) => console.log(`[JIT] ${msg}`));
  bot.start().catch(console.error);
  process.on('SIGINT', async () => {
    console.log('\n[JIT] Shutting down gracefully...');
    await bot.stop();
    process.exit(0);
  });
}
