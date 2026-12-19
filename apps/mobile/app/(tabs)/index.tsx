import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown, FadeInRight } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import {
  BUDGET_BAND_PAISE_RANGES,
  type BudgetBand,
  type CampusZone,
  type SelectedLocation,
} from '@bell2bite/contracts';
import { Bell2BiteApiError } from '@bell2bite/api-client';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import {
  CUISINE_OPTIONS,
  describeClientCacheState,
  formatCampusZone,
  formatIsoDateTimeShort,
  formatPaiseToInr,
  formatSlugLabel,
  getProviderFreshnessPresentation,
  getScoreBandPresentation,
  getTodayIsoDateInTimezone,
  REASON_CODE_LABELS,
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
import { CampusPlacePicker } from '../../src/components/CampusPlacePicker';
import { useAnalyticsCapture } from '../../src/hooks/useAnalyticsCapture';
import {
  useDiscoveryQuery,
  useMealWindowsQuery,
  useMeQuery,
  useMyOrdersQuery,
  useUpdatePreferencesMutation,
  useVenuesQuery,
} from '../../src/hooks/useBell2BiteQueries';
import { useNetworkStatus } from '../../src/hooks/useNetworkStatus';
import { useAppStore } from '../../src/store/app-store';

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

const ORDER_STATUS_TEXT: Record<string, string> = {
  placed: 'Order Received by Kitchen',
  preparing: 'Chef Preparing Now',
  ready_for_pickup: 'Ready for Counter Pickup!',
  picked_up: 'Picked Up',
};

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
  const [vegOnly, setVegOnly] = useState(false);
  const [quickOnly, setQuickOnly] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [showLocPicker, setShowLocPicker] = useState(false);

  const meQuery = useMeQuery();
  const windowsQuery = useMealWindowsQuery(selectedDate);
  const ordersQuery = useMyOrdersQuery();
  const venuesQuery = useVenuesQuery();
  const updatePrefs = useUpdatePreferencesMutation();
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

  const filteredItems = useMemo(() => {
    let items = discoveryQuery.data?.items ?? [];
    if (vegOnly) {
      items = items.filter((i) =>
        i.dietary_tags.some((t) => ['veg', 'vegan', 'jain'].includes(t))
      );
    }
    if (quickOnly) {
      items = items.filter((i) => i.estimated_total_minutes <= 14);
    }
    if (searchText.trim()) {
      const q = searchText.trim().toLowerCase();
      items = items.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.cuisines.some((c) => c.toLowerCase().includes(q))
      );
    }
    return items;
  }, [discoveryQuery.data, vegOnly, quickOnly, searchText]);

  const activeOrder = useMemo(
    () =>
      (ordersQuery.data?.items ?? []).find(
        (o) => o.status !== 'picked_up' && o.status !== 'cancelled'
      ) ?? null,
    [ordersQuery.data]
  );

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
      ordersQuery.refetch(),
      venuesQuery.refetch(),
    ]);
  };

  const venueById = useMemo(() => {
    const map = new Map<string, NonNullable<typeof venuesQuery.data>['items'][number]>();
    for (const entry of venuesQuery.data?.items ?? []) {
      map.set(entry.venue.id, entry);
    }
    return map;
  }, [venuesQuery.data]);

  const userInitials = (meQuery.data?.user.display_name || authUser?.display_name || 'BB')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const selectedLocations = meQuery.data?.user.selected_locations ?? [];

  const handleUpdateLocations = (next: SelectedLocation[]) => {
    void updatePrefs.mutateAsync({
      selected_locations: next,
      primary_college_id: next[0]?.college_id ?? null,
      campus_name:
        next[0]?.college_name ?? next[0]?.label ?? meQuery.data?.user.campus_name ?? undefined,
    });
  };

  const todayLocal = getTodayIsoDateInTimezone(windowsData?.timezone ?? 'Asia/Kolkata');
  const discoveryErr =
    discoveryQuery.error instanceof Bell2BiteApiError ? discoveryQuery.error : null;

  return (
    <ScreenContainer refreshing={isRefreshing} onRefresh={handleRefresh}>
      {/* Vibrant Canopy Header Inspired by Modern Food Discovery */}
      <Animated.View entering={FadeInDown.duration(360)} style={styles.canopyCard}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Pressable
              onPress={() => setShowLocPicker((v) => !v)}
              style={styles.locRow}
            >
              <Ionicons name="location" size={14} color="#B6F542" />
              <Text style={styles.campusName} numberOfLines={1}>
                {meQuery.data?.user.campus_name ||
                  (meQuery.data?.user.campus_zone_id
                    ? formatCampusZone(meQuery.data.user.campus_zone_id)
                    : 'Tap to Pick Location')}
                {selectedLocations.length > 1
                  ? ` (+${selectedLocations.length - 1})`
                  : ''}
              </Text>
              <Ionicons name={showLocPicker ? 'chevron-up' : 'chevron-down'} size={13} color="#B6F542" />
            </Pressable>
            <Text style={styles.greetingText}>
              Hey {meQuery.data?.user.display_name ?? authUser?.display_name ?? 'there'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={styles.breakBadge}>
              <Ionicons name="time" size={14} color="#160B3B" />
              <Text style={styles.breakBadgeText}>
                {activeWindow ? `${activeWindow.available_minutes}m free` : 'Open Day'}
              </Text>
            </View>
            <Pressable
              onPress={() => router.push('/(tabs)/profile')}
              style={styles.avatarBtn}
              accessibilityLabel="Open Profile & Locations"
            >
              <Text style={styles.avatarText}>{userInitials}</Text>
            </Pressable>
          </View>
        </View>

        {showLocPicker ? (
          <Card style={{ padding: spacing.sm }}>
            <CampusPlacePicker
              selectedLocations={selectedLocations}
              onChangeLocations={handleUpdateLocations}
            />
          </Card>
        ) : null}

        {/* Search + Instant VEG Toggle */}
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color="#FF5A1F" />
            <TextInput
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Search dosa, bowls, shakes..."
              placeholderTextColor="#94A3B8"
              style={styles.searchInput}
            />
            {searchText.length > 0 ? (
              <Pressable onPress={() => setSearchText('')}>
                <Ionicons name="close-circle" size={16} color="#94A3B8" />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => setVegOnly((v) => !v)}
            style={[styles.vegBtn, vegOnly && styles.vegBtnActive]}
          >
            <View style={[styles.vegDotBox, vegOnly && { borderColor: '#FFFFFF' }]}>
              <View style={[styles.vegDot, vegOnly && { backgroundColor: '#FFFFFF' }]} />
            </View>
            <Text style={[styles.vegBtnText, vegOnly && { color: '#FFFFFF' }]}>VEG</Text>
          </Pressable>
        </View>

        {/* Vibrant Interactive Widget Cards Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.widgetStrip}
        >
          <Pressable
            onPress={() => setQuickOnly((q) => !q)}
            style={[styles.widgetTile, { backgroundColor: '#B6F542' }]}
          >
            <Text style={styles.widgetTag}>EXPRESS</Text>
            <Text style={styles.widgetTitle}>Under 14m</Text>
            <Text style={styles.widgetSub}>{quickOnly ? 'Active' : 'Beat the bell'}</Text>
          </Pressable>

          <Pressable
            onPress={() =>
              setBudgetFilter((b) => (b === 'under_100' ? undefined : 'under_100'))
            }
            style={[styles.widgetTile, { backgroundColor: '#FFB800' }]}
          >
            <Text style={styles.widgetTag}>POCKET SAVER</Text>
            <Text style={styles.widgetTitle}>Under ₹100</Text>
            <Text style={styles.widgetSub}>
              {budgetFilter === 'under_100' ? 'Filtered' : 'Daily budget'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/(tabs)/afterclass')}
            style={[styles.widgetTile, { backgroundColor: '#FF3D7F' }]}
          >
            <Text style={[styles.widgetTag, { color: '#FFFFFF' }]}>AFTERCLASS</Text>
            <Text style={[styles.widgetTitle, { color: '#FFFFFF' }]}>Live Map</Text>
            <Text style={[styles.widgetSub, { color: '#FFE4E6' }]}>Join peer tables</Text>
          </Pressable>
        </ScrollView>
      </Animated.View>

      <DataHonestyBanner state={cacheBannerState} />

      {activeOrder ? (
        <Animated.View entering={FadeInDown.duration(300)} style={styles.orderBanner}>
          <View style={{ flex: 1 }}>
            <Text style={styles.orderCode}>
              {activeOrder.order_number || activeOrder.pickup_code} · PICKUP {activeOrder.pickup_code}
            </Text>
            <Text style={styles.orderTitle}>
              {activeOrder.venue_name} — {ORDER_STATUS_TEXT[activeOrder.status] ?? activeOrder.status}
            </Text>
            <Text style={styles.orderSub}>
              ₹{activeOrder.total_inr} · Placed {formatIsoDateTimeShort(activeOrder.created_at)}
            </Text>
          </View>
          <Ionicons name="fast-food" size={24} color="#B6F542" />
        </Animated.View>
      ) : null}

      {/* Compact Day & Window Bar */}
      <Card style={styles.dateCard}>
        <View style={styles.dateRow}>
          <Pressable
            onPress={() => setSelectedDate(shiftIsoDate(selectedDate, -1))}
            style={styles.dateNavBtn}
          >
            <Ionicons name="chevron-back" size={16} color={colors.inkPrimary} />
          </Pressable>
          <Pressable onPress={() => setSelectedDate(todayLocal)} style={{ alignItems: 'center' }}>
            <Text style={styles.dateLabel}>{selectedDate}</Text>
            <Text style={styles.dateHint}>
              {activeWindow
                ? `${activeWindow.start}–${activeWindow.end} (${activeWindow.available_minutes}m usable)`
                : 'Tap Today or edit schedule'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setSelectedDate(shiftIsoDate(selectedDate, 1))}
            style={styles.dateNavBtn}
          >
            <Ionicons name="chevron-forward" size={16} color={colors.inkPrimary} />
          </Pressable>
        </View>

        {windowsData && windowsData.windows.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {windowsData.windows.map((w) => (
              <Chip
                key={w.id}
                label={`${w.start}–${w.end}`}
                selected={w.id === activeWindow?.id}
                onPress={() => setSelectedWindowId(w.id)}
              />
            ))}
          </ScrollView>
        ) : null}
      </Card>

      {windowsData && !activeWindow ? (
        <EmptyState
          icon="calendar-outline"
          title={windowsData.status === 'no_timetable' ? 'Add your class schedule' : 'Free day today'}
          description="Save your class times once and Bell2Bite automatically lines up kitchens ready in every break."
          actionLabel="Open Schedule"
          onAction={() => router.push('/(tabs)/schedule')}
        />
      ) : null}

      <SectionHeader
        title="Ready For Your Break"
        subtitle={`${filteredItems.length} kitchens matching your timing`}
        rightSlot={
          cuisineFilter || budgetFilter || areaFilter || vegOnly || quickOnly ? (
            <Pressable
              onPress={() => {
                setCuisineFilter(undefined);
                setBudgetFilter(undefined);
                setAreaFilter(undefined);
                setVegOnly(false);
                setQuickOnly(false);
              }}
            >
              <Text style={styles.clearLink}>Reset</Text>
            </Pressable>
          ) : null
        }
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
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

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        <Chip label="All Budgets" selected={!budgetFilter} onPress={() => setBudgetFilter(undefined)} />
        {(Object.keys(BUDGET_BAND_PAISE_RANGES) as BudgetBand[]).map((b) => (
          <Chip
            key={b}
            label={BUDGET_BAND_PAISE_RANGES[b].label}
            selected={budgetFilter === b}
            onPress={() => setBudgetFilter(budgetFilter === b ? undefined : b)}
          />
        ))}
      </ScrollView>

      {discoveryQuery.isLoading && !discoveryQuery.data ? (
        <View style={styles.list}>
          <LoadingSkeletonCard lines={4} />
          <LoadingSkeletonCard lines={4} />
        </View>
      ) : discoveryQuery.isError && !discoveryQuery.data ? (
        <ErrorBanner
          title="Could not refresh menus"
          message={discoveryErr?.message ?? 'Check connection and pull to retry.'}
          onRetry={() => void discoveryQuery.refetch()}
        />
      ) : filteredItems.length > 0 ? (
        <View style={styles.list}>
          {filteredItems.map((item, idx) => {
            const scoreMeta = getScoreBandPresentation(item.score_band);
            const freshMeta = getProviderFreshnessPresentation(
              item.freshness,
              discoveryQuery.data?.fallback_used
            );
            const venueId = item.candidate_id.startsWith('vendor_')
              ? item.candidate_id.slice('vendor_'.length)
              : null;
            const venueEntry = venueId ? venueById.get(venueId) : undefined;
            const venue = venueEntry?.venue;
            const isTempClosed = venue?.shop_status === 'temporarily_closed';
            const spotSubtitle =
              venue?.campus_spot_name ||
              venue?.exact_landmark ||
              formatCampusZone(item.area_id);

            return (
              <Animated.View key={item.candidate_id} entering={FadeInRight.delay(Math.min(250, idx * 45))}>
                <Pressable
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
                >
                  <Card style={styles.restCard}>
                    <View style={styles.restTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.restName}>{item.name}</Text>
                        <Text style={styles.restMeta}>
                          {item.cuisines.map(formatSlugLabel).join(' · ')} · {spotSubtitle}
                        </Text>
                      </View>
                      {isTempClosed ? (
                        <StatusPill label="Temporarily Closed" tone="warning" compact />
                      ) : (
                        <StatusPill label={scoreMeta.label} tone={scoreMeta.tone} compact />
                      )}
                    </View>

                    {isTempClosed && venue?.closure_reason ? (
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#B45309' }}>
                        {venue.closure_reason}
                      </Text>
                    ) : null}

                    <View style={styles.metricsRow}>
                      <Text style={styles.priceText}>{formatPaiseToInr(item.estimated_price_minor)}</Text>
                      <Text style={styles.etaText}>{item.estimated_total_minutes} min total</Text>
                      <StatusPill label={freshMeta.label} tone={freshMeta.tone} compact />
                    </View>

                    <View style={styles.reasonWrap}>
                      {item.reason_codes.slice(0, 3).map((rc) => (
                        <StatusPill
                          key={rc}
                          label={REASON_CODE_LABELS[rc] ?? rc}
                          tone="brand"
                          compact
                        />
                      ))}
                    </View>
                  </Card>
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      ) : (discoveryQuery.data?.items.length ?? 0) === 0 ? (
        <EmptyState
          icon="storefront-outline"
          title={`No live shops in ${meQuery.data?.user.campus_name || 'this location'} yet`}
          description="Only real shops, canteens, and food booths registered for your pinned college/village appear here. Tap your location above to add another area or invite local partners."
          actionLabel="Pick / Add Location"
          onAction={() => setShowLocPicker(true)}
        />
      ) : (
        <EmptyState
          icon="restaurant-outline"
          title="No kitchens matched these filters"
          description="Try clearing Veg, price cap, or cuisine filters to explore more options."
          actionLabel="Clear Filters"
          onAction={() => {
            setCuisineFilter(undefined);
            setBudgetFilter(undefined);
            setAreaFilter(undefined);
            setVegOnly(false);
            setQuickOnly(false);
            setSearchText('');
          }}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  canopyCard: {
    backgroundColor: '#160B3B',
    borderRadius: radii.xl,
    padding: spacing.md,
    gap: spacing.sm,
    shadowColor: '#160B3B',
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 5,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  campusName: { fontSize: 12, fontWeight: '800', color: '#B6F542' },
  greetingText: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
  breakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#B6F542',
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  breakBadgeText: { fontSize: 12, fontWeight: '900', color: '#160B3B' },
  avatarBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FF5A1F',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 12, fontWeight: '900', color: '#FFFFFF' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: radii.md,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: 13.5, fontWeight: '600', color: '#160B3B' },
  vegBtn: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 5,
  },
  vegBtnActive: { backgroundColor: '#1B8A5A' },
  vegDotBox: {
    width: 12,
    height: 12,
    borderWidth: 1.5,
    borderColor: '#1B8A5A',
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vegDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#1B8A5A' },
  vegBtnText: { fontSize: 11, fontWeight: '900', color: '#1B8A5A' },
  widgetStrip: { gap: spacing.xs, paddingTop: 2 },
  widgetTile: {
    width: 132,
    borderRadius: radii.lg,
    padding: spacing.sm,
    gap: 2,
  },
  widgetTag: { fontSize: 9.5, fontWeight: '900', color: '#160B3B', letterSpacing: 0.7 },
  widgetTitle: { fontSize: 15, fontWeight: '900', color: '#160B3B' },
  widgetSub: { fontSize: 11, fontWeight: '700', color: '#334155' },
  orderBanner: {
    backgroundColor: '#160B3B',
    borderRadius: radii.lg,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  orderCode: { fontSize: 10.5, fontWeight: '900', color: '#B6F542', letterSpacing: 0.8 },
  orderTitle: { fontSize: 14, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
  orderSub: { fontSize: 11.5, color: '#CBD5E1', marginTop: 2 },
  dateCard: { gap: spacing.xs },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dateNavBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateLabel: { ...typography.bodySemibold, color: '#160B3B' },
  dateHint: { ...typography.micro, color: colors.inkSecondary },
  filterRow: { gap: spacing.xs, paddingRight: spacing.md },
  clearLink: { fontSize: 12, fontWeight: '800', color: '#FF5A1F' },
  list: { gap: spacing.sm },
  restCard: { gap: spacing.xs },
  restTop: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  restName: { ...typography.h3, color: '#160B3B' },
  restMeta: { ...typography.caption, color: colors.inkSecondary },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  priceText: { fontSize: 16, fontWeight: '900', color: '#FF5A1F' },
  etaText: { ...typography.captionMedium, color: '#160B3B' },
  reasonWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
