import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  BUDGET_BAND_PAISE_RANGES,
  BudgetBandEnum,
  CAMPUS_ZONE_METADATA,
  CampusZoneEnum,
  IsoDateSchema,
  LocalTimeHHMMSchema,
  OpenTableVisibilityEnum,
  type BudgetBand,
  type CampusZone,
  type OpenTableVisibility,
} from '@bell2bite/contracts';
import { Bell2BiteApiError } from '@bell2bite/api-client';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import {
  buildIsoTimestampWithTimezone,
  CAMPUS_ZONE_COORDS,
  CUISINE_OPTIONS,
  getTodayIsoDateInTimezone,
  haversineDistanceKm,
} from '@bell2bite/domain';
import {
  Button,
  Card,
  Chip,
  ErrorBanner,
  ScreenContainer,
  TextField,
} from '@bell2bite/mobile-ui';
import { CampusAfterClassMap } from '../../src/components/CampusAfterClassMap';
import { useAnalyticsCapture } from '../../src/hooks/useAnalyticsCapture';
import {
  useCollegeSpotsQuery,
  useCreateOpenTableMutation,
  useMeQuery,
  useTimetableQuery,
  useVenuesQuery,
} from '../../src/hooks/useBell2BiteQueries';

const CreateFormSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(100),
    date: IsoDateSchema,
    start_time: LocalTimeHHMMSchema,
    end_time: LocalTimeHHMMSchema,
    area_id: CampusZoneEnum,
    cuisine: z.string().trim().toLowerCase().min(2).max(40),
    budget_band: BudgetBandEnum,
    capacity: z.number().int().min(2).max(12),
    visibility: OpenTableVisibilityEnum,
    house_rules: z.string().trim().max(280).optional(),
    venue_note: z.string().trim().max(280).optional(),
  })
  .refine((v) => v.end_time > v.start_time, {
    message: 'End time must be after start time',
    path: ['end_time'],
  });

type CreateFormValues = z.infer<typeof CreateFormSchema>;

