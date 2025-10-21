// Batch cleanup Uniswap V3 NFT positions
// Collects fees, removes liquidity, and burns empty NFTs

const { ethers } = require('ethers');
require('dotenv').config();

const POSITION_MANAGER_ADDRESS = '0xC36442b4a4522E871399CD717aBDD847Ab11FE88';

const POSITION_MANAGER_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)',
  'function positions(uint256 tokenId) view returns (uint96 nonce, address operator, address token0, address token1, uint24 fee, int24 tickLower, int24 tickUpper, uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128, uint128 tokensOwed0, uint128 tokensOwed1)',
  'function collect((uint256 tokenId, address recipient, uint128 amount0Max, uint128 amount1Max)) external payable returns (uint256 amount0, uint256 amount1)',
  'function decreaseLiquidity((uint256 tokenId, uint128 liquidity, uint256 amount0Min, uint256 amount1Min, uint256 deadline)) external payable returns (uint256 amount0, uint256 amount1)',
  'function burn(uint256 tokenId) external payable'
];

async function cleanupPositions(dryRun = true) {
  // Ethers v5 syntax
  const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  
  const positionManager = new ethers.Contract(
    POSITION_MANAGER_ADDRESS,
    POSITION_MANAGER_ABI,
    wallet
  );
  
  console.log(`\n🧹 NFT Position Cleanup Tool`);
  console.log(`Mode: ${dryRun ? '🔍 DRY RUN (no transactions)' : '⚠️  LIVE MODE (will execute)'}`);
  console.log(`Wallet: ${wallet.address}\n`);
  
  const balance = await positionManager.balanceOf(wallet.address);
  console.log(`📊 Total NFT Positions: ${balance.toString()}\n`);
  
  if (balance.eq(0)) {
    console.log('✅ No NFTs found! Wallet is clean.\n');
    return;
  }
  
  let totalFeesCollected = { token0: ethers.BigNumber.from(0), token1: ethers.BigNumber.from(0) };
  let positionsToClose = [];
  let positionsToBurn = [];
  
  // Scan all positions
  for (let i = 0; i < balance.toNumber(); i++) {
    const tokenId = await positionManager.tokenOfOwnerByIndex(wallet.address, i);
    
    try {
      const position = await positionManager.positions(tokenId);
      const hasLiquidity = position.liquidity.gt(0);
      const hasFees = position.tokensOwed0.gt(0) || position.tokensOwed1.gt(0);
      
      console.log(`\n🎫 NFT #${tokenId}`);
      console.log(`   Liquidity: ${hasLiquidity ? ethers.utils.formatUnits(position.liquidity, 18) : '0 (empty)'}`);
      console.log(`   Fees Token0: ${ethers.utils.formatUnits(position.tokensOwed0, 18)}`);
      console.log(`   Fees Token1: ${ethers.utils.formatUnits(position.tokensOwed1, 6)}`);
      
      if (hasLiquidity) {
        positionsToClose.push({ tokenId, position });
        console.log(`   ➡️  Will remove liquidity`);
      }
      
      if (hasFees) {
        totalFeesCollected.token0 = totalFeesCollected.token0.add(position.tokensOwed0);
        totalFeesCollected.token1 = totalFeesCollected.token1.add(position.tokensOwed1);
        console.log(`   ➡️  Will collect fees`);
      }
      
      if (!hasLiquidity && !hasFees) {
        positionsToBurn.push(tokenId);
        console.log(`   ➡️  Will burn (empty)`);
      }
      
    } catch (error) {
      console.log(`   ❌ Error reading position: ${error.message}`);
    }
  }
  
  // Summary
  console.log(`\n\n📊 Summary:`);
  console.log(`   Total NFTs: ${balance.toString()}`);
  console.log(`   Positions with liquidity: ${positionsToClose.length}`);
  console.log(`   Empty positions to burn: ${positionsToBurn.length}`);
  console.log(`   Total fees to collect:`);
  console.log(`      Token0: ${ethers.utils.formatUnits(totalFeesCollected.token0, 18)}`);
  console.log(`      Token1: ${ethers.utils.formatUnits(totalFeesCollected.token1, 6)}`);
  
  if (dryRun) {
    console.log(`\n\n💡 This was a DRY RUN. To execute, run:`);
    console.log(`   node cleanup-nfts.js --execute\n`);
    return;
  }
  
  // Execute cleanup
  console.log(`\n\n🚀 Starting cleanup...\n`);
  
  let successCount = 0;
  let errorCount = 0;
  
  // Step 1: Remove liquidity from active positions
  if (positionsToClose.length > 0) {
    console.log(`\n📤 Step 1: Removing liquidity from ${positionsToClose.length} positions...\n`);
    
    for (const { tokenId, position } of positionsToClose) {
      try {
        console.log(`   Removing liquidity from NFT #${tokenId}...`);
        
        const decreaseParams = {
          tokenId,
          liquidity: position.liquidity,
          amount0Min: 0,
          amount1Min: 0,
          deadline: Math.floor(Date.now() / 1000) + 300
        };
        
        const tx = await positionManager.decreaseLiquidity(decreaseParams, {
          gasLimit: 500000,
          maxPriorityFeePerGas: ethers.utils.parseUnits('30', 'gwei'),
          maxFeePerGas: ethers.utils.parseUnits('100', 'gwei')
        });
        
        console.log(`   Tx: ${tx.hash}`);
        await tx.wait();
        console.log(`   ✅ Liquidity removed\n`);
        successCount++;
        
        // Small delay to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 2000));
        
      } catch (error) {
        console.log(`   ❌ Error: ${error.message}\n`);
        errorCount++;
      }
    }
  }
  
  // Step 2: Collect all fees
  console.log(`\n💰 Step 2: Collecting fees from all positions...\n`);
  
  for (let i = 0; i < balance.toNumber(); i++) {
    const tokenId = await positionManager.tokenOfOwnerByIndex(wallet.address, i);
    
    try {
      const collectParams = {
        tokenId,
        recipient: wallet.address,
        amount0Max: ethers.constants.MaxUint256,
        amount1Max: ethers.constants.MaxUint256
      };
      
      const tx = await positionManager.collect(collectParams, {
        gasLimit: 300000,
        maxPriorityFeePerGas: ethers.utils.parseUnits('30', 'gwei'),
        maxFeePerGas: ethers.utils.parseUnits('100', 'gwei')
      });
      
      console.log(`   NFT #${tokenId}: ${tx.hash}`);
      await tx.wait();
      console.log(`   ✅ Fees collected\n`);
      successCount++;
      
      await new Promise(resolve => setTimeout(resolve, 2000));
      
    } catch (error) {
      // Skip if no fees
      if (!error.message.includes('No fees') && !error.message.includes('execution reverted')) {
        console.log(`   ⚠️  NFT #${tokenId}: ${error.message}\n`);
      }
    }
  }
  
  // Step 3: Burn empty positions
  if (positionsToBurn.length > 0) {
    console.log(`\n🔥 Step 3: Burning ${positionsToBurn.length} empty positions...\n`);
    
    for (const tokenId of positionsToBurn) {
      try {
        const tx = await positionManager.burn(tokenId, {
          gasLimit: 200000,
          maxPriorityFeePerGas: ethers.utils.parseUnits('30', 'gwei'),
          maxFeePerGas: ethers.utils.parseUnits('100', 'gwei')
        });
        
        console.log(`   NFT #${tokenId}: ${tx.hash}`);
        await tx.wait();
        console.log(`   ✅ Burned\n`);
        successCount++;
        
        await new Promise(resolve => setTimeout(resolve, 2000));
        
      } catch (error) {
        console.log(`   ❌ NFT #${tokenId}: ${error.message}\n`);
        errorCount++;
      }
    }
  }
  
  console.log(`\n\n✅ Cleanup complete!`);
  console.log(`   Successful operations: ${successCount}`);
  console.log(`   Errors: ${errorCount}`);
  console.log(`\n💰 Check your wallet for collected tokens!\n`);
}

// Parse command line args
const args = process.argv.slice(2);
const execute = args.includes('--execute');

cleanupPositions(!execute).catch(error => {
  console.error('\n❌ Fatal error:', error.message);
  process.exit(1);
});
