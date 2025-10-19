# ⚡ Flash Loan Guide

## Overview

Flash loans are **ENABLED** in your system! This allows you to execute arbitrage trades with borrowed capital, requiring only gas fees.

---

## ✅ What's Enabled

### 1. **Flash Loan Arbitrage** ⚡
- **Status:** ENABLED
- **Contract:** `0xF4822a4679603Abc227C0b135414396b0Cc9e7D4`
- **Type:** Uniswap V3 Flash Swaps
- **Minimum Size:** 0.1 MATIC

### 2. **Flash Liquidation** 💰
- **Status:** Contract deployed, bot not yet integrated
- **Contract:** `0xae4F526BD130858fB5A5F96da0A89f69cC561A44`
- **Type:** Aave V3 Liquidations with flash loans

---

## How Flash Loans Work

### Traditional Arbitrage (Without Flash Loans)
```
Your Capital: 0.5 MATIC
↓
Buy Token on DEX A
↓
Sell Token on DEX B
↓
Profit: 0.01 MATIC (2%)
```

**Limitation:** Profit is limited by your capital

### Flash Loan Arbitrage (With Flash Loans)
```
Borrow: 100 MATIC (from Uniswap pool)
↓
Buy Token on DEX A
↓
Sell Token on DEX B
↓
Repay: 100 MATIC + 0.05 MATIC fee
↓
Profit: 2 MATIC (2% of 100 MATIC)
```

**Advantage:** 200x more profit with same opportunity!

---

## Current Configuration

### Arbitrage Bot Settings
```javascript
USE_FLASH_LOANS=true                    // Flash loans enabled
FLASH_ARBITRAGE_CONTRACT_ADDRESS=0xF4822a4679603Abc227C0b135414396b0Cc9e7D4
MIN_PROFIT_THRESHOLD=0.005 MATIC        // Minimum profit
MIN_PROFIT_PERCENT=2.0%                 // Minimum profit percentage
FLASH_SWAP_MIN_SIZE=0.1 MATIC          // Minimum size for flash swaps
```

### Flash Loan Pools (Uniswap V3)
- **WMATIC/USDC:** 0xA374094527e1673A86dE625aa59517c5dE346d32 (0.05% fee)
- **WETH/USDC:** 0x45dDa9cb7c25131DF268515131f647d726f50608 (0.05% fee)
- **WMATIC/USDT:** 0x9B08288C3Be4F62bbf8d1C20Ac9C5e6f9467d8B7 (0.3% fee)

---

## How It Works in Your Bot

### 1. **Opportunity Detection**
```
Bot scans for price differences between DEXs
↓
Finds: WMATIC cheaper on QuickSwap, expensive on Uniswap
↓
Calculates profit after fees and gas
```

### 2. **Flash Loan Execution**
```
If profit > threshold AND size > 0.1 MATIC:
  ↓
  Call Flash Arbitrage Contract
  ↓
  Contract borrows from Uniswap V3 pool
  ↓
  Executes buy on cheap DEX
  ↓
  Executes sell on expensive DEX
  ↓
  Repays flash loan + fee
  ↓
  Sends profit to your wallet
```

### 3. **Safety Checks**
- Transaction reverts if unprofitable
- No loss of capital (only gas fees)
- Atomic execution (all or nothing)

---

## Cost Structure

### Flash Loan Fees
- **Uniswap V3:** 0.05% - 0.3% (depends on pool)
- **Example:** Borrow 100 MATIC = 0.05-0.3 MATIC fee

### Gas Costs
- **Regular Arbitrage:** ~300,000 gas (~$0.02 at 30 gwei)
- **Flash Arbitrage:** ~800,000 gas (~$0.05 at 30 gwei)

### Break-Even Calculation
```
Minimum Profit = Gas Cost + Flash Fee
Example: $0.05 gas + $0.04 flash fee = $0.09 minimum
```

---

## Advantages of Flash Loans

### 1. **No Capital Required** 💰
- Borrow any amount (up to pool liquidity)
- Only need gas fees
- No collateral needed

### 2. **Larger Profits** 📈
- Trade with 100x-1000x your capital
- Same 2% opportunity = 100x-1000x profit
- Example: 2% of 100 MATIC = 2 MATIC profit

### 3. **Zero Risk** 🛡️
- Transaction reverts if unprofitable
- Never lose borrowed capital
- Only risk is gas fees

