const ethers = require('ethers');
const { EventEmitter } = require('events');
const {
  executeFlashSwapArbitrage,
  calculateFlashSwapFee,
  isFlashSwapProfitable
} = require('./utils/uniswap-flash-helper');
require('dotenv').config();

function parseGwei(str) {
  return ethers.parseUnits(str, 'gwei');
}

class PolygonMEVBot extends EventEmitter {
  constructor(config = {}) {
    super();

    // Use QuickNode for MEV bot (dedicated RPC for better performance)
    this.provider = new ethers.JsonRpcProvider(
      config.rpcUrl || process.env.QUICKNODE_RPC_URL || process.env.POLYGON_RPC_URL
    );
    
    // WebSocket disabled to avoid rate limit errors (429)
    // MEV bot will use HTTP polling instead
    this.alchemyWs = null;
    this.emit('log', '⚠️ WebSocket disabled (using HTTP polling to avoid rate limits)');

    this.wallet = config.privateKey
      ? new ethers.Wallet(config.privateKey, this.provider)
      : null;

    this.gasBribeMultiplier = config.gasBribeMultiplier || 3;
    this.minProfitThreshold = config.minProfitThreshold || 0.01;
    this.maxGasPrice = parseGwei('500'); // 500 gwei cap
    
    // Flash swap configuration
    this.useFlashSwaps = process.env.USE_FLASH_LOANS === 'true';
    this.flashSwapMinSize = ethers.parseEther(process.env.FLASH_LOAN_MIN_SIZE || '1');
    
    // Balance caching to reduce RPC calls
    this.cachedBalance = null;
    this.balanceCacheTime = 0;
    this.balanceCacheDuration = 10000; // Cache for 10 seconds

    this.isRunning = false;
    this.stats = {
      opportunities: 0,
      successful: 0,
      failed: 0,
      profit: 0,
      gasSpent: 0,
    };

    this.emit('log', 'Polygon MEV Bot initialized with Alchemy mempool + flash swaps');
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
      if (this.cachedBalance) {
        this.emit('log', '⚠️ RPC error, using cached balance');
        return this.cachedBalance;
      }
      throw error;
    }
  }

  async executeWithHighPriority(txParams) {
    try {
      const feeData = await this.provider.getFeeData();
      const maxPriority = feeData.maxPriorityFeePerGas.mul(this.gasBribeMultiplier);
      const maxFee = feeData.maxFeePerGas.mul(this.gasBribeMultiplier);

      if (maxFee.gt(this.maxGasPrice)) {
        throw new Error(
          `Gas too expensive: ${ethers.formatUnits(maxFee, 'gwei')} gwei`
        );
      }

      const tx = await this.wallet.sendTransaction({
        ...txParams,
        maxPriorityFeePerGas: maxPriority,
        maxFeePerGas: maxFee,
        gasLimit: txParams.gasLimit || 500000,
      });
      this.emit(
        'log',
        `📤 High priority tx sent: ${tx.hash} (${ethers.formatUnits(maxFee, 'gwei')} gwei)`
      );
      const receipt = await tx.wait();

      const gasCost = receipt.gasUsed.mul(receipt.effectiveGasPrice || tx.gasPrice);
      this.stats.gasSpent += parseFloat(ethers.formatEther(gasCost));

      return receipt;
    } catch (error) {
      this.emit('log', `❌ High priority tx failed: ${error.message}`);
      throw error;
    }
  }

  async executeBundleWithNonce(transactions) {
    try {
      let nonce = await this.wallet.getTransactionCount();
      const feeData = await this.provider.getFeeData();
      const signedTxs = [];

      const maxPriority = feeData.maxPriorityFeePerGas.mul(this.gasBribeMultiplier);
      const maxFee = feeData.maxFeePerGas.mul(this.gasBribeMultiplier);

      for (let i = 0; i < transactions.length; i++) {
        const tx = {
          ...transactions[i],
          nonce: nonce + i,
          maxPriorityFeePerGas: maxPriority,
          maxFeePerGas: maxFee,
          gasLimit: transactions[i].gasLimit || 500000,
          chainId: 137,
        };
        signedTxs.push(await this.wallet.signTransaction(tx));
      }

      const receipts = [];
      for (const signedTx of signedTxs) {
        const txResponse = await this.provider.sendTransaction(signedTx);
        this.emit('log', `📦 Bundle tx sent: ${txResponse.hash}`);
        receipts.push(txResponse);
      }

      const minedReceipts = await Promise.all(receipts.map(tx => tx.wait()));
      this.emit('log', `✅ Bundle executed: ${minedReceipts.length} transactions`);
      return minedReceipts;
    } catch (error) {
      this.emit('log', `❌ Bundle execution failed: ${error.message}`);
      throw error;
    }
  }

  async broadcastToMultipleRPCs(signedTx, rpcUrls) {
    const providers = rpcUrls.map(url => new ethers.JsonRpcProvider(url));
    const broadcasts = providers.map(async (provider) => {
      try {
        const tx = await provider.sendTransaction(signedTx);
        this.emit('log', `✅ Broadcasted to RPC: ${tx.hash}`);
        return tx;
      } catch (error) {
        this.emit('log', `⚠️ RPC broadcast failed: ${error.message}`);
        return null;
      }
    });

    const results = await Promise.allSettled(broadcasts);
    const successful = results.filter(r => r.status === 'fulfilled' && r.value !== null);

    if (successful.length === 0) {
      throw new Error('All RPC broadcasts failed');
    }

    this.emit('log', `📡 Broadcasted to ${successful.length}/${rpcUrls.length} RPCs`);
    return successful[0].value;
  }

  async executeSandwich(
    victimTxHash,
    poolAddress,
    tokenIn,
    tokenOut,
    victimAmountIn
  ) {
    try {
      this.emit('log', `🥪 Executing sandwich on ${victimTxHash}`);
      const routerAddress = '0xE592427A0AEce92De3Edee1F18E0157C05861564';
      const routerAbi = [
        'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)',
      ];
      const sandwichSize = victimAmountIn.div(10);
      const frontrunParams = {
        tokenIn,
        tokenOut,
        fee: 3000,
        recipient: this.wallet.address,
        deadline: Math.floor(Date.now() / 1000) + 300,
        amountIn: sandwichSize,
        amountOutMinimum: 0,
        sqrtPriceLimitX96: 0,
      };
      const router = new ethers.Contract(
        routerAddress,
        routerAbi,
        this.wallet
      );
      const frontrunData = router.interface.encodeFunctionData(
        'exactInputSingle',
        [frontrunParams]
      );
      const frontrunReceipt = await this.executeWithHighPriority({
        to: routerAddress,
        data: frontrunData,
        value:
          tokenIn.toLowerCase() ===
          '0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270'
            ? sandwichSize
            : 0,
      });
      this.emit('log', `🔼 Front-run successful: ${frontrunReceipt.hash}`);
      this.emit('log', `⏳ Waiting for victim tx: ${victimTxHash}`);
      await this.provider.waitForTransaction(victimTxHash, 1, 30000);
      const tokenOutContract = new ethers.Contract(
        tokenOut,
        ['function balanceOf(address) view returns (uint256)'],
        this.provider
      );
      const balance = await tokenOutContract.balanceOf(this.wallet.address);
      const backrunParams = {
        tokenIn: tokenOut,
        tokenOut: tokenIn,
        fee: 3000,
        recipient: this.wallet.address,
        deadline: Math.floor(Date.now() / 1000) + 300,
        amountIn: balance,
        amountOutMinimum: 0,
        sqrtPriceLimitX96: 0,
      };
      const backrunData = router.interface.encodeFunctionData(
        'exactInputSingle',
        [backrunParams]
      );
      const backrunReceipt = await this.executeWithHighPriority({
        to: routerAddress,
        data: backrunData,
        value: 0,
      });
      this.emit('log', `🔽 Back-run successful: ${backrunReceipt.hash}`);
      const totalGas =
        frontrunReceipt.gasUsed.add(backrunReceipt.gasUsed);
      const gasCost = parseFloat(
        ethers.formatEther(totalGas.mul(frontrunReceipt.effectiveGasPrice))
      );
      const profit = await this.calculateSandwichProfit(
        sandwichSize,
        balance,
        gasCost
      );
      if (profit > 0) {
        this.stats.successful++;
        this.stats.profit += profit;
        this.emit(
          'log',
          `✅ Sandwich profitable: ${profit.toFixed(6)} MATIC profit`
        );
      } else {
        this.stats.failed++;
        this.emit(
          'log',
          `⚠️ Sandwich unprofitable: ${Math.abs(profit).toFixed(6)} MATIC loss`
        );
      }
      return { profit, frontrunReceipt, backrunReceipt };
    } catch (error) {
      this.stats.failed++;
      this.emit('log', `❌ Sandwich failed: ${error.message}`);
      throw error;
    }
  }

  async calculateSandwichProfit(amountIn, amountOut, gasCost) {
    const estimatedProfit = parseFloat(ethers.formatEther(amountOut.sub(amountIn)));
    return estimatedProfit - gasCost;
  }
  
  async executeMEVWithFlashSwap(swapParams, amountIn, victimTxHash) {
    try {
      this.emit('log', `⚡ Executing MEV with flash swap for ${ethers.formatEther(amountIn)} tokens`);
      
      // Calculate flash swap fee
      const flashFee = calculateFlashSwapFee(amountIn, swapParams.fee || 3000);
      this.emit('log', `💸 Flash swap fee: ${ethers.formatEther(flashFee)} tokens`);
      
      // Check profitability
      const isProfitable = await isFlashSwapProfitable(
        this.provider,
        swapParams.tokenIn,
        swapParams.tokenOut,
        amountIn,
        '0xE592427A0AEce92De3Edee1F18E0157C05861564', // Uniswap router
        '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        swapParams.fee || 3000,
        swapParams.fee || 3000
      );

      if (!isProfitable) {
        this.emit('log', '⚠️ MEV not profitable after flash swap fee, skipping');
        return;
      }
      
      // Execute flash swap MEV
      const result = await executeFlashSwapArbitrage(
        this.wallet,
        swapParams.tokenIn,
        swapParams.tokenOut,
        amountIn,
        '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        '0xE592427A0AEce92De3Edee1F18E0157C05861564',
        swapParams.fee || 3000,
        swapParams.fee || 3000
      );
      
      if (!result.success) {
        this.emit('log', `❌ MEV flash swap failed: ${result.error}`);
        this.stats.failed++;
        return;
      }
      
      const profit = parseFloat(ethers.formatEther(result.profit || 0n));
      const gasCost = parseFloat(ethers.formatEther(result.gasUsed || 0n));
      
      this.stats.successful++;
      this.stats.profit += profit;
      this.stats.gasSpent += gasCost;
      
      this.emit('log', `✅ MEV flash swap successful: ${result.txHash}`);
      this.emit('log', `💰 Profit: ${profit.toFixed(6)} tokens, Gas: ${gasCost.toFixed(6)} MATIC`);
      
      return { profit, txHash: result.txHash };
    } catch (error) {
      this.stats.failed++;
      this.emit('log', `❌ MEV flash swap failed: ${error.message}`);
    }
  }

  async monitorPendingTransactions() {
    // Use Alchemy WebSocket if available, otherwise fall back to regular provider
    const wsProvider = this.alchemyWs || this.provider;
    
    if (!this.alchemyWs && !this.provider._websocket) {
      this.emit('log', '⚠️ MEV Bot disabled: WebSocket required for mempool monitoring');
      this.emit('log', '💡 MEV requires real-time pending tx access (not available with HTTP)');
      this.emit('log', '✅ Other bots (Arbitrage, Flash Loan, etc.) still active');
      return;
    }
    
    if (this.alchemyWs) {
      this.emit('log', '✅ Using Alchemy WebSocket for MEV mempool monitoring');
    } else {
      this.emit('log', '⚠️ Using Infura WebSocket (may have delays)');
    }
    this.emit('log', '👂 Monitoring pending transactions for MEV opportunities...');
    const routerAddress = '0xE592427A0AEce92De3Edee1F18E0157C05861564';
    const routerAbi = [
      'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)',
    ];
    const router = new ethers.Contract(routerAddress, routerAbi, wsProvider);
    
    let processedTxs = new Set();
    
    wsProvider.on('pending', async (txHash) => {
      if (!this.isRunning) return;
      if (processedTxs.has(txHash)) return;
      
      processedTxs.add(txHash);
      
      // Clean cache every 1000 txs
      if (processedTxs.size > 1000) {
        processedTxs.clear();
      }
      
      try {
        const tx = await wsProvider.getTransaction(txHash);
        if (!tx || tx.to?.toLowerCase() !== routerAddress.toLowerCase()) return;
        try {
          const decoded = router.interface.parseTransaction({
            data: tx.data,
            value: tx.value,
          });
          if (decoded.name === 'exactInputSingle') {
            const amountIn = decoded.args[0].amountIn;
            if (amountIn > ethers.parseEther('0.1')) {
              this.stats.opportunities++;
              this.emit(
                'log',
                `🎯 Large swap detected: ${ethers.formatEther(amountIn)} tokens`
              );
              const params = decoded.args[0];
              
              // Use flash swaps for MEV if enabled
              if (this.useFlashSwaps && amountIn >= this.flashSwapMinSize) {
                this.emit('log', `⚡ Attempting MEV with flash swap...`);
                await this.executeMEVWithFlashSwap(params, amountIn, txHash);
              } else {
                await this.executeSandwich(
                  txHash,
                  routerAddress,
                  params.tokenIn,
                  params.tokenOut,
                  amountIn
                );
              }
            }
          }
        } catch (decodeError) {
          // Not a swap we care about
        }
      } catch (error) {
        // Transaction might be already mined or invalid
      }
    });
  }

  async start() {
    if (this.isRunning) {
      this.emit('log', '⚠️ MEV Bot already running');
      return;
    }
    this.isRunning = true;
    this.emit('log', '🚀 Starting Polygon MEV Bot...');
    try {
      if (!this.wallet) {
        throw new Error('Wallet not configured');
      }
      const balance = await this.getCachedBalance();
      this.emit(
        'log',
        `💰 Wallet balance: ${ethers.formatEther(balance)} MATIC`
      );
     if (balance < ethers.parseEther('0.1')) { // ⬅️ Use the native '<' operator
        this.emit(
          'log',
          '⚠️ Warning: Low balance, may not be able to execute MEV'
        );
      }
      await this.monitorPendingTransactions();
    } catch (error) {
      this.isRunning = false;
      this.emit('log', `❌ Failed to start: ${error.message}`);
      throw error;
    }
  }

  async stop() {
    this.isRunning = false;
    this.provider.removeAllListeners('pending');
    this.emit('log', '🛑 MEV Bot stopped');
    this.emit('log', `📊 Final stats: ${JSON.stringify(this.stats, null, 2)}`);
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      ...this.stats,
      successRate:
        this.stats.opportunities > 0
          ? parseFloat(((this.stats.successful / this.stats.opportunities) * 100).toFixed(2))
          : 0,
      netProfit: parseFloat((this.stats.profit - this.stats.gasSpent).toFixed(6)),
    };
  }
}

module.exports = { MEVBot: PolygonMEVBot };
