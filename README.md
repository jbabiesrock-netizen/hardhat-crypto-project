# Crypto Trading Bot System

A multi-bot automated trading system running on Polygon with plans for multi-chain expansion.

## 🤖 Active Bots (Running on PM2)

### 1. **JIT Liquidity Bot** 💚
- **Status**: ✅ Running
- **Function**: Provides just-in-time liquidity for large Uniswap V3 swaps
- **Type**: Ethical MEV
- **Capital**: Requires liquidity provision
- **File**: `bots/jit-liquidity-bot.js`
- **Run**: `pm2 start run-jit.js --name jit`

### 2. **Arbitrage Bot** 💱
- **Status**: ✅ Running
- **Function**: Cross-DEX arbitrage on Polygon
- **Capital**: ~0.5 MATIC minimum
- **File**: `bots/arbitrage.js`
- **Run**: `pm2 start run-arbitrage.js --name arbitrage`

### 3. **Flash Liquidation Bot** ⚡
- **Status**: ✅ Running
- **Function**: Liquidates undercollateralized Aave positions using flash loans
- **Capital**: **$0 required** (flash loans only, ~$0.10 gas per liquidation)
- **File**: `bots/flash-liquidation-bot.js`
- **Run**: `pm2 start run-flash-liquidation.js --name flash-liquidation`
- **Docs**: `docs/FLASH_LIQUIDATION_BOT.md`

### 4. **Yield Farming Bot** 🌾
- **Status**: ✅ Running
- **Function**: Automated yield farming and rebalancing
- **Capital**: Variable
- **File**: `bots/yield-farming-bot.js`
- **Run**: `pm2 start run-yield.js --name yield`

### 5. **Dashboard** 📊
- **Status**: ✅ Running
- **Function**: Real-time monitoring and control
- **URL**: `http://localhost:3000`
- **File**: `dashboard-server.js`
- **Run**: `pm2 start dashboard-server.js --name dashboard`

## 🚀 Quick Start

### Prerequisites
```bash
# Node.js v16+
node --version

# PM2 installed globally
npm install -g pm2

# Dependencies installed
npm install
```

### Start All Bots
```bash
# Start all bots using PM2 ecosystem file
pm2 start ecosystem.config.js

# Or start individually
pm2 start run-jit.js --name jit
pm2 start run-arbitrage.js --name arbitrage
pm2 start run-flash-liquidation.js --name flash-liquidation
pm2 start run-yield.js --name yield
pm2 start dashboard-server.js --name dashboard

# Save PM2 configuration
pm2 save
```

### Monitor Bots
```bash
# View all bots
pm2 list

# View logs
pm2 logs

# View specific bot logs
pm2 logs arbitrage
pm2 logs flash-liquidation

# Monitor in real-time
pm2 monit

# Dashboard
open http://localhost:3000
```

### Stop Bots
```bash
# Stop all
pm2 stop all

# Stop specific bot
pm2 stop arbitrage

# Delete all
pm2 delete all
```

## 📁 Project Structure

```
hardhat-crypto-project/
├── bots/                          # Bot implementations
│   ├── arbitrage.js              # Cross-DEX arbitrage
│   ├── flash-liquidation-bot.js  # Flash loan liquidations
│   ├── jit-liquidity-bot.js      # JIT liquidity provision
│   └── yield-farming-bot.js      # Yield farming
├── config/                        # Configuration
│   └── networks.js               # Multi-chain network configs
├── contracts/                     # Smart contracts
│   └── UniswapFlashLiquidator.sol
├── docs/                          # Documentation
│   ├── FLASH_LIQUIDATION_BOT.md
│   └── MULTI_CHAIN_EXPANSION.md
├── public/                        # Dashboard UI
│   └── index.html
├── scripts/                       # Deployment scripts
│   ├── deploy-flash-liquidator.cjs
│   └── deploy-*.cjs
├── shared/                        # Shared utilities
│   └── stats-manager.js          # Bot stats tracking
├── archive/                       # Old/archived files
├── run-arbitrage.js              # PM2 entry points
├── run-flash-liquidation.js
├── run-jit.js
├── run-yield.js
├── dashboard-server.js           # Dashboard server
├── ecosystem.config.js           # PM2 configuration
├── hardhat.config.cjs            # Hardhat configuration
├── package.json                  # Dependencies
├── .env                          # Environment variables
└── README.md                     # This file
```

## ⚙️ Configuration

### Environment Variables (.env)
```bash
# Wallet
PRIVATE_KEY=your_private_key_here

# Polygon
POLYGON_RPC_URL=https://polygon-rpc.com
POLYGON_WS_URL=wss://polygon-ws.com  # Optional for JIT bot

# Arbitrum (for multi-chain expansion)
ARBITRUM_RPC_URL=https://arb1.arbitrum.io/rpc
ARBITRUM_CHAIN_ID=42161

# Contracts
FLASH_LIQUIDATOR_CONTRACT_ADDRESS=0xae4F526BD130858fB5A5F96da0A89f69cC561A44

# Dashboard
DASHBOARD_PORT=3000
```

### Network Configuration
Multi-chain configs in `config/networks.js`:
- Polygon (active)
- Arbitrum (ready)
- Optimism (ready)
- Base (ready)
- Avalanche (ready)
- BNB Chain (ready)
- Ethereum (ready)

