import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { supabase } from '@/utils/supabase';

let registeredPushToken: string | null = null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const openNotificationDestination = (notification: Notifications.Notification) => {
  const url = notification.request.content.data?.url;
  if (typeof url !== 'string') return;

  const [pathname, queryString] = url.split('?');
  const requestId = queryString
    ? new URLSearchParams(queryString).get('requestId') ?? undefined
    : undefined;

  if (pathname === '/requests') {
    router.push(requestId ? { pathname: '/requests', params: { requestId } } : '/requests');
    return;
  }

  if (pathname === '/bookings') {
    router.push('/bookings');
  }
};

async function registerPushToken() {
  if (process.env.EXPO_OS === 'web' || !Device.isDevice) return null;

  if (process.env.EXPO_OS === 'android') {
    await Notifications.setNotificationChannelAsync('booking-requests', {
      name: 'Booking requests',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#ED2024',
    });
  }

  const existingPermissions = await Notifications.getPermissionsAsync();
  let finalStatus = existingPermissions.status;

  if (finalStatus !== 'granted') {
    const requestedPermissions = await Notifications.requestPermissionsAsync();
    finalStatus = requestedPermissions.status;
  }

  if (finalStatus !== 'granted') return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId
    ?? Constants.easConfig?.projectId;
  if (!projectId) throw new Error('The EAS project ID is required for push notifications.');

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const platform = process.env.EXPO_OS === 'ios' ? 'ios' : 'android';
  const { error } = await supabase.rpc('register_my_push_token', {
    p_expo_push_token: token,
    p_platform: platform,
  });

  if (error) throw error;
  registeredPushToken = token;
  return token;
}

export async function unregisterCurrentPushToken() {
  if (!registeredPushToken) return;

  const token = registeredPushToken;
  registeredPushToken = null;
  const { error } = await supabase.rpc('unregister_my_push_token', {
    p_expo_push_token: token,
  });

  if (error) console.error('Push token cleanup failed', error.message);
}

export function usePushNotifications(enabled: boolean, userId: string | null | undefined) {
  useEffect(() => {
    if (!enabled || !userId) return;

    void registerPushToken().catch((error) => {
      console.error('Push notification registration failed', error);
    });
  }, [enabled, userId]);

  useEffect(() => {
    const initialResponse = Notifications.getLastNotificationResponse();
    if (initialResponse?.notification) {
      openNotificationDestination(initialResponse.notification);
    }

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      openNotificationDestination(response.notification);
    });

    return () => subscription.remove();
  }, []);
}
