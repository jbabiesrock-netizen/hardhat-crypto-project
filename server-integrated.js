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
    
    const content = fs.readFileSync(logPath, 'utf-8');
    const allLines = content.split('\n').filter(line => line.trim());
    return allLines.slice(-lines);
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
        fs.renameSync(oldPath, newPath);
        console.log(`Archived old log: ${file}`);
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
    fs.writeFileSync(this.statsFile, JSON.stringify(this.stats, null, 2));
    logger.log('server', 'Stats saved to disk');
  }
  
  update(bot, field, value) {
    if (this.stats[bot]) {
      if (typeof value === 'number') {
        this.stats[bot][field] = (this.stats[bot][field] || 0) + value;
      } else {
        this.stats[bot][field] = value;
      }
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
      // Profit
      agg.totalProfit += botStats.netProfit || 0;
      
      // Scans
      agg.totalScans += botStats.totalScans || botStats.swapsDetected || 0;
      
      // Successful trades
      agg.successfulTrades += botStats.successfulTrades || botStats.successful || botStats.liquidityProvided || 0;
      
      // Failed trades
      agg.failedTrades += botStats.failedTrades || botStats.failed || 0;
      
      // Liquidations
      agg.totalLiquidations += botStats.liquidations || 0;
      
      // Gas spent
      agg.gasSpent += botStats.gasSpent || 0;
    });
    
    return agg;
  }
}

const statsTracker = new StatsTracker();

// ============================================
// RPC HEALTH MONITORING
// ============================================
const { RPCHealthMonitor } = require('./utils/rpc-health-monitor');

const rpcMonitor = new RPCHealthMonitor(
  process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com',
  process.env.POLYGON_RPC_BACKUP || null,
  logger
);

// Start monitoring RPC health every minute
rpcMonitor.startMonitoring(60000);

// ============================================
// SHARED CONFIG
// ============================================
const SHARED_CONFIG = {
  rpcUrl: process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com',
  backupRpcUrl: process.env.POLYGON_RPC_BACKUP || 'https://polygon-rpc.com',
  wsUrl: null, // Disabled to avoid rate limit errors - use HTTP polling instead
  privateKey: process.env.PRIVATE_KEY,
  minProfitThreshold: parseFloat(process.env.MIN_PROFIT_THRESHOLD || '0.01'), // Increased from 0.005
  minApy: parseFloat(process.env.MIN_APY || '15'), // Increased from 10
  flashLoanContract: process.env.FLASH_LOAN_LIQUIDATOR_ADDRESS || '0xae4F526BD130858fB5A5F96da0A89f69cC561A44',
  slippageTolerance: parseFloat(process.env.SLIPPAGE_TOLERANCE || '0.5'), // 0.5% default
  maxGasPrice: ethers.parseUnits(process.env.MAX_GAS_PRICE || '300', 'gwei'),
  retryAttempts: parseInt(process.env.RETRY_ATTEMPTS || '2'), // Reduced from 3
  retryDelay: parseInt(process.env.RETRY_DELAY || '2000') // 2 seconds
};

// Validate critical config
if (!SHARED_CONFIG.privateKey) {
  logger.error('server', 'PRIVATE_KEY missing in .env');
  process.exit(1);
}

logger.log('server', `RPC URL: ${SHARED_CONFIG.rpcUrl}`);
logger.log('server', `Backup RPC: ${SHARED_CONFIG.backupRpcUrl}`);
logger.log('server', `WS URL: ${SHARED_CONFIG.wsUrl}`);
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
  logger.error('server', 'Failed to load bot modules', error);
  process.exit(1);
}

