# RPC Provider Distribution Strategy

## Overview
To avoid rate limits and improve performance, each bot uses a dedicated RPC provider.

## Current Distribution

### **Alchemy** (Best Mempool Access)
- **JIT Bot** ✅
  - RPC: `https://polygon-mainnet.g.alchemy.com/v2/zguPDVMblUQjXxInRol-0`
  - WebSocket: `wss://polygon-mainnet.g.alchemy.com/v2/zguPDVMblUQjXxInRol-0`
  - **Why:** Needs real-time mempool for JIT liquidity opportunities

### **Infura** (General Use - Shared)
- **MEV Bot** (fallback from QuickNode)
- **Arbitrage Bot** (disabled)
- **Yield Farming Bot**
- **Liquidation Bot**
- **Poly Scalper Bot**
- **Flash Loan Bot**
  - RPC: `https://polygon-mainnet.infura.io/v3/a0f83c9e10c34c9781c4034c7c3f2674`
  - WebSocket: `wss://polygon-mainnet.infura.io/ws/v3/a0f83c9e10c34c9781c4034c7c3f2674`
  - **Why:** Stable, reliable for general queries

### **QuickNode** (Reserved for Future Use)
- Currently not used (WebSocket authentication issue)
- API Key: `36d4aa0bed64c1b3fab3078c2fadcb08683d7177`
- **Future:** Can be used for MEV bot once WebSocket format is fixed

## Benefits

### 1. **Avoid Rate Limits**
- Each provider has separate rate limits
- Alchemy: 300M compute units/month (free tier)
- Infura: 100K requests/day (free tier)
- QuickNode: Varies by plan

### 2. **Better Performance**
- JIT bot gets dedicated Alchemy mempool
- No competition between bots for RPC calls
- Reduced latency for critical operations

### 3. **Redundancy**
- If one provider fails, others continue working
- Fallback to backup RPC if primary fails

## Load Distribution

| Provider | Bots | Load Level | Priority |
|----------|------|------------|----------|
| **Alchemy** | 1 (JIT) | Low | High (Mempool) |
| **Infura** | 6 (All others) | Medium | Medium (General) |
| **QuickNode** | 0 (Reserved) | None | Low (Future) |

## Configuration

### Environment Variables
```bash
# Alchemy (JIT Bot)
ALCHEMY_RPC_URL=https://polygon-mainnet.g.alchemy.com/v2/YOUR_KEY
ALCHEMY_WS_URL=wss://polygon-mainnet.g.alchemy.com/v2/YOUR_KEY

# Infura (General Use)
INFURA_RPC_URL=https://polygon-mainnet.infura.io/v3/YOUR_KEY
INFURA_WS_URL=wss://polygon-mainnet.infura.io/ws/v3/YOUR_KEY

# QuickNode (Future Use)
QUICKNODE_RPC_URL=https://your-endpoint.matic.quiknode.pro/YOUR_KEY/
QUICKNODE_WS_URL=wss://your-endpoint.matic.quiknode.pro/YOUR_KEY/
```

### Bot Assignments (server-integrated.js)
```javascript
// JIT Bot - Alchemy
bots.jit = new JITLiquidityBot({
  rpcUrl: process.env.ALCHEMY_RPC_URL,
  wsUrl: process.env.ALCHEMY_WS_URL
});

// MEV Bot - Infura (fallback from QuickNode)
bots.mev = new MEVBot({
  rpcUrl: process.env.QUICKNODE_RPC_URL || process.env.INFURA_RPC_URL,
  wsUrl: process.env.QUICKNODE_WS_URL || process.env.INFURA_WS_URL
});

// Other Bots - Infura
bots.arbitrage = new ArbitrageBot({
  rpcUrl: process.env.INFURA_RPC_URL,
  wsUrl: process.env.INFURA_WS_URL
});
```

## Monitoring

### Check RPC Health
```bash
# Alchemy
curl https://polygon-mainnet.g.alchemy.com/v2/YOUR_KEY \
  -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}'

# Infura
curl https://polygon-mainnet.infura.io/v3/YOUR_KEY \
  -X POST \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}'
```

### Check Rate Limits
- **Alchemy Dashboard:** [https://dashboard.alchemy.com](https://dashboard.alchemy.com)
- **Infura Dashboard:** [https://infura.io/dashboard](https://infura.io/dashboard)
- **QuickNode Dashboard:** [https://dashboard.quiknode.com](https://dashboard.quiknode.com)

## Future Improvements

### 1. **Enable QuickNode for MEV**
- Fix WebSocket URL format
- Move MEV bot to QuickNode
- Free up Infura capacity

### 2. **Add More Providers**
- Ankr
- Chainstack
- GetBlock
- Further distribute load

### 3. **Dynamic Load Balancing**
- Rotate between providers based on response time
- Automatic failover on rate limits
- Health checks every 60 seconds

## Troubleshooting

### Rate Limit Errors
```
Error: could not coalesce error (error={ "code": -32000, "message": "internal error" })
```
**Solution:** Bot is hitting rate limits. Check dashboard and upgrade plan or add more providers.

### WebSocket Errors
```
Error: Unexpected server response: 401
```
**Solution:** WebSocket URL is incorrect or API key is invalid. Check `.env` configuration.

### Connection Timeouts
```
Error: timeout exceeded
```
**Solution:** RPC provider is slow or down. Switch to backup provider or check status page.

## Files Modified
- `.env` - Added dedicated RPC URLs
- `server-integrated.js` - Assigned RPCs to each bot
- `mev-bot.js` - Added QuickNode/Alchemy fallback logic
- `jit-liquidity-bot.js` - Already using Alchemy
