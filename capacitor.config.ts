import type { CapacitorConfig } from '@capacitor/cli'

/**
 * Приложение грузит живой сайт: обновления объявлений и вёрстки приезжают
 * сразу, пересобирать APK не нужно. Локальная папка dist нужна для офлайн-экрана.
 */
const config: CapacitorConfig = {
  appId: 'by.avizo.app',
  appName: 'Avizo BY',
  webDir: 'dist',
  server: {
    url: 'https://avizo.by',
    cleartext: false,
    errorPath: 'offline.html',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#dbe9ff',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#0044ff',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
    StatusBar: {
      backgroundColor: '#0044ff',
      style: 'DARK',
      overlaysWebView: false,
    },
  },
}

export default config
