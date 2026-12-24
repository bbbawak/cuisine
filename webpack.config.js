require('dotenv').config({ path: require('path').resolve(__dirname, '.env.local') });
const createExpoWebpackConfigAsync = require('@expo/webpack-config');

module.exports = async function (env, argv) {
  const config = await createExpoWebpackConfigAsync(env, argv);
  // Keep the optional scanner binary out of the SPA rewrite and behind an immutable asset URL.
  config.module.rules.unshift({
    test: /zxing_reader\.wasm$/,
    type: 'asset/resource',
    generator: { filename: 'static/wasm/[contenthash][ext]' },
  });
  // Expo 49's webpack environment plugin omits EXPO_PUBLIC_* variables. Add only
  // explicitly public client settings; never expose the server environment.
  const publicKeys = ['EXPO_PUBLIC_API_URL', 'EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY'];
  for (const plugin of config.plugins || []) {
    const values = plugin.definitions?.['process.env'];
    if (values && typeof values === 'object') {
      for (const key of publicKeys) values[key] = JSON.stringify(process.env[key] || '');
    }
  }
  if (env.mode === 'production') config.optimization.runtimeChunk = 'single';
  // Disposable QA builds may avoid disk caches on space-constrained machines.
  if (process.env.CUISINE_NO_BUILD_CACHE === '1') {
    config.cache = false;
    const visit = (rules = []) => { for (const rule of rules) {
      for (const entry of [rule, ...(Array.isArray(rule.use) ? rule.use : rule.use ? [rule.use] : [])]) {
        if (entry && typeof entry === 'object' && String(entry.loader || '').includes('babel-loader')) entry.options = { ...(entry.options || {}), cacheDirectory: false };
      }
      visit(rule.oneOf); visit(rule.rules);
    } };
    visit(config.module?.rules);
  }

  if(process.env.CUISINE_WEB_OUTPUT_DIR){
    config.output.path=require('path').resolve(process.env.CUISINE_WEB_OUTPUT_DIR);
    for(const plugin of config.plugins||[])if(['ExpoHtmlWebpackPlugin', 'HtmlWebpackPlugin'].includes(plugin.constructor?.name)){plugin.options.filename=require('path').join(config.output.path,'index.html');plugin.userOptions.filename=plugin.options.filename;}
  }
  return config;
};
