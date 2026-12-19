import { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CAMPUS_ZONE_METADATA } from '@bell2bite/contracts';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import {
  describeClientCacheState,
  formatBudgetBand,
  formatCampusZone,
  formatIsoDateTimeShort,
  formatPaiseToInr,
  formatSlugLabel,
  getProviderFreshnessPresentation,
  getScoreBandPresentation,
  REASON_CODE_LABELS,
} from '@bell2bite/domain';
import {
  Button,
  Card,
  DataHonestyBanner,
  EmptyState,
  ScreenContainer,
  StatusPill,
} from '@bell2bite/mobile-ui';
import { useAnalyticsCapture } from '../../src/hooks/useAnalyticsCapture';
import {
  useDiscoveryQuery,
  useMeQuery,
  usePlaceOrderMutation,
  useVenuesQuery,
} from '../../src/hooks/useBell2BiteQueries';
import { useNetworkStatus } from '../../src/hooks/useNetworkStatus';

export default function RestaurantDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id?: string;
    date?: string;
    window_id?: string;
  }>();
  const { isConnected } = useNetworkStatus();
  const meQuery = useMeQuery();
  const discoveryQuery = useDiscoveryQuery({
    date: params.date,
    window_id: params.window_id || undefined,
  });
  const venuesQuery = useVenuesQuery();
  const placeOrderMutation = usePlaceOrderMutation();
  const { captureEvent } = useAnalyticsCapture(meQuery.data);
  const [handoffNote, setHandoffNote] = useState<string | null>(null);
  const [submittingIntent, setSubmittingIntent] = useState(false);
  const [qtyByItem, setQtyByItem] = useState<Record<string, number>>({});

  const item = useMemo(
    () =>
      discoveryQuery.data?.items.find((c) => c.candidate_id === params.id) ?? null,
    [discoveryQuery.data, params.id]
  );

  const venueId = params.id?.startsWith('vendor_') ? params.id.slice('vendor_'.length) : null;
  const vendorEntry = useMemo(
    () =>
      venueId
        ? (venuesQuery.data?.items ?? []).find((v) => v.venue.id === venueId) ?? null
        : null,
    [venuesQuery.data, venueId]
  );

  const cacheBanner = describeClientCacheState({
    isConnected,
    dataUpdatedAtMs: discoveryQuery.dataUpdatedAt ?? 0,
  });

  if (!item) {
    return (
      <ScreenContainer>
        <EmptyState
          icon="restaurant-outline"
          title="Restaurant details unavailable"
          description="Return to Bell2Bite discovery and select a venue from the current meal window."
          actionLabel="Back to Discovery"
          onAction={() => router.back()}
        />
      </ScreenContainer>
    );
  }

  const mealWindow = discoveryQuery.data?.meal_window ?? null;
  const freshnessMeta = getProviderFreshnessPresentation(
    item.freshness,
    discoveryQuery.data?.fallback_used
  );
  const scoreMeta = getScoreBandPresentation(item.score_band);
  const zoneMeta = CAMPUS_ZONE_METADATA[item.area_id];
  const hasLiveProviderLink =
    Boolean(item.provider_url) &&
    (item.freshness === 'provider_live' || item.freshness === 'provider_cached') &&
    isConnected;

  const bufferRemaining = mealWindow
    ? mealWindow.available_minutes - item.estimated_total_minutes
    : null;

  const handleOpenExternalProvider = async () => {
    if (!item.provider_url) return;
    await captureEvent({
      event_type: 'dining_intent_completed',
      coarse_area: item.area_id,
      cuisine: item.cuisines[0] ?? 'unspecified',
      budget_band: item.budget_band,
    });
    try {
      const supported = await Linking.canOpenURL(item.provider_url);
      if (supported) {
        await Linking.openURL(item.provider_url);
        setHandoffNote(
          'Opened external provider link. Final checkout, price, and ETA are confirmed only by the provider.'
        );
      } else {
        setHandoffNote('External provider link could not be opened on this device.');
      }
    } catch {
      setHandoffNote('Failed to launch external provider URL.');
    }
  };

  const liveVenue = vendorEntry?.venue ?? null;
  const liveMenu = vendorEntry?.menu_items ?? [];
  const shopClosed =
    liveVenue?.shop_status === 'temporarily_closed' ||
    liveVenue?.shop_status === 'permanently_closed';

  const adjustItemQty = (itemId: string, delta: number, maxStock?: number | null) => {
    setQtyByItem((prev) => {
      const nextQty = Math.max(0, (prev[itemId] ?? 0) + delta);
      if (typeof maxStock === 'number' && nextQty > maxStock) return prev;
      if (nextQty === 0) {
        const clone = { ...prev };
        delete clone[itemId];
        return clone;
      }
      return { ...prev, [itemId]: nextQty };
    });
  };

  const selectedItemsList = liveMenu
    .filter((m) => (qtyByItem[m.id] ?? 0) > 0)
    .map((m) => ({
      item_id: m.id,
      name: m.name,
      qty: qtyByItem[m.id]!,
      unit_price_inr: m.price_inr,
    }));
  const selectedTotalInr = selectedItemsList.reduce(
    (s, x) => s + x.qty * x.unit_price_inr,
    0
  );

  const handlePlacePickupOrder = async () => {
    if (shopClosed) return;
    setSubmittingIntent(true);
    try {
      const priceInr = Math.max(10, Math.round(item.estimated_price_minor / 100));
      const orderItems =
        selectedItemsList.length > 0
          ? selectedItemsList
          : liveMenu.length > 0
            ? liveMenu
                .filter((m) => !m.is_sold_out && m.is_available && m.stock_quantity !== 0)
                .slice(0, 1)
                .map((m) => ({
                  item_id: m.id,
                  name: m.name,
                  qty: 1,
                  unit_price_inr: m.price_inr,
                }))
            : [
                {
                  item_id: item.candidate_id,
                  name: `${formatSlugLabel(item.cuisines[0] ?? 'campus')} Break Meal`,
                  qty: 1,
                  unit_price_inr: priceInr,
                },
              ];
      if (orderItems.length === 0) {
        setHandoffNote('All items at this shop are currently sold out.');
        return;
      }
      const orderTotal = orderItems.reduce((s, x) => s + x.qty * x.unit_price_inr, 0);
      const created = await placeOrderMutation.mutateAsync({
        venue_id: venueId,
        venue_name: item.name,
        items: orderItems,
        total_inr: orderTotal,
        pickup_window_label: mealWindow
          ? `${mealWindow.start} – ${mealWindow.end}`
          : 'Next Break',
      });
      setQtyByItem({});
      void captureEvent({
        event_type: 'dining_intent_completed',
        coarse_area: item.area_id,
        cuisine: item.cuisines[0] ?? 'unspecified',
        budget_band: item.budget_band,
      });
      setHandoffNote(
        `Order ${created.order_number || created.pickup_code} placed (${formatIsoDateTimeShort(created.created_at)})! Pickup code ${created.pickup_code} at ${item.name}.`
      );
    } catch (err) {
      setHandoffNote(
        err instanceof Error ? err.message : 'Unable to send pickup order right now.'
      );
    } finally {
      setSubmittingIntent(false);
    }
  };

  return (
    <ScreenContainer>
      <DataHonestyBanner state={cacheBanner} />

      {shopClosed ? (
        <Card style={{ backgroundColor: '#FEF3C7', borderColor: '#F59E0B' }}>
          <Text style={{ fontSize: 13, fontWeight: '900', color: '#92400E' }}>
            Temporarily Closed
            {liveVenue?.closure_reason ? `: ${liveVenue.closure_reason}` : ''}
          </Text>
        </Card>
      ) : null}

      <Card style={styles.headerCard}>
        <View style={styles.badges}>
          <StatusPill label={scoreMeta.label} tone={scoreMeta.tone} compact />
          <StatusPill
            label={
              cacheBanner.isOfflineOrStale
                ? 'Cached snapshot'
                : freshnessMeta.label
            }
            tone={cacheBanner.isOfflineOrStale ? 'warning' : freshnessMeta.tone}
            compact
          />
          {liveVenue?.college_name ? (
            <StatusPill label={liveVenue.college_name} tone="neutral" compact />
          ) : null}
        </View>
        <Text style={styles.name}>{item.name}</Text>
        <Text style={styles.meta}>
          {item.cuisines.map(formatSlugLabel).join(' · ')} ·{' '}
          {liveVenue?.campus_spot_name ||
            liveVenue?.exact_landmark ||
            `${formatCampusZone(item.area_id)} (~${zoneMeta.approx_walk_minutes} min walk)`}
        </Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{formatPaiseToInr(item.estimated_price_minor)}</Text>
          <Text style={styles.budgetBand}>{formatBudgetBand(item.budget_band)}</Text>
        </View>
      </Card>

      <Card style={styles.fitCard}>
        <Text style={styles.cardTitle}>Schedule Fit Analysis</Text>
        <View style={styles.row}>
          <Ionicons
            name={item.fits_meal_window ? 'checkmark-circle' : 'alert-circle'}
            size={20}
            color={item.fits_meal_window ? colors.success : colors.warning}
          />
          <Text style={styles.fitSummary}>
            {item.fits_meal_window
              ? `Fits your meal window (${item.estimated_total_minutes} min estimated total)`
              : `Exceeds comfortable break (${item.estimated_total_minutes} min estimated total)`}
          </Text>
        </View>
        {mealWindow ? (
          <View style={styles.mathBox}>
            <Text style={styles.mathLine}>
              Window: {mealWindow.start} – {mealWindow.end} ({mealWindow.available_minutes}{' '}
              usable mins)
            </Text>
            <Text style={styles.mathLine}>
              Safety buffer preserved: {mealWindow.safety_buffer_minutes} mins before{' '}
              {mealWindow.next_class_at ?? 'end of day'}
            </Text>
            {bufferRemaining !== null ? (
              <Text style={styles.mathLine}>
                Headroom after meal:{' '}
                {bufferRemaining >= 0
                  ? `+${bufferRemaining} mins spare`
                  : `${bufferRemaining} mins short`}
              </Text>
            ) : null}
          </View>
        ) : null}
        <View style={styles.tagsWrap}>
          {item.dietary_tags.map((tag) => (
            <StatusPill
              key={tag}
              label={formatSlugLabel(tag)}
              tone="neutral"
              compact
            />
          ))}
          {item.reason_codes.map((rc) => (
            <StatusPill
              key={rc}
              label={REASON_CODE_LABELS[rc]}
              tone="brand"
              compact
            />
          ))}
        </View>
      </Card>

      {liveMenu.length > 0 ? (
        <Card style={styles.fitCard}>
          <Text style={styles.cardTitle}>Live Menu &amp; Stock</Text>
          {liveMenu.map((m) => {
            const soldOut = Boolean(m.is_sold_out) || !m.is_available || m.stock_quantity === 0;
            const lowStock =
              !soldOut && typeof m.stock_quantity === 'number' && m.stock_quantity > 0 && m.stock_quantity <= 5;
            const q = qtyByItem[m.id] ?? 0;
            return (
              <View
                key={m.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 8,
                  borderBottomWidth: 1,
                  borderBottomColor: '#F1F5F9',
                  gap: 8,
                }}
              >
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#160B3B' }}>
                      {m.name}
                    </Text>
                    {soldOut ? (
                      <StatusPill label="Sold Out" tone="danger" compact />
                    ) : lowStock ? (
                      <StatusPill label={`Only ${m.stock_quantity} left`} tone="warning" compact />
                    ) : null}
                  </View>
                  <Text style={{ fontSize: 11.5, color: '#64748B', fontWeight: '600' }}>
                    ₹{m.price_inr} · {m.prep_minutes}m prep
                    {typeof m.stock_quantity === 'number' && !soldOut ? ` · ${m.stock_quantity} available` : ''}
                  </Text>
                </View>

                {!shopClosed && !soldOut ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {q > 0 ? (
                      <Pressable
                        onPress={() => adjustItemQty(m.id, -1, m.stock_quantity)}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 14,
                          backgroundColor: '#160B3B',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ color: '#FFFFFF', fontWeight: '900' }}>-</Text>
                      </Pressable>
                    ) : null}
                    {q > 0 ? (
                      <Text style={{ fontSize: 13, fontWeight: '900', minWidth: 18, textAlign: 'center' }}>
                        {q}
                      </Text>
                    ) : null}
                    <Pressable
                      onPress={() => adjustItemQty(m.id, 1, m.stock_quantity)}
                      style={{
                        paddingHorizontal: q > 0 ? 10 : 12,
                        height: 28,
                        borderRadius: 14,
                        backgroundColor: '#FF5A1F',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '900' }}>
                        {q > 0 ? '+' : '+ Add'}
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#94A3B8' }}>
                    {shopClosed ? 'Closed' : 'Sold out'}
                  </Text>
                )}
              </View>
            );
          })}
        </Card>
      ) : null}

      <Card muted style={styles.handoffCard}>
        <Text style={styles.cardTitle}>Order &amp; Meetup Options</Text>
        <Text style={styles.disclosure}>
          {`${freshnessMeta.detail} Updated ${
            item.provider_updated_at
              ? formatIsoDateTimeShort(item.provider_updated_at)
              : 'recently'
          }.`}
        </Text>

        {hasLiveProviderLink ? (
          <Button
            label="Order Now"
            onPress={() => void handleOpenExternalProvider()}
          />
        ) : (
          <Button
            label={
              shopClosed
                ? 'Kitchen Temporarily Closed'
                : selectedItemsList.length > 0
                  ? `Confirm Order (₹${selectedTotalInr})`
                  : 'Confirm Break Pickup Order'
            }
            disabled={shopClosed}
            onPress={() => void handlePlacePickupOrder()}
            loading={submittingIntent}
            style={{ backgroundColor: '#FF5A1F' }}
          />
        )}

        <Button
          label="Host an AfterClass Table Here"
          variant="outline"
          onPress={() =>
            router.push({
              pathname: '/open-table/create',
              params: {
                area_id: item.area_id,
                cuisine: item.cuisines[0] ?? 'south_indian',
                budget_band: item.budget_band,
                title: `${item.name} Meetup`,
                date: params.date ?? '',
              },
            })
          }
        />

        {handoffNote ? <Text style={styles.handoffNote}>{handoffNote}</Text> : null}
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerCard: {
    gap: spacing.xs,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  name: {
    ...typography.h1,
    color: colors.inkPrimary,
    marginTop: 2,
  },
  meta: {
    ...typography.body,
    color: colors.inkSecondary,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
    marginTop: spacing.xxs,
  },
  price: {
    ...typography.h2,
    color: colors.brandPrimary,
  },
  budgetBand: {
    ...typography.captionMedium,
    color: colors.inkMuted,
  },
  fitCard: {
    gap: spacing.sm,
  },
  cardTitle: {
    ...typography.h3,
    color: colors.inkPrimary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  fitSummary: {
    ...typography.bodyMedium,
    color: colors.inkPrimary,
    flex: 1,
  },
  mathBox: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.sm,
    padding: spacing.sm,
    gap: 4,
  },
  mathLine: {
    ...typography.caption,
    color: colors.inkSecondary,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  handoffCard: {
    gap: spacing.sm,
  },
  disclosure: {
    ...typography.caption,
    color: colors.inkSecondary,
  },
  handoffNote: {
    ...typography.captionMedium,
    color: colors.brandSecondary,
    backgroundColor: colors.brandSecondarySoft,
    padding: spacing.sm,
    borderRadius: radii.sm,
  },
});
