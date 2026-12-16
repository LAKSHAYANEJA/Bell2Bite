import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  BUDGET_BAND_PAISE_RANGES,
  CAMPUS_ZONE_METADATA,
  TimeBucketEnum,
  type BudgetBand,
  type CampusZone,
  type CountBand,
  type TimeBucket,
} from '@bell2bite/contracts';
import { Bell2BiteApiError } from '@bell2bite/api-client';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import {
  describeClientCacheState,
  formatBudgetBand,
  formatIsoDateTimeShort,
  formatSlugLabel,
  getAggregateFreshnessPresentation,
  TIME_BUCKET_LABELS,
} from '@bell2bite/domain';
import {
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
import {
  useCraveGraphInsightsQuery,
  useMeQuery,
  useUpdateConsentMutation,
} from '../../src/hooks/useBell2BiteQueries';
import { useNetworkStatus } from '../../src/hooks/useNetworkStatus';

const COUNT_BAND_WIDTH: Record<CountBand, `${number}%`> = {
  '10-24': '28%',
  '25-49': '52%',
  '50-99': '76%',
  '100+': '100%',
};

const PERIOD_OPTIONS = [
  { label: 'All Periods', value: undefined },
  { label: '2026-W51 (Demo)', value: '2026-W51' },
];

export default function PulseCraveGraphScreen() {
  const { isConnected } = useNetworkStatus();
  const meQuery = useMeQuery();
  const updateConsentMutation = useUpdateConsentMutation();

  const [period, setPeriod] = useState<string | undefined>('2026-W51');
  const [areaId, setAreaId] = useState<CampusZone | undefined>(undefined);
  const [timeBucket, setTimeBucket] = useState<TimeBucket | undefined>(undefined);
  const [budgetBand, setBudgetBand] = useState<BudgetBand | undefined>(undefined);
  const [includeSynthetic, setIncludeSynthetic] = useState(true);

  const insightsQuery = useCraveGraphInsightsQuery({
    period,
    area_id: areaId,
    time_bucket: timeBucket,
    budget_band: budgetBand,
    include_synthetic: includeSynthetic,
    limit: 30,
    offset: 0,
  });

  const cacheBanner = describeClientCacheState({
    isConnected,
    dataUpdatedAtMs: insightsQuery.dataUpdatedAt ?? 0,
  });

  const apiErr =
    insightsQuery.error instanceof Bell2BiteApiError ? insightsQuery.error : null;

  const analyticsGranted = meQuery.data?.consent.analytics_consent ?? false;

  return (
    <ScreenContainer
      refreshing={insightsQuery.isRefetching}
      onRefresh={() => void insightsQuery.refetch()}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Campus Pulse</Text>
        <Text style={styles.subtitle}>
          CRAVEGRAPH · Privacy-safe campus dining trends
        </Text>
      </View>

      <DataHonestyBanner state={cacheBanner} />

      <Card style={styles.consentCard}>
        <View style={styles.consentTop}>
          <View style={styles.consentTextWrap}>
            <Text style={styles.cardTitle}>Your Analytics Consent</Text>
            <Text style={styles.consentDesc}>
              {analyticsGranted
                ? 'Granted: coarse meal-zone interactions contribute only to cohorts >= 10.'
                : 'Off: zero events are stored. All Bell2Bite & AfterClass features still work.'}
            </Text>
          </View>
          <Switch
            value={analyticsGranted}
            disabled={updateConsentMutation.isPending || !isConnected}
            onValueChange={(next) => {
              void updateConsentMutation.mutateAsync({ analytics_consent: next });
            }}
            trackColor={{ false: colors.borderStrong, true: colors.brandPrimary }}
            accessibilityLabel="Toggle analytics consent"
          />
        </View>
      </Card>

      {insightsQuery.data ? (
        <Card muted style={styles.suppressionCard}>
          <View style={styles.suppressionTop}>
            <Ionicons name="shield-half-outline" size={18} color={colors.brandSecondary} />
            <Text style={styles.cardTitle}>Cohort Privacy Guardrail</Text>
          </View>
          <View style={styles.statsRow}>
            <StatusPill
              label={`Min threshold: ${insightsQuery.data.suppression_summary.min_cohort_threshold} actors`}
              tone="info"
              compact
            />
            <StatusPill
              label={`${insightsQuery.data.suppression_summary.suppressed_buckets_count} suppressed buckets`}
              tone="neutral"
              compact
            />
          </View>
          <Text style={styles.suppressionNote}>
            {insightsQuery.data.suppression_summary.note}
          </Text>
        </Card>
      ) : null}

      <SectionHeader title="Trend Filters" subtitle="Coarse time, zone, and budget bands" />

      <View style={styles.filters}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {PERIOD_OPTIONS.map((opt) => (
            <Chip
              key={opt.label}
              label={opt.label}
              selected={period === opt.value}
              onPress={() => setPeriod(opt.value)}
            />
          ))}
          {(Object.keys(CAMPUS_ZONE_METADATA) as CampusZone[]).map((z) => (
            <Chip
              key={z}
              label={CAMPUS_ZONE_METADATA[z].label}
              selected={areaId === z}
              onPress={() => setAreaId(areaId === z ? undefined : z)}
            />
          ))}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Chip
            label="All time buckets"
            selected={!timeBucket}
            onPress={() => setTimeBucket(undefined)}
          />
          {TimeBucketEnum.options.map((tb) => (
            <Chip
              key={tb}
              label={TIME_BUCKET_LABELS[tb]}
              selected={timeBucket === tb}
              onPress={() => setTimeBucket(timeBucket === tb ? undefined : tb)}
            />
          ))}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Chip
            label="All budgets"
            selected={!budgetBand}
            onPress={() => setBudgetBand(undefined)}
          />
          {(Object.keys(BUDGET_BAND_PAISE_RANGES) as BudgetBand[]).map((b) => (
            <Chip
              key={b}
              label={BUDGET_BAND_PAISE_RANGES[b].label}
              selected={budgetBand === b}
              onPress={() => setBudgetBand(budgetBand === b ? undefined : b)}
            />
          ))}
        </ScrollView>

        <View style={styles.toggleRow}>
          <Text style={styles.toggleLabel}>Include labelled synthetic demo insights</Text>
          <Switch
            value={includeSynthetic}
            onValueChange={setIncludeSynthetic}
            trackColor={{ false: colors.borderStrong, true: colors.brandPrimary }}
          />
        </View>
      </View>

      {insightsQuery.isLoading && !insightsQuery.data ? (
        <View style={styles.list}>
          <LoadingSkeletonCard lines={4} />
          <LoadingSkeletonCard lines={4} />
        </View>
      ) : insightsQuery.isError && !insightsQuery.data ? (
        <ErrorBanner
          title="Could not load CRAVEGRAPH insights"
          message={apiErr?.message ?? 'Check connection and retry.'}
          requestId={apiErr?.requestId}
          onRetry={() => void insightsQuery.refetch()}
        />
      ) : insightsQuery.data && insightsQuery.data.items.length > 0 ? (
        <View style={styles.list}>
          {insightsQuery.data.items.map((item) => {
            const freshMeta = getAggregateFreshnessPresentation(
              item.freshness,
              item.source
            );
            return (
              <Card key={item.id} style={styles.insightCard}>
                <View style={styles.insightTop}>
                  <StatusPill label={freshMeta.label} tone={freshMeta.tone} compact />
                  <Text style={styles.periodTag}>{item.period}</Text>
                </View>

                <Text style={styles.insightTitle}>
                  {item.area_label} · {formatSlugLabel(item.cuisine)}
                </Text>
                <Text style={styles.insightMeta}>
                  {TIME_BUCKET_LABELS[item.time_bucket]} ·{' '}
                  {formatBudgetBand(item.budget_band)}
                </Text>

                <View style={styles.barGroup}>
                  <View style={styles.barHeader}>
                    <Text style={styles.barLabel}>Demand band: {item.count_band}</Text>
                    <Text style={styles.barLabel}>
                      Cohort size: {item.cohort_size_band}
                    </Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        { width: COUNT_BAND_WIDTH[item.count_band] },
                      ]}
                    />
                  </View>
                </View>

                <Text style={styles.limitations}>
                  Updated {formatIsoDateTimeShort(item.computed_at)} · {item.limitations}
                </Text>
              </Card>
            );
          })}
        </View>
      ) : (
        <EmptyState
          icon="analytics-outline"
          title="No cohorts above privacy threshold"
          description={
            includeSynthetic
              ? 'No insight buckets matched your active filters.'
              : 'Live consented cohorts under 10 actors are suppressed. Toggle synthetic demo data or widen filters.'
          }
          actionLabel="Reset Filters"
          onAction={() => {
            setPeriod('2026-W51');
            setAreaId(undefined);
            setTimeBucket(undefined);
            setBudgetBand(undefined);
            setIncludeSynthetic(true);
          }}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 2 },
  title: { ...typography.h1, color: colors.inkPrimary },
  subtitle: { ...typography.caption, color: colors.inkSecondary },
  consentCard: { borderColor: colors.borderStrong },
  consentTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  consentTextWrap: { flex: 1, gap: 4 },
  cardTitle: { ...typography.h3, color: colors.inkPrimary },
  consentDesc: { ...typography.caption, color: colors.inkSecondary },
  suppressionCard: { gap: spacing.xs },
  suppressionTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  suppressionNote: { ...typography.caption, color: colors.inkSecondary },
  filters: { gap: spacing.xs },
  filterRow: { gap: spacing.xs, paddingRight: spacing.md },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  toggleLabel: { ...typography.captionMedium, color: colors.inkPrimary, flex: 1 },
  list: { gap: spacing.sm },
  insightCard: { gap: spacing.xs },
  insightTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  periodTag: { ...typography.micro, color: colors.inkMuted },
  insightTitle: { ...typography.h3, color: colors.inkPrimary },
  insightMeta: { ...typography.caption, color: colors.inkSecondary },
  barGroup: { gap: 6, marginTop: 4 },
  barHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  barLabel: { ...typography.captionMedium, color: colors.brandSecondary },
  barTrack: {
    height: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceSubtle,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: colors.brandPrimary,
    borderRadius: radii.pill,
  },
  limitations: { ...typography.micro, color: colors.inkMuted, marginTop: 4 },
});
