// Learn more: https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Baked 3D models (see tools/model-orbit/bake_model.py) ship as binary assets.
config.resolver.assetExts.push('glb');

module.exports = config;
