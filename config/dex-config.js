const TOKENS = {
  WMATIC: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
  WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
  USDC: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
  USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
  DAI: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063',
  WBTC: '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6'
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
  }
};

const TRADING_PAIRS = [
  { name: 'WMATIC/USDC', tokenIn: TOKENS.WMATIC, tokenOut: TOKENS.USDC },
  { name: 'WETH/USDC', tokenIn: TOKENS.WETH, tokenOut: TOKENS.USDC },
  { name: 'WMATIC/USDT', tokenIn: TOKENS.WMATIC, tokenOut: TOKENS.USDT }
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

module.exports = { POLYGON_DEXS, TOKENS, TRADING_PAIRS, ABIS };
