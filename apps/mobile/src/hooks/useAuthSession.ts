import { useCallback } from 'react';
import type { DemoAccountKey } from '@bell2bite/contracts';
import { apiClient } from '../lib/api';
import { tokenStorage } from '../lib/secure-storage';
import {
  clearOfflineQuerySnapshot,
  queryClient,
  restoreOfflineQuerySnapshot,
  saveOfflineQuerySnapshot,
} from '../lib/query-client';
import { useAppStore } from '../store/app-store';

export function useAuthActions() {
  const setAuthenticated = useAppStore((s) => s.setAuthenticated);
  const setUnauthenticated = useAppStore((s) => s.setUnauthenticated);
  const setSessionLoading = useAppStore((s) => s.setSessionLoading);

  const bootstrapSession = useCallback(async () => {
    setSessionLoading();
    const cachedUser = await useAppStore.getState().hydrateClientPrefs();
    const token = await tokenStorage.getAccessToken();
    if (!token) {
      setUnauthenticated(null);
      return;
    }
    if (cachedUser) {
      await restoreOfflineQuerySnapshot(cachedUser.id);
    }
    try {
      const me = await apiClient.me.get();
      await restoreOfflineQuerySnapshot(me.user.id);
      queryClient.setQueryData(['me'], me);
      setAuthenticated(me.user);
      void saveOfflineQuerySnapshot(me.user.id);
    } catch {
      const stillHasToken = await tokenStorage.getAccessToken();
      if (!stillHasToken) {
        setUnauthenticated('Your previous session expired. Sign in to continue.');
      } else if (cachedUser) {
        // Network unavailable during launch: allow viewing clearly-labelled offline cache
        setAuthenticated(cachedUser);
      } else {
        setUnauthenticated('Unable to reach server to verify session.');
      }
    }
  }, [setAuthenticated, setSessionLoading, setUnauthenticated]);

  const signInWithDemoAccount = useCallback(
    async (account: DemoAccountKey) => {
      const res = await apiClient.auth.createDemoSession(account);
      await tokenStorage.setAccessToken(res.access_token);
      await tokenStorage.setDemoAccount(account);
      queryClient.clear();
      const me = await apiClient.me.get();
      queryClient.setQueryData(['me'], me);
      setAuthenticated(me.user);
      void saveOfflineQuerySnapshot(me.user.id);
      return me;
    },
    [setAuthenticated]
  );

  const signInWithBearerToken = useCallback(
    async (rawToken: string) => {
      const trimmed = rawToken.trim().replace(/^Bearer\s+/i, '');
      await tokenStorage.setAccessToken(trimmed);
      queryClient.clear();
      try {
        const me = await apiClient.me.get();
        queryClient.setQueryData(['me'], me);
        setAuthenticated(me.user);
        void saveOfflineQuerySnapshot(me.user.id);
        return me;
      } catch (err) {
        await tokenStorage.clearAll();
        throw err;
      }
    },
    [setAuthenticated]
  );

  const signOut = useCallback(async () => {
    const prevUserId = useAppStore.getState().authUser?.id ?? null;
    await tokenStorage.clearAll();
    await clearOfflineQuerySnapshot(prevUserId);
    setUnauthenticated(null);
  }, [setUnauthenticated]);

  return {
    bootstrapSession,
    signInWithDemoAccount,
    signInWithBearerToken,
    signOut,
  };
}
