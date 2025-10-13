# 💰 Balance Refresh Utility

## Quick Check Your Balances (Without Stopping Bots!)

### Usage:

```bash
# Option 1: Direct script
node refresh-balances.js

# Option 2: NPM script (easier to remember)
npm run balance
npm run balances
npm run check
```

All three commands do the same thing!

## What It Shows:

✅ **All Token Balances**:
- POL/MATIC (native)
- USDC (Native USDC, not USDC.e)
- USDT
- WETH
- WMATIC
- DAI

✅ **USD Values** (estimated)

✅ **Bot Requirements Check**:
- Polygon Scalper needs 0.0001 WETH minimum
- Yield Farming needs 1 USDC minimum
- All bots need 1 POL minimum for gas

## Example Output:

```
💰 Refreshing Wallet Balances...

📍 Address: 0xf0Fd...33eF

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ POL/MATIC           7.467192 ($    3.73)
✅ USDC                    1.81 ($    1.81)
⚠️ USDT                    0.00 ($    0.00)
✅ WETH                0.000917 ($    3.49)
⚠️ WMATIC              0.000000 ($    0.00)
⚠️ DAI                 0.000000 ($    0.00)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
💵 Total Value: $9.03

🤖 Bot Requirements Check:

✅ Polygon Scalper      WETH         0.000917 / 0.0001 (OK)
✅ Yield Farming        USDC         1.808819 / 1 (OK)
✅ All Bots (Gas)       POL/MATIC    7.467192 / 1 (OK)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ Balance refresh complete!
```

## Features:

✅ **No Bot Restart Required** - Just checks balances, doesn't touch running bots
✅ **Fast** - Takes ~2 seconds
✅ **Uses Alchemy RPC** - Avoids rate limits
✅ **Shows Requirements** - Tells you if you have enough for each bot
✅ **USD Values** - Estimates total portfolio value

## When to Use:

- ✅ After adding funds to your wallet
- ✅ Before starting a trading session
- ✅ To check if you have enough for specific bots
- ✅ Anytime you want a quick balance check

## Token Addresses (Polygon):

| Token | Address | Type |
|-------|---------|------|
| USDC | `0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359` | Native USDC ✅ |
| USDT | `0xc2132D05D31c914a87C6611C10748AEb04B58e8F` | Bridged |
| WETH | `0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619` | Bridged |
| WMATIC | `0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270` | Wrapped POL |
| DAI | `0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063` | Bridged |

**Note**: The script uses the **NEW Native USDC** address, not the old USDC.e!

## Troubleshooting:

**"Too Many Requests" error?**
- Script automatically uses Alchemy RPC to avoid this
- If still happening, wait 10 seconds and try again

**Wrong balances showing?**
- Make sure you're using the correct wallet
- Check that .env has the right PRIVATE_KEY
- Verify you're on Polygon network (not Ethereum mainnet)

---

**Pro Tip**: Add this to your workflow:
1. Add funds to wallet
2. Run `npm run balance` to verify
3. Bots automatically see new balances (no restart needed!)
