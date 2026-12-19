import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import { Button, ErrorBanner, ScreenContainer, TextField } from '@bell2bite/mobile-ui';
import { useAuthActions } from '../../src/hooks/useAuthSession';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { forgotPassword, resetPasswordWithOtp } = useAuthActions();

  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRequestOtp = async () => {
    setErrorMsg(null);
    if (!email.includes('@')) {
      setErrorMsg('Enter your registered email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await forgotPassword(email.trim());
      setPreviewOtp(res.preview_otp ?? null);
      setStep('reset');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send recovery code.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    setErrorMsg(null);
    if (otp.trim().length !== 6) {
      setErrorMsg('Enter the 6-digit OTP from your email.');
      return;
    }
    if (newPassword.length < 8) {
      setErrorMsg('New password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      await resetPasswordWithOtp({
        email: email.trim(),
        otp: otp.trim(),
        new_password: newPassword,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer scrollable style={styles.screenBg}>
      <Pressable onPress={() => router.back()} style={styles.backRow}>
        <Ionicons name="arrow-back" size={18} color="#B6F542" />
        <Text style={styles.backText}>Back to Sign In</Text>
      </Pressable>

      <View style={styles.card}>
        <Text style={styles.title}>
          {step === 'email' ? 'Reset Your Password' : 'Enter Email OTP'}
        </Text>
        <Text style={styles.sub}>
          {step === 'email'
            ? 'We will send a 6-digit recovery code to your email inbox.'
            : `Enter the 6-digit code sent to ${email} and choose a new password.`}
        </Text>

        {errorMsg ? <ErrorBanner title="Password Recovery" message={errorMsg} /> : null}
        {previewOtp ? (
          <View style={styles.previewBox}>
            <Text style={styles.previewText}>Recovery Code: {previewOtp}</Text>
          </View>
        ) : null}

        {step === 'email' ? (
          <View style={styles.gap}>
            <TextField
              label="Registered Email"
              value={email}
              onChangeText={setEmail}
              placeholder="you@campus.edu"
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <Button
              label={loading ? 'Sending OTP...' : 'Send Reset OTP'}
              loading={loading}
              onPress={() => void handleRequestOtp()}
              style={{ backgroundColor: '#160B3B' }}
            />
          </View>
        ) : (
          <View style={styles.gap}>
            <TextField
              label="6-Digit OTP"
              value={otp}
              onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              keyboardType="number-pad"
            />
            <TextField
              label="New Password (min 8 characters)"
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="Enter new password"
              secureTextEntry
            />
            <Button
              label={loading ? 'Updating Password...' : 'Reset Password & Sign In'}
              loading={loading}
              onPress={() => void handleReset()}
              style={{ backgroundColor: '#FF5A1F' }}
            />
          </View>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screenBg: { backgroundColor: '#160B3B' },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.md,
  },
  backText: { color: '#B6F542', fontWeight: '800', fontSize: 13 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  title: { ...typography.h1, color: '#160B3B' },
  sub: { ...typography.caption, color: colors.inkSecondary },
  gap: { gap: spacing.sm, marginTop: spacing.xs },
  previewBox: { backgroundColor: '#ECFDF5', borderRadius: radii.sm, padding: spacing.sm },
  previewText: { color: '#065F46', fontWeight: '800' },
});
