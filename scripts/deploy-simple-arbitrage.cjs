const hre = require("hardhat");
const fs = require('fs');
const path = require('path');

async function main() {
  console.log("\n🚀 Deploying SimpleArbitrage to Polygon...\n");

  // Get deployer
  const [deployer] = await hre.ethers.getSigners();
  console.log("📝 Deploying with account:", deployer.address);
  
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log("💰 Account balance:", hre.ethers.utils.formatEther(balance), "MATIC\n");

  // Deploy contract
  console.log("📦 Deploying SimpleArbitrage...");
  const SimpleArbitrage = await hre.ethers.getContractFactory("SimpleArbitrage");
  const arbitrage = await SimpleArbitrage.deploy();

  await arbitrage.deployed();
  const address = arbitrage.address;

  console.log("✅ SimpleArbitrage deployed to:", address);
  console.log("   Owner:", deployer.address);

  // Verify ownership
  const owner = await arbitrage.owner();
  console.log("   Contract owner:", owner);
  console.log("   Owner matches deployer:", owner.toLowerCase() === deployer.address.toLowerCase() ? "✅ YES" : "❌ NO");

  // Save deployment info
  const deployment = {
    SimpleArbitrage: address,
    Deployer: deployer.address,
    Network: hre.network.name,
    Timestamp: new Date().toISOString()
  };

  const deploymentsDir = path.join(__dirname, '../deployments');
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir, { recursive: true });
  }

  const filename = `deployment-simple-arbitrage-${hre.network.name}-${Date.now()}.json`;
  const filepath = path.join(deploymentsDir, filename);
  fs.writeFileSync(filepath, JSON.stringify(deployment, null, 2));

  console.log("\n💾 Deployment info saved to:", filename);
  console.log("\n📋 Add to .env:");
  console.log(`ARBITRAGE_CONTRACT_ADDRESS=${address}`);
  console.log("\n✨ Deployment complete!\n");

  // Verify on Polygonscan (optional)
  if (hre.network.name === "polygon" || hre.network.name === "polygon_amoy") {
    console.log("⏳ Waiting 30 seconds before verification...");
    await new Promise(resolve => setTimeout(resolve, 30000));
    
    try {
      console.log("🔍 Verifying contract on Polygonscan...");
      await hre.run("verify:verify", {
        address: address,
        constructorArguments: [],
      });
      console.log("✅ Contract verified!");
    } catch (error) {
      console.log("⚠️  Verification failed:", error.message);
      console.log("   You can verify manually later with:");
      console.log(`   npx hardhat verify --network ${hre.network.name} ${address}`);
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Deployment failed:", error);
    process.exit(1);
  });
