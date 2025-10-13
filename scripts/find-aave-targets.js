#!/usr/bin/env node
const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Use native fetch (Node 18+) with fallback to node-fetch v2
let fetch;
if (typeof globalThis.fetch === 'function') {
  fetch = globalThis.fetch;
} else {
  fetch = require('node-fetch');
}

const config = {
  rpcUrl: process.env.POLYGON_RPC_URL || '=https://polygon-mainnet.g.alchemy.com/v2/zguPDVMblUQjXxInRol-0',
  privateKey: process.env.LIQUIDATION_BOT_PRIVATE_KEY || process.env.PRIVATE_KEY || '',
  aaveSubgraphUrl: process.env.AAVE_SUBGRAPH_URL || 'https://api.studio.thegraph.com/query/118903ccbdcf947ea6907de199dcc611/aave-v3-polygon/v0.0.1',
  contracts: {
    aavePool: process.env.AAVE_POOL_ADDRESS || '0x794a61358D6845594F94dc1DB02A252b5b4814aD',
    aaveOracle: '0xb023e699F5a33916Ea823A16485e259257cA8Bd1', // Aave V3 Oracle on Polygon
    liquidationBot: process.env.LIQUIDATION_CONTRACT_ADDRESS || '0x0B0b2cBa8F9907b5Db80C92cda8905Ed627ff4b8'
  },
  healthFactorThreshold: parseFloat(process.env.HEALTH_FACTOR_THRESHOLD || '0.99'),
  minDebtUSD: parseFloat(process.env.MIN_DEBT_USD || '100'),
  outputFile: path.join(__dirname, 'liquidation-targets.json'),
  useOnChainScanning: process.env.USE_ON_CHAIN_SCANNING === 'true' || 'true',
  blockRangeLimit: parseInt(process.env.BLOCK_RANGE_LIMIT) ||'1000', // Enforce Alchemy free tier max
  totalBlocksToScan: parseInt(process.env.TOTAL_BLOCKS_TO_SCAN) ||'2000',
  dryRun: process.env.DRY_RUN !== 'false' || 'false'
};

const AAVE_POOL_ABI = [
  "function getUserAccountData(address user) view returns (uint256 totalCollateralBase, uint256 totalDebtBase, uint256 availableBorrowsBase, uint256 currentLiquidationThreshold, uint256 ltv, uint256 healthFactor)",
  "function getUserConfiguration(address user) view returns (uint256)",
  "function getReservesList() view returns (address[])",
  "event Borrow(address indexed reserve, address user, address indexed onBehalfOf, uint256 amount, uint8 interestRateMode, uint256 borrowRate, uint16 indexed referralCode)",
  "event Supply(address indexed reserve, address user, address indexed onBehalfOf, uint256 amount, uint16 indexed referralCode)"
];

const LIQUIDATION_BOT_ABI = [
  "function notifyOpportunity(address user, address collateralAsset, address debtAsset, uint256 healthFactor, uint256 potentialProfit) external"
];

// GraphQL query for Aave V3 Polygon
const SUBGRAPH_QUERY = `
  query GetBorrowers($first: Int!, $skip: Int!) {
    users(
      first: $first
      skip: $skip
      where: { borrowedReservesCount_gt: 0 }
      orderBy: id
      orderDirection: desc
    ) {
      id
      healthFactor
      totalCollateralBase
      totalDebtBase
      reserves {
        currentATokenBalance
        currentTotalDebt
        reserve {
          symbol
          underlyingAsset
        }
      }
    }
  }
`;

