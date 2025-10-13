const express = require('express');
const path = require('path');
const http = require('http');
const WebSocket = require('ws');
const fs = require('fs');
const { ethers } = require('ethers');
require('dotenv').config();

// ============================================
// LOGGING SYSTEM - Persistent File Logging
// ============================================
class LogManager {
  constructor() {
    this.logsDir = path.join(__dirname, 'logs');
    this.currentDate = new Date().toISOString().split('T')[0];
    this.logFiles = {};
    
    // Create logs directory
    if (!fs.existsSync(this.logsDir)) {
      fs.mkdirSync(this.logsDir, { recursive: true });
    }
    
    // Create separate log files for each bot
    const bots = ['jit', 'poly', 'liquidation', 'flashLoan', 'mev', 'yield', 'arbitrage', 'server'];
    bots.forEach(bot => {
      const logPath = path.join(this.logsDir, `${bot}-${this.currentDate}.log`);
      this.logFiles[bot] = logPath;
      
      // Create file with header if it doesn't exist
      if (!fs.existsSync(logPath)) {
        fs.writeFileSync(logPath, `=== ${bot.toUpperCase()} BOT LOG - ${this.currentDate} ===\n\n`);
      }
    });
    
    // Consolidated log file
    this.consolidatedLog = path.join(this.logsDir, `all-bots-${this.currentDate}.log`);
    if (!fs.existsSync(this.consolidatedLog)) {
      fs.writeFileSync(this.consolidatedLog, `=== ALL BOTS CONSOLIDATED LOG - ${this.currentDate} ===\n\n`);
    }
  }
  
