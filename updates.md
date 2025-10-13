. Flash Loan Liquidation Bot
Contract: FlashLoanLiquidator.sol
Why: Flash loans require an on-chain contract to borrow, liquidate, and repay in a single transaction
Your Address: 0xae4F526BD130858fB5A5F96da0A89f69cC561A44
Status: ✅ Already deployed
2. Liquidation Bot (Basic)
Contract: LiquidationBot.sol
Why: Needs to execute liquidations with proper authorization
Your Address: 0xf2273935B9e4eDC6dA4cEf751fE53Cb4b84C7FCf
Status: ✅ Already deployed
3. Flash Arbitrage Bot
Contract: FlashArbitrage.sol
Why: Arbitrage across DEXes in a single atomic transaction
Your Address: 0xd3a76c5064D9BF9C6D3055c895d7c3221225A7d8
Status: ✅ Already deployed
4. Circle Paymaster
Contract: CirclePaymaster.sol
Why: Account abstraction for gasless transactions (ERC-4337)
Your Address: 0x7AEeeCF1DB2e45FD9fBdf27a1bb7A7e13E4DB533
Status: ✅ Already deployed
┌─────────────────────────────────────────────┐
│  Off-Chain Bot (Node.js)                    │
│  ├── Detects opportunity                    │
│  ├── Calculates profitability               │
│  └── Triggers flash loan contract           │
└──────────────┬──────────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────────┐
│  Flash Loan Contract (Solidity)             │
│  ├── Borrows from Aave                      │
│  ├── Executes liquidation/arbitrage         │
│  ├── Repays loan + fee                      │
│  └── Sends profit to bot owner              │
└─────────────────────────────────────────────┘
Liquidation Bot:
// In live-liquidation-bot.cjs
async executeLiquidation(target) {
  const useFlashLoan = target.debtToCover > ethers.parseEther('10'); // Use flash loan for large liquidations
  
  if (useFlashLoan) {
    // Call flash loan contract
    const flashLoanContract = new ethers.Contract(
      process.env.FLASH_LOAN_LIQUIDATOR_ADDRESS,
      FLASH_LOAN_ABI,
      this.wallet
    );
    
    const tx = await flashLoanContract.executeFlashLiquidation(
      target.user,
      target.collateralAsset,
      target.debtAsset,
      target.debtToCover
    );
    
    await tx.wait();
  } else {
    // Direct liquidation (your existing code)
    await this.directLiquidation(target);
  }
}
For Arbitrage Bot:
// In arbitrage-bot.js
async executeArbitrage(opportunity) {
  const useFlashLoan = opportunity.requiredCapital > ethers.parseEther('5');
  
  if (useFlashLoan) {
    const flashArbContract = new ethers.Contract(
      process.env.FLASH_ARBITRAGE_ADDRESS,
      FLASH_ARB_ABI,
      this.wallet
    );
    
    const tx = await flashArbContract.executeFlashArbitrage(
      opportunity.tokenIn,
      opportunity.tokenOut,
      opportunity.amount,
      opportunity.path
    );
    
    await tx.wait();
  } else {
    await this.directArbitrage(opportunity);
  }
}

Add Flash Loan Profitability Check
// Helper function for all bots
function isProfitableWithFlashLoan(grossProfit, loanAmount) {
  const AAVE_FLASH_LOAN_FEE = 0.0009; // 0.09%
  const flashLoanFee = loanAmount * AAVE_FLASH_LOAN_FEE;
  const estimatedGas = ethers.parseEther('0.05'); // ~50 MATIC for complex tx
  
  const netProfit = grossProfit - flashLoanFee - estimatedGas;
  const minProfitThreshold = ethers.parseEther('0.1'); // $0.10 minimum
  
  return netProfit > minProfitThreshold;
}

bots pay their own gas in USDC instead of MATIC:
// Configure paymaster to accept USDC for gas
const paymasterConfig = {
  paymasterAddress: process.env.CIRCLE_PAYMASTER_ADDRESS,
  tokenAddress: USDC_ADDRESS, // Pay gas in USDC
  approvalAmount: ethers.parseUnits('100', 6) // 100 USDC approval
};

