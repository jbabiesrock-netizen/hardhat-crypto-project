# 📊 Dashboard Guide

## Dashboard URL
[https://3000-tnic970ops-hardhatcryp-0199d0574b32.ws-us118.gitpod.io](https://3000-tnic970ops-hardhatcryp-0199d0574b32.ws-us118.gitpod.io)

---

## ✅ What's Working

### Real-Time Updates
- **WebSocket Connection:** ✅ Connected
- **Update Frequency:** Every 1 second
- **Data Source:** `logs/bot-stats.json`
- **Last Update Indicator:** Shows in top-right corner

### Bot Status Display
- **Arbitrage Bot:** ✅ Running, scanning 12 pairs
- **Yield Farming Bot:** ✅ Running, scanning for opportunities
- **Other Bots:** Stopped (not implemented yet)

### Features
- ✅ Real-time status updates
- ✅ Live log display from stats file
- ✅ PM2 log loading (click "📥 DOWNLOAD LOG" button)
- ✅ Aggregated statistics
- ✅ Connection status indicator
- ✅ Last update timestamp

---

## 📊 Dashboard Sections

### 1. Connection Status (Top Right)
```
🟢 Connected (WebSocket)
Last update: 10:20:45 PM
```

**What it means:**
- Green = WebSocket connected and receiving updates
- Shows last time data was received
- Updates every second

### 2. Aggregated Stats
```
Total Profit: $0.00
Total Scans: 0
Successful Trades: 0
Total Liquidations: 0
Gas Spent: 0 MATIC
```

**What it shows:**
- Combined stats from all bots
- Updates in real-time
- Persistent across restarts

### 3. Individual Bot Cards

Each bot shows:
- **Status:** RUNNING / STOPPED
- **Statistics:** Opportunities, trades, profit, etc.
- **Logs:** Last 10 log entries
- **Controls:** START / STOP / DOWNLOAD LOG buttons

---

## 🎯 Active Bots

### 💱 Arbitrage Bot
**Status:** ✅ RUNNING

**What it shows:**
- Opportunities: Number of profitable opportunities found
- Total Trades: Number of trades executed
- Successful: Number of successful trades
- Net Profit: Total profit in MATIC
- Success Rate: Percentage of successful trades

**Current Activity:**
- Scanning 12 trading pairs
- Checking 7 DEXs
- Flash loans enabled
- Volatility monitoring active

**Logs Show:**
- Scan results every 15-45 seconds
- Opportunities found (when available)
- Trade executions
- Errors (if any)

### 🌾 Yield Farming Bot
**Status:** ✅ RUNNING

**What it shows:**
- Active Positions: Number of LP positions
- Total Deposited: Amount deposited in pools
- Total Earned: Fees earned from LPs
- ROI: Return on investment percentage
- Rebalances: Number of position rebalances

**Current Activity:**
- Scanning every 5 minutes
- Looking for 15%+ APY pools
- Needs more capital to deposit

**Logs Show:**
- Scan results
- Pools found
- Deposit attempts
- Balance warnings

---

## 🔧 How to Use

### View Live Logs
1. **Automatic:** Logs update automatically from stats file
2. **Manual:** Click "📥 DOWNLOAD LOG" to load PM2 logs
3. **Scroll:** Logs auto-scroll to bottom

### Load PM2 Logs
Click the "📥 DOWNLOAD LOG" button on any bot card to load the last 50 lines from PM2.

**What you'll see:**
- Recent bot activity
- Scan results
- Opportunities found
- Errors and warnings
- Trade executions

### Monitor Bot Status
Watch the status indicator:
- **RUNNING** (green) = Bot is active
- **STOPPED** (red) = Bot is not running

### Check Last Update
Look at top-right corner:
```
Last update: 10:20:45 PM
```

If this timestamp is old (>5 seconds), refresh the page.

---

## 📈 What Data Updates in Real-Time

### Every 1 Second
- Bot status (running/stopped)
- Statistics (opportunities, trades, profit)
- Logs (last 10 entries)
- Aggregated stats
- Last update timestamp

### What Doesn't Update
- START/STOP buttons (not implemented for PM2 control)
- Contract addresses (static)
- Bot initialization messages (one-time)

---

## 🐛 Troubleshooting

### "Last update" timestamp not changing
**Cause:** WebSocket disconnected or stats file not updating  
**Solution:**
1. Refresh the page
2. Check if bots are running: `pm2 list`
3. Check stats file: `cat logs/bot-stats.json`

### Logs not showing
**Cause:** Bots haven't logged anything yet  
**Solution:**
1. Wait for next scan cycle (15-45 seconds for arbitrage, 5 minutes for yield)
2. Click "📥 DOWNLOAD LOG" to load PM2 logs
3. Check PM2 directly: `pm2 logs arbitrage --lines 20`

### Status shows "STOPPED" but bot is running
**Cause:** Stats file not initialized or bot name mismatch  
**Solution:**
1. Restart the bot: `pm2 restart arbitrage`
2. Check stats file: `cat logs/bot-stats.json | jq '.bots.arbitrage.status'`

### WebSocket shows "🔴 Disconnected"
**Cause:** Dashboard server not running or connection lost  
**Solution:**
1. Check dashboard: `pm2 list | grep dashboard`
2. Restart dashboard: `pm2 restart dashboard`
3. Refresh the page

### No data showing at all
**Cause:** Stats file doesn't exist or is empty  
**Solution:**
1. Check file exists: `ls -la logs/bot-stats.json`
2. Check file content: `cat logs/bot-stats.json`
3. Restart bots to regenerate: `pm2 restart all`

---

## 📊 Understanding the Data

### Opportunities vs Trades
- **Opportunities:** Profitable arbitrage found
- **Trades:** Opportunities that were executed
- **Gap:** Some opportunities may not be executed due to timing or gas

### Success Rate
```
Success Rate = (Successful Trades / Total Trades) × 100%
```

- 100% = All trades profitable
- <100% = Some trades failed or reverted
- 0% = No trades executed yet

### Net Profit
```
Net Profit = Gross Profit - Gas Costs - Fees
```

- Positive = Making money
- Negative = Losing money (shouldn't happen with flash loans)
- Zero = No trades executed yet

---

## 🎯 Expected Behavior

### Normal Operation
```
[10:20:45 PM] 🔍 Scanning for arbitrage opportunities...
[10:20:45 PM] 💰 Trade size: 0.5000 MATIC
[10:20:51 PM] No profitable opportunities found (scanned 12 pairs)
```

**This is normal!** Arbitrage opportunities are rare on mainnet.

### When Opportunity Found
```
[10:20:45 PM] 🎯 ARBITRAGE OPPORTUNITY on WMATIC/USDC!
[10:20:45 PM]    Buy:  QuickSwap = 1.234567
[10:20:45 PM]    Sell: Uniswap = 1.245678
[10:20:45 PM]    Net Profit: 0.012 MATIC (2.5%)
[10:20:45 PM] ⚡ Using FLASH SWAP
[10:20:46 PM] 📤 Sending flash arbitrage transaction...
[10:20:50 PM] ✅ Flash arbitrage successful!
```

### High Volatility Mode
```
[10:20:45 PM] 📊 Volatility INCREASED: 2.5%
[10:20:45 PM] 📊 Scan interval adjusted: 15s (HIGH VOLATILITY)
```

Bot automatically speeds up during volatile markets.

---

## 🔍 Monitoring Commands

### Check Dashboard Status
```bash
pm2 list | grep dashboard
```

### View Dashboard Logs
```bash
pm2 logs dashboard --lines 20
```

### Check WebSocket Connections
```bash
pm2 logs dashboard | grep "WebSocket\|connected"
```

### Test API Endpoint
```bash
curl http://localhost:3000/api/stats | jq
```

### Check Stats File
```bash
cat logs/bot-stats.json | jq '.bots.arbitrage'
```

---

## 📝 API Endpoints

### GET /api/stats
Returns all bot statistics from stats file.

```bash
curl http://localhost:3000/api/stats
```

### GET /api/logs/:bot
Returns last 50 PM2 logs for a bot.

```bash
curl http://localhost:3000/api/logs/arbitrage
```

### GET /api/bot-logs/:bot
Returns logs from stats file for a bot.

```bash
curl http://localhost:3000/api/bot-logs/arbitrage
```

### GET /api/health
Health check endpoint.

```bash
curl http://localhost:3000/api/health
```

### GET /api/balances
Returns wallet token balances.

```bash
curl http://localhost:3000/api/balances
```

---

## 🎨 Dashboard Features

### Auto-Refresh
- Updates every 1 second via WebSocket
- No manual refresh needed
- Shows "Last update" timestamp

### Log Display
- Shows last 10 log entries per bot
- Auto-scrolls to bottom
- Color-coded (errors in red)
- Timestamps included

### Status Indicators
- Green = Running
- Red = Stopped
- Animated pulse effect

### Responsive Design
- Works on desktop and mobile
- Dark theme for easy viewing
- Neon pink/green color scheme

---

## 🚀 Summary

**Dashboard Status:** ✅ Fully Operational

**Features Working:**
- ✅ Real-time WebSocket updates (1 second)
- ✅ Live bot status display
- ✅ Automatic log updates
- ✅ PM2 log loading on demand
- ✅ Aggregated statistics
- ✅ Connection status indicator
- ✅ Last update timestamp

**What to Expect:**
- Arbitrage bot logs every 15-45 seconds
- Yield bot logs every 5 minutes
- Opportunities are rare (be patient!)
- Flash loans will execute automatically when found

**Access:** [Open Dashboard](https://3000-tnic970ops-hardhatcryp-0199d0574b32.ws-us118.gitpod.io)

**Your dashboard is ready to monitor your trading bots!** 🎉