## 📊 Dashboard

Access at `http://localhost:3000`

**Features:**
- Real-time bot status
- Aggregated statistics
- Individual bot metrics
- Live log streaming
- Start/Stop controls
- WebSocket updates

**Sections:**
- **Working Bots**: JIT, Arbitrage, Flash Liquidation (top)
- **Experimental Bots**: Other bots (bottom)
- **Aggregated Stats**: Total profit, scans, trades, liquidations
- **Contract Addresses**: Deployed contract info

## 💰 Revenue & Performance

### Current (Polygon Only)
- **Flash Liquidation**: ~$200/month (zero capital)
- **Arbitrage**: ~$150/month
- **Yield Farming**: ~$100/month
- **Total**: ~$450/month

### With Multi-Chain (4 Networks)
- **Conservative**: $2,250/month net profit
- **Optimistic**: $6,300/month net profit

See `MULTI_CHAIN_SUMMARY.md` for details.

## 🌐 Multi-Chain Expansion

### Ready for Deployment
- ✅ Arbitrum configuration added
- ✅ Network configs created
- ✅ Deployment scripts ready
- ⏳ Awaiting contract deployment

### Next Steps
1. Deploy Flash Liquidator to Arbitrum
2. Test bots on Arbitrum
3. Deploy to Base and Optimism
4. Create multi-chain dashboard

See `docs/MULTI_CHAIN_EXPANSION.md` for full plan.

## 📚 Documentation

### Current Docs
- `README.md` - This file
- `JIT_BOT_FIX_SUMMARY.md` - JIT bot refactoring details
- `MULTI_CHAIN_SUMMARY.md` - Multi-chain expansion overview
- `DASHBOARD_FIXES.md` - Dashboard improvements
- `DASHBOARD_LAYOUT.md` - Dashboard structure
- `PM2_GUIDE.md` - PM2 usage guide
- `CLEANUP_PLAN.md` - Project cleanup details
- `docs/FLASH_LIQUIDATION_BOT.md` - Flash liquidation guide
- `docs/MULTI_CHAIN_EXPANSION.md` - Detailed expansion plan

### Archived Docs
Old documentation moved to `archive/old-docs/`

## 🔧 Development

### Install Dependencies
```bash
npm install
```

### Compile Contracts
```bash
npx hardhat compile
```

### Deploy Contracts
```bash
# Polygon
npx hardhat run scripts/deploy-flash-liquidator.cjs --network polygon

# Arbitrum
npx hardhat run scripts/deploy-flash-liquidator.cjs --network arbitrum
```

### Test Bots
```bash
# Test individual bot
node run-arbitrage.js

# Test with PM2
pm2 start run-arbitrage.js --name test-arb
pm2 logs test-arb
pm2 delete test-arb
```

## 🛡️ Security

- ✅ Private keys in `.env` (not committed)
- ✅ Flash loans minimize capital risk
- ✅ Gas limits prevent runaway transactions
- ✅ Health factor checks before liquidations
- ✅ Slippage protection on swaps

## 📈 Monitoring

### PM2 Commands
```bash
pm2 list              # List all processes
pm2 logs              # View all logs
pm2 logs arbitrage    # View specific bot logs
pm2 monit             # Real-time monitoring
pm2 restart all       # Restart all bots
pm2 save              # Save current state
pm2 resurrect         # Restore saved state
```

### Dashboard
- Real-time WebSocket updates
- Aggregated statistics
- Per-bot metrics
- Log streaming
- Start/Stop controls

## 🐛 Troubleshooting

### Bot Not Starting
```bash
# Check logs
pm2 logs bot-name --lines 50

# Check environment
cat .env | grep RPC_URL

# Check balance
node -e "const ethers = require('ethers'); const p = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL); p.getBalance(process.env.WALLET_ADDRESS).then(b => console.log(ethers.utils.formatEther(b)))"
```

### Dashboard Not Updating
```bash
# Restart dashboard
pm2 restart dashboard

# Check WebSocket connection (browser console)
# Should show: "WebSocket connected"

# Check stats file
cat logs/bot-stats.json
```

### Low Profitability
- Check gas prices (pause during spikes)
- Verify RPC connection quality
- Check competition (other bots)
- Review profit thresholds in code

## 📝 Recent Changes

### Latest Updates (2025-01-19)
- ✅ Fixed JIT bot (ethers v6 → v5)
- ✅ Added StatsManager integration to all bots
- ✅ Reorganized dashboard (working bots at top)
- ✅ Created multi-chain configuration
- ✅ Added Arbitrum RPC configuration
- ✅ Cleaned up project (archived old files)
- ✅ All 5 bots running on PM2

### Previous Updates
- Flash Liquidation Bot created (zero capital required)
- Dashboard real-time updates fixed
- Aggregated stats working
- PM2 ecosystem configuration

## 🤝 Contributing

This is a personal trading bot system. Not open for contributions.

## 📄 License

MIT License - See LICENSE file

## ⚠️ Disclaimer

This software is for educational purposes. Trading cryptocurrencies involves risk. Use at your own risk.

---

**Status**: ✅ All systems operational
**Network**: Polygon Mainnet
**Bots Running**: 5/5
**Dashboard**: http://localhost:3000
**Next**: Deploy to Arbitrum

