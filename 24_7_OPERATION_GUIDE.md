# 🌙 24/7 Bot Operation Guide

Keep your bots running through the night and beyond!

---

## ✅ Already Done

Your bots are configured to run 24/7:
- ✅ PM2 process manager installed
- ✅ Bots saved to PM2
- ✅ Auto-restart on crash enabled
- ✅ Startup script configured

---

## 🚀 Quick Start

### Check if bots are running
```bash
./bot-manager.sh status
```

### Start keep-alive monitor (optional)
```bash
# Run in background
./keep-alive.sh &

# Or use PM2 to manage it
pm2 start keep-alive.sh --name keep-alive --interpreter bash
```

---

## 🔄 How It Works

### PM2 Auto-Restart
PM2 automatically restarts bots if they crash:
- **Max restarts**: 10 times
- **Min uptime**: 10 seconds (must run this long to count as stable)
- **Restart delay**: 4 seconds between restarts

### Keep-Alive Script (Optional)
Extra safety net that checks every 60 seconds:
- Monitors all bots
- Restarts any that stopped
- Logs all activity to `logs/keep-alive.log`

---

## 🌐 Gitpod Considerations

**Important:** Gitpod workspaces have limitations:

### Free Tier
- **50 hours/month** of workspace time
- Workspace **stops after 30 minutes** of inactivity
- Workspace **deleted after 14 days** of inactivity

### Paid Tier ($9/month)
- **100 hours/month** of workspace time
- Longer inactivity timeout
- Better for 24/7 operation

### Keeping Workspace Alive
Gitpod workspaces sleep when inactive. To keep them alive:

1. **Keep a browser tab open** with the dashboard
2. **Use a ping service** to hit your dashboard URL every 5 minutes
3. **Upgrade to paid tier** for longer timeouts

---

## 💡 Better Options for 24/7

### Option 1: VPS (Recommended)
Run bots on a real server that never sleeps:

**Providers:**
- **DigitalOcean** - $6/month (1GB RAM)
- **Linode** - $5/month (1GB RAM)
- **Vultr** - $6/month (1GB RAM)
- **AWS Lightsail** - $3.50/month (512MB RAM)

**Setup:**
```bash
# 1. Create VPS with Ubuntu
# 2. SSH into server
ssh root@your-server-ip

# 3. Clone your repo
git clone https://github.com/tnic970-ops/hardhat-crypto-project.git
cd hardhat-crypto-project

# 4. Install Node.js
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 5. Install PM2 globally
sudo npm install -g pm2

# 6. Install dependencies
npm install

# 7. Setup environment
cp .env.example .env
nano .env  # Add your keys

# 8. Start bots
./bot-manager.sh start

# 9. Setup auto-start on reboot
pm2 save
pm2 startup
# Follow the command it gives you

# 10. Done! Bots run 24/7
```

### Option 2: Railway.app (Easiest)
Deploy with one click:

