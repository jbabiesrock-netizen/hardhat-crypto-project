// flash-loan-bot.js
require('dotenv').config();
const { ethers } = require('ethers');
const safeMath = require('./safe-math'); // keep if used elsewhere

// RPC and provider (single source of truth)
const RPC_URL = process.env.POLYGON_RPC_URL || process.env.RPC_URL || 'https://polygon-rpc.com';
const provider = new ethers.JsonRpcProvider(RPC_URL);

// Safe network detection
async function getNetworkSafe() {
  try {
    return await provider.getNetwork();
  } catch (error) {
    console.error('Network detection failed, using defaults', error.message);
    return { name: 'polygon', chainId: 137 };
  }
}

/**
 * Safe Number Formatter - Prevents fractional component errors
 * Assumes ethers v6 (ethers.parseUnits / ethers.formatUnits)
 */
const SafeNumberFormatter = {
  parseUnits: (value, decimals = 18) => {
    try {
      const str = typeof value === 'string' ? value : String(value);
      const num = Number(str);
      if (Number.isNaN(num)) return ethers.parseUnits('0', decimals);
      // Round to 8 decimal places to avoid float garbage
      const safeValue = (Math.round(num * 1e8) / 1e8).toString();
      return ethers.parseUnits(safeValue, decimals);
    } catch (error) {
      console.error('parseUnits error:', error.message);
      return ethers.parseUnits('0', decimals);
    }
  },

  formatUnits: (value, decimals = 18) => {
    try {
      return ethers.formatUnits(value, decimals);
    } catch (error) {
      console.error('formatUnits error:', error.message);
      return '0';
    }
  },

  safeParseFloat: (value) => {
    try {
      const num = Number(value);
      if (Number.isNaN(num)) return 0;
      return Math.round(num * 1e8) / 1e8;
    } catch (error) {
      return 0;
    }
  }
};

class FlashLoanBot {
  constructor(config = {}) {
    this.config = {
      dryRun: config.dryRun !== false,
      minProfitThreshold: config.minProfitThreshold || 0.0001, // Lower threshold for small capital
      maxLoanAmount: config.maxLoanAmount || 5, // Start with 1-5 USDC for small capital
      minLoanAmount: config.minLoanAmount || 1, // Minimum 1 USDC
      scanInterval: config.scanInterval || 10000,
      maxGasCostRatio: config.maxGasCostRatio || 0.3, // Gas should be max 30% of profit
      ...config
    };

    this.provider = provider;
    this.wallet = new ethers.Wallet(process.env.PRIVATE_KEY || '', this.provider);

    this.isRunning = false;
    this.startTime = Date.now();
    this.stats = {
      totalOpportunities: 0,
      executedTrades: 0,
      successfulTrades: 0,
      netProfit: 0
    };
  }

