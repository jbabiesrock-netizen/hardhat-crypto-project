const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

/**
 * Alert Monitor
 * Watches for important events and logs them prominently
 */

const ALERT_FILE = path.join(__dirname, '..', 'logs', 'alerts.log');
const STATS_FILE = path.join(__dirname, '..', 'logs', 'bot-stats.json');

let lastStats = {};

function logAlert(message, type = 'INFO') {
  const timestamp = new Date().toISOString();
  const alert = `[${timestamp}] [${type}] ${message}\n`;
  
  // Append to alert log
  fs.appendFileSync(ALERT_FILE, alert);
  
  // Print to console with color
  const colors = {
    'INFO': '\x1b[36m',    // Cyan
    'SUCCESS': '\x1b[32m', // Green
    'WARNING': '\x1b[33m', // Yellow
    'ERROR': '\x1b[31m'    // Red
  };
  
  console.log(`${colors[type] || ''}${alert}\x1b[0m`);
}

function checkForAlerts() {
  if (!fs.existsSync(STATS_FILE)) {
    return;
  }
  
  try {
    const stats = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
    
    for (const [botName, botStats] of Object.entries(stats.bots || {})) {
      const lastBot = lastStats[botName] || {};
      
      // Alert on new opportunities
      if (botStats.opportunitiesFound > (lastBot.opportunitiesFound || 0)) {
        logAlert(`${botName}: New opportunity detected!`, 'INFO');
      }
      
      // Alert on successful trades
      if (botStats.successfulTrades > (lastBot.successfulTrades || 0)) {
        const profit = botStats.netProfit || 0;
        logAlert(`${botName}: Trade executed! Profit: ${profit.toFixed(4)} MATIC`, 'SUCCESS');
      }
      
      // Alert on failed trades
      if (botStats.failedTrades > (lastBot.failedTrades || 0)) {
        logAlert(`${botName}: Trade failed`, 'WARNING');
      }
      
      // Alert on errors
      if (botStats.lastError && botStats.lastError !== lastBot.lastError) {
        logAlert(`${botName}: Error - ${botStats.lastError}`, 'ERROR');
      }
      
      // Alert on low balance
      if (botStats.balance && parseFloat(botStats.balance) < 0.5) {
        logAlert(`${botName}: Low balance warning (${botStats.balance} MATIC)`, 'WARNING');
      }
    }
    
    lastStats = stats.bots || {};
    
  } catch (error) {
    console.error('Error checking alerts:', error.message);
  }
}

// Initial message
console.log('🔔 Alert Monitor Started');
console.log('Watching for important events...\n');

// Check every 10 seconds
setInterval(checkForAlerts, 10000);

// Keep process alive
process.on('SIGINT', () => {
  logAlert('Alert monitor stopped', 'INFO');
  process.exit(0);
});
