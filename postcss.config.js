const isDev = process.env.HUGO_ENVIRONMENT === 'development';

module.exports = {
  plugins: {
    'postcss-preset-env': {
      stage: 2,
      preserve: true
    }
  },
  map: isDev ? { inline: true } : false
};