const ethers = require('ethers');
require('dotenv').config();

const provider = new ethers.JsonRpcProvider(process.env.POLYGON_RPC_URL);
const wallet = process.env.WALLET_ADDRESS || '0x20ED52f85083b61413C1CbE8337e0AEFDAF4d05c';
const router = '0xE592427A0AEce92De3Edee1F18E0157C05861564';

const erc20ABI = ['function allowance(address owner, address spender) view returns (uint256)'];
const tokens = {
  'WMATIC': '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
  'WETH': '0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619',
  'USDT': '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
  'USDC': '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174'
};

async function checkApprovals() {
  console.log('Checking token approvals...\n');
  for (const [name, address] of Object.entries(tokens)) {
    const contract = new ethers.Contract(address, erc20ABI, provider);
    const allowance = await contract.allowance(wallet, router);
    console.log(`${name}: ${allowance > 0n ? '✅ Approved' : '❌ Not approved'}`);
  }
}

checkApprovals().catch(console.error);
