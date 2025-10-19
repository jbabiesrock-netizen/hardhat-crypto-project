const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const axios = require('axios');
const StatsManager = require('../shared/stats-manager');
require('dotenv').config();

/**
 * Flash Liquidation Bot
 * Monitors Aave V3 for liquidatable positions and executes using flash loans
 * NO CAPITAL REQUIRED - only gas fees
 */
class FlashLiquidationBot extends EventEmitter {
  constructor(config = {}) {
    super();
    
    // Network configuration
    this.network = config.network || 'polygon';
    
    this.provider = new ethers.providers.JsonRpcProvider(
      config.rpcUrl || process.env.POLYGON_RPC_URL
    );
    
    this.wallet = config.privateKey
      ? new ethers.Wallet(config.privateKey, this.provider)
      : new ethers.Wallet(process.env.PRIVATE_KEY, this.provider);
    
    // Aave V3 Pool (configurable per network)
    this.aavePool = config.aavePool || '0x794a61358D6845594F94dc1DB02A252b5b4814aD';
    
    // Flash Liquidator Contract
    this.flashLiquidatorAddress = config.flashLiquidator || process.env.FLASH_LIQUIDATOR_CONTRACT_ADDRESS;
    
    // Uniswap V3 Router for swaps
    this.uniswapRouter = '0xE592427A0AEce92De3Edee1F18E0157C05861564';
    
    // Configuration
    this.minProfitThreshold = ethers.utils.parseEther(String(config.minProfit || 0.01)); // Configurable minimum profit
    this.healthFactorThreshold = ethers.utils.parseEther(String(config.healthFactorThreshold || 1.0)); // < 1.0 = liquidatable
    this.scanInterval = config.scanInterval || 60000; // 60 seconds
    
    // Stats
    this.isRunning = false;
    this.totalScans = 0;
    this.targetsFound = 0;
    this.liquidationsExecuted = 0;
    this.successfulLiquidations = 0;
    this.failedLiquidations = 0;
    this.totalProfit = 0;
    this.totalGasSpent = 0;
    this.lastError = null;
    
    // Stats manager for dashboard (use network-specific name if not polygon)
    const statsName = this.network === 'polygon' ? 'liquidation' : `liquidation-${this.network}`;
    this.stats = new StatsManager(statsName);
    
    // Aave subgraph for finding borrowers (configurable per network)
    const subgraphUrls = {
      polygon: 'https://api.thegraph.com/subgraphs/name/aave/protocol-v3-polygon',
      arbitrum: 'https://api.thegraph.com/subgraphs/name/aave/protocol-v3-arbitrum'
    };
    this.subgraphUrl = config.subgraphUrl || subgraphUrls[this.network] || subgraphUrls.polygon;
    
    // Common tokens on Polygon
    this.tokens = {
      WMATIC: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
      USDC: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
      USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
      WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
      WBTC: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6',
      DAI: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063'
    };
    
    // Uniswap V3 pools for flash loans
    this.flashPools = {
      'USDC': '0xA374094527e1673A86dE625aa59517c5dE346d32', // WMATIC/USDC
      'USDT': '0x9B08288C3Be4F62bbf8d1C20Ac9C5e6f9467d8B7', // WMATIC/USDT
      'WETH': '0x167384319B41F7094e62f7506409Eb38079AbfF8', // WMATIC/WETH
      'DAI': '0x6FF62bfb8c12109E8000935A6De54daD83a4f39f'  // WMATIC/DAI
    };
    
    // ABIs
    this.aavePoolAbi = [
      'function getUserAccountData(address user) external view returns (uint256 totalCollateralBase, uint256 totalDebtBase, uint256 availableBorrowsBase, uint256 currentLiquidationThreshold, uint256 ltv, uint256 healthFactor)',
      'function getUserConfiguration(address user) external view returns (uint256)',
      'function getReserveData(address asset) external view returns (uint256 configuration, uint128 liquidityIndex, uint128 currentLiquidityRate, uint128 variableBorrowIndex, uint128 currentVariableBorrowRate, uint128 currentStableBorrowRate, uint40 lastUpdateTimestamp, uint16 id, address aTokenAddress, address stableDebtTokenAddress, address variableDebtTokenAddress, address interestRateStrategyAddress, uint128 accruedToTreasury, uint128 unbacked, uint128 isolationModeTotalDebt)'
    ];
    
    this.flashLiquidatorAbi = [
      'function executeFlashLiquidation(address borrower, address collateralAsset, address debtAsset, uint256 debtToCover, address uniswapPool, uint24 swapFee) external',
      'function owner() view returns (address)'
    ];
    
    this.debtTokenAbi = [
      'function balanceOf(address) view returns (uint256)'
    ];
    
    this.emit('log', `FlashLiquidationBot initialized`);
    this.emit('log', `Flash Liquidator: ${this.flashLiquidatorAddress}`);
  }
  
