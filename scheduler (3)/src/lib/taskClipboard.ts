import { format } from 'date-fns';
import { Plan } from '../types';
import { formatPlanTime, getPlanEndMinutes } from './taskTime';

export type CopiedTask = Pick<Plan, 'title' | 'startMinute' | 'endMinute' | 'duration' | 'color' | 'notes'>;

export const getTaskClipboardText = (plan: Pick<Plan, 'title' | 'date' | 'startHour' | 'startMinute' | 'endMinute' | 'duration' | 'notes'>) => {
  const start = formatPlanTime(plan.startHour, plan.startMinute ?? 0);
  const endMinutes = getPlanEndMinutes(plan);
  const end = formatPlanTime(Math.floor(endMinutes / 60), endMinutes % 60);
  const dateValue = /^\d{4}-\d{2}-\d{2}$/.test(plan.date)
    ? `${plan.date}T00:00:00`
    : plan.date;
  const parsedDate = new Date(dateValue);
  const dateText = plan.date && !Number.isNaN(parsedDate.getTime())
    ? format(parsedDate, 'dd/MM/yyyy')
    : '';
  const datePart = dateText ? `, ${dateText}` : '';
  return `[${plan.title}], [${start} - ${end}${datePart}]${plan.notes ? `, [${plan.notes}]` : ''}`;
};

export const parsePlainTask = (text: string): CopiedTask | null => {
  const match = text.match(/^\[([\s\S]*?)\], \[(\d{1,2}):(\d{2}) - (\d{1,2}):(\d{2})(?:, (\d{1,2}\/\d{1,2}\/\d{4}))?\](?:, \[([\s\S]*)\])?$/);
  if (!match) return null;

  const startHour = Number(match[2]);
  const startMinute = Number(match[3]);
  const endHour = Number(match[4]);
  const endMinute = Number(match[5]);
  const duration = endHour * 60 + endMinute > startHour * 60 + startMinute
    ? Math.max(1, endHour - startHour)
    : 1;

  return {
    title: match[1],
    startMinute,
    endMinute,
    duration,
    color: 'yellow',
    notes: match[6] || undefined,
  };
};
