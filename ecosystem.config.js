module.exports = {
  apps: [
    {
      name: 'dashboard',
      script: './dashboard-server.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '500M',
      autorestart: true,
      max_restarts: 100,
      min_uptime: '10s',
      restart_delay: 3000,
      env: {
        NODE_ENV: 'production',
        PORT: 3000
      }
    },
    {
      name: 'yield',
      script: './run-yield.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '500M',
      autorestart: false, // Disabled - needs more funds
      max_restarts: 0,
      min_uptime: '10s',
      restart_delay: 5000
    },
    {
      name: 'arbitrage',
      script: './run-arbitrage-optimized.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '500M',
      autorestart: true,
      max_restarts: 100,
      min_uptime: '10s',
      restart_delay: 5000
    },
    {
      name: 'jit',
      script: './run-jit.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '500M',
      autorestart: true,
      max_restarts: 100,
      min_uptime: '10s',
      restart_delay: 5000
    },
    {
      name: 'flash-liquidation',
      script: './run-flash-liquidation.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '500M',
      autorestart: true,
      max_restarts: 100,
      min_uptime: '10s',
      restart_delay: 5000
    },
    {
      name: 'arbitrage-arbitrum',
      script: './run-arbitrage-arbitrum.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '500M',
      autorestart: true,
      max_restarts: 100,
      min_uptime: '10s',
      restart_delay: 5000
    },
    {
      name: 'liquidation-arbitrum',
      script: './run-flash-liquidation-arbitrum.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '500M',
      autorestart: true,
      max_restarts: 100,
      min_uptime: '10s',
      restart_delay: 5000
    }
  ]
};
