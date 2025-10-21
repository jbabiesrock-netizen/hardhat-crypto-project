const { ethers } = require('ethers');
require('dotenv').config();

// Known safe NFT contracts on Polygon
const KNOWN_CONTRACTS = {
  '0xC36442b4a4522E871399CD717aBDD847Ab11FE88': {
    name: 'Uniswap V3 Positions',
    type: 'LEGITIMATE',
    description: 'Your Uniswap V3 liquidity positions',
    safe: true
  }
};

// ERC721 interface
const ERC721_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function tokenOfOwnerByIndex(address owner, uint256 index) view returns (uint256)',
  'function tokenURI(uint256 tokenId) view returns (string)',
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function totalSupply() view returns (uint256)'
];

async function checkNFTs() {
  const provider = new ethers.providers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  
  console.log('\n🔍 NFT SAFETY CHECK\n');
  console.log(`Wallet: ${wallet.address}\n`);
  console.log('=' .repeat(80));
  
  // Check known contracts
  for (const [address, info] of Object.entries(KNOWN_CONTRACTS)) {
    console.log(`\n📦 ${info.name}`);
    console.log(`Contract: ${address}`);
    console.log(`Type: ${info.type}`);
    console.log(`Safe: ${info.safe ? '✅ YES' : '❌ NO'}`);
    console.log(`Description: ${info.description}`);
    
    try {
      const contract = new ethers.Contract(address, ERC721_ABI, provider);
      const balance = await contract.balanceOf(wallet.address);
      
      console.log(`\nYour Balance: ${balance.toString()} NFT(s)`);
      
      if (balance.gt(0)) {
        console.log('\nNFT Token IDs:');
        for (let i = 0; i < Math.min(balance.toNumber(), 10); i++) {
          try {
            const tokenId = await contract.tokenOfOwnerByIndex(wallet.address, i);
            console.log(`  - Token ID: ${tokenId.toString()}`);
          } catch (e) {
            console.log(`  - Token ${i}: Unable to fetch`);
          }
        }
        
        if (balance.gt(10)) {
          console.log(`  ... and ${balance.toNumber() - 10} more`);
        }
      }
    } catch (e) {
      console.log(`\n⚠️  Error checking: ${e.message}`);
    }
    
    console.log('\n' + '-'.repeat(80));
  }
  
  console.log('\n\n🛡️  SAFETY RECOMMENDATIONS:\n');
  console.log('✅ Uniswap V3 Positions: SAFE - These are your liquidity positions');
  console.log('❌ Unknown NFTs: DO NOT INTERACT - Could be scams/spam');
  console.log('⚠️  Never click links in NFT metadata');
  console.log('⚠️  Never approve unknown contracts');
  console.log('⚠️  Never connect wallet to suspicious sites');
  
  console.log('\n\n📋 HOW TO IDENTIFY SCAM NFTs:\n');
  console.log('🚨 Red Flags:');
  console.log('  - Unsolicited airdrops');
  console.log('  - Promises of free money/tokens');
  console.log('  - Links to claim rewards');
  console.log('  - Urgent messages');
  console.log('  - Misspelled brand names');
  console.log('  - Unknown contracts');
  
  console.log('\n✅ Safe NFTs:');
  console.log('  - Uniswap V3 Positions (liquidity you provided)');
  console.log('  - NFTs you intentionally minted/bought');
  console.log('  - From verified collections');
  console.log('  - From known protocols (Aave, Compound, etc.)');
  
  console.log('\n\n💡 WHAT TO DO:\n');
  console.log('1. ✅ Keep Uniswap V3 Positions - These are legitimate');
  console.log('2. ❌ Ignore all other NFTs - Likely spam/scams');
  console.log('3. 🚫 Never click NFT links or metadata');
  console.log('4. 🚫 Never approve unknown contracts');
  console.log('5. 🗑️  You can hide spam NFTs in wallet settings');
  
  console.log('\n');
}

checkNFTs().catch(console.error);