  log(level, message) {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] [FLASH-LOAN] [${level.toUpperCase()}] ${message}`);
  }

  async start() {
    this.log('info', 'Starting Flash Loan Arbitrage Bot...');
    this.log('info', `Wallet: ${this.wallet.address}`);

    try {
      const balance = await this.wallet.getBalance();
      this.log('info', `Balance: ${SafeNumberFormatter.formatUnits(balance, 18)} MATIC`);
    } catch (err) {
      this.log('error', `Could not read balance: ${err.message}`);
    }

    this.log('info', `Mode: ${this.config.dryRun ? 'SIMULATION' : 'LIVE'}`);

    this.isRunning = true;
    this.startTime = Date.now();

    this.scanIntervalHandle = setInterval(() => {
      if (this.isRunning) this.scanForFlashLoanOpportunities();
    }, this.config.scanInterval);

    this.log('info', 'Flash Loan Bot started successfully');
  }

  async stop() {
    if (!this.isRunning) return;

    this.log('info', 'Stopping Flash Loan Bot...');
    this.isRunning = false;

    if (this.scanIntervalHandle) {
      clearInterval(this.scanIntervalHandle);
      this.scanIntervalHandle = null;
    }

    this.log('info', 'Flash Loan Bot stopped');
  }

  async scanForFlashLoanOpportunities() {
    try {
      const shouldFind = Math.random() < 0.2; // 20% chance
      if (shouldFind) {
        const opportunity = this.generateFlashLoanOpportunity();
        
        // Validate opportunity profitability
        if (opportunity && this.validateOpportunity(opportunity)) {
          this.stats.totalOpportunities++;
          await this.executeFlashLoan(opportunity);
        }
      }
    } catch (error) {
      this.log('error', `Scan error: ${error.message}`);
    }
  }

  validateOpportunity(opportunity) {
    // Check 1: Net profit must exceed minimum threshold
    if (opportunity.netProfit <= this.config.minProfitThreshold) {
      return false;
    }

    // Check 2: Gas cost should not exceed maxGasCostRatio of gross profit
    const gasCostRatio = opportunity.gasCost / opportunity.grossProfit;
    if (gasCostRatio > this.config.maxGasCostRatio) {
      this.log('debug', `Skipping: Gas cost (${opportunity.gasCost.toFixed(4)}) is ${(gasCostRatio * 100).toFixed(1)}% of profit`);
      return false;
    }

    // Check 3: Ensure profit covers loan fee + gas with margin
    const totalCost = opportunity.flashLoanFee + opportunity.gasCost;
    if (opportunity.grossProfit < totalCost * 1.2) { // 20% safety margin
      return false;
    }

    return true;
  }

  generateFlashLoanOpportunity() {
    const tokens = ['USDC', 'USDT', 'DAI', 'WETH', 'WBTC'];
    const token = tokens[Math.floor(Math.random() * tokens.length)];
    // Adjust loan amount for small capital (1-5 USDC range)
    const loanAmount = Math.random() * (this.config.maxLoanAmount - this.config.minLoanAmount) + this.config.minLoanAmount;

    const priceDiff = Math.random() * 0.05 + 0.01; // 1-6% difference
    const flashLoanFee = loanAmount * 0.0009; // 0.09% Aave fee
    // Realistic Polygon gas cost: 0.01-0.05 MATIC (~$0.005-$0.025)
    const gasCost = (Math.random() * 0.04 + 0.01) * 0.5; // $0.005-$0.025 in gas

    const grossProfit = loanAmount * priceDiff;
    const netProfit = grossProfit - flashLoanFee - gasCost;

    return {
      token,
      loanAmount,
      priceDiff: priceDiff * 100,
      grossProfit,
      flashLoanFee,
      gasCost,
      netProfit,
      dexA: 'QuickSwap',
      dexB: 'SushiSwap'
    };
  }

  async executeFlashLoan(opportunity) {
    this.log('info', `Flash loan opportunity found! Token: ${opportunity.token}, Amount: ${opportunity.loanAmount.toFixed(2)}`);
    this.log('info', `Price difference: ${opportunity.priceDiff.toFixed(2)}% Expected net profit: $${opportunity.netProfit.toFixed(2)}`);

    this.stats.executedTrades++;

    if (this.config.dryRun) {
      this.log('info', '[SIMULATION] Executing flash loan...');
      setTimeout(() => {
        const success = Math.random() < 0.75;
        if (success) {
          this.stats.successfulTrades++;
          this.stats.netProfit += opportunity.netProfit;
          this.log('success', `[SIMULATION] Flash loan successful! Profit: $${opportunity.netProfit.toFixed(2)}`);
        } else {
          this.stats.netProfit -= opportunity.gasCost;
          this.log('error', `[SIMULATION] Flash loan failed! Lost: $${opportunity.gasCost.toFixed(2)}`);
        }
      }, Math.random() * 3000 + 1000);
      return;
    }

    // Live execution path goes here (Aave flash loan, swap, repay) - implement carefully and test with callStatic
  }

  getStatus() {
    const uptime = Date.now() - this.startTime;
    const successRate = this.stats.executedTrades > 0 ? (this.stats.successfulTrades / this.stats.executedTrades) * 100 : 0;

    return {
      isRunning: this.isRunning,
      uptime,
      totalOpportunities: this.stats.totalOpportunities,
      executedTrades: this.stats.executedTrades,
      successfulTrades: this.stats.successfulTrades,
      successRate,
      netProfit: this.stats.netProfit,
      config: this.config
    };
  }
}

module.exports = { FlashLoanBot };

if (require.main === module) {
  const bot = new FlashLoanBot();
  bot.start().catch(console.error);

  process.on('SIGINT', async () => {
    await bot.stop();
    process.exit(0);
  });
}
