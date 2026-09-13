// @expo/ui's DateTimePicker renders nothing on web (native SwiftUI/Jetpack
// Compose only, no browser fallback — see its DateTimePicker.web.tsx). This
// swaps in plain browser <input type="date"/"time"> for web dev/testing;
// styling not a priority here, native platforms use schedule-picker.tsx.

interface PickerProps {
  value: Date;
  onChange: (date: Date) => void;
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function ScheduleDatePicker({ value, onChange }: PickerProps) {
  const dateStr = `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  return (
    <input
      type="date"
      value={dateStr}
      onChange={(e) => {
        const [y, m, d] = e.target.value.split('-').map(Number);
        if (!y || !m || !d) return;
        const next = new Date(value);
        next.setFullYear(y, m - 1, d);
        onChange(next);
      }}
    />
  );
}

export function ScheduleTimePicker({ value, onChange }: PickerProps) {
  const timeStr = `${pad(value.getHours())}:${pad(value.getMinutes())}`;
  return (
    <input
      type="time"
      value={timeStr}
      onChange={(e) => {
        const [h, min] = e.target.value.split(':').map(Number);
        if (Number.isNaN(h) || Number.isNaN(min)) return;
        const next = new Date(value);
        next.setHours(h, min);
        onChange(next);
      }}
    />
  );
}
