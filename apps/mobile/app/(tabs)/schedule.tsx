import { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Ionicons } from '@expo/vector-icons';
import { z } from 'zod';
import {
  CAMPUS_ZONE_METADATA,
  CampusZoneEnum,
  LocalTimeHHMMSchema,
  WeekdayEnum,
  type CampusZone,
  type TimetableSlot,
  type Weekday,
} from '@bell2bite/contracts';
import { Bell2BiteApiError } from '@bell2bite/api-client';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import {
  describeClientCacheState,
  findOverlappingSlotIds,
  formatCampusZone,
  WEEKDAY_LABELS,
  WEEKDAY_ORDER,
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
  TextField,
} from '@bell2bite/mobile-ui';
import {
  useMealWindowsQuery,
  useTimetableQuery,
  useUpdateTimetableMutation,
} from '../../src/hooks/useBell2BiteQueries';
import { useNetworkStatus } from '../../src/hooks/useNetworkStatus';

const TIMEZONE_PRESETS = ['Asia/Kolkata', 'America/New_York', 'Europe/London', 'UTC'];

// Sample week aligned to 2026-12-14 (Mon) .. 2026-12-20 (Sun) for consistent weekday timeline preview
const WEEKDAY_PREVIEW_DATES: Record<Weekday, string> = {
  mon: '2026-12-14',
  tue: '2026-12-15',
  wed: '2026-12-16',
  thu: '2026-12-17',
  fri: '2026-12-18',
  sat: '2026-12-19',
  sun: '2026-12-20',
};

const SlotFormSchema = z
  .object({
    weekday: WeekdayEnum,
    start_time: LocalTimeHHMMSchema,
    end_time: LocalTimeHHMMSchema,
    label: z.string().trim().min(1, 'Class name is required').max(80),
    course_code: z.string().trim().max(24).nullable().optional(),
    campus_zone: CampusZoneEnum.nullable().optional(),
    is_active: z.boolean(),
  })
  .refine((slot) => slot.end_time > slot.start_time, {
    message: 'End time must be strictly after start time',
    path: ['end_time'],
  });

type SlotFormValues = z.infer<typeof SlotFormSchema>;

