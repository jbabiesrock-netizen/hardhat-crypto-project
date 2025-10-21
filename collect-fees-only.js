// Just collect fees from NFT positions (don't remove liquidity or burn)
const { ethers } = require('ethers');
require('dotenv').config();

const POSITION_MANAGER_ADDRESS = '0xC36442b4a4522E871399CD717aBDD847Ab11FE88';
const POSITION_MANAGER_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)',
  'function positions(uint256 tokenId) view returns (uint96 nonce, address operator, address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128, uint128 tokensOwed0, uint128 tokensOwed1)',
  'function collect((uint256 tokenId, address recipient, uint128 amount0Max, uint128 amount1Max)) external payable returns (uint256 amount0, uint256 amount1)'
];

async function collectFees() {
  const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  
  const positionManager = new ethers.Contract(
    POSITION_MANAGER_ADDRESS,
    POSITION_MANAGER_ABI,
    wallet
  );
  
  console.log(`\n💰 Collecting Fees from NFT Positions\n`);
  console.log(`Wallet: ${wallet.address}\n`);
  
  const balance = await positionManager.balanceOf(wallet.address);
  console.log(`📊 Total NFT Positions: ${balance.toString()}\n`);
  
  let totalCollected = 0;
  let successCount = 0;
  
  // Scan and collect from positions with fees
  for (let i = 0; i < balance.toNumber(); i++) {
    const tokenId = await positionManager.tokenOfOwnerByIndex(wallet.address, i);
    
    try {
      const position = await positionManager.positions(tokenId);
      const hasFees = position.tokensOwed0.gt(0) || position.tokensOwed1.gt(0);
      
      if (hasFees) {
        console.log(`\n🎫 NFT #${tokenId}`);
        console.log(`   Fees Token0: ${ethers.utils.formatUnits(position.tokensOwed0, 18)}`);
        console.log(`   Fees Token1 (USDC): ${ethers.utils.formatUnits(position.tokensOwed1, 6)}`);
        
        // Collect fees
        const collectParams = {
          tokenId,
          recipient: wallet.address,
          amount0Max: position.tokensOwed0,
          amount1Max: position.tokensOwed1
        };
        
        const tx = await positionManager.collect(collectParams, {
          gasLimit: 300000,
          maxPriorityFeePerGas: ethers.utils.parseUnits('30', 'gwei'),
          maxFeePerGas: ethers.utils.parseUnits('100', 'gwei')
        });
        
        console.log(`   Tx: ${tx.hash}`);
        const receipt = await tx.wait();
        console.log(`   ✅ Fees collected!`);
        
        totalCollected += parseFloat(ethers.utils.formatUnits(position.tokensOwed1, 6));
        successCount++;
        
        // Small delay
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    } catch (error) {
      console.log(`   ⚠️  Error: ${error.message.substring(0, 100)}`);
    }
  }
  
  console.log(`\n\n✅ Collection complete!`);
  console.log(`   Positions with fees collected: ${successCount}`);
  console.log(`   Total USDC collected: ~$${totalCollected.toFixed(2)}\n`);
}

collectFees().catch(error => {
  console.error('\n❌ Fatal error:', error.message);
  process.exit(1);
});
