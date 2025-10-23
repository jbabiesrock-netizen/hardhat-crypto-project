const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const StatsManager = require('../shared/stats-manager');
require('dotenv').config();

class YieldFarmingBot extends EventEmitter {
  constructor(config = {}) {
    super();
    this.provider = config.wsUrl
      ? new ethers.providers.WebSocketProvider(config.wsUrl)
      : new ethers.providers.JsonRpcProvider(config.rpcUrl || process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com');
    this.wallet = process.env.PRIVATE_KEY
      ? new ethers.Wallet(process.env.PRIVATE_KEY, this.provider)
      : null;
    this.minAPY = config.minAPY || parseFloat(process.env.MIN_APY || '1');
    this.isRunning = false;
    this.lastError = null;
    this.activePositions = 0;
    this.totalDeposited = 0;
    this.totalEarned = 0;
    this.roi = 0;
    this.rebalances = 0;
    this.positions = [];
    this.scanInterval = null;
    
    // Stats manager for dashboard communication
    this.stats = new StatsManager('yield');
    
    // Polygon token addresses
    this.tokens = {
      USDC: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', // USDC.e (bridged USDC)
      WMATIC: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
      WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619'
    };
    
    // Valid Polygon pools (Uniswap V3 on Polygon)
    this.pools = [
      {
        address: '0x6e7a5FAFcec6BB1e78bAE2A1F0B612012BF14827', // USDC-WMATIC
        token: 'USDC-WMATIC LP',
        token0: this.tokens.WMATIC,
        token1: this.tokens.USDC,
        decimals0: 18,
        decimals1: 6,
        fee: 3000
      },
      {
        address: '0x45dDa9cb7c25131DF268515131f647d726f50608', // WETH-USDC
        token: 'WETH-USDC LP',
        token0: this.tokens.USDC,
        token1: this.tokens.WETH,
        decimals0: 6,
        decimals1: 18,
        fee: 3000
      }
    ];
    
    this.positionManagerAddress = '0xC36442b4a4522E871399CD717aBDD847Ab11FE88';
    this.emit('log', '🌾 YieldFarmingBot initialized');
  }

  async checkTokenBalance(tokenAddress, decimals) {
    try {
      const tokenAbi = [
        'function balanceOf(address owner) view returns (uint256)',
        'function symbol() view returns (string)'
      ];
      const tokenContract = new ethers.Contract(tokenAddress, tokenAbi, this.provider);
      const balance = await tokenContract.balanceOf(this.wallet.address);
      const symbol = await tokenContract.symbol();
      const balanceFormatted = ethers.utils.formatUnits(balance, decimals);
      this.emit('log', `💰 ${symbol} balance: ${balanceFormatted}`);
      return { balance, balanceFormatted, symbol };
    } catch (error) {
      this.emit('log', `❌ Failed to check token balance: ${error.message}`);
      return { balance: 0n, balanceFormatted: '0', symbol: 'UNKNOWN' };
    }
  }

  async scanForOpportunities() {
    if (!this.isRunning) return;
    this.emit('log', '🔍 Scanning for yield farming opportunities...');
    
    try {
      // Check MATIC balance for gas
      const maticBalance = await this.provider.getBalance(this.wallet.address);
      const maticFormatted = ethers.utils.formatEther(maticBalance);
      this.emit('log', `⛽ MATIC balance: ${maticFormatted}`);
                             
      if (parseFloat(maticFormatted) < 0.1) {
        this.emit('log', '⚠️ Low MATIC balance for gas fees. Need at least 0.1 MATIC.');
        return;
      }

      for (const pool of this.pools) {
        try {
          // Check if we have tokens to deposit
          const token0Info = await this.checkTokenBalance(pool.token0, pool.decimals0);
          const token1Info = await this.checkTokenBalance(pool.token1, pool.decimals1);
          
          // Need at least some tokens to deposit
          if (token0Info.balance.isZero() && token1Info.balance.isZero()) {
            this.emit('log', `⚠️ No ${pool.token} tokens to deposit. Skipping.`);
            continue;
          }

          // Simulate APY (in production, fetch from subgraph or price oracle)
          const currentAPY = pool.token === 'USDC-WMATIC LP' ? 20 : 15;

          if (currentAPY >= this.minAPY) {
            this.emit('log', `🎯 High-yield pool found: ${pool.token} (APY: ${currentAPY.toFixed(2)}%)`);
            
            // Only deposit if we have less than 3 positions and have balance
            if (this.positions.length < 3) {
              // Use 80% of available balance for better yields
              const amount0 = token0Info.balance.gt(0) 
                ? token0Info.balance.mul(80).div(100) 
                : ethers.BigNumber.from(0);
              const amount1 = token1Info.balance.gt(0) 
                ? token1Info.balance.mul(80).div(100) 
                : ethers.BigNumber.from(0);
              
              // Minimum amounts to avoid failed transactions (roughly $1 worth each)
              const minAmount0 = pool.decimals0 === 18 ? ethers.utils.parseEther('0.5') : ethers.utils.parseUnits('1', pool.decimals0);
              const minAmount1 = pool.decimals1 === 18 ? ethers.utils.parseEther('0.5') : ethers.utils.parseUnits('1', pool.decimals1);
              
              // Only deposit if BOTH amounts are above minimum thresholds
              if (amount0.gte(minAmount0) && amount1.gte(minAmount1)) {
                await this.depositToPool(pool, amount0, amount1, currentAPY);
              } else {
                const amount0Fmt = ethers.utils.formatUnits(amount0, pool.decimals0);
                const amount1Fmt = ethers.utils.formatUnits(amount1, pool.decimals1);
                this.emit('log', `⚠️ Skipping ${pool.token} - need at least $1 of each token`);
                this.emit('log', `   Have: ${amount0Fmt} token0, ${amount1Fmt} token1`);
              }
            }
          }
        } catch (poolError) {
          this.emit('log', `❌ Pool ${pool.address} scan failed: ${poolError.message}`);
        }
      }

      this.updateROI();
      this.emit('update', this.getStatus());
      
      // Update stats
      this.stats.updateBotStats({
        positions: this.activePositions,
        deposited: this.totalDeposited,
        earned: this.totalEarned,
        roi: this.roi,
        rebalances: this.rebalances,
        lastScan: new Date().toISOString()
      });
      
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Yield scan failed: ${error.message}`);
      this.stats.addLog(`❌ Scan failed: ${error.message}`, 'error');
    }
  }

  async depositToPool(pool, amount0, amount1, apy) {
    try {
      this.emit('log', `📤 Attempting deposit to ${pool.token}...`);
      
      // Check token balances first
      const tokenAbi = [
        'function balanceOf(address) view returns (uint256)',
        'function approve(address spender, uint256 amount) external returns (bool)',
        'function allowance(address owner, address spender) view returns (uint256)'
      ];
      
      if (amount0.gt(0)) {
        const token0Contract = new ethers.Contract(pool.token0, tokenAbi, this.wallet);
        const balance0 = await token0Contract.balanceOf(this.wallet.address);
        if (balance0.lt(amount0)) {
          this.emit('log', `⚠️ Insufficient token0 balance. Have: ${ethers.utils.formatUnits(balance0, pool.decimals0)}, Need: ${ethers.utils.formatUnits(amount0, pool.decimals0)}`);
          return;
        }
      }
      
      if (amount1.gt(0)) {
        const token1Contract = new ethers.Contract(pool.token1, tokenAbi, this.wallet);
        const balance1 = await token1Contract.balanceOf(this.wallet.address);
        if (balance1.lt(amount1)) {
          this.emit('log', `⚠️ Insufficient token1 balance. Have: ${ethers.utils.formatUnits(balance1, pool.decimals1)}, Need: ${ethers.utils.formatUnits(amount1, pool.decimals1)}`);
          return;
        }
      }
      
      const positionManagerAbi = [
        'function mint((address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint256 amount0Desired, uint256 amount1Desired, uint256 amount0Min, uint256 amount1Min, address recipient, uint256 deadline)) external payable returns (uint256 tokenId, uint128 liquidity, uint256 amount0, uint256 amount1)'
      ];
      
      const positionManager = new ethers.Contract(
        this.positionManagerAddress, 
        positionManagerAbi, 
        this.wallet
      );

      // Approve tokens first
      if (amount0.gt(0)) {
        const token0Contract = new ethers.Contract(pool.token0, tokenAbi, this.wallet);
        const allowance0 = await token0Contract.allowance(this.wallet.address, this.positionManagerAddress);
        
        if (allowance0.lt(amount0)) {
          this.emit('log', `🔓 Approving token0...`);
          const feeData = await this.provider.getFeeData();
          const minPriorityFee = ethers.utils.parseUnits('30', 'gwei'); // 30 gwei minimum
          const maxPriorityFee = feeData.maxPriorityFeePerGas.gt(minPriorityFee) ? feeData.maxPriorityFeePerGas : minPriorityFee;
          const approveTx0 = await token0Contract.approve(this.positionManagerAddress, amount0, { 
            gasLimit: 200000,
            maxFeePerGas: feeData.maxFeePerGas.add(maxPriorityFee),
            maxPriorityFeePerGas: maxPriorityFee
          });
          await approveTx0.wait();
          this.emit('log', `✅ Token0 approved`);
        }
      }
      
      if (amount1.gt(0)) {
        const token1Contract = new ethers.Contract(pool.token1, tokenAbi, this.wallet);
        const allowance1 = await token1Contract.allowance(this.wallet.address, this.positionManagerAddress);
        
        if (allowance1.lt(amount1)) {
          this.emit('log', `🔓 Approving token1...`);
          const feeData = await this.provider.getFeeData();
          const minPriorityFee = ethers.utils.parseUnits('30', 'gwei'); // 30 gwei minimum
          const maxPriorityFee = feeData.maxPriorityFeePerGas.gt(minPriorityFee) ? feeData.maxPriorityFeePerGas : minPriorityFee;
          const approveTx1 = await token1Contract.approve(this.positionManagerAddress, amount1, { 
            gasLimit: 200000,
            maxFeePerGas: feeData.maxFeePerGas.add(maxPriorityFee),
            maxPriorityFeePerGas: maxPriorityFee
          });
          await approveTx1.wait();
          this.emit('log', `✅ Token1 approved`);
        }
      }

      // Prepare mint parameters
      const params = {
        token0: pool.token0,
        token1: pool.token1,
        fee: pool.fee || 3000,
        tickLower: -887220, // Full range for safety
        tickUpper: 887220,
        amount0Desired: amount0,
        amount1Desired: amount1,
        amount0Min: 0, // Accept any amount (in production, use slippage protection)
        amount1Min: 0,
        recipient: this.wallet.address,
        deadline: Math.floor(Date.now() / 1000) + 600 // 10 minutes
      };

      this.emit('log', `💎 Minting LP position...`);
      const feeData = await this.provider.getFeeData();
      const minPriorityFee = ethers.utils.parseUnits('30', 'gwei'); // 30 gwei minimum
      const maxPriorityFee = feeData.maxPriorityFeePerGas.gt(minPriorityFee) ? feeData.maxPriorityFeePerGas : minPriorityFee;
      const tx = await positionManager.mint(params, { 
        gasLimit: 800000,
        maxFeePerGas: feeData.maxFeePerGas.add(maxPriorityFee),
        maxPriorityFeePerGas: maxPriorityFee
      });
      this.emit('log', `⏳ Waiting for confirmation... Tx: ${tx.hash}`);
      const receipt = await tx.wait();

      // Parse logs to get tokenId
      const iface = new ethers.utils.Interface(positionManagerAbi);
      let tokenId = null;
      
      for (const log of receipt.logs) {
        try {
          const parsed = iface.parseLog(log);
          if (parsed && parsed.name === 'IncreaseLiquidity') {
            tokenId = parsed.args.tokenId;
            break;
          }
        } catch (e) {
          // Not the log we're looking for
        }
      }

      const depositedValue = parseFloat(ethers.utils.formatUnits(amount0, pool.decimals0)) + 
                            parseFloat(ethers.utils.formatUnits(amount1, pool.decimals1));
      
      this.totalDeposited += depositedValue;
      this.activePositions++;

      this.positions.push({
        poolAddress: pool.address,
        token: pool.token,
        amount0: ethers.utils.formatUnits(amount0, pool.decimals0),
        amount1: ethers.utils.formatUnits(amount1, pool.decimals1),
        apy: apy,
        tokenId: tokenId || Date.now(), // Fallback to timestamp if can't parse
        timestamp: Date.now()
      });

      this.emit('log', `✅ Deposited to ${pool.token}: Tx ${receipt.hash}`);
      this.emit('supply', { 
        amount: depositedValue.toFixed(4), 
        reserve: pool.token 
      });
      this.emit('trade', { actualProfit: 0, type: 'deposit' });
      this.emit('update', this.getStatus());
      
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Deposit failed for ${pool.token}: ${error.message}`);
      
      // Check if it's a specific error
      if (error.message.includes('insufficient')) {
        this.emit('log', `💡 Hint: Check token balances and approvals`);
      }
    }
  }

