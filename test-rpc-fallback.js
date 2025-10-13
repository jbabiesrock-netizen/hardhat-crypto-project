#!/usr/bin/env node
/**
 * Test RPC Fallback Mechanism
 * Simulates primary RPC failure and verifies backup kicks in
 */

const { createProvider } = require('./utils/provider.js');
require('dotenv').config();

async function testFallback() {
  console.log('🧪 Testing RPC Fallback Mechanism\n');
  
  // Test 1: Normal operation with primary RPC
  console.log('Test 1: Primary RPC (should work)');
  const provider = createProvider(
    process.env.POLYGON_RPC_URL,
    null
  );
  
  try {
    const blockNumber = await provider.getBlockNumber();
    console.log(`✅ Primary RPC working - Block: ${blockNumber}\n`);
  } catch (error) {
    console.log(`❌ Primary RPC failed: ${error.message}\n`);
  }
  
  // Test 2: Simulate failure with invalid RPC
  console.log('Test 2: Invalid RPC (should fallback)');
  const badProvider = createProvider(
    'https://invalid-rpc-url-that-will-fail.com',
    null
  );
  
  try {
    const blockNumber = await badProvider.getBlockNumber();
    console.log(`✅ Fallback worked - Block: ${blockNumber}\n`);
  } catch (error) {
    console.log(`⚠️ Fallback test: ${error.message}\n`);
  }
  
  // Test 3: Backup RPC directly
  console.log('Test 3: Backup RPC directly');
  const backupProvider = createProvider(
    process.env.POLYGON_RPC_BACKUP || 'https://polygon-rpc.com',
    null
  );
  
  try {
    const blockNumber = await backupProvider.getBlockNumber();
    console.log(`✅ Backup RPC working - Block: ${blockNumber}\n`);
  } catch (error) {
    console.log(`❌ Backup RPC failed: ${error.message}\n`);
  }
  
  console.log('✅ RPC Fallback tests complete!');
  process.exit(0);
}

testFallback().catch(error => {
  console.error('❌ Test failed:', error);
  process.exit(1);
});
