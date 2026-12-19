import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import {
  BUDGET_BAND_PAISE_RANGES,
  type BudgetBand,
  type CampusZone,
  type OpenTablePublicSummary,
} from '@bell2bite/contracts';
import { Bell2BiteApiError } from '@bell2bite/api-client';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import {
  CUISINE_OPTIONS,
  describeClientCacheState,
  formatBudgetBand,
  formatIsoDateTimeShort,
  formatSlugLabel,
  getJoinRequestStatusPresentation,
  getOpenTableStatusPresentation,
  haversineDistanceKm,
} from '@bell2bite/domain';
import {
  Button,
  Card,
  Chip,
  DataHonestyBanner,
  EmptyState,
  ErrorBanner,
  LoadingSkeletonCard,
  ScreenContainer,
  StatusPill,
} from '@bell2bite/mobile-ui';
import { CampusAfterClassMap } from '../../src/components/CampusAfterClassMap';
import {
  useCollegeSpotsQuery,
  useMeQuery,
  useOpenTablesQuery,
  useQuickRequestJoinMutation,
  useTimetableQuery,
  useVenuesQuery,
} from '../../src/hooks/useBell2BiteQueries';
import { useNetworkStatus } from '../../src/hooks/useNetworkStatus';

type AfterClassTab = 'explore' | 'mine';

