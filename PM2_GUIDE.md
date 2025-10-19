# 🚀 PM2 Bot Management Guide

## Quick Commands

### Start All Bots
```bash
# Start all bots from ecosystem file
pm2 start bots-ecosystem.config.js

# Or start individual bots
pm2 start bots/arbitrage.js --name "arbitrage"
```

### View Status
```bash
# List all running bots
pm2 list

# Real-time monitoring dashboard
pm2 monit

# View logs
pm2 logs

# View specific bot logs
pm2 logs arbitrage-bot
```

### Control Bots
```bash
# Stop a bot
pm2 stop arbitrage-bot

# Restart a bot
pm2 restart arbitrage-bot

# Delete a bot
pm2 delete arbitrage-bot

# Stop all bots
pm2 stop all

# Restart all bots
pm2 restart all

# Delete all bots
pm2 delete all
```

### Save Configuration
```bash
# Save current PM2 process list (important!)
pm2 save

# This makes your bots persist across workspace restarts
```

## 📋 Available Bots

Your `bots-ecosystem.config.js` includes:

1. **arbitrage-bot** - Standard arbitrage trading
2. **flash-loan-bot** - Flash loan execution
3. **mev-bot** - MEV extraction
4. **liquidation-bot** - Liquidation monitoring
5. **jit-liquidity-bot** - Just-in-time liquidity
6. **yield-farming-bot** - Yield farming automation

## 🎯 Recommended Workflow

### 1. Start One Bot at a Time (Testing)
```bash
# Start just the arbitrage bot
pm2 start bots/arbitrage.js --name "arbitrage"

# Watch the logs
pm2 logs arbitrage

# If it works, save it
pm2 save
```

### 2. Start All Bots (Production)
```bash
# Start all bots from ecosystem file
pm2 start bots-ecosystem.config.js

# View status
pm2 list

# Save configuration
pm2 save
```

### 3. Monitor Performance
```bash
# Real-time dashboard
pm2 monit

# View metrics
pm2 show arbitrage-bot

# Check memory usage
pm2 list
```

## 📊 Understanding PM2 Output

### `pm2 list` Output
```
┌─────┬──────────────────┬─────────┬─────────┬──────────┬────────┐
│ id  │ name             │ mode    │ status  │ cpu      │ memory │
├─────┼──────────────────┼─────────┼─────────┼──────────┼────────┤
│ 0   │ arbitrage-bot    │ fork    │ online  │ 0%       │ 45.2mb │
│ 1   │ flash-loan-bot   │ fork    │ online  │ 0%       │ 38.1mb │
└─────┴──────────────────┴─────────┴─────────┴──────────┴────────┘
```

**Status meanings:**
- `online` ✅ - Bot is running
- `stopped` ⏸️ - Bot is stopped
- `errored` ❌ - Bot crashed
- `launching` 🚀 - Bot is starting

### `pm2 logs` Output
```
[TAILING] Tailing last 15 lines for [all] processes
0|arbitrage-bot  | 🔍 Scanning for arbitrage opportunities...
0|arbitrage-bot  | ✅ Found opportunity: 2.5% profit
1|flash-loan-bot | 💰 Executing flash loan...
```

## 🔧 Troubleshooting

### Bot Won't Start
```bash
# Check error logs
pm2 logs arbitrage-bot --err

# View detailed info
pm2 show arbitrage-bot

# Try restarting
pm2 restart arbitrage-bot
```

### Bot Keeps Crashing
```bash
# Check error logs
pm2 logs arbitrage-bot --err --lines 50

# Check if it's a memory issue
pm2 list

# Increase memory limit in bots-ecosystem.config.js
# Change: max_memory_restart: '2G'
```

### Clear Logs
```bash
# Flush all logs
pm2 flush

# Or delete log files manually
rm -rf logs/*.log
```

## 📁 Log Files

Logs are saved in `./logs/` directory:
- `arbitrage-out.log` - Standard output
- `arbitrage-error.log` - Error output

```bash
# View logs with tail
tail -f logs/arbitrage-out.log

# View error logs
tail -f logs/arbitrage-error.log

# View all logs
tail -f logs/*.log
```

## ⚙️ Advanced Configuration

### Edit Ecosystem File
```bash
# Edit the bot configuration
nano bots-ecosystem.config.js

# After editing, reload
pm2 reload bots-ecosystem.config.js
```

### Environment Variables
Bots automatically load from `.env` file. To override:
```bash
# Start with custom env
pm2 start bots/arbitrage.js --name "arbitrage" --env production

# Or edit bots-ecosystem.config.js:
env: {
  NODE_ENV: 'production',
  MIN_PROFIT_THRESHOLD: '10'
}
```

### Auto-Restart on File Changes (Development)
```bash
# Watch for file changes and auto-restart
pm2 start bots/arbitrage.js --name "arbitrage" --watch

# Or in ecosystem file:
watch: true
```

## 🔄 Workspace Restart

When your Gitpod workspace restarts:

```bash
# PM2 should auto-restore your bots if you ran:
pm2 save

# If not, manually start them:
pm2 start bots-ecosystem.config.js

# Or resurrect saved processes:
pm2 resurrect
```

## 📝 Common Workflows

### Start Trading (First Time)
```bash
# 1. Start one bot to test
pm2 start bots/arbitrage.js --name "arbitrage"

# 2. Watch logs
pm2 logs arbitrage

# 3. If working, save
pm2 save

# 4. Start more bots
pm2 start bots-ecosystem.config.js

# 5. Save again
pm2 save
```

### Daily Monitoring
```bash
# Check status
pm2 list

# View logs
pm2 logs --lines 50

# Check performance
pm2 monit
```

### Stop Trading
```bash
# Stop all bots
pm2 stop all

# Or stop specific bot
pm2 stop arbitrage-bot
```

### Update Bot Code
```bash
# 1. Stop the bot
pm2 stop arbitrage-bot

# 2. Edit the code
nano bots/arbitrage.js

# 3. Restart the bot
pm2 restart arbitrage-bot

# 4. Watch logs
pm2 logs arbitrage-bot
```

## 🎯 Best Practices

1. **Start one bot at a time** - Test each bot individually
2. **Monitor logs** - Always watch logs when starting
3. **Save configuration** - Run `pm2 save` after starting bots
4. **Check memory** - Monitor memory usage with `pm2 list`
5. **Review logs daily** - Check for errors and opportunities
6. **Test on testnet first** - Make sure everything works before mainnet

## ⚠️ Important Notes

- **Testnet vs Mainnet**: Your contracts are on Polygon Amoy testnet. Make sure bots are configured for testnet.
- **Gas Costs**: Monitor gas costs - they can eat into profits
- **Rate Limits**: Some RPC providers have rate limits
- **Memory**: Bots will auto-restart if they exceed memory limit
- **Logs**: Logs can grow large - flush them periodically with `pm2 flush`

## 🆘 Emergency Stop

If something goes wrong:
```bash
# Stop everything immediately
pm2 stop all

# Or kill all PM2 processes
pm2 kill
```

## 📞 Need Help?

Check logs first:
```bash
pm2 logs --err --lines 100
```

Common issues:
- **Connection errors**: Check RPC URL in `.env`
- **Out of gas**: Add more MATIC to wallet
- **Contract errors**: Verify contract addresses in `.env`
- **Memory errors**: Increase `max_memory_restart` in ecosystem file