// ============================================
// EXPRESS & WEBSOCKET SETUP
// ============================================
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// API: Get logs for a specific bot
app.get('/api/logs/:bot', (req, res) => {
  const { bot } = req.params;
  const lines = parseInt(req.query.lines) || 100;
  
  try {
    const logs = logger.getRecentLogs(bot, lines);
    res.json({ bot, logs });
  } catch (error) {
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
    .sort();
    
  if (files.length === 0) {
    return res.status(404).json({ error: `No deployment files found for network ${network}` });
  }
  
  const latestFile = files[files.length - 1];
  const data = fs.readFileSync(path.join(deploymentsDir, latestFile), 'utf-8');
  
  try {
    const deploymentInfo = JSON.parse(data);
    res.json(deploymentInfo);
  } catch (error) {
    res.status(500).json({ error: `Failed to parse deployment file: ${error.message}` });
  }
});

// API: Get bot statuses with persistent stats
app.get('/api/status', (req, res) => {
  try {
    const status = {};
    
    Object.entries(bots).forEach(([name, bot]) => {
      const botStatus = bot.getStatus ? bot.getStatus() : { isRunning: bot.isRunning || bot.running || false };
      const persistentStats = statsTracker.get(name);
      
      // Merge: persistent stats first, then overlay live status (but preserve accumulated numeric fields)
      status[name] = { ...persistentStats };
      
      // Only overlay non-numeric fields and isRunning from botStatus
      Object.entries(botStatus).forEach(([key, value]) => {
        if (key === 'isRunning' || typeof value !== 'number') {
          status[name][key] = value;
        } else if (persistentStats[key] === undefined) {
          // If persistent doesn't have this field, use bot's value
          status[name][key] = value;
        }
        // Otherwise keep persistent value (accumulated stats)
      });
    });
    
    // Add disabled bots with placeholder status
    if (process.env.DISABLE_JIT_BOT === 'true') {
      status.jit = {
        isRunning: false,
        disabled: true,
        message: 'Disabled via config',
        totalScans: 0,
        opportunities: 0,
        netProfit: 0
      };
    }
    
    if (process.env.DISABLE_MEV_BOT === 'true') {
      status.mev = {
        isRunning: false,
        disabled: true,
        message: 'Disabled via config',
        opportunities: 0,
        successful: 0,
        netProfit: 0
      };
    }
    
    status.aggregated = statsTracker.getAggregated();
    res.json(status);
  } catch (error) {
    logger.error('server', 'Failed to get bot statuses', error);
    res.status(500).json({ error: error.message });
  }
});

// API: Download log file
app.get('/api/download-log/:bot', (req, res) => {
  const { bot } = req.params;
  const logPath = logger.logFiles[bot];
  
  if (!logPath || !fs.existsSync(logPath)) {
    return res.status(404).json({ error: 'Log file not found' });
  }
  
  res.download(logPath);
});

// API: RPC Health Status
app.get('/api/rpc-health', async (req, res) => {
  try {
    const health = await rpcMonitor.checkHealth();
    const status = rpcMonitor.getStatus();
    res.json({ ...health, ...status });
  } catch (error) {
    logger.error('server', 'Failed to get RPC health', error);
    res.status(500).json({ error: error.message });
  }
});

// API: Wallet Balances
app.get('/api/wallet-balances', async (req, res) => {
  try {
    const provider = new ethers.JsonRpcProvider(SHARED_CONFIG.rpcUrl);
    const walletAddress = process.env.WALLET_ADDRESS;
    
    if (!walletAddress) {
      return res.status(400).json({ error: 'Wallet address not configured' });
    }
    
    // Token addresses on Polygon
    const tokens = {
      USDC: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', // Native USDC (not USDC.e)
      WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
      USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
      WPOL: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270'
    };
    
    const erc20Abi = ['function balanceOf(address) view returns (uint256)'];
    
    // Get POL balance
    const polBalance = await provider.getBalance(walletAddress);
    
    // Get token balances
    const balances = {
      address: walletAddress,
      POL: ethers.formatEther(polBalance),
      USDC: '0',
      WETH: '0',
      WPOL: '0'
    };
    
    for (const [symbol, address] of Object.entries(tokens)) {
      try {
        const contract = new ethers.Contract(address, erc20Abi, provider);
        const balance = await contract.balanceOf(walletAddress);
        
        if (symbol === 'USDC') {
          balances[symbol] = ethers.formatUnits(balance, 6);
        } else {
          balances[symbol] = ethers.formatEther(balance);
        }
      } catch (error) {
        logger.error('server', `Failed to get ${symbol} balance`, error);
      }
    }
    
    res.json(balances);
  } catch (error) {
    logger.error('server', 'Failed to get wallet balances', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// BOT INSTANCES
// ============================================
const bots = {};

try {
  logger.log('server', 'Initializing bot instances...');
  
  // Polygon Scalper with enhanced error handling (HTTP ONLY - no WebSocket)
  if (process.env.DISABLE_POLY_BOT !== 'true') {
    bots.poly = new PolygonScalperBot({
      rpcUrl: SHARED_CONFIG.rpcUrl,
      wsUrl: null, // Disabled to avoid rate limits
      slippageTolerance: SHARED_CONFIG.slippageTolerance,
      maxGasPrice: SHARED_CONFIG.maxGasPrice
    });
  } else {
    logger.log('server', '⚠️ Poly bot disabled (insufficient balance)');
  }
  
  bots.liquidation = new LiquidationBot();
  
  bots.flashLoan = new FlashLoanBot({
    minProfitThreshold: SHARED_CONFIG.minProfitThreshold * 1000,
    contractAddress: SHARED_CONFIG.flashLoanContract
  });
  
  if (process.env.DISABLE_MEV_BOT !== 'true') {
    bots.mev = new MEVBot({
      rpcUrl: SHARED_CONFIG.rpcUrl, // Use Alchemy
      wsUrl: null, // Disabled to avoid rate limits
      privateKey: SHARED_CONFIG.privateKey,
      minProfitThreshold: SHARED_CONFIG.minProfitThreshold
    });
  } else {
    logger.log('server', '⏭️  MEV bot disabled via DISABLE_MEV_BOT flag');
  }
  
  bots.yield = new YieldFarmingBot({
    rpcUrl: SHARED_CONFIG.rpcUrl, // Use Alchemy
    wsUrl: null, // Disabled to avoid rate limits
    minAPY: SHARED_CONFIG.minApy
  });
  
  if (process.env.DISABLE_ARBITRAGE_BOT !== 'true') {
    bots.arbitrage = new ArbitrageBot({
      rpcUrl: SHARED_CONFIG.rpcUrl, // Use Alchemy
      wsUrl: null, // Disabled to avoid rate limits
      privateKey: SHARED_CONFIG.privateKey,
      minProfitThreshold: ethers.parseEther(SHARED_CONFIG.minProfitThreshold.toString())
    });
  } else {
    logger.log('server', '⏭️  Arbitrage bot disabled via DISABLE_ARBITRAGE_BOT flag');
  }
  
  if (process.env.DISABLE_JIT_BOT !== 'true') {
    bots.jit = new JITLiquidityBot({
      rpcUrl: SHARED_CONFIG.rpcUrl, // Use Alchemy
      wsUrl: null, // Disabled to avoid rate limits
      privateKey: SHARED_CONFIG.privateKey,
      minSwapSize: ethers.parseEther('1'),
      liquidityMultiplier: 2,
      tickRange: 200,
      gasPriorityMultiplier: 2
    });
  } else {
    logger.log('server', '⏭️  JIT bot disabled via DISABLE_JIT_BOT flag');
  }
  
  logger.log('server', '✅ All bot instances initialized');
} catch (error) {
  logger.error('server', 'Failed to initialize bots', error);
  process.exit(1);
}

// ============================================
// WEBSOCKET CLIENTS
// ============================================
const clients = new Set();

function broadcast(data) {
  const json = JSON.stringify(data);
  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      try {
        client.send(json);
      } catch (e) {
        logger.error('server', 'Failed to send to client', e);
      }
    }
  }
}

// ============================================
// BOT EVENT LISTENERS
// ============================================
function setupBotListeners(bot, botName) {
  bot.on('log', (msg) => {
    logger.log(botName, msg);
    broadcast({ bot: botName, type: 'log', data: { message: msg } });
  });
  
  bot.on('update', (data) => {
    const status = data || (bot.getStatus ? bot.getStatus() : {});
    
    // Update persistent stats
    Object.entries(status).forEach(([key, value]) => {
      if (typeof value === 'number' && key !== 'isRunning') {
        statsTracker.update(botName, key, value);
      }
    });
    
    broadcast({ bot: botName, type: 'status', data: status });
  });
  
  bot.on('trade', (data) => {
    logger.trade(botName, data);
    statsTracker.update(botName, 'successfulTrades', 1);
    statsTracker.update(botName, 'netProfit', data.actualProfit || data.profit || 0);
    broadcast({ bot: botName, type: 'trade', data });
  });
  
  bot.on('liquidation', (data) => {
    logger.liquidation(botName, data);
    statsTracker.update(botName, 'liquidations', 1);
    statsTracker.update(botName, 'netProfit', parseFloat(data.profit) || 0);
    broadcast({ bot: botName, type: 'liquidation', data });
  });
  
  bot.on('sandwich_detected', (data) => {
    logger.log(botName, `🚨 SANDWICH ATTACK DETECTED: ${JSON.stringify(data)}`, 'ALERT');
    broadcast({ bot: botName, type: 'sandwich_detected', data });
  });
  
  bot.on('error', (error) => {
    logger.error(botName, 'Bot error', error);
  });
  
  // Initial status
  if (bot.getStatus) {
    bot.emit('update', bot.getStatus());
  }
}

Object.entries(bots).forEach(([name, bot]) => {
  setupBotListeners(bot, name);
});

// ============================================
// WEBSOCKET CONNECTION HANDLER
// ============================================
wss.on('connection', (ws) => {
  clients.add(ws);
  logger.log('server', 'Client connected');
  
  // Send initial status and recent logs
  Object.entries(bots).forEach(([name, bot]) => {
    try {
      const status = bot.getStatus ? bot.getStatus() : { isRunning: bot.isRunning || bot.running || false };
      const persistentStats = statsTracker.get(name);
      ws.send(JSON.stringify({ bot: name, type: 'status', data: { ...persistentStats, ...status } }));
      
      // Send recent logs
      const recentLogs = logger.getRecentLogs(name, 10);
      recentLogs.forEach(log => {
        ws.send(JSON.stringify({ bot: name, type: 'log', data: { message: log } }));
      });
    } catch (e) {
      logger.error('server', `Error sending initial data for ${name}`, e);
    }
  });
  
  // Heartbeat
  ws.isAlive = true;
  const pingInterval = setInterval(() => {
    if (ws.isAlive === false) {
      clients.delete(ws);
      clearInterval(pingInterval);
      return ws.terminate();
    }
    ws.isAlive = false;
    ws.ping();
  }, 30000);
  
  ws.on('pong', () => { ws.isAlive = true; });
  
  ws.on('message', async (message) => {
    try {
      const msg = JSON.parse(message.toString());
      const validBots = ['poly', 'liquidation', 'flashLoan', 'mev', 'yield', 'arbitrage', 'jit'];
      
      if (!msg.bot || !msg.command || !validBots.includes(msg.bot)) {
        return ws.send(JSON.stringify({ error: 'Invalid bot or command' }));
      }
      
      if (!['start', 'stop'].includes(msg.command)) {
        return ws.send(JSON.stringify({ error: 'Invalid command' }));
      }
      
      const bot = bots[msg.bot];
      const isRunning = bot.isRunning || bot.running || false;
      
      try {
        if (msg.command === 'start' && !isRunning) {
          logger.log('server', `Starting ${msg.bot} bot via dashboard`);
          await bot.start();
          bot.emit('update', bot.getStatus ? bot.getStatus() : { isRunning: true });
        } else if (msg.command === 'stop' && isRunning) {
          logger.log('server', `Stopping ${msg.bot} bot via dashboard`);
          await bot.stop();
          bot.emit('update', bot.getStatus ? bot.getStatus() : { isRunning: false });
        }
        ws.send(JSON.stringify({ success: true, bot: msg.bot, command: msg.command }));
      } catch (e) {
        logger.error('server', `Command failed for ${msg.bot}`, e);
        ws.send(JSON.stringify({ error: `Command failed: ${e.message}` }));
      }
    } catch (e) {
      logger.error('server', 'WS message parse error', e);
      ws.send(JSON.stringify({ error: 'Invalid message format' }));
    }
  });
  
  ws.on('close', () => {
    clients.delete(ws);
    clearInterval(pingInterval);
    logger.log('server', 'Client disconnected');
  });
});

// ============================================
// BOT LIFECYCLE MANAGEMENT
// ============================================
async function startBots() {
  logger.log('server', '🚀 Starting all bots...');
  
  for (const [name, bot] of Object.entries(bots)) {
    try {
      await bot.start();
      logger.log('server', `✅ Started ${name} bot`);
      bot.emit('update', bot.getStatus ? bot.getStatus() : { isRunning: true });
    } catch (error) {
      logger.error('server', `Failed to start ${name} bot`, error);
      logger.log('server', `⏭️  Continuing with other bots...`);
    }
  }
  
  logger.log('server', '✨ Bot startup complete');
}

async function stopBots() {
  logger.log('server', '🛑 Stopping all bots...');
  
  await Promise.all(Object.entries(bots).map(async ([name, bot]) => {
    try {
      if (typeof bot.stop === 'function') {
        await bot.stop();
        bot.emit('update', bot.getStatus ? bot.getStatus() : { isRunning: false });
        logger.log('server', `Stopped ${name} bot`);
      }
    } catch (error) {
      logger.error('server', `Error stopping ${name} bot`, error);
    }
  }));
  
  // Save final stats
  statsTracker.saveStats();
  logger.log('server', '✅ All bots stopped');
}

// ============================================
// START SERVER
// ============================================
server.listen(PORT, () => {
  logger.log('server', `🤖 Dashboard running at http://localhost:${PORT}`);
  logger.log('server', `📁 Logs directory: ${logger.logsDir}`);
  
  // Start bots in background
  setTimeout(() => {
    startBots().catch((error) => {
      logger.error('server', 'Some bots failed to start', error);
    });
  }, 2000);
});

// Archive old logs daily at midnight
setInterval(() => {
  const now = new Date();
  if (now.getHours() === 0 && now.getMinutes() === 0) {
    logger.archiveOldLogs();
  }
}, 60000);

// ============================================
// GRACEFUL SHUTDOWN
// ============================================
process.on('SIGINT', async () => {
  logger.log('server', '🛑 Received SIGINT. Shutting down...');
  await stopBots();
  server.close(() => {
    logger.log('server', 'Server closed');
    process.exit(0);
  });
});

process.on('SIGTERM', async () => {
  logger.log('server', '🛑 Received SIGTERM. Shutting down...');
  await stopBots();
  server.close(() => {
    logger.log('server', 'Server closed');
    process.exit(0);
  });
});

// Handle unhandled rejections
process.on('unhandledRejection', (reason, promise) => {
  logger.error('server', 'Unhandled Rejection', { reason, promise });
});

module.exports = { logger, statsTracker };
