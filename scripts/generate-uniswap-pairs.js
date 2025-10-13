#!/usr/bin/env node
const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const { UniswapHelper, getCommonTokens } = require('./uniswap-helper');
require('dotenv').config();

const rpcUrl = process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com';

async function generateAllValidPairs() {
  console.log('🚀 Generating all valid Uniswap trading pairs...\n');
  
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const uniswap = new UniswapHelper(provider);
  const commonTokens = getCommonTokens();
  const tokenList = Object.entries(commonTokens);
  
  const validPairs = [];
  let checked = 0;
  const total = tokenList.length * (tokenList.length - 1);

  console.log(`📊 Checking ${total} possible pairs...\n`);

  for (let i = 0; i < tokenList.length; i++) {
    for (let j = 0; j < tokenList.length; j++) {
      if (i === j) continue;

      const [collateralSymbol, collateralAddress] = tokenList[i];
      const [debtSymbol, debtAddress] = tokenList[j];

      checked++;
      process.stdout.write(`\rProgress: ${checked}/${total} (${validPairs.length} valid pairs found)`);

      try {
        const pool = await uniswap.findBestPool(collateralAddress, debtAddress);
        
        if (pool && pool.liquidity > 0n) {
          validPairs.push({
            collateralAsset: collateralAddress,
            collateralSymbol,
            debtAsset: debtAddress,
            debtSymbol,
            pool: pool.address,
            fee: pool.fee,
            liquidity: pool.liquidity.toString()
          });
        }
      } catch (error) {
        // Pool doesn't exist, continue
      }

      // Small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 150));
    }
  }

  console.log('\n\n' + '='.repeat(60));
  console.log(`✅ Found ${validPairs.length} valid trading pairs`);
  console.log('='.repeat(60));

  // Save to file
  const outputFile = path.join(__dirname, 'valid-uniswap-pairs.json');
  fs.writeFileSync(outputFile, JSON.stringify(validPairs, null, 2));
  console.log(`\n💾 Saved to ${outputFile}`);

  // Print summary
  console.log('\n📋 Summary by token:');
  const tokenCounts = {};
  validPairs.forEach(pair => {
    tokenCounts[pair.collateralSymbol] = (tokenCounts[pair.collateralSymbol] || 0) + 1;
  });

  Object.entries(tokenCounts)
    .sort((a, b) => b[1] - a[1])
    .forEach(([symbol, count]) => {
      console.log(`  ${symbol}: ${count} pairs`);
    });

  // Print some examples
  console.log('\n🔍 Sample pairs:');
  validPairs.slice(0, 10).forEach(pair => {
    console.log(`  ${pair.collateralSymbol} → ${pair.debtSymbol} (Fee: ${pair.fee / 10000}%)`);
  });

  console.log('\n🎉 Done! Use these pairs for liquidation targets.');
}

if (require.main === module) {
  generateAllValidPairs()
    .then(() => process.exit(0))
    .catch(error => {
      console.error('\n❌ Error:', error);
      process.exit(1);
    });
}

module.exports = { generateAllValidPairs };
