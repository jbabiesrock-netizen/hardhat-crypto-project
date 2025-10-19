const hre = require("hardhat");
const fs = require('fs');
const path = require('path');

async function main() {
  console.log("🚀 Deploying UniswapFlashLiquidator...\n");

  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  
  const balance = await deployer.getBalance();
  console.log("Account balance:", hre.ethers.utils.formatEther(balance), "MATIC\n");

  if (parseFloat(hre.ethers.utils.formatEther(balance)) < 0.5) {
    console.log("⚠️  Warning: Low balance. Need at least 0.5 MATIC for deployment.");
    console.log("   Continuing anyway...\n");
  }

  // Polygon mainnet addresses
  const AAVE_POOL = "0x794a61358D6845594F94dc1DB02A252b5b4814aD";
  const UNISWAP_ROUTER = "0xE592427A0AEce92De3Edee1F18E0157C05861564";

  console.log("📋 Configuration:");
  console.log("   Aave Pool:", AAVE_POOL);
  console.log("   Uniswap Router:", UNISWAP_ROUTER);
  console.log("");

  const UniswapFlashLiquidator = await hre.ethers.getContractFactory("UniswapFlashLiquidator");
  
  console.log("⏳ Deploying contract...");
  const liquidator = await UniswapFlashLiquidator.deploy(AAVE_POOL, UNISWAP_ROUTER);

  await liquidator.deployed();
  const address = liquidator.address;

  console.log("\n✅ Deployment successful!");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("📍 Contract Address:", address);
  console.log("👤 Owner:", deployer.address);
  console.log("🏦 Aave Pool:", AAVE_POOL);
  console.log("🦄 Uniswap Router:", UNISWAP_ROUTER);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  // Save deployment info
  const deployment = {
    UniswapFlashLiquidator: address,
    Owner: deployer.address,
    AavePool: AAVE_POOL,
    UniswapRouter: UNISWAP_ROUTER,
    Network: hre.network.name,
    Timestamp: new Date().toISOString(),
    DeploymentCost: "~0.5 MATIC"
  };

  const deploymentsDir = path.join(__dirname, '../deployments');
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir, { recursive: true });
  }

  const filename = `flash-liquidator-${hre.network.name}-${Date.now()}.json`;
  const filepath = path.join(deploymentsDir, filename);
  fs.writeFileSync(filepath, JSON.stringify(deployment, null, 2));

  console.log("\n📁 Deployment info saved to:", filename);

  // Update .env instructions
  console.log("\n🎯 Next Steps:");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("1. Add to your .env file:");
  console.log(`   FLASH_LOAN_CONTRACT=${address}`);
  console.log("");
  console.log("2. Test the setup:");
  console.log("   node scripts/test-flash-loan.js");
  console.log("");
  console.log("3. Start hunting for liquidations:");
  console.log("   npm start");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  // Verify on Polygonscan (optional)
  if (hre.network.name === 'polygon') {
    console.log("\n📝 To verify on Polygonscan:");
    console.log(`   npx hardhat verify --network polygon ${address} "${AAVE_POOL}" "${UNISWAP_ROUTER}"`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ Deployment failed:");
    console.error(error);
    process.exit(1);
  });
