import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { humanizeCron } from '@/lib/cron-utils';
import { deleteReminder, getReminder, listHistory, setReminderActive } from '@/lib/reminders';
import type { ReminderHistory, ReminderSchedule } from '@/lib/types';

export default function ReminderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [reminder, setReminder] = useState<ReminderSchedule | null>(null);
  const [history, setHistory] = useState<ReminderHistory[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [r, h] = await Promise.all([getReminder(id), listHistory(id)]);
    setReminder(r);
    setHistory(h);
    setLoading(false);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function onToggleActive(value: boolean) {
    if (!reminder) return;
    setReminder({ ...reminder, is_active: value });
    await setReminderActive(reminder.id, value);
  }

  function onDelete() {
    Alert.alert('Delete reminder?', 'This also deletes its history. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteReminder(id);
          router.back();
        },
      },
    ]);
  }

  if (loading || !reminder) {
    return (
      <ThemedView style={styles.container}>
        <SafeAreaView style={styles.safeArea} />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText type="smallBold">{reminder.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {humanizeCron(reminder.cron_expression)}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            &ldquo;{reminder.raw_input}&rdquo;
          </ThemedText>

          <ThemedView style={styles.row}>
            <ThemedText type="small">Active</ThemedText>
            <Switch value={reminder.is_active} onValueChange={onToggleActive} />
          </ThemedView>

          <Pressable onPress={onDelete}>
            <ThemedText type="small" style={styles.delete}>
              Delete reminder
            </ThemedText>
          </Pressable>
        </ThemedView>

        <ThemedText type="smallBold" style={styles.historyTitle}>
          History
        </ThemedText>

        <FlatList
          data={history}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <ThemedText type="small" themeColor="textSecondary">
              No runs yet.
            </ThemedText>
          }
          ItemSeparatorComponent={() => <ThemedView style={{ height: Spacing.two }} />}
          renderItem={({ item }) => (
            <ThemedView type="backgroundElement" style={styles.historyItem}>
              <ThemedText type="small" themeColor="textSecondary">
                {new Date(item.sent_at).toLocaleString()} · {item.delivery_status}
              </ThemedText>
              <ThemedText type="small">{item.error_message ?? item.generated_content}</ThemedText>
            </ThemedView>
          )}
        />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, padding: Spacing.three, gap: Spacing.three },
  card: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.two },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  delete: { color: '#e5484d' },
  historyTitle: { marginTop: Spacing.one },
  list: { gap: Spacing.two },
  historyItem: { borderRadius: Spacing.two, padding: Spacing.three, gap: Spacing.half },
});
