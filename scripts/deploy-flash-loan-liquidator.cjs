#!/usr/bin/env node
const hre = require('hardhat');
const fs = require('fs');
const path = require('path');

const POLYGON_ADDRESSES = {
  aavePool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD',
  uniswapRouter: '0xE592427A0AEce92De3Edee1F18E0157C05861564'
};

async function main() {
  console.log('Deploying UniswapFlashLiquidator to Polygon...');

  const [deployer] = await hre.ethers.getSigners();
  console.log(`Deploying with account: ${deployer.address}`);

  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log(`Account balance: ${hre.ethers.utils.formatEther(balance)} MATIC`);

  const UniswapFlashLiquidator = await hre.ethers.getContractFactory('UniswapFlashLiquidator');
  
  console.log('Deploying contract...');
  const flashLiquidator = await UniswapFlashLiquidator.deploy(
    POLYGON_ADDRESSES.aavePool,
    POLYGON_ADDRESSES.uniswapRouter
  );

  await flashLiquidator.waitForDeployment();
  const address = await flashLiquidator.getAddress();

  console.log(`UniswapFlashLiquidator deployed to: ${address}`);

  const deployment = {
    UniswapFlashLiquidator: address,
    AavePool: POLYGON_ADDRESSES.aavePool,
    UniswapRouter: POLYGON_ADDRESSES.uniswapRouter,
    Deployer: deployer.address,
    Network: hre.network.name,
    Timestamp: new Date().toISOString()
  };

  const deploymentsDir = path.join(__dirname, '..', 'deployments');
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir, { recursive: true });
  }

  const filename = `deployment-uniswap-flash-${hre.network.name}-${Date.now()}.json`;
  const filepath = path.join(deploymentsDir, filename);
  fs.writeFileSync(filepath, JSON.stringify(deployment, null, 2));

  console.log(`Deployment info saved to: ${filepath}`);
  console.log('\nAdd this to your .env file:');
  console.log(`FLASH_LOAN_LIQUIDATOR_ADDRESS=${address}`);

  if (hre.network.name === 'polygon') {
    console.log('\nVerifying contract on Polygonscan...');
    try {
      await hre.run('verify:verify', {
        address: address,
        constructorArguments: [
          POLYGON_ADDRESSES.aavePool,
          POLYGON_ADDRESSES.uniswapRouter
        ]
      });
      console.log('Contract verified successfully');
    } catch (error) {
      console.log('Verification error:', error.message);
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
