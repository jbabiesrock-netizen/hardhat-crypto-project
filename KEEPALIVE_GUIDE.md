# 🔄 Keepalive Guide for Gitpod Environment

**Purpose:** Keep your bot system running 24/7 in Gitpod  
**Status:** ✅ Implemented and Active

---

## 🚨 Important: Gitpod Timeout Limitations

### **The Reality:**

Gitpod workspaces have **inactivity timeouts** that will stop your environment:

- **Free Tier:** ~30 minutes of inactivity
- **Paid Tiers:** Configurable, but still has limits
- **No True 24/7:** Gitpod is designed for development, not production hosting

### **What This Means:**

Your bots **CANNOT run 24/7** on Gitpod without manual intervention. The workspace will eventually stop after inactivity.

### **Why UptimeRobot Doesn't Work:**

- Pinging the dashboard doesn't count as "user activity"
- Gitpod tracks actual user interaction (keyboard, mouse, terminal)
- HTTP requests to your workspace don't prevent timeout
- Only real user activity keeps workspace alive

---

## ✅ What We've Implemented

### **1. Keepalive Service**

A PM2-managed service that:
- Checks bot status every 5 minutes
- Restarts bots if they crash
- Creates activity markers
- Logs all activity

**Files:**
- `keepalive.sh` - Main keepalive script
- `start-keepalive.sh` - Startup script
- `.gitpod.yml` - Auto-starts on workspace launch

### **2. PM2 Persistence**

- All bots saved to PM2 dump file
- Auto-resurrect on workspace restart
- Crash recovery and auto-restart

### **3. Auto-Start on Launch**

- `.gitpod.yml` configured to start all bots
- Keepalive service starts automatically
- Dashboard launches on port 3000

---

## 🎯 How to Use

### **Starting Everything:**

```bash
# Start all bots and keepalive
./start-keepalive.sh

# Or manually start keepalive
pm2 start keepalive.sh --name keepalive --interpreter bash
pm2 save
```

### **Checking Status:**

```bash
# Check all processes
pm2 list

# Check keepalive logs
pm2 logs keepalive --lines 20

# Check bot logs
pm2 logs arbitrage --lines 20
```

### **Stopping Keepalive:**

```bash
pm2 stop keepalive
pm2 delete keepalive
pm2 save
```

---

## 📊 What Keepalive Does

### **Every 5 Minutes:**

1. **Check Bot Status**
   - Counts running bots
   - Logs current status

2. **Restart if Needed**
   - If <5 bots running, restarts all
   - Uses `pm2 resurrect` or `pm2 restart all`

3. **Create Activity**
   - Creates timestamp files in `/tmp`
   - Simulates system activity
   - Cleans up old files

4. **Log Activity**
   - Timestamps all actions
   - Visible in PM2 logs

### **Example Log Output:**

```
[2025-10-21 18:12:49] Keepalive ping - 6 bots running
[2025-10-21 18:17:49] Keepalive ping - 6 bots running
[2025-10-21 18:22:49] Keepalive ping - 6 bots running
⚠️  Only 3 bots running, restarting...
✅ Now 6 bots running
```

---

## ⚠️ Limitations & Reality Check

### **What Keepalive CAN Do:**

✅ Keep bots running while workspace is active  
✅ Auto-restart crashed bots  
✅ Restore bots after workspace restart  
✅ Monitor and log bot status  
✅ Survive short disconnections

### **What Keepalive CANNOT Do:**

❌ Prevent Gitpod workspace timeout  
❌ Keep workspace alive 24/7 without user activity  
❌ Override Gitpod's inactivity detection  
❌ Replace proper production hosting  
❌ Work when you close browser/disconnect

### **The Truth:**

**Gitpod is NOT designed for 24/7 bot hosting.** It's a development environment that will timeout after inactivity.

---

## 🔧 Workarounds & Solutions

### **Option 1: Manual Interaction (Current)**

**How it works:**
- Open workspace in browser
- Keep browser tab open
- Interact occasionally (type in terminal, click dashboard)
- Workspace stays alive while you're active

**Pros:**
- ✅ Free
- ✅ Works with current setup
- ✅ No additional costs

**Cons:**
- ❌ Requires manual attention
- ❌ Stops when you close browser
- ❌ Not truly 24/7

**Best for:** Testing, development, monitoring

### **Option 2: Gitpod Paid Plan**

**How it works:**
- Upgrade to Gitpod paid plan
- Longer timeout periods
- More workspace hours

**Pros:**
- ✅ Longer runtime
- ✅ More resources
- ✅ Better for development

**Cons:**
- ❌ Still has timeouts
- ❌ Monthly cost
- ❌ Not true 24/7

**Cost:** $9-39/month  
**Best for:** Active development

### **Option 3: Deploy to Production (RECOMMENDED)**

**How it works:**
- Deploy bots to real server/VPS
- Use PM2 on production server
- True 24/7 operation

**Options:**
- **DigitalOcean Droplet:** $6/month
- **AWS EC2 t2.micro:** ~$8/month
- **Heroku:** $7/month
- **Railway:** $5/month
- **Render:** Free tier available

**Pros:**
- ✅ True 24/7 operation
- ✅ No timeouts
- ✅ Production-ready
- ✅ Better performance

**Cons:**
- ❌ Monthly cost
- ❌ Requires setup
- ❌ Need to manage server

**Best for:** Serious bot operation

### **Option 4: Serverless Functions**

**How it works:**
- Deploy bots as serverless functions
- Trigger on schedule or events
- Pay per execution

