import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Bell2BiteApiError } from '@bell2bite/api-client';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import {
  Button,
  ErrorBanner,
  ScreenContainer,
  TextField,
} from '@bell2bite/mobile-ui';
import { useAuthActions } from '../../src/hooks/useAuthSession';

export default function SignInScreen() {
  const router = useRouter();
  const { signInWithPassword, verifyEmailOtp, resendOtp } = useAuthActions();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [needsVerify, setNeedsVerify] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noteMsg, setNoteMsg] = useState<string | null>(null);

  const handleLogin = async () => {
    setErrorMsg(null);
    setNoteMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Please enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      await signInWithPassword({ email: email.trim(), password });
    } catch (err) {
      const msg =
        err instanceof Bell2BiteApiError || err instanceof Error
          ? err.message
          : 'Unable to sign in right now.';
      setErrorMsg(msg);
      if (msg.toLowerCase().includes('verify your email')) {
        setNeedsVerify(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyInline = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await verifyEmailOtp({ email: email.trim(), otp: otp.trim() });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Incorrect verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setErrorMsg(null);
    try {
      const res = await resendOtp(email.trim(), 'signup_verify');
      setNoteMsg(
        res.preview_otp
          ? `Fresh verification code: ${res.preview_otp}`
          : 'We sent a fresh 6-digit code to your inbox.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not resend code.');
    }
  };

  return (
    <ScreenContainer scrollable style={styles.screenBg}>
      {/* Vibrant Campus Canopy Hero */}
      <Animated.View entering={FadeInDown.duration(400)} style={styles.heroCanopy}>
        <View style={styles.brandRow}>
          <View style={styles.logoTile}>
            <Ionicons name="notifications" size={24} color="#B6F542" />
          </View>
          <View>
            <Text style={styles.brandName}>
              BELL<Text style={{ color: '#FF5A1F' }}>2</Text>BITE
            </Text>
            <Text style={styles.brandTag}>CAMPUS BREAK DINING</Text>
          </View>
        </View>

        <Text style={styles.heroHeading}>
          Eat fresh before your <Text style={{ color: '#B6F542' }}>next bell</Text> rings.
        </Text>
        <Text style={styles.heroSub}>
          Meals synced to your class gaps plus live student meetup tables on the AfterClass campus map.
        </Text>

        <View style={styles.badgeRow}>
          <View style={[styles.featureChip, { backgroundColor: 'rgba(182,245,66,0.2)' }]}>
            <Ionicons name="flash" size={13} color="#B6F542" />
            <Text style={[styles.featureChipText, { color: '#B6F542' }]}>Speed Picks</Text>
          </View>
          <View style={[styles.featureChip, { backgroundColor: 'rgba(255,184,0,0.2)' }]}>
            <Ionicons name="map" size={13} color="#FFB800" />
            <Text style={[styles.featureChipText, { color: '#FFB800' }]}>Live Map</Text>
          </View>
          <View style={[styles.featureChip, { backgroundColor: 'rgba(255,61,127,0.25)' }]}>
            <Ionicons name="people" size={13} color="#FFFFFF" />
            <Text style={[styles.featureChipText, { color: '#FFFFFF' }]}>AfterClass</Text>
          </View>
        </View>
      </Animated.View>

      {/* Glassmorphic Student Sign In Sheet */}
      <Animated.View entering={FadeInUp.delay(80).duration(420)} style={styles.authCard}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={styles.cardTitle}>
              {needsVerify ? 'Verify Your Email' : 'Student Sign In'}
            </Text>
            <Text style={styles.cardSub}>
              {needsVerify
                ? `Enter the 6-digit code sent to ${email}`
                : 'Sign in with your campus account'}
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/(auth)/register')}
            style={styles.joinPill}
          >
            <Text style={styles.joinPillText}>Join Free</Text>
          </Pressable>
        </View>

        {errorMsg ? <ErrorBanner title="Sign In Issue" message={errorMsg} /> : null}
        {noteMsg ? (
          <View style={styles.noteBox}>
            <Text style={styles.noteText}>{noteMsg}</Text>
          </View>
        ) : null}

        {!needsVerify ? (
          <View style={styles.formGap}>
            <TextField
              label="Email Address"
              value={email}
              onChangeText={setEmail}
              placeholder="you@campus.edu"
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="Enter password"
              secureTextEntry
            />

            <Pressable
              onPress={() => router.push('/(auth)/forgot-password')}
              style={styles.forgotWrap}
            >
              <Text style={styles.forgotLink}>Forgot Password?</Text>
            </Pressable>

            <Button
              label={loading ? 'Signing In...' : 'Sign In to Bell2Bite'}
              loading={loading}
              onPress={() => void handleLogin()}
              style={styles.primaryBtn}
            />

            <Pressable
              onPress={() => router.push('/(auth)/register')}
              style={styles.registerPrompt}
            >
              <Text style={styles.registerPromptText}>
                New student?{' '}
                <Text style={{ color: '#FF5A1F', fontWeight: '800' }}>
                  Create your free account
                </Text>
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.formGap}>
            <TextField
              label="6-Digit Verification Code"
              value={otp}
              onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              keyboardType="number-pad"
            />
            <Button
              label={loading ? 'Verifying...' : 'Verify & Continue'}
              loading={loading}
              onPress={() => void handleVerifyInline()}
              style={styles.primaryBtn}
            />
            <Button
              label="Resend Verification Code"
              variant="outline"
              onPress={() => void handleResend()}
            />
          </View>
        )}
      </Animated.View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screenBg: {
    backgroundColor: '#160B3B',
  },
  heroCanopy: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: spacing.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  logoTile: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1.5,
    borderColor: '#B6F542',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontSize: 21,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.4,
  },
  brandTag: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B6F542',
    letterSpacing: 1.4,
  },
  heroHeading: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '900',
    color: '#FFFFFF',
    marginTop: spacing.xs,
  },
  heroSub: {
    ...typography.caption,
    color: '#E2E8F0',
    lineHeight: 19,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xxs,
  },
  featureChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  featureChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  authCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: {
    ...typography.h2,
    color: '#160B3B',
  },
  cardSub: {
    ...typography.caption,
    color: colors.inkSecondary,
  },
  joinPill: {
    backgroundColor: '#160B3B',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
  },
  joinPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B6F542',
  },
  formGap: {
    gap: spacing.sm,
  },
  forgotWrap: {
    alignSelf: 'flex-end',
  },
  forgotLink: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FF5A1F',
  },
  primaryBtn: {
    backgroundColor: '#FF5A1F',
    borderRadius: radii.md,
  },
  registerPrompt: {
    alignItems: 'center',
    paddingTop: spacing.xs,
  },
  registerPromptText: {
    ...typography.caption,
    color: colors.inkSecondary,
  },
  noteBox: {
    backgroundColor: '#ECFDF5',
    borderRadius: radii.sm,
    padding: spacing.sm,
  },
  noteText: {
    ...typography.captionMedium,
    color: '#065F46',
  },
});
