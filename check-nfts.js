const { ethers } = require('ethers');
require('dotenv').config();

async function checkNFTs() {
  const provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const address = '0xC36442b4a4522E871399CD717aBDD847Ab11FE88';
  
  console.log(`\n🎨 Checking NFTs for: ${address}\n`);
  
  // Common NFT contract addresses on Polygon
  const nftContracts = [
    { name: 'Uniswap V3 Positions', address: '0xC36442b4a4522E871399CD717aBDD847Ab11FE88' },
    { name: 'QuickSwap V3 Positions', address: '0x8eF88E4c7CfbbaC1C163f7eddd4B578792201de6' },
  ];
  
  const erc721Abi = [
    'function balanceOf(address owner) view returns (uint256)',
    'function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)',
    'function tokenURI(uint256 tokenId) view returns (string)',
    'function positions(uint256 tokenId) view returns (uint96 nonce, address operator, address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128, uint128 tokensOwed0, uint128 tokensOwed1)'
  ];
  
  // Check Uniswap V3 NFT positions
  const positionManager = new ethers.Contract(
    '0xC36442b4a4522E871399CD717aBDD847Ab11FE88',
    erc721Abi,
    provider
  );
  
  try {
    const balance = await positionManager.balanceOf(address);
    console.log(`📊 Total Uniswap V3 Position NFTs: ${balance.toString()}`);
    
    if (balance > 0n) {
      console.log(`\n💎 Your Liquidity Positions:\n`);
      
      for (let i = 0; i < Math.min(Number(balance), 10); i++) {
        try {
          const tokenId = await positionManager.tokenOfOwnerByIndex(address, i);
          console.log(`\n🎫 NFT Token ID: ${tokenId.toString()}`);
          
          try {
            const position = await positionManager.positions(tokenId);
            console.log(`   Token0: ${position.token0}`);
            console.log(`   Token1: ${position.token1}`);
            console.log(`   Fee Tier: ${position.fee / 10000}%`);
            console.log(`   Liquidity: ${ethers.formatUnits(position.liquidity, 18)}`);
            console.log(`   Fees Owed Token0: ${ethers.formatUnits(position.tokensOwed0, 18)}`);
            console.log(`   Fees Owed Token1: ${ethers.formatUnits(position.tokensOwed1, 18)}`);
          } catch (e) {
            console.log(`   (Position details unavailable)`);
          }
        } catch (e) {
          console.log(`   Error reading token ${i}: ${e.message}`);
        }
      }
      
      if (balance > 10n) {
        console.log(`\n... and ${Number(balance) - 10} more positions`);
      }
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
  }
  
  console.log(`\n💡 What are these NFTs?`);
  console.log(`   - Each NFT represents a liquidity position in Uniswap V3`);
  console.log(`   - They were created when you (or your bots) added liquidity to pools`);
  console.log(`   - You can collect fees or remove liquidity using these NFTs`);
  console.log(`\n🔗 View on OpenSea: https://opensea.io/${address}?search[chains][0]=MATIC`);
  console.log(`🔗 View on Polygon: https://polygonscan.com/address/${address}#tokentxnsErc721`);
}

checkNFTs().catch(console.error);
