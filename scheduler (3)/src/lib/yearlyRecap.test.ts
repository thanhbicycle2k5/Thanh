import test from 'node:test';
import assert from 'node:assert/strict';

import { getYearlyRecap, getYearlyWeekStats, shouldShowYearlyRecap } from './yearlyRecap';
import type { Plan } from '../types';

const makePlan = (id: string, date: string, color: Plan['color'], isSkipped = false): Plan => ({
  id,
  title: id,
  date,
  startHour: 9,
  duration: 1,
  color,
  isSkipped,
});

test('summarizes completed tasks and ignores skipped tasks and other years', () => {
  const recap = getYearlyRecap([
    makePlan('done-1', '2026-01-01', 'green'),
    makePlan('done-2', '2026-01-02', 'green'),
    makePlan('pending', '2026-01-03', 'yellow'),
    makePlan('skipped', '2026-01-04', 'yellow', true),
    makePlan('other-year', '2025-12-28', 'green'),
  ], 2026);

  assert.equal(recap.totalTasks, 3);
  assert.equal(recap.completedTasks, 2);
  assert.equal(recap.completionRate, 67);
  assert.equal(recap.productiveDays, 2);
  assert.equal(recap.activeWeeks, 1);
  assert.equal(recap.longestStreak, 2);
  assert.equal(recap.bestMonth, 1);
  assert.equal(recap.bestMonthTasks, 2);
});

test('returns a positive empty-year recap without inventing achievements', () => {
  const recap = getYearlyRecap([], 2026);

  assert.equal(recap.totalTasks, 0);
  assert.equal(recap.completedTasks, 0);
  assert.equal(recap.completionRate, 0);
  assert.equal(recap.productiveDays, 0);
  assert.equal(recap.activeWeeks, 0);
  assert.equal(recap.longestStreak, 0);
  assert.equal(recap.bestMonth, null);
  assert.equal(recap.bestMonthTasks, 0);
});

test('shows the recap only in December for the current year', () => {
  assert.equal(shouldShowYearlyRecap(2026, new Date(2026, 11, 15)), true);
  assert.equal(shouldShowYearlyRecap(2025, new Date(2026, 11, 15)), false);
  assert.equal(shouldShowYearlyRecap(2026, new Date(2026, 10, 30)), false);
});

test('groups yearly week totals in one pass and excludes skipped tasks', () => {
  const stats = getYearlyWeekStats([
    makePlan('done', '2026-01-01', 'green'),
    makePlan('pending', '2026-01-02', 'yellow'),
    makePlan('skipped', '2026-01-03', 'yellow', true),
    makePlan('next-week', '2026-01-05', 'green'),
    makePlan('other-year', '2025-12-28', 'green'),
  ], 2026);

  assert.deepEqual([...stats.values()], [
    { totalTasks: 2, completedTasks: 1 },
    { totalTasks: 1, completedTasks: 1 },
  ]);
});