  log(bot, message, level = 'INFO') {
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] [${level}] ${message}\n`;
    
    // Write to bot-specific log
    if (this.logFiles[bot]) {
      fs.appendFileSync(this.logFiles[bot], logEntry);
    }
    
    // Write to consolidated log
    fs.appendFileSync(this.consolidatedLog, `[${bot.toUpperCase()}] ${logEntry}`);
    
    // Console output
    console.log(`[${bot}] ${message}`);
  }
  
  error(bot, message, error) {
    const errorDetails = error ? `\nError: ${error.message}\nStack: ${error.stack}` : '';
    this.log(bot, `${message}${errorDetails}`, 'ERROR');
  }
  
  trade(bot, data) {
    const tradeLog = `TRADE: ${JSON.stringify(data, null, 2)}`;
    this.log(bot, tradeLog, 'TRADE');
  }
  
  liquidation(bot, data) {
    const liqLog = `LIQUIDATION: TxHash: ${data.txHash}, Profit: ${data.profit}`;
    this.log(bot, liqLog, 'LIQUIDATION');
  }
  
  // Get recent logs for dashboard
  getRecentLogs(bot, lines = 50) {
    const logPath = this.logFiles[bot];
    if (!logPath || !fs.existsSync(logPath)) {
      return [];
    }
    
    try {
      const content = fs.readFileSync(logPath, 'utf-8');
      const allLines = content.split('\n').filter(line => line.trim());
      return allLines.slice(-lines);
    } catch (e) {
      console.error(`Failed to read logs for ${bot}:`, e);
      return [];
    }
  }
  
  // Archive old logs (run daily)
  archiveOldLogs() {
    const archiveDir = path.join(this.logsDir, 'archive');
    if (!fs.existsSync(archiveDir)) {
      fs.mkdirSync(archiveDir, { recursive: true });
    }
    
    const files = fs.readdirSync(this.logsDir);
    files.forEach(file => {
      if (file.endsWith('.log') && !file.includes(this.currentDate)) {
        const oldPath = path.join(this.logsDir, file);
        const newPath = path.join(archiveDir, file);
        try {
          fs.renameSync(oldPath, newPath);
          console.log(`Archived old log: ${file}`);
        } catch (e) {
          console.error(`Failed to archive ${file}:`, e);
        }
      }
    });
  }
}

const logger = new LogManager();

// ============================================
// STATISTICS TRACKER
// ============================================
class StatsTracker {
  constructor() {
    this.statsFile = path.join(__dirname, 'logs', 'stats.json');
    this.stats = this.loadStats();
    
    // Auto-save every 5 minutes
    setInterval(() => this.saveStats(), 5 * 60 * 1000);
  }
  
  loadStats() {
    if (fs.existsSync(this.statsFile)) {
      try {
        return JSON.parse(fs.readFileSync(this.statsFile, 'utf-8'));
      } catch (e) {
        logger.error('server', 'Failed to load stats', e);
      }
    }
    
    return {
      jit: { swapsDetected: 0, liquidityProvided: 0, feesEarned: 0, gasSpent: 0, netProfit: 0 },
      poly: { totalTrades: 0, successfulTrades: 0, totalProfit: 0, totalLoss: 0, netProfit: 0 },
      liquidation: { totalScans: 0, targetsFound: 0, liquidations: 0, netProfit: 0 },
      flashLoan: { totalScans: 0, opportunities: 0, executed: 0, successful: 0, netProfit: 0 },
      mev: { totalScans: 0, opportunities: 0, successful: 0, netProfit: 0, gasSpent: 0 },
      yield: { positions: 0, deposited: 0, earned: 0, rebalances: 0 },
      arbitrage: { opportunities: 0, trades: 0, successful: 0, failed: 0, netProfit: 0, gasSpent: 0 },
      lastUpdated: new Date().toISOString()
    };
  }
  
  saveStats() {
    this.stats.lastUpdated = new Date().toISOString();
    try {
      fs.writeFileSync(this.statsFile, JSON.stringify(this.stats, null, 2));
      logger.log('server', 'Stats saved to disk');
    } catch (e) {
      logger.error('server', 'Failed to save stats', e);
    }
  }
  
  update(bot, field, value) {
    if (this.stats[bot]) {
      if (typeof value === 'number') {
        this.stats[bot][field] = (this.stats[bot][field] || 0) + value;
      } else {
        this.stats[bot][field] = value;
      }
      this.saveStats(); // Save on update for persistence
    }
  }
  
  get(bot) {
    return this.stats[bot] || {};
  }
  
  getAggregated() {
    const agg = {
      totalProfit: 0,
      totalScans: 0,
      successfulTrades: 0,
      failedTrades: 0,
      totalLiquidations: 0,
      gasSpent: 0
    };
    
    Object.values(this.stats).forEach(botStats => {
      agg.totalProfit += botStats.netProfit || 0;
      agg.totalScans += botStats.totalScans || botStats.swapsDetected || 0;
      agg.successfulTrades += botStats.successfulTrades || botStats.successful || botStats.liquidityProvided || 0;
      agg.failedTrades += botStats.failedTrades || botStats.failed || 0;
      agg.totalLiquidations += botStats.liquidations || 0;
      agg.gasSpent += botStats.gasSpent || 0;
    });
    
    return agg;
  }
}

const statsTracker = new StatsTracker();

// ============================================
// RPC HEALTH MONITORING
// ============================================
let RPCHealthMonitor;
try {
  RPCHealthMonitor = require('./utils/rpc-health-monitor').RPCHealthMonitor;
} catch (e) {
  // Fallback if module missing
  class RPCHealthMonitorFallback {
    constructor(primary, backup, logger) {
      this.primary = primary;
      this.backup = backup;
      this.logger = logger;
      this.status = { healthy: true, lastCheck: Date.now() };
    }
    async checkHealth() {
      return { latency: 0, healthy: true };
    }
    startMonitoring() {}
    getStatus() { return this.status; }
  }
  RPCHealthMonitor = RPCHealthMonitorFallback;
}

const rpcMonitor = new RPCHealthMonitor(
  process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com',
  process.env.POLYGON_RPC_BACKUP || null,
  logger
);

// Start monitoring RPC health every 60s
rpcMonitor.startMonitoring(60000);

// ============================================
// SHARED CONFIG
// ============================================
const SHARED_CONFIG = {
  rpcUrl: process.env.POLYGON_RPC_URL || 'https://polygon-mainnet.infura.io/v3/a0f83c9e10c34c9781c4034c7c3f2674', // Your Infura
  backupRpcUrl: process.env.POLYGON_RPC_BACKUP || 'https://polygon-rpc.com',
  wsUrl: process.env.POLYGON_WS_URL || null, // Disabled to avoid errors; set if needed
  privateKey: process.env.PRIVATE_KEY,
  minProfitThreshold: parseFloat(process.env.MIN_PROFIT_THRESHOLD || '0.0001'), // Lowered as per past work
  minApy: parseFloat(process.env.MIN_APY || '15'),
  flashLoanContract: process.env.FLASH_LOAN_LIQUIDATOR_ADDRESS || '0x794a61358D6845594F94dc1DB02A252b5b4814aD', // Aave Pool V3 Polygon
  slippageTolerance: parseFloat(process.env.SLIPPAGE_TOLERANCE || '0.5'), // 0.5%
  maxGasPrice: ethers.parseUnits(process.env.MAX_GAS_PRICE || '300', 'gwei'),
  retryAttempts: parseInt(process.env.RETRY_ATTEMPTS || '2'),
  retryDelay: parseInt(process.env.RETRY_DELAY || '2000')
};

// Validate critical config
if (!SHARED_CONFIG.privateKey) {
  logger.error('server', 'PRIVATE_KEY missing in .env - cannot start bots');
  process.exit(1);
}

if (!SHARED_CONFIG.rpcUrl) {
  logger.error('server', 'POLYGON_RPC_URL missing in .env - cannot connect to blockchain');
  process.exit(1);
}

logger.log('server', `RPC URL: ${SHARED_CONFIG.rpcUrl}`);
logger.log('server', `WS URL: ${SHARED_CONFIG.wsUrl || 'Disabled (HTTP polling)'}`);
logger.log('server', `Min Profit Threshold: ${SHARED_CONFIG.minProfitThreshold}`);

// ============================================
// LOAD BOT MODULES
// ============================================
let PolygonScalperBot, LiquidationBot, FlashLoanBot, MEVBot, YieldFarmingBot, ArbitrageBot, JITLiquidityBot;

try {
  logger.log('server', 'Loading bot modules...');
  
  const polyModule = require('./live-poly-bot.cjs');
  PolygonScalperBot = polyModule.PolygonScalperBot;
  
  const liqModule = require('./live-liquidation-bot.cjs');
  LiquidationBot = liqModule.LiquidationBot;
  
  const flashModule = require('./flash-loan-bot-integrated.js');
  FlashLoanBot = flashModule.FlashLoanBot;
  
  const mevModule = require('./mev-bot.js');
  MEVBot = mevModule.MEVBot;
  
  const yieldModule = require('./yield-farming-bot.js');
  YieldFarmingBot = yieldModule.YieldFarmingBot;
  
  const arbModule = require('./arbitrage-bot.js');
  ArbitrageBot = arbModule.ArbitrageBot;
  
  const jitModule = require('./jit-liquidity-bot.js');
  JITLiquidityBot = jitModule.JITLiquidityBot;
  
  logger.log('server', '✅ All bot modules loaded successfully');
} catch (error) {
  logger.error('server', 'Failed to load one or more bot modules', error);
  // Don't exit - continue with available bots
}

// ============================================
// EXPRESS & WEBSOCKET SETUP
// ============================================
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json({ limit: '10mb' })); // Increase limit for logs

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// API: Get logs for a specific bot
app.get('/api/logs/:bot', (req, res) => {
  const { bot } = req.params;
  const lines = parseInt(req.query.lines) || 100;
  
  try {
    const logs = logger.getRecentLogs(bot, lines);
    res.json({ bot, logs, totalLines: logs.length });
  } catch (error) {
    logger.error('server', `Failed to get logs for ${bot}`, error);
    res.status(500).json({ error: error.message });
  }
});

// API: Get deployment info
app.get('/api/deployment/:network', (req, res) => {
  const network = req.params.network;
  const deploymentsDir = path.resolve(__dirname, 'deployments');
  
  if (!fs.existsSync(deploymentsDir)) {
    return res.status(404).json({ error: 'Deployments directory not found' });
  }
  
  const files = fs.readdirSync(deploymentsDir)
    .filter(f => f.startsWith(`deployment-${network}`))
    .sort((a, b) => b.localeCompare(a)); // Newest first
    
  if (files.length === 0) {
    return res.status(404).json({ error: `No deployment files found for network ${network}` });
  }
  
  const latestFile = files[0];
  const filePath = path.join(deploymentsDir, latestFile);
  const data = fs.readFileSync(filePath, 'utf-8');
  
  try {
    const deploymentInfo = JSON.parse(data);
    res.json({ network, file: latestFile, data: deploymentInfo });
  } catch (error) {
    logger.error('server', `Failed to parse deployment file ${latestFile}`, error);
    res.status(500).json({ error: `Failed to parse deployment file: ${error.message}` });
  }
});

// API: Get bot statuses with persistent stats
app.get('/api/status', (req, res) => {
  try {
    const status = {};
    
    // For each bot, merge persistent stats with live status
    const botNames = ['poly', 'liquidation', 'flashLoan', 'mev', 'yield', 'arbitrage', 'jit'];
    botNames.forEach(name => {
      if (bots[name]) {
        const botStatus = bots[name].getStatus ? bots[name].getStatus() : { isRunning: bots[name].isRunning || false };
        const persistentStats = statsTracker.get(name);
        
        // Merge: persistent first, overlay live (preserve numbers from persistent)
        status[name] = { ...persistentStats };
        Object.entries(botStatus).forEach(([key, value]) => {
          if (key === 'isRunning' || typeof value !== 'number') {
            status[name][key] = value;
          }
          // Numbers stay from persistent (accumulated)
        });
      } else {
        // Bot not loaded
        status[name] = { isRunning: false, error: 'Module not loaded', ...statsTracker.get(name
