import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  BUDGET_BAND_PAISE_RANGES,
  CAMPUS_ZONE_METADATA,
  type BudgetBand,
  type CampusZone,
  type DemoAccountKey,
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
import { ALLOW_DEMO_AUTH, APP_ENV } from '../../src/config/env';
import { getEffectiveApiBaseUrl } from '../../src/lib/api';
import { useAuthActions } from '../../src/hooks/useAuthSession';
import {
  useBlocksQuery,
  useMeQuery,
  useUnblockUserMutation,
  useUpdateConsentMutation,
  useUpdatePreferencesMutation,
} from '../../src/hooks/useBell2BiteQueries';
import { useNetworkStatus } from '../../src/hooks/useNetworkStatus';
import { useAppStore } from '../../src/store/app-store';

export default function ProfileSettingsScreen() {
  const { isConnected } = useNetworkStatus();
  const { signOut, signInWithDemoAccount } = useAuthActions();

  const meQuery = useMeQuery();
  const blocksQuery = useBlocksQuery();
  const updatePrefs = useUpdatePreferencesMutation();
  const updateConsent = useUpdateConsentMutation();
  const unblockMutation = useUnblockUserMutation();

  const notificationPrefs = useAppStore((s) => s.notificationPrefs);
  const updateNotificationPrefs = useAppStore((s) => s.updateNotificationPrefs);

  const [displayName, setDisplayName] = useState('');
  const [campusZone, setCampusZone] = useState<CampusZone | null>('north_quad');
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
  const [switchingAccount, setSwitchingAccount] = useState<DemoAccountKey | null>(null);

  useEffect(() => {
    if (!meQuery.data) return;
    setDisplayName(meQuery.data.user.display_name);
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
        campus_zone_id: campusZone,
        budget_band: budgetBand,
        max_budget_minor: parsedMax,
        cuisine_preferences: cuisines,
        dietary_preferences: dietary,
      });
      setSaveNotice('Preferences saved to Core API.');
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

  const handleSwitchDemo = async (account: DemoAccountKey) => {
    setSwitchingAccount(account);
    setSaveErr(null);
    try {
      await signInWithDemoAccount(account);
    } catch (err) {
      setSaveErr({
        message: err instanceof Error ? err.message : 'Unable to switch demo account.',
      });
    } finally {
      setSwitchingAccount(null);
    }
  };

  const me = meQuery.data;

  return (
    <ScreenContainer
      refreshing={meQuery.isRefetching}
      onRefresh={() => void meQuery.refetch()}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Profile & Settings</Text>
        <Text style={styles.subtitle}>
          Env: {APP_ENV} · {getEffectiveApiBaseUrl()}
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
                  <StatusPill label={me.user.role} tone="brand" compact />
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

            <Text style={styles.groupLabel}>Primary Campus Zone</Text>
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
              helperText="Stored in integer INR paise on Core API."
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
            title="Privacy & Consent Controls"
            subtitle={`Policy ${me.consent.consent_version} · Logged on Core API`}
          />

          <Card style={styles.sectionCard}>
            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <Text style={styles.switchLabel}>CRAVEGRAPH Analytics Consent</Text>
                <Text style={styles.switchDesc}>
                  Optional. Allows coarse time-bucket & zone demand events (revoking
                  stops capture immediately).
                  {me.consent.analytics_consent_updated_at
                    ? ` Updated ${formatIsoDateTimeShort(me.consent.analytics_consent_updated_at)}.`
                    : ''}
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
                <Text style={styles.switchLabel}>AfterClass Social Visibility</Text>
                <Text style={styles.switchDesc}>
                  Allows your display name on Open Tables you host or request to join.
                  Timetables stay private.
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
                <Text style={styles.switchLabel}>AI Ranking Explanations</Text>
                <Text style={styles.switchDesc}>
                  Permits stateless FastAPI ranking explanations (never alters timetable
                  or seats).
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
            title="Notification Preferences (Device)"
            subtitle="Local client preferences; remote push registration pending backend endpoint"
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

          <Card style={styles.sectionCard}>
            <Button
              label={`Blocked Users (${blocksQuery.data?.items.length ?? 0})`}
              variant="outline"
              onPress={() => setBlocksModalOpen(true)}
            />
            <Button
              label="Sign Out"
              variant="danger"
              onPress={() => void signOut()}
            />
          </Card>

          {ALLOW_DEMO_AUTH ? (
            <Card muted style={styles.sectionCard}>
              <Text style={styles.groupLabel}>Switch Demo Account</Text>
              <View style={styles.chipWrap}>
                {(['maya', 'arjun', 'rohan', 'canteen_partner'] as DemoAccountKey[]).map(
                  (acc) => (
                    <Chip
                      key={acc}
                      label={
                        switchingAccount === acc ? `Switching (${acc})...` : acc
                      }
                      selected={false}
                      onPress={() => void handleSwitchDemo(acc)}
                    />
                  )
                )}
              </View>
            </Card>
          ) : null}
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
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: 2 },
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
