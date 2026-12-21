import Constants from 'expo-constants';
import { validateApiBaseUrl, type AppEnvironment } from '@bell2bite/domain';

interface ExtraConfig {
  appEnv?: AppEnvironment;
  coreApiUrl?: string;
  webUrl?: string;
  allowDemoAuth?: boolean;
}

const extra = (Constants.expoConfig?.extra ?? {}) as ExtraConfig;

export const APP_ENV: AppEnvironment =
  extra.appEnv === 'production' || extra.appEnv === 'staging' || extra.appEnv === 'development'
    ? extra.appEnv
    : 'development';

export const DEFAULT_CORE_API_URL: string =
  extra.coreApiUrl ||
  process.env.EXPO_PUBLIC_CORE_API_URL ||
  (APP_ENV === 'development' ? 'http://localhost:4010' : '');

export const WEB_APP_URL: string =
  (extra.webUrl || process.env.EXPO_PUBLIC_WEB_URL || '').replace(/\/+$/, '');

export const ALLOW_DEMO_AUTH: boolean =
  extra.allowDemoAuth ??
  (process.env.EXPO_PUBLIC_ALLOW_DEMO_AUTH === 'true' || APP_ENV === 'development');

export function canCustomizeServerUrl(): boolean {
  return APP_ENV === 'development';
}

export function resolveSafeBaseUrl(overrideUrl: string | null): string {
  const candidate = canCustomizeServerUrl() && overrideUrl ? overrideUrl : DEFAULT_CORE_API_URL;
  const check = validateApiBaseUrl(candidate, APP_ENV);
  if (!check.valid && APP_ENV !== 'development') {
    throw new Error(check.reason ?? 'Invalid Core API URL configuration.');
  }
  return candidate.replace(/\/+$/, '');
}
