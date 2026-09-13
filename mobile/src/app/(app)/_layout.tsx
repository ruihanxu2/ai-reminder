import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { Pressable } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useAuth } from '@/contexts/auth-context';
import { registerForPushNotificationsAsync } from '@/lib/notifications';
import { ensureUserRow } from '@/lib/user';

export default function AppLayout() {
  const { signOut } = useAuth();

  useEffect(() => {
    ensureUserRow()
      .then(() => registerForPushNotificationsAsync())
      .catch((err) => console.warn('App init failed:', err));
  }, []);

  return (
    <Stack>
      <Stack.Screen
        name="index"
        options={{
          title: 'Reminders',
          headerRight: () => (
            <Pressable onPress={() => signOut()} hitSlop={8}>
              <ThemedText type="link" themeColor="textSecondary">
                Sign out
              </ThemedText>
            </Pressable>
          ),
        }}
      />
      <Stack.Screen name="create" options={{ title: 'New reminder', presentation: 'modal' }} />
      <Stack.Screen name="reminder/[id]" options={{ title: 'Reminder' }} />
    </Stack>
  );
}
