# 📱 Mobile Access Guide

## Accessing Your Bots from Mobile

### Option 1: Gitpod Mobile App (Recommended) ⭐

**Best for:** Full terminal access, easy monitoring

1. **Install Gitpod App**
   - iOS: [App Store](https://apps.apple.com/app/gitpod/id1563211474)
   - Android: [Play Store](https://play.google.com/store/apps/details?id=io.gitpod.mobile)

2. **Login**
   - Open app
   - Sign in with GitHub account
   - Your workspace will appear automatically

3. **Access Terminal**
   - Tap on your workspace
   - Terminal is available at the bottom
   - Swipe up for full-screen terminal

4. **Useful Commands**
   ```bash
   # Check bot status
   pm2 list
   
   # View logs
   pm2 logs arbitrage --lines 50
   
   # Restart a bot
   pm2 restart arbitrage
   
   # View dashboard URL
   echo "Dashboard: http://localhost:3000"
   ```

### Option 2: Mobile Web Browser

**Best for:** Quick checks, viewing dashboard

1. **Open Workspace**
   - Go to [gitpod.io/workspaces](https://gitpod.io/workspaces)
   - Login with GitHub
   - Click on your workspace

2. **Access Terminal**
   - Terminal is at the bottom of the screen
   - Use landscape mode for better view
   - Pinch to zoom if needed

3. **View Dashboard**
   - Click on "Ports" tab
   - Find port 3000
   - Click "Open Browser" icon
   - Dashboard opens in new tab

### Option 3: SSH via Termux (Android Advanced)

**Best for:** Power users, native terminal experience

1. **Install Termux**
   - Download from [F-Droid](https://f-droid.org/packages/com.termux/)
   - NOT from Play Store (outdated)

2. **Setup SSH**
   ```bash
   # In Termux
   pkg install openssh
   
   # On your computer, get SSH command:
   gitpod workspace ssh
   
   # Copy the command and run in Termux
   ```

3. **Connect**
   ```bash
   # Example (your command will be different):
   ssh -o StrictHostKeyChecking=no \
       -o UserKnownHostsFile=/dev/null \
       user@workspace-url.gitpod.io
   ```

---

## 🎯 Quick Commands for Mobile

### Check System Status
```bash
# All bots status
pm2 list

# Keepalive status
pm2 logs keepalive --lines 5 --nostream

# System resources
pm2 monit
```

### View Logs
```bash
# Arbitrage bot (Polygon)
pm2 logs arbitrage --lines 50 --nostream

# Arbitrage bot (Arbitrum)
pm2 logs arbitrage-arbitrum --lines 50 --nostream

# All bots
pm2 logs --lines 20 --nostream

# Follow live logs
pm2 logs arbitrage
```

### Restart Bots
```bash
# Restart single bot
pm2 restart arbitrage

# Restart all bots
pm2 restart all

# Restart with ecosystem
pm2 delete all && pm2 start ecosystem.config.js
```

### Check Opportunities
```bash
# Search for opportunities in logs
pm2 logs arbitrage --lines 100 --nostream | grep "OPPORTUNITY"

# Search for successful trades
pm2 logs arbitrage --lines 100 --nostream | grep "SUCCESSFUL"

# Check errors
pm2 logs --lines 50 --nostream | grep -i "error"
```

### View Wallet Balance
```bash
# Check balance via logs
pm2 logs arbitrage --lines 20 --nostream | grep "balance"

# Or use dashboard
curl -s http://localhost:3000/api/balances | jq
```

---

## 📊 Dashboard Access

### From Mobile Browser

1. **Get Dashboard URL**
   ```bash
   # In terminal
   gp url 3000
   ```

2. **Open in Browser**
   - Copy the URL
   - Paste in mobile browser
   - Bookmark for quick access

3. **Dashboard Features**
   - Real-time bot status
   - Individual bot logs
   - Wallet balances
   - Trade statistics
   - Start/stop controls

### Dashboard Shortcuts

**Refresh Logs:**
- Tap 🔄 REFRESH button on each bot section

**Clear Logs:**
- Tap CLEAR button to clean up display

**Auto-Refresh:**
- Logs update every 10 seconds automatically

---

## 🔧 Troubleshooting

### Terminal Too Small
```bash
# Use landscape mode
# Or zoom out (pinch gesture)
# Or use full-screen terminal in app
```

### Can't See Full Output
```bash
# Use --nostream flag
pm2 logs arbitrage --lines 50 --nostream

# Or pipe to less
pm2 logs arbitrage --lines 100 --nostream | less
```

### Keyboard Issues
```bash
# Use on-screen keyboard
# Or connect Bluetooth keyboard
# Or use voice input for simple commands
```

### Connection Lost
```bash
# Workspace may have stopped
# Go to gitpod.io/workspaces
# Click "Start" on your workspace
# Wait 30-60 seconds
# Reconnect
```

---

## 💡 Pro Tips

### 1. Create Aliases
```bash
# Add to ~/.bashrc
alias status='pm2 list'
alias logs='pm2 logs --lines 50 --nostream'
alias restart='pm2 restart all'
alias arb='pm2 logs arbitrage --lines 50 --nostream'
```

### 2. Use Screen/Tmux
```bash
# Install screen
sudo apt-get install screen

# Start screen session
screen -S bots

# Detach: Ctrl+A, then D
# Reattach: screen -r bots
```

### 3. Set Up Notifications
```bash
# Use Telegram bot for alerts
# See OPTIMIZATION_PLAN.md for setup
```

### 4. Bookmark Commands
Save these in your notes app:
```
pm2 list
pm2 logs arbitrage --lines 50 --nostream
pm2 restart all
curl -s http://localhost:3000/api/stats | jq
```

---

## 🚨 Emergency Commands

### Bot Crashed
```bash
pm2 restart all
```

### System Unresponsive
```bash
pm2 kill
pm2 start ecosystem.config.js
./start-keepalive.sh
```

### Check What's Wrong
```bash
pm2 logs --lines 100 --nostream | grep -i "error"
```

### Full System Restart
```bash
pm2 delete all
pm2 start ecosystem.config.js
pm2 save
./start-keepalive.sh
```

---

## 📞 Support

**Issues?**
- Check logs: `pm2 logs --lines 50 --nostream`
- Check status: `pm2 list`
- Check keepalive: `pm2 logs keepalive --lines 10 --nostream`

**Need Help?**
- Review CRITICAL_FIXES_APPLIED.md
- Review OPTIMIZATION_PLAN.md
- Check GitHub issues

---

## ✅ Quick Start Checklist

- [ ] Install Gitpod mobile app
- [ ] Login with GitHub
- [ ] Open workspace
- [ ] Run `pm2 list` to check status
- [ ] Bookmark dashboard URL
- [ ] Test log viewing
- [ ] Practice restart commands
- [ ] Set up aliases (optional)

**You're ready to monitor your bots from anywhere!** 📱🚀
