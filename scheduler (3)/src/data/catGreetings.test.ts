import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CAT_GREETING_COOLDOWN_MS,
  catReturnDialogues,
  catWelcomeDialogues,
  getRandomCatGreeting,
  shouldShowCatGreeting,
} from './catGreetings';

test('return greetings are limited to once per hour', () => {
  const lastShownAt = 1_000_000;

  assert.equal(shouldShowCatGreeting(lastShownAt, lastShownAt + CAT_GREETING_COOLDOWN_MS - 1), false);
  assert.equal(shouldShowCatGreeting(lastShownAt, lastShownAt + CAT_GREETING_COOLDOWN_MS), true);
});

test('welcome and return dialogue pools contain hundreds of unique bilingual greetings', () => {
  for (const dialogues of [catWelcomeDialogues, catReturnDialogues]) {
    assert.ok(dialogues.length >= 100);
    assert.equal(new Set(dialogues.map((dialogue) => dialogue.text)).size, dialogues.length);
    assert.ok(dialogues.every((dialogue) => dialogue.text.split('\n').length === 4));
  }
});

test('greetings include the display name and avoid an immediate repeat', () => {
  const first = getRandomCatGreeting('Linh', false);
  const next = getRandomCatGreeting('Linh', false, first.id);

  assert.match(first.text, /Linh/);
  assert.match(first.text.split('\n')[0], /Linh/);
  assert.match(first.text.split('\n')[1], /Linh/);
  assert.notEqual(next.id, first.id);
  assert.match(getRandomCatGreeting('', true).text, /bạn/);
});
