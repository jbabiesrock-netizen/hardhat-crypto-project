const express = require('express');
const path = require('path');
const http = require('http');
const WebSocket = require('ws');
const fs = require('fs');
const { ethers } = require('ethers');
require('dotenv').config();

// Create logs dir if missing
const logsDir = path.join(__dirname, 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
  console.log('Created logs directory');
}

// Shared config from env
const SHARED_CONFIG = {
  rpcUrl: process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com',
  wsUrl: process.env.POLYGON_WS_URL || process.env.WSS_PROVIDER_URL || 'wss://polygon-mainnet.g.alchemy.com/v2/YOUR_API_KEY',
  privateKey: process.env.PRIVATE_KEY,
  minProfitThreshold: parseFloat(process.env.MIN_PROFIT_THRESHOLD || '0.005'),
  minApy: parseFloat(process.env.MIN_APY || '10'),
  flashLoanContract: process.env.FLASH_LOAN_LIQUIDATOR_ADDRESS || '0xae4F526BD130858fB5A5F96da0A89f69cC561A44'
};

// Validate critical env
if (!SHARED_CONFIG.privateKey) {
  console.error('❌ PRIVATE_KEY missing in .env');
  process.exit(1);
}

let PolygonScalperBot, LiquidationBot, FlashLoanBot, MEVBot, YieldFarmingBot, ArbitrageBot, JITLiquidityBot;
try {
  console.log('Loading bot modules...');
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

  console.log('✅ All bot modules loaded.');
} catch (error) {
  console.error('❌ Failed to load bot modules:', error.message);
  process.exit(1);
}

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// API: Deployment info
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

// API: Bot statuses with aggregation
app.get('/api/status', (req, res) => {
  try {
    const status = {};
    let aggregated = { totalProfit: 0, totalScans: 0, successfulTrades: 0, failedTrades: 0 };
    Object.entries(bots).forEach(([name, bot]) => {
      status[name] = bot.getStatus ? bot.getStatus() : { isRunning: bot.isRunning || bot.running || false };
      const s = status[name];
      aggregated.totalProfit += s.netProfit || s.totalProfit || 0;
      aggregated.totalScans += s.totalScans || s.swapsDetected || 0;
      aggregated.successfulTrades += s.successfulTrades || s.successfulMEV || s.liquidityProvided || 0;
      aggregated.failedTrades += s.failedTrades || s.failedMEV || 0;
    });
    status.aggregated = aggregated;
    res.json(status);
  } catch (error) {
    res.status(500).json({ error: `Failed to get bot statuses: ${error.message}` });
  }
});

// Bot instances
const bots = {};
try {
  bots.poly = new PolygonScalperBot({ rpcUrl: SHARED_CONFIG.rpcUrl, wsUrl: SHARED_CONFIG.wsUrl });
  bots.liquidation = new LiquidationBot();
  bots.flashLoan = new FlashLoanBot({
    minProfitThreshold: SHARED_CONFIG.minProfitThreshold * 1000,
    contractAddress: SHARED_CONFIG.flashLoanContract
  });
  bots.mev = new MEVBot({
    rpcUrl: SHARED_CONFIG.rpcUrl,
    wsUrl: SHARED_CONFIG.wsUrl,
    privateKey: SHARED_CONFIG.privateKey,
    minProfitThreshold: SHARED_CONFIG.minProfitThreshold
  });
  bots.yield = new YieldFarmingBot({
    rpcUrl: SHARED_CONFIG.rpcUrl,
    wsUrl: SHARED_CONFIG.wsUrl,
    minAPY: SHARED_CONFIG.minApy
  });
  bots.arbitrage = new ArbitrageBot({
    rpcUrl: SHARED_CONFIG.rpcUrl,
    wsUrl: SHARED_CONFIG.wsUrl,
    privateKey: SHARED_CONFIG.privateKey,
    minProfitThreshold: ethers.parseEther(SHARED_CONFIG.minProfitThreshold.toString())
  });
  bots.jit = new JITLiquidityBot({
    rpcUrl: SHARED_CONFIG.rpcUrl,
    wsUrl: SHARED_CONFIG.wsUrl,
    privateKey: SHARED_CONFIG.privateKey,
    minSwapSize: ethers.parseEther('1'),
    liquidityMultiplier: 2,
    tickRange: 200,
    gasPriorityMultiplier: 2
  });
  console.log('✅ All bot instances initialized.');
} catch (error) {
  console.error('❌ Failed to initialize bots:', error.message);
  process.exit(1);
}

