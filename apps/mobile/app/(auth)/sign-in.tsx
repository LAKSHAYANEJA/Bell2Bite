import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { DemoAccountKey } from '@bell2bite/contracts';
import { Bell2BiteApiError } from '@bell2bite/api-client';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import { validateApiBaseUrl } from '@bell2bite/domain';
import {
  Button,
  Card,
  Chip,
  ErrorBanner,
  ScreenContainer,
  StatusPill,
  TextField,
} from '@bell2bite/mobile-ui';
import {
  ALLOW_DEMO_AUTH,
  APP_ENV,
  canCustomizeServerUrl,
  DEFAULT_CORE_API_URL,
} from '../../src/config/env';
import { apiClient, getEffectiveApiBaseUrl } from '../../src/lib/api';
import { useAuthActions } from '../../src/hooks/useAuthSession';
import { useAppStore } from '../../src/store/app-store';

const DEMO_CARDS: Array<{
  key: DemoAccountKey;
  name: string;
  roleLabel: string;
  summary: string;
}> = [
  {
    key: 'maya',
    name: 'Maya K.',
    roleLabel: 'Student · Host',
    summary: 'Overlapping Tue classes, South Gate Open Table host, analytics opt-in',
  },
  {
    key: 'arjun',
    name: 'Arjun R.',
    roleLabel: 'Student · Guest',
    summary: 'Hostel Zone student, tests joining Open Tables & seeing gated venue notes',
  },
  {
    key: 'rohan',
    name: 'Rohan S.',
    roleLabel: 'Student · Opt-out',
    summary: 'Analytics consent OFF by default; tests privacy-preserving core access',
  },
  {
    key: 'canteen_partner',
    name: 'Campus Dining Insights',
    roleLabel: 'Partner Viewer',
    summary: 'Views cohort-protected CRAVEGRAPH demand bands; restricted from Open Tables',
  },
];

