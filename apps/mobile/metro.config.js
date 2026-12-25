const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Watch the shared @autovikua/core package inside the monorepo
config.watchFolders = [monorepoRoot];

// Resolve packages from both apps/mobile/node_modules and root node_modules
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

// Keep symlinked package resolution predictable for Metro
config.resolver.disableHierarchicalLookup = false;

module.exports = config;
