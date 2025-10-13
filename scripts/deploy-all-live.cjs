const hre = require("hardhat");

async function main() {
    // Get signers and network
    const [deployer] = await hre.ethers.getSigners();
    console.log("=== DEPLOY SCRIPT ===");
    console.log("Deploying contracts with account:", deployer.address);
    console.log("Network:", hre.network.name);

    // Network-specific addresses (Aave V3 Pool & Uniswap V3 Router)
    let aavePoolAddress, uniswapRouterAddress;
    if (hre.network.name === "hardhat") {
        // Local hardhat: Use mock addresses for testing
        console.log("LOCAL MODE: Using mock addresses for testing (update if you have deployed mocks)");
        aavePoolAddress = "0x5FbDB2315678afecb367f032d93F642f64180aa3";  // Mock Aave Pool (Hardhat default test)
        uniswapRouterAddress = "0xE592427A0AEce92De3Edee1F18E0157C05861564";  // Uniswap Router (works on fork)
    } else if (hre.network.name === "polygon") {
        // Live Polygon Mainnet
        console.log("LIVE MODE: Polygon Mainnet - CAUTION: REAL FUNDS!");
        aavePoolAddress = "0x794a61358D6845594F94dc1DB02A252b5b4814aD";  // Real Aave V3 Pool (Polygon)
        uniswapRouterAddress = "0xE592427A0AEce92De3Edee1F18E0157C05861564";  // Real Uniswap V3 SwapRouter (Polygon)
    } else {
        throw new Error("Unsupported network: " + hre.network.name + ". Use 'hardhat' or 'polygon'.");
    }

    // FIXED: Balance check with await and provider fallback (ethers v6 compatible)
    console.log("Checking account balance...");
    const balance = await hre.ethers.provider.getBalance(deployer.address);  // Reliable v6 method
    const balanceEth = hre.ethers.utils.formatEther(balance);
    console.log("Account balance:", balanceEth, "ETH/MATIC");
    if (parseFloat(balanceEth) < 0.01) {
        throw new Error("Low balance! Need at least 0.01 MATIC/ETH for gas.");
    }

    // Deploy LiquidationBot with constructor args
    console.log("\nDeploying LiquidationBot...");
    console.log("Aave Pool Address:", aavePoolAddress);
    console.log("Uniswap Router Address:", uniswapRouterAddress);
    const LiquidationBot = await hre.ethers.getContractFactory("LiquidationBot");
    const bot = await LiquidationBot.deploy(aavePoolAddress, uniswapRouterAddress);  // 2 args: Fixed

    console.log("Transaction pending...");
    await bot.waitForDeployment();  // Wait for confirmation (v6: waitForDeployment)
    const botAddress = await bot.getAddress();  // v6: getAddress()
    console.log("LiquidationBot deployed to:", botAddress);

    // Verify deployment (optional: run on PolygonScan for live)
    if (hre.network.name === "polygon") {
        console.log("\nVerify on PolygonScan: https://polygonscan.com/address/" + botAddress);
        console.log("Transaction: https://polygonscan.com/tx/" + (await bot.deploymentTransaction()).hash);
    }

    // Save addresses to file (for bots)
    const fs = require("fs");
    fs.writeFileSync("deployed-addresses.json", JSON.stringify({
        LiquidationBot: botAddress,
        AavePool: aavePoolAddress,
        UniswapRouter: uniswapRouterAddress,
        Deployer: deployer.address,
        Network: hre.network.name
    }, null, 2));
    console.log("\nAddresses saved to deployed-addresses.json");
    console.log("=== DEPLOY COMPLETE! ===");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });

