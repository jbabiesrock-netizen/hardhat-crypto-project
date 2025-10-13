const { ethers } = require('ethers');
require('dotenv').config();

async function checkMyNFTs() {
  const provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const myAddress = process.env.WALLET_ADDRESS || '0xf0Fd2F7AeE08D91A5E20d5bB767Db2a6c75433eF';
  
  console.log(`\n🎨 Checking YOUR NFTs for: ${myAddress}\n`);
  
  const erc721Abi = [
    'function balanceOf(address owner) view returns (uint256)',
    'function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)',
    'function positions(uint256 tokenId) view returns (uint96 nonce, address operator, address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128, uint128 tokensOwed0, uint128 tokensOwed1)'
  ];
  
  const positionManager = new ethers.Contract(
    '0xC36442b4a4522E871399CD717aBDD847Ab11FE88',
    erc721Abi,
    provider
  );
  
  try {
    const balance = await positionManager.balanceOf(myAddress);
    console.log(`📊 Total Uniswap V3 Position NFTs: ${balance.toString()}`);
    
    if (balance > 0n) {
      console.log(`\n💎 Your Liquidity Positions:\n`);
      
      let totalFeesToken0 = 0n;
      let totalFeesToken1 = 0n;
      let activePools = 0;
      
      for (let i = 0; i < Number(balance); i++) {
        try {
          const tokenId = await positionManager.tokenOfOwnerByIndex(myAddress, i);
          
          try {
            const position = await positionManager.positions(tokenId);
            const hasLiquidity = position.liquidity > 0n;
            const hasFees = position.tokensOwed0 > 0n || position.tokensOwed1 > 0n;
            
            if (hasLiquidity || hasFees) {
              activePools++;
              console.log(`\n🎫 NFT #${tokenId.toString()}`);
              console.log(`   Token Pair: ${position.token0.slice(0,10)}... / ${position.token1.slice(0,10)}...`);
              console.log(`   Fee Tier: ${position.fee / 10000}%`);
              console.log(`   Liquidity: ${position.liquidity > 0n ? '✅ Active' : '❌ Empty'}`);
              
              if (position.tokensOwed0 > 0n || position.tokensOwed1 > 0n) {
                console.log(`   💰 Uncollected Fees:`);
                if (position.tokensOwed0 > 0n) {
                  console.log(`      Token0: ${ethers.formatUnits(position.tokensOwed0, 18)}`);
                  totalFeesToken0 += position.tokensOwed0;
                }
                if (position.tokensOwed1 > 0n) {
                  console.log(`      Token1: ${ethers.formatUnits(position.tokensOwed1, 6)}`);
                  totalFeesToken1 += position.tokensOwed1;
                }
              }
            }
          } catch (e) {
            // Skip positions we can't read
          }
        } catch (e) {
          // Skip
        }
      }
      
      console.log(`\n\n📈 Summary:`);
      console.log(`   Total NFTs: ${balance.toString()}`);
      console.log(`   Active Positions: ${activePools}`);
      console.log(`   Empty Positions: ${Number(balance) - activePools}`);
      
      console.log(`\n\n💡 What to do with them:\n`);
      console.log(`   1. 💰 COLLECT FEES - If you have uncollected fees, collect them!`);
      console.log(`   2. 🔄 REMOVE LIQUIDITY - Close positions and get your tokens back`);
      console.log(`   3. 🗑️  BURN EMPTY NFTs - Remove NFTs with no liquidity/fees`);
      console.log(`   4. 📊 KEEP ACTIVE - Leave positions that are earning fees`);
      
      console.log(`\n\n🛠️  How to manage them:\n`);
      console.log(`   Option A: Use Uniswap Interface`);
      console.log(`      → https://app.uniswap.org/pools`);
      console.log(`      → Connect your wallet`);
      console.log(`      → View and manage all positions`);
      
      console.log(`\n   Option B: Create a cleanup script`);
      console.log(`      → Collect all fees automatically`);
      console.log(`      → Remove liquidity from old positions`);
      console.log(`      → Burn empty NFTs`);
      
      console.log(`\n\n🔗 View your NFTs:`);
      console.log(`   OpenSea: https://opensea.io/${myAddress}?search[chains][0]=MATIC`);
      console.log(`   PolygonScan: https://polygonscan.com/address/${myAddress}#tokentxnsErc721`);
      
    } else {
      console.log(`\n✅ No NFTs found in your wallet!`);
    }
  } catch (error) {
    console.log(`❌ Error: ${error.message}`);
  }
}

checkMyNFTs().catch(console.error);
