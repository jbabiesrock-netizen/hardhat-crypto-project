# Dashboard Access Guide

## ✅ Issues Fixed

### 1. Multiple Lockfiles Error
**Problem:** Had both `package-lock.json` (npm) and `yarn.lock` (yarn)

**Fixed:** Removed `yarn.lock` - now using npm only

---

## 🌐 Dashboard URL

**Your dashboard is accessible at:**

[https://3000--0199d188-b6e1-79c1-9068-f829b6675462.us-east-1-01.gitpod.dev](https://3000--0199d188-b6e1-79c1-9068-f829b6675462.us-east-1-01.gitpod.dev)

---

## 🔧 If Dashboard Won't Open

### Quick Fix:
```bash
bash stop-bots.sh
bash start-bots.sh
```

### Check if server is running:
```bash
bash check-bots.sh
```

### Manual start:
```bash
node server-integrated.js
```

---

## 📊 What You'll See on Dashboard

1. **Aggregated Stats** - Total profit, scans, trades
2. **Profit Chart** - Real-time cumulative profit graph
3. **RPC Health** - Connection status and response time
4. **Individual Bot Cards** - Status for each of 7 bots:
   - JIT Liquidity Bot (Ethical MEV)
   - Polygon Scalper Bot
   - Liquidation Bot
   - Flash Loan Bot
   - MEV Bot
   - Yield Farming Bot
   - Arbitrage Bot

---

## 🎯 Dashboard Features

### Real-Time Updates
- WebSocket connection for live data
- Updates every few seconds
- Shows bot activity as it happens

### Profit Chart
- Tracks cumulative profit over time
- Updates when trades execute
- Shows last 20 data points

### Bot Controls
- Start/Stop individual bots
- View detailed stats
- Download logs

### RPC Monitoring
- Shows current RPC status
- Response time tracking
- Block number display

---

## 🔍 Troubleshooting

### Dashboard shows "Connecting..."
**Solution:** Refresh the page, server might be restarting

### Dashboard is blank
**Solution:** 
```bash
bash stop-bots.sh
bash start-bots.sh
```

### Can't access URL
**Solution:** Make sure you're using the full Gitpod URL, not localhost

### Server keeps stopping
**Solution:** Check logs for errors:
```bash
tail -50 server.log
```

---

## 📱 Mobile Access

The dashboard URL works on mobile too! Just open the same link on your phone.

**Note:** Screenshot sharing only works on desktop Gitpod.

---

## 🚀 Quick Commands

**Start bots:**
```bash
bash start-bots.sh
```

**Stop bots:**
```bash
bash stop-bots.sh
```

**Check status:**
```bash
bash check-bots.sh
```

**View live logs:**
```bash
tail -f server.log
```

**Check for errors:**
```bash
tail -f server.log | grep "❌"
```

**Watch for opportunities:**
```bash
tail -f server.log | grep "opportunity\|🎯"
```

---

## 📍 Port Information

**Dashboard Port:** 3000  
**Protocol:** HTTP  
**Access:** Public (via Gitpod URL)

**To check ports:**
```bash
gitpod environment port list
```

---

## ✅ Current Status

- ✅ Server running on port 3000
- ✅ Dashboard accessible
- ✅ All 7 bots active
- ✅ WebSocket connected
- ✅ Real-time updates working
- ✅ Profit chart enabled
- ✅ RPC monitoring active

---

## 🔗 Bookmarks

Save these for quick access:

**Dashboard:**
[https://3000--0199d188-b6e1-79c1-9068-f829b6675462.us-east-1-01.gitpod.dev](https://3000--0199d188-b6e1-79c1-9068-f829b6675462.us-east-1-01.gitpod.dev)

**Gitpod Workspace:**
Your current workspace URL

---

## 💡 Tips

1. **Keep dashboard open** - See trades in real-time
2. **Refresh if stuck** - WebSocket reconnects automatically
3. **Check logs** - More detailed info than dashboard
4. **Monitor RPC health** - Shows if connection issues
5. **Watch profit chart** - Visual feedback on performance

---

## 🎨 Dashboard Theme

- **Dark theme** with pink/green accents
- **Retro terminal style** (Courier New font)
- **Animated elements** (glowing text, pulsing indicators)
- **Color-coded status** (green = good, red = error, yellow = warning)

---

Your dashboard is now fully accessible and working! 🎉
