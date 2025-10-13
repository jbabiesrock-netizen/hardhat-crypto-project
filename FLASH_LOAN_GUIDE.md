# Flash Loan Configuration & Logs Guide

## ✅ Flash Loan Threshold Lowered

### Previous Setting:
```env
FLASH_LOAN_MIN_SIZE=4  # 4 ETH minimum
```

### New Setting:
```env
FLASH_LOAN_MIN_SIZE=1  # 1 ETH minimum (much lower!)
```

**What this means:**
- Flash loans will now be used for trades/liquidations > 1 ETH (~$3,800)
- Previously required 4 ETH (~$15,200)
- **75% lower threshold** = more opportunities to use flash loans

---

## 📊 Where to Find Flash Loan Logs

### 1. Individual Flash Loan Bot Log
**Location:** `logs/flashLoan-2025-10-11.log`

**View in real-time:**
```bash
tail -f logs/flashLoan-2025-10-11.log
```

**View last 100 lines:**
```bash
tail -100 logs/flashLoan-2025-10-11.log
```

**Search for opportunities:**
```bash
grep "opportunity\|💰\|flash" logs/flashLoan-2025-10-11.log
```

---

### 2. Consolidated All-Bots Log
**Location:** `logs/all-bots-2025-10-11.log`

**View flash loan activity:**
```bash
grep "\[FLASHLOAN\]" logs/all-bots-2025-10-11.log | tail -50
```

**View all flash loan related activity:**
```bash
grep -i "flash" logs/all-bots-2025-10-11.log | tail -50
```

---

### 3. Main Server Log
**Location:** `server.log`

**View flash loan events:**
```bash
grep "\[flashLoan\]" server.log | tail -50
```

**Watch live:**
```bash
tail -f server.log | grep "flashLoan"
```

---

### 4. Liquidation Bot Flash Loan Usage
**Location:** `logs/liquidation-2025-10-11.log`

**Check if liquidations use flash loans:**
```bash
grep -i "flash" logs/liquidation-2025-10-11.log
```

---

## 🔍 What to Look For in Logs

### Scanning Activity (Normal):
```
[INFO] 🔍 Scanning for flash loan opportunities... (Scan #67)
```
This is normal - bot scans every 20 seconds.

### Opportunity Detected:
```
[INFO] 💰 Flash loan opportunity detected!
[INFO] Expected profit: $X.XX
[INFO] Loan amount: X ETH
```

### Flash Loan Execution:
```
[INFO] 💳 Executing flash loan...
[INFO] Transaction sent: 0x...
[INFO] ✅ Flash loan successful!
```

### Flash Loan Used by Liquidation Bot:
```
[liquidation] 💳 Large liquidation ($X) - Using flash loan
[liquidation] 💵 Expected profit after fees: $X.XX
[liquidation] ✅ Flash liquidation successful: 0x...
```

---

## 📁 Log File Structure

```
logs/
├── flashLoan-2025-10-11.log      # Flash loan bot only
├── liquidation-2025-10-11.log    # Liquidation bot (may use flash loans)
├── arbitrage-2025-10-11.log      # Arbitrage bot (may use flash loans)
├── all-bots-2025-10-11.log       # All bots combined
├── server-2025-10-11.log         # Server events
└── stats.json                     # Persistent statistics
```

---

## 🎯 Flash Loan Thresholds by Bot

### Liquidation Bot:
```javascript
// Uses flash loan if debt > $1000 USD
// OR if debtToCover > FLASH_LOAN_MIN_SIZE (1 ETH)
```

**Configuration:**
- Minimum: 1 ETH (~$3,800)
- Automatic decision based on profitability
- Includes 0.09% Aave fee in calculation

### Arbitrage Bot:
```javascript
// Uses flash loan if opportunity requires > 1 ETH capital
```

**Configuration:**
- Minimum: 1 ETH (~$3,800)
- Only if net profit > $0.10 after fees

---

## 💰 Flash Loan Economics

