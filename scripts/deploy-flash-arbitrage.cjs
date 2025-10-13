const hre = require("hardhat");
const fs = require('fs');
const path = require('path');

async function main() {
  console.log("\n🚀 Deploying UniswapFlashArbitrage to Polygon...\n");

  // Polygon addresses
  const UNISWAP_ROUTER = "0xE592427A0AEce92De3Edee1F18E0157C05861564"; // Uniswap V3 Router

  // Get deployer
  const [deployer] = await hre.ethers.getSigners();
  console.log("📝 Deploying with account:", deployer.address);
  
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log("💰 Account balance:", hre.ethers.formatEther(balance), "MATIC\n");

  // Deploy contract
  console.log("📦 Deploying UniswapFlashArbitrage...");
  const UniswapFlashArbitrage = await hre.ethers.getContractFactory("UniswapFlashArbitrage");
  const flashArbitrage = await UniswapFlashArbitrage.deploy(UNISWAP_ROUTER);

  await flashArbitrage.waitForDeployment();
  const address = await flashArbitrage.getAddress();

  console.log("✅ UniswapFlashArbitrage deployed to:", address);
  console.log("   Uniswap Router:", UNISWAP_ROUTER);
  console.log("   Owner:", deployer.address);

  // Save deployment info
  const deployment = {
    UniswapFlashArbitrage: address,
    UniswapRouter: UNISWAP_ROUTER,
    Deployer: deployer.address,
    Network: "polygon",
    Timestamp: new Date().toISOString()
  };

  const deploymentsDir = path.join(__dirname, '../deployments');
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir, { recursive: true });
  }

  const filename = `deployment-flash-arbitrage-polygon-${Date.now()}.json`;
  const filepath = path.join(deploymentsDir, filename);
  fs.writeFileSync(filepath, JSON.stringify(deployment, null, 2));

  console.log("\n💾 Deployment info saved to:", filename);
  console.log("\n📋 Add to .env:");
  console.log(`FLASH_ARBITRAGE_CONTRACT_ADDRESS=${address}`);
  console.log("\n✨ Deployment complete!\n");

  // Verify on Polygonscan (optional)
  if (hre.network.name === "polygon") {
    console.log("⏳ Waiting 30 seconds before verification...");
    await new Promise(resolve => setTimeout(resolve, 30000));
    
    try {
      console.log("🔍 Verifying contract on Polygonscan...");
      await hre.run("verify:verify", {
        address: address,
        constructorArguments: [UNISWAP_ROUTER],
      });
      console.log("✅ Contract verified!");
    } catch (error) {
      console.log("⚠️  Verification failed:", error.message);
      console.log("   You can verify manually later");
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
