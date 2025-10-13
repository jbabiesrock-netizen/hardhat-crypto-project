const ethers = require('ethers');
const { EventEmitter } = require('events');
require('dotenv').config();

function parseGwei(str) {
  return ethers.parseUnits(str, 'gwei');
}

class PolygonMEVBot extends EventEmitter {
  constructor(config = {}) {
    super();

    // Use WebSocketProvider for pending tx monitoring
    const wsUrl = config.wsUrl || process.env.WSS_PROVIDER_URL || process.env.POLYGON_WS_URL;
    const rpcUrl = config.rpcUrl || process.env.POLYGON_RPC_URL;
    
    if (wsUrl && wsUrl.startsWith('wss://')) {
      try {
        this.provider = new ethers.WebSocketProvider(wsUrl);
        this.wsProvider = this.provider; // Keep reference
        this.emit('log', '✅ WebSocket provider connected for MEV monitoring');
        
        // Handle WebSocket errors
        this.provider.websocket.on('error', (error) => {
          this.emit('log', `⚠️ WebSocket error: ${error.message}`);
        });
        
        this.provider.websocket.on('close', () => {
          this.emit('log', '⚠️ WebSocket connection closed');
        });
      } catch (error) {
        this.provider = new ethers.JsonRpcProvider(rpcUrl);
        this.emit('log', `⚠️ WebSocket failed, using HTTP: ${error.message}`);
      }
    } else {
      this.provider = new ethers.JsonRpcProvider(rpcUrl);
      this.emit('log', '⚠️ Using HTTP provider - pending tx monitoring disabled');
    }

    this.wallet = config.privateKey
      ? new ethers.Wallet(config.privateKey, this.provider)
      : null;

    this.gasBribeMultiplier = config.gasBribeMultiplier || 3;
    this.minProfitThreshold = config.minProfitThreshold || 0.01;
    this.maxGasPrice = parseGwei('500'); // 500 gwei cap

    this.isRunning = false;
    this.stats = {
      opportunities: 0,
      successful: 0,
      failed: 0,
      profit: 0,
      gasSpent: 0,
    };

    this.emit('log', 'Polygon MEV Bot initialized');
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

  async monitorPendingTransactions() {
    if (!(this.provider instanceof ethers.WebSocketProvider)) {
      this.emit('log', '⚠️ WebSocket not available, cannot monitor pending txs');
      return;
    }
    this.emit('log', '👂 Monitoring pending transactions...');
    const routerAddress = '0xE592427A0AEce92De3Edee1F18E0157C05861564';
    const routerAbi = [
      'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)',
    ];
    const router = new ethers.Contract(routerAddress, routerAbi, this.provider);
    this.provider.on('pending', async (txHash) => {
      if (!this.isRunning) return;
      try {
        const tx = await this.provider.getTransaction(txHash);
        if (!tx || tx.to?.toLowerCase() !== routerAddress.toLowerCase()) return;
        try {
          const decoded = router.interface.parseTransaction({
            data: tx.data,
            value: tx.value,
          });
          if (decoded.name === 'exactInputSingle') {
            const amountIn = decoded.args[0].amountIn;
            if (amountIn.gt(ethers.parseEther('0.1'))) {
              this.stats.opportunities++;
              this.emit(
                'log',
                `🎯 Large swap detected: ${ethers.formatEther(amountIn)} tokens`
              );
              const params = decoded.args[0];
              await this.executeSandwich(
                txHash,
                routerAddress,
                params.tokenIn,
                params.tokenOut,
                amountIn
              );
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
      const balance = await this.provider.getBalance(this.wallet.address);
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
          ? (
              (this.stats.successful / this.stats.opportunities) *
              100
            ).toFixed(2) + '%'
          : '0%',
      netProfit: (this.stats.profit - this.stats.gasSpent).toFixed(6) + ' MATIC',
    };
  }
}

module.exports = { MEVBot: PolygonMEVBot };
