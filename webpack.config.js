require('dotenv').config({ path: require('path').resolve(__dirname, '.env.local') });
const createExpoWebpackConfigAsync = require('@expo/webpack-config');

module.exports = async function (env, argv) {
  const config = await createExpoWebpackConfigAsync(env, argv);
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
  if(process.env.CUISINE_WEB_OUTPUT_DIR){
    config.output.path=require('path').resolve(process.env.CUISINE_WEB_OUTPUT_DIR);
    for(const plugin of config.plugins||[])if(plugin.constructor?.name==='ExpoHtmlWebpackPlugin'){plugin.options.filename=require('path').join(config.output.path,'index.html');plugin.userOptions.filename=plugin.options.filename;}
  }
  return config;
};
