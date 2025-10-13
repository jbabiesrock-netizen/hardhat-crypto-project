// Script to swap MATIC to WETH for arbitrage capital
require('dotenv').config();
const { ethers } = require('ethers');

const QUICKSWAP_ROUTER = '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff';
const WMATIC = '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270';
const WETH = '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619';

async function swapMaticToWeth(amountInMatic = '2') {
  console.log('🔄 Swapping MATIC to WETH on QuickSwap...');
  
  const provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com');
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  
  console.log(`📍 Wallet: ${wallet.address}`);
  
  // Check MATIC balance
  const maticBalance = await provider.getBalance(wallet.address);
  const maticBalanceFormatted = ethers.formatEther(maticBalance);
  console.log(`💰 MATIC balance: ${maticBalanceFormatted}`);
  
  const amountIn = ethers.parseEther(amountInMatic);
  
  if (maticBalance < amountIn) {
    console.log(`❌ Insufficient MATIC balance. Need ${amountInMatic} MATIC, have ${maticBalanceFormatted}`);
    return;
  }
  
  // Reserve at least 1 MATIC for gas
  const reserveForGas = ethers.parseEther('1');
  if (maticBalance - amountIn < reserveForGas) {
    console.log(`⚠️ Warning: This will leave less than 1 MATIC for gas fees!`);
    const maxSwap = maticBalance - reserveForGas;
    console.log(`💡 Recommended max swap: ${ethers.formatEther(maxSwap)} MATIC`);
    return;
  }
  
  const routerAbi = [
    'function swapExactETHForTokens(uint amountOutMin, address[] calldata path, address to, uint deadline) external payable returns (uint[] memory amounts)',
    'function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)'
  ];
  
  const router = new ethers.Contract(QUICKSWAP_ROUTER, routerAbi, wallet);
  
  // Get expected output
  const path = [WMATIC, WETH];
  const amounts = await router.getAmountsOut(amountIn, path);
  const expectedWeth = amounts[1];
  const expectedWethFormatted = ethers.formatEther(expectedWeth);
  
  console.log(`📊 Expected output: ${expectedWethFormatted} WETH`);
  console.log(`📊 Exchange rate: 1 MATIC = ${(parseFloat(expectedWethFormatted) / parseFloat(amountInMatic)).toFixed(6)} WETH`);
  
  // Apply 1% slippage tolerance
  const minAmountOut = expectedWeth * 99n / 100n;
  const deadline = Math.floor(Date.now() / 1000) + 600; // 10 minutes
  
  console.log(`\n🔄 Executing swap...`);
  console.log(`   Amount in: ${amountInMatic} MATIC`);
  console.log(`   Min amount out: ${ethers.formatEther(minAmountOut)} WETH (1% slippage)`);
  
  try {
    const tx = await router.swapExactETHForTokens(
      minAmountOut,
      path,
      wallet.address,
      deadline,
      { 
        value: amountIn,
        gasLimit: 300000
      }
    );
    
    console.log(`⏳ Transaction sent: ${tx.hash}`);
    console.log(`   Waiting for confirmation...`);
    
    const receipt = await tx.wait();
    
    if (receipt.status === 1) {
      console.log(`✅ Swap successful!`);
      console.log(`   Transaction: ${receipt.hash}`);
      console.log(`   Block: ${receipt.blockNumber}`);
      console.log(`   Gas used: ${receipt.gasUsed.toString()}`);
      
      // Check new WETH balance
      const wethAbi = ['function balanceOf(address) view returns (uint256)'];
      const wethContract = new ethers.Contract(WETH, wethAbi, provider);
      const wethBalance = await wethContract.balanceOf(wallet.address);
      console.log(`\n💎 New WETH balance: ${ethers.formatEther(wethBalance)} WETH`);
      
      // Check remaining MATIC
      const newMaticBalance = await provider.getBalance(wallet.address);
      console.log(`💰 Remaining MATIC: ${ethers.formatEther(newMaticBalance)} MATIC`);
    } else {
      console.log(`❌ Transaction failed`);
    }
    
  } catch (error) {
    console.error(`❌ Swap failed: ${error.message}`);
    if (error.message.includes('insufficient')) {
      console.log(`💡 Hint: Check MATIC balance and gas fees`);
    }
  }
}

// Run if called directly
if (require.main === module) {
  const args = process.argv.slice(2);
  const amount = args[0] || '2'; // Default 2 MATIC
  
  swapMaticToWeth(amount)
    .then(() => process.exit(0))
    .catch(error => {
      console.error(error);
      process.exit(1);
    });
}

module.exports = { swapMaticToWeth };
