import { Link } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { humanizeCron } from '@/lib/cron-utils';
import type { ReminderSchedule } from '@/lib/types';

export function ReminderCard({ reminder }: { reminder: ReminderSchedule }) {
  return (
    <Link href={`/(app)/reminder/${reminder.id}`} asChild>
      <Pressable>
        <ThemedView type="backgroundElement" style={[styles.card, !reminder.is_active && styles.inactive]}>
          <ThemedText type="smallBold">{reminder.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {humanizeCron(reminder.cron_expression)}
          </ThemedText>
          {!reminder.is_active && (
            <ThemedText type="small" themeColor="textSecondary">
              Paused
            </ThemedText>
          )}
        </ThemedView>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.three,
    borderRadius: Spacing.two,
    gap: Spacing.half,
  },
  inactive: {
    opacity: 0.6,
  },
});
