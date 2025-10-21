// Collect ALL remaining fees from ALL NFTs
const { ethers } = require('ethers');
require('dotenv').config();

const POSITION_MANAGER_ADDRESS = '0xC36442b4a4522E871399CD717aBDD847Ab11FE88';
const POSITION_MANAGER_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)',
  'function positions(uint256 tokenId) view returns (uint96 nonce, address operator, address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128, uint128 tokensOwed0, uint128 tokensOwed1)',
  'function collect((uint256 tokenId, address recipient, uint128 amount0Max, uint128 amount1Max)) external payable returns (uint256 amount0, uint256 amount1)'
];

async function collectAll() {
  const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  
  const positionManager = new ethers.Contract(
    POSITION_MANAGER_ADDRESS,
    POSITION_MANAGER_ABI,
    wallet
  );
  
  console.log(`\n💰 Collecting ALL Fees from ALL NFTs\n`);
  
  const balance = await positionManager.balanceOf(wallet.address);
  const MAX_UINT128 = ethers.BigNumber.from('0xffffffffffffffffffffffffffffffff');
  
  let successCount = 0;
  let errorCount = 0;
  
  for (let i = 0; i < balance.toNumber(); i++) {
    const tokenId = await positionManager.tokenOfOwnerByIndex(wallet.address, i);
    
    try {
      const position = await positionManager.positions(tokenId);
      
      if (position.tokensOwed0.gt(0) || position.tokensOwed1.gt(0)) {
        console.log(`\n🎫 NFT #${tokenId} - Collecting...`);
        
        const tx = await positionManager.collect({
          tokenId,
          recipient: wallet.address,
          amount0Max: MAX_UINT128,
          amount1Max: MAX_UINT128
        }, {
          gasLimit: 300000,
          maxPriorityFeePerGas: ethers.utils.parseUnits('30', 'gwei'),
          maxFeePerGas: ethers.utils.parseUnits('100', 'gwei')
        });
        
        console.log(`   Tx: ${tx.hash}`);
        await tx.wait();
        console.log(`   ✅ Collected!`);
        successCount++;
        
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    } catch (error) {
      console.log(`   ❌ NFT #${tokenId}: ${error.message.substring(0, 100)}`);
      errorCount++;
    }
  }
  
  console.log(`\n\n✅ Complete! Success: ${successCount}, Errors: ${errorCount}\n`);
}

collectAll().catch(console.error);