export default function CreateOpenTableScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    area_id?: string;
    cuisine?: string;
    budget_band?: string;
    title?: string;
    date?: string;
  }>();

  const meQuery = useMeQuery();
  const timetableQuery = useTimetableQuery();
  const collegeSpotsQuery = useCollegeSpotsQuery(meQuery.data?.user.primary_college_id);
  const venuesQuery = useVenuesQuery();
  const createMutation = useCreateOpenTableMutation();
  const { captureEvent } = useAnalyticsCapture(meQuery.data);
  const [submitError, setSubmitError] = useState<{
    message: string;
    requestId?: string | null;
  } | null>(null);

  const timezone = timetableQuery.data?.timezone ?? 'Asia/Kolkata';
  const spots = collegeSpotsQuery.data?.items ?? [];

  const nearbyVenues = useMemo(() => {
    const all = (venuesQuery.data?.items ?? [])
      .map((item) => item.venue)
      .filter((v) => v.shop_status !== 'permanently_closed');
    const locs = meQuery.data?.user.selected_locations ?? [];
    const primaryColId = meQuery.data?.user.primary_college_id;
    if (locs.length === 0 && !primaryColId) return all;
    return all.filter((v) => {
      if (primaryColId && v.college_id === primaryColId) return true;
      return locs.some((loc) => {
        if (loc.college_id && v.college_id === loc.college_id) return true;
        if (v.map_lat != null && v.map_lng != null) {
          return haversineDistanceKm(loc.lat, loc.lng, v.map_lat, v.map_lng) <= 8;
        }
        return false;
      });
    });
  }, [venuesQuery.data, meQuery.data]);

  const initialArea = CampusZoneEnum.safeParse(params.area_id).success
    ? (params.area_id as CampusZone)
    : meQuery.data?.user.campus_zone_id ?? 'south_gate';
  const initialBudget = BudgetBandEnum.safeParse(params.budget_band).success
    ? (params.budget_band as BudgetBand)
    : meQuery.data?.preferences.budget_band ?? '100_200';
  const initialDate =
    params.date && IsoDateSchema.safeParse(params.date).success
      ? params.date
      : getTodayIsoDateInTimezone(timezone);

  const [showOnMap, setShowOnMap] = useState(true);
  const [targetAudience, setTargetAudience] = useState<'students_primary' | 'all_campus'>(
    'students_primary'
  );
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [customSpotName, setCustomSpotName] = useState('');
  const [partnerVenueId, setPartnerVenueId] = useState<string | null>(null);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number }>(() => {
    const loc = meQuery.data?.user.selected_locations?.[0];
    if (loc) return { lat: loc.lat, lng: loc.lng };
    return CAMPUS_ZONE_COORDS[initialArea] ?? CAMPUS_ZONE_COORDS.central_canteen;
  });

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateFormValues>({
    resolver: zodResolver(CreateFormSchema),
    defaultValues: {
      title: params.title ? params.title.slice(0, 100) : '',
      date: initialDate,
      start_time: '12:45',
      end_time: '13:30',
      area_id: initialArea,
      cuisine: params.cuisine || 'south_indian',
      budget_band: initialBudget,
      capacity: 4,
      visibility: 'campus_opt_in',
      house_rules: 'Meet on time; split bills cleanly.',
      venue_note: '',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      const startAt = buildIsoTimestampWithTimezone(
        values.date,
        values.start_time,
        timezone
      );
      const endAt = buildIsoTimestampWithTimezone(
        values.date,
        values.end_time,
        timezone
      );

      const created = await createMutation.mutateAsync({
        title: values.title,
        start_at: startAt,
        end_at: endAt,
        area_id: values.area_id,
        cuisine: values.cuisine,
        budget_band: values.budget_band,
        capacity: values.capacity,
        visibility: values.visibility,
        house_rules: values.house_rules?.trim() || null,
        venue_note: values.venue_note?.trim() || null,
        show_on_map: showOnMap,
        map_lat: showOnMap ? pickedCoords.lat : null,
        map_lng: showOnMap ? pickedCoords.lng : null,
        college_id: meQuery.data?.user.primary_college_id ?? null,
        campus_spot_id: selectedSpotId,
        custom_spot_name:
          customSpotName.trim() ||
          spots.find((s) => s.id === selectedSpotId)?.name ||
          null,
        target_audience: targetAudience,
        partner_venue_id: partnerVenueId,
      });

      void captureEvent({
        event_type: 'open_table_created',
        coarse_area: values.area_id,
        cuisine: values.cuisine,
        budget_band: values.budget_band,
      });

      router.replace({
        pathname: '/open-table/[id]',
        params: { id: created.id },
      });
    } catch (err) {
      if (err instanceof Bell2BiteApiError) {
        setSubmitError({ message: err.message, requestId: err.requestId });
      } else {
        setSubmitError({
          message: err instanceof Error ? err.message : 'Failed to create Open Table.',
        });
      }
    }
  });

  return (
    <ScreenContainer>
      {submitError ? (
        <ErrorBanner
          title="Could not create Open Table"
          message={submitError.message}
          requestId={submitError.requestId}
        />
      ) : null}

      <Controller
        control={control}
        name="title"
        render={({ field: { value, onChange } }) => (
          <TextField
            label="Table Title"
            value={value}
            onChangeText={onChange}
            placeholder="e.g. Quick Masala Dosa at South Gate"
            error={errors.title?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="date"
        render={({ field: { value, onChange } }) => (
          <TextField
            label="Date (YYYY-MM-DD)"
            value={value}
            onChangeText={onChange}
            placeholder="2026-12-15"
            helperText={`Timestamps use your timetable timezone (${timezone})`}
            error={errors.date?.message}
          />
        )}
      />

      <View style={styles.row}>
        <View style={styles.col}>
          <Controller
            control={control}
            name="start_time"
            render={({ field: { value, onChange } }) => (
              <TextField
                label="Start (HH:MM)"
                value={value}
                onChangeText={onChange}
                error={errors.start_time?.message}
              />
            )}
          />
        </View>
        <View style={styles.col}>
          <Controller
            control={control}
            name="end_time"
            render={({ field: { value, onChange } }) => (
              <TextField
                label="End (HH:MM)"
                value={value}
                onChangeText={onChange}
                error={errors.end_time?.message}
              />
            )}
          />
        </View>
      </View>

      <Text style={styles.groupLabel}>Who Can Join</Text>
      <View style={styles.chipWrap}>
        <Chip
          label="Students Focused"
          selected={targetAudience === 'students_primary'}
          onPress={() => setTargetAudience('students_primary')}
        />
        <Chip
          label="All Campus (incl. Teachers)"
          selected={targetAudience === 'all_campus'}
          onPress={() => setTargetAudience('all_campus')}
        />
      </View>

      {spots.length > 0 ? (
        <>
          <Text style={styles.groupLabel}>Official Campus Spot</Text>
          <View style={styles.chipWrap}>
            {spots.map((sp) => (
              <Chip
                key={sp.id}
                label={sp.name}
                selected={selectedSpotId === sp.id}
                onPress={() => {
                  const nextId = selectedSpotId === sp.id ? null : sp.id;
                  setSelectedSpotId(nextId);
                  if (nextId) {
                    setPickedCoords({ lat: sp.map_lat, lng: sp.map_lng });
                  }
                }}
              />
            ))}
          </View>
        </>
      ) : null}

      <TextField
        label="Exact Spot Name (Optional)"
        value={customSpotName}
        onChangeText={setCustomSpotName}
        placeholder="e.g. Student Center (StuC), Clock Tower"
      />

      {nearbyVenues.length > 0 ? (
        <>
          <Text style={styles.groupLabel}>Reserve at Campus Shop / Booth (Optional)</Text>
          <View style={styles.chipWrap}>
            <Chip
              label="Self-Hosted Spot"
              selected={partnerVenueId === null}
              onPress={() => setPartnerVenueId(null)}
            />
            {nearbyVenues.map((v) => (
              <Chip
                key={v.id}
                label={v.name}
                selected={partnerVenueId === v.id}
                onPress={() => {
                  setPartnerVenueId(v.id);
                  if (v.map_lat != null && v.map_lng != null) {
                    setPickedCoords({ lat: v.map_lat, lng: v.map_lng });
                  }
                }}
              />
            ))}
          </View>
        </>
      ) : null}

      <Text style={styles.groupLabel}>Campus Zone</Text>
      <Controller
        control={control}
        name="area_id"
        render={({ field: { value, onChange } }) => (
          <View style={styles.chipWrap}>
            {(Object.keys(CAMPUS_ZONE_METADATA) as CampusZone[]).map((z) => (
              <Chip
                key={z}
                label={CAMPUS_ZONE_METADATA[z].label}
                selected={value === z}
                onPress={() => {
                  onChange(z);
                  if (CAMPUS_ZONE_COORDS[z]) {
                    setPickedCoords(CAMPUS_ZONE_COORDS[z]);
                  }
                }}
              />
            ))}
          </View>
        )}
      />

      <Card muted style={{ gap: 8 }}>
        <View style={styles.stepperRow}>
          <Text style={styles.groupLabel}>Appear on Campus Map</Text>
          <Switch
            value={showOnMap}
            onValueChange={setShowOnMap}
            trackColor={{ false: colors.borderStrong, true: '#FF5A1F' }}
          />
        </View>
        {showOnMap ? (
          <CampusAfterClassMap
            tables={[]}
            venues={nearbyVenues}
            spots={spots}
            selectedTableId={null}
            onSelectTable={() => {}}
            pickerMode
            pickedCoords={pickedCoords}
            onPickCoords={(c) => setPickedCoords(c)}
          />
        ) : null}
      </Card>

      <Text style={styles.groupLabel}>Cuisine</Text>
      <Controller
        control={control}
        name="cuisine"
        render={({ field: { value, onChange } }) => (
          <View style={styles.chipWrap}>
            {CUISINE_OPTIONS.map((c) => (
              <Chip
                key={c.slug}
                label={c.label}
                selected={value === c.slug}
                onPress={() => onChange(c.slug)}
              />
            ))}
          </View>
        )}
      />

      <Text style={styles.groupLabel}>Budget Band</Text>
      <Controller
        control={control}
        name="budget_band"
        render={({ field: { value, onChange } }) => (
          <View style={styles.chipWrap}>
            {(Object.keys(BUDGET_BAND_PAISE_RANGES) as BudgetBand[]).map((b) => (
              <Chip
                key={b}
                label={BUDGET_BAND_PAISE_RANGES[b].label}
                selected={value === b}
                onPress={() => onChange(b)}
              />
            ))}
          </View>
        )}
      />

      <Card muted style={styles.stepperCard}>
        <Controller
          control={control}
          name="capacity"
          render={({ field: { value, onChange } }) => (
            <View style={styles.stepperRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.groupLabel}>Total Seats (including you)</Text>
                <Text style={styles.helper}>Allowed range: 2 to 12 seats</Text>
              </View>
              <View style={styles.stepperBtns}>
                <Pressable
                  onPress={() => onChange(Math.max(2, value - 1))}
                  style={styles.stepBtn}
                >
                  <Text style={styles.stepBtnText}>-</Text>
                </Pressable>
                <Text style={styles.stepVal}>{value}</Text>
                <Pressable
                  onPress={() => onChange(Math.min(12, value + 1))}
                  style={styles.stepBtn}
                >
                  <Text style={styles.stepBtnText}>+</Text>
                </Pressable>
              </View>
            </View>
          )}
        />
      </Card>

      <Text style={styles.groupLabel}>Visibility</Text>
      <Controller
        control={control}
        name="visibility"
        render={({ field: { value, onChange } }) => (
          <View style={styles.chipWrap}>
            {(
              [
                { key: 'campus_opt_in', label: 'Campus Opt-in' },
                { key: 'invite_only', label: 'Invite Only' },
              ] as Array<{ key: OpenTableVisibility; label: string }>
            ).map((opt) => (
              <Chip
                key={opt.key}
                label={opt.label}
                selected={value === opt.key}
                onPress={() => onChange(opt.key)}
              />
            ))}
          </View>
        )}
      />

      <Controller
        control={control}
        name="house_rules"
        render={({ field: { value, onChange } }) => (
          <TextField
            label="House Rules (Public to feed)"
            value={value ?? ''}
            onChangeText={onChange}
            multiline
            error={errors.house_rules?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="venue_note"
        render={({ field: { value, onChange } }) => (
          <TextField
            label="Private Meetup Spot (Gated)"
            value={value ?? ''}
            onChangeText={onChange}
            placeholder="e.g. Udupi Corner counter #2 under green awning"
            helperText="Hidden from public feed; revealed ONLY to guests you accept."
            multiline
            error={errors.venue_note?.message}
          />
        )}
      />

      <Button
        label="Publish Open Table"
        onPress={() => void onSubmit()}
        loading={createMutation.isPending}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  col: { flex: 1 },
  groupLabel: { ...typography.captionMedium, color: colors.inkPrimary },
  helper: { ...typography.caption, color: colors.inkMuted },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  stepperCard: { paddingVertical: spacing.sm },
  stepperRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepperBtns: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { ...typography.h3, color: colors.inkPrimary },
  stepVal: { ...typography.h3, color: colors.brandPrimary, minWidth: 28, textAlign: 'center' },
});
