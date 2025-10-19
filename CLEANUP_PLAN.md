# Project Cleanup Plan

## ✅ KEEP - Currently Working Files

### Core Bot Files (bots/)
- ✅ `arbitrage.js` - Running on PM2
- ✅ `flash-liquidation-bot.js` - Running on PM2
- ✅ `jit-liquidity-bot.js` - Running on PM2
- ✅ `yield-farming-bot.js` - Running on PM2

### Run Scripts (Root)
- ✅ `run-arbitrage.js` - PM2 entry point
- ✅ `run-flash-liquidation.js` - PM2 entry point
- ✅ `run-jit.js` - PM2 entry point
- ✅ `run-yield.js` - PM2 entry point

### Dashboard
- ✅ `dashboard-server.js` - Running on PM2
- ✅ `public/index.html` - Dashboard UI
- ✅ `index.html` - Dashboard UI (synced with public/)

### Configuration
- ✅ `.env` - Environment variables
- ✅ `hardhat.config.cjs` - Hardhat configuration
- ✅ `package.json` - Dependencies
- ✅ `ecosystem.config.js` - PM2 configuration
- ✅ `config/networks.js` - Multi-chain config

### Shared Utilities
- ✅ `shared/stats-manager.js` - Bot stats tracking

### Contracts & Scripts
- ✅ `contracts/` - Smart contracts
- ✅ `scripts/deploy-*.cjs` - Deployment scripts

### Documentation (Recent & Useful)
- ✅ `JIT_BOT_FIX_SUMMARY.md` - Just created
- ✅ `MULTI_CHAIN_SUMMARY.md` - Just created
- ✅ `DASHBOARD_FIXES.md` - Just created
- ✅ `DASHBOARD_LAYOUT.md` - Just created
- ✅ `docs/MULTI_CHAIN_EXPANSION.md` - Just created
- ✅ `docs/FLASH_LIQUIDATION_BOT.md` - Just created

## 🗑️ ARCHIVE - Old/Duplicate/Unused Files

### Old Bot Files (bots/)
- ❌ `flash-loan-bot-integrated.js` - Old version
- ❌ `flash-loan-bot.js` - Old version
- ❌ `live-liquidation-bot.cjs` - Old version
- ❌ `live-poly-bot.cjs` - Old version
- ❌ `mev-bot-live.cjs` - Old version
- ❌ `mev-bot.js` - Not used

### Duplicate Root Files
- ❌ `jit-liquidity-bot.js` - Duplicate (keep in bots/)
- ❌ `yield-farming-bot.js` - Duplicate (keep in bots/)
- ❌ `mev-bot.js` - Duplicate (keep in bots/)
- ❌ `flash-loan-bot-integrated.js` - Old
- ❌ `bot.js` - Old/generic

### Old Run Scripts
- ❌ `run-liquidation.js` - Old version
- ❌ `live-poly-bot.js` - Old

### Old Dashboard Files
- ❌ `server-integrated.js` - Old
- ❌ `simple-dashboard.js` - Old
- ❌ `index.html.backup` - Backup

### Old Shell Scripts
- ❌ `start-all-bots.sh` - Use PM2 instead
- ❌ `start-bots-safe.sh` - Use PM2 instead
- ❌ `start-bots.sh` - Use PM2 instead
- ❌ `stop-bots.sh` - Use PM2 instead
- ❌ `start-dashboard-persistant.sh` - Use PM2 instead
- ❌ `start-dashboard-simple.sh` - Use PM2 instead
- ❌ `start-dashboard.sh` - Use PM2 instead
- ❌ `start-mainnet-bots.sh` - Use PM2 instead
- ❌ `check-bots.sh` - Use `pm2 list` instead
- ❌ `check-dashboard.sh` - Use `pm2 logs dashboard` instead
- ❌ `check-status.sh` - Use `pm2 status` instead
- ❌ `quick-start.sh` - Outdated
- ❌ `verify-production.sh` - Outdated

### Old Utility Scripts
- ❌ `alert-system.js` - Not integrated
- ❌ `check-approvals.js` - One-time use
- ❌ `check-balance.js` - One-time use
- ❌ `check-my-nfts.js` - One-time use
- ❌ `check-nfts.js` - One-time use
- ❌ `refresh-balances.js` - One-time use
- ❌ `test-rpc-fallback.js` - Test file
- ❌ `uniswap-helper.js` - Old helper

### Old Documentation (Outdated)
- ❌ `BOTS_UPDATED.md` - Outdated
- ❌ `BOT_CAPITAL_REQUIREMENTS.md` - Outdated
- ❌ `CLEANUP_SUMMARY.md` - Old cleanup
- ❌ `DASHBOARD_ACCESS.md` - Outdated
- ❌ `DASHBOARD_GUIDE.md` - Outdated
- ❌ `DEPLOYMENT_SUCCESS.md` - Old deployment
- ❌ `FLASH_LOANS_GUIDE.md` - Outdated
- ❌ `FLASH_LOAN_GUIDE.md` - Duplicate
- ❌ `FLASH_LOAN_QUICKSTART.md` - Outdated
- ❌ `MAINNET_READY.md` - Outdated
- ❌ `MORNING_STATUS.md` - Old status
- ❌ `OLD_CONTRACTS_PLAN.md` - Old plan
- ❌ `OPTIMIZATION_SUMMARY.md` - Old summary
- ❌ `PM2_GUIDE.md` - Basic info (can keep if useful)
- ❌ `PRODUCTION_SETUP.md` - Outdated
- ❌ `QUICK_START.md` - Outdated
- ❌ `REALITY_CHECK.md` - Old check
- ❌ `SECURITY_CHECKLIST.md` - Old checklist
- ❌ `SECURITY_CLEANUP.md` - Old cleanup
- ❌ `SIMPLE_MIGRATION_PLAN.md` - Old plan
- ❌ `START_HERE.md` - Outdated
- ❌ `SYSTEM_STATUS.md` - Old status
- ❌ `WALLET_MIGRATION.md` - Old migration

