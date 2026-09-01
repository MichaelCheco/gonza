import { Tabs } from 'expo-router';
import { useColorScheme } from 'react-native';
import { useQuery } from '@tanstack/react-query';

import { AppSymbol } from '@/components/app-symbol';
import { Colors } from '@/constants/theme';
import { fetchPendingPTRequests, gymQueryKeys } from '@/lib/gym-queries';

export default function TabsLayout() {
  const scheme = useColorScheme();
  const theme = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const requestsQuery = useQuery({
    queryKey: gymQueryKeys.ptRequests,
    queryFn: fetchPendingPTRequests,
  });
  const pendingCount = requestsQuery.data?.length ?? 0;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarStyle: {
          backgroundColor: theme.background,
          borderTopColor: theme.backgroundElement,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Schedule',
          tabBarIcon: ({ color }) => (
            <AppSymbol name="calendar" size={24} tintColor={color} />
          ),
        }}
      />

      <Tabs.Screen
        name="requests"
        options={{
          title: 'Requests',
          tabBarBadge: pendingCount > 0 ? pendingCount : undefined,
          tabBarBadgeStyle: { backgroundColor: theme.primary, color: theme.onPrimary },
          tabBarIcon: ({ color }) => (
            <AppSymbol name="calendar.badge.plus" size={24} tintColor={color} />
          ),
        }}
      />

      <Tabs.Screen
        name="clients"
        options={{
          title: 'Clients',
          lazy: false,
          tabBarIcon: ({ color }) => (
            <AppSymbol name="person.3.fill" size={24} tintColor={color} />
          ),
        }}
      />
    </Tabs>
  );
}
