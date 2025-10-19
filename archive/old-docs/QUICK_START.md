# 🚀 Quick Start Guide

## Access Your System

### Dashboard
**URL:** [https://3000-tnic970ops-hardhatcryp-0199d0574b32.ws-us118.gitpod.io](https://3000-tnic970ops-hardhatcryp-0199d0574b32.ws-us118.gitpod.io)

The dashboard shows:
- ✅ Real-time bot status
- 📊 Live statistics and profits
- 📝 Bot logs
- 💰 Wallet balances
- 🎯 Trading opportunities

---

## Quick Commands

### Check Status
```bash
pm2 list                    # See all running bots
pm2 logs                    # View all logs
pm2 logs arbitrage         # View arbitrage bot logs
pm2 logs yield             # View yield farming bot logs
```

### Control Bots
```bash
pm2 restart all            # Restart all bots
pm2 stop all               # Stop all bots
pm2 start all              # Start all bots
```

### Check Wallet Balance
```bash
node -e "require('dotenv').config(); const ethers = require('ethers'); const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL); provider.getBalance(process.env.WALLET_ADDRESS).then(b => console.log('Balance:', ethers.utils.formatEther(b), 'MATIC'));"
```

---

## What's Running

### ✅ Arbitrage Bot
- **Scans every:** 45 seconds
- **Looking for:** Price differences between DEXs
- **Trade size:** 0.5 MATIC per trade
- **Status:** Running, scanning for opportunities

### ✅ Yield Farming Bot
- **Scans every:** 5 minutes
- **Looking for:** High APY pools (15%+)
- **Status:** Running, found pools but needs more capital

### ✅ Dashboard
- **Updates every:** 2 seconds via WebSocket
- **Shows:** Real-time stats, logs, balances
- **Status:** Running on port 3000

---

## Summary

✅ **System is fully operational**  
✅ **Dashboard is live and updating**  
✅ **Bots are scanning for opportunities**  
⏳ **Waiting for sufficient capital to execute trades**

**Dashboard:** [Open Dashboard](https://3000-tnic970ops-hardhatcryp-0199d0574b32.ws-us118.gitpod.io)

See `SYSTEM_STATUS.md` for complete documentation.
