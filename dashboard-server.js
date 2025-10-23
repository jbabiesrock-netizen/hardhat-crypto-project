const express = require('express');
const path = require('path');
const fs = require('fs');
const http = require('http');
const WebSocket = require('ws');
const { ethers } = require('ethers');
const { execSync } = require('child_process');
require('dotenv').config();

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
const PORT = process.env.DASHBOARD_PORT || 3000;

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// WebSocket connection handling
wss.on('connection', (ws) => {
  console.log('📡 Dashboard client connected');
  
  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      console.log('Received:', data);
    } catch (e) {
      console.error('Invalid message:', e);
    }
  });
  
  ws.on('close', () => {
    console.log('📡 Dashboard client disconnected');
  });
  
  // Send initial stats
  try {
    const statsPath = path.join(__dirname, 'logs', 'bot-stats.json');
    if (fs.existsSync(statsPath)) {
      const stats = JSON.parse(fs.readFileSync(statsPath, 'utf8'));
      ws.send(JSON.stringify({ type: 'stats', data: stats }));
    }
  } catch (e) {
    console.error('Failed to send initial stats:', e);
  }
});

// Broadcast stats to all connected clients every 1 second
setInterval(() => {
  try {
    const statsPath = path.join(__dirname, 'logs', 'bot-stats.json');
    if (fs.existsSync(statsPath)) {
      const stats = JSON.parse(fs.readFileSync(statsPath, 'utf8'));
      
      // Add timestamp for client-side freshness check
      stats.serverTime = new Date().toISOString();
      
      wss.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify({ type: 'stats', data: stats }));
        }
      });
    }
  } catch (e) {
    console.error('Stats broadcast error:', e.message);
  }
}, 1000); // Update every 1 second for more responsive UI

