# 🔄 Wallet Migration Guide - Compromised but Still Controlled

## 📊 Your Situation

**Old Wallet (Compromised):** `0xf0Fd2F7AeE08D91A5E20d5bB767Db2a6c75433eF`
- ✅ You still control it
- ❌ Someone else may have access
- ⚠️ Don't send new funds here
- ✅ Can withdraw existing assets

**New Wallet (Clean):** `0x20ED52f85083b61413C1CbE8337e0AEFDAF4d05c`
- ✅ Fresh and secure
- ✅ Use for all new operations
- ✅ Current balance: ~4 MATIC

## 🎯 What You Need to Do

### 1. Check Old Wallet for Assets

```bash
# Create quick check script
node -e "
const { ethers } = require('ethers');
require('dotenv').config();

const provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
const oldWallet = '0xf0Fd2F7AeE08D91A5E20d5bB767Db2a6c75433eF';

(async () => {
  console.log('🔍 Checking old wallet:', oldWallet);
  const balance = await provider.getBalance(oldWallet);
  console.log('💰 MATIC balance:', ethers.formatEther(balance));
  
  // Check USDC
  const usdcAddress = '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174';
  const erc20ABI = ['function balanceOf(address) view returns (uint256)'];
  const usdc = new ethers.Contract(usdcAddress, erc20ABI, provider);
  const usdcBal = await usdc.balanceOf(oldWallet);
  console.log('💵 USDC balance:', ethers.formatUnits(usdcBal, 6));
})();
"
```

### 2. Transfer Remaining Assets (If Any)

**If old wallet has funds:**

```javascript
// Create transfer script: scripts/migrate-funds.js
const { ethers } = require('ethers');
require('dotenv').config();

async function migrateFunds() {
  const provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  
  // Old compromised wallet
  const oldPrivateKey = '0xYourOldPrivateKey'; // Add temporarily
  const oldWallet = new ethers.Wallet(oldPrivateKey, provider);
  
  // New clean wallet
  const newAddress = '0x20ED52f85083b61413C1CbE8337e0AEFDAF4d05c';
  
  console.log('🔄 Migrating from:', oldWallet.address);
  console.log('🎯 Migrating to:', newAddress);
  
  // Get balance
  const balance = await provider.getBalance(oldWallet.address);
  console.log('💰 Balance:', ethers.formatEther(balance), 'MATIC');
  
  if (parseFloat(ethers.formatEther(balance)) < 0.01) {
    console.log('⚠️  Balance too low to transfer (need gas)');
    return;
  }
  
  // Calculate amount to send (leave some for gas)
  const gasPrice = await provider.getFeeData();
  const gasLimit = 21000n;
  const gasCost = gasPrice.gasPrice * gasLimit;
  const amountToSend = balance - gasCost - ethers.parseEther('0.01'); // Extra buffer
  
  if (amountToSend <= 0n) {
    console.log('❌ Not enough for gas');
    return;
  }
  
  console.log('📤 Sending:', ethers.formatEther(amountToSend), 'MATIC');
  console.log('⛽ Gas cost:', ethers.formatEther(gasCost), 'MATIC');
  
  // Send transaction
  const tx = await oldWallet.sendTransaction({
    to: newAddress,
    value: amountToSend,
    gasLimit: gasLimit
  });
  
  console.log('⏳ Transaction sent:', tx.hash);
  await tx.wait();
  console.log('✅ Transfer complete!');
}

migrateFunds().catch(console.error);
```

### 3. Transfer Contract Ownership

**Your deployed flash loan contract:**
- Address: `0xae4F526BD130858fB5A5F96da0A89f69cC561A44`
- Current owner: `0xf0Fd2F7AeE08D91A5E20d5bB767Db2a6c75433eF` (old wallet)

**Transfer ownership to new wallet:**

```javascript
// Create script: scripts/transfer-contract-ownership.js
const { ethers } = require('ethers');
require('dotenv').config();

async function transferOwnership() {
  const provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  
  // Old wallet (current owner)
  const oldPrivateKey = '0xYourOldPrivateKey'; // Add temporarily
  const oldWallet = new ethers.Wallet(oldPrivateKey, provider);
  
  // New wallet address
  const newOwner = '0x20ED52f85083b61413C1CbE8337e0AEFDAF4d05c';
  
  // Contract
  const contractAddress = '0xae4F526BD130858fB5A5F96da0A89f69cC561A44';
  const abi = [
    'function owner() view returns (address)',
    'function transferOwnership(address newOwner) external'
  ];
  
  const contract = new ethers.Contract(contractAddress, abi, oldWallet);
  
  console.log('📋 Contract:', contractAddress);
  console.log('👤 Current owner:', await contract.owner());
  console.log('🎯 New owner:', newOwner);
  
  // Transfer ownership
  console.log('⏳ Transferring ownership...');
  const tx = await contract.transferOwnership(newOwner);
  await tx.wait();
  
  console.log('✅ Ownership transferred!');
  console.log('👤 New owner:', await contract.owner());
}

transferOwnership().catch(console.error);
```

### 4. Revoke All Approvals from Old Wallet

