import * as React from 'react';
import { Alarm } from '../types';
import { getNextAlarmDate } from '../lib/alarms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { Bell, Pencil, Plus, Trash2, X } from 'lucide-react';

const WEEKDAYS = [
  { value: 1, en: 'Mo', vi: 'T2' },
  { value: 2, en: 'Tu', vi: 'T3' },
  { value: 3, en: 'We', vi: 'T4' },
  { value: 4, en: 'Th', vi: 'T5' },
  { value: 5, en: 'Fr', vi: 'T6' },
  { value: 6, en: 'Sa', vi: 'T7' },
  { value: 0, en: 'Su', vi: 'CN' },
];

type AlarmTabProps = {
  alarms: Alarm[];
  language: 'en' | 'vi';
  onChange: (alarms: Alarm[]) => void;
  onRequestNotification: () => void;
};

export function AlarmTab({ alarms, language, onChange, onRequestNotification }: AlarmTabProps) {
  const isVietnamese = language === 'vi';
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [formOpen, setFormOpen] = React.useState(false);
  const [label, setLabel] = React.useState('');
  const [time, setTime] = React.useState('07:00');
  const [repeatDays, setRepeatDays] = React.useState<number[]>([1, 2, 3, 4, 5]);

  const openNewForm = () => {
    setEditingId(null);
    setLabel('');
    setTime('07:00');
    setRepeatDays([1, 2, 3, 4, 5]);
    setFormOpen(true);
  };

  const openEditForm = (alarm: Alarm) => {
    setEditingId(alarm.id);
    setLabel(alarm.label);
    setTime(alarm.time);
    setRepeatDays(alarm.repeatDays);
    setFormOpen(true);
  };

  const saveAlarm = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const existing = alarms.find((alarm) => alarm.id === editingId);
    const alarm: Alarm = {
      id: existing?.id ?? crypto.randomUUID(),
      label: label.trim() || (isVietnamese ? 'Báo thức' : 'Alarm'),
      time,
      repeatDays,
      enabled: existing?.enabled ?? true,
      ...(repeatDays.length === 0 ? { oneTimeAt: getNextAlarmDate(time).toISOString() } : {}),
    };
    onChange(existing
      ? alarms.map((item) => item.id === existing.id ? alarm : item)
      : [...alarms, alarm]);
    onRequestNotification();
    setFormOpen(false);
  };

  const toggleDay = (day: number) => {
    setRepeatDays((days) => {
      if (days.includes(day)) return days.length === 1 ? days : days.filter((value) => value !== day);
      return [...days, day].sort((a, b) =>
        WEEKDAYS.findIndex((item) => item.value === a) - WEEKDAYS.findIndex((item) => item.value === b)
      );
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold">{isVietnamese ? 'Báo thức' : 'Alarms'}</h3>
          <p className="text-[11px] text-muted-foreground">
            {isVietnamese ? 'Báo thức sẽ kêu khi ứng dụng đang mở.' : 'Alarms ring while the app is open.'}
          </p>
        </div>
        <Button type="button" size="sm" className="h-8 rounded-lg" onClick={openNewForm}>
          <Plus className="mr-1 h-4 w-4" />
          {isVietnamese ? 'Thêm' : 'Add'}
        </Button>
      </div>

      {formOpen && (
        <form onSubmit={saveAlarm} className="space-y-3 rounded-xl border border-border bg-muted/40 p-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold">{editingId ? (isVietnamese ? 'Sửa báo thức' : 'Edit alarm') : (isVietnamese ? 'Báo thức mới' : 'New alarm')}</h4>
            <button type="button" onClick={() => setFormOpen(false)} className="rounded p-1 text-muted-foreground hover:bg-accent" aria-label={isVietnamese ? 'Đóng' : 'Close'}>
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Input
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder={isVietnamese ? 'Tên báo thức' : 'Alarm label'}
              maxLength={60}
              aria-label={isVietnamese ? 'Tên báo thức' : 'Alarm label'}
            />
            <Input
              type="time"
              value={time}
              onChange={(event) => setTime(event.target.value)}
              required
              className="w-28"
              aria-label={isVietnamese ? 'Giờ báo thức' : 'Alarm time'}
            />
          </div>
          <label className="flex items-center justify-between gap-2 text-xs">
            <span>{isVietnamese ? 'Lặp lại theo ngày' : 'Repeat on selected days'}</span>
            <Switch
              checked={repeatDays.length > 0}
              onCheckedChange={(checked) => setRepeatDays(checked ? [1, 2, 3, 4, 5] : [])}
              aria-label={isVietnamese ? 'Lặp lại theo ngày' : 'Repeat on selected days'}
            />
          </label>
          {repeatDays.length > 0 ? (
            <div className="flex justify-between gap-1" aria-label={isVietnamese ? 'Chọn ngày lặp' : 'Choose repeat days'}>
              {WEEKDAYS.map((day) => (
                <button
                  type="button"
                  key={day.value}
                  onClick={() => toggleDay(day.value)}
                  aria-pressed={repeatDays.includes(day.value)}
                  className={cn(
                    'h-8 min-w-8 rounded-full border px-1 text-[10px] font-semibold transition-colors',
                    repeatDays.includes(day.value)
                      ? 'border-[#107C41] bg-[#107C41] text-white'
                      : 'border-border bg-background text-muted-foreground hover:bg-accent'
                  )}
                >
                  {isVietnamese ? day.vi : day.en}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              {isVietnamese ? 'Chỉ báo một lần vào thời gian đã chọn tiếp theo.' : 'Rings once at the next selected time.'}
            </p>
          )}
          {repeatDays.length === 0 && (
            <p className="text-[11px] text-muted-foreground">
              {isVietnamese ? 'Bật lặp lại để chọn một hoặc nhiều ngày.' : 'Turn on repeat to select one or more days.'}
            </p>
          )}
          <Button type="submit" className="h-8 w-full rounded-lg">
            {isVietnamese ? 'Lưu báo thức' : 'Save alarm'}
          </Button>
        </form>
      )}

      {alarms.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
          <Bell className="mx-auto mb-2 h-5 w-5 opacity-60" />
          {isVietnamese ? 'Chưa có báo thức nào.' : 'No alarms yet.'}
        </div>
      ) : (
        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {alarms.map((alarm) => (
            <div key={alarm.id} className={cn('flex items-center gap-2 rounded-xl border border-border p-2.5 transition-opacity', !alarm.enabled && 'opacity-55')}>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-bold tracking-tight">{alarm.time}</span>
                  <span className="truncate text-xs font-medium">{alarm.label}</span>
                </div>
                <div className="mt-1 flex gap-1">
                  {alarm.repeatDays.length > 0
                    ? WEEKDAYS.map((day) => (
                        <span
                          key={day.value}
                          className={cn('text-[9px] font-semibold', alarm.repeatDays.includes(day.value) ? 'text-[#107C41]' : 'text-muted-foreground/50')}
                        >
                          {isVietnamese ? day.vi : day.en}
                        </span>
                      ))
                    : <span className="text-[10px] text-muted-foreground">{isVietnamese ? 'Một lần' : 'Once'}</span>}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Switch
                  checked={alarm.enabled}
                  onCheckedChange={(enabled) => onChange(alarms.map((item) => item.id === alarm.id ? { ...item, enabled } : item))}
                  aria-label={`${isVietnamese ? 'Bật/tắt' : 'Toggle'} ${alarm.label}`}
                />
                <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditForm(alarm)} aria-label={isVietnamese ? 'Sửa báo thức' : 'Edit alarm'}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => onChange(alarms.filter((item) => item.id !== alarm.id))} aria-label={isVietnamese ? 'Xóa báo thức' : 'Delete alarm'}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
