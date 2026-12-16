import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'bell2bite_access_token';
const DEMO_ACCOUNT_KEY = 'bell2bite_demo_account';

// Web fallback kept strictly in memory (never plaintext localStorage/AsyncStorage)
const memoryStore = new Map<string, string>();

async function setSecureItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryStore.set(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

async function getSecureItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return memoryStore.get(key) ?? null;
  }
  return SecureStore.getItemAsync(key);
}

async function deleteSecureItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryStore.delete(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export const tokenStorage = {
  getAccessToken: () => getSecureItem(ACCESS_TOKEN_KEY),
  setAccessToken: (token: string) => setSecureItem(ACCESS_TOKEN_KEY, token),
  clearAccessToken: () => deleteSecureItem(ACCESS_TOKEN_KEY),
  getDemoAccount: () => getSecureItem(DEMO_ACCOUNT_KEY),
  setDemoAccount: (account: string) => setSecureItem(DEMO_ACCOUNT_KEY, account),
  clearAll: async () => {
    await Promise.all([
      deleteSecureItem(ACCESS_TOKEN_KEY),
      deleteSecureItem(DEMO_ACCOUNT_KEY),
    ]);
  },
};