export default function AfterClassScreen() {
  const router = useRouter();
  const { isConnected } = useNetworkStatus();
  const meQuery = useMeQuery();
  const timetableQuery = useTimetableQuery();
  const venuesQuery = useVenuesQuery();
  const collegeSpotsQuery = useCollegeSpotsQuery(meQuery.data?.user.primary_college_id);
  const quickJoinMutation = useQuickRequestJoinMutation();

  const [segment, setSegment] = useState<AfterClassTab>('explore');
  const [cuisineFilter, setCuisineFilter] = useState<string | undefined>(undefined);
  const [budgetFilter, setBudgetFilter] = useState<BudgetBand | undefined>(undefined);
  const [areaFilter, setAreaFilter] = useState<CampusZone | undefined>(undefined);
  const [selectedTable, setSelectedTable] = useState<OpenTablePublicSummary | null>(null);
  const [joinFeedback, setJoinFeedback] = useState<string | null>(null);

  const tablesQuery = useOpenTablesQuery({
    area_id: areaFilter,
    cuisine: cuisineFilter,
    budget_band: budgetFilter,
    include_full: true,
    real_only: true,
    limit: 30,
    offset: 0,
  });

  const timezone = timetableQuery.data?.timezone ?? 'Asia/Kolkata';

  // Strictly real users' active hosted tables only
  const realTables = useMemo(
    () => (tablesQuery.data?.items ?? []).filter((t) => !t.is_demo),
    [tablesQuery.data]
  );

  const visibleItems = useMemo(() => {
    if (segment === 'mine') {
      return realTables.filter((t) => t.viewer_is_host || t.viewer_request_status !== null);
    }
    return realTables;
  }, [realTables, segment]);

  const cacheBanner = describeClientCacheState({
    isConnected,
    dataUpdatedAtMs: tablesQuery.dataUpdatedAt ?? 0,
  });

  const apiErr = tablesQuery.error instanceof Bell2BiteApiError ? tablesQuery.error : null;

  const handleQuickJoin = async (tbl: OpenTablePublicSummary) => {
    setJoinFeedback(null);
    try {
      await quickJoinMutation.mutateAsync({
        tableId: tbl.id,
        note: 'Hey! Coming from nearby block — would love to join.',
      });
      setJoinFeedback(`Sent join request to ${tbl.host_display_name}!`);
      setSelectedTable(null);
    } catch (err) {
      setJoinFeedback(err instanceof Error ? err.message : 'Unable to send join request.');
    }
  };

  const nearbyVenues = useMemo(() => {
    const all = (venuesQuery.data?.items ?? [])
      .map((item) => item.venue)
      .filter((v) => v.shop_status !== 'permanently_closed');
    const locs = meQuery.data?.user.selected_locations ?? [];
    const primaryColId = meQuery.data?.user.primary_college_id;
    if (locs.length === 0 && !primaryColId) return all;
    return all.filter((v) => {
      if (primaryColId && v.college_id === primaryColId) return true;
      return locs.some((loc) => {
        if (loc.college_id && v.college_id === loc.college_id) return true;
        if (v.map_lat != null && v.map_lng != null) {
          return haversineDistanceKm(loc.lat, loc.lng, v.map_lat, v.map_lng) <= 8;
        }
        return false;
      });
    });
  }, [venuesQuery.data, meQuery.data]);

  const spots = collegeSpotsQuery.data?.items ?? [];

  const initials = (meQuery.data?.user.display_name || 'BB')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <ScreenContainer
      refreshing={tablesQuery.isRefetching}
      onRefresh={() => {
        void tablesQuery.refetch();
        void venuesQuery.refetch();
      }}
    >
      <View style={styles.canopyHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.badge}>AFTERCLASS · LIVE CAMPUS MAP</Text>
          <Text style={styles.title}>Share Meals Between Classes</Text>
          <Text style={styles.subtitle}>
            Real students hosting appear on the map · Teachers &amp; staff welcome too
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Button
            label="+ Host"
            onPress={() => router.push('/open-table/create')}
            style={{ backgroundColor: '#FF5A1F', minHeight: 38, paddingHorizontal: 12 }}
          />
          <Pressable
            onPress={() => router.push('/(tabs)/profile')}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: '#FF5A1F',
              borderWidth: 2,
              borderColor: '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: '900', color: '#FFFFFF' }}>{initials}</Text>
          </Pressable>
        </View>
      </View>

      <DataHonestyBanner state={cacheBanner} />

      {joinFeedback ? (
        <View style={styles.feedbackPill}>
          <Text style={styles.feedbackText}>{joinFeedback}</Text>
        </View>
      ) : null}

      {/* Interactive Real-User Campus Map */}
      <CampusAfterClassMap
        tables={realTables}
        venues={nearbyVenues}
        spots={spots}
        selectedTableId={selectedTable?.id ?? null}
        onSelectTable={(tbl) => setSelectedTable(tbl)}
      />

      {selectedTable ? (
        <Animated.View entering={FadeInDown.duration(220)}>
          <Card style={styles.selectedMapCard}>
            <View style={styles.cardTop}>
              <StatusPill label={selectedTable.area_label} tone="brand" compact />
              <Text style={styles.seatsText}>
                {selectedTable.seats_taken}/{selectedTable.capacity} seats filled
              </Text>
            </View>
            <Text style={styles.tableTitle}>{selectedTable.title}</Text>
            <Text style={styles.tableMeta}>
              Host: {selectedTable.host_display_name} · {formatSlugLabel(selectedTable.cuisine)} ·{' '}
              {formatBudgetBand(selectedTable.budget_band)}
            </Text>
            <View style={styles.mapCardActions}>
              {!selectedTable.viewer_is_host && !selectedTable.viewer_request_status ? (
                <Button
                  label="Request to Join"
                  loading={quickJoinMutation.isPending}
                  onPress={() => void handleQuickJoin(selectedTable)}
                  style={{ flex: 1, backgroundColor: '#FF5A1F' }}
                />
              ) : null}
              <Button
                label="Open Details"
                variant="outline"
                onPress={() =>
                  router.push({ pathname: '/open-table/[id]', params: { id: selectedTable.id } })
                }
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </Animated.View>
      ) : null}

      <View style={styles.segmentRow}>
        <Pressable
          onPress={() => setSegment('explore')}
          style={[styles.segmentBtn, segment === 'explore' && styles.segmentBtnActive]}
        >
          <Text style={[styles.segmentText, segment === 'explore' && styles.segmentTextActive]}>
            Live Hosts ({realTables.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setSegment('mine')}
          style={[styles.segmentBtn, segment === 'mine' && styles.segmentBtnActive]}
        >
          <Text style={[styles.segmentText, segment === 'mine' && styles.segmentTextActive]}>
            My Tables
          </Text>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        <Chip label="All Cravings" selected={!cuisineFilter} onPress={() => setCuisineFilter(undefined)} />
        {CUISINE_OPTIONS.map((c) => (
          <Chip
            key={c.slug}
            label={c.label}
            selected={cuisineFilter === c.slug}
            onPress={() => setCuisineFilter(cuisineFilter === c.slug ? undefined : c.slug)}
          />
        ))}
      </ScrollView>

      {tablesQuery.isLoading && !tablesQuery.data ? (
        <View style={styles.list}>
          <LoadingSkeletonCard lines={4} />
          <LoadingSkeletonCard lines={3} />
        </View>
      ) : tablesQuery.isError && !tablesQuery.data ? (
        <ErrorBanner
          title="Could not load live tables"
          message={apiErr?.message ?? 'Check connection and retry.'}
          onRetry={() => void tablesQuery.refetch()}
        />
      ) : visibleItems.length > 0 ? (
        <View style={styles.list}>
          {visibleItems.map((table) => {
            const statusMeta = getOpenTableStatusPresentation(table.status);
            const reqMeta = table.viewer_request_status
              ? getJoinRequestStatusPresentation(table.viewer_request_status)
              : null;

            return (
              <Pressable
                key={table.id}
                onPress={() =>
                  router.push({ pathname: '/open-table/[id]', params: { id: table.id } })
                }
              >
                <Card style={styles.tableCard}>
                  <View style={styles.cardTop}>
                    <StatusPill label={statusMeta.label} tone={statusMeta.tone} compact />
                    {table.viewer_is_host ? (
                      <StatusPill label="You are host" tone="brand" compact />
                    ) : reqMeta ? (
                      <StatusPill label={reqMeta.label} tone={reqMeta.tone} compact />
                    ) : null}
                  </View>

                  <Text style={styles.tableTitle}>{table.title}</Text>
                  <Text style={styles.tableMeta}>
                    {table.host_display_name} · {formatIsoDateTimeShort(table.start_at, timezone)}
                  </Text>

                  <View style={styles.tagRow}>
                    <StatusPill label={table.custom_spot_name || table.area_label} tone="neutral" compact />
                    <StatusPill label={formatSlugLabel(table.cuisine)} tone="neutral" compact />
                    <StatusPill label={formatBudgetBand(table.budget_band)} tone="neutral" compact />
                    {table.target_audience === 'all_campus' ? (
                      <StatusPill label="All Campus" tone="brand" compact />
                    ) : null}
                  </View>

                  {table.partner_venue_name ? (
                    <View style={{ marginTop: 4, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#160B3B' }}>
                          Reserved: {table.partner_venue_name}
                        </Text>
                        <StatusPill
                          label={
                            table.partner_ack_status === 'pending'
                              ? 'Awaiting Shop'
                              : `Partner ${table.partner_ack_status ?? 'none'}`
                          }
                          tone={
                            table.partner_ack_status === 'accepted'
                              ? 'success'
                              : table.partner_ack_status === 'declined'
                                ? 'danger'
                                : 'warning'
                          }
                          compact
                        />
                      </View>
                      {table.partner_ack_status === 'declined' && table.partner_decline_reason ? (
                        <Text style={{ fontSize: 11, color: '#B91C1C', fontWeight: '700' }}>
                          Reason: {table.partner_decline_reason}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={styles.capacityRow}>
                    <Text style={styles.seatsText}>
                      {table.seats_taken}/{table.capacity} seats · {table.remaining_seats} left
                    </Text>
                    <Text style={styles.privacyHint}>Meetup note unlocked on accept</Text>
                  </View>
                </Card>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <EmptyState
          icon="people-outline"
          title={segment === 'mine' ? 'No active hosted or joined tables' : 'No live hosts right now'}
          description="Only real verified users who tap + Host Table appear on the campus map. Be the first to host one!"
          actionLabel="Host Open Table"
          onAction={() => router.push('/open-table/create')}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  canopyHeader: {
    backgroundColor: '#160B3B',
    borderRadius: radii.xl,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  badge: { fontSize: 10, fontWeight: '900', color: '#B6F542', letterSpacing: 1 },
  title: { ...typography.h2, color: '#FFFFFF', marginTop: 2 },
  subtitle: { ...typography.micro, color: '#CBD5E1', marginTop: 2 },
  feedbackPill: {
    backgroundColor: '#ECFDF5',
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  feedbackText: { ...typography.captionMedium, color: '#065F46' },
  selectedMapCard: {
    borderColor: '#FF5A1F',
    borderWidth: 1.5,
    gap: spacing.xs,
  },
  mapCardActions: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.pill,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: { backgroundColor: '#160B3B' },
  segmentText: { ...typography.captionMedium, color: colors.inkSecondary },
  segmentTextActive: { color: '#B6F542', fontWeight: '800' },
  filterRow: { gap: spacing.xs, paddingRight: spacing.md },
  list: { gap: spacing.sm },
  tableCard: { gap: spacing.xs },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.xs },
  tableTitle: { ...typography.h3, color: '#160B3B' },
  tableMeta: { ...typography.caption, color: colors.inkSecondary },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  capacityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  seatsText: { ...typography.captionMedium, color: '#FF5A1F' },
  privacyHint: { ...typography.micro, color: colors.inkMuted },
});
