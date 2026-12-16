import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import {
  colors,
  motion,
  radii,
  spacing,
  tonePalettes,
  typography,
} from '@bell2bite/design-tokens';
import type { DataHonestyBannerState } from '@bell2bite/domain';

export function DataHonestyBanner({ state }: { state: DataHonestyBannerState }) {
  if (!state.isOfflineOrStale) return null;
  const palette = tonePalettes[state.tone];

  return (
    <Animated.View
      entering={FadeInDown.duration(motion.fastMs)}
      style={[
        styles.banner,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
      accessibilityRole="text"
    >
      <Ionicons
        name={state.tone === 'warning' ? 'cloud-offline-outline' : 'time-outline'}
        size={16}
        color={palette.fg}
      />
      <Text style={[typography.captionMedium, { color: palette.fg, flex: 1 }]}>
        {state.label}
      </Text>
    </Animated.View>
  );
}

export function LoadingSkeletonCard({ lines = 3 }: { lines?: number }) {
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.85, { duration: 700 }),
        withTiming(0.45, { duration: 700 })
      ),
      -1,
      false
    );
  }, [opacity]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View style={styles.skeletonCard}>
      {Array.from({ length: lines }).map((_, idx) => (
        <Animated.View
          key={idx}
          style={[
            styles.skeletonLine,
            idx === 0 && styles.skeletonTitle,
            idx === lines - 1 && styles.skeletonShort,
            pulseStyle,
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radii.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    marginBottom: spacing.sm,
  },
  skeletonCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
    gap: spacing.sm,
  },
  skeletonLine: {
    height: 14,
    borderRadius: radii.xs,
    backgroundColor: colors.surfaceSubtle,
    width: '92%',
  },
  skeletonTitle: {
    height: 18,
    width: '62%',
  },
  skeletonShort: {
    width: '45%',
  },
});