  async withdrawFromPool(position) {
    try {
      this.emit('log', `📥 Withdrawing from ${position.token}...`);
      
      const positionManagerAbi = [
        'function decreaseLiquidity((uint256 tokenId, uint128 liquidity, uint256 amount0Min, uint256 amount1Min, uint256 deadline)) external payable returns (uint256 amount0, uint256 amount1)',
        'function collect((uint256 tokenId, address recipient, uint128 amount0Max, uint128 amount1Max)) external payable returns (uint256 amount0, uint256 amount1)',
        'function burn(uint256 tokenId) external payable',
        'function positions(uint256 tokenId) external view returns (uint96 nonce, address operator, address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128, uint128 tokensOwed0, uint128 tokensOwed1)',
        'function ownerOf(uint256 tokenId) external view returns (address)'
      ];
      
      const positionManager = new ethers.Contract(
        this.positionManagerAddress, 
        positionManagerAbi, 
        this.wallet
      );

      // Verify we own this position
      try {
        const owner = await positionManager.ownerOf(position.tokenId);
        if (owner.toLowerCase() !== this.wallet.address.toLowerCase()) {
          this.emit('log', `⚠️ Position ${position.tokenId} not owned by wallet. Skipping.`);
          this.positions = this.positions.filter(pos => pos.tokenId !== position.tokenId);
          return;
        }
      } catch (error) {
        this.emit('log', `⚠️ Position ${position.tokenId} does not exist. Removing from tracking.`);
        this.positions = this.positions.filter(pos => pos.tokenId !== position.tokenId);
        return;
      }

      // Get position info
      const posInfo = await positionManager.positions(position.tokenId);
      const liquidity = posInfo.liquidity;

      if (liquidity > 0n) {
        // Decrease liquidity
        const decreaseParams = {
          tokenId: position.tokenId,
          liquidity: liquidity,
          amount0Min: 0,
          amount1Min: 0,
          deadline: Math.floor(Date.now() / 1000) + 600
        };
        
        const decreaseTx = await positionManager.decreaseLiquidity(decreaseParams, { gasLimit: 500000 });
        await decreaseTx.wait();
        this.emit('log', `✅ Liquidity decreased`);
      }

      // Collect fees and tokens
      const collectParams = {
        tokenId: position.tokenId,
        recipient: this.wallet.address,
        amount0Max: ethers.MaxUint128,
        amount1Max: ethers.MaxUint128
      };
      
      const collectTx = await positionManager.collect(collectParams, { gasLimit: 500000 });
      const collectReceipt = await collectTx.wait();
      this.emit('log', `✅ Collected fees: Tx ${collectReceipt.hash}`);

      // Burn NFT
      const burnTx = await positionManager.burn(position.tokenId, { gasLimit: 300000 });
      await burnTx.wait();

      this.activePositions--;
      this.emit('log', `✅ Withdrew from ${position.token}`);
      this.emit('trade', { actualProfit: 0, type: 'withdraw' });

      // Remove position from array
      this.positions = this.positions.filter(pos => pos.tokenId !== position.tokenId);
      this.emit('update', this.getStatus());
      
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Withdraw failed: ${error.message}`);
    }
  }

  updateROI() {
    if (this.totalDeposited > 0) {
      this.roi = ((this.totalEarned / this.totalDeposited) * 100).toFixed(2);
    } else {
      this.roi = 0;
    }
  }

  async start() {
    if (this.isRunning) {
      this.emit('log', '⚠️ YieldFarmingBot is already running');
      return;
    }
    
    this.isRunning = true;
    this.emit('log', '🚀 Starting YieldFarmingBot...');
    this.stats.setStatus('running');
    this.stats.addLog('🚀 YieldFarmingBot started');
    
    try {
      if (!this.wallet) {
        throw new Error('Wallet not initialized. Missing PRIVATE_KEY.');
      }
      
      const balance = await this.provider.getBalance(this.wallet.address);
      this.emit('log', `💼 Wallet balance: ${ethers.utils.formatEther(balance)} MATIC`);
      this.emit('log', `📍 Wallet address: ${this.wallet.address}`);
      this.stats.addLog(`💼 Wallet balance: ${ethers.utils.formatEther(balance)} MATIC`);

      // Initial scan
      await this.scanForOpportunities();
      
      // Set up interval for periodic scanning (every 5 minutes)
      this.scanInterval = setInterval(() => this.scanForOpportunities(), 300000);

      this.emit('update', this.getStatus());
      this.emit('log', '✅ YieldFarmingBot started successfully');
      
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Failed to start YieldFarmingBot: ${error.message}`);
      this.stats.setStatus('error');
      this.stats.addLog(`❌ Failed to start: ${error.message}`, 'error');
      this.isRunning = false;
      this.emit('update', this.getStatus());
      throw error;
    }
  }

  async stop() {
    if (!this.isRunning) {
      this.emit('log', '⚠️ YieldFarmingBot is not running');
      return;
    }
    
    this.isRunning = false;
    this.emit('log', '🛑 Stopping YieldFarmingBot...');
    this.stats.setStatus('stopped');
    this.stats.addLog('🛑 YieldFarmingBot stopped');

    // Clear interval
    if (this.scanInterval) {
      clearInterval(this.scanInterval);
      this.scanInterval = null;
    }

    // Withdraw all positions
    if (this.positions.length > 0) {
      this.emit('log', `📥 Withdrawing ${this.positions.length} positions...`);
      for (const pos of [...this.positions]) {
        await this.withdrawFromPool(pos);
      }
    }

    this.emit('log', '✅ YieldFarmingBot stopped');
    this.emit('update', this.getStatus());
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      activePositions: this.activePositions,
      totalDeposited: parseFloat(this.totalDeposited.toFixed(2)),
      totalEarned: parseFloat(this.totalEarned.toFixed(2)),
      roi: this.roi,
      rebalances: this.rebalances,
      lastError: this.lastError || null
    };
  }
}

module.exports = { YieldFarmingBot };
