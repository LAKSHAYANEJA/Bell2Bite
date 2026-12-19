import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import type {
  CampusSpot,
  PlaceSearchCandidate,
  SelectedLocation,
} from '@bell2bite/contracts';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import { apiClient } from '../lib/api';

interface CampusPlacePickerProps {
  selectedLocations: SelectedLocation[];
  onChangeLocations: (next: SelectedLocation[]) => void;
  onSpotsLoaded?: (
    spots: CampusSpot[],
    collegeId: string,
    collegeName: string
  ) => void;
  singleMode?: boolean;
}

export function CampusPlacePicker({
  selectedLocations,
  onChangeLocations,
  onSpotsLoaded,
  singleMode = false,
}: CampusPlacePickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceSearchCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleQueryChange = (text: string) => {
    setQuery(text);
    setStatusMsg(null);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (text.trim().length < 2) {
      setResults([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const anchor = selectedLocations[0];
        const res = await apiClient.places.search(
          text.trim(),
          anchor ? { lat: anchor.lat, lng: anchor.lng } : undefined
        );
        setResults(res.items);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 260);
  };

  const handleSelectCandidate = async (item: PlaceSearchCandidate) => {
    setResults([]);
    setQuery('');
    setStatusMsg(null);
    try {
      const college = await apiClient.colleges.resolve({
        name: item.name,
        place_label: item.place_label,
        osm_place_id: item.osm_place_id ?? null,
        city_or_village: item.city_or_village ?? null,
        district: item.district ?? null,
        state: item.state ?? null,
        pincode: item.pincode ?? null,
        country: item.country || 'India',
        lat: item.lat,
        lng: item.lng,
        claim_as_admin: false,
      });
      const nextLoc: SelectedLocation = {
        id: `loc_${college.id}`,
        label: college.name,
        college_id: college.id,
        college_name: college.name,
        lat: college.lat,
        lng: college.lng,
      };
      const nextList = singleMode
        ? [nextLoc]
        : [
            nextLoc,
            ...selectedLocations.filter(
              (l) => l.college_id !== college.id && l.id !== nextLoc.id
            ),
          ].slice(0, 8);
      onChangeLocations(nextList);
      onSpotsLoaded?.(college.spots ?? [], college.id, college.name);
      setStatusMsg(`Location synced: ${college.name}`);
    } catch {
      const fallbackLoc: SelectedLocation = {
        id: `loc_${item.lat.toFixed(4)}_${item.lng.toFixed(4)}`,
        label: item.name,
        college_id: item.college_id ?? null,
        college_name: item.name,
        lat: item.lat,
        lng: item.lng,
      };
      const nextList = singleMode
        ? [fallbackLoc]
        : [fallbackLoc, ...selectedLocations].slice(0, 8);
      onChangeLocations(nextList);
      setStatusMsg(`Pinned ${item.name}`);
    }
  };

  const handleFirstTapGps = async () => {
    setStatusMsg(null);
    setLocatingGps(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setStatusMsg('Allow location permission to auto-detect on first tap.');
        return;
      }
      const pos =
        (await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }).catch(() => null)) ??
        (await Location.getLastKnownPositionAsync({ maxAge: 180_000 }).catch(() => null));
      if (!pos) {
        setStatusMsg('Could not get GPS signal. Search your village or college above.');
        return;
      }
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      const rev = await apiClient.places.reverse(lat, lng);
      if (rev.item) {
        await handleSelectCandidate(rev.item);
      } else {
        setStatusMsg(`Detected GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      }
    } catch {
      setStatusMsg('Unable to fetch GPS location. Search any town or college above.');
    } finally {
      setLocatingGps(false);
    }
  };

  const handleRemove = (id: string) => {
    onChangeLocations(selectedLocations.filter((l) => l.id !== id));
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.inputRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color="#FF5A1F" />
          <TextInput
            value={query}
            onChangeText={handleQueryChange}
            placeholder="Search any college, village, town..."
            placeholderTextColor="#94A3B8"
            style={styles.input}
          />
          {searching ? <ActivityIndicator size="small" color="#FF5A1F" /> : null}
        </View>
        <Pressable
          onPress={() => void handleFirstTapGps()}
          disabled={locatingGps}
          style={[styles.gpsBtn, locatingGps && { opacity: 0.65 }]}
        >
          <Ionicons name="navigate" size={15} color="#B6F542" />
          <Text style={styles.gpsText}>{locatingGps ? 'Detecting' : '1-Tap GPS'}</Text>
        </Pressable>
      </View>

      {statusMsg ? <Text style={styles.statusText}>{statusMsg}</Text> : null}

      {results.length > 0 ? (
        <View style={styles.dropdown}>
          {results.map((item) => (
            <Pressable
              key={`${item.osm_place_id ?? item.college_id ?? item.name}_${item.lat}`}
              onPress={() => void handleSelectCandidate(item)}
              style={styles.resultRow}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.resultTitle} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.resultSub} numberOfLines={1}>
                  {item.place_label}
                </Text>
              </View>
              <View style={styles.sourcePill}>
                <Text style={styles.sourceText}>
                  {item.source === 'bell2bite_college'
                    ? `${item.venues_count ?? 0} shops`
                    : '+ Add'}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}

      {selectedLocations.length > 0 ? (
        <View style={styles.chipsWrap}>
          {selectedLocations.map((loc, idx) => (
            <View
              key={loc.id}
              style={[styles.locChip, idx === 0 && styles.locChipPrimary]}
            >
              <Ionicons
                name="location"
                size={12}
                color={idx === 0 ? '#B6F542' : '#FF5A1F'}
              />
              <Text
                style={[styles.locChipText, idx === 0 && { color: '#B6F542' }]}
                numberOfLines={1}
              >
                {loc.label}
              </Text>
              {selectedLocations.length > 1 || !singleMode ? (
                <Pressable onPress={() => handleRemove(loc.id)} hitSlop={8}>
                  <Ionicons
                    name="close"
                    size={13}
                    color={idx === 0 ? '#FFFFFF' : '#FF5A1F'}
                  />
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    height: 44,
  },
  input: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#160B3B',
  },
  gpsBtn: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    backgroundColor: '#160B3B',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  gpsText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#B6F542',
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#047857',
  },
  dropdown: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 8,
  },
  resultTitle: {
    ...typography.captionMedium,
    fontWeight: '800',
    color: '#160B3B',
  },
  resultSub: {
    fontSize: 11,
    color: '#64748B',
  },
  sourcePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: '#F1F5F9',
  },
  sourceText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#160B3B',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  locChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
  },
  locChipPrimary: {
    backgroundColor: '#160B3B',
    borderColor: '#160B3B',
  },
  locChipText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FF5A1F',
    maxWidth: 180,
  },
});
