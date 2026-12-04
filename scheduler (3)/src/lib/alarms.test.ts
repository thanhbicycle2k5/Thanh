import test from 'node:test';
import assert from 'node:assert/strict';

import { getAlarmOccurrenceKey, getNextAlarmDate, isAlarmDueAt } from './alarms';
import { Alarm } from '../types';

const recurringAlarm: Alarm = {
  id: 'daily',
  label: 'Wake up',
  time: '07:30',
  repeatDays: [1, 2, 3, 4, 5],
  enabled: true,
};

test('recurring alarms only fire on selected weekdays at their local time', () => {
  assert.equal(isAlarmDueAt(recurringAlarm, new Date(2026, 11, 7, 7, 30)), true);
  assert.equal(isAlarmDueAt(recurringAlarm, new Date(2026, 11, 6, 7, 30)), false);
  assert.equal(isAlarmDueAt(recurringAlarm, new Date(2026, 11, 7, 7, 31)), false);
  assert.equal(isAlarmDueAt({ ...recurringAlarm, enabled: false }, new Date(2026, 11, 7, 7, 30)), false);
});

test('one-time alarms fire once their scheduled instant has passed', () => {
  const alarm = { ...recurringAlarm, repeatDays: [], oneTimeAt: '2026-12-07T07:30:00.000Z' };
  assert.equal(isAlarmDueAt(alarm, new Date('2026-12-07T07:29:59.999Z')), false);
  assert.equal(isAlarmDueAt(alarm, new Date('2026-12-07T07:30:00.000Z')), true);
  assert.equal(getAlarmOccurrenceKey(alarm, new Date()), 'daily-2026-12-07T07:30:00.000Z');
});

test('one-time alarm date is the next occurrence of the chosen local time', () => {
  const now = new Date(2026, 11, 7, 7, 30);
  assert.equal(getNextAlarmDate('07:30', now).getDate(), 8);
  assert.equal(getNextAlarmDate('07:31', now).getDate(), 7);
});
