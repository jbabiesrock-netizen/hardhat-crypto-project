#!/usr/bin/env node
/**
 * Refresh Wallet Balances Utility
 * Updates and displays current wallet balances without restarting bots
 */

const { ethers } = require('ethers');
require('dotenv').config();

const TOKENS = {
  'POL/MATIC': {
    address: 'native',
    decimals: 18
  },
  'USDC': {
    address: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', // Native USDC
    decimals: 6
  },
  'USDT': {
    address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
    decimals: 6
  },
  'WETH': {
    address: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
    decimals: 18
  },
  'WMATIC': {
    address: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
    decimals: 18
  },
  'DAI': {
    address: '0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063',
    decimals: 18
  }
};

async function refreshBalances() {
  console.log('\n💰 Refreshing Wallet Balances...\n');
  
  // Use Alchemy RPC to avoid rate limits
  const rpcUrl = process.env.ALCHEMY_RPC_URL || process.env.POLYGON_RPC_URL;
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  
  console.log(`📍 Address: ${wallet.address}\n`);
  console.log('━'.repeat(60));
  
  const balances = {};
  let totalValueUSD = 0;
  
  // Rough price estimates (you can update these or fetch from an oracle)
  const prices = {
    'POL/MATIC': 0.50,
    'USDC': 1.00,
    'USDT': 1.00,
    'WETH': 3800.00,
    'WMATIC': 0.50,
    'DAI': 1.00
  };
  
  for (const [name, token] of Object.entries(TOKENS)) {
    try {
      let balance, formatted;
      
      if (token.address === 'native') {
        // Native POL/MATIC
        balance = await provider.getBalance(wallet.address);
        formatted = ethers.formatEther(balance);
      } else {
        // ERC20 tokens
        const contract = new ethers.Contract(
          token.address,
          ['function balanceOf(address) view returns (uint256)'],
          provider
        );
        balance = await contract.balanceOf(wallet.address);
        formatted = ethers.formatUnits(balance, token.decimals);
      }
      
      const numBalance = parseFloat(formatted);
      const valueUSD = numBalance * (prices[name] || 0);
      totalValueUSD += valueUSD;
      
      balances[name] = {
        balance: formatted,
        valueUSD: valueUSD,
        raw: balance
      };
      
      // Format output with colors
      const balanceStr = numBalance.toFixed(token.decimals === 18 ? 6 : 2);
      const valueStr = valueUSD.toFixed(2);
      const status = numBalance > 0 ? '✅' : '⚠️';
      
      console.log(`${status} ${name.padEnd(12)} ${balanceStr.padStart(15)} ($${valueStr.padStart(8)})`);
      
    } catch (error) {
      console.log(`❌ ${name.padEnd(12)} ERROR: ${error.message}`);
      balances[name] = { balance: '0', valueUSD: 0, error: error.message };
    }
  }
  
  console.log('━'.repeat(60));
  console.log(`💵 Total Value: $${totalValueUSD.toFixed(2)}\n`);
  
  // Check minimum requirements for bots
  console.log('🤖 Bot Requirements Check:\n');
  
  const checks = [
    {
      bot: 'Polygon Scalper',
      token: 'WETH',
      minimum: 0.0001,
      current: parseFloat(balances['WETH'].balance)
    },
    {
      bot: 'Yield Farming',
      token: 'USDC',
      minimum: 1.0,
      current: parseFloat(balances['USDC'].balance)
    },
    {
      bot: 'All Bots (Gas)',
      token: 'POL/MATIC',
      minimum: 1.0,
      current: parseFloat(balances['POL/MATIC'].balance)
    }
  ];
  
  checks.forEach(check => {
    const status = check.current >= check.minimum ? '✅' : '❌';
    const statusText = check.current >= check.minimum ? 'OK' : 'LOW';
    console.log(`${status} ${check.bot.padEnd(20)} ${check.token.padEnd(12)} ${check.current.toFixed(6)} / ${check.minimum} (${statusText})`);
  });
  
  console.log('\n━'.repeat(60));
  console.log('✅ Balance refresh complete!\n');
  
  // Return balances for programmatic use
  return {
    address: wallet.address,
    balances,
    totalValueUSD,
    timestamp: new Date().toISOString()
  };
}

// Run if called directly
if (require.main === module) {
  refreshBalances()
    .then(() => process.exit(0))
    .catch(error => {
      console.error('❌ Error refreshing balances:', error.message);
      process.exit(1);
    });
}

module.exports = { refreshBalances, TOKENS };
