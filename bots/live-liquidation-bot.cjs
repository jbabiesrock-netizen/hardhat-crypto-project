const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const fs = require('fs');
const axios = require('axios');
const { createProvider } = require('./utils/provider');
require('dotenv').config();

const DRY_RUN = process.env.DRY_RUN === 'true';

const config = {
  privateKey: process.env.PRIVATE_KEY,
  contracts: {
    aavePool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD' // Aave V3 Pool (Polygon)
  },
  minProfitThreshold: parseFloat(process.env.MIN_PROFIT_THRESHOLD || '10'),
  rpcUrl: process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com',
  wsUrl: process.env.POLYGON_WS_URL,
  subgraphUrl: 'https://api.thegraph.com/subgraphs/name/aave/protocol-v3-polygon'
};

const IPoolABI = [
  // Fixed fragment name (removed space)
  "function getUserAccountData(address user) external view returns (uint256 totalCollateralBase, uint256 totalDebtBase, uint256 availableBorrowsBase, uint256 currentLiquidationThreshold, uint256 ltv, uint256 healthFactor)"
];

const liquidationAbi = [
  "function liquidationCall(address collateralAsset, address debtAsset, address user, uint256 debtToCover, bool receiveAToken) external"
];

class LiquidationBot extends EventEmitter {
  constructor() {
    super();
    this.provider = createProvider(config.rpcUrl, config.wsUrl);
    this.wallet = new ethers.Wallet(config.privateKey, this.provider);
    this.aavePool = new ethers.Contract(config.contracts.aavePool, IPoolABI, this.provider);
    this.liquidationContract = new ethers.Contract(config.contracts.aavePool, liquidationAbi, this.wallet);
    this.running = false;
    this.liquidationTargets = [];
    this.totalScans = 0;
    this.successfulTrades = 0;
    this.failedTrades = 0;
    this.netProfit = 0;
    this.lastError = null;
    this.borrowers = [];
    this.loadBorrowers();
    this.setupEventListeners();
  }

