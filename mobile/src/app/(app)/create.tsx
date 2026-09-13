import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScheduleDatePicker, ScheduleTimePicker } from '@/components/schedule-picker';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { buildCronExpression, humanizeCron, type RepeatFrequency } from '@/lib/cron-utils';
import { createReminder } from '@/lib/reminders';

const REPEAT_OPTIONS: { value: RepeatFrequency; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

type Step = 'input' | 'schedule';

export default function CreateReminderScreen() {
  const theme = useTheme();
  const [step, setStep] = useState<Step>('input');
  const [rawInput, setRawInput] = useState('');
  const [scheduleDate, setScheduleDate] = useState(new Date());
  const [repeat, setRepeat] = useState<RepeatFrequency>('daily');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cronExpression = buildCronExpression(scheduleDate, repeat);

  async function onConfirm() {
    setSaving(true);
    setError(null);
    try {
      await createReminder({ raw_input: rawInput, cron_expression: cronExpression });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSaving(false);
    }
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        {step === 'input' && (
          <>
            <TextInput
              style={[styles.textarea, { color: theme.text, borderColor: theme.backgroundSelected }]}
              placeholder={
                "e.g. Give me local CA news and stock updates\n\nRemind me to go grocery shopping — I'm bulking and need clean bulk foods"
              }
              placeholderTextColor={theme.textSecondary}
              multiline
              numberOfLines={4}
              value={rawInput}
              onChangeText={setRawInput}
            />
            <Pressable
              style={[styles.button, !rawInput.trim() && styles.buttonDisabled]}
              onPress={() => setStep('schedule')}
              disabled={!rawInput.trim()}
            >
              <ThemedText type="smallBold" style={styles.buttonText}>
                Next
              </ThemedText>
            </Pressable>
          </>
        )}

        {step === 'schedule' && (
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="smallBold">{rawInput}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              When should this run?
            </ThemedText>

            <ScheduleDatePicker value={scheduleDate} onChange={setScheduleDate} />
            <ScheduleTimePicker value={scheduleDate} onChange={setScheduleDate} />

            <ThemedView style={styles.field}>
              <ThemedText type="small" themeColor="textSecondary">
                Repeat
              </ThemedText>
              <ThemedView style={styles.row}>
                {REPEAT_OPTIONS.map((option) => (
                  <Pressable
                    key={option.value}
                    style={[
                      styles.chip,
                      { borderColor: theme.backgroundSelected },
                      repeat === option.value && { backgroundColor: theme.backgroundSelected },
                    ]}
                    onPress={() => setRepeat(option.value)}
                  >
                    <ThemedText type="small">{option.label}</ThemedText>
                  </Pressable>
                ))}
              </ThemedView>
            </ThemedView>

            <ThemedText type="small" themeColor="textSecondary">
              {humanizeCron(cronExpression)}
            </ThemedText>

            {error && (
              <ThemedText type="small" style={styles.error}>
                {error}
              </ThemedText>
            )}

            <ThemedView style={styles.row}>
              <Pressable
                style={[styles.button, styles.flex1, saving && styles.buttonDisabled]}
                onPress={onConfirm}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <ThemedText type="smallBold" style={styles.buttonText}>
                    Save reminder
                  </ThemedText>
                )}
              </Pressable>
              <Pressable
                style={[styles.secondaryButton, { borderColor: theme.backgroundSelected }]}
                onPress={() => setStep('input')}
                disabled={saving}
              >
                <ThemedText type="smallBold">Back</ThemedText>
              </Pressable>
            </ThemedView>
          </ThemedView>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, padding: Spacing.three, gap: Spacing.three },
  textarea: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    padding: Spacing.three,
    fontSize: 15,
    minHeight: 110,
    textAlignVertical: 'top',
  },
  button: {
    backgroundColor: '#3c87f7',
    borderRadius: Spacing.two,
    paddingVertical: Spacing.two + 6,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#ffffff' },
  secondaryButton: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingVertical: Spacing.two + 6,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
  },
  chip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  error: { color: '#e5484d' },
  card: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.three },
  field: { gap: Spacing.half },
  row: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  flex1: { flex: 1 },
});
