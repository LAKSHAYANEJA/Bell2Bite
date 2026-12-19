import { useCallback } from 'react';
import type {
  CompleteOnboardingRequest,
  DemoAccountKey,
  LoginPasswordRequest,
  RegisterAccountRequest,
  ResetPasswordWithOtpRequest,
  VerifyEmailOtpRequest,
} from '@bell2bite/contracts';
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

  const finalizeTokenSession = useCallback(
    async (accessToken: string) => {
      await tokenStorage.setAccessToken(accessToken);
      queryClient.clear();
      const me = await apiClient.me.get();
      queryClient.setQueryData(['me'], me);
      setAuthenticated(me.user);
      void saveOfflineQuerySnapshot(me.user.id);
      return me;
    },
    [setAuthenticated]
  );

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
        setUnauthenticated('Your session ended. Sign in to continue.');
      } else if (cachedUser) {
        setAuthenticated(cachedUser);
      } else {
        setUnauthenticated('Unable to check your session right now.');
      }
    }
  }, [setAuthenticated, setSessionLoading, setUnauthenticated]);

  const registerAccount = useCallback(
    async (input: Pick<RegisterAccountRequest, 'display_name' | 'email' | 'password'>) => {
      return apiClient.auth.register({ ...input, account_type: 'student' });
    },
    []
  );

  const resendOtp = useCallback(
    async (email: string, purpose: 'signup_verify' | 'password_reset') => {
      return apiClient.auth.resendOtp({ email, purpose });
    },
    []
  );

  const verifyEmailOtp = useCallback(
    async (input: Omit<VerifyEmailOtpRequest, 'account_type'>) => {
      const res = await apiClient.auth.verifyEmailOtp({ ...input, account_type: 'student' });
      return finalizeTokenSession(res.access_token);
    },
    [finalizeTokenSession]
  );

  const signInWithPassword = useCallback(
    async (input: Pick<LoginPasswordRequest, 'email' | 'password'>) => {
      const res = await apiClient.auth.login({ ...input, portal: 'student' });
      return finalizeTokenSession(res.access_token);
    },
    [finalizeTokenSession]
  );

  const forgotPassword = useCallback(async (email: string) => {
    return apiClient.auth.forgotPassword({ email });
  }, []);

  const resetPasswordWithOtp = useCallback(
    async (input: ResetPasswordWithOtpRequest) => {
      const res = await apiClient.auth.resetPassword(input);
      return finalizeTokenSession(res.access_token);
    },
    [finalizeTokenSession]
  );

  const completeOnboarding = useCallback(
    async (input: CompleteOnboardingRequest) => {
      const me = await apiClient.auth.completeOnboarding(input);
      queryClient.setQueryData(['me'], me);
      setAuthenticated(me.user);
      void saveOfflineQuerySnapshot(me.user.id);
      return me;
    },
    [setAuthenticated]
  );

  const signInWithDemoAccount = useCallback(
    async (account: DemoAccountKey) => {
      const res = await apiClient.auth.createDemoSession(account);
      await tokenStorage.setDemoAccount(account);
      return finalizeTokenSession(res.access_token);
    },
    [finalizeTokenSession]
  );

  const signInWithBearerToken = useCallback(
    async (rawToken: string) => {
      const trimmed = rawToken.trim().replace(/^Bearer\s+/i, '');
      try {
        return await finalizeTokenSession(trimmed);
      } catch (err) {
        await tokenStorage.clearAll();
        throw err;
      }
    },
    [finalizeTokenSession]
  );

  const signOut = useCallback(async () => {
    const prevUserId = useAppStore.getState().authUser?.id ?? null;
    await tokenStorage.clearAll();
    await clearOfflineQuerySnapshot(prevUserId);
    setUnauthenticated(null);
  }, [setUnauthenticated]);

  return {
    bootstrapSession,
    registerAccount,
    resendOtp,
    verifyEmailOtp,
    signInWithPassword,
    forgotPassword,
    resetPasswordWithOtp,
    completeOnboarding,
    signInWithDemoAccount,
    signInWithBearerToken,
    signOut,
  };
}