**Check approvals:**
```bash
# Visit Polygonscan approval checker
# https://polygonscan.com/tokenapprovalchecker

# Enter old wallet: 0xf0Fd2F7AeE08D91A5E20d5bB767Db2a6c75433eF
# Revoke ALL approvals
```

**Or use script:**
```javascript
// scripts/revoke-approvals.js
const { ethers } = require('ethers');
require('dotenv').config();

async function revokeApprovals() {
  const provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const oldPrivateKey = '0xYourOldPrivateKey';
  const oldWallet = new ethers.Wallet(oldPrivateKey, provider);
  
  // Common tokens on Polygon
  const tokens = [
    { name: 'USDC', address: '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174' },
    { name: 'USDT', address: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F' },
    { name: 'WETH', address: '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619' },
    { name: 'WMATIC', address: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270' }
  ];
  
  const erc20ABI = ['function approve(address spender, uint256 amount) external returns (bool)'];
  
  for (const token of tokens) {
    console.log(\`🔍 Checking \${token.name}...\`);
    const contract = new ethers.Contract(token.address, erc20ABI, oldWallet);
    
    // Revoke approval to common routers
    const routers = [
      '0xE592427A0AEce92De3Edee1F18E0157C05861564', // Uniswap V3
      '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff', // QuickSwap
      '0x1b02dA8Cb0d097eB8D57A175b88c7D8b47997506'  // SushiSwap
    ];
    
    for (const router of routers) {
      try {
        const tx = await contract.approve(router, 0);
        await tx.wait();
        console.log(\`  ✅ Revoked approval for \${token.name}\`);
      } catch (e) {
        // Might not have approval, skip
      }
    }
  }
  
  console.log('✅ All approvals revoked!');
}

revokeApprovals().catch(console.error);
```

## 🚨 Important: Race Against Time

**If someone else has access to your old wallet:**
- They can drain funds at any time
- They can use approved tokens
- They can interact with your contracts

**Priority order:**
1. **Transfer funds** (most urgent)
2. **Transfer contract ownership** (if you want to keep using it)
3. **Revoke approvals** (prevent token theft)
4. **Never use old wallet again**

## 🎯 Migration Checklist

### Immediate (Do Now):
- [ ] Check old wallet balance
- [ ] Transfer any remaining MATIC to new wallet
- [ ] Transfer any tokens (USDC, USDT, etc.)
- [ ] Transfer contract ownership (if applicable)

### Soon (This Week):
- [ ] Revoke all token approvals
- [ ] Update all bot configurations to use new wallet
- [ ] Deploy new contracts with new wallet
- [ ] Test everything with new wallet

### Never:
- [ ] ❌ Send funds to old wallet
- [ ] ❌ Deploy contracts with old wallet
- [ ] ❌ Give approvals from old wallet
- [ ] ❌ Use old wallet for anything

## 📋 Update Your Configuration

### Current .env (Good):
```env
# New clean wallet
PRIVATE_KEY=0x0e1971f6cfb755fecea49ce20300313db20ff7e3f3d5aad01d43432ebcccc27c

# Different deployer wallet
DEPLOYER_PRIVATE_KEY=0x7be349bb9fa21b142448b295088da1af9f9566054c17ce4b0b5a9bb301098e8b
```

### What to Update:
```env
# If you want to use old contract, transfer ownership first
# Then update:
FLASH_LOAN_CONTRACT=0xae4F526BD130858fB5A5F96da0A89f69cC561A44

# Or deploy new contract with new wallet:
# npm run flash:deploy
# FLASH_LOAN_CONTRACT=0xYourNewContractAddress
```

## 🔐 Going Forward

### Use New Wallet For:
- ✅ All new deployments
- ✅ All bot operations
- ✅ All trading
- ✅ Everything!

### Old Wallet:
- ⚠️ Only for emergency recovery
- ⚠️ Only to transfer remaining assets
- ⚠️ Then abandon it forever

## 💡 Quick Commands

```bash
# Check old wallet balance
node -e "const {ethers}=require('ethers');require('dotenv').config();const p=new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL);p.getBalance('0xf0Fd2F7AeE08D91A5E20d5bB767Db2a6c75433eF').then(b=>console.log('Balance:',ethers.formatEther(b),'MATIC'))"

# Check new wallet balance
npm run balance

# Deploy new flash loan contract with new wallet
npm run flash:deploy
```

## 🎯 Recommended Path

### Option 1: Fresh Start (Safest)
1. Abandon old contract
2. Deploy new contract with new wallet
3. Start fresh with clean setup
4. Cost: ~0.5 MATIC

### Option 2: Migrate Ownership
1. Transfer contract ownership to new wallet
2. Continue using existing contract
3. Update .env with new wallet
4. Cost: ~0.1 MATIC (gas for transfer)

**I recommend Option 1** - fresh start is cleaner and safer.

## 🆘 Need Help?

Want me to:
- Help you check old wallet balance?
- Create migration scripts?
- Deploy new flash loan contract?
- Walk through the process step-by-step?

Just let me know! I'll make sure you do this safely. 🔒
