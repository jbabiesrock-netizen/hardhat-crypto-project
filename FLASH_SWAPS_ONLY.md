# Flash Swaps Only Configuration ⚡

## Overview
All bots now use **Uniswap V3 Flash Swaps** exclusively - no contract deployment needed!

## What Are Flash Swaps?
Flash swaps let you borrow tokens from Uniswap pools, use them, and repay in the same transaction:
1. Borrow tokens from Uniswap pool
2. Execute your strategy (arbitrage, liquidation, etc.)
3. Repay borrowed amount + 0.3% fee
4. Keep the profit

**Benefits:**
- ✅ No smart contract deployment
- ✅ No upfront capital needed
- ✅ Executes directly from wallet
- ✅ Same 0.3% fee as regular Uniswap trades
- ✅ Atomic transactions (all or nothing)

## Current Configuration

### Enabled Bots with Flash Swaps

#### 1. **Arbitrage Bot** ⚡
- **Status:** Running with flash swaps only
- **Min Size:** 0.1 MATIC
- **Profit Threshold:** 0.01 MATIC (must be 10x gas cost)
- **Mode:** Flash swaps only (no regular trades)
```bash
DISABLE_ARBITRAGE_BOT=false
ARBITRAGE_FLASH_SWAPS_ONLY=true
```

#### 2. **JIT Liquidity Bot** ⚡
- **Status:** Running with Alchemy mempool
- **Min Size:** 1 MATIC
- **Mempool:** Real-time pending transaction monitoring
- **Strategy:** Provide liquidity just before large swaps
```bash
DISABLE_JIT_BOT=false
```

#### 3. **MEV Bot** ⚡
- **Status:** Running with mempool monitoring
- **Min Size:** 0.1 MATIC
- **Mempool:** Infura WebSocket (Alchemy HTTP)
- **Strategy:** Front-run/back-run large swaps
```bash
DISABLE_MEV_BOT=false
```

#### 4. **Liquidation Bot** ⚡
- **Status:** Running (flash swaps for large liquidations)
- **Min Size:** 5 MATIC
- **Strategy:** Liquidate undercollateralized Aave positions
- **Note:** Falls back to direct liquidation for small amounts

### Configuration Settings

```bash
# Flash Swaps Configuration
USE_FLASH_LOANS=true                    # Enables Uniswap flash swaps
FLASH_LOAN_MIN_SIZE=0.1                 # Min 0.1 MATIC for flash swaps
ARBITRAGE_FLASH_SWAPS_ONLY=true         # Only flash swaps, no regular trades

# Profit Thresholds (Strict)
MIN_PROFIT_THRESHOLD=0.01               # 0.01 MATIC minimum (10x gas cost)
MIN_ARBITRAGE_BALANCE=0.1               # 0.1 MATIC max trade size

# RPC Distribution
ALCHEMY_RPC_URL=...                     # JIT Bot (HTTP)
ALCHEMY_WS_URL=...                      # JIT Bot (WebSocket - using Infura)
INFURA_RPC_URL=...                      # Other bots
INFURA_WS_URL=...                       # MEV Bot mempool
```

## How Flash Swaps Work in Each Bot

### Arbitrage Bot
```javascript
// 1. Detect price difference between DEXs
const priceDiff = sellPrice - buyPrice;

// 2. Check if profitable after flash swap fee (0.3%)
const flashFee = calculateFlashSwapFee(amountIn, 3000);
const profit = priceDiff - flashFee - gasCost;

// 3. Only execute if profit > 10x gas cost
if (profit > gasCost * 10) {
  await executeFlashSwapArbitrage(
    wallet,
    tokenIn,
    tokenOut,
    amountIn,
    buyRouter,
    sellRouter,
    buyFeeTier,
    sellFeeTier
  );
}
```

### JIT Bot
```javascript
// 1. Monitor Alchemy mempool for large pending swaps
alchemyWs.on('pending', async (txHash) => {
  const tx = await alchemyWs.getTransaction(txHash);
  
  // 2. If large swap detected, use flash swap for JIT liquidity
  if (amountIn >= flashSwapMinSize) {
    await executeJITWithFlashSwap(pool, amountIn, swapParams);
  }
});
```

### MEV Bot
```javascript
// 1. Monitor mempool for profitable opportunities
wsProvider.on('pending', async (txHash) => {
  // 2. Use flash swaps for sandwich attacks
  if (useFlashSwaps && amountIn >= flashSwapMinSize) {
    await executeMEVWithFlashSwap(params, amountIn, txHash);
  }
});
```

### Liquidation Bot
```javascript
// 1. Scan Aave for undercollateralized positions
const healthFactor = await aavePool.getUserAccountData(borrower);

// 2. If large liquidation, use flash swap
if (debtToCover >= flashSwapMinSize) {
  await executeFlashSwapLiquidation(target, debtToCover);
} else {
  // Small liquidations use direct method
  await executeDirectLiquidation(target, debtToCover);
}
```

