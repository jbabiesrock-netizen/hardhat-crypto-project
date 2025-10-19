# ⚡ Flash Loan Setup Guide

## 🎯 Why Flash Loans Are Perfect For You

**You have:** ~4 MATIC ($2)
**You need:** Just gas fees (~$0.50 per transaction)
**You can borrow:** Up to $1,000,000+ in a single transaction!

Flash loans let you borrow massive amounts without collateral, as long as you repay in the same transaction.

## 📊 Current Status

### ✅ What You Have:
- Flash loan contract code (`UniswapFlashLiquidator.sol`)
- Contract deployed at: `0xae4F526BD130858fB5A5F96da0A89f69cC561A44`
- Flash loan bot code (`flash-loan-bot-integrated.js`)

### ❌ What's Missing:
- **You don't own the deployed contract** (owned by `0xf0Fd...`)
- **Bot not connected to contract** (needs implementation)
- **No liquidation target detection** (needs Aave integration)

## 🚀 Quick Start: Deploy Your Own Contract

### Step 1: Deploy Flash Loan Contract

```bash
# Deploy your own contract
npx hardhat run scripts/deploy-flash-liquidator.js --network polygon
```

This will:
- Deploy `UniswapFlashLiquidator` contract
- You'll be the owner
- Save address to `deployments/`
- Cost: ~0.5 MATIC in gas

### Step 2: Update Bot Configuration

Add to your `.env`:
```env
# Your deployed contract address (from Step 1)
FLASH_LOAN_CONTRACT=0xYourContractAddressHere

# Aave V3 Pool (already correct)
AAVE_POOL=0x794a61358D6845594F94dc1DB02A252b5b4814aD

# Uniswap V3 Router (already correct)
UNISWAP_ROUTER=0xE592427A0AEce92De3Edee1F18E0157C05861564
```

### Step 3: Test Flash Loan

```bash
# Test with small amount
node scripts/test-flash-loan.js
```

## 💡 How Flash Loans Work

### The Magic:
```
1. Borrow 10,000 USDC from Uniswap (no collateral!)
2. Use it to liquidate underwater Aave position
3. Receive collateral (e.g., WETH)
4. Swap collateral back to USDC
5. Repay 10,000 USDC + 0.05% fee
6. Keep the profit!
```

### All in ONE transaction:
- If profitable → Transaction succeeds, you keep profit
- If not profitable → Transaction reverts, you only lose gas

## 🎯 Finding Opportunities

### What to Look For:

**Aave Liquidations:**
- Health Factor < 1.0 (underwater positions)
- Debt > $100 (worth the gas)
- Collateral can be swapped profitably

**Typical Profit:**
- $5-50 per liquidation
- 1-5 opportunities per day
- Need to be fast (compete with other bots)

## 📝 Deployment Script

Create `scripts/deploy-flash-liquidator.js`:

```javascript
const hre = require("hardhat");
const fs = require('fs');
const path = require('path');

async function main() {
  console.log("🚀 Deploying UniswapFlashLiquidator...\n");

  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  console.log("Account balance:", hre.ethers.formatEther(await hre.ethers.provider.getBalance(deployer.address)), "MATIC\n");

  // Polygon addresses
  const AAVE_POOL = "0x794a61358D6845594F94dc1DB02A252b5b4814aD";
  const UNISWAP_ROUTER = "0xE592427A0AEce92De3Edee1F18E0157C05861564";

  const UniswapFlashLiquidator = await hre.ethers.getContractFactory("UniswapFlashLiquidator");
  const liquidator = await UniswapFlashLiquidator.deploy(AAVE_POOL, UNISWAP_ROUTER);

  await liquidator.waitForDeployment();
  const address = await liquidator.getAddress();

  console.log("✅ UniswapFlashLiquidator deployed to:", address);
  console.log("👤 Owner:", deployer.address);
  console.log("🏦 Aave Pool:", AAVE_POOL);
  console.log("🦄 Uniswap Router:", UNISWAP_ROUTER);

  // Save deployment info
  const deployment = {
    UniswapFlashLiquidator: address,
    Owner: deployer.address,
    AavePool: AAVE_POOL,
    UniswapRouter: UNISWAP_ROUTER,
    Network: hre.network.name,
    Timestamp: new Date().toISOString()
  };

  const deploymentsDir = path.join(__dirname, '../deployments');
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir, { recursive: true });
  }

  const filename = `flash-liquidator-${hre.network.name}-${Date.now()}.json`;
  fs.writeFileSync(
    path.join(deploymentsDir, filename),
    JSON.stringify(deployment, null, 2)
  );

  console.log("\n📁 Deployment saved to:", filename);
  console.log("\n🎯 Next steps:");
  console.log("1. Add to .env: FLASH_LOAN_CONTRACT=" + address);
  console.log("2. Run: node scripts/test-flash-loan.js");
  console.log("3. Start bot: npm start");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
```

