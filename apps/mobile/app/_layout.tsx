import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { colors, typography } from '@bell2bite/design-tokens';
import { queryClient } from '../src/lib/query-client';
import { useAuthActions } from '../src/hooks/useAuthSession';
import { useAppStore } from '../src/store/app-store';

function RootNavigator() {
  const router = useRouter();
  const segments = useSegments();
  const sessionStatus = useAppStore((s) => s.sessionStatus);
  const { bootstrapSession } = useAuthActions();

  useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  useEffect(() => {
    if (sessionStatus === 'loading') return;
    const inAuthGroup = segments[0] === '(auth)';
    if (sessionStatus === 'unauthenticated' && !inAuthGroup) {
      router.replace('/(auth)/sign-in');
    } else if (sessionStatus === 'authenticated' && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [sessionStatus, segments, router]);

  if (sessionStatus === 'loading') {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={colors.brandPrimary} />
        <Text style={[typography.bodyMedium, styles.splashText]}>
          Syncing Bell2Bite session...
        </Text>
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
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(auth)/sign-in" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="restaurant/[id]"
        options={{ title: 'Restaurant Fit & Handoff', presentation: 'card' }}
      />
      <Stack.Screen
        name="open-table/create"
        options={{ title: 'Create Open Table', presentation: 'modal' }}
      />
      <Stack.Screen
        name="open-table/[id]"
        options={{ title: 'Open Table', presentation: 'card' }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" backgroundColor={colors.canvas} />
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
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  splashText: {
    color: colors.inkSecondary,
  },
});
