import assert from 'node:assert/strict';
import test from 'node:test';

import { CAT_NEWS_REMINDER_INTERVAL_MS, shouldShowCatNewsReminder } from './catNewsReminder';

test('news reminder becomes due after ten minutes, not on app entry', () => {
  const lastShownAt = 1_000_000;

  assert.equal(shouldShowCatNewsReminder(lastShownAt, lastShownAt), false);
  assert.equal(shouldShowCatNewsReminder(lastShownAt, lastShownAt + CAT_NEWS_REMINDER_INTERVAL_MS - 1), false);
  assert.equal(shouldShowCatNewsReminder(lastShownAt, lastShownAt + CAT_NEWS_REMINDER_INTERVAL_MS), true);
});

test('invalid reminder timestamps are not treated as an elapsed interval', () => {
  assert.equal(shouldShowCatNewsReminder(Number.NaN, 1_000_000), false);
});