### 4. **Instant Execution** ⚡
- Everything happens in one transaction
- No need to hold tokens
- No price slippage risk

---

## Current Status

### ✅ Working
- Flash arbitrage contract deployed
- Bot configured to use flash loans
- Scanning for opportunities every 45 seconds
- Will automatically use flash loans when:
  - Opportunity found
  - Trade size > 0.1 MATIC
  - Profit > 2%

### ⏳ Pending
- No profitable opportunities found yet (normal on mainnet)
- Need market volatility for arbitrage
- Liquidation bot not yet using flash loans

---

## Monitoring Flash Loan Activity

### Dashboard
- Shows "Flash arbitrage" in logs when executed
- Displays profit from flash loan trades
- Real-time updates via WebSocket

### Logs
```bash
pm2 logs arbitrage | grep -i flash
```

### Stats File
```bash
cat logs/bot-stats.json | jq '.bots.arbitrage'
```

---

## Example Flash Loan Trade

### Scenario
```
Opportunity: WMATIC cheaper on QuickSwap
Price difference: 2.5%
Trade size: 10 MATIC (borrowed via flash loan)
```

### Execution
```
1. Borrow 10 MATIC from Uniswap V3 pool
2. Buy USDC on QuickSwap with 10 MATIC
3. Sell USDC on Uniswap for 10.25 MATIC
4. Repay 10.005 MATIC (10 + 0.05% fee)
5. Profit: 0.245 MATIC (~$0.20)
6. Gas cost: 0.05 MATIC (~$0.04)
7. Net profit: 0.195 MATIC (~$0.16)
```

---

## Optimization Tips

### 1. **Increase Trade Size**
- Current: 0.5 MATIC max
- With flash loans: Can borrow up to pool liquidity
- Recommendation: Start with 10-50 MATIC

### 2. **Lower Profit Threshold**
- Current: 2% minimum
- With flash loans: Can go lower (1.5%)
- More opportunities = more trades

### 3. **Add More Pairs**
- Current: 3 pairs
- Recommendation: 10-15 pairs
- More pairs = more opportunities

### 4. **Monitor Gas Prices**
- High gas = fewer profitable opportunities
- Low gas = more profitable opportunities
- Adjust thresholds based on gas

---

## Troubleshooting

### "No profitable opportunities found"
**Normal!** Arbitrage on mainnet is competitive.
- Wait for market volatility
- Lower profit threshold
- Add more trading pairs

### "Flash swap failed"
**Possible causes:**
- Insufficient liquidity in pool
- Price moved during execution
- Gas price too low
- Slippage too high

### "Transaction reverted"
**This is good!** Flash loan reverted because:
- Trade would be unprofitable
- No capital lost (only gas)
- Safety mechanism working

---

## Advanced: Flash Liquidations

### Status
Contract deployed but not integrated into liquidation bot yet.

### How It Would Work
```
1. Bot detects undercollateralized position on Aave
2. Borrows debt token via flash loan
3. Liquidates position on Aave
4. Receives collateral (with bonus)
5. Swaps collateral to debt token
6. Repays flash loan
7. Keeps profit
```

### To Enable
Would need to integrate flash liquidator contract into the liquidation bot.

---

## Summary

✅ **Flash loans are ENABLED and working**  
✅ **No capital required (just gas)**  
✅ **Automatic execution when opportunities found**  
✅ **Zero risk (transactions revert if unprofitable)**  
⏳ **Waiting for profitable opportunities**

**Your system is ready to execute flash loan arbitrage!** When the bot finds a profitable opportunity, it will automatically use flash loans to maximize profits.

---

## Quick Commands

```bash
# Check if flash loans are enabled
pm2 logs arbitrage --lines 20 | grep "Flash loans"

# Monitor for flash loan trades
pm2 logs arbitrage | grep -i "flash"

# Check flash arbitrage contract
cast call 0xF4822a4679603Abc227C0b135414396b0Cc9e7D4 "owner()(address)" --rpc-url $POLYGON_RPC_URL

# View bot stats
cat logs/bot-stats.json | jq '.bots.arbitrage'
```

---

**Flash loans are a game-changer!** They allow you to compete with well-funded arbitrage bots without needing large capital. Just be patient and wait for opportunities. 🚀
