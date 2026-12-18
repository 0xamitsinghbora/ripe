/* eslint-disable @typescript-eslint/no-require-imports */
const path = require("path");
const { getSentryExpoConfig } = require("@sentry/react-native/metro");

const config = getSentryExpoConfig(__dirname);

const { resolver } = config;
const existingBlockList = Array.isArray(resolver.blockList)
  ? resolver.blockList
  : resolver.blockList
    ? [resolver.blockList]
    : [];

// The API server (server/) is a separate Node project with its own
// node_modules; the app only shares code with it through shared/.
const serverDir = path.join(__dirname, "server").replace(/[\\/]/g, "[\\\\/]");

config.resolver = {
  ...resolver,
  blockList: [...existingBlockList, new RegExp(`^${serverDir}[\\\\/].*`)],
};

module.exports = config;
