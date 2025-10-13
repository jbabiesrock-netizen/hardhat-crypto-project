const { ethers } = require('ethers');

class RPCHealthMonitor {
  constructor(rpcUrl, backupUrl = null, logger = console) {
    this.rpcUrl = rpcUrl;
    this.backupUrl = backupUrl;
    this.logger = logger;
    this.loggerType = logger.log && logger.log.length > 1 ? 'custom' : 'console';
    this.provider = new ethers.JsonRpcProvider(rpcUrl);
    this.failureCount = 0;
    this.lastCheck = Date.now();
    this.lastBlockNumber = 0;
    this.isUsingBackup = false;
    this.healthCheckInterval = null;
  }
  
  log(message) {
    if (this.loggerType === 'custom') {
      this.logger.log('server', message);
    } else {
      this.logger.log(message);
    }
  }
  
  async checkHealth() {
    try {
      const startTime = Date.now();
      const blockNumber = await this.provider.getBlockNumber();
      const responseTime = Date.now() - startTime;
      
      // Check if we're getting new blocks
      if (blockNumber === this.lastBlockNumber) {
        this.log('⚠️ RPC not producing new blocks');
        this.failureCount++;
      } else {
        this.lastBlockNumber = blockNumber;
      }
      
      // Check response time
      if (responseTime > 5000) {
        this.log(`⚠️ RPC slow: ${responseTime}ms response time`);
        this.failureCount++;
      } else {
        // Reset failure count on success
        if (this.failureCount > 0) {
          this.log(`✅ RPC recovered (response: ${responseTime}ms)`);
        }
        this.failureCount = 0;
      }
      
      this.lastCheck = Date.now();
      
      // Switch to backup if too many failures
      if (this.failureCount >= 5 && !this.isUsingBackup) {
        await this.switchToBackup();
      }
      
      return {
        healthy: this.failureCount < 5,
        blockNumber,
        responseTime,
        failureCount: this.failureCount,
        usingBackup: this.isUsingBackup
      };
    } catch (error) {
      this.failureCount++;
      this.log(`❌ RPC health check failed (${this.failureCount} failures): ${error.message}`);
      
      if (this.failureCount >= 5 && !this.isUsingBackup) {
        await this.switchToBackup();
      }
      
      return {
        healthy: false,
        error: error.message,
        failureCount: this.failureCount,
        usingBackup: this.isUsingBackup
      };
    }
  }
  
  async switchToBackup() {
    if (!this.backupUrl) {
      this.log('❌ No backup RPC configured');
      return false;
    }
    
    this.log(`🔄 Switching to backup RPC: ${this.backupUrl}`);
    
    try {
      this.provider = new ethers.JsonRpcProvider(this.backupUrl);
      
      // Test backup connection
      await this.provider.getBlockNumber();
      
      this.isUsingBackup = true;
      this.failureCount = 0;
      this.log('✅ Successfully switched to backup RPC');
      
      return true;
    } catch (error) {
      this.log(`❌ Backup RPC also failed: ${error.message}`);
      return false;
    }
  }
  
  async switchToPrimary() {
    if (!this.isUsingBackup) {
      return false;
    }
    
    this.log('🔄 Attempting to switch back to primary RPC');
    
    try {
      const testProvider = new ethers.JsonRpcProvider(this.rpcUrl);
      await testProvider.getBlockNumber();
      
      this.provider = testProvider;
      this.isUsingBackup = false;
      this.failureCount = 0;
      this.log('✅ Successfully switched back to primary RPC');
      
      return true;
    } catch (error) {
      this.log(`⚠️ Primary RPC still unavailable: ${error.message}`);
      return false;
    }
  }
  
  startMonitoring(intervalMs = 60000) {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }
    
    this.log(`🏥 Starting RPC health monitoring (every ${intervalMs / 1000}s)`);
    
    this.healthCheckInterval = setInterval(async () => {
      const health = await this.checkHealth();
      
      // Try to switch back to primary if using backup and primary is healthy
      if (this.isUsingBackup && health.healthy) {
        setTimeout(() => this.switchToPrimary(), 5000);
      }
    }, intervalMs);
  }
  
  stopMonitoring() {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
      this.log('🛑 Stopped RPC health monitoring');
    }
  }
  
  getProvider() {
    return this.provider;
  }
  
  getStatus() {
    return {
      currentRPC: this.isUsingBackup ? this.backupUrl : this.rpcUrl,
      isUsingBackup: this.isUsingBackup,
      failureCount: this.failureCount,
      lastCheck: new Date(this.lastCheck).toISOString(),
      lastBlockNumber: this.lastBlockNumber
    };
  }
}

module.exports = { RPCHealthMonitor };
