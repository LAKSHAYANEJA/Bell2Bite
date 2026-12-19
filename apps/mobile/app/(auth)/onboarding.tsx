import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import {
  BUDGET_BAND_PAISE_RANGES,
  CAMPUS_ZONE_METADATA,
  type BudgetBand,
  type CampusPersona,
  type CampusSpot,
  type CampusZone,
  type SelectedLocation,
} from '@bell2bite/contracts';
import { CUISINE_OPTIONS, DIETARY_OPTIONS } from '@bell2bite/domain';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import { Button, Chip, ErrorBanner, ScreenContainer, TextField } from '@bell2bite/mobile-ui';
import { CampusPlacePicker } from '../../src/components/CampusPlacePicker';
import { useAuthActions } from '../../src/hooks/useAuthSession';

const PERSONA_OPTIONS: Array<{ value: CampusPersona; label: string }> = [
  { value: 'student', label: 'Student' },
  { value: 'teacher', label: 'Teacher / Faculty' },
  { value: 'staff', label: 'College Staff' },
];

export default function OnboardingScreen() {
  const { completeOnboarding } = useAuthActions();

  const [campusPersona, setCampusPersona] = useState<CampusPersona>('student');
  const [selectedLocations, setSelectedLocations] = useState<SelectedLocation[]>([]);
  const [primaryCollegeId, setPrimaryCollegeId] = useState<string | null>(null);
  const [campusName, setCampusName] = useState('');
  const [spots, setSpots] = useState<CampusSpot[]>([]);
  const [zone, setZone] = useState<CampusZone>('central_canteen');
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [dept, setDept] = useState('');
  const [phone, setPhone] = useState('');
  const [budgetBand, setBudgetBand] = useState<BudgetBand>('100_200');
  const [cuisines, setCuisines] = useState<string[]>(['south_indian', 'bowls']);
  const [dietary, setDietary] = useState<string[]>(['veg']);
  const [bufferMins, setBufferMins] = useState(15);
  const [mapOptIn, setMapOptIn] = useState(true);
  const [aiOptIn, setAiOptIn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const toggleItem = (list: string[], val: string, setter: (n: string[]) => void) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const handleFinish = async () => {
    setErrorMsg(null);
    const resolvedCampusName =
      campusName.trim() ||
      selectedLocations[0]?.college_name ||
      selectedLocations[0]?.label ||
      '';
    if (resolvedCampusName.length < 2) {
      setErrorMsg('Search and select your college, town, or village location first (or tap 1-Tap GPS).');
      return;
    }
    setLoading(true);
    try {
      const updatedLocations = selectedLocations.map((loc, idx) =>
        idx === 0 && selectedSpotId ? { ...loc, spot_id: selectedSpotId } : loc
      );
      await completeOnboarding({
        campus_name: resolvedCampusName,
        campus_persona: campusPersona,
        primary_college_id: primaryCollegeId ?? updatedLocations[0]?.college_id ?? null,
        selected_locations: updatedLocations,
        campus_zone_id: zone,
        department_or_batch: dept.trim() || null,
        phone: phone.trim() || null,
        budget_band: budgetBand,
        dietary_preferences: dietary,
        cuisine_preferences: cuisines,
        default_safety_buffer_minutes: bufferMins,
        default_min_window_minutes: 15,
        social_visibility_opt_in: mapOptIn,
        analytics_consent: true,
        ai_assist_consent: aiOptIn,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save details.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer scroll style={styles.screenBg}>
      <View style={styles.header}>
        <Text style={styles.badge}>EMAIL VERIFIED · FINAL STEP</Text>
        <Text style={styles.title}>Customize Your Break Picks</Text>
        <Text style={styles.sub}>
          Pin your college or village location in one tap and personalize food timing.
        </Text>
      </View>

      <View style={styles.card}>
        {errorMsg ? <ErrorBanner title="Setup Issue" message={errorMsg} /> : null}

        <Text style={styles.label}>I am using Bell2Bite as</Text>
        <View style={styles.chips}>
          {PERSONA_OPTIONS.map((p) => (
            <Chip
              key={p.value}
              label={p.label}
              selected={campusPersona === p.value}
              onPress={() => setCampusPersona(p.value)}
            />
          ))}
        </View>

        <Text style={styles.label}>College / Campus / Local Village Location(s) *</Text>
        <CampusPlacePicker
          selectedLocations={selectedLocations}
          onChangeLocations={(next) => {
            setSelectedLocations(next);
            if (next[0]) {
              setCampusName(next[0].college_name ?? next[0].label);
              setPrimaryCollegeId(next[0].college_id ?? null);
            }
          }}
          onSpotsLoaded={(loadedSpots, colId, colName) => {
            setSpots(loadedSpots);
            setPrimaryCollegeId(colId);
            setCampusName(colName);
            if (loadedSpots[0]) setSelectedSpotId(loadedSpots[0].id);
          }}
        />

        {spots.length > 0 ? (
          <>
            <Text style={styles.label}>Official Campus Spot ({campusName})</Text>
            <View style={styles.chips}>
              {spots.map((spot) => (
                <Chip
                  key={spot.id}
                  label={spot.name}
                  selected={selectedSpotId === spot.id}
                  onPress={() => setSelectedSpotId(spot.id)}
                />
              ))}
            </View>
          </>
        ) : (
          <>
            <Text style={styles.label}>Usual Campus Spot</Text>
            <View style={styles.chips}>
              {(Object.keys(CAMPUS_ZONE_METADATA) as CampusZone[]).map((z) => (
                <Chip
                  key={z}
                  label={CAMPUS_ZONE_METADATA[z].label}
                  selected={zone === z}
                  onPress={() => setZone(z)}
                />
              ))}
            </View>
          </>
        )}

        <TextField
          label={campusPersona === 'student' ? 'Department / Batch (Optional)' : 'Department / Cabin (Optional)'}
          value={dept}
          onChangeText={setDept}
          placeholder={campusPersona === 'student' ? 'e.g., B.Tech CSE 3rd Year' : 'e.g., Physics Block'}
        />

        <TextField
          label="Phone Number (Optional)"
          value={phone}
          onChangeText={setPhone}
          placeholder="+91 98XXXXXX10"
          keyboardType="phone-pad"
        />

        <Text style={styles.label}>Break Spend Comfort</Text>
        <View style={styles.chips}>
          {(Object.keys(BUDGET_BAND_PAISE_RANGES) as BudgetBand[]).map((b) => (
            <Chip
              key={b}
              label={BUDGET_BAND_PAISE_RANGES[b].label}
              selected={budgetBand === b}
              onPress={() => setBudgetBand(b)}
            />
          ))}
        </View>

        <Text style={styles.label}>Dietary Choices</Text>
        <View style={styles.chips}>
          {DIETARY_OPTIONS.map((d) => (
            <Chip
              key={d.slug}
              label={d.label}
              selected={dietary.includes(d.slug)}
              onPress={() => toggleItem(dietary, d.slug, setDietary)}
            />
          ))}
        </View>

        <Text style={styles.label}>Favorite Cravings</Text>
        <View style={styles.chips}>
          {CUISINE_OPTIONS.map((c) => (
            <Chip
              key={c.slug}
              label={c.label}
              selected={cuisines.includes(c.slug)}
              onPress={() => toggleItem(cuisines, c.slug, setCuisines)}
            />
          ))}
        </View>

        <Text style={styles.label}>Walk Cushion Before Next Class</Text>
        <View style={styles.chips}>
          {[10, 15, 20, 25].map((m) => (
            <Chip
              key={m}
              label={`${m} min`}
              selected={bufferMins === m}
              onPress={() => setBufferMins(m)}
            />
          ))}
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.switchText}>Show my hosted tables on AfterClass Map</Text>
          <Switch value={mapOptIn} onValueChange={setMapOptIn} trackColor={{ true: '#FF5A1F' }} />
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.switchText}>Enable Smart Natural Search</Text>
          <Switch value={aiOptIn} onValueChange={setAiOptIn} trackColor={{ true: '#FF5A1F' }} />
        </View>

        <Button
          label={loading ? 'Saving Setup...' : 'Finish & Start Exploring'}
          loading={loading}
          onPress={() => void handleFinish()}
          style={{ backgroundColor: '#FF5A1F', marginTop: spacing.xs }}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screenBg: { backgroundColor: '#160B3B' },
  header: { gap: 4, marginBottom: spacing.md },
  badge: { fontSize: 10.5, fontWeight: '900', color: '#B6F542', letterSpacing: 1.2 },
  title: { ...typography.h1, color: '#FFFFFF' },
  sub: { ...typography.caption, color: '#CBD5E1' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  label: { ...typography.label, color: '#160B3B', marginTop: spacing.xxs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  switchText: { ...typography.captionMedium, color: colors.inkPrimary, flex: 1 },
});