const clients = new Set();

function broadcast(data) {
  const json = JSON.stringify(data);
  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(json);
    }
  }
}

// Setup listeners
function setupBotListeners(bot, botName) {
  bot.on('log', (msg) => {
    console.log(`[${botName}] ${msg}`);
    broadcast({ bot: botName, type: 'log', data: { message: msg } });
  });
  bot.on('update', (data) => {
    broadcast({ bot: botName, type: 'status', data: data || (bot.getStatus ? bot.getStatus() : {}) });
  });
  bot.on('trade', (data) => {
    broadcast({ bot: botName, type: 'trade', data });
  });
  bot.on('liquidation', (data) => {
    broadcast({ bot: botName, type: 'liquidation', data });
  });
  bot.on('sandwich_detected', (data) => {
    broadcast({ bot: botName, type: 'sandwich_detected', data });
  });
  if (botName === 'yield') {
    bot.on('supply', (data) => {
      broadcast({ bot: botName, type: 'log', data: { message: `Supply event: ${JSON.stringify(data)}` } });
    });
  }
  if (bot.getStatus) bot.emit('update', bot.getStatus());
}

Object.entries(bots).forEach(([name, bot]) => {
  setupBotListeners(bot, name);
});

// WebSocket
wss.on('connection', (ws) => {
  clients.add(ws);
  console.log('Client connected');
  
  // Initial status
  Object.entries(bots).forEach(([name, bot]) => {
    try {
      const status = bot.getStatus ? bot.getStatus() : { isRunning: bot.isRunning || bot.running || false };
      ws.send(JSON.stringify({ bot: name, type: 'status', data: status }));
    } catch (e) {
      console.error(`Error sending initial status for ${name}:`, e);
    }
  });

  ws.isAlive = true;
  const pingInterval = setInterval(() => {
    if (ws.isAlive === false) {
      clients.delete(ws);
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
          await bot.start();
          bot.emit('update', bot.getStatus ? bot.getStatus() : { isRunning: true });
        } else if (msg.command === 'stop' && isRunning) {
          await bot.stop();
          bot.emit('update', bot.getStatus ? bot.getStatus() : { isRunning: false });
        }
        ws.send(JSON.stringify({ success: true, bot: msg.bot, command: msg.command }));
      } catch (e) {
        console.error(`Command failed for ${msg.bot}:`, e);
        ws.send(JSON.stringify({ error: `Command failed: ${e.message}` }));
      }
    } catch (e) {
      console.error('WS message parse error:', e);
      ws.send(JSON.stringify({ error: 'Invalid message format' }));
    }
  });

  ws.on('close', () => {
    clients.delete(ws);
    clearInterval(pingInterval);
    console.log('Client disconnected');
  });
});

// Start/Stop bots
async function startBots() {
  console.log('🚀 Starting all bots...');
  for (const [name, bot] of Object.entries(bots)) {
    try {
      await bot.start();
      console.log(`✅ Started ${name} bot`);
      bot.emit('update', bot.getStatus ? bot.getStatus() : { isRunning: true });
    } catch (error) {
      console.error(`❌ Failed to start ${name} bot: ${error.message}`);
      console.log(`⏭️  Continuing with other bots...`);
      // Don't retry, just continue - let user start manually from dashboard
    }
  }
  console.log('✨ Bot startup complete (some may have failed)');
}

async function stopBots() {
  console.log('🛑 Stopping all bots...');
  await Promise.all(Object.entries(bots).map(async ([name, bot]) => {
    try {
      if (typeof bot.stop === 'function') {
        await bot.stop();
        bot.emit('update', bot.getStatus ? bot.getStatus() : { isRunning: false });
        console.log(`Stopped ${name} bot`);
      }
    } catch (error) {
      console.error(`Error stopping ${name} bot: ${error.message}`);
    }
  }));
  console.log('✅ All bots stopped');
}

// Startup - Start server FIRST
server.listen(PORT, () => {
  console.log(`🤖 Dashboard running at http://localhost:${PORT}`);
  
  // Then start bots in background
  startBots().catch((error) => {
    console.error(`⚠️ Some bots failed to start: ${error.message}`);
  });
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Received SIGINT (Ctrl+C). Shutting down...');
  await stopBots();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('SIGTERM', async () => {
  console.log('\n🛑 Received SIGTERM. Shutting down...');
  await stopBots();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});
