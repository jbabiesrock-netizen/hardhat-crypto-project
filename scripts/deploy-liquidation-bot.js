const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  const LiquidationBot = await hre.ethers.getContractFactory("LiquidationBot");
  const liquidationBot = await LiquidationBot.deploy(
    "0x794a61358D6845594F94dc1DB02A252b5b4814aD", // Aave Pool
    "0xE592427A0AEce92De3Edee1F18E0157C05861564" // Uniswap V3 Router
  );
  await liquidationBot.waitForDeployment();
  const address = await liquidationBot.getAddress();
  console.log("LiquidationBot deployed to:", address);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
