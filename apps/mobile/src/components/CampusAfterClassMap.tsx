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
import { Ionicons } from '@expo/vector-icons';
import type { OpenTablePublicSummary } from '@bell2bite/contracts';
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
    lat: Number(lat.toFixed(5)),
    lng: Number(lng.toFixed(5)),
  };
}

interface CampusAfterClassMapProps {
  tables: OpenTablePublicSummary[];
  selectedTableId: string | null;
  onSelectTable: (table: OpenTablePublicSummary) => void;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number };
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
}

export function CampusAfterClassMap({
  tables,
  selectedTableId,
  onSelectTable,
  pickerMode = false,
  pickedCoords,
  onPickCoords,
}: CampusAfterClassMapProps) {
  const center = pickedCoords ?? CAMPUS_ZONE_COORDS.central_canteen;
  const centerPx = useMemo(() => latLngToWorldPx(center.lat, center.lng), [center.lat, center.lng]);

  const [viewportWidth, setViewportWidth] = useState(340);
  const mapHeight = pickerMode ? 210 : 300;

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
      panX.value = Math.max(-160, Math.min(160, savedPanX.value + e.translationX));
      panY.value = Math.max(-140, Math.min(140, savedPanY.value + e.translationY));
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

  const handleMapTap = (locX: number, locY: number) => {
    if (!pickerMode || !onPickCoords) return;
    const worldX = centerPx.x + (locX - viewportWidth / 2 - savedPanX.value);
    const worldY = centerPx.y + (locY - mapHeight / 2 - savedPanY.value);
    onPickCoords(worldPxToLatLng(worldX, worldY));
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
            {tiles.map((t) => (
              <Image
                key={`${t.tx}_${t.ty}`}
                source={{ uri: `https://tile.openstreetmap.org/${ZOOM}/${t.tx}/${t.ty}.png` }}
                style={{
                  position: 'absolute',
                  left: t.left,
                  top: t.top,
                  width: TILE_SIZE,
                  height: TILE_SIZE,
                }}
              />
            ))}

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
          {pickerMode
            ? 'Tap map to pin your meetup spot'
            : liveHostTables.length > 0
            ? `${liveHostTables.length} live host${liveHostTables.length === 1 ? '' : 's'} on map`
            : 'No hosts live on campus map right now'}
        </Text>
      </View>

      <Pressable
        onPress={() => {
          panX.value = withSpring(0);
          panY.value = withSpring(0);
          savedPanX.value = 0;
          savedPanY.value = 0;
        }}
        style={styles.recenterBtn}
      >
        <Ionicons name="locate" size={16} color="#160B3B" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: radii.xl,
    overflow: 'hidden',
    backgroundColor: '#E8EEF5',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    position: 'relative',
  },
  overlayBadge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    backgroundColor: 'rgba(22, 11, 59, 0.85)',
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
  },
  recenterBtn: {
    position: 'absolute',
    bottom: spacing.sm,
    right: spacing.sm,
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.92)',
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
