const replace = require('replace-in-file');

async function replaceJsonRpcProvider() {
  const options = {
    files: ['**/*.js', '**/*.cjs'], // File patterns to search
    from: /ethers\.JsonRpcProvider/g,
    to: 'ethers.providers.JsonRpcProvider',
    ignore: ['node_modules/**', 'logs/**'],
  };

  try {
    const results = await replace(options);
    for (const result of results) {
      if (result.hasChanged) {
        console.log(`Modified: ${result.file}`);
      }
    }
    console.log('Replacement completed.');
  } catch (error) {
    console.error('Error during replacement:', error);
  }
}

replaceJsonRpcProvider();
