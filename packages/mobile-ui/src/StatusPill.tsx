import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import {
  radii,
  spacing,
  tonePalettes,
  typography,
  type ToneVariant,
} from '@bell2bite/design-tokens';

export interface StatusPillProps {
  label: string;
  tone?: ToneVariant;
  style?: ViewStyle;
  compact?: boolean;
}

export function StatusPill({
  label,
  tone = 'neutral',
  style,
  compact = false,
}: StatusPillProps) {
  const palette = tonePalettes[tone];
  return (
    <View
      style={[
        styles.pill,
        compact && styles.compact,
        { backgroundColor: palette.bg, borderColor: palette.border },
        style,
      ]}
      accessibilityRole="text"
      accessibilityLabel={label}
    >
      <Text
        style={[
          compact ? typography.micro : typography.label,
          { color: palette.fg },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  compact: {
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
  },
});