### Aave Flash Loan Fee:
- **0.09%** of borrowed amount
- Example: Borrow 10 ETH = 0.009 ETH fee (~$34)

### Profitability Check:
```
Net Profit = Gross Profit - Flash Loan Fee - Gas Costs
Minimum Net Profit = $0.10
```

### Example Calculation:
```
Liquidation Opportunity:
- Debt to cover: 5 ETH ($19,000)
- Liquidation bonus: 5% = $950
- Flash loan fee: 0.09% = $17.10
- Gas cost: ~$0.50
- Net profit: $950 - $17.10 - $0.50 = $932.40 ✅
```

---

## 🔧 Adjusting Flash Loan Settings

### Lower Threshold Even More:
```bash
# Edit .env
FLASH_LOAN_MIN_SIZE=0.5  # 0.5 ETH minimum
```

### Disable Flash Loans:
```bash
# Edit .env
USE_FLASH_LOANS=false
```

### Change Minimum Profit:
```bash
# Edit utils/flash-loan-helper.js
const MIN_PROFIT_THRESHOLD = ethers.parseEther('0.05'); # $0.05 minimum
```

---

## 📊 Monitoring Flash Loan Activity

### Real-Time Dashboard:
1. Open dashboard
2. Look for "Flash Loan Bot" card
3. Check "opportunities" and "executed" counts

### Command Line Monitoring:
```bash
# Watch for any flash loan activity
tail -f server.log | grep -i "flash\|💳\|loan"

# Count opportunities found
grep "opportunity" logs/flashLoan-2025-10-11.log | wc -l

# Check execution success rate
grep "successful" logs/flashLoan-2025-10-11.log | wc -l
```

---

## 🎯 Why Flash Loans Are Rare

### On Polygon:
1. **Less liquidity** than Ethereum mainnet
2. **Faster blocks** = less time to detect opportunities
3. **Lower fees** = smaller profit margins
4. **More competition** from other bots

### Typical Frequency:
- **Liquidations:** 0-5 per day (during volatility)
- **Arbitrage:** 0-2 per day (very competitive)
- **Flash loans used:** 0-1 per day (rare but profitable)

---

## ✅ Current Flash Loan Status

**Configuration:**
- ✅ Flash loans enabled
- ✅ Minimum size: 1 ETH (lowered from 4 ETH)
- ✅ Liquidation bot integrated
- ✅ Arbitrage bot integrated
- ✅ Profitability checks active
- ✅ Retry logic enabled

**Contracts:**
- Flash Loan Liquidator: `0xae4F526BD130858fB5A5F96da0A89f69cC561A44`
- Flash Arbitrage: `0xd3a76c5064D9BF9C6D3055c895d7c3221225A7d8`

---

## 🚀 To Apply New Settings

```bash
bash stop-bots.sh
bash start-bots.sh
```

Then monitor:
```bash
tail -f logs/flashLoan-2025-10-11.log
```

---

## 📝 Quick Commands Reference

**View flash loan logs:**
```bash
tail -50 logs/flashLoan-2025-10-11.log
```

**Watch for opportunities:**
```bash
tail -f logs/flashLoan-2025-10-11.log | grep "opportunity"
```

**Check all flash loan activity:**
```bash
grep -i "flash" logs/all-bots-2025-10-11.log
```

**Count scans:**
```bash
grep "Scanning" logs/flashLoan-2025-10-11.log | wc -l
```

**Download logs:**
```bash
# From dashboard: Click bot name → Download Logs button
```

---

## 💡 Tips

1. **Be patient** - Flash loan opportunities are rare
2. **Monitor during volatility** - More liquidations = more opportunities
3. **Check liquidation logs** - May use flash loans automatically
4. **Lower threshold helps** - But opportunities still rare
5. **Focus on other strategies** - Yield farming more consistent

---

Your flash loan threshold is now **1 ETH** (75% lower than before)! 🎉

This means flash loans will be used more frequently when opportunities arise.
