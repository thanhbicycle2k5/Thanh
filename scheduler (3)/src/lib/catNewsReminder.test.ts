import assert from 'node:assert/strict';
import test from 'node:test';

import { CAT_NEWS_REMINDER_INTERVAL_MS, shouldShowCatNewsReminder } from './catNewsReminder';

test('news reminder is due initially and no more than once per week', () => {
  const lastShownAt = 1_000_000;

  assert.equal(shouldShowCatNewsReminder(null, lastShownAt), true);
  assert.equal(shouldShowCatNewsReminder(lastShownAt, lastShownAt + CAT_NEWS_REMINDER_INTERVAL_MS - 1), false);
  assert.equal(shouldShowCatNewsReminder(lastShownAt, lastShownAt + CAT_NEWS_REMINDER_INTERVAL_MS), true);
});

test('invalid reminder timestamps do not suppress a reminder', () => {
  assert.equal(shouldShowCatNewsReminder(Number.NaN, 1_000_000), true);
});
