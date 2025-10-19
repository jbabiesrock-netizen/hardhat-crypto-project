const express = require('express');
const path = require('path');
const http = require('http');
const WebSocket = require('ws');
const fs = require('fs');
const { ethers } = require('ethers');
require('dotenv').config();

// ============================================
// LOGGING SYSTEM
// ============================================
class LogManager {
  constructor() {
    this.logsDir = path.join(__dirname, 'logs');
    this.currentDate = new Date().toISOString().split('T')[0];
    this.logFiles = {};
    
    if (!fs.existsSync(this.logsDir)) {
      fs.mkdirSync(this.logsDir, { recursive: true });
    }
    
    const bots = ['jit', 'poly', 'liquidation', 'flashLoan', 'mev', 'yield', 'arbitrage', 'server'];
    bots.forEach(bot => {
      const logPath = path.join(this.logsDir, `${bot}-${this.currentDate}.log`);
      this.logFiles[bot] = logPath;
      
      if (!fs.existsSync(logPath)) {
        fs.writeFileSync(logPath, `=== ${bot.toUpperCase()} BOT LOG - ${this.currentDate} ===\n\n`);
      }
    });
    
    this.consolidatedLog = path.join(this.logsDir, `all-bots-${this.currentDate}.log`);
    if (!fs.existsSync(this.consolidatedLog)) {
      fs.writeFileSync(this.consolidatedLog, `=== CONSOLIDATED LOG - ${this.currentDate} ===\n\n`);
    }
  }
  