1. Go to [railway.app](https://railway.app)
2. Connect your GitHub repo
3. Add environment variables
4. Deploy
5. Bots run 24/7 automatically

**Cost:** $5/month (500 hours)

### Option 3: Render.com (Free Tier Available)
Similar to Railway:

1. Go to [render.com](https://render.com)
2. Connect GitHub
3. Create "Background Worker"
4. Add start command: `./bot-manager.sh start && tail -f /dev/null`
5. Deploy

**Cost:** Free tier available (limited hours)

---

## 📊 Monitoring 24/7 Bots

### Check Status Remotely
```bash
# SSH into your server
ssh user@your-server-ip

# Check status
cd hardhat-crypto-project
./bot-manager.sh status
./bot-manager.sh stats
```

### Setup Alerts (Optional)

#### Telegram Alerts
Add to your bots to get notifications:
```bash
npm install node-telegram-bot-api
```

Then add to each bot:
```javascript
const TelegramBot = require('node-telegram-bot-api');
const bot = new TelegramBot('YOUR_BOT_TOKEN', {polling: false});

// Send alert
bot.sendMessage('YOUR_CHAT_ID', '🚨 Bot alert: Something happened!');
```

#### Email Alerts
Use a service like SendGrid or Mailgun to email you when:
- Bot finds opportunity
- Bot executes trade
- Bot crashes
- Profit threshold reached

---

## 🔧 Maintenance

### Daily Checks
```bash
# Check if bots are running
./bot-manager.sh status

# Check profits
./bot-manager.sh stats

# Check for errors
./bot-manager.sh logs | grep "❌"
```

### Weekly Tasks
```bash
# Update code
git pull

# Restart bots with new code
./bot-manager.sh restart

# Check disk space
df -h

# Check memory usage
free -h
```

### Monthly Tasks
```bash
# Update dependencies
npm update

# Clean up old logs
pm2 flush

# Backup stats
cp logs/bot-stats.json backups/bot-stats-$(date +%Y%m%d).json
```

---

## 🚨 Troubleshooting

### Bots stopped overnight
```bash
# Check PM2 logs
pm2 logs --lines 100

# Restart everything
./bot-manager.sh fix
```

### Out of memory
```bash
# Check memory
free -h

# Restart bots to free memory
./bot-manager.sh restart
```

### Gitpod workspace stopped
```bash
# Workspace auto-stops after inactivity
# Just reopen it and bots will auto-start

# Or use keep-alive service:
# https://uptimerobot.com (free)
# Ping your dashboard URL every 5 minutes
```

### Lost connection to RPC
```bash
# Check if RPC is working
curl -X POST https://polygon-rpc.com \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}'

# If not, update RPC in .env
nano .env
# Change POLYGON_RPC_URL to backup RPC

# Restart bots
./bot-manager.sh restart
```

---

## 📱 Mobile Monitoring

### Option 1: Termius App
- Install Termius on phone
- Add your server
- SSH from anywhere
- Run `./bot-manager.sh status`

### Option 2: Web Dashboard
- Access dashboard from phone browser
- Your Gitpod URL or VPS IP:3000
- View stats on the go

### Option 3: PM2 Plus (Paid)
- Professional monitoring
- Mobile app
- Alerts and notifications
- $15/month

---

## 💰 Cost Comparison

| Option | Cost/Month | Uptime | Ease | Best For |
|--------|-----------|--------|------|----------|
| **Gitpod Free** | $0 | ~50 hours | Easy | Testing |
| **Gitpod Paid** | $9 | ~100 hours | Easy | Part-time |
| **VPS** | $5-10 | 24/7 | Medium | Full-time |
| **Railway** | $5 | 24/7 | Easy | Full-time |
| **Render** | $0-7 | 24/7 | Easy | Full-time |

**Recommendation:** Start with Gitpod to test, then move to VPS for 24/7 operation.

---

## 🎯 Current Setup (Gitpod)

Your bots will:
- ✅ Auto-start when workspace opens
- ✅ Auto-restart if they crash
- ✅ Save state every hour
- ⚠️ Stop when workspace sleeps (after 30 min inactivity)

**To keep running overnight in Gitpod:**
1. Keep browser tab open
2. Use UptimeRobot to ping dashboard every 5 minutes
3. Or upgrade to paid Gitpod tier

**For true 24/7:** Move to VPS (see Option 1 above)

---

## 📋 Quick Commands

```bash
# Check if running
./bot-manager.sh status

# See profits
./bot-manager.sh stats

# Watch activity
./bot-manager.sh logs

# Restart everything
./bot-manager.sh restart

# Start keep-alive monitor
./keep-alive.sh &

# Check keep-alive logs
tail -f logs/keep-alive.log
```

---

## 🎉 You're Set!

Your bots are configured to run 24/7 with:
- ✅ Auto-restart on crash
- ✅ State persistence
- ✅ Easy management via CLI
- ✅ Optional keep-alive monitor

For true 24/7 operation, consider moving to a VPS! 🚀
