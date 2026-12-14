/* eslint-disable @typescript-eslint/no-require-imports */
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

const { resolver } = config;

// The API server (server/) is a separate Node project with its own
// node_modules; the app only shares code with it through shared/.
const serverDir = path.join(__dirname, "server").replace(/[\\/]/g, "[\\\\/]");

config.resolver = {
  ...resolver,
  blockList: [new RegExp(`^${serverDir}[\\\\/].*`)],
};

module.exports = config;
