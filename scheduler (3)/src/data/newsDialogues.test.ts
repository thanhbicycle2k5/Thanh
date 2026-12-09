import assert from 'node:assert/strict';
import test from 'node:test';
import {
  catNewsReminderDialogues,
  getRandomCatNewsReminder,
  getRandomNewsIntroduction,
  getRandomNewsReopenPrompt,
  getRandomNewsResumption,
  newsIntroductions,
  newsReopenPrompts,
  newsResumptions,
} from './newsDialogues';

test('news opt-in reminders provide varied bilingual paths to the setting', () => {
  assert.ok(catNewsReminderDialogues.length >= 100);
  assert.equal(new Set(catNewsReminderDialogues.map((dialogue) => dialogue.text)).size, catNewsReminderDialogues.length);
  assert.ok(catNewsReminderDialogues.every((dialogue) => (
    dialogue.text.includes('Cài đặt')
    && dialogue.text.includes('Settings')
    && dialogue.text.includes('Mèo đồng hành')
    && dialogue.text.includes('Cat Companion')
  )));

  const first = getRandomCatNewsReminder();
  assert.notEqual(getRandomCatNewsReminder(first.id).id, first.id);
});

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