async function queryAaveSubgraph() {
  console.log('🔍 Querying Aave subgraph for positions...');
  
  try {
    let allUsers = [];
    let skip = 0;
    const first = 100;
    let hasMore = true;

    while (hasMore) {
      const response = await fetch(config.aaveSubgraphUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: SUBGRAPH_QUERY,
          variables: { first, skip }
        })
      });

      const data = await response.json();
      
      if (data.errors) {
        console.error('❌ Subgraph query error:', data.errors[0]?.message || JSON.stringify(data.errors));
        return null;
      }

      if (!data.data || !data.data.users || data.data.users.length === 0) {
        hasMore = false;
        break;
      }

      allUsers = allUsers.concat(data.data.users);
      skip += first;
      console.log(`  Fetched ${data.data.users.length} users (total: ${allUsers.length})`);

      hasMore = data.data.users.length === first;
      await new Promise(resolve => setTimeout(resolve, 500)); // Rate limit
    }

    // Client-side filter for risky positions (HF < threshold, debt > min)
    const riskyUsers = allUsers.filter(user => {
      const hf = parseFloat(user.healthFactor || '1e18') / 1e18; // Ray to float
      const debtUSD = parseFloat(user.totalDebtBase || '0') / 1e8; // Approx USD
      return hf < config.healthFactorThreshold && debtUSD > config.minDebtUSD;
    });

    console.log(`✅ Found ${allUsers.length} users with borrows; ${riskyUsers.length} potentially risky`);
    return { all: allUsers, risky: riskyUsers };
  } catch (error) {
    console.error('❌ Error querying subgraph:', error.message);
    console.log('💡 Update AAVE_SUBGRAPH_URL with The Graph Studio endpoint for better results.');
    return null;
  }
}

async function scanOnChainForBorrowers(provider) {
  console.log('🔍 Scanning on-chain for borrowers via events...');
  
  try {
    const aavePool = new ethers.Contract(
      config.contracts.aavePool,
      AAVE_POOL_ABI,
      provider
    );

    const currentBlock = await provider.getBlockNumber();
    const fromBlock = Math.max(0, currentBlock - config.totalBlocksToScan);
    
    console.log(`📊 Scanning blocks ${fromBlock} to ${currentBlock}`);
    console.log(`📦 Using chunks of ${config.blockRangeLimit} blocks (Alchemy limit: 10)`);

    const borrowers = new Set();
    let totalEvents = 0;

    // Enforce max chunk size (Alchemy free: 10 blocks)
    const effectiveChunk = Math.min(config.blockRangeLimit, 10);

    for (let start = fromBlock; start < currentBlock; start += effectiveChunk) {
      const end = Math.min(start + effectiveChunk - 1, currentBlock);
      
      try {
        console.log(`  Scanning ${start} to ${end}...`);
        
        const borrowFilter = aavePool.filters.Borrow();
        const borrowEvents = await aavePool.queryFilter(borrowFilter, start, end);
        
        borrowEvents.forEach(event => {
          const user = event.args.onBehalfOf || event.args.user;
          if (user) borrowers.add(user);
        });
        
        totalEvents += borrowEvents.length;
        console.log(`    Found ${borrowEvents.length} borrow events (${borrowers.size} unique borrowers so far)`);
        
        await new Promise(resolve => setTimeout(resolve, 1000)); // Delay
        
      } catch (chunkError) {
        console.error(`    ⚠️ Error in chunk ${start}-${end}: ${chunkError.message}`);
        // Already small chunks—no retry needed
      }
    }

    console.log(`\n✅ Scan complete!`);
    console.log(`  Total events: ${totalEvents}`);
    console.log(`  Unique borrowers: ${borrowers.size}`);

    return Array.from(borrowers);
  } catch (error) {
    console.error('❌ Error scanning on-chain:', error.message);
    return [];
  }
}

async function getReservesForUser(provider, userAddress) {
  try {
    const aavePool = new ethers.Contract(
      config.contracts.aavePool,
      AAVE_POOL_ABI,
      provider
    );

    const userConfig = await aavePool.getUserConfiguration(userAddress);
    const reservesList = await aavePool.getReservesList();
    
    const targets = [];
    for (let i = 0; i < reservesList.length; i++) {
      const isUsedAsCollateral = (userConfig & (1n << BigInt(i * 2))) > 0n;
      const isBorrowed = (userConfig & (1n << BigInt(i * 2 + 1))) > 0n;
      if (isUsedAsCollateral && isBorrowed) {
        targets.push({
          borrower: userAddress,
          collateralAsset: reservesList[i],
          debtAsset: reservesList[i] // Simplified; pair with actual debt in production
        });
      }
    }

    // Fallback to common pairs from .env if no real positions
    if (targets.length === 0) {
      const commonCollateral = process.env.WETH_ADDRESS || '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270';
      const commonDebt = process.env.USDT_ADDRESS || '0xc2132D05D31c914a87C6611C10748AEb04B58e8F';
      targets.push({
        borrower: userAddress,
        collateralAsset: commonCollateral,
        debtAsset: commonDebt
      });
    }

    return targets;
  } catch (error) {
    console.error(`Error getting reserves for ${userAddress}:`, error.message);
    return [];
  }
}

