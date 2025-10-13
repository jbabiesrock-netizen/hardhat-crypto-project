require('dotenv').config();
const { ethers } = require('ethers');
const EventEmitter = require('events');
const { createProvider } = require('./utils/provider');
const { UniswapHelper } = require('./uniswap-helper');

const FLASH_LOAN_LIQUIDATOR_ABI = [
  {
    "inputs": [
      {"internalType": "address", "name": "_aavePool", "type": "address"},
      {"internalType": "address", "name": "_uniswapRouter", "type": "address"}
    ],
    "stateMutability": "nonpayable",
    "type": "constructor"
  },
  {
    "inputs": [
      {"internalType": "address", "name": "borrower", "type": "address"},
      {"internalType": "address", "name": "collateralAsset", "type": "address"},
      {"internalType": "address", "name": "debtAsset", "type": "address"},
      {"internalType": "uint256", "name": "debtToCover", "type": "uint256"},
      {"internalType": "address", "name": "uniswapPool", "type": "address"},
      {"internalType": "uint24", "name": "swapFee", "type": "uint24"}
    ],
    "name": "executeFlashLiquidation",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "anonymous": false,
    "inputs": [
      {"indexed": true, "internalType": "address", "name": "borrower", "type": "address"},
      {"indexed": false, "internalType": "address", "name": "collateralAsset", "type": "address"},
      {"indexed": false, "internalType": "address", "name": "debtAsset", "type": "address"},
      {"indexed": false, "internalType": "uint256", "name": "debtToCover", "type": "uint256"},
      {"indexed": false, "internalType": "uint256", "name": "profit", "type": "uint256"}
    ],
    "name": "LiquidationExecuted",
    "type": "event"
  },
  {
    "inputs": [
      {"internalType": "address", "name": "token", "type": "address"},
      {"internalType": "uint256", "name": "amount", "type": "uint256"}
    ],
    "name": "withdrawToken",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  }
];

class FlashLoanBot extends EventEmitter {
  constructor(config = {}) {
    super();
    
    this.config = {
      minProfitThreshold: config.minProfitThreshold || 10,
      maxGasCost: config.maxGasCost || 5,
      scanInterval: config.scanInterval || 15000,
      contractAddress: config.contractAddress || process.env.FLASH_LOAN_LIQUIDATOR_ADDRESS,
      ...config
    };

    this.provider = createProvider();
    this.wallet = new ethers.Wallet(process.env.PRIVATE_KEY || '', this.provider);
    this.uniswapHelper = new UniswapHelper(this.provider);
    
    if (this.config.contractAddress) {
      this.contract = new ethers.Contract(
        this.config.contractAddress,
        FLASH_LOAN_LIQUIDATOR_ABI,
        this.wallet
      );
    }

    this.isRunning = false;
    this.startTime = Date.now();
    this.stats = {
      totalScans: 0,
      totalOpportunities: 0,
      executedTrades: 0,
      successfulTrades: 0,
      netProfit: 0
    };

    if (this.contract) {
      this.contract.on('LiquidationExecuted', (borrower, collateralAsset, debtAsset, debtToCover, profit) => {
        const profitUSD = parseFloat(ethers.formatUnits(profit, 6));
        this.stats.successfulTrades++;
        this.stats.netProfit += profitUSD;
        this.emit('liquidation', {
          borrower,
          collateralAsset,
          debtAsset,
          debtToCover: ethers.formatUnits(debtToCover, 6),
          profit: profitUSD
        });
        this.log('success', `Flash loan liquidation executed! Profit: $${profitUSD.toFixed(2)} | Borrower: ${borrower.substring(0, 10)}...`);
      });
    }
  }