export default function SignInScreen() {
  const { signInWithDemoAccount, signInWithBearerToken } = useAuthActions();
  const sessionExpiredReason = useAppStore((s) => s.sessionExpiredReason);
  const apiBaseUrlOverride = useAppStore((s) => s.apiBaseUrlOverride);
  const setApiBaseUrlOverride = useAppStore((s) => s.setApiBaseUrlOverride);

  const [loadingAccount, setLoadingAccount] = useState<DemoAccountKey | null>(null);
  const [bearerToken, setBearerToken] = useState('');
  const [tokenLoading, setTokenLoading] = useState(false);
  const [showJwtInput, setShowJwtInput] = useState(!ALLOW_DEMO_AUTH);
  const [showDevServer, setShowDevServer] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState(
    apiBaseUrlOverride ?? DEFAULT_CORE_API_URL
  );
  const [healthStatus, setHealthStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<{ message: string; requestId?: string | null } | null>(
    null
  );

  const handleDemoLogin = async (account: DemoAccountKey) => {
    setErrorMsg(null);
    setLoadingAccount(account);
    try {
      await signInWithDemoAccount(account);
    } catch (err) {
      if (err instanceof Bell2BiteApiError) {
        setErrorMsg({ message: err.message, requestId: err.requestId });
      } else {
        setErrorMsg({
          message: err instanceof Error ? err.message : 'Unable to sign in.',
        });
      }
    } finally {
      setLoadingAccount(null);
    }
  };

  const handleJwtLogin = async () => {
    if (!bearerToken.trim()) {
      setErrorMsg({ message: 'Paste a valid Bearer JWT issued by Core API.' });
      return;
    }
    setErrorMsg(null);
    setTokenLoading(true);
    try {
      await signInWithBearerToken(bearerToken);
    } catch (err) {
      if (err instanceof Bell2BiteApiError) {
        setErrorMsg({ message: err.message, requestId: err.requestId });
      } else {
        setErrorMsg({
          message: err instanceof Error ? err.message : 'Invalid token.',
        });
      }
    } finally {
      setTokenLoading(false);
    }
  };

  const handleApplyServerUrl = async (targetUrl: string) => {
    const validation = validateApiBaseUrl(targetUrl, APP_ENV);
    if (!validation.valid) {
      setHealthStatus(validation.reason ?? 'Invalid API URL');
      return;
    }
    setApiBaseUrlOverride(targetUrl);
    setCustomUrlInput(targetUrl);
    setHealthStatus('Checking /health...');
    try {
      const res = await apiClient.health.check();
      setHealthStatus(`Connected: ${res.service ?? 'core-api'} (${res.status})`);
    } catch (err) {
      setHealthStatus(
        err instanceof Error ? `Check failed: ${err.message}` : 'Health check failed'
      );
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.hero}>
        <View style={styles.brandBadge}>
          <Ionicons name="restaurant" size={24} color={colors.inkInverse} />
        </View>
        <Text style={styles.title}>Bell2Bite</Text>
        <Text style={styles.subtitle}>
          Schedule-aware campus dining, AfterClass Open Tables, and privacy-safe demand
          pulse.
        </Text>
        <View style={styles.metaRow}>
          <StatusPill label={`Env: ${APP_ENV}`} tone="brand" compact />
          <StatusPill label="SecureStore JWT" tone="info" compact />
        </View>
      </View>

      {sessionExpiredReason ? (
        <ErrorBanner title="Session expired" message={sessionExpiredReason} />
      ) : null}

      {errorMsg ? (
        <ErrorBanner
          title="Sign-in failed"
          message={errorMsg.message}
          requestId={errorMsg.requestId}
        />
      ) : null}

      {ALLOW_DEMO_AUTH ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Demo Accounts</Text>
          <Text style={styles.sectionNote}>
            Synthetic seeded accounts for end-to-end Core API / Mock API verification.
          </Text>
          {DEMO_CARDS.map((card) => (
            <Card key={card.key} style={styles.demoCard}>
              <View style={styles.demoHeader}>
                <View style={styles.demoTitleBlock}>
                  <Text style={styles.demoName}>{card.name}</Text>
                  <StatusPill
                    label={card.roleLabel}
                    tone={card.key === 'canteen_partner' ? 'info' : 'neutral'}
                    compact
                  />
                </View>
                <Button
                  label="Sign in"
                  onPress={() => handleDemoLogin(card.key)}
                  loading={loadingAccount === card.key}
                  disabled={loadingAccount !== null && loadingAccount !== card.key}
                  style={styles.demoBtn}
                />
              </View>
              <Text style={styles.demoSummary}>{card.summary}</Text>
            </Card>
          ))}
        </View>
      ) : null}

      <Card>
        <Pressable
          onPress={() => setShowJwtInput((v) => !v)}
          style={styles.toggleRow}
          accessibilityRole="button"
        >
          <Text style={styles.toggleTitle}>Sign in with Bearer JWT</Text>
          <Ionicons
            name={showJwtInput ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={colors.inkSecondary}
          />
        </Pressable>
        {showJwtInput ? (
          <View style={styles.jwtBox}>
            <TextField
              label="Access Token"
              value={bearerToken}
              onChangeText={setBearerToken}
              placeholder="Paste JWT issued by Core API"
              autoCapitalize="none"
              autoCorrect={false}
              multiline
              helperText="Stored encrypted in device SecureStore; never written to logs."
            />
            <Button
              label="Verify & Continue"
              onPress={handleJwtLogin}
              loading={tokenLoading}
              variant="secondary"
            />
          </View>
        ) : null}
      </Card>

      {canCustomizeServerUrl() ? (
        <Card muted>
          <Pressable
            onPress={() => setShowDevServer((v) => !v)}
            style={styles.toggleRow}
            accessibilityRole="button"
          >
            <View style={styles.devTitleRow}>
              <Ionicons name="server-outline" size={16} color={colors.inkSecondary} />
              <Text style={styles.toggleTitle}>Developer API Target</Text>
            </View>
            <Text style={styles.endpointPreview} numberOfLines={1}>
              {getEffectiveApiBaseUrl()}
            </Text>
          </Pressable>

          {showDevServer ? (
            <View style={styles.devBox}>
              <View style={styles.presetRow}>
                <Chip
                  label="Mock API (:4010)"
                  selected={customUrlInput.includes(':4010')}
                  onPress={() => void handleApplyServerUrl('http://localhost:4010')}
                />
                <Chip
                  label="Core API (:4000)"
                  selected={customUrlInput.includes(':4000')}
                  onPress={() => void handleApplyServerUrl('http://localhost:4000')}
                />
              </View>
              <TextField
                label="Custom API Base URL"
                value={customUrlInput}
                onChangeText={setCustomUrlInput}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="http://192.168.1.10:4000"
                helperText="For a physical phone on Wi-Fi, use your PC LAN IP instead of localhost."
              />
              <Button
                label="Save & Test Connection"
                onPress={() => void handleApplyServerUrl(customUrlInput)}
                variant="outline"
              />
              {healthStatus ? (
                <Text style={styles.healthText}>{healthStatus}</Text>
              ) : null}
            </View>
          ) : null}
        </Card>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    paddingTop: spacing.md,
    gap: spacing.xs,
  },
  brandBadge: {
    width: 56,
    height: 56,
    borderRadius: radii.lg,
    backgroundColor: colors.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xxs,
  },
  title: {
    ...typography.display,
    color: colors.inkPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.inkSecondary,
    textAlign: 'center',
    maxWidth: 340,
  },
  metaRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.xxs,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.inkPrimary,
  },
  sectionNote: {
    ...typography.caption,
    color: colors.inkSecondary,
  },
  demoCard: {
    gap: spacing.xs,
  },
  demoHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  demoTitleBlock: {
    flex: 1,
    gap: 4,
  },
  demoName: {
    ...typography.h3,
    color: colors.inkPrimary,
  },
  demoBtn: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
  },
  demoSummary: {
    ...typography.caption,
    color: colors.inkSecondary,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  toggleTitle: {
    ...typography.bodySemibold,
    color: colors.inkPrimary,
  },
  jwtBox: {
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  devTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  endpointPreview: {
    ...typography.caption,
    color: colors.inkMuted,
    maxWidth: 160,
  },
  devBox: {
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  healthText: {
    ...typography.captionMedium,
    color: colors.brandSecondary,
  },
});
