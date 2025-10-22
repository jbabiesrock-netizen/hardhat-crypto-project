# 🚀 Quick Start Guide - J's Bots Dashboard

**Use this guide whenever you need to start your bots!**

---

## ✅ THE ONE COMMAND YOU NEED

```bash
./bot-manager.sh start
```

**That's it!** This starts everything:
- 📊 Dashboard
- 💱 Arbitrage Bot
- 💚 JIT Liquidity Bot
- ⚡ Flash Liquidation Bot
- 🌾 Yield Farming Bot
- 🔄 Keepalive (auto-starts)

---

## 📋 Other Useful Commands

### **Check Status:**
```bash
./bot-manager.sh status
```
Shows all running bots and their stats

### **Stop All Bots:**
```bash
./bot-manager.sh stop
```
Stops all bots (but keeps them saved)

### **Restart All Bots:**
```bash
./bot-manager.sh restart
```
Restarts all bots

### **View Logs:**
```bash
./bot-manager.sh logs
```
Shows live logs from all bots

### **Quick Stats:**
```bash
./bot-manager.sh stats
```
Shows profit and performance stats

---

## 🌐 Dashboard URL

**Your dashboard is always at port 3000**

In Gitpod, look for the "Ports" tab and click the URL for port 3000, or use the preview URL.

**Current URL:** Check the Ports tab in Gitpod

---

## 🔄 What If Bots Stop?

### **Option 1: Keepalive (Automatic)**
The keepalive service automatically restarts crashed bots every 5 minutes.

### **Option 2: Manual Restart**
```bash
./bot-manager.sh restart
```

### **Option 3: Fresh Start**
```bash
./bot-manager.sh stop
./bot-manager.sh start
```

---

## 📊 Check Everything is Working

```bash
pm2 list
```

You should see:
- ✅ arbitrage - online
- ✅ dashboard - online
- ✅ flash-liquidation - online
- ✅ jit - online
- ✅ yield - online
- ✅ keepalive - online

---

## 🆘 Troubleshooting

### **Dashboard Not Loading:**
```bash
pm2 restart dashboard
pm2 logs dashboard --lines 20
```

### **Bots Not Running:**
```bash
./bot-manager.sh start
```

### **Everything Broken:**
```bash
pm2 delete all
./bot-manager.sh start
```

### **Check Logs:**
```bash
pm2 logs <bot-name> --lines 50

# Examples:
pm2 logs dashboard --lines 50
pm2 logs arbitrage --lines 50
pm2 logs jit --lines 50
```

---

## 🎯 Quick Reference

| Command | What It Does |
|---------|-------------|
| `./bot-manager.sh start` | Start all bots |
| `./bot-manager.sh stop` | Stop all bots |
| `./bot-manager.sh restart` | Restart all bots |
| `./bot-manager.sh status` | Check status |
| `./bot-manager.sh logs` | View logs |
| `./bot-manager.sh stats` | Show stats |
| `pm2 list` | List all processes |
| `pm2 logs <name>` | View specific bot logs |

---

## 🔑 Important Files

**Don't run these (they're for specific tasks):**
- ❌ `keepalive.sh` - Auto-runs via PM2
- ❌ `start-keepalive.sh` - Only for keepalive
- ⚠️ `quick-start.sh` - Old script, use bot-manager.sh instead

**Always use:**
- ✅ `./bot-manager.sh start` - Main command

---

## 💡 Pro Tips

1. **After Gitpod Restart:**
   ```bash
   ./bot-manager.sh start
   ```

2. **Check Dashboard:**
   - Go to Ports tab
   - Click port 3000 URL
   - Should show "J's Bots Dashboard"

3. **Monitor Activity:**
   ```bash
   pm2 logs --lines 20
   ```

4. **Save State:**
   ```bash
   pm2 save
   ```
   (bot-manager.sh does this automatically)

---

## 🎉 Summary

**To start everything:**
```bash
./bot-manager.sh start
```

**To check status:**
```bash
pm2 list
```

**To view dashboard:**
- Check Ports tab for port 3000 URL

**That's all you need to know!** 🚀

---

**Last Updated:** October 21, 2025  
**Your Bots:** J's Bots Dashboard (for the 4 J's!)
