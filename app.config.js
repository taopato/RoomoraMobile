const { withAndroidManifest } = require('expo/config-plugins');
const { PROGUARD_RULES } = require('./plugins/withAndroidR8');

// Yalnız eas.json'daki "emulator" profili: uygulama bilgisayardaki yerel sunucuya (http) bağlanabilsin.
// Mağaza derlemelerinde ROOMORA_EMULATOR tanımlı değildir; http kapalı kalır.
const allowLocalHttp = (expoConfig) => withAndroidManifest(expoConfig, (mod) => {
  mod.modResults.manifest.application[0].$['android:usesCleartextTraffic'] = 'true';
  return mod;
});

module.exports = ({ config }) => {
  const expoConfig = config || {};
  const extra = expoConfig.extra || {};
  const plugins = expoConfig.plugins || [];
  const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? extra.GOOGLE_IOS_CLIENT_ID;
  const googleIosUrlScheme = googleIosClientId?.split('.').reverse().join('.');

  const appConfig = {
    ...expoConfig,
    platforms: ['ios', 'android', 'web'],
    web: {
      ...(expoConfig.web || {}),
      bundler: 'metro',
      favicon: './src/assets/icon.png',
    },
    plugins: [
      ...plugins,
      [
        'expo-build-properties',
        {
          android: {
            enableMinifyInReleaseBuilds: true,
            enableShrinkResourcesInReleaseBuilds: true,
            extraProguardRules: PROGUARD_RULES,
          },
        },
      ],
      './plugins/withAndroidR8',
      'expo-web-browser',
      'expo-font',
      'expo-apple-authentication',
      ...(googleIosUrlScheme ? [[
        '@react-native-google-signin/google-signin',
        { iosUrlScheme: googleIosUrlScheme },
      ]] : []),
      [
        'expo-secure-store',
        {
          configureAndroidBackup: false,
        },
      ],
      '@react-native-community/datetimepicker',
      'expo-status-bar',
      ['expo-navigation-bar', { enforceContrast: false, style: 'dark' }],
      [
        'expo-notifications',
        {
          color: '#2D78B4',
          defaultChannel: 'default',
        },
      ],
      [
        'expo-splash-screen',
        {
          image: './src/assets/mark-navy.png',
          imageWidth: 132,
          resizeMode: 'contain',
          backgroundColor: '#F7F9FC',
          dark: {
            image: './src/assets/mark-white.png',
            backgroundColor: '#12181D',
          },
        },
      ],
      [
        'expo-image-picker',
        {
          cameraPermission: 'Fiş taramak ve profil fotoğrafı çekmek için kameraya erişim gerekir.',
          photosPermission: 'Fiş, dekont veya profil fotoğrafı seçebilmek için galeriye erişim gerekir.',
          microphonePermission: false,
        },
      ],
    ],
    extra: {
      ...extra,
      EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL ?? extra.EXPO_PUBLIC_API_URL,
      GOOGLE_WEB_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? extra.GOOGLE_WEB_CLIENT_ID,
      GOOGLE_IOS_CLIENT_ID: googleIosClientId,
      GOOGLE_ANDROID_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? extra.GOOGLE_ANDROID_CLIENT_ID,
      GOOGLE_EXPO_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_EXPO_CLIENT_ID ?? extra.GOOGLE_EXPO_CLIENT_ID,
    },
  };

  return process.env.ROOMORA_EMULATOR === '1' ? allowLocalHttp(appConfig) : appConfig;
};
