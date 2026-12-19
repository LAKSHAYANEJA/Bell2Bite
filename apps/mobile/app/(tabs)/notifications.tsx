import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import type { NotificationItem } from '@bell2bite/contracts';
import { colors, radii, spacing, typography } from '@bell2bite/design-tokens';
import { formatIsoDateTimeShort } from '@bell2bite/domain';
import {
  Button,
  Card,
  EmptyState,
  LoadingSkeletonCard,
  ScreenContainer,
  StatusPill,
} from '@bell2bite/mobile-ui';
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useMeQuery,
  useNotificationsQuery,
} from '../../src/hooks/useBell2BiteQueries';

const CATEGORY_LABEL: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap }> = {
  order_placed: { label: 'Order Placed', icon: 'receipt-outline' },
  order_status: { label: 'Order Update', icon: 'fast-food-outline' },
  afterclass_request: { label: 'Table Join Request', icon: 'people-outline' },
  afterclass_decision: { label: 'Seat Response', icon: 'checkmark-circle-outline' },
  afterclass_invitation: { label: 'Table Invite', icon: 'sparkles-outline' },
  afterclass_venue_response: { label: 'Partner Reservation', icon: 'storefront-outline' },
  cravegraph_major: { label: 'Major Campus Pulse', icon: 'pulse-outline' },
  new_restaurant: { label: 'New Campus Kitchen', icon: 'add-circle-outline' },
  campus_spot_update: { label: 'Campus Spots', icon: 'location-outline' },
  system_notice: { label: 'Update', icon: 'notifications-outline' },
};

export default function NotificationsScreen() {
  const router = useRouter();
  const meQuery = useMeQuery();
  const notifQuery = useNotificationsQuery();
  const markRead = useMarkNotificationReadMutation();
  const markAllRead = useMarkAllNotificationsReadMutation();

  const items = notifQuery.data?.items ?? [];
  const unreadCount = notifQuery.data?.unread_count ?? 0;
  const initials = (meQuery.data?.user.display_name || 'BB')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleOpenItem = (item: NotificationItem) => {
    if (!item.is_read) {
      void markRead.mutateAsync(item.id);
    }
    if (item.category.startsWith('order')) {
      router.push('/(tabs)');
    } else if (item.category.startsWith('afterclass')) {
      const tableId = typeof item.payload?.table_id === 'string' ? item.payload.table_id : null;
      if (tableId) {
        router.push({ pathname: '/open-table/[id]', params: { id: tableId } });
      } else {
        router.push('/(tabs)/afterclass');
      }
    } else if (item.category === 'cravegraph_major') {
      router.push('/(tabs)/pulse');
    } else {
      router.push('/(tabs)');
    }
  };

  return (
    <ScreenContainer
      refreshing={notifQuery.isRefetching}
      onRefresh={() => void notifQuery.refetch()}
    >
      <Animated.View entering={FadeInDown.duration(300)} style={styles.canopy}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.badge}>LIVE SYNC · NO REFRESH NEEDED</Text>
            <Text style={styles.title}>Notifications</Text>
            <Text style={styles.sub}>
              Orders, AfterClass invitations, new campus shops &amp; major milestones
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/(tabs)/profile')}
            style={styles.avatarBtn}
            accessibilityLabel="Open Profile & Locations"
          >
            <Text style={styles.avatarText}>{initials}</Text>
          </Pressable>
        </View>

        {unreadCount > 0 ? (
          <View style={styles.actionRow}>
            <StatusPill label={`${unreadCount} unread`} tone="brand" compact />
            <Button
              label="Mark all read"
              variant="outline"
              onPress={() => void markAllRead.mutateAsync()}
              loading={markAllRead.isPending}
              style={{
                minHeight: 34,
                paddingHorizontal: 12,
                backgroundColor: '#FFFFFF',
              }}
            />
          </View>
        ) : null}
      </Animated.View>

      {notifQuery.isLoading && !notifQuery.data ? (
        <View style={styles.list}>
          <LoadingSkeletonCard lines={3} />
          <LoadingSkeletonCard lines={3} />
        </View>
      ) : items.length === 0 ? (
        <EmptyState
          icon="notifications-off-outline"
          title="All caught up!"
          description="Live order confirmations, AfterClass table replies, new shops at your college, and major campus trends appear here automatically."
          actionLabel="Explore Break Bites"
          onAction={() => router.push('/(tabs)')}
        />
      ) : (
        <View style={styles.list}>
          {items.map((item) => {
            const meta = CATEGORY_LABEL[item.category] ?? CATEGORY_LABEL.system_notice;
            return (
              <Pressable key={item.id} onPress={() => handleOpenItem(item)}>
                <Card
                  style={!item.is_read ? styles.cardUnread : styles.card}
                >
                  <View style={styles.cardHeader}>
                    <View style={styles.catRow}>
                      <Ionicons
                        name={meta.icon}
                        size={15}
                        color={!item.is_read ? '#FF5A1F' : '#64748B'}
                      />
                      <Text style={styles.catText}>{meta.label}</Text>
                    </View>
                    {!item.is_read ? <View style={styles.unreadDot} /> : null}
                  </View>
                  <Text style={styles.itemTitle}>{item.title}</Text>
                  <Text style={styles.itemBody}>{item.body}</Text>
                  <Text style={styles.itemTime}>
                    {formatIsoDateTimeShort(item.created_at)}
                  </Text>
                </Card>
              </Pressable>
            );
          })}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  canopy: {
    backgroundColor: '#160B3B',
    borderRadius: radii.xl,
    padding: spacing.md,
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  badge: {
    fontSize: 10,
    fontWeight: '900',
    color: '#B6F542',
    letterSpacing: 1,
  },
  title: {
    ...typography.h1,
    color: '#FFFFFF',
  },
  sub: {
    fontSize: 11.5,
    color: '#CBD5E1',
  },
  avatarBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FF5A1F',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  list: {
    gap: spacing.sm,
  },
  card: {
    gap: 5,
  },
  cardUnread: {
    gap: 5,
    borderColor: '#FF5A1F',
    borderWidth: 1.5,
    backgroundColor: '#FFFBF7',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  catText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FF5A1F',
    textTransform: 'uppercase',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF5A1F',
  },
  itemTitle: {
    ...typography.bodySemibold,
    color: '#160B3B',
  },
  itemBody: {
    ...typography.caption,
    color: colors.inkSecondary,
  },
  itemTime: {
    fontSize: 10.5,
    color: '#94A3B8',
    fontWeight: '600',
  },
});