async function checkHealthFactor(provider, userAddress) {
  try {
    const aavePool = new ethers.Contract(
      config.contracts.aavePool,
      AAVE_POOL_ABI,
      provider
    );

    const accountData = await aavePool.getUserAccountData(userAddress);
    
    // Skip users with no debt
    if (accountData.totalDebtBase.toString() === '0') {
      return null;
    }

    // Skip tiny debts (assuming 8 decimals for base units)
    if (parseFloat(ethers.formatUnits(accountData.totalDebtBase, 8)) < config.minDebtUSD) {
      return null;
    }

    const healthFactor = parseFloat(ethers.formatUnits(accountData.healthFactor, 18));

    return {
      totalCollateralBase: accountData.totalCollateralBase,
      totalDebtBase: accountData.totalDebtBase,
      healthFactor: accountData.healthFactor,
      healthFactorFloat: healthFactor,
      canLiquidate: healthFactor < config.healthFactorThreshold
    };
  } catch (error) {
    // User likely has no position
    return null;
  }
}

async function notifyContractOfOpportunity(wallet, target, healthFactor, potentialProfit) {
  if (config.dryRun) {
    console.log(`  🧪 Dry-run: Would notify for ${target.borrower.substring(0, 10)}...`);
    return true;
  }

  try {
    // Check wallet balance (simple gas check)
    const balance = await wallet.getBalance();
    if (balance < ethers.parseEther('0.001')) {
      console.error(`  ❌ Wallet balance too low: ${ethers.formatEther(balance)} MATIC`);
      return false;
    }

    const liquidationBot = new ethers.Contract(
      config.contracts.liquidationBot,
      LIQUIDATION_BOT_ABI,
      wallet
    );

    console.log(`📢 Notifying contract: ${target.borrower.substring(0, 10)}...`);
    
    // Estimate gas
    const gasEstimate = await liquidationBot.notifyOpportunity.estimateGas(
      target.borrower,
      target.collateralAsset,
      target.debtAsset,
      healthFactor,
      potentialProfit
    );

    const tx = await liquidationBot.notifyOpportunity(
      target.borrower,
      target.collateralAsset,
      target.debtAsset,
      healthFactor,
      potentialProfit,
      {
        gasLimit: gasEstimate * 120n / 100n // 20% buffer
      }
    );

    console.log(`  ⏳ TX: ${tx.hash}`);
    await tx.wait();
    console.log(`  ✅ Notified`);
    return true;
  } catch (error) {
    console.error(`  ❌ Error:`, error.message.split('\n')[0]);
    return false;
  }
}

