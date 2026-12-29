import { format, getISOWeek, getISOWeekYear, startOfWeek } from 'date-fns';
import type { Plan } from '../types';
import { getPlanLocalDateKey } from './streak';

export interface YearlyRecap {
  year: number;
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
  productiveDays: number;
  activeWeeks: number;
  longestStreak: number;
  bestMonth: number | null;
  bestMonthTasks: number;
}

export interface YearlyWeekStats {
  totalTasks: number;
  completedTasks: number;
}

export const shouldShowYearlyRecap = (year: number, date = new Date()): boolean =>
  date.getMonth() === 11 && date.getFullYear() === year;

export const getYearlyWeekStats = (plans: Plan[], year: number): Map<string, YearlyWeekStats> => {
  const statsByWeek = new Map<string, YearlyWeekStats>();

  plans.forEach((plan) => {
    if (plan.isSkipped) return;
    const dateKey = getPlanLocalDateKey(plan.date);
    if (!dateKey) return;
    const date = new Date(`${dateKey}T00:00:00`);
    if (getISOWeekYear(date) !== year) return;

    const weekKey = format(startOfWeek(date, { weekStartsOn: 1 }), 'yyyy-MM-dd');
    const weekStats = statsByWeek.get(weekKey) ?? { totalTasks: 0, completedTasks: 0 };
    weekStats.totalTasks += 1;
    if (plan.color === 'green') weekStats.completedTasks += 1;
    statsByWeek.set(weekKey, weekStats);
  });

  return statsByWeek;
};

export const getYearlyRecap = (plans: Plan[], year: number): YearlyRecap => {
  const yearPrefix = `${year}-`;
  const yearPlans = plans.filter((plan) => {
    const dateKey = getPlanLocalDateKey(plan.date);
    return !plan.isSkipped && dateKey?.startsWith(yearPrefix);
  });
  const completedPlans = yearPlans.filter((plan) => plan.color === 'green');
  const completedDateKeys = [...new Set(completedPlans
    .map((plan) => getPlanLocalDateKey(plan.date))
    .filter((dateKey): dateKey is string => dateKey !== null))].sort();
  const activeWeekKeys = new Set(completedDateKeys.map((dateKey) => {
    const date = new Date(`${dateKey}T00:00:00`);
    return `${getISOWeekYear(date)}-${getISOWeek(date)}`;
  }));
  const tasksByMonth = new Map<number, number>();

  completedPlans.forEach((plan) => {
    const dateKey = getPlanLocalDateKey(plan.date);
    if (!dateKey) return;
    const month = Number(dateKey.slice(5, 7));
    tasksByMonth.set(month, (tasksByMonth.get(month) ?? 0) + 1);
  });

  let longestStreak = 0;
  let currentStreak = 0;
  let previousDate = Number.NaN;
  completedDateKeys.forEach((dateKey) => {
    const date = Date.parse(`${dateKey}T00:00:00Z`);
    currentStreak = date - previousDate === 24 * 60 * 60 * 1000 ? currentStreak + 1 : 1;
    longestStreak = Math.max(longestStreak, currentStreak);
    previousDate = date;
  });

  let bestMonth: number | null = null;
  let bestMonthTasks = 0;
  tasksByMonth.forEach((count, month) => {
    if (count > bestMonthTasks) {
      bestMonth = month;
      bestMonthTasks = count;
    }
  });

  const totalTasks = yearPlans.length;
  const completedTasks = completedPlans.length;

  return {
    year,
    totalTasks,
    completedTasks,
    completionRate: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
    productiveDays: completedDateKeys.length,
    activeWeeks: activeWeekKeys.size,
    longestStreak,
    bestMonth,
    bestMonthTasks,
  };
};