  async start() {
    if (this.isRunning) {
      this.emit('log', 'FlashLiquidationBot already running');
      return;
    }
    
    this.isRunning = true;
    this.emit('log', '🚀 Starting FlashLiquidationBot...');
    this.emit('log', `⚡ Flash loans: ENABLED`);
    this.emit('log', `📋 Flash contract: ${this.flashLiquidatorAddress}`);
    this.stats.setStatus('running');
    this.stats.addLog('🚀 FlashLiquidationBot started');
    
    try {
      if (!this.wallet) {
        throw new Error('Wallet not configured');
      }
      
      if (!this.flashLiquidatorAddress) {
        throw new Error('Flash liquidator contract not configured');
      }
      
      // Verify contract exists
      const code = await this.provider.getCode(this.flashLiquidatorAddress);
      if (code === '0x') {
        throw new Error(`Flash liquidator contract not deployed at ${this.flashLiquidatorAddress}`);
      }
      this.emit('log', `✅ Flash liquidator contract verified`);
      
      const balance = await this.provider.getBalance(this.wallet.address);
      this.emit('log', `💰 Wallet balance: ${ethers.utils.formatEther(balance)} MATIC`);
      this.stats.addLog(`💰 Wallet balance: ${ethers.utils.formatEther(balance)} MATIC`);
      
      if (balance.lt(ethers.utils.parseEther('0.1'))) {
        this.emit('log', '⚠️ Low MATIC balance. Need at least 0.1 MATIC for gas.');
      }
      
      // Start scanning
      this.emit('log', `🔍 Scanning every ${this.scanInterval/1000} seconds`);
      this.scanForLiquidations(); // Initial scan
      this.scanIntervalId = setInterval(() => this.scanForLiquidations(), this.scanInterval);
      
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
      this.emit('log', 'FlashLiquidationBot not running');
      return;
    }
    
    this.isRunning = false;
    this.stats.setStatus('stopped');
    this.stats.addLog('🛑 FlashLiquidationBot stopped');
    
    if (this.scanIntervalId) {
      clearInterval(this.scanIntervalId);
      this.scanIntervalId = null;
    }
    
    this.emit('log', '🛑 FlashLiquidationBot stopped');
  }
  
