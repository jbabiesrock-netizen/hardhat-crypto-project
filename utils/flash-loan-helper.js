const { ethers } = require('ethers');

// Flash Loan Contract ABIs
const FLASH_LOAN_LIQUIDATOR_ABI = [
  'function executeFlashLiquidation(address user, address collateralAsset, address debtAsset, uint256 debtToCover) external',
  'function getExpectedProfit(address user, address collateralAsset, address debtAsset, uint256 debtToCover) external view returns (uint256)'
];

const FLASH_ARBITRAGE_ABI = [
  'function executeFlashArbitrage(address tokenIn, address tokenOut, uint256 amount, bytes calldata path) external',
  'function executeFlashSwap(address tokenIn, address tokenOut, uint256 amount, uint256 minAmountOut) external',
  'function executeSandwich(address token, uint256 amount, bytes32 targetTx, address dex) external'
];

const CIRCLE_PAYMASTER_ABI = [
  'function sponsorTransaction(address target, bytes calldata data, uint256 maxGasPrice) external',
  'function approveToken(address token, uint256 amount) external'
];

// Flash Loan Fee Constants
const AAVE_FLASH_LOAN_FEE = 0.0009; // 0.09%
const MIN_PROFIT_THRESHOLD = ethers.parseEther('0.1'); // $0.10 minimum

/**
 * Check if using flash loan is profitable
 */
function isProfitableWithFlashLoan(grossProfit, loanAmount, estimatedGas = ethers.parseEther('0.05')) {
  const flashLoanFee = (loanAmount * BigInt(Math.floor(AAVE_FLASH_LOAN_FEE * 10000))) / BigInt(10000);
  const netProfit = grossProfit - flashLoanFee - estimatedGas;
  return netProfit > MIN_PROFIT_THRESHOLD;
}

/**
 * Calculate flash loan fee
 */
function calculateFlashLoanFee(amount) {
  return (amount * BigInt(9)) / BigInt(10000); // 0.09%
}

/**
 * Determine if flash loan should be used based on trade size
 */
function shouldUseFlashLoan(tradeSize, threshold = ethers.parseEther('5')) {
  return tradeSize >= threshold;
}

/**
 * Get flash loan contract instance
 */
function getFlashLoanContract(contractAddress, wallet) {
  return new ethers.Contract(contractAddress, FLASH_LOAN_LIQUIDATOR_ABI, wallet);
}

/**
 * Get flash arbitrage contract instance
 */
function getFlashArbitrageContract(contractAddress, wallet) {
  return new ethers.Contract(contractAddress, FLASH_ARBITRAGE_ABI, wallet);
}

/**
 * Get Circle Paymaster contract instance
 */
function getPaymasterContract(contractAddress, wallet) {
  return new ethers.Contract(contractAddress, CIRCLE_PAYMASTER_ABI, wallet);
}

/**
 * Execute with retry logic and exponential backoff
 */
async function executeWithRetry(fn, retries = 3, logger = console) {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (error) {
      logger.log(`⚠️ Attempt ${i + 1}/${retries} failed: ${error.message}`);
      
      if (i === retries - 1) {
        throw error; // Last attempt failed
      }
      
      // Exponential backoff: 1s, 2s, 4s
      const delay = 1000 * Math.pow(2, i);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

module.exports = {
  FLASH_LOAN_LIQUIDATOR_ABI,
  FLASH_ARBITRAGE_ABI,
  CIRCLE_PAYMASTER_ABI,
  AAVE_FLASH_LOAN_FEE,
  MIN_PROFIT_THRESHOLD,
  isProfitableWithFlashLoan,
  calculateFlashLoanFee,
  shouldUseFlashLoan,
  getFlashLoanContract,
  getFlashArbitrageContract,
  getPaymasterContract,
  executeWithRetry
};