┌─────────────────────────────────────────────┐
│  Bot Manager (server-integrated.js)         │
└──────────────┬──────────────────────────────┘
               │
       ┌───────┴────────┬──────────────┐
       ▼                ▼              ▼
┌─────────────┐  ┌─────────────┐  ┌─────────────┐
│ Small Trades│  │Large Trades │  │Complex Ops  │
│ (Direct EOA)│  │(Flash Loans)│  │(Paymaster)  │
└─────────────┘  └─────────────┘  └─────────────┘
       │                │              │
       ▼                ▼              ▼
   DEX/Pools     Flash Loan       Bundler
                 Contracts        (ERC-4337)

async function executeTrade(opportunity) {
  // Decision tree for execution method
  if (opportunity.type === 'liquidation' && opportunity.size > 10 ETH) {
    return await executeViaFlashLoan(opportunity);
  }
  
  if (opportunity.type === 'arbitrage' && opportunity.capital > 5 ETH) {
    return await executeViaFlashLoan(opportunity);
  }
  
  if (opportunity.type === 'user_trade' && userWantsGasless) {
    return await executeViaPaymaster(opportunity);
  }
  
  // Default: direct EOA execution (fastest & cheapest)
  return await executeDirectly(opportunity);
}

Polygon Scalper with Flash Loan Support
// Add to live-poly-bot.cjs

class PolygonScalperBot extends EventEmitter {
  constructor(config) {
    super();
    this.config = config;
    this.useFlashLoans = process.env.USE_FLASH_LOANS === 'true';
    this.flashLoanMinSize = ethers.parseEther(process.env.FLASH_LOAN_MIN_SIZE || '10');
    
    // Load flash loan contract if enabled
    if (this.useFlashLoans) {
      this.flashLoanContract = new ethers.Contract(
        process.env.FLASH_LOAN_LIQUIDATOR_ADDRESS,
        FLASH_LOAN_ABI,
        this.wallet
      );
    }
  }
  
  async executeTrade(opportunity) {
    const tradeSize = opportunity.amount;
    
    // Use flash loan for large trades
    if (this.useFlashLoans && tradeSize > this.flashLoanMinSize) {
      this.emit('log', `📊 Large trade detected: ${ethers.formatEther(tradeSize)} ETH - Using flash loan`);
      return await this.executeFlashLoanTrade(opportunity);
    }
    
    // Regular trade for small amounts
    this.emit('log', `💰 Regular trade: ${ethers.formatEther(tradeSize)} ETH`);
    return await this.executeRegularTrade(opportunity);
  }
  
  async executeFlashLoanTrade(opportunity) {
    try {
      // Calculate profitability including flash loan fee
      const flashLoanFee = opportunity.amount * BigInt(9) / BigInt(10000); // 0.09%
      const estimatedGas = ethers.parseEther('0.05');
      const netProfit = opportunity.expectedProfit - flashLoanFee - estimatedGas;
      
      if (netProfit < ethers.parseEther('0.1')) {
        this.emit('log', '⚠️ Flash loan not profitable after fees');
        return null;
      }
      
      // Execute via flash loan contract
      const tx = await this.flashLoanContract.executeFlashSwap(
        opportunity.tokenIn,
        opportunity.tokenOut,
        opportunity.amount,
        opportunity.minAmountOut,
        { gasLimit: 500000 }
      );
      
      const receipt = await tx.wait();
      this.emit('log', `✅ Flash loan trade successful: ${receipt.transactionHash}`);
      this.emit('trade', { profit: netProfit, txHash: receipt.transactionHash });
      
      return receipt;
    } catch (error) {
      this.emit('log', `❌ Flash loan trade failed: ${error.message}`);
      return null;
    }
  }
  
  async executeRegularTrade(opportunity) {
    // Your existing trade logic...
  }
}


MEV Bot with Flash Loan Integration
// Add to mev-bot.js

