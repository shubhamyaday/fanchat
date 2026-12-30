const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');
const config = getDefaultConfig(__dirname);
// `npm run build:demo` swaps the two files that talk to Supabase and Agora for drawn sample people.
if (process.env.FANCHAT_DEMO) {
  const swap = { [path.join(__dirname, 'src/lib/supabase.ts')]: 'demo/supabase.ts', [path.join(__dirname, 'src/call/rtc.web.ts')]: 'demo/rtc.ts', [path.join(__dirname, 'node_modules/expo-router/entry.js')]: 'demo/index.tsx', [path.join(__dirname, 'node_modules/expo-router/entry-classic.js')]: 'demo/index.tsx' };
  config.resolver.resolveRequest = (context, name, platform) => { const r = context.resolveRequest(context, name, platform); return swap[r.filePath] ? { type: 'sourceFile', filePath: path.join(__dirname, swap[r.filePath]) } : r; };
}
module.exports = config;
