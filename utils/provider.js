const { ethers } = require('ethers');

function createProvider(rpcUrl, wsUrl) {
  // Always use HTTP provider to avoid WebSocket rate limit issues
  // WebSocket disabled: causes 429 errors with Infura/Alchemy free tier
  
  const backupRpcUrl = process.env.POLYGON_RPC_BACKUP || 'https://polygon-rpc.com';
  
  console.log(`Using HTTP RPC: ${rpcUrl}`);
  console.log(`Backup RPC available: ${backupRpcUrl}`);
  
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  
  // Add error handler to automatically fallback to backup RPC
  const originalSend = provider.send.bind(provider);
  let usingBackup = false;
  
  provider.send = async function(method, params) {
    try {
      return await originalSend(method, params);
    } catch (error) {
      // If primary RPC fails, try backup
      const shouldFallback = !usingBackup && (
        error.code === 'SERVER_ERROR' || 
        error.code === 'TIMEOUT' || 
        error.code === 'NETWORK_ERROR' ||
        error.message.includes('429') ||
        error.message.includes('Too Many Requests') ||
        error.message.includes('rate limit')
      );
      
      if (shouldFallback) {
        console.log(`⚠️ Primary RPC failed (${error.code || error.message}), switching to backup: ${backupRpcUrl}`);
        usingBackup = true;
        
        // Create new provider with backup URL
        const backupProvider = new ethers.JsonRpcProvider(backupRpcUrl);
        try {
          return await backupProvider.send(method, params);
        } catch (backupError) {
          console.log(`❌ Backup RPC also failed: ${backupError.message}`);
          throw backupError;
        }
      }
      throw error;
    }
  };
  
  return provider;
}

module.exports = { createProvider };
