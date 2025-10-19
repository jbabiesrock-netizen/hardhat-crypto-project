const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const { createProvider } = require('./utils/provider');
require('dotenv').config();

class FlashLoanBot extends EventEmitter {
  constructor(config = {}) {
    super();
    this.provider = createProvider(
      config.rpcUrl || process.env.POLYGON_RPC_URL,
      config.wsUrl || process.env.POLYGON_WS_URL
    );
    this.wallet = process.env.PRIVATE_KEY
      ? new ethers.Wallet(process.env.PRIVATE_KEY, this.provider)
      : null;
    this.minProfitThreshold = config.minProfitThreshold || parseFloat(process.env.MIN_PROFIT_THRESHOLD || '5'); // USD
    this.contractAddress = config.contractAddress || process.env.FLASH_LOAN_CONTRACT;
    
    // Contract ABI for flash loan execution
    this.contractABI = [
      'function executeFlashLiquidation(address borrower, address collateralAsset, address debtAsset, uint256 debtToCover, address uniswapPool, uint24 swapFee) external',
      'function owner() view returns (address)',
      'function withdrawToken(address token, uint256 amount) external',
      'event LiquidationExecuted(address indexed borrower, address collateralAsset, address debtAsset, uint256 debtToCover, uint256 profit)'
    ];
    
    this.contract = this.contractAddress && this.wallet
      ? new ethers.Contract(this.contractAddress, this.contractABI, this.wallet)
      : null;
    
    // Aave V3 Pool for checking health factors
    this.aavePoolAddress = '0x794a61358D6845594F94dc1DB02A252b5b4814aD';
    this.aavePoolABI = [
      'function getUserAccountData(address user) external view returns (uint256 totalCollateralBase, uint256 totalDebtBase, uint256 availableBorrowsBase, uint256 currentLiquidationThreshold, uint256 ltv, uint256 healthFactor)'
    ];
    this.aavePool = new ethers.Contract(this.aavePoolAddress, this.aavePoolABI, this.provider);
    
    this.isRunning = false;
    this.lastError = null;
    this.totalScans = 0;
    this.totalOpportunities = 0;
    this.executedTrades = 0;
    this.successfulTrades = 0;
    this.netProfit = 0;
    this.successRate = 0;
    
    if (!this.contractAddress) {
      this.emit('log', '⚠️  No FLASH_LOAN_CONTRACT configured - deploy contract first');
    } else {
      this.emit('log', `FlashLoanBot initialized with contract: ${this.contractAddress}`);
    }
  }

  async scanForOpportunities() {
    if (!this.isRunning) return;
    
    if (!this.contract) {
      this.emit('log', '⚠️  Flash loan contract not configured - skipping scan');
      return;
    }
    
    this.totalScans++;
    this.emit('log', `🔍 Scanning for flash loan opportunities... (Scan #${this.totalScans})`);
    
    try {
      // Load known borrowers from liquidation targets file
      const fs = require('fs');
      const path = require('path');
      const targetsFile = path.join(__dirname, 'liquidation-targets.json');
      
      let borrowers = [];
      if (fs.existsSync(targetsFile)) {
        const data = JSON.parse(fs.readFileSync(targetsFile, 'utf8'));
        borrowers = data.targets || [];
      }
      
      if (borrowers.length === 0) {
        this.emit('log', '📭 No liquidation targets found - run: node scripts/find-aave-targets.js');
        return;
      }
      
      this.emit('log', `📊 Checking ${borrowers.length} potential targets...`);
      
      // Check each borrower's health factor
      for (const borrower of borrowers.slice(0, 10)) { // Check first 10 to save gas
        try {
          const accountData = await this.aavePool.getUserAccountData(borrower);
          const healthFactor = parseFloat(ethers.formatUnits(accountData.healthFactor, 18));
          
          if (healthFactor < 1.0 && healthFactor > 0) {
            this.totalOpportunities++;
            this.emit('log', `🎯 Found liquidation target! Borrower: ${borrower}, Health: ${healthFactor.toFixed(4)}`);
            
            // TODO: Calculate exact profit and execute
            // For now, just log the opportunity
            this.emit('log', `⚠️  Flash loan execution not yet implemented - would liquidate ${borrower}`);
          }
        } catch (e) {
          // Skip invalid borrowers
        }
      }
      
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Scan failed: ${error.message}`);
    }
    this.updateSuccessRate();
    this.emit('update', this.getStatus());
  }

  async executeFlashLoanLiquidation(target, potentialProfit) {
    try {
      this.executedTrades++;
      const flashLoanAbi = [
        'function executeFlashLoanLiquidation(address borrower, address debtAsset, address collateralAsset, uint256 debtToCover) external'
      ];
      const contract = new ethers.Contract(this.contractAddress, flashLoanAbi, this.wallet);

      const debtToCover = ethers.parseUnits('100', 6); // Example: Cover 100 USDC, adjust as needed
      const gasEstimate = await contract.executeFlashLoanLiquidation.estimateGas(target.borrower, target.debtAsset, target.collateralAsset, debtToCover);
      const tx = await contract.executeFlashLoanLiquidation(
        target.borrower,
        target.debtAsset,
        target.collateralAsset,
        debtToCover,
        { gasLimit: gasEstimate * 120n / 100n } // Add safety margin
      );
      const receipt = await tx.wait();

      this.successfulTrades++;
      this.netProfit += potentialProfit;
      this.emit('log', `✅ Flash loan liquidation executed: Tx ${receipt.hash}, Profit: $${potentialProfit.toFixed(2)}`);
      this.emit('liquidation', { txHash: receipt.hash, profit: potentialProfit, borrower: target.borrower });
      this.emit('trade', { actualProfit: potentialProfit, txHash: receipt.hash });
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `❌ Flash loan execution failed: ${error.message}`);
    }
  }

  updateSuccessRate() {
    this.successRate = this.executedTrades > 0 ? (this.successfulTrades / this.executedTrades * 100) : 0;
  }

  async start() {
    if (this.isRunning) {
      this.emit('log', 'FlashLoanBot is already running');
      return;
    }
    this.isRunning = true;
    this.emit('log', 'Starting FlashLoanBot...');
    try {
      if (!this.wallet) {
        throw new Error('Wallet not initialized. Missing PRIVATE_KEY.');
      }
      const balance = await this.provider.getBalance(this.wallet.address);
      this.emit('log', `Wallet balance: ${ethers.formatEther(balance)} MATIC`);

      // Real scanning loop interval - adjust timing as needed
      setInterval(() => this.scanForOpportunities(), 20000);
      this.scanForOpportunities(); // Immediate scan

      this.emit('update', this.getStatus());
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `Failed to start FlashLoanBot: ${error.message}`);
      this.isRunning = false;
      this.emit('update', this.getStatus());
      throw error;
    }
  }

  async stop() {
    if (!this.isRunning) {
      this.emit('log', 'FlashLoanBot is not running');
      return;
    }
    this.isRunning = false;
    this.emit('log', 'FlashLoanBot stopped');
    this.emit('update', this.getStatus());
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      totalScans: this.totalScans,
      totalOpportunities: this.totalOpportunities,
      executedTrades: this.executedTrades,
      successfulTrades: this.successfulTrades,
      successRate: this.successRate,
      netProfit: this.netProfit,
      lastError: this.lastError || null
    };
  }
}

module.exports = { FlashLoanBot };
