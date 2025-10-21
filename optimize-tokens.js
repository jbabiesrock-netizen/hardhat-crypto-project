// Optimize token distribution for bot trading
const { ethers } = require('ethers');
require('dotenv').config();

const UNISWAP_V3_ROUTER = '0xE592427A0AEce92De3Edee1F18E0157C05861564';
const WPOL_ADDRESS = '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270';
const WETH_ADDRESS = '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';

const ERC20_ABI = [
  'function approve(address spender, uint256 amount) returns (bool)',
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)'
];

const ROUTER_ABI = [
  'function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96)) external payable returns (uint256 amountOut)'
];

async function optimizeTokens() {
  const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  
  console.log(`\n🔄 Optimizing Token Distribution for Bot Trading\n`);
  console.log(`Wallet: ${wallet.address}\n`);
  
  const wpol = new ethers.Contract(WPOL_ADDRESS, ERC20_ABI, wallet);
  const router = new ethers.Contract(UNISWAP_V3_ROUTER, ROUTER_ABI, wallet);
  
  // Check current balances
  const wpolBalance = await wpol.balanceOf(wallet.address);
  const maticBalance = await provider.getBalance(wallet.address);
  
  console.log(`📊 Current Balances:`);
  console.log(`   MATIC: ${ethers.utils.formatEther(maticBalance)}`);
  console.log(`   WPOL: ${ethers.utils.formatEther(wpolBalance)}\n`);
  
  // Step 1: Swap ALL WPOL → WMATIC (unwrap to MATIC)
  if (wpolBalance.gt(0)) {
    console.log(`\n🔄 Step 1: Swapping WPOL → WMATIC (for gas)\n`);
    
    const wpolToSwap = wpolBalance;
    console.log(`   Amount: ${ethers.utils.formatEther(wpolToSwap)} WPOL`);
    
    // Check allowance
    const allowance = await wpol.allowance(wallet.address, UNISWAP_V3_ROUTER);
    if (allowance.lt(wpolToSwap)) {
      console.log(`   Approving WPOL...`);
      const approveTx = await wpol.approve(UNISWAP_V3_ROUTER, ethers.constants.MaxUint256, {
        maxPriorityFeePerGas: ethers.utils.parseUnits('30', 'gwei'),
        maxFeePerGas: ethers.utils.parseUnits('100', 'gwei')
      });
      await approveTx.wait();
      console.log(`   ✅ Approved`);
    }
    
    // Swap WPOL → WMATIC (they're the same token, just wrapped/unwrapped)
    // Actually, WPOL IS WMATIC on Polygon, so we just need to unwrap it
    // Let's swap to WETH instead for trading
    
    console.log(`   Swapping to WETH for trading pairs...`);
    
    const swapParams = {
      tokenIn: WPOL_ADDRESS,
      tokenOut: WETH_ADDRESS,
      fee: 3000, // 0.3% pool
      recipient: wallet.address,
      deadline: Math.floor(Date.now() / 1000) + 300,
      amountIn: wpolToSwap,
      amountOutMinimum: 0, // Accept any amount (we're optimizing, not profit-seeking)
      sqrtPriceLimitX96: 0
    };
    
    const swapTx = await router.exactInputSingle(swapParams, {
      gasLimit: 300000,
      maxPriorityFeePerGas: ethers.utils.parseUnits('30', 'gwei'),
      maxFeePerGas: ethers.utils.parseUnits('100', 'gwei')
    });
    
    console.log(`   Tx: ${swapTx.hash}`);
    const receipt = await swapTx.wait();
    console.log(`   ✅ Swapped!`);
  }
  
  console.log(`\n\n✅ Optimization Complete!\n`);
  console.log(`📊 Run 'node check-balances.js' to see your new distribution\n`);
}

optimizeTokens().catch(error => {
  console.error('\n❌ Error:', error.message);
  process.exit(1);
});