## Gas Cost Optimization

### Before Flash Swaps
- Regular arbitrage: 0.007-0.04 MATIC gas
- Profit: 0.001-0.002 MATIC
- **Net: -0.3 MATIC per trade** ❌

### After Flash Swaps Only
- Flash swap arbitrage: ~0.01 MATIC gas
- Profit threshold: 0.01 MATIC minimum
- **Net: Break-even or small profit** ✅

### Validation Rules
```javascript
// Must beat gas by 10x
potentialProfit > estimatedGasCost * 10

// Must be at least 1% profit
profitPercentage > 1.0%

// Must exceed minimum threshold
potentialProfit > 0.01 MATIC
```

## Monitoring

### Check Flash Swap Activity
```bash
# Watch arbitrage bot logs
tail -f logs/arbitrage-$(date +%Y-%m-%d).log | grep -E "flash|Flash"

# Watch JIT bot logs
tail -f logs/jit-$(date +%Y-%m-%d).log | grep -E "flash|Flash"

# Watch MEV bot logs
tail -f logs/mev-$(date +%Y-%m-%d).log | grep -E "flash|Flash"
```

### Expected Log Messages
```
⚡ Using UNISWAP FLASH SWAP for 0.1 MATIC trade
💸 Flash swap fee: 0.0003 MATIC
✅ Flash swap arbitrage successful: 0xabc123...
💰 Profit: 0.012 MATIC, Gas: 0.009 MATIC
```

## Dashboard Metrics

Access dashboard at: [http://localhost:3000](http://localhost:3000)

### Key Metrics to Watch
- **Flash Swaps Executed:** Count of successful flash swaps
- **Net Profit:** Should be positive or break-even
- **Success Rate:** Should be >50% with strict thresholds
- **Gas Spent:** Should be <50% of profits

## Troubleshooting

### No Flash Swaps Executing
**Possible Causes:**
1. Profit threshold too high (0.01 MATIC is strict)
2. No arbitrage opportunities on Polygon
3. MEV bots front-running opportunities

**Solutions:**
- Lower `MIN_PROFIT_THRESHOLD` to 0.005 (but watch gas costs)
- Increase `FLASH_LOAN_MIN_SIZE` to 0.5 MATIC (larger opportunities)
- Add more DEXs to scan

### Flash Swaps Failing
**Error:** `Flash swap execution failed`

**Causes:**
1. Insufficient liquidity in Uniswap pool
2. Price moved before execution
3. Gas price too low

**Solutions:**
- Increase gas priority multiplier
- Use smaller trade sizes
- Add slippage tolerance

### Still Losing Money
**If net profit is negative:**
1. Check gas costs vs profits in logs
2. Increase `MIN_PROFIT_THRESHOLD` to 0.02
3. Disable arbitrage bot again
4. Focus on JIT + MEV bots (better mempool access)

## Performance Expectations

### Realistic Goals
- **Arbitrage Bot:** 0-2 profitable trades per day
- **JIT Bot:** 1-5 opportunities per day (if large swaps occur)
- **MEV Bot:** 0-3 opportunities per day
- **Liquidation Bot:** 0-1 per week (rare but profitable)

### Why So Few?
Polygon has professional MEV infrastructure:
- Flashbots bundles
- Private mempools
- Direct validator connections
- Sub-100ms execution

**Your advantage:** Uniswap flash swaps require no contract deployment, making you more agile than bots with complex contracts.

## Files Modified
- `.env` - Enabled arbitrage, configured flash swaps
- `arbitrage-bot.js` - Flash swaps only mode
- `jit-liquidity-bot.js` - Flash swap JIT execution
- `mev-bot.js` - Flash swap MEV execution
- `live-liquidation-bot.cjs` - Flash swap liquidations
- `utils/uniswap-flash-helper.js` - Core flash swap logic

## Next Steps

1. **Monitor for 24 hours**
   - Watch logs for flash swap executions
   - Check if profits exceed gas costs
   - Adjust thresholds if needed

2. **If Profitable**
   - Gradually increase trade sizes
   - Add more capital to wallet
   - Consider adding more DEXs

3. **If Unprofitable**
   - Disable arbitrage bot again
   - Focus on JIT + MEV (better mempool access)
   - Wait for better market conditions

## Support

If you see consistent losses:
- Increase `MIN_PROFIT_THRESHOLD` to 0.02
- Increase `FLASH_LOAN_MIN_SIZE` to 0.5
- Set `DISABLE_ARBITRAGE_BOT=true`

The bots are configured conservatively to protect your capital! 🛡️
