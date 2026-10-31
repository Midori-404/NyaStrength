const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Drizzle migration files are imported as strings (see babel.config.js).
config.resolver.sourceExts.push('sql');
// expo-sqlite on web uses a wasm build.
config.resolver.assetExts.push('wasm');

module.exports = config;
