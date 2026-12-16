import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing, tonePalettes, typography } from '@bell2bite/design-tokens';
import { Button } from './Button';

export interface ErrorBannerProps {
  title?: string;
  message: string;
  requestId?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorBanner({
  title = 'Unable to complete request',
  message,
  requestId,
  onRetry,
  retryLabel = 'Retry',
}: ErrorBannerProps) {
  const palette = tonePalettes.danger;
  return (
    <View
      style={[
        styles.box,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
      accessibilityRole="alert"
    >
      <View style={styles.header}>
        <Ionicons name="alert-circle-outline" size={20} color={palette.fg} />
        <Text style={[typography.bodySemibold, { color: palette.fg, flex: 1 }]}>
          {title}
        </Text>
      </View>
      <Text style={[typography.caption, { color: colors.inkPrimary }]}>{message}</Text>
      {requestId ? (
        <Text style={[typography.micro, { color: colors.inkMuted }]}>
          Request ID: {requestId}
        </Text>
      ) : null}
      {onRetry ? (
        <Button label={retryLabel} onPress={onRetry} variant="outline" style={styles.retry} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  retry: {
    alignSelf: 'flex-start',
    marginTop: spacing.xxs,
  },
});
