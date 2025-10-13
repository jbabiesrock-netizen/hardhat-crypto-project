#!/usr/bin/env node
const { findAndSaveLiquidationTargets } = require('./find-aave-targets');

const SCAN_INTERVAL = 5 * 60 * 1000; // 5 minutes

console.log('🔄 Starting Aave target finder scheduler...');
console.log(`⏰ Will scan every ${SCAN_INTERVAL / 1000 / 60} minutes\n`);

async function runScheduledScan() {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`🕐 Starting scan at ${new Date().toISOString()}`);
  console.log('='.repeat(60));
  
  try {
    await findAndSaveLiquidationTargets();
    console.log(`\n✅ Scan completed at ${new Date().toISOString()}`);
  } catch (error) {
    console.error(`\n❌ Scan failed:`, error.message);
  }
  
  console.log(`\n⏰ Next scan in ${SCAN_INTERVAL / 1000 / 60} minutes...`);
  setTimeout(runScheduledScan, SCAN_INTERVAL);
}

// Run immediately on start
runScheduledScan();
