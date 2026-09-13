import DateTimePicker from '@expo/ui/community/datetime-picker';

interface PickerProps {
  value: Date;
  onChange: (date: Date) => void;
}

export function ScheduleDatePicker({ value, onChange }: PickerProps) {
  return (
    <DateTimePicker
      value={value}
      mode="date"
      presentation="inline"
      onValueChange={(_event, date) => onChange(date)}
    />
  );
}

export function ScheduleTimePicker({ value, onChange }: PickerProps) {
  return (
    <DateTimePicker
      value={value}
      mode="time"
      presentation="inline"
      onValueChange={(_event, date) => onChange(date)}
    />
  );
}
