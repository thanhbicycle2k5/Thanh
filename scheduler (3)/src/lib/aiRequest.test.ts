import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FREE_AI_MODEL,
  normalizeHistory,
} from './aiRequest.ts';

test('AI request helpers preserve valid conversation turns', () => {
  assert.equal(FREE_AI_MODEL, 'openrouter/free');
  assert.deepEqual(normalizeHistory([
    { role: 'user', text: 'Hello' },
    { role: 'assistant', text: 'Hi' },
  ]), [
    { role: 'user', text: 'Hello' },
    { role: 'assistant', text: 'Hi' },
  ]);
});