class MEVBot extends EventEmitter {
  async detectAndExecuteMEV() {
    const pendingTxs = await this.getPendingTransactions();
    
    for (const tx of pendingTxs) {
      const mevOpp = await this.analyzeMEVOpportunity(tx);
      
      if (mevOpp && mevOpp.profit > this.minProfitThreshold) {
        // Use flash loan for sandwich attacks
        if (mevOpp.type === 'sandwich' && mevOpp.requiredCapital > ethers.parseEther('5')) {
          await this.executeSandwichWithFlashLoan(mevOpp);
        } else {
          await this.executeDirectMEV(mevOpp);
        }
      }
    }
  }
  
  async executeSandwichWithFlashLoan(opportunity) {
    try {
      this.emit('log', `�� Sandwich opportunity: ${ethers.formatEther(opportunity.profit)} ETH profit`);
      
      // Build flash loan parameters
      const params = {
        token: opportunity.token,
        amount: opportunity.requiredCapital,
        targetTx: opportunity.victimTx,
        dex: opportunity.dex
      };
      
      // Execute via flash arbitrage contract
      const flashArbContract = new ethers.Contract(
        process.env.FLASH_ARBITRAGE_ADDRESS,
        FLASH_ARB_ABI,
        this.wallet
      );
      
      const tx = await flashArbContract.executeSandwich(
        params.token,
        params.amount,
        params.targetTx,
        params.dex,
        { 
          gasPrice: await this.getOptimalGasPrice(),
          gasLimit: 800000 
        }
      );
      
      const receipt = await tx.wait();
      
      if (receipt.status === 1) {
        this.emit('log', `✅ Sandwich executed: ${receipt.transactionHash}`);
        this.emit('trade', { type: 'sandwich', profit: opportunity.profit, txHash: receipt.transactionHash });
      }
    } catch (error) {
      this.emit('log', `❌ Sandwich failed: ${error.message}`);
    }
  }
  
  async getOptimalGasPrice() {
    // Use high gas to front-run
    const baseGas = await this.provider.getFeeData();
    return baseGas.gasPrice * BigInt(150) / BigInt(100); // 1.5x base gas
  }
}

Liquidation Bot with Automatic Flash Loan Decision

// Add to live-liquidation-bot.cjs

class LiquidationBot extends EventEmitter {
  async executeLiquidation(target) {
    const debtValue = await this.calculateDebtValue(target.debtToCover, target.debtAsset);
    
    // Automatic decision: use flash loan if debt > $1000
    const useFlashLoan = debtValue > ethers.parseEther('1000');
    
    if (useFlashLoan) {
      this.emit('log', `💳 Large liquidation (${ethers.formatEther(debtValue)}) - Using flash loan`);
      return await this.executeFlashLoanLiquidation(target);
    } else {
      this.emit('log', `💰 Small liquidation (${ethers.formatEther(debtValue)}) - Direct execution`);
      return await this.executeDirectLiquidation(target);
    }
  }
  
  async executeFlashLoanLiquidation(target) {
    try {
      const flashLoanContract = new ethers.Contract(
        process.env.FLASH_LOAN_LIQUIDATOR_ADDRESS,
        FLASH_LOAN_ABI,
        this.wallet
      );
      
      // Calculate expected profit
      const collateralValue = await this.calculateCollateralValue(target);
      const liquidationBonus = collateralValue * BigInt(5) / BigInt(100); // 5% bonus
      const flashLoanFee = target.debtToCover * BigInt(9) / BigInt(10000); // 0.09%
      const estimatedGas = ethers.parseEther('0.1');
      
      const expectedProfit = liquidationBonus - flashLoanFee - estimatedGas;
      
      if (expectedProfit < ethers.parseEther('0.5')) {
        this.emit('log', '⚠️ Liquidation not profitable after flash loan fees');
        return null;
      }
      
      this.emit('log', `💵 Expected profit: ${ethers.formatEther(expectedProfit)}`);
      
      // Execute flash loan liquidation
      const tx = await flashLoanContract.executeFlashLiquidation(
        target.user,
        target.collateralAsset,
        target.debtAsset,
        target.debtToCover,
        { gasLimit: 1000000 }
      );
      
      const receipt = await tx.wait();
      
      if (receipt.status === 1) {
        this.emit('log', `✅ Flash liquidation successful: ${receipt.transactionHash}`);
        this.emit('liquidation', { 
          txHash: receipt.transactionHash, 
          profit: ethers.formatEther(expectedProfit),
          user: target.user 
        });
        
        return receipt;
      }
    } catch (error) {
      this.emit('log', `❌ Flash liquidation failed: ${error.message}`);
      return null;
    }
  }
  
