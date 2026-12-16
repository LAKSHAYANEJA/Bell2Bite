import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import {
  BUDGET_BAND_PAISE_RANGES,
  CAMPUS_ZONE_METADATA,
  type BudgetBand,
  type CampusZone,
} from '@bell2bite/contracts';
import { Bell2BiteApiError } from '@bell2bite/api-client';
import { colors, motion, radii, spacing, typography } from '@bell2bite/design-tokens';
import {
  CUISINE_OPTIONS,
  describeClientCacheState,
  formatCampusZone,
  formatPaiseToInr,
  formatSlugLabel,
  getMealWindowStatusLabel,
  getProviderFreshnessPresentation,
  getScoreBandPresentation,
  getTodayIsoDateInTimezone,
  REASON_CODE_LABELS,
  SHORT_GAP_REASON_LABELS,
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
  SectionHeader,
  StatusPill,
} from '@bell2bite/mobile-ui';
import { ALLOW_DEMO_AUTH } from '../../src/config/env';
import { useAnalyticsCapture } from '../../src/hooks/useAnalyticsCapture';
import {
  useDiscoveryQuery,
  useMealWindowsQuery,
  useMeQuery,
} from '../../src/hooks/useBell2BiteQueries';
import { useNetworkStatus } from '../../src/hooks/useNetworkStatus';
import { useAppStore } from '../../src/store/app-store';

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export default function HomeBell2BiteScreen() {
  const router = useRouter();
  const { isConnected } = useNetworkStatus();

  const authUser = useAppStore((s) => s.authUser);
  const selectedDate = useAppStore((s) => s.selectedDate);
  const setSelectedDate = useAppStore((s) => s.setSelectedDate);
  const selectedWindowId = useAppStore((s) => s.selectedWindowId);
  const setSelectedWindowId = useAppStore((s) => s.setSelectedWindowId);

  const [cuisineFilter, setCuisineFilter] = useState<string | undefined>(undefined);
  const [budgetFilter, setBudgetFilter] = useState<BudgetBand | undefined>(undefined);
  const [areaFilter, setAreaFilter] = useState<CampusZone | undefined>(undefined);

  const meQuery = useMeQuery();
  const windowsQuery = useMealWindowsQuery(selectedDate);
  const discoveryParams = useMemo(
    () => ({
      date: selectedDate,
      window_id: selectedWindowId ?? undefined,
      cuisine: cuisineFilter,
      budget_band: budgetFilter,
      area_id: areaFilter,
    }),
    [selectedDate, selectedWindowId, cuisineFilter, budgetFilter, areaFilter]
  );
  const discoveryQuery = useDiscoveryQuery(discoveryParams);
  const { captureEvent } = useAnalyticsCapture(meQuery.data);

  const windowsData = windowsQuery.data;
  const activeWindow = useMemo(() => {
    if (!windowsData || windowsData.windows.length === 0) return null;
    if (selectedWindowId) {
      const found = windowsData.windows.find((w) => w.id === selectedWindowId);
      if (found) return found;
    }
    return windowsData.windows[0];
  }, [windowsData, selectedWindowId]);

  const cacheBannerState = describeClientCacheState({
    isConnected,
    dataUpdatedAtMs: Math.max(
      windowsQuery.dataUpdatedAt ?? 0,
      discoveryQuery.dataUpdatedAt ?? 0
    ),
  });

  const isRefreshing =
    windowsQuery.isRefetching || discoveryQuery.isRefetching || meQuery.isRefetching;

  const handleRefresh = () => {
    void Promise.all([
      meQuery.refetch(),
      windowsQuery.refetch(),
      discoveryQuery.refetch(),
    ]);
  };

  const emitFilterEvent = (nextCuisine?: string, nextBudget?: BudgetBand, nextArea?: CampusZone) => {
    void captureEvent({
      event_type: 'filter_applied',
      coarse_area: nextArea ?? meQuery.data?.user.campus_zone_id ?? 'north_quad',
      cuisine: nextCuisine ?? 'unspecified',
      budget_band: nextBudget ?? null,
    });
  };

  const todayLocal = getTodayIsoDateInTimezone(windowsData?.timezone ?? 'Asia/Kolkata');

  const discoveryErr =
    discoveryQuery.error instanceof Bell2BiteApiError ? discoveryQuery.error : null;
  const windowsErr =
    windowsQuery.error instanceof Bell2BiteApiError ? windowsQuery.error : null;

  const freshnessMeta = discoveryQuery.data
    ? getProviderFreshnessPresentation(
        discoveryQuery.data.freshness,
        discoveryQuery.data.fallback_used
      )
    : null;

  return (
    <ScreenContainer refreshing={isRefreshing} onRefresh={handleRefresh}>
      <View style={styles.topHeader}>
        <View style={styles.topHeaderLeft}>
          <Text style={styles.greeting}>
            Hi {meQuery.data?.user.display_name ?? authUser?.display_name ?? 'there'}
          </Text>
          <Text style={styles.subtitle}>
            Bell2Bite · Safe meal windows around your classes
          </Text>
        </View>
        {meQuery.data?.user.campus_zone_id ? (
          <StatusPill
            label={formatCampusZone(meQuery.data.user.campus_zone_id)}
            tone="neutral"
            compact
          />
        ) : null}
      </View>

      <DataHonestyBanner state={cacheBannerState} />

      <Card style={styles.dateBarCard}>
        <View style={styles.dateRow}>
          <Pressable
            onPress={() => setSelectedDate(shiftIsoDate(selectedDate, -1))}
            style={styles.stepBtn}
            accessibilityRole="button"
            accessibilityLabel="Previous day"
          >
            <Ionicons name="chevron-back" size={18} color={colors.inkPrimary} />
          </Pressable>
          <View style={styles.dateCenter}>
            <Text style={styles.dateValue}>{selectedDate}</Text>
            <Text style={styles.dateMeta}>
              {windowsData
                ? `${windowsData.weekday.toUpperCase()} · ${windowsData.timezone}`
                : 'Selected schedule date'}
            </Text>
          </View>
          <Pressable
            onPress={() => setSelectedDate(shiftIsoDate(selectedDate, 1))}
            style={styles.stepBtn}
            accessibilityRole="button"
            accessibilityLabel="Next day"
          >
            <Ionicons name="chevron-forward" size={18} color={colors.inkPrimary} />
          </Pressable>
        </View>
        <View style={styles.dateQuickRow}>
          <Chip
            label="Today"
            selected={selectedDate === todayLocal}
            onPress={() => setSelectedDate(todayLocal)}
          />
          {ALLOW_DEMO_AUTH ? (
            <Chip
              label="Demo Tue (2026-12-15)"
              selected={selectedDate === '2026-12-15'}
              onPress={() => setSelectedDate('2026-12-15')}
            />
          ) : null}
        </View>
      </Card>

      {windowsQuery.isLoading && !windowsData ? (
        <LoadingSkeletonCard lines={4} />
      ) : windowsQuery.isError && !windowsData ? (
        <ErrorBanner
          title="Could not calculate meal windows"
          message={windowsErr?.message ?? 'Check connection and retry.'}
          requestId={windowsErr?.requestId}
          onRetry={() => void windowsQuery.refetch()}
        />
      ) : windowsData && activeWindow ? (
        <Animated.View entering={FadeInDown.duration(motion.normalMs)}>
          <Card style={styles.heroCard}>
            <View style={styles.heroTop}>
              <StatusPill
                label={getMealWindowStatusLabel(windowsData.status)}
                tone="success"
                compact
              />
              <Text style={styles.versionTag}>
                v{windowsData.timetable_version}
                {windowsData.cache_hit ? ' · cached' : ''}
              </Text>
            </View>

            <View style={styles.heroMain}>
              <Text style={styles.heroMinutes}>
                {activeWindow.available_minutes} min
              </Text>
              <Text style={styles.heroSub}>
                usable break · {activeWindow.start} – {activeWindow.end}
              </Text>
            </View>

            <View style={styles.heroInfoGrid}>
              <View style={styles.heroInfoRow}>
                <Ionicons name="school-outline" size={16} color={colors.brandSecondary} />
                <Text style={styles.heroInfoText}>
                  {activeWindow.next_class_at
                    ? `Next class at ${activeWindow.next_class_at}${
                        activeWindow.next_class_label
                          ? ` (${activeWindow.next_class_label})`
                          : ''
                      }`
                    : 'No remaining classes after this window'}
                </Text>
              </View>
              <View style={styles.heroInfoRow}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={16}
                  color={colors.success}
                />
                <Text style={styles.heroInfoText}>
                  {activeWindow.safety_buffer_minutes > 0
                    ? `${activeWindow.safety_buffer_minutes} min arrival buffer protected before class`
                    : 'Evening open window (no next-class buffer needed)'}
                </Text>
              </View>
            </View>

            {windowsData.windows.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.windowPills}
              >
                {windowsData.windows.map((w) => (
                  <Chip
                    key={w.id}
                    label={`${w.start}–${w.end} (${w.available_minutes}m)`}
                    selected={w.id === activeWindow.id}
                    onPress={() => setSelectedWindowId(w.id)}
                  />
                ))}
              </ScrollView>
            ) : null}

            {windowsData.short_gaps.length > 0 ? (
              <View style={styles.shortGapsBox}>
                <Text style={styles.shortGapsTitle}>
                  Excluded short breaks ({windowsData.short_gaps.length})
                </Text>
                {windowsData.short_gaps.slice(0, 2).map((g, i) => (
                  <Text key={`${g.start}-${i}`} style={styles.shortGapItem}>
                    • {g.start}–{g.end} ({g.raw_minutes}m):{' '}
                    {SHORT_GAP_REASON_LABELS[g.reason]}
                  </Text>
                ))}
              </View>
            ) : null}
          </Card>
        </Animated.View>
      ) : windowsData ? (
        <EmptyState
          icon="calendar-outline"
          title={
            windowsData.status === 'no_timetable'
              ? 'Add your weekly timetable'
              : 'Free day — no class gaps to constrain meals'
          }
          description={
            windowsData.status === 'no_timetable'
              ? 'Save your class slots once and Bell2Bite will compute safe meal windows with arrival buffers.'
              : 'No active classes were found on this day. Switch dates or edit your weekly timetable.'
          }
          actionLabel="Open Schedule"
          onAction={() => router.push('/(tabs)/schedule')}
        />
      ) : null}

      <SectionHeader
        title="Time-Aware Food Discovery"
        subtitle={
          activeWindow
            ? `Ranked for your ${activeWindow.available_minutes}-min window`
            : 'Select a day with an active meal window'
        }
        rightSlot={
          cuisineFilter || budgetFilter || areaFilter ? (
            <Pressable
              onPress={() => {
                setCuisineFilter(undefined);
                setBudgetFilter(undefined);
                setAreaFilter(undefined);
              }}
              accessibilityRole="button"
            >
              <Text style={styles.clearLink}>Clear</Text>
            </Pressable>
          ) : null
        }
      />

      <View style={styles.filtersGroup}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Chip
            label="All cuisines"
            selected={!cuisineFilter}
            onPress={() => {
              setCuisineFilter(undefined);
              emitFilterEvent(undefined, budgetFilter, areaFilter);
            }}
          />
          {CUISINE_OPTIONS.map((c) => (
            <Chip
              key={c.slug}
              label={c.label}
              selected={cuisineFilter === c.slug}
              onPress={() => {
                const next = cuisineFilter === c.slug ? undefined : c.slug;
                setCuisineFilter(next);
                emitFilterEvent(next, budgetFilter, areaFilter);
              }}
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
            onPress={() => {
              setBudgetFilter(undefined);
              emitFilterEvent(cuisineFilter, undefined, areaFilter);
            }}
          />
          {(Object.keys(BUDGET_BAND_PAISE_RANGES) as BudgetBand[]).map((band) => (
            <Chip
              key={band}
              label={BUDGET_BAND_PAISE_RANGES[band].label}
              selected={budgetFilter === band}
              onPress={() => {
                const next = budgetFilter === band ? undefined : band;
                setBudgetFilter(next);
                emitFilterEvent(cuisineFilter, next, areaFilter);
              }}
            />
          ))}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Chip
            label="All zones"
            selected={!areaFilter}
            onPress={() => {
              setAreaFilter(undefined);
              emitFilterEvent(cuisineFilter, budgetFilter, undefined);
            }}
          />
          {(Object.keys(CAMPUS_ZONE_METADATA) as CampusZone[]).map((zone) => (
            <Chip
              key={zone}
              label={CAMPUS_ZONE_METADATA[zone].label}
              selected={areaFilter === zone}
              onPress={() => {
                const next = areaFilter === zone ? undefined : zone;
                setAreaFilter(next);
                emitFilterEvent(cuisineFilter, budgetFilter, next);
              }}
            />
          ))}
        </ScrollView>
      </View>

      {freshnessMeta && discoveryQuery.data ? (
        <Card muted style={styles.freshnessCard}>
          <View style={styles.freshnessHeader}>
            <StatusPill
              label={freshnessMeta.label}
              tone={freshnessMeta.tone}
              compact
            />
            <Text style={styles.modelLabel}>
              {discoveryQuery.data.model_version}
            </Text>
          </View>
          <Text style={styles.freshnessDetail}>
            {freshnessMeta.detail}
            {cacheBannerState.isOfflineOrStale
              ? ' Showing cached client snapshot; live availability/ETA not guaranteed.'
              : ''}
          </Text>
        </Card>
      ) : null}

      {discoveryQuery.isLoading && !discoveryQuery.data ? (
        <View style={styles.list}>
          <LoadingSkeletonCard lines={4} />
          <LoadingSkeletonCard lines={4} />
        </View>
      ) : discoveryQuery.isError && !discoveryQuery.data ? (
        <ErrorBanner
          title="Could not load food recommendations"
          message={discoveryErr?.message ?? 'Check connection and retry.'}
          requestId={discoveryErr?.requestId}
          onRetry={() => void discoveryQuery.refetch()}
        />
      ) : discoveryQuery.data && discoveryQuery.data.items.length > 0 ? (
        <View style={styles.list}>
          {discoveryQuery.data.items.map((item) => {
            const scoreMeta = getScoreBandPresentation(item.score_band);
            const itemFresh = getProviderFreshnessPresentation(
              item.freshness,
              discoveryQuery.data.fallback_used
            );
            return (
              <Pressable
                key={item.candidate_id}
                onPress={() => {
                  void captureEvent({
                    event_type: 'restaurant_clicked',
                    coarse_area: item.area_id,
                    cuisine: item.cuisines[0] ?? 'unspecified',
                    budget_band: item.budget_band,
                  });
                  router.push({
                    pathname: '/restaurant/[id]',
                    params: {
                      id: item.candidate_id,
                      date: selectedDate,
                      window_id: activeWindow?.id ?? '',
                    },
                  });
                }}
                accessibilityRole="button"
                accessibilityLabel={`Open ${item.name}`}
              >
                <Card style={styles.restCard}>
                  <View style={styles.restTop}>
                    <View style={styles.restTitleWrap}>
                      <Text style={styles.restName}>{item.name}</Text>
                      <Text style={styles.restMeta}>
                        {item.cuisines.map(formatSlugLabel).join(' · ')} ·{' '}
                        {formatCampusZone(item.area_id)}
                      </Text>
                    </View>
                    <StatusPill
                      label={scoreMeta.label}
                      tone={scoreMeta.tone}
                      compact
                    />
                  </View>

                  <View style={styles.metricsRow}>
                    <StatusPill
                      label={
                        item.fits_meal_window
                          ? `Fits (${item.estimated_total_minutes} min total)`
                          : `Tight (${item.estimated_total_minutes} min)`
                      }
                      tone={item.fits_meal_window ? 'success' : 'warning'}
                      compact
                    />
                    <Text style={styles.priceText}>
                      ~{formatPaiseToInr(item.estimated_price_minor)}
                    </Text>
                    <StatusPill
                      label={
                        cacheBannerState.isOfflineOrStale
                          ? 'Cached ETA/price'
                          : itemFresh.label
                      }
                      tone={
                        cacheBannerState.isOfflineOrStale ? 'warning' : itemFresh.tone
                      }
                      compact
                    />
                  </View>

                  <View style={styles.reasonWrap}>
                    {item.reason_codes.map((rc) => (
                      <View key={rc} style={styles.reasonTag}>
                        <Text style={styles.reasonText}>
                          {REASON_CODE_LABELS[rc]}
                        </Text>
                      </View>
                    ))}
                  </View>
                </Card>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <EmptyState
          icon="fast-food-outline"
          title="No matching restaurants in this slice"
          description={
            activeWindow
              ? 'Try clearing cuisine, budget, or campus zone filters.'
              : 'Add a class schedule on the Schedule tab to unlock time-window matching.'
          }
          actionLabel={
            cuisineFilter || budgetFilter || areaFilter
              ? 'Reset Filters'
              : 'Go to Schedule'
          }
          onAction={() => {
            if (cuisineFilter || budgetFilter || areaFilter) {
              setCuisineFilter(undefined);
              setBudgetFilter(undefined);
              setAreaFilter(undefined);
            } else {
              router.push('/(tabs)/schedule');
            }
          }}
        />
      )}

      {!activeWindow && discoveryQuery.data?.items.length === 0 ? (
        <Button
          label="Edit Weekly Timetable"
          onPress={() => router.push('/(tabs)/schedule')}
          variant="outline"
        />
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  topHeaderLeft: {
    flex: 1,
    gap: 2,
  },
  greeting: {
    ...typography.h1,
    color: colors.inkPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.inkSecondary,
  },
  dateBarCard: {
    gap: spacing.sm,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCenter: {
    alignItems: 'center',
  },
  dateValue: {
    ...typography.h3,
    color: colors.inkPrimary,
  },
  dateMeta: {
    ...typography.caption,
    color: colors.inkMuted,
  },
  dateQuickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  heroCard: {
    borderColor: colors.brandPrimary,
    borderWidth: 1.5,
    gap: spacing.sm,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  versionTag: {
    ...typography.micro,
    color: colors.inkMuted,
  },
  heroMain: {
    gap: 2,
  },
  heroMinutes: {
    ...typography.display,
    color: colors.brandPrimary,
  },
  heroSub: {
    ...typography.bodySemibold,
    color: colors.inkPrimary,
  },
  heroInfoGrid: {
    gap: 6,
  },
  heroInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  heroInfoText: {
    ...typography.captionMedium,
    color: colors.inkSecondary,
    flex: 1,
  },
  windowPills: {
    gap: spacing.xs,
    paddingTop: spacing.xxs,
  },
  shortGapsBox: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.sm,
    padding: spacing.sm,
    gap: 3,
  },
  shortGapsTitle: {
    ...typography.label,
    color: colors.inkPrimary,
  },
  shortGapItem: {
    ...typography.caption,
    color: colors.inkSecondary,
  },
  clearLink: {
    ...typography.captionMedium,
    color: colors.brandPrimary,
  },
  filtersGroup: {
    gap: spacing.xs,
  },
  filterRow: {
    gap: spacing.xs,
    paddingRight: spacing.md,
  },
  freshnessCard: {
    gap: 6,
  },
  freshnessHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.xs,
  },
  modelLabel: {
    ...typography.micro,
    color: colors.inkMuted,
  },
  freshnessDetail: {
    ...typography.caption,
    color: colors.inkSecondary,
  },
  list: {
    gap: spacing.sm,
  },
  restCard: {
    gap: spacing.sm,
  },
  restTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  restTitleWrap: {
    flex: 1,
    gap: 2,
  },
  restName: {
    ...typography.h3,
    color: colors.inkPrimary,
  },
  restMeta: {
    ...typography.caption,
    color: colors.inkSecondary,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  priceText: {
    ...typography.bodySemibold,
    color: colors.inkPrimary,
  },
  reasonWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  reasonTag: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.xs,
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
  },
  reasonText: {
    ...typography.micro,
    color: colors.inkSecondary,
  },
});