### Old Config Files
- ❌ `bots-ecosystem.config.js` - Old PM2 config
- ❌ `server.log` - Log file

### Old Data Files
- ❌ `liquidation-targets.json` - Old data

## 📁 Archive Structure

```
archive/
├── old-bots/
│   ├── flash-loan-bot-integrated.js
│   ├── flash-loan-bot.js
│   ├── live-liquidation-bot.cjs
│   ├── live-poly-bot.cjs
│   ├── mev-bot-live.cjs
│   └── mev-bot.js
├── old-scripts/
│   ├── run-liquidation.js
│   ├── live-poly-bot.js
│   ├── alert-system.js
│   ├── check-*.js
│   ├── refresh-balances.js
│   ├── test-rpc-fallback.js
│   └── uniswap-helper.js
├── old-shell-scripts/
│   ├── start-*.sh
│   ├── stop-*.sh
│   ├── check-*.sh
│   └── verify-*.sh
├── old-dashboard/
│   ├── server-integrated.js
│   ├── simple-dashboard.js
│   └── index.html.backup
├── old-docs/
│   ├── BOTS_UPDATED.md
│   ├── BOT_CAPITAL_REQUIREMENTS.md
│   ├── CLEANUP_SUMMARY.md
│   ├── DASHBOARD_ACCESS.md
│   ├── DASHBOARD_GUIDE.md
│   ├── DEPLOYMENT_SUCCESS.md
│   ├── FLASH_LOANS_GUIDE.md
│   ├── FLASH_LOAN_GUIDE.md
│   ├── FLASH_LOAN_QUICKSTART.md
│   ├── MAINNET_READY.md
│   ├── MORNING_STATUS.md
│   ├── OLD_CONTRACTS_PLAN.md
│   ├── OPTIMIZATION_SUMMARY.md
│   ├── PRODUCTION_SETUP.md
│   ├── QUICK_START.md
│   ├── REALITY_CHECK.md
│   ├── SECURITY_CHECKLIST.md
│   ├── SECURITY_CLEANUP.md
│   ├── SIMPLE_MIGRATION_PLAN.md
│   ├── START_HERE.md
│   ├── SYSTEM_STATUS.md
│   └── WALLET_MIGRATION.md
├── old-config/
│   ├── bots-ecosystem.config.js
│   └── server.log
└── old-data/
    └── liquidation-targets.json
```

## 📋 Clean Project Structure (After Cleanup)

```
hardhat-crypto-project/
├── bots/                          # Active bot implementations
│   ├── arbitrage.js              ✅ Running
│   ├── flash-liquidation-bot.js  ✅ Running
│   ├── jit-liquidity-bot.js      ✅ Running
│   └── yield-farming-bot.js      ✅ Running
├── config/                        # Configuration
│   └── networks.js               ✅ Multi-chain config
├── contracts/                     # Smart contracts
├── docs/                          # Current documentation
│   ├── FLASH_LIQUIDATION_BOT.md  ✅ Current
│   └── MULTI_CHAIN_EXPANSION.md  ✅ Current
├── public/                        # Dashboard UI
│   └── index.html                ✅ Dashboard
├── scripts/                       # Deployment scripts
│   └── deploy-*.cjs              ✅ Active
├── shared/                        # Shared utilities
│   └── stats-manager.js          ✅ Active
├── archive/                       # Old files (organized)
├── run-arbitrage.js              ✅ PM2 entry
├── run-flash-liquidation.js      ✅ PM2 entry
├── run-jit.js                    ✅ PM2 entry
├── run-yield.js                  ✅ PM2 entry
├── dashboard-server.js           ✅ Running
├── index.html                    ✅ Dashboard (synced)
├── ecosystem.config.js           ✅ PM2 config
├── hardhat.config.cjs            ✅ Hardhat
├── package.json                  ✅ Dependencies
├── .env                          ✅ Environment
├── JIT_BOT_FIX_SUMMARY.md        ✅ Recent
├── MULTI_CHAIN_SUMMARY.md        ✅ Recent
├── DASHBOARD_FIXES.md            ✅ Recent
├── DASHBOARD_LAYOUT.md           ✅ Recent
└── README.md                     ✅ Main docs
```

## 🎯 Benefits of Cleanup

1. **Clarity** - Easy to see what's active vs archived
2. **Maintenance** - Only maintain current files
3. **Onboarding** - New developers see clean structure
4. **Safety** - Old files preserved in archive
5. **Performance** - Fewer files to scan/index

## ⚠️ Safety Notes

- All files moved to `archive/` not deleted
- Can restore any file if needed
- PM2 processes won't be affected
- `.env` and configs stay in place
- Git history preserved

