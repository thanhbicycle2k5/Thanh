import test from 'node:test';
import assert from 'node:assert/strict';

import { doPlanTimesOverlap, getPlanReminderDate, getPlanStartDate, getPlanEndDate, getPlanDurationMinutes, getPlanEndMinutes, getProfessionalTaskLayouts, getTopmostNonOverlappingPlans, START_MINUTE_OPTIONS, isPlanPastEndGracePeriod, isReminderStillRelevant, isWithinReminderWindow } from './taskTime';

test('supports start minutes in 5-minute increments', () => {
  const date = getPlanStartDate({
    date: '2026-09-01',
    startHour: 9,
    startMinute: 15,
  });

  test('interprets date-only task dates in the local timezone', () => {
    const start = getPlanStartDate({
      date: '2026-10-04',
      startHour: 9,
    });

    assert.equal(start.getFullYear(), 2026);
    assert.equal(start.getMonth(), 9);
    assert.equal(start.getDate(), 4);
    assert.equal(start.getHours(), 9);
  });

  const reminder = getPlanReminderDate({
    date: '2026-09-01',
    startHour: 9,
    startMinute: 15,
  });

  assert.deepEqual(START_MINUTE_OPTIONS, [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
  assert.equal(date.getHours(), 9);
  assert.equal(date.getMinutes(), 15);
  assert.equal(reminder.getHours(), 9);
  assert.equal(reminder.getMinutes(), 0);
});

test('keeps the end time on a whole hour when start minute is not zero', () => {
  const endOfFirstTask = getPlanEndMinutes({
    startHour: 7,
    startMinute: 15,
    duration: 1,
  });

  const startOfNextTask = (8 * 60) + 0;

  assert.equal(endOfFirstTask, 8 * 60);
  assert.equal(startOfNextTask, endOfFirstTask);
  assert.ok(startOfNextTask >= endOfFirstTask);
});

test('supports a custom end minute and calculates the elapsed duration', () => {
  const plan = {
    startHour: 8,
    startMinute: 30,
    duration: 1,
    endMinute: 30,
  };

  assert.equal(getPlanEndMinutes(plan), 9 * 60 + 30);
  assert.equal(getPlanDurationMinutes(plan), 60);
  assert.equal(getPlanEndMinutes({ ...plan, endMinute: 0 }), 9 * 60);
  assert.equal(getPlanDurationMinutes({ ...plan, endMinute: 0 }), 30);
});

test('custom end minutes are included when checking overlap boundaries', () => {
  const plan = {
    date: '2026-10-19',
    startHour: 8,
    startMinute: 30,
    duration: 1,
    endMinute: 30,
  };

  assert.equal(doPlanTimesOverlap(plan, { ...plan, startHour: 9, startMinute: 15 }), true);
  assert.equal(doPlanTimesOverlap(plan, { ...plan, startHour: 9, startMinute: 30 }), false);
});

test('detects overlapping task times when task dates are ISO timestamps', () => {
  const firstPlan = {
    date: new Date(2026, 9, 19, 12).toISOString(),
    startHour: 9,
    startMinute: 0,
    duration: 2,
  };

  assert.equal(doPlanTimesOverlap(firstPlan, {
    ...firstPlan,
    startHour: 10,
  }), true);
  assert.equal(doPlanTimesOverlap(firstPlan, {
    ...firstPlan,
    startHour: 11,
  }), false);
  assert.equal(doPlanTimesOverlap(firstPlan, {
    ...firstPlan,
    date: new Date(2026, 9, 20, 12).toISOString(),
    startHour: 10,
  }), false);
});

test('keeps only the topmost task when scheduled tasks overlap', () => {
  const olderPlan = {
    id: 'older',
    title: 'Older task',
    date: '2026-10-19',
    startHour: 9,
    duration: 2,
    color: 'yellow' as const,
    updatedAt: '2026-10-18T10:00:00.000Z',
  };
  const newerPlan = {
    ...olderPlan,
    id: 'newer',
    title: 'Newer task',
    startHour: 10,
    updatedAt: '2026-10-18T11:00:00.000Z',
  };

  assert.deepEqual(getTopmostNonOverlappingPlans([olderPlan, newerPlan]).map((plan) => plan.id), ['newer']);
});

test('professional task layout uses exact durations and separate lanes for overlaps', () => {
  const plans = [
    {
      id: 'first',
      title: 'First',
      date: '2026-10-19',
      startHour: 8,
      startMinute: 30,
      duration: 1,
      endMinute: 30,
      color: 'yellow' as const,
    },
    {
      id: 'overlapping',
      title: 'Overlapping',
      date: '2026-10-19',
      startHour: 9,
      startMinute: 0,
      duration: 1,
      color: 'blue' as const,
    },
    {
      id: 'next',
      title: 'Next',
      date: '2026-10-19',
      startHour: 10,
      startMinute: 0,
      duration: 1,
      color: 'green' as const,
    },
  ];

  const layouts = getProfessionalTaskLayouts(plans);

  assert.deepEqual(layouts.map(({ plan, startMinute, endMinute, lane, laneCount }) => ({
    id: plan.id,
    startMinute,
    endMinute,
    lane,
    laneCount,
  })), [
    { id: 'first', startMinute: 510, endMinute: 570, lane: 0, laneCount: 2 },
    { id: 'overlapping', startMinute: 540, endMinute: 600, lane: 1, laneCount: 2 },
    { id: 'next', startMinute: 600, endMinute: 660, lane: 0, laneCount: 1 },
  ]);
});

test('grays a task only after one hour has passed since its scheduled end', () => {
  const plan = {
    date: '2026-09-01',
    startHour: 9,
    startMinute: 15,
    duration: 1,
  };
  const taskEnd = getPlanEndDate(plan);

  assert.equal(taskEnd.getHours(), 10);
  assert.equal(taskEnd.getMinutes(), 0);
  assert.equal(isPlanPastEndGracePeriod(plan, new Date(taskEnd.getTime() + 59 * 60 * 1000)), false);
  assert.equal(isPlanPastEndGracePeriod(plan, new Date(taskEnd.getTime() + 60 * 60 * 1000)), true);
});

test('treats only the 14–15 minute reminder window as due, not any outside offset', () => {
  assert.equal(isWithinReminderWindow(15), true);
  assert.equal(isWithinReminderWindow(14.5), true);
  assert.equal(isWithinReminderWindow(14), true);
  assert.equal(isWithinReminderWindow(13.9), false);
  assert.equal(isWithinReminderWindow(15.1), false);
  assert.equal(isWithinReminderWindow(16), false);
});

test('only catches up a missed reminder while its task starts within 15 minutes', () => {
  assert.equal(isReminderStillRelevant(15), true);
  assert.equal(isReminderStillRelevant(5), true);
  assert.equal(isReminderStillRelevant(0), false);
  assert.equal(isReminderStillRelevant(-1), false);
  assert.equal(isReminderStillRelevant(15.1), false);
});