async function findAndSaveLiquidationTargets() {
  console.log('🚀 Starting Aave liquidation target finder...\n');

  if (!config.privateKey) {
    console.error('❌ PRIVATE_KEY or LIQUIDATION_BOT_PRIVATE_KEY not set in .env');
    return;
  }

  const provider = new ethers.JsonRpcProvider(config.rpcUrl);
  const wallet = new ethers.Wallet(config.privateKey, provider);

  let userAddresses = [];
  let preFilteredRisky = []; // From subgraph

  // Try subgraph first
  if (!config.useOnChainScanning) {
    const subgraphData = await queryAaveSubgraph();
    if (subgraphData) {
      userAddresses = subgraphData.all.map(u => u.id);
      preFilteredRisky = subgraphData.risky;
      if (preFilteredRisky.length > 0) {
        console.log(`  🎯 Pre-filtered ${preFilteredRisky.length} potentially risky positions from subgraph`);
      }
    } else {
      console.log('⚠️ Subgraph unavailable, switching to on-chain scanning');
      config.useOnChainScanning = true;
    }
  }

  // On-chain scanning fallback
  if (config.useOnChainScanning) {
    console.log('🔄 Attempting on-chain event scanning...\n');
    userAddresses = await scanOnChainForBorrowers(provider);
    
    if (userAddresses.length === 0) {
      console.log('\n⚠️ Event scanning found no addresses');
      console.log('📋 Loading from existing targets file if available...\n');
      
      if (fs.existsSync(config.outputFile)) {
        try {
          const previousTargets = JSON.parse(fs.readFileSync(config.outputFile, 'utf8'));
          userAddresses = [...new Set(previousTargets.map(t => t.borrower))]; // Dedup
          console.log(`✅ Loaded ${userAddresses.length} unique addresses from previous scan`);
        } catch (err) {
          console.log('⚠️ Could not load previous targets');
        }
      }
    }
  }

  if (userAddresses.length === 0) {
    console.log('\n💡 TIP: To find borrowers, you can:');
    console.log('  1. Use a better RPC provider (your Alchemy is good!)');
    console.log('  2. Get The Graph API key for higher subgraph limits');
    console.log('  3. Manually add addresses to liquidation-targets.json');
    console.log('  4. Use Aave UI to find positions and add their addresses\n');
    return;
  }

  const riskyTargets = [];
  
  console.log(`\n📊 Checking ${userAddresses.length} addresses for liquidation opportunities...\n`);
  
  let checked = 0;
  let found = 0;

  // Main loop - ensure 'continue' is inside for-of
  for (const userAddress of userAddresses) {
    checked++;
    
    if (checked % 10 === 0) {
      console.log(`Progress: ${checked}/${userAddresses.length} checked, ${found} opportunities found`);
    }

    // If from subgraph and already risky, use subgraph data
    let accountData = null;
    let healthFactorFloat = null;
    const subgraphUser = preFilteredRisky.find(u => u.id.toLowerCase() === userAddress.toLowerCase());
    if (subgraphUser) {
      healthFactorFloat = parseFloat(subgraphUser.healthFactor || '1');
      accountData = {
        totalCollateralBase: BigInt(subgraphUser.totalCollateralBase || 0),
        totalDebtBase: BigInt(subgraphUser.totalDebtBase || 0),
        healthFactor: ethers.parseUnits(subgraphUser.healthFactor || '1', 18),
        healthFactorFloat,
        canLiquidate: healthFactorFloat < config.healthFactorThreshold
      };
    } else {
      // On-chain check
      accountData = await checkHealthFactor(provider, userAddress);
      if (accountData) {
        healthFactorFloat = accountData.healthFactorFloat;
      }
    }
    
    if (!accountData || !accountData.canLiquidate) continue;  // Safe inside for-loop

    found++;
    console.log(`\n⚠️ OPPORTUNITY FOUND!`);
    console.log(`  Address: ${userAddress}`);
    console.log(`  Health Factor: ${healthFactorFloat.toFixed(4)}`);
    console.log(`  Collateral: ${ethers.formatUnits(accountData.totalCollateralBase, 8)} USD`);
    console.log(`  Debt: ${ethers.formatUnits(accountData.totalDebtBase, 8)} USD`);
    
    const targets = await getReservesForUser(provider, userAddress);
    
    for (const target of targets) {
      target.healthFactor = healthFactorFloat;
      target.estimatedProfit = accountData.totalDebtBase / 20n; // ~5% profit estimate (BigInt)
      target.timestamp = new Date().toISOString(); // For tracking
      riskyTargets.push(target);
      
      await notifyContractOfOpportunity(
        wallet,
        target,
        accountData.healthFactor,
        target.estimatedProfit
      );
      
      await new Promise(resolve => setTimeout(resolve, 1000)); // Delay between notifications
    }

    // Rate limiting between users
    await new Promise(resolve => setTimeout(resolve, 200));
  }

  console.log(`\n${'='.repeat(60)}`);
  console.log(`📊 Scan Complete`);
  console.log(`  Addresses checked: ${checked}`);
  console.log(`  Opportunities found: ${found}`);
  console.log('='.repeat(60));

  if (riskyTargets.length > 0) {
    console.log(`\n💾 Saving ${riskyTargets.length} targets to ${config.outputFile}`);
    fs.writeFileSync(config.outputFile, JSON.stringify(riskyTargets, null, 2));
    console.log('✅ Targets saved successfully');
  } else {
    console.log('\n✅ No at-risk positions found (this is normal - most positions are healthy)');
  }

  console.log('\n🎉 Done!');
}

if (require.main === module) {
  findAndSaveLiquidationTargets()
    .then(() => process.exit(0))
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

module.exports = { findAndSaveLiquidationTargets, scanOnChainForBorrowers, checkHealthFactor };
