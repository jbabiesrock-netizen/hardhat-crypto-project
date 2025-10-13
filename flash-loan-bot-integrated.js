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
    this.contractAddress = config.contractAddress || process.env.FLASH_LOAN_LIQUIDATOR_ADDRESS || '0xae4F526BD130858fB5A5F96da0A89f69cC561A44';
    this.isRunning = false;
    this.lastError = null;
    this.totalScans = 0;
    this.totalOpportunities = 0;
    this.executedTrades = 0;
    this.successfulTrades = 0;
    this.netProfit = 0;
    this.successRate = 0;
    this.emit('log', 'FlashLoanBot initialized');
  }

  async scanForOpportunities() {
    if (!this.isRunning) return;
    this.totalScans++;
    this.emit('log', `🔍 Scanning for flash loan opportunities... (Scan #${this.totalScans})`);
    
    try {
      // TODO: Replace with real liquidation target fetch logic, e.g. Aave subgraph query or on-chain calls
      // Placeholder: Call a live oracle or fetch from subgraph to get liquidation candidates
      
      // Example logic structure for real candidate detection (stub below):
      // const targets = await fetchLiquidationTargets();
      // for (const target of targets) {
      //   const healthFactor = await fetchHealthFactor(target.borrower);
      //   if (healthFactor < 1.0) {
      //     const potentialProfit = await estimateProfit(target);
      //     if (potentialProfit > this.minProfitThreshold) {
      //       await this.executeFlashLoanLiquidation(target, potentialProfit);
      //     }
      //   }
      // }
      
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
