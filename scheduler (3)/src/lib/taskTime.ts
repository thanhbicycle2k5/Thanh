import { Plan } from '../types';
import { getPlanLocalDateKey } from './streak';

export const START_MINUTE_OPTIONS = Array.from({ length: 12 }, (_, index) => index * 5);
export const REMINDER_LEAD_MINUTES = 15;

export const formatPlanTime = (hour: number, minute: number = 0) => {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
};

export const getPlanStartDate = (plan: Pick<Plan, 'date' | 'startHour' | 'startMinute'>) => {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(plan.date);
  const start = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(plan.date);
  start.setHours(plan.startHour, plan.startMinute ?? 0, 0, 0);
  return start;
};

export const getPlanReminderDate = (plan: Pick<Plan, 'date' | 'startHour' | 'startMinute'>) => {
  return new Date(getPlanStartDate(plan).getTime() - REMINDER_LEAD_MINUTES * 60 * 1000);
};

export const isWithinReminderWindow = (minutesUntilStart: number) => {
  if (!Number.isFinite(minutesUntilStart)) {
    return false;
  }

  return minutesUntilStart >= 14 && minutesUntilStart <= 15;
};

export const isReminderStillRelevant = (minutesUntilStart: number) => {
  return Number.isFinite(minutesUntilStart)
    && minutesUntilStart > 0
    && minutesUntilStart <= REMINDER_LEAD_MINUTES;
};

export const getPlanEndMinutes = (plan: Pick<Plan, 'startHour' | 'startMinute' | 'endMinute' | 'duration'>) => {
  // Duration preserves the existing whole-hour end offset; endMinute adds an optional minute adjustment.
  return (plan.startHour + plan.duration) * 60 + (plan.endMinute ?? 0);
};

export const getPlanDurationMinutes = (plan: Pick<Plan, 'startHour' | 'startMinute' | 'endMinute' | 'duration'>) =>
  getPlanEndMinutes(plan) - (plan.startHour * 60 + (plan.startMinute ?? 0));

export const doPlanTimesOverlap = (
  first: Pick<Plan, 'date' | 'startHour' | 'startMinute' | 'endMinute' | 'duration'>,
  second: Pick<Plan, 'date' | 'startHour' | 'startMinute' | 'endMinute' | 'duration'>,
) => {
  const firstDateKey = getPlanLocalDateKey(first.date);
  if (!firstDateKey || firstDateKey !== getPlanLocalDateKey(second.date)) return false;

  const firstStart = first.startHour * 60 + (first.startMinute ?? 0);
  const secondStart = second.startHour * 60 + (second.startMinute ?? 0);
  return firstStart < getPlanEndMinutes(second) && secondStart < getPlanEndMinutes(first);
};

export const getTopmostNonOverlappingPlans = (plans: Plan[]) => {
  const prioritizedPlans = plans
    .map((plan, index) => ({ plan, index }))
    .sort((left, right) => {
      const leftUpdatedAt = new Date(left.plan.updatedAt || left.plan.createdAt || 0).getTime() || 0;
      const rightUpdatedAt = new Date(right.plan.updatedAt || right.plan.createdAt || 0).getTime() || 0;
      return rightUpdatedAt - leftUpdatedAt || right.index - left.index;
    });
  const visiblePlans: Plan[] = [];

  prioritizedPlans.forEach(({ plan }) => {
    if (!visiblePlans.some((visiblePlan) => doPlanTimesOverlap(visiblePlan, plan))) {
      visiblePlans.push(plan);
    }
  });

  return visiblePlans.sort((left, right) => {
    const dateDifference = new Date(left.date).getTime() - new Date(right.date).getTime();
    return dateDifference || left.startHour - right.startHour || (left.startMinute ?? 0) - (right.startMinute ?? 0);
  });
};

export interface ProfessionalTaskLayout {
  plan: Plan;
  dayKey: string;
  startMinute: number;
  endMinute: number;
  lane: number;
  laneCount: number;
}

export const getProfessionalTaskLayouts = (plans: Plan[]): ProfessionalTaskLayout[] => {
  const plansByDay = new Map<string, Plan[]>();
  plans.forEach((plan) => {
    const dayKey = getPlanLocalDateKey(plan.date);
    if (!dayKey) return;
    const dayPlans = plansByDay.get(dayKey) ?? [];
    dayPlans.push(plan);
    plansByDay.set(dayKey, dayPlans);
  });

  const layouts: ProfessionalTaskLayout[] = [];
  plansByDay.forEach((dayPlans) => {
    const intervals = dayPlans
      .map((plan) => ({
        plan,
        dayKey: getPlanLocalDateKey(plan.date)!,
        startMinute: plan.startHour * 60 + (plan.startMinute ?? 0),
        endMinute: getPlanEndMinutes(plan),
      }))
      .filter(({ startMinute, endMinute }) => Number.isFinite(startMinute)
        && Number.isFinite(endMinute)
        && endMinute > startMinute)
      .sort((left, right) => left.startMinute - right.startMinute
        || left.endMinute - right.endMinute
        || left.plan.id.localeCompare(right.plan.id));

    let overlappingGroup: typeof intervals = [];
    let groupEndMinute = Number.NEGATIVE_INFINITY;

    const flushGroup = () => {
      const laneEnds: number[] = [];
      const assignments = overlappingGroup.map((interval) => {
        let lane = laneEnds.findIndex((endMinute) => endMinute <= interval.startMinute);
        if (lane === -1) {
          lane = laneEnds.length;
          laneEnds.push(interval.endMinute);
        } else {
          laneEnds[lane] = interval.endMinute;
        }
        return { ...interval, lane };
      });

      assignments.forEach((assignment) => {
        layouts.push({
          ...assignment,
          laneCount: laneEnds.length,
        });
      });
      overlappingGroup = [];
      groupEndMinute = Number.NEGATIVE_INFINITY;
    };

    intervals.forEach((interval) => {
      if (overlappingGroup.length > 0 && interval.startMinute >= groupEndMinute) {
        flushGroup();
      }
      overlappingGroup.push(interval);
      groupEndMinute = Math.max(groupEndMinute, interval.endMinute);
    });
    flushGroup();
  });

  return layouts.sort((left, right) => left.startMinute - right.startMinute
    || left.dayKey.localeCompare(right.dayKey)
    || left.plan.id.localeCompare(right.plan.id));
};

export const getPlanEndDate = (plan: Pick<Plan, 'date' | 'startHour' | 'startMinute' | 'endMinute' | 'duration'>) => {
  const end = getPlanStartDate(plan);
  end.setHours(0, 0, 0, 0);
  end.setMinutes(getPlanEndMinutes(plan));
  return end;
};

export const isPlanPastEndGracePeriod = (
  plan: Pick<Plan, 'date' | 'startHour' | 'startMinute' | 'endMinute' | 'duration'>,
  now: Date = new Date()
) => now.getTime() >= getPlanEndDate(plan).getTime() + 60 * 60 * 1000;
