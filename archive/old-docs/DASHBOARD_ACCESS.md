# 🎯 Dashboard Access Guide

## ✅ Dashboard is Running!

Your dashboard is live on **port 3000** and managed by PM2.

## 🌐 How to Access (Gitpod)

### Method 1: PORTS Tab (Easiest)
1. Look at the bottom of your screen for the **PORTS** tab
2. Find port **3000** in the list
3. Click the **🌐 globe icon** or **Open Browser** button
4. Your dashboard will open in a new tab

### Method 2: Manual URL
The dashboard URL follows this pattern:
```
https://3000-[your-workspace-id].gitpod.io
```

Look for the workspace URL in your browser and replace the port number with 3000.

### Method 3: Command Line
```bash
# Get the public URL
echo "Dashboard: https://3000-$(echo $GITPOD_WORKSPACE_URL | cut -d'/' -f3)"
```

## 📊 Dashboard Features

### Main View
- 💰 **Wallet Balance** - Your MATIC and token balances
- 📈 **Bot Status** - Running/stopped bots
- 💵 **Contract Balances** - Funds in your contracts
- 📊 **Statistics** - Trades, profits, uptime

### API Endpoints
You can also access data directly:

```bash
# Health check
curl http://localhost:3000/api/health

# Wallet balances
curl http://localhost:3000/api/balances

# Contract balances
curl http://localhost:3000/api/contracts

# Bot statistics
curl http://localhost:3000/api/stats

# Bot logs
curl http://localhost:3000/api/logs/arbitrage-mainnet
```

## 🔧 Dashboard Management

### Check Status
```bash
pm2 list
```

### View Logs
```bash
pm2 logs dashboard
```

### Restart Dashboard
```bash
pm2 restart dashboard
```

### Stop Dashboard
```bash
pm2 stop dashboard
```

### Start Dashboard
```bash
pm2 start dashboard
```

## 🐛 Troubleshooting

### Dashboard Not Loading?
```bash
# Check if it's running
pm2 list

# Check logs for errors
pm2 logs dashboard --err

# Restart it
pm2 restart dashboard
```

### "Reconnecting" Message?
This usually means:
1. The dashboard is starting up (wait 5-10 seconds)
2. Network issue (refresh the page)
3. API endpoint error (check logs: `pm2 logs dashboard`)

### No Data Showing?
```bash
# Test the API directly
curl http://localhost:3000/api/health
curl http://localhost:3000/api/balances

# If these work, it's a frontend issue - refresh the page
```

### Port Already in Use?
```bash
# Stop the dashboard
pm2 stop dashboard

# Kill any process on port 3000
lsof -ti:3000 | xargs kill -9

# Start dashboard again
pm2 start dashboard
```

## 📱 What You'll See

### Wallet Section
- MATIC balance
- USDC balance
- USDT balance
- WETH balance
- WMATIC balance

### Bot Section
- Bot names (arbitrage-mainnet, yield-mainnet)
- Status (online/stopped)
- Uptime
- Memory usage
- CPU usage
- Restart count

### Contract Section
- FlashArbitrage contract address and balance
- SimpleArbitrage contract address and balance

### Stats Section
- Total running bots
- Total stopped bots
- Aggregated statistics

## 🔄 Auto-Refresh

The dashboard automatically refreshes data every 10 seconds to show:
- Latest balances
- Current bot status
- Updated statistics

## 💡 Tips

1. **Bookmark the URL** - Save it for easy access
2. **Keep it open** - Monitor your bots in real-time
3. **Check regularly** - Watch for errors or stopped bots
4. **Mobile friendly** - Access from your phone

## 🎯 Quick Commands

```bash
# Everything you need
pm2 list                    # See all running processes
pm2 logs                    # See all logs
pm2 logs dashboard          # Dashboard logs only
pm2 logs arbitrage-mainnet  # Arbitrage bot logs
pm2 logs yield-mainnet      # Yield bot logs
pm2 monit                   # Real-time monitoring
```

## ✅ Your Setup

- **Dashboard**: Running on port 3000 ✅
- **Arbitrage Bot**: Running ✅
- **Yield Bot**: Running ✅
- **All managed by PM2**: Persistent across restarts ✅

**You're all set!** 🚀
