const { ethers } = require('ethers');

/**
 * Multi-chain network configuration
 * Add new networks here to expand bot operations
 */

module.exports = {
  polygon: {
    name: 'Polygon',
    chainId: 137,
    rpcUrl: process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com',
    wsUrl: process.env.POLYGON_WS_URL,
    explorer: 'https://polygonscan.com',
    nativeCurrency: {
      name: 'MATIC',
      symbol: 'MATIC',
      decimals: 18
    },
    contracts: {
      // Flash Liquidation
      flashLiquidator: '0xae4F526BD130858fB5A5F96da0A89f69cC561A44',
      aaveV3Pool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD',
      aaveV3Oracle: '0xb023e699F5a33916Ea823A16485e259257cA8Bd1',
      
      // DEXs
      uniswapV3Factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984',
      uniswapV3Router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
      uniswapV3Quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
      quickswapRouter: '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff',
      
      // Tokens
      wmatic: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
      usdc: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
      usdt: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
      weth: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
      wbtc: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6'
    },
    gasSettings: {
      maxFeePerGas: ethers.utils.parseUnits('100', 'gwei'),
      maxPriorityFeePerGas: ethers.utils.parseUnits('30', 'gwei'),
      gasLimit: 500000
    },
    profitThresholds: {
      minLiquidation: 5, // $5 minimum
      minArbitrage: 2, // $2 minimum
      minYieldAPY: 10 // 10% minimum APY
    }
  },

  arbitrum: {
    name: 'Arbitrum One',
    chainId: 42161,
    rpcUrl: process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc',
    wsUrl: process.env.ARBITRUM_WS_URL,
    explorer: 'https://arbiscan.io',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18
    },
    contracts: {
      // Flash Liquidation
      flashLiquidator: process.env.ARBITRUM_FLASH_LIQUIDATOR || '0x825561DA85BF8c5Aa9408Cb28fBD570b54382F6e',
      arbitrageContract: process.env.ARBITRUM_ARBITRAGE_CONTRACT || '0x601F0Aa19FC4bb6dC53F849b0e3cF0B97116A4F1',
      flashArbitrageContract: process.env.ARBITRUM_FLASH_ARBITRAGE_CONTRACT || '0xB61FfD1234adecd852E650fcD495C0d826fB6cAa',
      aaveV3Pool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD',
      aaveV3Oracle: '0xb56c2F0B653B2e0b10C9b928C8580Ac5Df02C7C7',
      
      // DEXs
      uniswapV3Factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984',
      uniswapV3Router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
      uniswapV3Quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
      camelotRouter: '0xc873fEcbd354f5A56E00E710B90EF4201db2448d',
      
      // Tokens
      weth: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1',
      usdc: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
      usdt: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
      wbtc: '0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f',
      arb: '0x912CE59144191C1204E64559FE8253a0e49E6548'
    },
    gasSettings: {
      maxFeePerGas: ethers.utils.parseUnits('0.1', 'gwei'),
      maxPriorityFeePerGas: ethers.utils.parseUnits('0.01', 'gwei'),
      gasLimit: 800000
    },
    profitThresholds: {
      minLiquidation: 10,
      minArbitrage: 5,
      minYieldAPY: 15
    }
  },

  optimism: {
    name: 'Optimism',
    chainId: 10,
    rpcUrl: process.env.OPTIMISM_RPC_URL || 'https://mainnet.optimism.io',
    wsUrl: process.env.OPTIMISM_WS_URL,
    explorer: 'https://optimistic.etherscan.io',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18
    },
    contracts: {
      // Flash Liquidation (to be deployed)
      flashLiquidator: process.env.OPTIMISM_FLASH_LIQUIDATOR || null,
      aaveV3Pool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD',
      aaveV3Oracle: '0xD81eb3728a631871a7eBBaD631b5f424909f0c77',
      
      // DEXs
      uniswapV3Factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984',
      uniswapV3Router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
      uniswapV3Quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
      velodromeRouter: '0xa062aE8A9c5e11aaA026fc2670B0D65cCc8B2858',
      
      // Tokens
      weth: '0x4200000000000000000000000000000000000006',
      usdc: '0x7F5c764cBc14f9669B88837ca1490cCa17c31607',
      usdt: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58',
      wbtc: '0x68f180fcCe6836688e9084f035309E29Bf0A2095',
      op: '0x4200000000000000000000000000000000000042'
    },
    gasSettings: {
      maxFeePerGas: ethers.utils.parseUnits('0.1', 'gwei'),
      maxPriorityFeePerGas: ethers.utils.parseUnits('0.01', 'gwei'),
      gasLimit: 800000
    },
    profitThresholds: {
      minLiquidation: 10,
      minArbitrage: 5,
      minYieldAPY: 15
    }
  },

  base: {
    name: 'Base',
    chainId: 8453,
    rpcUrl: process.env.BASE_RPC_URL || 'https://mainnet.base.org',
    wsUrl: process.env.BASE_WS_URL,
    explorer: 'https://basescan.org',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18
    },
    contracts: {
      // Flash Liquidation (to be deployed)
      flashLiquidator: process.env.BASE_FLASH_LIQUIDATOR || null,
      aaveV3Pool: '0xA238Dd80C259a72e81d7e4664a9801593F98d1c5',
      aaveV3Oracle: '0x2Cc0Fc26eD4563A5ce5e8bdcfe1A2878676Ae156',
      
      // DEXs
      uniswapV3Factory: '0x33128a8fC17869897dcE68Ed026d694621f6FDfD',
      uniswapV3Router: '0x2626664c2603336E57B271c5C0b26F421741e481',
      uniswapV3Quoter: '0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a',
      aerodromeRouter: '0xcF77a3Ba9A5CA399B7c97c74d54e5b1Beb874E43',
      
      // Tokens
      weth: '0x4200000000000000000000000000000000000006',
      usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
      dai: '0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb'
    },
    gasSettings: {
      maxFeePerGas: ethers.utils.parseUnits('0.05', 'gwei'),
      maxPriorityFeePerGas: ethers.utils.parseUnits('0.01', 'gwei'),
      gasLimit: 800000
    },
    profitThresholds: {
      minLiquidation: 8,
      minArbitrage: 4,
      minYieldAPY: 12
    }
  },

  avalanche: {
    name: 'Avalanche C-Chain',
    chainId: 43114,
    rpcUrl: process.env.AVALANCHE_RPC_URL || 'https://api.avax.network/ext/bc/C/rpc',
    wsUrl: process.env.AVALANCHE_WS_URL,
    explorer: 'https://snowtrace.io',
    nativeCurrency: {
      name: 'Avalanche',
      symbol: 'AVAX',
      decimals: 18
    },
    contracts: {
      // Flash Liquidation (to be deployed)
      flashLiquidator: process.env.AVALANCHE_FLASH_LIQUIDATOR || null,
      aaveV3Pool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD',
      aaveV3Oracle: '0xEBd36016B3eD09D4693Ed4251c67Bd858c3c7C9C',
      
      // DEXs
      traderJoeRouter: '0x60aE616a2155Ee3d9A68541Ba4544862310933d4',
      pangolinRouter: '0xE54Ca86531e17Ef3616d22Ca28b0D458b6C89106',
      
      // Tokens
      wavax: '0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7',
      usdc: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E',
      usdt: '0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7',
      weth: '0x49D5c2BdFfac6CE2BFdB6640F4F80f226bc10bAB',
      wbtc: '0x50b7545627a5162F82A992c33b87aDc75187B218'
    },
    gasSettings: {
      maxFeePerGas: ethers.utils.parseUnits('30', 'gwei'),
      maxPriorityFeePerGas: ethers.utils.parseUnits('2', 'gwei'),
      gasLimit: 1000000
    },
    profitThresholds: {
      minLiquidation: 30,
      minArbitrage: 15,
      minYieldAPY: 25
    }
  },

  bsc: {
    name: 'BNB Smart Chain',
    chainId: 56,
    rpcUrl: process.env.BSC_RPC_URL || 'https://bsc-dataseed.binance.org',
    wsUrl: process.env.BSC_WS_URL,
    explorer: 'https://bscscan.com',
    nativeCurrency: {
      name: 'BNB',
      symbol: 'BNB',
      decimals: 18
    },
    contracts: {
      // Flash Liquidation (to be deployed)
      flashLiquidator: process.env.BSC_FLASH_LIQUIDATOR || null,
      venusComptroller: '0xfD36E2c2a6789Db23113685031d7F16329158384',
      
      // DEXs
      pancakeV3Factory: '0x0BFbCF9fa4f9C56B0F40a671Ad40E0805A091865',
      pancakeV3Router: '0x1b81D678ffb9C0263b24A97847620C99d213eB14',
      pancakeV2Router: '0x10ED43C718714eb63d5aA57B78B54704E256024E',
      thenaRouter: '0xd4ae6eCA985340Dd434D38F470aCCce4DC78D109',
      
      // Tokens
      wbnb: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
      usdc: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d',
      usdt: '0x55d398326f99059fF775485246999027B3197955',
      eth: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8',
      btcb: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c'
    },
    gasSettings: {
      maxFeePerGas: ethers.utils.parseUnits('5', 'gwei'),
      maxPriorityFeePerGas: ethers.utils.parseUnits('1', 'gwei'),
      gasLimit: 800000
    },
    profitThresholds: {
      minLiquidation: 10,
      minArbitrage: 5,
      minYieldAPY: 15
    }
  },

  ethereum: {
    name: 'Ethereum Mainnet',
    chainId: 1,
    rpcUrl: process.env.ETHEREUM_RPC_URL || 'https://eth.llamarpc.com',
    wsUrl: process.env.ETHEREUM_WS_URL,
    explorer: 'https://etherscan.io',
    nativeCurrency: {
      name: 'Ether',
      symbol: 'ETH',
      decimals: 18
    },
    contracts: {
      // Flash Liquidation (to be deployed)
      flashLiquidator: process.env.ETHEREUM_FLASH_LIQUIDATOR || null,
      aaveV3Pool: '0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2',
      aaveV3Oracle: '0x54586bE62E3c3580375aE3723C145253060Ca0C2',
      
      // DEXs
      uniswapV3Factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984',
      uniswapV3Router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
      uniswapV3Quoter: '0xb27308f9F90D607463bb33eA1BeBb41C27CE5AB6',
      sushiswapRouter: '0xd9e1cE17f2641f24aE83637ab66a2cca9C378B9F',
      curveRegistry: '0x90E00ACe148ca3b23Ac1bC8C240C2a7Dd9c2d7f5',
      
      // Tokens
      weth: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
      usdc: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      usdt: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
      dai: '0x6B175474E89094C44Da98b954EedeAC495271d0F',
      wbtc: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599'
    },
    gasSettings: {
      maxFeePerGas: ethers.utils.parseUnits('50', 'gwei'),
      maxPriorityFeePerGas: ethers.utils.parseUnits('2', 'gwei'),
      gasLimit: 1000000
    },
    profitThresholds: {
      minLiquidation: 500, // High gas costs!
      minArbitrage: 250,
      minYieldAPY: 50
    }
  }
};

/**
 * Get network config by name or chain ID
 */
function getNetwork(networkOrChainId) {
  if (typeof networkOrChainId === 'string') {
    return module.exports[networkOrChainId.toLowerCase()];
  }
  
  return Object.values(module.exports).find(
    network => network.chainId === networkOrChainId
  );
}

/**
 * Get all active networks
 */
function getActiveNetworks() {
  return Object.entries(module.exports)
    .filter(([key, value]) => typeof value === 'object' && value.chainId)
    .map(([key, value]) => ({ key, ...value }));
}

module.exports.getNetwork = getNetwork;
module.exports.getActiveNetworks = getActiveNetworks;
