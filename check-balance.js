const { ethers } = require('ethers');
require('dotenv').config();

async function checkBalance() {
  const provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const wallet = process.env.PRIVATE_KEY ? new ethers.Wallet(process.env.PRIVATE_KEY, provider) : null;
  
  if (!wallet) {
    console.log('No wallet configured');
    return;
  }
  
  const balance = await provider.getBalance(wallet.address);
  const balanceMatic = parseFloat(ethers.formatEther(balance));
  
  console.log(`\n💰 Current Wallet Balance:`);
  console.log(`   Address: ${wallet.address}`);
  console.log(`   Balance: ${balanceMatic.toFixed(6)} MATIC`);
  console.log(`   USD Value: $${(balanceMatic * 0.50).toFixed(2)}`);
  
  if (balanceMatic > 1) {
    console.log(`\n✅ Good balance! Ready to trade with flash loans`);
  } else if (balanceMatic > 0.5) {
    console.log(`\n⚠️  Moderate balance - can trade but limited`);
  } else {
    console.log(`\n❌ Low balance - need more MATIC`);
  }
}

checkBalance().catch(console.error);