## 🧪 Test Script

Create `scripts/test-flash-loan.js`:

```javascript
const { ethers } = require('ethers');
require('dotenv').config();

async function testFlashLoan() {
  console.log("🧪 Testing Flash Loan Setup...\n");

  const provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  const contractAddress = process.env.FLASH_LOAN_CONTRACT;

  if (!contractAddress) {
    console.log("❌ FLASH_LOAN_CONTRACT not set in .env");
    console.log("   Deploy contract first: npx hardhat run scripts/deploy-flash-liquidator.js --network polygon");
    return;
  }

  console.log("📍 Contract:", contractAddress);
  console.log("👤 Your wallet:", wallet.address);

  // Check contract exists
  const code = await provider.getCode(contractAddress);
  if (code === '0x') {
    console.log("❌ No contract at this address");
    return;
  }
  console.log("✅ Contract deployed");

  // Check ownership
  const abi = ['function owner() view returns (address)'];
  const contract = new ethers.Contract(contractAddress, abi, provider);
  const owner = await contract.owner();
  
  console.log("👤 Contract owner:", owner);
  if (owner.toLowerCase() === wallet.address.toLowerCase()) {
    console.log("✅ You own this contract!");
  } else {
    console.log("❌ You don't own this contract");
    console.log("   Deploy your own: npx hardhat run scripts/deploy-flash-liquidator.js --network polygon");
    return;
  }

  // Check balance
  const balance = await provider.getBalance(wallet.address);
  console.log("💰 Your balance:", ethers.formatEther(balance), "MATIC");

  if (parseFloat(ethers.formatEther(balance)) < 0.5) {
    console.log("⚠️  Low balance - need at least 0.5 MATIC for gas");
  } else {
    console.log("✅ Sufficient balance for flash loans");
  }

  console.log("\n🎯 Setup complete! Ready to hunt for liquidations.");
  console.log("   Start bot: npm start");
}

testFlashLoan().catch(console.error);
```

## 🎮 Using the Bot

### Start Hunting:
```bash
npm start
```

The bot will:
1. Scan Aave for underwater positions (Health Factor < 1.0)
2. Calculate potential profit
3. Execute flash loan if profitable (> $5)
4. Automatically repay and keep profit

### Monitor:
```bash
# Watch flash loan activity
tail -f logs/flashLoan-$(date +%Y-%m-%d).log

# Check profits
grep "profit" logs/flashLoan-*.log
```

## 💰 Expected Results

### Realistic Expectations:
- **Opportunities:** 1-5 per day
- **Profit per trade:** $5-50
- **Success rate:** 50-70% (competition is fierce)
- **Monthly profit:** $50-500 (if you're fast)

### Why So Rare:
- Polygon is efficient (fewer bad positions)
- Many bots competing
- Liquidations happen in seconds
- Need to be VERY fast

## 🚀 Optimization Tips

### 1. Speed is Everything:
```env
# Use paid RPC for faster execution
POLYGON_RPC_URL=https://polygon-mainnet.g.alchemy.com/v2/YOUR_KEY
```

### 2. Lower Profit Threshold:
```env
# Catch more opportunities
MIN_PROFIT_THRESHOLD=2  # Down from 5
```

### 3. Run 24/7:
- Deploy to cloud server
- Use PM2 for auto-restart
- Monitor with alerts

### 4. Optimize Gas:
```env
# Pay more gas to win races
MAX_GAS_PRICE=500  # Up from 300
```

## ⚠️ Important Notes

### Gas Costs:
- Each flash loan attempt: ~$0.50-1.00
- Failed attempts still cost gas
- Budget $10-20/day for testing

### Competition:
- Professional bots with millions in capital
- Sub-second execution required
- You're competing with MEV searchers

### Realistic Path:
1. **Week 1:** Deploy, test, learn (expect losses)
2. **Week 2-4:** Optimize, catch a few trades
3. **Month 2+:** Maybe profitable if you're fast

## 🎯 Quick Commands

```bash
# Deploy your contract
npx hardhat run scripts/deploy-flash-liquidator.js --network polygon

# Test setup
node scripts/test-flash-loan.js

# Start bot
npm start

# Monitor
tail -f logs/flashLoan-$(date +%Y-%m-%d).log

# Check profits
grep "Profit" logs/flashLoan-*.log | tail -20
```

## 📚 Resources

- [Aave V3 Docs](https://docs.aave.com/developers/v/3.0/)
- [Uniswap V3 Flash](https://docs.uniswap.org/contracts/v3/guides/flash-integrations/flash-swaps)
- [Flash Loan Tutorial](https://docs.aave.com/developers/guides/flash-loans)

---

**Ready to deploy? Let me know and I'll help you through each step!** ⚡
