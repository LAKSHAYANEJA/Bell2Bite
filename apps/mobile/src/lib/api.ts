import { createBell2BiteClient } from '@bell2bite/api-client';
import { resolveSafeBaseUrl } from '../config/env';
import { useAppStore } from '../store/app-store';
import { tokenStorage } from './secure-storage';
import { clearOfflineQuerySnapshot } from './query-client';

let handlingUnauthorized = false;

export function getEffectiveApiBaseUrl(): string {
  return resolveSafeBaseUrl(useAppStore.getState().apiBaseUrlOverride);
}

export const apiClient = createBell2BiteClient({
  getBaseUrl: getEffectiveApiBaseUrl,
  getAccessToken: () => tokenStorage.getAccessToken(),
  onUnauthorized: async () => {
    if (handlingUnauthorized) return;
    handlingUnauthorized = true;
    try {
      const prevUserId = useAppStore.getState().authUser?.id ?? null;
      await tokenStorage.clearAll();
      await clearOfflineQuerySnapshot(prevUserId);
      useAppStore
        .getState()
        .setUnauthenticated('Your session expired or token was rejected. Please sign in again.');
    } finally {
      handlingUnauthorized = false;
    }
  },
  timeoutMs: 12000,
  clientTag: 'mob',
});
