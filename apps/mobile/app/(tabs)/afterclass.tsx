import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  BUDGET_BAND_PAISE_RANGES,
  CAMPUS_ZONE_METADATA,
  type BudgetBand,
  type CampusZone,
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
import {
  useMeQuery,
  useOpenTablesQuery,
  useTimetableQuery,
} from '../../src/hooks/useBell2BiteQueries';
import { useNetworkStatus } from '../../src/hooks/useNetworkStatus';

type AfterClassTab = 'explore' | 'mine';

export default function AfterClassScreen() {
  const router = useRouter();
  const { isConnected } = useNetworkStatus();
  const meQuery = useMeQuery();
  const timetableQuery = useTimetableQuery();

  const [segment, setSegment] = useState<AfterClassTab>('explore');
  const [areaFilter, setAreaFilter] = useState<CampusZone | undefined>(undefined);
  const [cuisineFilter, setCuisineFilter] = useState<string | undefined>(undefined);
  const [budgetFilter, setBudgetFilter] = useState<BudgetBand | undefined>(undefined);
  const [includeFull, setIncludeFull] = useState(false);
  const [limit, setLimit] = useState(20);

  const tablesQuery = useOpenTablesQuery({
    area_id: areaFilter,
    cuisine: cuisineFilter,
    budget_band: budgetFilter,
    include_full: segment === 'mine' ? true : includeFull,
    limit,
    offset: 0,
  });

  const timezone = timetableQuery.data?.timezone ?? 'Asia/Kolkata';
  const canStudentAct = meQuery.data?.user.role !== 'partner_viewer';

  const visibleItems = useMemo(() => {
    const items = tablesQuery.data?.items ?? [];
    if (segment === 'mine') {
      return items.filter(
        (t) => t.viewer_is_host || t.viewer_request_status !== null
      );
    }
    return items;
  }, [tablesQuery.data, segment]);

  const cacheBanner = describeClientCacheState({
    isConnected,
    dataUpdatedAtMs: tablesQuery.dataUpdatedAt ?? 0,
  });

  const apiErr =
    tablesQuery.error instanceof Bell2BiteApiError ? tablesQuery.error : null;

  return (
    <ScreenContainer
      refreshing={tablesQuery.isRefetching}
      onRefresh={() => void tablesQuery.refetch()}
    >
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.title}>AfterClass</Text>
          <Text style={styles.subtitle}>
            Opt-in campus Open Tables · Privacy-gated meetups
          </Text>
        </View>
        {canStudentAct ? (
          <Button
            label="+ Host Table"
            onPress={() => router.push('/open-table/create')}
            style={styles.hostBtn}
          />
        ) : null}
      </View>

      <DataHonestyBanner state={cacheBanner} />

      {!canStudentAct ? (
        <Card muted>
          <Text style={styles.roleNote}>
            Signed in as Partner Viewer. Viewing Open Tables is allowed, while hosting
            or requesting seats requires a student account.
          </Text>
        </Card>
      ) : null}

      <View style={styles.segmentRow}>
        <Pressable
          onPress={() => setSegment('explore')}
          style={[
            styles.segmentBtn,
            segment === 'explore' && styles.segmentBtnActive,
          ]}
          accessibilityRole="button"
        >
          <Text
            style={[
              typography.bodySemibold,
              segment === 'explore'
                ? styles.segmentTextActive
                : styles.segmentTextInactive,
            ]}
          >
            Explore Tables
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setSegment('mine')}
          style={[
            styles.segmentBtn,
            segment === 'mine' && styles.segmentBtnActive,
          ]}
          accessibilityRole="button"
        >
          <Text
            style={[
              typography.bodySemibold,
              segment === 'mine'
                ? styles.segmentTextActive
                : styles.segmentTextInactive,
            ]}
          >
            My Tables
          </Text>
        </Pressable>
      </View>

      <View style={styles.filters}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Chip
            label="All zones"
            selected={!areaFilter}
            onPress={() => setAreaFilter(undefined)}
          />
          {(Object.keys(CAMPUS_ZONE_METADATA) as CampusZone[]).map((z) => (
            <Chip
              key={z}
              label={CAMPUS_ZONE_METADATA[z].label}
              selected={areaFilter === z}
              onPress={() => setAreaFilter(areaFilter === z ? undefined : z)}
            />
          ))}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Chip
            label="All cuisines"
            selected={!cuisineFilter}
            onPress={() => setCuisineFilter(undefined)}
          />
          {CUISINE_OPTIONS.map((c) => (
            <Chip
              key={c.slug}
              label={c.label}
              selected={cuisineFilter === c.slug}
              onPress={() =>
                setCuisineFilter(cuisineFilter === c.slug ? undefined : c.slug)
              }
            />
          ))}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Chip
            label="Any budget"
            selected={!budgetFilter}
            onPress={() => setBudgetFilter(undefined)}
          />
          {(Object.keys(BUDGET_BAND_PAISE_RANGES) as BudgetBand[]).map((b) => (
            <Chip
              key={b}
              label={BUDGET_BAND_PAISE_RANGES[b].label}
              selected={budgetFilter === b}
              onPress={() => setBudgetFilter(budgetFilter === b ? undefined : b)}
            />
          ))}
        </ScrollView>

        {segment === 'explore' ? (
          <View style={styles.toggleRow}>
            <Text style={styles.toggleLabel}>Include full tables</Text>
            <Switch
              value={includeFull}
              onValueChange={setIncludeFull}
              trackColor={{ false: colors.borderStrong, true: colors.brandPrimary }}
            />
          </View>
        ) : null}
      </View>

      {tablesQuery.isLoading && !tablesQuery.data ? (
        <View style={styles.list}>
          <LoadingSkeletonCard lines={4} />
          <LoadingSkeletonCard lines={4} />
        </View>
      ) : tablesQuery.isError && !tablesQuery.data ? (
        <ErrorBanner
          title="Could not load Open Tables"
          message={apiErr?.message ?? 'Check connection and retry.'}
          requestId={apiErr?.requestId}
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
                  router.push({
                    pathname: '/open-table/[id]',
                    params: { id: table.id },
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`View ${table.title}`}
              >
                <Card style={styles.tableCard}>
                  <View style={styles.cardTop}>
                    <StatusPill
                      label={statusMeta.label}
                      tone={statusMeta.tone}
                      compact
                    />
                    {table.viewer_is_host ? (
                      <StatusPill label="You are host" tone="brand" compact />
                    ) : reqMeta ? (
                      <StatusPill label={reqMeta.label} tone={reqMeta.tone} compact />
                    ) : null}
                  </View>

                  <Text style={styles.tableTitle}>{table.title}</Text>
                  <Text style={styles.tableMeta}>
                    Hosted by {table.host_display_name} ·{' '}
                    {formatIsoDateTimeShort(table.start_at, timezone)}
                  </Text>

                  <View style={styles.tagRow}>
                    <StatusPill label={table.area_label} tone="neutral" compact />
                    <StatusPill
                      label={formatSlugLabel(table.cuisine)}
                      tone="neutral"
                      compact
                    />
                    <StatusPill
                      label={formatBudgetBand(table.budget_band)}
                      tone="neutral"
                      compact
                    />
                  </View>

                  <View style={styles.capacityRow}>
                    <Text style={styles.seatsText}>
                      {table.seats_taken}/{table.capacity} seats taken ·{' '}
                      {table.remaining_seats} left
                    </Text>
                    <Text style={styles.privacyHint}>
                      Venue note shared after acceptance
                    </Text>
                  </View>
                </Card>
              </Pressable>
            );
          })}

          {tablesQuery.data?.pagination.has_more ? (
            <Button
              label="Load more tables"
              variant="outline"
              onPress={() => setLimit((prev) => prev + 20)}
              loading={tablesQuery.isFetching}
            />
          ) : null}
        </View>
      ) : (
        <EmptyState
          icon="people-outline"
          title={
            segment === 'mine'
              ? 'No hosted or joined tables yet'
              : 'No matching Open Tables'
          }
          description={
            segment === 'mine'
              ? 'Host an Open Table or request to join one from Explore.'
              : 'Try broadening your zone, cuisine, or budget filters.'
          }
          actionLabel={
            segment === 'mine' && canStudentAct
              ? 'Host Open Table'
              : areaFilter || cuisineFilter || budgetFilter
                ? 'Clear Filters'
                : undefined
          }
          onAction={() => {
            if (segment === 'mine' && canStudentAct) {
              router.push('/open-table/create');
            } else {
              setAreaFilter(undefined);
              setCuisineFilter(undefined);
              setBudgetFilter(undefined);
            }
          }}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerLeft: { flex: 1, gap: 2 },
  title: { ...typography.h1, color: colors.inkPrimary },
  subtitle: { ...typography.caption, color: colors.inkSecondary },
  hostBtn: { minHeight: 40, paddingHorizontal: spacing.md },
  roleNote: { ...typography.caption, color: colors.inkSecondary },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.sm,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: colors.surface,
  },
  segmentTextActive: { color: colors.brandPrimary },
  segmentTextInactive: { color: colors.inkSecondary },
  filters: { gap: spacing.xs },
  filterRow: { gap: spacing.xs, paddingRight: spacing.md },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  toggleLabel: { ...typography.captionMedium, color: colors.inkPrimary },
  list: { gap: spacing.sm },
  tableCard: { gap: spacing.xs },
  cardTop: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  tableTitle: { ...typography.h3, color: colors.inkPrimary },
  tableMeta: { ...typography.caption, color: colors.inkSecondary },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  capacityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    gap: spacing.sm,
  },
  seatsText: { ...typography.captionMedium, color: colors.brandSecondary },
  privacyHint: { ...typography.micro, color: colors.inkMuted },
});
