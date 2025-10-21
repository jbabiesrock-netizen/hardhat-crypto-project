const fs = require('fs');
const path = require('path');

/**
 * Performance Monitor
 * Analyzes bot performance and suggests optimizations
 */

function analyzeStats() {
  const statsPath = path.join(__dirname, '..', 'logs', 'bot-stats.json');
  
  if (!fs.existsSync(statsPath)) {
    console.log('⚠️  No stats file found. Bots need to run first.');
    return;
  }
  
  const stats = JSON.parse(fs.readFileSync(statsPath, 'utf8'));
  
  console.log('📊 Performance Analysis\n');
  console.log('='.repeat(50));
  
  // Analyze each bot
  for (const [botName, botStats] of Object.entries(stats.bots || {})) {
    console.log(`\n🤖 ${botName.toUpperCase()}`);
    console.log('-'.repeat(50));
    
    if (botStats.totalScans) {
      const scanRate = botStats.totalScans / (botStats.uptime || 1);
      console.log(`  Scans: ${botStats.totalScans} (${scanRate.toFixed(2)}/min)`);
    }
    
    if (botStats.opportunitiesFound !== undefined) {
      const oppRate = (botStats.opportunitiesFound / (botStats.totalScans || 1)) * 100;
      console.log(`  Opportunities: ${botStats.opportunitiesFound} (${oppRate.toFixed(2)}%)`);
    }
    
    if (botStats.successfulTrades !== undefined) {
      const successRate = (botStats.successfulTrades / (botStats.totalTrades || 1)) * 100;
      console.log(`  Success Rate: ${successRate.toFixed(2)}%`);
    }
    
    if (botStats.netProfit !== undefined) {
      console.log(`  Net Profit: ${botStats.netProfit.toFixed(4)} MATIC`);
    }
    
    if (botStats.gasSpent !== undefined) {
      console.log(`  Gas Spent: ${botStats.gasSpent.toFixed(4)} MATIC`);
    }
    
    // Suggestions
    console.log('\n  💡 Suggestions:');
    
    if (botStats.totalScans > 0 && botStats.opportunitiesFound === 0) {
      console.log('     - No opportunities found yet (normal in stable markets)');
      console.log('     - Consider lowering profit threshold');
      console.log('     - Increase scan frequency during volatile periods');
    }
    
    if (botStats.successfulTrades > 0) {
      const profitPerTrade = botStats.netProfit / botStats.successfulTrades;
      if (profitPerTrade < 0.01) {
        console.log('     - Profit per trade is low');
        console.log('     - Consider increasing minimum profit threshold');
      }
    }
    
    if (botStats.gasSpent > botStats.netProfit) {
      console.log('     ⚠️  Gas costs exceed profits!');
      console.log('     - Increase minimum profit threshold');
      console.log('     - Reduce scan frequency');
      console.log('     - Wait for more volatile market conditions');
    }
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('\n📈 Overall Recommendations:\n');
  
  const totalProfit = Object.values(stats.bots || {})
    .reduce((sum, bot) => sum + (bot.netProfit || 0), 0);
  
  const totalGas = Object.values(stats.bots || {})
    .reduce((sum, bot) => sum + (bot.gasSpent || 0), 0);
  
  console.log(`  Total Profit: ${totalProfit.toFixed(4)} MATIC`);
  console.log(`  Total Gas: ${totalGas.toFixed(4)} MATIC`);
  console.log(`  Net: ${(totalProfit - totalGas).toFixed(4)} MATIC`);
  
  if (totalProfit > 0) {
    console.log('\n  ✅ System is profitable!');
  } else if (totalGas > 0) {
    console.log('\n  ⚠️  System has spent gas but not yet profitable');
    console.log('     This is normal - opportunities take time');
  } else {
    console.log('\n  ℹ️  System is monitoring - no trades executed yet');
  }
  
  console.log('\n' + '='.repeat(50));
}

// Run analysis
try {
  analyzeStats();
} catch (error) {
  console.error('Error analyzing stats:', error.message);
}
