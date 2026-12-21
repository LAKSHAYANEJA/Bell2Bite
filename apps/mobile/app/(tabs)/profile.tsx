import { useEffect, useState } from 'react';
import { Alert, Linking, Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import {
  BUDGET_BAND_PAISE_RANGES,
  CAMPUS_ZONE_METADATA,
  type BudgetBand,
  type CampusPersona,
  type CampusSpot,
  type CampusZone,
  type SelectedLocation,
} from '@bell2bite/contracts';
import { Bell2BiteApiError } from '@bell2bite/api-client';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import {
  CUISINE_OPTIONS,
  describeClientCacheState,
  DIETARY_OPTIONS,
  formatIsoDateTimeShort,
  parseRupeesToPaise,
} from '@bell2bite/domain';
import {
  Button,
  Card,
  Chip,
  DataHonestyBanner,
  ErrorBanner,
  LoadingSkeletonCard,
  ScreenContainer,
  SectionHeader,
  StatusPill,
  TextField,
} from '@bell2bite/mobile-ui';
import { CampusPlacePicker } from '../../src/components/CampusPlacePicker';
import { WEB_APP_URL } from '../../src/config/env';
import { apiClient } from '../../src/lib/api';
import { useAuthActions } from '../../src/hooks/useAuthSession';
import {
  useBlocksQuery,
  useCollegeSpotsQuery,
  useMeQuery,
  useMyOrdersQuery,
  useUnblockUserMutation,
  useUpdateConsentMutation,
  useUpdatePreferencesMutation,
} from '../../src/hooks/useBell2BiteQueries';
import { useNetworkStatus } from '../../src/hooks/useNetworkStatus';
import { useAppStore } from '../../src/store/app-store';

const PERSONAS: Array<{ value: CampusPersona; label: string }> = [
  { value: 'student', label: 'Student' },
  { value: 'teacher', label: 'Teacher / Faculty' },
  { value: 'staff', label: 'College Staff' },
];

export default function ProfileSettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isConnected } = useNetworkStatus();
  const { signOut } = useAuthActions();

  const meQuery = useMeQuery();
  const swiggyStatusQuery = useQuery({
    queryKey: ['swiggy-mcp-status'],
    queryFn: () => apiClient.swiggyMcp.getStatus(),
    enabled: Boolean(meQuery.data),
  });
  const blocksQuery = useBlocksQuery();
  const ordersQuery = useMyOrdersQuery();
  const updatePrefs = useUpdatePreferencesMutation();
  const updateConsent = useUpdateConsentMutation();
  const unblockMutation = useUnblockUserMutation();

  const notificationPrefs = useAppStore((s) => s.notificationPrefs);
  const updateNotificationPrefs = useAppStore((s) => s.updateNotificationPrefs);

  const [displayName, setDisplayName] = useState('');
  const [campusPersona, setCampusPersona] = useState<CampusPersona>('student');
  const [selectedLocations, setSelectedLocations] = useState<SelectedLocation[]>([]);
  const [primaryCollegeId, setPrimaryCollegeId] = useState<string | null>(null);
  const [campusName, setCampusName] = useState<string | null>(null);
  const [campusZone, setCampusZone] = useState<CampusZone | null>('north_quad');
  const [loadedSpots, setLoadedSpots] = useState<CampusSpot[]>([]);
  const [budgetBand, setBudgetBand] = useState<BudgetBand>('100_200');
  const [maxRupeesText, setMaxRupeesText] = useState('180');
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [dietary, setDietary] = useState<string[]>([]);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<{
    message: string;
    requestId?: string | null;
  } | null>(null);
  const [blocksModalOpen, setBlocksModalOpen] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [swiggyBusy, setSwiggyBusy] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const collegeSpotsQuery = useCollegeSpotsQuery(primaryCollegeId ?? meQuery.data?.user.primary_college_id);
  const spots = loadedSpots.length > 0 ? loadedSpots : collegeSpotsQuery.data?.items ?? [];

  useEffect(() => {
    if (!meQuery.data) return;
    setDisplayName(meQuery.data.user.display_name);
    setCampusPersona(meQuery.data.user.campus_persona ?? 'student');
    setSelectedLocations(meQuery.data.user.selected_locations ?? []);
    setPrimaryCollegeId(meQuery.data.user.primary_college_id ?? null);
    setCampusName(meQuery.data.user.campus_name ?? null);
    setCampusZone(meQuery.data.user.campus_zone_id);
    setBudgetBand(meQuery.data.preferences.budget_band);
    setMaxRupeesText(
      meQuery.data.preferences.max_budget_minor !== null
        ? String(Math.round(meQuery.data.preferences.max_budget_minor / 100))
        : ''
    );
    setCuisines(meQuery.data.preferences.cuisine_preferences);
    setDietary(meQuery.data.preferences.dietary_preferences);
  }, [meQuery.data]);

  const cacheBanner = describeClientCacheState({
    isConnected,
    dataUpdatedAtMs: meQuery.dataUpdatedAt ?? 0,
  });

  const handleSavePrefs = async () => {
    setSaveErr(null);
    setSaveNotice(null);
    const parsedMax = maxRupeesText.trim()
      ? parseRupeesToPaise(maxRupeesText)
      : null;
    if (maxRupeesText.trim() && parsedMax === null) {
      setSaveErr({ message: 'Enter a valid rupee amount (e.g. 180 or 150.50).' });
      return;
    }
    try {
      await updatePrefs.mutateAsync({
        display_name: displayName.trim() || undefined,
        campus_persona: campusPersona,
        primary_college_id: primaryCollegeId ?? selectedLocations[0]?.college_id ?? null,
        selected_locations: selectedLocations,
        campus_name: campusName ?? selectedLocations[0]?.college_name ?? selectedLocations[0]?.label ?? null,
        campus_zone_id: campusZone,
        budget_band: budgetBand,
        max_budget_minor: parsedMax,
        cuisine_preferences: cuisines,
        dietary_preferences: dietary,
      });
      setSaveNotice('Preferences & campus locations synced!');
    } catch (err) {
      if (err instanceof Bell2BiteApiError) {
        setSaveErr({ message: err.message, requestId: err.requestId });
      } else {
        setSaveErr({
          message: err instanceof Error ? err.message : 'Failed to update preferences.',
        });
      }
    }
  };

  const toggleItem = (list: string[], slug: string, setter: (next: string[]) => void) => {
    if (list.includes(slug)) {
      setter(list.filter((s) => s !== slug));
    } else if (list.length < 15) {
      setter([...list, slug]);
    }
  };

  const me = meQuery.data;

  return (
    <ScreenContainer
      refreshing={meQuery.isRefetching}
      onRefresh={() => void meQuery.refetch()}
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <Ionicons name="arrow-back" size={18} color="#FF5A1F" />
          <Text style={styles.backLabel}>Back</Text>
        </Pressable>
        <Text style={styles.title}>Profile &amp; Campus Locations</Text>
        <Text style={styles.subtitle}>
          Manage your role, pinned colleges/villages, break buffer, and orders
        </Text>
      </View>

      <DataHonestyBanner state={cacheBanner} />

      {saveErr ? (
        <ErrorBanner
          title="Settings update failed"
          message={saveErr.message}
          requestId={saveErr.requestId}
        />
      ) : null}

      {saveNotice ? (
        <Card style={styles.successCard}>
          <Text style={styles.successText}>{saveNotice}</Text>
        </Card>
      ) : null}

      {meQuery.isLoading && !me ? (
        <LoadingSkeletonCard lines={4} />
      ) : me ? (
        <>
          <Card style={styles.profileCard}>
            <View style={styles.profileRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {me.user.display_name.slice(0, 1).toUpperCase()}
                </Text>
              </View>
              <View style={styles.profileInfo}>
                <Text style={styles.profileName}>{me.user.display_name}</Text>
                <View style={styles.badgesRow}>
                  <StatusPill
                    label={
                      campusPersona === 'teacher'
                        ? 'Teacher / Faculty'
                        : campusPersona === 'staff'
                          ? 'College Staff'
                          : 'Student'
                    }
                    tone="brand"
                    compact
                  />
                  <StatusPill label={me.user.status} tone="success" compact />
                </View>
              </View>
            </View>
          </Card>

          <SectionHeader title="Food & Campus Preferences" subtitle="Shared across Web & Mobile" />

          <Card style={styles.sectionCard}>
            <TextField
              label="Display Name"
              value={displayName}
              onChangeText={setDisplayName}
              maxLength={60}
            />

            <Text style={styles.groupLabel}>Campus Role</Text>
            <View style={styles.chipWrap}>
              {PERSONAS.map((p) => (
                <Chip
                  key={p.value}
                  label={p.label}
                  selected={campusPersona === p.value}
                  onPress={() => setCampusPersona(p.value)}
                />
              ))}
            </View>

            <Text style={styles.groupLabel}>Pinned Campus / Village Locations</Text>
            <CampusPlacePicker
              selectedLocations={selectedLocations}
              onChangeLocations={(next) => {
                setSelectedLocations(next);
                if (next[0]) {
                  setPrimaryCollegeId(next[0].college_id ?? null);
                  setCampusName(next[0].college_name ?? next[0].label);
                }
              }}
              onSpotsLoaded={(s, colId, colName) => {
                setLoadedSpots(s);
                setPrimaryCollegeId(colId);
                setCampusName(colName);
              }}
            />

            {spots.length > 0 ? (
              <>
                <Text style={styles.groupLabel}>Official Campus Spots</Text>
                <View style={styles.chipWrap}>
                  {spots.map((spot) => (
                    <StatusPill key={spot.id} label={spot.name} tone="brand" compact />
                  ))}
                </View>
              </>
            ) : null}

            <Text style={styles.groupLabel}>Default Zone Area</Text>
            <View style={styles.chipWrap}>
              {(Object.keys(CAMPUS_ZONE_METADATA) as CampusZone[]).map((z) => (
                <Chip
                  key={z}
                  label={CAMPUS_ZONE_METADATA[z].label}
                  selected={campusZone === z}
                  onPress={() => setCampusZone(campusZone === z ? null : z)}
                />
              ))}
            </View>

            <Text style={styles.groupLabel}>Default Budget Band</Text>
            <View style={styles.chipWrap}>
              {(Object.keys(BUDGET_BAND_PAISE_RANGES) as BudgetBand[]).map((b) => (
                <Chip
                  key={b}
                  label={BUDGET_BAND_PAISE_RANGES[b].label}
                  selected={budgetBand === b}
                  onPress={() => setBudgetBand(b)}
                />
              ))}
            </View>

            <TextField
              label="Max Meal Budget (₹)"
              value={maxRupeesText}
              onChangeText={setMaxRupeesText}
              keyboardType="numeric"
              placeholder="180"
              helperText="Your usual comfortable break budget in rupees."
            />

            <Text style={styles.groupLabel}>Preferred Cuisines</Text>
            <View style={styles.chipWrap}>
              {CUISINE_OPTIONS.map((c) => (
                <Chip
                  key={c.slug}
                  label={c.label}
                  selected={cuisines.includes(c.slug)}
                  onPress={() => toggleItem(cuisines, c.slug, setCuisines)}
                />
              ))}
            </View>

            <Text style={styles.groupLabel}>Dietary Preferences</Text>
            <View style={styles.chipWrap}>
              {DIETARY_OPTIONS.map((d) => (
                <Chip
                  key={d.slug}
                  label={d.label}
                  selected={dietary.includes(d.slug)}
                  onPress={() => toggleItem(dietary, d.slug, setDietary)}
                />
              ))}
            </View>

            <Button
              label="Save Preferences"
              onPress={() => void handleSavePrefs()}
              loading={updatePrefs.isPending}
              disabled={!isConnected}
            />
          </Card>

          <SectionHeader
            title="Privacy &amp; Personalization"
            subtitle="Your choices stay under your control"
          />

          <Card style={styles.sectionCard}>
            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <Text style={styles.switchLabel}>Anonymous Campus Trends</Text>
                <Text style={styles.switchDesc}>
                  Optional. Helps highlight popular break cravings safely without identifying you.
                </Text>
              </View>
              <Switch
                value={me.consent.analytics_consent}
                disabled={updateConsent.isPending || !isConnected}
                onValueChange={(val) =>
                  void updateConsent.mutateAsync({ analytics_consent: val })
                }
                trackColor={{ false: colors.borderStrong, true: colors.brandPrimary }}
              />
            </View>

            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <Text style={styles.switchLabel}>AfterClass Map Visibility</Text>
                <Text style={styles.switchDesc}>
                  Show your hosted tables on the campus map so classmates can request to join.
                </Text>
              </View>
              <Switch
                value={me.consent.social_visibility_opt_in}
                disabled={updateConsent.isPending || !isConnected}
                onValueChange={(val) =>
                  void updateConsent.mutateAsync({ social_visibility_opt_in: val })
                }
                trackColor={{ false: colors.borderStrong, true: colors.brandPrimary }}
              />
            </View>

            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <Text style={styles.switchLabel}>Smart Break Recommendations</Text>
                <Text style={styles.switchDesc}>
                  Personalize kitchen ranking &amp; walk estimates for your class schedule.
                </Text>
              </View>
              <Switch
                value={me.consent.ai_assist_consent}
                disabled={updateConsent.isPending || !isConnected}
                onValueChange={(val) =>
                  void updateConsent.mutateAsync({ ai_assist_consent: val })
                }
                trackColor={{ false: colors.borderStrong, true: colors.brandPrimary }}
              />
            </View>
          </Card>

          <SectionHeader
            title="Reminders"
            subtitle="Alert settings for upcoming class breaks"
          />

          <Card style={styles.sectionCard}>
            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <Text style={styles.switchLabel}>Meal Window Reminders</Text>
                <Text style={styles.switchDesc}>
                  Prefer reminders before your next usable break.
                </Text>
              </View>
              <Switch
                value={notificationPrefs.mealWindowReminders}
                onValueChange={(v) =>
                  updateNotificationPrefs({ mealWindowReminders: v })
                }
                trackColor={{ false: colors.borderStrong, true: colors.brandPrimary }}
              />
            </View>

            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <Text style={styles.switchLabel}>Open Table Request Updates</Text>
                <Text style={styles.switchDesc}>
                  Prefer alerts when hosts review your join request.
                </Text>
              </View>
              <Switch
                value={notificationPrefs.openTableUpdates}
                onValueChange={(v) =>
                  updateNotificationPrefs({ openTableUpdates: v })
                }
                trackColor={{ false: colors.borderStrong, true: colors.brandPrimary }}
              />
            </View>

            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <Text style={styles.switchLabel}>Quiet Mode During Classes</Text>
                <Text style={styles.switchDesc}>
                  Suppress non-urgent nudges during active timetable slots.
                </Text>
              </View>
              <Switch
                value={notificationPrefs.quietModeBeforeClass}
                onValueChange={(v) =>
                  updateNotificationPrefs({ quietModeBeforeClass: v })
                }
                trackColor={{ false: colors.borderStrong, true: colors.brandPrimary }}
              />
            </View>
          </Card>

          <SectionHeader
            title="Recent Campus Orders"
            subtitle="Live auto-synced receipts with Order # & Timestamp"
          />

          <Card style={styles.sectionCard}>
            {(ordersQuery.data?.items ?? []).length === 0 ? (
              <Text style={styles.switchDesc}>No campus orders placed yet.</Text>
            ) : (
              (ordersQuery.data?.items ?? []).slice(0, 6).map((ord) => (
                <View key={ord.id} style={styles.orderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.switchLabel}>
                      {ord.order_number || ord.pickup_code} · {ord.venue_name}
                    </Text>
                    <Text style={styles.switchDesc}>
                      {ord.items.map((i) => `${i.qty}× ${i.name}`).join(', ')} · ₹{ord.total_inr}
                    </Text>
                    <Text style={styles.orderTime}>
                      Code {ord.pickup_code} · {formatIsoDateTimeShort(ord.created_at)}
                    </Text>
                  </View>
                  <StatusPill
                    label={ord.status.replace(/_/g, ' ')}
                    tone={ord.status === 'ready_for_pickup' ? 'success' : 'brand'}
                    compact
                  />
                </View>
              ))
            )}
          </Card>

          <SectionHeader
            title="Swiggy Live Food Discovery"
            subtitle="Optional off-campus restaurant picks & real-time ETAs"
          />

          <Card style={styles.sectionCard}>
            <Text style={styles.switchDesc}>
              {swiggyStatusQuery.data?.connected
                ? 'Your Swiggy account is linked for live nearby kitchen picks.'
                : 'Link your Swiggy account once to include off-campus delivery options during long breaks.'}
            </Text>
            {swiggyStatusQuery.data?.connected ? (
              <Button
                label={swiggyBusy ? 'Disconnecting...' : 'Disconnect Swiggy Account'}
                variant="outline"
                disabled={swiggyBusy || !isConnected}
                onPress={async () => {
                  setSwiggyBusy(true);
                  try {
                    await apiClient.swiggyMcp.disconnect();
                    await queryClient.invalidateQueries({ queryKey: ['swiggy-mcp-status'] });
                    await queryClient.invalidateQueries({ queryKey: ['discovery'] });
                    setSaveNotice('Swiggy account disconnected.');
                  } catch (err) {
                    setSaveErr({
                      message:
                        err instanceof Error ? err.message : 'Unable to disconnect Swiggy.',
                    });
                  } finally {
                    setSwiggyBusy(false);
                  }
                }}
              />
            ) : (
              <Button
                label={swiggyBusy ? 'Opening Swiggy Sign-In...' : 'Connect Swiggy Account'}
                variant="primary"
                disabled={swiggyBusy || !isConnected}
                onPress={async () => {
                  setSwiggyBusy(true);
                  try {
                    const res = await apiClient.swiggyMcp.startOAuth({
                      client_platform: 'mobile',
                      return_to: 'bell2bite:///profile?swiggy=connected',
                    });
                    await Linking.openURL(res.authorize_url);
                  } catch (err) {
                    setSaveErr({
                      message:
                        err instanceof Error
                          ? err.message
                          : 'Unable to open Swiggy sign-in right now.',
                    });
                  } finally {
                    setSwiggyBusy(false);
                  }
                }}
              />
            )}
          </Card>

          <Card style={styles.sectionCard}>
            <Button
              label={`Hidden / Blocked People (${blocksQuery.data?.items.length ?? 0})`}
              variant="outline"
              onPress={() => setBlocksModalOpen(true)}
            />
            <Button
              label="Privacy Policy & Data Safety"
              variant="outline"
              onPress={() => {
                if (WEB_APP_URL) {
                  void Linking.openURL(`${WEB_APP_URL}/privacy`);
                } else {
                  setPrivacyModalOpen(true);
                }
              }}
            />
            <Button
              label={deletingAccount ? 'Deleting Account...' : 'Delete Account Permanently'}
              variant="danger"
              disabled={deletingAccount || !isConnected}
              onPress={() => {
                Alert.alert(
                  'Delete Account Permanently?',
                  'This immediately removes your saved timetable, preferences, notifications, AfterClass tables, and any linked Swiggy access.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete Forever',
                      style: 'destructive',
                      onPress: () => {
                        void (async () => {
                          setDeletingAccount(true);
                          try {
                            await apiClient.me.deleteAccount();
                            await signOut();
                          } catch (err) {
                            setSaveErr({
                              message:
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to delete account right now.',
                            });
                          } finally {
                            setDeletingAccount(false);
                          }
                        })();
                      },
                    },
                  ]
                );
              }}
            />
            <Button
              label="Sign Out"
              variant="outline"
              onPress={() => void signOut()}
            />
          </Card>
        </>
      ) : null}

      <Modal visible={blocksModalOpen} animationType="slide" presentationStyle="pageSheet">
        <ScreenContainer>
          <View style={styles.modalHeader}>
            <Text style={styles.title}>Blocked Users</Text>
            <Pressable onPress={() => setBlocksModalOpen(false)} accessibilityRole="button">
              <Ionicons name="close" size={24} color={colors.inkPrimary} />
            </Pressable>
          </View>

          {blocksQuery.data && blocksQuery.data.items.length > 0 ? (
            blocksQuery.data.items.map((entry) => (
              <Card key={entry.blocked_user_id} style={styles.blockCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchLabel}>{entry.display_name}</Text>
                  <Text style={styles.switchDesc}>
                    Blocked {formatIsoDateTimeShort(entry.created_at)}
                  </Text>
                </View>
                <Button
                  label="Unblock"
                  variant="outline"
                  loading={unblockMutation.isPending}
                  onPress={() =>
                    void unblockMutation.mutateAsync(entry.blocked_user_id)
                  }
                  style={styles.unblockBtn}
                />
              </Card>
            ))
          ) : (
            <Card muted>
              <Text style={styles.switchDesc}>You have not blocked any users.</Text>
            </Card>
          )}
        </ScreenContainer>
      </Modal>

      <Modal visible={privacyModalOpen} animationType="slide" presentationStyle="pageSheet">
        <ScreenContainer>
          <View style={styles.modalHeader}>
            <Text style={styles.title}>Privacy &amp; Data Safety</Text>
            <Pressable onPress={() => setPrivacyModalOpen(false)} accessibilityRole="button">
              <Ionicons name="close" size={24} color={colors.inkPrimary} />
            </Pressable>
          </View>
          <Card style={styles.sectionCard}>
            <Text style={styles.switchLabel}>What Bell2Bite Collects</Text>
            <Text style={styles.switchDesc}>
              Only your verified name, email, campus role, class timetable, dietary settings, and pinned campus or village spots so food matches fit before your next bell.
            </Text>
            <Text style={styles.switchLabel}>Swiggy Account Link</Text>
            <Text style={styles.switchDesc}>
              Optional. Signing in links your Swiggy account through Swiggy&apos;s own sign-in page; access tokens stay encrypted and can be removed anytime.
            </Text>
            <Text style={styles.switchLabel}>Account Deletion</Text>
            <Text style={styles.switchDesc}>
              Tap Delete Account Permanently on your Profile screen anytime to remove personal records immediately.
            </Text>
          </Card>
        </ScreenContainer>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 4 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  backLabel: { fontSize: 13, fontWeight: '800', color: '#FF5A1F' },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  orderTime: { fontSize: 10.5, fontWeight: '700', color: '#64748B', marginTop: 2 },
  title: { ...typography.h1, color: colors.inkPrimary },
  subtitle: { ...typography.caption, color: colors.inkMuted },
  successCard: {
    backgroundColor: colors.successSoft,
    borderColor: '#B9E4CF',
  },
  successText: { ...typography.captionMedium, color: colors.success },
  profileCard: { gap: spacing.xs },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radii.pill,
    backgroundColor: colors.brandSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...typography.h2, color: colors.inkInverse },
  profileInfo: { flex: 1, gap: 4 },
  profileName: { ...typography.h2, color: colors.inkPrimary },
  badgesRow: { flexDirection: 'row', gap: spacing.xs },
  sectionCard: { gap: spacing.sm },
  groupLabel: { ...typography.captionMedium, color: colors.inkPrimary },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  switchTextWrap: { flex: 1, gap: 2 },
  switchLabel: { ...typography.bodySemibold, color: colors.inkPrimary },
  switchDesc: { ...typography.caption, color: colors.inkSecondary },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  blockCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  unblockBtn: { minHeight: 38, paddingHorizontal: spacing.sm },
});
