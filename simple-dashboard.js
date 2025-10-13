const express = require('express');
const path = require('path');
const fs = require('fs');
const { ethers } = require('ethers');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// Get wallet balances
app.get('/api/balances', async (req, res) => {
  try {
    const provider = new ethers.JsonRpcProvider(process.env.ALCHEMY_RPC_URL || process.env.POLYGON_RPC_URL);
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    
    const tokens = {
      USDC: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
      USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
      WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619'
    };
    
    const balances = {
      address: wallet.address,
      POL: ethers.formatEther(await provider.getBalance(wallet.address))
    };
    
    for (const [name, address] of Object.entries(tokens)) {
      try {
        const contract = new ethers.Contract(
          address,
          ['function balanceOf(address) view returns (uint256)', 'function decimals() view returns (uint8)'],
          provider
        );
        const balance = await contract.balanceOf(wallet.address);
        const decimals = await contract.decimals();
        balances[name] = ethers.formatUnits(balance, decimals);
      } catch (e) {
        balances[name] = '0';
      }
    }
    
    res.json(balances);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get bot stats
app.get('/api/stats', (req, res) => {
  try {
    const statsPath = path.join(__dirname, 'logs', 'stats.json');
    if (fs.existsSync(statsPath)) {
      const stats = JSON.parse(fs.readFileSync(statsPath, 'utf8'));
      
      // Calculate totals
      const totalProfit = 
        (stats.jit?.netProfit || 0) +
        (stats.poly?.netProfit || 0) +
        (stats.liquidation?.netProfit || 0) +
        (stats.flashLoan?.netProfit || 0) +
        (stats.mev?.netProfit || 0) +
        (stats.yield?.netProfit || 0) +
        (stats.arbitrage?.netProfit || 0);
      
      const totalScans =
        (stats.jit?.swapsDetected || 0) +
        (stats.poly?.totalScans || 0) +
        (stats.liquidation?.totalScans || 0) +
        (stats.flashLoan?.totalScans || 0) +
        (stats.mev?.totalScans || 0) +
        (stats.arbitrage?.opportunitiesFound || 0);
      
      const totalTrades =
        (stats.poly?.successfulTrades || 0) +
        (stats.liquidation?.liquidations || 0) +
        (stats.flashLoan?.successful || 0) +
        (stats.arbitrage?.successful || 0);
      
      res.json({
        ...stats,
        aggregated: {
          totalProfit,
          totalScans,
          totalTrades,
          gasSpent: stats.arbitrage?.gasSpent || 0
        }
      });
    } else {
      res.json({ error: 'Stats file not found' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get bot logs
app.get('/api/logs/:bot', (req, res) => {
  try {
    const { bot } = req.params;
    const lines = parseInt(req.query.lines) || 50;
    const date = new Date().toISOString().split('T')[0];
    const logPath = path.join(__dirname, 'logs', `${bot}-${date}.log`);
    
    if (fs.existsSync(logPath)) {
      const content = fs.readFileSync(logPath, 'utf8');
      const logLines = content.split('\n').filter(l => l.trim()).slice(-lines);
      res.json({ logs: logLines });
    } else {
      res.json({ logs: [`No logs found for ${bot}`] });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 Dashboard running at http://localhost:${PORT}`);
  console.log(`📊 API endpoints:`);
  console.log(`   - GET /api/balances - Wallet balances`);
  console.log(`   - GET /api/stats - Bot statistics`);
  console.log(`   - GET /api/logs/:bot - Bot logs\n`);
});
