// config/dex-config.js
// Polygon DEX Configuration for Arbitrage

const POLYGON_DEXS = {
  UNISWAP_V3: {
    name: 'Uniswap V3',
    type: 'v3',
    factory: '0x1F98431c8aD98523631AE4a59f267346ea31F984',
    router: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
    quoter: '0x61fFE014bA17989E743c5F6cB21bF9697530B21e',
    feeTiers: [100, 500, 3000, 10000],
    enabled: true
  },
  
  QUICKSWAP_V3: {
    name: 'QuickSwap V3',
    type: 'v3',
    factory: '0x411b0fAcC3489691f28ad58c47006AF5E3Ab3A28',
    router: '0xf5b509bB0909a69B1c207E495f687a596C168E12',
    quoter: '0xa15F0D7377B2A0C0c10db057f641beD21028FC89',
    feeTiers: [100, 500, 3000, 10000],
    enabled: false // Disabled - needs testing
  },
  
  QUICKSWAP_V2: {
    name: 'QuickSwap V2',
    type: 'v2',
    factory: '0x5757371414417b8C6CAad45bAeF941aBc7d3Ab32',
    router: '0xa5E0829CaCEd8fFDD4De3c53AFeD7D9f4b9f8a0a',
    enabled: false // Disabled - needs testing
  },
  
  SUSHISWAP: {
    name: 'SushiSwap',
    type: 'v2',
    factory: '0xc35DADB65012eC5796536bD9864eD8773aBc74C4',
    router: '0x1b02dA8Cb0d097eB8D57A175b88c7D8b47997506',
    enabled: false // Disabled - causing reverts
  },
  
  BALANCER_V2: {
    name: 'Balancer V2',
    type: 'balancer',
    vault: '0xBA12222222228d8Ba445958a75a0704d566BF2C8',
    enabled: true
  },
  
  CURVE: {
    name: 'Curve',
    type: 'curve',
    // Curve uses individual pool addresses
    pools: {
      'aave': '0x445FE580eF8d70FF569aB36e80c647af338db351', // aave pool
      'atricrypto3': '0x92215849c439E1f8612b6646060B4E3E5ef822cC', // tricrypto
    },
    enabled: true
  }
};

// Common token addresses on Polygon
const TOKENS = {
  WMATIC: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
  USDC: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', // Native USDC (updated from USDC.e)
  USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
  WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
  DAI: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063',
  WBTC: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6',
};

// Trading pairs to monitor (focus on most liquid pairs)
const TRADING_PAIRS = [
  { tokenIn: TOKENS.WMATIC, tokenOut: TOKENS.USDC, name: 'WMATIC/USDC' },
  { tokenIn: TOKENS.WMATIC, tokenOut: TOKENS.USDT, name: 'WMATIC/USDT' },
  // Disabled pairs with liquidity issues:
  // { tokenIn: TOKENS.WMATIC, tokenOut: TOKENS.WETH, name: 'WMATIC/WETH' },
  // { tokenIn: TOKENS.USDC, tokenOut: TOKENS.USDT, name: 'USDC/USDT' },
  // { tokenIn: TOKENS.WETH, tokenOut: TOKENS.USDC, name: 'WETH/USDC' },
  // { tokenIn: TOKENS.WETH, tokenOut: TOKENS.USDT, name: 'WETH/USDT' },
];

// ABIs for different DEX types
const ABIS = {
  V3_QUOTER: [
    'function quoteExactInputSingle((address tokenIn, address tokenOut, uint256 amountIn, uint24 fee, uint160 sqrtPriceLimitX96)) external returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)'
  ],
  
  V3_ROUTER: [
    'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)'
  ],
  
  V2_ROUTER: [
    'function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)',
    'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)',
    'function swapExactETHForTokens(uint amountOutMin, address[] calldata path, address to, uint deadline) external payable returns (uint[] memory amounts)',
    'function swapExactTokensForETH(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)'
  ],
  
  ERC20: [
    'function approve(address spender, uint256 amount) external returns (bool)',
    'function allowance(address owner, address spender) external view returns (uint256)',
    'function balanceOf(address account) external view returns (uint256)',
    'function decimals() external view returns (uint8)'
  ]
};

module.exports = {
  POLYGON_DEXS,
  TOKENS,
  TRADING_PAIRS,
  ABIS
};
