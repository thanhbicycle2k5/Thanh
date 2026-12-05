import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getRandomNewsIntroduction,
  getRandomNewsReopenPrompt,
  getRandomNewsResumption,
  newsIntroductions,
  newsReopenPrompts,
  newsResumptions,
} from './newsDialogues';

test('news introductions and resumptions provide at least 50 bilingual dialogues each', () => {
  assert.ok(newsIntroductions.length >= 50);
  assert.ok(newsResumptions.length >= 50);
  assert.ok([...newsIntroductions, ...newsResumptions].every((dialogue) => dialogue.includes('\n')));
});

test('news reopen prompts provide varied bilingual reminders', () => {
  assert.ok(newsReopenPrompts.length >= 30);
  assert.ok(newsReopenPrompts.every((dialogue) => dialogue.includes('\n')));
});

test('news dialogue selection avoids immediately repeating the last line', () => {
  assert.notEqual(getRandomNewsIntroduction(0).id, 0);
  assert.notEqual(getRandomNewsResumption(0).id, 0);
  assert.notEqual(getRandomNewsReopenPrompt(0).id, 0);
});
