export async function unregisterCurrentPushToken() {
  return undefined;
}

export function usePushNotifications(_enabled: boolean, _userId: string | null | undefined) {
  // Remote push notifications are native-only. Realtime remains active on web.
}
