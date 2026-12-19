import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import {
  BUDGET_BAND_PAISE_RANGES,
  CAMPUS_ZONE_METADATA,
  type BudgetBand,
  type CampusZone,
} from '@bell2bite/contracts';
import { CUISINE_OPTIONS, DIETARY_OPTIONS } from '@bell2bite/domain';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import { Button, Chip, ErrorBanner, ScreenContainer, TextField } from '@bell2bite/mobile-ui';
import { useAuthActions } from '../../src/hooks/useAuthSession';

export default function OnboardingScreen() {
  const { completeOnboarding } = useAuthActions();

  const [campusName, setCampusName] = useState('Main University Campus');
  const [zone, setZone] = useState<CampusZone>('central_canteen');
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
    if (campusName.trim().length < 2) {
      setErrorMsg('Please enter your college or campus name.');
      return;
    }
    setLoading(true);
    try {
      await completeOnboarding({
        campus_name: campusName.trim(),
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
    <ScreenContainer scrollable style={styles.screenBg}>
      <View style={styles.header}>
        <Text style={styles.badge}>EMAIL VERIFIED · FINAL STEP</Text>
        <Text style={styles.title}>Customize Your Break Picks</Text>
        <Text style={styles.sub}>
          Tell us where you hang out between classes and what food fits your day.
        </Text>
      </View>

      <View style={styles.card}>
        {errorMsg ? <ErrorBanner title="Setup Issue" message={errorMsg} /> : null}

        <TextField
          label="College / Campus Name *"
          value={campusName}
          onChangeText={setCampusName}
          placeholder="e.g., North Campus Engineering"
        />

        <Text style={styles.label}>Usual Campus Spot *</Text>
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

        <TextField
          label="Department / Batch (Optional)"
          value={dept}
          onChangeText={setDept}
          placeholder="e.g., B.Tech CSE 3rd Year"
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
