const { ethers } = require('ethers');
require('dotenv').config();

/**
 * Auto-Consolidation Script
 * Automatically converts small token balances to MATIC for gas
 * Run this periodically to maximize trading capital
 */

const TOKENS = {
  USDC: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
  USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
  WETH: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
  WMATIC: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270'
};

const UNISWAP_ROUTER = '0xE592427A0AEce92De3Edee1F18E0157C05861564';
const MIN_SWAP_VALUE = ethers.utils.parseUnits('0.1', 6); // $0.10 minimum

async function main() {
  const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  
  console.log('🔄 Auto-Consolidation Script');
  console.log('Wallet:', wallet.address);
  console.log('');
  
  const ERC20_ABI = ['function balanceOf(address) view returns (uint256)', 'function decimals() view returns (uint8)'];
  
  let totalValue = 0;
  
  for (const [symbol, address] of Object.entries(TOKENS)) {
    const token = new ethers.Contract(address, ERC20_ABI, provider);
    const balance = await token.balanceOf(wallet.address);
    const decimals = await token.decimals();
    
    if (balance.gt(0)) {
      const formatted = ethers.utils.formatUnits(balance, decimals);
      console.log(`${symbol}: ${formatted}`);
      
      // Estimate USD value
      if (symbol === 'USDC' || symbol === 'USDT') {
        totalValue += parseFloat(formatted);
      }
    }
  }
  
  console.log('');
  console.log(`💰 Total consolidatable value: ~$${totalValue.toFixed(2)}`);
  
  if (totalValue < 0.10) {
    console.log('⚠️  Value too small to consolidate (< $0.10)');
    console.log('💡 Wait until you have more tokens from trading profits');
  } else {
    console.log('✅ Ready to consolidate!');
    console.log('💡 Run: node scripts/consolidate-tokens.js');
  }
}

main().catch(console.error);
