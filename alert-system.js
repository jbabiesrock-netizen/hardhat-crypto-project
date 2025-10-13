// alert-system.js
const { ethers } = require('ethers');

class AlertSystem {
  constructor(config) {
    this.discordWebhook = config.discordWebhook;
    this.alertEmail = config.alertEmail;
    this.alertThresholds = {
      lowBalance: ethers.parseEther('50'),
      failureRate: 0.5, // 50% failures
      consecutiveFailures: 5
    };
    this.failures = {};
  }
  
  async sendAlert(title, message, severity = 'warning') {
    const emoji = {
      'critical': '🚨',
      'warning': '⚠️',
      'info': 'ℹ️'
    };
    
    const alert = {
      title: `${emoji[severity]} ${title}`,
      message: message,
      timestamp: new Date().toISOString(),
      severity: severity
    };
    
    console.log(`ALERT: ${JSON.stringify(alert)}`);
    
    // Discord webhook
    if (this.discordWebhook) {
      await this.sendToDiscord(alert);
    }
    
    // Email
    if (this.alertEmail) {
      await this.sendEmail(alert);
    }
  }
  
  async sendToDiscord(alert) {
    try {
      const response = await fetch(this.discordWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          embeds: [{
            title: alert.title,
            description: alert.message,
            color: alert.severity === 'critical' ? 15548997 : 16776960,
            timestamp: alert.timestamp
          }]
        })
      });
      
      if (!response.ok) {
        console.error('Failed to send Discord alert');
      }
    } catch (error) {
      console.error('Discord alert error:', error);
    }
  }
  
  async sendEmail(alert) {
    // Implement email sending (using nodemailer, sendgrid, etc.)
    // This is optional
  }
  
  trackFailure(botName) {
    if (!this.failures[botName]) {
      this.failures[botName] = { count: 0, lastReset: Date.now() };
    }
    
    this.failures[botName].count++;
    
    // Alert on consecutive failures
    if (this.failures[botName].count >= this.alertThresholds.consecutiveFailures) {
      this.sendAlert(
        `${botName} Bot Failing`,
        `${this.failures[botName].count} consecutive failures detected`,
        'critical'
      );
    }
    
    // Reset counter after 1 hour
    if (Date.now() - this.failures[botName].lastReset > 3600000) {
      this.failures[botName] = { count: 0, lastReset: Date.now() };
    }
  }
  
  trackSuccess(botName) {
    if (this.failures[botName]) {
      this.failures[botName].count = Math.max(0, this.failures[botName].count - 1);
    }
  }
}

module.exports = { AlertSystem };
