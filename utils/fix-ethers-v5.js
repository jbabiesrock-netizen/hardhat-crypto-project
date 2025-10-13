const fs = require('fs');
const path = require('path');

const rootDir = process.cwd();

function replaceInFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  const original = content;

  // Fix parseEther calls
  content = content.replace(/\bethers\.parseEther\b/g, 'ethers.parseEther');
  // Fix formatEther calls
  content = content.replace(/\bethers\.formatEther\b/g, 'ethers.formatEther');
  // Fix WebSocketProvider
  content = content.replace(/\bethers\.WebSocketProvider\b/g, 'ethers.providers.WebSocketProvider');
  // Fix JsonRpcProvider
  content = content.replace(/\bethers\.JsonRpcProvider\b/g, 'ethers.providers.JsonRpcProvider');
  // Fix parseUnits calls
  content = content.replace(/\bethers\.parseUnits\b/g, 'ethers.parseUnits');

  if (content !== original) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Modified ${filePath}`);
  }
}

function walkDir(dir) {
  let files;
  try {
    files = fs.readdirSync(dir);
  } catch (e) {
    console.warn(`Cannot access directory: ${dir}, skipping.`);
    return;
  }

  for (const file of files) {
    if (file === 'node_modules' || file === '.git') continue;

    const fullPath = path.join(dir, file);
    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch (e) {
      console.warn(`Cannot stat path: ${fullPath}, skipping.`);
      continue;
    }

    if (stat.isDirectory()) {
      walkDir(fullPath);
    } else if (fullPath.endsWith('.js') || fullPath.endsWith('.cjs') || fullPath.endsWith('.mjs')) {
      try {
        replaceInFile(fullPath);
      } catch (e) {
        console.warn(`Error processing file: ${fullPath}`);
      }
    }
  }
}

walkDir(rootDir);
console.log('Ethers v5 usage fix complete.');
