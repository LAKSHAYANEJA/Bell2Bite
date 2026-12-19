import { useEffect } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { colors, typography } from '@bell2bite/design-tokens';
import { LoadingSkeletonCard } from '@bell2bite/mobile-ui';
import { queryClient } from '../src/lib/query-client';
import { useAuthActions } from '../src/hooks/useAuthSession';
import { useAppStore } from '../src/store/app-store';

function RootNavigator() {
  const router = useRouter();
  const segments = useSegments();
  const sessionStatus = useAppStore((s) => s.sessionStatus);
  const authUser = useAppStore((s) => s.authUser);
  const { bootstrapSession } = useAuthActions();

  useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void queryClient.invalidateQueries({ queryKey: ['notifications'] });
        void queryClient.invalidateQueries({ queryKey: ['my-campus-orders'] });
        void queryClient.invalidateQueries({ queryKey: ['discovery'] });
        void queryClient.invalidateQueries({ queryKey: ['open-tables'] });
        void queryClient.invalidateQueries({ queryKey: ['campus-venues'] });
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (sessionStatus === 'loading') return;
    const inAuthGroup = segments[0] === '(auth)';
    const secondSeg = (segments as string[])[1];
    const isOnboarding = inAuthGroup && secondSeg === 'onboarding';

    if (sessionStatus === 'unauthenticated' && !inAuthGroup) {
      router.replace('/(auth)/sign-in');
      return;
    }

    if (sessionStatus === 'authenticated') {
      if (authUser?.onboarding_completed === false) {
        if (!isOnboarding) {
          router.replace('/(auth)/onboarding');
        }
        return;
      }
      if (inAuthGroup) {
        router.replace('/(tabs)');
      }
    }
  }, [sessionStatus, authUser?.onboarding_completed, segments, router]);

  if (sessionStatus === 'loading') {
    return (
      <View style={styles.splash}>
        <Text style={[typography.h1, styles.splashTitle]}>Bell2Bite</Text>
        <Text style={[typography.caption, styles.splashText]}>
          Getting your break schedule ready...
        </Text>
        <View style={styles.skeletonWrap}>
          <LoadingSkeletonCard lines={3} />
          <LoadingSkeletonCard lines={2} />
        </View>
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.canvas },
        headerTintColor: colors.inkPrimary,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.canvas },
        animation: 'fade_from_bottom',
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)/sign-in" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)/register" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)/forgot-password" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)/onboarding" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="restaurant/[id]"
        options={{ title: 'Kitchen Menu & Pickup', presentation: 'card' }}
      />
      <Stack.Screen
        name="open-table/create"
        options={{ title: 'Host Open Table', presentation: 'modal' }}
      />
      <Stack.Screen
        name="open-table/[id]"
        options={{ title: 'AfterClass Table', presentation: 'card' }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="light" />
          <RootNavigator />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  splash: {
    flex: 1,
    backgroundColor: '#160B3B',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  splashTitle: {
    color: '#B6F542',
    fontWeight: '800',
  },
  splashText: {
    color: '#E2E8F0',
    marginBottom: 12,
  },
  skeletonWrap: {
    width: '100%',
    gap: 12,
  },
});
