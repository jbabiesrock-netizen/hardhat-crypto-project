const fs = require('fs');
const path = require('path');

/**
 * Shared stats manager for bot-to-dashboard communication
 * Bots write stats, dashboard reads them
 */
class StatsManager {
  constructor(botName) {
    this.botName = botName;
    this.statsDir = path.join(__dirname, '..', 'logs');
    this.statsFile = path.join(this.statsDir, 'bot-stats.json');
    
    // Ensure logs directory exists
    if (!fs.existsSync(this.statsDir)) {
      fs.mkdirSync(this.statsDir, { recursive: true });
    }
    
    // Initialize stats file if it doesn't exist
    if (!fs.existsSync(this.statsFile)) {
      this.initializeStats();
    }
  }
  
  initializeStats() {
    const initialStats = {
      lastUpdated: new Date().toISOString(),
      bots: {
        arbitrage: {
          status: 'stopped',
          opportunities: 0,
          trades: 0,
          successful: 0,
          failed: 0,
          netProfit: 0,
          gasSpent: 0,
          successRate: 0,
          lastScan: null,
          lastTrade: null,
          logs: []
        },
        yield: {
          status: 'stopped',
          positions: 0,
          deposited: 0,
          earned: 0,
          roi: 0,
          rebalances: 0,
          lastScan: null,
          logs: []
        },
        jit: {
          status: 'stopped',
          swapsDetected: 0,
          liquidityProvided: 0,
          feesEarned: 0,
          gasSpent: 0,
          netProfit: 0,
          avgHoldTime: 0,
          logs: []
        },
        poly: {
          status: 'stopped',
          totalTrades: 0,
          successfulTrades: 0,
          totalPnL: 0,
          currentPosition: 'NONE',
          currentPrice: 0,
          balance: 0,
          logs: []
        },
        liquidation: {
          status: 'stopped',
          totalScans: 0,
          targetsFound: 0,
          liquidations: 0,
          netProfit: 0,
          lastProfit: 0,
          lastTx: null,
          logs: []
        },
        flashLoan: {
          status: 'stopped',
          totalScans: 0,
          opportunities: 0,
          executed: 0,
          successful: 0,
          successRate: 0,
          netProfit: 0,
          logs: []
        },
        mev: {
          status: 'stopped',
          totalScans: 0,
          opportunities: 0,
          successful: 0,
          successRate: 0,
          netProfit: 0,
          gasSpent: 0,
          logs: []
        },
        'flash-liquidation': {
          status: 'stopped',
          liquidationsFound: 0,
          totalLiquidations: 0,
          successfulLiquidations: 0,
          totalProfit: 0,
          lastCheck: null,
          logs: []
        },
        'arbitrage-arbitrum': {
          status: 'stopped',
          network: 'Arbitrum',
          opportunities: 0,
          trades: 0,
          successful: 0,
          failed: 0,
          netProfit: 0,
          gasSpent: 0,
          lastScan: null,
          lastTrade: null,
          logs: []
        },
        'liquidation-arbitrum': {
          status: 'stopped',
          network: 'Arbitrum',
          totalScans: 0,
          targetsFound: 0,
          liquidations: 0,
          netProfit: 0,
          lastProfit: 0,
          logs: []
        }
      },
      aggregated: {
        totalProfit: 0,
        totalScans: 0,
        successfulTrades: 0,
        totalLiquidations: 0,
        gasSpent: 0,
        uptime: 0
      }
    };
    
    fs.writeFileSync(this.statsFile, JSON.stringify(initialStats, null, 2));
  }
  
  readStats() {
    try {
      const data = fs.readFileSync(this.statsFile, 'utf8');
      
      // Validate JSON before parsing
      if (!data || data.trim().length === 0) {
        throw new Error('Empty stats file');
      }
      
      return JSON.parse(data);
    } catch (error) {
      // Only log once to avoid spam
      if (!this._errorLogged) {
        console.error('Failed to read stats:', error.message);
        this._errorLogged = true;
      }
      
      // Reinitialize if corrupted
      this.initializeStats();
      
      // Try reading again
      try {
        const data = fs.readFileSync(this.statsFile, 'utf8');
        return JSON.parse(data);
      } catch (e) {
        // Return minimal valid stats
        return {
          lastUpdated: new Date().toISOString(),
          bots: {},
          aggregated: {
            totalProfit: 0,
            totalScans: 0,
            successfulTrades: 0,
            totalLiquidations: 0,
            gasSpent: 0
          }
        };
      }
    }
  }
  
  writeStats(stats) {
    try {
      // Ensure directory exists
      if (!fs.existsSync(this.statsDir)) {
        fs.mkdirSync(this.statsDir, { recursive: true });
      }
      
      stats.lastUpdated = new Date().toISOString();
      
      // Validate stats object before writing
      if (!stats || typeof stats !== 'object') {
        console.error('[StatsManager] Invalid stats object');
        return;
      }
      
      const statsJson = JSON.stringify(stats, null, 2);
      
      // Don't write empty or invalid JSON
      if (!statsJson || statsJson.length < 10) {
        console.error('[StatsManager] Stats JSON too short or empty');
        return;
      }
      
      // Direct write (no temp file)
      fs.writeFileSync(this.statsFile, statsJson);
    } catch (error) {
      console.error('[StatsManager] Write error:', error.message);
    }
  }
  
  updateBotStats(updates) {
    const stats = this.readStats();
    
    if (!stats.bots[this.botName]) {
      stats.bots[this.botName] = {};
    }
    
    // Merge updates
    Object.assign(stats.bots[this.botName], updates);
    
    // Update aggregated stats
    this.updateAggregated(stats);
    
    this.writeStats(stats);
  }
  
  updateAggregated(stats) {
    const agg = {
      totalProfit: 0,
      totalScans: 0,
      successfulTrades: 0,
      totalLiquidations: 0,
      gasSpent: 0
    };
    
    Object.values(stats.bots).forEach(bot => {
      agg.totalProfit += bot.netProfit || 0;
      agg.totalScans += bot.totalScans || bot.swapsDetected || bot.opportunities || 0;
      agg.successfulTrades += bot.successful || bot.successfulTrades || 0;
      agg.totalLiquidations += bot.liquidations || 0;
      agg.gasSpent += bot.gasSpent || 0;
    });
    
    stats.aggregated = agg;
  }
  
  addLog(message, level = 'info') {
    const stats = this.readStats();
    
    if (!stats.bots[this.botName]) {
      stats.bots[this.botName] = { logs: [] };
    }
    
    if (!stats.bots[this.botName].logs) {
      stats.bots[this.botName].logs = [];
    }
    
    const logEntry = {
      timestamp: new Date().toISOString(),
      level,
      message
    };
    
    // Keep last 100 logs
    stats.bots[this.botName].logs.push(logEntry);
    if (stats.bots[this.botName].logs.length > 100) {
      stats.bots[this.botName].logs = stats.bots[this.botName].logs.slice(-100);
    }
    
    this.writeStats(stats);
  }
  
  setStatus(status) {
    this.updateBotStats({ status });
  }
  
  incrementCounter(field, amount = 1) {
    const stats = this.readStats();
    const currentValue = stats.bots[this.botName]?.[field] || 0;
    this.updateBotStats({ [field]: currentValue + amount });
  }
  
  getAllStats() {
    return this.readStats();
  }
}

module.exports = StatsManager;