export default function ScheduleScreen() {
  const { isConnected } = useNetworkStatus();
  const timetableQuery = useTimetableQuery();
  const updateMutation = useUpdateTimetableMutation();

  const [activeWeekday, setActiveWeekday] = useState<Weekday>('tue');
  const [draftSlots, setDraftSlots] = useState<TimetableSlot[]>([]);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [safetyBuffer, setSafetyBuffer] = useState(15);
  const [minWindow, setMinWindow] = useState(15);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [versionConflictMsg, setVersionConflictMsg] = useState<string | null>(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);

  const previewDate = WEEKDAY_PREVIEW_DATES[activeWeekday];
  const windowsPreviewQuery = useMealWindowsQuery(previewDate);

  useEffect(() => {
    if (timetableQuery.data && !hasUnsavedChanges) {
      setDraftSlots(timetableQuery.data.slots);
      setTimezone(timetableQuery.data.timezone);
      setSafetyBuffer(timetableQuery.data.safety_buffer_minutes);
      setMinWindow(timetableQuery.data.min_window_minutes);
    }
  }, [timetableQuery.data, hasUnsavedChanges]);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SlotFormValues>({
    resolver: zodResolver(SlotFormSchema),
    defaultValues: {
      weekday: activeWeekday,
      start_time: '11:00',
      end_time: '12:00',
      label: '',
      course_code: '',
      campus_zone: 'engineering_block',
      is_active: true,
    },
  });

  const daySlots = useMemo(
    () =>
      draftSlots
        .filter((s) => s.weekday === activeWeekday)
        .slice()
        .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [draftSlots, activeWeekday]
  );

  const overlappingIds = useMemo(
    () => findOverlappingSlotIds(draftSlots, activeWeekday),
    [draftSlots, activeWeekday]
  );

  const openAddModal = () => {
    setEditingSlotId(null);
    reset({
      weekday: activeWeekday,
      start_time: '11:00',
      end_time: '12:00',
      label: '',
      course_code: '',
      campus_zone: 'engineering_block',
      is_active: true,
    });
    setSlotModalOpen(true);
  };

  const openEditModal = (slot: TimetableSlot) => {
    setEditingSlotId(slot.id);
    reset({
      weekday: slot.weekday,
      start_time: slot.start_time,
      end_time: slot.end_time,
      label: slot.label,
      course_code: slot.course_code ?? '',
      campus_zone: slot.campus_zone ?? null,
      is_active: slot.is_active,
    });
    setSlotModalOpen(true);
  };

  const onSaveSlotForm = handleSubmit((values) => {
    const cleanSlot: TimetableSlot = {
      id: editingSlotId ?? `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      weekday: values.weekday,
      start_time: values.start_time,
      end_time: values.end_time,
      label: values.label.trim(),
      course_code: values.course_code?.trim() || null,
      campus_zone: values.campus_zone ?? null,
      is_active: values.is_active,
    };

    setDraftSlots((prev) => {
      if (editingSlotId) {
        return prev.map((s) => (s.id === editingSlotId ? cleanSlot : s));
      }
      return [...prev, cleanSlot];
    });
    setHasUnsavedChanges(true);
    setSaveSuccessMsg(null);
    setSlotModalOpen(false);
  });

  const handleDeleteSlot = (id: string) => {
    setDraftSlots((prev) => prev.filter((s) => s.id !== id));
    setHasUnsavedChanges(true);
    setSaveSuccessMsg(null);
  };

  const handleToggleSlotActive = (id: string) => {
    setDraftSlots((prev) =>
      prev.map((s) => (s.id === id ? { ...s, is_active: !s.is_active } : s))
    );
    setHasUnsavedChanges(true);
    setSaveSuccessMsg(null);
  };

  const handleSaveTimetable = async () => {
    setVersionConflictMsg(null);
    setSaveSuccessMsg(null);
    try {
      const saved = await updateMutation.mutateAsync({
        timezone: timezone.trim() || 'Asia/Kolkata',
        safety_buffer_minutes: safetyBuffer,
        min_window_minutes: minWindow,
        expected_version: timetableQuery.data?.timetable_version,
        slots: draftSlots.map((s) => ({
          weekday: s.weekday,
          start_time: s.start_time,
          end_time: s.end_time,
          label: s.label,
          course_code: s.course_code,
          campus_zone: s.campus_zone,
          is_active: s.is_active,
        })),
      });
      setDraftSlots(saved.slots);
      setHasUnsavedChanges(false);
      setSaveSuccessMsg(
        `Saved timetable v${saved.timetable_version} and recalculated meal windows.`
      );
      void windowsPreviewQuery.refetch();
    } catch (err) {
      if (err instanceof Bell2BiteApiError && err.code === 'CONFLICT') {
        setVersionConflictMsg(
          `${err.message} Reload latest timetable before saving again.`
        );
      }
    }
  };

  const handleReloadLatest = async () => {
    setVersionConflictMsg(null);
    setHasUnsavedChanges(false);
    await timetableQuery.refetch();
  };

  const cacheBanner = describeClientCacheState({
    isConnected,
    dataUpdatedAtMs: timetableQuery.dataUpdatedAt ?? 0,
  });

  const apiErr =
    timetableQuery.error instanceof Bell2BiteApiError
      ? timetableQuery.error
      : updateMutation.error instanceof Bell2BiteApiError
        ? updateMutation.error
        : null;

  return (
    <ScreenContainer
      refreshing={timetableQuery.isRefetching}
      onRefresh={() => void timetableQuery.refetch()}
    >
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.title}>Weekly Timetable</Text>
          <Text style={styles.subtitle}>
            Version {timetableQuery.data?.timetable_version ?? 0} · {timezone}
          </Text>
        </View>
        <Button label="+ Class" onPress={openAddModal} style={styles.addBtn} />
      </View>

      <DataHonestyBanner state={cacheBanner} />

      {versionConflictMsg ? (
        <ErrorBanner
          title="Version conflict detected"
          message={versionConflictMsg}
          onRetry={() => void handleReloadLatest()}
          retryLabel="Reload Latest Timetable"
        />
      ) : null}

      {apiErr && apiErr.code !== 'CONFLICT' ? (
        <ErrorBanner
          title="Timetable sync issue"
          message={apiErr.message}
          requestId={apiErr.requestId}
          onRetry={() => void timetableQuery.refetch()}
        />
      ) : null}

      {saveSuccessMsg ? (
        <Card style={styles.successBanner}>
          <Ionicons name="checkmark-circle" size={18} color={colors.success} />
          <Text style={styles.successText}>{saveSuccessMsg}</Text>
        </Card>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.weekdayRow}
      >
        {WEEKDAY_ORDER.map((day) => {
          const count = draftSlots.filter((s) => s.weekday === day && s.is_active).length;
          return (
            <Chip
              key={day}
              label={`${WEEKDAY_LABELS[day].short}${count > 0 ? ` (${count})` : ''}`}
              selected={activeWeekday === day}
              onPress={() => setActiveWeekday(day)}
            />
          );
        })}
      </ScrollView>

      {timetableQuery.isLoading && !timetableQuery.data ? (
        <LoadingSkeletonCard lines={4} />
      ) : daySlots.length > 0 ? (
        <View style={styles.list}>
          {daySlots.map((slot) => {
            const isOverlap = overlappingIds.has(slot.id);
            return (
              <Card
                key={slot.id}
                style={!slot.is_active ? styles.inactiveCard : undefined}
              >
                <View style={styles.slotTop}>
                  <View style={styles.slotTimeWrap}>
                    <Text style={styles.slotTime}>
                      {slot.start_time} – {slot.end_time}
                    </Text>
                    {slot.course_code ? (
                      <StatusPill label={slot.course_code} tone="brand" compact />
                    ) : null}
                    {isOverlap ? (
                      <StatusPill label="Overlaps" tone="warning" compact />
                    ) : null}
                  </View>
                  <Switch
                    value={slot.is_active}
                    onValueChange={() => handleToggleSlotActive(slot.id)}
                    trackColor={{
                      false: colors.borderStrong,
                      true: colors.brandPrimary,
                    }}
                    accessibilityLabel={`Toggle ${slot.label}`}
                  />
                </View>

                <Text style={styles.slotLabel}>{slot.label}</Text>
                {slot.campus_zone ? (
                  <Text style={styles.slotZone}>
                    {formatCampusZone(slot.campus_zone)}
                  </Text>
                ) : null}
                {isOverlap ? (
                  <Text style={styles.overlapHint}>
                    Overlapping slots are merged by Core API before meal-window calculation.
                  </Text>
                ) : null}

                <View style={styles.slotActions}>
                  <Pressable
                    onPress={() => openEditModal(slot)}
                    style={styles.iconAction}
                    accessibilityRole="button"
                  >
                    <Ionicons name="create-outline" size={16} color={colors.brandSecondary} />
                    <Text style={styles.actionText}>Edit</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleDeleteSlot(slot.id)}
                    style={styles.iconAction}
                    accessibilityRole="button"
                  >
                    <Ionicons name="trash-outline" size={16} color={colors.danger} />
                    <Text style={[styles.actionText, { color: colors.danger }]}>Remove</Text>
                  </Pressable>
                </View>
              </Card>
            );
          })}
        </View>
      ) : (
        <EmptyState
          icon="calendar-clear-outline"
          title={`No classes on ${WEEKDAY_LABELS[activeWeekday].full}`}
          description="Tap + Class to add lectures or labs for this weekday."
          actionLabel="Add Class Slot"
          onAction={openAddModal}
        />
      )}

      <Card muted style={styles.settingsCard}>
        <SectionHeader
          title="Schedule Rules & Timezone"
          subtitle="Applied server-side on save"
        />
        <View style={styles.presetRow}>
          {TIMEZONE_PRESETS.map((tz) => (
            <Chip
              key={tz}
              label={tz}
              selected={timezone === tz}
              onPress={() => {
                setTimezone(tz);
                setHasUnsavedChanges(true);
              }}
            />
          ))}
        </View>
        <View style={styles.stepperRow}>
          <Text style={styles.stepperLabel}>Safety buffer before class</Text>
          <View style={styles.stepperBtns}>
            <Pressable
              onPress={() => {
                setSafetyBuffer((v) => Math.max(5, v - 5));
                setHasUnsavedChanges(true);
              }}
              style={styles.stepPill}
            >
              <Text style={styles.stepPillText}>-5m</Text>
            </Pressable>
            <Text style={styles.stepValue}>{safetyBuffer} min</Text>
            <Pressable
              onPress={() => {
                setSafetyBuffer((v) => Math.min(60, v + 5));
                setHasUnsavedChanges(true);
              }}
              style={styles.stepPill}
            >
              <Text style={styles.stepPillText}>+5m</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.stepperRow}>
          <Text style={styles.stepperLabel}>Minimum usable meal break</Text>
          <View style={styles.stepperBtns}>
            <Pressable
              onPress={() => {
                setMinWindow((v) => Math.max(10, v - 5));
                setHasUnsavedChanges(true);
              }}
              style={styles.stepPill}
            >
              <Text style={styles.stepPillText}>-5m</Text>
            </Pressable>
            <Text style={styles.stepValue}>{minWindow} min</Text>
            <Pressable
              onPress={() => {
                setMinWindow((v) => Math.min(120, v + 5));
                setHasUnsavedChanges(true);
              }}
              style={styles.stepPill}
            >
              <Text style={styles.stepPillText}>+5m</Text>
            </Pressable>
          </View>
        </View>
      </Card>

      {hasUnsavedChanges ? (
        <Card style={styles.saveBar}>
          <Text style={styles.unsavedLabel}>
            Unsaved edits · will check expected_version v
            {timetableQuery.data?.timetable_version ?? 0}
          </Text>
          <View style={styles.saveActions}>
            <Button
              label="Discard"
              variant="outline"
              onPress={() => void handleReloadLatest()}
              style={styles.saveActionBtn}
            />
            <Button
              label="Save Timetable"
              onPress={() => void handleSaveTimetable()}
              loading={updateMutation.isPending}
              disabled={!isConnected}
              style={styles.saveActionBtn}
            />
          </View>
        </Card>
      ) : null}

      <SectionHeader
        title={`${WEEKDAY_LABELS[activeWeekday].full} Meal-Window Timeline`}
        subtitle={
          hasUnsavedChanges
            ? 'Showing last saved server calculation until you save'
            : `Computed by Core API for ${previewDate}`
        }
      />

      {windowsPreviewQuery.data ? (
        <Card style={styles.timelineCard}>
          {windowsPreviewQuery.data.windows.length > 0 ? (
            windowsPreviewQuery.data.windows.map((w) => (
              <View key={w.id} style={styles.timelineRow}>
                <View style={styles.timelineDot} />
                <View style={styles.timelineContent}>
                  <Text style={styles.timelineTime}>
                    {w.start} – {w.end} · {w.available_minutes} min
                  </Text>
                  <Text style={styles.timelineSub}>
                    {w.next_class_at
                      ? `Before ${w.next_class_label ?? 'next class'} at ${w.next_class_at} (${w.safety_buffer_minutes}m buffer)`
                      : 'Open evening window'}
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <Text style={styles.timelineSub}>
              No meal windows calculated ({windowsPreviewQuery.data.status}).
            </Text>
          )}
        </Card>
      ) : null}

      <Modal visible={slotModalOpen} animationType="slide" presentationStyle="pageSheet">
        <ScreenContainer>
          <View style={styles.modalHeader}>
            <Text style={styles.title}>
              {editingSlotId ? 'Edit Class Slot' : 'Add Class Slot'}
            </Text>
            <Pressable onPress={() => setSlotModalOpen(false)} accessibilityRole="button">
              <Ionicons name="close" size={24} color={colors.inkPrimary} />
            </Pressable>
          </View>

          <Controller
            control={control}
            name="label"
            render={({ field: { value, onChange } }) => (
              <TextField
                label="Class / Lab Name"
                value={value}
                onChangeText={onChange}
                placeholder="e.g. CS201 Algorithms Lecture"
                error={errors.label?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="course_code"
            render={({ field: { value, onChange } }) => (
              <TextField
                label="Course Code (Optional)"
                value={value ?? ''}
                onChangeText={onChange}
                placeholder="e.g. CS201"
                autoCapitalize="characters"
                error={errors.course_code?.message}
              />
            )}
          />

          <View style={styles.timeInputsRow}>
            <View style={styles.timeCol}>
              <Controller
                control={control}
                name="start_time"
                render={({ field: { value, onChange } }) => (
                  <TextField
                    label="Start (HH:MM)"
                    value={value}
                    onChangeText={onChange}
                    placeholder="09:00"
                    error={errors.start_time?.message}
                  />
                )}
              />
            </View>
            <View style={styles.timeCol}>
              <Controller
                control={control}
                name="end_time"
                render={({ field: { value, onChange } }) => (
                  <TextField
                    label="End (HH:MM)"
                    value={value}
                    onChangeText={onChange}
                    placeholder="10:30"
                    error={errors.end_time?.message}
                  />
                )}
              />
            </View>
          </View>

          <Text style={styles.fieldGroupLabel}>Weekday</Text>
          <Controller
            control={control}
            name="weekday"
            render={({ field: { value, onChange } }) => (
              <View style={styles.presetRow}>
                {WEEKDAY_ORDER.map((day) => (
                  <Chip
                    key={day}
                    label={WEEKDAY_LABELS[day].short}
                    selected={value === day}
                    onPress={() => onChange(day)}
                  />
                ))}
              </View>
            )}
          />

          <Text style={styles.fieldGroupLabel}>Campus Zone</Text>
          <Controller
            control={control}
            name="campus_zone"
            render={({ field: { value, onChange } }) => (
              <View style={styles.presetRow}>
                {(Object.keys(CAMPUS_ZONE_METADATA) as CampusZone[]).map((zone) => (
                  <Chip
                    key={zone}
                    label={CAMPUS_ZONE_METADATA[zone].label}
                    selected={value === zone}
                    onPress={() => onChange(value === zone ? null : zone)}
                  />
                ))}
              </View>
            )}
          />

          <Button label="Apply Slot" onPress={() => void onSaveSlotForm()} />
        </ScreenContainer>
      </Modal>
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
  addBtn: { minHeight: 40, paddingHorizontal: spacing.md },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.successSoft,
    borderColor: '#B9E4CF',
  },
  successText: { ...typography.captionMedium, color: colors.success, flex: 1 },
  weekdayRow: { gap: spacing.xs, paddingRight: spacing.md },
  list: { gap: spacing.sm },
  inactiveCard: { opacity: 0.65 },
  slotTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  slotTimeWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    flex: 1,
  },
  slotTime: { ...typography.bodySemibold, color: colors.brandSecondary },
  slotLabel: { ...typography.h3, color: colors.inkPrimary, marginTop: 4 },
  slotZone: { ...typography.caption, color: colors.inkSecondary, marginTop: 2 },
  overlapHint: { ...typography.micro, color: colors.warning, marginTop: 4 },
  slotActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  iconAction: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32 },
  actionText: { ...typography.captionMedium, color: colors.brandSecondary },
  settingsCard: { gap: spacing.sm },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  stepperRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepperLabel: { ...typography.captionMedium, color: colors.inkPrimary, flex: 1 },
  stepperBtns: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  stepPill: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.xs,
    paddingHorizontal: spacing.xs,
    paddingVertical: 5,
  },
  stepPillText: { ...typography.captionMedium, color: colors.inkPrimary },
  stepValue: { ...typography.bodySemibold, color: colors.brandPrimary, minWidth: 56, textAlign: 'center' },
  saveBar: { borderColor: colors.brandPrimary, borderWidth: 1.5, gap: spacing.sm },
  unsavedLabel: { ...typography.captionMedium, color: colors.inkPrimary },
  saveActions: { flexDirection: 'row', gap: spacing.sm },
  saveActionBtn: { flex: 1 },
  timelineCard: { gap: spacing.sm },
  timelineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.success,
    marginTop: 5,
  },
  timelineContent: { flex: 1, gap: 2 },
  timelineTime: { ...typography.bodySemibold, color: colors.inkPrimary },
  timelineSub: { ...typography.caption, color: colors.inkSecondary },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timeInputsRow: { flexDirection: 'row', gap: spacing.sm },
  timeCol: { flex: 1 },
  fieldGroupLabel: { ...typography.captionMedium, color: colors.inkPrimary },
});
