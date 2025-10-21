const { ethers } = require('ethers');
require('dotenv').config();

const ERC20_ABI = [
  'function balanceOf(address) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)'
];

async function checkBalances() {
  console.log('\n💰 Checking Token Balances...\n');
  
  // Polygon
  const polygonProvider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, polygonProvider);
  
  console.log(`📍 Wallet: ${wallet.address}\n`);
  
  // Polygon tokens
  const polygonTokens = {
    'MATIC': null, // Native
    'WPOL': '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
    'WETH': '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
    'USDC': '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174',
    'USDT': '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
    'WBTC': '0x1BFD67037B42Cf73acF2047067bd4F2C47D9BfD6'
  };
  
  console.log('🟣 POLYGON BALANCES:\n');
  
  // Check MATIC
  const maticBalance = await polygonProvider.getBalance(wallet.address);
  console.log(`   MATIC: ${ethers.utils.formatEther(maticBalance)} (~$${(parseFloat(ethers.utils.formatEther(maticBalance)) * 0.50).toFixed(2)})`);
  
  // Check tokens
  for (const [symbol, address] of Object.entries(polygonTokens)) {
    if (!address) continue;
    
    try {
      const token = new ethers.Contract(address, ERC20_ABI, polygonProvider);
      const balance = await token.balanceOf(wallet.address);
      const decimals = await token.decimals();
      const formatted = ethers.utils.formatUnits(balance, decimals);
      
      if (parseFloat(formatted) > 0) {
        let usdValue = 0;
        if (symbol === 'USDC' || symbol === 'USDT') usdValue = parseFloat(formatted);
        else if (symbol === 'WETH') usdValue = parseFloat(formatted) * 3800;
        else if (symbol === 'WBTC') usdValue = parseFloat(formatted) * 95000;
        else if (symbol === 'WPOL') usdValue = parseFloat(formatted) * 0.50;
        
        console.log(`   ${symbol}: ${formatted} (~$${usdValue.toFixed(2)})`);
      }
    } catch (e) {
      // Skip
    }
  }
  
  // Arbitrum (if configured)
  if (process.env.ARBITRUM_RPC_URL && !process.env.ARBITRUM_RPC_URL.includes('YOUR')) {
    console.log('\n🔵 ARBITRUM BALANCES:\n');
    
    const arbProvider = new ethers.providers.JsonRpcProvider(process.env.ARBITRUM_RPC_URL);
    const arbWallet = new ethers.Wallet(process.env.PRIVATE_KEY, arbProvider);
    
    const ethBalance = await arbProvider.getBalance(arbWallet.address);
    console.log(`   ETH: ${ethers.utils.formatEther(ethBalance)} (~$${(parseFloat(ethers.utils.formatEther(ethBalance)) * 3800).toFixed(2)})`);
    
    const arbTokens = {
      'USDC': '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
      'USDT': '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
      'WBTC': '0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f',
      'ARB': '0x912CE59144191C1204E64559FE8253a0e49E6548'
    };
    
    for (const [symbol, address] of Object.entries(arbTokens)) {
      try {
        const token = new ethers.Contract(address, ERC20_ABI, arbProvider);
        const balance = await token.balanceOf(arbWallet.address);
        const decimals = await token.decimals();
        const formatted = ethers.utils.formatUnits(balance, decimals);
        
        if (parseFloat(formatted) > 0) {
          let usdValue = 0;
          if (symbol === 'USDC' || symbol === 'USDT') usdValue = parseFloat(formatted);
          else if (symbol === 'WBTC') usdValue = parseFloat(formatted) * 95000;
          else if (symbol === 'ARB') usdValue = parseFloat(formatted) * 0.80;
          
          console.log(`   ${symbol}: ${formatted} (~$${usdValue.toFixed(2)})`);
        }
      } catch (e) {
        // Skip
      }
    }
  }
  
  console.log('\n');
}

checkBalances().catch(console.error);
