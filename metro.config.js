// Web preview only: native-only modules are swapped for browser shims in web-shims/.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);
const shim = (f) => path.join(__dirname, 'web-shims', f);
const webShims = {
  'expo-sqlite': shim('sqlite.tsx'),
  'expo-secure-store': shim('secure-store.ts'),
  'expo-local-authentication': shim('local-auth.ts'),
  'expo-notifications': shim('notifications.ts'),
  'expo-file-system': shim('file-system.ts'),
  'expo-file-system/legacy': shim('file-system.ts'),
  'expo-speech-recognition': shim('speech-recognition.ts'),
  'expo-network': shim('network.ts'),
  'llama.rn': shim('llama.ts'),
  'react-native-tcp-socket': shim('tcp.ts'),
  'react-native-android-widget': shim('widget.tsx'),
};
const prev = config.resolver.resolveRequest;
config.resolver.resolveRequest = (ctx, name, platform) => {
  if (platform === 'web' && webShims[name] && !ctx.originModulePath.includes(`${path.sep}web-shims${path.sep}`)) return { type: 'sourceFile', filePath: webShims[name] };
  return (prev ?? ctx.resolveRequest)(ctx, name, platform);
};
module.exports = config;