// Get wallet balances
app.get('/api/balances', async (req, res) => {
  try {
    const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
    const walletAddress = process.env.WALLET_ADDRESS;
    
    const tokens = {
      USDC: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', // Native USDC (old)
      'USDC.e': '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', // Bridged USDC (new)
      USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
      WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
      WMATIC: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
      AUSDC: '0x625E7708f30cA75bfd92586e17077590C60eb4cD' // Aave USDC
    };
    
    const balances = {
      address: walletAddress,
      polygon: {
        MATIC: ethers.utils.formatEther(await provider.getBalance(walletAddress))
      },
      arbitrum: {},
      ethereum: {}
    };
    
    // Get Polygon token balances
    for (const [name, address] of Object.entries(tokens)) {
      try {
        const contract = new ethers.Contract(
          address,
          ['function balanceOf(address) view returns (uint256)', 'function decimals() view returns (uint8)'],
          provider
        );
        const balance = await contract.balanceOf(walletAddress);
        const decimals = await contract.decimals();
        balances.polygon[name] = ethers.utils.formatUnits(balance, decimals);
      } catch (e) {
        balances.polygon[name] = '0';
      }
    }
    
    // Get Arbitrum balances
    try {
      const arbitrumRpc = process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc';
      const arbitrumProvider = new ethers.providers.JsonRpcProvider(arbitrumRpc);
      
      balances.arbitrum.ETH = ethers.utils.formatEther(await arbitrumProvider.getBalance(walletAddress));
      
      // Arbitrum tokens
      const arbTokens = {
        USDC: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
        USDT: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
        WETH: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
        ARB: '0x912CE59144191C1204E64559FE8253a0e49E6548'
      };
      
      for (const [name, address] of Object.entries(arbTokens)) {
        try {
          const contract = new ethers.Contract(
            address,
            ['function balanceOf(address) view returns (uint256)', 'function decimals() view returns (uint8)'],
            arbitrumProvider
          );
          const balance = await contract.balanceOf(walletAddress);
          const decimals = await contract.decimals();
          balances.arbitrum[name] = ethers.utils.formatUnits(balance, decimals);
        } catch (e) {
          balances.arbitrum[name] = '0';
        }
      }
    } catch (e) {
      console.error('Arbitrum balance error:', e.message);
      balances.arbitrum.ETH = '0';
    }
    
    // Get Ethereum mainnet balances
    try {
      const ethereumRpc = process.env.ETHEREUM_RPC_URL || 'https://eth.llamarpc.com';
      const ethereumProvider = new ethers.providers.JsonRpcProvider(ethereumRpc);
      
      balances.ethereum.ETH = ethers.utils.formatEther(await ethereumProvider.getBalance(walletAddress));
      
      // Ethereum tokens
      const ethTokens = {
        USDC: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        USDT: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
        WETH: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2'
      };
      
      for (const [name, address] of Object.entries(ethTokens)) {
        try {
          const contract = new ethers.Contract(
            address,
            ['function balanceOf(address) view returns (uint256)', 'function decimals() view returns (uint8)'],
            ethereumProvider
          );
          const balance = await contract.balanceOf(walletAddress);
          const decimals = await contract.decimals();
          balances.ethereum[name] = ethers.utils.formatUnits(balance, decimals);
        } catch (e) {
          balances.ethereum[name] = '0';
        }
      }
    } catch (e) {
      console.error('Ethereum balance error:', e.message);
      balances.ethereum.ETH = '0';
    }
    
    res.json(balances);
  } catch (error) {
    console.error('Balance error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// Get bot stats from shared stats file
app.get('/api/stats', (req, res) => {
  try {
    const statsPath = path.join(__dirname, 'logs', 'bot-stats.json');
    
    if (fs.existsSync(statsPath)) {
      const fileContent = fs.readFileSync(statsPath, 'utf8');
      
      // Check if file is empty or invalid
      if (!fileContent || fileContent.trim().length === 0) {
        // Return default stats for empty file
        return res.json({
          lastUpdated: new Date().toISOString(),
          bots: {},
          aggregated: {
            totalProfit: 0,
            totalScans: 0,
            successfulTrades: 0,
            totalLiquidations: 0,
            gasSpent: 0
          }
        });
      }
      
      const stats = JSON.parse(fileContent);
      res.json(stats);
    } else {
      // Return empty stats if file doesn't exist yet
      res.json({
        lastUpdated: new Date().toISOString(),
        bots: {},
        aggregated: {
          totalProfit: 0,
          totalScans: 0,
          successfulTrades: 0,
          totalLiquidations: 0,
          gasSpent: 0
        }
      });
    }
  } catch (error) {
    // Silently return default stats on error (don't spam logs)
    res.json({
      lastUpdated: new Date().toISOString(),
      bots: {},
      aggregated: {
        totalProfit: 0,
        totalScans: 0,
        successfulTrades: 0,
        totalLiquidations: 0,
        gasSpent: 0
      }
    });
  }
});

// Get PM2 process status
app.get('/api/pm2', (req, res) => {
  try {
    const pm2List = execSync('pm2 jlist', { encoding: 'utf8' });
    const processes = JSON.parse(pm2List);
    
    const botStatus = {};
    processes.forEach(proc => {
      if (proc.name && proc.name !== 'dashboard') {
        botStatus[proc.name] = {
          status: proc.pm2_env.status,
          uptime: proc.pm2_env.pm_uptime,
          restarts: proc.pm2_env.restart_time,
          memory: Math.round(proc.monit.memory / 1024 / 1024),
          cpu: proc.monit.cpu
        };
      }
    });
    
    res.json(botStatus);
  } catch (error) {
    console.error('PM2 error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// Get contract balances
app.get('/api/contracts', async (req, res) => {
  try {
    const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
    
    const contracts = {
      flashArbitrage: process.env.FLASH_ARBITRAGE_CONTRACT_ADDRESS,
      simpleArbitrage: process.env.ARBITRAGE_CONTRACT_ADDRESS
    };
    
    const balances = {};
    
    for (const [name, address] of Object.entries(contracts)) {
      if (address) {
        const balance = await provider.getBalance(address);
        balances[name] = {
          address: address,
          balance: ethers.utils.formatEther(balance) + ' MATIC'
        };
      }
    }
    
    res.json(balances);
  } catch (error) {
    console.error('Contract balance error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// Get recent PM2 logs
app.get('/api/logs/:bot', (req, res) => {
  try {
    const { bot } = req.params;
    const lines = parseInt(req.query.lines) || 50;
    
    // Map dashboard bot names to PM2 process names
    const botNameMap = {
      'jit': 'jit',
      'arbitrage': 'arbitrage',
      'arbitrage-optimized': 'arbitrage-optimized',  // ⭐ ADDED
      'yield': 'yield',
      'flash-liquidation': 'flash-liquidation',
      'liquidation': 'flash-liquidation',
      'flashLiquidation': 'flash-liquidation',
      'flashLoan': 'flash-liquidation',
      'mev': 'jit',
      'poly': 'arbitrage',
      'arbitrage-arbitrum': 'arbitrage-arbitrum',
      'flash-liquidation-arbitrum': 'flash-liquidation-arbitrum',
      'arb-arbitrage': 'arbitrage-arbitrum',
      'arb-liquidation': 'flash-liquidation-arbitrum'
    };
    
    const pm2Name = botNameMap[bot] || bot;
    
    // Get logs from PM2
    const logs = execSync(`pm2 logs ${pm2Name} --lines ${lines} --nostream --raw`, { 
      encoding: 'utf8',
      timeout: 5000 
    });
    
    const logLines = logs.split('\n')
      .filter(l => l.trim())
      .filter(l => !l.includes('dotenv'))  // Filter out dotenv messages
      .filter(l => !l.includes('PM2'))     // Filter out PM2 messages
      .slice(-lines);
    res.json({ logs: logLines });
  } catch (error) {
    console.error('Log error:', error.message);
    res.json({ logs: [`No logs available for ${bot}`] });
  }
});

// Get live logs from stats file
app.get('/api/bot-logs/:bot', (req, res) => {
  try {
    const { bot } = req.params;
    const statsPath = path.join(__dirname, 'logs', 'bot-stats.json');
    
    if (fs.existsSync(statsPath)) {
      const stats = JSON.parse(fs.readFileSync(statsPath, 'utf8'));
      const botStats = stats.bots[bot];
      
      if (botStats && botStats.logs) {
        res.json({ logs: botStats.logs });
      } else {
        res.json({ logs: [] });
      }
    } else {
      res.json({ logs: [] });
    }
  } catch (error) {
    console.error('Bot log error:', error.message);
    res.json({ logs: [] });
  }
});

// PM2 Control Endpoints
app.post('/api/bot/:action/:name', (req, res) => {
  try {
    const { action, name } = req.params;
    const validActions = ['start', 'stop', 'restart'];
    
    if (!validActions.includes(action)) {
      return res.status(400).json({ error: 'Invalid action' });
    }
    
    // Map dashboard bot names to PM2 process names
    const botNameMap = {
      'jit': { pm2Name: 'jit', runFile: 'run-jit.js' },
      'arbitrage': { pm2Name: 'arbitrage', runFile: 'run-arbitrage.js' },
      'arbitrage-optimized': { pm2Name: 'arbitrage-optimized', runFile: 'run-arbitrage-optimized.js' },  // ⭐ ADDED
      'yield': { pm2Name: 'yield', runFile: 'run-yield.js' },
      'flash-liquidation': { pm2Name: 'flash-liquidation', runFile: 'run-flash-liquidation.js' },
      'liquidation': { pm2Name: 'flash-liquidation', runFile: 'run-flash-liquidation.js' },
      'flashLiquidation': { pm2Name: 'flash-liquidation', runFile: 'run-flash-liquidation.js' },
      'flashLoan': { pm2Name: 'flash-liquidation', runFile: 'run-flash-liquidation.js' },
      'mev': { pm2Name: 'jit', runFile: 'run-jit.js' },
      'poly': { pm2Name: 'arbitrage', runFile: 'run-arbitrage.js' },
      'arbitrage-arbitrum': { pm2Name: 'arbitrage-arbitrum', runFile: 'run-arbitrage-arbitrum.js' },
      'flash-liquidation-arbitrum': { pm2Name: 'flash-liquidation-arbitrum', runFile: 'run-flash-liquidation-arbitrum.js' },
      'arb-arbitrage': { pm2Name: 'arbitrage-arbitrum', runFile: 'run-arbitrage-arbitrum.js' },
      'arb-liquidation': { pm2Name: 'flash-liquidation-arbitrum', runFile: 'run-flash-liquidation-arbitrum.js' }
    };
    
    const botConfig = botNameMap[name];
    if (!botConfig) {
      return res.status(400).json({ error: `Unknown bot: ${name}` });
    }
    
    let command;
    if (action === 'start') {
      // Check if process already exists
      try {
        const list = execSync(`pm2 list | grep ${botConfig.pm2Name}`, { encoding: 'utf8' });
        if (list.includes(botConfig.pm2Name)) {
          // Process exists, restart it instead
          command = `pm2 restart ${botConfig.pm2Name}`;
        } else {
          command = `pm2 start ${botConfig.runFile} --name ${botConfig.pm2Name}`;
        }
      } catch (e) {
        // Process doesn't exist, start it
        command = `pm2 start ${botConfig.runFile} --name ${botConfig.pm2Name}`;
      }
    } else {
      command = `pm2 ${action} ${botConfig.pm2Name}`;
    }
    
    console.log(`Executing: ${command}`);
    const output = execSync(command, { encoding: 'utf8', timeout: 10000 });
    
    // Save PM2 state
    execSync('pm2 save', { encoding: 'utf8' });
    
    res.json({ 
      success: true, 
      message: `Bot ${name} ${action}ed successfully`,
      output: output
    });
  } catch (error) {
    console.error('Bot control error:', error.message);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    network: 'Polygon Mainnet',
    wallet: process.env.WALLET_ADDRESS
  });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/old', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index-old.html'));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 Dashboard running on port ${PORT}`);
  console.log(`📊 Monitoring wallet: ${process.env.WALLET_ADDRESS}`);
  console.log(`🌐 Network: Polygon Mainnet`);
  console.log(`🔌 WebSocket enabled for real-time updates`);
  console.log(`\n📡 API endpoints:`);
  console.log(`   - GET /api/health - Health check`);
  console.log(`   - GET /api/balances - Wallet balances`);
  console.log(`   - GET /api/contracts - Contract balances`);
  console.log(`   - GET /api/stats - Bot statistics`);
  console.log(`   - GET /api/pm2 - PM2 process status`);
  console.log(`   - GET /api/logs/:bot - Bot logs`);
  console.log(`   - WS  /          - WebSocket for real-time stats\n`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down dashboard...');
  wss.close();
  server.close(() => {
    console.log('✅ Dashboard stopped');
    process.exit(0);
  });
});