  async calculateDebtValue(debtAmount, debtAsset) {
    // Get USD value of debt
    const priceOracle = await this.getAavePriceOracle();
    const assetPrice = await priceOracle.getAssetPrice(debtAsset);
    return (debtAmount * assetPrice) / ethers.parseEther('1');
  }
  
  async calculateCollateralValue(target) {
    const priceOracle = await this.getAavePriceOracle();
    const collateralPrice = await priceOracle.getAssetPrice(target.collateralAsset);
    const collateralAmount = await this.getCollateralAmount(target.user, target.collateralAsset);
    return (collateralAmount * collateralPrice) / ethers.parseEther('1');
  }
}

Add Detailed Error Logging

// In each bot class
async executeWithRetry(fn, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (error) {
      this.emit('log', `⚠️ Attempt ${i + 1}/${retries} failed: ${error.message}`);
      
      // Log full error details
      logger.error(this.name, 'Execution failed', {
        attempt: i + 1,
        error: error.message,
        code: error.code,
        data: error.data,
        stack: error.stack
      });
      
      if (i === retries - 1) {
        throw error; // Last attempt failed
      }
      
      // Exponential backoff
      await new Promise(resolve => setTimeout(resolve, 1000 * Math.pow(2, i)));
    }
  }
}

Monitor RPC Health

// Add to server-integrated.js
class RPCHealthMonitor {
  constructor(rpcUrl) {
    this.rpcUrl = rpcUrl;
    this.provider = new ethers.JsonRpcProvider(rpcUrl);
    this.failureCount = 0;
    this.lastCheck = Date.now();
  }
  
  async checkHealth() {
    try {
      const blockNumber = await this.provider.getBlockNumber();
      const now = Date.now();
      const timeSinceLastBlock = now - this.lastCheck;
      
      if (timeSinceLastBlock > 30000) { // 30 seconds
        logger.log('server', `⚠️ RPC slow: ${timeSinceLastBlock}ms since last block`);
      }
      
      this.failureCount = 0;
      this.lastCheck = now;
      return true;
    } catch (error) {
      this.failureCount++;
      logger.error('server', `RPC health check failed (${this.failureCount} failures)`, error);
      
      if (this.failureCount > 5) {
        // Switch to backup RPC
        logger.log('server', '🔄 Switching to backup RPC');
        this.switchToBackup();
      }
      
      return false;
    }
  }
  
  switchToBackup() {
    const backupUrl = process.env.POLYGON_RPC_BACKUP;
    if (backupUrl) {
      this.rpcUrl = backupUrl;
      this.provider = new ethers.JsonRpcProvider(backupUrl);
      this.failureCount = 0;
    }
  }
}

// Run health checks every minute
const rpcMonitor = new RPCHealthMonitor(SHARED_CONFIG.rpcUrl);
setInterval(() => rpcMonitor.checkHealth(), 60000);

Dashboard Enhancements
Real-Time Profit Chart
<!-- Add to dashboard -->
<div class="chart-container">
  <canvas id="profitChart"></canvas>
</div>

<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
<script>
const ctx = document.getElementById('profitChart').getContext('2d');
const profitChart = new Chart(ctx, {
  type: 'line',
  data: {
    labels: [],
    datasets: [{
      label: 'Cumulative Profit',
      data: [],
      borderColor: '#00ff00',
      backgroundColor: 'rgba(0, 255, 0, 0.1)',
      tension: 0.4
    }]
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: {
        beginAtZero: true,
        ticks: { color: '#00ff00' }
      },
      x: {
        ticks: { color: '#ff69b4' }
      }
    }
  }
});

// Update chart when trade occurs
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.type === 'trade') {
    const now = new Date().toLocaleTimeString();
    profitChart.data.labels.push(now);
    profitChart.data.datasets[0].data.push(cumulativeProfit);
    profitChart.update();
  }
};
</script>


