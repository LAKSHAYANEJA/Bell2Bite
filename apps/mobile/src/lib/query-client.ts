import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';
import { Bell2BiteApiError } from '@bell2bite/api-client';

const QUERY_SNAPSHOT_PREFIX = 'bell2bite_query_snapshot_v1:';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 24 * 60 * 60 * 1000,
      retry: (failureCount, error) => {
        if (error instanceof Bell2BiteApiError) {
          if (error.statusCode >= 400 && error.statusCode < 500 && error.statusCode !== 429) {
            return false;
          }
        }
        return failureCount < 2;
      },
      refetchOnReconnect: true,
    },
    mutations: {
      retry: false,
    },
  },
});

interface SnapshotPayload {
  savedAt: number;
  entries: Array<{ queryKey: unknown[]; data: unknown; dataUpdatedAt: number }>;
}

const PERSISTED_ROOT_KEYS = new Set([
  'me',
  'timetable',
  'meal-windows',
  'discovery',
  'open-tables',
  'cravegraph-insights',
]);

/**
 * Persists only non-sensitive server query snapshots scoped by user ID
 * so poor/offline networks still display clearly-labelled cached data.
 * Never persists auth tokens or private credentials.
 */
export async function saveOfflineQuerySnapshot(userId: string): Promise<void> {
  try {
    const entries = queryClient
      .getQueryCache()
      .getAll()
      .filter((q) => {
        const root = String(q.queryKey[0] ?? '');
        return (
          PERSISTED_ROOT_KEYS.has(root) &&
          q.state.status === 'success' &&
          q.state.data !== undefined
        );
      })
      .map((q) => ({
        queryKey: [...q.queryKey],
        data: q.state.data,
        dataUpdatedAt: q.state.dataUpdatedAt,
      }));

    const payload: SnapshotPayload = { savedAt: Date.now(), entries };
    await AsyncStorage.setItem(
      `${QUERY_SNAPSHOT_PREFIX}${userId}`,
      JSON.stringify(payload)
    );
  } catch {
    // Non-fatal offline cache save error
  }
}

export async function restoreOfflineQuerySnapshot(userId: string): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(`${QUERY_SNAPSHOT_PREFIX}${userId}`);
    if (!raw) return;
    const payload = JSON.parse(raw) as SnapshotPayload;
    if (!Array.isArray(payload.entries)) return;
    for (const entry of payload.entries) {
      queryClient.setQueryData(entry.queryKey, entry.data, {
        updatedAt: entry.dataUpdatedAt,
      });
    }
  } catch {
    // Non-fatal offline cache restore error
  }
}

export async function clearOfflineQuerySnapshot(userId?: string | null): Promise<void> {
  queryClient.clear();
  try {
    if (userId) {
      await AsyncStorage.removeItem(`${QUERY_SNAPSHOT_PREFIX}${userId}`);
    } else {
      const keys = await AsyncStorage.getAllKeys();
      const target = keys.filter((k) => k.startsWith(QUERY_SNAPSHOT_PREFIX));
      if (target.length > 0) {
        await AsyncStorage.multiRemove(target);
      }
    }
  } catch {
    // Ignore storage cleanup error
  }
}