**Options:**
- **AWS Lambda:** Free tier available
- **Google Cloud Functions:** Free tier
- **Vercel Functions:** Free tier
- **Cloudflare Workers:** Free tier

**Pros:**
- ✅ No server management
- ✅ Auto-scaling
- ✅ Pay per use
- ✅ Free tiers available

**Cons:**
- ❌ Requires code refactoring
- ❌ Cold start delays
- ❌ Execution time limits
- ❌ More complex setup

**Best for:** Event-driven bots

---

## 🚀 Recommended Path Forward

### **For Testing (Now):**

1. ✅ Use current Gitpod setup with keepalive
2. ✅ Keep browser tab open while testing
3. ✅ Monitor dashboard regularly
4. ✅ Test bot functionality

### **For Production (Next Step):**

1. **Deploy to VPS** (Recommended)
   - DigitalOcean Droplet ($6/month)
   - Install Node.js and PM2
   - Clone repository
   - Run bots 24/7

2. **Setup Process:**
   ```bash
   # On VPS
   git clone https://github.com/tnic970-ops/hardhat-crypto-project.git
   cd hardhat-crypto-project
   npm install
   cp .env.example .env
   # Edit .env with your keys
   pm2 start ecosystem.config.js
   pm2 startup
   pm2 save
   ```

3. **Benefits:**
   - True 24/7 operation
   - No timeouts
   - Better performance
   - Production-ready

---

## 📋 Quick Reference

### **Check Everything:**

```bash
# All processes
pm2 list

# Keepalive status
pm2 logs keepalive --lines 20

# Bot status
./bot-manager.sh status

# Dashboard
# Open port 3000 in browser
```

### **Restart Everything:**

```bash
# Restart all bots
pm2 restart all

# Restart keepalive
pm2 restart keepalive

# Save state
pm2 save
```

### **Stop Everything:**

```bash
# Stop all
pm2 stop all

# Or delete all
pm2 delete all
```

---

## 🐛 Troubleshooting

### **Workspace Stopped:**

**Symptom:** Workspace shows "stopped" status

**Solution:**
1. Restart workspace from Gitpod dashboard
2. Wait for auto-start (configured in .gitpod.yml)
3. Check `pm2 list` to verify bots running
4. If not running: `pm2 resurrect` or `./bot-manager.sh start`

### **Keepalive Not Running:**

**Symptom:** Keepalive not in `pm2 list`

**Solution:**
```bash
./start-keepalive.sh
```

### **Bots Keep Crashing:**

**Symptom:** Bots restart frequently

**Solution:**
1. Check logs: `pm2 logs <bot-name> --lines 50`
2. Check RPC connection
3. Check wallet balance
4. Verify .env configuration

### **Workspace Timeout Despite Keepalive:**

**Symptom:** Workspace stops after 30 minutes

**Reality:** This is normal Gitpod behavior

**Solution:**
- Keep browser tab open and interact occasionally
- OR upgrade to paid Gitpod plan
- OR deploy to production server (recommended)

---

## 💡 Tips & Best Practices

### **While Using Gitpod:**

1. **Keep Browser Tab Open**
   - Don't close the Gitpod tab
   - Interact with terminal occasionally
   - Check dashboard every 15-30 minutes

2. **Monitor Regularly**
   - Check `pm2 list` status
   - Review bot logs
   - Watch for opportunities

3. **Save Work Frequently**
   - Commit changes to git
   - Push to GitHub regularly
   - PM2 state is saved automatically

### **Before Deploying to Production:**

1. **Test Thoroughly**
   - Verify all bots work
   - Check profit calculations
   - Test error handling

2. **Secure Your Keys**
   - Never commit .env to git
   - Use environment variables
   - Rotate keys regularly

3. **Set Up Monitoring**
   - Use PM2 monitoring
   - Set up alerts
   - Track profits

---

## 📊 Cost Comparison

### **Gitpod:**
- Free: 50 hours/month, 30min timeout
- Standard: $9/month, 100 hours
- Professional: $39/month, unlimited hours
- **Still has timeouts**

### **Production Hosting:**
- DigitalOcean: $6/month, true 24/7
- AWS EC2: $8/month, true 24/7
- Heroku: $7/month, true 24/7
- Railway: $5/month, true 24/7
- **No timeouts, always running**

### **Recommendation:**

For serious bot operation, **production hosting is cheaper and better** than paid Gitpod plans.

---

## 🎯 Summary

### **Current Setup:**

✅ Keepalive service running  
✅ PM2 persistence configured  
✅ Auto-start on workspace launch  
✅ Bot monitoring and auto-restart  
⚠️ Limited by Gitpod timeout

### **What You Can Do:**

1. **Now:** Use Gitpod for testing and development
2. **Keep browser open** to prevent timeout
3. **Monitor regularly** to ensure bots running
4. **Plan migration** to production hosting

### **Next Steps:**

1. Test bots thoroughly in Gitpod
2. Verify profitability
3. Deploy to production VPS ($6/month)
4. Run 24/7 without timeouts

---

## 📞 Quick Commands

```bash
# Start keepalive
./start-keepalive.sh

# Check status
pm2 list
pm2 logs keepalive

# Restart everything
pm2 restart all && pm2 save

# Stop keepalive
pm2 stop keepalive
```

---

**🎯 Bottom Line:**

The keepalive service helps keep bots running **while the workspace is active**, but **cannot prevent Gitpod timeout**. For true 24/7 operation, deploy to a production server.

**Current Status:** ✅ Keepalive active and monitoring  
**Workspace Timeout:** ⚠️ Still applies (30 minutes inactivity)  
**Recommendation:** 🚀 Deploy to production for 24/7 operation
