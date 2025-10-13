const fs = require('fs');
const path = require('path');

const rootDir = process.cwd();

function replaceInFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const replaced = content.replace(/ethers\.WebSocketProvider/g, 'ethers.providers.WebSocketProvider');
  if (replaced !== content) {
    fs.writeFileSync(filePath, replaced, 'utf-8');
    console.log(`Fixed WebSocketProvider in: ${filePath}`);
  }
}

function walkDir(dir) {
  let files;
  try {
    files = fs.readdirSync(dir);
  } catch (e) {
    console.warn(`Warning: cannot access directory: ${dir}, skipping. (${e.message})`);
    return;
  }

  for (const file of files) {
    // Skip hidden or system directories if desired
    if (file === 'node_modules' || file === '.git') continue;

    const fullPath = path.join(dir, file);
    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch (e) {
      console.warn(`Warning: cannot stat path: ${fullPath}, skipping. (${e.message})`);
      continue;
    }
    if (stat.isDirectory()) {
      walkDir(fullPath);
    } else if (fullPath.endsWith('.js') || fullPath.endsWith('.cjs')) {
      try {
        replaceInFile(fullPath);
      } catch (e) {
        console.warn(`Warning: failed to process file: ${fullPath}, skipping. (${e.message})`);
      }
    }
  }
}

walkDir(rootDir);
console.log('Replacement complete.');
