# Flash Liquidation Bot

## Overview

The Flash Liquidation Bot monitors Aave V3 lending protocol for undercollateralized positions and executes liquidations using flash loans. This bot requires **zero capital** - only gas fees (~$0.10 per liquidation).

## How It Works

1. **Position Monitoring**: Queries Aave subgraph every 60 seconds for all borrowers
2. **Health Factor Calculation**: Calculates health factor for each position
3. **Liquidation Execution**: When HF < 1.0, executes liquidation via flash loan
4. **Profit Capture**: Earns 5% liquidation bonus from Aave

## Key Features

- ✅ **Zero Capital Required**: Uses flash loans from Uniswap V3
- ✅ **Automated Monitoring**: Scans Aave every 60 seconds
- ✅ **Dashboard Integration**: Real-time stats via StatsManager
- ✅ **Risk-Free**: Only pays gas if liquidation succeeds
- ✅ **Profitable**: 5% liquidation bonus on each execution

## Configuration

### Environment Variables

```bash
# Required
PRIVATE_KEY=your_private_key
POLYGON_RPC_URL=https://polygon-rpc.com
FLASH_LIQUIDATOR_CONTRACT_ADDRESS=0xae4F526BD130858fB5A5F96da0A89f69cC561A44

# Optional
AAVE_SUBGRAPH=https://api.thegraph.com/subgraphs/name/aave/protocol-v3-polygon
SCAN_INTERVAL=60000  # milliseconds
```

### Contract Addresses

- **Flash Liquidator**: `0xae4F526BD130858fB5A5F96da0A89f69cC561A44`
- **Aave V3 Pool**: `0x794a61358D6845594F94dc1DB02A252b5b4814aD`
- **Uniswap V3 Factory**: `0x1F98431c8aD98523631AE4a59f267346ea31F984`

## Running the Bot

### Using PM2 (Recommended)

```bash
# Start the bot
pm2 start run-flash-liquidation.js --name flash-liquidation

# View logs
pm2 logs flash-liquidation

# Stop the bot
pm2 stop flash-liquidation

# Restart the bot
pm2 restart flash-liquidation
```

### Direct Execution

```bash
node run-flash-liquidation.js
```

## Dashboard Monitoring

The bot integrates with the dashboard at `http://localhost:3000`

### Metrics Displayed

- **Liquidations Found**: Number of liquidatable positions detected
- **Total Liquidations**: Number of liquidations executed
- **Successful**: Number of successful liquidations
- **Total Profit**: Cumulative profit in USD
- **Success Rate**: Percentage of successful liquidations
- **Capital Required**: Always $0.00 (flash loans only)

### Real-Time Logs

The dashboard shows:
- Position scanning activity
- Health factor calculations
- Liquidation attempts
- Transaction hashes
- Profit per liquidation

## How Liquidations Work

### Health Factor Formula

```
HF = (Collateral Value × Liquidation Threshold) / Debt Value
```

- **HF > 1.0**: Position is healthy
- **HF < 1.0**: Position is liquidatable
- **HF = 0**: Position is fully underwater

### Liquidation Process

1. Bot detects position with HF < 1.0
2. Calculates optimal debt to cover (max 50% of debt)
3. Requests flash loan from Uniswap V3
4. Executes liquidation on Aave
5. Receives collateral + 5% bonus
6. Swaps collateral back to debt token
7. Repays flash loan
8. Keeps profit (5% bonus - gas - swap fees)

### Example Liquidation

```
User Position:
- Collateral: 1000 USDC
- Debt: 950 USDT
- Health Factor: 0.95 (liquidatable!)

Liquidation:
- Flash loan: 475 USDT (50% of debt)
- Receive: 500 USDC (475 + 5% bonus)
- Swap 475 USDC → 475 USDT
- Repay flash loan: 475 USDT
- Profit: 25 USDC - gas - swap fees ≈ $20
```

## Gas Costs

- **Average Gas**: 400,000 - 500,000 gas units
- **Gas Price**: ~30 gwei on Polygon
- **Cost per Liquidation**: ~$0.10 - $0.15
- **Break-even**: Liquidations > $1 profit

## Risk Management

### Built-in Protections

1. **Gas Limit**: Set to 500,000 to prevent runaway transactions
2. **Slippage Protection**: 1% max slippage on swaps
3. **Health Factor Check**: Only liquidates HF < 1.0
4. **Contract Verification**: Checks contract exists before starting

### Potential Risks

- **Competition**: Other bots may liquidate first
- **Gas Spikes**: High gas prices reduce profitability
- **Failed Transactions**: Lose gas if liquidation fails
- **Slippage**: Large liquidations may have high slippage

## Profitability

### Expected Returns

- **Small Liquidations** ($100-$1,000): $5-$50 profit
- **Medium Liquidations** ($1,000-$10,000): $50-$500 profit
- **Large Liquidations** ($10,000+): $500+ profit

### Factors Affecting Profit

- Liquidation size (larger = more profit)
- Gas prices (lower = more profit)
- Competition (fewer bots = more opportunities)
- Market volatility (higher = more liquidations)

## Troubleshooting

### Bot Not Finding Positions

```bash
# Check subgraph is accessible
curl https://api.thegraph.com/subgraphs/name/aave/protocol-v3-polygon

# Verify RPC connection
node -e "const ethers = require('ethers'); const p = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL); p.getBlockNumber().then(console.log)"
```

### Contract Owner Mismatch

The bot no longer checks contract ownership. Flash liquidation is permissionless - anyone can call the contract.

### Failed Liquidations

Check logs for:
- Insufficient gas
- Position already liquidated
- Health factor > 1.0
- Slippage too high

## Code Structure

```
bots/flash-liquidation-bot.js    # Main bot logic
run-flash-liquidation.js         # PM2 entry point
contracts/FlashLiquidator.sol    # Flash loan contract
shared/stats-manager.js          # Dashboard integration
```

## Events

The bot emits the following events:

- `log`: General logging messages
- `opportunity`: Liquidation opportunity found
- `liquidation`: Liquidation executed
- `error`: Error occurred

## Stats Manager Integration

The bot updates the following stats:

```javascript
{
  status: 'running',
  liquidationsFound: 5,
  totalLiquidations: 3,
  successfulLiquidations: 2,
  totalProfit: 45.67,
  lastCheck: '2025-01-18T22:30:00Z',
  logs: [...]
}
```

## Best Practices

1. **Monitor Gas Prices**: Pause bot during high gas periods
2. **Check Dashboard**: Monitor success rate and profitability
3. **Update Subgraph**: Use latest Aave subgraph URL
4. **Maintain Balance**: Keep 5-10 MATIC for gas
5. **Log Analysis**: Review logs for optimization opportunities

## Future Improvements

- [ ] Multi-chain support (Ethereum, Arbitrum, Optimism)
- [ ] Dynamic gas price adjustment
- [ ] Profit threshold filtering
- [ ] Telegram notifications
- [ ] Advanced health factor prediction
- [ ] MEV protection via Flashbots

## Support

For issues or questions:
- Check logs: `pm2 logs flash-liquidation`
- Review dashboard: `http://localhost:3000`
- Check contract: [PolygonScan](https://polygonscan.com/address/0xae4F526BD130858fB5A5F96da0A89f69cC561A44)

## License

MIT License - See LICENSE file for details
