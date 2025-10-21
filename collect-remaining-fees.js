// Collect fees with proper uint128 handling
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
  
  console.log(`\n💰 Collecting Remaining Fees\n`);
  console.log(`Wallet: ${wallet.address}\n`);
  
  const balance = await positionManager.balanceOf(wallet.address);
  console.log(`📊 Total NFT Positions: ${balance.toString()}\n`);
  
  let successCount = 0;
  let errorCount = 0;
  
  // Check specific NFTs with fees
  const targetNFTs = [2717432, 2717441, 2717514];
  
  for (const tokenId of targetNFTs) {
    try {
      const position = await positionManager.positions(tokenId);
      
      console.log(`\n🎫 NFT #${tokenId}`);
      console.log(`   Fees Token0: ${ethers.utils.formatUnits(position.tokensOwed0, 18)}`);
      console.log(`   Fees Token1: ${ethers.utils.formatUnits(position.tokensOwed1, 6)}`);
      
      if (position.tokensOwed0.gt(0) || position.tokensOwed1.gt(0)) {
        // Use proper uint128 max value
        const MAX_UINT128 = ethers.BigNumber.from('0xffffffffffffffffffffffffffffffff');
        
        const collectParams = {
          tokenId: tokenId,
          recipient: wallet.address,
          amount0Max: MAX_UINT128,
          amount1Max: MAX_UINT128
        };
        
        console.log(`   Collecting...`);
        
        const tx = await positionManager.collect(collectParams, {
          gasLimit: 300000,
          maxPriorityFeePerGas: ethers.utils.parseUnits('30', 'gwei'),
          maxFeePerGas: ethers.utils.parseUnits('100', 'gwei')
        });
        
        console.log(`   Tx: ${tx.hash}`);
        const receipt = await tx.wait();
        console.log(`   ✅ Collected!`);
        successCount++;
        
        await new Promise(resolve => setTimeout(resolve, 2000));
      } else {
        console.log(`   ℹ️  No fees to collect`);
      }
      
    } catch (error) {
      console.log(`   ❌ Error: ${error.message.substring(0, 150)}`);
      errorCount++;
    }
  }
  
  console.log(`\n\n✅ Collection complete!`);
  console.log(`   Success: ${successCount}`);
  console.log(`   Errors: ${errorCount}\n`);
}

collectFees().catch(error => {
  console.error('\n❌ Fatal error:', error.message);
  process.exit(1);
});
