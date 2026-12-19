import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateOpenTableRequest,
  JoinRequestDecision,
  PutTimetableRequest,
  ReportReasonCode,
  ReportTargetType,
  UpdateConsentRequest,
  UpdatePreferencesRequest,
} from '@bell2bite/contracts';
import type {
  CraveGraphInsightsParams,
  DiscoveryParams,
  OpenTablesListParams,
} from '@bell2bite/api-client';
import { apiClient } from '../lib/api';
import { saveOfflineQuerySnapshot } from '../lib/query-client';
import { useAppStore } from '../store/app-store';

export function useMeQuery() {
  const userId = useAppStore((s) => s.authUser?.id);
  const query = useQuery({
    queryKey: ['me'],
    queryFn: () => apiClient.me.get(),
    enabled: Boolean(userId),
  });

  useEffect(() => {
    if (query.isSuccess && userId) {
      void saveOfflineQuerySnapshot(userId);
    }
  }, [query.isSuccess, query.dataUpdatedAt, userId]);

  return query;
}

export function useTimetableQuery() {
  const userId = useAppStore((s) => s.authUser?.id);
  const query = useQuery({
    queryKey: ['timetable'],
    queryFn: () => apiClient.timetable.get(),
    enabled: Boolean(userId),
  });

  useEffect(() => {
    if (query.isSuccess && userId) {
      void saveOfflineQuerySnapshot(userId);
    }
  }, [query.isSuccess, query.dataUpdatedAt, userId]);

  return query;
}

export function useMealWindowsQuery(date: string) {
  const userId = useAppStore((s) => s.authUser?.id);
  const query = useQuery({
    queryKey: ['meal-windows', date],
    queryFn: () => apiClient.mealWindows.get({ date }),
    enabled: Boolean(userId && date),
  });

  useEffect(() => {
    if (query.isSuccess && userId) {
      void saveOfflineQuerySnapshot(userId);
    }
  }, [query.isSuccess, query.dataUpdatedAt, userId]);

  return query;
}

export function useDiscoveryQuery(params: DiscoveryParams) {
  const userId = useAppStore((s) => s.authUser?.id);
  const query = useQuery({
    queryKey: ['discovery', params],
    queryFn: () => apiClient.discovery.getRestaurants(params),
    enabled: Boolean(userId),
    refetchInterval: 15_000,
  });

  useEffect(() => {
    if (query.isSuccess && userId) {
      void saveOfflineQuerySnapshot(userId);
    }
  }, [query.isSuccess, query.dataUpdatedAt, userId]);

  return query;
}

export function useOpenTablesQuery(params: OpenTablesListParams) {
  const userId = useAppStore((s) => s.authUser?.id);
  const query = useQuery({
    queryKey: ['open-tables', params],
    queryFn: () => apiClient.openTables.list(params),
    enabled: Boolean(userId),
    refetchInterval: 15_000,
  });

  useEffect(() => {
    if (query.isSuccess && userId) {
      void saveOfflineQuerySnapshot(userId);
    }
  }, [query.isSuccess, query.dataUpdatedAt, userId]);

  return query;
}

export function useOpenTableDetailQuery(id: string | undefined) {
  const userId = useAppStore((s) => s.authUser?.id);
  return useQuery({
    queryKey: ['open-table', id],
    queryFn: () => apiClient.openTables.get(id!),
    enabled: Boolean(userId && id),
  });
}

export function useCraveGraphInsightsQuery(params: CraveGraphInsightsParams) {
  const userId = useAppStore((s) => s.authUser?.id);
  const query = useQuery({
    queryKey: ['cravegraph-insights', params],
    queryFn: () => apiClient.cravegraph.getInsights(params),
    enabled: Boolean(userId),
  });

  useEffect(() => {
    if (query.isSuccess && userId) {
      void saveOfflineQuerySnapshot(userId);
    }
  }, [query.isSuccess, query.dataUpdatedAt, userId]);

  return query;
}

export function useBlocksQuery() {
  const userId = useAppStore((s) => s.authUser?.id);
  return useQuery({
    queryKey: ['moderation-blocks'],
    queryFn: () => apiClient.moderation.listBlocks(),
    enabled: Boolean(userId),
  });
}

