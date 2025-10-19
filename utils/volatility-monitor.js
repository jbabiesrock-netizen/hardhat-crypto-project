const { ethers } = require('ethers');

/**
 * Volatility Monitor
 * Tracks price movements and adjusts scan frequency during high volatility
 */
class VolatilityMonitor {
  constructor(provider, config = {}) {
    this.provider = provider;
    this.priceHistory = new Map(); // token -> array of prices
    this.maxHistoryLength = config.maxHistoryLength || 20;
    this.highVolatilityThreshold = config.highVolatilityThreshold || 2.0; // 2% price change
    this.normalScanInterval = config.normalScanInterval || 45000; // 45 seconds
    this.highVolatilityScanInterval = config.highVolatilityScanInterval || 15000; // 15 seconds
    this.isHighVolatility = false;
    this.lastVolatilityCheck = Date.now();
  }

  /**
   * Add price data point
   */
  addPrice(token, price) {
    if (!this.priceHistory.has(token)) {
      this.priceHistory.set(token, []);
    }
    
    const history = this.priceHistory.get(token);
    history.push({
      price: parseFloat(price),
      timestamp: Date.now()
    });
    
    // Keep only recent history
    if (history.length > this.maxHistoryLength) {
      history.shift();
    }
  }

  /**
   * Calculate volatility for a token
   * Returns percentage change over the history period
   */
  calculateVolatility(token) {
    const history = this.priceHistory.get(token);
    if (!history || history.length < 2) {
      return 0;
    }

    // Calculate standard deviation of price changes
    const prices = history.map(h => h.price);
    const changes = [];
    
    for (let i = 1; i < prices.length; i++) {
      const change = ((prices[i] - prices[i-1]) / prices[i-1]) * 100;
      changes.push(Math.abs(change));
    }

    // Average absolute change
    const avgChange = changes.reduce((a, b) => a + b, 0) / changes.length;
    return avgChange;
  }

  /**
   * Check if market is in high volatility
   */
  checkVolatility() {
    const now = Date.now();
    
    // Check every 30 seconds
    if (now - this.lastVolatilityCheck < 30000) {
      return this.isHighVolatility;
    }
    
    this.lastVolatilityCheck = now;
    
    let totalVolatility = 0;
    let tokenCount = 0;
    
    for (const [token, history] of this.priceHistory.entries()) {
      if (history.length >= 5) { // Need at least 5 data points
        const volatility = this.calculateVolatility(token);
        totalVolatility += volatility;
        tokenCount++;
      }
    }
    
    if (tokenCount === 0) {
      this.isHighVolatility = false;
      return false;
    }
    
    const avgVolatility = totalVolatility / tokenCount;
    const wasHighVolatility = this.isHighVolatility;
    this.isHighVolatility = avgVolatility > this.highVolatilityThreshold;
    
    // Log volatility changes
    if (this.isHighVolatility !== wasHighVolatility) {
      console.log(`[${new Date().toLocaleTimeString()}] 📊 Volatility ${this.isHighVolatility ? 'INCREASED' : 'DECREASED'}: ${avgVolatility.toFixed(2)}%`);
    }
    
    return this.isHighVolatility;
  }

  /**
   * Get recommended scan interval based on volatility
   */
  getScanInterval() {
    return this.isHighVolatility ? this.highVolatilityScanInterval : this.normalScanInterval;
  }

  /**
   * Get volatility status
   */
  getStatus() {
    const tokens = Array.from(this.priceHistory.keys());
    const volatilities = {};
    
    for (const token of tokens) {
      volatilities[token] = this.calculateVolatility(token).toFixed(2) + '%';
    }
    
    return {
      isHighVolatility: this.isHighVolatility,
      scanInterval: this.getScanInterval(),
      tokens: volatilities
    };
  }

  /**
   * Clear old price data
   */
  cleanup() {
    const now = Date.now();
    const maxAge = 10 * 60 * 1000; // 10 minutes
    
    for (const [token, history] of this.priceHistory.entries()) {
      const filtered = history.filter(h => now - h.timestamp < maxAge);
      if (filtered.length === 0) {
        this.priceHistory.delete(token);
      } else {
        this.priceHistory.set(token, filtered);
      }
    }
  }
}

module.exports = { VolatilityMonitor };
