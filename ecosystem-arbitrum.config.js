module.exports = {
  apps: [
    {
      name: 'arbitrage-arbitrum',
      script: './run-arbitrage-arbitrum.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
        NETWORK: 'arbitrum',
        RPC_URL: process.env.ARBITRUM_RPC_URL,
        WS_URL: process.env.ARBITRUM_WS_URL,
        PRIVATE_KEY: process.env.PRIVATE_KEY,
        CONTRACT_ADDRESS: process.env.ARBITRUM_ARBITRAGE_CONTRACT,
        FLASH_CONTRACT_ADDRESS: process.env.ARBITRUM_FLASH_ARBITRAGE_CONTRACT,
        MIN_PROFIT_THRESHOLD: '0.001',
        SCAN_INTERVAL: process.env.SCAN_INTERVAL_ARBITRAGE || '60000',
        DRY_RUN: process.env.DRY_RUN || 'false'
      },
      error_file: './logs/arbitrum-arbitrage-error.log',
      out_file: './logs/arbitrum-arbitrage-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss'
    },
    {
      name: 'flash-liquidation-arbitrum',
      script: './run-flash-liquidation-arbitrum.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
        NETWORK: 'arbitrum',
        RPC_URL: process.env.ARBITRUM_RPC_URL,
        WS_URL: process.env.ARBITRUM_WS_URL,
        PRIVATE_KEY: process.env.PRIVATE_KEY,
        CONTRACT_ADDRESS: process.env.ARBITRUM_FLASH_LIQUIDATOR,
        MIN_PROFIT_THRESHOLD: '0.001',
        SCAN_INTERVAL: process.env.SCAN_INTERVAL_LIQUIDATION || '120000',
        DRY_RUN: process.env.DRY_RUN || 'false'
      },
      error_file: './logs/arbitrum-liquidation-error.log',
      out_file: './logs/arbitrum-liquidation-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss'
    }
  ]
};
