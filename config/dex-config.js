const TOKENS = {
  WMATIC: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
  WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
  USDC: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174', // Native USDC (6 decimals)
  'USDC.e': '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', // Bridged USDC
  USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
  DAI: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063',
  WBTC: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6',
  LINK: '0x53E0bca35eC356BD5ddDFebbD1Fc0fD03FaBad39',
  AAVE: '0xD6DF932A45C0f255f85145f286eA0b292B21C90B',
  UNI: '0xb33EaAd8d922B1083446DC23f610c2567fB5180f'
};

const POLYGON_DEXS = {
  uniswapV3: {
    name: 'Uniswap V3',
    type: 'v3',
    router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
    quoter: '0x61fFE014bA17989E743c5F6cB21bF9697530B21e',
    factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984',
    feeTiers: [500, 3000, 10000],
    enabled: true
  },
  quickswapV3: {
    name: 'QuickSwap V3',
    type: 'v3',
    router: '0xf5b509bB0909a69B1c207E495f687a596C168E12',
    quoter: '0xa15F0D7377B2A0C0c10db057f641beD21028FC89',
    feeTiers: [100, 500, 3000],
    enabled: true
  },
  sushiswap: {
    name: 'SushiSwap',
    type: 'v2',
    router: '0x1b02dA8Cb0d097eB8D57A175b88c7D8b47997506',
    enabled: true
  },
  quickswapV2: {
    name: 'QuickSwap V2',
    type: 'v2',
    router: '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff',
    enabled: true
  },
  balancer: {
    name: 'Balancer',
    type: 'v2',
    router: '0xBA12222222228d8Ba445958a75a0704d566BF2C8', // Balancer Vault
    enabled: true
  },
  curve: {
    name: 'Curve',
    type: 'v2',
    router: '0x445FE580eF8d70FF569aB36e80c647af338db351', // Curve aTriCrypto pool
    enabled: true
  },
  dodo: {
    name: 'DODO',
    type: 'v2',
    router: '0xa222e6a71D1A1Dd5F279805fbe38d5329C1d0e70',
    enabled: true
  }
};

// Uniswap V3 Pool addresses for flash loans
const UNISWAP_V3_POOLS = {
  'WMATIC/USDC': '0xA374094527e1673A86dE625aa59517c5dE346d32', // 0.05% fee
  'WETH/USDC': '0x45dDa9cb7c25131DF268515131f647d726f50608', // 0.05% fee
  'WMATIC/USDT': '0x9B08288C3Be4F62bbf8d1C20Ac9C5e6f9467d8B7', // 0.3% fee
  'WMATIC/WETH': '0x167384319B41F7094e62f7506409Eb38079AbfF8', // 0.3% fee
  'WMATIC/DAI': '0x6FF62bfb8c12109E8000935A6De54daD83a4f39f', // 0.3% fee
  'WETH/USDT': '0x9CEff2F5138fC59eB925d270b8A7A9C02a1810f2', // 0.3% fee
  'WBTC/WETH': '0x50eaEDB835021E4A108B7290636d62E9765cc6d7', // 0.3% fee
  'WBTC/USDC': '0x847b64f9d3A95e977D157866447a5C0A5dFa0Ee5', // 0.3% fee
  'USDC/USDT': '0xDaC8A8E6DBf8c690ec6815e0fF03491B2770255D', // 0.01% fee
  'USDC/DAI': '0x5645dCB64c059aa11212707fbf4E7F984440a8Cf', // 0.01% fee
  'LINK/WETH': '0x3e31AB7f37c048FC6574189135D108df80F0ea26', // 0.3% fee
  'AAVE/WETH': '0x2813D43463C374a680f235c428FB1D7f08dE0B69' // 0.3% fee
};

