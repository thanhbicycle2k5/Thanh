import { Alarm } from '../types';

export const CLOCK_TIMER_ID = 'clock-timer';

export function isAlarmDueAt(alarm: Alarm, now: Date): boolean {
  if (!alarm.enabled) return false;

  if (alarm.oneTimeAt) {
    const scheduledAt = Date.parse(alarm.oneTimeAt);
    return Number.isFinite(scheduledAt) && now.getTime() >= scheduledAt;
  }

  const [hours, minutes] = alarm.time.split(':').map(Number);
  return alarm.repeatDays.includes(now.getDay())
    && now.getHours() === hours
    && now.getMinutes() === minutes;
}

export function getAlarmOccurrenceKey(alarm: Alarm, now: Date): string {
  if (alarm.oneTimeAt) return `${alarm.id}-${alarm.oneTimeAt}`;
  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  return `${alarm.id}-${date}`;
}

export function getNextAlarmDate(time: string, now = new Date()): Date {
  const [hours, minutes] = time.split(':').map(Number);
  const next = new Date(now);
  next.setHours(hours, minutes, 0, 0);
  if (next.getTime() <= now.getTime()) next.setDate(next.getDate() + 1);
  return next;
}
