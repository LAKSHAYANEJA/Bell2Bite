import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, radii, shadows, spacing } from '@bell2bite/design-tokens';

export interface CardProps {
  children: ReactNode;
  style?: ViewStyle;
  elevated?: boolean;
  muted?: boolean;
}

export function Card({ children, style, elevated = true, muted = false }: CardProps) {
  return (
    <View
      style={[
        styles.card,
        muted && styles.muted,
        elevated && shadows.card,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: spacing.md,
  },
  muted: {
    backgroundColor: colors.surfaceSubtle,
  },
});
