const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);

const blockedPaths = [
  /[\\/]\.local[\\/].*/,
  /[\\/]\.git[\\/].*/,
];

const existingBlockList = config.resolver.blockList;
const mergedBlockList = existingBlockList
  ? Array.isArray(existingBlockList)
    ? [...existingBlockList, ...blockedPaths]
    : [existingBlockList, ...blockedPaths]
  : blockedPaths;

config.resolver.blockList = mergedBlockList;

config.watcher = {
  ...(config.watcher || {}),
  additionalExts: (config.watcher && config.watcher.additionalExts) || [],
  healthCheck: {
    ...(config.watcher && config.watcher.healthCheck),
    enabled: false,
  },
};

config.resolver.nodeModulesPaths = [path.resolve(__dirname, "node_modules")];

module.exports = config;
