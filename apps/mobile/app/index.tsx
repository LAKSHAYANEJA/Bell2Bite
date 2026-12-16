import { Redirect } from 'expo-router';
import { useAppStore } from '../src/store/app-store';

export default function IndexGate() {
  const sessionStatus = useAppStore((s) => s.sessionStatus);
  if (sessionStatus === 'authenticated') {
    return <Redirect href="/(tabs)" />;
  }
  return <Redirect href="/(auth)/sign-in" />;
}
