import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { UserProfile } from '@bell2bite/contracts';
import { getTodayIsoDateInTimezone } from '@bell2bite/domain';

export type SessionStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface NotificationPrefs {
  mealWindowReminders: boolean;
  openTableUpdates: boolean;
  quietModeBeforeClass: boolean;
}

const CLIENT_PREFS_STORAGE_KEY = 'bell2bite_mobile_client_prefs_v1';

interface AppState {
  sessionStatus: SessionStatus;
  authUser: UserProfile | null;
  sessionExpiredReason: string | null;
  apiBaseUrlOverride: string | null;
  selectedDate: string;
  selectedWindowId: string | null;
  notificationPrefs: NotificationPrefs;

  setSessionLoading: () => void;
  setAuthenticated: (user: UserProfile) => void;
  setUnauthenticated: (reason?: string | null) => void;
  setApiBaseUrlOverride: (url: string | null) => void;
  setSelectedDate: (isoDate: string) => void;
  setSelectedWindowId: (windowId: string | null) => void;
  updateNotificationPrefs: (patch: Partial<NotificationPrefs>) => void;
  hydrateClientPrefs: () => Promise<UserProfile | null>;
}

const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  mealWindowReminders: true,
  openTableUpdates: true,
  quietModeBeforeClass: true,
};

export const useAppStore = create<AppState>((set, get) => ({
  sessionStatus: 'loading',
  authUser: null,
  sessionExpiredReason: null,
  apiBaseUrlOverride: null,
  selectedDate: getTodayIsoDateInTimezone('Asia/Kolkata'),
  selectedWindowId: null,
  notificationPrefs: DEFAULT_NOTIFICATION_PREFS,

  setSessionLoading: () =>
    set({ sessionStatus: 'loading', sessionExpiredReason: null }),

  setAuthenticated: (user) => {
    set({
      sessionStatus: 'authenticated',
      authUser: user,
      sessionExpiredReason: null,
    });
    void persistClientPrefs({
      apiBaseUrlOverride: get().apiBaseUrlOverride,
      notificationPrefs: get().notificationPrefs,
      lastAuthUser: user,
    });
  },

  setUnauthenticated: (reason = null) => {
    set({
      sessionStatus: 'unauthenticated',
      authUser: null,
      selectedWindowId: null,
      sessionExpiredReason: reason,
    });
    void persistClientPrefs({
      apiBaseUrlOverride: get().apiBaseUrlOverride,
      notificationPrefs: get().notificationPrefs,
      lastAuthUser: null,
    });
  },

  setApiBaseUrlOverride: (url) => {
    const trimmed = url?.trim() || null;
    set({ apiBaseUrlOverride: trimmed });
    void persistClientPrefs({
      apiBaseUrlOverride: trimmed,
      notificationPrefs: get().notificationPrefs,
      lastAuthUser: get().authUser,
    });
  },

  setSelectedDate: (isoDate) =>
    set({ selectedDate: isoDate, selectedWindowId: null }),

  setSelectedWindowId: (windowId) => set({ selectedWindowId: windowId }),

  updateNotificationPrefs: (patch) => {
    const next = { ...get().notificationPrefs, ...patch };
    set({ notificationPrefs: next });
    void persistClientPrefs({
      apiBaseUrlOverride: get().apiBaseUrlOverride,
      notificationPrefs: next,
      lastAuthUser: get().authUser,
    });
  },

  hydrateClientPrefs: async () => {
    try {
      const raw = await AsyncStorage.getItem(CLIENT_PREFS_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        apiBaseUrlOverride?: string | null;
        notificationPrefs?: Partial<NotificationPrefs>;
        lastAuthUser?: UserProfile | null;
      };
      set({
        apiBaseUrlOverride: parsed.apiBaseUrlOverride ?? null,
        notificationPrefs: {
          ...DEFAULT_NOTIFICATION_PREFS,
          ...(parsed.notificationPrefs ?? {}),
        },
      });
      return parsed.lastAuthUser ?? null;
    } catch {
      return null;
    }
  },
}));

async function persistClientPrefs(data: {
  apiBaseUrlOverride: string | null;
  notificationPrefs: NotificationPrefs;
  lastAuthUser?: UserProfile | null;
}): Promise<void> {
  try {
    await AsyncStorage.setItem(CLIENT_PREFS_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Non-fatal local persistence error
  }
}
