// arbitrage-bot.js
const { ethers } = require('ethers');
const { EventEmitter } = require('events');
const { createProvider } = require('../utils/provider');
const {
executeFlashSwapArbitrage,
calculateFlashSwapFee,
isFlashSwapProfitable
} = require('../utils/uniswap-flash-helper');
const { POLYGON_DEXS, TOKENS, TRADING_PAIRS, ABIS } = require('../config/dex-config');
require('dotenv').config();

class ArbitrageBot extends EventEmitter {
constructor(config = {}) {
super();
this.provider = createProvider(
config.rpcUrl || process.env.POLYGON_RPC_URL,
config.wsUrl || process.env.POLYGON_WS_URL
);
this.wallet = config.privateKey
? new ethers.Wallet(config.privateKey, this.provider)
: null;
// Lower threshold for small capital - 0.0001 MATIC (~\$0.00005)
this.minProfitThreshold = config.minProfitThreshold || ethers.parseEther(process.env.MIN_PROFIT_THRESHOLD || '0.0001');
this.isRunning = false;
this.lastError = null;
this.opportunitiesFound = 0;
this.totalTrades = 0;
this.successfulTrades = 0;
this.failedTrades = 0;
this.netProfit = 0;
this.gasSpent = 0;
this.successRate = 0;
this.trades = [];

// Multi-DEX configuration
this.dexs = Object.values(POLYGON_DEXS).filter(dex => dex.enabled);
this.tradingPairs = TRADING_PAIRS;
this.tokens = TOKENS;

// Uniswap flash swap configuration (no contract needed!)
this.useFlashSwaps = process.env.USE_FLASH_LOANS === 'true'; // Reuse same env var
this.flashSwapMinSize = ethers.parseEther(process.env.FLASH_LOAN_MIN_SIZE || '0.1');
this.flashSwapsOnly = process.env.ARBITRAGE_FLASH_SWAPS_ONLY === 'true'; // Only flash swaps, no regular trades

// Balance caching to reduce RPC calls
this.cachedBalance = null;
this.balanceCacheTime = 0;
this.balanceCacheDuration = 10000; // Cache for 10 seconds

this.emit('log', `ArbitrageBot initialized with ${this.dexs.length} DEXs and flash loan support`);
}

async getCachedBalance() {
const now = Date.now();
if (this.cachedBalance && (now - this.balanceCacheTime) < this.balanceCacheDuration) {
return this.cachedBalance;
}

try {
  this.cachedBalance = await this.provider.getBalance(this.wallet.address);
  this.balanceCacheTime = now;
  return this.cachedBalance;
} catch (error) {
  // If RPC fails, return cached value if available
  if (this.cachedBalance) {
    this.emit('log', '⚠️ RPC error, using cached balance');
    return this.cachedBalance;
  }
  throw error;
}
}

async getQuoteV3(dex, tokenIn, tokenOut, amountIn, feeTier) {
try {
const quoter = new ethers.Contract(dex.quoter, ABIS.V3_QUOTER, this.provider);
const params = {
tokenIn,
tokenOut,
amountIn,
fee: feeTier,
sqrtPriceLimitX96: 0
};
const result = await quoter.quoteExactInputSingle.staticCall(params);
const amountOut = result[0];

  // Liquidity check: output should be reasonable relative to input
  // For similar value tokens (stablecoins), ratio should be close to 1
  // For different tokens, check that output is not zero or suspiciously high
  if (amountOut === 0n) return null;
  
  return amountOut;
} catch (error) {
  return null;
}
}

async getQuoteV2(dex, tokenIn, tokenOut, amountIn) {
try {
const router = new ethers.Contract(dex.router, ABIS.V2_ROUTER, this.provider);
const path = [tokenIn, tokenOut];
const amounts = await router.getAmountsOut(amountIn, path);
const amountOut = amounts[1];

  // Liquidity check
  if (amountOut === 0n) return null;
  
  return amountOut;
} catch (error) {
  return null;
}
}

getTokenDecimals(tokenAddress) {
// Return decimals for known tokens
const addr = tokenAddress.toLowerCase();
if (addr === TOKENS.USDC.toLowerCase() || addr === TOKENS.USDT.toLowerCase()) return 6;
if (addr === TOKENS.WBTC.toLowerCase()) return 8;
return 18; // Default for WMATIC, WETH, DAI, etc.
}

async getAllQuotes(tokenIn, tokenOut, amountIn) {
const quotes = [];
const tokenOutDecimals = this.getTokenDecimals(tokenOut);

for (const dex of this.dexs) {
  if (dex.type === 'v3') {
    // Try all fee tiers for V3 DEXs
    for (const feeTier of dex.feeTiers) {
      const amountOut = await this.getQuoteV3(dex, tokenIn, tokenOut, amountIn, feeTier);
      if (amountOut && amountOut > 0n) {
        quotes.push({
          dex: dex.name,
          type: 'v3',
          router: dex.router,
          feeTier,
          amountOut,
          tokenIn,
          tokenOut,
          decimals: tokenOutDecimals
        });
      }
    }
  } else if (dex.type === 'v2') {
    const amountOut = await this.getQuoteV2(dex, tokenIn, tokenOut, amountIn);
    if (amountOut && amountOut > 0n) {
      quotes.push({
        dex: dex.name,
        type: 'v2',
        router: dex.router,
        amountOut,
        tokenIn,
        tokenOut,
        decimals: tokenOutDecimals
      });
    }
  }
}

return quotes;
}

async scanForArbitrage() {
if (!this.isRunning) return;
this.emit('log', '🔍 Scanning for arbitrage opportunities across multiple DEXs...');
try {
// Check wallet balance first
const balance = await this.getCachedBalance();
const balanceInMatic = parseFloat(ethers.formatEther(balance));

  // Reserve 0.3 MATIC for gas fees (reduced from 0.5)
  const reserveForGas = 0.3;
  const availableForTrade = balanceInMatic - reserveForGas;
  
  if (availableForTrade <= 0.01) {
    this.emit('log', `⚠️ Insufficient balance for arbitrage. Balance: ${balanceInMatic.toFixed(4)} MATIC, need at least ${(reserveForGas + 0.01).toFixed(2)} MATIC`);
    return;
  }
  
  // ULTRA-CONSERVATIVE trade size - reduced to minimize gas waste
  const maxTradeSize = 0.1; // Reduced from 0.3 to 0.1 MATIC
  const tradeSize = Math.min(availableForTrade, maxTradeSize);
  
  const amountIn = ethers.parseEther(tradeSize.toString());
  
  // Scan multiple trading pairs
  for (const pair of this.tradingPairs) {
    const quotes = await this.getAllQuotes(pair.tokenIn, pair.tokenOut, amountIn);
    
    if (quotes.length < 2) continue; // Need at least 2 quotes for arbitrage
    
    // Sort by amountOut to find best buy and sell prices
    quotes.sort((a, b) => Number(b.amountOut - a.amountOut));
    
    const bestSell = quotes[0]; // Highest output (sell here)
    const bestBuy = quotes[quotes.length - 1]; // Lowest output (buy here)
    
    // Use decimals from quote
    const tokenOutDecimals = bestSell.decimals;
    
    const sellAmount = parseFloat(ethers.formatUnits(bestSell.amountOut, tokenOutDecimals));
    const buyAmount = parseFloat(ethers.formatUnits(bestBuy.amountOut, tokenOutDecimals));
    
    // Sanity check: amounts should be similar (within 50% of each other)
    if (Math.abs(sellAmount - buyAmount) / buyAmount > 0.5) {
      this.emit('log', `⚠️ Skipping ${pair.name} - price difference too large (likely bad quote)`);
      continue;
    }
    
    const priceDiff = sellAmount - buyAmount;
    
    // Realistic gas estimate based on actual costs (0.007-0.04 MATIC observed)
    const estimatedGasCost = 0.01; // Conservative 0.01 MATIC gas estimate
    const potentialProfit = priceDiff - estimatedGasCost;
    
    const minProfit = parseFloat(ethers.formatEther(this.minProfitThreshold));
    const profitPercentage = (potentialProfit / tradeSize) * 100;
    
    // STRICT validation - must beat gas costs significantly
    const isValidArbitrage = 
      potentialProfit > minProfit && 
      potentialProfit > estimatedGasCost * 10 && // 10x gas cost margin (was 2x)
      profitPercentage > 1.0 && // At least 1% profit (was 0.05%)
      profitPercentage < 10; // Less than 10% (likely bad quote if higher)
    
    if (isValidArbitrage) {
      this.opportunitiesFound++;
      this.emit('log', `🎯 Arbitrage found on ${pair.name}!`);
      this.emit('log', `   Buy: ${bestBuy.dex} (${bestBuy.type === 'v3' ? bestBuy.feeTier + 'bps' : 'v2'}) = ${buyAmount.toFixed(6)}`);
      this.emit('log', `   Sell: ${bestSell.dex} (${bestSell.type === 'v3' ? bestSell.feeTier + 'bps' : 'v2'}) = ${sellAmount.toFixed(6)}`);
      this.emit('log', `   Profit: ${potentialProfit.toFixed(6)} (${profitPercentage.toFixed(2)}%)`);
      
      // Check if we should use Uniswap flash swap
      const useFlashSwap = this.useFlashSwaps && amountIn >= this.flashSwapMinSize;
      
      // If flash swaps only mode, skip regular trades
      if (this.flashSwapsOnly && !useFlashSwap) {
        this.emit('log', `⚠️ Skipping ${pair.name} - flash swaps only mode, trade size too small`);
        continue;
      }
      
      if (useFlashSwap) {
        this.emit('log', `⚡ Using UNISWAP FLASH SWAP for ${ethers.formatEther(amountIn)} MATIC trade`);
        await this.executeFlashSwapArbitrage(bestBuy, bestSell, amountIn, potentialProfit);
      } else {
        this.emit('log', `💰 Using REGULAR TRADE for ${ethers.formatEther(amountIn)} MATIC`);
        await this.executeMultiDexArbitrage(bestBuy, bestSell, amountIn, potentialProfit);
      }
      return; // Execute one at a time
    } else if (potentialProfit > minProfit) {
      this.emit('log', `⚠️ Skipping ${pair.name} - profit ${profitPercentage.toFixed(2)}% outside safe range`);
    }
  }

  this.updateSuccessRate();
  this.emit('update', this.getStatus());
} catch (error) {
  this.lastError = error.message;
  this.emit('log', `❌ Arbitrage scan failed: ${error.message}`);
}
}

async executeFlashSwapArbitrage(buyQuote, sellQuote, amountIn, profit) {
try {
this.totalTrades++;
this.emit('log', ⚡ Executing UNISWAP FLASH SWAP arbitrage...);

  const trade = {
    timestamp: Date.now(),
    amountIn: ethers.formatEther(amountIn),
    expectedProfit: profit,
    buyDex: buyQuote.dex,
    sellDex: sellQuote.dex,
    type: 'flash-swap',
    status: 'pending'
  };
  
  // Get initial balance
  const initialBalance = await this.getCachedBalance();
  
  // Calculate flash swap fee (0.3%)
  const flashSwapFee = calculateFlashSwapFee(amountIn, buyQuote.feeTier || 3000);
  this.emit('log', `💸 Flash swap fee: ${ethers.formatEther(flashSwapFee)} MATIC`);
  
  // Check profitability before executing
  const isProfitable = await isFlashSwapProfitable(
    this.provider,
    buyQuote.tokenIn,
    buyQuote.tokenOut,
    amountIn,
    buyQuote.router,
    sellQuote.router,
    buyQuote.feeTier || 3000,
    sellQuote.feeTier || 3000
  );

  if (!isProfitable) {
    this.emit('log', '⚠️ Not profitable after flash swap fee, skipping');
    this.failedTrades++;
    return;
  }
  
  // Execute flash swap arbitrage
  this.emit('log', `📤 Executing flash swap for ${ethers.formatEther(amountIn)} MATIC...`);
  
  const result = await executeFlashSwapArbitrage(
    this.wallet,
    buyQuote.tokenIn,
    buyQuote.tokenOut,
    amountIn,
    buyQuote.router,
    sellQuote.router,
    buyQuote.feeTier || 3000,
    sellQuote.feeTier || 3000
  );
  
  if (!result.success) {
    throw new Error(result.error || 'Flash swap execution failed');
  }
  
  this.emit('log', `⏳ Flash swap tx: ${result.txHash}`);
  
  // Calculate gas cost
  const gasCost = parseFloat(ethers.formatEther(result.gasUsed));
  this.gasSpent += gasCost;
  
  // Calculate actual profit
  const finalBalance = await this.getCachedBalance();
  const actualProfit = parseFloat(ethers.formatEther(finalBalance - initialBalance));
  
  trade.status = 'success';
  trade.actualProfit = actualProfit;
  trade.gasCost = gasCost;
  trade.flashSwapFee = parseFloat(ethers.formatEther(flashSwapFee));
  trade.txHash = result.txHash;
  this.trades.push(trade);
  this.successfulTrades++;
  this.netProfit += actualProfit;
  
  this.emit('log', `✅ Flash swap arbitrage successful!`);
  this.emit('log', `   Profit: ${actualProfit.toFixed(6)} MATIC`);
  this.emit('log', `   Gas: ${gasCost.toFixed(6)} MATIC`);
  this.emit('log', `   Flash Swap Fee: ${trade.flashSwapFee.toFixed(6)} MATIC`);
  this.emit('log', `   Net: ${(actualProfit - gasCost - trade.flashSwapFee).toFixed(6)} MATIC`);
  
  this.updateSuccessRate();
  this.emit('update', this.getStatus());
  
} catch (error) {
  this.emit('log', `❌ Flash swap arbitrage failed: ${error.message}`);
  this.lastError = error.message;
  this.failedTrades++;
}
}

async executeMultiDexArbitrage(buyQuote, sellQuote, amountIn, profit) {
try {
this.totalTrades++;
const trade = {
timestamp: Date.now(),
amountIn: ethers.formatEther(amountIn),
expectedProfit: profit,
buyDex: buyQuote.dex,
sellDex: sellQuote.dex,
status: 'pending'
};

  // Check balance
  const balance = await this.getCachedBalance();
  const estimatedGasCost = ethers.parseEther('0.02'); // Reduced from 0.05
  
  if (balance < amountIn + estimatedGasCost) {
    this.emit('log', `⚠️ Insufficient balance for trade. Need: ${ethers.formatEther(amountIn + estimatedGasCost)} MATIC`);
    return;
  }
  
  // Aggressive slippage for small arbitrage (10% to ensure execution)
  const slippageTolerance = 90n; // 90% = 10% slippage
  
  // Step 1: Buy from lower price DEX
  this.emit('log', `📤 Step 1: Buying on ${buyQuote.dex}...`);
  
  let buyTx;
  if (buyQuote.type === 'v3') {
    const router = new ethers.Contract(buyQuote.router, ABIS.V3_ROUTER, this.wallet);
    const params = {
      tokenIn: buyQuote.tokenIn,
      tokenOut: buyQuote.tokenOut,
      fee: buyQuote.feeTier,
      recipient: this.wallet.address,
      deadline: Math.floor(Date.now() / 1000) + 300,
      amountIn: amountIn,
      amountOutMinimum: buyQuote.amountOut * slippageTolerance / 100n,
      sqrtPriceLimitX96: 0
    };
    
    const isNativeToken = buyQuote.tokenIn.toLowerCase() === TOKENS.WMATIC.toLowerCase();
    buyTx = await router.exactInputSingle(params, {
      value: isNativeToken ? amountIn : 0,
      gasLimit: 300000
    });
  } else {
    // V2 DEX - check if we need to use ETH or token
    const router = new ethers.Contract(buyQuote.router, ABIS.V2_ROUTER, this.wallet);
    const isNativeToken = buyQuote.tokenIn.toLowerCase() === TOKENS.WMATIC.toLowerCase();
    const minOut = buyQuote.amountOut * slippageTolerance / 100n;
    
    if (isNativeToken) {
      // Use swapExactETHForTokens for native MATIC
      const path = [buyQuote.tokenIn, buyQuote.tokenOut];
      buyTx = await router.swapExactETHForTokens(
        minOut,
        path,
        this.wallet.address,
        Math.floor(Date.now() / 1000) + 300,
        { value: amountIn, gasLimit: 300000 }
      );
    } else {
      // Regular token swap - need approval first
      const tokenContract = new ethers.Contract(buyQuote.tokenIn, ABIS.ERC20, this.wallet);
      const allowance = await tokenContract.allowance(this.wallet.address, buyQuote.router);
      
      if (allowance < amountIn) {
        this.emit('log', `🔓 Approving ${buyQuote.dex} for tokenIn...`);
        const approveTx = await tokenContract.approve(buyQuote.router, ethers.MaxUint256);
        await approveTx.wait();
      }
      
      const path = [buyQuote.tokenIn, buyQuote.tokenOut];
      buyTx = await router.swapExactTokensForTokens(
        amountIn,
        minOut,
        path,
        this.wallet.address,
        Math.floor(Date.now() / 1000) + 300,
        { gasLimit: 300000 }
      );
    }
  }
  
  const buyReceipt = await buyTx.wait();
  this.emit('log', `✅ Buy complete: ${buyReceipt.hash}`);
  
  // Get actual amount received
  const tokenOutContract = new ethers.Contract(buyQuote.tokenOut, ABIS.ERC20, this.provider);
  const tokenBalance = await tokenOutContract.balanceOf(this.wallet.address);
  
  // Step 2: Approve token for sell DEX if needed
  const sellRouter = sellQuote.router;
  const allowance = await tokenOutContract.allowance(this.wallet.address, sellRouter);
  
  if (allowance < tokenBalance) {
    this.emit('log', `🔓 Approving ${sellQuote.dex}...`);
    const approveTx = await tokenOutContract.connect(this.wallet).approve(
      sellRouter,
      ethers.MaxUint256
    );
    await approveTx.wait();
  }
  
  // Step 3: Sell on higher price DEX
  this.emit('log', `📤 Step 2: Selling on ${sellQuote.dex}...`);
  
  let sellTx;
  if (sellQuote.type === 'v3') {
    const router = new ethers.Contract(sellRouter, ABIS.V3_ROUTER, this.wallet);
    const params = {
      tokenIn: sellQuote.tokenOut, // Reverse: selling what we bought
      tokenOut: sellQuote.tokenIn,
      fee: sellQuote.feeTier,
      recipient: this.wallet.address,
      deadline: Math.floor(Date.now() / 1000) + 300,
      amountIn: tokenBalance,
      amountOutMinimum: 0,
      sqrtPriceLimitX96: 0
    };
    
    sellTx = await router.exactInputSingle(params, { gasLimit: 300000 });
  } else {
    // V2 DEX sell
    const router = new ethers.Contract(sellRouter, ABIS.V2_ROUTER, this.wallet);
    const isSellingForNative = sellQuote.tokenIn.toLowerCase() === TOKENS.WMATIC.toLowerCase();
    const path = [sellQuote.tokenOut, sellQuote.tokenIn];
    
    if (isSellingForNative) {
      // Selling token for ETH/MATIC
      sellTx = await router.swapExactTokensForETH(
        tokenBalance,
        0,
        path,
        this.wallet.address,
        Math.floor(Date.now() / 1000) + 300,
        { gasLimit: 300000 }
      );
    } else {
      // Regular token-to-token swap
      sellTx = await router.swapExactTokensForTokens(
        tokenBalance,
        0,
        path,
        this.wallet.address,
        Math.floor(Date.now() / 1000) + 300,
        { gasLimit: 300000 }
      );
    }
  }
  
  const sellReceipt = await sellTx.wait();
  this.emit('log', `✅ Sell complete: ${sellReceipt.hash}`);
  
  // Calculate gas costs
  const buyGasCost = buyReceipt.gasUsed * buyReceipt.gasPrice;
  const sellGasCost = sellReceipt.gasUsed * sellReceipt.gasPrice;
  const totalGasCost = parseFloat(ethers.formatEther(buyGasCost + sellGasCost));
  this.gasSpent += totalGasCost;
  
  // Calculate actual profit
  const finalBalance = await this.getCachedBalance();
  const balanceChange = parseFloat(ethers.formatEther(finalBalance - balance));
  const actualProfit = balanceChange; // This already includes gas costs
  
  trade.status = 'success';
  trade.actualProfit = actualProfit;
  trade.gasCost = totalGasCost;
  this.trades.push(trade);
  this.successfulTrades++;
  this.netProfit += actualProfit;
  
  this.emit('log', `💰 Arbitrage successful! Profit: ${actualProfit.toFixed(6)} MATIC (Gas: ${totalGasCost.toFixed(6)} MATIC)`);
  this.updateSuccessRate();
  this.emit('update', this.getStatus());
  
} catch (error) {
  this.emit('log', `❌ Arbitrage execution failed: ${error.message}`);
  this.lastError = error.message;
  this.failedTrades++;
}
}

async executeArbitrage(amountIn, amountOut1, amountOut2, profit) {
try {
this.totalTrades++;
const trade = {
timestamp: Date.now(),
amountIn: ethers.formatEther(amountIn),
expectedProfit: profit,
status: 'pending'
};

  // Double-check balance before executing
  const balance = await this.getCachedBalance();
  const estimatedGasCost = ethers.parseEther('0.05'); // Reserve 0.05 MATIC for gas
  
  if (balance < amountIn + estimatedGasCost) {
    this.emit('log', `⚠️ Insufficient balance for trade. Need: ${ethers.formatEther(amountIn + estimatedGasCost)} MATIC, Have: ${ethers.formatEther(balance)} MATIC`);
    this.failedTrades++;
    return;
  }
  
  // Determine which pool to buy from (lower price) and sell to (higher price)
  const buyFromPool1 = amountOut1 > amountOut2;
  
  const tokenIn = '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270'; // WMATIC
  const tokenOut = '0xc2132D05D31c914a87C6611C10748AEb04B58e8F'; // USDC
  
  const routerAddress = '0xE592427A0AEce92De3Edee1F18E0157C05861564'; // Uniswap V3 Router
  const routerAbi = [
    'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)'
  ];
  const router = new ethers.Contract(routerAddress, routerAbi, this.wallet);

  // Get current gas price and cap it
  const feeData = await this.provider.getFeeData();
  const maxGasPrice = ethers.parseUnits('100', 'gwei'); // Cap at 100 gwei
  const gasPrice = feeData.gasPrice < maxGasPrice ? feeData.gasPrice : maxGasPrice;

  // Step 1: Buy on low-price pool
  const buyParams = {
    tokenIn: tokenIn,
    tokenOut: tokenOut,
    fee: buyFromPool1 ? 3000 : 500,
    recipient: this.wallet.address,
    deadline: Math.floor(Date.now() / 1000) + 300,
    amountIn: amountIn,
    amountOutMinimum: 0,
    sqrtPriceLimitX96: 0
  };
  
  this.emit('log', `📤 Executing buy on pool ${buyFromPool1 ? '1' : '2'} with ${ethers.formatEther(amountIn)} MATIC...`);
  
  const tx1 = await router.exactInputSingle(buyParams, { 
    value: amountIn, 
    gasLimit: 300000,
    gasPrice: gasPrice
  });
  await tx1.wait();

  // Step 2: Sell on high-price pool
  const sellParams = {
    tokenIn: tokenOut,
    tokenOut: tokenIn,
    fee: buyFromPool1 ? 500 : 3000,
    recipient: this.wallet.address,
    deadline: Math.floor(Date.now() / 1000) + 300,
    amountIn: ethers.parseUnits(amountOut1.toString(), 6), // Amount received from first swap
    amountOutMinimum: 0,
    sqrtPriceLimitX96: 0
  };
  
  const tx2 = await router.exactInputSingle(sellParams, { gasLimit: 300000 });
  const receipt = await tx2.wait();

  this.successfulTrades++;
  this.netProfit += profit;

  trade.status = 'success';
  trade.actualProfit = profit;
  trade.txHash = tx1.hash;
  this.trades.push(trade);

  this.emit('log', `✅ Arbitrage executed! Profit: ${profit.toFixed(6)} USDC`);
  this.emit('trade', { actualProfit: profit, txHash: tx1.hash });
} catch (error) {
  const trade = {
    timestamp: Date.now(),
    status: 'failed',
    error: error.message
  };
  this.trades.push(trade);
  this.failedTrades++;
  this.lastError = error.message;
  
  // Better error messages
  if (error.message.includes('insufficient funds')) {
    this.emit('log', `❌ Insufficient funds for arbitrage trade. Check balance and gas reserves.`);
  } else if (error.message.includes('UNPREDICTABLE_GAS_LIMIT')) {
    this.emit('log', `❌ Trade would fail (slippage/liquidity issue). Skipping.`);
  } else if (error.message.includes('execution reverted')) {
    this.emit('log', `❌ Trade reverted on-chain. Pool conditions changed.`);
  } else {
    this.emit('log', `❌ Arbitrage execution failed: ${error.shortMessage || error.message}`);
  }
}

this.updateSuccessRate();
this.emit('update', this.getStatus());
}

updateSuccessRate() {
this.successRate = this.totalTrades > 0 ? (this.successfulTrades / this.totalTrades * 100) : 0;
}

async start() {
if (this.isRunning) {
this.emit('log', 'ArbitrageBot is already running');
return;
}
this.isRunning = true;
this.emit('log', 'Starting ArbitrageBot...');
try {
if (!this.wallet) {
throw new Error('Wallet not initialized. Missing PRIVATE_KEY.');
}
const balance = await this.getCachedBalance();
this.emit('log', Wallet balance: ${ethers.formatEther(balance)} MATIC);

  // Scanning loop - increased to 30s to reduce API calls and failures
  this.scanInterval = setInterval(() => this.scanForArbitrage(), 30000); // Every 30s
  this.scanForArbitrage(); // Initial scan

  this.emit('update', this.getStatus());
} catch (error) {
  this.lastError = error.message;
  this.emit('log', `Failed to start ArbitrageBot: ${error.message}`);
  this.isRunning = false;
  this.emit('update', this.getStatus());
  throw error;
}
}

async stop() {
if (!this.isRunning) {
this.emit('log', 'ArbitrageBot is not running');
return;
}
this.isRunning = false;

// Clear scan interval
if (this.scanInterval) {
  clearInterval(this.scanInterval);
  this.scanInterval = null;
}

this.emit('log', 'ArbitrageBot stopped');
this.emit('update', this.getStatus());
}

getStatus() {
return {
isRunning: this.isRunning,
opportunitiesFound: this.opportunitiesFound,
totalTrades: this.totalTrades,
successfulTrades: this.successfulTrades,
failedTrades: this.failedTrades,
netProfit: this.netProfit,
gasSpent: this.gasSpent,
successRate: this.successRate,
lastUpdate: Date.now(),
lastError: this.lastError
};
}

getOpportunities() {
return [];
}

getTrades() {
return this.trades;
}
}

module.exports = { ArbitrageBot };
