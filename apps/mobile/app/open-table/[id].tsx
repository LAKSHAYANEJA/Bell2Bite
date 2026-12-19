import { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { ReportReasonCode } from '@bell2bite/contracts';
import { Bell2BiteApiError } from '@bell2bite/api-client';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import {
  describeClientCacheState,
  formatBudgetBand,
  formatIsoDateTimeShort,
  formatSlugLabel,
  getJoinRequestStatusPresentation,
  getOpenTableStatusPresentation,
  REPORT_REASON_LABELS,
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
import { useAnalyticsCapture } from '../../src/hooks/useAnalyticsCapture';
import {
  useBlockUserMutation,
  useCancelOpenTableMutation,
  useCreateReportMutation,
  useDecideJoinRequestMutation,
  useMeQuery,
  useOpenTableDetailQuery,
  useRequestJoinMutation,
  useTimetableQuery,
} from '../../src/hooks/useBell2BiteQueries';
import { useNetworkStatus } from '../../src/hooks/useNetworkStatus';

export default function OpenTableDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { isConnected } = useNetworkStatus();

  const meQuery = useMeQuery();
  const timetableQuery = useTimetableQuery();
  const detailQuery = useOpenTableDetailQuery(id);
  const { captureEvent } = useAnalyticsCapture(meQuery.data);

  const requestJoinMutation = useRequestJoinMutation(id ?? '');
  const decideMutation = useDecideJoinRequestMutation(id ?? '');
  const cancelTableMutation = useCancelOpenTableMutation(id ?? '');
  const blockUserMutation = useBlockUserMutation();
  const reportMutation = useCreateReportMutation();

  const [joinNote, setJoinNote] = useState('');
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<{
    message: string;
    requestId?: string | null;
  } | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReasonCode>('misleading_info');
  const [reportDetails, setReportDetails] = useState('');

  const timezone = timetableQuery.data?.timezone ?? 'Asia/Kolkata';
  const cacheBanner = describeClientCacheState({
    isConnected,
    dataUpdatedAtMs: detailQuery.dataUpdatedAt ?? 0,
  });

  const handleApiError = (err: unknown, fallback: string) => {
    if (err instanceof Bell2BiteApiError) {
      setActionErr({ message: err.message, requestId: err.requestId });
    } else {
      setActionErr({
        message: err instanceof Error ? err.message : fallback,
      });
    }
  };

  if (detailQuery.isLoading && !detailQuery.data) {
    return (
      <ScreenContainer>
        <LoadingSkeletonCard lines={5} />
        <LoadingSkeletonCard lines={3} />
      </ScreenContainer>
    );
  }

  if (detailQuery.isError && !detailQuery.data) {
    const err =
      detailQuery.error instanceof Bell2BiteApiError ? detailQuery.error : null;
    return (
      <ScreenContainer>
        <ErrorBanner
          title="Unable to load Open Table"
          message={err?.message ?? 'Check connection and retry.'}
          requestId={err?.requestId}
          onRetry={() => void detailQuery.refetch()}
        />
      </ScreenContainer>
    );
  }

  const table = detailQuery.data;
  if (!table) return null;

  const statusMeta = getOpenTableStatusPresentation(table.status);
  const myRequest = !table.viewer_is_host
    ? table.join_requests.find((r) => r.requester_id === meQuery.data?.user.id) ?? null
    : null;
  const canStudentAct = meQuery.data?.user.role !== 'partner_viewer';
  const canSendJoinRequest =
    canStudentAct &&
    !table.viewer_is_host &&
    table.status === 'open' &&
    table.remaining_seats > 0 &&
    (!myRequest ||
      myRequest.status === 'cancelled' ||
      myRequest.status === 'expired');

  const fillRatio = Math.min(1, table.seats_taken / table.capacity);

  const handleJoinSubmit = async () => {
    setActionErr(null);
    setActionMsg(null);
    try {
      await requestJoinMutation.mutateAsync(joinNote.trim() || null);
      setJoinNote('');
      setActionMsg('Join request sent. The host will review it shortly.');
      void captureEvent({
        event_type: 'join_request_created',
        coarse_area: table.area_id,
        cuisine: table.cuisine,
        budget_band: table.budget_band,
      });
    } catch (err) {
      handleApiError(err, 'Failed to send join request.');
    }
  };

  const handleDecision = async (
    requestId: string,
    decision: 'accept' | 'decline' | 'cancel'
  ) => {
    setActionErr(null);
    setActionMsg(null);
    try {
      await decideMutation.mutateAsync({ requestId, decision });
      if (decision === 'accept') {
        setActionMsg('Guest accepted and seat confirmed.');
        void captureEvent({
          event_type: 'join_request_accepted',
          coarse_area: table.area_id,
          cuisine: table.cuisine,
          budget_band: table.budget_band,
        });
      } else if (decision === 'decline') {
        setActionMsg('Join request declined.');
      } else {
        setActionMsg('Your join request was cancelled.');
      }
    } catch (err) {
      handleApiError(err, 'Failed to update join request.');
    }
  };

  const confirmCancelTable = () => {
    Alert.alert(
      'Cancel Open Table?',
      'This cancels the table and all pending/accepted join requests.',
      [
        { text: 'Keep Table', style: 'cancel' },
        {
          text: 'Cancel Table',
          style: 'destructive',
          onPress: () => {
            void cancelTableMutation
              .mutateAsync()
              .then(() => setActionMsg('Open Table cancelled.'))
              .catch((err) => handleApiError(err, 'Failed to cancel table.'));
          },
        },
      ]
    );
  };

  const confirmBlockHost = () => {
    Alert.alert(
      `Block ${table.host_display_name}?`,
      'You will no longer see each other’s Open Tables or send join requests.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block User',
          style: 'destructive',
          onPress: () => {
            void blockUserMutation
              .mutateAsync(table.host_user_id)
              .then(() => router.back())
              .catch((err) => handleApiError(err, 'Failed to block user.'));
          },
        },
      ]
    );
  };

  const submitReport = async () => {
    setActionErr(null);
    try {
      const res = await reportMutation.mutateAsync({
        target_type: 'open_table',
        target_id: table.id,
        reason_code: reportReason,
        details: reportDetails.trim() || null,
      });
      setReportModalOpen(false);
      setReportDetails('');
      setActionMsg(`Abuse report submitted (status: ${res.status}).`);
    } catch (err) {
      handleApiError(err, 'Failed to submit report.');
    }
  };

  return (
    <ScreenContainer
      refreshing={detailQuery.isRefetching}
      onRefresh={() => void detailQuery.refetch()}
    >
      <DataHonestyBanner state={cacheBanner} />

      {actionErr ? (
        <ErrorBanner
          title="Action failed"
          message={actionErr.message}
          requestId={actionErr.requestId}
        />
      ) : null}

      {actionMsg ? (
        <Card style={styles.noticeCard}>
          <Text style={styles.noticeText}>{actionMsg}</Text>
        </Card>
      ) : null}

      <Card style={styles.mainCard}>
        <View style={styles.topRow}>
          <StatusPill label={statusMeta.label} tone={statusMeta.tone} compact />
          <StatusPill
            label={
              table.visibility === 'campus_opt_in' ? 'Campus Opt-in' : 'Invite Only'
            }
            tone="neutral"
            compact
          />
          {table.viewer_is_host ? (
            <StatusPill label="Host" tone="brand" compact />
          ) : null}
        </View>

        <Text style={styles.title}>{table.title}</Text>
        <Text style={styles.meta}>
          Host: {table.host_display_name} · {table.custom_spot_name || table.area_label}
        </Text>
        <Text style={styles.meta}>
          Starts: {formatIsoDateTimeShort(table.start_at, timezone)}
          {table.end_at ? ` – ${formatIsoDateTimeShort(table.end_at, timezone)}` : ''}
        </Text>

        {table.partner_venue_name ? (
          <View style={styles.rulesBox}>
            <Text style={styles.rulesLabel}>
              Venue Reservation · {table.partner_venue_name}
            </Text>
            <Text style={styles.rulesBody}>
              Status:{' '}
              {table.partner_ack_status === 'pending'
                ? 'Awaiting shop confirmation'
                : (table.partner_ack_status ?? 'none').toUpperCase()}
              {table.partner_ack_status === 'declined' && table.partner_decline_reason
                ? ` — ${table.partner_decline_reason}`
                : ''}
            </Text>
          </View>
        ) : null}

        <View style={styles.tagRow}>
          <StatusPill label={formatSlugLabel(table.cuisine)} tone="neutral" compact />
          <StatusPill label={formatBudgetBand(table.budget_band)} tone="neutral" compact />
        </View>

        <View style={styles.progressWrap}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${fillRatio * 100}%` }]} />
          </View>
          <Text style={styles.seatsSummary}>
            {table.seats_taken} of {table.capacity} seats filled ·{' '}
            {table.remaining_seats} remaining
          </Text>
        </View>

        {table.house_rules ? (
          <View style={styles.rulesBox}>
            <Text style={styles.rulesLabel}>House Rules</Text>
            <Text style={styles.rulesBody}>{table.house_rules}</Text>
          </View>
        ) : null}
      </Card>

      <Card style={styles.privacyCard}>
        <View style={styles.privacyHeader}>
          <Ionicons
            name={table.venue_note || table.accepted_participants.length > 0 ? 'lock-open-outline' : 'lock-closed-outline'}
            size={18}
            color={colors.brandSecondary}
          />
          <Text style={styles.cardTitle}>Meetup Spot & Participants</Text>
        </View>

        {table.venue_note || table.accepted_participants.length > 0 ? (
          <View style={styles.privateBody}>
            <Text style={styles.venueText}>
              {table.venue_note ?? 'Host did not add a specific venue note.'}
            </Text>
            <View style={styles.participantsList}>
              {table.accepted_participants.map((p) => (
                <StatusPill
                  key={p.user_id}
                  label={`${p.display_name} (${p.role})`}
                  tone={p.role === 'host' ? 'brand' : 'success'}
                  compact
                />
              ))}
            </View>
          </View>
        ) : (
          <Text style={styles.lockedText}>
            Privacy protected: Exact meetup details and guest names are unlocked
            only after the host accepts your join request.
          </Text>
        )}
      </Card>

      {canSendJoinRequest ? (
        <Card style={styles.actionCard}>
          <Text style={styles.cardTitle}>Request to Join</Text>
          <TextField
            label="Intro Note (Optional)"
            value={joinNote}
            onChangeText={setJoinNote}
            placeholder="e.g. Free right after 12:40 lab!"
            maxLength={200}
          />
          <Button
            label="Send Join Request"
            onPress={() => void handleJoinSubmit()}
            loading={requestJoinMutation.isPending}
            disabled={!isConnected}
          />
        </Card>
      ) : null}

      {!table.viewer_is_host && myRequest ? (
        <Card style={styles.actionCard}>
          <View style={styles.reqStatusRow}>
            <Text style={styles.cardTitle}>Your Request</Text>
            <StatusPill
              label={getJoinRequestStatusPresentation(myRequest.status).label}
              tone={getJoinRequestStatusPresentation(myRequest.status).tone}
              compact
            />
          </View>
          {myRequest.note ? (
            <Text style={styles.meta}>Note: "{myRequest.note}"</Text>
          ) : null}
          {myRequest.status === 'pending' || myRequest.status === 'accepted' ? (
            <Button
              label="Cancel My Request"
              variant="outline"
              onPress={() => void handleDecision(myRequest.id, 'cancel')}
              loading={decideMutation.isPending}
              disabled={!isConnected}
            />
          ) : null}
        </Card>
      ) : null}

      {table.viewer_is_host ? (
        <View style={styles.hostSection}>
          <SectionHeader
            title={`Join Requests (${table.join_requests.length})`}
            subtitle="Accepting a guest automatically reserves a seat"
          />
          {table.join_requests.length === 0 ? (
            <Card muted>
              <Text style={styles.meta}>No join requests yet.</Text>
            </Card>
          ) : (
            table.join_requests.map((req) => {
              const reqMeta = getJoinRequestStatusPresentation(req.status);
              return (
                <Card key={req.id} style={styles.reqCard}>
                  <View style={styles.reqTop}>
                    <Text style={styles.reqName}>{req.requester_display_name}</Text>
                    <StatusPill label={reqMeta.label} tone={reqMeta.tone} compact />
                  </View>
                  {req.note ? <Text style={styles.reqNote}>"{req.note}"</Text> : null}
                  {req.status === 'pending' ? (
                    <View style={styles.reqActions}>
                      <Button
                        label="Accept"
                        onPress={() => void handleDecision(req.id, 'accept')}
                        disabled={
                          !isConnected ||
                          table.remaining_seats < 1 ||
                          table.status !== 'open'
                        }
                        loading={decideMutation.isPending}
                        style={styles.reqBtn}
                      />
                      <Button
                        label="Decline"
                        variant="outline"
                        onPress={() => void handleDecision(req.id, 'decline')}
                        disabled={!isConnected}
                        loading={decideMutation.isPending}
                        style={styles.reqBtn}
                      />
                    </View>
                  ) : null}
                </Card>
              );
            })
          )}

          {table.status === 'open' || table.status === 'full' ? (
            <Button
              label="Cancel Open Table"
              variant="danger"
              onPress={confirmCancelTable}
              loading={cancelTableMutation.isPending}
              disabled={!isConnected}
            />
          ) : null}
        </View>
      ) : null}

      {!table.viewer_is_host ? (
        <Card muted style={styles.safetyCard}>
          <Text style={styles.cardTitle}>Safety & Moderation</Text>
          <View style={styles.safetyRow}>
            <Button
              label="Report Table"
              variant="outline"
              onPress={() => setReportModalOpen(true)}
              style={styles.safetyBtn}
            />
            <Button
              label="Block Host"
              variant="outline"
              onPress={confirmBlockHost}
              loading={blockUserMutation.isPending}
              style={styles.safetyBtn}
            />
          </View>
        </Card>
      ) : null}

      <Modal visible={reportModalOpen} animationType="slide" presentationStyle="pageSheet">
        <ScreenContainer>
          <View style={styles.modalHeader}>
            <Text style={styles.title}>Report Open Table</Text>
            <Pressable onPress={() => setReportModalOpen(false)} accessibilityRole="button">
              <Ionicons name="close" size={24} color={colors.inkPrimary} />
            </Pressable>
          </View>
          <Text style={styles.meta}>Select a reason:</Text>
          <View style={styles.tagRow}>
            {(Object.keys(REPORT_REASON_LABELS) as ReportReasonCode[]).map((code) => (
              <Chip
                key={code}
                label={REPORT_REASON_LABELS[code]}
                selected={reportReason === code}
                onPress={() => setReportReason(code)}
              />
            ))}
          </View>
          <TextField
            label="Details (Optional)"
            value={reportDetails}
            onChangeText={setReportDetails}
            multiline
            maxLength={500}
            placeholder="Describe what happened..."
          />
          <Button
            label="Submit Report"
            onPress={() => void submitReport()}
            loading={reportMutation.isPending}
          />
        </ScreenContainer>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  noticeCard: {
    backgroundColor: colors.successSoft,
    borderColor: '#B9E4CF',
  },
  noticeText: { ...typography.captionMedium, color: colors.success },
  mainCard: { gap: spacing.xs },
  topRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  title: { ...typography.h1, color: colors.inkPrimary, marginTop: 2 },
  meta: { ...typography.caption, color: colors.inkSecondary },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: 4 },
  progressWrap: { gap: 6, marginTop: spacing.xs },
  progressTrack: {
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceSubtle,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.brandPrimary,
    borderRadius: radii.pill,
  },
  seatsSummary: { ...typography.captionMedium, color: colors.brandSecondary },
  rulesBox: {
    marginTop: spacing.xs,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.sm,
    padding: spacing.sm,
    gap: 2,
  },
  rulesLabel: { ...typography.label, color: colors.inkPrimary },
  rulesBody: { ...typography.caption, color: colors.inkSecondary },
  privacyCard: { gap: spacing.sm },
  privacyHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  cardTitle: { ...typography.h3, color: colors.inkPrimary },
  privateBody: { gap: spacing.sm },
  venueText: { ...typography.bodyMedium, color: colors.inkPrimary },
  participantsList: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  lockedText: { ...typography.caption, color: colors.inkSecondary },
  actionCard: { gap: spacing.sm },
  reqStatusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  hostSection: { gap: spacing.sm },
  reqCard: { gap: spacing.xs },
  reqTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reqName: { ...typography.bodySemibold, color: colors.inkPrimary },
  reqNote: { ...typography.caption, color: colors.inkSecondary },
  reqActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  reqBtn: { flex: 1, minHeight: 40 },
  safetyCard: { gap: spacing.sm },
  safetyRow: { flexDirection: 'row', gap: spacing.sm },
  safetyBtn: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
