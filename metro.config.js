/* eslint-disable @typescript-eslint/no-require-imports */
const path = require("path");
const { getSentryExpoConfig } = require("@sentry/react-native/metro");

// Expo's default config plus Sentry's debug IDs, which tie each bundle to
// the source maps uploaded at build time.
const config = getSentryExpoConfig(__dirname);

const { transformer, resolver } = config;

config.transformer = {
  ...transformer,
  babelTransformerPath: require.resolve("react-native-svg-transformer/expo"),
};

// The API server (server/) is a separate Node project with its own
// node_modules; the app only shares code with it through shared/.
const serverDir = path.join(__dirname, "server").replace(/[\\/]/g, "[\\\\/]");

config.resolver = {
  ...resolver,
  assetExts: resolver.assetExts.filter((ext) => ext !== "svg"),
  sourceExts: [...resolver.sourceExts, "svg"],
  blockList: [new RegExp(`^${serverDir}[\\\\/].*`)],
};

module.exports = config;
