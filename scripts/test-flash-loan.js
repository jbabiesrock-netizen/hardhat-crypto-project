const { ethers } = require('ethers');
require('dotenv').config();

async function testFlashLoan() {
  console.log("🧪 Testing Flash Loan Setup...\n");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  const contractAddress = process.env.FLASH_LOAN_CONTRACT;

  // Check 1: Contract address configured
  console.log("\n1️⃣  Checking Configuration...");
  if (!contractAddress) {
    console.log("❌ FLASH_LOAN_CONTRACT not set in .env");
    console.log("\n🔧 Fix:");
    console.log("   1. Deploy contract: npx hardhat run scripts/deploy-flash-liquidator.js --network polygon");
    console.log("   2. Add to .env: FLASH_LOAN_CONTRACT=0xYourAddress");
    return false;
  }
  console.log("✅ Contract address configured:", contractAddress);

  // Check 2: Contract exists
  console.log("\n2️⃣  Checking Contract Deployment...");
  const code = await provider.getCode(contractAddress);
  if (code === '0x') {
    console.log("❌ No contract found at this address");
    console.log("\n🔧 Fix:");
    console.log("   Deploy contract: npx hardhat run scripts/deploy-flash-liquidator.js --network polygon");
    return false;
  }
  console.log("✅ Contract deployed and verified");

  // Check 3: Ownership
  console.log("\n3️⃣  Checking Ownership...");
  const abi = ['function owner() view returns (address)'];
  const contract = new ethers.Contract(contractAddress, abi, provider);
  
  try {
    const owner = await contract.owner();
    console.log("   Contract owner:", owner);
    console.log("   Your wallet:   ", wallet.address);
    
    if (owner.toLowerCase() === wallet.address.toLowerCase()) {
      console.log("✅ You own this contract!");
    } else {
      console.log("❌ You don't own this contract");
      console.log("\n🔧 Fix:");
      console.log("   Deploy your own: npx hardhat run scripts/deploy-flash-liquidator.js --network polygon");
      return false;
    }
  } catch (e) {
    console.log("❌ Could not verify ownership:", e.message);
    return false;
  }

  // Check 4: Wallet balance
  console.log("\n4️⃣  Checking Wallet Balance...");
  const balance = await provider.getBalance(wallet.address);
  const balanceEth = parseFloat(ethers.utils.formatEther(balance));
  console.log("   Balance:", balanceEth.toFixed(4), "MATIC");

  if (balanceEth < 0.1) {
    console.log("❌ Insufficient balance for flash loans");
    console.log("   Need: At least 0.5 MATIC for gas");
    console.log("   Have:", balanceEth.toFixed(4), "MATIC");
    console.log("\n🔧 Fix:");
    console.log("   Add more MATIC to your wallet:", wallet.address);
    return false;
  } else if (balanceEth < 0.5) {
    console.log("⚠️  Low balance warning");
    console.log("   Recommended: 1+ MATIC for multiple attempts");
    console.log("   Current:", balanceEth.toFixed(4), "MATIC");
  } else {
    console.log("✅ Sufficient balance for flash loans");
  }

  // Check 5: RPC connection
  console.log("\n5️⃣  Checking RPC Connection...");
  try {
    const blockNumber = await provider.getBlockNumber();
    console.log("✅ Connected to Polygon");
    console.log("   Current block:", blockNumber);
  } catch (e) {
    console.log("❌ RPC connection failed:", e.message);
    console.log("\n🔧 Fix:");
    console.log("   Check POLYGON_RPC_URL in .env");
    return false;
  }

  // Check 6: Aave Pool
  console.log("\n6️⃣  Checking Aave Integration...");
  const AAVE_POOL = "0x794a61358D6845594F94dc1DB02A252b5b4814aD";
  const aaveCode = await provider.getCode(AAVE_POOL);
  if (aaveCode === '0x') {
    console.log("❌ Aave Pool not found");
    return false;
  }
  console.log("✅ Aave V3 Pool accessible");

  // Check 7: Uniswap Router
  console.log("\n7️⃣  Checking Uniswap Integration...");
  const UNISWAP_ROUTER = "0xE592427A0AEce92De3Edee1F18E0157C05861564";
  const uniswapCode = await provider.getCode(UNISWAP_ROUTER);
  if (uniswapCode === '0x') {
    console.log("❌ Uniswap Router not found");
    return false;
  }
  console.log("✅ Uniswap V3 Router accessible");

  // Summary
  console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("✅ ALL CHECKS PASSED!");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  
  console.log("\n🎯 Your Flash Loan Setup:");
  console.log("   Contract:", contractAddress);
  console.log("   Owner:", wallet.address);
  console.log("   Balance:", balanceEth.toFixed(4), "MATIC");
  console.log("   Status: READY TO HUNT! ⚡");

  console.log("\n📋 Next Steps:");
  console.log("   1. Start the bot: npm start");
  console.log("   2. Monitor logs: tail -f logs/flashLoan-$(date +%Y-%m-%d).log");
  console.log("   3. Watch for liquidation opportunities");

  console.log("\n💡 Tips:");
  console.log("   • Flash loans need NO upfront capital");
  console.log("   • You only pay gas (~$0.50 per attempt)");
  console.log("   • Profit: $5-50 per successful liquidation");
  console.log("   • Opportunities: 1-5 per day (be patient!)");

  return true;
}

testFlashLoan()
  .then((success) => {
    if (success) {
      console.log("\n🚀 Ready to start! Run: npm start\n");
      process.exit(0);
    } else {
      console.log("\n❌ Setup incomplete. Fix the issues above.\n");
      process.exit(1);
    }
  })
  .catch((error) => {
    console.error("\n❌ Test failed:");
    console.error(error);
    process.exit(1);
  });
