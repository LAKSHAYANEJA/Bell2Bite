import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import { Button, ErrorBanner, ScreenContainer, TextField } from '@bell2bite/mobile-ui';
import { useAuthActions } from '../../src/hooks/useAuthSession';

export default function RegisterScreen() {
  const router = useRouter();
  const { registerAccount, verifyEmailOtp, resendOtp } = useAuthActions();

  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRegister = async () => {
    setErrorMsg(null);
    if (name.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!email.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      const res = await registerAccount({
        display_name: name.trim(),
        email: email.trim(),
        password,
        account_type: 'student',
      });
      setPreviewOtp(res.preview_otp ?? null);
      setStep('otp');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    setErrorMsg(null);
    if (otp.trim().length !== 6) {
      setErrorMsg('Please enter the 6-digit code sent to your email.');
      return;
    }
    setLoading(true);
    try {
      await verifyEmailOtp({ email: email.trim(), otp: otp.trim() });
      router.replace('/(auth)/onboarding');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer scroll style={styles.screenBg}>
      <Pressable onPress={() => router.back()} style={styles.backRow}>
        <Ionicons name="arrow-back" size={18} color="#B6F542" />
        <Text style={styles.backText}>Back to Sign In</Text>
      </Pressable>

      <Animated.View entering={FadeInDown.duration(360)} style={styles.card}>
        <View style={styles.pill}>
          <Text style={styles.pillText}>
            {step === 'details' ? 'QUICK SIGN UP' : 'VERIFY EMAIL'}
          </Text>
        </View>

        <Text style={styles.title}>
          {step === 'details' ? 'Create your account' : 'Check your email inbox'}
        </Text>
        <Text style={styles.sub}>
          {step === 'details'
            ? 'Start with just your Name, Email & Password. You will choose campus and food details right after verifying.'
            : `Enter the 6-digit verification code sent to ${email}`}
        </Text>

        {errorMsg ? <ErrorBanner title="Registration" message={errorMsg} /> : null}

        {previewOtp ? (
          <View style={styles.previewBox}>
            <Text style={styles.previewText}>Verification Code: {previewOtp}</Text>
          </View>
        ) : null}

        {step === 'details' ? (
          <View style={styles.gap}>
            <TextField
              label="Full Name"
              value={name}
              onChangeText={setName}
              placeholder="e.g., Ananya Sharma"
            />
            <TextField
              label="Email Address"
              value={email}
              onChangeText={setEmail}
              placeholder="you@campus.edu"
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <TextField
              label="Password (min 8 characters)"
              value={password}
              onChangeText={setPassword}
              placeholder="Choose strong password"
              secureTextEntry
            />
            <Button
              label={loading ? 'Sending Verification Code...' : 'Send Email Code'}
              loading={loading}
              onPress={() => void handleRegister()}
              style={{ backgroundColor: '#FF5A1F' }}
            />
          </View>
        ) : (
          <View style={styles.gap}>
            <TextField
              label="6-Digit Email Code"
              value={otp}
              onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              keyboardType="number-pad"
            />
            <Button
              label={loading ? 'Verifying...' : 'Verify & Continue'}
              loading={loading}
              onPress={() => void handleVerify()}
              style={{ backgroundColor: '#160B3B' }}
            />
            <Button
              label="Resend Code"
              variant="outline"
              onPress={() =>
                void resendOtp(email.trim(), 'signup_verify')
                  .then((r) => setPreviewOtp(r.preview_otp ?? null))
                  .catch((e) => setErrorMsg(e instanceof Error ? e.message : 'Unable to resend.'))
              }
            />
          </View>
        )}
      </Animated.View>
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
  pill: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFF0E8',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  pillText: { color: '#FF5A1F', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  title: { ...typography.h1, color: '#160B3B' },
  sub: { ...typography.caption, color: colors.inkSecondary, marginBottom: spacing.xs },
  gap: { gap: spacing.sm },
  previewBox: {
    backgroundColor: '#ECFDF5',
    borderRadius: radii.sm,
    padding: spacing.sm,
  },
  previewText: { color: '#065F46', fontWeight: '800', fontSize: 14 },
});