  async loadBorrowers() {
    try {
      const query = `
        query GetUsers {
          users(first: 100, where: { healthFactor_lt: "1000000000000000000" }) {
            id
            totalCollateralBase
            totalDebtBase
            healthFactor
          }
        }
      `;
      const response = await axios.post(config.subgraphUrl, { query });
      this.borrowers = response.data.data.users.map(u => u.id);
      this.emit('log', `Loaded ${this.borrowers.length} real borrowers from Aave subgraph`);
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `Subgraph load failed: ${error.message}.`);
      this.borrowers = [];
    }
  }

  setupEventListeners() {
    const poolAbi = [
      'event Borrow(address indexed reserve, address indexed user, address indexed onBehalfOf, uint256 amount, uint256 borrowRateMode, uint256 borrowRate, uint16 referral)'
    ];
    const pool = new ethers.Contract(config.contracts.aavePool, poolAbi, this.provider);
    if (this.provider._isProvider && this.provider.connection && this.provider.connection.url.includes('wss')) {
      pool.on('Borrow', async (reserve, user) => {
        if (!this.borrowers.includes(user)) {
          this.borrowers.push(user);
        }
        this.emit('log', `Real Borrow event: User ${user} borrowed from ${reserve}`);
        await this.checkLiquidation(user);
      });
      this.emit('log', 'Listening for real Aave Borrow events via WebSocket');
    } else {
      this.emit('log', 'HTTP provider used: Starting polling for Borrow events');
      this.startPollingEvents(pool);
    }
    this.provider.on('error', (error) => {
      this.lastError = error.message;
      this.emit('log', `Provider error: ${error.message}. Reconnecting...`);
      this.provider = createProvider(config.rpcUrl, config.wsUrl);
    });
  }

  async startPollingEvents(pool) {
    setInterval(async () => {
      if (!this.running) return;
      try {
        const filter = pool.filters.Borrow();
        const currentBlock = await this.provider.getBlockNumber();
        const events = await pool.queryFilter(filter, currentBlock - 100, currentBlock);
        for (const event of events) {
          const user = event.args.user;
          if (!this.borrowers.includes(user)) {
            this.borrowers.push(user);
          }
          await this.checkLiquidation(user);
        }
      } catch (error) {
        this.lastError = error.message;
        this.emit('log', `Event polling error: ${error.message}`);
      }
    }, 30000);
  }

  async start() {
    if (this.running) {
      this.emit('log', 'LiquidationBot already running');
      return;
    }
    this.running = true;
    this.emit('log', 'Starting LiquidationBot with real Aave queries...');
    try {
      if (!this.wallet && !DRY_RUN) {
        throw new Error('Wallet required for live liquidations. Set DRY_RUN=true.');
      }
      const balance = await this.provider.getBalance(this.wallet.address);
      this.emit('log', `Wallet: ${this.wallet.address}, Balance: ${ethers.formatEther(balance)} MATIC`);
      if (parseFloat(ethers.formatEther(balance)) < 0.1 && !DRY_RUN) {
        throw new Error('Insufficient balance for liquidations');
      }
      setInterval(() => {
        if (this.running) this.scanForTargets();
      }, 30000);
      await this.scanForTargets();
      this.emit('update', this.getStatus());
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `Failed to start: ${error.message}`);
      this.running = false;
      this.emit('update', this.getStatus());
      throw error;
    }
  }

  async scanForTargets() {
    if (!this.running) return;
    this.totalScans++;
    this.emit('log', `🔍 Scanning ${this.borrowers.length} real borrowers (Scan #${this.totalScans})`);
    try {
      const recentBorrowers = this.borrowers.slice(-20);
      for (const borrower of recentBorrowers) {
        await this.checkLiquidation(borrower);
      }
      this.saveTargets();
      this.emit('update', this.getStatus());
    } catch (error) {
      this.lastError = error.message;
      this.emit('log', `Scan failed: ${error.message}`);
    }
  }

  async checkLiquidation(borrower) {
    try {
      const userData = await this.aavePool.getUserAccountData(borrower);
      const [, , , liquidationThreshold, , healthFactor] = userData;
      const hf = parseFloat(ethers.formatUnits(healthFactor, 18));
      if (hf < 1.0) {
        const collateralBase = parseFloat(ethers.formatUnits(userData[0], 18));
        const potentialProfit = collateralBase * parseFloat(ethers.formatUnits(liquidationThreshold, 18)) * 0.05;
        if (potentialProfit > config.minProfitThreshold) {
          const target = {
            borrower,
            healthFactor: hf,
            potentialProfit,
            debtAsset: process.env.DEBT_ASSET || '0xc2132D05D31c914a87C6611C10748AEb04B58e8F', // USDC
            collateralAsset: process.env.COLLATERAL_ASSET || '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270' // WMATIC
          };
          if (!this.liquidationTargets.some(t => t.borrower === borrower)) {
            this.liquidationTargets.push(target);
            this.emit('log', `🎯 Real liquidation opportunity: ${borrower} (HF: ${hf.toFixed(4)}, Profit: $${potentialProfit.toFixed(2)})`);
            await this.executeLiquidation(target);
          }
        }
      }
    } catch {
      // User may have no position or revert; safely ignore
    }
  }

  async executeLiquidation(target) {
    try {
      const debtToCover = ethers.parseUnits((target.potentialProfit * 10).toString(), 6); 
      if (DRY_RUN) {
        this.successfulTrades++;
        this.netProfit += target.potentialProfit;
        this.emit('log', `DRY_RUN: Would liquidate ${target.borrower} for $${target.potentialProfit.toFixed(2)} profit`);
        this.emit('liquidation', { borrower: target.borrower, profit: target.potentialProfit, dryRun: true });
        return;
      }
      const gasEstimate = await this.liquidationContract.liquidationCall.estimateGas(
        target.collateralAsset,
        target.debtAsset,
        target.borrower,
        debtToCover,
        false
      );
      const feeData = await this.provider.getFeeData();
      if (parseInt(feeData.gasPrice || 0) > 100 * 1e9) {
        this.emit('log', `Skipping: Gas too high (${ethers.formatUnits(feeData.gasPrice || 0, 'gwei')} gwei)`);
        return;
      }
      const tx = await this.liquidationContract.liquidationCall(
        target.collateralAsset,
        target.debtAsset,
        target.borrower,
        debtToCover,
        false,
        { gasLimit: gasEstimate * 12n / 10n }
      );
      const receipt = await tx.wait();
      this.successfulTrades++;
      this.netProfit += target.potentialProfit;
      this.emit('log', `✅ Real liquidation executed: Tx ${receipt.hash}, Profit: $${target.potentialProfit.toFixed(2)}`);
      this.emit('liquidation', { txHash: receipt.hash, profit: target.potentialProfit, borrower: target.borrower });
      this.emit('update', this.getStatus());
    } catch (error) {
      this.failedTrades++;
      this.lastError = error.message;
      this.emit('log', `❌ Liquidation failed for ${target.borrower}: ${error.message}`);
    }
  }

  saveTargets() {
    try {
      fs.writeFileSync('./liquidation-targets.json', JSON.stringify(this.liquidationTargets, null, 2));
    } catch (error) {
      this.emit('log', `Save targets failed: ${error.message}`);
    }
  }

  async stop() {
    if (!this.running) {
      this.emit('log', 'LiquidationBot not running');
      return;
    }
    this.running = false;
    this.emit('log', 'LiquidationBot stopped');
    this.emit('update', this.getStatus());
  }

  getStatus() {
    return {
      isRunning: this.running,
      totalScans: this.totalScans,
      netProfit: this.netProfit,
      successfulTrades: this.successfulTrades,
      failedTrades: this.failedTrades,
      targets: this.liquidationTargets.length,
      borrowers: this.borrowers.length,
      lastError: this.lastError || null
    };
  }
}

module.exports = { LiquidationBot };
