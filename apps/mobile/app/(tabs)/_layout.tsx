import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, typography } from '@bell2bite/design-tokens';

function iconColor(color: unknown): string {
  return typeof color === 'string' ? color : colors.inkMuted;
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#FF5A1F',
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: {
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
          borderTopColor: 'rgba(22, 11, 59, 0.08)',
          height: 64,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          ...typography.micro,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Break Bites',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="restaurant" size={size} color={iconColor(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="schedule"
        options={{
          title: 'Schedule',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar" size={size} color={iconColor(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="afterclass"
        options={{
          title: 'AfterClass',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="map" size={size} color={iconColor(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="pulse"
        options={{
          title: 'Campus Pulse',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="pulse" size={size} color={iconColor(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-circle" size={size} color={iconColor(color)} />
          ),
        }}
      />
    </Tabs>
  );
}
