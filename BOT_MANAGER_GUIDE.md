# 🤖 Bot Manager - Simple CLI Tool

**Forget the problematic dashboard!** Use this simple command-line tool instead.

---

## 🚀 Quick Start

```bash
# Make it executable (first time only)
chmod +x bot-manager.sh

# Show status
./bot-manager.sh status

# Show detailed stats
./bot-manager.sh stats

# View logs
./bot-manager.sh logs
```

---

## 📋 All Commands

### Status & Monitoring
```bash
./bot-manager.sh status          # Show all bots status
./bot-manager.sh stats           # Show detailed statistics
./bot-manager.sh logs            # Show all logs (live)
./bot-manager.sh logs arbitrage  # Show specific bot logs
```

### Start/Stop/Restart
```bash
# All bots
./bot-manager.sh start           # Start all bots
./bot-manager.sh stop            # Stop all bots
./bot-manager.sh restart         # Restart all bots

# Specific bot
./bot-manager.sh start arbitrage    # Start arbitrage bot
./bot-manager.sh stop jit           # Stop JIT bot
./bot-manager.sh restart yield      # Restart yield bot
```

### Maintenance
```bash
./bot-manager.sh fix             # Quick fix for common issues
./bot-manager.sh cleanup         # Clean up and reset PM2
./bot-manager.sh help            # Show help
```

---

## 🎯 Common Tasks

### Check if bots are running
```bash
./bot-manager.sh status
```

### See how much profit you've made
```bash
./bot-manager.sh stats
```

### Watch live activity
```bash
./bot-manager.sh logs
# Press Ctrl+C to exit
```

### Restart a stuck bot
```bash
./bot-manager.sh restart arbitrage
```

### Fix everything when things break
```bash
./bot-manager.sh fix
```

---

## 🤖 Available Bots

- **jit** - JIT Liquidity Bot
- **arbitrage** - Arbitrage Bot
- **yield** - Yield Farming Bot
- **flash-liquidation** - Flash Liquidation Bot
- **dashboard** - Web Dashboard (optional)

---

## 💡 Pro Tips

### 1. Create aliases for quick access
Add to your `~/.bashrc` or `~/.zshrc`:
```bash
alias bots='./bot-manager.sh status'
alias bot-stats='./bot-manager.sh stats'
alias bot-logs='./bot-manager.sh logs'
alias bot-fix='./bot-manager.sh fix'
```

Then just type:
```bash
bots        # Show status
bot-stats   # Show stats
bot-logs    # Show logs
```

### 2. Monitor in real-time
```bash
# Watch status update every 2 seconds
watch -n 2 './bot-manager.sh status'

# Or use PM2's built-in monitor
pm2 monit
```

### 3. Auto-start on reboot
```bash
# Save current state
pm2 save

# Setup auto-start
pm2 startup

# Follow the instructions it gives you
```

---

## 🚨 Troubleshooting

### Bots won't start
```bash
./bot-manager.sh fix
```

### Dashboard shows wrong status
```bash
# Ignore the dashboard, use CLI instead
./bot-manager.sh status
```

### Port 3000 already in use
```bash
./bot-manager.sh fix
# This kills any process on port 3000
```

### PM2 is acting weird
```bash
./bot-manager.sh cleanup
./bot-manager.sh start
```

### Want to see what's happening
```bash
./bot-manager.sh logs
# Or for specific bot:
./bot-manager.sh logs arbitrage
```

---

## 📊 Understanding the Output

### Status Command
```
✅ arbitrage: running    # Bot is working
⏸️  mev: stopped         # Bot is not running
❌ bot: error           # Bot has an error
```

### Stats Command
Shows:
- **Total Profit**: Combined profit from all bots
- **Total Scans**: How many times bots checked for opportunities
- **Successful Trades**: Number of profitable trades executed
- **Per-Bot Stats**: Individual performance

### Logs Command
Shows real-time activity:
- `🚀` Bot started
- `💰` Opportunity found
- `✅` Trade executed
- `❌` Error occurred

---

## 🎓 Examples

### Morning Routine
```bash
# Check if everything is running
./bot-manager.sh status

# See overnight profits
./bot-manager.sh stats

# Watch for a minute
./bot-manager.sh logs
# Press Ctrl+C after watching
```

### Restart Everything
```bash
./bot-manager.sh restart
```

### Check Specific Bot
```bash
# Is arbitrage bot finding opportunities?
./bot-manager.sh logs arbitrage
```

### Emergency Fix
```bash
# Something's broken, fix it!
./bot-manager.sh fix
```

---

## 🆚 CLI vs Dashboard

| Feature | CLI Tool | Web Dashboard |
|---------|----------|---------------|
| **Reliability** | ✅ Always works | ❌ Often breaks |
| **Speed** | ✅ Instant | ⏳ Slow to load |
| **Real-time** | ✅ Live logs | ⚠️ Updates delayed |
| **Control** | ✅ Full control | ❌ Buttons don't work |
| **Stats** | ✅ Accurate | ⚠️ Sometimes stale |
| **Ease of use** | ✅ Simple commands | ❌ Browser issues |

**Recommendation:** Use the CLI tool for everything. Only use the dashboard if you want a pretty visual display.

---

## 🔥 Quick Reference Card

```bash
# Most used commands
./bot-manager.sh status    # Check status
./bot-manager.sh stats     # See profits
./bot-manager.sh logs      # Watch activity
./bot-manager.sh fix       # Fix problems

# Control
./bot-manager.sh start     # Start all
./bot-manager.sh stop      # Stop all
./bot-manager.sh restart   # Restart all

# Help
./bot-manager.sh help      # Show all commands
```

---

## 💪 Why This is Better

1. **No browser needed** - Works in terminal
2. **No cache issues** - Always fresh data
3. **No port conflicts** - Doesn't need port 3000
4. **Faster** - Instant response
5. **More reliable** - Direct PM2 access
6. **Better logs** - Real-time streaming
7. **Easier** - Simple commands

---

## 🎉 You're Done!

You now have a simple, reliable way to manage your bots. No more fighting with the dashboard!

**Bookmark this:**
```bash
./bot-manager.sh status && ./bot-manager.sh stats
```

This shows you everything you need in one command! 🚀
