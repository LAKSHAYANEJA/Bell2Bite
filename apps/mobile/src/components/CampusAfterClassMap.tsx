import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import type {
  CampusSpot,
  OpenTablePublicSummary,
  VendorVenue,
} from '@bell2bite/contracts';
import { CAMPUS_ZONE_COORDS } from '@bell2bite/domain';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';

const ZOOM = 16;
const TILE_SIZE = 256;

function latLngToWorldPx(lat: number, lng: number, zoom = ZOOM) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * scale;
  const y =
    (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldPxToLatLng(px: number, py: number, zoom = ZOOM) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (px / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * py) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

interface CampusAfterClassMapProps {
  tables: OpenTablePublicSummary[];
  venues?: VendorVenue[];
  spots?: CampusSpot[];
  selectedTableId: string | null;
  onSelectTable: (table: OpenTablePublicSummary) => void;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number };
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
}

export function CampusAfterClassMap({
  tables,
  venues = [],
  spots = [],
  selectedTableId,
  onSelectTable,
  pickerMode = false,
  pickedCoords,
  onPickCoords,
}: CampusAfterClassMapProps) {
  const defaultCenter = useMemo(() => {
    if (pickedCoords) return pickedCoords;
    const firstTbl = tables.find((t) => !t.is_demo && t.map_lat && t.map_lng);
    if (firstTbl?.map_lat && firstTbl?.map_lng) {
      return { lat: firstTbl.map_lat, lng: firstTbl.map_lng };
    }
    const firstVenue = venues.find((v) => v.map_lat && v.map_lng);
    if (firstVenue?.map_lat && firstVenue?.map_lng) {
      return { lat: firstVenue.map_lat, lng: firstVenue.map_lng };
    }
    if (spots[0]) {
      return { lat: spots[0].map_lat, lng: spots[0].map_lng };
    }
    return CAMPUS_ZONE_COORDS.central_canteen;
  }, [pickedCoords, tables, venues, spots]);

  const [focusCoords, setFocusCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const center = focusCoords ?? defaultCenter;
  const centerPx = useMemo(() => latLngToWorldPx(center.lat, center.lng), [center.lat, center.lng]);

  const [viewportWidth, setViewportWidth] = useState(340);
  const mapHeight = pickerMode ? 230 : 320;

  const panX = useSharedValue(0);
  const panY = useSharedValue(0);
  const savedPanX = useSharedValue(0);
  const savedPanY = useSharedValue(0);
  const pulse = useSharedValue(1);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(withTiming(1.16, { duration: 900 }), withTiming(1, { duration: 900 })),
      -1,
      true
    );
  }, [pulse]);

  const panGesture = Gesture.Pan()
    .onUpdate((e) => {
      panX.value = Math.max(-180, Math.min(180, savedPanX.value + e.translationX));
      panY.value = Math.max(-160, Math.min(160, savedPanY.value + e.translationY));
    })
    .onEnd(() => {
      savedPanX.value = panX.value;
      savedPanY.value = panY.value;
    });

  const canvasAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: panX.value }, { translateY: panY.value }],
  }));

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const centerTileX = Math.floor(centerPx.x / TILE_SIZE);
  const centerTileY = Math.floor(centerPx.y / TILE_SIZE);

  const tiles = useMemo(() => {
    const list: Array<{ tx: number; ty: number; left: number; top: number }> = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const tx = centerTileX + dx;
        const ty = centerTileY + dy;
        list.push({
          tx,
          ty,
          left: tx * TILE_SIZE - centerPx.x + viewportWidth / 2,
          top: ty * TILE_SIZE - centerPx.y + mapHeight / 2,
        });
      }
    }
    return list;
  }, [centerTileX, centerTileY, centerPx.x, centerPx.y, viewportWidth, mapHeight]);

  // Only show real users who are actively hosting and opted in to map
  const liveHostTables = useMemo(
    () =>
      tables.filter(
        (t) => !t.is_demo && t.show_on_map !== false && (t.status === 'open' || t.status === 'full')
      ),
    [tables]
  );

  const liveVenues = useMemo(
    () =>
      venues.filter(
        (v) => v.map_lat != null && v.map_lng != null && v.shop_status !== 'permanently_closed'
      ),
    [venues]
  );

  const handleMapTap = (locX: number, locY: number) => {
    if (!pickerMode || !onPickCoords) return;
    const worldX = centerPx.x + (locX - viewportWidth / 2 - savedPanX.value);
    const worldY = centerPx.y + (locY - mapHeight / 2 - savedPanY.value);
    onPickCoords(worldPxToLatLng(worldX, worldY));
  };

  const handleInstantGps = async () => {
    setGpsError(null);
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsError('Allow location access to pin on first tap.');
        return;
      }
      const pos =
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(
          () => null
        )) ?? (await Location.getLastKnownPositionAsync({ maxAge: 180_000 }).catch(() => null));
      if (!pos) {
        setGpsError('GPS unavailable — tap map to drop pin manually.');
        return;
      }
      const next = {
        lat: Number(pos.coords.latitude.toFixed(6)),
        lng: Number(pos.coords.longitude.toFixed(6)),
      };
      panX.value = withSpring(0);
      panY.value = withSpring(0);
      savedPanX.value = 0;
      savedPanY.value = 0;
      setFocusCoords(next);
      onPickCoords?.(next);
    } catch {
      setGpsError('Could not read GPS — tap anywhere on the map.');
    } finally {
      setLocating(false);
    }
  };

  return (
    <View
      style={[styles.wrapper, { height: mapHeight }]}
      onLayout={(e) => setViewportWidth(e.nativeEvent.layout.width)}
    >
      <GestureDetector gesture={panGesture}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={(e) => handleMapTap(e.nativeEvent.locationX, e.nativeEvent.locationY)}
        >
          <Animated.View style={[StyleSheet.absoluteFill, canvasAnimatedStyle]}>
            {/* Modern high-DPI CartoDB Voyager vector-style Retina tiles */}
            {tiles.map((t) => (
              <Image
                key={`${t.tx}_${t.ty}`}
                source={{
                  uri: `https://basemaps.cartocdn.com/rastertiles/voyager/${ZOOM}/${t.tx}/${t.ty}@2x.png`,
                }}
                style={{
                  position: 'absolute',
                  left: t.left,
                  top: t.top,
                  width: TILE_SIZE,
                  height: TILE_SIZE,
                }}
              />
            ))}

            {/* University Admin Campus Spots (Teal pins) */}
            {!pickerMode &&
              spots.map((spot) => {
                const pos = latLngToWorldPx(spot.map_lat, spot.map_lng);
                const left = pos.x - centerPx.x + viewportWidth / 2 - 36;
                const top = pos.y - centerPx.y + mapHeight / 2 - 12;
                return (
                  <View key={spot.id} style={[styles.markerWrap, { left, top }]} pointerEvents="none">
                    <View style={styles.spotPill}>
                      <Text style={styles.spotText} numberOfLines={1}>
                        {spot.name}
                      </Text>
                    </View>
                  </View>
                );
              })}

            {/* Live Partner Shops / Canteens / Booths (Coral pins) */}
            {!pickerMode &&
              liveVenues.map((venue) => {
                const pos = latLngToWorldPx(venue.map_lat!, venue.map_lng!);
                const left = pos.x - centerPx.x + viewportWidth / 2 - 44;
                const top = pos.y - centerPx.y + mapHeight / 2 - 14;
                return (
                  <View key={venue.id} style={[styles.markerWrap, { left, top }]} pointerEvents="none">
                    <View
                      style={[
                        styles.shopPill,
                        venue.shop_status === 'temporarily_closed' && { backgroundColor: '#D97706' },
                      ]}
                    >
                      <Ionicons name="storefront" size={11} color="#FFFFFF" />
                      <Text style={styles.shopText} numberOfLines={1}>
                        {venue.name}
                      </Text>
                    </View>
                  </View>
                );
              })}

            {/* Picker pin or Live Host Tables */}
            {pickerMode && pickedCoords ? (
              (() => {
                const pos = latLngToWorldPx(pickedCoords.lat, pickedCoords.lng);
                const left = pos.x - centerPx.x + viewportWidth / 2 - 18;
                const top = pos.y - centerPx.y + mapHeight / 2 - 18;
                return (
                  <Animated.View style={[styles.pickerPin, { left, top }, pulseStyle]}>
                    <Ionicons name="location" size={20} color="#FFFFFF" />
                  </Animated.View>
                );
              })()
            ) : (
              liveHostTables.map((tbl) => {
                const zoneCoords =
                  CAMPUS_ZONE_COORDS[tbl.area_id] ?? CAMPUS_ZONE_COORDS.central_canteen;
                const lat = tbl.map_lat ?? zoneCoords.lat;
                const lng = tbl.map_lng ?? zoneCoords.lng;
                const pos = latLngToWorldPx(lat, lng);
                const left = pos.x - centerPx.x + viewportWidth / 2 - 44;
                const top = pos.y - centerPx.y + mapHeight / 2 - 16;
                const selected = tbl.id === selectedTableId;
                const bg = tbl.viewer_is_host ? '#B6F542' : selected ? '#FF5A1F' : '#160B3B';
                const fg = tbl.viewer_is_host ? '#160B3B' : '#FFFFFF';

                return (
                  <Animated.View
                    key={tbl.id}
                    entering={FadeInUp.springify()}
                    style={[styles.markerWrap, { left, top }]}
                  >
                    <Pressable
                      onPress={() => onSelectTable(tbl)}
                      style={[
                        styles.markerPill,
                        { backgroundColor: bg, transform: [{ scale: selected ? 1.08 : 1 }] },
                      ]}
                    >
                      <Text style={[styles.markerText, { color: fg }]} numberOfLines={1}>
                        {tbl.host_display_name.split(' ')[0]} · {tbl.remaining_seats} left
                      </Text>
                    </Pressable>
                  </Animated.View>
                );
              })
            )}
          </Animated.View>
        </Pressable>
      </GestureDetector>

      <View style={styles.overlayBadge} pointerEvents="none">
        <Ionicons name="map" size={13} color="#B6F542" />
        <Text style={styles.overlayText}>
          {gpsError
            ? gpsError
            : pickerMode
            ? 'Tap map or 1-Tap GPS to drop pin'
            : `${liveHostTables.length} host${liveHostTables.length === 1 ? '' : 's'} · ${liveVenues.length} shop${liveVenues.length === 1 ? '' : 's'}`}
        </Text>
      </View>

      <View style={styles.controlsCol}>
        <Pressable
          onPress={() => void handleInstantGps()}
          disabled={locating}
          style={styles.gpsBtn}
        >
          <Ionicons name="navigate" size={14} color="#B6F542" />
          <Text style={styles.gpsBtnText}>{locating ? 'GPS...' : '1-Tap GPS'}</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            panX.value = withSpring(0);
            panY.value = withSpring(0);
            savedPanX.value = 0;
            savedPanY.value = 0;
            setFocusCoords(null);
          }}
          style={styles.recenterBtn}
        >
          <Ionicons name="locate" size={16} color="#160B3B" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: radii.xl,
    overflow: 'hidden',
    backgroundColor: '#EDF2F7',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    position: 'relative',
  },
  overlayBadge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    right: 90,
    backgroundColor: 'rgba(22, 11, 59, 0.88)',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  overlayText: {
    ...typography.micro,
    color: '#FFFFFF',
    flexShrink: 1,
  },
  controlsCol: {
    position: 'absolute',
    bottom: spacing.sm,
    right: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  gpsBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: '#160B3B',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4,
  },
  gpsBtnText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#B6F542',
  },
  recenterBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 3,
  },
  markerWrap: {
    position: 'absolute',
  },
  spotPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: '#0D9488',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  spotText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#FFFFFF',
    maxWidth: 90,
  },
  shopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: '#FF5A1F',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    elevation: 3,
  },
  shopText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FFFFFF',
    maxWidth: 105,
  },
  markerPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    minWidth: 84,
    alignItems: 'center',
    shadowColor: '#160B3B',
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  markerText: {
    fontSize: 11,
    fontWeight: '800',
  },
  pickerPin: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FF5A1F',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
});
