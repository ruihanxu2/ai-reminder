import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

// Best-effort: requests permission, grabs the Expo push token, and stores
// it on the user's row. Requires `users.expo_push_token text` — see
// supabase/migrations/0001_mobile_push.sql — and only works on a physical
// device / a dev build with a projectId configured (not Expo Go for
// remote push, per Expo's SDK 53+ change).
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (!Device.isDevice) return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') return null;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) {
    console.warn('No EAS projectId configured — skipping push token registration.');
    return null;
  }

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const { error } = await supabase.from('users').update({ expo_push_token: token }).eq('id', user.id);
    if (error) console.warn('Failed to save push token (has the expo_push_token migration run?):', error.message);
  }

  return token;
}
