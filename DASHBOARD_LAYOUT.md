# Dashboard Layout

## Overview

The dashboard has been reorganized to prioritize working bots and clearly separate them from experimental/in-development bots.

## Bot Organization

### ✅ WORKING BOTS (Active & Tested)

These bots are fully functional and tested:

1. **💚 JIT Liquidity Bot** (Ethical MEV)
   - Status: Working
   - Features: Provides just-in-time liquidity for swaps
   - Styling: Green ethical theme
   - Badge: "✅ ETHICAL MEV"

2. **💱 Arbitrage Bot**
   - Status: Working
   - Features: Cross-DEX arbitrage opportunities
   - Metrics: Opportunities, Trades, Success Rate, Profit

3. **⚡ Flash Liquidation Bot** (NEW!)
   - Status: Working
   - Features: Zero-capital liquidations using flash loans
   - Styling: Green ethical theme
   - Badge: "✅ ZERO CAPITAL"
   - Metrics:
     * Liquidations Found
     * Total Liquidations
     * Successful
     * Total Profit
     * Success Rate
     * Capital Required: $0.00 (highlighted in green)

### 🔬 EXPERIMENTAL BOTS (In Development)

These bots are in development or require additional testing:

4. **🎯 Polygon Scalper Bot**
   - Status: Experimental
   - Features: Price scalping on Polygon

5. **💸 Aave Liquidation Bot**
   - Status: Experimental
   - Features: Traditional liquidations (requires capital)

6. **⚡ Flash Loan Liquidation Bot**
   - Status: Experimental
   - Features: Old flash loan implementation

7. **🔍 MEV Bot**
   - Status: Experimental
   - Features: MEV opportunity detection

8. **🌾 Yield Farming Bot**
   - Status: Experimental
   - Features: Automated yield farming

## Dashboard Features

### Aggregated Stats (Top Section)
- Total Profit across all bots
- Total Scans
- Successful Trades
- Total Liquidations
- Gas Spent
- Uptime

### Per-Bot Features
- Real-time status (RUNNING/STOPPED)
- START/STOP controls
- Download logs button
- Live metrics display
- Scrolling log viewer
- WebSocket updates every 1 second

### Styling
- **Working Bots**: Prominent placement at top
- **Ethical Bots** (JIT, Flash Liquidation): Green theme with badges
- **Experimental Bots**: Standard pink theme, moved to bottom
- **Responsive Design**: Grid layout adapts to screen size

## File Locations

- **Dashboard HTML**: `public/index.html` (served by dashboard-server)
- **Dashboard Server**: `dashboard-server.js`
- **Stats Manager**: `shared/stats-manager.js`
- **Bot Stats**: `logs/bot-stats.json`

## Accessing the Dashboard

1. Start the dashboard server:
   ```bash
   node dashboard-server.js
   ```

2. Open in browser:
   ```
   http://localhost:3000
   ```

3. Or use PM2:
   ```bash
   pm2 start dashboard-server.js --name dashboard
   pm2 logs dashboard
   ```

## WebSocket Communication

The dashboard uses WebSocket for real-time updates:

- **Connection Status**: Shows green when connected
- **Stats Updates**: Every 1 second
- **Bot Events**: Liquidations, trades, errors
- **Log Streaming**: Real-time log messages

## Bot Name Mapping

The dashboard maps bot names from stats to UI elements:

```javascript
{
  'flash-liquidation': 'flashLiquidation',  // kebab-case to camelCase
  'jit': 'jit',
  'arbitrage': 'arbitrage',
  // ... etc
}
```

## Next Steps

To make experimental bots "working":

1. Test thoroughly on testnet
2. Verify profitability
3. Add comprehensive error handling
4. Document usage
5. Move to "WORKING BOTS" section

## Troubleshooting

### Dashboard not updating
- Check WebSocket connection (green indicator)
- Verify `logs/bot-stats.json` exists
- Check dashboard-server logs

### Bots not showing
- Ensure bot name mapping is correct
- Check element IDs match in HTML and JavaScript
- Verify stats manager integration

### Styling issues
- Clear browser cache
- Check CSS classes (ethical vs standard)
- Verify HTML structure

## Summary

The dashboard now clearly shows:
- ✅ 3 Working bots at the top (JIT, Arbitrage, Flash Liquidation)
- 🔬 5 Experimental bots at the bottom
- Clear visual distinction with section headers
- Ethical bots highlighted in green
- Flash Liquidation Bot prominently displays "ZERO CAPITAL" feature