  log(bot, message, level = 'INFO') {
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] [${level}] ${message}\n`;
    
    if (this.logFiles[bot]) {
      try {
        fs.appendFileSync(this.logFiles[bot], logEntry);
      } catch (e) {
        console.error(`Failed to write to ${bot} log:`, e.message);
      }
    }
    
    try {
      fs.appendFileSync(this.consolidatedLog, `[${bot.toUpperCase()}] ${logEntry}`);
    } catch (e) {
      console.error('Failed to write to consolidated log:', e.message);
    }
    
    console.log(`[${bot}] ${message}`);
  }
  
  error(bot, message, error) {
    const errorDetails = error ? `\nError: ${error.message}\nStack: ${error.stack}` : '';
    this.log(bot, `${message}${errorDetails}`, 'ERROR');
  }
  
  trade(bot, data) {
    this.log(bot, `TRADE: ${JSON.stringify(data, null, 2)}`, 'TRADE');
  }
  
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
          console.log(`Archived: ${file}`);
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
    
    setInterval(() => this.saveStats(), 5 * 60 * 1000); // Save every 5 min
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
      logger.log('server', 'Stats saved');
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
      gasSpent: 0
    };
    
    Object.values(this.stats).forEach(botStats => {
      agg.totalProfit += botStats.netProfit || 0;
      agg.totalScans += botStats.totalScans || botStats.swapsDetected || 0;
      agg.successfulTrades += botStats.successfulTrades || botStats.successful || 0;
      agg.failedTrades += botStats.failedTrades || botStats.failed || 0;
      agg.gasSpent += botStats.gasSpent || 0;
    });
    
    return agg;
  }
}

const statsTracker = new StatsTracker();

// ============================================
// SHARED CONFIG
// ============================================
const SHARED_CONFIG = {
  rpcUrl: process.env.POLYGON_RPC_URL || 'https://polygon-mainnet.infura.io/v3/a0f83c9e10c34c9781c4034c7c3f2674',
  privateKey: process.env.PRIVATE_KEY,
  minProfitThreshold: parseFloat(process.env.MIN_PROFIT_THRESHOLD || '0.005'),
  minApy: parseFloat(process.env.MIN_APY || '15'),
  slippageTolerance: parseFloat(process.env.SLIPPAGE_TOLERANCE || '0.5'),
  maxGasPrice: ethers.parseUnits(process.env.MAX_GAS_PRICE || '300', 'gwei')
};

// Validate
if (!SHARED_CONFIG.privateKey) {
  logger.error('server', 'PRIVATE_KEY missing in .env');
  process.exit(1);
}

if (!SHARED_CONFIG.rpcUrl) {
  logger.error('server', 'POLYGON_RPC_URL missing in .env');
  process.exit(1);
}

logger.log('server', `RPC: ${SHARED_CONFIG.rpcUrl}`);
logger.log('server', `Min Profit: ${SHARED_CONFIG.minProfitThreshold} MATIC`);

// ============================================
// LOAD BOT MODULES
// ============================================
let PolygonScalperBot, LiquidationBot, FlashLoanBot, MEVBot, YieldFarmingBot, ArbitrageBot, JITLiquidityBot;

try {
  logger.log('server', 'Loading bot modules...');
  
  try {
    const polyModule = require('./live-poly-bot.js');
    PolygonScalperBot = polyModule.PolygonScalperBot;
  } catch (e) {
    logger.error('server', 'Failed to load poly bot', e);
  }
  
  try {
    const liqModule = require('./live-liquidation-bot.cjs');
    LiquidationBot = liqModule.LiquidationBot;
  } catch (e) {
    logger.error('server', 'Failed to load liquidation bot', e);
  }
  
  try {
    const flashModule = require('./flash-loan-bot-integrated.js');
    FlashLoanBot = flashModule.FlashLoanBot;
  } catch (e) {
    logger.error('server', 'Failed to load flash loan bot', e);
  }
  
  try {
    const mevModule = require('./mev-bot.js');
    MEVBot = mevModule.MEVBot;
  } catch (e) {
    logger.error('server', 'Failed to load MEV bot', e);
  }
  
  try {
    const yieldModule = require('./yield-farming-bot.js');
    YieldFarmingBot = yieldModule.YieldFarmingBot;
  } catch (e) {
    logger.error('server', 'Failed to load yield bot', e);
  }
  
  try {
    const arbModule = require('./bots/arbitrage.js');
    ArbitrageBot = arbModule.ArbitrageBot;
  } catch (e) {
    logger.error('server', 'Failed to load arbitrage bot', e);
  }
  
  try {
    const jitModule = require('./jit-liquidity-bot.js');
    JITLiquidityBot = jitModule.JITLiquidityBot;
  } catch (e) {
    logger.error('server', 'Failed to load JIT bot', e);
  }
  
  logger.log('server', '✅ Bot modules loaded');
} catch (error) {
  logger.error('server', 'Critical error loading modules', error);
}

// ============================================
// EXPRESS & WEBSOCKET SETUP
// ============================================
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json({ limit: '10mb' }));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// API: Get logs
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
    .sort((a, b) => b.localeCompare(a));
    
  if (files.length === 0) {
    return res.status(404).json({ error: `No deployments for ${network}` });
  }
  
  const latestFile = files[0];
  const filePath = path.join(deploymentsDir, latestFile);
  
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    res.json({ network, file: latestFile, data });
  } catch (error) {
    logger.error('server', `Failed to parse ${latestFile}`, error);
    res.status(500).json({ error: error.message });
  }
});

// API: Get statuses
app.get('/api/status', (req, res) => {
  try {
    const status = {};
    
    const botNames = ['poly', 'liquidation', 'flashLoan', 'mev', 'yield', 'arbitrage', 'jit'];
    botNames.forEach(name => {
      if (bots[name]) {
        const botStatus = bots[name].getStatus ? bots[name].getStatus() : { isRunning: bots[name].isRunning || false };
        const persistentStats = statsTracker.get(name);
        
        status[name] = { ...persistentStats, ...botStatus };
      } else {
        status[name] = { isRunning: false, error: 'Not loaded', ...statsTracker.get(name) };
      }
    });
    
    status.aggregated = statsTracker.getAggregated();
    res.json(status);
  } catch (error) {
    logger.error('server', 'Failed to get status', error);
    res.status(500).json({ error: error.message });
  }
});

// API: Download log
app.get('/api/download-log/:bot', (req, res) => {
  const { bot } = req.params;
  const logPath = logger.logFiles[bot];
  
  if (!logPath || !fs.existsSync(logPath)) {
    return res.status(404).json({ error: 'Log not found' });
  }
  
  res.download(logPath);
});

// API: Wallet balances
app.get('/api/wallet-balances', async (req, res) => {
  try {
    const provider = new ethers.JsonRpcProvider(SHARED_CONFIG.rpcUrl);
    const wallet = new ethers.Wallet(SHARED_CONFIG.privateKey, provider);
    
    const tokens = {
      USDC: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
      WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
      USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
      WMATIC: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270'
    };
    
    const erc20Abi = ['function balanceOf(address) view returns (uint256)'];
    
    const maticBalance = await provider.getBalance(wallet.address);
    
    const balances = {
      address: wallet.address,
      MATIC: ethers.formatEther(maticBalance),
      USDC: '0',
      WETH: '0',
      USDT: '0',
      WMATIC: '0'
    };
    
    for (const [symbol, address] of Object.entries(tokens)) {
      try {
        const contract = new ethers.Contract(address, erc20Abi, provider);
        const balance = await contract.balanceOf(wallet.address);
        
        if (symbol === 'USDC' || symbol === 'USDT') {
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
    logger.error('server', 'Failed to get balances', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// BOT INSTANCES
// ============================================
const bots = {};

try {
  logger.log('server', 'Initializing bots...');
  
  if (PolygonScalperBot && process.env.DISABLE_POLY_BOT !== 'true') {
    bots.poly = new PolygonScalperBot({
      rpcUrl: SHARED_CONFIG.rpcUrl,
      wsUrl: null, // HTTP only
      slippageTolerance: SHARED_CONFIG.slippageTolerance
    });
  }
  
  if (LiquidationBot) {
    bots.liquidation = new LiquidationBot({
      rpcUrl: SHARED_CONFIG.rpcUrl,
      privateKey: SHARED_CONFIG.privateKey
    });
  }
  
  if (FlashLoanBot) {
    bots.flashLoan = new FlashLoanBot({
      rpcUrl: SHARED_CONFIG.rpcUrl,
      privateKey: SHARED_CONFIG.privateKey,
      minProfitThreshold: SHARED_CONFIG.minProfitThreshold
    });
  }
  
  if (MEVBot && process.env.DISABLE_MEV_BOT !== 'true') {
    bots.mev = new MEVBot({
      rpcUrl: SHARED_CONFIG.rpcUrl,
      privateKey: SHARED_CONFIG.privateKey,
      minProfitThreshold: SHARED_CONFIG.minProfitThreshold
    });
  }
  
  if (YieldFarmingBot) {
    bots.yield = new YieldFarmingBot({
      rpcUrl: SHARED_CONFIG.rpcUrl,
      privateKey: SHARED_CONFIG.privateKey,
      minAPY: SHARED_CONFIG.minApy
    });
  }
  
  if (ArbitrageBot && process.env.DISABLE_ARBITRAGE_BOT !== 'true') {
    bots.arbitrage = new ArbitrageBot({
      rpcUrl: SHARED_CONFIG.rpcUrl,
      privateKey: SHARED_CONFIG.privateKey,
      minProfitThreshold: ethers.parseEther(SHARED_CONFIG.minProfitThreshold.toString())
    });
  }
  
  if (JITLiquidityBot && process.env.DISABLE_JIT_BOT !== 'true') {
    bots.jit = new JITLiquidityBot({
      rpcUrl: SHARED_CONFIG.rpcUrl,
      privateKey: SHARED_CONFIG.privateKey
    });
  }
  
  logger.log('server', `✅ Initialized ${Object.keys(bots).length} bots`);
} catch (error) {
  logger.error('server', 'Failed to initialize bots', error);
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
  
  bot.on('error', (error) => {
    logger.error(botName, 'Bot error', error);
  });
  
  if (bot.getStatus) {
    bot.emit('update', bot.getStatus());
  }
}

Object.entries(bots).forEach(([name, bot]) => {
  setupBotListeners(bot, name);
});

// ============================================
// WEBSOCKET HANDLER
// ============================================
wss.on('connection', (ws) => {
  clients.add(ws);
  logger.log('server', 'Client connected');
  
  // Send initial status
  Object.entries(bots).forEach(([name, bot]) => {
    try {
      const status = bot.getStatus ? bot.getStatus() : { isRunning: bot.isRunning || false };
      const persistentStats = statsTracker.get(name);
      ws.send(JSON.stringify({ bot: name, type: 'status', data: { ...persistentStats, ...status } }));
      
      const recentLogs = logger.getRecentLogs(name, 10);
      recentLogs.forEach(log => {
        ws.send(JSON.stringify({ bot: name, type: 'log', data: { message: log } }));
      });
    } catch (e) {
      logger.error('server', `Error sending initial data for ${name}`, e);
    }
  });
  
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
      if (!bot) {
        return ws.send(JSON.stringify({ error: 'Bot not available' }));
      }
      
      const isRunning = bot.isRunning || bot.running || false;
      
      try {
        if (msg.command === 'start' && !isRunning) {
          logger.log('server', `Starting ${msg.bot} bot`);
          await bot.start();
          bot.emit('update', bot.getStatus ? bot.getStatus() : { isRunning: true });
        } else if (msg.command === 'stop' && isRunning) {
          logger.log('server', `Stopping ${msg.bot} bot`);
          await bot.stop();
          bot.emit('update', bot.getStatus ? bot.getStatus() : { isRunning: false });
        }
        ws.send(JSON.stringify({ success: true, bot: msg.bot, command: msg.command }));
      } catch (e) {
        logger.error('server', `Command failed for ${msg.bot}`, e);
        ws.send(JSON.stringify({ error: e.message }));
      }
    } catch (e) {
      logger.error('server', 'WS message error', e);
      ws.send(JSON.stringify({ error: 'Invalid message' }));
    }
  });
  
  ws.on('close', () => {
    clients.delete(ws);
    clearInterval(pingInterval);
    logger.log('server', 'Client disconnected');
  });
});

// ============================================
// BOT LIFECYCLE
// ============================================
async function startBots() {
  logger.log('server', '🚀 Starting bots...');
  
  for (const [name, bot] of Object.entries(bots)) {
    try {
      await bot.start();
      logger.log('server', `✅ Started ${name}`);
      bot.emit('update', bot.getStatus ? bot.getStatus() : { isRunning: true });
    } catch (error) {
      logger.error('server', `Failed to start ${name}`, error);
    }
  }
  
  logger.log('server', '✨ Startup complete');
}

async function stopBots() {
  logger.log('server', '🛑 Stopping bots...');
  
  await Promise.all(Object.entries(bots).map(async ([name, bot]) => {
    try {
      if (typeof bot.stop === 'function') {
        await bot.stop();
        bot.emit('update', bot.getStatus ? bot.getStatus() : { isRunning: false });
        logger.log('server', `Stopped ${name}`);
      }
    } catch (error) {
      logger.error('server', `Error stopping ${name}`, error);
    }
  }));
  
  statsTracker.saveStats();
  logger.log('server', '✅ All stopped');
}

// ============================================
// START SERVER
// ============================================
server.listen(PORT, '0.0.0.0', () => {
  logger.log('server', `🤖 Dashboard: http://localhost:${PORT}`);
  logger.log('server', `📁 Logs: ${logger.logsDir}`);
  
  setTimeout(() => {
    startBots().catch((error) => {
      logger.error('server', 'Bot startup errors', error);
    });
  }, 2000);
});

// Archive logs daily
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
  logger.log('server', '🛑 SIGINT - shutting down...');
  await stopBots();
  server.close(() => {
    logger.log('server', 'Server closed');
    process.exit(0);
  });
});

process.on('SIGTERM', async () => {
  logger.log('server', '🛑 SIGTERM - shutting down...');
  await stopBots();
  server.close(() => {
    logger.log('server', 'Server closed');
    process.exit(0);
  });
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('server', 'Unhandled Rejection', { reason, promise });
});

module.exports = { logger, statsTracker };
