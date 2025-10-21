const { ethers } = require('ethers');
require('dotenv').config();

/**
 * Check ETH balance on Ethereum Mainnet
 */

async function main() {
  console.log('🔍 Checking Ethereum Mainnet Balance...\n');
  
  const wallet = process.env.WALLET_ADDRESS || '0x20ED52f85083b61413C1CbE8337e0AEFDAF4d05c';
  console.log('Wallet:', wallet);
  console.log('');
  
  // Try multiple public RPCs
  const rpcs = [
    'https://eth.llamarpc.com',
    'https://rpc.ankr.com/eth',
    'https://ethereum.publicnode.com',
    'https://cloudflare-eth.com'
  ];
  
  for (const rpc of rpcs) {
    try {
      console.log(`Trying: ${rpc}...`);
      const provider = new ethers.providers.JsonRpcProvider(rpc);
      provider.connection.timeout = 10000; // 10 second timeout
      
      const balance = await provider.getBalance(wallet);
      const ethBalance = ethers.utils.formatEther(balance);
      const ethPrice = 3700; // Approximate ETH price
      const usdValue = parseFloat(ethBalance) * ethPrice;
      
      console.log('✅ Connected!\n');
      console.log('=' .repeat(60));
      console.log('💰 ETHEREUM MAINNET BALANCE');
      console.log('=' .repeat(60));
      console.log(`ETH: ${ethBalance} ETH`);
      console.log(`USD: ~$${usdValue.toFixed(2)}`);
      console.log('=' .repeat(60));
      console.log('');
      
      // Calculate bridging costs
      console.log('🌉 BRIDGING ANALYSIS:');
      console.log('');
      
      const bridgeCost = 15; // Typical bridge cost in USD
      const gasCost = 10; // Typical gas cost in USD
      const totalCost = bridgeCost + gasCost;
      
      console.log(`Bridge Fee: ~$${bridgeCost}`);
      console.log(`Gas Cost: ~$${gasCost}`);
      console.log(`Total Cost: ~$${totalCost}`);
      console.log('');
      
      if (usdValue < totalCost) {
        console.log('❌ NOT WORTH BRIDGING');
        console.log(`   Your ETH: $${usdValue.toFixed(2)}`);
        console.log(`   Bridge cost: $${totalCost}`);
        console.log(`   You would lose: $${(totalCost - usdValue).toFixed(2)}`);
        console.log('');
        console.log('💡 RECOMMENDATION: Keep ETH on Ethereum for now');
        console.log('   Wait until you have more ETH or gas prices drop');
      } else {
        const netValue = usdValue - totalCost;
        const percentLoss = (totalCost / usdValue) * 100;
        
        console.log('⚠️  BRIDGING POSSIBLE BUT EXPENSIVE');
        console.log(`   Your ETH: $${usdValue.toFixed(2)}`);
        console.log(`   Bridge cost: $${totalCost}`);
        console.log(`   Net after bridge: $${netValue.toFixed(2)}`);
        console.log(`   Loss: ${percentLoss.toFixed(1)}% of value`);
        console.log('');
        
        if (percentLoss > 50) {
          console.log('❌ NOT RECOMMENDED - Would lose >50% of value');
        } else if (percentLoss > 25) {
          console.log('⚠️  EXPENSIVE - Would lose >25% of value');
          console.log('   Consider waiting for lower gas prices');
        } else {
          console.log('✅ VIABLE - Loss is acceptable');
          console.log('   You could bridge if you want to use it on Polygon');
        }
      }
      
      console.log('');
      console.log('=' .repeat(60));
      console.log('');
      console.log('📊 ALTERNATIVE OPTIONS:');
      console.log('');
      console.log('1️⃣  KEEP ON ETHEREUM');
      console.log('   ✅ No fees or costs');
      console.log('   ✅ Safe and secure');
      console.log('   ❌ Can\'t use for Polygon trading');
      console.log('   💡 Wait until you have more ETH');
      console.log('');
      console.log('2️⃣  USE FOR ETHEREUM TRADING');
      console.log('   ✅ Deploy bots on Ethereum mainnet');
      console.log('   ⚠️  High gas costs ($10-50 per trade)');
      console.log('   ❌ Not viable with small amounts');
      console.log('');
      console.log('3️⃣  WAIT FOR CHEAPER BRIDGE');
      console.log('   ✅ Gas prices fluctuate');
      console.log('   ✅ Sometimes as low as $5-10');
      console.log('   💡 Monitor gas prices at etherscan.io/gastracker');
      console.log('');
      console.log('4️⃣  ADD MORE ETH FIRST');
      console.log('   ✅ Bridge becomes more viable with more ETH');
      console.log('   ✅ Percentage loss decreases');
      console.log('   💡 Bridge when you have $50+ worth');
      console.log('');
      
      return;
      
    } catch (error) {
      console.log(`❌ Failed: ${error.message}\n`);
      continue;
    }
  }
  
  console.log('❌ Could not connect to any Ethereum RPC');
  console.log('');
  console.log('This could mean:');
  console.log('  - All public RPCs are down (unlikely)');
  console.log('  - Network connectivity issues');
  console.log('  - Rate limiting on all RPCs');
  console.log('');
  console.log('Try again in a few minutes or check your balance at:');
  console.log(`https://etherscan.io/address/${wallet}`);
}

main().catch(console.error);