  async scanForLiquidations() {
    if (!this.isRunning) return;
    
    this.totalScans++;
    this.emit('log', `🔍 Scanning for liquidation opportunities... (Scan #${this.totalScans})`);
    
    try {
      // Get borrowers from Aave subgraph
      const borrowers = await this.getBorrowersFromSubgraph();
      
      if (borrowers.length === 0) {
        this.emit('log', `No borrowers found in subgraph`);
        this.updateStats();
        return;
      }
      
      this.emit('log', `📊 Checking ${borrowers.length} borrowers...`);
      
      // Check each borrower's health factor
      const aavePool = new ethers.Contract(this.aavePool, this.aavePoolAbi, this.provider);
      
      for (const borrower of borrowers) {
        try {
          const accountData = await aavePool.getUserAccountData(borrower);
          const healthFactor = accountData.healthFactor;
          
          // Check if liquidatable (health factor < 1.0)
          if (healthFactor.lt(this.healthFactorThreshold)) {
            this.targetsFound++;
            
            const hf = parseFloat(ethers.utils.formatEther(healthFactor));
            this.emit('log', `🎯 LIQUIDATION TARGET FOUND!`);
            this.emit('log', `   Borrower: ${borrower}`);
            this.emit('log', `   Health Factor: ${hf.toFixed(4)}`);
            this.emit('log', `   Collateral: ${ethers.utils.formatUnits(accountData.totalCollateralBase, 8)} USD`);
            this.emit('log', `   Debt: ${ethers.utils.formatUnits(accountData.totalDebtBase, 8)} USD`);
            
            this.stats.addLog(`🎯 Target found: HF ${hf.toFixed(4)}`);
            this.stats.incrementCounter('targetsFound');
            
            // Try to liquidate
            await this.executeLiquidation(borrower, accountData);
            
            // Only do one liquidation per scan to avoid issues
            break;
          }
        } catch (error) {
          // Skip this borrower if error
          continue;
        }
      }
      
      this.emit('log', `✅ Scan complete. Targets found: ${this.targetsFound}`);
      this.updateStats();
      
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Scan failed: ${error.message}`);
      this.stats.addLog(`❌ Scan failed: ${error.message}`, 'error');
    }
  }
  
  async getBorrowersFromSubgraph() {
    try {
      const query = `
        query GetLiquidatableUsers {
          users(
            first: 50
            where: { healthFactor_lt: "1000000000000000000" }
            orderBy: healthFactor
            orderDirection: asc
          ) {
            id
            healthFactor
          }
        }
      `;
      
      const response = await axios.post(this.subgraphUrl, { query }, { timeout: 10000 });
      
      if (response.data && response.data.data && response.data.data.users) {
        return response.data.data.users.map(u => u.id);
      }
      
      return [];
    } catch (error) {
      this.emit('log', `⚠️ Subgraph query failed: ${error.message}`);
      return [];
    }
  }
  
  async executeLiquidation(borrower, accountData) {
    this.liquidationsExecuted++;
    
    try {
      this.emit('log', `⚡ Executing flash liquidation...`);
      
      // For now, we'll use USDC as debt asset and WMATIC as collateral
      // In production, you'd need to query which assets the user has
      const debtAsset = this.tokens.USDC;
      const collateralAsset = this.tokens.WMATIC;
      
      // Calculate debt to cover (50% of total debt is max per liquidation)
      const totalDebt = accountData.totalDebtBase; // In USD with 8 decimals
      const debtToCover = totalDebt.div(2); // 50%
      
      // Convert to USDC amount (6 decimals)
      const debtToCoverUSDC = debtToCover.mul(ethers.utils.parseUnits('1', 6)).div(ethers.utils.parseUnits('1', 8));
      
      if (debtToCoverUSDC.lt(ethers.utils.parseUnits('10', 6))) {
        this.emit('log', `⚠️ Debt too small to liquidate profitably`);
        return;
      }
      
      // Get flash pool for USDC
      const flashPool = this.flashPools['USDC'];
      const swapFee = 500; // 0.05%
      
      this.emit('log', `📋 Liquidation Parameters:`);
      this.emit('log', `   Borrower: ${borrower}`);
      this.emit('log', `   Debt Asset: USDC`);
      this.emit('log', `   Collateral: WMATIC`);
      this.emit('log', `   Debt to Cover: ${ethers.utils.formatUnits(debtToCoverUSDC, 6)} USDC`);
      this.emit('log', `   Flash Pool: ${flashPool}`);
      
      // Execute flash liquidation
      const flashContract = new ethers.Contract(
        this.flashLiquidatorAddress,
        this.flashLiquidatorAbi,
        this.wallet
      );
      
      // Get gas price
      const feeData = await this.provider.getFeeData();
      const minPriorityFee = ethers.utils.parseUnits('30', 'gwei');
      const maxPriorityFee = feeData.maxPriorityFeePerGas.gt(minPriorityFee) ? feeData.maxPriorityFeePerGas : minPriorityFee;
      
      this.emit('log', `📤 Sending flash liquidation transaction...`);
      
      const tx = await flashContract.executeFlashLiquidation(
        borrower,
        collateralAsset,
        debtAsset,
        debtToCoverUSDC,
        flashPool,
        swapFee,
        {
          gasLimit: 1000000,
          maxFeePerGas: feeData.maxFeePerGas.add(maxPriorityFee),
          maxPriorityFeePerGas: maxPriorityFee
        }
      );
      
      this.emit('log', `⏳ Waiting for confirmation... Tx: ${tx.hash}`);
      const receipt = await tx.wait();
      
      if (receipt.status === 1) {
        this.successfulLiquidations++;
        
        const gasCost = receipt.gasUsed.mul(receipt.effectiveGasPrice);
        const gasCostMatic = parseFloat(ethers.utils.formatEther(gasCost));
        this.totalGasSpent += gasCostMatic;
        
        // Estimate profit (5% liquidation bonus minus gas)
        const debtValue = parseFloat(ethers.utils.formatUnits(debtToCoverUSDC, 6));
        const estimatedProfit = debtValue * 0.05 - gasCostMatic * 0.8; // Rough estimate
        this.totalProfit += estimatedProfit;
        
        this.emit('log', `✅ Liquidation successful!`);
        this.emit('log', `   Gas used: ${receipt.gasUsed.toString()}`);
        this.emit('log', `   Gas cost: ${gasCostMatic.toFixed(6)} MATIC`);
        this.emit('log', `   Estimated profit: $${estimatedProfit.toFixed(2)}`);
        this.emit('log', `   Tx: https://polygonscan.com/tx/${tx.hash}`);
        
        this.stats.addLog(`✅ Liquidation successful! Profit: $${estimatedProfit.toFixed(2)}`);
        this.stats.incrementCounter('liquidations');
        
      } else {
        throw new Error('Transaction failed');
      }
      
    } catch (error) {
      this.failedLiquidations++;
      this.lastError = error.message;
      this.emit('log', `❌ Liquidation failed: ${error.message}`);
      this.stats.addLog(`❌ Liquidation failed: ${error.message}`, 'error');
    }
  }
  
  updateStats() {
    this.stats.updateBotStats({
      totalScans: this.totalScans,
      targetsFound: this.targetsFound,
      liquidations: this.successfulLiquidations,
      executed: this.liquidationsExecuted,
      successful: this.successfulLiquidations,
      failed: this.failedLiquidations,
      netProfit: this.totalProfit,
      lastProfit: this.totalProfit > 0 ? this.totalProfit / this.successfulLiquidations : 0,
      gasSpent: this.totalGasSpent,
      lastScan: new Date().toISOString()
    });
  }
  
  getStatus() {
    return {
      isRunning: this.isRunning,
      totalScans: this.totalScans,
      targetsFound: this.targetsFound,
      liquidationsExecuted: this.liquidationsExecuted,
      successfulLiquidations: this.successfulLiquidations,
      failedLiquidations: this.failedLiquidations,
      totalProfit: this.totalProfit,
      totalGasSpent: this.totalGasSpent,
      lastError: this.lastError
    };
  }
}

module.exports = { FlashLiquidationBot };
