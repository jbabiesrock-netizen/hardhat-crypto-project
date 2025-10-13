# Flash Loan Bot Integration G
uide

## Files Created

1. **`utils/provider.js`** - Provider utility with fallback RPC support
2. **`contracts/FlashLoanLiquidator.sol`** - Flash loan liquidation contract
3. **`flash-loan-bot-integrated.js`** - Production flash loan bot (replaces flash-loan-bot.js)
4. **`server-integrated.js`** - Updated server with flash loan bot support
5. **`scripts/deploy-flash-loan-liquidator.cjs`** - Deployment script

## Steps to Deploy & Run

### 1. Fix Contract Address in live-liquidation-bot.cjs

Update line 16 in `live-liquidation-bot.cjs`:

```javascript
liquidationBot: '0xf2273935B9e4eDC6dA4cEf751fE53Cb4b84C7FCf',  // From deployed-addresses.json
```

### 2. Deploy FlashLoanLiquidator Contract

```bash
npx hardhat compile
npx hardhat run scripts/deploy-flash-loan-liquidator.cjs --network polygon
```

This will output an address like:
```
FlashLoanLiquidator deployed to: 0x...
```

### 3. Update .env

Add the new contract address to your `.env`:

```bash
FLASH_LOAN_LIQUIDATOR_ADDRESS=0x...  # Address from deployment
```

### 4. Replace Files

```bash
# Backup originals
mv flash-loan-bot.js flash-loan-bot.js.backup
mv server.js server.js.backup

# Use new versions
mv flash-loan-bot-integrated.js flash-loan-bot.js
mv server-integrated.js server.js
```

### 5. Create Provider Utility

```bash
mkdir -p utils
# Copy provider.js artifact to utils/provider.js
```

### 6. Install Dependencies (if needed)

```bash
npm install
```

### 7. Start the Dashboard

```bash
node server.js
```

Navigate to `http://localhost:3000` - you should see all three bots (poly, liquidation, flashLoan).

## How It Works

### Flash Loan Flow

1. **Scan**: Bot queries Aave V3 Polygon subgraph every 15s for users with HF < 1.0
2. **Evaluate**: Calculates profit: `(5% Aave bonus) - (0.09% flash loan fee) - (swap slippage) - (gas)`
3. **Execute**: If profit > $10 threshold:
   - Calls `FlashLoanLiquidator.executeFlashLoanLiquidation()`
   - Contract borrows debt token from Aave
   - Liquidates user position
   - Receives collateral + 5% bonus
   - Swaps collateral → debt token on Uniswap
   - Repays flash loan + fee
   - Keeps profit

### Integration with Liquidation Bot

- **LiquidationBot** uses contract method `executeLiquidation()` (no flash loan, needs upfront capital)
- **FlashLoanBot** uses `FlashLoanLiquidator` contract (flash loan, no upfront capital needed)
- Both scan same Aave subgraph but can run independently
- Dashboard shows both bots with separate start/stop controls

## Dashboard Controls

WebSocket commands:
```javascript
// Start flash loan bot
ws.send(JSON.stringify({ bot: 'flashLoan', command: 'start' }))

// Stop flash loan bot
ws.send(JSON.stringify({ bot: 'flashLoan', command: 'stop' }))

// Get status
fetch('/api/status').then(r => r.json())
```

## Testing Checklist

- [ ] `npx hardhat compile` succeeds
- [ ] Deploy FlashLoanLiquidator to Polygon
- [ ] Add `FLASH_LOAN_LIQUIDATOR_ADDRESS` to .env
- [ ] Update `liquidationBot` address in live-liquidation-bot.cjs
- [ ] Create `utils/provider.js`
- [ ] Replace flash-loan-bot.js with integrated version
- [ ] Replace server.js with integrated version
- [ ] Run `node server.js`
- [ ] Open `http://localhost:3000`
- [ ] Start flash loan bot from dashboard
- [ ] Check logs for scanning activity

## Configuration

Edit thresholds in `.env`:

```bash
MIN_PROFIT_THRESHOLD=10  # Minimum $10 profit
FLASH_LOAN_LIQUIDATOR_ADDRESS=0x...
POLYGON_RPC_URL=https://polygon-mainnet.infura.io/v3/YOUR_KEY
PRIVATE_KEY=0x...
```

## Troubleshooting

**"Provider utility missing"**
- Create `utils/provider.js` from artifact

**"Contract not deployed"**
- Run deployment script
- Check address in .env

**"No liquidatable positions found"**
- Normal - bot scans every 15s