export function useUpdatePreferencesMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdatePreferencesRequest) =>
      apiClient.me.updatePreferences(input),
    onSuccess: (updated) => {
      qc.setQueryData(['me'], updated);
      void qc.invalidateQueries({ queryKey: ['meal-windows'] });
      void qc.invalidateQueries({ queryKey: ['discovery'] });
    },
  });
}

export function useUpdateConsentMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateConsentRequest) => apiClient.me.updateConsent(input),
    onSuccess: (updated) => {
      qc.setQueryData(['me'], updated);
    },
  });
}

export function useUpdateTimetableMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PutTimetableRequest) => apiClient.timetable.update(input),
    onSuccess: (updated) => {
      qc.setQueryData(['timetable'], updated);
      void qc.invalidateQueries({ queryKey: ['meal-windows'] });
      void qc.invalidateQueries({ queryKey: ['discovery'] });
    },
  });
}

export function useCreateOpenTableMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateOpenTableRequest) => apiClient.openTables.create(input),
    onSuccess: (created) => {
      qc.setQueryData(['open-table', created.id], created);
      void qc.invalidateQueries({ queryKey: ['open-tables'] });
    },
  });
}

export function useCancelOpenTableMutation(tableId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.openTables.cancel(tableId),
    onSuccess: (updated) => {
      qc.setQueryData(['open-table', tableId], updated);
      void qc.invalidateQueries({ queryKey: ['open-tables'] });
    },
  });
}

export function useRequestJoinMutation(tableId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (note?: string | null) => apiClient.openTables.requestJoin(tableId, note),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['open-table', tableId] });
      void qc.invalidateQueries({ queryKey: ['open-tables'] });
    },
  });
}

export function useDecideJoinRequestMutation(tableId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: { requestId: string; decision: JoinRequestDecision }) =>
      apiClient.openTables.decideJoinRequest(tableId, params.requestId, params.decision),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['open-table', tableId] });
      void qc.invalidateQueries({ queryKey: ['open-tables'] });
    },
  });
}

export function useBlockUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (blockedUserId: string) => apiClient.moderation.blockUser(blockedUserId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['moderation-blocks'] });
      void qc.invalidateQueries({ queryKey: ['open-tables'] });
    },
  });
}

export function useUnblockUserMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (blockedUserId: string) => apiClient.moderation.unblockUser(blockedUserId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['moderation-blocks'] });
      void qc.invalidateQueries({ queryKey: ['open-tables'] });
    },
  });
}

export function useCreateReportMutation() {
  return useMutation({
    mutationFn: (input: {
      target_type: ReportTargetType;
      target_id: string;
      reason_code: ReportReasonCode;
      details?: string | null;
    }) => apiClient.moderation.createReport(input),
  });
}

export function useVenuesQuery() {
  return useQuery({
    queryKey: ['campus-venues'],
    queryFn: () => apiClient.discovery.getVenues(),
    refetchInterval: 15_000,
  });
}

export function useCollegeSpotsQuery(collegeId: string | null | undefined) {
  const userId = useAppStore((s) => s.authUser?.id);
  return useQuery({
    queryKey: ['college-spots', collegeId],
    queryFn: () => apiClient.colleges.listSpots(collegeId!),
    enabled: Boolean(userId && collegeId),
    refetchInterval: 30_000,
  });
}

export function useNotificationsQuery() {
  const userId = useAppStore((s) => s.authUser?.id);
  return useQuery({
    queryKey: ['notifications', userId],
    queryFn: () => apiClient.notifications.list(),
    enabled: Boolean(userId),
    refetchInterval: 8_000,
  });
}

export function useMarkNotificationReadMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.notifications.markRead(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.notifications.markAllRead(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useMyOrdersQuery() {
  const userId = useAppStore((s) => s.authUser?.id);
  return useQuery({
    queryKey: ['my-campus-orders', userId],
    queryFn: () => apiClient.orders.listMine(),
    enabled: Boolean(userId),
    refetchInterval: 12_000,
  });
}

export function usePlaceOrderMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof apiClient.orders.place>[0]) =>
      apiClient.orders.place(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['my-campus-orders'] });
      void qc.invalidateQueries({ queryKey: ['discovery'] });
      void qc.invalidateQueries({ queryKey: ['campus-venues'] });
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useQuickRequestJoinMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: { tableId: string; note?: string | null }) =>
      apiClient.openTables.requestJoin(params.tableId, params.note),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['open-tables'] });
    },
  });
}
