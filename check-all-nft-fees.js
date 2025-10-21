const { ethers } = require('ethers');
require('dotenv').config();

const POSITION_MANAGER_ADDRESS = '0xC36442b4a4522E871399CD717aBDD847Ab11FE88';
const POSITION_MANAGER_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)',
  'function positions(uint256 tokenId) view returns (uint96 nonce, address operator, address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128, uint128 tokensOwed0, uint128 tokensOwed1)'
];

async function checkAllFees() {
  const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  
  const positionManager = new ethers.Contract(
    POSITION_MANAGER_ADDRESS,
    POSITION_MANAGER_ABI,
    provider
  );
  
  console.log(`\n💰 Checking ALL NFT Positions for Uncollected Tokens\n`);
  console.log(`Wallet: ${wallet.address}\n`);
  
  const balance = await positionManager.balanceOf(wallet.address);
  console.log(`📊 Total NFT Positions: ${balance.toString()}\n`);
  
  let totalToken0 = ethers.BigNumber.from(0);
  let totalToken1 = ethers.BigNumber.from(0);
  let nftsWithFees = [];
  
  for (let i = 0; i < balance.toNumber(); i++) {
    const tokenId = await positionManager.tokenOfOwnerByIndex(wallet.address, i);
    
    try {
      const position = await positionManager.positions(tokenId);
      
      if (position.tokensOwed0.gt(0) || position.tokensOwed1.gt(0)) {
        const token0Amount = ethers.utils.formatUnits(position.tokensOwed0, 18);
        const token1Amount = ethers.utils.formatUnits(position.tokensOwed1, 6);
        
        console.log(`🎫 NFT #${tokenId}`);
        console.log(`   Token0 (WMATIC): ${token0Amount}`);
        console.log(`   Token1 (USDC): ${token1Amount}`);
        
        totalToken0 = totalToken0.add(position.tokensOwed0);
        totalToken1 = totalToken1.add(position.tokensOwed1);
        nftsWithFees.push(tokenId.toString());
      }
    } catch (e) {
      // Skip
    }
  }
  
  console.log(`\n\n📊 TOTAL UNCOLLECTED:`);
  console.log(`   WMATIC: ${ethers.utils.formatUnits(totalToken0, 18)} (~$${(parseFloat(ethers.utils.formatUnits(totalToken0, 18)) * 0.50).toFixed(2)})`);
  console.log(`   USDC: ${ethers.utils.formatUnits(totalToken1, 6)} (~$${parseFloat(ethers.utils.formatUnits(totalToken1, 6)).toFixed(2)})`);
  console.log(`\n   NFTs with fees: ${nftsWithFees.length}`);
  console.log(`   NFT IDs: ${nftsWithFees.join(', ')}\n`);
}

checkAllFees().catch(console.error);
