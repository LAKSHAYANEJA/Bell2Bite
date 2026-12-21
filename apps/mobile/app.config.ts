import type { ConfigContext, ExpoConfig } from 'expo/config';

type AppEnv = 'development' | 'staging' | 'production';

function resolveAppEnv(): AppEnv {
  const raw = (process.env.EXPO_PUBLIC_APP_ENV ?? 'development').toLowerCase();
  if (raw === 'production' || raw === 'staging' || raw === 'development') {
    return raw;
  }
  return 'development';
}

function isLocalhost(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return (
    lower.includes('://localhost') ||
    lower.includes('://127.0.0.1') ||
    lower.includes('://10.0.2.2') ||
    lower.includes('://0.0.0.0')
  );
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const appEnv = resolveAppEnv();
  const apiUrl =
    process.env.EXPO_PUBLIC_CORE_API_URL ??
    (appEnv === 'development' ? 'http://localhost:4010' : '');

  if (appEnv !== 'development' && apiUrl && isLocalhost(apiUrl)) {
    throw new Error(
      `Invalid EXPO_PUBLIC_CORE_API_URL="${apiUrl}" for ${appEnv} build: localhost URLs are prohibited.`
    );
  }

  const easProjectId =
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID ?? 'e7a6aa95-b76d-4e8f-a5b8-a9f82b74305c';

  return {
    ...config,
    name: appEnv === 'production' ? 'Bell2Bite' : `Bell2Bite (${appEnv})`,
    slug: 'bell2bite',
    version: '1.0.0',
    scheme: 'bell2bite',
    orientation: 'portrait',
    userInterfaceStyle: 'light',
    icon: './assets/icon.png',
    ios: {
      supportsTablet: true,
      bundleIdentifier: 'app.bell2bite.mobile',
      buildNumber: '1',
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        NSLocationWhenInUseUsageDescription:
          'Bell2Bite uses your location on first tap to auto-detect your college or village food spots and campus meetup pin.',
      },
    },
    android: {
      package: 'app.bell2bite.mobile',
      versionCode: 1,
      permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'],
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#D95D24',
      },
    },
    web: {
      bundler: 'metro',
      favicon: './assets/favicon.png',
    },
    plugins: [
      'expo-router',
      'expo-secure-store',
      [
        'expo-location',
        {
          locationWhenInUsePermission:
            'Allow Bell2Bite to detect your campus or village food spots in one tap.',
        },
      ],
      [
        'expo-splash-screen',
        {
          image: './assets/splash-icon.png',
          imageWidth: 200,
          resizeMode: 'contain',
          backgroundColor: '#FAF7F2',
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      appEnv,
      coreApiUrl: apiUrl,
      webUrl: process.env.EXPO_PUBLIC_WEB_URL ?? '',
      allowDemoAuth: process.env.EXPO_PUBLIC_ALLOW_DEMO_AUTH === 'true',
      ...(easProjectId ? { eas: { projectId: easProjectId } } : {}),
    },
  };
};
