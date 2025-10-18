# 🚀 Quick Start Guide

## Streamlined Setup (No More Pain!)

### Option 1: Super Quick Start (Recommended)
```bash
./quick-start.sh
```

That's it! The script will:
- ✅ Create `.env` from template if missing
- ✅ Install dependencies if needed
- ✅ Start the dashboard server
- ⚠️ Requires valid PRIVATE_KEY in .env

### Option 2: Manual Start
```bash
npm start
```

## Dashboard Access

Once started, access your dashboard at:
- **Local**: http://localhost:3000
- **Gitpod**: Check the PORTS tab for the public URL

## Configuration

### 🔑 Required Setup

1. Edit `.env` file:
   ```bash
   nano .env
   ```

2. Add your private key (REQUIRED):
   ```env
   PRIVATE_KEY=your_actual_private_key_here
   ```

3. (Optional) Update RPC URL with your API key:
   ```env
   POLYGON_RPC_URL=https://polygon-mainnet.infura.io/v3/YOUR_KEY
   ```

4. Start server:
   ```bash
   npm start
   ```

## Environment Variables

All configuration is in `.env` file. See `.env.example` for full documentation.

### Essential Variables
```env
# REQUIRED - Server will not start without this
PRIVATE_KEY=your_private_key_here

# Recommended: Get free API key from Infura/Alchemy
POLYGON_RPC_URL=https://polygon-mainnet.infura.io/v3/YOUR_KEY

# Optional: Trading parameters
MIN_PROFIT_THRESHOLD=0.005
MIN_APY=15
SLIPPAGE_TOLERANCE=0.5
MAX_GAS_PRICE=300
```

### Bot Control
```env
# Disable specific bots (set to 'true')
DISABLE_POLY_BOT=false
DISABLE_MEV_BOT=false
DISABLE_ARBITRAGE_BOT=false
DISABLE_JIT_BOT=false
```

## Troubleshooting

### "Error: ENOENT: no such file or directory, stat 'public/index.html'"
**Fixed!** The `public/` directory is now included in the repo.

### "invalid BytesLike value" error
Add a valid `PRIVATE_KEY` to your `.env` file. The server requires a valid private key to start.

### "PRIVATE_KEY missing in .env" error
1. Ensure `.env` file exists: `cp .env.example .env`
2. Edit `.env` and add your private key
3. Restart: `npm start`

### Dashboard shows "Error"
1. Check server logs: `cat /tmp/server.log`
2. Ensure port 3000 is not in use
3. Verify PRIVATE_KEY is set in .env
4. Try restarting: `./quick-start.sh`

## Security Notes

⚠️ **NEVER commit `.env` to git** - it's already in `.gitignore`

⚠️ **Keep your private key secret** - it controls your funds

✅ **Use `.env.example` as template** - safe to commit

## Next Steps

1. **Add Credentials**: Edit `.env` and add your PRIVATE_KEY
2. **Start Dashboard**: Run `npm start`
3. **Monitor Logs**: Check `logs/` directory for bot activity
4. **Customize Bots**: Adjust parameters in `.env`

## Quick Commands

```bash
# Start dashboard
npm start

# Check balances (requires private key)
npm run balance

# View logs
tail -f logs/all-bots-$(date +%Y-%m-%d).log

# Stop server
pkill -f "node.*server-integrated"
```

## Support

If you encounter issues:
1. Check this guide first
2. Review `.env.example` for configuration options
3. Check server logs in `logs/` directory
4. Ensure dependencies are installed: `npm install`

---

**Made easy! No more pain! 🎉**
