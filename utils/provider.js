const { ethers } = require('ethers');

function createProvider(rpcUrl, wsUrl = null, options = {}) {
  // ALWAYS use HTTP only (no websockets due to rate limits)
  return new ethers.JsonRpcProvider(rpcUrl);
}

module.exports = { createProvider };