  log(level, message) {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] [FLASH-LOAN] [${level.toUpperCase()}] ${message}`);
    this.emit('log', message);
  }

  async initialize() {
    try {
      this.log('info', 'Initializing Flash Loan Bot...');
      
      const address = await this.wallet.getAddress();
      const balance = await this.provider.getBalance(address);
      
      this.log('info', `Wallet: ${address}`);
      this.log('info', `Balance: ${ethers.utils.formatEther(balance)} MATIC`);
      
      if (!this.config.contractAddress) {
        this.log('warn', 'No FlashLoanLiquidator contract address configured');
        return false;
      }

      const code = await this.provider.getCode(this.config.contractAddress);
      if (code === '0x') {
        this.log('error', 'FlashLoanLiquidator contract not deployed');
        return false;
      }

      this.log('info', `Contract verified at: ${this.config.contractAddress}`);
      return true;
    } catch (error) {
      this.log('error', `Initialization failed: ${error.message}`);
      return false;
    }
  }
  async start() {
    const initialized = await this.initialize();
    const subgraphUrl = 'https://polygon-mainnet.graph.messari.io/subgraphs/name/aave/protocol-v3';
    if (!initialized) {
      this.log('error', 'Cannot start - initialization failed');
      return;
    }

    this.isRunning = true;
    this.startTime = Date.now();
    this.log('info', 'Flash Loan Bot started');

    this.scanIntervalHandle = setInterval(() => {
      if (this.isRunning) this.scanForFlashLoanOpportunities();
    }, this.config.scanInterval);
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
    if (!this.isRunning) return;
    this.stats.totalScans++;
    
    try {
      this.log('info', `Scanning for flash loan opportunities (scan #${this.stats.totalScans})...`);
      
      const subgraphUrl = 'https://api.thegraph.com/subgraphs/name/aave/protocol-v3-polygon';
      const query = `{
        users(where: { healthFactor_lt: "1.0", totalDebtUSD_gt: "100" }, first: 10, orderBy: healthFactor, orderDirection: asc) {
          id
          healthFactor
          totalDebtUSD
          totalCollateralUSD
          reserves {
            currentATokenBalance
            currentTotalDebt
            reserve {
              symbol
              underlyingAsset
              decimals
            }
          }
        }
      }`;

      const response = await fetch(subgraphUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query })
      });

      const { data, errors } = await response.json();

      if (errors) {
        throw new Error(`Subgraph errors: ${JSON.stringify(errors)}`);
      }

      if (!data || !data.users || data.users.length === 0) {
        this.log('info', 'No liquidatable positions found');
        return;
      }

      this.log('info', `Found ${data.users.length} potential targets with HF < 1.0`);

      for (const user of data.users) {
        await this.evaluateAndExecuteOpportunity(user);
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    } catch (error) {
      this.log('error', `Scan error: ${error.message}`);
    }
  }

  async evaluateAndExecuteOpportunity(user) {
    try {
      const hf = parseFloat(user.healthFactor);
      if (hf >= 0.98) return;

      let debtReserve = null;
      let collateralReserve = null;
      let maxDebt = 0;
      let maxCollateral = 0;

      for (const reserve of user.reserves) {
        const debt = parseFloat(reserve.currentTotalDebt);
        const collateral = parseFloat(reserve.currentATokenBalance);
        if (debt > maxDebt) {
          maxDebt = debt;
          debtReserve = reserve;
        }
        if (collateral > maxCollateral) {
          maxCollateral = collateral;
          collateralReserve = reserve;
        }
      }

      if (!debtReserve || !collateralReserve) {
        this.log('warn', `No debt/collateral found for ${user.id.substring(0, 10)}...`);
        return;
      }

      const debtAsset = debtReserve.reserve.underlyingAsset;
      const collateralAsset = collateralReserve.reserve.underlyingAsset;
      const debtDecimals = parseInt(debtReserve.reserve.decimals);

      const totalDebtUSD = parseFloat(user.totalDebtUSD);
      const debtToCoverUSD = Math.min(totalDebtUSD * 0.5, 500);
      const debtToCover = ethers.utils.parseUnits(debtToCoverUSD.toFixed(debtDecimals), debtDecimals);

      const aaveBonus = debtToCoverUSD * 0.05;
      const flashLoanFee = debtToCoverUSD * 0.0009;
      const estimatedGas = 3;
      let estimatedProfit = aaveBonus - flashLoanFee - estimatedGas;

      if (collateralAsset.toLowerCase() !== debtAsset.toLowerCase()) {
        const pool = await this.uniswapHelper.findBestPool(collateralAsset, debtAsset);
        if (!pool || pool.liquidity === 0n) {
          this.log('warn', `No Uniswap pool for ${debtReserve.reserve.symbol} -> ${collateralReserve.reserve.symbol}`);
          return;
        }
        estimatedProfit -= debtToCoverUSD * 0.01;
      }

      if (estimatedProfit < this.config.minProfitThreshold) {
        this.log('info', `Below threshold: ${user.id.substring(0, 10)}... Profit: $${estimatedProfit.toFixed(2)}`);
        return;
      }

      this.stats.totalOpportunities++;
      this.log('info', `OPPORTUNITY! Borrower: ${user.id.substring(0, 10)}... HF: ${hf.toFixed(4)} | Profit: $${estimatedProfit.toFixed(2)}`);

      await this.executeFlashLoanLiquidation(user.id, collateralAsset, debtAsset, debtToCover);
    } catch (error) {
      this.log('error', `Error evaluating opportunity: ${error.message}`);
    }
  }

  async executeFlashLoanLiquidation(borrower, collateralAsset, debtAsset, debtToCover) {
    try {
      this.log('info', `Executing flash loan liquidation for ${borrower.substring(0, 10)}...`);

      const pool = await this.uniswapHelper.findBestPool(collateralAsset, debtAsset);
      const uniswapFee = pool ? pool.fee : 3000;

      const feeData = await this.provider.getFeeData();
      const gasPrice = feeData.gasPrice || ethers.utils.parseUnits('50', 'gwei');
      const estimatedGasUSD = parseFloat(ethers.formatUnits(gasPrice * 500000n, 18)) * 1500;

      if (estimatedGasUSD > this.config.maxGasCost) {
        this.log('warn', `Gas too high: $${estimatedGasUSD.toFixed(2)}`);
        return;
      }

      const tx = await this.contract.executeFlashLoanLiquidation(
        borrower,
        collateralAsset,
        debtAsset,
        debtToCover,
        uniswapFee,
        {
          gasLimit: 800000,
          maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.utils.parseUnits('30', 'gwei'),
          maxFeePerGas: feeData.maxFeePerGas || ethers.utils.parseUnits('100', 'gwei')
        }
      );

      this.stats.executedTrades++;
      this.log('info', `Transaction sent: ${tx.hash}`);

      const receipt = await tx.wait();
      if (receipt.status === 1) {
        this.log('success', `Flash loan liquidation successful! TX: ${tx.hash}`);
      } else {
        this.log('error', `Transaction reverted: ${tx.hash}`);
      }
    } catch (error) {
      this.log('error', `Execution failed: ${error.message}`);
    }
  }

  getStatus() {
    const uptime = Date.now() - this.startTime;
    const successRate = this.stats.executedTrades > 0 
      ? (this.stats.successfulTrades / this.stats.executedTrades) * 100 
      : 0;

    return {
      isRunning: this.isRunning,
      uptime,
      totalScans: this.stats.totalScans,
      totalOpportunities: this.stats.totalOpportunities,
      executedTrades: this.stats.executedTrades,
      successfulTrades: this.stats.successfulTrades,
      successRate: successRate.toFixed(2),
      netProfit: this.stats.netProfit.toFixed(2),
      config: this.config

   class FlashLoanBot {
         constructor(config) {
    this.isRunning = false;
    this.config = config;
  }
  async start() { this.isRunning = true; console.log('FlashLoanBot started'); }
  async stop() { this.isRunning = false; console.log('FlashLoanBot stopped'); }
  getStatus() { return { isRunning: this.isRunning }; }
}
module.exports = { FlashLoanBot };

if (require.main === module) {
  const bot = new FlashLoanBot();
  bot.on('log', (msg) => console.log(msg));
  bot.on('liquidation', (data) => {
    console.log(`Flash Loan Liquidation: ${JSON.stringify(data, >
  });
  bot.start().catch(console.error);
  process.on('SIGINT', async () => {
    await bot.stop();
    process.exit(0);
  });
}

    };
  }
}

module.exports = { FlashLoanBot };

