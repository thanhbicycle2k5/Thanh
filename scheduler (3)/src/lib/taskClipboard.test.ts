import test from 'node:test';
import assert from 'node:assert/strict';

import { getTaskClipboardText, parsePlainTask } from './taskClipboard';

test('clipboard text preserves custom end minutes when parsed as plain text', () => {
  const text = getTaskClipboardText({
    title: 'Study',
    date: '2026-10-19',
    startHour: 8,
    startMinute: 30,
    duration: 1,
    endMinute: 30,
  });

  const parsed = parsePlainTask(text);

  assert.match(text, /\[08:30 - 09:30,/);
  assert.equal(parsed?.startMinute, 30);
  assert.equal(parsed?.duration, 1);
  assert.equal(parsed?.endMinute, 30);
});