const TRADING_PAIRS = [
  // High volume stablecoin pairs
  { 
    name: 'WMATIC/USDC', 
    tokenIn: TOKENS.WMATIC, 
    tokenOut: TOKENS.USDC,
    pool: UNISWAP_V3_POOLS['WMATIC/USDC'],
    fee: 500 // 0.05%
  },
  { 
    name: 'WETH/USDC', 
    tokenIn: TOKENS.WETH, 
    tokenOut: TOKENS.USDC,
    pool: UNISWAP_V3_POOLS['WETH/USDC'],
    fee: 500 // 0.05%
  },
  { 
    name: 'WMATIC/USDT', 
    tokenIn: TOKENS.WMATIC, 
    tokenOut: TOKENS.USDT,
    pool: UNISWAP_V3_POOLS['WMATIC/USDT'],
    fee: 3000 // 0.3%
  },
  { 
    name: 'WMATIC/DAI', 
    tokenIn: TOKENS.WMATIC, 
    tokenOut: TOKENS.DAI,
    pool: UNISWAP_V3_POOLS['WMATIC/DAI'],
    fee: 3000 // 0.3%
  },
  // Major token pairs
  { 
    name: 'WMATIC/WETH', 
    tokenIn: TOKENS.WMATIC, 
    tokenOut: TOKENS.WETH,
    pool: UNISWAP_V3_POOLS['WMATIC/WETH'],
    fee: 3000 // 0.3%
  },
  { 
    name: 'WETH/USDT', 
    tokenIn: TOKENS.WETH, 
    tokenOut: TOKENS.USDT,
    pool: UNISWAP_V3_POOLS['WETH/USDT'],
    fee: 3000 // 0.3%
  },
  { 
    name: 'WBTC/WETH', 
    tokenIn: TOKENS.WBTC, 
    tokenOut: TOKENS.WETH,
    pool: UNISWAP_V3_POOLS['WBTC/WETH'],
    fee: 3000 // 0.3%
  },
  { 
    name: 'WBTC/USDC', 
    tokenIn: TOKENS.WBTC, 
    tokenOut: TOKENS.USDC,
    pool: UNISWAP_V3_POOLS['WBTC/USDC'],
    fee: 3000 // 0.3%
  },
  // Stablecoin pairs (low volatility but high volume)
  { 
    name: 'USDC/USDT', 
    tokenIn: TOKENS.USDC, 
    tokenOut: TOKENS.USDT,
    pool: UNISWAP_V3_POOLS['USDC/USDT'],
    fee: 100 // 0.01%
  },
  { 
    name: 'USDC/DAI', 
    tokenIn: TOKENS.USDC, 
    tokenOut: TOKENS.DAI,
    pool: UNISWAP_V3_POOLS['USDC/DAI'],
    fee: 100 // 0.01%
  },
  // Reverse pairs for USDC trading
  { 
    name: 'USDC/WMATIC', 
    tokenIn: TOKENS.USDC, 
    tokenOut: TOKENS.WMATIC,
    pool: UNISWAP_V3_POOLS['WMATIC/USDC'],
    fee: 500 // 0.05%
  },
  { 
    name: 'USDC/WETH', 
    tokenIn: TOKENS.USDC, 
    tokenOut: TOKENS.WETH,
    pool: UNISWAP_V3_POOLS['WETH/USDC'],
    fee: 500 // 0.05%
  },
  // DeFi tokens
  { 
    name: 'LINK/WETH', 
    tokenIn: TOKENS.LINK, 
    tokenOut: TOKENS.WETH,
    pool: UNISWAP_V3_POOLS['LINK/WETH'],
    fee: 3000 // 0.3%
  },
  { 
    name: 'AAVE/WETH', 
    tokenIn: TOKENS.AAVE, 
    tokenOut: TOKENS.WETH,
    pool: UNISWAP_V3_POOLS['AAVE/WETH'],
    fee: 3000 // 0.3%
  }
];

const ABIS = {
  V3_ROUTER: [
    'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)'
  ],
  V3_QUOTER: [
    'function quoteExactInputSingle((address tokenIn, address tokenOut, uint256 amountIn, uint24 fee, uint160 sqrtPriceLimitX96)) external returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)'
  ],
  V2_ROUTER: [
    'function swapExactETHForTokens(uint amountOutMin, address[] calldata path, address to, uint deadline) external payable returns (uint[] memory amounts)',
    'function swapExactTokensForETH(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)',
    'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)',
    'function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)'
  ],
  ERC20: [
    'function balanceOf(address) view returns (uint256)',
    'function approve(address,uint256) returns (bool)',
    'function allowance(address,address) view returns (uint256)'
  ]
};

module.exports = { POLYGON_DEXS, TOKENS, TRADING_PAIRS, UNISWAP_V3_POOLS, ABIS };
